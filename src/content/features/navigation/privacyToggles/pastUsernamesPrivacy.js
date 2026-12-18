import { createProfileVisibilityToggle } from './profileVisibility.js';

export default createProfileVisibilityToggle({
    name: 'pastUsernamesPrivacy',
    settingKey: 'whoCanSeeMyPastUsernames',
    settingAttached: 'privacyTogglesDropdownPastUsernamesPrivacyEnabled',
    icon: 'clock',
});
