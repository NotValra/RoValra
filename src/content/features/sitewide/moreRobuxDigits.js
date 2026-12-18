import {
    observeAttributes,
    observeChildren,
    observeElement,
    observeText,
} from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { getCachedUserCurrency } from '../../core/user/userCurrency.js';
import { USER_CURRENCY_CHANGED_EVENT } from '../../core/utils/trackers/currency.js';

const NAVBAR_AMOUNT_SELECTOR = '#nav-robux-amount, #nav-robux-balance';
const NAVBAR_AMOUNT_ATTRIBUTE = 'data-rovalra-navbar-robux-amount';
const ROBUX_HIDDEN_SELECTOR = '[data-rovalra-robux-hidden="true"]';
const COMPACT_MULTIPLIERS = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

const renderTokens = new WeakMap();

let initialized = false;

function getPrimaryText(element) {
    return Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent || '')
        .join('')
        .trim();
}

function getCompactParts(text) {
    const match = text.match(/^([\d,.]+)\s*([A-Za-z]+\+)$/);
    return match ? { suffix: match[2], number: match[1] } : null;
}

async function getRobuxAmount(element) {
    // Set by Combine Community Funds when it is enabled.
    const combined = Number(element.dataset.rovalraNavbarRobuxAmount);
    if (Number.isFinite(combined) && combined > 0) return combined;

    const currencyData = await getCachedUserCurrency();
    const robux = Number(currencyData?.robux);
    return Number.isFinite(robux) && robux > 0 ? robux : null;
}

function getMultiplier(compactParts) {
    return COMPACT_MULTIPLIERS[compactParts.suffix.slice(0, -1).toLowerCase()];
}

// Skip stale balances: the amount must match what Roblox shows at its precision,
// e.g. 1,234 for "1.2K+". The "+" means Roblox truncates.
function matchesCompactText(amount, compactParts) {
    const multiplier = getMultiplier(compactParts);
    const number = compactParts.number.replace(/,/g, '');
    const shown = Number(number);
    if (!multiplier || !Number.isFinite(shown)) return false;
    const factor = 10 ** (number.split('.')[1]?.length || 0);
    return (
        Math.floor((amount * factor) / multiplier) ===
        Math.round(shown * factor)
    );
}

function setPrimaryText(element, text) {
    const textNode = Array.from(element.childNodes).find(
        (node) => node.nodeType === Node.TEXT_NODE,
    );
    if (textNode) textNode.textContent = text;
}

// Truncates like Roblox so the balance is never overstated.
function formatCompactNumber(amount, multiplier, fractionDigits) {
    const factor = 10 ** fractionDigits;
    const number = Math.floor((amount * factor) / multiplier) / factor;
    return number.toLocaleString('en-US', {
        minimumFractionDigits: fractionDigits === 2 ? 2 : 0,
        maximumFractionDigits: fractionDigits,
    });
}

function clearMarkers(element) {
    delete element.dataset.rovalraMoreRobuxDigitsOriginal;
    delete element.dataset.rovalraMoreRobuxDigitsRendered;
}

// Only undo text this feature wrote; anything else belongs to another writer.
function restoreOriginal(element) {
    // Streamer Mode moves the text out while hidden; keep markers until it returns.
    if (!getPrimaryText(element)) return;
    const { rovalraMoreRobuxDigitsOriginal: original } = element.dataset;
    const { rovalraMoreRobuxDigitsRendered: rendered } = element.dataset;
    if (
        original !== undefined &&
        rendered !== undefined &&
        getPrimaryText(element) === rendered
    ) {
        setPrimaryText(element, original);
    }
    clearMarkers(element);
}

async function renderMoreDigits(element, amount) {
    if (!(element instanceof HTMLElement)) return;

    if (!(await settings.moreRobuxDigitsEnabled)) {
        restoreOriginal(element);
        return;
    }

    const configuredDigits = await settings.moreRobuxDigits;

    if (!amount || element.closest(ROBUX_HIDDEN_SELECTOR)) return;

    const currentText = getPrimaryText(element);
    if (!currentText) return;

    const { rovalraMoreRobuxDigitsOriginal: original } = element.dataset;
    const { rovalraMoreRobuxDigitsRendered: rendered } = element.dataset;
    const ownsText = rendered !== undefined && currentText === rendered;
    if (rendered !== undefined && !ownsText) clearMarkers(element);
    const baseText = ownsText ? original : currentText;

    const compactParts = getCompactParts(baseText);
    if (!compactParts || !matchesCompactText(amount, compactParts)) {
        if (ownsText) restoreOriginal(element);
        return;
    }

    const nextText =
        configuredDigits === 'all'
            ? Number(amount).toLocaleString('en-US', {
                  maximumFractionDigits: 0,
              })
            : `${formatCompactNumber(
                  amount,
                  getMultiplier(compactParts),
                  Number(configuredDigits) || 1,
              )}${compactParts.suffix}`;

    if (nextText === baseText) {
        restoreOriginal(element);
        return;
    }
    if (currentText === nextText) return;

    element.dataset.rovalraMoreRobuxDigitsOriginal = baseText;
    element.dataset.rovalraMoreRobuxDigitsRendered = nextText;
    setPrimaryText(element, nextText);
}

async function refreshNavbarAmount(element) {
    const token = (renderTokens.get(element) || 0) + 1;
    renderTokens.set(element, token);
    const amount = await getRobuxAmount(element);
    if (renderTokens.get(element) !== token) return;
    renderMoreDigits(element, amount);
}

function watchNavbarAmount(element) {
    const refresh = () => refreshNavbarAmount(element);
    refresh();
    observeChildren(element, refresh);
    // Roblox may update the text node in place. Our own writes re-render to the same text.
    observeText(element, refresh);
    observeAttributes(element, refresh, [NAVBAR_AMOUNT_ATTRIBUTE]);
}

export function init() {
    if (initialized) return;
    initialized = true;

    observeElement(NAVBAR_AMOUNT_SELECTOR, watchNavbarAmount, {
        multiple: true,
    });
    const refreshAll = () => {
        document
            .querySelectorAll(NAVBAR_AMOUNT_SELECTOR)
            .forEach(refreshNavbarAmount);
    };
    document.addEventListener('rovalra:settingSaved', refreshAll);
    document.addEventListener(USER_CURRENCY_CHANGED_EVENT, refreshAll);
}
