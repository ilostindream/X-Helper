/* 对齐 XGuru 0.1.46 src/store/notification-parent/resurface-rules.js：照搬，XP→XAM、tz 改咱们 earnings-tz；免费纯客户端。 */
// Store build, free. One state per account. Only the caller resolves ownership and publication.
(function (root) {
  'use strict';
  const tz = root.XAM?.tz || require('../../earnings-tz.js');
  const WEEK = 7 * 86400000;
  const HOUR = 3600000;
  const MAX_EVENTS = 3000;
  const MAX_LEDGER = 5000; // 第三十一轮 C：quoted/shown 此前只增不减，transact 每轮整表拷贝+JSON 对比随账本线性变慢；封顶保留最近入账（偏离原版无上限）
  const weights = new Map([['like',1], ['repost',3], ['reply',4], ['quote',5]]);
  const validId = id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id);
  const recent = (at, now) => Number.isSafeInteger(at) && at > now - WEEK && at <= now;
  const blocked = (state, id) => !!state?.quoted?.[id];

  function mergeEvents(state, events, now) {
    const unique = new Map();
    for (const e of events) {
      if (!recent(e?.at, now) || !validId(e.postId) || !validId(e.actorId) || !weights.has(e.kind)) continue;
      const {postId, actorId, kind, at} = e;
      if (blocked(state, postId) || state.shown?.[postId]) continue;
      // X can refresh an entire aggregate's timestamp. Keep the first evidence for
      // an actor/action rather than treating a later snapshot as a second day.
      const key = postId + '/' + actorId + '/' + kind;
      if (!unique.has(key) || unique.get(key).at > at) unique.set(key, {postId, actorId, kind, at});
    }
    return [...unique.values()].sort((a,b) => b.at - a.at).slice(0, MAX_EVENTS);
  }

  // 第二十轮 A：存储畸形（events 非数组等）此前 update 抛错、transact 吞掉，
  // 坏状态永不覆盖、老帖提醒永久失效；归一后自愈，口径不变。
  const plain = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  // 账本归一：只认合法 id 的真值键（畸形键/假值不占位），超上限淘汰最旧入账。
  function cleanLedger(v) {
    const src = plain(v), out = {};
    const all = Object.keys(src);
    const keys = (all.length > MAX_LEDGER * 2 ? all.slice(-MAX_LEDGER * 2) : all)
      .filter(k => validId(k) && src[k]);
    for (const k of keys.slice(-MAX_LEDGER)) out[k] = true;
    return out;
  }
  function update(state, patch, now) {
    const {events = [], quotes = []} = plain(patch); // 畸形 patch 不抛错拖死整轮 transact
    const quoted = cleanLedger(state?.quoted);
    // 未来 lastAt（时钟回拨/存储毒化）此前原样保留，pick 的一周门控永久
    // 挡住提醒；未来值作废自愈，同巡检 canPeek 未来脏时间戳口径。
    let lastAt = Number.isSafeInteger(state?.lastAt) && state.lastAt > 0 && state.lastAt <= now ? state.lastAt : 0;
    for (const q of Array.isArray(quotes) ? quotes : []) {
      if (!validId(q?.postId)) continue;
      quoted[q.postId] = true;
      if (validId(q.quoteId)) quoted[q.quoteId] = true;
      if (recent(q.at, now)) lastAt = Math.max(lastAt, q.at);
    }
    const next = {quoted:cleanLedger(quoted), shown:cleanLedger(state?.shown), lastAt};
    next.events = mergeEvents(next, [...(Array.isArray(state?.events) ? state.events : []),
      ...(Array.isArray(events) ? events : [])], now);
    return next;
  }

  function markShown(state, id, now) {
    if (!validId(id) || state?.shown?.[id] || blocked(state, id)) return state;
    const next = update(state, {}, now);
    next.shown[id] = true;
    next.shown = cleanLedger(next.shown);
    next.lastAt = Math.max(next.lastAt, now);
    next.events = next.events.filter(e => e.postId !== id);
    return next;
  }

  function original(post, now) {
    return validId(post?.id) && (post.kind === 'post' || post.kind === 'article') &&
      Number.isSafeInteger(post.createdAt) && post.createdAt > 0 && post.createdAt <= now - WEEK &&
      !post.isReply && !post.inReplyToStatusId && !post.isRetweet && !post.isRepost &&
      !post.quotedStatusId && !post.quoted && !post.hasQuoted && !post.isQuote;
  }

  // 0.1.46：近 48 小时内 ≥4 人、跨度 >6 小时的升温帖也可入选（不必等满 2 天长尾）
  function warmingUp(events, now) {
    const people = new Set();
    let first = Infinity, last = 0;
    for (const {actorId, at} of events) {
      if (at <= now - 48 * HOUR) continue;
      people.add(actorId);
      first = Math.min(first, at);
      last = Math.max(last, at);
    }
    return people.size >= 4 && last - first > 6 * HOUR;
  }

  function rank(post, events, zone, now) {
    const actors = new Map();
    const days = new Set();
    let lastAt = 0;
    for (const {actorId, at, kind} of events) {
      actors.set(actorId, Math.max(actors.get(actorId) || 0, weights.get(kind)));
      days.add(tz.dayKey(at, zone));
      lastAt = Math.max(lastAt, at);
    }
    const longTail = actors.size >= 3 && days.size >= 2;
    const warming = warmingUp(events, now);
    if (!longTail && !warming) return null;
    const score = [...actors.values()].reduce((sum,n) => sum+n, 0);
    return {post, days:days.size, people:actors.size, score, lastAt, warming};
  }

  function pick(state, posts, now, zone = tz.current()) {
    // lastAt 未来毒化不挡提醒（同 update 自愈口径）；posts/events 畸形不抛错
    if (!Array.isArray(state?.events) || !state.events.length || !Array.isArray(posts) ||
        (state.lastAt > now - WEEK && state.lastAt <= now)) return null;
    const byPost = new Map();
    for (const e of state.events) {
      if (!recent(e?.at, now) || !validId(e.postId) || !validId(e.actorId) || !weights.has(e.kind)) continue;
      if (!byPost.has(e.postId)) byPost.set(e.postId, []);
      byPost.get(e.postId).push(e);
    }
    const candidates = [];
    for (const post of posts) {
      const events = byPost.get(post?.id);
      if (!events || events.length < 3 || !original(post, now)) continue;
      if (blocked(state,post.id) || state.shown?.[post.id]) continue;
      const result = rank(post, events, zone, now);
      if (result) candidates.push(result);
    }
    // 升温帖时效优先：旧排序 days 降序使单日升温帖永远输给任意两日长尾帖，
    // warmingUp 入选了也选不中；升温候选排前，其余口径不变。
    return candidates.sort((a,b) => (b.warming - a.warming) || b.days - a.days || b.score - a.score || b.people - a.people ||
      b.lastAt - a.lastAt || a.post.id.localeCompare(b.post.id))[0] || null;
  }

  const api = {update, pick, markShown, blocked};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM.resurfaceRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
