import { settings } from '../../core/settings/getSettings.js';

const SETTING_NAME = 'compactChatEnabled';
const HIDE_BUTTON_SETTING = 'compactChatHideNewGroupEnabled';
const ROOT_ATTRIBUTE = 'data-rovalra-compact-chat';
const HIDE_BUTTON_ATTRIBUTE = 'data-rovalra-compact-chat-hide-new-group';
const STYLE_ID = 'rovalra-compact-chat-style';

// Only shrinks the chat window while it is minimized (aria-expanded="false").
// When it is open, Roblox's normal 286px width is left untouched.
const CSS = `
html[${ROOT_ATTRIBUTE}] section.react-chat-top-radius[aria-label="Chat"]:has(> [role="button"][aria-expanded="false"]) {
    width: fit-content !important;
    min-width: 0 !important;
}
html[${ROOT_ATTRIBUTE}] section.react-chat-top-radius[aria-label="Chat"] > [role="button"][aria-expanded="false"] {
    width: auto !important;
    justify-content: flex-start !important;
    gap: 12px !important;
    padding-left: 16px !important;
}
html[${ROOT_ATTRIBUTE}] section.react-chat-top-radius[aria-label="Chat"] > [role="button"][aria-expanded="false"] > div.grow-1 {
    flex-grow: 0 !important;
}
html[${ROOT_ATTRIBUTE}][${HIDE_BUTTON_ATTRIBUTE}] section.react-chat-top-radius[aria-label="Chat"] > [role="button"][aria-expanded="false"] > button {
    display: none !important;
}
html[${ROOT_ATTRIBUTE}][${HIDE_BUTTON_ATTRIBUTE}] section.react-chat-top-radius[aria-label="Chat"] > [role="button"][aria-expanded="false"] {
    padding-left: 20px !important;
    padding-right: 20px !important;
}
`;

let initialized = false;

function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
}

function applySetting(enabled) {
    if (enabled) {
        ensureStyle();
        document.documentElement.setAttribute(ROOT_ATTRIBUTE, 'true');
    } else {
        document.documentElement.removeAttribute(ROOT_ATTRIBUTE);
    }
}

function applyHideButton(enabled) {
    if (enabled) {
        document.documentElement.setAttribute(HIDE_BUTTON_ATTRIBUTE, 'true');
    } else {
        document.documentElement.removeAttribute(HIDE_BUTTON_ATTRIBUTE);
    }
}

export async function init() {
    if (initialized) return;
    initialized = true;

    applySetting((await settings[SETTING_NAME]) === true);
    applyHideButton((await settings[HIDE_BUTTON_SETTING]) === true);

    document.addEventListener('rovalra:settingSaved', (event) => {
        const { name, value } = event.detail || {};
        if (name === SETTING_NAME) applySetting(value === true);
        if (name === HIDE_BUTTON_SETTING) applyHideButton(value === true);
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[SETTING_NAME]) {
            applySetting(changes[SETTING_NAME].newValue === true);
        }
        if (changes[HIDE_BUTTON_SETTING]) {
            applyHideButton(changes[HIDE_BUTTON_SETTING].newValue === true);
        }
    });
}