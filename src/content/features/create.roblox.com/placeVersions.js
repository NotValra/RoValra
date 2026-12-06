import { callRobloxApi } from '../../core/api.js';
import { observeElement } from '../../core/observer.js';

const VERSION_ROW_CLASS = 'rovalra-place-version-info';
const versionRequests = new Map();

async function fetchVersion(placeId, isPublished) {
    try {
        const response = await callRobloxApi({
            subdomain: 'apis',
            endpoint:
                `/place-version-history-api/v1/${encodeURIComponent(placeId)}/history` +
                `?pageSize=1${isPublished === null ? '' : `&isPublished=${isPublished}`}`,
            method: 'GET',
        });

        if (!response.ok) return null;
        const data = await response.json();
        return data?.placeVersions?.[0]?.version ?? null;
    } catch (error) {
        console.warn(
            `RoValra: Failed to fetch ${isPublished === null ? 'saved' : 'published'} version for place ${placeId}`,
            error,
        );
        return null;
    }
}

function getPlaceVersions(placeId) {
    if (!versionRequests.has(placeId)) {
        const request = Promise.all([
            fetchVersion(placeId, null),
            fetchVersion(placeId, true),
        ]);
        versionRequests.set(placeId, request);
    }
    return versionRequests.get(placeId);
}

function createVersionLabel(label, version) {
    const item = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = `${label}: `;
    item.append(name, document.createTextNode(version ? `v${version}` : '—'));
    return item;
}

async function addVersionsToPlaceLink(link) {
    if (link.querySelector(`.${VERSION_ROW_CLASS}`)) return;

    const href = new URL(link.href, window.location.origin);
    const placeId = href.pathname.match(
        /\/dashboard\/creations\/experiences\/\d+\/places\/(\d+)(?:\/|$)/,
    )?.[1];
    if (!placeId) return;

    const info = document.createElement('div');
    info.className = `${VERSION_ROW_CLASS} text-secondary`;
    info.setAttribute('aria-label', 'Place versions');
    info.append(
        createVersionLabel('Saved', '…'),
        createVersionLabel('Published', '…'),
    );
    link.appendChild(info);

    const [savedVersion, publishedVersion] = await getPlaceVersions(placeId);
    if (!info.isConnected) return;
    info.replaceChildren(
        createVersionLabel('Saved', savedVersion),
        createVersionLabel('Published', publishedVersion),
    );
}

export function init() {
    if (
        !/^\/dashboard\/creations\/experiences\/\d+\/places(?:\/|$)/.test(
            window.location.pathname,
        )
    ) {
        return;
    }

    observeElement(
        'a[href*="/dashboard/creations/experiences/"][href*="/places/"]',
        (link) => void addVersionsToPlaceLink(link),
        { multiple: true },
    );
}
