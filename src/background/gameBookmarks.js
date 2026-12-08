import {
    BOOKMARKS_KEY,
    BOOKMARKS_VERSION,
    applyBookmarkOperation,
    normalizeBookmarks,
    validateBookmarkData,
} from '../shared/gameBookmarks.js';

let writes = Promise.resolve();

export function updateGameBookmarks(operation) {
    const result = writes.then(async () => {
        const data = await chrome.storage.local.get(BOOKMARKS_KEY);
        if (data[BOOKMARKS_KEY]?.version > BOOKMARKS_VERSION)
            throw new Error('Unsupported bookmark version');
        const current = normalizeBookmarks(data[BOOKMARKS_KEY]);
        const state =
            operation?.type === 'replaceState'
                ? validateBookmarkData(operation.state)
                : applyBookmarkOperation(current, operation);
        await chrome.storage.local.set({ [BOOKMARKS_KEY]: state });
        return state;
    });
    writes = result.catch(() => {});
    return result;
}

export function migrateGameBookmarks() {
    const result = writes.then(async () => {
        const data = await chrome.storage.local.get(BOOKMARKS_KEY);
        const stored = data[BOOKMARKS_KEY];
        if (stored?.version > BOOKMARKS_VERSION)
            throw new Error('Unsupported bookmark version');
        const state = normalizeBookmarks(stored);
        if (stored?.version !== BOOKMARKS_VERSION)
            await chrome.storage.local.set({ [BOOKMARKS_KEY]: state });
        return state;
    });
    writes = result.catch(() => {});
    return result;
}

migrateGameBookmarks().catch((error) =>
    console.error('RoValra: Could not migrate game collections', error),
);
