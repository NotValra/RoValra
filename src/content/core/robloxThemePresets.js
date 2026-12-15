import { callRobloxApiJson } from './api.js';
import { get as getCache, set as setCache } from './storage/cacheHandler.js';

const CACHE_SECTION = 'robloxThemePresets';
const CACHE_KEY = 'accountThemeOptions';
const DEFAULT_THEME_OPTION = 'Default';
const THEME_OPTION_PATTERN = /^[A-Za-z0-9]{1,40}$/;

let presets = [];
let presetsRequest = null;

function getOptionValues(options) {
    if (!Array.isArray(options)) return [];
    const values = options
        .map((entry) =>
            typeof entry === 'string' ? entry : entry?.option?.optionValue,
        )
        .filter(
            (value) =>
                typeof value === 'string' &&
                THEME_OPTION_PATTERN.test(value) &&
                value !== DEFAULT_THEME_OPTION,
        );
    return [...new Set(values)];
}

function toPreset(optionValue) {
    return {
        label: optionValue.replace(/([a-z])([A-Z0-9])/g, '$1 $2'),
        value: optionValue
            .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
            .replace(/([A-Za-z])([0-9])/g, '$1-$2')
            .toLowerCase(),
    };
}

async function fetchOptionValues() {
    const cached = getOptionValues(
        await getCache(CACHE_SECTION, CACHE_KEY, 'local'),
    );
    if (cached.length) return cached;

    const data = await callRobloxApiJson({
        subdomain: 'apis',
        endpoint:
            '/user-settings-api/v2/user-settings/settings-and-options-subset?requestedUserSettings=accountTheme',
        method: 'GET',
    });
    const values = getOptionValues(data?.accountTheme?.options);
    if (values.length)
        await setCache(CACHE_SECTION, CACHE_KEY, values, 'local');
    return values;
}

export function getRobloxThemePresets() {
    return presets;
}

export function loadRobloxThemePresets() {
    presetsRequest ??= fetchOptionValues()
        .then((values) => {
            presets = values.map(toPreset);
            return presets;
        })
        .catch((error) => {
            presetsRequest = null;
            throw error;
        });
    return presetsRequest;
}
