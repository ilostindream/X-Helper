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

  const api = {
    num, clean, money, count, velocityText, pruneRadar, ago, dayLabel, buildAccount, buildPayoutBars, buildHitPosts,
    buildEarnings, buildRadar, buildProfile, buildBenchmarks, candidatesFromAuthors,
    PEEK_PROFILES, peekCandidates, markPeekShown, peekSnoozeUntil, peekDayKey
  };
  root.XAM = root.XAM || {};
  root.XAM.WorkbenchCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
