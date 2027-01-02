import { callRobloxApiJson } from '../api.js';
import { fetchRateLimited } from './friendRequests.js';

const lists = new Map();

async function fetchNextPage(list, userId, type, newestFirst) {
    const isFriends = type === 'friends';
    const params = new URLSearchParams({ limit: isFriends ? '50' : '100' });
    if (!isFriends) params.set('sortOrder', newestFirst ? 'Desc' : 'Asc');
    if (list.cursor) params.set('cursor', list.cursor);

    const response = await fetchRateLimited({
        subdomain: 'friends',
        endpoint: `/v1/users/${userId}/${isFriends ? 'friends/find' : type}?${params}`,
    });
    for (const { id } of response.PageItems || response.data || []) {
        if (id > 0) list.ids.add(String(id));
    }
    const cursor = response.NextCursor || response.nextPageCursor || null;
    list.complete = !cursor || cursor === list.cursor;
    list.cursor = cursor;
}

// type is friends, followers or followings. The last two have no dates, but
// Roblox returns them in the order they were followed.
export async function loadFriendList(
    userId,
    type,
    { newestFirst, limit, onProgress, isCancelled },
) {
    const key = `${type}:${newestFirst}`;
    if (!lists.has(key)) {
        lists.set(key, { ids: new Set(), cursor: null, complete: false });
    }
    const list = lists.get(key);

    while (!list.complete && list.ids.size < limit && !isCancelled()) {
        list.pending ??= fetchNextPage(list, userId, type, newestFirst).finally(
            () => (list.pending = null),
        );
        await list.pending;
        onProgress(list.ids.size);
    }
    return { ids: [...list.ids], complete: list.complete };
}

export function clearFriendLists() {
    lists.clear();
}

export async function fetchFollowStatuses(userIds) {
    const response = await fetchRateLimited({
        subdomain: 'friends',
        endpoint: '/v1/user/following-exists',
        method: 'POST',
        body: { targetUserIds: userIds.map(Number) },
    });
    return response.followings || [];
}

export async function fetchPresences(userIds) {
    const response = await fetchRateLimited({
        subdomain: 'presence',
        endpoint: '/v1/presence/users',
        method: 'POST',
        body: { userIds: userIds.map(Number) },
    });
    return response.userPresences || [];
}

export async function fetchDeletedStatuses(userIds) {
    const response = await fetchRateLimited({
        subdomain: 'apis',
        endpoint: '/user-profile-api/v1/user/profiles/get-profiles',
        method: 'POST',
        useBackground: true,
        body: { userIds, fields: ['isDeleted'] },
    });
    return response.profileDetails || [];
}

export async function unfollowUser(userId) {
    await callRobloxApiJson({
        subdomain: 'friends',
        endpoint: `/v1/users/${userId}/unfollow`,
        method: 'POST',
    });
    clearFriendLists();
}
