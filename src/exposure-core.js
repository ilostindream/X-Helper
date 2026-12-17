/* 曝光明细 · 纯计算层（原创实现，参考版布局思路，不照抄源码）
 *
 * 只做无 DOM、无网络、无存储的纯函数。输入是被动同步到本机的本人推文归档与每日开盘快照，
 * 输出今日 / 近 7 天的归因明细。数据不足时给空数组与 0 计数，不编数字。
 *   posts:  [{ id, text, kind, views, likes, reposts, replies, bookmarks, createdAt, url }]
 *   snaps:  { 'yyyy-mm-dd': { open:{id:views}, openAt:ms, openFromAt:ms,
 *             openSource:'first'|'prev', last:{id:views}, lastAt:ms } }
 * 暴露在 window.XAM.ExposureCore；Node 下 module.exports（供测试）。
 */
(function (root) {
  'use strict';
  const DAY = 86400000;

  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
  // 用 UTC + 用户时区偏移拼本地日键，避免浏览器时区不确定
  function numOffset(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function keyOf(ms, tzOffsetMin) {
    const n = num(ms);
    if (!n || n > 4102444800000) return ''; // 无效/缺失时间不冒充今天（防历史曝光全算今日新增）
    const off = numOffset(typeof tzOffsetMin === 'function' ? tzOffsetMin(n) : tzOffsetMin) * 60000; // 函数=逐帖偏移，DST 不错日
    const d = new Date(n + off);
    const p = (x) => String(x).padStart(2, '0');
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }
  function tsOf(key) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(key || '')) ? Date.parse(key + 'T00:00:00Z') : NaN;
  }
  function shiftDay(key, delta) {
    const t = tsOf(key);
    return Number.isFinite(t) ? keyOf(t + delta * DAY, 0) : '';
  }

  function kindOf(post) {
    const k = String((post && post.kind) || '').toLowerCase();
    if (k === 'article' || k === 'longform') return 'article';
    if (k === 'reply' || (post && post.isReply)) return 'reply';
    return 'post';
  }
  function countKinds(items) {
    const c = { all: items.length, post: 0, article: 0, reply: 0 };
    items.forEach((x) => { c[kindOf(x.post || x)]++; });
    return c;
  }
  function viewsOf(post) {
    // 未知浏览量保留 null，绝不压成 0：0 基准会把历史累计虚报成今日新增。
    const c = post && post.counts && typeof post.counts === 'object' ? post.counts : null;
    const v = c && c.view != null ? c.view : c && c.views != null ? c.views : (post && post.views);
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) return parseInt(v, 10);
    return null;
  }

  /**
   * 用当前归档更新某一天的快照。首次写 open（开盘基准），之后只更新 last。
   * 归档对象按 id 存 { ts, counts:{view|views}, kind }。
   */
  function dayStartOf(day, tzOffsetMin) {
    const utc = tsOf(day);
    if (!Number.isFinite(utc)) return NaN;
    const offAt = (ms) => numOffset(typeof tzOffsetMin === 'function' ? tzOffsetMin(ms) : tzOffsetMin) * 60000;
    let start = utc - offAt(utc);
    start = utc - offAt(start);
    return start;
  }

  function ensureSnapshot(snaps, postsById, day, now, tzOffsetMin) {
    const t = num(now) || Date.now();
    const out = snaps && typeof snaps === 'object' ? Object.assign({}, snaps) : {};
    const cur = out[day] && typeof out[day] === 'object' ? out[day] : null;
    const prevDay = shiftDay(day, -1);
    const prev = prevDay && out[prevDay] && typeof out[prevDay] === 'object' ? out[prevDay] : null;
    const prevLast = (prev && prev.last) || {};
    const prevOpen = (prev && prev.open) || {};
    // 商店版 core/store.js recordPostSnaps：昨日 last 距今日零点 ≤18h 才结转，
    // 且 lastAt 不得晚于零点；过旧基准不能冒充今日开盘。
    const dayStart = dayStartOf(day, tzOffsetMin);
    const prevLastAt = num(prev && prev.lastAt);
    const canCarry = !!(prev && Number.isFinite(dayStart) && prevLastAt > 0 &&
      prevLastAt <= dayStart && dayStart - prevLastAt <= 18 * 3600000);
    let carried = false;
    const open = {};
    const last = {};
    const ids = Object.keys(postsById || {});
    for (const id of ids) {
      const p = postsById[id];
      if (!p || !p.id || p.kind === 'rt') continue;
      const pts = num(p.ts || p.t); if (pts && pts < t - 31 * 86400000) continue; // 只追踪近31天，防超大归档堵主线程
      const v = viewsOf(p);
      if (v === null) {
        // 未知不写基准；保留已有 open，last 不更新，恢复后以首次已知值作基准
        if (cur && cur.open && Object.prototype.hasOwnProperty.call(cur.open, id)) open[id] = cur.open[id];
        if (cur && cur.last && Object.prototype.hasOwnProperty.call(cur.last, id)) last[id] = cur.last[id];
        continue;
      }
      // 商店版 recordPostSnaps：last 单调不回退，接口回退值不覆盖已见高值。
      const prevSeen = cur && cur.last && Object.prototype.hasOwnProperty.call(cur.last, id)
        ? num(cur.last[id]) : 0;
      last[id] = Math.max(prevSeen, v);
      if (keyOf(pts, tzOffsetMin) === day) open[id] = 0; // 今日新帖基准 0（优先于旧快照，纠正修复前写入的当前值基准）
      else if (cur && cur.open && Object.prototype.hasOwnProperty.call(cur.open, id)) open[id] = cur.open[id];
      else if (canCarry && Object.prototype.hasOwnProperty.call(prevLast, id)) { open[id] = num(prevLast[id]); carried = true; } // 昨日结转：昨日 last 作今日开盘
      else open[id] = v;           // 无昨日记录的老帖：以此刻作基准，不虚构今日新增
    }
    if (cur && cur.open) {
      // 保留已淘汰帖子的旧基准（硬上限，防快照无限膨胀堵主线程/存储序列化）
      let kept = Object.keys(open).length;
      for (const id in cur.open) { if (kept >= 6000) break; if (!Object.prototype.hasOwnProperty.call(open, id)) { open[id] = cur.open[id]; kept++; } }
    }
    const openSource = (cur && cur.openSource === 'prev') || carried ? 'prev' : 'first';
    out[day] = {
      open,
      openAt: cur && cur.openAt ? cur.openAt : t,
      openFromAt: cur && cur.openFromAt ? cur.openFromAt
        : (carried ? prevLastAt : (cur && cur.openAt ? cur.openAt : t)),
      openSource,
      last,
      lastAt: Math.max(num(cur && cur.lastAt), t)
    };
    // 商店版 KEEP_SNAP_DAYS=14：只保留含今日在内最近 14 天快照。
    const trimBefore = shiftDay(day, -13);
    if (trimBefore) {
      for (const k of Object.keys(out)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && k < trimBefore) delete out[k];
      }
    }
    return out;
  }

  /** 取 N 天窗口内的快照日键（升序、缺日跳过） */
  function snapKeys(snaps, days, today, tzOffsetMin) {
    const base = shiftDay(today, -(Math.max(1, days) - 1));
    return Object.keys(snaps || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= base && k <= today).sort();
  }

  /**
   * 今日归因：新帖基准 0，老帖按当天 open 作差；只列正增量。
   * baseline: 'full_day' | 'since_prev' | 'since_first' | 'no_snap'
   */
  function todayBreakdown(posts, snaps, today, tzOffsetMin) {
    const items = [];
    let trackedSum = 0, replySum = 0;
    const snap = snaps && snaps[today];
    const open = (snap && snap.open) || {};
    for (const post of posts || []) {
      if (!post || !post.id) continue;
      const created = keyOf(post.createdAt, tzOffsetMin);
      if (created && created > today) continue; // 未来日期帖不归因
      const isNew = created === today;
      const cur = viewsOf(post);
      if (cur === null) continue;
      const base = isNew ? 0 : (Object.prototype.hasOwnProperty.call(open, post.id) ? open[post.id] : cur);
      const delta = Math.max(0, cur - base);
      if (!delta) continue;
      items.push({ post, delta, base, isNewToday: isNew });
      trackedSum += delta;
      if (kindOf(post) === 'reply') replySum += delta;
    }
    items.sort((a, b) => b.delta - a.delta || (viewsOf(b.post) || 0) - (viewsOf(a.post) || 0) || num(b.post.createdAt) - num(a.post.createdAt));
    // 商店版 core/estimate.js todayPostBreakdown：结转基准在零点前 2h 内才算
    // full_day；更早只能称 since_prev，sinceAt 指向昨日 last 的真实时刻。
    const dayStart = dayStartOf(today, tzOffsetMin);
    const openFromAt = snap ? num(snap.openFromAt) : 0;
    let baseline = 'no_snap';
    let sinceAt = null;
    if (snap && snap.openSource === 'prev') {
      const fullDay = openFromAt > 0 && Number.isFinite(dayStart) &&
        openFromAt <= dayStart && dayStart - openFromAt <= 2 * 3600000;
      baseline = fullDay ? 'full_day' : 'since_prev';
      sinceAt = fullDay ? dayStart : (openFromAt || snap.openAt || null);
    } else if (snap) {
      baseline = 'since_first';
      sinceAt = snap.openAt || null;
    }
    return { day: today, items, trackedSum, replySum, counts: countKinds(items), baseline, sinceAt, hasSnap: !!snap };
  }

  /** 近 N 天发布：按本地日历日归属 [today-(N-1), today]，曝光取当前累计值。
   *  不是滚动 N×24 小时——昨天下午发的帖在「今日发布」里不能算进来。 */
  function publishedBreakdown(posts, days, now, tzOffsetMin) {
    const t = num(now) || Date.now();
    const today = keyOf(t, tzOffsetMin);
    const fromKey = shiftDay(today, -(Math.max(1, days) - 1));
    const items = [];
    let sum = 0, replySum = 0;
    for (const post of posts || []) {
      if (!post || !post.id) continue;
      const ts = num(post.createdAt);
      const created = keyOf(ts, tzOffsetMin);
      if (!ts || !created || created < fromKey || created > today) continue;
      const v = viewsOf(post);
      if (v === null) continue;
      items.push({ post, delta: v, base: 0, isOlder: false });
      sum += v;
      if (kindOf(post) === 'reply') replySum += v;
    }
    items.sort((a, b) => b.delta - a.delta || num(b.post.createdAt) - num(a.post.createdAt));
    return { items, sum, replySum, counts: countKinds(items), today, fromKey };
  }

  /** 今日发布：只算本地日历日今天新发的内容，曝光取当前累计（不含老帖今日新增） */
  function todayPublishedBreakdown(posts, today, tzOffsetMin) {
    const items = [];
    let sum = 0, replySum = 0;
    for (const post of posts || []) {
      if (!post || !post.id) continue;
      if (keyOf(post.createdAt, tzOffsetMin) !== today) continue;
      const v = viewsOf(post);
      if (v === null) continue;
      items.push({ post, delta: v, base: 0, isNewToday: true });
      sum += v;
      if (kindOf(post) === 'reply') replySum += v;
    }
    items.sort((a, b) => b.delta - a.delta || num(b.post.createdAt) - num(a.post.createdAt));
    return { day: today, items, sum, replySum, counts: countKinds(items) };
  }

  /**
   * 近 N 天新增：窗口内首个快照的 open 作基准，新帖基准 0，只列正增量。
   */
  function deltaBreakdown(posts, snaps, days, now, tzOffsetMin) {
    const today = keyOf(num(now) || Date.now(), tzOffsetMin);
    const keys = snapKeys(snaps, days, today, tzOffsetMin);
    if (!keys.length) {
      return { items: [], sum: 0, replySum: 0, coveredDays: 0, counts: countKinds([]), baseDay: null };
    }
    const baseDay = keys[0];
    // 窗口内每个帖第一次出现的 open 值
    const firstOpen = {};
    const wantIds = new Set();
    for (const post of posts || []) if (post && post.id) wantIds.add(String(post.id));
    let found = 0;
    for (const k of keys) {
      const open = (snaps[k] && snaps[k].open) || {};
      for (const id of wantIds) {
        if (!Object.prototype.hasOwnProperty.call(firstOpen, id) &&
            Object.prototype.hasOwnProperty.call(open, id)) { firstOpen[id] = open[id]; found++; }
      }
      if (found >= wantIds.size) break;
    }
    const items = [];
    let sum = 0, replySum = 0;
    for (const post of posts || []) {
      if (!post || !post.id) continue;
      const created = keyOf(post.createdAt, tzOffsetMin);
      const cur = viewsOf(post);
      if (cur === null) continue;
      const base = created && created >= baseDay ? 0
        : Object.prototype.hasOwnProperty.call(firstOpen, post.id) ? firstOpen[post.id] : cur;
      const gain = Math.max(0, cur - base);
      if (!gain) continue;
      items.push({ post, delta: gain, base, isOlder: !!(created && created < shiftDay(today, -(Math.max(1, days) - 1))) });
      sum += gain;
      if (kindOf(post) === 'reply') replySum += gain;
    }
    items.sort((a, b) => b.delta - a.delta || (viewsOf(b.post) || 0) - (viewsOf(a.post) || 0) || num(b.post.createdAt) - num(a.post.createdAt));
    const coveredDays = Math.min(days, Math.max(1, Math.round((tsOf(today) - tsOf(baseDay)) / DAY) + 1));
    return { items, sum, replySum, coveredDays, counts: countKinds(items), baseDay };
  }

  /** 逐小时波形：把 posts 的 createdAt 无直接小时曝光时用 earnings.meta.recent 的小时桶；这里只归一化输入 */
  function hourlySeries(recent, day, tzOffsetMin) {
    const buckets = [];
    const rows = Array.isArray(recent) ? recent : [];
    for (const r of rows) {
      const ts = num(r && (r.ts || r.time || r.date));
      if (!ts || keyOf(ts, tzOffsetMin) !== day) continue;
      const d = new Date(ts + numOffset(tzOffsetMin) * 60000);
      buckets.push({ hour: d.getUTCHours(), imp: num(r && (r.imp != null ? r.imp : r.views)) });
    }
    const byHour = new Array(24).fill(0);
    buckets.forEach((b) => { byHour[b.hour] += b.imp; });
    return byHour;
  }

  const api = {
    keyOf, tsOf, shiftDay, kindOf, viewsOf, countKinds,
    ensureSnapshot, snapKeys, todayBreakdown, publishedBreakdown, todayPublishedBreakdown, deltaBreakdown, hourlySeries
  };
  root.XAM = root.XAM || {};
  root.XAM.ExposureCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
