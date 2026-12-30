/* E 类切除第十四批轨C回归：收益簇七文件（sync/dashboard/ui/jetfuel/
 * core/tap/tz）商店版表达段自有重写后口径不变。纯模块直接真执行；
 * earnings-ui / earnings-tap 整文件 vm harness 驱动捕获链真执行，
 * 不是静态扫描。following 数据链（D032）同节点提取/落快照/meta/
 * saveProfile 白名单原样保留，含防串号与缺失 null 用例。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const EC = require('../src/earnings-core.js');
const DC = require('../src/earnings-dashboard-core.js');
const SC = require('../src/earnings-sync-core.js');
const JC = require('../src/earnings-jetfuel-core.js');
const TZ = require('../src/earnings-tz.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const DAY = 86400000;
const NOW = Date.parse('2026-12-12T15:30:00Z');
const mkDaily = (from, n, fn) => { const o = {}, t0 = Date.parse(from + 'T00:00:00Z');
  for (let i = 0; i < n; i++) { const k = new Date(t0 + i * DAY).toISOString().slice(0, 10); o[k] = fn(i, k); } return o; };
const daily90 = mkDaily('2026-09-14', 90, (i) => ({ imp: 100000 + i * 137, impV: 9000 + i * 41 }));
const PAYS = [{ date: '2026-12-04', amount: 68.02 }, { date: '2026-11-20', amount: 253.94 }, { date: '2026-11-06', amount: 41.5 }];

ok('七文件商店版提及清零', () => {
  for (const f of ['earnings-sync-core.js', 'earnings-dashboard-core.js', 'earnings-ui.js',
    'earnings-jetfuel-core.js', 'earnings-core.js', 'earnings-tap.js', 'earnings-tz.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    assert.strictEqual((src.match(/商店版/g) || []).length, 0, f);
  }
});

ok('core sumDailyRange/eta/rpmBands/payoutStats 口径不变', () => {
  assert.deepStrictEqual(EC.sumDailyRange(null, '2026-11-01', '2026-11-15', 'imp'),
    { sum: 0, covered: 0, days: 14 });
  assert.deepStrictEqual(EC.sumDailyRange(
    { '2026-11-01': { impV: '120' }, '2026-11-02': { impV: -3 }, '2026-11-03': {} },
    '2026-11-01', '2026-11-04', 'impV'), { sum: 120, covered: 1, days: 3 });
  assert.deepStrictEqual(EC.etaDaysRolling(daily90, '500000', 'impV', 600000), { days: 0, rough: false });
  assert.strictEqual(EC.etaDaysRolling(daily90, 0), null);
  assert.deepStrictEqual(
    EC.etaDaysRolling(mkDaily('2026-10-01', 90, () => ({ imp: 10000, impV: 6000 })), 500000),
    { days: 0, rough: false }); // 滚动值 54 万已达标
  const eta = EC.etaDaysRolling(mkDaily('2026-11-01', 40, () => ({ imp: 10000, impV: 9000 })), 500000);
  assert.ok(eta && eta.days >= 1 && eta.days <= 180 && eta.rough === true);
  assert.strictEqual(EC.rpmBands(daily90, PAYS, '2').samples.length, 2);
  assert.strictEqual(EC.rpmBands(daily90, PAYS, -1).samples.length, 3);
  const st = EC.payoutStats(daily90, { date: '2026-12-04', amount: 0 });
  assert.strictEqual(st.hasRate, false);
  assert.strictEqual(st.rpmV, null);
  assert.strictEqual(EC.payoutStats(daily90, { amount: 5 }), null);
  assert.ok(EC.payoutStats(daily90, PAYS[0]).rpmV > 0);
});

ok('dashboard deltaPct/参考单价/estimateWindow 未取整口径', () => {
  assert.strictEqual(DC.REFERENCE_RPM, 0.8);
  assert.strictEqual(DC.deltaPct(120, 100), 20);
  assert.strictEqual(DC.deltaPct(null, 100), null);
  assert.strictEqual(DC.deltaPct(100, 0), null);
  assert.strictEqual(DC.deltaPct('150', '100'), 50);
  const bands = EC.rpmBands(daily90, PAYS);
  const ew = DC.estimateWindow(DC.dailyRows(daily90), DC.cycleWindow('2026-12-18'), bands, 9000, true);
  assert.ok(ew.est && ew.est.mid > ew.est.lo && ew.est.hi > ew.est.mid);
  assert.strictEqual(ew.projectedImpV, Math.round(ew.projectedImpV));
  const ref = DC.earningsEstimate(daily90, [], NOW, null, null, 9000, '2026-12-18', null, 'UTC',
    { enrolled: true, total: 0 });
  assert.strictEqual(ref.method, 'reference');
  assert.strictEqual(ref.referenceRpm, 0.8);
  assert.strictEqual(ref.referencePer10k, 8);
  const blocked = DC.earningsEstimate(daily90, [], NOW, null, null, 9000, '2026-12-18', null, 'UTC',
    { enrolled: true, total: 50 });
  assert.strictEqual(blocked.method, 'none');
  const rpm = DC.earningsEstimate(daily90, PAYS, NOW, bands, EC.historyFallbackEst(PAYS), 9000,
    '2026-12-18', null, 'UTC', { enrolled: true, total: 400 });
  assert.strictEqual(rpm.method, 'rpm');
  assert.strictEqual(rpm.payDate, '2026-12-18');
  assert.strictEqual(rpm.payDateSource, 'official');
});

ok('dashboard 今日实时/上期基准折算（hourly 作废、trace、recent 回退）', () => {
  const hourly = []; for (let h = 0; h < 10; h++) hourly.push({ ts: Date.parse('2026-12-12T00:00:00Z') + h * 3600000, imp: 1000 + h * 100 });
  const prevHourly = []; for (let h = 0; h < 24; h++) prevHourly.push({ ts: Date.parse('2026-12-11T00:00:00Z') + h * 3600000, imp: 900 });
  const agg = DC.aggregateTodayLive({ recent: { '2026-12-12': 14500, '2026-12-11': 21600 },
    recentHourly: { '2026-12-12': hourly }, backfillHourly: [...prevHourly, ...hourly],
    todayTrace: {}, syncedAt: NOW }, daily90, NOW, 'UTC');
  assert.strictEqual(agg.today.total, 14500);
  assert.ok(agg.today.prevTotal > 0 && agg.today.prevTotal < 21600);
  const bad = DC.aggregateTodayLive({ recent: { '2026-12-12': 14500 },
    recentHourly: { '2026-12-12': hourly },
    backfillHourly: prevHourly.map((p, i) => (i === 3 ? { ts: p.ts, imp: -5 } : p)),
    todayTrace: {}, syncedAt: NOW }, daily90, NOW, 'UTC');
  assert.ok(bad.today.prevTotal == null || bad.today.prevTotal > 0);
  const since = DC.sincePayout({ daily: daily90, recent: {}, recentHourly: {}, backfillHourly: prevHourly, todayTrace: {} },
    PAYS, NOW, NOW - 3600000);
  assert.ok(since && since.total > 0 && since.comparison.total);
  const dash = DC.dashboard(daily90, PAYS, NOW, EC.cycleInfo(NOW), { '2026-12-12': 123456 },
    { zone: 'Asia/Shanghai', syncedAt: NOW - 3600000 });
  assert.ok(dash.last7 && dash.last7.impV > 0);
});

const ts0 = Date.parse('2026-12-01T00:00:00Z') / 1000;
const overviewJson = (mutate) => {
  const result = {
    rest_id: '111', screen_name: 'Stone', name: 'Stone Name',
    avatar: { image_url: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' },
    verified_follower_count: 620,
    relationship_counts: { followers: 12345, following: 678 },
    current_time_series: [
      { timestamp: ts0, engagement_type: 'Displayed', count: 1000, is_engaging_user_verified: true },
      { timestamp: ts0 + 3 * 86400, engagement_type: 'ProfileClick', count: 7 },
    ],
    hourly_backfill: [{ timestamp: ts0 + 4 * 86400 + 3600, engagement_type: 'Displayed', count: 500 }],
  };
  const json = { data: { viewer: { user_results: { result } } } };
  if (mutate) mutate(json, result);
  return json;
};

ok('sync parseOverview following 同节点提取（D032 防串号/缺失 null/0 合法）', () => {
  const main = SC.parseOverview(overviewJson());
  assert.strictEqual(main.following, 678);
  assert.strictEqual(main.followers, 12345);
  assert.strictEqual(main.displayName, 'Stone Name');
  assert.strictEqual(main.userId, '111');
  assert.strictEqual(Object.keys(main.daily).length, 4); // 其他类型也扩零填充范围
  assert.strictEqual(SC.parseOverview(overviewJson((j, r) => { delete r.relationship_counts.following; })).following, null);
  assert.strictEqual(SC.parseOverview(overviewJson((j, r) => { r.relationship_counts.following = 0; })).following, 0);
  assert.strictEqual(SC.parseOverview(overviewJson((j, r) => { r.relationship_counts.following = 1.5; })).following, null);
  const legacy = SC.parseOverview(overviewJson((j, r) => {
    delete r.relationship_counts;
    r.legacy = { followers_count: 999, friends_count: 88, name: 'Legacy Name', screen_name: 'stone' };
  }));
  assert.strictEqual(legacy.following, 88);
  const cross = SC.parseOverview(overviewJson((j, r) => {
    delete r.relationship_counts;
    j.data.other = { screen_name: 'someoneelse', relationship_counts: { followers: 1, following: 222 } };
  }));
  assert.strictEqual(cross.following, null); // 他人节点不串号
});

ok('sync parseContent 入档门/正文回退/外链/收藏键序', () => {
  const posts = SC.parseContent({ data: { viewer: { user_results: { result: {
    rest_id: '111', screen_name: 'stone', name: 'Stone',
    tweets_results: [
      { result: { rest_id: '1001', legacy: { full_text: 'legacy text', entities: { urls: [
        { expanded_url: 'https://example.com/a?x=1#y' }, { expanded_url: 'https://x.com/i/article/777' }] } },
        details: { full_text: '', created_at_ms: Date.parse('2026-12-01T10:00:00Z') },
        organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 5000 },
          { metric_type: 'Bookmark', metric_value: 3 }, { metric_type: 'Bookmarks', metric_value: 9 }],
        article: { article_results: { result: { rest_id: '777', title: 'My Article', plain_text: 'body' } } } } },
      { result: { legacy: {}, details: { full_text: 'no id' } } },
      { result: { rest_id: '1003', legacy: { full_text: 'no details no metrics' } } },
      { result: { rest_id: '1004', createdAt: '2026-12-02T00:00:00Z',
        details: { full_text: 'keep\nnewlines https://t.co/q' }, organic_metrics_total: [] } },
    ] } } } } });
  assert.strictEqual(posts.length, 2);
  assert.strictEqual(posts[0].text, 'My Article'); // details 空串命中后回退标题，不取 legacy
  assert.strictEqual(posts[0].bookmarks, 3);
  assert.deepStrictEqual(posts[0].publicLinks, ['https://example.com/a']);
  assert.strictEqual(posts[1].text, 'keep\nnewlines');
  assert.strictEqual(posts[1].views, null);
});

ok('sync 文章标题链/节选择优/缓存封顶', () => {
  const titles = SC.parseArticleTitles({
    a: { rest_id: '2001', article: { article_results: { result: { rest_id: '888', title: 'T1', plain_text: 'excerpt body' } } } },
    b: { article_entity_results: { result: { rest_id: '889', title: 'T2', preview_text: 'prev' } } },
    c: { article_results: { title: 'shell only' } },
  });
  assert.strictEqual(titles.titles['888'], 'T1');
  assert.strictEqual(titles.titles['889'], 'T2');
  assert.strictEqual(Object.keys(titles.titles).length, 3); // 2001/888/889，外壳不收
  assert.strictEqual(SC.bestExcerpt({ text: 'a', kind: 'excerpt' }, { text: 'b', kind: 'preview' }).text, 'a');
  assert.strictEqual(SC.bestExcerpt({ text: 'a', kind: 'preview' }, { text: 'b', kind: 'excerpt', outline: 'o' }).text, 'b');
  const cache = {}; for (let i = 0; i < 405; i++) cache['k' + i] = 't' + i;
  assert.strictEqual(Object.keys(SC.mergeArticleTitleCache(cache, { titles: { n: 'N' } })).length, 400);
});

ok('sync parseRewards/文字行三语/脏目标清洗/状态链', () => {
  const r = SC.parseRewards({ total_earnings: '$1,234.56', next_payout_date: '2026-12-18',
    enrollment_status: 'approved',
    payouts: [{ amount: 68.02, payout_date: '2026-12-04' }, { amount_cents: 25394, paid_at: 1763596800 }] });
  assert.strictEqual(r.status, 'enrolled');
  assert.strictEqual(r.total, 1234.56);
  assert.strictEqual(r.totalSource, 'rewards');
  assert.strictEqual(SC.parseAnyMoney({ amount_micros: 'bad', amount: '5.00' }, ''), 5);
  assert.strictEqual(SC.parseAnyMoney({ amount_micros: 1234567 }, ''), 1.23);
  const zh = SC.parseRewardsLines(['累计收益', '$1,234.56', '下次发放', '2026年12月18日',
    '$68.02', '2026年12月4日', '曝光量', '412.3K / 500K']);
  assert.strictEqual(zh.status, 'enrolled');
  assert.strictEqual(zh.totalSource, 'rewards');
  const en = SC.parseRewardsLines(['$100.00', 'Dec 4, 2026', 'Impressions', 'at least 5M impressions', '412.3K']);
  assert.strictEqual(en.totalSource, 'payouts');
  assert.strictEqual(en.progress[0].target, 5000000);
  const dirty = SC.parseRewardsLines(['曝光', '100 / 500']);
  assert.strictEqual(dirty.progress[0].target, null);
  assert.strictEqual(SC.parseRewardsLines(['審査中']).status, 'unknown');
  assert.strictEqual(SC.parseRewardsLines(['审核中']).status, 'pending');
  assert.strictEqual(SC.classifyProgress([{ label: '曝光 at least 5M impressions', current: 100, target: 500 }])
    .impressions.target, 5000000);
});

ok('jetfuel 标签表/状态判定表/帧解析', () => {
  assert.strictEqual(JC.parseOcrLines(['$321.96', '累计收益', '下次发放', 'Dec 18, 2026']).status, 'enrolled');
  assert.strictEqual(JC.parseOcrLines(['Paused', '$120.00', 'Dec 4, 2026']).status, 'enrolled');
  assert.strictEqual(JC.parseOcrLines(['暂停']).status, 'paused');
  assert.strictEqual(JC.parseOcrLines(['Apply now']).status, 'eligible');
  assert.strictEqual(JC.parseOcrLines(['To enroll, you must verify']).status, 'not_eligible');
  assert.strictEqual(JC.parseOcrLines(['$10.00', 'Dec 4, 2026']).totalSource, 'payouts');
  const frame = (strs) => Buffer.concat(strs.flatMap((s) => {
    const b = Buffer.from(s, 'utf8'); return [Buffer.from([0, b.length]), b];
  }));
  const out = JC.parseOcrJetfuel(frame(['$2,000.00', 'Total earnings', 'Next payout', 'Dec 18, 2026']).toString('base64'));
  assert.strictEqual(out.status, 'enrolled');
  assert.strictEqual(out.total, 2000);
});

ok('tz 导出面/换算不变', () => {
  for (const k of ['isValidTimezone', 'partsInTz', 'dayStartMs', 'nextMidnightMs', 'setCurrent',
    'current', 'currentSelection', 'calendarDaysBetween', 'postingCell', 'DAY']) {
    assert.ok(k in TZ, k);
  }
  assert.strictEqual(TZ.dayKey(NOW, 'Asia/Shanghai'), '2026-12-12');
  assert.strictEqual(TZ.fmtUtcOffset('Asia/Shanghai', NOW), 'UTC+8');
  assert.strictEqual(TZ.addCalendarDays('2026-02-31', 1), '');
  TZ.setCurrent('Asia/Shanghai');
  assert.strictEqual(TZ.current(), 'Asia/Shanghai');
  assert.strictEqual(TZ.currentSelection(), 'Asia/Shanghai');
});

/* ---- earnings-ui 整文件 harness ---- */
function loadUi() {
  const storage = {}, listeners = [], posted = [], timers = [];
  const win = { XAM: {}, addEventListener: (t, fn) => listeners.push([t, fn]),
    postMessage: (d) => posted.push(d), dispatchEvent: () => {},
    setTimeout: (fn, ms) => { timers.push(ms); return timers.length; } };
  win.window = win;
  const ctx = { window: win,
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, visibilityState: 'visible' },
    location: { origin: 'https://x.com', pathname: '/home' },
    chrome: { runtime: {}, storage: { local: {
      get: (keys, cb) => { const r = {}; for (const k of (Array.isArray(keys) ? keys : [keys])) if (k in storage) r[k] = JSON.parse(JSON.stringify(storage[k])); cb(r); },
      set: (obj, cb) => { for (const [k, v] of Object.entries(obj)) storage[k] = JSON.parse(JSON.stringify(v)); if (cb) cb(); },
    }, onChanged: { addListener: () => {} } } },
    crypto: require('crypto'), console, setInterval: () => 1, clearInterval: () => {},
    setTimeout: win.setTimeout, clearTimeout: () => {},
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } },
    URL, Promise, Date, Math, JSON, Object, Array, Map, Set, Number, String, RegExp, Boolean };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['src/text-core.js', 'src/settings.js', 'src/earnings-tz.js', 'src/earnings-core.js',
    'src/earnings-dashboard-core.js', 'src/earnings-sync-core.js', 'src/earnings-jetfuel-core.js']) {
    try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }); } catch (e) {}
  }
  if (!win.XAM.settings) win.XAM.settings = { resolveTimezone: (z) => (z && z !== 'auto' ? z : 'UTC') };
  if (!win.XAM.I18n) win.XAM.I18n = { getLang: () => 'zh' };
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/earnings-ui.js'), 'utf8'), ctx, { filename: 'earnings-ui.js' });
  const nonce = (posted.find((p) => p && p.type === 'arm') || {}).nonce;
  const send = (d) => { for (const [t, fn] of listeners) if (t === 'message') {
    fn({ source: win, origin: 'https://x.com', data: Object.assign({ source: '__XAM_EARN__', nonce }, d) }); } };
  return { storage, timers, send };
}
const flush = () => new Promise((r) => setImmediate(r));

(async () => {
  const ui = loadUi();
  ui.send({ type: 'capture', kind: 'overview', text: JSON.stringify(overviewJson()), verifiedOnly: true });
  await flush(); await flush();
  ok('ui 概览落盘 following 进 meta 与快照（D032）', () => {
    assert.strictEqual(ui.storage.xam_earnings_sync_v1.following, 678);
    assert.strictEqual(ui.storage.xam_earnings_sync_v1.followers, 12345);
    assert.strictEqual(ui.storage.xam_account_profile_v1.following, 678);
    assert.strictEqual(ui.storage.xam_account_profile_v1.followers, 12345);
  });
  // 无 following 的概览再同步：存量值不被洗掉
  ui.send({ type: 'capture', kind: 'overview',
    text: JSON.stringify(overviewJson((j, r) => { delete r.relationship_counts; })), verifiedOnly: true });
  await flush(); await flush();
  ok('ui 概览缺 following 不洗存量值', () => {
    assert.strictEqual(ui.storage.xam_earnings_sync_v1.following, 678);
    assert.strictEqual(ui.storage.xam_account_profile_v1.following, 678);
  });
  ui.send({ type: 'capture', kind: 'rewards', text: JSON.stringify({
    total_earnings: '$1,234.56', next_payout_date: '2026-12-18', enrollment_status: 'approved',
    payouts: [{ amount: 68.02, payout_date: '2026-12-04' }] }) });
  await flush(); await flush();
  ok('ui rewards JSON 累计/下次日/totalSyncedAt 落盘', () => {
    const m = ui.storage.xam_earnings_sync_v1;
    assert.strictEqual(m.total, 1234.56);
    assert.strictEqual(m.nextPayoutDate, '2026-12-18');
    assert.strictEqual(m.totalSource, 'rewards');
    assert.ok(typeof m.totalSyncedAt === 'number' && m.totalSyncedAt > 0);
    assert.strictEqual(m.totalPayoutCount, undefined);
    assert.strictEqual(m.following, 678);
  });
  ok('ui 首查延时 3 秒', () => { assert.ok(ui.timers.includes(3000)); });

  /* ---- earnings-tap harness ---- */
  const tapPosted = [], tapListeners = [], fetchCalls = [];
  const win2 = { addEventListener: (t, fn) => tapListeners.push([t, fn]),
    postMessage: (d) => tapPosted.push(d),
    fetch: (url) => { fetchCalls.push(String(url)); return Promise.resolve({ ok: true, status: 200,
      clone: () => ({ text: () => Promise.resolve(String(url).includes('TweetDetail') ? '{"article_results":{}}' : '{"ok":1}'),
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }),
      headers: { get: () => null } }); },
    webpackChunk_twitter_responsive_web: [] };
  win2.window = win2;
  class XHR { open() {} setRequestHeader() {} send() {} addEventListener() {} }
  const ctx2 = { window: win2, document: { cookie: 'ct0=tok123; other=1' },
    location: { origin: 'https://x.com', pathname: '/home' }, XMLHttpRequest: XHR,
    performance: { getEntriesByType: () => [] },
    URL, URLSearchParams, Promise, Date, Math, JSON, Object, Array, Map, Set, Number, String, RegExp,
    setTimeout: () => 1, clearTimeout: () => {}, btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    AbortController, console };
  ctx2.globalThis = ctx2;
  vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/earnings-tap.js'), 'utf8'), ctx2, { filename: 'earnings-tap.js' });
  const H = { headers: { authorization: 'Bearer x', 'x-csrf-token': 'tok123' } };
  await win2.fetch('https://x.com/i/api/graphql/abc/UserArticlesTweets?variables=%7B%7D', H);
  await win2.fetch('https://x.com/i/api/graphql/abc/TweetDetail?variables=%7B%7D', H);
  await win2.fetch('https://evil.example/i/api/graphql/abc/UserArticlesTweets', H);
  await flush();
  const sendTap = (d) => { for (const [t, fn] of tapListeners) if (t === 'message') {
    fn({ source: win2, origin: 'https://x.com', data: d }); } };
  sendTap({ source: '__XAM_SYNC_REQ__', type: 'arm', nonce: 'N1' });
  await flush();
  sendTap({ source: '__XAM_SYNC_REQ__', type: 'fetchArticles', nonce: 'N1', reqId: 7, userId: '111' });
  await flush(); await flush(); await flush();
  ok('tap OPS 分类/文章 op 转交/模板重放补全', () => {
    const kinds = tapPosted.map((p) => p.type + ':' + (p.kind || ''));
    assert.ok(kinds.includes('tpl:articles'));
    assert.ok(kinds.includes('capture:articles'));
    assert.ok(kinds.includes('capture:articleDetail'));
    assert.ok(kinds.includes('articlesDone:'));
    const done = tapPosted.find((p) => p.type === 'articlesDone');
    assert.strictEqual(done.ok, true);
  });

  console.log(`\ne-class-batch14c: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
