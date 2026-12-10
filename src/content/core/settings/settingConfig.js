import {
    DEVEX_PAYOUT_METHOD_OPTIONS,
    ROBUX_FIAT_ESTIMATE_DEFAULT_GRADIENT,
    TRANSACTION_FIAT_CURRENCY_OPTIONS,
    TRANSACTION_FIAT_RATE_OPTIONS,
} from '../transactions/fiatConfig.js';
import { DEFAULT_BACKGROUND_IMAGE } from '../backgroundImage.js';
import { DEFAULT_THEME_VARIABLES } from '../themeVariables.js';
import { getTranslationProgress } from '../locale/translationProgress.js';

function languageLabel(label, language) {
    const progress = getTranslationProgress(language);
    return progress === null ? label : `${label} (${progress}%)`;
}

// Settings config (not developer settings)

export const SETTINGS_CONFIG = {
    RoValra: {
        title: 'RoValra',
        hidden: true,
        settings: {
            rovalraLanguage: {
                label: 'RoValra Language',
                contributors: [1564574922],
                description: [
                    'Manually configure a language for RoValra. Some translations may be missing.',
                    // it works on the setting page only once it figures out the language from other pages' URLs
                    'The page will reload to apply changes. Might not work immediately on the settings page.',
                    'We do not promise up to date translations. These translations are translated by the community, we cannot promise 100% accuracy ',
                ],
                type: 'select',
                options: [
                    {
                        label: languageLabel('English', 'en'),
                        value: 'en',
                    },
                    {
                        label: languageLabel('Russian (Русский)', 'ru'),
                        value: 'ru',
                    },
                    {
                        label: languageLabel('German (Deutsch)', 'de'),
                        value: 'de',
                    },
                    {
                        label: languageLabel(
                            'Brazilian Portuguese (Português (Brasil))',
                            'pt',
                        ),
                        value: 'pt',
                    },
                    {
                        label: languageLabel('French (Français)', 'fr'),
                        value: 'fr',
                    },
                    {
                        label: languageLabel('Polish (Polski)', 'pl'),
                        value: 'pl',
                    },
                    {
                        label: languageLabel('Romanian (Română)', 'ro'),
                        value: 'ro',
                    },
                    {
                        label: languageLabel(
                            'Indonesian (Bahasa Indonesia)',
                            'id',
                        ),
                        value: 'id',
                    },
                    {
                        label: languageLabel('Spanish (Español)', 'es'),
                        value: 'es',
                    },
                    {
                        label: languageLabel('French (Français)', 'fr'),
                        value: 'fr',
                    },

                    {
                        label: languageLabel(
                            'Traditional Chinese (繁體中文)',
                            'zh_TW',
                        ),
                        value: 'zh_TW',
                    },
                    {
                        label: languageLabel(
                            'Simplified Chinese (简体中文)',
                            'zh_CN',
                        ),
                        value: 'zh_CN',
                    },
                    {
                        label: languageLabel('Arabic (عربي)', 'ar'),
                        value: 'ar',
                    },
                    {
                        label: languageLabel('Vietnamese (Tiếng Việt)', 'vi'),
                        value: 'vi',
                    },
                    { label: 'Automatic', value: 'auto' },
                ],
                default: 'en',
            },
            rovalraVersion: {
                label: `RoValra Version: v${chrome.runtime.getManifest().version}`,
                type: 'yay',
                hideContributors: true,
            },
        },
    },
    Marketplace: {
        title: 'Marketplace',
        settings: {
            betterGraphsEnabled: {
                label: 'Better Graphs',
                description: [
                    'Replaces the price chart of limited items with one graph RAP and volume, with full history and series you can hide.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['2239549101'],
            },
            itemSalesEnabled: {
                label: 'Item Sales',
                contributors: [447170745],
                description: [
                    'This shows the most up to date sales and revenue data we have.',
                    'The sales data is very likely to be inaccurate on items that are for sale, but very likely to be correct on offsale items.',
                ],
                deprecated: 'Sale stats are very old and now inaccurate.',
                type: 'checkbox',
                default: false,
            },
            SaveLotsRobuxEnabledv1: {
                label: 'Save 10%-40% Robux on Purchases',
                description: [
                    'This adds a button allowing you to save 40% on items on the marketplace.',
                    'Keep in mind, a group is required for this to work.',

                    "**When buying something there will be a 'Save X Robux' Button which when pressed will set up the experience required for it to work for you, if not already set up.**",
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    RobuxPlaceId: {
                        label: 'Place ID to use for the 10%-40% Robux back',
                        description: [
                            'It is best not to modify this, as the feature automatically sets the correct place ID when used.',
                            "**Don't change this unless you know what you're doing.**",
                        ],
                        type: 'input',
                        default: null,
                        placeholder: 'Enter Place ID here...',
                    },
                    configureGame: {
                        label: 'Configure Experience',
                        description:
                            'Open the setup to configure an experience for the 40% method without needing to be in a purchase flow.',
                        type: 'button',
                        buttonText: 'Open Setup',
                        event: 'rovalra:open40methodSetup',
                    },
                    fortyMethodIndicatorEnabled: {
                        label: '40% Method Indicator',
                        description: [
                            'Shows if an item supports the 40% method on its thumbnail.',
                        ],
                        type: 'checkbox',
                        default: false,
                        contributors: ['2239549101'],
                    },
                    useSoberSupportDeeplinks: {
                        label: 'Use Roblox deeplinks for Sober support',
                        description:
                            'This is less stable and should only be used if on sober',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            hiddenCatalogEnabled: {
                label: 'View Hidden / Moderated Items',
                description: [
                    'This recreates the item page of avatar items and bundles that are hidden from the Marketplace, like archived, unreleased or moderated items.',
                    'You can view them through **/hidden-catalog/ITEM_ID** and **/hidden-bundles/BUNDLE_ID**, and opening a hidden item or bundle will automatically take you there.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    hiddenCatalogDetectionFallbackEnabled: {
                        label: 'Use Robust Hidden Item Detection',
                        description: [
                            "This makes sure it can identify when you're trying to view a hidden or moderated item.",
                            'Without this, it may fail to show hidden item pages when you open their links directly.',
                        ],
                        type: 'checkbox',
                        default: false,
                        requiredPermissions: ['webRequest'],
                    },
                },
            },
            marketplace3DRenderEnabledV2: {
                label: 'Enable Custom 3D Marketplace Item Renderer',
                description: [
                    'Adds a try-on preview when hovering over items and adds a feature-rich 3D renderer to item pages.',
                    'This feature was made possible because of {{[RoAvatar](https://github.com/steinann/RoAvatar) githubLink}} ❤️',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['126448532'],
                childSettings: {
                    marketplace3DRenderHoverPreviewDisabled: {
                        label: 'Disable Hover Preview',
                        description:
                            'Disables the 3D try-on preview when hovering over marketplace items.',
                        type: 'checkbox',
                        default: false,
                    },
                    marketplace3DPostProcessing: {
                        label: 'Post Processing',
                        description:
                            'Post processing allows for advanced effects such as bloom and ambient occlusion, but requires a powerful device.',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            EnableRobuxAfterPurchase: {
                label: 'Robux After Purchase',
                description:
                    "This feature restores the 'Your balance after this transaction will be X' text to the new Roblox purchase UI after it was removed.",
                type: 'checkbox',
                default: true,
            },
            recentlyViewedEnabled: {
                label: 'Recently Viewed Items',
                description: [
                    'Adds a Recently Viewed row to the top of the Marketplace with the last items and bundles you opened.',
                    'Items can be removed one by one or all at once. Your history is only stored on this device.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_recently_viewed',
                contributors: ['2239549101'],
                childSettings: {
                    recentlyViewedPriceChanges: {
                        label: 'Show Price Changes',
                        description:
                            'Shows if an item got cheaper, more expensive, went off sale or came back on sale since you viewed it.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            heroUnitsEnabled: {
                label: 'Marketplace Hero Units',
                description:
                    'Adds the featured hero units, like seasonal item collections, to the top of the Marketplace landing page with when they end.',
                type: 'checkbox',
                default: true,
            },

            bonusItemEnabled: {
                label: 'Robux Purchase Bonus Item Selector',
                description:
                    'Adds a bonus item selector to eligible Robux purchases of 2,000 Robux or more.',
                type: 'checkbox',
                default: false,
                beta: 'Currently missing gamepasses.',
                locked: 'Roblox patched this.',
                isPermanent: true,
            },
            EnableItemDependencies: {
                label: 'Item Dependencies',
                description: [
                    "This feature shows an item's dependencies, which means you can view the texture, mesh, and more.",
                ],
                type: 'checkbox',
                default: true,
            },
            friendOwnershipEnabled: {
                label: 'Friends Who Own the Item',
                description: 'Shows which of your friends own the item.',
                type: 'checkbox',
                default: true,
                childSettings: {
                    friendOwnershipOwnedSince: {
                        label: 'Show When Friends Got the Item',
                        description:
                            'Shows when each friend got the item under their name, only loaded for friends you can see in the list.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            priceFloorEnabled: {
                label: 'Show Price Floor',
                description:
                    "This will show the price floor when viewing items, and shows if the item you're viewing is sold at or above the price floor.",
                type: 'checkbox',
                default: false,
                locked: 'Pain to maintain due to how Roblox updates the API this uses. They update it without any backwards compatibility in mind.',
                isPermanent: true,
            },
            ParentItemsEnabled: {
                label: 'Show what bundle an item is a part of.',
                description:
                    'When viewing items pages of items inside of a bundle it will tell you what bundle that item is from.',
                type: 'checkbox',
                default: true,
            },
            PreviousPriceEnabled: {
                label: 'Previous Price to item cards and on item pages.',
                description:
                    'This shows the price of an offsale item before it went offsale and when it was last on sale.',
                type: 'checkbox',
                default: true,
            },

            lastEquippedEnabled: {
                label: 'Last Equipped on Item Pages',
                description:
                    'Shows when you last equipped an item on item pages.',
                type: 'checkbox',
                default: true,
                contributors: ['4866259395', '447170745'],
            },
            ownedSinceEnabled: {
                label: 'Owned Since on Item Pages',
                description:
                    'Makes the "Item Owned" label on item pages clickable, showing when you got the item.',
                type: 'checkbox',
                default: true,
            },
            improvedAttributesEnabled: {
                label: 'Improved Attributes',
                description: [
                    'Adds more attributes to item pages, like if an item has particles, scripts, sounds, lights, fire and more, or if it cannot be sold in experiences.',
                    'This feature was made possible because of {{[RoAvatar](https://github.com/steinann/RoAvatar) githubLink}} ❤️',
                ],
                type: 'checkbox',
                default: true,
            },
            ownedItemPriceEnabled: {
                label: 'Price on Owned Item Pages',
                description:
                    'Shows the price of an item on its item page even when you already own it.',
                type: 'checkbox',
                default: true,
            },
            itemTradingEnabled: {
                label: 'Item Trading Info',
                description: [
                    'Shows Rolimons values, demand, trend, rare, projected and more on item pages.',
                ],
                type: 'checkbox',
                default: true,
            },
        },
    },
    Games: {
        title: 'Experiences',
        settings: {
            gameBookmarksEnabled: {
                label: 'Game Bookmarks',
                description: [
                    'Save games to your own bookmark categories and find them later on Home.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_game_bookmarks',
                contributors: ['476449201'],
                childSettings: {
                    gameBookmarksCardButtonsEnabled: {
                        label: 'Show Bookmark Buttons on Game Cards',
                        description: [
                            'Shows a Bookmark button when you hover over game cards.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            PreferredRegionEnabled: {
                usesRovalraApi: true,
                label: 'Preferred Region Play Button',
                description: [
                    'This adds a play button that joins your preferred region.',
                    'This also automatically serverhops.',
                    'If you have this enabled along with Quick Play, there will be a Preferred Region quick play button.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['8345351117', '447170745'],

                childSettings: {
                    robloxPreferredRegion: {
                        label: 'Preferred Region',
                        description: [
                            'Select your preferred region for joining experiences.',
                            '**Automatic** will automatically attempt to find the closest region to you.',
                        ],
                        type: 'select',
                        options: 'REGIONS',
                        showFlags: true,
                        default: 'AUTO',
                    },
                    preferredRegionUseRobloxLatencyv1: {
                        label: 'Prioritize biggest servers when using Automatic Mode',
                        description: [
                            'This makes Preferred Region join the servers closest to you with the most players.',
                            'May cause issues with some VPNs',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    preferredRegionLocalSearchEnabled: {
                        label: 'Force Local Server Search',
                        description: [
                            'Searches Roblox servers locally instead of using RoValra to find servers by region.',
                            "**This isn't recommended for normal users, as it'll be much slower.**",
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            hidePlayInBrowserEnabled: {
                label: 'Hide Play in Browser Button',
                description: [
                    'Hides the "Play in browser" button and its beta notice on experience pages.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4502342102'],
            },
            QuickPlayEnable: {
                label: 'Quick Play Button',
                description: [
                    'This will add a quick play button to experiences so you can quickly join the experience without opening the experience page.',
                    'If you have Preferred Region Play Button enabled it will also add a Preferred Region quick play button to quickly join your preferred region.',
                    "This is made to look like the official Roblox client's Quick Play button.",
                ],
                type: 'checkbox',
                default: true,
                contributors: ['48255812', '447170745'],
                childSettings: {
                    privateservers: {
                        label: 'Show Private Servers in Quick Play',
                        description: [
                            'This adds a button to quickly browse and join private servers to the quick play.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    PaidAccessPriceBadgeEnabled: {
                        label: 'Show Paid Game Access Price',
                        description: [
                            'This adds a small box that shows the price of paid Games.',
                        ],
                        type: 'checkbox',
                        default: true,
                        contributors: ['10646979010'],
                    },
                    playbuttonpreferredregionenabled: {
                        usesRovalraApi: true,
                        label: 'Change the normal Play button to join your preferred region in Quick Play',
                        description: [
                            'This makes the Roblox Play button in the Quick Play join servers closest to you, instead of a random region.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            wideGameTileStatsEnabled: {
                label: 'Player Counts on Wide Tiles',
                description: [
                    'Shows the concurrent player count alongside the rating on wide experience tiles.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['2963377564', '2333236354'],
            },
            whatamIJoiningEnabled: {
                usesRovalraApi: true,
                label: 'What Am I Joining',
                description: [
                    "This shows the server ID, region, if it's a private server, and more info about the server you're joining when joining an experience.",
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '8345351117'],
                childSettings: {
                    AlwaysGetInfo: {
                        label: 'Always Get Server Info',
                        description: [
                            'This will always get the server info, even if no server data is available.',
                            'It has a very small chance to get inaccurate information.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    closeUiByClickingTheBackground: {
                        label: "Close the 'What am I joining' UI by clicking the background",
                        description:
                            'This allows you to click the background to close the UI, can be annoying if you want to see the info provided in the UI',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            EnableImprovedEvents: {
                label: 'Improved Events',
                description:
                    'This allows you to view past events on experiences and how many are going.',
                type: 'checkbox',
                default: true,
                childSettings: {
                    eventsTabEnabled: {
                        label: 'Separate Events Tab',
                        description:
                            'Moves experience events from About to their own tab.',
                        type: 'checkbox',
                        default: false,
                        contributors: ['127238'],
                    },
                },
            },
            EnableGameTrailer: {
                label: 'Experience Trailer',
                description: [
                    "This adds experience trailers not on YouTube to the website, replacing Roblox's way of doing it.",
                    'As a result, it adds quality-of-life features such as full-screen playback, autoplay controls, video length, playback speed, and picture-in-picture mode.',
                ],
                type: 'checkbox',
                default: false,
                locked: 'This feature broke, and Roblox made its own version.',
                isPermanent: true,
                childSettings: {
                    Enableautoplay: {
                        label: 'Auto Play Trailer',
                        description: [
                            'This will automatically play the trailer.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            EnableDevProducts: {
                label: 'View Developer Products',
                description:
                    'This allows you to view the developer products of an experience directly on the store page.',
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '10646979010'],
            },
            storeSaleFilterEnabled: {
                label: 'Store Sale Filter',
                description:
                    'Adds a sale status filter to the store tab of experiences to show on sale, off sale or all passes and developer products.',
                type: 'checkbox',
                default: true,
                contributors: ['2239549101'],
            },
            shopWidgetsEnabled: {
                label: 'View In-Game Shop',
                description:
                    'This adds a Shop tab to the experience store page, bringing the in-game shop to the website.',
                type: 'checkbox',
                default: true,
            },
            shopOffersEnabled: {
                label: 'Show In-game Discounts',
                description: [
                    'This shows active Roblox discounts for in-game purchases.',
                    'So you dont have to join a game to see it.',
                ],
                type: 'checkbox',
                default: true,
            },
            QuickOutfitsEnabled: {
                label: 'Quick Equip Outfits',
                description: [
                    'This allows you to quickly switch your avatar on an experience page.',
                ],
                type: 'checkbox',
                default: false,
            },
            privateGameViewerEnabled: {
                label: 'View Private / Moderated Games',
                description: [
                    'This recreates the games page of private / moderated games, allowing you to view them.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    privateGameDetectionFallbackEnabled: {
                        label: 'Use Robust Private / Moderated Games Detection',
                        description: [
                            "This makes sure it can identify when you're trying to view a private or moderated game.",
                            'Without this, it may fail to show private or moderated game pages when you open their links directly.',
                        ],
                        type: 'checkbox',
                        default: false,
                        requiredPermissions: ['webRequest'],
                    },
                },
            },
            gamePassViewerEnabled: {
                label: 'View Gamepasses in Private / Moderated Games',
                description: [
                    'This recreates the gamepass page of private / moderated games, allowing you to view them.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['9502859424'],
            },
            friendsPlayedEnabled: {
                label: 'Friends Who Played',
                description: [
                    'Shows which of your friends have played the experience.',
                ],
                type: 'checkbox',
                default: true,
            },
            underReviewPillEnabled: {
                label: 'Show All-Ages Review Status',
                description: [
                    'Shows a small notice on experience pages when Roblox is reviewing the experience for all-ages eligibility.',
                ],
                type: 'checkbox',
                default: true,
                locked: 'Roblox patched this feature.',
                isPermanent: true,
            },
            botdataEnabled: {
                label: 'Bot Data',
                description: [
                    'Shows if an experience has a lot of bots in the description of the experience.',
                    "It doesn't show the amount of bots, since the sample size is too small to give an accurate number.",
                ],
                type: 'checkbox',
                default: true,
            },
            subplacesEnabled: {
                label: 'Subplaces',
                description: [
                    'This adds a tab to an experience page that shows the subplaces of the experience.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '3050364170'],
                childSettings: {
                    subplacesSortEnabled: {
                        label: 'Sorting',
                        description: [
                            'Adds sort and order controls to the Subplaces tab.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            hiddenBadgesEnabled: {
                usesRovalraApi: true,
                label: 'Hidden Badges',
                description: [
                    'Adds a Hidden Badges tab to experience pages.',
                    'This will show all badges normally hidden on the games page.',
                    "Hidden badges information powered by [Rolimon's](https://www.rolimons.com/)",
                ],
                type: 'checkbox',
                default: true,
                indexedDbStore: 'badges',
            },
            badgeLayoutToggleEnabled: {
                label: 'Badge Layout Toggle',
                description: [
                    'Adds a List / Grid toggle to experience badge sections.',
                ],
                type: 'checkbox',
                default: true,
            },
            badgeSortEnabled: {
                label: 'Badge Sorting',
                description: [
                    'Adds a Sort dropdown to experience badge sections.',
                    'Sort by recently updated, newest, oldest, most or least won, won yesterday, rarity, or name.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['3050364170'],
            },
            badgeOwnershipEnabled: {
                label: 'Dim Unowned Badges',
                description: [
                    "Makes experience badges you don't own darker on badge pages. (Similar to how BTRoblox does it)",
                ],
                type: 'checkbox',
                default: true,
                contributors: [546872490],
            },
            badgeEarnedDateEnabled: {
                label: 'Badge Earned Date',
                description: [
                    'Shows when you earned a badge on badge and experience pages.',
                ],
                type: 'checkbox',
                default: true,
                contributors: [476449201],
            },
            freeBadgeQuotaEnabled: {
                label: 'Free Badge Quota',
                description: [
                    'Shows how many badges an experience can still create for free today in its stats.',
                    'Roblox lets each experience create 5 free badges every 24 hours.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['3050364170'],
            },
            gameStatTimestampsEnabled: {
                label: 'Detailed Created / Updated Dates',
                description: [
                    'Replaces the Created and Updated dates on experience pages with exact, clickable timestamps.',
                ],
                type: 'checkbox',
                default: true,
            },
            updateHistoryEnabled: {
                usesRovalraApi: true,
                label: 'Update History',
                description: [
                    'This adds a tab to an experience page that has a heatmap showing the update history of an experience.',
                    'This feature was heavily inspired by a RoPro v2 feature.',
                ],
                type: 'checkbox',
                default: true,
                beta: 'This feature is lacking update history data. It will slowly get it over time.',
            },
            recentServersEnabled: {
                label: 'Recent Servers',
                description: [
                    'Shows the 4 most recent servers you joined under an experience.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_server_history',
            },
            TotalServersEnabled: {
                usesRovalraApi: true,
                label: 'Total Servers',
                description: [
                    'This shows the total amount of servers RoValra is tracking under that experience.',
                ],
                type: 'checkbox',
                default: true,
            },
            GameVersionEnabled: {
                label: 'Experience Version',
                description: [
                    'This shows the current version an experience is on.',
                    'Useful for developers.',
                ],
                type: 'checkbox',
                default: true,
            },
            TotalSpentGamesEnabled: {
                label: 'Total Spent on Experience',
                description: [
                    'This shows how much Robux you have spent total on this experience.',
                    'This will scan your transactions in the background and store the total spent locally.',
                    'This may take a few minutes to work after you first install the extension.',
                ],
                type: 'checkbox',
                default: true,
                indexedDbStore: 'transactions',
                dependedBy: ['spendingEnabled'],
            },
            OldestVersionEnabled: {
                usesRovalraApi: true,
                label: 'Oldest Server Version',
                description: [
                    'This shows the oldest place version that servers are still running on.',
                    'Useful for developers.',
                ],
                type: 'checkbox',
                default: true,
            },
            ServerFilterEnabled: {
                label: 'Server Filters',
                description: [
                    'This adds a filter to the server list.',
                    "**It is highly recommended that the 'Server List Modifications' setting is enabled for this to work correctly.**",
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    RegionFiltersEnabled: {
                        usesRovalraApi: true,
                        label: 'Region Filters',
                        description: 'Adds Region filters in the server list.',
                        type: 'checkbox',
                        default: true,
                    },
                    UptimeFiltersEnabled: {
                        usesRovalraApi: true,
                        label: 'Uptime Filters',
                        description:
                            'Adds Server Uptime filters in the server list.',
                        type: 'checkbox',
                        default: true,
                    },
                    VersionFiltersEnabled: {
                        usesRovalraApi: true,
                        label: 'Place Version Filters',
                        description:
                            'Adds Place Version filters in the server list allowing you to filter by servers running a specific place version.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            ServerlistmodificationsEnabled: {
                label: 'Server List Modifications',
                description: [
                    'This adds multiple features to the server list.',
                    "These modifications will also apply to the 'Servers My Friends Are In' section.",
                    'This will also add filters to Private servers',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '2239549101'],
                childSettings: {
                    PrivateServerGridEnabled: {
                        label: 'Private Server Grid',
                        description: [
                            'Displays private/VIP servers in a compact responsive grid.',
                            'Only changes the private server section.',
                        ],
                        type: 'checkbox',
                        default: false,
                        contributors: ['4632962611'],
                    },
                    PinPrivateServersEnabled: {
                        label: 'Pin Private Servers',
                        description: [
                            'Allows private/VIP servers to be pinned to the top of the list.',
                            'Pinned servers stay above normal private servers.',
                            'Missing a bit of quality of life.',
                        ],
                        type: 'checkbox',
                        default: false,
                        contributors: ['4632962611'],
                    },
                    enableShareLink: {
                        label: 'Share link button',
                        description: [
                            'This adds a share link button under the join button so you can send a link to the server for other people to join with.',
                            'This uses fishstrap.app for the share link.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableServerUptime: {
                        usesRovalraApi: true,
                        label: 'Server Uptime',
                        description: [
                            "This shows an estimate of a server's uptime in the server list.",
                            'This works by RoValra tracking hundreds of thousands of servers in a database and then estimating the uptime.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableServerRegion: {
                        usesRovalraApi: true,
                        label: 'Server Region',
                        description: [
                            "This shows the server's region or location.",
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnablePlaceVersion: {
                        usesRovalraApi: true,
                        label: 'Server Version',
                        description: [
                            'This shows the version of the experience that a specific server is running.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableFullServerID: {
                        label: 'Show the entire ServerID',
                        description: [
                            'This shows the entire ServerID',
                            'By default Roblox only shows a part of it.',
                            "It'll hide ServerIDs of servers that you're playing in or friends are playing in unless hovered over.",
                        ],
                        type: 'checkbox',
                        default: true,
                    },

                    EnableFullServerIndicators: {
                        label: 'Full Server Indicators',
                        description: [
                            'This adds indicators when a server is full',
                            "Like text that tells you the server is full if we don't have region data.",
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableServerPerformance: {
                        label: 'Show Server Performance',
                        description: [
                            'This shows the server performance, which is useful if you want to avoid poorly performing servers.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableMiscIndicators: {
                        label: 'Show misc indicators',
                        description: [
                            "This shows indicators for servers you can't join, such as when someone is playing in a private server.",
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    EnableDatacenterandId: {
                        label: 'Show Datacenter ID and Server Ip',
                        description:
                            'This shows the Datacenter ID server Ip of servers in the server list.',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            HidePrivateServersEnabled: {
                label: 'Hide Private Servers',
                description: [
                    'Adds an option to hide private servers from the server list.',
                ],
                type: 'checkbox',
                default: false,
                storageKey: 'hiddenFriendPrivateServers',
                contributors: ['476449201'],
                experimental: 'Has a few quality of life issues.',
            },
            PrivateQuickLinkCopy: {
                label: 'Quick Private Server Link Copy and Generation',
                description: [
                    'This allows you to quickly copy a private server link or generate a new private server link.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '2239549101'],
                childSettings: {
                    privateServerFriendsToggleEnabled: {
                        label: 'Friends Allowed Toggle',
                        description: [
                            'Adds a Friends Allowed switch under Allow Joining, so you can let friends in or keep them out without opening the server settings.',
                        ],
                        type: 'checkbox',
                        default: true,
                        contributors: ['4489102289'],
                    },
                },
            },
            autoFriendsAllowedEnabled: {
                label: 'Friends Allowed On New Private Servers',
                description: [
                    'Turns on Friends Allowed as soon as you create a private server, so your friends can join without you going into its settings first.',
                    'Only new servers are changed. Servers you already have are left as they are.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4489102289'],
            },
            thumbnailAltTextEnabled: {
                label: 'Thumbnail Alt Text',
                description: [
                    'Shows an ALT button in the bottom left corner of game thumbnails that displays the thumbnails alt text when you hover over it.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['4502342102'],
            },
        },
    },
    Profile: {
        title: 'Profile',
        settings: {
            userGamesEnabled: {
                label: 'Hidden User Experiences',
                description: [
                    "Shows a user's hidden experiences on their profile.",
                ],
                type: 'checkbox',
                default: true,
                contributors: ['8345351117', '447170745', '3050364170'],
            },
            avatarDownloadEnabled: {
                label: 'Download Avatar',
                description: [
                    'Adds a button to save avatar as a PNG on their profile.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['9502859424'],
            },
            profilePronouns: {
                usesRovalraApi: true,
                label: 'Profile Pronouns',
                description: [
                    'Displays your pronouns beside your username on your profile for other RoValra users.',
                    'Maximum 15 characters.',
                    'Emojis and spaces are allowed. Special characters such as /, comma, or ; are changed to |.',
                ],
                type: 'input',
                placeholder: 'Enter Pronouns',
                maxLength: 15,
                showCharacterCount: true,
                useGraphemeLength: true,
                trim: true,
                replaceSpecialCharactersWithPipe: true,
                agreementKey: 'rovalra_pronouns_guidelines_agreed',
                default: null,
                contributors: ['10646979010'],
            },
            displayAppThemeUserProfile: {
                usesRovalraApi: true,
                label: 'Display app theme user profiles',
                description: ['Displays users app theme on their profile!'],
                type: 'checkbox',
                default: false,
                childSettings: {
                    displayAppThemeOwnProfile: {
                        label: 'Display your app theme on your profile',
                        description: [
                            'Displays your app theme on your profile to other users!',
                            'To change this setting, you can go to [Roblox Settings > Browser preferences > App theme](https://www.roblox.com/my/account#!/browser-preferences)',
                            'Enabling this setting will automatically turn on **Free Roblox Plus Themes**.',
                        ],
                        type: 'checkbox',
                        default: false,
                        donatorTier: 1,
                        donatorReason:
                            'Donator Tier 1 is required to display your app theme on your own profile',
                    },
                },
                contributors: ['650766686'],
                dependedBy: ['displayAppThemeOwnProfile'],
            },
            profileNotesEnabled: {
                label: 'Profile Notes',
                description: [
                    'Adds a private note field to Roblox profiles.',
                    'Notes are stored only locally and are never shared to RoValra or Roblox.',
                    'Maximum 256 characters.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_profile_notes',
                contributors: ['10646979010'],
                childSettings: {
                    profileNotesBackup: {
                        label: 'Notes Backup',
                        description: [
                            'Export all profile notes or import them from a .json file.',
                            'Imported notes are merged with notes already stored in this browser.',
                        ],
                        type: 'buttonGroup',
                        buttons: [
                            {
                                id: 'export-rovalra-profile-notes',
                                text: 'Export Notes',
                            },
                            {
                                id: 'import-rovalra-profile-notes',
                                text: 'Import Notes',
                            },
                        ],
                    },
                },
            },
            profileViewsEnabled: {
                label: 'Profile Views',
                description: [
                    'Shows profile view counts on profiles.',
                    'Disabling this hides profile views locally and hides your profile views from other RoValra users.',
                    'Credit to [syra](https://www.roblox.com/users/170038374/profile) for making a concept which this feature is based on.',
                ],
                type: 'checkbox',
                default: true,
                locked: 'Due to people selling RoValra profile views as a service.',
                isPermanent: true,
            },
            creatorStatsEnabled: {
                label: 'Creator Stats',
                description: [
                    "Shows a user's combined CCU, experience visits, and owned community member count on their profile.",
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4632962611'],
            },
            socialLinksEnabled: {
                label: 'Profile Social Links',
                description: [
                    'Shows social links below the profile description.',
                ],
                type: 'checkbox',
                default: false,
            },
            profileCustomizationEnabled: {
                usesRovalraApi: true,
                label: 'Profile Customization',
                description: [
                    'Adds a customization button to your own profile for quickly switching avatar borders.',
                ],
                type: 'checkbox',
                default: true,
            },
            profileShowcaseEnabled: {
                usesRovalraApi: true,
                label: 'Profile Showcase',
                description: [
                    'Adds a Showcase tab to profiles for featuring a favourite experience and community.',
                    'Credit to [syra](https://www.roblox.com/users/170038374/profile) for making a concept which this feature is based on.',
                ],
                type: 'checkbox',
                default: true,
            },
            profilePlaytimeEnabled: {
                usesRovalraApi: true,
                label: 'Profile Playtime',
                description: [
                    'Adds a Playtime section to the bottom of profiles with a heatmap and graph of what the user played and when.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    profilePlaytimePublic: {
                        label: 'Public Playtime',
                        description: [
                            'Lets anyone with RoValra see the Playtime section on your profile.',
                            'When this is off, only you can see your playtime.',
                        ],
                        type: 'checkbox',
                        default: false,
                        donatorTier: 3,
                        donatorReason:
                            'Donator Tier 3 is required to make your playtime public.',
                    },
                },
            },

            userSniperEnabled: {
                label: 'Instant Joiner',
                description: [
                    'This joins a user instantly when they go into an experience, best used for people with a lot of people trying to join them.',
                    '### Requirements',
                    '- This feature requires the user to have their joins enabled for everyone or for you to be friends with them.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    deeplinkEnabled: {
                        label: 'Join through deeplinks',
                        description: [
                            'This will use deeplinks to join the user for faster joining but may be less reliable.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },

            profile3DRenderEnabled: {
                label: 'Enable Custom 3D Profile Renderer',
                description: [
                    'Replaces the default profile avatar with a more customizable and feature-rich 3D renderer.',
                    'This feature is required for custom environments and other render-related settings.',
                    'This feature was made possible because of {{[RoAvatar](https://github.com/steinann/RoAvatar) githubLink}} ❤️',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['126448532', '447170745'],

                experimental:
                    'This feature may cause performance issues. And may be buggy',
                childSettings: {
                    profileRenderEnvironment: {
                        label: '3D Profile Environment',
                        description: [
                            "Choose a custom environment for your own profile's 3D render.",
                            'This only applies when viewing your own profile.',
                            '**This is saved on RoValras database so anyone with RoValra can view it. It being saved on RoValras database used to be a tier 1 Donator perk, we are working on a replacement perk.**',
                        ],
                        type: 'select',
                        options: [
                            { label: 'None', value: 'void', id: 1 },
                            {
                                label: 'Purple Space',
                                value: 'purple',
                                environmentEndpoint:
                                    '/static/json/skyboxSpace.json',
                                id: 2,
                            },

                            {
                                label: 'Crossroads',
                                value: 'crossroads',
                                environmentEndpoint:
                                    '/static/json/crossroads.json',
                                id: 3,
                            },
                            {
                                label: 'Baseplate',
                                value: 'baseplate',
                                environmentEndpoint:
                                    '/static/json/baseplate.json',
                                id: 4,
                            },
                        ],
                        default: 'void',
                    },
                    profileRenderRotateEnabled: {
                        label: 'Auto-Rotate Profile Avatar',
                        description: [
                            'Automatically rotates the 3D avatar on the profile page.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    environmentTester: {
                        label: 'Enable Environment Creator',
                        description: [
                            'Shows the Environment Creator tool on profiles to make custom client-side environments.',
                            'This is to prepare for community environments.',
                            'This will overwrite all environments on profiles.',
                            '**This feature should only be enabled if you plan to make environments.**',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    profile3DRenderPostProcessing: {
                        label: 'Post Processing',
                        description:
                            'Post processing allows for advanced effects such as bloom and ambient occlusion, but requires a powerful device.',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            groupFiltersEnabled: {
                label: 'Community Filters',
                description: [
                    'Adds filters to the community section on profiles allowing you to sort by A-Z, Z-A, Newest and Oldest, also allows you to view groups in a row format or grid format.',
                ],
                contributors: ['447170745', '3602693727'],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_group_filters_view',
            },
            trustedConnectionsEnabledv3: {
                label: 'Trusted Friends',
                description: [
                    'This feature allows you to accept, request and remove trusted friends on the site by pressing the (...) on their profile, this will only work for eligible friends.',
                    'Trusted Friends might not be available in some regions.',
                    '**Note:** Roblox uses an algorithm that may prevent adding someone even if they meet these requirements. [Learn more here.](https://en.help.roblox.com/hc/en-us/articles/46158344285204)',
                ],
                type: 'checkbox',
                default: true,
                isPermanent: true,
                locked: 'Roblox is rolled out their own version of it.',
            },

            lastOnlineEnabled: {
                label: 'Show Last Online / Last Seen',
                description: [
                    'Shows when a user was last online / seen on their profile.',
                    'Only works for friends.',
                ],
                type: 'checkbox',
                default: true,
            },
            friendsSinceEnabled: {
                label: 'Friends Since',
                description:
                    'This feature shows how long you have been friends with someone on their profile and in your friends list.',
                type: 'checkbox',
                default: true,
            },
            mutualFriendsEnabled: {
                label: 'Mutual Friends',
                description: [
                    'Shows how many friends you have in common with a user on their profile.',
                    'Click it to see them in a Mutuals tab on their friends page.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['2020751790'],
            },
            followsYouEnabled: {
                label: 'Follows You Indicator',
                description:
                    'Shows a "Follows you" label beside the username on the profile of anyone who follows you.',
                type: 'checkbox',
                default: true,
            },
            friendRequestFiltersEnabled: {
                label: 'Friend Request Filters',
                description: [
                    'Adds a Filters button to your friend requests to filter them by Roblox Plus, verified and Roblox admin badges, mutual friends, friend, follower and following counts, and join date.',
                    'Requests can also be sorted by date sent, mutual friends, friend, follower and following counts, or join date.',
                    'Shows the real number of friend requests once the filters are opened.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['2239549101'],
            },
            friendRequestCardsEnabled: {
                label: 'Improved Friend Request Cards',
                description: [
                    'Shows when each friend request was sent and where it was sent from on its card.',
                ],
                type: 'checkbox',
                default: true,
            },
            hideIgnoreAllRequestsEnabled: {
                label: 'Hide Ignore All Button',
                description: [
                    'Hides the "Ignore all" button on your friend requests page.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['112896842'],
            },
            groupRoleEnabled: {
                label: 'Show Community Roles',
                description:
                    "Shows a user's role in a community on their profile.",
                type: 'checkbox',
                default: true,
                locked: 'Roblox released their own version of this.',
                isPermanent: true,
            },

            groupJoinedDateEnabled: {
                label: 'Show Community Joined Date',
                description:
                    'Shows when a user joined a community on their profile.',
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '3050364170'],
            },
            showFriendedFromEnabled: {
                label: 'Show Friended From',
                description:
                    'This shows where you became friends with a user, e.g., in game, profile, etc.',
                type: 'checkbox',
                default: true,
            },
            lastPlayedTogetherEnabled: {
                label: 'Most Frequent Played Together',
                description:
                    'Shows the experience you played the most with a friend on their profile.',
                type: 'checkbox',
                default: false,
            },
            bulkUnfriendEnabled: {
                label: 'Bulk Unfriend',
                description:
                    'This allows you to unfriend people from your friends list in bulk',
                type: 'checkbox',
                default: true,
            },
            bulkBadgeRemoverEnabled: {
                label: 'Bulk Badge Removal',
                description: 'This allows you to delete your badges in bulk.',
                type: 'checkbox',
                default: true,
                contributors: ['476449201'],
            },
            unfriendDetectorEnabled: {
                label: 'Unfriend Detector',
                experimental: 'May cause issues',
                type: 'checkbox',
                default: false,
                contributors: ['390309731'],
                description: [
                    'Tracks your friends list and alerts you with a popup if someone unfriends you, showing who unfriended you.',
                ],
            },
            PrivateServerBulkEnabled: {
                label: 'Private Server Bulk Removal',
                description: [
                    'This will add a toggle to the private server inventory tab that allows you to easily set a bunch of private servers as inactive.',
                    'This also works for setting inactive private servers as active',
                ],
                type: 'checkbox',
                default: true,
            },
            idVerificationBadgeEnabled: {
                label: 'ID Verification Badge',
                description: [
                    'Shows if a user has verified their ID on their profile.',
                    'This is added to the "more" tab of the profile.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['477516666', '447170745'],
            },
            ageVerificationBadgeEnabled: {
                label: 'Age Checked Badge',
                description: [
                    'Shows whether a user has completed Roblox age check on their profile.',
                    'This is added to the "more" tab of the profile.',
                ],
                type: 'checkbox',
                default: true,
            },
            statusBubbleEnabled: {
                usesRovalraApi: true,
                label: 'Status Bubble',
                description: [
                    'This allows you to set a status bubble on your profile that anyone with RoValra can see.',
                    "Also allows you to view other RoValra users' status bubbles.",
                    '**This is saved on RoValras database so anyone with RoValra can view it. It being saved on RoValras database used to be a tier 1 Donator perk, we are working on a replacement perk.**',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    statusBubbleHomePage: {
                        label: 'Status bubble for friends on home page, and other parts of the site where friends might show.',
                        type: 'checkbox',
                        default: true,
                    },
                    statusImagesEnabled: {
                        label: 'Status Images',
                        description: [
                            'Allows you to add an image to your status bubble using a decal ID.',
                            '**The image is saved on RoValras database so anyone with RoValra can view it.**',
                        ],
                        type: 'checkbox',
                        default: true,
                        donatorTier: 3,
                        donatorReason:
                            'Donator Tier 3 is required to add images to your status.',
                    },
                    hideStatusImages: {
                        label: 'Hide Status Images',
                        description: [
                            "Hides images in other users' status bubbles.",
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            donationbuttonEnable: {
                label: 'Donation Button',
                description: [
                    "This will add a donation button to a user's profile, allowing you to donate directly from their profile without needing to join a game.",
                ],
                type: 'checkbox',
                default: false,
                contributors: ['447170745', '8345351117'],
                locked: 'Roblox made this impossible.',
                isPermanent: true,
            },

            categorizeWearingEnabled: {
                label: 'Improved Currently Wearing',
                description: [
                    "Separates the 'Currently Wearing' section on profiles into categories like Items, Emotes, Body Parts and Animations.",
                    'Also improves the item cards making them look a bit better and adds total outfit price.',
                    'This feature was heavily inspired by a [roseal](https://www.roseal.live/) feature.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    CategorizeBodyParts: {
                        label: 'Body Parts in their own category',
                        description:
                            'This puts Body Parts into their own category.',
                        type: 'checkbox',
                        default: true,
                    },
                    CategorizeEmotes: {
                        label: 'Emotes in their own category',
                        description:
                            'This puts Emotes into their own category.',
                        type: 'checkbox',
                        default: true,
                    },
                    CategorizeAnimations: {
                        label: 'Animations in their own category',
                        description:
                            'This puts Animations into their own category.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            userRapEnabled: {
                label: 'User RAP/Value',
                description: [
                    "This shows a user's total RAP/Value on their profile.",
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    HideSerial: {
                        label: 'Hide Serial Numbers',
                        description: [
                            'This hides serial numbers on limiteds unless you hover over them.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            useroutfitsEnabled: {
                label: 'User Outfits',
                description: [
                    "This allows you to view a user's saved outfits on their profile.",
                ],
                type: 'checkbox',
                default: true,
            },
            RoValraBadgesEnable: {
                usesRovalraApi: true,
                label: 'RoValra Badges',
                description: [
                    'Disabling this will hide any RoValra badges from profiles.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['1388867949', '447170745', '127238'],
                childSettings: {
                    robloxGroupFeaturesEnabled: {
                        label: 'Roblox Group Badges',
                        description: [
                            'Enables Badges for groups, like star creator program, Roblox Community feedback Program etc.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    rovalraTeamBadgesEnabled: {
                        label: 'Team Badges',
                        description: [
                            'Shows RoValra team badges, like the creator, contributor, translator, tester and artist badges.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    donatorBadgesEnabled: {
                        label: 'Donator Badges',
                        description: [
                            'Shows donator tier badges for people who donated to RoValra.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    customProfileBadgesEnabled: {
                        label: 'Custom Badges',
                        description: [
                            'Shows custom profile badges that donators got from RoValra.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            profileBackgroundGradientEnabled: {
                usesRovalraApi: true,
                label: 'Custom Profile Background Gradient',
                description: [
                    "Shows a user's selected gradient on their profile.",
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    profileGradient: {
                        label: 'Profile Gradient',
                        description:
                            'Set your own gradient for your own profile',
                        type: 'gradient',
                        avatarPreview: true,
                        donatorTier: 2,
                        donatorReason:
                            'Donator Tier 2 is required to set a custom profile gradient. This feature is purely cosmetic and rewards donors.',
                        default: {
                            enabled: false,
                            color1: '#667eea',
                            color2: '#764ba2',
                            angle: 135,
                            fade: 100,
                        },
                    },
                    applyGradientToAvatarTile: {
                        label: 'Apply Gradient Background to Profile Thumbnails',
                        description: [
                            'This adds the Gradient Background to profile thumbnails across the site like on the home page',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            bannedUserViewerEnabled: {
                label: 'View Banned Users Profile',
                description: ["Allows you to view banned users' profiles."],
                type: 'checkbox',
                default: true,
                childSettings: {
                    bannedUserDetectionFallbackEnabled: {
                        label: 'Use Robust Banned User Detection',
                        description: [
                            "This makes sure it never fails to identify when you're trying to view a banned user.",
                            'Without this it would fail to show banned user profiles if you open their link directly',
                        ],
                        type: 'checkbox',
                        default: false,
                        requiredPermissions: ['webRequest'],
                    },
                },
            },
            avatarBorderEnabled: {
                usesRovalraApi: true,
                label: "Shows a user's Avatar Border",
                description: [
                    'Shows a decorative border around avatars on friend tiles and profile pages.',
                    "**Your selected border is saved to RoValra's database so other RoValra users can see it.**",
                ],
                type: 'checkbox',
                default: true,
                contributors: [48255812],
                childSettings: {
                    avatarBorderChoice: {
                        label: 'Get all Avatar borders for free',
                        description: [
                            'Allows you to use any avatar border completely free of charge.',
                        ],
                        type: 'button',
                        buttonText: 'Open Border Store',
                        event: 'rovalra:openBorderStore',
                        avatarPreview: true,
                        donatorTier: 3,
                        donatorReason:
                            'Donator Tier 3 gets all avatar borders for free.',
                        default: 'none',
                    },
                },
            },
            profileFrameEnabled: {
                usesRovalraApi: true,
                label: "Shows a user's Profile Frame",
                description: [
                    'Draws a frame around the avatar display on profile pages.',
                    'Frames are separate from avatar borders, they wrap the whole avatar thumbnail holder instead of the avatar tile.',
                    "**Your selected frame is saved to RoValra's database so other RoValra users can see it.**",
                ],
                type: 'checkbox',
                default: true,
                contributors: [48255812, 1564574922],
                childSettings: {
                    profileFrameChoice: {
                        label: 'Profile Frames',
                        description: [
                            'Pick a profile frame from the Frames tab of the RoValra store.',
                        ],
                        type: 'button',
                        buttonText: 'Open Frame Store',
                        event: 'rovalra:openFrameStore',
                        default: 'none',
                    },
                },
            },
            improvedAvatarCard: {
                label: 'Improved Avatar Card',
                description: [
                    'Adds a gap around the profile avatar making it look a bit nicer and modern.',
                ],
                type: 'checkbox',
                default: true,
            },
            usernameColor: {
                label: 'Username Color Preview',
                description: [
                    "Changes the user's username color on their profile to the color Roblox would give them in in-game chats. Inspired by https://github.com/RyloRiz/rblx-name-color.",
                ],
                type: 'checkbox',
                default: false,
                contributors: ['3602693727'],
            },
            displayNameGradientEnabled: {
                usesRovalraApi: true,
                label: 'Gradient Display Name',
                description: [
                    'Shows three-color gradient display names on profiles to all RoValra users.',
                    'Donator Tier 3 is required to set your own gradient display name.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    displayNameGradient: {
                        label: 'Display Name Gradient',
                        description:
                            'Choose the three colors used on your display name gradient.',
                        type: 'gradient',
                        colorCount: 3,
                        donatorTier: 3,
                        donatorReason:
                            'Donator Tier 3 is required to customize your display name gradient.',
                        default: {
                            enabled: false,
                            color1: '#ff4ecd',
                            color2: '#ffe66d',
                            color3: '#4dd4ff',
                            angle: 90,
                            fade: 100,
                        },
                    },
                    displayNameGradientEffect: {
                        label: 'Display Name Effect',
                        description:
                            'Adds an optional shine, roll, or bloom effect to your gradient display name.',
                        type: 'select',
                        options: [
                            { value: 'none', label: 'None' },
                            { value: 'shine', label: 'Shine' },
                            {
                                value: 'shine-bloom',
                                label: 'Shine + Bloom',
                            },
                            {
                                value: 'roll',
                                label: 'Gradient Roll',
                            },
                            {
                                value: 'roll-bloom',
                                label: 'Gradient Roll + Bloom',
                            },
                            { value: 'sparkles', label: 'Bloom' },
                            {
                                value: 'blooming-bloom',
                                label: 'Blooming Bloom',
                            },
                        ],
                        default: 'none',
                        donatorTier: 3,
                        donatorReason:
                            'Donator Tier 3 is required to use display name effects.',
                    },
                },
            },
        },
    },
    Home: {
        title: 'Home',
        settings: {
            homeGreetingEnabled: {
                label: 'Home Greeting',
                description: [
                    'Replaces the Home page header with a greeting, your avatar and your username.',
                    'The greeting changes between good morning, good afternoon, good evening and good night based on your local time.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    homeGreetingCustomEnabled: {
                        label: 'Custom Greeting',
                        description: [
                            'Use your own greeting message instead of the time based one.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    homeGreetingCustomMessage: {
                        label: 'Custom Greeting Message',
                        description: [
                            'The greeting shown when Custom Greeting is enabled.',
                            'Use **{displayname}** where you want your display name to show.',
                        ],
                        type: 'input',
                        placeholder: 'Hello, {displayname}',
                        default: 'Hello, {displayname}',
                        maxLength: 100,
                        showCharacterCount: true,
                        inputWidth: '320px',
                    },
                },
            },
            AccurateContinueEnabled: {
                label: 'Accurate Continue',
                description: [
                    'This sorts the continue accurately based off when you last played the game.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    accurateContinueAutoRefreshEnabled: {
                        label: 'Auto Refresh Continue',
                        description: [
                            'Updates the Continue row after a game launches, without reloading the page.',
                        ],
                        type: 'checkbox',
                        default: false, // Not on by default cuz people are used to it not updating, so it randomly uipdating will get annoying.
                        contributors: ['10646979010'], // hi im rav4
                    },
                },
            },
            pinnedFriendsEnabled: {
                label: 'Pin Friends',
                description: [
                    'Adds an entry to the friend menu on the Home page that keeps someone at the front of the friends row.',
                    'Pinned friends stay first whatever their status is, so the people you actually play with are not buried behind everyone who happens to be online.',
                ],
                type: 'checkbox',
                default: false,
                storageKey: ['rovalra_pinned_friends'],
                contributors: ['4489102289'],
            },
            underratedGamesEnabled: {
                usesRovalraApi: true,
                label: 'Underrated Games',
                description: [
                    'Adds RoValra community-picked underrated games to the Home page.',
                ],
                type: 'checkbox',
                default: true,
            },
            friendsSecondRowEnabled: {
                label: 'Second Friends Row',
                description: [
                    'Shows a second row of friends in the Home page friends carousel instead of only one row.',
                    'Some extensions may overwrite this feature.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['2830488781'],
                locked: 'Caused issues with other extensions.',
                isPermanent: false,
            },
            HideAddFriendsButton: {
                label: 'Hide Add Friends Button',
                description: [
                    'Hides the Add Friends button from the Home page and allows friend cards to use the freed space.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
            },
            friendsCarouselRedesignEnabled: {
                label: 'App-Style Friends Carousel',
                description: [
                    'Replaces the Home page friends carousel with the arrow-navigated carousel from the Roblox app.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['3050364170'],
            },

            friendLabelsEnabled: {
                label: 'Friend Labels',
                description: [
                    'Create colored labels with icons for friends on Home and the Friends page.',
                ],
                type: 'checkbox',
                default: false,
                storageKey: [
                    'rovalra_friend_labels',
                    'rovalra_friend_labels_v2',
                ],
                contributors: ['4632962611'],
            },

            friendUsernamesEnabled: {
                label: 'Show Usernames On Friend Cards',
                description: [
                    "Shows a friend's @username below their display name on the Home page.",
                    "In 'Servers My Friends Are In' it shows friends as 'DisplayName (@Username)', and also shows the username in a tooltip when hovering their avatar.",
                    'Other extensions may overwrite this feature.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['760897332', '3598865306'],
            },
            robloxAdminBadgesEnabled: {
                label: 'Roblox Admin Badges',
                description: [
                    'Shows the official Roblox Administrator badge beside names on supported user cards, including Home and the friends list.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['127238', '48255812'],
            },
            homeLayoutEnabled: {
                label: 'Home Layout',
                description: [
                    'Lets you save a custom order for the rows on the Home page.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    homeLayoutButtonEnabled: {
                        label: 'Show Home Layout Button',
                        description: [
                            'Adds the RoValra Layout button to the Home page.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            currentlyPlayingSubplaceEnabled: {
                label: 'Currently Playing Subplace',
                description: [
                    'Master toggle for showing the exact subplace and rootplace a user is playing.',
                    'Turn this off to disable both the home subplace UI and the profile subplace UI.',
                ],
                type: 'checkbox',
                default: false,
                experimental: 'May cause issues',
                locked: 'Disabled due to it not fitting the vision of the extension and it being extremely broken.',
                isPermanent: true,
                contributors: ['10646979010'],
                childSettings: {
                    currentlyPlayingSubplaceHomeEnabled: {
                        label: 'Home Subplace',
                        description: [
                            'Shows the subplace section inside Roblox home/friends cards.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    currentlyPlayingSubplaceProfileEnabled: {
                        label: 'Profile Page Subplace',
                        description: [
                            'Shows the subplace UI and details on profile pages.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
        },
    },
    Communities: {
        title: 'Communities',
        settings: {
            groupGamesEnabled: {
                label: 'Hidden Community Experiences',
                description: ['Shows a communities hidden experiences.'],
                type: 'checkbox',
                default: true,
                contributors: ['8345351117', '447170745', '3050364170'],
            },
            pendingRobuxEnabled: {
                label: 'Unpending Robux',
                description: [
                    'Shows an estimate of how many pending Robux will stop pending within 24 hours.',
                ],
                experimental:
                    'May be inaccurate. And will take ages depending on the amount of sales',
                type: 'checkbox',
                default: false,
            },
            antibotsEnabled: {
                label: 'Anti-Bot Members',
                description: [
                    'This adds a button that will allow you to scan all members in a community for bots.',
                    'If there is any bots it will allow you to quickly ban or kick them.',
                    'This calculates bots by similar avatars and display names, so it may not be 100% accurate.',
                ],
                experimental: 'Takes ages since Roblox has heavy rate limits.',
                type: 'checkbox',
                default: true,
                locked: "This broke in a UI update and wasn't very effective because of rate limits.",
                isPermanent: false,
            },
            QuickActionsEnabled: {
                label: 'Quick Actions',
                description: [
                    'This adds a quick action button allowing you to quickly ban or kick a bunch of users at once.',
                ],
                type: 'checkbox',
                default: true,
                locked: "This broke in a UI update and wasn't very effective because of rate limits.",
                isPermanent: false,
            },
            draggableGroupsEnabled: {
                label: 'Draggable Communities',
                description: [
                    'Hold and drag your communities to reorder them however you want.',
                    'Your custom order will be saved and persist across page refreshes.',
                    'Just hold down on a community for a moment and drag it up or down.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_groups_order',
                contributors: ['7982684834', '447170745'],
            },
            bulkLeaveGroupsEnabled: {
                label: 'Bulk Leave Communities',
                description: ['This allows you to leave communities in bulk.'],
                type: 'checkbox',
                default: true,
                contributors: [
                    '447170745',
                    '9502859424',
                    '2615068449',
                    '422540285',
                ],
            },
            pendingGroupsTabEnabled: {
                label: 'Pending Communities Tab',
                description: [
                    'Adds a Joined / Pending toggle to the communities list so you can see communities you have requested to join.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745'],
            },
            groupPlaceVisitsEnabled: {
                label: 'Total Community Place Visits',
                description: [
                    "Shows the total number of visits across all of a community's experiences in the insights section.",
                ],
                type: 'checkbox',
                default: true,
            },
            groupCreateDateEnabled: {
                label: 'Community Creation Date',
                description: [
                    'Shows when a community was created in its header.',
                ],
                type: 'checkbox',
                default: true,
            },
            groupPendingFundsEnabled: {
                label: 'Pending Community Funds',
                description: [
                    "Shows a community's pending Robux in the funds section of its info dialog.",
                    'If funds are showing publicly.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['587159802'],
            },
            groupFundsPillEnabled: {
                label: 'Community Funds Pill',
                description: [
                    "Shows a community's funds as a pill on its page if your role can see them, even when they aren't public.",
                    'Clicking it opens the revenue summary.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['74884'],
            },
        },
    },
    Avatar: {
        title: 'Avatar',
        settings: {
            forceR6Enabled: {
                label: 'Remove R6 Warning',
                description: ['Removes the R6 warning when switching to R6.'],
                type: 'checkbox',
                default: true,
            },
            multiEquipEnabled: {
                label: 'Multi-Equip',
                description: [
                    'Allows you to equip multiple items like accessories seamlessly without having to use the advanced tab.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '126448532'],
            },
            stickyAvatarEnabled: {
                label: 'Sticky Avatar Preview',
                description:
                    'This forces the avatar preview to always be in view on the avatar editor.',
                type: 'checkbox',
                default: true,
                contributors: ['587159802'],
            },
            avatarFiltersEnabled: {
                label: 'Avatar Filters',
                description: [
                    'Adds filters to the avatar page, allowing you to filter by effect items, limited, offsale / onsale and more.',
                ],
                type: 'checkbox',
                default: true,
            },
            searchbarEnabled: {
                label: 'Adds a Searchbar to the Avatar Page',
                description: [
                    'Allowing you to quickly search for items in the avatar editor.',
                ],
                type: 'checkbox',
                default: true,
            },
            advancedAvatarTabEnabled: {
                label: 'Advanced Avatar Tab',
                description: [
                    'Adds an Advanced button under your avatar in the avatar editor.',
                    'Add items by name or ID, change the layering order of layered clothing, and adjust the position, rotation and scale of accessories.',
                    'Also lets you customize your full body and headshot thumbnails, with every change previewed instantly using RoAvatar.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: ['rovalra_advanced_avatar_prefs'],
            },
            bodyColorsEnabled: {
                label: 'Custom Body Colors',
                description: [
                    "Adds a custom color to the body colors in the avatar editor, so you are not limited to Roblox's preset palette.",
                    'Colors you pick are saved next to the presets so you can reuse them. Right click a saved color to remove it.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: ['rovalra_body_color_presets'],
                contributors: ['4489102289'],
            },
            bodyCategoriesEnabled: {
                label: 'Extra Avatar Categories',
                description: [
                    'Adds Mood Animations and Dynamic Heads (Asset) to the Body tab, and Eyebrows (Asset) and Eyelashes (Asset) to the Makeup tab in the avatar editor.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['4502342102'],
            },
            gameOutfitsEnabled: {
                label: 'Outfits Per Experience',
                description: [
                    'Lets you set an outfit that gets equipped automatically when you play, one for R6 experiences and one for R15 experiences.',
                    'Experiences that let you choose your own avatar type use whichever of the two matches the type you are currently on.',
                    'Individual experiences can be given their own outfit from their page, which overrides both.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: ['rovalra_game_outfits'],
                contributors: ['4489102289'],
            },
            avatarRotatorEnabled: {
                label: 'Avatar Rotator',
                description: [
                    'Adds an avatar Rotator allowing you to Rotate between different avatars on a set interval.',
                    'Allowing you to have a random avatar equipped every time you join an experience or respawn.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: [
                    'rovalra_avatar_rotator_enabled',
                    'rovalra_avatar_rotator_ids',
                    'rovalra_avatar_rotator_interval',
                ],
            },
        },
    },
    transactions: {
        title: 'Transactions',
        settings: {
            robuxFiatEstimatesEnabled: {
                usesRovalraApi: true,
                label: 'Robux Fiat Estimates',
                description: [
                    'Shows a money estimate beside Robux values on the transactions page, group revenue pages, and related Robux UI.',
                    'You can choose both the display currency and whether the estimate uses Roblox purchase pricing or the current DevEx cash-out rate.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['193520242', '447170745', '2239549101'],
                experimental:
                    'Sometimes shows the wrong amount. And it might causes some issues on the site.',
                childSettings: {
                    robuxFiatDisplayCurrency: {
                        label: 'Display Currency',
                        description: [
                            'Select which currency RoValra should convert Robux estimates into.',
                        ],
                        type: 'select',
                        options: TRANSACTION_FIAT_CURRENCY_OPTIONS,
                        default: 'USD',
                    },
                    robuxFiatRateMode: {
                        label: 'Valuation Mode',
                        description: [
                            'Normal Purchase Rate uses Roblox purchase pricing as the estimate source.',
                            'DevEx Cash-Out Rate uses the current Roblox DevEx cash-out rate of $0.0038 per Earned Robux before converting to your selected currency.',
                        ],
                        type: 'select',
                        options: TRANSACTION_FIAT_RATE_OPTIONS,
                        default: 'normal',
                    },
                    robuxFiatEstimateGradient: {
                        label: 'Estimate Text Gradient',
                        description: [
                            'Customize the gradient used for the fiat estimate text.',
                        ],
                        type: 'gradient',
                        default: ROBUX_FIAT_ESTIMATE_DEFAULT_GRADIENT,
                    },
                    robuxFiatEstimateBold: {
                        label: 'Bold Estimate Text',
                        description: ['Render the fiat estimate text in bold.'],
                        type: 'checkbox',
                        default: false,
                    },
                    robuxFiatEstimateItalic: {
                        label: 'Italic Estimate Text',
                        description: [
                            'Render the fiat estimate text in italic.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    devexEstimateEnabled: {
                        label: 'DevEx Earnings Estimate',
                        description:
                            'Shows your estimated DevEx earnings on the Monetization overview and next to Robux in its charts.',
                        type: 'checkbox',
                        default: true,
                    },
                    devexPayoutMethod: {
                        label: 'DevEx Payment Method',
                        description:
                            'Your DevEx portal payment method. RoValra takes its fee, your US tax withholding and the exchange fee out of DevEx estimates.',
                        type: 'select',
                        options: DEVEX_PAYOUT_METHOD_OPTIONS,
                        default: 'paypal',
                    },
                },
            },
            totalspentEnabled: {
                label: 'Total Spent',
                description: [
                    'This calculates the total amount of Robux and money you have spent on your account based on your transaction history.',
                ],
                type: 'checkbox',
                default: true,
            },
            spendingEnabled: {
                label: 'Spending Breakdown',
                description: [
                    'Shows a timeline of how much Robux you have spent, along with how much you have spent on each creator and experience on the transactions page.',
                    'Click a month or year to filter by it, or use **View purchases** to see everything you bought from a creator or experience.',
                    'Uses the transaction scan from **Total Spent on Experience**.',
                ],
                type: 'checkbox',
                default: true,
                indexedDbStore: 'transactions',
                dependsOn: ['TotalSpentGamesEnabled'],
            },
            revenueEnabled: {
                label: 'Revenue Breakdown',
                description: [
                    'Shows a timeline of how much Robux you have earned from sales, along with who bought from you and which experiences sold the most on the transactions page.',
                    'Also shows the same breakdown on the revenue page of communities you manage.',
                    'Sales are scanned in the background while the page is open, so the first scan may take a while.',
                ],
                type: 'checkbox',
                default: true,
                indexedDbStore: 'transactions',
                contributors: ['2239549101'],
            },
            totalearnedEnabled: {
                label: 'Total Earned',
                description: [
                    'This calculates the amount of Robux you have earned throughout the years via things like gamepasses, item sales, etc.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['546872490', '447170745'],
            },
            pendingrobuxtrans: {
                label: 'Unpending Robux Transactions',
                description: [
                    'This estimates how many Robux will stop pending in 24 hours.',
                ],
                experimental:
                    'May be inaccurate. And will take ages depending on the amount of sales',
                type: 'checkbox',
                default: false,
                contributors: ['546872490', '447170745'],
            },
        },
    },
    Trading: {
        title: 'Trading',
        settings: {
            tradeValuesEnabled: {
                usesRovalraApi: true,
                label: 'Trade Values',
                description: [
                    'This shows a bunch of useful information when trading, stuff like:',
                    'Rolimons Values, Trade differences in values and rap, item demand, item trend and more.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    tradeShowItemValues: {
                        label: 'Show Item Values',
                        description:
                            'Display Rolimons item values on individual trade item cards',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowProjectedIndicator: {
                        label: 'Show Projected Item Indicator',
                        description: 'Display warning icon for projected items',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowRareIndicator: {
                        label: 'Show Rare Item Indicator',
                        description: 'Display rare item indicator icon',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowItemInfo: {
                        label: 'Show Item Info / Trend / Demand',
                        description:
                            'Display item information tooltip with trend, demand and risk data',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowTotalValue: {
                        label: 'Show Total Trade Value',
                        description:
                            'Display total value summary line in trade offers',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowTotalDemand: {
                        label: 'Show Average Demand',
                        description:
                            'Display average demand summary line in trade offers',
                        type: 'checkbox',
                        default: true,
                    },
                    tradeShowDiffPills: {
                        label: 'Show Value / RAP Difference Pills',
                        description:
                            'Display the value and RAP difference comparison pills at the bottom of the trade window',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            tradePreviewEnabled: {
                label: 'Trade Preview',
                description: [
                    'Allows you to preview the value differences of a trade before opening it up.',
                    'Also changes the trade timestamp to a more readable format and adds an "Open in Rolimons" link beside a user\'s username.',
                ],
                type: 'checkbox',
                default: true,
            },
            tradeFilterEnabled: {
                label: 'Trade Filter',
                description:
                    'Adds a search bar to the trade page. Allowing you to search for trades containing specific items.',
                type: 'checkbox',
                default: true,
            },
            tradeSearchEnabled: {
                label: 'Trade Search',
                description:
                    'Allows you to search for items in the create trade pages to quickly find them.',
                type: 'checkbox',
                default: true,
            },
            tradeCompletedDateEnabled: {
                label: 'Trade Completed Date',
                description:
                    'Shows when a completed trade was completed, next to when it was sent.',
                type: 'checkbox',
                default: true,
                storageKey: ['rovalra_trade_completed_dates'],
                contributors: ['2239549101'],
            },
            confirmTradeEnabled: {
                label: 'Trade Protection',
                description:
                    "This adds a small preview of the trade you're making in the accept / decline confirmation pop-up.",
                type: 'checkbox',
                default: true,
            },
            tradeProofEnabled: {
                label: 'Proof Trades',
                description:
                    'This allows you to quickly copy the rolimons proof format for any trade.',
                type: 'checkbox',
                default: false,
                experimental:
                    "This may be inaccurate and may in some cases cause issues resulting in an inaccurate proof. Please verify it's correct before using it.",
            },
            tradeRiskEnabled: {
                label: 'Show Item Risk',
                description:
                    'Shows the calculated risk of an item based on its trading history on item pages and trade pages.',
                type: 'checkbox',
                default: false,
                experimental:
                    "May be inaccurate. It isn't recommended to rely on this completely.",
            },
            blockUserEnabled: {
                label: 'Block User',
                description:
                    'Allows you to block users on the trade page, preventing them from sending you trade offers.',
                type: 'checkbox',
                default: false,
                contributors: ['1960518316'],
            },
            sendTradeEnabled: {
                label: 'Send Trade',
                description:
                    'Allows you to send new trade offers to other users from the trade page.',
                type: 'checkbox',
                default: false,
                contributors: ['1960518316'],
            },
            tradeRecentItemsEnabled: {
                label: 'Recent Trade Items',
                description: [
                    'Remembers the items you recently offered and requested, and shows them above each inventory when making a trade.',
                    'Clicking one finds and selects it for you. Your history is only stored on this device.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_trade_recent_items',
                contributors: ['2239549101'],
            },
            tradeQuickActionsEnabled: {
                label: 'Trade Quick Actions',
                description: [
                    'Adds quick actions to the trades page, letting you only show trades above a certain value or hide trades that are a loss for you.',
                    'Also adds a button to decline every received trade that is a loss by value, after asking you to confirm.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['2239549101'],
            },
        },
    },
    Plus: {
        title: 'Roblox Plus',
        settings: {
            reducePlusAds: {
                label: 'Less Roblox Plus',
                description: [
                    'Makes Roblox Plus advertising more subtle.',
                    'Not recommended if you have an active Roblox Plus subscription.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    removeAllPlusAdds: {
                        label: 'Remove all Roblox Plus advertising.',
                        type: 'checkbox',
                        default: false,
                    },
                },
                contributors: ['1564574922', '476449201'],
            },
            PlusPrivateServerTooltipEnabled: {
                label: 'Roblox Plus Free Server Tooltip',
                description: [
                    'Adds a tooltip showing the original cost of a private server if it is free due to Roblox Plus.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['447170745', '546872490'],
                locked: 'Roblox made their own version of this.',
                isPermanent: true,
            },

            currencyTransferEnabled: {
                label: 'Send Robux',
                description: [
                    "This allows Roblox Plus subscribers to start a currency transfer by pressing the (...) on anyone's profile.",
                ],
                type: 'checkbox',
                default: true,
                locked: 'Roblox released their own version of this feature',
                isPermanent: true,
                hidden: true,
            },
            sendRobuxEnabled: {
                label: 'Send Robux',
                description: [
                    "This allows Roblox Plus subscribers to start a transfer by pressing the (...) on anyone's profile, but now directly on the website!",
                    'You can also use the "Send" button on the [Buy Robux](https://www.roblox.com/upgrades/robux) page.',
                    'If you have an account under 18 you may need to accept Robux transfers in the notifications tab.',
                ],
                childSettings: {
                    keepRobuxAppButtonEnabled: {
                        label: 'Keep The Open In App button',
                        description: [
                            'Keeps the profile item that opens the app to send Robux.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
                contributors: ['650766686'],
                type: 'checkbox',
                default: true,
            },
            plusStatsEnabled: {
                label: 'Show Plus Stats',
                description:
                    "Shows Roblox Plus Stats on the [Plus](https://www.roblox.com/plus) page even if you aren't subscribed.",
                type: 'checkbox',
                default: true,
                contributors: ['650766686'],
            },
            plusTransferLimitsEnabled: {
                label: 'Show Plus Transfer Limits',
                description:
                    'Shows how much Robux you have left before the daily and monthly Roblox Plus transfer limits on the [Plus](https://www.roblox.com/plus) page.',
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_robux_transfer_limits_v1',
                contributors: ['48255812', '447170745'],
            },
            plusReferralEnabled: {
                label: 'Show RoValra Plus Referral',
                description:
                    'Shows RoValra’s referral offer on the [Plus](https://www.roblox.com/plus) page. Only new Roblox Plus users qualify for the reward.',
                type: 'checkbox',
                default: true,
                contributors: ['231260921', '447170745'],
            },
        },
    },
    Navigation: {
        title: 'Navigation',
        settings: {
            privacyTogglesEnabled: {
                label: 'Privacy Toggles in Navigation',
                description: [
                    'This setting adds a <icon filled>lock-closed</icon> button to the top navigation bar.',
                    'This allows you to quickly manage privacy settings.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['650766686', '48255812'],
                childSettings: {
                    // Toggles to be in the menu
                    privacyTogglesDropdownOnlineStatusEnabled: {
                        label: 'Online Status Toggle',
                        description: ['Quickly manage your online status.'],
                        type: 'checkbox',
                        default: true,
                    },
                    privacyTogglesDropdownJoinStatusEnabled: {
                        label: 'Experience Status Toggle',
                        description: [
                            'Quickly manage who can join you in experiences.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    privacyTogglesDropdownPrivateServerPrivacyEnabled: {
                        label: 'Private Server Privacy Toggle',
                        description: [
                            'Quickly manage who can invite you to private servers.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    privacyTogglesDropdownInventoryPrivacyEnabled: {
                        label: 'Inventory Privacy Toggle',
                        description: [
                            'Quickly manage who can view your inventory.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    // Keep this one last please
                    privacyTogglesOldIconEnabled: {
                        label: 'Old QOL Toggles Icon',
                        description: [
                            'Enable the old QOL Toggles icon (<icon>three-bars-horizontal</icon>). <b>Needs a refresh</b>',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            qolTogglesEnabled: {
                label: 'Adds quality of life toggles to the navigation bar',
                description:
                    'Allowing you to quickly change your online status, experience status, private server privacy, and inventory visibility without going into settings.',
                type: 'checkbox',
                default: false,
                contributors: ['447170745', '8345351117'],
                exclusiveWith: ['privacyTogglesEnabled'],
                isPermanent: true,
                locked: 'Replaced by Privacy Toggles in Navigation',
                deprecated: 'Replaced by Privacy Toggles in Navigation.',
                hidden: true,
            },
            accountSwitcherEnabled: {
                label: 'Account Switcher',
                description: [
                    'Adds a <icon>person-with-smaller-person</icon> button to the top navigation bar, next to the settings icon, or next to the sign up button when logged out.',
                    'This lets you save multiple Roblox accounts and quickly switch between them.',
                    'Saved accounts are stored locally in your browser and never leave your device.',
                    "**Anyone with access to your browser could use the saved accounts, only use this on a device you trust. Don't use this feature on a shared desktop such as a school computer**",
                ],
                type: 'checkbox',
                default: false,
                requiredPermissions: ['cookies'],
                storageKey: 'rovalra_account_switcher_accounts',
                contributors: ['447170745'],
            },
            rovalraStoreSidebarLinkEnabled: {
                label: 'RoValra Store sidebar link',
                description:
                    'Adds a RoValra Store link below Communities in the Roblox sidebar that opens the RoValra store.',
                type: 'checkbox',
                default: true,
            },
            sidebarCollapseEnabled: {
                label: 'Collapsible Sidebar',
                description: ['Adds a button to collapse the Roblox sidebar.'],
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '2963377564'],
                storageKey: 'rovalraSidebarCollapsed',
                childSettings: {
                    sidebarExpandOnHover: {
                        label: 'Expand on Hover',
                        description: [
                            'Temporarily expands the collapsed sidebar while hovering over it.',
                        ],
                        type: 'checkbox',
                        default: false,
                        contributors: ['4632962611'],
                    },
                },
            },
            friendsNavbarButtonEnabled: {
                label: 'Friends Navbar Button',
                description: [
                    'Adds a <icon>two-people</icon> button to the top navigation bar that opens your friend requests.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4502342102'],
            },
            messagesNavbarButtonEnabled: {
                label: 'Messages Navbar Button',
                description: [
                    'Adds a <icon>speech-bubble-align-center</icon> button to the top navigation bar that opens your messages inbox.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4502342102'],
            },
            hideFriendRequestCountEnabled: {
                label: 'Hide Friend Request Count',
                description: [
                    'Hides the friend request count beside Friends in the sidebar.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4632962611'],
            },
            hideMessageCountEnabled: {
                label: 'Hide Message Count',
                description: [
                    'Hides the message count beside Messages in the sidebar.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4502342102'],
            },
            sidebarLayoutEnabled: {
                label: 'Sidebar Layout',
                description: [
                    'Lets you reorder and hide buttons in the Roblox sidebar.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['2963377564', '3598865306'],
                storageKey: [
                    'rovalra_sidebar_layout_order',
                    'rovalra_sidebar_layout_hidden',
                ],
            },
            voiceBanIndicatorEnabled: {
                label: 'Voice Ban Indicator',
                description: [
                    'Shows a voice status icon in the top bar while your Roblox voice chat is suspended.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['4632962611'],
            },
            topbarLayoutEnabled: {
                label: 'Topbar Layout',
                description: [
                    'Lets you reorder and hide buttons in the Roblox topbar.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
                storageKey: [
                    'rovalra_topbar_layout_order',
                    'rovalra_topbar_layout_hidden',
                ],
                locked: 'Too much work to up keep. Sorry :C',
                isPermanent: true,
            },
            moreRobuxDigitsEnabled: {
                label: 'More Robux Digits',
                description: [
                    'Shows additional digits for abbreviated Robux balances such as 1M+ in the navigation bar.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    moreRobuxDigits: {
                        label: 'Digits to Show',
                        description: [
                            'Choose how many digits to show after the decimal point in abbreviated Robux balances.',
                        ],
                        type: 'select',
                        options: [
                            { label: '1 digit', value: '1' },
                            { label: '2 digits', value: '2' },
                            { label: 'All digits', value: 'all' },
                        ],
                        default: '1',
                    },
                },
            },
            ageKidsThemeEnabled: {
                label: 'Age Theme',
                description: [
                    'Lets you choose which Roblox age theme is used across the site.',
                    'Overrides other age-theme settings.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['447170745', '650766686'],
                childSettings: {
                    ageThemeSelection: {
                        label: 'Theme',
                        description:
                            'Choose which Roblox age theme class should be applied.',
                        type: 'select',
                        options: [
                            { label: 'Normal Roblox', value: 'normal' },
                            { label: 'Roblox Kids', value: 'kids' },
                            { label: 'Roblox Select', value: 'select' },
                            {
                                label: 'Roblox Leaked Select (Start Mode)',
                                value: 'startmode',
                            },
                        ],
                        default: 'normal',
                    },
                    ageThemeNavbarEnabled: {
                        label: 'Show Age Theme in the navigation bar',
                        description:
                            'Adds a navigation bar button for switching the age theme live.',
                        type: 'checkbox',
                        default: false,
                    },
                    ageThemeTextMatch: {
                        label: 'Match Age Badge',
                        description: [
                            'Matches the age badge text to the theme you listed.',
                            '(Note: this is overridden by Custom Age Theme Badge Text.',
                            'This also means that this will be **automatically turned off** if',
                            'the Custom Age Theme Badge Text setting is active.)',
                        ],
                        type: 'checkbox',
                        default: true,
                        exclusiveWith: ['ageKidsTextEnabled'],
                        contributors: ['650766686'],
                    },
                },
            },
            ageKidsTextEnabled: {
                label: 'Custom Age Theme Badge Text',
                description: [
                    'Change the "SELECT" or "KIDS" text in the badge by the Roblox logo.',
                    "You can even use this if you're not in those age groups!",
                    'If you want you can also choose to hide the badge.',
                ],
                type: 'checkbox',
                default: false,
                exclusiveWith: ['ageThemeTextMatch'],
                contributors: ['650766686', '1564574922'],
                childSettings: {
                    ageKidsTextInput: {
                        label: 'Custom Badge Text',
                        description: [
                            'The text you would like to display in the badge.',
                            'Maximum 30 characters.',
                            'This will be overridden by the Hide The Badge setting',
                        ],
                        type: 'input',
                        default: null,
                        contributors: ['10646979010', '1564574922'],
                    },
                    ageKidsTextPushNavbarEnabled: {
                        label: 'Show Full Badge Text',
                        description: [
                            'Expands the badge to show all of your custom text.',
                            'Moves the navigation links to the right when more room is needed.',
                        ],
                        type: 'checkbox',
                        default: false,
                        contributors: ['10646979010'],
                    },
                    ageKidsTextHiddenEnabled: {
                        label: 'Hide The Badge',
                        description:
                            'Hide the badge text describing your age group.',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            hideRoValraSettingsNavbarDropdown: {
                label: 'Hide RoValra Settings from the navigation bar dropdown',
                description:
                    'Removes the RoValra Settings shortcut from the Roblox settings dropdown in the top navigation bar.',
                type: 'checkbox',
                default: false,
            },
            betaProgramsEnabled: {
                label: 'Adds a beta programs toggle to the navigation bar',
                description:
                    "This allows you to toggle beta programs you're enrolled in easily.",
                type: 'checkbox',
                default: false,
                contributors: ['447170745', '48255812'],
                childSettings: {
                    previousBetaProgramsEnabled: {
                        label: 'Show Previous Beta Programs',
                        description:
                            'Stores beta programs you have seen before and shows programs that are no longer returned by Roblox as disabled entries in the dropdown.',
                        type: 'checkbox',
                        default: true,
                        storageKey: 'rovalra_previous_beta_programs',
                    },
                },
            },
            transactionsSidebarLinkEnabled: {
                label: 'My Transactions sidebar link',
                description:
                    'Adds a My Transactions link below Communities in the Roblox sidebar.',
                type: 'checkbox',
                default: false,
                contributors: ['193520242', '447170745'],
            },
            quickSearchEnabled: {
                label: 'Quick Search',
                description:
                    'This adds an autocomplete to the search dropdown for users, friends and experiences',
                type: 'checkbox',
                default: true,
                childSettings: {
                    userSearchEnabled: {
                        label: 'Quick User Search',
                        description:
                            'Shows a user that matched what you searched in the search dropdown.',
                        type: 'checkbox',
                        default: true,
                    },
                    gameSearchEnabled: {
                        label: 'Quick Experience Search',
                        description:
                            'Shows an experience that has the best match to what you searched in the search dropdown.',
                        type: 'checkbox',
                        default: true,
                    },
                    friendSearchEnabled: {
                        label: 'Quick Friend Search',
                        description:
                            'Shows a list of friends that has the best match to what you searched in the search dropdown.',
                        type: 'checkbox',
                        default: true,
                    },
                    itemSearchEnabled: {
                        label: 'Quick Item Search',
                        description:
                            'Shows limited items whose Rolimons acronym matches what you searched, like 8BRC for the 8-Bit Royal Crown.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            searchHistoryEnabled: {
                label: 'Search History',
                description:
                    'This tracks what you search on Roblox and allows you to view it.',
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_search_history',
            },
            GroupFundsEnabled: {
                label: 'Show Community Funds',
                description:
                    'Shows the funds of a specific community when pressing your Robux amount in the navigation bar.',
                type: 'checkbox',
                default: false,
                storageKey: 'rovalra-group-funds-data',
                childSettings: {
                    GroupFundsNavbarTotalEnabled: {
                        label: 'Combine Community Funds with Robux Balance',
                        description:
                            'Combines your Robux balance with your configured community funds in the navbar. Click the balance to see your Robux and each community separately.',
                        type: 'checkbox',
                        default: false,
                        contributors: ['278039610', '476449201'],
                    },
                    GroupFindsCombinedEnabled: {
                        label: 'Show combined tab',
                        description:
                            'Shows a combined tab for community funds in the group funds page. This is useful if you have a lot of community funds and want to see them all at once.',
                        type: 'checkbox',
                        default: false,
                        contributors: ['3598865306'],
                    },
                    GroupFundsIds: {
                        label: 'Community IDs',
                        description:
                            'The IDs of the communities to show funds for.',
                        type: 'list',
                        default: [''],
                        addButtonText: 'Add Another Community',
                        placeholder: 'Enter Community ID...',
                    },
                },
            },
            incidentTrackingEnabled: {
                label: 'RoValra Status Banners',
                description: [
                    "This feature shows when RoValra, or it's services are experiencing issues. We do not recommend turning this off.",
                ],
                type: 'checkbox',
                default: true,
                contributors: ['650766686'],
            },
            removeDownloadButton: {
                label: 'Remove Download Button',
                description: [
                    'Removes the out of place download button from the topbar.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['3602693727'],
            },
        },
    },
    Miscellaneous: {
        title: 'Miscellaneous',
        settings: {
            browserNotificationsEnabled: {
                label: 'Browser Notifications',
                description:
                    'Sends browser notifications for the things you pick below.',
                type: 'checkbox',
                default: false,
                requiredPermissions: ['notifications'],
                storageKey: ['rovalra_notifications_state'],
                contributors: ['2239549101'],
                childSettings: {
                    tradeNotificationsEnabled: {
                        usesRovalraApi: true,
                        label: 'Trades',
                        description: 'Notifies you when you get a new trade.',
                        type: 'checkbox',
                        default: true,
                    },
                    friendNotificationsEnabled: {
                        label: 'Pinned Friends',
                        description:
                            'Notifies you when a pinned friend joins an experience.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            updateChangelogHeaderEnabled: {
                label: 'Update Changelog Header',
                description: [
                    'Shows a header at the top of every page after RoValra updates, linking to the changelog.',
                    'It goes away for good once you close it, open the changelog, or leave it alone for a minute.',
                ],
                type: 'checkbox',
                default: true,
                storageKey: [
                    'lastSeenChangelogVersion',
                    'updateChangelogHideAt',
                ],
                contributors: ['2239549101'],
            },
            richRobloxLinksEnabled: {
                label: 'Rich Roblox Links',
                description: [
                    'Turns Roblox links in descriptions into pills with their icon, name and verified badge.',
                    'Hover a pill to preview the community, user, experience or item.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['2239549101'],
            },
            sidebarVerifiedBadgeEnabled: {
                label: 'Fixes a few spots where the verified badge is missing',
                description: [
                    "Shows the verified badge next to your name in the sidebar and top bar if you're verified.",
                ],
                type: 'checkbox',
                default: false,
                isPermanent: true,
                locked: 'Roblox is adding an official version of this.',
            },
            disableThumbnailBackground: {
                label: 'Disable Thumbnail Backgrounds',
                description: [
                    'This prevents profile backgrounds from showing in avatar headshots and other places.',
                ],
                type: 'checkbox',
                default: false,
            },
            deeplinkLaunchOverrideEnabled: {
                label: 'Launch Roblox Through Deeplinks',
                description: [
                    "Overrides Roblox's launching so every join opens the client through roblox:// deeplinks instead.",
                    'This can be less reliable than the normal launcher.',
                ],
                type: 'checkbox',
                default: false,
            },
            disableThumbnailProfileFrame: {
                label: 'Disable Roblox Thumbnail Profile Frames',
                description: [
                    'This prevents Roblox profile frames from showing around avatar headshots.',
                ],
                type: 'checkbox',
                default: false,
            },
            ExplorerEnabled: {
                label: 'Explorer',
                description: [
                    'Adds an Explorer button on item pages and your experiences.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['9502859424'],
            },
            ServerdataEnabled: {
                usesRovalraApi: true,
                label: "Send Server IDs and Place IDs to RoValra's API",
                description: [
                    "This feature sends server IDs and place IDs to RoValra's API when you browse the site.",
                    'This data is used for the server uptime and the Total Servers features.',
                    'Leaving this feature on will help improve the Server Uptime and Total Servers features.',
                    'This can use extra bandwidth compared to other features, if you are in limited bandwidth it is recommended to turn this off.',
                ],
                type: 'checkbox',
                default: true,
            },
            ServerdataLegacyEnabled: {
                usesRovalraApi: true,
                label: 'Use Legacy Server Data Submission',
                description: [
                    'Sends only server IDs and place IDs.',
                    'Pretty much nerdy experimental development stuff.',
                ],
                type: 'checkbox',
                default: true,
            },
            playtimeEnabled: {
                usesRovalraApi: true,
                label: 'Playtime Tracking',
                description: [
                    'Allows RoValra to track and store how long you are playing a game for which allows you to view the total playtime on that game.',
                    "This is currently experimental and won't show up anywhere in the extension until a future update.",
                    'This information is stored server side.',
                ],
                type: 'checkbox',
                default: true,
            },
            loginBannerEnabled: {
                label: 'Login Banner',
                description: [
                    "Adds a banner to the login page to verify you're on the official Roblox website.",
                    "This helps prevent phishing by ensuring you know when you're on the real site.",
                ],
                type: 'checkbox',
                default: false,
            },

            legacyThemeSwitcherEnabled: {
                label: 'Legacy Theme Switcher',
                description: [
                    'This adds a dropdown in the Roblox settings which replicates how the old theme switcher worked',
                    "This means you won't have to switch to your preferred theme when logging in on a new browser.",
                ],
                type: 'checkbox',
                default: false,
                contributors: ['2615068449'],
            },

            modernIconsEnabled: {
                label: 'Modern Icons',
                description: [
                    'Replaces default Roblox playing and like icons on the site, with the new modern icons used by the client.',
                ],
                type: 'checkbox',
                default: true,
                lockedBy: {
                    setting: 'roblox2016ThemeEnabled',
                    reason: 'Turn off the 2016 Roblox Theme to use Modern Icons.',
                },
            },

            cssfixesEnabled: {
                label: 'Site Fixes',
                description: [
                    'This fixes various site issues or just poor design choices by Roblox.',
                ],
                type: 'checkbox',
                default: true,
                childSettings: {
                    giantInvisibleLink: {
                        label: "Fix the Continue and Favorites buttons' clickable area",
                        description: [
                            'Fixes the Continue and Favorites buttons on the home page being wider than shown visually.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    gameTitleIssueEnable: {
                        label: 'Fix the experience title issues',
                        description:
                            'Fixes the top and bottom of experience titles on profiles getting cut off.',
                        type: 'checkbox',
                        default: true,
                    },
                    FixCartRemoveButton: {
                        label: 'Fix Cart Remove Button Size',
                        description:
                            'Fixes the size of the remove item from cart button being super small in the shopping cart.',
                        type: 'checkbox',
                        default: true,
                        contributors: ['4866259395', '447170745'],
                    },
                    profileUsernameSpacingFixEnabled: {
                        label: 'Keep profile usernames spaced from the top',
                        description:
                            "Prevents your username from being moved up to a place where it's harder to read because of extensions adding features.",
                        type: 'checkbox',
                        default: true,
                    },
                    themeScrollbarFixEnabled: {
                        label: 'Match the scrollbar to your theme',
                        description:
                            'Fixes the page scrollbar showing up light on dark theme, or dark on light theme, and makes it blend in with the page.',
                        type: 'checkbox',
                        default: false,
                        contributors: ['74884'],
                    },
                },
            },
            eastereggslinksEnabled: {
                label: 'Easter Egg Links',
                description: [
                    "Adds Easter eggs to random links that otherwise wouldn't do anything.",
                    'Some easter eggs redirect offsite.',
                ],
                type: 'checkbox',
                default: true,
            },
            useOldRovalraLogo: {
                label: 'Use Old RoValra Logo',
                description:
                    'Brings back the old RoValra logo across the extension.',
                type: 'checkbox',
                default: false,
            },
            MemoryleakFixEnabled: {
                label: 'Fix Roblox Memory Leak',
                description: [
                    'This attempts to fix the memory leak caused by the Roblox website when reloading a page or navigating the site.',
                    "This fix will redirect most URL changes to 'about:blank' and then to the intended URL, which fixes the memory leak, but may cause a slight flicker when navigating and issues with the back and forward arrows.",
                    "If you don't know what a memory leak is or you don't feel like Roblox is using too much memory, you can leave this off.",
                    "**This feature isn't recommended anymore; it seems like Roblox has fixed the memory leak.**",
                ],
                type: 'checkbox',
                default: false,
                locked: "This issue has long since been fixed by Roblox, so the feature isn't needed anymore.",
                isPermanent: true,
                requiredPermissions: ['webNavigation'],
            },
            firstAccountEnabled: {
                label: 'First Account?',
                description:
                    "This adds a section in Roblox's settings showing if Roblox considers your Roblox account the first Roblox account you created.",
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_first_account_cache',
                contributors: ['4866259395', '447170745'],
            },
            trustedCreatorEnabled: {
                label: 'In Trusted Creator Program?',
                description:
                    "This adds a section in Roblox's settings showing whether Roblox considers your account part of the Trusted Creator Program.",
                type: 'checkbox',
                default: true,
                storageKey: 'rovalra_trusted_creator_cache',
            },
            revertLogo: {
                label: 'Change the app launch icon',
                description: [
                    'This changes the icon that shows when you join an experience.',
                    'Old icon is the icon it had before they changed it to the new app client icon.',
                    'And of course, a custom icon can be any image you want.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    customLogoData: {
                        label: 'Custom icon',
                        description: [
                            'Upload your custom image. Maximum file size is 1MB.',
                        ],
                        type: 'file',
                        default: null,
                        compressSettingName: 'compressCustomLogo',
                        storageKey: 'customLogoData',
                    },
                    compressCustomLogo: {
                        label: 'Compress Custom Icon',
                        description: [
                            'Compresses the image to reduce storage space (max 512px, JPEG 80% quality for photos, PNG for transparent images).',
                            'Disable this to keep full quality and transparency, but it may use more storage space.',
                            'Uncompressed images must still be under 1MB.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            settingChangeNote: {
                label: 'Setting changes alerts',
                description: [
                    'Shows you whenever certain settings were replaced or removed.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['1564574922'],
            },
            FunStuffEnabled: {
                label: 'Fun Stuff tab',
                description: ['Shows the Fun Stuff tab in RoValra settings.'],
                type: 'checkbox',
                default: false,
            },
        },
    },
    AntiAccountTracking: {
        title: 'Privacy',
        settings: {
            streamermode: {
                label: 'Streamer Mode',
                description: [
                    "This feature hides information that you most likely don't want to accidentally show on something like a live stream.",
                ],
                type: 'checkbox',
                default: false,
                experimental:
                    "This may cause some issues since it tricks Roblox into thinking your private info is something it isn't.",
                contributors: [
                    '447170745',
                    '48255812',
                    '3050364170',
                    '127238',
                ],
                childSettings: {
                    settingsPageInfo: {
                        label: 'Hide Private Information on the settings page',
                        description: [
                            "This visually replaces your Email, Phone Number, Sessions, and account location with 'RoValra Streamer Mode Enabled'.",
                            'And completely hides your Age Group, previous usernames in settings and Birthday.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    hideRobux: {
                        label: 'Hide Robux',
                        description: [
                            "Simply hides your Robux by changing it to 'Hidden'.",
                            'Also blurs the amounts on the transactions page, your Total Spent, Total Earned and pending Robux stats, what you spent in an experience, and your RAP on your own profile.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    hideRobuxRevealOnClick: {
                        label: 'Reveal Robux on click',
                        description: [
                            'Lets you click your hidden Robux to show the real amount again, together with its fiat estimate.',
                            'Clicking it again hides your Robux, and it also hides itself again whenever you reload or leave the page.',
                        ],
                        type: 'checkbox',
                        default: false,
                        condition: {
                            parent: 'hideRobux',
                            value: true,
                            hide: false,
                        },
                    },
                    hideMyName: {
                        label: 'Hide my name',
                        description: [
                            'Blurs your username and display name everywhere they show up, like the top bar, sidebar, home greeting, your profile and the transactions page.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    hideFriendNames: {
                        label: "Hide friends' names",
                        description: [
                            "Blurs your friends' usernames and display names wherever they show up, like the friends list, Home, chat and game pages.",
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    blurFriendAvatars: {
                        label: "Blur friends' avatars",
                        description: [
                            "Blurs your friends' avatars in the friends list, the Home friends row and anywhere else that links to a friend's profile.",
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    hideFriendRequestNames: {
                        label: 'Hide friend request names',
                        description: [
                            'Blurs the names of people sending you friend requests, so nobody can get their name on stream by spamming requests.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                    hideBlockedList: {
                        label: 'Hide blocked users',
                        description: [
                            "Blurs the names of people you've blocked, like in the blocked list in settings and in Bulk Unblock.",
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            bulkUnblockEnabled: {
                label: 'Bulk Unblock',
                description: [
                    'Allows you to select and unblock multiple blocked users at once.',
                    'You will be asked to confirm before any users are unblocked.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['4632962611'],
                childSettings: {
                    openBulkUnblockManager: {
                        label: 'Manage Blocked Users',
                        description: [
                            'View your blocked users and select multiple users to unblock.',
                        ],
                        type: 'button',
                        buttonText: 'Open Manager',
                        event: 'rovalra:openBulkUnblock',
                    },
                },
            },
            spoofAsOffline: {
                label: 'Spoof status as Offline',
                description: [
                    'Makes you appear as offline to you and other people.',
                    "This is useful if you want to appear offline while still allowing friends to join you in experiences, since Roblox's official offline status doesn't allow this.",
                    'Joining an experience will overwrite this status.',
                    'This may take a few minutes to actually change your status to offline after turning on the feature.',
                ],
                type: 'checkbox',
                default: false,
                exclusiveWith: [
                    'spoofAsStudio',
                    'spoofAsOnline',
                    'spoofAsGame',
                ],
                contributors: ['447170745', '109176680'],
            },
            spoofAsStudio: {
                label: 'Spoof status as In Studio',
                description: [
                    "Makes your online status appear as 'In Studio' to you and other users.",
                    'Joining an experience will overwrite this status.',
                    'The Spoofed Status will only show if RoValra is enabled and a Roblox page is open.',
                ],
                type: 'checkbox',
                default: false,
                exclusiveWith: [
                    'spoofAsOffline',
                    'spoofAsOnline',
                    'spoofAsGame',
                ],
                contributors: ['447170745', '109176680'],
            },
        },
    },
    FunStuff: {
        title: 'Fun Stuff',
        settings: {
            iconElementUsageDescription: {
                label: 'icon Element Usage',

                description: [
                    'You can use the `<icon>` element to put icons in places',
                    'To use an `<icon>` element simply do the following `<icon>tilt</icon>` <icon>tilt</icon>',
                    'If you want the icon to be filled simply do the following `<icon filled>thumb-up</icon>` <icon filled>thumb-up</icon>',
                    'To use RoValra icons, simply do the following: `<icon rovalra>contributor</icon>` <icon rovalra>icon</icon>.',
                    'To use Google Material Icons, simply do the following: `<icon material>bookmark</icon>` <icon material>bookmark</icon>.',
                    'You can also use the `size` property to change the size to a specific css length or even use presets like `x-small`, `small`, `medium`, `large`, `x-large`, and `xx-large`',
                    'You can use the `<icon>` element in the Custom Age Theme Badge Text setting.',
                ],
                contributors: ['650766686', '1564574922'],
            },
            bandurationsEnabled: {
                label: 'All possible ban durations',

                description: [
                    "**This doesn't include voice chat bans.**",
                    "**Any text saying 'Note:' is a note added by Valra to explain stuff better.**",
                    '- Banned for 1 Day',
                    '- Banned for 3 Days',
                    '- Banned for 7 Days',
                    '- Banned for 14 Days',
                    '- Account Deleted',
                    '• Warning',
                    '• Banned for 6 Months',
                    '• Banned for 1 Year',
                    "• Note: the things below aren't bans but instead tell you what will happen if you do it again. This doesn't always show when you get banned.",
                    "• The things below are called 'Foreshadow bans'.",
                    '• If you violate the Community Standards again, your account may be suspended in the future. ',
                    '• If you violate the Community Standards again, your account may be suspended for at least 1 day.',
                    '• If you violate the Community Standards again, your account may be suspended for at least 3 days.',
                    '• If you violate the Community Standards again, your account may be suspended for at least 7 days.',
                    '• If you violate the Community Standards again, your account may be permanently banned from Roblox.',
                    '- Note: 2 days, 1 hour, 3 hours, 6 hours and 12 hours bans might not be in use.',
                    '• Banned for 2 Days',
                    '• Banned for 3 Hours',
                    '• Banned for 6 Hours',
                    '• Banned for 12 Hours',
                    '• Banned for 1 Hour',
                    '• Account Terminated',
                    '• Banned for 60 Days',
                ],
                default: null,
            },

            BanReasons: {
                label: 'All possible ban reasons on Roblox, some ban reasons have been censored by Valra.',
                description: [
                    '**All ban reasons are 100% confirmed**',
                    '**Keep in mind these are ban reasons, which is basically categories each ban might fall into.**',
                    "**Any text saying 'Note:' is a note added by Valra to explain stuff better.**",
                    "- None (Note: Likely used when there isn't a ban reason and instead only a moderator note.)",
                    '- Profanity',
                    '- Harassment',
                    '- Spam',
                    '- Advertisement',
                    '• Scamming',
                    '• Adult Content',
                    '• Inappropriate',
                    '• Privacy',
                    '• Unclassified Mild',
                    '• BlockedContent',
                    '• Minor Swearing',
                    '• Distorted Audio',
                    '• Loud Earbleeders',
                    '• Players Screaming into Microphone',
                    '• Swearing',
                    '• P####graphic Sounds',
                    '• Explicit S##ual References and Innuendo',
                    '• Dr## and Alc###l References',
                    '• Discriminatory or N##i Content',
                    '• Dating Imagery',
                    '• Discriminatory Content',
                    '• Dr##s, Alc###l',
                    '• DMCA',
                    '• Explicit N####y/P##n',
                    '• Gang Images',
                    '• N###s',
                    '• Personal Attack/Harassment/Bullying',
                    '• Red Armbands (Not N###s) ',
                    '• Suggestive/S##ualized Imagery',
                    '• S####de/Self-####',
                    '• Clickbait Ads',
                    '• Inappropriate Content',
                    '• Not Related to Roblox',
                    '• Off-Site Links',
                    '• Hidden Message Clothing',
                    '• None of the Above',
                    '• Account Theft',
                    '• Asset Ownership',
                    '• Billing',
                    '• Compromised Account',
                    '• Copyright/DMCA',
                    '• Derogatory/Harassment',
                    '• Depressive',
                    '• Discriminatory',
                    '• Exploiting',
                    '• Text Filter / Profanity',
                    '• Gr###ing',
                    '• Illicit Substance',
                    '• Malicious',
                    '• Misleading',
                    '• Dating',
                    '• Phishing/Scam',
                    '• Real Info',
                    '• RMT (Note: Real money transaction)',
                    '• S##ual/Adult Content',
                    '• Shock',
                    '• Threats',
                    '• Real-Life Tragedy',
                    '• Politics',
                    '• Encouraging Dangerous Behavior',
                    '• Other',
                    '• Dating and Romantic Content',
                    '• S##ual Content',
                    '• Directing Users Off-Platform',
                    '• Privacy: Asking for PII',
                    '• Privacy: Giving PII',
                    '• Impersonation',
                    '• Extortion and Blackmail',
                    '• Illegal and Regulated Content',
                    '• Misusing Roblox Systems',
                    '• Political Content',
                    '• T###orism/Extremism',
                    '• Child Endangerment',
                    '• Real-Life Threats',
                    '• Cheat and Exploits',
                    '• Seeking S##ual Content',
                    '• Disruptive Audio',
                    '• Contests and Sweepstakes',
                    '• Threats or Abuse of Roblox Employees or Affiliates',
                    '• Roblox Economy',
                    '• IRL Dangerous Activities',
                    '• Intellectual Property Violation',
                    '• Off Platform Speech and Behavior',
                    '• Violent Content and Gore',
                    '• Advertising',
                    '• Chargeback',
                    '• DMCA Early Legal Strike',
                    '• DMCA Final Legal Strike',
                    '• You created or used an account to avoid an enforcement action taken against another account determined from your account information, such as your account email, phone number, or other information (Note: This is not a ban reason; this is a moderator note)',
                    '• Trademark Violation',
                    '• Roblox does not permit using third-parties to buy, sell, or trade Robux, promotional codes that falsely appear to be from Roblox Corporation, or inappropriate use of the community payout system. (Note: This is not a ban reason; this is a moderator note)',
                    "- Note: Fun fact—the 'using third-parties to buy, sell, or trade Robux' moderator notes are called 'Virtual Casino' bans in the code.",
                ],

                default: null,
            },
            appealstuff: {
                label: 'Appeals related stuff',
                description: [
                    '**Appeal Outcomes & Decisions**',
                    '- Appeal denied',
                    '- We have reviewed your appeal. This activity is still in violation of Roblox Community Standards.',
                    '- Appeal accepted',
                    '- We have reviewed your appeal. This activity is not in violation of Roblox Community Standards. Any consequence related to this activity is reversed.',
                    '- We have reviewed your appeal. This activity is still in violation of Roblox Community Standards. However, we’ve updated the violation category.',
                    '**Appeal Instructions & Information**',
                    '- Appeal something not shown',
                    '- Request Appeal',
                    '- Additional info (optional)',
                    '- You can appeal by {date}',
                    '- View past violations and manage your appeals. All content and behavior must adhere to the {link}Roblox Community\nStandards{linkEnd}.',
                    '- Reviews are based on {link}Roblox Community Standards{linkEnd}',
                    '- Learn more about appeals {link}here{linkEnd}.',
                    '**Error Messages & Support Fallbacks**',
                    '- Appeals information not found',
                    '- If you would like to appeal something not shown here please visit {link}Support{linkEnd}',
                    "- You've reached the maximum number of appeals. You may no longer appeal this {assetType}.",
                ],
                default: null,
            },
            captcha: {
                label: 'All the places where you can get a captcha on Roblox',
                description: [
                    "Roblox, I'm still mad that you denied my captcha bypass just to fix it a few weeks later 😡😡😡😡😡",
                    '- sign up',
                    '- login',
                    '- change password',
                    '- redeeming a gift card',
                    '- submitting a support ticket',
                    '- buying an item (speculation, might have been removed)',
                    '- posting on a group wall (likely gonna be the same for group forum posts)',
                    '- joining a group',
                    "- 'generic challenge'—no idea what they mean by that.",
                    '- following a user',
                    "- uploading 'clothing asset'—could also be the same for any asset, but I'm unsure.",
                    '- posting a comment on an asset (comments on assets have been removed)',
                ],
                default: null,
            },
        },
    },
    WebsiteCustomization: {
        title: 'Website Customization',
        settings: {
            CustomThemeBackgroundEnabled: {
                label: 'Customizable Background Image',
                description:
                    'Allows you to add a custom background image to the Roblox website.',
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
                childSettings: {
                    customBackgroundImage: {
                        label: 'Background Image Configuration',
                        type: 'backgroundImage',
                        default: DEFAULT_BACKGROUND_IMAGE,
                        hidden: true,
                    },
                    openCustomThemeBackground: {
                        label: 'Customize Image Settings',
                        description:
                            "Adjust the image's opacity, blur, position, size, and more.",
                        type: 'button',
                        buttonText: 'Edit',
                        event: 'rovalra:openCustomThemeBackground',
                    },
                },
            },
            roblox2016ThemeEnabled: {
                label: '2016 Roblox Theme',
                description: [
                    'Recreates the look of the 2016 Roblox website, based on the archived 2016 Roblox stylesheets.',
                    '2016 had no dark mode, so this always uses the light look.',
                    'This is made to be very similar to the 2016 UI but not 100% 1 to 1 in all places.',
                    '**YOU MAY ENCOUNTER BUGS**',
                ],
                type: 'checkbox',
                default: false,
                experimental: 'May have bugs',
            },
            CustomThemeVariablesEnabled: {
                label: 'Custom Theme Colors',
                description: [
                    'Lets you use any Roblox theme, like Nebula Drift, and change the color variables Roblox uses for its themes.',
                    'Picking a Roblox Plus theme applies it for free without requiring Roblox Plus. Any colors you change are layered on top of it, for both dark and light mode.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    customThemeVariables: {
                        label: 'Roblox Plus Themes',
                        type: 'themeVariables',
                        default: DEFAULT_THEME_VARIABLES,
                    },
                    customThemeVariableSaved: {
                        label: 'Saved Themes',
                        type: 'savedThemeVariables',
                        default: [],
                        hidden: true,
                    },
                },
            },
            customRobloxBannerEnabled: {
                label: 'Roblox Logo Customization',
                description: [
                    'Replaces the Roblox banner in the top-left navigation bar with an image loaded from a URL you provide.',
                    'Also supports GIFs!',
                    'Recommended image: square PNG or WebP with transparency, 256x256 pixels.',
                    'You can use this link "https://www.roblox.com/images/roblox_logo.png" to get back the old Roblox Logo!',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
                storageKey: [
                    'customRobloxBannerImageUrl',
                    'customRobloxBannerImage',
                    'customRobloxBannerPositionX',
                    'customRobloxBannerPositionY',
                    'customRobloxBannerZoom',
                ],
                childSettings: {
                    customRobloxBannerImageUrl: {
                        label: 'Custom Roblox Banner URL',
                        description: [
                            'Enter a direct image URL to use as your Roblox banner.',
                        ],
                        type: 'input',
                        inputType: 'url',
                        inputWidth: '280px',
                        placeholder: 'https://example.com/banner.png',
                        trim: true,
                        validateHttpUrl: true,
                        imageUrlPreview: true,
                        default: null,
                    },
                    customRobloxBannerFitMode: {
                        label: 'Display Mode',
                        description: [
                            'Contain keeps the whole image visible.',
                            'Cover fills the banner area while preserving aspect ratio.',
                            'Stretch fills the full default Roblox banner area and may distort the image.',
                        ],
                        type: 'select',
                        options: [
                            { label: 'Contain', value: 'contain' },
                            { label: 'Cover', value: 'cover' },
                            { label: 'Stretch', value: 'stretch' },
                        ],
                        default: 'contain',
                    },
                    customRobloxBannerPositionControls: {
                        label: 'Image Position',
                        description: [
                            'Moves the image inside the banner area. This is most useful in Cover mode.',
                        ],
                        type: 'buttonGroup',
                        buttons: [
                            {
                                text: '↑',
                                event: 'rovalra:customRobloxBannerMoveUp',
                            },
                            {
                                text: '↓',
                                event: 'rovalra:customRobloxBannerMoveDown',
                            },
                            {
                                text: '←',
                                event: 'rovalra:customRobloxBannerMoveLeft',
                            },
                            {
                                text: '→',
                                event: 'rovalra:customRobloxBannerMoveRight',
                            },
                            {
                                text: 'Center',
                                event: 'rovalra:customRobloxBannerCenter',
                            },
                            {
                                text: 'Zoom In',
                                event: 'rovalra:customRobloxBannerZoomIn',
                            },
                            {
                                text: 'Zoom Out',
                                event: 'rovalra:customRobloxBannerZoomOut',
                            },
                        ],
                    },
                    customRobloxBannerPositionX: {
                        label: 'Image Position X',
                        description:
                            'Horizontal image position from left to right. 50 is centered.',
                        type: 'number',
                        min: 0,
                        max: 100,
                        step: 1,
                        default: 50,
                        hidden: true,
                    },
                    customRobloxBannerPositionY: {
                        label: 'Image Position Y',
                        description:
                            'Vertical image position from top to bottom. 50 is centered.',
                        type: 'number',
                        min: 0,
                        max: 100,
                        step: 1,
                        default: 50,
                        hidden: true,
                    },
                    customRobloxBannerZoom: {
                        label: 'Image Zoom',
                        description:
                            'Image zoom percentage. 100 is the default size.',
                        type: 'number',
                        min: 25,
                        max: 300,
                        step: 10,
                        default: 100,
                        hidden: true,
                    },
                },
            },
            cursorBuddyEnabled: {
                label: 'Cursor Buddy (oneko)',
                description: [
                    'A cute little buddy follows your cursor around Roblox. Based off of oneko - https://github.com/adryd325/oneko.js',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
                childSettings: {
                    cursorBuddySize: {
                        label: 'Size',
                        description: 'Choose how big your buddy looks.',
                        type: 'input',
                        inputType: 'number',
                        min: 24,
                        max: 128,
                        step: 1,
                        default: 32,
                    },
                    cursorBuddyFollowSpeed: {
                        label: 'Follow Speed',
                        description:
                            'Choose how quickly your buddy follows your cursor.',
                        type: 'input',
                        inputType: 'number',
                        min: 40,
                        max: 600,
                        step: 10,
                        default: 240,
                    },
                },
            },
            customScrollbarEnabled: {
                label: 'Customize Scroll Bar',
                description: ['Make Roblox scrollbars look the way you want.'],
                type: 'checkbox',
                default: false,
                contributors: ['476449201'],
                childSettings: {
                    customScrollbarHide: {
                        label: 'Hide Scroll Bar',
                        description: 'Hide the scrollbar entirely.',
                        type: 'checkbox',
                        default: false,
                    },
                    customScrollbarWidth: {
                        label: 'Width',
                        description:
                            'Set the scrollbar width in pixels (1-24).',
                        type: 'input',
                        inputType: 'number',
                        min: 1,
                        max: 24,
                        default: 8,
                    },
                    customScrollbarRadius: {
                        label: 'Border Radius',
                        description:
                            'Set the scrollbar corner radius in pixels (0-24).',
                        type: 'input',
                        inputType: 'number',
                        min: 0,
                        max: 24,
                        default: 8,
                    },
                    customScrollbarThumbColor: {
                        label: 'Thumb Color',
                        description:
                            'Set the color of the moving scrollbar thumb.',
                        type: 'color',
                        default: '#4f545c',
                    },
                    customScrollbarTrackColor: {
                        label: 'Track Color',
                        description:
                            'Set the background color of the scrollbar.',
                        type: 'color',
                        default: '#202124',
                    },
                },
            },

            customFaviconEnabled: {
                label: 'Favicon Customization',
                description: [
                    'Replaces the current favicon (the logo next to your tab) with an image loaded from a URL you provide.',
                    'Recommended image: square PNG or WebP, 256x256 pixels or SVG.',
                    'You can use this link "https://static.wikia.nocookie.net/logopedia/images/b/b7/ROBLOX_2006-2009.svg" to get back the old Roblox favicon!', // The link is a wikipedia link
                ],
                type: 'checkbox',
                default: false,
                contributors: ['3050364170'],
                childSettings: {
                    customFaviconUrl: {
                        label: 'Custom Favicon URL',
                        description: [
                            'Enter a direct image URL to use as your favicon.',
                        ],
                        type: 'input',
                        inputType: 'url',
                        inputWidth: '280px',
                        placeholder: 'https://example.com/favicon.png',
                        trim: true,
                        validateHttpUrl: true,
                        imageUrlPreview: true,
                        default: null,
                    },
                },
            },
            Customfont: {
                label: 'Custom font',
                description: [
                    'This allows you to set a custom font for the Roblox website.',
                ],
                type: 'checkbox',
                default: false,
                contributors: [48255812],
                childSettings: {
                    Customfontlink: {
                        label: 'Google Fonts link',
                        description: [
                            'You can find Fonts at https://fonts.google.com/',
                            'The link should look like "https://fonts.google.com/specimen/Comic+Neue"',
                        ],
                        type: 'input',
                        default: null,
                        placeholder: 'Enter Font Link here...',
                    },
                },
            },
        },
    },
    Play: {
        title: 'Roblox Website Client',
        settings: {
            webclientinfo: {
                label: 'Web Client Info',
                description: [
                    'The Roblox web client is a client running inside the website.',
                    'Currently this client is experimental and not fully rolled out.',
                    "It is not made to be a replacement for the normal client but instead an alternative for platforms that can't use the normal client such as chromebooks",
                ],
            },

            serverLocationOverlayEnabled: {
                usesRovalraApi: true,
                label: 'Server Location Overlay',
                description: [
                    'Shows a notification on play.roblox.com with the location, version and channel of the server you joined.',
                    'Click the notification or press F3 to open an overlay with the same info.',
                ],
                type: 'checkbox',
                default: true,
            },
            webClientSidebarLinkEnabled: {
                label: 'Web Client sidebar link',
                description:
                    'Adds a Web Client link below Communities in the Roblox sidebar that opens crossroads in the web client.',
                type: 'checkbox',
                default: false,
            },
            cloudPlayEnabled: {
                label: 'Cloud Play',
                description: [
                    "Adds a page at roblox.com/cloudplay that streams an experience from Roblox's cloud gaming servers straight into your browser, with the device type of your choice.",
                    'Roblox cloud gaming is still being worked on, so keyboard controls are limited and you may run into bugs.',
                ],
                type: 'checkbox',
                default: false,
                storageKey: 'rovalraCloudPlayDevice',
                contributors: ['477516666', '447170745'],
                experimental: 'Roblox cloud gaming is unfinished.',
                childSettings: {
                    cloudPlaySidebarLinkEnabled: {
                        label: 'Cloud Play sidebar link',
                        description: [
                            'Adds a Cloud Play link below Communities in the Roblox sidebar.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
        },
    },
    PublicDeveloper: {
        title: 'Developer',
        settings: {
            exportSettings: {
                label: 'Export Settings',
                description: [
                    'Export or import your RoValra settings as a JSON file.',
                ],
                type: 'buttonGroup',
                buttons: [
                    {
                        id: 'export-rovalra-settings',
                        text: 'Export Settings',
                    },
                    {
                        id: 'import-rovalra-settings',
                        text: 'Import Settings',
                    },
                ],
            },
            EnableRobloxApiDocsv2: {
                label: 'Roblox API docs',
                description: [
                    'Adds OpenAPI documentation for Roblox and RoValra APIs on https://www.roblox.com/docs.',
                    'This documents undocumented Roblox APIs, which can be really useful for Developers.',
                    'All Roblox APIs were documented by [Cam](https://www.roblox.com/users/4866259395/profile)',
                ],
                type: 'checkbox',
                default: true,
                locked: 'Temporarily disabled while the API Docs feature is being rebuilt.',
                isPermanent: false,
                contributors: ['4866259395', '447170745'],
                childSettings: {
                    apiDocsSidebarLinkEnabled: {
                        label: 'API Docs sidebar link',
                        description:
                            'Adds an API Docs link below Communities in the Roblox sidebar.',
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            serverControlsEnabled: {
                label: 'Server Controls',
                description: [
                    'Adds server actions to the menu on experience pages you manage.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['4975603156'],
                childSettings: {
                    serverControlsRestartEnabled: {
                        label: 'Restart servers for updates',
                        description: [
                            'Closes servers running an old version and moves players to the latest version.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                    serverControlsShutdownEnabled: {
                        label: 'Shut down all servers',
                        description: [
                            'Closes every server of the experience, including servers on the latest version.',
                        ],
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            viewIdEnabled: {
                label: 'View Bundled IDs',
                description:
                    'Allows you to view all bundles items and their IDs of any catalog item.',
                type: 'checkbox',
                default: false,
                requiredPermissions: ['contextMenus'],
                contributors: ['1564574922'],
            },
            copyIdEnabled: {
                label: "Allows you to quickly copy an ID of a thing you're right-clicking.",
                description:
                    "This adds a Copy ID button directly to the right-click context menu, so you don't have to open the link and copy the ID from it.",
                type: 'checkbox',
                default: false,
                requiredPermissions: ['contextMenus'],
                contributors: ['447170745', '1564574922'],
            },
            copyUniverseIdEnabled: {
                label: 'Allows you to quickly copy a universe id',
                description:
                    'This adds a copy universe id button directly into the right click context menu.',
                type: 'checkbox',
                default: false,
                requiredPermissions: ['contextMenus'],
            },
            DownloadCreateEnabled: {
                label: 'Adds a download button to create.roblox.com',
                description:
                    'This feature allows you to download assets like meshes, images, audios, etc from the create page.',
                type: 'checkbox',
                default: true,
                contributors: ['447170745', '126448532'],
                childSettings: {
                    downloadUseAssetNameEnabled: {
                        label: 'Use asset name',
                        description: [
                            'Use the asset name instead of asset ID for file name.',
                        ],
                        type: 'checkbox',
                        default: true,
                        contributors: ['55495469'],
                    },
                },
            },
            AnimatedImageGifPreviewEnabled: {
                label: 'Load preview for animated images',
                description: [
                    'Animated Image pages show a blank preview by default. This loads the image as a GIF so you can see it on the page.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['55495469'],
            },
            FavoriteAssetEnabled: {
                label: 'Creator Store Favourite Button',
                description: [
                    'This feature adds a favourite button to assets on the creator store page allowing you to favourite assets like decals and models.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['55495469'],
            },
            DownloadVersionHistoryEnabled: {
                label: 'Place Version History Download Button',
                description: [
                    'Adds a download button on the place version history page.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['55495469'],
            },
            offSaleCreatePageEnabled: {
                label: 'Off-sale Creator Store pages',
                description: [
                    'Lets you view Creator Store pages for assets that would normally show as not found such as off sale stuff.',
                ],
                type: 'checkbox',
                default: true,
                contributors: ['447170745'],
            },
        },
    },

    Developer: {
        title: 'RoValra Developer',
        settings: {
            info: {
                label: ['RoValra Developer Settings'],
                description: [
                    "These are features used mostly to develop RoValra. If you don't know what you're doing, don't touch them.",
                ],
                type: 'yay',
            },
            homePlaytimeEnabled: {
                usesRovalraApi: true,
                label: 'Home Playtime Section',
                description: [
                    'Adds the Playtime carousel and per-game playtime to the home page.',
                ],
                type: 'checkbox',
                default: false,
            },
            spoofAsGame: {
                label: 'LARP MODE ACTIVATED!',
                description: [
                    'Roblox has been ghosting my report on this silly for MONTHS.......',
                ],
                type: 'checkbox',
                default: false,
                allowedUserIds: ['447170745'],
                exclusiveWith: ['spoofAsOffline', 'spoofAsStudio'],
                childSettings: {
                    spoofAsGamePlaceId: {
                        label: 'Place ID',
                        description: [''],
                        type: 'input',
                        default: null,
                        placeholder: 'Enter Place ID here...',
                    },
                    spoofAsGameUniverseId: {
                        label: 'Universe ID',
                        description: [''],
                        type: 'input',
                        default: null,
                        placeholder: 'Enter Universe ID here...',
                    },
                },
            },
            alwaysShowDeveloperSettings: {
                label: ['Always show RoValra developer settings tab'],
                description: [
                    "This makes the RoValra developer settings tab always show, so you don't have to perform the Easter egg every time.",
                ],
                type: 'checkbox',
                default: false,
            },
            overwriteRemoteSettingLocks: {
                label: ['Override remotely disabled settings'],
                description: [
                    "Allows RoValra features to remain enabled even when they're disabled by the remote settings service. This is for testing and may expose unstable features.",
                ],
                type: 'checkbox',
                default: false,
            },
            channelOverlayEnabled: {
                label: 'Channel Overlay',
                description: [
                    'Shows an overlay on play.roblox.com with your channel, which you can change.',
                    'It opens automatically whenever you are on play.roblox.com. Press F2 to show or hide it.',
                    "**CHANNEL SWITCHER IS USE AT YOUR OWN RISK** as I wasn't able to get a clear answer if this was 100% allowed or not from Roblox.",
                ],
                type: 'checkbox',
                default: false,
            },
            forceGuidelinesPopup: {
                label: 'Force Guidelines Popup',
                description: [
                    'Shows the RoValra Guidelines every time you try to use a feature that requires them, even after you previously agreed.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['10646979010'],
            },
            debugOverlayEnabled: {
                label: 'Debug Overlay',
                description: [
                    'Shows a debug overlay with performance, loading and graphics information.',
                    'Press F3 to show or hide it.',
                ],
                type: 'checkbox',
                default: false,
                contributors: ['2239549101'],
            },
            alwaysShowAccountStandingTab: {
                label: ['Always show Account Standing tab'],
                description: [
                    'This will make the Account Standing tab show even when your account has no current or previous RoValra moderation action.',
                ],
                type: 'checkbox',
                default: false,
            },
            profileTestTabEnabled: {
                label: ['Profile test tab'],
                description: [
                    'Adds a test tab containing the text "test" to profiles.',
                ],
                type: 'checkbox',
                default: false,
            },
            EnablebannerTest: {
                label: ['Banner test'],
                description: ['This adds a test banner to experiences'],
                type: 'checkbox',
                default: false,
            },
            impersonateRobloxStaffSetting: {
                label: ['Impersonate User Option On Profiles'],
                description: [
                    "This enables the 'Impersonate User' option on people's profiles, used by Roblox internally.",
                    "Pressing the 'Impersonate User' option does nothing other than produce an error unless you're authorized to use it.",
                ],
                deprecated: 'Roblox removed it with the new profile overhaul',
                locked: 'This internal Roblox feature was removed during the profile page redesign.',
                isPermanent: true,
                type: 'checkbox',
                default: false,
            },
            EarlyAccessProgram: {
                label: ['Early Access Program Showcase'],
                description: [
                    "This tricks Roblox into thinking you're in an early access program, making Roblox add the early access program UI to your settings.",
                    "This setting won't allow you to join any early access programs you weren't invited to.",
                    'This will also overwrite any early access programs you might already be in.',
                ],
                type: 'checkbox',
                default: false,
            },
            fakePreviousBetaProgramEnabled: {
                label: ['Fake Previous Beta Program'],
                description: [
                    'Adds a fake previous beta program to the beta programs dropdown for testing.',
                    'Requires previous beta programs to be enabled.',
                ],
                type: 'checkbox',
                default: false,
            },
            showUserAgeEnabled: {
                label: 'Show Friend Age Range',
                description:
                    'This shows the account age range of anyone on your friends list.',
                type: 'checkbox',
                default: false,
                locked: "This was made when Roblox decided it was a good idea to leak everyone's age range. It was only made to shed light on the issue, which has now been resolved.",
                isPermanent: true,
            },
            EnableVideoTest: {
                label: ['Video test'],
                description: [
                    'This adds a video test for experience trailers not uploaded to YouTube at https://www.roblox.com/videotest.',
                    'Since this feature is only supported on the client.',
                ],
                type: 'checkbox',
                default: false,
            },
            privateApiDocsEnabled: {
                label: ['Private RoValra API docs'],
                description: [
                    'Adds RoValra API documentation at https://www.roblox.com/rovalra-api-docs.',
                    'The documentation is loaded from RoValra and is only available to accounts with access to it.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    privateApiDocsSidebarLinkEnabled: {
                        label: 'RoValra API sidebar link',
                        description:
                            'Adds a RoValra API link below Communities in the Roblox sidebar.',
                        type: 'checkbox',
                        default: true,
                    },
                },
            },
            onboardingShown: {
                label: ['Show onboarding'],
                description: [
                    "This will show RoValra's onboarding screen again when this setting is disabled.",
                ],
                type: 'checkbox',
                default: false,
            },
            simulateRoValraServerErrors: {
                label: ['Simulate RoValra Server Errors / downtime'],
                description: [
                    'This will simulate RoValra Server errors / downtime, useful when testing how the extension handles stuff like that.',
                ],
                type: 'checkbox',
                default: false,
            },
            simulateRoValraApiTimeout: {
                label: ['Simulate RoValra Region API Timeout'],
                description: [
                    'Makes the preferred region search wait the full 5 second RoValra API limit without finding a server, then fall back to scanning locally. Useful for testing the fallback user experience.',
                ],
                type: 'checkbox',
                default: false,
            },
            simulateRobloxJoinErrors: {
                label: ['Simulate Roblox Join Errors'],
                description: [
                    'Simulates network errors for the Roblox Join API to test handling of critical join failures.',
                ],
                type: 'checkbox',
                default: false,
                childSettings: {
                    simulateRobloxJoinHttpErrors: {
                        label: ['Simulate Roblox Join 500 Errors'],
                        description: [
                            'Simulates HTTP 500 errors for the Roblox Join API to test handling of internal server errors.',
                        ],
                        type: 'checkbox',
                        default: false,
                    },
                },
            },
            forceReviewPopup: {
                label: ['Force Review Popup'],
                description: [
                    "When enabled, shows the review popup every time it's triggered, ignoring all requirements. For testing purposes.",
                ],
                type: 'checkbox',
                default: false,
            },
            forceRegionDonationPopup: {
                label: ['Force Region Donation Popup'],
                description: [
                    "When enabled, shows the region selector donation popup every time it's triggered, ignoring donor and cadence requirements. For testing purposes.",
                ],
                type: 'checkbox',
                default: false,
            },
            forceFeatureStatusPrompt: {
                label: ['Force Feature Status Prompt'],
                description: [
                    'When enabled, shows the feature status acknowledgement every time an off by default experimental, beta, or deprecated feature is enabled. For testing purposes.',
                ],
                type: 'checkbox',
                default: false,
            },
            importCustomFramePreview: {
                label: 'Preview a custom frame',
                description: [
                    'Pick a frame image to preview on your own profile. Frames are ~3:1 images with a thin transparent margin.',
                    "It's only kept in memory, like previewing a frame from the store, so it goes away when you reload or leave the page. Only you can see it.",
                ],
                type: 'button',
                buttonText: 'Import Frame',
                event: 'rovalra:importCustomFramePreview',
            },
            importCustomBorderPreview: {
                label: 'Preview a custom border',
                description: [
                    'Pick a square border image to preview around your avatar on your own profile.',
                    "It's only kept in memory, like previewing a frame from the store, so it goes away when you reload or leave the page. Only you can see it.",
                ],
                type: 'button',
                buttonText: 'Import Border',
                event: 'rovalra:importCustomBorderPreview',
            },
            rendererDeveloperToggles: {
                label: '3D renderer Developer toggles',
                type: 'checkbox',
                default: false,
            },
            forceFallbackAuth: {
                label: 'Force Fallback Authentication',
                description: [
                    'Forces the use of the fallback verification system instead of OAuth.',
                    "This auth is used in cases where OAuth doesn't work.",
                ],
                type: 'checkbox',
                default: false,
            },
            profile3DRenderBypassCheck: {
                label: 'Bypass Graphics Check',
                description: [
                    'Bypasses the compatibility check for the 3D Profile Renderer.',
                    'Only enable this if the 3D renderer was disabled due to graphics issues but you want to try anyway.',
                ],
                type: 'checkbox',
                default: false,
            },
            disablePrivateGameRedirection: {
                label: 'Disable Private Game Redirection',
                description: [
                    'Disables the automatic redirection to the standard experience page when a public experience is detected in the private experience viewer.',
                ],
                type: 'checkbox',
                default: false,
            },
            localStorageUsage: {
                label: 'Show Local Storage Usage',
                description: [
                    "Displays the total storage used by RoValra in Chrome's local storage.",
                ],
                type: 'button',
                buttonText: 'Calculate Storage',
                event: 'rovalra:showLocalStorageUsage',
            },
            verboseDebug: {
                label: 'Verbose Debugging',
                description: ['Displays extended debugging information.'],
                type: 'checkbox',
                default: false,
                contributors: ['1564574922'],
                experimental:
                    "This feature isn't yet widely used within RoValra.",
            },
        },
    },
};
