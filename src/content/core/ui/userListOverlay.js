import { getUserFullData, getUserProfileData } from '../apis/users.js';
import { isRobloxAdmin } from '../apis/robloxAdmin.js';
import { ts } from '../locale/i18n.js';
import { settings } from '../settings/getSettings.js';
import { observeIntersection } from '../observer.js';
import { createOverlay } from './overlay.js';
import { Icon } from './buildericon.ts';
import {
    createThumbnailElement,
    fetchThumbnails,
} from '../thumbnail/thumbnails.js';

const PROFILE_BATCH_SIZE = 100;

function createIcon(name, { filled = false, className = '', label } = {}) {
    const icon = Icon({
        icon: name,
        filled,
        size: 'small',
        classes: [
            'grow-0',
            'shrink-0',
            'basis-auto',
            ...className.split(' '),
        ].filter(Boolean),
    });
    if (label) {
        icon.setAttribute('aria-label', label);
        icon.title = label;
    }
    icon.textContent = name;
    return icon;
}

function createVerifiedBadge() {
    const badge = document.createElement('span');
    badge.className =
        'rovalra-user-list-badge rovalra-user-list-verified relative flex items-center justify-center';
    badge.title = ts('quickSearch.verified');
    badge.append(
        createIcon('verified-backplate', {
            filled: true,
            className: 'content-system-emphasis',
        }),
        createIcon('verified-check', { filled: true, className: 'absolute' }),
    );
    badge.lastChild.style.color = 'white';
    return badge;
}

function createPlusBadge() {
    const badge = createIcon('roblox-plus', {
        className: 'content-system-contrast',
        label: ts('common.robloxPlusSubscriber'),
    });
    badge.classList.add('rovalra-user-list-badge', 'rovalra-user-list-plus');
    return badge;
}

function createAdminBadge() {
    const badge = createIcon('tilt', {
        filled: true,
        label: ts('robloxAdminBadges.badge'),
    });
    badge.classList.add('rovalra-user-list-badge', 'rovalra-user-list-admin');
    return badge;
}

const BADGE_ORDER = ['admin', 'verified', 'plus'];
const BADGE_FACTORIES = {
    admin: createAdminBadge,
    verified: createVerifiedBadge,
    plus: createPlusBadge,
};

function setBadge(row, type, enabled) {
    const badges = row.badges;
    const existing = badges.querySelector(`[data-badge="${type}"]`);
    if (!enabled) {
        existing?.remove();
        return;
    }
    if (existing) return;

    const badge = BADGE_FACTORIES[type]();
    badge.dataset.badge = type;
    const nextType = BADGE_ORDER.slice(BADGE_ORDER.indexOf(type) + 1).find(
        (t) => badges.querySelector(`[data-badge="${t}"]`),
    );
    badges.insertBefore(
        badge,
        nextType ? badges.querySelector(`[data-badge="${nextType}"]`) : null,
    );
}

async function fetchProfiles(ids) {
    const profiles = new Map();
    const batches = [];
    for (let i = 0; i < ids.length; i += PROFILE_BATCH_SIZE) {
        batches.push(ids.slice(i, i + PROFILE_BATCH_SIZE));
    }
    const results = await Promise.all(
        batches.map((batch) => getUserProfileData(batch).catch(() => null)),
    );
    results.forEach((result) => {
        (result?.profileDetails || []).forEach((profile) => {
            profiles.set(Number(profile.userId), profile);
        });
    });
    return profiles;
}

function applyProfile(row, profile) {
    if (!profile) return;
    if (profile.isDeleted) {
        getUserFullData(row.id).then((user) => {
            if (!user?.name || !row.element.isConnected) return;
            
            const displayName = user.displayName || user.name;
            const username = user.name;

            row.nameText.textContent = displayName;
            row.thumbnail.alt = displayName;

            row.handle.textContent = `@${username}`;
        });
    } else {
        const displayName =
            profile.names?.displayName || profile.names?.combinedName;
        const username = profile.names?.username;
        if (displayName && !row.hasKnownName) {
            row.nameText.textContent = displayName;
            row.thumbnail.alt = displayName;
        }
        if (username) row.handle.textContent = `@${username}`;
    }
    setBadge(row, 'verified', profile.isVerified === true);
    setBadge(row, 'plus', profile.hasRobloxSubscription === true);
}

function createRow(user, known, thumbData, renderDetails) {
    const id = Number(user.id);
    const displayName =
        known?.displayName ||
        known?.username ||
        ts('friendOwnership.unknownUser', { id });

    const element = document.createElement('div');
    element.className = 'rovalra-user-list-row';

    const thumbnail = createThumbnailElement(
        thumbData,
        displayName,
        'avatar-card-image',
    );
    thumbnail.className = 'rovalra-user-list-thumbnail';

    const names = document.createElement('div');
    names.className = 'rovalra-user-list-names';

    const nameRow = document.createElement('span');
    nameRow.className = 'rovalra-user-list-name';
    const nameText = document.createElement('span');
    nameText.className = 'rovalra-user-list-display-name';
    nameText.textContent = displayName;
    const badges = document.createElement('span');
    badges.className = 'rovalra-user-list-badges';
    nameRow.append(nameText, badges);

    const handle = document.createElement('span');
    handle.className = 'rovalra-user-list-handle';
    handle.textContent = known?.username ? `@${known.username}` : '';

    names.append(nameRow, handle);

    const details = renderDetails?.(user);
    if (details) {
        details.classList.add('rovalra-user-list-detail');
        names.appendChild(details);
    }

    const link = document.createElement('a');
    link.className = 'rovalra-user-list-profile-link';
    link.href = `https://www.roblox.com/users/${id}/profile`;
    link.append(thumbnail, names);
    element.appendChild(link);

    const row = {
        id,
        element,
        thumbnail,
        nameText,
        handle,
        badges,
        hasKnownName: Boolean(known?.displayName || known?.username),
    };

    setBadge(
        row,
        'verified',
        Boolean(known?.isVerified || known?.hasVerifiedBadge),
    );
    setBadge(row, 'plus', known?.hasRobloxSubscription === true);
    return row;
}

export async function showUserListOverlay({
    title,
    users,
    knownUsers = new Map(),
    thumbnailMap,
    renderDetails,
    onClose,
}) {
    const ids = users.map((user) => Number(user.id));
    const thumbs =
        thumbnailMap ||
        (await fetchThumbnails(
            ids.map((id) => ({ id })),
            'AvatarHeadshot',
            '150x150',
        ).catch(() => new Map()));

    const body = document.createElement('div');
    body.className = 'rovalra-user-list';

    const rows = users.map((user) => {
        const id = Number(user.id);
        const row = createRow(
            user,
            knownUsers.get(id),
            thumbs.get(id),
            renderDetails,
        );
        body.appendChild(row.element);
        return row;
    });

    const adminObservers = new Set();
    const overlay = createOverlay({
        title,
        bodyContent: body,
        maxWidth: '420px',
        maxHeight: 'calc(100vh - 100px)',
        showLogo: true,
        onClose: () => {
            adminObservers.forEach((observer) => observer.unobserve());
            adminObservers.clear();
            onClose?.();
        },
    });

    fetchProfiles(ids).then((profiles) => {
        rows.forEach((row) => {
            if (row.element.isConnected)
                applyProfile(row, profiles.get(row.id));
        });
    });

    const showAdmin = (await settings.robloxAdminBadgesEnabled) === true;
    if (!showAdmin) return { overlay, rows: rows.map((row) => row.element) };

    rows.forEach((row) => {
        if (!row.element.isConnected) return;
        const observer = observeIntersection(row.element, (entry) => {
            if (!entry.isIntersecting) return;
            observer.unobserve();
            adminObservers.delete(observer);
            isRobloxAdmin(row.id).then((isAdmin) => {
                if (row.element.isConnected) {
                    setBadge(row, 'admin', isAdmin === true);
                }
            });
        });
        adminObservers.add(observer);
    });

    return { overlay, rows: rows.map((row) => row.element) };
}
