import { observeElement, observeAttributes } from '../../core/observer.js';
import { getUniverseIdFromPlaceId } from '../../core/apis/games.js';
import { getPlaceIdFromUrl } from '../../core/idExtractor.js';
import { settings } from '../../core/settings/getSettings.js';
import { t } from '../../core/locale/i18n.js';
import { createRobuxIcon } from '../../core/ui/robuxIcon.js';
import { fetchAllGamePasses } from './privateGames.js';

const PASS_SELECTOR = [
    '#game-store-v2-container .real-game-pass',
    '#rbx-passes-container > li:not(.rovalra-offsale-pass)',
    '#rovalra-passes-list > li',
].join(', ');

let initialized = false;
let passesRequest = null;

async function getUniverseId() {
    const universeId = Number(
        document.getElementById('game-detail-meta-data')?.dataset.universeId,
    );
    if (universeId > 0) return universeId;

    const placeId = getPlaceIdFromUrl();
    return placeId ? getUniverseIdFromPlaceId(placeId) : null;
}

function whenStoreOpen(list) {
    const tab = list.closest('.tab-pane.store');
    if (!tab || tab.classList.contains('active')) return Promise.resolve();

    return new Promise((resolve) => {
        const watcher = observeAttributes(tab, () => {
            if (!tab.classList.contains('active')) return;
            watcher.disconnect();
            resolve();
        }, ['class']);
    });
}

function sumPrices(passes) {
    return passes.reduce((sum, pass) => sum + (pass.price ?? 0), 0);
}

async function createAmount(key, amount) {
    const item = document.createElement('span');

    const value = document.createElement('span');
    value.className = 'text-robux';
    value.textContent = amount.toLocaleString();

    item.append(await t(key), createRobuxIcon(), value);
    return item;
}

async function addTotal(list) {
    if (list.dataset.passTotalAdded) return;
    list.dataset.passTotalAdded = 'true';

    await whenStoreOpen(list);

    const universeId = await getUniverseId();
    if (!universeId) return;

    let passes;
    try {
        passesRequest ??= fetchAllGamePasses(universeId);
        passes = await passesRequest;
    } catch (e) {
        console.warn('RoValra: Failed to load gamepass total', e);
        return;
    }

    const forSale = passes.filter((pass) => pass.isForSale);
    const total = sumPrices(forSale);
    if (!total) return;

    const left = sumPrices(forSale.filter((pass) => !pass.isOwned));

    const summary = document.createElement('div');
    summary.className = 'rovalra-pass-total';
    summary.append(await createAmount('gamePassTotal.total', total));
    if (left < total) {
        summary.append(await createAmount('gamePassTotal.left', left));
    }

    if (
        !list.isConnected ||
        list.parentElement.querySelector('.rovalra-pass-total')
    ) {
        return;
    }
    list.before(summary);

    const syncVisibility = () => {
        summary.style.display = list.style.display === 'none' ? 'none' : '';
    };
    syncVisibility();
    observeAttributes(list, syncVisibility, ['style']);
}

export async function init() {
    if (initialized) return;
    initialized = true;

    if (!(await settings.gamePassTotalEnabled)) return;

    observeElement(PASS_SELECTOR, (pass) => addTotal(pass.parentElement), {
        multiple: true,
    });
}
