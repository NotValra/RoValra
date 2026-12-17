import { callRobloxApi } from '../api.js';

const MAX_CONCURRENT = 4;
const MAX_RETRIES = 3;
const DEFAULT_RATE_LIMIT_DELAY_MS = 3000;

const awardedDateCache = new Map();
const pendingRequests = new Map();
const queue = [];
let activeRequests = 0;
let cooldownUntil = 0;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isValidDate(value) {
    return Boolean(value) && !Number.isNaN(new Date(value).getTime());
}

function getRateLimitDelay(response) {
    const retryAfterSeconds = Number(response.headers.get('retry-after'));
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
        return retryAfterSeconds * 1000 + 500;
    }
    return DEFAULT_RATE_LIMIT_DELAY_MS;
}

async function runQueued(task) {
    if (activeRequests >= MAX_CONCURRENT) {
        await new Promise((resolve) => queue.push(resolve));
    }
    activeRequests++;
    try {
        return await task();
    } finally {
        activeRequests--;
        queue.shift()?.();
    }
}

async function requestAwardedDate(userId, badgeId) {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const wait = cooldownUntil - Date.now();
        if (wait > 0) await sleep(wait);

        let response;
        try {
            response = await callRobloxApi({
                subdomain: 'badges',
                endpoint: `/v1/users/${userId}/badges/${badgeId}/awarded-date`,
            });
        } catch {
            await sleep(1000);
            continue;
        }

        if (response.status === 429) {
            cooldownUntil = Math.max(
                cooldownUntil,
                Date.now() + getRateLimitDelay(response),
            );
            continue;
        }

        if (response.status >= 500) {
            await sleep(1000);
            continue;
        }

        if (!response.ok) return null;

        const data = await response.json().catch(() => null);
        const awardedDate = data?.awardedDate || data?.date;
        return {
            owned: isValidDate(awardedDate),
            awardedDate: isValidDate(awardedDate) ? awardedDate : null,
        };
    }

    return null;
}

export function getBadgeAwardedDate(userId, badgeId) {
    const key = `${userId}:${badgeId}`;
    if (awardedDateCache.has(key)) {
        return Promise.resolve(awardedDateCache.get(key));
    }
    if (pendingRequests.has(key)) return pendingRequests.get(key);

    const promise = runQueued(() => requestAwardedDate(userId, badgeId))
        .then((result) => {
            if (result) awardedDateCache.set(key, result);
            return result;
        })
        .finally(() => pendingRequests.delete(key));

    pendingRequests.set(key, promise);
    return promise;
}

const BULK_LIMIT = 100;

// Returns null when the bulk endpoint can't be used, so callers can fall back
// to one request per badge.
async function requestAwardedDates(userId, badgeIds) {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const wait = cooldownUntil - Date.now();
        if (wait > 0) await sleep(wait);

        let response;
        try {
            response = await callRobloxApi({
                subdomain: 'badges',
                endpoint: `/v1/users/${userId}/badges/awarded-dates?badgeIds=${badgeIds.join(',')}`,
            });
        } catch {
            await sleep(1000);
            continue;
        }

        if (response.status === 429) {
            cooldownUntil = Math.max(
                cooldownUntil,
                Date.now() + getRateLimitDelay(response),
            );
            continue;
        }

        if (response.status >= 500) {
            await sleep(1000);
            continue;
        }

        if (!response.ok) return null;

        // Badge ids can be larger than Number.MAX_SAFE_INTEGER, so they are
        // read from the raw text instead of JSON.parse to keep every digit.
        const text = await response.text().catch(() => null);
        if (!text || !text.includes('"data"')) return null;

        const dates = new Map();
        for (const [entry] of text.matchAll(/\{[^{}]*\}/g)) {
            const badgeId = entry.match(/"badgeId"\s*:\s*"?(\d+)/)?.[1];
            const awardedDate = entry.match(
                /"awardedDate"\s*:\s*"([^"]+)"/,
            )?.[1];
            if (badgeId && isValidDate(awardedDate)) {
                dates.set(badgeId, awardedDate);
            }
        }
        return dates;
    }

    return null;
}

/**
 * Gets the awarded dates of many badges for one user, up to 100 per request.
 * Resolves to a Map of badgeId -> { owned, awardedDate }.
 */
export async function getBadgeAwardedDates(userId, badgeIds) {
    const results = new Map();
    const missing = [];

    [...new Set(badgeIds.map(String))].forEach((badgeId) => {
        const cached = awardedDateCache.get(`${userId}:${badgeId}`);
        if (cached) results.set(badgeId, cached);
        else missing.push(badgeId);
    });

    for (let i = 0; i < missing.length; i += BULK_LIMIT) {
        const chunk = missing.slice(i, i + BULK_LIMIT);
        const dates = await runQueued(() => requestAwardedDates(userId, chunk));

        if (!dates) {
            const singles = await Promise.all(
                chunk.map((badgeId) => getBadgeAwardedDate(userId, badgeId)),
            );
            chunk.forEach((badgeId, index) => {
                if (singles[index]) results.set(badgeId, singles[index]);
            });
            continue;
        }

        chunk.forEach((badgeId) => {
            const awardedDate = dates.get(badgeId) || null;
            const result = { owned: Boolean(awardedDate), awardedDate };
            awardedDateCache.set(`${userId}:${badgeId}`, result);
            results.set(badgeId, result);
        });
    }

    return results;
}
