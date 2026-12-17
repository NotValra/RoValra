import { callRobloxApiJson } from '../../../core/api.js';
import { getUniversesDetails } from '../../../core/apis/games.js';
import { formatPlayerCount } from '../../../core/games/playerCount.js';
import { getUserIdFromUrl } from '../../../core/idExtractor.js';
import { ts } from '../../../core/locale/i18n.js';
import {
    observeChildren,
    observeElement,
} from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import * as CacheHandler from '../../../core/storage/cacheHandler.js';
import { createPill } from '../../../core/ui/general/pill.js';

const GAME_PAGE_SIZE = 50;
const API_BATCH_SIZE = 50;
const OWNER_RANK = 255;
const STAT_CLASS = 'rovalra-creator-stat';
const CACHE_SECTION = 'creatorStats';
// The list of experiences rarely changes, so it is reused for a while instead
// of asking every owned community for its games on each profile visit.
const UNIVERSE_IDS_CACHE_MS = 60 * 60 * 1000;

let headerObserver = null;
let headerChildrenObserver = null;
let renderFrame = 0;
let runId = 0;

function cleanup() {
    headerObserver?.disconnect();
    headerObserver = null;

    headerChildrenObserver?.disconnect();
    headerChildrenObserver = null;

    if (renderFrame) {
        cancelAnimationFrame(renderFrame);
        renderFrame = 0;
    }

    document
        .querySelectorAll(`.${STAT_CLASS}`)
        .forEach((element) => element.remove());
}

function toStatNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) && number >= 0
        ? number
        : 0;
}

function getValidStatNumber(value) {
    const number = Number(value);

    return Number.isFinite(number) && number >= 0
        ? number
        : null;
}

function normalizeProfilePath(pathname) {
    return pathname
        .toLowerCase()
        .replace(
            /^\/[a-z]{2}(?:-[a-z]{2})?\//,
            '/',
        )
        .replace(/\/+$/, '');
}

function isConnectionsLink(link, userId) {
    try {
        const url = new URL(
            link.href,
            window.location.origin,
        );

        return (
            normalizeProfilePath(url.pathname) ===
            `/users/${userId}/friends`
        );
    } catch {
        return false;
    }
}

function findSocialStatsContainer(header, userId) {
    const links = Array.from(
        header.querySelectorAll('a[href]'),
    ).filter((link) =>
        isConnectionsLink(link, userId),
    );

    if (links.length < 2) {
        return null;
    }

    let candidate = links[0].parentElement;

    while (
        candidate &&
        candidate !== header
    ) {
        if (
            links.every((link) =>
                candidate.contains(link),
            )
        ) {
            return candidate;
        }

        candidate = candidate.parentElement;
    }

    return null;
}

// Collects public universe ids from a paged games endpoint.
async function addUniverseIds(
    universeIds,
    endpointBase,
) {
    const seenCursors = new Set();

    let cursor = '';

    while (true) {
        const params = new URLSearchParams({
            accessFilter: '2',
            limit: String(GAME_PAGE_SIZE),
            sortOrder: 'Asc',
        });

        if (cursor) {
            params.set('cursor', cursor);
        }

        const data = await callRobloxApiJson({
            subdomain: 'games',
            endpoint:
                `${endpointBase}?${params.toString()}`,
            method: 'GET',
        });

        const games = Array.isArray(data?.data)
            ? data.data
            : [];

        for (const game of games) {
            const universeId = Number(game?.id);

            if (
                Number.isSafeInteger(universeId) &&
                universeId > 0
            ) {
                universeIds.add(universeId);
            }
        }

        const nextCursor =
            typeof data?.nextPageCursor === 'string'
                ? data.nextPageCursor
                : '';

        if (
            !nextCursor ||
            seenCursors.has(nextCursor)
        ) {
            break;
        }

        seenCursors.add(nextCursor);
        cursor = nextCursor;
    }
}

// Public experiences made by the user and by the communities they own.
async function getCreatedUniverseIds(
    userId,
    ownedGroupIds,
) {
    const cacheKey = `universeIds_${userId}`;
    const cached = await CacheHandler.get(
        CACHE_SECTION,
        cacheKey,
        'session',
        UNIVERSE_IDS_CACHE_MS,
    );

    if (Array.isArray(cached)) {
        return cached;
    }

    const universeIds = new Set();
    let complete = true;

    await addUniverseIds(
        universeIds,
        `/v2/users/${userId}/games`,
    );

    for (const groupId of ownedGroupIds) {
        try {
            await addUniverseIds(
                universeIds,
                `/v2/groups/${groupId}/gamesV2`,
            );
        } catch (error) {
            complete = false;
            console.warn(
                `RoValra: Failed to load experiences for community ${groupId}`,
                error,
            );
        }
    }

    const result = Array.from(universeIds);

    // Only reuse a complete list, so a failed request is retried next time.
    if (complete) {
        CacheHandler.set(CACHE_SECTION, cacheKey, result, 'session');
    }

    return result;
}

async function getCombinedGameStats(
    userId,
    ownedGroupIds,
) {
    const universeIds =
        await getCreatedUniverseIds(
            userId,
            ownedGroupIds,
        );

    if (!universeIds.length) {
        return {
            hasGames: false,
            ccu: 0,
            visits: 0,
        };
    }

    let ccu = 0;
    let visits = 0;

    for (
        let index = 0;
        index < universeIds.length;
        index += API_BATCH_SIZE
    ) {
        const batch = universeIds.slice(
            index,
            index + API_BATCH_SIZE,
        );

        const games =
            await getUniversesDetails(batch);

        if (!games.length) {
            throw new Error(
                'Failed to retrieve universe statistics.',
            );
        }

        for (const game of games) {
            ccu += toStatNumber(game?.playing);
            visits += toStatNumber(game?.visits);
        }
    }

    return {
        hasGames: true,
        ccu,
        visits,
    };
}

async function getUserCommunityMemberships(
    userId,
) {
    const data = await callRobloxApiJson({
        subdomain: 'groups',
        endpoint:
            `/v1/users/${userId}/groups/roles?includeLocked=true`,
        method: 'GET',
    });

    return Array.isArray(data?.data)
        ? data.data
        : [];
}

function isOwnedMembership(membership, userId) {
    if (Number(membership?.role?.rank) === OWNER_RANK) {
        return true;
    }

    return (
        Number(
            membership?.group?.owner?.id ??
                membership?.group?.owner?.userId,
        ) === userId
    );
}

async function getCommunityMemberCount(membership) {
    const inlineCount = getValidStatNumber(
        membership?.group?.memberCount,
    );

    if (inlineCount !== null) {
        return inlineCount;
    }

    const groupId = Number(
        membership?.group?.id,
    );

    if (
        !Number.isSafeInteger(groupId) ||
        groupId <= 0
    ) {
        return null;
    }

    try {
        const group = await callRobloxApiJson({
            subdomain: 'groups',
            endpoint: `/v1/groups/${groupId}`,
            method: 'GET',
        });

        return getValidStatNumber(
            group?.memberCount,
        );
    } catch (error) {
        console.warn(
            `RoValra: Failed to load member count for community ${groupId}`,
            error,
        );
        return null;
    }
}

async function getOwnedCommunityStats(
    ownedMemberships,
) {
    if (!ownedMemberships.length) {
        return {
            hasOwnedCommunities: false,
            members: 0,
        };
    }

    const counts = await Promise.all(
        ownedMemberships.map((membership) =>
            getCommunityMemberCount(
                membership,
            ),
        ),
    );

    const validCounts = counts.filter(
        (count) => count !== null,
    );

    if (!validCounts.length) {
        return {
            hasOwnedCommunities: false,
            members: 0,
        };
    }

    return {
        hasOwnedCommunities: true,
        members: validCounts.reduce(
            (total, count) => total + count,
            0,
        ),
    };
}

function getGroupId(membership) {
    const groupId = Number(
        membership?.group?.id,
    );

    return Number.isSafeInteger(groupId) &&
        groupId > 0
        ? groupId
        : null;
}

async function loadCreatorStats(userId) {
    const membershipResult =
        await getUserCommunityMemberships(
            userId,
        ).then(
            (memberships) => ({
                memberships,
            }),
            (error) => ({ error }),
        );

    const ownedMemberships = (
        membershipResult.memberships || []
    ).filter((membership) =>
        isOwnedMembership(
            membership,
            userId,
        ),
    );

    const ownedGroupIds = ownedMemberships
        .map(getGroupId)
        .filter(Boolean);

    const [gameResult, communityResult] =
        await Promise.allSettled([
            getCombinedGameStats(
                userId,
                ownedGroupIds,
            ),
            membershipResult.error
                ? Promise.reject(
                      membershipResult.error,
                  )
                : getOwnedCommunityStats(
                      ownedMemberships,
                  ),
        ]);

    if (gameResult.status === 'rejected') {
        console.warn(
            'RoValra: Failed to load creator game stats',
            gameResult.reason,
        );
    }

    if (
        communityResult.status === 'rejected'
    ) {
        console.warn(
            'RoValra: Failed to load creator community stats',
            communityResult.reason,
        );
    }

    return {
        games:
            gameResult.status === 'fulfilled'
                ? gameResult.value
                : null,

        communities:
            communityResult.status ===
            'fulfilled'
                ? communityResult.value
                : null,
    };
}

function createStatPill(
    value,
    label,
    tooltip,
    stat,
) {
    const pill = createPill(
        `${formatPlayerCount(value)} ${label}`,
        tooltip,
    );

    pill.classList.add(STAT_CLASS);
    pill.dataset.rovalraCreatorStat = stat;

    return pill;
}

function getRequiredStats(stats) {
    const required = [];

    if (stats.games?.hasGames) {
        required.push('ccu', 'visits');
    }

    if (
        stats.communities
            ?.hasOwnedCommunities
    ) {
        required.push('members');
    }

    return required;
}

function renderStats(
    header,
    userId,
    stats,
) {
    const container =
        findSocialStatsContainer(
            header,
            userId,
        );

    if (!container) {
        return false;
    }

    const requiredStats =
        getRequiredStats(stats);

    if (!requiredStats.length) {
        return true;
    }

    const existing = Array.from(
        container.querySelectorAll(
            `:scope > .${STAT_CLASS}`,
        ),
    );

    const existingStats = new Set(
        existing.map(
            (element) =>
                element.dataset
                    .rovalraCreatorStat,
        ),
    );

    if (
        requiredStats.every((stat) =>
            existingStats.has(stat),
        )
    ) {
        fitRowToFreeSpace(container);
        return true;
    }

    existing.forEach((element) =>
        element.remove(),
    );

    const pills = [];

    if (stats.games?.hasGames) {
        pills.push(
            createStatPill(
                stats.games.ccu,
                ts('creatorStats.ccu'),
                ts(
                    'creatorStats.ccuTooltip',
                ),
                'ccu',
            ),
        );

        pills.push(
            createStatPill(
                stats.games.visits,
                ts('creatorStats.visits'),
                ts(
                    'creatorStats.visitsTooltip',
                ),
                'visits',
            ),
        );
    }

    if (
        stats.communities
            ?.hasOwnedCommunities
    ) {
        pills.push(
            createStatPill(
                stats.communities.members,
                ts('creatorStats.members'),
                ts(
                    'creatorStats.membersTooltip',
                ),
                'members',
            ),
        );
    }

    container.append(...pills);
    fitRowToFreeSpace(container);

    return true;
}

// The profile's action column (Join, Add Friend, ...) is drawn over the right
// side of the header, so the stats row is limited to the space left of it and
// allowed to wrap.
function fitRowToFreeSpace(container) {
    const overlay =
        container.closest('.profile-header-overlay') ||
        container.closest('.user-profile-header')?.parentElement;
    if (!overlay) return;

    container.style.flexWrap = 'wrap';
    container.style.maxWidth = '';

    const row = container.getBoundingClientRect();
    let freeRight = Infinity;

    overlay.querySelectorAll('button').forEach((button) => {
        if (container.contains(button)) return;
        const rect = button.getBoundingClientRect();
        if (!rect.width || rect.left <= row.left + row.width * 0.4) return;
        // Only buttons near the row, not the avatar buttons at the top.
        if (rect.bottom < row.top - 150 || rect.top > row.bottom + 150) {
            return;
        }
        freeRight = Math.min(freeRight, rect.left);
    });

    if (Number.isFinite(freeRight) && freeRight < row.right) {
        container.style.maxWidth = `${Math.max(
            0,
            freeRight - row.left - 16,
        )}px`;
    }
}

let resizeListenerAdded = false;

function fitAllRows() {
    document
        .querySelectorAll(`.${STAT_CLASS}`)
        .forEach((pill) => {
            if (pill.parentElement) {
                fitRowToFreeSpace(pill.parentElement);
            }
        });
}

function scheduleRender(
    header,
    userId,
    stats,
    token,
) {
    if (renderFrame) return;

    renderFrame =
        requestAnimationFrame(() => {
            renderFrame = 0;

            if (
                token !== runId ||
                !header.isConnected ||
                Number(
                    getUserIdFromUrl(),
                ) !== userId
            ) {
                return;
            }

            renderStats(
                header,
                userId,
                stats,
            );
        });
}

async function attachHeader(
    header,
    userId,
    token,
) {
    const stats =
        await loadCreatorStats(userId);

    if (
        token !== runId ||
        !header.isConnected ||
        Number(getUserIdFromUrl()) !==
            userId
    ) {
        return;
    }

    headerChildrenObserver?.disconnect();

    if (!resizeListenerAdded) {
        resizeListenerAdded = true;
        window.addEventListener('resize', fitAllRows);
    }

    headerChildrenObserver =
        observeChildren(header, () => {
            scheduleRender(
                header,
                userId,
                stats,
                token,
            );
        });

    scheduleRender(
        header,
        userId,
        stats,
        token,
    );
}

export async function init() {
    cleanup();

    const token = ++runId;

    if (
        !(await settings.creatorStatsEnabled)
    ) {
        return;
    }

    const userId = Number(
        getUserIdFromUrl(),
    );

    if (
        !Number.isSafeInteger(userId) ||
        userId <= 0
    ) {
        return;
    }

    headerObserver = observeElement(
        '.user-profile-header',
        (header) => {
            attachHeader(
                header,
                userId,
                token,
            ).catch((error) => {
                console.warn(
                    'RoValra: Failed to initialize creator stats',
                    error,
                );
            });
        },
        {
            multiple: false,
            onRemove: () => {
                headerChildrenObserver?.disconnect();
                headerChildrenObserver =
                    null;
            },
        },
    );
}
