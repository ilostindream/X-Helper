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
   * { daily:{'yyyy-mm-dd':{imp,impV}}, followDaily, followSource, recentFollows, verifiedFollowers }
   * 涨粉口径照搬 XGuru 0.1.24 src/core/parse.js parseOverview：legacy_current_metrics
   * 去重 Follows/Unfollows 优先，current_time_series Follow/Unfollow 未去重事件兜底。 */
  function parseOverview(json) {
    const host = viewerHost(json, ['current_time_series', 'currentTimeSeries'])
      || findNode(json, (o) => Array.isArray(pick(o, ['current_time_series', 'currentTimeSeries'])));
    if (!host) return null;
    const list = pick(host, ['current_time_series', 'currentTimeSeries']);
    const daily = {};
    const eventFollowDaily = {};
    let hasEventFollowSeries = false;
    let minTs = Infinity, maxTs = -Infinity;
    const nowMs = Date.now();
    for (const p of list) {
      const ts = num(p && p.timestamp);
      if (ts == null) continue;
      const type = pick(p, ['engagement_type', 'engagementType']);
      // 只认 Displayed/Follow/Unfollow：其他类型不计，防同一曝光多口径重复累加
      if (type !== 'Displayed' && type !== 'Follow' && type !== 'Unfollow') continue;
      const tsMs = ts < 1e12 ? ts * 1000 : ts;
      if (tsMs < nowMs - 400 * DAY || tsMs > nowMs + 2 * DAY) continue; // 异常时间戳不扩范围防冻结
      if (tsMs < minTs) minTs = tsMs;
      if (tsMs > maxTs) maxTs = tsMs;
      const d = dayKey(tsMs);
      const cRaw = num(p.count);
      const c = cRaw != null && cRaw >= 0 ? cRaw : 0;
      const v = pick(p, ['is_engaging_user_verified', 'isEngagingUserVerified']);
      const isV = v === true || String(v) === 'true';
      if (type === 'Displayed') {
        const day = daily[d] || (daily[d] = { imp: 0, impV: 0 });
        day.imp += c;
        if (isV) day.impV += c;
      } else {
        hasEventFollowSeries = true;
        const fday = eventFollowDaily[d] || (eventFollowDaily[d] = { fol: 0, unfol: 0, folV: 0, unfolV: 0 });
        if (type === 'Follow') { fday.fol += c; if (isV) fday.folV += c; }
        else { fday.unfol += c; if (isV) fday.unfolV += c; }
      }
    }
    // 范围内没有曝光记录的日子也记为 0，表示「已知为 0」而不是「缺数据」。
    // 否则 covered 只数有曝光的天，14 天全覆盖的 RPM 精确校准永远命中不了，
    // 会一路降级到「历史到账中位数」这种与本期曝光无关的粗估。
    if (Number.isFinite(minTs) && Number.isFinite(maxTs)) {
      for (let t = minTs, i = 0; t <= maxTs && i < 400; t += DAY, i++) {
        const d = dayKey(t);
        if (!daily[d]) daily[d] = { imp: 0, impV: 0 };
        if (hasEventFollowSeries && !eventFollowDaily[d]) {
          eventFollowDaily[d] = { fol: 0, unfol: 0, folV: 0, unfolV: 0 };
        }
      }
    }
    // X 官方新关注图表用去重 legacy_current_metrics；事件流可能高 30%~40%，优先 legacy
    //（原版 parse.js parseLegacyMetricTs + legacy 分支；咱们保留秒级时间戳与异常范围防御）。
    const legacyFollowDaily = {};
    let hasLegacyFollows = false;
    let legacyMinTs = Infinity, legacyMaxTs = -Infinity;
    const legacyList = pick(host, ['legacy_current_metrics', 'legacyCurrentMetrics']);
    if (Array.isArray(legacyList)) {
      for (const item of legacyList) {
        const rawTs = item && item.timestamp;
        let ms = NaN;
        if (typeof rawTs === 'number' && Number.isFinite(rawTs)) ms = rawTs < 1e12 ? rawTs * 1000 : rawTs;
        else if (rawTs) {
          const iso = typeof rawTs === 'string' ? rawTs : (rawTs.iso8601_time || rawTs.iso8601Time);
          if (iso) ms = Date.parse(iso);
        }
        if (!Number.isFinite(ms) || ms < nowMs - 400 * DAY || ms > nowMs + 2 * DAY) continue;
        const vals = item.metric_values || item.metricValues;
        if (!Array.isArray(vals)) continue;
        let sawFollowMetric = false, fol = 0, unfol = 0;
        for (const mv of vals) {
          const mt = mv && (mv.metric_type || mv.metricType);
          const vRaw = num(mv && (mv.metric_value != null ? mv.metric_value : mv.metricValue));
          const v = vRaw != null && vRaw >= 0 ? vRaw : 0;
          if (mt === 'Follows') { fol += v; sawFollowMetric = true; }
          else if (mt === 'Unfollows') { unfol += v; sawFollowMetric = true; }
        }
        if (!sawFollowMetric) continue;
        hasLegacyFollows = true;
        const dayTs = Math.floor(ms / DAY) * DAY;
        legacyMinTs = Math.min(legacyMinTs, dayTs);
        legacyMaxTs = Math.max(legacyMaxTs, dayTs);
        const d = dayKey(dayTs);
        const cur = legacyFollowDaily[d] || (legacyFollowDaily[d] = { fol: 0, unfol: 0 });
        cur.fol += fol; cur.unfol += unfol;
      }
      if (hasLegacyFollows && Number.isFinite(legacyMinTs)) {
        for (let t = legacyMinTs, i = 0; t <= legacyMaxTs && i < 400; t += DAY, i++) {
          const d = dayKey(t);
          if (!legacyFollowDaily[d]) legacyFollowDaily[d] = { fol: 0, unfol: 0 };
        }
      }
    }
    const followDaily = hasLegacyFollows ? legacyFollowDaily : eventFollowDaily;
    const followSource = hasLegacyFollows ? 'legacy' : (hasEventFollowSeries ? 'events' : undefined);
    // 最近一两天日度数据还没出来时，X 会在同一响应的 hourly_backfill 里给逐小时总曝光。
    // 只补 daily 中尚不存在的日期，避免与日度数据重复累计；不区分认证用户。
    const recent = {};
    const recentFollows = {};
    const recentHourlyMap = {};
    const backfillHourlyMap = {};
    const backfill = pick(host, ['hourly_backfill', 'hourlyBackfill']);
    if (Array.isArray(backfill)) {
      for (const p of backfill) {
        const rawTs = num(p && p.timestamp);
        if (rawTs == null) continue;
        const type = pick(p, ['engagement_type', 'engagementType']);
        if (type !== 'Displayed' && type !== 'Follow' && type !== 'Unfollow') continue;
        const ts = rawTs < 1e12 ? rawTs * 1000 : rawTs;
        const cRaw = num(p && p.count);
        const c = cRaw != null && cRaw >= 0 ? cRaw : 0;
        if (type === 'Follow' || type === 'Unfollow') {
          const fd = dayKey(ts);
          if (!followDaily[fd]) {
            const rf = recentFollows[fd] || (recentFollows[fd] = { fol: 0, unfol: 0 });
            if (type === 'Follow') rf.fol += c; else rf.unfol += c;
          }
          continue;
        }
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
    // 深挖（Stone 实机只剩蓝V、总数空白）：relationship_counts 可能不在 host
    // 子树内，而是 viewer 层与 user_results 平级，或字段叫 follower_count /
    // 值包一层 {count}。搜索范围扩到整棵响应，但受限：节点 handle 与 host
    // 一致、或路径经过 viewer/user_results，才认，防串到其他用户。
    const sn0 = pick(host, ['screen_name', 'screenName']) ||
      pick(host && host.core, ['screen_name', 'screenName']) || pick(host && host.legacy, ['screen_name', 'screenName']);
    const hostHandle = typeof sn0 === 'string' ? sn0.trim().toLowerCase() : '';
    const countVal = (v) => {
      if (v && typeof v === 'object') v = v.count != null ? v.count : v.value;
      const n = num(v);
      return n != null && n > 0 ? n : 0;
    };
    const relFollowers = (o) => {
      if (!o || typeof o !== 'object') return 0;
      const rc = o.relationship_counts || o.relationshipCounts;
      if (rc && typeof rc === 'object') {
        const n = countVal(rc.followers != null ? rc.followers
          : rc.followersCount != null ? rc.followersCount
          : rc.follower_count != null ? rc.follower_count : rc.followerCount);
        if (n > 0) return n;
      }
      const legacy = o.legacy;
      if (legacy && typeof legacy === 'object') {
        const n = countVal(legacy.followers_count != null ? legacy.followers_count : legacy.followersCount);
        if (n > 0) return n;
      }
      return countVal(o.followers_count != null ? o.followers_count
        : o.follower_count != null ? o.follower_count : o.followersCount);
    };
    const nodeHandle = (o) => {
      const s = pick(o, ['screen_name', 'screenName']) ||
        pick(o && o.core, ['screen_name', 'screenName']) || pick(o && o.legacy, ['screen_name', 'screenName']);
      return typeof s === 'string' ? s.trim().toLowerCase() : '';
    };
    let followers = relFollowers(host);
    if (!(followers > 0)) {
      // host 子树优先（旧行为），再整树受限搜索
      const inHost = findNode(host, (o) => relFollowers(o) > 0);
      if (inHost) followers = relFollowers(inHost);
    }
    if (!(followers > 0)) {
      let best = 0;
      const walk = (node, depth, inViewer) => {
        if (best > 0 || !node || typeof node !== 'object' || depth > 12) return;
        const n = relFollowers(node);
        if (n > 0) {
          const h = nodeHandle(node);
          if ((hostHandle && h === hostHandle) || inViewer) { best = n; return; }
        }
        for (const [k, v] of Object.entries(node)) {
          walk(v, depth + 1, inViewer || /viewer|user_results|userResults/i.test(k));
          if (best > 0) return;
        }
      };
      walk(json, 0, false);
      followers = best;
    }
    if (!(followers > 0)) followers = null;
    const rawName = pick(host, ['name']) || pick(host && host.core, ['name']);
    const av = pick(host, ['avatar']) || pick(host && host.avatar, ['image_url', 'imageUrl']);
    const displayName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null;
    const avatar = typeof av === 'string' && av.indexOf('https://pbs.twimg.com/') === 0 ? av.replace('_normal.', '_bigger.') : null;
    const sn = pick(host, ['screen_name', 'screenName']) ||
      pick(host && host.core, ['screen_name', 'screenName']) || pick(host && host.legacy, ['screen_name', 'screenName']);
    const handle = typeof sn === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(sn.trim()) ? sn.trim() : null;
    return { daily, followDaily, followSource, recent, recentFollows, recentHourly, backfillHourly, verifiedFollowers: vf, followers, displayName, avatar, handle };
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

  /* Creator Rewards 接口 JSON → { status, payouts:[{date,amount}], progress, needsPremium }
   * 状态全套对齐 XGuru parse.parseOcrLines（AGPL-3.0）：paused（无发放时）/
   * enrolled / pending / eligible / not_eligible，优先级同原版。 */
  function parseRewards(json) {
    if (!json || typeof json !== 'object') return null;
    const payouts = [];
    const flags = { paused: false, enrolled: false, pending: false, eligible: false, notEligible: false };
    const progress = [];
    let needsPremium = null;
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
          if (/paused|suspended/i.test(st)) flags.paused = true;
          else if (/pending|under[_ ]?review|in[_ ]?review/i.test(st)) flags.pending = true;
          else if (/not_eligible|ineligible/i.test(st)) flags.notEligible = true;
          else if (/enrolled|active|paid/i.test(st)) flags.enrolled = true;
          else if (/eligible/i.test(st)) flags.eligible = true;
        }
        // 达标进度：current/target 成对出现才收，label/kind 供 classifyProgress 归类
        const cur = num(pick(node, ['current', 'current_value', 'currentValue', 'value']));
        const tgt = num(pick(node, ['target', 'target_value', 'targetValue', 'threshold', 'required', 'goal']));
        const label = pick(node, ['label', 'name', 'title', 'kind', 'type', 'metric', 'requirement']);
        if (cur != null && cur >= 0 && tgt != null && tgt > 0 && typeof label === 'string' && label.trim()) {
          const item = { label: label.trim().slice(0, 120), current: cur, target: tgt };
          if (!progress.some((x) => x.label === item.label && x.current === cur && x.target === tgt)) progress.push(item);
        }
        const prem = pick(node, ['needs_premium', 'needsPremium', 'premium_required', 'premiumRequired']);
        if (typeof prem === 'boolean') needsPremium = prem;
      }
      for (const v of Object.values(node)) walk(v, depth + 1);
    })(json, 0);
    payouts.sort((a, b) => (a.date < b.date ? 1 : -1));
    let status = 'unknown';
    if (flags.paused && !payouts.length) status = 'paused';
    else if (flags.enrolled || payouts.length) status = 'enrolled';
    else if (flags.pending) status = 'pending';
    else if (flags.eligible) status = 'eligible';
    else if (flags.notEligible || progress.length) status = 'not_eligible';
    if (!payouts.length && status === 'unknown' && !progress.length && needsPremium == null) return null;
    return { status, payouts, progress, needsPremium };
  }

  /* 收益页文字行 → { status, total, nextPayoutDate, payouts, progress }
   * 移植自 XGuru src/core/parse.js parseOcrLines（AGPL-3.0，保留署名）：
   * pending/paused/eligible 状态标签与达标进度 current/target 全套口径。 */
  const PAUSED_RE = /暂停|已停用|suspended|paused/i;
  const APPLY_RE = /^(申请|立即申请|Apply|Apply now|Join)$/i;
  const PENDING_RE = /审核中|正在审核|Under review|In review|Pending/i;
  const NOT_ELIGIBLE_RE = /check back later|few steps away from joining|to enroll,\s*you must|稍后再回来查看|离加入.*奖励.*还有|要加入.*必须/i;
  const REQ_TARGET_RE = /(?:at least|至少(?:拥有|有)?)\s*([\d.,]+\s*[KkMm万亿]?)/i;
  const TOTAL_LABEL_RE = /累计|总计|Total|Lifetime|All[- ]time/i;
  const NEXT_LABEL_RE = /下次|Next/i;

  function parseCountText(raw) {
    const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
    const m = /^([\d,]+(?:\.\d+)?)([KkMm万亿]?)$/.exec(s);
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    const mul = { K: 1e3, k: 1e3, M: 1e6, m: 1e6, '万': 1e4, '亿': 1e8 }[m[2]] || 1;
    return Number.isFinite(n) ? Math.round(n * mul) : null;
  }
  function parseMoneyText(raw) {
    const m = /^\$\s?([\d,]+(?:\.\d{1,2})?)$/.exec(String(raw == null ? '' : raw).trim());
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const MONTHS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function parseDateText(raw) {
    const s = String(raw == null ? '' : raw).trim();
    let m = /^([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})$/.exec(s);
    if (m) {
      const mi = MONTHS_EN.indexOf(m[1].slice(0, 3).toLowerCase());
      if (mi >= 0) return m[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0');
    }
    m = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(s) || /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(s);
    if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
    return null;
  }
  function findProgressLabel(lines, i) {
    for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
      if (/[A-Za-z\u4e00-\u9fa5]{2,}/.test(lines[k]) && parseCountText(lines[k]) == null) return lines[k];
    }
    return '';
  }

  function parseRewardsLines(rawLines) {
    const lines = (Array.isArray(rawLines) ? rawLines : []).map((l) => String(l).trim()).filter(Boolean);
    const out = { status: 'unknown', total: null, nextPayoutDate: null, payouts: [], progress: [] };
    for (let i = 0; i < lines.length; i++) {
      const v = parseMoneyText(lines[i]);
      if (v == null) continue;
      if (TOTAL_LABEL_RE.test(lines[i + 1] || '') || TOTAL_LABEL_RE.test(lines[i - 1] || '')) { out.total = v; break; }
    }
    let nextIdx = -1;
    for (let i = 0; i < lines.length && nextIdx < 0; i++) {
      if (!NEXT_LABEL_RE.test(lines[i])) continue;
      for (let j = i + 1; j <= i + 3 && j < lines.length; j++) {
        const d = parseDateText(lines[j]);
        if (d) { out.nextPayoutDate = d; nextIdx = j; break; }
      }
    }
    for (let i = Math.max(0, nextIdx + 1); i < lines.length - 1; i++) {
      const amount = parseMoneyText(lines[i]);
      const date = parseDateText(lines[i + 1]);
      if (amount != null && date) { out.payouts.push({ date, amount }); i++; }
    }
    if (out.total == null && out.payouts.length) {
      out.total = Math.round(out.payouts.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    }
    // 达标进度 1) "412.3K / 500K" 同行或拆成 "a"、"/ b" 两行
    for (let i = 0; i < lines.length; i++) {
      let m = /^([\d.,]+[KkMm万]?)\s*\/\s*([\d.,]+[KkMm万]?)$/.exec(lines[i]);
      let cur; let tgt;
      if (m) { cur = parseCountText(m[1]); tgt = parseCountText(m[2]); }
      else if (/^\/\s*[\d.,]+[KkMm万]?$/.test(lines[i]) && i > 0) {
        cur = parseCountText(lines[i - 1]);
        tgt = parseCountText(lines[i].replace(/^\/\s*/, ''));
      }
      if (cur != null && tgt) out.progress.push({ label: findProgressLabel(lines, i), current: cur, target: tgt });
    }
    // 达标进度 2) 要求文案行（at least 500 Verified followers）+ 下一行当前数值
    const seenKinds = new Set();
    for (const p of out.progress) {
      if (/曝光|展示|impression/i.test(p.label)) seenKinds.add('impressions');
      else if (/粉丝|关注者|follower/i.test(p.label)) seenKinds.add('followers');
    }
    for (let i = 0; i < lines.length - 1; i++) {
      const kind = /曝光|展示|impression/i.test(lines[i]) ? 'impressions' : /粉丝|关注者|follower/i.test(lines[i]) ? 'followers' : null;
      if (!kind || seenKinds.has(kind)) continue;
      const rm = REQ_TARGET_RE.exec(lines[i]);
      if (!rm) continue;
      const tgt = parseCountText(rm[1]);
      const cur = parseCountText(lines[i + 1]);
      if (cur != null && tgt > 0) {
        seenKinds.add(kind);
        out.progress.push({ label: lines[i], current: cur, target: tgt });
        i++;
      }
    }
    if (lines.some((l) => PAUSED_RE.test(l)) && !out.payouts.length) out.status = 'paused';
    else if (out.total != null || out.payouts.length || out.nextPayoutDate) out.status = 'enrolled';
    else if (lines.some((l) => PENDING_RE.test(l))) out.status = 'pending';
    else if (lines.some((l) => APPLY_RE.test(l))) out.status = 'eligible';
    else if (out.progress.length || lines.some((l) => NOT_ELIGIBLE_RE.test(l))) out.status = 'not_eligible';
    return out;
  }

  /** 把进度项归类成 impressions / followers（移植自 XGuru parse.classifyProgress） */
  function classifyProgress(progress) {
    const out = {};
    for (const p of progress || []) {
      if (!p || typeof p.label !== 'string') continue;
      if (/曝光|展示|impression/i.test(p.label)) out.impressions = p;
      else if (/粉丝|关注者|follower/i.test(p.label)) out.followers = p;
    }
    return out;
  }

  /* 非蓝V数据分析付费墙判定（移植自 XGuru parse.isAnalyticsPaywall，AGPL-3.0） */
  const PAYWALL_RE = /advanced analytics with (?:plus|x premium)|upgrade to continue|订阅\s*x\s*premium|升级.*继续.*分析|升级.*高级分析/i;
  const PAYWALL_PATH_RE = /^\/i\/jf\/creators\/analytics_paywall/;
  function isAnalyticsPaywall(pathname, texts) {
    if (PAYWALL_PATH_RE.test(String(pathname || ''))) return true;
    const list = Array.isArray(texts) ? texts : [texts];
    return list.some((t) => PAYWALL_RE.test(String(t || '')));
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
  const api = { parseOverview, parseContent, parseRewards, parseRewardsLines, classifyProgress, isAnalyticsPaywall, summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.EarningsSyncCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
