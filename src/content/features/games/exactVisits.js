import { getPlaceDetails, getUniversesDetails } from '../../core/apis/games.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { addTooltip } from '../../core/ui/tooltip.js';

const MARKER = 'data-rovalra-exact-visits';
const VISITS_FORMAT_KEY = 'rovalra_visits_format_preference';
const FORMATS = ['short', 'exact'];
const FORMAT_CHANGE_EVENT = 'rovalra-visits-format-change';

let preferredFormat = 'short';
const visitsCache = new Map();

chrome.storage.local.get([VISITS_FORMAT_KEY], (result) => {
    if (FORMATS.includes(result[VISITS_FORMAT_KEY])) {
        preferredFormat = result[VISITS_FORMAT_KEY];
        dispatchFormatChange();
    }
});

chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[VISITS_FORMAT_KEY]) return;
    const newFormat = changes[VISITS_FORMAT_KEY].newValue;
    if (FORMATS.includes(newFormat) && newFormat !== preferredFormat) {
        preferredFormat = newFormat;
        dispatchFormatChange();
    }
});

function dispatchFormatChange() {
    document.dispatchEvent(
        new CustomEvent(FORMAT_CHANGE_EVENT, {
            detail: { format: preferredFormat },
        }),
    );
}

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

// One request per universe, shared by every re-render of the stat.
function getVisits(universeId) {
    if (!visitsCache.has(universeId)) {
        visitsCache.set(
            universeId,
            getUniversesDetails([universeId]).then(
                (data) => data[0]?.visits ?? null,
            ),
        );
    }
    return visitsCache.get(universeId);
}

async function attachExactVisits(visitsEl) {
    if (visitsEl.hasAttribute(MARKER)) return;
    visitsEl.setAttribute(MARKER, 'pending');

    const universeId = await getCurrentUniverseId();
    const visits = universeId ? await getVisits(universeId) : null;
    const shortText = visitsEl.textContent.trim();
    if (!Number.isSafeInteger(visits) || visits < 0 || !shortText) {
        visitsEl.removeAttribute(MARKER);
        return;
    }
    visitsEl.setAttribute(MARKER, 'true');

    const exactText = visits.toLocaleString();

    // Same look and behaviour as the interactive Created / Updated dates.
    const container = document.createElement('span');
    container.className = 'rovalra-exact-visits';
    container.style.position = 'relative';
    container.style.display = 'inline-block';
    container.style.cursor = 'pointer';

    const valueSpan = document.createElement('span');
    valueSpan.style.borderBottom =
        '1px dashed color-mix(in srgb, var(--rovalra-secondary-text-color) 50%, transparent)';
    container.appendChild(valueSpan);

    const updateDisplay = (format) => {
        valueSpan.textContent = format === 'exact' ? exactText : shortText;
    };
    updateDisplay(preferredFormat);

    const handleFormatChange = (e) => updateDisplay(e.detail.format);
    document.addEventListener(FORMAT_CHANGE_EVENT, handleFormatChange);

    container.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const nextIndex =
            (FORMATS.indexOf(preferredFormat) + 1) % FORMATS.length;
        preferredFormat = FORMATS[nextIndex];
        chrome.storage.local.set({ [VISITS_FORMAT_KEY]: preferredFormat });
        dispatchFormatChange();
    });

    addTooltip(container, exactText);

    visitsEl._rovalraCleanup = () =>
        document.removeEventListener(FORMAT_CHANGE_EVENT, handleFormatChange);

    visitsEl.replaceChildren(container);
}

export async function init() {
    if ((await settings.exactVisitsEnabled) === false) return;
    observeElement('#game-visits-count', attachExactVisits, {
        multiple: true,
        onRemove: (el) => el?._rovalraCleanup?.(),
    });
}

export default init;
