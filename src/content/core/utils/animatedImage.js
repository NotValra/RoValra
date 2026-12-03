import { callRobloxApi } from '../api.js';
import { encodeGif } from './gifEncoder.js';

// Asset delivery lookups (type and file location), cached per page.
const infoCache = new Map();

export function getAssetDeliveryInfo(assetId) {
    const key = String(assetId);
    if (!infoCache.has(key)) {
        infoCache.set(key, fetchAssetDeliveryInfo(key));
    }
    return infoCache.get(key);
}

async function getAssetDeliveryInfoBatch(assetIds) {
    const missing = [...new Set(assetIds.map(String))].filter((id) => !infoCache.has(id));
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
            infoCache.set(
                id,
                Promise.resolve(
                    item
                        ? {
                              assetTypeId: item.assetTypeId ?? null,
                              location: item.locations?.[0]?.location ?? null,
                          }
                        : null,
                ),
            );
        }
    }
    return Promise.all(assetIds.map((id) => infoCache.get(String(id))));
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

// Turns an AnimatedImage manifest (frames cropped from sprite sheets) into GIF bytes.
export async function buildAnimatedImageGif(manifestText, onProgress = () => {}) {
    const manifest = JSON.parse(manifestText);
    const clip = manifest.clips?.[0];
    if (!clip) throw new Error('AnimatedImage has no clip');

    const sheetIds = [...new Set(manifest.frames.map((f) => assetIdFrom(f.asset)))];
    const infos = await getAssetDeliveryInfoBatch(sheetIds);
    const sheets = new Map();
    for (let i = 0; i < sheetIds.length; i++) {
        sheets.set(sheetIds[i], await loadBitmap(sheetIds[i], infos[i]));
        onProgress(0.3 * ((i + 1) / sheetIds.length));
    }

    const first = manifest.frames[clip.frames[0].index].rect;
    const width = first[2] - first[0];
    const height = first[3] - first[1];

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const frames = clip.frames.map(({ index, duration }, n) => {
        const frame = manifest.frames[index];
        const [x0, y0, x1, y1] = frame.rect;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(sheets.get(assetIdFrom(frame.asset)), x0, y0, x1 - x0, y1 - y0, 0, 0, width, height);
        const rgba = ctx.getImageData(0, 0, width, height).data;
        onProgress(0.3 + 0.6 * ((n + 1) / clip.frames.length));
        return { width, height, rgba, delayMs: duration };
    });

    onProgress(0.95);
    const bytes = encodeGif(frames);
    onProgress(1);
    return new Blob([bytes], { type: 'image/gif' });
}

function assetIdFrom(assetUrl) {
    const match = /rbxassetid:\/\/(\d+)/.exec(assetUrl);
    if (!match) throw new Error('Unrecognised asset reference: ' + assetUrl);
    return match[1];
}

async function loadBitmap(assetId, info) {
    if (!info?.location) throw new Error('No download location for sheet ' + assetId);
    const response = await fetch(info.location); // Verified
    if (!response.ok) throw new Error('Sheet request failed: ' + response.status);
    return createImageBitmap(await response.blob());
}
