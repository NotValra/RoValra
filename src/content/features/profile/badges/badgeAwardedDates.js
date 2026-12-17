import { getBadgeAwardedDates } from '../../../core/apis/badges.js';
import {
    getBadgeIdFromUrl,
    getUserIdFromInventoryUrl,
    getUserIdFromUrl,
} from '../../../core/idExtractor.js';
import { ts } from '../../../core/locale/i18n.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { getAuthenticatedUserId } from '../../../core/user.js';

const OVERLAY_CLASS = 'rovalra-badge-awarded-date';
const HOVER_CLASS = 'rovalra-badge-awarded-date-hover';
const CARD_MARKER = 'data-rovalra-badge-awarded-card';
const MAX_CARD_DEPTH = 6;
const FLUSH_DELAY_MS = 150;
const RESCAN_MS = 1000;

// badgeId -> cards waiting for their date, flushed in one bulk request.
const pending = new Map();
let flushTimer = null;
let rescanTimer = null;

function isInventoryPage() {
    return /\/users\/(?:\d+\/)?inventory\/?$/i.test(location.pathname);
}

async function getPageUserId() {
    if (isInventoryPage()) {
        return getUserIdFromInventoryUrl() || (await getAuthenticatedUserId());
    }
    return getUserIdFromUrl();
}

function getLinkBadgeId(link) {
    return getBadgeIdFromUrl(link.href);
}

function getBadgeIdsIn(element) {
    return new Set(
        [...element.querySelectorAll('a[href*="/badges/"]')]
            .map(getLinkBadgeId)
            .filter(Boolean),
    );
}

// Walks up from a badge link to the card that holds its thumbnail, stopping
// before an element that also contains another badge.
function findCard(link) {
    let card = null;
    let element = link;
    for (let depth = 0; depth < MAX_CARD_DEPTH; depth++) {
        if (!element || element === document.body) break;
        if (getBadgeIdsIn(element).size > 1) break;
        if (element.querySelector('img')) {
            card = element;
            if (element !== link && element.matches('li, [class*="card" i]')) {
                break;
            }
        }
        element = element.parentElement;
    }
    return card;
}

function formatAwardedDate(dateString) {
    return new Date(dateString).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
}

function addOverlay(card, awardedDate) {
    const image =
        card.querySelector('a[href*="/badges/"] img') ||
        card.querySelector('img');
    const thumbnail = image?.parentElement;
    if (!thumbnail || thumbnail.querySelector(`.${OVERLAY_CLASS}`)) return;

    if (getComputedStyle(thumbnail).position === 'static') {
        thumbnail.style.position = 'relative';
    }

    const overlay = document.createElement('span');
    overlay.className = OVERLAY_CLASS;
    overlay.textContent = ts('badgeAwardedDates.awarded', {
        date: formatAwardedDate(awardedDate),
    });

    card.classList.toggle(HOVER_CLASS, !isInventoryPage());
    thumbnail.appendChild(overlay);
}

// Roblox shows a user's newest badges on their profile but in a random order,
// so they are shown newest first. The cards keep their place in the page and
// only their visual order changes, which Roblox's row supports as a flex box.
function orderNewestFirst(row) {
    if (!row || !/flex|grid/.test(getComputedStyle(row).display)) return;
    const cards = [...row.children];
    const dated = cards
        .filter((card) => card.dataset.rovalraAwardedTime)
        .sort(
            (a, b) =>
                Number(b.dataset.rovalraAwardedTime) -
                Number(a.dataset.rovalraAwardedTime),
        );
    cards.forEach((card, index) => {
        const rank = dated.indexOf(card);
        card.style.order = String(rank >= 0 ? rank : dated.length + index);
    });
}

async function flush() {
    flushTimer = null;
    const batch = new Map(pending);
    pending.clear();
    if (!batch.size) return;

    const userId = await getPageUserId();
    if (!userId) return;

    const results = await getBadgeAwardedDates(userId, [...batch.keys()]);
    const rows = new Set();
    batch.forEach((cards, badgeId) => {
        const awardedDate = results.get(badgeId)?.awardedDate;
        if (!awardedDate) return;
        cards.forEach((card) => {
            if (!card.isConnected || card.getAttribute(CARD_MARKER) !== badgeId)
                return;
            addOverlay(card, awardedDate);
            card.dataset.rovalraAwardedTime = String(Date.parse(awardedDate));
            rows.add(card.parentElement);
        });
    });
    if (!isInventoryPage()) rows.forEach(orderNewestFirst);
}

function handleBadgeLink(link) {
    const badgeId = getLinkBadgeId(link);
    if (!badgeId) return;

    const card = findCard(link);
    if (!card || card.getAttribute(CARD_MARKER) === badgeId) return;
    card.setAttribute(CARD_MARKER, badgeId);
    card.querySelector(`.${OVERLAY_CLASS}`)?.remove();

    if (!pending.has(badgeId)) pending.set(badgeId, new Set());
    pending.get(badgeId).add(card);
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, FLUSH_DELAY_MS);
}

function scanBadgeLinks() {
    if (!/\/users\//i.test(location.pathname)) return;
    document.querySelectorAll('a[href*="/badges/"]').forEach(handleBadgeLink);
}

export async function init() {
    if ((await settings.badgeAwardedDatesEnabled) === false) return;
    observeElement('a[href*="/badges/"]', handleBadgeLink, {
        multiple: true,
    });

    // Roblox can reuse badge tiles and only change their link, which the
    // observer above doesn't report, so the links are checked again now and
    // then. Cards that already have their date are skipped.
    if (!rescanTimer) rescanTimer = setInterval(scanBadgeLinks, RESCAN_MS);
}

export default init;
