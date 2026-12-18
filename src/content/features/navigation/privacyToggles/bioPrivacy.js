import { createProfileVisibilityToggle } from './profileVisibility.js';

export default createProfileVisibilityToggle({
    name: 'bioPrivacy',
    settingKey: 'whoCanSeeMyAboutSection',
    settingAttached: 'privacyTogglesDropdownBioPrivacyEnabled',
    icon: 'pencil-square',
});
