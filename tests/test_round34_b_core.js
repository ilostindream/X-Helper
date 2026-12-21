'use strict';
/**
 * 第三十四轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 16000 例双跑（定点 + 种子随机 fuzz：estimate topPosts/insights/
 * replyShare/exposureInsights/aggregateTodayLive/todayBreakdown、parse
 * overview/panelRoute/count、radar tokenize/topicWords、copilot extractDna/
 * suggestTemplate/snooze/peek/swapPick/breakdown/adopted/draftPrompt、
 * benchmarks top/voice/pack/formula、reply-guard collect/normalize、
 * exposure-advice sample/parse、radar-trend、log sanitize/append、studio
 * rank、writing-pack）发现并照原版修 2 处：
 * 1. benchmarks parseFormula 未闭合 ** 被全抹、未闭合围栏行进 topics
 *    （原版 copilot.js:3141-3152 cleanFormulaLine 只剥成对 **、lines
 *    滤 /^```/）；内联 [FORMULA] xxx 与 topics≥2 为既有兼容保留。
 * 2. reply normalizeComment 不认 inReplyToScreenName/inReplyToStatusId
 *    回退 parentHandle/parentId（原版 reply-guard.js:252-282
 *    buildCandidateRecord 只认这两字段），原版形状评论进
 *    collectCandidates 会被 targetsMe 判定误滤。
 * 其余差异均为既定口径/误映射/形状适配（sanitize 脱敏更严、replyShare
 * 空值 null、extractDna views 回退、draftPrompt 定界围栏+空行、EI 率
 * 数值型 0.5 vs 原版字符串 "0.50"、parseOverview 多 avatar 字段、
 * styleCard 标签归一、studioRank proof 全量本人帖、pack 品牌前缀等），
 * 不改。以下期望值均由商店版同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
require('../src/benchmarks-core.js');
require('./helpers/i18n.js').loadGlobal();
try { require('../src/earnings-tz.js'); } catch (e) {}
const WB = require('../src/workbench-core.js');
const SC = require('../src/ai-sprite-core.js');
const RR = require('../src/reply-review-core.js');
const DC = require('../src/earnings-dashboard-core.js');
const BM = global.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000, D = 86400000;

t('parseFormula 未闭合 ** 保留、围栏残行不进 topics（copilot.js cleanFormulaLine）', () => {
  const r = BM.parseFormula('- 开头用数字钩子抓人\n- 语气**口语化不端着');
  assert.deepStrictEqual(r.bullets, ['开头用数字钩子抓人', '语气**口语化不端着']); // 商店版同 fixture
  const r2 = BM.parseFormula('[FORMULA]\n- **开头**先抛结论啊\n[TOPICS]\n```\n- 选题方向具体啊');
  assert.deepStrictEqual(r2.bullets, ['开头先抛结论啊']);
  assert.deepStrictEqual(r2.topics, ['选题方向具体啊']); // 商店版同 fixture（``` 不成选题）
});

t('collectCandidates 认 inReplyToScreenName/inReplyToStatusId（reply-guard buildCandidateRecord）', () => {
  const tweets = [
    { id: '2001', authorHandle: 'alice', text: '回复你一下', createdAt: now - H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
    { id: '2002', authorHandle: 'bob', text: '路过看看', createdAt: now - H, inReplyToStatusId: '9999', inReplyToScreenName: 'carol' },
  ];
  const u = RR.collectCandidates({ comments: tweets, myHandle: 'me', myPostIds: ['1000'], nowMs: now, windowHours: 24, maxBatch: 10, blacklist: [], handledIds: [] });
  assert.deepStrictEqual(u.candidates.map((c) => c.id), ['2001']); // 商店版 collectUnrepliedCandidates 同 fixture
  assert.strictEqual(u.totalUnreplied, 1);
  const c = RR.normalizeComment(tweets[0]);
  assert.strictEqual(c.parentHandle, 'me');
  assert.strictEqual(c.parentId, '1000');
});

t('insights traits 文案锁（estimate.js insights）', () => {
  const mk = (text, media, h) => ({ text, media, kind: 'post', hour: h, createdAt: Date.parse('2026-12-17T0' + h + ':00:00Z'), impressions: 10000, views: 10000 });
  const top = [mk('短帖一', 'image', 1), mk('短帖二', 'image', 1), mk('短帖三', 'none', 2), mk('短帖四', 'video', 1)];
  const rest = [mk('这是一条比较长的其余帖子内容啊啊啊', 'none', 5), mk('另一条其余帖子也比较长啊啊啊啊', 'none', 6)];
  assert.deepStrictEqual(WB.topTraits(top, rest, { lang: 'zh' }).map((x) => x.text),
    ['4 篇里 3 篇带图或视频（其余帖子 0%）', '4 篇发在 00:00–03:00', '平均 3 字，比其余帖子短（16 字）']); // 商店版同 fixture
});

t('calcSnoozeUntil 时区次日零点锁（copilot.js + tz.js nextMidnightMs）', () => {
  assert.strictEqual(SC.calcSnoozeUntil('2h', now, 'Asia/Shanghai'), 1797573600000);
  assert.strictEqual(SC.calcSnoozeUntil('today', now, 'Asia/Shanghai'), 1797609600000);
  assert.strictEqual(SC.calcSnoozeUntil('today', now, 'America/New_York'), 1797580800000);
});

t('aggregateTodayLive UTC 昨日同期基准锁（estimate.js matchedBaseline）', () => {
  const meta = { recent: { '2026-12-18': 19434, '2026-12-17': 12530 },
    recentHourly: { '2026-12-18': [1817, 4853, 4506, 129, 3669].map((imp, i) => ({ ts: Date.parse('2026-12-18T00:00:00Z') + i * H, imp })) },
    backfillHourly: [], todayTrace: {}, syncedAt: now };
  const r = DC.aggregateTodayLive(meta, { '2026-12-17': { imp: 12530, impV: 0 } }, now, 'UTC');
  assert.strictEqual(r.today.total, 19434);
  assert.strictEqual(r.today.prevTotal, 2088); // 商店版同 fixture（12530×4/24 四舍五入）
  assert.strictEqual(r.today.source, 'hourly');
  assert.strictEqual(r.today.asOf, now);
});

t('swapPick 三档回退锁（copilot.js pickNextPeekCandidate）', () => {
  const items = [
    { id: '1', views: 500, velocity: 100, kind: 'post' },
    { id: '2', views: 90000, velocity: 5000, kind: 'post', isHighMatch: true },
    { id: '3', views: 80000, velocity: 4000, kind: 'reply', isReply: true },
  ];
  // 达标未见优先（2），跳过 2 后 anyTier 回退到未见的 1（回复 3 永不入选）
  assert.strictEqual(WB.swapPick(items, { seenIds: [] }, {}, [], now).id, '2');
  assert.strictEqual(WB.swapPick(items, { seenIds: [] }, {}, ['2'], now).id, '1');
  assert.strictEqual(WB.swapPick(items, { seenIds: ['1', '2'] }, {}, [], now).id, '2'); // 全见过回退最高分
});

console.log('round34 b core:', n, 'passed');
