import { callRobloxApiJson } from '../../core/api.js';
import { userOwnsAsset } from '../../core/apis/avatar.js';
import { getHiddenBundleDetails } from '../../core/apis/catalog.js';
import { fetchThumbnails } from '../../core/thumbnail/thumbnails.js';
import DOMPurify from '../../core/packages/dompurify.js';
import { ts } from '../../core/locale/i18n.js';
import { createRobuxIcon } from '../../core/ui/robuxIcon.js';
import { injectStylesheet } from '../../core/ui/cssInjector.js';
import { init as initGameBanner } from '../../core/ui/games/banner.js';
import { createInteractiveTimestamp } from '../../core/ui/time/time.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { getCatalogItemFromUrl } from '../../core/idExtractor.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { getAssetTypeName } from '../../core/utils/assetTypes.js';
import { getAssets } from '../../core/assets.js';
import { mountDependencies } from './depenencies.js';
import { htmlEncode } from '../../core/utils/sanitize.js';
import {
    clearLastClickedUrl,
    getLastClickedLink,
} from '../../core/utils/trackers/urlTracker.js';

const ERROR_SEL =
    '.request-error-page-content, .default-error-page, .error-page-container';
const LOCALE_PREFIX = /^\/([a-z]{2}(?:-[a-z]{2})?)(?=\/|$)/i;
const ITEM_TYPES = { ASSET: 'Asset', BUNDLE: 'Bundle' };
const MARKETPLACE_ROOT_PATH = /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/catalog\/?$/i;

const CLICK_REDIRECT_WINDOW_MS = 15000;

const PLACE_ASSET_TYPE_ID = 9;
const AVATAR_ASSET_TYPE_IDS = new Set([
    2, 8, 11, 12, 17, 18, 19, 24, 25, 26, 27, 28, 29, 30, 31, 32, 41, 42, 43,
    44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 61, 64, 65, 66, 67, 68,
    69, 70, 71, 72, 76, 77, 78, 79, 88, 89, 90, 92, 97,
]);

let renderedFor = null;
let activeObservation = null;
let pendingLoad = null;
let redirectCheckRunning = false;

function getLocalePrefix() {
    const match = window.location.pathname.match(LOCALE_PREFIX);
    return match ? `/${match[1]}` : '';
}

function getIconSvg(assetName) {
    const dataUri = getAssets()[assetName];
    if (!dataUri?.startsWith('data:image/svg+xml,')) return '';
    return decodeURIComponent(dataUri.slice('data:image/svg+xml,'.length));
}

function toId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function slugify(name) {
    return (
        String(name || '')
            .normalize('NFKD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/[^a-zA-Z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'unnamed'
    );
}

function getHiddenItemUrl(itemType, id, name) {
    const slug = name ? `/${slugify(name)}` : '';
    const base =
        itemType === ITEM_TYPES.BUNDLE ? 'hidden-bundles' : 'hidden-catalog';
    return `${getLocalePrefix()}/${base}/${id}${slug}`;
}

function getMarketplaceItemUrl(itemType, id, name) {
    const base = itemType === ITEM_TYPES.BUNDLE ? 'bundles' : 'catalog';
    return `${getLocalePrefix()}/${base}/${id}/${slugify(name)}`;
}

async function isVisibleOnMarketplace(id, itemType = ITEM_TYPES.ASSET) {
    const res = await callRobloxApiJson({
        subdomain: 'catalog',
        endpoint: '/v1/catalog/items/details',
        method: 'POST',
        body: { items: [{ itemType, id: Number(id) }] },
    }).catch(() => null);
    if (!Array.isArray(res?.data)) return null;
    return res.data.some((entry) => String(entry?.id) === String(id));
}

let itemPageCheck = null;

async function redirectIfHiddenItemPage(item) {
    const key = `${item.itemType}:${item.id}`;
    if (itemPageCheck === key) return;
    itemPageCheck = key;

    const isVisible = await isVisibleOnMarketplace(item.id, item.itemType);
    if (itemPageCheck !== key) return;
    itemPageCheck = null;
    if (isVisible !== false) return;

    const current = getCatalogItemFromUrl();
    const isSameItem =
        current &&
        !current.isHidden &&
        current.id === item.id &&
        current.itemType === item.itemType;
    if (!isSameItem && !MARKETPLACE_ROOT_PATH.test(window.location.pathname)) {
        return;
    }

    await clearLastClickedUrl();
    window.location.replace(getHiddenItemUrl(item.itemType, item.id));
}

async function fetchCreator(creatorId, creatorType) {
    if (!creatorId) return null;
    const isGroup = creatorType === 'Group';
    const res = await callRobloxApiJson({
        subdomain: isGroup ? 'groups' : 'users',
        endpoint: isGroup
            ? `/v1/groups/${creatorId}`
            : `/v1/users/${creatorId}`,
    }).catch(() => null);
    if (!res) return null;
    return { name: res.name || null, hasVerifiedBadge: !!res.hasVerifiedBadge };
}

async function fetchAssetFromDevelop(assetId) {
    const res = await callRobloxApiJson({
        subdomain: 'develop',
        endpoint: `/v1/assets?assetIds=${assetId}`,
    }).catch(() => null);

    const item = res?.data?.[0];
    if (!item?.id) return null;

    const creatorType = item.creator?.type === 'Group' ? 'Group' : 'User';
    const creatorId = toId(item.creator?.targetId);
    const creator = await fetchCreator(creatorId, creatorType);

    return {
        id: item.id,
        name: item.name || ts('hiddenCatalog.unnamed'),
        description: item.description || '',
        assetTypeId: item.typeId,
        created: item.created,
        updated: item.updated,
        price: null,
        isForSale: false,
        isLimited: false,
        isLimitedUnique: false,
        remaining: null,
        totalQuantity: null,
        isModerated: !!item.isModerated,
        creator: {
            id: creatorId,
            name: creator?.name || ts('hiddenCatalog.unknownCreator'),
            type: creatorType,
            hasVerifiedBadge: !!creator?.hasVerifiedBadge,
        },
    };
}

async function fetchAsset(assetId) {
    const developPromise = fetchAssetFromDevelop(assetId).catch(() => null);
    const details = await callRobloxApiJson({
        subdomain: 'economy',
        endpoint: `/v2/assets/${assetId}/details`,
    }).catch(() => null);

    if (!details || !details.AssetId) return developPromise;

    const creator = details.Creator || {};
    return {
        id: details.AssetId,
        name: details.Name || ts('hiddenCatalog.unnamed'),
        description: details.Description || '',
        assetTypeId: details.AssetTypeId,
        created: details.Created,
        updated: details.Updated,
        price: details.PriceInRobux,
        isForSale: !!details.IsForSale,
        isLimited: !!details.IsLimited,
        isLimitedUnique: !!details.IsLimitedUnique,
        remaining: details.Remaining,
        totalQuantity: details.CollectiblesItemDetails?.TotalQuantity ?? null,
        creator: {
            id: toId(creator.CreatorTargetId ?? creator.Id),
            name: creator.Name || ts('hiddenCatalog.unknownCreator'),
            type: creator.CreatorType === 'Group' ? 'Group' : 'User',
            hasVerifiedBadge: !!creator.HasVerifiedBadge,
        },
    };
}

async function fetchBundle(bundleId) {
    const bundle = await getHiddenBundleDetails(bundleId);
    if (!bundle) return null;

    return {
        id: bundle.id,
        name: bundle.name,
        description: '',
        assetTypeId: null,
        typeLabel: ts('hiddenCatalog.bundle'),
        created: null,
        updated: null,
        price: null,
        isForSale: false,
        isLimited: false,
        isLimitedUnique: false,
        remaining: null,
        totalQuantity: null,
        isModerated: bundle.isModerated,
        thumbnailUrl: bundle.thumbnailUrl,
        creator: {
            id: toId(bundle.creator?.id),
            name: bundle.creator?.name || ts('hiddenCatalog.unknownCreator'),
            type: 'User',
            hasVerifiedBadge: !!bundle.creator?.hasVerifiedBadge,
        },
    };
}

async function fetchIsOwned(id, itemType = ITEM_TYPES.ASSET) {
    const userId = await getAuthenticatedUserId().catch(() => null);
    if (!userId) return false;

    if (itemType === ITEM_TYPES.BUNDLE) {
        const owned = await callRobloxApiJson({
            subdomain: 'inventory',
            endpoint: `/v1/users/${userId}/items/Bundle/${id}/is-owned`,
        }).catch(() => false);
        return owned === true;
    }

    return userOwnsAsset(userId, id);
}

async function fetchThumbnail(assetId) {
    const map = await fetchThumbnails([{ id: assetId }], 'Asset', '420x420');
    return map.get(Number(assetId)) || null;
}

function buildField(labelKey, valueHtml) {
    return `<div class="clearfix item-field-container">
        <div class="text-label text-overflow field-label">${ts(labelKey)}</div>
        <span class="field-content">${valueHtml}</span>
    </div>`;
}

function getPriceHtml(asset, isOwned) {
    if (!asset.isForSale && !isOwned) {
        return `<span class="text-label">${ts('hiddenCatalog.offSale')}</span>`;
    }

    const priceText =
        asset.price === 0 || asset.price === null
            ? ts('hiddenCatalog.free')
            : Number(asset.price).toLocaleString();

    return `<div class="icon-text-wrapper clearfix icon-robux-price-container" style="display:inline-flex;align-items:center;gap:4px;">
        <span id="rovalra-hidden-catalog-robux-icon"></span>
        <span class="text-robux-lg">${htmlEncode(priceText)}</span>
    </div>`;
}

function renderPage(asset, assetId, { isOwned, thumbnail, itemType }) {
    const content = document.getElementById('content');
    if (!content) return;

    injectStylesheet('css/itemPage.css', 'rovalra-roblox-itempage-css');

    const isModerated = asset.isModerated || thumbnail?.state === 'Blocked';
    const name = htmlEncode(asset.name);
    const creatorName = htmlEncode(asset.creator.name);
    const creatorUrl =
        asset.creator.type === 'Group'
            ? `https://www.roblox.com/communities/${asset.creator.id}`
            : `https://www.roblox.com/users/${asset.creator.id}/profile`;
    const verifiedHtml = asset.creator.hasVerifiedBadge
        ? '<span id="rovalra-hidden-catalog-verified" class="verified-badge-icon-item-details-author-container" style="margin-left:4px;vertical-align:middle;"></span>'
        : '';
    const creatorPrefix = asset.creator.type === 'Group' ? '' : '@';
    const creatorHtml = asset.creator.id
        ? `<a href="${creatorUrl}" class="text-name">${creatorPrefix}${creatorName}</a>${verifiedHtml}`
        : `<span class="text-name">${creatorName}</span>${verifiedHtml}`;

    const ownedTag = isOwned
        ? `<div class="divider">&nbsp;</div>
           <div class="label-checkmark"><span class="icon-checkmark-white-bold"></span></div>
           <span>${ts('hiddenCatalog.ownedItem')}</span>`
        : '';

    const typeName = getAssetTypeName(asset.assetTypeId);
    const typeHtml = htmlEncode(
        asset.typeLabel ||
            (typeName
                ? typeName.replace(/([a-z])([A-Z])/g, '$1 $2')
                : ts('hiddenCatalog.unknownType')),
    );

    let limitedHtml = '';
    if (asset.isLimited || asset.isLimitedUnique) {
        limitedHtml = buildField(
            'hiddenCatalog.limited',
            htmlEncode(
                asset.isLimitedUnique
                    ? ts('hiddenCatalog.limitedUnique')
                    : ts('hiddenCatalog.limitedYes'),
            ),
        );
        if (asset.totalQuantity) {
            limitedHtml += buildField(
                'hiddenCatalog.quantity',
                htmlEncode(Number(asset.totalQuantity).toLocaleString()),
            );
        }
    }

    const descriptionHtml = asset.description
        ? `<div class="clearfix toggle-target item-field-container">
                <div class="text-label text-overflow field-label">${ts('hiddenCatalog.description')}</div>
                <p class="field-content description-content" style="white-space:pre-wrap;">${htmlEncode(asset.description)}</p>
           </div>`
        : '';

    document.title = `${asset.name} - Roblox`;

    content.innerHTML = DOMPurify.sanitize(`
        <div id="item-container" class="section page-content library-item rovalra-hidden-catalog" data-item-id="${assetId}" data-item-type="${itemType || ITEM_TYPES.ASSET}">
            <div class="section-content top-section remove-panel">
                <div class="border-bottom item-name-container">
                    <h1>${name}</h1>
                    <div>
                        <span class="text-label">${ts('hiddenCatalog.by')} ${creatorHtml}</span>
                        ${ownedTag}
                    </div>
                </div>
                <div class="item-thumbnail-container">
                    <div id="AssetThumbnail" class="asset-thumb-container thumbnail-holder three-dee-static">
                        <span class="thumbnail-span" id="rovalra-hidden-catalog-thumb"></span>
                    </div>
                </div>
                <div id="item-details" class="item-details">
                    <div class="clearfix price-container">
                        <div class="price-container-text">
                            <div class="text-label field-label price-label">${ts('hiddenCatalog.price')}</div>
                            <div class="price-info" style="display:block;">${getPriceHtml(asset, isOwned)}</div>
                        </div>
                    </div>
                    ${buildField('hiddenCatalog.type', typeHtml)}
                    ${limitedHtml}
                    ${asset.created ? buildField('hiddenCatalog.created', '<span id="rovalra-hidden-catalog-created"></span>') : ''}
                    ${asset.updated ? buildField('hiddenCatalog.updated', '<span id="rovalra-hidden-catalog-updated"></span>') : ''}
                    ${descriptionHtml}
                </div>
            </div>
        </div>
    `);

    initGameBanner('#item-container');
    if (window.GameBannerManager) {
        window.GameBannerManager.clearNotices?.();
        window.GameBannerManager.addNotice(
            ts(
                isModerated
                    ? 'hiddenCatalog.moderatedTitle'
                    : 'hiddenCatalog.hiddenTitle',
            ),
            getIconSvg(isModerated ? 'BlockIcon' : 'visibilityOff'),
            ts(
                isModerated
                    ? 'hiddenCatalog.moderatedDescription'
                    : 'hiddenCatalog.hiddenDescription',
            ),
            '16px',
            '14px',
        );
    }

    const verifiedSlot = document.getElementById(
        'rovalra-hidden-catalog-verified',
    );
    if (verifiedSlot) {
        const badge = document.createElement('img');
        badge.className = 'verified-badge-icon-item-details';
        badge.src = getAssets().verifiedBadge;
        badge.title = ts('hiddenCatalog.verifiedBadge');
        badge.alt = ts('hiddenCatalog.verifiedBadge');
        verifiedSlot.appendChild(badge);
    }

    const robuxSlot = document.getElementById(
        'rovalra-hidden-catalog-robux-icon',
    );
    if (robuxSlot) {
        robuxSlot.replaceWith(
            createRobuxIcon({ size: '20px', verticalAlign: '-3px' }),
        );
    }

    const createdSlot = document.getElementById(
        'rovalra-hidden-catalog-created',
    );
    if (createdSlot) {
        createdSlot.replaceWith(createInteractiveTimestamp(asset.created));
    }
    const updatedSlot = document.getElementById(
        'rovalra-hidden-catalog-updated',
    );
    if (updatedSlot) {
        updatedSlot.replaceWith(createInteractiveTimestamp(asset.updated));
    }

    const thumbSlot = document.getElementById('rovalra-hidden-catalog-thumb');
    if (thumbSlot && thumbnail?.imageUrl) {
        const img = document.createElement('img');
        img.src = thumbnail.imageUrl;
        img.alt = asset.name;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        thumbSlot.replaceChildren(img);
    }

    if (itemType !== ITEM_TYPES.BUNDLE) mountHiddenItemDependencies(assetId);
}

async function mountHiddenItemDependencies(assetId) {
    if (!(await settings.EnableItemDependencies)) return;
    mountDependencies(Number(assetId), () => ({
        parent: document.getElementById('item-container'),
        before: null,
    }));
}

function renderLoading() {
    const content = document.getElementById('content');
    if (!content || document.getElementById('item-container')) return;
    content.innerHTML = DOMPurify.sanitize(
        '<div class="rovalra-hidden-catalog-loading" style="display:flex;justify-content:center;padding:120px 0;"><div class="spinner spinner-default"></div></div>',
    );
}

function loadPageData(id, itemType) {
    const key = `${itemType}:${id}`;
    if (pendingLoad?.key === key) return pendingLoad.promise;

    const isBundle = itemType === ITEM_TYPES.BUNDLE;
    const promise = Promise.all([
        isBundle ? fetchBundle(id) : fetchAsset(id),
        isVisibleOnMarketplace(id, itemType),
        fetchIsOwned(id, itemType).catch(() => false),
        isBundle ? null : fetchThumbnail(id).catch(() => null),
    ]).then(([asset, isVisible, isOwned, thumbnail]) => ({
        asset,
        isVisible,
        isOwned,
        thumbnail:
            thumbnail ||
            (asset?.thumbnailUrl ? { imageUrl: asset.thumbnailUrl } : null),
    }));

    pendingLoad = { key, promise };
    return promise;
}

async function renderFor(id, itemType) {
    const key = `${itemType}:${id}`;
    if (renderedFor === key) return;
    renderedFor = key;

    const content = document.getElementById('content');
    const originalNodes = content ? Array.from(content.childNodes) : null;
    renderLoading();

    const { asset, isVisible, isOwned, thumbnail } = await loadPageData(
        id,
        itemType,
    );
    if (renderedFor !== key) return;

    if (!asset) {
        if (content && originalNodes) content.replaceChildren(...originalNodes);
        return;
    }

    if (itemType === ITEM_TYPES.ASSET) {
        if (asset.assetTypeId === PLACE_ASSET_TYPE_ID) {
            window.location.replace(
                `https://www.roblox.com/games/${id}/${slugify(asset.name)}`,
            );
            return;
        }

        if (!AVATAR_ASSET_TYPE_IDS.has(asset.assetTypeId)) {
            window.location.replace(
                `https://create.roblox.com/store/asset/${id}/${slugify(asset.name)}`,
            );
            return;
        }
    }

    if (isVisible === true) {
        window.location.replace(
            getMarketplaceItemUrl(itemType, id, asset.name),
        );
        return;
    }

    const desiredPath = getHiddenItemUrl(itemType, id, asset.name);
    if (window.location.pathname !== desiredPath) {
        window.history.replaceState({}, '', desiredPath);
    }

    renderPage(asset, id, { isOwned, thumbnail, itemType });
}

function initHiddenItemPage(id, itemType) {
    if (activeObservation) {
        activeObservation.disconnect();
        activeObservation = null;
    }

    loadPageData(id, itemType);
    activeObservation = observeElement(ERROR_SEL, () => {
        if (renderedFor !== `${itemType}:${id}`) renderFor(id, itemType);
    });
}

function getMarketplaceItemFromUrl(url) {
    const item = getCatalogItemFromUrl(url);
    return item && !item.isHidden ? item : null;
}

function getNavigationEntry() {
    return performance.getEntriesByType?.('navigation')?.[0] || null;
}

function isFreshNavigation() {
    const entry = getNavigationEntry();
    return !entry || entry.type === 'navigate';
}

function getItemFromReferrer() {
    try {
        const referrer = new URL(document.referrer);
        if (referrer.origin !== window.location.origin) return null;
        return getMarketplaceItemFromUrl(referrer.href);
    } catch {
        return null;
    }
}

function requestRedirectFromBackground() {
    return new Promise((resolve) => {
        try {
            chrome.runtime.sendMessage(
                { action: 'getHiddenCatalogRedirect' },
                (response) => {
                    if (chrome.runtime.lastError || !response?.assetId) {
                        resolve(null);
                        return;
                    }
                    resolve({
                        id: response.assetId,
                        itemType:
                            response.itemType === ITEM_TYPES.BUNDLE
                                ? ITEM_TYPES.BUNDLE
                                : ITEM_TYPES.ASSET,
                    });
                },
            );
        } catch {
            resolve(null);
        }
    });
}

async function checkForHiddenItemRedirect() {
    if (redirectCheckRunning) return;
    redirectCheckRunning = true;

    try {
        const candidates = [];

        if (await settings.hiddenCatalogDetectionFallbackEnabled) {
            candidates.push(await requestRedirectFromBackground());
        }

        candidates.push(getItemFromReferrer());

        const { url, clickedAt } = await getLastClickedLink();
        const isRecentClick =
            clickedAt !== null &&
            Date.now() - clickedAt < CLICK_REDIRECT_WINDOW_MS;
        if (url && isRecentClick && isFreshNavigation()) {
            candidates.push(getMarketplaceItemFromUrl(url));
        }

        const seen = new Set();
        for (const item of candidates) {
            if (!item) continue;
            const key = `${item.itemType}:${item.id}`;
            if (seen.has(key)) continue;
            seen.add(key);

            if (!MARKETPLACE_ROOT_PATH.test(window.location.pathname)) return;
            const isVisible = await isVisibleOnMarketplace(
                item.id,
                item.itemType,
            );
            if (isVisible !== false) continue;

            await clearLastClickedUrl();
            window.location.replace(getHiddenItemUrl(item.itemType, item.id));
            return;
        }
    } finally {
        redirectCheckRunning = false;
    }
}

export async function init() {
    const path = window.location.pathname;
    const item = getCatalogItemFromUrl();
    const hiddenItem = item?.isHidden ? item : null;

    if (!hiddenItem) {
        renderedFor = null;
        activeObservation?.disconnect();
        activeObservation = null;
    }

    if (!(await settings.hiddenCatalogEnabled)) return;

    if (hiddenItem) {
        initHiddenItemPage(hiddenItem.id, hiddenItem.itemType);
        return;
    }

    if (item) {
        redirectIfHiddenItemPage(item);
        return;
    }

    if (MARKETPLACE_ROOT_PATH.test(path)) {
        checkForHiddenItemRedirect();
    }
}
