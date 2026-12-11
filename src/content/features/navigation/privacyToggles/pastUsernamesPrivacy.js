import { callRobloxApi } from '../../../core/api.js';

let currentOptionSelected;

/** @type {import('../privacyToggles').Dropdown} */
export default {
    title: 'privacyToggles.dropdowns.pastUsernamesPrivacy.name',
    name: 'pastUsernamesPrivacy',
    settingAttached: 'privacyTogglesDropdownPastUsernamesPrivacyEnabled',
    icon: {
        icon: 'clock',
        filled: true,
    },
    getInitialItems: async (accountSettings) => {
        const privacy = accountSettings.whoCanSeeMyPastUsernames;
        const availableOptions = (privacy?.options || []).map(
            (a) => a.option.optionValue,
        );

        /** @type {import('../privacyToggles').DropdownOption[]} */
        let options = [
            {
                label: 'privacyToggles.dropdowns.shared.allUsers',
                value: 'AllUsers',
            },
            {
                label: 'privacyToggles.dropdowns.shared.friendsFollowingFollowers',
                value: 'FriendsFollowingAndFollowers',
            },
            {
                label: 'privacyToggles.dropdowns.shared.friendsFollowing',
                value: 'FriendsAndFollowing',
            },
            {
                label: 'privacyToggles.dropdowns.shared.friends',
                value: 'Friends',
            },
            {
                label: 'privacyToggles.dropdowns.shared.trustedFriends',
                value: 'TrustedFriends',
            },
            {
                label: 'privacyToggles.dropdowns.shared.noOne',
                value: 'NoOne',
            },
        ];

        (
            options.find((a) => a.value === privacy?.currentValue) || options[0]
        ).default = true;

        currentOptionSelected = privacy?.currentValue || options[0].value;

        if (availableOptions.length) {
            options.forEach(
                (a) => (a.hidden = !availableOptions.includes(a.value)),
            );
        }

        return options;
    },
    valueChanged: async (value) => {
        if (currentOptionSelected === value) return;
        currentOptionSelected = value;

        await callRobloxApi({
            subdomain: 'apis',
            endpoint: '/user-settings-api/v2/user-settings',
            method: 'POST',
            body: {
                whoCanSeeMyPastUsernames: value,
            },
        });
    },
};
