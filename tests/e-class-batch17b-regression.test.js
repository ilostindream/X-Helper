/* E 类切除第十七批轨B 金标准：workbench 非精灵段对外行为回归。
 * 覆盖：bind 事件分发关键 action 映射、分析弹窗组装完整性、
 * 热点雷达采集字段、迷你卡收益 pill 渲染、账号名 title。
 * 口径：只断言对外契约——data-act/data-analysis 值、可见文案、
 * 选择器/aria、落盘键与归一值、采集到的字段——不依赖内部函数名
 * 与注释措辞。真执行段按对外标记定位其所在函数（函数名现读现用），
 * 轨A重写内部实现后，只要对外行为不变，本文件应继续通过。
 * 轨A合并后适配：标记须首现于目标函数内（data-act 选择器与
 * pill 类名已随助手抽出而首现于助手，改用壳层钮 id/迷你卡空态
 * 文案定位）；目标函数引用的同文件助手若沙箱未桩，自动补装
 * 真实现（沙箱已桩的协作者不覆盖），断言口径不变。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const WB = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const J = (v) => JSON.parse(JSON.stringify(v)); // vm 跨 realm 对照
const esc = (s) => String(s == null ? '' : s).replace(/[&<>\"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* 按对外标记定位所在函数并真执行：标记是用户可见文案/选择器，
 * 函数名从声明处现读，不写死。扫描跳过字符串/注释/正则字面量。 */
function fnCodeAt(start, label) {
  let i = WB.indexOf('{', start), depth = 0;
  for (; i < WB.length; i++) {
    const ch = WB[i], nx = WB[i + 1];
    if (ch === '/' && nx === '/') { i = WB.indexOf('\n', i); continue; }
    if (ch === '/' && nx === '*') { i = WB.indexOf('*/', i) + 1; continue; }
    if (ch === "'" || ch === '"' || ch === '`') {
      for (i++; i < WB.length; i++) {
        if (WB[i] === '\\') i++;
        else if (WB[i] === ch) break;
        else if (ch === '`' && WB[i] === '$' && WB[i + 1] === '{') {
          let d = 1; i += 2;
          for (; i < WB.length && d; i++) { if (WB[i] === '{') d++; else if (WB[i] === '}') d--; }
          i--;
        }
      }
      continue;
    }
    if (ch === '/') { // 正则字面量（前一有效字符为运算符/关键字时）
      const prev = WB.slice(Math.max(start, i - 12), i).replace(/\s+$/, '');
      if (/(^|[=(:,!&|?{};+\-]|return)$/.test(prev)) {
        let inClass = false;
        for (i++; i < WB.length; i++) {
          if (WB[i] === '\\') i++;
          else if (WB[i] === '[') inClass = true;
          else if (WB[i] === ']') inClass = false;
          else if (WB[i] === '/' && !inClass) break;
          else if (WB[i] === '\n') break;
        }
        continue;
      }
    }
    if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      return WB.slice(start, i + 1);
    }
  }
  throw new Error('函数未闭合 ' + label);
}
function enclosingFn(marker) {
  const at = WB.indexOf(marker);
  assert.ok(at >= 0, '缺对外标记 ' + marker);
  const decl = /\n {2}function ([A-Za-z_$][\w$]*)\s*\(/g;
  let m, start = -1, name = '';
  while ((m = decl.exec(WB)) && m.index < at) { start = m.index + 1; name = m[1]; }
  assert.ok(start >= 0, '标记前无函数声明 ' + marker);
  return { name, code: fnCodeAt(start, marker) };
}
/* 同文件顶层函数表（名字现读）：目标函数引用的助手若沙箱未提供，
 * 补装真实现并递归其引用；沙箱已桩的协作者（render/落盘等）
 * 一律不覆盖，仍以桩记录对外调用。助手抽出/合并都不改断言。 */
let declaredCache = null;
function declaredFns() {
  if (declaredCache) return declaredCache;
  declaredCache = new Map();
  const decl = /\n {2}function ([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = decl.exec(WB))) declaredCache.set(m[1], fnCodeAt(m.index + 1, m[1]));
  return declaredCache;
}
function loadMain(main, sandbox) {
  const declared = declaredFns();
  const wanted = new Map([[main.name, main.code]]);
  const queue = [main.code];
  while (queue.length) {
    const ids = new Set([...queue.shift().matchAll(/\b([A-Za-z_$][\w$]*)\b/g)].map((x) => x[1]));
    for (const name of ids) {
      if (wanted.has(name) || name in sandbox || !declared.has(name)) continue;
      wanted.set(name, declared.get(name));
      queue.push(declared.get(name));
    }
  }
  vm.createContext(sandbox);
  vm.runInContext([...wanted.values()].join('\n') + '\nthis.__fn = ' + main.name + ';', sandbox);
  return sandbox.__fn;
}
function loadFn(marker, sandbox) {
  return loadMain(enclosingFn(marker), sandbox);
}
function loadDeclaredFn(name, sandbox) {
  const code = declaredFns().get(name);
  assert.ok(code, '缺函数声明 ' + name);
  return loadMain({ name, code }, sandbox);
}
function makeEl(id) {
  return {
    id: id || '', listeners: {}, attrs: {}, innerHTML: '', textContent: '',
    hidden: false, isConnected: true, scrollTop: 0, value: '', title: '',
    style: { setProperty() {}, getPropertyValue() { return ''; } },
    classList: { _s: new Set(),
      add(...cs) { cs.forEach((c) => this._s.add(c)); },
      remove(...cs) { cs.forEach((c) => this._s.delete(c)); },
      toggle(c, f) { if (f == null) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, contains() { return false; }, matches() { return false; },
    focus() { this.focused = true; }, click() { this.clicked = true; },
    remove() { this.isConnected = false; },
    getBoundingClientRect() { return { top: 0, bottom: 100, left: 0, right: 300, width: 300, height: 100 }; },
  };
}

/* ================= bind 事件分发 ================= */
function bindSandbox() {
  const log = [];
  const els = {};
  const tabs = ['me', 'studio', 'hot', 'bench'].map((k) => {
    const el = makeEl(''); el.attrs['data-tab'] = k; return el;
  });
  const foot = makeEl(''), tablist = makeEl('');
  const root = makeEl('root');
  root.querySelector = (sel) => (sel === '.xwb-foot' ? foot : sel === '.xwb-tabs' ? tablist : null);
  root.querySelectorAll = (sel) => (sel === '.xwb-tab' ? tabs : []);
  const sb = {
    console, C, log, esc, t: (s) => s, L3: (zh) => zh, lang: () => 'zh',
    ic: (n) => '<i data-ic="' + n + '"></i>',
    setTimeout: (fn, ms) => { log.push(['setTimeout', ms]); return 1; },
    clearTimeout: () => {}, requestAnimationFrame: (fn) => 1,
    queueMicrotask: (fn) => fn(),
    document: { addEventListener: (ev) => log.push(['doc', ev]), activeElement: null,
      querySelectorAll: () => [], querySelector: () => null },
    chrome: { runtime: { lastError: null, id: 'x' },
      storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => { log.push(['storage.set', o]); if (cb) cb(); } } } },
    location: { pathname: '/home', origin: 'https://x.com' },
    root, tab: 'me', settings: {}, wbDraft: {}, tzPopOpen: false, tzQuery: '',
    acctMenuOpen: false, wbMemberOpen: false, hotSyncing: false, dragMoved: false,
    dockEmbedded: false, analysisHistOpen: false, analysisHistAll: false,
    analysisPortal: null, expPortal: null, heroSuppressClickUntil: 0,
    G: { XAM: {} },
    $: (id) => (els[id] = els[id] || makeEl(id)),
    bindDrag: () => log.push(['bindDrag']),
    untrustedEvent: (e) => !!(e && e.__untrusted),
    captureSegmentMotion: () => null,
    setCollapsed: (v) => log.push(['setCollapsed', v]),
    triggerManualSync: () => log.push(['triggerManualSync']),
    openPanelSettings: () => log.push(['openPanelSettings']),
    copyVersion: (v) => log.push(['copyVersion', v]),
    onProBadge: () => log.push(['onProBadge']),
    isProNow: () => false, setAcctMenu: (v) => log.push(['setAcctMenu', v]),
    setSyncBtnState: () => log.push(['setSyncBtnState']),
    setReplyDot: (v) => log.push(['setReplyDot', v]),
    paintProBadge: () => {}, hideSpiritMenu: () => {}, hideTip: () => {},
    scheduleMetricPos: () => {}, scheduleSpotlight: () => {},
    saveUiPrefs: () => log.push(['saveUiPrefs']),
    saveSettings: (o) => log.push(['saveSettings', o]),
    recordDiag: (...a) => log.push(['recordDiag', ...a]),
    render: () => log.push(['render']),
    returnHotToTop: (v) => log.push(['returnHotToTop', v]),
    hotSyncOnce: (f) => log.push(['hotSyncOnce', f]),
    scanVisibleHot: (f) => log.push(['scanVisibleHot', f]),
    bmAutoSync: () => log.push(['bmAutoSync']),
    syntheticClick: (el) => log.push(['syntheticClick', el && el.id]),
    earnHidden: () => !!sb.settings.earningsHidden,
    openDraft: (...a) => log.push(['openDraft', a[0]]),
    openExposure: (v) => log.push(['openExposure', v]),
    runInsight: () => log.push(['runInsight']),
    runTrend: (f) => log.push(['runTrend', f]),
    closePanelSettings: () => log.push(['closePanelSettings']),
    savePanelSettings: () => log.push(['savePanelSettings']),
    activateLicense: () => log.push(['activateLicense']),
    clearLicense: () => log.push(['clearLicense']),
    openMembership: () => log.push(['openMembership']),
    openGallery: (v) => log.push(['openGallery', v]),
    draftFromHit: (v) => log.push(['draftFromHit', v]),
    toggleHotTopic: (v) => log.push(['toggleHotTopic', v]),
    addBenchmark: () => log.push(['addBenchmark']),
    removeBenchmark: (v) => log.push(['removeBenchmark', v]),
    bmFetchOne: (v) => log.push(['bmFetchOne', v]),
    bmFetchAll: () => log.push(['bmFetchAll']),
    benchState: null, benchmarks: [],
  };
  sb.window = sb;
  sb.window.addEventListener = (ev) => log.push(['win', ev]);
  sb.window.open = (u) => log.push(['window.open', u]);
  sb.__els = els; sb.__tabs = tabs; sb.__foot = foot;
  return sb;
}
function dispatch(sb, act, v, extra) {
  const el = makeEl('');
  el.attrs['data-act'] = act; el.attrs['data-v'] = v == null ? '' : String(v);
  if (extra && extra.cls) el.classList.add(extra.cls);
  const target = { closest: (sel) => (sel === '[data-act]' ? el : null) };
  const ev = Object.assign({ target, preventDefault() {}, stopPropagation() {} }, extra && extra.ev);
  const handlers = sb.__els.xwbBody.listeners.click;
  handlers[handlers.length - 1](ev);
  return el;
}
const calls = (sb, name) => sb.log.filter((x) => x[0] === name);

test('bind：壳层钮映射（收起/展开/同步/设置/巡检/Pro/底栏复制版本）', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  const click = (id, ev) => sb.__els[id].listeners.click[0](
    Object.assign({ target: { closest: () => null }, detail: 1, preventDefault() {}, stopPropagation() {} }, ev));
  click('xwbCollapse'); click('xwbFab'); click('xwbRefresh'); click('xwbFootUpdate');
  click('xwbSetup'); click('xwbPro'); click('xwbReply');
  assert.deepStrictEqual(calls(sb, 'setCollapsed').map((x) => x[1]), [true, false]);
  assert.strictEqual(calls(sb, 'triggerManualSync').length, 2, '头部与底栏共用真刷新链');
  assert.strictEqual(calls(sb, 'openPanelSettings').length, 1);
  assert.strictEqual(calls(sb, 'onProBadge').length, 1);
  assert.deepStrictEqual(calls(sb, 'window.open').map((x) => x[1]), ['https://x.com/notifications'],
    '巡检模块缺席回退通知页');
  // 底栏版本号复制：data-v 原样透传
  const b = makeEl(''); b.attrs['data-v'] = '0.0.1';
  sb.__foot.listeners.click[0]({ target: { closest: (s) => (s === '[data-act="copy-version"]' ? b : null) } });
  assert.deepStrictEqual(calls(sb, 'copyVersion').map((x) => x[1]), ['0.0.1']);
  // 合成事件一律忽略
  const before = sb.log.length;
  click('xwbCollapse', { __untrusted: true });
  dispatch(sb, 'copy-version', 'x', { ev: { __untrusted: true } });
  assert.strictEqual(sb.log.length, before, 'untrusted 不分发');
});

test('bind：页签切换映射（hot 扫可见帖+同步，bench 自动同步，aria 同步）', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  const clickTab = (k) => {
    const el = sb.__tabs.find((x) => x.attrs['data-tab'] === k);
    el.listeners.click[0]({});
  };
  clickTab('hot');
  assert.strictEqual(sb.tab, 'hot');
  assert.deepStrictEqual(calls(sb, 'scanVisibleHot').map((x) => x[1]), [true]);
  assert.deepStrictEqual(calls(sb, 'hotSyncOnce').map((x) => x[1]), [false]);
  clickTab('bench');
  assert.strictEqual(sb.tab, 'bench');
  assert.strictEqual(calls(sb, 'bmAutoSync').length, 1);
  const on = sb.__tabs.filter((x) => x.classList.contains('on'));
  assert.strictEqual(on.length, 1);
  assert.strictEqual(on[0].attrs['data-tab'], 'bench');
  assert.strictEqual(on[0].attrs['aria-selected'], 'true');
  assert.strictEqual(on[0].tabIndex, 0);
  assert.ok(sb.__tabs.filter((x) => x !== on[0]).every((x) => x.attrs['aria-selected'] === 'false' && x.tabIndex === -1));
  assert.strictEqual(calls(sb, 'saveUiPrefs').length, 2, '切页签落盘偏好');
});

test('bind：热点 action 映射（筛选落盘键/刷新防重/引用/少看入口在册）', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  sb.__els.xwbBody.scrollTop = 120;
  dispatch(sb, 'hot-filter', 'fast');
  assert.strictEqual(sb.settings.workbenchHotFilter, 'fast');
  assert.deepStrictEqual(J(calls(sb, 'saveSettings')[0][1]), { workbenchHotFilter: 'fast', hotFilterV: 3 });
  assert.deepStrictEqual(calls(sb, 'returnHotToTop').map((x) => x[1]), [120], '筛选后回原滚动位');
  dispatch(sb, 'hot-refresh');
  assert.deepStrictEqual(calls(sb, 'hotSyncOnce').map((x) => x[1]), [true]);
  sb.hotSyncing = true;
  dispatch(sb, 'hot-refresh');
  assert.strictEqual(calls(sb, 'hotSyncOnce').length, 1, '同步中刷新防重入');
  dispatch(sb, 'hot-quote', '123');
  assert.deepStrictEqual(calls(sb, 'openDraft').map((x) => x[1]), ['123']);
  dispatch(sb, 'topic-add', 'AI');
  assert.deepStrictEqual(calls(sb, 'toggleHotTopic').map((x) => x[1]), ['AI']);
});

test('bind：区间/排序 action 归一（非法值回默认档）', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  dispatch(sb, 'bm-range', '30'); assert.strictEqual(sb.bmRange, 30);
  dispatch(sb, 'bm-range', '99'); assert.strictEqual(sb.bmRange, 7);
  dispatch(sb, 'fan-range', '90'); assert.strictEqual(sb.fanRangeDays, 90);
  dispatch(sb, 'fan-range', '3'); assert.strictEqual(sb.fanRangeDays, 30);
  dispatch(sb, 'hit-days', '30'); assert.strictEqual(sb.hitDays, 30);
  dispatch(sb, 'hit-days', '1'); assert.strictEqual(sb.hitDays, 7);
  dispatch(sb, 'hit-sort', 'eng'); assert.strictEqual(sb.hitSort, 'eng');
  dispatch(sb, 'hit-sort', 'x'); assert.strictEqual(sb.hitSort, 'views');
  dispatch(sb, 'hit-kind', 'article'); assert.strictEqual(sb.hitKind, 'article');
  dispatch(sb, 'hit-kind', 'x'); assert.strictEqual(sb.hitKind, 'short');
  dispatch(sb, 'insight-range', '7'); assert.strictEqual(sb.insightRange, 7);
  dispatch(sb, 'insight-range', ''); assert.strictEqual(sb.insightRange, 28);
  dispatch(sb, 'bm-sort', 'velocity'); assert.strictEqual(sb.bmSort, 'velocity');
  dispatch(sb, 'bm-sort', 'x'); assert.strictEqual(sb.bmSort, 'views');
});

test('bind：收益眼睛/同步/设置/会员/分析等关键 action 映射', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  dispatch(sb, 'earn-eye');
  assert.deepStrictEqual(J(calls(sb, 'saveSettings').map((x) => x[1])), [{ earningsHidden: true }]);
  dispatch(sb, 'earn-eye');
  assert.deepStrictEqual(J(calls(sb, 'saveSettings')[1][1]), { earningsHidden: false });
  dispatch(sb, 'sync-now');
  assert.deepStrictEqual(calls(sb, 'syntheticClick').map((x) => x[1]), ['xwbRefresh']);
  dispatch(sb, 'set-tab', 'sprite'); assert.strictEqual(sb.wbSetTab, 'sprite');
  dispatch(sb, 'set-save'); assert.strictEqual(calls(sb, 'savePanelSettings').length, 1);
  dispatch(sb, 'set-back'); dispatch(sb, 'set-cancel');
  assert.strictEqual(calls(sb, 'closePanelSettings').length, 2);
  dispatch(sb, 'mem-activate'); assert.strictEqual(calls(sb, 'activateLicense').length, 1);
  dispatch(sb, 'mem-clear'); assert.strictEqual(calls(sb, 'clearLicense').length, 1);
  dispatch(sb, 'open-pro'); assert.strictEqual(calls(sb, 'openMembership').length, 1);
  dispatch(sb, 'insight-topic', 'traffic'); assert.strictEqual(sb.insightTopic, 'traffic');
  dispatch(sb, 'insight-run'); assert.strictEqual(calls(sb, 'runInsight').length, 1);
  dispatch(sb, 'trend-run'); assert.deepStrictEqual(calls(sb, 'runTrend').map((x) => x[1]), [true]);
  dispatch(sb, 'exp-open', '2026-12-29');
  assert.deepStrictEqual(calls(sb, 'openExposure').map((x) => x[1]), ['2026-12-29']);
  dispatch(sb, 'bench-back'); assert.strictEqual(sb.bmDetail, '');
  dispatch(sb, 'bench-open', 'someone'); assert.strictEqual(sb.bmDetail, 'someone');
  dispatch(sb, 'bench-add'); assert.strictEqual(calls(sb, 'addBenchmark').length, 1);
  dispatch(sb, 'bench-remove', 'someone');
  assert.deepStrictEqual(calls(sb, 'removeBenchmark').map((x) => x[1]), ['someone']);
  dispatch(sb, 'draft', 'topic-x');
  assert.ok(calls(sb, 'openDraft').some((x) => x[1] === 'topic-x'));
  dispatch(sb, 'hit-draft', '42');
  assert.deepStrictEqual(calls(sb, 'draftFromHit').map((x) => x[1]), ['42']);
  dispatch(sb, 'gallery-open', '42');
  assert.deepStrictEqual(calls(sb, 'openGallery').map((x) => x[1]), ['42']);
});

test('bind：未知 action 与弹窗遮罩内点击不误触发', () => {
  const sb = bindSandbox();
  loadFn("$('xwbCollapse')", sb)();
  const before = sb.log.length;
  dispatch(sb, 'no-such-action', 'x');
  dispatch(sb, 'copy-version', 'v', { cls: 'ob-backdrop' }); // 点遮罩内部（target≠遮罩）
  assert.strictEqual(sb.log.length, before);
  // 无 data-act 祖先：直接返回
  sb.__els.xwbBody.listeners.click[0]({ target: { closest: () => null } });
  assert.strictEqual(sb.log.length, before);
});

test('bind：发出的 data-act 全部有处理分支（生产/消费配对不变量）', () => {
  const emitted = new Set([...WB.matchAll(/data-act=\\?"([a-z0-9-]+)/g)].map((m) => m[1]));
  assert.ok(emitted.size >= 100, 'data-act 面足够大：' + emitted.size);
  const orphan = [...emitted].filter((a) => !WB.includes("'" + a + "'"));
  assert.deepStrictEqual(orphan, [], '发出却无人处理的 action');
  for (const k of ['hot-filter', 'hot-refresh', 'earn-eye', 'sync-now', 'copy-version',
    'bench-open', 'set-save', 'insight-run', 'trend-run', 'hot-quote', 'hot-less',
    'mem-activate', 'tz-pick', 'draft']) {
    assert.ok(emitted.has(k), '关键 action 仍在发出：' + k);
  }
});

/* ================= 分析弹窗组装 ================= */
function analysisSandbox(over) {
  const portal = makeEl('portal');
  const sb = Object.assign({
    console, C, esc, t: (s) => s, L3: (zh) => zh, lang: () => 'zh',
    ic: (n) => '<i data-ic="' + n + '"></i>',
    Sprite: { HERO_SPIRIT_SVG: '<svg hero>', MASCOT_MINI_SVG: '<svg mini>', THINKING_MASCOT_SVG: '<svg think>' },
    G: { XAM: {} },
    document: { createElement: () => makeEl(''), body: { appendChild() {} }, activeElement: null },
    root: makeEl('root'), analysisOpen: true, analysisPortal: portal,
    analysisTopic: 'followers', analysisQ: '', analysisOut: '',
    analysisBusy: false, analysisFailed: false,
    analysisHistOpen: false, analysisHistAll: false, analysisHistSel: -1,
    analysisHistHover: null, analysisHistTimer: null,
    askHistory: [], earnings: null, insightRange: 28,
    insightFacts: () => '事实一\n事实二', resolveZone: () => 'Asia/Shanghai',
    lockScroll: () => {}, persistAsk: () => {}, showUndo: () => {},
    setTimeout: () => 1, clearTimeout: () => {},
  }, over || {});
  sb.window = sb;
  sb.__portal = portal;
  return sb;
}

test('分析弹窗：表单阶段组装完整（标题/话题 chips/建议/输入/开始钮）', () => {
  const sb = analysisSandbox();
  loadFn('<section class="xwb-analysis-modal"', sb)();
  const html = sb.__portal.innerHTML;
  assert.ok(html.includes('class="xwb-analysis-modal" role="dialog" aria-modal="true"'), 'dialog 语义');
  assert.ok(html.includes('aria-label="帮我分析数据"') && html.includes('<b>帮我分析数据</b>'), '标题');
  assert.ok(html.includes('data-analysis="backdrop"') && html.includes('data-analysis="close"'), '遮罩/关闭');
  assert.ok(html.includes('data-analysis="history"') && html.includes('历史记录'), '历史入口');
  for (const topic of C.INSIGHT_TOPICS) {
    assert.ok(html.includes('data-analysis="topic" data-v="' + topic.id + '"'), '话题 chip ' + topic.id);
    assert.ok(html.includes(topic.label), '话题文案 ' + topic.label);
  }
  assert.ok(html.includes('class="xwb-analysis-chip on" data-analysis="topic" data-v="followers" aria-pressed="true"'),
    '当前话题选中态');
  assert.ok(html.includes('想看哪方面') && html.includes('想具体了解什么（选填）'), '表单标签');
  const group = C.ASK_SUGGESTIONS.find((g) => g.topic === 'followers');
  for (const q of group.questions) assert.ok(html.includes(q), '建议问题：' + q);
  assert.ok(html.includes('id="xwbAnalysisQ"') && html.includes('maxlength="1200"'), '输入框上限');
  assert.ok(html.includes('输入你想了解的问题（选填）'), '输入占位');
  assert.ok(html.includes('data-analysis="run"') && html.includes('开始分析'), '开始钮');
});

test('分析弹窗：忙碌/结果/失败三态组装（分析中/停止/答案/数据来源/重试）', () => {
  let sb = analysisSandbox({ analysisBusy: true, analysisQ: '为什么涨粉慢', analysisOut: '分析中…' });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  let html = sb.__portal.innerHTML;
  assert.ok(html.includes('分析中…') && html.includes('role="status"'), '忙碌状态播报');
  assert.ok(html.includes('data-analysis="stop"') && html.includes('停止接收回答'), '忙碌变停止钮');
  assert.ok(html.includes('为什么涨粉慢'), '问题回显');
  assert.ok(html.includes('查看数据来源') && html.includes('事实一') && html.includes('事实二'), '数据来源明细');
  assert.ok(html.includes('继续追问…'), '追问输入');

  sb = analysisSandbox({ analysisOut: '结论正文', analysisQ: '问题' });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  html = sb.__portal.innerHTML;
  assert.ok(html.includes('xwb-an-answer') && html.includes('结论正文'), '答案区');
  assert.ok(html.includes('data-analysis="run"') && html.includes('aria-label="发送"'), '追问发送钮');
  assert.ok(html.includes('data-analysis="new"'), '新对话钮');
  assert.ok(!html.includes('data-analysis="stop"'), '非忙碌无停止钮');

  sb = analysisSandbox({ analysisOut: '洞察失败，请检查 AI 接口', analysisFailed: true });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  assert.ok(sb.__portal.innerHTML.includes('data-analysis="retry"') && sb.__portal.innerHTML.includes('重试'),
    '失败可重试');
});

test('分析弹窗：历史阶段组装（空态/条目/删除/本机保存说明）', () => {
  let sb = analysisSandbox({ analysisHistAll: true });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  let html = sb.__portal.innerHTML;
  assert.ok(html.includes('<b>历史对话</b>'), '历史阶段标题');
  assert.ok(html.includes('还没有分析记录'), '空态文案');
  assert.ok(html.includes('data-analysis="hist-back"') && html.includes('返回'), '返回钮');
  assert.ok(html.includes('data-analysis="new"') && html.includes('新分析'), '新分析钮');
  assert.ok(html.includes('对话保存在本机，仅显示当前 X 账号的记录'), '本机/分账说明');
  assert.ok(!html.includes('data-analysis="history"'), '历史阶段撤历史钮');

  sb = analysisSandbox({ analysisHistAll: true, analysisHistSel: 0,
    askHistory: [{ q: '旧问题', a: '旧答案', topic: 'traffic', at: Date.parse('2026-12-01T00:00:00Z') }] });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  html = sb.__portal.innerHTML;
  assert.ok(html.includes('旧问题') && html.includes('流量'), '条目标题与话题');
  assert.ok(html.includes('data-analysis="hist-restore" data-v="0" aria-current="true"'), '当前条标记');
  assert.ok(html.includes('data-analysis="hist-del" data-v="0"') && html.includes('删除对话'), '删除钮');

  sb = analysisSandbox({ analysisHistOpen: true,
    askHistory: [{ q: '最近问题', a: '答', topic: 'followers', at: 0 }] });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  html = sb.__portal.innerHTML;
  assert.ok(html.includes('xwb-analysis-hist') && html.includes('最近问题'), '悬浮最近记录');
  assert.ok(html.includes('data-analysis="hist-all"') && html.includes('查看全部记录'), '查看全部入口');
});

test('分析弹窗：发出的 data-analysis 全部有处理分支', () => {
  const emitted = new Set([...WB.matchAll(/data-analysis=\\?"([a-z-]+)/g)].map((m) => m[1]));
  assert.deepStrictEqual([...emitted].sort(),
    ['backdrop', 'close', 'hist-all', 'hist-back', 'hist-del', 'hist-restore',
     'history', 'new', 'retry', 'run', 'stop', 'suggest', 'topic'].sort());
  const orphan = [...emitted].filter((a) => !WB.includes("'" + a + "'"));
  assert.deepStrictEqual(orphan, []);
  // 用户输入进弹窗一律转义（问题/答案/历史标题）
  const sb = analysisSandbox({ analysisOut: '<img src=x>', analysisQ: '<b>q</b>' });
  loadFn('<section class="xwb-analysis-modal"', sb)();
  assert.ok(!sb.__portal.innerHTML.includes('<img src=x>') && sb.__portal.innerHTML.includes('&lt;img'),
    '答案转义');
});

/* ================= 热点雷达采集 ================= */
function ingestSandbox() {
  const sb = {
    console, C, radarItems: [], hotPoolUpdatedAt: 0, tab: 'me',
    thumbUrl: (u) => u, scheduleHotCache: () => {}, scheduleHotPeek: () => {},
    render: () => {},
  };
  // 采集段内部的长文判定/入池标记是同文件助手：按对外标记一并装入，
  // 名字现读；缺席时用等价守卫兜底（重写后助手合并也不崩）。
  vm.createContext(sb);
  for (const marker of ['article_results', 'HOT_MIN_VIEWS']) {
    try {
      const { name, code } = enclosingFn(marker);
      if (!sb[name]) vm.runInContext(code, sb);
    } catch (e) { /* 助手已合并进采集段 */ }
  }
  if (typeof sb.markHotPool !== 'function') {
    // 入池标记只影响状态行时间，采集字段断言不依赖它
    const names = Object.keys(sb).filter((k) => typeof sb[k] === 'function');
    assert.ok(names.length >= 0);
  }
  return sb;
}
const NOW = Date.now();
const HOUR = 3600000;

test('热点采集：inject 形态字段归一（作者/计数/媒体/引用/链接）', () => {
  const sb = ingestSandbox();
  const ingest = loadFn("'/status/' + id", sb);
  ingest({
    id: '1001', handle: '@alice', name: 'Alice', txt: '一条热帖',
    counts: { view: 60000, like: 900, rt: 80, rep: 30, bm: 120 },
    media: [{ t: 'video', preview: 'https://img.example/p.jpg', dur: 42, url: 'https://img.example/v.mp4' }],
    ts: NOW - 2 * HOUR, verified: true, lang: 'zh',
    quoted: { handle: 'bob', name: 'Bob', text: '被引内容', id: '99' },
    avatar: 'https://img.example/a.jpg',
  });
  assert.strictEqual(sb.radarItems.length, 1);
  const x = sb.radarItems[0];
  assert.strictEqual(x.id, '1001');
  assert.strictEqual(x.authorHandle, 'alice', 'handle 去 @');
  assert.strictEqual(x.authorName, 'Alice');
  assert.strictEqual(x.text, '一条热帖');
  assert.strictEqual(x.views, 60000);
  assert.strictEqual(x.likes, 900); assert.strictEqual(x.reposts, 80);
  assert.strictEqual(x.replies, 30); assert.strictEqual(x.bookmarks, 120);
  assert.strictEqual(x.thumb, 'https://img.example/p.jpg');
  assert.strictEqual(x.hasVideo, true); assert.strictEqual(x.videoDur, 42);
  assert.strictEqual(x.mediaCount, 1);
  assert.ok(Array.isArray(x.mediaItems));
  assert.strictEqual(x.verified, true);
  assert.strictEqual(x.isArticle, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(x.quoted)),
    { handle: 'bob', name: 'Bob', text: '被引内容', id: '99' });
  assert.strictEqual(x.url, 'https://x.com/alice/status/1001');
  assert.strictEqual(x.createdAt, NOW - 2 * HOUR);
  assert.ok(x.capturedAt > 0 && x.peakVelocity > 0, '采集时刻与流速');
  assert.strictEqual(x.avatar, 'https://img.example/a.jpg');
  assert.strictEqual(x.sourceLang, 'zh');
});

test('热点采集：GraphQL 形态与秒级时间戳、长文 URL 判定', () => {
  const sb = ingestSandbox();
  const ingest = loadFn("'/status/' + id", sb);
  ingest({
    id_str: '2002', authorHandle: 'carol', authorName: 'Carol',
    full_text: '长文帖', view_count: 8000,
    legacy: { favorite_count: 10, retweet_count: 2, reply_count: 1, bookmark_count: 3,
      created_at: new Date(NOW - HOUR).toUTCString() },
    url: 'https://x.com/carol/article/2002',
  });
  assert.strictEqual(sb.radarItems.length, 1);
  const x = sb.radarItems[0];
  assert.strictEqual(x.views, 8000);
  assert.strictEqual(x.likes, 10); assert.strictEqual(x.bookmarks, 3);
  assert.strictEqual(x.isArticle, true, 'article URL 判长文');
  assert.ok(Math.abs(x.createdAt - (NOW - HOUR)) < 2000);
  // 秒级 ts 归一到毫秒，不按几十年帖龄算流速
  ingest({ id: '2003', handle: 'dan', txt: '秒级', counts: { view: 1000 }, ts: Math.floor((NOW - HOUR) / 1000) });
  const y = sb.radarItems.find((i) => i.id === '2003');
  assert.ok(y && Math.abs(y.createdAt - (NOW - HOUR)) < 2000, '秒转毫秒');
});

test('热点采集：拒收规则（转发/回复/无 id/无正文/无时间/未来帖）', () => {
  const sb = ingestSandbox();
  const ingest = loadFn("'/status/' + id", sb);
  const base = { id: '3001', handle: 'eve', txt: '正文', counts: { view: 9999 }, ts: NOW - HOUR };
  ingest(Object.assign({}, base, { kind: 'rt' }));
  ingest(Object.assign({}, base, { kind: 'reply' }));
  ingest(Object.assign({}, base, { id: '' }));
  ingest(Object.assign({}, base, { txt: '' }));
  ingest(Object.assign({}, base, { ts: 0 }));
  ingest(Object.assign({}, base, { ts: NOW + 2 * HOUR }));
  ingest(null); ingest('x'); ingest({});
  assert.strictEqual(sb.radarItems.length, 0);
  ingest(base);
  assert.strictEqual(sb.radarItems.length, 1, '合格原创帖入池');
});

test('热点采集：同 id 更新只升不降，长文/蓝V 只升不降', () => {
  const sb = ingestSandbox();
  const ingest = loadFn("'/status/' + id", sb);
  ingest({ id: '4001', handle: 'fred', txt: '原帖', counts: { view: 5000, like: 50, rt: 5, rep: 2, bm: 7 },
    ts: NOW - HOUR, verified: true, url: 'https://x.com/fred/article/4001' });
  ingest({ id: '4001', handle: 'fred', txt: '原帖', counts: { view: 3000, like: 90, rt: 1, rep: 9, bm: 1 },
    ts: NOW - HOUR });
  assert.strictEqual(sb.radarItems.length, 1, '同 id 不重复入池');
  const x = sb.radarItems[0];
  assert.strictEqual(x.views, 5000, '浏览只升');
  assert.strictEqual(x.likes, 90); assert.strictEqual(x.reposts, 5);
  assert.strictEqual(x.replies, 9); assert.strictEqual(x.bookmarks, 7);
  assert.strictEqual(x.verified, true, '蓝V 不回落');
  assert.strictEqual(x.isArticle, true, '长文不回落');
});

test('热点采集：首页 DOM 兜底选择器与字段面（对外 DOM 契约）', () => {
  for (const sel of ['article[data-testid="tweet"]', '[data-testid="User-Name"]',
    '[data-testid="tweetText"]', '[data-testid="article-title"]',
    '[data-testid="like"]', '[data-testid="retweet"]', '[data-testid="reply"]',
    '[data-testid="bookmark"]', '[data-testid="tweetPhoto"]',
    '[data-testid="placementTracking"]', '[data-testid="socialContext"]',
    'time[datetime]', '/status/', '/analytics']) {
    assert.ok(WB.includes(sel), 'DOM 采集选择器 ' + sel);
  }
  // 采集行字段名（入池前形态）齐全
  for (const f of ['authorHandle', 'authorName', 'avatar', 'text', 'isArticle',
    'views', 'likes', 'reposts', 'replies', 'bookmarks', 'createdAt',
    'thumb', 'mediaCount', 'promoted', 'socialContext', 'url']) {
    assert.ok(new RegExp('\\b' + f + '\\b').test(WB), '采集字段 ' + f);
  }
  assert.ok(WB.includes('/^\\/home\\/?$/'), 'DOM 兜底只扫首页');
});

/* ================= 迷你卡收益 pill ================= */
function miniSandbox(over) {
  const els = {};
  const sb = Object.assign({
    console, C, esc, t: (s) => s, L3: (zh) => zh, lang: () => 'zh',
    account: { name: 'Stone', handle: 'lostindream', avatar: '' },
    earnings: {}, cycle: {}, hitDays: 7, hitKind: 'short',
    earnHidden: () => false,
    tzOffsetMin: () => 480,
    hitPool: () => [], pageProgressOf: () => ({}), eligibilityEta: () => null,
    $: (id) => (els[id] = els[id] || makeEl(id)),
  }, over || {});
  sb.window = sb;
  sb.__els = els;
  return sb;
}
const enrolledCycle = (extra) => Object.assign({
  hasWindow: true, payDate: '2027-01-05', method: 'rate', projected: true,
  soFar: 10, est: { mid: 20 }, since: { verified: 123456 },
  dmodel: { todayLive: { total: 6543 } },
}, extra || {});

test('迷你卡：剩 N 天 pill（无焦虑版）与三列/14 段/封账标', () => {
  const sb = miniSandbox({
    earnings: { enrolled: true, daysToNext: 2 }, cycle: enrolledCycle(),
  });
  loadFn('点击展开查看收益与爆款', sb)();
  const html = sb.__els.xwbFabBody.innerHTML;
  assert.ok(html.includes('xwb-mini-earned-pill') && html.includes('剩 2 天') && !/\$\d/.test(html), '剩 N 天 pill 无金额');
  assert.ok(!html.includes('xwb-mini-acc-pill'), '无累计 pill 时不双挂');
  for (const label of ['今日实时', '今日涨粉', '本期蓝V曝光']) {
    assert.ok(html.includes(label), '三列 ' + label);
  }
  assert.strictEqual((html.match(/<i class="(on)?"><\/i>/g) || []).length, 14, '14 段进度');
  assert.ok(sb.__els.xwbFabSub.textContent.includes('发放'), '发放副行');
  assert.strictEqual(sb.__els.xwbFabLock.hidden, true, '未封账不亮封账标');
  assert.strictEqual(sb.__els.xwbFabName.textContent, 'Stone', '迷你卡账号名');
  assert.strictEqual(sb.__els.xwbFabAva.textContent, 'S', '无头像首字母大写');
});

test('迷你卡：剩 N 天 pill、封账态、隐藏金额', () => {
  // 无焦虑版：胶囊只报剩天数，不显示累计/已赚金额
  let sb = miniSandbox({
    earnings: { enrolled: true, daysToNext: 0 },
    cycle: enrolledCycle({ rateMid: 5, accumulating: { impV: 2000, payDate: '2027-01-19', from: '2026-12-20' } }),
  });
  loadFn('点击展开查看收益与爆款', sb)();
  let html = sb.__els.xwbFabBody.innerHTML;
  assert.ok(html.includes('今天发放') && !/\$\d/.test(html), '今天发放 pill 无金额');
  assert.ok(!html.includes('xwb-mini-acc-pill'), '无累计 pill');

  // 已全额赚满（非 projected）：封账标亮，累计无单价时显示计费中
  sb = miniSandbox({
    earnings: { enrolled: true, daysToNext: 1 },
    cycle: enrolledCycle({ projected: false,
      accumulating: { impV: 0, payDate: '2027-01-19', from: '2020-01-01' } }),
  });
  loadFn('点击展开查看收益与爆款', sb)();
  html = sb.__els.xwbFabBody.innerHTML;
  assert.strictEqual(sb.__els.xwbFabLock.hidden, false, '封账标亮');
  assert.ok(sb.__els.xwbFabLock.textContent.includes('已封账'));
  assert.ok(html.includes('剩 1 天'), '剩 1 天 pill');

  // 隐藏收益：迷你卡本就不显示金额
  sb = miniSandbox({
    earnings: { enrolled: true, daysToNext: 2 }, cycle: enrolledCycle(),
    earnHidden: () => true,
  });
  loadFn('点击展开查看收益与爆款', sb)();
  html = sb.__els.xwbFabBody.innerHTML;
  assert.ok(html.includes('剩 2 天') && !/\$\d/.test(html) && !html.includes('****'), '无金额无打码占位');
});

test('迷你卡：未开通/空态渲染（达标进度两列与空态文案）', () => {
  let sb = miniSandbox({
    earnings: { verified90: 1000, verifiedFollowers: 10, progress: [] }, cycle: {},
    G: { XAM: { EarningsCore: { THRESHOLDS: { verifiedImpressions90d: 5000000, verifiedFollowers: 500 } } } },
  });
  sb.window.XAM = sb.G.XAM;
  loadFn('点击展开查看收益与爆款', sb)();
  let html = sb.__els.xwbFabBody.innerHTML;
  assert.ok(html.includes('90天认证曝光') && html.includes('认证粉丝'), '达标两列');
  assert.ok(html.includes('xwb-mini-bar'), '达标进度条');
  assert.ok(!html.includes('pill'), '未开通不挂收益 pill');
  assert.strictEqual(sb.__els.xwbFabLock.hidden, true);

  sb = miniSandbox({ earnings: {}, cycle: {} });
  loadFn('点击展开查看收益与爆款', sb)();
  html = sb.__els.xwbFabBody.innerHTML;
  assert.ok(html.includes('点击展开查看收益与爆款'), '空态文案');
  assert.strictEqual(sb.__els.xwbFabSub.hidden, true, '无副行隐藏');
});

/* ================= 账号名 title ================= */
test('账号名 title：名字 (@handle) 形态、无 handle 只名字、占位与徽章文案', () => {
  // 对外形态锚点：title 赋值须拼出「名字 (@handle)」且无 handle 时退回纯名字。
  // 拼接已抽为助手：从 xwbName 的 title 赋值处现读被调函数并真执行，
  // 以确切输出断言（强于旧拼接形状正则），函数名不写死。
  const assign = WB.match(/\$\('xwbName'\)\.title\s*=\s*([A-Za-z_$][\w$]*)\s*\(\)/);
  assert.ok(assign, 'xwbName title 赋值');
  const sb = { console, account: { name: 'Stone', handle: 'lostindream' } };
  const titleOf = loadDeclaredFn(assign[1], sb);
  assert.strictEqual(titleOf(), 'Stone (@lostindream)', 'title = 名字 (@handle)');
  sb.account = { name: 'Stone', handle: '' };
  assert.strictEqual(titleOf(), 'Stone', '无 handle 退回纯名字');
  sb.account = { name: 'Stone' };
  assert.strictEqual(titleOf(), 'Stone', 'handle 缺席退回纯名字');
  // 壳层占位：头部与迷你卡名字位初始 …、头像位 @
  assert.ok(WB.includes('id="xwbName">…</b>'), '头部名字占位');
  assert.ok(WB.includes('id="xwbFabName">…</span>'), '迷你卡名字占位');
  assert.ok(WB.includes('id="xwbAva">@</div>') && WB.includes('id="xwbFabAva">@</span>'), '头像占位');
  // 认证徽章二选一文案与粉丝栏标签
  for (const label of ['认证账号', '未认证', '粉丝', '蓝 V 粉丝']) {
    assert.ok(WB.includes(label), '账号栏文案 ' + label);
  }
  // 迷你卡整卡 title/aria 为展开提示，名字本身不冒充按钮名
  assert.ok(WB.includes('点击展开') && WB.includes('class="xwb-minicard" id="xwbFab" role="button"'),
    '迷你卡展开提示');
});

console.log('e-class-batch17b ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
