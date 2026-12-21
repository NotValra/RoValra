import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { addTooltip } from '../../core/ui/tooltip.js';
import { ts } from '../../core/locale/i18n.js';

const PILL_CLASS = 'rovalra-deleted-user-pill';
const CARD_NAME_SELECTOR = 'li.avatar-card[id] .avatar-name';

const revealedUserIds = new Set();
let started = false;

function addPill(nameEl) {
    const card = nameEl.closest('li.avatar-card[id]');
    if (!card || !revealedUserIds.has(Number(card.id))) return;

    const container = nameEl.parentElement;
    if (!container || container.querySelector(`.${PILL_CLASS}`)) return;

    const pill = document.createElement('span');
    pill.className = PILL_CLASS;
    pill.dataset.rovalraObserverIgnore = 'true';
    pill.textContent = ts('deletedUserNames.pill');
    addTooltip(pill, ts('deletedUserNames.tooltip'), { position: 'top' });
    container.append(pill);
}

function refreshPills() {
    document.querySelectorAll(CARD_NAME_SELECTOR).forEach(addPill);
}

export async function init() {
    if (started) return;
    started = true;

    const enabled = (await settings.deletedUserNamesEnabled) === true;
    document.dispatchEvent(
        new CustomEvent('rovalra-deleted-user-names', {
            detail: { enabled },
        }),
    );
    if (!enabled) return;

    document.addEventListener('rovalra-deleted-users-revealed', (e) => {
        for (const user of e.detail || []) {
            revealedUserIds.add(Number(user.userId));
        }
        refreshPills();
    });

    observeElement(CARD_NAME_SELECTOR, addPill, { multiple: true });
}
