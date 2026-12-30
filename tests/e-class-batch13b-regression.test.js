/* E 类切除第十三批轨B 回归：content.js 余段（账号识别链/保留路径/
 * 全局守卫/路由轮询等）自有重写后口径不变。全部用源码切片真执行，
 * 不是静态扫描；改前金标准 fixture 逐项对照一致（见交付报告）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const ct = fs.readFileSync(path.join(__dirname, '..', 'src/content.js'), 'utf8');
const slice = (a, b) => {
  const s = ct.indexOf(a), e = ct.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return ct.slice(s, e);
};
function extractFn(name) {
  const i = ct.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name);
  let d = 0;
  for (let k = ct.indexOf('{', i); k < ct.length; k++) {
    if (ct[k] === '{') d++;
    else if (ct[k] === '}' && --d === 0) return ct.slice(i, k + 1);
  }
  throw new Error(name);
}
const HELPERS = ['realClickOnly', 'badgeFlatText', 'bkInsideBtn', 'bkHoverOpenOk', 'bkEscCloseOk',
  'scrollBehaviorFor', 'rankHotkeyStopOk', 'rankRefocusOk', 'a2eClickOk', 'resizeRelayoutOk',
  'panelAvatarErrorOk', 'panelKeyActivateOk', 'listFocusHandleOf', 'routeSyncKind', 'hashCloseOk',
  'findSwitcherBtn', 'profileNavHandle', 'mainNavHandle'].map(extractFn).join('\n');
const CONSTS = ['PROFILE_ARIA_SEL', 'ACCOUNT_MENU_SEL'].map((name) => {
  const i = ct.indexOf('const ' + name + ' =');
  assert.ok(i >= 0, name);
  return ct.slice(i, ct.indexOf(';', i) + 1);
}).join('\n');
const run = (code, sb) => {
  const pre = (code.includes('const PROFILE_ARIA_SEL') ? '' : CONSTS) + '\n' + HELPERS + '\n';
  vm.runInNewContext(pre + code, sb);
  return sb;
};

ok('syncTipAria/保留路径/私密页签识别：aria 同步、保留段过滤、识别链顺序', () => {
  const mkBtn = (tip, aria) => ({ attrs: aria ? { 'data-xam-tt': tip, 'aria-label': aria } : { 'data-xam-tt': tip },
    getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; } });
  const btns = [mkBtn('展开'), mkBtn(''), mkBtn('关闭', '已有')];
  const link = (href) => ({ getAttribute: () => href });
  let docImpl = null;
  const sb = run(slice('  function syncTipAria(rootEl) {', '  function quotaNotice(text) {')
    + '\nthis.__api={syncTipAria,extractSingleSegmentHandle,detectGrokTabHandle,RESERVED_X_PATHS:[...RESERVED_X_PATHS].sort()};',
    { console, document: { querySelector: (s) => docImpl.q(s), querySelectorAll: (s) => docImpl.qa(s) } });
  sb.__api.syncTipAria({ querySelectorAll: () => btns.filter((b) => !b.attrs['aria-label']) });
  sb.__api.syncTipAria(null);
  assert.strictEqual(btns[0].attrs['aria-label'], '展开');
  assert.ok(!btns[1].attrs['aria-label'] && btns[2].attrs['aria-label'] === '已有');
  assert.strictEqual(sb.__api.RESERVED_X_PATHS.length, 31);
  const hrefs = ['/Stone', '/home', '/HOME', '/lists', '/hashtag', '/a/b', '', null, ' /Bob_1 ', '/grok'];
  assert.deepStrictEqual(hrefs.map((h) => sb.__api.extractSingleSegmentHandle(h)),
    ['Stone', null, null, null, 'hashtag', 'a', null, null, 'Bob_1', null]);
  const scenarios = [
    { q: () => link('/Me'), qa: () => [] },
    { q: () => link('/home'), qa: (s) => s.includes('aria-label') ? [link('/home'), link('/Alice')] : [] },
    { q: () => null, qa: (s) => s.includes('aria-label') ? [] : [{ querySelector: () => ({}), querySelectorAll: () => [link('/home'), link('/Bob')] }] },
    { q: () => null, qa: () => [] },
  ];
  assert.deepStrictEqual(scenarios.map((sc) => { docImpl = sc; return sb.__api.detectGrokTabHandle(); }),
    ['Me', 'Alice', 'Bob', null]);
});

ok('RESERVED 派生/handleFromHref：单一数据源+hashtag、单段口径不变', () => {
  const top = slice('  const RESERVED_X_PATHS = new Set([', '  function extractSingleSegmentHandle(href) {');
  const resSeg = ct.slice(ct.indexOf('  const RESERVED ='), ct.indexOf('  function handleFromHref(href) {'));
  const seg = slice('  function handleFromHref(href) {', '  // r54b User-Name');
  const sb = run(top + resSeg + seg + '\nthis.__api={handleFromHref,keys:Object.keys(RESERVED).sort()};', { console });
  assert.strictEqual(sb.__api.keys.length, 32);
  assert.ok(sb.__api.keys.includes('hashtag') && sb.__api.keys.includes('lists'));
  const hrefs = ['/Stone', '/home', '/hashtag', '/a/b', '', null, 'Stone', '//Bob', '/Bob?x=1', '/Bob#y', '/'];
  assert.deepStrictEqual(hrefs.map((h) => sb.__api.handleFromHref(h)),
    ['Stone', '', '', '', '', '', 'Stone', 'Bob', 'Bob', 'Bob', '']);
});

ok('updateBadge：分段 HTML/aria 纯文本/签名/配色逐字不变', () => {
  const seg = slice('  function updateBadge(el) {', '  /* ---------- 互关标记');
  const mkEl = () => ({ dataset: {}, textContent: '', innerHTML: '', attrs: {},
    style: { props: {}, setProperty(k, v) { this.props[k] = v; } },
    setAttribute(k, v) { this.attrs[k] = v; } });
  const runCase = (S, authors, yst, handle) => {
    const el = mkEl(); el.dataset.handle = handle;
    run(seg + '\nthis.__api={updateBadge};', { console, S, state: { authors },
      t: (s) => s, yesterdayCountOf: () => yst, fmtFans: String, window: {} }).__api.updateBadge(el);
    return el;
  };
  const a = runCase({}, { stone: { post: [1, 2], reply: [1], rt: [], fc: 10 } }, 3, 'stone');
  assert.strictEqual(a.attrs['aria-label'], '📝今发2 昨发3 评1');
  assert.ok(a.innerHTML.includes('今发2') && a.innerHTML.includes('昨发3'));
  assert.strictEqual(a.style.props.color, '#1d9bf0');
  const b = runCase({ badgeShowYesterday: false, badgeShowRt: true },
    { stone: { post: [], reply: [], rt: [1, 2, 3], fc: 9 } }, null, 'stone');
  assert.strictEqual(b.attrs['aria-label'], '📝发0 评0 转3');
  const c = runCase({}, {}, null, 'ghost');
  assert.strictEqual(c.attrs['aria-label'], '📝今发– 昨发– 评–');
  assert.strictEqual(c.style.props.color, '#8899a6');
});

ok('bindBookmarkFolders：悬停 containment/拖拽合成守卫/Esc 分层回焦', () => {
  const seg = slice('  function bindBookmarkFolders() {', '  function dropBookmarkFolders() {');
  const log = []; const listeners = {};
  const btn = { contains: (n) => n === 'child' };
  const sb = { console, S: {},
    bkLoadCache: () => log.push('load'), bkFindBtn: (t) => (t === 'btn' ? btn : null),
    bkOpenFor: () => log.push('open'), bkScheduleHide: () => log.push('schedHide'),
    bkHideNow: () => log.push('hideNow'), tweetIdOf: () => '123',
    document: { addEventListener: (t, f) => { listeners[t] = f; } },
    window: { addEventListener: (t, f) => { listeners['w:' + t] = f; } },
    setTimeout: (f, ms) => { log.push('timer:' + ms); f(); return 1; },
    clearTimeout: (id) => log.push('clear:' + id),
    requestAnimationFrame: (f) => { f(); return 1; }, bkPosition: () => log.push('pos') };
  run('let bkBOUND=false,bkHideT=7,bkOpenT=8,bkWrap={style:{display:"block"}},bkHost="host",'
    + 'bkAnchor={isConnected:true,closest:()=>null,focus:(o)=>__log.push("focus:"+o.preventScroll)},bkTweet="123";\n'
    + seg + '\nthis.__api={bindBookmarkFolders};', Object.assign(sb, { __log: log }));
  sb.__api.bindBookmarkFolders(); sb.__api.bindBookmarkFolders();
  const fire = (t, e) => listeners[t](Object.assign({ stopPropagation: () => log.push('stopProp') }, e));
  fire('mouseover', { target: 'btn', buttons: 0, isTrusted: true, relatedTarget: null });
  fire('mouseover', { target: 'btn', buttons: 1, isTrusted: true });
  fire('mouseover', { target: 'btn', buttons: 0, isTrusted: false });
  fire('mouseover', { target: 'btn', buttons: 0, isTrusted: true, relatedTarget: 'child' });
  fire('mouseout', { target: 'btn', isTrusted: true, relatedTarget: 'child' });
  fire('mouseout', { target: 'btn', isTrusted: true, relatedTarget: null });
  fire('pointerdown', { target: 'x', isTrusted: true, composedPath: () => [] });
  const esc = (extra) => fire('keydown', Object.assign({ key: 'Escape', isTrusted: true, composedPath: () => [] }, extra));
  esc({}); esc({ isTrusted: false }); esc({ isComposing: true }); esc({ keyCode: 229 });
  esc({ composedPath: () => [{ matches: (s) => s === 'dialog[open]' }] });
  fire('w:scroll', { isTrusted: true }); fire('w:resize', { isTrusted: false });
  assert.deepStrictEqual(log, ['load', 'clear:7', 'clear:8', 'timer:320', 'open',
    'clear:1', 'schedHide', 'hideNow', 'stopProp', 'hideNow', 'focus:true', 'pos']);
});

ok('scrollBehavior/reduced-motion 与热榜设置守卫/aria/回焦', () => {
  const seg = slice('  const scrollBehavior = () =>', '  function rankBackVisible(v) {');
  const vals = [undefined, () => ({ matches: true }), () => ({ matches: false })]
    .map((mm) => run(seg + '\nthis.__api={scrollBehavior};', { console, window: { matchMedia: mm } }).__api.scrollBehavior());
  assert.deepStrictEqual(vals, ['smooth', 'instant', 'smooth']);

  const rseg = slice('  function ensureRankSettings() {', '  // ③ 广告过滤');
  const log = []; const listeners = {};
  const mkEl = (name) => ({ name, hidden: false, innerHTML: '', attrs: {}, style: {}, children: [], classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
    focus: () => log.push('focus:' + name),
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, f) { (listeners[name + ':' + t] = listeners[name + ':' + t] || []).push(f); },
    appendChild(c) { this.children.push(c); },
    querySelector(sel) { return this._q && this._q[sel] ? this._q[sel] : mkEl(name + '>' + sel); },
    querySelectorAll: () => [], getRootNode: () => ({ activeElement: null }),
    getBoundingClientRect: () => ({ left: 100, right: 300, top: 50, bottom: 400, width: 254, height: 280 }) });
  const gear = mkEl('gear');
  const sb = { console, t: (s) => s,
    S: { rankLimit: 8, rankMinViews: 0, panelEdgeHide: true, rankScopes: {}, rankCols: {} },
    SET: { saveSettings: (p) => log.push('save:' + JSON.stringify(p)) },
    syncTipAria: () => {}, renderRank: (v) => log.push('renderRank:' + v),
    detectTheme: () => 'light',
    rankClampInt: (v, lo, hi, d) => Math.max(lo, Math.min(hi, parseInt(v, 10) || d)),
    updatePanelEdgeBtn: () => {}, glanceState: { stars: {}, done: {}, ignored: {} }, glanceSaveState: () => {}, glanceIsMutual: () => false, showDiag: false, glanceClearMarks: () => {},
    document: { createElement: (tag) => { const el = mkEl(tag); el._q = { '[data-setact="close"]': mkEl('close') }; return el; } },
    window: { innerWidth: 1200, innerHeight: 800 } };
  run('let rankSetEl=null; const rankRoot={appendChild:()=>__log.push("append")};'
    + 'const rankWrap={classList:{toggle:()=>{}},querySelector:()=>__gear,getBoundingClientRect:()=>({left:100,right:300,top:50,bottom:400})};\n'
    + rseg + '\nthis.__api={toggleRankSettings,hideRankSettings,get rankSetEl(){return rankSetEl}};',
    Object.assign(sb, { __log: log, __gear: gear }));
  sb.__api.toggleRankSettings();
  assert.strictEqual(gear.attrs['aria-expanded'], 'true');
  assert.strictEqual(sb.__api.rankSetEl.hidden, false);
  const fireSet = (t, e) => (listeners['div:' + t] || []).forEach((f) => f(e));
  for (const t of ['keydown', 'keypress', 'keyup']) {
    let stopped = false;
    fireSet(t, { target: { tagName: 'INPUT' }, key: 'a', stopPropagation: () => { stopped = true; } });
    assert.ok(stopped, t + ' 输入隔离');
    stopped = false;
    fireSet(t, { target: { tagName: 'INPUT' }, key: 'Escape', stopPropagation: () => { stopped = true; } });
    assert.ok(!stopped, t + ' Esc 放行');
  }
  const chg = (attrs, val, trusted) => fireSet('change',
    { target: { value: val, checked: true, getAttribute: (k) => attrs[k] ?? null }, isTrusted: trusted });
  chg({ 'data-set': 'limit' }, '99', true);
  chg({ 'data-set': 'limit' }, '5', false);
  assert.ok(log.includes('save:{"rankLimit":20}') && !log.includes('save:{"rankLimit":5}'));
  sb.__api.toggleRankSettings();
  assert.strictEqual(sb.__api.rankSetEl.hidden, true);
  assert.strictEqual(gear.attrs['aria-expanded'], 'false');
  assert.ok(log.includes('focus:gear'), '再点齿轮关回焦');
});

ok('a2e 委托/decorateAiBtn aria 成对/结果卡真实点击守卫', () => {
  const log = []; const listeners = {};
  run(slice("  document.addEventListener('click', (e) => {\n    const t = e.target && e.target.closest ? e.target.closest('.xam-a2e-btn') : null;",
    '  // 内容变化文案即时跟随'),
  { console, document: { addEventListener: (t, f) => { listeners[t] = f; } },
    toolbarOfBtn: (t) => (t === 'btn' ? 'bar' : null), a2eRun: (b, t) => log.push('run:' + b + ':' + t) });
  const fire = (tgt, trusted) => listeners.click({ target: tgt, isTrusted: trusted,
    preventDefault: () => log.push('pd'), stopPropagation: () => log.push('sp') });
  fire({ closest: () => 'btn' }, true); fire({ closest: () => 'btn' }, false); fire({ closest: () => null }, true);
  assert.deepStrictEqual(log, ['pd', 'sp', 'run:bar:btn']);

  const btns = [];
  const sb2 = run(slice('  function decorateAiBtn(bar, mode) {', '  // 「重写」钮')
    + '\nthis.__api={decorateAiBtn};', { console, t: (s) => s,
    composerBoxOf: () => ({ querySelector: () => null }), injectAiBtnStyle: () => {},
    document: { createElement: () => { const b = { attrs: {}, dataset: {}, label: { textContent: '' },
      setAttribute(k, v) { this.attrs[k] = v; }, querySelector: () => b.label }; btns.push(b); return b; } },
    A2E_BTN_CSS: 'CSS;', aiBtnColors: () => 'COLOR;', detectTheme: () => 'dark',
    composerActionIcon: (n) => '<svg ' + n + '>' });
  const bar = { appendChild() {} };
  sb2.__api.decorateAiBtn(bar, 'post'); sb2.__api.decorateAiBtn(bar, 'reply');
  assert.deepStrictEqual(btns.map((b) => [b.attrs['aria-label'], b.attrs['aria-haspopup'], b.attrs['aria-expanded'], b.dataset.xamMode]),
    [['生成发帖选题', 'menu', 'false', 'post'], ['AI 起草回复', 'menu', 'false', 'reply']]);

  const mkEl = (tag) => ({ tag, children: [], style: {}, dataset: {}, textContent: '', disabled: false,
    isConnected: true, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; }, appendChild(c) { this.children.push(c); },
    addEventListener(t, f) { (this._l = this._l || {})[t] = f; }, remove() {} });
  const clog = []; const cards = [];
  const seg = slice('  let aiCardEl = null;', '  // 扩展在 chrome://extensions')
    + slice('  let ideaCardEl = null;', '  /* ---------- 文案优化')
    + slice('  let optCardEl = null;', '  // 发帖框专用菜单');
  const sb3 = run('let aiCardEl=null,ideaCardEl=null,optCardEl=null;\n'
    + seg.replace(/let (aiCardEl|ideaCardEl|optCardEl) = null;/g, '')
    + '\nthis.__api={showAiCard,showIdeaCard,showOptimizeCard};', { console, t: (s) => s,
    makeResultCard: () => ({ c: mkEl('card'), hd: mkEl('hd'), dark: false }),
    document: { createElement: mkEl, documentElement: { appendChild: (c) => cards.push(c) }, activeElement: null },
    copyTextShared: () => Promise.resolve(true), renderToast: (m) => clog.push('toast:' + m),
    aiCall: (s, u, cb) => { clog.push('aiCall'); cb('草稿X', null); },
    insertReply: (tb, text, cb) => { clog.push('insert:' + text); if (cb) cb(true); },
    wrapU: (k, v) => v, styleNotes: () => '', aiCfg: { notes: '' } });
  const clickAll = (card, trusted) => { const walk = (el) => { (el.children || []).forEach(walk);
    if (el._l && el._l.click) el._l.click({ isTrusted: trusted }); }; walk(card); };
  sb3.__api.showAiCard('标题', '正文', '填入', () => clog.push('action'));
  clickAll(cards[0], false); assert.deepStrictEqual(clog, [], '合成 click 不动作');
  clickAll(cards[0], true); assert.ok(clog.includes('action'));
  sb3.__api.showIdeaCard('选题', ['块1'], 'toolbar', 'raw');
  const n1 = clog.length; clickAll(cards[1], false);
  assert.strictEqual(clog.length, n1, '合成 click 不扩写刷 AI');
  clickAll(cards[1], true); assert.ok(clog.includes('aiCall'));
  sb3.__api.showOptimizeCard('优化', { diag: 'D', main: 'M', altA: 'A', altB: 'B' }, 'toolbar', 'raw');
  const n2 = clog.length; clickAll(cards[2], false);
  assert.strictEqual(clog.length, n2, '合成 click 不替换草稿');
  clickAll(cards[2], true); assert.ok(clog.includes('insert:M'));
});

ok('resize 合并/面板头像 error/拖尾 click/键盘激活/render 焦点恢复', () => {
  const log = []; let handler = null; const timers = [];
  run(slice('  let layoutTimer = null;', '  /* 昨日发帖数'), { console,
    window: { addEventListener: (t, f) => { handler = f; } },
    setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; },
    applyPanelLayout: () => log.push('panel'), applyRankLayout: () => log.push('rank'),
    scheduleScan: (v) => log.push('scan:' + v) });
  handler({ isTrusted: false }); handler({ isTrusted: true }); handler({ isTrusted: true });
  assert.deepStrictEqual(timers.map((t) => t[1]), [200]);
  timers[0][0](); assert.deepStrictEqual(log, ['panel', 'rank', 'scan:0']);

  const plog = []; const listeners = {};
  const wrap = { addEventListener: (t, f) => { listeners[t] = listeners[t] || []; listeners[t].push(f); },
    querySelector: () => null, classList: { toggle: () => {} } };
  const sb = { console, t: (s) => s, wrap, panelKb: new WeakSet(),
    panelChrome: null, state: { ui: { collapsed: false } }, host: { style: {} },
    setPanelTab: (k) => plog.push('tab:' + k), togglePanelEdge: () => {},
    renderRank: () => plog.push('rank'), toggleRankSettings: () => {}, rankGoBack: () => {},
    startSync: () => {}, refreshAutoLink: () => {}, renderToast: () => {},
    renderDiag: () => plog.push('diag'), hideRankSettings: () => plog.push('hideSet'),
    clearRankLink: () => plog.push('clearLink'), applyCollapsed: () => plog.push('collapsed'),
    composerModalOpen: () => false, persist: () => {}, scheduleScan: () => {},
    scheduleRender: () => {}, recMap: new Map(), stats: {}, UI_KEY: 'ui',
    SET: { saveSettings: () => {} }, S: {},
    chrome: { storage: { local: { set: () => plog.push('store') } }, runtime: { sendMessage: () => {} } },
    document: { createElement: () => ({ className: '' }) } };
  run('let panelClosed=false,rankClosed=false,showDiag=false,panelAutoCollapsed=false,'
    + 'panelAutoCollapseSuppressed=false,dragClickSuppressUntil=0;\n'
    + slice("    wrap.addEventListener('error', (e) => {", '    applyCollapsed();\n    syncPanelTabs();')
    + '\nthis.__get=()=>({panelClosed,showDiag,collapsed:state.ui.collapsed});', sb);
  const img = (cls) => ({ tagName: 'IMG', classList: { contains: (c) => c === cls },
    replaceWith: (fb) => plog.push('replace:' + fb.className) });
  listeners.error[0]({ isTrusted: true, target: img('av') });
  listeners.error[0]({ isTrusted: false, target: img('av') });
  listeners.error[0]({ isTrusted: true, target: img('hdmeta-av') });
  listeners.error[0]({ isTrusted: true, target: img('other') });
  const el = (act) => ({ getAttribute: (k) => (k === 'data-act' ? act : null),
    setAttribute: () => {}, classList: { toggle: () => {} } });
  const click = (target, trusted) => listeners.click[0]({ target, isTrusted: trusted, detail: 1 });
  const tgt = (act) => ({ closest: (s) => (s.includes('tab') ? null : el(act)) });
  click(tgt('toggle'), true); click(tgt('toggle'), false);
  click({ closest: (s) => (s.includes('tab') ? { getAttribute: () => 'hot' } : null) }, true);
  click({ closest: (s) => (s.includes('tab') ? { getAttribute: () => 'hot' } : null) }, false);
  const rowEl = { tagName: 'DIV', click: () => plog.push('rowClick') };
  const key = (e) => listeners.keydown.forEach((f) => f(Object.assign(
    { preventDefault: () => plog.push('pd'), stopPropagation: () => {} }, e)));
  key({ key: 'Enter', target: { closest: () => rowEl }, isTrusted: true });
  key({ key: 'Enter', target: { closest: () => rowEl }, isTrusted: true, repeat: true });
  key({ key: 'Enter', target: { closest: () => rowEl }, isTrusted: false });
  key({ key: 'Enter', target: { closest: () => rowEl }, isTrusted: true, isComposing: true });
  assert.deepStrictEqual(plog, ['replace:av', 'replace:hdmeta-av', 'collapsed', 'store',
    'tab:hot', 'pd', 'rowClick']);
  assert.deepStrictEqual({ ...sb.__get() }, { panelClosed: false, showDiag: false, collapsed: true });

  const rlog = [];
  const listEl = { __xamSig: null, innerHTML: '', contains: () => true,
    querySelector: (s) => ({ focus: () => rlog.push('focusRow:' + s) }) };
  const rsb = { console, t: (s) => s, esc: String, wrap: {}, isArticlesRoute: () => false,
    state: { self: '', authors: { bob: { name: 'Bob', avatar: '', fc: 1, post: [1], reply: [], rt: [] } },
      date: '2026-12-29', ui: {} },
    S: {}, colsHtml: () => '<cols>', rowHtml: (r) => '<row ' + r.h + '>',
    listEl, moreEl: { textContent: '' }, sumEl: { innerHTML: '' },
    root: { activeElement: { getAttribute: () => 'bob' } },
    updatePanelHead: () => rlog.push('head'), renderDiag: () => rlog.push('diag'),
    glanceState: { stars: {}, done: {}, ignored: {} }, glanceIsMutual: () => false, glanceSaveState: () => {}, getRel: () => null, glanceFilterActive: (rows) => rows };
  run('let panelActiveN=0,panelSumSig=null,panelHeadAt=0,panelSortKey=null,panelSortDir=1,panelExpanded=false,panelQuery=\"\",panelOnlyInteract=false,panelOnlyStar=false;\n'
    + slice('  function render() {', '  function renderDiag() {') + '\nthis.__api={render};', rsb);
  rsb.__api.render(); rsb.__api.render();
  assert.strictEqual(listEl.innerHTML, '<cols><row bob>');
  assert.deepStrictEqual(rlog, ['focusRow:.row[data-handle="bob"]', 'head', 'diag', 'head', 'diag']);
});

ok('detectSelf 识别链十三场景：切换钮/兜底/手动口径不变', () => {
  const top = slice('  const RESERVED_X_PATHS = new Set([', '  function extractSingleSegmentHandle(href) {');
  const resSeg = ct.slice(ct.indexOf('  const RESERVED ='), ct.indexOf('  function handleFromHref(href) {'));
  const hrefSeg = slice('  function handleFromHref(href) {', '  // r54b User-Name');
  const seg = slice('  let detectSelfBtnCache = null;', '  /* 按需同步');
  const link = (href) => ({ getAttribute: () => href, querySelector: () => null, closest: () => null, textContent: '' });
  const btn = (txt, opts) => ({ textContent: txt, isConnected: true,
    getAttribute: () => (opts && opts.testid) || null,
    closest: () => (opts && opts.inMain) || null,
    querySelector: () => (opts && opts.avatar) || null });
  const runScen = (doc, S, self0, manual) => {
    const log = [];
    const sb = { console, t: (s) => s, document: doc, S: S || {},
      state: { self: self0 || '' }, pendingSelfProfiles: {},
      evalStaleTab: () => {}, loadSpiritPauseFor: (h) => log.push('spirit:' + h),
      rankBackVisible: () => {}, scheduleRank: () => {}, log: () => {}, maskLogId: (h) => h,
      bkSyncOwner: () => log.push('bk'), updateUsers: () => {}, render: () => {},
      scheduleSave: () => {} };
    run(top + resSeg + hrefSeg + 'let selfFromManual=' + !!manual + ',selfChangedAt=0,rankSavedScrollY=9;\n' + seg
      + '\nthis.__api={detectSelf,get self(){return state.self},get manual(){return selfFromManual}};', sb);
    sb.__api.detectSelf(); sb.__api.detectSelf();
    return [sb.__api.self, sb.__api.manual, log.join(',')];
  };
  const docOf = (q, qa) => ({ querySelector: q, querySelectorAll: qa });
  const cases = [
    runScen(docOf(() => btn('Stone @Stone', { testid: 'SideNav_AccountSwitcher_Button' }), () => [])),
    runScen(docOf(() => null, (s) => s.includes('header button') ? [btn('x @Alice')] : [])),
    runScen(docOf(() => null, (s) => s.includes('header button')
      ? [btn('x @Alice', { inMain: {} }), btn('y @Bob')] : [])),
    runScen(docOf(() => null, (s) => s.includes('Account menu')
      ? [btn('m1'), btn('m2 @Carol', { avatar: {} })] : [])),
    runScen(docOf(() => null, (s) => s.includes('Account menu') ? [btn('m @Dave')] : [])),
    runScen(docOf((s) => s.includes('AppTabBar') ? link('/Erin') : null, () => [])),
    runScen(docOf(() => null, (s) => s.includes('aria-label') ? [link('/home'), link('/Frank')] : [])),
    runScen(docOf(() => null, (s) => s.includes('aria-label') ? []
      : [{ querySelector: () => ({}), querySelectorAll: () => [link('/home'), link('/Grace')] }])),
    runScen(docOf((s) => s.includes('SideNav')
      ? btn('@home', { testid: 'SideNav_AccountSwitcher_Button' }) : link('/Heidi'), () => [])),
    runScen(docOf(() => null, () => []), { selfHandle: 'ManualMe' }),
    runScen(docOf(() => null, () => []), { selfHandle: 'old' }, 'Current', false),
    runScen(docOf(() => null, () => []), { selfHandle: 'NewManual' }, 'oldmanual', true),
  ];
  assert.deepStrictEqual(cases.map((c) => c[0]),
    ['Stone', 'Alice', 'Bob', 'Carol', 'Dave', 'Erin', 'Frank', 'Grace', 'Heidi',
      'manualme', 'Current', 'newmanual']);
  assert.deepStrictEqual(cases.map((c) => c[1]),
    [false, false, false, false, false, false, false, false, false, true, false, true]);
  assert.ok(cases[0][2].includes('spirit:Stone') && cases[0][2].includes('bk'));
  assert.strictEqual(cases[10][2], '', 'DOM 已识别后手动值不覆盖');
});

ok('routeSyncKind/hashCloseOk 纯判定与 inlineReply 入口守卫', () => {
  const sb = run('', { console });
  const cases = [['/home', '', '/home', '', false], ['/explore', '', '/home', '', false],
    ['/search', '?q=b', '/search', '?q=a', false], ['/search', '?q=b', '/search', '?q=a', true]];
  assert.deepStrictEqual(cases.map((c) => sb.routeSyncKind(...c)),
    ['none', 'path', 'search-close', 'search-keep']);
  assert.deepStrictEqual([
    sb.hashCloseOk({ isTrusted: true }, false, '#foo'),
    sb.hashCloseOk({ isTrusted: false }, false, '#foo'),
    sb.hashCloseOk({ isTrusted: true }, true, '#foo'),
    sb.hashCloseOk({ isTrusted: true }, false, '#xam-post/1'),
    sb.hashCloseOk({ isTrusted: true }, false, ''),
  ], [true, false, false, false, true]);
  const log = [];
  const isb = run(slice('  function inlineReply(id, text, autoSend, cb) {',
    '  try {\n    window.XAM = window.XAM || {};') + '\nthis.__api={inlineReply};',
  { console, findArticleById: () => null, findTweetActionButtons: () => ({ replyBtn: null }),
    toolbars: () => [], edVisible: () => true, insertReply: () => {}, findPublishBtn: () => null,
    setTimeout: (f) => { f(); return 1; } });
  isb.__api.inlineReply('', 'x', false, (okv, r) => log.push(okv + ':' + r));
  isb.__api.inlineReply('1', '  ', false, (okv, r) => log.push(okv + ':' + r));
  assert.deepStrictEqual(log, ['false:no-input', 'false:no-input']);
});

ok('content.js 商店版提及清零', () => {
  assert.ok(!ct.includes('商店版'), 'content.js 不再有商店版出处注释');
});

console.log('e-class-batch13b ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
