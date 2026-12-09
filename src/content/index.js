import './core/firefoxCompat.js';
import { initializeObserver, startObserving } from './core/observer.js';
import { getValidAccessToken } from './core/oauth/oauth.js';
import { startAuthFavoriteCleanupMonitor } from './core/oauth/fallback.js';
import { t } from './core/locale/i18n.js';
// Site wide
import { init as initOnboarding } from './features/onboarding/onboarding.js';
import { init as initUpdateChangelog } from './features/onboarding/updateChangelog.js';
import { init as initWhatAmIJoining } from './features/games/gameLaunch/whatAmIJoining.js';
import { init as initRevertLogo } from './features/games/gameLaunch/revertLogo.js';
import { init as initEasterEggLinks } from './features/sitewide/easterEggs/links.js';
import { init as initCssFixes } from './features/sitewide/cssfixes.js';
import { init as initServerListener } from './features/games/serverlistener.js';
import { init as initBetaPrograms } from './features/navigation/betaprograms.js';
import { init as initVideoTest } from './features/developer/videotest.js';
import { init as initStreamerMode } from './features/sitewide/streamermode.js';
import { init as initMarkDownTest } from './features/developer/markdowntest.js';
import { init as initPrivateApiDocs } from './features/developer/privateApiDocs.js';
import { init as initTests } from './features/developer/tests.js';
import { init as initModeration } from './features/moderation/moderation.js';
import { init as initBirthdayTracker } from './core/utils/trackers/birthday.js';
import { init as initServerTracker } from './core/utils/trackers/servers.js';
import { initFriendsListTracking } from './core/utils/trackers/friendslist.js';
import { initUnfriendDetectorTracking } from './core/utils/trackers/unfriendDetector.js';
import { initTransactionsTracking } from './core/utils/trackers/transactions.js';
import { initBadgesTracking } from './core/utils/trackers/badges.js';
import { initAvatarInventoryTracking } from './core/utils/trackers/avatarInventory.js';
import { initUserCurrencyTracking } from './core/utils/trackers/currency.js';
import { initAuthenticatedUserLanguageTracking } from './core/utils/trackers/language.js';
import { init as initPlaytimeTracker } from './core/utils/trackers/playtime.js';
import { init as initPrivateGames } from './features/games/privateGames.js';
import { init as initGamePassViewer } from './features/games/gamePassViewer.js';
import { init as initStoreSaleFilter } from './features/games/storeSaleFilter.js';
import { init as initCopyId } from './features/sitewide/copyid.js';
import { init as initRichRobloxLinks } from './features/sitewide/richRobloxLinks.js';
import { init as initViewIds } from './features/sitewide/viewid.js';
import { init as initQuickSearch } from './features/navigation/search/quicksearch.js';
import { init as initRenderTest } from './features/developer/rendertest.js';
import { init as initGroupFunds } from './features/navigation/groupfunds.js';
import { init as initUrlTracker } from './core/utils/trackers/urlTracker.js';
import { init as initCustomFont } from './features/sitewide/customFont.js';
import { init as initCyrillicFont } from './features/sitewide/cyrillicFont.js';
import { init as initCustomFavicon } from './features/sitewide/customFavicon.js';
import { init as initCursorBuddy } from './features/sitewide/cursorBuddy.js';
import { init as initTransactionsLink } from './features/navigation/transactionslink.js';
import { init as initWebClientLink } from './features/navigation/webclientlink.js';
import { init as initRoValraStoreLink } from './features/navigation/storelink.js';
import { initializeModernIcons as initModernIcons } from './features/sitewide/modernIcons.js';
import { init as initLoginBanner } from './features/scamprevention/loginBanner.js';
import { init as initLessPlus } from './features/sitewide/lessPlus.js';
import { init as initKidsTheme } from './features/sitewide/kidsTheme.js';
import { init as initKidsThemeText } from './features/sitewide/kidsThemeText.js';
import { init as initRoblox2016Theme } from './features/sitewide/roblox2016Theme.js';
import { init as initCustomRobloxBanner } from './features/sitewide/customRobloxBanner.js';
import { init as initSidebarCollapse } from './features/sitewide/sidebarCollapse.js';
import { init as initSidebarLayout } from './features/sitewide/sidebarLayout.js';
import { init as initHideFriendRequestCount } from './features/sitewide/hideFriendRequestCount.js';
import { init as initHideMessageCount } from './features/sitewide/hideMessageCount.js';
import { init as initDebugOverlay } from './features/developer/debugOverlay.js';
import { init as initChannelOverlay } from './features/play/channelOverlay.js';
import { init as initServerLocationOverlay } from './features/play/serverLocationOverlay.js';
import { init as initCloudPlay } from './features/play/cloudPlay.js';
import { init as initTopbarLayout } from './features/sitewide/topbarLayout.js';
import { init as initFriendUsernames } from './features/sitewide/friendUsernames.js';
import { init as initRobloxAdminBadges } from './features/sitewide/robloxAdminBadges.js';
import { init as initWideTilePlayerCounts } from './features/sitewide/wideTilePlayerCounts.js';
import { init as initPaymentMethodBonusItems } from './features/paymentmethods/bonusItems.js';
import { init as initBackgroundImage } from './features/sitewide/backgroundImage.js';
import { init as initThemeVariables } from './features/sitewide/themeVariables.js';
import { init as initFreeRobloxPlusThemes } from './features/sitewide/freeRobloxPlusThemes.js';
import { init as initVoiceBanIndicator } from './features/sitewide/voiceBanIndicator.js';
import { initNotificationCenter as initReceiveRobuxNotificationCenter } from './features/plus/sendRobux.js';
import { initSitewide as initSitewideAppThemesOnProfiles } from './features/profile/appThemesOnProfiles.js';
import { init as initQuickPrivacyTogglesNav } from './features/navigation/privacyToggles.js';
import { init as initFriendsNav } from './features/navigation/friendsNav.js';
import { init as initMessagesNav } from './features/navigation/messagesNav.js';
import { init as initAccountSwitcher } from './features/navigation/accountSwitcher.js';
import { init as initCustomScrollbar } from './features/sitewide/customScrollbar.js';
import { init as initRoValraIncidentTracker } from './features/navigation/serviceincidentnotice.js';
import { init as initRoGoldWarning } from './features/sitewide/roGoldWarning.js';
import { init as initRemoveDownloadButton } from './features/sitewide/removeDownloadButton.js';

// Avatar
import { init as initAvatarFilters } from './features/avatar/filters.js';
import { init as initR6Warning } from './features/avatar/R6Warning.js';
import { init as initAvatarRotator } from './features/avatar/avatarRotator.js';
import { init as initMultiEquip } from './features/avatar/multiEquip.js';
import { init as initBodyColors } from './features/avatar/bodyColors.js';
import { init as initBodyCategories } from './features/avatar/bodyCategories.js';
import { init as initGameOutfits } from './features/avatar/gameOutfits.js';
import { init as initAdvancedAvatarTab } from './features/avatar/advancedTab.js';

// Catalog
import { init as initBetterGraphs } from './features/catalog/betterGraphs.js';
import { init as initItemSales } from './features/catalog/itemsales.js';
import { init as init40Method } from './features/catalog/40method.js';
import { init as initDependencies } from './features/catalog/depenencies.js';
import { init as initPriceFloor } from './features/catalog/pricefloor.js';
import { init as initCatalogBannerTest } from './features/catalog/bannerTest.js';
import { init as initParentItem } from './features/catalog/ParentItem.js';
import { init as initPurchasePrompt } from './features/catalog/purchasePrompt.js';
import { init as initRecentlyViewed } from './features/catalog/recentlyViewed.js';
import { init as initHeroUnits } from './features/catalog/heroUnits.js';
import { init as initRoValraAds } from './features/catalog/rovalraAds.js';
import { init as initRoValraAdBadge } from './features/catalog/rovalraAdBadge.js';
import { init as initFortyMethodIndicator } from './features/catalog/fortyMethodIndicator.js';
import { init as initItemTrading } from './features/catalog/ItemTrading.js';
import { init as initLastEquipped } from './features/catalog/lastEquipped.js';
import { init as initOwnedSince } from './features/catalog/ownedSince.js';
import { init as initImprovedAttributes } from './features/catalog/improvedAttributes.js';
import { init as initOwnedItemPrice } from './features/catalog/ownedItemPrice.js';
import { init as initItemRender } from './features/catalog/ItemRender.js';
import { init as initFriendOwnership } from './features/catalog/friendOwnership.js';
import { init as initHiddenCatalog } from './features/catalog/hiddenCatalog.js';

// Games
import { init as initBotDetector } from './features/games/about/botDetector.js';
import { init as initAiDisclosure } from './features/games/about/aiDisclosure.js';
import { init as initQuickPlay } from './features/games/quickplay.js';
import { init as initHiddenBadges } from './features/games/hiddenBadges.js';
import { init as initBadgeLayoutToggle } from './features/games/badgeLayoutToggle.js';
import { init as initBadgeOwnership } from './features/games/badgeOwnership.js';
import { init as initBadgeEarnedDate } from './features/games/badgeEarnedDate.js';
import { init as initBadgeSort } from './features/games/badgeSort.js';
import { init as initGameStatTimestamps } from './features/games/gameStatTimestamps.js';
import { init as initFreeBadgeQuota } from './features/games/freeBadgeQuota.js';
import { init as initServerList } from './features/games/serverlist/serverlist.js';
import { initRecentServers } from './features/games/serverlist/recentservers.js';
import { init as initRegionPlayButton } from './features/games/RegionPlayButton.js';
import { init as initHidePlayInBrowser } from './features/games/hidePlayInBrowser.js';
import { init as initSubplaces } from './features/games/tab/Subplaces.js';
import { initServerIdExtraction } from './core/games/servers/serverids.js';
import { init as initGameTrailers } from './features/games/thumbnails/gametrailers.js';
import { init as initThumbnailAltText } from './features/games/thumbnails/altText.js';
import { init as initGameBanner } from './core/ui/games/banner.js';
import { init as bannertest } from './features/games/banner.js';
import { init as quickOutfits } from './features/games/actions/quickOutfits.js';
import { init as initDevProductLoader } from './features/games/tab/DevProducts.js';
import { init as initShopOffers } from './features/games/tab/shopOffers.js';
import { init as initDeveloperProductsSection } from './features/games/DeveloperProductsSection.js';
import { init as initDeveloperProductAutoBuy } from './features/games/developerProductAutoBuy.js';
import { init as initBtrDonationWarning } from './features/games/btrDonationWarning.js';
import { init as initHeatmap } from './features/games/tab/updateHistory.js';
import { init as initTotalSpentGames } from './features/games/tab/totalSpentGames.js';
import { init as initEvents } from './features/games/about/events.js';
import { init as initUnderReviewPill } from './features/games/underReviewPill.js';
import { init as initServerControls } from './features/games/serverControls.js';
import { init as initFriendsPlayed } from './features/games/friendsPlayed.js';
// transactions
import { init as initTotalSpent } from './features/transactions/totalspent.js';
import { init as initSpending } from './features/transactions/spending.js';
import { init as initRevenue } from './features/transactions/revenue.js';
import { init as initPendingRobuxTrans } from './features/transactions/pendingRobuxTrans.js';
import { init as initTotalEarned } from './features/transactions/totalearned.js';
// Trading
import { init as initConfirmTrade } from './features/trading/confirmtrade.js';
import { init as initItemValues } from './features/trading/itemValues.js';
import { init as initTradePreview } from './features/trading/tradePreview.js';
import { init as initTradeCompletedDate } from './features/trading/tradeCompletedDate.js';
import { init as initTradeFilter } from './features/trading/tradefilter.js';
import { init as initTradeSearch } from './features/trading/tradeSearch.js';
import { init as initTradeProof } from './features/trading/tradeProof.js';
import { init as initBlockUser } from './features/trading/blockUser.js';
import { init as initSendTrade } from './features/trading/sendTrade.js';
import { init as initRecentTradeItems } from './features/trading/recentTradeItems.js';
import { init as initTradeQuickActions } from './features/trading/tradeQuickActions.js';
// group
import { init as initHiddenGroupGames } from './features/groups/hiddenGroupGames.js';
import { init as initAntiBots } from './features/groups/Antibots.js';
import { init as initPendingRobux } from './features/groups/pendingRobux.js';
import { init as initDraggableGroups } from './features/groups/draggableGroups.js';
import { init as initBulkLeaveGroups } from './features/groups/bulkLeave.js';
import {
    init as initPendingGroupsTab,
    resetTabOutsideCommunities as resetPendingGroupsTab,
} from './features/groups/pendingGroupsTab.js';
import { init as initPlaceVisits } from './features/groups/placevisits.js';
import { init as initGroupCreateDate } from './features/groups/createDate.js';
import { init as initGroupPendingFunds } from './features/groups/groupPendingFunds.js';
import { init as initGroupFundsPill } from './features/groups/groupFundsPill.js';
// Plus
import { init as initRobloxPlusStats } from './features/plus/stats.js';
import { init as initRobloxPlusTransferLimits } from './features/plus/transferLimits.js';
import { init as initRobloxPlusReferral } from './features/plus/referral.js';
// Profile
import { init as initDonationLink } from './features/profile/header/donationlink.js';
import { init as initRap } from './features/profile/header/rap.js';
import { init as initInstantJoiner } from './features/profile/header/instantjoiner.js';
import { init as initOutfits } from './features/profile/outfits.js';
import { init as initPrivateServers } from './features/profile/privateserver.js';
import { init as initRovalraBadges } from './features/profile/header/RoValraBadges.js';
import { init as initUserGames } from './features/profile/hiddengames.js';
import { init as initGroupRole } from './features/profile/grouprole.js';
import { init as initPrivateServerControls } from './features/games/privateserver.js';
import { init as initHidePrivateServers } from './features/games/hidePrivateServers.js';
import { init as initPinPrivateServers } from './features/games/pinPrivateServers.js';
import { init as initPlusPrivateServerTooltip } from './features/games/plusPrivateServerTooltip.js';
import { init as initAutoFriendsAllowed } from './features/games/autoFriendsAllowed.js';
import { init as initPreviousPrice } from './features/sitewide/PreviousPrice.js';
import { init as initCategorizeWearing } from './features/profile/categorizeWearing.js';
import { init as initBannedUsers } from './features/profile/bannedusers.js';
import { init as initTrustedFriends } from './features/profile/trustedfriends.js';
import { init as initProfileRender } from './features/profile/header/ProfileRender.js';
import { init as initProfileTestTab } from './features/profile/testTab.js';
import { init as initProfileShowcase } from './features/profile/showcase.js';
import { init as initProfilePlaytime } from './features/profile/playtime.js';
import { init as initStatus } from './features/profile/header/status.js';
import { init as initLastPlayed } from './features/profile/header/lastplayed.js';
import { init as initProfileViews } from './features/profile/header/profileViews.js';
import { init as initCreatorStats } from './features/profile/header/creatorStats.js';
import { init as initProfilePronouns } from './features/profile/header/pronouns.js';
import { init as initFollowsYou } from './features/profile/header/followsYou.js';
import { init as initProfileNotes } from './features/profile/header/profileNotes.js';
import { init as initCurrentlyPlayingSubplace } from './features/profile/header/currentlyPlayingSubplace.js';
import { init as initIdVerificationBadge } from './features/profile/header/idVerificationBadge.js';
import { init as initAgeVerificationBadge } from './features/profile/header/ageVerificationBadge.js';
import { init as initFriendsSince } from './features/profile/friends/friendsSince.js';
import { init as initFriendRequestFilters } from './features/profile/friends/friendRequestFilters.js';
import { init as initFriendRequestCards } from './features/profile/friends/friendRequestCards.js';
import { init as initHideIgnoreAllRequests } from './features/profile/friends/hideIgnoreAllRequests.js';
import { init as initMutualFriends } from './features/profile/friends/mutualFriends.js';
import { init as initUnfriend } from './features/profile/friends/unfriend.js';
import { init as initUnfriendDetector } from './features/profile/friends/unfriendDetector.js';
import { init as initBulkBadgeRemover } from './features/profile/badges/bulkRemover.js';
import { init as initProfileBackground } from './features/profile/header/profileBackground.js';
import { init as initAvatarDownload } from './features/profile/header/avatarDownload.js';
import { init as initAvatarBorder } from './features/profile/avatarBorder.js';
import { init as initProfileFrame } from './features/profile/profileFrame.js';
import { init as initImprovedAvatarCard } from './features/profile/improvedAvatarCard.js';
import { init as initRobuxIcons } from './core/ui/robuxIcon.js';
import { init as initMoreRobuxDigits } from './features/sitewide/moreRobuxDigits.js';
import { init as initPurchasePromptItemId } from './core/catalog/purchasePromptItemId.js';
import { init as initCurrencyTransfer } from './features/profile/currencytransfer.js';
import { init as initGroupFilters } from './features/profile/groupFilters.js';
import { init as initUsernameColor } from './features/profile/header/usernameColor.js';
import { init as initDisplayNameGradient } from './features/profile/header/displayNameGradient.js';
import { init as initProfileCustomization } from './features/profile/profileCustomization.js';
import { init as initProfileEditFeatures } from './core/profile/profileEdit.js';
import './features/profile/profileBadges.js';
import { init as initSocialLinks } from './features/profile/socialLinks.js';
import { initProfileButton as initSendRobuxProfileButton } from './features/plus/sendRobux.js';
import { initProfile as initProfileAppThemesOnProfiles } from './features/profile/appThemesOnProfiles.js';

// Settings
import { init as initSettingsPage } from './features/settings/index.js';
import { init as initFirstAccount } from './features/settings/roblox/firstAccount.js';
import { init as initLegacyThemeSwitcher } from './features/settings/roblox/legacyThemeSwitcher.js';
// Home
import { init as initAccurateContinue } from './features/home/accurateContinue.js';
import { init as initHomeLayout } from './features/home/homeLayout.js';
import { init as initCustomThemeEditor } from './features/home/customThemeEditor.js';
import { init as initFriendLabels } from './features/home/friendLabels.js';
import { init as initFriendLabelsFriendsPage } from './features/profile/friends/friendLabelsFriendsPage.js';
import { init as initUnderratedGamesHome } from './features/home/underratedGames.js';
import { init as initGameBookmarks } from './features/games/gameBookmarks.js';
import { init as initFavoriteGamesManager } from './features/settings/favoriteGames.js';
import { init as initFavoriteGamesPlaces } from './features/settings/favoriteGamesPlaces.js';
import { init as initBookmarkedGames } from './features/home/bookmarkedGames.js';
import { init as initPlaytime } from './features/home/playtime.js';
import { init as initSduiExtraSorts } from './features/home/sduiExtraSorts.js';
import { init as initHideAddFriendsButton } from './features/home/hideAddFriendsButton.js';
import { init as initFriendsCarouselRedesign } from './features/home/friendsCarouselRedesign.js';
import { init as initHomeGreeting } from './features/home/homeGreeting.js';
import { init as initPinnedFriends } from './features/sitewide/pinnedFriends.js';
import { loadIconFontsForStrictCsp } from './core/ui/iconFonts.js';
// create
import { init as initCreateDownload } from './features/create.roblox.com/download.js';
import { init as initOffSaleCreatePage } from './features/create.roblox.com/offSaleCreatePage.js';
import { init as initDevexEstimate } from './features/create.roblox.com/devexEstimate.js';
import { init as initFavoriteAsset } from './features/create.roblox.com/favoriteAsset.js';
import { init as initVersionHistoryDownload } from './features/create.roblox.com/versionHistoryDownload.js';
import { init as initAnimatedImageDownload } from './features/create.roblox.com/animatedImageDownload.js';
import { init as initCatalogExplorer } from './features/catalog/explorer.js';
import {
    enforceSettingOverrides,
    loadSettings,
} from './core/settings/handlesettings.js';
import { refreshRemoteSettingLocks } from './core/settings/remoteSettingLocks.js';
// buy page
import { initBuyRobuxPage as initSendRobuxBuyPage } from './features/plus/sendRobux.js';

let pageLoaded = false;
let lastPath = window.location.pathname.toLowerCase();
const initializedPersistentFeatures = new Set();

const featureRoutes = [
    // Generic features that run on most pages
    {
        paths: ['*'],
        once: true,
        features: [
            initSettingsPage,
            initGameBookmarks,
            initFavoriteGamesManager,
            initFavoriteGamesPlaces,
            initQuickPlay,
            initEasterEggLinks,
            initCssFixes,
            initWhatAmIJoining,
            initRevertLogo,
            initServerListener,
            initOnboarding,
            initUpdateChangelog,
            initVideoTest,
            initStreamerMode,
            initMarkDownTest,
            initPrivateApiDocs,
            initTests,
            initBirthdayTracker,
            initServerTracker,
            initFriendsListTracking,
            initUnfriendDetectorTracking,
            initUnfriendDetector,
            initTransactionsTracking,
            initBadgesTracking,
            initAvatarInventoryTracking,
            initUserCurrencyTracking,
            initAuthenticatedUserLanguageTracking,
            initPlaytimeTracker,
            initCopyId,
            initRichRobloxLinks,
            initViewIds,
            initBetaPrograms,
            initPreviousPrice,
            initQuickSearch,
            initRenderTest,
            initPrivateGames,
            initBannedUsers,
            initGroupFunds,
            initTransactionsLink,
            initWebClientLink,
            initRoValraStoreLink,
            initStatus,
            initCustomFont,
            initCyrillicFont,
            initCustomFavicon,
            initCursorBuddy,
            initRobuxIcons,
            initMoreRobuxDigits,
            initProfileBackground,
            initAvatarBorder,
            initDisplayNameGradient,
            initPurchasePromptItemId,
            initCurrentlyPlayingSubplace,
            initUrlTracker,
            initModernIcons,
            initLessPlus,
            initKidsTheme,
            initKidsThemeText,
            initRoblox2016Theme,
            initCustomRobloxBanner,
            initSidebarCollapse,
            initSidebarLayout,
            initHideFriendRequestCount,
            initHideMessageCount,
            initDebugOverlay,
            initChannelOverlay,
            initServerLocationOverlay,
            initCloudPlay,
            initVoiceBanIndicator,
            initTopbarLayout,
            initFriendUsernames,
            initRobloxAdminBadges,
            initWideTilePlayerCounts,
            initBackgroundImage,
            initFreeRobloxPlusThemes,
            initCustomThemeEditor,
            initThemeVariables,
            initReceiveRobuxNotificationCenter,
            initGameOutfits,
            initSitewideAppThemesOnProfiles,
            initQuickPrivacyTogglesNav,
            initFriendsNav,
            initMessagesNav,
            initAccountSwitcher,
            initCustomScrollbar,
            initRoValraIncidentTracker,
            initRoGoldWarning,
            initRemoveDownloadButton,
        ],
    },
    // pretty much just the 40% method
    {
        paths: ['/catalog', '/bundles', '/game-pass', '/games'],
        features: [init40Method, initPurchasePrompt, initDonationLink],
    },
    {
        paths: ['/developer-product/'],
        features: [initPurchasePrompt, initDeveloperProductAutoBuy],
    },
    // Game pass viewer for 404 pages
    {
        paths: ['/game-pass/'],
        features: [initGamePassViewer],
    },
    {
        paths: [
            '/catalog',
            '/bundles/',
            '/hidden-catalog/',
            '/hidden-bundles/',
        ],
        features: [initHiddenCatalog],
    },
    // Catalog and bundle pages
    {
        paths: ['/catalog', '/bundles'],
        features: [
            initBetterGraphs,
            initDependencies,
            initItemSales,
            initPriceFloor,
            initCatalogBannerTest,
            initParentItem,
            initItemTrading,
            initLastEquipped,
            initOwnedSince,
            initImprovedAttributes,
            initOwnedItemPrice,
            initItemRender,
            initFriendOwnership,
            initCatalogExplorer,
            initRecentlyViewed,
            initHeroUnits,
            initRoValraAds,
            initRoValraAdBadge,
            initFortyMethodIndicator,
        ],
    },
    // Avatar pages
    {
        paths: ['/looks'],
        features: [initItemRender],
    },
    // Group pages
    {
        paths: ['/communities/'],
        features: [
            initHiddenGroupGames,
            initAntiBots,
            initPendingRobux,
            initDraggableGroups,
            initPlaceVisits,
            initGroupCreateDate,
            initGroupPendingFunds,
            initGroupFundsPill,
            initItemRender,
            initRevenue,
        ],
    },
    {
        paths: ['*'],
        features: [resetPendingGroupsTab],
    },
    // Communities list page (My Communities) — matches /communities and /communities/...
    {
        paths: ['/communities'],
        features: [initBulkLeaveGroups, initPendingGroupsTab],
    },
    // Game pages
    {
        paths: ['/games/'],
        features: [
            initDeveloperProductsSection,
            initGameBanner,
            initServerIdExtraction,
            initBotDetector,
            initAiDisclosure,
            initServerList,
            initRegionPlayButton,
            initHidePlayInBrowser,
            bannertest,
            initGameTrailers,
            initThumbnailAltText,
            quickOutfits,
            initRecentServers,
            initPrivateServerControls,
            initHidePrivateServers,
            initPinPrivateServers,
            initHeatmap,
            initPlusPrivateServerTooltip,
            initAutoFriendsAllowed,
            initCatalogExplorer,
            initUnderReviewPill,
            initServerControls,
            initFriendsPlayed,
            initGameStatTimestamps,
        ],
    },
    // private games and game pages
    {
        paths: ['/games/', '/private-games'],
        features: [
            initFreeBadgeQuota,
            initDevProductLoader,
            initShopOffers,
            initSubplaces,
            initTotalSpentGames,
            initEvents,
            initHiddenBadges,
            initBadgeLayoutToggle,
            initBadgeOwnership,
            initBadgeEarnedDate,
            initBadgeSort,
            initStoreSaleFilter,
        ],
    },
    {
        paths: ['/badges/'],
        features: [initBadgeEarnedDate],
    },
    // Donation store page
    {
        paths: ['/games/store-section/'],
        features: [initBtrDonationWarning],
    },
    // Private games page and unavailable game redirects
    {
        paths: ['/games/', '/private-games/'],
        features: [initPrivateGames],
    },
    // avatar
    {
        paths: ['/my/avatar'],
        features: [
            initAvatarFilters,
            initR6Warning,
            initAvatarRotator,
            initMultiEquip,
            initBodyColors,
    initBodyCategories,
            initAdvancedAvatarTab,
        ],
    },
    // Roblox Plus Page
    {
        paths: ['/plus'],
        features: [
            initRobloxPlusStats,
            initRobloxPlusTransferLimits,
            initRobloxPlusReferral,
        ],
    },
    // User profile pages
    {
        paths: ['/users/'],
        features: [
            initDonationLink,
            initImprovedAvatarCard,
            initProfileFrame,
            initRap,
            initInstantJoiner,
            initOutfits,
            initPrivateServers,
            initUserGames,
            initTrustedFriends,
            initProfileRender,
            initProfileTestTab,
            initProfileShowcase,
            initProfilePlaytime,
            initIdVerificationBadge,
            initAgeVerificationBadge,
            initFriendsSince,
            initFriendLabelsFriendsPage,
            initFriendRequestFilters,
            initFriendRequestCards,
            initHideIgnoreAllRequests,
            initMutualFriends,
            initUnfriend,
            initBulkBadgeRemover,
            initLastPlayed,
            initProfilePronouns,
            initFollowsYou,
            initProfileNotes,
            initCreatorStats,
            initProfileViews,
            initCurrentlyPlayingSubplace,
            initGroupRole,
            initCurrencyTransfer,
            initGroupFilters,
            initAvatarDownload,
            initProfileCustomization,
            initSocialLinks,
            initSendRobuxProfileButton,
            initProfileAppThemesOnProfiles,
        ],
    },
    {
        paths: ['/users/profile/edit'],
        features: [initProfileEditFeatures],
    },
    {
        paths: ['/users/', '/banned-users/'],
        features: [initCategorizeWearing, initRovalraBadges, initUsernameColor],
    },
    {
        paths: ['/deleted-users/'],
        features: [initUsernameColor],
    },

    // Transactions page
    {
        paths: ['/transactions'],
        features: [
            initTotalSpent,
            initSpending,
            initRevenue,
            initPendingRobuxTrans,
            initTotalEarned,
        ],
    },
    {
        paths: ['/upgrades/paymentmethods'],
        features: [initPaymentMethodBonusItems],
    },
    // Trading
    {
        paths: ['/trades', '/trade', '/users'],
        features: [
            initConfirmTrade,
            initItemValues,
            initTradePreview,
            initTradeFilter,
            initTradeSearch,
            initTradeProof,
            initBlockUser,
            initSendTrade,
            initRecentTradeItems,
            initTradeQuickActions,
            initTradeCompletedDate,
        ],
    },

    // Moderation Panel
    {
        paths: ['/moderation'],
        features: [initModeration],
    },
    // create
    {
        paths: ['/dashboard/creations/experiences'],
        features: [initDevexEstimate],
    },
    {
        paths: ['/dashboard/creations'],
        features: [initVersionHistoryDownload],
    },
    {
        paths: ['/store/asset'],
        features: [
            initOffSaleCreatePage,
            initCreateDownload,
            initFavoriteAsset,
            initAnimatedImageDownload,
            initCatalogExplorer,
        ],
    },
    {
        paths: ['/home'],
        features: [
            initHomeLayout,
            initSduiExtraSorts,
            initBookmarkedGames,
            initPlaytime,
            initUnderratedGamesHome,
            initAccurateContinue,
            initHideAddFriendsButton,
            initFriendLabels,
            initFriendsCarouselRedesign,
            initPinnedFriends,
            initHomeGreeting,
        ],
    },
    {
        paths: ['/my/account'],
        features: [initFirstAccount, initLegacyThemeSwitcher],
    },
    // Scam prevention
    {
        paths: ['/NewLogin', '/Login'],
        features: [initLoginBanner],
    },
    // Buy Robux Page
    {
        paths: ['/upgrades/robux'],
        features: [initSendRobuxBuyPage],
    },
];

const startTime = performance.now();
let lastGamePageHashbangHash = null;

function isGamePagePath(pathname = window.location.pathname) {
    return /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/games\//i.test(pathname);
}

function getHashbangStrippedVariants(hash) {
    if (!hash.startsWith('#!')) return [];

    const fragment = hash.slice(2);
    const strippedFragment = fragment.startsWith('/')
        ? fragment.slice(1)
        : fragment;

    return [`#${strippedFragment}`, `#/${strippedFragment}`];
}

function normalizeGamePageHash() {
    if (!isGamePagePath()) {
        lastGamePageHashbangHash = null;
        return false;
    }

    const currentHash = window.location.hash;

    if (!currentHash) {
        lastGamePageHashbangHash = null;
        return false;
    }

    if (currentHash.startsWith('#!')) {
        lastGamePageHashbangHash = currentHash;
        return false;
    }

    if (!lastGamePageHashbangHash) return false;

    const strippedVariants = getHashbangStrippedVariants(
        lastGamePageHashbangHash,
    );
    if (!strippedVariants.includes(currentHash)) {
        lastGamePageHashbangHash = null;
        return false;
    }

    const oldUrl = window.location.href;
    window.history.replaceState(
        history.state,
        '',
        `${window.location.pathname}${window.location.search}${lastGamePageHashbangHash}`,
    );
    window.dispatchEvent(
        new HashChangeEvent('hashchange', {
            oldURL: oldUrl,
            newURL: window.location.href,
        }),
    );
    return true;
}

function runFeaturesForPage() {
    const path = window.location.pathname.toLowerCase();
    const normalizedPath = path.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//, '/');
    const featuresRunThisPass = new Set();

    featureRoutes.forEach((route) => {
        if (
            route.paths.some((p) => {
                const lowerP = p.toLowerCase();
                return (
                    lowerP === '*' ||
                    path.startsWith(lowerP) ||
                    normalizedPath.startsWith(lowerP)
                );
            })
        ) {
            if (route.features && Array.isArray(route.features)) {
                route.features.forEach((init) => {
                    if (featuresRunThisPass.has(init)) return;
                    if (route.once && initializedPersistentFeatures.has(init)) {
                        return;
                    }

                    featuresRunThisPass.add(init);
                    if (route.once) initializedPersistentFeatures.add(init);

                    try {
                        init();
                    } catch (error) {
                        console.error('RoValra: Feature init failed', error);
                    }
                });
            }
        }
    });
}

async function initializePage() {
    if (window.top !== window.self || pageLoaded) return;
    pageLoaded = true;

    initializeObserver();
    const observerStatus = startObserving();

    getValidAccessToken(false, false).catch((error) =>
        console.error('RoValra: OAuth token initialization failed', error),
    );
    startAuthFavoriteCleanupMonitor();

    const runSettingsMaintenance = () => {
        refreshRemoteSettingLocks()
            .catch((error) =>
                console.error(
                    'RoValra: Failed to refresh remote settings config.',
                    error,
                ),
            )
            .finally(() =>
                enforceSettingOverrides().catch((error) =>
                    console.error(
                        'RoValra: Failed to enforce setting overrides.',
                        error,
                    ),
                ),
            );
    };

    const scheduleSettingsMaintenance = () => {
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(runSettingsMaintenance, { timeout: 5000 });
            return;
        }

        setTimeout(runSettingsMaintenance, 0);
    };

    const startFeatures = async () => {
        const featureStartTime = performance.now();

        await t('__i18n_ready__').catch((error) =>
            console.error('RoValra: Locale initialization failed.', error),
        );
        enforceSettingOverrides().catch((error) =>
            console.error(
                'RoValra: Failed to enforce setting overrides.',
                error,
            ),
        );
        loadSettings()
            .then((settings) => {
                document.dispatchEvent(
                    new CustomEvent('rovalra:settingsState', {
                        detail: {
                            disableThumbnailBackground:
                                settings.disableThumbnailBackground === true,
                            disableThumbnailProfileFrame:
                                settings.disableThumbnailProfileFrame === true,
                            deeplinkLaunchOverrideEnabled:
                                settings.deeplinkLaunchOverrideEnabled === true,
                        },
                    }),
                );
            })
            .catch((error) =>
                console.error('RoValra: Failed to load settings.', error),
            );
        runFeaturesForPage();
        scheduleSettingsMaintenance();

        const endTime = performance.now();

        console.log(
            `%cRoValra Initialized`,
            'font-size: 1.5em; color: #FF4500;',
            `\n(Observer: ${observerStatus})` +
                `\nFeature Load Time: ${(endTime - featureStartTime).toFixed(2)}ms` +
                `\nTotal Load Time: ${(endTime - startTime).toFixed(2)}ms`,
        );
    };

    // preload stuff
    const builderIconsReg = document.createElement('link');
    builderIconsReg.rel = 'preload';
    builderIconsReg.href =
        'https://www.rovalra.com/static/fonts/BuilderIcons-Regular.woff2';
    builderIconsReg.as = 'font';
    builderIconsReg.type = 'font/woff2';
    builderIconsReg.crossOrigin = 'anonymous';
    const builderIconsFill = document.createElement('link');
    builderIconsFill.rel = 'preload';
    builderIconsFill.href =
        'https://www.rovalra.com/static/fonts/BuilderIcons-Filled.woff2';
    builderIconsFill.as = 'font';
    builderIconsFill.type = 'font/woff2';
    builderIconsFill.crossOrigin = 'anonymous';
    const rovalraIconsWOFF = document.createElement('link');
    rovalraIconsWOFF.rel = 'preload';
    rovalraIconsWOFF.href =
        'https://www.rovalra.com/static/fonts/RoValraIcons.woff2';
    rovalraIconsWOFF.as = 'font';
    rovalraIconsWOFF.type = 'font/woff2';
    rovalraIconsWOFF.crossOrigin = 'anonymous';
    const googleIcons = document.createElement('link');
    googleIcons.rel = 'preload';
    googleIcons.href =
        'https://fonts.googleapis.com/icon?family=Material+Icons+Outlined|Material+Icons&display=swap';
    googleIcons.rel = 'stylesheet';
    googleIcons.crossOrigin = 'anonymous';

    if (document.head) {
        document.head.append(
            googleIcons,
            rovalraIconsWOFF,
            builderIconsReg,
            builderIconsFill,
        );
    } else {
        const docObserverForHead = new MutationObserver((_, obs) => {
            if (document.head) {
                obs.disconnect();
                document.head.append(
                    googleIcons,
                    rovalraIconsWOFF,
                    builderIconsReg,
                    builderIconsFill,
                );
            }
        }); //Verified
        docObserverForHead.observe(document.documentElement, {
            childList: true,
        });
    }

    loadIconFontsForStrictCsp();

    if (document.body) {
        startFeatures().catch((error) =>
            console.error('RoValra: Feature initialization failed', error),
        );
    } else {
        const docObserverForBody = new MutationObserver((_, obs) => {
            if (document.body) {
                obs.disconnect();
                startFeatures().catch((error) =>
                    console.error(
                        'RoValra: Feature initialization failed',
                        error,
                    ),
                );
            }
        }); //Verified
        docObserverForBody.observe(document.documentElement, {
            childList: true,
        });
    }
}

async function handleUrlChange() {
    const currentPath = window.location.pathname.toLowerCase();

    if (currentPath !== lastPath) {
        console.log(
            `%cRoValra: URL changed from ${lastPath} to ${currentPath}`,
            'color: #FF4500;',
        );
        lastPath = currentPath;

        runFeaturesForPage();
        window.dispatchEvent(new CustomEvent('rovalra:urlChanged'));
    }
}

function setupUrlChangeListeners() {
    const originalPushState = history.pushState;
    const originalReplaceState = history.replaceState;

    history.pushState = function (...args) {
        originalPushState.apply(this, args);
        normalizeGamePageHash();
        handleUrlChange();
    };

    history.replaceState = function (...args) {
        originalReplaceState.apply(this, args);
        normalizeGamePageHash();
        handleUrlChange();
    };

    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', normalizeGamePageHash);

    setInterval(() => {
        if (window.location.pathname.toLowerCase() !== lastPath) {
            handleUrlChange();
        }
    }, 500);

    normalizeGamePageHash();
}

initializePage();
setupUrlChangeListeners();
