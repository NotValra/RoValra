import { observeElement, observeAttributes } from '../../../core/observer.js';
import {
    getUserIdFromFriendUrl,
    getUserIdFromUrl,
} from '../../../core/idExtractor.js';
import { getAuthenticatedUserId } from '../../../core/user.js';
import { settings } from '../../../core/settings/getSettings.js';
import { createMenuButton } from '../../../core/ui/menuButton.js';
import { createContextMenuButton } from '../../../core/ui/profile/contextMenu.js';
import { createButton } from '../../../core/ui/buttons.js';
import { createOverlay } from '../../../core/ui/overlay.js';
import { Icon } from '../../../core/ui/buildericon.ts';
import { callRobloxApi } from '../../../core/api.js';
import { t, ts } from '../../../core/locale/i18n.js';

const LINK_SELECTOR =
    '#friends-web-app .avatar-card-caption a.avatar-name[href]';
const SETTING = 'friendCardMenuEnabled';
const cards = new Map();
let started = false;
let enabled = false;
let ownerId = null;
let ownerPath = null;
let confirmation = null;
let unfriendPending = false;

function isOwnFriendsTab() {
    const hash = window.location.hash.toLowerCase();
    return (
        enabled &&
        window.location.pathname === ownerPath &&
        (!hash || hash === '#!/friends' || hash === '#friends')
    );
}

function translateFriendName(key, name) {
    return ts(key, { name, interpolation: { escapeValue: false } });
}

function confirmUnfriend(link) {
    if (confirmation || unfriendPending || !isOwnFriendsTab()) return;
    const userId = getUserIdFromUrl(link.href);
    if (!userId || String(userId) === ownerId) return;
    const pageOwnerId = ownerId;
    const isCurrent = () =>
        isOwnFriendsTab() &&
        ownerId === pageOwnerId &&
        link.isConnected &&
        link.matches(LINK_SELECTOR) &&
        getUserIdFromUrl(link.href) === userId;

    const body = document.createElement('div');
    const description = document.createElement('p');
    description.id = 'rovalra-friend-menu-confirmation-description';
    description.textContent = translateFriendName(
        'friendCardMenu.confirmDescription',
        link.textContent.trim(),
    );
    const error = document.createElement('p');
    error.className = 'rovalra-friend-menu-error';
    error.setAttribute('role', 'alert');
    body.append(description, error);

    const cancel = createButton(ts('unfriend.cancel'), 'secondary');
    const confirm = createButton(ts('unfriend.unfriend'), 'alert');
    cancel.type = confirm.type = 'button';
    const actions = [cancel, confirm];
    const onKeyDown = (event) => {
        if (event.key === 'Escape' && !unfriendPending) {
            event.preventDefault();
            overlay.close();
        } else if (event.key === 'Tab') {
            const target = event.shiftKey ? actions[0] : actions[1];
            if (unfriendPending) {
                event.preventDefault();
                return;
            }
            if (
                document.activeElement === target ||
                !actions.includes(document.activeElement)
            ) {
                event.preventDefault();
                actions[event.shiftKey ? 1 : 0].focus();
            }
        }
    };
    const title = ts('unfriend.confirmUnfriend');
    const overlay = createOverlay({
        title,
        bodyContent: body,
        actions,
        maxWidth: '420px',
        preventBackdropClose: true,
        showCloseButton: false,
        onClose: () => {
            document.removeEventListener('keydown', onKeyDown);
            confirmation = null;
            if (isCurrent()) cards.get(link)?.menu.button.focus();
        },
    });
    const dialog = overlay.overlay.querySelector('[role="dialog"]');
    dialog.setAttribute('aria-label', title);
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-describedby', description.id);
    dialog.tabIndex = -1;
    const currentConfirmation = { link, isCurrent, close: overlay.close };
    confirmation = currentConfirmation;
    document.addEventListener('keydown', onKeyDown);
    cancel.addEventListener('click', overlay.close);
    cancel.focus();

    confirm.addEventListener('click', async () => {
        if (unfriendPending || confirmation !== currentConfirmation) return;
        if (!isCurrent()) {
            overlay.close();
            return;
        }
        unfriendPending = true;
        dialog.focus();
        cancel.disabled = confirm.disabled = true;
        error.textContent = '';
        try {
            const response = await callRobloxApi({
                subdomain: 'friends',
                endpoint: `/v1/users/${userId}/unfriend`,
                method: 'POST',
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            if (confirmation === currentConfirmation) {
                const shouldReload = isCurrent();
                overlay.close();
                if (shouldReload) window.location.reload();
            }
        } catch (err) {
            console.warn('RoValra: failed to unfriend user', err);
            if (confirmation === currentConfirmation) {
                error.textContent = ts('friendCardMenu.failed');
            }
        } finally {
            unfriendPending = false;
            cancel.disabled = confirm.disabled = false;
            if (confirmation === currentConfirmation) confirm.focus();
        }
    });
}

function clearLink(link) {
    const state = cards.get(link);
    if (!state) return;
    state.menu.destroy();
    state.anchor.remove();
    state.container.classList.remove('rovalra-friend-menu-container');
    state.observer.disconnect();
    cards.delete(link);
}

function renderLink(link) {
    const userId = getUserIdFromUrl(link.href);
    const container = link.closest('.avatar-card-container');
    const name = link.textContent.trim();
    const state = cards.get(link);
    if (
        isOwnFriendsTab() &&
        state?.userId === userId &&
        state.container === container &&
        state.name === name &&
        state.anchor.isConnected
    ) {
        return;
    }
    clearLink(link);
    if (!isOwnFriendsTab()) return;
    if (!container || !userId || String(userId) === ownerId) return;

    const anchor = document.createElement('div');
    anchor.className = 'rovalra-friend-menu-anchor';
    const menu = createMenuButton({
        anchor,
        className: 'rovalra-friend-menu',
        align: 'end',
        buttonClassName: 'rovalra-friend-menu-trigger',
        ariaLabel: translateFriendName('friendCardMenu.more', name),
        buildContent: (body) => {
            if (!isOwnFriendsTab()) {
                menu.close();
                return;
            }
            const { button } = createContextMenuButton(ts('unfriend.unfriend'));
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                menu.close();
                confirmUnfriend(link);
            });
            body.appendChild(button);
            queueMicrotask(() => {
                if (menu.isOpen()) button.focus();
            });
        },
    });
    menu.button.classList.remove('icon-down-16x16');
    menu.button.setAttribute('aria-haspopup', 'menu');
    menu.button.appendChild(
        Icon({ icon: 'more_horiz', size: 'medium', material: true }),
    );
    menu.popover.setAttribute('role', 'menu');
    menu.popover.setAttribute(
        'aria-label',
        menu.button.getAttribute('aria-label'),
    );
    menu.popover.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            menu.close();
            menu.button.focus();
        } else if (event.key === 'Tab') {
            menu.close();
            menu.button.focus();
        } else if (
            ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
        ) {
            event.preventDefault();
            menu.body.querySelector('button')?.focus();
        }
    });
    menu.button.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            menu.open();
            menu.body.querySelector('button')?.focus();
        }
    });
    anchor.appendChild(menu.button);
    container.classList.add('rovalra-friend-menu-container');
    container.appendChild(anchor);
    const observer = observeAttributes(link, () => {
        if (confirmation?.link === link && !confirmation.isCurrent()) {
            confirmation.close();
        }
        renderLink(link);
    }, ['href']);
    cards.set(link, { menu, anchor, container, observer, userId, name });
}

function refresh() {
    if (confirmation && !confirmation.isCurrent()) confirmation.close();
    for (const link of cards.keys()) {
        if (!isOwnFriendsTab() || !link.matches(LINK_SELECTOR)) clearLink(link);
    }
    document.querySelectorAll(LINK_SELECTOR).forEach(renderLink);
}

export async function init() {
    const path = window.location.pathname;
    if (!/\/friends\/?$/i.test(path)) {
        ownerPath = null;
        refresh();
        return;
    }
    const [pageId, authId] = await Promise.all([
        getUserIdFromFriendUrl(),
        getAuthenticatedUserId(true),
    ]);
    if (window.location.pathname !== path) return;
    const ownShortcut =
        /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/users\/friends\/?$/i.test(path);
    const isOwner =
        authId &&
        (ownShortcut || (pageId && String(pageId) === String(authId)));
    ownerId = authId ? String(authId) : null;
    ownerPath = isOwner ? path : null;
    if (started) {
        refresh();
        return;
    }
    if (!isOwner) return;
    started = true;
    await t('unfriend.unfriend');
    enabled = (await settings[SETTING]) === true;
    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace !== 'local' || !changes[SETTING]) return;
        enabled = changes[SETTING].newValue === true;
        refresh();
    });
    window.addEventListener('hashchange', refresh);
    window.addEventListener('rovalra:urlChanged', refresh);
    observeElement(LINK_SELECTOR, renderLink, {
        multiple: true,
        onRemove: (link) => {
            if (confirmation?.link === link) confirmation.close();
            clearLink(link);
        },
    });
}