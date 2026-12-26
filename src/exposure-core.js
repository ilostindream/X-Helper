/* 曝光明细 · 纯计算层（原创实现，参考版布局思路，不照抄源码）
 *
 * 只做无 DOM、无网络、无存储的纯函数。输入是被动同步到本机的本人推文归档与每日开盘快照，
 * 输出今日 / 近 7 天的归因明细。数据不足时给空数组与 0 计数，不编数字。
 *   posts:  [{ id, text, kind, views, likes, reposts, replies, bookmarks, createdAt, url }]
 *   snaps:  { 'yyyy-mm-dd': { tz, open:{id:views}, openAt:ms, openFromAt:ms,
 *             openSource:'first'|'prev', last:{id:views}, lastAt:ms } }
 * 0.1.31 core/estimate.js inZone + core/store.js recordPostSnaps 标签口径：
 * 无标签旧桶保留（咱们旧桶本就按选定时区切日，补标不重建）；冲突标签
 * 不混用（读时过滤、写时重建当日桶、昨日结转只认同标签/无标签）。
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
    // 第十五轮 A：2026-02-31 此前滚动成 3 月 3 日，shiftDay 错位；验真日历日。
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return NaN;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d.getTime() : NaN;
  }
  function shiftDay(key, delta) {
    const t = tsOf(key);
    return Number.isFinite(t) ? keyOf(t + delta * DAY, 0) : '';
  }

  // 当前选定时区：显式参数优先，其次 earnings-tz setCurrent 的选定值；
  // 未选定时返回 null（不拿 auto 猜测过滤已打标桶）。
  function zoneOf(zone) {
    const T = root.XAM && root.XAM.Timezone;
    // round3 安全：与原版 recordPostSnaps 同口径，非法时区不作快照标签
    if (typeof zone === 'string' && zone && (!T || !T.isValidTimezone || T.isValidTimezone(zone))) return zone;
    return (T && typeof T.currentSelection === 'function' && T.currentSelection()) || null;
  }
  // 商店版 0.1.31 core/estimate.js inZone 原文口径（zone 未知时不滤）。
  function inZone(snapshot, zone) {
    if (!zone) return snapshot || null;
    return snapshot && (!snapshot.tz || snapshot.tz === zone) ? snapshot : null;
  }

  function kindOf(post) {
    const k = String((post && post.kind) || '').toLowerCase();
    if (k === 'article' || k === 'longform') return 'article';
    if (k === 'reply' || (post && post.isReply)) return 'reply';
    return 'post';
  }
  function countKinds(items) {
    const list = Array.isArray(items) ? items : [];
    const c = { all: list.length, post: 0, article: 0, reply: 0 };
    list.forEach((x) => { c[kindOf((x && x.post) || x)]++; });
    return c;
  }
  function viewsOf(post) {
    // 未知浏览量保留 null，绝不压成 0：0 基准会把历史累计虚报成今日新增。
    const c = post && post.counts && typeof post.counts === 'object' ? post.counts : null;
    const v = c && c.view != null ? c.view : c && c.views != null ? c.views : (post && post.views);
    // 超大值（1e308 / 400 位数字串 parseInt=Infinity）按未知处理：
    // 此前原样进求和，总曝光变 Infinity 显示。1e12 与榜单 cap 同口径。
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 1e12 ? v : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n <= 1e12 ? n : null;
    }
    return null;
  }
  // 第十四轮 C：快照 open/last 存量毒值校验（同 viewsOf 口径 0..1e12）。
  // 负 open 此前造出 cur+|open| 的假今日增量；超大 last 经单调 max 永久锁死；
  // 字符串/对象原样复制回盘永久复活。非法值返回 null，调用方丢弃重算。
  function snapVal(v) {
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v <= 1e12 ? v : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n <= 1e12 ? n : null;
    }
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

  function ensureSnapshot(snaps, postsById, day, now, tzOffsetMin, zone) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) {
      return snaps && typeof snaps === 'object' ? Object.assign({}, snaps) : {}; // 无效日键不建 NaN 桶
    }
    const t0 = num(now);
    const t = t0 && t0 <= 4102444800000 ? t0 : Date.now();
    const out = snaps && typeof snaps === 'object' ? Object.assign({}, snaps) : {};
    const zoneName = zoneOf(zone);
    const rawCur = out[day] && typeof out[day] === 'object' ? out[day] : null;
    // 商店版 recordPostSnaps：当日桶标签与选定时区冲突则重建，避免混用跨时区基准；
    // 无标签旧桶按同区保留并补标（见文件头注）。
    const cur = inZone(rawCur, zoneName);
    const prevDay = shiftDay(day, -1);
    const rawPrev = prevDay && out[prevDay] && typeof out[prevDay] === 'object' ? out[prevDay] : null;
    const prev = inZone(rawPrev, zoneName);
    const prevLast = (prev && prev.last) || {};
    const prevOpen = (prev && prev.open) || {};
    // 商店版 core/store.js recordPostSnaps：昨日 last 距今日零点 ≤18h 才结转，
    // 且 lastAt 不得晚于零点；过旧基准不能冒充今日开盘。
    const dayStart = dayStartOf(day, tzOffsetMin);
    const prevLastAt = num(prev && prev.lastAt);
    // 商店版 recordPostSnaps：当日桶已存在则不重建、不再结转昨日基准。
    const canCarry = !!(!cur && prev && Number.isFinite(dayStart) && prevLastAt > 0 &&
      prevLastAt <= dayStart && dayStart - prevLastAt <= 18 * 3600000);
    let carried = false;
    const open = {};
    // 商店版 core/store.js recordPostSnaps：新建今日桶且可结转时
    // open = Object.assign({}, prev.last)，昨日全部帖的 last 先种子为
    // 今日 open；今日首次同步缺席、稍后才出现的老帖也按昨日 last 作
    // 基准（只给本次出现的帖结转会低估其今日新增）。遵守 6000 硬上限。
    if (canCarry) {
      carried = true;
      let seeded = 0;
      for (const id in prevLast) { if (seeded >= 6000) break; const sv = snapVal(prevLast[id]); if (sv === null) continue; open[id] = sv; seeded++; }
    }
    // 商店版 recordPostSnaps：bucket.last 只更新列出的帖，未列出的旧 id
    // 保留（次日结转仍可用）；硬上限防膨胀。
    const last = {};
    if (cur && cur.last) {
      let keptLast = 0;
      for (const id in cur.last) { if (keptLast >= 6000) break; const sv = snapVal(cur.last[id]); if (sv === null) continue; last[id] = sv; keptLast++; }
    }
    const ids = Object.keys(postsById || {});
    for (const id of ids) {
      const p = postsById[id];
      if (!p || !p.id || p.kind === 'rt') continue;
      const pts = num(p.ts || p.t); if (pts && pts < t - 31 * 86400000) continue; // 只追踪近31天，防超大归档堵主线程
      const v = viewsOf(p);
      if (v === null) {
        // 未知不写基准；保留已有 open，last 不更新，恢复后以首次已知值作基准
        const ko = cur && cur.open && Object.prototype.hasOwnProperty.call(cur.open, id) ? snapVal(cur.open[id]) : null;
        if (ko !== null) open[id] = ko;
        const kl = cur && cur.last && Object.prototype.hasOwnProperty.call(cur.last, id) ? snapVal(cur.last[id]) : null;
        if (kl !== null) last[id] = kl;
        continue;
      }
      // 商店版 recordPostSnaps：last 单调不回退，接口回退值不覆盖已见高值。
      const prevSeenRaw = cur && cur.last && Object.prototype.hasOwnProperty.call(cur.last, id)
        ? snapVal(cur.last[id]) : null;
      last[id] = Math.max(prevSeenRaw || 0, v); // 毒 last 不参与单调 max，自愈为现值
      // 商店版 core/store.js recordPostSnaps:358-360：open 已有基准（含昨日
      // 结转种子）永不覆盖；仅无基准的今日新发（含未来帖）才记 0。
      // 第十四轮 C：已有 open 为毒值时按无基准处理（新发 0 / 老帖现值），不复制回盘。
      const curOpen = cur && cur.open && Object.prototype.hasOwnProperty.call(cur.open, id)
        ? snapVal(cur.open[id]) : null;
      const carryOpen = canCarry && Object.prototype.hasOwnProperty.call(prevLast, id)
        ? snapVal(prevLast[id]) : null;
      if (Object.prototype.hasOwnProperty.call(open, id)) { /* 结转种子已在 open */ }
      else if (curOpen !== null) open[id] = curOpen;
      else if (keyOf(pts, tzOffsetMin) >= day) open[id] = 0;
      else if (carryOpen !== null) { open[id] = carryOpen; carried = true; } // 昨日结转：昨日 last 作今日开盘
      else open[id] = v;           // 无昨日记录的老帖：以此刻作基准，不虚构今日新增
    }
    if (cur && cur.open) {
      // 保留已淘汰帖子的旧基准（硬上限，防快照无限膨胀堵主线程/存储序列化）
      let kept = Object.keys(open).length;
      for (const id in cur.open) { if (kept >= 6000) break; if (!Object.prototype.hasOwnProperty.call(open, id)) { const sv = snapVal(cur.open[id]); if (sv === null) continue; open[id] = sv; kept++; } }
    }
    // 商店版 core/store.js recordPostSnaps：昨日桶可结转即 openSource=
    // 'prev'（哪怕今日全是新帖、无一帖实际结转）；已有桶不翻转来源。
    const openSource = cur ? (cur.openSource === 'prev' ? 'prev' : 'first')
      : (canCarry || carried ? 'prev' : 'first');
    out[day] = {
      ...(zoneName ? { tz: zoneName } : (cur && cur.tz ? { tz: cur.tz } : {})),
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
  function snapKeys(snaps, days, today, tzOffsetMin, zone) {
    const base = shiftDay(today, -(Math.max(1, days) - 1));
    const zoneName = zoneOf(zone);
    // 商店版 0.1.31 estimate.js rangePostBreakdown：窗口键只认 inZone 快照。
    return Object.keys(snaps || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= base && k <= today && inZone(snaps[k], zoneName)).sort();
  }

  /**
   * 今日归因：新帖基准 0，老帖按当天 open 作差；只列正增量。
   * baseline: 'full_day' | 'since_prev' | 'since_first' | 'no_snap'
   */
  function todayBreakdown(posts, snaps, today, tzOffsetMin, nowMs, zone) {
    const items = [];
    let trackedSum = 0, replySum = 0;
    const snap = inZone(snaps && snaps[today], zoneOf(zone)); // 商店版 0.1.31 estimate.js todayPostBreakdown inZone
    const open = (snap && snap.open) || {};
    // 商店版 core/estimate.js:788-796 todayPostBreakdown：查过去某天时
    // cur 取该日快照 last（当日收盘值），不用当前累计——否则历史日新增
    // 会被之后几天的长尾虚增。仅调用方显式传 nowMs 才判「过去」，
    // 缺省按查今日处理（旧调用口径不变）。
    const nowKey = num(nowMs) ? keyOf(num(nowMs), tzOffsetMin) : today;
    const snapLast = (snap && snap.last) || {};
    const useSnapLast = !!(snap && snap.last && today < nowKey);
    const seenIds = new Set(); // 第十五轮 B：同 id 双源帖不双计增量
    for (const post of (Array.isArray(posts) ? posts : [])) {
      if (!post || !post.id || seenIds.has(String(post.id))) continue;
      seenIds.add(String(post.id));
      const created = keyOf(post.createdAt, tzOffsetMin);
      // 商店版 core/estimate.js todayPostBreakdown：createdDay>=day（含
      // 未来帖）按今日新发、基准 0 计入。
      const isNew = !!created && created >= today;
      const cur = useSnapLast && Object.prototype.hasOwnProperty.call(snapLast, post.id)
        ? snapVal(snapLast[post.id]) : viewsOf(post);
      if (cur === null) continue; // 第十四轮 C：毒 last 的历史日不拿当前累计冒充收盘
      // 商店版 core/estimate.js todayPostBreakdown：有快照时 open 基准优先
      // （含今日新发帖的已记录 open），无 open 才新发 0/老帖 cur。
      // 第十四轮 C：毒 open 按无基准处理，负基准不再造假增量。
      const openVal = Object.prototype.hasOwnProperty.call(open, post.id) ? snapVal(open[post.id]) : null;
      const base = openVal !== null ? openVal : (isNew ? 0 : cur);
      const delta = Math.max(0, cur - base);
      if (!delta) continue;
      items.push({ post, delta, base, isNewToday: isNew });
      trackedSum += delta;
      if (kindOf(post) === 'reply') replySum += delta;
    }
    items.sort((a, b) => b.delta - a.delta || (viewsOf(b.post) || 0) - (viewsOf(a.post) || 0) || num(b.post.createdAt) - num(a.post.createdAt) || String(b.post.id).localeCompare(String(a.post.id))); // 第十五轮 B：并列定序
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
    const seenIds = new Set(); // 第十五轮 B：同上
    for (const post of (Array.isArray(posts) ? posts : [])) {
      if (!post || !post.id || seenIds.has(String(post.id))) continue;
      seenIds.add(String(post.id));
      const ts = num(post.createdAt);
      const created = keyOf(ts, tzOffsetMin);
      if (!ts || !created || created < fromKey || created > today) continue;
      const v = viewsOf(post);
      if (v === null) continue;
      items.push({ post, delta: v, base: 0, isOlder: false });
      sum += v;
      if (kindOf(post) === 'reply') replySum += v;
    }
    items.sort((a, b) => b.delta - a.delta || num(b.post.createdAt) - num(a.post.createdAt) || String(b.post.id).localeCompare(String(a.post.id))); // 第十五轮 B：并列定序
    return { items, sum, replySum, counts: countKinds(items), today, fromKey };
  }

  /** 今日发布：只算本地日历日今天新发的内容，曝光取当前累计（不含老帖今日新增） */
  function todayPublishedBreakdown(posts, today, tzOffsetMin) {
    const items = [];
    let sum = 0, replySum = 0;
    const seenIds = new Set(); // 第十五轮 B：同上
    for (const post of (Array.isArray(posts) ? posts : [])) {
      if (!post || !post.id || seenIds.has(String(post.id))) continue;
      seenIds.add(String(post.id));
      if (keyOf(post.createdAt, tzOffsetMin) !== today) continue;
      const v = viewsOf(post);
      if (v === null) continue;
      items.push({ post, delta: v, base: 0, isNewToday: true });
      sum += v;
      if (kindOf(post) === 'reply') replySum += v;
    }
    items.sort((a, b) => b.delta - a.delta || num(b.post.createdAt) - num(a.post.createdAt) || String(b.post.id).localeCompare(String(a.post.id))); // 第十五轮 B：并列定序
    return { day: today, items, sum, replySum, counts: countKinds(items) };
  }

  /**
   * 近 N 天新增：窗口内首个快照的 open 作基准，新帖基准 0，只列正增量。
   */
  function deltaBreakdown(posts, snaps, days, now, tzOffsetMin, zone) {
    const today = keyOf(num(now) || Date.now(), tzOffsetMin);
    const keys = snapKeys(snaps, days, today, tzOffsetMin, zone);
    if (!keys.length) {
      // 商店版 core/estimate.js:847-944 rangePostBreakdown delta 形状含 baseAt/isFull
      return { items: [], sum: 0, replySum: 0, coveredDays: 0, counts: countKinds([]), baseDay: null, baseAt: null, isFull: false };
    }
    const baseDay = keys[0];
    // 窗口内每个帖第一次出现的 open 值
    const firstOpen = {};
    const wantIds = new Set();
    for (const post of (Array.isArray(posts) ? posts : [])) if (post && post.id) wantIds.add(String(post.id));
    let found = 0;
    for (const k of keys) {
      const open = (snaps[k] && snaps[k].open) || {};
      for (const id of wantIds) {
        if (!Object.prototype.hasOwnProperty.call(firstOpen, id) &&
            Object.prototype.hasOwnProperty.call(open, id)) {
          const sv = snapVal(open[id]); // 第十四轮 C：毒 open 跳过，找窗口内更晚合法基准
          if (sv !== null) { firstOpen[id] = sv; found++; }
        }
      }
      if (found >= wantIds.size) break;
    }
    const items = [];
    let sum = 0, replySum = 0;
    const seenIds = new Set(); // 第十五轮 B：同上
    for (const post of (Array.isArray(posts) ? posts : [])) {
      if (!post || !post.id || seenIds.has(String(post.id))) continue;
      seenIds.add(String(post.id));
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
    items.sort((a, b) => b.delta - a.delta || (viewsOf(b.post) || 0) - (viewsOf(a.post) || 0) || num(b.post.createdAt) - num(a.post.createdAt) || String(b.post.id).localeCompare(String(a.post.id))); // 第十五轮 B：并列定序
    const coveredDays = Math.min(days, Math.max(1, Math.round((tsOf(today) - tsOf(baseDay)) / DAY) + 1));
    // 商店版 estimate.js:895-941：isFull=基准日即窗口首日且 prev 结转基准
    // 在首日零点前 2h 内；baseAt 指向真实基准时刻。
    const baseSnap = snaps[baseDay] || {};
    const targetBaseDay = shiftDay(today, -(Math.max(1, days) - 1));
    const targetStart = dayStartOf(targetBaseDay, tzOffsetMin);
    const openFromAt = num(baseSnap.openFromAt);
    const isFull = !!(baseDay === targetBaseDay && baseSnap.openSource === 'prev' &&
      openFromAt && Number.isFinite(targetStart) && openFromAt <= targetStart &&
      (targetStart - openFromAt) <= 2 * 3600000);
    const baseAt = baseSnap.openSource === 'prev'
      ? (baseSnap.openFromAt || baseSnap.openAt || null)
      : (baseSnap.openAt || null);
    return { items, sum, replySum, coveredDays, counts: countKinds(items), baseDay, baseAt, isFull };
  }

  /** 逐小时波形：把 posts 的 createdAt 无直接小时曝光时用 earnings.meta.recent 的小时桶；这里只归一化输入 */
  function hourlySeries(recent, day, tzOffsetMin) {
    const buckets = [];
    const rows = Array.isArray(recent) ? recent : [];
    for (const r of rows) {
      const ts = num(r && (r.ts || r.time || r.date));
      if (!ts || keyOf(ts, tzOffsetMin) !== day) continue;
      const d = new Date(ts + numOffset(typeof tzOffsetMin === 'function' ? tzOffsetMin(ts) : tzOffsetMin) * 60000); // 与 keyOf 同口径：函数=逐帖偏移（DST）
      buckets.push({ hour: d.getUTCHours(), imp: Math.min(1e12, num(r && (r.imp != null ? r.imp : r.views))) }); // 第十四轮 C：小时桶超大毒值钳制
    }
    const byHour = new Array(24).fill(0);
    buckets.forEach((b) => { byHour[b.hour] += b.imp; });
    return byHour;
  }

  const api = {
    keyOf, tsOf, shiftDay, kindOf, viewsOf, countKinds, inZone,
    ensureSnapshot, snapKeys, todayBreakdown, publishedBreakdown, todayPublishedBreakdown, deltaBreakdown, hourlySeries
  };
  root.XAM = root.XAM || {};
  root.XAM.ExposureCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
