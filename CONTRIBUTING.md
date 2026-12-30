# Contributing to WhereILeft?!

Thanks for your interest in contributing! This repository is a lightweight, zero-build Chromium Manifest V3 extension.

## Getting Started

1. Fork the repository (or create a feature branch if you are a collaborator).
2. Clone the repository locally:
   ```bash
   git clone https://github.com/NaManiac91/WhereILeft.git
   cd WhereILeft
   ```
3. Load the extension in a Chromium-based browser:
   - Open `chrome://extensions/`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the repository root folder (`WhereILeft/`).

## Workflow

1. Create a new branch from an up-to-date `main` branch.
2. Keep changes focused and minimal (one logical change per pull request).
3. Reload the extension in `chrome://extensions/` and verify the affected flows manually (save, restore on same tab, restore in new tab, delete, clear all).
4. Run the local validation checks:
   ```bash
   python3 -m json.tool manifest.json > /dev/null
   node --check src/popup/popup.js src/content/content.js
   ```
5. Commit your changes with clear, descriptive messages and open a Pull Request targeting `main`.

## Code Style

- Follow the formatting rules in [`.editorconfig`](.editorconfig) (4 spaces for JS/HTML/CSS, 2 spaces for JSON/YAML/Markdown, LF line endings, trailing newline).
- Avoid adding external dependencies or build steps unless discussed in an issue first.

## Reporting Issues

- Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md) template for bugs (include browser version, OS, and reproduction steps).
- Use the [Feature Request](.github/ISSUE_TEMPLATE/feature_request.md) template for new ideas.
