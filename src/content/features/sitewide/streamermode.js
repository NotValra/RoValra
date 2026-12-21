import {
    observeChildren,
    observeElement,
    observeText,
} from '../../core/observer.js';
import { getCachedFriendsList } from '../../core/utils/trackers/friendslist.js';
import { getBlockedUsers } from '../settings/bulkUnblock.js';

const ROBUX_SELECTORS =
    '#nav-robux-amount, #nav-robux-balance, #rovalra-robux-after, .price-tag, .text-robux.ml-1.text-body-medium, .text-robux.ng-binding, .rovalra-streamer-robux-value';
const ITEM_PRICE_CONTEXT_SELECTORS =
    '.item-card-price, .store-card-price, .subscription-card-price, .item-card, .store-card, group-store-item';
const ROBUX_HIDDEN_ATTRIBUTE = 'data-rovalra-robux-hidden';
const ROBUX_REAL_VALUE_CLASS = 'rovalra-robux-real-value';
const ROBUX_HIDDEN_LABEL_CLASS = 'rovalra-robux-hidden-label';
const ROBUX_HIDDEN_TEXT = 'Hidden';
const ROBUX_REVEAL_HINT = 'Click to reveal your Robux';
const ROBUX_VISIBILITY_EVENT = 'rovalra-streamer-robux-visibility';

const STREAMER_CLASSES = {
    robux: 'rovalra-streamer-hide-robux',
    ownProfile: 'rovalra-streamer-own-profile',
};
const STREAMER_OPTIONS = {
    hideMyName: 'rovalra-streamer-hide-my-name',
    hideFriendNames: 'rovalra-streamer-hide-friend-names',
    blurFriendAvatars: 'rovalra-streamer-blur-friend-avatars',
    hideFriendRequestNames: 'rovalra-streamer-hide-request-names',
    hideBlockedList: 'rovalra-streamer-hide-blocked',
};
const NAME_ATTRIBUTE = 'data-rovalra-streamer-name';
const MIXED_NAME_ATTRIBUTE = 'data-rovalra-streamer-name-mixed';
const AVATAR_ATTRIBUTE = 'data-rovalra-streamer-avatar';
const ROBUX_ATTRIBUTE = 'data-rovalra-streamer-robux';
const ROBUX_MENU_SELECTOR =
    '.foundation-web-menu.nav-foundation-menu[role="menu"]';
const ROBUX_MENU_MARKER =
    '#nav-robux, [role="menuitem"][href*="/upgrades/robux"]';
const NAME_QUICK_SELECTOR = 'a, span, h1, h2, h3';
const SWEEP_SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'TEXTAREA',
]);
const SETTINGS_PAGE_PATTERN = /\/my\/account/i;
const NAME_SKIP_FRIEND_SELECTOR =
    '#right-navigation-header, #navigation-container, nav';
const NAME_SWEEP_MS = 1500;
const FRIENDS_DATA_KEY = 'rovalra_friends_data';

const SETTINGS_MASKED_ATTRIBUTE = 'data-rovalra-streamer-masked';
const SETTINGS_MASK_TEXT = 'RoValra Streamer Mode Enabled';
const SETTINGS_PREHIDE_STYLE_ID = 'rovalra-streamer-settings-prehide';

const PHONE_FIELD = '#account-field-phone';
const EMAIL_FIELD = `${PHONE_FIELD} ~ .settings-text-field-container:not(${PHONE_FIELD} ~ .settings-text-field-container ~ .settings-text-field-container)`;
const SETTINGS_PREHIDE_CSS = `
${PHONE_FIELD} .settings-text-span-visible:not([${SETTINGS_MASKED_ATTRIBUTE}]),
${EMAIL_FIELD} .settings-text-span-visible:not([${SETTINGS_MASKED_ATTRIBUTE}]) {
    visibility: hidden !important;
}`;

function setSettingsPrehide(enabled) {
    const existing = document.getElementById(SETTINGS_PREHIDE_STYLE_ID);
    if (!enabled) {
        existing?.remove();
        return;
    }
    if (existing) return;

    const style = document.createElement('style');
    style.id = SETTINGS_PREHIDE_STYLE_ID;
    style.textContent = SETTINGS_PREHIDE_CSS;
    (document.head || document.documentElement).appendChild(style);
}

function setStreamerClass(name, enabled) {
    document.documentElement.classList.toggle(name, enabled);
}

try {
    if (sessionStorage.getItem('rovalra_streamermode') === 'true') {
        if (sessionStorage.getItem('rovalra_settingsPageInfo') !== 'false') {
            setSettingsPrehide(true);
        }
        setStreamerClass(
            STREAMER_CLASSES.robux,
            sessionStorage.getItem('rovalra_hideRobux') === 'true',
        );
        for (const [key, className] of Object.entries(STREAMER_OPTIONS)) {
            setStreamerClass(
                className,
                sessionStorage.getItem(`rovalra_${key}`) === 'true',
            );
        }
    }
} catch (e) {}

export function init() {
    let isHideRobuxEnabled = false;
    let isRevealOnClickEnabled = false;
    let isRobuxRevealed = false;
    let isSettingsPageInfoEnabled = false;

    try {
        isSettingsPageInfoEnabled =
            sessionStorage.getItem('rovalra_streamermode') === 'true' &&
            sessionStorage.getItem('rovalra_settingsPageInfo') !== 'false';
    } catch (e) {}

    const managedRobuxElements = new Set();
    const watchedRobuxElements = new WeakSet();

    const options = Object.fromEntries(
        Object.keys(STREAMER_OPTIONS).map((key) => [key, false]),
    );
    let myNames = new Set();
    let friendNames = new Set();
    let friendIds = new Set();
    let blockedNames = new Set();
    let blockedIds = new Set();
    let blockedLoaded = false;
    let nameRequest = null;
    let nameSelector = null;
    let nameSweepTimer = 0;
    let sweepQueued = false;

    const normalizeName = (text) => text.trim().replace(/^@/, '').toLowerCase();
    const toNameSet = (users) =>
        new Set(
            users
                .flatMap((user) => [user.username, user.displayName])
                .filter(
                    (name) =>
                        typeof name === 'string' && name.trim().length > 2,
                )
                .map(normalizeName),
        );
    const isTrackingFriends = () =>
        options.hideFriendNames || options.blurFriendAvatars;

    function readMyUserId() {
        const meta = document.querySelector('meta[name="user-data"]');
        const names = [meta?.dataset.name, meta?.dataset.displayname]
            .filter(Boolean)
            .map(normalizeName);
        if (names.length > 0) myNames = new Set(names);
        return meta?.dataset.userid || null;
    }

    function updateOwnProfileClass() {
        const userId = readMyUserId();
        const profileId = window.location.pathname.match(
            /\/users\/(\d+)\/profile/i,
        )?.[1];
        setStreamerClass(
            STREAMER_CLASSES.ownProfile,
            Boolean(userId && profileId === userId),
        );
    }

    function getLinkedUserId(element) {
        const href = element
            .closest('a[href*="/users/"]')
            ?.getAttribute('href');
        return href?.match(/\/users\/(\d+)(?:[/?#]|$)/)?.[1] || null;
    }

    function getOwnText(element) {
        if (element.childElementCount === 0) return element.textContent || '';
        let text = '';
        for (const node of element.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) text += node.textContent;
        }
        return text;
    }

    function getNameOwner(element) {
        const text = normalizeName(getOwnText(element));
        if (!text) return null;
        if (options.hideMyName && myNames.has(text)) return 'me';
        const linkedId =
            element.childElementCount === 0 ? getLinkedUserId(element) : null;
        if (
            options.hideBlockedList &&
            (blockedNames.has(text) || blockedIds.has(linkedId))
        ) {
            return 'blocked';
        }
        if (
            !isTrackingFriends() ||
            element.closest(NAME_SKIP_FRIEND_SELECTOR)
        ) {
            return null;
        }
        return friendNames.has(text) || friendIds.has(linkedId)
            ? 'friend'
            : null;
    }

    function markAvatar(image) {
        image.toggleAttribute(
            AVATAR_ATTRIBUTE,
            options.blurFriendAvatars && friendIds.has(getLinkedUserId(image)),
        );
    }

    function markRobuxMenuValue(element) {
        if (element.childElementCount > 0) return;
        const menu = element.closest(ROBUX_MENU_SELECTOR);
        if (!menu?.querySelector(ROBUX_MENU_MARKER)) return;
        element.toggleAttribute(
            ROBUX_ATTRIBUTE,
            /^\d[\d,.\s]*$/.test(element.textContent.trim()),
        );
    }

    const robuxMenuWatchers = new WeakMap();

    function watchRobuxMenuValue(element) {
        markRobuxMenuValue(element);
        robuxMenuWatchers.set(
            element,
            observeChildren(element, () => markRobuxMenuValue(element)),
        );
    }

    function markName(element) {
        if (element.tagName === 'IMG') {
            markAvatar(element);
            return;
        }
        const owner = getNameOwner(element);
        if (owner) {
            if (element.getAttribute(NAME_ATTRIBUTE) !== owner) {
                element.setAttribute(NAME_ATTRIBUTE, owner);
            }
        } else if (element.hasAttribute(NAME_ATTRIBUTE)) {
            element.removeAttribute(NAME_ATTRIBUTE);
        }
        element.toggleAttribute(
            MIXED_NAME_ATTRIBUTE,
            Boolean(owner) && element.childElementCount > 0,
        );
    }

    function sweepNames() {
        if (document.hidden || !document.body) return;
        updateOwnProfileClass();
        const visited = new Set();
        const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT,
        );
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const parent = node.parentElement;
            if (
                !parent ||
                visited.has(parent) ||
                SWEEP_SKIP_TAGS.has(parent.tagName) ||
                !node.nodeValue.trim()
            ) {
                continue;
            }
            visited.add(parent);
            markName(parent);
        }
        for (const element of document.querySelectorAll(
            `[${NAME_ATTRIBUTE}]`,
        )) {
            if (!visited.has(element)) markName(element);
        }
        document
            .querySelectorAll(
                options.blurFriendAvatars ? 'img' : `[${AVATAR_ATTRIBUTE}]`,
            )
            .forEach(markAvatar);
    }

    function scheduleSweep() {
        if (sweepQueued) return;
        sweepQueued = true;
        requestIdleCallback(
            () => {
                sweepQueued = false;
                sweepNames();
            },
            { timeout: NAME_SWEEP_MS },
        );
    }

    async function loadFriendNames() {
        const friends = await getCachedFriendsList().catch(() => []);
        friendIds = new Set(friends.map((friend) => String(friend.id)));
        friendNames = toNameSet(friends);
        if (nameRequest) sweepNames();
    }

    async function loadBlockedNames() {
        if (
            blockedLoaded ||
            !options.hideBlockedList ||
            !SETTINGS_PAGE_PATTERN.test(window.location.pathname)
        ) {
            return;
        }
        blockedLoaded = true;
        const blocked = await getBlockedUsers().catch(() => []);
        blockedIds = new Set(blocked.map((user) => String(user.id)));
        blockedNames = toNameSet(blocked);
        if (nameRequest) sweepNames();
    }

    function updateNameWatch() {
        const selectors = [];
        if (
            options.hideMyName ||
            options.hideBlockedList ||
            isTrackingFriends()
        ) {
            selectors.push(NAME_QUICK_SELECTOR);
        }
        if (options.blurFriendAvatars) selectors.push('img');
        const selector = selectors.join(', ') || null;
        if (selector === nameSelector) return;

        nameRequest?.disconnect();
        nameRequest = null;
        clearInterval(nameSweepTimer);
        nameSelector = selector;
        if (!selector) return;

        readMyUserId();
        nameRequest = observeElement(selector, markName, { multiple: true });
        nameSweepTimer = setInterval(scheduleSweep, NAME_SWEEP_MS);
        if (isTrackingFriends()) loadFriendNames();
    }

    function isRobuxCurrentlyHidden() {
        return isHideRobuxEnabled && !isRobuxRevealed;
    }

    function notifyRobuxVisibility() {
        setStreamerClass(STREAMER_CLASSES.robux, isRobuxCurrentlyHidden());
        document.dispatchEvent(
            new CustomEvent(ROBUX_VISIBILITY_EVENT, {
                detail: {
                    enabled: isHideRobuxEnabled,
                    revealed: isRobuxRevealed,
                    revealOnClick: isRevealOnClickEnabled,
                    hidden: isRobuxCurrentlyHidden(),
                },
            }),
        );
    }

    function getRobuxChild(element, className) {
        const child = element.querySelector(`:scope > .${className}`);
        return child instanceof HTMLElement ? child : null;
    }

    function isNestedRobuxElement(element) {
        if (element.querySelector(ROBUX_SELECTORS)) return true;

        const parent = element.parentElement;
        return Boolean(parent?.closest(`[${ROBUX_HIDDEN_ATTRIBUTE}="true"]`));
    }

    function applyRevealAffordance(element, label) {
        if (isRevealOnClickEnabled) {
            element.style.cursor = 'pointer';
            label.title = ROBUX_REVEAL_HINT;
            label.setAttribute('role', 'button');
            label.setAttribute('tabindex', '0');
            return;
        }

        element.style.removeProperty('cursor');
        label.removeAttribute('title');
        label.removeAttribute('role');
        label.removeAttribute('tabindex');
    }

    function hideRobuxElement(element) {
        try {
            let realValue = getRobuxChild(element, ROBUX_REAL_VALUE_CLASS);
            if (!realValue) {
                realValue = document.createElement('span');
                realValue.className = ROBUX_REAL_VALUE_CLASS;
                element.insertBefore(realValue, element.firstChild);
            }

            let label = getRobuxChild(element, ROBUX_HIDDEN_LABEL_CLASS);
            if (!label) {
                label = document.createElement('span');
                label.className = ROBUX_HIDDEN_LABEL_CLASS;
                label.textContent = ROBUX_HIDDEN_TEXT;
                element.appendChild(label);
            }

            Array.from(element.childNodes).forEach((node) => {
                if (node === realValue || node === label) return;
                realValue.appendChild(node);
            });

            realValue
                .querySelectorAll('.rovalra-usd-estimate')
                .forEach((estimate) => estimate.remove());

            realValue.style.display = 'none';
            label.style.display = '';
            element.setAttribute(ROBUX_HIDDEN_ATTRIBUTE, 'true');
            applyRevealAffordance(element, label);
        } catch (error) {
            if (element.textContent !== ROBUX_HIDDEN_TEXT) {
                element.textContent = ROBUX_HIDDEN_TEXT;
            }
            element.setAttribute(ROBUX_HIDDEN_ATTRIBUTE, 'true');
        }
    }

    function unwrapRobuxElement(element) {
        const realValue = getRobuxChild(element, ROBUX_REAL_VALUE_CLASS);
        const label = getRobuxChild(element, ROBUX_HIDDEN_LABEL_CLASS);

        if (realValue) {
            realValue.style.display = '';
            while (realValue.firstChild) {
                element.insertBefore(realValue.firstChild, realValue);
            }
            realValue.remove();
        }

        label?.remove();
    }

    function revealRobuxElement(element) {
        unwrapRobuxElement(element);
        element.setAttribute(ROBUX_HIDDEN_ATTRIBUTE, 'false');
        element.style.cursor = 'pointer';
    }

    function releaseRobuxElement(element) {
        unwrapRobuxElement(element);
        element.removeAttribute(ROBUX_HIDDEN_ATTRIBUTE);
        element.style.removeProperty('cursor');
    }

    function processRobuxElement(element) {
        if (!(element instanceof HTMLElement)) return;
        if (!element.isConnected) return;

        if (element.closest(ITEM_PRICE_CONTEXT_SELECTORS)) {
            if (managedRobuxElements.has(element)) {
                releaseRobuxElement(element);
                managedRobuxElements.delete(element);
            }
            return;
        }

        if (isNestedRobuxElement(element)) return;

        if (isRobuxCurrentlyHidden()) {
            hideRobuxElement(element);
            managedRobuxElements.add(element);
            return;
        }

        if (isRevealOnClickEnabled) {
            revealRobuxElement(element);
            managedRobuxElements.add(element);
            return;
        }

        if (!managedRobuxElements.has(element)) return;

        releaseRobuxElement(element);
        managedRobuxElements.delete(element);
    }

    function updateRobuxElements() {
        managedRobuxElements.forEach((element) => {
            if (!element.isConnected) managedRobuxElements.delete(element);
        });

        document.querySelectorAll(ROBUX_SELECTORS).forEach(processRobuxElement);
    }

    function watchRobuxElement(element) {
        if (watchedRobuxElements.has(element)) return;
        watchedRobuxElements.add(element);

        observeChildren(element, () => {
            if (!isRobuxCurrentlyHidden()) return;
            processRobuxElement(element);
        });
    }

    function setRobuxRevealed(revealed) {
        if (isRobuxRevealed === revealed) return;

        isRobuxRevealed = revealed;
        updateRobuxElements();
        notifyRobuxVisibility();
    }

    function getToggleTarget(eventTarget) {
        const element =
            eventTarget instanceof HTMLElement
                ? eventTarget
                : eventTarget?.parentElement;

        return element instanceof HTMLElement
            ? element.closest(`[${ROBUX_HIDDEN_ATTRIBUTE}]`)
            : null;
    }

    function handleRobuxToggleEvent(event) {
        if (!isRevealOnClickEnabled || !isHideRobuxEnabled) return;
        if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) {
            return;
        }
        if (!getToggleTarget(event.target)) return;

        event.preventDefault();
        event.stopPropagation();
        setRobuxRevealed(!isRobuxRevealed);
    }

    function applyStreamerModeToSettingsField(element) {
        if (!isSettingsPageInfoEnabled) return;
        if (!window.location.href.includes('/my/account')) return;

        const valueSpan = element.querySelector('.settings-text-span-visible');
        if (!valueSpan) return;
        if (valueSpan.textContent !== SETTINGS_MASK_TEXT) {
            valueSpan.textContent = SETTINGS_MASK_TEXT;
        }
        if (!valueSpan.hasAttribute(SETTINGS_MASKED_ATTRIBUTE)) {
            valueSpan.setAttribute(SETTINGS_MASKED_ATTRIBUTE, '');
        }
    }

    function isSensitiveAccountSettingsField(container) {
        if (container.id === 'account-field-phone') return true;

        if (container.id) return false;

        const phoneField = document.getElementById('account-field-phone');
        let sibling = phoneField?.nextElementSibling;

        while (sibling) {
            if (sibling.classList.contains('settings-text-field-container')) {
                return sibling === container;
            }

            sibling = sibling.nextElementSibling;
        }

        return false;
    }

    function isAccountSettingsPage() {
        return window.location.href.includes('/my/account');
    }

    function updateSettingsPage() {
        if (!isSettingsPageInfoEnabled) return;
        if (!isAccountSettingsPage()) return;

        document
            .querySelectorAll('.settings-text-field-container')
            .forEach((container) => {
                if (isSensitiveAccountSettingsField(container)) {
                    applyStreamerModeToSettingsField(container);
                }
            });
    }

    function updateStreamerMode() {
        chrome.storage.local.get(
            [
                'streamermode',
                'settingsPageInfo',
                'hideRobux',
                'hideRobuxRevealOnClick',
                ...Object.keys(STREAMER_OPTIONS),
            ],
            (data) => {
                try {
                    if (data.streamermode) {
                        sessionStorage.setItem('rovalra_streamermode', 'true');
                        sessionStorage.setItem(
                            'rovalra_settingsPageInfo',
                            data.settingsPageInfo !== false ? 'true' : 'false',
                        );
                        sessionStorage.setItem(
                            'rovalra_hideRobux',
                            data.hideRobux === true ? 'true' : 'false',
                        );
                        for (const key of Object.keys(STREAMER_OPTIONS)) {
                            sessionStorage.setItem(
                                `rovalra_${key}`,
                                data[key] === true ? 'true' : 'false',
                            );
                        }
                    } else {
                        sessionStorage.removeItem('rovalra_streamermode');
                    }
                } catch (e) {}

                isHideRobuxEnabled =
                    Boolean(data.streamermode) && data.hideRobux === true;
                isRevealOnClickEnabled =
                    isHideRobuxEnabled && data.hideRobuxRevealOnClick === true;
                isSettingsPageInfoEnabled =
                    Boolean(data.streamermode) &&
                    data.settingsPageInfo !== false;

                for (const [key, className] of Object.entries(
                    STREAMER_OPTIONS,
                )) {
                    options[key] =
                        Boolean(data.streamermode) && data[key] === true;
                    setStreamerClass(className, options[key]);
                }

                if (!isRevealOnClickEnabled) {
                    isRobuxRevealed = false;
                }

                setSettingsPrehide(isSettingsPageInfoEnabled);
                updateNameWatch();
                loadBlockedNames();
                if (nameRequest) sweepNames();
                updateRobuxElements();
                updateSettingsPage();

                document.dispatchEvent(
                    new CustomEvent('rovalra-streamer-mode', {
                        detail: {
                            enabled: data.streamermode,
                            settingsPageInfo: data.settingsPageInfo !== false,
                            hideRobux: data.hideRobux === true,
                            hideRobuxRevealOnClick: isRevealOnClickEnabled,
                        },
                    }),
                );

                notifyRobuxVisibility();
            },
        );
    }

    updateStreamerMode();

    document.addEventListener('click', handleRobuxToggleEvent, true);
    document.addEventListener('keydown', handleRobuxToggleEvent, true);

    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace !== 'local') return;
        if (
            [
                'streamermode',
                'settingsPageInfo',
                'hideRobux',
                'hideRobuxRevealOnClick',
                ...Object.keys(STREAMER_OPTIONS),
            ].some((key) => changes[key])
        ) {
            updateStreamerMode();
        }
        if (changes[FRIENDS_DATA_KEY] && nameRequest && isTrackingFriends()) {
            loadFriendNames();
        }
    });

    window.addEventListener('rovalra:urlChanged', () => {
        updateOwnProfileClass();
        loadBlockedNames();
    });
    observeElement('meta[name="user-data"]', updateOwnProfileClass);
    observeElement(
        `${ROBUX_MENU_SELECTOR} span, ${ROBUX_MENU_SELECTOR} div`,
        watchRobuxMenuValue,
        {
            multiple: true,
            onRemove: (element) => robuxMenuWatchers.get(element)?.disconnect(),
        },
    );

    observeElement(
        ROBUX_SELECTORS,
        (element) => {
            watchRobuxElement(element);
            processRobuxElement(element);

            const outer = element.parentElement?.closest(ROBUX_SELECTORS);
            if (
                outer instanceof HTMLElement &&
                managedRobuxElements.has(outer)
            ) {
                releaseRobuxElement(outer);
                managedRobuxElements.delete(outer);
                processRobuxElement(element);
            }
        },
        { multiple: true },
    );

    observeElement(
        '.settings-text-field-container',
        () => updateSettingsPage(),
        { multiple: true },
    );

    observeElement(
        '.settings-text-span-visible',
        (element) => {
            observeChildren(element, updateSettingsPage);
            observeText(element, updateSettingsPage);
            updateSettingsPage();
        },
        { multiple: true },
    );
}
