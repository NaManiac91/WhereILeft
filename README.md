<p align="center">
  <img src="assets/icons/icon96.png" alt="WhereILeft?! icon" width="84" height="84" />
</p>

<h1 align="center">WhereILeft?!</h1>

<p align="center">
  A lightweight Chromium Manifest V3 extension that saves and restores your reading progress on any webpage.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-4CAF50?style=flat-square" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/Platform-Chromium-2196F3?style=flat-square" alt="Chromium" />
  <img src="https://img.shields.io/badge/License-MIT-yellow?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/github/last-commit/NaManiac91/WhereILeft?style=flat-square" alt="Last commit" />
  <img src="https://img.shields.io/github/issues/NaManiac91/WhereILeft?style=flat-square" alt="Open issues" />
</p>

---

## Features

- **Save Reading Progress** — Capture the current page title, URL, vertical scroll offset (`scrollY`), timestamp, and reading progress percentage.
- **Restore Progress** — Smoothly scroll back to the saved position on the current page, or open the bookmarked URL in a new background tab and restore its scroll position.
- **Bookmarks Management** — View saved bookmarks sorted by most recent in the extension popup, delete individual entries, or clear all bookmarks.
- **Local-Only Storage** — All data is stored locally in the browser using `chrome.storage.local` with no external servers or tracking.

> **Note:** An experimental `enableAutoSave()` helper exists in [`src/content/content.js`](src/content/content.js) but is currently disabled (commented out).

## Installation (Developer Mode)

No build step or package manager is required.

1. **Get the source code:**
   ```bash
   git clone https://github.com/NaManiac91/WhereILeft.git
   ```
   Alternatively, download the repository archive from GitHub (**Code → Download ZIP**) and extract it.
2. Open your Chromium-based browser's extensions page:
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
   - Brave: `brave://extensions/`
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the cloned `WhereILeft` directory (the folder containing `manifest.json`).
5. Pin **Reading Progress Saver** to your toolbar for quick access.

## Usage

1. Open any webpage you are reading and scroll to where you want to leave off.
2. Click the extension icon in the toolbar to view the current page title, scroll offset, and progress percentage.
3. Click **Save Reading Progress** to store a bookmark for that page.
4. Under **Saved Bookmarks**:
   - Click **Restore** to scroll back smoothly on the current tab (or open the saved page in a new background tab and scroll after it loads).
   - Click **Delete** to remove a single bookmark.
5. Click **Clear All Bookmarks** to remove all stored bookmarks (with confirmation prompt).

## Project Structure

```text
WhereILeft/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.md         # Bug report template
│   │   └── feature_request.md    # Feature request template
│   ├── PULL_REQUEST_TEMPLATE.md  # Pull request checklist
│   └── workflows/
│       └── validate.yml          # Manifest & JS syntax checks (CI)
├── assets/
│   └── icons/                    # Extension icons (48, 96, 144 px)
│       ├── icon48.png
│       ├── icon96.png
│       └── icon144.png
├── src/
│   ├── content/
│   │   └── content.js            # Content script for scroll read/restore
│   └── popup/
│       ├── popup.html            # Extension popup markup
│       ├── popup.js              # Popup UI logic & storage handling
│       └── style.css             # Popup styles
├── .editorconfig                 # Editor formatting conventions
├── .gitignore                    # Ignored OS, editor, and build files
├── CONTRIBUTING.md               # Contribution guidelines
├── LICENSE                       # MIT License
├── manifest.json                 # Chromium Manifest V3 definition
└── README.md                     # Project documentation
```

## Permissions & Privacy

| Permission / Host | Purpose |
| :--- | :--- |
| `storage` | Saves and retrieves bookmarks locally via `chrome.storage.local`. |
| `activeTab` | Reads the active tab's title, URL, and communicates with the content script to save/restore scroll position. |
| `<all_urls>` (content script) | Allows querying and restoring scroll position on any standard webpage. |

All reading progress data stays on your device. No analytics, external requests, or remote storage are used.

## Development & Validation

After modifying files:

1. Go to `chrome://extensions/` and click the **Reload** button on the extension card.
2. Run the same lightweight checks executed in CI:
   ```bash
   python3 -m json.tool manifest.json > /dev/null
   node --check src/popup/popup.js src/content/content.js
   ```

## Known Limitations & Roadmap

- [x] Sanitize/escape page titles and URLs before rendering in the popup (safe DOM APIs instead of `innerHTML`).
- [x] Replace the fixed `2000ms` delay when opening a saved bookmark in a new tab with a tab-load listener (`chrome.tabs.onUpdated`).
- [ ] Move new-tab restore handling to a Manifest V3 background `service_worker` so restores still complete if the popup closes early.
- [ ] Align the extension display name in `manifest.json` (`Reading Progress Saver`) with the repository name (`WhereILeft?!`) and fix minor HTML attributes (`lang="en"`).
- [ ] Expose an optional UI toggle for the commented-out auto-save feature.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening an issue or pull request.

## License

This project is licensed under the [MIT License](LICENSE).