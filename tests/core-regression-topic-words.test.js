/* 第十四轮 B 区 core 逻辑对齐商店版 0.1.26：
 * radar.js topicWords/matchRelevance/scoreTweet/discoverCandidates、
 * radar-trend.js topicWords/hasNewTopic、studio.js profile/interestsFor、
 * writing-pack.js instructions、ai-brain.js trackGrok.done、
 * benchmarks.js topPosts/voiceSamples、estimate.js trend7/compareDays/
 * todayPostBreakdown。服务端/Grok 生图/媒体备份/post-markdown 不在本轮。 */
'use strict';
const assert = require('assert');
global.window = global;
require('../src/earnings-tz.js');
const DC = require('../src/earnings-dashboard-core.js');
const W = require('../src/workbench-core.js');
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
const AB = require('../src/ai-brain-core.js');
const E = require('../src/exposure-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const DAY = 86400000;
const now = Date.parse('2026-12-17T12:00:00Z');

t('tokenizeWords 无 hashtag 特例且去重（radar.js topicWords）', () => {
  assert.deepStrictEqual(W.tokenizeWords('#123abc #AI工具 bitcoin bitcoin'),
    ['ai', 'bitcoin', '工具']);
});

t('matchScoreFor 只认正权重、展示词不做包含去重（radar.js matchRelevance）', () => {
  const m = W.matchScoreFor(
    { text: 'ai 工具 智能 助手 教程 分享 crypto' },
    { weights: { ai: 5, '工具': 4, crypto: -100, ghost: 0 }, lang: 'zh' });
  assert.deepStrictEqual(m.hits, ['ai', '工具']);
  assert.strictEqual(m.hitCount, 2);
  assert.strictEqual(m.score, Math.round(9 * 1.4 + 12));
  assert.strictEqual(m.isHigh, true);
});

t('buildRadar 互动计数钳 >=0（radar.js scoreTweet）', () => {
  const r = W.buildRadar([{ id: '1', authorHandle: 'a', text: 'hello world',
    views: 10000, likes: -5, reposts: -3, replies: -2, bookmarks: -1,
    createdAt: now - 3600000 }], now, { profile: { weights: {} }, minViews: 0 });
  assert.strictEqual(r.items[0].engRate, 0);
  assert.strictEqual(r.items[0].score, Math.round(Math.min(10000 / 50000, 1) * 40));
});

t('trendShouldReread 新词只看原文不看译文（radar-trend.js topicWords）', () => {
  const old = Array.from({ length: 8 }, (_, i) => ({
    id: 'o' + i, authorHandle: 'old' + i, text: 'alpha beta gamma',
    views: 100, likes: 1, reposts: 0, replies: 0, bookmarks: 0 }));
  const snap = W.trendSnapshot(old);
  const mk = (field) => old.concat([0, 1, 2].map((i) => Object.assign({
    id: 'n' + i, authorHandle: 'new' + i, text: 'alpha beta gamma',
    views: 100, likes: 1, reposts: 0, replies: 0, bookmarks: 0 }, field)));
  assert.strictEqual(W.trendShouldReread(snap,
    mk({ translatedText: 'quantumleap breakthrough' }), now - 20 * 60000, now, false), false);
  assert.strictEqual(W.trendShouldReread(snap,
    mk({ text: 'quantumleap breakthrough' }), now - 20 * 60000, now, false), true);
});

t('studioInterests 走 ngram 碎片（studio.js interestsFor/profile）', () => {
  let lib = W.normalizeLibrary(null);
  lib = W.recordSignal(lib, { id: '1', type: 'publish', text: '量子计算突破' }, now).lib;
  const interests = W.studioInterests(lib, now);
  assert.ok(interests.length >= 1);
  assert.ok(interests.every((x) => x.length <= 3), interests.join(','));
});

t('studioRank 样本截 200、负信号不作来源、档案词只加一次', () => {
  const longText = 'filler '.repeat(40) + 'quantumleap';
  let lib = W.normalizeLibrary({ profile: { audience: 'bitcoin', tone: 'bitcoin', method: 'bitcoin' } });
  lib = W.recordSignal(lib, { id: '1', type: 'publish', text: longText }, now).lib;
  lib = W.recordSignal(lib, { id: '2', type: 'less', text: 'bitcoin' }, now).lib;
  const ranked = W.studioRank([
    { id: 'a', text: 'quantumleap today' },
    { id: 'b', text: 'bitcoin today' },
  ], lib, [], now);
  const a = ranked.find((x) => x.id === 'a');
  const b = ranked.find((x) => x.id === 'b');
  assert.notStrictEqual(a.why, 'learn'); // 200 字外词不进偏好
  // bitcoin: 档案 +3（只一次）+ less -8 = -5，不作 learn 理由
  assert.strictEqual(b.learnWeight, -5);
  assert.strictEqual(b.termSource, '');
});

t('skillRules 按装配顺序、约束英文渲染（writing-pack.js instructions）', () => {
  const rules = W.skillRules(['concise', 'guide'], []);
  assert.strictEqual(rules[0], W.WRITING_SKILLS.find((s) => s.id === 'concise').rule);
  assert.strictEqual(rules[1], W.WRITING_SKILLS.find((s) => s.id === 'guide').rule);
  let lib = W.normalizeLibrary(null);
  lib = W.skillPackInstall(lib, { title: '包', rules: ['hook', '最多 300 字', '每段最多 2 句', '列出 3 点'] }, [], now).lib;
  const eff = W.effectiveSkillRules(lib);
  assert.ok(eff.includes('At most 300 characters'), eff.join('|'));
  assert.ok(eff.includes('At most 2 sentences per paragraph'));
  assert.ok(eff.includes('3 main points'));
});

t('classifyGrokError 显式 kind 先于 needWarmup 且保留标记（ai-brain.js done）', () => {
  const rate = AB.classifyGrokError({ kind: 'rate_limit', needWarmup: true, error: '404 warmup' });
  assert.strictEqual(rate.code, 'grok_rate_limited');
  assert.strictEqual(rate.needWarmup, true);
  const warm = AB.classifyGrokError({ kind: 'unavailable', needWarmup: true });
  assert.strictEqual(warm.code, 'need_warmup');
  assert.strictEqual(warm.zh, '请先打开 Grok 发一条消息，再回来重试');
  assert.strictEqual(warm.en, 'Send a message in Grok first, then retry here.');
  assert.strictEqual(AB.classifyGrokError({ kind: 'network' }).en,
    'Could not connect to Grok. Check your connection and retry.');
  assert.strictEqual(AB.classifyGrokError({ kind: 'unavailable' }).en,
    'Grok is unavailable. Refresh X and retry.');
});

t('collectCandidates 流速恒重算、排序不用 seen（radar.js discoverCandidates）', () => {
  const st = BC.emptyState();
  st.candidates.push({ handle: 'legacy', hits: 1, seen: 99, maxVelocity: 999999,
    firstSeenAt: now, lastSeenAt: now, updatedAt: now });
  // 冻结 velocity 高但真实流速低、曝光 <10000 → 不入选
  BC.collectCandidates(st, [{ id: '1', authorHandle: 'stale', views: 9000,
    velocity: 999999, createdAt: now - 100 * 3600000 }], 'me', now);
  assert.ok(!st.candidates.some((c) => c.handle === 'stale'));
  // createdAt 缺失按 now：200 曝光 / 0.1h = 2000 流速入选
  BC.collectCandidates(st, [{ id: '2', authorHandle: 'fresh', views: 200 }], 'me', now);
  assert.ok(st.candidates.some((c) => c.handle === 'fresh'));
  // hits 同为 1 时按 maxVelocity 排，legacy seen=99 不抢先
  assert.strictEqual(st.candidates[0].handle, 'legacy'); // maxVelocity 最高仍第一
  const st2 = BC.emptyState();
  st2.candidates.push({ handle: 'legacy', hits: 1, seen: 99, maxVelocity: 10,
    firstSeenAt: now, lastSeenAt: now, updatedAt: now });
  BC.collectCandidates(st2, [{ id: '3', authorHandle: 'fresh', views: 200 }], 'me', now);
  assert.strictEqual(st2.candidates[0].handle, 'fresh');
});

t('benchmark top/voice 认 reposts 回退', () => {
  const bm = { handle: 'alice', posts: [
    { id: '1', text: '这是一条足够长的原创推文用来做声音样本测试啊，继续补充内容让它超过最低字数门槛继续写下去', views: 1000,
      likes: 10, reposts: 90, replies: 0, createdAt: now - 3600000 },
    { id: '2', text: '另一条足够长的原创推文用来做声音样本测试啊，继续补充内容让它超过最低字数门槛继续写下去', views: 1000,
      likes: 10, retweets: 0, replies: 0, createdAt: now - 3600000 },
  ] };
  const top = BC.getBenchmarkTopPosts(bm, { now });
  assert.strictEqual(top.top[0].engRate, 0.1);
  const voice = BC.extractBenchmarkVoiceSamples(bm, { now });
  assert.ok(voice && voice.samples.length >= 1);
});

t('dashboard last7 上期基准走逐小时实测（estimate.js compareDays）', () => {
  const daily = {};
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.parse('2026-12-04T00:00:00Z') + i * DAY).toISOString().slice(0, 10);
    daily[d] = { imp: 1000, impV: 500 };
  }
  // 上期尾日 12-10 前 6 小时逐小时实测 10/h=60，线性比例会给 250
  const backfillHourly = Array.from({ length: 6 }, (_, h) => ({
    ts: Date.parse('2026-12-10T00:00:00Z') + h * 3600000, imp: 10 }));
  const m = DC.dashboard(daily, [], now, null, {}, {
    syncedAt: Date.parse('2026-12-17T06:00:00Z'), backfillHourly });
  assert.strictEqual(m.last7.prevMatchedImp, 6 * 1000 + 60);
  assert.strictEqual(m.last7.prevMatchedImpV, 6 * 500 + 125);
  assert.ok(m.last7.impDeltaPct != null);
});

t('todayBreakdown 快照 open 优先于今日新发（estimate.js todayPostBreakdown）', () => {
  const today = '2026-12-17';
  const posts = [{ id: 'p1', text: 'x', views: 1000,
    createdAt: Date.parse('2026-12-17T08:00:00Z') }];
  const snaps = { [today]: { open: { p1: 400 }, openSource: 'prev',
    openFromAt: Date.parse('2026-12-16T23:00:00Z') } };
  const r = E.todayBreakdown(posts, snaps, today, 0);
  assert.strictEqual(r.items[0].base, 400);
  assert.strictEqual(r.items[0].delta, 600);
});

console.log(`round14 B core: ${n} tests ok`);
