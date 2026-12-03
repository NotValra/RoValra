import { observeElement } from '../../core/observer.js';
import { getAssetDeliveryInfo } from '../../core/apis/assetInfo.js';
import { buildAnimatedImageGif } from '../../core/utils/animatedImage.js';
import { ts } from '../../core/locale/i18n.js';
import { getAssets } from '../../core/assets.js';
import { createDropdownContent } from '../../core/ui/selects.js';

const BUTTON_ID = 'rovalra-animated-download-btn';
const ANIMATED_IMAGE_TYPE_ID = 95;

function getAssetId() {
    const match = window.location.pathname.match(/\/store\/asset\/(\d+)/);
    return match ? match[1] : null;
}

function saveBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function getAssetName(assetId) {
    // The asset link's path ends in the asset name, e.g. /store/asset/123/BasicBackground.
    const link = document.querySelector(`a[href*="/store/asset/${assetId}/"]`);
    const match = link?.getAttribute('href')?.match(new RegExp(`/store/asset/${assetId}/([^/?#]+)`));
    if (match) {
        try {
            return decodeURIComponent(match[1]);
        } catch {
            return match[1];
        }
    }

    // Otherwise try the title link, then the page heading, then any link to this asset.
    const candidates = [
        document.querySelector(`a[class*="assetName"][href*="/store/asset/${assetId}/"]`),
        document.querySelector('[data-testid="assetHeadingDetailsTestId"] h1'),
        document.querySelector(`a[href^="/store/asset/${assetId}/"]`),
    ];
    for (const el of candidates) {
        const text = el?.textContent?.trim();
        if (text) return text;
    }
    return null;
}

// Builds a file name from the asset name. Characters Windows doesn't allow are removed. If
// nothing usable is left (or the name is a reserved Windows name), the asset ID is used.
function fileNameFor(name, assetId, ext) {
    let base = Array.from(name || '')
        .filter((ch) => ch.charCodeAt(0) >= 32)
        .join('')
        .replace(/[/\\:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[. ]+$/, '')
        .slice(0, 100)
        .trim();
    const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
    // Names with no letters or numbers (like "-" or "." or only emoji) make poor file names.
    const hasWordChar = /[\p{L}\p{N}]/u.test(base);
    if (!hasWordChar || base === '..' || reserved.test(base)) {
        base = String(assetId);
    }
    return `${base}.${ext}`;
}

function previewGif(blob) {
    const url = URL.createObjectURL(blob);
    document.querySelectorAll('img[class*="thumbnailImage"]').forEach((img) => {
        img.removeAttribute('srcset');
        img.src = url;
    });
}

async function addButton(anchor, previewEnabled) {
    const assetId = getAssetId();
    if (!assetId || document.getElementById(BUTTON_ID)) return;

    const info = await getAssetDeliveryInfo(assetId);
    if (info?.assetTypeId !== ANIMATED_IMAGE_TYPE_ID || !info.location) return;
    if (document.getElementById(BUTTON_ID) || !anchor.isConnected) return;

    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    Object.assign(button.style, {
        display: 'flex',
        alignItems: 'center',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        padding: '0',
        marginRight: '10px',
        color: 'inherit',
        fontWeight: 'bold',
        fontSize: '14px',
        fontFamily: 'inherit',
    });

    const label = ts('createRoblox.download');
    const assets = getAssets();
    const icon = document.createElement('div');
    Object.assign(icon.style, {
        width: '24px',
        height: '24px',
        marginRight: '4px',
        backgroundColor: 'currentColor',
        webkitMask: `url("${assets.downloadIcon}") no-repeat center / contain`,
        mask: `url("${assets.downloadIcon}") no-repeat center / contain`,
    });
    const text = document.createElement('span');
    text.textContent = label;
    button.append(icon, text);

    // The GIF and its manifest are built once and reused. A download before the build
    // finishes waits for the same build, so the button never has to be locked.
    let buildPromise = null;
    const buildAll = () => {
        if (!buildPromise) {
            buildPromise = (async () => {
                const manifest = await (await fetch(info.location)).text(); // Verified
                const gif = await buildAnimatedImageGif(manifest);
                return { gif, manifest };
            })();
            buildPromise.catch(() => {
                buildPromise = null;
            });
        }
        return buildPromise;
    };

    const row = anchor.closest('[data-testid="asset-details-header-buttons"]');
    if (row) {
        row.insertBefore(button, anchor.parentElement);
    } else {
        anchor.parentElement.insertBefore(button, anchor);
    }

    // With the preview on, build now so the page can show the animation. With it off, the
    // build waits until the first download click.
    if (previewEnabled) {
        buildAll()
            .then(({ gif }) => previewGif(gif))
            .catch((err) => {
                console.error('RoValra: GIF build failed', err);
            });
    }

    let saving = false;
    const download = async (format) => {
        if (saving) return;
        saving = true;
        try {
            const { gif, manifest } = await buildAll();
            const name = getAssetName(assetId);
            if (format === 'json') {
                saveBlob(
                    new Blob([manifest], { type: 'application/json' }),
                    fileNameFor(name, assetId, 'json'),
                );
            } else {
                saveBlob(gif, fileNameFor(name, assetId, 'gif'));
            }
        } catch (err) {
            console.error('RoValra: animated image download failed', err);
        } finally {
            saving = false;
        }
    };

    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');

    const { element: dropdownPanel, toggleVisibility } = createDropdownContent(
        button,
        [
            { value: 'gif', label: ts('createRoblox.downloadGif') },
            { value: 'json', label: ts('createRoblox.downloadJson') },
        ],
        null,
        (format) => download(format),
        () => {},
    );

    button.onclick = (event) => {
        event.stopPropagation();
        toggleVisibility();
    };
    dropdownPanel.addEventListener('click', (event) => {
        event.stopPropagation();
    });
    document.addEventListener('click', (event) => {
        if (
            !dropdownPanel.contains(event.target) &&
            !button.contains(event.target) &&
            dropdownPanel.getAttribute('data-state') === 'open'
        ) {
            toggleVisibility(false);
        }
    });
}

export function init() {
    if (!getAssetId()) return;

    chrome.storage.local.get(
        { DownloadCreateEnabled: true, AnimatedImageGifPreviewEnabled: true },
        (result) => {
            if (!result.DownloadCreateEnabled) return;

            observeElement('[data-testid="PLAYWRIGHT_getAsset"]', (anchor) => {
                addButton(anchor, result.AnimatedImageGifPreviewEnabled).catch((err) =>
                    console.error('RoValra: Animated image download button failed', err),
                );
            });
        },
    );
}
