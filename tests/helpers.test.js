'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    calculateProgress,
    isRestorableUrl,
    normalizeScrollY,
    normalizeBookmark,
    filterAndSortBookmarks
} = require('../src/shared/helpers.js');

test('calculateProgress clamps and handles invalid/zero maxScroll', () => {
    assert.equal(calculateProgress(500, 1000), 50);
    assert.equal(calculateProgress(1500, 1000), 100);
    assert.equal(calculateProgress(-10, 1000), 0);
    assert.equal(calculateProgress(1, 0), 0);
    assert.equal(calculateProgress(NaN, 1000), 0);
    assert.equal(calculateProgress(500, Infinity), 0);
});

test('isRestorableUrl allows only http, https, and file', () => {
    assert.equal(isRestorableUrl('https://example.com/article'), true);
    assert.equal(isRestorableUrl('http://localhost:8000/page'), true);
    assert.equal(isRestorableUrl('file:///home/user/book.html'), true);
    assert.equal(isRestorableUrl('javascript:alert(1)'), false);
    assert.equal(isRestorableUrl('data:text/html,hi'), false);
    assert.equal(isRestorableUrl('about:blank'), false);
    assert.equal(isRestorableUrl(''), false);
    assert.equal(isRestorableUrl(null), false);
});

test('normalizeScrollY guards non-finite and negative inputs', () => {
    assert.equal(normalizeScrollY(42.5), 42.5);
    assert.equal(normalizeScrollY(-5), 0);
    assert.equal(normalizeScrollY('abc'), 0);
    assert.equal(normalizeScrollY(Infinity), 0);
});

test('filterAndSortBookmarks keeps only valid bookmark_* keys sorted newest first', () => {
    const items = {
        'autosave_https://example.com': {
            url: 'https://example.com',
            scrollY: 100,
            maxScroll: 1000,
            timestamp: '2026-01-03T00:00:00.000Z'
        },
        'bookmark_bad_proto': {
            url: 'javascript:alert(1)',
            scrollY: 10,
            maxScroll: 100
        },
        'bookmark_https://older.example': {
            url: 'https://older.example',
            title: 'Older',
            scrollY: 200,
            maxScroll: 1000,
            timestamp: '2026-01-01T00:00:00.000Z',
            progress: 20
        },
        'bookmark_https://newer.example': {
            url: 'https://newer.example',
            title: 'Newer',
            scrollY: 800,
            maxScroll: 1000,
            timestamp: '2026-01-02T00:00:00.000Z',
            progress: 80
        },
        'bookmark_bad_date': {
            url: 'https://nodate.example',
            scrollY: 100,
            maxScroll: 1000,
            timestamp: 'not-a-date',
            progress: 10
        }
    };

    const result = filterAndSortBookmarks(items);
    assert.equal(result.length, 3);
    assert.deepEqual(result.map(b => b.url), [
        'https://newer.example',
        'https://older.example',
        'https://nodate.example'
    ]);
    assert.equal(result[2].timestamp, '');
    assert.equal(normalizeBookmark('settings_theme', {url: 'https://x.com'}), null);

    const nullProgress = normalizeBookmark('bookmark_https://a.example', {
        url: 'https://a.example',
        scrollY: 250,
        maxScroll: 1000,
        progress: null
    });
    assert.equal(nullProgress.progress, 25);

    const emptyProgress = normalizeBookmark('bookmark_https://b.example', {
        url: 'https://b.example',
        scrollY: 500,
        maxScroll: 1000,
        progress: ''
    });
    assert.equal(emptyProgress.progress, 50);
});
