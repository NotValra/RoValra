import { callRobloxApiJson } from '../api.js';
import * as CacheHandler from '../storage/cacheHandler.js';

const CACHE_SECTION = 'experience_details_v2';
const pendingRequests = new Map();

async function fetchExperienceDetails(universeId) {
    try {
        const data = await callRobloxApiJson({
            subdomain: 'apis',
            endpoint: `/experience-details-api/v2/universes/${universeId}/experience-details`,
            method: 'GET',
        });
        if (!data?.pageEntries || !data?.hydrationData) return null;

        const details = {
            pageEntries: data.pageEntries,
            hydrationData: data.hydrationData,
        };
        await CacheHandler.set(CACHE_SECTION, universeId, details, 'session');
        return details;
    } catch (error) {
        console.error(
            `RoValra: Failed to fetch experience details for universe ${universeId}`,
            error,
        );
        return null;
    }
}

export async function getExperienceDetailsV2(universeId) {
    const key = String(universeId);
    if (!/^\d+$/.test(key)) return null;

    const cached = await CacheHandler.get(CACHE_SECTION, key, 'session');
    if (cached) return cached;

    if (!pendingRequests.has(key)) {
        pendingRequests.set(
            key,
            fetchExperienceDetails(key).finally(() =>
                pendingRequests.delete(key),
            ),
        );
    }
    return pendingRequests.get(key);
}

export async function getHydrationData(universeId, contentType, id) {
    const details = await getExperienceDetailsV2(universeId);
    const section = details?.hydrationData?.[contentType];
    if (!section) return null;
    return id === undefined ? section : (section[id] ?? null);
}

function findInputData(details, inputKey) {
    for (const entry of details.pageEntries) {
        const feedEntries = entry?.inputData?.experienceDetailsFeed?.entryMap;
        if (!feedEntries) continue;
        for (const feedEntry of Object.values(feedEntries)) {
            const input = feedEntry?.inputData?.[inputKey];
            if (input) return input;
        }
    }
    return null;
}

export async function getMediaAssets(universeId) {
    const details = await getExperienceDetailsV2(universeId);
    if (!details) return [];

    const gallery = findInputData(details, 'experienceMediaGallery');
    const mediaAssets = details.hydrationData.mediaAsset || {};

    return (gallery?.mediaItems || [])
        .map((item) => mediaAssets[item?.mediaAssetId])
        .filter(Boolean);
}

export async function getMediaAssetIds(universeId) {
    const assets = await getMediaAssets(universeId);
    return assets.map((asset) => asset.imageId).filter(Boolean);
}
