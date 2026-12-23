/* 涨粉趋势纯函数（对齐 XGuru 0.1.24）：
 * - 快照/轨迹/合并照搬 src/core/store.js recordFollowerSnapshot/recordFollowerTrace/mergeOverview
 *   的 followDaily 分支（KEEP_DAYS=400、KEEP_SNAP_DAYS=14、SNAP_CARRY_MAX_MS=18h）。
 * - 趋势照搬 src/core/estimate.js normalizeFollowRow/bucketFollowerWeeks/
 *   buildLocalFollowerTrace/followerTodayTrend/followerTrend。
 * 适配：时区工具走咱们 earnings-tz（XAM.Timezone），overviewTime 读 meta.overviewUpdatedAt。
 * 全免费：今日/90/365 档位不加 Pro 锁（偏离原版，见交付报告）。 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const KEEP_DAYS = 400;
  const KEEP_SNAP_DAYS = 14;
  const SNAP_CARRY_MAX_MS = 18 * 3600000;
  const TZ = () => (root.XAM && root.XAM.Timezone) || null;

  function isoDay(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  function resolveZone(tz) {
    const T = TZ();
    if (tz && T && typeof T.isValidTimezone === 'function' && T.isValidTimezone(tz)) return tz.trim();
    return 'UTC';
  }
  function tzDayKey(ms, zone) {
    const T = TZ();
    if (zone && zone !== 'UTC' && T && typeof T.dayKey === 'function') return T.dayKey(ms, zone);
    return isoDay(ms);
  }
  function tzDayStartMs(ymd, zone) {
    const T = TZ();
    if (zone && zone !== 'UTC' && T && typeof T.dayStartMs === 'function') return T.dayStartMs(ymd, zone);
    return Date.parse(ymd + 'T00:00:00Z');
  }
  // 商店版 0.1.31 core/estimate.js inZone：保留无标签旧快照，冲突标签不混用。
  function inZone(snapshot, zone) {
    return snapshot && (!snapshot.tz || snapshot.tz === zone) ? snapshot : null;
  }
  function trimDaily(daily, now) {
    const ts = Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    // 第十轮E：系统时钟被改快（或旅行后时区日期跳变叠加）时，按墙钟
    // 裁剪会把 400 天涨粉历史整库删空并落盘。裁剪锚点不得越过数据
    // 本身的最新日：effectiveNow=min(墙钟, 最新数据日)，时钟正常时
    // 与原版 store.js trimDaily 逐日一致，时钟快跳时只按数据年龄裁。
    // 脏未来键（如 2999）锚点在未来、min 后仍取墙钟，不反噬真数据。
    let maxKeyTs = null;
    for (const k of Object.keys(daily || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const kTs = Date.parse(k + 'T00:00:00Z');
      if (Number.isFinite(kTs) && isoDay(kTs) === k && (maxKeyTs == null || kTs > maxKeyTs)) maxKeyTs = kTs;
    }
    const anchor = maxKeyTs == null ? ts : Math.min(ts, maxKeyTs);
    const cutoff = new Date(anchor - KEEP_DAYS * DAY).toISOString().slice(0, 10);
    const out = {};
    for (const k of Object.keys(daily || {})) if (k >= cutoff) out[k] = daily[k];
    return out;
  }
  function overviewTime(acct, now) {
    const synced = acct && (acct.overviewUpdatedAt || (acct.updated && acct.updated.overview));
    return synced > 0 && synced <= now ? synced : now;
  }

  /* store.js recordFollowerSnapshot 原文口径 */
  function recordFollowerSnapshot(acct, now, tz) {
    if (!acct || (acct.followers == null && acct.verifiedFollowers == null)) return acct;
    const ts = typeof now === 'number' && Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    const zone = resolveZone(tz);
    acct.followerSnapshots = acct.followerSnapshots && typeof acct.followerSnapshots === 'object' ? acct.followerSnapshots : {};
    const day = tzDayKey(ts, zone);
    const dayStartMs = tzDayStartMs(day, zone);
    let snap = acct.followerSnapshots[day];
    if (!snap || typeof snap !== 'object' || (snap.tz || 'UTC') !== zone) {
      const prev = acct.followerSnapshots[addDays(day, -1)];
      const canCarry = prev && (prev.tz || 'UTC') === zone && prev.updatedAt && prev.updatedAt <= dayStartMs && (dayStartMs - prev.updatedAt) <= SNAP_CARRY_MAX_MS;
      snap = {
        tz: zone,
        openFollowers: canCarry && prev.followers != null ? prev.followers : (acct.followers != null ? acct.followers : null),
        openVerified: canCarry && prev.verifiedFollowers != null ? prev.verifiedFollowers : (acct.verifiedFollowers != null ? acct.verifiedFollowers : null),
        followers: acct.followers != null ? acct.followers : null,
        verifiedFollowers: acct.verifiedFollowers != null ? acct.verifiedFollowers : null,
        openAt: ts,
        updatedAt: ts,
      };
      acct.followerSnapshots[day] = snap;
    } else {
      if (acct.followers != null) {
        if (snap.openFollowers == null) snap.openFollowers = acct.followers;
        snap.followers = acct.followers;
      }
      if (acct.verifiedFollowers != null) {
        if (snap.openVerified == null) snap.openVerified = acct.verifiedFollowers;
        snap.verifiedFollowers = acct.verifiedFollowers;
      }
      snap.updatedAt = Math.max(snap.updatedAt || 0, ts);
    }
    const trimBefore = addDays(day, -(KEEP_SNAP_DAYS - 1));
    for (const k of Object.keys(acct.followerSnapshots)) {
      if (k < trimBefore) delete acct.followerSnapshots[k];
    }
    return acct;
  }

  /* store.js recordFollowerTrace 原文口径：跨UTC日/≥4分/跨小时/变化≥30秒/强制≥5秒 */
  function recordFollowerTrace(acct, ov, now, opts) {
    if (!acct) return acct;
    const ts = typeof now === 'number' && Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    const utcDay = isoDay(ts);
    const row = (acct.followDaily && acct.followDaily[utcDay]) || (acct.recentFollows && acct.recentFollows[utcDay]) || null;
    if (!row && acct.followers == null) return acct;
    const pt = {
      ts,
      utcDay,
      fol: row ? Math.max(0, Number(row.fol) || 0) : null,
      unfol: row ? Math.max(0, Number(row.unfol) || 0) : null,
      followers: acct.followers != null ? Number(acct.followers) : null,
      verifiedFollowers: acct.verifiedFollowers != null ? Number(acct.verifiedFollowers) : null,
    };
    const list = Array.isArray(acct.followerTrace) ? acct.followerTrace : (acct.followerTrace = []);
    const last = list[list.length - 1];
    if (!last) {
      list.push(pt);
    } else {
      const changed = pt.fol !== last.fol || pt.unfol !== last.unfol ||
        pt.followers !== last.followers || pt.verifiedFollowers !== last.verifiedFollowers;
      const elapsed = ts - last.ts;
      const crossedHour = Math.floor(ts / 3600000) !== Math.floor(last.ts / 3600000);
      const forceAppend = Boolean(opts && opts.force);
      if (last.utcDay !== utcDay || elapsed >= 4 * 60000 || crossedHour || (changed && elapsed >= 30000) || ((forceAppend || list.length <= 1) && elapsed >= 5000)) {
        list.push(pt);
      } else if (changed) {
        Object.assign(last, pt);
      }
    }
    const cutoff = ts - 3 * DAY;
    let trimmed = list.filter((p) => p && Number.isFinite(p.ts) && p.ts >= cutoff);
    if (trimmed.length > 192) {
      const tailStart = Math.max(1, trimmed.length - 32);
      const thinned = [trimmed[0]];
      for (let i = 1; i < tailStart; i++) {
        const prev = thinned[thinned.length - 1];
        if (Math.floor(trimmed[i].ts / 3600000) !== Math.floor(prev.ts / 3600000)) thinned.push(trimmed[i]);
      }
      for (let i = tailStart; i < trimmed.length; i++) thinned.push(trimmed[i]);
      trimmed = thinned.length > 192 ? thinned.slice(thinned.length - 192) : thinned;
    }
    acct.followerTrace = trimmed;
    return acct;
  }

  /* store.js mergeOverview 的涨粉分支：legacy 首次整库清零、schema v2、迁移/回填门禁 */
  function mergeFollowOverview(acct, ov, now, tz, opts) {
    if (!acct || !ov) return acct;
    const ts = typeof now === 'number' && Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    if (ov.followDaily && Object.keys(ov.followDaily).length) {
      if (ov.followSource === 'legacy' && acct.followSchemaVersion !== 2) {
        acct.followDaily = trimDaily(Object.assign({}, ov.followDaily), ts);
        acct.followSchemaVersion = 2;
        const n = Object.keys(acct.followDaily).length;
        acct.followersMigratedAt = n >= 30 ? ts : 0;
        acct.followersBackfilledAt = n >= 180 ? ts : 0;
      } else {
        acct.followDaily = trimDaily(Object.assign({}, acct.followDaily, ov.followDaily), ts);
        if (ov.followSource === 'legacy') acct.followSchemaVersion = 2;
      }
    }
    acct.recentFollows = ov.recentFollows || {};
    if (ov.verifiedFollowers != null) acct.verifiedFollowers = ov.verifiedFollowers;
    if (ov.followers != null) acct.followers = ov.followers;
    recordFollowerSnapshot(acct, ts, tz);
    recordFollowerTrace(acct, ov, ts, opts);
    return acct;
  }

  /* estimate.js normalizeFollowRow 原文 */
  function normalizeFollowRow(raw) {
    if (!raw || typeof raw !== 'object') return null;
    // fol/unfol 任一缺失/畸形/为负整行未知：此前 {} 也算覆盖日且净增 0，
    // 趋势把未知日写成真零、coveredDays 虚增。数值字符串保留。
    const cnt = (v) => {
      if (typeof v !== 'number' && !(typeof v === 'string' && v.trim())) return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 && n <= 1e12 ? n : null;
    };
    const fol = cnt(raw.fol), unfol = cnt(raw.unfol);
    if (fol == null || unfol == null) return null;
    const folVR = cnt(raw.folV), unfolVR = cnt(raw.unfolV);
    const hasVerified = folVR != null && unfolVR != null;
    return { fol, unfol, folV: hasVerified ? folVR : 0, unfolV: hasVerified ? unfolVR : 0, hasVerified };
  }

  /* estimate.js bucketFollowerWeeks 原文 */
  function bucketFollowerWeeks(slots) {
    if (!Array.isArray(slots)) return [];
    const out = [];
    for (let end = slots.length; end > 0; end -= 7) {
      const start = Math.max(0, end - 7);
      const slice = slots.slice(start, end);
      const valid = slice.filter(Boolean);
      if (!valid.length) { out.push(null); continue; }
      let fol = 0, unfol = 0, folV = 0, unfolV = 0;
      let verifiedKnown = false, isLive = false, liveVerifiedDelta = null;
      const postMap = new Map();
      for (const item of valid) {
        if (!Number.isFinite(item.fol) || !Number.isFinite(item.unfol)) continue; // 畸形槽不污染周合计成 NaN
        fol += item.fol; unfol += item.unfol;
        if (item.verifiedKnown && Number.isFinite(item.folV) && Number.isFinite(item.unfolV)) { verifiedKnown = true; folV += item.folV; unfolV += item.unfolV; }
        if (item.isLive) isLive = true;
        if (item.liveVerifiedDelta != null) liveVerifiedDelta = item.liveVerifiedDelta;
        for (const p of (Array.isArray(item.topPosts) ? item.topPosts : [])) if (p && p.id && !postMap.has(p.id)) postMap.set(p.id, p);
      }
      const topPosts = [...postMap.values()].sort((a, b) => (b.follows - a.follows) || (b.impressions - a.impressions)).slice(0, 3);
      out.push({
        from: valid[0].date, to: valid[valid.length - 1].date, date: valid[valid.length - 1].date,
        days: valid.length, fol, unfol, net: fol - unfol, folV, unfolV, netV: folV - unfolV,
        verifiedKnown, isLive, liveVerifiedDelta, topPosts,
      });
    }
    return out.reverse();
  }

  /* estimate.js buildLocalFollowerTrace 原文 */
  function buildLocalFollowerTrace(rawTrace, todayLocal, now, zone) {
    rawTrace = (Array.isArray(rawTrace) ? rawTrace : []).filter((p) => p && typeof p === 'object');
    const dayStartMs = tzDayStartMs(todayLocal, zone);
    const dayEndMs = tzDayStartMs(addDays(todayLocal, 1), zone);
    const u0 = isoDay(dayStartMs);
    const u1 = isoDay(dayEndMs - 1);
    const u0End = Date.parse(addDays(u0, 1) + 'T00:00:00Z');
    const beforePts = rawTrace.filter((p) => p.utcDay === u0 && p.ts < dayStartMs && p.fol != null);
    const seg0Pts = rawTrace.filter((p) => p.utcDay === u0 && p.ts >= dayStartMs && p.ts < Math.min(u0End, dayEndMs) && p.fol != null);
    const seg1Pts = rawTrace.filter((p) => p.utcDay === u1 && p.ts >= u0End && p.ts < dayEndMs && p.fol != null);
    if (u0 !== u1 && beforePts.length > 0) {
      const lastBefore = beforePts[beforePts.length - 1];
      let baseFol = lastBefore.fol;
      let baseUnfol = lastBefore.unfol;
      if (seg0Pts.length && lastBefore.ts !== dayStartMs && seg0Pts[0].ts > lastBefore.ts) {
        const ratio = Math.max(0, Math.min(1, (dayStartMs - lastBefore.ts) / (seg0Pts[0].ts - lastBefore.ts)));
        baseFol = lastBefore.fol + Math.max(0, seg0Pts[0].fol - lastBefore.fol) * ratio;
        baseUnfol = lastBefore.unfol + Math.max(0, seg0Pts[0].unfol - lastBefore.unfol) * ratio;
      }
      baseFol = Math.round(baseFol);
      baseUnfol = Math.round(baseUnfol);
      const pts = [];
      let seg0Fol = 0, seg0Unfol = 0;
      for (const p of seg0Pts) {
        const fol = Math.max(0, Math.round(p.fol - baseFol));
        const unfol = Math.max(0, Math.round(p.unfol - baseUnfol));
        seg0Fol = fol; seg0Unfol = unfol;
        pts.push({ ts: p.ts, fol, unfol, followers: p.followers, verifiedFollowers: p.verifiedFollowers });
      }
      for (const p of seg1Pts) {
        pts.push({ ts: p.ts, fol: seg0Fol + Math.max(0, Math.round(p.fol)), unfol: seg0Unfol + Math.max(0, Math.round(p.unfol)), followers: p.followers, verifiedFollowers: p.verifiedFollowers });
      }
      return { pts, mode: 'split_full', isPartialDay: false };
    }
    if (u0 === u1 || now >= u0End) {
      const targetUtc = u0 === u1 ? u0 : u1;
      const utcPts = rawTrace.filter((p) => p.utcDay === targetUtc && p.ts >= dayStartMs && p.ts < dayEndMs && p.fol != null);
      return {
        pts: utcPts.map((p) => ({ ts: p.ts, fol: Math.max(0, Math.round(p.fol)), unfol: Math.max(0, Math.round(p.unfol)), followers: p.followers, verifiedFollowers: p.verifiedFollowers })),
        mode: u0 === u1 ? 'utc' : 'utc_partial',
        isPartialDay: u0 !== u1,
      };
    }
    if (seg0Pts.length >= 2) {
      const first = seg0Pts[0];
      return {
        pts: seg0Pts.map((p) => ({ ts: p.ts, fol: Math.max(0, Math.round(p.fol - first.fol)), unfol: Math.max(0, Math.round(p.unfol - first.unfol)), followers: p.followers, verifiedFollowers: p.verifiedFollowers })),
        mode: 'cold_partial', isPartialDay: true,
      };
    }
    return { pts: [], mode: 'cold_empty', isPartialDay: true };
  }

  function topPostOf(p) {
    return {
      id: p.id,
      kind: p.kind === 'reply' || p.kind === 'article' ? p.kind : 'post',
      text: p.text || '', title: p.title || '',
      impressions: Number(p.impressions != null ? p.impressions : p.views) || 0,
      follows: Number(p.follows) || 0,
    };
  }

  /* estimate.js followerTodayTrend 原文（posts.impressions 兼容咱们 views） */
  function followerTodayTrend(acct, now, tz) {
    const ts = typeof now === 'number' && Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    const zone = resolveZone(tz);
    const todayLocal = tzDayKey(ts, zone);
    const dayStartMs = tzDayStartMs(todayLocal, zone);
    const prevLocal = addDays(todayLocal, -1);
    const prevStartMs = tzDayStartMs(prevLocal, zone);
    const dayEndMs = tzDayStartMs(addDays(todayLocal, 1), zone);
    const u0 = isoDay(dayStartMs);
    const u1 = isoDay(dayEndMs - 1);
    const u0End = Date.parse(addDays(u0, 1) + 'T00:00:00Z');
    const todayUtc = isoDay(ts);
    const followDaily = (acct && acct.followDaily && typeof acct.followDaily === 'object') ? acct.followDaily : {};
    const recentFollows = (acct && acct.recentFollows && typeof acct.recentFollows === 'object') ? acct.recentFollows : {};
    const snapshots = (acct && acct.followerSnapshots && typeof acct.followerSnapshots === 'object') ? acct.followerSnapshots : {};
    const snap = inZone(snapshots[todayLocal], zone);
    const liveVerifiedDelta = snap && snap.verifiedFollowers != null && snap.openVerified != null
      ? Number(snap.verifiedFollowers) - Number(snap.openVerified) : null;
    const currentFollowers = acct && acct.followers != null ? Number(acct.followers)
      : (snap && snap.followers != null ? Number(snap.followers) : null);
    const todayTopPosts = [];
    for (const p of (acct && Array.isArray(acct.posts) ? acct.posts : [])) {
      if (!p || !p.id || !(Number(p.follows) > 0) || !Number.isFinite(p.createdAt)
        || p.createdAt < 0 || p.createdAt > 4102444800000) continue;
      if (tzDayKey(p.createdAt, zone) !== todayLocal) continue;
      todayTopPosts.push(topPostOf(p));
    }
    todayTopPosts.sort((a, b) => (b.follows - a.follows) || (b.impressions - a.impressions));
    const topPostsTrimmed = todayTopPosts.slice(0, 3);
    const rawTrace = (Array.isArray(acct && acct.followerTrace) ? acct.followerTrace : [])
      .filter((p) => p && Number.isFinite(p.ts)).sort((a, b) => a.ts - b.ts);
    const built = buildLocalFollowerTrace(rawTrace, todayLocal, ts, zone);
    let pts = built.pts;
    let isPartialDay = built.isPartialDay;
    const liveRow = normalizeFollowRow(followDaily[todayUtc] || recentFollows[todayUtc]);
    if (!pts.length) {
      if (liveRow) {
        pts = [{ ts: overviewTime(acct, ts) || ts, fol: liveRow.fol, unfol: liveRow.unfol, followers: currentFollowers, verifiedFollowers: acct && acct.verifiedFollowers != null ? Number(acct.verifiedFollowers) : null }];
      } else if (snap && snap.followers != null && snap.openFollowers != null) {
        const netSnap = Number(snap.followers) - Number(snap.openFollowers);
        pts = [{ ts: snap.updatedAt || ts, fol: Math.max(0, netSnap), unfol: Math.max(0, -netSnap), followers: Number(snap.followers), verifiedFollowers: snap.verifiedFollowers != null ? Number(snap.verifiedFollowers) : null, isSnapshotOnly: true }];
        isPartialDay = true;
      }
    }
    if (pts.length === 1 && (built.mode === 'utc' || built.mode === 'utc_partial') && !pts[0].isSnapshotOnly) {
      const startTs = u0 === u1 ? dayStartMs : u0End;
      if (pts[0].ts > startTs + 60000) {
        pts = [
          { ts: startTs, fol: 0, unfol: 0, followers: snap && snap.openFollowers != null ? Number(snap.openFollowers) : null, verifiedFollowers: snap && snap.openVerified != null ? Number(snap.openVerified) : null, isDayStart: true },
          pts[0],
        ];
      }
    }
    if (pts.length > 24) {
      const sampled = [];
      for (let i = 0; i < 23; i++) sampled.push(pts[Math.round((i / 23) * (pts.length - 1))]);
      sampled.push(pts[pts.length - 1]);
      pts = sampled;
    }
    const series = pts.map((pt, i) => {
      const net = pt.fol - pt.unfol;
      const prev = i > 0 ? pts[i - 1] : null;
      const prevPtNet = prev ? (prev.fol - prev.unfol) : null;
      return {
        date: todayLocal, from: todayLocal, to: todayLocal, days: 1, ts: pt.ts,
        fol: pt.fol, unfol: pt.unfol, net,
        prevTs: prev ? prev.ts : null, prevNet: prevPtNet,
        deltaNet: prevPtNet != null ? (net - prevPtNet) : null,
        followers: pt.followers, verifiedFollowers: pt.verifiedFollowers,
        folV: 0, unfolV: 0, netV: 0, verifiedKnown: false,
        isDayStart: Boolean(pt.isDayStart), isLive: true, isPartialDay, liveVerifiedDelta,
        topPosts: i === pts.length - 1 ? topPostsTrimmed : [],
      };
    });
    const last = series.length ? series[series.length - 1] : null;
    let prevNet = null, changePct = null;
    if (last && !isPartialDay) {
      const prevBuilt = buildLocalFollowerTrace(rawTrace, prevLocal, dayStartMs - 1, zone);
      if (prevBuilt.mode === built.mode && prevBuilt.pts.length) {
        const targetPrevTs = prevStartMs + (last.ts - dayStartMs);
        let nearest = null, bestDist = Infinity;
        for (const p of prevBuilt.pts) {
          const dist = Math.abs(p.ts - targetPrevTs);
          if (dist < bestDist) { bestDist = dist; nearest = p; }
        }
        if (nearest && bestDist <= 90 * 60000) {
          const candNet = nearest.fol - nearest.unfol;
          if (candNet > 0) { prevNet = candNet; changePct = (last.net - candNet) / candNet; }
        }
      }
    }
    return {
      rangeDays: 1, bucketMode: 'intraday', isIntraday: true,
      from: todayLocal, to: todayLocal, asOf: last ? last.ts : null,
      coveredDays: last ? 1 : 0, baselineOnly: series.length === 1, isPartialDay, series,
      totalFollow: last ? last.fol : 0, totalUnfollow: last ? last.unfol : 0,
      net: last ? last.net : 0, avgPerDay: last ? last.net : 0,
      totalFollowV: 0, totalUnfollowV: 0, netV: 0, verifiedKnownDays: 0,
      liveVerifiedDelta, currentFollowers, changePct, prevNet,
      needsYearBackfill: false, hasData: series.length > 0,
    };
  }

  /* estimate.js followerTrend 原文 */
  function followerTrend(acct, rangeDays, now, tz) {
    if (Number(rangeDays) === 1) return followerTodayTrend(acct, now, tz);
    const range = [7, 30, 90, 365].includes(Number(rangeDays)) ? Number(rangeDays) : 30;
    const ts = typeof now === 'number' && Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now();
    const zone = resolveZone(tz);
    const todayLocal = tzDayKey(ts, zone);
    const todayUtc = isoDay(ts);
    const followDaily = (acct && acct.followDaily && typeof acct.followDaily === 'object') ? acct.followDaily : {};
    const recentFollows = (acct && acct.recentFollows && typeof acct.recentFollows === 'object') ? acct.recentFollows : {};
    const snapshots = (acct && acct.followerSnapshots && typeof acct.followerSnapshots === 'object') ? acct.followerSnapshots : {};
    const finalizedKeys = Object.keys(followDaily).sort();
    const lastFinalized = finalizedKeys.length ? finalizedKeys[finalizedKeys.length - 1] : null;
    const liveKeys = Object.keys(recentFollows).filter((d) => !followDaily[d] && (!lastFinalized || d > lastFinalized)).sort();
    const allKnownDays = [...new Set([...finalizedKeys, ...liveKeys])].sort();
    const schemaV2 = !!(acct && acct.followSchemaVersion === 2);
    const needsYearBackfill = range === 365 && (!schemaV2 || (finalizedKeys.length < 180 && !(acct && acct.followersBackfilledAt > 0)));
    if (!allKnownDays.length) {
      return {
        rangeDays: range, bucketMode: range === 365 ? 'week' : 'day', from: null, to: null,
        coveredDays: 0, series: [], totalFollow: 0, totalUnfollow: 0, net: 0, avgPerDay: 0,
        totalFollowV: 0, totalUnfollowV: 0, netV: 0, verifiedKnownDays: 0,
        changePct: null, prevNet: null, needsYearBackfill, hasData: false,
      };
    }
    const postsByDay = {};
    for (const p of (acct && Array.isArray(acct.posts) ? acct.posts : [])) {
      if (!p || !p.id || !(Number(p.follows) > 0) || !Number.isFinite(p.createdAt)
        || p.createdAt < 0 || p.createdAt > 4102444800000) continue; // 超大时间此前 isoDay 抛错整盘崩
      const d = isoDay(p.createdAt);
      (postsByDay[d] || (postsByDay[d] = [])).push(topPostOf(p));
    }
    for (const d of Object.keys(postsByDay)) {
      postsByDay[d].sort((a, b) => (b.follows - a.follows) || (b.impressions - a.impressions));
      postsByDay[d] = postsByDay[d].slice(0, 3);
    }
    const to = allKnownDays[allKnownDays.length - 1];
    const from = addDays(to, -(range - 1));
    const slots = [];
    let coveredDays = 0, totalFollow = 0, totalUnfollow = 0, totalFollowV = 0, totalUnfollowV = 0, verifiedKnownDays = 0;
    for (let i = 0; i < range; i++) {
      const d = addDays(from, i);
      const fin = normalizeFollowRow(followDaily[d]);
      const live = !fin && (!lastFinalized || d > lastFinalized) ? normalizeFollowRow(recentFollows[d]) : null;
      if (!fin && !live) { slots.push(null); continue; }
      coveredDays++;
      const row = fin || live;
      const net = row.fol - row.unfol;
      totalFollow += row.fol; totalUnfollow += row.unfol;
      if (fin && fin.hasVerified) { verifiedKnownDays++; totalFollowV += fin.folV; totalUnfollowV += fin.unfolV; }
      const isLiveDay = !!live || d === todayUtc;
      const snap = isLiveDay ? (inZone(snapshots[d], zone) || inZone(snapshots[todayLocal], zone)) : null;
      const liveVerifiedDelta = isLiveDay && snap && snap.verifiedFollowers != null && snap.openVerified != null
        ? Number(snap.verifiedFollowers) - Number(snap.openVerified) : null;
      slots.push({
        date: d, from: d, to: d, days: 1, fol: row.fol, unfol: row.unfol, net,
        folV: fin && fin.hasVerified ? fin.folV : 0,
        unfolV: fin && fin.hasVerified ? fin.unfolV : 0,
        netV: fin && fin.hasVerified ? (fin.folV - fin.unfolV) : 0,
        verifiedKnown: !!(fin && fin.hasVerified), isLive: isLiveDay, liveVerifiedDelta,
        topPosts: postsByDay[d] || [],
      });
    }
    const net = totalFollow - totalUnfollow;
    const netV = totalFollowV - totalUnfollowV;
    const avgPerDay = coveredDays > 0 ? Math.round(net / coveredDays) : 0;
    const minReq = Math.min(range, Math.ceil(range * 0.7));
    let prevNet = null, changePct = null;
    if (coveredDays >= minReq) {
      let prevCovered = 0, prevSum = 0;
      const prevFrom = addDays(from, -range);
      for (let i = 0; i < range; i++) {
        const pd = addDays(prevFrom, i);
        const pf = normalizeFollowRow(followDaily[pd]);
        if (pf) { prevCovered++; prevSum += pf.fol - pf.unfol; }
      }
      if (prevCovered >= minReq && prevSum > 0) { prevNet = prevSum; changePct = (net - prevSum) / prevSum; }
    }
    const useWeek = range === 365 && coveredDays > 90;
    const series = useWeek ? bucketFollowerWeeks(slots) : slots;
    return {
      rangeDays: range, bucketMode: useWeek ? 'week' : 'day', from, to, coveredDays, series,
      totalFollow, totalUnfollow, net, avgPerDay, totalFollowV, totalUnfollowV, netV,
      verifiedKnownDays, changePct, prevNet, needsYearBackfill, hasData: coveredDays > 0,
    };
  }

  const api = {
    KEEP_DAYS, KEEP_SNAP_DAYS, SNAP_CARRY_MAX_MS,
    trimDaily, inZone, recordFollowerSnapshot, recordFollowerTrace, mergeFollowOverview,
    normalizeFollowRow, bucketFollowerWeeks, buildLocalFollowerTrace,
    followerTodayTrend, followerTrend,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.FollowerTrendCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
