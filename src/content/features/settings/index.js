import { getAssets } from '../../core/assets.js';
import { getRegionData, loadDatacenterMap } from '../../core/regions.js';
import { init as initBulkUnblock } from './bulkUnblock.js';
import { observeElement, observeIntersection } from '../../core/observer.js';
import { generateSingleSettingHTML } from '../../core/settings/generateSettings.js';
import { SETTINGS_CONFIG } from '../../core/settings/settingConfig.js';
import {
    exportProfileNotes,
    exportSettings,
    importProfileNotes,
    importSettings,
} from '../../core/settings/portSettings.js';
import {
    initSettings,
    initializeSettingsEventListeners,
    loadSettings,
    handleSaveSettings,
    updateConditionalSettingsVisibility,
    buildSettingsKey,
    getCurrentUserTierSync,
    syncDonatorTier,
} from '../../core/settings/handlesettings.js';
import {
    addCustomButton,
    addPopoverButton,
    getSettingsPopoverMenu,
    SETTINGS_POPOVER_MENU_SELECTOR,
} from '../../core/settings/ui/settingsbutton.js';
import { checkRoValraPage } from '../../core/settings/ui/page.js';
import { callRobloxApi, callRobloxApiJson } from '../../core/api.js';
import {
    getSettingStatus,
    parseSearchQuery,
} from '../../core/settings/searchQuery.js';
import { safeHtml } from '../../core/packages/dompurify';
import DOMPurify from 'dompurify';
import { BADGE_CONFIG } from '../../core/configs/badges.js';
import { t, ts } from '../../core/locale/i18n.js';
import {
    CONTRIBUTOR_USER_IDS,
    CREATOR_USER_ID,
    TRANSLATOR_USER_IDS,
} from '../../core/configs/userIds.js';
import { createOverlay } from '../../core/ui/overlay.js';
import { createInteractiveTimestamp } from '../../core/ui/time/time.js';
import { createStyledInput } from '../../core/ui/catalog/input.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import {
    parseMarkdown,
    parseUntrustedMarkdown,
} from '../../core/utils/markdown.js';
import { getCurrentTheme, THEME_CONFIG } from '../../core/theme.js';
import {
    getBatchThumbnails,
    createThumbnailElement,
} from '../../core/thumbnail/thumbnails.js';
import { createPillToggle } from '../../core/ui/general/pillToggle.js';
import { injectStylesheet } from '../../core/ui/cssInjector.js';
import { addTooltip } from '../../core/ui/tooltip.js';
import {
    getUserSettings,
    updateUserSettingViaApi,
} from '../../core/donators/settingHandler.js';
import { getBorders, getCachedBorders } from '../../core/configs/borders.js';
import {
    getFrames,
    findFrameByLink,
    groupFramesByCategory,
} from '../../core/configs/frames.js';
import { createUserCard } from '../../core/ui/profile/userCard.js';
import { createPill } from '../../core/ui/general/pill.js';
import {
    applyBorderToContainer,
    findInBorders,
} from '../profile/avatarBorder.js';
import {
    applyFrameToHolder,
    startFramePreview,
} from '../profile/profileFrame.js';
import {
    getUserDisplayName,
    getUserProfileData,
} from '../../core/apis/users.js';
import { showSystemAlert } from '../../core/ui/roblox/alert.js';
import { createSquareButton } from '../../core/ui/profile/header/squarebutton.js';
import {
    getActiveModeration,
    getModerationStatusLabel,
} from '../../core/moderationStatus.js';
import { showConfirmationPrompt } from '../../core/ui/confirmationPrompt.js';
import { createSpinner } from '../../core/ui/spinner.js';
import { createShimmerBlock } from '../../core/ui/shimmer.js';
import { createButton } from '../../core/ui/buttons.js';
import { ChangeIcon, Icon } from '../../core/ui/buildericon.js';
import { CUSTOM_ADDED_TAGS } from '../../core/utils/purifyCfg.js';
import { OTHER_CONTRIBUTIONS } from '../../core/configs/otherContributions.js';
import { getCatalogItemDetails } from '../../core/apis/catalog.js';

const assets = getAssets();
const ui = (key, options) => ts(`settings.ui.${key}`, options);
const CREDITS_USER_IDS = [
    ...new Set(
        [CREATOR_USER_ID, ...CONTRIBUTOR_USER_IDS, ...TRANSLATOR_USER_IDS].map(
            (id) => String(id).trim(),
        ),
    ),
];
let REGIONS = {};

const DONATOR_PERKS_UNIVERSE_ID = '9452973012';
const DONATOR_PERKS_GAME_URL =
    'https://www.roblox.com/games/store-section/' + DONATOR_PERKS_UNIVERSE_ID;
const DONATOR_PERKS_FALLBACK_ONSALE_URL =
    'https://www.roblox.com/catalog?taxonomy=2a2rf9qyeTd8W5iegK2Prc&CreatorName=Valra&CreatorType=Group&salesTypeFilter=1';
const CUSTOM_PROFILE_BADGE_ITEM_URL =
    'https://www.roblox.com/catalog/82011134345292/4000';
const GITHUB_SPONSORS_URL = 'https://github.com/sponsors/NotValra';
const GITHUB_SPONSOR_BADGE_IMAGE_URL =
    'https://www.rovalra.com/badges/icons/github.webp';
const GITHUB_SPONSOR_TRANSPARENT_PIXEL =
    'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
const ROVALRA_DISCORD_URL = 'https://discord.gg/GHd5cSKJRk';
const CUSTOM_PROFILE_BADGE_CONFIRMATION_COOLDOWN_SECONDS = 5;
let requestedDonatorGameUnblock = false;
let requestedDonatorGameUnblockChecked = false;
let donatorGameUnblockConsentId = 0;
let parentAttchedToAccount = false;
let parentAttchedToAccountChecked = false;

const CHANGELOGS_ENDPOINT = '/static/json/changelogs.json';

const RESTRICTION_LEVELS = [
    'standing.levels.none',
    'standing.levels.limited',
    'standing.levels.veryLimited',
    'standing.levels.atRisk',
    'standing.levels.suspended',
];
const APPEAL_STATUSES = [
    'standing.appealStatuses.notAppealed',
    'standing.appealStatuses.pending',
    'standing.appealStatuses.denied',
    'standing.appealStatuses.accepted',
];
const ACCOUNT_STANDING_LEVELS = [
    { labelKey: 'levels.allGood', color: '#23a55a' },
    { labelKey: 'levels.limited', color: '#f0b232' },
    { labelKey: 'levels.veryLimited', color: '#f26522' },
    { labelKey: 'levels.atRisk', color: '#f23f43' },
    { labelKey: 'levels.suspended', color: '#8b0000' },
];

let standingCache = null;
let topDonatorsCache = null;
let githubSponsorsCache = null;
let ownedBordersCache = null;
const priceCache = new Map();
const artistCache = new Map();
const frameAssetDetailsCache = new Map();

document.addEventListener('rovalra:moderationStatusUpdated', (event) => {
    standingCache = event.detail?.data || null;

    const standingCard = document.querySelector(
        '.rovalra-account-standing-card',
    );
    if (standingCard && standingCache) {
        updateAccountStandingUI(
            standingCard,
            standingCache,
            ACCOUNT_STANDING_LEVELS,
        );
    }
});

function renderChangelogRelease(release) {
    release = release && typeof release === 'object' ? release : {};

    const card = document.createElement('article');
    card.className = 'rovalra-changelog-card';

    const header = document.createElement('div');
    header.className = 'rovalra-changelog-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'rovalra-changelog-title-group';

    const title = document.createElement('h3');
    title.className = 'rovalra-changelog-title';
    title.textContent =
        release.name || release.tag_name || ui('changelogs.untitledRelease');

    if (isCurrentChangelogRelease(release)) {
        const currentPill = document.createElement('span');
        currentPill.className = 'rovalra-changelog-current-pill';
        currentPill.textContent = ui('changelogs.current');
        currentPill.setAttribute('aria-label', ui('changelogs.current'));
        title.appendChild(currentPill);
    }

    const dates = document.createElement('div');
    dates.className = 'rovalra-changelog-dates';

    if (release.published_date) {
        const githubDate = document.createElement('span');
        githubDate.textContent = `${ui('changelogs.github')}: ${release.published_date}`;
        dates.appendChild(githubDate);
    }

    if (release.chrome_release_date) {
        const chromeDate = document.createElement('span');
        chromeDate.textContent = `${ui('changelogs.chrome')}: ${release.chrome_release_date}`;
        dates.appendChild(chromeDate);
    }

    titleGroup.append(title, dates);

    header.appendChild(titleGroup);

    const body = document.createElement('div');
    body.className = 'rovalra-changelog-body';
    body.innerHTML =
        parseUntrustedMarkdown(release.body, {
            fullMarkdown: true,
            githubMentions: true,
        }) || ui('changelogs.noNotes');

    card.append(header, body);
    return card;
}

function isCurrentChangelogRelease(release) {
    const currentVersion = chrome.runtime.getManifest()?.version;
    if (!currentVersion) return false;

    const normalizeVersion = (value) => {
        const match = String(value || '').match(
            /\bv?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)\b/,
        );
        return match ? match[1] : null;
    };

    const normalizedCurrentVersion = normalizeVersion(currentVersion);
    return [release.version, release.tag_name, release.name]
        .map(normalizeVersion)
        .some((version) => version && version === normalizedCurrentVersion);
}

async function getChangelogs() {
    const response = await callRobloxApi({
        subdomain: 'www',
        endpoint: CHANGELOGS_ENDPOINT,
        method: 'GET',
        isRovalraApi: true,
    });

    if (!response.ok) {
        throw new Error(`Changelog request failed with ${response.status}`);
    }

    const data = await response.json();
    return Array.isArray(data?.releases) ? data.releases : [];
}

async function renderChangelogs(container) {
    container.innerHTML = '';

    const loading = document.createElement('div');
    loading.className = 'rovalra-changelog-status';
    loading.textContent = ui('changelogs.loading');
    container.appendChild(loading);

    try {
        const releases = await getChangelogs();
        container.innerHTML = '';

        if (!releases.length) {
            const empty = document.createElement('div');
            empty.className = 'rovalra-changelog-status';
            empty.textContent = ui('changelogs.empty');
            container.appendChild(empty);
            return;
        }

        releases.forEach((release) => {
            container.appendChild(renderChangelogRelease(release));
        });
    } catch (error) {
        console.warn('RoValra: Failed to load changelogs', error);
        container.innerHTML = '';

        const errorMessage = document.createElement('div');
        errorMessage.className = 'rovalra-changelog-status';
        errorMessage.textContent = ui('changelogs.loadFailed');
        container.appendChild(errorMessage);
    }
}

async function openDonatorPerksDonationUrl() {
    let canPlayUniverse = false;
    let canPlayUniverseReason = 'Unknown';
    const btn = document.querySelector(
        '#rovalra-donator-perks-donation-button',
    );

    btn.dataset.rovalraDonatorPerksDonationButtonLoading = true;

    async function openPopup(url) {
        try {
            const popup = window.open('about:blank', '_blank');
            if (popup) popup.opener = null;

            if (popup) {
                popup.location.href = url;
            } else {
                window.location.href = url;
            }
        } catch (error) {
            console.warn('RoValra: Failed to open donation URL', error);
            window.location.href = url;
        }
    }

    async function overlayUnblockGame() {
        const loadingOverlay = createOverlay({
            title: ui('parentRequest.sendingTitle'),
            bodyContent: ui('common.pleaseWait'),
            showLogo: true,
        });
        try {
            await callRobloxApiJson({
                subdomain: 'apis',
                endpoint: '/child-requests-api/v1/send-request-to-all-parents',
                method: 'POST',
                body: {
                    requestType: 'ManageExperience',
                    requestDetails: {
                        universeId: String(DONATOR_PERKS_UNIVERSE_ID),
                        experienceManagementAction: 'Approve',
                    },
                },
            });

            const universeDetailsRequest = await callRobloxApi({
                subdomain: 'games',
                endpoint: '/v1/games?universeIds=' + DONATOR_PERKS_UNIVERSE_ID,
                method: 'GET',
            });
            const universeDetails = (await universeDetailsRequest.json())
                .data[0];

            loadingOverlay.close();

            const requestSentOverlay = createOverlay({
                title: ui('parentRequest.sentTitle'),
                bodyContent:
                    ui('parentRequest.sentBody') +
                    (universeDetailsRequest.ok
                        ? `<br />${ui('parentRequest.experienceName')}: <b>` +
                          DOMPurify.sanitize(universeDetails.name) +
                          '</b>'
                        : ''),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            requestSentOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });

            requestedDonatorGameUnblockChecked = false;
        } catch (error) {
            console.warn('[RoValra Unblock Request] Error:', error);
            loadingOverlay.close();
            const requestFailedOverlay = createOverlay({
                title: ui('parentRequest.sendFailedTitle'),
                bodyContent: ui('parentRequest.sendFailedBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            requestFailedOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });
        }
        btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
    }

    async function overlayCancelRequest(
        consentId = donatorGameUnblockConsentId,
    ) {
        btn.dataset.rovalraDonatorPerksDonationButtonLoading = true;
        const loadingOverlay = createOverlay({
            title: ui('parentRequest.cancelingTitle'),
            bodyContent: ui('common.pleaseWait'),
            showLogo: true,
        });
        try {
            await callRobloxApiJson({
                subdomain: 'apis',
                endpoint: '/child-requests-api/v1/cancel-consent-request',
                method: 'POST',
                body: {
                    consentId,
                },
            });

            loadingOverlay.close();

            const cancelRequestSentOverlay = createOverlay({
                title: ui('parentRequest.canceledTitle'),
                bodyContent: ui('parentRequest.canceledBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            cancelRequestSentOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });

            requestedDonatorGameUnblockChecked = false;
        } catch {
            loadingOverlay.close();
            const cancelRequestFailedOverlay = createOverlay({
                title: ui('parentRequest.cancelFailedTitle'),
                bodyContent: ui('parentRequest.cancelFailedBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            cancelRequestFailedOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });
        }
        btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
    }

    try {
        const canPlayUniverseRequest = (
            await callRobloxApiJson({
                subdomain: 'games',
                endpoint:
                    '/v1/games/multiget-playability-status?universeIds=' +
                    DONATOR_PERKS_UNIVERSE_ID,
                method: 'GET',
            })
        )[0];
        canPlayUniverse = canPlayUniverseRequest.isPlayable;
        canPlayUniverseReason = canPlayUniverseRequest.playabilityStatus;
    } catch (error) {
        console.warn(
            'RoValra: Failed to get playability status of donation universe',
            error,
        );
    }

    try {
        if (
            !parentAttchedToAccountChecked &&
            !parentAttchedToAccount &&
            !canPlayUniverse &&
            canPlayUniverseReason ==
                'ContextualPlayabilityRequireParentApproval'
        ) {
            const approveExperienceRecourse = await callRobloxApiJson({
                subdomain: 'apis',
                endpoint:
                    '/access-management/v1/upsell-feature-access?featureName=CanApproveExperience&extraParameters=W10=',
                method: 'GET',
            });
            parentAttchedToAccountChecked = true;
            parentAttchedToAccount =
                approveExperienceRecourse.recourse.includes('ParentConsent');
        }
    } catch (error) {
        console.warn(
            'RoValra: Failed to see if there were any parents linked to account for game unblock overlay',
            error,
        );
    }

    try {
        if (parentAttchedToAccount && !requestedDonatorGameUnblockChecked) {
            const consentsPending = await callRobloxApiJson({
                subdomain: 'apis',
                endpoint:
                    '/parental-controls-api/v1/parental-controls/consents?consentStatus=Pending&childUserId=' +
                    (await getAuthenticatedUserId()),
                method: 'GET',
            });

            requestedDonatorGameUnblock = consentsPending.consents.some(
                (consent) =>
                    consent.consentType === 'ManageExperience' &&
                    consent.consentData.experienceManagementAction ===
                        'Approve' &&
                    consent.consentData.universeId ===
                        String(DONATOR_PERKS_UNIVERSE_ID),
            );

            requestedDonatorGameUnblockChecked = true;

            if (requestedDonatorGameUnblock) {
                donatorGameUnblockConsentId = consentsPending.consents.find(
                    (consent) =>
                        consent.consentType === 'ManageExperience' &&
                        consent.consentData.experienceManagementAction ===
                            'Approve' &&
                        consent.consentData.universeId ===
                            String(DONATOR_PERKS_UNIVERSE_ID),
                ).id;
            } else donatorGameUnblockConsentId = 0;
        }
    } catch (error) {
        console.warn('RoValra: Failed to get parent requests of a user', error);
    }

    if (
        canPlayUniverse == false &&
        canPlayUniverseReason == 'ContextualPlayabilityRequireParentApproval' &&
        parentAttchedToAccount
    ) {
        showConfirmationPrompt({
            title: ui('donation.parentApprovalTitle'),
            message: ui('donation.parentApprovalMessage'),
            confirmText: ui('parentRequest.sendUnblock'),
            confirmType: 'primary',
            cancelText: ui('donation.useMarketplace'),
            cancelType: 'secondary',
            onConfirm: !requestedDonatorGameUnblock
                ? overlayUnblockGame
                : () => {
                      btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
                      const alreadyRequestedOverlay = createOverlay({
                          title: ui('parentRequest.alreadyRequestedTitle'),
                          bodyContent: ui('parentRequest.alreadyRequestedBody'),
                          actions: [
                              createButton(ui('common.cancel'), 'alert', {
                                  onClick: () => {
                                      alreadyRequestedOverlay.close();
                                      overlayCancelRequest();
                                  },
                              }),
                              createButton(ui('common.okay'), 'primary', {
                                  onClick: () => {
                                      alreadyRequestedOverlay.close();
                                  },
                              }),
                          ],
                          showLogo: true,
                      });
                  },
            onCancel: () => {
                btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
                openPopup(DONATOR_PERKS_FALLBACK_ONSALE_URL);
            },
            onCloseBtn: () => {
                btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
            },
            closeBtnCallsCancel: false,
        });
    } else {
        btn.dataset.rovalraDonatorPerksDonationButtonLoading = false;
        openPopup(
            canPlayUniverse
                ? DONATOR_PERKS_GAME_URL
                : DONATOR_PERKS_FALLBACK_ONSALE_URL,
        );
    }
}

function renderDonatorPerksDonationButton(container = document) {
    const holder = container.querySelector(
        '#rovalra-donator-perks-donation-button-holder',
    );
    if (!holder || holder.dataset.rovalraDonationButtonRendered === 'true')
        return;

    const spinner = createSpinner({
        className: 'rovalra-donator-perks-donation-btn-spinner',
    });
    const text = document.createElement('span');
    text.classList.add('rovalra-donator-perks-donation-btn-content');
    text.textContent = ui('donation.donateRobux');

    holder.dataset.rovalraDonationButtonRendered = 'true';
    holder.replaceChildren(
        createSquareButton({
            content: [text, spinner],
            id: 'rovalra-donator-perks-donation-button',
            onClick: openDonatorPerksDonationUrl,
            width: 'auto',
            height: 'height-1000',
            paddingX: 'padding-x-medium',
            radius: 'radius-medium',
            disableTextTruncation: true,
        }),
    );
}

function openCustomProfileBadgePurchaseOverlay() {
    const body = document.createElement('div');
    body.innerHTML = `
        <p>${ui('profileBadge.purchaseIntro')}</p>
        <p>${ui('profileBadge.createTicket')}</p>
        <p>${ui('profileBadge.provideDetails')}</p>
        <p>${ui('profileBadge.countsTowardTier')}</p>
        <p>${ui('profileBadge.visibility')}</p>
        <div style="margin: 18px 0; padding: 12px 14px; border: 1px solid var(--rovalra-border-color, rgba(128,128,128,0.35)); border-left: 4px solid var(--rovalra-theme-discordLink, #5865f2); border-radius: 6px; background: var(--rovalra-container-background-color, rgba(0,0,0,0.12));">
            <strong style="display: block; margin-bottom: 8px; color: var(--rovalra-main-text-color);">${ui('profileBadge.imageRequirements')}</strong>
            <ul style="margin: 0; padding-left: 20px;">
                <li>${ui('profileBadge.webpRequirement')}</li>
                <li>${ui('profileBadge.noRobloxBadges')}</li>
                <li>${ui('profileBadge.noOfficialRoValraBadges')}</li>
                <li>${ui('profileBadge.followTerms')}</li>
            </ul>
        </div>
        <p><a href="${ROVALRA_DISCORD_URL}" target="_blank" rel="noopener noreferrer" style="color: var(--rovalra-theme-discordLink, #5865f2); font-weight: 700; text-decoration: underline; text-underline-offset: 2px;">${ui('profileBadge.joinDiscord')}</a></p>
    `;

    let overlay;
    let remainingSeconds = CUSTOM_PROFILE_BADGE_CONFIRMATION_COOLDOWN_SECONDS;
    const agreeButton = createButton(
        ui('profileBadge.agreeCountdown', { count: remainingSeconds }),
        'primary',
        {
            disabled: true,
            onClick: () => {
                overlay.close();
                window.open(
                    CUSTOM_PROFILE_BADGE_ITEM_URL,
                    '_blank',
                    'noopener',
                );
            },
        },
    );
    const cancelButton = createButton(ui('common.cancel'), 'secondary', {
        onClick: () => overlay.close(),
    });
    let cooldownTimer;

    overlay = createOverlay({
        title: ui('profileBadge.title'),
        bodyContent: body,
        actions: [cancelButton, agreeButton],
        maxWidth: '440px',
        showLogo: true,
        onClose: () => {
            if (cooldownTimer) window.clearInterval(cooldownTimer);
        },
    });

    cooldownTimer = window.setInterval(() => {
        remainingSeconds -= 1;
        if (remainingSeconds <= 0) {
            window.clearInterval(cooldownTimer);
            agreeButton.disabled = false;
            agreeButton.setAttribute('aria-disabled', 'false');
            agreeButton.textContent = ui('profileBadge.agree');
            return;
        }

        agreeButton.textContent = ui('profileBadge.agreeCountdown', {
            count: remainingSeconds,
        });
    }, 1000);
}

async function openCustomProfileBadgePreview() {
    const userId = await getAuthenticatedUserId();
    if (!userId) return;
    window.open(
        `${getUserProfileHref(userId)}?rovalraBadgePreview=1`,
        '_blank',
        'noopener',
    );
}

function renderCustomProfileBadgePurchaseButton(container = document) {
    const holder = container.querySelector(
        '#rovalra-custom-profile-badge-button-holder',
    );
    if (!holder || holder.dataset.rovalraCustomProfileBadgeRendered === 'true')
        return;

    const iconHolder = container.querySelector(
        '#rovalra-custom-profile-badge-icon-holder',
    );
    if (iconHolder) {
        const badgeIcon = Icon({
            icon: 'crown',
            filled: true,
            size: 'xx-large',
        });
        badgeIcon.setAttribute('aria-hidden', 'true');
        badgeIcon.style.cssText =
            'width: 52px; height: 52px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;';
        iconHolder.replaceChildren(badgeIcon);
    }

    holder.dataset.rovalraCustomProfileBadgeRendered = 'true';
    holder.classList.add('rovalra-custom-profile-badge-buttons');
    holder.replaceChildren(
        createSquareButton({
            content: ui('profileBadge.preview'),
            id: 'rovalra-custom-profile-badge-preview-button',
            onClick: openCustomProfileBadgePreview,
            width: 'auto',
            height: 'height-1000',
            paddingX: 'padding-x-medium',
            radius: 'radius-medium',
            disableTextTruncation: true,
        }),
        createSquareButton({
            content: ui('profileBadge.getRobux'),
            id: 'rovalra-custom-profile-badge-button',
            onClick: openCustomProfileBadgePurchaseOverlay,
            width: 'auto',
            height: 'height-1000',
            paddingX: 'padding-x-medium',
            radius: 'radius-medium',
            disableTextTruncation: true,
        }),
    );
}

function getUserProfileHref(userId) {
    return userId ? `https://www.roblox.com/users/${userId}/profile` : '';
}

function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

function getLevenshteinDistance(a, b) {
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    const matrix = Array.from({ length: b.length + 1 }, (_, j) =>
        Array.from({ length: a.length + 1 }, (_, i) =>
            j === 0 ? i : i === 0 ? j : 0,
        ),
    );

    for (let j = 1; j <= b.length; j++) {
        for (let i = 1; i <= a.length; i++) {
            const indicator = a[i - 1] === b[j - 1] ? 0 : 1;
            matrix[j][i] = Math.min(
                matrix[j][i - 1] + 1,
                matrix[j - 1][i] + 1,
                matrix[j - 1][i - 1] + indicator,
            );
        }
    }
    return matrix[b.length][a.length];
}

async function getOwnedBorders() {
    if (ownedBordersCache) return ownedBordersCache;
    try {
        const [bordersResponse, bertsResponse] = await Promise.all([
            callRobloxApi({
                subdomain: 'apis',
                endpoint: '/v1/auth/borders',
                method: 'GET',
                isRovalraApi: true,
            }),
            callRobloxApi({
                subdomain: 'apis',
                endpoint: '/v1/auth/berts',
                method: 'GET',
                isRovalraApi: true,
            }),
        ]);

        const borderData = bordersResponse.ok
            ? await bordersResponse.json()
            : {};
        const bertsData = bertsResponse.ok ? await bertsResponse.json() : {};

        if (bordersResponse.ok || bertsResponse.ok) {
            const configuredFrames = await getFrames();
            const ownedFrames = new Set();

            for (const bert of bertsData.owned_berts || []) {
                const value =
                    bert && typeof bert === 'object' ? bert.value : bert;
                const link =
                    bert && typeof bert === 'object' ? bert.link : bert;
                const frame = configuredFrames.find(
                    (candidate) =>
                        candidate.value === String(value ?? '').trim() ||
                        candidate.link === String(link ?? '').trim(),
                );

                if (value !== null && value !== undefined) {
                    ownedFrames.add(String(value).trim());
                }
                if (link !== null && link !== undefined) {
                    ownedFrames.add(String(link).trim());
                }
                if (frame) {
                    ownedFrames.add(frame.value);
                    ownedFrames.add(frame.link);
                }
            }

            ownedBordersCache = {
                borders: new Set(borderData.owned_borders || []),
                frames: ownedFrames,
                gamepasses: new Set(
                    (borderData.owned_gamepasses || []).map((id) => String(id)),
                ),
            };
            return ownedBordersCache;
        }
    } catch (e) {
        console.warn('RoValra: Failed to fetch owned borders', e);
    }
    return { borders: new Set(), frames: new Set(), gamepasses: new Set() };
}

async function getGamePassPrice(id) {
    if (priceCache.has(id)) return priceCache.get(id);
    try {
        const response = await callRobloxApi({
            subdomain: 'apis',
            endpoint: `/game-passes/v1/game-passes/${id}/product-info`,
            method: 'GET',
        });
        if (response.ok) {
            const data = await response.json();
            const price = data.PriceInRobux ?? data.priceInRobux;
            priceCache.set(id, price);
            return price;
        }
    } catch (e) {
        console.warn('RoValra: Failed to fetch gamepass price', e);
    }
    return null;
}

function hasBorderGamepassId(gamepassId) {
    const normalizedId =
        gamepassId === null || gamepassId === undefined
            ? ''
            : String(gamepassId).trim().toLowerCase();

    return (
        normalizedId !== '' &&
        normalizedId !== 'null' &&
        normalizedId !== 'undefined'
    );
}

function isBorderOwned({ value, gamepassId, ownedData, tier }) {
    if (tier >= 3) return true;
    if (!hasBorderGamepassId(gamepassId)) return true;
    if (ownedData.borders.has(value)) return true;
    return ownedData.gamepasses.has(String(gamepassId));
}

// No tier check on purpose: Donator Tier 3 unlocks avatar borders, not frames.
function isFrameOwned({ frame, ownedData }) {
    if (frame.isFree) return true;
    return (
        ownedData.frames?.has(frame.value) ||
        ownedData.frames?.has(frame.link) ||
        false
    );
}

async function getFrameAssetDetails(frame) {
    if (!frame?.assetId) return null;

    const assetId = String(frame.assetId);
    if (!frameAssetDetailsCache.has(assetId)) {
        frameAssetDetailsCache.set(
            assetId,
            getCatalogItemDetails(assetId, 'Asset').catch(() => null),
        );
    }

    return frameAssetDetailsCache.get(assetId);
}

function getFrameAssetUrl(frame) {
    if (!frame?.assetId) return null;
    return `https://www.roblox.com/catalog/${encodeURIComponent(frame.assetId)}/${encodeURIComponent(frame.label || 'item')}`;
}

function getFrameAssetPrice(frame, details) {
    const price = details?.price ?? details?.lowestPrice ?? frame?.price;
    return typeof price === 'number' ? price : Number(price) || null;
}

function createArtistCreditSection(artistId) {
    const artistWrapper = document.createElement('div');
    artistWrapper.style.cssText =
        'margin: 6px 0 10px 0; display: flex; flex-direction: column; align-items: center; gap: 4px;';
    const artistLabel = document.createElement('div');
    artistLabel.style.cssText =
        'font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--rovalra-secondary-text-color); opacity: 0.8;';
    artistLabel.textContent = ui('store.artist');

    const contributorsWrapper = document.createElement('div');
    contributorsWrapper.className = 'setting-contributors';
    contributorsWrapper.style.cssText =
        'display: flex; flex-wrap: wrap; gap: 6px; margin-top: -2px; justify-content: center;';

    const artistPill = document.createElement('div');
    artistPill.className = 'rovalra-donator-card';
    artistPill.style.cssText =
        'display: flex; align-items: center; background: none; padding: 4px 10px 4px 4px; border-radius: 20px; border: none; transition: background-color 0.2s;';

    const link = document.createElement('a');
    link.className = 'avatar-card-link';
    link.href = `https://www.roblox.com/users/${artistId}/profile`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.cssText =
        'display: flex; align-items: center; gap: 6px; text-decoration: none; cursor: pointer; color: inherit; width: 100%;';

    const thumbContainer = document.createElement('div');
    thumbContainer.className = 'avatar-card-image';
    thumbContainer.style.cssText =
        'width: 20px; height: 20px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #393b3d; flex-shrink: 0;';

    const nameSpan = document.createElement('span');
    nameSpan.style.cssText =
        'font-size: 11px; font-weight: 600; color: var(--rovalra-main-text-color); white-space: nowrap;';

    const applyData = (data) => {
        if (!data) return;
        addTooltip(
            link,
            ui('store.artistTooltip', { name: data.name || artistId }),
            {
                position: 'top',
            },
        );
        const thumbEl = createThumbnailElement(
            data.thumb,
            ui('store.artist'),
            '',
            {
                width: '100%',
                height: '100%',
            },
        );
        const target =
            thumbContainer.querySelector('.rovalra-avatar-border-clip') ||
            thumbContainer;

        target.innerHTML = '';
        target.appendChild(thumbEl);
        nameSpan.textContent = data.name || ui('common.unknown');
    };

    const cached = artistCache.get(String(artistId));
    nameSpan.textContent = cached ? cached.name || ui('common.unknown') : '...';

    link.append(thumbContainer, nameSpan);
    artistPill.appendChild(link);

    if (cached) {
        applyData(cached);
    } else {
        (async () => {
            try {
                const [name, thumbnails] = await Promise.all([
                    getUserDisplayName
                        ? await getUserDisplayName(artistId)
                        : artistId,
                    getBatchThumbnails([artistId], 'AvatarHeadshot', '48x48'),
                ]);
                const data = { name, thumb: thumbnails[0] };
                artistCache.set(String(artistId), data);
                applyData(data);
            } catch (e) {}
        })();
    }

    contributorsWrapper.appendChild(artistPill);
    artistWrapper.append(artistLabel, contributorsWrapper);
    return artistWrapper;
}

async function openAvatarBorderUrl(gamepassId) {
    let canPlayUniverse = false;
    let canPlayUniverseReason = 'Unknown';

    async function openPopup(url) {
        try {
            const popup = window.open('about:blank', '_blank');
            if (popup) popup.opener = null;

            if (popup) {
                popup.location.href = url;
            } else {
                window.location.href = url;
            }
        } catch (error) {
            console.warn('RoValra: Failed to open gamepass URL', error);
            window.location.href = url;
        }
    }

    async function overlayUnblockGame() {
        const loadingOverlay = createOverlay({
            title: ui('parentRequest.sendingTitle'),
            bodyContent: ui('common.pleaseWait'),
            showLogo: true,
        });
        try {
            await callRobloxApiJson({
                subdomain: 'apis',
                endpoint: '/child-requests-api/v1/send-request-to-all-parents',
                method: 'POST',
                body: {
                    requestType: 'ManageExperience',
                    requestDetails: {
                        universeId: String(DONATOR_PERKS_UNIVERSE_ID),
                        experienceManagementAction: 'Approve',
                    },
                },
            });

            const universeDetailsRequest = await callRobloxApi({
                subdomain: 'games',
                endpoint: '/v1/games?universeIds=' + DONATOR_PERKS_UNIVERSE_ID,
                method: 'GET',
            });
            const universeDetails = (await universeDetailsRequest.json())
                .data[0];

            loadingOverlay.close();

            const requestSentOverlay = createOverlay({
                title: ui('parentRequest.sentTitle'),
                bodyContent:
                    ui('parentRequest.sentBody') +
                    (universeDetailsRequest.ok
                        ? `<br />${ui('parentRequest.experienceName')}: <b>` +
                          DOMPurify.sanitize(universeDetails.name) +
                          '</b>'
                        : ''),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            requestSentOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });

            requestedDonatorGameUnblockChecked = false;
        } catch (error) {
            console.warn('[RoValra Unblock Request] Error:', error);
            loadingOverlay.close();
            const requestFailedOverlay = createOverlay({
                title: ui('parentRequest.sendFailedTitle'),
                bodyContent: ui('parentRequest.sendFailedBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            requestFailedOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });
        }
    }

    async function overlayCancelRequest(
        consentId = donatorGameUnblockConsentId,
    ) {
        const loadingOverlay = createOverlay({
            title: ui('parentRequest.cancelingTitle'),
            bodyContent: ui('common.pleaseWait'),
            showLogo: true,
        });
        try {
            await callRobloxApiJson({
                subdomain: 'apis',
                endpoint: '/child-requests-api/v1/cancel-consent-request',
                method: 'POST',
                body: {
                    consentId,
                },
            });

            loadingOverlay.close();

            const cancelRequestSentOverlay = createOverlay({
                title: ui('parentRequest.canceledTitle'),
                bodyContent: ui('parentRequest.canceledBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            cancelRequestSentOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });

            requestedDonatorGameUnblockChecked = false;
        } catch {
            loadingOverlay.close();
            const cancelRequestFailedOverlay = createOverlay({
                title: ui('parentRequest.cancelFailedTitle'),
                bodyContent: ui('parentRequest.cancelFailedBody'),
                actions: [
                    createButton(ui('common.ok'), 'secondary', {
                        onClick: () => {
                            cancelRequestFailedOverlay.close();
                        },
                    }),
                ],
                showLogo: true,
            });
        }
    }

    try {
        const canPlayUniverseRequest = (
            await callRobloxApiJson({
                subdomain: 'games',
                endpoint:
                    '/v1/games/multiget-playability-status?universeIds=' +
                    DONATOR_PERKS_UNIVERSE_ID,
                method: 'GET',
            })
        )[0];
        canPlayUniverse = canPlayUniverseRequest.isPlayable;
        canPlayUniverseReason = canPlayUniverseRequest.playabilityStatus;
    } catch (error) {
        console.warn(
            'RoValra: Failed to get playability status of donation universe',
            error,
        );
    }

    try {
        if (
            !parentAttchedToAccountChecked &&
            !parentAttchedToAccount &&
            !canPlayUniverse &&
            canPlayUniverseReason ==
                'ContextualPlayabilityRequireParentApproval'
        ) {
            const approveExperienceRecourse = await callRobloxApiJson({
                subdomain: 'apis',
                endpoint:
                    '/access-management/v1/upsell-feature-access?featureName=CanApproveExperience&extraParameters=W10=',
                method: 'GET',
            });
            parentAttchedToAccountChecked = true;
            parentAttchedToAccount =
                approveExperienceRecourse.recourse.includes('ParentConsent');
        }
    } catch (error) {
        console.warn(
            'RoValra: Failed to see if there were any parents linked to account for game unblock overlay',
            error,
        );
    }

    try {
        if (parentAttchedToAccount && !requestedDonatorGameUnblockChecked) {
            const consentsPending = await callRobloxApiJson({
                subdomain: 'apis',
                endpoint:
                    '/parental-controls-api/v1/parental-controls/consents?consentStatus=Pending&childUserId=' +
                    (await getAuthenticatedUserId()),
                method: 'GET',
            });

            requestedDonatorGameUnblock = consentsPending.consents.some(
                (consent) =>
                    consent.consentType === 'ManageExperience' &&
                    consent.consentData.experienceManagementAction ===
                        'Approve' &&
                    consent.consentData.universeId ===
                        String(DONATOR_PERKS_UNIVERSE_ID),
            );

            requestedDonatorGameUnblockChecked = true;

            if (requestedDonatorGameUnblock) {
                donatorGameUnblockConsentId = consentsPending.consents.find(
                    (consent) =>
                        consent.consentType === 'ManageExperience' &&
                        consent.consentData.experienceManagementAction ===
                            'Approve' &&
                        consent.consentData.universeId ===
                            String(DONATOR_PERKS_UNIVERSE_ID),
                ).id;
            } else donatorGameUnblockConsentId = 0;
        }
    } catch (error) {
        console.warn('RoValra: Failed to get parent requests of a user', error);
    }

    if (
        canPlayUniverse == false &&
        canPlayUniverseReason == 'ContextualPlayabilityRequireParentApproval' &&
        parentAttchedToAccount
    ) {
        showConfirmationPrompt({
            title: ui('border.parentApprovalTitle'),
            message: ui('border.parentApprovalMessage'),
            confirmText: ui('parentRequest.sendUnblock'),
            confirmType: 'primary',
            cancelText: ui('common.cancel'),
            cancelType: 'secondary',
            onConfirm: !requestedDonatorGameUnblock
                ? overlayUnblockGame
                : () => {
                      const alreadyRequestedOverlay = createOverlay({
                          title: ui('parentRequest.alreadyRequestedTitle'),
                          bodyContent: ui('parentRequest.alreadyRequestedBody'),
                          actions: [
                              createButton(ui('common.cancel'), 'alert', {
                                  onClick: () => {
                                      alreadyRequestedOverlay.close();
                                      overlayCancelRequest();
                                  },
                              }),
                              createButton(ui('common.okay'), 'primary', {
                                  onClick: () => {
                                      alreadyRequestedOverlay.close();
                                  },
                              }),
                          ],
                          showLogo: true,
                      });
                  },
            onCancel: () => {},
            closeBtnCallsCancel: true,
        });
    } else if (
        canPlayUniverse == false &&
        canPlayUniverseReason == 'ContextualPlayabilityRequireParentApproval'
    ) {
        const needsParentOverlay = createOverlay({
            title: ui('border.noParentTitle'),
            bodyContent: ui('border.noParentBody'),
            actions: [
                createButton(ui('common.okay'), 'secondary', {
                    onClick: () => {
                        needsParentOverlay.close();
                    },
                }),
            ],
            showLogo: true,
        });
    } else {
        openPopup(`https://www.roblox.com/game-pass/${gamepassId}`);
    }
}

async function openBorderOverlay(
    variant,
    otherVariant,
    authedUserData,
    container,
    previewHolder,
    artistId,
    gamepassId,
) {
    const effectiveGamepassId =
        gamepassId || variant.gamepassId || otherVariant?.gamepassId;
    const effectiveArtistId =
        artistId || variant.artistId || otherVariant?.artistId;

    const tier = getCurrentUserTierSync();
    const ownedData = await getOwnedBorders();
    const isOwned = isBorderOwned({
        value: variant.value,
        gamepassId: effectiveGamepassId,
        ownedData,
        tier,
    });
    const body = document.createElement('div');
    body.style.cssText =
        'display: flex; flex-direction: column; align-items: center; gap: 20px; padding: 10px;';

    const previewContainer = document.createElement('div');
    previewContainer.style.cssText =
        'position: relative; width: 100%; height: 180px; display: grid; place-items: center; margin: 40px 0;';

    const createPreviewCard = (v, isOther = false) => {
        const card = createUserCard({
            displayName: authedUserData.displayName,
            username: '',
            thumbData: authedUserData.thumbData,
            href: authedUserData.profileHref,
            presenceInfo: 1,
            isOpaque: !isOther,
            hidePresence: true,
        });
        card.dataset.rovalraBorderApplied = 'true';
        card.querySelector(
            '.user-card-labels, .user-card-labels-no-username',
        )?.remove();

        const avatarEl = card.querySelector('.avatar.avatar-card-fullbody');
        if (avatarEl) applyBorderToContainer(avatarEl, v.link, true);

        card.style.overflow = 'visible';
        card.style.width = '90px';
        card.style.height = '90px';
        card.style.gridArea = '1 / 1';
        card.style.display = 'block';

        if (isOther) {
            card.style.transform = 'scale(1.1) translateX(65px)';
            card.style.zIndex = '1';
            card.style.pointerEvents = 'none';
            card.style.opacity = '0.35';
        } else {
            card.style.transform = 'scale(1.4)';
            card.style.zIndex = '2';
        }
        return card;
    };

    if (otherVariant) {
        previewContainer.appendChild(createPreviewCard(otherVariant, true));
    }
    previewContainer.appendChild(createPreviewCard(variant, false));

    const infoWrapper = document.createElement('div');
    infoWrapper.style.cssText =
        'display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%;';

    const nameLabel = document.createElement('div');
    nameLabel.style.cssText =
        'font-size: 18px; font-weight: 800; color: var(--rovalra-main-text-color); text-align: center;';
    nameLabel.textContent = variant.label;

    infoWrapper.appendChild(nameLabel);

    if (otherVariant && tier < 3) {
        const bundleNotice = document.createElement('div');
        bundleNotice.style.cssText =
            'font-size: 12px; color: var(--rovalra-secondary-text-color); text-align: center; margin-top: 2px; font-weight: 600;';
        bundleNotice.textContent = ui('border.bundleNotice');
        infoWrapper.appendChild(bundleNotice);
    }

    if (hasBorderGamepassId(effectiveGamepassId)) {
        const priceLabel = document.createElement('div');
        priceLabel.style.cssText =
            'font-size: 14px; font-weight: 600; color: var(--rovalra-secondary-text-color); display: flex; align-items: center; gap: 4px;';

        getGamePassPrice(effectiveGamepassId).then((price) => {
            if (price !== null) {
                const priceValue = price.toLocaleString();
                if (isOwned) {
                    priceLabel.innerHTML = `
                        <span style="text-decoration: line-through; opacity: 0.6; display: flex; align-items: center; gap: 2px;">
                            <span class="icon-robux-16x16"></span>${priceValue}
                        </span>
                        <span class="rovalra-free-label" style="color: var(--rovalra-main-text-color); margin-left: 4px; cursor: help; font-size: 16px;">${tier >= 3 ? ui('store.free') : ui('store.owned')}</span>
                    `; //Verified
                    const freeLabel = priceLabel.querySelector(
                        '.rovalra-free-label',
                    );
                    addTooltip(
                        freeLabel,
                        tier >= 3
                            ? ui('border.freeTier3Tooltip')
                            : ui('border.ownedTooltip'),
                        {
                            position: 'top',
                        },
                    );
                } else {
                    priceLabel.innerHTML = `<span class="icon-robux-16x16"></span>${priceValue}`; //Verified
                }
            }
        });
        infoWrapper.appendChild(priceLabel);
    } else {
        const freeLabel = document.createElement('div');
        freeLabel.className = 'rovalra-free-label';
        freeLabel.textContent = ui('store.free');
        addTooltip(freeLabel, ui('border.freeTooltip'), {
            position: 'top',
        });
        infoWrapper.appendChild(freeLabel);
    }

    if (effectiveArtistId) {
        infoWrapper.appendChild(createArtistCreditSection(effectiveArtistId));
    }

    const supportNotice = document.createElement('div');
    supportNotice.style.cssText =
        'font-size: 11px; color: var(--rovalra-secondary-text-color); text-align: center; margin-top: 10px; font-style: italic; opacity: 0.8;';
    supportNotice.textContent = ui('border.supportNotice');
    infoWrapper.appendChild(supportNotice);

    if (!isOwned && hasBorderGamepassId(effectiveGamepassId)) {
        const purchaseWarning = document.createElement('div');
        purchaseWarning.style.cssText =
            'font-size: 11px; color: var(--rovalra-secondary-text-color); text-align: center; margin-top: 4px; opacity: 0.7;';
        purchaseWarning.textContent = ui('border.purchaseDelay');
        infoWrapper.appendChild(purchaseWarning);
    }

    body.append(previewContainer, infoWrapper);

    const actionBtn = document.createElement('button');
    actionBtn.className = 'btn-cta-md btn-min-width';
    actionBtn.style.width = '100%';

    if (isOwned) {
        actionBtn.textContent = ui('store.equip', { name: variant.label });
        addTooltip(
            actionBtn,
            tier >= 3
                ? ui('border.freeTier3Tooltip')
                : ui('border.ownedTooltip'),
            { position: 'top' },
        );
        actionBtn.onclick = async () => {
            updateUserSettingViaApi('border', variant.link).catch(() => {});
            updatePreviewAndUI(
                variant.value,
                variant.link,
                container,
                previewHolder,
            );
            close();
        };
    } else if (hasBorderGamepassId(effectiveGamepassId)) {
        actionBtn.textContent = ui('common.loading');
        (async () => {
            const price = await getGamePassPrice(effectiveGamepassId);
            if (price !== null) {
                actionBtn.innerHTML = `<span class="icon-robux-16x16" style="margin-right: 6px; vertical-align: middle; position: relative; top: -1px; filter: brightness(0) invert(1);"></span>${ui('store.buyFor', { price: price.toLocaleString() })}`;
            } else {
                actionBtn.textContent = ui('store.viewGamepass');
            }
        })();
        actionBtn.onclick = () => {
            openAvatarBorderUrl(effectiveGamepassId);
            close();
        };
    } else {
        actionBtn.textContent = ui('common.unavailable');
        actionBtn.disabled = true;
    }

    const { close } = createOverlay({
        title: otherVariant ? `${variant.label} & ${otherVariant.label}` : '',
        bodyContent: body,
        actions: [actionBtn],
        maxWidth: '400px',
    });
}

export async function applyTheme() {
    if (document.body.classList.contains('rovalra-settings-loading')) {
        document.body.classList.remove('rovalra-settings-loading');
    }
}

const debouncedApplyTheme = debounce(applyTheme, 50);
const debouncedAddPopoverButton = debounce(addPopoverButton, 100);
const debouncedAddCustomButton = debounce(
    () => addCustomButton(debouncedAddPopoverButton),
    100,
);

function getBadgeStyle(key) {
    const badge = BADGE_CONFIG[key];
    if (!badge || !badge.style) return '';
    return Object.entries(badge.style)
        .map(([k, v]) => `${k.replace(/([A-Z])/g, '-$1').toLowerCase()}:${v}`)
        .join(';');
}

function getBadgeAssetAttribute(key) {
    const badge = BADGE_CONFIG[key];
    return badge?.iconAssetName
        ? `data-rovalra-asset="${badge.iconAssetName}"`
        : '';
}

function getDonatorTierRewardHtml(tier) {
    const key = `donator_${tier}`;
    const badge = BADGE_CONFIG[key];
    const rewardText = ts(`settings.donatorPerks.tier${tier}Reward`).replace(
        /\n/g,
        '<br>',
    );

    if (!badge) return rewardText;

    return `<span style="display: inline-flex; align-items: center; gap: 6px; vertical-align: middle;"><span>${rewardText}</span><img ${getBadgeAssetAttribute(key)} src="${badge.icon}" alt="" style="width: 18px; height: 18px; flex-shrink: 0; ${getBadgeStyle(key)}" /></span>`;
}

function getDonatorTierHeaderHtml(tier) {
    const key = `donator_${tier}`;
    return `<span class="rovalra-donator-tier-table-heading">
        <img ${getBadgeAssetAttribute(key)} src="${BADGE_CONFIG[key].icon}" alt="" style="${getBadgeStyle(key)}" />
        <span>${ts(`settings.donatorPerks.tier${tier}`)}</span>
    </span>`;
}

function createDonatorPerkLink(settingName, label) {
    return `<a href="#!/search?q=${encodeURIComponent(settingName)}" class="rovalra-perk-link" data-setting="${settingName}">${label}</a>`;
}

function getDonatorSettingsPerkRows() {
    const rows = [];
    for (const [categoryKey, category] of Object.entries(SETTINGS_CONFIG)) {
        const tabId = categoryKey.toLowerCase();
        if (tabId === 'info' || tabId === 'credits' || tabId === 'donatorperks')
            continue;

        for (const [settingName, setting] of Object.entries(
            category.settings,
        )) {
            if (setting.donatorTier) {
                rows.push({
                    label: createDonatorPerkLink(settingName, setting.label),
                    minTier: setting.donatorTier,
                });
            }
            if (setting.childSettings) {
                for (const [childName, childSetting] of Object.entries(
                    setting.childSettings,
                )) {
                    if (childSetting.donatorTier) {
                        rows.push({
                            label: createDonatorPerkLink(
                                childName,
                                childSetting.label,
                            ),
                            minTier: childSetting.donatorTier,
                        });
                    }
                }
            }
        }
    }
    return rows;
}

function getDonatorPerkStatusCell(hasPerk) {
    const label = hasPerk
        ? ui('donation.included')
        : ui('donation.notIncluded');
    return `<td class="rovalra-donator-perk-status-cell" aria-label="${label}" data-rovalra-donator-perk-included="${hasPerk ? 'true' : 'false'}"></td>`;
}

function renderDonatorPerkStatusPills(container) {
    container
        .querySelectorAll('[data-rovalra-donator-perk-included]')
        .forEach((cell) => {
            const isIncluded =
                cell.dataset.rovalraDonatorPerkIncluded === 'true';
            const label = isIncluded
                ? ui('donation.included')
                : ui('donation.notIncluded');
            const symbol = Icon({
                icon: isIncluded ? 'circle-check' : 'circle-minus',
                filled: true,
                size: 'medium',
                classes: isIncluded
                    ? 'rovalra-donator-perk-status-icon-included'
                    : 'rovalra-donator-perk-status-icon-not-included',
            });

            addTooltip(symbol, label, { position: 'top' });

            cell.replaceChildren(symbol);
        });
}

function getDonatorDiscordRolePerkHtml(tier) {
    return `<span class="rovalra-donator-discord-role-perk">${ts(`settings.donatorPerks.tier${tier}DiscordRole`).replace(/\n/g, '<br>')}</span>`;
}

function getDonatorPerksComparisonHtml(themeColors) {
    const baseRows = [
        {
            label: getDonatorTierRewardHtml(1),
            minTier: 1,
        },
        {
            label: getDonatorDiscordRolePerkHtml(1),
            minTier: 1,
        },
        {
            label: getDonatorTierRewardHtml(2),
            minTier: 2,
        },
        {
            label: getDonatorDiscordRolePerkHtml(2),
            minTier: 2,
        },
        {
            label: getDonatorTierRewardHtml(3),
            minTier: 3,
        },
        {
            label: getDonatorDiscordRolePerkHtml(3),
            minTier: 3,
        },
    ];
    const rows = [...baseRows, ...getDonatorSettingsPerkRows()];
    const body =
        rows.length > 0
            ? rows
                  .map(
                      ({ label, minTier }) => `
                        <tr>
                            <th scope="row">${label}</th>
                            ${[1, 2, 3]
                                .map((tier) =>
                                    getDonatorPerkStatusCell(tier >= minTier),
                                )
                                .join('')}
                        </tr>`,
                  )
                  .join('')
            : `<tr><th scope="row" colspan="4">${ts('settings.donatorPerks.moreComingSoon')}</th></tr>`;

    return `
        <div class="rovalra-donator-perks-compare" aria-label="${ts('settings.donatorPerks.perkTiers')}">
            <div class="rovalra-donator-tier-summary">
                ${[1, 2, 3]
                    .map(
                        (tier) => `
                            <div id="donator-tier-${tier}-header" class="rovalra-donator-tier-heading">
                                <img ${getBadgeAssetAttribute(`donator_${tier}`)} src="${BADGE_CONFIG[`donator_${tier}`].icon}" alt="" style="${getBadgeStyle(`donator_${tier}`)}" />
                                <div class="rovalra-donator-tier-copy">
                                    <h4>${ts(`settings.donatorPerks.tier${tier}`)}</h4>
                                    <span class="rovalra-donator-tier-price" data-tier="${tier}" style="display: block; margin-top: 4px; color: var(--rovalra-main-text-color); font-size: 12px; font-weight: 600;">${ts(
                                        `settings.donatorPerks.tier${tier}Desc`,
                                    )
                                        .replace(/<[^>]*>/g, '')
                                        .replace(/\s+/g, ' ')
                                        .trim()}</span>
                                </div>
                            </div>`,
                    )
                    .join('')}
            </div>
            <div class="rovalra-donator-perks-table-wrap">
                <table class="rovalra-donator-perks-table">
                    <thead>
                        <tr>
                            <th scope="col">${ts('settings.donatorPerks.perk')}</th>
                            <th scope="col">${getDonatorTierHeaderHtml(1)}</th>
                            <th scope="col">${getDonatorTierHeaderHtml(2)}</th>
                            <th scope="col">${getDonatorTierHeaderHtml(3)}</th>
                        </tr>
                    </thead>
                    <tbody>${body}</tbody>
                </table>
            </div>
        </div>`;
}

function getDonatorPerksHtml() {
    const theme = getCurrentTheme();
    const themeColors = THEME_CONFIG[theme] || THEME_CONFIG.dark;

    return `
    <div style="padding: 8px;">
        <h2 style="margin-bottom: 10px; color: var(--rovalra-main-text-color) !important;">${ts('settings.donatorPerks.title')}</h2>
        <p>${ts('settings.donatorPerks.subtitle')}</p>

        <div style="margin-top: 15px; font-size: 13px; color: var(--rovalra-secondary-text-color);">
            ${parseMarkdown(ts('settings.donatorPerks.note'), themeColors)}
        </div>

        <div style="margin-top: 15px; padding: 15px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); border-radius: 8px; border: 1px solid var(--rovalra-border-color, rgba(128,128,128,0.2)); display: flex; align-items: center; justify-content: space-between; gap: 15px; flex-wrap: wrap;">
            <div style="min-width: 220px; flex: 1; display: flex; align-items: center; gap: 14px;">
                <img data-rovalra-asset="rovalraIcon" src="${assets.rovalraIcon}" alt="" style="width: 52px; height: 52px; flex-shrink: 0;" />
                <div>
                    <h3 style="color: var(--rovalra-main-text-color); margin: 0 0 5px 0; font-size: 18px;">${ui('donation.supportTitle')}</h3>
                    <p style="color: var(--rovalra-secondary-text-color); margin: 0; font-size: 14px;">${ui('donation.supportDescription')}</p>
                </div>
            </div>
            <div style="flex-shrink: 0;">
                <div id="rovalra-donator-perks-donation-button-holder"></div>
            </div>
        </div>

        <div style="margin-top: 10px; padding: 15px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); border-radius: 8px; border: 1px solid var(--rovalra-border-color, rgba(128,128,128,0.2)); display: flex; align-items: center; justify-content: space-between; gap: 15px; flex-wrap: wrap;">
            <div style="min-width: 220px; flex: 1; display: flex; align-items: center; gap: 14px;">
                <div id="rovalra-custom-profile-badge-icon-holder" aria-label="${ui('profileBadge.iconLabel')}"></div>
                <div>
                    <h3 style="color: var(--rovalra-main-text-color); margin: 0 0 5px 0; font-size: 18px;">${ui('profileBadge.title')}</h3>
                    <p style="color: var(--rovalra-secondary-text-color); margin: 0; font-size: 14px;">${ui('profileBadge.description')}</p>
                </div>
            </div>
            <div style="flex-shrink: 0;">
                <div id="rovalra-custom-profile-badge-button-holder"></div>
            </div>
        </div>

        <div style="margin-top: 10px; padding: 15px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); border-radius: 8px; border: 1px solid var(--rovalra-border-color, rgba(128,128,128,0.2)); display: flex; align-items: center; justify-content: space-between; gap: 15px; flex-wrap: wrap;">
            <div style="min-width: 220px; flex: 1; display: flex; align-items: center; gap: 14px;">
                <img src="${GITHUB_SPONSOR_BADGE_IMAGE_URL}" alt="${ui('githubSponsorBadge.title')}" style="width: 52px; height: 52px; object-fit: contain; flex-shrink: 0;" />
                <div>
                    <h3 style="color: var(--rovalra-main-text-color); margin: 0 0 5px 0; font-size: 18px;">${ui('githubSponsorBadge.title')}</h3>
                    <p style="color: var(--rovalra-secondary-text-color); margin: 0; font-size: 14px;">${ui('githubSponsorBadge.description')}</p>
                </div>
            </div>
        </div>

        <div style="margin-top: 10px;">
            <h3 style="color: var(--rovalra-main-text-color); margin-bottom: 10px; font-size: 18px;">${ts('settings.donatorPerks.perkTiers')}</h3>
            ${getDonatorPerksComparisonHtml(themeColors)}
        </div>

        <div style="margin-top: 25px;">
            <div class="rovalra-github-sponsors-section">
                <h3 class="rovalra-donator-section-heading rovalra-github-sponsors-heading">
                    <a class="rovalra-github-sponsors-link" href="${GITHUB_SPONSORS_URL}" target="_blank" rel="noopener noreferrer">${ui('donation.githubSponsors')}</a>
                    <img class="rovalra-github-sponsors-blush" src="${assets.blush}" alt="" aria-hidden="true" />

                </h3>
                <div id="rovalra-github-sponsors" aria-label="${ui('donation.githubSponsors')}"></div>
            </div>
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">
                <h3 style="color: var(--rovalra-main-text-color); margin: 0; font-size: 18px;">${ui('donation.topDonators')}</h3>
                <div id="rovalra-anon-toggle-container"></div>
            </div>
            <div id="rovalra-top-donators"></div>
        </div>
    </div>`;
}

let contributorsCache = null;
let contributorsSortOrder = 'most';

function getContributorStats() {
    const counts = new Map(CREDITS_USER_IDS.map((id) => [String(id), 0]));
    let featureCount = 0;

    const countContributors = (setting, { isChild = false } = {}) => {
        if (!setting) return;

        const contributors = Array.isArray(setting.contributors)
            ? new Set(setting.contributors.map(String))
            : new Set();

        if (!isChild && contributors.size === 0)
            contributors.add(String(CREATOR_USER_ID));

        contributors.forEach((id) => {
            if (counts.has(id)) counts.set(id, counts.get(id) + 1);
        });
    };

    const countSetting = (setting, options) => {
        if (!setting) return;

        countContributors(setting, options);

        Object.values(setting.childSettings || {}).forEach((childSetting) =>
            countSetting(childSetting, { isChild: true }),
        );
    };

    Object.values(SETTINGS_CONFIG).forEach((category) => {
        Object.values(category.settings || {}).forEach((setting) => {
            featureCount += 1;
            countSetting(setting);
        });
    });

    Object.values(OTHER_CONTRIBUTIONS).forEach((category) => {
        const contributors = category.contributors;
        for (const contributor of contributors) {
            const id = contributor.userId;
            if (counts.has(id)) counts.set(id, counts.get(id) + 1);
            featureCount += 1;
        }
    });

    return { counts, featureCount };
}

/**
 * @returns {Record<string, Array<{key: string, feature: string, isSetting?: boolean, contributionDescription?: string, prLink?: string}>>}
 */
function getContributions() {
    /**
     * @type {Record<string, Array<{key: string, feature: string, isSetting?: boolean, contributionDescription?: string, prLink?: string}>>}
     */
    const contributions = {};
    for (const contributor of CONTRIBUTOR_USER_IDS) {
        contributions[String(contributor)] = [];
    }
    for (const category of Object.values(SETTINGS_CONFIG)) {
        for (const [settingName, settingData] of Object.entries(
            category.settings,
        )) {
            if (settingData.contributors !== undefined) {
                for (const contributor of settingData.contributors) {
                    if (contributions[String(contributor)] === undefined)
                        contributions[String(contributor)] = [];
                    contributions[String(contributor)].push({
                        feature: settingData.label,
                        key: settingName,
                        isSetting: true,
                    });
                }
            } else {
                if (contributions[String(CREATOR_USER_ID)] === undefined)
                    contributions[String(CREATOR_USER_ID)] = [];
                contributions[String(CREATOR_USER_ID)].push({
                    feature: settingData.label,
                    key: settingName,
                    isSetting: true,
                });
            }
            if (settingData.childSettings) {
                for (const [subSettingName, subSettingData] of Object.entries(
                    settingData.childSettings,
                )) {
                    if (subSettingData.contributors !== undefined) {
                        for (const contributor of subSettingData.contributors) {
                            if (
                                contributions[String(contributor)] === undefined
                            )
                                contributions[String(contributor)] = [];
                            contributions[String(contributor)].push({
                                feature: subSettingData.labelKey
                                    ? ts(subSettingData.labelKey)
                                    : subSettingData.label,
                                key: subSettingName,
                                isSetting: true,
                            });
                        }
                    }
                }
            }
        }
    }
    for (const [contKey, contData] of Object.entries(OTHER_CONTRIBUTIONS)) {
        for (const contribution of contData.contributors) {
            const contributorKey = String(contribution.userId);
            if (contributions[contributorKey] === undefined) {
                contributions[contributorKey] = [];
            }
            contributions[contributorKey].push({
                feature: contData.label,
                key: contKey,
                contributionDescription: contribution.contributionDescription,
                prLink: contribution.relevantPR,
            });
        }
    }

    return contributions;
}

const {
    counts: contributorContributionCounts,
    featureCount: totalFeatureCount,
} = getContributorStats();

function addContributorTooltip(link, id) {
    const tooltipKey = `settings.credits.contributorTooltips.${id}`;
    const tooltipText = ts(tooltipKey);
    if (!tooltipText || tooltipText === tooltipKey) return;

    addTooltip(link, tooltipText, {
        position: 'top',
    });
}

function createContributorProfile(user, thumbData) {
    const profile = document.createElement('div');
    profile.className = 'rovalra-contributor-profile';

    const avatarContainer = document.createElement('div');
    avatarContainer.className = 'avatar-card-image';
    Object.assign(avatarContainer.style, {
        width: '32px',
        height: '32px',
        borderRadius: '50%',
        marginRight: '10px',
        overflow: 'hidden',
        flexShrink: '0',
    });

    const thumbElement = createThumbnailElement(
        thumbData,
        user.displayName,
        '',
        {
            width: '100%',
            height: '100%',
            borderRadius: '50%',
        },
    );

    const name = document.createElement('span');
    name.className = 'rovalra-contributor-name';
    name.textContent = user.displayName;

    avatarContainer.appendChild(thumbElement);
    profile.append(avatarContainer, name);

    if (user.hasVerifiedBadge) {
        const verified = document.createElement('img');
        verified.className = 'rovalra-contributor-verified';
        verified.src = assets.verifiedBadge;
        verified.alt = ts('quickSearch.verifiedBadge');
        verified.title = ts('quickSearch.verified');
        profile.append(verified);
    }

    return profile;
}

function renderContributors(container, users, thumbMap) {
    container.replaceChildren();

    const translatorIds = new Set(TRANSLATOR_USER_IDS.map(String));
    const contributors = CREDITS_USER_IDS.map((id, index) => {
        const stringId = String(id);
        return {
            id: stringId,
            index,
            user: users.find((u) => String(u.id) === stringId),
            contributionCount: contributorContributionCounts.get(stringId) || 0,
        };
    }).filter(({ user }) => user);

    const featureContributors = contributors
        .filter(({ contributionCount }) => contributionCount > 0)
        .sort((a, b) => {
            const countSort =
                contributorsSortOrder === 'least'
                    ? a.contributionCount - b.contributionCount
                    : b.contributionCount - a.contributionCount;
            return countSort || a.index - b.index;
        });
    const backendContributors = contributors.filter(
        ({ contributionCount }) => contributionCount === 0,
    );
    const translators = contributors.filter(({ id }) => translatorIds.has(id));

    const sortBar = document.createElement('div');
    sortBar.className = 'rovalra-contributors-toolbar';

    const sortLabel = document.createElement('span');
    sortLabel.className = 'rovalra-contributors-sort-label';
    sortLabel.textContent = ts('settings.credits.sortLabel');

    const sortToggle = createPillToggle({
        options: [
            {
                text: ts('settings.credits.sortMost'),
                value: 'most',
            },
            {
                text: ts('settings.credits.sortLeast'),
                value: 'least',
            },
        ],
        initialValue: contributorsSortOrder,
        onChange: (value) => {
            contributorsSortOrder = value;
            renderContributors(container, users, thumbMap);
        },
    });

    sortBar.append(sortLabel, sortToggle);

    const listContainer = document.createElement('ol');
    listContainer.className = 'rovalra-contributors-list';

    featureContributors.forEach(({ id, user, contributionCount }) => {
        const item = document.createElement('li');
        item.className = 'rovalra-contributors-item';

        const link = document.createElement('a');
        link.className =
            'avatar-card-link rovalra-donator-card rovalra-contributor-row';
        link.href = `https://www.roblox.com/users/${id}/profile`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        addContributorTooltip(link, id);

        const count = document.createElement('span');
        count.className = 'rovalra-contributor-count';
        count.textContent = ts('settings.credits.contributionCount', {
            count: contributionCount,
        });

        count.addEventListener('click', async (ev) => {
            const contributions = getContributions()[String(id)];

            let markdown = `[${await t('settings.credits.ui.popup.viewInSettings')}](/my/account?rovalra=search&q=${encodeURIComponent(`contributor:#${id}`)}#!/search)

| ${await t('settings.credits.ui.popup.featureName')} | ${await t('settings.credits.ui.popup.featureKey')} |
|                   -                            |                       -                       |
`;

            for (const contribution of contributions) {
                markdown += `| `;
                const featureNameText = contribution.contributionDescription
                    ? `${contribution.feature} (${await t(contribution.contributionDescription)})`
                    : contribution.feature;
                const featureLink = contribution.isSetting
                    ? `/my/account?rovalra=search&q=${encodeURIComponent(contribution.key)}#!/search`
                    : contribution.prLink;
                markdown += `${featureLink ? `[${featureNameText}](${featureLink})` : featureNameText} | `;
                markdown += `${contribution.prLink ? `[${contribution.key}](${contribution.prLink})` : contribution.key} |\n`;
            }

            const html = parseMarkdown(markdown);

            const bodyContent = document.createElement('div');
            bodyContent.innerHTML = html;

            const okayBtn = createButton(ui('common.okay'), 'primary', {
                onClick: async () => {
                    overlay.close();
                },
            });

            const overlay = createOverlay({
                title: await t('settings.credits.ui.popup.title', {
                    user: user.displayName,
                }),
                bodyContent: bodyContent,
                actions: [okayBtn],
                showLogo: true,
                maxWidth: '50%',
            });
        });

        link.appendChild(
            createContributorProfile(user, thumbMap.get(String(id))),
        );
        item.appendChild(link);
        item.appendChild(count);
        listContainer.appendChild(item);
    });

    container.append(sortBar, listContainer);

    if (backendContributors.length > 0) {
        const backendNote = document.createElement('p');
        backendNote.className = 'rovalra-backend-contributors-note';
        backendNote.textContent = ts(
            'settings.credits.backendContributorsNote',
        );

        const backendList = document.createElement('div');
        backendList.className = 'rovalra-backend-contributors-list';

        backendContributors.forEach(({ id, user }) => {
            const link = document.createElement('a');
            link.className =
                'avatar-card-link rovalra-donator-card rovalra-backend-contributor-card';
            link.href = `https://www.roblox.com/users/${id}/profile`;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            addContributorTooltip(link, id);

            link.appendChild(createContributorProfile(user, thumbMap.get(id)));
            backendList.appendChild(link);
        });

        container.append(backendNote, backendList);
    }

    if (translators.length === 0) return;

    const translatorsTitle = document.createElement('h3');
    translatorsTitle.textContent = ts('settings.credits.translatorsTitle');
    translatorsTitle.style.cssText =
        'margin: 24px 0 10px; color: var(--rovalra-main-text-color);';

    const translatorsList = document.createElement('div');
    translatorsList.className = 'rovalra-backend-contributors-list';

    translators.forEach(({ id, user }) => {
        const link = document.createElement('a');
        link.className =
            'avatar-card-link rovalra-donator-card rovalra-backend-contributor-card';
        link.href = `https://www.roblox.com/users/${id}/profile`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        addContributorTooltip(link, id);
        link.appendChild(createContributorProfile(user, thumbMap.get(id)));
        translatorsList.appendChild(link);
    });

    container.append(translatorsTitle, translatorsList);
}

function renderContributorsShimmer(container) {
    container.replaceChildren();
    const listContainer = document.createElement('ol');
    listContainer.className = 'rovalra-contributors-list';

    CREDITS_USER_IDS.forEach(() => {
        const item = document.createElement('li');
        item.className = 'rovalra-donator-card rovalra-contributor-loading-row';

        const avatarContainer = document.createElement('div');
        avatarContainer.className = 'avatar-card-image';
        Object.assign(avatarContainer.style, {
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            marginRight: '10px',
            overflow: 'hidden',
            flexShrink: '0',
        });

        const thumbShimmer = createThumbnailElement(
            { state: 'Pending' },
            ui('common.loading'),
            '',
            {
                width: '100%',
                height: '100%',
            },
        );

        const nameShimmer = document.createElement('div');
        nameShimmer.className = 'thumbnail-2d-container shimmer';
        nameShimmer.style.cssText =
            'width: 80px; height: 14px; border-radius: 4px;';

        avatarContainer.appendChild(thumbShimmer);
        item.append(avatarContainer, nameShimmer);
        listContainer.appendChild(item);
    });

    container.appendChild(listContainer);
}

async function loadContributors() {
    const container = document.getElementById('rovalra-contributors-list');
    if (!container) return;

    if (contributorsCache) {
        renderContributors(
            container,
            contributorsCache.users,
            contributorsCache.thumbMap,
        );
        return;
    }

    renderContributorsShimmer(container);

    try {
        const response = await callRobloxApi({
            subdomain: 'users',
            endpoint: '/v1/users',
            method: 'POST',
            body: {
                userIds: CREDITS_USER_IDS,
                excludeBannedUsers: false,
            },
        });

        if (!response.ok) throw new Error('Failed to fetch users');
        const data = await response.json();
        const users = data.data;

        const thumbnails = await getBatchThumbnails(
            CREDITS_USER_IDS,
            'AvatarHeadshot',
            '150x150',
        );
        const thumbMap = new Map();
        thumbnails.forEach((t) => {
            thumbMap.set(String(t.targetId), t);
        });

        contributorsCache = { users, thumbMap };
        renderContributors(container, users, thumbMap);
    } catch (err) {
        console.error('RoValra: Error loading contributors', err);
        const error = document.createElement('p');
        error.className = 'rovalra-contributors-error';
        error.textContent = ts('settings.credits.failedToLoadContributors');
        container.replaceChildren(error);
    }
}

function createAnonymousToggle(isAnonymous, onToggle) {
    const anonBtn = document.createElement('button');
    anonBtn.style.cssText =
        'background: none; border: none; padding: 0; cursor: pointer; display: flex; align-items: center; margin-left: 5px; color: var(--rovalra-secondary-text-color); flex-shrink: 0; transition: color 0.2s;';

    const path1 =
        'M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7M2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2m4.31-.78 3.15 3.15.02-.16c0-1.66-1.34-3-3-3z';
    const path2 =
        'M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5M12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5m0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3';

    anonBtn.innerHTML = `<svg class="MuiSvgIcon-root MuiSvgIcon-fontSizeMedium css-1phnduy" focusable="false" aria-hidden="true" viewBox="0 0 24 24" style="width: 18px; height: 18px; fill: currentColor;"><path d="${isAnonymous ? path1 : path2}"></path></svg>`;

    addTooltip(
        anonBtn,
        isAnonymous ? 'Disable anonymous mode' : 'Enable anonymous mode',
    );

    anonBtn.onclick = onToggle;
    return anonBtn;
}

function getTotalDonatedFromBadgesResponse(response) {
    const totalDonated =
        response?.badges?.total_donated ??
        response?.total_donated ??
        response?.badges?.totalDonated ??
        response?.totalDonated;

    const numericTotal = Number(totalDonated);
    return !isNaN(numericTotal) &&
        totalDonated !== null &&
        totalDonated !== undefined
        ? numericTotal
        : null;
}

function createVerifiedBadgeIcon(size = '14px') {
    const badge = document.createElement('img');
    badge.src = assets.verifiedBadge;
    badge.alt = 'Verified Badge';
    badge.title = 'Verified Badge';
    badge.width = parseInt(size, 10);
    badge.height = parseInt(size, 10);
    badge.className = 'rovalra-donator-verified-badge';
    return badge;
}

function getGithubSponsorImageSource(sponsor) {
    const image =
        sponsor?.avatar_url ??
        sponsor?.avatarUrl ??
        sponsor?.image_url ??
        sponsor?.image ??
        (sponsor?.content
            ? {
                  content: sponsor.content,
                  mimeType:
                      sponsor.contentType ?? sponsor.mimeType ?? sponsor.type,
              }
            : null);

    if (typeof image === 'string') {
        const source = image.trim();
        if (
            source.startsWith('https://') ||
            source.startsWith('http://') ||
            source.startsWith('data:image/')
        ) {
            return source;
        }
        return null;
    }

    if (image && typeof image === 'object') {
        const content = image.content ?? image.data ?? image.base64;
        if (typeof content !== 'string' || !content.trim()) return null;

        const value = content.trim();
        if (value.startsWith('data:image/')) return value;
        if (value.startsWith('https://') || value.startsWith('http://')) {
            return value;
        }

        const mimeType =
            image.mimeType ?? image.contentType ?? image.type ?? 'image/png';
        if (typeof mimeType !== 'string' || !mimeType.startsWith('image/')) {
            return null;
        }
        return `data:${mimeType};base64,${value}`;
    }

    return null;
}

function getGithubSponsorAvatarEndpoint(sponsor, imageSource) {
    const login = sponsor?.login ?? sponsor?.username;
    if (login) {
        return `/v1/github/sponsors/${encodeURIComponent(login)}/avatar`;
    }

    if (typeof imageSource === 'string') {
        try {
            const url = new URL(imageSource);
            if (
                url.hostname === 'apis.rovalra.com' &&
                url.pathname.includes('/v1/github/sponsors/')
            ) {
                return `${url.pathname}${url.search}`;
            }
        } catch {}
    }

    return null;
}

async function loadGithubSponsorAvatar(avatar, sponsor, imageSource) {
    const setAvatarSource = (source) => {
        avatar.addEventListener(
            'load',
            () => avatar.classList.remove('shimmer'),
            { once: true },
        );
        avatar.src = source;
    };

    if (imageSource?.startsWith('data:image/')) {
        setAvatarSource(imageSource);
        return;
    }

    const endpoint = getGithubSponsorAvatarEndpoint(sponsor, imageSource);
    if (!endpoint) {
        if (imageSource) setAvatarSource(imageSource);
        return;
    }

    try {
        const response = await callRobloxApi({
            isRovalraApi: true,
            subdomain: 'apis',
            endpoint,
            method: 'GET',
        });

        if (!response.ok)
            throw new Error(`Avatar request failed (${response.status})`);

        const contentType = response.headers.get('content-type') || '';
        if (contentType && !contentType.toLowerCase().startsWith('image/')) {
            throw new Error(
                `Avatar response was not an image (${contentType})`,
            );
        }

        const blob = await response.blob();
        if (!blob.type.toLowerCase().startsWith('image/')) {
            throw new Error(
                `Avatar blob was not an image (${blob.type || 'unknown'})`,
            );
        }

        const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () =>
                reject(
                    reader.error || new Error('Could not read avatar image'),
                );
            reader.readAsDataURL(blob);
        });

        setAvatarSource(dataUrl);
    } catch (error) {
        console.warn('RoValra: Failed to load GitHub sponsor avatar', error);
    }
}

function renderGithubSponsors(container, sponsors) {
    container.replaceChildren();

    if (!sponsors.length) {
        return;
    }

    const grid = document.createElement('div');
    grid.className = 'rovalra-github-sponsors-grid';

    sponsors.forEach((sponsor) => {
        const imageSource = getGithubSponsorImageSource(sponsor);
        const profileUrl = sponsor?.profile_url ?? sponsor?.profileUrl;
        const avatarEndpoint = getGithubSponsorAvatarEndpoint(
            sponsor,
            imageSource,
        );
        if ((!imageSource && !avatarEndpoint) || !profileUrl) return;

        const link = document.createElement('a');
        link.className = 'rovalra-github-sponsor-link';
        link.href = profileUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const sponsorName = sponsor.name || sponsor.login || 'GitHub sponsor';
        link.setAttribute('aria-label', sponsorName);
        addTooltip(link, sponsorName);

        const avatar = document.createElement('img');
        avatar.className = 'rovalra-github-sponsor-avatar';
        avatar.classList.add('shimmer');
        avatar.src = GITHUB_SPONSOR_TRANSPARENT_PIXEL;
        avatar.alt = sponsorName;
        avatar.title = sponsorName;
        avatar.loading = 'lazy';
        avatar.referrerPolicy = 'no-referrer';

        link.appendChild(avatar);
        grid.appendChild(link);

        let avatarLoaded = false;
        const avatarObserver = observeIntersection(
            avatar,
            (entry) => {
                if (!entry.isIntersecting || avatarLoaded) return;
                avatarLoaded = true;
                avatarObserver.unobserve();
                loadGithubSponsorAvatar(avatar, sponsor, imageSource);
            },
            { rootMargin: '0px' },
        );
    });

    if (grid.childElementCount > 0) container.appendChild(grid);
}

function renderGithubSponsorsShimmer(container) {
    container.replaceChildren();
    const grid = document.createElement('div');
    grid.className = 'rovalra-github-sponsors-grid';

    for (let i = 0; i < 3; i++) {
        const avatar = createShimmerBlock({
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            className: 'rovalra-github-sponsor-avatar',
        });
        grid.appendChild(avatar);
    }

    container.appendChild(grid);
}

async function loadGithubSponsors() {
    const container = document.getElementById('rovalra-github-sponsors');
    if (!container) return;

    if (githubSponsorsCache) {
        renderGithubSponsors(container, githubSponsorsCache);
        return;
    }

    renderGithubSponsorsShimmer(container);

    try {
        const response = await callRobloxApi({
            isRovalraApi: true,
            subdomain: 'apis',
            endpoint: '/v1/github/sponsors',
            method: 'GET',
        });

        if (!response.ok) throw new Error('Failed to fetch GitHub sponsors');
        const data = await response.json();
        const sponsors = Array.isArray(data.sponsors) ? data.sponsors : [];
        githubSponsorsCache = sponsors;
        renderGithubSponsors(container, sponsors);
    } catch (err) {
        console.error('RoValra: Error loading GitHub sponsors', err);
        container.replaceChildren();
    }
}

function renderTopDonators(container, donators, thumbMap, currentUserId) {
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin-top: 15px;';

    const top3 = donators.slice(0, 3);
    if (top3.length > 0) {
        const pedestalContainer = document.createElement('div');
        pedestalContainer.style.cssText =
            'display: flex; align-items: flex-end; justify-content: center; gap: 20px; margin-bottom: 30px; padding: 20px 0; border-bottom: 1px solid var(--rovalra-border-color);';

        const podiumData = [
            donators[2]
                ? {
                      ...donators[2],
                      rank: 3,
                      color: '#cd7f32',
                      height: '60px',
                      size: '64px',
                  }
                : null,
            donators[0]
                ? {
                      ...donators[0],
                      rank: 1,
                      color: '#ffd700',
                      height: '100px',
                      size: '80px',
                  }
                : null,
            donators[1]
                ? {
                      ...donators[1],
                      rank: 2,
                      color: '#c0c0c0',
                      height: '80px',
                      size: '72px',
                  }
                : null,
        ].filter(Boolean);

        podiumData.forEach((data) => {
            const column = document.createElement('div');
            column.className = 'rovalra-donator-card';
            column.style.cssText =
                'display: flex; flex-direction: column; align-items: center; width: 110px;';

            const thumbData = thumbMap.get(String(data.user_id));
            const thumbElement = createThumbnailElement(
                thumbData,
                data.username,
                '',
                {
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                },
            );

            const isAnonymous = String(data.user_id) === '1';

            const thumbLink = document.createElement(isAnonymous ? 'div' : 'a');
            if (!isAnonymous) {
                thumbLink.href = `https://www.roblox.com/users/${data.user_id}/profile`;
                thumbLink.className = 'avatar-card-link';
                thumbLink.target = '_blank';
            }
            thumbLink.style.display = 'block';
            if (isAnonymous) thumbLink.style.cursor = 'default';

            const avatarContainer = document.createElement('div');
            avatarContainer.className = 'avatar-card-image-container';
            Object.assign(avatarContainer.style, {
                width: data.size,
                height: data.size,
                marginBottom: '10px',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            });

            const avatarImage = document.createElement('div');
            avatarImage.className = 'avatar-card-image';
            Object.assign(avatarImage.style, {
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                border: `3px solid ${data.color}`,
                backgroundColor: 'var(--rovalra-container-background-color)',
                overflow: 'hidden',
            });
            avatarImage.appendChild(thumbElement);
            avatarContainer.appendChild(avatarImage);
            thumbLink.appendChild(avatarContainer);

            const name = document.createElement(isAnonymous ? 'span' : 'a');
            if (!isAnonymous) {
                name.href = `https://www.roblox.com/users/${data.user_id}/profile`;
                name.target = '_blank';
            }
            name.textContent = data.username;
            name.style.cssText =
                'color: var(--rovalra-main-text-color); font-weight: bold; font-size: 13px; text-decoration: none; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
            if (data.isVerified && !isAnonymous) {
                name.appendChild(createVerifiedBadgeIcon());
            }
            if (isAnonymous) {
                name.style.cursor = 'default';
                addTooltip(thumbLink, 'This user has enabled anonymous mode');
                addTooltip(name, 'This user has enabled anonymous mode');
            }

            const amount = document.createElement('div');
            amount.innerHTML = `<span class="icon-robux-16x16"></span>${data.amount.toLocaleString()}`;
            amount.style.cssText =
                'color: var(--rovalra-main-text-color); font-size: 13px; font-weight: bold; margin-bottom: 10px; display: flex; align-items: center; gap: 2px;';

            const stool = document.createElement('div');
            stool.style.cssText = `width: 80px; height: ${data.height}; background-color: var(--rovalra-container-background-color); border-radius: 8px 8px 0 0; border: 1px solid var(--rovalra-border-color); display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800; color: ${data.color};`;
            stool.textContent = data.rank;

            column.append(thumbLink, name, amount, stool);
            pedestalContainer.appendChild(column);
        });
        wrapper.appendChild(pedestalContainer);
    }

    const remaining = donators.slice(3);
    if (remaining.length > 0) {
        const list = document.createElement('div');
        list.style.cssText =
            'display: flex; flex-direction: column; gap: 10px;';

        remaining.forEach((donor, idx) => {
            const rank = idx + 4;
            const item = document.createElement('div');
            item.className = 'rovalra-donator-card';
            item.style.cssText =
                'display: flex; align-items: center; padding: 10px 15px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); border-radius: 8px; border: 1px solid var(--rovalra-border-color);';

            const rankEl = document.createElement('span');
            rankEl.textContent = `#${rank}`;
            rankEl.style.cssText =
                'width: 40px; font-weight: bold; color: var(--rovalra-secondary-text-color); font-size: 14px;';

            const thumbData = thumbMap.get(String(donor.user_id));
            const thumb = createThumbnailElement(
                thumbData,
                donor.username,
                '',
                {
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                },
            );

            const isAnonymous = String(donor.user_id) === '1';

            const thumbLink = document.createElement(isAnonymous ? 'div' : 'a');
            if (!isAnonymous) {
                thumbLink.href = `https://www.roblox.com/users/${donor.user_id}/profile`;
                thumbLink.className = 'avatar-card-link';
                thumbLink.target = '_blank';
            }
            thumbLink.style.display = 'flex';
            if (isAnonymous) thumbLink.style.cursor = 'default';

            const avatarContainer = document.createElement('div');
            avatarContainer.className = 'avatar-card-image-container';
            Object.assign(avatarContainer.style, {
                width: '36px',
                height: '36px',
                marginRight: '15px',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            });

            const avatarImage = document.createElement('div');
            avatarImage.className = 'avatar-card-image';
            Object.assign(avatarImage.style, {
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                backgroundColor: 'var(--rovalra-container-background-color)',
                overflow: 'hidden',
            });
            avatarImage.appendChild(thumb);
            avatarContainer.appendChild(avatarImage);
            thumbLink.appendChild(avatarContainer);

            const userInfo = document.createElement('div');
            userInfo.style.cssText =
                'flex: 1; display: flex; align-items: center; justify-content: space-between;';

            const name = document.createElement(isAnonymous ? 'span' : 'a');
            if (!isAnonymous) {
                name.href = `https://www.roblox.com/users/${donor.user_id}/profile`;
                name.target = '_blank';
            }
            name.textContent = donor.username;
            name.style.cssText =
                'color: var(--rovalra-main-text-color); font-weight: 500; text-decoration: none; font-size: 14px;';
            if (donor.isVerified && !isAnonymous) {
                name.appendChild(createVerifiedBadgeIcon());
            }
            if (isAnonymous) {
                name.style.cursor = 'default';
                addTooltip(thumbLink, 'This user has enabled anonymous mode');
                addTooltip(name, 'This user has enabled anonymous mode');
            }
            const amount = document.createElement('span');
            amount.innerHTML = `<span class="icon-robux-16x16" style="margin-right: 2px;"></span>${donor.amount.toLocaleString()}`;
            amount.style.cssText =
                'color: var(--rovalra-secondary-text-color); font-size: 12px; font-weight: bold; display: flex; align-items: center;';

            userInfo.append(name, amount);
            item.append(rankEl, thumbLink, userInfo);
            list.appendChild(item);
        });
        wrapper.appendChild(list);
    }

    container.appendChild(wrapper);
}

function renderTopDonatorsShimmer(container) {
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'margin-top: 15px;';

    const pedestalContainer = document.createElement('div');
    pedestalContainer.style.cssText =
        'display: flex; align-items: flex-end; justify-content: center; gap: 20px; margin-bottom: 30px; padding: 20px 0; border-bottom: 1px solid var(--rovalra-border-color);';

    const podiumOrder = [
        { rank: 3, height: '60px', size: '64px', color: '#cd7f32' },
        { rank: 1, height: '100px', size: '80px', color: '#ffd700' },
        { rank: 2, height: '80px', size: '72px', color: '#c0c0c0' },
    ];

    podiumOrder.forEach((config) => {
        const column = document.createElement('div');
        column.className = 'rovalra-donator-card';
        column.style.cssText =
            'display: flex; flex-direction: column; align-items: center; width: 110px;';

        const avatarContainer = document.createElement('div');
        avatarContainer.className = 'avatar-card-image-container';
        Object.assign(avatarContainer.style, {
            width: config.size,
            height: config.size,
            marginBottom: '10px',
            position: 'relative',
        });

        const avatarImage = document.createElement('div');
        avatarImage.className = 'avatar-card-image';
        Object.assign(avatarImage.style, {
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            border: `3px solid ${config.color}`,
            backgroundColor: 'var(--rovalra-container-background-color)',
            overflow: 'hidden',
        });

        const thumbShimmer = createThumbnailElement(
            { state: 'Pending' },
            ui('common.loading'),
            '',
            {
                width: '100%',
                height: '100%',
            },
        );

        avatarImage.appendChild(thumbShimmer);
        avatarContainer.appendChild(avatarImage);
        const nameShimmer = document.createElement('div');
        nameShimmer.className = 'thumbnail-2d-container shimmer';
        nameShimmer.style.cssText =
            'width: 80px; height: 14px; border-radius: 4px; margin-bottom: 10px;';

        const amountShimmer = document.createElement('div');
        amountShimmer.className = 'thumbnail-2d-container shimmer';
        amountShimmer.style.cssText =
            'width: 50px; height: 12px; border-radius: 4px; margin-bottom: 10px;';

        const stool = document.createElement('div');
        stool.style.cssText = `width: 80px; height: ${config.height}; background-color: var(--rovalra-container-background-color); border-radius: 8px 8px 0 0; border: 1px solid var(--rovalra-border-color); display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800; color: ${config.color}; opacity: 0.5;`;
        stool.textContent = config.rank;

        column.append(avatarContainer, nameShimmer, amountShimmer, stool);
        pedestalContainer.appendChild(column);
    });
    wrapper.appendChild(pedestalContainer);

    const list = document.createElement('div');
    list.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';

    for (let i = 0; i < 5; i++) {
        const item = document.createElement('div');
        item.className = 'rovalra-donator-card';
        item.style.cssText =
            'display: flex; align-items: center; padding: 10px 15px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); border-radius: 8px; border: 1px solid var(--rovalra-border-color);';

        const rankEl = document.createElement('span');
        rankEl.textContent = `#${i + 4}`;
        rankEl.style.cssText =
            'width: 40px; font-weight: bold; color: var(--rovalra-secondary-text-color); font-size: 14px; opacity: 0.5;';

        const avatarContainer = document.createElement('div');
        avatarContainer.className = 'avatar-card-image-container';
        Object.assign(avatarContainer.style, {
            width: '36px',
            height: '36px',
            marginRight: '15px',
            position: 'relative',
        });

        const avatarImage = document.createElement('div');
        avatarImage.className = 'avatar-card-image';
        Object.assign(avatarImage.style, {
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            overflow: 'hidden',
        });

        const thumbShimmer = createThumbnailElement(
            { state: 'Pending' },
            ui('common.loading'),
            '',
            {
                width: '100%',
                height: '100%',
            },
        );

        avatarImage.appendChild(thumbShimmer);
        avatarContainer.appendChild(avatarImage);

        const userInfo = document.createElement('div');
        userInfo.style.cssText =
            'flex: 1; display: flex; align-items: center; justify-content: space-between;';

        const nameShimmer = document.createElement('div');
        nameShimmer.className = 'thumbnail-2d-container shimmer';
        nameShimmer.style.cssText =
            'width: 100px; height: 14px; border-radius: 4px;';

        const amountShimmer = document.createElement('div');
        amountShimmer.className = 'thumbnail-2d-container shimmer';
        amountShimmer.style.cssText =
            'width: 60px; height: 12px; border-radius: 4px;';

        userInfo.append(nameShimmer, amountShimmer);
        item.append(rankEl, avatarContainer, userInfo);
        list.appendChild(item);
    }
    wrapper.appendChild(list);

    container.appendChild(wrapper);
}

async function loadTopDonators() {
    const container = document.getElementById('rovalra-top-donators');
    const toggleContainer = document.getElementById(
        'rovalra-anon-toggle-container',
    );
    if (!container) return;

    if (topDonatorsCache) {
        if (toggleContainer && topDonatorsCache.authedDonorInfo) {
            renderAnonToggleArea(
                toggleContainer,
                topDonatorsCache.authedDonorInfo,
            );
        }
        renderTopDonators(
            container,
            topDonatorsCache.donators,
            topDonatorsCache.thumbMap,
            topDonatorsCache.currentUserId,
        );
        return;
    }
    renderTopDonatorsShimmer(container);

    try {
        const response = await callRobloxApi({
            isRovalraApi: true,
            subdomain: 'apis',
            endpoint: '/v1/donators/top',
            method: 'GET',
        });

        if (!response.ok) throw new Error('Failed to fetch top donators');
        const data = await response.json();
        const donators = data.donators || [];

        if (donators.length === 0) {
            container.innerHTML = '';
            return;
        }

        const userIds = donators.map((d) => d.user_id);
        const profileUserIds = userIds.filter((id) => String(id) !== '1');
        const [thumbnails, profileData] = await Promise.all([
            getBatchThumbnails(userIds, 'AvatarHeadshot', '150x150'),
            profileUserIds.length > 0
                ? getUserProfileData(profileUserIds)
                : Promise.resolve(null),
        ]);
        const thumbMap = new Map();
        thumbnails.forEach((t) => {
            thumbMap.set(String(t.targetId), t);
        });
        const profileMap = new Map(
            (profileData?.profileDetails || []).map((profile) => [
                String(profile.userId),
                profile,
            ]),
        );
        const enrichedDonators = donators.map((donator) => ({
            ...donator,
            username:
                profileMap.get(String(donator.user_id))?.names?.combinedName ||
                donator.username,
            isVerified:
                String(donator.user_id) !== '1' &&
                profileMap.get(String(donator.user_id))?.isVerified === true,
        }));

        const authenticatedUserId = await getAuthenticatedUserId();
        const userTier = getCurrentUserTierSync();
        let authedDonorInfo = null;

        if (authenticatedUserId && userTier >= 1 && toggleContainer) {
            try {
                const settings = await getUserSettings(authenticatedUserId);

                const userResponse = await callRobloxApi({
                    subdomain: 'users',
                    endpoint: `/v1/users/${authenticatedUserId}`,
                    method: 'GET',
                });

                if (userResponse.ok) {
                    const userData = await userResponse.json();
                    const thumbs = await getBatchThumbnails(
                        [authenticatedUserId],
                        'AvatarHeadshot',
                        '60x60',
                    );
                    authedDonorInfo = {
                        userId: authenticatedUserId,
                        name: userData.displayName || userData.name,
                        thumb: thumbs[0],
                        isAnonymous: settings.anonymous_leaderboard === true,
                    };
                    renderAnonToggleArea(toggleContainer, authedDonorInfo);
                }
            } catch (error) {
                console.error(
                    'RoValra: Error rendering anon toggle area',
                    error,
                );
            }
        }

        topDonatorsCache = {
            donators: enrichedDonators,
            thumbMap,
            currentUserId: authenticatedUserId,
            authedDonorInfo,
        };
        renderTopDonators(
            container,
            enrichedDonators,
            thumbMap,
            authenticatedUserId,
        );
    } catch (err) {
        console.error('RoValra: Error loading top donators', err);
        container.innerHTML = '';
    }
}

function renderAnonToggleArea(container, info) {
    container.innerHTML = '';
    container.style.cssText =
        'display: flex; align-items: center; gap: 8px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); padding: 4px 10px; border-radius: 20px !important; border: 1px solid var(--rovalra-border-color);';

    const thumb = createThumbnailElement(info.thumb, info.name, '', {
        width: '24px',
        height: '24px',
        borderRadius: '50%',
    });

    const nameSpan = document.createElement('span');
    nameSpan.textContent = info.name;
    nameSpan.style.cssText =
        'color: var(--rovalra-main-text-color); font-size: 12px; font-weight: 600;';

    const toggle = createAnonymousToggle(info.isAnonymous, async (e) => {
        e.preventDefault();
        const success = await updateUserSettingViaApi(
            'anonymous_leaderboard',
            !info.isAnonymous,
        );
        if (success) {
            topDonatorsCache = null; // Force refetch to update leaderboard
            loadTopDonators();
        }
    });

    container.append(thumb, nameSpan, toggle);
}

export const buttonData = [
    {
        id: 'info',
        get text() {
            return ts('settings.tabs.info');
        },
        get content() {
            return `
            <div style="padding: 8px;">
                <h2 style="margin-bottom: 10px; color: var(--rovalra-main-text-color) !important;">${ts('settings.info.title')}</h2>
                <p>${ts('settings.info.desc1')}</p>
                <div style="margin-top: 5px;">
                    <p>${ts('settings.info.desc2')}</p>
                    <div style="margin-top: 5px;">
                        <p>${ts('settings.info.desc3')}</p>
                        <div style="margin-top: 5px;">
                            <p>${ts('settings.info.desc4')}</p>
                                <div style="margin-top: 5px;">
                                    <p>${ts('settings.info.suggestions')}</p>
                                    <div style="margin-top: 5px;">
                                        <p>${ts('settings.info.bugs')}</p>
                                        <div style="margin-top: 5px;">
                                            <p>${ts('settings.info.review')}</p>
                                        </div>
                                        <div style="margin-top: 10px; margin-bottom: 20px;">
                                            <a href="https://discord.gg/GHd5cSKJRk" target="_blank" class="rovalra-discord-link">
                                                <icon>discord</icon> ${ts('settings.info.discord')}
                                            </a>
                                            <br />
                                            <a href="https://github.com/NotValra/RoValra" target="_blank" class="rovalra-github-link">
                                                <icon filled>github</icon> ${ts('settings.info.github')}
                                            </a>
                                            <br />
                                            <a href="https://www.roblox.com/my/account?rovalra=donator+perks" class="rovalra-donator-link">
                                                <icon filled>heart</icon> ${ts('settings.info.support')}
                                            </a>
                                            <br />
                                            <a href="https://www.tiktok.com/@valrawantbanana" target="_blank" class="rovalra-tiktok-link">
                                                <icon size="large">tik-tok</icon> ${ts('settings.info.tiktok')}
                                            </a>
                                            <br />
                                            <a href="https://x.com/ValraSwag" target="_blank" class="rovalra-x-link">
                                                <icon>twitter</icon> ${ts('settings.info.x')}
                                            </a>
                                        </div>
                                        <h2 style="margin-bottom: 10px; color: var(--rovalra-main-text-color) !important;">${ts('settings.info.otherProjectsTitle')}</h2>
                                        <div style="margin-bottom: 20px;">
                                            <p>${ts('settings.info.roillionDesc')}</p>
                                            <a href="https://www.roillion.io/" target="_blank" class="rovalra-roillion-link" style="text-decoration: underline; display: inline-flex; align-items: center; gap: 6px;">
                                                <img src="${getAssets().roillionIcon}" alt="" style="width: 16px; height: 16px;" />www.roillion.io
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
        },
    },
    {
        id: 'credits',
        get text() {
            return ts('settings.tabs.credits');
        },
        get content() {
            return `
            <div style="padding: 8px;">
                <h2 style="margin-bottom: 10px; color: var(--rovalra-main-text-color) !important;">${ts('settings.credits.contributorsTitle')} <span style="font-size: 12px; color: var(--rovalra-secondary-text-color);">(${ts('settings.credits.featureCount', { count: totalFeatureCount })})</span></h2>
                <div id="rovalra-contributors-list"></div>
            </div>`;
        },
    },
    {
        id: 'donatorPerks',
        get text() {
            return ts('settings.tabs.donatorPerks');
        },
        get content() {
            return getDonatorPerksHtml();
        },
    },
    {
        id: 'store',
        get text() {
            return ts('settings.tabs.store');
        },
        get content() {
            return `
            <div style="padding: 8px;">
                <div id="rovalra-store-section-tabs" style="display: flex; justify-content: flex-start; margin: 0 0 20px 0; overflow-x: auto; max-width: 100%;"></div>
                <div id="rovalra-store-borders-section" data-store-section="borders">
                    <h2 style="margin-bottom: 15px; color: var(--rovalra-main-text-color) !important;">${ui('store.borderTitle')}</h2>
                    <p style="color: var(--rovalra-secondary-text-color); margin-bottom: 20px;">${ui('store.borderDescription')}</p>
                    <div id="rovalra-store-border-container" style="color: var(--rovalra-secondary-text-color);">${ui('store.loadingBorders')}</div>
                </div>
                <div id="rovalra-store-frames-section" data-store-section="frames" hidden>
                    <h2 style="margin-bottom: 15px; color: var(--rovalra-main-text-color) !important;">${ts('profileFrame.storeTitle')}</h2>
                    <p style="color: var(--rovalra-secondary-text-color); margin-bottom: 20px;">${ts('profileFrame.storeDesc')}</p>
                    <div id="rovalra-store-frame-container" style="color: var(--rovalra-secondary-text-color);">${ts('profileFrame.loading')}</div>
                </div>
                <div id="rovalra-store-donator-perks-section" data-store-section="donatorPerks" hidden>
                    ${getDonatorPerksHtml()}
                </div>
            </div>`;
        },
    },
    {
        id: 'changelogs',
        get text() {
            return ui('changelogs.title');
        },
        get content() {
            return `
            <div style="padding: 8px;">
                <h2 style="margin-bottom: 15px; color: var(--rovalra-main-text-color) !important;">${ui('changelogs.title')}</h2>
                <div id="rovalra-changelogs-container" style="color: var(--rovalra-secondary-text-color);">${ui('changelogs.loading')}</div>
            </div>`;
        },
    },
    {
        id: 'accountStanding',
        get text() {
            return ts('settings.tabs.accountStanding');
        },
        get content() {
            return `
            <div style="padding: 8px;">
                <h2 style="margin-bottom: 15px; color: var(--rovalra-main-text-color) !important;">${ts('settings.tabs.accountStanding')}</h2>
                <div id="rovalra-account-standing-container">
                    <div style="color: var(--rovalra-secondary-text-color);">${ts('settings.credits.loadingContributors')}</div>
                </div>
            </div>`;
        },
    },
    {
        id: 'settings',
        get text() {
            return ts('settings.tabs.settings');
        },
        get content() {
            return `
            <div id="settings-content" style="padding: 0; background-color: transparent;">
                <div id="setting-section-buttons" style="display: flex; margin-bottom: 25px;"></div>
                <div id="setting-section-content" style="padding: 5px;"></div>
            </div>`;
        },
    },
];

function openAppealOverlay(onSave) {
    const container = document.createElement('div');
    Object.assign(container.style, {
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        paddingTop: '5px',
        alignItems: 'center',
    });

    const { container: inputContainer, input } = createStyledInput({
        id: 'rovalra-appeal-message-input',
        label: ui('appeal.messageLabel'),
        value: '',
        multiline: true,
    });
    inputContainer.style.width = '100%';
    input.minLength = 20;
    input.maxLength = 3000;

    container.appendChild(inputContainer);

    const errorDisplay = document.createElement('p');
    errorDisplay.className = 'text-error';
    Object.assign(errorDisplay.style, {
        display: 'none',
        marginTop: '-4px',
        marginBottom: '0',
    });
    container.appendChild(errorDisplay);

    const submitBtn = document.createElement('button');
    submitBtn.className = 'btn-primary-md';
    submitBtn.textContent = ui('appeal.submit');

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn-control-md';
    cancelBtn.textContent = ui('common.cancel');

    const { close } = createOverlay({
        title: ui('appeal.title'),
        bodyContent: container,
        actions: [cancelBtn, submitBtn],
        maxWidth: '450px',
        preventBackdropClose: true,
    });

    cancelBtn.onclick = close;
    submitBtn.onclick = async () => {
        const appealMessage = input.value.trim();
        if (appealMessage.length < 20 || appealMessage.length > 3000) {
            errorDisplay.textContent = ui('appeal.invalidLength');
            errorDisplay.style.display = 'block';
            return;
        }
        submitBtn.disabled = true;
        const success = await onSave(appealMessage);
        if (success) {
            close();
            const standingContainer = document.getElementById(
                'rovalra-account-standing-container',
            );
            if (standingContainer) renderAccountStanding(standingContainer);
        } else {
            submitBtn.disabled = false;
            errorDisplay.textContent = ui('appeal.submitFailed');
            errorDisplay.style.display = 'block';
        }
    };
}

async function renderAccountStanding(container) {
    container.innerHTML = '';

    const discordCard = document.createElement('div');
    discordCard.className = 'rovalra-account-standing-card';
    discordCard.style.cssText =
        'background-color: var(--rovalra-container-background-color); border-radius: 12px; padding: 24px; display: flex; flex-direction: column; gap: 24px;';
    container.appendChild(discordCard);

    // Initial instant render assuming good standing
    discordCard.innerHTML = DOMPurify.sanitize(
        `
        <div style="display: flex; align-items: flex-start; gap: 20px;">
            <div class="standing-status-icon-bg" style="width: 48px; height: 48px; border-radius: 50%; background-color: #23a55a; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: background-color 0.3s;">
                <icon size="large" style="transform: translate(1px, 1px)">check-large</icon>
            </div>
            <div style="flex: 1;">
                <h3 class="standing-status-title" style="margin: 0 0 8px 0; font-size: 18px; color: var(--rovalra-main-text-color);">${ui('standing.goodTitle')}</h3>
                <p class="standing-status-desc" style="margin: 0; font-size: 14px; color: var(--rovalra-secondary-text-color); line-height: 1.5;">${ui('standing.goodDescription')}</p>
            </div>
        </div>
        <div style="padding: 20px 10px 40px 10px; border-radius: 8px; margin-top: 10px;">
            <div style="height: 12px; background: rgba(128,128,128,0.2); border-radius: 6px; position: relative; margin-bottom: 25px;">
                <div class="standing-status-fill" style="position: absolute; left: 0; top: 0; height: 100%; width: 0%; background: #23a55a; border-radius: 6px; transition: width 0.5s ease, background-color 0.3s;"></div>
                ${ACCOUNT_STANDING_LEVELS.map((level, index) => {
                    const leftPos =
                        (index / (ACCOUNT_STANDING_LEVELS.length - 1)) * 100;
                    return `
                        <div class="standing-status-dot" data-index="${index}" style="position: absolute; left: ${leftPos}%; top: 50%; transform: translate(-50%, -50%); width: 20px; height: 20px; border-radius: 50%; background: ${index === 0 ? level.color : '#4f545c'}; border: 4px solid var(--rovalra-container-background-color); z-index: 2; transition: background 0.3s;"></div>
                        <div class="standing-status-label" data-index="${index}" style="font-size: 12px; font-weight: 600; color: ${index === 0 ? 'var(--rovalra-main-text-color)' : 'var(--rovalra-secondary-text-color)'}; opacity: ${index === 0 ? '1' : '0.5'}; text-align: center; width: 60px; margin-left: -30px; position: absolute; left: ${leftPos}%; margin-top: 15px; transition: color 0.3s, opacity 0.3s;">${ui(level.labelKey)}</div>
                    `;
                }).join('')}
            </div>
        </div>
        <div class="standing-policy-anchor"></div>
        <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--rovalra-border-color); font-size: 12px; color: var(--rovalra-secondary-text-color); line-height: 1.5;">
            <div style="font-weight: 600; font-size: 14px; margin-bottom: 8px; color: var(--rovalra-secondary-text-color);">${ui('standing.policyTitle')}</div>
            ${ui('standing.policyDescription', { termsLink: '<a href="https://www.rovalra.com/tou/" target="_blank" style="color: inherit; text-decoration: underline;">RoValra Terms of Service</a>' })}
        </div>
    `,
        { ...CUSTOM_ADDED_TAGS },
    );

    if (standingCache) {
        updateAccountStandingUI(
            discordCard,
            standingCache,
            ACCOUNT_STANDING_LEVELS,
        );
        return;
    }

    try {
        const response = await callRobloxApi({
            subdomain: 'apis',
            endpoint: '/v1/auth/moderation/status',
            method: 'GET',
            isRovalraApi: true,
        });

        if (!response.ok) throw new Error('Failed to fetch status');
        const data = await response.json();
        standingCache = data;
        updateAccountStandingUI(discordCard, data, ACCOUNT_STANDING_LEVELS);
    } catch (err) {
        console.error('RoValra: Failed to load standing data', err);
    }
}

function updateAccountStandingUI(discordCard, data, levels) {
    const activeModeration = getActiveModeration(data);
    const currentStatus = activeModeration?.moderation_status ?? 0;
    const isGoodStanding = currentStatus === 0;
    const isTemporary = Boolean(activeModeration?.moderation_expires_at);

    const iconBg = discordCard.querySelector('.standing-status-icon-bg');
    const iconEl = iconBg.querySelector('icon');
    const statusTitle = discordCard.querySelector('.standing-status-title');
    const statusDesc = discordCard.querySelector('.standing-status-desc');
    const fill = discordCard.querySelector('.standing-status-fill');
    const dots = discordCard.querySelectorAll('.standing-status-dot');
    const labels = discordCard.querySelectorAll('.standing-status-label');
    const policyAnchor = discordCard.querySelector('.standing-policy-anchor');

    discordCard
        .querySelectorAll('.standing-dynamic-section')
        .forEach((section) => section.remove());

    if (isGoodStanding) {
        iconBg.style.backgroundColor = '#23a55a';
        ChangeIcon(iconEl, { icon: 'check-large' });
        statusTitle.textContent = ui('standing.goodTitle');
        statusDesc.textContent = ui('standing.goodDescription');
    }

    if (!isGoodStanding) {
        iconBg.style.backgroundColor = '#f23f43';
        ChangeIcon(iconEl, { icon: 'x' });
        statusTitle.textContent = isTemporary
            ? ui('standing.temporaryTitle')
            : ui('standing.violationTitle');
        statusDesc.textContent = ui('standing.statusDescription', {
            status: getModerationStatusLabel(currentStatus),
        });
    }

    fill.style.width = `${(currentStatus / (levels.length - 1)) * 100}%`;
    fill.style.backgroundColor = levels[currentStatus]?.color || '#808080';

    dots.forEach((dot, index) => {
        dot.style.background =
            index <= currentStatus ? levels[index].color : '#4f545c';
    });

    labels.forEach((label, index) => {
        const isCurrent = index === currentStatus;
        label.style.color = isCurrent
            ? 'var(--rovalra-main-text-color)'
            : 'var(--rovalra-secondary-text-color)';
        label.style.opacity = isCurrent ? '1' : '0.5';
    });

    if (!isGoodStanding) {
        const reason = activeModeration.moderation_reason;
        const modContent = activeModeration.moderated_content_history || [];

        const automatedHtml = activeModeration.automated
            ? `<div style="display: inline-block; margin-top: 8px; padding: 2px 6px; background: #0084ff; color: white; border-radius: 4px; font-size: 12px; font-weight: 600;">${ui('standing.automatedAction')}</div>`
            : `<div style="display: inline-block; margin-top: 8px; padding: 2px 6px; background: rgba(128, 128, 128, 0.2); color: var(--rovalra-secondary-text-color); border-radius: 4px; font-size: 12px; font-weight: 600;">${ui('standing.manualReview')}</div>`;

        const disabledFeatures =
            (typeof reason === 'object' && reason?.disabled_features) || [];

        const disabledFeaturesHtml =
            disabledFeatures.length > 0
                ? `<div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid var(--rovalra-border-color);">
                <div style="color: #f23f43; font-weight: 600; font-size: 13px; margin-bottom: 8px;">${ui('standing.disabledFeatures')}</div>
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    ${disabledFeatures
                        .map(
                            (feature) =>
                                `<div style="background: rgba(242, 63, 67, 0.1); padding: 4px 10px; border-radius: 6px; color: #f23f43; font-size: 11px; font-weight: 600; text-transform: capitalize;">${feature}</div>`,
                        )
                        .join('')}
                </div>
            </div>`
                : '';

        const modContentHtml =
            modContent.length > 0
                ? `<div style="margin-top: 15px; padding-top: 10px; border-top: 1px solid var(--rovalra-border-color);">
                <div style="color: #f23f43; font-weight: 600; font-size: 13px; margin-bottom: 8px;">${ui('standing.moderatedContent')}</div>
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    ${modContent
                        .map(
                            (item) => `
                        <div style="background: rgba(0,0,0,0.1); padding: 8px; border-radius: 8px;">
                            <div style="font-weight: 600; color: var(--rovalra-secondary-text-color); font-size: 12px; margin-bottom: 4px;">${item.config_key}</div>
                            <div style="font-size: 13px; color: var(--rovalra-main-text-color); word-break: break-all;">${item.content_value}</div>
                        </div>
                    `,
                        )
                        .join('')}
                </div>
            </div>`
                : '';

        const reasonHtml = document.createElement('div');
        reasonHtml.className = 'standing-dynamic-section';
        const violationColor = levels[currentStatus]?.color || '#f23f43';
        reasonHtml.style.cssText =
            'margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--rovalra-border-color);';
        reasonHtml.innerHTML = DOMPurify.sanitize(`
            <div style="font-size: 14px; font-weight: 600; color: var(--rovalra-secondary-text-color); margin-bottom: 8px;">${ui('standing.violationDetails')}</div>
            <div style="background: rgba(0,0,0,0.05); padding: 15px; border-radius: 8px; border-left: 4px solid ${violationColor};">
                <div style="font-weight: 600; color: var(--rovalra-main-text-color); margin-bottom: 4px;">${typeof reason === 'string' ? reason : reason?.title || ui('standing.unknownReason')}</div>
                ${reason?.description ? `<div style="font-size: 13px; color: var(--rovalra-secondary-text-color);">${reason.description}</div>` : ''}
                ${automatedHtml}
                ${disabledFeaturesHtml}
                ${modContentHtml}
                <div style="margin-top: 10px; font-size: 11px; opacity: 0.7;" class="standing-mod-date">${ui('standing.moderated')}: </div>
                ${
                    isTemporary
                        ? `<div style="margin-top: 6px; font-size: 11px; opacity: 0.85;" class="standing-expiry-date">${ui('standing.temporaryExpires')}: </div>`
                        : ''
                }
            </div>
        `);
        const dateContainer = reasonHtml.querySelector('.standing-mod-date');
        if (activeModeration.moderated_at)
            dateContainer.appendChild(
                createInteractiveTimestamp(activeModeration.moderated_at),
            );
        const expiryContainer = reasonHtml.querySelector(
            '.standing-expiry-date',
        );
        if (expiryContainer && activeModeration.moderation_expires_at) {
            expiryContainer.appendChild(
                createInteractiveTimestamp(
                    activeModeration.moderation_expires_at,
                ),
            );
        }
        discordCard.insertBefore(reasonHtml, policyAnchor);

        if (
            data.appeal &&
            data.appeal.appeal_status !== null &&
            data.appeal.appeal_status !== 0
        ) {
            const statusColors = ['#808080', '#f0b232', '#f23f43', '#23a55a'];
            const statusColor =
                statusColors[data.appeal.appeal_status] ||
                'var(--rovalra-secondary-text-color)';

            const appealSection = document.createElement('div');
            appealSection.className = 'standing-dynamic-section';
            appealSection.style.cssText = `padding: 15px; background: rgba(0,0,0,0.05); border-radius: 8px; border-left: 4px solid ${statusColor};`;
            appealSection.innerHTML = DOMPurify.sanitize(`
                <div style="font-size: 14px; font-weight: 600; color: var(--rovalra-secondary-text-color); margin-bottom: 8px;">${ui('standing.appealCase')}</div>
                <div style="font-size: 14px; color: var(--rovalra-main-text-color); margin-bottom: 12px;">${ui('standing.status')}: <strong style="color: ${statusColor};">${ui(APPEAL_STATUSES[data.appeal.appeal_status])}</strong></div>

                <div style="margin-bottom: 10px;">
                    <div style="font-size: 13px; font-weight: 600; color: var(--rovalra-secondary-text-color); margin-bottom: 2px;">${ui('standing.yourMessage')}</div>
                    <div style="font-size: 13px; color: var(--rovalra-main-text-color); opacity: 0.9;">${data.appeal.appeal_message || ui('common.notAvailable')}</div>
                </div>

                <div style="font-size: 13px; font-weight: 600; color: var(--rovalra-secondary-text-color); margin-bottom: 2px;">${ui('standing.response')}</div>
                <div style="font-size: 13px; color: var(--rovalra-secondary-text-color);">${data.appeal.appeal_response || ui('standing.reviewingAppeal')}</div>
            `);
            discordCard.insertBefore(appealSection, policyAnchor);
        }

        if (data.appeal?.appeal_status === 0) {
            const btn = document.createElement('button');
            btn.className = 'btn-secondary-md';
            btn.classList.add('standing-dynamic-section');
            btn.textContent = ui('standing.appealDecision');
            btn.style.marginTop = '20px';
            btn.style.width = '100%';
            btn.onclick = () =>
                openAppealOverlay(async (msg) => {
                    try {
                        const res = await callRobloxApi({
                            subdomain: 'apis',
                            endpoint: '/v1/auth/moderation/appeal',
                            method: 'POST',
                            isRovalraApi: true,
                            body: { message: msg },
                        });
                        return res.ok;
                    } catch (e) {
                        return false;
                    }
                });
            discordCard.insertBefore(btn, policyAnchor);
        }
    }
}

function flattenBorders(borderCategories) {
    const flat = [];
    for (const category of borderCategories) {
        if (category.value === 'none') {
            flat.push(category);
            continue;
        }
        if (category.variants) {
            for (const variant of category.variants) {
                flat.push({
                    value: variant.value,
                    label: variant.label,
                    link: variant.link,
                    gamepassId: variant.gamepassId,
                    artistId: variant.artistId,
                    categoryLabel: category.label,
                    isAnimated: false,
                });
                if (variant.animated) {
                    for (const anim of variant.animated) {
                        flat.push({
                            value: anim.value,
                            label: anim.label,
                            link: anim.link,
                            categoryLabel: category.label,
                            isAnimated: true,
                            parentValue: variant.value,
                        });
                    }
                }
            }
        }
    }
    return flat;
}

function findBorderItem(categories, value) {
    if (!value || value === 'none') return null;
    for (const category of categories) {
        if (category.value === value) return category;
        if (category.variants) {
            for (const variant of category.variants) {
                if (variant.value === value) return variant;
                if (variant.animated) {
                    for (const anim of variant.animated) {
                        if (anim.value === value) return anim;
                    }
                }
            }
        }
    }
    return null;
}

function isNewBorderCategory(category) {
    return category?.new === true;
}

async function renderStoreBorders(container) {
    container.innerHTML = '';
    const skeleton = document.createDocumentFragment();

    const previewShimmer = document.createElement('div');
    previewShimmer.style.cssText =
        'display: flex; flex-direction: column; align-items: center; padding: 20px; background: var(--rovalra-container-background-color); border-radius: 12px; margin-bottom: 20px;';
    previewShimmer.innerHTML = `
        <div class="shimmer" style="width: 180px; height: 12px; margin-bottom: 10px; border-radius: 4px;"></div>
        <div class="setting-label-divider" style="width: 100%; margin-bottom: 10px;"></div>
        <div class="shimmer" style="width: 110px; height: 110px; border-radius: 50%; margin: 25px 0;"></div>
    `;
    skeleton.appendChild(previewShimmer);

    const noneShimmer = document.createElement('div');
    noneShimmer.style.cssText =
        'display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: var(--rovalra-container-background-color); border-radius: 12px; margin-bottom: 16px; opacity: 0.6;';
    noneShimmer.innerHTML = `
        <div class="shimmer" style="width: 48px; height: 48px; border-radius: 50%; flex-shrink: 0;"></div>
        <div class="shimmer" style="width: 80px; height: 14px; border-radius: 4px;"></div>
    `;
    skeleton.appendChild(noneShimmer);

    for (let i = 0; i < 4; i++) {
        const header = document.createElement('div');
        header.className = 'shimmer';
        header.style.cssText =
            'width: 130px; height: 18px; margin: 20px 0 10px 0; border-radius: 4px;';
        skeleton.appendChild(header);

        const grid = document.createElement('div');
        grid.style.cssText =
            'display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-bottom: 10px;';

        for (let j = 0; j < 2; j++) {
            const card = document.createElement('div');
            card.style.cssText =
                'display: flex; flex-direction: column; padding: 12px; background: var(--rovalra-container-background-color); border-radius: 12px; gap: 12px; opacity: 0.8;';
            card.innerHTML = `
                <div style="display: flex; justify-content: center; gap: 15px;">
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
                        <div class="shimmer" style="width: 100px; height: 100px; border-radius: 50%;"></div>
                        <div class="shimmer" style="width: 40px; height: 8px; border-radius: 2px;"></div>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
                        <div class="shimmer" style="width: 100px; height: 100px; border-radius: 50%;"></div>
                        <div class="shimmer" style="width: 40px; height: 8px; border-radius: 2px;"></div>
                    </div>
                </div>
                <div class="shimmer" style="width: 50%; height: 12px; align-self: center; border-radius: 4px;"></div>
                <div class="shimmer" style="width: 25%; height: 10px; align-self: center; border-radius: 4px;"></div>
                <div class="shimmer" style="width: 100px; height: 16px; align-self: center; border-radius: 20px; margin-top: 5px;"></div>
            `;
            grid.appendChild(card);
        }
        skeleton.appendChild(grid);
    }

    container.appendChild(skeleton);

    try {
        const borderCategories = await getBorders();
        const ownedData = await getOwnedBorders();
        if (!borderCategories || borderCategories.length === 0) {
            container.innerHTML = `<p style="color: var(--rovalra-secondary-text-color);">${ui('border.noBorders')}</p>`;
            return;
        }

        const userId = await getAuthenticatedUserId();

        let currentBorderValue = 'none';
        if (userId) {
            const userSettings = await getUserSettings(userId).catch(
                () => null,
            );
            if (userSettings?.border && userSettings.border !== 'none') {
                const apiBorderItem = findInBorders(
                    borderCategories,
                    userSettings.border,
                    'link',
                );
                currentBorderValue = apiBorderItem
                    ? apiBorderItem.value
                    : 'none';
            }
        }

        let authedUserData = null;
        if (userId) {
            const [displayRes, thumbnails] = await Promise.all([
                getUserDisplayName
                    ? await getUserDisplayName(userId)
                    : ui('common.user'),
                getBatchThumbnails([userId], 'AvatarHeadshot', '150x150'),
            ]);
            authedUserData = {
                displayName:
                    typeof displayRes === 'string'
                        ? displayRes
                        : displayRes || ui('common.user'),
                thumbData: thumbnails[0] || { state: 'Error' },
                userId,
                profileHref: getUserProfileHref(userId),
            };
        }

        const allBordersFlat = flattenBorders(borderCategories);

        container.innerHTML = '';

        const previewWrapper = document.createElement('div');
        previewWrapper.style.cssText =
            'display: flex; flex-direction: column; align-items: center; padding: 20px; background: var(--rovalra-container-background-color); border-radius: 12px; margin-bottom: 20px;';
        previewWrapper.innerHTML = `
            <div style="font-weight: 700; font-size: 12px; text-transform: uppercase; margin-bottom: 10px; color: var(--rovalra-secondary-text-color);">${ui('border.currentPreview')}</div>
            <div class="setting-label-divider" style="width: 100%; margin-bottom: 10px;"></div>
            <div id="rovalra-store-preview-holder"></div>
        `;
        container.appendChild(previewWrapper);

        const previewHolder = previewWrapper.querySelector(
            '#rovalra-store-preview-holder',
        );
        if (authedUserData) {
            const card = createUserCard({
                displayName: authedUserData.displayName,
                username: '',
                thumbData: authedUserData.thumbData,
                href: authedUserData.profileHref,
                presenceInfo: 1,
                hidePresence: true,
            });
            card.dataset.rovalraBorderApplied = 'true';
            card.style.transform = 'scale(1.2)';
            card.style.margin = '25px 0';
            card.style.pointerEvents = 'none';
            previewHolder.appendChild(card);

            if (currentBorderValue !== 'none') {
                const currentBorder = findBorderItem(
                    borderCategories,
                    currentBorderValue,
                );
                if (currentBorder && currentBorder.link) {
                    const avatarEl = card.querySelector(
                        '.avatar.avatar-card-fullbody',
                    );
                    if (avatarEl) {
                        applyBorderToContainer(
                            avatarEl,
                            currentBorder.link,
                            true,
                        );
                    }
                }
            }
        } else {
            previewHolder.innerHTML = `<p style="color: var(--rovalra-secondary-text-color);">${ui('border.signInPreview')}</p>`;
        }

        const visibleCategories = borderCategories.filter(
            (category) => category.value !== 'none' && category.variants,
        );
        const storeSections = [];
        const emptyTabMessage = document.createElement('p');
        emptyTabMessage.style.cssText =
            'color: var(--rovalra-secondary-text-color); margin: 16px 0 0 0;';
        emptyTabMessage.textContent = ui('border.noBordersInTab');
        emptyTabMessage.hidden = true;

        const setStoreTab = (tab) => {
            let visibleCount = 0;
            for (const section of storeSections) {
                const isVisible =
                    tab === 'all' ||
                    (tab === 'new' && section.isNew) ||
                    tab === section.categoryValue;

                section.header.style.display = isVisible ? '' : 'none';
                section.grid.style.display = isVisible ? 'grid' : 'none';
                if (isVisible) visibleCount += 1;
            }
            emptyTabMessage.hidden = visibleCount > 0;
        };

        const tabControls = document.createElement('div');
        tabControls.style.cssText =
            'display: flex; justify-content: flex-start; margin: 0 0 16px 0; overflow-x: auto; max-width: 100%;';
        const storeTabs = createPillToggle({
            options: [
                { text: ui('store.all'), value: 'all' },
                { text: ui('store.new'), value: 'new' },
                ...visibleCategories.map((category) => ({
                    text: category.label,
                    value: category.value,
                })),
            ],
            initialValue: 'all',
            onChange: setStoreTab,
        });
        storeTabs.style.flexWrap = 'wrap';
        storeTabs.style.maxWidth = '100%';
        tabControls.appendChild(storeTabs);
        container.append(tabControls, emptyTabMessage);

        for (const category of visibleCategories) {
            const categoryIsNew = isNewBorderCategory(category);

            const categoryHeader = document.createElement('h3');
            categoryHeader.style.cssText =
                'color: var(--rovalra-main-text-color); font-size: 16px; margin: 20px 0 10px 0; padding-bottom: 8px; border-bottom: 1px solid var(--rovalra-border-color);';
            categoryHeader.textContent = category.label;
            container.appendChild(categoryHeader);

            const variantsGrid = document.createElement('div');
            variantsGrid.style.cssText =
                'display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; margin-bottom: 10px; align-items: flex-start;';
            container.appendChild(variantsGrid);
            storeSections.push({
                categoryValue: category.value,
                isNew: categoryIsNew,
                header: categoryHeader,
                grid: variantsGrid,
            });

            const tier = getCurrentUserTierSync();

            for (const variant of category.variants) {
                const visibleLoaders = [];
                const hasAnimated =
                    variant.animated && variant.animated.length > 0;
                const isStaticSelected = currentBorderValue === variant.value;
                const isAnimatedSelected =
                    hasAnimated &&
                    variant.animated.some(
                        (a) => a.value === currentBorderValue,
                    );
                const variantIsOwned = isBorderOwned({
                    value: variant.value,
                    gamepassId: variant.gamepassId,
                    ownedData,
                    tier,
                });

                const variantCard = document.createElement('div');
                variantCard.setAttribute('data-border-card', '');
                variantCard.style.cssText = `display: flex; flex-direction: column; padding: 12px; background: var(--rovalra-container-background-color); border-radius: 12px; border: 2px solid transparent;`;

                const previewRow = document.createElement('div');
                previewRow.style.cssText =
                    'display: flex; align-items: center; justify-content: center; gap: 15px; margin-bottom: 8px;';

                const staticContainer = document.createElement('div');
                staticContainer.setAttribute(
                    'data-variant-value',
                    variant.value,
                );
                staticContainer.style.cssText =
                    'display: flex; flex-direction: column; align-items: center; flex: 1; border: 1.5px solid transparent; border-radius: 10px; padding: 6px;';

                const staticCard = createUserCard({
                    displayName:
                        authedUserData?.displayName || ui('common.user'),
                    username: '',
                    thumbData: authedUserData?.thumbData || { state: 'Error' },
                    href: authedUserData?.profileHref || '',
                    presenceInfo: 1,
                    hidePresence: true,
                });
                staticCard.dataset.rovalraBorderApplied = 'true';
                staticCard.style.pointerEvents = 'none';
                staticCard.style.transform = 'scale(1.1)';
                staticCard.style.margin = '5px 0';
                staticCard
                    .querySelector(
                        '.user-card-labels, .user-card-labels-no-username',
                    )
                    ?.remove();

                const staticAvatarEl = staticCard.querySelector(
                    '.avatar.avatar-card-fullbody',
                );
                if (staticAvatarEl) {
                    visibleLoaders.push(() =>
                        applyBorderToContainer(
                            staticAvatarEl,
                            variant.link,
                            true,
                        ),
                    );
                }

                const staticLabel = document.createElement('div');
                staticLabel.style.cssText =
                    'font-size: 11px; color: var(--rovalra-secondary-text-color); text-align: center; white-space: nowrap; margin-top: 5px; font-weight: 700;';
                staticLabel.textContent = ui('store.static');
                staticContainer.append(staticCard, staticLabel);

                const staticEquipBtn = createEquipButton(
                    variant,
                    hasAnimated ? variant.animated[0] : null,
                    variantIsOwned,
                    isStaticSelected,
                    hasAnimated,
                    container,
                    previewHolder,
                    authedUserData,
                );
                staticContainer.appendChild(staticEquipBtn);

                previewRow.appendChild(staticContainer);

                if (hasAnimated) {
                    const animVariant = variant.animated[0];
                    const animContainer = document.createElement('div');
                    animContainer.setAttribute(
                        'data-variant-value',
                        animVariant.value,
                    );

                    animContainer.style.cssText =
                        'display: flex; flex-direction: column; align-items: center; flex: 1; border: 1.5px solid transparent; border-radius: 10px; padding: 6px;';

                    const animCard = createUserCard({
                        displayName:
                            authedUserData?.displayName || ui('common.user'),
                        username: '',
                        thumbData: authedUserData?.thumbData || {
                            state: 'Error',
                        },
                        href: authedUserData?.profileHref || '',
                        presenceInfo: 1,
                        hidePresence: true,
                    });
                    animCard.dataset.rovalraBorderApplied = 'true';
                    animCard.style.pointerEvents = 'none';
                    animCard.style.transform = 'scale(1.1)';
                    animCard.style.margin = '5px 0';
                    animCard
                        .querySelector(
                            '.user-card-labels, .user-card-labels-no-username',
                        )
                        ?.remove();

                    const animAvatarEl = animCard.querySelector(
                        '.avatar.avatar-card-fullbody',
                    );
                    if (animAvatarEl) {
                        visibleLoaders.push(() =>
                            applyBorderToContainer(
                                animAvatarEl,
                                animVariant.link,
                                true,
                            ),
                        );
                    }

                    const animLabel = document.createElement('div');
                    animLabel.style.cssText =
                        'font-size: 11px; color: var(--rovalra-secondary-text-color); text-align: center; white-space: nowrap; margin-top: 5px; font-weight: 700;';
                    animLabel.textContent = ui('store.animated');
                    animContainer.append(animCard, animLabel);

                    const animIsOwned = isBorderOwned({
                        value: animVariant.value,
                        gamepassId: variant.gamepassId,
                        ownedData,
                        tier,
                    });

                    const animEquipBtn = createEquipButton(
                        animVariant,
                        variant,
                        animIsOwned,
                        isAnimatedSelected,
                        true,
                        container,
                        previewHolder,
                        authedUserData,
                    );
                    animContainer.appendChild(animEquipBtn);

                    previewRow.appendChild(animContainer);
                }

                const variantLabel = document.createElement('div');
                variantLabel.style.cssText =
                    'color: var(--rovalra-main-text-color); font-weight: 600; font-size: 13px; text-align: center; margin-bottom: 4px;';
                variantLabel.textContent = variant.label;

                const priceLabel = document.createElement('div');
                if (hasBorderGamepassId(variant.gamepassId)) {
                    priceLabel.style.cssText =
                        'font-size: 12px; font-weight: 600; color: var(--rovalra-secondary-text-color); display: flex; align-items: center; justify-content: center; gap: 4px; margin-bottom: 4px;';

                    visibleLoaders.push(() => {
                        getGamePassPrice(variant.gamepassId).then((price) => {
                            if (price !== null && price !== undefined) {
                                const priceValue = price.toLocaleString();
                                if (variantIsOwned) {
                                    priceLabel.innerHTML = `
                                        <span style="text-decoration: line-through; opacity: 0.6; display: flex; align-items: center; gap: 2px;">
                                            <span class="icon-robux-16x16"></span>${priceValue}
                                        </span>
                                        <span class="rovalra-free-label" style="color: var(--rovalra-main-text-color); margin-left: 4px; cursor: help; font-size: 14px;">${tier >= 3 ? ui('store.free') : ui('store.owned')}</span>
                                    `; //Verified
                                    const freeLabel = priceLabel.querySelector(
                                        '.rovalra-free-label',
                                    );
                                    if (freeLabel) {
                                        addTooltip(
                                            freeLabel,
                                            tier >= 3
                                                ? ui('border.freeTier3Tooltip')
                                                : ui('border.ownedTooltip'),
                                            {
                                                position: 'top',
                                            },
                                        );
                                    }
                                } else {
                                    priceLabel.innerHTML = `<span class="icon-robux-16x16"></span>${priceValue}`; // Verified
                                }
                            }
                        });
                    });
                } else {
                    priceLabel.className = 'rovalra-free-label';
                    priceLabel.textContent = ui('store.free');
                    priceLabel.style.width = '100%';
                    priceLabel.style.textAlign = 'center';
                    addTooltip(priceLabel, ui('border.freeTooltip'), {
                        position: 'top',
                    });
                }

                if (variant.artistId) {
                    variantCard.appendChild(
                        createArtistCreditSection(variant.artistId),
                    );
                }

                variantCard.append(previewRow, variantLabel, priceLabel);
                variantsGrid.appendChild(variantCard);

                const intersection = observeIntersection(
                    variantCard,
                    (entry) => {
                        if (!entry.isIntersecting) return;

                        intersection.unobserve();
                        for (const load of visibleLoaders) load();
                    },
                    { threshold: 0.01 },
                );
            }
        }
        setStoreTab('all');
    } catch (error) {
        console.error('RoValra: Failed to render store borders', error);
        container.innerHTML = `<p style="color: var(--rovalra-secondary-text-color);">${ui('border.loadFailed')}</p>`;
    }
}

function setupStoreSectionTabs(contentContainer, onSectionShown) {
    const tabHolder = contentContainer.querySelector(
        '#rovalra-store-section-tabs',
    );
    if (!tabHolder || tabHolder.childElementCount > 0) return;

    const sections = new Map(
        [...contentContainer.querySelectorAll('[data-store-section]')].map(
            (section) => [section.dataset.storeSection, section],
        ),
    );
    if (sections.size < 2) return;

    const showSection = (value) => {
        for (const [name, section] of sections) {
            section.hidden = name !== value;
        }
        onSectionShown?.(value);
    };

    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    const initialValue = sections.has(requestedTab) ? requestedTab : 'frames';

    const tabs = createPillToggle({
        options: [
            { text: ts('profileFrame.tabFrames'), value: 'frames' },
            { text: ts('profileFrame.tabBorders'), value: 'borders' },
            { text: ts('settings.tabs.donatorPerks'), value: 'donatorPerks' },
        ],
        initialValue,
        onChange: showSection,
    });
    tabs.style.flexWrap = 'wrap';
    tabs.style.maxWidth = '100%';
    tabHolder.appendChild(tabs);
    showSection(initialValue);
}

// Stands in for the profile banner, which is wide with the avatar in the middle.
// The preview has to match that shape or frames read wrong in the store.
function createFrameHolderPreview(thumbData, { width = null } = {}) {
    const holder = document.createElement('div');
    holder.className = 'rovalra-profile-frame-preview';
    if (width) holder.style.maxWidth = `${width}px`;

    const scene = document.createElement('div');
    scene.className = 'rovalra-profile-frame-preview-scene';

    if (thumbData?.imageUrl) {
        const img = document.createElement('img');
        img.src = thumbData.imageUrl;
        img.alt = '';
        img.decoding = 'async';
        scene.appendChild(img);
    }

    holder.appendChild(scene);

    return holder;
}

function clearFramePreview(holder) {
    if (!holder) return;

    for (const frame of holder.querySelectorAll('.rovalra-profile-frame')) {
        frame.remove();
    }
    delete holder.dataset.rovalraFrameLoading;
    delete holder.dataset.rovalraIntendedFrame;
}

async function saveEquippedFrame(link) {
    const value = link || 'none';

    await handleSaveSettings('profileFrameChoice', value).catch(() => {});

    document.dispatchEvent(
        new CustomEvent('rovalra:syncProfileFrame', {
            detail: { frameUrl: value },
        }),
    );

    try {
        await updateUserSettingViaApi('berts', link || '', {
            throwOnError: true,
            suppressErrorLog: true,
        });
        return true;
    } catch {
        return false;
    }
}

function updateFrameStoreUI(container, selectedValue) {
    for (const button of container.querySelectorAll('[data-frame-equip-btn]')) {
        const isSelected =
            button.dataset.frameEquipBtn === selectedValue &&
            selectedValue !== 'none';
        const isOwned = button.dataset.frameOwned === 'true';

        let text;
        let tooltip;
        if (isSelected) {
            text = ts('profileFrame.equipped');
            tooltip = ts('profileFrame.unequipTooltip');
        } else if (isOwned) {
            text = ts('profileFrame.equip');
            tooltip = ts('profileFrame.equipTooltip');
        } else {
            text = ts('profileFrame.buy');
            tooltip = ts('profileFrame.buyTooltip');
        }

        const contentSpan = button.querySelector('span');
        if (contentSpan) {
            contentSpan.textContent = text;
        } else {
            button.textContent = text;
        }
        if (button.getAttribute('title')) {
            button.setAttribute('title', tooltip);
        }
    }

    const unequipButton = container.querySelector('[data-frame-unequip-btn]');
    if (unequipButton) {
        const hasFrame = selectedValue !== 'none';
        unequipButton.style.opacity = hasFrame ? '1' : '0.5';
        unequipButton.style.cursor = hasFrame ? 'pointer' : 'not-allowed';
    }
}

async function selectStoreFrame(frame, container, previewHolder) {
    const link = frame ? frame.link : null;

    clearFramePreview(previewHolder);
    if (link) applyFrameToHolder(previewHolder, link);

    updateFrameStoreUI(container, frame ? frame.value : 'none');

    const synced = await saveEquippedFrame(link);
    const localNotice = container.querySelector('[data-frame-local-notice]');
    if (localNotice) localNotice.hidden = synced;
}

function createFrameEquipButton({
    frame,
    isOwned,
    isSelected,
    container,
    previewHolder,
    authedUserData,
}) {
    const btnContainer = document.createElement('div');
    btnContainer.style.cssText =
        'margin-top: 8px; width: 100%; display: flex; justify-content: center; gap: 6px;';

    const text = isSelected
        ? ts('profileFrame.equipped')
        : isOwned
          ? ts('profileFrame.equip')
          : ts('profileFrame.buy');
    const tooltip = isSelected
        ? ts('profileFrame.unequipTooltip')
        : isOwned
          ? ts('profileFrame.equipTooltip')
          : ts('profileFrame.buyTooltip');

    const pill = createPill(text, tooltip, { isButton: true });
    pill.dataset.frameEquipBtn = frame.value;
    pill.dataset.frameOwned = isOwned ? 'true' : 'false';
    pill.style.cssText =
        'flex: 1; justify-content: center; font-size: 12px; font-weight: 700;';

    pill.onclick = (event) => {
        event.stopPropagation();

        const currentText = pill.textContent.trim();
        if (currentText === ts('profileFrame.equipped')) {
            selectStoreFrame(null, container, previewHolder);
        } else if (currentText === ts('profileFrame.equip')) {
            selectStoreFrame(frame, container, previewHolder);
        } else {
            openFrameOverlay(frame, authedUserData, container, previewHolder);
        }
    };

    btnContainer.appendChild(pill);

    if (authedUserData?.userId) {
        const previewPill = createPill(
            ts('profileFrame.preview'),
            ts('profileFrame.previewTooltip'),
            { isButton: true },
        );
        previewPill.classList.add('rovalra-frame-store-preview-pill');
        previewPill.onclick = (event) => {
            event.stopPropagation();
            startFramePreview(frame, authedUserData.userId);
        };
        btnContainer.appendChild(previewPill);
    }

    return btnContainer;
}

async function openFrameOverlay(
    frame,
    authedUserData,
    container,
    previewHolder,
) {
    const ownedData = await getOwnedBorders();
    const isOwned = isFrameOwned({ frame, ownedData });

    const body = document.createElement('div');
    body.style.cssText =
        'display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 10px;';

    const preview = createFrameHolderPreview(authedUserData?.thumbData, {
        width: 360,
    });
    applyFrameToHolder(preview, frame.link);

    const infoWrapper = document.createElement('div');
    infoWrapper.style.cssText =
        'display: flex; flex-direction: column; align-items: center; gap: 8px; width: 100%;';

    const nameLabel = document.createElement('div');
    nameLabel.style.cssText =
        'font-size: 18px; font-weight: 800; color: var(--rovalra-main-text-color); text-align: center;';
    nameLabel.textContent = frame.label;
    infoWrapper.appendChild(nameLabel);

    if (!frame.isFree) {
        const priceLabel = document.createElement('div');
        priceLabel.style.cssText =
            'font-size: 14px; font-weight: 600; color: var(--rovalra-secondary-text-color); display: flex; align-items: center; gap: 4px;';

        getFrameAssetDetails(frame).then((details) => {
            const price = getFrameAssetPrice(frame, details);
            if (price === null) {
                priceLabel.textContent = ts('profileFrame.viewItem');
                return;
            }

            const priceValue = price.toLocaleString();
            if (!isOwned) {
                priceLabel.innerHTML = `<span class="icon-robux-16x16"></span>${priceValue}`; //Verified
                return;
            }

            priceLabel.innerHTML = `
                <span style="text-decoration: line-through; opacity: 0.6; display: flex; align-items: center; gap: 2px;">
                    <span class="icon-robux-16x16"></span>${priceValue}
                </span>
                <span class="rovalra-free-label" style="color: var(--rovalra-main-text-color); margin-left: 4px; cursor: help; font-size: 16px;">${ts('profileFrame.owned')}</span>
            `; //Verified
            const freeLabel = priceLabel.querySelector('.rovalra-free-label');
            if (freeLabel) {
                addTooltip(freeLabel, ts('profileFrame.ownedTooltip'), {
                    position: 'top',
                });
            }
        });
        infoWrapper.appendChild(priceLabel);
    } else {
        const freeLabel = document.createElement('div');
        freeLabel.className = 'rovalra-free-label';
        freeLabel.textContent = ts('profileFrame.free');
        addTooltip(freeLabel, ts('profileFrame.freeTooltip'), {
            position: 'top',
        });
        infoWrapper.appendChild(freeLabel);
    }

    if (frame.artistId) {
        infoWrapper.appendChild(createArtistCreditSection(frame.artistId));
    }

    body.append(preview, infoWrapper);

    const actionBtn = document.createElement('button');
    actionBtn.className = 'btn-cta-md btn-min-width';
    actionBtn.style.width = '100%';

    if (isOwned) {
        actionBtn.textContent = `${ts('profileFrame.equip')} ${frame.label}`;
        actionBtn.onclick = () => {
            selectStoreFrame(frame, container, previewHolder);
            close();
        };
    } else {
        const assetUrl = getFrameAssetUrl(frame);
        if (!assetUrl) {
            actionBtn.textContent = ts('profileFrame.viewItem');
            actionBtn.disabled = true;
        } else {
            actionBtn.textContent = ts('profileFrame.loading');
            getFrameAssetDetails(frame).then((details) => {
                const price = getFrameAssetPrice(frame, details);
                actionBtn.innerHTML =
                    price === null
                        ? ts('profileFrame.viewItem')
                        : `<span class="icon-robux-16x16" style="margin-right: 6px; vertical-align: middle; position: relative; top: -1px; filter: brightness(0) invert(1);"></span>${ts('profileFrame.buyFor', { price: price.toLocaleString() })}`; //Verified
            });
            actionBtn.onclick = () => window.open(assetUrl, '_blank');
        }
    }

    const actions = [actionBtn];
    if (authedUserData?.userId) {
        const previewBtn = document.createElement('button');
        previewBtn.className = 'btn-control-md btn-min-width';
        previewBtn.style.width = '100%';
        previewBtn.textContent = ts('profileFrame.previewOnProfile');
        previewBtn.onclick = () =>
            startFramePreview(frame, authedUserData.userId);
        actions.unshift(previewBtn);
    }

    const { close } = createOverlay({
        title: frame.label,
        bodyContent: body,
        actions,
        maxWidth: '400px',
    });
}

function renderFrameStoreSkeleton(container) {
    container.innerHTML = '';

    const previewShimmer = document.createElement('div');
    previewShimmer.style.cssText =
        'display: flex; flex-direction: column; align-items: center; padding: 20px; background: var(--rovalra-container-background-color); border-radius: 12px; margin-bottom: 20px;';
    previewShimmer.innerHTML = `
        <div class="shimmer" style="width: 180px; height: 12px; margin-bottom: 10px; border-radius: 4px;"></div>
        <div class="setting-label-divider" style="width: 100%; margin-bottom: 10px;"></div>
        <div class="shimmer" style="width: 100%; max-width: 520px; aspect-ratio: 3.1; border-radius: 10px; margin: 15px 0;"></div>
    `; //Verified
    container.appendChild(previewShimmer);

    for (let i = 0; i < 2; i++) {
        const header = document.createElement('div');
        header.className = 'shimmer';
        header.style.cssText =
            'width: 130px; height: 18px; margin: 20px 0 10px 0; border-radius: 4px;';
        container.appendChild(header);

        const grid = document.createElement('div');
        grid.style.cssText =
            'display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; margin-bottom: 10px;';

        for (let j = 0; j < 3; j++) {
            const card = document.createElement('div');
            card.style.cssText =
                'display: flex; flex-direction: column; align-items: center; padding: 12px; background: var(--rovalra-container-background-color); border-radius: 12px; gap: 12px; opacity: 0.8;';
            card.innerHTML = `
                <div class="shimmer" style="width: 100%; aspect-ratio: 3.1; border-radius: 10px;"></div>
                <div class="shimmer" style="width: 60%; height: 12px; border-radius: 4px;"></div>
                <div class="shimmer" style="width: 100px; height: 16px; border-radius: 20px;"></div>
            `; //Verified
            grid.appendChild(card);
        }
        container.appendChild(grid);
    }
}

async function renderStoreFrames(container) {
    renderFrameStoreSkeleton(container);

    try {
        const [frames, ownedData, userId] = await Promise.all([
            getFrames(),
            getOwnedBorders(),
            getAuthenticatedUserId().catch(() => null),
        ]);

        if (!frames.length) {
            container.innerHTML = '';
            const empty = document.createElement('p');
            empty.style.cssText =
                'color: var(--rovalra-secondary-text-color); margin: 0;';
            empty.textContent = ts('profileFrame.noFrames');
            container.appendChild(empty);
            return;
        }

        let authedUserData = null;
        if (userId) {
            const [displayName, thumbnails] = await Promise.all([
                getUserDisplayName(userId).catch(() => ui('common.user')),
                getBatchThumbnails([userId], 'Avatar', '420x420'),
            ]);
            authedUserData = {
                userId,
                displayName:
                    typeof displayName === 'string'
                        ? displayName
                        : ui('common.user'),
                thumbData: thumbnails[0] || { state: 'Error' },
            };
        }

        let currentFrameLink = null;
        if (userId) {
            const userSettings = await getUserSettings(userId).catch(
                () => null,
            );
            if (userSettings?.berts && userSettings.berts !== 'none') {
                currentFrameLink = userSettings.berts;
            }
        }

        const currentFrame = findFrameByLink(frames, currentFrameLink);
        const currentFrameValue = currentFrame ? currentFrame.value : 'none';

        container.innerHTML = '';

        const previewWrapper = document.createElement('div');
        previewWrapper.style.cssText =
            'display: flex; flex-direction: column; align-items: center; padding: 20px; background: var(--rovalra-container-background-color); border-radius: 12px; margin-bottom: 20px;';
        previewWrapper.innerHTML = `
            <div style="font-weight: 700; font-size: 12px; text-transform: uppercase; margin-bottom: 10px; color: var(--rovalra-secondary-text-color);">${ts('profileFrame.currentPreview')}</div>
            <div class="setting-label-divider" style="width: 100%; margin-bottom: 15px;"></div>
        `; //Verified
        container.appendChild(previewWrapper);

        const previewHolder = createFrameHolderPreview(
            authedUserData?.thumbData,
            { width: 520 },
        );
        previewWrapper.appendChild(previewHolder);
        if (currentFrameLink) {
            applyFrameToHolder(previewHolder, currentFrameLink);
        }

        const unequipButton = createSquareButton({
            content: ts('profileFrame.unequip'),
            onClick: () => selectStoreFrame(null, container, previewHolder),
            width: '120px',
            height: 'height-1000',
            paddingX: 'padding-x-medium',
            radius: 'radius-medium',
            disableTextTruncation: true,
        });
        unequipButton.dataset.frameUnequipBtn = 'true';
        unequipButton.style.marginTop = '15px';
        unequipButton.style.opacity = currentFrameLink ? '1' : '0.5';
        unequipButton.style.cursor = currentFrameLink
            ? 'pointer'
            : 'not-allowed';
        previewWrapper.appendChild(unequipButton);

        const localNotice = document.createElement('div');
        localNotice.dataset.frameLocalNotice = 'true';
        localNotice.style.cssText =
            'font-size: 11px; color: var(--rovalra-secondary-text-color); text-align: center; margin-top: 10px; opacity: 0.8;';
        localNotice.textContent = `${ts('profileFrame.localOnly')}: ${ts('profileFrame.localOnlyTooltip')}`;
        localNotice.hidden = true;
        previewWrapper.appendChild(localNotice);

        const categories = groupFramesByCategory(frames);
        const storeSections = [];

        const emptyTabMessage = document.createElement('p');
        emptyTabMessage.style.cssText =
            'color: var(--rovalra-secondary-text-color); margin: 16px 0 0 0;';
        emptyTabMessage.textContent = ts('profileFrame.noFramesInTab');
        emptyTabMessage.hidden = true;

        const setFrameTab = (tab) => {
            let visibleCount = 0;
            for (const section of storeSections) {
                const isVisible =
                    tab === 'all' ||
                    (tab === 'new' && section.isNew) ||
                    tab === section.categoryValue;

                section.header.style.display = isVisible ? '' : 'none';
                section.grid.style.display = isVisible ? 'grid' : 'none';
                for (const card of section.cards) {
                    card.element.style.display =
                        tab === 'new' && !card.isNew ? 'none' : '';
                }
                if (isVisible) visibleCount += 1;
            }
            emptyTabMessage.hidden = visibleCount > 0;
        };

        const tabOptions = [{ text: ts('profileFrame.all'), value: 'all' }];
        if (categories.some((category) => category.new)) {
            tabOptions.push({ text: ts('profileFrame.new'), value: 'new' });
        }
        tabOptions.push(
            ...categories.map((category) => ({
                text: category.label,
                value: category.value,
            })),
        );

        const tabControls = document.createElement('div');
        tabControls.style.cssText =
            'display: flex; justify-content: flex-start; margin: 0 0 16px 0; overflow-x: auto; max-width: 100%;';
        const frameTabs = createPillToggle({
            options: tabOptions,
            initialValue: 'all',
            onChange: setFrameTab,
        });
        frameTabs.style.flexWrap = 'wrap';
        frameTabs.style.maxWidth = '100%';
        tabControls.appendChild(frameTabs);
        container.append(tabControls, emptyTabMessage);

        for (const category of categories) {
            const categoryHeader = document.createElement('h3');
            categoryHeader.style.cssText =
                'color: var(--rovalra-main-text-color); font-size: 16px; margin: 20px 0 10px 0; padding-bottom: 8px; border-bottom: 1px solid var(--rovalra-border-color);';
            categoryHeader.textContent = category.label;
            container.appendChild(categoryHeader);

            const framesGrid = document.createElement('div');
            framesGrid.style.cssText =
                'display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; margin-bottom: 10px; align-items: flex-start;';
            container.appendChild(framesGrid);

            const frameCards = [];
            storeSections.push({
                categoryValue: category.value,
                isNew: category.new,
                header: categoryHeader,
                grid: framesGrid,
                cards: frameCards,
            });

            for (const frame of category.frames) {
                const frameIsOwned = isFrameOwned({ frame, ownedData });
                const isSelected = currentFrameValue === frame.value;

                const frameCard = document.createElement('div');
                frameCard.dataset.frameCard = frame.value;
                frameCard.style.cssText =
                    'display: flex; flex-direction: column; align-items: center; padding: 12px; background: var(--rovalra-container-background-color); border-radius: 12px; border: none;';

                const cardPreview = createFrameHolderPreview(
                    authedUserData?.thumbData,
                );
                frameCard.appendChild(cardPreview);

                const frameLabel = document.createElement('div');
                frameLabel.style.cssText =
                    'color: var(--rovalra-main-text-color); font-weight: 600; font-size: 13px; text-align: center; margin: 4px 0;';
                frameLabel.textContent = frame.label;
                frameCard.appendChild(frameLabel);

                const priceLabel = document.createElement('div');
                if (!frame.isFree) {
                    priceLabel.style.cssText =
                        'font-size: 12px; font-weight: 600; color: var(--rovalra-secondary-text-color); display: flex; align-items: center; justify-content: center; gap: 4px;';
                } else {
                    priceLabel.className = 'rovalra-free-label';
                    priceLabel.textContent = ts('profileFrame.free');
                    priceLabel.style.cssText =
                        'width: 100%; text-align: center;';
                    addTooltip(priceLabel, ts('profileFrame.freeTooltip'), {
                        position: 'top',
                    });
                }
                frameCard.appendChild(priceLabel);

                if (frame.artistId) {
                    frameCard.appendChild(
                        createArtistCreditSection(frame.artistId),
                    );
                }

                frameCard.appendChild(
                    createFrameEquipButton({
                        frame,
                        isOwned: frameIsOwned,
                        isSelected,
                        container,
                        previewHolder,
                        authedUserData,
                    }),
                );

                framesGrid.appendChild(frameCard);
                frameCards.push({ element: frameCard, isNew: frame.new });

                const intersection = observeIntersection(
                    frameCard,
                    (entry) => {
                        if (!entry.isIntersecting) return;

                        intersection.unobserve();
                        applyFrameToHolder(cardPreview, frame.link);

                        if (frame.isFree) return;
                        getFrameAssetDetails(frame).then((details) => {
                            const price = getFrameAssetPrice(frame, details);
                            if (price === null) {
                                priceLabel.textContent = ts(
                                    'profileFrame.viewItem',
                                );
                                return;
                            }

                            const priceValue = price.toLocaleString();
                            if (!frameIsOwned) {
                                priceLabel.innerHTML = `<span class="icon-robux-16x16"></span>${priceValue}`; //Verified
                                return;
                            }

                            priceLabel.innerHTML = `
                                <span style="text-decoration: line-through; opacity: 0.6; display: flex; align-items: center; gap: 2px;">
                                    <span class="icon-robux-16x16"></span>${priceValue}
                                </span>
                                <span class="rovalra-free-label" style="color: var(--rovalra-main-text-color); margin-left: 4px; cursor: help; font-size: 14px;">${ts('profileFrame.owned')}</span>
                            `; //Verified
                            const freeLabel = priceLabel.querySelector(
                                '.rovalra-free-label',
                            );
                            if (freeLabel) {
                                addTooltip(
                                    freeLabel,
                                    ts('profileFrame.ownedTooltip'),
                                    { position: 'top' },
                                );
                            }
                        });
                    },
                    { threshold: 0.01 },
                );
            }
        }

        setFrameTab('all');
        updateFrameStoreUI(container, currentFrameValue);
    } catch (error) {
        console.error('RoValra: Failed to render store frames', error);
        container.innerHTML = '';
        const failed = document.createElement('p');
        failed.style.cssText = 'color: var(--rovalra-secondary-text-color);';
        failed.textContent = ts('profileFrame.failedToLoad');
        container.appendChild(failed);
    }
}

function createEquipButton(
    variant,
    animVariant,
    isOwned,
    isSelected,
    hasAnimated,
    container,
    previewHolder,
    authedUserData,
) {
    const btnContainer = document.createElement('div');
    btnContainer.style.cssText =
        'margin-top: 8px; width: 100%; display: flex; justify-content: center;';

    const text = isSelected
        ? ui('store.equipped')
        : isOwned
          ? ui('store.equip')
          : ui('store.buy');
    const tooltip = isSelected
        ? ui('border.unequipTooltip')
        : isOwned
          ? ui('border.equipTooltip')
          : ui('border.buyTooltip');

    const pill = createPill(text, tooltip, { isButton: true });
    pill.setAttribute('data-equip-btn', variant.value);
    pill.setAttribute('data-variant-link', variant.link || '');
    pill.setAttribute('data-variant-artist-id', variant.artistId || '');
    const effectiveGamepassId = hasBorderGamepassId(variant.gamepassId)
        ? variant.gamepassId
        : animVariant?.gamepassId;
    pill.setAttribute('data-variant-gamepass-id', effectiveGamepassId || '');
    if (hasAnimated && animVariant) {
        pill.setAttribute('data-anim-value', animVariant.value);
        pill.setAttribute('data-anim-link', animVariant.link || '');
    }
    pill.setAttribute('data-has-animated', hasAnimated ? 'true' : 'false');
    pill.style.cssText =
        'width: 100%; justify-content: center; font-size: 12px; font-weight: 700;';
    pill.onclick = async (e) => {
        e.stopPropagation();
        const currentText = pill.textContent.trim();
        const val = pill.getAttribute('data-equip-btn');

        if (currentText === ui('store.equipped')) {
            updateUserSettingViaApi('border', '').catch(() => {});
            updatePreviewAndUI('none', null, container, previewHolder);
        } else if (currentText === ui('store.equip')) {
            const link = pill.getAttribute('data-variant-link');
            updateUserSettingViaApi('border', link).catch(() => {});
            updatePreviewAndUI(val, link, container, previewHolder);
        } else if (currentText === ui('store.buy')) {
            openBorderOverlay(
                variant,
                hasAnimated && animVariant ? animVariant : null,
                authedUserData,
                container,
                previewHolder,
                variant.artistId,
                variant.gamepassId,
            );
        }
    };
    btnContainer.appendChild(pill);
    return btnContainer;
}

function updatePreviewAndUI(selectedValue, link, container, previewHolder) {
    const avatarEl = previewHolder.querySelector(
        '.avatar.avatar-card-fullbody',
    );
    if (avatarEl) {
        const existingBorder = avatarEl.querySelector('.rovalra-avatar-border');
        if (existingBorder) existingBorder.remove();
        const clip = avatarEl.querySelector('.rovalra-avatar-border-clip');
        if (clip) {
            while (clip.firstChild) avatarEl.appendChild(clip.firstChild);
            clip.remove();
        }
        delete avatarEl.dataset.rovalraBorderLoading;
        if (link) {
            applyBorderToContainer(avatarEl, link, true);
        }
    }
    container.querySelectorAll('[data-border-card]').forEach((c) => {
        c.style.borderColor = 'transparent';
    });

    const tier = getCurrentUserTierSync();
    getOwnedBorders().then((ownedData) => {
        container.querySelectorAll('[data-equip-btn]').forEach((btn) => {
            const val = btn.getAttribute('data-equip-btn');
            const gamepassId = btn.getAttribute('data-variant-gamepass-id');
            const isSelected = val === selectedValue;
            let newText, newTooltip;
            if (isSelected) {
                newText = ui('store.equipped');
                newTooltip = ui('border.unequipTooltip');
            } else {
                const isOwned = isBorderOwned({
                    value: val,
                    gamepassId,
                    ownedData,
                    tier,
                });
                if (isOwned) {
                    newText = ui('store.equip');
                    newTooltip = ui('border.equipTooltip');
                } else {
                    newText = ui('store.buy');
                    newTooltip = ui('border.buyTooltip');
                }
            }
            const contentSpan = btn.querySelector('span');
            if (contentSpan) {
                contentSpan.textContent = newText;
            } else {
                btn.textContent = newText;
            }
            if (btn.getAttribute('title')) {
                btn.setAttribute('title', newTooltip);
            }
        });
    });
}

function handleGlobalDomChange(event) {
    if (getSettingsPopoverMenu()) {
        addPopoverButton();
    } else if (window.rovalraPopoverButtonAdded) {
        window.rovalraPopoverButtonAdded = false;
    }

    debouncedAddCustomButton();
    debouncedAddPopoverButton();

    const mutationsList = event.detail?.mutationsList;
    if (!mutationsList) return;

    const shouldUpdateTheme = mutationsList.some(
        (mutation) =>
            mutation.type === 'childList' &&
            mutation.addedNodes.length > 0 &&
            Array.from(mutation.addedNodes).some(
                (node) =>
                    node.nodeType === Node.ELEMENT_NODE &&
                    (node.matches(
                        '[data-theme-dependent], .setting, .menu-option, #content-container',
                    ) ||
                        node.querySelector(
                            '[data-theme-dependent], .setting, .menu-option, #content-container',
                        )),
            ),
    );

    if (shouldUpdateTheme) {
        debouncedApplyTheme();
    }
}

async function renderDonatorPerks(contentContainer) {
    renderDonatorPerksDonationButton(contentContainer);
    renderCustomProfileBadgePurchaseButton(contentContainer);
    renderDonatorPerkStatusPills(contentContainer);

    const badgesResponse = await syncDonatorTier();
    const userTier = getCurrentUserTierSync();
    if (userTier > 0) {
        const userId = await getAuthenticatedUserId();
        if (userId) {
            const thumbs = await getBatchThumbnails(
                [userId],
                'AvatarHeadshot',
                '60x60',
            );
            const thumbData = thumbs[0];
            const userThumbUrl = thumbData?.imageUrl;
            const tierContainer = contentContainer.querySelector(
                `#donator-tier-${userTier}-header`,
            );

            if (tierContainer) {
                const currentTierPill = createPill(
                    ts('settings.donatorPerks.currentTier'),
                    null,
                    { size: 'small' },
                );
                currentTierPill.classList.add(
                    'rovalra-donator-current-tier-pill',
                );
                tierContainer.appendChild(currentTierPill);
            }

            if (userThumbUrl && tierContainer) {
                const tierCopy = tierContainer.querySelector(
                    '.rovalra-donator-tier-copy',
                );
                const tierBadge = document.createElement('span');
                tierBadge.dataset.rovalraSkipUsdEstimate = 'true';
                tierBadge.style.cssText =
                    'margin-top: 6px; display: inline-flex; align-items: center; gap: 5px; background-color: var(--rovalra-container-background-color, rgba(0,0,0,0.1)); padding: 2px 7px 2px 2px; border-radius: 16px !important; border: 1px solid var(--rovalra-border-color); color: var(--rovalra-main-text-color); white-space: nowrap; width: fit-content;';

                const img = document.createElement('img');
                img.src = userThumbUrl;
                img.style.cssText =
                    'width: 19px; height: 19px; border-radius: 50%; flex-shrink: 0;';
                tierBadge.appendChild(img);

                const totalDonated =
                    getTotalDonatedFromBadgesResponse(badgesResponse);
                let totalDonatedLabel = null;
                if (totalDonated !== null) {
                    totalDonatedLabel = totalDonated.toLocaleString();
                    const donationTotal = document.createElement('span');
                    const robuxIcon = document.createElement('span');
                    robuxIcon.className = 'icon-robux-16x16';
                    robuxIcon.style.marginRight = '2px';
                    donationTotal.append(robuxIcon, totalDonatedLabel);
                    donationTotal.style.cssText =
                        'display: inline-flex; align-items: center; gap: 1px; color: var(--rovalra-main-text-color); font-size: 11px; font-weight: 700;';
                    tierBadge.appendChild(donationTotal);
                }
                addTooltip(
                    tierBadge,
                    totalDonatedLabel
                        ? ui('donation.totalDonated', {
                              amount: totalDonatedLabel,
                          })
                        : ui('donation.tierTooltip'),
                    { position: 'top' },
                );
                (tierCopy || tierContainer).appendChild(tierBadge);
            }
        }
    }

    loadGithubSponsors();
    loadTopDonators();
}

export async function updateContent(buttonInfo, contentContainer) {
    if (
        typeof buttonInfo !== 'object' ||
        buttonInfo === null ||
        !buttonInfo.content
    )
        return;

    const buttonId = buttonInfo.id;
    const sanitizeConfig = { ADD_URI_SCHEMES: ['chrome-extension'] };

    if (
        buttonId === 'info' ||
        buttonId === 'credits' ||
        buttonId === 'accountStanding' ||
        buttonId === 'donatorPerks' ||
        buttonId === 'store' ||
        buttonId === 'changelogs'
    ) {
        ((contentContainer.innerHTML = `
            <div id="settings-content" style="padding: 0; background-color: transparent !important;">
                <div id="setting-section-content" style="padding: 5px;">
                    <div id="info-credits-background-wrapper" class="setting" style="margin-bottom: 15px;">
                        ${buttonInfo.content}
                    </div>
                </div>
                </div>`), //verified
            sanitizeConfig);
    } else {
        contentContainer.innerHTML = safeHtml(
            buttonInfo.content,
            sanitizeConfig,
        ); //verified
    }

    if (buttonId === 'info') {
        const settingsSection = contentContainer.querySelector(
            '#setting-section-content',
        );
        const rovalraSettings = SETTINGS_CONFIG.RoValra?.settings || {};

        if (settingsSection && Object.keys(rovalraSettings).length > 0) {
            const rovalraSettingsFragment = document.createDocumentFragment();

            Object.entries(rovalraSettings).forEach(
                ([settingName, setting]) => {
                    if (!setting.hidden) {
                        rovalraSettingsFragment.appendChild(
                            generateSingleSettingHTML(settingName, setting),
                        );
                    }
                },
            );

            if (rovalraSettingsFragment.childNodes.length > 0) {
                settingsSection.appendChild(rovalraSettingsFragment);
                await initSettings(contentContainer);
            }
        }
    }

    if (buttonId === 'credits') {
        loadContributors();
    }

    if (buttonId === 'accountStanding') {
        const container = contentContainer.querySelector(
            '#rovalra-account-standing-container',
        );
        if (container) {
            renderAccountStanding(container);
        }
    }

    if (buttonId === 'donatorPerks') {
        await renderDonatorPerks(contentContainer);
    }

    if (buttonId === 'store') {
        const borderContainer = contentContainer.querySelector(
            '#rovalra-store-border-container',
        );
        if (borderContainer) {
            renderStoreBorders(borderContainer);
        }

        const frameContainer = contentContainer.querySelector(
            '#rovalra-store-frame-container',
        );
        if (frameContainer) {
            renderStoreFrames(frameContainer);
        }

        let donatorPerksRendered = false;
        setupStoreSectionTabs(contentContainer, (section) => {
            if (section !== 'donatorPerks' || donatorPerksRendered) return;
            donatorPerksRendered = true;
            renderDonatorPerks(contentContainer);
        });
    }

    if (buttonId === 'changelogs') {
        const changelogsContainer = contentContainer.querySelector(
            '#rovalra-changelogs-container',
        );
        if (changelogsContainer) {
            renderChangelogs(changelogsContainer);
        }
    }

    const rovalraHeader = document.querySelector(
        '#react-user-account-base > h1',
    );
    if (rovalraHeader) {
        rovalraHeader.style.setProperty(
            'color',
            'var(--rovalra-main-text-color)',
            'important',
        );
    }
}

function settingHasContributor(settingDef, userId) {
    const ids = (list) => (list || []).map(String);
    if (ids(settingDef.contributors).includes(userId)) return true;
    if (!settingDef.contributors && userId === String(CREATOR_USER_ID)) {
        return true;
    }
    return Object.values(settingDef.childSettings || {}).some((child) =>
        ids(child.contributors).includes(userId),
    );
}

async function resolveContributorId(value) {
    const name = value.trim().replace(/^@/, '');
    if (/^#?\d+$/.test(name)) return name.replace('#', '');
    const data = await callRobloxApiJson({
        subdomain: 'users',
        endpoint: '/v1/usernames/users',
        method: 'POST',
        body: { usernames: [name], excludeBannedUsers: false },
    }).catch(() => null);
    const id = data?.data?.[0]?.id;
    return id ? String(id) : null;
}

export async function handleSearch(event) {
    const query =
        event.target && event.target.value
            ? event.target.value.toLowerCase().trim()
            : '';

    const contentContainer = document.querySelector('#content-container');
    if (!contentContainer) return;

    const url = new URL(window.location.href);
    if (query) {
        url.searchParams.set('q', query);
    } else {
        url.searchParams.delete('q');
    }

    if (url.searchParams.get('rovalra') === 'search') {
        window.history.replaceState(
            null,
            '',
            url.pathname + url.search + window.location.hash,
        );
    }

    document
        .querySelectorAll('#unified-menu .menu-option-content')
        .forEach((el) => {
            el.classList.remove('active');
            el.removeAttribute('aria-current');
        });

    const parsedQuery = parseSearchQuery(query);
    const text = parsedQuery.text.toLowerCase();

    if (!parsedQuery.hasFilters && text.length < 2) {
        contentContainer.innerHTML = DOMPurify.sanitize(
            `<div id="settings-content" style="padding: 15px; text-align: center; color: var(--rovalra-main-text-color);">${ts('settings.search.minLength')}</div>`,
        );
        await applyTheme();
        return;
    }

    const searchResults = [];
    const queryNoSpaces = text.replace(/\s+/g, '');
    const contributorId = parsedQuery.contributor
        ? await resolveContributorId(parsedQuery.contributor)
        : null;

    for (const categoryName in SETTINGS_CONFIG) {
        if (!document.getElementById(`${categoryName.toLowerCase()}-tab`)) {
            continue;
        }

        const category = SETTINGS_CONFIG[categoryName];
        for (const [settingName, settingDef] of Object.entries(
            category.settings,
        )) {
            if (settingDef.hidden) continue;
            if (
                parsedQuery.statuses.size > 0 &&
                !getSettingStatus(settingDef).some((status) =>
                    parsedQuery.statuses.has(status),
                )
            ) {
                continue;
            }
            if (
                parsedQuery.contributor &&
                (!contributorId ||
                    !settingHasContributor(settingDef, contributorId))
            ) {
                continue;
            }

            const label = (
                Array.isArray(settingDef.label)
                    ? settingDef.label.join(' ')
                    : settingDef.label || ''
            ).toLowerCase();
            const description = (
                Array.isArray(settingDef.description)
                    ? settingDef.description.join(' ')
                    : settingDef.description || ''
            ).toLowerCase();
            const fullText = `${label} ${description}`;

            let isMatch =
                !text ||
                fullText.includes(text) ||
                fullText.replace(/\s+/g, '').includes(queryNoSpaces) ||
                settingName.toLowerCase() === text;

            if (!isMatch && text.length >= 2) {
                const words = fullText.split(/\s+/);
                const threshold = text.length > 5 ? 2 : 1;
                isMatch = words.some(
                    (word) => getLevenshteinDistance(text, word) <= threshold,
                );
            }

            if (!isMatch && settingDef.childSettings) {
                for (const [childName, childDef] of Object.entries(
                    settingDef.childSettings,
                )) {
                    if (childDef.hidden) continue;

                    const childLabelValue = childDef.labelKey
                        ? ts(childDef.labelKey)
                        : childDef.label;
                    const childDescriptionValue = childDef.descriptionKey
                        ? ts(childDef.descriptionKey)
                        : childDef.description;
                    const childLabel = (
                        Array.isArray(childLabelValue)
                            ? childLabelValue.join(' ')
                            : childLabelValue || ''
                    ).toLowerCase();
                    const childDesc = (
                        Array.isArray(childDescriptionValue)
                            ? childDescriptionValue.join(' ')
                            : childDescriptionValue || ''
                    ).toLowerCase();
                    if (
                        `${childLabel} ${childDesc}`.includes(text) ||
                        childName.toLowerCase() === text
                    ) {
                        isMatch = true;
                        break;
                    }
                }
            }

            if (
                isMatch &&
                !searchResults.some((res) => res.name === settingName)
            ) {
                searchResults.push({
                    category: category.title,
                    name: settingName,
                    config: settingDef,
                });
            }
        }
    }

    if (searchResults.length === 0) {
        contentContainer.innerHTML = safeHtml`<div id="settings-content" style="padding: 15px; text-align: center; color: var(--rovalra-main-text-color);">${ts('settings.search.noResults', { query })}</div>`;
    } else {
        const groupedResults = searchResults.reduce((acc, setting) => {
            if (!acc[setting.category]) acc[setting.category] = [];
            acc[setting.category].push(setting);
            return acc;
        }, {});

        contentContainer.innerHTML = '';

        const resultsWrapper = document.createElement('div');
        resultsWrapper.id = 'setting-section-content';
        resultsWrapper.style.padding = '5px';

        for (const categoryTitle in groupedResults) {
            const header = document.createElement('h2');
            header.className = 'settings-category-header';
            header.style.cssText =
                'margin-left: 5px; margin-bottom: 10px; color: var(--rovalra-main-text-color);'; // Verified
            header.textContent = categoryTitle;
            resultsWrapper.appendChild(header);

            for (const setting of groupedResults[categoryTitle]) {
                const settingElement = generateSingleSettingHTML(
                    setting.name,
                    setting.config,
                    REGIONS,
                );

                if (settingElement instanceof Node) {
                    resultsWrapper.appendChild(settingElement);
                } else {
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = safeHtml(settingElement); // Verified
                    while (tempDiv.firstChild) {
                        resultsWrapper.appendChild(tempDiv.firstChild);
                    }
                }
            }
        }

        contentContainer.appendChild(resultsWrapper);
    }

    await initSettings(contentContainer);
    await applyTheme();
}

document.addEventListener('click', (event) => {
    const target = event.target;

    const perkLink = target.closest('.rovalra-perk-link');
    if (perkLink) {
        event.preventDefault();
        const settingName = perkLink.dataset.setting;
        const url = new URL(window.location.href);
        url.searchParams.set('rovalra', 'search');
        url.searchParams.set('q', settingName);
        window.location.href = url.pathname + url.search + '#!/search';
        return;
    }

    if (target.id === 'export-rovalra-settings') return exportSettings();
    if (target.id === 'import-rovalra-settings') return importSettings();
    if (target.id === 'export-rovalra-profile-notes')
        return exportProfileNotes();
    if (target.id === 'import-rovalra-profile-notes')
        return importProfileNotes();
    if (target.matches('.tab-button, .setting-section-button')) return;
});

function onPopoverRemoved() {
    window.rovalraPopoverButtonAdded = false;
}

async function initializeExtension() {
    getRegionData()
        .then((data) => {
            REGIONS = data.regions;
        })
        .catch((e) => console.warn('Failed to load region data:', e));

    await applyTheme();

    if (window.location.href.includes('rovalra=')) {
        injectStylesheet(
            'css/settings_layout.css',
            'rovalra-settings-layout-css',
        );
    }

    await buildSettingsKey();

    addCustomButton(debouncedAddPopoverButton);
    addPopoverButton();

    initializeSettingsEventListeners();
    initBulkUnblock();

    document.addEventListener('roblox-dom-changed', handleGlobalDomChange);

    observeElement(SETTINGS_POPOVER_MENU_SELECTOR, () => addPopoverButton(), {
        multiple: true,
        onRemove: onPopoverRemoved,
    });
    observeElement('ul.menu-vertical[role="tablist"]', () =>
        addCustomButton(debouncedAddPopoverButton),
    );
    observeElement(
        '#unified-menu',
        () => document.body.classList.add('rovalra-settings-page'),
        {
            onRemove: () =>
                document.body.classList.remove('rovalra-settings-page'),
        },
    );

    await checkRoValraPage();
}

export function init() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeExtension);
    } else {
        initializeExtension();
    }
}

window.addEventListener('beforeunload', () => {
    document.removeEventListener('roblox-dom-changed', handleGlobalDomChange);
});

const SPOOF_AS_GAME_ALLOWED_USER_ID = '447170745';
const TELEPORT_TEMPLATE_STORAGE_KEY = 'rovalra_spoofyTemplate';

async function isSpoofAsGameAllowedUser() {
    try {
        const userId = await getAuthenticatedUserId();
        return String(userId) === SPOOF_AS_GAME_ALLOWED_USER_ID;
    } catch {
        return false;
    }
}

function initializeHeartbeatSpoofer() {
    const originalFetch = window.fetch;
    let pulseInterval = null;
    let spoofingMode = 'off';
    let teleportTemplatePromise = null;

    const getTeleportTemplate = () => {
        if (teleportTemplatePromise) return teleportTemplatePromise;
        teleportTemplatePromise = (async () => {
            const stored = await chrome.storage.local.get(
                TELEPORT_TEMPLATE_STORAGE_KEY,
            );
            const cached = stored[TELEPORT_TEMPLATE_STORAGE_KEY];
            if (cached?.template && cached?.apiKey) {
                return cached;
            }

            const response = await callRobloxApi({
                isRovalraApi: true,
                subdomain: 'apis',
                endpoint: '/v1/internal/teleport-action',
                method: 'GET',
                useBackground: true,
            });
            if (!response.ok) {
                throw new Error(
                    `Teleport template request failed (${response.status}).`,
                );
            }
            let template = await response.text();
            let apiKey = '';

            const apiKeyLine = template.match(
                /^[ \t]*"apiKey"[ \t]*:[ \t]*"([^"]*)"[ \t]*,?[ \t]*\r?\n/m,
            );
            if (apiKeyLine) {
                apiKey = apiKey || apiKeyLine[1];
                template = template.replace(apiKeyLine[0], '');
            }

            if (!apiKey) {
                throw new Error('Teleport template response had no API key.');
            }
            const result = { template, apiKey };
            await chrome.storage.local.set({
                [TELEPORT_TEMPLATE_STORAGE_KEY]: result,
            });
            return result;
        })();
        teleportTemplatePromise.catch(() => {
            teleportTemplatePromise = null;
        });
        return teleportTemplatePromise;
    };

    const sendSpoofedHeartbeat = async () => {
        let spoofedPulseRequest;

        if (spoofingMode === 'studio') {
            spoofedPulseRequest = {
                clientSideTimestampEpochMs: Date.now(),
                locationInfo: { studioLocationInfo: { placeId: 0 } },
                sessionInfo: { sessionId: crypto.randomUUID() },
            };
        } else if (spoofingMode === 'game') {
            if (!(await isSpoofAsGameAllowedUser())) return;

            const ids = await chrome.storage.local.get([
                'spoofAsGamePlaceId',
                'spoofAsGameUniverseId',
            ]);
            const placeId = String(ids.spoofAsGamePlaceId ?? '').trim();
            const universeId = String(ids.spoofAsGameUniverseId ?? '').trim();
            if (!/^\d+$/.test(placeId) || !/^\d+$/.test(universeId)) {
                console.warn(
                    'RoValra: Spoof as game needs a valid Place ID and Universe ID.',
                );
                return;
            }

            try {
                const { template, apiKey } = await getTeleportTemplate();
                const target = new URL(apiKey);
                if (
                    target.protocol !== 'https:' ||
                    !target.hostname.endsWith('.roblox.com')
                ) {
                    throw new Error('Unsupported API key.');
                }
                await callRobloxApi({
                    subdomain: target.hostname.slice(0, -'.roblox.com'.length),
                    endpoint: `${target.pathname}${target.search}`,
                    method: 'POST',
                    body: template
                        .replace('placeidhere', placeId)
                        .replace('universeidhere', universeId),
                    headers: { 'Content-Type': 'application/json' },
                    useBackground: true,
                });
                console.log('RoValra: Spoofed status sent. Mode: game');
            } catch (error) {
                console.error('RoValra: Failed to send spoofed status.', error);
            }
            return;
        } else {
            return;
        }

        try {
            await callRobloxApi({
                subdomain: 'apis',
                endpoint: '/user-heartbeats-api/pulse',
                method: 'POST',
                body: spoofedPulseRequest,
                headers: {
                    'RoValra-Internal': 'true',
                },
                useBackground: true,
            });
            console.log(
                `RoValra: Spoofed heartbeat sent. Mode: ${spoofingMode}`,
            );
        } catch (error) {
            console.error('RoValra: Failed to send spoofed heartbeat.', error);
        }
    };

    const startSpoofingTimer = () => {
        if (pulseInterval) return;
        console.log(`RoValra: Starting spoofer timer (${spoofingMode}).`);
        pulseInterval = setInterval(async () => {
            if (spoofingMode === 'studio' || spoofingMode === 'game') {
                sendSpoofedHeartbeat();
            }
        }, 20000);
    };

    const stopSpoofingTimer = () => {
        if (pulseInterval) {
            console.log('RoValra: Stopping spoofer timer.');
            clearInterval(pulseInterval);
            pulseInterval = null;
        }
    };

    const updateSpoofingMode = async (settings) => {
        chrome.runtime.sendMessage({
            action: 'updateOfflineRule',
            enabled: settings.spoofAsOffline,
        });
        chrome.runtime.sendMessage({
            action: 'updateEarlyAccessRule',
            enabled: settings.EarlyAccessProgram,
        });

        if (!settings.spoofAsGame) {
            teleportTemplatePromise = null;
            chrome.storage.local.remove(TELEPORT_TEMPLATE_STORAGE_KEY);
        }

        if (settings.spoofAsOffline) spoofingMode = 'offline';
        else if (settings.spoofAsStudio) spoofingMode = 'studio';
        else if (settings.spoofAsGame && (await isSpoofAsGameAllowedUser()))
            spoofingMode = 'game';
        else spoofingMode = 'off';

        if (spoofingMode === 'studio' || spoofingMode === 'game')
            startSpoofingTimer();
        else stopSpoofingTimer();
    };

    const relevantSettings = [
        'spoofAsStudio',
        'spoofAsOffline',
        'spoofAsGame',
        'spoofAsGamePlaceId',
        'spoofAsGameUniverseId',
        'EarlyAccessProgram',
    ];
    chrome.storage.local.get(relevantSettings, updateSpoofingMode);

    chrome.storage.onChanged.addListener((changes) => {
        if (relevantSettings.some((setting) => changes[setting])) {
            chrome.storage.local.get(relevantSettings, (result) => {
                if (changes.LaunchDelay) {
                    const toggle = document.querySelector(
                        '#LaunchDelay-enabled',
                    );
                    if (toggle) {
                        toggle.checked = changes.LaunchDelay.newValue > 0;
                        updateConditionalSettingsVisibility(
                            document.body,
                            result,
                        );
                    }
                }
                updateSpoofingMode(result);
            });
        }
    });

    window.fetch = async function (...args) {
        const url = args[0] ? args[0].toString() : '';
        let isInternal = false;

        if (args.length > 1 && args[1] && args[1].headers) {
            const originalOptions = args[1];
            const newOptions = { ...originalOptions };

            let hasHeader = false;

            if (newOptions.headers instanceof Headers) {
                if (newOptions.headers.get('RoValra-Internal') === 'true') {
                    hasHeader = true;
                    newOptions.headers = new Headers(newOptions.headers);
                    newOptions.headers.delete('RoValra-Internal');
                }
            } else if (
                typeof newOptions.headers === 'object' &&
                !Array.isArray(newOptions.headers)
            ) {
                if (newOptions.headers['RoValra-Internal'] === 'true') {
                    hasHeader = true;
                    newOptions.headers = { ...newOptions.headers };
                    delete newOptions.headers['RoValra-Internal'];
                }
            }

            if (hasHeader) {
                isInternal = true;
                args[1] = newOptions;
            }
        }

        if (
            url.includes('apis.roblox.com/user-heartbeats-api/pulse') &&
            spoofingMode !== 'off' &&
            !isInternal
        ) {
            return new Response(null, { status: 200, statusText: 'OK' });
        }

        return originalFetch.apply(this, args);
    };

    console.log('RoValra: Proactive heartbeat spoofer initialized.');
}

initializeHeartbeatSpoofer();
loadDatacenterMap();
