const AccessoryAssetTypes = [8, 41, 42, 43, 44, 45, 46, 47];

const LayeredAssetTypes = [64, 65, 66, 67, 68, 69, 70, 71, 72, 41];

(function () {
    'use strict';

    if (window.__ROVALRA_INTERCEPTOR_SETUP__) {
        return;
    }
    window.__ROVALRA_INTERCEPTOR_SETUP__ = true;

    const CATALOG_API_URL =
        'https://catalog.roblox.com/v1/catalog/items/details';
    const CLIENT_STATUS_API_URL =
        'https://apis.roblox.com/matchmaking-api/v1/client-status';
    const GAME_LAUNCH_SUCCESS_URL =
        'https://metrics.roblox.com/v1/games/report-event';
    const GAME_SERVERS_API_URL = 'https://games.roblox.com/';
    const GAMES_ROBLOX_API = 'https://games.roblox.com/';
    const PRIVATE_SERVER_CREATE_PATH = '/v1/games/vip-servers/';
    const TRADES_API_URL = 'https://trades.roblox.com/v2/users/';
    const TRADE_DETAILS_API_URL = 'https://trades.roblox.com/v2/trades/';
    const TRADES_LIST_API_URL = 'https://trades.roblox.com/v1/trades/';
    const GROUP_ROLES_API_HOST = 'groups.roblox.com';
    const FRIEND_REQUESTS_API_URL =
        'https://friends.roblox.com/v1/my/friends/requests';
    const GROUP_ROLES_API_PATH = /^\/v1\/users\/(\d+)\/groups\/roles$/;
    const PROFILE_API_URL =
        'https://apis.roblox.com/profile-platform-api/v1/profiles/get';
    const ACCOUNT_SETTINGS_UI_API_URL =
        'https://apis.roblox.com/guac-v2/v1/bundles/account-settings-ui';
    const USER_SETTINGS_API_URL =
        'https://apis.roblox.com/user-settings-api/v1/user-settings';
    const FREE_ROBLOX_PLUS_THEMES_SETTING = 'FreeRobloxPlusThemesEnabled';
    const ROBLOX_ADMIN_GROUP_ID = 1200769;
    const OMNI_RECOMMENDATION_API_URL =
        'https://apis.roblox.com/discovery-api/omni-recommendation';
    const MARKETPLACE_WIDGETS_API_URL =
        'https://apis.roblox.com/marketplace-widgets/v1/widgets/web';
    const MARKETPLACE_RFY_WIDGET_TYPE = 'AvatarItemRfyWidget';
    const MARKETPLACE_AD_SLOT_COUNT = 14;
    const REVENUE_METRICS = ['DailyRevenue', 'PayoutRobuxV2'];
    const ANALYTICS_QUERY_API_URL =
        'https://apis.roblox.com/analytics-query-gateway/v1/metrics/resource/';
    const TOOLBOX_ASSET_API_HOST = 'apis.roblox.com';
    const TOOLBOX_ASSET_API_PATH = /^\/toolbox-service\/v2\/assets\/(\d+)\/?$/;
    const STORE_ASSET_DETAILS_TIMEOUT_MS = 3000;
    const FRIEND_CAROUSEL_TOPIC_ID = 600000000;
    const FRIEND_CAROUSEL_TREATMENT_TYPE = 'FriendCarousel';
    const THUMBNAILS_API_HOST = 'thumbnails.roblox.com';
    const THUMBNAIL_BACKGROUND_SETTING = 'disableThumbnailBackground';
    const THUMBNAIL_PROFILE_FRAME_SETTING = 'disableThumbnailProfileFrame';
    const CHANNEL_HOST = 'play.roblox.com';
    const CHANNEL_OVERRIDE_KEY = 'rovalra_channelOverride';
    const CHANNEL_CURRENT_KEY = 'rovalra_currentChannel';
    const LIVE_CHANNEL = 'LIVE';
    const CLIENT_SETTINGS_URL =
        /^https:\/\/clientsettings(?:cdn)?\.roblox\.com\/v2\/settings\/application\/WebClientApp(?:\/bucket\/([^/?#]+))?\/?([?#].*)?$/i;
    const GAME_SERVERS_REQUEST_PATH =
        /^\/v[12]\/games\/\d+\/(?:servers\/(?:Public|Friend)|private-servers)\/?$/;

    let ASSET_TYPE_ACCESSORIES = [8, 41, 42, 43, 44, 45, 46, 47, 57, 58];
    let ASSET_TYPE_LAYERED = [64, 65, 66, 67, 68, 69, 70, 71, 72];

    let streamerModeEnabled = false;
    let settingsPageInfoEnabled = true;
    let accurateContinueEnabled = true;
    let accurateContinueGames = [];
    let homeLayoutOrder = [];
    let homeLayoutHidden = [];
    let homeExtraSorts = [];
    const homeExtraSortSources = new Map();
    const homeExtraSortKeys = new Set();
    let homeKnownSorts = [];
    let homeLayoutReady = false;
    let homeLayoutReadyPromise = null;
    let resolveHomeLayoutReady = null;
    let robloxGroupFeaturesEnabled = true;
    let freeRobloxPlusThemesEnabled = false;
    let disableThumbnailBackground = false;
    let disableThumbnailProfileFrame = false;
    let marketplaceAdItems = [];
    let marketplaceAdsReady = false;
    let marketplaceAdsReadyPromise = null;
    let resolveMarketplaceAdsReady = null;

    let bodyCategoriesEnabled = false;
    let bodyCategoryLabels = {};
    let tryApplyBodyCategories = null;

    function handleTabs(tabs, selectedData, setSelectedData) {
        for (let i = 0; i < tabs.length; i++) {
            const tab = tabs[i];
            if (tab.name === 'Body' && !('categoryRows' in tab)) {
                let hairAccessory;
                let dynamicHeads;
                let leftArms;
                let rightArms;
                let leftLegs;
                let rightLegs;
                let torso;
                let skinColor;
                let scales;

                for (const row of tab.subCategoryMenu) {
                    if (row.name === 'Hair') {
                        hairAccessory = row;
                    } else if (row.name === 'DynamicHeads') {
                        row.assetType = 'Head';
                        dynamicHeads = row;
                    } else if (row.name === 'LeftArms') {
                        leftArms = row;
                    } else if (row.name === 'RightArms') {
                        rightArms = row;
                    } else if (row.name === 'LeftLegs') {
                        leftLegs = row;
                    } else if (row.name === 'RightLegs') {
                        rightLegs = row;
                    } else if (row.name === 'BodyColors') {
                        row.assetType = 'Head';
                        skinColor = row;
                    } else if (row.name === 'Scale') {
                        row.assetType = 'Head';
                        scales = row;
                    } else if (row.name === 'Torso') {
                        torso = row;
                    }
                }

                if (
                    !dynamicHeads ||
                    !hairAccessory ||
                    !leftArms ||
                    !rightArms ||
                    !leftLegs ||
                    !rightLegs ||
                    !torso ||
                    !skinColor ||
                    !scales
                )
                    return;

                delete tab.subCategoryMenu;
                tabs[i] = {
                    ...tab,
                    menuType: "Nested",
                    categoryRows: [
                        {
                            title: "RoSeal.Head",
                            name: "Head",
                            subCategoryMenu: [
                                dynamicHeads,
                                hairAccessory,
                                {
                                    name: "MoodAnimation",
                                    label: "RoSeal.MoodAnimation",
                                    avatarInventoryRequest: {
                                        sortOption: 'rosealAssetType_78',
                                    },
                                },
                                {
                                    name: "DynamicHeadsAsset",
                                    label: "RoSeal.DynamicHeads",
                                    avatarInventoryRequest: {
                                        sortOption: 'rosealAssetType_79',
                                    },
                                },
                            ],
                        },
                        {
                            title: "RoSeal.BodyParts",
                            name: "BodyParts",
                            subCategoryMenu: [
                                leftArms,
                                rightArms,
                                leftLegs,
                                rightLegs,
                                torso,
                            ],
                        },
                        {
                            title: "RoSeal.Body",
                            name: "Body",
                            label: "RoSeal.Body",
                            subCategoryMenu: [scales, skinColor],
                        },
                    ],
                };
            } else if (
                tab.name === 'Makeup' &&
                tab.subCategoryMenu &&
                !tab.subCategoryMenu.some((r) => r.name === 'EyebrowsAsset')
            ) {
                tab.subCategoryMenu.push(
                    {
                        name: 'EyelashesAsset',
                        label: 'RoSeal.Eyelashes',
                        avatarInventoryRequest: {
                            sortOption: 'rosealAssetType_77',
                        },
                    },
                    {
                        name: 'EyebrowsAsset',
                        label: 'RoSeal.Eyebrows',
                        avatarInventoryRequest: {
                            sortOption: 'rosealAssetType_76',
                        },
                    },
                );
            }
        }

        if (
            selectedData?.selectedTab &&
            !tabs.includes(selectedData.selectedTab)
        ) {
            setSelectedData?.({
                selectedTab: tabs[0],
                selectedCategoryRow: undefined,
                selectedSubcategory: undefined,
            });
        }

        return tabs;
    }

    async function fetchAvatarInventory(assetTypeId, pageToken) {
        const userId =
            document.documentElement.getAttribute('data-user') ||
            window.Roblox?.CurrentUser?.userId ||
            document
                .querySelector('meta[name="user-data"]')
                ?.getAttribute('data-userid') ||
            (await originalFetch(
                'https://users.roblox.com/v1/users/authenticated',
                { credentials: 'include' },
            )
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => d?.id));
        if (!userId) return null;

        const cursor = pageToken
            ? `&cursor=${encodeURIComponent(pageToken)}`
            : '';
        const res = await originalFetch(
            `https://inventory.roblox.com/v2/users/${userId}/inventory/${assetTypeId}?limit=50${cursor}`,
            { credentials: 'include' },
        );
        if (!res.ok) return null;

        const data = await res.json();
        const items = [];
        for (const item of data.data) {
            items.push({
                itemCategory: {
                    itemType: 1,
                    itemSubType: assetTypeId,
                },
                itemId: item.assetId,
                itemName: item.assetName,
                availabilityStatus: 'Available',
                acquisitionTime: item.created,
            });
        }

        return {
            avatarInventoryItems: items,
            nextPageToken: data.nextPageCursor,
        };
    }

    document.addEventListener('rovalra-avatar-body-categories', (e) => {
        bodyCategoriesEnabled = Boolean(e.detail?.enabled);
        bodyCategoryLabels = e.detail?.labels || {};
        tryApplyBodyCategories?.();
    });

    document.addEventListener('rovalra-marketplace-ads', (e) => {
        marketplaceAdItems =
            e.detail?.enabled && Array.isArray(e.detail.items)
                ? e.detail.items.filter((item) => item?.type && item?.id)
                : [];
        marketplaceAdsReady = true;
        if (resolveMarketplaceAdsReady) {
            resolveMarketplaceAdsReady();
            resolveMarketplaceAdsReady = null;
        }
    });

    // deleted users keep their names
    const PROFILES_API_URL =
        'https://apis.roblox.com/user-profile-api/v1/user/profiles/get-profiles';
    const USERS_API_URL = 'https://users.roblox.com/v1/users';
    let deletedUserNamesEnabled = false;
    let deletedUserNamesReady = false;
    let deletedUserNamesReadyPromise = null;
    let resolveDeletedUserNamesReady = null;
    // id -> { name, displayName } OR null
    const realUserNames = new Map();

    document.addEventListener('rovalra-deleted-user-names', (e) => {
        deletedUserNamesEnabled = Boolean(e.detail?.enabled);
        deletedUserNamesReady = true;
        if (resolveDeletedUserNamesReady) {
            resolveDeletedUserNamesReady();
            resolveDeletedUserNamesReady = null;
        }
    });

    function waitForDeletedUserNamesState() {
        if (deletedUserNamesReady) return Promise.resolve();

        if (!deletedUserNamesReadyPromise) {
            deletedUserNamesReadyPromise = new Promise((resolve) => {
                const timeout = setTimeout(resolve, 700);
                resolveDeletedUserNamesReady = () => {
                    clearTimeout(timeout);
                    resolve();
                };
            });
        }

        return deletedUserNamesReadyPromise;
    }

    function isProfilesRequest(url) {
        try {
            const parsed = new URL(url, window.location.origin);
            return `${parsed.origin}${parsed.pathname}` === PROFILES_API_URL;
        } catch {
            return false;
        }
    }

    // ask roblox for isDeleted
    function addDeletedUserFields(body) {
        if (typeof body !== 'string') return null;
        try {
            const data = JSON.parse(body);
            if (!Array.isArray(data?.fields)) return null;
            if (!data.fields.includes('isDeleted'))
                data.fields.push('isDeleted');
            if (
                data.fields.some((field) =>
                    String(field).startsWith('names.'),
                ) &&
                !data.fields.includes('names.displayName')
            ) {
                data.fields.push('names.displayName');
            }
            return {
                body: JSON.stringify(data),
                userIds: Array.isArray(data.userIds) ? data.userIds : [],
            };
        } catch {
            return null;
        }
    }

    async function lookupRealUserNames(userIds) {
        const missing = [...new Set(userIds.map(Number))].filter(
            (id) => id > 0 && !realUserNames.has(id),
        );

        for (let i = 0; i < missing.length; i += 100) {
            const chunk = missing.slice(i, i + 100);
            try {
                const response = await originalFetch(USERS_API_URL, {
                    method: 'POST',
                    credentials: 'omit',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userIds: chunk,
                        excludeBannedUsers: false,
                    }),
                });
                if (!response.ok) continue;
                const data = await response.json();
                for (const user of data?.data || []) {
                    realUserNames.set(Number(user.id), {
                        name: user.name,
                        displayName: user.displayName,
                    });
                }
                for (const id of chunk) {
                    if (!realUserNames.has(id)) realUserNames.set(id, null);
                }
            } catch {}
        }
    }

    function getDeletedProfileIds(data) {
        return (data?.profileDetails || [])
            .filter((item) => item?.isDeleted)
            .map((item) => item.userId);
    }

    function applyDeletedUserNames(data) {
        const revealed = [];

        for (const item of data?.profileDetails || []) {
            if (!item?.isDeleted || !item.names) continue;
            const real = realUserNames.get(Number(item.userId));
            if (!real?.name) continue;

            const names = item.names;
            const deletedLabel = names.displayName ?? names.username;
            if (
                names.combinedName !== undefined &&
                (deletedLabel === undefined ||
                    names.combinedName === deletedLabel)
            ) {
                names.combinedName = real.displayName;
            }
            if (names.displayName !== undefined) {
                names.displayName = real.displayName;
            }
            if (names.username !== undefined) names.username = real.name;

            revealed.push({
                userId: Number(item.userId),
                name: real.name,
                displayName: real.displayName,
            });
        }

        if (revealed.length) {
            document.dispatchEvent(
                new CustomEvent('rovalra-deleted-users-revealed', {
                    detail: revealed,
                }),
            );
        }
        return revealed.length > 0;
    }

    async function rewriteProfilesFetchArgs(args) {
        const [input, init] = args;
        try {
            if (input instanceof Request) {
                const rewritten = addDeletedUserFields(
                    await input.clone().text(),
                );
                if (!rewritten) return args;
                return [new Request(input, { body: rewritten.body }), init];
            }
            const rewritten = addDeletedUserFields(init?.body);
            if (!rewritten) return args;
            return [input, { ...init, body: rewritten.body }];
        } catch {
            return args;
        }
    }

    function updateThumbnailBackgroundSetting(value) {
        disableThumbnailBackground = value === true;
    }

    function updateThumbnailProfileFrameSetting(value) {
        disableThumbnailProfileFrame = value === true;
    }

    function isThumbnailsApiRequest(url) {
        try {
            return (
                new URL(url, window.location.origin).hostname ===
                THUMBNAILS_API_HOST
            );
        } catch {
            return false;
        }
    }

    function rewriteThumbnailRequestBody(body) {
        if (typeof body !== 'string' || !body) return body;

        try {
            const data = JSON.parse(body);
            if (!data || typeof data !== 'object') {
                return body;
            }

            if (Array.isArray(data)) {
                data.forEach((request) => {
                    if (request && typeof request === 'object') {
                        if (disableThumbnailBackground) {
                            request.includeBackground = false;
                        }
                        if (disableThumbnailProfileFrame) {
                            request.includeProfileFrame = false;
                        }
                    }
                });
            } else {
                if (disableThumbnailBackground) data.includeBackground = false;
                if (disableThumbnailProfileFrame) {
                    data.includeProfileFrame = false;
                }
            }

            return JSON.stringify(data);
        } catch {
            return body;
        }
    }

    function rewriteThumbnailRequestUrl(url) {
        if (
            (!disableThumbnailBackground && !disableThumbnailProfileFrame) ||
            !isThumbnailsApiRequest(url)
        ) {
            return url;
        }

        try {
            const rewrittenUrl = new URL(url, window.location.origin);
            if (disableThumbnailBackground) {
                rewrittenUrl.searchParams.set('includeBackground', 'false');
            }
            if (disableThumbnailProfileFrame) {
                rewrittenUrl.searchParams.set('includeProfileFrame', 'false');
            }
            return rewrittenUrl.toString();
        } catch {
            return url;
        }
    }

    async function rewriteThumbnailFetchArgs(args, requestUrl) {
        if (
            (!disableThumbnailBackground && !disableThumbnailProfileFrame) ||
            !isThumbnailsApiRequest(requestUrl)
        ) {
            return args;
        }

        const [input, init] = args;
        const rewrittenUrl = rewriteThumbnailRequestUrl(requestUrl);
        if (init?.body !== undefined) {
            return [
                rewrittenUrl,
                { ...init, body: rewriteThumbnailRequestBody(init.body) },
            ];
        }

        if (!(input instanceof Request)) return args;

        try {
            const body = await input.clone().text();
            const rewrittenBody = rewriteThumbnailRequestBody(body);
            if (rewrittenUrl === requestUrl && rewrittenBody === body) {
                return args;
            }

            return [
                new Request(rewrittenUrl, {
                    method: input.method,
                    headers: input.headers,
                    body: rewrittenBody || undefined,
                    credentials: input.credentials,
                    mode: input.mode,
                    cache: input.cache,
                    redirect: input.redirect,
                    referrer: input.referrer,
                    referrerPolicy: input.referrerPolicy,
                    integrity: input.integrity,
                    keepalive: input.keepalive,
                }),
                init,
            ];
        } catch {
            return args;
        }
    }

    try {
        freeRobloxPlusThemesEnabled =
            sessionStorage.getItem('rovalra_freeRobloxPlusThemes') === 'true';
    } catch {}

    document.addEventListener('rovalra:settingSaved', (event) => {
        if (event.detail?.name === 'robloxGroupFeaturesEnabled') {
            robloxGroupFeaturesEnabled = event.detail.value !== false;
        }
    });
    document.addEventListener('rovalra:settingSaved', (event) => {
        if (event.detail?.name === THUMBNAIL_BACKGROUND_SETTING) {
            updateThumbnailBackgroundSetting(event.detail.value);
        }
        if (event.detail?.name === THUMBNAIL_PROFILE_FRAME_SETTING) {
            updateThumbnailProfileFrameSetting(event.detail.value);
        }
    });
    document.addEventListener('rovalra:settingsState', (event) => {
        if (typeof event.detail?.robloxGroupFeaturesEnabled === 'boolean') {
            robloxGroupFeaturesEnabled =
                event.detail.robloxGroupFeaturesEnabled;
        }
        if (typeof event.detail?.[THUMBNAIL_BACKGROUND_SETTING] === 'boolean') {
            updateThumbnailBackgroundSetting(
                event.detail[THUMBNAIL_BACKGROUND_SETTING],
            );
        }
        if (
            typeof event.detail?.[THUMBNAIL_PROFILE_FRAME_SETTING] === 'boolean'
        ) {
            updateThumbnailProfileFrameSetting(
                event.detail[THUMBNAIL_PROFILE_FRAME_SETTING],
            );
        }
    });
    document.addEventListener('rovalra:settingSaved', (event) => {
        if (event.detail?.name !== FREE_ROBLOX_PLUS_THEMES_SETTING) return;

        freeRobloxPlusThemesEnabled = event.detail.value === true;
        try {
            sessionStorage.setItem(
                'rovalra_freeRobloxPlusThemes',
                String(freeRobloxPlusThemesEnabled),
            );
        } catch {}
    });

    try {
        streamerModeEnabled =
            sessionStorage.getItem('rovalra_streamermode') === 'true';
        settingsPageInfoEnabled =
            sessionStorage.getItem('rovalra_settingsPageInfo') !== 'false';
        accurateContinueEnabled =
            sessionStorage.getItem('rovalra_accurateContinue') !== 'false';
        homeLayoutOrder = JSON.parse(
            sessionStorage.getItem('rovalra_homeLayoutOrder') || '[]',
        );
        homeLayoutHidden = JSON.parse(
            sessionStorage.getItem('rovalra_homeLayoutHidden') || '[]',
        );
    } catch {}

    document.addEventListener('rovalra-streamer-mode', (e) => {
        if (typeof e.detail === 'object') {
            streamerModeEnabled = e.detail.enabled === true;
            settingsPageInfoEnabled = e.detail.settingsPageInfo !== false;
        } else {
            streamerModeEnabled = e.detail === true;
        }
    });

    document.addEventListener('rovalra-accurate-continue', (e) => {
        if (e.detail) {
            accurateContinueEnabled = e.detail.enabled !== false;
            accurateContinueGames = Array.isArray(e.detail.games)
                ? e.detail.games
                : [];
        }
    });

    document.addEventListener('rovalra-home-layout', (e) => {
        homeLayoutOrder = Array.isArray(e.detail?.order) ? e.detail.order : [];
        homeLayoutHidden = Array.isArray(e.detail?.hidden)
            ? e.detail.hidden
            : [];
        homeLayoutReady = true;
        if (resolveHomeLayoutReady) {
            resolveHomeLayoutReady();
            resolveHomeLayoutReady = null;
        }
        try {
            sessionStorage.setItem(
                'rovalra_homeLayoutOrder',
                JSON.stringify(homeLayoutOrder),
            );
            sessionStorage.setItem(
                'rovalra_homeLayoutHidden',
                JSON.stringify(homeLayoutHidden),
            );
        } catch {}
    });

    document.addEventListener('rovalra-home-extra-sorts', (e) => {
        homeExtraSortSources.set(
            e.detail?.source || 'legacy',
            Array.isArray(e.detail?.sorts) ? e.detail.sorts : [],
        );
        homeExtraSorts = [...homeExtraSortSources.values()].flat();
        homeExtraSortKeys.clear();
        homeExtraSorts.forEach((sort) =>
            homeExtraSortKeys.add(getHomeSortKey(sort)),
        );
        refreshHomeExtraSorts();
        scheduleSduiHomeLayout();
    });

    document.addEventListener('rovalra-home-rendered', refreshHomeExtraSorts);

    function getHomeSortDispatch() {
        const visited = new Set();
        for (const card of document.querySelectorAll(
            '#HomeContainer a.game-card-link',
        )) {
            const fiberKey = Object.keys(card).find((key) =>
                key.startsWith('__reactFiber$'),
            );
            for (
                let fiber = card[fiberKey];
                fiber && !visited.has(fiber);
                fiber = fiber.return
            ) {
                visited.add(fiber);
                for (let hook = fiber.memoizedState; hook; hook = hook.next) {
                    if (
                        hook.memoizedState?.pageType === 'Home' &&
                        Array.isArray(hook.memoizedState.sorts) &&
                        typeof hook.queue?.dispatch === 'function'
                    )
                        return hook.queue.dispatch;
                }
            }
        }
    }

    function refreshHomeExtraSorts() {
        const dispatch = getHomeSortDispatch();
        if (!dispatch) return;
        dispatch((current) => {
            if (current?.pageType !== 'Home' || !Array.isArray(current.sorts))
                return current;
            const data = {
                ...current,
                sorts: current.sorts.filter(
                    (sort) => !homeExtraSortKeys.has(getHomeSortKey(sort)),
                ),
                games: [...(current.games || [])],
                contentMetadata: {
                    ...current.contentMetadata,
                    Game: { ...current.contentMetadata?.Game },
                },
            };
            const currentKeys = new Set(data.sorts.map(getHomeSortKey));
            for (const sort of homeKnownSorts) {
                const key = getHomeSortKey(sort);
                if (
                    homeLayoutHidden.includes(key) &&
                    !currentKeys.has(key) &&
                    !homeExtraSortKeys.has(key)
                )
                    data.sorts.push(sort);
            }
            addHomeExtraSorts(data);
            reorderHomeSorts(data);
            dispatchHomeLayoutCategories(data);
            hideHomeSorts(data);
            return data;
        });
    }

    function waitForHomeLayoutState() {
        if (homeLayoutReady) return Promise.resolve();

        if (!homeLayoutReadyPromise) {
            homeLayoutReadyPromise = new Promise((resolve) => {
                const timeout = setTimeout(resolve, 700);
                resolveHomeLayoutReady = () => {
                    clearTimeout(timeout);
                    resolve();
                };
            });
        }

        return homeLayoutReadyPromise;
    }

    function dispatchRevenueQuery(requestBody, response) {
        let request;
        try {
            request = JSON.parse(requestBody);
        } catch {
            return;
        }
        const query = request?.query;
        if (
            !REVENUE_METRICS.includes(query?.metric) ||
            query.breakdown?.length
        ) {
            return;
        }

        response
            .clone()
            .json()
            .then((data) => {
                if (!data?.operation?.done) return;
                document.dispatchEvent(
                    new CustomEvent('rovalra-revenue-query', {
                        detail: {
                            universeId: request.resourceId,
                            query,
                            values: data.operation.queryResult?.values || [],
                        },
                    }),
                );
            })
            .catch(() => {});
    }

    function getRequestUrl(url) {
        if (typeof url === 'string') return url;
        if (url instanceof Request) return url.url;
        return '';
    }

    function getGameIdFromPageUrl() {
        try {
            const pageUrl = new URL(window.location.href);
            const match = pageUrl.pathname.match(
                /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/(?:games|catalog|bundles|hidden-catalog|looks|library|game-pass|private-games)\/(\d+)/i,
            );
            if (match && match[1]) return match[1];

            const queryPlaceId = pageUrl.searchParams.get('PlaceId');
            if (queryPlaceId && /^\d+$/.test(queryPlaceId)) return queryPlaceId;
        } catch {}

        const match = window.location.href.match(
            /\/(?:games|catalog|bundles|hidden-catalog|looks|library|game-pass|private-games)\/(\d+)/,
        );
        return match ? match[1] : null;
    }
    function rewriteGameServersRequestUrl(url) {
        if (typeof url !== 'string') return url;

        try {
            const requestUrl = new URL(url, window.location.origin);
            if (
                requestUrl.hostname !== 'games.roblox.com' ||
                !GAME_SERVERS_REQUEST_PATH.test(requestUrl.pathname)
            ) {
                return url;
            }

            const gameId = getGameIdFromPageUrl();
            if (!gameId) return url;

            const pathParts = requestUrl.pathname.split('/');
            pathParts[3] = gameId;
            requestUrl.pathname = pathParts.join('/');
            return requestUrl.toString();
        } catch {
            return url;
        }
    }

    function getChannelOverride() {
        try {
            return localStorage.getItem(CHANNEL_OVERRIDE_KEY)?.trim() || null;
        } catch {
            return null;
        }
    }

    function reportChannel(channel) {
        try {
            sessionStorage.setItem(CHANNEL_CURRENT_KEY, channel);
        } catch {}
        document.dispatchEvent(
            new CustomEvent('rovalra-channel-detected', {
                detail: { channel },
            }),
        );
    }

    // No bucket means LIVE, otherwise the bucket is the channel
    function rewriteClientSettingsRequestUrl(url) {
        if (typeof url !== 'string' || location.hostname !== CHANNEL_HOST) {
            return url;
        }

        const match = url.match(CLIENT_SETTINGS_URL);
        if (!match) return url;

        const requested = match[1]
            ? decodeURIComponent(match[1])
            : LIVE_CHANNEL;
        const override = getChannelOverride();
        const channel = override ?? requested;
        reportChannel(
            channel.toUpperCase() === LIVE_CHANNEL ? LIVE_CHANNEL : channel,
        );

        if (!override || override === requested) return url;

        const rest = match[2] ?? '';
        if (override.toUpperCase() === LIVE_CHANNEL) {
            return `https://clientsettingscdn.roblox.com/v2/settings/application/WebClientApp${rest}`;
        }
        return `https://clientsettings.roblox.com/v2/settings/application/WebClientApp/bucket/${encodeURIComponent(override)}${rest}`;
    }

    function rewriteRequestUrl(url) {
        return rewriteClientSettingsRequestUrl(
            rewriteGameServersRequestUrl(url),
        );
    }

    async function rewriteRequestFetchArgs(args, requestUrl) {
        const rewrittenUrl = rewriteRequestUrl(requestUrl);
        if (rewrittenUrl === requestUrl) return args;

        const [input, init] = args;
        if (!(input instanceof Request)) {
            return [rewrittenUrl, init];
        }

        try {
            return [
                new Request(rewrittenUrl, {
                    method: input.method,
                    headers: input.headers,
                    body:
                        input.method === 'GET' || input.method === 'HEAD'
                            ? undefined
                            : await input.clone().arrayBuffer(),
                    credentials: input.credentials,
                    mode: input.mode,
                    cache: input.cache,
                    redirect: input.redirect,
                    referrer: input.referrer,
                    referrerPolicy: input.referrerPolicy,
                    integrity: input.integrity,
                    keepalive: input.keepalive,
                }),
                init,
            ];
        } catch {
            return args;
        }
    }

    function isRobloxAdminGroupMember(data) {
        return data?.components?.Communities?.communityIds?.some(
            (groupId) => Number(groupId) === ROBLOX_ADMIN_GROUP_ID,
        );
    }

    function applyRobloxAdminProfileResponse(data) {
        if (
            robloxGroupFeaturesEnabled &&
            isRobloxAdminGroupMember(data) &&
            data?.components?.UserProfileHeader
        ) {
            data.components.UserProfileHeader.isRobloxAdmin = true;
            return true;
        }

        return false;
    }

    function responseWithJson(response, data) {
        const newHeaders = new Headers(response.headers);
        newHeaders.delete('content-length');
        newHeaders.delete('content-encoding');

        return new Response(JSON.stringify(data), {
            status: response.status,
            statusText: response.statusText,
            headers: newHeaders,
        });
    }

    function isAccountSettingsUiRequest(url) {
        try {
            const parsedUrl = new URL(url, window.location.origin);
            const endpointUrl = new URL(ACCOUNT_SETTINGS_UI_API_URL);
            return (
                parsedUrl.origin === endpointUrl.origin &&
                parsedUrl.pathname === endpointUrl.pathname
            );
        } catch {
            return false;
        }
    }

    function isUserSettingsRequest(url) {
        try {
            const parsedUrl = new URL(url, window.location.origin);
            const endpointUrl = new URL(USER_SETTINGS_API_URL);
            return (
                parsedUrl.origin === endpointUrl.origin &&
                parsedUrl.pathname === endpointUrl.pathname
            );
        } catch {
            return false;
        }
    }

    function dispatchUserSettingsResponse(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) return;

        document.dispatchEvent(
            new CustomEvent('rovalra:user-settings-response', {
                detail: data,
            }),
        );
    }

    function applyAccountSettingsUiOverrides(data) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            return false;
        }

        if (data.appThemesAccess === 'Enabled') return false;

        data.appThemesAccess = 'Enabled';
        return true;
    }

    function dispatchProfilePlatformResponse(data) {
        if (!data?.components) return;
        window.dispatchEvent(
            new CustomEvent('rovalra-profile-platform-response', {
                detail: data,
            }),
        );
    }

    function getGroupRolesRequestUserId(url) {
        if (typeof url !== 'string' || !url) return null;

        try {
            const parsedUrl = new URL(url, window.location.origin);
            const pathMatch = parsedUrl.pathname.match(GROUP_ROLES_API_PATH);
            if (
                parsedUrl.hostname !== GROUP_ROLES_API_HOST ||
                !pathMatch ||
                parsedUrl.searchParams.get('includeLocked') !== 'true'
            ) {
                return null;
            }

            return pathMatch[1];
        } catch {
            return null;
        }
    }

    function dispatchGroupRolesResponse(url, data) {
        const userId = getGroupRolesRequestUserId(url);
        if (!userId) return;

        document.dispatchEvent(
            new CustomEvent('rovalra-group-roles-response', {
                detail: { userId, data },
            }),
        );
    }

    function dispatchFriendRequestsResponse(url, data) {
        if (!Array.isArray(data?.data)) return;
        let cursor = null;
        try {
            cursor = new URL(url).searchParams.get('cursor') || null;
        } catch (e) {}

        document.dispatchEvent(
            new CustomEvent('rovalra-friend-requests-response', {
                detail: { cursor, data },
            }),
        );
    }

    function getHomeSortKey(sort) {
        if (!sort || typeof sort !== 'object') return '';
        if (sort.topicId !== undefined && sort.topicId !== null) {
            return `topicId:${sort.topicId}`;
        }
        if (sort.topic) return `topic:${sort.topic}`;
        return '';
    }

    function isFriendCarouselSort(sort) {
        return (
            sort?.topicId === FRIEND_CAROUSEL_TOPIC_ID &&
            sort?.treatmentType === FRIEND_CAROUSEL_TREATMENT_TYPE
        );
    }

    function isLikelyGameHomeSort(sort) {
        if (!sort || typeof sort !== 'object' || isFriendCarouselSort(sort)) {
            return false;
        }

        if (sort.treatmentType === 'Carousel') return true;
        if (sort.topicId === 100000003) return true;
        if (sort.numberOfRows !== undefined && sort.numberOfRows !== null) {
            return true;
        }

        return ['Carousel', 'GameCarousel', 'EventTile'].includes(
            sort.topicLayoutData?.componentType,
        );
    }

    function getHomeSortGameCount(sort) {
        if (!sort || typeof sort !== 'object' || isFriendCarouselSort(sort)) {
            return null;
        }

        if (Array.isArray(sort.games)) return sort.games.length;

        if (!Array.isArray(sort.recommendationList)) return null;

        if (!sort.recommendationList.length) {
            return isLikelyGameHomeSort(sort) ? 0 : null;
        }

        const gameRecommendations = sort.recommendationList.filter(
            (item) => item?.contentType === 'Game',
        );

        return gameRecommendations.length ? gameRecommendations.length : null;
    }

    function canAdjustHomeSort(sort) {
        if (sort?.rovalraKeepEmpty) return true;
        const gameCount = getHomeSortGameCount(sort);
        return gameCount === null || gameCount > 0;
    }

    function dispatchHomeLayoutCategories(data) {
        if (data?.pageType !== 'Home' || !Array.isArray(data.sorts)) return;
        homeKnownSorts = data.sorts;

        const seenKeys = new Set();
        const categories = data.sorts
            .filter(canAdjustHomeSort)
            .map((sort) => ({
                key: getHomeSortKey(sort),
                topic: sort?.topic || 'Untitled',
                topicId: sort?.topicId ?? null,
                treatmentType: sort?.treatmentType || '',
            }))
            .filter((category) => {
                if (!category.key || seenKeys.has(category.key)) return false;

                seenKeys.add(category.key);
                return true;
            });

        if (!categories.length) return;

        document.dispatchEvent(
            new CustomEvent('rovalra-home-layout-categories', {
                detail: { categories },
            }),
        );
    }

    function findHomeEventTileIndex(sorts) {
        return sorts.findIndex(
            (sort) => sort?.topicLayoutData?.componentType === 'EventTile',
        );
    }

    function addHomeExtraSorts(data) {
        if (
            data?.pageType !== 'Home' ||
            !Array.isArray(data.sorts) ||
            !Array.isArray(homeExtraSorts) ||
            !homeExtraSorts.length
        ) {
            return false;
        }

        const existingKeys = new Set(data.sorts.map(getHomeSortKey));
        let insertionIndex = findHomeEventTileIndex(data.sorts);
        let changed = false;

        homeExtraSorts.forEach((sort) => {
            const sortCopy = { ...sort };
            const key = getHomeSortKey(sortCopy);

            if (!key || existingKeys.has(key)) {
                return;
            }

            if (Array.isArray(sortCopy.games)) {
                if (!data.contentMetadata) {
                    data.contentMetadata = {};
                }
                if (!data.contentMetadata.Game) {
                    data.contentMetadata.Game = {};
                }

                if (!Array.isArray(data.games)) data.games = [];
                const existingGameIds = new Set(
                    data.games.map((g) => g.universeId),
                );

                sortCopy.games.forEach((game) => {
                    const uId = game.universeId;
                    if (!uId) return;
                    const uIdStr = String(uId);

                    data.contentMetadata.Game[uIdStr] = {
                        ...(data.contentMetadata.Game[uIdStr] || {}),
                        ...game,
                    };

                    if (!existingGameIds.has(uId)) {
                        data.games.push(game);
                        existingGameIds.add(uId);
                    }
                });

                delete sortCopy.games;
            }

            if (insertionIndex === -1) {
                data.sorts.push(sortCopy);
            } else {
                data.sorts.splice(insertionIndex, 0, sortCopy);
                insertionIndex += 1;
            }
            existingKeys.add(key);
            changed = true;
        });

        return changed;
    }

    function getEffectiveHomeLayoutOrder(sorts) {
        const order = homeLayoutOrder.map(String);
        const orderedKeys = new Set(order);
        const sortKeys = new Set(sorts.map(getHomeSortKey));
        const missingExtraKeys = homeExtraSorts
            .map(getHomeSortKey)
            .filter((key) => key && sortKeys.has(key) && !orderedKeys.has(key));

        if (!missingExtraKeys.length) return order;

        const eventTileIndex = findHomeEventTileIndex(sorts);
        const eventTileKey =
            eventTileIndex === -1 ? '' : getHomeSortKey(sorts[eventTileIndex]);
        const insertionIndex = eventTileKey ? order.indexOf(eventTileKey) : -1;

        if (insertionIndex === -1) return [...order, ...missingExtraKeys];

        return [
            ...order.slice(0, insertionIndex),
            ...missingExtraKeys,
            ...order.slice(insertionIndex),
        ];
    }

    function reorderHomeSorts(data) {
        if (
            !Array.isArray(homeLayoutOrder) ||
            !homeLayoutOrder.length ||
            data?.pageType !== 'Home' ||
            !Array.isArray(data.sorts)
        ) {
            return false;
        }

        const effectiveOrder = getEffectiveHomeLayoutOrder(data.sorts);
        const orderMap = new Map(
            effectiveOrder.map((key, index) => [String(key), index]),
        );
        const originalIndexMap = new Map(
            data.sorts.map((sort, index) => [sort, index]),
        );

        data.sorts.sort((a, b) => {
            const aIndex = orderMap.get(getHomeSortKey(a));
            const bIndex = orderMap.get(getHomeSortKey(b));
            const aHasOrder = aIndex !== undefined;
            const bHasOrder = bIndex !== undefined;

            if (aHasOrder && bHasOrder) return aIndex - bIndex;
            if (aHasOrder) return -1;
            if (bHasOrder) return 1;

            return originalIndexMap.get(a) - originalIndexMap.get(b);
        });

        return true;
    }

    function applyAccurateContinue(data) {
        if (
            !accurateContinueEnabled ||
            !accurateContinueGames.length ||
            data?.pageType !== 'Home' ||
            !Array.isArray(data.sorts)
        ) {
            return false;
        }

        const continueSort = data.sorts.find((s) => s.topicId === 100000003);
        if (!continueSort) return false;

        continueSort.recommendationList = accurateContinueGames.map((game) => ({
            contentType: 'Game',
            contentId: game.universeId,
            contentStringId: '',
            contentMetadata: {},
            analyticsData: {},
        }));

        if (!data.contentMetadata) data.contentMetadata = {};
        if (!data.contentMetadata.Game) data.contentMetadata.Game = {};
        if (!Array.isArray(data.games)) data.games = [];

        const existingGameIds = new Set(data.games.map((g) => g.universeId));

        accurateContinueGames.forEach((game) => {
            const uId = game.universeId;
            if (!uId) return;
            const uIdStr = String(uId);

            data.contentMetadata.Game[uIdStr] = {
                ...(data.contentMetadata.Game[uIdStr] || {}),
                ...game,
                universeId: uId,
            };

            if (!existingGameIds.has(uId)) {
                data.games.push(game);
                existingGameIds.add(uId);
            }
        });

        if (!continueSort.treatmentType) {
            continueSort.treatmentType = 'Carousel';
        }

        continueSort.numberOfRows = 1;

        return true;
    }

    function hideHomeSorts(data) {
        if (
            !Array.isArray(homeLayoutHidden) ||
            !homeLayoutHidden.length ||
            data?.pageType !== 'Home' ||
            !Array.isArray(data.sorts)
        ) {
            return false;
        }

        const hiddenKeys = new Set(homeLayoutHidden.map(String));
        const previousLength = data.sorts.length;
        data.sorts = data.sorts.filter(
            (sort) =>
                isFriendCarouselSort(sort) ||
                !hiddenKeys.has(getHomeSortKey(sort)),
        );

        return data.sorts.length !== previousLength;
    }

    const SDUI_HOME_PAGE_SELECTOR = '[data-testid="home-sdui-page"]';
    const SDUI_HIDDEN_ATTR = 'data-rovalra-sdui-hidden';
    const SDUI_ORDER_ATTR = 'data-rovalra-sdui-order';
    const SDUI_FEED_LIST_ATTR = 'data-rovalra-sdui-feed-list';
    const SDUI_EXTRA_KEY_ATTR = 'data-rovalra-sdui-key';
    const SDUI_FEED_KEY_ATTR = 'data-rovalra-sdui-feed-key';
    const ROQOL_HOME_SLOT_ATTR = 'data-roqol-home-slot';
    const CONTINUE_SORT_TOPIC_ID = 100000003;
    const SDUI_FIBER_SEARCH_LIMIT = 20000;
    const SDUI_APPLY_INTERVAL_MS = 150;
    let sduiLastCategoriesSignature = '';
    let sduiApplyTimer = null;
    let sduiLastApplyAt = 0;

    function getReactFiber(element) {
        if (!element) return null;
        const fiberKey = Object.keys(element).find((key) =>
            key.startsWith('__reactFiber$'),
        );
        return fiberKey ? element[fiberKey] : null;
    }

    function findFiberInSubtree(rootFiber, predicate) {
        const stack = rootFiber ? [rootFiber] : [];
        let visited = 0;
        while (stack.length && visited < SDUI_FIBER_SEARCH_LIMIT) {
            const fiber = stack.pop();
            visited += 1;
            if (predicate(fiber)) return fiber;
            if (fiber.sibling && fiber !== rootFiber) stack.push(fiber.sibling);
            if (fiber.child) stack.push(fiber.child);
        }
        return null;
    }

    function isSduiFeedFiber(fiber) {
        return Array.isArray(fiber?.memoizedProps?.config?.props?.feedItems);
    }

    function getFirstHostElement(fiber) {
        const host = findFiberInSubtree(
            fiber,
            (node) => node.stateNode instanceof Element,
        );
        return host?.stateNode || null;
    }

    function getSduiFeedItemKey(item) {
        const analyticsData = item?.analyticsContext?.analyticsData || {};
        const id = analyticsData.collectionId ?? item?.props?.sortId;
        if (id !== undefined && id !== null && id !== '') {
            return `topicId:${id}`;
        }
        if (!item?.identifier) return '';
        return `sdui:${String(item.identifier).replace(/-\d+$/, '')}`;
    }

    function getSduiFeedItemTitle(item) {
        const candidates = [
            item?.props?.headerComponent?.props?.titleText,
            item?.props?.title,
            item?.props?.titleText,
        ];
        const title = candidates.find(
            (value) => typeof value === 'string' && value.trim(),
        );
        return title ? title.trim() : '';
    }

    function isSduiFriendsEntry(entry) {
        return (
            entry.key === `topicId:${FRIEND_CAROUSEL_TOPIC_ID}` ||
            entry.identifier === 'friends_carousel'
        );
    }

    function getSduiHomeEntries(feedItems) {
        const entries = feedItems.map((item) => ({
            key: getSduiFeedItemKey(item),
            topic: getSduiFeedItemTitle(item),
            identifier: item.identifier,
            extra: false,
        }));
        const feedKeys = new Set(entries.map((entry) => entry.key));
        const extraEntries = homeExtraSorts
            .filter(canAdjustHomeSort)
            .map((sort) => ({
                key: getHomeSortKey(sort),
                topic: sort.topic || '',
                identifier: null,
                extra: true,
            }))
            .filter((entry) => entry.key && !feedKeys.has(entry.key));

        const continueIndex = entries.findLastIndex(
            (entry) => entry.key === `topicId:${CONTINUE_SORT_TOPIC_ID}`,
        );
        const insertionIndex =
            continueIndex === -1
                ? Math.min(1, entries.length)
                : continueIndex + 1;
        entries.splice(insertionIndex, 0, ...extraEntries);
        return entries;
    }

    function dispatchSduiHomeLayoutCategories(entries) {
        const seenKeys = new Set();
        const categories = [];
        for (const entry of entries) {
            if (!entry.key || seenKeys.has(entry.key)) continue;
            seenKeys.add(entry.key);

            const topicId = Number(entry.key.split(':')[1]);
            categories.push({
                key: entry.key,
                topic: entry.topic,
                topicId: Number.isFinite(topicId) ? topicId : null,
                treatmentType: isSduiFriendsEntry(entry)
                    ? FRIEND_CAROUSEL_TREATMENT_TYPE
                    : 'Sdui',
            });
        }

        const signature = JSON.stringify(categories);
        if (!categories.length || signature === sduiLastCategoriesSignature) {
            return;
        }
        sduiLastCategoriesSignature = signature;

        document.dispatchEvent(
            new CustomEvent('rovalra-home-layout-categories', {
                detail: { categories },
            }),
        );
    }

    function getSduiFeedItemElements(feedFiber, feedItems) {
        const identifiers = new Set(feedItems.map((item) => item.identifier));
        const hostByIdentifier = new Map();

        findFiberInSubtree(feedFiber, (fiber) => {
            const identifier = fiber.memoizedProps?.config?.identifier;
            if (
                identifiers.has(identifier) &&
                !hostByIdentifier.has(identifier)
            ) {
                const host = getFirstHostElement(fiber);
                if (host) hostByIdentifier.set(identifier, host);
            }
            return hostByIdentifier.size === identifiers.size;
        });

        const hosts = [...hostByIdentifier.values()];
        if (hosts.length < 2) return { list: null, elements: new Map() };

        let list = hosts[0].parentElement;
        while (list && !hosts.every((host) => list.contains(host))) {
            list = list.parentElement;
        }
        if (!list) return { list: null, elements: new Map() };

        const elements = new Map();
        hostByIdentifier.forEach((host, identifier) => {
            let wrapper = host;
            while (wrapper && wrapper.parentElement !== list) {
                wrapper = wrapper.parentElement;
            }
            if (wrapper) elements.set(identifier, wrapper);
        });
        return { list, elements };
    }

    function markSduiFeedList(list) {
        if (list.hasAttribute(SDUI_FEED_LIST_ATTR)) return;
        list.setAttribute(SDUI_FEED_LIST_ATTR, '');
        document.dispatchEvent(new CustomEvent('rovalra-sdui-feed-ready'));
    }

    function getSduiExtraRow(list, key) {
        return [...list.children].find(
            (child) => child.getAttribute(SDUI_EXTRA_KEY_ATTR) === key,
        );
    }

    function setSduiFeedItemOrder(wrapper, order) {
        [wrapper, ...wrapper.children].forEach((target) => {
            if (order === null) {
                if (target.hasAttribute(SDUI_ORDER_ATTR)) {
                    target.style.removeProperty('order');
                    target.removeAttribute(SDUI_ORDER_ATTR);
                }
                return;
            }
            target.style.setProperty('order', String(order));
            target.setAttribute(SDUI_ORDER_ATTR, String(order));
        });
    }

    function getRoqolRowKey(row, slotName) {
        const href = row
            .querySelector('[data-testid="section-header"] a[href]')
            ?.getAttribute('href');
        if (href) {
            try {
                const path = new URL(href, window.location.origin).pathname;
                if (path && path !== '/') return `roqol:${path}`;
            } catch {}
        }
        const title = getRoqolRowTitle(row);
        return title ? `roqol:${slotName}:${title}` : '';
    }

    function getRoqolRowTitle(row) {
        const header = row.querySelector('[data-testid="section-header"]');
        const text =
            header?.querySelector('.textIconRowText')?.textContent ||
            header?.querySelector('a')?.getAttribute('aria-label') ||
            '';
        return text.trim();
    }

    function attachSduiEntryElements(entries, list, elements) {
        entries.forEach((entry) => {
            if (entry.element) return;
            entry.element = entry.extra
                ? getSduiExtraRow(list, entry.key)
                : elements.get(entry.identifier);
        });
    }

    function insertSduiRoqolEntries(entries, list) {
        const usedKeys = new Set(entries.map((entry) => entry.key));
        const slots = list.querySelectorAll(
            `:scope > [${ROQOL_HOME_SLOT_ATTR}]`,
        );

        slots.forEach((slot) => {
            const slotName = slot.getAttribute(ROQOL_HOME_SLOT_ATTR) || '';
            const slotEntries = [];
            for (const row of slot.children) {
                const key = getRoqolRowKey(row, slotName);
                if (!key || usedKeys.has(key)) continue;
                usedKeys.add(key);
                slotEntries.push({
                    key,
                    topic: getRoqolRowTitle(row),
                    identifier: null,
                    extra: false,
                    roqol: true,
                    element: row,
                });
            }
            if (!slotEntries.length) return;

            let insertionIndex = 0;
            for (
                let sibling = slot.previousElementSibling;
                sibling;
                sibling = sibling.previousElementSibling
            ) {
                const anchorIndex = entries.findIndex(
                    (entry) => entry.element === sibling,
                );
                if (anchorIndex !== -1) {
                    insertionIndex = anchorIndex + 1;
                    break;
                }
            }
            entries.splice(insertionIndex, 0, ...slotEntries);
        });
    }

    function ensureSduiHomeLayoutStyle() {
        if (document.getElementById('rovalra-sdui-home-layout-style')) return;
        const style = document.createElement('style');
        style.id = 'rovalra-sdui-home-layout-style';
        style.textContent = `[${SDUI_HIDDEN_ATTR}] { display: none !important; }`;
        (document.head || document.documentElement).appendChild(style);
    }

    function applySduiHomeLayout() {
        sduiLastApplyAt = Date.now();
        const page = document.querySelector(SDUI_HOME_PAGE_SELECTOR);
        if (!page) return;

        const feedFiber = findFiberInSubtree(
            getReactFiber(page),
            isSduiFeedFiber,
        );
        const feedItems = feedFiber?.memoizedProps.config.props.feedItems;
        if (!Array.isArray(feedItems) || !feedItems.length) return;

        const entries = getSduiHomeEntries(feedItems);
        const { list, elements } = getSduiFeedItemElements(
            feedFiber,
            feedItems,
        );
        if (list) {
            attachSduiEntryElements(entries, list, elements);
            insertSduiRoqolEntries(entries, list);
        }
        dispatchSduiHomeLayoutCategories(entries);
        if (!list) return;
        markSduiFeedList(list);
        ensureSduiHomeLayoutStyle();

        const orderMap = new Map(
            (Array.isArray(homeLayoutOrder) ? homeLayoutOrder : []).map(
                (key, index) => [String(key), index],
            ),
        );
        const hiddenKeys = new Set(
            (Array.isArray(homeLayoutHidden) ? homeLayoutHidden : []).map(
                String,
            ),
        );
        const placedEntries = entries
            .map((entry, index) => ({ ...entry, index }))
            .filter((entry) => entry.element?.isConnected);
        const sortedEntries = [...placedEntries].sort((a, b) => {
            const aOrder = orderMap.get(a.key);
            const bOrder = orderMap.get(b.key);
            if (aOrder !== undefined && bOrder !== undefined) {
                return aOrder - bOrder || a.index - b.index;
            }
            if (aOrder !== undefined) return -1;
            if (bOrder !== undefined) return 1;
            return a.index - b.index;
        });
        const needsOrder = sortedEntries.some(
            (entry) => entry.extra || orderMap.has(entry.key),
        );

        sortedEntries.forEach((entry, position) => {
            setSduiFeedItemOrder(entry.element, needsOrder ? position : null);
            if (!entry.extra && !entry.roqol && entry.key) {
                if (
                    entry.element.getAttribute(SDUI_FEED_KEY_ATTR) !== entry.key
                ) {
                    entry.element.setAttribute(SDUI_FEED_KEY_ATTR, entry.key);
                }
            }

            if (!isSduiFriendsEntry(entry) && hiddenKeys.has(entry.key)) {
                entry.element.setAttribute(SDUI_HIDDEN_ATTR, '');
            } else {
                entry.element.removeAttribute(SDUI_HIDDEN_ATTR);
            }
        });
    }

    function scheduleSduiHomeLayout() {
        if (sduiApplyTimer) return;
        const delay = Math.max(
            0,
            SDUI_APPLY_INTERVAL_MS - (Date.now() - sduiLastApplyAt),
        );
        sduiApplyTimer = setTimeout(() => {
            sduiApplyTimer = null;
            try {
                applySduiHomeLayout();
            } catch {}
        }, delay);
    }

    document.addEventListener(
        'rovalra-sdui-home-updated',
        scheduleSduiHomeLayout,
    );
    document.addEventListener('rovalra-home-layout', scheduleSduiHomeLayout);

    function isMarketplaceWidgetsRequest(url) {
        try {
            const parsedUrl = new URL(url, window.location.origin);
            const endpointUrl = new URL(MARKETPLACE_WIDGETS_API_URL);
            return (
                parsedUrl.origin === endpointUrl.origin &&
                parsedUrl.pathname === endpointUrl.pathname
            );
        } catch {
            return false;
        }
    }

    function waitForMarketplaceAdsState() {
        if (marketplaceAdsReady) return Promise.resolve();

        if (!marketplaceAdsReadyPromise) {
            marketplaceAdsReadyPromise = new Promise((resolve) => {
                const timeout = setTimeout(resolve, 700);
                resolveMarketplaceAdsReady = () => {
                    clearTimeout(timeout);
                    resolve();
                };
            });
        }

        return marketplaceAdsReadyPromise;
    }

    function getMarketplaceItemKey(item) {
        return `${item?.type}:${item?.id}`;
    }

    function applyMarketplaceAds(data) {
        const widgets = data?.widgets;
        if (
            !marketplaceAdItems.length ||
            !widgets ||
            typeof widgets !== 'object'
        ) {
            return false;
        }

        let changed = false;
        Object.values(widgets).forEach((widget) => {
            if (
                widget?.type !== MARKETPLACE_RFY_WIDGET_TYPE ||
                !Array.isArray(widget.content)
            ) {
                return;
            }

            const adKeys = new Set(
                marketplaceAdItems.map(getMarketplaceItemKey),
            );
            widget.content = widget.content.filter(
                (item) => !adKeys.has(getMarketplaceItemKey(item)),
            );

            const slotCount = Math.min(
                MARKETPLACE_AD_SLOT_COUNT,
                widget.content.length + marketplaceAdItems.length,
            );
            const items = marketplaceAdItems.slice(0, slotCount);
            const slots = new Set();
            while (slots.size < items.length) {
                slots.add(Math.floor(Math.random() * slotCount));
            }
            [...slots]
                .sort((a, b) => a - b)
                .forEach((slot, i) => {
                    widget.content.splice(slot, 0, {
                        type: items[i].type,
                        id: items[i].id,
                    });
                });
            changed = true;
        });

        return changed;
    }

    function getToolboxAssetRequestId(url) {
        if (location.hostname !== 'create.roblox.com') return null;
        try {
            const parsedUrl = new URL(url, window.location.origin);
            if (parsedUrl.hostname !== TOOLBOX_ASSET_API_HOST) return null;
            return (
                parsedUrl.pathname.match(TOOLBOX_ASSET_API_PATH)?.[1] ?? null
            );
        } catch {
            return null;
        }
    }

    const storeAssetDetails = new Map();
    const storeAssetDetailsWaiters = new Map();

    document.addEventListener('rovalra-store-asset-details', (e) => {
        const assetId = String(e.detail?.assetId ?? '');
        if (!assetId) return;
        const entry = {
            enabled: e.detail.enabled === true,
            details: e.detail.details ?? null,
        };
        storeAssetDetails.set(assetId, entry);
        storeAssetDetailsWaiters
            .get(assetId)
            ?.forEach((resolve) => resolve(entry));
        storeAssetDetailsWaiters.delete(assetId);
    });

    function getStoreAssetDetails(assetId) {
        if (storeAssetDetails.has(assetId)) {
            return Promise.resolve(storeAssetDetails.get(assetId));
        }

        return new Promise((resolve) => {
            const timeout = setTimeout(
                () => resolve(null),
                STORE_ASSET_DETAILS_TIMEOUT_MS,
            );
            const waiters = storeAssetDetailsWaiters.get(assetId) || [];
            waiters.push((entry) => {
                clearTimeout(timeout);
                resolve(entry);
            });
            storeAssetDetailsWaiters.set(assetId, waiters);
            document.dispatchEvent(
                new CustomEvent('rovalra-store-asset-details-request', {
                    detail: { assetId },
                }),
            );
        });
    }

    function buildToolboxAssetFallback(assetId, details) {
        const fallback = buildToolboxAssetTemplate(assetId);
        if (!details) return fallback;

        const creator = details.Creator;
        if (creator) {
            const isGroup = creator.CreatorType === 'Group';
            const targetId = creator.CreatorTargetId;
            fallback.creator = {
                creator: `${isGroup ? 'group' : 'user'}/${targetId}`,
                ...(isGroup ? { groupId: targetId } : { userId: targetId }),
                name: creator.Name,
                verified: creator.HasVerifiedBadge === true,
            };
        }

        Object.assign(fallback.asset, {
            id: details.AssetId ?? fallback.asset.id,
            name: details.Name,
            description: details.Description,
            assetTypeId: details.AssetTypeId,
            createTime: details.Created,
            updateTime: details.Updated,
        });
        if (details.IconImageAssetId) {
            fallback.asset.textureId = details.IconImageAssetId;
        }

        return fallback;
    }

    function buildToolboxAssetTemplate(assetId) {
        // Fun fact it was taken from this asset https://create.roblox.com/store/asset/35664523/
        return {
            voting: {
                showVotes: false,
                upVotes: 30,
                downVotes: 0,
                canVote: true,
                hasVoted: false,
                voteCount: 30,
                upVotePercent: 100,
            },
            creator: {},
            creatorStoreProduct: {
                purchasePrice: {
                    currencyCode: 'USD',
                    quantity: {
                        significand: 0,
                        exponent: 0,
                    },
                },
                purchasable: false,
            },
            asset: {
                textureId: 0,
                id: Number(assetId),
            },
        };
    }

    async function applyHomeLayoutToFetchResponse(url, response) {
        if (!url.includes(OMNI_RECOMMENDATION_API_URL)) {
            return response;
        }

        try {
            await waitForHomeLayoutState();
            const data = await response.clone().json();
            const addedExtraSorts = addHomeExtraSorts(data);
            const accurateContinue = applyAccurateContinue(data);
            dispatchHomeLayoutCategories(data);
            const hiddenSorts = hideHomeSorts(data);
            const reorderedSorts = reorderHomeSorts(data);
            if (
                !addedExtraSorts &&
                !hiddenSorts &&
                !reorderedSorts &&
                !accurateContinue
            ) {
                return response;
            }

            const newHeaders = new Headers(response.headers);
            newHeaders.delete('content-length');

            return new Response(JSON.stringify(data), {
                status: response.status,
                statusText: response.statusText,
                headers: newHeaders,
            });
        } catch {
            return response;
        }
    }

    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
        const [url] = args;
        const originalRequestUrl = getRequestUrl(url);
        const requestUrl = rewriteRequestUrl(originalRequestUrl);

        if (
            bodyCategoriesEnabled &&
            requestUrl.startsWith(
                'https://avatar.roblox.com/v1/avatar-inventory',
            )
        ) {
            const parsed = new URL(requestUrl);
            const sortOption = parsed.searchParams.get('sortOption');
            if (sortOption?.startsWith('rosealAssetType_')) {
                const payload = await fetchAvatarInventory(
                    Number.parseInt(
                        sortOption.slice('rosealAssetType_'.length),
                        10,
                    ),
                    parsed.searchParams.get('pageToken') ?? undefined,
                );
                if (payload) {
                    return new Response(JSON.stringify(payload), {
                        status: 200,
                        headers: { 'content-type': 'application/json' },
                    });
                }
            }
        }

        args = await rewriteRequestFetchArgs(args, originalRequestUrl);
        args = await rewriteThumbnailFetchArgs(args, requestUrl);

        const isProfilesFetch = isProfilesRequest(requestUrl);
        if (isProfilesFetch) {
            await waitForDeletedUserNamesState();
            if (deletedUserNamesEnabled) {
                args = await rewriteProfilesFetchArgs(args);
            }
        }

        let response = await originalFetch(...args);

        if (isProfilesFetch && deletedUserNamesEnabled && response.ok) {
            try {
                const data = await response.clone().json();
                const deletedIds = getDeletedProfileIds(data);
                if (deletedIds.length) {
                    await lookupRealUserNames(deletedIds);
                    if (applyDeletedUserNames(data)) {
                        response = responseWithJson(response, data);
                    }
                }
            } catch {}
        }

        const toolboxAssetId = getToolboxAssetRequestId(requestUrl);
        if (toolboxAssetId && response.status === 404) {
            const entry = await getStoreAssetDetails(toolboxAssetId);
            if (entry?.enabled) {
                const newHeaders = new Headers(response.headers);
                newHeaders.delete('content-length');
                newHeaders.delete('content-encoding');
                newHeaders.set(
                    'content-type',
                    'application/json; charset=utf-8',
                );
                response = new Response(
                    JSON.stringify(
                        buildToolboxAssetFallback(
                            toolboxAssetId,
                            entry.details,
                        ),
                    ),
                    { status: 200, statusText: 'OK', headers: newHeaders },
                );
            }
        }

        if (
            freeRobloxPlusThemesEnabled &&
            isAccountSettingsUiRequest(requestUrl)
        ) {
            try {
                const data = await response.clone().json();
                if (applyAccountSettingsUiOverrides(data)) {
                    response = responseWithJson(response, data);
                }
            } catch {}
        }

        if (
            streamerModeEnabled &&
            settingsPageInfoEnabled &&
            typeof requestUrl === 'string'
        ) {
            const isSensitive = [
                '/my/settings/json',
                'accountinformation.roblox.com/v1/phone',
                'users.roblox.com/v1/birthdate',
                'apis.roblox.com/age-verification-service/v1/age-verification/verified-age',
                'accountsettings.roblox.com/v1/account/settings/account-country',
                'apis.roblox.com/user-settings-api/v1/account-insights/age-group',
                'apis.roblox.com/token-metadata-service/v1/sessions',
            ].some((path) => requestUrl.includes(path));

            if (isSensitive && location.hostname != 'create.roblox.com') {
                try {
                    const clone = response.clone();
                    const data = await clone.json();

                    if (requestUrl.includes('/my/settings/json')) {
                        data.UserEmail = 'RoValra Streamer Mode Enabled';
                        data.UserEmailVerified = true;
                    }
                    if (requestUrl.includes('v1/phone')) {
                        data.phone =
                            data.prefix =
                            data.countryCode =
                                'RoValra Streamer Mode Enabled';
                    }
                    if (requestUrl.includes('v1/birthdate')) {
                        data.birthMonth = data.birthDay = data.birthYear = 0;
                    }
                    if (requestUrl.includes('verified-age')) {
                        data.verifiedAge = 0;
                        data.isSeventeenPlus = false;
                    }
                    if (requestUrl.includes('account-country') && data.value) {
                        data.value.countryName = data.value.localizedName =
                            'RoValra Streamer Mode Enabled';
                        data.value.countryId = 1;
                    }
                    if (requestUrl.includes('age-group')) {
                        data.ageGroupTranslationKey =
                            'RoValra Streamer Mode Enabled';
                    }
                    if (requestUrl.includes('sessions') && data.sessions) {
                        data.sessions.forEach((s) => {
                            if (s.location) {
                                s.location.city = s.location.subdivision = '';
                                s.location.subdivision = '';
                                s.location.country =
                                    'To view your sessions please disable "RoValra streamer mode"';
                            }
                            if (s.agent) {
                                s.agent.os = 'RoValra streamer mode enabled';
                                s.agent.type = 'App';
                            }
                            s.lastAccessedIp = 'Hidden';
                            s.lastAccessedTimestampEpochMilliseconds = '0';
                        });
                    }

                    const newHeaders = new Headers(response.headers);
                    newHeaders.delete('content-length');
                    response = new Response(JSON.stringify(data), {
                        status: response.status,
                        statusText: response.statusText,
                        headers: newHeaders,
                    });
                } catch {}
            }
        }

        response = await applyHomeLayoutToFetchResponse(requestUrl, response);

        if (isMarketplaceWidgetsRequest(requestUrl)) {
            try {
                await waitForMarketplaceAdsState();
                const data = await response.clone().json();
                if (applyMarketplaceAds(data)) {
                    response = responseWithJson(response, data);
                }
            } catch {}
        }

        if (requestUrl.includes(PROFILE_API_URL)) {
            try {
                const data = await response.clone().json();
                const changed = applyRobloxAdminProfileResponse(data);
                dispatchProfilePlatformResponse(data);
                if (changed) {
                    response = responseWithJson(response, data);
                }
            } catch {}
        }

        if (typeof requestUrl === 'string') {
            if (
                requestUrl.startsWith(ANALYTICS_QUERY_API_URL) &&
                typeof args[1]?.body === 'string'
            ) {
                dispatchRevenueQuery(args[1].body, response);
            }
            if (isUserSettingsRequest(requestUrl)) {
                response
                    .clone()
                    .json()
                    .then(dispatchUserSettingsResponse)
                    .catch(() => {});
            }
            if (requestUrl.includes(CATALOG_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        window.dispatchEvent(
                            new CustomEvent('rovalra-catalog-details', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (requestUrl.includes(CATALOG_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent(
                                'rovalra-catalog-details-response',
                                { detail: d },
                            ),
                        ),
                    )
                    .catch(() => {});
            }
            if (requestUrl.includes(CLIENT_STATUS_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-client-status-response', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (
                requestUrl.includes(GAME_LAUNCH_SUCCESS_URL) &&
                requestUrl.includes('GameLaunchSuccessWeb_Win32')
            ) {
                document.dispatchEvent(
                    new CustomEvent('rovalra-game-launch-success', {
                        detail: { url: requestUrl },
                    }),
                );
            }
            if (
                requestUrl.includes(GAME_SERVERS_API_URL) &&
                /\/v\d+\/games\/\d+\/servers\//.test(requestUrl)
            ) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-game-servers-response', {
                                detail: { url: requestUrl, data: d },
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (
                requestUrl.includes(GAMES_ROBLOX_API) &&
                requestUrl.includes('/media')
            ) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-game-media-response', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (
                requestUrl.includes(GAMES_ROBLOX_API) &&
                requestUrl.includes(PRIVATE_SERVER_CREATE_PATH) &&
                String(args[1]?.method || args[0]?.method).toUpperCase() ===
                    'POST'
            ) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-private-server-created', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (
                requestUrl.includes(TRADES_API_URL) &&
                requestUrl.includes('/tradableitems')
            ) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-tradable-items-response', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (requestUrl.includes(TRADES_LIST_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-trades-list-response', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (requestUrl.includes(TRADE_DETAILS_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) =>
                        document.dispatchEvent(
                            new CustomEvent('rovalra-trade-details-response', {
                                detail: d,
                            }),
                        ),
                    )
                    .catch(() => {});
            }
            if (getGroupRolesRequestUserId(requestUrl)) {
                response
                    .clone()
                    .json()
                    .then((d) => dispatchGroupRolesResponse(requestUrl, d))
                    .catch(() => {});
            }
            if (requestUrl.startsWith(FRIEND_REQUESTS_API_URL)) {
                response
                    .clone()
                    .json()
                    .then((d) => dispatchFriendRequestsResponse(requestUrl, d))
                    .catch(() => {});
            }
        }

        return response;
    };

    const originalXhrOpen = XMLHttpRequest.prototype.open;
    const originalXhrSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        if (typeof url === 'string') {
            url = rewriteRequestUrl(url);
        }
        if (
            typeof url === 'string' &&
            (disableThumbnailBackground || disableThumbnailProfileFrame)
        ) {
            url = rewriteThumbnailRequestUrl(url);
        }
        this._rovalra_url = url;
        this._rovalra_method = method;

        if (
            streamerModeEnabled &&
            typeof url === 'string' &&
            settingsPageInfoEnabled &&
            location.hostname != 'create.roblox.com'
        ) {
            if (url.includes('/my/settings/json'))
                this._rovalra_spoof_settings = true;
            if (url.includes('/v1/emails')) this._rovalra_email_settings = true;
            if (url.includes('v1/phone')) this._rovalra_spoof_phone = true;
            if (url.includes('v1/birthdate'))
                this._rovalra_spoof_birthdate = true;
            if (url.includes('verified-age')) this._rovalra_spoof_age = true;
            if (url.includes('account-country'))
                this._rovalra_spoof_country = true;
            if (url.includes('age-group')) this._rovalra_spoof_age_group = true;
            if (url.includes('sessions')) this._rovalra_spoof_sessions = true;
        }

        if (
            typeof url === 'string' &&
            url.includes(OMNI_RECOMMENDATION_API_URL)
        ) {
            this._rovalra_home_layout = true;
        }
        if (typeof url === 'string' && url.includes(PROFILE_API_URL)) {
            this._rovalra_profile_api = true;
        }
        if (typeof url === 'string' && isProfilesRequest(url)) {
            this._rovalra_deleted_names = true;
        }
        if (typeof url === 'string' && isAccountSettingsUiRequest(url)) {
            this._rovalra_account_settings_ui = true;
        }
        if (typeof url === 'string' && isMarketplaceWidgetsRequest(url)) {
            this._rovalra_marketplace_widgets = true;
        }
        if (typeof url === 'string') {
            this._rovalra_toolbox_asset_id = getToolboxAssetRequestId(url);
        }

        return originalXhrOpen.apply(this, [method, url, ...rest]);
    };

    XMLHttpRequest.prototype.send = function (...args) {
        const xhr = this;
        if (
            (disableThumbnailBackground || disableThumbnailProfileFrame) &&
            isThumbnailsApiRequest(xhr._rovalra_url)
        ) {
            args[0] = rewriteThumbnailRequestBody(args[0]);
        }
        if (
            xhr._rovalra_spoof_settings ||
            xhr._rovalra_spoof_phone ||
            xhr._rovalra_spoof_birthdate ||
            xhr._rovalra_spoof_age ||
            xhr._rovalra_spoof_country ||
            xhr._rovalra_spoof_age_group ||
            xhr._rovalra_spoof_sessions ||
            xhr._rovalra_home_layout ||
            xhr._rovalra_profile_api ||
            xhr._rovalra_account_settings_ui ||
            xhr._rovalra_marketplace_widgets ||
            xhr._rovalra_deleted_names
        ) {
            Object.defineProperty(xhr, 'responseText', {
                configurable: true,
                get: function () {
                    if (xhr._rovalra_cached_response)
                        return xhr._rovalra_cached_response;

                    const descriptor = Object.getOwnPropertyDescriptor(
                        XMLHttpRequest.prototype,
                        'responseText',
                    );
                    const original = descriptor.get.call(this);

                    if (this.readyState !== 4) return original;

                    try {
                        const data = JSON.parse(original);
                        if (xhr._rovalra_home_layout) {
                            addHomeExtraSorts(data);
                            dispatchHomeLayoutCategories(data);
                            hideHomeSorts(data);
                            applyAccurateContinue(data);
                            reorderHomeSorts(data);
                        }
                        if (xhr._rovalra_account_settings_ui) {
                            if (freeRobloxPlusThemesEnabled) {
                                applyAccountSettingsUiOverrides(data);
                            }
                        }
                        if (xhr._rovalra_profile_api) {
                            applyRobloxAdminProfileResponse(data);
                        }
                        if (xhr._rovalra_marketplace_widgets) {
                            applyMarketplaceAds(data);
                        }
                        if (
                            xhr._rovalra_deleted_names &&
                            deletedUserNamesEnabled
                        ) {
                            applyDeletedUserNames(data);
                        }
                        if (xhr._rovalra_spoof_settings) {
                            data.UserEmail = 'RoValra Streamer Mode Enabled';
                            data.UserEmailVerified = true;
                            data.PreviousUserNames =
                                'RoValra Streamer Mode Enabled';
                            data.UserEmailMasked = false;
                        }
                        if (xhr._rovalra_email_settings) {
                            data.verifiedEmail =
                                'RoValra Streamer Mode Enabled';
                        }
                        if (xhr._rovalra_spoof_phone) {
                            data.countryCode =
                                data.prefix =
                                data.phone =
                                    'RoValra Streamer Mode Enabled';
                        }
                        if (xhr._rovalra_spoof_birthdate) {
                            data.birthMonth =
                                data.birthDay =
                                data.birthYear =
                                    0;
                        }
                        if (xhr._rovalra_spoof_age) {
                            data.isVerified = true;
                            data.verifiedAge = 0;
                            data.isSeventeenPlus = false;
                        }
                        if (xhr._rovalra_spoof_country && data.value) {
                            data.value.countryName = data.value.localizedName =
                                'RoValra Streamer Mode Enabled';
                            data.value.countryId = 1;
                        }
                        if (xhr._rovalra_spoof_age_group) {
                            data.ageGroupTranslationKey =
                                'RoValra Streamer Mode Enabled';
                        }
                        if (xhr._rovalra_spoof_sessions && data.sessions) {
                            data.sessions.forEach((s) => {
                                if (s.location) {
                                    s.location.city = s.location.subdivision =
                                        '';
                                    s.location.country =
                                        'To view your sessions please disable "RoValra streamer mode"';
                                }
                                if (s.agent) {
                                    s.agent.os =
                                        'RoValra streamer mode enabled';
                                    s.agent.type = 'App';
                                }
                                s.lastAccessedIp = 'Hidden';
                                s.lastAccessedTimestampEpochMilliseconds = '0';
                            });
                        }
                        xhr._rovalra_cached_response = JSON.stringify(data);
                        return xhr._rovalra_cached_response;
                    } catch {
                        return original;
                    }
                },
            });

            Object.defineProperty(xhr, 'response', {
                configurable: true,
                get: function () {
                    if (this.responseType === 'json') {
                        try {
                            return JSON.parse(this.responseText);
                        } catch {
                            return Object.getOwnPropertyDescriptor(
                                XMLHttpRequest.prototype,
                                'response',
                            ).get.call(this);
                        }
                    }
                    return this.responseText;
                },
            });
        }

        if (xhr._rovalra_toolbox_asset_id) {
            const proto = XMLHttpRequest.prototype;
            const getOriginal = (prop) =>
                Object.getOwnPropertyDescriptor(proto, prop).get.call(xhr);
            const isFallback = () =>
                xhr._rovalra_toolbox_entry?.enabled === true &&
                xhr.readyState === 4 &&
                getOriginal('status') === 404;
            const fallbackText = () =>
                JSON.stringify(
                    buildToolboxAssetFallback(
                        xhr._rovalra_toolbox_asset_id,
                        xhr._rovalra_toolbox_entry.details,
                    ),
                );

            Object.defineProperty(xhr, 'status', {
                configurable: true,
                get: () => (isFallback() ? 200 : getOriginal('status')),
            });
            Object.defineProperty(xhr, 'statusText', {
                configurable: true,
                get: () => (isFallback() ? 'OK' : getOriginal('statusText')),
            });
            Object.defineProperty(xhr, 'responseText', {
                configurable: true,
                get: () =>
                    isFallback() ? fallbackText() : getOriginal('responseText'),
            });
            Object.defineProperty(xhr, 'response', {
                configurable: true,
                get: () => {
                    if (!isFallback()) return getOriginal('response');
                    return xhr.responseType === 'json'
                        ? JSON.parse(fallbackText())
                        : fallbackText();
                },
            });
        }

        xhr.addEventListener('load', function () {
            if (typeof xhr._rovalra_url === 'string') {
                const triggerEvent = (eventName, detail) =>
                    document.dispatchEvent(
                        new CustomEvent(eventName, { detail }),
                    );
                try {
                    const url = xhr._rovalra_url;
                    if (url.includes(CATALOG_API_URL))
                        window.dispatchEvent(
                            new CustomEvent('rovalra-catalog-details', {
                                detail: JSON.parse(xhr.responseText),
                            }),
                        );
                    if (url.includes(CATALOG_API_URL))
                        triggerEvent(
                            'rovalra-catalog-details-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (url.includes(CLIENT_STATUS_API_URL))
                        triggerEvent(
                            'rovalra-client-status-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (
                        url.includes(GAME_SERVERS_API_URL) &&
                        /\/v\d+\/games\/\d+\/servers\//.test(url)
                    )
                        triggerEvent('rovalra-game-servers-response', {
                            url,
                            data: JSON.parse(xhr.responseText),
                        });
                    if (
                        url.includes(GAMES_ROBLOX_API) &&
                        url.includes('/media')
                    )
                        triggerEvent(
                            'rovalra-game-media-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (
                        url.includes(GAMES_ROBLOX_API) &&
                        url.includes(PRIVATE_SERVER_CREATE_PATH) &&
                        String(xhr._rovalra_method).toUpperCase() === 'POST'
                    )
                        triggerEvent(
                            'rovalra-private-server-created',
                            JSON.parse(xhr.responseText),
                        );
                    if (
                        url.includes(TRADES_API_URL) &&
                        url.includes('/tradableitems')
                    )
                        triggerEvent(
                            'rovalra-tradable-items-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (url.includes(TRADES_LIST_API_URL))
                        triggerEvent(
                            'rovalra-trades-list-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (url.includes(TRADE_DETAILS_API_URL))
                        triggerEvent(
                            'rovalra-trade-details-response',
                            JSON.parse(xhr.responseText),
                        );
                    if (getGroupRolesRequestUserId(url))
                        dispatchGroupRolesResponse(
                            url,
                            JSON.parse(xhr.responseText),
                        );
                    if (url.startsWith(FRIEND_REQUESTS_API_URL))
                        dispatchFriendRequestsResponse(
                            url,
                            JSON.parse(xhr.responseText),
                        );
                    if (url.includes(PROFILE_API_URL))
                        dispatchProfilePlatformResponse(
                            JSON.parse(xhr.responseText),
                        );
                    if (isUserSettingsRequest(url))
                        dispatchUserSettingsResponse(
                            JSON.parse(xhr.responseText),
                        );
                } catch {}
            }
        });

        if (xhr._rovalra_home_layout && !homeLayoutReady) {
            waitForHomeLayoutState().then(() => {
                originalXhrSend.apply(xhr, args);
            });
            return undefined;
        }

        if (xhr._rovalra_toolbox_asset_id) {
            getStoreAssetDetails(xhr._rovalra_toolbox_asset_id).then(
                (entry) => {
                    xhr._rovalra_toolbox_entry = entry;
                    originalXhrSend.apply(xhr, args);
                },
            );
            return undefined;
        }

        if (xhr._rovalra_marketplace_widgets && !marketplaceAdsReady) {
            waitForMarketplaceAdsState().then(() => {
                originalXhrSend.apply(xhr, args);
            });
            return undefined;
        }

        if (xhr._rovalra_deleted_names) {
            // xhr responses are rewritten synchronously
            waitForDeletedUserNamesState()
                .then(async () => {
                    if (!deletedUserNamesEnabled) return;
                    const rewritten = addDeletedUserFields(args[0]);
                    if (!rewritten) return;
                    args[0] = rewritten.body;
                    await lookupRealUserNames(rewritten.userIds);
                })
                .catch(() => {})
                .finally(() => originalXhrSend.apply(xhr, args));
            return undefined;
        }

        return originalXhrSend.apply(this, args);
    };

    let multiAccessoryEnabled = false;

    document.addEventListener('rovalra-multi-equip', (e) => {
        if (e.detail) {
            if (typeof e.detail.enabled === 'boolean') {
                window.rovalraMultiEquipEnabled = e.detail.enabled;
                multiAccessoryEnabled = e.detail.enabled;
            }
            if (Array.isArray(e.detail.accessories)) {
                ASSET_TYPE_ACCESSORIES = e.detail.accessories;
            }
            if (Array.isArray(e.detail.layered)) {
                ASSET_TYPE_LAYERED = e.detail.layered;
            }
        }
    });

    const patchAvatarService = (service) => {
        if (!service || service.__rovalra_patched) return;
        service.__rovalra_patched = true;

        const originalGetLimit = service.getAdvancedAccessoryLimit;
        service.getAdvancedAccessoryLimit = function (assetTypeId, ...args) {
            if (multiAccessoryEnabled) {
                const id = Number(assetTypeId);
                if (
                    ASSET_TYPE_ACCESSORIES.includes(id) ||
                    ASSET_TYPE_LAYERED.includes(id)
                ) {
                    return 100;
                }
            }
            return originalGetLimit
                ? originalGetLimit.call(this, assetTypeId, ...args)
                : 10;
        };

        const originalAddAsset = service.addAssetToAvatar;
        service.addAssetToAvatar = function (asset, currentAssets) {
            if (!multiAccessoryEnabled) {
                return originalAddAsset.apply(this, arguments);
            }

            const robloxResult = originalAddAsset.apply(this, arguments);

            const newAssetList = robloxResult.filter((item) => {
                const typeId = item?.assetType?.id;
                return (
                    !ASSET_TYPE_ACCESSORIES.includes(typeId) &&
                    !ASSET_TYPE_LAYERED.includes(typeId)
                );
            });

            const potentialAssets = [asset, ...currentAssets];
            const uniqueMultiEquipAssets = [];
            const seenIds = new Set();

            for (const item of potentialAssets) {
                if (item && item.id && !seenIds.has(item.id)) {
                    const typeId = item?.assetType?.id;
                    if (
                        ASSET_TYPE_ACCESSORIES.includes(typeId) ||
                        ASSET_TYPE_LAYERED.includes(typeId)
                    ) {
                        uniqueMultiEquipAssets.push(item);
                        seenIds.add(item.id);
                    }
                }
            }

            const counts = { accessory: 0, layered: 0 };
            const limits = { accessory: 10, layered: 10 };

            for (const item of uniqueMultiEquipAssets) {
                const typeId = item?.assetType?.id;
                if (ASSET_TYPE_ACCESSORIES.includes(typeId)) {
                    if (counts.accessory < limits.accessory) {
                        newAssetList.push(item);
                        counts.accessory++;
                    }
                } else if (ASSET_TYPE_LAYERED.includes(typeId)) {
                    if (counts.layered < limits.layered) {
                        newAssetList.push(item);
                        counts.layered++;
                    }
                }
            }

            return newAssetList;
        };

        console.log('RoValra: Multi-Accessory patch applied.');
    };

    let deeplinkLaunchOverrideEnabled = false;

    const toDeeplinkId = (value) => {
        const id = Number.parseInt(value, 10);
        return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
    };

    const openLaunchDeeplink = (params) => {
        const query = Object.entries(params)
            .filter(
                ([, value]) =>
                    value !== null && value !== undefined && value !== '',
            )
            .map(
                ([key, value]) => `${key}=${encodeURIComponent(String(value))}`,
            )
            .join('&');
        window.location.href = `roblox://experiences/start?${query}`;
        return true;
    };

    const deeplinkLaunchers = {
        joinMultiplayerGame(placeId, ...rest) {
            const pId = toDeeplinkId(placeId);
            if (!pId) return false;
            let launchData = rest[4]?.launchData;
            if (launchData && typeof launchData === 'object') {
                launchData = JSON.stringify(launchData);
            }
            return openLaunchDeeplink({ placeId: pId, launchData });
        },
        joinGameInstance(placeId, gameId) {
            const pId = toDeeplinkId(placeId);
            if (!pId) return false;
            return openLaunchDeeplink({
                placeId: pId,
                gameInstanceId: gameId,
            });
        },
        joinPrivateGame(placeId, accessCode, linkCode) {
            const pId = toDeeplinkId(placeId);
            if (!pId || (!accessCode && !linkCode)) return false;
            return openLaunchDeeplink({ placeId: pId, accessCode, linkCode });
        },
        followPlayerIntoGame(userId) {
            const uId = toDeeplinkId(userId);
            if (!uId) return false;
            return openLaunchDeeplink({ userId: uId });
        },
    };

    const normalizeLaunchData = (launchData) =>
        launchData && typeof launchData === 'object'
            ? JSON.stringify(launchData)
            : launchData;

    const interfaceDeeplinkLaunchers = {
        joinMultiplayerGame(params) {
            const pId = toDeeplinkId(params?.placeId);
            if (!pId) return false;
            return openLaunchDeeplink({
                placeId: pId,
                launchData: normalizeLaunchData(params.launchData),
            });
        },
        joinGameInstance(params) {
            const pId = toDeeplinkId(params?.placeId);
            if (!pId) return false;
            return openLaunchDeeplink({
                placeId: pId,
                gameInstanceId: params.gameId,
            });
        },
        joinPrivateGame(params) {
            const pId = toDeeplinkId(params?.placeId);
            if (!pId || (!params.accessCode && !params.linkCode)) return false;
            return openLaunchDeeplink({
                placeId: pId,
                accessCode: params.accessCode,
                linkCode: params.linkCode,
            });
        },
        followPlayerIntoGame(params) {
            const uId = toDeeplinkId(params?.userId);
            if (!uId) return false;
            return openLaunchDeeplink({ userId: uId });
        },
    };

    const patchLaunchInterface = (launchInterface) =>
        patchLaunchMethods(launchInterface, interfaceDeeplinkLaunchers);

    const patchGameLauncher = (launcher) => {
        if (!launcher || typeof launcher !== 'object') return;
        patchLaunchMethods(launcher, deeplinkLaunchers);
        patchLaunchInterface(launcher.gameLaunchInterface);

        const originalSetInterface = launcher.setGameLaunchInterface;
        if (
            typeof originalSetInterface === 'function' &&
            !originalSetInterface.__rovalra_deeplink_patched
        ) {
            const patchedSetInterface = function (launchInterface, ...rest) {
                patchLaunchInterface(launchInterface);
                return originalSetInterface.call(
                    this,
                    launchInterface,
                    ...rest,
                );
            };
            patchedSetInterface.__rovalra_deeplink_patched = true;
            try {
                launcher.setGameLaunchInterface = patchedSetInterface;
            } catch (e) {}
        }
    };

    function patchLaunchMethods(launcher, launchers) {
        if (!launcher || typeof launcher !== 'object') return;

        for (const [method, launchWithDeeplink] of Object.entries(launchers)) {
            const original = launcher[method];
            if (
                typeof original !== 'function' ||
                original.__rovalra_deeplink_patched
            ) {
                continue;
            }

            const patched = function (...args) {
                if (deeplinkLaunchOverrideEnabled) {
                    try {
                        if (launchWithDeeplink(...args)) return;
                    } catch (error) {
                        console.error(
                            'RoValra: Deeplink launch failed, using Roblox launcher.',
                            error,
                        );
                    }
                }
                return original.apply(this, args);
            };
            patched.__rovalra_deeplink_patched = true;
            try {
                launcher[method] = patched;
            } catch (e) {}
        }
    }

    const patchAllLaunchers = () => {
        patchGameLauncher(window.Roblox?.GameLauncher);
        patchLaunchInterface(window.Roblox?.ProtocolHandlerClientInterface);
    };

    const setDeeplinkLaunchOverride = (enabled) => {
        deeplinkLaunchOverrideEnabled = enabled === true;
        if (deeplinkLaunchOverrideEnabled) {
            patchAllLaunchers();
        }
    };

    window.addEventListener('load', patchAllLaunchers);

    document.addEventListener('rovalra:settingsState', (event) => {
        if (typeof event.detail?.deeplinkLaunchOverrideEnabled === 'boolean') {
            setDeeplinkLaunchOverride(
                event.detail.deeplinkLaunchOverrideEnabled,
            );
        }
    });
    document.addEventListener('rovalra:settingSaved', (event) => {
        if (event.detail?.name === 'deeplinkLaunchOverrideEnabled') {
            setDeeplinkLaunchOverride(event.detail.value);
        }
    });

    const initializeHooks = () => {
        let robloxObj = window.Roblox;

        const defineServiceProperty = (obj) => {
            let launcherObj = obj.GameLauncher;
            if (launcherObj) patchGameLauncher(launcherObj);
            try {
                Object.defineProperty(obj, 'GameLauncher', {
                    configurable: true,
                    enumerable: true,
                    get: () => launcherObj,
                    set: (val) => {
                        launcherObj = val;
                        patchGameLauncher(val);
                    },
                });
            } catch (e) {}

            let protocolInterfaceObj = obj.ProtocolHandlerClientInterface;
            if (protocolInterfaceObj)
                patchLaunchInterface(protocolInterfaceObj);
            try {
                Object.defineProperty(obj, 'ProtocolHandlerClientInterface', {
                    configurable: true,
                    enumerable: true,
                    get: () => protocolInterfaceObj,
                    set: (val) => {
                        protocolInterfaceObj = val;
                        patchLaunchInterface(val);
                    },
                });
            } catch (e) {}

            let serviceObj = obj.AvatarAccoutrementService;
            if (serviceObj) patchAvatarService(serviceObj);

            Object.defineProperty(obj, 'AvatarAccoutrementService', {
                configurable: true,
                enumerable: true,
                get: () => serviceObj,
                set: (val) => {
                    serviceObj = val;
                    patchAvatarService(val);
                },
            });
        };

        if (robloxObj) {
            defineServiceProperty(robloxObj);
        } else {
            Object.defineProperty(window, 'Roblox', {
                configurable: true,
                enumerable: true,
                get: () => robloxObj,
                set: (val) => {
                    robloxObj = val;
                    if (val && typeof val === 'object') {
                        defineServiceProperty(val);
                    }
                },
            });
        }

        const customEquipAsset = (...args) => {
            const [assetToAdd, assetArr] = args;
            let accessoryCount = 0;
            let layeredCount = 0;

            const assetToAddIsAccessory = AccessoryAssetTypes.includes(
                assetToAdd?.assetType?.id,
            );
            const assetToAddIsLayered = LayeredAssetTypes.includes(
                assetToAdd?.assetType?.id,
            );

            const newAssetArr = [];

            for (const asset of assetArr.toReversed()) {
                let canAdd = true;

                //enforce accessory limit (10)
                if (AccessoryAssetTypes.includes(asset?.assetType?.id)) {
                    accessoryCount++;
                    if (accessoryCount >= 10 && assetToAddIsAccessory)
                        canAdd = false;
                }

                //enforce layered limit (10, also includes hair)
                if (LayeredAssetTypes.includes(asset?.assetType?.id)) {
                    layeredCount++;
                    if (layeredCount >= 10 && assetToAddIsLayered)
                        canAdd = false;
                }

                //enforce limit of items you can only equip one of (although this never happens because then we dont hijack)
                if (
                    !assetToAddIsAccessory &&
                    !assetToAddIsLayered &&
                    assetToAdd?.assetType?.id === asset?.assetType?.id
                ) {
                    canAdd = false;
                }

                if (canAdd) newAssetArr.push(asset);
            }

            newAssetArr.reverse();
            newAssetArr.push(assetToAdd);

            return newAssetArr;
        };

        const wrappedAddAsset = new WeakMap();
        const wrapAddAssetToAvatar = (original) => {
            if (typeof original !== 'function') return original;
            if (wrappedAddAsset.has(original)) {
                return wrappedAddAsset.get(original);
            }

            const wrapped = function (...args) {
                const [asset, assetArr] = args;
                const typeId = asset?.assetType?.id;
                const needsHijack =
                    Array.isArray(assetArr) &&
                    (AccessoryAssetTypes.includes(typeId) ||
                        LayeredAssetTypes.includes(typeId));

                if (window.rovalraMultiEquipEnabled && needsHijack) {
                    return customEquipAsset(...args);
                }
                return original.apply(this, args);
            };
            wrappedAddAsset.set(original, wrapped);
            return wrapped;
        };

        const originalDefineProperty = Object.defineProperty;
        Object.defineProperty = function (obj, prop, descriptor) {
            if (prop === 'addAssetToAvatar' && descriptor) {
                if (typeof descriptor.get === 'function') {
                    const originalGet = descriptor.get;
                    descriptor = {
                        ...descriptor,
                        get() {
                            return wrapAddAssetToAvatar(originalGet.call(this));
                        },
                    };
                } else if ('value' in descriptor) {
                    descriptor = {
                        ...descriptor,
                        value: wrapAddAssetToAvatar(descriptor.value),
                    };
                }
            }

            return originalDefineProperty.call(Object, obj, prop, descriptor);
        };
    };

    function hookCanvasFullscreen() {
        if (location.hostname !== CHANNEL_HOST) return;

        const CANVAS_ATTRIBUTE = 'data-rovalra-fullscreen-canvas';
        let redirectedCanvas = null;

        const clearRedirect = () => {
            redirectedCanvas?.removeAttribute(CANVAS_ATTRIBUTE);
            redirectedCanvas = null;
        };

        ['requestFullscreen', 'webkitRequestFullscreen'].forEach((name) => {
            const original = Element.prototype[name];
            if (!original) return;

            HTMLCanvasElement.prototype[name] = function (...args) {
                if (!document.querySelector('.rovalra-overlay')) {
                    return original.apply(this, args);
                }

                clearRedirect();
                redirectedCanvas = this;
                this.setAttribute(CANVAS_ATTRIBUTE, '');

                const result = original.apply(document.documentElement, args);
                result?.catch?.(() => {});
                return result;
            };
        });

        ['fullscreenElement', 'webkitFullscreenElement'].forEach((name) => {
            const descriptor = Object.getOwnPropertyDescriptor(
                Document.prototype,
                name,
            );
            if (!descriptor?.get) return;

            Object.defineProperty(Document.prototype, name, {
                ...descriptor,
                get() {
                    const element = descriptor.get.call(this);
                    return redirectedCanvas && element === this.documentElement
                        ? redirectedCanvas
                        : element;
                },
            });
        });

        ['fullscreenchange', 'webkitfullscreenchange'].forEach((type) =>
            window.addEventListener(
                type,
                () => {
                    if (!document.fullscreenElement) clearRedirect();
                },
                true,
            ),
        );
    }

    function setupPendingGroupsRenderer() {
        const HOST_SELECTOR = '[group-react-groups-list] .groups-list-new';

        function findGroupsListFibers() {
            const host = document.querySelector(HOST_SELECTOR);
            let fiber = getReactFiber(host);
            let listFiber = null;
            let wrapperFiber = null;

            for (let i = 0; fiber && i < 25; i++, fiber = fiber.return) {
                const props = fiber.memoizedProps;
                if (
                    !listFiber &&
                    typeof fiber.type === 'function' &&
                    Array.isArray(props?.groupsList)
                ) {
                    listFiber = fiber;
                } else if (
                    listFiber &&
                    typeof fiber.type === 'function' &&
                    props?.config
                ) {
                    wrapperFiber = fiber;
                    break;
                }
            }

            return listFiber ? { listFiber, wrapperFiber } : null;
        }

        function sanitizePendingGroup(group) {
            const id = Number(group?.id);
            if (!Number.isSafeInteger(id) || id <= 0) return null;

            const name = String(group.name ?? '');
            const slug =
                name
                    .normalize('NFKD')
                    .replace(/[^a-zA-Z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '') || 'unnamed';
            const members = Number(group.members);

            return {
                id,
                name,
                description: String(group.description ?? ''),
                groupUrl: `https://www.roblox.com/communities/${id}/${slug}`,
                groupHasVerifiedBadge: group.groupHasVerifiedBadge === true,
                ownerHasVerifiedBadge: group.ownerHasVerifiedBadge === true,
                hasSocialModules: group.hasSocialModules !== false,
                isOwner: false,
                isPrimary: false,
                members: Number.isFinite(members) && members > 0 ? members : 0,
                role: null,
            };
        }

        function respond(containerId, ok, error) {
            document.dispatchEvent(
                new CustomEvent('rovalra-pending-groups-rendered', {
                    detail: { containerId, ok, error },
                }),
            );
        }

        document.addEventListener('rovalra-render-pending-groups', (e) => {
            const { containerId, groups } = e.detail || {};
            const container =
                containerId && document.getElementById(containerId);
            const React = window.React;
            const ReactDOM = window.ReactDOM;

            if (!container || !React || !ReactDOM?.render) {
                respond(containerId, false, 'react-unavailable');
                return;
            }

            const fibers = findGroupsListFibers();
            if (!fibers) {
                respond(containerId, false, 'component-not-found');
                return;
            }

            try {
                const { listFiber, wrapperFiber } = fibers;
                const listElement = React.createElement(listFiber.type, {
                    ...listFiber.memoizedProps,
                    groupsList: (Array.isArray(groups) ? groups : [])
                        .map(sanitizePendingGroup)
                        .filter(Boolean),
                    currentGroup: null,
                    isLoadingGroups: false,
                    loadFailure: false,
                });

                const tree = wrapperFiber
                    ? React.createElement(
                          wrapperFiber.type,
                          {
                              ...wrapperFiber.memoizedProps,
                              children: undefined,
                          },
                          listElement,
                      )
                    : listElement;

                ReactDOM.render(tree, container, () =>
                    respond(containerId, true),
                );
            } catch (error) {
                respond(containerId, false, String(error?.message || error));
            }
        });

        document.addEventListener('rovalra-unmount-pending-groups', (e) => {
            const container = document.getElementById(e.detail?.containerId);
            if (container && window.ReactDOM?.unmountComponentAtNode) {
                try {
                    window.ReactDOM.unmountComponentAtNode(container);
                } catch (error) {}
            }
        });
    }

    if (location.pathname.includes('/my/avatar')) {
        tryApplyBodyCategories = () => {
            if (!bodyCategoriesEnabled) return false;

            const host =
                document.querySelector('.tab-content.rbx-tab-content') ||
                document.querySelector('#horizontal-tabs');
            let fiber = getReactFiber(host);
            let tabsHook = null;
            let selectedHook = null;
            let avatarMessages = null;

            while (fiber) {
                const messages =
                    fiber.memoizedProps?.value?.messages?.['Feature:Avatar'];
                if (messages) avatarMessages = messages;

                if (!tabsHook) {
                    let hook = fiber.memoizedState;
                    while (hook) {
                        const state = hook.memoizedState;
                        if (hook.queue?.dispatch) {
                            if (
                                Array.isArray(state) &&
                                state[0]?.subCategoryMenu
                            ) {
                                tabsHook = hook;
                            } else if (
                                state &&
                                typeof state === 'object' &&
                                'selectedTab' in state
                            ) {
                                selectedHook = hook;
                            }
                        }
                        hook = hook.next;
                    }
                }

                if (tabsHook && avatarMessages) break;
                fiber = fiber.return;
            }

            if (!tabsHook || !avatarMessages) return false;

            Object.assign(avatarMessages, bodyCategoryLabels);
            const tabs = tabsHook.memoizedState;
            const hasUnmodifiedBodyTab = tabs.some(
                (tab) => tab.name === 'Body' && !('categoryRows' in tab),
            );

            if (hasUnmodifiedBodyTab) {
                handleTabs(
                    tabs,
                    selectedHook?.memoizedState,
                    selectedHook?.queue?.dispatch,
                );
                tabsHook.queue.dispatch([...tabs]);
            }

            return true;
        };

        let attempts = 0;
        const pollForAvatarTabs = () => {
            if (tryApplyBodyCategories() || attempts >= 100) return;
            attempts++;
            setTimeout(pollForAvatarTabs, 100);
        };
        setTimeout(pollForAvatarTabs, 100);
    }

    initializeHooks();
    hookCanvasFullscreen();
    setupPendingGroupsRenderer();

    console.log(
        'RoValra: Privacy Spoofing and Multi-Accessory loaded successfully.',
    );
})();
