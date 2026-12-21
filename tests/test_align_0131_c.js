'use strict';
/* 0.1.31 C 区锁定（core/content/annual/author-card/manifest，2026-12-21）：
 * 主题=时区口径统一（tz.setCurrent/current/calendarDaysBetween/postingCell、
 * estimate/store zone tag、annual reportYear、author-card 按选定时区）+
 * parse publicLinks、radar includeUncounted、share saveLabel/fillLabel
 * （share-poster 本体保留，store-adapter 同步供 xbti 的一份已随 XBTI
 * 完整移除）、诊断文件名按选定时区。
 * creator-page 分页已随 XBTI 移除：inject bmFetchUserTweets 只剩
 * reqId/handle 两参、count 40，benchmarks/workbench 无 creatorPage。
 * 权限口径不扩大、版本不升。
 * 原版树缺席时跳过双跑段，结构/行为断言照跑。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(ROOT, '..', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/core/tz.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.parse('2026-12-21T02:00:00Z'); // 上海 12-21 10:00 / 纽约 12-20 21:00

/* ---- 结构锁 ---- */
const tzSrc = read('src/earnings-tz.js');
for (const s of ['function setCurrent(zone)', 'function current()', 'function calendarDaysBetween(start, end, tz = current())',
  'function postingCell(ms, tz = current())', 'selectedZone = resolveTimezone(zone)']) ok(tzSrc.includes(s), 'earnings-tz ' + s);
ok(read('src/follower-trend-core.js').includes('(snap.tz || \'UTC\') !== zone'), 'store 切区重建');
ok(read('src/follower-trend-core.js').includes('inZone(snapshots[todayLocal], zone)'), 'estimate inZone today');
ok(read('src/exposure-core.js').includes('inZone(snaps[k], zoneName)'), 'exposure range inZone');
ok(read('src/earnings-sync-core.js').includes('publicLinks'), 'parse publicLinks');
ok(read('src/store-adapter.js').includes('includeUncounted=false'), 'radar includeUncounted');
ok(read('src/inject.js').includes("if ('cursor' in merged || incoming.cursor)"), 'net-tap cursor 合并');
ok(read('src/inject.js').includes('async function bmFetchUserTweets(reqId, handle)'), 'bmFetchUserTweets 只剩 reqId/handle 两参');
ok(!read('src/inject.js').includes('opts.pageSize === 60'), 'creator-page 分页分支已移除');
ok(!read('src/benchmarks-ui.js').includes('creatorPage') && !read('src/benchmarks-ui.js').includes('fetchRaw'), 'benchmarks 无 creatorPage/fetchRaw');
ok(!read('src/workbench.js').includes('creatorPage'), 'host 无 creatorPage');
ok(read('src/workbench.js').includes('T.setCurrent(resolveZone())'), 'onSettings setCurrent');
ok(read('src/workbench.js').includes('x-helper-diagnostic-${stamp}.json'), '诊断文件名时间戳');
ok(read('src/annual-report-data.js').includes('function reportYear(model'), 'annual reportYear');
ok(read('src/annual-report.js').includes('reportYear(model)'), 'annual 入口 reportYear');
ok(read('src/author-card-format.js').includes('T.calendarDaysBetween(ts, cur, timeZone)'), 'author-card 选定时区');
ok(read('src/author-card.js').includes('handle, tweetId, theme, lang, zone, today,'), 'author-card renderKey zone/today');
ok(read('src/share-poster.js').includes('const saveLabel = L =>'), 'share saveLabel');
ok(!read('src/store-adapter.js').includes('saveLabel:') && !read('src/store-adapter.js').includes('fillLabel:'), 'adapter saveLabel/fillLabel 已随 xbti 移除');
const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === '1.9.281', 'manifest 不升版');

/* ---- 行为锁（咱们） ---- */
global.XAM = {};
const T = require(path.join(ROOT, 'src/earnings-tz.js'));
T.setCurrent('America/New_York');
ok(T.current() === 'America/New_York' && T.currentSelection() === 'America/New_York', 'setCurrent/current');
ok(T.calendarDaysBetween(Date.parse('2026-12-20T04:00:00Z'), Date.parse('2026-12-21T04:00:00Z')) === 1, 'calendarDaysBetween');
ok(T.postingCell(Date.parse('2026-12-19T15:00:00Z')) === 17, 'postingCell 周六 10 时=17');
T.setCurrent('Bogus/Zone');
ok(T.current() !== 'Bogus/Zone', '非法区回退 auto 解析');

const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
ok(FT.inZone({ tz: 'UTC' }, 'Asia/Shanghai') === null, 'inZone 冲突标签过滤');
ok(FT.inZone({}, 'Asia/Shanghai') !== null, 'inZone 无标签保留');
{
  const acct = { followers: 1050, verifiedFollowers: 120, followerSnapshots: {
    '2026-12-21': { tz: 'America/New_York', openFollowers: 1, followers: 2, openVerified: 1, verifiedFollowers: 2, updatedAt: NOW - 60000 } } };
  FT.recordFollowerSnapshot(acct, NOW, 'Asia/Shanghai');
  ok(acct.followerSnapshots['2026-12-21'].tz === 'Asia/Shanghai'
    && acct.followerSnapshots['2026-12-21'].openFollowers === 1050, '切区重建当日 follower 桶');
}
const EX = require(path.join(ROOT, 'src/exposure-core.js'));
{
  T.setCurrent('Asia/Shanghai');
  const posts = { p1: { id: 'p1', kind: 'post', ts: NOW - 86400000 * 3, counts: { view: 5000 } } };
  const snaps = { '2026-12-21': { tz: 'America/New_York', open: { p1: 1 }, last: { p1: 2 }, openAt: 1, openFromAt: 1, openSource: 'first', lastAt: 2 } };
  const out = EX.ensureSnapshot(snaps, posts, '2026-12-21', NOW, 480);
  ok(out['2026-12-21'].tz === 'Asia/Shanghai' && out['2026-12-21'].open.p1 === 5000, '冲突标签 postSnaps 重建+打标');
  const legacy = EX.ensureSnapshot({ '2026-12-21': { open: { p1: 4000 }, last: { p1: 4500 }, openAt: 1, openFromAt: 1, openSource: 'first', lastAt: 2 } },
    posts, '2026-12-21', NOW, 480);
  ok(legacy['2026-12-21'].open.p1 === 4000 && legacy['2026-12-21'].tz === 'Asia/Shanghai', '无标签旧桶保留基准并补标');
  const tb = EX.todayBreakdown([{ id: 'p1', kind: 'post', createdAt: NOW - 86400000 * 3, views: 5000 }],
    { '2026-12-21': { tz: 'America/New_York', open: { p1: 1 } } }, '2026-12-21', 480, NOW);
  ok(tb.hasSnap === false && tb.trackedSum === 0, 'todayBreakdown 冲突标签不混用');
}
const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
{
  const json = { data: { viewer: { user_results: { result: {
    rest_id: '999', legacy: { screen_name: 'me' },
    tweets_results: [{ result: { rest_id: '111', details: { created_at_ms: NOW, full_text: 'hi' },
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }],
      url_entities: ['https://example.com/app?utm=1', 'https://play.google.com/store/apps/details?id=com.x&hl=en',
        'https://x.com/i/article/1', 'https://t.co/a'].map((u) => ({ expanded_url: u })) } }],
  } } } } };
  eq(SC.parseContent(json)[0].publicLinks,
    ['https://example.com/app', 'https://play.google.com/store/apps/details?id=com.x'], 'publicLinks 口径');
}
require(path.join(ROOT, 'src/store-adapter.js'));
{
  const json = { data: { e: { tweet_results: { result: {
    rest_id: '1002', legacy: { id_str: '1002', full_text: 'x', created_at: 'Sun Dec 20 10:00:00 +0000 2026' },
    core: { user_results: { result: { rest_id: '42', legacy: { screen_name: 'alice' } } } } } } } } };
  ok(global.XAM.radar.extractTimelineTweets(clone(json)).length === 0, 'radar 默认滤无曝光');
  ok(global.XAM.radar.extractTimelineTweets(clone(json), { includeUncounted: true }).length === 1, 'radar includeUncounted 收无曝光');
  const L = (zh, en, ja) => zh;
  ok(!global.XAM.share.saveLabel && !global.XAM.share.fillLabel, 'adapter share 无 saveLabel/fillLabel');
  const SP = require(path.join(ROOT, 'src/share-poster.js'));
  ok(SP.saveLabel(L).includes('保存到本地') && SP.fillLabel(L).includes('填入到 X'), 'share-poster labels 保留');
}
{
  global.XAM.tz = { dayKey: (ms, tz) => T.dayKey(ms, tz), isValidTimezone: T.isValidTimezone, partsInTz: T.partsInTz };
  const annual = require(path.join(ROOT, 'src/annual-report-data.js'));
  ok(annual.reportYear({ tz: 'Asia/Shanghai', now: Date.parse('2026-12-31T16:30:00Z') }) === '2027', 'reportYear 上海跨年');
  ok(annual.reportYear({ tz: 'America/New_York', now: Date.parse('2027-01-01T04:30:00Z') }) === '2026', 'reportYear 纽约未跨年');
}
{
  T.setCurrent('Asia/Shanghai');
  global.XAM.Timezone = T;
  const fmt = require(path.join(ROOT, 'src/author-card-format.js'));
  eq(fmt.formatJoined(Date.parse('2026-12-20T16:30:00Z'), NOW, 'zh'),
    { short: '新号 · 今天注册', full: '2026年12月21日加入（今天）', fresh: true }, 'formatJoined 选定时区切日');
  ok(fmt.formatYearMonth(Date.parse('2026-12-31T16:30:00Z'), 'zh') === '2027年1月', 'formatYearMonth 选定时区');
}

/* ---- 双跑原版 0.1.31（树缺席跳过） ---- */
if (hasOrig) {
  const oTz = require(path.join(ORIG, 'src/core/tz.js'));
  const times = [Date.parse('2026-03-08T06:30:00Z'), Date.parse('2026-11-01T05:30:00Z'),
    Date.parse('2026-12-19T15:00:00Z'), NOW];
  for (const zone of ['Asia/Shanghai', 'America/New_York', 'Europe/Berlin', 'UTC']) {
    oTz.setCurrent(zone); T.setCurrent(zone);
    ok(T.current() === oTz.current(), 'tz current ' + zone);
    for (const a of times) {
      ok(T.postingCell(a) === oTz.postingCell(a), 'postingCell 双跑 ' + zone);
      for (const b of times) ok(T.calendarDaysBetween(a, b) === oTz.calendarDaysBetween(a, b), 'calendarDaysBetween 双跑');
    }
  }
  const oEst = require(path.join(ORIG, 'src/core/estimate.js'));
  const oStore = require(path.join(ORIG, 'src/core/store.js'));
  const acctFixture = (snapTz) => ({
    followers: 1050, verifiedFollowers: 120, followSchemaVersion: 2,
    followDaily: { '2026-12-20': { fol: 8, unfol: 1, folV: 2, unfolV: 0 } },
    recentFollows: { '2026-12-21': { fol: 5, unfol: 1, folV: 1, unfolV: 0 } },
    followerSnapshots: { '2026-12-21': { ...(snapTz ? { tz: snapTz } : {}),
      openFollowers: 1000, followers: 1050, openVerified: 100, verifiedFollowers: 120, openAt: NOW - 3600000, updatedAt: NOW - 60000 } },
    followerTrace: [], posts: [],
  });
  for (const snapTz of ['Asia/Shanghai', 'America/New_York', null]) {
    const r1 = oEst.followerTodayTrend(acctFixture(snapTz), NOW, 'Asia/Shanghai');
    const r2 = FT.followerTodayTrend(acctFixture(snapTz), NOW, 'Asia/Shanghai');
    ok(r2.liveVerifiedDelta === r1.liveVerifiedDelta, 'followerTodayTrend liveVerifiedDelta 双跑 ' + snapTz);
    eq(r2.series, r1.series, 'followerTodayTrend series 双跑 ' + snapTz);
    const a1 = acctFixture(snapTz), a2 = acctFixture(snapTz);
    oStore.recordFollowerSnapshot(a1, NOW, 'Asia/Shanghai');
    FT.recordFollowerSnapshot(a2, NOW, 'Asia/Shanghai');
    eq(a2.followerSnapshots, a1.followerSnapshots, 'recordFollowerSnapshot 双跑 ' + snapTz);
  }
  const posts = [
    { id: '1', kind: 'post', createdAt: Date.parse('2026-12-10T00:00:00Z'), impressions: 5000, views: 5000 },
    { id: '2', kind: 'post', createdAt: Date.parse('2026-12-21T01:00:00Z'), impressions: 300, views: 300 },
  ];
  for (const snapTz of ['Asia/Shanghai', 'America/New_York', null]) {
    const snaps = {
      '2026-12-15': { ...(snapTz ? { tz: snapTz } : {}), open: { 1: 1000 }, last: { 1: 2000 }, openAt: 1, openFromAt: 1, openSource: 'prev', lastAt: 2 },
      '2026-12-21': { ...(snapTz ? { tz: snapTz } : {}), open: { 1: 4000, 2: 0 }, last: { 1: 5000, 2: 300 }, openAt: NOW - 3600000, openFromAt: NOW - 3600000, openSource: 'first', lastAt: NOW },
    };
    const o1 = oEst.todayPostBreakdown(posts, clone(snaps), '2026-12-21', NOW, 'Asia/Shanghai');
    const w1 = EX.todayBreakdown(posts, clone(snaps), '2026-12-21', 480, NOW, 'Asia/Shanghai');
    ok(w1.trackedSum === o1.trackedSum, 'todayBreakdown trackedSum 双跑 ' + snapTz);
    const o2 = oEst.rangePostBreakdown(posts, clone(snaps), 7, NOW, 'Asia/Shanghai');
    const w2 = EX.deltaBreakdown(posts, clone(snaps), 7, NOW, 480, 'Asia/Shanghai');
    ok(w2.sum === o2.delta.sum && w2.coveredDays === o2.delta.coveredDays, 'rangeBreakdown 双跑 ' + snapTz);
  }
  const oParse = require(path.join(ORIG, 'src/core/parse.js'));
  const urls = ['https://example.com/app?utm=1#x', 'https://play.google.com/store/apps/details?id=com.x&hl=en',
    'https://www.twitter.com/foo', 'https://second.example.org/b?x=1'];
  const json = { data: { viewer: { user_results: { result: {
    rest_id: '999', legacy: { screen_name: 'me' },
    tweets_results: [{ result: { rest_id: '111', details: { created_at_ms: NOW, full_text: 'hi' },
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }],
      url_entities: urls.map((u) => ({ expanded_url: u })) } }],
  } } } } };
  const oPosts = oParse.parseContent(clone(json));
  eq(SC.parseContent(clone(json))[0].publicLinks, (oPosts.posts || oPosts)[0].publicLinks, 'publicLinks 双跑');
  const oRadar = require(path.join(ORIG, 'src/core/radar.js'));
  const mk = (id, views) => ({ tweet_results: { result: {
    rest_id: id, legacy: { id_str: id, full_text: 'p' + id, created_at: 'Sun Dec 20 10:00:00 +0000 2026' },
    ...(views != null ? { views: { count: String(views) } } : {}),
    core: { user_results: { result: { rest_id: '42', legacy: { screen_name: 'alice' } } } } } } });
  const rjson = { data: { entries: [{ c: mk('1001', 500) }, { c: mk('1002', null) }] },
    globalObjects: { tweets: { 2001: { id_str: '2001', full_text: 'legacy', created_at: 'Sun Dec 20 11:00:00 +0000 2026', user_id_str: '42' } },
      users: { 42: { screen_name: 'alice' } } } };
  for (const opt of [undefined, { includeUncounted: true }]) {
    eq(global.XAM.radar.extractTimelineTweets(clone(rjson), opt).map((x) => [x.id, x.views]).sort(),
      oRadar.extractTimelineTweets(clone(rjson), opt).map((x) => [x.id, x.views]).sort(), 'radar 双跑');
  }
  const oFmt = require(path.join(ORIG, 'src/store/author-card/format.js'));
  const wFmt = require(path.join(ROOT, 'src/author-card-format.js'));
  for (const zone of ['Asia/Shanghai', 'America/New_York']) {
    oTz.setCurrent(zone); T.setCurrent(zone);
    eq(wFmt.formatJoined(Date.parse('2026-12-20T16:30:00Z'), NOW, 'zh'),
      oFmt.formatJoined(Date.parse('2026-12-20T16:30:00Z'), NOW, 'zh'), 'formatJoined 双跑 ' + zone);
    ok(wFmt.formatYearMonth(Date.parse('2026-12-31T16:30:00Z'), 'en')
      === oFmt.formatYearMonth(Date.parse('2026-12-31T16:30:00Z'), 'en'), 'formatYearMonth 双跑 ' + zone);
  }
  const oAnnual = require(path.join(ORIG, 'src/store/annual-report/data.js'));
  const wAnnual = require(path.join(ROOT, 'src/annual-report-data.js'));
  ok(wAnnual.reportYear({ tz: 'Asia/Shanghai', now: Date.parse('2026-12-31T16:30:00Z') })
    === oAnnual.reportYear({ tz: 'Asia/Shanghai', now: Date.parse('2026-12-31T16:30:00Z') }), 'reportYear 双跑');
}

console.log(`test_align_0131_c: ${n} 项全过${hasOrig ? '（含原版双跑）' : '（原版树缺席，双跑段跳过）'}`);
