// Content script that runs on all supported pages.
const INDICATOR_ID = 'whereileft-scroll-indicator';
let activeVisibilityHandler = null;
let activeRemovalTimer = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !request || typeof request !== 'object') {
        return false;
    }

    if (request.action === 'getScrollPosition') {
        const scrollY = Number.isFinite(window.scrollY) && window.scrollY >= 0 ? window.scrollY : 0;
        const bodyHeight = document.body ? document.body.scrollHeight : 0;
        const docHeight = document.documentElement ? document.documentElement.scrollHeight : 0;
        const documentHeight = Math.max(bodyHeight, docHeight);
        const maxScroll = Math.max(documentHeight - window.innerHeight, 0);

        sendResponse({
            scrollY,
            maxScroll,
            windowHeight: window.innerHeight,
            documentHeight
        });
        return false;
    }

    if (request.action === 'scrollToPosition') {
        const targetY = request.scrollY;
        if (typeof targetY !== 'number' || !Number.isFinite(targetY) || targetY < 0) {
            sendResponse({success: false, error: 'Invalid scrollY value'});
            return false;
        }

        window.scrollTo({
            top: targetY,
            behavior: 'smooth'
        });

        showScrollIndicator(targetY);
        sendResponse({success: true});
        return false;
    }

    return false;
});

function showScrollIndicator(targetPosition) {
    const mount = document.body || document.documentElement;
    if (!mount) {
        return;
    }

    const existing = document.getElementById(INDICATOR_ID);
    if (existing) {
        existing.remove();
    }
    if (activeVisibilityHandler) {
        document.removeEventListener('visibilitychange', activeVisibilityHandler);
        activeVisibilityHandler = null;
    }
    if (activeRemovalTimer !== null) {
        clearTimeout(activeRemovalTimer);
        activeRemovalTimer = null;
    }

    const indicator = document.createElement('div');
    indicator.id = INDICATOR_ID;
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-live', 'polite');
    indicator.style.cssText = [
        'position: fixed',
        'top: 50%',
        'left: 50%',
        'transform: translate(-50%, -50%)',
        'background-color: #2e7d32',
        'color: white',
        'padding: 10px 20px',
        'border-radius: 4px',
        'font-size: 14px',
        'font-family: Arial, sans-serif',
        'z-index: 10000',
        'pointer-events: none',
        'box-shadow: 0 2px 10px rgba(0,0,0,0.3)'
    ].join('; ');
    indicator.textContent = `Restored to position: ${Math.round(targetPosition)}px`;
    mount.appendChild(indicator);

    const scheduleRemoval = () => {
        activeRemovalTimer = setTimeout(() => {
            if (indicator.isConnected) {
                indicator.remove();
            }
            activeRemovalTimer = null;
        }, 3000);
    };

    if (document.visibilityState === 'visible') {
        scheduleRemoval();
    } else {
        activeVisibilityHandler = () => {
            if (document.visibilityState === 'visible') {
                document.removeEventListener('visibilitychange', activeVisibilityHandler);
                activeVisibilityHandler = null;
                scheduleRemoval();
            }
        };
        document.addEventListener('visibilitychange', activeVisibilityHandler);
    }
}

try {
    chrome.runtime.sendMessage({action: 'contentReady', url: window.location.href}, () => {
        void chrome.runtime.lastError;
    });
} catch {
    // Extension context may be unavailable on restricted/reloaded tabs.
}
