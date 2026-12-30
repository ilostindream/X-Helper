/* E 类切除第十三批轨A回归：workbench 数据余段三组（曝光明细弹窗、
 * 蓝V洞察/收益资格、数据页主屏 renderMe）自有重写后口径不变。
 * 三段均用源码切片真执行，不是静态扫描；曲线控制点为自绘几何。 */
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
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function base(lg, extra) {
  const log = [], timers = [];
  return Object.assign({
    console, Date: FakeDate, esc, C, EX, log, timers,
    lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    rngSep: () => (lg === 'en' ? ' – ' : ' ～ '),
    exactCount: (v) => 'E' + v,
    metricDetailHtml: (d) => '<MD>' + JSON.stringify(d) + '</MD>',
    metricChangeHtml: (v, d) => '<MC ' + v + '/' + d + '>',
    ic: (n) => '<i data-ic="' + n + '"></i>',
    IC: { verified: '<svg data-vf></svg>' },
    tzOffsetMin: () => 480,
    addDaysStr: (k, d) => EX.shiftDay(k, d),
    expoRange: (a, b) => (!a ? '—' : String(a).slice(5).replace(/-/g, '.') +
      (b && b !== a ? (lg === 'en' ? ' – ' : ' ～ ') + String(b).slice(5).replace(/-/g, '.') : '')),
    setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; },
    clearTimeout: (id) => log.push('clearTimeout:' + id),
    requestAnimationFrame: (fn) => { timers.push([fn, 'raf']); return 99; },
    document: { hidden: false, activeElement: null, body: {}, querySelector: () => null },
    window: { XAM: {} },
    G: { XAM: { EarningsCore: EC, EarningsDashboardCore: { REFERENCE_RPM: 0.85 } } },
    account: { handle: 'Stone', verifiedFollowers: 620 },
    contentSync: { handle: 'Stone', posts: [] },
    earnMeta: { handle: 'Stone' },
    panelHandle: () => 'Stone', ownerNow: () => 'stone',
    cleanPostText: (s, n) => String(s || '').slice(0, n),
    postKindLabel: (k) => ({ article: '文章', reply: '回复' }[k] || '短帖'),
    TIP_POST_BADGE_HTML: '<b data-badge></b>',
    ADVICE_KEY: 'advice-key', adviceBusy: true, adviceTimer: 0, adviceEntry: null,
    chrome: { runtime: {}, storage: { local: { set: (o) => log.push('store') } } },
    aiCast: () => false, render: () => log.push('render'),
  }, extra || {});
}

/* ---- 曝光明细弹窗切片 ---- */
function expSb(lg, extra) {
  const sb = base(lg, Object.assign({
    expState: { scope: 'today', kind: 'all', mode: 'published', todayMode: 'delta', chart: 'blue', page: 1 },
    expPortal: null, expCache: null, expCacheKey: '', expCacheAt: 0, EXP_PAGE: 2,
    ensureExpPortal() {
      if (!sb.expPortal) sb.expPortal = { innerHTML: '', querySelector: () => null,
        remove() { sb.log.push('portalRemove'); } };
    },
    exposureData: () => null, exposureDataInner: () => ({ ok: 1 }),
    archiveMineChunked: (cb) => { sb.__archiveCb = cb; },
    loadData: (cb) => { sb.log.push('loadData'); cb(); },
    hideTip: () => sb.log.push('hideTip'),
    rememberPortalFocus: (k) => sb.log.push('remember:' + k),
    restorePortalFocus: (k) => sb.log.push('restore:' + k),
    unlockScroll: (k) => sb.log.push('unlock:' + k),
    radarPostUrl: (x) => (/^https:\/\/(?:www\.)?x\.com\//.test(String((x && x.url) || ''))
      ? x.url : (/^\d+$/.test(String((x && x.id) || '')) ? 'https://x.com/i/status/' + x.id : '')),
    snaps: {}, resolveZone: () => 'Asia/Shanghai',
  }, extra || {}));
  vm.runInNewContext(slice('  /* 曝光明细弹窗组装', '  function shareCopyText()') +
    '\nthis.__api={renderExposureAsync,syncExposureNow,expNiceMax,expCubicPath,expWavePlot,' +
    'expSparseAxis,expComparison,expChartHtml,expSummaryHtml,renderExposure,openExposure,closeExposure};', sb);
  return sb;
}
const days7 = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
  key: '2026-12-' + (23 + i), total: 1000 + i * 300, blue: 200 + i * 40,
  prevTotal: 900 + i * 250, prevBlue: i === 0 ? 0 : 150 + i * 30 }));
const trace = [0, 1, 2, 3].map((i) => ({ ts: FIXED - (3 - i) * 3600000, total: 5000 + i * 700 }));

ok('曝光图表三语：近7天双口径/逐小时/累计轨迹/建基准等待态', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = expSb(lg);
    sb.expState = { scope: '7d', kind: 'all', mode: 'delta', todayMode: 'delta', chart: 'blue', page: 1 };
    const blue = sb.__api.expChartHtml({ chart: { vals: days7 } });
    assert.ok(blue.includes('xexp-chart-svg') && blue.includes('data-v="blue" aria-pressed="true"'), lg + ' 蓝V档');
    assert.strictEqual((blue.match(/data-xwb-tip="exp-chart"/g) || []).length, 7, lg + ' 七个命中区');
    assert.ok(blue.includes('is-peak'), lg + ' 峰值标记');
    sb.expState.chart = 'total';
    assert.ok(sb.__api.expChartHtml({ chart: { vals: days7 } })
      .includes('data-v="total" aria-pressed="true"'), lg + ' 总曝光档');
    sb.expState = { scope: 'today', kind: 'all', mode: 'published', todayMode: 'delta', chart: 'blue', page: 1 };
    const hours = [0, 1, 2, 3].map((h) => ({ ts: FIXED - (7 - h) * 3600000, imp: 100 + h * 50 }));
    assert.ok(sb.__api.expChartHtml({ chart: { kind: 'hours', official: true, hours }, live: { total: 900 } })
      .includes('xexp-chart-hit'), lg + ' 逐小时');
    assert.ok(sb.__api.expChartHtml({ chart: { kind: 'trace', trace } }).includes('xexp-chart-line'), lg + ' 累计轨迹');
    assert.ok(sb.__api.expChartHtml({ chart: { kind: 'trace', trace: trace.slice(0, 1) } })
      .includes('xexp-chart-wait'), lg + ' 单点基准');
    assert.ok(sb.__api.expChartHtml({ chart: { kind: 'none', trace: [] } })
      .includes('data-act="exp-sync"'), lg + ' 零点同步入口');
    assert.strictEqual(sb.__api.expChartHtml({ chart: null }), '', lg + ' 无图表数据');
  }
});

ok('曝光数值口径：niceMax 档位/波形域/轴抽稀/对比摘要', () => {
  const sb = expSb('zh');
  assert.deepStrictEqual([0, 1, 11, 120, 999, 123456].map((v) => sb.__api.expNiceMax(v)),
    [10, 1, 12, 120, 1000, 160000]);
  const g = sb.__api.expWavePlot([10, 50, 30, 90, 40]);
  assert.strictEqual(g.yMax, 100); assert.strictEqual(g.peakIdx, 3);
  assert.strictEqual(g.pts.length, 5);
  const gz = sb.__api.expWavePlot([100, 100, 100], { zoom: true });
  assert.ok(gz.yMin < 100 && gz.yMax > 100, 'zoom 平线扩域');
  // 自绘几何：控制点落在两端内侧 42%，端点与数据点重合
  const p = sb.__api.expCubicPath([{ x: 0, y: 10 }, { x: 100, y: 30 }]);
  assert.strictEqual(p, 'M 0.0,10.0 C 42.0,10.0 58.0,30.0 100.0,30.0');
  const sparse = sb.__api.expSparseAxis(Array.from({ length: 24 }, (_, i) => i), (i) => 'L' + i);
  assert.ok(sparse[0] && sparse[23] && sparse.filter(Boolean).length <= 7, '轴抽稀首尾必显');
  const cmp = sb.__api.expComparison({ current: 1500, previous: 1000,
    labels: ['今日', '昨日'], ranges: ['12.29', '12.28'] });
  assert.ok(cmp.comparable && cmp.summary.includes('增加') && cmp.steps.length === 2);
  const none = sb.__api.expComparison({ current: 100, previous: 0,
    labels: ['今日', '昨日'], ranges: ['', ''] });
  assert.ok(!none.comparable && none.formula === '' && none.steps.length === 1);
});

ok('曝光摘要三口径与整弹窗渲染：筛选/模式/分页/未归因/空态', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = expSb(lg);
    sb.expState = { scope: 'today', kind: 'all', mode: 'published', todayMode: 'published', chart: 'blue', page: 1 };
    assert.ok(sb.__api.expSummaryHtml({ kindSums: { all: 9000 }, counts: { all: 4 }, syncedAt: FIXED })
      .includes('xexp-summary'), lg + ' 今日发布摘要');
    sb.expState.todayMode = 'delta';
    assert.ok(sb.__api.expSummaryHtml({
      live: { total: 5000, source: 'posts', asOf: FIXED, date: '2026-12-29', prevTotal: 4000 },
      trackedSum: 5000, untracked: 0, counts: { all: 3 } }).includes('xexp-trend-calc'), lg + ' 今日实时摘要');
    sb.expState = { scope: '7d', kind: 'all', mode: 'delta', todayMode: 'delta', chart: 'total', page: 1 };
    assert.ok(sb.__api.expSummaryHtml({ trend: { imp: 21000, impV: 3200, prevImp: 18000,
      prevImpV: 2600, days: 7, from: '2026-12-23', to: '2026-12-29' } })
      .includes('xexp-summary'), lg + ' 近7天摘要');
  }
  const rows = [0, 1, 2, 3, 4].map((i) => ({ delta: 3000 - i * 400, isOlder: i === 1,
    post: { id: String(100 + i), kind: ['post', 'article', 'reply'][i % 3],
      text: '帖子' + i, views: 9000, likes: 50, reposts: 10, replies: 5, bookmarks: 3,
      createdAt: FIXED, url: 'https://x.com/Stone/status/' + (100 + i) } }));
  const d = { title: '曝光明细', counts: { all: 5, post: 2, article: 2, reply: 1 },
    rows, hasPosts: true, sum: 7000, replySum: 1400, untracked: 800, trackedSum: 6200,
    baseline: 'no_snap', sinceAt: 0, note: '注',
    live: { total: 7000, source: 'hourly', asOf: FIXED, date: '2026-12-29', prevTotal: 6000 },
    chart: { kind: 'trace', trace } };
  const sb = expSb('zh', { exposureData: () => d });
  sb.expState = { scope: 'today', kind: 'all', mode: 'published', todayMode: 'delta', chart: 'blue', page: 3 };
  sb.__api.renderExposure();
  const html = sb.expPortal.innerHTML;
  for (const frag of ['xexp-modal', 'xexp-filters', 'xexp-modes', 'xexp-untracked',
    'xexp-pager', '3 / 3', 'xexp-foot', '回复占 20%'])
    assert.ok(html.includes(frag), frag);
  assert.ok(sb.log.includes('hideTip'), '渲染后收悬浮');
  const empty = expSb('zh', { exposureData: () => Object.assign({}, d,
    { hasPosts: false, rows: [], chart: null, trend: null, replySum: 0 }) });
  empty.expState = { scope: '7d', kind: 'all', mode: 'delta', todayMode: 'delta', chart: 'blue', page: 1 };
  empty.__api.renderExposure();
  assert.ok(empty.expPortal.innerHTML.includes('account_analytics/content'), '无数据给内容页入口');
});

ok('曝光异步流：加载态/成功落缓存/失败与看门狗/打开默认口径/关闭', () => {
  const sb = expSb('zh');
  sb.exposureData = () => ({ title: 'T', counts: { all: 0 }, rows: [], hasPosts: false,
    sum: 0, replySum: 0, chart: null, trend: null });
  sb.__api.renderExposureAsync();
  assert.ok(sb.expPortal.innerHTML.includes('aria-busy="true"'), '加载态 aria-busy');
  sb.__archiveCb([1, 2]);
  sb.timers.filter((x) => x[1] === 0).forEach((x) => x[0]());
  assert.ok(sb.expCache && sb.expCacheKey === 'today|published|delta', '成功落缓存键');
  const err = expSb('zh', { exposureDataInner: () => { throw new Error('x'); } });
  err.__api.renderExposureAsync();
  err.timers.filter((x) => x[1] === 6000).forEach((x) => x[0]());
  assert.ok(err.expPortal.innerHTML.includes('role="alert"'), '看门狗超时 alert');
  const open = expSb('zh', { contentSync: { handle: 'Stone', posts: [{ id: '1' }] } });
  open.__api.openExposure('today');
  assert.strictEqual(open.expState.todayMode, 'published');
  assert.ok(open.log.includes('remember:exposure'));
  open.__api.closeExposure();
  assert.strictEqual(open.expPortal, null);
  assert.ok(open.log.includes('unlock:exposure') && open.log.includes('restore:exposure'));
});

/* ---- 蓝V洞察/资格 + 数据主屏切片 ---- */
function meSb(lg, extra) {
  const sb = base(lg, Object.assign({
    earnings: null, cycle: null, earnLoaded: true,
    cycleSeries: (all, cyc) => (cyc && cyc.hasWindow
      ? all.filter((x) => x.key >= cyc.from && x.key <= (cyc.toDisplay || cyc.to || '9999'))
      : all.slice()),
    renderLiveCards: () => '<LIVE>', renderFanTrendCard: () => '<FAN>',
    renderOnboardingGuide: (m) => '<OB:' + m + '>', renderHits: () => '<HITS>',
    renderCelebrate: () => '<CELEB>',
    svgShare: (s) => '<SVG:' + s.length + '>',
    ratioBarHtml: () => '<RATIO>', expoPeriodTip: () => '<EPT>',
    expoMetricTip: () => '<EMT>', expoShareTip: () => '<EST>',
    renderEstInfo: () => '<ESTINFO>', renderEarnedTip: () => '<EARNEDTIP>',
    renderNextPayoutTip: () => '<NEXTTIP>', renderAccrualTip: () => '<ACCTIP>',
    renderPayoutTip: (p) => '<PAYTIP:' + p.date + '>', renderTotalEarningsTip: () => '<TOTTIP>',
    earnHidden: () => false, moneyText: (v) => 'M' + v,
    EYE_OPEN: '<EYE-O>', EYE_CLOSED: '<EYE-C>', MENU_WRITE_ICON: '<MW>', MENU_ANALYZE_ICON: '<MA>',
    heroState: { kneading: false, springing: false, reacting: false, hardPull: false,
      thoughtOpen: false, thoughtText: '', mood: 'idle' },
    Sprite: { HERO_SPIRIT_SVG: '<HERO>', MASCOT_CLOUD_SVG: '<CLOUD>', SPRITE_SVG: '<SPR>' },
  }, extra || {}));
  vm.runInNewContext(slice('  /* 蓝V洞察与收益资格组装', '  /* 小推探头递稿') +
    '\nthis.__api={scheduleExposureAdvice,renderExposureInsights,statusTagHtml,eligibilityEta,' +
    'renderEligibilityBars,renderPremiumLocked,isAnalyticsLocked,renderDataSkeleton,renderMe};', sb);
  return sb;
}
const stubC = (over) => Object.assign({}, C, over);
const daily = (n, impV) => Array.from({ length: n }, (_, i) => ({
  key: EX.shiftDay('2026-12-29', i - n + 1), verified: impV, views: impV * 8 }));

ok('蓝V洞察三语：AI 卡双引文/率值悬浮、本地信号三类、空态', () => {
  const reading = { metric: 'follows', first: 2.5, second: 1.0,
    day: '2026-12-27', otherDay: '2026-12-25', quote: '原帖引文', peerQuote: '对照引文',
    action: '下篇动作', why: '转粉率约为后者的 2.5 倍，互动率也有差距。开头讲清做法更抓人。',
    post: { id: '111', kind: 'post', text: '原帖全文', impressions: 10000, follows: 250, engagements: 800 },
    peer: { id: '222', kind: 'article', title: '对照标题', impressions: 10000, follows: 100, engagements: 500 } };
  const findings = [
    { type: 'conversion', metric: 'follows', kind: 'post', rank: 2, ratePct: '2.50', basePct: '1.00',
      count: 250, views: 10000, id: '111', title: '帖子标题', url: '' },
    { type: 'format', articleRate: 12.5, postRate: 6.0, id: '333', kind: 'post', title: '短帖', views: 5000, url: '' },
    { type: 'reach', dViews: -800, sharePct: '11.0', key: '2026-12-28', priorKey: '2026-12-27' },
  ];
  for (const lg of ['zh', 'en', 'ja']) {
    const mk = (readings, finds) => meSb(lg, {
      C: stubC({ exposureAdviceReadings: () => readings, exposureFindings: () => finds }),
      adviceEntry: { updatedAt: FIXED - 3600000, cards: [1] } });
    const grok = mk([reading], []).__api.renderExposureInsights(
      { enrolled: true, dailyRows: [] }, { since: { from: '2026-12-16' } });
    for (const frag of ['xwb-vi-card', 'data-type="grok"', 'xwb-vi-pair', 'vi-rate',
      'https://x.com/Stone/status/111', 'data-period="Stone:2026-12-16"'])
      assert.ok(grok.includes(frag), lg + ' ' + frag);
    const local = mk([], findings).__api.renderExposureInsights(
      { enrolled: true, dailyRows: [] }, { since: { from: '2026-12-16' } });
    assert.strictEqual((local.match(/xwb-vi-card/g) || []).length, 3, lg + ' 本地三卡');
    assert.ok(local.includes('tabindex="0"'), lg + ' 多卡可聚焦');
    assert.strictEqual(mk([], []).__api.renderExposureInsights({ enrolled: true }, {}), '', lg + ' 无信号空');
  }
  const zh = meSb('zh', { C: stubC({ exposureAdviceReadings: () => [reading],
    exposureFindings: () => [] }), adviceEntry: { updatedAt: FIXED, cards: [1] } });
  assert.ok(zh.__api.renderExposureInsights({ enrolled: true, dailyRows: [] }, {})
    .includes('转粉率约为后者的 2.5 倍'), '中文倍数按未舍入计数重算');
});

ok('洞察调度守卫与 claim/AI 落缓存口径', () => {
  const sample = { signature: 'sig', from: '2026-12-16', lang: 'zh' };
  const mk = (over) => meSb('zh', Object.assign({
    adviceBusy: false, contentSync: { handle: 'Stone', posts: [{ id: '1' }, { id: '2' }] },
    C: stubC({ exposureAdviceSample: () => sample, exposureAdviceDue: () => true,
      exposureAdvicePrompt: () => 'P',
      parseExposureAdvice: (o, s, now) => ({ revision: 2, cards: [{ x: 1 }],
        from: s.from, lang: s.lang, updatedAt: now }) }),
  }, over || {}));
  const busy = mk({ adviceBusy: true });
  busy.__api.scheduleExposureAdvice({ enrolled: true }, {});
  assert.strictEqual(busy.timers.length, 0, 'busy 不调度');
  const few = mk({ contentSync: { handle: 'Stone', posts: [{ id: '1' }] } });
  few.__api.scheduleExposureAdvice({ enrolled: true }, {});
  assert.strictEqual(few.timers.length, 0, '帖子不足不调度');
  const okSb = mk({ aiCast: (p, cb) => { cb(true, 'OUT'); return true; } });
  okSb.chrome.runtime.sendMessage = (msg, cb) => cb({ ok: true });
  okSb.__api.scheduleExposureAdvice({ enrolled: true, dailyRows: [] }, { since: { from: '2026-12-16' } });
  assert.strictEqual(okSb.timers[0][1], 2200, '延时 2200ms');
  okSb.timers[0][0]();
  assert.ok(okSb.adviceEntry && okSb.adviceEntry.cards.length === 1 && !okSb.adviceBusy, 'AI 成功落缓存');
  assert.ok(okSb.log.includes('render'), '有卡重绘');
  const denied = mk({});
  denied.chrome.runtime.sendMessage = (msg, cb) => cb({ ok: false, retryAt: FIXED + 600000 });
  denied.__api.scheduleExposureAdvice({ enrolled: true, dailyRows: [] }, {});
  denied.timers[0][0]();
  assert.strictEqual(denied.adviceEntry.failedAt, FIXED + 600000 - 30 * 60000, 'claim 被拦对齐冷却');
});

ok('收益资格三语：状态标签/双条顺序/ETA/锁定卡/骨架', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = meSb(lg);
    assert.ok(sb.__api.statusTagHtml({ status: 'eligible' }).includes('xwb-elig-tag ok'), lg);
    assert.strictEqual(sb.__api.statusTagHtml({ status: 'enrolled' }), '', lg);
    const bars = sb.__api.renderEligibilityBars(
      { status: 'unknown', verifiedFollowers: 620, dailyRows: daily(30, 9000) }, true);
    assert.ok(bars.indexOf('xwb-elig-eta') > 0 &&
      bars.indexOf('xwb-elig-eta') < bars.lastIndexOf('xwb-elig-row'), lg + ' ETA 跟曝光行');
    assert.strictEqual(sb.__api.renderEligibilityBars(
      { enrolled: true, dailyRows: daily(90, 60000) }, true), '', lg + ' 已开通不占位');
    assert.strictEqual(sb.__api.renderEligibilityBars(
      { status: 'unknown', verifiedFollowers: 900, dailyRows: daily(90, 70000) }, true),
      '', lg + ' 双达标无标签隐藏');
    assert.ok(sb.__api.renderEligibilityBars(
      { status: 'eligible', verifiedFollowers: 900, dailyRows: daily(90, 70000) }, true)
      .includes('xwb-elig-tag ok'), lg + ' 达标保留标签卡');
    const prem = sb.__api.renderPremiumLocked({ analyticsLocked: true, dailyRows: [] }, true);
    assert.ok(prem.includes('xwb-prem-card') && prem.includes('premium_sign_up'), lg + ' 锁定卡');
    assert.ok(sb.__api.renderDataSkeleton().includes('xwb-skel'), lg + ' 骨架');
    assert.ok(sb.__api.isAnalyticsLocked({ needsPremium: true }) &&
      !sb.__api.isAnalyticsLocked({ needsPremium: true, hasData: true }), lg + ' 锁定判定');
  }
});

const series14 = Array.from({ length: 14 }, (_, i) => ({
  key: EX.shiftDay('2026-12-29', i - 13), views: 20000 + i * 1500, verified: 2400 + i * 180 }));
const fullEarn = (over) => Object.assign({
  hasData: true, enrolled: true, status: 'enrolled', total: 362.5, totalViews: 300000,
  curViews: 36000, verifiedRatio: 0.12, series: series14.map((x) => Object.assign({}, x)),
  dailyRows: series14.map((x) => Object.assign({}, x)),
  payouts: [{ date: '2026-11-18', amount: 120.5 }, { date: '2026-12-02', amount: 98.25 },
    { date: '2026-12-16', amount: 143.75 }],
  daysToNext: 4, nextPayoutDateText: '2027-01-02' }, over || {});
const fullCycle = (over) => Object.assign({
  verifiedOk: true, hasWindow: true, from: '2026-12-16', to: '2026-12-30', toDisplay: '2026-12-29',
  imp: 280000, impV: 34000, ratio: 0.121, payDate: '2027-01-02', method: 'history',
  soFar: 55.5, projected: true, est: { mid: 110.25 },
  since: { from: '2026-12-16', cutoff: '2026-12-30', dataTo: '2026-12-29', total: 280000,
    verified: 34000, share: 0.121,
    comparison: { total: { changePct: 12.5 }, verified: { changePct: -3.25 } } } }, over || {});
const meRender = (lg, earn, cyc, extra) => meSb(lg, Object.assign({
  earnings: earn, cycle: cyc,
  C: stubC({ exposureAdviceReadings: () => [], exposureFindings: () => [] }) }, extra || {}))
  .__api.renderMe();

ok('数据主屏三语多态：完整/已赚/封账累计/待估/参考价/隐藏金额', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const full = meRender(lg, fullEarn(), fullCycle());
    for (const frag of ['<LIVE>', '<FAN>', 'xwb-money', 'xwb-barlegend', 'xwb-expo',
      'xwb-paycal', '<HITS>', 'xwb-sprite-wrap'])
      assert.ok(full.includes(frag), lg + ' ' + frag);
    assert.ok(full.indexOf('<LIVE>') < full.indexOf('xwb-money'), lg + ' 双卡在最上');
    const earned = meRender(lg, fullEarn(), fullCycle({ method: 'rpm' }));
    assert.ok(earned.includes('xwb-bar-earned') && earned.includes('<EARNEDTIP>'), lg + ' 已赚段');
    const accrual = meRender(lg, fullEarn(), fullCycle({ method: 'rpm', projected: false,
      rateMid: 1.2, accumulating: { impV: 9000, from: '2026-12-30',
        payDate: '2027-01-16', covered: 0, days: 0 } }));
    assert.ok(accrual.includes('is-accr') && accrual.includes('xwb-lock-pill'), lg + ' 累计+封账');
    const pending = meRender(lg, fullEarn(), fullCycle({ est: null, soFar: 0 }));
    assert.ok(pending.includes('is-pending'), lg + ' 待估柱');
    const ref = meRender(lg, fullEarn({ payouts: [] }),
      fullCycle({ method: 'reference', referencePer10k: 8.5, referenceRpm: 0.85 }));
    assert.ok(ref.includes('xwb-reference-note') && ref.includes('$0.85'), lg + ' 参考单价条');
    const hidden = meRender(lg, fullEarn(), fullCycle(),
      { earnHidden: () => true, moneyText: () => '****' });
    assert.ok(hidden.includes('****') && hidden.includes('<EYE-C>'), lg + ' 隐藏金额');
  }
});

ok('数据主屏状态分流：骨架/锁定/已开通无金额/新手引导/nochart', () => {
  assert.ok(meRender('zh', fullEarn(), fullCycle(), { earnLoaded: false }).includes('xwb-skel'));
  assert.ok(meRender('zh', fullEarn({ analyticsLocked: true, enrolled: false,
    hasData: false, status: 'unknown' }), fullCycle()).includes('xwb-prem-card'));
  const enrolled = meRender('zh',
    fullEarn({ hasData: false, total: null, payouts: [], nextPayoutDateText: '' }),
    fullCycle({ payDate: '', est: null }));
  assert.ok(enrolled.includes('xwb-enrolled-bar') && !enrolled.includes('xwb-money'));
  const onboard = meRender('zh',
    fullEarn({ hasData: false, enrolled: false, status: 'unknown', series: [], dailyRows: [], payouts: [] }),
    fullCycle({ verifiedOk: false, since: null, est: null }));
  assert.ok(onboard.includes('<OB:full>') && onboard.includes('<OB:compact>'));
  const nochart = meRender('zh',
    fullEarn({ series: series14.map((x) => Object.assign({}, x, { views: 0 })) }), fullCycle());
  assert.ok(nochart.includes('xwb-chart-empty'));
  const many = meRender('zh', fullEarn({ payouts: Array.from({ length: 14 }, (_, i) => ({
    date: EX.shiftDay('2026-12-16', -14 * i), amount: 80 + i * 7 })) }),
    fullCycle({ method: 'rpm' }));
  assert.ok(many.includes('xwb-chart-scroll') || many.includes('xwb-chart-split'), '多期横滚/钉列');
});

ok('账号栏蓝V粉丝悬浮明细第三行「关注」与总粉丝悬浮同口径（D032 追加）', () => {
  const run = (lg, account) => {
    const els = { xwbFolTip: { innerHTML: '' }, xwbVfTip: { innerHTML: '' } };
    const sb = { $: (id) => els[id] || null, account, earnings: null,
      pageProgressOf: () => ({}), exactCount: (v) => 'E' + v,
      L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
      metricDetailHtml: (d) => JSON.stringify(d) };
    vm.runInNewContext(slice('  function paintAcctTips()', '  function paintFollowers()') +
      '\npaintAcctTips();', sb);
    return { fol: JSON.parse(els.xwbFolTip.innerHTML), vf: JSON.parse(els.xwbVfTip.innerHTML) };
  };
  for (const lg of ['zh', 'en', 'ja']) {
    const withF = run(lg, { followers: 10000, verifiedFollowers: 620, following: 345 });
    assert.strictEqual(withF.vf.steps.length, 3, lg + ' 蓝V悬浮三行');
    assert.deepStrictEqual(withF.vf.steps[2], withF.fol.steps[2], lg + ' 第三行与总粉丝悬浮一致');
    assert.strictEqual(withF.vf.steps[2][1], 'E345', lg + ' 关注数 exactCount');
    const noF = run(lg, { followers: 10000, verifiedFollowers: 620 });
    assert.strictEqual(noF.vf.steps.length, 2, lg + ' 无 following 不显空行');
    const bad = run(lg, { followers: 10000, verifiedFollowers: 620, following: 1.5 });
    assert.strictEqual(bad.vf.steps.length, 2, lg + ' 非安全整数不显');
    const huge = run(lg, { followers: 10000, verifiedFollowers: 620, following: 10000000001 });
    assert.strictEqual(huge.vf.steps.length, 2, lg + ' 超 1e10 不显');
    const zero = run(lg, { followers: 10000, verifiedFollowers: 620, following: 0 });
    assert.strictEqual(zero.vf.steps.length, 3, lg + ' 关注 0 照显');
  }
});

ok('本批三段出处注释已清', () => {
  const seg1 = slice('  /* 曝光明细弹窗组装', '  function shareCopyText()');
  const seg2 = slice('  /* 蓝V洞察与收益资格组装', '  /* 小推探头递稿');
  for (const seg of [seg1, seg2]) {
    assert.ok(!seg.includes('商店版') && !seg.includes('原版') && !seg.includes('照搬'),
      '出处注释清零');
  }
});


ok('关注数数据链：概览解析→快照/meta 落盘口径→DOM 补取→两悬浮第三行（D032）', () => {
  // 1) 概览解析真执行：relationship_counts.following 与 followers 同节点取出
  const ESC = require('../src/earnings-sync-core.js');
  const now = Date.now(), dayMs = 86400000;
  const mk = (extra) => ({ data: { viewer: { user_results: { result: Object.assign({
    verified_follower_count: 6467,
    current_time_series: [
      { timestamp: now - dayMs, engagement_type: 'Displayed', count: 1000, is_engaging_user_verified: false },
    ],
  }, extra || {}) } } } });
  let o = ESC.parseOverview(mk({ core: { screen_name: 'lostindream' },
    relationship_counts: { followers: 11811, following: 345 } }));
  assert.strictEqual(o.followers, 11811);
  assert.strictEqual(o.following, 345, '概览同节点取 following');
  o = ESC.parseOverview(mk({ core: { screen_name: 'lostindream' },
    legacy: { followers_count: 11811, friends_count: 0 } }));
  assert.strictEqual(o.following, 0, 'legacy friends_count 0 是合法值');
  o = ESC.parseOverview(mk({ core: { screen_name: 'lostindream' },
    relationship_counts: { followers: 11811 } }));
  assert.strictEqual(o.following, null, '无 following 字段不编数');
  const jOther = mk({ core: { screen_name: 'lostindream' },
    relationship_counts: { followers: 11811 } });
  jOther.data.other = { core: { screen_name: 'someone' },
    relationship_counts: { followers: 999, following: 888 } };
  assert.strictEqual(ESC.parseOverview(jOther).following, null, '他人节点 following 不串入');
  // 2) 落盘口径静态核：saveProfile 白名单保留 + patch 收 following；
  //    store meta 保留旧值/切号清；概览处理把 o.following 两处落盘
  const eui = fs.readFileSync(path.join(__dirname, '..', 'src/earnings-ui.js'), 'utf8');
  assert.ok(eui.includes("following: (Number.isSafeInteger(cur.following)"), 'saveProfile 保留存量 following 不洗掉');
  assert.ok(eui.includes("'handle', 'avatar', 'name', 'followers', 'following'"), 'saveProfile patch 收 following');
  assert.ok(eui.includes('following: o.following'), '概览 following 落快照');
  assert.ok(eui.includes('m.following = meta.following'), 'meta 落 following');
  assert.ok(eui.includes('delete m.following'), '切号清旧 following');
  // 3) workbench DOM 补取真执行：精确数收、缩写不认、他人链接不认
  const link = (href, text, title) => ({ getAttribute: (k) => k === 'href' ? href : k === 'title' ? (title || null) : null,
    textContent: text, querySelectorAll: () => [] });
  const scrape = (links) => {
    const sb = { C, document: { querySelectorAll: () => links } };
    return vm.runInNewContext(
      slice('  function parseFollowersCountText(raw)', '  function persistProfileFollowers') +
      slice('  function scrapeFollowingDom(handle)', '  function persistProfileFollowing') +
      '\nscrapeFollowingDom("lostindream")', sb);
  };
  assert.strictEqual(scrape([link('/lostindream/following', '345 关注')]), 345, 'DOM 精确数');
  assert.strictEqual(scrape([link('/lostindream/following', '1.2万 关注')]), null, '缩写不认不编精确数');
  assert.strictEqual(scrape([link('/someone/following', '888 关注')]), null, '他人链接不认');
  assert.strictEqual(scrape([link('/lostindream/following', '345 关注', '345')]), 345, 'title 精确数优先');
  assert.strictEqual(scrape([]), null, '无链接返回 null');
  // 4) hydrate 快照 → 两悬浮第三行（采集落盘后渲染全链末段）
  const els = { xwbFolTip: { innerHTML: '' }, xwbVfTip: { innerHTML: '' } };
  const sb2 = { $: (id) => els[id] || null, earnings: null,
    account: { handle: 'lostindream', name: 'Stone', avatar: 'https://x/a.jpg',
      followers: 11811, verifiedFollowers: 6467 },
    pageProgressOf: () => ({}), exactCount: (v) => 'E' + v,
    L3: (zh) => zh, metricDetailHtml: (d) => JSON.stringify(d),
    chrome: { storage: { local: { set: () => {} } }, runtime: {} },
    PROFILE_KEY: 'xam_account_profile_v1' };
  vm.runInNewContext(
    slice('  function hydrateAccount(acc, snap)', '  // 粉丝总数 DOM 补取') +
    slice('  function paintAcctTips()', '  function paintFollowers()') +
    '\naccount = hydrateAccount(account, { handle: "lostindream", followers: 11811, following: 345 });\npaintAcctTips();', sb2);
  const fol = JSON.parse(els.xwbFolTip.innerHTML), vf = JSON.parse(els.xwbVfTip.innerHTML);
  assert.deepStrictEqual(fol.steps[2], ['关注', 'E345'], '总粉丝悬浮第三行关注');
  assert.deepStrictEqual(vf.steps[2], ['关注', 'E345'], '蓝V悬浮第三行关注');
});

console.log('e-class-batch13a ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
