import { callRobloxApi, callRobloxApiJson } from '../../core/api.js';
import { observeElement } from '../../core/observer.js';
import { Icon } from '../../core/ui/buildericon.js';
import { ts } from '../../core/locale/i18n.js';

const BUTTON_ID = 'rovalra-favorite-asset-btn';
const THUMBNAIL_COLUMN = '[data-testid="PLAYWRIGHT_thumbnailColumn"]';
const HEADER_CHIPS = '[data-testid="asset-details-header-chips"]';
const SAVE_CHIP = '[data-testid="asset-details-save-chip"]';

const CHIP_CLASSES =
    'bg-shift-300 content-action-utility relative clip focus-visible:outline-focus disabled:outline-none cursor-pointer flex justify-center items-center gap-xsmall radius-circle stroke-none padding-left-medium padding-right-medium height-800 text-label-medium';

function getAssetId() {
    const match = window.location.pathname.match(/\/store\/asset\/(\d+)/);
    return match ? match[1] : null;
}

// create.roblox.com has no user-data meta tag
// ask roblox who signed in
async function getSignedInUserId() {
    try {
        const data = await callRobloxApiJson({
            subdomain: 'users',
            endpoint: '/v1/users/authenticated',
            noCache: true,
        });
        return data?.id ? Number(data.id) : null;
    } catch {
        return null;
    }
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
        // catalog doesnt expose x-csrf-token to create.roblox.com
        useBackground: true,
    });
    if (!response.ok) {
        throw new Error(`favorite request failed: ${response.status}`);
    }
}

function createFavoriteButton(assetId, asChip) {
    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.disabled = true;
    button.dataset.assetId = assetId;

    const icon = Icon({
        icon: 'star',
        filled: false,
        size: asChip ? '16px' : '24px',
    });
    const countText = document.createElement('span');
    countText.textContent = '0';

    if (asChip) {
        button.className = CHIP_CLASSES;
        countText.className = 'padding-y-xsmall text-no-wrap';
        button.append(icon, countText);
    } else {
        Object.assign(button.style, {
            marginTop: '8px',
            marginBottom: '8px',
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
        button.append(icon, countText);

        button.addEventListener('mouseenter', () => {
            countText.style.textDecoration = 'underline';
        });
        button.addEventListener('mouseleave', () => {
            countText.style.textDecoration = 'none';
        });
    }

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
    const [userId, count] = await Promise.all([
        getSignedInUserId(),
        getFavoriteCount(assetId),
    ]);
    const favorited = userId ? await isFavorited(userId, assetId) : false;
    if (!button.isConnected) return;

    button.render(favorited, count);
    if (!userId) {
        button.title = ts('createRoblox.signInRequired');
        return;
    }

    button.dataset.userId = String(userId);
    button.disabled = false;
}

function addButton(container) {
    const assetId = getAssetId();
    const existingButton = document.getElementById(BUTTON_ID);
    if (!assetId || existingButton?.dataset.assetId === assetId) return;

    existingButton?.remove();

    const asChip = container.matches(HEADER_CHIPS);
    const button = createFavoriteButton(assetId, asChip);
    if (asChip) {
        const saveChip = container.querySelector(SAVE_CHIP);
        if (saveChip) saveChip.after(button);
        else container.append(button);
    } else {
        container.insertAdjacentElement('afterend', button);
    }
    loadFavoriteState(button, assetId).catch((err) =>
        console.error('RoValra: Favorite button failed', err),
    );
}

export function init() {
    if (!getAssetId()) return;

    chrome.storage.local.get({ FavoriteAssetEnabled: true }, (result) => {
        if (!result.FavoriteAssetEnabled) return;

        observeElement(THUMBNAIL_COLUMN, (thumbnailColumn) =>
            addButton(thumbnailColumn),
        );
        observeElement(HEADER_CHIPS, (chips) => addButton(chips));
    });
}
