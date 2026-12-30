/* 时间线情报 · 纯逻辑层（v1.9.155，干净室自写；S2-15 接为流速/势能单源）
 * 势能公式/三档阈值/归因阈值只在此一份，content/workbench-core 只读；
 * 流速格式化口径在 text-core（面板恒一位小数版在 workbench 登记为第二口径）。
 * 只放无 DOM/网络/存储的纯函数：单帖势能评分、流速分档、风格 DNA 提取。
 * 数据来源：调用方传入的已采集推文（来自 X 自己页面的被动读取），本层零请求。
 * 诚实口径：缺浏览/时间不算流速、不猜等级；分档阈值只作展示提示，不是预测。 */
(function (root) {
  'use strict';
  const HOUR = 3600000;
  const TIERS = [
    { id: 'sprout', min: 0, zh: '刚发芽', en: 'Sprout', ja: '芽生え' },
    { id: 'surging', min: 1000, zh: '起量中', en: 'Trending', ja: '上昇中' },
    { id: 'viral', min: 10000, zh: '核爆级', en: 'Viral', ja: 'バズ級' },
  ];
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  // 三档固定阈值（S2-22-2：删可调设置，图例/徽章同此）；归因阈值对齐
  // 上游 radar.buildVelocityInsight；DISPLAY_RATIO 是相关性条展示口径
  // （view.js:3905-3913 藏赞/转赞≥0.2），与归因 0.35/0.28 不同、登记勿混。
  const HEAT_RISE = 1000, HEAT_HOT = 10000, DISPLAY_RATIO = 0.2;
  const ATTR = { save: 0.35, spread: 0.28, discuss: 0.35, engage: 0.05, algoVelocity: 2000, minLikes: 5, minViews: 200 };
  const getT = () => (root.XAM && root.XAM.Text)
    || (typeof require === 'function' ? (function () { try { return require('./text-core.js'); } catch (e) { return require('../src/text-core.js'); } })() : null);
  // 计数走 text-core count 档（S2-12）：数字/数值串、钳 [0,1e12]、true 不洗成 1
  const count = (v) => getT().numCount(v);
  /* 势能分公式唯一源：四项加权封顶 100——流速 40、互动率 25、
   * 转赞比 20、藏赞比 15；每项先按满格基准钳到 [0,1] 再乘权重。
   * 入参已归一计数。 */
  const SCORE_PARTS = [
    { cap: 50000, weight: 40, of: (m) => m.velocity },
    { cap: 0.1, weight: 25, of: (m) => m.engRate },
    { cap: 0.5, weight: 20, of: (m) => (m.likes > 0 ? m.rts / m.likes : 0) },
    { cap: 0.3, weight: 15, of: (m) => (m.likes > 0 ? m.bookmarks / m.likes : 0) },
  ];
  // 转发计数三名同认（rts/retweets/reposts），显式 0 不被别名覆盖
  const rtsOf = (o) => count(o.rts != null ? o.rts : (o.retweets != null ? o.retweets : o.reposts));
  function scoreFromCounts(c) {
    const o = c || {};
    const m = {
      velocity: Math.max(0, Number(o.velocity) || 0), views: count(o.views),
      likes: count(o.likes), rts: rtsOf(o),
      replies: count(o.replies), bookmarks: count(o.bookmarks),
    };
    m.engRate = m.views > 0 ? (m.likes + m.rts + m.replies) / m.views : 0;
    const raw = SCORE_PARTS.reduce((sum, part) => sum + Math.min(part.of(m) / part.cap, 1) * part.weight, 0);
    return { score: Math.min(100, Math.round(raw)), engRate: m.engRate };
  }
  /* 类型归因唯一源：藏赞≥0.35 干货 / 转赞≥0.28 裂变 / 回复赞≥0.35 讨论
   * （赞≥5 防小样本）/ 互动率≥5%（曝光≥200）/ 流速≥2000 算法强推。 */
  function attribution(c) {
    const o = c || {};
    const likes = count(o.likes), rts = rtsOf(o);
    const replies = count(o.replies), bookmarks = count(o.bookmarks), views = count(o.views);
    const velocity = Math.max(0, Number(o.velocity) || 0);
    if (likes >= ATTR.minLikes && bookmarks / likes >= ATTR.save) return { id: 'save', ratio: bookmarks / likes };
    if (likes >= ATTR.minLikes && rts / likes >= ATTR.spread) return { id: 'spread', ratio: rts / likes };
    if (likes >= ATTR.minLikes && replies / likes >= ATTR.discuss) return { id: 'discuss', ratio: replies / likes };
    const engRate = views > 0 ? (likes + rts + replies) / views : 0;
    if (views >= ATTR.minViews && engRate >= ATTR.engage) return { id: 'engage', ratio: engRate };
    if (velocity >= ATTR.algoVelocity) return { id: 'algo', ratio: null };
    return null;
  }

  /**
   * 单帖势能评分（0-100）。纯函数，不请求。
   * 脏数据口径：createdAt 缺失/无效默认 now（age 地板 0.1h）、
   * views=0 时 velocity/engRate 为 0 但转赞/藏赞分照算，不整帖归零。
   */
  function scoreTweet(t, now) {
    const ts = finite(now) ? now : Date.now();
    const o = t || {};
    let createdAt = typeof o.createdAt === 'number' || (typeof o.createdAt === 'string' && o.createdAt.trim())
      ? Number(o.createdAt) : NaN;
    if (Number.isFinite(createdAt) && createdAt >= 1e9 && createdAt < 1e11) createdAt *= 1000; // 秒级漂移换算
    if (!Number.isFinite(createdAt) || createdAt <= 0 || createdAt > ts + 3600000) createdAt = ts; // 畸形/未来超前按未知
    const views = count(o.views);
    const ageHours = Math.max((ts - createdAt) / HOUR, 0.1);
    const velocity = views / ageHours;
    // 此处转发只认 retweets/reposts 双名，显式 0 不被别名覆盖
    const likes = count(o.likes), retweets = count(o.retweets != null ? o.retweets : o.reposts), replies = count(o.replies), bookmarks = count(o.bookmarks);
    const sc = scoreFromCounts({ velocity, views, likes, rts: retweets, replies, bookmarks });
    return { velocity, engRate: sc.engRate, ageHours, score: sc.score };
  }

  function classifyVelocity(velocity) {
    const v = Number(velocity) || 0; // 非数值/NaN 归 0 落最低档，不猜等级
    const hit = [...TIERS].reverse().find((tier) => v >= tier.min);
    return hit ? hit.id : TIERS[0].id;
  }

  function tierLabel(id, lang) {
    const t = TIERS.find((x) => x.id === id) || TIERS[0];
    const l = String(lang || 'zh').toLowerCase();
    return l.startsWith('en') ? t.en : (l.startsWith('ja') ? (t.ja || t.zh) : t.zh);
  }

  // 流速展示委托 text-core.velocity（唯一格式化口径，S2-15 删本副本）；
  // 非数字/数值串先归 0，不让 true/Infinity 洗进展示。
  function formatVelocity(v) {
    return getT().velocity(typeof v === 'number' || typeof v === 'string' ? v : 0);
  }

  /** 单帖流速徽章（纯展示），无有效浏览/时间返回 null，不显示假等级 */
  function velocityBadge(t, now, lang) {
    const sc = scoreTweet(t, now);
    if (!(sc.velocity > 0)) return null;
    const tier = classifyVelocity(sc.velocity);
    return {
      tier, label: tierLabel(tier, lang),
      velocityText: formatVelocity(sc.velocity),
      score: sc.score,
    };
  }

  /**
   * 按势能分数给已采集帖子排序并加徽章，返回新数组（不改入参）。
   * topN 上限默认 5；只处理带有效浏览/时间的帖。
   */
  function rankWithVelocity(posts, now, lang, topN) {
    const list = [];
    for (const p of (Array.isArray(posts) ? posts : [])) {
      if (!p || typeof p !== 'object') continue;
      const sc = scoreTweet(p, now);
      if (!(sc.velocity > 0)) continue;
      const tier = classifyVelocity(sc.velocity);
      list.push(Object.assign({}, p, {
        _velocity: sc.velocity, _score: sc.score,
        _badge: { tier, label: tierLabel(tier, lang), velocityText: formatVelocity(sc.velocity) },
      }));
    }
    // 第十五轮 B：同 id 重复帖（数字/字符串、双源合并）只留流速高者；
    // 分数/流速并列按 createdAt/id 定序，不随池序抖。
    const byId = new Map();
    for (const item of list) {
      const key = item.id != null && String(item.id) ? String(item.id) : null;
      if (!key) { byId.set(Symbol(), item); continue; }
      const prev = byId.get(key);
      if (!prev || item._velocity > prev._velocity) byId.set(key, item);
    }
    const deduped = [...byId.values()];
    deduped.sort((a, b) => b._score - a._score || b._velocity - a._velocity
      || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)
      || String(b.id || '').localeCompare(String(a.id || '')));
    const lim = finite(topN) && topN > 0 ? topN : 5;
    return deduped.slice(0, lim);
  }

  /**
   * 从用户自己的高浏览帖里提取"风格 DNA"（纯函数，零请求）：
   * 返回出现频次靠前的表达样本与平均互动率，供 AI 起草参考；无样本返回 null。
   */
  function buildStyleDna(posts, minViews, now) {
    const floor = count(minViews) || 1000;
    const ts = Number.isFinite(now) ? now : Date.now();
    const cutoff = ts - 90 * 86400000;
    // 口径对齐原版 extractDna（遗漏#4）：近 90 天、非回复、按曝光降序取前 5；
    // minViews 地板保留（旧调用方契约），无 createdAt 的历史帖不因时间被误杀。
    const picked = (Array.isArray(posts) ? posts : [])
      .filter((p) => p && typeof p === 'object' && p.kind !== 'reply' && !p.isReply
        && (!p.createdAt || p.createdAt >= cutoff)
        && (count(p.views) >= floor || count(p.impressions) >= floor || count(p.impV) >= floor)
        && String(p.text || '').trim())
      .slice()
      .sort((a, b) => (count(b.impV) || count(b.impressions) || count(b.views))
        - (count(a.impV) || count(a.impressions) || count(a.views))
        || String(b.id || '').localeCompare(String(a.id || ''))) // 第十五轮 B：并列定序
      .filter((p, i, arr) => !p.id || arr.findIndex((x) => String(x.id) === String(p.id)) === i) // 第十五轮 B：同帖双源不占两个样本位
      .slice(0, 5);
    if (!picked.length) return null;
    let engSum = 0;
    const samples = picked.map((p) => {
      const views = count(p.views) || count(p.impressions);
      const eng = count(p.likes) + count(p.replies) + count(p.reposts || p.retweets);
      engSum += views > 0 ? eng / views : 0;
      return sampleText(p.text, 240); // 原版 copilot.js:240 extractDna 同口径
    });
    const avgLen = Math.round(picked.reduce((s, p) => s + [...String(p.text || '')].length, 0) / picked.length);
    const mediaCnt = picked.filter((p) => (p.media && p.media !== 'none') || p.hasImage || p.hasVideo).length;
    return {
      samples, sampleCount: samples.length, avgEngRate: engSum / picked.length,
      avgLen, mediaRate: mediaCnt / picked.length,
      summaryZh: '参考了你近 90 天曝光最高的 ' + samples.length + ' 条原创帖（平均约 ' + avgLen + ' 字）',
      summaryEn: 'Grounded in your top ' + samples.length + ' original posts from the last 90 days (~' + avgLen + ' chars avg)',
    };
  }

  /* 样本摘录：保留段落/换行节奏，只归一 CRLF、去行尾空白、
   * 3+ 连换行压成 2、截断后 trimEnd，不压成一行。 */
  const SAMPLE_STEPS = [
    [/\r\n?/g, '\n'],
    [/[ \t]+$/gm, ''],
    [/\n{3,}/g, '\n\n'],
  ];
  function sampleText(value, limit) {
    const normalized = SAMPLE_STEPS.reduce(
      (text, [pattern, replacement]) => text.replace(pattern, replacement),
      String(value || ''));
    return normalized.trim().slice(0, limit).trimEnd();
  }
  /** 与 ai-sprite-core.extractDna 同口径（无曝光地板版），供写稿 DNA 接入复用。 */
  function extractDna(myPosts, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    const cutoff = ts - 90 * 86400000;
    const originals = (Array.isArray(myPosts) ? myPosts : [])
      .filter((p) => p && p.kind !== 'reply' && !p.isReply && (!p.createdAt || p.createdAt >= cutoff)
        && String(p.text || '').trim().length >= 12)
      .slice()
      // 第十五轮 B：曝光走 count() 封顶（Infinity 此前进比较器 Inf-Inf=NaN、
      // 样本 impressions 显示 Infinity）；同 id 去重、并列按 id 定序。
      .sort((a, b) => (count(b.impV) || count(b.impressions) || count(b.views))
        - (count(a.impV) || count(a.impressions) || count(a.views))
        || String(b.id || '').localeCompare(String(a.id || '')))
      .filter((p, i, arr) => !p.id || arr.findIndex((x) => String(x.id) === String(p.id)) === i)
      .slice(0, 5);
    if (!originals.length) return { samples: [], avgLen: 120, mediaRate: 0, summaryZh: '', summaryEn: '' };
    const avgLen = Math.round(originals.reduce((s, p) => s + [...String(p.text || '')].length, 0) / originals.length);
    const mediaCnt = originals.filter((p) => (p.media && p.media !== 'none') || p.hasImage || p.hasVideo).length;
    const samples = originals.map((p) => ({
      text: sampleText(p.text, 240),
      impressions: count(p.impressions) || count(p.views),
      impV: count(p.impV),
    }));
    return {
      samples, avgLen, mediaRate: mediaCnt / originals.length,
      summaryZh: '参考了你近 90 天曝光最高的 ' + samples.length + ' 条原创帖（平均约 ' + avgLen + ' 字）',
      summaryEn: 'Grounded in your top ' + samples.length + ' original posts from the last 90 days (~' + avgLen + ' chars avg)',
    };
  }

  const api = {
    TIERS, HEAT_RISE, HEAT_HOT, DISPLAY_RATIO, ATTR, scoreFromCounts, attribution,
    scoreTweet, classifyVelocity, tierLabel, formatVelocity, velocityBadge, rankWithVelocity, buildStyleDna, extractDna,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.InsightCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
