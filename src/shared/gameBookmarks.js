export const BOOKMARKS_KEY = 'rovalra_game_bookmarks';
export const DEFAULT_CATEGORY_ID = 'uncategorized';
export const BOOKMARKS_VERSION = 2;
export const BACKUP_FORMAT = 'rovalra-game-collections';
export const BACKUP_VERSION = 1;

export function positiveId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function cleanText(value, max) {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function normalizeTags(tags) {
    return [
        ...new Set(
            (Array.isArray(tags) ? tags : [])
                .map((tag) => cleanText(tag, 30).toLowerCase())
                .filter(Boolean),
        ),
    ].slice(0, 20);
}

function normalizeCategory(category, sortOrder) {
    return {
        id: category.id,
        name: cleanText(category.name, 60),
        emoji: cleanText(category.emoji, 12),
        description: cleanText(category.description, 240),
        tags: normalizeTags(category.tags),
        sortOrder: Number.isFinite(category.sortOrder)
            ? category.sortOrder
            : sortOrder,
        gameOrder: [
            ...new Set(
                (Array.isArray(category.gameOrder)
                    ? category.gameOrder
                    : []
                )
                    .map(positiveId)
                    .filter(Boolean),
            ),
        ],
    };
}

// Version 1 used categories as bookmark folders. Preserve their IDs and all
// memberships while adding the optional collection metadata introduced in v2.
export function normalizeBookmarks(value) {
    const categories = [];
    const ids = new Set();
    for (const category of Array.isArray(value?.categories)
        ? value.categories
        : []) {
        if (typeof category?.id !== 'string' || ids.has(category.id))
            continue;
        if (category.id === DEFAULT_CATEGORY_ID) {
            categories.push({
                id: DEFAULT_CATEGORY_ID,
                name: 'Uncategorized',
                emoji: '',
                description: '',
                tags: [],
                sortOrder: categories.length,
                gameOrder: [],
            });
            ids.add(DEFAULT_CATEGORY_ID);
            continue;
        }
        const name = cleanText(category.name, 60);
        if (!name) continue;
        categories.push(normalizeCategory({ ...category, name }, categories.length));
        ids.add(category.id);
    }
    if (!ids.has(DEFAULT_CATEGORY_ID)) {
        categories.unshift({
            id: DEFAULT_CATEGORY_ID,
            name: 'Uncategorized',
            emoji: '',
            description: '',
            tags: [],
            sortOrder: 0,
            gameOrder: [],
        });
        ids.add(DEFAULT_CATEGORY_ID);
    }
    // The stored array order is authoritative so users can move the default
    // collection too. sortOrder is normalized to mirror that order.
    categories.forEach((category, index) => {
        category.sortOrder = index;
    });

    const bookmarks = {};
    for (const entry of Object.values(value?.bookmarks || {})) {
        const universeId = positiveId(entry?.universeId);
        const rootPlaceId = positiveId(entry?.rootPlaceId);
        if (!universeId || !rootPlaceId || bookmarks[universeId]) continue;
        const categoryIds = Array.isArray(entry.categoryIds)
            ? entry.categoryIds
            : [entry.categoryId];
        const validCategoryIds = [
            ...new Set(categoryIds.filter((id) => ids.has(id))),
        ];
        bookmarks[universeId] = {
            universeId,
            rootPlaceId,
            categoryIds: validCategoryIds.length
                ? validCategoryIds
                : [DEFAULT_CATEGORY_ID],
        };
    }

    // Version 1 data has no gameOrder. Rebuild it from memberships so that
    // migrated collections still show and sort all of their saved games.
    const allGameIds = Object.keys(bookmarks).map(Number);
    for (const category of categories) {
        const members = allGameIds.filter((id) =>
            bookmarks[id].categoryIds.includes(category.id),
        );
        category.gameOrder = category.gameOrder.filter((id) =>
            members.includes(id),
        );
        for (const id of members) {
            if (!category.gameOrder.includes(id)) category.gameOrder.push(id);
        }
    }
    return { version: BOOKMARKS_VERSION, categories, bookmarks };
}

export function applyBookmarkOperation(value, operation) {
    const state = normalizeBookmarks(value);
    const category = (id) => state.categories.find((item) => item.id === id);
    switch (operation?.type) {
        case 'createCategory': {
            const name = cleanText(operation.name, 60);
            if (!name) throw new Error('Collection name is required');
            if (
                state.categories.some(
                    (item) => item.name.toLowerCase() === name.toLowerCase(),
                )
            )
                throw new Error('A collection with that name already exists');
            const item = normalizeCategory(
                { ...operation, id: crypto.randomUUID(), name },
                state.categories.length,
            );
            state.categories.push(item);
            return state;
        }
        case 'editCategory': {
            const item = category(operation.categoryId);
            if (!item || item.id === DEFAULT_CATEGORY_ID)
                throw new Error('Invalid collection');
            const name = cleanText(operation.name, 60);
            if (!name) throw new Error('Collection name is required');
            if (
                state.categories.some(
                    (other) =>
                        other.id !== item.id &&
                        other.name.toLowerCase() === name.toLowerCase(),
                )
            )
                throw new Error('A collection with that name already exists');
            Object.assign(
                item,
                normalizeCategory(
                    { ...item, ...operation, id: item.id, name },
                    item.sortOrder,
                ),
            );
            return state;
        }
        case 'reorderCategories': {
            const order = [...new Set(operation.categoryIds || [])].filter(
                (id) => category(id),
            );
            for (const item of state.categories) {
                if (!order.includes(item.id)) order.push(item.id);
            }
            state.categories.sort(
                (a, b) => order.indexOf(a.id) - order.indexOf(b.id),
            );
            state.categories.forEach((item, index) => {
                item.sortOrder = index;
            });
            return state;
        }
        case 'reorderGames': {
            const item = category(operation.categoryId);
            if (!item) throw new Error('Invalid collection');
            const members = Object.values(state.bookmarks)
                .filter((game) => game.categoryIds.includes(item.id))
                .map((game) => game.universeId);
            item.gameOrder = [
                ...new Set(
                    (operation.universeIds || [])
                        .map(positiveId)
                        .filter((id) => members.includes(id)),
                ),
            ];
            for (const id of members) {
                if (!item.gameOrder.includes(id)) item.gameOrder.push(id);
            }
            return state;
        }
        case 'deleteCategory': {
            if (
                typeof operation.categoryId !== 'string' ||
                operation.categoryId === DEFAULT_CATEGORY_ID ||
                !category(operation.categoryId)
            )
                throw new Error('Invalid collection');
            state.categories = state.categories.filter(
                (item) => item.id !== operation.categoryId,
            );
            for (const game of Object.values(state.bookmarks)) {
                game.categoryIds = game.categoryIds.filter(
                    (id) => id !== operation.categoryId,
                );
                if (!game.categoryIds.length)
                    game.categoryIds = [DEFAULT_CATEGORY_ID];
            }
            return state;
        }
        case 'removeFromCategory': {
            const item = category(operation.categoryId);
            if (!item) throw new Error('Invalid collection');
            const game = state.bookmarks[positiveId(operation.universeId)];
            if (!game) throw new Error('Invalid game');
            game.categoryIds = game.categoryIds.filter(
                (id) => id !== item.id,
            );
            if (!game.categoryIds.length)
                game.categoryIds = [DEFAULT_CATEGORY_ID];
            item.gameOrder = item.gameOrder.filter(
                (id) => id !== game.universeId,
            );
            return state;
        }
        case 'save': {
            const universeId = positiveId(operation.universeId);
            const rootPlaceId = positiveId(operation.rootPlaceId);
            if (!universeId || !rootPlaceId) throw new Error('Invalid game');
            let categoryIds = Array.isArray(operation.categoryIds)
                ? operation.categoryIds
                : [operation.categoryId || DEFAULT_CATEGORY_ID];
            // Kept for compatibility with version 1 callers.
            if (typeof operation.newCategory === 'string') {
                const name = cleanText(operation.newCategory, 60);
                if (!name)
                    throw new Error('Collection must contain 1-60 characters');
                let item = state.categories.find(
                    (entry) => entry.name.toLowerCase() === name.toLowerCase(),
                );
                if (!item) {
                    item = normalizeCategory(
                        { id: crypto.randomUUID(), name },
                        state.categories.length,
                    );
                    state.categories.push(item);
                }
                categoryIds = [...categoryIds, item.id];
            }
            categoryIds = [...new Set(categoryIds)].filter((id) =>
                category(id),
            );
            if (!categoryIds.length) categoryIds = [DEFAULT_CATEGORY_ID];
            const previous = state.bookmarks[universeId];
            state.bookmarks[universeId] = {
                universeId,
                rootPlaceId,
                categoryIds,
            };
            for (const id of categoryIds) {
                const item = category(id);
                if (!item.gameOrder.includes(universeId))
                    item.gameOrder.push(universeId);
            }
            for (const id of previous?.categoryIds || []) {
                if (!categoryIds.includes(id)) {
                    const item = category(id);
                    if (item)
                        item.gameOrder = item.gameOrder.filter(
                            (gameId) => gameId !== universeId,
                        );
                }
            }
            return state;
        }
        case 'remove': {
            const id = positiveId(operation.universeId);
            delete state.bookmarks[id];
            for (const item of state.categories) {
                item.gameOrder = item.gameOrder.filter(
                    (gameId) => gameId !== id,
                );
            }
            return state;
        }
        default:
            throw new Error('Invalid bookmark operation');
    }
}

function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateBackupCategory(category, index) {
    if (!isPlainObject(category))
        throw new Error(`Collection ${index + 1} is invalid`);
    if (typeof category.id !== 'string' || !category.id.trim())
        throw new Error(`Collection ${index + 1} is missing an id`);
    if (category.id === DEFAULT_CATEGORY_ID) return;
    if (typeof category.name !== 'string' || !category.name.trim())
        throw new Error(`Collection ${index + 1} is missing a name`);
    if (category.name.trim().length > 60)
        throw new Error(`Collection ${index + 1} has an invalid name`);
    if (category.emoji != null && typeof category.emoji !== 'string')
        throw new Error(`Collection ${index + 1} has an invalid emoji`);
    if (category.description != null && typeof category.description !== 'string')
        throw new Error(`Collection ${index + 1} has an invalid description`);
    if (category.tags != null) {
        if (!Array.isArray(category.tags) || category.tags.length > 20)
            throw new Error(`Collection ${index + 1} has invalid tags`);
        for (const tag of category.tags) {
            if (typeof tag !== 'string' || !tag.trim() || tag.trim().length > 30)
                throw new Error(`Collection ${index + 1} has an invalid tag`);
        }
    }
    if (category.sortOrder != null && !Number.isFinite(category.sortOrder))
        throw new Error(`Collection ${index + 1} has an invalid order`);
    if (category.gameOrder != null) {
        if (!Array.isArray(category.gameOrder))
            throw new Error(`Collection ${index + 1} has invalid game order`);
        for (const id of category.gameOrder) {
            if (!positiveId(id))
                throw new Error(`Collection ${index + 1} has an invalid game id`);
        }
    }
}

function validateBackupBookmark(entry, categoryIds) {
    if (!isPlainObject(entry)) throw new Error('A saved game is invalid');
    const universeId = positiveId(entry.universeId);
    const rootPlaceId = positiveId(entry.rootPlaceId);
    if (!universeId || !rootPlaceId)
        throw new Error('A saved game is missing an id');
    const ids = Array.isArray(entry.categoryIds)
        ? entry.categoryIds
        : entry.categoryId
            ? [entry.categoryId]
            : [];
    if (!ids.length) throw new Error('A saved game has no collections');
    for (const id of ids) {
        if (typeof id !== 'string' || !categoryIds.has(id))
            throw new Error('A saved game references a missing collection');
    }
    return universeId;
}

export function exportBookmarkBackup(value) {
    return {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data: normalizeBookmarks(value),
    };
}

export function validateBookmarkData(value) {
    if (!isPlainObject(value)) throw new Error('The backup has no data');
    if (value.version != null && value.version > BOOKMARKS_VERSION)
        throw new Error('This backup version is not supported');
    if (!Array.isArray(value.categories))
        throw new Error('The backup has invalid collections');
    if (!isPlainObject(value.bookmarks))
        throw new Error('The backup has invalid saved games');

    const categoryIds = new Set();
    const names = new Set();
    value.categories.forEach((category, index) => {
        validateBackupCategory(category, index);
        if (categoryIds.has(category.id))
            throw new Error('The backup contains duplicate collections');
        categoryIds.add(category.id);
        if (category.id !== DEFAULT_CATEGORY_ID) {
            const name = category.name.trim().toLowerCase();
            if (names.has(name))
                throw new Error('The backup contains duplicate collection names');
            names.add(name);
        }
    });

    const universeIds = new Set();
    for (const entry of Object.values(value.bookmarks)) {
        const universeId = validateBackupBookmark(entry, categoryIds);
        if (universeIds.has(universeId))
            throw new Error('The backup contains duplicate saved games');
        universeIds.add(universeId);
    }

    return normalizeBookmarks(value);
}

export function parseBookmarkBackup(value) {
    if (!isPlainObject(value))
        throw new Error('The backup file is not valid JSON data');
    if (value.format !== BACKUP_FORMAT)
        throw new Error('This is not a RoValra collection backup');
    if (value.version !== BACKUP_VERSION)
        throw new Error('This backup version is not supported');
    return validateBookmarkData(value.data);
}
