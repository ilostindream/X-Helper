/* X助手 —— 页面上下文（MAIN world）注入脚本
 *
 * 在 document_start 阶段劫持 fetch / XMLHttpRequest，截获 X 的 GraphQL 响应，
 * 从中抽取「作者 + 发布时间 + 类型（原创 / 回复 / 转发）」，
 * 通过 window.postMessage 交给隔离世界的 content.js 做去重与持久化。
 *
 * 通配所有 /graphql/ 请求，再按响应体里有没有 "full_text" 判定是否为推文数据 ——
 * 不依赖 operation 名和 queryId，X 改版本时不会整条链路失效。
 */
(() => {
  'use strict';
  if (window.__xamInjected) return;
  window.__xamInjected = true;

  const SRC = '__XAM_TWEETS__';
  const ROUTE_MSG = '__XAM_ROUTE__'; // 商店版 net-tap.js:40 ROUTE_MSG='xguru:route'（咱们命名空间）
  const DIAG = '__XAM_DIAG__';
  // graphql + v1.1 + v2 全覆盖（时间线上实测有效）
  const API_RE = /(\/i\/api\/(graphql|1\.1|2)\/|api\.x\.com\/graphql\/)/i; // 含 x-web Relay（对齐 XGuru 0.1.24 net-tap）
  // 前置过滤：遥测/日志/私信计数等端点不含推文数据，直接放过不克隆响应体
  const SKIP_RE = /\/(log|client_event|jot|metrics|analytics_event|live_pipeline|dm_|notifications\/all|badge_count|settings|mute|block|report|feedback)/i;
  // 商店版 net-tap.js:11 ALLOWED_X_HOSTS + :137-148 parseXUrl：只认 X 自家
  // host（相对 URL 按本页 origin 解析）。此前 worth 只看路径子串，页面内
  // 第三方脚本 fetch('https://evil.example/i/api/graphql/...') 也会被克隆
  // 解析、假推文/关系入库，模板与 Authorization 还会被 mutObserve 误抓。
  const ALLOWED_X_HOSTS = new Set(['x.com', 'twitter.com', 'api.x.com', 'api.twitter.com', 'www.x.com', 'mobile.x.com']);
  function parseXUrl(rawUrl) {
    if (!rawUrl) return null;
    try {
      const u = new URL(String(rawUrl), location.origin);
      const h = u.hostname.toLowerCase();
      if (!ALLOWED_X_HOSTS.has(h) && !h.endsWith('.x.com') && !h.endsWith('.twitter.com')) return null;
      return u;
    } catch (e) { return null; }
  }
  const worth = (u) => { const s = String(u || ''); return !!parseXUrl(s) && API_RE.test(s) && !SKIP_RE.test(s); };
  // 0.1.36 通知流速：REST notifications/all|mentions 被 SKIP_RE 挡在被动
  // 捕获外，velocity 的 globalObjects 分支因此永远吃不到数据。只对这两个
  // 端点开窄通道克隆响应抽通知事件，不走 handleText 全量入库。
  const isNotifRest = (u) => { const s = String(u || ''); return !!parseXUrl(s) && /\/i\/api\/2\/notifications\/(?:all|mentions)\.json(?:\?|$)/i.test(s); };
  const MAX_DEPTH = 20;
  const SEEN_CAP = 40000;

  // v1.9.62：不再维护 trustedOps。原因：X 的时间线响应里同一 endpoint 会混用
  // 「完整用户对象」与「精简用户对象」，后者根本不请求关系字段，缺字段 ≠ false。
  // 曾出现「某端点返回过一次显式 followed_by → 此后该端点所有精简对象都被
  // 当成可信、缺失字段一律补 false」的扩散，把互关的人标成「无关注」。

  // 结构探针：开启调试后，把首个用户对象的结构摘要打到控制台（用于现场
  // 排查字段位置）。第十八轮 C：只打字段路径+类型/长度/计数与掩码 handle，
  // 绝不打对象原文——用户对象含简介/位置/关系/计数等账号数据，此前整段
  // JSON 还提示「发回给开发者」，等于引导用户外发账号原文。字段位置诊断
  // 只需知道「哪个路径有什么类型」，不需要值本身（__typename 是结构枚举，
  // 例外保留）。
  const DEBUG = (() => {
    try { return localStorage.getItem('xam:debug') === '1'; } catch (e) { return false; }
  })();
  let probed = false;
  function probeUserShape(node) {
    const fields = [];
    const seen = new Set();
    const maskKey = (k) => (/^\d{5,}$/.test(k) ? '***' : k.slice(0, 64));
    // BFS 分层收集：浅层关键字段（core/legacy/relationship_*）先入列，
    // 深层 entities 不吃光 160 条配额；最深 4 层。
    const queue = [{ v: node, path: '$', depth: 0 }];
    for (let qi = 0; qi < queue.length && fields.length < 160; qi++) {
      const { v, path, depth } = queue[qi];
      if (v === null || v === undefined) { fields.push(path + ':' + String(v)); continue; }
      if (Array.isArray(v)) {
        fields.push(path + ':array(len=' + v.length + ')');
        if (v.length && depth < 4) queue.push({ v: v[0], path: path + '[]', depth: depth + 1 });
        continue;
      }
      const ty = typeof v;
      if (ty !== 'object') {
        // 字符串只报长度；数字/布尔只报类型（计数与关系标记不外发）
        const isTypename = path.endsWith('.__typename') && ty === 'string' && /^[A-Za-z]+$/.test(v);
        fields.push(path + ':' + ty + (isTypename ? '=' + v : ty === 'string' ? '(len=' + v.length + ')' : ''));
        continue;
      }
      if (seen.has(v)) { fields.push(path + ':object(cycle)'); continue; }
      seen.add(v);
      const keys = Object.keys(v);
      fields.push(path + ':object(keys=' + keys.length + ')');
      if (depth >= 4) continue;
      for (const k of keys) {
        if (queue.length >= 400) break; // 队列有界：畸形大对象不涨内存
        queue.push({ v: v[k], path: path + '.' + maskKey(k), depth: depth + 1 });
      }
    }
    const rawHandle = node && ((node.core && (node.core.screen_name || node.core.screenName)) ||
      (node.legacy && (node.legacy.screen_name || node.legacy.screenName)) ||
      node.screen_name || node.screenName);
    const handle = typeof rawHandle === 'string' && rawHandle
      ? rawHandle[0] + '***(len=' + rawHandle.length + ')' : '(none)';
    return { handle, fieldCount: fields.length, truncated: fields.length >= 160, fields };
  }
  function probeUserNode(node) {
    if (!DEBUG || probed) return;
    probed = true;
    try {
      console.log('[XAM][probe] 首个用户对象结构摘要（已脱敏，可整段发回给开发者）：', probeUserShape(node));
    } catch (e) {}
  }

  let hotTpl = null;   // v1.9.202：HomeTimeline 只读查询模板（headers 仅内存，不落盘）
  const hotTpls = {};  // 按 op 分存，刷新优先 HomeTimeline（原版口径）
  // 模板去游标：捕获时的 cursor 指向旧页，原样重放永远拿同一页、刷新不出新帖
  function stripCursorUrl(url) {
    try {
      const u = new URL(String(url), location.origin);
      const v = u.searchParams.get('variables');
      if (v) { const o = JSON.parse(v); if (o && typeof o === 'object' && 'cursor' in o) { delete o.cursor; u.searchParams.set('variables', JSON.stringify(o)); } }
      return u.toString();
    } catch (e) { return String(url); }
  }
  function stripCursorBody(body) {
    if (typeof body !== 'string' || !body) return body;
    try { const o = JSON.parse(body); if (o && o.variables && 'cursor' in o.variables) { delete o.variables.cursor; return JSON.stringify(o); } } catch (e) {}
    return body;
  }
  // fetch 与 XHR 共用模板捕获（当前 X 首页可能走 XHR，此前只抓 fetch 导致永远无样本）
  function captureHotTpl(url, method, body, headers) {
    try {
      // host 门（原版 net-tap parseXUrl 口径，与 restore 路径一致）：无此门
      // 页面第三方脚本 fetch 恶意源同名路径即可毒化模板，重放时把
      // ct0+authorization 带往恶意 origin。
      const pu = parseXUrl(url);
      if (!pu || pu.protocol !== 'https:' || pu.username || pu.password) return;
      if (!/^\/(i\/api\/)?graphql\/[^/]+\/(HomeTimeline|HomeLatestTimeline)$/i.test(pu.pathname)) return;
      url = pu.toString();
      const op = opName(url);
      if (op !== 'HomeTimeline' && op !== 'HomeLatestTimeline') return;
      const cleanUrl = stripCursorUrl(url);
      const cleanBody = stripCursorBody(body);
      // 一次性头不留存重放（transaction/csrf 每请求不同）；其余 headers 仅内存
      let hdrs = headers;
      try {
        if (hdrs && typeof hdrs.forEach === 'function' && typeof hdrs.get === 'function') { const o = {}; hdrs.forEach((v, k) => { if (!/transaction|csrf/i.test(k)) o[k] = v; }); hdrs = o; }
        else if (hdrs && typeof hdrs === 'object') { const o = {}; Object.keys(hdrs).forEach((k) => { if (!/transaction|csrf/i.test(k)) o[k] = hdrs[k]; }); hdrs = o; }
      } catch (e) {}
      hotTpls[op] = { url: cleanUrl, init: { method: method || 'GET', ...(typeof cleanBody === 'string' && cleanBody ? { body: cleanBody } : {}) }, op, headers: hdrs || (hotTpls[op] && hotTpls[op].headers) };
      hotTpl = hotTpls.HomeTimeline || hotTpls.HomeLatestTimeline || hotTpl;
      const clean = { url: cleanUrl, init: { method: method || 'GET', ...(typeof cleanBody === 'string' && cleanBody ? { body: cleanBody } : {}) } };
      post({ source: SRC, type: 'hot-tpl', op, tpl: clean });
    } catch (e) {}
  }
  let seen = new Set();
  let buf = [];
  let flushTimer = null;
  let respCount = 0;
  let hitCount = 0;
  let tweetCount = 0;

  /* 入库通道 nonce（round9 B区）：content.js document_start 生成随机
   * nonce 并 arm 注册（first-arm-wins，同 ai-brain Grok 通道），本侧给
   * 每条 SRC 数据盖章，content 只认盖章入库，页面脚本盲打伪造堵死。
   * 时序：本脚本（MAIN 组）先于 content（ISOLATED 组）加载，arm 送达前
   * 的被动捕获先入有界队列、arm 到即盖章补发，不丢首批数据；3s 仍无
   * arm 则无章放行（round10 起全部 SRC 消费方与 DIAG 都验章拒收无章，
   * 仅诊断/归档等降级，content 缺席页本就无入库）。arm 晚到仍注册。
   * ROUTE 不盖章：全部消费方已有「路径未变即返回」守卫，伪造消息只在
   * 真实导航已发生时才有效果（提前触发一次扫描），盖章收益低于改动面。 */
  let ingestNonce = '';
  let ingestQueue = [];
  let ingestArmTimer = null;
  let ingestArmTimedOut = false;
  function postRaw(payload) {
    // v1.9.110：targetOrigin 收紧到同源（旧版 '*' 等于向页面内所有 frame/脚本广播截获数据）
    try { window.postMessage(payload, location.origin); } catch (e) {}
  }
  function post(payload) {
    // round10：DIAG 与 SRC 同盖章同队列（boot 在 arm 前发出，排队等盖章
    // 补发，不丢诊断首帧）；其余源（ROUTE 走 postMessage 直发）不经此。
    if (!payload || (payload.source !== SRC && payload.source !== DIAG)) { postRaw(payload); return; }
    if (ingestNonce) { postRaw(Object.assign({}, payload, { nonce: ingestNonce })); return; }
    if (ingestArmTimedOut) { postRaw(payload); return; }
    ingestQueue.push(payload);
    if (ingestQueue.length > 50) ingestQueue.splice(0, ingestQueue.length - 50); // 有界：arm 永不到也不涨内存，丢最旧
    if (!ingestArmTimer) {
      ingestArmTimer = setTimeout(() => {
        ingestArmTimer = null;
        ingestArmTimedOut = true;
        const q = ingestQueue; ingestQueue = [];
        for (const p of q) postRaw(p);
      }, 3000);
    }
  }
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin) || !ev.data) return;
    if (ev.data.source !== '__XAM_INGEST_ARM__') return;
    if (ingestNonce || typeof ev.data.nonce !== 'string' || !ev.data.nonce || ev.data.nonce.length > 128) return; // 首 arm 胜出
    ingestNonce = ev.data.nonce;
    if (ingestArmTimer) { clearTimeout(ingestArmTimer); ingestArmTimer = null; }
    const q = ingestQueue; ingestQueue = [];
    for (const p of q) postRaw(Object.assign({}, p, { nonce: ingestNonce }));
  });

  post({ source: DIAG, type: 'boot' });

  // 商店版 net-tap.js:798-819：pushState/replaceState/popstate 即时发路由
  // 变化（main.js:3376 handleRouteChange），不等 800ms 轮询才收悬浮/切号感知。
  let lastEmittedPath = location.pathname;
  function notifyRouteChange(ev) {
    // 合成 popstate 不发路由消息（真实后退/前进为 trusted；pushState/
    // replaceState 包装内部无参调用不受影响。原版 net-tap.js:819 同挂
    // popstate，咱们 MAIN 世界页面可派发须自守，同 content 路由口径：
    // 路径真变了还有 800ms 轮询兜底收层，不靠合成事件抢跑）
    if (ev && ev.isTrusted === false) return;
    try {
      if (location.pathname === lastEmittedPath) return;
      lastEmittedPath = location.pathname;
      window.postMessage({ source: ROUTE_MSG, pathname: lastEmittedPath }, location.origin);
    } catch (e) { /* 不影响页面 */ }
  }
  for (const fnName of ['pushState', 'replaceState']) {
    try {
      const orig = history[fnName];
      if (typeof orig === 'function') {
        history[fnName] = function () {
          const ret = orig.apply(this, arguments);
          notifyRouteChange();
          return ret;
        };
      }
    } catch (e) { /* 不影响页面 */ }
  }
  window.addEventListener('popstate', notifyRouteChange);
  // performance.now() 以导航起点为 0：该值大 = 扩展脚本注入本身就晚（浏览器/扩展
  // 系统层面，例如扩展过多或磁盘忙），与本项目代码无关；配合 content.js 的启动耗时日志定位
  try { console.info('[XAM] inject.js 已进入页面上下文 @ ' + Math.round(performance.now()) + 'ms'); } catch (e) {}

  function opName(url) {
    const m = /\/graphql\/(?:[^/]+\/)?([A-Za-z0-9_]+)/.exec(String(url) || '');
    return m ? m[1] : '?';
  }

  /* ---------- 抽取 ---------- */

  const asText = (v) => {
    if (typeof v !== 'string' && typeof v !== 'number') return '';
    const s = String(v).trim();
    return s ? s : '';
  };
  // ID 只认字符串或安全整数：数值型大整数 ID 在 JSON.parse 后已丢精度
  // （原版 copilot.js 只取 id_str/rest_id 字符串），回退数值 id 会错键/碰撞。
  const idText = function () {
    for (let i = 0; i < arguments.length; i++) {
      const v = arguments[i];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && Number.isSafeInteger(v) && v > 0) return String(v);
    }
    return '';
  };
  const firstText = function () {
    for (let i = 0; i < arguments.length; i++) {
      const s = asText(arguments[i]);
      if (s) return s;
    }
    return '';
  };

  /**
   * 回复关系多源提取（v1.9.177）。
   * 老版只认 legacy.in_reply_to_status_id_str / in_reply_to_user_id_str，
   * 会话页、长文、TweetWithVisibilityResults 的轻量副本经常把这些字段放在
   * 顶层 in_reply_to / parent 对象里，结果被算成原创主贴（今发数字虚高）。
   * 这里只认 X 自己返回的显式字段，不从正文 @ 猜测；不新增任何请求。
   */
  function replyInfo(t, L) {
    const info = { id: '', uid: '', handle: '', yes: false };
    const take = (o, isReplyObject) => {
      if (!o || typeof o !== 'object') return;
      if (!info.id) info.id = firstText(o.in_reply_to_status_id_str, o.in_reply_to_status_id, o.in_reply_to_tweet_id, o.reply_to_status_id, o.replyToStatusId, o.inReplyToStatusIdStr, o.inReplyToStatusId);
      if (!info.uid) info.uid = firstText(o.in_reply_to_user_id_str, o.in_reply_to_user_id, o.inReplyToUserIdStr);
      if (!info.handle) info.handle = firstText(o.in_reply_to_screen_name, o.in_reply_to_screenName, o.inReplyToScreenName).replace(/^@+/, '');
      if (o.is_reply === true || o.isReply === true) info.yes = true;
      if (!isReplyObject) return;
      // 顶层 reply/parent 对象：id 是父推文 id，不是当前推文自己的 rest_id。
      if (!info.id) info.id = firstText(o.rest_id, o.id_str, o.id);
      const core = o.core || {};
      const legacy = o.legacy || {};
      const ur = (core.user_results && core.user_results.result) || o.user || {};
      const ul = ur && ur.legacy;
      if (!info.uid) info.uid = firstText(o.user_id_str, legacy.user_id_str, ur.rest_id, ur.id_str);
      if (!info.handle) info.handle = firstText(o.screen_name, legacy.screen_name, ur.screen_name, ul && ul.screen_name).replace(/^@+/, '');
    };
    take(L, false);
    take(t, false);
    // 0.1.26 radar.js/copilot.js：x-web 把回复关系放 details 与
    // reply_to_results/reply_to_user_results（camelCase 同认）
    if (t && t.details) take(t.details, false);
    if (t && !info.id) info.id = firstText(
      t.reply_to_results && t.reply_to_results.rest_id,
      t.reply_to_results && t.reply_to_results.result && t.reply_to_results.result.rest_id,
      t.replyToResults && t.replyToResults.restId);
    if (t && !info.uid) info.uid = firstText(
      t.reply_to_user_results && t.reply_to_user_results.rest_id,
      t.reply_to_user_results && t.reply_to_user_results.result && t.reply_to_user_results.result.rest_id,
      t.replyToUserResults && t.replyToUserResults.restId);
    const replyUser = t && ((t.reply_to_user_results && t.reply_to_user_results.result) ||
      (t.replyToUserResults && t.replyToUserResults.result));
    if (replyUser && !info.handle) info.handle = firstText(
      replyUser.core && replyUser.core.screen_name, replyUser.core && replyUser.core.screenName,
      replyUser.legacy && replyUser.legacy.screen_name, replyUser.legacy && replyUser.legacy.screenName).replace(/^@+/, '');
    const replyObjects = t && [t.in_reply_to, t.in_replyTo, t.reply_to, t.replyTo, t.parent, t.parent_tweet, t.parentTweet];
    if (replyObjects) for (let i = 0; i < replyObjects.length; i++) take(replyObjects[i], true);
    info.yes = !!(info.yes || info.id || info.uid || info.handle);
    return info;
  }

  // 0.1.26 radar.js unwrapUser：verified 多源（is_blue_verified/
  // isBlueVerified/verification.*/legacy.verified）
  function verifiedOf(u, ul) {
    return !!((u && (u.is_blue_verified || u.isBlueVerified ||
      (u.verification && (u.verification.is_blue_verified || u.verification.isBlueVerified)))) ||
      (ul && ul.verified));
  }
  // 第十六轮 A（偏离原版封顶口径）：bio/alt/引用文 slice 封顶劈 emoji/ZWJ
  // 留 � 入库展示，按字素簇封顶（函数声明提升，引用文/alt 处在定义前调用）
  let capSeg = null, capSegTried = false;
  function capG(s, n) { const str = String(s == null ? '' : s); if (str.length <= n) return str;
    if (!capSegTried) { capSegTried = true; try { if (typeof Intl !== 'undefined' && Intl.Segmenter) capSeg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) {} }
    const parts = capSeg ? Array.from(capSeg.segment(str), (x) => x.segment) : [...str];
    return parts.slice(0, n).join(''); }
  function noteTextOf(t) {
    return (t && t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result && t.note_tweet.note_tweet_results.result.text) ||
      (t && t.noteTweet && t.noteTweet.noteTweetResults && t.noteTweet.noteTweetResults.result && t.noteTweet.noteTweetResults.result.text) || '';
  }
  // 0.1.26 core/radar.js:341/406：artRes 非空即长文（isArticle=!!artRes），
  // 标题只是其一；主 feed 长文徽标靠此字段，不再只靠 DOM /article/ 链接兜底。
  function articleResultOf(t) {
    return (t && t.article && t.article.article_results && t.article.article_results.result) ||
      (t && t.article && t.article.articleResults && t.article.articleResults.result) || null;
  }
  function articleTitleOf(t) {
    const artRes = articleResultOf(t);
    return artRes ? String(artRes.title || artRes.preview_text || artRes.previewText || '').trim() : '';
  }

  function pickTweet(t) {
    if (t && t.__typename === 'TweetWithVisibilityResults' && t.tweet) t = t.tweet;
    // 推广帖不入统计/热榜/归档（原版 core/radar.js:390 promotedMetadata 返回 null）
    if (t && (t.promotedMetadata || t.promoted_metadata ||
      (t.legacy && (t.legacy.promotedMetadata || t.legacy.promoted_metadata)))) return null;
    const L = (t && t.legacy && typeof t.legacy === 'object') ? t.legacy : {};
    const details = (t && t.details && typeof t.details === 'object') ? t.details : {};
    const tweetId = idText(t && t.rest_id, t && t.restId, t && t.id_str, t && t.id, L.id_str, L.idStr, L.id);
    // 0.1.26 radar.js extractTweetNode/copilot.js extractGraphTweetNode：
    // 正文优先级 note > details.full_text/fullText > legacy.full_text/
    // fullText > tweet.fullText > article 标题（标题与正文并存时拼接）
    const noteEarly = noteTextOf(t);
    const artRes = articleResultOf(t);
    const articleTitle = articleTitleOf(t);
    const rawBody = noteEarly || details.full_text || details.fullText ||
      L.full_text || L.fullText || (t && t.fullText) ||
      (typeof (t && t.text) === 'string' ? t.text : '') || articleTitle;
    const bodyText = typeof rawBody === 'string' && rawBody
      ? (articleTitle && rawBody !== articleTitle && rawBody.indexOf(articleTitle) < 0
        ? articleTitle + ' — ' + rawBody : rawBody)
      : null;
    if (!tweetId || bodyText === null) return null;

    const ur = (t.core && t.core.user_results && t.core.user_results.result) ||
      (t.core && t.core.userResults && t.core.userResults.result) || t.user || L.user || null;
    const uc = (ur && ur.core) || {};
    const ul = (ur && ur.legacy) || {};
    const handleRaw = uc.screen_name || uc.screenName || ul.screen_name || ul.screenName ||
      (ur && (ur.screen_name || ur.screenName)) || t.screen_name || t.screenName || L.screen_name || L.screenName;
    const handle = typeof handleRaw === 'string' ? handleRaw.trim() : '';
    if (!handle) return null;

    // 0.1.26 radar.js parseTweetCreatedAt：created_at_ms 优先于字符串日期
    const msRaw = Number(details.created_at_ms != null ? details.created_at_ms
      : details.createdAtMs != null ? details.createdAtMs
      : t.createdAtMs != null ? t.createdAtMs
      : L.created_at_ms != null ? L.created_at_ms : L.createdAtMs);
    const tsRaw = L.created_at || L.createdAt || t.created_at || t.createdAt;
    let ts = (isFinite(msRaw) && msRaw > 0) ? msRaw
      : typeof tsRaw === 'number' ? tsRaw : Date.parse(tsRaw || '');
    if (ts >= 1e9 && ts < 1e11) ts *= 1000; // 第十五轮 A：秒级漂移换毫秒，此前热点帖龄读成 56 年
    // 缺创建时间用 snowflake ID 兜底（原版 radar.js:89-104 parseTweetCreatedAt）
    if (!isFinite(ts) || ts <= 0) ts = snowflakeCreatedAt(tweetId);
    if (!isFinite(ts) || ts <= 0) return null;

    const rep = replyInfo(t, L);
    let kind = 'post';
    if (L.retweeted_status_result || L.retweetedStatusResult || L.retweeted === true ||
      (t && (t.retweetedStatusResult || t.retweeted_status_result))) kind = 'rt';
    // 多源显式字段命中即回复；仍不从正文猜，避免把普通 @ 提及误判。
    else if (rep.yes) kind = 'reply';
    // 兜底：部分转推条目可能不带 retweeted_status_result，用 RT @ 前缀识别
    else if (typeof bodyText === 'string' && bodyText.lastIndexOf('RT @', 0) === 0) kind = 'rt';

    const avatarRaw = (ur && ur.avatar && (ur.avatar.image_url || ur.avatar.imageUrl)) ||
      ul.profile_image_url_https || ul.profileImageUrlHttps || '';
    const avatar = typeof avatarRaw === 'string' && /^https:\/\//i.test(avatarRaw) ? avatarRaw : '';
    // X 内置自动翻译（页面响应已带，零额外请求）：两种字段命名都认
    const trBox = t.grok_translated_post_with_availability || t.grokTranslatedPostWithAvailability || null;
    const trData = trBox && typeof trBox === 'object' ? (trBox.data && typeof trBox.data === 'object' ? trBox.data : trBox) : null;
    const trAvail = trBox && (trBox.is_available !== undefined ? trBox.is_available : trBox.isAvailable);
    const translatedText = trData && trAvail !== false ? String(trData.translation || trData.preview_translation || trData.previewTranslation || '') : '';
    const noteText = noteEarly;
    // 引用帖迷你卡数据（只取一层摘要，不递归）：热点卡展示被引用上下文。
    // 0.1.26 radar.js extractQuotedSummary：无 legacy 也认（details/
    // restId 即可）、noteTweet/articleResults camelCase、article 标题拼接
    let quoted = null;
    try {
      let q = (t.quoted_status_result && t.quoted_status_result.result) ||
        (t.quotedStatusResult && t.quotedStatusResult.result);
      if (q && q.__typename === 'TweetWithVisibilityResults' && q.tweet) q = q.tweet;
      if (q && (q.legacy || q.details || q.rest_id || q.restId) && !q.promotedMetadata && !q.promoted_metadata) {
        const qL = (q.legacy && typeof q.legacy === 'object') ? q.legacy : {};
        const qDetails = (q.details && typeof q.details === 'object') ? q.details : {};
        const qUr = (q.core && q.core.user_results && q.core.user_results.result) ||
          (q.core && q.core.userResults && q.core.userResults.result) || q.user || qL.user || null;
        const qUc = (qUr && qUr.core) || {}; const qUl = (qUr && qUr.legacy) || {};
        const qHandle = qUc.screen_name || qUc.screenName || qUl.screen_name || qUl.screenName ||
          (qUr && (qUr.screen_name || qUr.screenName)) || '';
        const qArticleTitle = articleTitleOf(q);
        const qRaw = noteTextOf(q) || qDetails.full_text || qDetails.fullText ||
          qL.full_text || qL.fullText || q.fullText ||
          (typeof q.text === 'string' ? q.text : '') || qArticleTitle;
        const qText = qArticleTitle && qRaw && qRaw !== qArticleTitle && qRaw.indexOf(qArticleTitle) < 0
          ? qArticleTitle + ' — ' + qRaw : qRaw;
        const qId = idText(q.rest_id, q.restId, q.id_str, qL.id_str, qL.idStr);
        if (qHandle && qText) quoted = { id: String(qId || ''), handle: String(qHandle), name: String(qUc.name || qUl.name || qHandle), text: capG(String(qText), 300), isArticle: !!articleResultOf(q) }; // core/radar.js:362
      }
    } catch (e) { quoted = null; }

    return {
      id: String(tweetId),
      handle: String(handle),
      name: (typeof uc.name === 'string' && uc.name) || (typeof ul.name === 'string' && ul.name) || String(handle),
      avatar,
      verified: verifiedOf(ur, ul),
      uid: idText(ur && ur.rest_id, ur && ur.restId, ur && ur.id_str),
      fc: followersOf(ur),
      rel: relOf(ur),
      views: viewsOf(t),
      media: mediaOf(L, t),
      counts: countsOf(L, t),
      txt: bodyText,
      translatedText: translatedText && translatedText !== bodyText ? translatedText : '',
      translatedLang: trData ? String(trData.destination_language || trData.destinationLanguage || '') : '',
      sourceLang: trData ? String(trData.source_language || trData.sourceLanguage || '') : '',
      // 评论巡检需要判断“是否回复我的推文 / 我是否已回复这条评论”。
      // 只带页面响应里已有的公开字段，不额外请求。
      parentId: rep.id,
      parentUserId: rep.uid,
      parentHandle: rep.handle,
      // 0.1.45 core/parse.js quoteTargetId 口径：引用目标 id 多源（摘要缺失也透传，供老帖新互动判定已引用）
      quotedStatusId: String((quoted && quoted.id) || L.quoted_status_id_str || L.quotedStatusIdStr ||
        (t.details && (t.details.quotedStatusId || t.details.quoted_status_id_str)) || t.quotedStatusId || ''),
      quoted,
      lang: typeof L.lang === 'string' ? L.lang : '',
      sens: L.possibly_sensitive === true,
      isArticle: !!artRes, // core/radar.js:451
      articleTitle: articleTitle || '', // 0.1.36 通知文章指标行标题匹配
      ts,
      kind
    };
  }

  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  // 计数在 X 响应里常以字符串出现（views.count 就是 "593153"），宽松解析
  const numLoose = (v) => {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
      const n = parseInt(v, 10);
      return isFinite(n) ? n : null;
    }
    return null;
  };

  // 计数组：点赞/转推/回复/引用/书签/浏览（归档 CSV 用）
  // ⚠ X 会逐步把字段从 legacy 迁到推文对象顶层（views 已是先例：
  // legacy.ext_views.count → t.views.count）。只认 legacy 会出现「浏览量有、
  // 点赞/转推/回复/书签全空」——悬停卡只剩浏览和速度有值。这里按
  // legacy → 顶层 → 常见计数容器多源兜底，任一命中即取。
  function countsOf(L, t) {
    const v = viewsOf(t);
    const srcs = [L, t, t && t.metrics, t && t.tweet_metrics, t && t.counts];
    const at = (keys) => {
      for (let i = 0; i < srcs.length; i++) {
        const s = srcs[i];
        if (!s || typeof s !== 'object') continue;
        for (let j = 0; j < keys.length; j++) {
          const n = numLoose(s[keys[j]]);
          if (n !== null) return Math.max(0, n);
        }
      }
      return null;
    };
    const c = {
      // 0.1.26 radar.js：counts 容器 + camelCase 计数键
      like: at(['favorite_count', 'favoriteCount', 'favourites_count', 'like_count', 'likes']),
      rt: at(['retweet_count', 'retweetCount', 'retweets', 'repost_count']),
      rep: at(['reply_count', 'replyCount', 'replies', 'replies_count']),
      quote: at(['quote_count', 'quoteCount', 'quotes', 'quoteStatusesCount']),
      bm: at(['bookmark_count', 'bookmarkCount', 'bookmarks']),
      view: typeof v === 'number' ? v : null
    };
    let any = false;
    for (const k in c) if (c[k] !== null) { any = true; break; }
    return any ? c : null;
  }

  // 媒体组：photo → 原图(name=orig)；video/gif → 最高码率 mp4。附带缩略图与尺寸
  // 字段变体/类型判定/card 兜底照商店版 0.1.26 core/radar.js
  // extractMediaItems/extractCardMediaItems/readCardBindingMap/detectMedia。
  function cardMediaOf(t) {
    const card = t && t.card;
    if (!card || typeof card !== 'object') return [];
    const legacy = card.legacy || card;
    const cardName = String(legacy.name || card.name || '').toLowerCase();
    const bv = legacy.binding_values || legacy.bindingValues;
    const map = {};
    if (Array.isArray(bv)) bv.forEach((e) => { if (e && e.key && e.value) map[e.key] = e.value; });
    else if (bv && typeof bv === 'object') Object.assign(map, bv);
    const out = [];
    const ucRaw = map.unified_card && (map.unified_card.string_value || map.unified_card.stringValue);
    if (typeof ucRaw === 'string' && ucRaw.trim().startsWith('{')) {
      try {
        const uc = JSON.parse(ucRaw);
        const entities = uc && uc.media_entities && typeof uc.media_entities === 'object' ? Object.values(uc.media_entities) : [];
        for (const m of entities) {
          if (!m || typeof m !== 'object') continue;
          const rawUrl = String(m.media_url_https || m.mediaUrlHttps || m.media_url || m.mediaUrl || '').trim();
          const url = /^https:\/\//i.test(rawUrl) ? rawUrl : '';
          const type = m.type === 'video' ? 'video' : (m.type === 'animated_gif' ? 'gif' : 'photo');
          const durRaw = (m.video_info && m.video_info.duration_millis) || (m.videoInfo && m.videoInfo.durationMillis);
          const orig = m.original_info || m.originalInfo || {};
          if (!url && type === 'photo') continue;
          out.push({ t: type, thumb: url, u: type === 'photo' ? url : '',
            alt: capG(String(m.ext_alt_text || m.extAltText || '').replace(/\s+/g, ' ').trim(), 160),
            dur: Number.isFinite(Number(durRaw)) && Number(durRaw) > 0 ? Math.round(Number(durRaw) / 1000) : 0,
            w: Number(orig.width || orig.w) || 0, h: Number(orig.height || orig.h) || 0 });
        }
        if (out.length) return out;
      } catch (e) { /* ignore invalid unified_card JSON */ }
    }
    const imgKeys = [
      'player_image_original', 'player_image_x_large', 'player_image_large', 'player_image',
      'thumbnail_image_original', 'thumbnail_image_x_large', 'thumbnail_image_large', 'thumbnail_image',
      'photo_image_full_size_original', 'photo_image_full_size_large',
      'summary_photo_image_original', 'summary_photo_image_large', 'summary_photo_image',
    ];
    let imgUrl = '', w = 0, h = 0;
    for (const k of imgKeys) {
      const box = map[k];
      const iv = box && (box.image_value || box.imageValue);
      const u = iv && String(iv.url || '').trim();
      if (u && /^https:\/\//i.test(u)) { imgUrl = u; w = Number(iv.width) || 0; h = Number(iv.height) || 0; break; }
    }
    const isVideoCard = /(?:player|video|amplify|broadcast|periscope)/.test(cardName) ||
      Boolean(map.player_url || map.player_stream_url || map.content_duration_seconds);
    const durSecRaw = map.content_duration_seconds && (map.content_duration_seconds.string_value || map.content_duration_seconds.stringValue || map.content_duration_seconds);
    const durSec = Number(durSecRaw);
    if (imgUrl || isVideoCard) {
      out.push({ t: isVideoCard ? 'video' : 'photo', thumb: imgUrl, u: isVideoCard ? '' : imgUrl, alt: '',
        dur: Number.isFinite(durSec) && durSec > 0 ? Math.round(durSec) : 0, w, h });
    }
    return out;
  }
  function mediaOf(L, t) {
    // 0.1.26 radar.js rawMediaList：extended→entities→顶层 media_entities* 顺序
    const arr = [L.extended_entities && L.extended_entities.media,
      L.extendedEntities && L.extendedEntities.media,
      L.entities && L.entities.media,
      t && t.extended_entities && t.extended_entities.media,
      t && t.extendedEntities && t.extendedEntities.media,
      t && t.entities && t.entities.media,
      t && t.media_entities2, t && t.mediaEntities2,
      t && t.media_entities, t && t.mediaEntities].find(Array.isArray);
    const out = [];
    if (Array.isArray(arr)) {
      for (let i = 0; i < arr.length; i++) {
        const m = arr[i];
        if (!m || typeof m !== 'object') continue;
        const rawUrl = String(m.media_url_https || m.mediaUrlHttps || m.media_url || m.mediaUrl ||
          (m.preview_image && m.preview_image.url) || (m.previewImage && m.previewImage.url) ||
          (m.image && m.image.url) || '').trim();
        const mediaUrl = /^https:\/\//i.test(rawUrl) ? rawUrl : '';
        const tStr = String(m.type || m.__typename || '').toLowerCase();
        const isGif = tStr === 'animated_gif' || tStr.includes('gif');
        const isVid = !isGif && (tStr === 'video' || tStr.includes('video') || Boolean(m.video_info || m.videoInfo));
        const type = isGif ? 'gif' : (isVid ? 'video' : 'photo');
        if (!mediaUrl && type === 'photo') continue;
        const vInfo = m.video_info || m.videoInfo || null;
        const rawDur = Number((vInfo && (vInfo.duration_millis || vInfo.durationMillis)) || m.duration_millis || m.durationMillis);
        const orig = m.original_info || m.originalInfo || (m.sizes && m.sizes.medium) || (m.sizes && m.sizes.large) || {};
        const item = {
          t: type,
          thumb: mediaUrl,
          alt: capG(String(m.ext_alt_text || m.extAltText || '').replace(/\s+/g, ' ').trim(), 160),
          w: Number.isFinite(Number(orig.width || orig.w)) ? Math.max(0, Number(orig.width || orig.w)) : 0,
          h: Number.isFinite(Number(orig.height || orig.h)) ? Math.max(0, Number(orig.height || orig.h)) : 0,
          dur: Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur / 1000) : 0
        };
        if (type === 'photo') {
          // 原图：无参数补 ?name=orig；带 name= 则原位替换
          item.u = /[?&]name=/.test(mediaUrl) ? mediaUrl.replace(/([?&]name=)\w+/, '$1orig') : mediaUrl + (mediaUrl.includes('?') ? '&name=orig' : '?name=orig'); // 第十六轮 B：已有查询串（?format=jpg）此前拼出双 ? 坏链
        } else {
          const vs = (vInfo && vInfo.variants) || [];
          let best = null, bestB = -1;
          for (let j = 0; j < vs.length; j++) {
            const v = vs[j];
            if (!v || (v.content_type || v.contentType) !== 'video/mp4' || typeof v.bitrate !== 'number') continue;
            if (v.bitrate > bestB) { best = v; bestB = v.bitrate; }
          }
          item.u = best && typeof best.url === 'string' ? best.url : '';
        }
        out.push(item);
      }
    }
    if (!out.length) {
      const cardMedia = cardMediaOf(t);
      if (cardMedia.length) return cardMedia;
      const artCover = t && t.article && t.article.article_results && t.article.article_results.result &&
        t.article.article_results.result.cover_media && t.article.article_results.result.cover_media.media_info;
      if (artCover && /^https:\/\//i.test(String(artCover.original_img_url || ''))) {
        out.push({ t: 'photo', thumb: String(artCover.original_img_url), u: String(artCover.original_img_url),
          alt: '', dur: 0, w: Number(artCover.original_img_width) || 0, h: Number(artCover.original_img_height) || 0 });
      }
    }
    return out.length ? out : null;
  }

  // 浏览量：新版推文对象放在 views.count，旧版在 legacy.ext_views.count（字符串数字）
  function viewsOf(t) {
    if (!t || typeof t !== 'object') return null;
    const L = (t.legacy && typeof t.legacy === 'object') ? t.legacy : {};
    const cands = [t.views && t.views.count, t.view_count, t.views_count, t.impression_count,
      typeof t.views === 'number' || typeof t.views === 'string' ? t.views : null,
      L.ext_views && L.ext_views.count, L.views && L.views.count, L.view_count];
    for (let i = 0; i < cands.length; i++) {
      const n = numLoose(cands[i]);
      if (n !== null && n >= 0) return n;
    }
    return null;
  }

  // 粉丝数：新版用户对象放在 relationship_counts，旧版在 legacy.followers_count
  function followersOf(u) {
    if (!u) return null;
    // 0.1.26 radar.js unwrapUser：followers_count/followersCount/
    // relationship_counts.followers/relationshipCounts.followers
    const parse = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v
      : typeof v === 'string' && /^\d+$/.test(v.trim()) ? parseInt(v, 10) : null);
    const l = u.legacy || {};
    const cands = [l.followers_count, l.followersCount,
      u.relationship_counts && u.relationship_counts.followers,
      u.relationshipCounts && u.relationshipCounts.followers];
    for (let i = 0; i < cands.length; i++) {
      const n = parse(cands[i]);
      if (n !== null) return n;
    }
    return null;
  }

  // 关注关系：following = 我关注了TA，followed_by = TA关注了我。
  // 【根因修复】新版 GraphQL 用户对象的关系字段在 relationship_perspectives 里
  // 此前漏扫该位置导致标记永远无数据。
  // 【v1.9.62】known 只表示「该对象确实给出了至少一个显式关系布尔」，
  // 绝不代表「缺失的字段可以按 false 解读」。X 会省略 false 布尔，但也会在
  // 精简用户对象里整个不请求关系字段——两者从数据上无法区分，因此：
  //   · 空 relationship_perspectives / legacy 只有键没有布尔 → 返回 null，不投递
  //   · 只信显式布尔，缺失字段留给 content.js 的「非 null 才覆盖」规则处理
  function relOf(u) {
    if (!u) return null;
    let following = null, followedBy = null;
    const srcs = [u.relationship_perspectives, u, u.legacy, u.relationship,
      u.viewer_relationship, u.super_following];
    for (let i = 0; i < srcs.length; i++) {
      const s = srcs[i];
      if (!s || typeof s !== 'object') continue;
      if (following === null && typeof s.following === 'boolean') following = s.following;
      if (followedBy === null && typeof s.followed_by === 'boolean') followedBy = s.followed_by;
    }
    // 只要有一个显式布尔就保留；两个都缺说明这份对象没有关系视角，宁缺勿错
    if (following === null && followedBy === null) return null;
    return { f: following, fb: followedBy, known: true };
  }


  /* XGuru 0.1.29 net-tap 作者数据层照搬：extractAuthorRecordFromNode/
   * parseAboutAccountResponse/Relay 直读/isStaleXWebTemplate。消息名 xguru:→xam:。 */
  const XAM_AUTHOR_MIN_CREATED_MS = Date.UTC(2006, 0, 1);
  const XAM_DEFAULT_ABOUT_QUERY_ID = 'DKYmDejxjofl1MTJnJgFfQ';
  let capturedAboutQueryId = '';
  function safeHttpUrlObj(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    try {
      const u = new URL(raw);
      return (u.protocol === 'http:' || u.protocol === 'https:') ? u : null;
    } catch { return null; }
  }

  function readableAuthorBio(text, urls) {
    let out = String(text || '');
    if (!Array.isArray(urls)) return out;
    for (const entry of urls.slice(0, 30)) {
      if (!entry || typeof entry.url !== 'string' || !entry.url) continue;
      const target = safeHttpUrlObj(entry.expanded_url || entry.expandedUrl);
      if (!target) continue;
      const label = target.hostname.replace(/^www\./, '') + target.pathname.replace(/\/$/, '');
      if (label) out = out.split(entry.url).join(label);
    }
    return out;
  }

  function extractAuthorRecordFromNode(rawNode, derefFn) {
    const deref = typeof derefFn === 'function' ? derefFn : (v) => v;
    const node = deref(rawNode);
    if (!node || typeof node !== 'object') return null;
    const core = deref(node.core) || {};
    const legacy = deref(node.legacy) || {};
    const rawHandle = core.screen_name ?? core.screenName ?? legacy.screen_name ?? legacy.screenName ?? node.screen_name ?? node.screenName;
    if (typeof rawHandle !== 'string' || !/^[a-zA-Z0-9_]{1,15}$/.test(rawHandle.trim())) return null;
    const handle = rawHandle.trim().toLowerCase();
    const record = { handle };

    const rawName = core.name ?? legacy.name ?? node.name;
    if (typeof rawName === 'string' && rawName.trim()) record.name = rawName.trim().slice(0, 100);

    const relCounts = deref(node.relationship_counts || node.relationshipCounts) || {};
    const followers = relCounts.followers ?? legacy.followers_count ?? legacy.followersCount ?? node.followers_count;
    if (Number.isSafeInteger(followers) && followers >= 0) record.followers = followers;
    const following = relCounts.following ?? legacy.friends_count ?? legacy.friendsCount ?? node.friends_count;
    if (Number.isSafeInteger(following) && following >= 0) record.following = following;

    let restId = node.rest_id ?? node.restId ?? legacy.id_str ?? node.id_str ?? '';
    if (restId != null) restId = String(restId).trim();
    if (!/^\d{1,25}$/.test(restId) && typeof node.id === 'string' && typeof atob === 'function') {
      try {
        const m = /^User:(\d{1,25})$/.exec(atob(node.id));
        if (m) restId = m[1];
      } catch { /* ignore malformed base64 node id */ }
    }

    let rawCreatedMs = Number(core.created_at_ms ?? core.createdAtMs ?? legacy.created_at_ms ?? legacy.createdAtMs);
    if (rawCreatedMs >= 1e9 && rawCreatedMs < 1e11) rawCreatedMs *= 1000; // 第十五轮 A：秒级漂移
    if (Number.isFinite(rawCreatedMs) && rawCreatedMs >= XAM_AUTHOR_MIN_CREATED_MS && rawCreatedMs <= Date.now() + 86400000) {
      record.createdAt = rawCreatedMs;
    } else {
      const rawCreatedAt = core.created_at ?? core.createdAt ?? legacy.created_at ?? legacy.createdAt ?? node.created_at;
      if (typeof rawCreatedAt === 'string' && rawCreatedAt) {
        const parsedMs = Date.parse(rawCreatedAt);
        if (Number.isFinite(parsedMs) && parsedMs >= XAM_AUTHOR_MIN_CREATED_MS && parsedMs <= Date.now() + 86400000) {
          record.createdAt = parsedMs;
        }
      }
    }
    if (!Number.isFinite(record.createdAt) && /^\d{1,25}$/.test(restId)) {
      const sfMs = snowflakeCreatedAt(restId);
      if (sfMs >= Date.UTC(2016, 0, 1) && sfMs <= Date.now() + 86400000) {
        record.createdAt = sfMs;
      } else if (/^\d{1,10}$/.test(restId)) {
        const numId = Number(restId);
        if (numId >= 1 && numId < 5000000000) record.legacyPreSnowflake = true;
      }
    }

    const profileBio = deref(node.profile_bio || node.profileBio) || {};
    const bioText = profileBio.description ?? legacy.description ?? node.description;
    if (typeof bioText === 'string') {
      const bioEnt = deref(profileBio.entities || legacy.entities || node.entities) || {};
      const descEnt = deref(bioEnt.description) || {};
      const bioUrls = Array.isArray(descEnt.urls) ? descEnt.urls.map(deref) : null;
      record.bio = capG(readableAuthorBio(bioText, bioUrls), 1200);
    }

    const locObj = deref(node.location) || {};
    const locStr = typeof locObj === 'string' ? locObj : (locObj.location ?? legacy.location);
    if (typeof locStr === 'string' && locStr.trim()) record.location = locStr.trim().slice(0, 200);

    const urlEntRoot = deref(profileBio.entities || legacy.entities || node.entities) || {};
    const urlBox = deref(urlEntRoot.url) || {};
    const urlList = Array.isArray(urlBox.urls) ? urlBox.urls : [];
    if (urlList.length) {
      const firstUrl = deref(urlList[0]);
      const parsedSite = safeHttpUrlObj(firstUrl?.expanded_url || firstUrl?.expandedUrl);
      if (parsedSite) {
        const label = (parsedSite.hostname.replace(/^www\./, '') + parsedSite.pathname.replace(/\/$/, '')).slice(0, 120);
        if (label) record.website = { label, url: parsedSite.href.slice(0, 500) };
      }
    }

    const relPersp = deref(node.relationship_perspectives || node.relationshipPerspectives) || {};
    const isFollowing = relPersp.following ?? legacy.following ?? node.is_following ?? node.following;
    const followedBy = relPersp.followed_by ?? relPersp.followedBy ?? legacy.followed_by ?? node.is_followed_by ?? node.followed_by;
    if (typeof isFollowing === 'boolean') record.isFollowing = isFollowing;
    if (typeof followedBy === 'boolean') record.followedBy = followedBy;
    // 0.1.30 net-tap：userId/protected/muting/verifiedType
    if (/^\d+$/.test(restId)) record.userId = restId;
    const protectedFlag = legacy.protected ?? node.protected;
    if (typeof protectedFlag === 'boolean') record.protected = protectedFlag;
    const muting = relPersp.muting ?? legacy.muting ?? node.muting;
    if (typeof muting === 'boolean') record.muting = muting;

    const verObj = deref(node.verification) || {};
    const verified = verObj.is_blue_verified ?? verObj.isBlueVerified ?? node.is_blue_verified ?? node.isBlueVerified ?? legacy.verified;
    if (typeof verified === 'boolean') record.verified = verified;
    const verifiedType = verObj.verified_type ?? verObj.verifiedType ?? legacy.verified_type ?? legacy.verifiedType;
    if (verifiedType === 'Business' || verifiedType === 'Government') record.verifiedType = verifiedType;

    const affObj = deref(node.affiliates_highlighted_label || node.affiliatesHighlightedLabel || node.identity_profile_labels_highlighted_label) || {};
    const affLabel = deref(affObj.label) || {};
    if (typeof affLabel.description === 'string' && affLabel.description.trim()) {
      record.affiliate = affLabel.description.trim().slice(0, 120);
    }

    const profObj = deref(node.professional) || {};
    const cats = Array.isArray(profObj.category) ? profObj.category : [];
    const cat0 = cats.length ? deref(cats[0]) : null;
    if (typeof cat0?.name === 'string' && cat0.name.trim()) record.category = cat0.name.trim().slice(0, 100);

    const pinnedObj = deref(node.pinned_items || node.pinnedItems) || {};
    const pinnedIds = pinnedObj.tweet_ids_str ?? pinnedObj.tweetIdsStr ?? legacy.pinned_tweet_ids_str ?? legacy.pinnedTweetIdsStr;
    if (Array.isArray(pinnedIds) && typeof pinnedIds[0] === 'string' && /^\d{1,25}$/.test(pinnedIds[0])) {
      record.pinnedTweetId = pinnedIds[0];
    }

    const parody = node.parody_commentary_fan_label ?? node.parodyCommentaryFanLabel;
    if (typeof parody === 'string' && parody.trim() && parody.trim() !== 'None') {
      record.parodyLabel = parody.trim().slice(0, 40);
    }

    const avatarObj = deref(node.avatar) || {};
    const avatarUrl = avatarObj.image_url || avatarObj.imageUrl || legacy.profile_image_url_https || legacy.profileImageUrlHttps || '';
    if (typeof avatarUrl === 'string' && avatarUrl.startsWith('http')) record.avatar = avatarUrl.slice(0, 500);

    return Object.keys(record).length > 1 ? record : null;
  }


  function parseAboutAccountResponse(rawText, fallbackHandle) {
    try {
      const json = JSON.parse(rawText);
      const res = json?.data?.user_result_by_screen_name?.result;
      if (!res || res.__typename === 'UserUnavailable') return null;
      const about = res.about_profile || {};
      const core = res.core || {};
      const verInfo = res.verification_info || {};
      const handle = String(core.screen_name || core.screenName || fallbackHandle || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{1,15}$/.test(handle)) return null;
      const changes = about.username_changes || {};
      const changesCountRaw = changes.count != null ? Number(changes.count) : NaN;
      const lastChangeRaw = changes.last_changed_at_msec != null ? Number(changes.last_changed_at_msec) : NaN;
      const verifiedSinceRaw = verInfo.reason?.verified_since_msec != null ? Number(verInfo.reason.verified_since_msec) : NaN;
      const createdAtRaw = Number(core.created_at_ms ?? core.createdAtMs);
      return {
        handle,
        accountBasedIn: typeof about.account_based_in === 'string' ? about.account_based_in.trim() : '',
        locationAccurate: typeof about.location_accurate === 'boolean' ? about.location_accurate : null,
        createdCountryAccurate: typeof about.created_country_accurate === 'boolean' ? about.created_country_accurate : null,
        source: typeof about.source === 'string' ? about.source.trim() : '',
        usernameChangesCount: Number.isFinite(changesCountRaw) && changesCountRaw >= 0 ? changesCountRaw : null,
        usernameLastChangedAt: Number.isFinite(lastChangeRaw) && lastChangeRaw > 0 ? lastChangeRaw : null,
        verifiedSinceMs: Number.isFinite(verifiedSinceRaw) && verifiedSinceRaw > 0 ? verifiedSinceRaw : null,
        isIdentityVerified: typeof verInfo.is_identity_verified === 'boolean' ? verInfo.is_identity_verified : null,
        affiliateUsername: typeof about.affiliate_username === 'string' ? about.affiliate_username.trim() : '',
        createdAt: Number.isFinite(createdAtRaw) && createdAtRaw >= XAM_AUTHOR_MIN_CREATED_MS ? createdAtRaw : null,
        fetchedAt: Date.now(),
      };
    } catch { return null; }
  }


  function isStaleXWebTemplate(tpl, fallbackQid) {
    if (!tpl || !tpl.url || !fallbackQid) return false;
    try {
      const u = new URL(String(tpl.url));
      if (u.hostname !== 'api.x.com') return false;
      const m = /^\/graphql\/([^/]+)\//.exec(u.pathname);
      return Boolean(m && m[1] !== fallbackQid);
    } catch (_) {
      return false;
    }
  }


  let cachedRelayEnv = null;

  function isValidRelayEnv(env) {
    try {
      return Boolean(env && typeof env.getStore === 'function' && typeof env.getStore()?.getSource?.()?.get === 'function');
    } catch {
      return false;
    }
  }

  function findRelayEnvironment() {
    if (isValidRelayEnv(cachedRelayEnv)) return cachedRelayEnv;
    cachedRelayEnv = null;
    if (typeof document === 'undefined') return null;
    const roots = [
      document.querySelector?.('div[role="article"]'),
      document.querySelector?.('article'),
      document.querySelector?.('main'),
      document.getElementById?.('react-root'),
      document.body,
    ].filter(Boolean);
    for (const node of roots) {
      let keys;
      try {
        keys = Object.keys(node);
      } catch {
        continue;
      }
      const fk = keys.find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
      if (!fk) continue;
      let f = node[fk];
      for (let i = 0; i < 120 && f; i++) {
        let ctx = f.dependencies && f.dependencies.firstContext;
        while (ctx) {
          const env = ctx.memoizedValue && ctx.memoizedValue.environment;
          if (isValidRelayEnv(env)) {
            cachedRelayEnv = env;
            return env;
          }
          ctx = ctx.next;
        }
        const propEnv = (f.memoizedProps && f.memoizedProps.value && f.memoizedProps.value.environment)
          || (f.memoizedProps && f.memoizedProps.environment);
        if (isValidRelayEnv(propEnv)) {
          cachedRelayEnv = propEnv;
          return propEnv;
        }
        f = f.return;
      }
    }
    return null;
  }

  function snowflakeCreatedAt(id) {
    try {
      const s = String(id || '').trim();
      if (!/^\d{15,25}$/.test(s)) return 0;
      const ms = Number((BigInt(s) >> 22n) + 1288834974657n);
      return Number.isFinite(ms) && ms > 1288834974657 ? ms : 0;
    } catch {
      return 0;
    }
  }

  function readRelayTweetRecord(source, rawRec, depth, out) {
    if (!source || !rawRec || typeof rawRec !== 'object') return null;
    const deref = (v) => (v && typeof v === 'object' && typeof v.__ref === 'string') ? source.get(v.__ref) : v;
    const rec = deref(rawRec.tweet) || rawRec;
    if (!rec || typeof rec !== 'object') return null;
    const legacy = deref(rec.legacy) || {};
    if (rec.promotedMetadata || legacy.promotedMetadata) return null;

    const id = String(rec.rest_id || rec.restId || legacy.id_str || legacy.idStr || '').trim();
    if (!id) return null;

    const viewsObj = deref(rec.views);
    const viewsRaw = viewsObj && viewsObj.count != null ? parseInt(viewsObj.count, 10) : NaN;
    const views = Number.isFinite(viewsRaw) && viewsRaw > 0 ? viewsRaw : 0;
    if (!views) return null;

    const details = deref(rec.details) || {};
    const counts = deref(rec.counts) || {};
    let createdAt = Number(details.created_at_ms ?? details.createdAtMs ?? rec.createdAtMs);
    if (createdAt >= 1e9 && createdAt < 1e11) createdAt *= 1000; // 第十五轮 A：秒级漂移
    if (!Number.isFinite(createdAt) || createdAt <= 0) {
      const rawDate = legacy.created_at || legacy.createdAt || rec.createdAt;
      const parsedMs = rawDate ? Date.parse(String(rawDate)) : NaN;
      createdAt = Number.isFinite(parsedMs) && parsedMs > 0 ? parsedMs : snowflakeCreatedAt(id);
    }
    if (!createdAt) return null;

    const core = deref(rec.core) || {};
    const userResults = deref(core.user_results || core.userResults) || {};
    const uObj = deref(userResults.result) || {};
    const uCore = deref(uObj.core) || {};
    const uLegacy = deref(uObj.legacy) || {};
    const uAvatar = deref(uObj.avatar) || {};
    const authorHandle = String(uCore.screen_name || uCore.screenName || uLegacy.screen_name || uLegacy.screenName || '').trim();
    const authorName = String(uCore.name || uLegacy.name || authorHandle).trim();
    const authorAvatar = String(uAvatar.image_url || uAvatar.imageUrl || uLegacy.profile_image_url_https || uLegacy.profileImageUrlHttps || '').trim();

    const rawText = String(details.full_text || details.fullText || legacy.full_text || legacy.fullText || rec.fullText || '');
    const text = rawText.replace(/https:\/\/t\.co\/\w+/g, '').trim();
    const isReply = Boolean(
      legacy.in_reply_to_status_id_str || legacy.inReplyToStatusIdStr
      || rec.reply_to_results || rec.reply_to_user_results
      || rec.replyToResults || rec.replyToUserResults
    );
    const isArticle = Boolean(rec.article);

    const qBox = deref(rec.quoted_tweet_results || rec.quotedTweetResults || rec.quoted_status_result || rec.quotedStatusResult);
    const qRes = qBox ? deref(qBox.result) : null;
    const qTw = qRes ? (deref(qRes.tweet) || qRes) : null;
    const qLegacy = qTw ? (deref(qTw.legacy) || {}) : {};
    const quotedStatusId = String(
      (qTw && (qTw.rest_id || qTw.restId || qLegacy.id_str || qLegacy.idStr))
      || legacy.quoted_status_id_str
      || legacy.quotedStatusIdStr
      || ''
    ).trim();

    const item = {
      id,
      authorHandle,
      authorName,
      authorAvatar,
      text,
      views,
      likes: Math.max(0, Number(counts.favorite_count ?? counts.favoriteCount ?? legacy.favorite_count ?? legacy.favoriteCount) || 0),
      retweets: Math.max(0, Number(counts.retweet_count ?? counts.retweetCount ?? legacy.retweet_count ?? legacy.retweetCount) || 0),
      replies: Math.max(0, Number(counts.reply_count ?? counts.replyCount ?? legacy.reply_count ?? legacy.replyCount) || 0),
      bookmarks: Math.max(0, Number(counts.bookmark_count ?? counts.bookmarkCount ?? legacy.bookmark_count ?? legacy.bookmarkCount) || 0),
      createdAt,
      isReply,
      isArticle,
      quotedStatusId,
    };

    if (out) {
      const prev = out.get(id);
      if (!prev || item.views >= prev.views) out.set(id, item);
      if (out._authors && uObj) {
        const aRec = extractAuthorRecordFromNode(uObj, deref);
        if (aRec) out._authors.set(aRec.handle, Object.assign({}, out._authors.get(aRec.handle), aRec));
      }
      if (depth === 0) {
        if (qTw) {
          readRelayTweetRecord(source, qTw, 1, out);
        } else if (quotedStatusId && typeof btoa === 'function') {
          const qLookup = source.get(btoa(`Tweet:${quotedStatusId}`)) || source.get(`Tweet:${quotedStatusId}`);
          if (qLookup) readRelayTweetRecord(source, qLookup, 1, out);
        }
      }
    }
    return item;
  }

  function lookupRelayRecord(source, id) {
    if (typeof btoa === 'function') {
      const b64 = source.get(btoa(`Tweet:${id}`));
      if (b64) return b64;
    }
    return source.get(`Tweet:${id}`) || source.get(id) || null;
  }

  function readRelayMetricsByIds(ids) {
    try {
      const cleanIds = [];
      const seen = new Set();
      for (const rawId of Array.isArray(ids) ? ids : []) {
        const id = String(rawId || '').trim();
        if (!/^\d{1,30}$/.test(id) || seen.has(id)) continue;
        seen.add(id);
        cleanIds.push(id);
        if (cleanIds.length >= 60) break;
      }
      let env = findRelayEnvironment();
      if (!env) return { hasStore: false, tweets: [] };
      let source = env.getStore().getSource();
      if (!source || typeof source.get !== 'function') return { hasStore: false, tweets: [] };
      const out = new Map();
      out._authors = new Map();
      let rawHits = 0;
      for (const id of cleanIds) {
        const rec = lookupRelayRecord(source, id);
        if (rec) {
          rawHits++;
          readRelayTweetRecord(source, rec, 0, out);
        }
      }
      if (cleanIds.length && rawHits === 0 && cachedRelayEnv) {
        cachedRelayEnv = null;
        env = findRelayEnvironment();
        if (env) {
          source = env.getStore().getSource();
          if (source && typeof source.get === 'function') {
            for (const id of cleanIds) {
              const rec = lookupRelayRecord(source, id);
              if (rec) readRelayTweetRecord(source, rec, 0, out);
            }
          }
        }
      }
      return {
        hasStore: true,
        tweets: [...out.values()],
        authors: out._authors ? [...out._authors.values()] : [],
      };
    } catch {
      return { hasStore: false, tweets: [], authors: [] };
    }
  }


  // 从任意节点里认用户对象（有 screen_name + 粉丝数/关注关系字段），用于补全「只加载了用户、没加载推文」的场景
  // 额外补全：关注数、推文数、注册时间、简介（账号情报用）
  function pickUser(node) {
    const uc = (node.core && typeof node.core === 'object') ? node.core : null;
    const ul = node.legacy;
    const handle = (uc && (uc.screen_name || uc.screenName)) ||
      (ul && (ul.screen_name || ul.screenName)) || node.screen_name || node.screenName;
    if (!handle) return null;
    const fc = followersOf(node);
    const rel = relOf(node);
    const rc = node.relationship_counts || node.relationshipCounts || {};
    const tc = node.tweet_counts || {};
    const following = (typeof rc.following === 'number') ? rc.following
      : (ul && typeof ul.friends_count === 'number') ? ul.friends_count
      : (typeof node.friends_count === 'number') ? node.friends_count : null;
    const tweets = (typeof tc.tweets === 'number') ? tc.tweets
      : (ul && typeof ul.statuses_count === 'number') ? ul.statuses_count : null;
    const createdAt = (uc && typeof uc.created_at === 'string') ? uc.created_at
      : (ul && typeof ul.created_at === 'string') ? ul.created_at : null;
    const bio = (node.profile_bio && typeof node.profile_bio.description === 'string') ? node.profile_bio.description
      : (ul && typeof ul.description === 'string') ? ul.description : '';
    // 只要有一个核心字段就保留：粉丝数 / 关系 / 关注数 / 推文数 / 注册时间 / 简介 任一非空都算有效用户对象
    const hasCore = fc !== null || rel !== null || following !== null || tweets !== null || !!createdAt || !!bio;
    if (!hasCore) return null;
    const rec = extractAuthorRecordFromNode(node) || {};
    return Object.assign({}, rec, {
      handle: String(handle),
      name: rec.name || (uc && uc.name) || (ul && ul.name) || String(handle),
      avatar: rec.avatar || (node.avatar && (node.avatar.image_url || node.avatar.imageUrl)) ||
        (ul && (ul.profile_image_url_https || ul.profileImageUrlHttps)) || '',
      verified: typeof rec.verified === 'boolean' ? rec.verified : verifiedOf(node, ul),
      fc,
      followers: typeof rec.followers === 'number' ? rec.followers : fc,
      rel: relOf(node),
      following: typeof rec.following === 'number' ? rec.following : following,
      tweets,
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : createdAt,
      createdAtText: createdAt,
      bio: rec.bio || bio
    });
  }

  /* v1.9.111：单次响应遍历预算。handleText 对几乎每条时间线响应做 JSON.parse + 全图
   * walk（跑在页面主线程），正常响应节点数在万级、预算 40 万永远碰不到；防的是
   * 病态大响应（多 MB 的图）在主线程上放大成肉眼可见的卡顿——超预算截断即可，
   * 已采到的部分照常投递。 */
  const WALK_BUDGET = 400000;
  let walkLeft = WALK_BUDGET;   // handleText 每次响应前重置；初始给满，单独调用 walk 也不至于一上来就截断
  function walk(node, out, depth) {
    if (walkLeft-- <= 0) return;
    if (!node || typeof node !== 'object' || depth > MAX_DEPTH) return;
    // entry 层推广识别（原版 core/radar.js:35-41 promotedTweetIdFrom）：
    // entryId=promoted-* 或 itemContent 带 promotedMetadata 的整棵子树不采，
    // 已入池的同 ID 一并剔除（原版 :460-485）。
    if (!Array.isArray(node)) {
      const ic = (node.content && node.content.itemContent) || node.itemContent || null;
      if (/^promoted-/i.test(String(node.entryId || '')) ||
          (ic && (ic.promotedMetadata || ic.promoted_metadata))) {
        const res = ic && ((ic.tweet_results && ic.tweet_results.result) ||
          (ic.tweetResult && ic.tweetResult.result));
        const pid = res && idText(res.rest_id, res.restId, res.id_str,
          res.legacy && res.legacy.id_str);
        if (pid) for (let i = out.length - 1; i >= 0; i--) if (out[i] && out[i].id === pid) out.splice(i, 1);
        return;
      }
    }

    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) walk(node[i], out, depth + 1);
      return;
    }

    const L = (node.legacy && typeof node.legacy === 'object') ? node.legacy : {};
    const hasBody = typeof L.full_text === 'string' || typeof L.fullText === 'string' ||
      typeof node.text === 'string' || typeof node.fullText === 'string' ||
      !!(node.details && (node.details.full_text || node.details.fullText)) ||
      !!(node.note_tweet && node.note_tweet.note_tweet_results) ||
      !!(node.noteTweet && node.noteTweet.noteTweetResults) ||
      !!articleTitleOf(node);
    if ((node.rest_id || node.restId || node.id_str || node.id) && hasBody) {
      let it = null;
      try { it = pickTweet(node); } catch (e) { it = null; }
      if (it) out.push(it);
      // 命中后继续下沉（全量递归）：引用推文在
      // quoted_status_result 里、转推原文在 legacy.retweeted_status_result 里、
      // 会话串的上下文推文也在同级 result 里，提前 return 会整条漏采，
      // 热榜上「榜单有我们没有」的推文大多卡在这里。归因不会错：
      // pickTweet 取的是该推文节点自己的作者与时间
    }

    if (node.__typename === 'TweetWithVisibilityResults' && node.tweet) {
      walk(node.tweet, out, depth + 1);
      return;
    }

    // 通用关系扫描放在用户对象识别之前：某些结构里关系字段不在 legacy 里，
    // pickUser 命中后会提前 return，先扫关系才不会漏
    const sn = typeof node.screen_name === 'string' && node.screen_name ? node.screen_name : null;
    let relPushed = false;
    if (sn) {
      const r = relOf(node);
      if (r) {
        if (!out.rels) out.rels = [];
        out.rels.push({ handle: sn, f: r.f, fb: r.fb, known: r.known });
        relPushed = true;
      }
    }

    // 独立出现的用户对象（主页头部、搜索结果用户卡、悬停卡等）
    const u = pickUser(node);
    if (u) {
      probeUserNode(node);
      out.users.push(u);
      // v1.9.65：新版 GraphQL 把 screen_name 放在 core / legacy 内，上面的 sn 分支
      // 命中不到；而 pickUser 命中即 return。关系若只走 users 通道，content.js 的
      // updateUsers 又因「作者尚未进入当日统计」整条丢弃（users 立即投递，items 走
      // 300ms 缓冲，首次到达时 state.authors[h] 往往还不存在）。这里同步投递一条
      // rels，给关系一条不依赖作者统计、不依赖时机的独立入库通道。
      if (!relPushed && u.rel) {
        if (!out.rels) out.rels = [];
        out.rels.push({ handle: u.handle, f: u.rel.f, fb: u.rel.fb, known: true });
      }
      return;
    }

    for (const k in node) {
      if (Object.prototype.hasOwnProperty.call(node, k)) walk(node[k], out, depth + 1);
    }
  }

  /* ---------- 投递 ---------- */

  function flush(ev) {
    // 合成 pagehide 不提前投递/不清 flush 定时器（真实离页为 trusted；
    // 内部 flush()/setTimeout 无参调用不受影响，同 follower-lens
    // pagehide 口径。原版 main.js:5746 pagehide 只认用户离页动作）
    if (ev && ev.isTrusted === false) return;
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    if (!buf.length) return;
    const items = buf;
    buf = [];
    post({ source: SRC, items });
  }

  function push(items) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const k = it.handle.toLowerCase() + '|' + it.id;
      if (seen.has(k)) {
        // 去重只拦「无浏览量」的纯文本重复（省 postMessage 量）。
        // 带浏览量的数据一律放行：同一推文先在无 views 的响应里出现过
        // （搜索卡 / 悬停卡 / 轻量端点），后来 HomeTimeline 带着精确 views
        // 再来一次时必须放行，否则内存库永远拿不到浏览量、热榜整条缺席。
        // content.js 的 record() 内部另有 recMap 去重，重复条目不会污染统计
        if (typeof it.views !== 'number') continue;
      } else {
        seen.add(k);
      }
      buf.push(it);
    }
    if (seen.size > SEEN_CAP) seen.clear();
    if (buf.length >= 80) flush();
    else if (!flushTimer) flushTimer = setTimeout(flush, 300);
  }

  // CreateTweet/CreateNoteTweet 捕获（对齐 XGuru 0.1.24 net-tap captureCreatedReply）：
  // 长文 note tweet 响应常缺 legacy.created_at，通用 walk 会丢弃；这里显式抽取
  // create_tweet / notetweet_create 两路结果，投递给巡检 ingest 记已回复。
  /* CreateTweet 限流错误码（照搬商店版 0.1.29 src/page/net-tap.js
   * extractCreateTweetRateLimitCode）：原版 API 直发能拿到完整错误码；
   * 咱们 DOM 代点发送，靠被动捕获页面自己的 CreateTweet 响应透传
   * 给巡检批量发送，区分 344/226/88 提示与暂停口径（main.js
   * executeBatchReplySend）。只透传错误码与 X 错误文案，不带正文。 */
  function extractCreateTweetLimitCode(rawText, errMsg) {
    if (typeof rawText === 'string' && rawText.trim()) {
      try {
        const j = JSON.parse(rawText);
        if (j && Array.isArray(j.errors)) {
          for (const err of j.errors) {
            const code = Number(err && (err.code != null ? err.code : (err.extensions && err.extensions.code)));
            if (code === 88 || code === 226 || code === 344) return code;
          }
        }
      } catch (e) {}
    }
    const msg = String(errMsg || '');
    if (/\(344\)|\bdaily limit for sending tweets\b/i.test(msg)) return 344;
    if (/\(226\)|\blooks like it might be automated\b/i.test(msg)) return 226;
    if (/\(88\)|\brate limit exceeded\b/i.test(msg)) return 88;
    return 0;
  }
  function captureCreatedTweet(text, url) {
    const op = opName(url);
    if (op !== 'CreateTweet' && op !== 'CreateNoteTweet') return;
    let json; try { json = JSON.parse(text); } catch (e) { return; }
    if (!json) return;
    if (json.errors && json.errors.length) {
      const errMsg = json.errors[0] && json.errors[0].message ? String(json.errors[0].message) : '';
      const limitCode = extractCreateTweetLimitCode(text, errMsg);
      if (limitCode) {
        post({ source: SRC, type: 'create-tweet-error', op, limitCode,
          error: errMsg.slice(0, 300), at: Date.now() });
      }
      return;
    }
    const d = json.data || {};
    // 0.1.29 net-tap captureCreatedReply：驼峰 tweetResults 路 + id 多源
    const tweetResults = (d.create_tweet && (d.create_tweet.tweet_results || d.create_tweet.tweetResults)) ||
      (d.notetweet_create && (d.notetweet_create.tweet_results || d.notetweet_create.tweetResults)) || null;
    const result = (tweetResults && tweetResults.result) || null;
    const tweet = (result && result.tweet) || result;
    if (!tweet) return;
    const legacy = tweet.legacy || {};
    const details = tweet.details || {};
    const id = tweet.rest_id || tweet.restId ||
      (tweetResults && (tweetResults.rest_id || tweetResults.restId)) ||
      legacy.id_str || legacy.idStr;
    if (!id) return;
    const author = (tweet.core && tweet.core.user_results && tweet.core.user_results.result) ||
      (tweet.core && tweet.core.userResults && tweet.core.userResults.result) || {};
    const handle = (author.core && (author.core.screen_name || author.core.screenName)) ||
      (author.legacy && (author.legacy.screen_name || author.legacy.screenName)) || '';
    // 0.1.26 net-tap captureCreatedReply：bodyText 多源、parent 多源
    const bodyText = noteTextOf(tweet) || details.full_text || details.fullText ||
      legacy.full_text || legacy.fullText || '';
    const parent = legacy.in_reply_to_status_id_str || legacy.inReplyToStatusIdStr ||
      details.in_reply_to_status_id_str || details.inReplyToStatusId ||
      (tweet.reply_to_results && tweet.reply_to_results.rest_id) ||
      (tweet.reply_to_results && tweet.reply_to_results.result && tweet.reply_to_results.result.rest_id) ||
      (tweet.replyToResults && tweet.replyToResults.restId) ||
      tweet.inReplyToStatusId || '';
    const msRaw = Number(details.created_at_ms != null ? details.created_at_ms
      : details.createdAtMs != null ? details.createdAtMs : tweet.createdAtMs);
    // 0.1.38 net-tap native-post-id：只透传新帖 id+作者，供发送期间
    // watchPost 捕获后直达详情（front 侧按本人 handle 校验）。原版
    // net-tap.js:758 仅 !parent 发：回复走 reply-created 通道，不透传，
    // 防回复 id 被误认成新帖直达目标。
    // 0.1.45 net-tap.js native-post-id 带 quotedStatusId（老帖新互动据此不再重复提醒已引用老帖）
    const qRef = (tweet.quoted_status_result && tweet.quoted_status_result.result) ||
      (tweet.quotedStatusResult && tweet.quotedStatusResult.result) || null;
    const qTw = qRef && (qRef.tweet || qRef);
    const quotedId = legacy.quoted_status_id_str || legacy.quotedStatusIdStr || details.quotedStatusId ||
      details.quoted_status_id_str || tweet.quotedStatusId || (qTw && (qTw.rest_id || qTw.restId)) || '';
    if (!parent) post({ source: 'xam:native-post-id', id: String(id),
      ...(quotedId ? { quotedStatusId: String(quotedId) } : {}), authorHandle: String(handle) });
    push([{
      id: String(id), handle: String(handle), name: String(handle), avatar: '', uid: String(author.rest_id || author.restId || ''),
      txt: String(bodyText), parentId: String(parent || ''), quotedStatusId: String(quotedId || ''),
      parentUserId: '', parentHandle: String(legacy.in_reply_to_screen_name || legacy.inReplyToScreenName || ''),
      ts: (() => { const v = (isFinite(msRaw) && msRaw > 0) ? msRaw
        : Date.parse(legacy.created_at || legacy.createdAt || tweet.createdAt || '') || Date.now();
        return v >= 1e9 && v < 1e11 ? v * 1000 : v; })(), // 第十五轮 A：秒级漂移
      kind: parent ? 'reply' : 'post',
    }]);
  }
  // 0.1.36 通知流速徽章（原版 velocity.js captureNotifications 数据源）：
  // 只抽最小事件（时间/文案/通知链接/目标帖 id）透传 content，不带正文。
  // 0.1.45 resurface（老帖新互动）另需图标类型与互动者 id/handle（原版
  // resurface.js interactions 读 template.from_users/globalObjects.users）：
  // 同样只抽最小字段（id+handle，封顶 100/条），不带简介/正文。
  function captureNotificationEvents(text, url) {
    if ((!/^Notifications/i.test(opName(url)) && !isNotifRest(url)) || text.length > 12 * 1024 * 1024) return;
    let json; try { json = JSON.parse(text); } catch (e) { return; }
    const events = [];
    const remember = (time, message, link, objects, icon, actors) => {
      if (!message || !time || events.length >= 200) return;
      const ids = [];
      // 第三十一轮 C：objects/actors/instructions 畸形（变对象）此前
      // for-of/.map 抛错、handleText catch 后整批通知事件全丢；
      // 目标/互动者先封顶再扫，巨数组不整表遍历。
      for (const object of (Array.isArray(objects) ? objects.slice(0, 100) : [])) {
        if (ids.length >= 20) break;
        if (!object || typeof object !== 'object') continue;
        const result = object.tweet_results?.result || object.tweetResults?.result;
        const tweet = result?.tweet || result || object.tweet;
        const id = String(tweet?.rest_id || tweet?.restId || tweet?.id_str || tweet?.id || '');
        if (/^\d+$/.test(id) && ids.length < 20) ids.push(id);
      }
      events.push({ time, message: String(message).slice(0, 2000), url: String(link || '').slice(0, 500), ids,
        icon: String(icon || '').slice(0, 40),
        actors: (Array.isArray(actors) ? actors : []).slice(0, 100) });
    };
    const actorOf = (user, fallbackId) => {
      const id = String(user?.rest_id || user?.restId || user?.id_str || fallbackId || '');
      const handle = String(user?.core?.screen_name || user?.core?.screenName ||
        user?.legacy?.screen_name || user?.screen_name || '');
      return /^\d+$/.test(id) && /^[A-Za-z0-9_]{1,15}$/.test(handle) ? { id, handle } : null;
    };
    const timeline = json.data?.viewer_v2?.user_results?.result?.notification_timeline?.timeline;
    for (const instruction of (Array.isArray(timeline?.instructions) ? timeline.instructions : [])) {
      if (events.length >= 200) break;
      for (const entry of (Array.isArray(instruction?.entries) ? instruction.entries : [])) {
        if (events.length >= 200) break;
        const item = entry?.content?.itemContent;
        if (item?.itemType === 'TimelineNotification') {
          const rawActors = item.template?.from_users || item.template?.fromUsers;
          const actors = (Array.isArray(rawActors) ? rawActors.slice(0, 100) : [])
            .map((a) => actorOf(a?.user_results?.result || a?.userResults?.result, a?.user?.id)).filter(Boolean);
          remember(item.timestamp_ms, item.rich_message?.text, item.notification_url?.url,
            item.template?.target_objects, item.notification_icon, actors);
        }
      }
    }
    const legacyNotifs = json.globalObjects?.notifications;
    for (const item of Object.values(legacyNotifs && typeof legacyNotifs === 'object' && !Array.isArray(legacyNotifs) ? legacyNotifs : {})) {
      if (events.length >= 200) break;
      if (!item || typeof item !== 'object') continue;
      const group = item.template?.aggregateUserActionsV1;
      const actors = (Array.isArray(group?.fromUsers) ? group.fromUsers.slice(0, 100) : [])
        .map((a) => actorOf(json.globalObjects?.users?.[a?.user?.id], a?.user?.id)).filter(Boolean);
      remember(item.timestampMs, item.message?.text, item.url?.url, group?.targetObjects, item.icon?.id, actors);
    }
    if (events.length) post({ source: SRC, type: 'notifications', events });
  }
  function handleText(text, url) {
    respCount++;
    try { captureCreatedTweet(text, url); } catch (e) {}
    try { captureNotificationEvents(text, url); } catch (e) {}
    if (text.length > 12 * 1024 * 1024) return;   // v1.9.111：超大响应不解析（时间线响应远小于此）
    const op = opName(url);
    const hasTweet = text.indexOf('"full_text"') !== -1 || text.indexOf('"fullText"') !== -1 ||
      text.indexOf('"note_tweet"') !== -1 || text.indexOf('"noteTweet"') !== -1 ||
      ((text.indexOf('"rest_id"') !== -1 || text.indexOf('"restId"') !== -1) &&
        (text.indexOf('"user_results"') !== -1 || text.indexOf('"userResults"') !== -1));
    const hasUser = text.indexOf('"followers_count"') !== -1 || text.indexOf('"followersCount"') !== -1 ||
      text.indexOf('"relationship_counts"') !== -1 || text.indexOf('"relationshipCounts"') !== -1 ||
      text.indexOf('"relationship_perspectives"') !== -1 ||
      text.indexOf('"followed_by"') !== -1 ||
      text.indexOf('"following"') !== -1 || text.indexOf('"screen_name"') !== -1 ||
      text.indexOf('"screenName"') !== -1;
    if (!hasTweet && !hasUser) {
      if (respCount <= 6) post({ source: DIAG, type: 'resp', op, hasTweet: false, tweets: 0 });
      return;
    }
    // r42 全局滚动卡顿：分页响应在页面主线程同步 JSON.parse+全图 walk，
    // 正撞滚动帧造成间歇卡顿（时间线/个人页同理）。解析延到空闲帧
    // 逐个处理（rIC 超时 400ms 兜底，数据最迟晚约 0.4s 入库）。
    handleQueue.push({ text, op });
    if (handleQueue.length > 12) handleQueue.splice(0, handleQueue.length - 12);
    scheduleHandleQueue();
  }
  const handleQueue = [];
  let handleQueueScheduled = false;
  function scheduleHandleQueue() {
    if (handleQueueScheduled) return;
    handleQueueScheduled = true;
    const run = () => {
      handleQueueScheduled = false;
      const job = handleQueue.shift();
      if (!job) return;
      // r29a：单条解析抛错不得堵死队列——此前异常后剩余 job 无人
      // 调度，要等下一条响应 push 才恢复，期间数据迟迟不入库。
      try { processHandleText(job.text, job.op); } catch (e) {}
      if (handleQueue.length) scheduleHandleQueue();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 400 });
    else setTimeout(run, 0);
  }
  function processHandleText(text, op) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return;
    }
    const out = [];
    out.users = [];
    out.rels = [];
    walkLeft = WALK_BUDGET;
    walk(data, out, 0);
    hitCount++;
    tweetCount += out.length;
    post({ source: DIAG, type: 'resp', op, hasTweet: out.length > 0, tweets: out.length });
    if (out.length) push(out);
    if (out.users.length) post({ source: SRC, users: out.users });
    if (out.rels.length) {
      // v1.9.62：去掉 trustedOps 扩散。每条 rel 只带自己对象里的显式布尔，
      // 缺字段一律为 null，由 content.js 决定「不覆盖旧值」，绝不推断成 false。
      post({ source: SRC, rels: out.rels });
    }
  }

  /* ---------- fetch ---------- */

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (input, init) {
      const p = origFetch.apply(this, arguments);
      try {
        const url = typeof input === 'string' ? input : (input && input.url) || '';
        // v1.9.73：在页面真实请求上观测 bearer / Following 模板，供关系梳理解析
        // queryId + features。原 mutObserve 只定义未调用，是死代码，导致 features 传空 {}。
        if (url && /\/(i\/api\/)?graphql\/[^/]+\/(HomeTimeline|HomeLatestTimeline)(\?|$)/i.test(url)) captureHotTpl(url, (init && init.method) || (input && input.method) || 'GET', init && typeof init.body === 'string' ? init.body : '', (init && init.headers) || (input && input.headers));
        if (url) captureFavoriteTweetOp(url, (init && init.method) || (input && input.method) || 'GET', init && typeof init.body === 'string' ? init.body : '');
        if (url && worth(url)) {
          mutObserve(url, (init && init.headers) || (input && input.headers));
          // v1.9.202：对齐 XGuru——记住本页自己发出的 HomeTimeline 只读查询，
          // 供「热点」每 15 分钟主动重放（不刷时间线也有热帖）。headers 只在内存，不落盘。
          captureHotTpl(url, (init && init.method) || (input && input.method) || 'GET',
            init && typeof init.body === 'string' ? init.body : '',
            (init && init.headers) || (input && input.headers));
          // Request 对象发 POST 时 body 不在 init 里：克隆读取后补模板
          if (input && typeof input.clone === 'function' && !(init && typeof init.body === 'string')) {
            try { input.clone().text().then((bt) => { if (bt) captureHotTpl(url, input.method || 'POST', bt, input.headers); }).catch(() => {}); } catch (e) {}
          }
        }
        // v1.9.70：关系梳理与时间线抓取彻底解耦——不在此处观测、不抓时间线请求，
        // bearer / queryId 全部在用户点「开始检测」后由 mutScan 自主发现。
        if (isNotifRest(url)) {
          p.then((res) => { try { res.clone().text().then((t) => { try { captureNotificationEvents(t, url); } catch (e) {} }).catch(() => {}); } catch (e) {} }).catch(() => {});
        }
        if (worth(url)) {
          p.then((res) => {
            try {
              // 读文本再判定，比直接 clone().json() 更耐操，也不会因非 JSON 抛错
              res.clone().text().then((t) => {
                handleText(t, url);
                // v1.9.73：滚动兜底激活时，被动收集页面自己翻页加载的列表用户
                if (mutScrollState.active && /\/(Following|Followers)(?:\?|$)/i.test(url)) {
                  try { mutScrollCollect(JSON.parse(t)); } catch (e) {}
                }
              }).catch(() => {});
            } catch (e) {
              /* ignore */
            }
          }).catch(() => {});
        }
      } catch (e) {
        /* ignore */
      }
      return p;
    };
  }

  /* ---------- XMLHttpRequest ---------- */

  const XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const origOpen = XHR.prototype.open;
    const origSend = XHR.prototype.send;

    XHR.prototype.open = function (method, url) {
      try {
        this.__xamUrl = url;
        this.__xamMethod = method;
        this.__xamHeaders = {};
        // v1.9.73：XHR 路径也观测 Following 模板（部分 X 版本走 XHR）
        if (url && worth(url)) mutObserve(String(url), null);
      } catch (e) {
        /* ignore */
      }
      return origOpen.apply(this, arguments);
    };

    const origSetHeader = XHR.prototype.setRequestHeader;
    if (typeof origSetHeader === 'function') {
      XHR.prototype.setRequestHeader = function (name, value) {
        try {
          if (this.__xamHeaders) this.__xamHeaders[name] = value;
          // 商店版 net-tap.js:721-724：XHR setRequestHeader 见
          // authorization 即缓存（咱们加 worth host 门，只认 X 自家请求）
          if (String(name || '').toLowerCase() === 'authorization' && value && worth(this.__xamUrl)) {
            mutAuth({ authorization: value });
          }
        } catch (e) {}
        return origSetHeader.apply(this, arguments);
      };
    }

    XHR.prototype.send = function (body) {
      try {
        if (this.__xamUrl) captureFavoriteTweetOp(String(this.__xamUrl), this.__xamMethod || 'GET', typeof body === 'string' ? body : '');
        if (this.__xamUrl && worth(this.__xamUrl)) {
          captureHotTpl(String(this.__xamUrl), this.__xamMethod || 'GET', typeof body === 'string' ? body : '', this.__xamHeaders);
        }
        if (isNotifRest(this.__xamUrl)) {
          this.addEventListener('load', (ev) => {
            if (ev && ev.isTrusted === false) return;
            try { captureNotificationEvents(this.responseText || '', this.__xamUrl); } catch (e) {}
          });
        }
        if (worth(this.__xamUrl)) {
          this.addEventListener('load', (ev) => {
            if (ev && ev.isTrusted === false) return; // 合成 load 不喂空/重复响应（MAIN 世界页面可对自家 XHR 派发；原版 net-tap.js:662 同挂 load，真实 load 为 trusted，同 gallery load 自守口径）
            try {
              handleText(this.responseText || '', this.__xamUrl);
            } catch (e) {
              /* ignore */
            }
          });
        }
      } catch (e) {
        /* ignore */
      }
      return origSend.apply(this, arguments);
    };
  }

  /* ---------- 编辑器清空：MAIN world 专属通道 ----------
   * 隔离世界（content.js）读不到页面 JS 挂在 DOM 上的 expando（__lexicalEditor），
   * 而 X 的受控编辑器对「外部派发的 beforeinput / 设置的 DOM 选区」一律不采纳，
   * 于是「换一个」时旧草稿清不掉。这里由页面上下文代劳：直接调用编辑器框架
   * 自己的 API 清空，state 与 DOM 由框架同步，不会出现只读卡死或内容叠加。
   * content.js 会先在目标编辑框上打 data-xam-clear-target="1"，收到回执后再
   * 自行校验 DOM 是否真的空了 —— 只有真的空了才允许粘贴新草稿。
   */
  const ED_REQ = '__XAM_EDITOR_REQ__';
  const ED_RES = '__XAM_EDITOR_RES__';

  function lexicalEditorOf(el) {
    try {
      const cand = [];
      let n = el;
      for (let i = 0; i < 8 && n; i++) { cand.push(n); n = n.parentElement; }
      const roots = document.querySelectorAll('[contenteditable="true"]');
      for (let i = 0; i < roots.length; i++) {
        if (roots[i] === el || roots[i].contains(el)) cand.push(roots[i]);
      }
      for (let i = 0; i < cand.length; i++) {
        const ed = cand[i] && cand[i].__lexicalEditor;
        if (ed && typeof ed.update === 'function' && typeof ed.getEditorState === 'function') return ed;
      }
    } catch (e) { /* ignore */ }
    return null;
  }

  function clearWithLexical(el) {
    const editor = lexicalEditorOf(el);
    if (!editor) return false;
    const st = editor.getEditorState();
    const map = st && (st._nodeMap || (st._nodes && st._nodes._nodeMap));
    if (!map || typeof map.get !== 'function' || !map.get('root')) return false;
    editor.update(() => {
      const liveState = editor.getEditorState();
      const liveMap = liveState && (liveState._nodeMap || (liveState._nodes && liveState._nodes._nodeMap));
      const root = liveMap && liveMap.get('root');
      if (!root) return;
      let touched = false;
      // 优先逐块清空：保留段落结构，光标/选区仍然有效，随后的 paste 才有落点
      if (typeof root.getChildren === 'function') {
        const kids = root.getChildren().slice();
        for (let i = 0; i < kids.length; i++) {
          const k = kids[i];
          try {
            // v1.9.107：只保留第一个（即将清空的）段落，其余整块删除。
            // 逐块 clear() 只清文字、节点仍在，随后粘贴会落在空段落之后，
            // 表现为「撤销后光标突然下移几行」；中译英等替换场景同样受影响。
            if (i > 0 && typeof k.remove === 'function') { k.remove(); touched = true; continue; }
            if (typeof k.clear === 'function') { k.clear(); touched = true; }
            else if (typeof k.setTextContent === 'function') { k.setTextContent(''); touched = true; }
          } catch (e) { /* ignore */ }
        }
      }
      if (!touched && typeof root.clear === 'function') root.clear();
    }, { discrete: true });
    return true;
  }

  /* ---------- 粘贴保留排版（v1.9.46） ----------
   * X 的发布框是 Lexical 受控编辑器：纯文本里的 \n 直接塞进 TextNode 不会渲染成新行，
   * 长文复制后再粘贴就被压成一坨。标准 Lexical paste 会优先解析 text/html 的块级节点，
   * 于是在 capture 阶段补一份「逐行 <div>」的 HTML，再重派发一次 paste。
   * 触发条件严格收窄（见 paste-format.js 的 shouldFix），原 text/plain 原样保留；
   * 若重派发后 X 没插入任何内容，再补派一次纯文本 paste —— 宁可没修好，也不能
   * 一个字都粘不进去（不比不装扩展时更糟）。设置页可一键关闭。
   */
  const PF_CFG = '__XAM_PASTE_CFG__';
  let pasteKeepFormat = true;      // 默认开：配置桥消息即使没送到，功能也照常工作

  function redispatchPaste(target, plain, html) {
    const dt = new DataTransfer();
    dt.setData('text/plain', plain);
    if (html) dt.setData('text/html', html);
    const ev = new ClipboardEvent('paste', {
      clipboardData: dt, bubbles: true, cancelable: true, composed: true
    });
    try { Object.defineProperty(ev, '__xamPasteFixed', { value: true }); }
    catch (err) { ev.__xamPasteFixed = true; }
    target.dispatchEvent(ev);
  }

  function composerRootOf(target) {
    try {
      // v1.9.134：文章编辑页永不接管。这里的 paste 是文章导入的富文本注入
      // （标题/加粗/列表），接管重建会把格式剥成纯文本 div；本功能只服务发帖框。
      const path = (typeof location !== 'undefined' && location.pathname) || '';
      if (/^\/(compose\/articles|articles)(\/|$)/.test(path)) return null;
      const r = target && target.closest ? target.closest('[contenteditable="true"]') : null;
      if (!r || r.isContentEditable !== true) return null;
      const role = r.getAttribute('role') || '';
      const tid = r.getAttribute('data-testid') || '';
      // 只认 X 的发帖 / 回复框；搜索框、备注输入框等一律不碰
      if (role !== 'textbox' && !/^tweetTextarea_/.test(tid)) return null;
      return r;
    } catch (e) { return null; }
  }

  document.addEventListener('paste', (e) => {
    if (e.isTrusted === false) return; // 商店版 main.js:7690 写动作只认真实事件：合成 paste 不注入草稿（自家重派发带 __xamPasteFixed 且不经此守卫的真实粘贴才接管）
    const PF = window.XAM && window.XAM.PasteFormat;
    if (!PF) return;
    const cd = e.clipboardData;
    const rootEl = composerRootOf(e.target);
    let types = [], plain = '', html = '', files = 0;
    try {
      types = cd && cd.types ? Array.prototype.slice.call(cd.types) : [];
      plain = cd ? (cd.getData('text/plain') || '') : '';
      html = cd ? (cd.getData('text/html') || '') : '';
      files = cd && cd.files ? cd.files.length : 0;
    } catch (err) { return; }
    if (!PF.shouldFix({
      enabled: pasteKeepFormat,
      fixed: !!e.__xamPasteFixed,
      defaultPrevented: e.defaultPrevented,
      isComposer: !!rootEl,
      types: types, files: files, plain: plain, html: html
    })) return;

    const target = e.target;
    const before = rootEl.innerText || '';
    try { e.preventDefault(); e.stopImmediatePropagation(); } catch (err) { return; }
    redispatchPaste(target, plain, PF.toHtml(plain));

    // 兜底：X 前端若不消费合成事件（例如未来改了 isTrusted 校验），编辑器内容不会变，
    // 此时补派一次「只有纯文本」的 paste，行为退回未装扩展时，不留空白。
    setTimeout(() => {
      try {
        if (!rootEl.isConnected) return;
        if ((rootEl.innerText || '') !== before) return;
        redispatchPaste(target, plain, '');
      } catch (err) { /* ignore */ }
    }, 300);
  }, true);

  /* v1.9.111：编辑器/粘贴配置通道同样加会话口令（与关系梳理同机制）：
   * content.js 在 document_start 即生成随机 nonce 并经 PF_CFG 的 armcfg 消息注册
   * （first-arm-wins），配置变更与 clear 命令都必须带同一 nonce。旧版任何页面脚本
   * 都能伪造 clear 清空用户草稿、或静默关掉粘贴排版。 */
  let edNonce = '';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (d && d.source === PF_CFG) {
      if (!edNonce && typeof d.nonce === 'string' && d.nonce) edNonce = d.nonce;
      if (edNonce && d.nonce === edNonce && typeof d.enabled === 'boolean') pasteKeepFormat = d.enabled;
      return;
    }
    if (!d || d.source !== ED_REQ || d.type !== 'clear') return;
    if (!edNonce || d.nonce !== edNonce) return;
    let ok = false, err = '';
    try {
      const el = document.querySelector('[data-xam-clear-target="1"]');
      if (!el) throw new Error('target not found');
      ok = clearWithLexical(el);
      if (!ok) err = 'no lexical editor on target';
    } catch (e) {
      err = String((e && e.message) || e);
    }
    post({ source: ED_RES, reqId: d.reqId, ok: ok, err: err });
  });

  /* ==================== 关系梳理：MAIN world 主动通道（v1.9.69） ====================
   * 「谁取关了我 / 互关检测」必须遍历自己的 Following 列表，X 的懒加载无法靠被动
   * 截获覆盖全部，因此这里提供一条**仅在用户点「开始检测」后才激活**的主动通道。
   * 与被动统计严格隔离：
   *   · 默认不请求——只有收到 ISOLATED 的 REQ 消息才发；
   *   · 只 GET X 自己的 GraphQL Following（翻页）+ 取关接口，均同源带登录态；
   *   · queryId 从 X 自己的脚本里发现（改用页面真实请求里的），失效自动重找；
   *   · 429 按 x-rate-limit-reset 退避，支持随时停止，20s 单请求超时。
   * 响应只回传规整后的用户字段给 ISOLATED，不碰任何 DOM、不写存储。
   */
  const MUT_REQ = '__XAM_MUTUAL_REQ__';
  const MUT_RES = '__XAM_MUTUAL_RES__';
  // v1.9.88：X 在 2026-11 把网页前端从 client-web（webpack）换成了 x-web（Vite，
  // abs.twimg.com/x-web/x-web/assets/*.js）。旧的「发现编号」只扫 document.scripts 里
  // src 含 client-web 的文件，换前端后一个都扫不到 —— 自动发现彻底失效，
  // 只能用写死的兜底编号硬撞。而 Followers 的编号早已轮换，返回 404，
  // 粉丝列表恒为 0，「我未回关」「曾互关」也就永远是 0。
  // 现在每个接口存一组候选编号：真实请求 > 资源计时 > 本地缓存 > 候选表 > 脚本扫描，
  // 404 时自动换下一个候选，不再依赖某一个「永远正确」的写死值。
  const MUT_QID_LIST = {
    Followers: ['QgDRdL1wGs4vS0mZ0qKHkA', 'V8K8fRd84bW0k26Zl2nW2w'],
    Following: ['QPaR5ONQTW_KyiEXQCHP4g', 'ath0FIohYC_c3Hj3SsxoCg'],
    UserTweets: ['7_KBXBpG0zBPRN6UCIV0-w', 'E3opETHurmVJflFsUBVuUQ'],
    // v1.9.82：UserTweetsAndReplies 换得最勤，但漏了它整轮深度检测就没互动数据；
    // 有候选就先试，失败由上层降级到 UserTweets（只拿最后发推时间），不再白撞。
    UserTweetsAndReplies: ['bnsYxFljT6y98rFwiGr3fw']
  };
  // 兼容旧调用点：取候选表第一个作为兜底
  const MUT_QID_FALLBACK = {
    Following: MUT_QID_LIST.Following[0],
    Followers: MUT_QID_LIST.Followers[0],
    UserTweets: MUT_QID_LIST.UserTweets[0],
    UserTweetsAndReplies: MUT_QID_LIST.UserTweetsAndReplies[0]
  };
  // 上一版写死编号仍保留在候选表里：清单偶尔滞后，旧编号有时还能用
  const mutQidNext = (op, cur) => {
    const list = MUT_QID_LIST[op] || [];
    const i = list.indexOf(cur);
    const rest = i >= 0 ? list.slice(i + 1) : list.filter((q) => q && q !== cur);
    return rest[0] || '';
  };
  const MUT_FALLBACK_BEARER =
    'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  let mutBearer = null, mutTpl = null, mutFolTpl = null, mutFanTpl = null, mutTwTpl = null, mutRepTpl = null, mutUserTpl = null;
  let mutQid = null, mutRateUntil = 0;
  let mutStop = false, mutScanning = false, mutScanStart = 0;
  // v1.9.82：UserTweetsAndReplies（含回复的时间线）是否可用。0 未探测 / 1 可用 / -1 不可用。
  // 不可用时整轮降级到 UserTweets，只算「多久没更新」，不再逐个账号白撞 400。
  let mutRepState = 0;
  // v1.9.73：滚动兜底（仅快速模式失败且正好在列表页时启用，不改前台 UI）
  let mutScrollState = { active: false, op: '', all: {}, seq: 0 };
  // v1.9.89：温和模式。默认关；开启后只放慢请求节奏，不减少读取范围。
  // 撞 429 本身不会封号，但检测会断在半路，所以给一个「宁可慢点也别撞」的选项。
  let mutGentle = false;
  const mutGapList = () => (mutGentle ? 800 : 300);   // 列表翻页间隔
  const mutGapDeep = () => (mutGentle ? 600 : 300);   // 深检逐号间隔

  // 响应回显 nonce（我方安全加固，原版无此机制）：mutual.js 验章后才落盘，
  // 页面脚本盲伪造 scanDone/deepDone/unfollowResult 不能毒化本地关系数据。
  // mutNonce 由下方命令监听 arm 注册（first-arm-wins），声明提前避 TDZ；
  // 响应只在验过 nonce 的命令之后产生，盖章时必已注册。
  let mutNonce = '';
  const mutPost = (data) => { try { window.postMessage(Object.assign({ source: MUT_RES }, data, { nonce: mutNonce }), location.origin); } catch (e) {} };
  const mutCookie = (k) => {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + k + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : '';
  };
  const mutSleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function mutNap(ms) {
    const end = Date.now() + ms;
    while (!mutStop && Date.now() < end) await mutSleep(Math.min(100, end - Date.now()));
  }
  // 带超时的文本抓取：下载页面脚本找回 queryId 用，绝不能无限挂住
  async function mutFetchText(url, ms) {
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, Math.max(800, ms || 6000));
    try {
      const res = await origFetch(url, { credentials: 'omit', signal: ac && ac.signal });
      if (!res || !res.ok) return '';
      return await res.text();
    } catch (e) { return ''; } finally { clearTimeout(timer); }
  }
  function mutAuth(h) {
    if (!h) return;
    let v = null;
    try {
      if (typeof Headers !== 'undefined' && h instanceof Headers) v = h.get('authorization');
      else if (Array.isArray(h)) {
        const f = h.find((p) => String(p[0]).toLowerCase() === 'authorization');
        v = f && f[1];
      } else for (const k in h) if (String(k).toLowerCase() === 'authorization') v = h[k];
    } catch (e) {}
    if (v && /^Bearer /i.test(v)) mutBearer = v;
  }
  // 复用最外层 fetch 劫持的同一观测点，记录 Following / Followers 请求模板（queryId + features）
  function mutObserve(reqUrl, init) {
    try {
      // fetch 调用方传的是 headers 本体（init.headers/input.headers），
      // 此前这里再取 .headers 恒 undefined，mutAuth 从未触发、永远走
      // MUT_FALLBACK_BEARER。商店版 net-tap.js:531-532 直接
      // captureAuthFromHeaders(input.headers / init.headers)。
      mutAuth(init && init.headers ? init.headers : init);
      if (!reqUrl) return;
      const u = String(reqUrl);
      if (/\/(graphql\/[^/?]+)\/(Following|Followers)(?:\?|$)/i.test(u)) {
        // v1.9.88：两份模板必须分开存。原来都塞进 mutFolTpl，Followers 有时会拿到
        // Following 的 URL，正则匹配不到 Followers，等于没有模板。
        if (/\/Followers(?:\?|$)/i.test(u)) mutFanTpl = u; else mutTpl = u;
        mutFolTpl = u; // 兼容：只当「最近一次列表请求」用
      }
      // v1.9.81：用户打开过任意个人主页就会产生 UserTweets 请求，模板里带真实
      // features —— 深度检测优先用它，省掉一份过期的内置 features。
      // v1.9.82：点过主页「回复」标签会产生 UserTweetsAndReplies，单独记模板；
      // 它的编号与 UserTweets 不同，混用必然 400。
      if (/\/graphql\/[^/?]+\/UserByScreenName(?:\?|$)/i.test(u)) mutUserTpl = u;
      // x-web Relay 模板按 op 留存（对齐 XGuru 0.1.24 net-tap templates）：
      // 通知双路与变量合并都靠它；只存 URL，headers 走 mutHeaders()
      const relayOp = (u.match(/\/graphql\/[^/?]+\/(NotificationsTimeline|TweetDetail|TweetResultByRestId|UserOriginalsTimeline)(?:\?|$)/i) || [])[1];
      if (relayOp) xamRelayTpls[relayOp] = u;
      const aboutM = u.match(/\/graphql\/([^/?]+)\/AboutAccountQuery(?:\?|$)/i); if (aboutM) capturedAboutQueryId = aboutM[1];
      if (/\/graphql\/[^/?]+\/UserTweetsAndReplies(?:\?|$)/i.test(u)) mutRepTpl = u;
      else if (/\/graphql\/[^/?]+\/UserTweets(?:\?|$)/i.test(u)) mutTwTpl = u;
    } catch (e) {}
  }

  /* ===== x-web Relay 适配（照搬 XGuru 0.1.24 src/page/net-tap.js）=====
   * Relay 模板 variables 带 __relay_internal__pv__* 开关，整包替换会 400；
   * 合并口径：保留模板全部 PV，只覆盖目标字段。非 Relay 模板返回 incoming。 */
  const xamRelayTpls = {};
  /* 一键点赞 FavoriteTweet 模板捕获（照搬 XGuru 商店版 0.1.26 src/page/net-tap.js
   * capturedFavoriteTweet）：只记 queryId/origin/prefix/isRelay，不存 body/headers。 */
  let capturedFavoriteTweet = null;
  function captureFavoriteTweetOp(url, method, body) {
    try {
      if (String(method || '').toUpperCase() !== 'POST' || typeof body !== 'string') return;
      // 商店版 net-tap.js:627 模板捕获先 parseXUrl host 门：无此门时第三方
      // POST 假 FavoriteTweet 可毒化 origin，一键点赞会把 mutHeaders
      // （authorization + x-csrf-token）发去第三方 origin。
      const u = parseXUrl(url);
      if (!u) return;
      const qm = /\/graphql\/([^/]+)\/FavoriteTweet(?:\?|$)/i.exec(u.pathname);
      if (!qm) return;
      const bodyObj = JSON.parse(body);
      const vars = bodyObj && bodyObj.variables && typeof bodyObj.variables === 'object' ? bodyObj.variables : null;
      const isRelay = u.hostname === 'api.x.com' || Boolean(vars && Object.hasOwn(vars, 'tweetId'));
      capturedFavoriteTweet = {
        queryId: qm[1],
        origin: u.origin,
        prefix: u.pathname.startsWith('/i/api/') ? '/i/api/graphql' : '/graphql',
        isRelay,
      };
    } catch (e) { /* 忽略模板解析失败（原版口径） */ }
  }
  // 原版 findResourceOp 的咱们等效：资源计时里捞已发生的 FavoriteTweet 请求
  // （原版另有 findWebpackOp，x-web 已无 webpack，见上方 Relay 适配注，降级省略）。
  function findResourceFavoriteTweetOp() {
    try {
      const es = (typeof performance !== 'undefined' && performance.getEntriesByType)
        ? performance.getEntriesByType('resource') : [];
      for (let i = es.length - 1; i >= 0; i--) {
        const name = es[i] && es[i].name;
        if (!name || String(name).indexOf('/FavoriteTweet') < 0) continue;
        const u = parseXUrl(name); // 同上 host 门（net-tap.js:137-148）
        if (!u) continue;
        const qm = /\/graphql\/([^/]+)\/FavoriteTweet(?:\?|$)/i.exec(u.pathname);
        if (!qm) continue;
        return {
          queryId: qm[1],
          origin: u.origin,
          prefix: u.pathname.startsWith('/i/api/') ? '/i/api/graphql' : '/graphql',
          isRelay: u.hostname === 'api.x.com',
        };
      }
    } catch (e) {}
    return null;
  }
  function mergeTemplateVariables(opName, templateUrl, variables) {
    const incoming = variables && typeof variables === 'object' ? variables : {};
    const fallback = JSON.stringify(incoming);
    let tpl = templateUrl;
    if (typeof tpl === 'string') { try { tpl = new URL(tpl, location.origin); } catch (e) { return fallback; } }
    if (!tpl || !tpl.searchParams) return fallback;
    const rawVars = tpl.searchParams.get('variables');
    if (!rawVars) return fallback;
    let existing;
    try { existing = JSON.parse(rawVars); } catch (e) { return fallback; }
    if (!existing || typeof existing !== 'object' || Array.isArray(existing)) return fallback;
    const isRelay = tpl.hostname === 'api.x.com' ||
      Object.keys(existing).some((k) => k.startsWith('__relay_internal__pv__'));
    if (!isRelay) return fallback;
    const merged = Object.assign({}, existing);
    if (opName === 'TweetDetail') {
      if (incoming.focalTweetId != null) merged.focalTweetId = String(incoming.focalTweetId);
      if ('cursor' in merged || incoming.cursor) merged.cursor = incoming.cursor ? String(incoming.cursor) : null;
    } else if (opName === 'TweetResultByRestId') {
      const tid = String(incoming.restId || incoming.tweetId || '');
      if ('restId' in merged) merged.restId = tid;
      else if (tid) merged.tweetId = tid;
    } else if (opName === 'NotificationsTimeline') {
      const ttype = String(incoming.timelineType || incoming.timeline_type || 'Mentions');
      if ('timelineType' in merged) merged.timelineType = ttype;
      else merged.timeline_type = ttype;
      if ('count' in merged || incoming.count != null) merged.count = Number(incoming.count || merged.count || 40);
      if ('cursor' in merged) merged.cursor = incoming.cursor ? String(incoming.cursor) : null;
    } else if (opName === 'UserByScreenName') {
      const sn = String(incoming.screenName || incoming.screen_name || '');
      if ('screenName' in merged) merged.screenName = sn;
      else if (sn) merged.screen_name = sn;
    } else if (opName === 'UserOriginalsTimeline' || opName === 'UserTweets') {
      const sn = String(incoming.screenName || incoming.screen_name || '');
      if ('screenName' in merged && sn) merged.screenName = sn;
      if ('userId' in merged && incoming.userId != null) merged.userId = String(incoming.userId);
      if ('count' in merged || incoming.count != null) merged.count = Number(incoming.count || merged.count || 30);
      if ('cursor' in merged || incoming.cursor) merged.cursor = incoming.cursor ? String(incoming.cursor) : null;
    } else {
      Object.assign(merged, incoming);
    }
    return JSON.stringify(merged);
  }
  window.__xamMergeGqlVars = mergeTemplateVariables;
  // 模板重放 URL：Relay 走合并；非 Relay 在模板变量上覆盖 incoming（保留
  // withSafetyModeUserFields 等模板字段，不整包丢弃）
  function xamReplayUrl(opName, tplUrl, variables) {
    try {
      let u = new URL(String(tplUrl), location.origin);
      // 出口 host 兜底：模板 origin 非 X 自家时剥到本页 origin 只保留路径，
      // 重放携带的 ct0+authorization 绝不发往第三方 origin。
      if (!parseXUrl(u.toString())) u = new URL(u.pathname + u.search, location.origin);
      const raw = u.searchParams.get('variables');
      let existing = null;
      try { existing = raw ? JSON.parse(raw) : null; } catch (e) {}
      const isRelay = u.hostname === 'api.x.com' ||
        (existing && Object.keys(existing).some((k) => k.startsWith('__relay_internal__pv__')));
      if (isRelay) u.searchParams.set('variables', mergeTemplateVariables(opName, u, variables));
      else if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
        u.searchParams.set('variables', JSON.stringify(Object.assign({}, existing, variables)));
      } else u.searchParams.set('variables', JSON.stringify(variables || {}));
      return u.toString();
    } catch (e) { return String(tplUrl); }
  }
  // userResultByScreenName 兼容（照搬 XGuru 0.1.24 net-tap 四路径 + camelCase）
  function xamUserResult(json) {
    const d = json && json.data;
    if (!d) return null;
    const r = (d.user && d.user.result) ||
      (d.userResultByScreenName && d.userResultByScreenName.result) ||
      (d.user_result_by_screen_name && d.user_result_by_screen_name.result) ||
      (d.userResults && d.userResults.result) || null;
    if (!r) return null;
    const rr = r.__typename === 'UserWithVisibilityResults' && r.user ? r.user : r;
    const legacy = rr.legacy || {};
    const core = rr.core || {};
    const rel = rr.relationship_counts || rr.relationshipCounts || {};
    return {
      raw: rr,
      userId: String(rr.rest_id || rr.restId || rr.id || ''),
      handle: String(legacy.screen_name || legacy.screenName || core.screen_name || core.screenName || ''),
      name: String(legacy.name || core.name || ''),
      avatar: String(legacy.profile_image_url_https || legacy.profileImageUrlHttps || legacy.profile_image_url || (rr.avatar && rr.avatar.image_url) || ''),
      followers: (legacy.followers_count != null ? legacy.followers_count
        : legacy.followersCount != null ? legacy.followersCount
        : rel.followers != null ? rel.followers : null),
      protected: !!(legacy.protected ?? rr.protected),
    };
  }
  window.__xamUserResult = xamUserResult;
  // 通知硬编码兜底（照搬 XGuru 0.1.24 net-tap XWEB_NOTIF_*，数值原样）
  const XWEB_NOTIF_FALLBACK_QID = 'a0mvFySD3-SneXZm-1XSFw'; // 0.1.29 net-tap 轮换值
  const XWEB_FAVORITE_TWEET_FALLBACK_QID = 'gWHQmsY1Atd_XuOoMR2v5A'; // 0.1.26 net-tap 原值
  const XWEB_TWEET_DETAIL_FALLBACK_QID = 'qx-zOZjx07o3yoUc4X90tQ'; // 0.1.29 net-tap 轮换值
  const XWEB_NOTIF_RELAY_PV = {
    __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true,
    __relay_internal__pv__xclientsfeaturestweetcomponentssupplementaryframeenabledrelayprovider: false,
    __relay_internal__pv__replydownvoteenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentspostctapostctafetchenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentsgrokanalyzepostrelayprovider: true,
    __relay_internal__pv__xclientsfeaturestranslationgroktranslatedpostenabledrelayprovider: true,
    __relay_internal__pv__xclientsfeaturestranslationnoteautotranslationenabledrelayprovider: true,
    __relay_internal__pv__brandpartnerlabelenabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetcomponentsmediavideochaptersfetchenabledrelayprovider: false,
    __relay_internal__pv__composerv2enabledrelayprovider: false,
    __relay_internal__pv__xclientsfeaturestweetliveeventpostcontextliveeventpostcontextenabledrelayprovider: true,
    __relay_internal__pv__xclientsfeaturestweetsportspostcontextenabledrelayprovider: true,
    __relay_internal__pv__timelineuserbioautotranslationrelayprovider: true,
  };
  /* 0.1.26 net-tap 把通知兜底的 Relay 判定/PV 合并抽成 buildXWebRelayVars，
   * FavoriteTweet 兜底共用；咱们照此重构（模板值兼容字符串 URL 与 {url}）。 */
  function buildXWebRelayVars(baseVars, templates) {
    const tplMap = templates && typeof templates === 'object' ? templates : {};
    const tplUrlOf = (t) => (typeof t === 'string' ? t : t && t.url) || '';
    const hasRelayTpl = Object.values(tplMap).some((t) => {
      const url = tplUrlOf(t); if (!url) return false;
      try { return new URL(String(url)).hostname === 'api.x.com'; } catch (_) { return false; }
    });
    const hasPerfRelay = typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function'
      && performance.getEntriesByType('resource').some((e) => typeof (e && e.name) === 'string' && e.name.includes('api.x.com/graphql/'));
    const isXWeb = Boolean((typeof window !== 'undefined' && window.__INITIAL_DATA__) || hasRelayTpl || hasPerfRelay);
    if (!isXWeb) return null;
    const vars = Object.assign({}, baseVars, XWEB_NOTIF_RELAY_PV);
    for (const t of Object.values(tplMap)) {
      const url = tplUrlOf(t); if (!url) continue;
      try {
        const rawVars = new URL(String(url)).searchParams.get('variables');
        const parsed = rawVars ? JSON.parse(rawVars) : null;
        if (parsed && typeof parsed === 'object') {
          for (const k of Object.keys(parsed)) {
            if (k.startsWith('__relay_internal__pv__') && typeof parsed[k] === 'boolean') vars[k] = parsed[k];
          }
        }
      } catch (_) {}
    }
    return vars;
  }
  function buildXWebNotifFallbackSpec(reqType, templates) {
    const vars = buildXWebRelayVars({ timelineType: reqType, count: 20, cursor: null }, templates);
    if (!vars) return null;
    return {
      url: 'https://api.x.com/graphql/' + XWEB_NOTIF_FALLBACK_QID + '/NotificationsTimeline?variables=' + encodeURIComponent(JSON.stringify(vars)),
      headers: {},
    };
  }
  window.__xamNotifFallbackSpec = buildXWebNotifFallbackSpec;
  // TweetDetail 硬编码兜底（照搬 XGuru 0.1.26 net-tap
  // buildXWebTweetDetailFallbackSpec，变量口径原样；无模板且 x-web 时用）
  function buildXWebTweetDetailFallbackSpec(tweetId, cursor, templates) {
    const tid = String(tweetId || '').trim();
    if (!tid) return null;
    const vars = buildXWebRelayVars({
      cursor: cursor ? String(cursor) : null,
      focalTweetId: tid,
      rankingMode: null,
      referrer: null,
      withFocalTweet: true,
    }, templates);
    if (!vars) return null;
    return {
      url: 'https://api.x.com/graphql/' + XWEB_TWEET_DETAIL_FALLBACK_QID + '/TweetDetail?variables=' + encodeURIComponent(JSON.stringify(vars)),
      headers: {},
    };
  }
  window.__xamTweetDetailFallbackSpec = buildXWebTweetDetailFallbackSpec;
  /* FavoriteTweet 兜底（照搬 0.1.26 net-tap buildXWebFavoriteTweetFallbackOp /
   * buildFavoriteTweetRequest 原文）：Relay 走 {tweetId, engagementRequest:null}，
   * 旧版走 {tweet_id}。 */
  function buildXWebFavoriteTweetFallbackOp(templates) {
    if (!buildXWebRelayVars({}, templates)) return null;
    return {
      queryId: XWEB_FAVORITE_TWEET_FALLBACK_QID,
      origin: 'https://api.x.com',
      prefix: '/graphql',
      isRelay: true,
    };
  }
  function buildFavoriteTweetRequest(opMeta, tweetId) {
    const isRelay = Boolean(
      opMeta.isRelay ||
      opMeta.origin === 'https://api.x.com' ||
      (opMeta.prefix === '/graphql' && !opMeta.features)
    );
    const origin = opMeta.origin || (isRelay ? 'https://api.x.com' : (typeof location !== 'undefined' ? location.origin : 'https://x.com'));
    const prefix = origin + (opMeta.prefix || (isRelay ? '/graphql' : '/i/api/graphql'));
    const url = `${prefix}/${opMeta.queryId}/FavoriteTweet`;
    const tid = String(tweetId || '').trim();
    if (isRelay) {
      return {
        url,
        payload: {
          queryId: opMeta.queryId,
          variables: { tweetId: tid, engagementRequest: null },
        },
        isRelay: true,
      };
    }
    return {
      url,
      payload: {
        variables: { tweet_id: tid },
        queryId: opMeta.queryId,
      },
      isRelay: false,
    };
  }
  window.__xamFavoriteTweetRequest = buildFavoriteTweetRequest;

  // 从任意真实请求 URL 里取 features（拿不到返回 null）
  function mutTplFeatures(tpl) {
    if (!tpl) return null;
    try {
      const f = new URL(tpl, location.origin).searchParams.get('features');
      if (!f) return null;
      const o = JSON.parse(f);
      return (o && typeof o === 'object' && Object.keys(o).length) ? o : null;
    } catch (e) { return null; }
  }
  // v1.9.88：内置一份 X 现行完整的列表 features（42 项，2026-11 抓包值）。
  // 原来是 4 项极简集，X 新增必需字段后必 400；完整集即使多传几个也无害。
  const MUT_LIST_FEATURES = {
    rweb_video_screen_enabled: false, rweb_cashtags_enabled: true,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: true, rweb_tipjar_consumption_enabled: false,
    verified_phone_label_enabled: false, creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true, premium_content_api_read_enabled: false,
    communities_web_enable_tweet_community_results_fetch: true,
    c9s_tweet_anatomy_moderator_badge_enabled: true,
    responsive_web_grok_analyze_button_fetch_trends_enabled: false,
    responsive_web_grok_analyze_post_followups_enabled: true,
    rweb_cashtags_composer_attachment_enabled: true, responsive_web_jetfuel_frame: true,
    rweb_sports_post_context_enabled: true, x_elections_post_context_enabled: true,
    responsive_web_grok_share_attachment_enabled: true,
    responsive_web_grok_annotations_enabled: true, articles_preview_enabled: true,
    responsive_web_edit_tweet_api_enabled: true, graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
    view_counts_everywhere_api_enabled: true, longform_notetweets_consumption_enabled: true,
    responsive_web_twitter_article_tweet_consumption_enabled: false,
    tweet_awards_web_tipping_enabled: false, freedom_of_speech_not_reach_fetch_enabled: true,
    standardized_nudges_misinfo: true, longform_notetweets_rich_text_read_enabled: true,
    longform_notetweets_inline_media_enabled: true, responsive_web_grok_image_annotation_enabled: true,
    responsive_web_grok_community_note_auto_translation_is_enabled: false,
    responsive_web_enhance_cards_enabled: false, responsive_web_graphql_exclude_directive_enabled: true,
    tweetypie_unmention_optimization_enabled: true, responsive_web_media_download_video_enabled: false,
    responsive_web_twitter_blue_verified_badge_is_enabled: true,
    responsive_web_uc_gql_enabled: true, vibe_api_enabled: true,
    responsive_web_grok_analysis_button_from_backend: true, creator_subscriptions_quote_tweet_preview_enabled: false,
    rweb_video_timestamps_enabled: true,
    // 0.1.26 page/net-tap.js DEFAULT_GQL_FEATURES 缺项补齐（多传无害，缺必需项必 400）
    responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
    responsive_web_grok_show_grok_translated_post: true,
    tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
    hidden_profile_subscriptions_enabled: true,
    subscriptions_verification_info_is_identity_verified_enabled: true,
    subscriptions_verification_info_verified_since_enabled: true,
    highlights_tweets_tab_ui_enabled: true,
    responsive_web_twitter_article_notes_tab_enabled: true,
    subscriptions_feature_can_gift_premium: true
  };
  // 从页面真实请求模板解析 features；解析不到就用上面这份完整集，绝不传空 {}。
  function mutFeatures() {
    const fromTpl = mutTplFeatures(mutFanTpl) || mutTplFeatures(mutTpl) || mutTplFeatures(mutFolTpl);
    return fromTpl ? Object.assign({}, MUT_LIST_FEATURES, fromTpl) : Object.assign({}, MUT_LIST_FEATURES);
  }
  function mutHeaders() {
    const ct0 = mutCookie('ct0');
    const h = {
      'authorization': mutBearer || MUT_FALLBACK_BEARER,
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-active-user': 'yes',
      'x-twitter-client-language': document.documentElement.lang || 'en'
    };
    if (ct0) h['x-csrf-token'] = ct0;
    return h;
  }
  // v1.9.74：自身数字 id 直接从 X 的 twid cookie 解析（形如 u%3D1234567890），
  // 零请求、零等待。原来每次都调 UserByScreenName，而它的 queryId 需要下载
  // 多个 client-web 大 JS 才能发现——慢网下要几分钟，是「读取中」卡死的主因。
  function mutSelfId() {
    try {
      const m = document.cookie.match(/(?:^|;\s*)twid=(?:u%3D|u=)(\d+)/i);
      if (m && m[1]) return m[1];
    } catch (e) {}
    return '';
  }
  // 兜底编号：取候选表第一个（表里没有的 op 退回 Following 的安全值）
  const mutQidFallback = (op) =>
    (Object.prototype.hasOwnProperty.call(MUT_QID_FALLBACK, op)
      ? MUT_QID_FALLBACK[op] : '');
  // 某个 op 对应的「本次会话里 X 自己发的真实请求」
  const mutTplOf = (op) => (op === 'Following' ? mutTpl
    : (op === 'Followers' ? mutFanTpl
      : (op === 'UserTweetsAndReplies' ? mutRepTpl : mutTwTpl)));
  // v1.9.88：从浏览器资源计时里捞「已经发生过的」GraphQL 请求。
  // 这条路比 fetch 劫持更全：扩展是页面加载后才注入的，注入前的请求劫持不到，
  // 但资源计时里有；用户打开过粉丝页随后切到别的页面，也能捞到那次 Followers 请求。
  function mutPerfTpls() {
    const map = {};
    try {
      const es = (typeof performance !== 'undefined' && performance.getEntriesByType)
        ? performance.getEntriesByType('resource') : [];
      for (let i = 0; i < es.length; i++) {
        const n = es[i] && es[i].name;
        if (!n || String(n).indexOf('/graphql/') < 0) continue;
        if (!parseXUrl(n)) continue; // host 门：资源计时里混入的第三方同名路径不作模板
        const m = String(n).match(/\/graphql\/([^/?#]+)\/([A-Za-z][A-Za-z0-9_]*)/);
        if (m) map[m[2]] = String(n);      // 越靠后越新，直接覆盖
      }
    } catch (e) {}
    return map;
  }
  // 从 URL 里取某个 op 的编号（op 必须对得上，不能拿 Following 的编号冒充 Followers）
  function mutQidOfTpl(tpl, op) {
    if (!tpl) return '';
    const m = String(tpl).match(/\/graphql\/([^/?#]+)\/([A-Za-z][A-Za-z0-9_]*)/);
    return (m && m[2] === op) ? m[1] : '';
  }
  // v1.9.88：从打包产物里认编号。queryId 与 operationName 谁在前都认，中间允许隔 300 字符。
  // 单独抽出来是为了能被测试直接验证（X 的构建产物两种顺序都出现过）。
  function mutQidRe(op) {
    return new RegExp(
      '(?:queryId\\s*:\\s*["\']([^"\']+)["\'][\\s\\S]{0,300}?operationName\\s*:\\s*["\']' + op + '["\'])' +
      '|(?:operationName\\s*:\\s*["\']' + op + '["\'][\\s\\S]{0,300}?queryId\\s*:\\s*["\']([^"\']+)["\'])'
    );
  }
  async function mutDiscoverQidOp(op, force) {
    // v1.9.88：缓存键带版本号。X 换前端后，旧版本存下的编号已经全部失效，
    // 继续复用它们只会让每次检测都先 404 一轮。
    const key = 'xam_mut_qid_188_' + op;
    // ① 本次会话里 X 自己发过的真实请求（最可信，features 也能一起复用）
    const live = mutQidOfTpl(mutTplOf(op), op);
    if (live) { try { localStorage.setItem(key, live); } catch (e) {} return live; }
    // ② 资源计时里的历史请求（扩展注入前发生的也在这里）
    const perf = mutQidOfTpl(mutPerfTpls()[op], op);
    if (perf) { try { localStorage.setItem(key, perf); } catch (e) {} return perf; }
    if (!force) {
      if (op === 'Following' && mutQid) return mutQid;
      // ③ 上次发现成功的编号
      try { const c = localStorage.getItem(key); if (c) return c; } catch (e) {}
      // ④ 内置候选：先发请求，只有 400/404 才走重发现
      const fb = mutQidFallback(op);
      if (fb) return fb;
    }
    let found = null;
    // v1.9.76：重发现必须有时间上限，否则慢网下外观就是「卡死」。
    const deadline = Date.now() + 12000;
    try {
      const urls = [];
      const push = (u) => {
        const t = String(u || '');
        if (!t || urls.indexOf(t) >= 0) return;
        if (!/\.js(\?|$)/.test(t)) return;      // 只要脚本
        urls.push(t);
      };
      // v1.9.88：不再限定 client-web —— X 已换到 abs.twimg.com/x-web/x-web/assets/*
      Array.prototype.slice.call(document.scripts || []).forEach((s) => push(s && s.src));
      // 动态 import 的 chunk 不一定在 document.scripts 里，但一定在资源计时里
      try {
        const es = performance.getEntriesByType('resource') || [];
        for (let i = 0; i < es.length; i++) push(es[i] && es[i].name);
      } catch (e) {}
      const score = (u) => (/Followers|Following|Relations/i.test(u) ? 3
        : (/UserTweets|TweetDetail/i.test(u) ? 2
          : (/main|bundle\.|entry-client|x-web/i.test(u) ? 1 : 0)));
      const srcs = urls.sort((a, b) => score(b) - score(a)).slice(0, 10);
      if (srcs.length) {
        mutPost({ type: 'progress', count: null, note: '接口编号失效，正在重新定位（最多 12 秒）…' });
      }
      // v1.9.88：打包产物里 queryId 与 operationName 的先后顺序不固定，
      // 原来写死「queryId 在前、紧跟 operationName」，顺序一反就永远匹配不到。
      // 现在两个方向都认，允许中间隔一小段（同一对象里的其它键）。
      const near = mutQidRe(op);
      for (let i = 0; i < srcs.length && !found && !mutStop && Date.now() < deadline; i++) {
        const t = await mutFetchText(srcs[i], Math.min(6000, deadline - Date.now()));
        if (!t) continue;
        const m = t.match(near);
        if (m) found = m[1] || m[2];
      }
    } catch (e) {}
    if (found) {
      if (op === 'Following') mutQid = found;
      try { localStorage.setItem(key, found); } catch (e) {}
    }
    return found || mutQidFallback(op);
  }
  const mutDiscoverQid = (force) => mutDiscoverQidOp('Following', force);
  // 自身数字 id 的兜底：仅在 twid cookie 拿不到时用。没有真实模板/缓存就直接返回空，
  // 不再为一次反查去下载 client-web 大文件（这是 v1.9.73 之前卡几分钟的另一处来源）。
  async function mutUserIdByHandle(handle) {
    handle = String(handle || '').replace(/^@/, '').trim();
    if (!handle) return '';
    let qid = '';
    if (mutTpl) qid = (mutTpl.match(/\/graphql\/([^/?]+)\/UserByScreenName/) || [])[1] || '';
    if (!qid) qid = mutQidOfTpl(mutPerfTpls().UserByScreenName, 'UserByScreenName');
    if (!qid) { try { qid = localStorage.getItem('xam_mut_qid_188_UserByScreenName') || localStorage.getItem('xam_mut_qid_UserByScreenName') || ''; } catch (e) {} }
    if (!qid) qid = await mutDiscoverQidOp('UserByScreenName', false);
    if (!qid) return '';
    const lookup = async (queryId) => {
      if (!queryId) return '';
      const vars = { screen_name: handle, withSafetyModeUserFields: true };
      const url = location.origin + '/i/api/graphql/' + queryId + '/UserByScreenName?variables=' +
        encodeURIComponent(JSON.stringify(vars)) + '&features=' +
        encodeURIComponent(JSON.stringify(mutFeatures()));
      const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 15000); // 第十七轮 B：此前无超时，对标/关系链可永挂
      try {
        const r = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
        if (!r.ok) return '';
        const j = await r.json();
        const u = xamUserResult(j);
        const id = u && u.userId;
        return id ? String(id) : '';
      } catch (e) { return ''; } finally { clearTimeout(timer); }
    };
    let id = await lookup(qid);
    if (id) return id;
    const fresh = await mutDiscoverQidOp('UserByScreenName', true);
    if (fresh && fresh !== qid) id = await lookup(fresh);
    return id || '';
  }
  // v1.9.86：简介原文。关系列表的 legacy.description 就是简介（X 上限 160 字），
  // 里面若有链接会写成 t.co 短链，用 entities 的 display_url 还原成「域名」，否则卡片上是一串乱码短链。
  // 全程只解析已有响应，不发任何额外请求。
  function mutBio(L) {
    let s = String((L && L.description) || '');
    if (!s) return '';
    const us = (L.entities && L.entities.description && L.entities.description.urls) || [];
    for (let i = 0; i < us.length; i++) {
      const x = us[i];
      if (!x || !x.url) continue;
      let label = String(x.display_url || '');
      if (!label && x.expanded_url) {
        try { label = new URL(String(x.expanded_url)).hostname.replace(/^www\./, ''); }
        catch (e) { label = String(x.expanded_url); }
      }
      if (label) s = s.split(String(x.url)).join(label);
    }
    return s.slice(0, 400);
  }
  function mutNorm(r) {
    if (!r || typeof r !== 'object') return null;
    if (r.__typename === 'UserWithVisibilityResults' && r.user) r = r.user;
    const id = String(r.rest_id || (r.core && r.core.rest_id) || '');
    if (!id) return null;
    const C = r.core || {}, L = r.legacy || {};
    const RP = r.relationship_perspectives || {};
    const RC = r.relationship_counts || {};
    const VE = r.verification || {};
    // v1.9.93：蓝V 的位置随接口版本变——GraphQL 新结构在顶层 is_blue_verified，
    // 旧结构嵌在 verification.is_blue_verified，v1.1 列表接口也有自己的字段。
    // v1.9.94：v1.1 的用户对象里字段名是 ext_is_blue_verified（历史遗留），
    // 且新版会多一个 verified_type（"blue"/"business"/"government"）。
    // 之前只读到 is_blue_verified，粉丝列表走 v1.1 时全员 blue=false —— 用户看到
    // 粉丝页一个蓝V都没有，而关注页（走 GraphQL）正常，区别就在这条链。
    const vt = String(r.verified_type || L.verified_type || '');
    const blueRaw = r.is_blue_verified !== undefined ? r.is_blue_verified
      : r.ext_is_blue_verified !== undefined ? r.ext_is_blue_verified
        : VE.is_blue_verified !== undefined ? VE.is_blue_verified
          : L.is_blue_verified !== undefined ? L.is_blue_verified
            : L.ext_is_blue_verified !== undefined ? L.ext_is_blue_verified
              : vt ? vt === 'blue' : false;
    let fb = RP.followed_by !== undefined ? RP.followed_by : L.followed_by;
    if (fb === undefined && (r.relationship_perspectives || r.legacy)) fb = false;
    // v1.9.78：账号注册时间（新版在 core.created_at 的 ISO 串，旧版在 legacy.created_at 的
    // "Tue May 19 20:21:32 +0000 2009"）。解析成毫秒时间戳存，读不到就留 null（不猜）。
    const caStr = String(C.created_at || L.created_at || '');
    const caTs = caStr ? Date.parse(caStr) : NaN;
    // v1.9.101：受限标记随接口版本换位置——新结构在 profile_metadata.profile_interstitial_type，
    // 部分 GraphQL 响应与 v1.1 列表接口直接放在顶层 / legacy。只读第一处会让
    // 「疑似封号/受限」在走 v1.1 的粉丝列表里永远 0 命中（上游有标记也读不到）。
    const interstitial = (r.profile_metadata && r.profile_metadata.profile_interstitial_type)
      || r.profile_interstitial_type || L.profile_interstitial_type || '';
    return {
      id,
      handle: String(C.screen_name || L.screen_name || ''),
      name: String(C.name || L.name || ''),
      avatar: String((r.avatar && r.avatar.image_url) || L.profile_image_url_https || ''),
      blue: !!blueRaw,
      // v1.9.94：v1.1 可能只给 verified_type 不给 verified 布尔，那同样算认证
      verified: !!(r.verified || r.is_verified || VE.verified || L.verified || vt),
      vtype: vt,
      followers: typeof RC.followers === 'number' ? RC.followers
        : (typeof L.followers_count === 'number' ? L.followers_count : null),
      followedBy: fb === null || fb === undefined ? null : !!fb,
      interstitial: String(interstitial),
      followingCount: typeof RC.following === 'number' ? RC.following
        : (typeof L.friends_count === 'number' ? L.friends_count : null),
      // v1.9.79：发推总数（statuses_count）。注意关系列表**不返回**「最后一次发推时间」，
      // 所以「多久没更新」无法直接算；0 只能说明从未发过推。
      posts: typeof L.statuses_count === 'number' ? L.statuses_count
        : (typeof r.statuses_count === 'number' ? r.statuses_count : null),
      createdAt: isFinite(caTs) ? caTs : null,
      // v1.9.86：简介（悬停简介卡用）。旧版本扫描的数据里没有这个字段，卡片会显示「简介需重新检测后补齐」。
      bio: mutBio(L)
    };
  }
  function mutCollect(o, out, depth) {
    if (!o || typeof o !== 'object' || depth > 22) return;
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) mutCollect(o[i], out, depth + 1); return; }
    if (o.user_results && o.user_results.result) out.push(o.user_results.result);
    for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) mutCollect(o[k], out, depth + 1);
  }
  // v1.9.82：翻页游标只能取「列表底部」那个。原来按 cursorType==='Bottom' 深度优先找，
  // 响应里若同时带 TimelineAddToModule（模块内游标）或 Top 游标，会先命中错误的一个；
  // 拿错游标去翻下一页，等于原地重发，用户读到一两百条就被判「到底了」，
  // 粉丝列表只读到一小撮 —— 直接导致「我未回关对方」「曾互关」恒为 0。
  // 现在优先认 entryId 以 cursor-bottom 开头的条目（取最后一个），再退回 Bottom 游标。
  function mutCursor(o) {
    let bottom = null, any = null;
    (function walk(x, depth) {
      if (!x || typeof x !== 'object' || depth > 24) return;
      if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) walk(x[i], depth + 1); return; }
      if (x.entryId && /^cursor-bottom/i.test(x.entryId) && x.content && x.content.value) {
        bottom = x.content.value;
      }
      if (x.cursorType === 'Bottom' && x.value) any = x.value;
      for (const k in x) if (Object.prototype.hasOwnProperty.call(x, k)) walk(x[k], depth + 1);
    })(o, 0);
    return bottom || any;
  }
  const MUT_RESTRICTED = ['fake_account', 'timeout', 'suspended'];
  function mutState(u) {
    if (!u) return 'unknown';
    if (MUT_RESTRICTED.indexOf(u.interstitial) >= 0) return 'restricted';
    if (u.followingCount === 0) return 'cleared';
    return 'real';
  }
  // op: 'Following'（我关注的人）或 'Followers'（关注我的人），两者查询结构相同
  /* ===== v1.9.88 备用通道：X 的 v1.1 列表接口 =====
   * GraphQL 的编号会随 X 前端改版轮换，v1.1 的 followers/list.json / friends/list.json
   * 只用登录态 cookie，不需要任何编号 —— 本扩展的「批量取关」一直走的就是 v1.1，
   * 说明这条通道对网页登录态是可用的。作为「编号彻底失效」时的最后一道兜底。
   * 代价：单次上限 200 人，且限流更紧（15 次/15 分钟），所以只在 GraphQL 走不通时启用。
   */
  function mutNormV11(u) {
    if (!u || typeof u !== 'object') return null;
    const id = String(u.id_str || u.id || '');
    if (!id) return null;
      // v1.9.101：v1.1 的受限标记可能直接挂在用户对象上，也会被 mutNorm 从 legacy 读到；
      // 若有独立的顶层 profile_interstitial_type 则显式透传，避免漏采。
      const n = mutNorm({
        rest_id: id,
        core: { rest_id: id, screen_name: u.screen_name, name: u.name, created_at: u.created_at },
        legacy: u,
        profile_metadata: u.profile_metadata,
        profile_interstitial_type: u.profile_interstitial_type,
      is_blue_verified: (typeof u.is_blue_verified === 'boolean') ? u.is_blue_verified : undefined,
      // v1.9.94：v1.1 的认证字段有三个位置，漏一个就会「粉丝列表全员非蓝V」
      ext_is_blue_verified: (typeof u.ext_is_blue_verified === 'boolean') ? u.ext_is_blue_verified : undefined,
      verified_type: typeof u.verified_type === 'string' ? u.verified_type : undefined,
      verified: !!u.verified
    });
    if (!n) return null;
    // v1.1 的 followed_by 可能不返回；缺字段一律 null，绝不猜成 false
    n.followedBy = (typeof u.followed_by === 'boolean') ? u.followed_by : null;
    return n;
  }
  async function mutFollowPageRest(op, cursor) {
    if (Date.now() < mutRateUntil) {
      while (!mutStop && Date.now() < mutRateUntil) {
        const left = Math.ceil((mutRateUntil - Date.now()) / 1000);
        mutPost({ type: 'progress', count: null, note: '被 X 限流，还需等待 ' + left + ' 秒（可点停止）' });
        await mutNap(Math.min(5000, mutRateUntil - Date.now()));
      }
      if (mutStop) return { stop: true };
    }
    const selfId = String(window.__xamSelfId || '');
    if (!selfId || selfId === 'undefined') return { err: '未识别到当前账号，请刷新页面' };
    const path = op === 'Followers' ? '/i/api/1.1/followers/list.json' : '/i/api/1.1/friends/list.json';
    const url = location.origin + path + '?user_id=' + encodeURIComponent(selfId) +
      '&count=200&skip_status=1&include_user_entities=0&cursor=' + encodeURIComponent(cursor || '-1');
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t0 = Date.now();
    const watch = setInterval(() => { if (mutStop || Date.now() - t0 > 20000) { try { ac && ac.abort(); } catch (e) {} } }, 100);
    let res = null;
    try {
      res = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
    } catch (e) { res = null; }
    if (mutStop) { clearInterval(watch); return { stop: true }; }
    if (!res) { clearInterval(watch); return { netErr: true }; }
    if (res.status === 429) {
      clearInterval(watch);
      const reset = Number(res.headers && res.headers.get && res.headers.get('x-rate-limit-reset')) * 1000;
      mutRateUntil = reset > Date.now() ? Math.min(reset, Date.now() + 15 * 60e3) : Date.now() + 60e3;
      return { rate: true };
    }
    if (!res.ok) {
      clearInterval(watch);
      const msg = 'HTTP ' + res.status;
      // 403/404/410 说明这条通道也被关了，别再来回重试
      return { err: msg, dead: res.status === 403 || res.status === 404 || res.status === 410 };
    }
    let j = null;
    try { j = await res.json(); } catch (e) {} finally { clearInterval(watch); } // 第十七轮 B：看门狗覆盖 body，慢网/停止能真 abort
    if (mutStop) return { stop: true };
    const arr = (j && j.users) || [];
    const seen = {}, users = [];
    for (let i = 0; i < arr.length; i++) {
      const u = mutNormV11(arr[i]);
      if (u && u.id !== selfId && !seen[u.id]) { seen[u.id] = 1; u.state = mutState(u); users.push(u); }
    }
    const nc = String((j && j.next_cursor_str) || '0');
    return {
      users, cursor: (nc && nc !== '0') ? nc : '', raw: arr.length,
      diag: 'REST 原始 ' + arr.length + ' 条'
    };
  }
  async function mutFollowPage(op, qid, features, cursor) {
    if (Date.now() < mutRateUntil) {
      // v1.9.75：X 的限流重置最长可到 15 分钟，原来这里是一整段静默等待、不发任何消息，
      // 设置页就一直停在上一句「读取关注列表中…」，看起来完全像卡死。
      // 现在每 5 秒报一次剩余秒数（count 传 null，不把已读数打回 0），并能随时被停止打断。
      while (!mutStop && Date.now() < mutRateUntil) {
        const left = Math.ceil((mutRateUntil - Date.now()) / 1000);
        mutPost({
          type: 'progress', count: null,
          note: '被 X 限流，还需等待 ' + left + ' 秒' + (left > 60 ? '（可点停止）' : '')
        });
        await mutNap(Math.min(5000, mutRateUntil - Date.now()));
      }
      if (mutStop) return { stop: true };
    }
    const selfId = String(window.__xamSelfId || '');
    if (!selfId || selfId === 'undefined') return { err: '未识别到当前账号，请刷新页面' };
    // v1.9.88：X 现行列表查询的变量里多了 withGrokTranslatedBio（简介翻译），
    // 缺它部分账号会返回 400。多传一个未使用的变量对 GraphQL 无害。
    const vars = { userId: selfId, count: 100, includePromotedContent: false, withGrokTranslatedBio: true };
    if (cursor) vars.cursor = cursor;
    const url = location.origin + '/i/api/graphql/' + qid + '/' + op + '?variables=' +
      encodeURIComponent(JSON.stringify(vars)) + '&features=' + encodeURIComponent(JSON.stringify(features || {}));
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t0 = Date.now();
    const watch = setInterval(() => { if (mutStop || Date.now() - t0 > 20000) { try { ac && ac.abort(); } catch (e) {} } }, 100);
    let res = null;
    try {
      res = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
    } catch (e) {
      res = null;
    }
    if (mutStop) { clearInterval(watch); return { stop: true }; }
    if (!res) { clearInterval(watch); return { netErr: true }; }
    if (res.status === 429) {
      clearInterval(watch);
      const reset = Number(res.headers && res.headers.get && res.headers.get('x-rate-limit-reset')) * 1000;
      mutRateUntil = reset > Date.now() ? Math.min(reset, Date.now() + 15 * 60e3) : Date.now() + 60e3;
      return { rate: true };
    }
    let d = null;
    try { d = await res.json(); } catch (e) {}
    clearInterval(watch); // 第十七轮 B：看门狗覆盖 body
    if (mutStop) return { stop: true };
    if (!res.ok || !d || !d.data) {
      const msg = (d && d.errors && d.errors[0] && d.errors[0].message) || '';
      if (res.status === 400 || res.status === 404) {
        // v1.9.73：X 提示缺少必需 features（如 "Field ... cannot be null"），把字段名回报给上层补进 features 重试
        const miss = msg.match(/cannot be null:\s*([^\s.]+)/i) || msg.match(/([\w_]+)\s+cannot be null/i);
        if (miss && miss[1]) return { qidGone: true, status: res.status, msg, missing: miss[1] };
        // v1.9.88：把状态码带上去 —— 404 是「编号本身失效」，400 更可能是 features 不匹配，
        // 两者的处理顺序不同（404 先换候选编号，400 先补 features）。
        return { qidGone: true, status: res.status, msg, diag: 'HTTP ' + res.status + (msg ? ' · ' + msg.slice(0, 50) : '') };
      }
      return { err: 'HTTP ' + res.status + (msg ? ' · ' + msg.slice(0, 60) : '') };
    }
    const raw = [];
    mutCollect(d, raw, 0);
    const seen = {}, users = [];
    for (let i = 0; i < raw.length; i++) {
      const u = mutNorm(raw[i]);
      if (u && u.id !== selfId && !seen[u.id]) { seen[u.id] = 1; u.state = mutState(u); users.push(u); }
    }
    return { users, cursor: mutCursor(d), raw: raw.length, diag: 'HTTP 200 · 原始 ' + raw.length + ' 条' };
  }

  /* ===== v1.9.81 深度检测：补查「最后一条推文时间」 =====
   * 关系列表接口只给发推总数（statuses_count），不给最后发推时间，
   * 所以「超过 1 年未更新」只能对候选账号逐个查一次 UserTweets。
   * 每条请求都很小，但账号多时耗时长：必须可停止、有进度、撞限流能等。
   */
  // UserTweets 的 features 与 Following/Followers 不同且必须成套。
  // v1.9.93：换成 X 现行完整的 40 项（对齐 2026-11 的真实抓包）。原来只有 20 项、
  // 且其中几个字段已被 X 删除——缺字段会直接 400，表现就是「最后发推时间、
  // 互动次数一个都没有」。页面模板优先，这份是模板拿不到时的完整兜底。
  const MUT_TWEET_FEATURES = {
    rweb_video_screen_enabled: false,
    rweb_cashtags_enabled: true,
    profile_label_improvements_pcf_label_in_post_enabled: true,
    responsive_web_profile_redirect_enabled: true,
    rweb_tipjar_consumption_enabled: false,
    verified_phone_label_enabled: false,
    creator_subscriptions_tweet_preview_api_enabled: true,
    responsive_web_graphql_timeline_navigation_enabled: true,
    premium_content_api_read_enabled: false,
    communities_web_enable_tweet_community_results_fetch: true,
    c9s_tweet_anatomy_moderator_badge_enabled: true,
    responsive_web_grok_analyze_button_fetch_trends_enabled: false,
    responsive_web_grok_analyze_post_followups_enabled: true,
    rweb_cashtags_composer_attachment_enabled: true,
    responsive_web_jetfuel_frame: true,
    rweb_sports_post_context_enabled: true,
    responsive_web_grok_share_attachment_enabled: true,
    responsive_web_grok_annotations_enabled: true,
    articles_preview_enabled: true,
    responsive_web_edit_tweet_api_enabled: true,
    rweb_conversational_replies_downvote_enabled: false,
    graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
    view_counts_everywhere_api_enabled: true,
    longform_notetweets_consumption_enabled: true,
    responsive_web_twitter_article_tweet_consumption_enabled: true,
    content_disclosure_indicator_enabled: true,
    content_disclosure_ai_generated_indicator_enabled: true,
    responsive_web_grok_show_grok_translated_post: true,
    responsive_web_grok_analysis_button_from_backend: true,
    post_ctas_fetch_enabled: false,
    freedom_of_speech_not_reach_fetch_enabled: true,
    standardized_nudges_misinfo: true,
    tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
    longform_notetweets_rich_text_read_enabled: true,
    longform_notetweets_inline_media_enabled: false,
    responsive_web_nested_quote_preview_enabled: true,
    responsive_web_grok_image_annotation_enabled: true,
    responsive_web_grok_imagine_annotation_enabled: true,
    responsive_web_grok_community_note_auto_translation_is_enabled: true,
    responsive_web_enhance_cards_enabled: false,
    // 0.1.26 page/net-tap.js DEFAULT_GQL_FEATURES 缺项补齐
    responsive_web_graphql_exclude_directive_enabled: true,
    responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
    tweet_awards_web_tipping_enabled: false,
    creator_subscriptions_quote_tweet_preview_enabled: false,
    rweb_video_timestamps_enabled: true,
    hidden_profile_subscriptions_enabled: true,
    subscriptions_verification_info_is_identity_verified_enabled: true,
    subscriptions_verification_info_verified_since_enabled: true,
    highlights_tweets_tab_ui_enabled: true,
    responsive_web_twitter_article_notes_tab_enabled: true,
    subscriptions_feature_can_gift_premium: true
  };
  // 优先用页面真实 UserTweets 模板里的 features（打开过任意主页就有），更不容易 400
  function mutTweetFeatures(fixed) {
    const tpl = mutRepTpl || mutTwTpl;
    if (tpl) {
      try {
        const f = new URL(tpl, location.origin).searchParams.get('features');
        if (f) {
          const o = JSON.parse(f);
          if (o && typeof o === 'object' && Object.keys(o).length) return Object.assign(o, fixed || {});
        }
      } catch (e) {}
    }
    return Object.assign({}, MUT_TWEET_FEATURES, fixed || {});
  }
  // v1.9.82：只从「时间线条目」取推文（itemContent.tweet_results.result）。
  // 这样不会误把引用推文、转推原推里的 in_reply_to 当成这一层的行为；
  // 受限推文会被包一层 TweetWithVisibilityResults，剥掉再取。
  function mutTweetList(d) {
    const out = [], seen = {};
    (function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 30) return;
      if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) walk(o[i], depth + 1); return; }
      const ic = o.itemContent;
      if (ic && ic.tweet_results && ic.tweet_results.result) {
        let t = ic.tweet_results.result;
        if (t && t.__typename === 'TweetWithVisibilityResults' && t.tweet) t = t.tweet;
        const L = t && t.legacy;
        if (L && typeof L.created_at === 'string' && L.user_id_str) {
          const id = t.rest_id || L.id_str || '';
          if (!id || !seen[id]) { if (id) seen[id] = 1; out.push(t); }
        }
      }
      for (const k in o) if (Object.prototype.hasOwnProperty.call(o, k)) walk(o[k], depth + 1);
    })(d, 0);
    return out;
  }
  // 最新一条推文的时间戳（毫秒）。一条推文都没有 → 0（表示「无推文」，不是「未知」）。
  // 取「最大」而不是「第一条」：置顶推文会排在列表最前，但它不一定最新。
  function mutTweetTs(d) {
    let best = 0;
    const tws = mutTweetList(d);
    for (let i = 0; i < tws.length; i++) {
      const ts = Date.parse(tws[i].legacy.created_at);
      if (isFinite(ts) && ts > best) best = ts;
    }
    return best;
  }
  // 单个账号的「时间线统计」：最后发推时间 + 对方主动与我互动的次数/最近一次。
  // 只统计「这个账号本人发的」推文（user_id_str === userId），引用的别人的推文不算。
  // 互动判据三条任一成立：回复我、@我、提及列表里有我。三样都是 X 自己给的字段，不猜。
  function mutTweetStat(d, userId, selfId, selfHandle) {
    const uid = String(userId);
    const sid = String(selfId || '');
    const sh = String(selfHandle || '').toLowerCase();
    let ts = 0, inN = 0, inLast = 0;
    const tws = mutTweetList(d);
    for (let i = 0; i < tws.length; i++) {
      const L = tws[i].legacy;
      if (String(L.user_id_str) !== uid) continue;
      const at = Date.parse(L.created_at);
      if (isFinite(at) && at > ts) ts = at;
      let hit = false;
      if (sid && String(L.in_reply_to_user_id_str || '') === sid) hit = true;
      const sn = String(L.in_reply_to_screen_name || '').toLowerCase();
      if (sh && sn && sn === sh) hit = true;
      const mn = (L.entities && L.entities.user_mentions) || [];
      for (let j = 0; j < mn.length && !hit; j++) {
        if (sid && String(mn[j].id_str || '') === sid) hit = true;
        else if (sh && String(mn[j].screen_name || '').toLowerCase() === sh) hit = true;
      }
      if (hit) { inN++; if (isFinite(at) && at > inLast) inLast = at; }
    }
    return { ts: ts, inN: inN, inLast: inLast };
  }
  // 我自己的时间线 → 「我回复/提及过谁」的映射。只跑一次，不按账号重复请求。
  function mutMyOutStat(d, selfId) {
    const sid = String(selfId);
    const map = {};
    const add = (h, at) => {
      const k = String(h || '').toLowerCase().replace(/^@/, '');
      if (!k) return;
      const e = map[k] || (map[k] = { n: 0, last: 0 });
      e.n++;
      if (at > e.last) e.last = at;
    };
    const tws = mutTweetList(d);
    for (let i = 0; i < tws.length; i++) {
      const L = tws[i].legacy;
      if (String(L.user_id_str) !== sid) continue;
      const at = Date.parse(L.created_at) || 0;
      if (L.in_reply_to_screen_name) add(L.in_reply_to_screen_name, at);
      const mn = (L.entities && L.entities.user_mentions) || [];
      for (let j = 0; j < mn.length; j++) add(mn[j].screen_name, at);
    }
    return map;
  }
  // 查单个账号的时间线：上限 15 秒、可被停止打断、429 记限流窗口。
  // opt.rep = true 时用 UserTweetsAndReplies（含回复，才能统计互动），要 40 条；
  // 否则用 UserTweets 只取 3 条算最后发推时间（含置顶干扰，多要两条兜住）。
  async function mutLastTweet(userId, fixed, opt) {
    const o = opt || {};
    const wantRep = !!o.rep;
    const selfId = o.selfId || '';
    const selfHandle = o.selfHandle || '';
    // 与列表请求共用同一份限流窗口：一边被限流，另一边也别硬打
    if (Date.now() < mutRateUntil) {
      while (!mutStop && Date.now() < mutRateUntil) {
        const left = Math.ceil((mutRateUntil - Date.now()) / 1000);
        mutPost({
          type: 'deepProgress', done: null, total: null,
          note: '被 X 限流，还需等待 ' + left + ' 秒' + (left > 60 ? '（可点停止）' : '')
        });
        await mutNap(Math.min(5000, mutRateUntil - Date.now()));
      }
      if (mutStop) return { stop: true };
    }
    const op = wantRep ? 'UserTweetsAndReplies' : 'UserTweets';
    const count = wantRep ? 40 : 3;
    let qid = await mutDiscoverQidOp(op, false);
    // UserTweetsAndReplies 没有可信兜底，只能现找；找不到就让上层降级
    if (!qid) {
      mutPost({ type: 'deepProgress', done: null, total: null, note: '正在定位「含回复」的接口…' });
      qid = await mutDiscoverQidOp(op, true);
      if (mutStop) return { stop: true };
      if (!qid) return { noQid: true };
    }
    // v1.9.93：变量对齐 X 现行模板。原来多传了 withV2Timeline（X 已不接受）、
    // 且三个 with* 全传 false——变量与官方模板对不上也容易 400。
    const vars = {
      userId: String(userId), count: count,
      includePromotedContent: true,
      withQuickPromoteEligibilityTweetFields: true,
      withVoice: true
    };
    if (wantRep) vars.withCommunity = true;
    const url = location.origin + '/i/api/graphql/' + qid + '/' + op + '?variables=' +
      encodeURIComponent(JSON.stringify(vars)) + '&features=' +
      encodeURIComponent(JSON.stringify(mutTweetFeatures(fixed)));
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t0 = Date.now();
    const watch = setInterval(() => {
      if (mutStop || Date.now() - t0 > 15000) { try { ac && ac.abort(); } catch (e) {} }
    }, 100);
    let res = null;
    try {
      res = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
    } catch (e) {
      res = null;
    }
    if (mutStop) { clearInterval(watch); return { stop: true }; }
    if (!res) { clearInterval(watch); return { netErr: true }; }
    if (res.status === 429) {
      clearInterval(watch);
      const reset = Number(res.headers && res.headers.get && res.headers.get('x-rate-limit-reset')) * 1000;
      mutRateUntil = reset > Date.now() ? Math.min(reset, Date.now() + 15 * 60e3) : Date.now() + 60e3;
      return { rate: true };
    }
    let d = null;
    try { d = await res.json(); } catch (e) {}
    clearInterval(watch); // 第十七轮 B：看门狗覆盖 body
    if (mutStop) return { stop: true };
    if (!res.ok || !d || !d.data) {
      const msg = (d && d.errors && d.errors[0] && d.errors[0].message) || '';
      if (res.status === 400 || res.status === 404) {
        const miss = msg.match(/cannot be null:\s*([^\s.]+)/i) || msg.match(/([\w_]+)\s+cannot be null/i);
        return { qidGone: true, msg, missing: (miss && miss[1]) || '' };
      }
      return { err: 'HTTP ' + res.status + (msg ? ' · ' + msg.slice(0, 50) : '') };
    }
    const st = mutTweetStat(d, userId, selfId, selfHandle);
    return { ok: true, ts: st.ts, inN: st.inN, inLast: st.inLast, data: d };
  }
  /* ===== v1.9.93：深度检测的 v1.1 备用通道 =====
   * GraphQL 的 UserTweets 一旦编号失效、或 features 与 X 现行版本对不上，
   * 整轮深检就一行数据都没有——用户在界面上看到的就是「最后发推时间、
   * 互动次数全空」。v1.1 的 statuses/user_timeline.json 与批量取关走同一条通道：
   * 只要登录态，不需要任何编号。代价是限流更紧，所以只在 GraphQL 连续失败后启用。
   */
  // v1.1 时间线数组 → 最后发推时间 + 对方主动与我互动的次数/最近一次。
  // 判据与 GraphQL 版一致：回复我、@我、提及列表里有我，三条任一成立。
  function mutStatV11(arr, selfId, selfHandle) {
    let ts = 0, inN = 0, inLast = 0;
    const sid = String(selfId || ''), sh = String(selfHandle || '').toLowerCase();
    const list = (arr || []);
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      if (!L || typeof L.created_at !== 'string') continue;
      const at = Date.parse(L.created_at);
      if (isFinite(at) && at > ts) ts = at;
      let hit = false;
      if (sid && String(L.in_reply_to_user_id_str || '') === sid) hit = true;
      if (sh && String(L.in_reply_to_screen_name || '').toLowerCase() === sh) hit = true;
      const mn = (L.entities && L.entities.user_mentions) || [];
      for (let j = 0; j < mn.length; j++) {
        if (sh && String(mn[j].screen_name || '').toLowerCase() === sh) hit = true;
      }
      if (hit) { inN++; if (at > inLast) inLast = at; }
    }
    return { ts, inN, inLast };
  }
  // v1.1 时间线数组 → 我回复/提及过谁（用于反向算「我主动互动」）
  function mutOutStatV11(arr) {
    const map = {};
    const add = (h, at) => {
      const k = String(h || '').toLowerCase();
      if (!k) return;
      if (!map[k]) map[k] = { n: 0, last: 0 };
      map[k].n++;
      if (at > map[k].last) map[k].last = at;
    };
    const list = (arr || []);
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      if (!L) continue;
      const at = Date.parse(L.created_at) || 0;
      if (L.in_reply_to_screen_name) add(L.in_reply_to_screen_name, at);
      const mn = (L.entities && L.entities.user_mentions) || [];
      for (let j = 0; j < mn.length; j++) add(mn[j].screen_name, at);
    }
    return map;
  }
  // 走 v1.1 拉某个账号最近 40 条（含回复），算最后发推时间与互动
  async function mutLastTweetRest(userId, selfHandle) {
    if (Date.now() < mutRateUntil) {
      while (!mutStop && Date.now() < mutRateUntil) {
        const left = Math.ceil((mutRateUntil - Date.now()) / 1000);
        mutPost({ type: 'deepProgress', done: null, total: null, note: '被 X 限流，还需等待 ' + left + ' 秒（可点停止）' });
        await mutNap(Math.min(5000, mutRateUntil - Date.now()));
      }
      if (mutStop) return { stop: true };
    }
    const url = location.origin + '/i/api/1.1/statuses/user_timeline.json?user_id=' +
      encodeURIComponent(String(userId)) + '&count=40&include_rts=1&exclude_replies=false&tweet_mode=extended';
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t0 = Date.now();
    const watch = setInterval(() => { if (mutStop || Date.now() - t0 > 15000) { try { ac && ac.abort(); } catch (e) {} } }, 100);
    let res = null;
    try {
      res = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
    } catch (e) { res = null; }
    if (mutStop) { clearInterval(watch); return { stop: true }; }
    if (!res) { clearInterval(watch); return { netErr: true }; }
    if (res.status === 429) {
      clearInterval(watch);
      const reset = Number(res.headers && res.headers.get && res.headers.get('x-rate-limit-reset')) * 1000;
      mutRateUntil = reset > Date.now() ? Math.min(reset, Date.now() + 15 * 60e3) : Date.now() + 60e3;
      return { rate: true };
    }
    let j = null;
    try { j = await res.json(); } catch (e) {}
    clearInterval(watch); // 第十七轮 B：看门狗覆盖 body
    if (mutStop) return { stop: true };
    if (!res.ok || !Array.isArray(j)) {
      const msg = (j && j.errors && j.errors[0] && j.errors[0].message) || '';
      return { err: 'HTTP ' + res.status + (msg ? ' · ' + String(msg).slice(0, 50) : ''),
        dead: res.status === 403 || res.status === 404 || res.status === 410 };
    }
    const st = mutStatV11(j, mutSelfId(), selfHandle || '');
    return { ok: true, ts: st.ts, inN: st.inN, inLast: st.inLast, arr: j, via: 'rest' };
  }
  // 先读我自己最近 40 条：算出「我回复/提及过谁」，一次拿全，避免每个账号各查一遍反向。
  async function mutMyOut(selfId, out, selfH) {
    const r = await mutLastTweet(String(selfId), {}, { rep: true });
    // v1.9.93：GraphQL 不行就改走 v1.1，否则 outN 永远是 0（互动次数只有一半）
    const put = (m) => {
      for (const k in m) if (Object.prototype.hasOwnProperty.call(m, k)) out[k] = m[k];
    };
    if (r && (r.noQid || r.qidGone)) {
      mutRepState = -1;
      const rr = await mutLastTweetRest(String(selfId), selfH);
      if (rr && rr.ok) { put(mutOutStatV11(rr.arr)); return true; }
      return false;
    }
    if (!(r && r.ok)) {
      const rr = await mutLastTweetRest(String(selfId), selfH);
      if (rr && rr.ok) { put(mutOutStatV11(rr.arr)); return true; }
      return false;
    }
    put(mutMyOutStat(r.data, String(selfId)));
    return true;
  }
  // 逐个补查。items 由上层（mutual.js 的 PURE 筛选）算好传进来，注入层不复制筛选口径。
  // 每项形如 { id, handle }；兼容旧的纯 id 数组。
  async function mutDeep(items, selfHandle, page) {
    // 深度检测阶段也算「检测中」：设置页打开时会用 stat 校正僵尸状态，
    // 若这里报 scanning:false，会被误判成中断并清掉检测状态。
    mutScanning = true;
    try { await mutDeepRun(items, selfHandle, page); } finally { mutScanning = false; }
  }
  async function mutDeepRun(items, selfHandle, page) {
    const list = (items || []).slice(0, 200).map((x) => (x && typeof x === 'object')
      ? { id: String(x.id || ''), handle: String(x.handle || '').replace(/^@/, '') }
      : { id: String(x || ''), handle: '' })
      .filter((x) => x.id);
    const total = list.length;
    const map = {};
    if (!total) { mutPost({ type: 'deepDone', map, total: 0, page: !!page }); return; }
    const selfId = mutSelfId();
    const selfH = String(selfHandle || '').replace(/^@/, '');
    const out = {};
    let outOk = false;
    if (selfId) {
      mutPost({ type: 'deepProgress', done: null, total: total, note: '先读我自己最近的回复，算出「我回过谁」…' });
      outOk = await mutMyOut(selfId, out, selfH);
      if (mutStop) { mutPost({ type: 'deepDone', map, outOk, aborted: true, total, page: !!page }); return; }
    }
    const fixed = {};
    let fixedN = 0, rediscovered = false, fails = 0, err = '';
    // v1.9.93：GraphQL 连续失败就切 v1.1 备用通道。原来 GraphQL 一挂整轮就是空的，
    // 界面上「最后发推时间 / 互动次数」全无数据 —— 用户以为功能坏了。
    let restMode = false, restDead = false, gqlFails = 0, viaRest = 0, firstErr = '';
    const put = (it, r) => {
      const h = String(it.handle || '').toLowerCase();
      const mine = h ? out[h] : null;
      map[it.id] = {
        ts: r.ts, inN: r.inN, inLast: r.inLast,
        outN: mine ? mine.n : 0, outLast: mine ? mine.last : 0
      };
      fails = 0;
    };
    for (let i = 0; i < total && !mutStop; i++) {
      const it = list[i];
      const rep = mutRepState !== -1;
      const opt = { rep: rep, selfId: selfId, selfHandle: selfH };
      let r = restMode ? await mutLastTweetRest(it.id, selfH) : await mutLastTweet(it.id, fixed, opt);
      // 限流（已等过）或网络抖动再给一次机会，别把账号白白算成「查不到」
      if (!r.stop && (r.rate || r.netErr)) {
        r = restMode ? await mutLastTweetRest(it.id, selfH) : await mutLastTweet(it.id, fixed, opt);
      }
      if (r.stop) break;
      if (restMode) {
        // ---- v1.1 通道 ----
        if (r.dead) {
          restMode = false; restDead = true;
          err = '备用通道也不可用（' + (r.err || 'HTTP 错误') + '），本次只查到 ' + Object.keys(map).length + ' 个';
          break;
        }
        if (r.ok && typeof r.ts === 'number') { viaRest++; put(it, r); }
        else if (++fails >= 8) { err = '连续 8 个账号查询失败，已停止补查'; break; }
      } else {
        // ---- GraphQL 通道 ----
        if (r.noQid) {
          // 含回复版找不到编号 → 整轮降级；降级后连 UserTweets 都没有才算失败
          if (rep) { mutRepState = -1; i--; continue; }
          // v1.9.93：连编号都找不到时不再直接收工，改走备用通道
          if (!restDead) {
            restMode = true;
            mutPost({ type: 'deepProgress', done: null, total: total, note: '找不到接口编号，改用备用通道…' });
            i--; continue;
          }
          err = '找不到查推文的接口编号（X 可能改版），本次只查到 ' + Object.keys(map).length + ' 个';
          break;
        }
        if (r.qidGone) {
          if (r.missing && fixedN < 4) { fixedN++; fixed[r.missing] = true; i--; continue; }
          if (rep) { mutRepState = -1; i--; continue; }
          if (!rediscovered) { rediscovered = true; await mutDiscoverQidOp('UserTweets', true); i--; continue; }
          if (!restDead) {
            restMode = true;
            firstErr = firstErr || '接口编号已失效';
            mutPost({ type: 'deepProgress', done: null, total: total, note: '接口编号失效，改用备用通道…' });
            i--; continue;
          }
          err = '查最后发推时间的接口已失效（X 可能改版），本次只查到 ' + Object.keys(map).length + ' 个';
          break;
        }
        if (r.ok && typeof r.ts === 'number') { put(it, r); }
        else {
          // 其它失败（400 / 403 / 结构不符）：攒 2 次就切备用通道，
          // 不再让一个坏掉的 GraphQL 把整轮深检拖成空结果
          gqlFails++;
          if (!firstErr) firstErr = r.err || r.msg || '查询失败';
          if (gqlFails >= 2 && !restDead) {
            restMode = true;
            mutPost({ type: 'deepProgress', done: null, total: total, note: 'GraphQL 查不到（' + firstErr + '），改用备用通道…' });
            i--; continue;
          }
          if (++fails >= 8) { err = '连续 8 个账号查询失败，已停止补查' + (firstErr ? '（' + firstErr + '）' : ''); break; }
        }
      }
      // 每 5 个报一次进度：设置页靠这次写盘判断「没卡死」，别报太稀
      if ((i + 1) % 5 === 0 || i === total - 1) {
        mutPost({ type: 'deepProgress', done: i + 1, total: total });
      }
      if (!mutStop && i < total - 1) await mutNap(mutGapDeep());
    }
    if (!err && !Object.keys(map).length && firstErr) {
      err = '一个账号也没查到（' + firstErr + '）';
    }
    mutPost({
      type: 'deepDone', map, outOk, err, aborted: mutStop, total, page: !!page,
      // viaRest > 0 时说明这批数据是走备用通道拿到的（界面会注明）
      rep: mutRepState === 1 || viaRest > 0, viaRest: viaRest
    });
  }

  // 从关注/粉丝页 DOM 读列表总数（对齐参考扩展），读不到返回 0，仅用于进度显示
  function mutListTotal(op) {
    try {
      const links = document.querySelectorAll('a[href$="/following"], a[href$="/followers"], a[href*="/following/"], a[href*="/followers/"]');
      const want = op === 'Following' ? /\/following/i : /\/followers/i;
      for (let i = 0; i < links.length; i++) {
        const a = links[i];
        if (!want.test(a.getAttribute('href') || '')) continue;
        // 第十四轮 B：中文界面链接文本是「3.4万 粉丝」，旧正则只认 k/m，
        // 把 3.4万 读成 3——进度总数错位，且截断判定（读满总数 90%）恒真、
        // 滚动补齐永不触发。口径照商店版 radar.js parseCompactMetricCount
        // （workbench-core 同款）：万/萬/亿/億/K/M/B、小数逗号、千分位都认。
        // inject 跑在页面上下文拿不到共享解析函数，此处同口径内联。
        const t = (a.textContent || '').match(/(\d+(?:[.,\s\u00a0\u202f]\d{3})*(?:[.,]\d+)?|\d+(?:\.\d+)?)(?:\s*([KMBkmb](?![A-Za-z])|[万萬亿億천만억]))?/);
        if (!t) continue;
        let numStr = t[1].replace(/[\s\u00a0\u202f]/g, '');
        const unit = t[2] ? t[2].toUpperCase() : '';
        if (unit) {
          if (numStr.includes(',') && !numStr.includes('.')) {
            const parts = numStr.split(',');
            numStr = parts.length === 2 && parts[1].length <= 2 ? parts[0] + '.' + parts[1] : parts.join('');
          } else {
            numStr = numStr.replace(/,/g, '');
          }
          const mult = unit === 'K' || unit === '천' ? 1e3 : unit === 'M' ? 1e6 : unit === 'B' ? 1e9
            : (unit === '万' || unit === '萬' || unit === '만') ? 1e4 : 1e8;
          const n = Math.round(parseFloat(numStr) * mult);
          if (isFinite(n) && n > 0) return n;
        } else {
          const n = parseInt(numStr.replace(/[.,]/g, ''), 10);
          if (isFinite(n) && n > 0) return n;
        }
      }
    } catch (e) {}
    return 0;
  }

  // 拉一份列表（Following 或 Followers）：自带翻页 / 退避 / queryId 重发现 / 可停止
  async function mutFetchList(op, note) {
    // v1.9.81：把「页面显示的总数」一并带回上层。关系梳理出现「某两类恒为 0」时，
    // 第一件要判断的事就是「列表到底读全了没有」，没有总数就只能靠猜。
    const shown = mutListTotal(op);
    let r = await mutFetchListPage(op, note, shown, false);
    // v1.9.88：GraphQL 编号彻底失效时，换 v1.1 列表接口再试一次。
    // 那条通道不需要编号，只要登录态；限流更紧，所以只当兜底。
    if (r.err && r.endReason === 'qid' && !mutStop) {
      mutPost({ type: 'progress', count: 0, total: shown, note: note + '（编号不可用，改用备用通道）' });
      const r2 = await mutFetchListPage(op, note, shown, true);
      if ((r2.list || []).length || !r2.err) { r2.via = 'rest'; r = r2; }
    }
    r.total = shown;
    r.op = op;
    return r;
  }
  async function mutFetchListPage(op, note, shownTotal, rest) {
    const all = {}, order = [];
    // v1.9.73：从页面真实请求模板解析 features（原传 {} 导致 X 400/重试，是读取慢的主因）
    const features = mutFeatures();
    const total = shownTotal || 0;
    let qid = rest ? '' : await mutDiscoverQidOp(op, false);
    let rediscovered = false, fixed = {}, errs = 0, finished = false, cursor = null, page = 0;
    // v1.9.88：已经换过几个备用编号。X 轮换编号后旧值必 404，先换候选再谈「重发现」，
    // 免得每次都要等 12 秒脚本扫描。
    let qidTries = 0;
    // v1.9.82：截断必须被识别出来。原来「本页没新增」直接当「读完了」，
    // 粉丝列表被反爬降级成重复页/空页时，会静默停在一两百条，
    // 于是「我未回关对方」「曾互关」这两个分类恒为 0，看起来像算错了。
    let truncated = false, emptyRetry = 0, pages = 0, lastRaw = 0, endReason = '', emptyAt = 0;
    while (!mutStop) {
      page++;
      // 发请求前先报一次页码，避免单页超时的几十秒里进度像静止
      mutPost({ type: 'progress', count: order.length, total: total, note: note + '（第 ' + page + ' 页）' });
      const r = rest ? await mutFollowPageRest(op, cursor) : await mutFollowPage(op, qid, features, cursor);
      if (r.stop) return { list: order.map((id) => all[id]), aborted: true, complete: false };
      if (r.rate || r.netErr) {
        const sec = Math.max(0, Math.ceil((mutRateUntil - Date.now()) / 1000));
        const tip = r.rate ? (sec > 0 ? '被 X 限流，' + sec + ' 秒后自动继续…' : '被 X 限流，稍后自动继续…') : '网络波动，重试中…';
        mutPost({ type: 'progress', count: order.length, total: total, note: tip });
        if (++errs >= 4) return { list: order.map((id) => all[id]), err: '多次请求失败', endReason: 'rate' };
        continue;
      }
      if (r.qidGone) {
        // v1.9.88：404 就是「这个编号不存在了」，先换候选表里的下一个重试。
        // 比脚本扫描快得多，也不依赖页面里有能下载的 JS。
        if (r.status === 404 && qidTries < 2) {
          const nx = mutQidNext(op, qid);
          if (nx) {
            qidTries++;
            qid = nx;
            errs = 0;
            mutPost({
              type: 'progress', count: order.length, total: total,
              note: note + '（接口编号已轮换，换用备用编号重试 ' + qidTries + '/2）'
            });
            continue;
          }
        }
        // v1.9.76：原来这里只判断「还没重发现过」，第二次再拿 400 就直接落到下面
        // r.users.length —— 此时 r.users 是 undefined，抛 TypeError 把整个 mutScan
        // 打死：不回 scanDone、mutScanning 永久 true，界面就永远停在「第 N 页」。
        if (r.missing && !fixed[r.missing]) {
          // X 报缺 features 字段，补进去重试（对齐参考扩展），不算 qid 失效
          fixed[r.missing] = true;
          features[r.missing] = true;
          errs = 0;
          continue;
        }
        if (!rediscovered) {
          rediscovered = true;
          qidTries = 0;
          qid = await mutDiscoverQidOp(op, true);
          continue;
        }
        return {
          list: order.map((id) => all[id]),
          endReason: 'qid',
          err: (op === 'Followers' ? '粉丝' : '关注') + '列表接口编号已失效，X 改版后需要重新获取。' +
            '请先在 X 打开你的' + (op === 'Followers' ? '粉丝' : '关注') + '列表页停留几秒，再回来点检测。' +
            (r.diag ? '（' + r.diag + '）' : '')
        };
      }
      if (r.err) return { list: order.map((id) => all[id]), err: r.err + (r.diag ? '（' + r.diag + '）' : ''), endReason: 'err' };
      errs = 0;
      const before = order.length;
      const pageUsers = r.users || [];
      for (let i = 0; i < pageUsers.length; i++) {
        const u = pageUsers[i];
        if (!all[u.id]) { all[u.id] = u; order.push(u.id); }
      }
      mutPost({ type: 'progress', count: order.length, total: total, note });
      if (!order.length && !r.raw) {
        // v1.9.76：接口 200 但一个用户都没解析出来，说明返回结构与预期不符（X 改版）。
        // 以前这种情况会静默当成「读完了 0 人」，用户只看到空结果，不知道发生了什么。
        return { list: [], err: '接口返回成功但没识别到用户数据（' + (r.diag || '无原始数据') + '），X 可能已改版', endReason: 'parse' };
      }
      const progressed = order.length > before;
      if (!progressed) {
        // 本页没有新增：可能真到底，也可能是被反爬降级成重复页/空页。
        // v1.9.85：原来只重试 2 次共 1.6 秒——对 X 的软限流来说等于没等。
        // 参考扩展（unfollow-tracker）在列表页用滚动兜底，本质也是「等 X 缓过来」；
        // 这里改成 1s → 4s → 12s 三段退避，仍无新增才认定翻不动了。
        if (emptyRetry < 3 && !mutStop) {
          const wait = [1000, 4000, 12000][emptyRetry] || 12000;
          emptyRetry++;
          mutPost({
            type: 'progress', count: order.length, total: total,
            note: note + '（第 ' + page + ' 页返回空，' + Math.round(wait / 1000) +
              ' 秒后重试 ' + emptyRetry + '/3）'
          });
          await mutNap(wait);
          if (mutStop) break;
          page--;          // 同一页重试，页码不前进（诊断里的「第 N 页起」才准）
          continue;
        }
        finished = true;
        emptyAt = page;
        // v1.9.87：只要 X 还给了下一页游标，就说明「没到底」。空页 + 游标 = 截断。
        // 以前还额外要求游标必须变化，且 total 读不到时直接判 false —— 而 total 只有
        // 人正好停在粉丝页、且页面选择器没失效时才读得到，于是绝大多数人这里静默停在
        // 一两百条，滚动补齐永远不触发，「我未回关」「曾互关」也就永远是 0。
        truncated = !!r.cursor;
        endReason = truncated ? 'empty' : 'no-cursor';
        break;
      }
      emptyRetry = 0;
      pages++;
      lastRaw = r.raw || 0;
      if (!r.cursor) { finished = true; endReason = 'no-cursor'; break; }   // 真的没有下一页
      if (r.cursor === cursor) {                        // 游标没前进 = 翻不动了
        finished = true;
        // v1.9.87：有游标却翻不动本身就是截断。原来写成 total>0 才算，
        // 而 total 常常是 0（人不在粉丝页）→ 判成 false → 后面的滚动补齐不执行。
        truncated = !(total > 0 && order.length >= total * 0.9);
        endReason = 'cursor-same';
        break;
      }
      cursor = r.cursor;
      // v1.9.89：翻页之间留一点间隔。以前是背靠背连发——7433 人 75 页约 20 秒打完，
      // 瞬时速率最像脚本，也最容易撞 429。默认 300ms（75 页多花约 20 秒），
      // 温和模式 800ms。限流本身不封号，但检测会断在半路。
      if (!mutStop) await mutNap(mutGapList());
    }
    return {
      list: order.map((id) => all[id]), aborted: mutStop, complete: finished,
      truncated: truncated, pages: pages, lastRaw: lastRaw,
      // v1.9.85：把「为什么停下来」带回上层——用户看到 218/12000 时需要知道
      // 是真到底、还是第 N 页起被 X 判成空页（限流），两者的处理完全不同。
      endReason: mutStop ? 'stop' : (endReason || 'unknown'), emptyAt: emptyAt
    };
  }

  // v1.9.73 滚动兜底：把页面自己翻页加载的列表响应里的用户收集起来（复用 mutCollect/mutNorm）
  function mutScrollCollect(d) {
    if (!d || !d.data) return;
    const raw = [];
    mutCollect(d, raw, 0);
    const self = String(window.__xamSelfId || '');
    for (let i = 0; i < raw.length; i++) {
      const u = mutNorm(raw[i]);
      if (u && u.id !== self && !mutScrollState.all[u.id]) {
        u.state = mutState(u);
        mutScrollState.all[u.id] = u;
      }
    }
    mutScrollState.seq++;
  }

  // 快速模式失败且当前正好在关注/粉丝页时，自动滚动到底触发 X 自己加载。
  // 只滚动、不注入任何 UI；用户手动滚动时 X 发的请求由 fetch hook 被动收集。
  // v1.9.82：API 翻页被截断时，用滚动结果补缺（只合并不覆盖，按 id 去重）
  function mutMergeLists(a, b) {
    const all = {}, order = [];
    const push = (u) => { if (u && u.id && !all[u.id]) { all[u.id] = u; order.push(u.id); } };
    (a || []).forEach(push);
    (b || []).forEach(push);
    return order.map((id) => all[id]);
  }
  async function mutScrollFallback(op, note) {
    const path = location.pathname.toLowerCase();
    // v1.9.87：放宽到「路径里含 /followers」，X 有时会带 /verified_followers 之类的子路径
    const onPage = op === 'Following' ? /\/following(\/|$)/.test(path) : /\/followers(\/|$)/.test(path);
    if (!onPage) return { list: [], err: '快速读取受阻，请打开对应的' + (op === 'Following' ? '关注' : '粉丝') + '页后重试', offPage: true };
    mutScrollState = { active: true, op: op, all: {}, seq: 0 };
    let last = -1, idle = 0, rounds = 0;
    try {
      // v1.9.87：轮次 60→100、每轮 2.2s→1.5s，理论上限约 3 分钟。
      // 粉丝上万时一轮只能带出 20 个，原来的 60 轮天花板太低。
      for (; rounds < 100 && !mutStop; rounds++) {
        const seq = mutScrollState.seq;
        const se = document.scrollingElement || document.documentElement;
        window.scrollTo(0, se.scrollHeight);
        // 关键：滚到底后小幅回滚再滚到底。X 的列表靠 IntersectionObserver 触发下一页，
        // 一直贴着底部不动时它不会再触发，看上去就是「滚了但没加载」。参考实现也是靠抖动推进。
        await mutSleep(200);
        window.scrollBy(0, -400);
        await mutSleep(140);
        window.scrollTo(0, se.scrollHeight);
        const end = Date.now() + 1500;
        while (!mutStop && mutScrollState.seq === seq && Date.now() < end) await mutSleep(100);
        const n = Object.keys(mutScrollState.all).length;
        mutPost({ type: 'progress', count: n, note: '滚动补齐中…' + (note || '') });
        if (n !== last) { last = n; idle = 0; } else idle++;
        // 连 4 轮没有任何新增才放弃（原来 3 轮；X 偶尔会卡一两轮再吐数据）
        if (idle >= 4) break;
      }
    } finally {
      mutScrollState.active = false;
    }
    return { list: Object.keys(mutScrollState.all).map((id) => mutScrollState.all[id]),
      aborted: mutStop, complete: idle >= 4, rounds: rounds };
  }

  async function mutScan(selfHandle, wantDeep, onlyFollowers, gentle) {
    if (mutScanning) {
      // v1.9.75：上次扫描若卡在永不返回的请求上，mutScanning 会永久为 true，
      // 之后点「开始检测」永远只回「已在检测中」，等于彻底废掉。
      // 超过 2 分钟无进展视为僵尸，强制复位后再重启。
      if (Date.now() - mutScanStart < 120000) { mutPost({ type: 'scanDone', busy: true, error: '已在检测中' }); return; }
      mutStop = true;
      await mutSleep(300);
      mutScanning = false;
    }
    mutScanning = true; mutStop = false; mutScanStart = Date.now();
    // v1.9.89：本轮检测的请求节奏由设置页的「温和模式」决定
    mutGentle = gentle === true;
    let following = { list: [], complete: false, aborted: false };
    let followers = { list: [], complete: false, aborted: false };
    let fatal = '';
    // v1.9.87：粉丝列表滚动补齐的结果（ok / offpage / empty / err），供设置页给出可执行的提示
    let fanScroll = '', fanScrollN = 0;
    try {
      // v1.9.74：优先从 twid cookie 零请求拿自身 id，绕开 UserByScreenName 的慢发现链路
      if (!window.__xamSelfId) window.__xamSelfId = mutSelfId();
      if (!window.__xamSelfId && selfHandle) {
        mutPost({ type: 'progress', count: 0, total: 0, note: '识别账号中…' });
        window.__xamSelfId = await mutUserIdByHandle(selfHandle);
      }
      if (!window.__xamSelfId) {
        following.err = '未识别到当前账号，请刷新 X 页面后重试';
        return;
      }
      // v1.9.87：onlyFollowers = 只补读粉丝列表（关注列表上次已在本地存着，不用再翻 5000 人）。
      // 粉丝列表才是「我未回关 / 曾互关」的唯一来源，也最容易被 X 截断，给它一条单独的快路径。
      if (onlyFollowers) {
        following = { list: [], complete: true, aborted: false, total: 0 };
        mutPost({ type: 'progress', count: 0, total: 0, note: '只补读粉丝列表（关注列表沿用上次结果）…' });
      } else {
      // 一次扫描同时拉「我关注的人」和「关注我的人」，两份都在才分得出四类关系
      following = await mutFetchList('Following', '读取关注列表中…');
      // v1.9.73：快速模式受阻时，若正好在关注页则滚动兜底（页面零注入，仅滚动）
      if (following.err && !mutStop) {
        const fb = await mutScrollFallback('Following', '（关注）');
        if (!fb.err && fb.list.length) following = fb;
        else if (fb.err) following.err = fb.err;
      }
      // v1.9.82：没报错但翻页被截断时，只要人正好在关注页，也滚动补齐
      if (following.truncated && !following.err && !mutStop) {
        mutPost({ type: 'progress', count: following.list.length, total: following.total, note: '关注列表被截断，尝试滚动补齐…' });
        const fb = await mutScrollFallback('Following', '（关注）');
        if (!fb.err && fb.list.length) {
          const merged = mutMergeLists(following.list, fb.list);
          following = Object.assign({}, following, {
            list: merged, truncated: following.total > 0 && merged.length < following.total * 0.9,
            endReason: 'scroll'
          });
        }
      }
      }
      followers = mutStop ? { list: [], aborted: true, complete: false } :
        await mutFetchList('Followers', '读取粉丝列表中…');
      if (followers.err && !mutStop) {
        const fb = await mutScrollFallback('Followers', '（粉丝）');
        if (!fb.err && fb.list.length) followers = fb;
        else if (fb.err) followers.err = fb.err;
      }
      // v1.9.82：同上。粉丝列表截断正是「我未回关对方」「曾互关」恒为 0 的直接原因
      if (followers.truncated && !followers.err && !mutStop) {
        mutPost({ type: 'progress', count: followers.list.length, total: followers.total, note: '粉丝列表被截断，尝试滚动补齐…' });
        const fb = await mutScrollFallback('Followers', '（粉丝）');
        // v1.9.87：把「补齐成没成、为什么没成」带回设置页。
        // 以前这里失败就静默 —— 用户明明打开了粉丝页，界面却什么都不说，只能反复重试。
        fanScroll = fb.offPage ? 'offpage' : (fb.err ? 'err' : (fb.list.length ? 'ok' : 'empty'));
        fanScrollN = (fb.list || []).length;
        if (!fb.err && fb.list.length) {
          const merged = mutMergeLists(followers.list, fb.list);
          followers = Object.assign({}, followers, {
            list: merged, truncated: followers.total > 0 && merged.length < followers.total * 0.9,
            endReason: 'scroll'
          });
        }
      }
    } catch (e) {
      // v1.9.76：任何未预料的异常都必须回包。否则 scanDone 永不发出，
      // mutual.js 的 scanning 一直为 true，界面就永远停在最后一条进度上。
      fatal = '检测中断：' + String((e && e.message) || e || '未知错误');
    } finally {
      mutScanning = false;
      const hasData = !!((following && following.list && following.list.length) ||
        (followers && followers.list && followers.list.length));
      mutPost({
        type: 'scanDone', aborted: mutStop,
        complete: !fatal && !!(following.complete && followers.complete),
        following: (following && following.list) || [],
        followers: (followers && followers.list) || [],
        // 页面上显示的总数（读不到就是 0），上层用它判断「是不是只读到一页」
        folTotal: (following && following.total) || 0,
        fanTotal: (followers && followers.total) || 0,
        // v1.9.82：两份列表各自「是不是被截断」。截断时「我未回关对方」「曾互关」
        // 这两个由粉丝列表算出来的分类必然偏少，界面上要标出来，不能拿 0 当结论。
        // v1.9.88：粉丝列表彻底没读到（编号失效 / 请求出错 / 一条都没拿到）同样算不可信——
        // 以前这种情况 fanTrunc 是 false，界面把「我未回关 0」当成结论显示，用户只能反复重试。
        folTrunc: !!((following && following.truncated) || (following && following.err)),
        fanTrunc: !!((followers && followers.truncated) || (followers && followers.err) ||
          (followers && !(followers.list || []).length && !!followers.endReason)),
        // 诊断：读了几页、最后一页原始条目数 —— 「某类恒 0」时靠它判断是接口截断还是真的没有
        folPages: (following && following.pages) || 0,
        fanPages: (followers && followers.pages) || 0,
        fanLastRaw: (followers && followers.lastRaw) || 0,
        // v1.9.85：停下来是因为「真到底」还是「第 N 页起返回空」——诊断要能分辨
        folEnd: (following && following.endReason) || '',
        fanEnd: (followers && followers.endReason) || '',
        folEmptyAt: (following && following.emptyAt) || 0,
        fanEmptyAt: (followers && followers.emptyAt) || 0,
        // v1.9.87：滚动补齐的结局。offpage = 检测时那个 X 标签页不在粉丝页（最常见）
        fanScroll: fanScroll,
        fanScrollN: fanScrollN,
        // v1.9.88：这份列表是走 GraphQL 还是 v1.1 备用通道读到的（诊断用）
        folVia: (following && following.via) || '',
        fanVia: (followers && followers.via) || '',
        // v1.9.81：勾了「超过 1 年未更新」时告诉上层「列表读完还要补查最后发推时间」，
        // 让设置页别收尾、继续显示「停止检测」，等 deepDone 再结束。
        // v1.9.87：只补粉丝时上层要「合并」而不是覆盖关注列表
        onlyFollowers: !!onlyFollowers,
        deep: !!wantDeep && !fatal && !mutStop && hasData,
        err: fatal || following.err || followers.err || ''
      });
    }
  }
  async function mutUnfollow(id, reqId) {
    if (!mutCookie('ct0')) { mutPost({ type: 'unfollowResult', reqId, ok: false, error: '未登录（缺少 ct0）' }); return; }
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 12000); // 第十七轮 B：写操作无超时会占住批量队列，调用方 15s 先报超时后底层仍在飞
    try {
      const body = new URLSearchParams({ user_id: String(id) }).toString();
      const res = await origFetch(location.origin + '/i/api/1.1/friendships/destroy.json', {
        method: 'POST', credentials: 'include',
        headers: Object.assign({}, mutHeaders(), { 'content-type': 'application/x-www-form-urlencoded' }),
        body: body, signal: ac && ac.signal
      });
      let j = null;
      try { j = await res.json(); } catch (e) { if (ac && ac.signal.aborted) throw e; }
      const ok = res.ok && j && (String(j.id_str) === String(id) || !!j.screen_name);
      // 第十七轮 B：只回状态/分类码，文案由隔离侧三语映射，不拼英文原文/状态码
      mutPost({ type: 'unfollowResult', reqId, ok: !!ok, status: res.status,
        error: ok ? '' : (res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'server_error' : 'rejected') });
    } catch (e) {
      const timedOut = (ac && ac.signal.aborted) || (e && e.name === 'AbortError');
      mutPost({ type: 'unfollowResult', reqId, ok: false, status: 0, error: timedOut ? 'timeout' : 'network' });
    } finally { clearTimeout(timer); }
  }
  /* v1.9.110：命令通道加会话口令。协议字符串是写死的公开常量，仓库又公开——
   * 旧版任何能在页面上下文跑代码的一方（第三方脚本/别家扩展/X 上的 XSS）
   * postMessage 一条 unfollow 就能借用户登录态取关任意账号。改为：ISOLATED 侧
   * 每次页面加载生成随机 nonce，先发 arm 注册，其余命令必须带同一 nonce 才执行。
   * 这拦不住同窗实时窃听口令的高级攻击者，但把门槛从「读过公开仓库就能打」
   * 抬到「必须在本页会话内窃听」，且杜绝了跨页面/预埋脚本的盲打。 */
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.source !== MUT_REQ) return;
    if (d.type === 'arm') {
      // first-arm-wins：只接受本页第一个注册的口令，之后换口令的 arm 一律忽略——
      // 否则攻击者自己 arm 一个口令再发命令，门闩形同虚设。本扩展的 mutual.js 在
      // document_start 阶段加载即注册，页面脚本抢先注册的窗口极小。
      if (!mutNonce && typeof d.nonce === 'string' && d.nonce) mutNonce = d.nonce;
      return;
    }
    if (!mutNonce || d.nonce !== mutNonce) return;
    if (d.type === 'scan') mutScan(d.selfHandle, d.deep === true, d.onlyFollowers === true, d.gentle === true);
    else if (d.type === 'stopScan') mutStop = true;
    else if (d.type === 'deep') { mutGentle = d.gentle === true; mutDeep(d.items || d.ids || [], d.selfHandle || '', d.page); }
    else     if (d.type === 'setSelf') window.__xamSelfId = String(d.id || '');
    else if (d.type === 'unfollow') mutUnfollow(d.id, d.reqId);
  });


  /* 0.1.29 作者洞察 About + Relay 直读（net-tap 同口径，消息名 xam:）。
   * round9 B区加来源校验（同 Grok nonce 口径）：content document_start
   * arm 注册随机 nonce（first-arm-wins，发送前重 arm 同一 nonce 恢复），
   * 请求无 nonce/错 nonce 不执行（页面脚本不能借登录态盲打 About 查询
   * 烧限额、不能盲读 Relay），响应盖同一 nonce 供 content 验真。 */
  let authorNonce = '';
  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin) || !ev.data) return;
    if (ev.data.source === 'xam:author-arm') {
      if (!authorNonce && typeof ev.data.nonce === 'string' && ev.data.nonce && ev.data.nonce.length <= 128) authorNonce = ev.data.nonce; // 首 arm 胜出
      return;
    }
    if (!authorNonce || ev.data.nonce !== authorNonce) return;
    if (ev.data.source === 'xam:relay-metrics-req') {
      const res = readRelayMetricsByIds(ev.data.ids);
      window.postMessage({ source: 'xam:relay-metrics-res', reqId: ev.data.reqId || 0, nonce: authorNonce,
        hasStore: res.hasStore, tweets: res.tweets, authors: res.authors || [] }, location.origin);
      return;
    }
    if (ev.data.source !== 'xam:author-about-req') return;
    const id = ev.data.id;
    const cleanHandle = String(ev.data.handle || '').replace(/^@+/, '').trim();
    const reply = (payload) => window.postMessage(Object.assign(
      { source: 'xam:author-about-done', id, handle: cleanHandle.toLowerCase(), nonce: authorNonce }, payload), location.origin);
    if (!/^[a-zA-Z0-9_]{1,15}$/.test(cleanHandle)) { reply({ ok: false, status: 400, error: 'invalid_handle' }); return; }
    if (!mutCookie('ct0')) { reply({ ok: false, status: 401, error: 'missing_session' }); return; }
    try {
      const qid = capturedAboutQueryId || XAM_DEFAULT_ABOUT_QUERY_ID;
      const vars = encodeURIComponent(JSON.stringify({ screenName: cleanHandle,
        __relay_internal__pv__xclientsfeaturesappviewerisloggedinrelayprovider: true }));
      const url = 'https://api.x.com/graphql/' + qid + '/AboutAccountQuery?variables=' + vars;
      const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 15000); // 第十七轮 B：此前无超时
      let res, text;
      try {
      res = await origFetch(url, { method: 'GET', credentials: 'include', signal: ac && ac.signal,
        headers: Object.assign({}, mutHeaders(), { 'content-type': 'application/json' }) });
      const rateRemainingRaw = res.headers && res.headers.get && res.headers.get('x-rate-limit-remaining');
      const rateResetRaw = res.headers && res.headers.get && res.headers.get('x-rate-limit-reset');
      const rateRemaining = rateRemainingRaw != null ? Number(rateRemainingRaw) : null;
      const rateReset = rateResetRaw != null ? Number(rateResetRaw) : null;
      text = await res.text().catch((e) => { if (ac && ac.signal.aborted) throw e; return ''; });
      } finally { clearTimeout(timer); }
      if (!res.ok) {
        reply({ ok: false, status: res.status || 0, rateLimited: res.status === 429 || rateRemaining === 0,
          rateRemaining, rateReset, error: res.status === 429 ? 'rate_limited' : 'http_' + (res.status || 0) });
        return;
      }
      const about = parseAboutAccountResponse(text, cleanHandle);
      if (!about) { reply({ ok: false, status: res.status || 200, rateRemaining, rateReset, error: 'empty_result' }); return; }
      reply({ ok: true, status: res.status || 200, rateRemaining, rateReset, about });
    } catch (e) { reply({ ok: false, status: 0, error: (e && e.name) ? String(e.name) : 'network_error' }); }
  });

  /* v1.9.199 评论区巡检：用户点「立即召唤精灵」后才发的一次只读 GET。
   * 独立消息源 + 独立 nonce，与关系手帐的写操作通道完全隔离：复用同一套登录态
   * headers / origFetch，但只取 X 自己的 mentions REST 端点，回传原始 JSON 文本给
   * 隔离世界解析；MAIN world 不碰 DOM、不写存储、不发写操作。 */
  const RV_REQ = '__XAM_REVIEW_REQ__';
  const RV_RES = '__XAM_REVIEW_RES__';
  let rvNonce = '';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.source !== RV_REQ) return;
    if (d.type === 'arm') {
      if (!rvNonce && typeof d.nonce === 'string' && d.nonce) rvNonce = d.nonce; // 首 arm 胜出防页面脚本换 nonce；隔离侧发送前重 arm 同一 nonce，首 arm 丢失也能恢复
      return;
    }
    if (!rvNonce || d.nonce !== rvNonce) return;
    if (d.type === 'mentions') rvFetchMentions(d.reqId, d.timelineType);
    else if (d.type === 'tweetDetail') rvFetchTweetDetail(d.reqId, d.postId, d.cursor, d.timeoutMs);
    else if (d.type === 'like') rvFetchLike(d.reqId, d.tweetId);
  });
  // 响应回显 rvNonce（我方安全加固，原版无）：reply-review.js 验章+reqId 才消费
  const rvPost = (data) => { try { window.postMessage(Object.assign({ source: RV_RES }, data, { nonce: rvNonce }), location.origin); } catch (e) {} };

  /* 通知双路（对齐 XGuru 0.1.24 net-tap fetchNotifications）：
   * All 先 GraphQL NotificationsTimeline、失败再 REST all.json；
   * Mentions 先 REST mentions.json、失败再 GraphQL。无模板时 x-web
   * 硬编码 queryId 兜底。GraphQL 响应另喂 handleText 抽取推文条目，
   * REST 原始 JSON 回传隔离世界解析（形状不变）。 */
  async function rvFetchMentions(reqId, timelineType) {
    const done = (data) => rvPost(Object.assign({ type: 'mentionsResult', reqId }, data));
    const reqType = timelineType === 'All' ? 'All' : 'Mentions';
    const restUrl = (kind) => location.origin +
      '/i/api/2/notifications/' + kind + '.json?include_profile_interstitial_type=1' +
      '&include_blocking=1&include_blocked_by=1&include_followed_by=1&include_want_retweets=1' +
      '&include_mute_edge=1&include_can_dm=1&include_can_media_tag=1&include_ext_is_blue_verified=1' +
      '&include_ext_verified_type=1&include_ext_profile_image_shape=1&skip_status=1&cards_platform=Web-12' +
      '&include_cards=1&include_ext_alt_text=true&include_ext_limited_action_results=true' +
      '&include_quote_count=true&include_reply_count=1&tweet_mode=extended&include_ext_views=true&count=40';
    const fetchOnce = async (url) => {
      const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 20000);
      try {
        const res = await origFetch(url, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
        let rateRemaining = null, rateReset = null;
        try {
          const r = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-remaining'));
          if (Number.isFinite(r)) rateRemaining = r;
          const rr = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-reset'));
          if (Number.isFinite(rr)) rateReset = rr;
        } catch (e) {}
        const text = res && res.ok ? await res.text() : '';
        return { ok: !!(res && res.ok && text.length > 20), status: (res && res.status) || 0, body: text, rateRemaining, rateReset,
          error: res && res.ok ? '' : 'http_' + ((res && res.status) || 0) };
      } catch (e) {
        return { ok: false, status: 0, body: '',
          error: (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || e)))) ? 'timeout' : 'network' };
      } finally { clearTimeout(timer); }
    };
    const gqlUrl = () => {
      const tpl = xamRelayTpls.NotificationsTimeline;
      if (tpl) return xamReplayUrl('NotificationsTimeline', tpl,
        { timelineType: reqType, timeline_type: reqType, count: 40 });
      const spec = buildXWebNotifFallbackSpec(reqType, xamRelayTpls);
      return spec ? spec.url : '';
    };
    const viaGql = async () => {
      const url = gqlUrl();
      if (!url) return { ok: false, status: 0, body: '', error: 'no_template' };
      let r = await fetchOnce(url);
      // 0.1.29 net-tap：模板过期（api.x.com qid≠兜底）失败后补兜底一试
      const tpl = xamRelayTpls.NotificationsTimeline;
      if (!r.ok && tpl && isStaleXWebTemplate({ url: tpl }, XWEB_NOTIF_FALLBACK_QID)) {
        const spec = buildXWebNotifFallbackSpec(reqType, xamRelayTpls);
        if (spec && spec.url !== url) {
          const r2 = await fetchOnce(spec.url);
          if (r2.ok) { try { handleText(r2.body, spec.url); } catch (e) {} }
          if (r2.ok || r2.error !== 'no_template') r = r2;
        }
      }
      if (r.ok) { try { handleText(r.body, url); } catch (e) {} }
      return Object.assign({ via: 'graphql', timelineType: reqType }, r);
    };
    const viaRest = async () => {
      const kind = reqType === 'All' ? 'all' : 'mentions';
      let r = await fetchOnce(restUrl(kind));
      // X 偶发慢响应/连接被重置：网络类错误自动重试一次（原巡检口径）
      if (!r.ok && (r.error === 'timeout' || r.error === 'network')) {
        await new Promise((res2) => setTimeout(res2, 800));
        r = await fetchOnce(restUrl(kind));
      }
      return Object.assign({ via: 'rest', timelineType: reqType }, r);
    };
    const first = reqType === 'All' ? viaGql : viaRest;
    const second = reqType === 'All' ? viaRest : viaGql;
    let r = await first();
    if (!r.ok) {
      const r2 = await second();
      if (r2.ok || r2.error !== 'no_template') r = r2;
    }
    done(r);
  }
  /* 单帖巡检 TweetDetail 重放（对齐 XGuru 0.1.24 fetchPostRepliesForPatrol/
   * checkPatrolComment 的 requestTweetContextFromTap）：只读 GET、7500ms 超时、
   * 回传 ok/status/body/rateRemaining/rateReset，429 由隔离侧停翻页。
   * 0.1.26 net-tap：无模板时 x-web 硬编码 queryId 兜底
   * （buildXWebTweetDetailFallbackSpec），非 x-web 才返回 no_template。 */
  async function rvFetchTweetDetail(reqId, postId, cursor, timeoutMs) {
    const done = (data) => rvPost(Object.assign({ type: 'tweetDetailResult', reqId }, data));
    const pid = String(postId || '');
    if (!/^\d{1,25}$/.test(pid)) { done({ ok: false, status: 0, body: '', error: 'bad_post_id' }); return; }
    const tpl = xamRelayTpls.TweetDetail;
    const fallbackSpec = !tpl ? buildXWebTweetDetailFallbackSpec(pid, cursor, xamRelayTpls) : null;
    if (!tpl && !fallbackSpec) { done({ ok: false, status: 0, body: '', error: 'no_template' }); return; }
    const url = tpl
      ? xamReplayUrl('TweetDetail', tpl, { focalTweetId: pid, cursor: cursor ? String(cursor) : null })
      : fallbackSpec.url;
    const ms = Number(timeoutMs) > 0 ? Math.min(Number(timeoutMs), 30000) : 7500;
    const fetchDetail = async (u) => {
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, ms);
    try {
      const res = await origFetch(u, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
      let rateRemaining = null, rateReset = null;
      try {
        const r = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-remaining'));
        if (Number.isFinite(r)) rateRemaining = r;
        const rr = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-reset'));
        if (Number.isFinite(rr)) rateReset = rr;
      } catch (e) {}
      const text = res ? await res.text() : '';
      return { ok: !!(res && res.ok && text.length > 20), status: (res && res.status) || 0,
        body: res && res.ok ? text : '', rateRemaining, rateReset,
        error: res && res.ok ? '' : 'http_' + ((res && res.status) || 0) };
    } catch (e) {
      return { ok: false, status: 0, body: '',
        error: (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || e)))) ? 'timeout' : 'network' };
    } finally { clearTimeout(timer); }
    };
    let r = await fetchDetail(url);
    // 0.1.29 net-tap：TweetDetail 模板过期失败后补兜底一试
    if (!r.ok && tpl && isStaleXWebTemplate({ url: tpl }, XWEB_TWEET_DETAIL_FALLBACK_QID)) {
      const spec = buildXWebTweetDetailFallbackSpec(pid, cursor, xamRelayTpls);
      if (spec && spec.url !== url) {
        const r2 = await fetchDetail(spec.url);
        if (r2.ok) r = r2;
      }
    }
    done(r);
  }
  /* 单条点赞（对齐 XGuru 0.1.26 net-tap LIKE_SEND_REQ/DONE +
   * main.js requestTweetLike）：op 依次取捕获模板 → 资源计时 →
   * x-web 硬编码兜底；alreadyLiked（code 139）算成功；回传
   * ok/status/alreadyLiked/rateRemaining/rateReset/error。写操作只在
   * 隔离侧用户点击触发后经 nonce 通道进来，MAIN world 不自行发起。 */
  async function rvFetchLike(reqId, tweetId) {
    const done = (data) => rvPost(Object.assign({ type: 'likeResult', reqId, tweetId: String(tweetId || '') }, data));
    const cleanId = String(tweetId || '').trim();
    if (!/^\d+$/.test(cleanId)) { done({ ok: false, status: 400, error: 'missing_params' }); return; }
    const opMeta = capturedFavoriteTweet || findResourceFavoriteTweetOp() || buildXWebFavoriteTweetFallbackOp(xamRelayTpls);
    if (!opMeta || !opMeta.queryId) { done({ ok: false, status: 0, error: 'no_favorite_tweet_op' }); return; }
    const req = buildFavoriteTweetRequest(opMeta, cleanId);
    const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 12000);
    try {
      const res = await origFetch(req.url, {
        method: 'POST', credentials: 'include',
        headers: Object.assign({}, mutHeaders(), { 'content-type': 'application/json' }),
        body: JSON.stringify(req.payload), signal: ac && ac.signal,
      });
      let rateRemaining = null, rateReset = null;
      try {
        const r = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-remaining'));
        if (Number.isFinite(r)) rateRemaining = r;
        const rr = res.headers && res.headers.get && Number(res.headers.get('x-rate-limit-reset'));
        if (Number.isFinite(rr)) rateReset = rr;
      } catch (e) {}
      const text = res ? await res.text() : '';
      let j = null;
      try { j = JSON.parse(text || '{}'); } catch (e) { /* 保留状态码（原版口径） */ }
      const alreadyLiked = Boolean(
        Array.isArray(j && j.errors) &&
        j.errors.some((e) => Number(e && e.code) === 139 || /already favorited/i.test(String((e && e.message) || '')))
      );
      const favDone = Boolean(j && j.data && j.data.favorite_tweet === 'Done');
      if (((res && res.ok) && (favDone || alreadyLiked)) || (!(res && res.ok) && alreadyLiked)) {
        done({ ok: true, status: (res && res.status) || 200, alreadyLiked, rateRemaining, rateReset });
        return;
      }
      let errMsg = 'http_' + ((res && res.status) || 0);
      if (j && Array.isArray(j.errors) && j.errors[0] && j.errors[0].message) errMsg = String(j.errors[0].message);
      else if (res && res.ok) errMsg = 'invalid_response';
      done({
        ok: false, status: (res && res.status) || 0,
        rateLimited: Boolean(res && res.status === 429) || rateRemaining === 0,
        rateRemaining, rateReset, error: errMsg,
      });
    } catch (e) {
      done({ ok: false, status: 0, error: (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || e)))) ? 'timeout' : ((e && e.message) || 'network_error') });
    } finally { clearTimeout(timer); }
  }
  /* v1.9.201 写作分身：按 handle 拉取对标账号近期推文，用本页自己发出的 UserTweets
   * 查询模板原样重放（只换 screen_name / count），登录态 headers 复用 mutHeaders()。
   * 独立消息源 + 独立 nonce，与关系手帐写通道、巡检通道完全隔离；只发只读 GET，
   * 回传原始 JSON 文本给隔离世界解析，MAIN world 不碰 DOM、不写存储。 */
  const BM_REQ = '__XAM_BENCH_REQ__';
  const BM_RES = '__XAM_BENCH_RES__';
  let bmNonce = '';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.source !== BM_REQ) return;
    if (d.type === 'arm') {
      if (!bmNonce && typeof d.nonce === 'string' && d.nonce) bmNonce = d.nonce; // 首 arm 胜出防页面脚本换 nonce；拉取前重 arm 同一 nonce，首 arm 丢失也能恢复
      return;
    }
    if (!bmNonce || d.nonce !== bmNonce) return;
    if (d.type === 'fetch') bmFetchUserTweets(d.reqId, d.handle);
  });
  // 响应回显 bmNonce（我方安全加固，原版无）：benchmarks-ui.js 验章+reqId 才落盘
  const bmPost = (data) => { try { window.postMessage(Object.assign({ source: BM_RES }, data, { nonce: bmNonce }), location.origin); } catch (e) {} };

  const bmInFlight = {};
  async function bmFetchUserTweets(reqId, handle) {
    const done = (data) => bmPost(Object.assign({ type: 'fetchResult', reqId }, data));
    const h = String(handle || '').replace(/^@+/, '').trim();
    if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) { done({ ok: false, error: 'bad_handle' }); return; }
    const low = h.toLowerCase();
    const flightKey = low;
    if (bmInFlight[flightKey]) { bmInFlight[flightKey].push(done); return; }
    const waiters = [done]; bmInFlight[flightKey] = waiters;
    const finish = (data) => { delete bmInFlight[flightKey]; waiters.forEach((fn) => { try { fn(data); } catch (e) {} }); };
    // 十八轮收尾 B 区残差：对标抓取回传限流头（商店版 core/store.js
    // updateRateLimit remaining≤2 提前闸），隔离侧 rateGateUntil 消费。
    let rateRemaining = null, rateReset = null;
    const fetchText = async (target) => {
      const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 15000);
      try {
        const res = await origFetch(target, { credentials: 'include', headers: mutHeaders(), signal: ac && ac.signal });
        try {
          // 缺头时 headers.get 回 null，Number(null)===0 会误报剩余 0
          // 触发限流闸；原版 net-tap 只在头存在时更新 lastRem/lastReset。
          const rh = res && res.headers && res.headers.get && res.headers.get('x-rate-limit-remaining');
          if (rh != null && rh !== '' && Number.isFinite(Number(rh))) rateRemaining = Number(rh);
          const rrh = res && res.headers && res.headers.get && res.headers.get('x-rate-limit-reset');
          if (rrh != null && rrh !== '' && Number.isFinite(Number(rrh))) rateReset = Number(rrh);
        } catch (e) {}
        const text = res ? await res.text() : '';
        return { res, text };
      } finally { clearTimeout(timer); }
    };
    let profile = null, userId = '', lastErr = ''; const errs = []; const noteErr = (e) => { if (e && errs.indexOf(e) < 0) errs.push(e); lastErr = errs.join(' / '); };
    // 第十七轮 B：整链总时限 35s（调用方 20s+重试 20s 内收尾）；此前各兜底
    // 15s 串行叠加可超 2 分钟，UI 已报超时底层还在逐个撞接口。
    const bmDeadline = Date.now() + 35000;
    const bmExpired = () => Date.now() > bmDeadline;
    // ① v1.1 users/show 秒拿 id+资料：不依赖 GraphQL queryId 发现
    // （UserByScreenName 无兜底编号、首页无模板时反查必然失败，是此前空白主因）
    try {
      const r = await fetchText(location.origin + '/i/api/1.1/users/show.json?screen_name=' + encodeURIComponent(h));
      if (r.res && r.res.ok) {
        const j = JSON.parse(r.text);
        if (j && String(j.screen_name || '').toLowerCase() === low) {
          userId = String(j.id_str || j.id || '');
          // bio/website：原版 net-tap parseUserByScreenName 展开
          // extractAuthorRecordFromNode（bio/website{label,url}）；users/show 同形补齐。
          const siteUrl = j.entities && j.entities.url && Array.isArray(j.entities.url.urls)
            && j.entities.url.urls[0] && j.entities.url.urls[0].expanded_url || '';
          profile = { handle: j.screen_name, name: j.name || '', avatar: j.profile_image_url_https || '',
            followers: Number(j.followers_count) || 0, userId, protected: !!j.protected,
            bio: capG(String(j.description || ''), 1200),
            ...(siteUrl ? { website: { label: siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '').slice(0, 120), url: String(siteUrl).slice(0, 500) } } : {}) };
        }
      } else {
        noteErr('users_show_http_' + (r.res && r.res.status));
        if (r.res && r.res.status === 429) { finish({ ok: false, status: 429, error: 'rate_limited', profile, rateRemaining, rateReset }); return; } // 第十七轮 B：限流不再换通道连撞
      }
    } catch (e) { noteErr('users_show_' + String((e && e.message) || e)); }
    if (!userId) {
      // users/show 已下线时走页面同款 UserByScreenName：优先原样重放捕获模板（只换 screen_name）
      try {
        let tpl = mutUserTpl || mutPerfTpls().UserByScreenName || '';
        let url = '';
        if (tpl) {
          // Relay 模板保留 PV 只换 screenName（对齐 XGuru 0.1.24 mergeTemplateVariables）
          url = xamReplayUrl('UserByScreenName', tpl,
            { screenName: h, screen_name: h, withSafetyModeUserFields: true });
        } else {
          const qid = await mutDiscoverQidOp('UserByScreenName', false);
          if (qid) url = location.origin + '/i/api/graphql/' + qid + '/UserByScreenName?variables=' +
            encodeURIComponent(JSON.stringify({ screen_name: h, withSafetyModeUserFields: true })) +
            '&features=' + encodeURIComponent(JSON.stringify(mutFeatures())) +
            '&fieldToggles=' + encodeURIComponent(JSON.stringify({ withAuxiliaryUserLabels: false }));
        }
        if (url) {
          const r = await fetchText(url);
          if (r.res && r.res.ok) {
            const j = JSON.parse(r.text);
            const res0 = xamUserResult(j);
            if (res0 && res0.userId && String(res0.handle).toLowerCase() === low) {
              userId = res0.userId;
              // 同原版 parseUserByScreenName：作者记录展开在前（bio/website/
              // protected/userId），显式字段覆盖。
              profile = { ...(extractAuthorRecordFromNode(res0.raw) || {}),
                handle: res0.handle, name: res0.name || '',
                avatar: res0.avatar || '',
                followers: Number(res0.followers) || 0, userId, protected: !!res0.protected };
            }
          } else {
            noteErr('user_by_screen_name_http_' + (r.res && r.res.status));
            if (r.res && r.res.status === 429) { finish({ ok: false, status: 429, error: 'rate_limited', profile, rateRemaining, rateReset }); return; }
            }
        }
      } catch (e) { noteErr('user_by_screen_name_' + String((e && e.message) || e)); }
    }
    if (!userId) userId = await mutUserIdByHandle(h);
    // ② GraphQL UserTweets（带浏览量）：候选编号逐个试，400/404 换下一个/重发现
    if (userId && !bmExpired()) {
      // 优先原样重放页面自己的 UserTweets 模板（features/fieldToggles 全保留，只换 userId/count）
      if (mutTwTpl) {
        try {
          const r = await fetchText(xamReplayUrl('UserTweets', mutTwTpl,
            { userId: String(userId), count: 40 }));
          if (r.res && r.res.ok && r.text.length > 20 && r.text.indexOf('full_text') >= 0) {
            finish({ ok: true, status: r.res.status, body: r.text, profile, rateRemaining, rateReset }); return;
          }
          noteErr('usertweets_tpl_http_' + (r.res && r.res.status));
          if (r.res && r.res.status === 429) { finish({ ok: false, status: 429, error: 'rate_limited', profile, rateRemaining, rateReset }); return; }
        } catch (e) { noteErr('usertweets_tpl_' + String((e && e.message) || e)); }
      }
      const tried = {};
      let qid = await mutDiscoverQidOp('UserTweets', false);
      for (let attempt = 0; attempt < 4 && qid && !tried[qid] && !bmExpired(); attempt++) {
        tried[qid] = 1;
        const vars = { userId: String(userId), count: 40, includePromotedContent: true,
          withQuickPromoteEligibilityTweetFields: true, withVoice: true };
        const url = location.origin + '/i/api/graphql/' + qid + '/UserTweets?variables=' +
          encodeURIComponent(JSON.stringify(vars)) + '&features=' +
          encodeURIComponent(JSON.stringify(mutTweetFeatures())) +
          '&fieldToggles=' + encodeURIComponent(JSON.stringify({ withArticlePlainText: false }));
        try {
          const r = await fetchText(url);
          if (r.res && r.res.ok && r.text.length > 20 && r.text.indexOf('full_text') >= 0) {
            finish({ ok: true, status: r.res.status, body: r.text, profile, rateRemaining, rateReset }); return;
          }
          noteErr('usertweets_http_' + (r.res && r.res.status));
          if (r.res && r.res.status === 429) { finish({ ok: false, status: 429, error: 'rate_limited', profile, rateRemaining, rateReset }); return; }
        } catch (e) { noteErr('usertweets_' + String((e && e.message) || e)); }
        qid = mutQidNext('UserTweets', qid) || await mutDiscoverQidOp('UserTweets', true);
      }
    }
    // ③ v1.1 时间线兜底：按 screen_name 直拉，不需要 id/编号，保证秒存
    for (const key of (userId ? ['user_id=' + encodeURIComponent(userId), 'screen_name=' + encodeURIComponent(h)] : ['screen_name=' + encodeURIComponent(h)])) {
    if (bmExpired()) break;
    try {
      const url = location.origin + '/i/api/1.1/statuses/user_timeline.json?' + key +
        '&count=40&include_rts=1&exclude_replies=false&tweet_mode=extended';
      const r = await fetchText(url);
      if (r.res && r.res.ok && r.text.length > 20) {
        const arr = JSON.parse(r.text);
        if (Array.isArray(arr) && arr.length) { finish({ ok: true, status: r.res.status, body: r.text, profile, rateRemaining, rateReset }); return; }
        noteErr('timeline_empty');
      } else noteErr('timeline_http_' + (r.res && r.res.status));
      if (r.res && r.res.status === 429) { finish({ ok: false, status: 429, error: 'rate_limited', profile, rateRemaining, rateReset }); return; }
    } catch (e) { noteErr('timeline_' + String((e && e.message) || e)); }
    }
    finish({ ok: false, status: 0, error: bmExpired() ? 'timeout' : (lastErr || 'fetch_failed'), profile, rateRemaining, rateReset });
  }

  // 让 ISOLATED 侧能读到自己的数字 id（用于 Following 查询），由 content.js 检测登录后写入
  window.__xamSetSelfId = (id) => { window.__xamSelfId = String(id || ''); };

  window.addEventListener('pagehide', flush);

  /* v1.9.202 热点主动同步（对齐 XGuru radar）：独立 nonce 通道，重放本页自己发出的
   * HomeTimeline 只读查询，响应照常走 handleText → __XAM_TWEETS__ 进入雷达。
   * headers 只在内存快照，不落盘、不传出；不发写操作、不碰其他接口。 */
  const HOT_REQ = '__XAM_HOT_REQ__';
  const HOT_RES = '__XAM_HOT_RES__';
  let hotNonce = '';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.source !== HOT_REQ) return;
    if (d.type === 'arm') {
      if (!hotNonce && typeof d.nonce === 'string' && d.nonce) hotNonce = d.nonce; // 首 arm 胜出；发送前重 arm 同一 nonce，首 arm 丢失也能恢复
      return;
    }
    if (!hotNonce || d.nonce !== hotNonce) return;
    if (d.type === 'restore') {
      // 从存储恢复的脱敏模板（无 headers），重放时补内存认证头
      if (d.tpl && d.tpl.url) { try { const u = new URL(d.tpl.url, location.origin);
        if (u.protocol === 'https:' && !u.username && !u.password && /(^|\.)(x\.com|twitter\.com)$/.test(u.hostname.replace(/\.$/, '')) &&
          /\/(i\/api\/)?graphql\/[^/]+\/(HomeTimeline|HomeLatestTimeline)$/i.test(u.pathname) &&
          /^(GET|POST)$/i.test((d.tpl.init && d.tpl.init.method) || 'GET')) {
          const rop = d.op === 'HomeLatestTimeline' ? 'HomeLatestTimeline' : 'HomeTimeline';
          if (!hotTpls[rop] || !hotTpls[rop].headers) hotTpls[rop] = { url: stripCursorUrl(d.tpl.url), init: { method: (d.tpl.init && d.tpl.init.method) || 'GET', ...(d.tpl.init && typeof d.tpl.init.body === 'string' ? { body: stripCursorBody(d.tpl.init.body) } : {}) }, op: rop, headers: hotTpls[rop] && hotTpls[rop].headers };
          hotTpl = hotTpls.HomeTimeline || hotTpls.HomeLatestTimeline || hotTpl;
          }
        } catch (e) {} }
      return;
    }
    if (d.type !== 'sync') return;
    hotTpl = hotTpls.HomeTimeline || hotTpls.HomeLatestTimeline || hotTpl;
    (async () => {
      // 商店版 net-tap.js:976-1000：无捕获模板时不直接放弃——先从资源计时捞
      // 注入前已发出的 HomeTimeline 请求，再用页面脚本发现的 queryId 自建
      // HomeTimeline 查询（variables 原版口径 count:20/launch）。此前咱们
      // 无模板即回 no-template，面板不在首页打开/错过首请求就永远刷不出热点。
      if (!hotTpl || !hotTpl.url) {
        try {
          const perf = mutPerfTpls();
          const perfUrl = perf.HomeTimeline || perf.HomeLatestTimeline;
          if (perfUrl) captureHotTpl(perfUrl, 'GET', '', null);
          hotTpl = hotTpls.HomeTimeline || hotTpls.HomeLatestTimeline || hotTpl;
        } catch (e) {}
      }
      const buildHotUrl = (qid) => location.origin + '/i/api/graphql/' + qid + '/HomeTimeline?variables=' +
        encodeURIComponent(JSON.stringify({
          count: 20, includePromotedContent: true, latestControlAvailable: true,
          requestContext: 'launch', withCommunity: true,
        })) + '&features=' + encodeURIComponent(JSON.stringify(mutFeatures()));
      const replay = async (url, init) => {
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const killT = ac ? setTimeout(() => { try { ac.abort(); } catch (e) {} }, 15000) : 0;
        if (ac) init.signal = ac.signal;
        try {
          const res = await origFetch(url, init);
          const text = res && res.ok ? await res.text() : ''; // 定时器覆盖 body，防挂起永不回 done
          return { res, text };
        } finally { if (killT) clearTimeout(killT); }
      };
      try {
        let url = hotTpl && hotTpl.url;
        let init = null;
        if (url) {
          init = Object.assign({}, hotTpl.init || {});
          delete init.signal;
          init.credentials = 'include'; // api 主机跨源也带 cookie（原版 withCredentials）
          if (!init.headers && hotTpl.headers) init.headers = hotTpl.headers;
          if (!init.headers) init.headers = mutHeaders(); // 恢复模板无 headers 时补内存认证头
        } else {
          const qid = await mutDiscoverQidOp('HomeTimeline', false);
          if (!qid) {
            try { window.postMessage({ source: HOT_RES, type: 'done', nonce: hotNonce, reqId: d.reqId, ok: false, reason: 'no-template' }, location.origin); } catch (e) {}
            return;
          }
          url = buildHotUrl(qid);
          init = { method: 'GET', credentials: 'include', headers: mutHeaders() };
        }
        let { res, text } = await replay(url, init);
        if (res && (res.status === 400 || res.status === 404) && !(hotTpl && hotTpl.url)) {
          // 自建编号失效：强制重发现一次再试（与关系梳理同口径）
          const fresh = await mutDiscoverQidOp('HomeTimeline', true);
          if (fresh && buildHotUrl(fresh) !== url) {
            url = buildHotUrl(fresh);
            ({ res, text } = await replay(url, { method: 'GET', credentials: 'include', headers: mutHeaders() }));
          }
        }
        if (text) {
          handleText(text, url);  // 与被动捕获同一条解析/投递链路
          captureHotTpl(url, 'GET', '', null); // 自建成功即落模板，下次直接重放
        }
        let rateResetSec = 0;
        try { const h = res && res.headers && res.headers.get && (res.headers.get('x-rate-limit-reset') || res.headers.get('retry-after')); rateResetSec = Number(h) || 0; } catch (e) {}
        try { window.postMessage({ source: HOT_RES, type: 'done', nonce: hotNonce, reqId: d.reqId, ok: !!(res && res.ok), status: res && res.status || 0, rateResetSec }, location.origin); } catch (e) {}
      } catch (e) {
        try { window.postMessage({ source: HOT_RES, type: 'done', nonce: hotNonce, reqId: d.reqId, ok: false, reason: 'network', error: String((e && e.message) || e) }, location.origin); } catch (e2) {}
      }
    })();
  });

  // 供面板诊断读取
  window.__xamStats = () => ({ respCount, hitCount, tweetCount });
})();
