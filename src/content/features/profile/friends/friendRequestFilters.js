import { observeElement, observeText } from '../../../core/observer.js';
import { callRobloxApiJson } from '../../../core/api.js';
import { settings } from '../../../core/settings/getSettings.js';
import { ts } from '../../../core/locale/i18n.js';
import { createDropdown } from '../../../core/ui/dropdown.js';
import { createStyledInput } from '../../../core/ui/catalog/input.js';
import { createPillToggle } from '../../../core/ui/general/pillToggle.js';
import { addTooltip } from '../../../core/ui/tooltip.js';
import { showSystemAlert } from '../../../core/ui/roblox/alert.js';
import {
    createThumbnailElement,
    getBatchThumbnails,
} from '../../../core/thumbnail/thumbnails.js';
import { getAssets } from '../../../core/assets.js';
import { createInteractiveTimestamp } from '../../../core/ui/time/time.js';
import { INSIGHT_CASES, RANKING_STRATEGIES } from '../../../core/apis/users.js';
import {
    fetchRateLimited,
    getAllRequests,
    loadAllRequests,
    onRequestsChanged,
    removeRequest,
    setLoadProgressListener,
    trackNativeResponses,
} from '../../../core/apis/friendRequests.js';
import {
    createInlineOriginLabel,
    createOriginLabel,
    createSentLabel,
} from './friendRequestCards.js';

const HEADER_SELECTOR = '.request-tab-header';
export const HEADER_BATCH_SIZE = 25;
export const INSIGHTS_BATCH_SIZE = 100;
const MAX_CONCURRENT_BATCHES = 2;
export const PAGE_SIZE = 36;
const COUNT_API_CAP = 500;

const BADGE_FILTERS = ['plus', 'verified', 'admin'];
export const RANGE_FILTERS = ['mutuals', 'friends', 'followers', 'followings'];
const SORT_KEYS = [
    'sent',
    'mutuals',
    'friends',
    'followers',
    'followings',
    'joined',
];

const userDataCache = new Map();
let filters = createEmptyFilters();
let sort = { key: 'sent', descending: true, native: true };
let renderedMatches = [];
let renderedCount = 0;
let applyToken = 0;
let limitsPromise = null;
let limitsReady = false;

export function createEmptyFilters() {
    return {
        badges: Object.fromEntries(BADGE_FILTERS.map((key) => [key, 'any'])),
        ranges: Object.fromEntries(
            RANGE_FILTERS.map((key) => [key, { min: null, max: null }]),
        ),
        joined: { from: null, to: null },
    };
}

export function countActiveFilters(current) {
    const badges = BADGE_FILTERS.filter(
        (key) => current.badges[key] !== 'any',
    ).length;
    const ranges = RANGE_FILTERS.filter(
        (key) =>
            current.ranges[key].min !== null ||
            current.ranges[key].max !== null,
    ).length;
    const joined =
        current.joined.from !== null || current.joined.to !== null ? 1 : 0;
    return badges + ranges + joined;
}

function hasActiveFilters(current) {
    return countActiveFilters(current) > 0;
}

function isDefaultSort(current) {
    return Boolean(current.native);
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

function updateRequestCount() {
    const title = document.querySelector(`${HEADER_SELECTOR} h2`);
    const cachedRequests = getAllRequests();
    if (!title || !cachedRequests) return;

    for (const node of title.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        const next = node.data.replace(
            /\(\d+\+\)/,
            `(${cachedRequests.length.toLocaleString()})`,
        );
        if (next !== node.data) node.data = next;
    }
}

async function initRequestCount(header) {
    const title = header.querySelector('h2');
    if (!title) return;

    const response = await callRobloxApiJson({
        subdomain: 'friends',
        endpoint: '/v1/user/friend-requests/count',
    }).catch(() => null);
    if (!response || response.count < COUNT_API_CAP) return;

    observeText(title, updateRequestCount);
    updateRequestCount();
}

export function getCachedUser(userId) {
    const key = String(userId);
    if (!userDataCache.has(key)) userDataCache.set(key, {});
    return userDataCache.get(key);
}

// Badges and counts stay cached, they take the most requests to load.
export function clearCachedRelations() {
    for (const user of userDataCache.values()) {
        delete user.joined;
        delete user.followsYou;
    }
}

export async function fetchHeaderBatch(userIds) {
    const response = await fetchRateLimited({
        subdomain: 'apis',
        endpoint: '/profile-platform-api/v1/profiles/batch/get',
        method: 'POST',
        body: {
            profileType: 'User',
            profileIds: userIds,
            components: [{ component: 'UserProfileHeader' }],
        },
    }).catch(() => null);

    for (const userId of userIds) {
        const header =
            response?.profiles?.[userId]?.components?.UserProfileHeader;
        if (!header) continue;
        Object.assign(getCachedUser(userId), {
            hasHeader: true,
            username: header.names?.username || '',
            displayName:
                header.names?.displayName || header.names?.username || '',
            plus: header.isRobloxPlus === true,
            verified: header.isVerified === true,
            admin: header.isRobloxAdmin === true,
            friends:
                header.counts?.isFriendsCountEnabled === false
                    ? null
                    : (header.counts?.friendsCount ?? null),
            followers:
                header.counts?.isFollowersCountEnabled === false
                    ? null
                    : (header.counts?.followersCount ?? null),
            followings:
                header.counts?.isFollowingsCountEnabled === false
                    ? null
                    : (header.counts?.followingsCount ?? null),
        });
    }
    await fetchDeletedNames(userIds);
}

// The profile API replaces the names of deleted users with "Account Deleted".
async function fetchDeletedNames(userIds) {
    const deleted = userIds.filter(
        (id) => getCachedUser(id).username === 'Account Deleted',
    );
    if (deleted.length === 0) return;

    const response = await fetchRateLimited({
        subdomain: 'users',
        endpoint: '/v1/users',
        method: 'POST',
        body: { userIds: deleted.map(Number), excludeBannedUsers: false },
    }).catch(() => null);
    for (const { id, name, displayName } of response?.data || []) {
        Object.assign(getCachedUser(id), { username: name, displayName });
    }
}

export async function fetchInsightsBatch(userIds) {
    const response = await fetchRateLimited({
        subdomain: 'apis',
        endpoint: '/profile-insights-api/v1/multiProfileInsights',
        method: 'POST',
        useBackground: true,
        body: {
            userIds: userIds.map((id) => id.toString()),
            rankingStrategy: RANKING_STRATEGIES.TC_INFO_BOOST,
        },
    }).catch(() => null);
    for (const user of response?.userInsights || []) {
        const find = (insightCase) =>
            (user.profileInsights || []).find(
                (item) => item.insightCase === insightCase,
            );
        const joined = find(INSIGHT_CASES.ACCOUNT_CREATION_DATE)
            ?.accountCreationDateInsight?.accountCreatedDateTime?.seconds;
        const friendsSince = find(INSIGHT_CASES.FRIENDSHIP_AGE)
            ?.friendshipAgeInsight?.friendsSinceDateTime?.seconds;
        const mutuals = find(INSIGHT_CASES.MUTUAL_FRIENDS)?.mutualFriendInsight
            ?.mutualFriends;
        Object.assign(getCachedUser(user.targetUser), {
            joined: joined ? joined * 1000 : null,
            friend: Boolean(friendsSince),
            friendsSince: friendsSince ? friendsSince * 1000 : null,
            mutuals: Object.keys(mutuals || {}).length,
            origin: find(INSIGHT_CASES.FRIEND_REQUEST_ORIGIN)
                ?.friendRequestOriginInsight?.friendRequestOriginSource,
        });
    }
}

export function chunk(ids, size) {
    const chunks = [];
    for (let i = 0; i < ids.length; i += size) {
        chunks.push(ids.slice(i, i + size));
    }
    return chunks;
}

export async function runBatches(batches, onBatchDone) {
    let next = 0;
    const worker = async () => {
        while (next < batches.length) {
            await batches[next++]();
            onBatchDone();
        }
    };
    await Promise.all(
        Array.from(
            { length: Math.min(MAX_CONCURRENT_BATCHES, batches.length) },
            worker,
        ),
    );
}

export const HEADER_KEYS = ['friends', 'followers', 'followings'];

function needsHeaderData(current, sortKey) {
    return (
        BADGE_FILTERS.some((key) => current.badges[key] !== 'any') ||
        HEADER_KEYS.some(
            (key) =>
                current.ranges[key].min !== null ||
                current.ranges[key].max !== null,
        ) ||
        HEADER_KEYS.includes(sortKey)
    );
}

async function enrichUsers(userIds, current, onProgress, sortKey) {
    const needsJoined =
        current.joined.from !== null ||
        current.joined.to !== null ||
        sortKey === 'joined';

    const missingHeader = needsHeaderData(current, sortKey)
        ? userIds.filter((id) => !getCachedUser(id).hasHeader)
        : [];
    const missingJoined = needsJoined
        ? userIds.filter((id) => getCachedUser(id).joined === undefined)
        : [];

    const batches = [
        ...chunk(missingHeader, HEADER_BATCH_SIZE).map(
            (ids) => () => fetchHeaderBatch(ids),
        ),
        ...chunk(missingJoined, INSIGHTS_BATCH_SIZE).map(
            (ids) => () => fetchInsightsBatch(ids),
        ),
    ];
    let done = 0;
    await runBatches(batches, () => onProgress?.(++done, batches.length));
}

export function matchesFilters(values, current) {
    for (const key of BADGE_FILTERS) {
        const mode = current.badges[key];
        if (mode === 'any') continue;
        if (typeof values[key] !== 'boolean') return false;
        if (values[key] !== (mode === 'has')) return false;
    }

    for (const key of RANGE_FILTERS) {
        const { min, max } = current.ranges[key];
        if (min === null && max === null) continue;
        if (typeof values[key] !== 'number') return false;
        if (min !== null && values[key] < min) return false;
        if (max !== null && values[key] > max) return false;
    }

    const { from, to } = current.joined;
    if (from !== null || to !== null) {
        if (typeof values.joined !== 'number') return false;
        if (from !== null && values.joined < from) return false;
        if (to !== null && values.joined > to) return false;
    }

    return true;
}

function getSortValue(request, key) {
    if (key === 'sent') return Date.parse(request.friendRequest?.sentAt);
    if (key === 'mutuals') return request.mutualFriendsList?.length ?? 0;
    return getCachedUser(request.id)[key];
}

export function sortByValue(items, getValue, descending) {
    const direction = descending ? -1 : 1;

    return items
        .map((item, index) => ({ item, index, value: getValue(item) }))
        .sort((a, b) => {
            const aKnown = Number.isFinite(a.value);
            const bKnown = Number.isFinite(b.value);
            if (aKnown !== bKnown) return aKnown ? -1 : 1;
            if (!aKnown || a.value === b.value) return a.index - b.index;
            return (a.value - b.value) * direction;
        })
        .map(({ item }) => item);
}

export function createSortValueLabel(key, value) {
    if (key === 'sent') return null;

    const label = document.createElement('div');
    label.className = 'avatar-card-label rovalra-request-sort-value';

    if (key === 'joined') {
        if (!value) {
            label.textContent = ts('friendRequestFilters.footer.unknown');
            return label;
        }
        label.classList.add('rovalra-request-date');
        label.append(
            document.createTextNode(ts('friendRequestFilters.footer.joined')),
            createInteractiveTimestamp(value),
        );
        return label;
    }

    label.textContent = Number.isFinite(value)
        ? ts(`friendRequestFilters.footer.${key}`, {
              count: value.toLocaleString(),
          })
        : ts('friendRequestFilters.footer.unknown');
    return label;
}

async function respondToRequest(userId, accept, card) {
    const buttons = card.querySelectorAll('button');
    buttons.forEach((button) => (button.disabled = true));

    try {
        await callRobloxApiJson({
            subdomain: 'friends',
            endpoint: `/v1/users/${userId}/${
                accept ? 'accept-friend-request' : 'decline-friend-request'
            }`,
            method: 'POST',
        });
        card.remove();
        removeRequest(userId);
        renderedMatches = renderedMatches.filter(
            (request) => String(request.id) !== String(userId),
        );
        renderedCount = Math.max(0, renderedCount - 1);
    } catch (err) {
        console.error('RoValra: Failed to respond to friend request.', err);
        showSystemAlert(ts('friendRequestFilters.actionFailed'), 'warning');
        buttons.forEach((button) => (button.disabled = false));
    }
}

export function createUserCard(userId, thumbnailData) {
    const user = getCachedUser(userId);
    const profileUrl = `https://www.roblox.com/users/${userId}/profile`;

    const card = document.createElement('li');
    card.className = 'list-item avatar-card rovalra-filtered-request-card';

    const container = document.createElement('div');
    container.className = 'avatar-card-container';

    const content = document.createElement('div');
    content.className = 'avatar-card-content';

    const avatar = document.createElement('div');
    avatar.className = 'avatar avatar-card-fullbody';
    const avatarLink = document.createElement('a');
    avatarLink.className = 'avatar-card-link';
    avatarLink.href = profileUrl;
    const thumbnail = document.createElement('span');
    thumbnail.className = 'thumbnail-2d-container avatar-card-image';
    if (thumbnailData) {
        thumbnail.appendChild(
            createThumbnailElement(thumbnailData, user.displayName || '', ''),
        );
    }
    avatarLink.appendChild(thumbnail);
    avatar.appendChild(avatarLink);

    const caption = document.createElement('div');
    caption.className = 'avatar-card-caption';
    const nameWrapper = document.createElement('span');
    const nameContainer = document.createElement('div');
    nameContainer.className = 'avatar-name-container';
    const nameLink = document.createElement('a');
    nameLink.className = 'text-overflow avatar-name';
    nameLink.href = profileUrl;
    nameLink.textContent = user.displayName || String(userId);
    nameContainer.appendChild(nameLink);
    for (const key of ['verified', 'plus', 'admin']) {
        if (user[key] !== true) continue;
        const badge = createBadgeIcon(key);
        badge.classList.add('rovalra-request-card-badge');
        badge.setAttribute('role', 'img');
        badge.setAttribute(
            'aria-label',
            ts(`friendRequestFilters.badges.${key}`),
        );
        if (key === 'admin') badge.dataset.testid = 'roblox-admin-badge';
        nameContainer.appendChild(badge);
    }
    const usernameLabel = document.createElement('div');
    usernameLabel.className = 'avatar-card-label';
    usernameLabel.textContent = user.username ? `@${user.username}` : '';
    nameWrapper.append(nameContainer, usernameLabel);
    caption.appendChild(nameWrapper);
    content.append(avatar, caption);
    container.appendChild(content);
    card.appendChild(container);

    return { card, container, avatar, caption, nameWrapper };
}

function createRequestCard(request, thumbnailData) {
    const { card, container, caption, nameWrapper } = createUserCard(
        request.id,
        thumbnailData,
    );
    const sortValueLabel = createSortValueLabel(
        sort.key,
        getSortValue(request, sort.key),
    );
    if (sortValueLabel) nameWrapper.appendChild(sortValueLabel);
    if (request.friendRequest?.sentAt) {
        nameWrapper.appendChild(createSentLabel(request.friendRequest.sentAt));
    }

    const mutuals = request.mutualFriendsList?.length ?? 0;
    const originSourceType = request.friendRequest?.originSourceType;
    if (mutuals > 0 && sort.key !== 'mutuals') {
        const footer = document.createElement('div');
        footer.className = 'avatar-card-footer avatar-card-label';
        footer.textContent = ts('friendRequestFilters.footer.mutuals', {
            count: mutuals.toLocaleString(),
        });
        if (originSourceType) {
            footer.prepend(createInlineOriginLabel(originSourceType));
        }
        caption.appendChild(footer);
    } else if (originSourceType) {
        caption.appendChild(createOriginLabel(originSourceType));
    }

    const buttons = document.createElement('div');
    buttons.className = 'avatar-card-btns';
    const ignoreButton = document.createElement('button');
    ignoreButton.type = 'button';
    ignoreButton.className = 'ignore-friend btn-secondary-md btn-min-width';
    ignoreButton.textContent = ts('friendRequestFilters.ignore');
    ignoreButton.addEventListener('click', () =>
        respondToRequest(request.id, false, card),
    );
    const acceptButton = document.createElement('button');
    acceptButton.type = 'button';
    acceptButton.className = 'accept-friend btn-cta-md btn-min-width';
    acceptButton.textContent = ts('friendRequestFilters.accept');
    acceptButton.addEventListener('click', () =>
        respondToRequest(request.id, true, card),
    );
    buttons.append(ignoreButton, acceptButton);

    container.appendChild(buttons);
    return card;
}

function getSection() {
    return document.querySelector(HEADER_SELECTOR)?.closest('.friends-content');
}

function updateStatus(text) {
    const section = getSection();
    if (!section) return;
    let status = section.querySelector('.rovalra-request-filter-status');
    if (!text) {
        status?.remove();
        return;
    }
    if (!status) {
        status = document.createElement('div');
        status.className = 'rovalra-request-filter-status text-secondary';
        section.querySelector(HEADER_SELECTOR)?.after(status);
    }
    status.textContent = text;
}

function restoreNativeList() {
    const section = getSection();
    section?.classList.remove('rovalra-requests-filtered');
    section?.parentElement?.classList.remove(
        'rovalra-requests-filtered-parent',
    );
    section?.querySelector('.rovalra-filtered-requests')?.remove();
    section?.querySelector('.rovalra-filtered-requests-more')?.remove();
    renderedMatches = [];
    renderedCount = 0;
    updateStatus(null);
}

async function renderNextPage() {
    const section = getSection();
    const list = section?.querySelector('.rovalra-filtered-requests');
    if (!list) return;

    const moreButton = section.querySelector('.rovalra-filtered-requests-more');
    if (moreButton?.disabled) return;
    if (moreButton) moreButton.disabled = true;

    const page = renderedMatches.slice(
        renderedCount,
        renderedCount + PAGE_SIZE,
    );
    renderedCount += page.length;

    const ids = page.map((request) => String(request.id));
    const missingHeader = ids.filter((id) => !getCachedUser(id).hasHeader);
    const [thumbnails] = await Promise.all([
        getBatchThumbnails(ids, 'AvatarHeadshot').catch(() => []),
        Promise.all(
            chunk(missingHeader, HEADER_BATCH_SIZE).map(fetchHeaderBatch),
        ),
    ]);
    if (!list.isConnected) return;

    const fragment = document.createDocumentFragment();
    page.forEach((request, index) => {
        fragment.appendChild(createRequestCard(request, thumbnails[index]));
    });
    list.appendChild(fragment);

    if (moreButton) {
        moreButton.disabled = false;
        moreButton.style.display =
            renderedCount < renderedMatches.length ? '' : 'none';
    }
}

function renderMatches(matches) {
    const section = getSection();
    if (!section) return;

    section.querySelector('.rovalra-filtered-requests')?.remove();
    section.querySelector('.rovalra-filtered-requests-more')?.remove();
    section.classList.add('rovalra-requests-filtered');
    section.parentElement?.classList.add('rovalra-requests-filtered-parent');

    renderedMatches = matches;
    renderedCount = 0;

    const list = document.createElement('ul');
    list.className = 'hlist avatar-cards rovalra-filtered-requests';
    section.appendChild(list);

    const moreButton = document.createElement('button');
    moreButton.type = 'button';
    moreButton.className = 'btn-control-md rovalra-filtered-requests-more';
    moreButton.textContent = ts('friendRequestFilters.loadMore');
    moreButton.addEventListener('click', renderNextPage);
    section.appendChild(moreButton);

    renderNextPage();
}

async function applyView() {
    const token = ++applyToken;
    const current = filters;
    const currentSort = sort;

    if (!hasActiveFilters(current) && isDefaultSort(currentSort)) {
        restoreNativeList();
        return;
    }

    try {
        updateStatus(ts('friendRequestFilters.loadingRequests', { count: 0 }));
        setLoadProgressListener((count) => {
            if (token === applyToken) {
                updateStatus(
                    ts('friendRequestFilters.loadingRequests', { count }),
                );
            }
        });
        const requests = [...(await loadAllRequests())];
        setLoadProgressListener(null);
        if (token !== applyToken) return;

        if (limitsPromise) {
            updateStatus(
                ts('friendRequestFilters.checkingRequests', { progress: 0 }),
            );
            await limitsPromise;
            if (token !== applyToken) return;
        }

        await enrichUsers(
            requests.map((request) => String(request.id)),
            current,
            (done, total) => {
                if (token === applyToken) {
                    updateStatus(
                        ts('friendRequestFilters.checkingRequests', {
                            progress: Math.round((done / total) * 100),
                        }),
                    );
                }
            },
            currentSort.key,
        );
        if (token !== applyToken) return;

        const matches = sortByValue(
            requests.filter((request) =>
                matchesFilters(
                    {
                        ...getCachedUser(request.id),
                        mutuals: getSortValue(request, 'mutuals'),
                    },
                    current,
                ),
            ),
            (request) => getSortValue(request, currentSort.key),
            currentSort.descending,
        );
        renderMatches(matches);
        updateStatus(null);
    } catch (err) {
        console.error('RoValra: Failed to filter friend requests.', err);
        if (token === applyToken) {
            updateStatus(null);
            showSystemAlert(ts('friendRequestFilters.loadFailed'), 'warning');
        }
    }
}

export function createSectionTitle(text) {
    const title = document.createElement('div');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = text;
    return title;
}

function createBadgeIcon(key) {
    if (key === 'verified') {
        const wrapper = document.createElement('span');
        wrapper.className = 'rovalra-request-filters-badge-icon';
        const backplate = document.createElement('icon');
        backplate.setAttribute('filled', '');
        backplate.setAttribute('size', 'small');
        backplate.className = 'content-system-emphasis';
        backplate.textContent = 'verified-backplate';
        const check = document.createElement('icon');
        check.setAttribute('filled', '');
        check.setAttribute('size', 'small');
        check.className = 'rovalra-request-filters-verified-check';
        check.textContent = 'verified-check';
        wrapper.append(backplate, check);
        return wrapper;
    }

    const icon = document.createElement('icon');
    icon.setAttribute('size', 'small');
    icon.className = 'rovalra-request-filters-badge-icon';
    icon.textContent = {
        plus: 'roblox-plus',
        admin: 'tilt',
    }[key];
    return icon;
}

export function createToggleRow(label, [has, hasNot], modes, key) {
    const row = document.createElement('div');
    row.className = 'rovalra-request-filters-badge-row';

    const labelElement = document.createElement('span');
    labelElement.className =
        'rovalra-request-filters-badge-label text-body-medium content-default';
    labelElement.append(...label);

    const toggle = createPillToggle({
        options: [
            { text: ts('friendRequestFilters.any'), value: 'any' },
            { text: has, value: 'has' },
            { text: hasNot, value: 'hasNot' },
        ],
        initialValue: modes[key],
        onChange: (value) => {
            modes[key] = value;
        },
    });

    row.append(labelElement, toggle);
    return row;
}

export function createBadgeSelector(draft) {
    const list = document.createElement('div');
    list.className = 'rovalra-request-filters-badges';

    for (const key of BADGE_FILTERS) {
        const labelText = document.createElement('span');
        labelText.textContent = ts(`friendRequestFilters.badges.${key}`);
        list.appendChild(
            createToggleRow(
                [createBadgeIcon(key), labelText],
                [
                    ts('friendRequestFilters.has'),
                    ts('friendRequestFilters.hasNot'),
                ],
                draft.badges,
                key,
            ),
        );
    }

    return list;
}

function getAvailableRange(key) {
    const cachedRequests = getAllRequests();
    if (!cachedRequests?.length) return null;
    if (key !== 'mutuals' && !limitsReady) return null;

    let min = Infinity;
    let max = -Infinity;
    for (const request of cachedRequests) {
        const value =
            key === 'mutuals'
                ? (request.mutualFriendsList?.length ?? 0)
                : getCachedUser(request.id)[key];
        if (typeof value !== 'number') continue;
        min = Math.min(min, value);
        max = Math.max(max, value);
    }
    return Number.isFinite(min) ? { min, max } : null;
}

function getRangeError({ min, max }, available) {
    if (min !== null && max !== null && min > max) {
        return {
            fields: ['min', 'max'],
            message: ts('friendRequestFilters.minAboveMax'),
        };
    }
    if (!available) return null;
    if (min !== null && min > available.max) {
        return {
            fields: ['min'],
            message: ts('friendRequestFilters.limitMax', {
                max: available.max.toLocaleString(),
            }),
        };
    }
    if (max !== null && max < available.min) {
        return {
            fields: ['max'],
            message: ts('friendRequestFilters.limitMin', {
                min: available.min.toLocaleString(),
            }),
        };
    }
    return null;
}

function createNumberInput(id, labelText, value, onInput) {
    const { container, input } = createStyledInput({
        id,
        label: labelText,
        value: value ?? '',
    });
    input.type = 'number';
    input.min = '0';
    input.inputMode = 'numeric';
    input.addEventListener('keydown', (e) => {
        if (['e', 'E', '+', '-', '.'].includes(e.key)) e.preventDefault();
    });
    input.addEventListener('input', () => onInput(parseNumber(input.value)));

    addTooltip(container, () => container.dataset.rovalraError || '', {
        position: 'top',
        shouldShow: () => Boolean(container.dataset.rovalraError),
    });

    return { container, input };
}

function setInputError(container, message) {
    container.classList.toggle('rovalra-input-error', Boolean(message));
    if (message) {
        container.dataset.rovalraError = message;
    } else {
        delete container.dataset.rovalraError;
    }
}

export function createRangeRow(key, draft, onChange, getAvailable) {
    const group = document.createElement('div');
    group.className = 'rovalra-request-filters-range';

    const label = document.createElement('span');
    label.className = 'text-body-medium content-default';
    label.textContent = ts(`friendRequestFilters.ranges.${key}`);

    const inputs = document.createElement('div');
    inputs.className = 'rovalra-request-filters-inputs';
    const containers = {};
    for (const field of ['min', 'max']) {
        const { container } = createNumberInput(
            `rovalra-request-filter-${key}-${field}`,
            ts(`friendRequestFilters.${field}`),
            draft.ranges[key][field],
            (value) => {
                draft.ranges[key][field] = value;
                onChange();
            },
        );
        containers[field] = container;
        inputs.appendChild(container);
    }
    group.append(label, inputs);

    const validate = () => {
        const error = getRangeError(draft.ranges[key], getAvailable?.(key));
        for (const field of ['min', 'max']) {
            setInputError(
                containers[field],
                error?.fields.includes(field) ? error.message : null,
            );
        }
        return !error;
    };

    return { row: group, validate };
}

function toDateInputValue(timestamp) {
    const date = new Date(timestamp);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
}

function createDateInput(id, labelText, value, onInput) {
    const { container, input, label } = createStyledInput({
        id,
        label: labelText,
    });
    input.type = 'date';
    if (value !== null) input.value = toDateInputValue(value);

    const keepLabelRaised = () => label.classList.add('MuiInputLabel-shrink');
    keepLabelRaised();
    for (const event of ['focus', 'blur', 'input']) {
        input.addEventListener(event, keepLabelRaised);
    }

    input.addEventListener('input', () => onInput(input.value));
    return container;
}

async function prefetchLimits(onReady) {
    const requests = await loadAllRequests().catch(() => null);
    if (!requests) return;
    onReady();
    limitsPromise ??= enrichUsers(
        requests.map((request) => String(request.id)),
        createEmptyFilters(),
    )
        .then(() => {
            limitsReady = true;
        })
        .catch(() => {
            limitsPromise = null;
        });
    await limitsPromise;
    onReady();
}

function getDirectionLabels(key) {
    const isDate = key === 'sent' || key === 'joined';
    return {
        desc: ts(
            isDate
                ? 'friendRequestFilters.newestFirst'
                : 'friendRequestFilters.descending',
        ),
        asc: ts(
            isDate
                ? 'friendRequestFilters.oldestFirst'
                : 'friendRequestFilters.ascending',
        ),
    };
}

export function createSortSection(draftSort, dateLabel) {
    const section = document.createElement('div');
    section.className = 'rovalra-request-filters-sort';

    const directionSlot = document.createElement('div');
    const renderDirection = () => {
        const labels = getDirectionLabels(draftSort.key);
        directionSlot.replaceChildren(
            createPillToggle({
                options: [
                    { text: labels.desc, value: 'desc' },
                    { text: labels.asc, value: 'asc' },
                ],
                initialValue: draftSort.descending ? 'desc' : 'asc',
                onChange: (value) => {
                    draftSort.native = false;
                    draftSort.descending = value === 'desc';
                },
            }),
        );
    };

    const dropdown = createDropdown({
        items: SORT_KEYS.map((key) => ({
            value: key,
            label:
                key === 'sent'
                    ? dateLabel
                    : ts(`friendRequestFilters.sort.${key}`),
        })),
        initialValue: draftSort.key,
        onValueChange: (value) => {
            draftSort.native = false;
            draftSort.key = value;
            renderDirection();
        },
    });
    dropdown.element.classList.add('rovalra-request-filters-sort-select');

    renderDirection();
    section.append(dropdown.element, directionSlot);
    return { section, destroy: dropdown.destroy };
}

export function createPeriodInputs(key, draft) {
    const inputs = document.createElement('div');
    inputs.className = 'rovalra-request-filters-inputs';
    for (const field of ['from', 'to']) {
        inputs.appendChild(
            createDateInput(
                `rovalra-request-filter-${key}-${field}`,
                ts(`friendRequestFilters.${field}`),
                draft[key][field],
                (value) => {
                    draft[key][field] = parseDate(value, field === 'to');
                },
            ),
        );
    }
    return inputs;
}

export function createPanelLayout(titleText) {
    const panel = document.createElement('div');
    panel.className =
        'rovalra-request-filters-panel foundation-web-menu bg-surface-100 stroke-standard stroke-default shadow-transient-high radius-large';
    panel.addEventListener('click', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'rovalra-request-filters-header';
    const logo = document.createElement('img');
    logo.src = getAssets().rovalraIcon;
    logo.dataset.rovalraAsset = 'rovalraIcon';
    logo.alt = '';
    logo.width = 24;
    logo.height = 24;
    const title = document.createElement('span');
    title.className = 'text-heading-small content-emphasis';
    title.textContent = titleText;
    header.append(logo, title);

    const body = document.createElement('div');
    body.className = 'rovalra-request-filters-body';

    const actions = document.createElement('div');
    actions.className = 'rovalra-request-filters-actions';
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.className = 'btn-secondary-md btn-min-width';
    resetButton.textContent = ts('friendRequestFilters.reset');
    const applyButton = document.createElement('button');
    applyButton.type = 'button';
    applyButton.className = 'btn-cta-md btn-min-width';
    applyButton.textContent = ts('friendRequestFilters.apply');
    actions.append(resetButton, applyButton);

    panel.append(header, body, actions);
    return { panel, body, resetButton, applyButton };
}

function createFiltersPanel(onApply) {
    let draft = structuredClone(filters);
    let draftSort = { ...sort, native: false };
    let destroySort = null;
    let validators = [];

    const { panel, body, resetButton, applyButton } = createPanelLayout(
        ts('friendRequestFilters.title'),
    );

    const validateAll = () => {
        const valid = validators.map((validate) => validate()).every(Boolean);
        applyButton.disabled = !valid;
    };

    const renderBody = () => {
        validators = [];
        destroySort?.();
        const sortSection = createSortSection(
            draftSort,
            ts('friendRequestFilters.sort.sent'),
        );
        destroySort = sortSection.destroy;

        const left = document.createElement('div');
        left.className = 'rovalra-request-filters-column';
        left.append(
            createSectionTitle(ts('friendRequestFilters.sortTitle')),
            sortSection.section,
            createSectionTitle(ts('friendRequestFilters.badgesTitle')),
            createBadgeSelector(draft),
        );

        const right = document.createElement('div');
        right.className = 'rovalra-request-filters-column';
        right.appendChild(
            createSectionTitle(ts('friendRequestFilters.countsTitle')),
        );
        for (const key of RANGE_FILTERS) {
            const { row, validate } = createRangeRow(
                key,
                draft,
                validateAll,
                getAvailableRange,
            );
            validators.push(validate);
            right.appendChild(row);
        }

        right.append(
            createSectionTitle(ts('friendRequestFilters.joinedTitle')),
            createPeriodInputs('joined', draft),
        );

        body.replaceChildren(left, right);
        validateAll();
    };

    resetButton.addEventListener('click', () => {
        draft = createEmptyFilters();
        draftSort = { key: 'sent', descending: true, native: true };
        renderBody();
    });
    applyButton.addEventListener('click', () => {
        if (!applyButton.disabled) {
            onApply(structuredClone(draft), { ...draftSort });
        }
    });

    renderBody();
    prefetchLimits(() => {
        if (panel.isConnected) validateAll();
    });

    panel.rovalraDestroy = () => destroySort?.();
    return panel;
}

export function createFilterButton(createPanel, getActiveCount) {
    const wrapper = document.createElement('div');
    wrapper.className = 'rovalra-request-filters';

    const toggleButton = document.createElement('button');
    toggleButton.type = 'button';
    toggleButton.className =
        'see-all-link btn-control-xs btn-min-width rovalra-request-filters-toggle';

    const toggleIcon = document.createElement('icon');
    toggleIcon.setAttribute('material', '');
    toggleIcon.setAttribute('size', '16px');
    toggleIcon.textContent = 'filter_list';
    const toggleLabel = document.createElement('span');
    toggleLabel.textContent = ts('friendRequestFilters.filters');
    const toggleCount = document.createElement('span');
    toggleCount.className = 'rovalra-request-filters-count';
    toggleButton.append(toggleIcon, toggleLabel, toggleCount);

    const updateToggle = () => {
        const count = getActiveCount();
        toggleButton.classList.toggle('rovalra-active', count > 0);
        toggleCount.hidden = count === 0;
        toggleCount.textContent = String(count);
        toggleButton.setAttribute(
            'aria-label',
            count > 0
                ? ts('friendRequestFilters.filtersActive', { count })
                : ts('friendRequestFilters.filters'),
        );
    };
    updateToggle();

    let panel = null;
    const closePanel = () => {
        panel?.rovalraDestroy?.();
        panel?.remove();
        panel = null;
        toggleButton.setAttribute('aria-expanded', 'false');
    };

    toggleButton.addEventListener('click', (e) => {
        e.stopPropagation();
        if (panel) {
            closePanel();
            return;
        }
        panel = createPanel(() => {
            updateToggle();
            closePanel();
        });
        toggleButton.setAttribute('aria-expanded', 'true');
        wrapper.appendChild(panel);
    });

    const handleDocumentClick = (e) => {
        if (!wrapper.isConnected) {
            document.removeEventListener('click', handleDocumentClick);
            return;
        }
        if (panel && !wrapper.contains(e.target)) closePanel();
    };
    document.addEventListener('click', handleDocumentClick);

    wrapper.appendChild(toggleButton);
    return { wrapper, updateToggle, closePanel };
}

function attachFilters(header) {
    if (header.dataset.rovalraRequestFilters) return;
    header.dataset.rovalraRequestFilters = 'true';

    const { wrapper } = createFilterButton(
        (onApplied) =>
            createFiltersPanel((nextFilters, nextSort) => {
                filters = nextFilters;
                sort = nextSort;
                onApplied();
                applyView();
            }),
        () => countActiveFilters(filters) + (isDefaultSort(sort) ? 0 : 1),
    );

    const ignoreAllButton = header.querySelector('.ignore-button');
    if (ignoreAllButton) {
        ignoreAllButton.before(wrapper);
    } else {
        header.appendChild(wrapper);
    }

    initRequestCount(header);
    if (hasActiveFilters(filters) || !isDefaultSort(sort)) applyView();
}

export async function init() {
    if ((await settings.friendRequestFiltersEnabled) === false) return;
    if ((await settings.friendRequestFiltersRequests) === false) return;

    trackNativeResponses();
    onRequestsChanged(updateRequestCount);
    observeElement(HEADER_SELECTOR, attachFilters, {
        onRemove: () => {
            applyToken++;
            renderedMatches = [];
            renderedCount = 0;
        },
    });
}
