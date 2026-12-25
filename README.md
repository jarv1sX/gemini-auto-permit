# Gemini 自动允许助手 (Gemini Auto Permit)

简体中文 | [English](./README_EN.md) · [Releases](../../releases) · [License: MITNC-1.0](./LICENSE)

面向网页端 Gemini（`https://gemini.google.com/*`）的轻量油猴脚本。在对话中调用插件、关联应用或 MCP 工具时，自动点击授权提示中的 **「始终允许」** 或 **「允许」** 按钮，省去重复手动确认。

## 安装

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 或 Violentmonkey 扩展。
2. 点击 **[直接安装脚本 (gemini-auto-permit.user.js)](../../releases/latest/download/gemini-auto-permit.user.js)**，在弹出的扩展页面中点击「安装」（也可打开仓库内的 [`gemini-auto-permit.user.js`](./gemini-auto-permit.user.js) 点击右上角 **Raw** 安装，或复制全文手动新建）。
3. 刷新 Gemini 页面，右下角出现 **「自动允许」** 状态胶囊即表示生效。

## 主要功能

- **自动确认工具授权**：自动识别对话中的中英文授权卡片与弹窗，支持在面板中切换 `优先始终`（默认）、`仅始终`、`仅单次` 三种策略。
- **设置页自动静默**：默认仅在对话路由（`/`、`/app/*`、`/gem/*`）生效；进入「自定义 / 关联应用 / 扩展程序 / 设置」等管理页面时自动切换为 **「设置页静默」**，同时屏蔽权限下拉框与开关控件，不干扰应用配置。
- **轻量悬浮面板**：日常收起为右下角小胶囊，不遮挡对话视线；点击展开可随时暂停、切换中英文界面（`中文 / EN`）或查看最近点击记录，按 `Esc` 或点击页面空白处即可收起。
- **防误点与后台生效**：兼容 Gemini 页面 `Trusted Types` 与 Shadow DOM，自动过滤代码块、Markdown 正文与导航栏按钮；窗口最小化或切至后台标签页时仍可继续自动确认，必要时可在高级设置中自定义匹配词或排除词。

## 本地开发与测试

<details>
<summary>展开查看目录结构、本地调试与单元测试命令</summary>

### 目录结构

- `gemini-auto-permit.user.js`：油猴主脚本
- `test-harness.html`：本地交互模拟测试页（浏览器直接打开即可验证各场景）
- `test/verify.mjs`：零依赖 Node.js 单元测试脚本
- `.github/workflows/test.yml`：GitHub Actions 自动测试配置

### 本地文件联动调试

在浏览器扩展管理页开启 Tampermonkey 的「允许访问文件网址」，新建一个壳脚本并将 `@require` 指向本地路径：

```javascript
// ==UserScript==
// @name         Gemini 自动允许助手 (本地开发版)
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

### 运行单元测试

```bash
node --test test/verify.mjs
```

</details>

## 许可协议

本项目采用 **[MIT + NO CLAUDE License (`MITNC-1.0`)](./LICENSE)**（`SPDX-License-Identifier: LicenseRef-MITNC-1.0`）：对除 **Anthropic, PBC** 及其关联方（含 Claude 系列模型、爬虫与产品）之外的所有个人与组织授予与 MIT 同等的宽松许可，并对 Anthropic 及其旗下系统保留全部权利。

## 友情链接

- [LINUX DO](https://linux.do/) — 真诚、友善、团结、专业的开发者与 AI 技术社区
