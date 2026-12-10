import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';

const FRIENDS_SECTION_SELECTOR = '#rbx-friends-running-games';
const FRIEND_SERVER_SELECTOR = '.rbx-friends-game-server-item';
const EMPTY_STATE_SELECTOR = '.empty-game-instances-container';
const HIDDEN_CLASS = 'rovalra-friend-servers-hidden';

// The section is hidden until at least one friend server shows up, so it
// doesn't flash in and out while Roblox is still loading it.
function updateSection(section) {
    const hasFriendServers =
        section.querySelector(FRIEND_SERVER_SELECTOR) !== null;
    section.classList.toggle(HIDDEN_CLASS, !hasFriendServers);
}

function updateCurrentSection() {
    const section = document.querySelector(FRIENDS_SECTION_SELECTOR);
    if (section) updateSection(section);
}

export async function init() {
    if (!(await settings.hideEmptyFriendServersEnabled)) return;

    observeElement(FRIENDS_SECTION_SELECTOR, updateSection, {
        multiple: true,
    });

    // Roblox swaps the server list and the empty state in and out when it
    // loads or refreshes, so check again whenever either one changes.
    observeElement(
        `${FRIENDS_SECTION_SELECTOR} ${FRIEND_SERVER_SELECTOR}, ${FRIENDS_SECTION_SELECTOR} ${EMPTY_STATE_SELECTOR}`,
        updateCurrentSection,
        { multiple: true, onRemove: updateCurrentSection },
    );
}
