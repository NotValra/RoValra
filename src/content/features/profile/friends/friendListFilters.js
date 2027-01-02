import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { ts } from '../../../core/locale/i18n.js';
import { getUserIdFromFriendUrl } from '../../../core/idExtractor.js';
import { getAuthenticatedUserId } from '../../../core/user.js';
import { createDropdown } from '../../../core/ui/dropdown.js';
import { createStyledInput } from '../../../core/ui/catalog/input.js';
import { showSystemAlert } from '../../../core/ui/roblox/alert.js';
import { getBatchThumbnails } from '../../../core/thumbnail/thumbnails.js';
import { getUserProfileData } from '../../../core/apis/users.js';
import {
    clearFriendLists,
    fetchFollowStatuses,
    fetchPresences,
    loadFriendList,
    unfollowUser,
} from '../../../core/apis/friendLists.js';
import {
    FRIEND_REQUEST_ORIGIN_SOURCE_TYPES,
    getFriendRequestOriginText,
} from '../../../core/utils/trackers/friendslist.js';
import {
    chunk,
    clearCachedUsers,
    countActiveFilters,
    createBadgeSelector,
    createEmptyFilters,
    createFilterButton,
    createPanelLayout,
    createPeriodInputs,
    createRangeRow,
    createSectionTitle,
    createSortSection,
    createSortValueLabel,
    createToggleRow,
    createUserCard,
    fetchHeaderBatch,
    fetchInsightsBatch,
    getCachedUser,
    HEADER_BATCH_SIZE,
    HEADER_KEYS,
    INSIGHTS_BATCH_SIZE,
    matchesFilters,
    PAGE_SIZE,
    RANGE_FILTERS,
    runBatches,
    sortByValue,
} from './friendRequestFilters.js';

const HEADER_SELECTOR =
    '.friends-content .container-header:not(.request-tab-header) > .friends-subtitle';
// Some users have millions of followers, so only this many are checked at once.
const LOAD_STEP = 5000;
const PROFILE_BATCH_SIZE = 50;
const STATUSES = ['offline', 'website', 'playing', 'studio'];
const STATUS_ICONS = [
    '',
    'online icon-online',
    'game icon-game',
    'studio icon-studio',
];

const TABS = {
    '#!/friends': {
        type: 'friends',
        setting: 'friendRequestFiltersFriends',
        relations: ['followsYou', 'youFollow', 'deleted'],
    },
    '#!/following': {
        type: 'followings',
        setting: 'friendRequestFiltersFollowing',
        relations: ['followsYou', 'friend', 'deleted'],
    },
    '#!/followers': {
        type: 'followers',
        setting: 'friendRequestFiltersFollowers',
        relations: ['youFollow', 'friend', 'deleted'],
    },
};

const isPeriodActive = ({ from, to }) => from !== null || to !== null;
const isRangeActive = ({ min, max }) => min !== null || max !== null;

function createDefaultView(tab) {
    return {
        filters: {
            ...createEmptyFilters(),
            relations: Object.fromEntries(
                tab.relations.map((key) => [key, 'any']),
            ),
            friendsSince: { from: null, to: null },
            status: 'any',
            origin: 'any',
            search: '',
        },
        sort: { key: 'sent', descending: true, native: true },
    };
}

function countActive({ filters, sort }) {
    return (
        countActiveFilters(filters) +
        Object.values(filters.relations).filter((mode) => mode !== 'any')
            .length +
        [
            isPeriodActive(filters.friendsSince),
            filters.status !== 'any',
            filters.origin !== 'any',
            filters.search,
            !sort.native,
        ].filter(Boolean).length
    );
}

async function fetchFollowBatch(userIds) {
    for (const user of await fetchFollowStatuses(userIds)) {
        getCachedUser(user.userId).followsYou = user.isFollowed;
        getCachedUser(user.userId).youFollow = user.isFollowing;
    }
}

async function fetchPresenceBatch(userIds) {
    for (const presence of await fetchPresences(userIds)) {
        getCachedUser(presence.userId).presence = presence;
    }
}

async function fetchDeletedBatch(userIds) {
    const response = await getUserProfileData(userIds);
    for (const profile of response?.profileDetails || []) {
        getCachedUser(profile.userId).deleted = profile.isDeleted === true;
    }
}

// Only the data the current filters and sort need gets requested. `key` is the
// cached value that shows a user was already looked up.
function getLookups({ badges, ranges, relations, ...filters }, sortKey) {
    const usesRelation = (key) => (relations[key] ?? 'any') !== 'any';
    return [
        {
            key: 'hasHeader',
            size: HEADER_BATCH_SIZE,
            load: fetchHeaderBatch,
            needed:
                filters.search ||
                HEADER_KEYS.includes(sortKey) ||
                HEADER_KEYS.some((key) => isRangeActive(ranges[key])) ||
                Object.values(badges).some((mode) => mode !== 'any'),
        },
        {
            key: 'joined',
            size: INSIGHTS_BATCH_SIZE,
            load: fetchInsightsBatch,
            needed:
                ['mutuals', 'joined', 'friendsSince'].includes(sortKey) ||
                isRangeActive(ranges.mutuals) ||
                isPeriodActive(filters.joined) ||
                isPeriodActive(filters.friendsSince) ||
                filters.origin !== 'any' ||
                usesRelation('friend'),
        },
        {
            key: 'followsYou',
            size: INSIGHTS_BATCH_SIZE,
            load: fetchFollowBatch,
            needed: usesRelation('followsYou') || usesRelation('youFollow'),
        },
        // Changes all the time, so it's never reused.
        {
            key: 'presence',
            size: INSIGHTS_BATCH_SIZE,
            load: fetchPresenceBatch,
            needed: filters.status !== 'any',
        },
        {
            key: 'deleted',
            size: PROFILE_BATCH_SIZE,
            load: fetchDeletedBatch,
            needed: usesRelation('deleted'),
        },
    ].filter((lookup) => lookup.needed);
}

function matchesView(userId, filters) {
    const user = getCachedUser(userId);
    const { from, to } = filters.friendsSince;
    const search = filters.search.replace(/^@/, '').toLowerCase();

    return (
        matchesFilters(user, filters) &&
        Object.entries(filters.relations).every(
            ([key, mode]) => mode === 'any' || user[key] === (mode === 'has'),
        ) &&
        (!isPeriodActive(filters.friendsSince) ||
            (user.friendsSince &&
                user.friendsSince >= (from ?? 0) &&
                user.friendsSince <= (to ?? Infinity))) &&
        (filters.status === 'any' ||
            STATUSES[user.presence?.userPresenceType] === filters.status) &&
        (filters.origin === 'any' || String(user.origin) === filters.origin) &&
        [user.username, user.displayName].some((name) =>
            (name || '').toLowerCase().includes(search),
        )
    );
}

// Same menu as on Roblox's own following cards.
function createUnfollowMenu(userId, card) {
    const menu = document.createElement('div');
    menu.className = 'avatar-card-menu';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-generic-more-sm';
    button.setAttribute('aria-label', ts('common.more'));
    const icon = document.createElement('span');
    icon.className = 'icon-more';
    button.appendChild(icon);
    menu.appendChild(button);

    const popover = document.createElement('div');
    popover.className = 'popover bottom in rovalra-unfollow-popover';
    const list = document.createElement('ul');
    list.className = 'dropdown-menu';
    const item = document.createElement('li');
    const unfollowButton = document.createElement('a');
    unfollowButton.textContent = ts('friendListFilters.unfollow');
    item.appendChild(unfollowButton);
    list.appendChild(item);
    popover.appendChild(list);

    button.addEventListener('click', () => {
        if (popover.isConnected) return;
        menu.appendChild(popover);
        // Added late so the click that opens the menu doesn't close it.
        setTimeout(() =>
            document.addEventListener('click', () => popover.remove(), {
                once: true,
            }),
        );
    });
    unfollowButton.addEventListener('click', async () => {
        button.disabled = true;
        try {
            await unfollowUser(userId);
            card.remove();
        } catch (err) {
            console.error('RoValra: Failed to unfollow user.', err);
            showSystemAlert(ts('friendListFilters.unfollowFailed'), 'warning');
            button.disabled = false;
        }
    });
    return menu;
}

// Uses the same markup as Roblox so features like Friends Since and Bulk
// Unfriend work on these cards too.
function createFriendCard(userId, thumbnail, sortKey, hasUnfollow) {
    const { card, avatar, caption, nameWrapper } = createUserCard(
        userId,
        thumbnail,
    );
    const { presence, ...user } = getCachedUser(userId);
    const status = presence?.userPresenceType ?? 0;
    card.id = userId;
    if (hasUnfollow) {
        caption.classList.add('has-menu');
        caption.after(createUnfollowMenu(userId, card));
    }

    const statusIcon = document.createElement('div');
    statusIcon.className = 'avatar-status';
    if (STATUS_ICONS[status]) {
        const icon = document.createElement('span');
        icon.className = STATUS_ICONS[status];
        statusIcon.appendChild(icon);
    }
    avatar.appendChild(statusIcon);

    const isPlaying = status === 2 && presence.rootPlaceId;
    const statusText = document.createElement(isPlaying ? 'a' : 'span');
    statusText.textContent =
        (status >= 2 && presence.lastLocation) ||
        ts(`common.${STATUSES[status] || 'offline'}`);
    if (isPlaying) {
        statusText.className = 'avatar-status-link text-link';
        statusText.href = `https://www.roblox.com/games/${presence.rootPlaceId}`;
    }
    const statusLabel = document.createElement('div');
    statusLabel.className = 'avatar-card-label';
    statusLabel.appendChild(statusText);
    nameWrapper.appendChild(statusLabel);

    if (sortKey && sortKey !== 'friendsSince') {
        nameWrapper.appendChild(createSortValueLabel(sortKey, user[sortKey]));
    }
    return card;
}

function createPanel(tab, view, onApply) {
    let draft = structuredClone(view.filters);
    let draftSort = { ...view.sort, native: false };
    let dropdowns = [];
    const { panel, body, resetButton, applyButton } = createPanelLayout(
        ts(`friendListFilters.title.${tab.type}`),
    );
    const destroyDropdowns = () => dropdowns.forEach((item) => item.destroy());
    const apply = () => {
        if (!applyButton.disabled) onApply({ filters: draft, sort: draftSort });
    };

    const createSelect = (key, options) => {
        const dropdown = createDropdown({
            items: [
                { value: 'any', label: ts('friendRequestFilters.any') },
                ...options,
            ],
            initialValue: draft[key],
            onValueChange: (value) => (draft[key] = value),
        });
        dropdown.element.classList.add('rovalra-request-filters-sort-select');
        dropdowns.push(dropdown);
        return dropdown.element;
    };

    const createStatusSection = () => [
        createSectionTitle(ts('friendListFilters.statusTitle')),
        createSelect(
            'status',
            STATUSES.map((value) => ({ value, label: ts(`common.${value}`) })),
        ),
    ];

    const createColumn = (...children) => {
        const column = document.createElement('div');
        column.className = 'rovalra-request-filters-column';
        column.append(...children);
        return column;
    };

    const renderBody = () => {
        destroyDropdowns();
        const sort = createSortSection(
            draftSort,
            ts(`friendListFilters.sort.${tab.type}`),
        );
        dropdowns = [sort];

        const relations = document.createElement('div');
        relations.className = 'rovalra-request-filters-badges';
        for (const key of tab.relations) {
            relations.appendChild(
                createToggleRow(
                    [ts(`friendListFilters.relations.${key}`)],
                    [ts('friendListFilters.yes'), ts('friendListFilters.no')],
                    draft.relations,
                    key,
                ),
            );
        }

        const validate = () => {
            applyButton.disabled = !ranges
                .map((range) => range.validate())
                .every(Boolean);
        };
        const ranges = RANGE_FILTERS.map((key) =>
            createRangeRow(key, draft, validate),
        );

        const search = createStyledInput({
            id: 'rovalra-request-filter-search',
            label: ts('friendListFilters.search'),
            value: draft.search,
        });
        search.input.addEventListener('input', () => {
            draft.search = search.input.value.trim();
        });
        search.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') apply();
        });

        body.replaceChildren(
            createColumn(
                createSectionTitle(ts('friendRequestFilters.sortTitle')),
                sort.section,
                createSectionTitle(ts('friendRequestFilters.badgesTitle')),
                createBadgeSelector(draft),
                createSectionTitle(ts('friendListFilters.relationsTitle')),
                relations,
                ...(tab.type === 'followers' ? [] : createStatusSection()),
            ),
            createColumn(
                createSectionTitle(ts('friendRequestFilters.countsTitle')),
                ...ranges.map((range) => range.row),
                createSectionTitle(ts('friendRequestFilters.joinedTitle')),
                createPeriodInputs('joined', draft),
                createSectionTitle(ts('friendListFilters.friendsSinceTitle')),
                createPeriodInputs('friendsSince', draft),
                createSectionTitle(ts('friendListFilters.originTitle')),
                createSelect(
                    'origin',
                    Object.values(FRIEND_REQUEST_ORIGIN_SOURCE_TYPES).map(
                        (id) => ({
                            value: String(id),
                            label: getFriendRequestOriginText(id),
                        }),
                    ),
                ),
                // Roblox already has a search on the friends tab.
                ...(tab.type === 'friends'
                    ? []
                    : [
                          createSectionTitle(ts('friendListFilters.nameTitle')),
                          search.container,
                      ]),
            ),
        );
        validate();
    };

    resetButton.addEventListener('click', () => {
        ({ filters: draft, sort: draftSort } = createDefaultView(tab));
        renderBody();
    });
    applyButton.addEventListener('click', apply);

    renderBody();
    panel.rovalraDestroy = destroyDropdowns;
    return panel;
}

function attachFilters(header, tab, userId) {
    const section = header.closest('.friends-content');
    let applyToken = 0;
    let results = [];
    tab.view ??= createDefaultView(tab);

    // Friends may have been added or removed on another tab.
    clearFriendLists();
    clearCachedUsers();

    const createButton = (className, text, onClick) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = ts(text);
        button.addEventListener('click', onClick);
        return button;
    };

    const clearResults = () => {
        results.forEach((element) => element.remove());
        results = [];
        section.classList.remove('rovalra-requests-filtered');
        section.parentElement?.classList.remove(
            'rovalra-requests-filtered-parent',
        );
    };

    const status = document.createElement('div');
    status.className = 'rovalra-request-filter-status text-secondary';
    const setStatus = (...content) => {
        status.replaceChildren(...content);
        if (content.length > 0)
            header.parentElement.parentElement.after(status);
        else status.remove();
    };

    const renderResults = (userIds, sortKey) => {
        clearResults();
        const list = document.createElement('ul');
        list.className = 'hlist avatar-cards rovalra-filtered-requests';
        let rendered = 0;

        const renderNextPage = async () => {
            const page = userIds.slice(rendered, rendered + PAGE_SIZE);
            rendered += page.length;
            moreButton.disabled = true;

            const [thumbnails] = await Promise.all([
                getBatchThumbnails(page, 'AvatarHeadshot').catch(() => []),
                page.length > 0 && fetchPresenceBatch(page).catch(() => null),
                ...chunk(
                    page.filter((id) => !getCachedUser(id).hasHeader),
                    HEADER_BATCH_SIZE,
                ).map(fetchHeaderBatch),
            ]);
            list.append(
                ...page.map((id, index) =>
                    createFriendCard(
                        id,
                        thumbnails[index],
                        sortKey,
                        tab.type === 'followings',
                    ),
                ),
            );
            moreButton.disabled = false;
            moreButton.style.display = rendered < userIds.length ? '' : 'none';
        };
        const moreButton = createButton(
            'btn-control-md rovalra-filtered-requests-more',
            'friendRequestFilters.loadMore',
            renderNextPage,
        );

        results = [list, moreButton];
        section.append(...results);
        section.classList.add('rovalra-requests-filtered');
        section.parentElement?.classList.add(
            'rovalra-requests-filtered-parent',
        );
        renderNextPage();
    };

    const applyView = async (limit = LOAD_STEP) => {
        const token = ++applyToken;
        const isCancelled = () => token !== applyToken;
        const { filters, sort } = tab.view;
        if (countActive(tab.view) === 0) {
            clearResults();
            setStatus();
            return;
        }

        const isFriends = tab.type === 'friends';
        const dateKey = isFriends ? 'friendsSince' : null;
        const sortKey = sort.key === 'sent' ? dateKey : sort.key;
        const showProgress = (key, values) => {
            if (!isCancelled())
                setStatus(ts(`friendListFilters.${key}`, values));
        };

        try {
            showProgress('loading', { count: 0 });
            const { ids, complete } = await loadFriendList(userId, tab.type, {
                newestFirst: isFriends || Boolean(sortKey) || sort.descending,
                limit,
                isCancelled,
                onProgress: (count) =>
                    showProgress('loading', { count: count.toLocaleString() }),
            });

            const lookups = getLookups(filters, sortKey);
            const batches = lookups.flatMap(({ key, size, load }) =>
                chunk(
                    ids.filter(
                        (id) =>
                            key === 'presence' ||
                            getCachedUser(id)[key] === undefined,
                    ),
                    size,
                ).map((batch) => async () => {
                    if (!isCancelled()) await load(batch).catch(console.error);
                }),
            );
            let done = 0;
            await runBatches(batches, () =>
                showProgress('checking', {
                    progress: Math.round((++done / batches.length) * 100),
                }),
            );
            if (isCancelled()) return;

            let matches = ids.filter((id) => matchesView(id, filters));
            if (sortKey) {
                matches = sortByValue(
                    matches,
                    (id) => getCachedUser(id)[sortKey],
                    sort.descending,
                );
            }
            renderResults(matches, sortKey);

            const missing = ids.filter((id) =>
                lookups.some(({ key }) => getCachedUser(id)[key] === undefined),
            ).length;
            const messages = [
                !complete &&
                    ts('friendListFilters.partial', {
                        count: ids.length.toLocaleString(),
                    }),
                missing > 0 &&
                    ts('friendListFilters.missing', { count: missing }),
                matches.length === 0 && ts('friendListFilters.noMatches'),
            ].filter(Boolean);
            if (messages.length === 0) setStatus();
            else setStatus(messages.join(' '));
            if (!complete) {
                status.appendChild(
                    createButton(
                        'btn-control-xs rovalra-friend-list-check-more',
                        'friendListFilters.checkMore',
                        () => applyView(ids.length + LOAD_STEP),
                    ),
                );
            }
        } catch (err) {
            if (isCancelled()) return;
            console.error('RoValra: Failed to filter friend list.', err);
            setStatus();
            showSystemAlert(ts('friendListFilters.loadFailed'), 'warning');
        }
    };

    const { wrapper, updateToggle, closePanel } = createFilterButton(
        (onApplied) =>
            createPanel(tab, tab.view, (view) => {
                tab.view = view;
                onApplied();
                applyView();
            }),
        () => countActive(tab.view),
    );
    wrapper.classList.add('rovalra-friend-list-filters');
    const nativeSearch = header.querySelector('.friends-filter');
    if (nativeSearch) nativeSearch.before(wrapper);
    else header.appendChild(wrapper);

    // Roblox's own search and Trusted filter only change the native list.
    const showNativeList = (selector) => (e) => {
        if (!e.target.closest(selector)) return;
        tab.view = createDefaultView(tab);
        updateToggle();
        applyView();
    };
    section.addEventListener('input', showNativeList('.friends-filter'));
    section.addEventListener(
        'click',
        showNativeList('.chip-filters-container button'),
    );

    applyView();
    return () => {
        applyToken++;
        closePanel();
    };
}

export async function init() {
    if ((await settings.friendRequestFiltersEnabled) === false) return;

    const ownerId = await getUserIdFromFriendUrl();
    const userId = await getAuthenticatedUserId();
    if (!userId || (ownerId && ownerId !== String(userId))) return;

    const detachers = new Map();
    observeElement(
        HEADER_SELECTOR,
        async (header) => {
            const tab = TABS[window.location.hash || '#!/friends'];
            if (!tab || (await settings[tab.setting]) === false) return;
            if (!header.isConnected || detachers.has(header)) return;
            detachers.set(header, attachFilters(header, tab, userId));
        },
        {
            multiple: true,
            onRemove: (header) => {
                detachers.get(header)?.();
                detachers.delete(header);
            },
        },
    );
}
