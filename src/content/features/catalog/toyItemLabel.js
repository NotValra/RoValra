import { observeAttributes, observeElement } from '../../core/observer.js';
import { getCatalogItemFromUrl } from '../../core/idExtractor.js';
import { settings } from '../../core/settings/getSettings.js';
import { t } from '../../core/locale/i18n.js';
import { addTooltip } from '../../core/ui/tooltip.js';
import { TOY_ASSET_IDS, TOY_BUNDLE_IDS } from '../../core/configs/toyItems.js';

const LABEL_CLASS = 'rovalra-toy-label';
const ITEM_LINK_SELECTOR = 'a[href*="/catalog/"], a[href*="/bundles/"]';
const THUMB_SELECTOR =
    '.item-card-thumb-container, .rovalra-item-thumb-container';

let text = {};

function isToyItem(item) {
    if (!item) return false;
    const id = Number(item.id);
    return item.itemType === 'Bundle'
        ? TOY_BUNDLE_IDS.has(id)
        : TOY_ASSET_IDS.has(id);
}

function createLabel() {
    const label = document.createElement('span');
    label.className = LABEL_CLASS;
    label.textContent = text.label;
    addTooltip(label, text.tooltip, { position: 'top' });
    return label;
}

function setLabel(container, show) {
    const existing = container.querySelector(`:scope > .${LABEL_CLASS}`);
    if (!show) {
        existing?.remove();
        return;
    }
    if (!existing) container.appendChild(createLabel());
}

function findItemLink(thumb) {
    return (
        thumb.closest(ITEM_LINK_SELECTOR) ||
        thumb.querySelector(ITEM_LINK_SELECTOR) ||
        thumb
            .closest('.item-card-container, .list-item, .rovalra-item-card')
            ?.querySelector(ITEM_LINK_SELECTOR) ||
        null
    );
}

function handleCard(thumb) {
    const link = findItemLink(thumb);
    if (!link) return;

    const update = () =>
        setLabel(thumb, isToyItem(getCatalogItemFromUrl(link.href)));
    update();
    observeAttributes(link, update, ['href']);
}

function handleItemPage(container) {
    setLabel(container, isToyItem(getCatalogItemFromUrl()));
}

export async function init() {
    if (!(await settings.toyItemLabelEnabled)) return;

    const [label, tooltip] = await Promise.all([
        t('toyItemLabel.label'),
        t('toyItemLabel.tooltip'),
    ]);
    text = { label, tooltip };

    observeElement(THUMB_SELECTOR, handleCard, {
        multiple: true,
    });

    if (getCatalogItemFromUrl()) {
        observeElement('.item-details-thumbnail-container', handleItemPage, {
            multiple: true,
        });
    }
}
