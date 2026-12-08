import { callRobloxApiJson } from '../../../core/api.js';
import { getPlaceIdFromUrl } from '../../../core/idExtractor.js';
import { t } from '../../../core/locale/i18n.js';
import { observeElement } from '../../../core/observer.js';
import { settings } from '../../../core/settings/getSettings.js';
import { Icon } from '../../../core/ui/buildericon.ts';
import { showConfirmationPrompt } from '../../../core/ui/confirmationPrompt.js';
import { showSystemAlert } from '../../../core/ui/roblox/alert.js';
import { addTooltip } from '../../../core/ui/tooltip.js';

const MATURITY_SELECTOR = '#game-age-recommendation-container';
const ABOUT_SELECTOR = '.game-details-about-tab-container';
const LABEL_CLASS = 'rovalra-ai-disclosure';
const REPORT_CLASS = 'rovalra-ai-report';
const REPORT_CONFIRM_DELAY = 10000;

const disclosureCache = new Map();
const reportedPlaceIds = new Set();
let observersInitialized = false;

function getAiDisclosure(placeId) {
    if (!disclosureCache.has(placeId)) {
        const request = callRobloxApiJson({
            isRovalraApi: true,
            subdomain: 'apis',
            endpoint: `/v1/games/${placeId}/ai/disclosure`,
        })
            .then((data) =>
                data?.status === 'success' ? data.ai_disclosure === true : null,
            )
            .catch((error) => {
                console.warn('RoValra: Failed to fetch AI disclosure', error);
                disclosureCache.delete(placeId);
                return null;
            });
        disclosureCache.set(placeId, request);
    }
    return disclosureCache.get(placeId);
}

async function addDisclosureLabel(maturityContainer) {
    const placeId = getPlaceIdFromUrl();
    if (!placeId || (await getAiDisclosure(placeId)) !== true) return;

    const labelText = await t('aiDisclosure.label');
    const tooltipText = await t('aiDisclosure.tooltip');

    if (
        !maturityContainer.isConnected ||
        maturityContainer.parentElement.querySelector(`.${LABEL_CLASS}`)
    ) {
        return;
    }

    const label = document.createElement('div');
    label.className = LABEL_CLASS;

    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = `${labelText} `;

    const infoIcon = Icon({ icon: 'circle-i', size: 'small' });
    infoIcon.setAttribute('role', 'img');
    infoIcon.setAttribute('aria-label', tooltipText);
    addTooltip(infoIcon, tooltipText, { position: 'top' });

    text.append(infoIcon);
    label.append(text);
    maturityContainer.after(label);
}

async function submitReport(placeId, reportButton) {
    reportButton.disabled = true;

    try {
        const data = await callRobloxApiJson({
            isRovalraApi: true,
            subdomain: 'apis',
            endpoint: `/v1/games/${placeId}/ai/disclosure`,
            method: 'POST',
            body: { ai_disclosure: true },
        });
        if (data?.status !== 'success') {
            const error = new Error('Unexpected response');
            error.response = data;
            throw error;
        }

        reportedPlaceIds.add(placeId);
        reportButton.remove();
        showSystemAlert(
            data.message || (await t('aiDisclosure.report.success')),
            'success',
        );
    } catch (error) {
        console.error('RoValra: Failed to report AI assets', error);
        reportButton.disabled = false;

        const message = error.response?.message || error.response?.error;
        showSystemAlert(
            typeof message === 'string'
                ? message
                : await t('aiDisclosure.report.error'),
            'warning',
        );
    }
}

async function openReportPrompt(placeId, reportButton) {
    const key = 'aiDisclosure.report';
    const [title, confirmText, intro, counts, excluded, certain] =
        await Promise.all([
            t(`${key}.title`),
            t(`${key}.confirm`),
            t(`${key}.intro`),
            t(`${key}.counts`),
            t(`${key}.excluded`),
            t(`${key}.certain`),
        ]);

    showConfirmationPrompt({
        title,
        message: `${intro}<br><br><b>${counts}</b><br><br>${excluded}<br><br><b>${certain}</b>`,
        confirmText,
        confirmType: 'primary-destructive',
        confirmDelay: REPORT_CONFIRM_DELAY,
        onConfirm: () => submitReport(placeId, reportButton),
    });
}

async function addReportButton(aboutContainer) {
    const placeId = getPlaceIdFromUrl();
    if (!placeId || (await getAiDisclosure(placeId)) === true) return;

    const buttonText = await t('aiDisclosure.report.button');

    if (
        !aboutContainer.isConnected ||
        reportedPlaceIds.has(placeId) ||
        aboutContainer.parentElement.querySelector(`.${REPORT_CLASS}`)
    ) {
        return;
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = `${REPORT_CLASS} text-report`;
    button.textContent = buttonText;
    button.addEventListener('click', () => openReportPrompt(placeId, button));

    aboutContainer.before(button);
}

export async function init() {
    if (!(await settings.aiDisclosureEnabled)) return;
    if (observersInitialized) return;
    observersInitialized = true;

    observeElement(MATURITY_SELECTOR, addDisclosureLabel, { multiple: true });
    observeElement(ABOUT_SELECTOR, addReportButton, { multiple: true });
}
