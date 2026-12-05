// Adds a button next to the Play button that launches the experience as another
// account from Roblox's own account switcher. The website briefly switches to
// that account to get a one-time launch ticket, then switches straight back.
import { t } from '../../core/locale/i18n.js';
import { settings } from '../../core/settings/getSettings.js';
import { observeElement, observeResize } from '../../core/observer.js';
import { createDropdownMenu } from '../../core/ui/dropdown.js';
import { addTooltip } from '../../core/ui/tooltip.js';
import { createSpinner } from '../../core/ui/spinner.js';
import { Icon } from '../../core/ui/buildericon.ts';
import {
    getBatchThumbnails,
    createThumbnailElement,
} from '../../core/thumbnail/thumbnails.js';
import { launchDeeplink } from '../../core/utils/launcher.js';
import { callRobloxApi, callRobloxApiJson } from '../../core/api.js';
import { openJoinDialog } from '../../core/games/joinDialog/joinDialog.js';
import { markPlayAsLaunch } from '../../core/games/joinDialog/playAsLaunch.js';
import {
    fetchJoinInfo,
    resolveServerRegion,
} from '../../core/games/joinDialog/joinInfo.js';
import { fetchServerDetails } from '../../core/apis/serverApi.js';
import { getCustomLaunchLogo } from './gameLaunch/revertLogo.js';
import { getAssets } from '../../core/assets.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';

const CONTAINER_SELECTOR = '#game-details-play-button-container';
const PLAY_BUTTON_SELECTOR = 'button[data-testid="play-button"]';
const BUTTON_ID = 'rovalra-play-as-button';
const BUTTON_CLASS = 'rovalra-play-as-button';
const PANEL_MAX_HEIGHT = 350;
const SWITCHER_BLOB_KEY = 'RBXASBlob';
// Remembers whether the current switcher list has another account, so the
// button can show right away on later visits. Only a hash of the blob is kept.
const HAS_OTHERS_KEY = 'rovalra_play_as_has_others';

let button = null;
let menu = null;
let isLaunching = false;
let resizeSubscription = null;
let isAdding = false;
const headshotCache = new Map();
// The last account lookup, reused while the switcher blob hasn't changed.
let accountsLookup = null; // { blobKey, promise }

function getPlaceId() {
    return getPlaceIdFromUrl();
}

function getUniverseId() {
    return (
        document
            .querySelector('meta[name="universe-id"]')
            ?.getAttribute('data-universe-id') || null
    );
}

function getGameName() {
    return (
        document
            .querySelector('#game-detail-meta-data')
            ?.getAttribute('data-placename') ||
        document.querySelector('.game-name')?.textContent?.trim() ||
        null
    );
}

function getBrowserTrackerId() {
    const match = document.cookie.match(
        /RBXEventTrackerV2=[^;]*browserid=(\d+)/,
    );
    if (match) return match[1];
    return String(Math.floor(Math.random() * 9e12) + 1e12);
}

function getLaunchLocale() {
    const lang = (
        document.documentElement.lang ||
        navigator.language ||
        'en-us'
    )
        .replace('-', '_')
        .toLowerCase();
    return /^[a-z]{2}(_[a-z]{2})?$/.test(lang) ? lang : 'en_us';
}

async function fetchAuthenticatedUserId() {
    try {
        const data = await callRobloxApiJson({
            subdomain: 'users',
            endpoint: '/v1/users/authenticated',
            noCache: true,
        });
        return data?.id ? Number(data.id) : null;
    } catch {
        return null;
    }
}

// --- Menu pieces, matching Roblox's own dropdown rows ---
function createRow(onClick) {
    const row = document.createElement('div');
    row.className =
        'rovalra-dropdown-item rovalra-play-as-row flex items-center gap-small';
    row.addEventListener('click', onClick);
    return row;
}

function createNameLine(account) {
    const line = document.createElement('span');
    line.className = 'rovalra-play-as-name-line';

    const name = document.createElement('span');
    name.className = 'text-body-emphasis rovalra-play-as-name';
    name.textContent =
        account.displayName || account.username || String(account.userId);
    line.appendChild(name);
    return line;
}

async function createHeader() {
    const header = document.createElement('div');
    header.className =
        'rovalra-play-as-header text-label-medium content-emphasis';

    const logo = document.createElement('img');
    logo.src = getAssets().rovalraIcon;
    logo.dataset.rovalraAsset = 'rovalraIcon';
    logo.alt = '';

    const title = document.createElement('span');
    title.textContent = await t('playAs.title');

    header.append(logo, title);
    return header;
}

// --- Roblox's account switcher ---
// The list of signed-in accounts is an encrypted blob that roblox.com keeps in
// localStorage. Content scripts share the page's localStorage.
function readSwitcherBlob() {
    const raw = localStorage.getItem(SWITCHER_BLOB_KEY);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return raw;
    }
}

// The blob rotates on every switch, so the new one must be saved like the site does.
function writeSwitcherBlob(blob) {
    if (blob) localStorage.setItem(SWITCHER_BLOB_KEY, JSON.stringify(blob));
}

async function postSwitcher(endpoint, body) {
    const res = await callRobloxApi({
        subdomain: 'apis',
        endpoint: `/account-switcher/v1/${endpoint}`,
        method: 'POST',
        body,
        noCache: true,
    });
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (!data || data.errors) {
        throw new Error(`Account switcher ${endpoint} failed (${res?.status})`);
    }
    return data;
}

// A short fingerprint of the blob (FNV-1a), so nothing from it is stored.
function hashBlob(blob) {
    const text = typeof blob === 'string' ? blob : JSON.stringify(blob);
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

function readCachedHasOthers(blobKey) {
    try {
        const cached = JSON.parse(localStorage.getItem(HAS_OTHERS_KEY));
        return cached?.blobKey === blobKey ? Boolean(cached.hasOthers) : null;
    } catch {
        return null;
    }
}

function writeCachedHasOthers(blobKey, hasOthers) {
    try {
        localStorage.setItem(
            HAS_OTHERS_KEY,
            JSON.stringify({ blobKey, hasOthers }),
        );
    } catch {}
}

function hasOtherAccounts(switcher) {
    return switcher.accounts.some((a) => a.userId !== switcher.activeUserId);
}

// The blob rotates on every switch, so a lookup for the same blob is still
// current. Started early by init() so it runs while the page is loading.
function lookupAccounts() {
    const blob = readSwitcherBlob();
    const blobKey = blob ? hashBlob(blob) : null;
    if (accountsLookup?.blobKey !== blobKey) {
        const promise = fetchSwitcherAccounts().then((switcher) => {
            if (blobKey)
                writeCachedHasOthers(blobKey, hasOtherAccounts(switcher));
            return switcher;
        });
        promise.catch(() => {
            if (accountsLookup?.promise === promise) accountsLookup = null;
        });
        accountsLookup = { blobKey, promise };
    }
    return accountsLookup.promise;
}

// Read only: the rotated blob in the answer is not saved, so the page stays the
// only thing that updates the switcher outside of an actual switch.
async function fetchSwitcherAccounts() {
    const blob = readSwitcherBlob();
    if (!blob) return { activeUserId: null, accounts: [] };
    const data = await postSwitcher('getLoggedInUsersMetadata', {
        encrypted_users_data_blob: blob,
        remove_invalid_active_user: false,
    });
    return {
        activeUserId: Number(data.active_user_id) || null,
        accounts: (data.logged_in_users_metadata || []).map((u) => ({
            userId: Number(u.user_id),
            username: u.username,
            displayName: u.display_name || u.username,
        })),
    };
}

async function switchTo(fromUserId, toUserId) {
    const blob = readSwitcherBlob();
    if (!blob) throw new Error('No account switcher data');
    const data = await postSwitcher('switch', {
        encrypted_users_data_blob: blob,
        switched_from_user_id: String(fromUserId),
        switched_to_user_id: String(toUserId),
    });
    writeSwitcherBlob(data.encrypted_users_data_blob);
}

// Switches back to the original account, trying twice before giving up.
async function switchBack(fromUserId, toUserId) {
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            await switchTo(fromUserId, toUserId);
            if ((await fetchAuthenticatedUserId()) === toUserId) return true;
        } catch (e) {
            console.error('RoValra: Play As could not switch back', e);
        }
    }
    return false;
}

// Asks Roblox for a one-time launch ticket for whichever account is signed in.
async function requestLaunchTicket() {
    const res = await callRobloxApi({
        subdomain: 'auth',
        endpoint: '/v1/authentication-ticket/',
        method: 'POST',
        body: {},
        noCache: true,
    });
    const ticket = res?.headers?.get('rbx-authentication-ticket');
    if (!res?.ok || !ticket) {
        const detail = await res?.text?.().catch(() => '');
        throw new Error(
            `Launch ticket request failed: status ${res?.status}, ticket header ${ticket ? 'present' : 'missing'}, body ${String(detail || '').slice(0, 300)}`,
        );
    }
    return ticket;
}

// With a server id the client joins that exact server (the one whose details
// the joining screen shows), otherwise Roblox picks one like the Play button.
function buildLaunchUrl(placeId, ticket, serverId, joinAttemptId) {
    const trackerId = getBrowserTrackerId();
    const locale = getLaunchLocale();
    const params = new URLSearchParams({
        request: serverId ? 'RequestGameJob' : 'RequestGame',
        browserTrackerId: trackerId,
        placeId: String(placeId),
    });
    if (serverId) params.set('gameId', serverId);
    params.set('isPlayTogetherGame', 'false');
    params.set('joinAttemptId', joinAttemptId);
    params.set('joinAttemptOrigin', 'PlayButton');
    const placeLauncherUrl = `https://www.roblox.com/Game/PlaceLauncher.ashx?${params}`;

    return [
        'roblox-player:1',
        'launchmode:play',
        `gameinfo:${ticket}`,
        `launchtime:${Date.now()}`,
        `placelauncherurl:${encodeURIComponent(placeLauncherUrl)}`,
        `browsertrackerid:${trackerId}`,
        `robloxLocale:${locale}`,
        `gameLocale:${locale}`,
        'channel:',
        'LaunchExp:InApp',
    ].join('+');
}

function launchAccountInfo(account) {
    const headshot = headshotCache.get(account.userId);
    return {
        username: account.username,
        avatarUrl: headshot?.state === 'Completed' ? headshot.imageUrl : null,
    };
}

async function playAs(account, currentUserId) {
    if (isLaunching) return;
    const placeId = getPlaceId();
    if (!placeId || !currentUserId) return;

    isLaunching = true;
    menu?.toggle(false);

    // The same joining screen as a normal launch, plus who is joining.
    const dialog = openJoinDialog({
        customLogo: await getCustomLaunchLogo(),
        closeOnBackgroundClick: await settings.closeUiByClickingTheBackground,
    });
    dialog.setLaunchAccount(launchAccountInfo(account));
    dialog.showJoiningStatus();
    const gameInfoPromise = loadGameInfo(dialog);
    const wantServerInfo = Boolean(await settings.AlwaysGetInfo);

    let ticket = null;
    let joinResponse = null;
    let error = null;
    let blockedMessage = null;
    let switched = false;

    try {
        await switchTo(currentUserId, account.userId);
        switched = true;
        if ((await fetchAuthenticatedUserId()) !== account.userId) {
            error = 'playAs.expired';
        } else {
            // Ask for a server as that account, like the normal joining screen
            // does for yours, so its details can be shown. Kept short because
            // the website is on the other account until this is done.
            if (wantServerInfo) {
                const result = await fetchJoinInfo({
                    placeId,
                    launchType: { isGenericJoin: true },
                    isActive: () => dialog.isActive,
                    maxAttempts: 2,
                });
                blockedMessage = result.blockedMessage || null;
                joinResponse = result.joinResponse;
            }
            if (!blockedMessage) ticket = await requestLaunchTicket();
        }
    } catch (e) {
        console.error('RoValra: Play As failed', e);
        error = switched ? 'playAs.failed' : 'playAs.switchFailed';
    }

    // The website must be back on the original account before anything else happens.
    if (switched && !(await switchBack(account.userId, currentUserId))) {
        error = 'playAs.stuck';
        ticket = null;
    }

    // Switching rotated the blob. The other account is still signed in, so
    // remember that for the new blob and the button shows instantly next time.
    const newBlob = readSwitcherBlob();
    if (switched && newBlob) writeCachedHasOthers(hashBlob(newBlob), true);

    isLaunching = false;

    if (error) {
        dialog.showClosableResult(await t(error));
        return;
    }
    if (blockedMessage) {
        dialog.showClosableResult(blockedMessage);
        return;
    }
    if (!dialog.isActive) return;

    const serverId = joinResponse?.joinScript?.GameId || null;
    const joinAttemptId = crypto.randomUUID();
    // This screen stays up for the launch; the normal joining screen skips it.
    markPlayAsLaunch(joinAttemptId);
    launchDeeplink(buildLaunchUrl(placeId, ticket, serverId, joinAttemptId));
    dialog.watchForLaunch(placeId);
    if (serverId) {
        showServerInfo(dialog, placeId, joinResponse, gameInfoPromise).catch(
            (e) => console.error('RoValra: Play As server info failed', e),
        );
    }
}

async function showServerInfo(dialog, placeId, joinResponse, gameInfoPromise) {
    const joinScript = joinResponse.joinScript;
    const [region, gameInfo] = await Promise.all([
        resolveServerRegion(joinResponse),
        gameInfoPromise,
        fetchServerDetails(placeId, [joinScript.GameId]).catch(() => null),
    ]);
    if (!dialog.isActive) return;
    dialog.setServerInfo({
        gameName: gameInfo.gameName,
        iconUrl: gameInfo.iconUrl,
        details: {
            serverId: joinScript.GameId,
            isPrivateServer: false,
            owner: null,
            regionCode: region.regionCode,
            regionName: region.regionName,
            placeVersion: joinScript.PlaceVersion,
            channel: joinScript.ChannelName,
            rccVersion: joinScript.RccVersion,
        },
    });
    if (!gameInfo.iconUrl) removeEmptyGameIcon();
}

async function fetchIcon(id, type) {
    if (!id) return null;
    try {
        const [icon] = await getBatchThumbnails([id], type, '150x150');
        return icon?.state === 'Completed' && icon.imageUrl
            ? icon.imageUrl
            : null;
    } catch {
        return null;
    }
}

function removeEmptyGameIcon() {
    document
        .querySelectorAll(
            '.rovalra-gamelaunch-game-icon:not([src]), .rovalra-gamelaunch-game-icon[src=""]',
        )
        .forEach((img) => img.remove());
}

async function loadGameInfo(dialog) {
    const gameName = getGameName();
    const iconUrl =
        (await fetchIcon(getUniverseId(), 'GameIcon')) ||
        (await fetchIcon(getPlaceId(), 'PlaceIcon'));
    if (dialog.isActive && (gameName || iconUrl)) {
        dialog.setServerInfo({ gameName, iconUrl });
        if (!iconUrl) removeEmptyGameIcon();
    }
    return { gameName, iconUrl };
}

async function loadHeadshots(userIds) {
    const missing = userIds.filter((id) => !headshotCache.has(id));
    if (missing.length === 0) return;
    try {
        const thumbs = await getBatchThumbnails(
            missing,
            'AvatarHeadshot',
            '150x150',
        );
        for (const thumb of thumbs) {
            if (thumb && thumb.state !== 'Pending') {
                headshotCache.set(Number(thumb.targetId), thumb);
            }
        }
    } catch {}
}

function createAccountRow(account, currentUserId) {
    const { userId } = account;
    const row = createRow(() => playAs(account, currentUserId));
    row.tabIndex = 0;
    row.setAttribute('role', 'menuitem');
    row.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        playAs(account, currentUserId);
    });

    const avatar = createThumbnailElement(
        headshotCache.get(userId) || { state: 'Error' },
        account.username || String(userId),
        'rovalra-play-as-avatar',
        { width: '32px', height: '32px' },
    );

    const text = document.createElement('div');
    text.className = 'flex flex-col rovalra-play-as-text';
    text.appendChild(createNameLine(account));

    const username = document.createElement('span');
    username.className = 'text-caption-subtle rovalra-play-as-username';
    username.textContent = account.username
        ? `@${account.username}`
        : String(userId);
    text.appendChild(username);

    row.append(avatar, text);
    return row;
}

function createMessage(text) {
    const msg = document.createElement('div');
    msg.className = 'text-caption-subtle rovalra-play-as-message';
    msg.textContent = text;
    return msg;
}

async function renderMenu() {
    if (!menu) return;
    const header = await createHeader();

    const spinnerWrap = document.createElement('div');
    spinnerWrap.className = 'rovalra-play-as-spinner';
    spinnerWrap.appendChild(createSpinner({ size: '32px' }));
    menu.panel.classList.add('rovalra-play-as-loading');
    menu.panel.replaceChildren(header, spinnerWrap);
    menu.reposition();

    let result;
    try {
        result = await lookupAccounts();
        const others = result.accounts.filter(
            (a) => a.userId !== result.activeUserId,
        );
        await loadHeadshots(others.map((a) => a.userId));
        result.others = others;
    } catch (e) {
        console.error('RoValra: Play As could not load accounts', e);
        result = null;
    } finally {
        menu?.panel.classList.remove('rovalra-play-as-loading');
    }
    if (!menu) return;

    if (!result) {
        menu.panel.replaceChildren(
            header,
            createMessage(await t('playAs.loadFailed')),
        );
    } else if (result.others.length === 0) {
        menu.panel.replaceChildren(
            header,
            createMessage(await t('playAs.noAccounts')),
        );
    } else {
        const list = document.createElement('div');
        list.className = 'rovalra-play-as-list';
        for (const account of result.others) {
            list.appendChild(createAccountRow(account, result.activeUserId));
        }
        menu.panel.replaceChildren(header, list);
    }
    menu.reposition();
}

function removeButton() {
    menu?.panel?.remove();
    menu = null;
    resizeSubscription?.unobserve?.();
    resizeSubscription = null;
    button?.remove();
    button = null;
}

function syncHeight(playButton) {
    const height = playButton.getBoundingClientRect().height;
    if (height > 0 && button) {
        button.style.setProperty('--rovalra-play-as-size', `${height}px`);
    }
}

async function addButton(container) {
    if (
        isAdding ||
        !container ||
        button?.isConnected ||
        document.getElementById(BUTTON_ID)
    ) {
        return;
    }
    isAdding = true;
    try {
        await insertButton(container);
    } finally {
        isAdding = false;
    }
}

async function insertButton(container) {
    const playButton = container.querySelector(PLAY_BUTTON_SELECTOR);
    if (!playButton) return;

    // Only offer the button when Roblox's switcher has another account signed in.
    // If that was already checked for this exact switcher list, the button is
    // added straight away and the check is refreshed in the background.
    if (!document.querySelector('meta[name="user-data"]')) return;
    const blob = readSwitcherBlob();
    if (!blob) return;
    const cached = readCachedHasOthers(hashBlob(blob));
    if (cached === null) {
        try {
            if (!hasOtherAccounts(await lookupAccounts())) return;
        } catch {
            return;
        }
    } else if (!cached) {
        return;
    } else {
        lookupAccounts()
            .then((switcher) => {
                if (!hasOtherAccounts(switcher)) removeButton();
            })
            .catch(() => {});
    }
    if (document.getElementById(BUTTON_ID)) return;

    const row =
        container.querySelector('.stacked-play-button-primary') || container;
    try {
        const style = window.getComputedStyle(row);
        if (style.display !== 'flex') row.style.display = 'flex';
        if (style.flexDirection !== 'row') row.style.flexDirection = 'row';
    } catch {}

    const label = await t('playAs.tooltip');
    button = document.createElement('button');
    button.type = 'button';
    button.id = BUTTON_ID;
    button.className = `btn-primary-md ${BUTTON_CLASS}`;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.appendChild(
        Icon({ icon: 'person-with-smaller-person', size: 'large' }),
    );
    row.appendChild(button);
    addTooltip(button, label, { position: 'top' });

    menu?.panel?.remove();
    menu = createDropdownMenu({
        trigger: button,
        items: [],
        onValueChange: () => {},
        maxHeight: PANEL_MAX_HEIGHT,
    });
    menu.panel.classList.add('rovalra-play-as-panel');

    button.addEventListener('click', async () => {
        if (menu?.panel.getAttribute('data-state') !== 'open') return;
        try {
            await renderMenu();
        } catch (error) {
            console.error('RoValra: Failed to render Play As menu', error);
        }
    });

    syncHeight(playButton);
    resizeSubscription?.unobserve?.();
    resizeSubscription = observeResize(playButton, () =>
        syncHeight(playButton),
    );
}

export async function init() {
    if (!(await settings.playAsEnabled)) return;
    if (!getPlaceId()) return;

    // Start looking up the accounts now instead of after the Play button shows.
    const blob = readSwitcherBlob();
    if (blob && readCachedHasOthers(hashBlob(blob)) !== false) {
        lookupAccounts().catch(() => {});
    }

    observeElement(CONTAINER_SELECTOR, (container) => {
        addButton(container).catch(() => {});
    });
    observeElement(
        `${CONTAINER_SELECTOR} ${PLAY_BUTTON_SELECTOR}`,
        (playButton) => {
            addButton(playButton.closest(CONTAINER_SELECTOR)).catch(() => {});
        },
        { multiple: true },
    );
}
