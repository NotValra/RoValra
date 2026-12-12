import { createProfileVisibilityToggle } from './profileVisibility.js';

export default createProfileVisibilityToggle({
    name: 'friendsListPrivacy',
    settingKey: 'whoCanSeeMyFriendsList',
    settingAttached: 'privacyTogglesDropdownFriendsListPrivacyEnabled',
    icon: 'two-people',
});
