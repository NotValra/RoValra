import { t } from '../../core/locale/i18n.js';
import { settings } from '../../core/settings/getSettings.js';

export async function init() {
    if (!window.location.pathname.includes('/my/avatar')) return;

    const enabled = Boolean(await settings.bodyCategoriesEnabled);
    const labels = enabled
        ? {
              'RoSeal:Eyebrows': await t('avatar.bodyCategories.eyebrows'),
              'RoSeal:Eyelashes': await t('avatar.bodyCategories.eyelashes'),
              'RoSeal:MoodAnimation': await t('avatar.bodyCategories.moodAnimation',),
              'RoSeal:DynamicHeads': await t('avatar.bodyCategories.dynamicHeads',),
              'RoSeal:Body': await t('avatar.bodyCategories.body'),
              'RoSeal:BodyParts': await t('avatar.bodyCategories.bodyParts'),
              'RoSeal:Head': await t('avatar.bodyCategories.head'),
          }
        : {};

    document.dispatchEvent(
        new CustomEvent('rovalra-avatar-body-categories', {detail: {enabled, labels},}),
    );
}
