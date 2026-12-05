import { observeElement } from '../../core/observer.js';
import { createOverlay } from '../../core/ui/overlay.js';
import {
    createFoundationButton,
    createFoundationIconButton,
} from '../../core/ui/buttons.js';
import { settings } from '../../core/settings/getSettings.js';
import { createPillToggle } from '../../core/ui/general/pillToggle.js';
import { createToggle } from '../../core/ui/general/toggle.js';
import { createStyledInput } from '../../core/ui/catalog/input.js';
import { showSystemAlert } from '../../core/ui/roblox/alert.js';
import {
    getBatchThumbnails,
    createThumbnailElement,
} from '../../core/thumbnail/thumbnails.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { getCachedAvatarInventoryData } from '../../core/utils/trackers/avatarInventory.js';
import { ts } from '../../core/locale/i18n.js';
import { Icon } from '../../core/ui/buildericon.js';
import {
    getAuthenticatedAvatar,
    getAvatarRules,
    setWearingAssets,
    getThumbnailCustomizations,
    setThumbnailCustomization,
    getAvatarInventoryPage,
    userOwnsAsset,
    getAssetDetails,
    getAvatarThumbnail,
} from '../../core/apis/avatar.js';
import {
    AXES,
    REFINEMENT_FIELDS,
    addAsset,
    canBeRefined,
    getAssetTypeName,
    getDefaultCoord,
    getLimits,
    getMaxOrder,
    getRefinementBounds,
    hasLayerOrder,
    removeAsset,
    toWearingPayload,
    updateAssetMeta,
    withLayeredMeta,
} from './advanced/assetLogic.js';
import {
    mountPreview,
    unmountPreview,
    setPreviewAvatar,
    setPreviewPaused,
    setPreviewIdle,
    previewAccessoryMeta,
    showAdjustGuide,
    hideAdjustGuide,
} from './advanced/preview.js';

const BUTTON_CLASS = 'rovalra-advanced-avatar-btn';
const EMOTE_ASSET_TYPE_ID = 61;
const SEARCH_RESULT_LIMIT = 8;
const SEARCH_DEBOUNCE = 150;
const CREDIT_LINK_TOKEN = 'ROVALRA_CREDIT_LINK';
const EMOTE_PAGE_LIMIT = 4;
const PREFS_KEY = 'rovalra_advanced_avatar_prefs';
const TABS = ['assets', 'scalable', 'thumbnails'];
const THUMBNAIL_VIEWS = ['AvatarHeadShot', 'Avatar'];
const THUMBNAIL_POLL_INTERVAL = 2000;
const THUMBNAIL_POLL_ATTEMPTS = 15;

function loadPrefs() {
    return new Promise((resolve) => {
        chrome.storage.local.get({ [PREFS_KEY]: {} }, (data) => {
            const prefs = data?.[PREFS_KEY];
            resolve(prefs && typeof prefs === 'object' ? prefs : {});
        });
    });
}

function savePrefs(prefs) {
    chrome.storage.local.set({ [PREFS_KEY]: prefs });
}

const THUMBNAIL_TYPE_IDS = { AvatarHeadShot: 1, Avatar: 2 };

const DEFAULT_THUMBNAIL_CAMERA = {
    fieldOfViewDeg: 30,
    yRotDeg: -3,
    distanceScale: -1,
};

const RESET_THUMBNAIL_CAMERA = {
    distanceScale: 1,
    fieldOfViewDeg: 30,
    yRotDeg: 0,
};
const DEFAULT_ENABLED_THUMBNAIL_CAMERA = RESET_THUMBNAIL_CAMERA;

const LEGACY_AVATAR_THUMBNAIL_CAMERA = {
    distanceScale: -1,
    fieldOfViewDeg: 28.751935958862305,
    yRotDeg: 0,
};

const IDLE_ANIMATION_ASSET_TYPE_ID = 51;
const POSE_ASSET_TYPE_IDS = [EMOTE_ASSET_TYPE_ID, IDLE_ANIMATION_ASSET_TYPE_ID];

const THUMBNAIL_LIMITS = {
    Avatar: {
        fieldOfViewDeg: [15, 45],
        yRotDeg: [-60, 60],
        distanceScale: [1, 1],
    },
    AvatarHeadShot: {
        fieldOfViewDeg: [15, 45],
        yRotDeg: [-60, 60],
        distanceScale: [0.5, 4],
    },
};

function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function formatNumber(value, options) {
    return new Intl.NumberFormat(undefined, options).format(value);
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function createSlider({
    label,
    min,
    max,
    step,
    value,
    displayMultiplier = 1,
    unit = '',
    axis,
    disabled = false,
    onInput,
    onChange,
    onGuideShow,
    onGuideHide,
}) {
    const container = el('div', 'rovalra-advanced-slider');
    if (axis) container.dataset.axis = axis;
    if (disabled) container.classList.add('rovalra-advanced-disabled');

    const header = el('div', 'rovalra-advanced-slider-header');
    const labelEl = el(
        'span',
        'rovalra-advanced-slider-label text-label-medium',
        label,
    );

    const valueWrap = el('label', 'rovalra-advanced-slider-value');
    const valueInput = document.createElement('input');
    valueInput.type = 'number';
    valueInput.className = 'rovalra-advanced-number';
    valueInput.min = String(min * displayMultiplier);
    valueInput.max = String(max * displayMultiplier);
    valueInput.step = String(step * displayMultiplier);
    valueInput.disabled = disabled;
    valueWrap.append(valueInput);
    if (unit) valueWrap.append(el('span', 'rovalra-advanced-unit', unit));

    header.append(labelEl, valueWrap);

    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'rovalra-advanced-range';
    range.min = String(min);
    range.max = String(max);
    range.step = String(step);
    range.disabled = disabled || min === max;

    const setValue = (newValue) => {
        range.value = String(newValue);
        const shown = Math.round(newValue * displayMultiplier * 1000) / 1000;
        valueInput.value = String(shown);
        const percent =
            max === min ? 0 : ((newValue - min) / (max - min)) * 100;
        range.style.setProperty('--rovalra-range-fill', `${percent}%`);
    };
    setValue(value);

    range.addEventListener('input', () => {
        const newValue = Number(range.value);
        setValue(newValue);
        onInput?.(newValue);
    });
    range.addEventListener('change', () => onChange?.(Number(range.value)));

    if (onGuideShow) {
        let hovering = false;
        let dragging = false;
        let shown = false;
        const sync = () => {
            const want = hovering || dragging;
            if (want === shown) return;
            shown = want;
            if (want) onGuideShow();
            else onGuideHide?.();
        };
        container.addEventListener('mouseenter', () => {
            hovering = true;
            sync();
        });
        container.addEventListener('mouseleave', () => {
            hovering = false;
            sync();
        });
        range.addEventListener('pointerdown', () => {
            dragging = true;
            sync();
            window.addEventListener(
                'pointerup',
                () => {
                    dragging = false;
                    sync();
                },
                { once: true },
            );
        });
    }

    valueInput.addEventListener('change', () => {
        const parsed = Number.parseFloat(valueInput.value);
        if (Number.isNaN(parsed)) {
            setValue(Number(range.value));
            return;
        }
        const newValue = clamp(parsed / displayMultiplier, min, max);
        setValue(newValue);
        onInput?.(newValue);
        onChange?.(newValue);
    });

    container.append(header, range);
    return container;
}

function createAssetThumb(assetId, name) {
    const thumb = el('div', 'rovalra-advanced-asset-thumb');
    getBatchThumbnails([assetId], 'Asset', '150x150').then(([data]) => {
        thumb.replaceChildren(
            createThumbnailElement(data, name, 'rovalra-advanced-asset-img'),
        );
    });
    return thumb;
}

function materialIcon(name) {
    return Icon({ icon: name, material: true, size: '18px' });
}

function createIconButton(iconName, label, onClick) {
    const button = createFoundationIconButton(materialIcon(iconName), {
        ariaLabel: label,
        onClick,
    });
    button.title = label;
    return button;
}

function createAssetHeader(asset) {
    const row = el('div', 'rovalra-advanced-asset-row');
    const details = el('div', 'rovalra-advanced-asset-details');

    const name = el('a', 'rovalra-advanced-asset-name text-link', asset.name);
    name.href = `/catalog/${asset.id}`;
    name.target = '_blank';
    name.rel = 'noopener';

    const type = el(
        'div',
        'rovalra-advanced-asset-type text-body-small',
        asset.assetType?.name || getAssetTypeName(asset.assetType?.id),
    );

    details.append(name, type);
    row.append(createAssetThumb(asset.id, asset.name), details);
    return row;
}

async function searchInventory(keyword, wornAssets) {
    const data = await getCachedAvatarInventoryData().catch(() => null);
    const items = Object.values(data?.items || {});
    const query = keyword.trim().toLowerCase();
    if (!query) return [];

    const worn = new Set(wornAssets.map((asset) => String(asset.id)));
    const matches = [];

    for (const item of items) {
        const category = item.itemCategory || {};
        const isAsset =
            category.itemType === 1 || category.itemType === 'Asset';
        const typeId = Number(category.itemSubType);
        if (!isAsset || !typeId || typeId === EMOTE_ASSET_TYPE_ID) continue;
        if (worn.has(String(item.itemId))) continue;

        const name = (item.itemName || '').toLowerCase();
        const index = name.indexOf(query);
        if (index === -1) continue;
        matches.push({ item, typeId, rank: index === 0 ? 0 : 1 });
    }

    matches.sort(
        (a, b) =>
            a.rank - b.rank || a.item.itemName.length - b.item.itemName.length,
    );

    return matches.slice(0, SEARCH_RESULT_LIMIT).map(({ item, typeId }) => ({
        id: Number(item.itemId),
        name: item.itemName,
        assetType: { id: typeId, name: getAssetTypeName(typeId) },
    }));
}

async function listOwnedAssetsOfType(assetTypeId) {
    const assets = [];
    let pageToken;
    for (let page = 0; page < EMOTE_PAGE_LIMIT; page++) {
        const data = await getAvatarInventoryPage(assetTypeId, pageToken);
        for (const item of data?.avatarInventoryItems || []) {
            assets.push({
                id: Number(item.itemId),
                name: item.itemName,
                assetTypeId,
            });
        }
        pageToken = data?.nextPageToken;
        if (!pageToken) break;
    }
    return assets;
}

async function listOwnedPoseAnimations() {
    const lists = await Promise.all(
        POSE_ASSET_TYPE_IDS.map((typeId) =>
            listOwnedAssetsOfType(typeId).catch(() => []),
        ),
    );
    return lists.flat();
}

async function openAdvancedTab() {
    const prefs = await loadPrefs();
    prefs.lastCameras = prefs.lastCameras || {};
    const thumbnailView = THUMBNAIL_VIEWS.includes(prefs.thumbnailView)
        ? prefs.thumbnailView
        : 'AvatarHeadShot';
    const startTab = TABS.includes(prefs.tab) ? prefs.tab : 'assets';

    const state = {
        avatar: null,
        assets: [],
        savedAssets: [],
        rules: null,
        tab: startTab,
        editingAssetId: null,
        refinementField: null,
        thumbnailView,
        scalableType: 'all',
        scalableSearch: '',
        thumbnailConfigs: {
            Avatar: {
                thumbnailType: 2,
                emoteAssetId: 0,
                camera: { ...DEFAULT_THUMBNAIL_CAMERA },
            },
            AvatarHeadShot: {
                thumbnailType: 1,
                emoteAssetId: 0,
                camera: { ...DEFAULT_THUMBNAIL_CAMERA },
            },
        },
        savedThumbnailConfigs: {},
        thumbnailConfigsLoaded: false,
        emotes: null,
        busy: false,
        assetsChanged: false,
        addError: '',
        emoteError: '',
    };

    const root = el('div', 'rovalra-advanced-root');
    const left = el('div', 'rovalra-advanced-left');
    const right = el('div', 'rovalra-advanced-right');
    root.append(left, right);

    const previewBox = el('div', 'rovalra-advanced-preview');
    const previewStatus = el(
        'div',
        'rovalra-advanced-preview-status text-body-small',
    );
    const thumbView = el('div', 'rovalra-advanced-thumb-view');
    const thumbImage = document.createElement('img');
    thumbImage.alt = '';
    const thumbStatus = el(
        'div',
        'rovalra-advanced-thumb-status text-label-small',
    );
    thumbStatus.hidden = true;
    thumbView.append(thumbImage, thumbStatus);
    thumbView.hidden = true;
    previewBox.append(previewStatus, thumbView);
    const viewToggleSlot = el('div', 'rovalra-advanced-view-toggle');

    let idleEnabled = prefs.idleAnimation !== false;
    setPreviewIdle(idleEnabled);
    const idleSlot = el('div', 'rovalra-advanced-idle-toggle');
    function renderIdleButton() {
        const label = ts(
            idleEnabled
                ? 'avatar.advanced.idle.pause'
                : 'avatar.advanced.idle.play',
        );
        idleSlot.replaceChildren(
            createIconButton(
                idleEnabled ? 'pause' : 'play_arrow',
                label,
                () => {
                    idleEnabled = !idleEnabled;
                    prefs.idleAnimation = idleEnabled;
                    savePrefs(prefs);
                    setPreviewIdle(idleEnabled);
                    renderIdleButton();
                },
            ),
        );
    }
    renderIdleButton();
    previewBox.append(idleSlot);
    const credit = el('div', 'rovalra-advanced-credit text-body-small');
    const creditLink = el('a', 'text-link', ts('avatar.advanced.creditName'));
    creditLink.href = 'https://roavatar.net/';
    creditLink.target = '_blank';
    creditLink.rel = 'noopener noreferrer';
    const [creditBefore = '', creditAfter = ''] = ts('avatar.advanced.credit', {
        name: CREDIT_LINK_TOKEN,
    }).split(CREDIT_LINK_TOKEN);
    credit.append(creditBefore, creditLink, creditAfter);
    left.append(previewBox, viewToggleSlot, credit);

    const tabBar = el('div', 'rovalra-advanced-tabs');
    const content = el('div', 'rovalra-advanced-content');
    right.append(tabBar, content);

    const { close } = createOverlay({
        title: ts('avatar.advanced.title'),
        bodyContent: root,
        maxWidth: '920px',
        showLogo: true,
        onClose: () => {
            unmountPreview();
            if (state.assetsChanged) {
                window.location.reload();
            }
        },
    });

    const previewAvatarJson = () => ({ ...state.avatar, assets: state.assets });

    const updatePreview = (immediate = false) => {
        if (state.avatar) setPreviewAvatar(previewAvatarJson(), immediate);
    };

    const thumbnails = {
        Avatar: { url: '', token: 0, loading: false },
        AvatarHeadShot: { url: '', token: 0, loading: false },
    };
    const showingThumbnails = () => state.tab === 'thumbnails';

    function updateThumbnailView() {
        const showing = showingThumbnails();
        thumbView.hidden = !showing;
        setPreviewPaused(showing);
        if (!showing) return;

        const view = state.thumbnailView;
        const thumb = thumbnails[view];
        thumbView.dataset.shape = view === 'AvatarHeadShot' ? 'circle' : '';
        if (thumb.url) thumbImage.src = thumb.url;
        else thumbImage.removeAttribute('src');
        thumbStatus.hidden = !thumb.loading;
        thumbStatus.textContent = ts(
            thumb.url
                ? 'avatar.advanced.thumbnails.updating'
                : 'avatar.advanced.loading',
        );
        if (!thumb.url && !thumb.loading) loadThumbnail(view);
    }

    async function loadThumbnail(view, waitForChange = false) {
        const thumb = thumbnails[view];
        const token = ++thumb.token;
        const previousUrl = thumb.url;
        thumb.loading = true;
        updateThumbnailView();

        const userId = await getAuthenticatedUserId();
        for (let attempt = 0; attempt < THUMBNAIL_POLL_ATTEMPTS; attempt++) {
            if (attempt > 0) {
                await new Promise((resolve) =>
                    setTimeout(resolve, THUMBNAIL_POLL_INTERVAL),
                );
            }
            if (token !== thumb.token) return;

            const data = await getAvatarThumbnail(userId, view).catch(
                () => null,
            );
            if (token !== thumb.token) return;

            const ready = data?.state === 'Completed' && data.imageUrl;
            if (!ready) continue;
            thumb.url = data.imageUrl;
            if (!waitForChange || data.imageUrl !== previousUrl) break;
        }

        thumb.loading = false;
        if (!root.isConnected) return;
        updateThumbnailView();
    }

    function refreshThumbnailsAfterSave(views = THUMBNAIL_VIEWS) {
        for (const view of views) {
            if (showingThumbnails() && state.thumbnailView === view) {
                loadThumbnail(view, true);
            } else {
                const thumb = thumbnails[view];
                thumb.token++;
                thumb.loading = false;
                thumb.url = '';
            }
        }
    }

    const setThumbnailView = (view) => {
        state.thumbnailView = view;
        prefs.thumbnailView = view;
        savePrefs(prefs);
        renderViewToggle();
        renderContent();
    };

    function renderViewToggle() {
        updateThumbnailView();
        idleSlot.hidden = showingThumbnails();
        if (!showingThumbnails()) {
            viewToggleSlot.replaceChildren();
            return;
        }
        viewToggleSlot.replaceChildren(
            createPillToggle({
                options: [
                    {
                        text: ts('avatar.advanced.views.avatar'),
                        value: 'Avatar',
                    },
                    {
                        text: ts('avatar.advanced.views.headshot'),
                        value: 'AvatarHeadShot',
                    },
                ],
                initialValue: state.thumbnailView,
                onChange: setThumbnailView,
            }),
        );
    }

    function renderTabs() {
        tabBar.replaceChildren();
        for (const tab of TABS) {
            const button = el(
                'button',
                'rovalra-advanced-tab text-label-medium',
                ts(`avatar.advanced.tabs.${tab}`),
            );
            button.type = 'button';
            button.classList.toggle('active', state.tab === tab);
            button.addEventListener('click', () => {
                if (state.tab === tab) return;
                state.tab = tab;
                state.editingAssetId = null;
                prefs.tab = tab;
                savePrefs(prefs);
                renderTabs();
                renderViewToggle();
                renderContent();
            });
            tabBar.append(button);
        }
    }

    function renderContent() {
        hideAdjustGuide();
        content.classList.toggle('rovalra-advanced-disabled', state.busy);
        if (!state.avatar) {
            content.replaceChildren(
                el(
                    'div',
                    'rovalra-advanced-empty text-body-medium',
                    ts('avatar.advanced.loading'),
                ),
            );
            return;
        }
        if (state.tab === 'thumbnails') renderThumbnails();
        else if (state.tab === 'scalable') renderScalable();
        else if (state.editingAssetId !== null) renderAssetConfig();
        else renderAssetList();
    }

    async function saveAssets(newAssets, errorKey, { alreadyPreviewed } = {}) {
        const previous = state.savedAssets;
        state.assets = newAssets;
        state.busy = true;
        if (!alreadyPreviewed) updatePreview(true);
        renderContent();

        try {
            const result = await setWearingAssets(toWearingPayload(newAssets));
            const invalid = result?.invalidAssetIds || [];
            if (result?.success === false || invalid.length) {
                const names = previous
                    .concat(newAssets)
                    .filter((asset) => invalid.includes(asset.id))
                    .map((asset) => asset.name);
                throw new Error(names.join(', '));
            }
            state.savedAssets = newAssets;
            state.assetsChanged = true;
            refreshThumbnailsAfterSave();
        } catch (error) {
            console.warn('RoValra: advanced avatar save failed', error);
            state.assets = previous;
            updatePreview(true);
            showSystemAlert(
                error?.message && !error.status
                    ? ts('avatar.advanced.errors.invalidAssets', {
                          names: error.message,
                      })
                    : ts(errorKey),
                'warning',
            );
        } finally {
            state.busy = false;
            renderContent();
        }
    }

    async function tryAddAsset(asset) {
        state.addError = '';
        const result = addAsset(state.assets, asset, state.rules);
        if (result.error) {
            state.addError = ts(`avatar.advanced.errors.${result.error}`);
            renderContent();
            return;
        }
        await saveAssets(result.assets, 'avatar.advanced.errors.add');
    }

    async function addAssetById(rawValue) {
        const assetId = Number.parseInt(rawValue, 10);
        if (!assetId || assetId < 1) {
            state.addError = ts('avatar.advanced.errors.invalidAssetId');
            renderContent();
            return;
        }

        state.busy = true;
        state.addError = '';
        renderContent();

        try {
            const [details, userId] = await Promise.all([
                getAssetDetails(assetId).catch(() => null),
                getAuthenticatedUserId(),
            ]);
            if (!details?.assetType) {
                state.addError = ts('avatar.advanced.errors.assetNotFound');
                return;
            }
            if (!(await userOwnsAsset(userId, assetId))) {
                state.addError = ts('avatar.advanced.errors.notOwned');
                return;
            }
            state.busy = false;
            await tryAddAsset({
                id: assetId,
                name: details.name,
                assetType: {
                    id: details.assetType,
                    name: getAssetTypeName(details.assetType),
                },
            });
        } finally {
            if (state.busy) {
                state.busy = false;
                renderContent();
            }
        }
    }

    function createWornAssetRow(asset) {
        const li = el('li', 'rovalra-advanced-list-item');
        const header = createAssetHeader(asset);
        const actions = el('div', 'rovalra-advanced-asset-actions');

        const layered = hasLayerOrder(asset.assetType?.id);
        const refinable = canBeRefined(asset.assetType?.id, state.rules);

        if (layered && asset.meta?.order !== undefined) {
            actions.append(
                el(
                    'span',
                    'rovalra-advanced-order text-body-small',
                    ts('avatar.advanced.assets.order', {
                        order: formatNumber(asset.meta.order),
                    }),
                ),
            );
        }
        if (layered || refinable) {
            actions.append(
                createIconButton(
                    'tune',
                    ts('avatar.advanced.assets.edit'),
                    () => openAdjust(asset.id),
                ),
            );
        }
        actions.append(
            createIconButton(
                'close',
                ts('avatar.advanced.assets.remove'),
                () => {
                    state.addError = '';
                    saveAssets(
                        removeAsset(state.assets, asset.id),
                        'avatar.advanced.errors.remove',
                    );
                },
            ),
        );

        header.append(actions);
        li.append(header);
        return li;
    }

    function renderAssetList() {
        const wrap = el('div', 'rovalra-advanced-assets');

        const lookup = el('div', 'rovalra-advanced-lookup');
        const { container: inputContainer, input } = createStyledInput({
            id: 'rovalra-advanced-asset-search',
            label: ts('avatar.advanced.assets.addPlaceholder'),
        });
        const results = el('ul', 'rovalra-advanced-results');
        results.hidden = true;
        lookup.append(inputContainer, results);

        const hideResults = () => {
            searchToken++;
            results.hidden = true;
        };

        let searchToken = 0;
        let searchTimer;
        const runSearch = async () => {
            const token = ++searchToken;
            const value = input.value.trim();
            if (!value || /^\d+$/.test(value)) {
                results.hidden = true;
                return;
            }
            const matches = await searchInventory(value, state.assets);
            if (token !== searchToken || !lookup.isConnected) return;
            results.replaceChildren();
            for (const match of matches) {
                const li = el('li', 'rovalra-advanced-result');
                li.tabIndex = 0;
                li.append(
                    createAssetThumb(match.id, match.name),
                    el(
                        'span',
                        'rovalra-advanced-result-name text-body-medium',
                        match.name,
                    ),
                );
                const choose = () => {
                    input.value = '';
                    input.dispatchEvent(new Event('input'));
                    hideResults();
                    tryAddAsset(match);
                };
                li.addEventListener('mousedown', (e) => e.preventDefault());
                li.addEventListener('click', choose);
                li.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') choose();
                });
                results.append(li);
            }
            if (!matches.length) {
                results.append(
                    el(
                        'li',
                        'rovalra-advanced-result-empty text-body-small',
                        ts('avatar.advanced.assets.noResults'),
                    ),
                );
            }
            results.hidden = false;
        };

        input.addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(runSearch, SEARCH_DEBOUNCE);
        });
        input.addEventListener('focus', () => {
            if (input.value.trim()) runSearch();
        });
        input.addEventListener('keydown', async (e) => {
            if (e.key === 'Escape') {
                hideResults();
                return;
            }
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const value = input.value.trim();
            clearTimeout(searchTimer);
            if (/^\d+$/.test(value)) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
                hideResults();
                addAssetById(value);
                return;
            }
            if (results.hidden) await runSearch();
            results.querySelector('.rovalra-advanced-result')?.click();
        });
        input.addEventListener('blur', () => {
            setTimeout(() => {
                if (!lookup.contains(document.activeElement)) hideResults();
            }, 150);
        });
        wrap.append(lookup);

        if (state.addError) {
            wrap.append(
                el(
                    'div',
                    'rovalra-advanced-error text-body-small',
                    state.addError,
                ),
            );
        }

        const limits = el('div', 'rovalra-advanced-limits');
        for (const limit of getLimits(state.assets)) {
            const pill = el(
                'div',
                'rovalra-advanced-limit text-label-small',
                ts(`avatar.advanced.limits.${limit.type}`, {
                    used: formatNumber(limit.used),
                    max: formatNumber(limit.max),
                }),
            );
            pill.classList.toggle('full', limit.used >= limit.max);
            limits.append(pill);
        }
        wrap.append(limits);

        if (!state.assets.length) {
            wrap.append(
                el(
                    'div',
                    'rovalra-advanced-empty text-body-medium',
                    ts('avatar.advanced.assets.empty'),
                ),
            );
        } else {
            const list = el('ul', 'rovalra-advanced-list');
            for (const asset of state.assets) {
                list.append(createWornAssetRow(asset));
            }
            wrap.append(list);
        }

        content.replaceChildren(wrap);
    }

    function renderAssetConfig() {
        const asset = state.assets.find(
            (item) => item.id === state.editingAssetId,
        );
        if (!asset) {
            state.editingAssetId = null;
            renderAssetList();
            return;
        }

        const wrap = el('div', 'rovalra-advanced-asset-config');

        const back = createFoundationButton(ts('avatar.advanced.asset.back'), {
            variant: 'utility',
            classList: ['rovalra-advanced-back'],
            onClick: () => {
                state.editingAssetId = null;
                renderContent();
            },
        });
        wrap.append(back, createAssetHeader(asset));

        const typeId = asset.assetType?.id;

        const refinementMeta = () => {
            const meta =
                state.assets.find((item) => item.id === asset.id)?.meta || {};
            return {
                position: meta.position,
                rotation: meta.rotation,
                scale: meta.scale,
            };
        };
        const isRefinement = (meta) =>
            REFINEMENT_FIELDS.some((key) => key in meta);
        const previewMeta = (meta) => {
            state.assets = updateAssetMeta(state.assets, asset.id, meta);
            if (
                !isRefinement(meta) ||
                !previewAccessoryMeta(asset.id, refinementMeta())
            ) {
                updatePreview();
            }
        };
        const commitMeta = (meta) => {
            const next = updateAssetMeta(state.assets, asset.id, meta);
            state.assets = next;
            const live =
                isRefinement(meta) &&
                previewAccessoryMeta(asset.id, refinementMeta());
            saveAssets(next, 'avatar.advanced.errors.update', {
                alreadyPreviewed: live,
            });
        };
        const guideFor = (axis, min, max) => ({
            onGuideShow: () =>
                showAdjustGuide(
                    asset.id,
                    refinementMeta(),
                    field,
                    axis,
                    min,
                    max,
                ),
            onGuideHide: hideAdjustGuide,
        });

        const modes = [];
        if (hasLayerOrder(typeId)) modes.push('order');
        if (canBeRefined(typeId, state.rules)) modes.push(...REFINEMENT_FIELDS);
        if (!modes.includes(state.refinementField)) {
            state.refinementField = modes[0];
        }
        const field = state.refinementField;

        const section = el('div', 'rovalra-advanced-section');
        const titleRow = el('div', 'rovalra-advanced-section-row');
        if (modes.length > 1) {
            titleRow.append(
                createPillToggle({
                    options: modes.map((value) => ({
                        text: ts(`avatar.advanced.asset.modes.${value}`),
                        value,
                    })),
                    initialValue: field,
                    onChange: (value) => {
                        state.refinementField = value;
                        renderContent();
                    },
                }),
            );
            section.append(titleRow);
        }

        if (field === 'order') {
            section.append(
                el(
                    'div',
                    'rovalra-advanced-hint text-body-small',
                    ts('avatar.advanced.asset.orderHint'),
                ),
            );
            const order = asset.meta?.order ?? 0;
            section.append(
                createSlider({
                    label: ts('avatar.advanced.asset.order'),
                    min: 0,
                    max: Math.max(order, getMaxOrder(state.assets, asset.id)),
                    step: 1,
                    value: order,
                    onInput: (value) => previewMeta({ order: value }),
                    onChange: (value) => commitMeta({ order: value }),
                }),
            );
        } else if (field) {
            const bounds = getRefinementBounds(typeId, state.rules);
            const reset = createFoundationButton(
                ts('avatar.advanced.asset.reset'),
                {
                    variant: 'utility',
                    classList: ['rovalra-advanced-link'],
                },
            );
            reset.addEventListener('click', () =>
                commitMeta({ [field]: getDefaultCoord(field) }),
            );
            titleRow.append(reset);
            if (titleRow.parentNode !== section) section.prepend(titleRow);

            const current = asset.meta?.[field] || getDefaultCoord(field);
            const lower = bounds?.lower[field];
            const upper = bounds?.upper[field];

            if (field === 'scale') {
                const apply = (value) => ({
                    scale: { X: value, Y: value, Z: value },
                });
                section.append(
                    createSlider({
                        label: ts('avatar.advanced.asset.scale'),
                        min: lower?.X ?? current.X,
                        max: upper?.X ?? current.X,
                        step: 0.01,
                        value: current.X,
                        displayMultiplier: 100,
                        unit: '%',
                        onInput: (value) => previewMeta(apply(value)),
                        onChange: (value) => commitMeta(apply(value)),
                        ...guideFor(
                            null,
                            lower?.X ?? current.X,
                            upper?.X ?? current.X,
                        ),
                    }),
                );
            } else {
                for (const axis of AXES) {
                    const apply = (value) => {
                        const latest =
                            state.assets.find((item) => item.id === asset.id)
                                ?.meta?.[field] || getDefaultCoord(field);
                        return { [field]: { ...latest, [axis]: value } };
                    };
                    section.append(
                        createSlider({
                            label: axis,
                            axis,
                            min: lower?.[axis] ?? current[axis],
                            max: upper?.[axis] ?? current[axis],
                            step: field === 'rotation' ? 1 : 0.01,
                            value: current[axis],
                            unit: field === 'rotation' ? '°' : '',
                            onInput: (value) => previewMeta(apply(value)),
                            onChange: (value) => commitMeta(apply(value)),
                            ...guideFor(
                                axis,
                                lower?.[axis] ?? current[axis],
                                upper?.[axis] ?? current[axis],
                            ),
                        }),
                    );
                }
            }
        }
        wrap.append(section);

        content.replaceChildren(wrap);
    }

    const openAdjust = (assetId) => {
        state.tab = 'assets';
        state.editingAssetId = assetId;
        state.refinementField = 'scale';
        prefs.tab = 'assets';
        savePrefs(prefs);
        renderTabs();
        renderViewToggle();
        renderContent();
    };

    function renderScalable() {
        const scalable = state.assets.filter((asset) =>
            canBeRefined(asset.assetType?.id, state.rules),
        );

        const wrap = el('div', 'rovalra-advanced-scalable');
        wrap.append(
            el(
                'div',
                'rovalra-advanced-hint text-body-small',
                ts('avatar.advanced.scalable.hint'),
            ),
        );

        if (!scalable.length) {
            wrap.append(
                el(
                    'div',
                    'rovalra-advanced-empty text-body-medium',
                    ts('avatar.advanced.scalable.none'),
                ),
            );
            content.replaceChildren(wrap);
            return;
        }

        const { container: searchContainer, input: searchInput } =
            createStyledInput({
                id: 'rovalra-advanced-scalable-search',
                label: ts('avatar.advanced.scalable.searchPlaceholder'),
                value: state.scalableSearch,
            });
        searchInput.addEventListener('input', () => {
            state.scalableSearch = searchInput.value;
            renderGrid();
        });
        wrap.append(searchContainer);

        const wornTypes = [
            ...new Set(scalable.map((item) => item.assetType.id)),
        ];
        if (!wornTypes.includes(state.scalableType)) state.scalableType = 'all';
        if (wornTypes.length > 1) {
            const filters = el('div', 'rovalra-advanced-scalable-filters');
            filters.append(
                createPillToggle({
                    options: [
                        {
                            text: ts('avatar.advanced.scalable.all'),
                            value: 'all',
                        },
                        ...wornTypes.map((typeId) => {
                            const name = getAssetTypeName(typeId);
                            return {
                                text: ts(
                                    `avatar.advanced.scalable.types.${name}`,
                                    { defaultValue: name },
                                ),
                                value: typeId,
                            };
                        }),
                    ],
                    initialValue: state.scalableType,
                    onChange: (value) => {
                        state.scalableType =
                            value === 'all' ? 'all' : Number(value);
                        renderGrid();
                    },
                }),
            );
            wrap.append(filters);
        }

        const count = el('div', 'rovalra-advanced-hint text-body-small');
        const grid = el('ul', 'rovalra-advanced-list');
        wrap.append(count, grid);

        function renderGrid() {
            const query = state.scalableSearch.trim().toLowerCase();
            const items = scalable.filter(
                (item) =>
                    (state.scalableType === 'all' ||
                        item.assetType.id === state.scalableType) &&
                    (!query || (item.name || '').toLowerCase().includes(query)),
            );

            count.textContent = ts('avatar.advanced.scalable.count', {
                count: items.length,
                formatted: formatNumber(items.length),
            });

            grid.replaceChildren();
            for (const item of items) {
                grid.append(createWornAssetRow(item));
            }

            if (!items.length) {
                grid.append(
                    el(
                        'li',
                        'rovalra-advanced-empty text-body-medium',
                        ts('avatar.advanced.scalable.noMatches'),
                    ),
                );
            }
        }

        renderGrid();
        content.replaceChildren(wrap);
    }

    async function saveThumbnailConfig(type, config) {
        const previous =
            state.savedThumbnailConfigs[type] || state.thumbnailConfigs[type];
        state.thumbnailConfigs[type] = config;
        state.busy = true;
        renderContent();

        try {
            const response = await setThumbnailCustomization({
                thumbnailType: THUMBNAIL_TYPE_IDS[type],
                emoteAssetId: config.emoteAssetId || 0,
                camera: config.camera,
            });
            if (!response.ok) throw new Error(String(response.status));
            state.savedThumbnailConfigs[type] = config;
            refreshThumbnailsAfterSave([type]);
            if (config.camera.distanceScale !== -1) {
                prefs.lastCameras[type] = config.camera;
                savePrefs(prefs);
            }
        } catch (error) {
            console.warn('RoValra: thumbnail customization failed', error);
            state.thumbnailConfigs[type] = previous;
            showSystemAlert(ts('avatar.advanced.errors.thumbnail'), 'warning');
        } finally {
            state.busy = false;
            renderContent();
        }
    }

    async function setEmoteById(rawValue, type, config) {
        const assetId = Number.parseInt(rawValue, 10);
        state.emoteError = '';
        if (!assetId || assetId < 1) {
            state.emoteError = ts('avatar.advanced.errors.invalidAssetId');
            renderContent();
            return;
        }

        state.busy = true;
        renderContent();
        let ok = false;
        try {
            const [details, userId] = await Promise.all([
                getAssetDetails(assetId).catch(() => null),
                getAuthenticatedUserId(),
            ]);
            if (!details)
                state.emoteError = ts('avatar.advanced.errors.assetNotFound');
            else if (!POSE_ASSET_TYPE_IDS.includes(Number(details.assetType)))
                state.emoteError = ts('avatar.advanced.errors.notEmote');
            else if (!(await userOwnsAsset(userId, assetId)))
                state.emoteError = ts('avatar.advanced.errors.notOwned');
            else ok = true;
        } finally {
            state.busy = false;
        }

        if (ok)
            await saveThumbnailConfig(type, {
                ...config,
                emoteAssetId: assetId,
            });
        else renderContent();
    }

    function renderEmotePicker(type, config, enabled) {
        const section = el('div', 'rovalra-advanced-section');
        section.append(
            el(
                'div',
                'rovalra-advanced-section-title text-heading-small',
                ts('avatar.advanced.thumbnails.emote'),
            ),
        );
        if (type === 'AvatarHeadShot' && !enabled) {
            section.classList.add('rovalra-advanced-disabled');
        }

        if (config.emoteAssetId) {
            const emote = state.emotes?.find(
                (item) => item.id === config.emoteAssetId,
            );
            const typeId = emote?.assetTypeId || EMOTE_ASSET_TYPE_ID;
            const header = createAssetHeader({
                id: config.emoteAssetId,
                name: emote?.name || `#${config.emoteAssetId}`,
                assetType: { id: typeId, name: getAssetTypeName(typeId) },
            });
            const actions = el('div', 'rovalra-advanced-asset-actions');
            actions.append(
                createIconButton(
                    'close',
                    ts('avatar.advanced.thumbnails.removeEmote'),
                    () => {
                        saveThumbnailConfig(type, {
                            ...config,
                            emoteAssetId: 0,
                        });
                    },
                ),
            );
            header.append(actions);
            section.append(header);
            return section;
        }

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'rovalra-advanced-input';
        input.placeholder = ts('avatar.advanced.thumbnails.emotePlaceholder');
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter')
                setEmoteById(input.value.trim(), type, config);
        });
        section.append(input);
        if (state.emoteError) {
            section.append(
                el(
                    'div',
                    'rovalra-advanced-error text-body-small',
                    state.emoteError,
                ),
            );
        }

        const grid = el('div', 'rovalra-advanced-emote-grid');
        if (state.emotes === null) {
            grid.append(
                el(
                    'div',
                    'rovalra-advanced-hint text-body-small',
                    ts('avatar.advanced.loading'),
                ),
            );
            listOwnedPoseAnimations()
                .then((emotes) => {
                    state.emotes = emotes;
                })
                .catch(() => {
                    state.emotes = [];
                })
                .finally(() => {
                    if (state.tab === 'thumbnails') renderContent();
                });
            state.emotes = undefined;
        } else if (state.emotes === undefined) {
            grid.append(
                el(
                    'div',
                    'rovalra-advanced-hint text-body-small',
                    ts('avatar.advanced.loading'),
                ),
            );
        } else {
            let lastTypeId = null;
            const showGroups =
                new Set(state.emotes.map((emote) => emote.assetTypeId)).size >
                1;
            for (const emote of state.emotes) {
                if (showGroups && emote.assetTypeId !== lastTypeId) {
                    lastTypeId = emote.assetTypeId;
                    grid.append(
                        el(
                            'div',
                            'rovalra-advanced-emote-group text-label-medium',
                            ts(
                                emote.assetTypeId ===
                                    IDLE_ANIMATION_ASSET_TYPE_ID
                                    ? 'avatar.advanced.thumbnails.idleAnimations'
                                    : 'avatar.advanced.thumbnails.emotes',
                            ),
                        ),
                    );
                }
                const card = el('button', 'rovalra-advanced-emote');
                card.type = 'button';
                card.title = emote.name;
                card.append(
                    createAssetThumb(emote.id, emote.name),
                    el(
                        'span',
                        'rovalra-advanced-emote-name text-body-small',
                        emote.name,
                    ),
                );
                card.addEventListener('click', () =>
                    saveThumbnailConfig(type, {
                        ...config,
                        emoteAssetId: emote.id,
                    }),
                );
                grid.append(card);
            }
            if (!state.emotes.length) {
                grid.append(
                    el(
                        'div',
                        'rovalra-advanced-hint text-body-small',
                        ts('avatar.advanced.thumbnails.noEmotes'),
                    ),
                );
            }
        }
        section.append(grid);
        return section;
    }

    function renderThumbnails() {
        const type = state.thumbnailView;
        const config = state.thumbnailConfigs[type];
        const enabled = config.camera.distanceScale !== -1;
        const limits = THUMBNAIL_LIMITS[type];

        const wrap = el('div', 'rovalra-advanced-thumbnails');

        if (!state.thumbnailConfigsLoaded) {
            wrap.append(
                el(
                    'div',
                    'rovalra-advanced-empty text-body-medium',
                    ts('avatar.advanced.loading'),
                ),
            );
            content.replaceChildren(wrap);
            return;
        }

        const toggleRow = el('div', 'rovalra-advanced-section-row');
        toggleRow.append(
            el(
                'span',
                'text-label-medium',
                ts(`avatar.advanced.thumbnails.toggle.${type}`),
            ),
            createToggle({
                checked: enabled,
                onChange: (checked) => {
                    const remembered = prefs.lastCameras[type];
                    const camera = checked
                        ? remembered && remembered.distanceScale !== -1
                            ? { ...remembered }
                            : { ...DEFAULT_ENABLED_THUMBNAIL_CAMERA }
                        : { ...config.camera, distanceScale: -1 };
                    saveThumbnailConfig(type, { ...config, camera });
                },
            }),
        );
        wrap.append(
            toggleRow,
            el(
                'div',
                'rovalra-advanced-hint text-body-small',
                ts('avatar.advanced.thumbnails.hint'),
            ),
        );

        wrap.append(renderEmotePicker(type, config, enabled));

        const resetRow = el('div', 'rovalra-advanced-section-row');
        const resetButton = createFoundationButton(
            ts('avatar.advanced.thumbnails.reset'),
            {
                variant: 'utility',
                classList: ['rovalra-advanced-link'],
            },
        );
        resetButton.addEventListener('click', () => {
            delete prefs.lastCameras[type];
            savePrefs(prefs);
            saveThumbnailConfig(type, {
                ...config,
                emoteAssetId: 0,
                camera: { ...RESET_THUMBNAIL_CAMERA },
            });
        });
        resetRow.append(resetButton);

        if (type === 'Avatar') {
            const legacyButton = createFoundationButton(
                ts('avatar.advanced.thumbnails.resetLegacy'),
                {
                    variant: 'utility',
                    classList: ['rovalra-advanced-link'],
                },
            );
            legacyButton.addEventListener('click', () => {
                saveThumbnailConfig(type, {
                    ...config,
                    emoteAssetId: 0,
                    camera: { ...LEGACY_AVATAR_THUMBNAIL_CAMERA },
                });
            });
            resetRow.append(legacyButton);
        }

        const cameraSection = el('div', 'rovalra-advanced-section');
        const activeCamera = () => {
            const camera = state.thumbnailConfigs[type].camera;
            if (camera.distanceScale !== -1) return camera;
            const remembered = prefs.lastCameras[type];
            return {
                ...camera,
                distanceScale:
                    remembered && remembered.distanceScale !== -1
                        ? remembered.distanceScale
                        : 1,
            };
        };

        const previewCamera = (key, value) => {
            state.thumbnailConfigs[type] = {
                ...state.thumbnailConfigs[type],
                camera: { ...activeCamera(), [key]: value },
            };
        };
        const commitCamera = (key, value) => {
            saveThumbnailConfig(type, {
                ...state.thumbnailConfigs[type],
                camera: { ...activeCamera(), [key]: value },
            });
        };

        const shownCamera = activeCamera();
        for (const key of ['fieldOfViewDeg', 'yRotDeg', 'distanceScale']) {
            const [min, max] = limits[key];
            const isDistance = key === 'distanceScale';
            cameraSection.append(
                createSlider({
                    label: ts(`avatar.advanced.thumbnails.${key}`),
                    min,
                    max,
                    step: isDistance ? 0.01 : 1,
                    value: clamp(shownCamera[key], min, max),
                    displayMultiplier: isDistance ? 100 : 1,
                    unit: isDistance ? '%' : '°',
                    disabled: min === max,
                    onInput: (newValue) => previewCamera(key, newValue),
                    onChange: (newValue) => commitCamera(key, newValue),
                }),
            );
            if (isDistance && min === max) {
                cameraSection.append(
                    el(
                        'div',
                        'rovalra-advanced-hint text-body-small',
                        ts('avatar.advanced.thumbnails.distanceFixed'),
                    ),
                );
            }
        }
        wrap.append(cameraSection, resetRow);

        content.replaceChildren(wrap);
    }

    renderTabs();
    renderViewToggle();
    renderContent();

    previewStatus.textContent = ts('avatar.advanced.loading');
    const mounted = await mountPreview(previewBox).catch((error) => {
        console.warn('RoValra: advanced avatar preview failed', error);
        return false;
    });
    previewStatus.textContent = mounted
        ? ''
        : ts('avatar.advanced.errors.preview');
    previewStatus.hidden = mounted;

    try {
        const [avatar, rules] = await Promise.all([
            getAuthenticatedAvatar(),
            getAvatarRules().catch(() => null),
        ]);
        state.avatar = avatar;
        state.rules = rules;
        state.assets = withLayeredMeta(avatar.assets || []);
        state.savedAssets = state.assets;
        if (mounted) updatePreview(true);
    } catch (error) {
        console.warn('RoValra: failed to load avatar', error);
        content.replaceChildren(
            el(
                'div',
                'rovalra-advanced-empty text-body-medium',
                ts('avatar.advanced.errors.loadAvatar'),
            ),
        );
        return;
    }
    renderContent();

    getThumbnailCustomizations()
        .then((data) => {
            for (const item of data?.avatarThumbnailCustomizations || []) {
                const type =
                    item.thumbnailType === 1
                        ? 'AvatarHeadShot'
                        : item.thumbnailType === 2
                          ? 'Avatar'
                          : null;
                if (!type) continue;
                state.thumbnailConfigs[type] = {
                    thumbnailType: item.thumbnailType,
                    emoteAssetId: item.emoteAssetId || 0,
                    camera: { ...DEFAULT_THUMBNAIL_CAMERA, ...item.camera },
                };
                if (state.thumbnailConfigs[type].camera.distanceScale !== -1) {
                    prefs.lastCameras[type] =
                        state.thumbnailConfigs[type].camera;
                }
            }
        })
        .catch((error) =>
            console.warn(
                'RoValra: failed to load thumbnail customizations',
                error,
            ),
        )
        .finally(() => {
            for (const type of ['Avatar', 'AvatarHeadShot']) {
                state.savedThumbnailConfigs[type] =
                    state.thumbnailConfigs[type];
            }
            state.thumbnailConfigsLoaded = true;
            savePrefs(prefs);
            if (state.tab === 'thumbnails') renderContent();
        });

    return close;
}

export function init() {
    if (!window.location.pathname.includes('/my/avatar')) return;

    settings.advancedAvatarTabEnabled.then((enabled) => {
        if (!enabled) return;

        observeElement(
            '.left-wrapper .redraw-avatar',
            (redraw) => {
                if (document.querySelector(`.${BUTTON_CLASS}`)) return;

                let opening = false;
                const button = createFoundationButton(
                    ts('avatar.advanced.button'),
                    {
                        classList: [BUTTON_CLASS],
                        onClick: async () => {
                            if (
                                opening ||
                                document.querySelector('.rovalra-advanced-root')
                            )
                                return;
                            opening = true;
                            try {
                                await openAdvancedTab();
                            } finally {
                                opening = false;
                            }
                        },
                    },
                );
                redraw.after(button);
            },
            { multiple: true },
        );
    });
}
