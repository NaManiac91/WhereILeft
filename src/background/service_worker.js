importScripts('../shared/helpers.js');

const {isRestorableUrl, normalizeScrollY} = globalThis.WhereILeftHelpers;
const PENDING_PREFIX = 'pendingRestore_';
const RESTORE_TIMEOUT_MS = 30000;

const inFlightDeliveries = new Set();
const creatingUrls = new Set();

function pendingKey(tabId) {
    return `${PENDING_PREFIX}${tabId}`;
}

function hasSessionStorage() {
    return Boolean(chrome.storage && chrome.storage.session);
}

async function getPendingRestore(tabId) {
    if (!hasSessionStorage()) {
        return null;
    }
    const key = pendingKey(tabId);
    const data = await chrome.storage.session.get(key);
    const entry = data && data[key];
    if (!entry || typeof entry !== 'object' || typeof entry.createdAt !== 'number') {
        return null;
    }
    if (Date.now() - entry.createdAt > RESTORE_TIMEOUT_MS) {
        await chrome.storage.session.remove(key);
        return null;
    }
    return entry;
}

async function hasPendingUrl(url) {
    if (!hasSessionStorage()) {
        return false;
    }
    const all = await chrome.storage.session.get(null);
    if (!all || typeof all !== 'object') {
        return false;
    }
    const now = Date.now();
    const expiredKeys = [];
    let found = false;
    for (const [key, entry] of Object.entries(all)) {
        if (!key.startsWith(PENDING_PREFIX)) {
            continue;
        }
        if (!entry || typeof entry !== 'object' || typeof entry.createdAt !== 'number' || now - entry.createdAt > RESTORE_TIMEOUT_MS) {
            expiredKeys.push(key);
            continue;
        }
        if (entry.url === url) {
            found = true;
        }
    }
    if (expiredKeys.length > 0) {
        await chrome.storage.session.remove(expiredKeys);
    }
    return found;
}

function urlsMatchIgnoringHash(a, b) {
    try {
        const ua = new URL(a);
        const ub = new URL(b);
        return ua.origin === ub.origin && ua.pathname === ub.pathname && ua.search === ub.search;
    } catch {
        return false;
    }
}

async function deliverScrollOnce(tabId, expectedUrl, attemptsLeft = 3) {
    if (inFlightDeliveries.has(tabId)) {
        return false;
    }
    inFlightDeliveries.add(tabId);
    try {
        for (let attempt = 0; attempt < attemptsLeft; attempt++) {
            const entry = await getPendingRestore(tabId);
            if (!entry) {
                return false;
            }
            if (expectedUrl && !urlsMatchIgnoringHash(expectedUrl, entry.url)) {
                return false;
            }
            try {
                const res = await chrome.tabs.sendMessage(tabId, {
                    action: 'scrollToPosition',
                    scrollY: entry.scrollY
                });
                if (res && res.success) {
                    await chrome.storage.session.remove(pendingKey(tabId));
                    return true;
                }
            } catch {
                // Retry briefly while content script finishes mounting.
            }
            if (attempt + 1 < attemptsLeft) {
                await new Promise(resolve => setTimeout(resolve, 250));
            }
        }
        return false;
    } finally {
        inFlightDeliveries.delete(tabId);
    }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !request || typeof request !== 'object') {
        return false;
    }

    if (request.action === 'scheduleRestore') {
        const url = request.url;
        const scrollY = normalizeScrollY(request.scrollY);
        if (!isRestorableUrl(url)) {
            sendResponse({success: false, error: 'Unsupported bookmark URL.'});
            return false;
        }
        if (!hasSessionStorage()) {
            sendResponse({success: false, error: 'Session storage is unavailable in this browser.'});
            return false;
        }

        if (creatingUrls.has(url)) {
            sendResponse({success: true, duplicate: true});
            return false;
        }
        creatingUrls.add(url);

        (async () => {
            try {
                if (await hasPendingUrl(url)) {
                    sendResponse({success: true, duplicate: true});
                    return;
                }
                const newTab = await chrome.tabs.create({url, active: false});
                if (!newTab || typeof newTab.id !== 'number') {
                    sendResponse({success: false, error: 'Could not open bookmark.'});
                    return;
                }

                await chrome.storage.session.set({
                    [pendingKey(newTab.id)]: {
                        url,
                        scrollY,
                        createdAt: Date.now()
                    }
                });

                if (newTab.status === 'complete') {
                    await deliverScrollOnce(newTab.id, url, 2);
                }

                sendResponse({success: true, tabId: newTab.id});
            } catch {
                sendResponse({success: false, error: 'Could not open bookmark.'});
            } finally {
                creatingUrls.delete(url);
            }
        })().catch(() => {
            creatingUrls.delete(url);
            sendResponse({success: false, error: 'Could not open bookmark.'});
        });
        return true;
    }

    if (request.action === 'contentReady') {
        const tabId = sender.tab && sender.tab.id;
        if (sender.frameId !== 0 || typeof tabId !== 'number') {
            return false;
        }
        const loadedUrl = typeof sender.url === 'string' && sender.url ? sender.url : request.url;
        if (!isRestorableUrl(loadedUrl)) {
            return false;
        }

        (async () => {
            await deliverScrollOnce(tabId, loadedUrl, 2);
        })().catch(() => {});
        return false;
    }

    return false;
});

chrome.tabs.onRemoved.addListener(tabId => {
    if (!hasSessionStorage()) {
        return;
    }
    chrome.storage.session.remove(pendingKey(tabId)).catch(() => {});
});
