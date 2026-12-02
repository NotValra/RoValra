import { callRobloxApiJson } from '../../core/api.js';
import { t } from '../../core/locale/i18n.js';
import { observeElement } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { fetchUniverseBadges, getUniverseId } from './badgeLayoutToggle.js';

const PROGRESS_CLASS = 'rovalra-badge-progress';
const AWARDED_DATES_BATCH_SIZE = 100;

let initialized = false;

async function getOwnedBadgeCount(userId, badgeIds) {
    let owned = 0;

    for (let i = 0; i < badgeIds.length; i += AWARDED_DATES_BATCH_SIZE) {
        const batch = badgeIds.slice(i, i + AWARDED_DATES_BATCH_SIZE);
        const data = await callRobloxApiJson({
            subdomain: 'badges',
            endpoint: `/v1/users/${userId}/badges/awarded-dates?badgeIds=${batch.join(',')}`,
        });
        owned += (data?.data || []).filter(
            (award) => award?.awardedDate,
        ).length;
    }

    return owned;
}

async function setupBadgeProgress(container) {
    if (container.dataset.rovalraBadgeProgressAdded) return;

    const header = container.querySelector('.container-header');
    if (!header) return;
    container.dataset.rovalraBadgeProgressAdded = 'true';

    try {
        const userId = await getAuthenticatedUserId();
        const universeId =
            document.querySelector('#game-detail-meta-data')?.dataset
                .universeId || (await getUniverseId());
        if (!userId || !universeId) return;

        const badgeIds = (await fetchUniverseBadges(universeId))
            .map((badge) => badge?.id)
            .filter(Boolean);
        if (badgeIds.length === 0) return;

        const owned = await getOwnedBadgeCount(userId, badgeIds);

        const progress = document.createElement('span');
        progress.className = PROGRESS_CLASS;
        progress.textContent = await t('badgeProgress.owned', {
            owned: owned.toLocaleString(),
            total: badgeIds.length.toLocaleString(),
        });

        const title =
            header.querySelector(':scope > h3, :scope > h2') ||
            header.firstElementChild;
        if (title) title.after(progress);
        else header.append(progress);
    } catch (error) {
        console.warn('RoValra: Failed to load badge progress', error);
    }
}

export async function init() {
    if (initialized) return;
    if (!(await settings.badgeProgressEnabled)) return;
    initialized = true;

    observeElement('.game-badges-list', setupBadgeProgress, {
        multiple: true,
    });
}

export default init;
