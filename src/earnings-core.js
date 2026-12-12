/* 收益助手 · 纯逻辑层
 *
 * 只放无 DOM、无网络、无存储的纯函数：创作者收益资格进度、14 天打款周期、
 * 用用户自己的历史打款校准 RPM、金额预估、帖子洞察、粘贴文本解析。
 * 暴露在 window.XAM.EarningsCore，供渲染层调用；Node 下 module.exports（供测试）。
 *
 * 诚实原则：没有增速就不估达标天数（null），没有历史样本就不估 RPM（null），
 * 缺 RPM 就不估金额（null）——绝不用行业均值之类的外部数字冒充用户自己的数据。
 */
(function (root) {
  const DAY_MS = 86400000;

  // ---- 资格门槛（X 创作者收益分成公开门槛，改版时只改这里）----
  const THRESHOLDS = {
    verifiedFollowers: 500,          // 认证（Premium）粉丝数
    verifiedImpressions90d: 500000,  // 近 90 天认证用户浏览量
    premiumRequired: true,           // 必须订阅 Premium
  };

  // ---- 打款周期锚点（可校准）----
  // X 收益为 14 天一周期、周二截点。此锚点取一个周二 00:00 UTC 作为某个周期的
  // 截点（即下一周期起点），之后每 14 天滚动。若与用户实际到账/截点日期对不上
  // （时区或官方调整），只需把 CYCLE_ANCHOR_MS 改到任意一个真实截点时刻，
  // 其余计算不变。周期区间为 [startMs, endMs)，endMs 即截点本身。
  const CYCLE_DAYS = 14;
  const CYCLE_ANCHOR_MS = Date.UTC(2024, 0, 2); // 2024-01-02 是周二

  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  // 计数类输入：非有限 / 负数一律按 0 处理（缺数据不等于负数据）
  const count = (v) => (finite(v) && v > 0 ? v : 0);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  /**
   * 资格进度。
   * @param {{premium?:boolean, verifiedFollowers?:number,
   *          verifiedImpressions90d?:number, dailyVerifiedImpressions?:number}} input
   *        dailyVerifiedImpressions 为用户近期日均认证浏览（增速），可缺省。
   * @returns {{
   *   eligible:boolean,
   *   premium:{required:true, met:boolean, progress:number},
   *   verifiedFollowers:{current:number, threshold:number, progress:number, met:boolean, remaining:number},
   *   verifiedImpressions90d:{current:number, threshold:number, progress:number, met:boolean,
   *     remaining:number, dailyVerifiedImpressions:(number|null), estimatedDaysToThreshold:(number|null)},
   *   progress:{premium:number, verifiedFollowers:number, verifiedImpressions90d:number},
   *   estimatedDays:(number|null)
   * }} progress 均为 0-1；estimatedDays 为整体预计达标天数：已达标 0；
   *    只有浏览量未达标且给了正增速时才估（线性外推，未计 90 天窗口滚动过期）；
   *    粉丝/Premium 未达标或无增速时为 null，不编造。
   */
  function eligibility(input) {
    const o = input || {};
    const premiumMet = o.premium === true;
    const followers = count(o.verifiedFollowers);
    const impressions = count(o.verifiedImpressions90d);
    const daily = finite(o.dailyVerifiedImpressions) && o.dailyVerifiedImpressions > 0
      ? o.dailyVerifiedImpressions : null;

    const fT = THRESHOLDS.verifiedFollowers;
    const iT = THRESHOLDS.verifiedImpressions90d;
    const followersMet = followers >= fT;
    const impressionsMet = impressions >= iT;
    const eligible = premiumMet && followersMet && impressionsMet;

    const impressionsRemaining = Math.max(0, iT - impressions);
    const estimatedDaysToThreshold = impressionsMet
      ? 0
      : daily !== null ? Math.ceil(impressionsRemaining / daily) : null;

    // 整体天数：其余门槛都已满足、只差浏览量时才有意义
    const estimatedDays = eligible
      ? 0
      : premiumMet && followersMet ? estimatedDaysToThreshold : null;

    const premium = { required: true, met: premiumMet, progress: premiumMet ? 1 : 0 };
    const vf = {
      current: followers, threshold: fT,
      progress: clamp01(followers / fT), met: followersMet,
      remaining: Math.max(0, fT - followers),
    };
    const vi = {
      current: impressions, threshold: iT,
      progress: clamp01(impressions / iT), met: impressionsMet,
      remaining: impressionsRemaining,
      dailyVerifiedImpressions: daily,
      estimatedDaysToThreshold,
    };
    return {
      eligible,
      premium,
      verifiedFollowers: vf,
      verifiedImpressions90d: vi,
      progress: {
        premium: premium.progress,
        verifiedFollowers: vf.progress,
        verifiedImpressions90d: vi.progress,
      },
      estimatedDays,
    };
  }

  /**
   * 当前打款周期。
   * @param {number} [nowMs] 缺省为 Date.now()；传入非有限值返回 null。
   * @returns {null|{startMs:number, endMs:number, cutoffMs:number, nextCutoffMs:number,
   *   cycleDays:number, anchorMs:number, elapsedMs:number, remainingMs:number,
   *   remainingDays:number, remainingDaysExact:number, progress:number}}
   *   remainingDays 为向上取整的剩余天数（截点当天为 1，刚过截点为 14）；
   *   progress 为周期进度 0-1。恰在截点时刻视为新周期开始。
   */
  function cycleInfo(nowMs) {
    const now = nowMs === undefined ? Date.now() : nowMs;
    if (!finite(now)) return null;
    const span = CYCLE_DAYS * DAY_MS;
    const idx = Math.floor((now - CYCLE_ANCHOR_MS) / span);
    const startMs = CYCLE_ANCHOR_MS + idx * span;
    const endMs = startMs + span;
    const elapsedMs = now - startMs;
    const remainingMs = endMs - now;
    return {
      startMs,
      endMs,
      cutoffMs: endMs,
      nextCutoffMs: endMs,
      cycleDays: CYCLE_DAYS,
      anchorMs: CYCLE_ANCHOR_MS,
      elapsedMs,
      remainingMs,
      remainingDays: Math.ceil(remainingMs / DAY_MS),
      remainingDaysExact: remainingMs / DAY_MS,
      progress: clamp01(elapsedMs / span),
    };
  }

  /**
   * 用用户自己的历史打款校准 RPM（每千认证浏览的美元收入）。
   * @param {Array<{amount:number, verifiedViews:number}>} history
   *        只用有效行：amount 为有限非负数、verifiedViews 为有限正数，其余行忽略。
   * @returns {null|{rpm:number, sampleCount:number, totalAmount:number,
   *   totalVerifiedViews:number, rows:Array<object>}}
   *   无有效样本返回 null，不估算。rpm 按总量加权（总金额/总浏览×1000），
   *   不是各行 RPM 的简单平均；rows 为有效行明细（保留原字段，附每行 rpm）。
   */
  function rpmCalibration(history) {
    if (!Array.isArray(history)) return null;
    const rows = [];
    let totalAmount = 0;
    let totalVerifiedViews = 0;
    for (const h of history) {
      if (!h || typeof h !== 'object') continue;
      const amount = h.amount;
      const views = h.verifiedViews;
      if (!finite(amount) || amount < 0 || !finite(views) || views <= 0) continue;
      totalAmount += amount;
      totalVerifiedViews += views;
      rows.push(Object.assign({}, h, { amount, verifiedViews: views, rpm: (amount / views) * 1000 }));
    }
    if (!rows.length || totalVerifiedViews <= 0) return null;
    return {
      rpm: (totalAmount / totalVerifiedViews) * 1000,
      sampleCount: rows.length,
      totalAmount,
      totalVerifiedViews,
      rows,
    };
  }

  /**
   * 按校准 RPM 预估金额。
   * @param {{rpm?:number, currentVerifiedViews?:number}} input
   * @returns {number|null} 预估金额（美元）；缺 RPM / RPM 无效 / 浏览量无效返回 null。
   *   rpm 为 0 是有效校准结果，返回 0。
   */
  function estimate(input) {
    const o = input || {};
    if (!finite(o.rpm) || o.rpm < 0) return null;
    if (!finite(o.currentVerifiedViews) || o.currentVerifiedViews < 0) return null;
    return (o.rpm * o.currentVerifiedViews) / 1000;
  }

  function toMs(v) {
    if (finite(v)) return v;
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'string' && v.trim()) {
      const t = Date.parse(v);
      return Number.isFinite(t) ? t : NaN;
    }
    return NaN;
  }

  /**
   * 窗口内帖子洞察。
   * @param {Array<{id?:*, text?:string, views?:number, likes?:number, replies?:number,
   *   reposts?:number, createdAt:(number|string|Date), hasMedia?:boolean, isReply?:boolean}>} posts
   * @param {number} [windowDays=30] 窗口天数，区间 [now-windowDays, now]（含两端），未来帖排除。
   * @param {number} [nowMs] 缺省为 Date.now()。
   * @returns {{windowDays:number, nowMs:number, count:number, totalViews:number,
   *   topByViews:Array<object>, topByEngagementRate:Array<object>,
   *   bestHour:(null|{hour:number, posts:number, totalViews:number, avgViews:number}),
   *   hourBuckets:Array<{hour:number, posts:number, totalViews:number, avgViews:number}>,
   *   mediaShare:(number|null), mediaPosts:number,
   *   replyViewShare:(number|null), replyViews:number}}
   *   Top 均为至多 5 条（原字段 + interactions + engagementRate，浏览为 0 时后者 null）；
   *   互动率 = (likes+replies+reposts)/views，只排 views>0 的帖；
   *   bestHour 按本地小时桶的平均浏览取最高（并列时总浏览、帖数多者优先，再取小小时）；
   *   mediaShare 为带媒体帖占比（无帖时 null），replyViewShare 为回复帖浏览占总浏览比
   *   （总浏览为 0 时 null）。无效日期的帖不计入。
   */
  function topInsights(posts, windowDays, nowMs) {
    const wd = finite(windowDays) && windowDays > 0 ? windowDays : 30;
    const now = finite(nowMs) ? nowMs : Date.now();
    const from = now - wd * DAY_MS;

    const rows = [];
    if (Array.isArray(posts)) {
      for (const p of posts) {
        if (!p || typeof p !== 'object') continue;
        const t = toMs(p.createdAt);
        if (!Number.isFinite(t) || t < from || t > now) continue;
        const views = count(p.views);
        const interactions = count(p.likes) + count(p.replies) + count(p.reposts);
        rows.push(Object.assign({}, p, {
          views,
          likes: count(p.likes),
          replies: count(p.replies),
          reposts: count(p.reposts),
          createdAtMs: t,
          interactions,
          engagementRate: views > 0 ? interactions / views : null,
          hasMedia: p.hasMedia === true,
          isReply: p.isReply === true,
        }));
      }
    }

    const byId = (a, b) => String(a.id == null ? '' : a.id).localeCompare(String(b.id == null ? '' : b.id));
    const topByViews = rows.slice()
      .sort((a, b) => b.views - a.views
        || (b.engagementRate || 0) - (a.engagementRate || 0)
        || b.createdAtMs - a.createdAtMs || byId(a, b))
      .slice(0, 5);
    const topByEngagementRate = rows
      .filter((r) => r.engagementRate !== null)
      .sort((a, b) => b.engagementRate - a.engagementRate
        || b.views - a.views || b.createdAtMs - a.createdAtMs || byId(a, b))
      .slice(0, 5);

    const buckets = new Map();
    let totalViews = 0;
    let mediaPosts = 0;
    let replyViews = 0;
    for (const r of rows) {
      totalViews += r.views;
      if (r.hasMedia) mediaPosts++;
      if (r.isReply) replyViews += r.views;
      const hour = new Date(r.createdAtMs).getHours(); // 本地时区小时
      const b = buckets.get(hour) || { hour, posts: 0, totalViews: 0, avgViews: 0 };
      b.posts++;
      b.totalViews += r.views;
      buckets.set(hour, b);
    }
    const hourBuckets = Array.from(buckets.values())
      .map((b) => ({ hour: b.hour, posts: b.posts, totalViews: b.totalViews, avgViews: b.totalViews / b.posts }))
      .sort((a, b) => a.hour - b.hour);
    const bestHour = hourBuckets.length
      ? hourBuckets.slice().sort((a, b) => b.avgViews - a.avgViews
          || b.totalViews - a.totalViews || b.posts - a.posts || a.hour - b.hour)[0]
      : null;

    return {
      windowDays: wd,
      nowMs: now,
      count: rows.length,
      totalViews,
      topByViews,
      topByEngagementRate,
      bestHour,
      hourBuckets,
      mediaShare: rows.length ? mediaPosts / rows.length : null,
      mediaPosts,
      replyViewShare: totalViews > 0 ? replyViews / totalViews : null,
      replyViews,
    };
  }

  // ---- 粘贴文本解析：「日期 金额 认证浏览」逐行 ----
  // 日期支持 2026-12-01 / 2026/12/1 / 2026.12.1 / 2026年12月1日；
  // 金额可带 $ 与千分位逗号；浏览可带千分位逗号及 k/K/m/M/万/亿 后缀；
  // 分隔符为空格、制表符、逗号、分号、竖线均可（数字内部逗号除外）。
  const DATE_RE = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/;
  const NUM_RE = /\$?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:[kKmM]|万|亿)?/g;
  const SUFFIX = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, '万': 1e4, '亿': 1e8 };

  function parseNumberToken(tok) {
    const m = String(tok).trim().match(/^(-?[\d,]+(?:\.\d+)?)\s*([kKmM万亿])?$/);
    if (!m) return NaN;
    const base = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) return NaN;
    return m[2] ? base * SUFFIX[m[2]] : base;
  }

  /**
   * @param {string} text 用户粘贴的多行文本，每行「日期 金额 认证浏览」。
   * @returns {{rows:Array<{date:string, amount:number, verifiedViews:number}>,
   *   skipped:Array<{lineNumber:number, line:string, reason:string}>, skippedCount:number}}
   *   date 归一为 YYYY-MM-DD；空行忽略不计 skipped；坏行（无日期/日期不存在/
   *   数字不是恰好两个/金额为负/浏览非正）跳过并在 skipped 里报告行号与原因，
   *   不猜测、不补值。rows 可直接喂给 rpmCalibration。
   */
  function parsePayoutLines(text) {
    const rows = [];
    const skipped = [];
    const lines = String(text == null ? '' : text).split(/\r?\n/);
    lines.forEach((raw, i) => {
      const line = raw.trim();
      if (!line) return;
      const skip = (reason) => skipped.push({ lineNumber: i + 1, line, reason });

      const dm = line.match(DATE_RE);
      if (!dm) { skip('no-date'); return; }
      const y = Number(dm[1]);
      const mo = Number(dm[2]);
      const d = Number(dm[3]);
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
        skip('invalid-date');
        return;
      }
      const rest = line.slice(0, dm.index) + ' ' + line.slice(dm.index + dm[0].length);
      const tokens = rest.match(NUM_RE) || [];
      if (tokens.length !== 2) { skip('expected-amount-and-views'); return; }
      const amount = parseNumberToken(tokens[0].replace(/\$/g, ''));
      const views = parseNumberToken(tokens[1].replace(/\$/g, ''));
      if (!Number.isFinite(amount) || amount < 0) { skip('invalid-amount'); return; }
      if (!Number.isFinite(views) || views <= 0) { skip('invalid-views'); return; }
      const pad = (n) => String(n).padStart(2, '0');
      rows.push({
        date: y + '-' + pad(mo) + '-' + pad(d),
        amount,
        verifiedViews: Math.round(views),
      });
    });
    return { rows, skipped, skippedCount: skipped.length };
  }

  const api = {
    eligibility, cycleInfo, rpmCalibration, estimate, topInsights, parsePayoutLines,
    THRESHOLDS, CYCLE_DAYS, CYCLE_ANCHOR_MS, DAY_MS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.EarningsCore = api; }
})(typeof window !== 'undefined' ? window : globalThis);
