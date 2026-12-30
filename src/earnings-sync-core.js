/* 收益自动同步 · 纯解析层（干净室自写，方法借鉴公开的只读接口拦截思路）
 * 输入是 X 自己页面请求的响应 JSON，输出结构化收益数据。无 DOM/网络/存储。
 * 容错原则：结构对不上就返回 null，绝不猜数。 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  // S2-12 strict 档（text-core 单源）：缺失计数不冒充真 0
  const getText = () => (root.XAM && root.XAM.Text)
    || (typeof require === 'function' ? (function () { try { return require('./text-core.js'); } catch (e) { return require('../src/text-core.js'); } })() : null);
  const num = (v) => getText().numStrict(v);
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
   * 涨粉口径照搬 上游 0.1.24 src/core/parse.js parseOverview：legacy_current_metrics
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
      const tsMs = ts < 1e12 ? ts * 1000 : ts;
      if (tsMs < nowMs - 400 * DAY || tsMs > nowMs + 2 * DAY) continue; // 异常时间戳不扩范围防冻结
      // 只认 Displayed/Follow/Unfollow：其他类型不计，防同一曝光多口径重复累加
      const knownType = type === 'Displayed' || type === 'Follow' || type === 'Unfollow';
      const cRaw = knownType ? num(p.count) : null;
      // 已知类型但 count 缺失/畸形/为负：整点跳过，不造「已知为 0」的日桶、
      // 也不扩零填充范围（缺失当 0 会把未知日写成真零曝光）。
      if (knownType && !(cRaw != null && cRaw >= 0)) continue;
      // 所有数值 timestamp 先扩零填充范围再按类型分流：其他类型不计数，
      // 但同样把范围撑到它所在的日子（已知无曝光日补 0 的依据）。
      if (tsMs < minTs) minTs = tsMs;
      if (tsMs > maxTs) maxTs = tsMs;
      if (!knownType) continue;
      const d = dayKey(tsMs);
      const c = cRaw;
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
          if (!(vRaw != null && vRaw >= 0)) continue; // 值畸形不算见过该指标，不造 0 涨粉日
          if (mt === 'Follows') { fol += vRaw; sawFollowMetric = true; }
          else if (mt === 'Unfollows') { unfol += vRaw; sawFollowMetric = true; }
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
        // 与 daily/legacy 分支同口径异常时间戳防御：超范围不进 dayKey（防 toISOString RangeError）
        if (ts < nowMs - 400 * DAY || ts > nowMs + 2 * DAY) continue;
        const cRaw = num(p && p.count);
        if (!(cRaw != null && cRaw >= 0)) continue; // 回填 count 畸形整点跳过，不造 0 桶
        const c = cRaw;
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
    const vfRaw = num(pick(host, ['verified_follower_count', 'verifiedFollowerCount']));
    const vf = vfRaw != null && vfRaw >= 0 ? vfRaw : null; // 负数畸形按未知，不显示负粉丝
    // v1.9.202（对齐 上游）：普通粉丝数在 relationship_counts.followers。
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
    // 关注数与总粉丝同节点（relationship_counts.following / legacy.friends_count）：
    // 此前概览解析只取 followers，following 只能靠被动捕获的本人用户节点落快照，
    // 新存储为空时长期为 null、账号栏悬浮关注行不出（D032）。0 是合法值，
    // 缺失/畸形返回 null 不编数。
    const countVal0 = (v) => {
      if (v && typeof v === 'object') v = v.count != null ? v.count : v.value;
      const n = num(v);
      return n != null && Number.isSafeInteger(n) && n >= 0 && n <= 1e10 ? n : null;
    };
    const relFollowing = (o) => {
      if (!o || typeof o !== 'object') return null;
      const rc = o.relationship_counts || o.relationshipCounts;
      if (rc && typeof rc === 'object') {
        const n = countVal0(rc.following != null ? rc.following
          : rc.followingCount != null ? rc.followingCount
          : rc.friend_count != null ? rc.friend_count : rc.friendsCount);
        if (n != null) return n;
      }
      const legacy = o.legacy;
      if (legacy && typeof legacy === 'object') {
        const n = countVal0(legacy.friends_count != null ? legacy.friends_count : legacy.friendsCount);
        if (n != null) return n;
      }
      return countVal0(o.friends_count != null ? o.friends_count : o.followingCount);
    };
    let following = relFollowing(host);
    if (following == null) {
      const inHostF = findNode(host, (o) => relFollowing(o) != null);
      if (inHostF) following = relFollowing(inHostF);
    }
    if (following == null) {
      let bestF = null;
      const walkF = (node, depth, inViewer) => {
        if (bestF != null || !node || typeof node !== 'object' || depth > 12) return;
        const n = relFollowing(node);
        if (n != null) {
          const h = nodeHandle(node);
          if ((hostHandle && h === hostHandle) || inViewer) { bestF = n; return; }
        }
        for (const [k, v] of Object.entries(node)) {
          walkF(v, depth + 1, inViewer || /viewer|user_results|userResults/i.test(k));
          if (bestF != null) return;
        }
      };
      walkF(json, 0, false);
      following = bestF;
    }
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
    // 昵称可能在 host 本体、core 或 legacy 任一层，逐层找第一个非空。
    const rawName = [host, host && host.core, host && host.legacy]
      .map((layer) => pick(layer, ['name'])).find((v) => v);
    const avRaw = pick(host, ['avatar']);
    const av = typeof avRaw === 'string' ? avRaw : pick(host && host.avatar, ['image_url', 'imageUrl']); // 第十六轮 B：avatar 为对象时 pick 返回对象短路，头像恒 null
    const displayName = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null;
    const avatar = avatarBigger(av); // 第十六轮 B：默认头像在 abs.twimg.com/sticky，此前被 pbs 前缀滤掉成 null
    const sn = pick(host, ['screen_name', 'screenName']) ||
      pick(host && host.core, ['screen_name', 'screenName']) || pick(host && host.legacy, ['screen_name', 'screenName']);
    const handle = typeof sn === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(sn.trim()) ? sn.trim() : null;
    const userIdRaw = [host.rest_id, host.restId].find((v) => v) || decodeUserId(host.id);
    return { daily, followDaily, followSource, recent, recentFollows, recentHourly, backfillHourly, verifiedFollowers: vf, followers, following, displayName, avatar, handle, userId: userIdRaw ? String(userIdRaw) : null };
  }

  // 头像升 _bigger：只认 pbs profile_images 与默认头像 sticky 两域，
  // 尺寸后缀锚定文件名尾部（此前 replace 首个 '_normal.'，文件名含
  // 该串时改错位置；默认头像 abs 域此前整张丢弃）。
  function avatarBigger(u) {
    if (typeof u !== 'string') return null;
    if (!/^https:\/\/(?:pbs\.twimg\.com\/profile_images|(?:abs|pbs)\.twimg\.com\/sticky\/default_profile_images)\//i.test(u)) return null;
    return u.replace(/_(?:mini|normal)(?=\.[a-z]+(?:\?|$))/i, '_bigger');
  }

  function metricMap(list) {
    const out = {};
    if (!Array.isArray(list)) return out; // 对象化/字符串漂移不抛错
    for (const m of list) {
      const k = m && pick(m, ['metric_type', 'metricType']);
      if (k) {
        const v = num(pick(m, ['metric_value', 'metricValue']));
        // 值缺失/畸形/为负不落键：views/follows 缺键即未知 null，
        // 落 0 会冒充真零曝光（parseContent 已有此口径，metricMap 此前破例）。
        if (!(v != null && v >= 0)) continue;
        const canon = String(k).charAt(0).toUpperCase() + String(k).slice(1);
        out[canon] = v;
      }
    }
    return out;
  }

  /* 文章标题补全链：contentPageQuery 里文章帖常只有 /i/article/<id> 链接、
   * 无标题正文，标题靠 UserArticlesTweets / ArticleEntitiesSlice 响应补全
   * （parseArticleTitles），再由 applyArticleTitles 按 articleId / 推文 id 回填。 */
  // 文章节点在响应里的挂法：inline article 可能再包 article_results.result，
  // 没有就用 inline 本体；entity/results 挂法只认包里的 result，
  // 只有外壳没有 result 时不收（外壳不是文章节点）。
  function inlineArticleOf(node) {
    const holder = node && node.article;
    if (!holder) return undefined;
    return (holder.article_results && holder.article_results.result)
      || (holder.articleResults && holder.articleResults.result)
      || holder;
  }
  function resultArticleOf(node, keys) {
    for (const k of keys) {
      const holder = node && node[k];
      if (holder && holder.result) return holder.result;
    }
    return undefined;
  }
  function decodeUserId(gid) {
    if (gid == null) return undefined;
    const raw = String(gid).trim();
    if (/^\d+$/.test(raw)) return raw;
    try {
      const str = typeof atob === 'function' ? atob(raw) : Buffer.from(raw, 'base64').toString('utf8');
      const m = /^User:(\d+)$/.exec(str);
      return m ? m[1] : undefined;
    } catch (e) { return undefined; }
  }

  // 正文节选与标题分开存（原版 articleExcerpt）：plain_text/blocks 优先，
  // preview_text 兜底；header-* 块拼 outline。kind: excerpt|preview。
  function articleExcerpt(article) {
    if (!article) return null;
    const blocks = (article.content_state || article.contentState) && (article.content_state || article.contentState).blocks;
    const body = article.plain_text || article.plainText ||
      (Array.isArray(blocks) && blocks.map((b) => (b && b.text) || '').join(' '));
    const text = String(body || article.preview_text || article.previewText || '').replace(/\s+/g, ' ').trim();
    if (!text || text === article.title) return null;
    const part = { text: text.slice(0, 650), kind: body ? 'excerpt' : 'preview' };
    if (Array.isArray(blocks)) {
      const headings = blocks.filter((b) => b && b.type && b.type.indexOf('header-') === 0 && b.text)
        .map((b) => String(b.text).replace(/\s+/g, ' ').trim().slice(0, 75));
      if (headings.length) part.outline = headings.join(' / ').slice(0, 600);
    }
    return part;
  }

  /** 从 UserArticlesTweets / ArticleEntitiesSlice 等接口提取文章 ID / 推文 ID → 标题映射
   *  （原版 parse.js parseArticleTitles 全文移植） */
  function parseArticleTitles(json) {
    if (!json || typeof json !== 'object') return null;
    const titles = {};
    const excerpts = {};
    const collect = (article, tweetId) => {
      if (!article) return;
      const title = String(article.title || '').trim();
      const excerpt = articleExcerpt(article);
      for (const id of [tweetId, article.rest_id || article.restId]) {
        if (!id) continue;
        if (title) titles[id] = title;
        if (excerpt && (excerpt.kind === 'excerpt' || !excerpts[id])) excerpts[id] = excerpt;
      }
    };
    const seen = new WeakSet();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) { for (const item of node) walk(item); return; }
      const tid = node.rest_id || node.restId;
      collect(inlineArticleOf(node), tid);
      collect(resultArticleOf(node, ['article_entity_results', 'articleEntityResults']));
      collect(resultArticleOf(node, ['article_results', 'articleResults']));
      for (const k of Object.keys(node)) walk(node[k]);
    };
    walk(json);
    if (Object.keys(excerpts).length) return { titles, excerpts };
    return Object.keys(titles).length ? { titles } : null;
  }

  /* 标题回填与缓存合并（纯函数）：节选择优、按 id 回填、缓存封顶、
   * 详情页只补库内文章。 */
  // 节选择优：带 outline 的新节选胜出；旧节选带 outline 或旧 excerpt
  // 对新 preview 时保留旧的；其余用新的。
  function bestExcerpt(old, incoming) {
    const keepOld = !!old && (!incoming || !!old.outline
      || (old.kind === 'excerpt' && incoming.kind === 'preview'));
    if (keepOld && !(incoming && incoming.outline)) return old;
    return incoming;
  }
  function applyArticleTitles(posts, titleMap, excerpts) {
    if (!Array.isArray(posts) || !titleMap) return posts;
    for (const p of posts) {
      if (!p || p.kind !== 'article') continue;
      const excerpt = (excerpts && (excerpts[p.articleId] || excerpts[p.id])) || null;
      if (excerpt) p.articleExcerpt = bestExcerpt(p.articleExcerpt, excerpt);
      const title = (p.articleId && titleMap[p.articleId]) || titleMap[p.id];
      if (!title) continue;
      p.title = title;
      if (!p.text) p.text = title;
    }
    return posts;
  }
  // 标题缓存合并：上限 400 条，超限只留最新 400（键序即写入序）。
  function mergeArticleTitleCache(cache, data) {
    const merged = Object.assign({}, cache || {}, (data && data.titles) || {});
    const entries = Object.entries(merged);
    return entries.length <= 400 ? merged : Object.fromEntries(entries.slice(-400));
  }
  // 详情页响应只补已在本人分析库里的文章（原版 mergeArticleDetails，防串他人文章）
  function mergeArticleDetails(posts, data) {
    for (const p of (Array.isArray(posts) ? posts : [])) { // 原版 core/store.js mergeArticleDetails 非数组回 {} 不抛
      if (!p || p.kind !== 'article') continue;
      const part = data && data.excerpts && data.excerpts[p.id];
      if (!part || part.kind !== 'excerpt') continue;
      p.articleExcerpt = bestExcerpt(p.articleExcerpt, part);
      if (data.titles && data.titles[p.id]) p.title = data.titles[p.id];
    }
    return posts;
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
      // 发布时间回退链：details 毫秒 → 顶层毫秒 → legacy/顶层日期串解析。
      const createdRaw = [pick(details, ['created_at_ms', 'createdAtMs']), pick(t, ['createdAtMs'])]
        .find((v) => v != null) ?? Date.parse(legacy.created_at || t.createdAt || '');
      let createdAt = num(createdRaw);
      // 秒级时间戳漂移（<1e11 不可能是毫秒级近现代帖）按秒换算；
      // 非正/超大畸形值整帖跳过，不进洞察窗口冒充老帖。
      if (createdAt != null && createdAt >= 1e9 && createdAt < 1e11) createdAt *= 1000;
      if (createdAt != null && (createdAt <= 0 || createdAt > Date.now() + 2 * DAY)) createdAt = null;
      const metrics = metricMap(pick(t, ['organic_metrics_total', 'organicMetricsTotal']));
      // 入档门：须有 id（快照/归因按 id 索引，无 id 不入档），且有 details
      // 或 organic metrics 原始字段——字段存在即算，空数组也入档
      // （views 记未知 null，不冒充 0）；对象型漂移不算（metricMap 只认数组）。
      const postId = String(t.rest_id || t.restId || legacy.id_str || details.id || '');
      const hasDetailsOrMetrics = [t.details, t.organic_metrics_total, t.organicMetricsTotal]
        .some((v, i) => (i === 0 ? !!v : Array.isArray(v)));
      if (!postId || !hasDetailsOrMetrics || createdAt == null) continue;
      const media = t.media_entities2 || t.mediaEntities2 || t.media_entities || t.mediaEntities
        || (legacy.extended_entities && legacy.extended_entities.media);
      const replyParent = t.reply_to_results || t.replyToResults;
      // 原版 parse.js replyTargetId：legacy→顶层→details→reply_to_results 父帖 id
      const replyParentNode = replyParent && (replyParent.result && (replyParent.result.tweet || replyParent.result) || replyParent);
      const inReplyToStatusId = String(legacy.in_reply_to_status_id_str || legacy.inReplyToStatusIdStr
        || t.inReplyToStatusIdStr || t.inReplyToStatusId || details.in_reply_to_status_id_str
        || details.inReplyToStatusId || (replyParentNode && (replyParentNode.rest_id || replyParentNode.restId)) || '');
      const isReply = !!(inReplyToStatusId || details.in_reply_to || details.in_reply_to_status_id || replyParent);
      const urlArr = t.url_entities || t.urlEntities
        || (legacy.entities && Array.isArray(legacy.entities.urls) ? legacy.entities.urls : []);
      const urls = (Array.isArray(urlArr) ? urlArr : [])
        .map((u) => String((u && (u.expanded_url || u.expandedUrl || u.url)) || ''));
      const artObj = t.article && ((t.article.article_results && t.article.article_results.result)
        || (t.article.articleResults && t.article.articleResults.result) || t.article);
      const artTitle = artObj && artObj.title ? String(artObj.title).trim() : '';
      // 原版 parse.js:330-348：articleId 先从 /i/article/<id> 链接取，
      // 没有链接时内联 article 的 rest_id+标题齐备才认；kind 由 articleId 定。
      let articleId;
      for (const u of urls) {
        const am = /x\.com\/i\/article\/(\d+)/.exec(u);
        if (am) { articleId = am[1]; break; }
      }
      const inlineArtId = artObj && (artObj.rest_id || artObj.restId);
      if (!articleId && inlineArtId && artTitle) articleId = String(inlineArtId);
      const isArticle = !isReply && !!articleId;
      // 内容页正文在 details.full_text（legacy 常为空）——只读 legacy 会让明细全变「（无文字）」。
      // 正文回退链按 !=null 逐级取：details.full_text 为空串也算命中
      // （不再回退 legacy/note，note 只进 noteExcerpt）；此前 || 链把空
      // details 回退 legacy、note 正文塞进 text，与同 fixture 不一致。
      const textCandidates = [details.full_text, details.fullText, legacy.full_text, legacy.fullText];
      const rawFullText = textCandidates.find((v) => v != null) ?? (t.fullText || '');
      // 只剥尾部 t.co 短链，保留正文换行与中间链接。
      const rawText = String(rawFullText).replace(/\s*https:\/\/t\.co\/\S+$/g, '').trim();
      const noteText = (t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result
        && t.note_tweet.note_tweet_results.result.text)
        || (t.noteTweet && t.noteTweet.noteTweetResults && t.noteTweet.noteTweetResults.result
        && t.noteTweet.noteTweetResults.result.text) || '';
      const kind = isReply ? 'reply' : isArticle ? 'article' : 'post';
      // 公开外链口径：https 外链去 query/hash（Play 商店链接保留 id 参数）、
      // 排除 x/twitter/t.co 自家域名、≤240 字，后段去重取 3。
      const cleanPublicLink = (u) => {
        const play = u.match(/^https:\/\/play\.google\.com\/store\/apps\/details\?id=[a-z0-9_.]+/i);
        return play ? play[0] : u.split(/[?#]/, 1)[0];
      };
      const publicLinks = urls
        .filter((u) => typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\//i.test(u))
        .map(cleanPublicLink)
        .filter((u) => u.length <= 240 && !/^https:\/\/(?:www\.)?(?:x\.com|twitter\.com|t\.co)\//i.test(u));
      // 0.1.45 core/parse.js parseContent：quotedStatusId/isQuote/isRetweet 入档
      // （老帖新互动 original() 判定与已引用排除依赖）
      const qRelation = t.quoted_status_result || t.quotedStatusResult;
      const qNode = qRelation?.result?.tweet || qRelation?.result || qRelation;
      const quotedId = String(legacy.quoted_status_id_str || legacy.quotedStatusIdStr ||
        details.quotedStatusId || details.quoted_status_id_str || t.quotedStatusId ||
        qNode?.rest_id || qNode?.restId || '');
      posts.push({
        id: postId,
        ...(quotedId ? { quotedStatusId: quotedId } : {}),
        ...((legacy.is_quote_status || legacy.isQuoteStatus || details.isQuoteStatus || t.isQuoteStatus) ? { isQuote: true } : {}),
        ...((legacy.retweeted_status_id_str || t.retweeted_status_result || t.retweetedStatusResult) ? { isRetweet: true } : {}),
        ...(inReplyToStatusId ? { inReplyToStatusId } : {}),
        createdAt,
        views: metrics.Impressions != null ? metrics.Impressions : null, // 缺失保留未知，不冒充真零曝光
        likes: metrics.Likes || 0,
        replies: metrics.Replies || 0,
        reposts: metrics.Retweets || 0,
        bookmarks: [metrics.Bookmark, metrics.Bookmarks].find((v) => v) || 0, // 收藏数键名两种拼写，单数先
        follows: metrics.Follows != null ? metrics.Follows : (metrics.Followers != null ? metrics.Followers : null),
        engagements: metrics.Engagements || 0,
        hasMedia: Array.isArray(media) && media.length > 0,
        // 原版 parse.js parseContent media 口径：video/gif→video、有媒体→image、无→none
        media: Array.isArray(media) && media.some((x) => x && (x.type === 'video' || x.type === 'animated_gif')) ? 'video'
          : Array.isArray(media) && media.length ? 'image' : 'none',
        isReply,
        kind,
        text: rawText || artTitle,
        ...(noteText && kind === 'post' ? { noteExcerpt: String(noteText).trim().slice(0, 650) } : {}),
        ...(artTitle ? { title: artTitle } : {}),
        ...(articleId ? { articleId } : {}),
        ...(articleExcerpt(artObj) ? { articleExcerpt: articleExcerpt(artObj) } : {}),
        ...(publicLinks.length ? { publicLinks: [...new Set(publicLinks)].slice(0,3) } : {}),
      });
    }
    // v1.9.202（对齐 上游）：contentPageQuery 的 viewer 节点带本人头像/昵称，
    // 一并取回供账号快照使用（找不到就返回 null，绝不猜）。
    const avatarRaw = pick(host, ['avatar']);
    const avatarUrl = typeof avatarRaw === 'string' ? avatarRaw : pick(host && host.avatar, ['image_url', 'imageUrl']); // 同上对象形态短路
    const avatar = avatarBigger(avatarUrl); // 同上：默认头像不丢、尺寸后缀只认尾部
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
    // 本人 userId（原版 parse.js:386-400）：UserArticlesTweets 补标题要 userId 变量
    let userId = (host.rest_id || host.restId) ? String(host.rest_id || host.restId) : decodeUserId(host.id);
    if (!userId) {
      for (const item of list) {
        let t = (item && (item.result || item.node || item)) || {};
        if (t.__typename === 'TweetWithVisibilityResults' && t.tweet) t = t.tweet;
        const ur = t.core && (t.core.user_results || t.core.userResults);
        const uRes = ur && ur.result;
        const uid = uRes && (uRes.rest_id || uRes.restId || uRes.id);
        if (uid) { userId = decodeUserId(uid); if (userId) break; }
      }
    }
    posts.userId = userId || null;
    return posts;
  }

  /* Creator Rewards 接口 JSON → { status, total, totalSource, nextPayoutDate,
   * payouts:[{date,amount}], progress, needsPremium }
   * 解析口径：金额键正则（排除 date/time/at/count/id/status/currency）、
   * $ 字符串/cents/minor/amount_cents/amount_micros、日期数值秒/毫秒与
   * 2020–2035 年份守卫、total/nextPayout 键正则、payouts 按 date 去重
   * （同日后到覆盖）、statusHint 首命中（enrollment/reward/payout/
   * eligibility/is_enrolled，approved/enabled→enrolled、suspend→paused、
   * eligible 否定守卫）、total/payouts/next 任一存在即 enrolled。
   * 另保留 progress/needsPremium 提取与通用 status 键（真实接口字段）。 */
  function parseAnyMoney(v, keyHint) {
    if (v == null) return null;
    if (typeof v === 'string') {
      const m = parseMoneyText(v);
      if (m != null) return m;
      if (/^\d+(?:\.\d{1,2})?$/.test(v.trim())) {
        const n = Number(v.trim());
        return /cent|minor/i.test(keyHint || '') ? Math.round(n) / 100 : n;
      }
      return null;
    }
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      if (/cent|minor/i.test(keyHint || '')) return Math.round(v) / 100;
      return Math.round(v * 100) / 100;
    }
    if (typeof v === 'object') {
      // 对象形态按字段优先级解包：cents → micros → amount → value → formatted。
      const fields = [
        ['amount_cents', () => parseAnyMoney(v.amount_cents, 'cents')],
        ['amount_micros', () => (Number.isFinite(Number(v.amount_micros))
          ? Math.round(Number(v.amount_micros) / 10000) / 100 : null)],
        ['amount', () => parseAnyMoney(v.amount, keyHint)],
        ['value', () => parseAnyMoney(v.value, keyHint)],
        ['formatted', () => parseAnyMoney(v.formatted, '')],
      ];
      for (const [key, read] of fields) {
        if (v[key] == null) continue;
        const got = read();
        // amount_micros 畸形时原口径继续往下找 amount/value，不在此截断。
        if (key !== 'amount_micros' || got != null) return got;
      }
    }
    return null;
  }
  function parseAnyDate(v) {
    if (v == null) return null;
    if (typeof v === 'number' && Number.isFinite(v)) {
      const ms = v > 1e12 ? v : v > 1e9 ? v * 1000 : null;
      if (!ms) return null;
      const y = new Date(ms).getUTCFullYear();
      return y >= 2020 && y <= 2035 ? dayKey(ms) : null;
    }
    if (typeof v === 'string') {
      const t = v.trim();
      // ISO 前缀须是真实日历日（2026-02-31 不认，与 jetfuel validYmd 同口径）
      if (/^\d{4}-\d{2}-\d{2}/.test(t)) return validYmdStr(t.slice(0, 10));
      const d = parseDateText(t);
      if (d) return d;
      // 已识别日期形状（EN/ZH/斜杠）但非真实日历日（Feb 30、2026/2/30）
      // 不再落 Date.parse 滚动成 3 月 2 日冒充发放日（validYmd 同口径；
      // 原版 parse.js parseDate 无日历校验会原样返回 2026-02-30，咱们
      // 既定硬化为不认，但不得滚动改日）。
      if (/^([A-Z][a-z]{2,8})\.? \d{1,2}, \d{4}$/.test(t)
        || /^\d{4}年\d{1,2}月\d{1,2}日$/.test(t)
        || /^\d{4}[/-]\d{1,2}[/-]\d{1,2}$/.test(t)) return null;
      if (/^\d{10,13}$/.test(t)) return parseAnyDate(Number(t));
      const ms = Date.parse(t);
      if (Number.isFinite(ms)) {
        const y = new Date(ms).getUTCFullYear();
        return y >= 2020 && y <= 2035 ? dayKey(ms) : null;
      }
    }
    return null;
  }
  function parseRewards(json) {
    if (!json || typeof json !== 'object') return null;
    const out = { status: 'unknown', total: null, totalSource: null, nextPayoutDate: null, payouts: [], progress: [], needsPremium: null };
    const byDate = new Map();
    const seen = new Set();
    let statusHint = null;
    const flags = { paused: false, enrolled: false, pending: false, eligible: false, notEligible: false };
    (function walk(node, depth) {
      if (!node || typeof node !== 'object' || depth > 12 || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        for (const item of node) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            let amt = null;
            let dt = null;
            for (const [k, v] of Object.entries(item)) {
              if (amt == null && /(amount|payout|earning|reward|usd|total)/i.test(k) && !/(date|time|at|count|id|status|currency)/i.test(k)) {
                amt = parseAnyMoney(v, k);
              }
              if (dt == null && /(payout_date|paid_at|pay_date|disbursement|date|created_at|timestamp|period_end)/i.test(k)) {
                dt = parseAnyDate(v);
              }
            }
            if (amt != null && dt) byDate.set(dt, { date: dt, amount: amt });
          }
          walk(item, depth + 1);
        }
        return;
      }
      for (const [k, v] of Object.entries(node)) {
        if (out.total == null && /^(total|lifetime|all_time).*(earning|payout|reward|amount)|^(earning|payout|reward)s?_total$/i.test(k)) {
          const m = parseAnyMoney(v, k);
          if (m != null) out.total = m;
        } else if (!out.nextPayoutDate && /next.*(payout|pay|payment|disbursement)|upcoming.*payout/i.test(k)) {
          const d = parseAnyDate(v);
          if (d) out.nextPayoutDate = d;
        } else if (!statusHint && /(enrollment_status|reward_status|payout_status|eligibility_status|is_enrolled)/i.test(k)) {
          if (v === true) statusHint = 'enrolled';
          else if (typeof v === 'string') {
            if (/enroll|active|approved|enabled/i.test(v)) statusHint = 'enrolled';
            else if (/pause|suspend/i.test(v)) statusHint = 'paused';
            else if (/pending|review/i.test(v)) statusHint = 'pending';
            else if (/eligible/i.test(v) && !/not|in/i.test(v)) statusHint = 'eligible';
            else if (/not_eligible|ineligible/i.test(v)) statusHint = 'not_eligible';
          }
        }
        if (v && typeof v === 'object') walk(v, depth + 1);
      }
      // 咱们增量：通用 status / 达标进度 / needsPremium（原版 JSON 路径无此三项，
      // 进度与 Premium 由 DOM 行解析；接口若直接给则不丢）
      const st = pick(node, ['status']);
      if (typeof st === 'string') {
        if (/paused|suspended/i.test(st)) flags.paused = true;
        else if (/pending|under[_ ]?review|in[_ ]?review/i.test(st)) flags.pending = true;
        else if (/not_eligible|ineligible/i.test(st)) flags.notEligible = true;
        else if (/enrolled|active|paid/i.test(st)) flags.enrolled = true;
        else if (/eligible/i.test(st)) flags.eligible = true;
      }
      const cur = num(pick(node, ['current', 'current_value', 'currentValue', 'value']));
      const tgt = num(pick(node, ['target', 'target_value', 'targetValue', 'threshold', 'required', 'goal']));
      const label = pick(node, ['label', 'name', 'title', 'kind', 'type', 'metric', 'requirement']);
      if (cur != null && cur >= 0 && tgt != null && tgt > 0 && typeof label === 'string' && label.trim()) {
        const item = { label: label.trim().slice(0, 120), current: cur, target: tgt };
        if (!out.progress.some((x) => x.label === item.label && x.current === cur && x.target === tgt)) out.progress.push(item);
      }
      const prem = pick(node, ['needs_premium', 'needsPremium', 'premium_required', 'premiumRequired']);
      if (typeof prem === 'boolean') out.needsPremium = prem;
    })(json, 0);
    out.payouts = [...byDate.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
    resolveTotalSource(out);
    if (out.total != null || out.payouts.length || out.nextPayoutDate) out.status = 'enrolled';
    else if (statusHint) out.status = statusHint;
    else if (flags.paused) out.status = 'paused';
    else if (flags.enrolled) out.status = 'enrolled';
    else if (flags.pending) out.status = 'pending';
    else if (flags.eligible) out.status = 'eligible';
    else if (flags.notEligible || out.progress.length) out.status = 'not_eligible';
    if (!out.payouts.length && out.status === 'unknown' && !out.progress.length && out.needsPremium == null) return null;
    return out;
  }

  /* 收益页文字行 → { status, total, nextPayoutDate, payouts, progress }
   * 移植自 上游 src/core/parse.js parseOcrLines（AGPL-3.0，保留署名）：
   * pending/paused/eligible 状态标签与达标进度 current/target 全套口径。 */
  // 收益页文字行标签词表（三语并列，简繁变体都认）。
  const labelRe = (tokens) => new RegExp(tokens.join('|'), 'i');
  const PAUSED_RE = labelRe(['暂停', '暫停', '已停用', 'suspended', 'paused']);
  const APPLY_RE = new RegExp('^(' + ['申请', '申請', '立即申请', '立即申請', 'Apply', 'Apply now', 'Join'].join('|') + ')$', 'i');
  const PENDING_RE = labelRe(['审核中', '審核中', '正在审核', '正在審核', 'Under review', 'In review', 'Pending']);
  const NOT_ELIGIBLE_RE = labelRe(['check back later', 'few steps away from joining', 'to enroll,\\s*you must',
    '稍后再回来查看', '稍后再查看', '稍後再回來查看', '稍後再查看', '离加入.*奖励.*还有', '離加入.*獎勵.*還有',
    '再完成幾個步驟.*原創內容獎勵', '要加入.*必须', '要加入.*必須']);
  const REQ_TARGET_RE = /(?:at least|至少(?:拥有|擁有|有)?)\s*([\d.,]+\s*[KkMmBb万萬亿億]?)/i;
  const TOTAL_LABEL_RE = labelRe(['累计', '累計', '总计', '總計', 'Total', 'Lifetime', 'All[- ]time']);
  const IMP_LABEL_RE = labelRe(['曝光', '展示', 'impression']);
  const FOL_LABEL_RE = labelRe(['粉丝', '粉絲', '关注者', '關注者', '跟随者', '跟隨者', 'follower']);
  const MIN_VALID_IMPRESSION_TARGET = 10000;
  const NEXT_LABEL_RE = /下次|Next/i;

  function parseCountText(raw) {
    const s = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
    const m = /^([\d,]+(?:\.\d+)?)([KkMmBb万萬亿億]?)$/.exec(s);
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    const mul = { K: 1e3, k: 1e3, M: 1e6, m: 1e6, B: 1e9, b: 1e9, '万': 1e4, '萬': 1e4, '亿': 1e8, '億': 1e8 }[m[2]] || 1;
    return Number.isFinite(n) ? Math.round(n * mul) : null;
  }
  function parseMoneyText(raw) {
    const m = /^\$\s?([\d,]+(?:\.\d{1,2})?)$/.exec(String(raw == null ? '' : raw).trim());
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const MONTHS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  // 真实日历日校验（与 earnings-jetfuel-core validYmd 同口径）：2月31日等不认
  function validYmdStr(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (!(y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? s : null;
  }
  function parseDateText(raw) {
    const s = String(raw == null ? '' : raw).trim();
    let m = /^([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})$/.exec(s);
    if (m) {
      const mi = MONTHS_EN.indexOf(m[1].slice(0, 3).toLowerCase());
      if (mi >= 0) return validYmdStr(m[3] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(m[2]).padStart(2, '0'));
    }
    m = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/.exec(s) || /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(s);
    if (m) return validYmdStr(m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0'));
    return null;
  }
  function findProgressLabel(lines, i) {
    for (let k = i - 1; k >= Math.max(0, i - 3); k--) {
      if (/[A-Za-z\u4e00-\u9fa5]{2,}/.test(lines[k]) && parseCountText(lines[k]) == null) return lines[k];
    }
    return '';
  }

  // 累计来源标记：页面/接口直给累计标 rewards；缺失时以发放记录合计
  // 补 total 并标 payouts，两者都没有则 total 保持 null 不编数。
  function resolveTotalSource(out) {
    if (out.total != null) { out.totalSource = 'rewards'; return; }
    if (!out.payouts.length) return;
    out.total = Math.round(out.payouts.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    out.totalSource = 'payouts';
  }
  // 曝光目标脏值清洗：曝光类目标 <10000 视为误读（真实门槛量级远高于此），
  // target 置 null；粉丝类目标不套此线。
  function cleanProgressTarget(isImpression, tgt) {
    return isImpression && tgt < MIN_VALID_IMPRESSION_TARGET ? null : tgt;
  }

  function parseRewardsLines(rawLines) {
    const lines = (Array.isArray(rawLines) ? rawLines : []).map((l) => String(l).trim()).filter(Boolean);
    const out = { status: 'unknown', total: null, nextPayoutDate: null, payouts: [], progress: [], needsPremium: null };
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
    resolveTotalSource(out);
    // 达标进度 1) "412.3K / 500K" 同行或拆成 "a"、"/ b" 两行
    for (let i = 0; i < lines.length; i++) {
      let m = /^([\d.,]+[KkMmBb万萬亿億]?)\s*\/\s*([\d.,]+[KkMmBb万萬亿億]?)$/.exec(lines[i]);
      let cur; let tgt;
      if (m) { cur = parseCountText(m[1]); tgt = parseCountText(m[2]); }
      else if (/^\/\s*[\d.,]+[KkMmBb万萬亿億]?$/.test(lines[i]) && i > 0) {
        cur = parseCountText(lines[i - 1]);
        tgt = parseCountText(lines[i].replace(/^\/\s*/, ''));
      }
      if (cur != null && tgt) {
        const label = findProgressLabel(lines, i);
        const normTgt = cleanProgressTarget(IMP_LABEL_RE.test(label), tgt);
        out.progress.push({ label, current: cur, target: normTgt });
      }
    }
    // 达标进度 2) 要求文案行（at least 500 Verified followers）+ 下一行当前数值
    const seenKinds = new Set();
    for (const p of out.progress) {
      if (IMP_LABEL_RE.test(p.label)) seenKinds.add('impressions');
      else if (FOL_LABEL_RE.test(p.label)) seenKinds.add('followers');
    }
    for (let i = 0; i < lines.length - 1; i++) {
      const kind = IMP_LABEL_RE.test(lines[i]) ? 'impressions' : FOL_LABEL_RE.test(lines[i]) ? 'followers' : null;
      if (!kind || seenKinds.has(kind)) continue;
      const rm = REQ_TARGET_RE.exec(lines[i]);
      if (!rm) continue;
      const tgt = parseCountText(rm[1]);
      const cur = parseCountText(lines[i + 1]);
      if (cur != null && tgt > 0) {
        seenKinds.add(kind);
        const normTgt = cleanProgressTarget(kind === 'impressions', tgt);
        out.progress.push({ label: lines[i], current: cur, target: normTgt });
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

  /** 把进度项归类成 impressions / followers（移植自 上游 parse.classifyProgress） */
  function classifyProgress(progress) {
    const out = {};
    for (const p of (Array.isArray(progress) ? progress : [])) { // 原版 core/parse.js classifyProgress 非数组回 {} 不抛
      if (!p || typeof p !== 'object') continue;
      if (IMP_LABEL_RE.test(p.label || '')) {
        // 旧脏缓存曝光目标 <10000（或缺失）时从 label 重解析自愈，
        // 重解析仍不达量级则 target 置 null，不拿脏值算进度。
        const rawTgt = p.target != null ? Number(p.target) : NaN;
        if (Number.isFinite(rawTgt) && rawTgt >= MIN_VALID_IMPRESSION_TARGET) {
          out.impressions = p;
        } else {
          const rm = REQ_TARGET_RE.exec(p.label || '');
          const reparsed = rm ? parseCountText(rm[1]) : null;
          out.impressions = Object.assign({}, p, {
            target: cleanProgressTarget(true, reparsed),
          });
        }
      } else if (FOL_LABEL_RE.test(p.label || '')) out.followers = p;
    }
    return out;
  }

  /* 非蓝V数据分析付费墙判定（移植自 上游 parse.isAnalyticsPaywall，AGPL-3.0） */
  const PAYWALL_RE = /advanced analytics with (?:plus|x premium)|upgrade to continue|订阅\s*x\s*premium|訂閱\s*x\s*premium|升级.*继续.*分析|升級.*繼續.*分析|升级.*高级分析|升級.*(?:進階|高級)分析/i;
  const PAYWALL_PATH_RE = /^\/i\/jf\/creators\/analytics_paywall/;
  function isAnalyticsPaywall(pathname, texts) {
    if (PAYWALL_PATH_RE.test(String(pathname || ''))) return true;
    const list = Array.isArray(texts) ? texts : [texts];
    return list.some((t) => PAYWALL_RE.test(String(t || '')));
  }

  /* 原创内容奖励门槛行判定（移植自 上游 parse.isOcrPremiumRow/
   * classifyOcrRequirementIcon，AGPL-3.0）：行文案认 Premium 订阅要求，
   * 左侧状态 SVG path 认 met（勾）/unmet（叉或圈）/unknown。 */
  const OCR_PREMIUM_ROW_RE = /subscribe to a paid x subscription|premium business|[订訂][阅閱].*付[费費].*x|[订訂][阅閱].*x\s*premium|[订訂][阅閱].*premium/i;
  function isOcrPremiumRow(text) {
    return OCR_PREMIUM_ROW_RE.test(String(text || ''));
  }
  function classifyOcrRequirementIcon(paths) {
    const list = (Array.isArray(paths) ? paths : []).map((d) => String(d || '').trim()).filter(Boolean);
    if (!list.length) return 'unknown';
    if (list.some((d) => /3\.54\s+3\.22\s+5\.41-6\.84/.test(d))) return 'met';
    if (list.some((d) => /^M15\.7\s+9\.7\b|13\.42\s+12\b/.test(d)) ||
      (list.length >= 2 && list.some((d) => /m0\s+2a8\s+8\s+0/.test(d)))) {
      return 'unmet';
    }
    return 'unknown';
  }

  /* 汇总：90 天认证浏览、日均、本周期认证/总浏览、蓝V占比 */
  function summarize(daily, nowMs, cycleStartMs) {
    const now = nowMs || Date.now();
    let vi90 = 0, last7 = 0, days7 = 0, curV = 0, curT = 0;
    for (const [d, v0] of Object.entries(daily || {})) {
      const v = v0 && typeof v0 === 'object' ? v0 : {}; // 脏值行不抛错、不猜数
      const ts = Date.parse(d + 'T00:00:00Z');
      if (!Number.isFinite(ts)) continue;
      const impV = num(v.impV), imp = num(v.imp);
      const okV = impV != null && impV >= 0, okT = imp != null && imp >= 0;
      if (okV && now - ts <= 90 * DAY && ts <= now) vi90 += impV;
      if (okV && now - ts <= 7 * DAY && ts <= now) { last7 += impV; days7++; } // 缺字段日不计入日均分母
      if (cycleStartMs != null && ts >= cycleStartMs && ts <= now) { if (okV) curV += impV; if (okT) curT += imp; }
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
  const api = { parseOverview, parseContent, parseRewards, parseAnyMoney, parseAnyDate, parseRewardsLines, classifyProgress, isAnalyticsPaywall, isOcrPremiumRow, classifyOcrRequirementIcon, summarize, articleExcerpt, parseArticleTitles, bestExcerpt, applyArticleTitles, mergeArticleTitleCache, mergeArticleDetails, decodeUserId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.EarningsSyncCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
