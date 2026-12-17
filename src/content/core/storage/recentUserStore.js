import * as indexedDb from './indexedDb.js';

const RECENT_KEY = '__recent';

// Per-user data kept in IndexedDB. Only the most recently used users are kept,
// so a store doesn't keep growing as more profiles are visited.
export function loadForUser(store, userId) {
    return indexedDb.get(store, userId).catch(() => null);
}

export async function saveForUser(store, userId, value, maxUsers) {
    const id = String(userId);
    try {
        await indexedDb.set(store, id, value);
        const recent = (await indexedDb.get(store, RECENT_KEY)) || [];
        const next = [id, ...recent.filter((other) => other !== id)];
        await Promise.all(
            next.slice(maxUsers).map((other) => indexedDb.remove(store, other)),
        );
        await indexedDb.set(store, RECENT_KEY, next.slice(0, maxUsers));
    } catch (error) {
        console.warn(`RoValra: Failed to save ${store}`, error);
    }
}
