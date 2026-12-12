import { observeElement } from '../../core/observer.js';
import { callRobloxApiJson } from '../../core/api.js';
import { createPillToggle } from '../../core/ui/general/pillToggle.js';
import { ts } from '../../core/locale/i18n.js';

const HOST_SELECTOR = '[group-react-groups-list]';
const CONTAINER_ID = 'rovalra-pending-groups-root';
const MEMBER_COUNT_CONCURRENCY = 5;
const TAB_STORAGE_KEY = 'rovalra_communitiesListTab';
const COMMUNITIES_PATH = /^(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/communities(?:\/|$)/i;

let hostEl = null;
let toolbarEl = null;
let pendingContainer = null;
let messageEl = null;
let loadPromise = null;
let rendered = false;
let activeTab = getStoredTab();

function getStoredTab() {
    try {
        return sessionStorage.getItem(TAB_STORAGE_KEY) === 'pending'
            ? 'pending'
            : 'joined';
    } catch {
        return 'joined';
    }
}

function storeTab(tab) {
    try {
        if (tab === 'pending') sessionStorage.setItem(TAB_STORAGE_KEY, tab);
        else sessionStorage.removeItem(TAB_STORAGE_KEY);
    } catch {}
}

export function resetTabOutsideCommunities() {
    if (!COMMUNITIES_PATH.test(window.location.pathname)) {
        activeTab = 'joined';
        storeTab('joined');
    }
}

function slugify(name) {
    const slug = String(name || '')
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || 'unnamed';
}

async function mapWithConcurrency(items, limit, fn) {
    const results = new Array(items.length);
    let index = 0;
    const workers = Array.from(
        { length: Math.min(limit, items.length) },
        async () => {
            while (index < items.length) {
                const i = index++;
                results[i] = await fn(items[i]);
            }
        },
    );
    await Promise.all(workers);
    return results;
}

async function fetchMemberCount(groupId) {
    try {
        const data = await callRobloxApiJson({
            subdomain: 'groups',
            endpoint: `/v1/groups/${groupId}`,
        });
        return typeof data?.memberCount === 'number' ? data.memberCount : 0;
    } catch {
        return 0;
    }
}

function toGroupsListItem(group, memberCount) {
    return {
        id: group.id,
        name: String(group.name ?? ''),
        description: String(group.description ?? ''),
        groupUrl: `https://www.roblox.com/communities/${group.id}/${slugify(group.name)}`,
        groupHasVerifiedBadge: !!group.hasVerifiedBadge,
        ownerHasVerifiedBadge: !!group.owner?.hasVerifiedBadge,
        hasSocialModules: group.hasSocialModules !== false,
        isOwner: false,
        isPrimary: false,
        members: memberCount,
        role: null,
    };
}

async function fetchPendingGroups() {
    const res = await callRobloxApiJson({
        subdomain: 'groups',
        endpoint: '/v1/user/groups/pending',
    });
    const groups = (Array.isArray(res?.data) ? res.data : []).filter(
        (group) => Number.isSafeInteger(group?.id) && group.id > 0,
    );
    const counts = await mapWithConcurrency(
        groups,
        MEMBER_COUNT_CONCURRENCY,
        (group) => fetchMemberCount(group.id),
    );
    return groups.map((group, i) => toGroupsListItem(group, counts[i]));
}

function showMessage(text) {
    if (!messageEl) return;
    messageEl.textContent = text;
    messageEl.style.display = text ? 'block' : 'none';
}

function renderPending(groups) {
    return new Promise((resolve) => {
        const onRendered = (e) => {
            if (e.detail?.containerId !== CONTAINER_ID) return;
            document.removeEventListener(
                'rovalra-pending-groups-rendered',
                onRendered,
            );
            resolve(!!e.detail.ok);
        };
        document.addEventListener(
            'rovalra-pending-groups-rendered',
            onRendered,
        );
        document.dispatchEvent(
            new CustomEvent('rovalra-render-pending-groups', {
                detail: { containerId: CONTAINER_ID, groups },
            }),
        );
    });
}

async function loadPending() {
    if (rendered) return;
    if (loadPromise) return loadPromise;

    showMessage(ts('pendingGroups.loading'));

    loadPromise = (async () => {
        try {
            const groups = await fetchPendingGroups();
            if (groups.length === 0) {
                showMessage(ts('pendingGroups.empty'));
                rendered = true;
                return;
            }

            const ok = await renderPending(groups);
            if (!ok) {
                showMessage(ts('pendingGroups.loadFailed'));
                return;
            }

            showMessage('');
            rendered = true;
        } catch (error) {
            console.error('RoValra: Failed to load pending communities', error);
            showMessage(ts('pendingGroups.loadFailed'));
        } finally {
            loadPromise = null;
        }
    })();

    return loadPromise;
}

function setTab(tab) {
    activeTab = tab;
    storeTab(tab);
    const showPending = tab === 'pending';

    if (hostEl) hostEl.style.display = showPending ? 'none' : '';
    if (pendingContainer) {
        pendingContainer.style.display = showPending ? '' : 'none';
    }

    if (showPending) loadPending();
}

function cleanup() {
    if (pendingContainer) {
        document.dispatchEvent(
            new CustomEvent('rovalra-unmount-pending-groups', {
                detail: { containerId: CONTAINER_ID },
            }),
        );
        pendingContainer.remove();
    }
    toolbarEl?.remove();
    if (hostEl) {
        const parent = hostEl.parentElement;
        if (parent) {
            parent.style.display = '';
            parent.style.flexDirection = '';
            parent.style.height = '';
        }
        hostEl.style.display = '';
        hostEl.style.flex = '';
        hostEl.style.minHeight = '';
    }

    hostEl = null;
    toolbarEl = null;
    pendingContainer = null;
    messageEl = null;
    loadPromise = null;
    rendered = false;
}

function inject(host) {
    if (hostEl === host && document.body.contains(toolbarEl)) return;
    if (hostEl) cleanup();

    hostEl = host;

    const parent = host.parentElement;
    if (parent) {
        parent.style.display = 'flex';
        parent.style.flexDirection = 'column';
        parent.style.height = '100%';
    }
    host.style.flex = '1';
    host.style.minHeight = '0';

    toolbarEl = document.createElement('div');
    toolbarEl.className = 'rovalra-groups-tab-toggle';
    toolbarEl.style.display = 'flex';
    toolbarEl.style.marginBottom = '12px';
    toolbarEl.appendChild(
        createPillToggle({
            options: [
                { text: ts('pendingGroups.joined'), value: 'joined' },
                { text: ts('pendingGroups.pending'), value: 'pending' },
            ],
            initialValue: activeTab,
            onChange: setTab,
        }),
    );

    pendingContainer = document.createElement('div');
    pendingContainer.className =
        'rovalra-pending-groups pending-groups-list pending-join-requests';
    pendingContainer.style.display = 'none';

    messageEl = document.createElement('div');
    messageEl.className = 'text-body-medium content-muted';
    messageEl.style.display = 'none';
    messageEl.style.padding = '8px 0';

    const reactRoot = document.createElement('div');
    reactRoot.id = CONTAINER_ID;
    reactRoot.className = 'group-react-groups-list';

    pendingContainer.append(messageEl, reactRoot);

    host.insertAdjacentElement('beforebegin', toolbarEl);
    host.insertAdjacentElement('afterend', pendingContainer);

    if (activeTab === 'pending') setTab('pending');
}

export async function init() {
    const settings = await chrome.storage.local.get('pendingGroupsTabEnabled');
    if (settings.pendingGroupsTabEnabled === false) return;

    if (init._run) return;
    init._run = true;

    activeTab = getStoredTab();

    observeElement(HOST_SELECTOR, inject, {
        multiple: true,
        onRemove: (host) => {
            if (host === hostEl) cleanup();
        },
    });
}
