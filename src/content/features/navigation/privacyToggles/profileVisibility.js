import { callRobloxApi } from '../../../core/api.js';

const OPTIONS = [
    ['privacyToggles.dropdowns.shared.allUsers', 'AllUsers'],
    [
        'privacyToggles.dropdowns.shared.friendsFollowingFollowers',
        'FriendsFollowingAndFollowers',
    ],
    ['privacyToggles.dropdowns.shared.friendsFollowing', 'FriendsAndFollowing'],
    ['privacyToggles.dropdowns.shared.friends', 'Friends'],
    ['privacyToggles.dropdowns.shared.trustedFriends', 'TrustedFriends'],
    ['privacyToggles.dropdowns.shared.noOne', 'NoOne'],
];

/**
 * Shared toggle for the profile visibility settings
 * (friend list, previous usernames, bio).
 * @returns {import('../privacyToggles').Dropdown}
 */
export function createProfileVisibilityToggle({
    name,
    settingKey,
    settingAttached,
    icon,
}) {
    let currentOptionSelected;

    return {
        title: `privacyToggles.dropdowns.${name}.name`,
        name,
        settingAttached,
        icon: { icon, filled: true },
        getInitialItems: async (accountSettings) => {
            const privacy = accountSettings[settingKey];

            /** @type {import('../privacyToggles').DropdownOption[]} */
            const options = OPTIONS.map(([label, value]) => ({ label, value }));
            const current = options.find(
                (a) => a.value === privacy?.currentValue,
            );

            // Roblox didn't send this setting (or sent a value we don't
            // know), so we can't show the real value: hide the row.
            if (!current) return [];

            current.default = true;
            currentOptionSelected = current.value;

            const availableOptions = (privacy.options || []).map(
                (a) => a.option.optionValue,
            );
            if (availableOptions.length) {
                options.forEach(
                    (a) => (a.hidden = !availableOptions.includes(a.value)),
                );
            }

            return options;
        },
        valueChanged: async (value) => {
            if (currentOptionSelected === value) return true;
            const previous = currentOptionSelected;
            currentOptionSelected = value;

            try {
                // Same endpoint Roblox's own settings page uses to save these.
                const res = await callRobloxApi({
                    subdomain: 'apis',
                    endpoint: '/user-settings-api/v2/user-settings',
                    method: 'POST',
                    body: { [settingKey]: value },
                });
                if (res.ok) return true;
            } catch (e) {
                console.warn(`RoValra: Failed to save ${settingKey}`, e);
            }

            currentOptionSelected = previous;
            return false;
        },
    };
}
