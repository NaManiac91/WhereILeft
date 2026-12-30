(function (root) {
    'use strict';

    const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:', 'file:']);
    const BOOKMARK_PREFIX = 'bookmark_';

    function calculateProgress(scrollY, maxScroll) {
        if (!Number.isFinite(scrollY) || !Number.isFinite(maxScroll) || maxScroll <= 0) {
            return 0;
        }
        const raw = Math.round((scrollY / maxScroll) * 100);
        return Math.min(100, Math.max(0, raw));
    }

    function isRestorableUrl(rawUrl) {
        if (typeof rawUrl !== 'string' || !rawUrl) {
            return false;
        }
        try {
            const parsed = new URL(rawUrl);
            return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
        } catch {
            return false;
        }
    }

    function normalizeScrollY(value) {
        const num = Number(value);
        return Number.isFinite(num) && num >= 0 ? num : 0;
    }

    function normalizeBookmark(key, item) {
        if (typeof key !== 'string' || !key.startsWith(BOOKMARK_PREFIX)) {
            return null;
        }
        if (!item || typeof item !== 'object' || typeof item.url !== 'string' || !isRestorableUrl(item.url)) {
            return null;
        }
        const parsedTime = Date.parse(item.timestamp);
        const validTimeMs = Number.isFinite(parsedTime) ? parsedTime : 0;
        const hasNumericProgress = typeof item.progress === 'number' && Number.isFinite(item.progress);
        const progress = hasNumericProgress
            ? Math.min(100, Math.max(0, Math.round(item.progress)))
            : calculateProgress(normalizeScrollY(item.scrollY), Number(item.maxScroll));

        return {
            key,
            url: item.url,
            title: typeof item.title === 'string' && item.title.trim() ? item.title : item.url,
            scrollY: normalizeScrollY(item.scrollY),
            maxScroll: Number.isFinite(Number(item.maxScroll)) && Number(item.maxScroll) >= 0 ? Number(item.maxScroll) : 0,
            timestamp: validTimeMs > 0 ? new Date(validTimeMs).toISOString() : '',
            timestampMs: validTimeMs,
            progress
        };
    }

    function filterAndSortBookmarks(items) {
        if (!items || typeof items !== 'object') {
            return [];
        }
        const list = [];
        for (const [key, value] of Object.entries(items)) {
            const normalized = normalizeBookmark(key, value);
            if (normalized) {
                list.push(normalized);
            }
        }
        list.sort((a, b) => b.timestampMs - a.timestampMs);
        return list;
    }

    const api = {
        ALLOWED_URL_PROTOCOLS,
        BOOKMARK_PREFIX,
        calculateProgress,
        isRestorableUrl,
        normalizeScrollY,
        normalizeBookmark,
        filterAndSortBookmarks
    };

    root.WhereILeftHelpers = api;
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
