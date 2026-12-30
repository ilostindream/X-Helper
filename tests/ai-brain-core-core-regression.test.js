/* 第十八轮 B 区 core 逻辑深度对比排查对齐商店版 0.1.26：
 * radar.js formatVelocity 截断、store.js updateRateLimit remaining 分支、
 * ai-brain.js trackGrok.progress 重复快照/invalid_response 文案、
 * benchmarks.js followers 有限守卫/ensureBenchmarksState 时间戳、
 * reply-guard 黑名单时间戳与巡检统计钳制、exposure hourlySeries 函数时区、
 * parse.js backfill 异常时间戳/日历日校验、copilot.js 采纳 workId/缓存分卡。
 * 服务端/Grok 生图/媒体备份/post-markdown 不在本轮。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.window = global;
const W = require('../src/workbench-core.js');
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
const R = require('../src/reply-review-core.js');
const EX = require('../src/exposure-core.js');
const SC = require('../src/earnings-sync-core.js');
const SP = require('../src/ai-sprite-core.js');
const MU = require('../src/mutual-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('capsuleText 向零截断不进位（radar.js formatVelocity）', () => {
  assert.strictEqual(W.capsuleText(341.9).text, '341/h');
  assert.strictEqual(W.capsuleText(1899).text, '1.8k/h');
  assert.strictEqual(W.capsuleText(128400).text, '128k/h');
  assert.strictEqual(W.capsuleText(999500).text, '999k/h');
  assert.strictEqual(W.capsuleText(1000000).text, '1M/h');
  assert.strictEqual(W.capsuleText(1200000).text, '1.2M/h');
});

t('rateGateUntil remaining≤2 提前闸（store.js updateRateLimit）', () => {
  const now = 1000000;
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 3600000) / 1000, 2), now + 20 * 60000);
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 600000) / 1000, 1), now + 600000);
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 600000) / 1000, 5), 0);
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 600000) / 1000), 0);
  assert.strictEqual(W.rateGateUntil(now, 0, 429, 0, 0), now + 15 * 60000);
});

t('trendSnapshot 空条目不抛错、上限 40（radar.js RADAR_MAX_ITEMS）', () => {
  const snap = W.trendSnapshot([null, undefined, { id: 1, views: 5, likes: 1 }]);
  assert.deepStrictEqual(snap, [{ id: '1', views: 5, eng: 1 }]);
  const many = Array.from({ length: 50 }, (_, i) => ({ id: i, views: i }));
  assert.strictEqual(W.trendSnapshot(many).length, 40);
});

t('ai-brain 桥：重复 progress 不转发、空成功默认文案（ai-brain.js trackGrok）', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/ai-brain-core.js'), 'utf8');
  const seg = src.slice(src.indexOf('d.source === GROK_PROGRESS'), src.indexOf('d.source === GROK_DONE'));
  assert.ok(seg.indexOf('p.onProgress(text)') > seg.indexOf('text.length > (p.progressLen'), 'onProgress 只在真实增量分支内');
  assert.ok(src.includes("code: 'invalid_response', error: 'Grok 生成失败，请稍后重试'"));
});

t('benchmarks followers Infinity 不入账、顶层时间戳归一（benchmarks.js）', () => {
  const st = BC.emptyState();
  BC.addBenchmark(st, { handle: 'alice' });
  BC.mergeBenchmarkProfile(st, 'alice', { followers: Infinity }, 123);
  assert.strictEqual(BC.findBenchmark(st, 'alice').followers, 0);
  BC.mergeBenchmarkProfile(st, 'alice', { followers: 42 }, 124);
  assert.strictEqual(BC.findBenchmark(st, 'alice').followers, 42);
  const dirty = { list: [], candidates: [], dismissed: [], updatedAt: 'x', lastAutoSyncAt: Infinity };
  BC.ensureState(dirty);
  assert.strictEqual(dirty.updatedAt, 0);
  assert.strictEqual(dirty.lastAutoSyncAt, 0);
});

t('collectCandidates 非有限 views 不入选（radar.js discoverCandidates/scoreTweet）', () => {
  const st = BC.emptyState();
  const now = Date.parse('2026-12-18T00:00:00Z');
  BC.collectCandidates(st, [{ id: '1', authorHandle: 'bob', views: Infinity, createdAt: now - 3600000 }], 'me', now);
  assert.strictEqual(st.candidates.length, 0);
});

t('reply 黑名单/巡检统计非有限与负数钳制（reply-guard 口径）', () => {
  const out = R.applyDecision(
    { handledIds: [], blacklist: [{ handle: 'bob', addedAt: Infinity }], stats: { reply: -3 } },
    { id: '9', author: 'carol', blockedAt: Infinity }, 'block');
  assert.strictEqual(out.blacklist.find((e) => e.handle === 'bob').addedAt, 0);
  assert.ok(Number.isFinite(out.blacklist.find((e) => e.handle === 'carol').addedAt));
  const merged = R.mergePatrolState(
    { stats: { reply: -5, skip: Infinity }, mutedUntil: Infinity, peekCount: -2 },
    { stats: { reply: -1 }, lastPeekAt: -9 }, {});
  assert.strictEqual(merged.stats.reply, 0);
  assert.strictEqual(merged.stats.skip, 0);
  assert.strictEqual(merged.mutedUntil, 0);
  assert.strictEqual(merged.lastPeekAt, 0);
  assert.strictEqual(merged.peekCount, 0);
});

t('hourlySeries 函数型时区偏移与 keyOf 同口径（DST 逐帖偏移）', () => {
  const ts = Date.parse('2026-12-17T23:30:00Z');
  const byFn = EX.hourlySeries([{ ts, imp: 7 }], '2026-12-18', () => 480);
  assert.strictEqual(byFn[7], 7);
  const byNum = EX.hourlySeries([{ ts, imp: 7 }], '2026-12-18', 480);
  assert.deepStrictEqual(byFn, byNum);
});

t('parseOverview backfill 异常时间戳不抛错不入账（parse.js 防御口径）', () => {
  const now = Date.now();
  const json = { current_time_series: [{ timestamp: now, engagement_type: 'Displayed', count: 100 }],
    hourly_backfill: [
      { timestamp: 9e15, engagement_type: 'Displayed', count: 500 },
      { timestamp: now - 500 * 86400000, engagement_type: 'Follow', count: 3 },
    ] };
  const o = SC.parseOverview(json);
  assert.ok(o);
  assert.strictEqual(o.backfillHourly.length, 0);
  assert.deepStrictEqual(o.recentFollows, {});
});

t('parseAnyDate/parseRewardsLines 日历日校验（jetfuel validYmd 口径）', () => {
  assert.strictEqual(SC.parseAnyDate('2026-02-31'), null);
  assert.strictEqual(SC.parseAnyDate('2026-02-28'), '2026-02-28');
  const r = SC.parseRewardsLines(['Next payout', 'Feb 31, 2026', 'pending', 'pending', '$10.00', 'Feb 28, 2026']);
  assert.strictEqual(r.nextPayoutDate, null);
  assert.strictEqual(r.payouts.length, 1);
  assert.strictEqual(r.payouts[0].date, '2026-02-28');
});

t('summarize 脏值行不抛错（daily 值 null/Infinity）', () => {
  const s = SC.summarize(
    { '2026-12-17': null, '2026-12-16': { imp: Infinity, impV: 4 }, '2026-12-15': 'x' },
    Date.parse('2026-12-18T00:00:00Z'), Date.parse('2026-12-01T00:00:00Z'));
  assert.strictEqual(s.verifiedImpressions90d, 4);
  assert.strictEqual(s.cycleTotalViews, 0);
});

t('recordAdoptedDraft workId 绑定字段（copilot.js recordAdoptedDraft）', () => {
  const acct = {};
  const e = SP.recordAdoptedDraft(acct, { text: '采纳草稿正文', workId: 'w1', cardId: '@bob', postId: '55' }, 1000);
  assert.strictEqual(e.workId, 'w1');
  assert.strictEqual(e.cardId, '@bob');
  assert.strictEqual(e.postId, '55');
  assert.strictEqual(e.submitted, '采纳草稿正文');
  const e2 = SP.recordAdoptedDraft(acct, { text: '另一条草稿' }, 2000);
  assert.strictEqual(e2.workId, undefined);
});

t('buildDraftCacheKey 分卡/临时分身不串扰（copilot.js buildDraftCacheKey）', () => {
  const base = { mode: 'post', voiceHandle: 'bob', templateId: 'quote', idea: 'x' };
  const a = SP.buildDraftCacheKey(base);
  const b = SP.buildDraftCacheKey(Object.assign({}, base, { cardId: '@carol' }));
  const c = SP.buildDraftCacheKey(Object.assign({}, base, { cardId: '@carol', temporary: true }));
  const d = SP.buildDraftCacheKey(Object.assign({}, base, { cardId: 'self' }));
  assert.notStrictEqual(a, b);
  assert.notStrictEqual(b, c);
  assert.strictEqual(a, d);
});

t('mutual 空名单不抛错（filterPeriod/filterVerify/paginate）', () => {
  assert.deepStrictEqual(MU.filterPeriod(null, 7), []);
  assert.deepStrictEqual(MU.filterVerify(null, {}, Date.now()), []);
  assert.deepStrictEqual(MU.filterVerify([null, { id: '1', blue: true }], { blue: true }, Date.now()).length, 1);
  assert.deepStrictEqual(MU.paginate(null, 0, 10), { rows: [], page: 0, total: 1 });
});

console.log('round18 core: ' + n + ' passed');
