import { observeElement } from '../../../core/observer.js';
import { addTooltip } from '../../../core/ui/tooltip.js';
import { createConfetti } from '../../../core/fun/confetti.js';
import { BADGE_CONFIG } from '../../../core/configs/badges.js';
import { createSquareButton } from '../../../core/ui/profile/header/squarebutton.js';
import { getUserIdFromUrl } from '../../../core/idExtractor.js';
import { settings } from '../../../core/settings/getSettings.js';
import { getUserSettings } from '../../../core/donators/settingHandler.js';
import { Icon } from '../../../core/ui/buildericon.js';
import { createOverlay } from '../../../core/ui/overlay.js';
import { createButton } from '../../../core/ui/buttons.js';
import { createFileUpload } from '../../../core/ui/fileupload.js';
import { ts } from '../../../core/locale/i18n.js';
import { callRobloxApi } from '../../../core/api.js';
import { getAuthenticatedUserId } from '../../../core/user.js';
import {
    isEarlyAccessProgramGroup,
    openEarlyAccessProgramsOverlay,
} from './earlyAccessPrograms.js';
import {
    getUserName,
    getUserVerifiedBadgeStatus,
} from '../../../core/apis/users.js';
const badgeCache = new Map();
const groupRuntimeBadgeCache = new Map();
const protectedUserCache = new Map();
const PROTECTED_USER_BADGE_NAME = 'protected_user';
const DISPLAY_NAME_NOT_AVAILABLE_CODE = 9;
const VIDEO_STAR_GROUP_ID = 4199740;
const VIDEO_STAR_BADGE_NAME = 'video_star';
const COMMUNITY_FEEDBACK_PROGRAM_GROUP_ID = 12051064;
const COMMUNITY_FEEDBACK_PROGRAM_BADGE_NAME = 'community_feedback_program';
const CREATOR_EVENTS_GROUP_ID = 9420522;
const CREATOR_EVENTS_BADGE_NAME = 'creator_events';
const QA_TESTER_GROUP_ID = 3055661;
const QA_TESTER_BADGE_NAME = 'qa_tester';
const QA_TESTER_VALIANT_ROLE_ID = 20990035;
const qaBadgeVariantCache = new Map();
const userGroupRolesCache = new Map();
const COMMUNITY_SAFETY_COUNCIL_GROUP_ID = 309577991;
const COMMUNITY_SAFETY_COUNCIL_BADGE_NAME = 'community_safety_council';
const DONATOR_BADGE_KEYS = [
    'donator_1',
    'donator_2',
    'donator_3',
    'legacy_donator',
];
const DONATOR_PERKS_URL =
    'https://www.roblox.com/my/account?rovalra=donator+perks';
let groupRolesListenerInitialized = false;
let previewBadgeImage = null;
let previewOverlayOpened = false;

function isBadgePreviewRequested() {
    return new URLSearchParams(window.location.search).has(
        'rovalraBadgePreview',
    );
}

function openBadgePreviewOverlay() {
    const body = document.createElement('div');

    const description = document.createElement('p');
    description.textContent = ts('settings.ui.profileBadge.previewDescription');
    description.className = 'rovalra-badge-preview-description';

    const upload = createFileUpload({
        id: 'rovalra-badge-preview-upload',
        accept: 'image/webp',
        compress: false,
        onFileSelect: (data) => {
            if (!data.startsWith('data:image/webp')) {
                upload.clearPreview();
                upload.setFileName(null);
                upload.showClear(false);
                upload.showError(ts('common.invalidImageFile'));
                return;
            }
            previewBadgeImage = data;
            rerenderCurrentProfileBadges();
        },
        onFileClear: () => {
            previewBadgeImage = null;
            rerenderCurrentProfileBadges();
        },
    });
    upload.element.classList.add('rovalra-badge-preview-upload');
    upload.element.appendChild(upload.getPreviewElement());

    body.append(description, upload.element);

    let overlay;
    const doneButton = createButton(
        ts('settings.ui.profileBadge.previewDone'),
        'primary',
        { onClick: () => overlay.close() },
    );

    overlay = createOverlay({
        title: ts('settings.ui.profileBadge.previewTitle'),
        bodyContent: body,
        actions: [doneButton],
        maxWidth: '440px',
        showLogo: true,
    });
}

function isVideoStarGroupMember(item) {
    return item?.group?.id === VIDEO_STAR_GROUP_ID;
}

function isCommunityFeedbackProgramGroupMember(item) {
    return item?.group?.id === COMMUNITY_FEEDBACK_PROGRAM_GROUP_ID;
}

function isCommunitySafetyCouncilGroupMember(item) {
    return item?.group?.id === COMMUNITY_SAFETY_COUNCIL_GROUP_ID;
}

function isCreatorEventsGroupMember(item) {
    return item?.group?.id === CREATOR_EVENTS_GROUP_ID;
}

function isQaTesterGroupMember(item) {
    return item?.group?.id === QA_TESTER_GROUP_ID;
}

function getRuntimeGroupBadges(userId) {
    const badges = groupRuntimeBadgeCache.get(String(userId)) || [];
    return protectedUserCache.get(String(userId)) === true
        ? [...badges, PROTECTED_USER_BADGE_NAME]
        : badges;
}

async function checkProtectedUser(userId) {
    const [isVerified, username, authedUserId] = await Promise.all([
        getUserVerifiedBadgeStatus(userId),
        getUserName(userId),
        getAuthenticatedUserId(),
    ]);
    if (isVerified || !username || !authedUserId) return false;
    if (String(authedUserId) === String(userId)) return false;

    const response = await callRobloxApi({
        subdomain: 'users',
        endpoint: `/v1/users/${authedUserId}/display-names/validate?displayName=${encodeURIComponent(username)}`,
        method: 'GET',
    });
    if (response.ok) return false;

    const body = await response.json().catch(() => null);
    return (
        Array.isArray(body?.errors) &&
        body.errors.some((e) => e?.code === DISPLAY_NAME_NOT_AVAILABLE_CODE)
    );
}

async function updateProtectedUserBadge(userId) {
    if (protectedUserCache.has(userId)) return;
    protectedUserCache.set(userId, false);

    let isProtected = false;
    try {
        isProtected = await checkProtectedUser(userId);
    } catch {}
    protectedUserCache.set(userId, isProtected);

    if (isProtected && userId === String(getUserIdFromUrl() || '')) {
        rerenderCurrentProfileBadges();
    }
}

function mergeRuntimeBadges(userId, badges, options = {}) {
    const runtimeBadges =
        options.robloxGroupFeaturesEnabled === false
            ? []
            : getRuntimeGroupBadges(userId);
    if (!runtimeBadges.length) return badges;

    const disabledRuntimeBadges = options.disabledRuntimeBadges || new Set();
    const mergedBadges = [...badges];
    runtimeBadges.forEach((badgeName) => {
        if (disabledRuntimeBadges.has(badgeName)) return;
        if (!mergedBadges.includes(badgeName)) mergedBadges.push(badgeName);
    });
    return mergedBadges;
}

function createDirectImageBadgeConfig(name, imageUrl, isRemoteBadge = false) {
    if (!imageUrl) return null;

    const badge = BADGE_CONFIG[name] || {
        type: 'header',
        userIds: [],
        tooltip: name.replace(/_/g, ' '),
    };

    return {
        ...badge,
        icon: imageUrl,
        iconAssetName: null,
        confettiAssetName: null,
        ...(isRemoteBadge ? { url: DONATOR_PERKS_URL } : {}),
    };
}

function rerenderCurrentProfileBadges() {
    const currentUserId = String(getUserIdFromUrl() || '');
    if (!currentUserId) return;

    document
        .querySelectorAll('[data-rovalra-observed="true"]')
        .forEach((container) => {
            if (container.dataset.rovalraUserId !== currentUserId) return;
            container.dataset.rovalraUserId = '';
            addHeaderBadges(container);
        });
}

function applyBadgeIconStyle(icon, badge) {
    icon.style.filter = '';
    Object.assign(icon.style, badge.style || {});
}

function ensureShineStyle() {
    if (document.getElementById('rovalra-badge-shine-style')) return;
    const style = document.createElement('style'); //Verified
    style.id = 'rovalra-badge-shine-style';
    style.textContent = `
        @keyframes rovalra-badge-shine-move {
            0% { left: -100%; }
            40% { left: 200%; }
            100% { left: 200%; }
        }

        @keyframes rovalra-badge-sparkle-float {
            0%, 100% {
                opacity: 0;
                transform: scale(0.35) rotate(45deg);
            }
            35% {
                opacity: 1;
                transform: scale(1) rotate(45deg);
            }
            65% {
                opacity: 0.85;
                transform: scale(0.8) rotate(45deg);
            }
        }
    `; //Verified
    document.head.appendChild(style);
}

function randomizeSparklePosition(sparkle) {
    sparkle.style.top = '';
    sparkle.style.right = '';
    sparkle.style.bottom = '';
    sparkle.style.left = '';

    const sideOffset = `${Math.round(Math.random() * 64 + 18)}%`;
    const horizontalOffset = `${Math.round(Math.random() * 76 + 12)}%`;
    const sideEdgeDistance = `${Math.round(Math.random() * 4) - 7}px`;
    const verticalEdgeDistance = `${Math.round(Math.random() * 4) - 3}px`;

    switch (Math.floor(Math.random() * 4)) {
        case 0:
            sparkle.style.top = verticalEdgeDistance;
            sparkle.style.left = horizontalOffset;
            break;
        case 1:
            sparkle.style.right = sideEdgeDistance;
            sparkle.style.top = sideOffset;
            break;
        case 2:
            sparkle.style.bottom = verticalEdgeDistance;
            sparkle.style.left = horizontalOffset;
            break;
        default:
            sparkle.style.left = sideEdgeDistance;
            sparkle.style.top = sideOffset;
            break;
    }
}

function addFloatingSparkles(iconContainer) {
    const sparkles = [
        { size: '4px', delay: '0s' },
        { size: '3px', delay: '0.55s' },
        { size: '3px', delay: '1.1s' },
        { size: '4px', delay: '1.65s' },
    ];

    sparkles.forEach((config) => {
        const sparkle = document.createElement('span');
        Object.assign(sparkle.style, {
            position: 'absolute',
            width: config.size,
            height: config.size,
            background: 'currentColor',
            border: '1px solid color-mix(in srgb, currentColor 55%, white)',
            boxShadow: '0 0 5px currentColor',
            pointerEvents: 'none',
            zIndex: '3',
            animation: `rovalra-badge-sparkle-float 2.2s ease-in-out ${config.delay} infinite`,
        });

        randomizeSparklePosition(sparkle);
        sparkle.addEventListener('animationiteration', () => {
            randomizeSparklePosition(sparkle);
        });

        iconContainer.appendChild(sparkle);
    });
}

function createHeaderBadge(parentContainer, badge) {
    const iconContainer = document.createElement('div');
    iconContainer.className = 'rovalra-header-badge';
    Object.assign(iconContainer.style, {
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        marginLeft: '0px',
        verticalAlign: 'middle',
        overflow: 'visible',
        color:
            badge.iconColor ||
            (badge.themeColorIcon ? 'var(--rovalra-main-text-color)' : ''),
    });

    if (badge.id === 'contributor') {
        iconContainer.style.paddingLeft = '5px';
    }

    if (badge.builderIcon) {
        const builderIcon = Icon({
            icon: badge.builderIcon,
            filled: badge.builderIconFilled,
            material: badge.materialIcon,
            size: badge.size || 'var(--icon-size-large)',
        });
        builderIcon.style.cursor = 'pointer';
        if (typeof badge.onClick === 'function') {
            builderIcon.setAttribute('role', 'button');
            builderIcon.tabIndex = 0;
            if (badge.tooltip) {
                builderIcon.setAttribute('aria-label', badge.tooltip);
            }
            builderIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                badge.onClick();
            });
            builderIcon.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                badge.onClick();
            });
        }
        if (badge.confetti) {
            builderIcon.addEventListener('click', (e) => {
                e.stopPropagation();
                createConfetti(builderIcon, badge.confetti);
            });
        }
        if (badge.tooltip) {
            addTooltip(iconContainer, badge.tooltip, { position: 'bottom' });
        }
        iconContainer.appendChild(builderIcon);
        parentContainer.appendChild(iconContainer);
        return;
    }

    const icon = document.createElement(badge.themeColorIcon ? 'span' : 'img');
    if (badge.iconAssetName) {
        if (badge.themeColorIcon) {
            icon.dataset.rovalraAssetMask = badge.iconAssetName;
        } else {
            icon.dataset.rovalraAsset = badge.iconAssetName;
        }
    }
    if (badge.id) {
        icon.dataset.rovalraBadgeConfig = badge.id;
    }
    if (badge.themeColorIcon) {
        Object.assign(icon.style, {
            display: 'inline-block',
            backgroundColor: 'currentColor',
            webkitMask: `url("${badge.icon}") center / contain no-repeat`,
            mask: `url("${badge.icon}") center / contain no-repeat`,
        });
    } else {
        icon.src = badge.icon;
    }
    icon.dataset.badgeId = badge.tooltip || 'badge';
    Object.assign(icon.style, {
        width: badge.size || 'var(--icon-size-large)',
        height: badge.size || 'var(--icon-size-large)',
        cursor: 'pointer',
    });
    applyBadgeIconStyle(icon, badge);

    if (badge.confetti) {
        icon.addEventListener('click', (e) => {
            e.stopPropagation();
            createConfetti(icon, badge.confetti);
        });
    }

    if (badge.url) {
        icon.addEventListener('click', () => {
            window.location.href = badge.url;
        });
    }

    if (badge.tooltip) {
        addTooltip(iconContainer, badge.tooltip, { position: 'bottom' });
    }

    if (badge.shiny) {
        ensureShineStyle();
        const shineContainer = document.createElement('div');
        if (badge.iconAssetName) {
            shineContainer.dataset.rovalraAssetMask = badge.iconAssetName;
        }
        Object.assign(shineContainer.style, {
            position: 'absolute',
            top: '0',
            left: '0',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            webkitMask: `url("${badge.icon}") center / contain no-repeat`,
            mask: `url("${badge.icon}") center / contain no-repeat`,
            zIndex: '2',
        });

        const shineBar = document.createElement('div');
        Object.assign(shineBar.style, {
            position: 'absolute',
            top: '0',
            left: '-100%',
            width: badge.grayGlimmer ? '70%' : '50%',
            height: '100%',
            background: badge.grayGlimmer
                ? 'linear-gradient(to right, transparent, rgba(70, 70, 70, 0.8), rgba(145, 145, 145, 0.75), transparent)'
                : 'linear-gradient(to right, transparent, rgba(255,255,255,0.8), transparent)',
            mixBlendMode: badge.grayGlimmer ? 'multiply' : '',
            transform: 'skewX(-25deg)',
            animation: badge.grayGlimmer
                ? 'rovalra-badge-shine-move 3.2s infinite'
                : 'rovalra-badge-shine-move 5s infinite',
        });

        shineContainer.appendChild(shineBar);
        iconContainer.appendChild(shineContainer);
    }

    if (badge.sparkles) {
        ensureShineStyle();
        addFloatingSparkles(iconContainer);
    }

    iconContainer.appendChild(icon);
    parentContainer.appendChild(iconContainer);
}

function createTextHeaderBadge(parentContainer, badgeName) {
    const badgeElement = document.createElement('span');
    badgeElement.textContent = badgeName.replace(/_/g, ' ');
    badgeElement.className = 'rovalra-text-badge';

    Object.assign(badgeElement.style, {
        backgroundColor: 'var(--surface-neutral-tertiary)',
        color: 'var(--text-default)',
        padding: '2px 8px',
        borderRadius: '12px',
        fontSize: '12px',
        fontWeight: '500',
        marginLeft: '8px',
        verticalAlign: 'middle',
        cursor: 'default',
        textTransform: 'capitalize',
        opacity: '1',
        border: 'none',
    });

    parentContainer.appendChild(badgeElement);
}

function createRain(imageUrl) {
    const container = document.createElement('div');
    container.style.cssText = `
        position: fixed;
        top: 0; left: 0; width: 100vw; height: 100vh;
        pointer-events: none; z-index: 100000; overflow: hidden;
    `; // Verified
    document.body.appendChild(container);

    const interval = setInterval(() => {
        const drop = document.createElement('img');
        drop.src = imageUrl;
        const size = Math.random() * 500 + 50;
        const startLeft = Math.random() * 100;
        const duration = Math.random() * 2 + 2;

        drop.style.cssText = `
            position: absolute; top: -100px; left: ${startLeft}vw;
            width: ${size}px; height: auto;
            transition: top ${duration}s linear, transform ${duration}s linear;
        `; //verified
        container.appendChild(drop);
        void drop.offsetWidth;
        drop.style.top = '110vh';
        drop.style.transform = `rotate(${Math.random() * 360}deg)`;

        setTimeout(() => drop.remove(), duration * 1000);
    }, 50);

    setTimeout(() => {
        clearInterval(interval);
        setTimeout(() => container.remove(), 5000);
    }, 10000);
}

async function addHeaderBadges(container) {
    const currentUserId = getUserIdFromUrl();
    if (!currentUserId) return;

    if (container.dataset.rovalraUserId === currentUserId) return;

    if (container.dataset.rovalraBusy === 'true') {
        container.dataset.rovalraPendingRender = 'true';
        return;
    }
    container.dataset.rovalraBusy = 'true';

    try {
        let data = badgeCache.get(currentUserId);
        if (!data) {
            let donatorBadges = {};
            try {
                const userSettings = await getUserSettings(currentUserId);
                donatorBadges = userSettings?.badges || {};
            } catch {}

            data = { donatorBadges };
            badgeCache.set(currentUserId, data);
        }

        const robloxGroupFeaturesEnabled =
            (await settings.robloxGroupFeaturesEnabled) !== false;
        /*  if (robloxGroupFeaturesEnabled) {
            updateProtectedUserBadge(String(currentUserId));
        }*/
        const disabledRuntimeBadges = new Set();
        if ((await settings.videoStarBadgeEnabled) === false) {
            disabledRuntimeBadges.add(VIDEO_STAR_BADGE_NAME);
        }
        const mergedRuntimeBadges = mergeRuntimeBadges(currentUserId, [], {
            robloxGroupFeaturesEnabled,
            disabledRuntimeBadges,
        });
        const teamBadgesEnabled =
            (await settings.rovalraTeamBadgesEnabled) !== false;
        const donatorBadgesEnabled =
            (await settings.donatorBadgesEnabled) !== false;
        const customBadgesEnabled =
            (await settings.customProfileBadgesEnabled) !== false;

        container
            .querySelectorAll('.rovalra-header-badge, .rovalra-text-badge')
            .forEach((b) => b.remove());

        const badgesToRender = [];
        if (teamBadgesEnabled) {
            for (const key in BADGE_CONFIG) {
                const b = BADGE_CONFIG[key];
                if (b.type === 'header' && b.userIds.includes(currentUserId)) {
                    badgesToRender.push({ isIcon: true, config: b });
                }
            }
        }

        if (donatorBadgesEnabled) {
            DONATOR_BADGE_KEYS.forEach((name) => {
                const config = createDirectImageBadgeConfig(
                    name,
                    data.donatorBadges?.[name],
                    true,
                );
                if (config) badgesToRender.push({ isIcon: true, config });
            });
        }

        if (customBadgesEnabled) {
            Object.entries(data.donatorBadges || {}).forEach(
                ([name, imageUrl]) => {
                    if (DONATOR_BADGE_KEYS.includes(name)) return;
                    const config = createDirectImageBadgeConfig(
                        name,
                        imageUrl,
                        true,
                    );
                    if (config) badgesToRender.push({ isIcon: true, config });
                },
            );
        }

        if (previewBadgeImage) {
            badgesToRender.push({
                isIcon: true,
                config: {
                    type: 'header',
                    userIds: [],
                    icon: previewBadgeImage,
                    tooltip: ts('settings.ui.profileBadge.previewTooltip'),
                },
            });
        }

        mergedRuntimeBadges.forEach((name) => {
            if (name === QA_TESTER_BADGE_NAME) {
                const qaBadge = BADGE_CONFIG[QA_TESTER_BADGE_NAME];
                const variant = qaBadgeVariantCache.get(String(currentUserId));
                badgesToRender.push({
                    isIcon: true,
                    config: {
                        ...qaBadge,
                        ...(variant === 'valiant'
                            ? {
                                  tooltip: qaBadge.valiantTooltip,
                                  iconColor: qaBadge.valiantColor,
                              }
                            : {}),
                        ...(variant === 'programs'
                            ? { tooltip: qaBadge.programsTooltip }
                            : {}),
                        onClick: () =>
                            openEarlyAccessProgramsOverlay(
                                userGroupRolesCache.get(String(currentUserId)),
                            ),
                    },
                });
                return;
            }
            if (BADGE_CONFIG[name]) {
                badgesToRender.push({
                    isIcon: true,
                    config: BADGE_CONFIG[name],
                });
            } else {
                badgesToRender.push({ isIcon: false, name });
            }
        });

        const nameEl = container.querySelector(
            '#profile-header-title-container-name',
        );

        [...badgesToRender].reverse().forEach((item) => {
            const badgeEl = document.createElement('div');
            if (item.isIcon) {
                createHeaderBadge(badgeEl, item.config);
            } else {
                createTextHeaderBadge(badgeEl, item.name);
            }

            const finalBadge = badgeEl.firstChild;
            if (nameEl) {
                nameEl.after(finalBadge);
            } else {
                container.prepend(finalBadge);
            }
        });

        container.dataset.rovalraUserId = currentUserId;
    } finally {
        container.dataset.rovalraBusy = 'false';
        if (container.dataset.rovalraPendingRender === 'true') {
            container.dataset.rovalraPendingRender = 'false';
            container.dataset.rovalraUserId = '';
            addHeaderBadges(container);
        }
    }
}

async function addProfileBadgeButtons(buttonContainer) {
    if (buttonContainer.dataset.rovalraProfileBadgesProcessed) return;
    buttonContainer.dataset.rovalraProfileBadgesProcessed = 'true';

    const currentUserId = getUserIdFromUrl();
    if (!currentUserId) return;

    const settings = await new Promise((resolve) =>
        chrome.storage.local.get({ ShowBadgesEverywhere: false }, resolve),
    );

    for (const key in BADGE_CONFIG) {
        const badge = BADGE_CONFIG[key];
        const isUserBadge = badge.userIds.includes(currentUserId);

        if (
            badge.type === 'badge' &&
            (badge.alwaysShow || settings.ShowBadgesEverywhere || isUserBadge)
        ) {
            if (isUserBadge) {
                const badgeButton = createSquareButton({
                    content: '🥚',
                    fontSize: '14px',
                    width: 'auto',
                    height: 'height-1000',
                    paddingX: 'padding-x-small',
                    disableTextTruncation: true,
                    onClick: (event) => {
                        if (badge.confetti) {
                            createConfetti(event.currentTarget, badge.confetti);
                            createRain(badge.icon);
                        }
                    },
                });

                if (badge.tooltip) addTooltip(badgeButton, badge.tooltip);
                badgeButton.style.marginRight = '5px';
                buttonContainer.prepend(badgeButton);
            }
        }
    }
}

export function init() {
    settings.robloxGroupFeaturesEnabled.then((enabled) => {
        document.dispatchEvent(
            new CustomEvent('rovalra:settingsState', {
                detail: { robloxGroupFeaturesEnabled: enabled !== false },
            }),
        );
    });

    if (!groupRolesListenerInitialized) {
        groupRolesListenerInitialized = true;
        document.addEventListener('rovalra-group-roles-response', (event) => {
            const userId = String(event.detail?.userId || '');
            if (!userId) return;

            const groups = event.detail?.data?.data;
            const runtimeBadges = [];
            if (Array.isArray(groups)) {
                if (groups.some(isVideoStarGroupMember)) {
                    runtimeBadges.push(VIDEO_STAR_BADGE_NAME);
                }
                if (groups.some(isCommunityFeedbackProgramGroupMember)) {
                    runtimeBadges.push(COMMUNITY_FEEDBACK_PROGRAM_BADGE_NAME);
                }
                if (groups.some(isCommunitySafetyCouncilGroupMember)) {
                    runtimeBadges.push(COMMUNITY_SAFETY_COUNCIL_BADGE_NAME);
                }
                if (groups.some(isCreatorEventsGroupMember)) {
                    runtimeBadges.push(CREATOR_EVENTS_BADGE_NAME);
                }
                userGroupRolesCache.set(userId, groups);
                const qaTesterMembership = groups.find(isQaTesterGroupMember);

                const inAnyProgram = groups.some(
                    (item) =>
                        !isCommunityFeedbackProgramGroupMember(item) &&
                        isEarlyAccessProgramGroup(item?.group?.id),
                );
                if (qaTesterMembership || inAnyProgram) {
                    runtimeBadges.push(QA_TESTER_BADGE_NAME);
                }
                if (
                    qaTesterMembership?.role?.id === QA_TESTER_VALIANT_ROLE_ID
                ) {
                    qaBadgeVariantCache.set(userId, 'valiant');
                } else if (qaTesterMembership) {
                    qaBadgeVariantCache.set(userId, 'qa');
                } else if (inAnyProgram) {
                    qaBadgeVariantCache.set(userId, 'programs');
                } else {
                    qaBadgeVariantCache.delete(userId);
                }
            }
            groupRuntimeBadgeCache.set(userId, runtimeBadges);

            //updateProtectedUserBadge(userId);

            if (userId !== String(getUserIdFromUrl() || '')) return;

            rerenderCurrentProfileBadges();
        });

        document.addEventListener('rovalra:settingSaved', (event) => {
            if (
                ![
                    'robloxGroupFeaturesEnabled',
                    'videoStarBadgeEnabled',
                    'rovalraTeamBadgesEnabled',
                    'donatorBadgesEnabled',
                    'customProfileBadgesEnabled',
                ].includes(event.detail?.name)
            ) {
                return;
            }
            rerenderCurrentProfileBadges();
        });
    }

    document.addEventListener('rovalra:assetsUpdated', () => {
        document
            .querySelectorAll('[data-rovalra-badge-config]')
            .forEach((icon) => {
                const badge = BADGE_CONFIG[icon.dataset.rovalraBadgeConfig];
                if (!badge) return;
                applyBadgeIconStyle(icon, badge);
            });
    });

    const badgePreviewRequested = isBadgePreviewRequested();

    chrome.storage.local.get({ RoValraBadgesEnable: true }, (settings) => {
        if (!settings.RoValraBadgesEnable && !badgePreviewRequested) return;

        // Keep the same selector to find the naming container
        const targetSelector = '#profile-header-title-container-name';

        observeElement(
            targetSelector,
            (element) => {
                const parentContainer = element.parentElement;
                if (!parentContainer) return;

                if (badgePreviewRequested && !previewOverlayOpened) {
                    previewOverlayOpened = true;
                    openBadgePreviewOverlay();
                }

                if (!parentContainer.dataset.rovalraObserved) {
                    addHeaderBadges(parentContainer);
                    parentContainer.dataset.rovalraObserved = 'true';

                    const currentId = getUserIdFromUrl();
                    parentContainer.dataset.rovalraUserId = currentId;
                } else {
                    const currentId = getUserIdFromUrl();
                    if (currentId !== parentContainer.dataset.rovalraUserId) {
                        addHeaderBadges(parentContainer);
                        parentContainer.dataset.rovalraUserId = currentId;
                    }
                }
            },
            { multiple: true },
        );

        observeElement(
            'div.button-container.flex.gap-small',
            addProfileBadgeButtons,
            { multiple: true },
        );
    });
}
