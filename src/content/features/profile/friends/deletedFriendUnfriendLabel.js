import { observeElement } from '../../../core/observer.js';
import { t } from '../../../core/locale/i18n.js';

// Roblox bug: on your own friends list, the "..." menu of a deleted user has a
// single unfriend option whose label uses the key "Label.RemoveFriend", which
// doesn't exist in Feature.Friends, so the option is rendered with no text.
// The label is shown through CSS only while Roblox leaves the link empty, so
// nothing is doubled if Roblox fixes the key.
const LINK_SELECTOR = 'a.friend-unfriend';
const LABEL_ATTRIBUTE = 'data-rovalra-label';

let initialized = false;

export async function init() {
    if (initialized) return;
    if (!/\/users\/\d+\/friends/i.test(window.location.pathname)) return;
    initialized = true;

    const label = await t('unfriend.unfriend');

    observeElement(
        LINK_SELECTOR,
        (link) => {
            link.setAttribute(LABEL_ATTRIBUTE, label);
        },
        { multiple: true },
    );
}
