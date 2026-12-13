import {
    getCloudPlatformSupport,
    getPlaceDetails,
} from '../../core/apis/games.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { ts } from '../../core/locale/i18n.js';

const STAT_CLASS = 'rovalra-supported-devices';
const DEVICES = ['desktop', 'mobile', 'tablet', 'console', 'vr'];
const supportCache = new Map();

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

function getPlatformSupport(universeId) {
    if (!supportCache.has(universeId)) {
        const promise = getCloudPlatformSupport(universeId);
        supportCache.set(universeId, promise);
        promise.catch(() => supportCache.delete(universeId));
    }
    return supportCache.get(universeId);
}

async function addDevicesStat(container) {
    if (container.querySelector(`.${STAT_CLASS}`)) return;

    const universeId = await getCurrentUniverseId();
    if (!universeId) return;

    let support;
    try {
        support = await getPlatformSupport(universeId);
    } catch (e) {
        console.warn('RoValra: Failed to load supported devices', e);
        return;
    }
    // Open Cloud returns nothing usable for private or unavailable experiences.
    if (!support || DEVICES.every((d) => typeof support[d] !== 'boolean'))
        return;
    if (container.querySelector(`.${STAT_CLASS}`)) return;

    const supported = DEVICES.filter((d) => support[d] === true).map((d) =>
        ts(`supportedDevices.devices.${d}`),
    );

    const stat = document.createElement('li');
    stat.className = `game-stat ${STAT_CLASS}`;

    const label = document.createElement('p');
    label.className = 'text-label text-overflow font-caption-header';
    label.textContent = ts('supportedDevices.label');

    const value = document.createElement('p');
    value.className = 'text-lead font-caption-body';
    value.textContent = supported.length
        ? supported.join(', ')
        : ts('supportedDevices.none');

    stat.append(label, value);
    container.appendChild(stat);
}

let initialized = false;
export async function init() {
    if (initialized) return;
    if ((await settings.supportedDevicesEnabled) === false) return;
    initialized = true;
    observeElement('.game-stat-container', addDevicesStat, { multiple: true });
}
