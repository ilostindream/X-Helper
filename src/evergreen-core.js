/* X-Helper · Evergreen post ranker (bookmark-to-like ratio, zero deps) */
(function (root) {
  'use strict';

  /**
   * Rank posts by long-tail evergreen value.
   * High bookmark/like ratio (>= 0.8) signals "save & revisit" utility posts
   * ideal for fresh-angle remakes and FAQ follow-ups.
   */
  function scorePost(post) {
    const likes = Math.max(0, Number(post && post.likes) || 0);
    const bookmarks = Math.max(0, Number(post && post.bookmarks) || 0);
    const views = Math.max(0, Number(post && post.views) || 0);
    const replies = Math.max(0, Number(post && post.replies) || 0);

    const b2l = likes > 0 ? bookmarks / likes : (bookmarks > 0 ? bookmarks : 0);
    const bRate = views > 0 ? (bookmarks / views) * 1000 : 0; // bookmarks per 1k views

    // Weighted 0..100 score
    const score = Math.min(100, Math.round(
      Math.min(45, b2l * 28) +
      Math.min(35, bRate * 3.5) +
      Math.min(20, Math.log10(Math.max(10, views)) * 4)
    ));

    let tag = 'normal';
    if (bookmarks >= 20 && b2l >= 1.0) tag = 'evergreen_top';
    else if (bookmarks >= 10 && b2l >= 0.7) tag = 'evergreen';
    else if (replies >= 15 && likes < 30) tag = 'debate_seed';

    return {
      score,
      bookmarkToLike: Math.round(b2l * 100) / 100,
      bookmarksPer1kViews: Math.round(bRate * 100) / 100,
      tag,
    };
  }

  function rankEvergreen(posts, limit) {
    const maxN = typeof limit === 'number' && limit > 0 ? limit : 20;
    return (Array.isArray(posts) ? posts : [])
      .map((p) => Object.assign({}, p, { evergreen: scorePost(p) }))
      .sort((a, b) => b.evergreen.score - a.evergreen.score)
      .slice(0, maxN);
  }

  const api = { scorePost, rankEvergreen };
  root.XAM = root.XAM || {};
  root.XAM.evergreenCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
