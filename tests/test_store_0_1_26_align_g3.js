/* XGuru 商店版 0.1.26 对齐第3组：分享/Grok/解析适配
 * 原版 0.1.26_0 对照 0.1.24_0：
 *  share.js -> share-poster.js + ai-sprite-front.js composer 候选
 *  grok-image.js structured draft -> ai-sprite-core.js（页面 DOM 读取无通道不移植）
 *  core/copilot.js -> reply-review.js parseTweetDetailJson + ai-sprite-core 分类
 *  core/radar.js -> inject.js pickTweet/pickUser
 *  page/net-tap.js -> inject.js captureCreatedTweet/TweetDetail fallback（CreateTweet 发送无通道）
 *  background grok-cancel -> background.js Grok 文本任务注册表（无原生标签页/生图）
 *  telemetry/errors.js -> 只对齐 shape 分类枚举，不移植遥测
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}
function load(p) {
  const g = { console, setTimeout, clearTimeout };
  g.window = g; g.globalThis = g;
  vm.runInNewContext(read(p), g);
  return g.XAM;
}

const Sprite = load('src/ai-sprite-core.js').aiSpriteCore;
const Share = load('src/share-poster.js').SharePoster;
const R = require(path.join(root, 'src/reply-review-core.js'));

t('1 isIncompleteStructuredDraft（grok-image 0.1.26 原口径）', () => {
  assert.strictEqual(Sprite.isIncompleteStructuredDraft(''), true);
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: only reason'), true);
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: r\nANGLE: a\n```text\nhi'), true, '未闭合围栏');
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: r\nANGLE: a\n```text\nhi\n```\nANGLE: b'), true, '末行 ANGLE');
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: r\nANGLE: a\nANGLE: b'), true, '只有标题无正文');
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: r\n方向：甲\n正文来了'), false);
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('WHY: r\nANGLE: a\n```text\nhi\n```'), false);
  assert.strictEqual(Sprite.isIncompleteStructuredDraft('普通草稿'), false);
});

t('2 describeDraftParseFailure shape 枚举（copilot+telemetry errors 0.1.26）', () => {
  assert.deepStrictEqual({ ...Sprite.describeDraftParseFailure('') },
    { rawLen: 0, angleCount: 0, fenceCount: 0, shape: 'empty' });
  assert.strictEqual(Sprite.describeDraftParseFailure('WHY: x').shape, 'why_only');
  assert.strictEqual(Sprite.describeDraftParseFailure('WHY: x\nANGLE: a\n```\n```').shape, 'empty_fences');
  assert.strictEqual(Sprite.describeDraftParseFailure('WHY: x\n角度：甲').shape, 'empty_angles');
  assert.strictEqual(Sprite.describeDraftParseFailure('x'.repeat(12001)).shape, 'too_long');
  assert.strictEqual(Sprite.describeDraftParseFailure('hello').shape, 'other');
  assert.strictEqual(Sprite.MAX_DRAFT_LEN, 12000);
  const d = Sprite.describeDraftParseFailure('WHY: x\nANGLE: a\n```text\nhi\n```\nANGLE: b\n```text\nyo\n```');
  assert.strictEqual(d.angleCount, 2); assert.strictEqual(d.fenceCount, 4);
  // 无遥测：分类只进本地 console.debug，不发网络
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes('describeDraftParseFailure(res.text)'));
  assert.ok(front.includes('isIncompleteStructuredDraft(res.text)'));
});

t('3 share 主页自动预填 @handle 判定（share.js 0.1.26）', () => {
  assert.strictEqual(Share.profilePageHandle('/lostindream'), 'lostindream');
  assert.strictEqual(Share.profilePageHandle('/lostindream/with_replies'), 'lostindream');
  assert.strictEqual(Share.profilePageHandle('/home'), '');
  assert.strictEqual(Share.profilePageHandle('/grok'), '');
  assert.strictEqual(Share.profilePageHandle('/lostindream/status'), '');
  assert.strictEqual(Share.profilePageHandle('/i/web/status/123'), '');
  const ed = { tagName: 'TEXTAREA', value: '@LostInDream', closest: () => null };
  assert.strictEqual(Share.isAutoPrefilledProfileMention(ed, 'lostindream'), true);
  assert.strictEqual(Share.isAutoPrefilledProfileMention(
    { tagName: 'TEXTAREA', value: '@lostindream 你好', closest: () => null }, 'lostindream'), false);
  assert.strictEqual(Share.isEditableTextControl({ disabled: true }), false);
  assert.strictEqual(Share.isEditableTextControl({ readOnly: true }), false);
  assert.strictEqual(Share.isEditableTextControl({ getAttribute: () => 'true' }), false);
  assert.strictEqual(Share.isEditableTextControl({ getAttribute: () => null }), true);
  const sp = read('src/share-poster.js');
  for (const k of ['RESERVED_X_PATHS', 'clearAutoPrefilledMention', 'setNativeInputValue',
    'deleteContentBackward', '[role="dialog"] textarea', 'img[src^="blob:"]',
    "node.closest('article, [role=\"article\"]')"]) assert.ok(sp.includes(k), k);
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes('isEditableTextControl(node)'), 'front 候选可编辑守卫');
  assert.ok(front.includes('[role="dialog"] textarea'), 'front dialog textarea');
});

t('4 inject radar 解析适配（details/camel/article/note/media2/counts）', () => {
  const inj = read('src/inject.js');
  for (const k of ['function verifiedOf', 'isBlueVerified', 'verification.is_blue_verified',
    'function noteTextOf', 'noteTweetResults', 'function articleTitleOf', 'articleResults',
    'previewText', 'details.full_text', 'media_entities2', 'mediaEntities2', 'mediaUrlHttps',
    'favoriteCount', 'retweetCount', 'replyCount', 'bookmarkCount',
    'relationshipCounts', 'followersCount', 'reply_to_results', 'replyToUserResults',
    'quotedStatusResult', 'created_at_ms', '"fullText"', '"noteTweet"', '"screenName"']) {
    assert.ok(inj.includes(k), k);
  }
});

t('5 inject net-tap：TweetDetail fallback qid + CreateTweet 捕获解析', () => {
  const inj = read('src/inject.js');
  assert.ok(inj.includes("XWEB_TWEET_DETAIL_FALLBACK_QID = 'BBt3ZTZB8LH3-r6YDVanKQ'"), '原版 qid 原值');
  for (const k of ['buildXWebTweetDetailFallbackSpec', 'focalTweetId: tid', 'rankingMode: null',
    'referrer: null', 'withFocalTweet: true', '__xamTweetDetailFallbackSpec',
    'fallbackSpec.url', 'rateRemaining']) assert.ok(inj.includes(k), k);
  // fallback 行为：抽函数切片 + buildXWebRelayVars 依赖在沙箱验证
  const i = inj.indexOf('const XWEB_NOTIF_RELAY_PV');
  const j = inj.indexOf('window.__xamTweetDetailFallbackSpec', i);
  const ctx = { console, URL, window: { __INITIAL_DATA__: {} }, performance: undefined, location: { origin: 'https://x.com' } };
  ctx.window.__INITIAL_DATA__ = {};
  vm.createContext(ctx);
  vm.runInContext(
    'const XWEB_NOTIF_FALLBACK_QID = "Lu7I7W0FSFPr8MqWOh7ywg";' +
    'const XWEB_TWEET_DETAIL_FALLBACK_QID = "BBt3ZTZB8LH3-r6YDVanKQ";' +
    inj.slice(i, j) + '\n;this.__spec = buildXWebTweetDetailFallbackSpec;', ctx);
  const spec = ctx.__spec('12345', 'cur1', {});
  assert.ok(spec && spec.url.startsWith('https://api.x.com/graphql/BBt3ZTZB8LH3-r6YDVanKQ/TweetDetail?variables='));
  const vars = JSON.parse(decodeURIComponent(spec.url.split('variables=')[1]));
  assert.strictEqual(vars.focalTweetId, '12345');
  assert.strictEqual(vars.cursor, 'cur1');
  assert.strictEqual(vars.withFocalTweet, true);
  assert.strictEqual(vars.rankingMode, null);
  assert.strictEqual(vars.__relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider, true);
  assert.strictEqual(ctx.__spec('', '', {}), null);
  // CreateTweet 发送通道咱们不存在（DOM 发布），不新增 API 写通道
  assert.ok(!inj.includes('buildCreateTweetRequest'), '不擅自加 CreateTweet 发送');
  assert.ok(!inj.includes('7Nm6UnAhmwbALpRhsMXltg'), 'CreateTweet fallback qid 未移植（无发送通道）');
});

t('6 reply-review copilot 解析适配 + favorited 穿透归一化', () => {
  const rr = read('src/reply-review.js');
  for (const k of ['function originalPostText', 'entitySet', 'url_entities', 'urlEntities',
    'expandedUrl', 'media_entities2', 'quoted_status_permalink', 'details.created_at_ms',
    'counts.reply_count', 'reply_to_user_results', 'quotedStatusResult', 'conversationIdStr',
    'mediaUrlHttps', 'articleResults', 'noteTweetResults']) assert.ok(rr.includes(k), k);
  const c = R.normalizeComment({
    id: '1', authorHandle: 'alice', text: 'hi', createdAt: 1700000000000,
    favorited: true, quotedStatusId: '99',
    photos: ['https://pbs.twimg.com/media/abc.jpg'],
  });
  assert.strictEqual(c.favorited, true);
  assert.strictEqual(c.quotedStatusId, '99');
  assert.deepStrictEqual(c.photos, ['https://pbs.twimg.com/media/abc.jpg']);
  // collectPostUnrepliedCandidates 去重 favorited 合并（copilot saveNode）
  const col = R.collectPostUnrepliedCandidates({
    postId: '100', myHandle: 'me', maxBatch: 5,
    comments: [
      { id: '101', authorHandle: 'alice', text: 'a longer comment text', createdAt: 1700000000000, parentId: '100', conversationId: '100' },
      { id: '101', authorHandle: 'alice', text: 'short', createdAt: 1700000000000, parentId: '100', conversationId: '100', favorited: true },
    ],
  });
  assert.strictEqual(col.candidates.length, 1);
  assert.strictEqual(col.candidates[0].favorited, true);
  assert.strictEqual(col.candidates[0].text, 'a longer comment text');
});

t('7 background grok-cancel 注册表（第二十三轮原生文本标签页已接/生图通道未接）', () => {
  const bg = read('src/background.js');
  for (const k of ['cancelNativeGrokJob', '_activeGrokJobs', 'xam_grok_cancel',
    "msg.kind === 'image' ? 'image' : 'text'", 'sender.frameId === 0',
    'isXDomainUrl(sender.url)', "reason: 'abort', cancelled: true",
    'setTimeout(r, 2000)', 'cancelled: !!(e && e.cancelled)']) assert.ok(bg.includes(k), k);
  // 生图通道未移植：文本 nativeGrokTextTab 已接（原版 background.js:42-228 文本分支），生图函数不入
  assert.ok(/function nativeGrokTextTab/.test(bg), '文本私密对话原生标签页已接线');
  assert.ok(!/function waitForPicture|function generatedPicture|function readPicture/.test(bg),
    '生图待 Stone 拍板，不移植生图逻辑');
});

t('8 媒体备份未恢复', () => {
  const all = ['src/share-poster.js', 'src/inject.js', 'src/reply-review.js', 'src/background.js'].map(read).join('\n');
  assert.ok(!/media.?backup|媒体备份/i.test(all.replace(/媒体备份未恢复/g, '')), '不恢复媒体备份');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
