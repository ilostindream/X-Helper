/* 对齐 XGuru 0.1.29 src/pro/annual-report/black-gold.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告 · 黑金全景战报（Pro 会员专属模块）：
 * 1. 定义第 9 套殿堂级黑金全景模板（24h 极坐标时钟、互动圈层 Top 5、Top 3 爆款原帖、关键词云）；
 * 2. 为免费用户提供“个性化头像/@handle + 虚拟硬核示例”预览数据；已开通 Pro/试用后直接切换本人真实数据；
 * 3. 本文件归属 src/pro/，随商店版分发，开源分发自动排除。
 */
(function (root) {
  'use strict';

  const TEMPLATE = {
    id: 'black-gold',
    nameZh: '黑金全景战报',
    nameEn: 'Black-Gold Pro',
    badgeZh: 'Pro 专属',
    badgeEn: 'Pro Exclusive',
    width: 1080,
    height: 1860,
    accent: '#f5b800',
    tiers: ['tierA', 'tierB', 'tierC'],
    supportsHideMoney: true,
    sticker: null,
    proOnly: true,
  };

  const SAMPLE_HOURS = [
    18, 12, 8, 5, 4, 5,
    9, 16, 28, 36, 44, 52,
    46, 38, 48, 58, 62, 66,
    72, 78, 86, 98, 92, 64,
  ];

  const SAMPLE_CIRCLES = [
    { label: '@op7418', count: 86 },
    { label: '@dotey', count: 64 },
    { label: '@oran_ge', count: 51 },
    { label: '@Vista8', count: 39 },
    { label: '@levelsio', count: 28 },
  ];

  const SAMPLE_TOP_POSTS = [
    {
      impressions: 1846000,
      saveLikePct: 38,
      follows: 840,
      textZh: '我用 AI 搭完一套自动化工作流，30 天实测复盘…',
      textEn: 'Built an end-to-end AI workflow in 30 days — full breakdown…',
    },
    {
      impressions: 924000,
      saveLikePct: 31,
      follows: 412,
      textZh: '蓝V收益算法实测：这 3 个指标最关键…',
      textEn: 'Verified creator payout math: these 3 signals matter most…',
    },
    {
      impressions: 641000,
      saveLikePct: 29,
      follows: 295,
      textZh: '独立开发者出海前 1000 用户的冷启动清单…',
      textEn: 'First 1,000 global users playbook for indie builders…',
    },
  ];

  const SAMPLE_KEYWORDS_ZH = [
    'AI', '工作流', '产品', '增长', '变现', '自动化', '蓝V',
    '工具', '私域', '出海', 'SaaS', '实测', '内容', '方法论', '独立开发', '复盘',
  ];
  const SAMPLE_KEYWORDS_EN = [
    'AI', 'Workflow', 'Product', 'Growth', 'Revenue', 'Agents', 'Builder',
    'Tools', 'Launch', 'SaaS', 'Systems', 'Ship', 'Writing', 'Code', 'Creator', 'Playbook',
  ];

  const STOP_WORDS = new Set([
    'this', 'that', 'with', 'from', 'have', 'just', 'your', 'about', 'what', 'when', 'where',
    'which', 'their', 'there', 'here', 'been', 'will', 'would', 'could', 'should', 'into',
    'more', 'than', 'then', 'them', 'they', 'some', 'very', 'also', 'even', 'only', 'http',
    'https', 'com', 'www', 'x', 'the', 'and', 'for', 'you', 'are', 'not', 'but', 'all', 'can',
    'out', 'how', 'our', 'one', 'who', 'was', 'has', 'had', 'get', 'got', 'now', 'day', 'new',
    '我们', '你们', '他们', '这个', '那个', '什么', '怎么', '为什么', '一个', '一些', '已经', '可以',
    '如果', '因为', '所以', '但是', '然后', '其实', '真的', '还是', '就是', '不是', '没有', '自己',
    '今天', '昨天', '现在', '觉得', '感觉', '开始', '一样', '很多', '比较', '直接', '一直',
  ]);

  function safeNum(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function buildSampleStats(realStats) {
    const base = realStats || {};
    const en = base.lang === 'en';
    const kwList = (en ? SAMPLE_KEYWORDS_EN : SAMPLE_KEYWORDS_ZH).map((w, i) => ({
      word: w,
      score: 100 - i * 5,
    }));
    const topPosts = SAMPLE_TOP_POSTS.map((p) => ({
      impressions: p.impressions,
      saveLikePct: p.saveLikePct,
      follows: p.follows,
      text: en ? p.textEn : p.textZh,
    }));
    return {
      ...base,
      tier: 'tierC',
      isMonetized: true,
      yearEarnings: 6420,
      totalEarnings: 6420,
      totalImpressions: 12800000,
      verifiedImpressions: 2227200,
      verifiedShare: 0.174,
      activeDays: 312,
      postCount: 428,
      _isProSample: true,
      _bgSample: {
        activeDays: 312,
        totalImpressions: 12800000,
        verifiedSharePct: 17.4,
        engagementRate: 2.8,
        earningsAmount: 6420,
        hours: SAMPLE_HOURS.slice(),
        goldenWindow: '21:00 - 23:00',
        circleMode: 'handles',
        circles: SAMPLE_CIRCLES.slice(),
        topPosts,
        keywords: kwList,
      },
    };
  }

  function computeGoldenWindow(hours) {
    let bestStart = 21;
    let bestSum = -1;
    for (let h = 0; h < 24; h++) {
      const s = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24];
      if (s > bestSum) {
        bestSum = s;
        bestStart = h;
      }
    }
    const endH = (bestStart + 2) % 24;
    return `${String(bestStart).padStart(2, '0')}:00 - ${String(endH).padStart(2, '0')}:00`;
  }

  function extractTopKeywords(posts, stats, en) {
    const counts = new Map();
    const bump = (w, weight) => {
      const clean = String(w || '').trim();
      if (!clean || clean.length < 2) return;
      if (STOP_WORDS.has(clean.toLowerCase())) return;
      if (/^\d+$/.test(clean)) return;
      counts.set(clean, (counts.get(clean) || 0) + weight);
    };

    const domainTerms = [
      'AI', 'Agent', 'Prompt', 'Claude', 'GPT', 'Gemini', 'Codex', 'SaaS', 'Indie',
      'X', 'MCP', 'API', '工作流', '自动化', '产品', '出海', '变现', '增长', '复盘',
      '开源', '工具', '蓝V', '方法论', '独立开发', '效率', '内容', '私域', '实测',
    ];
    for (const p of posts) {
      const txt = `${p.title || ''} ${p.text || ''} ${p.noteExcerpt || ''}`;
      for (const term of domainTerms) {
        const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        const matches = txt.match(re);
        if (matches) bump(term, matches.length * 3);
      }
      const tokens = txt.match(/#[A-Za-z0-9_\u4e00-\u9fa5]{2,12}|[A-Za-z][A-Za-z0-9-]{2,12}/g) || [];
      for (const tok of tokens) {
        const w = tok.startsWith('#') ? tok.slice(1) : tok;
        bump(w, 1);
      }
    }

    const themeDefaults = (stats?.mbti?.themes || []).map((t) => t.label);
    // 偏离原版：词云不足 16 不用 SAMPLE_KEYWORDS 示例词填充冒充本人关键词
    for (const lbl of themeDefaults) {
      if (counts.size >= 16) break;
      if (!counts.has(lbl)) counts.set(lbl, 0.5);
    }

    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([word, score]) => ({ word, score }));
  }

  function collectBlackGoldData(stats) {
    const s = stats || {};
    if (s._isProSample && s._bgSample) return s._bgSample;
    const en = s.lang === 'en';
    const posts = Array.isArray(s.yearPosts) ? s.yearPosts : [];

    const hours = new Array(24).fill(0);
    for (const p of posts) {
      if (Number.isFinite(p._hour)) {
        const h = ((Math.round(p._hour) % 24) + 24) % 24;
        hours[h] += 1;
      }
    }
    const maxHour = Math.max(...hours);
    const hasHourActivity = maxHour > 0;
    const finalHours = hours; // 偏离原版：无帖子时不填 SAMPLE_HOURS 示例活跃时钟
    const goldenWindow = hasHourActivity ? computeGoldenWindow(finalHours) : '21:00 - 23:00';

    // Top 5 interaction circle handles from replies/mentions, fallback to Top 5 months
    const selfHandle = String(s.handle || '').toLowerCase();
    const handleCounts = new Map();
    for (const p of posts) {
      const candidates = [];
      if (p.replyToHandle) candidates.push(p.replyToHandle);
      if (p.inReplyToScreenName) candidates.push(p.inReplyToScreenName);
      const mentions = String(p.text || '').match(/@([A-Za-z0-9_]{2,18})/g) || [];
      for (const m of mentions) candidates.push(m.slice(1));
      for (const rawH of candidates) {
        const clean = String(rawH || '').replace(/^@/, '').trim();
        if (!clean || clean.toLowerCase() === selfHandle) continue;
        handleCounts.set(clean, (handleCounts.get(clean) || 0) + 1);
      }
    }

    let circleMode = 'handles';
    let circles = [...handleCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([h, c]) => ({ label: `@${h}`, count: c }));

    if (circles.length < 3) {
      circleMode = 'months';
      const monthly = Array.isArray(s.monthlyImpressions) ? s.monthlyImpressions : [];
      const monthRows = monthly
        .map((val, idx) => ({
          label: en ? `Month ${idx + 1}` : `${idx + 1} 月`,
          count: safeNum(val, 0),
        }))
        .filter((r) => r.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      circles = monthRows.length
        ? monthRows
        : [{ label: en ? 'Full Year' : '全年累计', count: safeNum(s.totalImpressions, 0) }];
    }

    // Top 3 original posts by impressions
    const originals = posts
      .filter((p) => p && p.kind !== 'reply')
      .slice()
      .sort((a, b) => safeNum(b.impressions, 0) - safeNum(a.impressions, 0))
      .slice(0, 3);
    const topPosts = originals.map((p) => {
      const likes = Math.max(1, safeNum(p.likes, 0));
      const bms = safeNum(p.bookmarks, 0);
      const saveLikePct = Math.min(99, Math.round((bms / likes) * 100));
      return {
        impressions: safeNum(p.impressions, 0),
        saveLikePct,
        follows: safeNum(p.follows, 0),
        text: String(p.title || p.noteExcerpt || p.text || '').replace(/\s+/g, ' ').trim(),
      };
    });
    while (topPosts.length < 3) {
      const idx = topPosts.length;
      const fb = SAMPLE_TOP_POSTS[idx];
      topPosts.push({
        impressions: 0,
        saveLikePct: 0,
        follows: 0,
        // 偏离原版：占位行不用 SAMPLE_TOP_POSTS 示例帖文冒充本人 Top 帖，
        // 用绘制层既有空态文案（metricLine 同句）
        text: en ? 'Ready to sync viral post data' : '刷新主面板内容列表后自动填入',
        isPlaceholder: true,
      });
    }

    const totalEng = safeNum(s.totalLikes, 0) + safeNum(s.totalBookmarks, 0) + safeNum(s.totalReplies, 0) + safeNum(s.totalReposts, 0);
    const totalImp = safeNum(s.totalImpressions, 0);
    const engRate = totalImp > 0 && totalEng > 0
      ? Math.max(0.1, Math.round((totalEng / totalImp) * 1000) / 10)
      : 0;
    const earningsAmount = safeNum(s.yearEarnings > 0 ? s.yearEarnings : s.totalEarnings, 0);

    return {
      activeDays: safeNum(s.activeDays, 0),
      totalImpressions: totalImp,
      verifiedSharePct: Math.round((safeNum(s.verifiedShare, 0)) * 1000) / 10,
      engagementRate: engRate,
      earningsAmount,
      hours: finalHours,
      goldenWindow,
      circleMode,
      circles,
      topPosts,
      keywords: extractTopKeywords(posts, s, en),
    };
  }

  function drawBlackGoldPoster(g, W, H, stats, opts, qrUrl, avatarImg, h) {
    const { rr, setFont, fitText, fmtImp, fmtMoney, drawVerifiedCheck, drawAvatar, drawQr } = h;
    const s = stats || {};
    const o = opts || {};
    const en = s.lang === 'en';
    const hideMoney = Boolean(o.hideMoney);
    const bg = collectBlackGoldData(s);

    // 1. Deep Obsidian Canvas
    const obs = g.createLinearGradient(0, 92, 0, H);
    obs.addColorStop(0, '#090b10');
    obs.addColorStop(0.55, '#0c1018');
    obs.addColorStop(1, '#080a0f');
    g.fillStyle = obs;
    g.fillRect(0, 0, W, H);

    // Subtle top ambient gold glow
    const amb = g.createRadialGradient(W * 0.5, 160, 20, W * 0.5, 160, 520);
    amb.addColorStop(0, 'rgba(245, 184, 0, 0.14)');
    amb.addColorStop(1, 'rgba(245, 184, 0, 0)');
    g.fillStyle = amb;
    g.fillRect(0, 92, W, 620);

    // 2. Top Gold Header Bar
    const goldHd = g.createLinearGradient(0, 0, W, 92);
    goldHd.addColorStop(0, '#ffd54f');
    goldHd.addColorStop(0.5, '#f5b800');
    goldHd.addColorStop(1, '#f59e0b');
    g.fillStyle = goldHd;
    g.fillRect(0, 0, W, 92);
    g.fillStyle = '#090b10';
    setFont(g, 42, 900);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(en ? `${s.year} X Creator Panoramic Report` : `${s.year} X 创作者年度全景战报`, W / 2, 47);

    // 3. Account Identity Row
    g.save();
    g.strokeStyle = '#f5b800';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(102, 158, 43, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    drawAvatar(g, avatarImg, 102, 158, 40, s.displayName);

    g.fillStyle = '#ffffff';
    setFont(g, 34, 800);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    const handleStr = fitText(g, `@${s.handle || 'creator'}`, 460);
    g.fillText(handleStr, 164, 128);
    if (s.isBlueVerified !== false) {
      const hw = g.measureText(handleStr).width;
      drawVerifiedCheck(g, 164 + hw + 22, 146, 14, '#1d9bf0');
    }

    g.fillStyle = '#cbd5e1';
    setFont(g, 21, 500);
    g.fillText(
      en ? `${s.year} Full-Year Telemetry · ${bg.activeDays} Active Days` : `${s.year} 全年创作数据全景复盘 · 活跃 ${bg.activeDays} 天`,
      164,
      174
    );

    if (s._isProSample) {
      const tag = en ? 'PRO PREVIEW' : 'PRO 专属示例';
      setFont(g, 19, 800);
      const tw = g.measureText(tag).width + 30;
      g.save();
      g.fillStyle = 'rgba(245, 184, 0, 0.16)';
      g.strokeStyle = 'rgba(251, 191, 36, 0.65)';
      g.lineWidth = 1.6;
      rr(g, W - 56 - tw, 134, tw, 38, 19);
      g.fill();
      g.stroke();
      g.fillStyle = '#fde047';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tag, W - 56 - tw / 2, 153);
      g.restore();
    }

    // 4. 4-Column KPI Row
    const kpiY = 224;
    const kpiH = 148;
    const kpiGap = 14;
    const kpiW = (W - 112 - kpiGap * 3) / 4;
    const hasMoney = bg.earningsAmount > 0 || s.isMonetized;
    const kpis = [
      hasMoney
        ? [en ? 'Creator Payouts' : '累计内容收益', fmtMoney(bg.earningsAmount, hideMoney), true]
        : [en ? 'Year Posts' : '全年发帖数', en ? String(s.postCount || 0) : `${s.postCount || 0} 条`, true],
      [en ? 'Total Views' : '全年总曝光', fmtImp(bg.totalImpressions, s.lang), false],
      [en ? 'Verified Share' : '蓝V曝光占比', `${bg.verifiedSharePct}%`, false],
      [en ? 'Engagement' : '综合互动率', bg.engagementRate > 0 ? `${bg.engagementRate}%` : '—', false],
    ];
    kpis.forEach(([lbl, val, isGold], idx) => {
      const x = 56 + idx * (kpiW + kpiGap);
      g.save();
      if (isGold) {
        const cg = g.createLinearGradient(x, kpiY, x, kpiY + kpiH);
        cg.addColorStop(0, '#ffd54f');
        cg.addColorStop(1, '#f59e0b');
        g.fillStyle = cg;
        rr(g, x, kpiY, kpiW, kpiH, 18);
        g.fill();
      } else {
        g.fillStyle = '#111622';
        g.strokeStyle = 'rgba(245, 184, 0, 0.28)';
        g.lineWidth = 1.6;
        rr(g, x, kpiY, kpiW, kpiH, 18);
        g.fill();
        g.stroke();
      }
      g.fillStyle = isGold ? '#1c1917' : '#cbd5e1';
      setFont(g, 20, 700);
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(fitText(g, lbl, kpiW - 20), x + kpiW / 2, kpiY + 26);

      g.fillStyle = isGold ? '#090b10' : '#fbbf24';
      let vsz = 48;
      setFont(g, vsz, 900);
      while (g.measureText(val).width > kpiW - 24 && vsz > 28) {
        vsz -= 2;
        setFont(g, vsz, 900);
      }
      g.textBaseline = 'middle';
      g.fillText(val, x + kpiW / 2, kpiY + 100);
      g.restore();
    });

    // Helper for Obsidian Section Panels
    const drawObsidianBox = (x, y, w, bh) => {
      g.save();
      g.fillStyle = '#101521';
      g.strokeStyle = 'rgba(245, 184, 0, 0.24)';
      g.lineWidth = 1.6;
      rr(g, x, y, w, bh, 20);
      g.fill();
      g.stroke();
      g.restore();
    };

    // 5. Middle Left & Right Panels
    const midY = 392;
    const midH = 468;
    const midW = (W - 112 - 16) / 2;

    // 5A. 24h Polar Active Clock
    drawObsidianBox(56, midY, midW, midH);
    g.fillStyle = '#ffffff';
    setFont(g, 27, 800);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? '24h Active Clock' : '24h 活跃时钟', 82, midY + 24);

    // Small clock icon + golden window
    g.save();
    g.strokeStyle = '#fbbf24';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(92, midY + 71, 10, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(92, midY + 65);
    g.lineTo(92, midY + 71);
    g.lineTo(97, midY + 73);
    g.stroke();
    g.restore();
    g.fillStyle = '#fbbf24';
    setFont(g, 19, 700);
    g.fillText(en ? `${bg.goldenWindow} Peak Window` : `${bg.goldenWindow} 黄金创作时段`, 110, midY + 61);

    const cx = 56 + midW / 2;
    const cy = midY + 278;
    const rOut = 134;
    const rIn = 34;
    g.save();
    [0.48, 0.74, 1].forEach((k) => {
      g.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      g.lineWidth = 1.2;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.arc(cx, cy, rIn + (rOut - rIn) * k, 0, Math.PI * 2);
      g.stroke();
    });
    g.setLineDash([]);
    for (let sIdx = 0; sIdx < 8; sIdx++) {
      const a = -Math.PI / 2 + (sIdx * Math.PI) / 4;
      g.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      g.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      g.stroke();
    }
    const maxHVal = Math.max(1, ...bg.hours);
    bg.hours.forEach((val, hr) => {
      const norm = val / maxHVal;
      const rBar = rIn + 14 + norm * (rOut - rIn - 14);
      const midA = -Math.PI / 2 + (hr * Math.PI) / 12;
      const halfSpan = (Math.PI / 24) * 0.74;
      const isHot = norm >= 0.76;
      const wg = g.createRadialGradient(cx, cy, rIn, cx, cy, rBar);
      if (isHot) {
        wg.addColorStop(0, '#d97706');
        wg.addColorStop(1, '#ffe066');
      } else {
        wg.addColorStop(0, '#78350f');
        wg.addColorStop(1, '#d97706');
      }
      g.fillStyle = wg;
      g.beginPath();
      g.arc(cx, cy, rBar, midA - halfSpan, midA + halfSpan);
      g.arc(cx, cy, rIn + 2, midA + halfSpan, midA - halfSpan, true);
      g.closePath();
      g.fill();
    });
    // Center 24h badge
    g.fillStyle = '#0c1018';
    g.strokeStyle = '#fbbf24';
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(cx, cy, 31, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#fbbf24';
    setFont(g, 21, 900);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('24h', cx, cy + 1);

    // 8 Hour Markers
    const hrLabels = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];
    hrLabels.forEach((lbl, idx) => {
      const a = -Math.PI / 2 + (idx * Math.PI) / 4;
      const lx = cx + Math.cos(a) * (rOut + 24);
      const ly = cy + Math.sin(a) * (rOut + 22);
      g.fillStyle = idx === 7 || idx === 0 ? '#fde047' : '#94a3b8';
      setFont(g, 15.5, 600);
      g.fillText(lbl, lx, ly);
    });
    g.restore();

    // 5B. Right Panel: High-Frequency Circle Top 5 / Peak Months
    const rx = 56 + midW + 16;
    drawObsidianBox(rx, midY, midW, midH);
    g.fillStyle = '#ffffff';
    setFont(g, 27, 800);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    const circleTitle = bg.circleMode === 'handles'
      ? (en ? 'Top 5 Reply Circle' : '高频互动圈层 Top 5')
      : (en ? 'Top 5 Peak Months' : '高峰曝光月度 Top 5');
    g.fillText(circleTitle, rx + 26, midY + 24);

    const maxCircle = Math.max(1, ...bg.circles.map((c) => c.count));
    bg.circles.forEach((item, idx) => {
      const iy = midY + 90 + idx * 72;
      const isTop1 = idx === 0;
      g.fillStyle = isTop1 ? '#fbbf24' : '#1e293b';
      rr(g, rx + 26, iy, 34, 34, 8);
      g.fill();
      g.fillStyle = isTop1 ? '#090b10' : '#f8fafc';
      setFont(g, 19, 800);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(idx + 1), rx + 43, iy + 18);

      g.fillStyle = isTop1 ? '#ffffff' : '#cbd5e1';
      setFont(g, 21, isTop1 ? 800 : 600);
      g.textAlign = 'left';
      g.fillText(fitText(g, item.label, midW - 190), rx + 74, iy + 17);

      const countStr = bg.circleMode === 'handles'
        ? (en ? `${item.count}` : `${item.count}次`)
        : fmtImp(item.count, s.lang);
      g.fillStyle = isTop1 ? '#fbbf24' : '#34d399';
      setFont(g, 20, 800);
      g.textAlign = 'right';
      g.fillText(countStr, rx + midW - 26, iy + 17);

      // Bar
      const trackX = rx + 74;
      const trackW = midW - 100;
      const bw = Math.max(24, Math.round((item.count / maxCircle) * trackW));
      g.fillStyle = '#1a2232';
      rr(g, trackX, iy + 40, trackW, 10, 5);
      g.fill();
      const bgBar = g.createLinearGradient(trackX, 0, trackX + bw, 0);
      if (isTop1) {
        bgBar.addColorStop(0, '#f59e0b');
        bgBar.addColorStop(1, '#fde047');
      } else {
        bgBar.addColorStop(0, '#059669');
        bgBar.addColorStop(1, '#34d399');
      }
      g.fillStyle = bgBar;
      rr(g, trackX, iy + 40, bw, 10, 5);
      g.fill();
    });

    // 6. Top 3 Viral Posts Panel
    const pY = 880;
    const pH = 392;
    drawObsidianBox(56, pY, W - 112, pH);
    g.fillStyle = '#ffffff';
    setFont(g, 27, 800);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? 'Top 3 Viral Breakout Posts' : '年度 Top 3 吸金爆款原帖', 82, pY + 24);

    bg.topPosts.forEach((post, idx) => {
      const ry = pY + 78 + idx * 100;
      g.save();
      g.fillStyle = idx === 0 ? 'rgba(245, 184, 0, 0.08)' : '#141a26';
      g.strokeStyle = idx === 0 ? 'rgba(245, 184, 0, 0.42)' : 'rgba(148, 163, 184, 0.16)';
      g.lineWidth = 1.4;
      rr(g, 82, ry, W - 164, 88, 16);
      g.fill();
      g.stroke();
      g.restore();

      // #1/#2/#3 Gold Square
      g.fillStyle = '#fbbf24';
      rr(g, 96, ry + 12, 64, 64, 14);
      g.fill();
      g.fillStyle = '#090b10';
      setFont(g, 28, 900);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`#${idx + 1}`, 128, ry + 45);

      const metricLine = post.isPlaceholder
        ? (en ? 'Ready to sync viral post data' : '刷新主面板内容列表后自动填入')
        : (en
          ? `${fmtImp(post.impressions, 'en')} views · ${post.saveLikePct}% bookmark/like · +${post.follows} follows`
          : `${fmtImp(post.impressions, 'zh')} 曝光 · 藏赞比 ${post.saveLikePct}% · +${post.follows} 涨粉`);
      g.fillStyle = '#fbbf24';
      setFont(g, 21, 800);
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.fillText(fitText(g, metricLine, 580), 180, ry + 16);

      g.fillStyle = '#e2e8f0';
      setFont(g, 21, 500);
      g.fillText(fitText(g, post.text || (en ? 'Top X post of the year' : '年度高赞高传播原帖代表作'), 580), 180, ry + 50);

      // Right Sparkline
      const sx = 804;
      const sw = 188;
      const pts = [0.85, 0.72, 0.76, 0.56, 0.62, 0.44, 0.48, 0.28, 0.34, 0.14];
      g.save();
      g.beginPath();
      pts.forEach((pyRatio, pi) => {
        const px = sx + (pi / (pts.length - 1)) * sw;
        const py = ry + 18 + pyRatio * 52;
        if (pi === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.strokeStyle = '#fbbf24';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke();
      g.lineTo(sx + sw, ry + 72);
      g.lineTo(sx, ry + 72);
      g.closePath();
      const sg = g.createLinearGradient(0, ry + 18, 0, ry + 72);
      sg.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
      sg.addColorStop(1, 'rgba(251, 191, 36, 0)');
      g.fillStyle = sg;
      g.fill();
      g.restore();
    });

    // 7. Creator Keyword Cloud
    const kY = 1292;
    const kH = 408;
    drawObsidianBox(56, kY, W - 112, kH);
    g.fillStyle = '#ffffff';
    setFont(g, 27, 800);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? 'Creator Keyword Cloud' : '年度创作关键词云', 82, kY + 24);

    // Deterministic collision-free editorial cloud slots relative to center (520, kY + 230)
    const cloudSlots = [
      { dx: 0, dy: 4, sz: 108, col: '#fbbf24', glow: true, maxW: 320 },
      { dx: -258, dy: -46, sz: 54, col: '#fde047', glow: false, maxW: 220 },
      { dx: 268, dy: -22, sz: 52, col: '#fde047', glow: false, maxW: 220 },
      { dx: -240, dy: 58, sz: 50, col: '#f8fafc', glow: false, maxW: 210 },
      { dx: 244, dy: 64, sz: 48, col: '#f8fafc', glow: false, maxW: 210 },
      { dx: -10, dy: -104, sz: 42, col: '#f8fafc', glow: false, maxW: 220 },
      { dx: 18, dy: 112, sz: 44, col: '#fbbf24', glow: false, maxW: 220 },
      { dx: 210, dy: -98, sz: 34, col: '#f8fafc', glow: false, maxW: 190 },
      { dx: -200, dy: -116, sz: 28, col: '#cbd5e1', glow: false, maxW: 180 },
      { dx: 382, dy: -82, sz: 24, col: '#94a3b8', glow: false, maxW: 140 },
      { dx: -386, dy: 6, sz: 24, col: '#94a3b8', glow: false, maxW: 140 },
      { dx: 384, dy: 34, sz: 24, col: '#cbd5e1', glow: false, maxW: 140 },
      { dx: -340, dy: 122, sz: 25, col: '#94a3b8', glow: false, maxW: 170 },
      { dx: 320, dy: 126, sz: 26, col: '#cbd5e1', glow: false, maxW: 170 },
    ];
    cloudSlots.forEach((slot, idx) => {
      const kw = bg.keywords[idx];
      if (!kw) return;
      g.save();
      if (slot.glow) {
        g.shadowColor = 'rgba(251, 191, 36, 0.48)';
        g.shadowBlur = 24;
      }
      g.fillStyle = slot.col;
      let sz = slot.sz;
      setFont(g, sz, 900);
      while (g.measureText(kw.word).width > slot.maxW && sz > 18) {
        sz -= 2;
        setFont(g, sz, 900);
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(kw.word, 536 + slot.dx, kY + 232 + slot.dy);
      g.restore();
    });

    // 8. Bottom Gold CTA Banner + White QR
    const bY = H - 138;
    const goldFt = g.createLinearGradient(0, bY, W, H);
    goldFt.addColorStop(0, '#fbbf24');
    goldFt.addColorStop(1, '#f59e0b');
    g.fillStyle = goldFt;
    g.fillRect(0, bY, W, H - bY);

    g.fillStyle = '#090b10';
    setFont(g, 31, 900);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(
      en ? `Unlock your ${s.year} X Telemetry · X助手` : `生成你的 ${s.year} X 年度战报 · X助手`,
      64,
      bY + (H - bY) / 2
    );
    drawQr(g, qrUrl, W - 166, bY + 21, 96, { pad: 8, bg: '#ffffff', fg: '#090b10' });
  }

  function pickTone(tone, map) {
    return map[tone] || map.natural;
  }

  function buildShareCopy(stats, opts) {
    const o = opts || {};
    const s = stats || {};
    const lang = o.lang === 'en' || s.lang === 'en' ? 'en' : 'zh';
    const en = lang === 'en';
    const tone = o.tone || 'natural';
    const hideMoney = Boolean(o.hideMoney);
    const yr = s.year || '2026';
    const bg = collectBlackGoldData(s);
    const impText = bg.totalImpressions >= 1e4
      ? (en ? `${(bg.totalImpressions / 1e6).toFixed(1).replace(/\.0$/, '')}M` : `${(bg.totalImpressions / 1e4).toFixed(1).replace(/\.0$/, '')}万`)
      : String(Math.round(bg.totalImpressions));
    const topKw = (bg.keywords || []).slice(0, 3).map((k) => k.word).join(' / ') || 'AI';

    if (hideMoney || !bg.earningsAmount) {
      return en
        ? pickTone(tone, {
          natural: `My ${yr} X Black-Gold Telemetry is out: ${impText} views, ${bg.activeDays} active days, top themes: ${topKw}.`,
          flex: `${yr} X Black-Gold Report: ${impText} views · ${bg.verifiedSharePct}% verified · Peak window ${bg.goldenWindow} · Top tags: ${topKw}.`,
          playful: `My ${yr} black-gold telemetry caught my ${bg.goldenWindow} posting habit red-handed — ${impText} views across ${bg.activeDays} active days.`,
          milestone: `${yr} Black-Gold check-in: ${impText} views across ${bg.activeDays} active days. Top themes: ${topKw}.`,
          hype: `Black-Gold telemetry unlocked! ${impText} views & peak energy at ${bg.goldenWindow} in ${yr}!`,
        })
        : pickTone(tone, {
          natural: `刚出炉的 ${yr} 黑金全景战报：全年 ${impText} 曝光、活跃 ${bg.activeDays} 天，高频创作词是「${topKw}」。`,
          flex: `${yr} X 黑金战报：${impText} 总曝光 · 活跃 ${bg.activeDays} 天 · 黄金时段 ${bg.goldenWindow} · 关键词 ${topKw}。`,
          playful: `拉完这张黑金全景图直接被看透了：最常在 ${bg.goldenWindow} 爆肝写「${topKw}」，居然攒了 ${impText} 曝光。`,
          milestone: `${yr} 黑金年度存档：活跃 ${bg.activeDays} 天、收获 ${impText} 曝光，重点深耕「${topKw}」。`,
          hype: `黑金全景战报太硬核了！${yr} 全年跑出 ${impText} 曝光，黄金时段 ${bg.goldenWindow} 火力全开！`,
        });
    }

    const moneyText = '$' + bg.earningsAmount.toLocaleString('en-US', { minimumFractionDigits: bg.earningsAmount >= 100 ? 0 : 2, maximumFractionDigits: 2 });
    return en
      ? pickTone(tone, {
        natural: `My ${yr} X Black-Gold Report: ${moneyText} earned, ${impText} views, peak window ${bg.goldenWindow}, top focus: ${topKw}.`,
        flex: `${yr} Black-Gold Telemetry: ${moneyText} payouts · ${impText} views · ${bg.verifiedSharePct}% verified · ${bg.activeDays} active days.`,
        playful: `Nothing humbles or hypes you like a black-gold X telemetry card: ${moneyText} earned mostly around ${bg.goldenWindow}.`,
        milestone: `${yr} Black-Gold milestone: ${moneyText} creator payouts & ${impText} views across ${bg.activeDays} days.`,
        hype: `${moneyText} & ${impText} views locked into my ${yr} Black-Gold Telemetry card! Aiming even higher in 2027!`,
      })
      : pickTone(tone, {
        natural: `2026 黑金全景战报出炉：内容收益 ${moneyText}、总曝光 ${impText}，黄金创作时段在 ${bg.goldenWindow}。`,
        flex: `${yr} X 黑金战报：收益 ${moneyText} · 总曝光 ${impText} · 蓝V占比 ${bg.verifiedSharePct}% · 核心词「${topKw}」。`,
        playful: `这张黑金全景图把我摸得透透的：专挑 ${bg.goldenWindow} 写「${topKw}」，不知不觉攒下 ${moneyText} 和 ${impText} 曝光。`,
        milestone: `${yr} 黑金里程碑：活跃 ${bg.activeDays} 天拿下 ${moneyText} 收益与 ${impText} 曝光，明年继续稳步放大。`,
        hype: `黑金全景战报拉满！${yr} 跑出 ${moneyText} 收益 + ${impText} 曝光，2027 继续把「${topKw}」干到起飞！`,
      });
  }

  const api = {
    TEMPLATE,
    buildSampleStats,
    collectBlackGoldData,
    drawBlackGoldPoster,
    buildShareCopy,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportPro: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
