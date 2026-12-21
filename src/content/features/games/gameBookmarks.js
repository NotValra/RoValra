import {
    BOOKMARKS_KEY,
    DEFAULT_CATEGORY_ID,
    normalizeBookmarks,
    positiveId,
    exportBookmarkBackup,
    parseBookmarkBackup,
} from '../../../shared/gameBookmarks.js';
import { getPlaceDetails, getUniversesDetails } from '../../core/apis/games.js';
import {
    getPlaceIdFromUrl,
    getUniverseIdFromUrl,
} from '../../core/idExtractor.js';
import {
    observeElement,
    observeAttributes,
    observeResize,
} from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { createOverlay } from '../../core/ui/overlay.js';
import { showConfirmationPrompt } from '../../core/ui/confirmationPrompt.js';
import { createButton } from '../../core/ui/buttons.js';
import { ChangeIcon, Icon } from '../../core/ui/buildericon.js';
import { fetchThumbnails } from '../../core/thumbnail/thumbnails.js';
import { t, ts } from '../../core/locale/i18n.js';

let initialization;
let state = normalizeBookmarks();
let picker = null;
let managerDialog = null;
let cardButtonsEnabled = true;
const listeners = new Set();
const controls = new Map();
const gameDetailsCache = new Map();
const EMOJI_CHOICES = [
    '🎮', '⭐', '🔥', '❤️', '🏆', '🧩', '🗺️', '🎯',
    '🚀', '🧠', '🏰', '🌙', '🌊', '🍀', '🤝', '💎',
    '🎲', '⚡', '🛠️', '🎨', '🎵', '📚', '🏃', '🧪',
];
const labels = {
    bookmark: ts('gameBookmarks.bookmark'),
    saved: ts('gameBookmarks.saved'),
    title: ts('gameBookmarks.title'),
    uncategorized: ts('gameBookmarks.uncategorized'),
    create: ts('gameBookmarks.create'),
    categoryName: ts('gameBookmarks.categoryName'),
    createSave: ts('gameBookmarks.createSave'),
    save: ts('gameBookmarks.save'),
    deleteCategory: ts('gameBookmarks.deleteCategory'),
    deleteCategoryConfirm: ts('gameBookmarks.deleteCategoryConfirm'),
    confirm: ts('gameBookmarks.confirm'),
    cancel: ts('gameBookmarks.cancel'),
    remove: ts('gameBookmarks.remove'),
    error: ts('gameBookmarks.error'),
    loading: ts('gameBookmarks.loading'),
    all: ts('gameBookmarks.all'),
    topic: ts('gameBookmarks.topic'),
    empty: ts('gameBookmarks.empty'),
    noneYet: ts('gameBookmarks.noneYet'),
    manage: ts('gameBookmarks.manage', 'Manage collections'),
    managerTitle: ts('gameBookmarks.managerTitle', 'Game collections'),
    search: ts('gameBookmarks.search', 'Search collections'),
    newCollection: ts('gameBookmarks.newCollection', 'New collection'),
    edit: ts('gameBookmarks.edit', 'Edit'),
    name: ts('gameBookmarks.name', 'Collection name'),
    emoji: ts('gameBookmarks.emoji', 'Emoji'),
    chooseEmoji: ts('gameBookmarks.chooseEmoji', 'Choose an emoji'),
    description: ts('gameBookmarks.description', 'Description'),
    tags: ts('gameBookmarks.tags', 'Tags'),
    tagPlaceholder: ts('gameBookmarks.tagPlaceholder', 'Add a tag'),
    addTag: ts('gameBookmarks.addTag', 'Add tag'),
    removeTag: ts('gameBookmarks.removeTag', 'Remove tag'),
    export: ts('gameBookmarks.export', 'Export backup'),
    import: ts('gameBookmarks.import', 'Import backup'),
    merge: ts('gameBookmarks.merge', 'Merge'),
    replace: ts('gameBookmarks.replace', 'Replace all'),
    mergeHint: ts(
        'gameBookmarks.mergeHint',
        'Merge adds the backup collections and games to yours. Collections with the same name are combined.',
    ),
    replaceHint: ts(
        'gameBookmarks.replaceHint',
        'Replace all removes your current collections and games before restoring the backup.',
    ),
    replaceConfirm: ts(
        'gameBookmarks.replaceConfirm',
        'Replace all collections? This deletes your current collections and cannot be undone.',
    ),
    emptyCollections: ts(
        'gameBookmarks.emptyCollections',
        'No collections yet. Create one to get started.',
    ),
    emptySearch: ts('gameBookmarks.emptySearch', 'No collections match your search.'),
    emptyGames: ts('gameBookmarks.emptyGames', 'No saved games in this collection.'),
    viewGames: ts('gameBookmarks.viewGames', 'View games'),
    loadingGames: ts('gameBookmarks.loadingGames', 'Loading games…'),
    removeGame: ts('gameBookmarks.removeGame', 'Remove from collection'),
    moveUp: ts('gameBookmarks.moveUp', 'Move up'),
    moveDown: ts('gameBookmarks.moveDown', 'Move down'),
    moveCollectionUp: ts('gameBookmarks.moveCollectionUp', 'Move collection up'),
    moveCollectionDown: ts('gameBookmarks.moveCollectionDown', 'Move collection down'),
    deleteCollection: ts('gameBookmarks.deleteCollection', 'Delete collection'),
    deleteCollectionConfirm: ts(
        'gameBookmarks.deleteCollectionConfirm',
        'Delete this collection? Saved games stay bookmarked and remain in your other collections.',
    ),
    invalidBackup: ts(
        'gameBookmarks.invalidBackup',
        'That file is not a valid RoValra collection backup.',
    ),
    importFailed: ts('gameBookmarks.importFailed', 'Could not import that backup.'),
    imported: ts('gameBookmarks.imported', 'Backup imported.'),
    exported: ts('gameBookmarks.exported', 'Backup downloaded.'),
    exportFailed: ts('gameBookmarks.exportFailed', 'Could not export your collections.'),
    errDuplicate: ts(
        'gameBookmarks.errDuplicate',
        'A collection with that name already exists.',
    ),
    errName: ts('gameBookmarks.errName', 'Enter a collection name.'),
    systemCollection: ts('gameBookmarks.systemCollection', 'Default collection'),
    gameFallback: ts('gameBookmarks.gameFallback', 'Game'),
    openGame: ts('gameBookmarks.openGame', 'Open game'),
    categories: ts('gameBookmarks.categories', 'Categories'),
    collectionTools: ts('gameBookmarks.collectionTools', 'Collection tools'),
};

export function getBookmarkState() {
    return state;
}
export function bookmarkLabel(key) {
    return labels[key];
}
export function subscribeBookmarks(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

async function sendOperation(operation) {
    const result = await chrome.runtime.sendMessage({ action: 'updateGameBookmarks', operation });
    if (!result?.state) throw new Error(result?.error || labels.error);
    acceptState(result.state);
    return result.state;
}

function formatGameCount(count) {
    return ts('gameBookmarks.gamesCount', {
        count,
        defaultValue: count === 1 ? '1 game' : `${count} games`,
    });
}

function getCategoryMembers(categoryId) {
    const category = state.categories.find((item) => item.id === categoryId);
    if (!category) return [];
    const members = Object.values(state.bookmarks).filter((game) =>
        game.categoryIds.includes(categoryId),
    );
    const memberIds = new Set(members.map((game) => game.universeId));
    const ordered = category.gameOrder.filter((id) => memberIds.has(id));
    for (const game of members) {
        if (!ordered.includes(game.universeId)) ordered.push(game.universeId);
    }
    return ordered.map((id) => state.bookmarks[id]);
}

async function loadGameDetails(universeIds) {
    const missing = [
        ...new Set(
            universeIds
                .map(positiveId)
                .filter((id) => id && !gameDetailsCache.has(id)),
        ),
    ];
    for (let index = 0; index < missing.length; index += 50) {
        const chunk = missing.slice(index, index + 50);
        const [details, thumbnails] = await Promise.all([
            getUniversesDetails(chunk).catch(() => []),
            fetchThumbnails(
                chunk.map((id) => ({ id })),
                'GameIcon',
                '150x150',
            ).catch(() => new Map()),
        ]);
        const detailsById = new Map(
            details.map((detail) => [Number(detail.id), detail]),
        );
        for (const id of chunk) {
            const detail = detailsById.get(id);
            const thumbnail = thumbnails.get(id);
            gameDetailsCache.set(id, {
                name: typeof detail?.name === 'string' ? detail.name : '',
                thumbnail: thumbnail?.imageUrl || '',
            });
        }
    }
    return universeIds.map((id) => gameDetailsCache.get(positiveId(id)));
}

export function createIconAction(iconName, label, onClick, className = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `rovalra-collection-icon-btn ${className}`.trim();
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(
        Icon({
            icon: iconName,
            material: true,
            size: 'medium',
        }),
    );
    button.addEventListener('click', onClick);
    return button;
}

// Overlay close resets the page scroll. Re-lock it while another overlay is
// still open (for example a dialog opened from this one).
function keepPageLocked() {
    document.body.style.overflow = document.querySelector(
        '.rovalra-global-overlay',
    )
        ? 'hidden'
        : '';
}

function matchesSearch(category, query) {
    if (!query) return true;
    const name =
        category.id === DEFAULT_CATEGORY_ID ? labels.uncategorized : category.name;
    return [name, category.description, ...(category.tags || [])]
        .join(' ')
        .toLowerCase()
        .includes(query);
}

export function openCollectionManager() {
    if (managerDialog) {
        managerDialog.overlay
            .querySelector('.rovalra-collection-search input')
            ?.focus();
        return managerDialog;
    }
    const previousFocus = document.activeElement;
    const body = document.createElement('section');
    body.className = 'rovalra-collection-manager';
    const toolbar = document.createElement('div');
    toolbar.className = 'rovalra-collection-toolbar';
    const searchWrap = document.createElement('div');
    searchWrap.className = 'rovalra-collection-search';
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = labels.search;
    search.setAttribute('aria-label', labels.search);
    search.className = 'form-control input-field';
    searchWrap.append(search);
    const toolbarActions = document.createElement('div');
    toolbarActions.className = 'rovalra-collection-toolbar-actions';
    const createCategory = createButton(labels.newCollection, 'primary');
    const importButton = createButton(labels.import);
    const exportButton = createButton(labels.export);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'application/json,.json';
    file.hidden = true;
    toolbarActions.append(createCategory, importButton, exportButton, file);
    toolbar.append(searchWrap, toolbarActions);
    const status = document.createElement('p');
    status.className = 'rovalra-collection-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const collections = document.createElement('div');
    collections.className = 'rovalra-collection-list';
    body.append(toolbar, status, collections);

    const expanded = new Set();
    let editingId = null;
    let creating = false;
    let closed = false;

    const setStatus = (message, isError = false) => {
        status.textContent = message || '';
        status.classList.toggle('is-error', Boolean(message) && isError);
    };

    const dialog = createOverlay({
        title: labels.managerTitle,
        bodyContent: body,
        maxWidth: '760px',
        showLogo: true,
        onClose: () => {
            closed = true;
            managerDialog = null;
            document.removeEventListener('keydown', keydown);
            keepPageLocked();
            if (previousFocus?.isConnected) previousFocus.focus();
        },
    });
    managerDialog = dialog;

    const keydown = (event) => {
        if (event.key === 'Escape') {
            if (
                document.querySelectorAll('.rovalra-global-overlay').length > 1
            )
                return;
            event.preventDefault();
            dialog.close();
            return;
        }
        if (event.key !== 'Tab') return;
        const focusable = [
            ...dialog.overlay.querySelectorAll(
                'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, a[href]',
            ),
        ].filter((element) => element.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };
    document.addEventListener('keydown', keydown);

    const mutate = async (operation, successMessage = '') => {
        setStatus('');
        try {
            await sendOperation(operation);
            if (closed) return true;
            setStatus(successMessage);
            render();
            return true;
        } catch {
            if (!closed) setStatus(labels.error, true);
            return false;
        }
    };

    const moveCategory = async (categoryId, offset) => {
        const ids = state.categories.map((item) => item.id);
        const from = ids.indexOf(categoryId);
        const to = from + offset;
        if (from < 0 || to < 0 || to >= ids.length) return;
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        await mutate({ type: 'reorderCategories', categoryIds: ids });
    };

    const moveCategoryBefore = async (draggedId, targetId) => {
        if (!draggedId || !targetId || draggedId === targetId) return;
        const ids = state.categories.map((item) => item.id);
        const from = ids.indexOf(draggedId);
        const to = ids.indexOf(targetId);
        if (from < 0 || to < 0) return;
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        await mutate({ type: 'reorderCategories', categoryIds: ids });
    };

    const moveGame = async (categoryId, universeId, offset) => {
        const ids = getCategoryMembers(categoryId).map((game) => game.universeId);
        const from = ids.indexOf(universeId);
        const to = from + offset;
        if (from < 0 || to < 0 || to >= ids.length) return;
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        await mutate({ type: 'reorderGames', categoryId, universeIds: ids });
    };

    const moveGameBefore = async (categoryId, draggedId, targetId) => {
        if (draggedId === targetId) return;
        const ids = getCategoryMembers(categoryId).map((game) => game.universeId);
        const from = ids.indexOf(draggedId);
        const to = ids.indexOf(targetId);
        if (from < 0 || to < 0) return;
        ids.splice(to, 0, ids.splice(from, 1)[0]);
        await mutate({ type: 'reorderGames', categoryId, universeIds: ids });
    };

    const renderGames = async (container, category) => {
        const members = getCategoryMembers(category.id);
        if (!members.length) {
            const empty = document.createElement('p');
            empty.className = 'rovalra-collection-empty-games';
            empty.textContent = labels.emptyGames;
            container.replaceChildren(empty);
            return;
        }
        container.textContent = labels.loadingGames;
        const details = await loadGameDetails(
            members.map((game) => game.universeId),
        );
        if (!container.isConnected) return;
        container.replaceChildren();
        const gameList = document.createElement('ol');
        gameList.className = 'rovalra-collection-games-list';
        const addGameRow = (game, index) => {
            const info = details[index] || {};
            const row = document.createElement('li');
            row.className = 'rovalra-collection-game';
            row.draggable = true;
            row.dataset.id = String(game.universeId);
            const handle = document.createElement('span');
            handle.className = 'rovalra-collection-game-drag';
            handle.setAttribute('aria-hidden', 'true');
            handle.append(
                Icon({
                    icon: 'drag_indicator',
                    material: true,
                    size: 'small',
                }),
            );
            const thumbnail = document.createElement('img');
            thumbnail.className = 'rovalra-collection-game-thumb';
            thumbnail.alt = '';
            thumbnail.loading = 'lazy';
            if (info.thumbnail) thumbnail.src = info.thumbnail;
            else thumbnail.hidden = true;
            const infoWrap = document.createElement('div');
            infoWrap.className = 'rovalra-collection-game-info';
            const link = document.createElement('a');
            link.className = 'rovalra-collection-game-name';
            link.href = `https://www.roblox.com/games/${game.rootPlaceId}`;
            link.textContent =
                info.name || `${labels.gameFallback} ${game.universeId}`;
            link.title = labels.openGame;
            infoWrap.append(link);
            const actions = document.createElement('div');
            actions.className = 'rovalra-collection-game-actions';
            const up = createIconAction(
                'arrow_upward',
                labels.moveUp,
                () => moveGame(category.id, game.universeId, -1),
            );
            up.disabled = index === 0;
            const down = createIconAction(
                'arrow_downward',
                labels.moveDown,
                () => moveGame(category.id, game.universeId, 1),
            );
            down.disabled = index === members.length - 1;
            const remove = createIconAction(
                'remove_circle_outline',
                labels.removeGame,
                () =>
                    mutate({
                        type: 'removeFromCategory',
                        categoryId: category.id,
                        universeId: game.universeId,
                    }),
                'is-danger',
            );
            actions.append(up, down, remove);
            row.append(handle, thumbnail, infoWrap, actions);
            row.addEventListener('dragstart', (event) => {
                event.dataTransfer.setData('text/plain', String(game.universeId));
                event.dataTransfer.effectAllowed = 'move';
                row.classList.add('is-dragging');
            });
            row.addEventListener('dragend', () => {
                row.classList.remove('is-dragging');
            });
            row.addEventListener('dragover', (event) => {
                event.preventDefault();
                row.classList.add('is-drop-target');
            });
            row.addEventListener('dragleave', () => {
                row.classList.remove('is-drop-target');
            });
            row.addEventListener('drop', (event) => {
                event.preventDefault();
                row.classList.remove('is-drop-target');
                const dragged = positiveId(
                    event.dataTransfer.getData('text/plain'),
                );
                if (dragged)
                    moveGameBefore(
                        category.id,
                        dragged,
                        game.universeId,
                    );
            });
            gameList.append(row);
        };
        members.forEach(addGameRow);
        container.append(gameList);
    };

    const buildTagEditor = (initialTags = []) => {
        const element = document.createElement('div');
        element.className = 'rovalra-collection-tags';
        const chips = document.createElement('div');
        chips.className = 'rovalra-collection-tag-chips';
        const tags = new Set(initialTags);
        const renderChips = () => {
            chips.replaceChildren();
            for (const tag of tags) {
                const chip = document.createElement('span');
                chip.className = 'rovalra-collection-tag';
                chip.append(document.createTextNode(`#${tag}`));
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'rovalra-collection-tag-remove';
                remove.setAttribute('aria-label', labels.removeTag);
                remove.title = labels.removeTag;
                remove.textContent = '×';
                remove.addEventListener('click', () => {
                    tags.delete(tag);
                    renderChips();
                });
                chip.append(remove);
                chips.append(chip);
            }
        };
        const entry = document.createElement('div');
        entry.className = 'rovalra-collection-tag-entry';
        const input = document.createElement('input');
        input.className = 'form-control input-field';
        input.maxLength = 30;
        input.placeholder = labels.tagPlaceholder;
        input.setAttribute('aria-label', labels.tagPlaceholder);
        const add = createButton(labels.addTag);
        add.type = 'button';
        const addTag = () => {
            const value = input.value.trim().toLowerCase();
            if (!value) return;
            if (tags.size >= 20) {
                setStatus(
                    ts('gameBookmarks.tagLimit', {
                        defaultValue: 'You can add up to 20 tags.',
                    }),
                    true,
                );
                return;
            }
            tags.add(value.slice(0, 30));
            input.value = '';
            renderChips();
            input.focus();
        };
        add.addEventListener('click', addTag);
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            addTag();
        });
        entry.append(input, add);
        element.append(chips, entry);
        renderChips();
        return { element, getTags: () => [...tags], addPending: addTag };
    };

    const buildEditor = (item) => {
        const form = document.createElement('form');
        form.className = 'rovalra-collection-form';
        const heading = document.createElement('strong');
        heading.className = 'rovalra-collection-form-title';
        heading.textContent = item ? labels.edit : labels.newCollection;
        const nameField = document.createElement('label');
        nameField.className = 'rovalra-collection-field';
        const nameLabel = document.createElement('span');
        nameLabel.textContent = labels.name;
        const nameInput = document.createElement('input');
        nameInput.name = 'name';
        nameInput.className = 'form-control input-field';
        nameInput.maxLength = 60;
        nameInput.required = true;
        nameInput.value = item?.name || '';
        nameInput.placeholder = labels.name;
        nameField.append(nameLabel, nameInput);
        const emojiField = document.createElement('label');
        emojiField.className = 'rovalra-collection-field';
        const emojiLabel = document.createElement('span');
        emojiLabel.textContent = labels.emoji;
        const emojiRow = document.createElement('div');
        emojiRow.className = 'rovalra-collection-emoji-row';
        const emojiInput = document.createElement('input');
        emojiInput.name = 'emoji';
        emojiInput.className = 'form-control input-field';
        emojiInput.maxLength = 12;
        emojiInput.value = item?.emoji || '';
        emojiInput.placeholder = labels.emoji;
        emojiInput.setAttribute('aria-label', labels.chooseEmoji);
        const emojiButton = document.createElement('button');
        emojiButton.type = 'button';
        emojiButton.className = 'rovalra-collection-emoji-button';
        emojiButton.textContent = '🙂';
        emojiButton.setAttribute('aria-label', labels.chooseEmoji);
        emojiButton.title = labels.chooseEmoji;
        const palette = document.createElement('div');
        palette.className = 'rovalra-collection-emoji-palette';
        palette.hidden = true;
        palette.setAttribute('role', 'listbox');
        palette.setAttribute('aria-label', labels.chooseEmoji);
        for (const emoji of EMOJI_CHOICES) {
            const choice = document.createElement('button');
            choice.type = 'button';
            choice.className = 'rovalra-collection-emoji-choice';
            choice.textContent = emoji;
            choice.setAttribute('role', 'option');
            choice.setAttribute('aria-label', `${labels.chooseEmoji}: ${emoji}`);
            choice.addEventListener('click', () => {
                emojiInput.value = emoji;
                palette.hidden = true;
                emojiInput.focus();
            });
            palette.append(choice);
        }
        emojiButton.addEventListener('click', () => {
            palette.hidden = !palette.hidden;
            if (!palette.hidden) palette.querySelector('button')?.focus();
        });
        emojiRow.append(emojiInput, emojiButton);
        emojiField.append(emojiLabel, emojiRow, palette);
        const descriptionField = document.createElement('label');
        descriptionField.className = 'rovalra-collection-field';
        const descriptionLabel = document.createElement('span');
        descriptionLabel.textContent = labels.description;
        const descriptionInput = document.createElement('textarea');
        descriptionInput.name = 'description';
        descriptionInput.className = 'form-control input-field';
        descriptionInput.maxLength = 240;
        descriptionInput.rows = 3;
        descriptionInput.value = item?.description || '';
        descriptionInput.placeholder = labels.description;
        descriptionField.append(descriptionLabel, descriptionInput);
        const tagsField = document.createElement('div');
        tagsField.className = 'rovalra-collection-field';
        const tagsLabel = document.createElement('span');
        tagsLabel.textContent = labels.tags;
        const tagEditor = buildTagEditor(item?.tags || []);
        tagsField.append(tagsLabel, tagEditor.element);
        const actions = document.createElement('div');
        actions.className = 'rovalra-collection-form-actions';
        const save = createButton(item ? labels.save : labels.createSave, 'primary');
        save.type = 'submit';
        const cancel = createButton(labels.cancel);
        cancel.type = 'button';
        cancel.addEventListener('click', () => {
            creating = false;
            editingId = null;
            setStatus('');
            render();
        });
        actions.append(cancel, save);
        form.append(
            heading,
            nameField,
            emojiField,
            descriptionField,
            tagsField,
            actions,
        );
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const name = nameInput.value.trim();
            if (!name) {
                setStatus(labels.errName, true);
                nameInput.focus();
                return;
            }
            tagEditor.addPending();
            save.disabled = true;
            setStatus('');
            try {
                const stateOperation = {
                    name,
                    emoji: emojiInput.value.trim(),
                    description: descriptionInput.value.trim(),
                    tags: tagEditor.getTags(),
                };
                if (item)
                    await sendOperation({
                        type: 'editCategory',
                        categoryId: item.id,
                        ...stateOperation,
                    });
                else
                    await sendOperation({
                        type: 'createCategory',
                        ...stateOperation,
                    });
                creating = false;
                editingId = null;
                setStatus('');
                render();
            } catch (error) {
                setStatus(
                    /already exists/i.test(error?.message || '')
                        ? labels.errDuplicate
                        : labels.error,
                    true,
                );
                save.disabled = false;
            }
        });
        return form;
    };

    const buildCollectionCard = (item) => {
        const isSystem = item.id === DEFAULT_CATEGORY_ID;
        const members = getCategoryMembers(item.id);
        const card = document.createElement('article');
        card.className = 'rovalra-collection-card';
        if (isSystem) card.classList.add('is-system');
        card.dataset.id = item.id;
        card.draggable = !isSystem;
        const header = document.createElement('div');
        header.className = 'rovalra-collection-card-header';
        if (!isSystem) {
            const handle = document.createElement('span');
            handle.className = 'rovalra-collection-drag';
            handle.setAttribute('aria-hidden', 'true');
            handle.append(
                Icon({
                    icon: 'drag_indicator',
                    material: true,
                    size: 'small',
                }),
            );
            header.append(handle);
        }
        const emoji = document.createElement('span');
        emoji.className = 'rovalra-collection-emoji';
        emoji.textContent = item.emoji || (isSystem ? '📁' : '🎮');
        emoji.setAttribute('aria-hidden', 'true');
        const titleWrap = document.createElement('div');
        titleWrap.className = 'rovalra-collection-title';
        const title = document.createElement('strong');
        title.textContent = isSystem ? labels.uncategorized : item.name;
        titleWrap.append(title);
        if (isSystem) {
            const system = document.createElement('span');
            system.className = 'rovalra-collection-system-badge';
            system.textContent = labels.systemCollection;
            titleWrap.append(system);
        }
        const count = document.createElement('span');
        count.className = 'rovalra-collection-count';
        count.textContent = formatGameCount(members.length);
        const actions = document.createElement('div');
        actions.className = 'rovalra-collection-card-actions';
        if (!isSystem) {
            const sourceIndex = state.categories.findIndex(
                (entry) => entry.id === item.id,
            );
            const up = createIconAction(
                'arrow_upward',
                labels.moveCollectionUp,
                () => moveCategory(item.id, -1),
            );
            up.disabled = sourceIndex === 0;
            const down = createIconAction(
                'arrow_downward',
                labels.moveCollectionDown,
                () => moveCategory(item.id, 1),
            );
            down.disabled = sourceIndex === state.categories.length - 1;
            const edit = createButton(labels.edit);
            edit.addEventListener('click', () => {
                editingId = item.id;
                creating = false;
                setStatus('');
                render();
                collections
                    .querySelector(
                        `.rovalra-collection-form input[name="name"]`,
                    )
                    ?.focus();
            });
            const deleteButton = createButton(labels.deleteCollection, 'alert');
            deleteButton.addEventListener('click', () => {
                showConfirmationPrompt({
                    title: labels.deleteCollection,
                    message: labels.deleteCollectionConfirm,
                    confirmText: labels.confirm,
                    cancelText: labels.cancel,
                    confirmType: 'alert',
                    onConfirm: async () => {
                        keepPageLocked();
                        await mutate({
                            type: 'deleteCategory',
                            categoryId: item.id,
                        });
                    },
                    onCancel: keepPageLocked,
                });
            });
            actions.append(up, down, edit, deleteButton);
        }
        header.append(emoji, titleWrap, count, actions);
        card.append(header);
        if (item.description) {
            const description = document.createElement('p');
            description.className = 'rovalra-collection-description';
            description.textContent = item.description;
            card.append(description);
        }
        if (item.tags.length) {
            const tags = document.createElement('div');
            tags.className = 'rovalra-collection-card-tags';
            for (const tag of item.tags) {
                const chip = document.createElement('span');
                chip.className = 'rovalra-collection-tag';
                chip.textContent = `#${tag}`;
                tags.append(chip);
            }
            card.append(tags);
        }
        const details = document.createElement('details');
        details.className = 'rovalra-collection-games';
        details.open = expanded.has(item.id);
        const summary = document.createElement('summary');
        summary.textContent = formatGameCount(members.length);
        const games = document.createElement('div');
        games.className = 'rovalra-collection-games-body';
        details.append(summary, games);
        details.addEventListener('toggle', () => {
            if (details.open) {
                expanded.add(item.id);
                renderGames(games, item);
            } else {
                expanded.delete(item.id);
            }
        });
        if (details.open) renderGames(games, item);
        card.append(details);
        if (!isSystem) {
            card.addEventListener('dragstart', (event) => {
                event.dataTransfer.setData('text/plain', item.id);
                event.dataTransfer.effectAllowed = 'move';
                card.classList.add('is-dragging');
            });
            card.addEventListener('dragend', () => {
                card.classList.remove('is-dragging');
            });
            card.addEventListener('dragover', (event) => {
                event.preventDefault();
                card.classList.add('is-drop-target');
            });
            card.addEventListener('dragleave', () => {
                card.classList.remove('is-drop-target');
            });
            card.addEventListener('drop', (event) => {
                event.preventDefault();
                card.classList.remove('is-drop-target');
                moveCategoryBefore(
                    event.dataTransfer.getData('text/plain'),
                    item.id,
                );
            });
        }
        return card;
    };

    const render = () => {
        if (closed) return;
        search.disabled = creating || Boolean(editingId);
        createCategory.disabled = creating || Boolean(editingId);
        collections.replaceChildren();
        if (creating) collections.append(buildEditor(null));
        const query = search.value.trim().toLowerCase();
        const system = state.categories.find(
            (item) => item.id === DEFAULT_CATEGORY_ID,
        );
        const custom = state.categories.filter(
            (item) => item.id !== DEFAULT_CATEGORY_ID,
        );
        const visible = custom.filter((item) => matchesSearch(item, query));
        const showSystem = Boolean(system && matchesSearch(system, query));
        if (!visible.length && !showSystem && !creating) {
            const empty = document.createElement('p');
            empty.className = 'rovalra-collection-empty';
            empty.textContent = query ? labels.emptySearch : labels.emptyCollections;
            collections.append(empty);
        }
        for (const item of visible) {
            collections.append(
                editingId === item.id
                    ? buildEditor(item)
                    : buildCollectionCard(item),
            );
        }
        if (showSystem) collections.append(buildCollectionCard(system));
        if (creating) {
            requestAnimationFrame(() =>
                collections
                    .querySelector(
                        '.rovalra-collection-form input[name="name"]',
                    )
                    ?.focus(),
            );
        }
    };

    const mergeImported = (imported, mode) =>
        mode === 'replace' ? imported : mergeBackup(state, imported);

    const showImportDialog = (imported) => {
        const content = document.createElement('div');
        content.className = 'rovalra-collection-import';
        const mergeText = document.createElement('p');
        mergeText.textContent = labels.mergeHint;
        const replaceText = document.createElement('p');
        replaceText.textContent = labels.replaceHint;
        content.append(mergeText, replaceText);
        const merge = createButton(labels.merge, 'primary');
        const replace = createButton(labels.replace, 'alert');
        const cancel = createButton(labels.cancel);
        const choice = createOverlay({
            title: labels.import,
            bodyContent: content,
            actions: [cancel, replace, merge],
            maxWidth: '480px',
            showLogo: true,
            onClose: keepPageLocked,
        });
        merge.addEventListener('click', async () => {
            choice.close();
            keepPageLocked();
            await mutate(
                {
                    type: 'replaceState',
                    state: mergeImported(imported, 'merge'),
                },
                labels.imported,
            );
        });
        replace.addEventListener('click', () => {
            showConfirmationPrompt({
                title: labels.replace,
                message: labels.replaceConfirm,
                confirmText: labels.replace,
                cancelText: labels.cancel,
                confirmType: 'alert',
                onConfirm: async () => {
                    keepPageLocked();
                    choice.close();
                    keepPageLocked();
                    await mutate(
                        {
                            type: 'replaceState',
                            state: mergeImported(imported, 'replace'),
                        },
                        labels.imported,
                    );
                },
                onCancel: keepPageLocked,
            });
        });
        cancel.addEventListener('click', () => choice.close());
    };

    search.addEventListener('input', render);
    createCategory.addEventListener('click', () => {
        creating = true;
        editingId = null;
        setStatus('');
        render();
    });
    exportButton.addEventListener('click', () => {
        try {
            const backup = exportBookmarkBackup(state);
            const blob = new Blob([JSON.stringify(backup, null, 2)], {
                type: 'application/json',
            });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            const date = new Date().toISOString().slice(0, 10);
            anchor.href = url;
            anchor.download = `rovalra-game-collections-${date}.json`;
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setStatus(labels.exported);
        } catch {
            setStatus(labels.exportFailed, true);
        }
    });
    importButton.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        try {
            const parsed = JSON.parse(await chosen.text());
            showImportDialog(parseBookmarkBackup(parsed));
        } catch {
            setStatus(labels.invalidBackup, true);
        } finally {
            file.value = '';
        }
    });

    render();
    return dialog;
}

function mergeBackup(current, incoming) {
    const merged = normalizeBookmarks(current);
    const mappedIds = new Map([[DEFAULT_CATEGORY_ID, DEFAULT_CATEGORY_ID]]);
    for (const source of incoming.categories) {
        if (source.id === DEFAULT_CATEGORY_ID) continue;
        let target = merged.categories.find(
            (item) => item.name.toLowerCase() === source.name.toLowerCase(),
        );
        if (!target) {
            target = normalizeBookmarks({
                categories: [source],
            }).categories.find((item) => item.id === source.id);
            target.id = crypto.randomUUID();
            target.sortOrder = merged.categories.length;
            target.gameOrder = [];
            merged.categories.push(target);
        } else {
            if (!target.emoji && source.emoji) target.emoji = source.emoji;
            if (!target.description && source.description)
                target.description = source.description;
            target.tags = [
                ...new Set([...target.tags, ...source.tags]),
            ].slice(0, 20);
        }
        mappedIds.set(source.id, target.id);
    }
    for (const game of Object.values(incoming.bookmarks)) {
        const memberships = [
            ...new Set(
                game.categoryIds
                    .map((id) => mappedIds.get(id))
                    .filter(Boolean),
            ),
        ];
        const existing = merged.bookmarks[game.universeId];
        merged.bookmarks[game.universeId] = {
            universeId: game.universeId,
            rootPlaceId: existing?.rootPlaceId || game.rootPlaceId,
            categoryIds: [
                ...new Set([
                    ...(existing?.categoryIds || []),
                    ...memberships,
                ]),
            ],
        };
    }
    for (const source of incoming.categories) {
        const target = merged.categories.find(
            (item) => item.id === mappedIds.get(source.id),
        );
        if (!target) continue;
        for (const universeId of source.gameOrder) {
            const game = incoming.bookmarks[universeId];
            if (!game?.categoryIds.includes(source.id)) continue;
            if (!game.categoryIds.every((id) => mappedIds.has(id))) continue;
            if (!merged.bookmarks[universeId]?.categoryIds.includes(target.id))
                continue;
            if (!target.gameOrder.includes(universeId))
                target.gameOrder.push(universeId);
        }
    }
    return normalizeBookmarks(merged);
}

function updateBookmarkIcon(button, saved) {
    ChangeIcon(button.querySelector('icon'), {
        icon: saved ? 'bookmark' : 'bookmark_border',
        filled: saved,
    });
}

function acceptState(value) {
    state = normalizeBookmarks(value);
    for (const [button, getGame] of controls) {
        if (!button.isConnected) {
            controls.delete(button);
            continue;
        }
        const saved = Boolean(state.bookmarks[getGame()?.universeId]);
        button.setAttribute('aria-pressed', String(saved));
        button.title = saved ? labels.saved : labels.bookmark;
        button.setAttribute('aria-label', button.title);
        updateBookmarkIcon(button, saved);
        const label = button.querySelector('.icon-label');
        if (label) label.textContent = button.title;
    }
    for (const listener of listeners) listener(state);
}

export function createBookmarkButton(getGame, compact = true) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rovalra-bookmark-control';
    const icon = Icon({
        icon: 'bookmark_border',
        material: true,
        size: 'large',
    });
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon);
    if (!compact) {
        const label = document.createElement('span');
        label.textContent = labels.bookmark;
        label.className = 'icon-label';
        button.append(label);
    }
    controls.set(button, getGame);
    const saved = Boolean(state.bookmarks[getGame()?.universeId]);
    updateBookmarkIcon(button, saved);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', saved ? labels.saved : labels.bookmark);
    button.title = saved ? labels.saved : labels.bookmark;
    const blockCardNavigation = (event) => {
        event.preventDefault();
        event.stopPropagation();
    };
    button.addEventListener('pointerdown', blockCardNavigation);
    button.addEventListener('mousedown', blockCardNavigation);
    button.addEventListener('mouseup', blockCardNavigation);
    button.addEventListener('click', (event) => {
        blockCardNavigation(event);
        openPicker(getGame, button);
    });
    button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
        }
    });
    return button;
}

function createDeleteCategoryButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className =
        'btn-control-sm rovalra-ui-btn rovalra-bookmark-delete-category';
    button.setAttribute('aria-label', labels.deleteCategory);
    button.title = labels.deleteCategory;
    const icon = Icon({
        icon: 'delete',
        filled: true,
        material: true,
        size: 'medium',
    });
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon);
    return button;
}

async function resolveGame(input) {
    let universeId = positiveId(input?.universeId);
    let rootPlaceId = positiveId(input?.rootPlaceId);
    if (!universeId && input?.placeId) {
        const detail = await getPlaceDetails(input.placeId);
        universeId = positiveId(detail?.universeId);
        rootPlaceId = positiveId(detail?.universeRootPlaceId);
    }
    if (universeId && !rootPlaceId) {
        const [detail] = await getUniversesDetails([universeId]);
        rootPlaceId = positiveId(detail?.rootPlaceId);
    }
    if (!universeId || !rootPlaceId) throw new Error('Game unavailable');
    return { universeId, rootPlaceId };
}

async function openPicker(getGame, opener) {
    picker?.close();
    const body = document.createElement('div');
    body.className = 'rovalra-bookmark-picker';
    body.textContent = labels.loading;
    let unsubscribeState = () => {};
    const dialog = createOverlay({
        title: labels.title,
        bodyContent: body,
        maxWidth: '440px',
        showLogo: true,
        onClose: () => {
            unsubscribeState();
            document.removeEventListener('keydown', keydown);
            if (picker === dialog) picker = null;
            keepPageLocked();
            if (opener.isConnected) opener.focus();
        },
    });
    const keydown = (event) => {
        // Escape always closes the topmost overlay; never close this dialog
        // while the collection manager or a confirmation prompt is on top.
        if (managerDialog) return;
        if (document.querySelectorAll('.rovalra-global-overlay').length > 1)
            return;
        if (event.key === 'Escape') dialog.close();
        if (event.key !== 'Tab') return;
        const focusable = [
            ...dialog.overlay.querySelectorAll(
                'button:not(:disabled), input:not(:disabled)',
            ),
        ].filter((element) => element.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0],
            last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
        }
    };
    document.addEventListener('keydown', keydown);
    picker = dialog;
    try {
        const game = await resolveGame(getGame());
        if (picker !== dialog) return;
        body.replaceChildren();
        const error = document.createElement('div');
        error.setAttribute('role', 'alert');
        async function save(operation) {
            const inputs = [...body.querySelectorAll('button, input')];
            inputs.forEach((input) => {
                input.disabled = true;
            });
            error.textContent = '';
            try {
                const result = await chrome.runtime.sendMessage({
                    action: 'updateGameBookmarks',
                    operation: { ...game, ...operation },
                });
                if (!result?.state)
                    throw new Error(result?.error || labels.error);
                acceptState(result.state);
                dialog.close();
            } catch {
                error.textContent = labels.error;
                inputs.forEach((input) => {
                    input.disabled = false;
                });
            }
        }
        const selected = new Set(
            state.bookmarks[game.universeId]?.categoryIds || [
                DEFAULT_CATEGORY_ID,
            ],
        );
        const categoryList = document.createElement('div');
        categoryList.className = 'rovalra-bookmark-category-list';
        categoryList.setAttribute('aria-label', labels.title);
        const renderCategories = () => {
            categoryList.replaceChildren();
            for (const category of state.categories) {
                const row = document.createElement('label');
                row.className = 'rovalra-bookmark-category-row';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = selected.has(category.id);
                checkbox.addEventListener('change', () => {
                    if (checkbox.checked) selected.add(category.id);
                    else selected.delete(category.id);
                });
                const name = document.createElement('span');
                name.className = 'rovalra-bookmark-category-name';
                name.textContent =
                    category.id === DEFAULT_CATEGORY_ID
                        ? labels.uncategorized
                        : `${category.emoji ? `${category.emoji} ` : ''}${category.name}`;
                if (category.description) name.title = category.description;
                row.append(checkbox, name);
                if (category.id !== DEFAULT_CATEGORY_ID) {
                    const removeCategory = createDeleteCategoryButton();
                    const deleteCategory = async () => {
                        removeCategory.disabled = true;
                        try {
                            const result = await chrome.runtime.sendMessage({
                                action: 'updateGameBookmarks',
                                operation: {
                                    type: 'deleteCategory',
                                    categoryId: category.id,
                                },
                            });
                            if (!result?.state)
                                throw new Error(result?.error || labels.error);
                            acceptState(result.state);
                            selected.delete(category.id);
                            renderCategories();
                        } catch {
                            error.textContent = labels.error;
                            removeCategory.disabled = false;
                        }
                    };
                    removeCategory.addEventListener('click', (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        showConfirmationPrompt({
                            title: labels.deleteCategory,
                            message: labels.deleteCategoryConfirm,
                            confirmText: labels.confirm,
                            cancelText: labels.cancel,
                            confirmType: 'alert',
                            onConfirm: () => {
                                keepPageLocked();
                                deleteCategory();
                            },
                            onCancel: keepPageLocked,
                        });
                    });
                    row.append(removeCategory);
                }
                categoryList.append(row);
            }
        };
        renderCategories();
        unsubscribeState = subscribeBookmarks(() => {
            if (picker !== dialog) return;
            const current = getBookmarkState();
            for (const id of [...selected]) {
                if (!current.categories.some((item) => item.id === id))
                    selected.delete(id);
            }
            renderCategories();
        });
        const form = document.createElement('form');
        form.hidden = true;
        const input = document.createElement('input');
        input.className = 'form-control input-field';
        input.placeholder = labels.categoryName;
        input.setAttribute('aria-label', labels.categoryName);
        input.maxLength = 60;
        input.required = true;
        const submit = createButton(labels.createSave, 'primary');
        submit.type = 'submit';
        form.append(input, submit);
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const name = input.value.trim();
            if (!name) return;
            submit.disabled = true;
            error.textContent = '';
            try {
                let category = getBookmarkState().categories.find(
                    (item) => item.name.toLowerCase() === name.toLowerCase(),
                );
                if (!category) {
                    const created = await sendOperation({
                        type: 'createCategory',
                        name,
                    });
                    category = created.categories.find(
                        (item) =>
                            item.name.toLowerCase() === name.toLowerCase(),
                    );
                }
                if (category) selected.add(category.id);
                await sendOperation({
                    type: 'save',
                    ...game,
                    categoryIds: [...selected],
                });
                input.value = '';
                form.hidden = true;
                create.hidden = false;
                renderCategories();
            } catch (submitError) {
                error.textContent = /already exists/i.test(
                    submitError?.message || '',
                )
                    ? labels.errDuplicate
                    : labels.error;
            } finally {
                submit.disabled = false;
            }
        });
        const create = createButton(labels.create);
        create.type = 'button';
        create.addEventListener('click', () => {
            form.hidden = false;
            create.hidden = true;
            input.focus();
        });
        const saveChanges = createButton(labels.save, 'primary');
        saveChanges.type = 'button';
        saveChanges.addEventListener('click', () =>
            save({ type: 'save', categoryIds: [...selected] }),
        );
        const manage = document.createElement('button');
        manage.type = 'button';
        manage.className = 'rovalra-bookmark-manage-link';
        manage.textContent = labels.manage;
        manage.addEventListener('click', () => {
            keepPageLocked();
            openCollectionManager();
        });
        body.append(categoryList, manage, create, form, saveChanges);
        if (state.bookmarks[game.universeId]) {
            body.append(
                createButton(labels.remove, 'alert', {
                    onClick: () => save({ type: 'remove' }),
                }),
            );
        }
        body.append(error);
        body.querySelector('button')?.focus();
    } catch {
        body.textContent = labels.error;
    }
}

function cardGame(link) {
    return {
        universeId:
            positiveId(getUniverseIdFromUrl(link.href)) || positiveId(link.id),
        placeId: positiveId(getPlaceIdFromUrl(link.href)),
    };
}

function attachCard(link) {
    if (!cardButtonsEnabled) return;
    if (!getPlaceIdFromUrl(link.href)) return;
    const thumbnail = link.querySelector(
        '.game-card-thumb-container, .featured-game-icon-container',
    );
    const host =
        link.closest('[data-testid="game-tile"], .game-card-container') ||
        link.parentElement;
    if (!thumbnail || !host || host.querySelector('.rovalra-bookmark-control'))
        return;
    host.classList.add('rovalra-bookmark-card-host');
    const button = createBookmarkButton(() => cardGame(link));
    button.classList.add('rovalra-bookmark-card');
    host.append(button);
}

function updateCardButtons(enabled) {
    cardButtonsEnabled = enabled;
    if (enabled) {
        document
            .querySelectorAll('a.game-card-link[href*="/games/"]')
            .forEach(attachCard);
        return;
    }
    for (const button of document.querySelectorAll('.rovalra-bookmark-card')) {
        controls.delete(button);
        const host = button.closest('.rovalra-bookmark-card-host');
        button.remove();
        if (!host?.querySelector('.rovalra-bookmark-card'))
            host?.classList.remove('rovalra-bookmark-card-host');
    }
}

let detailCleanup = null;
function attachDetail() {
    detailCleanup?.();
    detailCleanup = null;
    const meta = document.querySelector('#game-detail-meta-data');
    const title = document.querySelector(
        '#game-detail-page .game-title-container',
    );
    const row = document.querySelector(
        '#game-detail-page .favorite-follow-vote-share',
    );
    const contextMenu = document.querySelector('#game-context-menu');
    if (!meta || !title || (!row && !contextMenu)) return;
    const getGame = () => ({
        universeId: positiveId(meta.dataset.universeId),
        rootPlaceId: positiveId(meta.dataset.rootPlaceId),
    });
    const button = createBookmarkButton(getGame, false);
    button.id = 'rovalra-game-bookmark';
    const item = document.createElement('li');
    item.className = 'rovalra-bookmark-action';
    const attributes = observeAttributes(meta, () => acceptState(state), [
        'data-universe-id',
        'data-root-place-id',
    ]);
    if (contextMenu) {
        button.classList.add('rovalra-bookmark-context-menu-button');
        contextMenu.append(button);
        detailCleanup = () => {
            attributes.disconnect();
            controls.delete(button);
            button.remove();
        };
        return;
    }
    function place() {
        if (!title.isConnected || !row.isConnected) return;
        title.classList.remove('rovalra-bookmark-header');
        button.classList.remove('rovalra-bookmark-fallback');
        item.remove();
        const favorite = row.querySelector('.game-favorite-button-container');
        const follow = row.querySelector('.game-follow-button-container');
        const votes = row.querySelector('.voting-panel');
        const width = row.getBoundingClientRect().width;
        const needed = [favorite, follow, votes].reduce(
            (sum, element) =>
                sum + (element?.getBoundingClientRect().width || 0),
            0,
        );
        if (favorite && follow && votes && width >= needed + 80) {
            item.append(button);
            favorite.after(item);
            const a = favorite.getBoundingClientRect(),
                b = votes.getBoundingClientRect();
            if (
                Math.abs(a.top - b.top) < 16 &&
                b.right <= row.getBoundingClientRect().right + 1
            )
                return;
            item.remove();
        }
        title.classList.add('rovalra-bookmark-header');
        button.classList.add('rovalra-bookmark-fallback');
        title.prepend(button);
    }
    place();
    const resize = observeResize(row, place);
    detailCleanup = () => {
        resize.unobserve();
        attributes.disconnect();
        controls.delete(button);
        button.remove();
        item.remove();
        title.classList.remove('rovalra-bookmark-header');
    };
}

export function init() {
    initialization ||= initialize();
    return initialization;
}

async function initialize() {
    await Promise.all(
        Object.keys(labels).map(async (key) => {
            labels[key] = await t(`gameBookmarks.${key}`, {
                defaultValue: labels[key],
            });
        }),
    );
    if ((await settings.gameBookmarksEnabled) === false) return;
    cardButtonsEnabled =
        (await settings.gameBookmarksCardButtonsEnabled) !== false;
    acceptState((await chrome.storage.local.get(BOOKMARKS_KEY))[BOOKMARKS_KEY]);
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[BOOKMARKS_KEY])
            acceptState(changes[BOOKMARKS_KEY].newValue);
        if (area === 'local' && changes.gameBookmarksCardButtonsEnabled)
            updateCardButtons(
                changes.gameBookmarksCardButtonsEnabled.newValue !== false,
            );
    });
    observeElement('a.game-card-link[href*="/games/"]', attachCard, {
        multiple: true,
        onRemove: (link) => {
            const host = link.closest(
                '[data-testid="game-tile"], .game-card-container',
            );
            for (const button of host?.querySelectorAll(
                '.rovalra-bookmark-control',
            ) || []) {
                controls.delete(button);
                button.remove();
            }
            if (!host?.querySelector('.rovalra-bookmark-card'))
                host?.classList.remove('rovalra-bookmark-card-host');
        },
    });
    observeElement(
        'a.game-card-link .game-card-thumb-container, a.game-card-link .featured-game-icon-container',
        (thumbnail) => attachCard(thumbnail.closest('a.game-card-link')),
        { multiple: true },
    );
    observeElement(
        '#game-detail-meta-data, #game-detail-page .game-title-container, #game-detail-page .favorite-follow-vote-share',
        attachDetail,
        {
            multiple: true,
            onRemove: () => {
                detailCleanup?.();
                detailCleanup = null;
                picker?.close();
                requestAnimationFrame(attachDetail);
            },
        },
    );
    observeElement('#game-context-menu', attachDetail, {
        onRemove: () => requestAnimationFrame(attachDetail),
    });
}
