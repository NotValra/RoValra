import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { createButton } from '../../../core/ui/buttons.js';
import { addTooltip } from '../../../core/ui/tooltip.js';

export async function init() {
    if (!(await settings.thumbnailAltTextEnabled)) return;

    observeElement(
        '#game-details-carousel-container .carousel-item:not(.carousel-video) > img[alt]',
        (img) => {
            const item = img.parentElement;
            const alt = img.alt.trim();
            if (!alt || item.querySelector('.rovalra-thumbnail-alt-btn')) return;

            const btn = createButton('ALT', 'secondary', {
                classList: ['rovalra-thumbnail-alt-btn'],
            });
            addTooltip(btn, alt, { position: 'top', pinOnClick: true });
            item.appendChild(btn);
        },
        { multiple: true },
    );
}
