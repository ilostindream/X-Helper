/* 0.1.29 对齐 round2 part1：巡检 All+Mentions 双路 / 批量发送
 * 344/226/88 错误码区分 / inlineReply engagement 包装层 /
 * UserArticlesTweets 流速与 UserRepliesTimeline 已回复账本等价路径。
 * 原版出处：src/content/main.js runReplyGuardScan/executeBatchReplySend、
 * src/page/net-tap.js RG_FETCH/extractCreateTweetRateLimitCode、
 * src/core/copilot.js findReplyButtonById/unwrapActionBtn。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const R = require('../src/reply-review-core.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('双路合并去重：同 id 取较长文本、sources 并集、字段补齐', () => {
  const merged = R.mergePatrolComments([
    [{ id: '1', text: '短', authorHandle: 'a', sources: ['All'] },
     { id: '2', text: 'only all', authorHandle: 'b', sources: ['All'] }],
    [{ id: '1', text: '更长的全文版本', authorHandle: 'a', parentText: '原帖', sources: ['Mentions'] }],
    [{ id: '1', text: '短', authorHandle: 'a', sources: ['passive'] }],
  ]);
  assert.strictEqual(merged.length, 2);
  const one = merged.find((c) => c.id === '1');
  assert.strictEqual(one.text, '更长的全文版本');
  assert.strictEqual(one.parentText, '原帖');
  assert.deepStrictEqual(one.sources, ['All', 'Mentions', 'passive']);
});

ok('collectCandidates 来源标记穿过归一化且去重并集', () => {
  const now = Date.now();
  const col = R.collectCandidates({
    myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 10,
    comments: [
      { id: '10', authorHandle: 'a', text: '@me hi', createdAt: now - 1000, sources: ['All'] },
      { id: '10', authorHandle: 'a', text: '@me hi there longer', createdAt: now - 1000, sources: ['Mentions'] },
    ],
  });
  assert.strictEqual(col.candidates.length, 1);
  assert.deepStrictEqual(col.candidates[0].sources, ['All', 'Mentions']);
});

ok('限流落账口径：429 reset 钳 [now+60s, now+30min]，无 reset +15min', () => {
  const now = 1700000000000;
  assert.strictEqual(R.patrolRateLimitUntil({ status: 429 }, now), now + 15 * 60000);
  assert.strictEqual(R.patrolRateLimitUntil({ status: 429, rateReset: now / 1000 + 10 }, now), now + 60000);
  assert.strictEqual(R.patrolRateLimitUntil({ status: 429, rateReset: now / 1000 + 7200 }, now), now + 30 * 60000);
  assert.strictEqual(R.patrolRateLimitUntil({ status: 200, rateRemaining: 5 }, now), 0);
});

ok('错误码提取：errors.code / extensions.code / 文案兜底（net-tap 照搬）', () => {
  assert.strictEqual(R.extractCreateTweetLimitCode(JSON.stringify({ errors: [{ code: 344, message: 'x' }] })), 344);
  assert.strictEqual(R.extractCreateTweetLimitCode({ errors: [{ extensions: { code: 226 }, message: 'x' }] }), 226);
  assert.strictEqual(R.extractCreateTweetLimitCode([{ code: 88 }]), 88);
  assert.strictEqual(R.extractCreateTweetLimitCode('', 'daily limit for sending tweets (344)'), 344);
  assert.strictEqual(R.extractCreateTweetLimitCode('', 'looks like it might be automated'), 226);
  assert.strictEqual(R.extractCreateTweetLimitCode('', 'Rate limit exceeded'), 88);
  assert.strictEqual(R.extractCreateTweetLimitCode(JSON.stringify({ errors: [{ code: 187, message: 'duplicate' }] })), 0);
});

ok('三档提示文案逐字照原版 main.js executeBatchReplySend', () => {
  assert.strictEqual(R.createTweetLimitNotice(344, 'zh'), 'X 返回发帖上限或写风控 (344)，已安全暂停后续发送，建议先手动回复确认');
  assert.strictEqual(R.createTweetLimitNotice(226, 'zh'), 'X 触发防自动化拦截 (226)，已安全暂停后续发送，建议稍后手动回复');
  assert.strictEqual(R.createTweetLimitNotice(88, 'zh'), '触发 X 发帖限流，已安全暂停后续发送');
  assert.strictEqual(R.createTweetLimitNotice(344, 'en'), 'X returned posting limit / write block (344) — batch send paused safely');
  assert.strictEqual(R.createTweetLimitNotice(226, 'en'), 'X flagged this send as automated (226) — batch send paused safely');
  assert.strictEqual(R.createTweetLimitNotice(0, 'en'), 'Rate limited by X — batch send paused safely');
});

ok('处置口径：都暂停后续；仅 88/429/无码落限流账，344/226 不落', () => {
  assert.deepStrictEqual(R.patrolSendLimitAction(344, 403), { pauseBatch: true, markRateLimited: false });
  assert.deepStrictEqual(R.patrolSendLimitAction(226, 403), { pauseBatch: true, markRateLimited: false });
  assert.deepStrictEqual(R.patrolSendLimitAction(88, 403), { pauseBatch: true, markRateLimited: true });
  assert.deepStrictEqual(R.patrolSendLimitAction(0, 429), { pauseBatch: true, markRateLimited: true });
});

const rr = read('src/reply-review.js');
const inj = read('src/inject.js');
const content = read('src/content.js');

ok('巡检双路接线：All 先抓、未限流才 Mentions、scanFailed=双路全失败', () => {
  const seg = rr.slice(rr.indexOf('async function fetchPatrolDual'), rr.indexOf('function scanErrorText'));
  assert.ok(seg.indexOf("fetchMentions('All')") < seg.indexOf("fetchMentions('Mentions')"), 'All before Mentions');
  assert.ok(seg.includes('scanFailed: !allOk && !mentionsOk'), 'scanFailed original');
  assert.ok(seg.includes("[allOk, allRes, 'All'], [mentionsOk, mentionsRes, 'Mentions']") && seg.includes('parsePatrolBody(res.body, source)'), 'source tags');
  assert.ok(rr.includes('const res = await fetchPatrolDual();'), 'manual+auto use dual');
  assert.ok(!rr.includes('const res = await fetchMentions();'), 'no mentions-only path left');
});

ok('GraphQL 通知体解析：parseTweetDetailJson 节点 + targetsMe 严格判定 + 本人记账', () => {
  const seg = rr.slice(rr.indexOf('function parsePatrolBody'), rr.indexOf('async function fetchPatrolDual'));
  assert.ok(seg.includes('parseTweetDetailJson(body)'), 'graphql nodes');
  assert.ok(seg.includes('mentionsMe(c.text'), 'targetsMe gate');
  assert.ok(seg.includes('rememberOwnReply(c.parentId'), 'own reply ledger');
});

ok('inject 捕获 CreateTweet 错误透传 limitCode（DOM 发送拿码通道）', () => {
  assert.ok(inj.includes('function extractCreateTweetLimitCode'), 'extractor copied');
  assert.ok(inj.includes("type: 'create-tweet-error'"), 'postMessage passthrough');
  assert.ok(rr.includes("ev.data.type === 'create-tweet-error'"), 'reply-review listens');
  assert.ok(rr.includes("finish('limit:' + hit.code)"), 'inlineSend races limit');
  const batch = rr.slice(rr.indexOf('async function sendBatch'), rr.indexOf('function spriteUrl'));
  assert.ok(batch.includes("ok.indexOf('limit:') === 0") && batch.includes('applySendLimit'), 'batch pauses on limit');
});

ok('inlineReply 按钮定位兼容 engagement 包装层（unwrap+引用卡守卫）', () => {
  const seg = content.slice(content.indexOf('function inlineReply('), content.indexOf('window.XAM.replyReview.inlineReply'));
  assert.ok(seg.includes('findTweetActionButtons(art).replyBtn'), 'uses aligned finder');
  assert.ok(!seg.includes("art.querySelector('[data-testid=\"reply\"]')"), 'no testid-only lookup');
  assert.ok(content.includes("'[data-testid=\"reply\"], [data-engagement-action=\"reply\"]'"), 'engagement selector present');
  const sprite = read('src/ai-sprite-front.js');
  assert.ok(sprite.includes("'[data-testid=\"reply\"], [data-engagement-action=\"reply\"]'"), 'sprite expand same selector');
});

ok('文章 tab 流速等价路径：通用 walk 覆盖 UserArticlesTweets + 标题兜底正文 + views', () => {
  assert.ok(inj.includes("const API_RE = /(\\/i\\/api\\/(graphql|1\\.1|2)\\/|api\\.x\\.com\\/graphql\\/)/i"), 'generic graphql capture');
  assert.ok(!/SKIP_RE[^;]*(UserArticlesTweets|UserRepliesTimeline)/.test(inj), 'ops not skipped');
  assert.ok(inj.includes('articleTitle'), 'article title fallback text');
  assert.ok(inj.includes('views: viewsOf(t)'), 'views extracted for velocity');
  const manifest = JSON.parse(read('manifest.json'));
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main.js.indexOf('src/inject.js') < main.js.indexOf('src/earnings-tap.js'),
    'earnings articles replay passes inject hook (velocity+ingest)');
});

ok('已回复账本等价路径：被动本人回复 rememberOwnReply 落盘 + load 并集不冲', () => {
  assert.ok(rr.includes('function rememberOwnReply'), 'helper');
  assert.ok(rr.includes('rememberOwnReply(it.parentId'), 'passive ingest (UserRepliesTimeline walk) persists');
  assert.ok(rr.includes('memReplied.forEach'), 'loadState unions in-memory ledger');
  assert.ok(inj.includes('parentId: rep.id'), 'inject carries parentId for own replies');
});

console.log('patrol dual/send-limit round2: ' + pass + ' pass, ' + fail + ' fail');
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
