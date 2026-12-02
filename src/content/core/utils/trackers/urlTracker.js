import * as cache from '../../storage/cacheHandler.js';

const CACHE_SECTION = 'urlTracker';
const LAST_CLICKED_URL_KEY = 'lastClickedUrl';
const LAST_CLICKED_AT_KEY = 'lastClickedAt';

let lastClickedUrl = null;
let lastClickedAt = null;

function handleClick(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;

    let target = event.target;
    while (target && target.tagName !== 'A') {
        target = target.parentElement;
    }

    if (target && target.href) {
        const url = target.href;
        if (url.startsWith('http://') || url.startsWith('https://')) {
            const now = Date.now();
            cache.set(CACHE_SECTION, LAST_CLICKED_URL_KEY, url, 'session');
            cache.set(CACHE_SECTION, LAST_CLICKED_AT_KEY, now, 'session');
            lastClickedUrl = url;
            lastClickedAt = now;
        }
    }
}

export async function getLastClickedUrl() {
    if (lastClickedUrl !== null) return lastClickedUrl;
    lastClickedUrl = await cache.get(
        CACHE_SECTION,
        LAST_CLICKED_URL_KEY,
        'session',
    );
    return lastClickedUrl;
}

export async function getLastClickedLink() {
    const url = await getLastClickedUrl();
    if (lastClickedAt === null) {
        lastClickedAt =
            (await cache.get(CACHE_SECTION, LAST_CLICKED_AT_KEY, 'session')) ??
            null;
    }
    return { url: url ?? null, clickedAt: lastClickedAt };
}

export async function clearLastClickedUrl() {
    lastClickedUrl = null;
    lastClickedAt = null;
    await Promise.all([
        cache.remove(CACHE_SECTION, LAST_CLICKED_URL_KEY, 'session'),
        cache.remove(CACHE_SECTION, LAST_CLICKED_AT_KEY, 'session'),
    ]);
}

export function init() {
    document.addEventListener('click', handleClick, true);
    document.addEventListener('auxclick', handleClick, true);
    getLastClickedUrl();
}
