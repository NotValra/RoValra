import { t } from '../../core/locale/i18n';
import { settings } from '../../core/settings/getSettings';
import { createDropdown, createDropdownMenu } from '../../core/ui/dropdown';
import {
    createNavbarButton,
    removeNavbarButton,
} from '../../core/ui/navbarButton';
import { callRobloxApi } from '../../core/api';
import { Icon } from '../../core/ui/buildericon.ts';
import { showSystemAlert } from '../../core/ui/roblox/alert.js';

// Privacy Toggles
import onlineStatus from './privacyToggles/onlineStatus.js';
import joinStatus from './privacyToggles/joinStatus.js';
import privateServerPrivacy from './privacyToggles/privateServerPrivacy.js';
import inventoryPrivacy from './privacyToggles/inventoryPrivacy.js';
import friendsListPrivacy from './privacyToggles/friendsListPrivacy.js';
import pastUsernamesPrivacy from './privacyToggles/pastUsernamesPrivacy.js';
import bioPrivacy from './privacyToggles/bioPrivacy.js';

const SETTING_NAME = 'privacyTogglesEnabled';
const NAV_ID = 'rovalra-privacy-toggle-navbtn';

const OLD_ICON_SETTING_NAME = 'privacyTogglesOldIconEnabled';

const PROFILE_VISIBILITY_SETTING_KEYS = [
    'whoCanSeeMyFriendsList',
    'whoCanSeeMyPastUsernames',
    'whoCanSeeMyAboutSection',
];

let abortController = new AbortController();
let togglesEnabled = 0;
let currentNavItem;
let navItemPromise = null;
let toggleChangeSettingFunctions = [];
let currentlisteners = [];

// If you want to create more toggles use the example.js file as a base in the privacyToggles folder

/** @type {import('./privacyToggles.d.ts').Dropdown[]} */
const DROPDOWNS = [
    onlineStatus,
    joinStatus,
    privateServerPrivacy,
    inventoryPrivacy,
    friendsListPrivacy,
    pastUsernamesPrivacy,
    bioPrivacy,
];

function addNavBtn() {
    if (!navItemPromise) navItemPromise = createNavBtn();
    return navItemPromise;
}

async function createNavBtn() {
    const button = await createNavbarButton({
        id: NAV_ID,
        iconData:
            '<icon size="x-large" style="color: var(--rovalra-main-text-color)"' +
            ((await settings[OLD_ICON_SETTING_NAME])
                ? '>three-bars-horizontal'
                : ' filled>lock-closed') +
            '</icon>',
        tooltipText: await t('privacyToggles.nav.tooltip'),
    });
    if (!button || navItemPromise === null) return;

    currentNavItem = button;
    try {
        await addDropdown(button);
    } catch (error) {
        console.error(
            'RoValra: Failed to build privacy toggles dropdown',
            error,
        );
    }
}

function appendInlineControl(row, control) {
    const textWrapper = row.querySelector('.text-truncate-split.flex.flex-col');
    if (!textWrapper) return;

    Object.assign(textWrapper.style, {
        alignItems: 'center',
        display: 'flex',
        flexDirection: 'row',
        gap: '12px',
        justifyContent: 'space-between',
        width: '100%',
    });

    const title = textWrapper.querySelector('.foundation-web-menu-item-title');
    if (title) {
        Object.assign(title.style, {
            flex: '1 1 auto',
            minWidth: '0',
        });
    }

    textWrapper.appendChild(control);
}

async function dropdownItemsFormat(dropdownItems) {
    const formattedItems = await Promise.all(
        dropdownItems.map(async (option) => {
            return { ...option, label: await t(option.label) };
        }),
    );

    return formattedItems;
}

async function checkNoToggles(
    noTogglesEl,
    togglesEnabledCount = togglesEnabled,
) {
    noTogglesEl.style.display = togglesEnabledCount > 0 ? 'none' : 'block';
    console.log(togglesEnabledCount);
}

async function changeToggleElements(dropdown = createDropdown(), currentItems) {
    const dropdownElement = dropdown.panel.querySelector(
        'div.flex-dropdown-menu',
    );

    for (const item of dropdownElement.children) {
        const connectedItemInfo = currentItems.filter(
            (a) => a.value == item.getAttribute('data-value'),
        )[0];

        item.disabled = connectedItemInfo.disabled;
        item.style.display = connectedItemInfo.hidden ? 'none' : 'block';
    }
}

async function addDropdown(navItem = currentNavItem) {
    const dropdownMenu = createDropdownMenu({
        trigger: navItem,
        items: [
            {
                label: 'placeholder',
                value: 'placeholder',
            },
        ],
        position: 'center',
        maxHeight: 600,
    });
    // Rows go into the scrollable list so the last toggle isn't clipped.
    const menuList =
        dropdownMenu.panel.querySelector('.flex-dropdown-menu') ||
        dropdownMenu.panel;

    // The menu changes width while it's open (rows loading, or picking a
    // longer value like "Friends, Following, and Followers"), so keep it
    // inside the viewport whenever its size changes.
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => dropdownMenu.reposition?.()).observe(
            dropdownMenu.panel,
        );
    }

    const accountSettingsRes = await callRobloxApi({
        subdomain: 'apis',
        endpoint: '/user-settings-api/v1/user-settings/settings-and-options',
        noCache: true,
    });

    const accountSettings = await accountSettingsRes.json();

    // Profile visibility settings are only returned by the v3 endpoint, so
    // fetch them separately and convert them to the v1 shape used above.
    try {
        const profileSettingsRes = await callRobloxApi({
            subdomain: 'apis',
            endpoint: `/user-settings-api/v3/user-settings/settings-and-options?${PROFILE_VISIBILITY_SETTING_KEYS.map((key) => `settingKeys=${key}`).join('&')}`,
            noCache: true,
        });
        const profileSettings = await profileSettingsRes.json();

        for (const setting of profileSettings?.settings || []) {
            accountSettings[setting.settingKey] = {
                currentValue: setting.value?.enumValue,
                options: (setting.options || []).map((option) => ({
                    option: { optionValue: option.choice?.enumValue },
                })),
            };
        }
    } catch (e) {
        console.warn('RoValra: Failed to fetch profile visibility settings', e);
    }

    const btn = dropdownMenu.panel.querySelector('.rovalra-dropdown-item');

    const noTogglesEl = document.createElement('div');
    noTogglesEl.classList.add(
        'rovalra-dropdown-item',
        'rovalra-privacysettings-notoggles',
    );
    noTogglesEl.textContent = await t('privacyToggles.noTogglesEnabled');
    noTogglesEl.style.textAlign = 'center';
    noTogglesEl.style.padding = '10px';
    menuList.appendChild(noTogglesEl);

    for (const dropdown of DROPDOWNS) {
        const clonedBtn = btn.cloneNode(true);

        let currentItems = await dropdown.getInitialItems(accountSettings);
        if (!currentItems?.length) continue;

        const div = document.createElement('div');
        div.className = clonedBtn.className;
        div.setAttribute('role', 'option');
        div.setAttribute('data-value', dropdown.name);
        div.append(...clonedBtn.children);
        div.style.display =
            (await settings[dropdown.settingAttached]) ||
            (await settings[dropdown.settingAttached]) !== false
                ? 'block'
                : 'none';

        if (
            (await settings[dropdown.settingAttached]) ||
            (await settings[dropdown.settingAttached]) !== false
        )
            togglesEnabled += 1;

        console.log(
            (await settings[dropdown.settingAttached]) ||
                (await settings[dropdown.settingAttached]) !== false,
            await settings[dropdown.settingAttached],
            (await settings[dropdown.settingAttached]) !== false,
        );

        if (!currentlisteners.includes(dropdown.name)) {
            currentlisteners.push(dropdown.name);
            document.addEventListener(
                'rovalra:settingSaved',
                async ({ detail }) => {
                    if (
                        !dropdownEl ||
                        !detail.name ||
                        detail.name !== dropdown.settingAttached
                    )
                        return;
                    div.style.display = detail.value ? 'block' : 'none';
                    togglesEnabled += detail.value ? 0.5 : -0.5; // had to set this to 0.5 because for some reason this event would fire twice
                    checkNoToggles(noTogglesEl);
                },
                { signal: abortController.signal },
            );
        }

        clonedBtn.remove();

        const titleParent = div.querySelector('div > span');
        const title = document.createElement('span');
        const settingIcon = Icon(dropdown.icon);
        title.innerText = await t(dropdown.title);
        title.style.paddingLeft = '8px';
        titleParent.innerHTML = '';
        titleParent.append(settingIcon, title);

        let selectedValue = currentItems.filter((i) => i.default == true)[0]
            .value;
        const dropdownEl = createDropdown({
            items: await dropdownItemsFormat(currentItems),
            initialValue: selectedValue,
            onValueChange: async (newValue) => {
                const previousValue = selectedValue;
                selectedValue = newValue;
                Promise.resolve(dropdown.valueChanged(newValue)).then(
                    async (saved) => {
                        if (saved !== false) return;
                        // Roblox didn't save it, so put the old value back.
                        selectedValue = previousValue;
                        dropdownEl.setValue(previousValue);
                        showSystemAlert(
                            await t('privacyToggles.saveFailed'),
                            'warning',
                        );
                    },
                );
                toggleChangeSettingFunctions
                    .filter((a) => a.name !== dropdown.name)
                    .forEach((a) => a.callback(dropdown.name, newValue));
            },
        });

        dropdownEl.element.rovalraSetValue = dropdownEl.setValue;
        dropdownEl.element.style.marginLeft = 'auto';
        dropdownEl.element.addEventListener('click', (e) =>
            e.stopPropagation(),
        );

        const trigger = dropdownEl.element.querySelector(
            '.rovalra-dropdown-trigger',
        );
        if (trigger) {
            trigger.style.height = '30px';
            trigger.style.minHeight = '30px';
            trigger.style.padding = '0 8px';
            trigger.style.fontSize = '12px';
        }

        if (dropdown.changeSettingsBasedOtherSettings) {
            async function changeSettingsCallback(
                otherSettingName,
                otherSettingValue,
            ) {
                console.log(
                    'GOT OTHER CHANGE SETTING',
                    otherSettingName,
                    otherSettingValue,
                );
                const callbackResult =
                    await dropdown.changeSettingsBasedOtherSettings(
                        currentItems,
                        otherSettingName,
                        otherSettingValue,
                        dropdownEl.setValue,
                    );
                console.log('got callback result', callbackResult);
                currentItems = callbackResult;
                changeToggleElements(dropdownEl, callbackResult);
            }
            toggleChangeSettingFunctions.push({
                name: dropdown.name,
                callback: changeSettingsCallback,
            });
        }

        appendInlineControl(div, dropdownEl.element);

        changeToggleElements(dropdownEl, currentItems);

        menuList.append(div);
    }

    btn.remove();

    checkNoToggles(noTogglesEl);
}

function cleanup() {
    removeNavbarButton(NAV_ID);
    currentNavItem = undefined;
    navItemPromise = null;

    currentlisteners = [];
    abortController.abort();
    abortController = new AbortController();

    togglesEnabled = 0;
}

export async function init() {
    if (await settings[SETTING_NAME]) {
        addNavBtn();
    }

    document.addEventListener('rovalra:settingSaved', async ({ detail }) => {
        if (!detail.name || detail.name !== SETTING_NAME) return;

        if (detail.value) {
            addNavBtn();
        } else {
            cleanup();
        }
    });
}
