/* X助手 · 解析核（S2-11，2026-12-28）：X 接口双形字段（snake/camel、
 * legacy/core/顶层多源）归一唯一口径。纯函数、无 DOM/存储/请求；
 * MAIN（inject）与 ISOLATED（module-adapter 等）双世界同文件装配，
 * 同 paste-format.js 先例。各模块只吃归一结果，不再自写双形回退；
 * 未迁模块登记见 docs/state-authority.md。公开 bearer 单源也在此
 * （S2-19：轮换只改这一处，消费方读 XAM.Parse.BEARER）。 */
(() => {
  'use strict';
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  if (root.XAM && root.XAM.Parse) return;
  const BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const obj = (v) => (v && typeof v === 'object' ? v : {});
  // first：首个真值（字符串/对象多源回退）；nn：首个非 nullish（计数 0 不被别名覆盖）
  const first = (...vs) => { for (const v of vs) if (v) return v; return undefined; };
  const nn = (...vs) => { for (const v of vs) if (v != null) return v; return undefined; };
  const pick = (o, keys) => { for (const k of keys) if (o && o[k] != null) return o[k]; return undefined; };
  const text = (...vs) => {
    for (const v of vs) {
      if (typeof v !== 'string' && typeof v !== 'number') continue;
      const s = String(v).trim(); if (s) return s;
    }
    return '';
  };
  // ID 只认字符串或安全整数：数值大整数 JSON.parse 后已丢精度，回退会错键
  const id = (...vs) => {
    for (const v of vs) {
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && Number.isSafeInteger(v) && v > 0) return String(v);
    }
    return '';
  };
  // 计数解析：数字/纯数字串；其余 null
  const count = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) { const n = parseInt(v, 10); return Number.isSafeInteger(n) ? n : null; } // 超长串溢出归 null
    return null;
  };
  const countOf = (srcs, keys) => {
    for (const s of srcs) {
      if (!s || typeof s !== 'object') continue;
      for (const k of keys) { const n = count(s[k]); if (n !== null) return Math.max(0, n); }
    }
    return null;
  };

  /* ---- 用户 ---- */
  const userResult = (t) => first(
    t && t.core && t.core.user_results && t.core.user_results.result,
    t && t.core && t.core.userResults && t.core.userResults.result,
    t && t.core && t.core.userResult && t.core.userResult.result,
    t && t.author && t.author.result, t && t.user, t && t.legacy && t.legacy.user) || null;
  const unwrapUserNode = (u) => (u && u.__typename === 'UserWithVisibilityResults' && u.user) ? u.user : u;
  function verifiedOf(u) {
    const l = obj(u && u.legacy);
    return !!first(u && u.is_blue_verified, u && u.isVerifiedAccount,
      u && u.verification && u.verification.is_blue_verified,
      u && u.verification && u.verification.isVerifiedAccount, l.verified);
  }
  // 粉丝数：legacy.followers_count 先于 relationship_counts（inject 口径）
  function followersOf(u) {
    if (!u) return null;
    const l = obj(u.legacy), rc = obj(first(u.relationship_counts, u.relationshipCounts));
    const n = count(nn(l.followers_count, l.followersCount, rc.followers, u.followers_count, u.followersCount));
    return n !== null && n >= 0 ? n : null;
  }
  /* 关系：只信显式布尔，缺失留 null（精简对象不请求关系字段，缺失≠false，
   * v1.9.62 根因）；两字段都缺返回 null 不投递。 */
  function relOf(u) {
    if (!u) return null;
    let f = null, fb = null;
    for (const s of [u.relationship_perspectives, u.relationshipPerspectives, u, u.legacy, u.relationship, u.viewer_relationship, u.super_following]) {
      if (!s || typeof s !== 'object') continue;
      if (f === null && typeof s.following === 'boolean') f = s.following;
      if (fb === null && typeof s.followed_by === 'boolean') fb = s.followed_by;
      else if (fb === null && typeof s.followedBy === 'boolean') fb = s.followedBy;
    }
    return f === null && fb === null ? null : { f, fb, known: true };
  }
  /* 用户归一：默认 core>legacy>顶层（inject 口径）；legacyFirst 时
   * legacy>core（module-adapter/xamUserResult 口径，登记差异不擅自统一）。 */
  function user(u, opts) {
    u = unwrapUserNode(u);
    if (!u || typeof u !== 'object') return null;
    const c = obj(u.core), l = obj(u.legacy), lf = !!(opts && opts.legacyFirst);
    const handle = text(...(lf
      ? [l.screen_name, l.screenName, c.screen_name, c.screenName, u.screen_name, u.screenName]
      : [c.screen_name, c.screenName, l.screen_name, l.screenName, u.screen_name, u.screenName]));
    const name = text(...(lf ? [l.name, c.name, u.name] : [c.name, l.name, u.name]));
    const avatarRaw = first(u.avatar && u.avatar.image_url, u.avatar && u.avatar.imageUrl,
      l.profile_image_url_https, l.profileImageUrlHttps, l.profile_image_url);
    return {
      handle, name,
      uid: id(u.rest_id, u.restId, u.id_str, l.id_str),
      avatar: typeof avatarRaw === 'string' && /^https?:\/\//i.test(avatarRaw) ? avatarRaw : '',
      verified: verifiedOf(u), followers: followersOf(u), rel: relOf(u),
    };
  }

  /* ---- 推文 ---- */
  const unwrapTweet = (t) => (t && t.__typename === 'TweetWithVisibilityResults' && t.tweet) ? t.tweet : t;
  const promoted = (t) => !!(t && (t.promotedMetadata || t.promoted_metadata ||
    (t.legacy && (t.legacy.promotedMetadata || t.legacy.promoted_metadata))));
  const noteText = (t) => first(
    t && t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result && t.note_tweet.note_tweet_results.result.text,
    t && t.noteTweet && t.noteTweet.noteTweetResults && t.noteTweet.noteTweetResults.result && t.noteTweet.noteTweetResults.result.text) || '';
  const articleResult = (t) => first(
    t && t.article && t.article.article_results && t.article.article_results.result,
    t && t.article && t.article.articleResults && t.article.articleResults.result) || null;
  const articleTitle = (t) => {
    const a = articleResult(t);
    return a ? String(first(a.title, a.preview_text, a.previewText) || '').trim() : '';
  };
  // 正文优先级 note > details > legacy > 顶层 fullText/text（article 标题拼接由调用方）
  function tweetText(t) {
    const l = obj(t && t.legacy), d = obj(t && t.details);
    return first(noteText(t), d.full_text, d.fullText, l.full_text, l.fullText,
      t && t.fullText, typeof (t && t.text) === 'string' ? t.text : '') || '';
  }
  const tweetId = (t) => {
    const l = obj(t && t.legacy);
    return id(t && t.rest_id, t && t.restId, t && t.id_str, t && t.id, l.id_str, l.idStr, l.id);
  };
  function viewsOf(t) {
    if (!t || typeof t !== 'object') return null;
    const l = obj(t.legacy);
    for (const v of [t.views && t.views.count, t.view_count, t.views_count, t.impression_count,
      typeof t.views === 'number' || typeof t.views === 'string' ? t.views : null,
      l.ext_views && l.ext_views.count, l.views && l.views.count, l.view_count]) {
      const n = count(v); if (n !== null && n >= 0) return n;
    }
    return null;
  }
  // 计数组：legacy→顶层→metrics/counts 容器多源（字段迁顶层先例 views）
  function countsOf(t) {
    const l = obj(t && t.legacy);
    const srcs = [l, t, t && t.metrics, t && t.tweet_metrics, t && t.counts];
    const v = viewsOf(t);
    const c = {
      like: countOf(srcs, ['favorite_count', 'favoriteCount', 'favourites_count', 'like_count', 'likes']),
      rt: countOf(srcs, ['retweet_count', 'retweetCount', 'retweets', 'repost_count']),
      rep: countOf(srcs, ['reply_count', 'replyCount', 'replies', 'replies_count']),
      quote: countOf(srcs, ['quote_count', 'quoteCount', 'quotes', 'quoteStatusesCount']),
      bm: countOf(srcs, ['bookmark_count', 'bookmarkCount', 'bookmarks']),
      view: typeof v === 'number' ? v : null,
    };
    return Object.values(c).some((x) => x !== null) ? c : null;
  }
  // 创建毫秒：created_at_ms 多源优先，秒级漂移换算；无则 NaN（snowflake 兜底调用方）
  function createdMs(t) {
    const l = obj(t && t.legacy), d = obj(t && t.details);
    let ms = Number(nn(d.created_at_ms, d.createdAtMs, t && t.createdAtMs, l.created_at_ms, l.createdAtMs));
    if (!(Number.isFinite(ms) && ms > 0)) {
      const raw = first(l.created_at, l.createdAt, t && t.created_at, t && t.createdAt);
      ms = typeof raw === 'number' ? raw : Date.parse(raw || '');
    }
    if (ms >= 1e9 && ms < 1e11) ms *= 1000;
    return ms;
  }
  const tweetResult = (o) => first(
    o && o.tweet_results && o.tweet_results.result,
    o && o.tweetResult && o.tweetResult.result,
    o && o.tweetResults && o.tweetResults.result,
    o && o.quoted_status_result && o.quoted_status_result.result,
    o && o.quotedStatusResult && o.quotedStatusResult.result) || null;
  const quotedResult = (t) => first(
    t && t.quoted_status_result && t.quoted_status_result.result,
    t && t.quotedStatusResult && t.quotedStatusResult.result) || null;

  const api = {
    BEARER, first, nn, pick, text, id, count, countOf,
    userResult, unwrapUserNode, verifiedOf, followersOf, relOf, user,
    unwrapTweet, promoted, noteText, articleResult, articleTitle,
    tweetText, tweetId, viewsOf, countsOf, createdMs, quotedResult, tweetResult,
  };
  root.XAM = root.XAM || {};
  root.XAM.Parse = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
