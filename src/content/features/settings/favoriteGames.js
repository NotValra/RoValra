import { callRobloxApi } from '../../core/api.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { settings } from '../../core/settings/getSettings.js';
import { createOverlay } from '../../core/ui/overlay.js';
import { createButton } from '../../core/ui/buttons.js';
import {
    createThumbnailElement,
    fetchThumbnails,
} from '../../core/thumbnail/thumbnails.js';
import { ts } from '../../core/locale/i18n.js';

const OPEN_EVENT = 'rovalra:openFavoriteGamesManager';
const PAGE_SIZE = 100;
const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1000;

let initialized = false;
let managerOpen = false;
let managerOpening = false;
let operationRunning = false;
const selectedIds = new Set();
const failedIds = new Set();

const t = (key, options) => ts(`favoriteGamesManager.${key}`, options);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchFavoriteGames(userId) {
    const games = [];
    const seenIds = new Set();
    const seenCursors = new Set();
    let cursor = null;

    while (true) {
        const params = new URLSearchParams({
            limit: String(PAGE_SIZE),
            sortOrder: 'Desc',
        });
        if (cursor) params.set('cursor', cursor);

        let response;
        for (let retry = 0; retry <= MAX_RETRIES; retry++) {
            response = await callRobloxApi({
                subdomain: 'games',
                endpoint: `/v2/users/${userId}/favorite/games?${params.toString()}`,
                method: 'GET',
                noCache: true,
            });
            if (response.status !== 429 || retry === MAX_RETRIES) break;
            await wait(retryDelay(response, retry));
        }

        if (!response.ok) {
            throw new Error(`favorites-request-${response.status}`);
        }

        const data = await response.json();
        if (!Array.isArray(data?.data)) {
            throw new Error('favorites-response-invalid');
        }

        for (const game of data.data) {
            const universeId = Number(game?.universeId ?? game?.id);
            if (!Number.isSafeInteger(universeId) || universeId <= 0) continue;
            if (seenIds.has(universeId)) continue;
            seenIds.add(universeId);
            games.push({
                universeId,
                placeId: Number(
                    game.rootPlace?.id ?? game.rootPlaceId ?? game.placeId,
                ) || null,
                name:
                    typeof game.name === 'string' && game.name.trim()
                        ? game.name.trim()
                        : t('gameFallback', { id: universeId }),
            });
        }

        const nextCursor = data.nextPageCursor;
        if (!nextCursor) break;

        cursor = String(nextCursor);
        if (seenCursors.has(cursor)) {
            throw new Error('favorites-cursor-repeated');
        }
        seenCursors.add(cursor);
    }

    return games;
}

export const selectedFavoriteGameIds = selectedIds;
export const failedFavoriteGameIds = failedIds;

export function isFavoriteGamesOperationRunning() {
    return operationRunning;
}

function retryDelay(response, retryNumber) {
    const retryAfter = Number(response?.headers?.get('Retry-After'));
    if (Number.isFinite(retryAfter) && retryAfter > 0) {
        return Math.min(retryAfter * 1000, 30000);
    }
    return Math.min(RETRY_BASE_MS * 2 ** retryNumber, 8000);
}

async function unfavoriteGame(universeId, onRateLimit) {
    for (let retry = 0; retry <= MAX_RETRIES; retry++) {
        const response = await callRobloxApi({
            subdomain: 'games',
            endpoint: `/v1/games/${universeId}/favorites`,
            method: 'POST',
            body: 'isFavorited=false',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            noCache: true,
        });

        if (response.ok) return { success: true };
        if (response.status === 401 || response.status === 403) {
            return { success: false, authExpired: true };
        }

        if (response.status !== 429 || retry === MAX_RETRIES) {
            return { success: false };
        }

        const delay = retryDelay(response, retry);
        onRateLimit(Math.ceil(delay / 1000));
        await wait(delay);
    }

    return { success: false };
}

export function getUnfavoriteResultText({
    successes,
    failures,
    notAttempted,
    authExpired,
}) {
    let text = successes
        ? t('result', { count: successes, success: successes })
        : t('resultNone');
    if (failures) {
        text += ` ${t('resultFailed', { count: failures, failed: failures })}`;
    }
    if (notAttempted) {
        text += ` ${t('notAttempted', { count: notAttempted })}`;
    }
    if (authExpired) text += ` ${t('authError')}`;
    else if (failures) text += ` ${t('networkError')}`;
    return text;
}

export function confirmAndUnfavoriteGames(
    chosenGames,
    {
        onOperationState = () => {},
        onProgress = () => {},
        onSuccess = () => {},
        onFailure = () => {},
        onComplete = () => {},
    } = {},
) {
    if (operationRunning || !chosenGames.length) return;
    const notify = (handler, ...args) => {
        try {
            handler(...args);
        } catch (error) {
            console.error(
                'RoValra Favorite Games Manager: UI update failed',
                error,
            );
        }
    };

    const confirmBody = document.createElement('div');
    confirmBody.className = 'rovalra-favorite-games-confirm';
    const confirmText = document.createElement('p');
    confirmText.textContent = t('confirm', { count: chosenGames.length });
    const note = document.createElement('p');
    note.textContent = t('confirmNote');
    const confirmProgress = document.createElement('div');
    confirmProgress.className = 'rovalra-favorite-games-progress';
    confirmProgress.setAttribute('role', 'status');
    confirmBody.append(confirmText, note, confirmProgress);

    const cancelButton = createButton(t('cancel'), 'secondary');
    const confirmButton = createButton(t('unfavorite'), 'alert');
    let confirmationOverlay;
    confirmationOverlay = createOverlay({
        title: t('confirmTitle'),
        bodyContent: confirmBody,
        actions: [cancelButton, confirmButton],
        showLogo: true,
        maxWidth: '460px',
        preventBackdropClose: true,
        showCloseButton: false,
    });

    cancelButton.addEventListener('click', () => {
        if (!operationRunning) confirmationOverlay.close();
    });

    confirmButton.addEventListener('click', () => {
        if (operationRunning) return;
        operationRunning = true;
        confirmationOverlay.overlay.dataset.operationActive = 'true';
        confirmButton.disabled = true;
        cancelButton.disabled = true;
        notify(onOperationState, true);
        notify(onProgress, '');

        void (async () => {
            let successes = 0;
            let failures = 0;
            let authExpired = false;

            for (let index = 0; index < chosenGames.length; index++) {
                const game = chosenGames[index];
                const updateProgress = (text) => {
                    confirmProgress.textContent = text;
                    notify(onProgress, text);
                };
                updateProgress(
                    t('progress', {
                        current: index + 1,
                        total: chosenGames.length,
                    }),
                );

                try {
                    const outcome = await unfavoriteGame(
                        game.universeId,
                        (seconds) =>
                            updateProgress(t('retrying', { seconds })),
                    );
                    if (outcome.success) {
                        successes++;
                        selectedIds.delete(game.universeId);
                        failedIds.delete(game.universeId);
                        notify(onSuccess, game);
                    } else {
                        failures++;
                        failedIds.add(game.universeId);
                        notify(onFailure, game);
                        if (outcome.authExpired) {
                            authExpired = true;
                            break;
                        }
                    }
                } catch (error) {
                    console.warn(
                        `RoValra Favorite Games Manager: Failed to unfavorite ${game.universeId}`,
                        error,
                    );
                    failures++;
                    failedIds.add(game.universeId);
                    notify(onFailure, game);
                }
            }

            const stats = {
                successes,
                failures,
                authExpired,
                notAttempted: chosenGames.length - successes - failures,
            };
            confirmationOverlay.close();
            operationRunning = false;
            notify(onOperationState, false);
            notify(onProgress, '');
            notify(onComplete, stats);
        })();
    });
}

function createGameRow(game, onSelectionChange) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'rovalra-favorite-game-row';
    row.dataset.universeId = String(game.universeId);
    row.setAttribute('aria-pressed', String(selectedIds.has(game.universeId)));

    const thumbnail = document.createElement('span');
    thumbnail.className = 'rovalra-favorite-game-thumbnail';
    const name = document.createElement('span');
    name.className = 'rovalra-favorite-game-name';
    name.textContent = game.name;
    name.title = game.name;
    const indicator = document.createElement('span');
    indicator.className = 'rovalra-favorite-game-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.textContent = selectedIds.has(game.universeId) ? '✓' : '';
    const failure = document.createElement('span');
    failure.className = 'rovalra-favorite-game-failure';
    failure.textContent = failedIds.has(game.universeId) ? t('failed') : '';
    failure.hidden = !failedIds.has(game.universeId);
    row.append(thumbnail, name, failure, indicator);

    row.addEventListener('click', () => {
        if (operationRunning) return;
        if (selectedIds.has(game.universeId)) {
            selectedIds.delete(game.universeId);
        } else {
            selectedIds.add(game.universeId);
        }
        row.setAttribute(
            'aria-pressed',
            String(selectedIds.has(game.universeId)),
        );
        indicator.textContent = selectedIds.has(game.universeId) ? '✓' : '';
        onSelectionChange();
    });

    return row;
}

async function loadThumbnails(games, rows) {
    let thumbnails = new Map();
    try {
        thumbnails = await fetchThumbnails(
            games.map(({ universeId }) => ({ id: universeId })),
            'GameIcon',
            '150x150',
        );
    } catch (error) {
        console.warn(
            'RoValra Favorite Games Manager: Thumbnail loading failed',
            error,
        );
    }

    for (const game of games) {
        const row = rows.get(game.universeId);
        if (!row) continue;
        const thumbnailData = thumbnails.get(game.universeId) || null;
        const image = createThumbnailElement(thumbnailData, game.name, '', {
            width: '100%',
            height: '100%',
            borderRadius: '8px',
        });
        row.querySelector('.rovalra-favorite-game-thumbnail')?.replaceChildren(
            image,
        );
    }
}

function openManager() {
    if (managerOpen || operationRunning) return;
    managerOpen = true;

    const body = document.createElement('div');
    body.className = 'rovalra-favorite-games-body';
    const message = document.createElement('div');
    message.className = 'rovalra-favorite-games-message';
    message.setAttribute('role', 'status');
    message.textContent = t('loading');
    body.appendChild(message);

    const closeButton = createButton(t('close'), 'secondary');
    const unfavoriteButton = createButton(
        t('unfavoriteSelected', { count: 0 }),
        'alert',
    );
    unfavoriteButton.disabled = true;
    let overlay;
    overlay = createOverlay({
        title: t('title'),
        bodyContent: body,
        actions: [closeButton, unfavoriteButton],
        showLogo: true,
        maxWidth: '680px',
        maxHeight: 'calc(100vh - 60px)',
        preventBackdropClose: true,
        showCloseButton: false,
        onClose: () => {
            managerOpen = false;
            if (!operationRunning) selectedIds.clear();
        },
    });

    closeButton.addEventListener('click', () => {
        if (!operationRunning) overlay.close();
    });

    (async () => {
        try {
            if (!(await settings.favoriteGamesManagerEnabled)) {
                throw new Error('manager-disabled');
            }

            const userId = await getAuthenticatedUserId(true);
            if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) {
                throw new Error('signed-in-user-missing');
            }
            const games = await fetchFavoriteGames(Number(userId));
            if (!overlay.overlay.isConnected) return;
            body.replaceChildren();

            if (!games.length) {
                message.textContent = t('empty');
                body.appendChild(message);
                return;
            }

            const toolbar = document.createElement('div');
            toolbar.className = 'rovalra-favorite-games-toolbar';
            const search = document.createElement('input');
            search.type = 'search';
            search.className = 'rovalra-favorite-games-search';
            search.placeholder = t('search');
            search.setAttribute('aria-label', t('search'));
            const selectAllButton = createButton(t('selectAll'), 'secondary');
            toolbar.append(search, selectAllButton);

            const count = document.createElement('div');
            count.className = 'rovalra-favorite-games-count';
            count.setAttribute('aria-live', 'polite');
            const progress = document.createElement('div');
            progress.className = 'rovalra-favorite-games-progress';
            progress.setAttribute('role', 'status');
            const result = document.createElement('div');
            result.className = 'rovalra-favorite-games-result';
            result.setAttribute('role', 'status');
            const list = document.createElement('div');
            list.className = 'rovalra-favorite-games-list';
            list.setAttribute('role', 'group');
            list.setAttribute('aria-label', t('title'));

            const rows = new Map();
            const update = () => {
                const matching = games.filter((game) => {
                    const text = search.value.trim().toLowerCase();
                    return !text || game.name.toLowerCase().includes(text);
                });
                for (const game of games) {
                    const row = rows.get(game.universeId);
                    if (row) row.hidden = !matching.includes(game);
                }
                const selected = selectedIds.size;
                count.textContent = selected
                    ? `${t('selected', { count: selected })} · ${t('total', { count: games.length })}`
                    : t('total', { count: games.length });
                const matchingSelected =
                    matching.length > 0 &&
                    matching.every((game) => selectedIds.has(game.universeId));
                selectAllButton.textContent = matchingSelected
                    ? t('deselectAll')
                    : t('selectAll');
                selectAllButton.disabled =
                    operationRunning || matching.length === 0;
                unfavoriteButton.disabled = operationRunning || selected === 0;
                unfavoriteButton.textContent = t('unfavoriteSelected', {
                    count: selected,
                });
                search.disabled = operationRunning;
                for (const row of rows.values())
                    row.disabled = operationRunning;
            };

            for (const game of games) {
                const row = createGameRow(game, update);
                rows.set(game.universeId, row);
                list.appendChild(row);
            }
            search.addEventListener('input', update);
            selectAllButton.addEventListener('click', () => {
                const matching = games.filter((game) => {
                    const text = search.value.trim().toLowerCase();
                    return !text || game.name.toLowerCase().includes(text);
                });
                const allSelected = matching.every((game) =>
                    selectedIds.has(game.universeId),
                );
                for (const game of matching) {
                    if (allSelected) selectedIds.delete(game.universeId);
                    else selectedIds.add(game.universeId);
                    const row = rows.get(game.universeId);
                    row.setAttribute(
                        'aria-pressed',
                        String(selectedIds.has(game.universeId)),
                    );
                    row.querySelector(
                        '.rovalra-favorite-game-indicator',
                    ).textContent = selectedIds.has(game.universeId) ? '✓' : '';
                }
                update();
            });

            unfavoriteButton.addEventListener('click', () => {
                if (operationRunning || selectedIds.size === 0) return;
                const chosenGames = games.filter((game) =>
                    selectedIds.has(game.universeId),
                );
                if (!chosenGames.length) return;
                result.textContent = '';
                confirmAndUnfavoriteGames(chosenGames, {
                    onOperationState: (running) => {
                        closeButton.disabled = running;
                        update();
                    },
                    onProgress: (text) => {
                        progress.textContent = text;
                    },
                    onSuccess: (game) => {
                        const row = rows.get(game.universeId);
                        rows.delete(game.universeId);
                        row?.remove();
                        const gameIndex = games.findIndex(
                            (item) => item.universeId === game.universeId,
                        );
                        if (gameIndex >= 0) games.splice(gameIndex, 1);
                        update();
                    },
                    onFailure: (game) => {
                        const failedRow = rows.get(game.universeId);
                        const failure = failedRow?.querySelector(
                            '.rovalra-favorite-game-failure',
                        );
                        if (failure) {
                            failure.textContent = t('failed');
                            failure.hidden = false;
                        }
                    },
                    onComplete: (stats) => {
                        result.textContent = getUnfavoriteResultText(stats);
                        update();
                    },
                });
            });

            body.append(toolbar, count, progress, result, list);
            update();
            loadThumbnails(games, rows);
        } catch (error) {
            console.error(
                'RoValra Favorite Games Manager: Failed to load favorites',
                error,
            );
            message.textContent =
                error.message === 'signed-in-user-missing'
                    ? t('signInError')
                    : [
                            'favorites-request-401',
                            'favorites-request-403',
                        ].includes(error.message)
                      ? t('authError')
                      : t('loadError');
            body.replaceChildren(message);
        }
    })();
}

async function handleOpen() {
    if (managerOpen || managerOpening || operationRunning) return;
    managerOpening = true;
    try {
        if (!(await settings.favoriteGamesManagerEnabled)) return;
        selectedIds.clear();
        failedIds.clear();
        openManager();
    } finally {
        managerOpening = false;
    }
}

export function init() {
    if (initialized) return;
    initialized = true;
    document.addEventListener(OPEN_EVENT, handleOpen);
}
