import { observeChildren, observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { callRobloxApiJson } from '../../core/api.js';
import {
    getUniversesDetails,
    getUniversesVotes,
} from '../../core/apis/games.js';
import { createDropdown } from '../../core/ui/dropdown.js';
import { createStyledInput } from '../../core/ui/catalog/input.js';
import { createPillToggle } from '../../core/ui/general/pillToggle.js';
import { addTooltip } from '../../core/ui/tooltip.js';
import { getAssets } from '../../core/assets.js';
import { t, ts } from '../../core/locale/i18n.js';

const STORAGE_KEY = 'rovalra_search_filters';
const PAGE_SELECTOR = '#games-search-page';
const LINK_SELECTOR = `${PAGE_SELECTOR} a[href*="/games/"]`;
const TILE_SELECTOR = '[data-testid="game-grid"] > *, .search-game-grid > *';
const HIDDEN_ATTRIBUTE = 'data-rovalra-search-hidden';
const SORTED_CLASS = 'rovalra-search-sorted';
const BATCH_SIZE = 50;
const RETRY_DELAY_MS = 3000;
const MATURITY = ['minimal', 'mild', 'moderate', 'restricted'];
const MATURITY_OPTIONS = ['any', 'minimal', 'mild', 'moderate'];
const RANGES = ['players', 'visits', 'rating', 'size'];
const DATES = ['updated', 'released'];
const SORTS = [
    'relevance',
    'players',
    'visits',
    'rating',
    'updated',
    'released',
];

const L = (key, options) => ts(`searchFilters.${key}`, options);

const games = new Map();
const queued = new Set();
const retried = new Set();
const tiles = new Map();
const genreItems = [];
let filters = createEmptyFilters();
let flushing = false;
let started = false;
let panelOpen = false;
let applyFrame = 0;
let toolbar = null;
let toggleButton = null;
let toggleCount = null;
let countText = null;
let refreshGenres = null;

function createEmptyFilters() {
    return {
        sort: { key: 'relevance', descending: true },
        genre: 'any',
        genreLabel: '',
        maturity: 'any',
        ranges: Object.fromEntries(
            RANGES.map((key) => [key, { min: null, max: null }]),
        ),
        dates: Object.fromEntries(
            DATES.map((key) => [key, { from: null, to: null }]),
        ),
    };
}

function parseNumber(value) {
    if (value === '' || value === null || value === undefined) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}

function parseDate(value, endOfDay = false) {
    if (!value) return null;
    const date = new Date(`${value}T${endOfDay ? '23:59:59' : '00:00:00'}`);
    return Number.isNaN(date.getTime()) ? null : date.getTime();
}

function toTime(value) {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
}

function sanitize(saved) {
    const next = createEmptyFilters();
    if (SORTS.includes(saved?.sort?.key)) {
        next.sort = {
            key: saved.sort.key,
            descending: saved.sort.descending !== false,
        };
    }
    if (
        typeof saved?.genre === 'string' &&
        saved.genre !== 'any' &&
        saved.genreLabel
    ) {
        next.genre = saved.genre;
        next.genreLabel = String(saved.genreLabel);
    }
    if (MATURITY_OPTIONS.includes(saved?.maturity)) {
        next.maturity = saved.maturity;
    }
    for (const key of RANGES) {
        for (const field of ['min', 'max']) {
            next.ranges[key][field] = parseNumber(
                saved?.ranges?.[key]?.[field],
            );
        }
    }
    for (const key of DATES) {
        for (const field of ['from', 'to']) {
            const value = saved?.dates?.[key]?.[field];
            next.dates[key][field] = Number.isFinite(value) ? value : null;
        }
    }
    return next;
}

function loadFilters() {
    return new Promise((resolve) => {
        chrome.storage.local.get({ [STORAGE_KEY]: {} }, (data) =>
            resolve(sanitize(data?.[STORAGE_KEY])),
        );
    });
}

function countFilters(current) {
    return (
        (current.genre !== 'any' ? 1 : 0) +
        (current.maturity !== 'any' ? 1 : 0) +
        RANGES.filter(
            (key) =>
                current.ranges[key].min !== null ||
                current.ranges[key].max !== null,
        ).length +
        DATES.filter(
            (key) =>
                current.dates[key].from !== null ||
                current.dates[key].to !== null,
        ).length
    );
}

const inRange = (value, low, high) =>
    value === null ||
    ((low === null || value >= low) && (high === null || value <= high));

function matches(game) {
    if (
        filters.genre !== 'any' &&
        game.genre !== null &&
        game.genre !== filters.genre
    ) {
        return false;
    }
    if (
        filters.maturity !== 'any' &&
        MATURITY.includes(game.maturity) &&
        MATURITY.indexOf(game.maturity) > MATURITY.indexOf(filters.maturity)
    ) {
        return false;
    }
    return (
        RANGES.every((key) =>
            inRange(
                game[key],
                filters.ranges[key].min,
                filters.ranges[key].max,
            ),
        ) &&
        DATES.every((key) =>
            inRange(game[key], filters.dates[key].from, filters.dates[key].to),
        )
    );
}

async function getMaturities(ids) {
    try {
        const data = await callRobloxApiJson({
            subdomain: 'apis',
            endpoint: '/discovery-api/omni-recommendation-metadata',
            method: 'POST',
            body: {
                contents: ids.map((id) => ({
                    contentId: Number(id),
                    contentType: 'Game',
                })),
                sessionId: self.crypto.randomUUID(),
            },
        });
        return data?.contentMetadata?.Game || {};
    } catch {
        return {};
    }
}

function addGenre(value, label) {
    if (!value || !label) return;
    if (genreItems.some((item) => item.value === value)) return;
    const rest = [...genreItems.slice(1), { value, label }].sort((a, b) =>
        a.label.localeCompare(b.label),
    );
    genreItems.splice(1, genreItems.length - 1, ...rest);
    refreshGenres?.();
}

async function loadBatch(ids) {
    const [details, votes, maturities] = await Promise.all([
        getUniversesDetails(ids),
        getUniversesVotes(ids),
        getMaturities(ids),
    ]);
    if (details.length === 0 && votes.length === 0) return false;
    const detailsById = new Map(details.map((game) => [String(game.id), game]));
    const votesById = new Map(votes.map((vote) => [String(vote.id), vote]));

    for (const id of ids) {
        const detail = detailsById.get(id);
        const vote = votesById.get(id);
        const total = vote ? vote.upVotes + vote.downVotes : 0;

        games.set(id, {
            players: detail ? detail.playing || 0 : null,
            visits: detail ? detail.visits || 0 : null,
            size: detail?.maxPlayers || null,
            genre: detail ? detail.untranslated_genre_l1 || '' : null,
            updated: toTime(detail?.updated),
            released: toTime(detail?.created),
            rating: vote
                ? total
                    ? Math.round((vote.upVotes / total) * 100)
                    : 0
                : null,
            maturity: maturities[id]?.contentMaturity || null,
        });
        addGenre(detail?.untranslated_genre_l1, detail?.genre_l1);
    }
    return true;
}

async function flush() {
    flushing = true;
    await new Promise((resolve) => setTimeout(resolve, 100));
    while (queued.size > 0) {
        const ids = [...queued].slice(0, BATCH_SIZE);
        ids.forEach((id) => queued.delete(id));
        if (!(await loadBatch(ids).catch(() => false))) {
            const retry = ids.filter((id) => !retried.has(id));
            retry.forEach((id) => retried.add(id));
            ids.filter((id) => !retry.includes(id)).forEach((id) =>
                games.set(id, null),
            );
            if (retry.length > 0) {
                setTimeout(() => retry.forEach(queue), RETRY_DELAY_MS);
            }
        }
        applyAll();
    }
    flushing = false;
}

function queue(id) {
    if (games.has(id) || queued.has(id)) return;
    queued.add(id);
    if (!flushing) flush();
}

const needsData = () =>
    panelOpen || countFilters(filters) > 0 || filters.sort.key !== 'relevance';

function loadTileData() {
    for (const id of tiles.values()) queue(id);
}

function applyTile(tile, id, filtering) {
    const hidden =
        filtering &&
        (!games.has(id) || (games.get(id) !== null && !matches(games.get(id))));
    tile.toggleAttribute(HIDDEN_ATTRIBUTE, hidden);
}

function setOrders(updates) {
    const changed = updates.filter(
        ([tile, order]) => tile.style.order !== order,
    );
    if (changed.length === 0) return;
    for (const [tile, order] of changed) {
        tile.style.transition = 'none';
        if (order) tile.style.order = order;
        else tile.style.removeProperty('order');
    }
    changed[0][0].getBoundingClientRect();
    for (const [tile] of changed) tile.style.removeProperty('transition');
}

function applySort(entries) {
    const { key, descending } = filters.sort;
    const sorting = key !== 'relevance';
    const others = [];
    for (const grid of new Set(entries.map(([tile]) => tile.parentElement))) {
        grid.classList.toggle(SORTED_CLASS, sorting);
        for (const child of grid.children) {
            if (!tiles.has(child)) others.push(child);
        }
    }
    if (!sorting) {
        setOrders(
            [...entries.map(([tile]) => tile), ...others].map((element) => [
                element,
                '',
            ]),
        );
        return;
    }
    const direction = descending ? -1 : 1;
    const sorted = entries
        .map(([tile, id], index) => ({
            tile,
            index,
            value: games.get(id)?.[key] ?? null,
        }))
        .sort((a, b) => {
            if (a.value === null || b.value === null) {
                return (
                    (a.value === null) - (b.value === null) || a.index - b.index
                );
            }
            return (a.value - b.value) * direction || a.index - b.index;
        });
    setOrders([
        ...sorted.map(({ tile }, order) => [tile, String(order)]),
        ...others.map((child) => [child, String(sorted.length)]),
    ]);
}

function updateToolbar() {
    if (!toolbar) return;
    const active =
        countFilters(filters) + (filters.sort.key === 'relevance' ? 0 : 1);
    toggleButton.classList.toggle('rovalra-active', active > 0);
    toggleButton.setAttribute(
        'aria-label',
        active > 0 ? L('filtersActive', { count: active }) : L('filters'),
    );
    toggleCount.hidden = active === 0;
    toggleCount.textContent = String(active);

    let total = 0;
    let shown = 0;
    for (const tile of tiles.keys()) {
        if (!tile.isConnected) continue;
        total += 1;
        if (!tile.hasAttribute(HIDDEN_ATTRIBUTE)) shown += 1;
    }
    countText.textContent =
        countFilters(filters) > 0 ? L('count', { shown, total }) : '';
}

function applyAll() {
    const filtering = countFilters(filters) > 0;
    const entries = [];
    for (const [tile, id] of tiles) {
        if (!tile.isConnected) {
            tiles.delete(tile);
            continue;
        }
        applyTile(tile, id, filtering);
        entries.push([tile, id]);
    }
    applySort(entries);
    updateToolbar();
}

function scheduleApply() {
    if (applyFrame) return;
    applyFrame = requestAnimationFrame(() => {
        applyFrame = 0;
        applyAll();
    });
}

function getUniverseId(tile) {
    const ids = [tile.id];
    for (const link of tile.querySelectorAll('a[href*="/games/"]')) {
        ids.push(link.id);
        try {
            ids.push(
                new URL(link.href, window.location.origin).searchParams.get(
                    'universeId',
                ),
            );
        } catch {}
    }
    return ids.find((id) => /^\d+$/.test(id || '')) || null;
}

function track(link) {
    const tile = link.closest(TILE_SELECTOR);
    if (!tile || tiles.has(tile) || !tile.closest(PAGE_SELECTOR)) return;
    const id = getUniverseId(tile);
    if (!id) return;
    tiles.set(tile, id);
    applyTile(tile, id, countFilters(filters) > 0);
    if (needsData()) queue(id);
    scheduleApply();
}

function createSectionTitle(text) {
    const title = document.createElement('div');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = text;
    return title;
}

function setInputError(container, message) {
    container.classList.toggle('rovalra-input-error', Boolean(message));
    if (message) container.dataset.rovalraError = message;
    else delete container.dataset.rovalraError;
}

function createRangeRow(key, draft, onChange) {
    const row = document.createElement('div');
    row.className = 'rovalra-search-filters-range';

    const label = document.createElement('span');
    label.className = 'text-body-medium content-default';
    label.textContent = L(`ranges.${key}`);

    const inputs = document.createElement('div');
    inputs.className = 'rovalra-search-filters-inputs';
    const containers = {};
    for (const field of ['min', 'max']) {
        const { container, input } = createStyledInput({
            id: `rovalra-search-filter-${key}-${field}`,
            label: L(field),
            value: draft.ranges[key][field] ?? '',
        });
        input.type = 'number';
        input.min = '0';
        input.inputMode = 'numeric';
        input.addEventListener('keydown', (e) => {
            if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault();
        });
        input.addEventListener('input', () => {
            draft.ranges[key][field] = parseNumber(input.value);
            onChange();
        });
        addTooltip(container, () => container.dataset.rovalraError || '', {
            position: 'top',
            shouldShow: () => Boolean(container.dataset.rovalraError),
        });
        containers[field] = container;
        inputs.appendChild(container);
    }
    row.append(label, inputs);

    const validate = () => {
        const { min, max } = draft.ranges[key];
        const message =
            min !== null && max !== null && min > max ? L('minAboveMax') : null;
        setInputError(containers.min, message);
        setInputError(containers.max, message);
        return !message;
    };

    return { row, validate };
}

function toDateInputValue(timestamp) {
    const date = new Date(timestamp);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function createDateRow(key, draft) {
    const row = document.createElement('div');
    row.className = 'rovalra-search-filters-inputs';
    for (const field of ['from', 'to']) {
        const { container, input, label } = createStyledInput({
            id: `rovalra-search-filter-${key}-${field}`,
            label: L(field),
        });
        input.type = 'date';
        if (draft.dates[key][field] !== null) {
            input.value = toDateInputValue(draft.dates[key][field]);
        }
        const keepLabelRaised = () =>
            label.classList.add('MuiInputLabel-shrink');
        keepLabelRaised();
        for (const event of ['focus', 'blur', 'input']) {
            input.addEventListener(event, keepLabelRaised);
        }
        input.addEventListener('input', () => {
            draft.dates[key][field] = parseDate(input.value, field === 'to');
        });
        row.appendChild(container);
    }
    return row;
}

function createSortSection(draft, cleanups) {
    const section = document.createElement('div');
    section.className = 'rovalra-search-filters-sort';

    const directionSlot = document.createElement('div');
    const renderDirection = () => {
        if (draft.sort.key === 'relevance') {
            directionSlot.replaceChildren();
            return;
        }
        const isDate = DATES.includes(draft.sort.key);
        directionSlot.replaceChildren(
            createPillToggle({
                options: [
                    {
                        text: L(isDate ? 'newestFirst' : 'highestFirst'),
                        value: 'desc',
                    },
                    {
                        text: L(isDate ? 'oldestFirst' : 'lowestFirst'),
                        value: 'asc',
                    },
                ],
                initialValue: draft.sort.descending ? 'desc' : 'asc',
                onChange: (value) => {
                    draft.sort.descending = value === 'desc';
                },
            }),
        );
    };

    const dropdown = createDropdown({
        items: SORTS.map((key) => ({ value: key, label: L(`sort.${key}`) })),
        initialValue: draft.sort.key,
        onValueChange: (value) => {
            draft.sort.key = value;
            renderDirection();
        },
    });
    dropdown.element.classList.add('rovalra-search-filters-select');
    cleanups.push(dropdown.destroy);

    renderDirection();
    section.append(dropdown.element, directionSlot);
    return section;
}

function createGenreSelect(draft, cleanups) {
    const dropdown = createDropdown({
        items: genreItems,
        initialValue: draft.genre,
        onValueChange: (value) => {
            draft.genre = value;
            draft.genreLabel =
                value === 'any'
                    ? ''
                    : genreItems.find((item) => item.value === value)?.label ||
                      '';
        },
    });
    dropdown.element.classList.add('rovalra-search-filters-select');
    refreshGenres = dropdown.refresh;
    cleanups.push(() => {
        refreshGenres = null;
        dropdown.destroy();
    });
    return dropdown.element;
}

function createFiltersPanel(onApply) {
    let draft = structuredClone(filters);
    let cleanups = [];
    let validators = [];

    const panel = document.createElement('div');
    panel.className =
        'rovalra-search-filters-panel foundation-web-menu bg-surface-100 stroke-standard stroke-default shadow-transient-high radius-large';
    panel.addEventListener('click', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'rovalra-search-filters-header';
    const logo = document.createElement('img');
    logo.src = getAssets().rovalraIcon;
    logo.dataset.rovalraAsset = 'rovalraIcon';
    logo.alt = '';
    logo.width = 24;
    logo.height = 24;
    const title = document.createElement('span');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = L('title');
    header.append(logo, title);

    const body = document.createElement('div');
    body.className = 'rovalra-search-filters-body';

    const actions = document.createElement('div');
    actions.className = 'rovalra-search-filters-actions';
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.className = 'btn-secondary-md btn-min-width';
    resetButton.textContent = L('reset');
    const applyButton = document.createElement('button');
    applyButton.type = 'button';
    applyButton.className = 'btn-cta-md btn-min-width';
    applyButton.textContent = L('apply');
    actions.append(resetButton, applyButton);

    const validateAll = () => {
        applyButton.disabled = !validators
            .map((validate) => validate())
            .every(Boolean);
    };

    const cleanup = () => {
        cleanups.forEach((fn) => fn());
        cleanups = [];
    };

    const renderBody = () => {
        cleanup();
        validators = [];

        const maturity = createPillToggle({
            options: MATURITY_OPTIONS.map((value) => ({
                text: L(`maturity.${value}`),
                value,
            })),
            initialValue: draft.maturity,
            onChange: (value) => {
                draft.maturity = value;
            },
        });

        const left = document.createElement('div');
        left.className = 'rovalra-search-filters-column';
        left.append(
            createSectionTitle(L('sortTitle')),
            createSortSection(draft, cleanups),
            createSectionTitle(L('genreTitle')),
            createGenreSelect(draft, cleanups),
            createSectionTitle(L('maturityTitle')),
            maturity,
            createSectionTitle(L('updatedTitle')),
            createDateRow('updated', draft),
        );

        const right = document.createElement('div');
        right.className = 'rovalra-search-filters-column';
        right.appendChild(createSectionTitle(L('countsTitle')));
        for (const key of RANGES) {
            const { row, validate } = createRangeRow(key, draft, validateAll);
            validators.push(validate);
            right.appendChild(row);
        }
        right.append(
            createSectionTitle(L('releasedTitle')),
            createDateRow('released', draft),
        );

        body.replaceChildren(left, right);
        validateAll();
    };

    resetButton.addEventListener('click', () => {
        draft = createEmptyFilters();
        renderBody();
    });
    applyButton.addEventListener('click', () => {
        if (!applyButton.disabled) onApply(structuredClone(draft));
    });

    renderBody();
    panel.append(header, body, actions);
    panel.rovalraDestroy = cleanup;
    return panel;
}

function buildToolbar() {
    toolbar = document.createElement('div');
    toolbar.className = 'rovalra-search-filters';

    const menu = document.createElement('div');
    menu.className = 'rovalra-search-filters-menu';

    toggleButton = document.createElement('button');
    toggleButton.type = 'button';
    toggleButton.className = 'btn-control-md rovalra-search-filters-toggle';
    toggleButton.setAttribute('aria-expanded', 'false');
    const icon = document.createElement('icon');
    icon.setAttribute('material', '');
    icon.setAttribute('size', '16px');
    icon.textContent = 'filter_list';
    const label = document.createElement('span');
    label.textContent = L('filters');
    toggleCount = document.createElement('span');
    toggleCount.className = 'rovalra-search-filters-badge';
    toggleButton.append(icon, label, toggleCount);

    let panel = null;
    const closePanel = () => {
        panel?.rovalraDestroy?.();
        panel?.remove();
        panel = null;
        panelOpen = false;
        toggleButton.setAttribute('aria-expanded', 'false');
    };

    toggleButton.addEventListener('click', (e) => {
        e.stopPropagation();
        if (panel) {
            closePanel();
            return;
        }
        panel = createFiltersPanel((next) => {
            filters = next;
            chrome.storage.local.set({ [STORAGE_KEY]: filters });
            closePanel();
            if (needsData()) loadTileData();
            applyAll();
        });
        panelOpen = true;
        loadTileData();
        toggleButton.setAttribute('aria-expanded', 'true');
        menu.appendChild(panel);
        const space =
            document.documentElement.clientWidth -
            menu.getBoundingClientRect().left -
            16;
        panel.style.maxWidth = `${Math.max(320, space)}px`;
    });

    document.addEventListener('click', (e) => {
        if (panel && !menu.contains(e.target)) closePanel();
    });
    document.addEventListener('keydown', (e) => {
        if (panel && e.key === 'Escape') closePanel();
    });

    countText = document.createElement('span');
    countText.className = 'rovalra-search-filters-count';

    menu.appendChild(toggleButton);
    toolbar.append(menu, countText);
    updateToolbar();
}

export async function init() {
    if (started) return;
    started = true;
    if (!(await settings.searchFiltersEnabled)) return;

    await t('searchFilters.title');
    filters = await loadFilters();
    genreItems.push({ value: 'any', label: L('allGenres') });
    if (filters.genre !== 'any') addGenre(filters.genre, filters.genreLabel);
    buildToolbar();

    const mount = (page) => {
        const anchor =
            page.querySelector(':scope > .game-search-feed-container') ||
            [...page.children].find((child) => child !== toolbar);
        if (anchor && toolbar.nextElementSibling !== anchor) {
            anchor.before(toolbar);
        }
    };

    observeElement(
        PAGE_SELECTOR,
        (page) => {
            mount(page);
            observeChildren(page, () => mount(page));
        },
        { multiple: true },
    );
    observeElement(LINK_SELECTOR, track, { multiple: true });
}
