import { callRobloxApi } from '../api.js';

const cache = new Map();

export function getAssetDeliveryInfo(assetId) {
    const key = String(assetId);
    if (!cache.has(key)) {
        cache.set(key, fetchAssetDeliveryInfo(key));
    }
    return cache.get(key);
}

export async function getAssetDeliveryInfoBatch(assetIds) {
    const missing = [...new Set(assetIds.map(String))].filter((id) => !cache.has(id));
    if (missing.length > 0) {
        const response = await callRobloxApi({
            subdomain: 'assetdelivery',
            endpoint: '/v2/assets/batch',
            method: 'POST',
            body: missing.map((id) => ({ requestId: id, assetId: Number(id) })),
            sanitize: false,
        });
        const data = response.ok ? await response.json() : [];
        const byId = new Map(data.map((item) => [String(item.requestId), item]));
        for (const id of missing) {
            const item = byId.get(id);
            cache.set(id, Promise.resolve(item ? {
                assetTypeId: item.assetTypeId ?? null,
                location: item.locations?.[0]?.location ?? null,
            } : null));
        }
    }
    return Promise.all(assetIds.map((id) => cache.get(String(id))));
}

async function fetchAssetDeliveryInfo(assetId) {
    const response = await callRobloxApi({
        subdomain: 'assetdelivery',
        endpoint: '/v2/assets/batch',
        method: 'POST',
        body: [{ requestId: assetId, assetId: Number(assetId) }],
        sanitize: false,
    });
    if (!response.ok) return null;

    const data = await response.json();
    const item = data?.[0];
    if (!item) return null;

    return {
        assetTypeId: item.assetTypeId ?? null,
        location: item.locations?.[0]?.location ?? null,
    };
}
