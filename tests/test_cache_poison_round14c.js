/* 第十四轮 C：缓存毒化自愈回归。
 * 背景：第十三轮修 DOM 万/亿误读（1.2万→1），错值曾落盘毒化缓存；
 * 入池合并只升不降、快照 last 单调 max、TTL 差值判过期等机制会让
 * 历史错值/畸形值永久复活。本轮读时校验合理性（范围/类型/时间戳），
 * 错值丢弃重算，不崩、不假造。fixture 全部为毒化存量形状。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const C = require('../src/workbench-core.js');
const EX = require('../src/exposure-core.js');
const ED = require('../src/earnings-dashboard-core.js');
const FL = require('../src/follower-lens-parse.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
const AI = require('../src/author-insights.js');
const now = Date.now();
const item = (o) => Object.assign({ id: '1', text: 'hi', authorHandle: 'alice', views: 12000, likes: 10, reposts: 1, replies: 1, bookmarks: 0, createdAt: now - 3600000 }, o);

// 1. 热点缓存消毒：旧错值 1（1.2万误读）/超大/负互动/未来帖/畸形条目丢弃或钳制
{
  const rec = { updatedAt: now - 60000, items: [
    item({}),
    item({ id: '2', views: 1 }),                       // 旧万级误读毒值
    item({ id: '3', views: 1e15 }),                    // 超大毒值
    item({ id: '4', views: '9000', likes: -5, reposts: 1e15 }),
    item({ id: '5', createdAt: now + 86400000 }),      // 未来帖
    item({ id: '6', createdAt: now - 2 * 86400000 }),  // 过期
    null, 'junk', { id: '7' },
    item({ id: '1', views: 8000 }),                    // 同 id 低值重复
    item({ id: '8', peakVelocity: 1e12, viewSamples: [
      { at: now - 1800000, views: 6000 }, { at: now - 900000, views: 1 },
      { at: now + 86400000, views: 99999 }, { at: now - 60000, views: 11000 }] }),
  ] };
  const out = C.sanitizeHotCache(rec, now);
  const ids = out.items.map((x) => x.id).sort();
  ok(JSON.stringify(ids) === JSON.stringify(['1', '4', '8']), '毒条目丢弃、合法保留: ' + ids);
  ok(out.items.find((x) => x.id === '1').views === 12000, '同 id 取高值');
  const i4 = out.items.find((x) => x.id === '4');
  ok(i4.views === 9000 && i4.likes === 0 && i4.reposts === 1e12, '字符串计数归一、负数钳 0、超大钳 1e12');
  const i8 = out.items.find((x) => x.id === '8');
  ok(i8.peakVelocity < 20000, '冻结 peakVelocity 重算不认毒值');
  ok(i8.viewSamples.length === 2 && i8.viewSamples[1].views === 11000, 'viewSamples 只留单调合法样本');
  ok(out.updatedAt === now - 60000 && out.pv === C.HOT_CACHE_PV, '合法 updatedAt 保留、带解析版本');
  ok(C.sanitizeHotCache({ items: [item({})], updatedAt: now + 86400000 * 365 }, now).updatedAt === 0,
    '未来 updatedAt 归 0');
  ok(C.sanitizeHotCache(null, now).items.length === 0 && C.sanitizeHotCache('x', now).items.length === 0 &&
     C.sanitizeHotCache({ items: 'x' }, now).items.length === 0, '畸形整包不崩');
}

// 2. 榜单/同步判定不被毒值压制或霸榜
ok(C.buildRadar([item({}), item({ id: '2', views: 1e15 })], now, {}).items.length === 1, '超大 views 不进热点榜');
ok(!C.hasCurrentHotItems([item({ views: 1e15 })], now, ''), '超大毒值不冒充当前热点');
ok(C.hotAutoDue({ now, lastAutoSyncAt: 0, updatedAt: now + 86400000 * 365, retryAt: 0, hasTemplate: true, first: false, visible: true }),
  '未来 updatedAt 不压制自动同步');
ok(C.hotAutoDue({ now, lastAutoSyncAt: 0, updatedAt: 0, retryAt: now + 86400000 * 365, hasTemplate: true, first: false, visible: true }),
  '远期 retryAt 毒值不压制同步');
ok(!C.hotAutoDue({ now, lastAutoSyncAt: now - 60000, updatedAt: 0, retryAt: now + 10 * 60000, hasTemplate: true, first: false, visible: true }),
  '合法 429 冷却仍拦截');
ok(C.hotSyncState({ successAt: now + 86400000 * 365, status: 200 }, now, true).kind === 'never',
  '未来 successAt 不冒充刚同步');
ok(C.trendShouldReread([{ id: '1', views: 1e15, eng: -1 }],
  Array.from({ length: 8 }, (_, i) => item({ id: String(i + 10) })), now + 86400000 * 365, now, false),
  '趋势 at 未来毒值按过期重读');
ok(C.peekCandidates([item({ views: 99999, velocity: 9999 })], { mutedUntil: now + 86400000 * 3650 }, {}, now).length === 1,
  '远期 mutedUntil 不永久静音探头');
ok(C.peekCandidates([item({ views: 99999, velocity: 9999 })], { lastPeekAt: now + 86400000 * 365 }, {}, now).length === 1,
  '未来 lastPeekAt 不永久冷却探头');
ok(C.peekCandidates([item({ views: 99999, velocity: 9999 })], { mutedUntil: now + 3600000 }, {}, now).length === 0,
  '合法免打扰仍生效');

// 3. 收益聚合钳制
{
  const today = new Date(now).toISOString().slice(0, 10);
  const e = C.buildEarnings(
    { data: { earnTotal: -500, earnCurViews: -3, earnTotalViews: 1e15, earnVi: 5, earnVf: -2 },
      meta: { daily: { [today]: { imp: -100, impV: 1e15 } }, verifiedRatio: 57, followers: 1e15,
        updatedAt: now + 86400000, payouts: [{ date: '2026-12-01', amount: 1e12 }, { date: '2026-11-15', amount: 42 }] } },
    now, 0);
  ok(e.total === 0 && e.curViews === 0 && e.totalViews === 1e12, '负收益/负曝光归 0、超大钳 1e12');
  ok(e.verifiedRatio === 1 && e.followers === 1e10, '蓝V占比钳 0..1、粉丝钳 1e10');
  ok(e.series[e.series.length - 1].views === 0, 'daily 负曝光不进曲线');
  ok(e.payouts.length === 1 && e.payouts[0].amount === 42, '超大发放额丢弃、合法保留');
  ok(e.updatedAt === 0, '收益未来 updatedAt 归 0');
  const d = ED.dailyRows({ '2026-12-22': { imp: 1e15, impV: -5 } }, '2026-12-23');
  ok(d[0].imp === 1e12 && d[0].impV === 0, 'dashboard daily 钳制');
  ok(ED.payoutRows([{ date: '2026-12-01', amount: 1e12 }]).length === 0, 'dashboard 超大发放丢弃');
}

// 4. 曝光快照毒值：负 open 不造假增量、超大 last 自愈、毒基准找合法
{
  const day = EX.keyOf(now, 0);
  const snaps = { [day]: { open: { p1: -1000000000, p2: 'abc' }, last: { p1: 1e15 },
    openAt: now - 3600000, openSource: 'first', lastAt: now - 1000 } };
  const bd = EX.todayBreakdown(
    [{ id: 'p1', views: 5000, createdAt: now - 86400000 }, { id: 'p2', views: 3000, createdAt: now - 86400000 }],
    snaps, day, 0, now);
  ok(bd.trackedSum === 0 && bd.items.length === 0, '负/畸形 open 不造假今日增量');
  const arch = { p1: { id: 'p1', ts: now - 86400000, counts: { view: 6000 } } };
  const next = EX.ensureSnapshot(snaps, arch, day, now, 0)[day];
  ok(next.last.p1 === 6000, '超大 last 不参与单调 max、自愈为现值');
  ok(next.open.p1 === 6000, '毒 open 按无基准以现值重建');
  const past = EX.todayBreakdown([{ id: 'p1', views: 5000, createdAt: now - 2 * 86400000 }],
    { '2026-12-21': { open: { p1: 100 }, last: { p1: 1e15 }, openSource: 'first', openAt: 1 } },
    '2026-12-21', 0, now);
  ok(past.items.length === 0, '历史日毒 last 不拿当前累计冒充收盘');
}

// 5. 粉丝历史与 delta
ok(FL.deltaFrom([[now - 7 * 86400000, 1e15], [now - 86400000, 100]], 1000, now) === null,
  '超大粉丝基准不造天文涨跌');
{
  const fl = fs.readFileSync('src/follower-lens.js', 'utf8');
  const m = fl.match(/\/\* FL-STORAGE-PURE-START[\s\S]*?\/\* FL-STORAGE-PURE-END \*\//);
  ok(!!m, 'fl 存储纯函数段可抽取');
  if (m) {
    const pure = new Function('HIST_MAX_USERS', 'HIST_MAX_POINTS',
      m[0] + '; return { normFlHist, normFlDom };')(3000, 24);
    const hist = pure.normFlHist({ alice: [[now + 86400000, 100], [now - 86400000, 1e15],
      [now - 2 * 86400000, 500], [now - 3 * 86400000, 400], [now - 2 * 86400000, 999]] }, now);
    ok(JSON.stringify(hist.alice) === JSON.stringify([[now - 3 * 86400000, 400], [now - 2 * 86400000, 500]]),
      '未来点/超大点丢弃、乱序排序、同刻去重: ' + JSON.stringify(hist.alice));
    const dom = pure.normFlDom({ bob: [now + 86400000, { ai: 3, spam: 1e12 }] });
    ok(dom.get('bob').ts === 0 && dom.get('bob').n === 3, '方向分未来 ts 归 0、超大计数丢弃');
  }
}

// 6. 作者档案未来 fetchedAt 不永驻
(async () => {
  const inst = AI.create();
  const store = { get: async () => ({ [AI.ABOUT_CACHE_KEY]: {
    alice: { fetchedAt: now + 86400000 * 365, accountBasedIn: 'XX' },
    bob: { fetchedAt: now - 3600000, accountBasedIn: 'US' },
    carol: 'junk',
  } }), set: async () => {} };
  await inst.ensureLoaded(store);
  ok(inst.getAbout('alice') === null, '未来 fetchedAt 档案不命中（重查）');
  ok(!!inst.getAbout('bob'), '合法档案仍命中');
  ok(inst.getAbout('carol') === null, '畸形档案不命中');

  // 7. 对标库毒值
  const st = BC.ensureState({ list: [{ handle: 'alice', followers: 1e15, updatedAt: now + 86400000 * 365,
      posts: [{ id: 'p1', views: 1e15, likes: -3, createdAt: now + 86400000 }, { views: 5 }, 'junk'] }],
    candidates: [], dismissed: [], tombstones: {}, updatedAt: now + 86400000, lastAutoSyncAt: now + 86400000 });
  ok(st.list[0].followers === 1e10 && st.list[0].updatedAt === 0, '对标粉丝钳制、未来 updatedAt 归 0');
  ok(st.list[0].posts.length === 1 && st.list[0].posts[0].views === 1e12,
    '对标 posts 消毒（无 id/畸形丢弃、超大钳制）');
  ok(st.updatedAt === 0 && st.lastAutoSyncAt === 0, '对标顶层未来时刻归 0（自动同步不被压制）');
  BC.mergeBenchmarkTweets(st, 'alice', [], now);
  ok(st.list[0].posts.length === 0, '对标未来帖经 merge 丢弃不霸榜');

  // 8. 翻译缓存未来 ts 不霸占预算最新位
  const tr = fs.readFileSync('src/translate.js', 'utf8');
  const tm = tr.match(/\/\* TR-CACHE-PURE-START[\s\S]*?\/\* TR-CACHE-PURE-END \*\//);
  ok(!!tm, '翻译缓存纯函数段可抽取');
  if (tm) {
    const pure = new Function('CACHE_VER', tm[0] + '; return { trimCacheToBudget, halveCacheObj };')(2);
    const obj = { poison: { ver: 2, src: 'a', dst: 'x'.repeat(1000), ts: now + 86400000 * 365 },
      fresh: { ver: 2, src: 'b', dst: 'y'.repeat(1000), ts: now - 1000 } };
    const out = pure.trimCacheToBudget(obj, 1200);
    ok(!!out.fresh, '预算淘汰保留真最新、未来 ts 毒条目不霸位');
  }

  ok(C.buildAccount({ self: 'me', authors: { me: { fc: 1e15 } } }, 1e15).followers === null,
    'authors 超大粉丝毒值不进账号栏');
  ok(C.buildAccount({ self: 'me', authors: { me: { fc: 12345 } } }, 100).followers === 12345,
    '合法粉丝数保留');

  // 9. 接线：读时消毒 + 写盘带 pv（源码断言，防接线回退）
  const wb = fs.readFileSync('src/workbench.js', 'utf8');
  ok(wb.includes('C.sanitizeHotCache(r && r[HOT_CACHE_KEY], Date.now())'), 'loadHotCache 读时消毒');
  ok(wb.includes('pv: C.HOT_CACHE_PV'), '热点缓存落盘带解析版本');
  ok(!wb.includes('rec.items.forEach((x) => { if (x && x.createdAt >= cutoff'), '原文直推入池旧写法已除');

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
