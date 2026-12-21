'use strict';
/**
 * 第三十七轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 90000 例双跑（定点 + 种子随机 fuzz：parse classifyProgress/
 * paywall/premiumRow/icon/articleTitles、estimate payoutWindow/arrival、
 * copilot normalize/idea/topic/blueVerified/replyTargetLabel/perspective/
 * breakdownSeed/voicePerf/cacheKey、radar score/velocity/duration/
 * compact、reply-guard norm/collectPost/collectUnreplied/sort/peek、
 * store mergeOverview/followerSnapshot/Trace、tz 全函数、studio
 * profileText/topicPreview、readability sample/space/unsupported、
 * exposure-advice due、panelRoute、draft-photo/benchmarks 既有面）
 * 发现并照原版修 2 处：
 * 1. reply 两收集器不认图内本人回复：同批本人已回复的候选仍被推荐
 *    （原版 reply-guard.js:150-172 ownReplies/replyIndex 把本人非
 *    转帖回复的父帖记为已答，collectPostUnrepliedCandidates:401-408
 *    移入 answered 带 reply 预览，collectUnrepliedCandidates:320-324
 *    排除）；此前只认调用方传的 repliedIds/handledIds。
 * 2. topicPreview 数值强转：views/velocity/engRate/createdAt 字符串
 *    脏值被 Number() 洗成真数值入选题预览（原版 studio.js:111-129
 *    只认 Number.isFinite 的真数字）。
 * 其余差异均为既定口径/形状适配/硬化（ja 文案、photo→image 媒体
 * 类型归一、sanitize 脱敏更严、draftCacheKey 哈希更强、scoreTweet
 * 多 ageHours、buildDiagnosticReport 多 counts、ea.due 无样本时
 * 调用方恒传 sample、null 入参不抛等），不改。以下期望值均由
 * 商店版同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
require('./helpers/i18n.js').loadGlobal();
try { require('../src/earnings-tz.js'); } catch (e) {}
const WB = require('../src/workbench-core.js');
const RR = require('../src/reply-review-core.js');
const SY = require('../src/earnings-sync-core.js');
const DB = require('../src/earnings-dashboard-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000;

t('collectPost 图内本人回复进 answered 不再推荐（reply-guard.js:150）', () => {
  const comments = [
    { id: '5000', authorHandle: 'alice', text: '回复你的帖', createdAt: now - 2 * H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
    { id: '5001', authorHandle: 'bob', text: '还没回的', createdAt: now - 2 * H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
    { id: '6000', authorHandle: 'me', text: '我已回复', createdAt: now - H, inReplyToStatusId: '5000', inReplyToScreenName: 'alice' },
  ];
  const r = RR.collectPostUnrepliedCandidates({ comments, myHandle: 'me', postId: '1000', maxBatch: 10, blacklist: [], repliedIds: [], handledIds: [] });
  assert.deepStrictEqual(r.candidates.map((c) => c.id), ['5001']); // 商店版同 fixture
  assert.deepStrictEqual(r.answered.map((c) => c.id), ['5000']);
  assert.deepStrictEqual(r.answered[0].reply, { id: '6000', text: '我已回复' });
  assert.strictEqual(r.totalUnreplied, 1);
  // 本人转帖不算已答（原版 ownReplies 跳 isRetweet）
  const rt = comments.map((c) => c.id === '6000' ? Object.assign({}, c, { isRetweet: true }) : c);
  const r2 = RR.collectPostUnrepliedCandidates({ comments: rt, myHandle: 'me', postId: '1000', maxBatch: 10, blacklist: [], repliedIds: [], handledIds: [] });
  assert.deepStrictEqual(r2.candidates.map((c) => c.id).sort(), ['5000', '5001']);
});

t('collectCandidates 图内本人回复排除（reply-guard.js:162）', () => {
  const comments = [
    { id: '5000', authorHandle: 'alice', text: '回复你的帖', createdAt: now - 2 * H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
    { id: '6000', authorHandle: 'me', text: '我已回复', createdAt: now - H, inReplyToStatusId: '5000', inReplyToScreenName: 'alice' },
  ];
  const r = RR.collectCandidates({ comments, myHandle: 'me', myPostIds: ['1000'], nowMs: now, windowHours: 24, maxBatch: 10, blacklist: [], handledIds: [] });
  assert.deepStrictEqual(r.candidates.map((c) => c.id), []); // 商店版同 fixture
  assert.strictEqual(r.totalUnreplied, 0);
});

t('topicPreview 数值只认真数字，字符串脏值不入预览（studio.js:111）', () => {
  const p = WB.topicPreview({ createdAt: String(now), authorName: 'Alice', velocity: '100', views: '123', engRate: '0.05', mediaItems: [{ type: 'photo', url: 'https://x/1.jpg', durationMs: 0 }] });
  assert.strictEqual(p.createdAt, undefined); // 商店版同 fixture
  assert.strictEqual(p.velocity, undefined);
  assert.strictEqual(p.views, undefined);
  assert.strictEqual(p.engRate, undefined);
  assert.strictEqual(p.authorName, 'Alice');
  const q = WB.topicPreview({ createdAt: now, velocity: 100, views: 123, engRate: 0.05 });
  assert.strictEqual(q.createdAt, now);
  assert.strictEqual(q.views, 123);
});

t('classifyProgress 曝光目标自愈锁（parse.js:552）', () => {
  const r = SY.classifyProgress([
    { label: '认证曝光至少 500,000', current: 123456, target: 500 },
    { label: '粉丝至少 500', current: 321, target: 500 },
  ]);
  assert.strictEqual(r.impressions.target, 500000); // 商店版同 fixture
  assert.strictEqual(r.followers.current, 321);
});

t('isInPayoutWindow/detectNewPayoutArrival 锁（estimate.js:946/1036）', () => {
  assert.strictEqual(DB.isInPayoutWindow('2026-12-18', now, 'Asia/Shanghai'), true);
  assert.strictEqual(DB.detectNewPayoutArrival(
    { payouts: [{ date: '2026-12-04', amount: 80 }] },
    { payouts: [{ date: '2026-12-04', amount: 80 }, { date: '2026-12-18', amount: 85 }] },
    {}, now, 'Asia/Shanghai'), null); // 商店版同 fixture 亦 null（发放窗外/已庆祝口径）
});

t('exposureAdviceDue 6h/24h 门锁（exposure-advice.js:170）', () => {
  const entry = { revision: 2, from: '2026-12-01', lang: 'zh', cards: [], updatedAt: now - H, signature: 'sig1' };
  assert.strictEqual(WB.exposureAdviceDue(entry, 'sig1', now, { from: '2026-12-01', lang: 'zh' }), false);
  assert.strictEqual(WB.exposureAdviceDue(entry, 'sig2', now + 7 * H, { from: '2026-12-01', lang: 'zh' }), true);
  assert.strictEqual(WB.exposureAdviceDue(entry, 'sig1', now + 25 * H, { from: '2026-12-01', lang: 'zh' }), true);
});

console.log('round37 b core:', n, 'passed');
