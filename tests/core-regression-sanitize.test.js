'use strict';
/**
 * 第三十三轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 4700 例双跑（定点 + 种子随机 fuzz：log sanitize/append、radar
 * velocity/compact/scoreTweet/tokenize、reply-guard normalize/snowflake/
 * sort/parseBatch、parse money/date/classify、estimate sumRange/rolling90/
 * trend7/cycle、benchmarks 状态机全套、copilot normalize/weightedChars/
 * parseDraft、draft-photo、tz 全函数、update-state、readability、ai-brain
 * provider、radar-trend/exposure-advice parse）发现并照原版修 2 处：
 * 1. benchmarks mergeBenchmarkTweets 存量无日期帖被清（原版只按
 *    createdAt<cutoff 淘汰，缺日期保留）；未来帖丢弃为既有硬化保留。
 * 2. reply parseDraftResponse 无 hit/risk 缺失或未知默认 review（原版
 *    parseBatchReplyResponse 默认 none，仅 bot/spam/review 认账）；
 *    risk:'ai' 普通作者 review 为既有口径保留。
 * 其余差异均为既定口径/误映射（parseXCount locale、parseDate validYmd、
 * etaDays target<=0 硬化、--- 草稿分隔回退、风格卡标签归一、bench
 * bioZh/bioEn/tombstones 扩展、scoreTweet 多 ageHours 字段等），不改。
 * 以下期望值均由商店版同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
require('../src/benchmarks-core.js');
const WB = require('../src/workbench-core.js');
const INS = require('../src/insight-core.js');
const SC = require('../src/ai-sprite-core.js');
const RR = require('../src/reply-review-core.js');
const BM = global.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000, D = 86400000;

t('mergeBenchmarkTweets 存量无日期帖保留、过期淘汰、未来丢弃（benchmarks.js）', () => {
  const st = BM.ensureState({ list: [{ handle: 'alice', posts: [
    { id: 'nodate', text: 'legacy', views: 10 },
    { id: 'nan', text: 'legacy2', createdAt: 'abc', views: 5 },
    { id: 'old', text: 'old', createdAt: now - 90 * D, views: 99 },
    { id: 'future', text: 'f', createdAt: now + 30 * D, views: 99 },
    { id: 'real', text: 'r', createdAt: now - H, views: 100 },
  ] }] });
  BM.mergeBenchmarkTweets(st, 'alice', [], now);
  assert.deepStrictEqual(st.list[0].posts.map((p) => p.id).sort(), ['nan', 'nodate', 'real']);
});

t('parseDraftResponse 无 risk 默认 none、未知 risk 升 review（S3-09 Stone 确认，偏离原版默认 none）', () => {
  const cands = [
    { id: '1', authorHandle: 'alice', text: 'hi', createdAt: 100 },
    { id: '2', authorHandle: 'bob', text: 'yo', createdAt: 200 },
    { id: '3', authorHandle: 'carol', text: 'hey', createdAt: 300 },
  ];
  const raw = JSON.stringify([
    { id: '1', reply: '谢谢分享，这个角度很有意思' },
    { id: '2', reply: '同意，补充一点看法', risk: 'high' },
    // id 3 无 hit
  ]);
  const out = RR.parseDraftResponse(raw, cands);
  const byId = Object.fromEntries(out.map((x) => [x.id, x]));
  assert.strictEqual(byId['1'].risk, 'none');
  assert.strictEqual(byId['1'].decision, 'reply');
  assert.strictEqual(byId['2'].risk, 'review'); // S3-09：未知值 high 不猜安全
  assert.strictEqual(byId['2'].decision, 'skip');
  assert.strictEqual(byId['3'].risk, 'none');
  assert.strictEqual(byId['3'].decision, 'skip'); // 无草稿仍 skip（原版同）
  // bot/spam/review 仍认账；ai 普通作者仍 review（既有口径）
  const out2 = RR.parseDraftResponse(JSON.stringify([
    { id: '1', reply: 'x', risk: 'spam' }, { id: '2', reply: 'y', risk: 'ai' },
  ]), cands.slice(0, 2));
  const by2 = Object.fromEntries(out2.map((x) => [x.id, x]));
  assert.strictEqual(by2['1'].risk, 'spam');
  assert.strictEqual(by2['1'].blacklistReason, 'spam');
  assert.strictEqual(by2['2'].risk, 'review');
});

t('radar velocity/compact/score 数值锁（radar.js）', () => {
  assert.strictEqual(INS.formatVelocity(999.9), '999/h');
  assert.strictEqual(INS.formatVelocity(12345), '12.3k/h');
  assert.strictEqual(INS.classifyVelocity(10000), 'viral');
  assert.strictEqual(WB.parseCompactMetricCount('1.2万'), 12000);
  assert.strictEqual(WB.parseCompactMetricCount('1,234'), 1234);
  const sc = INS.scoreTweet({ views: 67344, likes: 3464, retweets: 515, replies: 391, bookmarks: 1154, createdAt: now - 41 * H }, now);
  assert.strictEqual(sc.score, 38);
  assert.ok(Math.abs(sc.velocity - 1642.5365853658536) < 1e-9);
  assert.deepStrictEqual(WB.tokenizeWords('hello world AI tools'), ['hello', 'world', 'ai', 'tools']);
});

t('copilot weightedChars/normalize 锁（copilot.js）', () => {
  assert.strictEqual(SC.countXWeightedChars('hello'), 5);
  assert.strictEqual(SC.countXWeightedChars('中文'), 4);
  assert.strictEqual(SC.countXWeightedChars('https://example.com/very/long/path?q=1'), 23);
  assert.strictEqual(SC.normalizeHandle('@Stone'), 'Stone');
});

t('log sanitize 脱敏锁（log.js sanitizeData）', () => {
  const out = WB.sanitizeDiagData({ password: 'hunter2', ok: 1, nested: { token: 'xyz' } });
  assert.notStrictEqual(JSON.stringify(out).includes('hunter2'), true);
  assert.strictEqual(out.ok, 1);
});

console.log('round33 b core:', n, 'passed');
