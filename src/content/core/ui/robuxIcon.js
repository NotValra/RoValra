import {
    observeElement,
    observeChildren,
    observeAttributes,
    observeText,
} from '../observer.js';
import { callRobloxApiJson } from '../api.js';
import { cleanPrice } from '../utils/priceCleaner.js';
import { addTooltip } from './tooltip.js';
import {
    convertCurrencyAmount,
    getDevexPayoutUsd,
    getDevexStandardRate,
    formatDisplayCurrency,
    getRobuxFiatSettings,
    ROBUX_FIAT_ESTIMATE_DEFAULT_COLOR,
    ROBUX_FIAT_ESTIMATE_DEFAULT_GRADIENT,
    ROBUX_FIAT_ESTIMATE_STYLE_MODE_GRADIENT,
    ROBUX_FIAT_RATE_MODE_DEVEX,
} from '../transactions/fiat.js';
import {
    getCachedUserCurrency,
    USER_CURRENCY_CHANGED_EVENT,
} from '../utils/trackers/currency.js';

const ROBUX_ICON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><path d='M15.0762 7.29574C15.6479 6.96571 16.3521 6.96571 16.9238 7.29574L23.0762 10.8479C23.6479 11.1779 24 11.7878 24 12.4479V19.5521C24 20.2122 23.6479 20.8221 23.0762 21.1521L16.9238 24.7043C16.3521 25.0343 15.6479 25.0343 15.0762 24.7043L8.92376 21.1521C8.35214 20.8221 8 20.2122 8 19.5521V12.4479C8 11.7878 8.35214 11.1779 8.92376 10.8479L15.0762 7.29574ZM11.9998 13V19C11.9998 19.5523 12.4475 20 12.9998 20H18.9998C19.5521 20 19.9998 19.5523 19.9998 19V13C19.9998 12.4477 19.5521 12 18.9998 12H12.9998C12.4475 12 11.9998 12.4477 11.9998 13Z'/><path d='M13.8556 2.56068C15.1825 1.81311 16.8175 1.81311 18.1444 2.56068L26.8556 7.46819C28.1825 8.21577 29 9.59734 29 11.0925V20.9075C29 22.4027 28.1825 23.7842 26.8556 24.5318L18.1444 29.4393C16.8175 30.1869 15.1825 30.1869 13.8556 29.4393L5.14444 24.5318C3.81746 23.7842 3 22.4027 3 20.9075V11.0925C3 9.59734 3.81746 8.21577 5.14444 7.46819L13.8556 2.56068ZM17.1628 4.30319C16.4452 3.89894 15.5548 3.89894 14.8372 4.30319L6.12611 9.2107C5.41362 9.61209 5 10.336 5 11.0925V20.9075C5 21.664 5.41362 22.3879 6.12611 22.7893L14.8372 27.6968C15.5548 28.1011 16.4452 28.1011 17.1628 27.6968L25.8739 22.7893C26.5864 22.3879 27 21.664 27 20.9075V11.0925C27 10.336 26.5864 9.61209 25.8739 9.2107L17.1628 4.30319Z'/></svg>`;

const ROBUX_ICON_MASK_URI = `data:image/svg+xml,${encodeURIComponent(ROBUX_ICON_SVG)}`;

const DEFAULT_SIZE = '16px';
const DEFAULT_COLOR = 'currentColor';
const VALUE_TEXT_SELECTOR =
    '.text-robux, .text-robux-tile, .text-robux-lg, .robux-line-value, #rovalra-stat-robux, #nav-robux-amount, .rovalra-stat-value';
const USD_TARGET_ICON_SELECTOR =
    '.icon-robux-16x16, .icon-robux-28x28, .icon-robux-gray-16x16, .icon-robux-tile, .rovalra-robux-icon, .rovalra-robux-glyph';
const IGNORE_USD_SELECTOR =
    '.rovalra-usd-estimate, .tooltip, .rovalra-tooltip, .modal-dialog, [data-rovalra-skip-usd-estimate], #rovalra-stat-transactions, #rovalra-stat-money-spent, #rovalra-premium-breakdown-container, #rovalra-purchase-breakdown-container, .rovalra-trade-summary, .rovalra-total-value-line, .rovalra-total-demand-line, .rovalra-value-label';

const MARKETPLACE_INLINE_FIAT_SURFACE = {
    selector:
        '#item-details .text-robux-lg, #item-details-section .text-robux-lg, .item-details-section .text-robux-lg',
    surfaceId: 'marketplaceItemDetailPrice',
};

const INVENTORY_PROFILE_TRADE_FIAT_SURFACE = {
    selector: [
        '#assetsItems .item-card-price .text-robux-tile',
        '.profile-content .item-card-container .item-card-price .text-robux-tile',
        '.profile-tab-content .item-card-container .item-card-price .text-robux-tile',
        '.trade-request-window-offers .trade-request-item .text-robux-lg.robux-line-value',
        '.trade-list-detail-offers .trade-request-item .text-robux-lg.robux-line-value',
        '.trade-request-window-offers .trade-request-item .item-card-price .text-robux-tile',
        '.trade-list-detail-offers .trade-request-item .item-card-price .text-robux-tile',
    ].join(', '),
    surfaceId: 'inventoryProfileTrade',
};

const INLINE_FIAT_SURFACES = [
    {
        selector: '.store-card-price .text-robux',
        surfaceId: 'experienceStoreCards',
    },
    MARKETPLACE_INLINE_FIAT_SURFACE,
    {
        selector:
            '#item-list-container-recommendations .text-robux-tile, .sponsored-item-card .text-robux-tile',
        surfaceId: 'recommendationsSponsoredCarousels',
    },
    INVENTORY_PROFILE_TRADE_FIAT_SURFACE,
];

const INLINE_FIAT_TARGET_SELECTOR = INLINE_FIAT_SURFACES.map(
    (surface) => surface.selector,
).join(', ');
const USD_TARGET_VALUE_SELECTOR = `${VALUE_TEXT_SELECTOR}, ${INLINE_FIAT_TARGET_SELECTOR}, .store-card-price, .subscription-card-price, .icon-robux-container, .amount.icon-robux-container, .amount-cell, #navbar-robux .nav-robux-icon, #rbx-game-passes .store-card-price, #roseal-game-passes .store-card-price, .gear-passes-container .store-card-price, .game-dev-store .store-card-price`;

const STREAMER_ROBUX_HIDDEN_SELECTOR = '[data-rovalra-robux-hidden="true"]';
const STREAMER_ROBUX_BALANCE_SELECTOR =
    '#navbar-robux, #nav-robux-amount, #nav-robux-balance';
const STREAMER_ROBUX_VISIBILITY_EVENT = 'rovalra-streamer-robux-visibility';

const INLINE_FIAT_LOCATIONS =
    '#navbar-robux, #buy-robux-popover, .rovalra-group-funds-section';
const TOOLTIP_FIAT_LOCATIONS = '#rovalra-stat-robux';
const NAVBAR_BALANCE_UPDATED_EVENT = 'rovalra:navbar-balance-updated';

let robuxPricingPromise = null;
let robuxIconInitialized = false;
let streamerHideRobuxEnabled = false;
let streamerRobuxRevealed = false;
let robuxFiatInlineEstimatesPromise = null;
const observedMarketplacePriceElements = new WeakSet();

function scheduleUsdRefresh(delay = 0) {
    window.setTimeout(() => {
        refreshVisibleUsdEstimates();
    }, delay);
}

function removeAllEstimates(preserveNavbar = false) {
    document
        .querySelectorAll('.rovalra-usd-estimate')
        .forEach((el) => {
            if (preserveNavbar && shouldUseTrackedNavbarCurrency(el)) return;
            el.remove();
        });
    document.querySelectorAll('[data-rovalra-usd-amount]').forEach((el) => {
        if (preserveNavbar && shouldUseTrackedNavbarCurrency(el)) {
            delete el.dataset.rovalraUsdAmount;
            return;
        }
        delete el.dataset.rovalraUsdAmount;
    });
}

function isStreamerRobuxHidden() {
    return streamerHideRobuxEnabled && !streamerRobuxRevealed;
}

function isStreamerHiddenRobuxElement(element) {
    if (!(element instanceof HTMLElement)) return false;
    if (element.closest(STREAMER_ROBUX_HIDDEN_SELECTOR)) return true;
    if (element.querySelector(STREAMER_ROBUX_HIDDEN_SELECTOR)) return true;
    if (!isStreamerRobuxHidden()) return false;
    if (element.closest('#buy-robux-popover')) return false;

    return element.closest(STREAMER_ROBUX_BALANCE_SELECTOR) !== null;
}

function clearEstimateState(element) {
    if (!(element instanceof HTMLElement)) return;

    delete element.dataset.rovalraUsdAmount;
    delete element.dataset.rovalraTooltipText;
}

function getInlineFiatSurface(element) {
    if (!(element instanceof HTMLElement)) return null;

    return (
        INLINE_FIAT_SURFACES.find(
            (surface) => element.closest(surface.selector) !== null,
        ) || null
    );
}

async function areRobuxFiatEstimatesEnabled() {
    const fiatSettings = await getRobuxFiatSettings();
    return fiatSettings.robuxFiatEstimatesEnabled === true;
}

function getRobuxFiatInlineEstimatesEnabled() {
    if (!robuxFiatInlineEstimatesPromise) {
        robuxFiatInlineEstimatesPromise = new Promise((resolve) => {
            chrome.storage.local.get(
                'robuxFiatInlineEstimatesEnabled',
                (settings) => {
                    resolve(
                        settings.robuxFiatInlineEstimatesEnabled === true,
                    );
                },
            );
        });
    }

    return robuxFiatInlineEstimatesPromise;
}

function removeEstimateForElement(element) {
    if (!(element instanceof HTMLElement)) return;

    const anchor = getEstimateAnchor(element);
    const targets = new Set([element, anchor].filter(Boolean));
    targets.forEach((target) => {
        if (!(target instanceof HTMLElement)) return;

        target
            .querySelectorAll('.rovalra-usd-estimate')
            .forEach((estimate) => estimate.remove());
        if (
            target.nextElementSibling instanceof HTMLElement &&
            target.nextElementSibling.classList.contains(
                'rovalra-usd-estimate',
            )
        ) {
            target.nextElementSibling.remove();
        }
        clearEstimateState(target);
    });
}

function attachEstimateTooltip(element, text) {
    element.dataset.rovalraTooltipText = text;
    if (element.dataset.rovalraTooltipAttached) return;

    addTooltip(element, (target) => target.dataset.rovalraTooltipText || '', {
        position: 'top',
        shouldShow: (target) => Boolean(target.dataset.rovalraTooltipText),
    });
    element.dataset.rovalraTooltipAttached = 'true';
}

function removeStreamerHiddenEstimates() {
    document.querySelectorAll('.rovalra-usd-estimate').forEach((estimate) => {
        if (!isStreamerHiddenRobuxElement(estimate.parentElement)) return;

        clearEstimateState(estimate.parentElement);
        estimate.remove();
    });

    document
        .querySelectorAll(STREAMER_ROBUX_HIDDEN_SELECTOR)
        .forEach((container) => {
            clearEstimateState(container);
            container
                .querySelectorAll('[data-rovalra-usd-amount]')
                .forEach(clearEstimateState);
        });
}

function setStreamerRobuxState(enabled, revealed) {
    const nextEnabled = enabled === true;
    const nextRevealed = revealed === true;

    if (
        streamerHideRobuxEnabled === nextEnabled &&
        streamerRobuxRevealed === nextRevealed
    ) {
        return;
    }

    streamerHideRobuxEnabled = nextEnabled;
    streamerRobuxRevealed = nextRevealed;

    removeStreamerHiddenEstimates();
    scheduleUsdRefresh(0);
    scheduleUsdRefresh(250);
}

function syncStreamerRobuxSetting() {
    try {
        chrome.storage.local.get(['streamermode', 'hideRobux'], (data) => {
            setStreamerRobuxState(
                Boolean(data.streamermode) && data.hideRobux === true,
                streamerRobuxRevealed,
            );
        });
    } catch {}
}

function isTransactionsPage() {
    return window.location.pathname.startsWith('/transactions');
}

function isGroupRevenuePage() {
    return (
        window.location.pathname.startsWith('/communities/configure') &&
        window.location.hash.includes('/revenue')
    );
}

function isTransactionsSummaryElement(element) {
    return (
        element instanceof HTMLElement &&
        element.closest('#transactions-web-app .summary table.summary') !== null
    );
}

function isGroupRevenueSummaryElement(element) {
    return (
        element instanceof HTMLElement &&
        element.closest(
            '#configure-group-web-app revenue-summary table.section-content',
        ) !== null
    );
}

async function getRobuxPricingData() {
    if (robuxPricingPromise) return robuxPricingPromise;

    robuxPricingPromise = (async () => {
        const productsData = await callRobloxApiJson({
            subdomain: 'premiumfeatures',
            endpoint: '/v1/products?skipPremiumUserCheck=true',
        });

        const rawProducts = Array.isArray(productsData?.products)
            ? productsData.products
            : [];

        const products = rawProducts
            .map((product) => {
                const robuxAmount = Number(product?.robuxAmount);
                const priceAmount = Number(
                    product?.price?.amount ??
                        product?.priceAmount ??
                        product?.amount,
                );

                return {
                    robuxAmount,
                    price: {
                        amount: priceAmount,
                        currency: product?.price?.currency || {
                            currencyCode: 'USD',
                        },
                    },
                    premiumFeatureTypeName:
                        product?.premiumFeatureTypeName || '',
                    subscriptionTypeName: product?.subscriptionTypeName || '',
                };
            })
            .filter(
                (product) =>
                    Number.isFinite(product.robuxAmount) &&
                    product.robuxAmount > 0 &&
                    Number.isFinite(product.price.amount) &&
                    product.price.amount > 0,
            );

        if (!products.some((product) => product.robuxAmount === 80)) {
            products.push({
                robuxAmount: 80,
                price: {
                    amount: 0.99,
                    currency: products[0]?.price?.currency || {
                        currencyCode: 'USD',
                    },
                },
            });
        }

        products.sort((a, b) => a.robuxAmount - b.robuxAmount);

        return {
            currencyCode: products[0]?.price?.currency?.currencyCode || 'USD',
            products,
        };
    })().catch((error) => {
        robuxPricingPromise = null;
        throw error;
    });

    return robuxPricingPromise;
}

function estimateUsdValue(robuxAmount, pricingData) {
    const products = pricingData?.products || [];
    if (!products.length || !Number.isFinite(robuxAmount) || robuxAmount <= 0) {
        return null;
    }

    const exact = products.find(
        (product) => product.robuxAmount === robuxAmount,
    );
    if (exact) return exact.price.amount;

    const lower = [...products]
        .reverse()
        .find((product) => product.robuxAmount < robuxAmount);
    const upper = products.find((product) => product.robuxAmount > robuxAmount);

    if (lower && upper) {
        const range = upper.robuxAmount - lower.robuxAmount;
        if (range > 0) {
            const progress = (robuxAmount - lower.robuxAmount) / range;
            return (
                lower.price.amount +
                (upper.price.amount - lower.price.amount) * progress
            );
        }
    }

    const fallback = lower || upper || products[0];
    const perRobux = fallback.price.amount / fallback.robuxAmount;
    return robuxAmount * perRobux;
}

function getEstimateFreeText(element) {
    if (!(element instanceof HTMLElement)) return '';

    const clone = element.cloneNode(true);
    if (!(clone instanceof HTMLElement)) return element.textContent || '';

    clone
        .querySelectorAll('.rovalra-usd-estimate')
        .forEach((estimateNode) => estimateNode.remove());

    clone.querySelectorAll('span').forEach((span) => {
        const text = span.textContent.trim();
        if (
            text.startsWith('(') &&
            text.endsWith(')') &&
            (text.includes('$') || /\d[,.]\d+/.test(text))
        ) {
            span.remove();
        }
    });

    return clone.textContent || '';
}

function getRobuxAmountFromElement(element) {
    const text = getEstimateFreeText(element).trim();
    if (!/^\d+(?:[,. '\u00a0\u202f]\d{3})*$/.test(text)) return 0;

    const amount = cleanPrice(text);
    return Number.isSafeInteger(amount) && amount > 0 ? amount : 0;
}

function shouldUseTrackedNavbarCurrency(element) {
    if (!(element instanceof HTMLElement)) return false;
    if (element.closest('#buy-robux-popover')) return false;
    return (
        element.id === 'nav-robux-amount' ||
        element.closest('#navbar-robux') !== null
    );
}

async function resolveEstimateRobuxAmount(element, amount) {
    if (shouldUseTrackedNavbarCurrency(element)) {
        const explicitNavbarAmount = Number(
            element.dataset.rovalraNavbarRobuxAmount,
        );
        if (Number.isFinite(explicitNavbarAmount) && explicitNavbarAmount > 0) {
            return explicitNavbarAmount;
        }

        const currencyData = await getCachedUserCurrency();
        const trackedRobux = Number(currencyData?.robux);
        if (Number.isFinite(trackedRobux) && trackedRobux > 0) {
            return trackedRobux;
        }
    }

    return amount;
}

function getEstimateAnchor(element) {
    if (!(element instanceof HTMLElement)) return null;

    if (element.matches('.balance-label.icon-robux-container')) {
        const balanceText = Array.from(element.children).find(
            (child) =>
                child instanceof HTMLElement &&
                child.tagName === 'SPAN' &&
                getRobuxAmountFromElement(child) > 0,
        );
        if (balanceText instanceof HTMLElement) return balanceText;
    }

    if (element.matches('.text-label.icon-robux-container')) {
        const groupFundsValue = element.querySelector('.text-robux');
        if (groupFundsValue instanceof HTMLElement) return groupFundsValue;
    }

    if (
        element.matches(
            'td.icon-robux-container, td.amount.icon-robux-container, td.amount.amount-cell, td.icon-robux-container.amount-cell, .icon-robux-container',
        )
    ) {
        const numericChild = [...element.children].reverse().find((child) => {
            if (!(child instanceof HTMLElement)) return false;
            if (
                child.matches(
                    '.rovalra-usd-estimate, .icon-robux-16x16, .icon-robux-28x28, .icon-robux-gray-16x16, .icon-robux-tile, .rovalra-robux-icon, .rovalra-robux-glyph',
                )
            ) {
                return false;
            }

            return getRobuxAmountFromElement(child) > 0;
        });

        if (numericChild instanceof HTMLElement) return numericChild;
    }

    if (element.matches(VALUE_TEXT_SELECTOR)) {
        return element;
    }

    const nestedValue = element.querySelector(VALUE_TEXT_SELECTOR);
    if (nestedValue instanceof HTMLElement) return nestedValue;

    const childElements = Array.from(element.children).filter(
        (child) => child instanceof HTMLElement,
    );
    const textOnlyChildren = childElements.filter((child) => {
        if (!(child instanceof HTMLElement)) return false;
        if (
            child.matches(
                '.rovalra-usd-estimate, .icon-robux-16x16, .icon-robux-28x28, .icon-robux-gray-16x16, .icon-robux-tile, .rovalra-robux-icon, .rovalra-robux-glyph',
            )
        ) {
            return false;
        }
        return getRobuxAmountFromElement(child) > 0;
    });
    if (textOnlyChildren.length === 1) {
        return textOnlyChildren[0];
    }

    return element;
}

function isValidEstimateContainer(element) {
    if (!(element instanceof HTMLElement)) return false;
    if (element.closest(IGNORE_USD_SELECTOR)) return false;
    if (isStreamerHiddenRobuxElement(element)) return false;
    if (
        element.closest(
            '.trade-request-window-offers, .trade-list-detail-offers',
        ) &&
        !element.closest('.trade-request-item')
    ) {
        return false;
    }

    if (element.closest('#navbar-robux .nav-credit')) return false;
    if (element.matches('.rovalra-usd-estimate')) return false;
    return true;
}

function getExistingEstimate(anchor) {
    const nestedEstimate = anchor.querySelector('.rovalra-usd-estimate');
    if (nestedEstimate instanceof HTMLElement) return nestedEstimate;

    const adjacentEstimate = anchor.nextElementSibling;
    return adjacentEstimate instanceof HTMLElement &&
        adjacentEstimate.classList.contains('rovalra-usd-estimate')
        ? adjacentEstimate
        : null;
}

function shouldSkipEstimateProcessing(element, anchor, amount, surface) {
    if (
        element.matches('.rovalra-usd-estimate') ||
        element.closest('.rovalra-usd-estimate')
    ) {
        return true;
    }

    const existingEstimate = getExistingEstimate(anchor);
    const estimateMatchesSurface =
        existingEstimate &&
        (!surface ||
            existingEstimate.dataset.rovalraFiatSurface ===
                surface.surfaceId);

    if (!estimateMatchesSurface) return false;

    const markedAmounts = [element, anchor]
        .map((target) => Number(target.dataset.rovalraUsdAmount))
        .filter(Number.isFinite);
    return markedAmounts.length > 0 && markedAmounts.includes(amount);
}

function buildEstimateStyle(fiatSettings) {
    return {
        styleMode: ROBUX_FIAT_ESTIMATE_STYLE_MODE_GRADIENT,
        color: 'var(--rovalra-secondary-text-color)',
        gradient: {
            ...ROBUX_FIAT_ESTIMATE_DEFAULT_GRADIENT,
            ...(fiatSettings.robuxFiatEstimateGradient || {}),
        },
        bold: fiatSettings.robuxFiatEstimateBold === true,
        italic: fiatSettings.robuxFiatEstimateItalic === true,
    };
}

const devexUsdCache = new Map();

function isNavbarRobuxBalance(element) {
    return (
        element instanceof HTMLElement &&
        element.closest('#nav-robux-icon, #navbar-robux .nav-robux-icon') !==
            null
    );
}

function isCashOutBalance(element) {
    return (
        isNavbarRobuxBalance(element) ||
        (element instanceof HTMLElement &&
            element.closest('#transactions-web-app .balance-label') !== null)
    );
}

function getDevexUsdAmount(robuxAmount, useEstimateApi) {
    if (!useEstimateApi) {
        return getDevexStandardRate().then((rate) => robuxAmount * rate);
    }

    if (!devexUsdCache.has(robuxAmount)) {
        devexUsdCache.set(
            robuxAmount,
            callRobloxApiJson({
                subdomain: 'billing',
                endpoint: `/v1/estimated-fiat?robuxAmount=${robuxAmount}`,
            })
                .then((data) => {
                    const standardUsd = data.usdAmountMicro / 1e6;
                    if (!data.shouldDisplayEffectiveO18Robux || !robuxAmount)
                        return standardUsd;
                    const o18Robux = Math.min(
                        data.effectiveO18Robux,
                        robuxAmount,
                    );
                    return (
                        o18Robux * data.effectiveO18ToUsdRate +
                        (robuxAmount - o18Robux) * (standardUsd / robuxAmount)
                    );
                })
                .catch(() =>
                    getDevexStandardRate().then((rate) => robuxAmount * rate),
                ),
        );
    }
    return devexUsdCache.get(robuxAmount);
}

async function getFormattedRobuxEstimate(
    robuxAmount,
    pricingData,
    element = null,
) {
    const fiatSettings = await getRobuxFiatSettings();
    if (!fiatSettings.robuxFiatEstimatesEnabled) return null;

    const targetCurrency = fiatSettings.robuxFiatDisplayCurrency || 'USD';
    const style = buildEstimateStyle(fiatSettings);

    if (fiatSettings.robuxFiatRateMode === ROBUX_FIAT_RATE_MODE_DEVEX) {
        const cashOut = isCashOutBalance(element);
        const usdAmount = await getDevexUsdAmount(robuxAmount, cashOut);
        const payoutUsd = await getDevexPayoutUsd(usdAmount, targetCurrency, {
            includeFlatFee: cashOut,
        });
        const convertedAmount = await convertCurrencyAmount(
            payoutUsd ?? usdAmount,
            'USD',
            targetCurrency,
        );
        if (!Number.isFinite(convertedAmount)) return null;

        return {
            text: formatDisplayCurrency(convertedAmount, targetCurrency),
            style,
        };
    }

    const estimatedBaseAmount = estimateUsdValue(robuxAmount, pricingData);
    if (!Number.isFinite(estimatedBaseAmount)) return null;

    const sourceCurrency = pricingData?.currencyCode || 'USD';
    const convertedAmount = await convertCurrencyAmount(
        estimatedBaseAmount,
        sourceCurrency,
        targetCurrency,
    );
    if (!Number.isFinite(convertedAmount)) return null;

    return {
        text: formatDisplayCurrency(convertedAmount, targetCurrency),
        style,
    };
}

function applyEstimateStyle(el, style) {
    if (!(el instanceof HTMLElement)) return;

    const useGradient =
        style?.styleMode === ROBUX_FIAT_ESTIMATE_STYLE_MODE_GRADIENT &&
        style.gradient?.enabled !== false &&
        style.gradient?.color1 &&
        style.gradient?.color2;

    if (useGradient) {
        const g = style.gradient;
        const fade = Number.isFinite(g.fade) ? g.fade : 100;
        const s1 = (100 - fade) / 2;
        const s2 = 100 - s1;
        const angle = Number.isFinite(g.angle) ? g.angle : 90;
        const bg = `linear-gradient(${angle}deg, ${g.color1} ${s1}%, ${g.color2} ${s2}%)`;

        if (el.style.backgroundImage !== bg) {
            el.style.backgroundImage = bg;
        }
        el.style.backgroundClip = 'text';
        el.style.webkitBackgroundClip = 'text';
        el.style.color = 'transparent';
        el.style.webkitTextFillColor = 'transparent';
    } else {
        if (el.style.backgroundImage) el.style.backgroundImage = '';
        if (el.style.backgroundClip) el.style.backgroundClip = '';
        if (el.style.webkitBackgroundClip) el.style.webkitBackgroundClip = '';
        if (el.style.webkitTextFillColor) el.style.webkitTextFillColor = '';
        const color = style?.color || ROBUX_FIAT_ESTIMATE_DEFAULT_COLOR;
        if (el.style.color !== color) el.style.color = color;
    }

    const fontWeight = style?.bold ? '700' : '';
    if (el.style.fontWeight !== fontWeight) el.style.fontWeight = fontWeight;
    const fontStyle = style?.italic ? 'italic' : '';
    if (el.style.fontStyle !== fontStyle) el.style.fontStyle = fontStyle;
}

function upsertEstimate(anchorElement, estimate, options = {}) {
    const surfaceId = options.surfaceId;
    const inlineEnabled = options.inlineEnabled === true;
    const marketplacePrice =
        surfaceId === MARKETPLACE_INLINE_FIAT_SURFACE.surfaceId &&
        anchorElement instanceof HTMLElement
            ? anchorElement.closest(MARKETPLACE_INLINE_FIAT_SURFACE.selector)
            : null;
    const anchor = marketplacePrice || getEstimateAnchor(anchorElement);
    if (!(anchor instanceof HTMLElement)) return null;
    const compact = options.compact === true;

    const useInline =
        inlineEnabled &&
        anchor.closest(TOOLTIP_FIAT_LOCATIONS) === null &&
        (anchor.closest(INLINE_FIAT_LOCATIONS) !== null ||
            isTransactionsPage() ||
            isGroupRevenuePage() ||
            Boolean(surfaceId) ||
            options.forceInline === true);

    const appendInside =
        options.appendInside ??
        (surfaceId
            ? surfaceId !== MARKETPLACE_INLINE_FIAT_SURFACE.surfaceId
            : useInline);

    const text = typeof estimate === 'string' ? estimate : estimate?.text;
    if (!text) return null;
    const style = typeof estimate === 'object' ? estimate?.style : null;

    if (useInline) {
        let estimateEl = null;

        const nestedEstimates = Array.from(anchor.children).filter(
            (child) =>
                child instanceof HTMLElement &&
                child.classList.contains('rovalra-usd-estimate'),
        );

        if (appendInside) {
            const existingEstimates = nestedEstimates;
            estimateEl = existingEstimates[0] || null;
            existingEstimates.slice(1).forEach((duplicate) => duplicate.remove());
        } else {
            const siblingEstimate =
                anchor.nextElementSibling instanceof HTMLElement &&
                anchor.nextElementSibling.classList.contains(
                    'rovalra-usd-estimate',
                )
                    ? anchor.nextElementSibling
                    : null;
            estimateEl = siblingEstimate || nestedEstimates[0] || null;
            nestedEstimates.forEach((nestedEstimate) => {
                if (nestedEstimate !== estimateEl) nestedEstimate.remove();
            });
        }

        if (!estimateEl) {
            estimateEl = document.createElement('span');
            estimateEl.className = 'rovalra-usd-estimate';
            Object.assign(estimateEl.style, {
                marginLeft: compact ? '2px' : '4px',
                fontSize: '13px',
                whiteSpace: 'nowrap',
                display: 'inline-block',
            });
            if (appendInside) {
                anchor.appendChild(estimateEl);
            } else {
                anchor.insertAdjacentElement('afterend', estimateEl);
            }
        } else if (!appendInside && estimateEl.parentElement === anchor) {
            anchor.insertAdjacentElement('afterend', estimateEl);
        }

        if (surfaceId) {
            estimateEl.classList.add('rovalra-usd-estimate-inline-surface');
            estimateEl.dataset.rovalraFiatSurface = surfaceId;
            attachEstimateTooltip(anchor, text);
        }

        applyEstimateStyle(estimateEl, style);

        const nextText = ` (${text})`;
        if (estimateEl.textContent !== nextText) {
            estimateEl.textContent = nextText;
        }

        return estimateEl;
    } else {
        anchor
            .querySelectorAll('.rovalra-usd-estimate')
            .forEach((estimateEl) => estimateEl.remove());

        const existingEstimate = anchor.nextElementSibling;
        if (
            existingEstimate instanceof HTMLElement &&
            existingEstimate.classList.contains('rovalra-usd-estimate')
        ) {
            existingEstimate.remove();
        }

        attachEstimateTooltip(anchor, text);

        return null;
    }
}

function getTransactionsLabelAnchor(element) {
    if (!isTransactionsPage() || !(element instanceof HTMLElement)) return null;

    const row = element.closest('tr');
    if (!(row instanceof HTMLTableRowElement)) return null;

    const cells = Array.from(row.children).filter(
        (child) => child instanceof HTMLElement,
    );
    if (cells.length < 2) return null;

    const labelCell = cells.find(
        (cell) =>
            !cell.matches('.amount, .amount-cell, .icon-robux-container') &&
            !cell.querySelector(
                '.icon-robux-16x16, .icon-robux-28x28, .icon-robux-gray-16x16, .icon-robux-tile',
            ),
    );

    if (!(labelCell instanceof HTMLElement)) return null;

    return labelCell;
}

async function attachTransactionsCellEstimate(labelCell) {
    if (!isTransactionsPage()) return;
    if (!(labelCell instanceof HTMLElement)) return;
    if (isStreamerHiddenRobuxElement(labelCell)) return;

    const row = labelCell.closest('tr');
    if (!(row instanceof HTMLTableRowElement)) return;

    const labelHasRobuxValue =
        (labelCell.classList.contains('icon-robux-container') ||
            labelCell.querySelector(
                '.icon-robux-16x16, .icon-robux-28x28, .icon-robux-gray-16x16, .icon-robux-tile',
            )) &&
        getRobuxAmountFromElement(labelCell) > 0;

    const targetCell = labelHasRobuxValue
        ? labelCell
        : row.querySelector(
              'td.amount.icon-robux-container, td.amount.amount-cell, td.icon-robux-container.amount-cell, td.icon-robux-container',
          );
    if (!(targetCell instanceof HTMLElement)) return;

    const amount = getRobuxAmountFromElement(targetCell);
    if (!amount) {
        targetCell.querySelector('.rovalra-usd-estimate')?.remove();
        return;
    }

    try {
        const resolvedAmount = await resolveEstimateRobuxAmount(
            targetCell,
            amount,
        );
        const pricingData = await getRobuxPricingData();
        const formattedEstimate = await getFormattedRobuxEstimate(
            resolvedAmount,
            pricingData,
            targetCell,
        );
        if (!formattedEstimate) return;
        if (getRobuxAmountFromElement(targetCell) !== amount) return;
        if (!(await areRobuxFiatEstimatesEnabled())) return;

        const inlineEnabled = await getRobuxFiatInlineEstimatesEnabled();
        upsertEstimate(targetCell, formattedEstimate, {
            compact: true,
            appendInside: true,
            inlineEnabled,
        });
        labelCell.dataset.rovalraUsdAmount = String(resolvedAmount);
    } catch {
        /* ignore */
    }
}

function shouldIgnoreEstimateMutation(mutations) {
    return mutations.every((mutation) => {
        if (mutation.target instanceof HTMLElement) {
            return mutation.target.closest('.rovalra-usd-estimate') !== null;
        }

        if (
            mutation.target instanceof Text &&
            mutation.target.parentElement instanceof HTMLElement
        ) {
            return (
                mutation.target.parentElement.closest(
                    '.rovalra-usd-estimate',
                ) !== null
            );
        }

        return Array.from(mutation.addedNodes).every((node) => {
            if (node instanceof HTMLElement) {
                return node.closest('.rovalra-usd-estimate') !== null;
            }
            if (
                node instanceof Text &&
                node.parentElement instanceof HTMLElement
            ) {
                return (
                    node.parentElement.closest('.rovalra-usd-estimate') !== null
                );
            }
            return true;
        });
    });
}

function processTransactionsTable(summaryRoot) {
    if (!isTransactionsPage()) return;
    if (!(summaryRoot instanceof HTMLElement)) return;

    summaryRoot
        .querySelectorAll(
            'td.summary-transaction-label, td.summary-transaction-pending-text',
        )
        .forEach((labelCell) => {
            if (!(labelCell instanceof HTMLElement)) return;
            attachTransactionsCellEstimate(labelCell);
        });

    summaryRoot.querySelectorAll('td.amount').forEach((amountCell) => {
        if (amountCell.dataset.rovalraObserved) return;
        amountCell.dataset.rovalraObserved = 'true';
        observeChildren(amountCell, () =>
            processTransactionsTable(summaryRoot),
        );
    });
}

async function attachGroupRevenueEstimate(amountCell) {
    if (!isGroupRevenuePage()) return;
    if (!(amountCell instanceof HTMLElement)) return;
    if (isStreamerHiddenRobuxElement(amountCell)) return;

    const amount = getRobuxAmountFromElement(amountCell);
    if (!amount) return;

    try {
        const resolvedAmount = await resolveEstimateRobuxAmount(
            amountCell,
            amount,
        );
        const pricingData = await getRobuxPricingData();
        const formattedEstimate = await getFormattedRobuxEstimate(
            resolvedAmount,
            pricingData,
            amountCell,
        );
        if (!formattedEstimate) return;
        if (!(await areRobuxFiatEstimatesEnabled())) return;

        const inlineEnabled = await getRobuxFiatInlineEstimatesEnabled();
        upsertEstimate(amountCell, formattedEstimate, {
            compact: true,
            inlineEnabled,
        });
        amountCell.dataset.rovalraUsdAmount = String(resolvedAmount);
    } catch {
        /* ignore */
    }
}

function processGroupRevenue(summaryRoot) {
    if (!isGroupRevenuePage()) return;
    if (!(summaryRoot instanceof HTMLElement)) return;

    summaryRoot
        .querySelectorAll(
            'revenue-summary .text-label.icon-robux-container, revenue-summary table.section-content td.icon-robux-container',
        )
        .forEach((amountCell) => {
            if (!(amountCell instanceof HTMLElement)) return;
            attachGroupRevenueEstimate(amountCell);
        });
}

function findAmountElementForIcon(icon) {
    const parent = icon.parentElement;
    if (!parent) return null;

    const candidates = [
        icon.nextElementSibling,
        parent,
        parent.nextElementSibling,
        parent.closest('.icon-robux-container, .text.font-body'),
        parent.closest('#navbar-robux'),
        icon.closest(
            '.item-card-price, .store-card-price, .subscription-card-price, .amount.icon-robux-container, .amount-cell, .rovalra-stat-value',
        ),
    ].filter(Boolean);

    for (const candidate of candidates) {
        if (!(candidate instanceof HTMLElement)) continue;
        if (!isValidEstimateContainer(candidate)) continue;

        const anchor = getEstimateAnchor(candidate);
        if (!(anchor instanceof HTMLElement)) continue;

        const value = getRobuxAmountFromElement(anchor);
        const textLength = getEstimateFreeText(anchor).trim().length;
        if (value > 0 && textLength <= 48) {
            return { element: anchor, amount: value };
        }
    }

    return null;
}

function findAmountElementForValueNode(element) {
    if (!isValidEstimateContainer(element)) return null;

    const anchor = getEstimateAnchor(element);
    if (!(anchor instanceof HTMLElement)) return null;

    const value = getRobuxAmountFromElement(anchor);
    if (!value) return null;

    const textLength = getEstimateFreeText(anchor).trim().length;
    if (textLength > 48) return null;

    return { element: anchor, amount: value };
}

function observeMarketplacePriceHydration(element) {
    if (
        !element.matches(MARKETPLACE_INLINE_FIAT_SURFACE.selector) ||
        observedMarketplacePriceElements.has(element)
    ) {
        return;
    }

    observedMarketplacePriceElements.add(element);
    const refreshEstimate = () => attachUsdEstimateToValueElement(element);
    observeChildren(element, refreshEstimate);
    observeText(element, refreshEstimate);
}

async function attachUsdEstimate(icon) {
    if (!(icon instanceof HTMLElement)) return;
    if (icon.closest(IGNORE_USD_SELECTOR)) return;
    if (isStreamerHiddenRobuxElement(icon)) return;
    if (
        isTransactionsSummaryElement(icon) ||
        isGroupRevenueSummaryElement(icon)
    ) {
        return;
    }

    const amountInfo = findAmountElementForIcon(icon);
    if (!amountInfo) {
        if (getInlineFiatSurface(icon)) removeEstimateForElement(icon);
        return;
    }

    const { element, amount } = amountInfo;
    const surface = getInlineFiatSurface(element);
    if (shouldSkipEstimateProcessing(icon, element, amount, surface)) return;
    if (!(await areRobuxFiatEstimatesEnabled())) {
        removeEstimateForElement(element);
        return;
    }

    try {
        const resolvedAmount = await resolveEstimateRobuxAmount(
            element,
            amount,
        );
        const pricingData = await getRobuxPricingData();
        const formattedEstimate = await getFormattedRobuxEstimate(
            resolvedAmount,
            pricingData,
            element,
        );
        if (!formattedEstimate) return;
        if (getRobuxAmountFromElement(element) !== amount) return;
        if (!(await areRobuxFiatEstimatesEnabled())) {
            removeEstimateForElement(element);
            return;
        }

        const inlineEnabled = await getRobuxFiatInlineEstimatesEnabled();
        upsertEstimate(element, formattedEstimate, {
            surfaceId: surface?.surfaceId,
            inlineEnabled,
            forceInline: inlineEnabled,
        });
        icon.dataset.rovalraUsdAmount = String(resolvedAmount);
    } catch {
        /* ignore */
    }
}

async function attachUsdEstimateToValueElement(element) {
    if (!(element instanceof HTMLElement)) return;
    if (isStreamerHiddenRobuxElement(element)) return;
    if (
        isTransactionsSummaryElement(element) ||
        isGroupRevenueSummaryElement(element)
    ) {
        return;
    }

    const amountInfo = findAmountElementForValueNode(element);
    if (!amountInfo) {
        if (getInlineFiatSurface(element)) removeEstimateForElement(element);
        return;
    }

    const { element: amountElement, amount } = amountInfo;
    const surface = getInlineFiatSurface(amountElement);
    if (
        shouldSkipEstimateProcessing(
            element,
            amountElement,
            amount,
            surface,
        )
    ) {
        return;
    }
    if (!(await areRobuxFiatEstimatesEnabled())) {
        removeEstimateForElement(amountElement);
        return;
    }

    try {
        const resolvedAmount = await resolveEstimateRobuxAmount(
            amountElement,
            amount,
        );
        const pricingData = await getRobuxPricingData();
        const formattedEstimate = await getFormattedRobuxEstimate(
            resolvedAmount,
            pricingData,
            amountElement,
        );
        if (!formattedEstimate) return;
        if (getRobuxAmountFromElement(amountElement) !== amount) return;
        if (!(await areRobuxFiatEstimatesEnabled())) {
            removeEstimateForElement(amountElement);
            return;
        }

        const inlineEnabled = await getRobuxFiatInlineEstimatesEnabled();
        upsertEstimate(amountElement, formattedEstimate, {
            surfaceId: surface?.surfaceId,
            inlineEnabled,
            forceInline: inlineEnabled,
        });
        amountElement.dataset.rovalraUsdAmount = String(resolvedAmount);
    } catch {
        /* ignore */
    }
}

function injectNavbarEstimateStyles() {
    if (document.getElementById('rovalra-navbar-estimate-styles')) return;

    const style = document.createElement('style');
    style.id = 'rovalra-navbar-estimate-styles';
    style.textContent = `
        #navbar-robux button:has(.rovalra-usd-estimate),
        #navbar-robux .nav-robux-icon:has(.rovalra-usd-estimate),
        #navbar-robux .nav-robux-icon:has(.rovalra-usd-estimate) > .rbx-text-navbar-right {
            max-width: none !important;
            overflow: visible !important;
            text-overflow: clip !important;
            white-space: nowrap !important;
        }
    `;
    (document.head || document.documentElement).appendChild(style);
}

async function refreshVisibleUsdEstimates() {
    if (!(await getRobuxFiatInlineEstimatesEnabled())) {
        removeAllEstimates();
    }

    removeStreamerHiddenEstimates();

    document
        .querySelectorAll('#navbar-robux .nav-credit .rovalra-usd-estimate')
        .forEach((element) => element.remove());

    document
        .querySelectorAll(USD_TARGET_ICON_SELECTOR)
        .forEach((element) => attachUsdEstimate(element));

    document
        .querySelectorAll(USD_TARGET_VALUE_SELECTOR)
        .forEach((element) => {
            observeMarketplacePriceHydration(element);
            attachUsdEstimateToValueElement(element);
        });

    document
        .querySelectorAll('#transactions-web-app .summary')
        .forEach((element) => processTransactionsTable(element));

    document
        .querySelectorAll('#configure-group-web-app')
        .forEach((element) => processGroupRevenue(element));
}

export function applyRobuxIcon(element, options = {}) {
    if (!(element instanceof HTMLElement)) {
        console.warn('RoValra: applyRobuxIcon requires an HTMLElement');
        return;
    }

    const {
        size = DEFAULT_SIZE,
        color = DEFAULT_COLOR,
        verticalAlign = 'middle',
    } = options;

    element.style.width = size;
    element.style.height = size;
    element.style.backgroundColor = color;
    element.style.verticalAlign = verticalAlign;
    element.style.maskImage = `url("${ROBUX_ICON_MASK_URI}")`;
    element.style.webkitMaskImage = `url("${ROBUX_ICON_MASK_URI}")`;
    element.style.maskSize = 'contain';
    element.style.webkitMaskSize = 'contain';
    element.style.maskRepeat = 'no-repeat';
    element.style.webkitMaskRepeat = 'no-repeat';
    element.style.maskPosition = 'center';
    element.style.webkitMaskPosition = 'center';
    element.style.maskMode = 'alpha';
    element.style.webkitMaskMode = 'alpha';
    element.style.display = 'inline-block';

    return element;
}

export function createRobuxIcon(options = {}) {
    const {
        size = DEFAULT_SIZE,
        color = DEFAULT_COLOR,
        verticalAlign = 'middle',
        className = '',
        id = '',
    } = options;

    const icon = document.createElement('span');

    if (id) icon.id = id;

    const classes = ['rovalra-robux-icon'];
    if (className) classes.push(className);
    icon.className = classes.join(' ');

    applyRobuxIcon(icon, { size, color, verticalAlign });

    icon.dataset.rovalraProcessed = 'true';

    return icon;
}

export function processRobuxIcons(container = document, defaultOptions = {}) {
    const elements = container.querySelectorAll('.rovalra-robux-icon');
    const processed = [];

    elements.forEach((element) => {
        const size =
            element.dataset.size || defaultOptions.size || DEFAULT_SIZE;
        const color =
            element.dataset.color || defaultOptions.color || DEFAULT_COLOR;
        const verticalAlign =
            element.dataset.verticalAlign ||
            defaultOptions.verticalAlign ||
            'middle';

        applyRobuxIcon(element, { size, color, verticalAlign });
        processed.push(element);
    });

    return processed;
}

export function init() {
    if (robuxIconInitialized) {
        scheduleUsdRefresh(0);
        return {
            apply: applyRobuxIcon,
            create: createRobuxIcon,
            process: () => processRobuxIcons(),
        };
    }

    robuxIconInitialized = true;

    injectNavbarEstimateStyles();

    const refreshEvents = ['load', 'pageshow', 'hashchange', 'popstate'];
    refreshEvents.forEach((eventName) => {
        window.addEventListener(eventName, () => {
            scheduleUsdRefresh(0);
            scheduleUsdRefresh(300);
            scheduleUsdRefresh(1200);
        });
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;

        const inlineToggleChanged =
            'robuxFiatInlineEstimatesEnabled' in changes;
        if (inlineToggleChanged) {
            robuxFiatInlineEstimatesPromise = Promise.resolve(
                changes.robuxFiatInlineEstimatesEnabled.newValue === true,
            );
        }

        const styleKeys = [
            'robuxFiatEstimateGradient',
            'robuxFiatEstimateBold',
            'robuxFiatEstimateItalic',
        ];
        const rerenderKeys = [
            'robuxFiatEstimatesEnabled',
            'robuxFiatInlineEstimatesEnabled',
            'robuxFiatDisplayCurrency',
            'robuxFiatRateMode',
            'devexPayoutMethod',
        ];

        if ('streamermode' in changes || 'hideRobux' in changes) {
            syncStreamerRobuxSetting();
        }

        const hasStyleChange = styleKeys.some((key) => key in changes);
        const hasRerenderChange = rerenderKeys.some((key) => key in changes);

        if (
            inlineToggleChanged &&
            changes.robuxFiatInlineEstimatesEnabled.newValue !== true
        ) {
            removeAllEstimates();
            scheduleUsdRefresh(0);
            return;
        }

        if (hasStyleChange && !hasRerenderChange) {
            getRobuxFiatSettings().then((fiatSettings) => {
                if (!fiatSettings.robuxFiatEstimatesEnabled) return;
                const style = buildEstimateStyle(fiatSettings);
                document
                    .querySelectorAll('.rovalra-usd-estimate')
                    .forEach((el) => applyEstimateStyle(el, style));
            });
            return;
        }

        if (!hasRerenderChange && !hasStyleChange) return;

        removeAllEstimates();
        scheduleUsdRefresh(0);
    });

    syncStreamerRobuxSetting();

    document.addEventListener(STREAMER_ROBUX_VISIBILITY_EVENT, (event) => {
        const detail = event.detail || {};
        setStreamerRobuxState(detail.enabled, detail.revealed);
    });

    document.addEventListener('rovalra-streamer-mode', (event) => {
        const detail = event.detail || {};
        setStreamerRobuxState(
            Boolean(detail.enabled) && detail.hideRobux === true,
            streamerRobuxRevealed,
        );
    });

    document.addEventListener(USER_CURRENCY_CHANGED_EVENT, () => {
        scheduleUsdRefresh(0);
    });

    document.addEventListener(NAVBAR_BALANCE_UPDATED_EVENT, () => {
        scheduleUsdRefresh(0);
        scheduleUsdRefresh(50);
    });

    observeElement(
        '.rovalra-robux-icon',
        (element) => {
            if (!element.dataset.rovalraProcessed) {
                const size = element.dataset.size || DEFAULT_SIZE;
                const color = element.dataset.color || DEFAULT_COLOR;
                const verticalAlign = element.dataset.verticalAlign || 'middle';

                applyRobuxIcon(element, { size, color, verticalAlign });
                element.dataset.rovalraProcessed = 'true';
            }
        },
        { multiple: true },
    );

    observeElement(
        USD_TARGET_ICON_SELECTOR,
        (element) => {
            attachUsdEstimate(element);
        },
        { multiple: true },
    );

    observeElement(
        USD_TARGET_VALUE_SELECTOR,
        (element) => {
            observeMarketplacePriceHydration(element);
            attachUsdEstimateToValueElement(element);
        },
        { multiple: true },
    );

    observeElement(
        '#transactions-web-app .summary',
        (element) => {
            processTransactionsTable(element);
            observeChildren(element, () => processTransactionsTable(element));
            observeText(element, () => processTransactionsTable(element));
            observeAttributes(
                element,
                () => processTransactionsTable(element),
                ['class'],
            );
        },
        { multiple: true },
    );

    observeElement(
        '#configure-group-web-app',
        (element) => {
            processGroupRevenue(element);
            observeChildren(element, () => processGroupRevenue(element));
            observeAttributes(element, () => processGroupRevenue(element), [
                'class',
            ]);
        },
        { multiple: true },
    );

    scheduleUsdRefresh(0);
    scheduleUsdRefresh(500);
    scheduleUsdRefresh(1500);

    return {
        apply: applyRobuxIcon,
        create: createRobuxIcon,
        process: () => processRobuxIcons(),
    };
}
