/* 第十三轮 B 区 core 逻辑对齐商店版 0.1.26：
 * estimate.js estimateWindow/earnings/trend7、radar.js extractCreatorProfile/
 * discoverCandidates、radar-trend.js parseReading、benchmarks.js
 * mergeBenchmarkTweets、parse.js parseContent、reply-guard.js
 * collectUnrepliedCandidates/inspectThread、store.js recordPostSnaps、
 * estimate.js todayPostBreakdown。 */
'use strict';
const assert = require('assert');
global.window = global;
require('../src/earnings-tz.js');
const DC = require('../src/earnings-dashboard-core.js');
require('../src/workbench-core.js');
const W = global.XAM.workbenchCore || global.XAM.WorkbenchCore;
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
const SC = require('../src/earnings-sync-core.js');
require('../src/reply-review-core.js');
const R = global.XAM.ReplyReviewCore || global.XAM.replyReviewCore;
const E = require('../src/exposure-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const DAY = 86400000;
const now = Date.parse('2026-12-17T12:00:00Z');

t('estimateWindow 金额用未取整 usedImpV', () => {
  const daily = {};
  // 窗口 14 天只覆盖 3 天、合计 1000 → perDay=333.33，补全 usedImpV 非整数
  const pays = [{ date: '2026-12-04', amount: 10 }];
  daily['2026-12-02'] = { imp: 2000, impV: 400 };
  daily['2026-12-03'] = { imp: 1500, impV: 300 };
  daily['2026-12-04'] = { imp: 1500, impV: 300 };
  const bands = { lo: 1, mid: 2, hi: 3, samples: [] };
  const ee = DC.earningsEstimate(daily, pays, now, bands, null, 0, null, {}, null, {});
  const used = 1000 + 11 * (1000 / 3);
  assert.ok(Math.abs(ee.est.mid - used * 2 / 1000) < 1e-9, ee.est.mid);
  assert.strictEqual(ee.projectedImpV, Math.round(used));
});

t('reference 无曝光仍给参考单价、无金额', () => {
  const ee = DC.earningsEstimate({}, [], now, null, null, 0, '2026-12-29', {}, null,
    { enrolled: true, total: 0 });
  assert.strictEqual(ee.referencePer10k, 8);
  assert.strictEqual(ee.est, null);
});

t('dashboard last7 尾日折算以 syncedAt 为准', () => {
  const daily = {};
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.parse('2026-12-04T00:00:00Z') + i * DAY).toISOString().slice(0, 10);
    daily[d] = { imp: 1000, impV: 500 };
  }
  // dataTo=12-17，now 当日中午；syncedAt=当日 06:00 → frac=0.25
  const m = DC.dashboard(daily, [], now, null, {}, { syncedAt: Date.parse('2026-12-17T06:00:00Z') });
  assert.strictEqual(m.last7.prevMatchedImpV, 6 * 500 + 125);
});

t('peekProfile 同权重保插入序、不按词长', () => {
  const posts = [{ text: 'alpha beta gamma delta epsilon zeta eta theta', views: 100 }];
  const p = W.peekProfile(posts);
  assert.deepStrictEqual(p.keywords.slice(0, 4), ['alpha', 'beta', 'gamma', 'delta']);
});

t('parseTrendReading 字符串编号不认、id 去重、summary 不删符号', () => {
  const items = [{ id: 'a' }, { id: 'a' }, { id: 'b' }];
  assert.strictEqual(W.parseTrendReading('{"summary":"短","sources":["1","3"]}', items, 'zh'), null);
  const r = W.parseTrendReading('{"summary":"**主题** 集中","sources":[1,2,3]}', items, 'zh');
  assert.deepStrictEqual(r.ids, ['a', 'b']);
  assert.ok(r.summary.includes('**'));
});

t('mergeBenchmarkTweets 空文本入档、译文字段门控、media/url 默认', () => {
  const st = { list: [{ handle: 'alice', posts: [{ id: '1', text: '旧文', translatedText: 'old trans', translatedLang: 'en', sourceLang: 'zh', createdAt: now - 3600000, views: 10 }] }], candidates: [], dismissed: [] };
  const bm = BC.mergeBenchmarkTweets(st, 'alice', [
    { id: '1', authorHandle: 'alice', text: '', translatedLang: 'ja', sourceLang: 'en', createdAt: now - 3600000, views: 99 },
    { id: '2', authorHandle: 'alice', text: '新帖内容', createdAt: now - 1800000, views: 5 },
  ], now, {});
  const p1 = bm.posts.find((p) => p.id === '1');
  assert.strictEqual(p1.views, 99);
  assert.strictEqual(p1.translatedText, 'old trans');
  assert.strictEqual(p1.translatedLang, 'en');
  assert.strictEqual(p1.sourceLang, 'zh');
  const p2 = bm.posts.find((p) => p.id === '2');
  assert.strictEqual(p2.media, 'none');
  assert.strictEqual(p2.url, 'https://x.com/alice/status/2');
});

t('collectCandidates hits 按 hitIds 去重', () => {
  const st = BC.emptyState();
  const tw = { id: '9', authorHandle: 'bob', text: 'x', views: 20000, createdAt: now - 3600000 };
  BC.collectCandidates(st, [tw, tw, tw], 'me', now);
  assert.strictEqual(st.candidates[0].hits, 1);
});

t('parseContent 无 id 跳过、有 details 无 metrics 入档、Bookmark 优先', () => {
  const json = { data: { viewer: { user_results: { result: {
    rest_id: '42', core: { screen_name: 'me' },
    tweets_results: [
      { result: { details: { full_text: '无 id 帖', created_at_ms: now }, organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 5 }] } },
      { result: { rest_id: '7', details: { full_text: '有 details 无 metrics', created_at_ms: now } } },
      { result: { rest_id: '8', details: { full_text: '正常帖', created_at_ms: now },
        organic_metrics_total: [
          { metric_type: 'Impressions', metric_value: 100 },
          { metric_type: 'Bookmark', metric_value: 3 },
          { metric_type: 'Bookmarks', metric_value: 9 }] } },
    ] } } } } };
  const posts = SC.parseContent(json);
  assert.deepStrictEqual(posts.map((p) => p.id), ['7', '8']);
  assert.strictEqual(posts[0].views, null);
  assert.strictEqual(posts[1].bookmarks, 3);
});

t('collectCandidates 父帖 id 在本人集合算 targetsMe', () => {
  const out = R.collectCandidates({
    myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 5, blacklist: [], handledIds: [],
    myPostIds: ['100'],
    comments: [{ id: '200', author: 'bob', text: '回复你的帖子', createdAt: now - 60000, parentId: '100' }],
  });
  assert.strictEqual(out.candidates.length, 1);
});

t('inspectThread 本人转帖不算 answered', () => {
  // 转帖不算 answered；计数凑齐且作者可识别时原版判 open
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1,
    children: [{ id: '9', author: 'me', isRetweet: true }] }), 'open');
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1, targetId: '5',
    children: [{ id: '9', author: 'me', parentId: '6' }] }), 'unknown');
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1, targetId: '5',
    children: [{ id: '9', author: 'me', parentId: '5' }] }), 'answered');
});

t('ensureSnapshot 全新帖也 prev、last 保留旧 id、已有桶不翻转', () => {
  const day = '2026-12-17';
  const dayStart = Date.parse(day + 'T00:00:00Z');
  const snaps = { '2026-12-16': { open: {}, last: { old: 500 }, lastAt: dayStart - 3600000, openSource: 'first' } };
  const posts = { n1: { id: 'n1', ts: dayStart + 3600000, counts: { view: 10 }, kind: 'post' } };
  const out = E.ensureSnapshot(snaps, posts, day, dayStart + 7200000, 0);
  assert.strictEqual(out[day].openSource, 'prev');
  const snaps2 = { '2026-12-16': snaps['2026-12-16'],
    [day]: { open: { a: 1 }, last: { gone: 77 }, lastAt: dayStart + 1000, openAt: dayStart, openSource: 'first' } };
  const out2 = E.ensureSnapshot(snaps2, posts, day, dayStart + 7200000, 0);
  assert.strictEqual(out2[day].openSource, 'first');
  assert.strictEqual(out2[day].last.gone, 77);
});

t('todayBreakdown 未来帖按今日新发计入', () => {
  const today = '2026-12-17';
  const posts = [{ id: 'f', createdAt: Date.parse('2026-12-18T00:00:00Z'), views: 300, kind: 'post' }];
  const r = E.todayBreakdown(posts, {}, today, 0);
  assert.strictEqual(r.trackedSum, 300);
  assert.strictEqual(r.items[0].isNewToday, true);
});

console.log(n + ' passed, 0 failed');
