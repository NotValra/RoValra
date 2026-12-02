import { callRobloxApiJson } from '../../core/api.js';
import { getPlaceDetails } from '../../core/apis/games.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { ts } from '../../core/locale/i18n.js';
import { observeElement, observeResize } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { showUserListOverlay } from '../../core/ui/userListOverlay.js';
import { createPill } from '../../core/ui/general/pill.js';
import { fetchThumbnails } from '../../core/thumbnail/thumbnails.js';
import { getCachedFriendsList } from '../../core/utils/trackers/friendslist.js';
import { createInteractiveTimestamp } from '../../core/ui/time/time.js';
import { getAuthenticatedUserId } from '../../core/user.js';

const CAROUSEL_SELECTOR = '#game-details-carousel-container';
const CONTAINER_CLASS = 'rovalra-friends-played-container';
const dataCache = new Map();
const resizeObservers = new WeakMap();
const MAX_PREVIEW_AVATARS = 3;
let initialized = false;

async function getCurrentUniverseId() {
    const metaData = document.getElementById('game-detail-meta-data');
    const metaDataUniverseId = Number(metaData?.dataset?.universeId);
    if (Number.isSafeInteger(metaDataUniverseId) && metaDataUniverseId > 0) {
        return metaDataUniverseId;
    }

    const placeId = getPlaceIdFromUrl();
    if (!placeId) return null;

    const placeDetails = await getPlaceDetails(placeId);
    const universeId = Number(placeDetails?.universeId);
    return Number.isSafeInteger(universeId) && universeId > 0
        ? universeId
        : null;
}

async function fetchFriendsWhoPlayed(userId, universeId) {
    const data = await callRobloxApiJson({
        subdomain: 'friends',
        endpoint: `/v1/users/${userId}/friendsWhoPlayed`,
        headers: { 'Roblox-Universe-Id': String(universeId) },
        useBackground: true, //Other wise roblox would get angy
    });

    return (data?.data || [])
        .map((entry) => {
            const timestamp =
                entry.lastPlayedTimestamp ?? entry.LastPlayedTimestamp;
            const lastPlayedMs = timestamp ? Date.parse(timestamp) : NaN;
            return {
                id: Number(entry.friendUserId ?? entry.FriendUserId),
                lastPlayed: Number.isFinite(lastPlayedMs) ? timestamp : null,
                lastPlayedMs: Number.isFinite(lastPlayedMs) ? lastPlayedMs : 0,
            };
        })
        .filter((entry) => Number.isSafeInteger(entry.id) && entry.id > 0)
        .sort((a, b) => b.lastPlayedMs - a.lastPlayedMs);
}

function createPillContent(players, thumbnailMap) {
    const content = document.createElement('span');
    content.className = 'rovalra-friend-ownership-content';

    const avatars = document.createElement('span');
    avatars.className = 'rovalra-friend-ownership-avatars';
    players.slice(0, MAX_PREVIEW_AVATARS).forEach((player) => {
        const thumb = thumbnailMap.get(player.id);
        if (thumb?.state !== 'Completed' || !thumb.imageUrl) return;
        const img = document.createElement('img');
        img.src = thumb.imageUrl;
        img.alt = '';
        avatars.appendChild(img);
    });

    const text = document.createElement('span');
    text.textContent = ts('friendsPlayed.pillLabel', {
        count: players.length.toLocaleString(),
    });

    content.append(avatars, text);
    return content;
}

function showPlayersOverlay({ players, friendMap, thumbnailMap }) {
    showUserListOverlay({
        title: ts('friendsPlayed.overlayTitle', {
            count: players.length.toLocaleString(),
        }),
        users: players,
        knownUsers: friendMap,
        thumbnailMap,
        renderDetails: (player) => {
            if (!player.lastPlayed) return null;
            const lastPlayed = document.createElement('div');
            const label = document.createElement('span');
            label.textContent = `${ts('friendsPlayed.lastPlayed')} `;
            lastPlayed.append(
                label,
                createInteractiveTimestamp(player.lastPlayed),
            );
            return lastPlayed;
        },
    });
}

async function loadData(universeId) {
    let data = dataCache.get(universeId);
    if (data) return data;

    const userId = Number(await getAuthenticatedUserId());
    if (!Number.isSafeInteger(userId) || userId <= 0) return null;

    const players = await fetchFriendsWhoPlayed(userId, universeId);
    if (!players.length) {
        data = { players };
    } else {
        const [cachedFriends, thumbnailMap] = await Promise.all([
            getCachedFriendsList(),
            fetchThumbnails(
                players.map((player) => ({ id: player.id })),
                'AvatarHeadshot',
                '150x150',
            ),
        ]);
        data = {
            players,
            thumbnailMap,
            friendMap: new Map(
                (cachedFriends || []).map((friend) => [
                    Number(friend.id),
                    friend,
                ]),
            ),
        };
    }

    dataCache.set(universeId, data);
    return data;
}

async function addFriendsPlayedPill(carousel) {
    if (carousel.dataset.rovalraFriendsPlayedInjected) return;
    carousel.dataset.rovalraFriendsPlayedInjected = 'loading';

    const container = document.createElement('div');
    container.className = CONTAINER_CLASS;

    try {
        const universeId = await getCurrentUniverseId();
        if (!universeId) {
            delete carousel.dataset.rovalraFriendsPlayedInjected;
            return;
        }

        const data = await loadData(universeId);
        if (!data?.players.length) {
            carousel.dataset.rovalraFriendsPlayedInjected = 'empty';
            return;
        }

        const pill = createPill(
            createPillContent(data.players, data.thumbnailMap),
            ts('friendsPlayed.pillTooltip'),
            { isButton: true, size: 'small' },
        );
        pill.classList.add('rovalra-friend-ownership-pill');
        pill.addEventListener('click', () => showPlayersOverlay(data));

        container.appendChild(pill);
        const mainContent = carousel.parentElement;
        if (!mainContent) {
            delete carousel.dataset.rovalraFriendsPlayedInjected;
            return;
        }
        mainContent
            .querySelectorAll(`:scope > .${CONTAINER_CLASS}`)
            .forEach((el) => el.remove());
        mainContent.classList.add('rovalra-friends-played-host');
        carousel.insertAdjacentElement('afterend', container);

        const syncPosition = () => {
            container.style.top = `${carousel.offsetTop + carousel.offsetHeight + 8}px`;
            container.style.left = `${carousel.offsetLeft}px`;
            container.style.maxWidth = `${carousel.offsetWidth}px`;
        };
        syncPosition();
        resizeObservers.get(carousel)?.unobserve();
        const resizeObserver = observeResize(carousel, () => {
            if (!container.isConnected) {
                resizeObserver.unobserve();
                resizeObservers.delete(carousel);
                return;
            }
            syncPosition();
        });
        resizeObservers.set(carousel, resizeObserver);
        carousel.dataset.rovalraFriendsPlayedInjected = String(universeId);
    } catch (error) {
        delete carousel.dataset.rovalraFriendsPlayedInjected;
        console.warn('RoValra: Failed to load friends who played', error);
    }
}

export async function init() {
    if (initialized) return;
    initialized = true;
    if (!(await settings.friendsPlayedEnabled)) return;

    observeElement(CAROUSEL_SELECTOR, addFriendsPlayedPill, {
        multiple: true,
    });
    observeElement(
        '#friends-who-played-container',
        (element) => {
            element.style.display = 'none';
        },
        { multiple: true },
    );
}
