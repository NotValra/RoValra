import { callRobloxApiJson } from '../../core/api.js';
import { t } from '../../core/locale/i18n.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { Icon } from '../../core/ui/buildericon.js';
import { createButton } from '../../core/ui/buttons.js';
import { createGameCard } from '../../core/ui/games/gameCard.js';
import { createPill } from '../../core/ui/general/pill.js';
import { createOverlay } from '../../core/ui/overlay.js';
import { getAuthenticatedUserId } from '../../core/user.js';

const HEADER_SELECTOR = '.games-list-header';
const PILL_CLASS = 'rovalra-lucky-roll-pill';
const HEADER_CLASS = 'rovalra-lucky-roll-header';
const DICE_ICON = 'two-stacked-dice';
const PAGE_TILE_SELECTOR = '[data-testid="sdui-game-tile"]';
const FILLER_TILE_COUNT = 18;
const LOOP_TILE_COUNT = 6;
const LOOP_DURATION_MS = 450;
const MIN_SPIN_MS = 900;
const LAND_DURATION_MS = 2200;

let initialized = false;

function isChartsRootPage() {
    const path = window.location.pathname
        .toLowerCase()
        .replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//, '/')
        .replace(/\/+$/, '');
    return path === '/charts';
}

function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getRecommendation(data) {
    const recommendation = data?.recommendations?.[0];
    const universeId = Number(recommendation?.universeId);
    const rootPlaceId = Number(recommendation?.rootPlaceId);
    if (
        !Number.isSafeInteger(universeId) ||
        universeId <= 0 ||
        !Number.isSafeInteger(rootPlaceId) ||
        rootPlaceId <= 0
    ) {
        return null;
    }
    return { universeId, rootPlaceId };
}

function createDiv(className, ...children) {
    const div = document.createElement('div');
    div.className = className;
    div.append(...children);
    return div;
}

function createMysteryTile() {
    return createDiv(
        'rovalra-lucky-roll-tile rovalra-lucky-roll-mystery',
        createDiv(
            'rovalra-lucky-roll-mystery-thumb',
            Icon({ icon: DICE_ICON, size: '48px' }),
        ),
        createDiv('rovalra-lucky-roll-mystery-line'),
        createDiv(
            'rovalra-lucky-roll-mystery-line rovalra-lucky-roll-mystery-line-half',
        ),
    );
}

function getSafeThumbnailUrl(src) {
    try {
        const url = new URL(src);
        const isRbxcdn =
            url.hostname === 'rbxcdn.com' ||
            url.hostname.endsWith('.rbxcdn.com');
        return url.protocol === 'https:' && isRbxcdn ? url.href : null;
    } catch {
        return null;
    }
}

function getPageGames() {
    const games = new Map();
    for (const tile of document.querySelectorAll(PAGE_TILE_SELECTOR)) {
        const name = tile
            .querySelector('a[aria-label]')
            ?.getAttribute('aria-label');
        const imageUrl = getSafeThumbnailUrl(
            tile
                .querySelector('[data-testid="sdui-tile-image-container"] img')
                ?.getAttribute('src'),
        );
        if (!name || !imageUrl || games.has(imageUrl)) continue;
        games.set(imageUrl, { name, imageUrl });
    }
    return [...games.values()];
}

function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

function createGameTile({ name, imageUrl }) {
    const image = document.createElement('img');
    image.src = imageUrl;
    image.alt = '';
    const nameEl = createDiv('rovalra-lucky-roll-filler-name');
    nameEl.textContent = name;
    return createDiv(
        'rovalra-lucky-roll-tile rovalra-lucky-roll-filler',
        createDiv('rovalra-lucky-roll-filler-thumb', image),
        nameEl,
    );
}

function createFillerTiles(count) {
    const games = shuffle(getPageGames());
    if (games.length === 0) {
        return Array.from({ length: count }, createMysteryTile);
    }

    return Array.from({ length: count }, (_, index) => {
        const source =
            index < LOOP_TILE_COUNT * 2 ? index % LOOP_TILE_COUNT : index;
        return createGameTile(games[source % games.length]);
    });
}

function getCurrentOffset(reel) {
    const { transform } = getComputedStyle(reel);
    if (!transform || transform === 'none') return 0;
    return new DOMMatrixReadOnly(transform).m42;
}

async function openLuckyRollOverlay() {
    const [title, rollingText, resultText, rollAgainText] = await Promise.all([
        t('chartsLuckyRoll.title'),
        t('chartsLuckyRoll.rolling'),
        t('chartsLuckyRoll.result'),
        t('chartsLuckyRoll.rollAgain'),
    ]);

    const reel = createDiv('rovalra-lucky-roll-reel');
    const windowEl = createDiv('rovalra-lucky-roll-window', reel);
    const statusDice = document.createElement('span');
    statusDice.className = 'rovalra-lucky-roll-status-dice';
    statusDice.appendChild(Icon({ icon: DICE_ICON, size: '20px' }));
    const statusText = document.createElement('span');
    const status = createDiv(
        'rovalra-lucky-roll-status',
        statusDice,
        statusText,
    );
    status.setAttribute('aria-live', 'polite');
    const body = createDiv('rovalra-lucky-roll', windowEl, status);

    let rollToken = 0;
    let spinAnimation = null;
    let landAnimation = null;

    const stopAnimations = () => {
        spinAnimation?.cancel();
        landAnimation?.cancel();
        spinAnimation = null;
        landAnimation = null;
    };

    const rollAgainButton = createButton(rollAgainText, 'primary');

    createOverlay({
        title,
        bodyContent: body,
        actions: [rollAgainButton],
        maxWidth: '340px',
        showLogo: true,
        onClose: () => {
            rollToken++;
            stopAnimations();
        },
    });

    const setStatus = (text, state) => {
        statusText.textContent = text;
        status.dataset.state = state;
    };

    const roll = async () => {
        const token = ++rollToken;
        stopAnimations();
        rollAgainButton.disabled = true;
        windowEl.classList.remove(
            'rovalra-lucky-roll-landed',
            'rovalra-lucky-roll-message-shown',
        );
        reel.style.transform = '';
        setStatus(rollingText, 'rolling');

        const fillerTiles = createFillerTiles(FILLER_TILE_COUNT + 1);
        const trailingTile = fillerTiles.pop();
        reel.replaceChildren(...fillerTiles);

        const tileHeight = reel.firstElementChild.offsetHeight;
        const reducedMotion = prefersReducedMotion();

        if (!reducedMotion) {
            spinAnimation = reel.animate(
                [
                    { transform: 'translateY(0)' },
                    {
                        transform: `translateY(-${tileHeight * LOOP_TILE_COUNT}px)`,
                    },
                ],
                { duration: LOOP_DURATION_MS, iterations: Infinity },
            );
        }

        let recommendation = null;
        let errorKey = null;
        try {
            const [data] = await Promise.all([
                callRobloxApiJson({
                    subdomain: 'apis',
                    endpoint: '/group-up/v1/get-lucky-recommendation',
                    method: 'GET',
                }),
                new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS)),
            ]);
            recommendation = getRecommendation(data);
            if (!recommendation) errorKey = 'chartsLuckyRoll.noResult';
        } catch (error) {
            console.warn('RoValra: Lucky roll request failed', error);
            errorKey =
                error?.status === 429
                    ? 'chartsLuckyRoll.rateLimited'
                    : 'chartsLuckyRoll.failed';
        }

        if (token !== rollToken) return;

        if (errorKey) {
            stopAnimations();
            const messageText = document.createElement('p');
            messageText.textContent = await t(errorKey);
            if (token !== rollToken) return;
            reel.replaceChildren(
                createDiv(
                    'rovalra-lucky-roll-message',
                    Icon({ icon: DICE_ICON, size: '48px' }),
                    messageText,
                ),
            );
            windowEl.classList.add('rovalra-lucky-roll-message-shown');
            setStatus('', 'message');
            rollAgainButton.disabled = false;
            return;
        }

        const card = createGameCard({
            gameId: recommendation.universeId,
            placeId: recommendation.rootPlaceId,
        });
        const resultTile = document.createElement('div');
        resultTile.className =
            'rovalra-lucky-roll-tile rovalra-lucky-roll-result';
        resultTile.appendChild(card);
        reel.append(resultTile, trailingTile);

        const startOffset = spinAnimation ? getCurrentOffset(reel) : 0;
        stopAnimations();
        const targetOffset = -tileHeight * FILLER_TILE_COUNT;

        const onLanded = () => {
            if (token !== rollToken) return;
            reel.style.transform = `translateY(${targetOffset}px)`;
            windowEl.classList.add('rovalra-lucky-roll-landed');
            setStatus(resultText, 'done');
            rollAgainButton.disabled = false;
        };

        if (reducedMotion) {
            onLanded();
            return;
        }

        landAnimation = reel.animate(
            [
                { transform: `translateY(${startOffset}px)` },
                { transform: `translateY(${targetOffset}px)` },
            ],
            {
                duration: LAND_DURATION_MS,
                easing: 'cubic-bezier(0.12, 0.8, 0.25, 1.06)',
                fill: 'forwards',
            },
        );
        landAnimation.onfinish = onLanded;
    };

    rollAgainButton.addEventListener('click', roll);
    roll();
}

async function addLuckyRollPill(header) {
    if (!isChartsRootPage()) return;
    if (header.querySelector(`.${PILL_CLASS}`)) return;

    const [label, tooltip] = await Promise.all([
        t('chartsLuckyRoll.pill'),
        t('chartsLuckyRoll.tooltip'),
    ]);
    if (header.querySelector(`.${PILL_CLASS}`)) return;

    const content = document.createElement('span');
    content.className = 'rovalra-lucky-roll-pill-content';
    const labelEl = document.createElement('span');
    labelEl.textContent = label;
    content.append(Icon({ icon: DICE_ICON, size: '20px' }), labelEl);

    const pill = createPill(content, tooltip, { isButton: true });
    pill.classList.add(PILL_CLASS);
    pill.setAttribute('role', 'button');
    pill.setAttribute('tabindex', '0');
    pill.setAttribute('aria-label', tooltip);
    pill.addEventListener('click', openLuckyRollOverlay);
    pill.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openLuckyRollOverlay();
    });

    header.classList.add(HEADER_CLASS);
    header.appendChild(pill);
}

export async function init() {
    if (initialized) return;
    initialized = true;

    if (!(await settings.chartsLuckyRollEnabled)) return;
    if (!(await getAuthenticatedUserId())) return;

    observeElement(HEADER_SELECTOR, addLuckyRollPill, { multiple: true });
}
