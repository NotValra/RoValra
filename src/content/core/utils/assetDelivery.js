import { callRobloxApi } from '../api.js';
import { ts } from '../locale/i18n.js';

const requests = new Map();

async function fetchAssetDeliveryInfo(assetId) {
    try {
        const response = await callRobloxApi({
            subdomain: 'assetdelivery',
            endpoint: '/v2/assets/batch',
            method: 'POST',
            body: [{ requestId: assetId, assetId: Number(assetId) }],
            sanitize: false,
        });
        if (!response.ok) return null;

        const item = (await response.json())?.[0];
        if (!item) return null;

        return {
            location: item.locations?.[0]?.location ?? null,
            assetTypeId: item.assetTypeId,
            errorCode: item.errors?.[0]?.code ?? null,
        };
    } catch (e) {
        console.error('[RoValra] Failed to fetch asset delivery info:', e);
        return null;
    }
}

// shared so download + explorer only ask once per asset. dropped after a bit so a purchase shows up on the next visit
export function getAssetDeliveryInfo(assetId) {
    const key = String(assetId);
    if (!requests.has(key)) {
        const request = fetchAssetDeliveryInfo(key);
        requests.set(key, request);
        request.finally(() => setTimeout(() => requests.delete(key), 10000));
    }
    return requests.get(key);
}

// 401 = signed out, 409 = paid asset the user doesnt own
export function getAssetAccessBlock(info) {
    if (!info || info.location) return null;
    if (info.errorCode === 401) return 'signedOut';
    if (info.errorCode === 409) return 'notOwned';
    return null;
}

export function getAssetAccessBlockText(block) {
    return ts(
        block === 'signedOut'
            ? 'createRoblox.signInRequired'
            : 'createRoblox.notOwned',
    );
}
