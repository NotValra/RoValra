import { settings } from '../../core/settings/getSettings.js';
import {
    observeElement,
    observeResize,
    observeAttributes,
} from '../../core/observer.js';

const SETTING_NAME = 'compactChatEnabled';
const HIDE_BUTTON_SETTING = 'compactChatHideNewGroupEnabled';
const FRIEND_SETTING = 'compactFriendChatEnabled';
const FRIEND_ATTRIBUTE = 'data-rovalra-compact-friend-chat';
const ROOT_ATTRIBUTE = 'data-rovalra-compact-chat';
const HIDE_BUTTON_ATTRIBUTE = 'data-rovalra-compact-chat-hide-new-group';

const CHAT_FULL_WIDTH = 286;
const FRIEND_FULL_WIDTH = 260;

let initialized = false;

function applySetting(enabled) {
    if (enabled) {
        document.documentElement.setAttribute(ROOT_ATTRIBUTE, 'true');
    } else {
        document.documentElement.removeAttribute(ROOT_ATTRIBUTE);
    }
    scheduleUpdate();
}

function applyFriend(enabled) {
    if (enabled) {
        document.documentElement.setAttribute(FRIEND_ATTRIBUTE, 'true');
    } else {
        document.documentElement.removeAttribute(FRIEND_ATTRIBUTE);
    }
    scheduleUpdate();
}

function applyHideButton(enabled) {
    if (enabled) {
        document.documentElement.setAttribute(HIDE_BUTTON_ATTRIBUTE, 'true');
    } else {
        document.documentElement.removeAttribute(HIDE_BUTTON_ATTRIBUTE);
    }
}

let rafId = 0;
const watched = new WeakSet();

function updateShifts() {
    rafId = 0;
    const root = document.documentElement;
    const enabled = root.hasAttribute(ROOT_ATTRIBUTE);
    let chatShift = 0;
    let friendShift = 0;

    if (enabled) {
        const chat = document.querySelector(
            '.react-chat-root section[aria-label="Chat"]',
        );
        const chatHeader = chat?.querySelector(':scope > [role="button"]');
        if (chat && chatHeader?.getAttribute('aria-expanded') === 'false') {
            const w = chat.getBoundingClientRect().width;
            if (w > 0 && w < CHAT_FULL_WIDTH) chatShift = CHAT_FULL_WIDTH - w;
        }
        if (root.hasAttribute(FRIEND_ATTRIBUTE)) {
            document
                .querySelectorAll(
                    '.react-chat-root section.react-chat-dialog-shell',
                )
                .forEach((shell) => {
                    const header = shell.querySelector(
                        ':scope > .react-chat-dialog-header',
                    );
                    if (header?.getAttribute('aria-expanded') !== 'false')
                        return;
                    const w = shell.getBoundingClientRect().width;
                    if (w > 0 && w < FRIEND_FULL_WIDTH) {
                        friendShift += FRIEND_FULL_WIDTH - w;
                    }
                });
        }
    }

    root.style.setProperty('--rovalra-chat-shift', `${chatShift}px`);
    root.style.setProperty('--rovalra-friend-shift', `${friendShift}px`);
}

function scheduleUpdate() {
    if (!rafId) rafId = requestAnimationFrame(updateShifts);
}

function watchElement(el) {
    if (watched.has(el)) return;
    watched.add(el);
    observeResize(el, scheduleUpdate);
    const header = el.querySelector(
        ':scope > [role="button"], :scope > .react-chat-dialog-header',
    );
    if (header) observeAttributes(header, scheduleUpdate, ['aria-expanded']);
    scheduleUpdate();
}

function startObservers() {
    observeElement(
        '.react-chat-root section[aria-label="Chat"], .react-chat-root section.react-chat-dialog-shell',
        watchElement,
        { multiple: true, onRemove: scheduleUpdate },
    );
    scheduleUpdate();
}

export async function init() {
    if (initialized) return;
    initialized = true;

    applySetting((await settings[SETTING_NAME]) === true);
    applyHideButton((await settings[HIDE_BUTTON_SETTING]) === true);
    // Enabled by default: only an explicit false turns it off.
    applyFriend((await settings[FRIEND_SETTING]) !== false);
    startObservers();

    document.addEventListener('rovalra:settingSaved', (event) => {
        const { name, value } = event.detail || {};
        if (name === SETTING_NAME) applySetting(value === true);
        if (name === HIDE_BUTTON_SETTING) applyHideButton(value === true);
        if (name === FRIEND_SETTING) applyFriend(value !== false);
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[SETTING_NAME]) {
            applySetting(changes[SETTING_NAME].newValue === true);
        }
        if (changes[HIDE_BUTTON_SETTING]) {
            applyHideButton(changes[HIDE_BUTTON_SETTING].newValue === true);
        }
        if (changes[FRIEND_SETTING]) {
            applyFriend(changes[FRIEND_SETTING].newValue !== false);
        }
    });
}
