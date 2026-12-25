# Gemini Auto Permit

[简体中文](./README.md) | English · [Releases](../../releases) · [License: MITNC-1.0](./LICENSE)

A lightweight Tampermonkey / Violentmonkey userscript for Gemini Web (`https://gemini.google.com/*`). It automatically clicks **"Always allow"** or **"Allow"** when Gemini prompts for plugin, connected app, or MCP tool permissions during a chat.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey in your browser.
2. Click **[Install Script Directly (gemini-auto-permit.user.js)](../../releases/latest/download/gemini-auto-permit.user.js)** and confirm in the userscript manager tab (or open [`gemini-auto-permit.user.js`](./gemini-auto-permit.user.js) and click **Raw**).
3. Refresh Gemini—an **"Auto Permit"** status pill will appear in the bottom-right corner.

## Features

- **Auto-Approve Permission Prompts**: Detects Chinese and English confirmation dialogs and inline cards, with three click strategies (`Always First`, `Always Only`, `Once Only`).
- **Auto-Mute on Settings Pages**: Active on chat routes (`/`, `/app/*`, `/gem/*`) by default, and automatically mutes on management routes (`/customize/*`, `/apps/*`, `/extensions/*`, `/settings/*`, `/connectors/*`) while ignoring dropdown menus and switches so you can configure connected apps without interference.
- **Unobtrusive Floating Control**: Minimizes to a small bottom-right pill during daily use; click to pause, switch UI language (`中文 / EN`), or inspect recent activity. Press `Esc` or click outside to collapse.
- **Context Guard & Background Support**: Compatible with Gemini `Trusted Types` and Shadow DOM, ignores buttons inside code blocks, Markdown prose, and navigation menus, and keeps auto-approving prompts when the window is minimized or in a background tab.

## Local Development & Testing

<details>
<summary>Expand project structure, local dev setup, and unit tests</summary>

### Files

- `gemini-auto-permit.user.js`: Main userscript
- `test-harness.html`: Local interactive test page for browser verification
- `test/verify.mjs`: Zero-dependency Node.js unit tests
- `.github/workflows/test.yml`: GitHub Actions CI workflow

### Live Local File Development

Enable "Allow access to file URLs" for Tampermonkey in your browser extensions page, then create a dev wrapper script pointing `@require` to your local checkout:

```javascript
// ==UserScript==
// @name         Gemini Auto Permit (Local Dev)
// @namespace    jarv1sX/gemini-auto-permit-dev
// @version      1.1.1
// @match        https://gemini.google.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @require      file:///path/to/gemini-auto-permit/gemini-auto-permit.user.js
// @run-at       document-idle
// ==/UserScript==
```

### Run Unit Tests

```bash
node --test test/verify.mjs
```

</details>

## License

Licensed under **[MIT + NO CLAUDE License (`MITNC-1.0`)](./LICENSE)** (`SPDX-License-Identifier: LicenseRef-MITNC-1.0`)—MIT-equivalent permissive terms for individuals and organizations other than **Anthropic, PBC** and its affiliates, with all rights reserved against Anthropic and Claude systems.

## Links

- [LINUX DO](https://linux.do/) — Developer & AI technical community
