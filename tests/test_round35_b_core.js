'use strict';
/**
 * 第三十五轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 29000 例双跑（定点 + 种子随机 fuzz：benchmarks 状态机全套
 * add/remove/dismiss/addTrack/sortVoice/stale/fresh/markVoice/saveCard/
 * mergeProfile/ingest/mergeTweets/pack 导出导入/voiceSamples/topPosts、
 * reply-guard normalize/blacklist/inspectThread/sortReview/snowflake、
 * copilot normalize/pickSourceText/draft-photo/sliceKey/topSig/
 * shouldRefresh、radar tier/formatVelocity/compact/duration、estimate
 * rolling90/trend7/sumRange/eta/payoutStats/cycleWindow/currentWindow/
 * compareDays、parse money/date/ocrLines/panelRoute、exposure-advice
 * sample/due/parse、radar-trend parse、log sanitize/append、writing
 * readability/pack、bridge parseXCount、followerTrend）发现并照原版修 2 处：
 * 1. reply normBlacklistEntry name 未 trim（原版 reply-guard.js:98
 *    addToBlacklist String(name).trim().slice(0,64)）。
 * 2. benchmarks removeBenchmark 删不在库 handle 也写墓碑+刷 updatedAt
 *    （原版 benchmarks.js:144-150 无副作用），墓碑会吞掉后续导入的
 *    同名对标包（ensureState 按 addedAt<=墓碑过滤）。
 * 其余差异均为既定口径/形状适配（benchmarks 扁平状态/name 回填 handle/
 * findBenchmark 认 @ 与 URL/styleCard 标签归一/pickNextStale 返回
 * handle 数组、trend7 无 field 默认 impV、formulaSliceKey views/ja 切片、
 * sanitize 脱敏更严、parseSkillText 纯文本入口兼容、rateGateUntil
 * remaining 缺失不闸、mediaItemsOf 丢 alt/w/h），不改。
 * 以下期望值均由商店版同 fixture 实跑得出。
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
const INS = require('../src/insight-core.js');
const BM = global.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000, D = 86400000;

t('normBlacklistEntry name 先 trim 再截 64（reply-guard addToBlacklist）', () => {
  // 商店版同 fixture：addToBlacklist name 'Bob Smith'
  assert.strictEqual(RR.normBlacklistEntry({ handle: '@Bob_1', name: '  Bob Smith  ', reason: 'spam', addedAt: 1000 }).name, 'Bob Smith');
  assert.strictEqual(RR.normBlacklistEntry({ handle: 'bob', name: '  ' + 'x'.repeat(70) }).name, 'x'.repeat(64));
});

t('removeBenchmark 删不在库 handle 无墓碑/不刷 updatedAt（benchmarks removeBenchmark）', () => {
  const st = { list: [{ handle: 'alice', name: 'alice', addedAt: 1, posts: [] }], candidates: [], dismissed: [], tombstones: {}, updatedAt: 5, lastAutoSyncAt: 0 };
  assert.strictEqual(BM.removeBenchmark(st, 'bob'), false); // 商店版同 fixture
  assert.deepStrictEqual(st.tombstones, {});
  assert.strictEqual(st.updatedAt, 5);
  // 后续导入 bob 的对标包不被墓碑吞掉
  const pack = BM.parseBenchmarkPack(BM.exportBenchmarkPack([{ handle: 'bob', name: 'Bob', track: 'custom' }]).code);
  assert.deepStrictEqual(BM.importBenchmarkPack(st, pack, { now: 2000 }).addedHandles, ['bob']);
  // 真删仍写墓碑（gapfill37 既有口径）
  assert.strictEqual(BM.removeBenchmark(st, 'bob'), true);
  assert.ok(st.tombstones.bob > 0);
});

t('benchmarks pack 往返与原版包互认锁（benchmarks export/parseBenchmarkPack）', () => {
  const parsed = BM.parseBenchmarkPack(BM.exportBenchmarkPack([{ handle: 'alice', name: 'Alice', track: 'ai_tools' }]).code);
  assert.deepStrictEqual(parsed.creators.map((x) => x.handle), ['alice']);
  assert.deepStrictEqual(BM.parseBenchmarkPack('hello'), { ok: false, error: 'not_found' }); // 商店版同 fixture
  assert.deepStrictEqual(BM.parseBenchmarkPack(''), { ok: false, error: 'empty' });
});

t('radar tier/formatVelocity/compact/duration 锁（radar.js）', () => {
  assert.strictEqual(INS.classifyVelocity(999), 'sprout'); // 商店版同 fixture
  assert.strictEqual(INS.classifyVelocity(1000), 'surging');
  assert.strictEqual(INS.classifyVelocity(10000), 'viral');
  assert.strictEqual(INS.formatVelocity(341), '341/h');
  assert.strictEqual(INS.formatVelocity(1800), '1.8k/h');
  assert.strictEqual(INS.formatVelocity(128000), '128k/h');
  assert.strictEqual(WB.parseCompactMetricCount('1.2K'), 1200);
  assert.strictEqual(WB.parseCompactMetricCount('12万'), 120000);
  assert.strictEqual(WB.parseCompactMetricCount('1,234'), 1234);
  assert.strictEqual(SC.fmtDurationMs(61000), '01:01');
  assert.strictEqual(SC.fmtDurationMs(3661000), '1:01:01');
  assert.strictEqual(SC.fmtDurationMs(0), '');
});

t('estimate cycleWindow/currentWindow 锁（estimate.js CUTOFF=3/CYCLE=14）', () => {
  assert.deepStrictEqual(DB.cycleWindow('2026-12-18'), { from: '2026-12-02', to: '2026-12-16' }); // 商店版同 fixture
  assert.deepStrictEqual(EC.cycleWindowKeys('2026-12-18'), { from: '2026-12-02', to: '2026-12-16' });
  const w = DB.currentWindow('2026-12-04', '2026-12-18');
  assert.strictEqual(w.payDate, '2027-01-01'); // 商店版同 fixture（步进至窗口未截止）
});

t('inspectThread answered/open/unknown 锁（reply-guard inspectThread）', () => {
  const kids = [{ id: '101', authorHandle: 'alice', inReplyToStatusId: '1000' }];
  assert.strictEqual(RR.inspectThread({ children: kids, replyCount: 1, myHandle: 'me', targetId: '1000' }), 'open'); // 商店版同 fixture
  assert.strictEqual(RR.inspectThread({ children: kids, replyCount: 2, myHandle: 'me', targetId: '1000' }), 'unknown');
  const mine = [{ id: '102', authorHandle: 'me', inReplyToStatusId: '1000' }];
  assert.strictEqual(RR.inspectThread({ children: mine, replyCount: 5, myHandle: 'me', targetId: '1000' }), 'answered');
});

t('copilot normalize/pickSourceText 锁（copilot.js）', () => {
  assert.strictEqual(SC.normalizePersona('  hello  '), 'hello'); // 商店版同 fixture
  assert.strictEqual(SC.pickSourceText({ fullText: 'full', text: 'short' }), 'short'); // 商店版同 fixture：text 优先
  assert.strictEqual(SC.getPostCharLimit(true), 25000);
  assert.strictEqual(SC.getPostCharLimit(false), 280);
});

console.log('round35 b core:', n, 'passed');
