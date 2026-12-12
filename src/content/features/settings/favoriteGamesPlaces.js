import { getPlacesDetails } from '../../core/apis/games.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { observeElement } from '../../core/observer.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { settings } from '../../core/settings/getSettings.js';
import { createButton } from '../../core/ui/buttons.js';
import { ts } from '../../core/locale/i18n.js';
import {
    confirmAndUnfavoriteGames,
    failedFavoriteGameIds,
    fetchFavoriteGames,
    getUnfavoriteResultText,
    isFavoriteGamesOperationRunning,
    selectedFavoriteGameIds,
} from './favoriteGames.js';

const t = (key, options) => ts(`favoriteGamesManager.${key}`, options);
const CARD_SELECTOR = '#assetsItems > li.place-item';
const HEADER_SELECTOR =
    '#favorites-container .current-items .container-header .assets-explorer-title';

let initialized = false;
let currentPageKey = null;
let selectionMode = false;
let favoritePageUserId = null;
let nativeToolbar = null;
let toolbarHeader = null;
let entryButton = null;
let actionBar = null;
let selectAllButton = null;
let selectedCount = null;
let unfavoriteButton = null;
let exitButton = null;
let statusText = null;
let syncPending = false;
let lookupSequence = 0;

const favoritesByPlaceId = new Map();
const favoritesByUniverseId = new Map();
const removedUniverseIds = new Set();
const placeLookups = new Map();
const nativeCardEntries = new WeakMap();

function getFavoritesPageContext() {
    const match = window.location.pathname.match(
        /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/users\/(\d+)\/favorites\/?$/i,
    );
    const category = window.location.hash
        .replace(/^#!?\/?/, '')
        .split('/')[0]
        .toLowerCase();

    if (!match || category !== 'places') return null;
    return { userId: Number(match[1]), key: `${match[1]}:places` };
}

function getPageCards() {
    return [...document.querySelectorAll(CARD_SELECTOR)];
}

function cardPlaceId(card) {
    const link = card.querySelector('a.item-card-link[href*="/games/"]');
    const value = Number(link && getPlaceIdFromUrl(link.href));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function gameNameFromCard(card) {
    const name = card.querySelector('.item-card-name');
    return name?.getAttribute('title') || name?.textContent?.trim() || '';
}

function updateCardSelection(card, game) {
    const entry = nativeCardEntries.get(card);
    if (!entry || entry.universeId !== game.universeId) return;
    const selected = selectedFavoriteGameIds.has(game.universeId);
    card.classList.toggle('rovalra-favorite-place-selected', selected);
    entry.button.setAttribute('aria-pressed', String(selected));
    entry.button.setAttribute(
        'aria-label',
        t(selected ? 'deselectGame' : 'selectGame', { name: game.name }),
    );
    entry.button.title = t(selected ? 'deselectGame' : 'selectGame', {
        name: game.name,
    });
    entry.button.textContent = selected ? '✓' : '';
    entry.button.disabled = isFavoriteGamesOperationRunning();
    if (failedFavoriteGameIds.has(game.universeId)) {
        entry.button.dataset.failed = 'true';
    } else {
        delete entry.button.dataset.failed;
    }
}

function updateToolbar() {
    if (!nativeToolbar?.isConnected) return;
    entryButton.hidden = selectionMode;
    actionBar.hidden = !selectionMode;
    const selected = selectedFavoriteGameIds.size;
    selectedCount.textContent = t('selected', { count: selected });

    const pageGames = getPageCards()
        .map((card) => favoritesByPlaceId.get(cardPlaceId(card)))
        .filter(Boolean);
    const pageSelected = pageGames.filter((game) =>
        selectedFavoriteGameIds.has(game.universeId),
    ).length;
    selectAllButton.textContent =
        pageGames.length > 0 && pageSelected === pageGames.length
            ? t('deselectAll')
            : t('selectAll');
    selectAllButton.disabled =
        isFavoriteGamesOperationRunning() || pageGames.length === 0;
    unfavoriteButton.disabled =
        isFavoriteGamesOperationRunning() || selected === 0;
    unfavoriteButton.textContent = t('unfavoriteSelected', {
        count: selected,
    });
    exitButton.disabled = isFavoriteGamesOperationRunning();

    for (const card of getPageCards()) {
        const game = favoritesByPlaceId.get(cardPlaceId(card));
        if (game) updateCardSelection(card, game);
    }
}

function clearPageCards() {
    for (const card of getPageCards()) {
        const entry = nativeCardEntries.get(card);
        entry?.button.remove();
        entry?.link.removeEventListener('click', entry.onLinkClick);
        card.classList.remove('rovalra-favorite-place-selected');
        card.classList.remove('rovalra-favorite-place-card');
        nativeCardEntries.delete(card);
    }
}

function cleanupPageContext() {
    lookupSequence++;
    selectionMode = false;
    selectedFavoriteGameIds.clear();
    failedFavoriteGameIds.clear();
    favoritePageUserId = null;
    favoritesByPlaceId.clear();
    favoritesByUniverseId.clear();
    removedUniverseIds.clear();
    placeLookups.clear();
    clearPageCards();
    nativeToolbar?.remove();
    nativeToolbar = null;
    toolbarHeader?.classList.remove('rovalra-favorite-place-header');
    toolbarHeader = null;
    entryButton = null;
    actionBar = null;
    selectAllButton = null;
    selectedCount = null;
    unfavoriteButton = null;
    exitButton = null;
    statusText = null;
}

function exitSelectionMode(clearSelection = true) {
    selectionMode = false;
    if (clearSelection) {
        selectedFavoriteGameIds.clear();
        failedFavoriteGameIds.clear();
    }
    clearPageCards();
    if (statusText) statusText.textContent = '';
    updateToolbar();
}

function createToolbar(header) {
    const toolbar = document.createElement('div');
    toolbar.id = 'rovalra-favorite-place-toolbar';
    toolbar.className = 'rovalra-favorite-place-toolbar';

    const open = createButton(t('bulkUnfavoriteEntry'), 'secondary');
    open.addEventListener('click', () => {
        void enterSelectionMode();
    });

    const actions = document.createElement('div');
    actions.className = 'rovalra-favorite-place-actions';

    const select = createButton(t('selectAll'), 'secondary');
    select.addEventListener('click', () => {
        if (isFavoriteGamesOperationRunning()) return;
        const games = getPageCards()
            .map((card) => favoritesByPlaceId.get(cardPlaceId(card)))
            .filter(Boolean);
        const allSelected =
            games.length > 0 &&
            games.every((game) =>
                selectedFavoriteGameIds.has(game.universeId),
            );
        for (const game of games) {
            if (allSelected) {
                selectedFavoriteGameIds.delete(game.universeId);
                failedFavoriteGameIds.delete(game.universeId);
            } else {
                selectedFavoriteGameIds.add(game.universeId);
            }
        }
        statusText.textContent = '';
        updateToolbar();
    });

    const count = document.createElement('span');
    count.className = 'rovalra-favorite-place-selected-count';
    count.setAttribute('aria-live', 'polite');

    const unfavorite = createButton(
        t('unfavoriteSelected', { count: 0 }),
        'alert',
    );
    unfavorite.addEventListener('click', () => {
        if (isFavoriteGamesOperationRunning()) return;
        const chosenGames = [...selectedFavoriteGameIds]
            .map((id) => favoritesByUniverseId.get(id))
            .filter(Boolean);
        if (!chosenGames.length) return;
        statusText.textContent = '';
        confirmAndUnfavoriteGames(chosenGames, {
            onOperationState: updateToolbar,
            onProgress: (text) => {
                statusText.textContent = text;
            },
            onSuccess: (game) => {
                removedUniverseIds.add(game.universeId);
                if (game.placeId) favoritesByPlaceId.delete(game.placeId);
                favoritesByUniverseId.delete(game.universeId);
                for (const card of getPageCards()) {
                    if (
                        Number(card.dataset.rovalraUniverseId) ===
                        game.universeId
                    ) {
                        card.remove();
                    }
                }
            },
            onFailure: (game) => {
                for (const card of getPageCards()) {
                    if (
                        Number(card.dataset.rovalraUniverseId) ===
                        game.universeId
                    ) {
                        const entry = nativeCardEntries.get(card);
                        if (entry) updateCardSelection(card, game);
                    }
                }
            },
            onComplete: (stats) => {
                statusText.textContent = getUnfavoriteResultText(stats);
                updateToolbar();
            },
        });
    });

    const exit = createButton(t('exitSelection'), 'secondary');
    exit.addEventListener('click', () => {
        if (!isFavoriteGamesOperationRunning()) exitSelectionMode();
    });

    const status = document.createElement('span');
    status.className = 'rovalra-favorite-place-status';
    status.setAttribute('role', 'status');
    actions.append(select, count, unfavorite, exit, status);
    toolbar.append(open, actions);
    header.classList.add('rovalra-favorite-place-header');
    header.appendChild(toolbar);

    nativeToolbar = toolbar;
    toolbarHeader = header;
    entryButton = open;
    actionBar = actions;
    selectAllButton = select;
    selectedCount = count;
    unfavoriteButton = unfavorite;
    exitButton = exit;
    statusText = status;
    updateToolbar();
}

async function resolvePlaceCard(card) {
    if (!selectionMode || !card.isConnected) return;
    const placeId = cardPlaceId(card);
    if (!placeId) return;

    let game = favoritesByPlaceId.get(placeId);
    if (!game) {
        let lookup = placeLookups.get(placeId);
        if (!lookup) {
            lookup = getPlacesDetails([placeId])
                .then((details) => {
                    const detail = details.find(
                        (item) => Number(item?.placeId) === placeId,
                    );
                    const universeId = Number(detail?.universeId);
                    if (!Number.isSafeInteger(universeId) || universeId <= 0) {
                        return null;
                    }
                    const favorite = favoritesByUniverseId.get(universeId) || {
                        universeId,
                        placeId,
                        name: gameNameFromCard(card),
                    };
                    favorite.placeId = placeId;
                    if (!favorite.name) favorite.name = gameNameFromCard(card);
                    favoritesByUniverseId.set(universeId, favorite);
                    favoritesByPlaceId.set(placeId, favorite);
                    return favorite;
                })
                .catch((error) => {
                    console.warn(
                        'RoValra Favorite Games Manager: Could not resolve a Places card',
                        error,
                    );
                    return null;
                });
            placeLookups.set(placeId, lookup);
        }
        game = await lookup;
    }

    if (
        !game ||
        !selectionMode ||
        !card.isConnected ||
        cardPlaceId(card) !== placeId
    ) return;
    if (removedUniverseIds.has(game.universeId)) {
        card.remove();
        return;
    }

    card.dataset.rovalraUniverseId = String(game.universeId);
    card.classList.add('rovalra-favorite-place-card');
    let entry = nativeCardEntries.get(card);
    if (!entry) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rovalra-favorite-place-selection';
        button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!selectionMode || isFavoriteGamesOperationRunning()) return;
            const currentGame = favoritesByUniverseId.get(
                Number(card.dataset.rovalraUniverseId),
            );
            if (currentGame) toggleGame(currentGame);
        });
        const host = card.querySelector('.item-card-container') || card;
        host.appendChild(button);
        entry = { button, link: null, onLinkClick: null, universeId: game.universeId };
        nativeCardEntries.set(card, entry);
    }
    const link = card.querySelector('a.item-card-link[href*="/games/"]');
    if (entry.link !== link) {
        entry.link?.removeEventListener('click', entry.onLinkClick);
        entry.link = link;
        entry.onLinkClick = (event) => {
            if (!selectionMode || isFavoriteGamesOperationRunning()) return;
            const target =
                event.target instanceof Element
                    ? event.target
                    : event.target?.parentElement;
            if (target?.closest('.creator-name')) return;
            event.preventDefault();
            event.stopPropagation();
            const currentGame = favoritesByUniverseId.get(
                Number(card.dataset.rovalraUniverseId),
            );
            if (currentGame) toggleGame(currentGame);
        };
        entry.link?.addEventListener('click', entry.onLinkClick);
    }
    entry.universeId = game.universeId;
    updateCardSelection(card, game);
    updateToolbar();
}

function toggleGame(game) {
    if (selectedFavoriteGameIds.has(game.universeId)) {
        selectedFavoriteGameIds.delete(game.universeId);
        failedFavoriteGameIds.delete(game.universeId);
    } else {
        selectedFavoriteGameIds.add(game.universeId);
    }
    statusText.textContent = '';
    for (const card of getPageCards()) {
        if (Number(card.dataset.rovalraUniverseId) === game.universeId) {
            updateCardSelection(card, game);
        }
    }
    updateToolbar();
}

function handleCardAdded(card) {
    if (selectionMode) void resolvePlaceCard(card);
}

function handleCardRemoved(card) {
    const entry = nativeCardEntries.get(card);
    entry?.link?.removeEventListener('click', entry.onLinkClick);
    entry?.button.remove();
    card.classList.remove(
        'rovalra-favorite-place-card',
        'rovalra-favorite-place-selected',
    );
    delete card.dataset.rovalraUniverseId;
    nativeCardEntries.delete(card);
}

async function enterSelectionMode() {
    if (selectionMode || isFavoriteGamesOperationRunning()) return;
    if (!(await settings.favoriteGamesManagerEnabled)) return;
    if (!nativeToolbar || !nativeToolbar.isConnected) return;

    const sequence = ++lookupSequence;
    const toolbarAtStart = nativeToolbar;
    const buttonAtStart = entryButton;
    const statusAtStart = statusText;
    const keyAtStart = currentPageKey;
    buttonAtStart.disabled = true;
    statusAtStart.textContent = t('loadingPlaces');
    try {
        const userId = await getAuthenticatedUserId(true);
        if (Number(userId) !== favoritePageUserId) {
            throw new Error('favorites-user-mismatch');
        }
        const games = await fetchFavoriteGames(Number(userId));
        if (
            sequence !== lookupSequence ||
            currentPageKey !== keyAtStart ||
            nativeToolbar !== toolbarAtStart ||
            !toolbarAtStart.isConnected
        ) {
            return;
        }

        favoritesByPlaceId.clear();
        favoritesByUniverseId.clear();
        for (const game of games) {
            favoritesByUniverseId.set(game.universeId, game);
            if (game.placeId) favoritesByPlaceId.set(game.placeId, game);
        }

        selectionMode = true;
        buttonAtStart.disabled = false;
        statusAtStart.textContent = '';
        await Promise.all(getPageCards().map(resolvePlaceCard));
        updateToolbar();
    } catch (error) {
        if (sequence !== lookupSequence || currentPageKey !== keyAtStart) return;
        console.warn(
            'RoValra Favorite Games Manager: Could not load Places favorites',
            error,
        );
        buttonAtStart.disabled = false;
        statusAtStart.textContent = t(
            error.message === 'favorites-request-401' ||
                error.message === 'favorites-request-403' ||
                error.message === 'favorites-user-mismatch'
                ? 'authError'
                : 'pageLoadError',
        );
    }
}

async function syncFavoritesPage() {
    const context = getFavoritesPageContext();
    if (!context) {
        if (currentPageKey) cleanupPageContext();
        currentPageKey = null;
        return;
    }

    if (currentPageKey !== context.key) {
        cleanupPageContext();
        currentPageKey = context.key;
        favoritePageUserId = context.userId;
    }

    const pageKeyAtStart = context.key;
    if (!(await settings.favoriteGamesManagerEnabled)) {
        if (
            currentPageKey !== pageKeyAtStart ||
            getFavoritesPageContext()?.key !== pageKeyAtStart
        ) return;
        if (selectionMode) exitSelectionMode();
        nativeToolbar?.remove();
        nativeToolbar = null;
        toolbarHeader?.classList.remove('rovalra-favorite-place-header');
        toolbarHeader = null;
        return;
    }

    const userId = await getAuthenticatedUserId(true);
    if (
        currentPageKey !== pageKeyAtStart ||
        getFavoritesPageContext()?.key !== pageKeyAtStart
    ) return;
    if (Number(userId) !== context.userId) {
        nativeToolbar?.remove();
        nativeToolbar = null;
        toolbarHeader?.classList.remove('rovalra-favorite-place-header');
        toolbarHeader = null;
        if (selectionMode) exitSelectionMode();
        return;
    }

    const header = document.querySelector(HEADER_SELECTOR);
    if (!header) return;
    if (!nativeToolbar?.isConnected || toolbarHeader !== header) {
        nativeToolbar?.remove();
        if (toolbarHeader && toolbarHeader !== header) {
            toolbarHeader.classList.remove('rovalra-favorite-place-header');
        }
        createToolbar(header);
    }
    if (selectionMode) {
        await Promise.all(getPageCards().map(resolvePlaceCard));
    }
}

function scheduleSync() {
    if (syncPending) return;
    syncPending = true;
    requestAnimationFrame(() => {
        syncPending = false;
        void syncFavoritesPage();
    });
}

export function init() {
    if (initialized) return;
    initialized = true;

    observeElement(HEADER_SELECTOR, scheduleSync, { multiple: true });
    observeElement(CARD_SELECTOR, handleCardAdded, {
        multiple: true,
        onRemove: handleCardRemoved,
    });
    window.addEventListener('hashchange', scheduleSync);
    window.addEventListener('popstate', scheduleSync);
    window.addEventListener('rovalra:urlChanged', scheduleSync);
    document.addEventListener('roblox-dom-changed', scheduleSync);
    scheduleSync();
}
