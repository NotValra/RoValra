import {
    getUniversesDetails,
    getUniversesVotes,
} from '../../core/apis/games.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { createButton } from '../../core/ui/buttons.js';
import { createDropdown } from '../../core/ui/dropdown.js';
import {
    bookmarkLabel,
    getBookmarkState,
    subscribeBookmarks,
    init as initBookmarks,
    openCollectionManager,
} from '../games/gameBookmarks.js';
import { DEFAULT_CATEGORY_ID } from '../../../shared/gameBookmarks.js';

const TOPIC_ID = 10000013059;
const SUB_ID = 'rovalra-bookmarked-games';
const HEADER_SELECTOR =
    '#HomeContainer .home-sort-header-container, #HomeContainer .game-sort-header-container, #HomeContainer .container-header, #HomeContainer .rovalra-sdui-extra-row [data-testid="section-header"]';
let initialized = false;
let selectedCategory = 'all';
let generation = 0;
let games = [];
let lastIds = '';
let emptyFilter = false;
const renderedContainers = new WeakSet();

function publish() {
    const state = getBookmarkState();
    let filtered = games.filter(
        (game) =>
            selectedCategory === 'all' ||
            state.bookmarks[game.universeId]?.categoryIds.includes(
                selectedCategory,
            ),
    );
    // Collections carry their own order so the carousel mirrors the manager.
    if (selectedCategory !== 'all') {
        const category = state.categories.find(
            (item) => item.id === selectedCategory,
        );
        const order = category?.gameOrder || [];
        const position = (game) => {
            const index = order.indexOf(game.universeId);
            return index < 0 ? Number.MAX_SAFE_INTEGER : index;
        };
        filtered = [...filtered].sort(
            (first, second) => position(first) - position(second),
        );
    }
    emptyFilter = filtered.length === 0 && games.length > 0;
    const displayed = emptyFilter ? games : filtered;
    document.dispatchEvent(
        new CustomEvent('rovalra-home-extra-sorts', {
            detail: {
                source: SUB_ID,
                sorts: [
                    {
                        topic: bookmarkLabel('topic'),
                        topicId: TOPIC_ID,
                        subId: SUB_ID,
                        treatmentType: 'Carousel',
                        numberOfRows: 1,
                        topicLayoutData: { hideSeeAll: 'true', linkPath: '' },
                        rovalraKeepEmpty: true,
                        rovalraPlaceholder: {
                            title: bookmarkLabel('noneYet'),
                        },
                        games: displayed,
                        recommendationList: displayed.map((game) => ({
                            contentType: 'Game',
                            contentId: game.universeId,
                            contentStringId: '',
                            contentMetadata: {},
                            analyticsData: {},
                        })),
                        nextPageTokenForTopic: null,
                        analyticsData: {},
                    },
                ],
            },
        }),
    );
    enhanceHeaders();
}

async function refresh() {
    const version = ++generation;
    const state = getBookmarkState();
    if (
        selectedCategory !== 'all' &&
        !state.categories.some((category) => category.id === selectedCategory)
    )
        selectedCategory = 'all';
    const ids = Object.keys(state.bookmarks).sort();
    if (lastIds === ids.join(',') && games.length) {
        publish();
        return;
    }
    const nextGames = [];
    for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50).map(Number);
        const [details, votes] = await Promise.all([
            getUniversesDetails(chunk),
            getUniversesVotes(chunk),
        ]);
        const votesById = new Map(votes.map((vote) => [vote.universeId, vote]));
        for (const game of details) {
            const vote = votesById.get(game.id);
            nextGames.push({
                ...game,
                universeId: game.id,
                playerCount: game.playing,
                totalUpVotes: vote?.upVotes || 0,
                totalDownVotes: vote?.downVotes || 0,
            });
        }
    }
    if (version !== generation) return;
    games = nextGames;
    lastIds = ids.join(',');
    publish();
}

function enhanceHeaders() {
    for (const header of document.querySelectorAll(HEADER_SELECTOR)) {
        const sduiRow = header.closest('.rovalra-sdui-extra-row');
        if (sduiRow) {
            if (sduiRow.dataset.rovalraSortSubId !== SUB_ID) continue;
        } else if (!header.textContent.includes(bookmarkLabel('topic'))) {
            continue;
        }
        const wrapper =
            sduiRow || header.closest('.game-sort-carousel-wrapper');
        if (wrapper) {
            wrapper.classList.toggle('rovalra-bookmarks-empty', emptyFilter);
            let empty = wrapper.querySelector(
                '.rovalra-bookmarks-empty-message',
            );
            if (!empty) {
                empty = document.createElement('p');
                empty.className = 'rovalra-bookmarks-empty-message';
                empty.textContent = bookmarkLabel('empty');
                empty.setAttribute('role', 'status');
                wrapper.append(empty);
            }
            empty.hidden = !emptyFilter;
        }
        header.classList.add('rovalra-bookmarked-games-header');
        const signature = JSON.stringify(getBookmarkState().categories);
        const existing = header.querySelector('.rovalra-bookmark-controls');
        if (existing?.dataset.categories === signature) {
            existing._rovalraSetValue?.(selectedCategory);
            continue;
        }
        existing?._rovalraDestroy?.();
        const controls = document.createElement('div');
        controls.className = 'rovalra-bookmark-controls';
        const dropdown = createDropdown({
            items: [
                { value: 'all', label: bookmarkLabel('all') },
                ...getBookmarkState().categories.map((category) => ({
                    value: category.id,
                    label: filterLabel(category.id),
                })),
            ],
            initialValue: selectedCategory,
            onValueChange: (value) => {
                selectedCategory = value;
                publish();
            },
        });
        const filter = dropdown.element;
        filter.classList.add('rovalra-bookmark-filter');
        dropdown.trigger.setAttribute('aria-label', bookmarkLabel('title'));
        const manage = createButton(bookmarkLabel('manage'));
        manage.type = 'button';
        manage.classList.add('rovalra-bookmark-manage');
        manage.setAttribute('aria-label', bookmarkLabel('manage'));
        manage.addEventListener('click', openCollectionManager);
        controls.append(filter, manage);
        controls._rovalraSetValue = dropdown.setValue;
        controls._rovalraDestroy = () => {
            dropdown.destroy();
            controls.remove();
        };
        controls.dataset.categories = signature;
        header.append(controls);
    }
}

function filterLabel(categoryId) {
    if (categoryId === 'all') return bookmarkLabel('all');
    const category = getBookmarkState().categories.find(
        (item) => item.id === categoryId,
    );
    if (category?.id === DEFAULT_CATEGORY_ID)
        return bookmarkLabel('uncategorized');
    if (!category) return bookmarkLabel('all');
    return `${category.emoji ? `${category.emoji} ` : ''}${category.name}`;
}

export async function init() {
    if (initialized) return;
    initialized = true;
    if ((await settings.gameBookmarksEnabled) === false) return;
    await initBookmarks();
    subscribeBookmarks(() => {
        refresh().catch(console.warn);
    });
    observeElement(HEADER_SELECTOR, enhanceHeaders, { multiple: true });
    observeElement(
        '#HomeContainer [data-testid="text-icon-row-text"]',
        enhanceHeaders,
        { multiple: true },
    );
    observeElement(
        '#HomeContainer a.game-card-link',
        (card) => {
            const container = card.closest('#HomeContainer');
            if (renderedContainers.has(container)) return;
            renderedContainers.add(container);
            requestAnimationFrame(() =>
                document.dispatchEvent(
                    new CustomEvent('rovalra-home-rendered'),
                ),
            );
        },
        { multiple: true },
    );
    await refresh();
}
