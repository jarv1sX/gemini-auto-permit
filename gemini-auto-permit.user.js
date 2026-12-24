// ==UserScript==
// @name               Gemini 自动允许助手 (Auto Permit)
// @name:zh-CN         Gemini 自动允许助手 (Auto Permit)
// @name:en            Gemini Auto Permit
// @namespace          jarv1sX/gemini-auto-permit
// @version            1.1.0
// @description        自动点击网页端 Gemini 对话页中插件/应用/MCP工具授权提示的「始终允许」或「允许」按钮，支持路由隔离、高危词拦截、严格上下文校验与中英双语面板。
// @description:zh-CN  自动点击网页端 Gemini 对话页中插件/应用/MCP工具授权提示的「始终允许」或「允许」按钮，支持路由隔离、高危词拦截、严格上下文校验与中英双语面板。
// @description:en     Automatically clicks "Always allow" or "Allow" on Gemini web tool/app/MCP permission prompts with route isolation, high-risk keyword blocking, and strict context checks.
// @author             jarv1sX
// @license            MITNC-1.0
// @match              https://gemini.google.com/*
// @grant              GM_getValue
// @grant              GM_setValue
// @grant              GM_registerMenuCommand
// @run-at             document-idle
// ==/UserScript==
// SPDX-License-Identifier: LicenseRef-MITNC-1.0

(function () {
  'use strict';

  const SCRIPT_VERSION = '1.1.0';
  const STORAGE_KEY = 'gemini_auto_permit_config_v1';
  const PANEL_HOST_ID = 'gemini-auto-permit-root';
  const MAX_LOGS = 20;
  const MAX_DEBOUNCE_WAIT_MS = 800;

  const DEFAULT_CONFIG = {
    enabled: true,
    chatRouteOnly: true, // 仅在对话页（/、/app/*、/gem/*）自动触发，在自定义/关联应用/设置页自动静默
    mode: 'always_first', // 'always_first' | 'always_only' | 'allow_only'
    delayMs: 300,
    cooldownMs: 3500,
    maxRetriesPerElement: 2,
    strictContext: true,
    showToast: true,
    panelMinimized: true,
    advancedExpanded: false,
    debug: false,
    lang: 'auto', // 'auto' | 'zh' | 'en'
    customAlwaysKeywords: [],
    customAllowKeywords: [],
    customExcludeKeywords: [],
  };

  const I18N = {
    zh: {
      pillActive: '自动允许',
      pillPaused: '已暂停',
      pillMuted: '设置页静默',
      pillTitle: '点击展开 Gemini 自动允许设置面板',
      panelTitle: 'Gemini 自动允许',
      hideBtn: '收起',
      langSwitch: 'EN',
      langSwitchTitle: 'Switch to English',
      routeMutedBanner:
        '当前处于非对话页（如自定义/关联应用/设置页），已自动静默以避免误触权限配置。',
      enableLabel: '启用自动允许',
      chatOnlyLabel: '仅在对话页生效（设置页静默）',
      strategyLabel: '点击策略',
      modeAlwaysFirst: '优先始终',
      modeAlwaysOnly: '仅始终',
      modeAllowOnly: '仅单次',
      advToggle: '高级设置与词条',
      advActiveCount: (n) => `已设 ${n} 项`,
      delayLabel: '点击前延迟 (ms)',
      strictLabel: '严格上下文防误点',
      toastLabel: '自动点击提示条',
      debugLabel: '控制台调试日志',
      excludeKwLabel: '高危拦截 / 排除词（匹配卡片内容或按钮）',
      excludeKwPlaceholder: '例: kill_process, write_file, delete (逗号分隔)',
      alwaysKwLabel: '自定义「始终允许」词条',
      alwaysKwPlaceholder: '例: 始终信任, 永久放行 (逗号分隔)',
      allowKwLabel: '自定义「单次允许」词条',
      allowKwPlaceholder: '例: 运行一次, Run once (逗号分隔)',
      resetBtn: '恢复默认设置',
      resetConfirmBtn: '确认恢复默认？',
      resetDoneLog: '已恢复默认配置',
      scanBtn: '立即扫描',
      clearLogsBtn: '清空日志',
      logsTitle: '最近操作记录',
      clicksSummary: (n) => `累计 ${n} 次`,
      logsEmpty: '暂无自动点击记录',
      tierAlways: '始终允许',
      tierAllow: '单次允许',
      logClicked: (label, tier) => `已自动点击「${label}」(${tier})`,
      logClickError: (label, err) => `点击失败「${label}」: ${err}`,
      logBlocked: (kw) => `已拦截高危授权：命中排除词「${kw}」，请人工确认`,
      logRouteMuted: (reason) => `当前页面处于静默路由 (${reason})，已跳过自动点击`,
      logManualEmpty: (total) => `手动扫描完成：发现 ${total} 个相关按钮，0 个可执行`,
      menuToggleEnable: '切换开启/暂停自动允许',
      menuTogglePanel: '展开/收起悬浮面板',
      menuScanNow: '立即扫描一次授权按钮',
    },
    en: {
      pillActive: 'Auto Permit',
      pillPaused: 'Paused',
      pillMuted: 'Muted (Settings)',
      pillTitle: 'Click to expand Gemini Auto Permit settings',
      panelTitle: 'Gemini Auto Permit',
      hideBtn: 'Hide',
      langSwitch: '中',
      langSwitchTitle: '切换为中文',
      routeMutedBanner:
        'Auto-clicking is muted on non-chat pages (Customize / Connected Apps / Settings) to prevent unintended changes.',
      enableLabel: 'Enable Auto Permit',
      chatOnlyLabel: 'Chat Pages Only (Mute on Settings)',
      strategyLabel: 'Click Strategy',
      modeAlwaysFirst: 'Always First',
      modeAlwaysOnly: 'Always Only',
      modeAllowOnly: 'Once Only',
      advToggle: 'Advanced & Keywords',
      advActiveCount: (n) => `${n} custom`,
      delayLabel: 'Click Delay (ms)',
      strictLabel: 'Strict Context Guard',
      toastLabel: 'Toast Notification',
      debugLabel: 'Console Debug Logs',
      excludeKwLabel: 'Blocked / High-Risk Keywords (card or button)',
      excludeKwPlaceholder: 'e.g. kill_process, write_file, delete (comma-separated)',
      alwaysKwLabel: 'Custom "Always Allow" Keywords',
      alwaysKwPlaceholder: 'e.g. always trust, approve tool (comma-separated)',
      allowKwLabel: 'Custom "Allow Once" Keywords',
      allowKwPlaceholder: 'e.g. run once, proceed (comma-separated)',
      resetBtn: 'Reset to Defaults',
      resetConfirmBtn: 'Confirm Reset?',
      resetDoneLog: 'Reset configuration to defaults',
      scanBtn: 'Scan Now',
      clearLogsBtn: 'Clear Logs',
      logsTitle: 'Recent Activity',
      clicksSummary: (n) => `${n} total`,
      logsEmpty: 'No activity recorded yet',
      tierAlways: 'Always',
      tierAllow: 'Once',
      logClicked: (label, tier) => `Auto-clicked "${label}" (${tier})`,
      logClickError: (label, err) => `Click failed "${label}": ${err}`,
      logBlocked: (kw) => `Blocked high-risk prompt: matched "${kw}" (confirm manually)`,
      logRouteMuted: (reason) => `Muted on current route (${reason}), scan skipped`,
      logManualEmpty: (total) => `Manual scan: ${total} matching button(s), 0 actionable`,
      menuToggleEnable: 'Toggle Auto Permit On/Off',
      menuTogglePanel: 'Show/Hide Floating Panel',
      menuScanNow: 'Scan Permission Buttons Now',
    },
  };

  const DEFAULT_ALWAYS_EXACT = [
    '始终允许',
    '总是允许',
    '一律允许',
    '永久允许',
    '始终允许此工具',
    '始终允许此应用',
    '始终允许此扩展程序',
    '始终允许此插件',
    '始终允许此操作',
    '始终允许访问',
    '对此工具始终允许',
    '对此应用始终允许',
    '始終允許',
    '總是允許',
    'always allow',
    'always permit',
    'always approve',
    'always allow this tool',
    'always allow this app',
    'always allow this extension',
    'always allow for this session',
  ];

  const DEFAULT_ALWAYS_REGEXES = [
    /^(始终允许|总是允许|一律允许|永久允许|始終允許|總是允許)(\s*[^\s].{0,36})?$/,
    /^always\s+(allow|permit|approve)(\s+.{1,40})?$/i,
  ];

  const DEFAULT_ALLOW_EXACT = [
    '允许',
    '允许一次',
    '仅允许一次',
    '仅此次允许',
    '此次允许',
    '本次允许',
    '允许本次',
    '允许运行',
    '允许此操作',
    '允许访问',
    '同意并继续',
    '允許',
    '僅允許一次',
    '僅此次允許',
    'allow',
    'allow once',
    'allow this time',
    'allow for now',
    'allow access',
    'allow tool',
    'permit',
    'approve',
  ];

  const DEFAULT_EXCLUDE_SUBSTRINGS_ZH = [
    '不允许',
    '拒绝',
    '取消',
    '禁止',
    '不同意',
    '跳过',
    '撤销',
    '删除',
    '移除',
    '停止',
    '关闭',
    '暂不',
    '不允許',
    '拒絕',
  ];

  const DEFAULT_EXCLUDE_REGEX_EN =
    /\b(deny|disallow|don't|do not|cancel|reject|decline|block|never|revoke|remove|delete|stop|close|dismiss|skip)\b/i;

  const COMPANION_NEGATIVE_ZH = [
    '不允许',
    '拒绝',
    '取消',
    '暂不',
    '跳过',
    '关闭',
    '否',
    '不允許',
    '拒絕',
  ];

  const COMPANION_NEGATIVE_EN =
    /\b(deny|disallow|don't allow|do not allow|cancel|reject|decline|dismiss|skip|no)\b/i;

  const PERMISSION_CONTEXT_HINT =
    /(允许|授权|权限|插件|扩展|应用|工具|访问|确认|allow|permit|permission|authorize|consent|extension|plugin|tool|app|access|confirm)/i;

  const CONFIRM_CONTAINER_ATTR_HINT =
    /(confirm|permission|consent|approval|tool[-_]?call|mcp|extension[-_]?prompt|action[-_]?card)/i;

  const BLOCKED_GEMINI_ROUTE_RE =
    /^\/(customize|apps|extensions|settings|connectors|gems|saved-info|mystuff|scheduled|updates|activity|personal-intelligence|subscriptions|faq|policies|share)(\/|$)/i;

  const ALLOWED_GEMINI_CHAT_ROUTE_RE =
    /^(\/$|\/app(\/|$)|\/gem\/[^/]+(\/[^/]+)?\/?$)/i;

  const NON_ACTION_ROLES = new Set([
    'option',
    'menuitem',
    'menuitemradio',
    'menuitemcheckbox',
    'radio',
    'switch',
    'checkbox',
    'tab',
    'combobox',
    'listbox',
    'treeitem',
  ]);

  const POPUP_TRIGGER_TYPES = new Set(['true', 'menu', 'listbox', 'tree', 'grid']);

  const SETTINGS_CONTAINER_ATTR_HINT =
    /(settings[-_]?dialog|settings[-_]?page|connected[-_]?apps?|extensions?[-_]?page|extensions?[-_]?list|app[-_]?details?|app[-_]?info|connector[-_]?details?|connector[-_]?settings?|mcp[-_]?settings?|customize[-_]?page|tool[-_]?permissions?)/i;

  const APP_MANAGEMENT_BUTTON_ZH = [
    '断开连接',
    '取消关联',
    '移除应用',
    '删除应用',
    '卸载应用',
    '管理应用',
    '重新连接',
    '中斷連線',
    '移除應用程式',
  ];

  const APP_MANAGEMENT_BUTTON_EN =
    /\b(disconnect|unlink|remove app|delete app|uninstall|reconnect|manage app)\b/i;

  const CLOSE_ONLY_LABELS = new Set(['关闭', '關閉', 'close', 'dismiss']);

  const ICON_SELECTOR =
    'mat-icon, .material-icons, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp, .google-symbols, svg, [aria-hidden="true"]';

  // =========================================================================
  // 1. 纯逻辑模块：语言解析、防抖计算、路由校验、文本分类与候选决策
  // =========================================================================

  function resolveLanguage(config = DEFAULT_CONFIG, navLanguage) {
    const pref = config && config.lang;
    if (pref === 'zh' || pref === 'en') return pref;
    const rawLang =
      typeof navLanguage === 'string'
        ? navLanguage
        : typeof navigator !== 'undefined' && navigator.language
          ? navigator.language
          : 'zh-CN';
    return /^zh\b/i.test(String(rawLang).trim()) ? 'zh' : 'en';
  }

  /**
   * 带最大等待上限的防抖延迟计算，防止流式输出高频 DOM 变更无限推迟扫描。
   */
  function computeDebounceDelay(
    baseDelayMs,
    firstPendingAt,
    now,
    maxWaitCeilingMs = MAX_DEBOUNCE_WAIT_MS
  ) {
    const base = Math.max(50, Number(baseDelayMs) || 300);
    if (!firstPendingAt || firstPendingAt <= 0 || now <= firstPendingAt) {
      return base;
    }
    const ceiling = Math.max(base, maxWaitCeilingMs);
    const elapsed = now - firstPendingAt;
    const remaining = Math.max(0, ceiling - elapsed);
    return Math.min(base, remaining);
  }

  function normalizeGeminiPathname(pathname) {
    if (typeof pathname !== 'string' || !pathname) return '/';
    let cleaned = pathname.trim();
    if (!cleaned.startsWith('/')) cleaned = '/' + cleaned;
    // 剥离多账号前缀，例如 /u/0/customize/connectors -> /customize/connectors
    cleaned = cleaned.replace(/^\/u\/\d+(?=\/|$)/i, '') || '/';
    if (cleaned.length > 1 && cleaned.endsWith('/')) {
      cleaned = cleaned.replace(/\/+$/, '');
    }
    return cleaned || '/';
  }

  /**
   * 判断当前页面路由是否允许自动点击。
   * 仅在 Gemini 对话页（/、/app/*、/gem/*）及本地测试页生效；
   * 自定义、关联应用、扩展程序、设置等管理页面自动静默。
   */
  function isAllowedPageRoute(locationLike, config = DEFAULT_CONFIG) {
    if (config && config.chatRouteOnly === false) {
      return { allowed: true, reason: 'route_check_disabled' };
    }
    if (!locationLike) {
      return { allowed: true, reason: 'no_location' };
    }

    const protocol = String(locationLike.protocol || '').toLowerCase();
    const hostname = String(locationLike.hostname || '').toLowerCase();
    if (
      protocol === 'file:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]'
    ) {
      return { allowed: true, reason: 'local_test_page' };
    }

    const normalizedPath = normalizeGeminiPathname(locationLike.pathname || '/');
    const blockedMatch = normalizedPath.match(BLOCKED_GEMINI_ROUTE_RE);
    if (blockedMatch) {
      return { allowed: false, reason: `blocked_route:${blockedMatch[1].toLowerCase()}` };
    }
    if (ALLOWED_GEMINI_CHAT_ROUTE_RE.test(normalizedPath)) {
      return { allowed: true, reason: 'chat_route' };
    }
    return { allowed: false, reason: `non_chat_route:${normalizedPath}` };
  }

  function normalizeText(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function sanitizeKeywordList(list) {
    if (!Array.isArray(list)) return [];
    return list
      .map((item) => normalizeText(String(item || '')))
      .filter((item) => item.length > 0);
  }

  function findMatchedExcludeKeyword(rawText, config = DEFAULT_CONFIG) {
    const customExcludes = sanitizeKeywordList(config?.customExcludeKeywords);
    if (customExcludes.length === 0) return null;
    const normalized = normalizeText(rawText);
    if (!normalized) return null;
    for (const kw of customExcludes) {
      if (normalized.includes(kw)) {
        return kw;
      }
    }
    return null;
  }

  function isExcludedLabel(normalized, config) {
    if (!normalized) return true;
    for (const kw of DEFAULT_EXCLUDE_SUBSTRINGS_ZH) {
      if (normalized.includes(kw)) return true;
    }
    if (DEFAULT_EXCLUDE_REGEX_EN.test(normalized)) return true;

    return findMatchedExcludeKeyword(normalized, config) !== null;
  }

  /**
   * 将按钮文本分类为 'always' | 'allow' | null
   */
  function classifyButtonLabel(rawLabel, config = DEFAULT_CONFIG) {
    const normalized = normalizeText(rawLabel);
    if (!normalized || normalized.length > 64) return null;
    if (isExcludedLabel(normalized, config)) return null;

    const customAlways = sanitizeKeywordList(config?.customAlwaysKeywords);
    if (customAlways.includes(normalized)) return 'always';

    if (DEFAULT_ALWAYS_EXACT.includes(normalized)) return 'always';
    for (const re of DEFAULT_ALWAYS_REGEXES) {
      if (re.test(normalized)) return 'always';
    }

    const customAllow = sanitizeKeywordList(config?.customAllowKeywords);
    if (customAllow.includes(normalized)) return 'allow';

    if (DEFAULT_ALLOW_EXACT.includes(normalized)) return 'allow';

    return null;
  }

  function isCompanionActionLabel(rawLabel, config = DEFAULT_CONFIG) {
    const normalized = normalizeText(rawLabel);
    if (!normalized || normalized.length > 64) return false;
    for (const kw of COMPANION_NEGATIVE_ZH) {
      if (normalized === kw || normalized.includes(kw)) return true;
    }
    if (COMPANION_NEGATIVE_EN.test(normalized)) return true;
    return classifyButtonLabel(normalized, config) !== null;
  }

  /**
   * 从已通过校验的候选列表中按策略选出最优按钮
   * candidates: Array<{ el: any, label: string, tier: 'always' | 'allow' }>
   */
  function pickBestCandidate(candidates, mode = 'always_first') {
    if (!Array.isArray(candidates) || candidates.length === 0) return null;
    const alwaysList = candidates.filter((c) => c.tier === 'always');
    const allowList = candidates.filter((c) => c.tier === 'allow');

    if (mode === 'always_only') {
      return alwaysList.length > 0 ? alwaysList[alwaysList.length - 1] : null;
    }
    if (mode === 'allow_only') {
      return allowList.length > 0 ? allowList[allowList.length - 1] : null;
    }
    // 默认 always_first：有「始终允许」优先点「始终允许」，否则点「允许」
    if (alwaysList.length > 0) {
      return alwaysList[alwaysList.length - 1];
    }
    return allowList.length > 0 ? allowList[allowList.length - 1] : null;
  }

  // =========================================================================
  // 2. DOM 提取与上下文安全校验
  // =========================================================================

  function extractVisibleTextWithoutIcons(node) {
    if (!node) return '';
    if (node.nodeType === 3) {
      return node.nodeValue || '';
    }
    if (node.nodeType !== 1 && node.nodeType !== 11) return '';
    if (node.nodeType === 1 && typeof node.matches === 'function' && node.matches(ICON_SELECTOR)) {
      return '';
    }
    let text = '';
    const children =
      (node.childNodes && node.childNodes.length ? node.childNodes : node.children) || [];
    for (let i = 0; i < children.length; i += 1) {
      text += extractVisibleTextWithoutIcons(children[i]);
    }
    if (node.nodeType === 1 && node.shadowRoot) {
      text += extractVisibleTextWithoutIcons(node.shadowRoot);
    }
    return text;
  }

  function extractContainerText(node) {
    if (!node) return '';
    if (node.nodeType === 3) {
      return node.nodeValue || '';
    }
    if (node.nodeType !== 1 && node.nodeType !== 11) return '';
    if (node.nodeType === 1 && typeof node.matches === 'function' && node.matches(ICON_SELECTOR)) {
      return '';
    }
    const parts = [];
    const children =
      (node.childNodes && node.childNodes.length ? node.childNodes : node.children) || [];
    for (let i = 0; i < children.length; i += 1) {
      const part = extractContainerText(children[i]);
      if (part) parts.push(part);
    }
    if (node.nodeType === 1 && node.shadowRoot) {
      const shadowPart = extractContainerText(node.shadowRoot);
      if (shadowPart) parts.push(shadowPart);
    }
    return parts.join(' ');
  }

  function extractButtonLabel(el) {
    if (!el) return '';
    let text = '';
    if (el.tagName === 'INPUT') {
      text = el.value || '';
    } else {
      text = extractVisibleTextWithoutIcons(el);
    }
    let normalized = normalizeText(text);
    if (!normalized && typeof el.getAttribute === 'function') {
      normalized = normalizeText(el.getAttribute('aria-label') || el.getAttribute('title') || '');
    }
    return normalized;
  }

  function isClickableVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled || el.hidden) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;

    const style = window.getComputedStyle(el);
    if (!style) return false;
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.pointerEvents === 'none' ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }

    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function getParentAcrossShadow(node) {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    if (node.parentNode && node.parentNode.nodeType === 11 && node.parentNode.host) {
      return node.parentNode.host;
    }
    return null;
  }

  const HARD_FORBIDDEN_SELECTOR =
    'code-block, pre, code, rich-textarea, [contenteditable="true"], .input-area-container, nav, [role="navigation"], bard-sidenav, side-navigation, [role="menu"], [role="listbox"], [role="radiogroup"], [role="tablist"], mat-select, mat-menu, .mat-mdc-menu-panel, .mat-mdc-select-panel, mat-button-toggle, mat-button-toggle-group, .mat-button-toggle-group';

  const DIALOG_CONTAINER_SELECTOR =
    '[role="dialog"], [role="alertdialog"], mat-dialog-container, [aria-modal="true"]';

  const CONTEXT_BOUNDARY_SELECTOR = '.markdown, .markdown-main-panel';

  function getElementAttrSignature(node) {
    if (!node || node.nodeType !== 1) return '';
    return [
      (node.tagName || '').toLowerCase(),
      typeof node.className === 'string' ? node.className : '',
      node.getAttribute ? node.getAttribute('data-test-id') || '' : '',
      node.getAttribute ? node.getAttribute('aria-label') || '' : '',
    ].join(' ');
  }

  /**
   * 过滤下拉菜单触发器、菜单项、单选/开关/分段切换按钮等设置类控件，
   * 防止在关联应用设置页反复点开权限下拉框或切回「允许」。
   */
  function getNonActionControlReason(el) {
    if (!el || typeof el.getAttribute !== 'function') return null;

    const role = normalizeText(el.getAttribute('role') || '');
    if (role && NON_ACTION_ROLES.has(role)) {
      return `non_action_role:${role}`;
    }

    const hasPopup = normalizeText(el.getAttribute('aria-haspopup') || '');
    if (hasPopup && POPUP_TRIGGER_TYPES.has(hasPopup)) {
      return `popup_trigger:${hasPopup}`;
    }

    if (el.getAttribute('aria-expanded') !== null) {
      return 'expandable_trigger';
    }

    for (const stateAttr of ['aria-pressed', 'aria-checked', 'aria-selected']) {
      const val = normalizeText(el.getAttribute(stateAttr) || '');
      if (val === 'true' || val === 'false') {
        return `stateful_control:${stateAttr}`;
      }
    }

    return null;
  }

  function isIconOnlyCloseButton(el) {
    if (!el) return false;
    const visibleText = normalizeText(
      el.tagName === 'INPUT' ? el.value || '' : extractVisibleTextWithoutIcons(el)
    );
    if (visibleText) return false;
    const ariaLabel = normalizeText(
      typeof el.getAttribute === 'function'
        ? el.getAttribute('aria-label') || el.getAttribute('title') || ''
        : ''
    );
    return CLOSE_ONLY_LABELS.has(ariaLabel);
  }

  function isAppManagementButtonLabel(label) {
    if (!label) return false;
    for (const kw of APP_MANAGEMENT_BUTTON_ZH) {
      if (label === kw || label.includes(kw)) return true;
    }
    return APP_MANAGEMENT_BUTTON_EN.test(label);
  }

  function hasSettingsSwitchControl(root, visited = new Set()) {
    if (!root || visited.has(root)) return false;
    visited.add(root);

    if (root.nodeType === 1) {
      if (root.id === PANEL_HOST_ID) return false;
      if (
        typeof root.matches === 'function' &&
        root.matches('[role="switch"], mat-slide-toggle, mat-select, [role="radiogroup"], mat-button-toggle-group')
      ) {
        return true;
      }
      if (root.shadowRoot && hasSettingsSwitchControl(root.shadowRoot, visited)) {
        return true;
      }
    }

    const children = root.children || root.childNodes || [];
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i];
      if (child && child.nodeType === 1 && hasSettingsSwitchControl(child, visited)) {
        return true;
      }
    }
    return false;
  }

  function findForbiddenAncestor(el) {
    let curr = el;
    while (curr) {
      if (curr.id === PANEL_HOST_ID) return `#${PANEL_HOST_ID}`;
      if (typeof curr.matches === 'function' && curr.matches(HARD_FORBIDDEN_SELECTOR)) {
        const tag = (curr.tagName || '').toLowerCase();
        const cls = typeof curr.className === 'string' && curr.className.trim()
          ? '.' + curr.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
        return `${tag}${cls}`;
      }
      if (SETTINGS_CONTAINER_ATTR_HINT.test(getElementAttrSignature(curr))) {
        const tag = (curr.tagName || '').toLowerCase();
        return `settings_container:${tag}`;
      }
      curr = getParentAcrossShadow(curr);
    }
    return null;
  }

  /**
   * 检测按钮是否处于关联应用详情/设置面板或设置类弹窗中（即使 URL 未变化也能拦截）。
   */
  function findSettingsContextReason(button) {
    let curr = getParentAcrossShadow(button);
    let depth = 0;

    while (curr) {
      const tag = (curr.tagName || '').toLowerCase();
      if (tag === 'body' || tag === 'html' || tag === 'main') {
        break;
      }

      const isDialog =
        typeof curr.matches === 'function' && curr.matches(DIALOG_CONTAINER_SELECTOR);
      const isBoundary =
        typeof curr.matches === 'function' && curr.matches(CONTEXT_BOUNDARY_SELECTOR);

      if (depth < 7 || isDialog) {
        if (hasSettingsSwitchControl(curr)) {
          return isDialog ? 'settings_dialog_switch' : 'settings_area_switch';
        }
        const buttons = collectInteractiveButtons(curr);
        for (const sib of buttons) {
          if (sib === button) continue;
          const sibLabel = extractButtonLabel(sib);
          if (isAppManagementButtonLabel(sibLabel)) {
            return `app_management_context:${sibLabel}`;
          }
        }
      }

      if (isDialog || isBoundary) {
        break;
      }
      curr = getParentAcrossShadow(curr);
      depth += 1;
    }

    return null;
  }

  function isInsideForbiddenArea(el) {
    return findForbiddenAncestor(el) !== null;
  }

  function collectInteractiveButtons(root, visited = new Set(), result = []) {
    if (!root || visited.has(root)) return result;

    const walker = (node) => {
      if (!node || visited.has(node)) return;
      visited.add(node);

      if (node.nodeType === 1) {
        if (node.id === PANEL_HOST_ID) return;
        if (
          typeof node.matches === 'function' &&
          node.matches('button, [role="button"], input[type="button"], input[type="submit"]')
        ) {
          result.push(node);
        }
        if (node.shadowRoot) {
          walker(node.shadowRoot);
        }
      }

      const children = node.children || node.childNodes || [];
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i];
        if (child && child.nodeType === 1) {
          walker(child);
        }
      }
    };

    if (root.nodeType === 9 && root.body) {
      visited.add(root);
      walker(root.body);
    } else {
      walker(root);
    }

    return result;
  }

  /**
   * 从已命中授权上下文的节点向上定位到当前单张授权卡片根节点（用于提取工具描述文本进行高危词匹配）。
   */
  function resolvePermissionCardContainer(button, matchedContainer) {
    let card = matchedContainer || getParentAcrossShadow(button) || button;
    if (!card || card.nodeType !== 1) return button;

    const isExplicitCard = (node) =>
      node &&
      node.nodeType === 1 &&
      ((typeof node.matches === 'function' && node.matches(DIALOG_CONTAINER_SELECTOR)) ||
        CONFIRM_CONTAINER_ATTR_HINT.test(getElementAttrSignature(node)));

    if (isExplicitCard(card)) return card;

    const baseBtnCount = Math.max(1, collectInteractiveButtons(card).length);
    let curr = card;

    for (let step = 0; step < 3; step += 1) {
      const parent = getParentAcrossShadow(curr);
      if (!parent || parent.nodeType !== 1) break;
      const tag = (parent.tagName || '').toLowerCase();
      if (tag === 'body' || tag === 'html' || tag === 'main') break;
      if (parent.getAttribute && parent.getAttribute('id') === 'stage') break;

      if (isExplicitCard(parent)) {
        card = parent;
        break;
      }

      const pText = normalizeText(extractContainerText(parent));
      const pBtns = collectInteractiveButtons(parent);
      if (pText.length > 3000 || pBtns.length > baseBtnCount + 2) {
        break;
      }

      const isBoundary =
        typeof parent.matches === 'function' && parent.matches(CONTEXT_BOUNDARY_SELECTOR);
      if (isBoundary) {
        if (step === 0 && pText.length <= 1200) {
          card = parent;
        }
        break;
      }

      card = parent;
      curr = parent;
    }

    return card;
  }

  function hasValidPermissionContext(button, config) {
    const nonActionReason = getNonActionControlReason(button);
    if (nonActionReason) {
      return { ok: false, reason: nonActionReason };
    }

    const forbidden = findForbiddenAncestor(button);
    if (forbidden) {
      return { ok: false, reason: `forbidden_area:${forbidden}` };
    }

    const settingsReason = findSettingsContextReason(button);
    if (settingsReason) {
      return { ok: false, reason: settingsReason };
    }

    let matchedContainer = null;
    let matchedReason = null;

    if (!config.strictContext) {
      matchedContainer = getParentAcrossShadow(button) || button;
      matchedReason = 'strict_disabled';
    } else {
      let curr = getParentAcrossShadow(button);
      let depth = 0;

      while (curr && depth < 7) {
        const tag = (curr.tagName || '').toLowerCase();
        if (tag === 'body' || tag === 'html' || tag === 'main') {
          break;
        }

        const isBoundary =
          typeof curr.matches === 'function' && curr.matches(CONTEXT_BOUNDARY_SELECTOR);

        // 判定 A：位于真正的模态对话框内（不再把纯 .cdk-overlay-pane 下拉菜单当作确认弹窗）
        const isDialog =
          typeof curr.matches === 'function' && curr.matches(DIALOG_CONTAINER_SELECTOR);

        const containerText = normalizeText(extractContainerText(curr));
        if (
          isDialog &&
          (containerText.length <= 4000 || PERMISSION_CONTEXT_HINT.test(containerText))
        ) {
          matchedContainer = curr;
          matchedReason = 'dialog_context';
          break;
        }

        // 判定 B：同组存在配套操作按钮（例如「拒绝」「取消」「允许一次」「始终允许」等，忽略纯图标关闭按钮）
        const siblingButtons = collectInteractiveButtons(curr);
        if (containerText.length <= 4000 || siblingButtons.length <= 6) {
          for (const sib of siblingButtons) {
            if (sib === button) continue;
            if (sib.contains(button) || button.contains(sib)) continue;
            if (!isClickableVisible(sib)) continue;
            if (isIconOnlyCloseButton(sib)) continue;
            const sibLabel = extractButtonLabel(sib);
            if (isCompanionActionLabel(sibLabel, config)) {
              matchedContainer = curr;
              matchedReason = `companion_button:${sibLabel}`;
              break;
            }
          }
          if (matchedContainer) break;
        }

        // 判定 C：宿主容器带有明确的授权/确认语义标识
        const attrSig = getElementAttrSignature(curr);
        if (CONFIRM_CONTAINER_ATTR_HINT.test(attrSig) && containerText.length <= 4000) {
          matchedContainer = curr;
          matchedReason = 'semantic_container';
          break;
        }

        // 到达正文容器边界后不再继续向上越界查找，防止正文内孤立按钮借用外部按钮通过校验
        if (isBoundary) {
          break;
        }

        curr = getParentAcrossShadow(curr);
        depth += 1;
      }
    }

    if (!matchedContainer || !matchedReason) {
      return { ok: false, reason: 'no_permission_context' };
    }

    // 高危拦截 / 排除词校验：匹配当前授权卡片正文描述（如工具名 kill_process、write_file 等）
    const cardContainer = resolvePermissionCardContainer(button, matchedContainer);
    const cardText = extractContainerText(cardContainer);
    const blockedKw = findMatchedExcludeKeyword(cardText, config);
    if (blockedKw) {
      return {
        ok: false,
        reason: `excluded_context:${blockedKw}`,
        blockedKeyword: blockedKw,
        cardContainer,
      };
    }

    return { ok: true, reason: matchedReason, cardContainer };
  }

  class ClickGuard {
    constructor() {
      this.records = new WeakMap();
    }

    canClick(el, now, cooldownMs, maxRetries) {
      const rec = this.records.get(el);
      if (!rec) return true;
      if (rec.count >= maxRetries) return false;
      return now - rec.lastAt >= cooldownMs;
    }

    markClicked(el, now) {
      const rec = this.records.get(el) || { count: 0, lastAt: 0 };
      this.records.set(el, { count: rec.count + 1, lastAt: now });
    }
  }

  // =========================================================================
  // 3. 配置持久化与核心控制器
  // =========================================================================

  function loadConfig() {
    try {
      let raw = null;
      if (typeof GM_getValue === 'function') {
        raw = GM_getValue(STORAGE_KEY, null);
      } else if (typeof window !== 'undefined' && window.localStorage) {
        raw = window.localStorage.getItem(STORAGE_KEY);
      }
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return { ...DEFAULT_CONFIG, ...parsed };
    } catch (_) {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(config) {
    try {
      const payload = JSON.stringify(config);
      if (typeof GM_setValue === 'function') {
        GM_setValue(STORAGE_KEY, payload);
      } else if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, payload);
      }
    } catch (_) {
      // 忽略存储不可用异常
    }
  }

  function formatTime(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  class AutoPermitController {
    constructor(onStateChange) {
      this.config = loadConfig();
      this.guard = new ClickGuard();
      this.warnedBlocked = new WeakSet();
      this.logs = [];
      this.clickCount = 0;
      this.debounceTimer = null;
      this.firstPendingAt = 0;
      this.intervalTimer = null;
      this.observer = null;
      this.lastRouteHref =
        typeof window !== 'undefined' && window.location ? window.location.href : '';
      this.boundRouteSync = () => this.syncRouteState();
      this.boundVisibilityChange = () => {
        if (typeof document !== 'undefined' && !document.hidden) {
          this.syncRouteState();
          if (this.config.enabled) {
            this.scheduleScan(120);
          }
        }
      };
      this.onStateChange = onStateChange || (() => {});
      this.onToast = () => {};
    }

    getLang() {
      return resolveLanguage(this.config);
    }

    getStrings() {
      return I18N[this.getLang()] || I18N.zh;
    }

    getRouteStatus() {
      const loc = typeof window !== 'undefined' ? window.location : null;
      return isAllowedPageRoute(loc, this.config);
    }

    syncRouteState() {
      if (typeof window === 'undefined' || !window.location) return;
      const currentHref = window.location.href;
      if (currentHref !== this.lastRouteHref) {
        this.lastRouteHref = currentHref;
        this.onStateChange();
        if (this.config.enabled && this.getRouteStatus().allowed) {
          this.scheduleScan(250);
        }
      }
    }

    updateConfig(patch) {
      this.config = { ...this.config, ...patch };
      saveConfig(this.config);
      this.onStateChange();
      if (this.config.enabled && this.getRouteStatus().allowed) {
        this.scheduleScan(120);
      }
    }

    resetDefaults() {
      this.config = {
        ...DEFAULT_CONFIG,
        panelMinimized: this.config.panelMinimized,
        advancedExpanded: this.config.advancedExpanded,
        lang: this.config.lang,
      };
      saveConfig(this.config);
      this.addLog({
        type: 'info',
        text: this.getStrings().resetDoneLog,
      });
      this.onStateChange();
    }

    addLog(entry) {
      this.logs.unshift({
        time: formatTime(),
        ...entry,
      });
      if (this.logs.length > MAX_LOGS) {
        this.logs.length = MAX_LOGS;
      }
      this.onStateChange();
    }

    clearLogs() {
      this.logs = [];
      this.onStateChange();
    }

    logDebug(...args) {
      if (this.config.debug) {
        console.log('[Gemini Auto Permit]', ...args);
      }
    }

    inspectButtons() {
      const buttons = collectInteractiveButtons(document);
      const report = [];
      const validCandidates = [];
      const blockedItems = [];
      const now = Date.now();

      for (const el of buttons) {
        if (!isClickableVisible(el)) continue;
        const label = extractButtonLabel(el);
        if (!label) continue;

        const tier = classifyButtonLabel(label, this.config);
        if (!tier) continue;

        const ctx = hasValidPermissionContext(el, this.config);
        const canClick = this.guard.canClick(
          el,
          now,
          this.config.cooldownMs,
          this.config.maxRetriesPerElement
        );

        report.push({
          label,
          tier,
          contextOk: ctx.ok,
          contextReason: ctx.reason,
          canClick,
          tag: el.tagName.toLowerCase(),
        });

        if (ctx.blockedKeyword) {
          blockedItems.push({
            el,
            label,
            blockedKeyword: ctx.blockedKeyword,
            cardContainer: ctx.cardContainer || null,
          });
        }

        if (ctx.ok && canClick) {
          validCandidates.push({
            el,
            label,
            tier,
            contextReason: ctx.reason,
          });
        }
      }

      return { report, validCandidates, blockedItems };
    }

    scanAndAct(triggerSource = 'observer') {
      this.syncRouteState();
      if (!this.config.enabled && triggerSource !== 'manual') return null;

      const t = this.getStrings();
      const routeStatus = this.getRouteStatus();
      if (!routeStatus.allowed) {
        this.logDebug(`跳过扫描(${triggerSource})：当前路由处于静默状态`, routeStatus);
        if (triggerSource === 'manual') {
          this.addLog({
            type: 'info',
            text: t.logRouteMuted(routeStatus.reason),
          });
        }
        return null;
      }

      const { report, validCandidates, blockedItems } = this.inspectButtons();
      if (report.length > 0) {
        this.logDebug(`扫描(${triggerSource}) 命中文本候选:`, report);
      }

      for (const item of blockedItems) {
        const targetKey = item.cardContainer || item.el;
        if (targetKey && !this.warnedBlocked.has(targetKey)) {
          this.warnedBlocked.add(targetKey);
          const warnMsg = t.logBlocked(item.blockedKeyword);
          this.addLog({
            type: 'warn',
            text: warnMsg,
            detail: `excluded_context:${item.blockedKeyword}`,
          });
          if (this.config.showToast) {
            this.onToast(warnMsg, 'warn');
          }
        }
      }

      const chosen = pickBestCandidate(validCandidates, this.config.mode);
      if (!chosen) {
        if (triggerSource === 'manual') {
          this.addLog({
            type: 'info',
            text: t.logManualEmpty(report.length),
          });
        }
        return null;
      }

      const now = Date.now();
      this.guard.markClicked(chosen.el, now);

      try {
        chosen.el.click();
        this.clickCount += 1;
        const tierLabel = chosen.tier === 'always' ? t.tierAlways : t.tierAllow;
        const msg = t.logClicked(chosen.label, tierLabel);
        this.addLog({
          type: 'click',
          tier: chosen.tier,
          text: msg,
          detail: chosen.contextReason,
        });
        if (this.config.showToast) {
          this.onToast(msg, 'success');
        }
        this.logDebug(msg, chosen);
        return chosen;
      } catch (err) {
        this.addLog({
          type: 'error',
          text: t.logClickError(chosen.label, err?.message || err),
        });
        return null;
      }
    }

    scheduleScan(customDelay) {
      this.syncRouteState();
      if (!this.config.enabled || !this.getRouteStatus().allowed) {
        this.firstPendingAt = 0;
        return;
      }
      if (
        typeof document !== 'undefined' &&
        document.hidden &&
        typeof customDelay !== 'number'
      ) {
        return;
      }

      const now = Date.now();
      const isCustom = typeof customDelay === 'number';
      if (!isCustom && !this.firstPendingAt) {
        this.firstPendingAt = now;
      }

      const baseDelay = isCustom
        ? customDelay
        : Math.max(50, Number(this.config.delayMs) || 300);
      const effectiveDelay = isCustom
        ? baseDelay
        : computeDebounceDelay(baseDelay, this.firstPendingAt, now, MAX_DEBOUNCE_WAIT_MS);

      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
      }
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        this.firstPendingAt = 0;
        this.scanAndAct('observer');
      }, effectiveDelay);
    }

    start() {
      if (this.observer) return;

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('popstate', this.boundRouteSync);
        window.addEventListener('hashchange', this.boundRouteSync);
      }
      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', this.boundVisibilityChange);
      }

      this.observer = new MutationObserver((mutations) => {
        if (typeof document !== 'undefined' && document.hidden) return;
        this.syncRouteState();
        if (!this.config.enabled) return;
        for (let i = 0; i < mutations.length; i += 1) {
          const target = mutations[i].target;
          if (target && target.nodeType === 1 && target.id === PANEL_HOST_ID) {
            continue;
          }
          this.scheduleScan();
          break;
        }
      });

      const observeTarget = document.body || document.documentElement;
      if (observeTarget) {
        this.observer.observe(observeTarget, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'style', 'class'],
        });
      }

      // 低频兜底轮询（后台隐藏标签页自动暂停，切回前台时由 visibilitychange 补扫）
      this.intervalTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        this.syncRouteState();
        if (this.config.enabled) {
          this.scanAndAct('interval');
        }
      }, 1400);

      // 初次启动时执行一次扫描
      this.scheduleScan(500);
    }

    stop() {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('popstate', this.boundRouteSync);
        window.removeEventListener('hashchange', this.boundRouteSync);
      }
      if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
        document.removeEventListener('visibilitychange', this.boundVisibilityChange);
      }
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
      if (this.debounceTimer) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      this.firstPendingAt = 0;
      if (this.intervalTimer) {
        clearInterval(this.intervalTimer);
        this.intervalTimer = null;
      }
    }
  }

  // =========================================================================
  // 4. Shadow DOM 悬浮控制面板（零 innerHTML，完全兼容 Gemini Trusted Types）
  // =========================================================================

  const PANEL_CSS = `
    :host {
      all: initial;
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 2147483640;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px;
      color: #e8eaed;
    }
    * { box-sizing: border-box; }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 12px;
      border-radius: 999px;
      background: rgba(28, 30, 35, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #e8eaed;
      cursor: pointer;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
      backdrop-filter: blur(8px);
      user-select: none;
      transition: transform 0.12s ease, border-color 0.15s ease;
    }
    .pill:hover {
      border-color: rgba(138, 180, 248, 0.6);
      transform: translateY(-1px);
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #34a853;
      flex-shrink: 0;
    }
    .dot.paused { background: #9aa0a6; }
    .dot.muted { background: #fbbc04; }
    .badge {
      background: rgba(138, 180, 248, 0.2);
      color: #8ab4f8;
      border-radius: 999px;
      padding: 1px 7px;
      font-size: 11px;
      font-weight: 600;
    }
    .card {
      width: 326px;
      max-height: min(82vh, 640px);
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.18) transparent;
      background: rgba(24, 26, 31, 0.96);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 14px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
      backdrop-filter: blur(12px);
      padding: 12px 14px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      font-size: 13.5px;
    }
    .ver-tag {
      font-size: 10.5px;
      font-weight: 500;
      color: #9aa0a6;
      background: rgba(255, 255, 255, 0.07);
      border-radius: 5px;
      padding: 1px 5px;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .icon-btn {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #bdc1c6;
      border-radius: 6px;
      padding: 2px 8px;
      cursor: pointer;
      font-size: 11.5px;
      transition: color 0.15s ease, border-color 0.15s ease, background 0.15s ease;
    }
    .icon-btn:hover {
      color: #fff;
      border-color: rgba(255, 255, 255, 0.35);
      background: rgba(255, 255, 255, 0.09);
    }
    .route-banner {
      background: rgba(251, 188, 4, 0.13);
      border: 1px solid rgba(251, 188, 4, 0.35);
      color: #fde293;
      border-radius: 8px;
      padding: 6px 9px;
      font-size: 11.5px;
      line-height: 1.45;
      margin-bottom: 8px;
    }
    .switch-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 5px 6px;
      margin: 0 -6px 3px;
      border-radius: 8px;
      cursor: pointer;
      user-select: none;
      transition: background 0.12s ease;
    }
    .switch-row:hover {
      background: rgba(255, 255, 255, 0.04);
    }
    .switch-label {
      color: #d6dae0;
      font-size: 12.5px;
      line-height: 1.35;
    }
    .switch {
      position: relative;
      display: inline-block;
      width: 34px;
      height: 19px;
      flex-shrink: 0;
    }
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
      position: absolute;
    }
    .slider {
      position: absolute;
      inset: 0;
      background: rgba(255, 255, 255, 0.16);
      border-radius: 999px;
      transition: background 0.18s ease;
    }
    .slider::before {
      content: "";
      position: absolute;
      width: 13px;
      height: 13px;
      left: 3px;
      bottom: 3px;
      background: #e8eaed;
      border-radius: 50%;
      transition: transform 0.18s ease, background 0.18s ease;
    }
    .switch input:checked + .slider {
      background: #8ab4f8;
    }
    .switch input:checked + .slider::before {
      transform: translateX(15px);
      background: #131519;
    }
    .strategy-block {
      margin: 6px 0 8px;
    }
    .field-label {
      display: block;
      color: #9aa0a6;
      font-size: 11.5px;
      margin-bottom: 5px;
    }
    .seg-group {
      display: flex;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 8px;
      padding: 2px;
      gap: 2px;
    }
    .seg-btn {
      flex: 1;
      border: none;
      background: transparent;
      color: #aeb3bc;
      font-size: 11.5px;
      font-weight: 500;
      padding: 5px 4px;
      border-radius: 6px;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .seg-btn:hover {
      color: #e8eaed;
    }
    .seg-btn.active {
      background: rgba(138, 180, 248, 0.22);
      color: #8ab4f8;
      font-weight: 600;
    }
    .adv-toggle {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.09);
      color: #bdc1c6;
      border-radius: 8px;
      padding: 6px 9px;
      font-size: 12px;
      cursor: pointer;
      margin: 6px 0;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .adv-toggle:hover {
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.18);
    }
    .adv-left {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .adv-badge {
      font-size: 10.5px;
      color: #fde293;
      background: rgba(251, 188, 4, 0.18);
      border-radius: 999px;
      padding: 1px 6px;
    }
    .adv-body {
      background: rgba(0, 0, 0, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 9px;
      padding: 8px 10px;
      margin-bottom: 8px;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 5px;
    }
    .row label { color: #d6dae0; font-size: 12px; }
    input[type="number"], input[type="text"] {
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.15);
      color: #e8eaed;
      border-radius: 6px;
      padding: 4px 7px;
      font-size: 12px;
      outline: none;
    }
    input[type="number"]:focus, input[type="text"]:focus {
      border-color: #8ab4f8;
    }
    .kw-block {
      margin-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .kw-label {
      color: #9aa0a6;
      font-size: 11.5px;
      margin-top: 3px;
    }
    .kw-label.warn {
      color: #fdd663;
    }
    .kw-block input[type="text"] { width: 100%; }
    .reset-wrap {
      margin-top: 8px;
      display: flex;
      justify-content: flex-end;
    }
    .reset-btn {
      background: transparent;
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #9aa0a6;
      border-radius: 6px;
      padding: 3px 9px;
      font-size: 11.5px;
      cursor: pointer;
    }
    .reset-btn:hover {
      color: #e8eaed;
      border-color: rgba(255, 255, 255, 0.3);
    }
    .reset-btn.confirm {
      color: #f28b82;
      border-color: rgba(242, 139, 130, 0.55);
      background: rgba(234, 67, 53, 0.14);
    }
    .actions {
      display: flex;
      gap: 7px;
      margin-top: 6px;
      margin-bottom: 10px;
    }
    .btn {
      flex: 1;
      border: none;
      border-radius: 7px;
      padding: 6px 8px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      background: rgba(138, 180, 248, 0.18);
      color: #8ab4f8;
      transition: background 0.15s ease;
    }
    .btn:hover { background: rgba(138, 180, 248, 0.28); }
    .btn.secondary {
      background: rgba(255, 255, 255, 0.08);
      color: #cbd0d6;
    }
    .btn.secondary:hover { background: rgba(255, 255, 255, 0.14); }
    .logs-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: #9aa0a6;
      margin-bottom: 5px;
    }
    .logs {
      max-height: 126px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
      background: rgba(0, 0, 0, 0.26);
      border-radius: 8px;
      padding: 6px 8px;
      font-size: 11.5px;
      line-height: 1.45;
    }
    .log-item {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 3px 0;
      border-bottom: 1px dashed rgba(255, 255, 255, 0.06);
      color: #d2d6dc;
      word-break: break-word;
    }
    .log-item:last-child { border-bottom: none; }
    .log-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      margin-top: 5px;
      flex-shrink: 0;
      background: #8ab4f8;
    }
    .log-dot.click { background: #34a853; }
    .log-dot.warn { background: #fbbc04; }
    .log-dot.error { background: #ea4335; }
    .log-dot.info { background: #8ab4f8; }
    .log-content { flex: 1; min-width: 0; }
    .log-time { color: #8ab4f8; margin-right: 5px; font-variant-numeric: tabular-nums; }
    .log-tag {
      display: inline-block;
      margin-left: 4px;
      padding: 0 4px;
      border-radius: 4px;
      font-size: 10px;
      color: #9aa0a6;
      background: rgba(255, 255, 255, 0.07);
    }
    .log-empty { color: #7e8590; text-align: center; padding: 8px 0; }
    .toast {
      position: fixed;
      right: 18px;
      bottom: 62px;
      max-width: 340px;
      background: rgba(24, 26, 31, 0.95);
      border: 1px solid rgba(52, 168, 83, 0.55);
      color: #e8eaed;
      padding: 7px 12px;
      border-radius: 8px;
      font-size: 12.5px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
      pointer-events: none;
      opacity: 0;
      transform: translateY(6px);
      transition: opacity 0.18s ease, transform 0.18s ease;
    }
    .toast.warn {
      border-color: rgba(251, 188, 4, 0.65);
      color: #fde293;
    }
    .toast.show {
      opacity: 1;
      transform: translateY(0);
    }
    .hidden { display: none !important; }
  `;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v !== null && v !== undefined) {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of children) {
      if (typeof child === 'string') {
        node.appendChild(document.createTextNode(child));
      } else if (child) {
        node.appendChild(child);
      }
    }
    return node;
  }

  function parseCsvKeywords(str) {
    return String(str || '')
      .split(/[,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function createSwitchRow(initialText, onChange) {
    const labelSpan = el('span', { className: 'switch-label', text: initialText });
    const checkbox = el('input', {
      type: 'checkbox',
      onChange: (e) => onChange(e.target.checked),
    });
    const switchWrap = el('span', { className: 'switch' }, [
      checkbox,
      el('span', { className: 'slider' }),
    ]);
    const row = el('label', { className: 'switch-row' }, [labelSpan, switchWrap]);
    return { row, labelSpan, checkbox };
  }

  function mountUI(controller) {
    if (document.getElementById(PANEL_HOST_ID)) return;

    const host = document.createElement('div');
    host.id = PANEL_HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = PANEL_CSS;
    shadow.appendChild(styleEl);

    const toastEl = el('div', { className: 'toast' });
    let toastTimer = null;
    controller.onToast = (msg, tone = 'success') => {
      toastEl.textContent = msg;
      toastEl.classList.toggle('warn', tone === 'warn');
      toastEl.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
      }, 2500);
    };

    // 折叠态药丸按钮（保持原有简洁外观）
    const pillDot = el('span', { className: 'dot' });
    const pillLabel = el('span', { text: '自动允许' });
    const pillBadge = el('span', { className: 'badge', text: '0' });
    const pillEl = el(
      'div',
      {
        className: 'pill',
        onClick: () => controller.updateConfig({ panelMinimized: false }),
      },
      [pillDot, pillLabel, pillBadge]
    );

    // 展开态设置卡片
    const headerDot = el('span', { className: 'dot' });
    const headerTitle = el('span', { text: 'Gemini 自动允许' });
    const versionTag = el('span', { className: 'ver-tag', text: `v${SCRIPT_VERSION}` });

    const langBtn = el('button', {
      className: 'icon-btn',
      type: 'button',
      onClick: () => {
        const next = controller.getLang() === 'zh' ? 'en' : 'zh';
        controller.updateConfig({ lang: next });
      },
    });

    const collapseBtn = el('button', {
      className: 'icon-btn',
      type: 'button',
      onClick: () => controller.updateConfig({ panelMinimized: true }),
    });

    const routeBannerEl = el('div', { className: 'route-banner hidden' });

    const enabledSwitch = createSwitchRow('', (checked) =>
      controller.updateConfig({ enabled: checked })
    );
    const chatOnlySwitch = createSwitchRow('', (checked) =>
      controller.updateConfig({ chatRouteOnly: checked })
    );

    // 三段式点击策略选择器
    const strategyTitleEl = el('span', { className: 'field-label' });
    const segButtons = {
      always_first: el('button', {
        className: 'seg-btn',
        type: 'button',
        onClick: () => controller.updateConfig({ mode: 'always_first' }),
      }),
      always_only: el('button', {
        className: 'seg-btn',
        type: 'button',
        onClick: () => controller.updateConfig({ mode: 'always_only' }),
      }),
      allow_only: el('button', {
        className: 'seg-btn',
        type: 'button',
        onClick: () => controller.updateConfig({ mode: 'allow_only' }),
      }),
    };
    const strategyBlock = el('div', { className: 'strategy-block' }, [
      strategyTitleEl,
      el('div', { className: 'seg-group' }, [
        segButtons.always_first,
        segButtons.always_only,
        segButtons.allow_only,
      ]),
    ]);

    // 可折叠高级设置与自定义词条
    const advChevronEl = el('span', { text: '▸' });
    const advTitleEl = el('span');
    const advBadgeEl = el('span', { className: 'adv-badge hidden' });
    const advToggleBtn = el(
      'button',
      {
        className: 'adv-toggle',
        type: 'button',
        onClick: () =>
          controller.updateConfig({ advancedExpanded: !controller.config.advancedExpanded }),
      },
      [el('div', { className: 'adv-left' }, [advChevronEl, advTitleEl]), advBadgeEl]
    );

    const delayLabelEl = el('label');
    const delayInput = el('input', {
      type: 'number',
      min: '50',
      max: '3000',
      step: '50',
      style: 'width: 76px;',
      onChange: (e) => {
        const val = Math.min(3000, Math.max(50, Number(e.target.value) || 300));
        controller.updateConfig({ delayMs: val });
      },
    });

    const strictSwitch = createSwitchRow('', (checked) =>
      controller.updateConfig({ strictContext: checked })
    );
    const toastSwitch = createSwitchRow('', (checked) =>
      controller.updateConfig({ showToast: checked })
    );
    const debugSwitch = createSwitchRow('', (checked) =>
      controller.updateConfig({ debug: checked })
    );

    const excludeKwLabelEl = el('span', { className: 'kw-label warn' });
    const customExcludeInput = el('input', {
      type: 'text',
      onChange: (e) =>
        controller.updateConfig({ customExcludeKeywords: parseCsvKeywords(e.target.value) }),
    });

    const alwaysKwLabelEl = el('span', { className: 'kw-label' });
    const customAlwaysInput = el('input', {
      type: 'text',
      onChange: (e) =>
        controller.updateConfig({ customAlwaysKeywords: parseCsvKeywords(e.target.value) }),
    });

    const allowKwLabelEl = el('span', { className: 'kw-label' });
    const customAllowInput = el('input', {
      type: 'text',
      onChange: (e) =>
        controller.updateConfig({ customAllowKeywords: parseCsvKeywords(e.target.value) }),
    });

    let resetConfirmPending = false;
    let resetConfirmTimer = null;
    const resetBtn = el('button', {
      className: 'reset-btn',
      type: 'button',
      onClick: () => {
        if (!resetConfirmPending) {
          resetConfirmPending = true;
          render();
          if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
          resetConfirmTimer = setTimeout(() => {
            resetConfirmPending = false;
            render();
          }, 3000);
        } else {
          resetConfirmPending = false;
          if (resetConfirmTimer) clearTimeout(resetConfirmTimer);
          controller.resetDefaults();
        }
      },
    });

    const advBodyEl = el('div', { className: 'adv-body hidden' }, [
      el('div', { className: 'row' }, [delayLabelEl, delayInput]),
      strictSwitch.row,
      toastSwitch.row,
      debugSwitch.row,
      el('div', { className: 'kw-block' }, [
        excludeKwLabelEl,
        customExcludeInput,
        alwaysKwLabelEl,
        customAlwaysInput,
        allowKwLabelEl,
        customAllowInput,
      ]),
      el('div', { className: 'reset-wrap' }, [resetBtn]),
    ]);

    const scanBtn = el('button', {
      className: 'btn',
      type: 'button',
      onClick: () => {
        const prevDebug = controller.config.debug;
        controller.config.debug = true;
        controller.scanAndAct('manual');
        controller.config.debug = prevDebug;
      },
    });

    const clearLogsBtn = el('button', {
      className: 'btn secondary',
      type: 'button',
      onClick: () => controller.clearLogs(),
    });

    const logsTitleEl = el('span');
    const logsCountEl = el('span');
    const logsWrap = el('div', { className: 'logs' });

    const cardEl = el('div', { className: 'card' }, [
      el('div', { className: 'header' }, [
        el('div', { className: 'title-wrap' }, [headerDot, headerTitle, versionTag]),
        el('div', { className: 'header-actions' }, [langBtn, collapseBtn]),
      ]),
      routeBannerEl,
      enabledSwitch.row,
      chatOnlySwitch.row,
      strategyBlock,
      advToggleBtn,
      advBodyEl,
      el('div', { className: 'actions' }, [scanBtn, clearLogsBtn]),
      el('div', { className: 'logs-header' }, [logsTitleEl, logsCountEl]),
      logsWrap,
    ]);

    shadow.appendChild(toastEl);
    shadow.appendChild(pillEl);
    shadow.appendChild(cardEl);

    // 支持按 Esc 或点击面板外部自动收起回胶囊态
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !controller.config.panelMinimized) {
        controller.updateConfig({ panelMinimized: true });
      }
    });

    document.addEventListener('pointerdown', (e) => {
      if (controller.config.panelMinimized) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (!path.includes(host) && e.target !== host) {
        controller.updateConfig({ panelMinimized: true });
      }
    });

    const render = () => {
      const cfg = controller.config;
      const t = controller.getStrings();
      const routeStatus = controller.getRouteStatus();
      const isRouteMuted = Boolean(cfg.enabled) && !routeStatus.allowed;

      pillDot.classList.toggle('paused', !cfg.enabled);
      pillDot.classList.toggle('muted', isRouteMuted);
      headerDot.classList.toggle('paused', !cfg.enabled);
      headerDot.classList.toggle('muted', isRouteMuted);

      pillEl.setAttribute('title', t.pillTitle);
      if (!cfg.enabled) {
        pillLabel.textContent = t.pillPaused;
      } else if (isRouteMuted) {
        pillLabel.textContent = t.pillMuted;
      } else {
        pillLabel.textContent = t.pillActive;
      }
      pillBadge.textContent = String(controller.clickCount);

      headerTitle.textContent = t.panelTitle;
      langBtn.textContent = t.langSwitch;
      langBtn.setAttribute('title', t.langSwitchTitle);
      collapseBtn.textContent = t.hideBtn;

      if (isRouteMuted) {
        routeBannerEl.textContent = t.routeMutedBanner;
        routeBannerEl.classList.remove('hidden');
      } else {
        routeBannerEl.classList.add('hidden');
      }

      pillEl.classList.toggle('hidden', !cfg.panelMinimized);
      cardEl.classList.toggle('hidden', cfg.panelMinimized);

      enabledSwitch.labelSpan.textContent = t.enableLabel;
      enabledSwitch.checkbox.checked = Boolean(cfg.enabled);

      chatOnlySwitch.labelSpan.textContent = t.chatOnlyLabel;
      chatOnlySwitch.checkbox.checked = cfg.chatRouteOnly !== false;

      strategyTitleEl.textContent = t.strategyLabel;
      segButtons.always_first.textContent = t.modeAlwaysFirst;
      segButtons.always_only.textContent = t.modeAlwaysOnly;
      segButtons.allow_only.textContent = t.modeAllowOnly;
      for (const [modeKey, btnNode] of Object.entries(segButtons)) {
        btnNode.classList.toggle('active', cfg.mode === modeKey);
      }

      const advOpen = Boolean(cfg.advancedExpanded);
      advChevronEl.textContent = advOpen ? '▾' : '▸';
      advTitleEl.textContent = t.advToggle;
      advBodyEl.classList.toggle('hidden', !advOpen);

      const customTotal =
        (cfg.customExcludeKeywords || []).length +
        (cfg.customAlwaysKeywords || []).length +
        (cfg.customAllowKeywords || []).length;
      if (customTotal > 0) {
        advBadgeEl.textContent = t.advActiveCount(customTotal);
        advBadgeEl.classList.remove('hidden');
      } else {
        advBadgeEl.classList.add('hidden');
      }

      delayLabelEl.textContent = t.delayLabel;
      delayInput.value = String(cfg.delayMs);

      strictSwitch.labelSpan.textContent = t.strictLabel;
      strictSwitch.checkbox.checked = Boolean(cfg.strictContext);

      toastSwitch.labelSpan.textContent = t.toastLabel;
      toastSwitch.checkbox.checked = Boolean(cfg.showToast);

      debugSwitch.labelSpan.textContent = t.debugLabel;
      debugSwitch.checkbox.checked = Boolean(cfg.debug);

      excludeKwLabelEl.textContent = t.excludeKwLabel;
      customExcludeInput.setAttribute('placeholder', t.excludeKwPlaceholder);
      if (shadow.activeElement !== customExcludeInput) {
        customExcludeInput.value = (cfg.customExcludeKeywords || []).join(', ');
      }

      alwaysKwLabelEl.textContent = t.alwaysKwLabel;
      customAlwaysInput.setAttribute('placeholder', t.alwaysKwPlaceholder);
      if (shadow.activeElement !== customAlwaysInput) {
        customAlwaysInput.value = (cfg.customAlwaysKeywords || []).join(', ');
      }

      allowKwLabelEl.textContent = t.allowKwLabel;
      customAllowInput.setAttribute('placeholder', t.allowKwPlaceholder);
      if (shadow.activeElement !== customAllowInput) {
        customAllowInput.value = (cfg.customAllowKeywords || []).join(', ');
      }

      resetBtn.textContent = resetConfirmPending ? t.resetConfirmBtn : t.resetBtn;
      resetBtn.classList.toggle('confirm', resetConfirmPending);

      scanBtn.textContent = t.scanBtn;
      clearLogsBtn.textContent = t.clearLogsBtn;
      logsTitleEl.textContent = t.logsTitle;
      logsCountEl.textContent = t.clicksSummary(controller.clickCount);

      while (logsWrap.firstChild) {
        logsWrap.removeChild(logsWrap.firstChild);
      }
      if (controller.logs.length === 0) {
        logsWrap.appendChild(el('div', { className: 'log-empty', text: t.logsEmpty }));
      } else {
        for (const item of controller.logs.slice(0, 10)) {
          const tone = item.type || 'info';
          const contentChildren = [
            el('span', { className: 'log-time', text: `[${item.time}]` }),
            el('span', { text: item.text }),
          ];
          if (item.detail) {
            contentChildren.push(el('span', { className: 'log-tag', text: item.detail }));
          }
          logsWrap.appendChild(
            el(
              'div',
              {
                className: 'log-item',
                title: item.detail ? `${item.text} (${item.detail})` : item.text,
              },
              [
                el('span', { className: `log-dot ${tone}` }),
                el('div', { className: 'log-content' }, contentChildren),
              ]
            )
          );
        }
      }
    };

    controller.onStateChange = render;
    render();
    (document.documentElement || document.body).appendChild(host);
  }

  function registerMenus(controller) {
    if (typeof GM_registerMenuCommand !== 'function') return;
    const t = controller.getStrings();
    GM_registerMenuCommand(t.menuToggleEnable, () => {
      controller.updateConfig({ enabled: !controller.config.enabled });
    });
    GM_registerMenuCommand(t.menuTogglePanel, () => {
      controller.updateConfig({ panelMinimized: !controller.config.panelMinimized });
    });
    GM_registerMenuCommand(t.menuScanNow, () => {
      controller.scanAndAct('manual');
    });
  }

  // =========================================================================
  // 5. 启动入口 & 测试导出
  // =========================================================================

  function bootstrap() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const controller = new AutoPermitController();
    if (window.top === window.self) {
      mountUI(controller);
      registerMenus(controller);
    }
    controller.start();
    window.__GEMINI_AUTO_PERMIT__ = controller;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      SCRIPT_VERSION,
      DEFAULT_CONFIG,
      I18N,
      resolveLanguage,
      computeDebounceDelay,
      normalizeGeminiPathname,
      isAllowedPageRoute,
      normalizeText,
      isExcludedLabel,
      findMatchedExcludeKeyword,
      classifyButtonLabel,
      isCompanionActionLabel,
      pickBestCandidate,
      extractContainerText,
      extractButtonLabel,
      getNonActionControlReason,
      findSettingsContextReason,
      isIconOnlyCloseButton,
      resolvePermissionCardContainer,
      collectInteractiveButtons,
      hasValidPermissionContext,
      ClickGuard,
      parseCsvKeywords,
    };
  } else {
    bootstrap();
  }
})();
