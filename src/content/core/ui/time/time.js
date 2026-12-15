import { observeElement } from '../../observer.js';
import { addTooltip } from '../tooltip.js';
import { ts } from '../../locale/i18n.js';
const TIME_FORMAT_KEY = 'rovalra_time_format_preference';
let preferredFormat = 'local';
const FORMATS = ['local', '24h', 'relative'];

chrome.storage.local.get([TIME_FORMAT_KEY], (result) => {
    if (result[TIME_FORMAT_KEY] && FORMATS.includes(result[TIME_FORMAT_KEY])) {
        preferredFormat = result[TIME_FORMAT_KEY];
    }
});

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[TIME_FORMAT_KEY]) {
        const newFormat = changes[TIME_FORMAT_KEY].newValue;
        if (FORMATS.includes(newFormat) && newFormat !== preferredFormat) {
            preferredFormat = newFormat;
            document.dispatchEvent(
                new CustomEvent('rovalra-time-format-change', {
                    detail: { format: newFormat },
                }),
            );
        }
    }
});

function formatRelativeTime(date, options = {}) {
    const now = new Date();
    const seconds = Math.floor(Math.abs(now - date) / 1000);
    const isFuture = date > now;
    const suffix = isFuture ? 'FromNow' : 'Ago';
    const round = isFuture ? Math.ceil : Math.floor;

    if (options.relativeDaysOnly && !isFuture) {
        return ts('time.daysAgo', {
            count: Math.floor(seconds / 86400),
        });
    }

    if (seconds < 5) return ts('time.justNow');
    if (seconds < 60) return ts(`time.seconds${suffix}`, { count: seconds });

    const minutes = round(seconds / 60);
    if (minutes < 60) return ts(`time.minutes${suffix}`, { count: minutes });

    const hours = round(seconds / 3600);
    if (hours < 24) return ts(`time.hours${suffix}`, { count: hours });
    const days = round(seconds / 86400);
    if (days < 7) return ts(`time.days${suffix}`, { count: days });

    const weeks = round(seconds / 604800);
    if (weeks < 5) return ts(`time.weeks${suffix}`, { count: weeks });

    const months = round(seconds / (86400 * 30.44));
    if (months < 12) return ts(`time.months${suffix}`, { count: months });

    const years = round(seconds / (86400 * 365.25));
    return ts(`time.years${suffix}`, { count: years });
}

function formatTime(date, format, options = {}) {
    switch (format) {
        case '24h':
            if (options.compact) {
                return date.toLocaleString('en-GB', {
                    ...getCompactDateParts(date, options),
                    hour12: false,
                });
            }
            return date.toLocaleString('en-GB', { hour12: false });
        case 'relative':
            if (options.pastRelativeText && date <= new Date()) {
                return options.pastRelativeText;
            }
            return formatRelativeTime(date, options);
        case 'local':
        default:
            if (options.compact) {
                return date.toLocaleString(undefined, {
                    ...getCompactDateParts(date, options),
                    hour12: true,
                });
            }
            return date.toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
            });
    }
}

function getCompactDateParts(date, options = {}) {
    if (options.timeOnly) return { hour: 'numeric', minute: '2-digit' };
    return {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() === new Date().getFullYear()
            ? {}
            : { year: 'numeric' }),
        hour: 'numeric',
        minute: '2-digit',
    };
}

export function getTooltipText(date, locale = undefined) {
    return date.toLocaleString(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: locale ? undefined : true,
    });
}

observeElement(
    '.rovalra-interactive-timestamp',
    (container) => {
        const date =
            container._rovalraDate ||
            (container.dataset.date ? new Date(container.dataset.date) : null);
        if (!date) return;

        container._rovalraDate = date;
        const options = container._rovalraTimestampOptions || {};

        const timeSpan = container.querySelector('span');
        if (!timeSpan) return;

        let updateInterval = null;
        let currentFormat = FORMATS.includes(options.initialFormat)
            ? options.initialFormat
            : preferredFormat;

        const updateDisplay = (format) => {
            if (updateInterval) clearInterval(updateInterval);
            updateInterval = null;
            timeSpan.textContent = formatTime(date, format, options);
            if (format === 'relative') {
                updateInterval = setInterval(() => {
                    timeSpan.textContent = formatTime(
                        date,
                        'relative',
                        options,
                    );
                }, 60000);
            }
        };

        updateDisplay(currentFormat);

        const handleFormatChange = (e) => {
            const newFormat = e.detail.format;
            if (newFormat !== currentFormat) {
                currentFormat = newFormat;
                updateDisplay(newFormat);
            }
        };
        document.addEventListener(
            'rovalra-time-format-change',
            handleFormatChange,
        );

        const handleClick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const nextIndex =
                (FORMATS.indexOf(preferredFormat) + 1) % FORMATS.length;
            const newFormat = FORMATS[nextIndex];

            preferredFormat = newFormat;
            chrome.storage.local.set({ [TIME_FORMAT_KEY]: newFormat });

            document.dispatchEvent(
                new CustomEvent('rovalra-time-format-change', {
                    detail: { format: newFormat },
                }),
            );
        };

        if (!container._listenersAttached) {
            container._listenersAttached = true;
            container.addEventListener('click', handleClick);
            addTooltip(container, getTooltipText(date));
        }

        container._cleanup = () => {
            if (updateInterval) clearInterval(updateInterval);
            container.removeEventListener('click', handleClick);
            document.removeEventListener(
                'rovalra-time-format-change',
                handleFormatChange,
            );
        };
    },
    { multiple: true, onRemove: (c) => c._cleanup && c._cleanup() },
);

export function createInteractiveTimestamp(dateString, options = {}) {
    const date = new Date(dateString);

    const container = document.createElement('span');
    container.className = 'rovalra-interactive-timestamp';
    container.style.position = 'relative';
    container.style.display = 'inline-block';
    container.style.cursor = 'pointer';
    container._rovalraDate = date;
    container._rovalraTimestampOptions = options;
    container.dataset.date = date.toISOString();

    const initialFormat = FORMATS.includes(options.initialFormat)
        ? options.initialFormat
        : preferredFormat;

    const timeSpan = document.createElement('span');
    timeSpan.style.borderBottom =
        '1px dashed color-mix(in srgb, var(--rovalra-secondary-text-color) 50%, transparent)';
    timeSpan.textContent = formatTime(date, initialFormat, options);

    container.appendChild(timeSpan);
    return container;
}
