import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { createTab } from '../../core/ui/games/tab.js';
import { ts } from '../../core/locale/i18n.js';

const TAB_ID = 'rovalra-badges';
const TAB_HASH = '#!/badges';

let badgesTab = null;

function moveBadgesToTab() {
    if (document.readyState !== 'complete') return;
    // Leave the badges alone if a native or other-extension #tab-badges exists.
    if (document.getElementById('tab-badges')) return;

    const badgesList = document.querySelector('.game-badges-list');
    const container = document.getElementById('horizontal-tabs');
    const contentContainer = document.querySelector(
        '.tab-content.rbx-tab-content',
    );
    if (!badgesList || !container || !contentContainer) return;

    if (
        badgesTab &&
        (badgesTab.tab.parentElement !== container ||
            badgesTab.contentPane.parentElement !== contentContainer)
    ) {
        badgesTab.tab.remove();
        badgesTab.contentPane.remove();
        badgesTab = null;
    }

    if (!badgesTab) {
        badgesTab = createTab({
            id: TAB_ID,
            label: ts('badgesTab.title'),
            container,
            contentContainer,
            hash: TAB_HASH,
        });
        badgesTab.tab.querySelector('a').href = TAB_HASH;
    }

    if (badgesList.parentElement !== badgesTab.contentPane) {
        badgesTab.contentPane.replaceChildren(badgesList);
    }
}

function onHashChange() {
    if (
        window.location.hash === TAB_HASH &&
        badgesTab?.tab.isConnected &&
        !badgesTab.tab.classList.contains('active')
    ) {
        badgesTab.tab.click();
    }
}

let initialized = false;
export async function init() {
    if (initialized) return;
    if ((await settings.badgesTabEnabled) !== true) return;
    initialized = true;

    observeElement(
        '#horizontal-tabs, .tab-content.rbx-tab-content, .game-badges-list',
        moveBadgesToTab,
        { multiple: true },
    );
    window.addEventListener('load', moveBadgesToTab, { once: true });
    window.addEventListener('hashchange', onHashChange);
}
