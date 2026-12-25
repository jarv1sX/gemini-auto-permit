import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const api = require('../gemini-auto-permit.user.js');

const {
  DEFAULT_CONFIG,
  resolveLanguage,
  computeDebounceDelay,
  normalizeGeminiPathname,
  isAllowedPageRoute,
  normalizeText,
  classifyButtonLabel,
  isCompanionActionLabel,
  pickBestCandidate,
  extractButtonLabel,
  getNonActionControlReason,
  findSettingsContextReason,
  isIconOnlyCloseButton,
  collectInteractiveButtons,
  hasValidPermissionContext,
  ClickGuard,
  AutoPermitController,
  parseCsvKeywords,
} = api;

test('文本归一化会清除零宽字符与多余空白', () => {
  assert.equal(normalizeText('  \u200B始终  允许\n'), '始终 允许');
  assert.equal(normalizeText('  Always   Allow  '), 'always allow');
});

test('中文与英文「始终允许」及带工具名的动态文案分类准确', () => {
  const alwaysCases = [
    '始终允许',
    '总是允许',
    '始终允许此工具',
    '始终允许 Desktop Commander',
    'Always allow',
    'Always Allow this tool',
    'Always permit Desktop Commander',
  ];
  for (const label of alwaysCases) {
    assert.equal(classifyButtonLabel(label), 'always', `应识别为 always: ${label}`);
  }
});

test('中文与英文单次「允许」文案分类准确', () => {
  const allowCases = ['允许', '仅允许一次', '仅此次允许', '允许运行', 'Allow', 'Allow once', 'Approve'];
  for (const label of allowCases) {
    assert.equal(classifyButtonLabel(label), 'allow', `应识别为 allow: ${label}`);
  }
});

test('否定、取消与危险操作按钮必须被严格排除', () => {
  const excludedCases = [
    '不允许',
    '始终不允许',
    '拒绝',
    '取消',
    '禁止访问',
    '删除',
    "Don't allow",
    'Do not allow',
    'Deny',
    'Cancel',
    'Always deny',
    'Reject',
  ];
  for (const label of excludedCases) {
    assert.equal(classifyButtonLabel(label), null, `必须排除: ${label}`);
  }
});

test('自定义词条支持扩展 always / allow / exclude 规则', () => {
  const cfg = {
    ...DEFAULT_CONFIG,
    customAlwaysKeywords: ['永久放行'],
    customAllowKeywords: ['Run once'],
    customExcludeKeywords: ['高风险放行'],
  };
  assert.equal(classifyButtonLabel('永久放行', cfg), 'always');
  assert.equal(classifyButtonLabel('Run once', cfg), 'allow');
  assert.equal(classifyButtonLabel('始终允许 高风险放行', cfg), null);
});

test('策略选择器按 always_first / always_only / allow_only 正确决策', () => {
  const candidates = [
    { el: { id: 'b1' }, label: '仅允许一次', tier: 'allow' },
    { el: { id: 'b2' }, label: '始终允许', tier: 'always' },
    { el: { id: 'b3' }, label: '允许', tier: 'allow' },
  ];

  assert.equal(pickBestCandidate(candidates, 'always_first').el.id, 'b2');
  assert.equal(pickBestCandidate(candidates, 'always_only').el.id, 'b2');
  assert.equal(pickBestCandidate(candidates, 'allow_only').el.id, 'b3');

  const onlyAllow = [{ el: { id: 'b1' }, label: '允许', tier: 'allow' }];
  assert.equal(pickBestCandidate(onlyAllow, 'always_first').el.id, 'b1');
  assert.equal(pickBestCandidate(onlyAllow, 'always_only'), null);
});

test('extractButtonLabel 自动跳过 mat-icon 等图标节点文本', () => {
  const mockButton = {
    nodeType: 1,
    tagName: 'BUTTON',
    matches: () => false,
    getAttribute: () => '',
    childNodes: [
      {
        nodeType: 1,
        tagName: 'MAT-ICON',
        matches: (sel) => sel.includes('mat-icon'),
        childNodes: [{ nodeType: 3, nodeValue: 'check_circle' }],
      },
      {
        nodeType: 1,
        tagName: 'SPAN',
        matches: () => false,
        childNodes: [{ nodeType: 3, nodeValue: '始终允许' }],
      },
    ],
  };
  assert.equal(extractButtonLabel(mockButton), '始终允许');
});

test('配套按钮识别与 ClickGuard 冷却/重试上限', () => {
  assert.equal(isCompanionActionLabel('拒绝'), true);
  assert.equal(isCompanionActionLabel('Cancel'), true);
  assert.equal(isCompanionActionLabel('发送消息'), false);

  const guard = new ClickGuard();
  const btn = {};
  assert.equal(guard.canClick(btn, 1000, 3000, 2), true);
  guard.markClicked(btn, 1000);
  // 冷却期内不可再次点击
  assert.equal(guard.canClick(btn, 2500, 3000, 2), false);
  // 超过冷却期允许第 2 次
  assert.equal(guard.canClick(btn, 4500, 3000, 2), true);
  guard.markClicked(btn, 4500);
  // 达到重试上限后即使冷却结束也不再重复点击
  assert.equal(guard.canClick(btn, 10000, 3000, 2), false);
});

test('CSV 关键词解析支持中英文逗号与换行', () => {
  assert.deepEqual(parseCsvKeywords('永久放行，Run once, \n 立即允许 '), [
    '永久放行',
    'Run once',
    '立即允许',
  ]);
});

function makeMockNode({ tagName = 'DIV', text = '', className = '', attrs = {}, children = [], shadowRoot = null } = {}) {
  const node = {
    nodeType: 1,
    tagName,
    className,
    disabled: false,
    hidden: false,
    parentElement: null,
    parentNode: null,
    children: [],
    childNodes: [],
    shadowRoot,
    get textContent() {
      if (text) return text;
      return this.children.map((c) => c.textContent || '').join(' ');
    },
    getAttribute(k) {
      return attrs[k] ?? null;
    },
    matches(selector) {
      const sels = selector.split(',').map((s) => s.trim().toLowerCase());
      const tag = tagName.toLowerCase();
      const classes = className.split(/\s+/).filter(Boolean);
      return sels.some((s) => {
        if (s === tag) return true;
        if (s.startsWith('.') && classes.includes(s.slice(1))) return true;
        const m = s.match(/^\[([^=\]]+)="([^"]+)"\]$/);
        if (m && attrs[m[1]] === m[2]) return true;
        return false;
      });
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement || (cur.parentNode && cur.parentNode.host) || null;
      }
      return false;
    },
    getBoundingClientRect() {
      return { width: 80, height: 32 };
    },
  };

  if (text) {
    node.childNodes.push({ nodeType: 3, nodeValue: text });
  }
  for (const child of children) {
    child.parentElement = node;
    child.parentNode = node;
    node.children.push(child);
    node.childNodes.push(child);
  }
  if (shadowRoot) {
    shadowRoot.host = node;
  }
  return node;
}

test('collectInteractiveButtons 可正常遍历普通元素子树与 Shadow DOM', () => {
  const bDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
  const bAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
  const row = makeMockNode({ tagName: 'DIV', children: [bDeny, bAlways] });

  const subFound = collectInteractiveButtons(row);
  assert.equal(subFound.length, 2, '元素子树内应收集到 2 个按钮');

  const shadowBtn = makeMockNode({ tagName: 'BUTTON', text: '始终允许此工具' });
  const shadowWrap = makeMockNode({ tagName: 'DIV', children: [shadowBtn] });
  const shadowRoot = { nodeType: 11, children: [shadowWrap], childNodes: [shadowWrap], host: null };
  shadowWrap.parentNode = shadowRoot;
  const host = makeMockNode({ tagName: 'DIV', shadowRoot });
  const body = makeMockNode({ tagName: 'BODY', children: [row, host] });
  const doc = { nodeType: 9, body };

  const allFound = collectInteractiveButtons(doc);
  assert.equal(allFound.length, 3, '整页扫描应同时收集普通 DOM 与 Shadow DOM 按钮');
  assert.ok(allFound.includes(shadowBtn), '应包含 Shadow DOM 内的按钮');
});

test('hasValidPermissionContext 在内联卡片与 Shadow DOM 场景下通过，正文区被拦截', () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    getComputedStyle: () => ({ display: 'inline-flex', visibility: 'visible', pointerEvents: 'auto', opacity: '1' }),
  };

  try {
    // 1. 内联卡片（同组有拒绝 + 始终允许）
    const bDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
    const bAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const row = makeMockNode({ tagName: 'DIV', children: [bDeny, bAlways] });
    const card = makeMockNode({ tagName: 'DIV', className: 'card', children: [row] });
    makeMockNode({ tagName: 'BODY', children: [card] });

    const inlineRes = hasValidPermissionContext(bAlways, DEFAULT_CONFIG);
    assert.equal(inlineRes.ok, true, `内联卡片应通过上下文校验，实际: ${inlineRes.reason}`);

    // 2. Shadow DOM 卡片（同组有不允许 + 始终允许此工具）
    const sDeny = makeMockNode({ tagName: 'BUTTON', text: '不允许' });
    const sAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许此工具' });
    const sRow = makeMockNode({ tagName: 'DIV', children: [sDeny, sAlways] });
    const sr = { nodeType: 11, children: [sRow], childNodes: [sRow], host: null };
    sRow.parentNode = sr;
    const sHost = makeMockNode({ tagName: 'DIV', shadowRoot: sr });
    makeMockNode({ tagName: 'BODY', children: [sHost] });

    const shadowRes = hasValidPermissionContext(sAlways, DEFAULT_CONFIG);
    assert.equal(shadowRes.ok, true, `Shadow DOM 应通过上下文校验，实际: ${shadowRes.reason}`);

    // 3. 嵌在 .markdown-main-panel 内的真实 MCP 工具授权卡片（拒绝 + 允许）应通过
    const mcpDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
    const mcpAllow = makeMockNode({ tagName: 'BUTTON', text: '允许' });
    const mcpActions = makeMockNode({ tagName: 'DIV', className: 'actions', children: [mcpDeny, mcpAllow] });
    const mcpCard = makeMockNode({ tagName: 'DIV', className: 'tool-confirm', children: [mcpActions] });
    const mdPanel = makeMockNode({ tagName: 'DIV', className: 'markdown-main-panel', children: [mcpCard] });
    makeMockNode({ tagName: 'BODY', children: [mdPanel] });

    const mcpRes = hasValidPermissionContext(mcpAllow, DEFAULT_CONFIG);
    assert.equal(mcpRes.ok, true, `markdown-main-panel 内含配套按钮的 MCP 卡片应通过，实际: ${mcpRes.reason}`);

    // 4. Markdown 正文内孤立干扰按钮（即便外部同级 div 存在拒绝按钮）必须被拦截
    const decoyBtn = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const mdDiv = makeMockNode({ tagName: 'DIV', className: 'markdown', children: [decoyBtn] });
    const outerDeny = makeMockNode({ tagName: 'BUTTON', text: '不允许' });
    const outerWrap = makeMockNode({ tagName: 'DIV', className: 'decoy-section', children: [mdDiv, outerDeny] });
    makeMockNode({ tagName: 'BODY', children: [outerWrap] });

    const decoyRes = hasValidPermissionContext(decoyBtn, DEFAULT_CONFIG);
    assert.equal(decoyRes.ok, false);
    assert.equal(decoyRes.reason, 'no_permission_context');

    // 5. 代码块内的按钮（即便同组有拒绝）必须被硬屏蔽
    const codeDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
    const codeAllow = makeMockNode({ tagName: 'BUTTON', text: '允许' });
    const preEl = makeMockNode({ tagName: 'PRE', children: [codeDeny, codeAllow] });
    makeMockNode({ tagName: 'BODY', children: [preEl] });

    const codeRes = hasValidPermissionContext(codeAllow, DEFAULT_CONFIG);
    assert.equal(codeRes.ok, false);
    assert.ok(codeRes.reason.startsWith('forbidden_area:pre'));
  } finally {
    globalThis.window = prevWindow;
  }
});

test('isAllowedPageRoute 仅放行对话页与本地测试页，屏蔽自定义/关联应用/设置页', () => {
  assert.equal(normalizeGeminiPathname('/u/0/customize/connectors/'), '/customize/connectors');
  assert.equal(normalizeGeminiPathname('/u/1/app/abc123/'), '/app/abc123');
  assert.equal(normalizeGeminiPathname('/u/0/'), '/');

  const allowedUrls = [
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/app' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/app/1234567890abcdef' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/u/0/app/1234567890abcdef' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/gem/my-gem' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/gem/my-gem/conv123' },
    { protocol: 'file:', hostname: '', pathname: '/D:/test-harness.html' },
    { protocol: 'http:', hostname: 'localhost', pathname: '/test-harness.html' },
  ];
  for (const loc of allowedUrls) {
    const res = isAllowedPageRoute(loc, DEFAULT_CONFIG);
    assert.equal(res.allowed, true, `应放行 ${loc.protocol}//${loc.hostname}${loc.pathname}，实际: ${res.reason}`);
  }

  const blockedUrls = [
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/customize' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/u/0/customize/connectors' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/apps' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/apps/desktop-commander' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/extensions' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/settings' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/connectors/remote-mcp' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/gems/view' },
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/saved-info' },
  ];
  for (const loc of blockedUrls) {
    const res = isAllowedPageRoute(loc, DEFAULT_CONFIG);
    assert.equal(res.allowed, false, `应拦截 ${loc.pathname}，实际: ${res.reason}`);
  }

  // 关闭 chatRouteOnly 时应放行设置页
  const disabledRes = isAllowedPageRoute(
    { protocol: 'https:', hostname: 'gemini.google.com', pathname: '/apps' },
    { ...DEFAULT_CONFIG, chatRouteOnly: false }
  );
  assert.equal(disabledRes.allowed, true);
});

test('关联应用设置页弹窗、权限下拉菜单与开关控件必须被严格拦截', () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    getComputedStyle: () => ({ display: 'inline-flex', visibility: 'visible', pointerEvents: 'auto', opacity: '1' }),
  };

  try {
    // 1. 下拉触发器（aria-haspopup / aria-expanded）必须拦截
    const dropdownTrigger = makeMockNode({
      tagName: 'BUTTON',
      text: '始终允许',
      attrs: { 'aria-haspopup': 'menu', 'aria-expanded': 'false' },
    });
    assert.ok(getNonActionControlReason(dropdownTrigger));
    assert.equal(hasValidPermissionContext(dropdownTrigger, DEFAULT_CONFIG).ok, false);

    // 2. 带选中态的切换按钮（aria-pressed / aria-checked）必须拦截
    const toggleBtn = makeMockNode({
      tagName: 'BUTTON',
      text: '允许',
      attrs: { 'aria-pressed': 'true' },
    });
    assert.ok(getNonActionControlReason(toggleBtn));
    assert.equal(hasValidPermissionContext(toggleBtn, DEFAULT_CONFIG).ok, false);

    // 3. 位于 .cdk-overlay-pane -> mat-menu 内的菜单项「允许」「始终允许」必须拦截
    const menuAllow = makeMockNode({ tagName: 'BUTTON', text: '允许', attrs: { role: 'menuitem' } });
    const menuAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const menuPanel = makeMockNode({
      tagName: 'DIV',
      className: 'mat-mdc-menu-panel',
      attrs: { role: 'menu' },
      children: [menuAllow, menuAlways],
    });
    const overlayPane = makeMockNode({
      tagName: 'DIV',
      className: 'cdk-overlay-pane',
      children: [menuPanel],
    });
    makeMockNode({ tagName: 'BODY', children: [overlayPane] });

    assert.equal(hasValidPermissionContext(menuAllow, DEFAULT_CONFIG).ok, false);
    assert.equal(hasValidPermissionContext(menuAlways, DEFAULT_CONFIG).ok, false);

    // 4. 关联应用详情弹窗（包含 role="switch" 开关 + 断开连接 + 纯图标关闭按钮 X）中的「允许」必须拦截
    const closeIcon = makeMockNode({ tagName: 'MAT-ICON', text: 'close' });
    const closeBtn = makeMockNode({
      tagName: 'BUTTON',
      attrs: { 'aria-label': '关闭' },
      children: [closeIcon],
    });
    assert.equal(isIconOnlyCloseButton(closeBtn), true);

    const switchBtn = makeMockNode({
      tagName: 'BUTTON',
      text: '启用',
      attrs: { role: 'switch', 'aria-checked': 'true' },
    });
    const appAllowBtn = makeMockNode({ tagName: 'BUTTON', text: '允许' });
    const disconnectBtn = makeMockNode({ tagName: 'BUTTON', text: '断开连接' });
    const appDialog = makeMockNode({
      tagName: 'DIV',
      attrs: { role: 'dialog', 'aria-label': '关联应用详情' },
      children: [closeBtn, switchBtn, appAllowBtn, disconnectBtn],
    });
    makeMockNode({ tagName: 'BODY', children: [appDialog] });

    assert.ok(findSettingsContextReason(appAllowBtn));
    const appDialogRes = hasValidPermissionContext(appAllowBtn, DEFAULT_CONFIG);
    assert.equal(appDialogRes.ok, false, `关联应用设置弹窗不应触发，实际: ${appDialogRes.reason}`);

    // 5. 仅含右上角纯图标「关闭」按钮的普通信息卡片，不应把该关闭按钮当成配套拒绝按钮放行
    const infoCloseIcon = makeMockNode({ tagName: 'MAT-ICON', text: 'close' });
    const infoCloseBtn = makeMockNode({
      tagName: 'BUTTON',
      attrs: { 'aria-label': '关闭' },
      children: [infoCloseIcon],
    });
    const infoAllowBtn = makeMockNode({ tagName: 'BUTTON', text: '允许' });
    const infoCard = makeMockNode({
      tagName: 'DIV',
      className: 'info-card',
      children: [infoCloseBtn, infoAllowBtn],
    });
    makeMockNode({ tagName: 'BODY', children: [infoCard] });

    const infoCardRes = hasValidPermissionContext(infoAllowBtn, DEFAULT_CONFIG);
    assert.equal(infoCardRes.ok, false);
    assert.equal(infoCardRes.reason, 'no_permission_context');

    // 6. 对照验证：真正的授权模态弹窗（role="dialog"，无开关/断开连接）仍正常放行
    const realCancel = makeMockNode({ tagName: 'BUTTON', text: '取消' });
    const realAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const realDialog = makeMockNode({
      tagName: 'DIV',
      attrs: { role: 'dialog' },
      children: [realCancel, realAlways],
    });
    makeMockNode({ tagName: 'BODY', children: [realDialog] });

    const realDialogRes = hasValidPermissionContext(realAlways, DEFAULT_CONFIG);
    assert.equal(realDialogRes.ok, true, `真实授权弹窗应放行，实际: ${realDialogRes.reason}`);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('resolveLanguage 支持自动识别浏览器语言与手动指定 zh / en', () => {
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'auto' }, 'zh-CN'), 'zh');
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'auto' }, 'zh-TW'), 'zh');
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'auto' }, 'en-US'), 'en');
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'auto' }, 'ja-JP'), 'en');
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'zh' }, 'en-US'), 'zh');
  assert.equal(resolveLanguage({ ...DEFAULT_CONFIG, lang: 'en' }, 'zh-CN'), 'en');
});

test('computeDebounceDelay 在高频流式变更下受最大等待上限约束', () => {
  // 首次触发直接返回基础延迟
  assert.equal(computeDebounceDelay(300, 0, 1000, 800), 300);
  assert.equal(computeDebounceDelay(300, 1000, 1000, 800), 300);
  // 已等待 250ms：剩余上限 550ms > 300ms，返回 300ms
  assert.equal(computeDebounceDelay(300, 1000, 1250, 800), 300);
  // 已等待 650ms：剩余上限 150ms < 300ms，收敛为 150ms
  assert.equal(computeDebounceDelay(300, 1000, 1650, 800), 150);
  // 已超过 800ms 上限：立即执行（0ms）
  assert.equal(computeDebounceDelay(300, 1000, 1850, 800), 0);
});

test('高危工具 / 卡片正文排除词可精准拦截目标卡片且不误伤相邻卡片', () => {
  const prevWindow = globalThis.window;
  globalThis.window = {
    getComputedStyle: () => ({ display: 'inline-flex', visibility: 'visible', pointerEvents: 'auto', opacity: '1' }),
  };

  try {
    const cfg = {
      ...DEFAULT_CONFIG,
      customExcludeKeywords: ['kill_process', 'write_file'],
    };

    // 同一容器下并存两张卡片：卡片 1 为高危 kill_process，卡片 2 为普通 list_directory
    const highRiskTitle = makeMockNode({
      tagName: 'DIV',
      text: 'Desktop Commander 请求执行工具 kill_process (pid: 1234)',
    });
    const highRiskDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
    const highRiskAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const highRiskRow = makeMockNode({
      tagName: 'DIV',
      children: [highRiskDeny, highRiskAlways],
    });
    const highRiskCard = makeMockNode({
      tagName: 'DIV',
      className: 'card',
      children: [highRiskTitle, highRiskRow],
    });

    const safeTitle = makeMockNode({
      tagName: 'DIV',
      text: 'Desktop Commander 请求执行工具 list_directory',
    });
    const safeDeny = makeMockNode({ tagName: 'BUTTON', text: '拒绝' });
    const safeAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
    const safeRow = makeMockNode({
      tagName: 'DIV',
      children: [safeDeny, safeAlways],
    });
    const safeCard = makeMockNode({
      tagName: 'DIV',
      className: 'card',
      children: [safeTitle, safeRow],
    });

    const stage = makeMockNode({
      tagName: 'DIV',
      attrs: { id: 'stage' },
      children: [highRiskCard, safeCard],
    });
    makeMockNode({ tagName: 'BODY', children: [stage] });

    const highRiskRes = hasValidPermissionContext(highRiskAlways, cfg);
    assert.equal(highRiskRes.ok, false, '命中 kill_process 的高危卡片必须被拦截');
    assert.equal(highRiskRes.blockedKeyword, 'kill_process');
    assert.equal(highRiskRes.reason, 'excluded_context:kill_process');

    const safeRes = hasValidPermissionContext(safeAlways, cfg);
    assert.equal(safeRes.ok, true, `相邻安全卡片不应被误伤，实际: ${safeRes.reason}`);

    // Shadow DOM 授权卡片命中排除词同样应被拦截
    const sDesc = makeMockNode({ tagName: 'DIV', text: 'Tool call: write_file to config.json' });
    const sDeny = makeMockNode({ tagName: 'BUTTON', text: '不允许' });
    const sAllow = makeMockNode({ tagName: 'BUTTON', text: '允许' });
    const sRow = makeMockNode({ tagName: 'DIV', children: [sDeny, sAllow] });
    const sWrap = makeMockNode({ tagName: 'DIV', children: [sDesc, sRow] });
    const sr = { nodeType: 11, children: [sWrap], childNodes: [sWrap], host: null };
    sWrap.parentNode = sr;
    const sHost = makeMockNode({ tagName: 'DIV', shadowRoot: sr });
    makeMockNode({ tagName: 'BODY', children: [sHost] });

    const shadowBlocked = hasValidPermissionContext(sAllow, cfg);
    assert.equal(shadowBlocked.ok, false);
    assert.equal(shadowBlocked.blockedKeyword, 'write_file');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('AutoPermitController 在窗口最小化或后台标签页 (document.hidden = true) 时仍能自动点击允许', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevMutationObserver = globalThis.MutationObserver;

  let observerCallback = null;
  globalThis.MutationObserver = class MockMutationObserver {
    constructor(cb) {
      observerCallback = cb;
    }
    observe() {}
    disconnect() {}
  };

  const bDeny = makeMockNode({ tagName: 'BUTTON', text: '不允许' });
  let clickedCount = 0;
  const bAlways = makeMockNode({ tagName: 'BUTTON', text: '始终允许' });
  bAlways.click = () => {
    clickedCount += 1;
  };
  const cardRow = makeMockNode({ tagName: 'DIV', children: [bDeny, bAlways] });
  const card = makeMockNode({ tagName: 'DIV', className: 'card', children: [cardRow] });
  const body = makeMockNode({ tagName: 'BODY', children: [card] });

  globalThis.window = {
    location: {
      protocol: 'https:',
      hostname: 'gemini.google.com',
      pathname: '/app/test-chat',
      href: 'https://gemini.google.com/app/test-chat',
    },
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({
      display: 'inline-flex',
      visibility: 'visible',
      pointerEvents: 'auto',
      opacity: '1',
    }),
  };

  globalThis.document = {
    nodeType: 9,
    hidden: true,
    body,
    documentElement: body,
    addEventListener() {},
    removeEventListener() {},
  };

  const controller = new AutoPermitController();
  controller.config.delayMs = 50;

  try {
    controller.start();
    // 取消初次启动的 500ms 扫描，模拟在最小化状态下由 MutationObserver 新触发授权卡片
    if (controller.debounceTimer) {
      clearTimeout(controller.debounceTimer);
      controller.debounceTimer = null;
    }

    assert.ok(typeof observerCallback === 'function', '应注册 MutationObserver 回调');
    observerCallback([{ target: card }]);

    await new Promise((resolve) => setTimeout(resolve, 90));
    assert.equal(clickedCount, 1, 'document.hidden 为 true 时仍应自动点击「始终允许」');
    assert.equal(controller.clickCount, 1);
  } finally {
    controller.stop();
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.MutationObserver = prevMutationObserver;
  }
});
