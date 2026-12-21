/* 对齐 XGuru 0.1.29 src/store/annual-report/data.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告聚合与模板定义：
 * 1. 基于当前账号真实本地数据自动判定所处层级（未开蓝V / 蓝V冲刺500K / 蓝V已变现）；
 * 2. 聚合全年曝光、蓝V曝光、收益到账、500K 冲刺进度、365天活跃热力、内容体裁、互动圈层与 4 字母创作人格；
 * 3. 兼容 Node 单测与 Chrome 扩展环境。
 */
(function (root) {
  'use strict';

  const DAY = 86400000;
  const TZ = () => (root.XAM && root.XAM.tz) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const E = () => (root.XAM && root.XAM.estimate) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const PRO_AR = () => {
    if (root.XAM && root.XAM.annualReportPro) return root.XAM.annualReportPro;
    if (typeof require === 'function') {
      try { return null; } catch (_) {}
    }
    return null;
  };

  const TEMPLATES = [
    {
      id: 'futu-jackpot',
      nameZh: '收益王炸',
      nameEn: 'Jackpot',
      badgeZh: '玫红盲盒',
      badgeEn: 'Crimson',
      width: 1080,
      height: 1350,
      accent: '#e11d48',
      tiers: ['tierC'],
      supportsHideMoney: true,
      sticker: 'jackpot',
    },
    {
      id: 'futu-sprint',
      nameZh: '500K 冲刺',
      nameEn: '500K Sprint',
      badgeZh: '炽橙盲盒',
      badgeEn: 'Sprint',
      width: 1080,
      height: 1350,
      accent: '#ea580c',
      tiers: ['tierB'],
      supportsHideMoney: false,
      sticker: 'sprint',
    },
    {
      id: 'futu-growth',
      nameZh: '流量起飞',
      nameEn: 'Reach Rocket',
      badgeZh: 'X 亮蓝',
      badgeEn: 'Reach',
      width: 1080,
      height: 1350,
      accent: '#1d9bf0',
      tiers: ['tierA', 'tierB', 'tierC'],
      supportsHideMoney: false,
      sticker: 'growth',
    },
    {
      id: 'futu-coffee',
      nameZh: '佛系小赚',
      nameEn: 'Coffee Flex',
      badgeZh: '深灰盲盒',
      badgeEn: 'Chill',
      width: 1080,
      height: 1350,
      accent: '#334155',
      tiers: ['tierC'],
      supportsHideMoney: true,
      sticker: 'coffee',
    },
    {
      id: 'revenue-report',
      nameZh: '收益战报',
      nameEn: 'Payout Report',
      badgeZh: '冰蓝战报',
      badgeEn: 'Report',
      width: 1080,
      height: 1350,
      accent: '#0284c7',
      tiers: ['tierC'],
      supportsHideMoney: true,
      sticker: null,
    },
    {
      id: 'mbti-persona',
      nameZh: '创作者人格',
      nameEn: 'Creator Type',
      badgeZh: '4字母MBTI',
      badgeEn: 'MBTI',
      width: 1080,
      height: 1560,
      accent: '#1e3a8a',
      tiers: ['tierA', 'tierB', 'tierC'],
      supportsHideMoney: false,
      sticker: null,
    },
    {
      id: 'bento-365',
      nameZh: '365天账单',
      nameEn: '365 Bento',
      badgeZh: '热力点阵',
      badgeEn: '365 Days',
      width: 1080,
      height: 1760,
      accent: '#38bdf8',
      tiers: ['tierA', 'tierB', 'tierC'],
      supportsHideMoney: false,
      sticker: null,
    },
    {
      id: 'receipt-story',
      nameZh: '年度小票',
      nameEn: 'X Receipt',
      badgeZh: '趣味小票',
      badgeEn: 'Receipt',
      width: 1080,
      height: 1760,
      accent: '#f59e0b',
      tiers: ['tierA', 'tierB', 'tierC'],
      supportsHideMoney: false,
      sticker: null,
    },
  ];

  function allTemplates() {
    const proTpl = PRO_AR()?.TEMPLATE;
    return proTpl ? TEMPLATES.concat([proTpl]) : TEMPLATES.slice();
  }

  function getTemplateMeta(id) {
    return allTemplates().find((t) => t.id === id) || TEMPLATES[0];
  }

  function safeNum(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function computeRolling90ImpV(daily) {
    const est = E();
    if (est && typeof est.rolling90 === 'function') {
      const r = est.rolling90(daily || {}, 'impV');
      return r ? safeNum(r.value, 0) : 0;
    }
    const keys = Object.keys(daily || {}).sort();
    if (!keys.length) return 0;
    const endMs = Date.parse(keys[keys.length - 1] + 'T00:00:00Z');
    const fromMs = endMs - 89 * DAY;
    let sum = 0;
    for (const d of keys) {
      const ms = Date.parse(d + 'T00:00:00Z');
      if (ms >= fromMs && ms <= endMs) {
        sum += safeNum(daily[d]?.impV, 0);
      }
    }
    return sum;
  }

  function dayKey(ms, tz) {
    const T = TZ();
    if (tz && T && typeof T.dayKey === 'function') return T.dayKey(ms, tz);
    return new Date(ms).toISOString().slice(0, 10);
  }

  // 商店版 0.1.31 annual-report/data.js reportYear：年份按选定时区切日，不再 UTC 年。
  function reportYear(model, now = model?.now || Date.now()) {
    return dayKey(now, model?.tz || 'UTC').slice(0, 4);
  }

  function hourOf(ms, tz) {
    const T = TZ();
    if (T?.partsInTz) {
      const { hour, minute } = T.partsInTz(ms, tz);
      return { h: hour, m: minute };
    }
    const d = new Date(ms);
    return { h: d.getUTCHours(), m: d.getUTCMinutes() };
  }

  function hasRealProgress(acct, model) {
    const a = acct || {};
    const m = model || {};
    const impCur = m.progress?.impressions?.current;
    const viewsCur = m.progress?.views?.current;
    const folCur = m.progress?.followers?.current;
    const hasNum = (v) => v != null && Number.isFinite(Number(v));
    return hasNum(impCur) || hasNum(viewsCur) || hasNum(folCur) || (Array.isArray(a.ocr?.progress) && a.ocr.progress.length > 0);
  }

  function isAnalyticsLocked(acct, model) {
    const a = acct || {};
    const m = model || {};
    if (m.analyticsLocked === true) return true;
    const hasOverview = Object.keys(a.daily || {}).length > 0;
    const isEnrolled = Boolean(m.isEnrolled || a.ocr?.status === 'enrolled');
    return Boolean(a.analyticsLocked && !hasOverview && !isEnrolled);
  }

  function hasAnnualReportData(acct, model, nowTs) {
    const a = acct || {};
    const m = model || {};
    const now = Number.isFinite(nowTs) ? nowTs : (m.now || Date.now());
    const tz = m.tz || 'UTC';
    const yearStr = reportYear(m, now);
    const yearStart = `${yearStr}-01-01`;
    const yearEnd = `${yearStr}-12-31`;

    const payoutsAll = Array.isArray(m.payouts) ? m.payouts : (Array.isArray(a.ocr?.payouts) ? a.ocr.payouts : []);
    if (payoutsAll.some((p) => p && p.date >= yearStart && p.date <= yearEnd && safeNum(p.amount, 0) > 0)) {
      return true;
    }
    if (safeNum(m.earnings?.total ?? a.ocr?.total, 0) > 0) return true;

    const daily = a.daily || {};
    for (const [d, row] of Object.entries(daily)) {
      if (d < yearStart || d > yearEnd || !row) continue;
      if (safeNum(row.imp, 0) > 0 || safeNum(row.impV, 0) > 0) return true;
    }
    for (const [d, rawV] of Object.entries(a.recent || {})) {
      if (d < yearStart || d > yearEnd || daily[d]) continue;
      if (safeNum(rawV, 0) > 0) return true;
    }

    const impProg = m.progress?.impressions || m.progress?.views || null;
    const rawViews90d = impProg?.current != null && Number.isFinite(Number(impProg.current))
      ? Number(impProg.current)
      : (m.rolling90?.value != null && Number.isFinite(Number(m.rolling90.value))
        ? Number(m.rolling90.value)
        : computeRolling90ImpV(daily));
    if (safeNum(rawViews90d, 0) > 0) return true;

    const rawPosts = Array.isArray(a.posts) ? a.posts : [];
    for (const p of rawPosts) {
      if (!p || !Number.isFinite(p.createdAt)) continue;
      const dk = dayKey(p.createdAt, tz);
      if (dk >= yearStart && dk <= yearEnd) return true;
    }
    return false;
  }

  function canShowAnnualReport(acct, model, nowTs) {
    if (isAnalyticsLocked(acct, model)) return false;
    return hasAnnualReportData(acct, model, nowTs);
  }

  function detectTier(acct, model) {
    const a = acct || {};
    const m = model || {};
    const payouts = Array.isArray(m.payouts) ? m.payouts : (Array.isArray(a.ocr?.payouts) ? a.ocr.payouts : []);
    const totalEarnings = safeNum(m.earnings?.total ?? a.ocr?.total, 0);
    if ((m.isEnrolled || a.ocr?.status === 'enrolled') && (totalEarnings > 0 || payouts.length > 0)) {
      return 'tierC';
    }
    if (isAnalyticsLocked(a, m)) return 'tierA';
    const hasOverview = Object.keys(a.daily || {}).length > 0;
    const hasProgress = hasRealProgress(a, m);
    if (a.isBlueVerified === true || m.isBlueVerified === true || hasOverview || hasProgress || a.verifiedFollowers != null) {
      return 'tierB';
    }
    return 'tierA';
  }

  function recommendedTemplateId(stats) {
    if (!stats) return 'futu-growth';
    if (stats.tier === 'tierC') {
      const refMoney = stats.yearEarnings > 0 ? stats.yearEarnings : stats.totalEarnings;
      return refMoney >= 500 ? 'futu-jackpot' : 'futu-coffee';
    }
    if (stats.tier === 'tierB') return 'futu-sprint';
    return 'futu-growth';
  }

  function orderTemplatesForUser(stats) {
    const recId = recommendedTemplateId(stats);
    const tier = stats?.tier || 'tierA';
    const score = (t) => {
      if (t.id === recId) return 0;
      if (t.tiers.includes(tier)) return 1;
      return 2;
    };
    const freeOrdered = TEMPLATES.slice().sort((a, b) => score(a) - score(b));
    const proTpl = PRO_AR()?.TEMPLATE;
    if (proTpl) {
      freeOrdered.splice(1, 0, proTpl);
    }
    return freeOrdered;
  }

  function countChars(str) {
    return Array.from(String(str || '').trim()).length;
  }

  function computeLongestStreak(daySet) {
    if (!daySet || !daySet.size) return 0;
    const sorted = [...daySet].sort();
    let best = 1;
    let cur = 1;
    for (let i = 1; i < sorted.length; i++) {
      const prevMs = Date.parse(sorted[i - 1] + 'T00:00:00Z');
      const curMs = Date.parse(sorted[i] + 'T00:00:00Z');
      if (curMs - prevMs === DAY) {
        cur++;
        if (cur > best) best = cur;
      } else {
        cur = 1;
      }
    }
    return best;
  }

  function extractYearThemes(posts, lang) {
    const en = lang === 'en';
    const textAll = posts.map((p) => `${p.title || ''} ${p.text || ''} ${p.noteExcerpt || ''}`).join('\n').toLowerCase();
    const rules = [
      { re: /\b(?:ai|llm|gpt|claude|grok|gemini|agent|prompt|codex|cursor|mcp)\b|大模型|提示词|智能体|工作流/i, zh: 'AI 与工作流', en: 'AI & Workflows', ic: 'ai' },
      { re: /\b(?:saas|indie|startup|mrr|arr|product|launch|chrome|extension|app)\b|独立开发|产品|出海|变现|副业/i, zh: '独立产品', en: 'Indie Products', ic: 'product' },
      { re: /\b(?:growth|viral|views|follower|algorithm|creator|x\.com|bluesky)\b|流量|曝光|涨粉|蓝v|爆款|复盘/i, zh: '内容与增长', en: 'Creator Growth', ic: 'growth' },
      { re: /\b(?:code|dev|typescript|python|react|api|open\s*source|github)\b|开源|编程|代码|架构|脚本/i, zh: '工程实践', en: 'Engineering', ic: 'code' },
      { re: /\b(?:book|read|think|life|habit|focus|note)\b|思考|复盘|方法论|效率|笔记|读书/i, zh: '思考沉淀', en: 'Deep Thinking', ic: 'mind' },
    ];
    const picked = [];
    for (const r of rules) {
      if (r.re.test(textAll)) picked.push({ label: en ? r.en : r.zh, icon: r.ic });
    }
    const defaults = [
      { label: en ? 'Creator Notes' : '日常记录', icon: 'mind' },
      { label: en ? 'Timeline Talks' : '时间线交流', icon: 'growth' },
      { label: en ? 'Fresh Sparks' : '灵感输出', icon: 'ai' },
    ];
    while (picked.length < 3) picked.push(defaults[picked.length]);
    return picked.slice(0, 3);
  }

  function computeCreatorMbti(stats) {
    const en = stats.lang === 'en';
    const posts = stats.yearPosts || [];
    const originals = posts.filter((p) => p.kind !== 'reply');
    const origRatio = posts.length ? originals.length / posts.length : 0.65;
    const avgChars = originals.length
      ? originals.reduce((s, p) => s + countChars(p.noteExcerpt || p.text || ''), 0) / originals.length
      : 80;
    const mediaRatio = originals.length
      ? originals.filter((p) => p.media && p.media !== 'none').length / originals.length
      : 0.35;
    const nightCount = posts.filter((p) => p._hour >= 21 || p._hour < 4).length;
    const nightRatio = posts.length ? nightCount / posts.length : 0.4;

    const l1 = origRatio >= 0.55 ? 'O' : 'C';
    const l2 = avgChars >= 95 || stats.articleCount >= 2 ? 'S' : 'F';
    const l3 = mediaRatio >= 0.35 ? 'V' : 'T';
    const l4 = nightRatio >= 0.42 ? 'N' : 'D';
    const code = `${l1}${l2}${l3}${l4}`;

    const personas = {
      OS: {
        zh: '观点捕手',
        en: 'Idea Catcher',
        descZh: '你不只是刷时间线，而是把每一次思考与实测都沉淀成值得收藏的公共笔记。',
        descEn: 'You do not just scroll the timeline — you turn real sparks and tests into lasting notes.',
      },
      OF: {
        zh: '高频造浪机',
        en: 'Signal Maker',
        descZh: '手快、观点鲜明、敢发声，总能用几行短句在信息流里带起新一轮讨论。',
        descEn: 'Fast on the draw and sharp with takes, your crisp short posts keep sparking conversations.',
      },
      CS: {
        zh: '深水连接者',
        en: 'Deep Connector',
        descZh: '你把评论区当成真正的客厅，有来有往的长回复比单向输出更有力量。',
        descEn: 'You treat replies as real dialogue — thoughtful back-and-forth beats broadcasting.',
      },
      CF: {
        zh: '时间线气氛组',
        en: 'Timeline Spark',
        descZh: '哪里有热闹和好点子哪里就有你的身影，用真诚互动攒下了实打实的好人缘。',
        descEn: 'Always where the energy is, your warm replies keep the community lively all year.',
      },
    };
    const match = personas[l1 + l2] || personas.OS;
    const traits = [
      {
        letter: l1,
        pair: 'O/C',
        label: l1 === 'O' ? (en ? 'Original' : '原创驱动') : (en ? 'Conversational' : '互动共鸣'),
      },
      {
        letter: l2,
        pair: 'S/F',
        label: l2 === 'S' ? (en ? 'Deep Dive' : '深度长考') : (en ? 'Quick Strike' : '短快敏捷'),
      },
      {
        letter: l3,
        pair: 'V/T',
        label: l3 === 'V' ? (en ? 'Visual' : '图文并茂') : (en ? 'Text Pure' : '纯文输出'),
      },
      {
        letter: l4,
        pair: 'N/D',
        label: l4 === 'N' ? (en ? 'Night Owl' : '深夜灵感') : (en ? 'Daylight' : '白昼节奏'),
      },
    ];
    return {
      code,
      title: en ? match.en : match.zh,
      desc: en ? match.descEn : match.descZh,
      traits,
      themes: extractYearThemes(originals.length ? originals : posts, stats.lang),
    };
  }

  function collectAnnualData(acct, model, nowTs) {
    const a = acct || {};
    const m = model || {};
    const now = Number.isFinite(nowTs) ? nowTs : (m.now || Date.now());
    const lang = m.lang === 'en' ? 'en' : 'zh';
    const tz = m.tz || 'UTC';
    const yearStr = reportYear(m, now);
    const yearStart = `${yearStr}-01-01`;
    const yearEnd = `${yearStr}-12-31`;

    const tier = detectTier(a, m);
    const daily = a.daily || {};
    const allDailyKeys = Object.keys(daily).sort();
    const yearDailyKeys = allDailyKeys.filter((d) => d >= yearStart && d <= yearEnd);

    let totalImpressions = 0;
    let verifiedImpressions = 0;
    const monthlyImpressions = new Array(12).fill(0);
    let maxDay = null;
    for (const d of yearDailyKeys) {
      const row = daily[d] || {};
      const imp = safeNum(row.imp, 0);
      const impV = safeNum(row.impV, 0);
      totalImpressions += imp;
      verifiedImpressions += impV;
      const mi = Math.max(0, Math.min(11, Number(d.slice(5, 7)) - 1));
      monthlyImpressions[mi] += imp;
      if (!maxDay || imp > maxDay.imp) maxDay = { date: d, imp };
    }

    // 补上 recent 中尚未落入 daily 的当日实时曝光
    for (const [d, rawV] of Object.entries(a.recent || {})) {
      if (d < yearStart || d > yearEnd || daily[d]) continue;
      const imp = safeNum(rawV, 0);
      totalImpressions += imp;
      const mi = Math.max(0, Math.min(11, Number(d.slice(5, 7)) - 1));
      monthlyImpressions[mi] += imp;
      if (!maxDay || imp > maxDay.imp) maxDay = { date: d, imp };
    }

    const rawPosts = Array.isArray(a.posts) ? a.posts : [];
    const yearPosts = [];
    const activePostDays = new Set();
    const postsByDay = new Map();
    let totalChars = 0;
    let imagePostCount = 0;
    let multiImageCount = 0;
    let videoPostCount = 0;
    let articleCount = 0;
    let textOnlyCount = 0;
    let totalLikes = 0;
    let totalBookmarks = 0;
    let totalReplies = 0;
    let totalReposts = 0;
    let topPost = null;
    let topFollowsPost = null;
    let latestNight = null;

    for (const p of rawPosts) {
      if (!p || !Number.isFinite(p.createdAt)) continue;
      const dk = dayKey(p.createdAt, tz);
      if (dk < yearStart || dk > yearEnd) continue;
      const { h, m: min } = hourOf(p.createdAt, tz);
      const item = Object.assign({}, p, { _day: dk, _hour: h, _min: min });
      yearPosts.push(item);
      activePostDays.add(dk);
      postsByDay.set(dk, (postsByDay.get(dk) || 0) + 1);

      const contentStr = String(p.noteExcerpt || p.text || p.title || '');
      totalChars += countChars(contentStr);
      totalLikes += safeNum(p.likes, 0);
      totalBookmarks += safeNum(p.bookmarks, 0);
      totalReplies += safeNum(p.replies, 0);
      totalReposts += safeNum(p.reposts, 0);

      if (p.kind !== 'reply') {
        if (p.kind === 'article' || p.articleId) articleCount++;
        else if (p.media === 'video') videoPostCount++;
        else if (p.media === 'image') imagePostCount++;
        else textOnlyCount++;

        if (!topPost || safeNum(p.impressions, 0) > safeNum(topPost.impressions, 0)) {
          topPost = item;
        }
        if (!topFollowsPost || safeNum(p.follows, 0) > safeNum(topFollowsPost.follows, 0)) {
          topFollowsPost = item;
        }
      }

      // 深夜发帖：优先识别 00:00–04:59 的最晚熬夜点，其次 22:00–23:59
      const nightRank = h < 5 ? 24 * 60 + h * 60 + min : (h >= 22 ? h * 60 + min : -1);
      if (nightRank >= 0 && (!latestNight || nightRank > latestNight.rank)) {
        latestNight = {
          rank: nightRank,
          time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
          date: dk,
        };
      }
    }

    // 若概览数据还没同步，但帖子里已有曝光，则用帖子累计曝光兜底
    if (totalImpressions === 0 && yearPosts.length) {
      totalImpressions = yearPosts.reduce((s, p) => s + safeNum(p.impressions, 0), 0);
      for (const p of yearPosts) {
        const mi = Math.max(0, Math.min(11, Number(p._day.slice(5, 7)) - 1));
        monthlyImpressions[mi] += safeNum(p.impressions, 0);
      }
    }

    // 构建 12 个月每日活跃热力状态（peak / active / rest）
    const dayImpMap = new Map();
    for (const d of yearDailyKeys) dayImpMap.set(d, safeNum(daily[d]?.imp, 0));
    const positiveDaily = [...dayImpMap.values()].filter((v) => v > 0).sort((x, y) => x - y);
    const peakCut = positiveDaily.length >= 10
      ? positiveDaily[Math.floor(positiveDaily.length * 0.88)]
      : (positiveDaily[positiveDaily.length - 1] || 10000);
    const activeDaySet = new Set([...activePostDays]);
    for (const [d, v] of dayImpMap.entries()) {
      if (v > 0) activeDaySet.add(d);
    }

    let busiestDay = null;
    for (const [dk, cnt] of postsByDay.entries()) {
      if (!busiestDay || cnt > busiestDay.count) busiestDay = { date: dk, count: cnt };
    }

    const totalOriginalPosts = textOnlyCount + imagePostCount + multiImageCount + articleCount + videoPostCount;
    const formatDenom = Math.max(1, totalOriginalPosts);
    const formatBreakdown = [
      { key: 'text', labelZh: '纯文字', labelEn: 'Text', count: textOnlyCount, pct: Math.round((textOnlyCount / formatDenom) * 100), color: '#1d9bf0' },
      { key: 'image', labelZh: '图文帖', labelEn: 'Image', count: imagePostCount, pct: Math.round((imagePostCount / formatDenom) * 100), color: '#f59e0b' },
      { key: 'article', labelZh: '长文 Article', labelEn: 'Article', count: articleCount, pct: Math.round((articleCount / formatDenom) * 100), color: '#8b5cf6' },
      { key: 'video', labelZh: '视频帖', labelEn: 'Video', count: videoPostCount, pct: Math.round((videoPostCount / formatDenom) * 100), color: '#ef4444' },
    ];

    const payoutsAll = Array.isArray(m.payouts) ? m.payouts : (Array.isArray(a.ocr?.payouts) ? a.ocr.payouts : []);
    const yearPayouts = payoutsAll
      .filter((p) => p && p.date >= yearStart && p.date <= yearEnd && safeNum(p.amount, 0) > 0)
      .sort((x, y) => String(x.date).localeCompare(String(y.date)));
    const yearEarnings = Math.round(yearPayouts.reduce((s, p) => s + safeNum(p.amount, 0), 0) * 100) / 100;
    const totalEarnings = safeNum(m.earnings?.total ?? a.ocr?.total, yearEarnings);
    const bestPayout = yearPayouts.reduce((best, p) => (!best || p.amount > best.amount ? p : best), null);
    const rpm = m.earnings?.calib?.rpm?.mid ?? m.earnings?.cal?.rpm?.mid ?? (verifiedImpressions > 0 && yearEarnings > 0 ? (yearEarnings / verifiedImpressions) * 1000 : null);

    const verifiedShare = totalImpressions > 0 ? verifiedImpressions / totalImpressions : 0;
    const verifiedVsAvg = verifiedShare > 0 ? Math.round((verifiedShare / 0.1) * 10) / 10 : null;

    const impProg = m.progress?.impressions || m.progress?.views || null;
    const viewsTarget = safeNum(impProg?.target, 500000) || 500000;
    const rawViews90d = impProg?.current != null && Number.isFinite(Number(impProg.current))
      ? Number(impProg.current)
      : (m.rolling90?.value != null && Number.isFinite(Number(m.rolling90.value))
        ? Number(m.rolling90.value)
        : computeRolling90ImpV(daily));
    const views90d = safeNum(rawViews90d, 0);
    const isMonetized = tier === 'tierC'
      || Boolean(m.isEnrolled || a.ocr?.status === 'enrolled' || yearEarnings > 0 || totalEarnings > 0 || payoutsAll.length > 0);
    const viewsReached = isMonetized || (viewsTarget > 0 && views90d >= viewsTarget);
    const rawViewsPct = viewsTarget > 0 ? Math.min(100, Math.round((views90d / viewsTarget) * 1000) / 10) : 0;
    const viewsPct = viewsReached ? 100 : rawViewsPct;
    const followersCurrent = safeNum(a.verifiedFollowers ?? m.verifiedFollowers ?? m.progress?.followers?.current, 0);
    const followersTarget = safeNum(m.progress?.followers?.target, 500) || 500;
    let etaDays = null;
    if (viewsReached) {
      etaDays = 0;
    } else {
      const est = E();
      const rawEta = m.progress?.eta?.days ?? m.eta?.days
        ?? (est && typeof est.etaDays === 'function'
          ? est.etaDays(daily, viewsTarget, impProg?.source === 'page' ? views90d : null)?.days
          : null);
      etaDays = rawEta != null && Number.isFinite(Number(rawEta)) && Number(rawEta) >= 0 ? Number(rawEta) : null;
    }

    const coveredDays = yearDailyKeys.length;
    const hasData = totalImpressions > 0 || verifiedImpressions > 0 || yearPosts.length > 0 || yearEarnings > 0 || totalEarnings > 0 || views90d > 0;
    const scopeLabel = lang === 'en' ? `${yearStr} Full-Year X Report` : `${yearStr}全年 X 报告`;
    const explicitBlue = typeof a.isBlueVerified === 'boolean'
      ? a.isBlueVerified
      : (typeof m.isBlueVerified === 'boolean' ? m.isBlueVerified : null);
    const isBlueVerified = explicitBlue !== null ? explicitBlue : tier !== 'tierA';

    const stats = {
      year: yearStr,
      now,
      lang,
      tz,
      tier,
      hasData,
      scopeLabel,
      handle: a.handle || m.handle || 'creator',
      displayName: a.displayName || m.displayName || a.handle || m.handle || 'X Creator',
      avatar: a.avatar || m.avatar || '',
      isBlueVerified,
      followers: safeNum(a.followers ?? m.followers, 0),
      verifiedFollowers: followersCurrent,
      totalImpressions,
      verifiedImpressions,
      verifiedShare,
      verifiedVsAvg,
      monthlyImpressions,
      activeDays: activeDaySet.size,
      coveredDays,
      longestStreak: computeLongestStreak(activeDaySet),
      maxDay,
      dayImpMap,
      activeDaySet,
      peakCut,
      postCount: yearPosts.length,
      originalCount: totalOriginalPosts,
      totalChars,
      imagePostCount,
      articleCount,
      videoPostCount,
      totalLikes,
      totalBookmarks,
      totalReplies,
      totalReposts,
      topPost,
      topFollowsPost,
      busiestDay,
      latestNight,
      formatBreakdown,
      totalEarnings,
      yearEarnings,
      payoutCount: yearPayouts.length || payoutsAll.length,
      payoutBars: (yearPayouts.length ? yearPayouts : payoutsAll).slice(-12),
      bestPayout,
      rpm,
      isMonetized,
      viewsReached,
      views90d,
      viewsTarget,
      viewsPct,
      followersTarget,
      etaDays,
      yearPosts,
    };
    stats.mbti = computeCreatorMbti(stats);
    return stats;
  }

  const api = {
    TEMPLATES,
    reportYear,
    allTemplates,
    getTemplateMeta,
    hasAnnualReportData,
    canShowAnnualReport,
    detectTier,
    recommendedTemplateId,
    orderTemplatesForUser,
    computeCreatorMbti,
    collectAnnualData,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportData: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
