import { callRobloxApiJson } from '../api.js';
import { getAuthenticatedUserId } from '../user.js';
import { get as getCache, set as setCache } from '../storage/cacheHandler.js';
export {
    DEVEX_PAYOUT_METHOD_OPTIONS,
    DEVEX_EXCHANGE_FEE_PERCENT,
    DEVEX_O18_USD_RATE,
    DEVEX_PAYOUT_FEES,
    DEVEX_USD_RATE,
    ROBUX_FIAT_ESTIMATE_DEFAULT_COLOR,
    ROBUX_FIAT_ESTIMATE_DEFAULT_GRADIENT,
    ROBUX_FIAT_ESTIMATE_STYLE_MODE_GRADIENT,
    ROBUX_FIAT_ESTIMATE_STYLE_MODE_SOLID,
    ROBUX_FIAT_ESTIMATE_STYLE_OPTIONS,
    ROBUX_FIAT_RATE_MODE_DEVEX,
    ROBUX_FIAT_RATE_MODE_NORMAL,
    ROBUX_FIAT_SETTINGS_DEFAULTS,
    TRANSACTION_FIAT_CURRENCY_OPTIONS,
    TRANSACTION_FIAT_RATE_OPTIONS,
} from './fiatConfig.js';
import {
    DEVEX_EXCHANGE_FEE_PERCENT,
    DEVEX_O18_USD_RATE,
    DEVEX_PAYOUT_FEES,
    DEVEX_USD_RATE,
    ROBUX_FIAT_SETTINGS_DEFAULTS,
} from './fiatConfig.js';

let fiatSettingsPromise = null;
let currencyRatesPromise = null;
const conversionRateCache = new Map();

const CURRENCY_RATES_CACHE_SECTION = 'currency_rates';
const CURRENCY_RATES_CACHE_KEY = 'latest';

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (
        changes.robuxFiatEstimatesEnabled ||
        changes.robuxFiatExperienceStoreEstimatesEnabled ||
        changes.robuxFiatMarketplaceItemEstimatesEnabled ||
        changes.robuxFiatRecommendationsEstimatesEnabled ||
        changes.robuxFiatInventoryEstimatesEnabled ||
        changes.robuxFiatDisplayCurrency ||
        changes.robuxFiatRateMode ||
        changes.devexPayoutMethod ||
        changes.robuxFiatEstimateColor ||
        changes.robuxFiatEstimateStyleMode ||
        changes.robuxFiatEstimateGradient ||
        changes.robuxFiatEstimateBold ||
        changes.robuxFiatEstimateItalic
    ) {
        fiatSettingsPromise = null;
    }
});

export async function getRobuxFiatSettings() {
    if (fiatSettingsPromise) return fiatSettingsPromise;

    fiatSettingsPromise = new Promise((resolve) => {
        chrome.storage.local.get(ROBUX_FIAT_SETTINGS_DEFAULTS, (settings) => {
            resolve({
                ...ROBUX_FIAT_SETTINGS_DEFAULTS,
                ...settings,
            });
        });
    }).catch((error) => {
        fiatSettingsPromise = null;
        throw error;
    });

    return fiatSettingsPromise;
}

export async function getCurrencyConversionRate(baseCurrency, targetCurrency) {
    const base = String(baseCurrency || 'USD').toLowerCase();
    const target = String(targetCurrency || 'USD').toLowerCase();

    if (base === target) return 1;

    const cacheKey = `${base.toUpperCase()}_${target.toUpperCase()}`;
    const cachedRate = conversionRateCache.get(cacheKey);
    if (typeof cachedRate === 'number' && Number.isFinite(cachedRate)) {
        return cachedRate;
    }

    try {
        if (!currencyRatesPromise) {
            currencyRatesPromise = (async () => {
                const cachedRates = await getCache(
                    CURRENCY_RATES_CACHE_SECTION,
                    CURRENCY_RATES_CACHE_KEY,
                    'local',
                );
                if (cachedRates) return cachedRates;

                const data = await callRobloxApiJson({
                    isRovalraApi: true,
                    subdomain: 'apis',
                    endpoint: '/v1/currency/rates',
                });

                await setCache(
                    CURRENCY_RATES_CACHE_SECTION,
                    CURRENCY_RATES_CACHE_KEY,
                    data,
                    'local',
                );

                return data;
            })();
        }

        const data = await currencyRatesPromise;

        const usdRates = data?.usd;
        if (!usdRates) {
            throw new Error('RoValra: Invalid currency API response structure');
        }

        const rateToBase = base === 'usd' ? 1 : Number(usdRates[base]);
        const rateToTarget = target === 'usd' ? 1 : Number(usdRates[target]);

        if (
            !Number.isFinite(rateToBase) ||
            rateToBase <= 0 ||
            !Number.isFinite(rateToTarget) ||
            rateToTarget <= 0
        ) {
            throw new Error(
                `RoValra: Invalid conversion data for ${base}/${target}`,
            );
        }

        const rate = rateToTarget / rateToBase;

        conversionRateCache.set(cacheKey, rate);

        return rate;
    } catch (error) {
        currencyRatesPromise = null;
        console.error('RoValra: Currency rate fetch failed', error);
        throw error;
    }
}

export async function convertCurrencyAmount(
    amount,
    baseCurrency,
    targetCurrency,
) {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) return null;

    const rate = await getCurrencyConversionRate(baseCurrency, targetCurrency);
    return numericAmount * rate;
}

export function formatDisplayCurrency(amount, currencyCode = 'USD') {
    const roundedValue = Math.round(amount * 100) / 100;

    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(roundedValue);
}

let payoutDetailsPromise = null;

function getPayoutDetails() {
    payoutDetailsPromise ??= Promise.all([
        callRobloxApiJson({
            subdomain: 'apis',
            endpoint:
                '/creator-tax/withholding-rate?paymentType=PAYMENT_TYPE_ROYALTY',
        })
            .then((data) => (data?.rate?.withholdingRateBps || 0) / 10000)
            .catch(() => 0),
        callRobloxApiJson({
            subdomain: 'users',
            endpoint: '/v1/users/authenticated/country-code',
        })
            .then((data) => data?.countryCode || null)
            .catch(() => null),
    ]).then(([withholdingRate, countryCode]) => ({
        withholdingRate,
        countryCode,
    }));
    return payoutDetailsPromise;
}

export async function getDevexPayoutBreakdown(
    usdAmount,
    currency,
    { includeFlatFee = true } = {},
) {
    const { devexPayoutMethod: method } = await getRobuxFiatSettings();
    if (!method || method === 'none') return null;

    const { withholdingRate, countryCode } = await getPayoutDetails();
    const fees =
        method === 'paypal'
            ? DEVEX_PAYOUT_FEES[
                  countryCode === 'US'
                      ? 'paypalDomestic'
                      : 'paypalInternational'
              ]
            : DEVEX_PAYOUT_FEES[method];
    if (!fees) return null;

    const tax = usdAmount * withholdingRate;
    const afterTax = usdAmount - tax;
    const percentFee = (afterTax * (fees.percent || 0)) / 100;
    const fee = Math.min(
        afterTax,
        includeFlatFee
            ? Math.min(fees.cap ?? Infinity, fees.flat + percentFee)
            : percentFee,
    );
    const exchangePercent = currency === 'USD' ? 0 : DEVEX_EXCHANGE_FEE_PERCENT;
    const exchangeFee = ((afterTax - fee) * exchangePercent) / 100;

    return {
        method,
        fees,
        withholdingRate,
        exchangePercent,
        tax,
        fee,
        exchangeFee,
        payoutUsd: afterTax - fee - exchangeFee,
    };
}

export async function getDevexPayoutUsd(usdAmount, currency, options) {
    const breakdown = await getDevexPayoutBreakdown(
        usdAmount,
        currency,
        options,
    );
    return breakdown ? breakdown.payoutUsd : null;
}

let devexStandardRatePromise = null;

export function getDevexStandardRate() {
    devexStandardRatePromise ??= callRobloxApiJson({
        subdomain: 'economy',
        endpoint: '/v1/developer-exchange/info',
    })
        .then((data) => data?.conversionPercent || DEVEX_USD_RATE)
        .catch(() => DEVEX_USD_RATE);
    return devexStandardRatePromise;
}

let devexRatesPromise = null;

export function getDevexRates() {
    devexRatesPromise ??= Promise.all([
        getDevexStandardRate(),
        getAuthenticatedUserId()
            .then((userId) =>
                callRobloxApiJson({
                    subdomain: 'economy',
                    endpoint: `/v1/users/${userId}/devExWatermarks`,
                }),
            )
            .catch(() => null),
    ]).then(([conversionRate, data]) => {
        const rate = (type) =>
            data?.watermarks?.find((tier) => tier.balanceType === type)
                ?.conversionRatePer10KRobux / 10000;
        return {
            standardRate: rate('R38') || conversionRate,
            premiumRate: rate('O18') || DEVEX_O18_USD_RATE,
        };
    });
    return devexRatesPromise;
}
