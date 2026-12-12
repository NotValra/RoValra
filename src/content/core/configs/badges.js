import { getAssets, isUsingOldRovalraLogo } from '../assets.js';
import {
    CREATOR_USER_ID,
    CONTRIBUTOR_USER_IDS,
    RAT_BADGE_USER_ID,
    BLAHAJ_BADGE_USER_ID,
    CAM_BADGE_USER_ID,
    alice_badge_user_id,
    TESTER_USER_IDS,
    ARTIST_USER_IDS,
    TRANSLATOR_USER_IDS,
    GILBERT_USER_ID,
    Robux,
} from './userIds.js';

const assets = getAssets();
const ROVALRA_LOGO_ASSET_NAME = 'rovalraIcon';
const DONATOR_BADGE_STYLES = {
    contributor: {
        filter: 'sepia(80%) saturate(300%) brightness(90%) hue-rotate(-20deg)',
    },
    legacy_donator: {
        filter: 'sepia(100%) saturate(600%) brightness(90%) hue-rotate(5deg)',
    },
    donator_1: {
        filter: 'sepia(1) saturate(1.8) hue-rotate(-35deg) brightness(0.8) contrast(1.2)',
    },
    donator_2: {
        filter: 'grayscale(1) brightness(1.3) contrast(1.2)',
    },
    donator_3: {
        filter: 'sepia(1) saturate(3) hue-rotate(5deg) brightness(1.1)',
    },
};

function getDonatorBadgeStyle(badgeName) {
    return isUsingOldRovalraLogo() ? DONATOR_BADGE_STYLES[badgeName] || {} : {};
}

function applyDynamicBadgeAssets() {
    for (const [badgeName, badge] of Object.entries(BADGE_CONFIG)) {
        badge.id = badgeName;

        if (badge.iconAssetName) {
            Object.defineProperty(badge, 'icon', {
                enumerable: true,
                get() {
                    return getAssets()[badge.iconAssetName];
                },
            });
        }

        if (badge.confettiAssetName) {
            Object.defineProperty(badge, 'confetti', {
                enumerable: true,
                get() {
                    return getAssets()[badge.confettiAssetName];
                },
            });
        }

        if (badge.oldLogoStyleName) {
            Object.defineProperty(badge, 'style', {
                enumerable: true,
                get() {
                    return getDonatorBadgeStyle(badge.oldLogoStyleName);
                },
            });
        }
    }
}

export const BADGE_CONFIG = {
    creator: {
        type: 'header',
        userIds: [CREATOR_USER_ID],
        iconAssetName: ROVALRA_LOGO_ASSET_NAME,
        tooltip: 'Creator of RoValra',
        confettiAssetName: ROVALRA_LOGO_ASSET_NAME,
        style: {},
        alwaysShow: true,
        shiny: true,
    },
    contributor: {
        type: 'header',
        userIds: CONTRIBUTOR_USER_IDS,
        iconAssetName: 'contributorIcon',
        tooltip: 'RoValra Contributor',
        confettiAssetName: 'contributorIcon',
        oldLogoStyleName: 'contributor',
        shiny: true,
        grayGlimmer: true,
        sparkles: true,
        themeColorIcon: true,
    },
    video_star: {
        type: 'header',
        userIds: [],
        iconAssetName: 'videoStarIcon',
        tooltip: 'Roblox Video Star',
        confettiAssetName: 'videoStarIcon',
        shiny: false,
        sparkles: false,
        themeColorIcon: true,
        size: '22px',
    },
    community_feedback_program: {
        type: 'header',
        userIds: [],
        // iconAssetName: 'communityFeedbackProgramIcon',
        builderIcon: 'two-people-speech-bubble',
        builderIconFilled: true,
        tooltip: 'Roblox Community Feedback Program',
        shiny: false,
        sparkles: false,
        themeColorIcon: true,
        size: '22px',
    },
    creator_events: {
        type: 'header',
        userIds: [],
        iconAssetName: 'creatorEventsIcon',
        tooltip: 'Roblox Creator Events',
        shiny: false,
        sparkles: false,
        themeColorIcon: true,
        size: '22px',
    },
    qa_tester: {
        type: 'header',
        userIds: [],
        builderIcon: 'lab-beaker',
        builderIconFilled: true,
        themeColorIcon: true,
        tooltip: 'Roblox QA Tester',
        valiantTooltip: 'Roblox Valiant QA Tester',
        programsTooltip: 'Roblox Early Access & Testing Programs',
        valiantColor: 'rgb(163 103 205)',
        shiny: false,
        sparkles: false,
        size: '22px',
    },
    community_safety_council: {
        type: 'header',
        userIds: [],
        builderIcon: 'shield-check',
        builderIconFilled: false,
        themeColorIcon: true,
        tooltip: 'Roblox Community Safety Council',
        shiny: false,
        sparkles: false,
        size: '22px',
    },
    // Roblox patched protected users :C

    protected_user: {
        type: 'header',
        userIds: [],
        builderIcon: 'shield-lock',
        builderIconFilled: true,
        themeColorIcon: true,
        tooltip:
            "This user is a Protected User. Roblox gives this status only to trusted top creators, and it makes their account impenetrable to false moderation action. Some Protected Users don't show this badge, and some verified users may have it too. If this user was verified in the past, they may also falsely have this badge.",
        shiny: false,
        sparkles: false,
        size: '22px',
    },
    translator: {
        type: 'header',
        userIds: TRANSLATOR_USER_IDS,
        builderIcon: 'language-characters',
        builderIconFilled: true,
        themeColorIcon: true,
        tooltip: 'RoValra Translator',
        confetti: assets.translateIcon,
        size: '22px',
    },

    tester: {
        type: 'header',
        userIds: TESTER_USER_IDS,
        icon: assets.testerIcon,
        tooltip: 'RoValra Lead Tester',
        confetti: assets.testerIcon,
        shiny: true,
        style: {
            filter: 'invert(76%) sepia(85%) saturate(1870%) hue-rotate(358deg) brightness(103%) contrast(106%)',
        },
        size: '28px',
    },
    artist: {
        type: 'header',
        userIds: ARTIST_USER_IDS,
        icon: assets.artistIcon,
        tooltip: 'RoValra Artist',
        confetti: assets.artistIcon,
        shiny: true,
        size: '28px',
    },
    gilbert: {
        type: 'badge',
        userIds: [CREATOR_USER_ID],
        iconAssetName: ROVALRA_LOGO_ASSET_NAME,
        name: 'Gilbert',
        tooltip: 'Creator of RoValra',
        confettiAssetName: ROVALRA_LOGO_ASSET_NAME,
        alwaysShow: true,
    },
    gilbertmaker: {
        type: 'badge',
        userIds: [GILBERT_USER_ID],
        icon: assets.oldRovalraIcon,
        name: 'Gilbert',
        tooltip:
            'Maker of Fisch, where Gilbert (an older icon of RoValra) comes from',
        confetti: assets.oldRovalraIcon,
    },
    rat: {
        type: 'badge',
        userIds: [RAT_BADGE_USER_ID],
        icon: assets.ratBadgeIcon,
        name: 'I make rats',
        tooltip: 'I make rats',
        confetti: assets.fishConfetti,
    },
    blahaj: {
        type: 'badge',
        userIds: [BLAHAJ_BADGE_USER_ID],
        icon: assets.blahaj,
        name: 'BLAHAJ :3',
        tooltip: 'BLAHAJ :3',
        confetti: assets.blahaj,
    },
    cam: {
        type: 'header',
        userIds: [CAM_BADGE_USER_ID],
        icon: assets.cam,
        name: 'kat >w<',
        tooltip: 'kat >w<',
        confetti: assets.cam,
    },
    camEasterEgg: {
        type: 'badge',
        userIds: [CAM_BADGE_USER_ID],
        icon: assets.cam,
        name: 'kat >w<',
        tooltip: 'kat >w<',
        confetti: assets.cam,
    },
    alice: {
        type: 'header',
        userIds: [alice_badge_user_id],
        icon: assets.alice,
        name: 'silly goober',
        tooltip: 'silly goober',
        confetti: assets.alice,
        size: '28px',
    },
    aliceegg: {
        type: 'badge',
        userIds: [alice_badge_user_id],
        icon: assets.alice,
        name: 'silly goober',
        tooltip: 'silly goober',
        confetti: assets.alice,
    },
    robux: {
        type: 'header',
        userIds: [Robux],
        icon: assets.robux,
        name: 'Robux Lover',
        tooltip: 'Robux Lover',
        confetti: assets.robux,
    },
    legacy_donator: {
        type: 'header',
        userIds: [],
        iconAssetName: 'donatorDiamondIcon',
        tooltip:
            'Legacy Donator. Earned by donating to RoValra before donator badges were a thing.',
        confettiAssetName: 'donatorDiamondIcon',
        oldLogoStyleName: 'legacy_donator',
        shiny: true,
    },
    donator_1: {
        type: 'header',
        userIds: [],
        iconAssetName: 'donatorTier1Icon',
        tooltip:
            "Donated any amount of Robux to help Support RoValra's development.",
        url: 'https://www.roblox.com/games/store-section/9452973012',
        oldLogoStyleName: 'donator_1',
    },
    donator_2: {
        type: 'header',
        userIds: [],
        iconAssetName: 'donatorTier2Icon',
        tooltip:
            "Donated 200 or more Robux to help Support RoValra's development.",
        url: 'https://www.roblox.com/games/store-section/9452973012',
        oldLogoStyleName: 'donator_2',
    },
    donator_3: {
        type: 'header',
        userIds: [],
        iconAssetName: 'donatorTier3Icon',
        tooltip:
            "Donated 500 or more Robux to help Support RoValra's development.",
        url: 'https://www.roblox.com/games/store-section/9452973012',
        oldLogoStyleName: 'donator_3',
    },
};

applyDynamicBadgeAssets();
