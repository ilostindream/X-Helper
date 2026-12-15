/* X助手 · 完整前台工作台 · 纯逻辑层（干净室自写）
 * 只做纯函数：收益聚合、推文流速榜、对标归一化、格式化。
 * 硬边界：不碰网络、不碰 DOM、不替用户发送；数据全部由 UI 层从已存在的本地缓存/页面响应传入。
 */
(function (root) {
  'use strict';
  const DAY = 86400000;

  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /** 金额格式：$321.96 / $16 / $1,234 */
  function money(v, decimals) {
    const n = num(v);
    const d = decimals == null ? (n % 1 !== 0 ? 2 : 0) : decimals;
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  /** 数字缩写：34.2万 / 3.4万 / 12.3k */
  function count(v, lang) {
    const n = num(v);
    if (lang === 'en' || lang === 'ja') {
      if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
      if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
      if (n >= 1e4) return (n / 1e3).toFixed(1) + 'k';
      return Math.round(n).toLocaleString('en-US');
    }
    if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
    if (n >= 1e4) return (n / 1e4).toFixed(1) + '万';
    return Math.round(n).toLocaleString('zh-CN');
  }

  /** 流速格式对齐参考：930.1k/h、2.2M/h（中文界面也用 k/M，不用万） */
  function velocityText(v) {
    const n = num(v);
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M/h';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k/h';
    return Math.round(n) + '/h';
  }
  /** 热点池裁剪：按峰值流速保留头部，不按插入顺序（刷时间线灌入的低流速帖不能挤掉高流速帖） */
  function pruneRadar(items, limit, now) {
    const arr = (Array.isArray(items) ? items : []).slice();
    const cap = num(limit) || 200;
    if (arr.length <= cap) return arr;
    const t = num(now) || Date.now();
    const vel = (x) => Math.max(num(x && x.peakVelocity), num(x && x.views) / Math.max(0.1, (t - num(x && x.createdAt)) / 3600000));
    arr.sort((a, b) => vel(b) - vel(a));
    return arr.slice(0, cap);
  }

  /** 相对时间：刚刚 / 3 分钟前 / 2 小时前 */
  function ago(ts, now, lang) {
    const diff = Math.max(0, num(now) - num(ts));
    const min = Math.floor(diff / 60000);
    if (min < 1) return lang === 'zh' || !lang ? '刚刚' : lang === 'ja' ? 'たった今' : 'just now';
    if (min < 60) return lang === 'ja' ? min + '分前' : lang === 'en' ? min + 'm ago' : min + ' 分钟前';
    const hr = Math.floor(min / 60);
    if (hr < 24) return lang === 'ja' ? hr + '時間前' : lang === 'en' ? hr + 'h ago' : hr + ' 小时前';
    const d = Math.floor(hr / 24);
    return lang === 'ja' ? d + '日前' : lang === 'en' ? d + 'd ago' : d + ' 天前';
  }

  function dayLabel(ts, lang) {
    const d = new Date(num(ts));
    const mm = d.getMonth() + 1, dd = d.getDate();
    if (lang === 'en') return mm + '/' + dd;
    if (lang === 'ja') return mm + '/' + dd;
    return mm + '.' + String(dd).padStart(2, '0');
  }

  /**
   * 收益聚合：把 earnings-ui 的 storage 结构整理成工作台需要的 model。
   * raw = { data: xam_earnings_v1, meta: xam_earnings_sync_v1 }
   */
  function buildEarnings(raw, now) {
    const data = (raw && raw.data) || {};
    const meta = (raw && raw.meta) || {};
    now = num(now) || Date.now();
    const payouts = Array.isArray(meta.payouts)
      ? meta.payouts.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      : [];
    const total = num(data.earnTotal != null ? data.earnTotal : meta.total);

    // 近 14 天曝光双折线（从 meta.daily 取）：views=总曝光 imp，verified=认证曝光 impV。
    // 旧实现 views 误取 impV，导致总曝光线与认证线数值相同、双线重合。
    const daily = (meta.daily && typeof meta.daily === 'object') ? meta.daily : {};
    // v1.9.187：占比曲线用每日真实数据 share=impV/imp（复用 X Analytics 的 current_time_series），
    // 不再让两条线各自独立缩放。缺数据当天 share=null（不给假 0），悬停显示「—」。
    const series = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * DAY);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const row = daily[key] || {};
      const imp = num(row.imp != null ? row.imp : (row.views != null ? row.views : row.impV));
      const impV = num(row.impV);
      const share = imp > 0 ? impV / imp : null;
      series.push({ key, ts: d.getTime(), views: imp, verified: impV, share });
    }
    // 每日占比：前日占比 + 近 14 天均值（仅供对比参考，不参与收益估算）
    for (let i = 0; i < series.length; i++) {
      const prev = i > 0 ? series[i - 1] : null;
      series[i].prevShare = prev ? prev.share : null;
    }
    const shareVals = series.filter((s) => s.share != null).map((s) => s.share);
    const avgShare = shareVals.length ? shareVals.reduce((a, b) => a + b, 0) / shareVals.length : null;
    for (let i = 0; i < series.length; i++) series[i].avgShare = avgShare;
    const curViews = num(data.earnCurViews);
    const totalViews = num(data.earnTotalViews);
    const verified90 = num(data.earnVi);
    const vf = num(data.earnVf);
    const verifiedRatio = meta.verifiedRatio != null ? num(meta.verifiedRatio) : (totalViews > 0 ? verified90 / totalViews : 0);
    const nextDateRaw = meta.nextPayoutDate ? String(meta.nextPayoutDate) : '';
    const nextDate = /^\d{4}-\d{2}-\d{2}$/.test(nextDateRaw) ? Date.parse(nextDateRaw) : 0;
    const daysToNext = nextDate > now ? Math.ceil((nextDate - now) / DAY) : null;

    return {
      total,
      payouts,
      series,
      dailyRows: Object.keys(daily).sort().map((k) => ({ key: k, views: num(daily[k] && (daily[k].imp != null ? daily[k].imp : daily[k].views)), verified: num(daily[k] && daily[k].impV) })),
      curViews,
      totalViews,
      verified90,
      verifiedFollowers: vf,
      verifiedRatio,
      daysToNext,
      nextPayoutDate: nextDate,
      nextPayoutDateText: nextDateRaw,
      updatedAt: num(meta.updatedAt),
      hasData: !!(total || payouts.length || verified90 || series.some((s) => s.views))
    };
  }

  /**
   * 推文流速榜：从被动收集的推文里打分排序。
   * items = [{id,text,authorHandle,authorName,avatar,views,likes,reposts,replies,bookmarks,createdAt,url}]
   */
  function buildRadar(items, now, opts) {
    const o = opts || {};
    now = num(now) || Date.now();
    const minViews = num(o.minViews) || 500;
    const limit = num(o.limit) || 15;
    const profile = o.profile || { keywords: [], lang: 'zh' };
    const exclude = clean(o.excludeHandle).replace(/^@/, '').toLowerCase();
    const minVelocity = num(o.minVelocity);
    const maxAgeH = Math.max(1, num(o.maxAgeHours) || 24);
    const scored = (Array.isArray(items) ? items : []).map((t) => {
      if (!t || typeof t !== 'object') return null;
      const views = num(t.views);
      if (views < minViews) return null;
      if (exclude && clean(t.authorHandle).replace(/^@/, '').toLowerCase() === exclude) return null;
      const ageMs = now - num(t.createdAt);
      if (!num(t.createdAt) || ageMs < 0 || ageMs > maxAgeH * 3600000) return null;
      const ageH = Math.max(0.1, ageMs / 3600000);
      const velocity = Math.max(views / ageH, num(t.peakVelocity)); // 峰值流速冻结：与参考一致，池内不随时间衰减
      if (velocity < minVelocity) return null;
      const eng = num(t.likes) + num(t.reposts) + num(t.replies) + num(t.bookmarks);
      const engRate = views > 0 ? eng / views : 0;
      const kw = Array.isArray(profile.keywords) ? profile.keywords : [];
      const text = (clean(t.text) + ' ' + clean(t.translatedText)).toLowerCase();
      const matched = kw.filter((k) => text.indexOf(String(k).toLowerCase()) >= 0);
      return Object.assign({}, t, {
        velocity, engRate, ageH,
        isHighMatch: matched.length > 0,
        matchedTerms: matched,
        score: velocity + engRate * velocity * 0.1 + (matched.length ? velocity * 0.05 : 0)
      });
    }).filter(Boolean);
    const pool = o.onlyMatch ? scored.filter((x) => x.isHighMatch) : scored;
    pool.sort((a, b) => b.velocity - a.velocity || b.score - a.score);
    const perAuthor = {}, picked = [];
    for (const x of pool) {
      const h = clean(x.authorHandle).toLowerCase();
      perAuthor[h] = (perAuthor[h] || 0) + 1;
      if (perAuthor[h] > 2) continue;
      picked.push(x);
      if (picked.length >= limit) break;
    }
    return { items: picked, total: pool.length };
  }

  /** 从自己的推文提取主题画像（用于高匹配判定）：英文词 + 中文二/三字词组 */
  function buildProfile(myPosts) {
    const stop = new Set(['这个','那个','我们','你们','他们','就是','不是','可以','一个','没有','什么','怎么','因为','所以','但是','如果','已经','还是','自己','时候','真的','觉得','知道','现在','今天','the','and','for','that','with','this','you','are','http','https','com','www']);
    const stopChar = '的了是我在和与就都而及或一个没有不也把被让给对从到为以于之这那有要会能可';
    const freq = new Map();
    const add = (w, weight) => { if (w && !stop.has(w)) freq.set(w, (freq.get(w) || 0) + (weight || 1)); };
    (Array.isArray(myPosts) ? myPosts : []).forEach((p) => {
      const text = clean(p && (p.text || p.txt)).toLowerCase();
      if (!text) return;
      (text.match(/#[^\s#]+/g) || []).forEach((h) => add(h.slice(1), 3));
      (text.match(/[a-z][a-z0-9_+-]{1,}/g) || []).forEach((w) => add(w));
      const runs = text.match(/[\u4e00-\u9fff]+/g) || [];
      runs.forEach((run) => {
        for (let n = 2; n <= 3; n++) {
          for (let i = 0; i + n <= run.length; i++) {
            const w = run.slice(i, i + n);
            if ([...w].some((c) => stopChar.indexOf(c) >= 0)) continue;
            add(w, n === 3 ? 1.2 : 1);
          }
        }
      });
    });
    const posts = Array.isArray(myPosts) ? myPosts.length : 0;
    const minFreq = posts >= 5 ? 2 : 1;
    let keywords = Array.from(freq.entries()).filter((e) => e[1] >= minFreq)
      .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 40).map((e) => e[0]);
    // 去掉被更长词包含的短词，减少误匹配
    keywords = keywords.filter((k, i) => !keywords.some((o, j) => j !== i && o.length > k.length && o.indexOf(k) >= 0)).slice(0, 30);
    return { keywords, lang: 'zh' };
  }

  /**
   * 爆款分析：从本人推文里挑高浏览帖，做本地可解释的统计（时段/字数/开头特征）。
   * 不接 AI、不编内容；选题只是把统计事实转成写作入口的提示语。
   */
  function buildHitPosts(items, myHandle, now, opts) {
    const o = opts || {};
    const me = clean(myHandle).replace(/^@/, '').toLowerCase();
    const days = num(o.days) || 7;
    const sortBy = o.sortBy === 'eng' ? 'eng' : 'views';
    const kind = o.kind === 'article' ? 'article' : 'short';
    const cutoff = num(now) - days * DAY;
    const rows = (Array.isArray(items) ? items : []).filter((t) => {
      if (clean(t.authorHandle).replace(/^@/, '').toLowerCase() !== me) return false;
      if (num(t.createdAt) < cutoff) return false;
      const isLong = clean(t.text).length > 280;
      return kind === 'article' ? isLong : !isLong;
    }).map((t) => {
      const views = num(t.views);
      const eng = num(t.likes) + num(t.reposts) + num(t.replies) + num(t.bookmarks);
      const d = new Date(num(t.createdAt));
      return Object.assign({}, t, {
        eng, engRate: views > 0 ? eng / views : 0,
        hour: d.getHours(), chars: clean(t.text).length,
      });
    });
    rows.sort((a, b) => sortBy === 'eng' ? (b.engRate - a.engRate) : (num(b.views) - num(a.views)));
    // 回复曝光占比：同期本人全部帖（不分短帖/文章）里回复帖浏览占总浏览
    let replyViews = 0, totalViews = 0;
    (Array.isArray(items) ? items : []).forEach((t) => {
      if (clean(t.authorHandle).replace(/^@/, '').toLowerCase() !== me) return;
      if (num(t.createdAt) < cutoff || t.kind === 'rt') return;
      totalViews += num(t.views);
      if (t.kind === 'reply' || t.isReply) replyViews += num(t.views);
    });
    const replyShare = totalViews > 0 ? replyViews / totalViews : null;

    // 统计：只在有样本时给事实，不猜平均
    const top = rows.slice(0, 8);
    const hours = top.map((r) => r.hour);
    const avgChars = top.length ? Math.round(top.reduce((s, r) => s + r.chars, 0) / top.length) : null;
    const peaks = {};
    hours.forEach((h) => { peaks[h] = (peaks[h] || 0) + 1; });
    const peakHour = Object.keys(peaks).sort((a, b) => peaks[b] - peaks[a])[0];
    // 爆款公式底行分析（对齐参考版）：以公式样本 Top5 为准——
    // 纯文字篇数、集中发布的 3 小时时段、平均字数与同期其余帖对比，全部真实计算。
    const sample = rows.slice(0, 5);
    const rest = rows.slice(5);
    const hasMedia = (r) => !!(r.hasImage || r.hasVideo || r.thumb || r.img ||
      (Array.isArray(r.media) && r.media.length));
    let winStart = null, winCount = 0;
    for (let h = 0; h <= 21; h++) {
      const c = sample.filter((r) => r.hour >= h && r.hour < h + 3).length;
      if (c > winCount) { winCount = c; winStart = h; }
    }
    const formulaStats = sample.length ? {
      sampleCount: sample.length,
      textOnlyCount: sample.filter((r) => !hasMedia(r)).length,
      windowStart: winCount >= 2 ? winStart : null,
      windowCount: winCount >= 2 ? winCount : 0,
      avgChars: Math.round(sample.reduce((s, r) => s + r.chars, 0) / sample.length),
      restAvgChars: rest.length ? Math.round(rest.reduce((s, r) => s + r.chars, 0) / rest.length) : null,
    } : null;
    return {
      items: top,
      total: rows.length,
      avgChars,
      formulaStats,
      peakHour: peakHour != null ? num(peakHour) : null,
      peakCount: peakHour != null ? peaks[peakHour] : 0,
      replyShare,
    };
  }

  /** 对标账号归一化：从账号库/关注表整理 */
  function buildBenchmarks(accounts, postsByHandle, now) {
    now = num(now) || Date.now();
    return (Array.isArray(accounts) ? accounts : []).map((a) => {
      const handle = clean(a.handle || a.screen_name || '').replace(/^@/, '');
      const byHandle = postsByHandle || {};
      const postKey = Object.keys(byHandle).find((k) => String(k).toLowerCase() === handle.toLowerCase());
      const posts = postKey && Array.isArray(byHandle[postKey]) ? byHandle[postKey] : [];
      const sorted = posts.slice().sort((x, y) => num(y.views || y.favorite_count) - num(x.views || x.favorite_count));
      const top = sorted.slice(0, 5).map((p) => ({
        id: p.id || p.id_str,
        text: clean(p.text),
        views: num(p.views),
        createdAt: num(p.createdAt),
        url: p.url || (handle ? 'https://x.com/' + handle + '/status/' + (p.id || p.id_str) : '')
      }));
      return {
        handle,
        name: clean(a.name || a.displayName || handle),
        avatar: a.avatar || a.profile_image_url || '',
        group: clean(a.group || a.track || '自定义'),
        posts: posts.length,
        top,
        peakViews: top.length ? top[0].views : 0
      };
    }).filter((b) => b.handle);
  }

  /** 从 xam_data_v1 的 authors 提取候选对标（高发布量账号） */
  function candidatesFromAuthors(authors, myHandle, limit) {
    const me = clean(myHandle).replace(/^@/, '').toLowerCase();
    const arr = authors && typeof authors === 'object'
      ? Object.keys(authors).map((k) => Object.assign({ handle: k }, authors[k] || {}))
      : [];
    return arr.filter((a) => {
      const h = clean(a.handle).replace(/^@/, '').toLowerCase();
      return h && h !== me && (num(a.posts || a.count || a.total) >= 3 || num(a.followers) >= 5000);
    }).sort((a, b) => num(b.posts || b.count || b.followers) - num(a.posts || a.count || a.followers))
      .slice(0, num(limit) || 8)
      .map((a) => ({ handle: clean(a.handle).replace(/^@/, ''), name: clean(a.name || a.handle) }));
  }

  /**
   * 账号信息归一化：xam_data_v1.self 存的是字符串 handle，昵称/头像/粉丝数在 authors[handle] 里。
   * 之前 UI 直接读 self.followers / self.name → 恒为 0 / 空，是「0 粉丝、我的账号」的根因。
   */
  function buildAccount(data, verifiedFollowers) {
    const d = data || {};
    const raw = d.self;
    const handle = clean(typeof raw === 'string' ? raw : (raw && (raw.handle || raw.screen_name)) || '').replace(/^@/, '');
    const key = handle.toLowerCase();
    const authors = d.authors && typeof d.authors === 'object' ? d.authors : {};
    const me = authors[key] || {};
    const fc = num(me.fc);
    return {
      handle,
      name: clean(me.name) || handle,
      avatar: clean(me.avatar),
      followers: fc >= 0 ? fc : null,
      verifiedFollowers: num(verifiedFollowers),
      verified: num(verifiedFollowers) > 0
    };
  }

  /**
   * 收益柱状图序列：真实打款 + 可选预估柱。
   * payouts 来自 xam_earnings_sync_v1.payouts（{date,amount}），estimate 来自 EarningsDashboardCore.earningsEstimate().est.mid。
   * 预估柱只在有真实计算值时给出，绝不填固定数。
   */
  function buildPayoutBars(payouts, estimate, maxN) {
    const rows = (Array.isArray(payouts) ? payouts : [])
      .filter((p) => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) && Number.isFinite(Number(p.amount)))
      .map((p) => ({ date: String(p.date), amount: num(p.amount), kind: 'paid' }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date))); // 由近到远
    const n = Math.max(1, Math.min(12, num(maxN) || 4));
    const mid = estimate && Number.isFinite(Number(estimate.mid)) ? num(estimate.mid) : 0;
    const bars = [];
    if (mid > 0) {
      const soFar = estimate && Number.isFinite(Number(estimate.soFar)) ? Math.max(0, num(estimate.soFar)) : null;
      bars.push({
        date: estimate.date || '', amount: mid, kind: 'estimate',
        soFar: soFar != null && soFar > 0 && soFar < mid ? soFar : null,
        soFarRatio: soFar != null && mid > 0 ? Math.min(1, Math.max(0, soFar / mid)) : 0
      });
    }
    // 已发放：从近到远向右排，给预估柱留位置
    rows.slice(0, mid > 0 ? n - 1 : n).forEach((p) => bars.push(p));
    return bars; // 最新（预估）在最左，不再 reverse
  }


  /* 小精灵探头递稿（对齐参考 shouldAutoPeek）：克制触发——
   * normal 冷却45分钟/每天最多5次/曝光≥3000/流速≥1000；low 冷却3小时/每天1次/曝光≥10000/流速≥3000。
   * 候选须未看过，高匹配优先、再按流速降序。items 为 buildRadar 打分结果。 */
  const PEEK_PROFILES = {
    normal: { cooldownMs: 45 * 60000, maxPerDay: 5, minViews: 3000, minVelocity: 1000 },
    low: { cooldownMs: 3 * 3600000, maxPerDay: 1, minViews: 10000, minVelocity: 3000 }
  };
  function peekDayKey(now) {
    const d = new Date(num(now) || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function peekCandidates(items, state, settings, now) {
    const st = state || {}, set = settings || {};
    const ts = num(now) || Date.now();
    if (set.aiSpriteQuotes === false) return [];
    const base = PEEK_PROFILES[set.aiSpritePeekFreq === 'low' ? 'low' : 'normal'];
    // 用户自定义冷却/每日上限（默认 45 分钟/5 次）；低频档仍保持更克制：
    // 冷却至少 3 小时、每天至多 1 次，自定义只会让它更克制、不会更频繁。
    const cdMin = Math.min(1440, Math.max(5, Math.round(num(set.aiSpritePeekCooldownMin)) || 45));
    const dMax = Math.min(50, Math.max(1, Math.round(num(set.aiSpritePeekDailyMax)) || 5));
    const prof = set.aiSpritePeekFreq === 'low'
      ? Object.assign({}, base, { cooldownMs: Math.max(base.cooldownMs, cdMin * 60000), maxPerDay: Math.min(base.maxPerDay, dMax) })
      : Object.assign({}, base, { cooldownMs: cdMin * 60000, maxPerDay: dMax });
    if (st.mutedUntil && ts < num(st.mutedUntil)) return [];
    if (st.lastPeekAt && ts - num(st.lastPeekAt) < prof.cooldownMs) return [];
    const todayCount = st.peekDay === peekDayKey(ts) ? num(st.peekCount) : 0;
    if (todayCount >= prof.maxPerDay) return [];
    const seen = new Set((Array.isArray(st.seenIds) ? st.seenIds : []).map(String));
    return (Array.isArray(items) ? items : [])
      .filter((x) => x && x.id && !seen.has(String(x.id)) && num(x.views) >= prof.minViews && num(x.velocity) >= prof.minVelocity)
      .slice()
      .sort((a, b) => (b.isHighMatch ? 1 : 0) - (a.isHighMatch ? 1 : 0) || num(b.velocity) - num(a.velocity));
  }
  function markPeekShown(state, id, now, countIt) {
    const st = Object.assign({ peekDay: '', peekCount: 0, lastPeekAt: 0, mutedUntil: 0, seenIds: [] }, state || {});
    const ts = num(now) || Date.now();
    if (countIt !== false) {
      st.peekCount = st.peekDay === peekDayKey(ts) ? num(st.peekCount) + 1 : 1;
      st.peekDay = peekDayKey(ts);
      st.lastPeekAt = ts;
    }
    if (id && !st.seenIds.map(String).includes(String(id))) {
      st.seenIds = st.seenIds.concat([String(id)]).slice(-100);
    }
    return st;
  }
  function peekSnoozeUntil(kind, now) {
    const ts = num(now) || Date.now();
    if (kind === '2h') return ts + 2 * 3600000;
    const d = new Date(ts);
    const nextMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0).getTime();
    return Math.max(nextMidnight, ts + 4 * 3600000);
  }

  /* v0.1.21 对齐（干净室自写）：AI 润色四模板 / 数据提醒 / 蓝V洞察 */
  const POLISH_TEMPLATES = [
    { id: 'natural', label: '保留原味', desc: '保留用词和节奏，只顺病句、错字和标点' },
    { id: 'concise', label: '精简表达', desc: '删掉重复和多余铺垫，保留关键细节' },
    { id: 'focus', label: '突出重点', desc: '把核心观点提前，让段落更清楚' },
    { id: 'tone', label: '调整语气', desc: '语气更自然得体，尊重原有立场' }
  ];
  function buildPolishPrompt(text, templateId, lang) {
    const tpl = POLISH_TEMPLATES.find((x) => x.id === templateId) || POLISH_TEMPLATES[0];
    const en = lang === 'en';
    const head = en
      ? 'Polish only this X draft. Keep its language, meaning, stance, facts, numbers, links, @mentions and hashtags. Never add facts. Output only the polished text, no explanation.'
      : '只润色这条 X 草稿。沿用原文语言，保留原意、立场、事实、数字、链接、@提及和话题标签，不补写事实。只输出润色后的正文，不要解释。';
    return head + '\n' + (en ? 'Style: ' : '润色方式：') + tpl.label + '（' + tpl.desc + '）\n' + readabilityGuide(lang, 'post') + '\n\n' + String(text || '').slice(0, 2000);
  }
  const MILESTONES = [1000, 5000, 10000, 50000, 100000, 500000, 1000000, 5000000, 10000000];
  function metricAlerts(prev, cur) {
    const out = [];
    if (!prev || !cur) return out;
    const crossed = MILESTONES.filter((m) => num(prev.today) < m && num(cur.today) >= m);
    if (crossed.length) out.push({ kind: 'today-milestone', before: num(prev.today), after: num(cur.today), milestone: crossed[crossed.length - 1] });
    if (Number.isFinite(prev.ratio) && Number.isFinite(cur.ratio) && Math.abs(cur.ratio - prev.ratio) >= 0.02) {
      out.push({ kind: 'verified-ratio', before: prev.ratio, after: cur.ratio });
    }
    if (num(prev.estimate) > 0 && num(cur.estimate) > 0 && Math.abs(cur.estimate - prev.estimate) >= Math.max(1, prev.estimate * 0.05)) {
      out.push({ kind: 'estimate', before: num(prev.estimate), after: num(cur.estimate) });
    }
    if (num(prev.followers) > 0 && num(cur.followers) > num(prev.followers)) {
      const gain = num(cur.followers) - num(prev.followers);
      if (gain >= 10) out.push({ kind: 'followers', before: num(prev.followers), after: num(cur.followers), gain });
    }
    return out;
  }
  const INSIGHT_TOPICS = [
    { id: 'followers', label: '涨粉', q: '哪些帖子带来的关注最多？怎么提高转粉率？' },
    { id: 'traffic', label: '流量', q: '哪天曝光最高？流量比上期怎么样？' },
    { id: 'verified', label: '蓝V', q: '蓝V占比怎么变？哪天降得最多？' },
    { id: 'earnings', label: '收益', q: '最近收益变化和下期预估如何？' }
  ];
  function buildInsightPrompt(topicId, facts, lang) {
    const topic = INSIGHT_TOPICS.find((x) => x.id === topicId) || INSIGHT_TOPICS[0];
    const en = lang === 'en';
    const head = en
      ? 'You are an X creator analyst. Use only the local data below, never invent numbers. Compare posts when data allows, explain why, give 3 concrete next actions.'
      : '你是 X 创作者数据分析师。只用下面本地数据，不编造数字。能对比帖子就对比并解释原因，最后给 3 条具体下一步。';
    return head + '\n' + (en ? 'Topic: ' : '主题：') + topic.label + ' ' + topic.q + '\n\n' + String(facts || '').slice(0, 3000);
  }


  /* v0.1.21 复查补齐（干净室自写）：可读性排版 / 单帖 Markdown / 区间汇总 /
   * 趋势解读提示 / 自由提问 / 诊断报告 / 分身形象 / 图库导航。纯函数，不碰 DOM/网络。 */

  /** 排版指南：给写作类提示词的手机可读性约束，三语自写。mode: post|reply|article */
  function readabilityGuide(lang, mode) {
    const m = mode === 'reply' || mode === 'article' ? mode : 'post';
    const L = {
      zh: {
        post: '排版：按意思分段，段与段之间空一行；一件事说完再换段，不要一句一段，也不要整篇挤成一坨。列举时每条单独一行，条目之间空一行，做法和说明写在同一条里。',
        reply: '排版：短回复一段写完；内容较长且有几个独立意思时，段间空一行；步骤和解释不要拆开。',
        article: '排版：按主题分节，必要时加小标题；段间空一行；列举逐条成行，条目间空一行。',
        claim: '经历边界：只有作者在本次素材里明确说是自己的事，才能写成亲身经历；引用、样本、模板都不是依据。没有依据时改写成观点、建议或假设，不编造时间、客户、数据和结果。'
      },
      en: {
        post: 'Layout: break paragraphs by meaning with a blank line between them; finish one point before starting the next. No sentence-per-line, no wall of text. Lists: one item per line, blank line between items, keep each step with its explanation.',
        reply: 'Layout: short replies stay in one paragraph; longer ones separate independent points with a blank line; keep steps with their explanations.',
        article: 'Layout: group by topic with subheadings when helpful; blank line between paragraphs; list items on their own lines with blank lines between.',
        claim: 'Experience boundary: only events the author explicitly supplied as their own may be written as personal experience; quotes, samples and templates are not evidence. Otherwise use opinion, advice or a clearly hypothetical example; never invent dates, clients, numbers or results.'
      },
      ja: {
        post: 'レイアウト：意味ごとに段落を分け、段落の間に空行を入れる。一つの要点を終えてから次へ。一文ごとの改行も、詰め込みすぎも避ける。列挙は1項目1行、項目間に空行、手順と説明は同じ項目に。',
        reply: 'レイアウト：短い返信は一段落で。長く独立した要点が複数あるときは段落間に空行。手順と説明は離さない。',
        article: 'レイアウト：テーマごとに分け、必要なら小見出し。段落間に空行。列挙は1項目1行で項目間に空行。',
        claim: '経験の境界：作者が今回の素材で自分のことと明示したものだけを実体験として書く。引用・サンプル・テンプレートは根拠にならない。根拠がなければ意見・提案・仮定として書き、日付・顧客・数字・結果を捏造しない。'
      }
    };
    const d = L[lang] || L.zh;
    return d[m] + '\n' + d.claim;
  }

  /** 把挤在一起的连续编号清单拆成逐条空行；不是规整清单时原样返回，绝不猜边界。 */
  function spaceChecklist(text) {
    const s = String(text || '');
    const marks = [];
    const re = /(?:^|(?<=[\s。！？；:：]))([1-9]\d?)([.、)）])(?=[ \t]|[^0-9\s.])/g;
    let m;
    while ((m = re.exec(s))) marks.push({ n: Number(m[1]), sep: m[2], at: m.index });
    if (marks.length < 2) return s;
    for (let i = 0; i < marks.length; i++) {
      if (marks[i].n !== i + 1 || marks[i].sep !== marks[0].sep) return s;
    }
    const head = s.slice(0, marks[0].at).trimEnd();
    if (head && !/[\n。！？；:：]$/.test(head)) return s;
    const parts = marks.map((mk, i) => s.slice(mk.at, i + 1 < marks.length ? marks[i + 1].at : s.length).trim());
    return (head ? [head].concat(parts) : parts).join('\n\n');
  }

  /** 检测无依据的第一人称亲历断言（素材里没出现过同一句时才算）。 */
  function hasUnsupportedClaim(text, evidence) {
    const squash = (v) => String(v || '').toLowerCase().replace(/\s+/g, '');
    const ev = squash(evidence);
    const zh = /^(?:最近|上周|昨天|之前|刚刚)?我(?:自己|亲自|曾经|已经|也)?(?:实测|亲测|试过|用过|用了|试了|做过|遇到过|踩过|经历过|复盘了|坚持了|花了)/;
    const en = /^i(?:'ve| have)? (?:personally |recently |already |just )?(?:tried|used|tested|spent|ran|built|earned|switched|worked)\b/i;
    return String(text || '').split(/[\n。！；!;]/).some((raw) => {
      const seg = raw.trim().replace(/^(?:[-*]|\d+[、)])\s*/, '').split(/[，,]/)[0].trim();
      if (!seg || /[？?]$/.test(seg)) return false;
      return (zh.test(seg) || en.test(seg)) && !ev.includes(squash(seg));
    });
  }

  const mdEsc = (v) => String(v == null ? '' : v).replace(/([\\`*_{}[\]()#+\-.!|>])/g, '\\$1');
  /** 单帖转 Markdown：作者/时间/正文/媒体/指标/原帖链接。post 字段兼容热点与对标行。 */
  function postToMarkdown(post, lang) {
    const p = post || {};
    const name = clean(p.authorName || p.name || '');
    const handle = clean(p.authorHandle || p.handle || '').replace(/^@/, '');
    const text = String(p.text || p.txt || '').trim();
    const url = clean(p.url || (handle && p.id ? 'https://x.com/' + handle + '/status/' + p.id : ''));
    const when = num(p.createdAt || p.ts) ? new Date(num(p.createdAt || p.ts)).toISOString().slice(0, 16).replace('T', ' ') : '';
    const lines = [];
    if (name || handle) lines.push('> ' + mdEsc(name) + (handle ? ' (@' + handle + ')' : '') + (when ? ' · ' + when : ''), '');
    if (text) lines.push(text, '');
    const media = Array.isArray(p.media) ? p.media : (p.thumb ? [{ url: p.thumb, type: p.hasVideo ? 'video' : 'photo' }] : []);
    media.forEach((mm, i) => {
      const u = clean(mm && (mm.url || mm.u || mm.orig || mm.preview));
      if (!u) return;
      const isVideo = mm && (mm.type === 'video' || mm.t === 'video');
      lines.push(isVideo ? '[' + (lang === 'en' ? 'Video' : lang === 'ja' ? '動画' : '视频') + ' ' + (i + 1) + '](' + u + ')' : '![' + (lang === 'en' ? 'Image' : lang === 'ja' ? '画像' : '图') + ' ' + (i + 1) + '](' + u + ')', '');
    });
    const stats = [];
    if (num(p.views)) stats.push((lang === 'en' ? 'Views' : lang === 'ja' ? '表示' : '曝光') + ' ' + Math.round(num(p.views)));
    if (num(p.likes)) stats.push((lang === 'en' ? 'Likes' : lang === 'ja' ? 'いいね' : '赞') + ' ' + Math.round(num(p.likes)));
    if (num(p.reposts || p.retweets)) stats.push((lang === 'en' ? 'Reposts' : lang === 'ja' ? 'リポスト' : '转') + ' ' + Math.round(num(p.reposts || p.retweets)));
    if (stats.length) lines.push('> ' + stats.join(' · '), '');
    if (url) lines.push('[' + (lang === 'en' ? 'Original post' : lang === 'ja' ? '元の投稿' : '原帖') + '](' + url + ')');
    return lines.join('\n').trim() + '\n';
  }

  /** 文章块转 Markdown：blocks=[{type:heading|text|quote|code|list|image|link, text, level, items, url, alt}] */
  function blocksToMarkdown(blocks) {
    const out = [];
    (Array.isArray(blocks) ? blocks : []).forEach((b) => {
      if (!b) return;
      const text = String(b.text || '').trim();
      if (b.type === 'heading' && text) out.push('#'.repeat(Math.min(6, Math.max(1, num(b.level) || 2))) + ' ' + text);
      else if (b.type === 'quote' && text) out.push(text.split('\n').map((ln) => '> ' + ln).join('\n'));
      else if (b.type === 'code' && text) out.push('```\n' + text + '\n```');
      else if (b.type === 'list' && Array.isArray(b.items)) out.push(b.items.map((it, i) => (b.ordered ? (i + 1) + '. ' : '- ') + String(it || '').trim()).filter((x) => x.length > 2).join('\n'));
      else if (b.type === 'image' && b.url) out.push('![' + mdEsc(b.alt || '') + '](' + clean(b.url) + ')');
      else if (b.type === 'link' && b.url) out.push('[' + mdEsc(text || b.url) + '](' + clean(b.url) + ')');
      else if (text) out.push(text);
    });
    return out.join('\n\n') + (out.length ? '\n' : '');
  }

  function mdFilename(post) {
    const p = post || {};
    const handle = clean(p.authorHandle || p.handle || 'post').replace(/[^A-Za-z0-9_]/g, '') || 'post';
    return 'x-' + handle + (p.id ? '-' + String(p.id).replace(/[^0-9]/g, '') : '') + '.md';
  }

  /** 区间汇总：rows=[{key,views,verified}] 取最近 days 天（含峰值日与蓝V占比）。 */
  function rangeSummary(rows, days) {
    const all = (Array.isArray(rows) ? rows : []).filter((r) => r && r.key).slice().sort((a, b) => String(a.key).localeCompare(String(b.key)));
    const n = Math.max(1, num(days) || 7);
    const sel = all.slice(-n);
    const views = sel.reduce((s, r) => s + num(r.views), 0);
    const verified = sel.reduce((s, r) => s + num(r.verified), 0);
    let peak = null;
    sel.forEach((r) => { if (!peak || num(r.views) > num(peak.views)) peak = r; });
    const prev = all.slice(-2 * n, -n);
    const prevViews = prev.reduce((s, r) => s + num(r.views), 0);
    return {
      days: n, covered: sel.length, views, verified,
      ratio: views > 0 ? verified / views : null,
      avgPerDay: sel.length ? views / sel.length : 0,
      peakKey: peak ? peak.key : '', peakViews: peak ? num(peak.views) : 0,
      deltaPct: prevViews > 0 ? (views - prevViews) / prevViews : null,
      fromKey: sel.length ? sel[0].key : '', toKey: sel.length ? sel[sel.length - 1].key : ''
    };
  }

  /** 热点趋势解读提示：只喂本地池子的标题级事实，不编造。 */
  function buildTrendPrompt(items, lang) {
    const rows = (Array.isArray(items) ? items : []).slice(0, 15).map((x, i) =>
      (i + 1) + '. @' + clean(x.authorHandle || x.handle) + ' ' + Math.round(num(x.velocity)) + '/h ' + clean(x.text || x.txt).slice(0, 100));
    const head = lang === 'en'
      ? 'Read these rising posts from the local pool. Group them into 2-4 themes, say what is heating up and why, then give 3 concrete angles I can post today. Use only the lines below; never invent numbers or events.'
      : lang === 'ja'
        ? 'ローカルプールの上昇中投稿を読み、2〜4のテーマに分けて、何が伸びているかと理由、今日投稿できる具体的な切り口を3つ出す。下の行だけを使い、数字や出来事を捏造しない。'
        : '读下面本地池子里正在起势的帖子：归成 2-4 个主题，说清什么在热、为什么热，再给 3 个我今天就能发的具体角度。只用下面这些行，不编造数字和事件。';
    return head + '\n\n' + rows.join('\n');
  }

  /** 数据自由提问提示（analysis-dialog 等价：问题 + 本地事实）。 */
  function buildAskPrompt(question, facts, lang) {
    const head = lang === 'en'
      ? 'Answer using only the local data below. If the data cannot answer, say so plainly and name what is missing. Never invent numbers.'
      : lang === 'ja'
        ? '下のローカルデータだけを使って答える。答えられない場合はその旨と不足しているものを明示する。数字を捏造しない。'
        : '只用下面本地数据回答。数据答不了就直说，并指出缺什么。绝不编造数字。';
    return head + '\n' + (lang === 'en' ? 'Question: ' : lang === 'ja' ? '質問：' : '问题：') + clean(question).slice(0, 300) + '\n\n' + String(facts || '').slice(0, 3000);
  }

  /** 诊断报告：递归剔除疑似凭证键与长文本，只留排查所需的结构信息。 */
  function buildDiagnostic(info) {
    const SENSITIVE = /(token|secret|password|passwd|cookie|api[_-]?key|authorization|credential|license[_-]?key)/i;
    const scrub = (v, depth) => {
      if (depth > 4) return '[depth]';
      if (Array.isArray(v)) return { __array: v.length, sample: v.length ? scrub(v[0], depth + 1) : null };
      if (v && typeof v === 'object') {
        const out = {};
        Object.keys(v).slice(0, 60).forEach((k) => { out[k] = SENSITIVE.test(k) ? '[redacted]' : scrub(v[k], depth + 1); });
        return out;
      }
      if (typeof v === 'string') return v.length > 120 ? v.slice(0, 120) + '…(' + v.length + ')' : v;
      return v;
    };
    return scrub(info || {}, 0);
  }

  /** 分身形象预设：只存 key，图形自写（形状+配色），不复制任何资产。 */
  const VOICE_LOOKS = [
    { id: 'star-blue', shape: 'star', color: '#1d9bf0' },
    { id: 'moon-violet', shape: 'moon', color: '#7856ff' },
    { id: 'bolt-amber', shape: 'bolt', color: '#f5b301' },
    { id: 'leaf-green', shape: 'leaf', color: '#00ba7c' },
    { id: 'wave-teal', shape: 'wave', color: '#0ea5a4' },
    { id: 'heart-rose', shape: 'heart', color: '#f91880' },
    { id: 'sun-orange', shape: 'sun', color: '#ff7a00' },
    { id: 'gem-slate', shape: 'gem', color: '#536471' }
  ];
  function voiceLook(id) { return VOICE_LOOKS.find((x) => x.id === id) || VOICE_LOOKS[0]; }
  function voiceLookSvg(id, size) {
    const look = voiceLook(id);
    const s = num(size) || 28;
    const paths = {
      star: 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z',
      moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
      bolt: 'M13 2L4 14h6l-1 8 9-12h-6z',
      leaf: 'M5 19C5 10 12 4 20 4c0 8-6 15-15 15zm0 0c3-6 7-10 11-12',
      wave: 'M2 15c3-4 6-4 9 0s6 4 9 0M2 9c3-4 6-4 9 0s6 4 9 0',
      heart: 'M12 20s-7-4.6-9.3-9A5.2 5.2 0 0 1 12 6a5.2 5.2 0 0 1 9.3 5C19 15.4 12 20 12 20z',
      sun: 'M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-15v3m0 14v3M2 12h3m14 0h3M4.5 4.5l2 2m11 11l2 2m0-15l-2 2m-11 11l-2 2',
      gem: 'M7 3h10l4 6-9 12L3 9zM3 9h18M12 21L8 9l2.5-6M12 21l4-12-2.5-6'
    };
    const strokeOnly = look.shape === 'wave' || look.shape === 'sun' || look.shape === 'gem' || look.shape === 'leaf';
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="' + look.color + '22"/><path d="' + paths[look.shape] + '" ' +
      (strokeOnly ? 'fill="none" stroke="' + look.color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' : 'fill="' + look.color + '"') + '/></svg>';
  }

  /** 图库导航：钳制在 [0,len-1]，不循环（与参考一致的边界行为，自写）。 */
  function galleryStep(index, delta, len) {
    const n = Math.max(0, num(len));
    if (!n) return -1;
    return Math.min(n - 1, Math.max(0, num(index) + num(delta)));
  }

  const api = {
    num, clean, money, count, velocityText, pruneRadar, ago, dayLabel, buildAccount, buildPayoutBars, buildHitPosts,
    buildEarnings, buildRadar, buildProfile, buildBenchmarks, candidatesFromAuthors,
    PEEK_PROFILES, peekCandidates, markPeekShown, peekSnoozeUntil, peekDayKey,
    POLISH_TEMPLATES, buildPolishPrompt, metricAlerts, INSIGHT_TOPICS, buildInsightPrompt,
    readabilityGuide, spaceChecklist, hasUnsupportedClaim, postToMarkdown, blocksToMarkdown, mdFilename,
    rangeSummary, buildTrendPrompt, buildAskPrompt, buildDiagnostic, VOICE_LOOKS, voiceLook, voiceLookSvg, galleryStep
  };
  root.XAM = root.XAM || {};
  root.XAM.WorkbenchCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
