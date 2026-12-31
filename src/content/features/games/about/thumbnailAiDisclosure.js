import { callRobloxApiJson } from '../../../core/api.js';
import { getMediaAssetIds } from '../../../core/apis/experienceDetails.js';
import { getUniverseIdFromPlaceId } from '../../../core/apis/games.js';
import {
    addAiDisclosureLabel,
    MATURITY_SELECTOR,
} from '../../../core/games/aiDisclosureLabel.js';
import { getPlaceIdFromUrl } from '../../../core/idExtractor.js';
import { t } from '../../../core/locale/i18n.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';

const STANDARD_THUMBNAIL_NAMES = [
    'Personalized Thumbnail',
    'Asset Thumbnail',
    '_Image',
];
const UPDATE_THRESHOLD_MS = 1000;
const MIN_CREATED_DATE = Date.UTC(2026, 0, 1);

const resultCache = new Map();
let observerInitialized = false;

async function getAssetDetails(assetId) {
    try {
        return await callRobloxApiJson({
            subdomain: 'economy',
            endpoint: `/v2/assets/${assetId}/details`,
        });
    } catch (error) {
        console.warn(
            `RoValra: Failed to fetch details of asset ${assetId}`,
            error,
        );
        return null;
    }
}

function isFlagged(asset) {
    if (typeof asset?.Name !== 'string') return false;
    if (STANDARD_THUMBNAIL_NAMES.some((name) => asset.Name.includes(name))) {
        return false;
    }

    const created = Date.parse(asset.Created);
    const updated = Date.parse(asset.Updated);
    if (created < MIN_CREATED_DATE) return false;
    return !(updated - created > UPDATE_THRESHOLD_MS);
}

async function checkThumbnails(placeId) {
    const universeId = await getUniverseIdFromPlaceId(placeId);
    if (!universeId) return false;

    for (const assetId of await getMediaAssetIds(universeId)) {
        if (isFlagged(await getAssetDetails(assetId))) return true;
    }
    return false;
}

function hasNonStandardThumbnail(placeId) {
    if (!resultCache.has(placeId)) {
        resultCache.set(placeId, checkThumbnails(placeId));
    }
    return resultCache.get(placeId);
}

async function addThumbnailDisclosure(maturityContainer) {
    const placeId = getPlaceIdFromUrl();
    if (!placeId || !(await hasNonStandardThumbnail(placeId))) return;

    const [text, tooltip] = await Promise.all([
        t('thumbnailAiDisclosure.label'),
        t('thumbnailAiDisclosure.tooltip'),
    ]);

    addAiDisclosureLabel(maturityContainer, {
        source: 'thumbnails',
        text,
        tooltip,
    });
}

export async function init() {
    if (!(await settings.thumbnailAiDisclosureEnabled)) return;
    if (observerInitialized) return;
    observerInitialized = true;

    observeElement(MATURITY_SELECTOR, addThumbnailDisclosure, {
        multiple: true,
    });
}
