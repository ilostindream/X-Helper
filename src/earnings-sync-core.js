/* 收益自动同步 · 纯解析层（干净室自写，方法借鉴公开的只读接口拦截思路）
 * 输入是 X 自己页面请求的响应 JSON，输出结构化收益数据。无 DOM/网络/存储。
 * 容错原则：结构对不上就返回 null，绝不猜数。 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const pick = (o, keys) => { for (const k of keys) if (o && o[k] != null) return o[k]; return undefined; };
  const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);

  // 在任意嵌套结构里找第一个带指定字段的对象
  function findNode(node, pred, depth) {
    if (!node || typeof node !== 'object' || (depth || 0) > 12) return null;
    if (pred(node)) return node;
    for (const v of Object.values(node)) {
      const hit = findNode(v, pred, (depth || 0) + 1);
      if (hit) return hit;
    }
    return null;
  }

  // 概览/内容响应只认 viewer 本人节点：响应里若混有其他用户/上一周期节点，
  // 全树搜索会先命中错误节点，今日实时就会串数。找不到 viewer 结构才退回全树搜索。
  function viewerHost(json, fieldKeys) {
    if (!json || typeof json !== 'object') return null;
    const d = json.data || json;
    const has = (o) => o && typeof o === 'object' && fieldKeys.some((k) => Array.isArray(o[k]));
    const v = d.viewer_v2 || d.viewerV2 || d.viewer;
    if (v && typeof v === 'object') {
      const ur = v.user_results || v.userResults;
      if (ur && has(ur.result)) return ur.result;
      if (v.user && typeof v.user === 'object' && has(v.user.result || v.user)) return v.user.result || v.user;
      if (has(v)) return v;
    }
    const u = d.user && (d.user.result || d.user);
    if (has(u)) return u;
    return null;
  }

  /* Analytics Overview（accountOverviewDailyQuery）→
   * { daily:{'yyyy-mm-dd':{imp,impV}}, verifiedFollowers } */
  function parseOverview(json) {
    const host = viewerHost(json, ['current_time_series', 'currentTimeSeries'])
      || findNode(json, (o) => Array.isArray(pick(o, ['current_time_series', 'currentTimeSeries'])));
    if (!host) return null;
    const list = pick(host, ['current_time_series', 'currentTimeSeries']);
    const daily = {};
    let minTs = Infinity, maxTs = -Infinity;
    const nowMs = Date.now();
    for (const p of list) {
      const ts = num(p && p.timestamp);
      if (ts == null) continue;
      const type = pick(p, ['engagement_type', 'engagementType']);
      // 只认 Displayed：其他 engagement_type 与缺失类型都不计，防同一曝光多口径重复累加
      if (type !== 'Displayed') continue;
      const tsMs = ts < 1e12 ? ts * 1000 : ts;
      if (tsMs < nowMs - 400 * DAY || tsMs > nowMs + 2 * DAY) continue; // 异常时间戳不扩范围防冻结
      if (ts < minTs) minTs = ts;
      if (ts > maxTs) maxTs = ts;
      const d = dayKey(ts < 1e12 ? ts * 1000 : ts);
      const day = daily[d] || (daily[d] = { imp: 0, impV: 0 });
      const cRaw = num(p.count);
      const c = cRaw != null && cRaw >= 0 ? cRaw : 0;
      day.imp += c;
      const v = pick(p, ['is_engaging_user_verified', 'isEngagingUserVerified']);
      if (v === true || String(v) === 'true') day.impV += c;
    }
    // 范围内没有曝光记录的日子也记为 0，表示「已知为 0」而不是「缺数据」。
    // 否则 covered 只数有曝光的天，14 天全覆盖的 RPM 精确校准永远命中不了，
    // 会一路降级到「历史到账中位数」这种与本期曝光无关的粗估。
    if (Number.isFinite(minTs) && Number.isFinite(maxTs)) {
      const from = minTs < 1e12 ? minTs * 1000 : minTs;
      const to = maxTs < 1e12 ? maxTs * 1000 : maxTs;
      for (let t = from, i = 0; t <= to && i < 400; t += DAY, i++) {
        const d = dayKey(t);
        if (!daily[d]) daily[d] = { imp: 0, impV: 0 };
      }
    }
    // 最近一两天日度数据还没出来时，X 会在同一响应的 hourly_backfill 里给逐小时总曝光。
    // 只补 daily 中尚不存在的日期，避免与日度数据重复累计；不区分认证用户。
    const recent = {};
    const recentHourlyMap = {};
    const backfillHourlyMap = {};
    const backfill = pick(host, ['hourly_backfill', 'hourlyBackfill']);
    if (Array.isArray(backfill)) {
      for (const p of backfill) {
        const rawTs = num(p && p.timestamp);
        if (rawTs == null) continue;
        const type = pick(p, ['engagement_type', 'engagementType']);
        if (type !== 'Displayed') continue;
        const ts = rawTs < 1e12 ? rawTs * 1000 : rawTs;
        const cRaw = num(p && p.count);
        const c = cRaw != null && cRaw >= 0 ? cRaw : 0;
        const hTs = Math.floor(ts / 3600000) * 3600000;
        // 逐小时回填无条件累加到 backfillHourly，
        // 即使该日已有日度数据——今日实时靠它按本地时区 [00:00,24:00) 求和。
        backfillHourlyMap[hTs] = (backfillHourlyMap[hTs] || 0) + c;
        const d = dayKey(ts);
        if (daily[d]) continue;
        recent[d] = (recent[d] || 0) + c;
        const dm = recentHourlyMap[d] || (recentHourlyMap[d] = {});
        dm[hTs] = (dm[hTs] || 0) + c;
      }
    }
    const backfillHourly = Object.keys(backfillHourlyMap).map(Number).sort((a, b) => a - b)
      .map((ts) => ({ ts, imp: backfillHourlyMap[ts] }));
    const recentHourly = {};
    for (const d of Object.keys(recentHourlyMap)) {
      const dm = recentHourlyMap[d];
      const hours = Object.keys(dm).map(Number).sort((a, b) => a - b);
      const series = [];
      for (let t = hours[0]; t <= hours[hours.length - 1]; t += 3600000) {
        series.push({ ts: t, imp: dm[t] || 0 });
      }
      recentHourly[d] = series;
    }
    if (!Object.keys(daily).length && !Object.keys(recent).length) return null;
    const vf = num(pick(host, ['verified_follower_count', 'verifiedFollowerCount']));
    // v1.9.202（对齐 XGuru）：普通粉丝数在 relationship_counts.followers。
    // 工作台的头像/粉丝曾绑在按天重建的 authors 表上，跨天就丢；这里从收益接口
    // 的权威响应取出，落到持久账号快照，跟当日推文统计解耦。
    const rel = pick(host, ['relationship_counts', 'relationshipCounts']);
    const followers = num(pick(rel, ['followers', 'followersCount']));
    const rawName = pick(host, ['name']) || pick(host && host.core, ['name']);
    const av = pick(host, ['avatar']) || pick(host && host.avatar, ['image_url', 'imageUrl']);
    const displayName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null;
    const avatar = typeof av === 'string' && av.indexOf('https://pbs.twimg.com/') === 0 ? av.replace('_normal.', '_bigger.') : null;
    const sn = pick(host, ['screen_name', 'screenName']) ||
      pick(host && host.core, ['screen_name', 'screenName']) || pick(host && host.legacy, ['screen_name', 'screenName']);
    const handle = typeof sn === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(sn.trim()) ? sn.trim() : null;
    return { daily, recent, recentHourly, backfillHourly, verifiedFollowers: vf, followers, displayName, avatar, handle };
  }

  function metricMap(list) {
    const out = {};
    if (!Array.isArray(list)) return out; // 对象化/字符串漂移不抛错
    for (const m of list) {
      const k = m && pick(m, ['metric_type', 'metricType']);
      if (k) {
        const v = num(pick(m, ['metric_value', 'metricValue']));
        const canon = String(k).charAt(0).toUpperCase() + String(k).slice(1);
        out[canon] = v != null && v >= 0 ? v : 0;
      }
    }
    return out;
  }

  /* Analytics Content（contentPageQuery）→ 帖子数组（Top 洞察输入格式） */
  function parseContent(json) {
    const host = viewerHost(json, ['tweets_results', 'tweetsResults'])
      || findNode(json, (o) => Array.isArray(pick(o, ['tweets_results', 'tweetsResults'])));
    if (!host) return null;
    const list = pick(host, ['tweets_results', 'tweetsResults'])
      || (host.tweets && Array.isArray(host.tweets.edges) ? host.tweets.edges : null);
    if (!Array.isArray(list)) return null;
    const posts = [];
    for (const item of list) {
      let t = (item && (item.result || item.node || item)) || {};
      if (t.__typename === 'TweetWithVisibilityResults' && t.tweet) t = t.tweet;
      const legacy = t.legacy || {};
      const details = t.details || {};
      const createdRaw = pick(details, ['created_at_ms', 'createdAtMs']) ?? pick(t, ['createdAtMs'])
        ?? Date.parse(legacy.created_at || '');
      const createdAt = num(createdRaw);
      const metrics = metricMap(pick(t, ['organic_metrics_total', 'organicMetricsTotal']));
      if (createdAt == null || !Object.keys(metrics).length) continue;
      const media = t.media_entities2 || t.mediaEntities2 || t.media_entities || t.mediaEntities
        || (legacy.extended_entities && legacy.extended_entities.media);
      const replyParent = t.reply_to_results || t.replyToResults;
      const isReply = !!(legacy.in_reply_to_status_id_str || legacy.inReplyToStatusIdStr
        || details.in_reply_to || details.in_reply_to_status_id || details.in_reply_to_status_id_str
        || details.inReplyToStatusId || t.inReplyToStatusIdStr || t.inReplyToStatusId || replyParent);
      const urlArr = t.url_entities || t.urlEntities
        || (legacy.entities && Array.isArray(legacy.entities.urls) ? legacy.entities.urls : []);
      const urls = (Array.isArray(urlArr) ? urlArr : [])
        .map((u) => String((u && (u.expanded_url || u.expandedUrl || u.url)) || ''));
      const artObj = t.article && ((t.article.article_results && t.article.article_results.result)
        || (t.article.articleResults && t.article.articleResults.result) || t.article);
      const artTitle = artObj && artObj.title ? String(artObj.title).trim() : '';
      const isArticle = !isReply && (urls.some((u) => /x\.com\/i\/article\//.test(u))
        || !!((artObj && (artObj.rest_id || artObj.restId || artObj.id)) && artTitle)
        || !!(t.article && (t.article.id || t.article.title)));
      // 内容页正文在 details.full_text（legacy 常为空）——只读 legacy 会让明细全变「（无文字）」
      const rawText = String(pick(details, ['full_text', 'fullText']) || legacy.full_text || legacy.fullText
        || t.fullText || details.text
        || (t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result
          && t.note_tweet.note_tweet_results.result.text) || '')
        .replace(/\s*https:\/\/t\.co\/\S+$/g, '').replace(/\s+/g, ' ').trim();
      posts.push({
        id: String(t.rest_id || legacy.id_str || details.id || ''),
        createdAt,
        views: metrics.Impressions != null ? metrics.Impressions : null, // 缺失保留未知，不冒充真零曝光
        likes: metrics.Likes || 0,
        replies: metrics.Replies || 0,
        reposts: metrics.Retweets || 0,
        bookmarks: metrics.Bookmarks || metrics.Bookmark || 0,
        follows: metrics.Follows != null ? metrics.Follows : (metrics.Followers != null ? metrics.Followers : null),
        engagements: metrics.Engagements || 0,
        hasMedia: Array.isArray(media) && media.length > 0,
        isReply,
        kind: isReply ? 'reply' : isArticle ? 'article' : 'post',
        text: (rawText || artTitle).slice(0, 280),
        ...(artTitle ? { title: artTitle.slice(0, 280) } : {}),
      });
    }
    // v1.9.202（对齐 XGuru）：contentPageQuery 的 viewer 节点带本人头像/昵称，
    // 一并取回供账号快照使用（找不到就返回 null，绝不猜）。
    const avatarUrl = pick(host, ['avatar']) || pick(host && host.avatar, ['image_url', 'imageUrl']);
    const avatar = typeof avatarUrl === 'string' && avatarUrl.indexOf('https://pbs.twimg.com/') === 0
      ? avatarUrl.replace('_normal.', '_bigger.') : null;
    const rawName = pick(host, ['name']) || pick(host && host.core, ['name']) || pick(host && host.legacy, ['name']);
    const displayName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null;
    if (!posts.length) return null;
    // 保持既有契约：返回帖子数组；头像/昵称作为附加属性带上（数组也是对象，老调用方无感）
    posts.avatar = avatar;
    posts.displayName = displayName;
    const hsn = pick(host, ['screen_name', 'screenName'])
      || pick(host && host.core, ['screen_name', 'screenName'])
      || pick(host && host.legacy, ['screen_name', 'screenName']);
    posts.handle = typeof hsn === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(hsn.trim()) ? hsn.trim() : null;
    return posts;
  }

  /* Creator Rewards 接口 JSON → { status, payouts:[{date,amount}], progress } */
  function parseRewards(json) {
    if (!json || typeof json !== 'object') return null;
    const payouts = [];
    let status = 'unknown';
    const seen = new Set();
    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 12) return;
      if (!Array.isArray(node)) {
        const amt = num(pick(node, ['amount', 'payout_amount', 'earnings', 'total_amount']));
        const dtRaw = pick(node, ['payout_date', 'paid_at', 'pay_date', 'date', 'period_end']);
        const dt = dtRaw != null ? Date.parse(String(dtRaw)) : NaN;
        if (amt != null && amt > 0 && Number.isFinite(dt)) {
          const date = dayKey(dt);
          const key = date + '|' + amt;
          if (!seen.has(key)) { seen.add(key); payouts.push({ date, amount: amt }); }
        }
        const st = pick(node, ['enrollment_status', 'reward_status', 'eligibility_status', 'status']);
        if (typeof st === 'string') {
          if (/not_eligible|ineligible/i.test(st)) status = 'not_eligible';
          else if (/enrolled|active|paid/i.test(st)) status = 'enrolled';
          else if (/eligible/i.test(st)) status = 'eligible';
        }
      }
      for (const v of Object.values(node)) walk(v, depth + 1);
    })(json, 0);
    payouts.sort((a, b) => (a.date < b.date ? 1 : -1));
    if (payouts.length && status === 'unknown') status = 'enrolled';
    if (!payouts.length && status === 'unknown') return null;
    return { status, payouts };
  }

  /* 汇总：90 天认证浏览、日均、本周期认证/总浏览、蓝V占比 */
  function summarize(daily, nowMs, cycleStartMs) {
    const now = nowMs || Date.now();
    let vi90 = 0, last7 = 0, days7 = 0, curV = 0, curT = 0;
    for (const [d, v] of Object.entries(daily || {})) {
      const ts = Date.parse(d + 'T00:00:00Z');
      if (!Number.isFinite(ts)) continue;
      if (now - ts <= 90 * DAY && ts <= now) vi90 += v.impV || 0;
      if (now - ts <= 7 * DAY && ts <= now) { last7 += v.impV || 0; days7++; }
      if (cycleStartMs != null && ts >= cycleStartMs && ts <= now) { curV += v.impV || 0; curT += v.imp || 0; }
    }
    return {
      verifiedImpressions90d: vi90,
      dailyVerified: days7 ? Math.round(last7 / days7) : null,
      cycleVerifiedViews: curV,
      cycleTotalViews: curT,
      verifiedRatio: curT > 0 ? curV / curT : null,
    };
  }

  // v1.9.155：移除硬编码的固定基准常量——外部数字冒充用户数据，与诚实口径冲突。
  const api = { parseOverview, parseContent, parseRewards, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.EarningsSyncCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
