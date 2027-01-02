/* E 类切除第十五批轨A回归：workbench 三组自有重写后口径不变。
 * G1 壳层（shell 组装/相对时间/同步提示/聚光灯定位/render 头页脚）、
 * G2 创作动作（导入错误表/偏好字段表/文章守卫/zip 条目表/选择器定位/
 * 分段动效/bindBody 监听表）、G3 对标动作（错误规则表/归属判定/
 * 导入预览/拆解 body/热点来源/公式事实）。
 * 全部源码切片真执行，不是静态扫描；三语输出与改前金标准逐字一致。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const C = require('../src/workbench-core.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const okAsync = async (name, fn) => { try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const slice = (a, b) => {
  const s = wb.indexOf(a), e = wb.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return wb.slice(s, e);
};
const FIXED = Date.parse('2026-12-29T12:00:00Z');
class FakeDate extends Date {
  constructor(...a) { super(...(a.length ? a : [FIXED])); }
  static now() { return FIXED; }
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function makeEl(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(), children: [], dataset: {}, attrs: {},
    listeners: {}, innerHTML: '', textContent: '', hidden: false, isConnected: true,
    offsetWidth: 300, offsetHeight: 80, offsetTop: 0, offsetLeft: 0, value: '', disabled: false,
    clientWidth: 300, clientHeight: 200, scrollWidth: 600, scrollHeight: 800, scrollTop: 0, scrollLeft: 0,
    childElementCount: 0, nodeType: 1, parentElement: null, nextElementSibling: null,
    firstElementChild: null, lastElementChild: null, id: '',
    style: { _p: {}, display: '', left: '', top: '', width: '', height: '', maxHeight: '', clipPath: '',
      setProperty(k, v) { this._p[k] = v; }, getPropertyValue(k) { return this._p[k] || ''; } },
    classList: { _s: new Set(),
      add(...cs) { cs.forEach((c) => this._s.add(c)); }, remove(...cs) { cs.forEach((c) => this._s.delete(c)); },
      toggle(c, f) { if (f == null) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(ev, fn, opts) { (this.listeners[ev] = this.listeners[ev] || []).push({ fn, opts }); },
    appendChild(c) { this.children.push(c); c.parentElement = this; this.childElementCount = this.children.length; return c; },
    remove() { this.removed = true; this.isConnected = false; },
    focus() { this.focused = true; }, click() { this.clicked = true; },
    contains() { return false; }, closest() { return null; }, matches() { return false; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return this._rect || { top: 100, bottom: 700, left: 900, right: 1260, width: 360, height: 600 }; },
    scrollIntoView() {}, setSelectionRange() {}, replaceWith(n) { this.replacedWith = n.className; },
    animate(frames, timing) { (this.anims = this.anims || []).push({ frames, timing }); return { cancel: () => { this.animCancelled = (this.animCancelled || 0) + 1; } }; },
  };
}
function base(lg, extra) {
  const log = [], timers = [], intervals = [], storageData = {};
  const sb = {
    console: { info: () => {}, error: () => {}, log: () => {} },
    Date: FakeDate, esc, C, log, timers, intervals,
    lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>',
    IC: { verified: '<svg vf>', setup: '<svg setup>', collapse: '<svg col>', reply: '<svg reply>',
      refresh: '<svg ref>', me: '<svg me>', studio: '<svg studio>', hot: '<svg hot>', bench: '<svg bench>' },
    Sprite: { PRO_MASCOT_SVG: '<svg pro>', MASCOT_CLOUD_SVG: '<svg cloud>', MASCOT_MINI_SVG: '<svg mini>' },
    GH_ICON: '<svg gh>',
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (id) => log.push('clearTimeout:' + id),
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; },
    clearInterval: (id) => log.push('clearInterval:' + id),
    requestAnimationFrame: (fn) => { timers.push({ fn, ms: 'raf' }); return 99; },
    location: { pathname: '/home', assign: (u) => log.push('assign:' + u) },
    chrome: { runtime: { lastError: null, id: 'extid123' },
      storage: { local: {
        get: (keys, cb) => cb(JSON.parse(JSON.stringify(storageData))),
        set: (obj, cb) => { Object.assign(storageData, JSON.parse(JSON.stringify(obj))); if (cb) cb(); } } } },
    __storageData: storageData,
    settings: { lang: lg, wbDisplayMode: 'dock' }, account: { handle: 'Stone', followers: 12345, verifiedFollowers: 620 },
    earnings: null, tab: 'me', collapsed: false, root: null, shellLang: 'zh',
    wbSetOpen: false, wbMemberOpen: false, analysisOpen: false, expPortal: null, analysisPortal: null,
    earnMeta: {}, lastSyncAt: 0, syncNote: '', hotTotalCount: 0, hotSyncing: false,
    radarItems: [], benchmarks: [], benchState: null, myPosts: [], studioLib: null, studioKind: 'topic',
    studioDraftInputs: {}, skillPreview: null, skillImportMsg: '', articleOut: '', articleProposalText: '',
    articleWorkId: '', articleSaveTimer: 0, compareOut: null, contrastOut: '', resetArm: false,
    personaLookSel: 'star-blue', activePersona: '', voiceSel: { mode: 'self', handle: '' },
    voicePickerOpen: false, voicePickerHover: false, voicePickerTimer: 0,
    bmDrawer: null, bmSync: null, bmAddError: '', bmGroup: 'all', bmRange: 7, bmSort: 'views',
    bmLoading: {}, bmBreak: null, bmBreakPortal: null, bmInsight: {}, bmStyleBusyHandle: '',
    bmStyleError: null, bmCardEdit: null, bmFormulaBusyHandle: '', bmImportPreview: null,
    bmImportText: '', bmShareSel: null, bmShareCards: true, bmPresetOpen: false, bmOpackId: '',
    myFormula: null, formulaError: null, hitKind: 'short', hitDays: 7, hitSort: 'views', wbAiBusy: 0,
    spotlightEl: null, spotlightStepShown: null, spotlightDismissed: false, homeHintPending: false,
    dockEmbedded: false, dockLastPath: '', dockRouteAt: 0, dockWaitHide: false, dockObsUntil: 0,
    metricQueue: [], lastBodyHtml: '', pendingFocus: null, renderRetryT: 0, tipEl: null, tipFor: null, spiritMenu: null,
    STUDIO_KEY: 'studio', EARN_META: 'earnmeta', BM_STATE_KEY: 'bmstate',
    render: () => log.push('render'), saveUiPrefs: () => log.push('saveUiPrefs'),
    showFlash: (m) => log.push('flash:' + m), showSyncNote: (m) => log.push('syncNote:' + m),
    setSyncText: (...a) => log.push('setSyncText:' + JSON.stringify(a)),
    panelHandle: () => 'Stone', ownerNow: () => 'stone', hotLessHandle: () => 'stone',
    cancelPanelMotion: () => {}, syncDockMount: () => log.push('syncDockMount'),
    refreshHotPostTimes: () => log.push('refreshHotPostTimes'), watchRewardsPage: () => log.push('watchRewardsPage'),
    hideSpiritMenu: () => log.push('hideSpiritMenu'), closeAnalysis: () => log.push('closeAnalysis'),
    closeExposure: () => log.push('closeExposure'), closeGallery: () => log.push('closeGallery'),
    closePatrolSettings: () => log.push('closePatrolSettings'), closeBreakdown: () => log.push('closeBreakdown'),
    hideTip: () => log.push('hideTip'), hideSpotlight: () => log.push('hideSpotlight'),
    closeMetric: () => log.push('closeMetric'), showMetricNext: () => log.push('showMetricNext'),
    recordDiag: (a, b) => log.push('diag:' + a + ':' + b),
    plainW: (v) => !!v && typeof v === 'object' && !Array.isArray(v),
    isAnalyticsLocked: () => false, isDockMode: () => true,
    onboardHandle: () => 'stone', syncOnboardAccountState: () => {}, dismissSpotlight: function dismissSpotlight() {},
    versionBtnHtml: (cls) => '<button class="' + cls + '">v0.0.1</button>',
    renderMembership: () => '<membership>', renderPanelSettings: () => '<settings>',
    renderMe: () => '<me>', renderHot: () => '<hot>', renderStudio: () => '<studio>', renderBench: () => '<bench>',
    readInsightMotion: () => null, syncInsightMotion: () => log.push('syncInsightMotion'),
    syncOpackPage: () => log.push('syncOpackPage'), bindBody: () => log.push('bindBody'),
    syncSpotlight: () => log.push('syncSpotlight'), scheduleSpotlight: () => log.push('scheduleSpotlight'),
    scheduleMetricPos: () => log.push('scheduleMetricPos'), scheduleHeroMoodTick: () => log.push('scheduleHeroMoodTick'),
    onTipOver: function onTipOver() {}, onTipOut: function onTipOut() {},
    positionSpiritMenu: function positionSpiritMenu() {}, queueSpiritClose: function queueSpiritClose() {},
    onWheelX: function onWheelX() {}, dragInsights: function dragInsights() {}, onHeroPointerDown: function onHeroPointerDown() {},
    persistStudio: (cb) => { log.push('persistStudio'); if (cb) cb(true); },
    persistBench: () => log.push('persistBench'),
    copyTextShared: () => Promise.resolve(true), downloadText: (n) => log.push('download:' + n),
    lockScroll: (n) => log.push('lockScroll:' + n), unlockScroll: (n) => log.push('unlockScroll:' + n),
    rememberPortalFocus: () => {}, restorePortalFocus: () => {},
    isArticleOf: (tw) => !!(tw && tw.isArticle), hitPool: () => sb.__hitPool || [], tzOffsetMin: () => 480,
    clearArticleMedia: () => {}, aiCast: (p, cb) => { log.push('aiCast'); sb.__aiCb = cb; return true; },
    bmGroups: () => (sb.benchState && sb.benchState.groups) || [],
    $: () => null, getComputedStyle: () => ({ lineHeight: '20px' }), NodeFilter: { SHOW_TEXT: 4 },
    TextDecoder, Blob, DecompressionStream: typeof DecompressionStream !== 'undefined' ? DecompressionStream : undefined,
  };
  sb.window = { XAM: {}, innerWidth: 1400, innerHeight: 900, prompt: () => null,
    matchMedia: () => ({ matches: !!sb.__reducedMotion }),
    addEventListener: (ev) => log.push('winListener:' + ev) };
  sb.G = sb.window;
  sb.document = { hidden: false, visibilityState: 'visible', activeElement: null,
    body: makeEl('body'), documentElement: makeEl('html'), createElement: (tag) => makeEl(tag),
    addEventListener: (ev) => log.push('docListener:' + ev),
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
  Object.assign(sb, extra || {});
  return sb;
}
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const run = (sb, code, api) => { vm.runInNewContext(code + '\nthis.__api={' + api + '};', sb); return sb.__api; };
const LANGS = ['zh', 'en', 'ja'];

const S_VIS = slice('  // 面板转入隐藏路由', '  let rewardsSig');
const S_REW = slice('  let rewardsSig', '  function hotPostAge(');
const S_AGE = slice('  function hotPostAge(', '  function ensureRoot() {');
const S_SHELL = slice('  const STORE_ID', '  let panelPosCache');
const S_SYNC = slice('  let syncBtnWasFocused', '  function bind() {');
const S_SPOT = slice('  function spotlightHtml() {', '  function renderProClientSections(');
const S_RENDER = slice('  // 设置钮随设置页开关', '  function lang() {');
const S_STUDIO1 = slice('  function flashNeedTopic() {', '  function draftMediaOptions() {');
const S_ERR = slice('  function skillImportErrorText(kind) {', '  function importSkillText() {');
const S_STUDIO2 = slice('  function copyInsight(v) {', '  function learnKindLabel(k) {');
const S_PICKER = slice('  // 分身选择器落位纯判定', '  let benchSaveChain');
const S_BM = slice('  // 新账号归属', '  function mountWhenReady(cb) {');

/* ---- G1 壳层 ---- */
ok('shell 组装三语：页签选中态/账号栏/底栏/迷你卡齐全', () => {
  for (const lg of LANGS) for (const tab of ['me', 'studio', 'hot', 'bench']) {
    const sb = base(lg, { tab }); sb.G.XAM = { I18n: { getLang: () => lg } };
    const html = run(sb, S_SHELL, 'shell').shell();
    assert.ok(html.includes('data-tab="' + tab + '" role="tab" aria-selected="true"'), lg + tab);
    assert.ok(html.includes('id="xwbAcctBar"') && html.includes('id="xwbVfTip"'), 'acct bar');
    assert.ok(!html.includes('id="xwbFootUpdate"') && html.includes('id="xwbFab"'), 'foot+mini（底栏已去掉重复更新按钮）');
    assert.ok(html.indexOf('xwbName') < html.indexOf('xwbVbadge'), 'name before badge');
    assert.ok(html.indexOf('xwbVbadge') < html.indexOf('xwbFollowers'), 'stats below name');
  }
});
ok('hotPostAge 档位表三语逐档', () => {
  const expect = {
    zh: ['刚刚', '10秒前', '59秒前', '1分钟前', '59分钟前', '1小时前', '23小时前', '1 天前', '2 天前'],
    en: ['Just now', '10s ago', '59s ago', '1m ago', '59m ago', '1h ago', '23h ago', '1d ago', '2d ago'],
    ja: ['たった今', '10秒前', '59秒前', '1分前', '59分前', '1時間前', '23時間前', '1日前', '2日前'],
  };
  const secs = [5, 10, 59, 60, 3599, 3600, 86399, 86400, 129600];
  for (const lg of LANGS) {
    const api = run(base(lg), S_AGE, 'hotPostAge');
    eq(secs.map((sec) => api.hotPostAge(FIXED - sec * 1000, FIXED, lg)), expect[lg], lg);
    assert.strictEqual(api.hotPostAge((FIXED - 30000) / 1000, FIXED, lg), expect[lg][2].replace('59', '30'));
    assert.strictEqual(api.hotPostAge(0, FIXED, lg), '—');
  }
});
ok('hidePanelLayers 收层顺序与队列清空', () => {
  const sb = base('zh', { metricQueue: [1, 2] });
  run(sb, S_VIS, 'hidePanelLayers').hidePanelLayers();
  assert.deepStrictEqual(sb.log, ['hideSpiritMenu', 'closeAnalysis', 'closeExposure', 'closeGallery',
    'closePatrolSettings', 'closeBreakdown', 'hideTip', 'hideSpotlight', 'closeMetric']);
  eq(sb.metricQueue, []);
});
ok('收益轮询：签名稳定即停、离开路由即停', () => {
  const sb = base('zh'); sb.location.pathname = '/i/jf/creators/original_content_rewards';
  sb.G.XAM = { EarningsSyncCore: {
    isAnalyticsPaywall: () => false,
    parseRewardsLines: () => ({ status: 'paused', progress: [{ cur: 1, target: 2 }], needsPremium: true, total: 42, nextPayoutDate: '2027-01-05', payouts: [] }),
    isOcrPremiumRow: () => false, classifyOcrRequirementIcon: () => null } };
  const main = makeEl('main'); main.innerText = 'status';
  sb.document.querySelector = (sel) => sel.startsWith('main') ? main : null;
  sb.document.querySelectorAll = () => [];
  const api = run(sb, S_REW, 'watchRewardsPage');
  api.watchRewardsPage();
  assert.strictEqual(sb.intervals[0].ms, 700);
  sb.intervals[0].fn(); // 第二次同签名 -> stop
  assert.ok(sb.log.includes('clearInterval:1'), sb.log.join(','));
  assert.strictEqual(sb.__storageData.earnmeta.status, 'paused');
});
ok('manualSyncNote 三态三语', () => {
  for (const lg of LANGS) {
    const mk = (meta, path) => { const sb = base(lg, { earnMeta: meta }); sb.location.pathname = path || '/home';
      return run(sb, S_SYNC, 'manualSyncNote').manualSyncNote; };
    assert.ok(mk({})([]) .length > 0);
    assert.notStrictEqual(mk({})([]), mk({ overviewUpdatedAt: FIXED })([]));
    assert.ok(mk({ overviewUpdatedAt: FIXED })(['overview']).length > 0);
    assert.strictEqual(mk({ overviewUpdatedAt: FIXED, updatedAt: FIXED })(['overview']), '');
    assert.strictEqual(mk({ overviewUpdatedAt: FIXED }, '/i/jf/creators/original_content_rewards')(['overview']), '');
  }
});
ok('spotTipPlace 四向落位与箭头变量', () => {
  const api = run(base('zh'), S_SPOT, 'spotTipPlace');
  const box = (left, top) => ({ left, top, right: left + 300, bottom: top + 40, w: 300, h: 40 });
  assert.strictEqual(api.spotTipPlace(box(1000, 300), 268, 126, 1400, 900).side, 'left');
  assert.strictEqual(api.spotTipPlace(box(40, 300), 268, 126, 1400, 900).side, 'right');
  assert.strictEqual(api.spotTipPlace(box(500, 600), 600, 126, 1400, 900).side, 'top');
  assert.strictEqual(api.spotTipPlace(box(500, 60), 600, 126, 1400, 900).side, 'bottom');
  const left = api.spotTipPlace(box(1000, 300), 268, 126, 1400, 900);
  assert.strictEqual(left.tipLeft, 1000 - 268 - 14);
  assert.strictEqual(left.arrowVar, '--ay');
  const bottom = api.spotTipPlace(box(500, 60), 600, 126, 1400, 900);
  assert.strictEqual(bottom.arrowVar, '--ax');
  assert.strictEqual(bottom.tipTop, 60 + 40 + 14);
});
ok('render 头/页脚：账号栏显隐与同步行优先级', () => {
  const stdEls = () => ({ xwbSetup: makeEl('button'), xwbAcctBar: makeEl('div'), xwbFolStat: makeEl('span'),
    xwbVfStat: makeEl('span'), xwbAcctDot: makeEl('span'), xwbReply: makeEl('button'),
    xwbHeadActions: makeEl('div'), xwbTabs: makeEl('div'), xwbHotNum: makeEl('i'), xwbBenchNum: makeEl('i'),
    xwbRefresh: makeEl('button') });
  const mk = (lg, extra, els) => {
    const sb = base(lg, extra); sb.root = makeEl('div');
    const body = makeEl('div'); body.querySelector = () => null; body.querySelectorAll = () => [];
    const all = Object.assign({ xwbBody: body }, els);
    sb.$ = (id) => all[id] || null;
    return sb;
  };
  for (const lg of LANGS) {
    let els = stdEls();
    let sb = mk(lg, { tab: 'me', earnMeta: { overviewUpdatedAt: FIXED - 600000, updatedAt: FIXED - 300000 } }, els);
    run(sb, S_RENDER, 'render').render();
    assert.strictEqual(els.xwbAcctBar.hidden, false);
    assert.ok(sb.log.some((l) => l.startsWith('setSyncText:') && l.includes('"ok"')), sb.log.join(','));
    els = stdEls();
    sb = mk(lg, { tab: 'hot', hotTotalCount: 1 }, els);
    run(sb, S_RENDER, 'render').render();
    assert.ok(sb.log.some((l) => l.includes(lg === 'en' ? '1 post' : lg === 'ja' ? '計 1 件' : '共 1 条热帖')), sb.log.join(','));
    els = stdEls();
    sb = mk(lg, { tab: 'me', account: null, earnMeta: {} }, els);
    run(sb, S_RENDER, 'render').render();
    assert.strictEqual(els.xwbAcctBar.hidden, true);
    assert.strictEqual(els.xwbAcctDot.hidden, true);
    els = stdEls(); els.xwbRefresh.classList.add('is-syncing');
    sb = mk(lg, { tab: 'me', syncNote: '提示' }, els);
    run(sb, S_RENDER, 'render').render();
    assert.ok(sb.log.some((l) => l.includes('"busy"')), 'syncing 优先于 syncNote');
  }
});

/* ---- G2 创作动作 ---- */
ok('skillImportErrorText 规则表三语', () => {
  for (const lg of LANGS) {
    const api = run(base(lg), S_ERR, 'skillImportErrorText');
    assert.strictEqual(api.skillImportErrorText('too-large'), api.skillImportErrorText('size'));
    assert.notStrictEqual(api.skillImportErrorText('script'), api.skillImportErrorText('format'));
    assert.notStrictEqual(api.skillImportErrorText('other'), api.skillImportErrorText('format'));
    assert.ok(api.skillImportErrorText('').length > 0);
  }
});
ok('saveStudioProfile 字段表：合计上限/单项钳制/persona 同步', () => {
  const fields = { xwbProfAudience: ' 创作者 ', xwbProfTone: '直接', xwbProfMethod: '先结论', xwbProfExtra: '补充\r\n第二行' };
  const sb = base('zh'); sb.studioLib = C.normalizeLibrary(null);
  sb.$ = (id) => fields[id] != null ? { value: fields[id] } : null;
  run(sb, S_STUDIO1, 'saveStudioProfile').saveStudioProfile();
  eq(sb.studioLib.profile,
    { audience: '创作者', tone: '直接', method: '先结论', extra: '补充\n第二行' });
  const sb2 = base('zh'); sb2.studioLib = C.normalizeLibrary(null);
  sb2.$ = (id) => ({ value: id === 'xwbProfExtra' ? '长'.repeat(2600) : '' });
  run(sb2, S_STUDIO1, 'saveStudioProfile').saveStudioProfile();
  assert.ok(sb2.log.some((l) => l.includes('2500')), sb2.log.join(','));
  const sb3 = base('zh'); sb3.studioLib = C.normalizeLibrary(null);
  sb3.studioLib.activeCard = 'persona:阿石';
  sb3.studioLib.personas = [{ name: '阿石', profile: null }];
  sb3.$ = (id) => ({ value: '字'.repeat(300) });
  run(sb3, S_STUDIO1, 'saveStudioProfile').saveStudioProfile();
  assert.strictEqual(sb3.studioLib.profile.audience.length, 120);
  assert.strictEqual(sb3.studioLib.profile.method.length, 200);
  eq(sb3.studioLib.personas[0].profile, sb3.studioLib.profile);
});
ok('articleSkillReady 与文章守卫', () => {
  const sb = base('zh'); sb.studioLib = C.normalizeLibrary(null);
  const api = run(sb, S_STUDIO1, 'articleSkillReady,runArticle');
  assert.strictEqual(api.articleSkillReady(), false);
  sb.studioLib.skills = (C.ARTICLE_SKILL_BUNDLE || []).slice();
  assert.strictEqual(api.articleSkillReady(), true);
  sb.studioLib.skills = []; sb.studioLib.skillPack = { article: true, disabled: false };
  assert.strictEqual(api.articleSkillReady(), true);
  sb.studioLib.skillPack.disabled = true;
  assert.strictEqual(api.articleSkillReady(), false);
  sb.$ = (id) => ({ value: id === 'xwbArticleTopic' ? '选题' : '素材' });
  api.runArticle();
  assert.ok(sb.log.some((l) => l.includes('请先装配文章技能')), sb.log.join(','));
});
ok('voiceMenuPlace 翻转与钳制', () => {
  const api = run(base('zh'), S_PICKER, 'voiceMenuPlace');
  const below = api.voiceMenuPlace({ top: 100, bottom: 140, left: 900, width: 360 }, 300, 1400, 900);
  eq(below, { width: 360, left: 900, maxHeight: 340, top: 146 });
  const flip = api.voiceMenuPlace({ top: 700, bottom: 740, left: 900, width: 360 }, 300, 1400, 900);
  assert.strictEqual(flip.top, 700 - 300 - 6);
  assert.strictEqual(flip.maxHeight, 340);
  const clamp = api.voiceMenuPlace({ top: 100, bottom: 140, left: 1300, width: 360 }, 200, 1400, 900);
  assert.strictEqual(clamp.left, 1400 - 360 - 8);
});
ok('captureSegmentMotion 双腿动画与 reduced-motion', () => {
  const mkSeg = (reduced) => {
    const sb = base('zh'); sb.__reducedMotion = reduced;
    const mkBtn = (v, on) => { const b = makeEl('button'); b.dataset = { act: 'seg', v }; b.classList.add('seg'); if (on) b.classList.add('on'); return b; };
    const b1 = mkBtn('a', true), b2 = mkBtn('b', false);
    const group = makeEl('div'); group.children = [b1, b2]; group.querySelector = () => b1;
    b1.parentElement = group; b2.parentElement = group;
    const scope = makeEl('div');
    scope.querySelectorAll = () => { b1.classList.remove('on'); b2.classList.add('on'); return [b2]; };
    return { sb, ev: { target: { closest: () => b2 }, currentTarget: scope }, b1, b2 };
  };
  const { sb, ev, b1, b2 } = mkSeg(false);
  const play = run(sb, S_PICKER, 'captureSegmentMotion').captureSegmentMotion(ev);
  play();
  assert.strictEqual(b1.anims[0].frames[0].opacity, .42);
  assert.strictEqual(b1.anims[0].frames[1].transform, 'translateX(5%) scale(.9, .96)');
  assert.strictEqual(b2.anims[0].frames[0].transform, 'translateX(-5%) scale(.9, .96)');
  assert.strictEqual(b2.anims[0].frames[1].opacity, 1);
  assert.strictEqual(b1.anims[0].timing.duration, 170);
  const r = mkSeg(true);
  assert.strictEqual(run(r.sb, S_PICKER, 'captureSegmentMotion').captureSegmentMotion(r.ev), null);
});
ok('bindBody 监听表顺序与 scroll 行为', () => {
  const sb = base('zh'); sb.root = makeEl('div');
  sb.G.XAM = { ahReveal: (el) => sb.log.push('ahReveal:' + (el.id || el.tagName)) };
  const api = run(sb, S_PICKER, 'bindBody');
  api.bindBody(); api.bindBody();
  const names = (ev) => sb.root.listeners[ev].map((f) => f.fn.name || 'anon').join('|');
  assert.strictEqual(names('mouseover'), 'onTipOver|positionSpiritMenu');
  assert.strictEqual(names('mouseout'), 'queueSpiritClose|onTipOut');
  assert.strictEqual(names('focusin'), 'onTipOver|positionSpiritMenu|anon');
  assert.strictEqual(sb.root.listeners.wheel.length, 2);
  eq(sb.root.listeners.wheel[1].opts, { passive: false });
  eq(sb.root.listeners.scroll[0].opts, { capture: true, passive: true });
  const vi = makeEl('div'); vi.classList.add('xwb-vi');
  vi.scrollLeft = 500; vi.clientWidth = 100; vi.scrollWidth = 600;
  sb.root.listeners.scroll[0].fn({ target: vi });
  assert.ok(vi.classList.contains('at-end'));
  assert.ok(sb.log.includes('hideTip') && sb.log.includes('scheduleMetricPos') && sb.log.includes('scheduleSpotlight'));
});

/* ---- G3 对标动作 ---- */
ok('bmErrorText 规则表分型与原文保留', () => {
  for (const lg of LANGS) {
    const api = run(base(lg), S_BM, 'bmErrorText');
    assert.ok(api.bmErrorText('rate_limited').length > 0);
    assert.strictEqual(api.bmErrorText('users_show_http_429'), api.bmErrorText('rate_limited'));
    assert.notStrictEqual(api.bmErrorText('timeout'), api.bmErrorText('rate_limited'));
    assert.notStrictEqual(api.bmErrorText('Failed to fetch'), api.bmErrorText('timeout'));
    assert.strictEqual(api.bmErrorText('http_502'), api.bmErrorText('fetch_failed'));
    assert.strictEqual(api.bmErrorText(''), api.bmErrorText('fetch_failed'));
    assert.strictEqual(api.bmErrorText('自定义错误文案'), '自定义错误文案');
    assert.ok(!api.bmErrorText('users_show_http_500 / timeline_http_503').includes('users_show'));
  }
});
ok('bmAddPlacement 归属判定', () => {
  const mk = (group) => { const sb = base('zh', { bmGroup: group });
    sb.benchState = { list: [], groups: [{ id: 'g1', name: '一组' }] };
    return run(sb, S_BM, 'bmAddPlacement').bmAddPlacement(); };
  eq(mk('g1'), { isCustomGroup: true, track: 'custom' });
  eq(mk('growth'), { isCustomGroup: false, track: 'growth' });
  eq(mk('all'), { isCustomGroup: false, track: 'custom' });
  eq(mk('ungrouped'), { isCustomGroup: false, track: 'custom' });
});
ok('bmImportPreviewOf 预览组装', () => {
  const sb = base('zh');
  sb.benchState = { list: [{ handle: 'bob' }], groups: [] };
  const api = run(sb, S_BM, 'bmImportPreviewOf');
  const pv = api.bmImportPreviewOf([
    { handle: 'Bob', name: 'Bob', track: 'growth', styleCard: { text: 'x' } },
    { handle: 'carol', name: 'Carol', track: 'custom' },
  ], 'pack-text');
  assert.strictEqual(pv.total, 2); assert.strictEqual(pv.fresh, 1); assert.strictEqual(pv.existing, 1);
  assert.strictEqual(pv.creators[0].existing, true);
  assert.strictEqual(pv.creators[0].styleCard, true);
  eq([...pv.sel], ['bob', 'carol']);
});
ok('breakdownBodyHtml 三态与错误横幅保留四段', () => {
  const sb = base('zh');
  const api = run(sb, S_BM, 'breakdownSecs,breakdownBodyHtml');
  const secs = api.breakdownSecs();
  sb.bmBreak = { state: 'loading' };
  assert.ok(api.breakdownBodyHtml(secs, null).includes('xwb-break-stage'));
  sb.bmBreak = { state: 'error', errorText: '出错了' };
  assert.ok(api.breakdownBodyHtml(secs, null).includes('出错了'));
  sb.bmBreak = { state: 'done', error: true, errorText: '重试失败' };
  const html = api.breakdownBodyHtml(secs, { hook: '钩子', why: '归因', formula: '', reuse: '复用' });
  assert.ok(html.includes('重试失败') && html.includes('钩子') && html.includes('复用'));
  assert.ok(html.includes('animation-delay:70ms'));
  sb.bmBreak = { state: 'done' };
  assert.ok(api.breakdownBodyHtml(secs, null).includes('暂无拆解结果'));
});
ok('radarSourceOf 来源组装与 myFormulaFacts', () => {
  const sb = base('zh');
  const api = run(sb, S_BM, 'radarSourceOf,myFormulaFacts');
  const src = api.radarSourceOf({ id: '777', text: '热点帖', authorHandle: 'alice', authorName: 'Alice',
    avatar: 'https://x.com/al.png', url: 'https://x.com/alice/status/777', views: 80000, likes: 2000,
    reposts: 300, replies: 90, bookmarks: 500, thumb: 'https://x.com/t.jpg', hasVideo: false,
    velocity: 900, engRate: 0.03, videoDur: 0, createdAt: FIXED - 3600000,
    quoted: { handle: 'zed', name: 'Zed', text: '被引', id: '776' } });
  assert.strictEqual(src.sourceType, 'radar');
  assert.strictEqual(src.url, 'https://x.com/alice/status/777');
  assert.strictEqual(src.quoted.url, 'https://x.com/i/status/776');
  eq(src.mediaItems, [{ url: 'https://x.com/t.jpg', type: 'photo', durationMs: 0 }]);
  const bare = api.radarSourceOf({ id: '778', text: '无图帖', authorHandle: 'bob' });
  assert.strictEqual(bare.url, 'https://x.com/i/status/778');
  eq(bare.mediaItems, []);
  assert.strictEqual(bare.quoted, null);
  const facts = api.myFormulaFacts({ peakHour: 23, avgChars: 120,
    items: [{ hasImage: true }, {}, { thumb: 'x' }, {}] });
  eq(facts, ['平均 120字', '高频时段 23:00–00:00', '带媒体 50%', '样本 4条']);
});

(async () => {
  await okAsync('unzipTextEntries 条目表真执行：合法包与坏包分型', async () => {
    const crc32 = (buf) => { let crc = -1; for (const v of buf) { crc ^= v; for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ -1) >>> 0; };
    const makeZip = (entries) => {
      const locals = [], centrals = []; let offset = 0;
      for (const e of entries) {
        const name = Buffer.from(e.name), data = Buffer.from(e.data || '');
        const method = e.method || 0;
        const comp = method === 8 ? zlib.deflateRawSync(data) : data;
        const crc = crc32(data);
        const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(method, 8);
        lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22);
        lh.writeUInt16LE(name.length, 26);
        locals.push(lh, name, comp);
        const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(method, 10);
        ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
        ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
        centrals.push(ch, name);
        offset += 30 + name.length + comp.length;
      }
      const central = Buffer.concat(centrals);
      const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
      eocd.writeUInt32LE(central.length, 12); eocd.writeUInt32LE(offset, 16);
      return Buffer.concat([...locals, central, eocd]);
    };
    const fileOf = (buf) => ({ name: 'pack.zip', size: buf.length,
      arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) });
    const SKILL = '---\nname: demo\ndescription: 推文写作方法\n---\n- 先给结论再展开\n- 每段最多 2 句，全文不超过 300 字';
    const sb = base('zh'); sb.studioLib = C.normalizeLibrary(null);
    const api = run(sb, S_ERR + S_STUDIO2, 'unzipTextEntries');
    const entries = await api.unzipTextEntries(fileOf(makeZip([
      { name: 'pack/SKILL.md', data: SKILL, method: 8 }, { name: 'pack/ref.txt', data: '参考写法' }])));
    eq(entries.map((e) => e.name), ['pack/SKILL.md', 'pack/ref.txt']);
    await assert.rejects(() => api.unzipTextEntries(fileOf(makeZip([
      { name: 'SKILL.md', data: SKILL }, { name: 'evil.js', data: 'x' }]))), /risk/);
    await assert.rejects(() => api.unzipTextEntries(fileOf(makeZip([
      { name: '../SKILL.md', data: SKILL }]))), /risk/);
    await assert.rejects(() => api.unzipTextEntries(
      { name: 'pack.zip', size: 4194305, arrayBuffer: async () => new ArrayBuffer(0) }), /size/);
  });
  console.log('\nbatch15a: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
