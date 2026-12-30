/* v1.9.155：评论巡检纯逻辑核心——候选筛选/prompt/响应解析/决策落账。
 * 核心边界：本模块没有任何发送、没有 DOM/网络/存储调用。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const R = require('../src/reply-review-core.js');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };

// ---- exports + UMD ----
for (const f of ['normalizeComment', 'collectCandidates', 'buildDraftPrompt', 'parseDraftResponse', 'applyDecision'])
  eq(typeof R[f], 'function', 'export ' + f);
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/reply-review-core.js'), 'utf8'), sandbox);
eq(typeof sandbox.window.XAM.ReplyReviewCore.collectCandidates, 'function', 'browser UMD export');

// ---- normalizeComment ----
const c1 = R.normalizeComment({ id: '123456789012345678', authorHandle: '@Alice', text: '  你好  世界 ', createdAt: Date.UTC(2026, 11, 12), targetsMe: true });
ok(c1 && c1.author === 'alice', 'normalize handle strips @ and lowercases');
eq(c1.text, '你好 世界', 'normalize collapses whitespace');
eq(R.normalizeComment({ id: '', author: 'a', text: 'x' }), null, 'no id -> null');
eq(R.normalizeComment({ id: '1', author: '', text: 'x' }), null, 'no author -> null');
eq(R.normalizeComment({ id: '1', author: 'a', text: '' }), null, 'no text -> null');
ok(R.normalizeComment({ id: '123456789012345678', author: 'a', text: 'x' }).createdAt > 0, 'snowflake fallback time');

// ---- collectCandidates：@我 + 时间窗 + 黑名单 + 已处理 + 上限 ----
const now = Date.UTC(2026, 11, 12, 12);
const comments = [
  { id: '101', author: 'alice', text: '@me 这条怎么算的？', createdAt: now - 2 * 3600000, targetsMe: true },
  { id: '102', author: 'bob', text: '@me 能展开讲讲吗', createdAt: now - 5 * 3600000, targetsMe: true },
  { id: '103', author: 'spammer', text: '@me 加群领福利', createdAt: now - 1 * 3600000, targetsMe: true },
  { id: '104', author: 'carol', text: '@me 太老的消息', createdAt: now - 48 * 3600000, targetsMe: true },
  { id: '105', author: 'me', text: '@alice 我自己回的', createdAt: now - 1 * 3600000, targetsMe: true },
  { id: '106', author: 'dave', text: '和我无关的评论', createdAt: now - 1 * 3600000 },
  { id: '101', author: 'alice', text: '@me 重复条目', createdAt: now - 2 * 3600000, targetsMe: true },
];
let col = R.collectCandidates({ comments, myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 5, blacklist: [], handledIds: [] });
// spammer 未在黑名单也会入选——风险分类在 AI 阶段做，筛选层只按黑名单/时间窗/已处理过滤
eq(col.candidates.length, 3, '3 eligible incl spammer before blacklist');
eq(col.filteredWindow, 1, 'carol filtered by window');
eq(col.totalUnreplied >= 3, true, 'totalUnreplied at least 3');
ok(col.candidates.every(c => c.author !== 'me'), 'own comment excluded');
ok(!col.candidates.some(c => c.id === '106'), 'non-targeting excluded');
ok(!col.candidates.some(c => c.id === '101' && c.text.includes('重复')), 'dedup by id keeps first');
col = R.collectCandidates({ comments, myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 5, blacklist: ['spammer'], handledIds: ['102'] });
ok(!col.candidates.some(c => c.author === 'spammer'), 'blacklist filters spammer');
eq(col.filteredBlacklist, 1, 'filteredBlacklist count');
ok(!col.candidates.some(c => c.id === '102'), 'handled filters');
eq(col.filteredHandled, 1, 'filteredHandled count');
col = R.collectCandidates({ comments, myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 3 });
eq(col.candidates.length, 3, 'maxBatch cap at 3 (all 3 eligible)');
col = R.collectCandidates({ comments, myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 99 });
eq(col.candidates.length, 3, 'invalid maxBatch falls back to default 5 (only 3 eligible)');
eq(R.collectCandidates({ comments: [], myHandle: 'x' }).candidates.length, 0, 'empty safe');

// ---- buildDraftPrompt ----
const prompt = R.buildDraftPrompt({ myHandle: 'me', persona: '口语化', candidates: col.candidates });
ok(prompt.includes('@me'), 'prompt has handle');
ok(prompt.includes('口语化'), 'prompt has persona');
ok(prompt.includes('"risk"') && prompt.includes('review'), 'prompt asks risk field');
ok(prompt.includes('```json'), 'prompt asks fenced json');
ok(R.DRAFT_SYSTEM.includes('JSON'), 'system prompt set');

// ---- parseDraftResponse：对齐 id、风险归一、缺项 review 兜底 ----
const cands = [{ id: 'a', author: 'alice', text: 'hi' }, { id: 'b', author: 'bob', text: 'yo' }, { id: 'c', author: 'carol', text: 'hey' }];
const raw = '```json\n[{"id":"a","reply":"收到，我看看","risk":"none","riskNote":""},{"id":"b","reply":"别乱发链接","risk":"spam","riskNote":"广告"}]```';
let parsed = R.parseDraftResponse(raw, cands);
eq(parsed.length, 3, 'parse returns all candidates');
// 第十七轮：parseDraftResponse 返回 sortReviewItems 序（reply-guard
// parseBatchReplyResponse），断言按 id 查找不按索引。
const byId = Object.fromEntries(parsed.map((x) => [x.id, x]));
eq(byId.a.draft, '收到，我看看', 'draft matched by id');
eq(byId.a.risk, 'none', 'risk none');
eq(byId.a.suggested, 'reply', 'safe -> suggested reply');
eq(byId.b.risk, 'spam', 'risk spam');
eq(byId.b.suggested, 'skip', 'unsafe -> suggested skip');
eq(byId.c.risk, 'none', 'missing item -> none (round33 B: store parseBatchReplyResponse default)');
eq(byId.c.draft, '', 'missing item -> empty draft');
eq(byId.c.suggested, 'skip', 'missing item -> skip suggestion');
parsed = R.parseDraftResponse('not json at all', cands);
ok(parsed.every(x => x.risk === 'none'), 'malformed response -> all none (round33 B store default)');
eq(R.parseDraftResponse('', []).length, 0, 'empty candidates safe');
// 风险字段大小写/非法值归一
parsed = R.parseDraftResponse(JSON.stringify([{ id: 'a', reply: 'x', risk: 'BOGUS' }]), [cands[0]]);
eq(parsed[0].risk, 'review', 'invalid risk -> review (S3-09 Stone 确认：未知值不猜安全，缺失才 none)');

// ---- applyDecision：不修改入参、去重、拉黑、统计、上限 ----
const st0 = { handledIds: [], blacklist: [], stats: { reply: 0 } };
const st1 = R.applyDecision(st0, { id: 'a', author: 'alice' }, 'reply');
eq(st0.handledIds.length, 0, 'input state not mutated');
eq(st1.handledIds.indexOf('a') >= 0, true, 'handled id added');
eq(st1.stats.reply, 1, 'reply stat ++');
const st2 = R.applyDecision(st1, { id: 'b', author: 'spammer' }, 'block');
ok(st2.blacklist.some(h => h.handle === 'spammer' && h.reason && h.addedAt > 0), 'block -> blacklist 对象（原因/时间）');
eq(st2.stats.block, 1, 'block stat ++');
const st3 = R.applyDecision(st2, { id: 'a', author: 'alice' }, 'ignore');
eq(st3.handledIds.length, 2, 'handled id dedup');
eq(R.applyDecision(st0, null, 'reply').handledIds.length, 0, 'null item safe');
eq(R.applyDecision(st0, { id: 'x' }, 'bogus').handledIds.length, 0, 'invalid decision safe');
const many = Array.from({ length: 600 }, (_, i) => String(i));
const capped = R.applyDecision({ handledIds: many, blacklist: [], stats: {} }, { id: 'last' }, 'skip');
eq(capped.handledIds.length, 400, 'handledIds capped 400');

// ---- 硬边界：核心不得含发送/写操作/DOM 调用 ----
const core = fs.readFileSync(path.join(ROOT, 'src/reply-review-core.js'), 'utf8');
ok(!/fetch\(|sendMessage|chrome\.|document\.|\.click\(|contenteditable|execCommand|XMLHttpRequest/i.test(core), 'core has no send/network/DOM/write ops'); // CreateTweet 仅错误码纯函数命名（0.1.29 对齐），无发送调用
const opt = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');
const seg = opt.slice(opt.indexOf('initReplyReview'), opt.indexOf('initOnboard'));
ok(!/CreateTweet|\.click\(\)|contenteditable|execCommand\('insert/i.test(seg), 'UI logic has no auto-send');

console.log('v1_9_155_reply_review: ' + n + ' pass');
