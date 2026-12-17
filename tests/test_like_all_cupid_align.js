/* 一键全部点赞/巡检对齐 XGuru 商店版 0.1.26（第2组）：
 * post-reply-all 丘比特舞台 + main.js paginate/cancel/requestTweetLike
 * + net-tap like-send/FavoriteTweet fallback 的咱们映射回归。 */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const rr = fs.readFileSync(path.join(root, 'src/reply-review.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/reply-review.css'), 'utf8');
const inj = fs.readFileSync(path.join(root, 'src/inject.js'), 'utf8');
const i18n = fs.readFileSync(path.join(root, 'src/i18n-core.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const R = require(path.join(root, 'src/reply-review-core.js'));
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

// core: collectPostLikeCandidates（原版口径）
t('MAX_LIKE_BATCH=30', R.MAX_LIKE_BATCH === 30);
const col = R.collectPostLikeCandidates({
  postId: '1', myHandle: 'me', blacklist: [{ handle: 'bad' }],
  comments: [
    { id: '2', author: 'a', inReplyToStatusId: '1', createdAt: 2 },
    { id: '3', author: 'b', inReplyToStatusId: '1', createdAt: 3, favorited: true },
    { id: '4', author: 'bad', inReplyToStatusId: '1', createdAt: 4 },
    { id: '5', author: 'me', inReplyToStatusId: '1', createdAt: 5 },
    { id: '6', author: 'c', conversationId: '9', createdAt: 6 },
    { id: '7', author: 'd', inReplyToStatusId: '2', conversationId: '1', createdAt: 7 },
    { id: '8', author: 'e', inReplyToStatusId: '1', createdAt: 8, isRetweet: true },
  ],
});
t('候选=未赞非黑非本人属本帖', JSON.stringify(col.candidates.map((c) => c.id)) === '["7","2"]');
t('跳过计数', col.skippedLiked === 1 && col.skippedBlacklist === 1 && col.totalEligible === 2);
const many = R.collectPostLikeCandidates({
  postId: '1', myHandle: 'me',
  tweets: Array.from({ length: 40 }, (_, i) => ({ id: String(100 + i), authorHandle: 'u' + i, inReplyToStatusId: '1', createdAt: i })),
});
t('截断 30', many.candidates.length === 30 && many.totalEligible === 40);

// reply-review: 舞台/巡检状态机/接口
for (const k of ['createLikeStage', 'runDomLikeShow', 'findDomLikeTargets', 'isLikeButtonLiked',
  'paginatePostDetail', 'fetchPostCommentNodes', 'requestTweetLike', 'cancelReplyGuardScan',
  'resetPostScopeState', 'finishedWhileClosed', 'draftInFlight', 'patrolScanSeq',
  'MAX_SCROLL_STEPS = 18', "CUPID_ICON_PATH = 'src/assets/like-cupid.webp'",
  'fetchPostComments = fetchPostCommentNodes', "ev.data.type !== 'likeResult'", 'likeTweet = requestTweetLike',
  "rvPost({ type: 'like', reqId, tweetId: tid })", '}, 12000);']) {
  t('rr 含 ' + k, rr.includes(k));
}
t('无 Pro 徽章/授权', !/proUi\.|xguru-pro-corner|· Pro|authorize\(/.test(rr.split('一键全部点赞 · 丘比特舞台')[1] || ''));
t('css 舞台原样', css.includes('.xgpla-stage[data-phase="done"] .xgpla-cupid{animation:xgpla-pant .52s .22s ease-in-out 5}')
  && css.includes('@keyframes xgpla-shout') && css.includes('.xam-reply-all-btn.is-like.is-running'));
t('css 操作条 0.1.26 数值', css.includes('gap:12px;padding:12px 16px 10px'));

// inject: FavoriteTweet 捕获/fallback/like 通道
for (const k of ['capturedFavoriteTweet', 'captureFavoriteTweetOp', 'findResourceFavoriteTweetOp',
  'buildXWebFavoriteTweetFallbackOp', 'buildFavoriteTweetRequest', 'buildXWebRelayVars',
  "XWEB_FAVORITE_TWEET_FALLBACK_QID = 'gWHQmsY1Atd_XuOoMR2v5A'",
  "else if (d.type === 'like') rvFetchLike(d.reqId, d.tweetId);",
  'already favorited', 'no_favorite_tweet_op']) {
  t('inject 含 ' + k, inj.includes(k));
}
// buildFavoriteTweetRequest 功能验证（抽函数体求值）
const fnSrc = inj.match(/function buildFavoriteTweetRequest\(opMeta, tweetId\) \{[\s\S]*?\n  \}/)[0];
const buildReq = eval('(' + fnSrc.replace('function buildFavoriteTweetRequest', 'function') + ')');
const relay = buildReq({ queryId: 'Q1', origin: 'https://api.x.com', prefix: '/graphql', isRelay: true }, '42');
t('relay 请求形', relay.url === 'https://api.x.com/graphql/Q1/FavoriteTweet'
  && relay.payload.variables.tweetId === '42' && relay.payload.variables.engagementRequest === null);
const legacy = buildReq({ queryId: 'Q2', origin: 'https://x.com', prefix: '/i/api/graphql', features: {} }, '42');
t('legacy 请求形', legacy.url === 'https://x.com/i/api/graphql/Q2/FavoriteTweet'
  && legacy.payload.variables.tweet_id === '42');

// 资产 + manifest + i18n
t('cupid 资产在仓', fs.existsSync(path.join(root, 'src/assets/like-cupid.webp'))
  && fs.statSync(path.join(root, 'src/assets/like-cupid.webp')).size === 14962);
t('manifest web_accessible', JSON.stringify(manifest.web_accessible_resources).includes('src/assets/like-cupid.webp'));
for (const k of ['一键全部点赞', '寻找未赞评论…', '终于点赞完了！', '当前帖子评论已全部点赞，暂无可赞新评论。', '点赞超时，请重试']) {
  t('i18n en/ja ' + k, (i18n.split('"' + k + '"').length - 1) >= 2);
}
console.log(`test_like_all_cupid_align: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
