import { callRobloxApi } from '../../core/api.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { getTooltipText } from '../../core/ui/time/time.js';
import { getLanguage, ts } from '../../core/locale/i18n.js';
import { addTooltip } from '../../core/ui/tooltip.js';

const MARKER = 'rovalraFavoritedDate';
// Roblox sends its own favorite request on click, and the catalog API can
// take several seconds to reflect it, so re-check until it matches the icon.
const REFRESH_DELAY_MS = 1500;
const MAX_REFRESH_ATTEMPTS = 5;

function getTarget() {
    const match = window.location.pathname.match(
        /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/(games|catalog|bundles)\/(\d+)/i,
    );
    if (!match) return null;
    // Experiences are favorited through their place asset.
    const type = match[1].toLowerCase() === 'bundles' ? 'bundles' : 'assets';
    return { type, id: match[2] };
}

async function fetchFavoritedDate(userId, target) {
    const response = await callRobloxApi({
        subdomain: 'catalog',
        endpoint: `/v1/favorites/users/${userId}/${target.type}/${target.id}/favorite`,
        method: 'GET',
        noCache: true,
    });
    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    const date = data?.created ? new Date(data.created) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
}

async function setupButton(button) {
    if (button.dataset[MARKER]) return;
    button.dataset[MARKER] = 'true';

    const target = getTarget();
    if (!target) return;
    // Logged out: the cached id belongs to whoever logged in last.
    if (!document.querySelector('meta[name="user-data"]')) return;
    // Re-read the page so an account switch never uses a stale id.
    const userId = await getAuthenticatedUserId(true);
    if (!userId) return;

    let favoritedDate = null;
    let requestId = 0;
    const refresh = async () => {
        const id = ++requestId;
        try {
            const date = await fetchFavoritedDate(userId, target);
            if (id === requestId) favoritedDate = date;
        } catch (e) {
            console.warn('RoValra: Failed to load favorited date', e);
        }
    };

    const locale = (await getLanguage()).replace('_', '-');
    addTooltip(
        button,
        () =>
            ts('favoritedDate.tooltip', {
                date: getTooltipText(favoritedDate, locale),
            }),
        { position: 'top', shouldShow: () => favoritedDate !== null },
    );
    const isShownAsFavorited = () =>
        button
            .querySelector('.icon-favorite')
            ?.classList.contains('favorited') === true;

    let clickId = 0;
    const syncAfterClick = async (id, attempt) => {
        if (id !== clickId) return;
        await refresh();
        if (id !== clickId) return;
        const synced = (favoritedDate !== null) === isShownAsFavorited();
        if (!synced && attempt < MAX_REFRESH_ATTEMPTS) {
            setTimeout(() => syncAfterClick(id, attempt + 1), REFRESH_DELAY_MS);
        }
    };

    button.addEventListener('click', () => {
        const id = ++clickId;
        requestId++;
        favoritedDate = null;
        setTimeout(() => syncAfterClick(id, 1), REFRESH_DELAY_MS);
    });

    await refresh();
}

let initialized = false;
export async function init() {
    if (initialized) return;
    if ((await settings.favoritedDateEnabled) === false) return;
    initialized = true;
    observeElement('#toggle-game-favorite, #toggle-favorite', setupButton, {
        multiple: true,
    });
}
