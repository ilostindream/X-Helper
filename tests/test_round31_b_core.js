'use strict';
/**
 * 第三十一轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 8000 例双跑（定点 fixture + 种子随机 fuzz：update-state 状态机、
 * scoreTweet、weightedChars、calibrate/variance、tz、benchmarks top/voice、
 * matchRelevance、tokenize、trend refreshReason、reply collect、parseOcrLines、
 * followerTrend、exposure-advice sample/due、parseOverview/Content）未发现
 * 数值口径/空值/边界真实差异，不改 src；以下期望值均由商店版同 fixture
 * 实跑得出，锁住此前轮次未覆盖的面，防回归：
 * 1. core/tz.js fuzzyMatchTimezone/getOptionMeta 子序列搜索面（顺序不重排）。
 * 2. core/estimate.js followerTrend/followerTodayTrend 各 range 数值。
 * 3. core/exposure-advice.js sample sources/signature + due 6h/24h 边界。
 * 4. core/radar-trend.js refreshReason 15/30/60 分钟门（trendShouldReread）。
 * 5. core/radar.js scoreTweet/topicWords/tokenizeText、copilot.js
 *    countXWeightedChars、benchmarks.js getBenchmarkTopPosts、parse.js
 *    parseOcrLines。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
require('../src/earnings-tz.js');
require('../src/benchmarks-core.js');
const WB = require('../src/workbench-core.js');
const FT = require('../src/follower-trend-core.js');
const SC = require('../src/ai-sprite-core.js');
const INS = require('../src/insight-core.js');
const BM = global.XAM.BenchmarksCore;
const SY = require('../src/earnings-sync-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const H = 3600000, D = 86400000;
const now = Date.parse('2026-12-18T04:00:00Z');

t('时区模糊搜索子序列口径（tz.js fuzzyMatchTimezone，顺序照 TIMEZONE_OPTIONS）', () => {
  // 'tokyo' 子序列误配纽约/伦敦是原版同行为，不做相关性重排
  assert.deepStrictEqual(WB.matchTimezones('tokyo').map((x) => x[0]),
    ['America/New_York', 'Europe/London', 'Asia/Tokyo']);
  assert.deepStrictEqual(WB.matchTimezones('+8').map((x) => x[0]),
    ['Asia/Shanghai', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Taipei']);
  assert.deepStrictEqual(WB.matchTimezones('gmt8').map((x) => x[0]),
    ['Asia/Shanghai', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Taipei']);
  assert.deepStrictEqual(WB.matchTimezones('东京').map((x) => x[0]), ['Asia/Tokyo']);
  assert.strictEqual(WB.matchTimezones('').length, 18);
});

t('followerTrend 各 range 数值（estimate.js followerTrend）', () => {
  const followDaily = {};
  for (let i = 0; i < 40; i++) {
    const d = new Date(Date.parse('2026-11-08T00:00:00Z') + i * D).toISOString().slice(0, 10);
    followDaily[d] = { fol: 10 + (i % 5), unfol: 2, folV: 5, unfolV: 1 };
  }
  const acct = {
    followDaily,
    recentFollows: { '2026-12-18': { fol: 3, unfol: 1 } },
    followerSnapshots: { '2026-12-18': { followers: 12345, verifiedFollowers: 500, openFollowers: 12340, openVerified: 498 } },
    followerTrace: [
      { ts: now - 5 * H, followers: 12340, verifiedFollowers: 498 },
      { ts: now, followers: 12345, verifiedFollowers: 500 },
    ],
  };
  const pick = (r) => {
    const x = FT.followerTrend(JSON.parse(JSON.stringify(acct)), r, now, 'Asia/Shanghai');
    return [x.from, x.to, x.coveredDays, x.totalFollow, x.totalUnfollow, x.net, x.netV, x.prevNet, x.series.length];
  };
  assert.deepStrictEqual(pick(7), ['2026-12-12', '2026-12-18', 7, 77, 13, 64, 24, 71, 7]);
  assert.deepStrictEqual(pick(30), ['2026-11-19', '2026-12-18', 30, 353, 59, 294, 116, null, 30]);
  assert.deepStrictEqual(pick(90), ['2026-09-20', '2026-12-18', 41, 483, 81, 402, 160, null, 90]);
  assert.strictEqual(FT.followerTrend(null, 30, now, 'UTC').hasData, false);
});

t('exposure-advice sample sources/signature 与 due 边界（exposure-advice.js）', () => {
  const noon = Date.parse('2026-12-18T12:00:00Z');
  const dailyRows = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(noon - (13 - i) * D).toISOString().slice(0, 10);
    return { date: d, imp: 100000 + i * 1000, impV: 60000 + i * 500, share: 0.6 };
  });
  const posts = Array.from({ length: 20 }, (_, i) => ({
    id: String(i), kind: i % 5 ? 'post' : 'article', title: '标题' + i,
    text: '正文内容 post ' + i + ' 关于 AI 工具工作流的经验分享',
    impressions: 5000 + 1000 * i, views: 5000 + 1000 * i,
    likes: 50 * i, follows: 5 * i, bookmarks: 10 * i, engagements: 100 * i,
    createdAt: noon - (i % 13) * D - 12 * H,
  }));
  const s = WB.exposureAdviceSample(posts, dailyRows, { now: noon, from: dailyRows[7].date, lang: 'zh' });
  assert.deepStrictEqual(s.sources.map((p) => p.id),
    ['15', '19', '18', '17', '16', '14', '6', '5', '4', '3']); // 原版 sample 同序
  assert.strictEqual(s.signature, '-832803940'); // 原版 data hash 同值
  const entry = { revision: 2, from: '2026-12-12', lang: 'zh', cards: [], updatedAt: now - 6 * H, signature: 'sig1' };
  const ctx = { from: '2026-12-12', lang: 'zh' };
  assert.strictEqual(WB.exposureAdviceDue(entry, 'sig2', now, ctx), true); // 6h + signature 变
  assert.strictEqual(WB.exposureAdviceDue(entry, 'sig1', now, ctx), false);
  assert.strictEqual(WB.exposureAdviceDue({ ...entry, updatedAt: now - 3 * H }, 'sig2', now, ctx), false);
  assert.strictEqual(WB.exposureAdviceDue({ ...entry, updatedAt: now - 24 * H }, 'sig1', now, ctx), true);
});

t('trend 重读 15/30/60 分钟门（radar-trend.js refreshReason）', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({
    id: String(i), text: 'AI tools workflow post ' + i, views: 10000 - i * 100,
    likes: 100, retweets: 10, replies: 5, bookmarks: 20, authorHandle: 'u' + i, createdAt: now - H,
  }));
  const snap = items.map((x) => ({ id: x.id, views: x.views, eng: 135 }));
  assert.strictEqual(WB.trendShouldReread(snap, items, now - 20 * 60000, now, false), false);
  assert.strictEqual(WB.trendShouldReread(snap, items.map((x, i) => (i ? x : { ...x, views: x.views * 1.2 })), now - 40 * 60000, now, false), true);
  assert.strictEqual(WB.trendShouldReread(snap, items.map((x, i) => (i ? x : { ...x, views: x.views + 1 })), now - 70 * 60000, now, false), true);
  assert.strictEqual(WB.trendShouldReread(snap, items.slice(0, 5), now - 70 * 60000, now, false), false); // 样本<8
  assert.strictEqual(WB.trendShouldReread(null, items, 0, now, false), true); // 首次
});

t('scoreTweet/weightedChars/tokenize 数值（radar.js/copilot.js）', () => {
  assert.deepStrictEqual(
    INS.scoreTweet({ views: 10000, likes: 100, retweets: 10, replies: 5, bookmarks: 20, createdAt: now - 2 * H }, now),
    { velocity: 5000, engRate: 0.0115, ageHours: 2, score: 21 });
  assert.strictEqual(SC.countXWeightedChars('你好世界 https://example.com/path 😀🇨🇳'), 37);
  assert.strictEqual(WB.weightedChars('你好世界 https://example.com/path 😀🇨🇳'), 37);
  assert.deepStrictEqual(WB.tokenizeWords('AI tools for creators, AI workflow automation'),
    ['ai', 'tools', 'creators', 'workflow', 'automation']); // topicWords keys 同序
  assert.deepStrictEqual([...WB.tokenizeNgrams('人工智能大模型')].sort(),
    ['人工', '人工智', '大模', '大模型', '工智', '工智能', '智能', '智能大', '模型', '能大', '能大模'].sort());
});

t('benchmarks top 与 parseOcrLines（benchmarks.js/parse.js）', () => {
  const bmPosts = Array.from({ length: 15 }, (_, i) => ({
    id: String(i), text: 'post number ' + i + ' about AI tools and workflow tips',
    views: 1000 * (i + 1), likes: 10 * i, retweets: i, replies: 2 * i,
    createdAt: now - i * D, authorHandle: 'alice', media: i % 3 ? 'image' : 'none',
  }));
  const top = BM.getBenchmarkTopPosts({ handle: 'alice', posts: bmPosts }, { now });
  assert.strictEqual(top.totalCount, 8); // 7 天窗含恰 7 天前
  assert.deepStrictEqual(top.top.map((p) => p.id), ['7', '6', '5', '4', '3']);
  assert.strictEqual(top.summary, '5 篇里 3 篇带图或视频 · 平均 46 字');
  const ocr = SY.parseRewardsLines(['Next payout', 'Dec 18, 2026', '$120.50', 'Payout history', 'Dec 4, 2026', '$110.00', 'Nov 20, 2026', '$100.00']);
  assert.strictEqual(ocr.status, 'enrolled');
  assert.strictEqual(ocr.nextPayoutDate, '2026-12-18');
  assert.deepStrictEqual(ocr.payouts, [{ date: '2026-11-20', amount: 110 }]); // 原版同口径
});

console.log('round31 b core:', n, 'passed');
