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
    // 达标进度优先读收益页 current/target（对齐 XGuru view.buildModel），
    // 其次用本地计算值与官方门槛 50万/500。pageProgress 形如
    // { impressions:{current,target}, followers:{current,target} }。
    const pp = (o.pageProgress && typeof o.pageProgress === 'object') ? o.pageProgress : {};
    const pageCur = (x) => (x && finite(x.current) && x.current >= 0 ? x.current : null);
    const pageTgt = (x) => (x && finite(x.target) && x.target > 0 ? x.target : null);
    const followers = pageCur(pp.followers) != null ? pageCur(pp.followers) : count(o.verifiedFollowers);
    const impressions = pageCur(pp.impressions) != null ? pageCur(pp.impressions) : count(o.verifiedImpressions90d);
    const daily = finite(o.dailyVerifiedImpressions) && o.dailyVerifiedImpressions > 0
      ? o.dailyVerifiedImpressions : null;

    const fT = pageTgt(pp.followers) || THRESHOLDS.verifiedFollowers;
    const iT = pageTgt(pp.impressions) || THRESHOLDS.verifiedImpressions90d;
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
      current: followers, threshold: fT, source: pageCur(pp.followers) != null || pageTgt(pp.followers) ? 'page' : 'official',
      progress: clamp01(followers / fT), met: followersMet,
      remaining: Math.max(0, fT - followers),
    };
    const vi = {
      current: impressions, threshold: iT, source: pageCur(pp.impressions) != null || pageTgt(pp.impressions) ? 'page' : 'official',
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
    // 第十五轮 A：秒级漂移（数字/数字串）换毫秒、数字串毫秒不再 Date.parse
    // 成 NaN 被窗口滤掉（此前 topInsights 秒级帖 count=0）。
    if (finite(v)) return v >= 1e9 && v < 1e11 ? v * 1000 : v;
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'string' && v.trim()) {
      if (/^\d+$/.test(v.trim())) { const n = Number(v.trim()); return n >= 1e9 && n < 1e11 ? n * 1000 : n; }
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
    const seenPostIds = new Set(); // 第十五轮 B：同 id 双源帖不双计总浏览/Top 双占位
    if (Array.isArray(posts)) {
      for (const p of posts) {
        if (!p || typeof p !== 'object') continue;
        if (p.id != null && String(p.id)) {
          if (seenPostIds.has(String(p.id))) continue;
          seenPostIds.add(String(p.id));
        }
        const t = toMs(p.createdAt);
        if (!Number.isFinite(t) || t < from || t > now) continue;
        const views = count(p.views);
        // reposts/retweets 双认（与 benchmarks/workbench core 同口径；原版
        // core/estimate.js engagements=赞+转+回，收藏不进分子）
        const reposts = count(p.reposts != null ? p.reposts : p.retweets);
        const interactions = count(p.likes) + count(p.replies) + reposts;
        rows.push(Object.assign({}, p, {
          views,
          likes: count(p.likes),
          replies: count(p.replies),
          reposts,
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
    // 商店版 core/estimate.js topPosts：互动率排序优先只取曝光 >=1000
    // （避免 10 次曝光 3 个赞排第一），全部低于 1000 时回退 views>0。
    const ratePool = rows.filter((r) => r.engagementRate !== null);
    const highViews = ratePool.filter((r) => r.views >= 1000);
    const topByEngagementRate = (highViews.length ? highViews : ratePool)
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
  // 金额可带 $ 与千分位逗号；浏览可带千分位逗号及 k/K/m/M/b/B/万/萬/亿/億 后缀
  // （第十四轮 B 补 B 與繁体：旧版「1.2B」只认出 1.2、「3.4萬」只认出 3）；
  // 分隔符为空格、制表符、逗号、分号、竖线均可（数字内部逗号除外）。
  const DATE_RE = /(\d{4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?/;
  const NUM_RE = /\$?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:[kKmMbB](?![A-Za-z])|万|萬|亿|億)?/g;
  const SUFFIX = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9, '万': 1e4, '萬': 1e4, '亿': 1e8, '億': 1e8 };

  function parseNumberToken(tok) {
    const m = String(tok).trim().match(/^(-?[\d,]+(?:\.\d+)?)\s*([kKmMbB万萬亿億])?$/);
    if (!m) return NaN;
    // 小数逗号（1,2万）与 parseCompactMetricCount 同口径：单个逗号后 1-2 位
    // 是小数点；千分位（1,234 / 1,234.56）照旧删逗号。旧版一律删逗号，
    // 「1,2万」误读成 120000（第十四轮 B）。
    const numStr = /^-?\d+,\d{1,2}$/.test(m[1]) ? m[1].replace(',', '.') : m[1].replace(/,/g, '');
    const base = Number(numStr);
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

  // ===========================================================================
  // v1.9.155 增强：滚动窗口 / 区间校准 / 单期折算 / 历史兜底 / 快照差分
  // 全部为纯函数，沿用"缺数据返回 null、绝不猜数"的诚实口径。
  // daily 结构：{ 'yyyy-mm-dd': { imp:number, impV:number } }
  // （与 earnings-sync-core.parseOverview 的输出一致；日期按 UTC day key 归集）
  // ===========================================================================
  const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const dayToMs = (key) => (DAY_KEY_RE.test(String(key)) ? Date.parse(String(key) + 'T00:00:00Z') : NaN);
  const msToDay = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDaysKey = (key, n) => msToDay(dayToMs(key) + n * DAY_MS);
  const CAL_CYCLE = 14;       // 收益周期 14 天
  const CUTOFF_DAYS = 3;      // 发放日 P 的曝光窗口截止到 P-3（周二截点）

  function validDailyKeys(daily) {
    if (!daily || typeof daily !== 'object' || Array.isArray(daily)) return null;
    const keys = Object.keys(daily).filter((k) => Number.isFinite(dayToMs(k)) && msToDay(dayToMs(k)) === k);
    return keys.length ? keys : null;
  }

  /** [fromKey, toKey) 求和；covered = 区间内有记录的天数 */
  function sumDailyRange(daily, fromKey, toKey, field) {
    const key = field === 'imp' ? 'imp' : 'impV';
    const from = dayToMs(fromKey), to = dayToMs(toKey);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return { sum: 0, covered: 0, days: 0 };
    const days = Math.round((to - from) / DAY_MS);
    // 商店版 core/estimate.js:261-262 payoutStats 以 daily||{} 调用
    // sumRange：daily 为 null 时返回 covered=0 的零统计，不抛错。
    const map = daily && typeof daily === 'object' ? daily : {};
    let sum = 0, covered = 0;
    for (let i = 0; i < days; i++) {
      const v = map[msToDay(from + i * DAY_MS)];
      if (!v || typeof v !== 'object') continue;
      // covered 只数该字段真实有效的天：行在但字段缺失/负数/畸形时
      // 此前照计 covered，rolling90/RPM 校准把未知日当已知 0 日。
      const raw = v[key];
      const n = typeof raw === 'number' ? raw
        : (typeof raw === 'string' && raw.trim() ? Number(raw) : NaN);
      if (Number.isFinite(n) && n >= 0) { sum += n; covered++; }
    }
    return { sum, covered, days };
  }

  function lastDayKey(daily) {
    const keys = validDailyKeys(daily);
    if (!keys) return null;
    keys.sort();
    return keys[keys.length - 1];
  }

  function median(xs) {
    const s = (Array.isArray(xs) ? xs : []).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    const n = s.length;
    if (!n) return null;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }

  /** 近 90 天认证浏览（截止最新一天，含当天）；无数据 null */
  function rolling90(daily, field) {
    const end = lastDayKey(daily);
    if (!end) return null;
    const from = addDaysKey(end, -89);
    const r = sumDailyRange(daily, from, addDaysKey(end, 1), field || 'impV');
    return { value: r.sum, coveredDays: r.covered, from, to: end };
  }

  /** 最近 7 天与再往前 7 天对比；无数据 null */
  function trend7(daily, field, opts) {
    const end = lastDayKey(daily);
    if (!end) return null;
    const cur = sumDailyRange(daily, addDaysKey(end, -6), addDaysKey(end, 1), field);
    const prev = sumDailyRange(daily, addDaysKey(end, -13), addDaysKey(end, -6), field);
    // 商店版 core/estimate.js trend7 返回 covered/estimated；同刻 trace 对比
    // 需调用方提供 matchedPrev，未提供时不伪造 estimated。
    const matchedPrev = opts && finite(opts.matchedPrev) ? Math.max(0, opts.matchedPrev) : null;
    // 商店版 core/estimate.js:128-143 compareDays/matchedBaseline：对比基准
    // 要求本期与上期每一天该字段都有限且 >=0，任一天缺字段/负数/非有限
    // 整段基准作废（prev=null），不能只数 covered（行在但 impV 缺失时
    // covered 照计、上期和被低估、changePct 虚高）。
    const key = field === 'imp' ? 'imp' : 'impV';
    let windowValid = cur.covered === 7 && prev.covered === 7;
    for (let i = 13; windowValid && i >= 0; i--) {
      const v = daily[addDaysKey(end, -i)];
      if (!v || !finite(v[key]) || v[key] < 0) windowValid = false;
    }
    const prevRaw = matchedPrev != null ? matchedPrev : (windowValid ? prev.sum : null); // 原版 estimate trend7 本周完整才对比
    // 商店版 core/estimate.js trend7/compareDays：上期为 0 时 compareDays
    // 返回 null（prev=null、changePct=null），不报 prev=0 冒充有基准。
    const prevValue = prevRaw > 0 ? Math.round(prevRaw) : null; // 商店版 core/estimate.js:126 previous=Math.round(sum)
    return {
      sum: cur.sum,
      perDay: cur.covered ? cur.sum / cur.covered : 0,
      prev: prevValue,
      changePct: prevValue > 0 ? (cur.sum - prevValue) / prevValue : null,
      covered: cur.covered,
      prevCovered: prev.covered,
      estimated: matchedPrev != null,
      to: end,
    };
  }

  /**
   * 预计几天后近 90 天认证浏览达标。
   * 未来每天按最近 7 天日均新增，同时扣掉当天滚出 90 天窗口的那天（关键改进，
   * 避免"净增长=日均"的乐观误判）。0=已达标；null=180 天内达不到或数据不足。
   * @returns {null|{days:number, rough:boolean}} rough=true 表示覆盖不足 90 天、结果为粗估
   */
  function etaDaysRolling(daily, target, field, currentOverride) {
    // 商店版 core/estimate.js:169-188 etaDays：target/override 先 Number()
    // 转换，数值字符串可用；target<=0 返回 null 为咱们硬化保留。
    const targetNum = Number(target);
    if (!Number.isFinite(targetNum) || targetNum <= 0) return null;
    target = targetNum;
    const f = field || 'impV';
    // 商店版 0.1.26 core/estimate.js:169-188 etaDays：官方当前值已达标
    // 先返回 {0,false}，不要求本地滚动/趋势数据齐备；无覆盖值且本地已达标
    // 同样 rough=false；rough 只在未达标预测时按覆盖<90 或覆盖值≠滚动值判定。
    const hasOverride = currentOverride != null && Number.isFinite(Number(currentOverride));
    const overrideVal = hasOverride ? Math.max(0, Number(currentOverride)) : null;
    if (hasOverride && overrideVal >= target) return { days: 0, rough: false };
    const r = rolling90(daily, f);
    const t = trend7(daily, f);
    if (!r || !t) return null;
    if (!hasOverride && r.value >= target) return { days: 0, rough: false };
    const current = hasOverride ? overrideVal : r.value;
    if (!(t.perDay > 0)) return null;
    const rough = r.coveredDays < 90 || (hasOverride && overrideVal !== r.value);
    let value = current;
    for (let i = 1; i <= 180; i++) {
      const dropKey = addDaysKey(r.from, i - 1);
      const drop = dayToMs(dropKey) > dayToMs(r.to)
        ? t.perDay
        : (daily[dropKey] && finite(daily[dropKey][f]) ? daily[dropKey][f] : 0);
      value += t.perDay - drop;
      if (value >= target) return { days: i, rough };
    }
    return null;
  }

  /** 发放日 P 对应的曝光窗口 [from,to)：P-16 至 P-3（周二截止，14 天） */
  function cycleWindowKeys(payDateKey) {
    const payMs = dayToMs(payDateKey);
    if (!Number.isFinite(payMs)) return null;
    const toMs = payMs - (CUTOFF_DAYS - 1) * DAY_MS;
    return { from: msToDay(toMs - CAL_CYCLE * DAY_MS), to: msToDay(toMs) };
  }

  /**
   * 区间式 RPM 校准（每千认证浏览美元）——个人单价反推，与「16 刀预估」同一口径：
   * 单价 mid = 近 3 期实发合计 ÷ 各自 [P-16,P-2) 14 天认证曝光合计 × 1000，
   * 再由 estimateWindow 用「本期已统计曝光按日均补全到 14 天」相乘得出预估。
   * 例：两期实发 $254+$68=$322，对应窗口曝光 84.7万+9.4万≈94.1万 → mid≈$0.342/1K；
   * 本期外推 4.7万 × 0.342/1000 ≈ $16，区间取各期单价 $0.30/$0.72 → $14~$34。
   * 前提是本机逐日曝光覆盖到往期窗口（v1.9.163 的 90 天补齐即为此）。
   * 双 pass：先取窗口 14 天全覆盖的期（exact），无果则退到 ≥4 天按日均补全（partial）。
   * lo/hi = 各期单价 min/max；只有一期时 ±25%。无有效样本 null，不编造。
   * @param {object} daily
   * @param {Array<{date:string,amount:number}>} payouts
   * @param {number} [maxPeriods=3]
   * @returns {null|{mid:number,lo:number,hi:number,mode:string,samples:Array,
   *   totalAmount:number,totalImpV:number}}
   */
  function rpmBands(daily, payouts, maxPeriods) {
    if (!validDailyKeys(daily) || !Array.isArray(payouts) || !payouts.length) return null;
    // 商店版 core/estimate.js calibrate：limit=maxPeriods||3 后 slice，
    // 数值字符串 '2' 取 2 期；负数回退 3 为咱们硬化（原版 slice 负数丢尾）。
    const limitNum = Number(maxPeriods);
    const limit = Number.isFinite(limitNum) && limitNum > 0 ? limitNum : 3;
    function pass(minCovered) {
      const samples = [];
      for (const p of payouts) {
        if (!p || typeof p !== 'object') continue;
        const amount = Number(p.amount);
        if (!finite(amount) || amount <= 0) continue;
        const w = cycleWindowKeys(p.date);
        if (!w) continue;
        const r = sumDailyRange(daily, w.from, w.to, 'impV');
        if (r.covered < minCovered || r.sum <= 0) continue;
        const impV = r.covered === r.days ? r.sum : (r.sum * r.days) / r.covered;
        if (!(impV > 0)) continue;
        samples.push({ date: p.date, amount, from: w.from, to: w.to, impV,
          rawImpV: r.sum, covered: r.covered, days: r.days, rpm: (amount / impV) * 1000 });
      }
      // 第十五轮 B：同日发放重复记录只留一期（双计会把 RPM 样本权重翻倍），
      // 比较器同日回 0（此前恒 -1 顺序靠引擎实现）。
      const byPayoutDate = new Map();
      for (const x of samples) if (!byPayoutDate.has(x.date)) byPayoutDate.set(x.date, x);
      const recent = [...byPayoutDate.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, limit);
      if (!recent.length) return { rpm: null, mode: 'none', samples: [] };
      const totalAmount = recent.reduce((t, x) => t + x.amount, 0);
      const totalImpV = recent.reduce((t, x) => t + x.impV, 0);
      const mid = (totalAmount / totalImpV) * 1000;
      const rpms = recent.map((x) => x.rpm);
      const rpm = recent.length >= 2
        ? { mid, lo: Math.min(...rpms), hi: Math.max(...rpms) }
        : { mid, lo: mid * 0.75, hi: mid * 1.25 };
      return { rpm, mode: minCovered === CAL_CYCLE ? 'exact' : 'partial',
        samples: recent, totalAmount, totalImpV };
    }
    const exact = pass(CAL_CYCLE);
    const chosen = exact.rpm ? exact : pass(4);
    if (!chosen.rpm) return null;
    return Object.assign({}, chosen.rpm, {
      mode: chosen.mode, samples: chosen.samples,
      totalAmount: chosen.totalAmount, totalImpV: chosen.totalImpV,
    });
  }

  /** 单期发放记录对应的曝光与折算单价（含每百万总曝光收益 per1MTotal） */
  function payoutStats(daily, payout) {
    if (!payout || typeof payout !== 'object' || !payout.date) return null;
    const amount = Number(payout.amount);
    const w = cycleWindowKeys(payout.date);
    if (!w) return null;
    // 商店版 core/estimate.js payoutStats：金额 <=0/非法仍返回统计
    // 对象（hasRate=false、各单价 null），只有无日期才返回 null。
    const hasAmount = finite(amount) && amount > 0;
    const rv = sumDailyRange(daily, w.from, w.to, 'impV');
    const rt = sumDailyRange(daily, w.from, w.to, 'imp');
    const days = rv.days || CAL_CYCLE;
    const partial = rv.covered < days;
    const hasEnough = rv.covered >= 4 && rv.sum > 0 && hasAmount;
    const impV = hasEnough && partial ? (rv.sum * days) / rv.covered : rv.sum;
    const hasTotal = rt.covered >= 4 && rt.sum > 0 && hasAmount;
    const imp = hasTotal && rt.covered < days ? (rt.sum * days) / rt.covered : rt.sum;
    return {
      date: payout.date, amount, from: w.from, to: w.to, days,
      covered: rv.covered, partial, rawImpV: rv.sum, impV,
      rawImp: rt.sum, imp, hasRate: hasEnough,
      rpmV: hasEnough && impV > 0 ? (amount / impV) * 1000 : null,
      perViewV: hasEnough && impV > 0 ? amount / impV : null,
      viewsPerDollarV: hasEnough && impV > 0 ? impV / amount : null,
      per1MTotal: hasEnough && hasTotal && imp > 0 ? (amount / imp) * 1e6 : null,
    };
  }

  /** 无 RPM 样本时用近 3 期发放金额中位数兜底给出区间；无样本 null，不猜 */
  function historyFallbackEst(payouts) {
    if (!Array.isArray(payouts)) return null;
    const recent = payouts.slice(0, 3).map((p) => p && Number(p.amount))
      .filter((n) => finite(n) && n > 0);
    if (!recent.length) return null;
    const mid = median(recent);
    return {
      mid,
      lo: recent.length >= 2 ? Math.min(...recent) * 0.85 : mid * 0.75,
      hi: recent.length >= 2 ? Math.max(...recent) * 1.15 : mid * 1.25,
      mode: 'history', sampleCount: recent.length,
    };
  }

  /** 按 RPM 区间预估金额；任一字段缺失/非法返回 null。mid/lo/hi 均为每千浏览美元 */
  function estimateBands(input) {
    const o = input || {};
    if (!finite(o.currentVerifiedViews) || o.currentVerifiedViews < 0) return null;
    const mid = Number(o.mid), lo = Number(o.lo), hi = Number(o.hi);
    if (![mid, lo, hi].every((v) => finite(v) && v >= 0)) return null;
    const k = o.currentVerifiedViews / 1000;
    return { mid: mid * k, lo: lo * k, hi: hi * k };
  }

  /**
   * 两次同帖快照的曝光差分：只返回两期都存在的帖，差值 = 后 - 前（负记为 0）。
   * 纯函数、零请求；没有多次快照时数据方不调用，返回 null。
   */
  function snapshotDiff(prev, next) {
    if (!Array.isArray(prev) || !Array.isArray(next)) return null;
    // 第十五轮 B：无 id 时正文键带作者/时刻（不同帖同正文此前误配对），
    // next 同键重复只出一行。
    const keyOf = (p) => p && (p.id != null && String(p.id) ? 'id:' + String(p.id)
      : (p.text ? 'text:' + String(p.text) + '|' + String(p.authorHandle || p.handle || '').replace(/^@+/, '').toLowerCase() + '|' + (Number(p.createdAt) || 0) : null));
    const before = new Map();
    for (const p of prev) { const k = keyOf(p); if (k != null && !before.has(k)) before.set(k, p); }
    const rows = [];
    const seenNext = new Set();
    for (const p of next) {
      const k = keyOf(p);
      if (k != null) { if (seenNext.has(k)) continue; seenNext.add(k); }
      const b = k != null ? before.get(k) : null;
      if (!b) continue;
      const v0 = count(b.views), v1 = count(p.views);
      rows.push(Object.assign({}, p, { viewsBefore: v0, viewsAfter: v1, viewsDelta: Math.max(0, v1 - v0) }));
    }
    return rows.sort((x, y) => y.viewsDelta - x.viewsDelta || String(y.id || '').localeCompare(String(x.id || ''))); // 第十五轮 B：并列定序
  }

  const api = {
    eligibility, cycleInfo, rpmCalibration, estimate, topInsights, parsePayoutLines,
    rolling90, trend7, etaDaysRolling, sumDailyRange, lastDayKey, median,
    cycleWindowKeys, rpmBands, payoutStats, historyFallbackEst, estimateBands, snapshotDiff,
    THRESHOLDS, CYCLE_DAYS, CYCLE_ANCHOR_MS, DAY_MS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.EarningsCore = api; }
})(typeof window !== 'undefined' ? window : globalThis);
