document.addEventListener('DOMContentLoaded', () => {
    const saveBtn = document.getElementById('saveProgress');
    const clearAllBtn = document.getElementById('clearAll');
    const progressText = document.getElementById('progressText');
    const bookmarksList = document.getElementById('bookmarksList');

    const {
        BOOKMARK_PREFIX,
        calculateProgress,
        isRestorableUrl,
        normalizeScrollY,
        filterAndSortBookmarks
    } = globalThis.WhereILeftHelpers;

    let toastEl = null;
    let toastTimer = null;

    function renderProgress(title, scrollY, progress) {
        progressText.textContent = '';

        const roundedY = Number.isFinite(scrollY) ? Math.round(scrollY) : 0;
        const entries = [
            ['Current Page:', title || 'Untitled'],
            ['Scroll Position:', `${roundedY}px`],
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
        chrome.tabs.sendMessage(currentTab.id, {action: 'getScrollPosition'}, response => {
            if (chrome.runtime.lastError || !response) {
                progressText.textContent = 'Unavailable on this page (try reloading the tab)';
                return;
            }

            const progress = calculateProgress(response.scrollY, response.maxScroll);
            renderProgress(currentTab.title, response.scrollY, progress);
        });
    });

    loadBookmarks();

    saveBtn.addEventListener('click', () => {
        chrome.tabs.query({active: true, currentWindow: true}, tabs => {
            if (chrome.runtime.lastError || !tabs || !tabs[0]) {
                showNotification('Could not access active tab.', 'error');
                return;
            }

            const currentTab = tabs[0];
            if (!isRestorableUrl(currentTab.url)) {
                showNotification('Cannot save progress on this URL.', 'error');
                return;
            }

            chrome.tabs.sendMessage(currentTab.id, {action: 'getScrollPosition'}, response => {
                if (chrome.runtime.lastError || !response) {
                    showNotification('Cannot save progress on this page.', 'error');
                    return;
                }

                const scrollY = normalizeScrollY(response.scrollY);
                const maxScroll = normalizeScrollY(response.maxScroll);
                const bookmark = {
                    url: currentTab.url,
                    title: currentTab.title || currentTab.url,
                    scrollY,
                    maxScroll,
                    timestamp: new Date().toISOString(),
                    progress: calculateProgress(scrollY, maxScroll)
                };

                const key = `${BOOKMARK_PREFIX}${currentTab.url}`;
                chrome.storage.local.set({[key]: bookmark}, () => {
                    if (chrome.runtime.lastError) {
                        showNotification('Could not save bookmark.', 'error');
                        return;
                    }
                    loadBookmarks();
                    showNotification('Progress saved!', 'success');
                });
            });
        });
    });

    clearAllBtn.addEventListener('click', () => {
        if (!confirm('Are you sure you want to clear all bookmarks?')) {
            return;
        }
        chrome.storage.local.get(null, items => {
            if (chrome.runtime.lastError || !items || typeof items !== 'object') {
                showNotification('Could not clear bookmarks.', 'error');
                return;
            }
            const keysToRemove = Object.keys(items).filter(k => k.startsWith(BOOKMARK_PREFIX));
            if (keysToRemove.length === 0) {
                loadBookmarks();
                showNotification('No bookmarks to clear.', 'info');
                return;
            }
            chrome.storage.local.remove(keysToRemove, () => {
                if (chrome.runtime.lastError) {
                    showNotification('Could not clear bookmarks.', 'error');
                    return;
                }
                loadBookmarks();
                showNotification('All bookmarks cleared!', 'success');
            });
        });
    });

    function loadBookmarks() {
        chrome.storage.local.get(null, items => {
            if (chrome.runtime.lastError || !items || typeof items !== 'object') {
                bookmarksList.textContent = '';
                const errEl = document.createElement('div');
                errEl.className = 'no-bookmarks';
                errEl.textContent = 'Could not load bookmarks';
                bookmarksList.appendChild(errEl);
                return;
            }

            const bookmarks = filterAndSortBookmarks(items);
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
                title.textContent = bookmark.title;

                const url = document.createElement('div');
                url.className = 'bookmark-url';
                url.textContent = bookmark.url;

                const progress = document.createElement('div');
                progress.className = 'bookmark-progress';
                const dateText = bookmark.timestamp ? new Date(bookmark.timestamp).toLocaleString() : 'Unknown date';
                progress.textContent = `Progress: ${bookmark.progress}% • ${dateText}`;

                const actions = document.createElement('div');
                actions.style.marginTop = '8px';

                const restoreBtn = document.createElement('button');
                restoreBtn.className = 'button restore-btn';
                restoreBtn.style.fontSize = '10px';
                restoreBtn.style.padding = '4px 8px';
                restoreBtn.textContent = 'Restore';
                restoreBtn.setAttribute('aria-label', `Restore ${bookmark.title}`);
                restoreBtn.addEventListener('click', () => {
                    restoreBookmark(bookmark.url, bookmark.scrollY);
                });

                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'button delete-btn';
                deleteBtn.style.fontSize = '10px';
                deleteBtn.style.padding = '4px 8px';
                deleteBtn.textContent = 'Delete';
                deleteBtn.setAttribute('aria-label', `Delete ${bookmark.title}`);
                deleteBtn.addEventListener('click', () => {
                    deleteBookmark(bookmark.key);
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
            scrollY
        }, response => {
            if (chrome.runtime.lastError || !response || !response.success) {
                showNotification(errorMessage, 'error');
                return;
            }
            showNotification(successMessage, 'success');
        });
    }

    function restoreInNewTab(url, scrollY) {
        if (!isRestorableUrl(url)) {
            showNotification('Unsupported bookmark URL.', 'error');
            return;
        }

        chrome.runtime.sendMessage({action: 'scheduleRestore', url, scrollY}, response => {
            if (chrome.runtime.lastError || !response || !response.success) {
                const msg = (response && response.error) ? response.error : 'Could not open bookmark.';
                showNotification(msg, 'error');
                return;
            }
            if (response.duplicate) {
                showNotification('Restore already in progress...', 'info');
            } else {
                showNotification('Opening page to restore progress...', 'info');
            }
        });
    }

    function restoreBookmark(url, scrollY) {
        chrome.tabs.query({active: true, currentWindow: true}, tabs => {
            if (chrome.runtime.lastError || !tabs || !tabs[0]) {
                showNotification('Could not access active tab.', 'error');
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

    function deleteBookmark(key) {
        chrome.storage.local.remove([key], () => {
            if (chrome.runtime.lastError) {
                showNotification('Could not delete bookmark.', 'error');
                return;
            }
            loadBookmarks();
            showNotification('Bookmark deleted!', 'success');
        });
    }

    function showNotification(message, type = 'success') {
        if (!toastEl) {
            toastEl = document.createElement('div');
            toastEl.setAttribute('role', 'status');
            toastEl.setAttribute('aria-live', 'polite');
            toastEl.style.cssText = [
                'position: fixed',
                'top: 10px',
                'right: 10px',
                'color: white',
                'padding: 10px',
                'border-radius: 4px',
                'font-size: 12px',
                'z-index: 1000',
                'max-width: 260px',
                'box-shadow: 0 2px 6px rgba(0,0,0,0.2)'
            ].join('; ');
            document.body.appendChild(toastEl);
        }

        const colors = {
            success: '#2e7d32',
            error: '#b71c1c',
            info: '#1565c0'
        };
        toastEl.style.backgroundColor = Object.hasOwn(colors, type) ? colors[type] : colors.success;
        toastEl.textContent = message;
        toastEl.style.display = 'block';

        if (toastTimer !== null) {
            clearTimeout(toastTimer);
        }
        toastTimer = setTimeout(() => {
            if (toastEl) {
                toastEl.style.display = 'none';
            }
            toastTimer = null;
        }, 2500);
    }
});
