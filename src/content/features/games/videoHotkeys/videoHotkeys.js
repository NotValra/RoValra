import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { t, ts } from '../../../core/locale/i18n.js';
import { addTooltip } from '../../../core/ui/tooltip.js';
import { getAssets } from '../../../core/assets.js';

// Roblox's own trailer player (GameDetails bundle, "VideoPlayer"):
// .game-preview-video-container [data-testid="video-preview-wrapper"] holds the <video>
// and a controls overlay: progress Slider, play/pause IconButton, then a volume control
// (volume Slider and mute IconButton), then a fullscreen IconButton that Roblox only
// renders when fullscreen is enabled (not on game pages).
const WRAPPER_SELECTOR =
    '.game-preview-video-container [data-testid="video-preview-wrapper"]';
const ICON_BUTTON_SELECTOR =
    'button.MuiIconButton-root:not(.rovalra-video-fullscreen-btn)';
const SLIDER_SELECTOR = 'input[type="range"], .MuiSlider-root';
// An attribute, not a class: React rewrites the wrapper's className once the video is ready.
const READY_ATTRIBUTE = 'data-rovalra-video-hotkeys';
const READY_SELECTOR = `[${READY_ATTRIBUTE}]`;
const HINT_SELECTOR = '[data-rovalra-hotkey-hint]';
const SEEK_SECONDS = 5;
const buttonObservers = new WeakMap();
let initialized = false;

function isTyping(target) {
    return (
        target instanceof Element &&
        (target.isContentEditable ||
            // Sliders (the player's progress and volume) are not typing.
            !!target.closest('input:not([type="range"]), textarea, select'))
    );
}

function isFullscreen(wrapper) {
    const element = document.fullscreenElement;
    return (
        !!element && (element.contains(wrapper) || wrapper.contains(element))
    );
}

function getActiveWrapper() {
    const wrappers = [...document.querySelectorAll(READY_SELECTOR)];
    const focused = document.activeElement;
    const active = wrappers.find(
        (wrapper) => isFullscreen(wrapper) || wrapper.contains(focused),
    );
    if (active) return active;

    // Hover only counts when nothing else has focus, so keys meant for a
    // focused control elsewhere on the page are left alone.
    if (
        focused &&
        focused !== document.body &&
        focused !== document.documentElement
    ) {
        return null;
    }
    return wrappers.find((wrapper) => wrapper.matches(':hover')) ?? null;
}

function getPlayerButtons(wrapper) {
    // The progress bar is also a slider; the volume slider comes last.
    const slider = [...wrapper.querySelectorAll(SLIDER_SELECTOR)].pop();
    const buttons = [...wrapper.querySelectorAll(ICON_BUTTON_SELECTOR)];

    // The volume control is the smallest ancestor of the volume slider that
    // holds exactly one button: the mute button.
    let volumeControl = null;
    for (
        let el = slider?.parentElement;
        el && el !== wrapper;
        el = el.parentElement
    ) {
        const inside = buttons.filter((button) => el.contains(button));
        if (inside.length === 1) volumeControl = el;
        if (inside.length) break;
    }
    if (!volumeControl) return {};
    const muteButton = buttons.find((button) => volumeControl.contains(button));

    const others = buttons.filter((button) => !volumeControl.contains(button));
    const isBefore = (button) =>
        !!(
            volumeControl.compareDocumentPosition(button) &
            Node.DOCUMENT_POSITION_PRECEDING
        );
    return {
        muteButton,
        volumeControl,
        playButton: others.find(isBefore),
        nativeFullscreen: others.find(
            (button) =>
                !isBefore(button) &&
                volumeControl.parentElement.contains(button),
        ),
    };
}

function toggleFullscreen(wrapper) {
    const { nativeFullscreen } = getPlayerButtons(wrapper);
    if (nativeFullscreen) nativeFullscreen.click();
    else if (isFullscreen(wrapper)) document.exitFullscreen().catch(() => {});
    else if (!document.fullscreenElement) {
        wrapper.requestFullscreen().catch(() => {});
    }
}

function toggleMute(wrapper, video) {
    const { muteButton } = getPlayerButtons(wrapper);
    if (muteButton) muteButton.click();
    else video.muted = !video.muted;
}

function togglePlay(wrapper, video) {
    const { playButton } = getPlayerButtons(wrapper);
    if (playButton) playButton.click();
    else if (video.paused) video.play().catch(() => {});
    else video.pause();
}

const HOTKEYS_BY_KEY = {
    m: 'KeyM',
    f: 'KeyF',
    ' ': 'Space',
    ArrowLeft: 'ArrowLeft',
    ArrowRight: 'ArrowRight',
};

// Match the letter the layout types (M on AZERTY, F on Dvorak), not the
// QWERTY position. Layouts that can't type m/f (Cyrillic, Greek...) fall back
// to the physical key.
function getHotkey(event) {
    const key = event.key ?? '';
    const normalized = key.length === 1 ? key.toLowerCase() : key;
    if (HOTKEYS_BY_KEY[normalized]) return HOTKEYS_BY_KEY[normalized];
    if (/^\p{L}$/u.test(normalized) && !/^[a-z]$/.test(normalized)) {
        return event.code;
    }
    return null;
}

function handleKeydown(event) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
        return;
    }
    if (isTyping(event.target)) return;

    const wrapper = getActiveWrapper();
    const video = wrapper?.querySelector('video');
    if (!video) return;

    const hotkey = getHotkey(event);
    switch (hotkey) {
        case 'ArrowLeft':
        case 'ArrowRight': {
            // A focused volume slider handles its own arrow keys.
            const { volumeControl } = getPlayerButtons(wrapper);
            if (
                event.target instanceof Element &&
                volumeControl?.contains(event.target) &&
                event.target.closest(SLIDER_SELECTOR)
            ) {
                return;
            }
            const delta =
                hotkey === 'ArrowRight' ? SEEK_SECONDS : -SEEK_SECONDS;
            const end = Number.isFinite(video.duration)
                ? video.duration
                : Infinity;
            video.currentTime = Math.min(
                Math.max(video.currentTime + delta, 0),
                end,
            );
            break;
        }
        case 'KeyM':
            if (!event.repeat) toggleMute(wrapper, video);
            break;
        case 'KeyF':
            if (!event.repeat) toggleFullscreen(wrapper);
            break;
        case 'Space':
            if (!event.repeat) togglePlay(wrapper, video);
            break;
        default:
            return;
    }

    event.preventDefault();
    event.stopPropagation();
}

function isMuted(video) {
    return !!video && (video.muted || video.volume === 0);
}

function addHint(button, getText) {
    if (button.dataset.rovalraHotkeyHint) return;
    button.dataset.rovalraHotkeyHint = 'true';
    addTooltip(button, getText, {
        position: 'top',
        shouldShow: () => !document.fullscreenElement,
    });
}

// addTooltip reads its text when shown, so re-show any hovered hint after a state change.
function refreshHints(wrapper) {
    wrapper.querySelectorAll(HINT_SELECTOR).forEach((button) => {
        if (button.matches(':hover')) {
            button.dispatchEvent(new MouseEvent('mouseenter'));
        }
    });
}

function updateFullscreenButton(button) {
    const assets = getAssets();
    const wrapper = button.closest(READY_SELECTOR);
    const active = !!wrapper && isFullscreen(wrapper);
    button.firstElementChild.style.setProperty(
        '--rovalra-video-fullscreen-icon',
        `url("${active ? assets.videoExitFullscreenIcon : assets.videoFullscreenIcon}")`,
    );
    button.setAttribute(
        'aria-label',
        ts(active ? 'videoHotkeys.exitFullscreen' : 'videoHotkeys.fullscreen'),
    );
}

function createFullscreenButton(wrapper, muteButton) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = [...muteButton.classList]
        .filter((name) => !name.startsWith('Mui-'))
        .concat('rovalra-video-fullscreen-btn')
        .join(' ');
    button.setAttribute('data-rovalra-observer-ignore', 'true');

    const icon = document.createElement('span');
    icon.className = 'rovalra-video-fullscreen-icon';
    button.appendChild(icon);

    button.addEventListener('click', (event) => {
        event.stopPropagation();
        toggleFullscreen(wrapper);
    });
    addHint(button, () => button.getAttribute('aria-label'));

    return button;
}

function setupControls(wrapper) {
    const { playButton, muteButton, volumeControl, nativeFullscreen } =
        getPlayerButtons(wrapper);
    if (!muteButton) return;

    if (playButton) {
        addHint(playButton, () =>
            ts(
                wrapper.querySelector('video')?.paused
                    ? 'videoHotkeys.play'
                    : 'videoHotkeys.pause',
            ),
        );
    }
    addHint(muteButton, () =>
        ts(
            isMuted(wrapper.querySelector('video'))
                ? 'videoHotkeys.unmute'
                : 'videoHotkeys.mute',
        ),
    );

    const ownButton = wrapper.querySelector('.rovalra-video-fullscreen-btn');
    if (nativeFullscreen) {
        ownButton?.remove();
        addHint(nativeFullscreen, () =>
            ts(
                isFullscreen(wrapper)
                    ? 'videoHotkeys.exitFullscreen'
                    : 'videoHotkeys.fullscreen',
            ),
        );
        return;
    }
    if (ownButton) return;

    const button = createFullscreenButton(wrapper, muteButton);
    volumeControl.after(button);
    updateFullscreenButton(button);
}

function setupWrapper(wrapper) {
    if (buttonObservers.has(wrapper)) return;
    wrapper.setAttribute(READY_ATTRIBUTE, '');

    // Media events do not bubble, so listen in the capture phase.
    for (const type of ['play', 'pause', 'volumechange']) {
        wrapper.addEventListener(type, () => refreshHints(wrapper), true);
    }

    buttonObservers.set(
        wrapper,
        observeElement(
            'button.MuiIconButton-root',
            () => setupControls(wrapper),
            { root: wrapper, multiple: true },
        ),
    );
}

export async function init() {
    if (!(await settings.videoHotkeysEnabled) || initialized) return;
    initialized = true;
    await t('videoHotkeys.play');

    document.addEventListener('keydown', handleKeydown, true);
    document.addEventListener('fullscreenchange', () => {
        document
            .querySelectorAll('.rovalra-video-fullscreen-btn')
            .forEach(updateFullscreenButton);
        document
            .querySelectorAll(READY_SELECTOR)
            .forEach((wrapper) => refreshHints(wrapper));
    });

    observeElement(WRAPPER_SELECTOR, setupWrapper, {
        multiple: true,
        onRemove: (wrapper) => {
            buttonObservers.get(wrapper)?.disconnect();
            buttonObservers.delete(wrapper);
        },
    });
}
