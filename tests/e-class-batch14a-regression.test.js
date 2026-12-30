/* E 类切除第十四批轨A回归：workbench 三组自有重写后口径不变。
 * G1 设置/会员/巡检、G2 数据气泡/提醒、G3 图库/诊断。
 * 全部源码切片真执行，不是静态扫描；三语输出与改前金标准逐字一致
 * （巡检弹窗一处例外：改前注释吞掉拼接符导致 innerHTML 截断在
 * 时间范围段，本批组装收口后整弹窗恢复，前缀逐字一致）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
const EX = require('../src/exposure-core.js');
const EC = require('../src/earnings-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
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
const esc = (s) => String(s == null ? '' : s).replace(/[&<>\"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[c]));
function makeEl(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(), children: [], dataset: {}, attrs: {},
    listeners: {}, innerHTML: '', textContent: '', hidden: false, isConnected: true,
    offsetWidth: 300, offsetHeight: 80, value: '', disabled: false, className: '',
    style: { _p: {},
      setProperty(k, v, pr) { this._p[k] = [v, pr || '']; },
      getPropertyValue(k) { return this._p[k] ? this._p[k][0] : ''; },
      getPropertyPriority(k) { return this._p[k] ? this._p[k][1] : ''; } },
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f == null) f = !this._s.has(c); if (f) this._s.add(c); else this._s.delete(c); return f; },
      contains(c) { return this._s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    appendChild(c) { this.children.push(c); return c; },
    remove() { this.removed = true; this.isConnected = false; },
    focus() { this.focused = true; }, click() { this.clicked = true; },
    contains() { return false; }, closest() { return null; }, matches() { return false; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { top: 100, bottom: 700, left: 900, right: 1260, width: 360, height: 600 }; },
  };
}
function base(lg, extra) {
  const log = [], timers = [], storageData = {};
  const sb = {
    console: { info: () => {}, error: () => {}, log: () => {} },
    Date: FakeDate, esc, C, EX, log, timers,
    lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    rngSep: () => (lg === 'en' ? ' – ' : ' ～ '), moneySep: () => (lg === 'en' ? '–' : '～'),
    ic: (n) => '<i data-ic="' + n + '"></i>', IC: { verified: '<svg data-vf></svg>' },
    Sprite: { PERK_MASCOT_SVGS: { pack: '<svg pp>', wand: '<svg pw>', sync: '<svg ps>' },
      PRO_MASCOT_SVG: '<svg pro>', PRO_MASCOT_MINI_SVG: '<svg pm>', MASCOT_MINI_SVG: '<svg mini>',
      MASCOT_CLOUD_SVG: '<svg cloud>', VELOCITY_MASCOT_SVGS: { sprout: '<svg s1>', surging: '<svg s2>', viral: '<svg s3>' },
      ENGINE_MASCOT_SVGS: { grok: '<svg eg>', pro: '<svg ep>', custom: '<svg ec>' },
      renderPeekSpirit: (k, d) => '<svg peek-' + k + '-' + !!d + '>' },
    PAY_LOGOS: { visa: '<svg visa>', mastercard: '<svg mc>', apple: '<svg apple>', google: '<svg gpay>', alipay: '<svg ali>', wechat: '<svg wx>', card: '<svg card>' },
    MODE_SVGS: { sidebar: '<svg dock>', float: '<svg float>' },
    TIP_POST_BADGE_HTML: '<b data-badge></b>',
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: (id) => log.push('clearTimeout:' + id),
    requestAnimationFrame: (fn) => { timers.push({ fn, ms: 'raf' }); return 99; },
    URL: { createObjectURL: () => 'blob:fake', revokeObjectURL: (u) => log.push('revoke:' + u) },
    Blob: class { constructor(parts) { log.push('blob:' + parts.join('').length); } },
    location: { pathname: '/home', assign: (u) => log.push('assign:' + u) },
    navigator: { userAgent: 'UA-test' },
    localStorage: { removeItem: (k) => log.push('lsRemove:' + k) },
    POS_KEY: 'pos', UI_PREF_KEY: 'uipref', BM_STATE_KEY: 'bmstate', DIAG_LOG_KEY: 'diaglog',
    chrome: { runtime: { lastError: null, getManifest: () => ({ version: 'v0.0.1' }) },
      storage: { local: {
        get: (keys, cb) => cb(JSON.parse(JSON.stringify(storageData))),
        set: (obj, cb) => { Object.assign(storageData, JSON.parse(JSON.stringify(obj))); if (cb) cb(); },
        clear: (cb) => { log.push('storeClear'); if (cb) cb(); } } } },
    __storageData: storageData,
    settings: { lang: 'zh', timezone: 'auto', aiSpriteQuotes: true, aiSpritePeekFreq: 'normal', metricAutoPeek: true },
    account: { handle: 'Stone', name: 'Stone', avatar: 'https://x.com/a.png', followers: 12345, verifiedFollowers: 620 },
    cycle: null, earnings: null, earnMeta: {}, tab: 'me', collapsed: false, root: null,
    wbDraft: null, wbSetOpen: false, wbMemberOpen: false, wbSetTab: 'general', wbClearArm: false,
    tzPopOpen: false, tzQuery: '', diagExportNote: '', diagExportFailed: false, diagExportTimer: 0, diagLogs: [],
    patrolDraft: null, patrolOpen: false, patrolPortal: null, patrolBlacklist: [], patrolBlacklistLoaded: false,
    benchState: null, benchmarks: [], wbPlan: 'annual', wbLicMsg: '', acctMenuOpen: false,
    grokQuota: null, grokQuotaBusy: false, radarItems: [], studioLib: null, myPosts: [],
    galleryEl: null, galleryItems: [], galleryIndex: 0,
    lastSnapRefreshAt: 999, panelPosCache: {}, postArchive: {}, snaps: {}, myFormula: {},
    analysisOpen: false, expPortal: null, portalSyntheticOk: false,
    render: () => log.push('render'), showFlash: (m) => log.push('flash:' + m),
    brain: () => null, isDockMode: () => false, resolveZone: () => 'Asia/Shanghai',
    tzOffsetMin: () => 480,
    spriteAcctState: (st) => (st && typeof st === 'object' ? st : {}),
    spriteStateWith: (st, patch) => Object.assign({}, st || {}, patch),
    saveSettings: () => log.push('saveSettings'),
    applyDisplayMode: () => log.push('applyDisplayMode'), applyCollapse: () => log.push('applyCollapse'),
    cancelPanelMotion: () => {}, wbDragEnd: null, shell: () => '<shell>', bind: () => log.push('bind'),
    loadData: (cb) => { if (cb) cb(); }, refreshSnapshots: () => log.push('refreshSnapshots'),
    setAcctMenu: (o) => log.push('setAcctMenu:' + o),
    rememberPortalFocus: (k) => log.push('remember:' + k), restorePortalFocus: (k) => log.push('restore:' + k),
    lockScroll: (n) => log.push('lockScroll:' + n), unlockScroll: (n) => log.push('unlockScroll:' + n),
    addBenchmarkHandle: (h) => log.push('addBenchmark:' + h), onImgError: () => {},
    licStatusText: () => 'LIC-STATUS', tzPickerHtml: () => '<tzpicker>',
    grokQuotaBoxHtml: () => '<grokquota>', proEngineBoxHtml: () => '<proengine>',
    reviewUrl: () => 'https://example.com/review',
    copyTextShared: () => Promise.resolve(true),
    recordDiag: (a, b) => log.push('diag:' + a + ':' + b),
    mediaSizeUrl: (u, s) => u + '?name=' + s,
    radarPostUrl: (x) => (/^https:\/\/(?:www\.)?x\.com\//.test(String((x && x.url) || ''))
      ? x.url : (/^\d+$/.test(String((x && x.id) || '')) ? 'https://x.com/i/status/' + x.id : '')),
    exactCount: (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString('en-US') : '—'),
    moneyText: (v, d) => '$' + Number(v || 0).toFixed(d == null ? 2 : d),
    earnHidden: () => false, expHM: (ms) => new Date(ms).toISOString().slice(11, 16),
    expComparison: (o) => ({ summary: 'SUM', formula: 'FORM', steps: [['S1', 'V1']], changePct: 0.25 }),
    metricChangeHtml: (v) => '<MC ' + v + '>',
    contentPostsToday: () => ({ rows: [], syncedAt: 0, todayKey: '2026-12-29', fromArchive: false }),
    dataTimeHM: (ms) => 'HM' + ms, renderReferenceTip: (e) => '<REF ' + e + '>',
    expCubicPath: (pts) => pts.map((p, i) => (i ? 'L ' : 'M ') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' '),
    $: () => null, wireCustomBlink: () => 0,
  };
  sb.window = { XAM: {}, innerWidth: 1400, innerHeight: 900, confirm: () => true, prompt: () => null, __xamSpiritPause: null };
  sb.G = sb.window;
  sb.document = { hidden: false, visibilityState: 'visible', activeElement: null,
    body: makeEl('body'), documentElement: makeEl('html'),
    createElement: (tag) => makeEl(tag),
    addEventListener: (ev, fn) => { (sb.__docHandlers = sb.__docHandlers || {})[ev] = fn; },
    querySelector: () => null, getElementById: () => null };
  Object.assign(sb, extra || {});
  return sb;
}
const run = (sb, code, api) => { vm.runInNewContext(code + '\nthis.__api={' + api + '};', sb); return sb.__api; };

const R1 = slice('  function openPanelSettings()', '  function setToggle(');
const R2 = slice('  function paintProBadge()', '  function licStatusText()');
const R3 = slice('  function grokQuotaBoxHtml()', '  function refreshGrokQuotaUi(');
const R4 = slice('  function renderMembership()', '  function patrolSeg(');
const R5 = slice('  function patrolSeg(', '  function velStageHtml(');
const R6 = slice('  function velStageHtml(', '  function renderPanelSettings()');
const R7 = slice('  function renderPanelSettings()', '  let lastBodyHtml');
const R8 = slice('  function renderLiveTip(', '  let prevLiveTotal');
const R9 = slice('  let prevLiveTotal', '  /* 涨粉趋势卡');
const R10 = slice('  function renderEstInfo()', '  function metricDetailHtml(');
const R11 = slice('  function metricDetailHtml(', '  let metricQueue');
const R12 = slice('  let metricQueue', '  function runPolish()');
const R13 = slice('  function downloadText(', '  function capSmallMap(');
const R14 = slice('  let galleryHoverTimer', '  function markCelebrated()');

/* ---- G1 设置/会员/巡检 ---- */
ok('设置草稿归一：语言保留 ja、巡检档位回退、冷却钳制', () => {
  const sb = base('zh', { settings: { lang: 'ja', panelSkin: 'blue', replyReviewWindowHours: 72,
    replyReviewBatchLimit: 7, aiSpritePeekCooldownMin: 3, aiSpritePeekDailyMax: 99,
    replyReviewVoiceHandle: '@Stone', earnSyncIntervalMin: 10 } });
  sb.__storageData.xam_ai_sprite_state_v1 = { persona: '人设', mutedUntil: 123 };
  run(sb, R1, 'openPanelSettings').openPanelSettings();
  assert.strictEqual(sb.wbDraft.lang, 'ja');
  assert.strictEqual(sb.wbDraft.panelSkin, 'blue');
  assert.strictEqual(sb.wbDraft.replyReviewWindowHours, 12);
  assert.strictEqual(sb.wbDraft.replyReviewBatchLimit, 10);
  assert.strictEqual(sb.wbDraft.aiSpritePeekCooldownMin, 5);
  assert.strictEqual(sb.wbDraft.aiSpritePeekDailyMax, 50);
  assert.strictEqual(sb.wbDraft.replyReviewVoiceHandle, 'stone');
  assert.strictEqual(sb.wbDraft.persona, '人设');
  assert.strictEqual(sb.wbDraft.mutedUntil, 123);
});
ok('设置保存：persona 截 2500 且不进 patch、切语言整壳重绘', () => {
  const sb = base('ja', { wbDraft: { lang: 'ja', timezone: 'UTC', persona: 'p'.repeat(3000), personaLoaded: true },
    settings: { lang: 'zh' } });
  sb.root = makeEl('div');
  let patchSeen = null;
  sb.G.XAM = { settings: { saveSettings: (patch, done) => { patchSeen = patch; done(Date.now(), null); } },
    I18n: { applySetting: () => sb.log.push('applySetting') },
    Timezone: { setCurrent: (z) => sb.log.push('setCurrent:' + z) } };
  run(sb, R1, 'savePanelSettings').savePanelSettings();
  assert.strictEqual(patchSeen.persona, undefined);
  assert.strictEqual(sb.__storageData.xam_ai_sprite_state_v1.persona.length, 2500);
  assert.strictEqual(sb.root.innerHTML, '<shell>');
  assert.ok(sb.log.includes('flash:设置已保存'));
});
ok('清空数据：二次确认+全清+对标空状态回写', () => {
  const sb = base('zh', { radarItems: [1], benchmarks: [2] });
  const api = run(sb, R1, 'clearPanelData');
  api.clearPanelData();
  assert.strictEqual(sb.wbClearArm, true);
  api.clearPanelData();
  assert.strictEqual(sb.radarItems.length, 0);
  assert.strictEqual(sb.__storageData.bmstate.presetImported, true);
  assert.ok(sb.log.includes('storeClear'));
});
ok('Pro 徽章两态 aria 互斥', () => {
  for (const pro of [false, true]) {
    const els = { xwbPro: makeEl('button'), xwbProText: makeEl('span') };
    const sb = base('en', { acctMenuOpen: true, $: (id) => els[id] || null });
    sb.G.XAM = { License: { isPro: () => pro } };
    run(sb, R2, 'paintProBadge').paintProBadge();
    if (pro) {
      assert.strictEqual(els.xwbProText.textContent, 'Pro');
      assert.strictEqual(els.xwbPro.attrs['aria-expanded'], 'true');
      assert.strictEqual(els.xwbPro.attrs['aria-haspopup'], undefined);
    } else {
      assert.strictEqual(els.xwbPro.attrs['aria-haspopup'], 'dialog');
      assert.ok(sb.log.includes('setAcctMenu:false'));
    }
  }
});
ok('Grok 额度盒：分档条色/用尽提示/未知态刷新钮', () => {
  const cases = [[0, 'is-empty'], [10, 'is-low'], [30, 'is-warn'], [31, '']];
  for (const [rem, cls] of cases) {
    const sb = base('zh', {});
    sb.brain = () => ({ grokQuotaModel: () => ({ state: 'ok', remainingPct: rem, empty: rem === 0, low: rem === 10, resetAtMs: 0 }) });
    const html = run(sb, R3, 'grokQuotaBoxHtml').grokQuotaBoxHtml();
    assert.ok(html.includes('xwb-gq-bar' + (cls ? ' ' + cls : '"')), rem + ' ' + cls);
    assert.ok(html.includes('aria-valuenow="' + rem + '"'));
  }
  const sb = base('en', {});
  const html = run(sb, R3, 'grokQuotaBoxHtml').grokQuotaBoxHtml();
  assert.ok(html.includes('Retry'));
});
ok('会员页三语：计划顺序/支付徽章分组/已开通无购买区', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = base(lg, { wbPlan: 'annual' });
    sb.G.XAM = { License: { isPro: () => false } };
    sb.renderProClientSections = () => '<proclient>';
    const html = run(sb, R4, 'renderMembership').renderMembership();
    assert.ok(html.indexOf('data-v="monthly"') < html.indexOf('data-v="annual"'));
    assert.ok(html.indexOf('data-v="annual"') < html.indexOf('data-v="quarterly"'));
    assert.ok(html.includes(lg === 'zh' ? 'data-pay="alipay"' : 'data-pay="visa"'));
    const sbPro = base(lg, {});
    sbPro.G.XAM = { License: { isPro: () => true } };
    sbPro.renderProClientSections = () => '<proclient>';
    const proHtml = run(sbPro, R4, 'renderMembership').renderMembership();
    assert.ok(!proHtml.includes('xwb-mem-plans') && proHtml.includes('mem-manage'));
  }
});
ok('巡检弹窗整表渲染（截断修复）：五段+黑名单+页脚齐全', () => {
  const sb = base('zh', { root: makeEl('div'), patrolOpen: true,
    patrolBlacklist: ['dave', { handle: 'erin', reason: 'bot' }],
    benchmarks: [{ handle: 'bob', name: 'Bob', avatar: 'https://x.com/b.png' }],
    patrolDraft: { replyReviewWindowHours: 48, replyReviewBatchLimit: 5, replyReviewFreq: 'low', replyReviewVoiceHandle: 'bob' } });
  run(sb, R5, 'renderPatrolSettings').renderPatrolSettings();
  const html = sb.patrolPortal.innerHTML;
  for (const frag of ['未回复时间范围', '每次生成卡片数', '巡检提醒频率', '回复风格分身',
    '免回复黑名单', '立即巡检', 'data-patrol="done"', 'AI 机器人', 'aria-pressed="true"']) {
    assert.ok(html.includes(frag), frag);
  }
  assert.ok(html.endsWith('</section></div>'));
});
ok('巡检点击分发：分段/分身/黑名单/合成点击拒绝/完成落盘', () => {
  const sb = base('zh', { root: makeEl('div'), patrolOpen: true, patrolBlacklist: ['dave'],
    patrolBlacklistLoaded: true, benchmarks: [{ handle: 'bob', name: 'Bob' }],
    patrolDraft: { replyReviewWindowHours: 12, replyReviewBatchLimit: 10, replyReviewFreq: 'normal', replyReviewVoiceHandle: '' } });
  const portal = makeEl('div'); const btns = [];
  const mkBtn = (act, v) => { const b = makeEl('button'); b.attrs['data-patrol'] = act; if (v != null) b.attrs['data-v'] = v; btns.push(b); return b; };
  mkBtn('replyReviewWindowHours', '48'); mkBtn('voice', 'bob'); mkBtn('bl-remove', 'dave'); mkBtn('done');
  portal.querySelectorAll = () => btns;
  portal.querySelector = () => null;
  sb.patrolPortal = portal;
  run(sb, R5, 'renderPatrolSettings').renderPatrolSettings();
  const fire = (i, trusted) => btns[i].listeners.click[0]({ isTrusted: trusted !== false, target: btns[i] });
  fire(0, false);
  assert.strictEqual(sb.patrolDraft.replyReviewWindowHours, 12, '合成点击拒绝');
  fire(0); assert.strictEqual(sb.patrolDraft.replyReviewWindowHours, 48);
  fire(1); assert.strictEqual(sb.patrolDraft.replyReviewVoiceHandle, 'bob');
  fire(2); assert.strictEqual(sb.patrolBlacklist.length, 0);
  fire(3);
  assert.strictEqual(sb.patrolOpen, false);
  assert.strictEqual(sb.__storageData.xam_reply_review_v1.blacklist.length, 0);
});
ok('设置小件：流速预览/版本钮/形象名/免打扰文案', () => {
  const sb = base('en', {});
  const api = run(sb, R6, 'velStageHtml,extVersion,voiceLookLabel,versionBtnHtml,muteUntilLabel');
  assert.ok(api.velStageHtml(false).includes('is-off'));
  assert.strictEqual(api.extVersion(), '0.0.1');
  assert.ok(api.versionBtnHtml('x').includes('v0.0.1'));
  assert.strictEqual(api.voiceLookLabel({ shape: 'cat', id: 'x' }), 'Kitten');
  assert.strictEqual(api.voiceLookLabel({ shape: 'zz', id: 'zz-id' }), 'zz-id');
  assert.ok(api.muteUntilLabel(FIXED).startsWith('today '));
  assert.ok(api.muteUntilLabel(FIXED + 86400000).startsWith('tomorrow '));
});
ok('面板设置两页：通用段/精灵页免打扰四态/页签', () => {
  const mk = (tab, draft) => {
    const sb = base('zh', { wbDraft: draft, wbSetTab: tab });
    sb.setToggle = (key, label, desc) => '<toggle ' + key + '|' + desc + '>';
    return run(sb, R6 + '\n' + R7, 'renderPanelSettings').renderPanelSettings();
  };
  const general = mk('general', { wbDisplayMode: 'dock', panelSkin: 'blue', lang: 'ja', earnSyncIntervalMin: 10, hotSyncIntervalMin: 5 });
  assert.ok(general.includes('data-v="dock" aria-pressed="true"'));
  assert.ok(general.includes('10 分钟'));
  const muted = mk('sprite', { aiEngineMode: 'grok', aiSpriteQuotes: true, aiSpritePeekFreq: 'low', mutedUntil: FIXED + 3600000, replyReviewAuto: true, replyReviewFreq: 'high' });
  assert.ok(muted.includes('已免打扰至') && muted.includes('set-unmute') && muted.includes('<grokquota>'));
  const low = mk('sprite', { aiEngineMode: 'pro', aiSpriteQuotes: true, aiSpritePeekFreq: 'low', mutedUntil: 0, replyReviewAuto: false });
  assert.ok(low.includes('当前为低打扰频率') && low.includes('<proengine>'));
});

/* ---- G2 数据气泡/提醒 ---- */
const CYCLE = {
  payDate: '2027-01-05', from: '2026-12-22', to: '2027-01-05', toDisplay: '2027-01-04', lastKey: '2026-12-28',
  est: { mid: 123.4, lo: 100, hi: 150 }, method: 'rpm', rateMid: 0.3412, rateMode: 'full',
  samples: [{ date: '2026-12-22', from: '2026-12-08', to: '2026-12-22', covered: 14, days: 14, amount: 98.5, impV: 288000 }],
  totalAmount: 98.5, totalImpV: 288000, impV: 200000, covered: 7, days: 14, perDay: 28571,
  projected: true, projectedImpV: 400000, soFar: 61.7, ratio: 0.12, shareImp: 190000, verifiedOk: true,
  since: { payDate: '2027-01-05', from: '2026-12-22', cutoff: '2027-01-05', dataTo: '2026-12-28', recentTo: '2026-12-29',
    total: 2100000, extra: 50000, days: 6, dailyLength: 7,
    comparison: { from: '2026-12-08', total: { previous: 1800000, estimated: true, end: FIXED + 3600000 }, verified: { previous: 170000, estimated: false, end: FIXED } } },
  accumulating: { impV: 50000, from: '2027-01-05', to: '2027-01-19', payDate: '2027-01-19', covered: 3 },
};
const tipSb = (lg, extra) => {
  const sb = base(lg, Object.assign({ cycle: CYCLE }, extra || {}));
  sb.G.XAM = { EarningsCore: EC, EarningsDashboardCore: { INDUSTRY_VERIFIED_SHARE: 0.1 } };
  return sb;
};
ok('今日悬浮：发布排行/类型计数/来源分型三语', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = tipSb(lg);
    sb.contentPostsToday = () => ({ rows: [
      { id: '111', views: 9000, text: '第一帖', kind: 'post' },
      { id: '222', views: 500, text: '', kind: 'reply' },
    ], syncedAt: FIXED, todayKey: '2026-12-29', fromArchive: false });
    const api = run(sb, R10 + '\n' + R11 + '\n' + R8, 'renderLiveTip,renderLiveEstTip,renderWeekTip');
    const live = { date: '2026-12-29', prevDate: '2026-12-28', total: 50000, prevTotal: 40000, asOf: FIXED, source: 'hourly', estVerified: 6000, share: 0.12, shareSource: 'cycle', shareFrom: '2026-12-22', shareTo: '2026-12-28' };
    const html = api.renderLiveTip(live);
    assert.ok(html.includes('xwb-sw-posts') && html.includes('width:100%') && html.includes('width:6%'), lg);
    assert.ok(api.renderLiveEstTip(live).includes('12.00%'), lg);
    assert.ok(api.renderWeekTip({ impV: 200000, prevImpV: 170000, from: '2026-12-23', to: '2026-12-29', days: 7 }).includes('+20'), lg);
  }
});
ok('实时双卡：单卡整行/占比子行/无数据不渲染', () => {
  const sb = tipSb('zh', { cycle: Object.assign({}, CYCLE, { dmodel: {
    todayLive: { total: 50000, date: '2026-12-29', changePct: 12.5, estVerified: 6000, share: 0.12 },
    last7: { impV: 200000, deltaPct: 5 }, spark: [{ value: 10 }, { value: 30 }, { value: 20 }] } }) });
  const api = run(sb, R10 + '\n' + R11 + '\n' + R8 + '\n' + R9, 'renderLiveCards');
  const html = api.renderLiveCards();
  assert.ok(html.includes('xwb-live-today') && html.includes('xwb-live-7d') && html.includes('（12%）'));
  assert.ok(!html.includes('grid-template-columns'));
  const sb2 = tipSb('zh', { cycle: Object.assign({}, CYCLE, { dmodel: {} }) });
  assert.strictEqual(run(sb2, R10 + '\n' + R11 + '\n' + R8 + '\n' + R9, 'renderLiveCards').renderLiveCards(), '');
});
ok('预估说明三分支：无数据/reference/history/rpm 三步', () => {
  const mk = (cyc) => run(tipSb('zh', { cycle: cyc }), R10 + '\n' + R11, 'renderEstInfo').renderEstInfo();
  assert.ok(mk(Object.assign({}, CYCLE, { est: {} })).includes('还缺少数据'));
  assert.strictEqual(mk(Object.assign({}, CYCLE, { referencePer10k: 5 })), '<REF false>');
  assert.ok(mk(Object.assign({}, CYCLE, { method: 'history' })).includes('中间值'));
  const rpm = mk(CYCLE);
  assert.ok(rpm.includes('算单价') && rpm.includes('相乘得出预估') && rpm.includes('其中目前已赚'));
});
ok('金额格式化与日期推移口径', () => {
  const api = run(tipSb('zh'), R10, 'tipMoney,tipUnitMoney,addDaysStr,metricSpiritSvg');
  assert.strictEqual(api.tipMoney(1234.567), '$1,234.57');
  assert.strictEqual(api.tipMoney(null), '—');
  assert.strictEqual(api.tipUnitMoney(0.00001), '<$0.0001');
  assert.strictEqual(api.tipUnitMoney(0.005), '$0.0050');
  assert.strictEqual(api.addDaysStr('2026-02-31', 1), '');
  assert.strictEqual(api.addDaysStr('2026-12-29', 1), '2026-12-30');
  assert.ok(api.metricSpiritSvg('views').includes('ms-bars'));
  assert.ok(api.metricSpiritSvg('earnings').includes('ms-coin'));
});
ok('收益悬浮组：累计三态/预估/累计中/曝光占比', () => {
  const sb = tipSb('en', { earnMeta: { totalSource: 'rewards', totalPayoutCount: 4, totalSyncedAt: FIXED },
    earnings: { payouts: [{ date: '2026-12-22', amount: 98.5 }] } });
  const api = run(sb, R10 + '\n' + R11,
    'renderTotalEarningsTip,renderEstimateTip,renderAccrualTip,expoPeriodTip,expoMetricTip,expoShareTip');
  assert.ok(api.renderTotalEarningsTip({ total: 308.5, payouts: sb.earnings.payouts }).includes('Reported lifetime total'));
  assert.ok(api.renderEstimateTip('next').includes('estimate'));
  assert.ok(api.renderEstimateTip('earned').includes('目前已赚'));
  assert.ok(api.renderAccrualTip().includes('目前累计'));
  assert.ok(api.expoPeriodTip().includes('01.05'));
  assert.ok(api.expoMetricTip(true, 2100000, 250000).includes('蓝V曝光'));
  assert.ok(api.expoMetricTip(false, 2100000, 250000).includes('未汇总的日期按小时补入'));
  assert.ok(api.expoShareTip(0.12, 250000).includes('1.2×'));
  assert.ok(api.expoShareTip(null, 250000).includes('—'));
});
ok('数据提醒文案分发与滚动锁引用计数', () => {
  const sb = base('zh', { root: makeEl('div') });
  const api = run(sb, R12, 'metricDescribe,lockScroll,unlockScroll,metricEnabled');
  assert.deepStrictEqual(api.metricDescribe({ kind: 'today', before: 1, after: 50000, milestone: 50000 })[0], '今日曝光突破');
  assert.ok(api.metricDescribe({ kind: 'share', before: 12, after: 10, down: true })[2].includes('低了'));
  assert.strictEqual(api.metricDescribe({ kind: 'week', before: 100, after: 200, rate: 1500 })[1], '999%+');
  api.lockScroll('a'); api.lockScroll('b');
  assert.strictEqual(sb.document.body.style.getPropertyValue('overflow-x'), 'hidden');
  api.unlockScroll('a');
  assert.strictEqual(sb.document.body.style.getPropertyValue('overflow-x'), 'hidden');
  api.unlockScroll('b');
  assert.strictEqual(sb.document.body.style.getPropertyValue('overflow-x'), '');
  assert.strictEqual(api.metricEnabled(), true);
});
ok('数据提醒队列：首查静默、二查展示、关闭清队列', () => {
  const sb = base('zh', { root: makeEl('div'), cycle: Object.assign({}, CYCLE, {
    dmodel: { todayLive: { isToday: true, date: '2026-12-29', total: 50000, source: 'hourly' },
      last7: { days: 7, impV: 200000, to: '2026-12-29', prevImpV: 170000, deltaPct: 17 } },
    hasWindow: true, imp: 2100000, impV: 250000, recentExtra: 50000 }) });
  const card = makeEl('div'), anchor = makeEl('div');
  anchor.getBoundingClientRect = () => ({ top: 200, bottom: 240, left: 900, right: 1260, width: 360, height: 40 });
  sb.root.querySelector = (sel) => sel === '.xwb-card' ? card : /celeb|ob-modal/.test(sel) ? null : anchor;
  const origCreate = sb.document.createElement;
  sb.document.createElement = (tag) => { const el = origCreate(tag); const x = makeEl('button'); el.querySelector = () => x; el.__x = x; return el; };
  const api = run(sb, R12, 'checkMetricAlerts,scheduleMetricPos');
  api.checkMetricAlerts();
  assert.strictEqual(sb.document.body.children.length, 0, '首查静默');
  sb.cycle = Object.assign({}, sb.cycle, { imp: 2200000, impV: 260000 });
  api.checkMetricAlerts();
  const shown = sb.document.body.children[sb.document.body.children.length - 1];
  assert.ok(shown && shown.innerHTML.includes('本期曝光比上次多了'));
  api.scheduleMetricPos();
  const raf = sb.timers.find((t) => t.ms === 'raf');
  raf.fn();
  assert.ok(shown.style.left.endsWith('px'));
  shown.__x.listeners.click[0]({ isTrusted: true });
  assert.strictEqual(shown.removed, true);
});

/* ---- G3 图库/诊断 ---- */
ok('诊断导出：文件名时区戳/成功 note/4 秒清除', () => {
  const sb = base('zh', { diagLogs: [{ a: 1 }], wbSetOpen: true });
  sb.G.XAM = { Timezone: { fmtFull: () => '2026-12-29 12:00:00' } };
  run(sb, R13, 'exportDiagnostic').exportDiagnostic();
  assert.strictEqual(sb.diagExportNote, '诊断日志已导出');
  assert.strictEqual(sb.diagExportFailed, false);
  sb.timers.filter((t) => t.ms === 4000).pop().fn();
  assert.strictEqual(sb.diagExportNote, '');
});
ok('图库灯箱：打开/翻页/键盘/角标优先级', () => {
  const sb = base('zh', { root: makeEl('div') });
  sb.radarItems = [
    { id: '111', thumb: 'https://x.com/1.jpg', url: 'https://x.com/a/status/111', mediaCount: 3 },
    { id: '222', thumb: 'https://x.com/2.jpg', hasVideo: true },
    { id: '444', thumb: 'https://x.com/4.jpg', note: 'GIF' },
  ];
  const api = run(sb, R14, 'openGallery,closeGallery');
  api.openGallery('111');
  assert.ok(sb.galleryEl.innerHTML.includes('查看原帖'));
  assert.ok(sb.galleryEl.innerHTML.includes('>3</span>'));
  const click = sb.galleryEl.listeners.click[0];
  const ev = (act) => ({ isTrusted: true, target: { closest: () => ({ getAttribute: () => act }), classList: { contains: () => false } } });
  click(ev('next'));
  assert.strictEqual(sb.galleryIndex, 1);
  assert.ok(sb.galleryEl.innerHTML.includes('>视频</span>'));
  sb.galleryEl.listeners.keydown[0]({ key: 'ArrowRight', isTrusted: true, preventDefault: () => {} });
  assert.strictEqual(sb.galleryIndex, 2);
  assert.ok(sb.galleryEl.innerHTML.includes('GIF'));
  sb.galleryEl.listeners.keydown[0]({ key: 'Escape', isTrusted: true, preventDefault: () => {} });
  assert.strictEqual(sb.galleryEl, null);
});
ok('选题画廊归一与悬浮预览几何', () => {
  const sb = base('zh', { root: makeEl('div') });
  sb.studioLib = { topic: [{ id: 't1', url: 'https://x.com/a/status/999', mediaItems: [
    { type: 'image', url: 'https://x.com/a.jpg' },
    { type: 'video', url: 'https://x.com/v.jpg', durationMs: 65000 },
    { type: 'image', url: 'javascript:bad' },
  ] }] };
  const api = run(sb, R14, 'openTopicGallery');
  api.openTopicGallery('t1:1');
  assert.strictEqual(sb.galleryItems.length, 2);
  assert.strictEqual(sb.galleryItems[1].note, '01:05');
  const sb2 = base('zh', { root: makeEl('div') });
  run(sb2, R14, 'hideGalleryHover');
  const tile = makeEl('div'); tile.classList.add('xwb-rowmedia');
  const img = makeEl('img'); img.src = 'https://x.com/p.jpg';
  tile.querySelector = () => img;
  const panel = makeEl('div');
  tile.closest = (sel) => sel === '.xwb-card' ? panel : tile;
  sb2.__docHandlers.pointerover({ target: { closest: () => tile }, pointerType: 'mouse', relatedTarget: null });
  sb2.timers.filter((t) => t.ms === 200).forEach((t) => t.fn());
  const hov = sb2.document.body.children[sb2.document.body.children.length - 1];
  assert.strictEqual(hov.className, 'xwb-hover-preview');
  assert.strictEqual(hov.style.width, '440px');
});

console.log('\nbatch14a: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
