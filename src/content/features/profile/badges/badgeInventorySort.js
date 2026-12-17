import { getBadgeAwardedDates } from '../../../core/apis/badges.js';
import {
    getBadgeIdFromUrl,
    getUserIdFromInventoryUrl,
} from '../../../core/idExtractor.js';
import { ts } from '../../../core/locale/i18n.js';
import { observeChildren, observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { createDropdown } from '../../../core/ui/dropdown.js';
import { getAuthenticatedUserId } from '../../../core/user.js';

const SORT_KEY = 'rovalra_badge_inventory_sort';
const SORTS = ['default', 'newest', 'oldest', 'nameAsc', 'nameDesc'];
const CONTROL_CLASS = 'rovalra-badge-inventory-sort';
const CARD_SELECTOR = 'li.item-card';

let sort = 'default';
let defaultIndex = 0;
let sortRun = 0;
let observedList = null;
let listObserver = null;
let initialized = false;

function isBadgesTab() {
    return (
        /\/users\/(?:\d+\/)?inventory\/?$/i.test(location.pathname) &&
        /^#!\/badges\b/i.test(location.hash)
    );
}

async function getInventoryUserId() {
    return getUserIdFromInventoryUrl() || (await getAuthenticatedUserId());
}

function getCardBadgeId(card) {
    const link = card.querySelector('a[href*="/badges/"]');
    return link ? getBadgeIdFromUrl(link.href) : null;
}

function getCardName(card) {
    const name = card.querySelector('.item-card-name');
    return (name?.getAttribute('title') || name?.textContent || '').trim();
}

// Remembers the order Roblox showed each card in, so "Default" can restore it.
function rememberDefaultOrder(cards) {
    cards.forEach((card) => {
        const badgeId = getCardBadgeId(card);
        if (card.dataset.rovalraSortBadge === badgeId) return;
        card.dataset.rovalraSortBadge = badgeId || '';
        card.dataset.rovalraSortIndex = String(defaultIndex++);
    });
}

function getTime(dates, card) {
    const awardedDate = dates.get(card.dataset.rovalraSortBadge)?.awardedDate;
    const time = awardedDate ? Date.parse(awardedDate) : NaN;
    return Number.isFinite(time) ? time : null;
}

function compareCards(a, b, dates) {
    const byDefault =
        Number(a.dataset.rovalraSortIndex) - Number(b.dataset.rovalraSortIndex);

    if (sort === 'nameAsc' || sort === 'nameDesc') {
        const byName = getCardName(a).localeCompare(getCardName(b), undefined, {
            numeric: true,
            sensitivity: 'base',
        });
        return (sort === 'nameAsc' ? byName : -byName) || byDefault;
    }

    if (sort === 'newest' || sort === 'oldest') {
        const timeA = getTime(dates, a);
        const timeB = getTime(dates, b);
        // Badges without a known date go last.
        if (timeA === null || timeB === null) {
            return (timeA === null) - (timeB === null) || byDefault;
        }
        const byTime = sort === 'newest' ? timeB - timeA : timeA - timeB;
        return byTime || byDefault;
    }

    return byDefault;
}

async function sortList(list) {
    const id = ++sortRun;
    const cards = [...list.querySelectorAll(`:scope > ${CARD_SELECTOR}`)];
    if (cards.length < 2) return;
    rememberDefaultOrder(cards);

    let dates = new Map();
    if (sort === 'newest' || sort === 'oldest') {
        const userId = await getInventoryUserId();
        if (!userId) return;
        const badgeIds = cards
            .map((card) => card.dataset.rovalraSortBadge)
            .filter(Boolean);
        dates = await getBadgeAwardedDates(userId, badgeIds);
        if (id !== sortRun || !list.isConnected) return;
    }

    const sorted = [...cards].sort((a, b) => compareCards(a, b, dates));
    // Moving cards only when the order changed avoids sorting again in a loop.
    if (sorted.every((card, index) => card === cards[index])) return;
    list.append(...sorted);
}

function watchList(list) {
    if (observedList === list) return;
    listObserver?.disconnect();
    observedList = list;
    listObserver = observeChildren(list, () => {
        if (isBadgesTab()) sortList(list);
    });
}

function getCurrentList() {
    return document.querySelector('.current-items ul.item-cards');
}

function refresh() {
    const list = getCurrentList();
    if (!list || !isBadgesTab()) return;
    watchList(list);
    sortList(list);
}

function createControl() {
    const dropdown = createDropdown({
        items: SORTS.map((value) => ({
            value,
            label: ts(`badgeInventorySort.${value}`),
        })),
        initialValue: sort,
        onValueChange: (value) => {
            sort = SORTS.includes(value) ? value : 'default';
            chrome.storage.local.set({ [SORT_KEY]: sort });
            refresh();
        },
    });
    dropdown.element.classList.add(CONTROL_CLASS);
    dropdown.trigger.setAttribute('aria-label', ts('badgeInventorySort.label'));
    return dropdown.element;
}

// The header is shared by every inventory category, so the control is only
// shown while the Badges tab is open.
function updateControl(header) {
    let control = header.querySelector(`.${CONTROL_CLASS}`);
    if (!isBadgesTab()) {
        control?.remove();
        header.classList.remove('rovalra-badge-inventory-header');
        return;
    }
    if (!control) {
        control = createControl();
        header.classList.add('rovalra-badge-inventory-header');
        header.appendChild(control);
    }
    refresh();
}

function updateAll() {
    document
        .querySelectorAll('.current-items .container-header')
        .forEach(updateControl);
}

export async function init() {
    if (initialized) return;
    if (!/\/users\/(?:\d+\/)?inventory\/?$/i.test(location.pathname)) return;
    if ((await settings.badgeAwardedDatesEnabled) === false) return;
    initialized = true;

    const stored = await chrome.storage.local.get(SORT_KEY);
    if (SORTS.includes(stored[SORT_KEY])) sort = stored[SORT_KEY];

    observeElement('.current-items .container-header', updateControl, {
        multiple: true,
    });
    observeElement('.current-items ul.item-cards', refresh, {
        multiple: true,
    });
    window.addEventListener('hashchange', updateAll);
}

export default init;
