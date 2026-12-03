import { observeElement } from '../../core/observer.js';
import { getAssetDeliveryInfo } from '../../core/apis/assetInfo.js';
import { buildAnimatedImageGif } from '../../core/utils/animatedImage.js';
import { ts } from '../../core/locale/i18n.js';
import { getAssets } from '../../core/assets.js';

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
    // The page title link has the asset name as its text. Fall back to any link to this asset.
    const title = document.querySelector(`a[class*="assetName"][href*="/store/asset/${assetId}/"]`);
    const link = title || document.querySelector(`a[href^="/store/asset/${assetId}/"]`);
    return link?.textContent?.trim() || null;
}

function fileNameFor(name, assetId) {
    const cleaned = (name || '').replace(/[/:*?"<>|]/g, '').trim();
    return `${cleaned || assetId}.gif`;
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

    const label = ts('createRoblox.downloadGif');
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

    // The GIF is built once when the page loads, and reused when the button is clicked.
    let gifPromise = null;
    const buildGif = () => {
        if (!gifPromise) {
            gifPromise = (async () => {
                const manifest = await (await fetch(info.location)).text(); // Verified
                return buildAnimatedImageGif(manifest);
            })();
            gifPromise.catch(() => {
                gifPromise = null;
            });
        }
        return gifPromise;
    };

    const row = anchor.closest('[data-testid="asset-details-header-buttons"]');
    if (row) {
        row.insertBefore(button, anchor.parentElement);
    } else {
        anchor.parentElement.insertBefore(button, anchor);
    }

    // The GIF builds in the background. A click before it finishes waits for the same build,
    // then downloads, so the button never has to be locked.
    buildGif()
        .then((gif) => {
            if (previewEnabled) previewGif(gif);
        })
        .catch((err) => {
            console.error('RoValra: GIF build failed', err);
        });

    let saving = false;
    button.addEventListener('click', async () => {
        if (saving) return;
        saving = true;
        try {
            const gif = await buildGif();
            saveBlob(gif, fileNameFor(getAssetName(assetId), assetId));
        } catch (err) {
            console.error('RoValra: GIF download failed', err);
        } finally {
            saving = false;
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
