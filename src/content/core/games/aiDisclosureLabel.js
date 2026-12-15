import { Icon } from '../ui/buildericon.ts';
import { addTooltip } from '../ui/tooltip.js';

export const MATURITY_SELECTOR = '#game-age-recommendation-container';
const LABEL_CLASS = 'rovalra-ai-disclosure';

function escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value;
    return div.innerHTML;
}

export function addAiDisclosureLabel(
    maturityContainer,
    { source, text, tooltip = '', tooltipHtml },
) {
    const parent = maturityContainer?.parentElement;
    if (!maturityContainer.isConnected || !parent) return null;

    const existing = parent.querySelectorAll(`:scope > .${LABEL_CLASS}`);
    if ([...existing].some((el) => el.dataset.source === source)) return null;

    const label = document.createElement('div');
    label.className = LABEL_CLASS;
    label.dataset.source = source;

    const textEl = document.createElement('span');
    textEl.className = 'text';
    textEl.textContent = `${text} `;

    if (tooltip || tooltipHtml) {
        const infoIcon = Icon({ icon: 'circle-i', size: 'small' });
        infoIcon.setAttribute('role', 'img');
        infoIcon.setAttribute('aria-label', tooltip || text);
        addTooltip(infoIcon, tooltipHtml ?? escapeHtml(tooltip), {
            position: 'top',
        });
        textEl.append(infoIcon);
    }

    label.append(textEl);
    (existing[existing.length - 1] ?? maturityContainer).after(label);
    return label;
}
