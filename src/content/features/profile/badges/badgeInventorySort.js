import { callRobloxApi } from '../../../core/api.js';
import {
    BADGE_STORE,
    getBadgeAwardedDates,
} from '../../../core/apis/badges.js';
import { getUserIdFromInventoryUrl } from '../../../core/idExtractor.js';
import { ts } from '../../../core/locale/i18n.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import {
    loadForUser,
    saveForUser,
} from '../../../core/storage/recentUserStore.js';
import { fetchThumbnails } from '../../../core/thumbnail/thumbnails.js';
import { createDropdown } from '../../../core/ui/dropdown.js';
import { getAuthenticatedUserId } from '../../../core/user.js';

const SORT_KEY = 'rovalra_badge_inventory_sort';
const SORTS = ['default', 'newest', 'oldest', 'nameAsc', 'nameDesc'];
const PAGE_SIZE = 30;
const SEARCH_DELAY_MS = 250;
// Saved badge lists: used as they are for an hour, then only the first page is
// checked for new badges, and after a day the whole list is loaded again.
const MAX_SAVED_LISTS = 10;
const LIST_FRESH_MS = 60 * 60 * 1000;
const LIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CONTROLS_CLASS = 'rovalra-badge-inventory-controls';
const LIST_CLASS = 'rovalra-badge-inventory-list';
const HIDDEN_CLASS = 'rovalra-badge-inventory-hidden';

const state = {
    sort: 'default',
    query: '',
    page: 0,
    renderId: 0,
};

// userId -> Promise of every badge the user has, loaded once per page visit.
const allBadges = new Map();
// userId -> { promise, ready } with the award time of every badge, so
// switching between date sorts reuses one load instead of starting another.
const allTimes = new Map();
let showDatesProgress = null;
let initialized = false;
let searchTimer = null;

function isBadgesTab() {
    return (
        /\/users\/(?:\d+\/)?inventory\/?$/i.test(location.pathname) &&
        /^#!\/badges\b/i.test(location.hash)
    );
}

function isCustomView() {
    return state.sort !== 'default' || state.query !== '';
}

async function getInventoryUserId() {
    return getUserIdFromInventoryUrl() || (await getAuthenticatedUserId());
}

// Badge ids can be larger than Number.MAX_SAFE_INTEGER, so ids are turned
// into strings before JSON.parse to keep every digit.
function parseBadgesPage(text) {
    return JSON.parse(text.replace(/"id"\s*:\s*(\d+)/g, '"id":"$1"'));
}

async function fetchBadgesPage(userId, cursor) {
    let endpoint = `/v1/users/${userId}/badges?limit=100&sortOrder=Desc`;
    if (cursor) endpoint += `&cursor=${encodeURIComponent(cursor)}`;

    for (let attempt = 0; attempt < 5; attempt++) {
        const response = await callRobloxApi({
            subdomain: 'badges',
            endpoint,
        });

        if (response.status === 429) {
            await new Promise((resolve) => setTimeout(resolve, 3000));
            continue;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return parseBadgesPage(await response.text());
    }
    throw new Error('Rate limited');
}

function toBadges(page) {
    return (page?.data || [])
        .filter((badge) => badge?.id)
        .map((badge) => ({
            id: String(badge.id),
            name: String(badge.name || ''),
        }));
}

async function fetchAllBadges(userId, onProgress) {
    const badges = [];
    const seenCursors = new Set();
    let cursor = '';

    do {
        const page = await fetchBadgesPage(userId, cursor);
        badges.push(...toBadges(page));
        onProgress(badges.length);

        cursor = page?.nextPageCursor || '';
        if (seenCursors.has(cursor)) break;
        seenCursors.add(cursor);
    } while (cursor);

    return badges;
}

// Roblox lists badges newest first, so new badges are the ones before the
// newest saved badge on the first page. Returns null when that badge isn't on
// the first page, so the whole list is loaded again.
async function addNewBadges(userId, savedBadges) {
    const latest = toBadges(await fetchBadgesPage(userId, ''));
    const savedIndex = latest.findIndex(
        (badge) => badge.id === savedBadges[0].id,
    );
    if (savedIndex < 0) return null;
    return [...latest.slice(0, savedIndex), ...savedBadges];
}

async function loadAllBadges(userId, onProgress) {
    const saved = await loadForUser(BADGE_STORE, 'list', userId);
    const savedBadges = Array.isArray(saved?.badges) ? saved.badges : [];
    const age = savedBadges.length ? Date.now() - saved.savedAt : Infinity;

    let badges = null;
    if (age < LIST_FRESH_MS) {
        badges = savedBadges;
    } else {
        if (age < LIST_MAX_AGE_MS) {
            // If Roblox can't be reached, the saved list is still shown.
            badges = await addNewBadges(userId, savedBadges).catch(
                () => savedBadges,
            );
        }
        badges ||= await fetchAllBadges(userId, onProgress);
        saveForUser(
            BADGE_STORE,
            'list',
            userId,
            { savedAt: Date.now(), badges },
            MAX_SAVED_LISTS,
        );
    }

    return badges.map((badge, index) => ({ ...badge, index }));
}

function getAllBadges(userId, onProgress) {
    if (!allBadges.has(userId)) {
        const promise = loadAllBadges(userId, onProgress).catch((error) => {
            allBadges.delete(userId);
            throw error;
        });
        allBadges.set(userId, promise);
    }
    return allBadges.get(userId);
}

function matchesQuery(badge, query) {
    if (!query) return true;
    return badge.name.toLowerCase().includes(query) || badge.id.includes(query);
}

function compareBadges(a, b, dates) {
    const byDefault = a.index - b.index;

    if (state.sort === 'nameAsc' || state.sort === 'nameDesc') {
        const byName = a.name.localeCompare(b.name, undefined, {
            numeric: true,
            sensitivity: 'base',
        });
        return (state.sort === 'nameAsc' ? byName : -byName) || byDefault;
    }

    if (state.sort === 'newest' || state.sort === 'oldest') {
        const timeA = dates.get(a.id) ?? null;
        const timeB = dates.get(b.id) ?? null;
        // Badges without a known date go last.
        if (timeA === null || timeB === null) {
            return (timeA === null) - (timeB === null) || byDefault;
        }
        const byTime = state.sort === 'newest' ? timeB - timeA : timeA - timeB;
        return byTime || byDefault;
    }

    return byDefault;
}

function getAllAwardedTimes(userId, badges) {
    if (!allTimes.has(userId)) {
        const entry = { ready: false };
        entry.promise = getAwardedTimes(userId, badges, (done, total) =>
            showDatesProgress?.(done, total),
        ).then(
            (times) => {
                entry.ready = true;
                return times;
            },
            (error) => {
                allTimes.delete(userId);
                throw error;
            },
        );
        allTimes.set(userId, entry);
    }
    return allTimes.get(userId);
}

async function getAwardedTimes(userId, badges, onProgress) {
    const results = await getBadgeAwardedDates(
        userId,
        badges.map((badge) => badge.id),
        onProgress,
    );
    const times = new Map();
    results.forEach((result, badgeId) => {
        const time = Date.parse(result?.awardedDate);
        if (Number.isFinite(time)) times.set(badgeId, time);
    });
    return times;
}

function createStatus(text) {
    const status = document.createElement('p');
    status.className = 'text-secondary rovalra-badge-inventory-status';
    status.textContent = text;
    return status;
}

function createBadgeCard(badge, thumbnail) {
    const item = document.createElement('li');
    item.className = 'list-item item-card';

    const container = document.createElement('div');
    container.className = 'item-card-container';

    const link = document.createElement('a');
    link.className = 'item-card-link';
    link.href = `https://www.roblox.com/badges/${badge.id}`;

    const thumbContainer = document.createElement('div');
    thumbContainer.className = 'item-card-thumb-container';
    const thumb = document.createElement('span');
    thumb.className = 'item-card-thumb';
    const imageHolder = document.createElement('span');
    imageHolder.className = 'thumbnail-2d-container';
    const image = document.createElement('img');
    image.alt = badge.name;
    if (thumbnail?.imageUrl) image.src = thumbnail.imageUrl;
    imageHolder.appendChild(image);
    thumb.appendChild(imageHolder);
    thumbContainer.appendChild(thumb);

    const name = document.createElement('div');
    name.className = 'item-card-name';
    name.title = badge.name;
    const nameText = document.createElement('span');
    nameText.textContent = badge.name;
    name.appendChild(nameText);

    link.append(thumbContainer, name);
    container.appendChild(link);
    item.appendChild(container);
    return item;
}

function createPager(totalPages, badgeCount) {
    const pager = document.createElement('div');
    pager.className = 'rovalra-badge-inventory-pager';

    const button = (label, page) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'btn-control-sm';
        element.textContent = label;
        element.disabled = page < 0 || page >= totalPages;
        element.addEventListener('click', () => {
            state.page = page;
            render();
        });
        return element;
    };

    const label = document.createElement('span');
    label.textContent = ts('badgeInventorySort.page', {
        page: state.page + 1,
        total: totalPages,
    });

    // With a search this is the number of matching badges.
    const count = document.createElement('span');
    count.className = 'text-secondary';
    count.textContent = ts('badgeInventorySort.count', {
        count: badgeCount,
        formatted: badgeCount.toLocaleString(),
    });

    pager.append(
        button('‹', state.page - 1),
        label,
        button('›', state.page + 1),
        count,
    );
    return pager;
}

function getRobloxParts() {
    const currentItems = document.querySelector('.current-items');
    return {
        currentItems,
        robloxList: currentItems?.querySelector(
            `ul.item-cards:not(.${LIST_CLASS})`,
        ),
        robloxPager: currentItems?.querySelector('.pager-holder'),
    };
}

function getCustomContainer(currentItems) {
    let container = currentItems.querySelector('.rovalra-badge-inventory');
    if (!container) {
        container = document.createElement('div');
        container.className = 'rovalra-badge-inventory';
        currentItems.appendChild(container);
    }
    return container;
}

function showRobloxList(show) {
    const { currentItems, robloxList, robloxPager } = getRobloxParts();
    robloxList?.classList.toggle(HIDDEN_CLASS, !show);
    robloxPager?.classList.toggle(HIDDEN_CLASS, !show);
    if (show) currentItems?.querySelector('.rovalra-badge-inventory')?.remove();
}

async function render() {
    const id = ++state.renderId;
    const { currentItems } = getRobloxParts();
    if (!currentItems || !isBadgesTab() || !isCustomView()) {
        showRobloxList(true);
        return;
    }

    showRobloxList(false);
    const container = getCustomContainer(currentItems);
    const setStatus = (text) => {
        if (id === state.renderId)
            container.replaceChildren(createStatus(text));
    };

    try {
        const userId = await getInventoryUserId();
        if (!userId) return;

        setStatus(ts('badgeInventorySort.loading', { count: 0 }));
        const badges = await getAllBadges(userId, (count) =>
            setStatus(ts('badgeInventorySort.loading', { count })),
        );
        if (id !== state.renderId) return;

        const filtered = badges.filter((badge) =>
            matchesQuery(badge, state.query),
        );
        let dates = new Map();
        if (state.sort === 'newest' || state.sort === 'oldest') {
            // Dates are loaded for every badge once, whatever the search.
            const times = getAllAwardedTimes(userId, badges);
            if (!times.ready) {
                showDatesProgress = (done, total) =>
                    setStatus(
                        ts('badgeInventorySort.loadingDates', {
                            done,
                            total,
                        }),
                    );
                setStatus(ts('badgeInventorySort.loadingDatesStart'));
            }
            dates = await times.promise;
            if (id !== state.renderId) return;
        }

        const sorted = filtered.sort((a, b) => compareBadges(a, b, dates));
        if (!sorted.length) {
            setStatus(ts('badgeInventorySort.empty'));
            return;
        }

        const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
        state.page = Math.min(state.page, totalPages - 1);
        const pageBadges = sorted.slice(
            state.page * PAGE_SIZE,
            (state.page + 1) * PAGE_SIZE,
        );
        const thumbnails = await fetchThumbnails(
            pageBadges.map((badge) => ({ id: badge.id })),
            'BadgeIcon',
            '150x150',
        );
        if (id !== state.renderId) return;

        const list = document.createElement('ul');
        list.className = `hlist item-cards item-cards-embed ${LIST_CLASS}`;
        list.append(
            ...pageBadges.map((badge) =>
                createBadgeCard(badge, thumbnails.get(Number(badge.id))),
            ),
        );
        container.replaceChildren(list, createPager(totalPages, sorted.length));
    } catch (error) {
        console.warn('RoValra: Failed to load inventory badges', error);
        setStatus(ts('badgeInventorySort.loadFailed'));
    }
}

function createSearch() {
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'form-control input-field rovalra-badge-inventory-search';
    input.placeholder = ts('badgeInventorySort.search');
    input.setAttribute('aria-label', ts('badgeInventorySort.search'));
    input.value = state.query;
    input.addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            state.query = input.value.trim().toLowerCase();
            state.page = 0;
            render();
        }, SEARCH_DELAY_MS);
    });
    return input;
}

function createSortDropdown() {
    const dropdown = createDropdown({
        items: SORTS.map((value) => ({
            value,
            label: ts(`badgeInventorySort.${value}`),
        })),
        initialValue: state.sort,
        onValueChange: (value) => {
            state.sort = SORTS.includes(value) ? value : 'default';
            state.page = 0;
            chrome.storage.local.set({ [SORT_KEY]: state.sort });
            render();
        },
    });
    dropdown.element.classList.add('rovalra-badge-inventory-sort');
    dropdown.trigger.setAttribute('aria-label', ts('badgeInventorySort.label'));
    return dropdown.element;
}

// The header is shared by every inventory category, so the controls are only
// shown while the Badges tab is open. They get their own row under Roblox's
// header, so its layout is left untouched.
function updateHeader(header) {
    const currentItems = header.closest('.current-items');
    let controls = currentItems?.querySelector(`.${CONTROLS_CLASS}`);
    if (!isBadgesTab()) {
        controls?.remove();
        return;
    }
    if (!controls) {
        controls = document.createElement('div');
        controls.className = CONTROLS_CLASS;
        controls.append(createSearch(), createSortDropdown());
    }
    if (header.nextElementSibling !== controls) header.after(controls);
}

function update() {
    document
        .querySelectorAll('.current-items .container-header')
        .forEach(updateHeader);
    if (!isBadgesTab()) {
        state.query = '';
        state.page = 0;
    }
    render();
}

export async function init() {
    if (initialized) return;
    if (!/\/users\/(?:\d+\/)?inventory\/?$/i.test(location.pathname)) return;
    if ((await settings.badgeAwardedDatesEnabled) === false) return;
    initialized = true;

    const stored = await chrome.storage.local.get(SORT_KEY);
    if (SORTS.includes(stored[SORT_KEY])) state.sort = stored[SORT_KEY];

    observeElement('.current-items .container-header', update, {
        multiple: true,
    });
    // Roblox redraws its list when the page or category changes.
    observeElement(
        `.current-items ul.item-cards:not(.${LIST_CLASS})`,
        () => render(),
        { multiple: true },
    );
    window.addEventListener('hashchange', update);
}

export default init;
