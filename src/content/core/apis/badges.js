import { callRobloxApi } from '../api.js';
import { loadForUser, saveForUser } from '../storage/recentUserStore.js';

const MAX_CONCURRENT = 4;
const MAX_RETRIES = 3;
const DEFAULT_RATE_LIMIT_DELAY_MS = 3000;

const awardedDateCache = new Map();
// When a badge was awarded never changes, so known dates are kept between
// visits and only badges without a saved date are asked for again.
export const BADGE_STORE = 'badgeAwardedDates';
const MAX_SAVED_USERS = 30;
const savedDatesLoads = new Map();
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

// Roblox may accept fewer ids per request than this. When it refuses a batch
// the batch is split and the smaller size is used from then on.
let bulkLimit = 100;
const REJECTED = 'rejected';

// Resolves to a Map of badgeId -> awardedDate, REJECTED when Roblox refuses
// the request, or null when it kept failing.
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

        if (!response.ok) return REJECTED;

        // Badge ids can be larger than Number.MAX_SAFE_INTEGER, so they are
        // read from the raw text instead of JSON.parse to keep every digit.
        const text = await response.text().catch(() => null);
        if (!text || !text.includes('"data"')) return REJECTED;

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

function saveDates(userId, badgeIds, dates, results) {
    badgeIds.forEach((badgeId) => {
        const awardedDate = dates.get(badgeId) || null;
        const result = { owned: Boolean(awardedDate), awardedDate };
        awardedDateCache.set(`${userId}:${badgeId}`, result);
        results.set(badgeId, result);
    });
}

async function loadBatch(userId, badgeIds, results, onBatch) {
    const dates = await runQueued(() => requestAwardedDates(userId, badgeIds));

    if (dates instanceof Map) {
        saveDates(userId, badgeIds, dates, results);
        onBatch(badgeIds.length);
        return;
    }

    if (dates === REJECTED && badgeIds.length > 1) {
        const half = Math.ceil(badgeIds.length / 2);
        bulkLimit = Math.min(bulkLimit, half);
        await Promise.all([
            loadBatch(userId, badgeIds.slice(0, half), results, onBatch),
            loadBatch(userId, badgeIds.slice(half), results, onBatch),
        ]);
        return;
    }

    if (dates === REJECTED) {
        const single = await getBadgeAwardedDate(userId, badgeIds[0]);
        if (single) results.set(badgeIds[0], single);
    }
    // Badges whose date couldn't be loaded are left out of the results.
    onBatch(badgeIds.length);
}

/**
 * Gets the awarded dates of many badges for one user, many per request.
 * Resolves to a Map of badgeId -> { owned, awardedDate }. onProgress is called
 * with how many of the badges are done.
 */
function loadSavedDates(userId) {
    if (!savedDatesLoads.has(userId)) {
        savedDatesLoads.set(
            userId,
            loadForUser(BADGE_STORE, 'dates', userId).then((saved) => {
                Object.entries(saved || {}).forEach(
                    ([badgeId, awardedDate]) => {
                        if (isValidDate(awardedDate)) {
                            awardedDateCache.set(`${userId}:${badgeId}`, {
                                owned: true,
                                awardedDate,
                            });
                        }
                    },
                );
            }),
        );
    }
    return savedDatesLoads.get(userId);
}

// Only owned badges are saved: a badge the user doesn't have yet can still be
// awarded later.
function saveDatesForUser(userId) {
    const prefix = `${userId}:`;
    const saved = {};
    awardedDateCache.forEach((result, key) => {
        if (key.startsWith(prefix) && result?.owned) {
            saved[key.slice(prefix.length)] = result.awardedDate;
        }
    });
    return saveForUser(BADGE_STORE, 'dates', userId, saved, MAX_SAVED_USERS);
}

export async function getBadgeAwardedDates(userId, badgeIds, onProgress) {
    const results = new Map();
    const missing = [];
    await loadSavedDates(String(userId));

    [...new Set(badgeIds.map(String))].forEach((badgeId) => {
        const cached = awardedDateCache.get(`${userId}:${badgeId}`);
        if (cached) results.set(badgeId, cached);
        else missing.push(badgeId);
    });

    let done = results.size;
    const total = done + missing.length;
    const onBatch = (count) => {
        done += count;
        onProgress?.(done, total);
    };

    const batches = [];
    for (let i = 0; i < missing.length; i += bulkLimit) {
        batches.push(missing.slice(i, i + bulkLimit));
    }
    await Promise.all(
        batches.map((batch) => loadBatch(userId, batch, results, onBatch)),
    );
    if (missing.length) await saveDatesForUser(userId);

    return results;
}
