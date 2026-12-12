import { callRobloxApiJson } from '../../core/api.js';
import { t } from '../../core/locale/i18n.js';
import { settings } from '../../core/settings/getSettings.js';
import {
    createNavbarButton,
    removeNavbarButton,
    setNavbarButtonNotification,
} from '../../core/ui/navbarButton.js';

const SETTING_NAME = 'messagesNavbarButtonEnabled';
const NAV_ID = 'rovalra-messages-navbtn';

async function addNavBtn() {
    const button = await createNavbarButton({
        id: NAV_ID,
        iconData:
            '<icon size="x-large" style="color: var(--color-content-muted)">speech-bubble-align-center</icon>',
        tooltipText: await t('messagesNav.tooltip'),
        insertAfter: '#rovalra-friends-navbtn',
        onClick: () => {
            window.location.href = 'https://www.roblox.com/my/messages/#!/inbox';
        },
    });
    if (!button) return;

    const { count } =
        (await callRobloxApiJson({
            subdomain: 'privatemessages',
            endpoint: '/v1/messages/unread/count',
        }).catch(() => null)) || {};
    if (count) setNavbarButtonNotification(NAV_ID, count);
}

export async function init() {
    if (await settings[SETTING_NAME]) addNavBtn();

    document.addEventListener('rovalra:settingSaved', ({ detail }) => {
        if (detail?.name !== SETTING_NAME) return;
        if (detail.value) addNavBtn();
        else removeNavbarButton(NAV_ID);
    });
}
