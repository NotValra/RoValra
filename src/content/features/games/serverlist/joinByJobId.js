import { observeElement } from '../../../core/observer.js';
import { getPlaceIdFromUrl } from '../../../core/idExtractor.js';
import { launchGame } from '../../../core/utils/launcher.js';
import { settings } from '../../../core/settings/getSettings.js';
import { ts } from '../../../core/locale/i18n.js';
import {
    createButton,
    createFoundationButton,
} from '../../../core/ui/buttons.js';
import { createStyledInput } from '../../../core/ui/catalog/input.js';

const SETTING_NAME = 'joinByJobIdEnabled';
const MASTER_SETTING_NAME = 'ServerlistmodificationsEnabled';

const SECTION_ID = 'rbx-jobid-joiner-rovalra';
const SEPARATOR_CLASS = 'rovalra-jobid-separator';
const INPUT_ID = 'rovalra-jobid-input';
const BUTTON_ID = 'rovalra-jobid-join-btn';
const STATUS_ID = 'rovalra-jobid-status';

const UUID_REGEX =
    /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;

let featureEnabled = false;
let masterEnabled = true;
let enabled = false;

let observersRegistered = false;
let settingListenerRegistered = false;
let storageListenerRegistered = false;
let urlListenerRegistered = false;

function extractJobId(rawInput) {
    if (!rawInput) return null;
    const trimmed = rawInput.trim();
    const match = trimmed.match(UUID_REGEX);
    return match ? match[0] : null;
}

function resolvePlaceId() {
    return (
        getPlaceIdFromUrl() ||
        document.getElementById('game-detail-meta-data')?.dataset?.placeId ||
        document.getElementById('game-detail-meta')?.dataset?.placeId ||
        null
    );
}

function showStatus(statusEl, message, type = 'info') {
    if (!statusEl) return;

    statusEl.textContent = message;
    statusEl.hidden = !message;
    statusEl.className = message
        ? `rovalra-jobid-status rovalra-jobid-status-${type}`
        : 'rovalra-jobid-status';
}

function findServersContainer() {
    const legacy =
        document.querySelector('#roseal-running-game-instances-container') ||
        document.querySelector('#running-game-instances-container');
    if (legacy) {
        return {
            container: legacy,
            isModern: Boolean(
                legacy.querySelector('.flex.flex-col.gap-large.width-full'),
            ),
        };
    }

    const modernContainers = document.querySelectorAll(
        '.flex.flex-col.padding-x-large.width-full',
    );
    for (const candidate of modernContainers) {
        if (candidate.querySelector('.flex.flex-col.gap-large.width-full')) {
            return { container: candidate, isModern: true };
        }
    }

    const fallback = document.querySelector('#game-instances');
    if (fallback) {
        return {
            container: fallback,
            isModern: Boolean(
                fallback.querySelector('.flex.flex-col.gap-large.width-full'),
            ),
        };
    }

    return null;
}

function createInputAndButton(isModern, statusEl) {
    const inputRow = document.createElement('div');
    inputRow.className = isModern
        ? 'flex items-center gap-medium width-full rovalra-jobid-input-row'
        : 'rovalra-jobid-input-row';

    const { container: inputWrapper, input } = createStyledInput({
        id: INPUT_ID,
        label: ts('joinByJobId.inputLabel'),
        placeholder: ' ',
    });
    if (isModern) {
        inputWrapper.classList.add(
            'grow-1',
            'min-width-0',
            'rovalra-jobid-input-wrapper',
        );
    } else {
        inputWrapper.classList.add('rovalra-jobid-input-wrapper');
    }

    const joinBtn = isModern
        ? createFoundationButton(ts('joinByJobId.joinButton'), {
              id: BUTTON_ID,
              variant: 'soft-emphasis',
              size: 'large',
              classList: ['width-full', 'rovalra-jobid-join-btn'],
          })
        : createButton(ts('joinByJobId.joinButton'), 'primary', {
              id: BUTTON_ID,
              classList: ['rovalra-jobid-join-btn'],
          });

    const handleJoin = () => {
        const placeId = resolvePlaceId();
        if (!placeId) {
            showStatus(statusEl, ts('joinByJobId.missingPlaceId'), 'error');
            return;
        }

        const rawValue = input.value;
        if (!rawValue.trim()) {
            showStatus(statusEl, ts('joinByJobId.emptyJobId'), 'error');
            return;
        }

        const jobId = extractJobId(rawValue);
        if (!jobId) {
            showStatus(statusEl, ts('joinByJobId.invalidJobId'), 'error');
            return;
        }

        input.value = jobId;
        input.dispatchEvent(new Event('input', { bubbles: true }));

        showStatus(
            statusEl,
            ts('joinByJobId.launching', { shortId: jobId.slice(0, 8) }),
            'success',
        );
        launchGame(placeId, jobId);
    };

    joinBtn.addEventListener('click', handleJoin);

    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    });

    input.addEventListener('input', (event) => {
        if (event.isTrusted) {
            showStatus(statusEl, '', 'info');
        }
    });

    if (isModern) {
        const buttonWrapper = document.createElement('div');
        buttonWrapper.className =
            'grow-0 shrink-0 basis-auto width-[140px] large:width-[200px] rovalra-jobid-btn-wrapper';
        buttonWrapper.appendChild(joinBtn);
        inputRow.append(inputWrapper, buttonWrapper);
    } else {
        inputRow.append(inputWrapper, joinBtn);
    }
    return inputRow;
}

function createStatusElement() {
    const statusEl = document.createElement('div');
    statusEl.id = STATUS_ID;
    statusEl.className = 'rovalra-jobid-status';
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusEl.hidden = true;
    return statusEl;
}

function buildModernSection() {
    const section = document.createElement('div');
    section.id = SECTION_ID;
    section.className =
        'flex flex-col gap-medium width-full rovalra-jobid-section rovalra-jobid-modern';

    const header = document.createElement('div');
    header.className = 'flex flex-col gap-xsmall rovalra-jobid-header';

    const heading = document.createElement('h3');
    heading.className = 'text-heading-small content-emphasis padding-none';
    heading.textContent = ts('joinByJobId.title');

    const description = document.createElement('span');
    description.className = 'text-body-medium content-muted';
    description.textContent = ts('joinByJobId.description');

    header.append(heading, description);

    const controls = document.createElement('div');
    controls.className = 'flex flex-col gap-xsmall rovalra-jobid-controls';

    const statusEl = createStatusElement();
    const inputRow = createInputAndButton(true, statusEl);
    controls.append(inputRow, statusEl);

    section.append(header, controls);

    const separator = document.createElement('div');
    separator.className = `margin-y-large ${SEPARATOR_CLASS}`;

    const separatorLine = document.createElement('div');
    separatorLine.setAttribute('role', 'separator');
    separatorLine.setAttribute('data-orientation', 'horizontal');
    separatorLine.setAttribute('aria-orientation', 'horizontal');
    separatorLine.className =
        'rovalra-jobid-separator-line stroke-default self-stretch';
    separatorLine.style.borderStyle = 'solid';
    separatorLine.style.borderWidth = '1px 0 0 0';
    separatorLine.style.height = '0px';
    separator.appendChild(separatorLine);

    return { section, separator };
}

function buildLegacySection() {
    const section = document.createElement('div');
    section.id = SECTION_ID;
    section.className =
        'server-list-section rovalra-jobid-section rovalra-jobid-legacy';

    const header = document.createElement('div');
    header.className = 'container-header';

    const headerInner = document.createElement('div');
    headerInner.className = 'server-list-container-header';

    const heading = document.createElement('h2');
    heading.className = 'server-list-header';
    heading.textContent = ts('joinByJobId.title');

    headerInner.appendChild(heading);
    header.appendChild(headerInner);

    const card = document.createElement('div');
    card.className = 'section-content rovalra-jobid-card';

    const statusEl = createStatusElement();
    const inputRow = createInputAndButton(false, statusEl);
    card.append(inputRow, statusEl);

    section.append(header, card);

    return { section, separator: null };
}

function removeUi() {
    document.getElementById(SECTION_ID)?.remove();
    document
        .querySelectorAll(`.${SEPARATOR_CLASS}`)
        .forEach((el) => el.remove());
}

function inject() {
    if (!enabled) return;

    const match = findServersContainer();
    if (!match) return;

    const { container, isModern } = match;
    const existing = document.getElementById(SECTION_ID);
    if (existing) {
        const isExistingModern = existing.classList.contains(
            'rovalra-jobid-modern',
        );
        if (container.contains(existing) && isExistingModern === isModern) {
            return;
        }
        removeUi();
    }

    const { section, separator } = isModern
        ? buildModernSection()
        : buildLegacySection();

    if (separator) {
        container.prepend(section, separator);
    } else {
        container.prepend(section);
    }
}

function refreshEnabledState() {
    enabled = featureEnabled && masterEnabled;

    if (!enabled) {
        removeUi();
        return;
    }

    inject();
}

function registerObservers() {
    if (observersRegistered) return;
    observersRegistered = true;

    observeElement(
        '#roseal-running-game-instances-container, #running-game-instances-container, #game-instances, .flex.flex-col.padding-x-large.width-full',
        () => {
            if (enabled) inject();
        },
        { multiple: true },
    );

    observeElement(
        '.flex.flex-col.gap-large.width-full',
        () => {
            if (enabled) inject();
        },
        { multiple: true },
    );

    observeElement(`#${SECTION_ID}`, () => {}, {
        onRemove: () => {
            if (!enabled) return;
            setTimeout(() => {
                if (enabled && !document.getElementById(SECTION_ID)) {
                    inject();
                }
            }, 150);
        },
    });
}

function registerSettingListener() {
    if (settingListenerRegistered) return;
    settingListenerRegistered = true;

    document.addEventListener('rovalra:settingSaved', (event) => {
        const name = event.detail?.name;
        const value = event.detail?.value;

        if (name === SETTING_NAME) {
            featureEnabled = value === true;
            refreshEnabledState();
        }

        if (name === MASTER_SETTING_NAME) {
            masterEnabled = value !== false;
            refreshEnabledState();
        }
    });
}

function registerStorageListener() {
    if (storageListenerRegistered) return;
    storageListenerRegistered = true;

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;

        if (changes[SETTING_NAME]) {
            featureEnabled = changes[SETTING_NAME].newValue === true;
            refreshEnabledState();
        }

        if (changes[MASTER_SETTING_NAME]) {
            masterEnabled = changes[MASTER_SETTING_NAME].newValue !== false;
            refreshEnabledState();
        }
    });
}

function registerUrlListener() {
    if (urlListenerRegistered) return;
    urlListenerRegistered = true;

    window.addEventListener('rovalra:urlChanged', () => {
        const input = document.getElementById(INPUT_ID);
        if (input) {
            input.value = '';
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const statusEl = document.getElementById(STATUS_ID);
        showStatus(statusEl, '', 'info');
    });
}

export async function init() {
    registerObservers();
    registerSettingListener();
    registerStorageListener();
    registerUrlListener();

    featureEnabled = (await settings[SETTING_NAME]) === true;
    masterEnabled = (await settings[MASTER_SETTING_NAME]) !== false;

    refreshEnabledState();
}
