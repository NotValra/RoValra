import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { getUserIdFromUrl } from '../../../core/idExtractor.js';
import { applyJoinStatus } from '../../../core/ui/joinStatusBadge.js';

const PROFILE_JOIN_BUTTON = 'button#user-profile-header-JoinExperience';
const CAROUSEL_JOIN_BUTTON =
    '.friend-tile-dropdown--iarc:not(.rovalra-user-card-tooltip) .in-game-friend-card-actions > button.bg-action-emphasis';
const CAROUSEL_TILE = '.friends-carousel-tile';

let started = false;

function getHoveredFriendId() {
    const tile = [...document.querySelectorAll(CAROUSEL_TILE)].find((el) =>
        el.matches(':hover'),
    );
    const href = tile
        ?.querySelector('a[href*="/users/"]')
        ?.getAttribute('href');
    return href?.match(/\/users\/(\d+)/)?.[1] || null;
}

export async function init() {
    if (started) return;
    if (!(await settings.joinStatusEnabled)) return;
    started = true;

    observeElement(
        PROFILE_JOIN_BUTTON,
        (button) => {
            const userId = getUserIdFromUrl();
            if (userId) applyJoinStatus(button, userId);
        },
        { multiple: true },
    );

    observeElement(
        CAROUSEL_JOIN_BUTTON,
        (button) => {
            const userId = getHoveredFriendId();
            if (userId) applyJoinStatus(button, userId);
        },
        { multiple: true },
    );
}
