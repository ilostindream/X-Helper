'use strict';
/**
 * 第四十轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 55000 例双跑（定点 + 种子随机 fuzz：store updateRateLimit/
 * mergeArticleTitles/mergeArticleDetails/标题缓存/markPayoutCelebrated/
 * recordFollowerSnapshot/recordFollowerTrace/mergeOverview 涨粉分支/
 * recordPostSnaps，benchmarks trackLabel/addPresetTrack/ingestPassive，
 * radar discoverCandidates，estimate today/range 明细，reply-guard
 * normalize 系列/黑名单条目/calcSnoozeUntil，copilot normalizePersona/
 * Idea/Topic/pickSourceText/草稿图，log sanitize/append，studio
 * profileText）发现并照原版修 3 处：
 * 1. addPresetTrack 已在库预设被跳过，dismissed/candidates 同名残留
 *    不清（原版 benchmarks.js:123-134 对已在库者也走 addBenchmark；
 *    残留 dismissed 会在日后移除对标后继续挡候选发现）。
 * 2. collectCandidates 存量候选同名重复（大小写变体）双份占位
 *    （原版 radar.js:1021-1029 Map 按小写收、后条覆盖前条）。
 * 3. rateGateUntil reset=Infinity 被 num() 归 0（原版 store.js
 *    updateRateLimit 以 Number(resetSec)>0 判定并钳上限：429 闸
 *    30 分钟、非 429 剩余额度≤2 提前闸 20 分钟）。
 * 其余差异均为既定口径/形状适配/硬化（remaining=null 不提前闸、
 * 未知曝光不写快照基准、published 日历日窗口、非法 handle 不入
 * 候选、profileText 缺字段不抛、addPresetTrack null=全部预设、
 * statusIdFromUrl 短 id 不认等），不改。以下期望值均由商店版
 * 同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
require('../src/earnings-tz.js');
require('../src/benchmarks-core.js');
const WB = require('../src/workbench-core.js');
const BM = global.XAM.BenchmarksCore;
const FT = require('../src/follower-trend-core.js');
const SY = require('../src/earnings-sync-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z');

t('addPresetTrack 已在库预设清 dismissed/candidates 残留（benchmarks.js:123）', () => {
  const st = {
    list: [{ handle: 'op7418', addedAt: 1, posts: [] }, { handle: 'dotey', addedAt: 1, posts: [] }],
    candidates: [{ handle: 'dotey' }, { handle: 'someone' }],
    dismissed: ['dotey', 'karpathy'],
  };
  const r = BM.addPresetTrack(st, 'ai_tools', now);
  assert.strictEqual(r.total, 2); // oran_ge + Vista8，商店版同 fixture 返回 2
  assert.deepStrictEqual(r.existing, ['op7418', 'dotey']);
  assert.deepStrictEqual(st.dismissed, ['karpathy']); // 商店版同 fixture
  assert.deepStrictEqual(st.candidates.map((c) => c.handle), ['someone']);
  assert.deepStrictEqual(st.list.map((x) => x.handle),
    ['Vista8', 'oran_ge', 'op7418', 'dotey']); // 商店版同 fixture 顺序
});

t('collectCandidates 存量同名重复后条覆盖前条（radar.js:1021）', () => {
  const st = {
    list: [], dismissed: [],
    candidates: [
      { handle: 'alice', name: 'A1', maxViews: 1, maxVelocity: 1, hitIds: ['a'], hits: 1, updatedAt: now - 3600000 },
      { handle: 'ALICE', name: 'A2', maxViews: 2, maxVelocity: 2, hitIds: ['b'], hits: 1, updatedAt: now - 3600000 },
    ],
  };
  BM.collectCandidates(st, [], 'me', now);
  assert.strictEqual(st.candidates.length, 1); // 商店版同 fixture 只留 ALICE 一条
  assert.strictEqual(st.candidates[0].name, 'A2');
  assert.deepStrictEqual(st.candidates[0].hitIds, ['b']);
});

t('rateGateUntil reset=Infinity 钳上限（store.js updateRateLimit）', () => {
  assert.strictEqual(WB.rateGateUntil(now, 0, 429, Infinity), now + 30 * 60000); // 商店版同 fixture
  assert.strictEqual(WB.rateGateUntil(now, 0, 200, Infinity, 0), now + 20 * 60000);
  assert.strictEqual(WB.rateGateUntil(now, 0, 429, '1e999'), now + 30 * 60000);
  assert.strictEqual(WB.rateGateUntil(now, 0, 429, 0), now + 15 * 60000); // 无 reset 默认不变
  assert.strictEqual(WB.rateGateUntil(now, 0, 200, Infinity, null), 0); // remaining 未知不提前闸（既定口径）
});

t('mergeArticleDetails/applyArticleTitles 文章标题摘录锁（store.js）', () => {
  const posts = [
    { id: 'p0', kind: 'article', articleId: 'a0', title: '', text: '' },
    { id: 'p1', kind: 'post', title: '旧题', text: '正文' },
    { id: 'p3', kind: 'article', articleId: 'a3', title: '旧题', text: '正文',
      articleExcerpt: { kind: 'excerpt', text: '旧摘' } },
  ];
  SY.mergeArticleDetails(posts, {
    titles: { p0: '题0', p3: '题3' },
    excerpts: { p0: { kind: 'excerpt', text: '新摘0' }, p3: { kind: 'preview', text: '新预3' } },
  });
  // 商店版同 fixture：part 非 excerpt 整条跳过，标题也不补
  assert.strictEqual(posts[0].title, '题0');
  assert.strictEqual(posts[0].articleExcerpt.text, '新摘0');
  assert.strictEqual(posts[1].title, '旧题');
  assert.strictEqual(posts[2].title, '旧题');
  assert.strictEqual(posts[2].articleExcerpt.text, '旧摘');
});

t('recordFollowerSnapshot 结转/时区锁（store.js）', () => {
  const acct = {
    followers: 1000, verifiedFollowers: 50,
    followerSnapshots: {
      '2026-12-17': { tz: 'UTC', followers: 900, verifiedFollowers: 40,
        openFollowers: 890, openVerified: 39, openAt: now - 86400000, updatedAt: now - 5 * 3600000 },
    },
  };
  FT.recordFollowerSnapshot(acct, now, 'UTC');
  const snap = acct.followerSnapshots['2026-12-18'];
  assert.strictEqual(snap.openFollowers, 900); // 商店版同 fixture：昨日 last 结转
  assert.strictEqual(snap.openVerified, 40);
  assert.strictEqual(snap.followers, 1000);
});

t('sanitizeDiagData/appendDiagEntry 诊断日志锁（log.js）', () => {
  assert.deepStrictEqual(
    WB.sanitizeDiagData({ a: 1, token: 'x', nested: { body: 'y', ok: 2 }, text: 'hi' }),
    { a: 1, nested: { ok: 2 } }); // 商店版同 fixture
  const out = WB.appendDiagEntry([], { ts: now, level: 'bogus', event: 'ev', data: { count: 3 } }, 2);
  assert.strictEqual(out[0].level, 'info');
  assert.deepStrictEqual(out[0].data, { count: 3 });
});

console.log('round40 b core: ' + n + ' passed');
