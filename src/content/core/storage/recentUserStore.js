import * as indexedDb from './indexedDb.js';

// Per-user data kept in IndexedDB, grouped by kind so one store can hold more
// than one kind of data. Only the most recently used users of each kind are
// kept, so a store doesn't keep growing as more profiles are visited.
const getKey = (kind, userId) => `${kind}:${userId}`;
const getRecentKey = (kind) => `__recent:${kind}`;

export function loadForUser(store, kind, userId) {
    return indexedDb.get(store, getKey(kind, userId)).catch(() => null);
}

export async function saveForUser(store, kind, userId, value, maxUsers) {
    const id = String(userId);
    try {
        await indexedDb.set(store, getKey(kind, id), value);
        const recent = (await indexedDb.get(store, getRecentKey(kind))) || [];
        const next = [id, ...recent.filter((other) => other !== id)];
        await Promise.all(
            next
                .slice(maxUsers)
                .map((other) => indexedDb.remove(store, getKey(kind, other))),
        );
        await indexedDb.set(store, getRecentKey(kind), next.slice(0, maxUsers));
    } catch (error) {
        console.warn(`RoValra: Failed to save ${kind} in ${store}`, error);
    }
}
