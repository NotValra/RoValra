import { observeElement, observeResize } from '../../core/observer.js';
import { callRobloxApiJson } from '../../core/api.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { createDropdown } from '../../core/ui/dropdown.js';
import { createRobuxIcon } from '../../core/ui/robuxIcon.js';
import { createShimmerBlock } from '../../core/ui/shimmer.js';
import { getAssets } from '../../core/assets.js';
import { settings } from '../../core/settings/getSettings.js';
import { ts } from '../../core/locale/i18n.js';
import {
    createThumbnailElement,
    getQueuedThumbnail,
} from '../../core/thumbnail/thumbnails.js';
import { ROW_SELECTOR } from './spending.js';

// v2 saves which thumbnail each transaction shows.
const STORAGE_KEY = 'rovalra_balance_history_v2';
const OLD_STORAGE_KEYS = ['rovalra_balance_history'];
const SECTION_MARKER = 'data-rovalra-balance-history';
// Roblox rate limits transaction history hard, so go slowly and back off.
const REQUEST_DELAY_MS = 2500;
const RATE_LIMIT_DELAY_MS = 5000;
const MAX_RETRIES = 6;
const CHART_HEIGHT = 180;
const DOT_MIN_GAP = 14;
// Robux that isn't in the balance yet.
const SKIPPED_TYPES = new Set(['PendingRobux']);
// Roblox only has totals for the past day, week, month and year, so longer
// ranges check the year's totals.
const RANGES = [
    {
        value: 'month',
        days: 30,
        totalsTimeFrame: 'Month',
        label: 'balanceHistory.ranges.month',
    },
    {
        value: '3months',
        days: 91,
        totalsTimeFrame: 'Year',
        label: 'balanceHistory.ranges.threeMonths',
    },
    {
        value: '6months',
        days: 182,
        totalsTimeFrame: 'Year',
        label: 'balanceHistory.ranges.sixMonths',
    },
    {
        value: 'year',
        days: 365,
        totalsTimeFrame: 'Year',
        label: 'balanceHistory.ranges.year',
    },
];
const DEFAULT_RANGE = '3months';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function startOfDay(time) {
    const date = new Date(time);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
}

function addDays(time, days) {
    const date = new Date(time);
    date.setDate(date.getDate() + days);
    return date.getTime();
}

class CancelledError extends Error {}

function getStatus(error) {
    if (error?.status) return error.status;
    const match = String(error?.message).match(/status (\d+)/);
    return match ? Number(match[1]) : null;
}

// Works like Calculate Spent/Earned: keeps waiting out Roblox's rate limit
// for as long as it takes, and only gives up on other errors.
async function requestWithRetry(options, scan = {}) {
    let failures = 0;
    for (;;) {
        if (scan.isActive && !scan.isActive()) throw new CancelledError();
        try {
            const data = await callRobloxApiJson(options);
            scan.onRateLimit?.(false);
            return data;
        } catch (error) {
            const status = getStatus(error);
            if (status === 429) {
                scan.onRateLimit?.(true);
                await wait(RATE_LIMIT_DELAY_MS);
                continue;
            }
            // 400: Roblox doesn't know this type. 500: Roblox can't page
            // back any further. Neither gets better by retrying.
            if (status === 400 || status === 500) throw error;
            if (++failures > MAX_RETRIES) throw error;
            await wait(REQUEST_DELAY_MS);
        }
    }
}

async function loadCache(userId) {
    chrome.storage.local.remove(OLD_STORAGE_KEYS);
    const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    return stored?.[userId] || { types: {} };
}

async function saveCache(userId, cache) {
    const stored =
        (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] || {};
    stored[userId] = cache;
    await chrome.storage.local.set({ [STORAGE_KEY]: stored });
}

async function getTransactionTypes(userId, scan) {
    const flags = await requestWithRetry(
        {
            subdomain: 'economy',
            endpoint: `/v2/users/${userId}/transaction-types`,
        },
        scan,
    );
    return Object.entries(flags || {})
        .filter(([, has]) => has)
        .map(([key]) => key.replace(/^Has/, ''))
        .filter((type) => !SKIPPED_TYPES.has(type));
}

// The transaction list calls a few types by a different name than the
// transaction-types list does.
const API_TYPE_NAMES = { Transfer: 'CurrencyTransfer' };

// Thumbnail types from thumbnails.js, by what the transaction was for.
const DETAIL_THUMBNAILS = {
    Asset: 'Asset',
    Bundle: 'BundleThumbnail',
    GamePass: 'GamePass',
};

// The picture for a transaction: the item itself when it has one, else its
// experience, else whoever was on the other side.
function getThumbnail(transaction) {
    const { details, agent } = transaction;
    const detailType = DETAIL_THUMBNAILS[details?.type];
    if (detailType && details.id) return [detailType, details.id];
    if (details?.place?.universeId) {
        return ['GameIcon', details.place.universeId];
    }
    if (agent?.id) {
        return [
            agent.type === 'Group' ? 'GroupIcon' : 'AvatarHeadshot',
            agent.id,
        ];
    }
    return [null, null];
}

function toRecord(transaction) {
    return [
        new Date(transaction.created).getTime(),
        transaction.currency?.amount || 0,
        transaction.transactionType || '',
        transaction.details?.name || transaction.agent?.name || '',
        transaction.idHash,
        ...getThumbnail(transaction),
    ];
}

// Pages through one transaction type, newest first, until it reaches
// `since` and everything older is already saved. `known` is shared by all
// types, because some types list the same transactions.
async function scanType(userId, type, since, saved, known, scan) {
    const apiType = API_TYPE_NAMES[type] || type;
    let cursor = '';

    for (;;) {
        const page = await requestWithRetry(
            {
                subdomain: 'apis',
                endpoint: `/transaction-records/v1/users/${userId}/transactions?cursor=${encodeURIComponent(cursor)}&limit=100&transactionType=${apiType}&itemPricingType=PaidAndLimited`,
            },
            scan,
        );
        const entries = page?.data || [];
        let allKnown = entries.length > 0;

        entries.forEach((transaction) => {
            if (transaction.isPending || !transaction.idHash) return;
            if (known.has(transaction.idHash)) return;
            allKnown = false;
            known.add(transaction.idHash);
            saved.records.push(toRecord(transaction));
        });

        const oldest = entries.length
            ? new Date(entries[entries.length - 1].created).getTime()
            : 0;
        if (!page?.nextPageCursor) {
            saved.reached = 0;
            return;
        }
        saved.reached = Math.min(saved.reached ?? Infinity, oldest);
        if (oldest < since) return;
        if (allKnown && saved.reached <= since) return;

        cursor = page.nextPageCursor;
        await wait(REQUEST_DELAY_MS);
    }
}

// Roblox's summary totals for each transaction type. A type whose totals are
// all zero had nothing in that time frame, so it doesn't need scanning.
const TOTALS_BY_TYPE = {
    Purchase: ['purchasesTotal'],
    Sale: ['salesTotal'],
    AffiliatePayout: ['affiliatePayoutTotal'],
    AffiliateSale: ['affiliateSalesTotal'],
    GroupPayout: ['groupPayoutsTotal'],
    CurrencyPurchase: ['currencyPurchasesTotal'],
    TradeRobux: ['tradeSystemEarningsTotal', 'tradeSystemCostsTotal'],
    PremiumStipend: ['premiumStipendsTotal'],
    EngagementPayout: ['premiumPayoutsTotal'],
    GroupEngagementPayout: ['groupPremiumPayoutsTotal'],
    AdSpend: ['adSpendTotal'],
    DevEx: ['developerExchangeTotal'],
    IndividualToGroup: ['individualToGroupTotal'],
    CSAdjustment: ['csAdjustmentTotal'],
    AdsRevsharePayout: ['adsRevsharePayoutsTotal'],
    GroupAdsRevsharePayout: ['groupAdsRevsharePayoutsTotal'],
    SubscriptionsRevsharePayout: [
        'subscriptionsRevshareTotal',
        'subscriptionsRevshareOutgoingTotal',
    ],
    GroupSubscriptionsRevsharePayout: [
        'groupSubscriptionsRevshareTotal',
        'groupSubscriptionsRevshareOutgoingTotal',
    ],
    PublishingAdvanceRebates: ['publishingAdvanceRebatesTotal'],
    LicensingPayment: [
        'licensingPaymentTotal',
        'licensingPaymentClawbackOutgoingTotal',
    ],
    Transfer: ['incomingRobuxTransferTotal', 'outgoingRobuxTransferTotal'],
    RobloxSelectTransfer: [
        'robloxSelectIncomingTotal',
        'robloxSelectOutgoingTotal',
    ],
    PrivateServerEngagementPayout: ['privateServerEngagementPayoutsTotal'],
    CreatorRewardsPayout: ['creatorRewardsPayoutsTotal'],
    SubscriptionReferralPayout: ['subscriptionReferralPayoutsTotal'],
    AdRewards: ['adRewardsTotal'],
};

async function getTotals(userId, timeFrame, scan) {
    return requestWithRetry(
        {
            subdomain: 'economy',
            endpoint: `/v2/users/${userId}/transaction-totals?timeFrame=${timeFrame}&transactionType=summary`,
        },
        scan,
    ).catch((error) => {
        if (error instanceof CancelledError) throw error;
        return null;
    });
}

// Types Roblox has no total for are always scanned, to be safe.
function hadActivity(type, totals) {
    const fields = TOTALS_BY_TYPE[type];
    if (!totals || !fields) return true;
    return fields.some((field) => totals[field] !== 0);
}

// Calls onUpdate with every saved transaction: once straight from the cache,
// then again after each type finishes. A type that fails is skipped, so the
// rest still load.
async function loadTransactions(userId, range, since, scan, onUpdate) {
    const cache = await loadCache(userId);
    const allRecords = () => {
        const seen = new Set();
        return Object.values(cache.types)
            .flatMap((saved) => saved.records)
            .filter((record) => !seen.has(record[4]) && seen.add(record[4]));
    };
    const failed = [];
    onUpdate(allRecords(), { done: 0, total: null, failed });

    const types = await getTransactionTypes(userId, scan);
    const totals = await getTotals(userId, range.totalsTimeFrame, scan);
    const active = types.filter((type) => hadActivity(type, totals));
    const known = new Set(allRecords().map((record) => record[4]));
    onUpdate(allRecords(), { done: 0, total: active.length, failed });

    for (let index = 0; index < active.length; index++) {
        const type = active[index];
        const saved = cache.types[type] || { records: [], reached: null };
        cache.types[type] = saved;
        try {
            await scanType(userId, type, since, saved, known, scan);
        } catch (error) {
            if (error instanceof CancelledError) throw error;
            console.warn(`RoValra: Couldn't load ${type} transactions`, error);
            failed.push(type);
        }
        await saveCache(userId, cache);
        onUpdate(allRecords(), {
            done: index + 1,
            total: active.length,
            failed,
        });
        if (index < active.length - 1) await wait(REQUEST_DELAY_MS);
    }
}

// Works backwards from today's balance: each day ends with the balance of
// the next day minus whatever came in or went out on that next day.
function buildSeries(records, balance, days) {
    const today = startOfDay(Date.now());
    const first = addDays(today, -(days - 1));
    const byDay = new Map();
    records.forEach(
        ([created, amount, type, name, , thumbnailType, thumbnailId]) => {
            const day = startOfDay(created);
            if (day < first) return;
            if (!byDay.has(day)) byDay.set(day, []);
            byDay.get(day).push({
                created,
                amount,
                type,
                name,
                thumbnailType,
                thumbnailId,
            });
        },
    );

    const points = [];
    let endBalance = balance;
    for (let day = today; day >= first; day = addDays(day, -1)) {
        const transactions = (byDay.get(day) || []).sort(
            (a, b) => b.created - a.created,
        );
        const change = transactions.reduce((sum, t) => sum + t.amount, 0);
        points.unshift({ day, balance: endBalance, change, transactions });
        endBalance -= change;
    }
    return { points, startBalance: endBalance };
}

function formatDay(day, options = { month: 'short', day: 'numeric' }) {
    return new Date(day).toLocaleDateString(undefined, options);
}

function createAmount(value, { signed = false } = {}) {
    const wrapper = document.createElement('span');
    wrapper.className = 'rovalra-balance-amount';
    if (signed && value) {
        wrapper.classList.add(
            value > 0 ? 'rovalra-balance-up' : 'rovalra-balance-down',
        );
    }
    const text = document.createElement('span');
    const sign = signed && value > 0 ? '+' : signed && value < 0 ? '−' : '';
    text.textContent = `${sign}${Math.abs(value).toLocaleString()}`;
    wrapper.append(createRobuxIcon({ size: '14px' }), text);
    return wrapper;
}

function svgElement(tag, attributes = {}) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) =>
        element.setAttribute(name, value),
    );
    return element;
}

// A smooth line through the points that never overshoots them (monotone
// cubic), so flat stretches stay flat.
function smoothPath(xs, ys) {
    const n = xs.length;
    if (n < 2) return `M${xs[0]} ${ys[0]}`;
    const slopes = [];
    for (let i = 0; i < n - 1; i++) {
        slopes.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    }
    const tangents = [slopes[0]];
    for (let i = 1; i < n - 1; i++) {
        tangents.push(
            slopes[i - 1] * slopes[i] <= 0
                ? 0
                : (slopes[i - 1] + slopes[i]) / 2,
        );
    }
    tangents.push(slopes[n - 2]);
    for (let i = 0; i < n - 1; i++) {
        if (slopes[i] === 0) {
            tangents[i] = 0;
            tangents[i + 1] = 0;
            continue;
        }
        const a = tangents[i] / slopes[i];
        const b = tangents[i + 1] / slopes[i];
        const length = a * a + b * b;
        if (length > 9) {
            const scale = 3 / Math.sqrt(length);
            tangents[i] = scale * a * slopes[i];
            tangents[i + 1] = scale * b * slopes[i];
        }
    }
    let path = `M${xs[0].toFixed(1)} ${ys[0].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const step = (xs[i + 1] - xs[i]) / 3;
        path +=
            `C${(xs[i] + step).toFixed(1)} ${(ys[i] + tangents[i] * step).toFixed(1)},` +
            `${(xs[i + 1] - step).toFixed(1)} ${(ys[i + 1] - tangents[i + 1] * step).toFixed(1)},` +
            `${xs[i + 1].toFixed(1)} ${ys[i + 1].toFixed(1)}`;
    }
    return path;
}

function fillTooltip(tooltip, point) {
    const date = document.createElement('div');
    date.className = 'rovalra-balance-tooltip-date';
    date.textContent = formatDay(point.day, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
    const value = document.createElement('div');
    value.className = 'rovalra-balance-tooltip-value';
    value.append(
        createRobuxIcon({ size: '12px' }),
        point.balance.toLocaleString(),
    );
    tooltip.replaceChildren(date, value);

    if (point.change) {
        const change = document.createElement('div');
        change.className = `rovalra-balance-tooltip-change ${
            point.change > 0 ? 'rovalra-balance-up' : 'rovalra-balance-down'
        }`;
        const sign = point.change > 0 ? '+' : '−';
        change.textContent = ts('balanceHistory.dayChange', {
            amount: `${sign}${Math.abs(point.change).toLocaleString()}`,
            count: point.transactions.length,
        });
        tooltip.appendChild(change);
    }
}

function createChart(points, onSelect) {
    const wrapper = document.createElement('div');
    wrapper.className = 'rovalra-balance-chart';

    const axis = document.createElement('div');
    axis.className = 'rovalra-balance-axis';
    const plot = document.createElement('div');
    plot.className = 'rovalra-balance-plot';
    const labels = document.createElement('div');
    labels.className = 'rovalra-balance-x-labels';
    const tooltip = document.createElement('div');
    tooltip.className = 'rovalra-balance-tooltip';
    plot.appendChild(tooltip);

    const values = points.map((p) => p.balance);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (min === max) {
        min -= 1;
        max += 1;
    }
    const padding = (max - min) * 0.08;
    min = Math.max(0, min - padding);
    max += padding;

    [max, (max + min) / 2, min].forEach((value) => {
        const label = document.createElement('span');
        label.textContent = Math.round(value).toLocaleString();
        axis.appendChild(label);
    });

    let selected = null;
    let svg = null;
    let width = 0;
    const xOf = (index) =>
        points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
    const yOf = (value) =>
        CHART_HEIGHT - ((value - min) / (max - min)) * CHART_HEIGHT;

    const draw = () => {
        width = plot.clientWidth;
        if (!width) return;
        svg?.remove();
        svg = svgElement('svg', {
            width,
            height: CHART_HEIGHT,
            viewBox: `0 0 ${width} ${CHART_HEIGHT}`,
        });

        const line = smoothPath(
            points.map((_, i) => xOf(i)),
            points.map((p) => yOf(p.balance)),
        );
        const gradient = svgElement('linearGradient', {
            id: 'rovalra-balance-fill',
            x1: 0,
            y1: 0,
            x2: 0,
            y2: 1,
        });
        gradient.append(
            svgElement('stop', {
                offset: '0%',
                class: 'rovalra-balance-stop-top',
            }),
            svgElement('stop', {
                offset: '100%',
                class: 'rovalra-balance-stop-bottom',
            }),
        );
        const defs = svgElement('defs');
        defs.appendChild(gradient);
        svg.append(
            defs,
            svgElement('path', {
                d: `${line}L${width} ${CHART_HEIGHT}L0 ${CHART_HEIGHT}Z`,
                fill: 'url(#rovalra-balance-fill)',
            }),
            svgElement('path', { d: line, class: 'rovalra-balance-line' }),
        );

        // Days closer together than this share one dot, so busy stretches
        // don't turn into a solid bead chain.
        const groups = [];
        points.forEach((point, index) => {
            if (!point.transactions.length) return;
            const last = groups[groups.length - 1];
            if (last && xOf(index) - xOf(last.end) < DOT_MIN_GAP) {
                last.end = index;
                last.indexes.push(index);
            } else {
                groups.push({ end: index, indexes: [index] });
            }
        });
        groups.forEach(({ indexes }) => {
            const isSelected = indexes.includes(selected);
            const index = isSelected
                ? selected
                : indexes.reduce((best, i) =>
                      Math.abs(points[i].change) > Math.abs(points[best].change)
                          ? i
                          : best,
                  );
            const net = isSelected
                ? points[selected].change
                : indexes.reduce((sum, i) => sum + points[i].change, 0);
            svg.appendChild(
                svgElement('circle', {
                    cx: xOf(index),
                    cy: yOf(points[index].balance),
                    r: isSelected ? 5 : 3.5,
                    class:
                        net >= 0
                            ? 'rovalra-balance-dot rovalra-balance-dot-up'
                            : 'rovalra-balance-dot rovalra-balance-dot-down',
                }),
            );
        });

        const guide = svgElement('line', {
            y1: 0,
            y2: CHART_HEIGHT,
            class: 'rovalra-balance-guide',
        });
        const marker = svgElement('circle', {
            r: 4.5,
            class: 'rovalra-balance-marker',
        });
        svg.append(guide, marker);
        plot.insertBefore(svg, tooltip);

        const indexAt = (event) => {
            const x = event.clientX - svg.getBoundingClientRect().left;
            return Math.max(
                0,
                Math.min(
                    points.length - 1,
                    Math.round((x / width) * (points.length - 1)),
                ),
            );
        };

        let hoveredIndex = null;
        svg.addEventListener('mousemove', (event) => {
            const index = indexAt(event);
            if (index === hoveredIndex) return;
            const wasHidden = hoveredIndex === null;
            hoveredIndex = index;
            const point = points[index];
            const x = xOf(index);
            const y = yOf(point.balance);

            guide.setAttribute('x1', x);
            guide.setAttribute('x2', x);
            marker.setAttribute('cx', x);
            marker.setAttribute('cy', y);
            svg.classList.add('rovalra-balance-hovering');

            fillTooltip(tooltip, point);
            const tooltipWidth = tooltip.offsetWidth;
            const tooltipHeight = tooltip.offsetHeight;
            const left = Math.min(
                Math.max(x - tooltipWidth / 2, 0),
                width - tooltipWidth,
            );
            const above = y - tooltipHeight - 12;
            const top = above >= 0 ? above : y + 12;
            // Jump straight to the first spot, then glide between days.
            tooltip.classList.toggle(
                'rovalra-balance-tooltip-instant',
                wasHidden,
            );
            tooltip.style.transform = `translate(${left}px, ${top}px)`;
            tooltip.classList.add('rovalra-balance-tooltip-visible');
        });
        svg.addEventListener('mouseleave', () => {
            hoveredIndex = null;
            svg.classList.remove('rovalra-balance-hovering');
            tooltip.classList.remove('rovalra-balance-tooltip-visible');
        });
        svg.addEventListener('click', (event) => {
            const index = indexAt(event);
            const next = points[index].transactions.length ? index : null;
            selected = next === selected ? null : next;
            draw();
            onSelect(selected === null ? null : points[selected]);
        });
    };

    const labelCount = Math.min(6, points.length);
    for (let i = 0; i < labelCount; i++) {
        const index = Math.round(
            (i / Math.max(1, labelCount - 1)) * (points.length - 1),
        );
        const label = document.createElement('span');
        label.textContent = formatDay(points[index].day);
        labels.appendChild(label);
    }

    const graph = document.createElement('div');
    graph.className = 'rovalra-balance-graph';
    graph.append(plot, labels);
    wrapper.append(axis, graph);
    observeResize(plot, draw);
    requestAnimationFrame(draw);
    return wrapper;
}

function createStat(label, content) {
    const stat = document.createElement('div');
    stat.className = 'rovalra-balance-stat';
    const caption = document.createElement('span');
    caption.className = 'rovalra-balance-muted';
    caption.textContent = label;
    stat.append(caption, content);
    return stat;
}

function createStats(points, startBalance) {
    const stats = document.createElement('div');
    stats.className = 'rovalra-balance-stats';
    const balances = points.map((p) => p.balance);
    const now = balances[balances.length - 1];
    stats.append(
        createStat(ts('balanceHistory.start'), createAmount(startBalance)),
        createStat(ts('balanceHistory.now'), createAmount(now)),
        createStat(
            ts('balanceHistory.change'),
            createAmount(now - startBalance, { signed: true }),
        ),
        createStat(
            ts('balanceHistory.highest'),
            createAmount(Math.max(...balances)),
        ),
        createStat(
            ts('balanceHistory.lowest'),
            createAmount(Math.min(...balances)),
        ),
    );
    return stats;
}

function createRowThumbnail({ thumbnailType, thumbnailId, name }) {
    const wrapper = document.createElement('div');
    wrapper.className = 'rovalra-balance-row-thumb';
    if (!thumbnailType) return wrapper;
    if (thumbnailType === 'AvatarHeadshot') {
        wrapper.classList.add('rovalra-balance-row-thumb-round');
    }
    const show = (data) =>
        wrapper.replaceChildren(
            createThumbnailElement(data, name, 'rovalra-balance-row-image'),
        );
    show({ state: 'Pending', thumbnailType });
    getQueuedThumbnail(thumbnailId, thumbnailType).then((data) =>
        show(data || { state: 'Error', thumbnailType }),
    );
    return wrapper;
}

function createTransactionList(transactions) {
    const list = document.createElement('ul');
    list.className = 'rovalra-balance-list';
    transactions.forEach((transaction) => {
        const row = document.createElement('li');
        row.className = 'rovalra-balance-row';
        const main = document.createElement('div');
        main.className = 'rovalra-balance-row-main';
        const name = document.createElement('span');
        name.className = 'text-overflow';
        name.textContent = transaction.name || transaction.type;
        name.title = name.textContent;
        const meta = document.createElement('span');
        meta.className = 'rovalra-balance-muted text-overflow';
        meta.textContent = transaction.type;
        main.append(name, meta);
        row.append(
            createRowThumbnail(transaction),
            main,
            createAmount(transaction.amount, { signed: true }),
        );
        list.appendChild(row);
    });
    return list;
}

// The transactions of the day picked on the graph. Nothing shows until a day
// is picked, and picking it again hides it.
function renderChanges(container, selectedPoint) {
    if (!selectedPoint) {
        container.replaceChildren();
        return;
    }
    const title = document.createElement('span');
    title.className = 'text-label-medium';
    title.textContent = formatDay(selectedPoint.day, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    });
    container.replaceChildren(
        title,
        createTransactionList(selectedPoint.transactions),
    );
}

function createSection() {
    const section = document.createElement('section');
    section.setAttribute(SECTION_MARKER, 'true');
    section.className = 'rovalra-balance-history';

    const header = document.createElement('div');
    header.className = 'rovalra-balance-header';
    const titleGroup = document.createElement('div');
    titleGroup.className = 'rovalra-balance-title-group';
    const title = document.createElement('h3');
    const logo = document.createElement('img');
    logo.dataset.rovalraAsset = 'rovalraIcon';
    logo.src = getAssets().rovalraIcon;
    logo.alt = '';
    logo.className = 'rovalra-balance-logo';
    title.append(logo, document.createTextNode(ts('balanceHistory.title')));
    const note = document.createElement('small');
    note.className = 'rovalra-balance-muted';
    note.textContent = ts('balanceHistory.disclaimer');
    titleGroup.append(title, note);
    header.appendChild(titleGroup);

    const body = document.createElement('div');
    body.className = 'rovalra-balance-body';
    section.append(header, body);
    return { section, header, body };
}

async function addBalanceSection(table) {
    if (document.querySelector(`section[${SECTION_MARKER}]`)) return;
    const { section, header, body } = createSection();
    table.insertAdjacentElement('afterend', section);

    const userId = await getAuthenticatedUserId();
    if (!userId) return;

    let range = DEFAULT_RANGE;
    let loadId = 0;

    let statusElement = null;
    let hasGraph = false;

    const createStatus = (text) => {
        statusElement = document.createElement('div');
        statusElement.className =
            'rovalra-balance-muted rovalra-balance-status';
        statusElement.textContent = text || '';
        statusElement.hidden = !text;
        return statusElement;
    };

    const setStatus = (text) => {
        if (!statusElement) return;
        statusElement.textContent = text || '';
        statusElement.hidden = !text;
    };

    const showLoading = (text) => {
        hasGraph = false;
        body.replaceChildren(
            createStatus(text),
            createShimmerBlock({ width: '100%', height: `${CHART_HEIGHT}px` }),
        );
    };

    const render = (records, balance, days, statusText) => {
        const { points, startBalance } = buildSeries(records, balance, days);
        const changes = document.createElement('div');
        changes.className = 'rovalra-balance-changes';
        hasGraph = true;
        body.replaceChildren(
            createStatus(statusText),
            createStats(points, startBalance),
            createChart(points, (point) => renderChanges(changes, point)),
            changes,
        );
    };

    const load = async () => {
        const id = ++loadId;
        const selected = RANGES.find((r) => r.value === range);
        const since = addDays(startOfDay(Date.now()), -(selected.days - 1));
        let progress = { done: 0, total: null, failed: [] };
        let rateLimited = false;

        const statusText = () => {
            const { done, total, failed } = progress;
            const finished = total !== null && done >= total;
            if (rateLimited) return ts('balanceHistory.rateLimited');
            if (total === null) {
                return hasGraph
                    ? ts('balanceHistory.checking')
                    : ts('balanceHistory.loadingStart');
            }
            if (!finished) return ts('balanceHistory.loading', { done, total });
            if (failed.length) return ts('balanceHistory.partial');
            return null;
        };

        const scan = {
            isActive: () => id === loadId && section.isConnected,
            onRateLimit: (isLimited) => {
                if (id !== loadId || rateLimited === isLimited) return;
                rateLimited = isLimited;
                setStatus(statusText());
            },
        };

        showLoading(statusText());

        try {
            const currency = await requestWithRetry(
                {
                    subdomain: 'economy',
                    endpoint: `/v1/users/${userId}/currency`,
                },
                scan,
            );
            const balance = currency?.robux ?? 0;

            // Draw from what's saved straight away, then redraw as each
            // transaction type finishes loading.
            await loadTransactions(
                userId,
                selected,
                since,
                scan,
                (records, update) => {
                    if (id !== loadId) return;
                    progress = update;
                    const finished =
                        update.total !== null && update.done >= update.total;
                    if (!records.length && !finished) {
                        showLoading(statusText());
                    } else {
                        render(records, balance, selected.days, statusText());
                    }
                },
            );
        } catch (error) {
            if (error instanceof CancelledError || id !== loadId) return;
            console.error('RoValra: Failed to load balance history', error);
            if (hasGraph) {
                setStatus(ts('balanceHistory.partial'));
                return;
            }
            const message = document.createElement('div');
            message.className = 'rovalra-balance-muted';
            message.textContent = ts('balanceHistory.failed');
            body.replaceChildren(message);
        }
    };

    const dropdown = createDropdown({
        items: RANGES.map((r) => ({ label: ts(r.label), value: r.value })),
        initialValue: range,
        onValueChange: (value) => {
            range = value;
            load();
        },
    });
    dropdown.element.classList.add('rovalra-balance-range');
    header.appendChild(dropdown.element);

    load();
}

function processSummary(row) {
    if (!window.location.pathname.startsWith('/transactions')) return;
    const table = row.closest('#transactions-web-app .summary table.summary');
    if (table) addBalanceSection(table);
}

export async function init() {
    if (!(await settings.balanceHistoryEnabled)) return;
    observeElement(ROW_SELECTOR, processSummary, { multiple: true });
}
