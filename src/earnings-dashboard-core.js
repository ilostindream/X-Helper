/* 收益仪表盘 · 纯计算层（干净室自写）
 * 输入是已被动同步到本机的 daily / payouts，输出可直接渲染的展示模型。
 * 无 DOM、无网络、无存储；数据不足一律返回 null / 明确标注，绝不猜数。
 *   daily:  { 'yyyy-mm-dd': { imp:总曝光, impV:认证曝光 } }
 *   payouts:[ { date:'yyyy-mm-dd', amount:number } ]
 *   cycle:  EarningsCore.cycleInfo(nowMs) 的返回值（周期锚点不在此重复实现）
 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const HOUR = 3600000;
  const finite = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const dayTs = (k) => Date.parse(k + 'T00:00:00Z');
  const clamp = (n) => Math.max(0, n);

  /* v1.9.203 今日实时时区工具：优先用注入的 XAM.Timezone，回退 UTC（照参考 tz.js）。 */
  function TZ() { return (root.XAM && root.XAM.Timezone) || null; }
  function resolveZone(z) { const T = TZ(); return (z && T && T.isValidTimezone(z)) ? String(z).trim() : 'UTC'; }
  function tzDayKey(ms, zone) { const T = TZ(); return (zone !== 'UTC' && T) ? T.dayKey(ms, zone) : new Date(ms).toISOString().slice(0, 10); }
  function tzDayStart(ymd, zone) { const T = TZ(); return (zone !== 'UTC' && T) ? T.dayStartMs(ymd, zone) : Date.parse(ymd + 'T00:00:00Z'); }
  function tzOffset(ms, zone) { const T = TZ(); return (zone !== 'UTC' && T) ? T.utcOffsetMinutes(ms, zone) : 0; }
  // addDays(ymd, n) 使用本文件下方 432 行的同名纯函数（dayTs + n*DAY，等价），不重复定义。
  function isoUtcDay(ms) { return new Date(ms).toISOString().slice(0, 10); }

  /** 归一化 daily → 按日期升序的数组；非法键/值一律丢弃 */
  function dailyRows(daily, maxKey) {
    if (!daily || typeof daily !== 'object') return [];
    const rows = [];
    for (const [k, v] of Object.entries(daily)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      if (maxKey && k > maxKey) continue; // 未来 daily（时区/脏数据）不进任何统计
      const ts = dayTs(k);
      if (!Number.isFinite(ts) || isoUtcDay(ts) !== k) continue; // 02-31 不溢出双计
      const imp = finite(v && v.imp), impV = finite(v && v.impV);
      if (imp == null && impV == null) continue;
      rows.push({ key: k, ts, imp: clamp(imp || 0), impV: clamp(impV || 0) });
    }
    return rows.sort((a, b) => a.ts - b.ts);
  }

  /** 归一化 payouts → 按日期降序（最近在前），去重 */
  function payoutRows(payouts) {
    if (!Array.isArray(payouts)) return [];
    const seen = new Set(), rows = [];
    for (const p of payouts) {
      if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) || isoUtcDay(dayTs(String(p.date))) !== String(p.date)) continue;
      const amount = finite(p.amount);
      if (amount == null || amount < 0) continue;
      const key = p.date + '|' + amount;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ date: String(p.date), amount });
    }
    return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  /** 柱状图序列：最近 maxN 期，时间正序（左旧右新） */
  function payoutSeries(payouts, maxN) {
    const n = finite(maxN) == null ? 8 : Math.max(1, Math.min(12, Math.floor(maxN)));
    return payoutRows(payouts).slice(0, n).reverse();
  }

  /** 区间求和：[fromTs, toTs) 半开区间 */
  function sumRange(rows, fromTs, toTs, field) {
    let sum = 0, days = 0;
    for (const r of (Array.isArray(rows) ? rows : [])) {
      if (r && r.ts >= fromTs && r.ts < toTs) { sum += Number.isFinite(r[field]) ? r[field] : 0; days++; }
    }
    return { sum, days };
  }

  /** 相对变化率：无基线（旧值为 0）返回 null，不编造百分比 */
  function deltaPct(cur, prev) {
    // 当前值/基准缺失（null/NaN/空串）返回 null 显示暂无可比，不冒充 -100%
    // （商店版 estimate.js compareDays 基准任一天缺失整段作废 prev=null 同口径）
    const ok = (v) => v != null && (typeof v === 'number' || (typeof v === 'string' && v.trim()))
      && Number.isFinite(Number(v));
    if (!ok(cur) || !ok(prev) || !(Number(prev) > 0)) return null;
    return (Number(cur) - Number(prev)) / Number(prev) * 100;
  }

  /** 14 格周期进度：done=已过格数，current=当前高亮格（0 起），segments 为每格状态。 */
  function cycleSegments(remainingDays, totalDays) {
    const total = Math.min(366, Math.max(1, Math.floor(finite(totalDays) || 14))); // 钳上限防 Array.from 超长抛错
    const remain = Math.max(0, Math.min(total, Math.ceil(finite(remainingDays) || 0)));
    const done = Math.max(0, total - remain);
    return {
      totalDays: total, remainingDays: remain, elapsedDays: done,
      progress: done / total, current: done >= total ? -1 : done,
      segments: Array.from({ length: total }, (_, i) => i < done ? 'done' : i === done ? 'current' : 'todo'),
    };
  }

  /** SVG 迷你折线几何；不足两个点返回 null，缺数据不补 0。 */
  function sparkline(values, width, height) {
    const vals = (Array.isArray(values) ? values : []).map(finite).filter((v) => v != null && v >= 0);
    if (vals.length < 2) return null;
    const w = finite(width) || 120, h = finite(height) || 28;
    const max = Math.max.apply(null, vals.concat([1]));
    const pts = vals.map((v, i) => ({ x: (i / (vals.length - 1)) * w, y: h - 2 - (v / max) * (h - 4) }));
    const line = pts.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const last = pts[pts.length - 1];
    return {
      width: w, height: h, line,
      area: '0,' + h + ' ' + line + ' ' + w + ',' + h,
      lastX: last.x.toFixed(1), lastY: last.y.toFixed(1),
    };
  }

  /** 蓝V占比条：满格缩放=max(30%, 占比×1.25 向上取整到 10%)，并给出行业均值刻度位置。 */
  function ratioBar(ratio, avgShare) {
    const r = Math.max(0, Math.min(1, finite(ratio) || 0));
    const avg = Math.max(0, Math.min(1, finite(avgShare) == null ? 0.1 : avgShare));
    const scale = Math.max(0.3, Math.ceil(r * 1.25 * 10) / 10);
    const pctW = Math.min(100, Math.max(0, r / scale * 100));
    const avgX = Math.round(avg / scale * 1000) / 10;
    return { ratio: r, sharePct: Math.round(r * 100), scale, pctW, avgX,
      avgPct: Math.round(avg * 100), passed: pctW >= avgX };
  }

  /* 今日实时汇总（自写实现，口径与参考扩展对齐）：
   * 数据源只有 accountOverviewDailyQuery 的 hourly_backfill（Displayed）与
   * recent 单日汇总；按统计时区当日 [00:00,24:00) 求逐小时桶。
   * 昨日对比只比同一已过时长：asOf=min(概览同步时刻, 最后一桶结束)，
   * 基准按 UTC 日拆段，段内优先 trace 插值/逐小时实测，缺失才按整日比例折算。
   * 首桶晚于零点（覆盖不完整）或冷启动拆分时不给对比，避免拿半截今日比整日昨日。
   * meta = { recent, recentHourly, backfillHourly, todayTrace, syncedAt }。 */
  function aggregateTodayLive(meta, daily, nowMs, zone) {
    const ts = Number.isFinite(nowMs) && Math.abs(nowMs) <= 8.64e15 ? nowMs : Date.now();
    const z = resolveZone(zone);
    const todayDay = tzDayKey(ts, z);
    const prevDay = addDays(todayDay, -1);
    const dayStartMs = tzDayStart(todayDay, z);
    const dayEndMs = tzDayStart(addDays(todayDay, 1), z);
    const prevStartMs = tzDayStart(prevDay, z);
    const recent = (meta && meta.recent && typeof meta.recent === 'object') ? meta.recent : {};
    const recentHourly = (meta && meta.recentHourly && typeof meta.recentHourly === 'object') ? meta.recentHourly : {};
    const backfillHourly = (meta && Array.isArray(meta.backfillHourly)) ? meta.backfillHourly : [];
    const traceMap = (meta && meta.todayTrace && typeof meta.todayTrace === 'object') ? meta.todayTrace : {};
    const dailyMap = daily && typeof daily === 'object' ? daily : {};
    const syncedAt = meta && Number.isFinite(meta.syncedAt) && meta.syncedAt > 0 && meta.syncedAt <= ts ? meta.syncedAt : ts;

    const clampTrace = (arr) => {
      const sorted = (Array.isArray(arr) ? arr : []).filter((p) => p && Number.isFinite(p.ts))
        .map((p) => ({ ts: p.ts, total: Math.max(0, Number(p.total) || 0) })).sort((a, b) => a.ts - b.ts);
      for (let i = 1; i < sorted.length; i++) if (sorted[i].total < sorted[i - 1].total) sorted[i].total = sorted[i - 1].total;
      return sorted;
    };

    // 昨日同期基准：[start,end) 按 UTC 日拆段（daily/recent 都是 UTC 日口径）
    const traceAt = (trace, at) => {
      const i = trace.findIndex((pt) => pt.ts >= at);
      if (i < 0) return null;
      if (trace[i].ts === at) return trace[i].total;
      const left = trace[i - 1];
      if (!left || trace[i].ts - left.ts > HOUR) return null;
      return left.total + (trace[i].total - left.total) * (at - left.ts) / (trace[i].ts - left.ts);
    };
    const hourlySpan = (date, start, end) => {
      const midnight = Date.parse(date + 'T00:00:00Z');
      const raw = backfillHourly.filter((pt) => pt && Number.isFinite(pt.ts) && pt.ts >= midnight && pt.ts < midnight + DAY);
      const hours = raw.length ? raw : (Array.isArray(recentHourly[date]) ? recentHourly[date] : []);
      if (!hours.some((pt) => pt.ts !== midnight)) return null; // 单独 00:00 点可能是整日计数
      // 商店版 core/estimate.js hourlySpan：任一小时 imp 非有限/为负整段
      // 作废（return null 走 trace/比例折算），不钳 0 冒充实测。
      const byHour = new Map(hours.map((pt) => [pt.ts, pt.imp]));
      let value = 0;
      for (let t = Math.floor(start / HOUR) * HOUR; t < end; t += HOUR) {
        const n = byHour.get(t);
        if (!Number.isFinite(n) || n < 0) return null;
        value += n * ((Math.min(t + HOUR, end) - Math.max(t, start)) / HOUR);
      }
      return { value, estimated: !!(start % HOUR || end % HOUR) };
    };
    const partialViews = (date, start, end, full) => {
      const midnight = Date.parse(date + 'T00:00:00Z');
      // 商店版 core/estimate.js partialViews：trace 原样过滤不做单调钳制
      // （钳制只用于 todayTrace 展示 clampMonotonicTrace）；回退的累计值
      // 让 high<low 时 traced 作废、转 hourly/折算，不虚构增量。
      const trace = (Array.isArray(traceMap[date]) ? traceMap[date] : [])
        .filter((pt) => pt && Number.isFinite(pt.ts) && pt.ts >= midnight && pt.ts < midnight + DAY);
      const low = start === midnight ? 0 : traceAt(trace, start);
      const high = end === midnight + DAY ? full : traceAt(trace, end);
      const observed = (at) => at % DAY === 0 || trace.some((pt) => pt.ts === at);
      const traced = Number.isFinite(low) && Number.isFinite(high) && high >= low
        ? { value: high - low, estimated: !observed(start) || !observed(end) } : null;
      if (traced && !traced.estimated) return traced;
      const hourly = hourlySpan(date, start, end);
      return hourly && !hourly.estimated ? hourly : (traced || hourly);
    };
    const matchedBaseline = (start, end) => {
      if (!(end > start)) return null;
      let sum = 0, estimated = false;
      for (let t = start; t < end;) {
        const date = isoUtcDay(t);
        const until = Math.min(Date.parse(date + 'T00:00:00Z') + DAY, end);
        // 商店版 core/estimate.js:112 matchedBaseline：daily 行在但 imp 缺失
        // (null/undefined) 时仍回退 recent（?? 语义），不是整行存在就定案。
        const fullRaw = (dailyMap[date] && dailyMap[date].imp != null) ? dailyMap[date].imp
          : (recent[date] != null ? recent[date] : null);
        const full = fullRaw == null ? null : Number(fullRaw);
        const fraction = (until - t) / DAY;
        const actual = (fraction < 1 || full == null) ? partialViews(date, t, until, full) : null;
        if (actual) { sum += actual.value; estimated = estimated || actual.estimated; }
        else {
          if (!Number.isFinite(full) || full < 0) return null;
          sum += full * fraction;
          estimated = estimated || fraction < 1;
        }
        t = until;
      }
      return { previous: Math.round(sum), estimated };
    };
    const sameTimeYesterday = (date, total, isColdSplitStart, lastHourTs, aligned) => {
      const asOf = lastHourTs == null ? syncedAt : Math.min(syncedAt, lastHourTs + HOUR);
      const elapsed = asOf - dayStartMs;
      const comparable = aligned !== false && !isColdSplitStart && date === todayDay
        && elapsed > 0 && prevStartMs + elapsed <= dayStartMs;
      const baseline = comparable ? matchedBaseline(prevStartMs, prevStartMs + elapsed) : null;
      return {
        date, total, prevDate: addDays(date, -1),
        prevTotal: baseline ? baseline.previous : null,
        prevSameTotal: baseline ? baseline.previous : null,
        prevSameEstimated: baseline ? !!baseline.estimated : false,
        source: lastHourTs != null ? 'hourly' : (tzOffset(ts, z) === 0 ? 'recent' : 'trace'),
        partial: aligned === false || !!isColdSplitStart,
        partialToday: aligned === false,
        estimated: baseline ? !!baseline.estimated : false,
        asOf, isColdSplitStart: !!isColdSplitStart,
      };
    };

    const hourlyByTs = new Map();
    const recentHourlyDays = new Set();
    for (const d of Object.keys(recentHourly)) {
      recentHourlyDays.add(d);
      const arr = Array.isArray(recentHourly[d]) ? recentHourly[d] : [];
      for (const pt of arr) if (pt && Number.isFinite(pt.ts)) hourlyByTs.set(pt.ts, Math.max(0, Number(pt.imp) || 0));
    }
    // backfill 只取当日窗口：历史桶只供昨日基准（matchedBaseline 直读），不进今日求和集，
    // 避免旧响应残留桶把 hasGranularHourly 误判成今日有逐小时数据。
    for (const pt of backfillHourly) {
      if (!pt || !Number.isFinite(pt.ts) || pt.ts < dayStartMs || pt.ts >= dayEndMs) continue;
      const uDay = isoUtcDay(pt.ts);
      if (recentHourlyDays.has(uDay) && hourlyByTs.has(pt.ts)) continue;
      if (!recentHourlyDays.has(uDay)) hourlyByTs.set(pt.ts, Math.max(0, Number(pt.imp) || 0));
    }
    const allHourly = [...hourlyByTs.entries()].sort((a, b) => a[0] - b[0]).map(([hTs, imp]) => ({ ts: hTs, imp }));
    const hasGranularHourly = allHourly.some((pt) => pt.ts >= dayStartMs && pt.ts < dayEndMs && (pt.ts % DAY) !== 0);
    const hasRecent = Object.keys(recent).some((d) => recent[d] != null);
    if (!hasRecent && !hasGranularHourly) return { today: null, todayHourly: [], todayTrace: [] };

    if (hasGranularHourly) {
      const dayPts = allHourly.filter((p) => p.ts >= dayStartMs && p.ts < dayEndMs);
      const recentForDay = Array.isArray(recentHourly[todayDay]) ? recentHourly[todayDay] : null;
      let todayHourly = [], total = 0;
      if (tzOffset(ts, z) === 0 && recentForDay) {
        todayHourly = recentForDay.map((p) => ({ ts: p.ts, imp: Math.max(0, Number(p.imp) || 0) }));
        total = recent[todayDay] != null ? (Number(recent[todayDay]) || 0) : todayHourly.reduce((s, p) => s + p.imp, 0);
      } else if (dayPts.length) {
        const byHour = new Map(dayPts.map((p) => [p.ts, p.imp]));
        for (let t = dayPts[0].ts; t <= dayPts[dayPts.length - 1].ts; t += HOUR) {
          const imp = byHour.get(t) || 0;
          todayHourly.push({ ts: t, imp });
          total += imp;
        }
      }
      let todayTrace = [];
      if (tzOffset(ts, z) === 0 && Array.isArray(traceMap[todayDay]) && traceMap[todayDay].length) {
        todayTrace = clampTrace(traceMap[todayDay]);
      } else if (dayPts.length > 0) {
        let acc = 0;
        todayTrace = dayPts.map((p) => { acc += p.imp; return { ts: p.ts, total: acc }; });
      }
      return {
        today: sameTimeYesterday(todayDay, total, false,
          dayPts.length ? dayPts[dayPts.length - 1].ts : null,
          dayPts.length > 0 && dayPts[0].ts === dayStartMs),
        todayHourly, todayTrace,
      };
    }

    if (tzOffset(ts, z) === 0) {
      const days = Object.keys(recent).filter((d) => recent[d] != null).sort();
      const date = days.length ? days[days.length - 1] : todayDay;
      const total = recent[date] != null ? (Number(recent[date]) || 0) : 0;
      return {
        today: sameTimeYesterday(date, total, false, null, true),
        todayHourly: [], todayTrace: clampTrace(traceMap[date]),
      };
    }

    // 非 UTC 且只有单日汇总：按跨 UTC 日 trace 插值拆分本地今日
    const evalUtc = (uDay) => {
      const pts = clampTrace(traceMap[uDay]);
      const lastTrace = pts.length ? pts[pts.length - 1].total : 0;
      const rVal = recent[uDay] != null ? Math.max(0, Number(recent[uDay]) || 0) : 0;
      const dVal = dailyMap[uDay] != null ? Math.max(0, Number(dailyMap[uDay].imp) || 0) : 0;
      const latestVal = Math.max(rVal, dVal, lastTrace);
      return { pts, latestVal, hasData: recent[uDay] != null || dailyMap[uDay] != null || pts.length > 0 };
    };
    const u0 = isoUtcDay(dayStartMs), u1 = isoUtcDay(dayEndMs - 1);
    const u0Start = Date.parse(u0 + 'T00:00:00Z'), u0End = u0Start + DAY;
    const u1Start = Date.parse(u1 + 'T00:00:00Z');
    const c0 = evalUtc(u0);
    const beforePts = c0.pts.filter((p) => p.ts <= dayStartMs);
    const seg0Pts = c0.pts.filter((p) => p.ts >= dayStartMs && p.ts <= u0End);
    let base0 = 0, seg0Gain = 0, isColdSplitStart = false;
    if (beforePts.length > 0) {
      const lastBefore = beforePts[beforePts.length - 1];
      let nextPt = seg0Pts.length ? seg0Pts[0] : null;
      if (!nextPt) nextPt = { ts: ts >= u0End ? u0End : Math.max(dayStartMs + 1, ts), total: Math.max(lastBefore.total, c0.latestVal) };
      if (lastBefore.ts === dayStartMs || nextPt.ts <= lastBefore.ts) base0 = lastBefore.total;
      else {
        const ratio = Math.max(0, Math.min(1, (dayStartMs - lastBefore.ts) / (nextPt.ts - lastBefore.ts)));
        base0 = lastBefore.total + (nextPt.total - lastBefore.total) * ratio;
      }
      seg0Gain = Math.max(0, Math.round(c0.latestVal - base0));
    } else if (c0.hasData) {
      if (ts < u0End && u0 === todayDay) { base0 = 0; seg0Gain = c0.latestVal; }
      else {
        base0 = seg0Pts.length ? seg0Pts[0].total : c0.latestVal;
        seg0Gain = Math.max(0, Math.round(c0.latestVal - base0));
        if (ts < u0End && u0 !== todayDay) isColdSplitStart = true;
      }
    }
    const seg0Trace = seg0Pts.map((p) => ({ ts: p.ts, total: Math.max(0, Math.round(p.total - base0)) }));
    let seg1Val = 0;
    const seg1Trace = [];
    if (u1 !== u0 && ts >= u0End) {
      const c1 = evalUtc(u1);
      seg1Val = c1.latestVal;
      for (const p of c1.pts) if (p.ts >= u1Start && p.ts < dayEndMs) seg1Trace.push({ ts: p.ts, total: seg0Gain + p.total });
    }
    const total = seg0Gain + seg1Val;
    const todayTrace = clampTrace([...seg0Trace, ...seg1Trace]);
    return {
      today: sameTimeYesterday(todayDay, total, isColdSplitStart, null, beforePts.length > 0),
      todayHourly: [], todayTrace,
    };
  }

  /**
   * 本期蓝V占比（今日估算的参考占比来源）：窗口锚点取数据末端 dataTo，
   * 即 currentWindow(最近发放日, dataTo) 的 [from, dataTo] 已同步日合计，
   * 分母只算已分认证的总曝光（不含 recent 未分认证回填）。
   * 无发放记录 / dataTo 还没进本期窗口 / 分母为 0 时返回 null。
   */
  function sinceShare(daily, payouts, maxKey) {
    const rows = dailyRows(daily, maxKey), pays = payoutRows(payouts);
    if (!rows.length || !pays.length) return null;
    const dataTo = rows[rows.length - 1].key;
    const w = currentWindow(pays[0].date, dataTo);
    if (!w || dataTo < w.from) return null;
    const end = dayTs(dataTo) + DAY;
    const ver = sumRange(rows, dayTs(w.from), end, 'impV');
    const tot = sumRange(rows, dayTs(w.from), end, 'imp');
    if (!(tot.sum > 0)) return null;
    return { share: ver.sum / tot.sum, from: w.from, to: dataTo, payDate: w.payDate,
      impV: ver.sum, imp: tot.sum, days: tot.days };
  }

  /**
   * 主模型：把 daily/payouts 汇成仪表盘展示数据。
   * @param {object} daily
   * @param {Array} payouts
   * @param {number} nowMs
   * @param {object} cycle cycleInfo() 结果，可为 null
   * @param {object} [recent] 同一 overview 响应里的逐小时回填 { 'yyyy-mm-dd': 总曝光 }
   * @param {object} [opts] v1.9.203：{ zone, backfillHourly, todayTrace }，今日实时按时区拆分用
   * @returns {object} 见各字段；无 daily 数据时 hasData=false，数值字段为 null
   */
  function dashboard(daily, payouts, nowMs, cycle, recent, opts) {
    const now = finite(nowMs) == null ? Date.now() : nowMs;
    const zone0 = resolveZone(opts && opts.zone);
    const todayKey0 = tzDayKey(now, zone0);
    const rows = dailyRows(daily, isoUtcDay(now)); // daily 是 UTC 日口径，未来过滤用 UTC 今日
    const pays = payoutRows(payouts);
    const out = {
      hasData: rows.length > 0,
      hasPayouts: pays.length > 0,
      updatedAt: now,
      dayCount: rows.length,
      firstDay: rows.length ? rows[0].key : null,
      lastDay: rows.length ? rows[rows.length - 1].key : null,
      totalPaid: pays.length ? pays.reduce((s, p) => s + p.amount, 0) : null,
      payoutCount: pays.length || null,
      lastPayout: pays[0] || null,
      avgPayout: pays.length ? pays.reduce((s, p) => s + p.amount, 0) / pays.length : null,
      series: payoutSeries(payouts, 8),
      today: null,
      todayLive: null,
      spark: [],
      sparkTotal: [],
      last7: null,
      last90: null,
      cycleViews: null,
      cycleProgress: null,
      verifiedRatio: null,
    };
    const recentRows = [];
    for (const [k, v] of Object.entries(recent || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const ts = dayTs(k), total = finite(v);
      if (Number.isFinite(ts) && total != null && total >= 0) recentRows.push({ key: k, ts, total });
    }
    recentRows.sort((x, y) => x.ts - y.ts);
    if (!rows.length && !recentRows.length) return out;

    // 日度最新一天（保留旧字段与旧测试兼容）
    if (rows.length) {
      const last = rows[rows.length - 1];
      const prev = rows.length > 1 ? rows[rows.length - 2] : null;
      out.today = {
        key: last.key, imp: last.imp, impV: last.impV,
        impVDeltaPct: prev ? deltaPct(last.impV, prev.impV) : null,
        impDeltaPct: prev ? deltaPct(last.imp, prev.imp) : null,
      };
    }

    // 近 7 天 vs 前 7 天；迷你折线只取真实有记录的日期，不把缺数据补成 0。
    let d = rows.length ? rows[rows.length - 1].ts + DAY : Math.floor(now / DAY) * DAY + DAY;
    if (rows.length) {
      const a = sumRange(rows, d - 7 * DAY, d, 'impV');
      const b = sumRange(rows, d - 14 * DAY, d - 7 * DAY, 'impV');
      const at = sumRange(rows, d - 7 * DAY, d, 'imp');
      const bt = sumRange(rows, d - 14 * DAY, d - 7 * DAY, 'imp');
      // 对比基准：近7天与前7天都须满 7 天才给百分比，按两段合计直接比
      // （不再用日均归一化掩盖缺天；缺天时 deltaPct=null，界面显示暂无可比数据）
      const full7 = a.days === 7; // 本期满 7 天即可比（原版 trend7 只查本期 covered）
      // 参考 trend7/compareDays：尾日未走完时，前 7 天基准只折算到同一已过时长，
      // 不拿完整上周和半截本周比。dataTo 已是完整日时 fraction=1。
      const dataToTs = d - DAY;
      // 商店版 core/estimate.js trend7/compareDays：尾日折算以数据
      // 同步时刻 overviewTime 为准，不用墙钟 now（同步滞后时不虚增基准）。
      const syncedAt = opts && finite(opts.syncedAt) != null && opts.syncedAt > 0 && opts.syncedAt <= now
        ? opts.syncedAt : now;
      const tailFrac = dataToTs + DAY > syncedAt ? Math.max(0, Math.min(1, (syncedAt - dataToTs) / DAY)) : 1;
      const prevTailV = (rows.find((r) => r.ts === d - 8 * DAY) || {}).impV || 0;
      const prevTail = (rows.find((r) => r.ts === d - 8 * DAY) || {}).imp || 0;
      const linearV = b.sum - prevTailV + prevTailV * tailFrac;
      const linear = bt.sum - prevTail + prevTail * tailFrac;
      // 商店版 core/estimate.js trend7/compareDays/matchedBaseline：
      // 上期基准优先逐小时/trace 实测折算（imp 缺整日也可由 partialViews
      // 重构），线性比例只是无实测数据时的展示回退，不再决定百分比。
      const cmpAcct = { daily: (daily && typeof daily === 'object') ? daily : {},
        recent: recent || {}, recentHourly: (opts && opts.recentHourly) || {},
        backfillHourly: (opts && opts.backfillHourly) || [],
        todayTrace: (opts && opts.todayTrace) || {} };
      const fromKey = new Date(d - 7 * DAY).toISOString().slice(0, 10);
      const toKey = new Date(d - DAY).toISOString().slice(0, 10);
      const cmpV = full7 ? compareDays(cmpAcct, 'impV', fromKey, toKey, a.sum, 7, syncedAt) : null;
      const cmp = at.days === 7 ? compareDays(cmpAcct, 'imp', fromKey, toKey, at.sum, 7, syncedAt) : null;
      const prevMatchedV = cmpV ? cmpV.previous : linearV;
      const prevMatched = cmp ? cmp.previous : linear;
      out.last7 = {
        impV: a.sum, imp: at.sum, days: a.days,
        prevImpV: b.sum, prevImp: bt.sum, prevDays: b.days,
        prevMatchedImpV: Math.round(prevMatchedV), prevMatchedImp: Math.round(prevMatched),
        matchedEstimated: (cmpV ? cmpV.estimated : tailFrac < 1) || (cmp ? cmp.estimated : false),
        from: new Date(d - 7 * DAY).toISOString().slice(0, 10),
        to: new Date(d - DAY).toISOString().slice(0, 10),
        perDay: a.days ? a.sum / a.days : null,
        deltaPct: cmpV ? deltaPct(a.sum, cmpV.previous) : null,
        impDeltaPct: cmp ? deltaPct(at.sum, cmp.previous) : null,
      };
      out.last90 = {
        impV: sumRange(rows, d - 90 * DAY, d, 'impV').sum,
        imp: sumRange(rows, d - 90 * DAY, d, 'imp').sum,
      };
      const byKey = new Map(rows.map((r) => [r.key, r]));
      out.spark = Array.from({ length: 14 }, (_, i) => {
        const key = new Date(d - (14 - i) * DAY).toISOString().slice(0, 10);
        return { key, value: (byKey.get(key) || {}).impV || 0 };
      });
      out.sparkTotal = Array.from({ length: 14 }, (_, i) => {
        const key = new Date(d - (14 - i) * DAY).toISOString().slice(0, 10);
        return { key, value: (byKey.get(key) || {}).imp || 0 };
      });
    }

    // 今日实时（v1.9.203 对齐参考 aggregateTodayLive）：按用户时区把逐小时回填
    // 汇总到当日 [00:00,24:00)，非 UTC 时区对单日汇总做跨 UTC 日插值拆分。
    // 蓝V曝光按「本期占比优先、近 7 天次之」估算，明确作为参考，不冒充实时分认证数据。
    if (opts && (opts.backfillHourly || opts.zone)) {
      const meta = {
        recent: recent || {},
        recentHourly: opts.recentHourly || {},
        backfillHourly: opts.backfillHourly || [],
        todayTrace: opts.todayTrace || {},
        syncedAt: opts.syncedAt,
      };
      const agg = aggregateTodayLive(meta, daily, now, opts.zone);
      if (agg && agg.today) {
        const since = opts.sinceShare != null ? { share: opts.sinceShare, from: null, to: null }
          : sinceShare(daily, payouts, isoUtcDay(now));
        const share = since && since.share != null ? since.share
          : (out.last7 && out.last7.imp > 0 ? out.last7.impV / out.last7.imp : null);
        const shareSource = since && since.share != null ? 'cycle' : (share != null ? 'last7' : null);
        const t = agg.today;
        const todayKey = tzDayKey(now, resolveZone(opts.zone));
        out.todayLive = {
          date: t.date, total: t.total, prevTotal: t.prevTotal != null ? t.prevTotal : null,
          prevSameTotal: t.prevSameTotal != null ? t.prevSameTotal : null,
          share, shareSource, shareFrom: since ? since.from : null, shareTo: since ? since.to : null,
          shareImpV: since ? since.impV : null, shareImp: since ? since.imp : null,
          estVerified: share != null && share > 0 && t.total != null ? Math.round(t.total * share) : null,
          changePct: t.prevTotal > 0 ? deltaPct(t.total, t.prevTotal) : null,
          isToday: t.date === todayKey,
          isColdSplitStart: !!t.isColdSplitStart,
          partial: !!t.partial, estimated: !!t.estimated, asOf: t.asOf || null,
          source: t.source || null, prevDate: t.prevDate || null,
        };
        out.todayTrace = agg.todayTrace;
        out.todayHourly = agg.todayHourly;
      }
    } else if (recentRows.length) {
      // 兼容未传 opts 的旧调用方：保持 v1.9.202 行为（recent 最后一日总量）。
      const live = recentRows[recentRows.length - 1];
      const prevKey = new Date(live.ts - DAY).toISOString().slice(0, 10);
      const prevDay = rows.find((r) => r.key === prevKey);
      const prevRecent = recentRows.find((r) => r.key === prevKey);
      const prevTotal = prevDay ? prevDay.imp : (prevRecent ? prevRecent.total : null);
      const since = sinceShare(daily, payouts, isoUtcDay(now));
      const share = since && since.share != null ? since.share
        : (out.last7 && out.last7.imp > 0 ? out.last7.impV / out.last7.imp : null);
      const todayKey = new Date(now).toISOString().slice(0, 10);
      out.todayLive = {
        date: live.key, total: live.total, prevTotal, share,
        shareSource: since && since.share != null ? 'cycle' : (share != null ? 'last7' : null),
        shareFrom: since ? since.from : null, shareTo: since ? since.to : null,
        shareImpV: since ? since.impV : null, shareImp: since ? since.imp : null,
        estVerified: share != null && share > 0 ? Math.round(live.total * share) : null,
        changePct: prevTotal > 0 ? deltaPct(live.total, prevTotal) : null,
        isToday: live.key === todayKey,
        isStale: live.ts < dayTs(todayKey) - DAY,
      };
    }

    // 本周期累计与 14 格进度（周期起点由 cycleInfo 给出）
    if (cycle && Number.isFinite(cycle.startMs)) {
      if (rows.length) {
        const c = sumRange(rows, cycle.startMs, Math.min(now, cycle.endMs || now), 'impV');
        const ct = sumRange(rows, cycle.startMs, Math.min(now, cycle.endMs || now), 'imp');
        out.cycleViews = {
          impV: c.sum, imp: ct.sum, days: c.days,
          remainingDays: cycle.remainingDays ?? null,
        };
        out.verifiedRatio = ct.sum > 0 ? c.sum / ct.sum : null;
      }
      const totalDays = finite(cycle.cycleDays) || 14;
      const remain = Math.max(0, finite(cycle.remainingDays) || 0);
      out.cycleProgress = cycleSegments(remain, totalDays);
    }
    return out;
  }

  /**
   * 整期预估：用个人 RPM 区间 × 预计整期认证曝光。
   * 预计整期曝光 = 本周期已累计 + 剩余天数 × 近 7 天日均（无日均则不外推）。
   * bands 缺失或已累计曝光为 0 时返回 null，绝不套固定系数。
   * @param {object} model dashboard() 的返回值
   * @param {object} bands EarningsCore.rpmBands() 返回值 {lo,mid,hi}
   * @param {object} cycle cycleInfo() 返回值
   */
  function projectCycle(model, bands, cycle) {
    if (!model || !model.cycleViews || !bands || !cycle) return null;
    const { lo, mid, hi } = bands;
    if (![lo, mid, hi].every((v) => finite(v) != null && v >= 0)) return null;
    const acc = model.cycleViews.impV;
    if (!(acc > 0)) return null;
    const perDay = model.last7 && model.last7.perDay;
    const remain = Math.max(0, cycle.remainingDaysExact != null ? cycle.remainingDaysExact : (cycle.remainingDays || 0));
    const projectedImpV = perDay > 0 ? acc + perDay * remain : acc;
    const k = projectedImpV / 1000;
    return {
      accumulatedImpV: acc,
      projectedImpV,
      extrapolated: perDay > 0 && remain > 0,
      perDay: perDay > 0 ? perDay : null,
      remainingDaysExact: remain,
      lo: lo * k, mid: mid * k, hi: hi * k,
      soFarMid: mid * (acc / 1000),
    };
  }

  /* ===== 原扩展口径：按发放窗口估算 =====
   * 每期在发放日前第 16 天至第 3 天累计曝光（周二截止，共 14 天），
   * 截止后的曝光计入下一期。窗口内没到的天数按已有日均补全，再乘个人 RPM 区间。 */
  function addDays(key, n) { return new Date(dayTs(key) + n * DAY).toISOString().slice(0, 10); }
  function cycleWindow(payDate) { return { from: addDays(payDate, -16), to: addDays(payDate, -2) }; }

  /** 截至 day 正在累计的那一期窗口（从最近发放日按 14 天步进） */
  function currentWindow(lastPayDate, day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(lastPayDate || ''))) return null;
    let pay = addDays(lastPayDate, 14), w = cycleWindow(pay);
    for (let i = 0; i < 60 && day >= w.to; i++) { pay = addDays(pay, 14); w = cycleWindow(pay); }
    return Object.assign({}, w, { payDate: pay });
  }

  /** 窗口内统计：sum=曝光合计，covered=有记录天数，days=窗口总天数 */
  function rangeStats(rows, fromKey, toKey, field) {
    const from = dayTs(fromKey), to = dayTs(toKey);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return { sum: 0, covered: 0, days: 0 };
    const days = Math.round((to - from) / DAY);
    let sum = 0, covered = 0, lastKey = null;
    for (const r of rows) {
      if (r.ts >= from && r.ts < to) { sum += r[field] || 0; covered++; lastKey = r.key; }
    }
    return { sum, covered, days, lastKey };
  }

  /** 单窗口估算：已累计 + 按日均补全未到天数 → 金额区间 */
  function estimateWindow(rows, w, rpm, fallbackPerDay, projectFull) {
    const r = rangeStats(rows, w.from, w.to, 'impV');
    const rt = rangeStats(rows, w.from, w.to, 'imp');
    let usedImpV = r.sum, projected = false;
    const perDay = r.covered > 0 ? r.sum / r.covered : (fallbackPerDay || 0);
    if (projectFull && r.covered < r.days && perDay > 0) {
      usedImpV = r.sum + (r.days - r.covered) * perDay;
      projected = true;
    }
    // 商店版 core/estimate.js:289-307 estimateWindow：金额用未取整
    // usedImpV 算，只有 projectedImpV 展示字段取整。
    const baseImpV = projected ? Math.round(usedImpV) : r.sum;
    const est = rpm && usedImpV > 0 ? {
      mid: (usedImpV * rpm.mid) / 1000,
      lo: (usedImpV * rpm.lo) / 1000,
      hi: (usedImpV * rpm.hi) / 1000,
    } : null;
    return {
      from: w.from, to: w.to, impV: r.sum, imp: rt.sum,
      projectedImpV: baseImpV, usedImpV: baseImpV,
      remainingDays: Math.max(0, r.days - r.covered),
      projected, perDay, covered: r.covered, days: r.days, lastKey: r.lastKey,
      est, soFar: rpm && r.sum > 0 ? (r.sum * rpm.mid) / 1000 : null,
    };
  }

  /* ===== 本期曝光（商店版 0.1.26 content/view.js:533-583 sincePayout +
   * core/estimate.js:64-148 overviewTime/traceAt/hourlySpan/partialViews/
   * matchedBaseline/compareDays 移植，AGPL-3.0）=====
   * 关键口径：本期窗口只锚「最近发放日 + 数据末端 dataTo」，不看官方下次
   * 发放日、也不锚今天。截止后、发放前（dataTo 还停在截止日）本期仍是
   * 刚封账那期；截止后的新曝光只进累计中（accrual），不抢本期。
   * 环比 = 上期同期（整体前移 14 天），尾日未走完时上期尾日按已过时长
   * 折算（compareDays），本期任一天缺数据则不给百分比。 */
  function traceAt(trace, at) {
    const i = trace.findIndex((pt) => pt.ts >= at);
    if (i < 0) return null;
    const right = trace[i];
    if (right.ts === at) return right.total;
    const left = trace[i - 1];
    if (!left || right.ts - left.ts > HOUR) return null;
    return left.total + (right.total - left.total) * (at - left.ts) / (right.ts - left.ts);
  }
  function hourlySpan(acct, date, start, end) {
    const midnight = dayTs(date);
    const raw = (acct.backfillHourly || []).filter((pt) => pt.ts >= midnight && pt.ts < midnight + DAY);
    const hours = raw.length ? raw : (acct.recentHourly && acct.recentHourly[date]) || [];
    // 单独的 00:00 点也可能是整日计数，不能当成第一小时。
    if (!hours.some((pt) => pt.ts !== midnight)) return null;
    const byHour = new Map(hours.map((pt) => [pt.ts, pt.imp]));
    let value = 0;
    for (let t = Math.floor(start / HOUR) * HOUR; t < end; t += HOUR) {
      const n = byHour.get(t);
      if (!Number.isFinite(n) || n < 0) return null;
      value += n * ((Math.min(t + HOUR, end) - Math.max(t, start)) / HOUR);
    }
    return { value, estimated: !!(start % HOUR || end % HOUR) };
  }
  function partialViews(acct, date, start, end, full) {
    const midnight = dayTs(date);
    const trace = ((acct.todayTrace && acct.todayTrace[date]) || [])
      .filter((pt) => pt.ts >= midnight && pt.ts < midnight + DAY);
    const low = start === midnight ? 0 : traceAt(trace, start);
    const high = end === midnight + DAY ? full : traceAt(trace, end);
    const observed = (at) => at % DAY === 0 || trace.some((pt) => pt.ts === at);
    const traced = Number.isFinite(low) && Number.isFinite(high) && high >= low
      ? { value: high - low, estimated: !observed(start) || !observed(end) } : null;
    if (traced && !traced.estimated) return traced;
    const hourly = hourlySpan(acct, date, start, end);
    return hourly && !hourly.estimated ? hourly : traced || hourly;
  }
  // 按 UTC 日拆分，避免把本地零点和收益周期零点混为一谈。
  function matchedBaseline(acct, key, start, end) {
    if (!(end > start)) return null;
    let sum = 0;
    let estimated = false;
    for (let t = start; t < end;) {
      const date = isoUtcDay(t);
      const until = Math.min(dayTs(date) + DAY, end);
      // 商店版 core/estimate.js:112：acct.daily?.[date]?.[key] ?? recent 回退
      const full = (acct.daily && acct.daily[date] && acct.daily[date][key] != null)
        ? acct.daily[date][key]
        : (key === 'imp' && acct.recent ? acct.recent[date] : null);
      const fraction = (until - t) / DAY;
      const actual = key === 'imp' && (fraction < 1 || full == null) && partialViews(acct, date, t, until, full);
      if (actual) {
        sum += actual.value;
        estimated = estimated || actual.estimated;
      } else {
        if (!Number.isFinite(full) || full < 0) return null;
        sum += full * fraction;
        estimated = estimated || fraction < 1;
      }
      t = until;
    }
    return { previous: Math.round(sum), estimated };
  }
  // 收益周期与七日趋势均按数据日比较。完整日原样相加，只折算尾日。
  function compareDays(acct, key, from, last, current, lag, asOf) {
    const start = dayTs(from);
    const hours = key === 'imp' && !(acct.daily && acct.daily[last])
      ? (acct.recentHourly && acct.recentHourly[last]) : null;
    const lastHour = hours && hours.length ? hours[hours.length - 1].ts : undefined;
    const end = Math.min(dayTs(last) + DAY, asOf, lastHour % DAY ? lastHour + HOUR : Infinity);
    if (end <= dayTs(last)) return null;
    for (let t = start; t < end; t += DAY) {
      const date = isoUtcDay(t);
      // 商店版 core/estimate.js:136 compareDays：同 ?? recent 回退
      const n = (acct.daily && acct.daily[date] && acct.daily[date][key] != null)
        ? acct.daily[date][key]
        : (key === 'imp' && acct.recent ? acct.recent[date] : null);
      if (!Number.isFinite(n) || n < 0) return null;
    }
    const base = matchedBaseline(acct, key, start - lag * DAY, end - lag * DAY);
    if (!base || !base.previous) return null;
    return Object.assign({}, base, { changePct: (current - base.previous) / base.previous, end });
  }

  /**
   * 本期（正在累计、计入下一笔发放）的总曝光与蓝V曝光：从上期周二截止的次日起算。
   * @param {object} acct {daily, recent, recentHourly, backfillHourly, todayTrace}
   * @param {Array} payouts 发放记录（任意序）
   * @param {number} nowMs
   * @param {number} [overviewUpdatedAt] 概览同步时刻（asOf，尾日折算基准）
   */
  function sincePayout(acct, payouts, nowMs, overviewUpdatedAt) {
    const daily = (acct && acct.daily && typeof acct.daily === 'object') ? acct.daily : {};
    const recent = (acct && acct.recent && typeof acct.recent === 'object') ? acct.recent : {};
    const pays = payoutRows(payouts);
    const last = pays[0] || null;
    const nowV = finite(nowMs) == null ? Date.now() : nowMs;
    // dataTo = daily 末端（原版 E.lastDay；未来脏键不进，防窗口被推过截止日）
    const rows = dailyRows(daily, isoUtcDay(nowV));
    const dataTo = rows.length ? rows[rows.length - 1].key : null;
    if (!last || !dataTo) return null;
    const w = currentWindow(last.date, dataTo);
    if (!w || dataTo < w.from) return null;
    const end = addDays(dataTo, 1);
    const tot = rangeStats(rows, w.from, end, 'imp');
    const ver = rangeStats(rows, w.from, end, 'impV');
    let extra = 0;
    let recentTo = null;
    for (const d of Object.keys(recent).sort()) {
      if (d > dataTo && d < w.to) {
        extra += Math.max(0, Number(recent[d]) || 0);
        recentTo = d;
      }
    }
    const total = tot.sum + extra;
    const synced = finite(overviewUpdatedAt);
    const asOf = synced > 0 && synced <= nowV ? synced : nowV; // 原版 overviewTime
    const cmpAcct = { daily, recent,
      recentHourly: (acct && acct.recentHourly) || {},
      backfillHourly: (acct && acct.backfillHourly) || [],
      todayTrace: (acct && acct.todayTrace) || {} };
    return {
      from: w.from, cutoff: addDays(w.to, -1), payDate: w.payDate, dataTo, recentTo,
      total, verified: ver.sum, extra,
      share: tot.sum ? ver.sum / tot.sum : null,
      comparison: {
        from: addDays(w.from, -14), to: addDays(dataTo, -14),
        total: compareDays(cmpAcct, 'imp', w.from, recentTo || dataTo, total, 14, asOf),
        verified: compareDays(cmpAcct, 'impV', w.from, dataTo, ver.sum, 14, asOf),
      },
      days: tot.covered,
      dailyLength: Math.max(0, Math.round((dayTs(end) - dayTs(w.from)) / DAY)),
    };
  }

  /**
   * 完整收益估算模型（对齐原扩展「本期曝光 - 计入 X 发放」明细）。
   * @param {object} daily
   * @param {Array} payouts
   * @param {number} nowMs
   * @param {object} bands  EC.rpmBands()（个人 RPM 区间）或 null
   * @param {object} fallback EC.historyFallbackEst(payouts) 或 null
   * @param {number} fallbackPerDay 近 7 天日均认证曝光
   * @param {string} [officialNextPayDate] X 收益页给出的下次发放日（优先于 14 天步进推断）
   */
  function earningsEstimate(daily, payouts, nowMs, bands, fallback, fallbackPerDay, officialNextPayDate, recent, zone, opts) {
    const nowV = finite(nowMs) == null ? Date.now() : nowMs;
    const today = isoUtcDay(nowV); // daily/窗口是 UTC 日口径；设置时区只管小时级今日实时
    const rows = dailyRows(daily, today), pays = payoutRows(payouts);
    const out = { hasWindow: false, payDate: null, from: null, to: null, toDisplay: null,
      impV: null, imp: null, ratio: null, perDay: null, covered: 0, days: 0,
      remainingDays: 0, projectedImpV: null, usedImpV: null,
      lastKey: null, projected: false, est: null, soFar: null, method: 'none',
      recentExtra: 0, recentExtraFrom: null, recentExtraTo: null,
      rateMid: null, rateLo: null, rateHi: null, rateSamples: 0, rateMode: null,
      rangeFromRates: false, totalAmount: null, totalImpV: null,
      samples: [], confidence: 'none', payDateSource: null, referencePer10k: null, since: null };
    // 本期曝光与预估窗口是两套口径（原版 sincePayout vs earnings.nextEst）：
    // since 只锚最近发放日+dataTo，官方下次发放日滚动/今天越过发放日都不抢本期。
    out.since = sincePayout({ daily, recent: recent || {},
      recentHourly: (opts && opts.recentHourly) || {},
      backfillHourly: (opts && opts.backfillHourly) || [],
      todayTrace: (opts && opts.todayTrace) || {} },
      payouts, nowV, opts && opts.overviewUpdatedAt);
    // 商店版 core/estimate.js REFERENCE_USD_PER_10K=8 + earnings() 门槛：
    // 已开通、无正金额发放、且已知总收益不大于 0（total 未知不阻断，
    // 已知有收益但明细缺失时才不能把账号当首发新用户）。
    const referenceEligible = !pays.some((p) => p.amount > 0) && opts && opts.enrolled === true &&
      !(finite(opts.total) > 0) && !(bands && finite(bands.mid) != null) &&
      !(fallback && finite(fallback.mid) != null && fallback.mid > 0);
    if (!pays.length && !referenceEligible) return out;
    // 商店版 core/estimate.js:321-362 earnings：next=官方下次发放日或
    // 最近发放日+14，不按今天滚动——发放日已过但新发放记录未同步时主预估
    // 仍停在待发放期，直到新记录进来才换期。官方日不晚于最近发放日视为
    // 已被新记录取代（新鲜同步后官方日恒在最近发放日之后），退回 last+14。
    const off = String(officialNextPayDate || '');
    const next = /^\d{4}-\d{2}-\d{2}$/.test(off) && (!pays.length || off > pays[0].date)
      ? off : (pays.length ? addDays(pays[0].date, 14) : null);
    if (!next) return out;
    const w = Object.assign({}, cycleWindow(next),
      { payDate: next, source: next === off ? 'official' : 'inferred' });
    // 截止日（to）过后新曝光进下一期累计（原版 accrual=estimateWindow(
    // cycleWindow(next+14))），与主预估分开算；发放日前后同口径。
    const accumulatingWindow = today >= w.to
      ? Object.assign({}, cycleWindow(addDays(w.payDate, 14)), { payDate: addDays(w.payDate, 14) })
      : null;
    const ew = estimateWindow(rows, w, bands, fallbackPerDay, true);
    out.hasWindow = true;
    out.payDate = w.payDate; out.from = w.from; out.to = w.to; out.toDisplay = addDays(w.to, -1);
    out.payDateSource = w.source;
    // v1.9.203（对齐参考 view.js sincePayout）：本期总曝光 = 日度区间合计 + recent 中
    // 晚于数据末端（dataTo）的逐小时回填——今日仍在不分认证地累计，这段正是「会增长」的部分。
    // daily 已有的日期不重复加（与 parseOverview 的 recent 口径一致）。
    let extra = 0;
    const extraDates = [];
    if (recent && typeof recent === 'object') {
      const dataTo = ew.lastKey || null;
      for (const [d, v] of Object.entries(recent)) {
        const n = Math.max(0, Number(v) || 0);
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today && d < w.to && (!dataTo || d > dataTo) && n > 0) { extra += n; extraDates.push(d); }
      }
    }
    extraDates.sort();
    out.impV = ew.impV; out.imp = ew.imp + extra;
    out.recentExtra = extra;
    // 「其中最近未分认证」明细行用：未分认证回填覆盖的日期范围
    out.recentExtraFrom = extraDates.length ? extraDates[0] : null;
    out.recentExtraTo = extraDates.length ? extraDates[extraDates.length - 1] : null;
    out.ratio = ew.imp > 0 ? ew.impV / ew.imp : null;
    // 占比公式条的分子/分母：只算已分认证部分（不含 recentExtra 未分认证）
    out.shareImpV = ew.impV; out.shareImp = ew.imp; out.dataTo = ew.lastKey;
    out.perDay = ew.perDay > 0 ? ew.perDay : null;
    out.covered = ew.covered; out.days = ew.days; out.lastKey = ew.lastKey;
    out.remainingDays = ew.remainingDays;
    out.projectedImpV = ew.projectedImpV; out.usedImpV = ew.usedImpV;
    out.projected = ew.projected; out.soFar = ew.soFar;
    // 数据置信度只描述「本期已统计天数」，不冒充精度、不编造误差范围
    // 截止后独立「累计中」期：本期窗口已截止（today>=to）但还没发放时，
    // 截止后的曝光已在为下一期累计，单独给出，不混进本期预估。
    out.accumulating = null;
    if (accumulatingWindow) {
      const nw = accumulatingWindow;
      const nr = rangeStats(rows, nw.from, addDays(today, 1), 'impV');
      const nrt = rangeStats(rows, nw.from, addDays(today, 1), 'imp');
      out.accumulating = { from: nw.from, to: nw.to, payDate: nw.payDate,
        impV: nr.sum, imp: nrt.sum + (recent && typeof recent === 'object'
          ? Object.entries(recent).reduce((s2, [d, v]) => s2 + (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= nw.from && d <= today && !(daily && daily[d]) ? Math.max(0, Number(v) || 0) : 0), 0) : 0),
        covered: nr.covered, days: Math.round((dayTs(nw.to) - dayTs(nw.from)) / DAY) };
    }
    out.confidence = ew.covered >= ew.days && ew.days > 0 ? 'full'
      : ew.covered >= 4 ? 'ok' : ew.covered > 0 ? 'low' : 'none';
    if (bands && finite(bands.mid) != null) {
      out.rateMid = bands.mid;
      out.rateLo = finite(bands.lo) != null ? bands.lo : null;
      out.rateHi = finite(bands.hi) != null ? bands.hi : null;
      out.rateMode = bands.mode || null;
      out.samples = Array.isArray(bands.samples) ? bands.samples.slice() : [];
      out.rateSamples = out.samples.length;
      out.totalAmount = finite(bands.totalAmount) != null ? bands.totalAmount : null;
      out.totalImpV = finite(bands.totalImpV) != null ? bands.totalImpV : null;
    }
    if (ew.est) {
      out.est = ew.est; out.method = 'rpm';
      // 区间只有「≥2 期各自单价的 min/max」才算客观区间；单期 ±25% 是参考值，不冒充
      out.rangeFromRates = out.rateSamples >= 2;
    } else if (fallback && finite(fallback.mid) != null && fallback.mid > 0) {
      out.est = { mid: fallback.mid, lo: finite(fallback.lo) != null ? fallback.lo : null,
        hi: finite(fallback.hi) != null ? fallback.hi : null };
      out.method = 'history';
    } else if (referenceEligible) {
      // 商店版 core/estimate.js earnings：referencePer10k 先置 8，
      // projectedImpV>0 才给 est（为 0 时仍展示参考单价、无金额）。
      out.referencePer10k = 8;
      if (ew.projectedImpV > 0) {
        out.est = { mid: ew.projectedImpV / 10000 * 8, lo: null, hi: null };
        out.soFar = ew.impV > 0 ? ew.impV / 10000 * 8 : null;
        out.method = 'reference';
      }
    }
    return out;
  }

  /**
   * 三步算式所需的结构化数值（纯函数，不含文案，便于三语界面与测试复用）。
   * 只在 method='rpm' 时有值；其余情况返回 null，由界面明确说明缺什么。
   */
  function estimateCalc(ee) {
    if (!ee || ee.method !== 'rpm' || !ee.est) return null;
    return {
      samples: (ee.samples || []).map((s) => ({
        date: s.date, from: s.from, to: s.to, amount: s.amount,
        impV: s.impV, covered: s.covered, days: s.days, rpm: s.rpm,
      })),
      totalAmount: ee.totalAmount, totalImpV: ee.totalImpV,
      rateMid: ee.rateMid, rateLo: ee.rateLo, rateHi: ee.rateHi,
      covered: ee.covered, days: ee.days, perDay: ee.perDay,
      impV: ee.impV, usedImpV: ee.usedImpV, projectedImpV: ee.projectedImpV,
      projected: ee.projected, est: ee.est, soFar: ee.soFar,
      rangeFromRates: ee.rangeFromRates, confidence: ee.confidence,
    };
  }

  /**
   * 下次发放预估（显眼主数字的取数逻辑，纯函数）。
   * 优先用个人 RPM 区间 × 预计整期认证曝光；没有 RPM 校准时退到历史到账中位数作参考；
   * 两者都无则 kind='none'，由 UI 明确说明缺什么，绝不编造。
   * @param {object} model dashboard() 返回值
   * @param {object} bands EarningsCore.rpmBands() 或 null
   * @param {Array} payouts 原始打款数组
   * @param {object} cycle cycleInfo() 返回值
   * @param {object} fallback EarningsCore.historyFallbackEst(payouts) 或 null
   * @returns {{kind:'rpm'|'history'|'none',lo:number|null,mid:number|null,hi:number|null,
   *   projectedImpV:number|null,soFarMid:number|null,extrapolated:boolean,sampleCount:number|null}}
   */
  function estimateNext(model, bands, payouts, cycle, fallback) {
    const out = { kind: 'none', lo: null, mid: null, hi: null,
      projectedImpV: null, soFarMid: null, extrapolated: false, sampleCount: null };
    const pj = projectCycle(model, bands, cycle);
    if (pj) {
      out.kind = 'rpm';
      out.lo = pj.lo; out.mid = pj.mid; out.hi = pj.hi;
      out.projectedImpV = pj.projectedImpV;
      out.soFarMid = pj.soFarMid;
      out.extrapolated = !!pj.extrapolated;
      return out;
    }
    // 无 RPM 校准：只把历史到账的中位数当"参考值"，不冒充本期预估，也不伪造区间
    const fb = fallback || (function () {
      const xs = payoutRows(payouts).slice(0, 3).map((p) => p.amount).filter((n) => n > 0);
      if (!xs.length) return null;
      xs.sort((a, b) => a - b);
      return { mid: xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2 };
    })();
    if (fb && finite(fb.mid) != null && fb.mid > 0) {
      out.kind = 'history';
      out.mid = fb.mid;
      out.sampleCount = finite(fb.sampleCount) != null ? fb.sampleCount : null;
    }
    return out;
  }

  /** 柱状图几何：返回每根柱的相对高度（0-1）与标签，供 DOM/Canvas 使用 */
  function bars(series) {
    if (!Array.isArray(series) || !series.length) return [];
    const amt = (p) => (p && Number.isFinite(p.amount) ? p.amount : 0);
    const max = Math.max.apply(null, series.map(amt).concat([1]));
    return series.map((p) => ({ date: p && p.date, amount: amt(p), h: Math.max(0.04, amt(p) / max) }));
  }

  /**
   * 柱状图 + 悬停明细的结构化数据（纯函数，无 DOM/无文案）。
   * statOf 由调用方注入（如 EarningsCore.payoutStats），避免本模块依赖其他核心；
   * 返回每根已发放柱时附上「该期反推单价」统计，数据不足则 stat.hasRate=false 或 stat=null。
   * forecast 描述下次发放预估柱；没有就只有实发柱。高度按含预估柱在内的统一最大值算。
   * @param {object} daily 已同步逐日曝光
   * @param {Array} series payoutSeries() 结果
   * @param {object|null} forecast {date,amount,lo,hi,from,to,toDisplay,impV,projectedImpV,covered,days,
   *   rateMid,rateLo,rateHi,rangeFromRates,projected,soFar}
   * @param {Function} statOf (daily, payout) => stat
   * @returns {Array<{kind:'paid'|'forecast',date,amount,h,stat?,detail?}>}
   */
  function chartBars(daily, series, forecast, statOf) {
    const paid = (Array.isArray(series) ? series : []).filter((p) =>
      p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) && finite(p.amount) != null && p.amount >= 0);
    const items = paid.map((p) => ({
      kind: 'paid', date: String(p.date), amount: Number(p.amount),
      stat: typeof statOf === 'function' ? statOf(daily, p) : null,
    }));
    if (forecast && /^\d{4}-\d{2}-\d{2}$/.test(String(forecast.date || '')) &&
        finite(forecast.amount) != null && forecast.amount > 0) {
      items.push({
        kind: 'forecast', date: String(forecast.date), amount: Number(forecast.amount),
        detail: {
          lo: finite(forecast.lo), hi: finite(forecast.hi),
          from: forecast.from || null, to: forecast.to || null, toDisplay: forecast.toDisplay || null,
          impV: finite(forecast.impV), projectedImpV: finite(forecast.projectedImpV),
          covered: finite(forecast.covered), days: finite(forecast.days),
          rateMid: finite(forecast.rateMid), rateLo: finite(forecast.rateLo), rateHi: finite(forecast.rateHi),
          rangeFromRates: !!forecast.rangeFromRates, projected: !!forecast.projected,
          soFar: finite(forecast.soFar),
        },
      });
    }
    if (!items.length) return [];
    // 高度用统一最大值，预估柱与实发柱可直接比高低，不各自归一化
    const max = Math.max.apply(null, items.map((x) => x.amount).concat([1]));
    return items.map((x) => Object.assign({}, x, { h: Math.max(0.04, x.amount / max) }));
  }


  /* ===== 发薪到账庆祝（对齐 XGuru 0.1.24 core/estimate.js:946-1075、core/store.js:440-487，AGPL-3.0）
   * calibrate/payoutStats/historyFallbackEst 用咱们 EarningsCore 等价实现
   * （rpmBands 返回扁平 {mid,lo,hi}，其余字段同名）；estimateWindow 反推按原版
   * 未取整 usedImpV 口径复刻（咱们 estimateWindow 展示口径取整，不混用）。 */
  function EC() { return (root.XAM && root.XAM.EarningsCore) || null; }
  function diffDays(a, b) { return Math.round((dayTs(b) - dayTs(a)) / DAY); }

  /** 判定当前是否处于预计发放日附近（发放日当天+次日；原版注释写 +2，代码只认 0/1，照代码） */
  function isInPayoutWindow(nextPayDate, now, tz) {
    if (!nextPayDate) return false;
    const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const today = tzDayKey(ts, resolveZone(tz));
    const diff = diffDays(nextPayDate, today);
    return diff === 0 || diff === 1;
  }

  /**
   * 计算单笔已发收益与发薪前预估之间的差异：
   * 1) 优先使用发放前冻结的预估快照（payDate 与实际发放日差 ≤3 天）；
   * 2) 否则用该期之前的历史发薪记录重算校准单价并反推当期预估；
   * 3) 再否则历史均值（中位数）兜底。
   */
  function computePayoutVariance(daily, payouts, targetPayout, snapshot) {
    if (!targetPayout || !targetPayout.date || !(Number(targetPayout.amount) > 0)) return null;
    const ec = EC();
    const actual = Number(targetPayout.amount);
    const w = cycleWindow(targetPayout.date);
    const st = ec && ec.payoutStats ? ec.payoutStats(daily || {}, targetPayout) : null;

    let est = null;
    if (
      snapshot &&
      Number.isFinite(Number(snapshot.mid)) &&
      Number(snapshot.mid) > 0 &&
      (!snapshot.payDate || Math.abs(diffDays(snapshot.payDate, targetPayout.date)) <= 3)
    ) {
      est = {
        mid: Number(snapshot.mid),
        lo: snapshot.lo != null && Number.isFinite(Number(snapshot.lo)) ? Number(snapshot.lo) : null,
        hi: snapshot.hi != null && Number.isFinite(Number(snapshot.hi)) ? Number(snapshot.hi) : null,
        source: 'snapshot',
      };
    } else {
      const earlier = (payouts || []).filter((p) => p && p.date && p.date < targetPayout.date && Number(p.amount) > 0)
        .slice().sort((a, b) => (a.date < b.date ? 1 : -1));
      const bands = ec && ec.rpmBands ? ec.rpmBands(daily || {}, earlier) : null;
      if (bands && bands.mid > 0) {
        // 原版 estimateWindow(daily, w, calib.rpm, 0, true)：未取整 usedImpV × 单价
        const rows = dailyRows(daily || {});
        const r = rangeStats(rows, w.from, w.to, 'impV');
        let usedImpV = r.sum;
        if (r.covered < r.days) {
          const perDay = r.covered > 0 ? r.sum / r.covered : 0;
          if (perDay > 0) usedImpV = r.sum + (r.days - r.covered) * perDay;
        }
        if (usedImpV > 0) {
          est = { mid: (usedImpV * bands.mid) / 1000, lo: (usedImpV * bands.lo) / 1000, hi: (usedImpV * bands.hi) / 1000, source: 'recomputed' };
        }
      }
      if (!est && earlier.length && ec && ec.historyFallbackEst) {
        const hist = ec.historyFallbackEst(earlier);
        if (hist && Number.isFinite(hist.mid) && hist.mid > 0) {
          est = { mid: hist.mid, lo: hist.lo != null ? hist.lo : null, hi: hist.hi != null ? hist.hi : null, source: 'history' };
        }
      }
    }

    const estimated = est ? est.mid : null;
    const lo = est ? est.lo : null;
    const hi = est ? est.hi : null;
    const delta = estimated != null ? Math.round((actual - estimated) * 100) / 100 : null;
    const deltaPct = estimated != null && estimated > 0 && delta != null ? delta / estimated : null;
    const status = estimated == null
      ? 'no_estimate'
      : delta > 0.005
        ? 'above'
        : delta < -0.005
          ? 'below'
          : 'match';
    const tier = status === 'above'
      ? (deltaPct >= 0.25 ? 'surge' : deltaPct >= 0.10 ? 'notable' : 'slight')
      : 'plain';

    return {
      payDate: targetPayout.date,
      actual,
      estimated,
      lo,
      hi,
      delta,
      deltaPct,
      status,
      tier,
      from: w.from,
      to: addDays(w.to, -1),
      impV: st ? st.rawImpV : null,
      imp: st ? st.rawImp : null,
      share: st && st.rawImp > 0 ? st.rawImpV / st.rawImp : null,
      covered: st ? st.covered : 0,
      days: 14,
      actualRpmV: st ? st.rpmV : null,
      source: est ? est.source : 'none',
    };
  }

  /**
   * 检测是否出现待庆祝的新一笔收益发放记录（防止首次安装把老记录当成刚到账）。
   * prevOcr/nextOcr 形状 {status,payouts,nextPayoutDate}（咱们 meta 同名同形）。
   */
  function detectNewPayoutArrival(prevOcr, nextOcr, celebratedMap, now, tz) {
    const hadBaseline = !!(
      prevOcr &&
      prevOcr.status === 'enrolled' &&
      ((Array.isArray(prevOcr.payouts) && prevOcr.payouts.length > 0) || prevOcr.nextPayoutDate)
    );
    if (!hadBaseline) return null;
    if (!nextOcr || !Array.isArray(nextOcr.payouts) || !nextOcr.payouts.length) return null;

    const prevDates = new Set((prevOcr.payouts || []).map((p) => p && p.date).filter(Boolean));
    const latestPrevDate = (prevOcr.payouts || []).map((p) => p && p.date).filter(Boolean).sort().pop() || '';
    const celebrated = celebratedMap && typeof celebratedMap === 'object' ? celebratedMap : {};
    const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const today = tzDayKey(ts, resolveZone(tz));

    const sorted = nextOcr.payouts
      .filter((p) => p && p.date && Number(p.amount) > 0)
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    for (const p of sorted) {
      if (prevDates.has(p.date) || celebrated[p.date]) continue;
      const age = diffDays(p.date, today);
      if (age < -1 || age > 7) continue;
      if (prevOcr.nextPayoutDate) {
        const expectedDiff = diffDays(prevOcr.nextPayoutDate, p.date);
        if ((expectedDiff < -2 || expectedDiff > 5) && !(p.date > latestPrevDate)) continue;
      }
      return { date: p.date, amount: Number(p.amount) };
    }
    return null;
  }

  /**
   * 同步时冻结下一期预估快照（原版 store.recordEstimateSnapshot；acct→咱们 meta，
   * e.next/nextEst→earningsEstimate 的 payDate/est，calib.rpm.mid→rateMid，
   * fromHistory→method==='history'）。满 14 天的非历史快照不被回退覆盖；保留 6 期。
   */
  function recordEstimateSnapshot(meta, ee, now) {
    if (!meta || meta.status !== 'enrolled') return meta;
    if (!ee || !ee.payDate || !ee.est || !(Number(ee.est.mid) > 0)) return meta;
    const alreadyPaid = (meta.payouts || []).some((p) => p && p.date === ee.payDate);
    if (alreadyPaid) return meta;
    meta.payoutEstimateSnapshots = meta.payoutEstimateSnapshots && typeof meta.payoutEstimateSnapshots === 'object'
      ? meta.payoutEstimateSnapshots
      : {};
    const fromHistory = ee.method === 'history';
    const prev = meta.payoutEstimateSnapshots[ee.payDate];
    // 0.1.30 store.recordEstimateSnapshot：发放日已到的旧快照冻结不覆盖
    const nowMs = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    if (prev && prev.updatedAt < Date.parse(ee.payDate) && nowMs >= Date.parse(ee.payDate)) return meta;
    if (prev && !prev.fromHistory && Number(prev.covered || 0) >= 14 && (fromHistory || Number(ee.covered || 0) < 14)) {
      return meta;
    }
    meta.payoutEstimateSnapshots[ee.payDate] = {
      payDate: ee.payDate,
      mid: Number(ee.est.mid),
      lo: ee.est.lo != null && Number.isFinite(Number(ee.est.lo)) ? Number(ee.est.lo) : null,
      hi: ee.est.hi != null && Number.isFinite(Number(ee.est.hi)) ? Number(ee.est.hi) : null,
      impV: Number(ee.impV || 0),
      projectedImpV: Number(ee.projectedImpV || ee.impV || 0),
      covered: Number(ee.covered || 0),
      days: Number(ee.days || 14),
      fromHistory,
      rpmMid: ee.rateMid != null && Number.isFinite(Number(ee.rateMid)) ? Number(ee.rateMid) : null,
      // 0.1.30 快照新增字段（calib.rpm.lo/hi/mode、referencePer10k/perDay/projected/forecastVersion）
      rpmLo: ee.rateLo != null && Number.isFinite(Number(ee.rateLo)) ? Number(ee.rateLo) : null,
      rpmHi: ee.rateHi != null && Number.isFinite(Number(ee.rateHi)) ? Number(ee.rateHi) : null,
      calibrationMode: ee.rateMode != null ? ee.rateMode : null,
      referencePer10k: ee.referencePer10k != null ? ee.referencePer10k : null,
      perDay: ee.perDay != null ? ee.perDay : null,
      projected: !!ee.projected,
      forecastVersion: (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest)
        ? (chrome.runtime.getManifest().version || null) : null,
      from: ee.from || null,
      to: ee.to || null,
      updatedAt: typeof now === 'number' && Number.isFinite(now) ? now : Date.now(),
    };
    const keys = Object.keys(meta.payoutEstimateSnapshots).sort().reverse();
    for (const k of keys.slice(6)) delete meta.payoutEstimateSnapshots[k];
    return meta;
  }

  /** 标记某期已庆祝（防重弹；原版 store.markPayoutCelebrated，保留 12 期） */
  function markPayoutCelebrated(meta, payDate, extra, now) {
    if (!meta || !payDate) return meta;
    meta.celebratedPayouts = meta.celebratedPayouts && typeof meta.celebratedPayouts === 'object'
      ? meta.celebratedPayouts
      : {};
    meta.celebratedPayouts[payDate] = Object.assign(
      { payDate, seenAt: typeof now === 'number' && Number.isFinite(now) ? now : Date.now() },
      extra && typeof extra === 'object' ? extra : {}
    );
    const keys = Object.keys(meta.celebratedPayouts).sort().reverse();
    for (const k of keys.slice(12)) delete meta.celebratedPayouts[k];
    return meta;
  }

  const api = { dailyRows, payoutRows, payoutSeries, sumRange, deltaPct, dashboard, projectCycle, estimateNext,
    addDays, cycleWindow, currentWindow, rangeStats, estimateWindow, earningsEstimate, estimateCalc, bars, chartBars,
    cycleSegments, sparkline, ratioBar, aggregateTodayLive, sinceShare, sincePayout, compareDays, DAY,
    diffDays, isInPayoutWindow, computePayoutVariance, detectNewPayoutArrival,
    recordEstimateSnapshot, markPayoutCelebrated };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.EarningsDashboardCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
