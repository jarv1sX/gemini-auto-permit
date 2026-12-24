# Gemini 自动允许助手 / Gemini Auto Permit

面向网页端 `https://gemini.google.com/*` 的油猴（Tampermonkey / Violentmonkey）用户脚本，用于在对话页调用插件、应用或 MCP 工具时自动点击 **「始终允许」** 或 **「允许」** 按钮，减少重复人工确认；同时支持**设置页路由静默**、**高危工具词拦截**与**中英双语悬浮面板**。

A lightweight Tampermonkey / Violentmonkey userscript for Gemini Web (`https://gemini.google.com/*`) that automatically clicks **"Always allow"** or **"Allow"** on tool, app, and MCP permission prompts—with route isolation on settings pages, high-risk keyword blocking, strict DOM context checks, and a bilingual (`中文 / EN`) Shadow DOM control panel.

---

## 核心特性 (Features)

- **路由隔离（默认仅在对话页生效）**：默认仅在 Gemini 对话路由（`/`、`/app/*`、`/gem/*`，兼容 `/u/0` 等多账号前缀）自动触发；进入「自定义 / 关联应用 / 扩展程序 / 设置」等管理页面（如 `/customize/*`、`/apps/*`、`/extensions/*`、`/settings/*`、`/connectors/*`）时自动静默，右下角胶囊切换为 **「设置页静默」**。
- **高危工具 / 卡片正文排除词拦截**：支持配置高危拦截词（例如 `kill_process`、`write_file`、`delete`）。当单张授权卡片的描述正文或按钮命中排除词时，自动跳过点击并弹出黄色告警提示人工确认，同时不影响其他普通工具卡片。
- **三段式点击策略**：在悬浮面板一键切换 **「优先始终」**（`always_first`）、**「仅始终」**（`always_only`）或 **「仅单次」**（`allow_only`）。
- **精简分层悬浮面板（中英双语）**：
  - 收起态为右下角轻量状态胶囊；展开态采用圆角拨动开关（整行可点击）、三段式策略切换与默认折叠的 **「高级设置与词条」** 手风琴，支持两步确认恢复默认设置。
  - 支持按 `Esc` 键或点击面板外部空白处快速收起；操作日志带状态分色圆点与命中规则标签；自动根据浏览器语言匹配中文/英文界面，也可在面板右上角一键切换 `EN / 中`。
- **多层防误点与性能优化**：
  - 自动跳过 `<mat-icon>`、`svg`、`.google-symbols` 等图标字体文本；独立 Shadow DOM 且全程零 `innerHTML` 构造，兼容 Gemini `Trusted Types` 安全策略。
  - 严格屏蔽下拉菜单与设置控件（`aria-haspopup`、`aria-expanded`、`mat-menu`、`mat-select`、`[role="menu"]`、`[role="switch"]`、含「断开连接 / 移除应用」的应用管理面板），忽略右上角纯图标关闭按钮（`aria-label="关闭"`）。
  - 流式输出期间防抖内置 `800 ms` 最大等待上限，避免高频 DOM 变动推迟响应；后台隐藏标签页自动暂停轮询，切回前台立即补扫；同一按钮默认 `3500 ms` 冷却、最多重试 2 次。

---

## 文件说明 (Project Structure)

| 文件 | 用途 |
| :--- | :--- |
| `gemini-auto-permit.user.js` | 油猴主脚本（可直接安装到 Tampermonkey / Violentmonkey） |
| `test-harness.html` | 本地交互模拟测试页（覆盖内联卡片、弹窗、Shadow DOM、高危工具拦截与关联应用设置页防误点） |
| `test/verify.mjs` | 零依赖 Node.js 自动化单元测试脚本 |
| `.github/workflows/test.yml` | GitHub Actions 持续集成单测工作流 |

---

## 安装方式 (Installation)

### 方式一：直接导入 / 粘贴（推荐）
1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/)（或 Violentmonkey）。
2. 打开 Tampermonkey 管理面板 -> 点击 **「+」新建脚本**。
3. 清空默认模板，将 `gemini-auto-permit.user.js` 全文复制粘贴进去，按 `Ctrl + S` 保存。
4. 刷新 `https://gemini.google.com/`，页面右下角会出现 **「自动允许」** 折叠胶囊。

> 上传到 GitHub 后，你也可以在仓库中点开 `gemini-auto-permit.user.js` 并点击 **Raw** 按钮，Tampermonkey 会自动识别并弹出安装界面。

### 方式二：本地文件实时联动（开发者模式）
1. 在浏览器扩展管理页（如 `chrome://extensions/`）进入 Tampermonkey 详情，开启 **「允许访问文件网址 (Allow access to file URLs)」**。
2. 在 Tampermonkey 新建一个壳脚本，将下方 `@require` 路径替换为你本地克隆后的实际路径并保存：
   ```javascript
   // ==UserScript==
   // @name         Gemini 自动允许助手 (本地开发版)
   // @namespace    jarv1sX/gemini-auto-permit-dev
   // @version      1.1.0
   // @match        https://gemini.google.com/*
   // @grant        GM_getValue
   // @grant        GM_setValue
   // @grant        GM_registerMenuCommand
   // @require      file:///path/to/gemini-auto-permit/gemini-auto-permit.user.js
   // @run-at       document-idle
   // ==/UserScript==
   ```
3. 之后直接编辑本地的 `gemini-auto-permit.user.js`，刷新 Gemini 页面即可立即生效。

---

## 运行测试 (Testing)

- **命令行单元测试**：
  ```bash
  npm test
  # 或直接运行：
  node --test test/verify.mjs
  ```
- **浏览器交互模拟**：直接用浏览器打开 `test-harness.html`，依次点击模拟场景按钮即可观察自动点击、高危词拦截告警与设置页防误点效果。

---

## 许可协议 (License)

本项目采用 **[MIT + NO CLAUDE License (`MITNC-1.0`)](./LICENSE)**（`SPDX-License-Identifier: LicenseRef-MITNC-1.0`）发布：对除 **Anthropic, PBC** 及其关联方（包括 Claude、Claude Code、ClaudeBot 等模型、爬虫与产品）之外的所有个人与组织授予 MIT 同等的宽松许可（允许自由使用、复制、修改、分发及商用），同时对 Anthropic 及其旗下系统保留全部权利并禁止任何抓取、训练、评测或使用。
