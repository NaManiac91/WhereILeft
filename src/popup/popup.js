document.addEventListener('DOMContentLoaded', () => {
    const saveBtn = document.getElementById('saveProgress');
    const clearAllBtn = document.getElementById('clearAll');
    const progressText = document.getElementById('progressText');
    const bookmarksList = document.getElementById('bookmarksList');

    const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:', 'file:']);
    const RESTORE_TIMEOUT_MS = 30000;

    function calculateProgress(scrollY, maxScroll) {
        const raw = Math.round((scrollY / (maxScroll || 1)) * 100);
        return Math.min(100, Math.max(0, raw));
    }

    function isRestorableUrl(rawUrl) {
        try {
            const parsed = new URL(rawUrl);
            return ALLOWED_URL_PROTOCOLS.has(parsed.protocol);
        } catch {
            return false;
        }
    }

    function renderProgress(title, scrollY, progress) {
        progressText.textContent = '';

        const entries = [
            ['Current Page:', title || 'Untitled'],
            ['Scroll Position:', `${scrollY}px`],
            ['Progress:', `${progress}%`]
        ];

        entries.forEach(([label, value], index) => {
            const strong = document.createElement('strong');
            strong.textContent = label;
            progressText.appendChild(strong);
            progressText.appendChild(document.createTextNode(` ${value}`));
            if (index < entries.length - 1) {
                progressText.appendChild(document.createElement('br'));
            }
        });
    }

    // Get current tab info and update UI
    chrome.tabs.query({active: true, currentWindow: true}, tabs => {
        if (chrome.runtime.lastError || !tabs || !tabs[0]) {
            progressText.textContent = 'Unavailable on this page';
            return;
        }

        const currentTab = tabs[0];

        // Get current scroll position
        chrome.tabs.sendMessage(currentTab.id, {action: 'getScrollPosition'}, response => {
            if (chrome.runtime.lastError || !response) {
                progressText.textContent = 'Unavailable on this page (try reloading the tab)';
                return;
            }

            const progress = calculateProgress(response.scrollY, response.maxScroll);
            renderProgress(currentTab.title, response.scrollY, progress);
        });
    });

    // Load and display saved bookmarks
    loadBookmarks();

    // Save progress
    saveBtn.addEventListener('click', () => {
        chrome.tabs.query({active: true, currentWindow: true}, tabs => {
            if (chrome.runtime.lastError || !tabs || !tabs[0]) {
                showNotification('Could not access active tab.');
                return;
            }

            const currentTab = tabs[0];

            chrome.tabs.sendMessage(currentTab.id, {action: 'getScrollPosition'}, response => {
                if (chrome.runtime.lastError || !response) {
                    showNotification('Cannot save progress on this page.');
                    return;
                }

                const bookmark = {
                    url: currentTab.url,
                    title: currentTab.title,
                    scrollY: response.scrollY,
                    maxScroll: response.maxScroll,
                    timestamp: new Date().toISOString(),
                    progress: calculateProgress(response.scrollY, response.maxScroll)
                };

                // Save to storage
                const key = `bookmark_${currentTab.url}`;
                chrome.storage.local.set({[key]: bookmark}, () => {
                    if (chrome.runtime.lastError) {
                        showNotification('Could not save bookmark.');
                        return;
                    }
                    loadBookmarks();
                    showNotification('Progress saved!');
                });
            });
        });
    });

    // Clear all bookmarks
    clearAllBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear all bookmarks?')) {
            chrome.storage.local.clear(() => {
                loadBookmarks();
                showNotification('All bookmarks cleared!');
            });
        }
    });

    function loadBookmarks() {
        chrome.storage.local.get(null, items => {
            const bookmarks = Object.values(items).filter(item => item && typeof item === 'object' && item.url);
            bookmarks.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

            bookmarksList.textContent = '';

            if (bookmarks.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'no-bookmarks';
                empty.textContent = 'No saved bookmarks';
                bookmarksList.appendChild(empty);
                return;
            }

            bookmarks.forEach(bookmark => {
                const item = document.createElement('div');
                item.className = 'bookmark-item';

                const title = document.createElement('div');
                title.className = 'bookmark-title';
                title.textContent = bookmark.title || bookmark.url;

                const url = document.createElement('div');
                url.className = 'bookmark-url';
                url.textContent = bookmark.url;

                const progress = document.createElement('div');
                progress.className = 'bookmark-progress';
                progress.textContent = `Progress: ${bookmark.progress}% • ${new Date(bookmark.timestamp).toLocaleString()}`;

                const actions = document.createElement('div');
                actions.style.marginTop = '8px';

                const targetScrollY = Number.isFinite(Number(bookmark.scrollY))
                    ? Math.max(0, Number(bookmark.scrollY))
                    : 0;

                const restoreBtn = document.createElement('button');
                restoreBtn.className = 'button restore-btn';
                restoreBtn.style.fontSize = '10px';
                restoreBtn.style.padding = '4px 8px';
                restoreBtn.textContent = 'Restore';
                restoreBtn.addEventListener('click', () => {
                    restoreBookmark(bookmark.url, targetScrollY);
                });

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'button delete-btn';
                deleteBtn.style.fontSize = '10px';
                deleteBtn.style.padding = '4px 8px';
                deleteBtn.textContent = 'Delete';
                deleteBtn.addEventListener('click', () => {
                    deleteBookmark(bookmark.url);
                });

                actions.append(restoreBtn, deleteBtn);
                item.append(title, url, progress, actions);
                bookmarksList.appendChild(item);
            });
        });
    }

    function sendScrollMessage(tabId, scrollY, successMessage, errorMessage) {
        chrome.tabs.sendMessage(tabId, {
            action: 'scrollToPosition',
            scrollY: scrollY
        }, () => {
            if (chrome.runtime.lastError) {
                showNotification(errorMessage);
                return;
            }
            showNotification(successMessage);
        });
    }

    function restoreInNewTab(url, scrollY) {
        if (!isRestorableUrl(url)) {
            showNotification('Unsupported bookmark URL.');
            return;
        }

        chrome.tabs.create({url: url, active: false}, newTab => {
            if (chrome.runtime.lastError || !newTab || typeof newTab.id !== 'number') {
                showNotification('Could not open bookmark.');
                return;
            }

            const targetTabId = newTab.id;
            let finished = false;
            let timeoutId = null;

            const cleanup = () => {
                if (finished) {
                    return;
                }
                finished = true;
                chrome.tabs.onUpdated.removeListener(handleUpdated);
                chrome.tabs.onRemoved.removeListener(handleRemoved);
                if (timeoutId !== null) {
                    clearTimeout(timeoutId);
                    timeoutId = null;
                }
            };

            const handleUpdated = (tabId, changeInfo, tab) => {
                if (tabId !== targetTabId || changeInfo.status !== 'complete') {
                    return;
                }
                if (tab && tab.url === 'about:blank' && url !== 'about:blank') {
                    return;
                }
                cleanup();
                sendScrollMessage(
                    targetTabId,
                    scrollY,
                    'Progress restored in new tab!',
                    'Could not restore progress on the new tab.'
                );
            };

            const handleRemoved = tabId => {
                if (tabId === targetTabId) {
                    cleanup();
                }
            };

            chrome.tabs.onUpdated.addListener(handleUpdated);
            chrome.tabs.onRemoved.addListener(handleRemoved);
            timeoutId = setTimeout(cleanup, RESTORE_TIMEOUT_MS);

            showNotification('Opening page to restore progress...');
        });
    }

    function restoreBookmark(url, scrollY) {
        chrome.tabs.query({active: true, currentWindow: true}, tabs => {
            if (chrome.runtime.lastError || !tabs || !tabs[0]) {
                showNotification('Could not access active tab.');
                return;
            }

            const currentTab = tabs[0];
            if (currentTab.url === url) {
                sendScrollMessage(
                    currentTab.id,
                    scrollY,
                    'Progress restored!',
                    'Could not restore progress on this page.'
                );
            } else {
                restoreInNewTab(url, scrollY);
            }
        });
    }

    function deleteBookmark(url) {
        const key = `bookmark_${url}`;
        chrome.storage.local.remove([key], () => {
            loadBookmarks();
            showNotification('Bookmark deleted!');
        });
    }

    function showNotification(message) {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 10px;
            right: 10px;
            background-color: #4CAF50;
            color: white;
            padding: 10px;
            border-radius: 4px;
            font-size: 12px;
            z-index: 1000;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.remove();
        }, 2000);
    }
});