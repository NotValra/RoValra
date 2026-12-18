import {
    observeAttributes,
    observeChildren,
    observeElement,
    observeResize,
} from '../../core/observer.js';
import { getAssets } from '../../core/assets.js';
import { t } from '../../core/locale/i18n.js';
import { settings } from '../../core/settings/getSettings.js';
import { handleSaveSettings } from '../../core/settings/handlesettings.js';
import { createButton } from '../../core/ui/buttons.js';
import { createOverlay } from '../../core/ui/overlay.js';
import { createScrollButtons } from '../../core/ui/general/scrollButtons.js';

const ORDER_STORAGE_KEY = 'rovalra_home_layout_order';
const CATEGORIES_STORAGE_KEY = 'rovalra_home_layout_categories';
const HIDDEN_STORAGE_KEY = 'rovalra_home_layout_hidden';
const COLLAPSED_STORAGE_KEY = 'rovalra_home_layout_collapsed';
const SHUFFLE_STORAGE_KEY = 'rovalra_home_layout_shuffle';
const ORDER_SESSION_KEY = 'rovalra_homeLayoutOrder';
const HIDDEN_SESSION_KEY = 'rovalra_homeLayoutHidden';
const SHUFFLE_SESSION_KEY = 'rovalra_homeLayoutShuffle';
const HOLD_THRESHOLD = 200;
const MOVE_THRESHOLD = 5;
const FRIEND_CAROUSEL_TOPIC_ID = 600000000;
const FRIEND_CAROUSEL_TREATMENT_TYPE = 'FriendCarousel';
const CONTINUE_TOPIC_ID = 100000003;
const RECOMMENDED_FOR_YOU_TOPIC_ID = 100000000;
const UNDERRATED_GAMES_TOPIC_ID = 10000013058;
const STANDOUT_GAMES_TOPIC_ID = 100000008;
const FAVORITES_TOPIC_ID = 100000001;
const SHUFFLE_TOPIC_IDS = new Set([
    RECOMMENDED_FOR_YOU_TOPIC_ID,
    UNDERRATED_GAMES_TOPIC_ID,
    STANDOUT_GAMES_TOPIC_ID,
    FAVORITES_TOPIC_ID,
]);
const ACCURATE_CONTINUE_STORAGE_KEY = 'AccurateContinueEnabled';
const CATEGORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const LAST_SEEN_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000;

const GRID_SECTION_SELECTOR = '[data-testid="home-page-game-grid"]';
const GRID_SELECTOR = '[data-testid="game-grid"]';
const GRID_TITLE_SELECTOR = '[data-testid="text-icon-row-text"]';
const ROW_SECTION_CLASS = 'rovalra-home-layout-row-section';
const ROW_COLLAPSED_CLASS = 'rovalra-home-layout-row-collapsed';
const ROW_ARROWS_CLASS = 'rovalra-home-layout-row-arrows';
const ROW_ARROW_CLASS = 'rovalra-home-layout-row-arrow';
const ROW_ARROW_DISABLED_CLASS = 'rovalra-btn-disabled';

const DEFAULT_LOCALE = {
    untitled: 'Untitled',
    empty: 'Open or refresh Home once so RoValra can learn the current categories.',
    reset: 'Reset to default',
    save: 'Save',
    overlayTitle: 'Home Layout',
    button: 'Layout',
    edit: 'Edit',
    settingsTitle: 'Category Settings',
    accurateContinue: 'Accurate Continue',
    accurateContinueDescription:
        'Sort Continue by when you last played each game.',
    collapseRow: 'Collapse to one row',
    collapseRowDescription:
        'Show one row of games with left and right scroll buttons.',
    shuffle: 'Shuffle',
    shuffleDescription: 'Randomly reorder this section each time Home loads.',
    enable: 'Enable',
    disable: 'Disable',
    scrollLeft: 'Scroll left',
    scrollRight: 'Scroll right',
    show: 'Show',
    hide: 'Hide',
};

let categories = [];
let savedOrder = [];
let hiddenCategoryKeys = [];
let collapsedCategoryKeys = [];
let shuffledCategoryKeys = [];
let initialized = false;
let observersInitialized = false;
let homeLayoutButtonEnabled = true;
let locale = { ...DEFAULT_LOCALE };
let dropIndicator = null;
const observedSections = new WeakSet();
const observedGrids = new WeakSet();
const observedSectionAttributes = new WeakSet();
const observedGridAttributes = new WeakSet();
const scheduledSections = new WeakSet();
let dragState = {
    active: false,
    element: null,
    list: null,
    clone: null,
    startX: 0,
    startY: 0,
    offsetX: 0,
    offsetY: 0,
    holdTimer: null,
};

function publishHomeLayoutState(
    order = savedOrder,
    hiddenKeys = hiddenCategoryKeys,
    shuffleKeys = shuffledCategoryKeys,
) {
    const normalizedOrder = Array.isArray(order) ? order.map(String) : [];
    const normalizedHiddenKeys = Array.isArray(hiddenKeys)
        ? hiddenKeys.map(String)
        : [];
    const normalizedShuffleKeys = Array.isArray(shuffleKeys)
        ? shuffleKeys.map(String)
        : [];
    savedOrder = normalizedOrder;
    hiddenCategoryKeys = normalizedHiddenKeys;
    shuffledCategoryKeys = normalizedShuffleKeys;

    try {
        sessionStorage.setItem(
            ORDER_SESSION_KEY,
            JSON.stringify(normalizedOrder),
        );
        sessionStorage.setItem(
            HIDDEN_SESSION_KEY,
            JSON.stringify(normalizedHiddenKeys),
        );
        sessionStorage.setItem(
            SHUFFLE_SESSION_KEY,
            JSON.stringify(normalizedShuffleKeys),
        );
    } catch {}

    document.dispatchEvent(
        new CustomEvent('rovalra-home-layout', {
            detail: {
                order: normalizedOrder,
                hidden: normalizedHiddenKeys,
                shuffle: normalizedShuffleKeys,
            },
        }),
    );
}

async function loadLocale() {
    try {
        const translateOrDefault = async (key, fallback) => {
            const value = await t(key);
            return value === key ? fallback : value;
        };

        locale = {
            untitled: await t('homeLayout.untitled'),
            empty: await t('homeLayout.empty'),
            reset: await t('homeLayout.reset'),
            save: await t('homeLayout.save'),
            overlayTitle: await t('homeLayout.overlayTitle'),
            button: await t('homeLayout.button'),
            edit: await t('homeLayout.edit'),
            settingsTitle: await t('homeLayout.settingsTitle'),
            accurateContinue: await translateOrDefault(
                'homeLayout.accurateContinue',
                DEFAULT_LOCALE.accurateContinue,
            ),
            accurateContinueDescription: await translateOrDefault(
                'homeLayout.accurateContinueDescription',
                DEFAULT_LOCALE.accurateContinueDescription,
            ),
            collapseRow: await translateOrDefault(
                'homeLayout.collapseRow',
                DEFAULT_LOCALE.collapseRow,
            ),
            collapseRowDescription: await translateOrDefault(
                'homeLayout.collapseRowDescription',
                DEFAULT_LOCALE.collapseRowDescription,
            ),
            shuffle: await translateOrDefault(
                'homeLayout.shuffle',
                DEFAULT_LOCALE.shuffle,
            ),
            shuffleDescription: await translateOrDefault(
                'homeLayout.shuffleDescription',
                DEFAULT_LOCALE.shuffleDescription,
            ),
            scrollLeft: await translateOrDefault(
                'homeLayout.scrollLeft',
                DEFAULT_LOCALE.scrollLeft,
            ),
            scrollRight: await translateOrDefault(
                'homeLayout.scrollRight',
                DEFAULT_LOCALE.scrollRight,
            ),
            enable: await translateOrDefault(
                'homeLayout.enable',
                DEFAULT_LOCALE.enable,
            ),
            disable: await translateOrDefault(
                'homeLayout.disable',
                DEFAULT_LOCALE.disable,
            ),
            show: await t('homeLayout.show'),
            hide: await t('homeLayout.hide'),
        };
    } catch {
        locale = { ...DEFAULT_LOCALE };
    }
}

function mergeMissingKeysIntoSavedOrder(newCategories) {
    if (!savedOrder.length || !Array.isArray(newCategories)) return false;

    const incomingKeys = [];
    const seenKeys = new Set();

    for (const category of newCategories) {
        if (!category?.key) continue;

        const key = String(category.key);
        if (seenKeys.has(key)) continue;

        incomingKeys.push(key);
        seenKeys.add(key);
    }

    const nextOrder = [...savedOrder];
    let changed = false;

    incomingKeys.forEach((key, index) => {
        if (nextOrder.includes(key)) return;

        const nextKnownKey = incomingKeys
            .slice(index + 1)
            .find((incomingKey) => nextOrder.includes(incomingKey));
        const insertionIndex = nextKnownKey
            ? nextOrder.indexOf(nextKnownKey)
            : -1;

        if (insertionIndex === -1) {
            nextOrder.push(key);
        } else {
            nextOrder.splice(insertionIndex, 0, key);
        }

        changed = true;
    });

    if (!changed) return false;

    publishHomeLayoutState(nextOrder);
    return true;
}

function createNormalizedCategory(category) {
    if (!category?.key) return null;

    return {
        key: String(category.key),
        topic: category.topic || locale.untitled,
        label: category.label || '',
        topicId: category.topicId ?? null,
        treatmentType: category.treatmentType || '',
        firstUniverseId: Number.isFinite(category.firstUniverseId)
            ? category.firstUniverseId
            : null,
        lastSeen: Number.isFinite(category.lastSeen)
            ? category.lastSeen
            : Date.now(),
    };
}

function isFriendCarouselCategory(category) {
    return (
        category?.topicId === FRIEND_CAROUSEL_TOPIC_ID &&
        category?.treatmentType === FRIEND_CAROUSEL_TREATMENT_TYPE
    );
}

function isContinueCategory(category) {
    return (
        category?.topicId === CONTINUE_TOPIC_ID &&
        category?.treatmentType !== 'Sdui'
    );
}

function normalizeCollapsedCategoryKeys(keys) {
    if (!Array.isArray(keys)) return [];
    return [...new Set(keys.map(String).filter(Boolean))];
}

function saveCollapsedCategoryKeys(nextKeys, onSaved) {
    const normalizedCollapsedKeys = normalizeCollapsedCategoryKeys(nextKeys);

    chrome.storage.local.set(
        { [COLLAPSED_STORAGE_KEY]: normalizedCollapsedKeys },
        () => {
            collapsedCategoryKeys = normalizedCollapsedKeys;
            applyCollapsedCategories();
            if (typeof onSaved === 'function') onSaved();
        },
    );
}

function normalizeShuffleCategoryKeys(keys) {
    if (!Array.isArray(keys)) return [];
    return [...new Set(keys.map(String).filter(Boolean))];
}

function saveShuffleCategoryKeys(nextKeys, onSaved) {
    const normalizedShuffleKeys = normalizeShuffleCategoryKeys(nextKeys);

    chrome.storage.local.set(
        { [SHUFFLE_STORAGE_KEY]: normalizedShuffleKeys },
        () => {
            shuffledCategoryKeys = normalizedShuffleKeys;
            publishHomeLayoutState();
            if (typeof onSaved === 'function') onSaved();
        },
    );
}

function getCategoryLabel(category) {
    return category?.label || category?.topic || locale.untitled;
}

function getSectionTitle(section) {
    return (
        section?.querySelector(GRID_TITLE_SELECTOR)?.textContent?.trim() || ''
    );
}

function getSectionFirstUniverseId(section) {
    const tile = section?.querySelector('[data-testid="wide-game-tile"]');
    if (!tile) return null;

    if (/^\d+$/.test(tile.id || '')) return Number(tile.id);

    const href = tile.querySelector('a')?.getAttribute('href') || '';
    const match = href.match(/[?&]universeId=(\d+)/);
    return match ? Number(match[1]) : null;
}

function isRecommendedForYouCategory(category) {
    const key = String(category?.key || '');
    const baseKey = `topicId:${RECOMMENDED_FOR_YOU_TOPIC_ID}`;
    if (key === baseKey || key.startsWith(`${baseKey}#`)) return true;
    if (Number(category?.topicId) === RECOMMENDED_FOR_YOU_TOPIC_ID) return true;
    return String(category?.topic || '').trim() === 'Recommended For You';
}

function canShuffleCategory(category) {
    return SHUFFLE_TOPIC_IDS.has(Number(category?.topicId));
}

// Duplicate rows (two Recommended For You sections) share a title, so match
// sections to categories by their first game id when possible and fall back to
// title occurrence order.
function buildSectionCategoryMap() {
    const map = new Map();
    const sections = [...document.querySelectorAll(GRID_SECTION_SELECTOR)];
    const unclaimed = new Set(sections);

    const takeSection = (category, section) => {
        map.set(section, category);
        unclaimed.delete(section);
    };

    const unmatched = [];
    for (const category of categories) {
        const firstUniverseId = Number.isFinite(category?.firstUniverseId)
            ? category.firstUniverseId
            : null;
        const section = firstUniverseId
            ? [...unclaimed].find(
                  (candidate) =>
                      getSectionFirstUniverseId(candidate) === firstUniverseId,
              )
            : null;

        if (section) {
            takeSection(category, section);
        } else {
            unmatched.push(category);
        }
    }

    const sectionsByTitle = new Map();
    for (const section of unclaimed) {
        const title = getSectionTitle(section);
        if (!title) continue;
        if (!sectionsByTitle.has(title)) sectionsByTitle.set(title, []);
        sectionsByTitle.get(title).push(section);
    }

    for (const category of unmatched) {
        const title = String(category.topic || '').trim();
        const section = sectionsByTitle.get(title)?.shift();
        if (section) takeSection(category, section);
    }

    return map;
}

function getSectionsForCategory(category) {
    const map = buildSectionCategoryMap();
    return [...map.entries()]
        .filter(([, mapped]) => mapped.key === category.key)
        .map(([section]) => section);
}

function getSectionCategory(section) {
    const mapped = buildSectionCategoryMap().get(section);
    if (mapped) return mapped;

    const title = getSectionTitle(section);
    if (!title) return null;

    return (
        categories.find(
            (category) => String(category.topic || '').trim() === title,
        ) || null
    );
}

function categorySupportsRowCollapse(category) {
    if (isRecommendedForYouCategory(category)) return true;
    return getSectionsForCategory(category).length > 0;
}

function isCategoryCollapsed(category) {
    return collapsedCategoryKeys.includes(String(category?.key));
}

function isSectionCollapsed(section) {
    const category = getSectionCategory(section);
    return Boolean(category && isCategoryCollapsed(category));
}

function getSectionGrid(section) {
    return section?.querySelector(GRID_SELECTOR) || null;
}

function setRowArrowLabel(arrow, label) {
    arrow.setAttribute('aria-label', label);
    arrow.title = label;
}

function syncGridMetrics(grid) {
    const computed = getComputedStyle(grid);
    const count = Math.max(
        1,
        parseInt(computed.getPropertyValue('--items-per-row').trim(), 10) || 5,
    );
    const columnGap =
        computed.columnGap && computed.columnGap !== 'normal'
            ? computed.columnGap
            : '16px';

    grid.style.setProperty('--rovalra-hl-count', String(count));
    grid.style.setProperty('--rovalra-hl-gap', columnGap);
}

// Pin the row to the tile's resting height so Roblox's hover expansion
// (padding, extra metadata) paints over the row instead of resizing it.
function syncRowHeight(grid, collapsed) {
    if (!collapsed) {
        grid.style.removeProperty('--rovalra-hl-row-height');
        return;
    }

    const tile = grid.querySelector('[data-testid="wide-game-tile"]');
    if (
        !tile ||
        tile.matches(':hover') ||
        tile.classList.contains('focused') ||
        tile.getAnimations().length > 0
    ) {
        return;
    }

    const height = tile.getBoundingClientRect().height;
    if (height > 0) {
        grid.style.setProperty('--rovalra-hl-row-height', `${height}px`);
    }
}

function positionRowArrows(section, grid) {
    const gridRect = grid.getBoundingClientRect();
    const sectionRect = section.getBoundingClientRect();
    const computed = getComputedStyle(grid);
    const paddingTop = parseFloat(computed.paddingTop) || 0;
    const paddingBottom = parseFloat(computed.paddingBottom) || 0;
    const rowHeight =
        parseFloat(grid.style.getPropertyValue('--rovalra-hl-row-height')) ||
        gridRect.height - paddingTop - paddingBottom;
    const top = gridRect.top - sectionRect.top + paddingTop + rowHeight / 2;

    section
        .querySelectorAll(`:scope > .${ROW_ARROW_CLASS}`)
        .forEach((arrow) => {
            arrow.style.top = `${top}px`;
        });
}

function updateRowArrows(section, grid) {
    const left = section.querySelector(`:scope > .${ROW_ARROW_CLASS}.left`);
    const right = section.querySelector(`:scope > .${ROW_ARROW_CLASS}.right`);
    if (!left || !right) return;

    const maxScroll = grid.scrollWidth - grid.clientWidth;
    const atStart = grid.scrollLeft <= 4;
    const atEnd = grid.scrollLeft >= maxScroll - 4;

    left.classList.toggle(ROW_ARROW_DISABLED_CLASS, atStart);
    right.classList.toggle(ROW_ARROW_DISABLED_CLASS, atEnd);
    left.setAttribute('aria-disabled', String(atStart));
    right.setAttribute('aria-disabled', String(atEnd));
}

function pageSectionGrid(section, direction) {
    const grid = getSectionGrid(section);
    if (!grid) return;

    const computed = getComputedStyle(grid);
    const count = Math.max(
        1,
        parseInt(computed.getPropertyValue('--items-per-row').trim(), 10) || 5,
    );
    const gap = parseFloat(computed.columnGap) || 0;
    const padding =
        parseFloat(computed.paddingLeft) + parseFloat(computed.paddingRight);
    const contentWidth = grid.clientWidth - (padding || 0);
    const pitch = (contentWidth + gap) / count;
    if (!Number.isFinite(pitch) || pitch <= 0) {
        const page = Math.max(1, Math.round(grid.clientWidth * 0.8));
        grid.scrollBy({ left: direction * page, behavior: 'smooth' });
        return;
    }

    // Always land on a tile boundary so repeated clicks can't drift the row
    // out of alignment, even when a click interrupts an animation.
    const index = Math.round(grid.scrollLeft / pitch);
    const target = Math.max(0, (index + direction * count) * pitch);
    grid.scrollTo({ left: target, behavior: 'smooth' });
}

function createRowArrowButtons(section) {
    const isDisabled = (event) =>
        event.currentTarget.classList.contains(ROW_ARROW_DISABLED_CLASS);

    const { leftButton, rightButton } = createScrollButtons({
        builderIcons: true,
        onLeftClick: (event) => {
            if (isDisabled(event)) return;
            pageSectionGrid(section, -1);
        },
        onRightClick: (event) => {
            if (isDisabled(event)) return;
            pageSectionGrid(section, 1);
        },
    });

    leftButton.classList.add(ROW_ARROW_CLASS, 'left');
    rightButton.classList.add(ROW_ARROW_CLASS, 'right');
    return { leftButton, rightButton };
}

function removeRowArrows(section) {
    section
        .querySelectorAll(`:scope > .${ROW_ARROW_CLASS}`)
        .forEach((arrow) => arrow.remove());
}

function ensureRowArrows(section) {
    let left = section.querySelector(`:scope > .${ROW_ARROW_CLASS}.left`);
    let right = section.querySelector(`:scope > .${ROW_ARROW_CLASS}.right`);

    if (!left || !right) {
        left?.remove();
        right?.remove();
        const buttons = createRowArrowButtons(section);
        left = buttons.leftButton;
        right = buttons.rightButton;
        section.append(left, right);
    }

    setRowArrowLabel(left, locale.scrollLeft);
    setRowArrowLabel(right, locale.scrollRight);
}

function scheduleSectionApply(section) {
    if (scheduledSections.has(section)) return;
    scheduledSections.add(section);

    window.requestAnimationFrame(() => {
        scheduledSections.delete(section);
        if (!section.isConnected) return;
        applySectionState(section);
    });
}

function registerSectionObservers(section) {
    if (observedSections.has(section)) return;
    observedSections.add(section);

    observeChildren(section, () => scheduleSectionApply(section));

    if (!observedSectionAttributes.has(section)) {
        observedSectionAttributes.add(section);
        observeAttributes(
            section,
            () => {
                if (!section.isConnected) return;
                if (
                    section.classList.contains(ROW_ARROWS_CLASS) ===
                    isSectionCollapsed(section)
                ) {
                    return;
                }
                scheduleSectionApply(section);
            },
            ['class'],
        );
    }
}

function registerGridObservers(section, grid) {
    if (observedGrids.has(grid)) return;
    observedGrids.add(grid);

    grid.addEventListener(
        'scroll',
        () => {
            if (!grid.isConnected || !isSectionCollapsed(section)) return;
            updateRowArrows(section, grid);
        },
        { passive: true },
    );

    observeChildren(grid, () => scheduleSectionApply(section));
    observeResize(grid, () => scheduleSectionApply(section));

    if (!observedGridAttributes.has(grid)) {
        observedGridAttributes.add(grid);
        observeAttributes(
            grid,
            () => {
                if (!grid.isConnected) return;

                const collapsed = isSectionCollapsed(section);
                const hasMetrics =
                    grid.style.getPropertyValue('--rovalra-hl-count') !== '';
                if (
                    grid.classList.contains(ROW_COLLAPSED_CLASS) ===
                        collapsed &&
                    (!collapsed || hasMetrics)
                ) {
                    return;
                }
                scheduleSectionApply(section);
            },
            ['class', 'style'],
        );
    }
}

function applySectionState(section) {
    if (!section?.isConnected) return;

    const grid = getSectionGrid(section);
    if (!grid) return;

    const collapsed = isSectionCollapsed(section);

    section.classList.add(ROW_SECTION_CLASS);
    section.classList.toggle(ROW_ARROWS_CLASS, collapsed);
    grid.classList.toggle(ROW_COLLAPSED_CLASS, collapsed);

    if (!collapsed) {
        removeRowArrows(section);
        grid.style.removeProperty('--rovalra-hl-count');
        grid.style.removeProperty('--rovalra-hl-gap');
        syncRowHeight(grid, false);
        return;
    }

    registerSectionObservers(section);
    registerGridObservers(section, grid);
    syncGridMetrics(grid);
    syncRowHeight(grid, true);
    ensureRowArrows(section);
    positionRowArrows(section, grid);
    updateRowArrows(section, grid);
}

function applyCollapsedCategories() {
    document.querySelectorAll(GRID_SECTION_SELECTOR).forEach(applySectionState);
}

function getStoredValue(key, defaultValue) {
    return new Promise((resolve) => {
        chrome.storage.local.get({ [key]: defaultValue }, (data) => {
            resolve(data[key]);
        });
    });
}

function compactCategoriesByKey(categoryList) {
    if (!Array.isArray(categoryList)) {
        return { categories: [], changed: false };
    }

    const categoryMap = new Map();
    let changed = false;

    categoryList.forEach((category) => {
        const normalizedCategory = createNormalizedCategory(category);
        if (!normalizedCategory) {
            changed = true;
            return;
        }

        if (categoryMap.has(normalizedCategory.key)) {
            changed = true;
        }

        categoryMap.set(normalizedCategory.key, normalizedCategory);
    });

    const compactedCategories = [...categoryMap.values()];
    changed = changed || compactedCategories.length !== categoryList.length;

    return { categories: compactedCategories, changed };
}

function pruneLayoutStateToCategories(nextCategories) {
    const activeKeys = new Set(nextCategories.map((category) => category.key));
    const nextOrder = savedOrder.filter((key) => activeKeys.has(String(key)));
    const nextHiddenKeys = hiddenCategoryKeys.filter((key) =>
        activeKeys.has(String(key)),
    );
    const nextCollapsedKeys = collapsedCategoryKeys.filter((key) =>
        activeKeys.has(String(key)),
    );
    const nextShuffleKeys = shuffledCategoryKeys.filter((key) =>
        activeKeys.has(String(key)),
    );
    const orderChanged = nextOrder.length !== savedOrder.length;
    const hiddenChanged = nextHiddenKeys.length !== hiddenCategoryKeys.length;
    const collapsedChanged =
        nextCollapsedKeys.length !== collapsedCategoryKeys.length;
    const shuffleChanged = nextShuffleKeys.length !== shuffledCategoryKeys.length;

    if (
        !orderChanged &&
        !hiddenChanged &&
        !collapsedChanged &&
        !shuffleChanged
    ) {
        return false;
    }

    publishHomeLayoutState(nextOrder, nextHiddenKeys, nextShuffleKeys);

    const updates = {};
    if (orderChanged) updates[ORDER_STORAGE_KEY] = nextOrder;
    if (hiddenChanged) updates[HIDDEN_STORAGE_KEY] = nextHiddenKeys;
    if (collapsedChanged) {
        updates[COLLAPSED_STORAGE_KEY] = nextCollapsedKeys;
        collapsedCategoryKeys = nextCollapsedKeys;
    }
    if (shuffleChanged) {
        updates[SHUFFLE_STORAGE_KEY] = nextShuffleKeys;
        shuffledCategoryKeys = nextShuffleKeys;
    }
    chrome.storage.local.set(updates);
    return true;
}

function mergeWithRememberedCategories(incomingCategories) {
    const now = Date.now();
    const previousByKey = new Map(
        categories.map((category) => [category.key, category]),
    );
    const merged = incomingCategories.map((category) => {
        const previous = previousByKey.get(category.key);
        const lastSeen =
            previous && now - previous.lastSeen < LAST_SEEN_UPDATE_INTERVAL_MS
                ? previous.lastSeen
                : now;
        return { ...category, lastSeen };
    });
    const mergedKeys = new Set(merged.map((category) => category.key));

    categories.forEach((category, index) => {
        if (mergedKeys.has(category.key)) return;
        if (now - category.lastSeen > CATEGORY_RETENTION_MS) return;

        let insertionIndex = 0;
        for (let i = index - 1; i >= 0; i--) {
            const neighborIndex = merged.findIndex(
                (mergedCategory) => mergedCategory.key === categories[i].key,
            );
            if (neighborIndex !== -1) {
                insertionIndex = neighborIndex + 1;
                break;
            }
        }

        merged.splice(insertionIndex, 0, category);
        mergedKeys.add(category.key);
    });

    return merged;
}

function replaceCategories(newCategories) {
    if (!Array.isArray(newCategories)) return false;

    const compacted = compactCategoriesByKey(newCategories);
    const previousCategories = JSON.stringify(categories);
    categories = mergeWithRememberedCategories(compacted.categories);

    mergeMissingKeysIntoSavedOrder(newCategories);
    pruneLayoutStateToCategories(categories);

    const changed =
        compacted.changed || previousCategories !== JSON.stringify(categories);

    if (changed) {
        chrome.storage.local.set({ [CATEGORIES_STORAGE_KEY]: categories });
    }

    return changed;
}

function getOrderedCategories() {
    const categoryMap = new Map(
        categories.map((category) => [category.key, category]),
    );
    const ordered = [];
    const usedKeys = new Set();

    for (const key of savedOrder) {
        const category = categoryMap.get(key);
        if (!category || usedKeys.has(key)) continue;

        ordered.push(category);
        usedKeys.add(key);
    }

    for (const category of categories) {
        if (!usedKeys.has(category.key)) ordered.push(category);
    }

    return ordered;
}

function getOrderFromList(listElement) {
    return Array.from(
        listElement.querySelectorAll('.rovalra-home-layout-item'),
    ).map((item) => item.dataset.categoryKey);
}

function saveOrderFromList(listElement, onSaved) {
    const order = getOrderFromList(listElement);

    chrome.storage.local.set({ [ORDER_STORAGE_KEY]: order }, () => {
        publishHomeLayoutState(order);
        if (typeof onSaved === 'function') onSaved();
    });
}

function saveHiddenCategoryKeys(nextHiddenKeys, onSaved) {
    const normalizedHiddenKeys = Array.isArray(nextHiddenKeys)
        ? nextHiddenKeys
              .map(String)
              .filter(
                  (key) =>
                      !categories.some(
                          (category) =>
                              category.key === key &&
                              isFriendCarouselCategory(category),
                      ),
              )
        : [];

    chrome.storage.local.set(
        { [HIDDEN_STORAGE_KEY]: normalizedHiddenKeys },
        () => {
            publishHomeLayoutState(savedOrder, normalizedHiddenKeys);
            if (typeof onSaved === 'function') onSaved();
        },
    );
}

function decodeSvgAsset(assetName) {
    const svgData = getAssets()[assetName];
    if (!svgData?.startsWith('data:image/svg+xml,')) return '';

    return decodeURIComponent(svgData.split(',')[1]);
}

function createIconButton({ assetName, label, onClick }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rovalra-home-layout-icon-button';
    button.setAttribute('aria-label', label);
    button.title = label;

    const icon = document.createElement('span');
    icon.className = 'rovalra-home-layout-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = decodeSvgAsset(assetName); // verified

    button.appendChild(icon);
    button.addEventListener('mousedown', (event) => event.stopPropagation());
    button.addEventListener('click', onClick);

    return button;
}

function isCategoryHidden(categoryKey) {
    return hiddenCategoryKeys.includes(String(categoryKey));
}

function setIconButtonAsset(button, assetName) {
    const icon = button.querySelector('.rovalra-home-layout-icon');
    if (icon) icon.innerHTML = decodeSvgAsset(assetName); // verified
}

function toggleCategoryVisibility(category, button) {
    const item = button.closest('.rovalra-home-layout-item');
    const nextHidden = !item?.classList.contains(
        'rovalra-home-layout-item-hidden',
    );

    item?.classList.toggle('rovalra-home-layout-item-hidden', nextHidden);
    setIconButtonAsset(button, nextHidden ? 'visibilityOff' : 'visibility');

    const label = nextHidden ? locale.show : locale.hide;
    button.title = label;
    button.setAttribute('aria-label', label);

    const nextHiddenKeys = Array.from(
        document.querySelectorAll('.rovalra-home-layout-item'),
    )
        .filter((element) =>
            element.classList.contains('rovalra-home-layout-item-hidden'),
        )
        .map((element) => element.dataset.categoryKey)
        .filter(Boolean);

    saveHiddenCategoryKeys(nextHiddenKeys);
}

function createCategorySettingRow({ title, description, control }) {
    const row = document.createElement('div');
    row.className = 'rovalra-home-layout-setting-row';

    const text = document.createElement('div');
    text.className = 'rovalra-home-layout-setting-text';

    const titleElement = document.createElement('div');
    titleElement.className = 'rovalra-home-layout-setting-title';
    titleElement.textContent = title;

    const descriptionElement = document.createElement('div');
    descriptionElement.className = 'rovalra-home-layout-setting-description';
    descriptionElement.textContent = description;

    text.append(titleElement, descriptionElement);
    row.append(text, control);

    return row;
}

function hasCategorySettings(category) {
    return (
        isContinueCategory(category) ||
        canShuffleCategory(category) ||
        categorySupportsRowCollapse(category)
    );
}

async function openCategorySettingsOverlay(category) {
    if (!hasCategorySettings(category)) return;

    const categoryKey = String(category.key);
    const supportsAccurateContinue = isContinueCategory(category);
    const supportsCollapse = categorySupportsRowCollapse(category);
    const supportsShuffle = canShuffleCategory(category);

    let accurateContinueEnabled = supportsAccurateContinue
        ? await getStoredValue(ACCURATE_CONTINUE_STORAGE_KEY, false)
        : false;
    let collapseEnabled = supportsCollapse && isCategoryCollapsed(category);
    let shuffleEnabled =
        supportsShuffle && shuffledCategoryKeys.includes(categoryKey);
    let overlayHandle = null;

    const container = document.createElement('div');
    container.className = 'rovalra-home-layout-settings-editor';

    const title = document.createElement('div');
    title.className = 'rovalra-home-layout-settings-category';
    title.textContent = getCategoryLabel(category);

    const settingsList = document.createElement('div');
    settingsList.className = 'rovalra-home-layout-settings-list';
    const stateUpdaters = [];

    const updateState = () => {
        stateUpdaters.forEach((update) => update());
    };

    if (supportsAccurateContinue) {
        const accurateContinueToggleButton = createButton('', 'secondary', {
            onClick: () => {
                accurateContinueEnabled = !accurateContinueEnabled;
                updateState();
            },
        });
        accurateContinueToggleButton.classList.add(
            'rovalra-home-layout-setting-control',
        );

        stateUpdaters.push(() => {
            accurateContinueToggleButton.textContent = accurateContinueEnabled
                ? locale.disable
                : locale.enable;
            accurateContinueToggleButton.setAttribute(
                'aria-pressed',
                String(accurateContinueEnabled),
            );
        });

        settingsList.appendChild(
            createCategorySettingRow({
                title: locale.accurateContinue,
                description: locale.accurateContinueDescription,
                control: accurateContinueToggleButton,
            }),
        );
    }

    if (supportsCollapse) {
        const collapseToggleButton = createButton('', 'secondary', {
            onClick: () => {
                collapseEnabled = !collapseEnabled;
                updateState();
            },
        });
        collapseToggleButton.classList.add(
            'rovalra-home-layout-setting-control',
        );

        stateUpdaters.push(() => {
            collapseToggleButton.textContent = collapseEnabled
                ? locale.disable
                : locale.enable;
            collapseToggleButton.setAttribute(
                'aria-pressed',
                String(collapseEnabled),
            );
        });

        settingsList.appendChild(
            createCategorySettingRow({
                title: locale.collapseRow,
                description: locale.collapseRowDescription,
                control: collapseToggleButton,
            }),
        );
    }

    if (supportsShuffle) {
        const shuffleToggleButton = createButton('', 'secondary', {
            onClick: () => {
                shuffleEnabled = !shuffleEnabled;
                updateState();
            },
        });
        shuffleToggleButton.classList.add(
            'rovalra-home-layout-setting-control',
        );

        stateUpdaters.push(() => {
            shuffleToggleButton.textContent = shuffleEnabled
                ? locale.disable
                : locale.enable;
            shuffleToggleButton.setAttribute(
                'aria-pressed',
                String(shuffleEnabled),
            );
        });

        settingsList.appendChild(
            createCategorySettingRow({
                title: locale.shuffle,
                description: locale.shuffleDescription,
                control: shuffleToggleButton,
            }),
        );
    }

    updateState();
    container.append(title, settingsList);

    const saveButton = createButton(locale.save, 'primary', {
        onClick: () => {
            const nextCollapsedKeys = new Set(
                collapsedCategoryKeys.map(String),
            );
            const nextShuffleKeys = new Set(shuffledCategoryKeys.map(String));

            if (supportsCollapse) {
                if (collapseEnabled) {
                    nextCollapsedKeys.add(categoryKey);
                } else {
                    nextCollapsedKeys.delete(categoryKey);
                }
            }

            if (supportsShuffle) {
                if (shuffleEnabled) {
                    nextShuffleKeys.add(categoryKey);
                } else {
                    nextShuffleKeys.delete(categoryKey);
                }
            }

            const saveAccurateContinue = supportsAccurateContinue
                ? handleSaveSettings(
                      ACCURATE_CONTINUE_STORAGE_KEY,
                      accurateContinueEnabled === true,
                  )
                : Promise.resolve();

            saveAccurateContinue
                .then(() =>
                    supportsCollapse
                        ? saveCollapsedCategoryKeys([...nextCollapsedKeys])
                        : undefined,
                )
                .then(() =>
                    supportsShuffle
                        ? saveShuffleCategoryKeys([...nextShuffleKeys])
                        : undefined,
                )
                .then(() => {
                    overlayHandle?.close();
                });
        },
    });

    overlayHandle = createOverlay({
        title: locale.settingsTitle,
        bodyContent: container,
        actions: [saveButton],
        maxWidth: '500px',
    });
}

function createHomeLayoutItem(category) {
    const item = document.createElement('li');
    item.className = 'rovalra-home-layout-item';
    item.dataset.categoryKey = category.key;
    item.classList.toggle(
        'rovalra-home-layout-item-hidden',
        !isFriendCarouselCategory(category) && isCategoryHidden(category.key),
    );

    const handle = document.createElement('span');
    handle.className = 'rovalra-home-layout-drag-handle';
    handle.setAttribute('aria-hidden', 'true');
    handle.innerHTML = decodeSvgAsset('dragHandle'); // verified

    const label = document.createElement('span');
    label.className = 'rovalra-home-layout-label';
    label.textContent = getCategoryLabel(category);

    const text = document.createElement('span');
    text.className = 'rovalra-home-layout-text';
    text.append(label);

    const actions = document.createElement('span');
    actions.className = 'rovalra-home-layout-actions';
    if (!isFriendCarouselCategory(category)) {
        if (hasCategorySettings(category)) {
            actions.appendChild(
                createIconButton({
                    assetName: 'edit',
                    label: locale.edit,
                    onClick: () => openCategorySettingsOverlay(category),
                }),
            );
        }

        const isHidden = isCategoryHidden(category.key);
        const eyeButton = createIconButton({
            assetName: isHidden ? 'visibilityOff' : 'visibility',
            label: isHidden ? locale.show : locale.hide,
            onClick: () => toggleCategoryVisibility(category, eyeButton),
        });
        actions.appendChild(eyeButton);
    }

    item.append(handle, text, actions);
    return item;
}

function createDropIndicator() {
    if (dropIndicator) dropIndicator.remove();

    dropIndicator = document.createElement('div');
    dropIndicator.className = 'rovalra-home-layout-drop-indicator';
    document.body.appendChild(dropIndicator);
}

function setupDragList(listElement) {
    listElement.addEventListener('mousedown', onMouseDown);
}

function onMouseDown(event) {
    if (event.button !== 0) return;

    const item = event.target.closest('.rovalra-home-layout-item');
    if (event.target.closest('.rovalra-home-layout-icon-button')) return;
    const list = item?.closest('.rovalra-home-layout-list');
    if (!item || list !== event.currentTarget) return;

    const rect = item.getBoundingClientRect();

    dragState.element = item;
    dragState.list = list;
    dragState.startX = event.clientX;
    dragState.startY = event.clientY;
    dragState.offsetX = event.clientX - rect.left;
    dragState.offsetY = event.clientY - rect.top;
    dragState.active = false;

    if (dragState.holdTimer) clearTimeout(dragState.holdTimer);

    dragState.holdTimer = setTimeout(() => {
        if (!dragState.active) beginDrag(event);
    }, HOLD_THRESHOLD);

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    event.preventDefault();
}

function beginDrag(event) {
    if (!dragState.element) return;

    dragState.active = true;

    const original = dragState.element;
    const rect = original.getBoundingClientRect();
    const clone = original.cloneNode(true);

    clone.classList.add('rovalra-home-layout-drag-clone');
    clone.style.position = 'fixed';
    clone.style.left = rect.left + 'px';
    clone.style.top = rect.top + 'px';
    clone.style.width = rect.width + 'px';
    clone.style.height = rect.height + 'px';
    clone.style.margin = '0';

    document.body.appendChild(clone);
    dragState.clone = clone;

    original.classList.add('rovalra-home-layout-drag-source');
    createDropIndicator();

    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';
    event.preventDefault();
}

function onMouseMove(event) {
    if (!dragState.element) return;

    const deltaX = Math.abs(event.clientX - dragState.startX);
    const deltaY = Math.abs(event.clientY - dragState.startY);

    if (!dragState.active) {
        if (deltaX > MOVE_THRESHOLD || deltaY > MOVE_THRESHOLD) {
            clearTimeout(dragState.holdTimer);
            beginDrag(event);
        } else {
            return;
        }
    }

    event.preventDefault();

    if (dragState.clone) {
        dragState.clone.style.left = event.clientX - dragState.offsetX + 'px';
        dragState.clone.style.top = event.clientY - dragState.offsetY + 'px';
    }

    updateDropPosition(event.clientY);
    moveDragElement(event.clientY);
}

function getDropTarget(mouseY) {
    const items = Array.from(
        dragState.list.querySelectorAll('.rovalra-home-layout-item'),
    ).filter((item) => item !== dragState.element);

    let targetElement = null;
    let insertBefore = true;

    for (const item of items) {
        const rect = item.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;

        if (mouseY < midY) {
            targetElement = item;
            insertBefore = true;
            break;
        }
    }

    if (!targetElement && items.length > 0) {
        targetElement = items[items.length - 1];
        insertBefore = false;
    }

    return { targetElement, insertBefore };
}

function updateDropPosition(mouseY) {
    if (!dragState.list) return;

    const { targetElement, insertBefore } = getDropTarget(mouseY);
    if (targetElement) {
        showDropIndicator(targetElement, insertBefore);
    } else {
        hideDropIndicator();
    }
}

function getListItemRects() {
    if (!dragState.list) return new Map();

    return new Map(
        Array.from(
            dragState.list.querySelectorAll('.rovalra-home-layout-item'),
        ).map((item) => [item, item.getBoundingClientRect()]),
    );
}

function animateListShift(previousRects) {
    if (!dragState.list) return;

    const items = Array.from(
        dragState.list.querySelectorAll('.rovalra-home-layout-item'),
    );

    for (const item of items) {
        if (item === dragState.element) continue;

        const previousRect = previousRects.get(item);
        if (!previousRect) continue;

        const currentRect = item.getBoundingClientRect();
        const deltaY = previousRect.top - currentRect.top;

        if (!deltaY) continue;

        item.style.transition = 'none';
        item.style.transform = `translateY(${deltaY}px)`;

        requestAnimationFrame(() => {
            item.style.transition = 'transform 0.16s ease, opacity 0.15s ease';
            item.style.transform = '';
        });
    }
}

function moveDragElement(mouseY) {
    if (!dragState.element || !dragState.list) return;

    const { targetElement, insertBefore } = getDropTarget(mouseY);
    const previousSibling = dragState.element.previousElementSibling;
    const nextSibling = dragState.element.nextElementSibling;
    const previousRects = getListItemRects();

    if (targetElement) {
        if (insertBefore) {
            if (nextSibling === targetElement) return;
            dragState.list.insertBefore(dragState.element, targetElement);
        } else if (targetElement.nextSibling) {
            if (previousSibling === targetElement) return;
            dragState.list.insertBefore(
                dragState.element,
                targetElement.nextSibling,
            );
        } else {
            if (previousSibling === targetElement) return;
            dragState.list.appendChild(dragState.element);
        }
    } else if (dragState.element.nextElementSibling) {
        dragState.list.appendChild(dragState.element);
    } else {
        return;
    }

    animateListShift(previousRects);
}

function showDropIndicator(targetElement, before) {
    if (!dropIndicator) return;

    const rect = targetElement.getBoundingClientRect();
    const y = before ? rect.top : rect.bottom;

    dropIndicator.style.left = rect.left + 'px';
    dropIndicator.style.top = y - 1 + 'px';
    dropIndicator.style.width = rect.width + 'px';
    dropIndicator.style.display = 'block';
}

function hideDropIndicator() {
    if (dropIndicator) {
        dropIndicator.style.display = 'none';
    }
}

function onMouseUp(event) {
    const wasActive = dragState.active;
    const list = dragState.list;

    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);

    if (dragState.holdTimer) {
        clearTimeout(dragState.holdTimer);
        dragState.holdTimer = null;
    }

    if (wasActive) {
        finalizeDrop(event.clientY);
        if (list) publishHomeLayoutState(getOrderFromList(list));
    }

    cleanupDragState();
}

function cleanupDragState() {
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);

    if (dragState.holdTimer) {
        clearTimeout(dragState.holdTimer);
    }

    if (dragState.clone) dragState.clone.remove();
    if (dragState.element) {
        dragState.element.classList.remove('rovalra-home-layout-drag-source');
    }
    if (dropIndicator) {
        dropIndicator.remove();
        dropIndicator = null;
    }

    dragState = {
        active: false,
        element: null,
        list: null,
        clone: null,
        startX: 0,
        startY: 0,
        offsetX: 0,
        offsetY: 0,
        holdTimer: null,
    };

    document.body.style.cursor = '';
    document.body.style.userSelect = '';
}

function finalizeDrop(mouseY) {
    if (!dragState.element || !dragState.list) return;

    moveDragElement(mouseY);
}

function createHomeLayoutBody() {
    const container = document.createElement('div');
    container.className = 'rovalra-home-layout-editor';

    const list = document.createElement('ul');
    list.className = 'rovalra-home-layout-list';

    const orderedCategories = getOrderedCategories();
    if (!orderedCategories.length) {
        const empty = document.createElement('p');
        empty.className = 'rovalra-home-layout-empty';
        empty.textContent = locale.empty;
        container.appendChild(empty);
        return { container, list: null };
    }

    orderedCategories.forEach((category) => {
        list.appendChild(createHomeLayoutItem(category));
    });

    setupDragList(list);
    container.appendChild(list);
    return { container, list };
}

function openHomeLayoutOverlay() {
    const { container, list } = createHomeLayoutBody();
    let overlayHandle = null;

    const resetButton = createButton(locale.reset, 'secondary', {
        onClick: () => {
            chrome.storage.local.remove(
                [
                    ORDER_STORAGE_KEY,
                    HIDDEN_STORAGE_KEY,
                    CATEGORIES_STORAGE_KEY,
                    COLLAPSED_STORAGE_KEY,
                    SHUFFLE_STORAGE_KEY,
                ],
                () => {
                    collapsedCategoryKeys = [];
                    shuffledCategoryKeys = [];
                    publishHomeLayoutState([], [], []);
                    overlayHandle?.close();
                    window.location.reload();
                },
            );
        },
    });

    const saveButton = createButton(locale.save, 'primary', {
        disabled: !list,
        onClick: () => {
            if (!list) return;

            saveOrderFromList(list, () => {
                overlayHandle?.close();
            });
        },
    });

    overlayHandle = createOverlay({
        title: locale.overlayTitle,
        bodyContent: container,
        actions: [resetButton, saveButton],
        maxWidth: '620px',
        onClose: cleanupDragState,
    });
}

function getOrCreateHomeLayoutButton() {
    const existingButton = document.getElementById(
        'rovalra-home-layout-button',
    );
    if (existingButton) return existingButton;

    const button = createButton(locale.button, 'secondary', {
        id: 'rovalra-home-layout-button',
        onClick: openHomeLayoutOverlay,
    });
    button.classList.add('rovalra-home-layout-button');
    return button;
}

function hasNativeCustomizeHomeLayoutButton() {
    return Boolean(
        document.querySelector(
            '.customize-home-layout-btn, #customize-home-layout-btn',
        ),
    );
}

function removeHomeLayoutButton() {
    const button = document.getElementById('rovalra-home-layout-button');
    const buttonRow = button?.closest('.rovalra-home-layout-button-row');

    if (buttonRow) {
        buttonRow.remove();
    } else {
        button?.remove();
    }
}

function attachHomeLayoutButton(homeContainer) {
    const normalizedPath = window.location.pathname
        .toLowerCase()
        .replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//, '/');
    if (!normalizedPath.startsWith('/home')) return;

    if (!homeLayoutButtonEnabled || hasNativeCustomizeHomeLayoutButton()) {
        removeHomeLayoutButton();
        return;
    }

    const button = getOrCreateHomeLayoutButton();
    const buttonRow =
        button.closest('.rovalra-home-layout-button-row') ??
        document.createElement('div');
    buttonRow.className = 'rovalra-home-layout-button-row';
    buttonRow.appendChild(button);

    const section = homeContainer.querySelector(':scope > .section, .section');
    const placeListContainer = homeContainer.querySelector(
        '.place-list-container',
    );
    homeContainer.dataset.rovalraHomeLayoutButton = 'true';
    homeContainer.classList.add('rovalra-home-layout-container');

    if (placeListContainer) {
        placeListContainer.before(buttonRow);
    } else if (section) {
        section.after(buttonRow);
    } else {
        homeContainer.appendChild(buttonRow);
    }
}

function hydrateFromStorage() {
    return new Promise((resolve) => {
        chrome.storage.local.get(
            {
                [ORDER_STORAGE_KEY]: [],
                [CATEGORIES_STORAGE_KEY]: [],
                [HIDDEN_STORAGE_KEY]: [],
                [COLLAPSED_STORAGE_KEY]: [],
                [SHUFFLE_STORAGE_KEY]: [],
            },
            (data) => {
                const compacted = compactCategoriesByKey(
                    data[CATEGORIES_STORAGE_KEY],
                );
                categories = compacted.categories;
                collapsedCategoryKeys = normalizeCollapsedCategoryKeys(
                    data[COLLAPSED_STORAGE_KEY],
                );
                shuffledCategoryKeys = normalizeShuffleCategoryKeys(
                    data[SHUFFLE_STORAGE_KEY],
                );
                if (compacted.changed) {
                    chrome.storage.local.set({
                        [CATEGORIES_STORAGE_KEY]: categories,
                    });
                }
                publishHomeLayoutState(
                    data[ORDER_STORAGE_KEY],
                    data[HIDDEN_STORAGE_KEY],
                    data[SHUFFLE_STORAGE_KEY],
                );
                applyCollapsedCategories();
                resolve();
            },
        );
    });
}

export async function init() {
    if (!initialized) {
        if ((await settings.homeLayoutEnabled) === false) {
            initialized = true;
            publishHomeLayoutState([], []);
            return;
        }

        initialized = true;
        await loadLocale();
        homeLayoutButtonEnabled =
            (await settings.homeLayoutButtonEnabled) !== false;
        const hydrated = hydrateFromStorage();

        document.addEventListener('rovalra-home-layout-categories', (event) => {
            hydrated.then(() => {
                replaceCategories(event.detail?.categories);
                applyCollapsedCategories();
            });
        });
        document.addEventListener(
            'rovalra-home-layout',
            applyCollapsedCategories,
        );

        chrome.storage.onChanged.addListener((changes, namespace) => {
            if (namespace !== 'local') return;

            if (changes[ORDER_STORAGE_KEY]) {
                publishHomeLayoutState(changes[ORDER_STORAGE_KEY].newValue);
            }

            if (changes[HIDDEN_STORAGE_KEY]) {
                publishHomeLayoutState(
                    savedOrder,
                    changes[HIDDEN_STORAGE_KEY].newValue,
                );
            }

            if (changes[COLLAPSED_STORAGE_KEY]) {
                collapsedCategoryKeys = normalizeCollapsedCategoryKeys(
                    changes[COLLAPSED_STORAGE_KEY].newValue,
                );
                applyCollapsedCategories();
            }

            if (changes[SHUFFLE_STORAGE_KEY]) {
                shuffledCategoryKeys = normalizeShuffleCategoryKeys(
                    changes[SHUFFLE_STORAGE_KEY].newValue,
                );
                publishHomeLayoutState();
            }

            if (changes[CATEGORIES_STORAGE_KEY]) {
                const compacted = compactCategoriesByKey(
                    changes[CATEGORIES_STORAGE_KEY].newValue,
                );
                categories = compacted.categories;
                applyCollapsedCategories();
            }
        });
    }

    if (!observersInitialized) {
        observersInitialized = true;
        observeElement('#HomeContainer', attachHomeLayoutButton, {
            multiple: true,
        });
        observeElement(
            '#HomeContainer .section',
            (section) => {
                const homeContainer = section.closest('#HomeContainer');
                if (homeContainer) attachHomeLayoutButton(homeContainer);
            },
            { multiple: true },
        );
        observeElement(
            '#HomeContainer .place-list-container',
            (placeListContainer) => {
                const homeContainer =
                    placeListContainer.closest('#HomeContainer');
                if (homeContainer) attachHomeLayoutButton(homeContainer);
            },
            { multiple: true },
        );
        observeElement(
            '[data-testid="home-sdui-page"], [data-testid="home-sdui-page"] [data-testid="section-header"]',
            () => {
                document.dispatchEvent(
                    new CustomEvent('rovalra-sdui-home-updated'),
                );
            },
            { multiple: true },
        );
        observeElement(
            '.customize-home-layout-btn, #customize-home-layout-btn',
            removeHomeLayoutButton,
            { multiple: true },
        );
        observeElement(GRID_SECTION_SELECTOR, applySectionState, {
            multiple: true,
        });
        observeElement(
            GRID_SELECTOR,
            (grid) => {
                const section = grid.closest(GRID_SECTION_SELECTOR);
                if (section) applySectionState(section);
            },
            { multiple: true },
        );
    }
}
