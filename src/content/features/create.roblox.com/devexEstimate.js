import { callRobloxApiJson } from '../../core/api.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { ts } from '../../core/locale/i18n.js';
import { createAssetIcon } from '../../core/ui/general/toast.js';
import { getCreatorHubUniverseIdFromUrl } from '../../core/idExtractor.js';
import {
    DEVEX_PAYOUT_METHOD_OPTIONS,
    convertCurrencyAmount,
    formatDisplayCurrency,
    getDevexPayoutBreakdown,
    getDevexRates,
    getRobuxFiatSettings,
} from '../../core/transactions/fiat.js';

const PAGES = [
    {
        path: /\/monetization\/overview\/?$/,
        metric: 'DailyRevenue',
        splitEligible: true,
        tooltip: 'devexEstimate.tooltip',
    },
    {
        path: /\/monetization\/creator-rewards\/?$/,
        metric: 'PayoutRobuxV2',
        splitEligible: false,
        // Creator Rewards opens on the last 90 days instead of 28.
        defaultRangeDays: 90,
        tooltip: 'devexEstimate.rewardsTooltip',
    },
    {
        path: /\/monetization\/immersive-ads\/?$/,
        metric: 'AdsPublisherReportingTotalRevenueRobux',
        splitEligible: false,
        isAds: true,
        tooltip: 'devexEstimate.adsTooltip',
    },
];
const CARD_CLASS = 'rovalra-devex-estimate';
const DAY_MS = 24 * 60 * 60 * 1000;
const POLL_DELAY_MS = 1000;
const MAX_POLLS = 20;
const QUERY_FALLBACK_DELAY_MS = 2000;
// Extra days asked for when building a query, since some metrics lag behind.
const QUERY_LAG_BUFFER_DAYS = 7;
const QUERY_STORAGE_PREFIX = 'rovalra-devex-query';
const QUERY_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const RANGE_WATCH_MS = 400;
const DEFAULT_RANGE_DAYS = 28;
const ELIGIBLE_COUNTRY = 'US';
const ELIGIBLE_AGE_GROUPS = ['Age18AndOverToUnder21', 'Age21OrOver'];
const ELIGIBLE_SOURCES = ['GamePass', 'DevProduct', 'Subscription'];
const US_RATE_ANNOUNCEMENT_URL =
    'https://devforum.roblox.com/t/introducing-the-us-18-devex-rate-earn-42-more-on-spend-from-18-us-players/4607091';

let anchorRequest = null;
let tooltipRequest = null;
let tooltipRate = null;
let hoveringRobuxChart = false;
let pageQuery = null;
// Last query for a preset range (not Custom), used to rebuild other presets.
let presetQuery = null;
let featureEnabled = false;
let renderId = 0;

function getPage() {
    return PAGES.find((page) => page.path.test(location.pathname)) || null;
}

function getPageUniverseId() {
    return getPage() ? getCreatorHubUniverseIdFromUrl() : null;
}

function getQueryStorageKey(universeId, metric) {
    return `${QUERY_STORAGE_PREFIX}:${universeId}:${metric}`;
}

// Creator Hub can reuse cached data on reload and skip the request we listen
// for, so the last query seen for this page and range is saved and replayed.
function saveQuery(detail) {
    try {
        localStorage.setItem(
            getQueryStorageKey(detail.universeId, detail.query.metric),
            JSON.stringify({
                search: location.search,
                query: detail.query,
                savedAt: Date.now(),
            }),
        );
    } catch {
        // Storage can be unavailable; the live request still works.
    }
}

function hasCurrentQuery(page, universeId) {
    return (
        pageQuery?.query?.metric === page.metric &&
        String(pageQuery.universeId) === universeId &&
        pageQuery.search === location.search
    );
}

function getSavedQuery(universeId, metric) {
    try {
        const saved = JSON.parse(
            localStorage.getItem(getQueryStorageKey(universeId, metric)),
        );
        return saved?.query &&
            saved.search === location.search &&
            Date.now() - saved.savedAt < QUERY_MAX_AGE_MS
            ? saved.query
            : null;
    } catch {
        return null;
    }
}

// Builds the query for the newly selected range from the last one the page
// made, keeping its filters and end date.
function getShiftedQuery(page, universeId) {
    const custom = getCustomRange();
    const base = [presetQuery, pageQuery].find(
        (candidate) =>
            candidate?.query?.metric === page.metric &&
            String(candidate.universeId) === universeId,
    );
    if (custom && base) {
        return {
            ...base.query,
            startTime: custom.start.toISOString(),
            endTime: custom.end.toISOString(),
        };
    }

    const rangeDays = getRangeDays();
    if (
        !rangeDays ||
        presetQuery?.query?.metric !== page.metric ||
        String(presetQuery.universeId) !== universeId
    ) {
        return null;
    }
    const end = new Date(presetQuery.query.endTime);
    return {
        ...presetQuery.query,
        startTime: new Date(end - (rangeDays - 1) * DAY_MS).toISOString(),
    };
}

// Builds a query from the URL alone, for when the page hasn't asked for the
// data yet (charts lower on the page only load once scrolled into view).
function buildQuery(page) {
    const custom = getCustomRange();
    if (custom) {
        return {
            metric: page.metric,
            granularity: 'METRIC_GRANULARITY_ONE_DAY',
            startTime: custom.start.toISOString(),
            endTime: custom.end.toISOString(),
        };
    }
    const rangeDays = getRangeDays();
    if (!rangeDays) return null;
    const today = new Date();
    const end = Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate(),
    );
    return {
        metric: page.metric,
        granularity: 'METRIC_GRANULARITY_ONE_DAY',
        startTime: new Date(
            end - (rangeDays + QUERY_LAG_BUFFER_DAYS) * DAY_MS,
        ).toISOString(),
        endTime: new Date(end).toISOString(),
        endsAtLatestData: true,
    };
}

// The page ends its range on the latest day with data, so a built query is
// moved to end there too.
function withoutLatestFlag(query) {
    const rest = { ...query };
    delete rest.endsAtLatestData;
    return rest;
}

function endAtLatestData(query, values) {
    if (!query.endsAtLatestData) return query;
    const rest = withoutLatestFlag(query);
    const latest = Math.max(
        ...values.flatMap((value) =>
            value.dataPoints.map((point) => new Date(point.time).getTime()),
        ),
    );
    return Number.isFinite(latest)
        ? { ...rest, endTime: new Date(latest).toISOString() }
        : rest;
}

// Creator Hub can reuse cached data and skip the request we listen for, so
// when no fresh query arrives the estimate asks for the data itself.
async function loadFallbackQuery(stats) {
    const page = getPage();
    const universeId = getPageUniverseId();
    if (!page || !universeId || hasCurrentQuery(page, universeId)) return;

    const search = location.search;
    const query =
        getSavedQuery(universeId, page.metric) ||
        getShiftedQuery(page, universeId) ||
        buildQuery(page);
    if (!query) return;

    const values = await queryRevenue(
        universeId,
        withoutLatestFlag(query),
    ).catch(() => null);
    if (!values || search !== location.search) return;
    if (hasCurrentQuery(page, universeId)) return;
    pageQuery = {
        universeId,
        query: endAtLatestData(query, values),
        values,
        search,
        receivedAt: Date.now(),
    };
    if (isPresetRange()) presetQuery = pageQuery;
    if (stats.isConnected) renderEstimate(stats);
}

function watchRange(stats) {
    let lastSearch = location.search;
    let fallbackTimer = null;
    const timer = setInterval(() => {
        if (!stats.isConnected) {
            clearInterval(timer);
            clearTimeout(fallbackTimer);
            return;
        }
        if (location.search === lastSearch) return;
        lastSearch = location.search;

        // The page may have fetched the new range just before the URL changed.
        if (pageQuery && Date.now() - pageQuery.receivedAt < 1000) {
            pageQuery.search = location.search;
        }
        renderEstimate(stats);
        clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(
            () => loadFallbackQuery(stats),
            QUERY_FALLBACK_DELAY_MS,
        );
    }, RANGE_WATCH_MS);
}

async function queryRevenue(universeId, query) {
    for (let i = 0; i < MAX_POLLS; i++) {
        const data = await callRobloxApiJson({
            subdomain: 'apis',
            endpoint: `/analytics-query-gateway/v1/metrics/resource/RESOURCE_TYPE_UNIVERSE/id/${universeId}`,
            method: 'POST',
            body: {
                resourceType: 'RESOURCE_TYPE_UNIVERSE',
                resourceId: String(universeId),
                query: {
                    metric: 'DailyRevenue',
                    granularity: 'METRIC_GRANULARITY_ONE_DAY',
                    ...query,
                },
            },
        });
        if (data?.operation?.done) {
            return data.operation.queryResult?.values || [];
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_DELAY_MS));
    }
    throw new Error('RoValra: Revenue query timed out');
}

function sumRevenue(values, since = null) {
    return values.reduce(
        (total, value) =>
            total +
            value.dataPoints.reduce(
                (sum, point) =>
                    !since || new Date(point.time) >= since
                        ? sum + (point.value || 0)
                        : sum,
                0,
            ),
        0,
    );
}

// Days in the selected range, read from the URL. Pages don't always ask for
// the previous period too, so the query length alone can't be trusted.
function getRangeDays() {
    const rangeType = new URLSearchParams(location.search).get('rangeType');
    if (!rangeType) return getPage()?.defaultRangeDays || DEFAULT_RANGE_DAYS;
    if (rangeType === 'Custom' || /month|year/i.test(rangeType)) return null;
    const count = Number(rangeType.match(/\d+/)?.[0]);
    if (!count) return null;
    return /week/i.test(rangeType) ? count * 7 : count;
}

// A Custom range keeps its dates in the URL as minTime and maxTime (ms).
function getCustomRange() {
    const params = new URLSearchParams(location.search);
    if (params.get('rangeType') !== 'Custom') return null;
    const start = new Date(Number(params.get('minTime')));
    const end = new Date(Number(params.get('maxTime')));
    if (!params.get('minTime') || !params.get('maxTime')) return null;
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return null;
    }
    return start <= end ? { start, end } : null;
}

function isPresetRange() {
    return new URLSearchParams(location.search).get('rangeType') !== 'Custom';
}

function getSelectedPeriodStart(query) {
    const rangeType = new URLSearchParams(location.search).get('rangeType');
    if (rangeType === 'Custom') {
        return getCustomRange()?.start || new Date(query.startTime);
    }

    const end = new Date(query.endTime);
    const start = new Date(query.startTime);
    const rangeDays = getRangeDays();
    if (rangeDays) {
        const periodStart = new Date(end - (rangeDays - 1) * DAY_MS);
        return periodStart > start ? periodStart : start;
    }
    const days = Math.round((end - start) / DAY_MS) + 1;
    return new Date(end - (Math.floor(days / 2) - 1) * DAY_MS);
}

async function getEligibleRobux(universeId, query, periodStart) {
    const filters = query.filter || [];
    const countryFilter = filters.find((f) => f.dimension === 'Country');
    const ageFilter = filters.find((f) => f.dimension.startsWith('AgeGroup'));
    const sourceFilter = filters.find((f) => f.dimension === 'RevenueSource');

    if (countryFilter && !countryFilter.values.includes(ELIGIBLE_COUNTRY)) {
        return {};
    }
    const ageGroups = ageFilter
        ? ELIGIBLE_AGE_GROUPS.filter((age) => ageFilter.values.includes(age))
        : ELIGIBLE_AGE_GROUPS;
    const sources = sourceFilter
        ? ELIGIBLE_SOURCES.filter((source) =>
              sourceFilter.values.includes(source),
          )
        : ELIGIBLE_SOURCES;
    if (!ageGroups.length || !sources.length) return {};

    const values = await queryRevenue(universeId, {
        breakdown: [{ dimensions: ['AgeGroupV2'] }],
        filter: [
            ...filters.filter(
                (f) => ![countryFilter, ageFilter, sourceFilter].includes(f),
            ),
            { dimension: 'Country', values: [ELIGIBLE_COUNTRY] },
            { dimension: 'RevenueSource', values: sources },
        ],
        granularity: query.granularity,
        startTime: periodStart.toISOString(),
        endTime: query.endTime,
    });

    return Object.fromEntries(
        ageGroups.map((age) => [
            age,
            sumRevenue(
                values.filter(
                    (value) => value.breakdownValue?.[0]?.value === age,
                ),
            ),
        ]),
    );
}

async function getRewardsRobux(universeId, query, periodStart) {
    const values = await queryRevenue(universeId, {
        metric: 'PayoutRobuxV2',
        breakdown: [],
        granularity: query.granularity,
        startTime: periodStart.toISOString(),
        endTime: query.endTime,
    });
    return sumRevenue(values);
}

// Robux earned from ads shown in the experience (Ads page of the Creator Hub).
// They are not part of DailyRevenue, so they are added on top like rewards.
async function getAdsRobux(universeId, query, periodStart) {
    const values = await queryRevenue(universeId, {
        metric: 'AdsPublisherReportingTotalRevenueRobux',
        breakdown: [],
        granularity: query.granularity,
        startTime: periodStart.toISOString(),
        endTime: query.endTime,
    });
    return sumRevenue(values);
}

async function getEstimate({ universeId, query, values }, page) {
    const periodStart = getSelectedPeriodStart(query);
    const pageRobux = sumRevenue(values, periodStart);
    const spentRobux = page.splitEligible ? pageRobux : 0;

    const [eligibleByAge, rewardsRobux, adsRobux] = await Promise.all([
        page.splitEligible
            ? getEligibleRobux(universeId, query, periodStart)
            : {},
        page.splitEligible
            ? getRewardsRobux(universeId, query, periodStart).catch(() => 0)
            : page.isAds
              ? 0
              : pageRobux,
        page.splitEligible
            ? getAdsRobux(universeId, query, periodStart).catch(() => 0)
            : page.isAds
              ? pageRobux
              : 0,
    ]);
    const totalRobux = spentRobux + rewardsRobux + adsRobux;
    const { standardRate, premiumRate } = await getDevexRates();

    const eligibleRobux = Object.values(eligibleByAge).reduce(
        (sum, robux) => sum + robux,
        0,
    );
    const premiumRobux = Math.min(spentRobux, eligibleRobux);
    const regularRobux = Math.max(0, spentRobux - premiumRobux);
    const spentUsd = premiumRobux * premiumRate + regularRobux * standardRate;

    return {
        periodStart,
        periodEnd: getCustomRange()?.end || new Date(query.endTime),
        spentRobux,
        rewardsRobux,
        adsRobux,
        totalRobux,
        eligibleByAge,
        premiumRobux,
        regularRobux,
        standardRate,
        premiumRate,
        chartRateUsd: spentRobux ? spentUsd / spentRobux : standardRate,
        revenueUsd: spentUsd + (rewardsRobux + adsRobux) * standardRate,
    };
}

function createRobuxIcon() {
    const icon = document.createElement('span');
    icon.className =
        'grow-0 shrink-0 basis-auto icon icon-filled-robux size-[var(--icon-size-medium)] content-emphasis';
    return icon;
}

function createStat(label, value, showRobuxIcon) {
    const stat = document.createElement('span');
    stat.className = 'block min-width-0 max-width-full';

    const labelElement = document.createElement('span');
    labelElement.className = 'block text-body-medium content-default';
    labelElement.textContent = label;

    const valueRow = document.createElement('span');
    valueRow.className = 'flex wrap items-center gap-y-xsmall';

    const valueElement = document.createElement('span');
    valueElement.className = `text-heading-medium [line-height:135%] content-emphasis padding-right-small ${showRobuxIcon ? 'padding-left-xsmall' : ''}`;
    valueElement.textContent = value;

    if (showRobuxIcon) valueRow.append(createRobuxIcon());
    valueRow.append(valueElement);
    stat.append(labelElement, valueRow);
    return stat;
}

function createStatusText(text) {
    const status = document.createElement('span');
    status.className = 'text-body-medium content-muted';
    status.textContent = text;
    return status;
}

const TABLE_CELL_CLASS =
    'foundation-web-table-cell foundation-web-table-row-divider padding-x-large padding-y-large text-body-medium content-default [word-break:break-word] text-align-y-center';
const TABLE_HEADER_CLASS =
    'foundation-web-table-header-cell foundation-web-table-header-cell-divider padding-x-large padding-y-large content-muted bg-none relative text-align-y-center';

function createRobuxValue(robux) {
    const value = document.createElement('div');
    value.className = 'flex items-center justify-end gap-xxsmall';
    const icon = document.createElement('span');
    icon.className =
        'grow-0 shrink-0 basis-auto icon icon-filled-robux size-[var(--icon-size-small)]';
    const text = document.createElement('span');
    text.textContent = robux;
    value.append(icon, text);
    return value;
}

function createBreakdownRow({
    icon,
    label,
    source,
    robux,
    rate,
    amount,
    total,
}) {
    const row = document.createElement('tr');
    row.className = 'foundation-web-table-row';

    const item = document.createElement('td');
    item.className = `${TABLE_CELL_CLASS} text-align-x-start`;
    const itemContent = document.createElement('div');
    itemContent.className = 'flex items-center gap-small';
    if (icon) {
        const iconElement = document.createElement('span');
        iconElement.className = `grow-0 shrink-0 basis-auto icon icon-regular-${icon} size-[var(--icon-size-medium)] content-default`;
        iconElement.setAttribute('aria-hidden', 'true');
        itemContent.append(iconElement);
    }
    const text = document.createElement('span');
    text.className = 'flex flex-col min-width-0';
    const labelElement = document.createElement('span');
    labelElement.className = total
        ? 'text-label-medium content-emphasis'
        : 'text-body-medium content-emphasis';
    labelElement.textContent = label;
    text.append(labelElement);
    if (source) {
        const sourceElement = document.createElement('span');
        sourceElement.className = 'text-caption-medium content-muted';
        sourceElement.textContent = source;
        text.append(sourceElement);
    }
    itemContent.append(text);
    item.append(itemContent);

    const cell = (content, className = '') => {
        const td = document.createElement('td');
        td.className = `${TABLE_CELL_CLASS} text-align-x-end text-no-wrap ${className}`;
        if (content instanceof Node) td.append(content);
        else td.textContent = content ?? '';
        return td;
    };

    row.append(
        item,
        cell(robux ? createRobuxValue(robux) : ''),
        cell(rate),
        cell(amount, total ? 'text-label-medium content-emphasis' : ''),
    );
    return row;
}

function createBreakdownTable(rows, details) {
    const container = document.createElement('div');
    container.className =
        'MuiTableContainer-root radius-large stroke-standard stroke-default width-full scroll-x';

    const surface = document.createElement('div');
    surface.className = 'width-full bg-none';

    const table = document.createElement('table');
    table.className = `${CARD_CLASS}-breakdown-table foundation-web-table width-full content-default`;

    const head = document.createElement('thead');
    head.className = 'foundation-web-table-header';
    const headRow = document.createElement('tr');
    headRow.className = 'foundation-web-table-row';
    ['item', 'robux', 'rate', 'amount'].forEach((key, index) => {
        const th = document.createElement('th');
        th.className = `${TABLE_HEADER_CLASS} ${index ? 'text-align-x-end' : 'text-align-x-start'}`;
        const label = document.createElement('span');
        label.className = 'text-label-medium content-default';
        label.textContent = ts(`devexEstimate.breakdown.columns.${key}`);
        th.append(label);
        headRow.append(th);
    });
    head.append(headRow);

    const body = document.createElement('tbody');
    body.className = 'foundation-web-table-body';
    body.append(...rows.map(createBreakdownRow));
    table.append(head, body);
    surface.append(table);
    container.append(surface);

    const wrapper = document.createElement('div');
    wrapper.append(
        container,
        createCollapsible('details', details, 'padding-top-medium'),
    );
    return wrapper;
}

const openSections = { breakdown: false, details: false };

function createCollapsible(key, content, className) {
    const section = document.createElement('div');
    section.className = `${CARD_CLASS}-collapsible ${className}`;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = `${CARD_CLASS}-collapsible-toggle flex items-center gap-xsmall bg-none stroke-none padding-none cursor-pointer text-label-medium content-default`;

    const toggleText = document.createElement('span');
    const chevron = document.createElement('span');
    chevron.className =
        'icon icon-regular-chevron-large-down size-[var(--icon-size-small)]';
    toggle.append(toggleText, chevron);

    const list = document.createElement('div');
    list.className = 'padding-top-small';
    list.append(content);

    const update = () => {
        const open = openSections[key];
        list.hidden = !open;
        section.classList.toggle(`${CARD_CLASS}-collapsible-open`, open);
        toggleText.textContent = ts(
            `devexEstimate.${key}.${open ? 'hide' : 'show'}`,
        );
        toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => {
        openSections[key] = !openSections[key];
        update();
    });
    update();

    section.append(toggle, list);
    return section;
}

function createDetails(items) {
    const list = document.createElement('div');
    list.className = 'flex flex-col gap-small';

    items.forEach(({ icon, text, links = [] }) => {
        const item = document.createElement('div');
        item.className = 'flex items-start gap-small';

        const iconElement = document.createElement('span');
        iconElement.className = `grow-0 shrink-0 basis-auto icon icon-regular-${icon} size-[var(--icon-size-medium)] content-default`;
        iconElement.setAttribute('aria-hidden', 'true');

        const textElement = document.createElement('span');
        textElement.className = 'text-body-small content-default';
        textElement.append(text);

        links.forEach(({ label, href, external }) => {
            const link = document.createElement('a');
            link.className =
                'foundation-web-link content-emphasis underline padding-left-xsmall';
            link.href = href;
            link.textContent = label;
            if (external) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
            textElement.append(link);
        });

        item.append(iconElement, textElement);
        list.append(item);
    });

    return list;
}

function updateRange(stats, start, end) {
    const range = stats
        .closest(`.${CARD_CLASS}`)
        ?.querySelector(`.${CARD_CLASS}-range`);
    if (!range) return;

    const formatDate = (date) =>
        new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeZone: 'UTC',
        }).format(date);
    const days = Math.round((end - start) / DAY_MS) + 1;

    const isCustom =
        new URLSearchParams(location.search).get('rangeType') === 'Custom';
    range.textContent = ts(
        isCustom ? 'devexEstimate.rangeCustom' : 'devexEstimate.range',
        { count: days },
    );
    range.dataset.dates = ts('devexEstimate.rangeDates', {
        start: formatDate(start),
        end: formatDate(end),
        interpolation: { escapeValue: false },
    });
    range.setAttribute('aria-label', range.dataset.dates);
    range.hidden = false;
}

async function renderEstimate(stats) {
    const id = ++renderId;
    const formatRobux = (amount) =>
        new Intl.NumberFormat().format(Math.round(amount));

    const page = getPage();
    const universeId = getPageUniverseId();
    if (!page || !hasCurrentQuery(page, universeId)) {
        stats.replaceChildren(createStatusText(ts('devexEstimate.loading')));
        return;
    }

    try {
        const estimate = await getEstimate(pageQuery, page);
        const { robuxFiatDisplayCurrency: currency = 'USD' } =
            await getRobuxFiatSettings();
        const earnings = await convertCurrencyAmount(
            estimate.revenueUsd,
            'USD',
            currency,
        );
        const payoutBreakdown = await getDevexPayoutBreakdown(
            estimate.revenueUsd,
            currency,
        );
        const toCurrency = (usd) =>
            estimate.revenueUsd ? (usd * earnings) / estimate.revenueUsd : 0;
        const payout = payoutBreakdown
            ? toCurrency(payoutBreakdown.payoutUsd)
            : null;
        if (id !== renderId) return;
        if (!Number.isFinite(earnings)) throw new Error('No conversion rate');

        updateRange(stats, estimate.periodStart, estimate.periodEnd);

        tooltipRate = estimate.revenueUsd
            ? {
                  currency,
                  perRobux:
                      (estimate.chartRateUsd * earnings) / estimate.revenueUsd,
              }
            : null;

        stats.replaceChildren(
            ...[
                createStat(
                    ts('devexEstimate.earnings'),
                    formatDisplayCurrency(earnings, currency),
                ),
                Number.isFinite(payout) &&
                    createStat(
                        ts('devexEstimate.payout'),
                        formatDisplayCurrency(payout, currency),
                    ),
                page.splitEligible &&
                    createStat(
                        ts('devexEstimate.eligibleRobux'),
                        formatRobux(estimate.premiumRobux),
                        true,
                    ),
                page.splitEligible &&
                    createStat(
                        ts('devexEstimate.standardRobux'),
                        formatRobux(estimate.regularRobux),
                        true,
                    ),
                !page.isAds &&
                    createStat(
                        ts('devexEstimate.rewardsRobux'),
                        formatRobux(estimate.rewardsRobux),
                        true,
                    ),
                estimate.adsRobux > 0 &&
                    createStat(
                        ts('devexEstimate.adsRobux'),
                        formatRobux(estimate.adsRobux),
                        true,
                    ),
            ].filter(Boolean),
        );

        const format = (amount) => formatDisplayCurrency(amount, currency);
        const formatRate = (rate) => `$${rate.toFixed(4)}`;
        const formatPercent = (percent) => `${Number(percent.toFixed(2))}%`;
        const bd = (key, options = {}) =>
            ts(`devexEstimate.breakdown.${key}`, {
                ...options,
                interpolation: { escapeValue: false },
            });

        const rows = page.splitEligible
            ? [
                  {
                      icon: 'person',
                      label: ts('devexEstimate.eligibleRobux'),
                      source: bd('eligibleSource'),
                      robux: formatRobux(estimate.premiumRobux),
                      rate: formatRate(estimate.premiumRate),
                      amount: format(
                          toCurrency(
                              estimate.premiumRobux * estimate.premiumRate,
                          ),
                      ),
                  },
                  {
                      icon: 'two-people',
                      label: ts('devexEstimate.standardRobux'),
                      source: bd('otherSource'),
                      robux: formatRobux(estimate.regularRobux),
                      rate: formatRate(estimate.standardRate),
                      amount: format(
                          toCurrency(
                              estimate.regularRobux * estimate.standardRate,
                          ),
                      ),
                  },
              ]
            : [];
        if (!page.isAds) {
            rows.push({
                icon: 'trophy',
                label: bd('robux'),
                source: bd('rewardsSource'),
                robux: formatRobux(estimate.rewardsRobux),
                rate: formatRate(estimate.standardRate),
                amount: format(
                    toCurrency(estimate.rewardsRobux * estimate.standardRate),
                ),
            });
        }
        if (estimate.adsRobux > 0) {
            rows.push({
                icon: 'megaphone',
                label: ts('devexEstimate.adsRobux'),
                source: bd('adsSource'),
                robux: formatRobux(estimate.adsRobux),
                rate: formatRate(estimate.standardRate),
                amount: format(
                    toCurrency(estimate.adsRobux * estimate.standardRate),
                ),
            });
        }
        rows.push({
            icon: 'robux',
            label: ts('devexEstimate.earnings'),
            robux: formatRobux(estimate.totalRobux),
            amount: format(earnings),
            total: true,
        });

        if (payoutBreakdown) {
            const { fees } = payoutBreakdown;
            const methodLabel =
                DEVEX_PAYOUT_METHOD_OPTIONS.find(
                    (option) => option.value === payoutBreakdown.method,
                )?.label || payoutBreakdown.method;
            const feeRate = [
                fees.flat || !fees.percent ? `$${fees.flat}` : null,
                fees.percent ? formatPercent(fees.percent) : null,
            ]
                .filter(Boolean)
                .join(' + ');

            rows.push(
                {
                    icon: 'building-bank',
                    label: bd('tax'),
                    source: bd('taxSource'),
                    rate: formatPercent(payoutBreakdown.withholdingRate * 100),
                    amount: `−${format(toCurrency(payoutBreakdown.tax))}`,
                },
                {
                    icon: 'wallet',
                    label: bd('fee', { method: methodLabel }),
                    source: bd('feeSource'),
                    rate: fees.cap
                        ? bd('feeCap', { fee: feeRate, cap: `$${fees.cap}` })
                        : feeRate,
                    amount: `−${format(toCurrency(payoutBreakdown.fee))}`,
                },
            );
            if (payoutBreakdown.exchangePercent) {
                rows.push({
                    icon: 'globe-simplified',
                    label: bd('exchange'),
                    source: bd('exchangeSource'),
                    rate: formatPercent(payoutBreakdown.exchangePercent),
                    amount: `−${format(toCurrency(payoutBreakdown.exchangeFee))}`,
                });
            }
            rows.push({
                icon: 'circle-dollar-sign',
                label: ts('devexEstimate.payout'),
                amount: format(payout),
                total: true,
            });
        }

        const experiencePath = `/dashboard/creations/experiences/${universeId}`;
        const link = (key, href, external = false) => ({
            label: bd(`links.${key}`),
            href,
            external,
        });
        const details = [];
        if (page.splitEligible) {
            details.push(
                {
                    icon: 'person',
                    text: bd('details.eligible', {
                        young: formatRobux(
                            estimate.eligibleByAge.Age18AndOverToUnder21 || 0,
                        ),
                        adult: formatRobux(
                            estimate.eligibleByAge.Age21OrOver || 0,
                        ),
                        percent: formatPercent(
                            estimate.spentRobux
                                ? (estimate.premiumRobux /
                                      estimate.spentRobux) *
                                      100
                                : 0,
                        ),
                    }),
                    links: [
                        link(
                            'demographics',
                            `${experiencePath}/analytics/audience`,
                        ),
                    ],
                },
                {
                    icon: 'trophy',
                    text: bd('details.rewards'),
                    links: [
                        link(
                            'creatorRewards',
                            `${experiencePath}/monetization/creator-rewards`,
                        ),
                        link('announcement', US_RATE_ANNOUNCEMENT_URL, true),
                    ],
                },
            );
            if (estimate.adsRobux > 0) {
                details.push({
                    icon: 'megaphone',
                    text: bd('details.ads'),
                });
            }
        } else if (page.isAds) {
            details.push({
                icon: 'megaphone',
                text: bd('details.adsPage'),
            });
        } else {
            details.push({
                icon: 'trophy',
                text: bd('details.rewards'),
                links: [link('announcement', US_RATE_ANNOUNCEMENT_URL, true)],
            });
        }
        details.push({
            icon: 'robux',
            text: bd('details.rates', {
                premium: formatRate(estimate.premiumRate),
                standard: formatRate(estimate.standardRate),
            }),
            links: [link('devex', '/dashboard/devex')],
        });
        if (currency !== 'USD' && estimate.revenueUsd) {
            details.push({
                icon: 'globe-simplified',
                text: bd('details.exchange', {
                    currency,
                    rate: (earnings / estimate.revenueUsd).toFixed(4),
                }),
                links: [
                    link(
                        'rates',
                        'https://apis.rovalra.com/v1/currency/rates',
                        true,
                    ),
                ],
            });
        }
        if (payoutBreakdown) {
            details.push(
                {
                    icon: 'building-bank',
                    text: bd('details.tax'),
                    links: [link('taxes', '/dashboard/devex/taxes')],
                },
                {
                    icon: 'wallet',
                    text: bd('details.fees'),
                    links: [
                        link(
                            'fees',
                            'https://en.help.roblox.com/hc/en-us/articles/27985018895124',
                            true,
                        ),
                        link(
                            'settings',
                            'https://www.roblox.com/my/account?rovalra=transactions',
                            true,
                        ),
                    ],
                },
            );
        }

        stats
            .closest(`.${CARD_CLASS}`)
            ?.querySelector(`.${CARD_CLASS}-breakdown`)
            ?.remove();
        stats
            .closest(`.${CARD_CLASS}`)
            ?.append(
                createCollapsible(
                    'breakdown',
                    createBreakdownTable(rows, createDetails(details)),
                    `${CARD_CLASS}-breakdown padding-x-xxlarge padding-bottom-xxlarge`,
                ),
            );
    } catch (error) {
        if (id !== renderId) return;
        console.warn('RoValra: Failed to load DevEx estimate', error);
        stats.replaceChildren(createStatusText(ts('devexEstimate.loadFailed')));
    }
}

function addInfoTooltip(trigger, text) {
    let tooltip = null;

    const hide = () => {
        tooltip?.remove();
        tooltip = null;
    };

    const show = () => {
        if (tooltip) return;
        tooltip = document.createElement('div');
        tooltip.className = `${CARD_CLASS}-tooltip-popup foundation-web-portal-zindex bg-inverse-surface-0 padding-y-xsmall padding-x-small radius-small shadow-transient-low`;

        const arrow = document.createElement('span');
        arrow.className = `${CARD_CLASS}-tooltip-arrow`;

        const content = document.createElement('div');
        content.className = 'text-caption-medium content-inverse-default';
        content.textContent = typeof text === 'function' ? text() : text;

        tooltip.append(arrow, content);
        document.body.append(tooltip);

        const triggerRect = trigger.getBoundingClientRect();
        const center = triggerRect.left + triggerRect.width / 2;
        const left = Math.min(
            Math.max(16, center - tooltip.offsetWidth / 2),
            window.innerWidth - tooltip.offsetWidth - 16,
        );
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${triggerRect.bottom + 10}px`;
        arrow.style.left = `${center - left - 6.5}px`;
    };

    trigger.addEventListener('mouseenter', show);
    trigger.addEventListener('focus', show);
    trigger.addEventListener('mouseleave', hide);
    trigger.addEventListener('blur', hide);
    window.addEventListener('scroll', hide, { passive: true });
}

function createCard(page) {
    const card = document.createElement('div');
    card.className = `${CARD_CLASS} relative clip radius-[var(--size-300)] stroke-standard stroke-default`;
    card.dataset.metric = page.metric;

    const header = document.createElement('div');
    header.className =
        'flex items-center padding-x-xxlarge padding-top-xxlarge';

    const title = document.createElement('h6');
    title.className =
        'flex items-center min-width-0 min-height-[34px] margin-none text-heading-small content-emphasis';

    const titleText = document.createElement('span');
    titleText.className =
        'text-no-wrap text-truncate-end min-width-0 max-width-full block';
    titleText.textContent = ts('devexEstimate.title');

    const info = document.createElement('span');
    info.className =
        'inline-flex shrink-0 items-center justify-center min-width-500 min-height-500 cursor-pointer';
    info.tabIndex = 0;
    info.setAttribute('role', 'button');
    info.setAttribute('aria-label', ts(page.tooltip));
    addInfoTooltip(info, ts(page.tooltip));

    const infoIcon = document.createElement('span');
    infoIcon.className =
        'grow-0 shrink-0 basis-auto icon icon-regular-circle-i size-[var(--icon-size-medium)]';
    infoIcon.setAttribute('aria-hidden', 'true');

    info.append(infoIcon);
    const logo = createAssetIcon({
        altText: 'RoValra',
        width: '24px',
        height: '24px',
    });
    logo?.classList.add(`${CARD_CLASS}-logo`);

    title.append(...[logo, titleText, info].filter(Boolean));
    const range = document.createElement('span');
    range.className = `${CARD_CLASS}-range margin-left-auto text-no-wrap text-label-medium content-default cursor-pointer`;
    range.tabIndex = 0;
    range.hidden = true;
    addInfoTooltip(range, () => range.dataset.dates || '');

    header.append(title, range);

    const body = document.createElement('div');
    body.className =
        'flex wrap justify-between items-end gap-small padding-top-medium padding-bottom-large padding-x-xxlarge';

    const stats = document.createElement('div');
    stats.className = `${CARD_CLASS}-stats flex min-width-0 max-width-full justify-start wrap gap-x-large gap-y-small`;

    body.append(stats);
    card.append(header, body);
    renderEstimate(stats);
    setTimeout(() => loadFallbackQuery(stats), QUERY_FALLBACK_DELAY_MS);
    watchRange(stats);
    return card;
}

function addTooltipEstimate(element) {
    if (!tooltipRate || element.children.length) return;
    if (element.classList.contains(`${CARD_CLASS}-tooltip`)) return;

    const text = element.textContent.trim();
    if (!/^[\d,.]+$/.test(text)) return;

    if (!hoveringRobuxChart) return;
    if (
        element.nextElementSibling?.classList.contains(`${CARD_CLASS}-tooltip`)
    ) {
        return;
    }

    const robux = Number(text.replace(/,/g, ''));
    if (!Number.isFinite(robux)) return;

    const estimate = document.createElement('span');
    estimate.className = `${CARD_CLASS}-tooltip padding-left-xsmall`;
    estimate.textContent = `(${formatDisplayCurrency(robux * tooltipRate.perRobux, tooltipRate.currency)})`;
    element.after(estimate);
}

// Creator Hub switches sections without reloading, so the card is rebuilt
// whenever the section changes and kept above the section's first chart.
function placeCard() {
    const page = getPage();
    const existing = document.querySelector(`.${CARD_CLASS}`);
    if (!featureEnabled || !page || !getPageUniverseId()) {
        existing?.remove();
        tooltipRate = null;
        return;
    }

    const anchor = document
        .querySelector('.highcharts-container')
        ?.closest('.stroke-standard');
    if (existing && existing.dataset.metric !== page.metric) {
        existing.remove();
        tooltipRate = null;
    } else if (existing) {
        if (anchor && existing.nextElementSibling !== anchor) {
            anchor.before(existing);
        }
        return;
    }
    anchor?.before(createCard(page));
}

if (location.hostname === 'create.roblox.com') {
    let lastPath = location.pathname;
    setInterval(() => {
        if (location.pathname === lastPath) return;
        lastPath = location.pathname;
        placeCard();
    }, RANGE_WATCH_MS);

    document.addEventListener('pointerover', (event) => {
        const chart = event.target.closest?.('.highcharts-container');
        if (!chart) return;
        hoveringRobuxChart = !!chart
            .closest('.stroke-standard')
            ?.querySelector('.icon-filled-robux');
    });
    document.addEventListener('rovalra-revenue-query', (event) => {
        const universeId = getPageUniverseId();
        if (
            !universeId ||
            String(event.detail?.universeId) !== universeId ||
            event.detail?.query?.metric !== getPage()?.metric
        ) {
            return;
        }
        pageQuery = {
            ...event.detail,
            search: location.search,
            receivedAt: Date.now(),
        };
        saveQuery(event.detail);
        if (isPresetRange()) presetQuery = pageQuery;

        const stats = document.querySelector(`.${CARD_CLASS}-stats`);
        if (stats) renderEstimate(stats);
    });
}

async function isEnabled() {
    return (
        (await settings.robuxFiatEstimatesEnabled) === true &&
        (await settings.devexEstimateEnabled) === true
    );
}

export async function init() {
    anchorRequest?.disconnect();
    tooltipRequest?.disconnect();
    anchorRequest = null;
    tooltipRequest = null;
    tooltipRate = null;

    if (location.hostname !== 'create.roblox.com') return;
    featureEnabled = await isEnabled();
    if (!featureEnabled) return;

    anchorRequest = observeElement('.highcharts-container', placeCard, {
        multiple: true,
    });
    placeCard();

    tooltipRequest = observeElement(
        '.highcharts-tooltip-box span',
        addTooltipEstimate,
        { multiple: true },
    );
}
