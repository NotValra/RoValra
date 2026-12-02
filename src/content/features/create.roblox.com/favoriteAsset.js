import { callRobloxApi } from '../../core/api.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { observeElement } from '../../core/observer.js';
import { Icon } from '../../core/ui/buildericon.js';
import { ts } from '../../core/locale/i18n.js';

const BUTTON_ID = 'rovalra-favorite-asset-btn';
const DOWNLOAD_BUTTON_SELECTOR = '#rovalra-download-asset-btn';

function getAssetId() {
    const match = window.location.pathname.match(/\/store\/asset\/(\d+)/);
    return match ? match[1] : null;
}

function favoriteEndpoint(userId, assetId) {
    return `/v1/favorites/users/${userId}/assets/${assetId}/favorite`;
}

async function isFavorited(userId, assetId) {
    const response = await callRobloxApi({
        subdomain: 'catalog',
        endpoint: favoriteEndpoint(userId, assetId),
        method: 'GET',
        noCache: true,
    });
    if (!response.ok) return false;
    const text = (await response.text()).trim();
    return text !== '' && text !== 'null';
}

async function getFavoriteCount(assetId) {
    const response = await callRobloxApi({
        subdomain: 'catalog',
        endpoint: `/v1/favorites/assets/${assetId}/count`,
        method: 'GET',
        noCache: true,
    });
    if (!response.ok) return 0;
    const count = parseInt((await response.text()).trim(), 10);
    return Number.isNaN(count) ? 0 : count;
}

async function setFavorited(userId, assetId, favorite) {
    const response = await callRobloxApi({
        subdomain: 'catalog',
        endpoint: favoriteEndpoint(userId, assetId),
        method: favorite ? 'POST' : 'DELETE',
        noCache: true,
    });
    if (!response.ok) {
        throw new Error(`favorite request failed: ${response.status}`);
    }
}

function createFavoriteButton(assetId) {
    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.disabled = true;
    Object.assign(button.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        padding: '0',
        marginRight: '10px',
        color: 'inherit',
        fontWeight: 'bold',
        fontSize: '14px',
        fontFamily: 'inherit',
    });

    const icon = Icon({ icon: 'star', filled: false, size: '24px' });
    const countText = document.createElement('span');
    countText.textContent = '0';
    button.append(icon, countText);

    button.addEventListener('mouseenter', () => {
        countText.style.textDecoration = 'underline';
    });
    button.addEventListener('mouseleave', () => {
        countText.style.textDecoration = 'none';
    });

    const render = (isFavorited, total) => {
        const label = ts(
            isFavorited ? 'createRoblox.removeFavorite' : 'createRoblox.addFavorite',
        );
        icon.toggleAttribute('filled', isFavorited);
        countText.textContent = total.toLocaleString('en-US');
        button.title = label;
        button.setAttribute('aria-label', label);
        button.dataset.favorited = String(isFavorited);
        button.dataset.count = String(total);
    };
    button.render = render;

    button.addEventListener('click', async () => {
        const wasFavorited = button.dataset.favorited === 'true';
        const total = Number(button.dataset.count);
        button.disabled = true;
        try {
            await setFavorited(button.dataset.userId, assetId, !wasFavorited);
            render(!wasFavorited, Math.max(0, total + (wasFavorited ? -1 : 1)));
        } catch (err) {
            console.error('RoValra: Favorite request failed', err);
        } finally {
            button.disabled = false;
        }
    });

    return button;
}

async function loadFavoriteState(button, assetId) {
    const userId = await getAuthenticatedUserId();
    if (!userId || !button.isConnected) return;

    const [favorited, count] = await Promise.all([
        isFavorited(userId, assetId),
        getFavoriteCount(assetId),
    ]);
    if (!button.isConnected) return;

    button.dataset.userId = String(userId);
    button.render(favorited, count);
    button.disabled = false;
}

function addButton(buttonContainer) {
    const assetId = getAssetId();
    if (!assetId || document.getElementById(BUTTON_ID)) return;

    const row = buttonContainer.firstElementChild || buttonContainer;
    const anchor = document.querySelector(DOWNLOAD_BUTTON_SELECTOR) || row.firstElementChild;
    const button = createFavoriteButton(assetId);
    row.insertBefore(button, anchor);
    loadFavoriteState(button, assetId).catch((err) =>
        console.error('RoValra: Favorite button failed', err),
    );
}

function placeBeforeDownload(downloadButton) {
    const favoriteButton = document.getElementById(BUTTON_ID);
    if (favoriteButton && favoriteButton.nextElementSibling !== downloadButton) {
        downloadButton.parentElement.insertBefore(favoriteButton, downloadButton);
    }
}

export function init() {
    if (!getAssetId()) return;

    chrome.storage.local.get({ FavoriteAssetEnabled: true }, (result) => {
        if (!result.FavoriteAssetEnabled) return;

        for (const selector of [
            '[data-testid="assetButtonsDeprecatedTestId"]',
            '[data-testid="assetButtonsTestId"]',
        ]) {
            observeElement(selector, (buttonContainer) => addButton(buttonContainer));
        }
        observeElement(DOWNLOAD_BUTTON_SELECTOR, placeBeforeDownload);
    });
}
