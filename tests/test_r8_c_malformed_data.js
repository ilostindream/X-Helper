'use strict';
/* 第八轮 C 路：异常数据全链路回归。
 * X 接口字段缺失/类型漂移（null、布尔/数组冒充数字、数组变对象、负数、
 * NaN/Infinity、超大值、秒级/畸形日期）时诚实降级：跳单条、空态、未知，
 * 不造假 0/假 1、不整批崩、不显示 Infinity/科学计数法。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const now = Date.now();
const DAY = 86400000;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
const EC = require(path.join(ROOT, 'src/earnings-core.js'));
const DB = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));
const EX = require(path.join(ROOT, 'src/exposure-core.js'));
const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
const LENS = require(path.join(ROOT, 'src/follower-lens-parse.js'));
const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
const ACF = require(path.join(ROOT, 'src/author-card-format.js'));
const RR = require(path.join(ROOT, 'src/reply-review-core.js'));
const DEEP = require(path.join(ROOT, 'src/pro/post-deep-read/index.js'));
const WB = require(path.join(ROOT, 'src/workbench-core.js'));
const INS = require(path.join(ROOT, 'src/insight-core.js'));
const MUT = require(path.join(ROOT, 'src/mutual-core.js'));

/* ---- 收益同步 ---- */
t('parseOverview count null/true 整点跳过，不造假 0/假 1 日桶', () => {
  const o = SC.parseOverview({ current_time_series: [
    { timestamp: now, engagement_type: 'Displayed', count: 100 },
    { timestamp: now - DAY, engagement_type: 'Displayed', count: null },
    { timestamp: now - 2 * DAY, engagement_type: 'Displayed', count: true },
  ] });
  assert.ok(o);
  assert.strictEqual(Object.keys(o.daily).length, 1);
  assert.strictEqual(Object.values(o.daily)[0].imp, 100);
});
t('parseOverview legacy 指标值 null 不造 0 涨粉日、不抢 legacy 口径', () => {
  const o = SC.parseOverview({
    current_time_series: [{ timestamp: now, engagement_type: 'Displayed', count: 10 }],
    legacy_current_metrics: [{ timestamp: now, metric_values: [
      { metric_type: 'Follows', metric_value: null },
      { metric_type: 'Unfollows', metric_value: '' },
    ] }],
  });
  assert.ok(o);
  assert.notStrictEqual(o.followSource, 'legacy');
  assert.deepStrictEqual(o.followDaily, {});
});
t('parseContent 指标值缺失 views/follows 保持未知 null，秒级时间戳换算', () => {
  const sec = Math.floor(now / 1000);
  const posts = SC.parseContent({ tweets_results: [{ result: {
    rest_id: '9', details: { created_at_ms: sec, full_text: 'hi' },
    organic_metrics_total: [
      { metric_type: 'Impressions', metric_value: null },
      { metric_type: 'Follows', metric_value: '' },
    ] } }] });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].views, null);
  assert.strictEqual(posts[0].follows, null);
  assert.strictEqual(posts[0].createdAt, sec * 1000);
});
t('parseContent created_at_ms 负数/超大整帖跳过不拖垮整批', () => {
  const mk = (id, ms) => ({ result: { rest_id: id,
    details: { created_at_ms: ms, full_text: 'x' }, organic_metrics_total: [] } });
  const posts = SC.parseContent({ tweets_results: [mk('1', -5), mk('2', 1e308), mk('3', now)] });
  assert.strictEqual(posts.length, 1);
  assert.strictEqual(posts[0].id, '3');
});

/* ---- 收益核心/仪表盘 ---- */
t('sumDailyRange 缺字段/负数/null 不计 covered，数值字符串计入', () => {
  const daily = {
    '2026-12-01': { impV: '100' }, '2026-12-02': { impV: -5 },
    '2026-12-03': { impV: null }, '2026-12-04': { impV: 50 },
  };
  const r = EC.sumDailyRange(daily, '2026-12-01', '2026-12-05', 'impV');
  assert.deepStrictEqual(r, { sum: 150, covered: 2, days: 4 });
});
t('dailyRows 未知行丢弃、true 不变 1、单字段缺失标 known=false', () => {
  const rows = DB.dailyRows({
    '2026-12-01': { imp: null, impV: null },
    '2026-12-02': { imp: true, impV: [] },
    '2026-12-03': { impV: 10 },
  });
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].impV, 10);
  assert.strictEqual(rows[0].impKnown, false);
  assert.strictEqual(rows[0].impVKnown, true);
});
t('payoutRows 未知金额不生成发放记录，真 $0 保留', () => {
  const rows = DB.payoutRows([
    { date: '2026-12-01', amount: null }, { date: '2026-12-02', amount: true },
    { date: '2026-12-03', amount: '' }, { date: '2026-12-04', amount: 0 },
  ]);
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].amount, 0);
});
t('sparkline 未知点不画成 0；dashboard 超大 now 不抛；rangeStats 畸形行不抛', () => {
  const sp = DB.sparkline([null, 10, null, 20], 120, 28);
  assert.ok(sp && sp.line.split(' ').length === 2);
  assert.doesNotThrow(() => DB.dashboard({}, [], 1e308, null));
  assert.deepStrictEqual(DB.rangeStats({}, '2026-12-01', '2026-12-03', 'impV').covered, 0);
  assert.doesNotThrow(() => DB.estimateWindow([null], null, null, 0, false));
});

/* ---- 曝光 ---- */
t('viewsOf 超大数字串/1e308 按未知，汇总不产生 Infinity', () => {
  assert.strictEqual(EX.viewsOf({ views: '9'.repeat(400) }), null);
  assert.strictEqual(EX.viewsOf({ views: 1e308 }), null);
  const b = EX.publishedBreakdown([
    { id: '1', createdAt: now, views: 1e308 },
    { id: '2', createdAt: now, views: 100 },
  ], 7, now, 0);
  assert.ok(Number.isFinite(b.sum));
});

/* ---- 粉丝洞察/通知 ---- */
const fiJson = (instructions) => ({ data: { viewer_v2: { user_results: { result: {
  notification_timeline: { timeline: { instructions } } } } } } });
const fiEntry = (handle, ts) => ({ content: { itemContent: {
  notification_icon: 'person_icon', timestamp_ms: ts,
  template: { from_users: [{ user_results: { result: {
    rest_id: '42', core: { screen_name: handle, name: handle },
    legacy: { description: 'AI dev' } } } }] },
} } });
t('FI entries/items 变对象跳过该步，同批好条目仍解析；秒级时间戳换算', () => {
  const sec = Math.floor(now / 1000);
  const rows = FI.parse(fiJson([
    { entries: { a: fiEntry('bad1', now) } },
    { entries: [{ content: { items: { x: 1 } } }, fiEntry('alice', sec)] },
  ]));
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].handle, 'alice');
  assert.strictEqual(rows[0].at, sec * 1000);
});
t('FI merge/classify/group 对对象 people 与 null 条目不整批崩', () => {
  assert.deepStrictEqual(FI.merge({ people: { a: 1 } }, { b: 2 }, now).people, []);
  assert.strictEqual(FI.classifyPeople([null, { bio: 'AI' }]).length, 1);
  assert.ok(Array.isArray(FI.groupPeople([null, { handle: 'a' }])));
  assert.ok(Array.isArray(FI.groupPeople({ a: 1 })));
});
t('FI render people 变对象空态、非法时区不抛', () => {
  const helpers = { L3: (zh) => zh, esc, refresh: () => '', spirit: () => '' };
  const html = FI.render({ data: { people: { a: 1 }, updatedAt: now }, now, tz: 'Mars/Olympus' }, null, helpers);
  assert.ok(typeof html === 'string' && html.length > 0);
  const html2 = FI.render({ data: { people: [{ handle: 'alice', name: 'A', at: now, bio: 'AI' }], updatedAt: now },
    now, tz: 'Mars/Olympus' }, { filter: 'all' }, helpers);
  assert.ok(html2.includes('@alice'));
});
t('通知流速 target_objects 变对象不整批抛错', () => {
  const ctx = { console, URL, setTimeout, clearTimeout };
  ctx.globalThis = ctx; ctx.window = ctx;
  ctx.location = { pathname: '/notifications' };
  ctx.document = { querySelectorAll: () => [], createElement: () => ({}) };
  ctx.XAM = { feedTools: [], copilot: {
    parseStatusHref: (href) => { const m = /\/status\/(\d+)/.exec(String(href || ''));
      return m ? { id: m[1], url: href } : null; },
    restrictedPost: () => false,
  }, view: { formatFeedViewCount: (v) => String(v) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/store/notification-parent/velocity.js'), 'utf8'), ctx);
  const tool = ctx.XAM.feedTools[0]({
    metadata: () => null, notificationMetrics: () => null,
    settings: () => ({ feedVelocityBadge: true }), lang: () => 'zh',
    isDark: () => false, renderVelocity: () => {},
  });
  assert.doesNotThrow(() => tool.captureNotifications(fiJson([{ entries: [{ content: { itemContent: {
    itemType: 'TimelineNotification', timestamp_ms: now,
    rich_message: { text: 'x' }, notification_url: { url: 'https://x.com/i/status/123' },
    template: { target_objects: { a: 1 } },
  } } }] }])));
});

/* ---- 粉丝透镜/趋势 ---- */
t('透镜超大粉丝数字串按未知并回退其他字段；负比率/负互动诚实未知', () => {
  const u = LENS.readUser({ core: { screen_name: 'alice' },
    legacy: { followers_count: '9'.repeat(400), friends_count: 10 },
    followers_count: 123 });
  assert.strictEqual(u.followers, 123);
  assert.strictEqual(LENS.fmtRatio(-5), '—');
  assert.strictEqual(LENS.engagementOf({ views: 5000, interactions: -100 }), null);
  assert.strictEqual(LENS.ratioOf({ followers: -1, following: 10 }), null);
});
t('粉丝趋势空 row 未知不计覆盖；畸形槽不产 NaN；posts 变对象不抛', () => {
  assert.strictEqual(FT.normalizeFollowRow({}), null);
  assert.strictEqual(FT.normalizeFollowRow({ fol: null, unfol: 'x' }), null);
  assert.deepStrictEqual(FT.normalizeFollowRow({ fol: '3', unfol: 1 }).fol, 3);
  const weeks = FT.bucketFollowerWeeks([{}]);
  assert.ok(weeks.every(w => !w || Number.isFinite(w.net)));
  assert.doesNotThrow(() => FT.followerTrend(
    { followDaily: {}, posts: { a: 1 } }, 30, now, 'UTC'));
  assert.doesNotThrow(() => FT.followerTrend(
    { followDaily: { '2026-12-01': { fol: 1, unfol: 0 } },
      posts: [{ id: '1', follows: 2, createdAt: 1e308 }] }, 30, now, 'UTC'));
});

/* ---- 作者卡/巡检/深度解读 ---- */
t('作者卡未知/超大计数显示 —，超大日期不显示 Invalid Date，负互动不算热度', () => {
  for (const v of [null, true, [], '', 1e308, -5, NaN, Infinity]) {
    assert.strictEqual(ACF.formatCompactCount(v), '—', String(v));
  }
  assert.strictEqual(ACF.formatExactCount(null), '—');
  assert.strictEqual(ACF.formatYearMonth(1e308, 'en'), '');
  const m = ACF.computeBoostMetrics(
    { views: 10000, likes: -5, reposts: 0, replies: 0, bookmarks: 0, createdAt: now - 3600000 }, 100);
  assert.ok(!m || m.hotScore == null);
});
t('巡检秒级/数值字符串 createdAt 换算毫秒，不被时间窗误滤', () => {
  const sec = Math.floor(now / 1000);
  const c = RR.normalizeComment({ id: '123', authorHandle: 'alice', text: 'hi', createdAt: sec });
  assert.strictEqual(c.createdAt, sec * 1000);
  const c2 = RR.normalizeComment({ id: '124', authorHandle: 'alice', text: 'hi', createdAt: String(sec) });
  assert.strictEqual(c2.createdAt, sec * 1000);
});
t('深度解读缺 branch/畸形历史/sources 变对象不整批崩', () => {
  const L = (zh) => zh;
  assert.ok(DEEP.mapHtml({ insight: 'x', branches: [] }, L, esc).includes('x'));
  assert.deepStrictEqual(DEEP.historyPage([null, {}], {}), { rows: [], next: null });
  const raw = JSON.stringify({ insight: 'i', postSummary: 's',
    branches: ['opening', 'structure', 'discussion', 'writingAngle']
      .map(k => ({ key: k, points: ['a', 'b'] })),
    analysis: [[{ text: 't' }]] });
  const out = DEEP.parseAnalysis(raw, { id: '1', text: 'hello world' }, { a: 1 });
  assert.ok(out && Array.isArray(out.sources));
  assert.doesNotThrow(() => DEEP.buildPrompt(null, { a: 1 }, 'zh'));
});

/* ---- 热点/榜单/工作台/流速 ---- */
t('榜单 age 未知不冒充刚发布，null 条目跳过，畸形时钟不回显', () => {
  const ctx = { console };
  ctx.globalThis = ctx; ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/x-rank-parse.js'), 'utf8'), ctx);
  const R = ctx.XAM.XRankParse;
  const p = R.normalizePost({ id: '12345', h: 'alice', t: 'x', r: true });
  assert.strictEqual(p.age, null);
  assert.strictEqual(p.rate, 0);
  const kept = R.filterPosts([null, { category: 'all', age: null }, { category: 'all', age: 1 }], 'rate', {});
  assert.strictEqual(kept.length, 1);
  assert.strictEqual(R.filterGlobal([null, { category: 'all', lang: 'en' }], {}).length, 1);
  assert.strictEqual(R.formatClock('garbage'), '');
  assert.strictEqual(R.formatClock('2026-13-45'), '');
  assert.strictEqual(R.formatCount('abc'), '0'); // 既有契约保留
  assert.strictEqual(R.formatCount(true), '0');
});
t('money 未知显示 —、真 $0 保留；流速 Infinity/超大不直达 UI', () => {
  assert.strictEqual(WB.money(null), '—');
  assert.strictEqual(WB.money(true), '—');
  assert.strictEqual(WB.money(0), '$0');
  assert.notStrictEqual(INS.formatVelocity(Infinity), 'InfinityM/h');
  assert.strictEqual(INS.formatVelocity(1e308), '—');
  assert.strictEqual(INS.formatVelocity('abc'), '0/h'); // 既有契约保留
  const s = INS.scoreTweet({ views: true, likes: 0, createdAt: Math.floor(now / 1000) }, now);
  assert.strictEqual(s.velocity, 0);
});

/* ---- 互关 ---- */
t('互关 lastActive NaN/负数不误判停更，名单变对象恢复，followingCount 字符串 0 判清零', () => {
  const ctx = MUT.verifyCtx({ inactive1y: true }, now);
  assert.strictEqual(MUT.verifyMatch({ lastActive: NaN }, ctx, false), false);
  assert.strictEqual(MUT.verifyMatch({ lastActive: -5 }, ctx, false), false);
  assert.strictEqual(MUT.verifyMatch({ lastActive: 0 }, ctx, false), true);
  const cls = MUT.classify({ a: { id: '1', followedBy: true } }, { b: { id: '2' } }, {}, {});
  assert.strictEqual(cls.mutual.length, 1);
  assert.strictEqual(MUT.accountState({ followingCount: '0' }), 'cleared');
  assert.strictEqual(MUT.accountState({ followingCount: undefined }), 'real'); // 既有契约保留
  assert.strictEqual(MUT.seenAt({ firstSeen: Infinity }), 0);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
