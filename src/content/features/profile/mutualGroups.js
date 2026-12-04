import { getUserIdFromUrl, getGroupIdFromUrl } from '../../core/idExtractor.js';
import { getAuthenticatedUserId } from '../../core/user.js';
import { observeElement, observeAttributes } from '../../core/observer.js';
import { settings } from '../../core/settings/getSettings.js';
import { callRobloxApiJson } from '../../core/api.js';
import { getBatchThumbnails } from '../../core/thumbnail/thumbnails.js';
import { createPill } from '../../core/ui/general/pill.js';
import { t } from '../../core/locale/i18n.js';

const PILL_CLASS = 'rovalra-mutual-groups-pill';
const TAG_CLASS = 'rovalra-mutual-group-tag';
const MAX_PREVIEW_ICONS = 3;

const TILE_LINK_SELECTOR = [
    '.profile-communities [id="collection-carousel-item"] .base-tile a[href*="/communities/"]',
    '.profile-communities [class*="-carouselItem"] .base-tile a[href*="/communities/"]',
].join(', ');

async function getGroupIds(userId) {
    const res = await callRobloxApiJson({
        subdomain: 'groups',
        endpoint: `/v1/users/${userId}/groups/roles?includeLocked=true`,
    });
    return (res?.data || [])
        .map((item) => Number(item.group?.id))
        .filter((id) => id > 0);
}

function createPillContent(thumbnails, label) {
    const content = document.createElement('span');
    content.className = 'rovalra-mutual-groups-content';

    const icons = document.createElement('span');
    icons.className = 'rovalra-mutual-groups-icons';
    thumbnails.forEach((thumb) => {
        if (thumb.state !== 'Completed' || !thumb.imageUrl) return;
        const img = document.createElement('img');
        img.src = thumb.imageUrl;
        img.alt = '';
        icons.appendChild(img);
    });

    const text = document.createElement('span');
    text.textContent = label;

    content.append(icons, text);
    return content;
}

async function initPill(ids) {
    const [thumbnails, label, tooltip] = await Promise.all([
        getBatchThumbnails(ids.slice(0, MAX_PREVIEW_ICONS), 'GroupIcon'),
        t('mutualGroups.pill', { count: ids.length }),
        t('mutualGroups.tooltip'),
    ]);

    const pill = createPill(createPillContent(thumbnails, label), tooltip, {
        isButton: true,
    });
    pill.classList.add(PILL_CLASS);
    pill.addEventListener('click', () => {
        document
            .querySelector('.profile-communities')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    // Same row as Mutual Friends: right after it, otherwise before Last seen.
    const placePill = (header) => {
        const friendsLink = header.querySelector(
            'a[href*="/friends#!/friends"]',
        );
        const row = friendsLink?.parentElement;
        if (!row) return;

        const mutualFriends = row.querySelector('.rovalra-mutual-friends-pill');
        const anchor = mutualFriends
            ? mutualFriends.nextSibling
            : row.querySelector(
                  '.rovalra-last-online-pill, .roseal-user-last-seen-v2',
              );
        if (anchor === pill) return;
        if (pill.parentElement === row && pill.nextSibling === anchor) return;
        row.insertBefore(pill, anchor);
    };

    // The row first renders without links and gets its hrefs once the counts
    // load, and Roblox can re-render it, so both are watched.
    observeElement(
        '.user-profile-header',
        (header) => {
            placePill(header);
            observeAttributes(header, () => placePill(header), ['href'], {
                subtree: true,
            });
        },
        { multiple: true },
    );
    observeElement(
        [
            'a[href*="/friends#!/friends"]',
            '.rovalra-mutual-friends-pill',
            '.rovalra-last-online-pill',
            '.roseal-user-last-seen-v2',
        ]
            .map((selector) => `.user-profile-header ${selector}`)
            .join(', '),
        (node) => placePill(node.closest('.user-profile-header')),
        { multiple: true },
    );
}

async function initTags(mutualIds) {
    const label = await t('mutualGroups.tag');

    observeElement(
        TILE_LINK_SELECTOR,
        (groupLink) => {
            const groupId = Number(
                getGroupIdFromUrl(groupLink.getAttribute('href')),
            );
            if (!mutualIds.has(groupId)) return;

            const metadata = groupLink.querySelector(
                '.base-tile-metadata > div',
            );
            if (!metadata || metadata.querySelector(`.${TAG_CLASS}`)) return;

            const tag = document.createElement('div');
            tag.className = TAG_CLASS;
            tag.textContent = label;
            metadata.appendChild(tag);
        },
        { multiple: true },
    );
}

async function initMutualGroups() {
    if (!(await settings.mutualGroupsEnabled)) return;

    const userId = Number(getUserIdFromUrl());
    if (!userId) return;

    const authedUserId = Number(await getAuthenticatedUserId());
    if (!authedUserId || authedUserId === userId) return;

    const [theirs, mine] = await Promise.all([
        getGroupIds(userId),
        getGroupIds(authedUserId),
    ]);
    const own = new Set(mine);
    const ids = theirs.filter((id) => own.has(id));
    if (ids.length === 0) return;

    await Promise.all([initPill(ids), initTags(new Set(ids))]);
}

export function init() {
    initMutualGroups().catch((error) => {
        console.warn('RoValra: Failed to load mutual communities.', error);
    });
}
