import { callRobloxApiJson } from '../api.js';

const STORAGE_KEY = 'rovalra_webClientVersion';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const VERSION_REGEX = /^version-[0-9a-f]{16}$/;

let pendingVersion = null;

async function fetchWebClientVersion() {
    const data = await callRobloxApiJson({
        subdomain: 'clientsettingscdn',
        endpoint: '/v2/client-version/WebClientApp',
        method: 'GET',
        credentials: 'omit',
    });
    const version = data?.clientVersionUpload;
    if (!VERSION_REGEX.test(version)) {
        throw new Error(`Unexpected web client version: ${version}`);
    }
    await chrome.storage.local.set({
        [STORAGE_KEY]: { version, fetchedAt: Date.now() },
    });
    return version;
}

async function resolveWebClientVersion() {
    const { [STORAGE_KEY]: cached } =
        await chrome.storage.local.get(STORAGE_KEY);
    const cachedVersion = VERSION_REGEX.test(cached?.version)
        ? cached.version
        : null;

    if (cachedVersion && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return cachedVersion;
    }

    try {
        return await fetchWebClientVersion();
    } catch (error) {
        if (cachedVersion) return cachedVersion;
        throw error;
    }
}

export function getWebClientVersion() {
    pendingVersion ??= resolveWebClientVersion().catch((error) => {
        pendingVersion = null;
        throw error;
    });
    return pendingVersion;
}

export async function getWebClientBaseUrl() {
    return `https://setup.rbxcdn.com/webclient/${await getWebClientVersion()}-RobloxWebClient`;
}
