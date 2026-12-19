import { getUserIdFromFriendUrl } from '../../../core/idExtractor.js';
import { callRobloxApiJson } from '../../../core/api.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';

let started = false;

async function updateHeading(heading) {
    const tab = window.location.hash.toLowerCase();
    if (tab !== '#!/followers' && tab !== '#!/following') return;
    if (!heading.textContent.includes('500+')) return;

    const userId = await getUserIdFromFriendUrl();
    if (!userId) return;

    const type = tab === '#!/followers' ? 'followers' : 'followings';
    const data = await callRobloxApiJson({
        subdomain: 'friends',
        endpoint: `/v1/users/${userId}/${type}/count`,
    }).catch(() => null);

    if (typeof data?.count !== 'number' || !heading.isConnected) return;

    heading.textContent = heading.textContent.replace('500+', data.count.toLocaleString());
}

export async function init() {
    if (!(await settings.accurateFollowCountsEnabled) || started) return;
    started = true;

    observeElement('#friends-web-app .tab-pane.active .friends-subtitle h2', updateHeading, { multiple: true });
    window.addEventListener('hashchange', () => {
        const heading = document.querySelector('#friends-web-app .tab-pane.active .friends-subtitle h2');
        if (heading) updateHeading(heading);
    });
}
