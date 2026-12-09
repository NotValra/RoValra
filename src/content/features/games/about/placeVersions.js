import { callRobloxApi } from '../../../core/api.js';
import { getPlaceIdFromUrl } from '../../../core/idExtractor.js';
import { t } from '../../../core/locale/i18n.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';

const DESCRIPTION_SELECTOR = '.game-description-container';
const CONTAINER_CLASS = 'rovalra-place-versions';

const versionsCache = new Map();
let observerInitialized = false;

async function getLatestVersion(placeId, versionStatus) {
    try {
        const response = await callRobloxApi({
            subdomain: 'develop',
            endpoint: '/v1/assets/latest-versions',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                assetIds: [Number(placeId)],
                versionStatus,
            }),
        });
        if (!response.ok) return null;

        const data = await response.json();
        const versionNumber = data?.results?.find(
            (result) => String(result?.assetId) === String(placeId),
        )?.versionNumber;
        return typeof versionNumber === 'number' ? versionNumber : null;
    } catch (error) {
        console.warn('RoValra: Failed to fetch place version', error);
        return null;
    }
}

function getPlaceVersions(placeId) {
    if (!versionsCache.has(placeId)) {
        versionsCache.set(
            placeId,
            Promise.all([
                getLatestVersion(placeId, 'Any'),
                getLatestVersion(placeId, 'Published'),
            ]).then(([saved, published]) => ({ saved, published })),
        );
    }
    return versionsCache.get(placeId);
}

function createVersionLine(label, versionNumber) {
    const line = document.createElement('span');
    line.className = 'container-header rovalra-place-version';

    const labelEl = document.createElement('span');
    labelEl.className = 'text-label font-caption-header';
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'font-caption-header';
    valueEl.textContent = versionNumber.toLocaleString();

    line.append(labelEl, document.createTextNode(' '), valueEl);
    return line;
}

async function addPlaceVersions(descriptionContainer) {
    const placeId = getPlaceIdFromUrl();
    if (!placeId) return;

    const existing = descriptionContainer.querySelector(
        `:scope > .${CONTAINER_CLASS}`,
    );
    if (existing?.dataset.placeId === String(placeId)) return;
    existing?.remove();

    const { saved, published } = await getPlaceVersions(placeId);
    if (saved === null && published === null) return;

    const [savedLabel, publishedLabel] = await Promise.all([
        t('placeVersions.latestSaved'),
        t('placeVersions.latestPublished'),
    ]);

    if (
        !descriptionContainer.isConnected ||
        getPlaceIdFromUrl() !== placeId ||
        descriptionContainer.querySelector(`:scope > .${CONTAINER_CLASS}`)
    ) {
        return;
    }

    const container = document.createElement('div');
    container.className = CONTAINER_CLASS;
    container.dataset.placeId = String(placeId);

    if (saved !== null) {
        container.append(createVersionLine(savedLabel, saved));
    }
    if (published !== null) {
        container.append(createVersionLine(publishedLabel, published));
    }

    descriptionContainer.prepend(container);
}

export async function init() {
    if (!(await settings.placeLatestVersionsEnabled)) return;
    if (observerInitialized) return;
    observerInitialized = true;

    observeElement(DESCRIPTION_SELECTOR, addPlaceVersions, { multiple: true });
}
