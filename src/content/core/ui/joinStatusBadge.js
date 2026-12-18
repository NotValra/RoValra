import { getJoinStatus } from '../games/joinStatus.js';
import { Icon } from './buildericon.js';
import { addTooltip } from './tooltip.js';
import { ts } from '../locale/i18n.js';

const BADGE_CLASS = 'rovalra-join-status';
const BLOCKED_CLASS = 'rovalra-join-blocked';
const REPLACED_CLASS = 'rovalra-join-replaced';
const LABEL_CLASS = 'rovalra-join-label';
const tooltipButtons = new WeakSet();

const BLOCKING_KINDS = new Set(['private', 'blocked']);

// profile join buttons are only ~140px wide
function getBadgeContent(status) {
    switch (status.kind) {
        case 'queue':
            return {
                icon: 'three-people',
                text: String(status.position),
                tooltip: ts('joinStatus.queueTooltip', {
                    count: status.position,
                }),
                tone: 'info',
            };
        case 'full':
            return {
                icon: 'three-people',
                text: ts('joinStatus.full'),
                tooltip: ts('joinStatus.fullTooltip'),
                tone: 'info',
            };
        case 'restricted':
            return {
                icon: 'triangle-exclamation',
                tooltip: ts('joinStatus.otherServerTooltip'),
                tone: 'warning',
            };
        case 'private':
            return {
                icon: 'lock-closed',
                text: ts('joinStatus.privateServer'),
                tooltip: ts('joinStatus.privateServerTooltip'),
                tone: 'blocked',
                replaceLabel: true,
            };
        case 'blocked':
            return {
                icon: 'circle-slash',
                text: ts('joinStatus.cantJoin'),
                tooltip: ts(
                    `joinStatus.reasons.${status.reason || 'noPermission'}`,
                ),
                tone: 'blocked',
                replaceLabel: true,
            };
        default:
            return null;
    }
}

function getLabelHost(button) {
    const host = button.querySelector(':scope > span.flex') || button;
    for (const node of [...host.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
            const label = document.createElement('span');
            label.className = LABEL_CLASS;
            node.replaceWith(label);
            label.append(node);
        }
    }
    return host;
}

function clearBadge(button) {
    button.querySelector(`:scope .${BADGE_CLASS}`)?.remove();
    button.classList.remove(BLOCKED_CLASS, REPLACED_CLASS);
    button.removeAttribute('aria-disabled');
    delete button.dataset.rovalraJoinTooltip;
}

function renderBadge(button, content) {
    const badge = document.createElement('span');
    badge.className = `${BADGE_CLASS} ${BADGE_CLASS}--${content.tone}`;
    badge.dataset.rovalraObserverIgnore = 'true';

    if (content.icon) {
        badge.append(Icon({ icon: content.icon, size: '14px' }));
    }
    if (content.text) {
        const text = document.createElement('span');
        text.textContent = content.text;
        badge.append(text);
    }

    if (content.replaceLabel) button.classList.add(REPLACED_CLASS);
    getLabelHost(button).append(badge);
}

function blockClick(event) {
    if (event.currentTarget.getAttribute('aria-disabled') !== 'true') return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

function ensureTooltip(button) {
    if (tooltipButtons.has(button)) return;
    tooltipButtons.add(button);
    button.addEventListener('click', blockClick, true);
    addTooltip(button, () => button.dataset.rovalraJoinTooltip || '', {
        position: 'top',
        shouldShow: () => !!button.dataset.rovalraJoinTooltip,
    });
}

export async function applyJoinStatus(button, userId) {
    if (!button || !userId) return;

    const key = String(userId);
    if (button.dataset.rovalraJoinStatusUser === key) return;
    button.dataset.rovalraJoinStatusUser = key;

    clearBadge(button);
    ensureTooltip(button);
    renderBadge(button, { icon: 'circle-notch', tone: 'loading' });

    const status = await getJoinStatus(key);
    if (!button.isConnected || button.dataset.rovalraJoinStatusUser !== key) {
        return;
    }

    clearBadge(button);
    const content = getBadgeContent(status);
    if (!content) return;

    renderBadge(button, content);
    button.dataset.rovalraJoinTooltip = content.tooltip;
    if (BLOCKING_KINDS.has(status.kind)) {
        button.classList.add(BLOCKED_CLASS);
        button.setAttribute('aria-disabled', 'true');
    }
}
