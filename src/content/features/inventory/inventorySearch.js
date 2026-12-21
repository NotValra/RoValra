// Search and filters for the inventory page (roblox.com/users/inventory).
//
// Uses the same inventory request the page already makes (100 items per call),
// loading a category's full list once when a search or filter is first used.
// Creator and price details are fetched in batches, only for the items shown or
// when a filter needs them, and everything is kept in memory for the page.
// Results use the same card markup as Roblox's own grid, so they look the same.
import { ts } from '../../core/locale/i18n.js';
import { settings } from '../../core/settings/getSettings.js';
import { observeElement } from '../../core/observer.js';
import { callRobloxApi, callRobloxApiJson } from '../../core/api.js';
import { getBatchThumbnails } from '../../core/thumbnail/thumbnails.js';
import { getAssets } from '../../core/assets.js';
import { createDropdown } from '../../core/ui/dropdown.js';
import { createStyledInput } from '../../core/ui/catalog/input.js';
import { createPillToggle } from '../../core/ui/general/pillToggle.js';
import { createFoundationButton } from '../../core/ui/buttons.js';
import { getUserIdFromInventoryUrl } from '../../core/idExtractor.js';

const HEADER_SELECTOR = '.current-items .container-header';
const TOOLBAR_ID = 'rovalra-inventory-toolbar';
const SEARCH_ID = 'rovalra-inventory-search';
const RESULTS_CLASS = 'rovalra-inventory-results';
const FILTERING_CLASS = 'rovalra-inventory-filtering';
const PAGE_SIZE = 30;
const DETAILS_BATCH = 100;
const MAX_INVENTORY_PAGES = 100;
// The page's categories (the part of the URL after "#!/") and the asset type
// each one lists. A parent category opens its first sub-category. Categories
// that aren't a plain item list (badges, bundles, places, passes...) are left out.
const ASSET_TYPES_BY_CATEGORY = {
    accessories: 8,
    'accessories/head': 8,
    'accessories/face': 42,
    'accessories/neck': 43,
    'accessories/shoulder': 44,
    'accessories/front': 45,
    'accessories/back': 46,
    'accessories/waist': 47,
    'accessories/gear': 19,
    animations: 24,
    audio: 3,
    'avatar-animations': 53,
    'avatar-animations/run': 53,
    'avatar-animations/walk': 55,
    'avatar-animations/fall': 50,
    'avatar-animations/jump': 52,
    'avatar-animations/idle': 51,
    'avatar-animations/swim': 54,
    'avatar-animations/climb': 48,
    backgrounds: 92,
    bottoms: 66,
    'bottoms/pants': 66,
    'bottoms/shorts': 69,
    'bottoms/skirts': 72,
    'classic-clothing': 2,
    'classic-clothing/classic-t-shirts': 2,
    'classic-clothing/classic-shirts': 11,
    'classic-clothing/classic-pants': 12,
    decals: 13,
    'emote-animations': 61,
    'hair-accessories': 41,
    makeup: 90,
    'makeup/eyes': 90,
    'makeup/lips': 89,
    'makeup/faces': 88,
    'makeup/eyelash-accessory': 77,
    'makeup/eyebrow-accessory': 76,
    meshparts: 40,
    models: 10,
    plugins: 38,
    shoes: 70,
    'shoes/left-shoe': 70,
    'shoes/right-shoe': 71,
    tops: 64,
    'tops/t-shirts': 64,
    'tops/shirts': 65,
    'tops/sweaters': 68,
    'tops/jackets': 67,
    video: 62,
};
// The page opens Accessories when there is no category in the URL.
const DEFAULT_CATEGORY = 'accessories';

const SORT_KEYS = [
    'recent',
    'oldest',
    'nameAsc',
    'nameDesc',
    'priceDesc',
    'priceAsc',
    'serial',
];
const DAY_MS = 24 * 60 * 60 * 1000;

const STATE_LAYER_CLASS =
    'absolute inset-[0] transition-colors group-hover/interactable:bg-[var(--color-state-hover)] group-active/interactable:bg-[var(--color-state-press)] group-disabled/interactable:bg-none';

let current = null; // { userId, assetTypeId }
let toolbar = null;
let applyToken = 0;
let page = 0;
let search = '';
let filters = createEmptyFilters();
let sort = 'recent';

// Cache per user + asset type: promise of items
const inventoryCache = new Map();
const detailsCache = new Map();

function createEmptyFilters() {
    return {
        type: 'any',
        creator: 'any',
        creatorName: '',
        sale: 'any',
        copies: 'any',
        price: { min: null, max: null },
        added: { from: null, to: null },
    };
}

function countActiveFilters() {
    const f = filters;
    return [
        f.type !== 'any',
        f.creator !== 'any',
        Boolean(f.creatorName),
        f.sale !== 'any',
        f.copies !== 'any',
        f.price.min !== null || f.price.max !== null,
        f.added.from !== null || f.added.to !== null,
        sort !== 'recent',
    ].filter(Boolean).length;
}

function isDefaultView() {
    return !search && countActiveFilters() === 0;
}

function debounce(fn, wait) {
    let timer;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), wait);
    };
}

function parseNumber(value) {
    if (value === '' || value == null) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}

function parseDate(value, endOfDay = false) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    if (Number.isNaN(date.getTime())) return null;
    return date.getTime() + (endOfDay ? DAY_MS - 1 : 0);
}

function toDateInputValue(timestamp) {
    const date = new Date(timestamp);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function isInventoryPage() {
    return /^\/users\/(\d+\/)?inventory/i.test(window.location.pathname);
}

// --- Data ---

async function loadInventory(userId, assetTypeId) {
    const key = `${userId}:${assetTypeId}`;
    const cached = inventoryCache.get(key);
    if (cached) return cached;

    const promise = (async () => {
        const items = [];
        let cursor = '';
        for (let i = 0; i < MAX_INVENTORY_PAGES; i++) {
            const query = new URLSearchParams({
                limit: '100',
                sortOrder: 'Desc',
            });
            if (cursor) query.set('cursor', cursor);
            const data = await callRobloxApiJson({
                subdomain: 'inventory',
                endpoint: `/v2/users/${userId}/inventory/${assetTypeId}?${query}`,
            });
            for (const item of data?.data || []) {
                items.push({
                    assetId: item.assetId,
                    name: item.assetName || '',
                    created: Date.parse(item.created) || 0,
                    serialNumber: item.serialNumber ?? null,
                });
            }
            cursor = data?.nextPageCursor;
            if (!cursor) break;
        }
        // Copies of the same item, for the duplicates filter.
        const copies = new Map();
        for (const item of items) {
            copies.set(item.assetId, (copies.get(item.assetId) || 0) + 1);
        }
        for (const item of items) item.copies = copies.get(item.assetId);
        return items;
    })();

    inventoryCache.set(key, promise);
    promise.catch(() => inventoryCache.delete(key));
    return promise;
}

async function loadDetails(assetIds) {
    const missing = [...new Set(assetIds)].filter(
        (id) => !detailsCache.has(id),
    );
    for (let i = 0; i < missing.length; i += DETAILS_BATCH) {
        const batch = missing.slice(i, i + DETAILS_BATCH);
        try {
            const res = await callRobloxApi({
                subdomain: 'catalog',
                endpoint: '/v1/catalog/items/details',
                method: 'POST',
                body: {
                    items: batch.map((id) => ({ itemType: 'Asset', id })),
                },
            });
            const data = res?.ok ? await res.json() : null;
            for (const item of data?.data || []) {
                detailsCache.set(item.id, item);
            }
        } catch (e) {
            console.warn('RoValra: Inventory details failed', e);
        }
        // Items the catalog doesn't return are remembered so they aren't asked again.
        for (const id of batch) {
            if (!detailsCache.has(id)) detailsCache.set(id, null);
        }
    }
}

function getDetails(item) {
    return detailsCache.get(item.assetId);
}

// 'limited' for classic limiteds, 'unique' for Limited U and UGC limiteds,
// matching the two tags Roblox shows on cards.
function getLimitedKind(item) {
    const restrictions = getDetails(item)?.itemRestrictions || [];
    if (restrictions.includes('Limited')) return 'limited';
    if (
        item.serialNumber != null ||
        restrictions.includes('LimitedUnique') ||
        restrictions.includes('Collectible')
    ) {
        return 'unique';
    }
    return null;
}

function isByRoblox(item) {
    const details = getDetails(item);
    return (
        details?.creatorType === 'User' && Number(details.creatorTargetId) === 1
    );
}

// The price Roblox shows on the card: the lowest resale for limiteds, or the
// normal price. null when it can't be bought.
function getPrice(item) {
    const details = getDetails(item);
    if (!details) return null;
    const price = details.lowestPrice ?? details.price;
    if (price == null) return null;
    if (details.priceStatus === 'Off Sale' && details.lowestPrice == null) {
        return null;
    }
    return price;
}

function needsDetails() {
    const f = filters;
    return (
        f.type !== 'any' ||
        f.creator !== 'any' ||
        Boolean(f.creatorName) ||
        f.sale !== 'any' ||
        f.price.min !== null ||
        f.price.max !== null ||
        sort === 'priceAsc' ||
        sort === 'priceDesc'
    );
}

function matchesFilters(item) {
    const f = filters;
    if (search && !item.name.toLowerCase().includes(search)) return false;
    if (f.copies === 'duplicates' && item.copies < 2) return false;
    if (f.added.from !== null && item.created < f.added.from) return false;
    if (f.added.to !== null && item.created > f.added.to) return false;

    if (f.type === 'limited' && !getLimitedKind(item)) return false;
    if (f.type === 'notLimited' && getLimitedKind(item)) return false;
    if (f.creator === 'roblox' && !isByRoblox(item)) return false;
    if (f.creator === 'others' && isByRoblox(item)) return false;
    if (f.creatorName) {
        const name = (getDetails(item)?.creatorName || '').toLowerCase();
        if (!name.includes(f.creatorName)) return false;
    }

    const price = getPrice(item);
    if (f.sale === 'onSale' && !(price > 0)) return false;
    if (f.sale === 'free' && price !== 0) return false;
    if (f.sale === 'offSale' && price !== null) return false;
    if (f.price.min !== null && (price === null || price < f.price.min)) {
        return false;
    }
    if (f.price.max !== null && (price === null || price > f.price.max)) {
        return false;
    }
    return true;
}

function sortItems(items) {
    const list = [...items];
    const byName = (a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    // Items without a value always go last, whichever way the list is sorted.
    const byValue = (getValue, descending) => (a, b) => {
        const av = getValue(a);
        const bv = getValue(b);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return descending ? bv - av : av - bv;
    };
    if (sort === 'oldest') list.reverse();
    else if (sort === 'nameAsc') list.sort(byName);
    else if (sort === 'nameDesc') list.sort((a, b) => byName(b, a));
    else if (sort === 'priceDesc') list.sort(byValue(getPrice, true));
    else if (sort === 'priceAsc') list.sort(byValue(getPrice, false));
    else if (sort === 'serial') {
        list.sort(byValue((item) => item.serialNumber, false));
    }
    return list;
}

// --- Cards, the same markup as Roblox's own grid ---

function getContainer() {
    return document.querySelector('.current-items');
}

function setStatus(text) {
    const status = toolbar?.querySelector('.rovalra-inventory-status-text');
    if (status) status.textContent = text || '';
}

function restoreRobloxView() {
    const container = getContainer();
    container?.classList.remove(FILTERING_CLASS);
    container?.querySelector(`.${RESULTS_CLASS}`)?.remove();
    setStatus('');
}

function creatorUrl(details) {
    if (!details?.creatorTargetId) return null;
    return details.creatorType === 'Group'
        ? `https://www.roblox.com/communities/${details.creatorTargetId}`
        : `https://www.roblox.com/users/${details.creatorTargetId}/profile`;
}

function createPriceLabel(item) {
    const wrap = document.createElement('div');
    wrap.className = 'text-overflow item-card-price';
    const price = getPrice(item);

    if (price > 0) {
        const icon = document.createElement('span');
        icon.className = 'icon-robux-16x16';
        const text = document.createElement('span');
        text.className = 'text-robux-tile';
        text.textContent = price.toLocaleString();
        wrap.append(icon, text);
        return wrap;
    }

    const label = document.createElement('span');
    label.className = 'text-label';
    const text = document.createElement('span');
    text.className = 'text-overflow font-caption-body';
    text.textContent = ts(
        price === 0 ? 'inventorySearch.free' : 'inventorySearch.offSale',
    );
    label.appendChild(text);
    wrap.appendChild(label);
    return wrap;
}

function createCard(item, thumb) {
    const details = getDetails(item);

    const li = document.createElement('li');
    li.className = 'list-item item-card';

    const cardContainer = document.createElement('div');
    cardContainer.className = 'item-card-container';

    const link = document.createElement('a');
    link.className = 'item-card-link';
    link.href = `https://www.roblox.com/catalog/${item.assetId}`;

    const thumbContainer = document.createElement('div');
    thumbContainer.className = 'item-card-thumb-container';

    if (item.serialNumber != null) {
        const serial = document.createElement('div');
        serial.className = 'item-serial-number';
        serial.textContent = `#${item.serialNumber}`;
        thumbContainer.appendChild(serial);
    }

    const thumbSpan = document.createElement('span');
    thumbSpan.className = 'item-card-thumb';
    const thumb2d = document.createElement('span');
    thumb2d.className = 'thumbnail-2d-container';
    const img = document.createElement('img');
    img.alt = '';
    if (thumb?.state === 'Completed' && thumb.imageUrl) {
        img.src = thumb.imageUrl;
    } else {
        thumb2d.classList.add('shimmer');
    }
    thumb2d.appendChild(img);
    thumbSpan.appendChild(thumb2d);
    thumbContainer.appendChild(thumbSpan);

    const limitedKind = getLimitedKind(item);
    if (limitedKind) {
        const tag = document.createElement('span');
        tag.className = `restriction-icon ${
            limitedKind === 'limited'
                ? 'icon-limited-label'
                : 'icon-limited-unique-label'
        }`;
        thumbContainer.appendChild(tag);
    }

    const nameWrap = document.createElement('div');
    nameWrap.className = 'item-card-name';
    nameWrap.title = item.name;
    const name = document.createElement('span');
    name.textContent = item.name;
    nameWrap.appendChild(name);

    link.append(thumbContainer, nameWrap);
    cardContainer.appendChild(link);

    if (details?.creatorName) {
        const creator = document.createElement('div');
        creator.className = 'text-overflow item-card-label';
        const by = document.createElement('span');
        by.textContent = ts('inventorySearch.by');
        const creatorLink = document.createElement('a');
        creatorLink.className = 'creator-name text-overflow text-link';
        creatorLink.textContent = details.creatorName;
        const href = creatorUrl(details);
        if (href) creatorLink.href = href;
        creator.append(by, ' ', creatorLink);
        cardContainer.appendChild(creator);
    }

    cardContainer.appendChild(createPriceLabel(item));
    li.appendChild(cardContainer);
    return li;
}

function createPager(totalPages, onChange) {
    const holder = document.createElement('div');
    holder.className = 'pager-holder';
    const ul = document.createElement('ul');
    ul.className = 'pager';

    // Same classes as Roblox's own pager buttons, so they look identical.
    const makeButton = (direction, disabled, target) => {
        const li = document.createElement('li');
        li.className = direction === 'left' ? 'pager-prev' : 'pager-next';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = disabled
            ? 'foundation-web-icon-button opacity-[0.5] relative flex items-center justify-center padding-none stroke-none select-none size-800 radius-medium bg-action-link'
            : 'foundation-web-icon-button relative clip group/interactable focus-visible:outline-focus disabled:outline-none cursor-pointer relative flex items-center justify-center padding-none stroke-none select-none size-800 radius-medium bg-action-link';
        button.disabled = disabled;
        button.setAttribute(
            'aria-label',
            ts(
                direction === 'left'
                    ? 'inventorySearch.previousPage'
                    : 'inventorySearch.nextPage',
            ),
        );
        const stateLayer = document.createElement('div');
        stateLayer.setAttribute('aria-hidden', 'true');
        stateLayer.className = STATE_LAYER_CLASS;
        const icon = document.createElement('span');
        icon.className = `icon icon-regular-chevron-large-${direction} size-500 content-emphasis`;
        button.append(stateLayer, icon);
        if (!disabled) button.addEventListener('click', () => onChange(target));
        li.appendChild(button);
        return li;
    };

    const label = document.createElement('li');
    const labelText = document.createElement('span');
    labelText.textContent = ts('inventorySearch.page', { page: page + 1 });
    label.appendChild(labelText);

    ul.append(
        makeButton('left', page === 0, page - 1),
        label,
        makeButton('right', page >= totalPages - 1, page + 1),
    );
    holder.appendChild(ul);
    return holder;
}

function createEmptyState() {
    const empty = document.createElement('div');
    empty.className = 'rovalra-inventory-empty';
    const icon = document.createElement('icon');
    icon.setAttribute('material', '');
    icon.setAttribute('size', '48px');
    icon.className = 'content-muted';
    icon.textContent = 'search_off';
    const title = document.createElement('div');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = ts('inventorySearch.noResults');
    const hint = document.createElement('div');
    hint.className = 'text-body-medium content-default';
    hint.textContent = ts('inventorySearch.noResultsHint');
    const clear = createFoundationButton(ts('inventorySearch.clearAll'), {
        size: 'large',
        onClick: clearAll,
    });
    empty.append(icon, title, hint, clear);
    return empty;
}

async function renderResults(results, token) {
    const container = getContainer();
    if (!container) return;

    const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
    page = Math.min(page, totalPages - 1);
    const pageItems = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    const ids = pageItems.map((i) => i.assetId);
    const [thumbs] = await Promise.all([
        ids.length
            ? getBatchThumbnails([...new Set(ids)], 'Asset', '150x150').catch(
                  () => [],
              )
            : [],
        loadDetails(ids),
    ]);
    if (token !== applyToken) return;
    const thumbMap = new Map(thumbs.map((th) => [Number(th.targetId), th]));

    const resultsEl = document.createElement('div');
    resultsEl.className = RESULTS_CLASS;

    if (results.length === 0) {
        resultsEl.appendChild(createEmptyState());
    } else {
        const ul = document.createElement('ul');
        ul.className = 'hlist item-cards item-cards-embed';
        for (const item of pageItems) {
            ul.appendChild(createCard(item, thumbMap.get(item.assetId)));
        }
        resultsEl.appendChild(ul);
        if (totalPages > 1) {
            resultsEl.appendChild(
                createPager(totalPages, (next) => {
                    page = next;
                    apply({ keepPage: true });
                    toolbar?.scrollIntoView({ block: 'nearest' });
                }),
            );
        }
    }

    container.querySelector(`.${RESULTS_CLASS}`)?.remove();
    container.classList.add(FILTERING_CLASS);
    const header = container.querySelector('.container-header');
    (toolbar?.isConnected ? toolbar : header)?.after(resultsEl);
}

async function apply({ keepPage = false } = {}) {
    const token = ++applyToken;
    if (!keepPage) page = 0;
    updateToolbar();

    if (!current || isDefaultView()) {
        restoreRobloxView();
        return;
    }

    setStatus(ts('inventorySearch.loading'));
    let items;
    try {
        items = await loadInventory(current.userId, current.assetTypeId);
    } catch (e) {
        console.error('RoValra: Inventory search failed to load items', e);
        if (token === applyToken) setStatus(ts('inventorySearch.loadFailed'));
        return;
    }
    if (token !== applyToken) return;

    // Only items that pass the cheap checks need their details looked up.
    let candidates = items;
    if (search) {
        candidates = candidates.filter((i) =>
            i.name.toLowerCase().includes(search),
        );
    }
    if (
        needsDetails() &&
        candidates.some((i) => !detailsCache.has(i.assetId))
    ) {
        setStatus(ts('inventorySearch.checkingItems'));
        await loadDetails(candidates.map((i) => i.assetId));
        if (token !== applyToken) return;
    }

    const results = sortItems(candidates.filter(matchesFilters));
    setStatus(
        ts('inventorySearch.count', {
            count: results.length.toLocaleString(),
            total: items.length.toLocaleString(),
        }),
    );
    await renderResults(results, token);
}

function clearAll() {
    search = '';
    filters = createEmptyFilters();
    sort = 'recent';
    const input = document.getElementById(SEARCH_ID);
    if (input) input.value = '';
    apply();
}

// --- Filters panel, laid out like the friend request filters ---

function createSectionTitle(text) {
    const title = document.createElement('div');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = text;
    return title;
}

function createPillSection(titleKey, options, value, onChange) {
    const section = document.createElement('div');
    section.className = 'rovalra-inventory-filters-section';
    section.append(
        createSectionTitle(ts(titleKey)),
        createPillToggle({
            options: options.map(([optionValue, key]) => ({
                value: optionValue,
                text: ts(key),
            })),
            initialValue: value,
            onChange,
        }),
    );
    return section;
}

function createTextField(id, labelText, value, type, onInput) {
    const { container, input, label } = createStyledInput({
        id,
        label: labelText,
        value: value ?? '',
    });
    input.type = type;
    if (type === 'number') {
        input.min = '0';
        input.inputMode = 'numeric';
        input.addEventListener('keydown', (e) => {
            if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault();
        });
    }
    if (type === 'date') {
        // Date inputs always show their format, so the label stays raised.
        const keepRaised = () => label.classList.add('MuiInputLabel-shrink');
        keepRaised();
        for (const event of ['focus', 'blur', 'input']) {
            input.addEventListener(event, keepRaised);
        }
    }
    input.addEventListener('input', () => onInput(input.value));
    return container;
}

function createFiltersPanel(onApply) {
    let draft = structuredClone(filters);
    let draftSort = sort;
    let destroySort = null;

    const panel = document.createElement('div');
    panel.className =
        'rovalra-inventory-filters-panel foundation-web-menu bg-surface-100 stroke-standard stroke-default shadow-transient-high radius-large';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', ts('inventorySearch.title'));
    panel.addEventListener('click', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'rovalra-inventory-filters-header';
    const logo = document.createElement('img');
    logo.src = getAssets().rovalraIcon;
    logo.dataset.rovalraAsset = 'rovalraIcon';
    logo.alt = '';
    logo.width = 24;
    logo.height = 24;
    const title = document.createElement('span');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = ts('inventorySearch.title');
    header.append(logo, title);

    const body = document.createElement('div');
    body.className = 'rovalra-inventory-filters-body';

    const actions = document.createElement('div');
    actions.className = 'rovalra-inventory-filters-actions';
    const error = document.createElement('span');
    error.className = 'rovalra-inventory-filters-error text-body-medium';
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.className = 'btn-secondary-md btn-min-width';
    resetButton.textContent = ts('inventorySearch.reset');
    const applyButton = document.createElement('button');
    applyButton.type = 'button';
    applyButton.className = 'btn-cta-md btn-min-width';
    applyButton.textContent = ts('inventorySearch.apply');
    actions.append(error, resetButton, applyButton);

    const validate = () => {
        const { min, max } = draft.price;
        const priceError = min !== null && max !== null && min > max;
        const { from, to } = draft.added;
        const dateError = from !== null && to !== null && from > to;
        error.textContent = priceError
            ? ts('inventorySearch.priceError')
            : dateError
              ? ts('inventorySearch.dateError')
              : '';
        applyButton.disabled = priceError || dateError;
    };

    const renderBody = () => {
        destroySort?.();
        const sortDropdown = createDropdown({
            items: SORT_KEYS.map((key) => ({
                value: key,
                label: ts(`inventorySearch.sort.${key}`),
            })),
            initialValue: draftSort,
            onValueChange: (value) => {
                draftSort = value;
            },
        });
        destroySort = sortDropdown.destroy;
        const sortSection = document.createElement('div');
        sortSection.className = 'rovalra-inventory-filters-section';
        sortSection.append(
            createSectionTitle(ts('inventorySearch.sortTitle')),
            sortDropdown.element,
        );

        const left = document.createElement('div');
        left.className = 'rovalra-inventory-filters-column';
        left.append(
            sortSection,
            createPillSection(
                'inventorySearch.typeTitle',
                [
                    ['any', 'inventorySearch.any'],
                    ['limited', 'inventorySearch.limited'],
                    ['notLimited', 'inventorySearch.notLimited'],
                ],
                draft.type,
                (value) => (draft.type = value),
            ),
            createPillSection(
                'inventorySearch.saleTitle',
                [
                    ['any', 'inventorySearch.any'],
                    ['onSale', 'inventorySearch.onSale'],
                    ['free', 'inventorySearch.free'],
                    ['offSale', 'inventorySearch.offSale'],
                ],
                draft.sale,
                (value) => (draft.sale = value),
            ),
            createPillSection(
                'inventorySearch.copiesTitle',
                [
                    ['any', 'inventorySearch.any'],
                    ['duplicates', 'inventorySearch.duplicates'],
                ],
                draft.copies,
                (value) => (draft.copies = value),
            ),
        );

        const creatorSection = document.createElement('div');
        creatorSection.className = 'rovalra-inventory-filters-section';
        creatorSection.append(
            createSectionTitle(ts('inventorySearch.creatorTitle')),
            createPillToggle({
                options: [
                    ['any', 'inventorySearch.any'],
                    ['roblox', 'inventorySearch.roblox'],
                    ['others', 'inventorySearch.others'],
                ].map(([value, key]) => ({ value, text: ts(key) })),
                initialValue: draft.creator,
                onChange: (value) => (draft.creator = value),
            }),
            createTextField(
                'rovalra-inventory-filter-creator',
                ts('inventorySearch.creatorName'),
                draft.creatorName,
                'text',
                (value) => (draft.creatorName = value.trim().toLowerCase()),
            ),
        );

        const priceInputs = document.createElement('div');
        priceInputs.className = 'rovalra-inventory-filters-inputs';
        for (const field of ['min', 'max']) {
            priceInputs.appendChild(
                createTextField(
                    `rovalra-inventory-filter-price-${field}`,
                    ts(`inventorySearch.${field}`),
                    draft.price[field],
                    'number',
                    (value) => {
                        draft.price[field] = parseNumber(value);
                        validate();
                    },
                ),
            );
        }
        const priceSection = document.createElement('div');
        priceSection.className = 'rovalra-inventory-filters-section';
        priceSection.append(
            createSectionTitle(ts('inventorySearch.priceTitle')),
            priceInputs,
        );

        const dateInputs = document.createElement('div');
        dateInputs.className = 'rovalra-inventory-filters-inputs';
        dateInputs.append(
            createTextField(
                'rovalra-inventory-filter-from',
                ts('inventorySearch.from'),
                draft.added.from === null
                    ? null
                    : toDateInputValue(draft.added.from),
                'date',
                (value) => {
                    draft.added.from = parseDate(value);
                    validate();
                },
            ),
            createTextField(
                'rovalra-inventory-filter-to',
                ts('inventorySearch.to'),
                draft.added.to === null
                    ? null
                    : toDateInputValue(draft.added.to),
                'date',
                (value) => {
                    draft.added.to = parseDate(value, true);
                    validate();
                },
            ),
        );
        const dateSection = document.createElement('div');
        dateSection.className = 'rovalra-inventory-filters-section';
        dateSection.append(
            createSectionTitle(ts('inventorySearch.addedTitle')),
            dateInputs,
        );

        const right = document.createElement('div');
        right.className = 'rovalra-inventory-filters-column';
        right.append(creatorSection, priceSection, dateSection);

        body.replaceChildren(left, right);
        validate();
    };

    resetButton.addEventListener('click', () => {
        draft = createEmptyFilters();
        draftSort = 'recent';
        renderBody();
    });
    applyButton.addEventListener('click', () => {
        if (!applyButton.disabled) onApply(structuredClone(draft), draftSort);
    });

    renderBody();
    panel.append(header, body, actions);
    panel.rovalraDestroy = () => destroySort?.();
    return panel;
}

// --- Toolbar ---

function updateToolbar() {
    if (!toolbar) return;
    const count = countActiveFilters();
    const toggle = toolbar.querySelector('.rovalra-inventory-filters-toggle');
    const badge = toolbar.querySelector('.rovalra-inventory-filters-count');
    toggle?.classList.toggle('rovalra-active', count > 0);
    if (badge) {
        badge.hidden = count === 0;
        badge.textContent = String(count);
    }
    toggle?.setAttribute(
        'aria-label',
        count > 0
            ? ts('inventorySearch.filtersActive', { count })
            : ts('inventorySearch.filters'),
    );
    const clear = toolbar.querySelector('.rovalra-inventory-clear');
    if (clear) clear.hidden = isDefaultView();
    const searchClear = toolbar.querySelector(
        '.rovalra-inventory-search-clear',
    );
    if (searchClear) searchClear.hidden = !search;
}

function createSearchBox() {
    const box = document.createElement('label');
    box.className =
        'rovalra-inventory-search flex items-center gap-small stroke-standard stroke-default radius-medium height-1000 padding-x-medium content-default';

    const icon = document.createElement('icon');
    icon.setAttribute('material', '');
    icon.setAttribute('size', '20px');
    icon.className = 'content-muted';
    icon.textContent = 'search';

    const input = document.createElement('input');
    input.id = SEARCH_ID;
    input.type = 'search';
    input.className = 'text-body-medium content-emphasis';
    input.placeholder = ts('inventorySearch.placeholder');
    input.setAttribute('aria-label', input.placeholder);
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = search;

    const run = debounce(() => apply(), 200);
    input.addEventListener('input', () => {
        search = input.value.trim().toLowerCase();
        updateToolbar();
        run();
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && input.value) {
            e.preventDefault();
            input.value = '';
            search = '';
            apply();
        }
    });

    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'rovalra-inventory-search-clear content-muted';
    clear.setAttribute('aria-label', ts('inventorySearch.clearSearch'));
    clear.hidden = !search;
    const clearIcon = document.createElement('icon');
    clearIcon.setAttribute('material', '');
    clearIcon.setAttribute('size', '18px');
    clearIcon.textContent = 'close';
    clear.appendChild(clearIcon);
    clear.addEventListener('click', (e) => {
        e.preventDefault();
        input.value = '';
        search = '';
        apply();
        input.focus();
    });

    box.append(icon, input, clear);
    return box;
}

function createFiltersButton() {
    const wrapper = document.createElement('div');
    wrapper.className = 'rovalra-inventory-filters';

    const toggle = createFoundationButton(ts('inventorySearch.filters'), {
        size: 'large',
        classList: ['rovalra-inventory-filters-toggle'],
    });
    toggle.setAttribute('aria-haspopup', 'dialog');
    toggle.setAttribute('aria-expanded', 'false');
    const content = toggle.querySelector('span');
    const icon = document.createElement('icon');
    icon.setAttribute('material', '');
    icon.setAttribute('size', '18px');
    icon.textContent = 'tune';
    const badge = document.createElement('span');
    badge.className = 'rovalra-inventory-filters-count';
    badge.hidden = true;
    content.prepend(icon);
    content.appendChild(badge);

    let panel = null;
    const closePanel = () => {
        panel?.rovalraDestroy?.();
        panel?.remove();
        panel = null;
        toggle.setAttribute('aria-expanded', 'false');
    };

    toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (panel) {
            closePanel();
            return;
        }
        panel = createFiltersPanel((nextFilters, nextSort) => {
            filters = nextFilters;
            sort = nextSort;
            closePanel();
            apply();
        });
        toggle.setAttribute('aria-expanded', 'true');
        wrapper.appendChild(panel);
    });

    const onDocumentClick = (e) => {
        if (!wrapper.isConnected) {
            document.removeEventListener('click', onDocumentClick);
            document.removeEventListener('keydown', onKeydown);
            return;
        }
        if (panel && !wrapper.contains(e.target)) closePanel();
    };
    const onKeydown = (e) => {
        if (e.key === 'Escape' && panel) {
            closePanel();
            toggle.focus();
        }
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onKeydown);

    wrapper.appendChild(toggle);
    return wrapper;
}

function buildToolbar() {
    const wrap = document.createElement('div');
    wrap.id = TOOLBAR_ID;

    const row = document.createElement('div');
    row.className = 'rovalra-inventory-toolbar-row';
    row.append(createSearchBox(), createFiltersButton());

    const status = document.createElement('div');
    status.className = 'rovalra-inventory-status text-body-small content-muted';
    status.setAttribute('aria-live', 'polite');
    const statusText = document.createElement('span');
    statusText.className = 'rovalra-inventory-status-text';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'rovalra-inventory-clear text-link';
    clear.textContent = ts('inventorySearch.clearAll');
    clear.hidden = true;
    clear.addEventListener('click', clearAll);
    status.append(statusText, clear);

    wrap.append(row, status);
    return wrap;
}

function teardown() {
    applyToken++;
    page = 0;
    restoreRobloxView();
    document.getElementById(TOOLBAR_ID)?.remove();
    toolbar = null;
}

function mount() {
    if (!current) return;
    const header = document.querySelector(HEADER_SELECTOR);
    if (!header || document.getElementById(TOOLBAR_ID)) return;

    toolbar = buildToolbar();
    header.after(toolbar);
    // Search and filters carry over between categories.
    if (!isDefaultView()) apply();
    else updateToolbar();
}

// Whose inventory and which category is open, from the URL. Your own inventory
// (/users/inventory) has no id in the URL, so the signed-in account is used.
function readCategory() {
    const userId =
        getUserIdFromInventoryUrl() ||
        document.querySelector('meta[name="user-data"]')?.dataset.userid ||
        null;
    const category =
        window.location.hash.replace(/^#!?\/?/, '').replace(/\/$/, '') ||
        DEFAULT_CATEGORY;
    const assetTypeId = ASSET_TYPES_BY_CATEGORY[category.toLowerCase()];
    return userId && assetTypeId ? { userId, assetTypeId } : null;
}

function updateCategory() {
    const next = readCategory();
    if (
        next?.userId === current?.userId &&
        next?.assetTypeId === current?.assetTypeId
    ) {
        return;
    }
    teardown();
    current = next;
    mount();
}

export async function init() {
    if (!isInventoryPage()) return;
    if (!(await settings.inventorySearchEnabled)) return;

    current = readCategory();
    window.addEventListener('hashchange', updateCategory);
    // The header is rebuilt when the page shows a category, so add the toolbar
    // back whenever it appears.
    observeElement(HEADER_SELECTOR, () => mount(), { multiple: true });
}
