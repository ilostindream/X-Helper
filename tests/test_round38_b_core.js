'use strict';
/**
 * 第三十八轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮续跑约 48000 例干净适配双跑（parseOverview/Content 字段级、
 * reply inspectThread、exposure-advice sample/due、writing-pack
 * inspect/classified/classifyPrompt、copilot formula slice/refresh/
 * parse、estimate aggregateTodayLive/exposureInsights），另承接本轮
 * 前段 estimate/radar/copilot/benchmarks/reply/parse/tz/update-state
 * 等面探针。发现并照原版修 1 处口径差异：
 * reply handle 合法性：inspectThread 子回复作者只查非空、本人
 * handle 只小写不验合法，非法作者（连字符等）凑齐 replyCount 会
 * 误判 open（证明无本人回复），非法本人 handle 还会建 mention
 * 判定/认图内本人回复。原版 reply-guard.js:150-162 ownReplies、
 * :225 prepareCandidateContext、:298/:358 候选作者、:411-423
 * inspectThread 全程 normalizeHandle（^[A-Za-z0-9_]{1,15}$），
 * 非法即不认本人/不入候选/inspect 归 unknown。
 * 其余差异均为既定口径/形状适配/硬化（parseContent views 缺失
 * null 不冒充 0、parseOverview 空日+仅关注回填返回 null、formula
 * sliceKey 内部 eng/ja 档、shouldRefresh 缺 v 不判 upgrade、
 * parseFormula 内联表头剥离与空结果形状、update-state 严格类型、
 * 未来帖丢弃、locale 计数解析等），不改。以下期望值均由商店版
 * 同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
const RR = require('../src/reply-review-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z'), H = 3600000;

t('inspectThread 非法子回复作者归 unknown 不误判 open（reply-guard.js:411）', () => {
  const bad = RR.inspectThread({ myHandle: 'me', targetId: '1000', replyCount: 2, children: [
    { id: '1', authorHandle: 'alice', inReplyToStatusId: '1000' },
    { id: '2', authorHandle: 'bad-handle', inReplyToStatusId: '1000' },
  ] });
  assert.strictEqual(bad, 'unknown'); // 商店版同 fixture {state:'unknown'}
  const ok = RR.inspectThread({ myHandle: 'me', targetId: '1000', replyCount: 2, children: [
    { id: '1', authorHandle: 'alice', inReplyToStatusId: '1000' },
    { id: '2', authorHandle: 'bob', inReplyToStatusId: '1000' },
  ] });
  assert.strictEqual(ok, 'open');
  // 本人 handle 带 @/大小写仍认 answered；非法本人 handle 归 unknown
  assert.strictEqual(RR.inspectThread({ myHandle: '@Me', targetId: '1000', replyCount: 5, children: [
    { id: '3', authorHandle: 'me', inReplyToStatusId: '1000' },
  ] }), 'answered');
  assert.strictEqual(RR.inspectThread({ myHandle: 'bad-handle', targetId: '1000', replyCount: 1, children: [
    { id: '1', authorHandle: 'alice', inReplyToStatusId: '1000' },
  ] }), 'unknown');
});

t('collectCandidates 非法本人 handle 不建 mention/不认图内本人回复（reply-guard.js:225）', () => {
  const mention = RR.collectCandidates({
    comments: [{ id: '5000', authorHandle: 'alice', text: 'hi @bad-handle there', createdAt: now - H }],
    myHandle: 'bad-handle', nowMs: now, windowHours: 12, maxBatch: 10, blacklist: [], handledIds: [],
  });
  assert.deepStrictEqual(mention.candidates, []);
  const own = RR.collectCandidates({
    comments: [
      { id: '5000', authorHandle: 'alice', text: '回复你的帖', createdAt: now - 2 * H, inReplyToStatusId: '1000', inReplyToScreenName: 'me' },
      { id: '6000', authorHandle: 'bad-handle', text: 'x', createdAt: now - H, inReplyToStatusId: '5000' },
    ],
    myHandle: 'bad-handle', myPostIds: ['1000'], nowMs: now, windowHours: 12, maxBatch: 10, blacklist: [], handledIds: [],
  });
  assert.deepStrictEqual(own.candidates.map((c) => c.id), ['5000']);
});

t('collectPostLikeCandidates 非法作者跳过、合法作者保留原大小写（reply-guard.js:298）', () => {
  const r = RR.collectPostLikeCandidates({ postId: '1000', myHandle: 'me', comments: [
    { id: '1', authorHandle: 'bad-handle', inReplyToStatusId: '1000', createdAt: now },
    { id: '2', authorHandle: 'Alice', inReplyToStatusId: '1000', createdAt: now - H },
  ] });
  assert.deepStrictEqual(r.candidates.map((c) => c.id), ['2']);
  assert.strictEqual(r.candidates[0].authorHandle, 'Alice');
});

t('quotedContextBlock 非法本人 handle 不认本人帖（reply-guard.js:150）', () => {
  const s = RR.quotedContextBlock({ handle: 'alice', text: 'hello world' }, { myHandle: 'bad-handle', lang: 'en' });
  assert.ok(s.includes("someone else's post"));
  const mine = RR.quotedContextBlock({ handle: 'alice', text: 'hello world' }, { myHandle: '@Alice', lang: 'en' });
  assert.ok(mine.includes('your own post'));
});

console.log('round38 b core: ' + n + ' passed');
