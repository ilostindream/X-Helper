'use strict';
/**
 * 第三十六轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 30000 例双跑（定点 + 种子随机 fuzz：estimate 全套/parse
 * overview/content/ocr/radar/copilot draft-photo/ai-brain/tz/update-state/
 * reply-guard/benchmarks 状态机与 top/voice/store follower/exposure-advice/
 * radar-trend/writing-pack/studio/qr/bridge/log）发现并照原版修 2 处：
 * 1. benchmarks getBenchmarkTopPosts 池过滤多排 isReply/isRetweet/未来帖
 *    （原版 benchmarks.js:285-286 只认 createdAt>=cutoff）。
 * 2. parseContent 正文回退链用 ||（原版 parse.js:340-343 按 !=null 逐级
 *    取，details.full_text 空串也命中、不回退 legacy，note 只进
 *    noteExcerpt 不塞 text）。
 * 其余差异均为既定口径/形状适配/硬化（etaDays target<=0、parseDate
 * 有效日期、parseXCount locale 小数逗号、dismissCandidate 认 @、
 * extractDna views 回退、--- 草稿分隔回退、trend7 prevCovered 附加字段、
 * rpmBands/historyFallbackEst 附加字段、update-state 严格数值、
 * parseOverview 秒级时间戳与 avatar 附加字段、batch prompt 定界围栏等），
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
const EC = require('../src/earnings-core.js');
const DB = require('../src/earnings-dashboard-core.js');
const SY = require('../src/earnings-sync-core.js');
const QR = require('../src/qr-core.js');
const BM = global.XAM.BenchmarksCore;
global.XAM.EarningsCore = EC;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000, D = 86400000;

t('getBenchmarkTopPosts 池只认 cutoff，回复/转帖/未来帖不排除（benchmarks.js:285）', () => {
  const bm = { handle: 'alice', posts: [
    { id: '1', text: '普通帖', views: 100, createdAt: now - H },
    { id: '2', text: '回复帖', views: 200, createdAt: now - H, isReply: true },
    { id: '3', text: '转帖', views: 300, createdAt: now - H, isRetweet: true },
    { id: '4', text: '未来帖', views: 400, createdAt: now + D },
    { id: '5', text: '过期帖', views: 500, createdAt: now - 8 * D },
  ] };
  const r = BM.getBenchmarkTopPosts(bm, { now, rangeDays: 7, limit: 5 });
  assert.strictEqual(r.totalCount, 4); // 商店版同 fixture
  assert.deepStrictEqual(r.top.map((p) => p.id), ['4', '3', '2', '1']);
});

t('parseContent 正文回退链 !=null：空 details 不回退 legacy（parse.js:340）', () => {
  const mk = (details, legacy, extra) => ({ data: { viewer_v2: { user_results: { result: {
    core: { screen_name: 'alice' },
    tweets_results: [{ result: Object.assign({
      rest_id: '2000', details, legacy,
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 5000 }],
    }, extra || {}) }],
  } } } } });
  // details.full_text 空串命中 → text 空（商店版同 fixture），不取 legacy
  let posts = SY.parseContent(mk({ created_at_ms: now, full_text: '' }, { full_text: 'legacy text' }));
  assert.strictEqual(posts[0].text, '');
  // details 无 full_text → 回退 legacy（商店版同 fixture）
  posts = SY.parseContent(mk({ created_at_ms: now }, { full_text: 'legacy text' }));
  assert.strictEqual(posts[0].text, 'legacy text');
  // note 只进 noteExcerpt，不塞 text（商店版同 fixture）
  posts = SY.parseContent(mk({ created_at_ms: now, full_text: '' }, { full_text: '' },
    { note_tweet: { note_tweet_results: { result: { text: 'note long text' } } } }));
  assert.strictEqual(posts[0].text, '');
  assert.strictEqual(posts[0].noteExcerpt, 'note long text');
});

t('estimate cycleWindow/currentWindow/computePayoutVariance 锁（estimate.js）', () => {
  assert.deepStrictEqual(DB.cycleWindow('2026-12-18'), { from: '2026-12-02', to: '2026-12-16' });
  assert.strictEqual(DB.currentWindow('2026-12-04', '2026-12-18').payDate, '2027-01-01');
  const daily = {};
  for (let i = 0; i < 60; i++) {
    daily[new Date(now - i * D).toISOString().slice(0, 10)] = { imp: 20000, impV: 8000 };
  }
  const v = DB.computePayoutVariance(daily,
    [{ date: '2026-12-04', amount: 80 }, { date: '2026-11-20', amount: 90 }],
    { date: '2026-12-18', amount: 85 }, null);
  assert.strictEqual(v.source, 'recomputed'); // 商店版同 fixture
  assert.strictEqual(v.covered, 14);
});

t('radar-trend parseReading/trendShouldReread 锁（radar-trend.js）', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({
    id: String(6000 + i), authorHandle: 'alice', text: 'AI 工具', views: 10000,
    likes: 10, retweets: 1, replies: 1, bookmarks: 1, createdAt: now - H,
  }));
  const r = WB.parseTrendReading(JSON.stringify({ summary: 'AI 工具话题升温', sources: [1, 2] }), items, 'zh');
  assert.deepStrictEqual(r.ids, ['6000', '6001']); // 商店版同 fixture
  assert.strictEqual(WB.parseTrendReading(JSON.stringify({ summary: 'x', sources: [1] }), items, 'zh'), null);
  assert.strictEqual(WB.trendShouldReread(null, items, 0, now, false), true); // 首次
  assert.strictEqual(WB.trendShouldReread(WB.trendSnapshot(items), items, now - 10 * 60000, now, false), false); // <15 分钟门
});

t('qr encode 与原版矩阵一致锁（content/qr.js）', () => {
  const m = QR.encode('https://example.com');
  assert.ok(Array.isArray(m) && m.length === m[0].length);
  assert.strictEqual(QR.encode('a'.repeat(300)), null); // 超长既有契约
});

t('reply collectCandidates/parseDraftResponse 锁（reply-guard.js）', () => {
  const comments = [
    { id: '5001', authorHandle: 'alice', text: '回复你', createdAt: now - H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
    { id: '5002', authorHandle: 'bob', text: '路过', createdAt: now - H, inReplyToStatusId: '9999', inReplyToScreenName: 'carol' },
  ];
  const u = RR.collectCandidates({ comments, myHandle: 'me', myPostIds: ['1000'], nowMs: now, windowHours: 24, maxBatch: 10, blacklist: [], handledIds: [] });
  assert.deepStrictEqual(u.candidates.map((c) => c.id), ['5001']); // 商店版同 fixture
  const out = RR.parseDraftResponse(JSON.stringify([{ id: '5001', reply: '谢谢分享' }]), u.candidates);
  assert.strictEqual(out[0].risk, 'none'); // 无 risk 默认 none（商店版同 fixture）
  assert.strictEqual(out[0].decision, 'reply');
});

t('copilot normalize/weightedChars 锁（copilot.js）', () => {
  assert.strictEqual(SC.normalizePersona('  hello  '), 'hello');
  assert.strictEqual(SC.countXWeightedChars('hello'), 5);
  assert.strictEqual(SC.getPostCharLimit(true), 25000);
});

console.log('round36 b core:', n, 'passed');
