/* E 类切除第七批回归：workbench 数据组（爆款榜/公式卡）与 content
 * AI 菜单 picker/composer 润色钮委托自有重写后口径不变。
 * 两段均用源码切片真执行，不是静态扫描。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const NOW = Date.parse('2026-12-29T12:00:00Z');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const ct = fs.readFileSync(path.join(__dirname, '..', 'src/content.js'), 'utf8');
const slice = (src, a, b) => {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return src.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---- workbench 爆款榜/公式卡切片真执行 ---- */
const pool = [
  { id: '111', text: '香港汇丰开户攻略<长文>', views: 50000, likes: 900, reposts: 100, replies: 50, bookmarks: 300, createdAt: NOW - 7200000, url: 'https://x.com/me/status/111', hasImage: true, authorHandle: 'me' },
  { id: '222', text: '', views: 20000, likes: 200, reposts: 20, replies: 400, bookmarks: 0, createdAt: NOW - 3600000, hasVideo: true, authorHandle: 'me' },
  { id: '333', text: '第三帖', views: 8000, likes: 80, reposts: 8, replies: 9, bookmarks: 12, createdAt: NOW - 86400000, authorHandle: 'me' },
];
function hitsSandbox(lg, extra) {
  const sb = Object.assign({
    esc, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>', C,
    G: { XAM: { BenchmarksCore: { formulaSliceKey: (o) => [o.kind, o.rangeDays, o.sortBy, o.lang].join('|'), shouldRefreshFormula: () => ({ refresh: false }), topSignature: () => 'sig' } } },
    Sprite: { SCHOLAR_MASCOT_SVG: '<svg data-scholar></svg>', MASCOT_CLOUD_SVG: '<svg data-cloud></svg>', ENGINE_MASCOT_SVGS: { grok: '<svg data-grok></svg>', custom: '<svg data-custom></svg>' }, loadingSpirit: (a, b) => '<svg data-loading="' + a + '/' + b + '"></svg>' },
    EX: { kindOf: (x) => x.kind || 'short' },
    radarPostUrl: (x) => (/^https:\/\/(?:www\.)?x\.com\//.test((x && x.url) || '') ? x.url : /^\d+$/.test(String(x && x.id)) ? 'https://x.com/i/status/' + x.id : ''),
    brain: () => ({ resolveEngine: () => 'grok', isEngineReady: () => true }),
    hitPool: () => pool, account: { handle: 'me' }, settings: {}, aiCfg: { key: 'k' },
    hitKind: 'short', hitDays: 7, hitSort: 'views', wbAiBusy: false, formulaAutoTried: '', formulaError: null,
    myFormula: { slices: { ['short|7|views|' + lg]: { at: NOW - 3600000, bullets: ['开头：先给结论', '结构：分三段', '随便一条'], topics: ['选题一'] } } },
    tzOffsetMin: () => 480, genMyFormula: () => {},
    Date: Object.assign(function (...a) { return new Date(...a); }, { now: () => NOW, parse: Date.parse, UTC: Date.UTC }),
    setTimeout: () => 0,
  }, extra || {});
  vm.runInNewContext(slice(wb, '  // 公式要点图标', '  /**\n   * 「估算依据」')
    + '\nthis.__api={renderHits,formulaBulletsHtml,formulaStatsLine,engineBadgeHtml};', sb);
  return sb.__api;
}

ok('爆款榜三语渲染：筛选段/公式卡/榜单行/回复占比', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = hitsSandbox(lg).renderHits();
    assert.ok(html.includes('xwb-hits') && html.includes('data-act="hit-kind"') && html.includes('data-act="hit-days"') && html.includes('data-act="hit-sort"'), lg);
    assert.ok(html.includes('xwb-formula') && html.includes('xwb-topicrow') && html.includes('data-act="topic-draft"'), lg + ' 公式卡与选题');
    assert.ok(html.includes('xwb-hitrank r1') && html.includes('https://x.com/i/status/222'), lg + ' 名次与无 url 拼链');
    assert.ok(html.includes('&lt;长文&gt;'), lg + ' 正文转义全文入 DOM');
    assert.ok(html.includes('tab-ic') && html.includes('M3 2.8h10'), lg + ' 类型图标自绘几何');
  }
});

ok('公式卡 busy/错误/无缓存态与空态二分', () => {
  const busy = hitsSandbox('zh', { wbAiBusy: true }).renderHits();
  assert.ok(busy.includes('xwb-ins-spell-scholar') && busy.includes('stroke-dasharray="54 9 14 6"'), '自绘舞台几何');
  assert.ok(busy.includes('<div inert>') && busy.includes('disabled aria-busy="true"'), 'busy 保留旧公式 inert');
  const err = hitsSandbox('zh', { formulaError: { key: 'short|7|views|zh', msg: '失败<因>' } }).renderHits();
  assert.ok(err.includes('xwb-formula-err') && err.includes('失败&lt;因&gt;'));
  const errOther = hitsSandbox('zh', { formulaError: { key: 'article|7|views|zh', msg: '别切片' } }).renderHits();
  assert.ok(!errOther.includes('别切片'), '错误条切片键控');
  const noCache = hitsSandbox('zh', { myFormula: { slices: {} } }).renderHits();
  assert.ok(noCache.includes('点 AI 解读提炼共性公式与新选题'));
  assert.ok(hitsSandbox('zh', { hitPool: () => [] }).renderHits().includes('同步近期爆款'), '池空同步引导');
  assert.ok(hitsSandbox('zh', { hitKind: 'article' }).renderHits().includes('没有文章数据'), '筛选空范围提示');
});

ok('公式要点图标规则/底行 traits/引擎徽章', () => {
  const api = hitsSandbox('zh');
  const bullets = api.formulaBulletsHtml(['时间：早上发', '互动：提问', '字数：短', '第四条不显']);
  assert.ok(bullets.includes('data-ic="clock"') && bullets.includes('data-ic="interest"') && bullets.includes('data-ic="doc"'));
  assert.ok(!bullets.includes('第四条'), '只取前三条');
  assert.ok(api.formulaStatsLine({ formulaStats: { traits: [{ kind: 'media', text: '带图' }], sampleCount: 5 }, avgChars: 42 }).includes('带图'));
  assert.strictEqual(api.formulaStatsLine({ formulaStats: { traits: [], sampleCount: 5 }, avgChars: 42 }), '');
  assert.ok(api.formulaStatsLine({ avgChars: 42 }).includes('42'));
  assert.ok(api.engineBadgeHtml().includes('Grok'));
});

/* ---- content AI 菜单 picker 切片真执行 ---- */
function fakeEl() {
  return { style: {}, attrs: {}, tabIndex: 0, scrollTop: 0,
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    contains(x) { return x === this; }, remove() { this.removed = true; },
    focus() { this.focused = true; fakeDoc.activeElement = this; }, scrollIntoView() { this.scrolled = true; },
    addEventListener(t, f) { (this.listeners = this.listeners || {})[t] = f; }, click() { this.clicked = (this.clicked || 0) + 1; } };
}
let fakeDoc;
function pickerSandbox() {
  fakeDoc = { activeElement: null, addEventListener: () => {}, removeEventListener: () => {} };
  const win = { innerWidth: 1000, innerHeight: 800, addEventListener: () => {}, removeEventListener: () => {} };
  const sb = { document: fakeDoc, window: win, console, DEBUG: false, t: (s) => s,
    hideWriteMenu: () => {}, bkRoot: null, bkWrap: null, bkHideNow: () => {},
    toolbarOfBtn: () => null, composerModeOf: () => 'reply',
    aiOptimizeDraft: () => {}, toggleEmojiPanel: () => {}, insertEmoji: () => {}, runRegen: () => {},
    openIdeaMenu: () => {}, openAiMenu: () => {},
    Date: Object.assign(function (...a) { return new Date(...a); }, { now: () => NOW, parse: Date.parse, UTC: Date.UTC }) };
  vm.runInNewContext(slice(ct, '  let aiMenuEl = null;', '  function openAiMenu(')
    + '\nthis.__api={aiDocDown,closeAiMenu,enhanceAiMenu,set:(el,btn)=>{aiMenuEl=el;aiMenuBtn=btn;}};', sb);
  return sb.__api;
}

ok('AI 菜单键盘导航：方向/Home/End/Enter/repeat/Esc 回焦', () => {
  const api = pickerSandbox();
  const menu = fakeEl(); menu.id = 'xam-ai-menu'; menu.isConnected = true;
  const items = [fakeEl(), fakeEl(), fakeEl()];
  items.forEach((i) => { i.style.cursor = 'pointer'; });
  menu.querySelectorAll = () => items;
  menu.contains = (x) => x === menu || items.includes(x);
  const btn = fakeEl(); btn.contains = (x) => x === btn;
  api.enhanceAiMenu(menu, btn);
  api.set(menu, btn); // 真实流程 openAiMenu 先设 aiMenuEl
  assert.strictEqual(menu.attrs.role, 'menu');
  assert.deepStrictEqual(items.map((i) => i.tabIndex), [0, -1, -1]);
  assert.strictEqual(btn.attrs['aria-expanded'], 'true');
  const key = menu.listeners.keydown;
  const ev = (k, extra) => Object.assign({ key: k, isTrusted: true, preventDefault() { this.pd = true; }, stopPropagation() { this.sp = true; } }, extra || {});
  key(ev('ArrowDown')); assert.strictEqual(fakeDoc.activeElement, items[1]);
  key(ev('ArrowDown')); key(ev('ArrowDown')); assert.strictEqual(fakeDoc.activeElement, items[0], '循环回绕');
  key(ev('ArrowUp')); assert.strictEqual(fakeDoc.activeElement, items[2]);
  key(ev('Home')); assert.strictEqual(fakeDoc.activeElement, items[0]); assert.strictEqual(menu.scrollTop, 0);
  key(ev('End')); assert.strictEqual(fakeDoc.activeElement, items[2]);
  const enter = ev('Enter'); key(enter); assert.strictEqual(items[2].clicked, 1);
  key(ev('Enter', { repeat: true })); assert.strictEqual(items[2].clicked, 1, '长按 repeat 不重复触发');
  key(ev('Escape'));
  assert.ok(menu.removed && btn.focused && btn.attrs['aria-expanded'] === 'false', 'Esc 关菜单回焦触发钮');
});

ok('AI 菜单外点判定：触发钮/合成事件不关，外点关', () => {
  const api = pickerSandbox();
  const m = fakeEl(); const b = fakeEl(); b.contains = (x) => x === b; m.contains = (x) => x === m;
  api.set(m, b);
  api.aiDocDown({ isTrusted: true, target: b }); assert.ok(!m.removed, '点触发钮不算外点');
  api.aiDocDown({ isTrusted: false, target: {} }); assert.ok(!m.removed, '合成 mousedown 不关');
  api.aiDocDown({ isTrusted: true, target: {} });
  assert.ok(m.removed && b.attrs['aria-expanded'] === 'false', '真外点关闭并复位 aria');
});

ok('菜单定位夹取：下方/上方/窄窗溢右下限', () => {
  const seg = slice(ct, '  function positionMenu(', '  try {\n    chrome.storage');
  const pos = (vw, vh, mw, mh, cx, cy) => {
    const sb = { window: { innerWidth: vw, innerHeight: vh }, console, DEBUG: false, t: (s) => s };
    vm.runInNewContext(seg + '\nthis.__api={positionMenu};', sb);
    const m = { style: {}, offsetWidth: mw, offsetHeight: mh };
    sb.__api.positionMenu(m, { getBoundingClientRect: () => ({ right: 950, bottom: 120, left: 900, top: 90 }) }, cx, cy);
    return [m.style.left, m.style.top];
  };
  assert.deepStrictEqual(pos(1000, 800, 216, 330, 900, 100), ['684px', '110px']);
  assert.deepStrictEqual(pos(1000, 800, 216, 330, 100, 700), ['8px', '362px']);
  assert.deepStrictEqual(pos(200, 200, 216, 330, 100, 100), ['8px', '8px'], '窄窗下限 8 优先');
});

ok('本批段落商店版出处注释已清', () => {
  for (const gone of ['view.js:2267', 'view.js:2276', 'view.js:2297', 'view.js:2300', 'view.js:2308',
    'view.js:2338', 'view.js:2349', 'view.js:2354', 'maybeRefreshTopFormula', 'renderTop']) {
    assert.ok(!wb.includes(gone), gone);
  }
  const pickerSeg = slice(ct, '  let aiMenuEl = null;', '  function openAiMenu(')
    + slice(ct, '  function positionMenu(', '  try {\n    chrome.storage');
  assert.ok(!pickerSeg.includes('商店版'), 'picker 段出处注释清零（书签/热榜段同名引用属下批）');
});

console.log('e-class-batch7 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
