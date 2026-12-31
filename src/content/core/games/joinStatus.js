// status codes + messages
import { callRobloxApi } from '../api.js';

export const JoinStatusCode = Object.freeze({
    Retry: 0,
    ServerFound: 1,
    ServerDataLoaded: 2,
    ExperienceDisabled: 3,
    ServerUnavailable: 4,
    ServerUnavailableUnexpectedly: 5,
    ServerFull: 6,
    FollowedUserLeft: 10,
    ExperienceRestricted: 11,
    NoPermission: 12,
    ServerBusy: 13,
    ChannelMismatch: 19,
    SetChannelInternalOnly: 20,
    UnauthorizedPrivacySettings: 21,
    InQueue: 22,
    UserBanned: 23,
});

const PRIVATE_SERVER_MESSAGES = new Set([
    'User lacks access to join private server',
    "Can't join private instance through specific joins",
]);
const RESERVED_SERVER_MESSAGES = new Set([
    'User lacks permissions to join private server',
]);
const FOLLOW_BLOCKED_MESSAGES = new Set([
    'Unauthorized to follow user.',
    'User privacy does not allow join.',
]);
// roblox sends these for unknown internal errors
// dont show anything
const REQUEST_DENIED = /^Unable to join Game [2-8]11$/;
const NOT_AUTHENTICATED = /^Unable to join Game [2-8]12$/;

const CACHE_TTL_MS = 30 * 1000;
const cache = new Map();

function getJoinType(joinScript) {
    const sessionId = joinScript?.sessionId ?? joinScript?.SessionId;
    if (!sessionId) return null;
    try {
        const info = JSON.parse(sessionId);
        return info?.JoinType ?? info?.joinType ?? null;
    } catch {
        return null;
    }
}

export function classifyJoinResponse(data) {
    // api.js fakes status 22 when gamejoin times out
    if (!data || typeof data.status !== 'number' || data.rovalraTimedOut) {
        return { kind: 'unknown' };
    }

    const message = data.message || '';
    if (REQUEST_DENIED.test(message) || NOT_AUTHENTICATED.test(message)) {
        return { kind: 'unknown' };
    }

    const queuePosition = Number(data.queuePosition) || 0;

    if (data.status === JoinStatusCode.InQueue || queuePosition > 0) {
        return { kind: 'queue', position: queuePosition };
    }
    if (data.status === JoinStatusCode.ServerFull) {
        return { kind: 'full' };
    }

    if (
        data.status === JoinStatusCode.Retry ||
        data.status === JoinStatusCode.ServerFound ||
        data.status === JoinStatusCode.ServerDataLoaded ||
        data.status === JoinStatusCode.ServerBusy
    ) {
        switch (getJoinType(data.joinScript)) {
            case 'Specific_PrivateGame':
                return { kind: 'private' };
            // roblox would matchmake u into a different server
            case 'MatchMade':
                return { kind: 'restricted' };
            default:
                return { kind: 'ok' };
        }
    }

    if (data.status === JoinStatusCode.NoPermission) {
        if (PRIVATE_SERVER_MESSAGES.has(message)) return { kind: 'private' };
        if (RESERVED_SERVER_MESSAGES.has(message)) {
            return { kind: 'blocked', reason: 'reserved' };
        }
        if (FOLLOW_BLOCKED_MESSAGES.has(message)) {
            return { kind: 'blocked', reason: 'privacy' };
        }
        return { kind: 'blocked', reason: 'noPermission' };
    }

    if (
        data.status === JoinStatusCode.ChannelMismatch ||
        data.status === JoinStatusCode.SetChannelInternalOnly
    ) {
        return { kind: 'blocked', reason: 'internal' };
    }
    if (
        data.status === JoinStatusCode.UserBanned ||
        data.statusData?.creatorExperienceBan
    ) {
        return { kind: 'blocked', reason: 'banned' };
    }
    if (data.status === JoinStatusCode.UnauthorizedPrivacySettings) {
        return { kind: 'blocked', reason: 'privacy' };
    }
    if (data.status === JoinStatusCode.FollowedUserLeft) {
        return { kind: 'blocked', reason: 'left' };
    }
    if (
        data.status === JoinStatusCode.ExperienceDisabled ||
        data.status === JoinStatusCode.ExperienceRestricted
    ) {
        return { kind: 'blocked', reason: 'experience' };
    }

    return { kind: 'unknown' };
}

async function fetchJoinStatus(userId) {
    try {
        const response = await callRobloxApi({
            subdomain: 'gamejoin',
            endpoint: '/v2/play-with-user',
            method: 'POST',
            body: { userIdToFollow: Number(userId) },
            noCache: true,
        });
        if (!response.ok) return { kind: 'unknown' };
        return classifyJoinResponse(await response.json());
    } catch {
        return { kind: 'unknown' };
    }
}

// one request per user every 30s
export function getJoinStatus(userId) {
    const key = String(userId);
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.promise;

    const promise = fetchJoinStatus(key);
    cache.set(key, { promise, expires: Date.now() + CACHE_TTL_MS });
    promise.then((status) => {
        if (status.kind === 'unknown') cache.delete(key);
    });
    return promise;
}

export function clearJoinStatus(userId) {
    cache.delete(String(userId));
}
