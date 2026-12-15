'use strict';
/* 今日实时口径对齐：数据源/时区/去重/发布计数 + 悬浮黑卡结构 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
global.XAM = global.XAM || {};
require(path.join(ROOT, 'src', 'earnings-tz.js'));
const DC = require(path.join(ROOT, 'src', 'earnings-dashboard-core.js'));
const SC = require(path.join(ROOT, 'src', 'earnings-sync-core.js'));
let pass = 0;
const ok = (n, f) => { f(); pass++; console.log('  ✓ ' + n); };
const H = 3600000, DAY = 86400000;

ok('上海时区今日求和 + 昨日同期基准（逐小时实测）', () => {
  // 上海 2026-12-15 17:30 = UTC 09:30；今日窗口 UTC 12-14 16:00 起
  const start = Date.parse('2026-12-14T16:00:00Z');
  const hourly = [];
  for (let h = 0; h < 24; h++) hourly.push({ ts: start - DAY + h * H, imp: 100 }); // 昨日上海全天
  for (let h = 0; h < 17; h++) hourly.push({ ts: start + h * H, imp: 10 }); // 今日 00-16 时桶
  const now = Date.parse('2026-12-15T09:30:00Z');
  const agg = DC.aggregateTodayLive(
    { recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now }, {}, now, 'Asia/Shanghai');
  assert.strictEqual(agg.today.total, 170);
  assert.strictEqual(agg.today.partial, false);
  // asOf=min(同步时刻, 末桶结束 17:00上海)=17:00，已过17h，昨日同期=1700
  assert.strictEqual(agg.today.prevTotal, 1700);
  assert.strictEqual(agg.today.source, 'hourly');
});

ok('首桶晚于零点 = partial，不给昨日对比', () => {
  const start = Date.parse('2026-12-14T16:00:00Z');
  const hourly = [];
  for (let h = 8; h < 17; h++) hourly.push({ ts: start + h * H, imp: 10 });
  const now = Date.parse('2026-12-15T09:30:00Z');
  const agg = DC.aggregateTodayLive(
    { recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now },
    { '2026-12-14': { imp: 2400, impV: 240 } }, now, 'Asia/Shanghai');
  assert.strictEqual(agg.today.total, 90);
  assert.strictEqual(agg.today.partial, true);
  assert.strictEqual(agg.today.prevTotal, null);
});

ok('昨日基准缺逐小时时按整日比例折算并标 estimated', () => {
  const start = Date.parse('2026-12-14T16:00:00Z');
  const hourly = [];
  for (let h = 0; h < 12; h++) hourly.push({ ts: start + h * H, imp: 10 });
  const now = start + 12 * H; // 上海正午
  // 昨日上海日跨 UTC 12-13/12-14 两段，各整日 2400，折算 12h → 1200
  const daily = { '2026-12-13': { imp: 2400, impV: 0 }, '2026-12-14': { imp: 2400, impV: 0 } };
  const agg = DC.aggregateTodayLive(
    { recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now }, daily, now, 'Asia/Shanghai');
  assert.strictEqual(agg.today.prevTotal, 1200);
  assert.strictEqual(agg.today.estimated, true);
});

ok('历史 backfill 桶不误判今日逐小时（走 trace 拆分）', () => {
  const now = Date.parse('2026-12-15T01:00:00Z'); // 上海 09:00
  const hourly = [{ ts: Date.parse('2026-12-13T05:00:00Z'), imp: 999 }];
  const agg = DC.aggregateTodayLive(
    { recent: { '2026-12-14': 5000, '2026-12-15': 800 }, recentHourly: {}, backfillHourly: hourly,
      todayTrace: { '2026-12-14': [{ ts: Date.parse('2026-12-14T15:00:00Z'), total: 4800 },
                                   { ts: Date.parse('2026-12-14T17:00:00Z'), total: 5000 }] },
      syncedAt: now },
    {}, now, 'Asia/Shanghai');
  assert.strictEqual(agg.today.source, 'trace');
  // 零点(UTC16:00)插值基准 4900，seg0=100，seg1=800 → 900
  assert.strictEqual(agg.today.total, 900);
});

ok('parseOverview 只认 viewer 节点 + 只算 Displayed', () => {
  const ts = Date.parse('2026-12-15T00:00:00Z');
  const json = { data: {
    other: { current_time_series: [{ timestamp: ts, count: 99999, engagement_type: 'Displayed' }] },
    viewer_v2: { user_results: { result: {
      current_time_series: [
        { timestamp: ts, count: 100, engagement_type: 'Displayed', is_engaging_user_verified: true },
        { timestamp: ts, count: 50, engagement_type: 'Displayed', is_engaging_user_verified: false },
        { timestamp: ts, count: 700, engagement_type: 'Engaged' },
        { timestamp: ts, count: 300 },
      ],
      hourly_backfill: [
        { timestamp: ts + H, count: 10, engagement_type: 'Displayed' },
        { timestamp: ts + H, count: 90, engagement_type: 'Engaged' },
        { timestamp: ts + H, count: 40 },
      ],
    } } },
  } };
  const o = SC.parseOverview(json);
  assert.strictEqual(o.daily['2026-12-15'].imp, 150);
  assert.strictEqual(o.daily['2026-12-15'].impV, 100);
  assert.strictEqual(o.backfillHourly.length, 1);
  assert.strictEqual(o.backfillHourly[0].imp, 10);
});

ok('parseContent 回复判定含 reply_to_results + 带 handle + 解包 visibility', () => {
  const json = { data: { viewer_v2: { user_results: { result: {
    core: { screen_name: 'me' },
    tweets_results: [
      { result: { rest_id: '1', details: { created_at_ms: 1000 }, legacy: { full_text: 'a' },
        organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }] } },
      { result: { __typename: 'TweetWithVisibilityResults', tweet: {
        rest_id: '2', details: { created_at_ms: 2000 }, legacy: { full_text: 'b' },
        reply_to_results: { result: { rest_id: '9' } },
        organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 20 }] } } },
    ],
  } } } } };
  const posts = SC.parseContent(json);
  assert.strictEqual(posts.length, 2);
  assert.strictEqual(posts[0].kind, 'post');
  assert.strictEqual(posts[1].kind, 'reply');
  assert.strictEqual(posts.handle, 'me');
});

ok('接线：今日发布只认内容同步、黑卡结构、模板每次更新、扩窗条件', () => {
  const wb = fs.readFileSync(path.join(ROOT, 'src', 'workbench.js'), 'utf8');
  const at = wb.indexOf('function contentPostsToday()');
  const seg = wb.slice(at, wb.indexOf('function renderLiveCards()', at));
  assert.ok(!seg.includes('archiveHitPosts()') && !seg.includes('myPosts'), '今日发布不混时间线归档');
  assert.ok(seg.includes('contentSync.posts'), '只认内容同步库');
  assert.ok(seg.includes('xwb-tip-livehead') && seg.includes('xwb-tip-pubcounts'), '黑卡大数+计数盒');
  assert.ok(wb.includes('data-xwb-tip="live-verified"'), '蓝V预估独立悬浮');
  const tap = fs.readFileSync(path.join(ROOT, 'src', 'earnings-tap.js'), 'utf8');
  assert.ok(!tap.includes("kind === 'overview' && !overviewTpl"), '模板不再只留首个');
  assert.ok(tap.includes("kind === 'overview' && expand90"), '扩窗仅历史不足时');
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'earnings-ui.js'), 'utf8');
  assert.ok(ui.includes('overviewUpdatedAt'), '概览同步时刻落盘供 asOf');
  assert.ok(ui.includes('byId.set(String(p.id), p)') && ui.includes('120 * 86400000'), '内容按 id 累积保留120天');
  const i18n = fs.readFileSync(path.join(ROOT, 'src', 'i18n-core.js'), 'utf8');
  for (const k of ['今日发布 · 共', '较昨日同期增加', '今日蓝V曝光预估', 'X 数据分析 · 内容']) {
    assert.ok(i18n.split('"' + k + '"').length >= 3, '三语齐全 ' + k);
  }
});

console.log('\n' + pass + ' passed, 0 failed');
