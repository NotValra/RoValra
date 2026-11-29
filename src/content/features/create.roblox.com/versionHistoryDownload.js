import { observeElement } from '../../core/observer.js';
import { callRobloxApi } from '../../core/api.js';
import { Icon } from '../../core/ui/buildericon.js';
import { ts } from '../../core/locale/i18n.js';

const BUTTON_CLASS = 'rovalra-version-download-btn';
const RIPPLE_STYLE_ID = 'rovalra-version-ripple-style';

let downloadInFlight = false;

function getPlaceIdFromPath() {
    const match = window.location.pathname.match(/\/places\/(\d+)\//);
    return match ? match[1] : null;
}

function getPlaceName() {
    const span = document.querySelector(
        'span[class*="Typography-colorSecondary"][class*="MuiTypography-inherit"]',
    );
    return span ? span.textContent.trim() : 'place';
}

function buildFileName(name, version) {
    const cleaned = name
        .replace(/[^\x20-\x7E]/g, '')
        .replace(/[^A-Za-z0-9 ]/g, '')
        .trim()
        .replace(/\s+/g, '_');
    return `${cleaned}_v${version}.rbxl`;
}

function saveAsFile(data, fileName, mimeType) {
    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

async function downloadVersion(placeId, version) {
    const response = await callRobloxApi({
        subdomain: 'assetdelivery',
        endpoint: `/v2/asset?id=${encodeURIComponent(placeId)}&version=${encodeURIComponent(version)}`,
        method: 'GET',
        noCache: true,
    });
    if (!response.ok) {
        throw new Error(`assetdelivery request failed: ${response.status}`);
    }

    const data = await response.json();
    const location = data?.locations?.[0]?.location;
    if (!location) {
        throw new Error('No download location in response');
    }

    const fileResponse = await fetch(location);
    if (!fileResponse.ok) {
        throw new Error(`file request failed: ${fileResponse.status}`);
    }
    return fileResponse.arrayBuffer();
}

function injectRippleStyle() {
    if (document.getElementById(RIPPLE_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = RIPPLE_STYLE_ID;
    style.textContent =
        `.${BUTTON_CLASS} { position: relative; overflow: hidden; }` +
        '.rovalra-version-ripple { position: absolute; border-radius: 50%; background: currentColor; ' +
        'opacity: 0.3; transform: scale(0); pointer-events: none; ' +
        'animation: rovalra-version-ripple 550ms ease-out forwards; }' +
        '@keyframes rovalra-version-ripple { to { transform: scale(1); opacity: 0; } }';
    document.head.appendChild(style);
}

function addRipple(button, event) {
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2.5;
    const ripple = document.createElement('span');
    ripple.className = 'rovalra-version-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
    ripple.addEventListener('animationend', () => ripple.remove());
    button.appendChild(ripple);
}

function setAllDownloadButtonsDisabled(disabled) {
    document
        .querySelectorAll(`.${BUTTON_CLASS}`)
        .forEach((btn) => (btn.disabled = disabled));
}

function createDownloadButton(version, restoreButton) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${restoreButton ? restoreButton.className : ''} ${BUTTON_CLASS}`;

    const restoreIcon = restoreButton?.querySelector('svg[data-testid="RestoreIcon"]');
    const container = document.createElement('span');
    if (restoreIcon?.parentElement) container.className = restoreIcon.parentElement.className;

    const iconClasses = (restoreIcon?.getAttribute('class') || '').split(' ').filter(Boolean);
    const icon = Icon({ icon: 'arrow-down-to-line', filled: false, size: '24px', classes: iconClasses });

    container.appendChild(icon);
    container.appendChild(document.createTextNode(` ${ts('versionHistory.download')}`));
    button.appendChild(container);

    button.addEventListener('mousedown', (event) => {
        if (event.button !== 0 || button.disabled) return;
        addRipple(button, event);
    });

    button.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (downloadInFlight) return;

        const placeId = getPlaceIdFromPath();
        if (!placeId || !version) {
            console.error('[RoValra] Version history download: missing place ID or version');
            return;
        }

        downloadInFlight = true;
        setAllDownloadButtonsDisabled(true);
        try {
            const buffer = await downloadVersion(placeId, version);
            saveAsFile(buffer, buildFileName(getPlaceName(), version), 'application/octet-stream');
        } catch (err) {
            console.error('[RoValra] Version history download failed:', err);
        } finally {
            downloadInFlight = false;
            setAllDownloadButtonsDisabled(false);
        }
    });

    return button;
}

function addButtonToRow(row) {
    if (row.querySelector(`.${BUTTON_CLASS}`)) return;

    const cells = row.querySelectorAll('td');
    if (cells.length === 0) return;

    const version = cells[0].textContent.trim();
    const targetCell = cells[cells.length - 1];

    const restoreIcon = document.querySelector('svg[data-testid="RestoreIcon"]');
    const restoreButton = restoreIcon ? restoreIcon.closest('button') : null;
    const hasRestore = targetCell.querySelector('svg[data-testid="RestoreIcon"]') !== null;

    targetCell.insertBefore(createDownloadButton(version, restoreButton), targetCell.firstChild);

    if (!hasRestore && restoreButton) {
        const placeholder = restoreButton.cloneNode(true);
        placeholder.style.visibility = 'hidden';
        placeholder.setAttribute('aria-hidden', 'true');
        placeholder.tabIndex = -1;
        targetCell.appendChild(placeholder);
    }
}

export function init() {
    if (!window.location.pathname.includes('/version-history')) return;

    chrome.storage.local.get({ DownloadVersionHistoryEnabled: false }, (result) => {
        if (!result.DownloadVersionHistoryEnabled) return;

        injectRippleStyle();
        observeElement(
            'tr[data-testid^="version-history-"]',
            (row) => addButtonToRow(row),
            { multiple: true },
        );
    });
}
