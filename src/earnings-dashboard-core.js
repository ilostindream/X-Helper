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
  const finite = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const dayTs = (k) => Date.parse(k + 'T00:00:00Z');
  const clamp = (n) => Math.max(0, n);

  /** 归一化 daily → 按日期升序的数组；非法键/值一律丢弃 */
  function dailyRows(daily) {
    if (!daily || typeof daily !== 'object') return [];
    const rows = [];
    for (const [k, v] of Object.entries(daily)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      const ts = dayTs(k);
      if (!Number.isFinite(ts)) continue;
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
      if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(String(p.date || ''))) continue;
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
    for (const r of rows) {
      if (r.ts >= fromTs && r.ts < toTs) { sum += r[field] || 0; days++; }
    }
    return { sum, days };
  }

  /** 相对变化率：无基线（旧值为 0）返回 null，不编造百分比 */
  function deltaPct(cur, prev) {
    if (!(prev > 0)) return null;
    return (cur - prev) / prev * 100;
  }

  /**
   * 主模型：把 daily/payouts 汇成仪表盘展示数据。
   * @param {object} daily
   * @param {Array} payouts
   * @param {number} nowMs
   * @param {object} cycle cycleInfo() 结果，可为 null
   * @returns {object} 见各字段；无 daily 数据时 hasData=false，数值字段为 null
   */
  function dashboard(daily, payouts, nowMs, cycle) {
    const now = finite(nowMs) == null ? Date.now() : nowMs;
    const rows = dailyRows(daily);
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
      last7: null,
      last90: null,
      cycleViews: null,
      verifiedRatio: null,
    };
    if (!rows.length) return out;

    // 今日实时：取最新有数据的一天，对比前一天
    const last = rows[rows.length - 1];
    const prev = rows.length > 1 ? rows[rows.length - 2] : null;
    out.today = {
      key: last.key, imp: last.imp, impV: last.impV,
      impVDeltaPct: prev ? deltaPct(last.impV, prev.impV) : null,
    };

    // 近 7 天 vs 前 7 天
    const d = last.ts + DAY; // 用最后一个有数据的次日作上界，避免"今天还没数据"造成的空窗
    const a = sumRange(rows, d - 7 * DAY, d, 'impV');
    const b = sumRange(rows, d - 14 * DAY, d - 7 * DAY, 'impV');
    const at = sumRange(rows, d - 7 * DAY, d, 'imp');
    out.last7 = {
      impV: a.sum, imp: at.sum, days: a.days,
      perDay: a.days ? a.sum / a.days : null,
      deltaPct: b.days ? deltaPct(a.sum / a.days, b.sum / b.days) : null,
    };
    out.last90 = { impV: sumRange(rows, d - 90 * DAY, d, 'impV').sum };

    // 本周期累计（周期起点由 cycleInfo 给出）
    if (cycle && Number.isFinite(cycle.startMs)) {
      const c = sumRange(rows, cycle.startMs, Math.min(now, cycle.endMs || now), 'impV');
      const ct = sumRange(rows, cycle.startMs, Math.min(now, cycle.endMs || now), 'imp');
      out.cycleViews = {
        impV: c.sum, imp: ct.sum, days: c.days,
        remainingDays: cycle.remainingDays ?? null,
      };
      out.verifiedRatio = ct.sum > 0 ? c.sum / ct.sum : null;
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
    const est = rpm && usedImpV > 0 ? {
      mid: (usedImpV * rpm.mid) / 1000,
      lo: (usedImpV * rpm.lo) / 1000,
      hi: (usedImpV * rpm.hi) / 1000,
    } : null;
    return {
      from: w.from, to: w.to, impV: r.sum, imp: rt.sum,
      projectedImpV: projected ? Math.round(usedImpV) : r.sum,
      projected, perDay, covered: r.covered, days: r.days, lastKey: r.lastKey,
      est, soFar: rpm && r.sum > 0 ? (r.sum * rpm.mid) / 1000 : null,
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
   */
  function earningsEstimate(daily, payouts, nowMs, bands, fallback, fallbackPerDay) {
    const rows = dailyRows(daily), pays = payoutRows(payouts);
    const today = new Date(finite(nowMs) == null ? Date.now() : nowMs).toISOString().slice(0, 10);
    const out = { hasWindow: false, payDate: null, from: null, to: null, toDisplay: null,
      impV: null, imp: null, ratio: null, perDay: null, covered: 0, days: 0,
      lastKey: null, projected: false, est: null, soFar: null, method: 'none' };
    if (!pays.length) return out;
    const w = currentWindow(pays[0].date, today);
    if (!w) return out;
    const ew = estimateWindow(rows, w, bands, fallbackPerDay, true);
    out.hasWindow = true;
    out.payDate = w.payDate; out.from = w.from; out.to = w.to; out.toDisplay = addDays(w.to, -1);
    out.impV = ew.impV; out.imp = ew.imp;
    out.ratio = ew.imp > 0 ? ew.impV / ew.imp : null;
    out.perDay = ew.perDay > 0 ? ew.perDay : null;
    out.covered = ew.covered; out.days = ew.days; out.lastKey = ew.lastKey;
    out.projected = ew.projected; out.soFar = ew.soFar;
    if (ew.est) { out.est = ew.est; out.method = 'rpm'; }
    else if (fallback && finite(fallback.mid) != null && fallback.mid > 0) {
      out.est = { mid: fallback.mid, lo: finite(fallback.lo) != null ? fallback.lo : null,
        hi: finite(fallback.hi) != null ? fallback.hi : null };
      out.method = 'history';
    }
    return out;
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
    const max = Math.max.apply(null, series.map((p) => p.amount).concat([1]));
    return series.map((p) => ({ date: p.date, amount: p.amount, h: Math.max(0.04, p.amount / max) }));
  }

  const api = { dailyRows, payoutRows, payoutSeries, sumRange, deltaPct, dashboard, projectCycle, estimateNext,
    addDays, cycleWindow, currentWindow, rangeStats, estimateWindow, earningsEstimate, bars, DAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.EarningsDashboardCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
