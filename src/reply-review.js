/* 评论巡检 · X 页面自动发现 + AI 草拟 + 页面内审查（干净室自写）
 * 自动巡检（默认开，可关）：在首页/通知页按设置间隔只读抓一次 mentions，
 * 有未回复评论才弹探头提醒；手动巡检走同一抓取链。AI 只走用户自填接口。
 * 绝不自动发送：草稿只供用户逐条审查，决定权始终在用户手上。 */
(function () {
  'use strict';
  if (window.__xamReplyReview) return;
  window.__xamReplyReview = true;
  const R = window.XAM && window.XAM.ReplyReviewCore;
  if (!R) return;
  const KEY = 'xam_reply_review_v1';
  const SETTINGS_KEY = 'xam_settings_v1';
  const SRC = '__XAM_TWEETS__';
  const SPRITE = 'src/assets/ai-wizard.svg';
  const t = (s) => { try { return window.XAM && window.XAM.t ? window.XAM.t(s) : s; } catch (e) { return s; } };
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  const low = (s) => String(s || '').trim().replace(/^@+/, '').toLowerCase();
  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const nextMidnight = (ms) => { const d = new Date(ms); d.setHours(24, 0, 0, 0); return d.getTime(); };
  // 免打扰 today = max(次日零点, now+4h)（缺陷#31，照原版 calcSnoozeUntil）
  const snoozeUntil = (kind, ms) => kind === 'today' ? Math.max(nextMidnight(ms), ms + 4 * 3600000) : ms + 2 * 3600000;
  const uiLang = () => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang && window.XAM.I18n.getLang(); return l === 'en' || l === 'ja' ? l : 'zh'; } catch (e) { return 'zh'; } };
  const L3 = (zh, en, ja) => { const l = uiLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; }; // 新文案内联三语（EN 照原版 view.js L()）

  let selfHandle = '';
  let settings = {}; let aiCfg = {};
  let state = { handledIds: [], blacklist: [], stats: { reply: 0, ignore: 0, skip: 0, block: 0 }, repliedIds: [], repliedLog: [], unknownIds: [], mutedUntil: 0, lastPeekAt: 0, peekDay: '', peekCount: 0 };
  let candidates = new Map();
  let pendingIngest = []; // selfHandle 未识别前到达的被动数据先暂存，识别后回放（否则 mentionsMe 全丢）
  let myPosts = new Set();
  let replied = new Set();
  let scanTimer = null;
  let scanning = false;
  let summoning = false;
  let currentItems = [];
  let reviewSending = false;
  // 批量回复飞行动画（商店版 reply-flight.js）：领飞 reveal + 发送跟随 mount，
  // 动画不 gate 发送；flightState 为活对象，原版 depart 定时器读最新状态判 done。
  let rgFlight = null;
  let stopRgReveal = null;
  const flightState = { modalOpen: false, stopRequested: false, loading: false, sending: false, finished: false, pendingCount: 0, noticeKind: '' };
  let reviewStopRequested = false;
  let reviewFinished = false;
  let reviewNotice = '';
  let reviewNoticeKind = '';
  // 0.1.26 main.js：rgScanSeq 代际守卫 + grokDraftInFlight + finishedWhileClosed
  let patrolScanSeq = 0;
  let draftInFlight = false;
  let finishedWhileClosed = false;
  let muteMenuOpen = false;
  let filteredBlacklistCount = 0;
  let repliedItems = []; // 本轮扫描发现的已回复条目（审查弹窗「已回复 N 条」展开区）
  let repliedOpen = false;
  const ownReplyByParent = new Map(); // parentId -> {text,url} 本人回复原文，查看回复用
  let lastReplySentAt = 0; // 单条连发也走随机间隔，防机器人识别
  let nextReplyDelayMs = 0;
  // 待审查草稿数变化 → 通知工作台巡检按钮显示/隐藏小蓝点（零额外请求）
  function notifyPending() {
    try {
      window.dispatchEvent(new CustomEvent('xam_review_pending', { detail: { count: pendingReplyCount() } }));
    } catch (e) {}
  }
  function pendingReplyCount() {
    return (currentItems || []).filter((it) => it && it.decision === 'reply' && it.sendStatus !== 'sent').length;
  }
  let root = null;
  let modalReturnFocus = null;
  let modalClosed = false;
  let savedOverflow = null;
  function lockScroll() { try { if (savedOverflow == null && document.documentElement && document.documentElement.style) { savedOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; } } catch (e) {} }
  function unlockScroll() { try { if (savedOverflow != null && document.documentElement && document.documentElement.style) document.documentElement.style.overflow = savedOverflow; } catch (e) {} savedOverflow = null; }
  function rememberFocus() { lockScroll();
    const a = document.activeElement;
    if (a && a !== document.body && !(root && root.contains(a))) modalReturnFocus = a;
  }
  function closeModal(host) {
    // 0.1.26：单帖巡检 loading/sending 中关窗保留 postScope，完成后
    // finishedWhileClosed，下次点「一键全部回复」直接重开结果；否则清 scope。
    const keepPostInFlight = Boolean(postScope && (scanning || reviewSending));
    if (postScope && !keepPostInFlight) resetPostScopeState();
    else if (!postScope) finishedWhileClosed = false; // 非单帖关窗保留草稿（原口径）
    modalClosed = true; unlockScroll(); stopScanCanvas(); stopRgReveal && stopRgReveal(); if (rgFlight) rgFlight.stop();
    if (host) host.innerHTML = ''; // 关闭即时隐藏，对齐原版（无退场动画）
    muteMenuOpen = false;
    const back = modalReturnFocus; modalReturnFocus = null;
    if (back && back.isConnected && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (document.addEventListener) document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !root || !root.querySelector('[aria-modal="true"]')) return;
    if (reviewSending) reviewStopRequested = true;
    closeModal(root);
  }, true);
  let nowBtn = null;
  const toastTimers = new Map();

  function loadState() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY, SETTINGS_KEY, 'xam_data_v1', 'xam_ai_cfg_v1'], (r) => {
          let lastErr = null;
          try { lastErr = chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (lastErr || !r) { resolve(false); return; } // 读失败保留内存态，禁止按空数据重置后整包覆盖
          const savedAll = (r && r[KEY]) || {};
          const data0 = r && r.xam_data_v1;
          const self0 = data0 && data0.self ? low(data0.self) : selfHandle;
          // 账号隔离（缺陷#11）：优先读本账号分账；无分账时旧 flat 数据归当前账号
          const saved = (self0 && savedAll.byAccount && savedAll.byAccount[self0]) || savedAll;
          state = Object.assign({}, state, saved);
          state._account = self0 || saved._account || '';
          if (savedAll.byAccount) state.byAccount = savedAll.byAccount;
          state.handledIds = Array.isArray(saved.handledIds) ? saved.handledIds : [];
          state.blacklist = R.normBlacklist ? R.normBlacklist(saved.blacklist) : (Array.isArray(saved.blacklist) ? saved.blacklist : []);
          state.repliedIds = Array.isArray(saved.repliedIds) ? saved.repliedIds : [];
          state.repliedLog = Array.isArray(saved.repliedLog) ? saved.repliedLog.slice(-100) : [];
          state.unknownIds = Array.isArray(saved.unknownIds) ? Array.from(new Set(saved.unknownIds.map(String))).slice(-400) : [];
          state.stats = Object.assign({ reply: 0, ignore: 0, skip: 0, block: 0 }, saved.stats || {});
          replied = new Set(state.repliedIds.map(String));
          settings = (r && r[SETTINGS_KEY]) || {}; aiCfg = (r && r.xam_ai_cfg_v1 && typeof r.xam_ai_cfg_v1 === 'object') ? r.xam_ai_cfg_v1 : aiCfg;
          const data = r && r.xam_data_v1;
          const nextSelf = data && data.self ? low(data.self) : '';
          if (nextSelf && nextSelf !== selfHandle) {
            // 切号后旧账号候选/草稿不能串到新账号；首次识别则回放暂存的被动数据
            if (selfHandle) { candidates = new Map(); myPosts = new Set(); currentItems = []; }
            selfHandle = nextSelf;
            if (pendingIngest.length) { const buf = pendingIngest; pendingIngest = []; buf.forEach(ingest); }
          }
          resolve(true);
        });
      } catch (e) { resolve(false); }
    });
  }

  function recordReplied(item, replyText, replyUrl) {
    if (!item || !item.id) return;
    const id = String(item.id);
    const own = ownReplyByParent.get(id) || {};
    const rec = {
      id: id,
      authorHandle: String(item.authorHandle || item.author || ''),
      authorName: String(item.authorName || item.authorHandle || item.author || ''),
      text: String(item.text || '').slice(0, 500),
      parentText: String(item.parentText || '').slice(0, 300),
      replyText: String(replyText || item.replyText || own.text || '').slice(0, 500),
      replyUrl: String(replyUrl || own.url || ''),
      url: String(item.url || (item.authorHandle ? 'https://x.com/' + item.authorHandle + '/status/' + id : '')),
      createdAt: Number(item.createdAt) || 0,
      ts: Date.now(),
    };
    if (!Array.isArray(state.repliedLog)) state.repliedLog = [];
    state.repliedLog = state.repliedLog.filter((x) => String(x && x.id) !== id);
    state.repliedLog.push(rec);
    state.repliedLog = state.repliedLog.slice(-100);
    repliedItems = repliedItems.filter((x) => String(x.id) !== id);
    repliedItems.unshift(rec);
  }
  function recordUnknown(item) {
    if (!item || !item.id) return;
    const id = String(item.id);
    if (!Array.isArray(state.unknownIds)) state.unknownIds = [];
    if (state.unknownIds.indexOf(id) < 0) state.unknownIds.push(id);
    state.unknownIds = state.unknownIds.slice(-400);
    saveState();
  }
  let saveChain = Promise.resolve();
  function saveState(opts) {
    state.repliedIds = Array.from(replied).slice(-400);
    if (Array.isArray(state.unknownIds)) state.unknownIds = Array.from(new Set(state.unknownIds.map(String))).slice(-400);
    if (Array.isArray(state.repliedLog)) state.repliedLog = state.repliedLog.slice(-100);
    state._account = selfHandle || state._account || '';
    const snapshot = JSON.parse(JSON.stringify(state));
    // 写前合并：与 options/workbench 三写者竞态时并集账本，不整包覆盖对方新写入
    saveChain = saveChain.then(() => new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY], (r) => {
          if (chrome.runtime && chrome.runtime.lastError) { resolve(false); return; } // 读失败不整包写回
          const merged = R.mergePatrolState ? R.mergePatrolState(r && r[KEY], snapshot, opts || {}) : snapshot;
          chrome.storage.local.set({ [KEY]: merged }, () => resolve(!(chrome.runtime && chrome.runtime.lastError)));
        });
      } catch (e) { resolve(false); }
    }));
    return saveChain;
  }

  function onNotificationsRoute() {
    return /^\/notifications(?:[/?#]|$)/i.test(location.pathname) || /^\/i\/notifications(?:[/?#]|$)/i.test(location.pathname);
  }

  /* v1.9.199 巡检抓取：独立 nonce 桥（与关系手帐写通道隔离），只在用户主动巡检时发一次
   * 只读 GET mentions，不再跳转页面。解析在隔离世界做，MAIN world 只回传 JSON 文本。 */
  const RV_REQ = '__XAM_REVIEW_REQ__';
  const RV_RES = '__XAM_REVIEW_RES__';
  const RV_NONCE = (() => {
    try { return crypto.randomUUID(); } catch (e) {}
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  })();
  const rvPost = (data) => {
    try {
      // 每次发送前重新 arm：首个 arm 可能在 MAIN 侧监听器就绪前发出而丢失，
      // 只 arm 一次会让之后所有 mentions 请求因 nonce 不符被静默丢弃（探头永不弹）。
      window.postMessage({ source: RV_REQ, type: 'arm', nonce: RV_NONCE }, location.origin);
      window.postMessage(Object.assign({ source: RV_REQ, nonce: RV_NONCE }, data), location.origin);
    } catch (e) {}
  };
  try { window.postMessage({ source: RV_REQ, type: 'arm', nonce: RV_NONCE }, location.origin); } catch (e) {}
  let rvSeq = 0;
  const rvWaiters = new Map();
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== RV_RES || (ev.data.type !== 'mentionsResult' && ev.data.type !== 'tweetDetailResult' && ev.data.type !== 'likeResult')) return;
    const cb = rvWaiters.get(ev.data.reqId);
    if (!cb) return;
    rvWaiters.delete(ev.data.reqId);
    cb(ev.data);
  });
  function fetchMentions() {
    return new Promise((resolve) => {
      const reqId = ++rvSeq;
      const timer = setTimeout(() => { rvWaiters.delete(reqId); resolve({ ok: false, error: 'timeout' }); }, 25000); // 注入侧单次 fetch 20s，隔离侧等待须更长，否则慢响应被误判超时丢弃
      rvWaiters.set(reqId, (data) => { clearTimeout(timer); resolve(data || { ok: false }); });
      rvPost({ type: 'mentions', reqId });
    });
  }

  /** 从 X 的 mentions REST 响应里抽 @我 / 回复我的评论，输出 collectCandidates 需要的字段。 */
  function parseMentionsJson(text) {
    const out = [];
    let json;
    try { json = JSON.parse(text); } catch (e) { return out; }
    const byId = new Map();
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      // REST v2 的 tweet 对象：id_str / text / user / created_at / in_reply_to_status_id_str
      if (node.id_str && typeof node.text === 'string' && node.user) {
        byId.set(String(node.id_str), node);
      }
      for (const k in node) { if (k !== 'user' && k !== 'entities') visit(node[k]); }
    };
    visit(json);
    // /i/api/2/notifications/mentions.json 实际返回 globalObjects{tweets,users}：
    // tweet 只有 user_id_str、作者在 users 表里，旧解析只认 node.user 对象会全丢。
    const go = json && json.globalObjects;
    if (go && go.tweets && typeof go.tweets === 'object') {
      const users = (go.users && typeof go.users === 'object') ? go.users : {};
      for (const tid of Object.keys(go.tweets)) {
        const tw = go.tweets[tid];
        if (!tw || typeof tw !== 'object') continue;
        const u = users[String(tw.user_id_str || tw.user_id || '')] || {};
        byId.set(String(tw.id_str || tid), Object.assign({}, tw, {
          id_str: String(tw.id_str || tid),
          text: tw.full_text || tw.text || '',
          user: { screen_name: u.screen_name || '', name: u.name || '',
            profile_image_url_https: u.profile_image_url_https || u.profile_image_url || '' },
        }));
      }
    }
    const myLow = low(selfHandle);
    for (const tw of byId.values()) {
      const author = low(tw.user && (tw.user.screen_name || tw.user.screenName));
      if (!author) continue;
      const txt = String(tw.full_text || tw.text || '');
      const parentId = String(tw.in_reply_to_status_id_str || tw.in_reply_to_status_id || '');
      if (myLow && author === myLow) {
        // 本人回复原文留档：审查弹窗已回复区「查看回复」靠它，不再只记一个 id
        if (parentId) ownReplyByParent.set(parentId, { text: txt, url: 'https://x.com/' + author + '/status/' + tw.id_str });
        continue;
      }
      const mentionsMeFlag = myLow ? new RegExp('(?:^|[^A-Za-z0-9_])@' + myLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^A-Za-z0-9_])', 'i').test(txt) : false;
      const parentHandle0 = low(tw.in_reply_to_screen_name || '');
      const parentTw = parentId && byId.has(parentId) ? byId.get(parentId) : null;
      const parentAuthor = parentTw ? low(parentTw.user && (parentTw.user.screen_name || parentTw.user.screenName)) : '';
      // targetsMe 严格判定（缺陷#32）：@我 / 父帖作者是我 / 回复对象是我；
      // 仅有 parentId（在回复别人）不算冲我来，直接丢弃
      const targetsMeFlag = mentionsMeFlag || (myLow && parentHandle0 === myLow) || (myLow && parentAuthor === myLow);
      if (!targetsMeFlag) continue;
      const parentText = parentTw ? String(parentTw.full_text || parentTw.text || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      const ts = Date.parse(tw.created_at || '') || R.snowflakeMs(String(tw.id_str));
      // 引用帖背景：quoted_status_id_str 指向同批 tweets 表里的被引用帖（取不到不编造）
      let quoted = null;
      const quotedId = String(tw.quoted_status_id_str || tw.quoted_status_id || '');
      if (quotedId && byId.has(quotedId)) {
        const q = byId.get(quotedId);
        const qHandle = low(q.user && (q.user.screen_name || q.user.screenName));
        const qText = String(q.full_text || q.text || '');
        if (qText) quoted = { handle: qHandle, text: qText };
      }
      // 回复对象：in_reply_to_screen_name + entities 里的 @提及（去掉作者本人）
      const replyToHandles = [];
      const pushHandle = (h) => { const x = low(h); if (x && x !== author && replyToHandles.indexOf(x) < 0 && replyToHandles.length < 5) replyToHandles.push(x); };
      pushHandle(tw.in_reply_to_screen_name);
      const mentions = tw.entities && Array.isArray(tw.entities.user_mentions) ? tw.entities.user_mentions : [];
      mentions.forEach((m) => pushHandle(m && m.screen_name));
      out.push({
        id: String(tw.id_str), authorHandle: author,
        authorName: String((tw.user && tw.user.name) || author).slice(0, 80),
        authorAvatar: String((tw.user && (tw.user.profile_image_url_https || tw.user.profile_image_url)) || '').replace(/_normal(\.(?:png|jpe?g|webp))$/i, '_big$1'),
        text: txt, targetsMe: true, createdAt: ts, parentText,
        parentId, parentHandle: parentHandle0 || parentAuthor,
        replyToHandles, quoted,
        url: 'https://x.com/' + author + '/status/' + tw.id_str,
      });
    }
    return out;
  }

  function scanErrorText(code) {
    const c = String(code || '');
    if (c === 'timeout' || /abort/i.test(c)) return t('扫描超时，X 响应太慢，请稍后重新扫描');
    if (/^http_429/.test(c)) return t('X 暂时限流，请过几分钟再扫描');
    if (/^http_/.test(c)) return t('X 返回异常，暂时扫描不到，请稍后重新扫描');
    if (c && !/^[a-z_]+$/i.test(c)) return c;
    return t('巡检失败，请重试');
  }

  function ensureSelfHandle() {
    if (selfHandle) return selfHandle;
    try { const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]'); const m = a && /\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/.exec(a.getAttribute('href') || ''); if (m) selfHandle = low(m[1]); } catch (e) {}
    return selfHandle;
  }
  async function scanMentions() {
    try {
      await loadState(); ensureSelfHandle();
      if (!selfHandle) { showScanResult({ error: t('尚未识别当前账号，请刷新页面后重试') }); return; }
      const res = await fetchMentions();
      if (!res || !res.ok || !res.body) {
        // 抓取失败时回退到页面已捕获的候选，明明有未回复评论不该直接报失败。
        if (candidates.size) { await scan(true, Array.from(candidates.values())); return; }
        showScanResult({ error: scanErrorText(res && res.error) });
        return;
      }
      const parsed = parseMentionsJson(res.body);
      await scan(true, parsed.concat(Array.from(candidates.values())));
    } finally { summoning = false; }
  }

  /** 工作台召唤：显示扫描中舞台 → 只读抓取 mentions → 三段式结果。全程不跳页。 */
  function startSummonScan() {
    if (scanning || summoning) { showToast(t('正在巡检，请稍候')); return; }
    summoning = true;
    showScanScanning('scanning');
    scanMentions();
  }

  /* 自动巡检（探头弹窗的真正触发链）：此前只有通知页被动候选一条路，
   * 而通知接口被 inject 跳过、首页又不触发，探头实际上永远弹不出来。
   * 现在与原版同构：首页/通知页可见时按设置间隔只读抓一次 mentions，
   * 受自动开关/免打扰/间隔/每日上限约束，有未回复才弹探头。 */
  let nextAutoCheckAt = Date.now() + 6000; // 页面加载后稍等再首查，不与首屏请求抢
  let autoChecking = false;
  function autoDiag(stage, extra) {
    try {
      state.lastAutoDiag = Object.assign({ at: Date.now(), stage: String(stage || '') }, extra || {});
      saveState();
    } catch (e) {}
  }
  function busyUiOpen() {
    // 弹窗门控（缺陷#8，照原版 checkReplyGuardAutoScan）：巡查弹窗/peek/
    // 小精灵面板/工作台设置任一打开都不自动扫
    if (root && root.querySelector('[aria-modal="true"], .xam-rv-peek-wrap')) return true;
    const panel = document.getElementById('xfPanel');
    if (panel && !panel.hidden) return true;
    if (document.querySelector('.xwb-patrol-portal, [data-xam-modal="open"]')) return true;
    return false;
  }
  async function autoCheck() {
    const now = Date.now();
    if (autoChecking || scanning || summoning || now < nextAutoCheckAt) return;
    // 路由门控：只在首页/通知页自动巡查（缺陷#8）
    const onHome = /^\/(home)?$/.test(location.pathname);
    if (!onHome && !onNotificationsRoute()) { nextAutoCheckAt = now + 60000; return; }
    if (document.visibilityState !== 'visible') { nextAutoCheckAt = now + 30000; return; }
    if (busyUiOpen()) { nextAutoCheckAt = now + 60000; return; }
    if (Number(state.rateLimitedUntil) > now) { nextAutoCheckAt = Number(state.rateLimitedUntil); return; }
    autoChecking = true;
    try {
      const loaded = await loadState();
      if (!loaded) { nextAutoCheckAt = Date.now() + 2 * 60000; return; }
      if (!selfHandle) {
        // 兜底：从侧栏个人资料链接识别本人 handle（xam_data_v1.self 未写入时探头永不触发）
        try { const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]'); const m = a && /\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/.exec(a.getAttribute('href') || ''); if (m) selfHandle = low(m[1]); } catch (e) {}
      }
      if (!selfHandle) { autoDiag('no-self'); nextAutoCheckAt = Date.now() + 60000; return; }
      if (settings.replyReviewAuto === false) { autoDiag('auto-off'); nextAutoCheckAt = Date.now() + 5 * 60000; return; }
      if (!canPeek(Date.now())) { autoDiag('peek-gated', { lastPeekAt: state.lastPeekAt || 0, peekCount: state.peekCount || 0, mutedUntil: state.mutedUntil || 0 }); nextAutoCheckAt = Date.now() + 5 * 60000; return; }
      // 检查 cadence 与探头冷却分离：最多 15 分钟查一次（原版口径），
      // 探头本身仍受 canPeek 的间隔/每日上限/免打扰约束。
      const intervalMs = Math.min(R.normInterval ? R.normInterval(settings.replyReviewIntervalMinutes) : 60, 15) * 60000;
      const lastCheck = Number(state.lastAutoCheckAt) || 0;
      if (lastCheck && Date.now() - lastCheck < intervalMs) {
        nextAutoCheckAt = lastCheck + intervalMs; return;
      }
      const res = await fetchMentions();
      if (!res || !res.ok || !res.body) {
        if (res && /^http_429/.test(String(res.error || ''))) {
          state.rateLimitedUntil = Date.now() + 15 * 60000; saveState();
        }
        // 抓取失败不落账等满间隔：2 分钟后重试，否则首查失败就静默一小时
        autoDiag('fetch-failed', { error: String((res && res.error) || 'empty') });
        nextAutoCheckAt = Date.now() + 2 * 60000;
        if (candidates.size) await scan(false, Array.from(candidates.values()), { auto: true });
        return;
      }
      state.lastAutoCheckAt = Date.now();
      nextAutoCheckAt = Date.now() + intervalMs;
      const parsed = parseMentionsJson(res.body);
      autoDiag('fetched', { parsed: parsed.length, passive: candidates.size });
      await scan(false, parsed.concat(Array.from(candidates.values())), { auto: true });
    } catch (e) {
      nextAutoCheckAt = Date.now() + 2 * 60000;
    } finally { autoChecking = false; }
  }

  function mentionsMe(text, parentHandle, parentId) {
    if (!selfHandle) return false;
    if (parentHandle && low(parentHandle) === selfHandle) return true;
    if (parentId && myPosts.has(String(parentId))) return true;
    const re = new RegExp('(?:^|[^A-Za-z0-9_])@' + selfHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^A-Za-z0-9_])', 'i');
    return re.test(String(text || ''));
  }

  function ingest(items) {
    if (!Array.isArray(items)) return;
    if (!selfHandle) {
      pendingIngest.push(items.slice(0, 200));
      if (pendingIngest.length > 10) pendingIngest = pendingIngest.slice(-10);
      loadState();
      return;
    }
    for (const it of items) {
      const id = String(it && it.id || '');
      const author = low(it && it.handle);
      if (!id || !author) continue;
      if (selfHandle && author === selfHandle) {
        if (it.kind !== 'rt') myPosts.add(id);
        if (it.parentId) {
          replied.add(String(it.parentId));
          ownReplyByParent.set(String(it.parentId), { text: String(it.txt || ''), url: 'https://x.com/' + author + '/status/' + id });
        }
        continue;
      }
      if (it.kind === 'rt') continue;
      if (!mentionsMe(it.txt, it.parentHandle, it.parentId)) continue;
      const prev = candidates.get(id);
      if (!prev || String(it.txt || '').length > String(prev.text || '').length) {
        candidates.set(id, {
          id, authorHandle: author, authorName: it.name || author, authorAvatar: it.avatar || it.authorAvatar || '',
          text: it.txt || '', parentText: it.parentText || '', parentId: it.parentId || '', parentHandle: it.parentHandle || '',
          replyToHandles: it.replyToHandles || [], quoted: it.quoted || null,
          targetsMe: true, createdAt: it.ts || 0,
        });
      }
    }
    if (candidates.size > 300) {
      const keep = Array.from(candidates.keys()).slice(-200);
      candidates = new Map(keep.map((k) => [k, candidates.get(k)]));
    }
    if (onNotificationsRoute() && candidates.size) scheduleScan();
  }

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 1600);
  }

  function canPeek(now) {
    return R.canPeek(state, settings, now, dayKey(now));
  }

  function markPeek(now, force) {
    // 手动巡检不计入自动配额：不写 lastPeekAt / peekCount，避免抢走下一次自动巡检。
    if (force) return;
    const today = dayKey(now);
    state.peekCount = state.peekDay === today ? (state.peekCount || 0) + 1 : 1;
    state.peekDay = today;
    state.lastPeekAt = now;
    saveState();
  }

  /** 回复风格分身（缺陷#34）：走 benchmarks.voiceForHandle 质量过滤样本
   * （排除回复/转发、排除目标推文、新鲜度拉取）；无样本返回空，不编造一句。 */
  function loadVoicePersona(excludeTweetId) {
    const handle = low(settings.replyReviewVoiceHandle);
    if (!handle) return Promise.resolve('');
    const BX = window.XAM && window.XAM.benchmarks;
    if (!BX || !BX.voiceForHandle) return Promise.resolve('');
    return new Promise((resolve) => {
      BX.voiceForHandle(handle, { excludeTweetId: excludeTweetId || '', maxCount: 5 }, (voice) => {
        if (!voice || !voice.samples || !voice.samples.length) { resolve(''); return; }
        resolve(BX.buildVoiceLines(voice, uiLang(), true).slice(0, 2000));
      });
    });
  }
  /** persona 统一来源（缺陷#5）：与小精灵设定同一份（按账号分账），
   * 未显式清空时 aiCfg.notes 作种子；批量与单条重写都读这里。 */
  function loadSpritePersona() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get(['xam_ai_sprite_state_v1', 'xam_ai_cfg_v1'], (r) => {
          const saved = (r && r.xam_ai_sprite_state_v1) || {};
          const slice = (selfHandle && saved.byAccount && saved.byAccount[selfHandle]) || saved;
          let persona = String(slice.persona || '').trim().slice(0, 2000);
          if (!persona && !slice.personaCleared && r && r.xam_ai_cfg_v1 && r.xam_ai_cfg_v1.notes) {
            persona = String(r.xam_ai_cfg_v1.notes).trim().slice(0, 2000);
          }
          resolve(persona);
        });
      } catch (e) { resolve(''); }
    });
  }

  async function scan(force, externalComments, opts) {
    // v1.9.199：主动抓取来的候选走 external，不再要求停留在通知页；被动入口仍限通知页。
    // opts.auto：自动巡检——无候选/出错静默，有草稿只弹探头，不抢弹窗。
    const external = Array.isArray(externalComments);
    const auto = !!(opts && opts.auto);
    const manual = external && !auto;
    if (scanning) return;
    if (!selfHandle) ensureSelfHandle();
    if (!onNotificationsRoute() && !external) return;
    if (!selfHandle) { if (external && !auto) showScanResult({ error: t('尚未识别当前账号，请刷新页面后重试') }); return; }
    scanning = true; // 首个 await 前同步置位，防手动与自动并发双跑
    const seq = ++patrolScanSeq;
    try { await scanInner(force, externalComments, opts, seq); }
    finally { if (seq === patrolScanSeq) scanning = false; }
  }
  async function scanInner(force, externalComments, opts, seq) {
    const stale = () => seq != null && seq !== patrolScanSeq;
    const external = Array.isArray(externalComments);
    const auto = !!(opts && opts.auto);
    const manual = external && !auto;
    const loaded = await loadState();
    if (stale()) return;
    if (!loaded) { if (manual) showScanResult({ error: t('巡检失败，请重试') }); return; }
    // 手动「现在巡检」绕过自动频率限制（间隔/每日上限/今日免打扰），但仍需候选。
    if (!force && !canPeek(Date.now())) return;
    const comments = external ? externalComments : Array.from(candidates.values());
    if (!comments.length) {
      if (manual) showScanResult({ empty: true });
      else if (force && !auto) showToast(t('暂无可巡检的评论，请先打开通知页稍候'));
      return;
    }
    // 已回复区：本轮评论里已被本人回复的单独成区（展开查看），不混进待回复候选
    repliedItems = [];
    const seenReplied = new Set();
    for (const c of comments) {
      const cid = String((c && c.id) || '');
      if (!cid || seenReplied.has(cid) || !replied.has(cid)) continue;
      seenReplied.add(cid);
      recordReplied(c);
    }
    if (repliedItems.length) saveState();
    const col = (opts && opts.postScope && postScope)
      ? (() => { const c = R.collectPostUnrepliedCandidates({
          comments, postId: postScope.postId, myHandle: selfHandle,
          maxBatch: settings.replyReviewBatchLimit || 5, blacklist: state.blacklist,
          repliedIds: Array.from(replied).concat(Array.from(ownReplyByParent.keys())),
          handledIds: state.handledIds.concat(state.unknownIds || []),
        }); return { candidates: c.candidates.map((x) => Object.assign({}, x, { authorHandle: x.author, targetsMe: true })),
          filteredBlacklist: c.filteredBlacklistCount, filteredWindow: 0, filteredHandled: 0 }; })()
      : R.collectCandidates({
      comments, myHandle: selfHandle, nowMs: Date.now(),
      windowHours: settings.replyReviewWindowHours || 24,
      maxBatch: settings.replyReviewBatchLimit || 5,
      blacklist: state.blacklist,
      handledIds: state.handledIds.concat(Array.from(replied), state.unknownIds || []),
    });
    if (!col.candidates.length) {
      if (auto) autoDiag('no-candidates', { total: comments.length, filteredWindow: col.filteredWindow, filteredHandled: col.filteredHandled, filteredBlacklist: col.filteredBlacklist });
      if (manual && postScope && modalClosed) { resetPostScopeState(); }
      else if (manual && postScope && (uncertainItems.length || repliedItems.length)) { currentItems = []; renderModal(); }
      else if (manual) showScanResult({ empty: true, postScope: !!postScope, filteredBlacklist: col.filteredBlacklist, filteredWindow: col.filteredWindow, filteredHandled: col.filteredHandled, totalSeen: comments.length });
      return;
    }
    let claimRid = '';
    if (window.XAM && window.XAM.claim) { const ok = await new Promise((r) => window.XAM.claim('patrol:' + selfHandle, 90000, (o, rid) => { claimRid = rid || ''; r(o); })); if (stale()) { if (claimRid && window.XAM.releaseClaim) window.XAM.releaseClaim('patrol:' + selfHandle, claimRid); return; } if (!ok) { if (auto) { autoDiag('claim-blocked'); nextAutoCheckAt = Date.now() + 2 * 60000; } if (manual) showScanResult({ error: t('另一页签正在巡检，请稍候再试') }); else if (!auto) showToast(t('另一页签正在巡检，请稍候再试')); return; } }
    scanning = true;
    filteredBlacklistCount = Number(col.filteredBlacklist) || 0;
    reviewFinished = false;
    reviewNotice = '';
    if (!auto) showScanScanning('drafting'); // 自动巡检不抢弹窗，草稿好后只弹探头
    try {
      const persona = await loadSpritePersona();
      const voicePersona = await loadVoicePersona();
      // AI 官方账号（如 @grok）不进批量起草：强制 risk='ai'、默认跳过；
      // 候选全为 AI 账号时不调 AI、自动巡检不弹探头（混真人时照常），手动仍可审查。
      const draftable = R.draftableCandidates ? R.draftableCandidates(col.candidates) : col.candidates;
      if (!draftable.length) {
        currentItems = col.candidates.map((c) => Object.assign({}, R.applyAiRisk ? R.applyAiRisk(c) : c,
          { draft: '', risk: 'ai', riskNote: '', decision: 'skip', sendStatus: '' }));
        notifyPending();
        if (manual) showScanResult({ items: currentItems });
        markPeek(Date.now(), force);
        return;
      }
      const prompt = R.buildDraftPrompt({ candidates: draftable, myHandle: selfHandle, persona, voicePersona, template: settings.aiSpriteReplyStyle || '', lang: uiLang() });
      // 去双重注入（缺陷#4）：分身已在 prompt 内注入一次，后台不再按 xam_voice_v1 叠加
      draftInFlight = true; // 0.1.26 grokDraftInFlight：取消巡检时据此发 grok-cancel
      let res;
      try {
        res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: false, maxTokens: 2400 });
      } finally {
        if (!stale()) draftInFlight = false;
      }
      if (stale()) return;
      if (!res || !res.ok) {
        currentItems = col.candidates.map((c) => (R.applyAiRisk ? R.applyAiRisk(Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })) : Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })));
        notifyPending();
        if (manual && postScope && modalClosed) resetPostScopeState(); // 0.1.26：关窗后失败清 scope
        else if (manual) showScanResult({ error: (res && res.error) || t('AI 起草失败') });
        else if (!auto) showPeek({ error: (res && res.error) || t('AI 起草失败') });
        // 自动探头失败不弹（缺陷#35）：只记 diag，下轮再试
        else autoDiag('draft-failed', { error: String((res && res.error) || '') });
        markPeek(Date.now(), force);
        return;
      }
      const byId = new Map(col.candidates.map((c) => [c.id, c]));
      const drafted = new Map(R.parseDraftResponse(res.text, draftable).map((c) => [c.id, c]));
      currentItems = col.candidates.map((c) => {
        const d = drafted.get(c.id);
        return d ? Object.assign({}, byId.get(c.id) || {}, d)
          : Object.assign({}, c, { draft: '', risk: 'ai', riskNote: '' });
      });
      currentItems.forEach((it) => { it.decision = (it.risk === 'none' && String(it.draft || '').trim()) ? 'reply' : 'skip'; it.sendStatus = ''; });
      currentItems = R.sortReviewItems(currentItems);
      notifyPending();
      // 0.1.26 finishedWhileClosed：关窗期间起草完成不抢弹窗，下次点一键全部回复重开
      if (manual && postScope && modalClosed && currentItems.length) finishedWhileClosed = true;
      else if (manual) showScanResult({ items: currentItems });
      else showPeek();
      markPeek(Date.now(), force);
    } catch (e) {
      if (stale()) return;
      currentItems = col.candidates.map((c) => (R.applyAiRisk ? R.applyAiRisk(Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })) : Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })));
      notifyPending();
      if (manual && postScope && modalClosed) resetPostScopeState();
      else if (manual) showScanResult({ error: friendlyAIError(e) });
      else if (!auto) showPeek({ error: friendlyAIError(e) });
      else autoDiag('draft-failed', { error: friendlyAIError(e) });
      markPeek(Date.now(), force);
    } finally {
      if (!stale()) { scanning = false; draftInFlight = false; }
      if (claimRid && window.XAM && window.XAM.releaseClaim) window.XAM.releaseClaim('patrol:' + selfHandle, claimRid);
    }
  }

  function ensureRoot() {
    if (root && root.isConnected) return root;
    root = document.createElement('div');
    root.id = 'xam-rv-root';
    document.documentElement.appendChild(root);
    return root;
  }

  function riskLabel(c) {
    return c.risk === 'ai' || c.risk === 'bot' ? t('疑似机器人') : c.risk === 'spam' ? t('广告引流') : c.risk === 'review' ? t('需你确认') : t('正常');
  }

  function showToast(msg) {
    let el = document.getElementById('xam-rv-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'xam-rv-toast';
      el.className = 'xam-rv-toast';
      el.setAttribute('role', 'status');
      document.documentElement.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    let tm = toastTimers.get(el);
    if (tm) clearTimeout(tm);
    toastTimers.set(el, setTimeout(() => { el.hidden = true; }, 3200));
  }

  function ensureNowBtn() {
    if (nowBtn && nowBtn.isConnected) return nowBtn;
    nowBtn = document.createElement('button');
    nowBtn.type = 'button';
    nowBtn.className = 'xam-rv-now';
    nowBtn.id = 'xam-rv-now';
    nowBtn.setAttribute('aria-label', t('现在巡检'));
    nowBtn.innerHTML = '<span class="xam-rv-now-ico" aria-hidden="true">🔍</span><span>' + t('现在巡检') + '</span>';
    nowBtn.addEventListener('click', () => {
      if (scanning) { showToast(t('正在巡检，请稍候')); return; }
      scan(true);
    });
    // 独立挂在 documentElement，避免 ensureRoot() 的 innerHTML 重写清掉按钮。
    document.documentElement.appendChild(nowBtn);
    return nowBtn;
  }

  function syncNowBtn() {
    const btn = ensureNowBtn();
    const show = onNotificationsRoute();
    btn.hidden = !show;
  }

  function windowText() {
    const h = Number(settings.replyReviewWindowHours) || 24;
    if (h >= 168) return t('近 7 天');
    if (h >= 72) return t('近 3 天');
    if (h >= 48) return t('近 2 天');
    return t('近 ') + h + t(' 小时');
  }


  // 扫描舞台 canvas 点阵波浪（自写；规格：约3600点、50ms节流、中心涟漪）
  let scanCanvasStop = null;
  function stopScanCanvas() { if (scanCanvasStop) { try { scanCanvasStop(); } catch (e) {} scanCanvasStop = null; } }
  function startScanCanvas(stage) {
    stopScanCanvas();
    const cv = stage && stage.querySelector('.xam-rv-scan-canvas');
    if (!cv || !cv.getContext) return;
    const ctx = cv.getContext('2d');
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = 0, dead = false;
    function size() { cv.width = Math.max(1, stage.clientWidth); cv.height = Math.max(1, stage.clientHeight); }
    function draw(now) {
      if (dead || !cv.isConnected) return;
      if (!reduced && now - last < 50) { raf = requestAnimationFrame(draw); return; }
      last = now;
      const w = cv.width, h = cv.height;
      const gap = Math.max(8, Math.ceil(Math.sqrt(w * h / 3600)));
      ctx.clearRect(0, 0, w, h);
      const t = now / 1000;
      for (let y = gap / 2; y < h; y += gap) for (let x = gap / 2; x < w; x += gap) {
        const u = x / w, v = y / h;
        const flow = Math.sin(u * 9 + v * 5 - t * 0.8) + 0.55 * Math.sin(v * 13 - u * 4 + t * 0.55);
        const ripple = Math.sin(Math.hypot(u - 0.35, v - 0.45) * 24 - t * 1.65 + flow);
        const inten = 0.1 + 0.9 * Math.pow((ripple + 1) / 2, 3);
        const size = 1.1 + 1.3 * inten;
        ctx.fillStyle = '#6184c4';
        ctx.globalAlpha = 0.035 + inten * 0.13;
        ctx.fillRect(x - (size + 1) / 2, y - (size + 1) / 2, size + 1, size + 1);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.12 + inten * 0.65;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      if (!reduced && document.visibilityState === 'visible') raf = requestAnimationFrame(draw);
    }
    const onVis = () => { if (!dead && document.visibilityState === 'visible' && !reduced) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } };
    const onResize = () => { size(); };
    size(); raf = requestAnimationFrame(draw);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize);
    scanCanvasStop = () => { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('resize', onResize); };
  }
  // 耳机姿态精灵（商店版 loadingSpirit('reply') + reply-poses.webp 3x2 姿态表）：
  // 头部静息显正面帧（CSS translateX(-200%/3)），领飞时克隆此节点逐帧换姿态。
  function replySpiritHtml() {
    const core = window.XAM && window.XAM.aiSpriteCore;
    if (!core || !core.REPLY_POSES_DATA) return spriteHtml();
    return '<span class="work-spirit ws-reply" aria-hidden="true"><span class="ws-frame"><img src="' + core.REPLY_POSES_DATA + '" alt="" draggable="false"></span></span>';
  }
  // 批量飞行 actor（商店版 view.js renderReplyFlight）：光晕 + 耳机精灵 + 汗滴/气团/喊话。
  function renderReplyFlightHtml() {
    const core = window.XAM && window.XAM.aiSpriteCore;
    const spirit = core && core.REPLY_HEADSET_DATA
      ? '<span class="work-spirit ws-reply" aria-hidden="true"><span class="ws-frame"><img src="' + core.REPLY_HEADSET_DATA + '" alt="" draggable="false"></span></span>'
      : spriteHtml();
    // hidden 初始：重绘挂回飞行层后首帧 origin 须取头部精灵而非 actor 默认位
    return '<div class="rg-flight-actor" aria-hidden="true" hidden>' +
      '<span class="rg-flight-halo"></span>' + spirit +
      '<i class="rg-flight-drop"></i><i class="rg-flight-puff"></i>' +
      '<span class="rg-flight-shout">' + t('终于完成了！') + '</span></div>';
  }
  function syncFlight() {
    flightState.modalOpen = !modalClosed;
    flightState.stopRequested = reviewStopRequested;
    flightState.sending = reviewSending;
    flightState.finished = reviewFinished;
    flightState.pendingCount = (currentItems || []).filter((it) => it && it.decision === 'reply' && it.sendStatus !== 'sent').length;
    flightState.noticeKind = reviewNoticeKind;
    if (rgFlight) rgFlight.sync(flightState);
  }
  function startFlight(queue) {
    const host = ensureRoot();
    if (!host.querySelector || !host.querySelector('.rg-backdrop')) return;
    if (rgFlight) rgFlight.stop();
    const rf = window.XAM && window.XAM.replyFlight;
    if (rf) rgFlight = rf.mount(host, queue, renderReplyFlightHtml(), () => { rgFlight = null; });
  }

  // 引擎标签：配置确为 Grok/xAI 才显示 X Grok，否则 AI 引擎，不冒充
  function brainLabel() {
    return /grok|x\.ai/i.test(String((aiCfg && (aiCfg.model || aiCfg.base)) || '')) ? 'X Grok' : t('AI 引擎');
  }
  function scanCopyText(phase) {
    if (phase === 'drafting') return t('AI 大脑（') + brainLabel() + t('）正在批量起草回复并识别 AI 机器人…');
    return postScope
      ? t('正在读取当前帖子未回复评论并过滤黑名单…')
      : t('正在扫描 ') + windowText() + t(' 未回复评论并过滤黑名单…');
  }
  /** 三段式中段：扫描中魔法舞台。两阶段对齐原版：scanning 侦察姿态+扫描文案，
   *  drafting 回复姿态+起草文案；阶段切换只换姿态与文案，点阵背景不重启。 */
  function showScanScanning(phase) {
    const ph = phase === 'drafting' ? 'drafting' : 'scanning';
    const host = ensureRoot();
    const stage = host.querySelector ? host.querySelector('.xam-rv-scan-stage') : null;
    if (stage && !modalClosed) {
      if (stage.getAttribute('data-phase') !== ph) {
        stage.setAttribute('data-phase', ph);
        const magic = stage.querySelector('.xam-rv-scan-magic');
        if (magic) { magic.classList.toggle('is-scout', ph === 'scanning'); magic.classList.toggle('is-reply', ph === 'drafting'); }
        const copy = stage.querySelector('.xam-rv-scan-copy-text');
        if (copy) {
          copy.classList.add('is-swap');
          setTimeout(() => { copy.textContent = scanCopyText(ph); copy.classList.remove('is-swap'); }, 160);
        }
      }
      return;
    }
    rememberFocus(); modalClosed = false;
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay"><section class="xam-rv-modal is-scan" role="dialog" aria-modal="true" aria-label="' + t('评论区待回复审查') + '">' +
      '<header><div class="xam-rv-scan-title-main"><span class="xam-rv-scan-head-mascot" aria-hidden="true">' + spriteHtml() + '</span><div><b>' + t('评论区待回复审查') + '</b><span>' + t('先核对你已有的回复，再为未回复的评论起草。') + '</span></div></div>' +
      '<button type="button" class="xam-rv-rescan" data-rv="rescan" disabled>' + t('重新巡检') + '</button>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-scan-subbar"><span class="xam-rv-chip">' + windowText() + '</span><span class="xam-rv-chip is-brain">' + esc(brainLabel()) + '</span></div>' +
      '<div class="xam-rv-scan-stage" data-phase="' + ph + '"><canvas class="xam-rv-scan-canvas" aria-hidden="true"></canvas>' +
      '<div class="xam-rv-scan-magic is-casting ' + (ph === 'drafting' ? 'is-reply' : 'is-scout') + '"><span class="xam-rv-scan-halo"></span><span class="xam-rv-scan-spark">✦</span><span class="xam-rv-scan-spark">✦</span><span class="xam-rv-scan-spark">✦</span><span class="xam-rv-scan-spark">✦</span><span class="xam-rv-scan-glint"></span>' + spriteHtml() + '</div>' +
      '<div class="xam-rv-scan-copy" role="status"><i></i><span class="xam-rv-scan-copy-text">' + esc(scanCopyText(ph)) + '</span></div>' +
      '</div>' +
      '<footer><span class="xam-rv-scan-foot">' + muteIconHtml() + t('免打扰 · 可随时在设置关闭自动巡检或调整范围') + '</span></footer></section></div>';
    host.querySelectorAll('[data-rv]').forEach((btn) => btn.addEventListener('click', (ev) => {
      const act = btn.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== btn) return;
      if (act === 'close-overlay' || act === 'close-modal') { closeModal(host); }
    }));
    startScanCanvas(host.querySelector ? host.querySelector('.xam-rv-scan-stage') : null);
  }

  /** 三段式末段：无新评论 / 出错 / 有草稿直接进审查弹窗。 */
  function showScanResult(o) {
    stopScanCanvas();
    rememberFocus(); modalClosed = false;
    const opt = o || {};
    if (opt.items && opt.items.length) { renderModal(); return; }
    const host = ensureRoot();
    const empty = !!opt.empty;
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay"><section class="xam-rv-modal is-scan" role="dialog" aria-modal="true" aria-label="' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '">' +
      '<header><div><b>' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '</b><span>' + t('AI 已批量草拟并标注风险，确认后将逐条自然回复') + '</span></div>' +
      '<button type="button" class="xam-rv-rescan" data-rv="rescan">' + t('重新巡检') + '</button>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-result-body">' +
      (empty
        ? '<p>' + (opt.postScope || postScope
            ? t('当前帖子暂无未回复的新评论') + (opt.filteredBlacklist > 0 ? t('（已自动屏蔽 ') + opt.filteredBlacklist + t(' 条黑名单留言）') : '') + '。'
            : t('当前时间窗内暂无未回复的新评论。')) +
          (opt.filteredWindow > 0 ? '<br>' + t('有 ') + opt.filteredWindow + t(' 条在时间窗外，可在巡检设置里扩大未回复时间范围。') : '') +
          (opt.filteredHandled > 0 ? '<br>' + t('另有 ') + opt.filteredHandled + t(' 条已回复或已处理，已自动跳过。') : '') +
          (opt.filteredBlacklist > 0 ? '<br>' + t('另有 ') + opt.filteredBlacklist + t(' 条黑名单留言已过滤。') : '') + '</p>'
        : '<p class="xam-rv-err">' + esc(opt.error || t('巡检失败，请重试')) + '</p>') +
      '<button type="button" class="xam-rv-primary" data-rv="rescan">' + t('重新扫描') + '</button>' +
      '</div>' +
      '<footer><span>' + t('免打扰 · 可随时在设置关闭自动巡检或调整范围') + '</span></footer></section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { closeModal(host); return; }
      if (act === 'rescan') { if (postScope) openPostPatrol(postScope.postId); else startSummonScan(); }
    }));
  }

  let peekPosTimer = null;
  function stopPeekPos() { if (peekPosTimer) { clearInterval(peekPosTimer); peekPosTimer = null; } }
  /* 探头坐标对齐参考：贴工作台面板左/右侧 14px、top=面板顶+88（钳制见 core.peekPlacement）；
   * 面板拖动/窗口变化时跟随重算，top 过渡 .2s（positioned 类），两侧放不下右下 16/16。 */
  function positionPeek(host) {
    const wrap = host && host.querySelector ? host.querySelector('.xam-rv-peek-wrap') : null;
    if (!wrap) { stopPeekPos(); return; }
    const panelRoot = document.getElementById ? document.getElementById('xam-workbench-root') : null;
    const card = panelRoot && !panelRoot.hidden && !panelRoot.classList.contains('xwb-collapsed')
      ? panelRoot.querySelector('.xwb-card') : null;
    const rect = card && !card.hidden ? card.getBoundingClientRect() : null;
    const panel = rect && rect.width >= 40 && rect.height >= 40 ? rect : null;
    const pos = R.peekPlacement(panel, wrap.offsetHeight || 280, window.innerWidth, window.innerHeight);
    if (pos.right != null) {
      wrap.style.left = 'auto'; wrap.style.top = 'auto';
      wrap.style.right = pos.right + 'px'; wrap.style.bottom = pos.bottom + 'px';
    } else {
      wrap.style.left = pos.left + 'px'; wrap.style.top = pos.top + 'px';
      wrap.style.right = 'auto'; wrap.style.bottom = 'auto';
    }
  }
  function peekMuteMenuHtml() {
    const isLow = settings.replyReviewFreq === 'low';
    return '<span class="cp-mute-wrap"><button type="button" class="cp-mute cp-mute-bell' + (muteMenuOpen ? ' open' : '') + '" data-rv="peek-mute-toggle" aria-haspopup="menu" aria-expanded="' + (muteMenuOpen ? 'true' : 'false') + '">' + muteIconHtml() + '<span>' + t('今日免打扰') + '</span><span class="cp-mute-chev" aria-hidden="true">▾</span></button>' +
      (muteMenuOpen ? '<span class="cp-mute-menu" role="menu">' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="peek-snooze" data-v="today"><b>' + t('今日暂不巡检') + '</b><span>' + L3('今天不再弹出巡检提醒，明天恢复', 'Pause patrol until tomorrow', '今日は巡回通知を止め、明日再開') + '</span></button>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="peek-snooze" data-v="2h"><b>' + t('2 小时后再查') + '</b><span>' + t('先专注其他事，2 小时后再提醒') + '</span></button>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="peek-freq" data-v="' + (isLow ? 'normal' : 'low') + '"><b>' + t(isLow ? '恢复正常频率' : '减少巡检频率') + '</b><span>' + t(isLow ? '恢复后按设置频率提醒' : '低打扰：每日最多提醒 1 批') + '</span></button>' +
      '<span class="cp-mm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="cp-mm-item is-off" role="menuitem" data-rv="peek-auto-off"><b>' + t('关闭自动巡检') + '</b><span>' + L3('仍可点顶栏图标随时手动巡检', 'Still available in header anytime', '上部アイコンからいつでも手動巡回可能') + '</span></button></span>' : '') + '</span>';
  }
  function showPeek(opts) {
    const host = ensureRoot();
    const o = opts || {};
    const items = currentItems || [];
    if (!items.length) { stopPeekPos(); host.innerHTML = ''; return; }
    // 候选全为 AI 官方账号时探头不触发（混真人照常）
    if (R.allAiCandidates && R.allAiCandidates(items)) { stopPeekPos(); host.innerHTML = ''; return; }
    const handles = items.slice(0, 3).map((c) => '@' + esc(c.authorHandle || c.author)).join(' · ');
    host.innerHTML = '<div class="xam-rv-peek-wrap"><span class="xam-rv-peek-sprite" aria-hidden="true">' + peekSpriteHtml() + '</span>' +
      '<div class="xam-rv-peek" role="dialog" aria-label="' + L3('评论区待回复提醒', 'Reply Patrol Alert', '返信巡回のお知らせ') + '">' +
      '<div class="xam-rv-peek-hd"><span class="xam-rv-peek-why">' +
      (o.error ? t('巡检到未回复评论，草稿未完成') : t('巡检到 ') + items.length + t(' 条未回复评论，已批量草拟好回复')) +
      '</span><button type="button" class="xam-rv-x" data-rv="close-peek" title="' + t('关闭') + '" aria-label="' + t('关闭') + '">✕</button></div>' +
      '<div class="xam-rv-peek-sub"><span>' + handles + (items.length > 3 ? ' …' : '') + '</span>' +
      (filteredBlacklistCount > 0 ? '<em>' + L3('已过滤 ', 'Filtered ', '除外済み ') + filteredBlacklistCount + t(' 条黑名单') + '</em>' : '') + '</div>' +
      (o.error ? '<div class="xam-rv-error">' + esc(o.error) + '</div>' : '') +
      '<div class="xam-rv-peek-foot">' + peekMuteMenuHtml() +
      '<button type="button" class="xam-rv-primary" data-rv="open">' + t('审查并批量回复') + ' <span aria-hidden="true">→</span></button></div></div></div>';
    positionPeek(host);
    const wrap = host.querySelector ? host.querySelector('.xam-rv-peek-wrap') : null;
    if (wrap && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => wrap.classList.add('positioned'));
    stopPeekPos();
    peekPosTimer = setInterval(() => positionPeek(host), 250);
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', () => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-peek') { stopPeekPos(); muteMenuOpen = false; host.innerHTML = ''; }
      else if (act === 'peek-mute-toggle') { muteMenuOpen = !muteMenuOpen; showPeek(o); }
      else if (act === 'peek-snooze') {
        state.mutedUntil = snoozeUntil(b.getAttribute('data-v'), Date.now());
        saveState({ mutedAuthoritative: true }); stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
      }
      else if (act === 'peek-freq') {
        const v = b.getAttribute('data-v') === 'low' ? 'low' : 'normal';
        settings.replyReviewFreq = v;
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewFreq: v }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewFreq: v }) }); } catch (e) {}
        stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
      }
      else if (act === 'peek-auto-off') {
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewAuto: false }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewAuto: false }) }); } catch (e) {}
        stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
      }
      else if (act === 'open') { stopPeekPos(); muteMenuOpen = false; openModal(); }
    }));
  }

  function fmtAgo(ms, now) {
    const diff = Math.max(0, now - Number(ms || 0));
    const min = Math.floor(diff / 60000);
    if (min < 1) return t('刚刚');
    if (min < 60) return min + t(' 分钟前');
    const hour = Math.floor(min / 60);
    if (hour < 24) return hour + t(' 小时前');
    return Math.floor(hour / 24) + t(' 天前');
  }

  /* 以下审查弹窗自写审查弹窗 DOM 结构与状态类名，
   * 仅把数据源、三语和发送接口换成本扩展既有实现。 */
  function itemHtml(c, i) {
    const dec = c.decision === 'reply' || c.decision === 'blacklist' ? c.decision : 'skip';
    const risk = c.risk === 'bot' || c.risk === 'spam' || c.risk === 'review' || c.risk === 'ai' ? c.risk : 'none';
    // 原版 view.js 审查卡：ai=「🤖 AI 回复·默认不回」+悬浮说明，bot 才叫疑似机器人
    const riskLabelText = risk === 'ai' ? L3('🤖 AI 回复', '🤖 AI Reply', '🤖 AI返信')
      : risk === 'bot' ? t('🤖 疑似 AI 机器人')
      : risk === 'spam' ? t('⚠️ 广告/引流') : risk === 'review' ? t('❓ 需人工核实') : '';
    const riskNote = c.riskNote || (risk === 'ai' ? L3('默认不回', 'Skipped by default', '既定で返信しない') : '');
    const riskTitle = risk === 'ai' ? L3('AI 自动回复，默认不回复；需要时可点「回复」切换', 'Automated AI reply, skipped by default; click Reply to include', 'AI自動返信は既定で除外。「返信」で含められます') : (c.riskNote || '');
    const riskTag = riskLabelText
      ? '<span class="rg-risk-chip is-' + esc(risk) + '" title="' + esc(riskTitle) + '">' + esc(riskLabelText) + (riskNote ? ' · ' + esc(riskNote) : '') + '</span>'
      : '';
    const avaHtml = c.authorAvatar && /^https?:\/\//i.test(c.authorAvatar)
      ? '<img class="rg-ava" src="' + esc(c.authorAvatar) + '" alt="">'
      : '<span class="rg-ava fb">' + esc((c.authorName || c.authorHandle || '?').slice(0, 1).toUpperCase()) + '</span>';
    const parentLine = c.parentText
      ? '<div class="rg-parent"><span class="rg-parent-dot" aria-hidden="true"></span><span class="rg-parent-txt"><b>' + t('原帖') + '</b> ' + esc(c.parentText) + '</span></div>'
      : '';
    const timeStr = c.createdAt ? fmtAgo(c.createdAt, Date.now()) : '';
    const sendBadge = c.sendStatus === 'sent'
      ? '<span class="rg-send-tag is-sent">' + t('✓ 已回复') + '</span>'
      : c.sendStatus === 'checking'
        ? '<span class="rg-send-tag is-sending" role="status">' + L3('正在核对回复…', 'Checking for replies…', '返信を確認中…') + '</span>'
      : c.sendStatus === 'sending'
        ? '<span class="rg-send-tag is-sending" role="status"><span class="cp-spin" aria-hidden="true"></span>' + t('正在发送…') + '</span>'
        : c.sendStatus === 'error'
          ? '<span class="rg-send-tag is-err">' + esc(c.sendError || t('发送失败')) + ' · <a href="https://x.com/intent/tweet?in_reply_to=' + encodeURIComponent(c.id) + '&text=' + encodeURIComponent(R.sanitizeDraft ? R.sanitizeDraft(c.replyText || c.draft || '') : (c.replyText || c.draft || '')) + '" target="_blank" rel="noopener">' + t('去 X 手动回 ↗') + '</a></span>'
          : '';
    const reasons = [['bot', t('AI 机器人')], ['spam', t('广告引流')], ['skip', t('不再回复')]];
    const reasonBar = dec === 'blacklist' && c.sendStatus !== 'sent'
      ? '<div class="rg-bl-reasons" role="group" aria-label="' + t('拉黑原因') + '">' + reasons.map(([key, label]) => '<button type="button" class="rg-reason-pill' + (c.blacklistReason === key ? ' on' : '') + '" data-rv-act="reason" data-i="' + i + '" data-v="' + key + '">' + label + '</button>').join('') + '</div>'
      : '';
    const disabled = reviewSending || c.sendStatus === 'sent' || c.reviewApplied;
    const showDraft = dec === 'reply' || c.sendStatus === 'sent';
    const draftArea = !showDraft ? '' : c.busy
      ? '<div class="rg-draft-wrap"><div class="rg-draft-casting"><span class="rg-cast-mascot is-casting" aria-hidden="true">' + spriteHtml() + '</span><span class="rg-cast-spin"></span><span>' + t(String(c.draft || '').trim() ? '小精灵重写中…' : '小精灵起草中…') + '</span></div></div>'
      : '<div class="rg-draft-wrap"><textarea class="rg-draft-inp" rows="3" data-rv-draft="' + i + '"' + (disabled ? ' disabled' : '') + ' placeholder="' + t('可编辑要回复的文案…') + '">' + esc(c.draft || '') + '</textarea><button type="button" class="rg-regen-btn" data-rv-act="regen" data-i="' + i + '" data-v="' + esc(c.id) + '"' + (disabled ? ' disabled' : '') + '>' + t('重写') + '</button></div>';
    return '<div class="rg-card dec-' + esc(dec) + (c.sendStatus ? ' status-' + esc(c.sendStatus) : '') + '" data-rg-card="' + esc(c.id) + '">' +
      '<div class="rg-card-main"><div class="rg-card-top"><div class="rg-author">' + avaHtml + '<div class="rg-author-meta"><b>' + esc(c.authorName || c.authorHandle) + '</b><span>@' + esc(c.authorHandle) + (timeStr ? ' · ' + esc(timeStr) : '') + '</span></div></div>' +
      '<div class="rg-top-right">' + (c.url ? '<a class="rg-ext" href="' + esc(c.url) + '" target="_blank" rel="noopener" title="' + t('查看原评论') + '">↗</a>' : '') + '</div></div>' +
      (riskTag ? '<div class="rg-risk-row">' + riskTag + '</div>' : '') + parentLine + '<div class="rg-comment">' + esc(c.translatedText || c.text) + '</div></div>' +
      draftArea + '<div class="rg-card-foot"><div class="rg-dec-bar" role="group" aria-label="' + t('审查结论') + '">' +
      '<button type="button" class="rg-dec-btn' + (dec === 'reply' ? ' on is-reply' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="reply"' + (disabled ? ' disabled' : '') + '>✓ ' + t('回复') + '</button>' +
      '<button type="button" class="rg-dec-btn' + (dec === 'skip' ? ' on is-skip' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="skip"' + (disabled ? ' disabled' : '') + '>' + t('跳过') + '</button>' +
      '<button type="button" class="rg-dec-btn' + (dec === 'blacklist' ? ' on is-bl' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="blacklist"' + (disabled ? ' disabled' : '') + '>🚫 ' + t('不再回复') + '</button></div>' +
      (reviewSending && dec === 'reply' && !c.sendStatus ? '<span class="rg-next">' + t('准备回复…') + '</span>' : '') + sendBadge + reasonBar + '</div></div>';
  }

  function muteMenuHtml() {
    return '<div class="cp-mute-wrap"><button type="button" class="cp-mute cp-mute-bell' + (muteMenuOpen ? ' open' : '') + '" data-rv="mute-toggle" aria-haspopup="menu" aria-expanded="' + (muteMenuOpen ? 'true' : 'false') + '">' + muteIconHtml() + '<span>' + t('免打扰') + '</span><span class="cp-mute-chev">▾</span></button>' +
      (muteMenuOpen ? '<div class="cp-mute-menu" role="menu">' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="snooze" data-v="today"><b>' + t('今日暂不巡检') + '</b><span>' + L3('今天不再弹出巡检提醒，明天恢复', 'Pause patrol until tomorrow', '今日は巡回通知を止め、明日再開') + '</span></button>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="snooze" data-v="2h"><b>' + t('2 小时后再查') + '</b><span>' + t('先专注其他事，2 小时后再提醒') + '</span></button>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="freq" data-v="' + (settings.replyReviewFreq === 'low' ? 'normal' : 'low') + '"><b>' + t(settings.replyReviewFreq === 'low' ? '恢复正常频率' : '减少巡检频率') + '</b><span>' + t(settings.replyReviewFreq === 'low' ? '恢复后按设置频率提醒' : '低打扰：每日最多提醒 1 批') + '</span></button>' +
      '<div class="cp-mm-sep"></div><button type="button" class="cp-mm-item is-off" role="menuitem" data-rv="auto-off"><b>' + t('关闭自动巡检') + '</b><span>' + L3('仍可点顶栏图标随时手动巡检', 'Still available in header anytime', '上部アイコンからいつでも手動巡回可能') + '</span></button></div>' : '') + '</div>';
  }

  function renderModal() {
    rememberFocus(); modalClosed = false;
    const host = ensureRoot();
    const prevList = host.querySelector('.rg-list');
    const prevScroll = prevList ? prevList.scrollTop : 0;
    const previousGrid = host.querySelector('.rg-cards');
    // 飞行层挂在 backdrop 上须跨 innerHTML 重绘存活（原版 patchOverlayShell 保壳，
    // 本地整段重绘则先摘下、重绘后挂回新 backdrop，actor 坐标为视口坐标不受影响）
    const flightLayer = host.querySelector('.rg-flight:not(.rg-reveal)');
    const firstOpen = !host.querySelector('.rg-modal');
    const items = currentItems || [];
    let replyCount = 0, skipCount = 0, blCount = 0, sentCount = 0, pendingReplyCount = 0, draftingReplyCount = 0;
    for (const it of items) {
      if (!it.decision) it.decision = (it.risk === 'none' && String(it.draft || '').trim()) ? 'reply' : 'skip';
      if (it.sendStatus === 'sent') sentCount++;
      if (it.decision === 'reply') { replyCount++; if (it.sendStatus !== 'sent') { pendingReplyCount++; if (it.busy) draftingReplyCount++; } }
      else if (it.decision === 'blacklist') blCount++;
      else skipCount++;
    }
    const winText = postScope ? t('当前帖子') : windowText();
    const uncertainCount = uncertainItems.length;
    const summary = items.length
      ? t('回复 ') + replyCount + t(' · 跳过 ') + skipCount + t(' · 拉黑 ') + blCount + (uncertainCount ? ' · ' + t('待核实 ') + uncertainCount : '')
      : uncertainCount ? t('待回复 0 · 待核实 ') + uncertainCount
      : repliedItems.length ? t('待回复 0 条') : t('可随时在设置关闭自动巡检或调整范围');
    const uncertainHtml = uncertainItems.length
      ? '<div class="rg-cards rg-uncertain-cards">' + uncertainItems.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map(uncertainCardHtml).join('') + '</div>' : '';
    const body = (!items.length && !uncertainItems.length)
      ? '<div class="rg-empty"><p>' + esc((postScope ? t('当前帖子暂无未回复的新评论') : winText + ' ' + L3('内暂无未回复的新评论', 'No unreplied comments in this window', 'この期間に未返信コメントはありません')) + (filteredBlacklistCount > 0 ? t('（已自动屏蔽 ') + filteredBlacklistCount + t(' 条黑名单留言）') : '') + '。') + '</p><button type="button" class="exp-cta" data-rv="rescan">' + t('重新扫描') + '</button></div>'
      : '<div class="rg-cards' + (reviewSending ? ' is-batching' : '') + '">' + items.map(itemHtml).join('') + '</div>' + uncertainHtml;
    let primaryBtn;
    if (reviewSending) primaryBtn = '<button type="button" class="rg-send-btn is-stop" data-rv="stop"' + (reviewStopRequested ? ' disabled' : '') + '>' + (reviewStopRequested ? t('正在停止…') : t('停止发送 (') + sentCount + '/' + replyCount + ')') + '</button>';
    else if (reviewFinished) primaryBtn = '<button type="button" class="rg-send-btn" data-rv="close-modal">' + t('完成并关闭') + '</button>';
    else primaryBtn = '<button type="button" class="rg-send-btn" data-rv="send-batch"' + (draftingReplyCount > 0 ? ' disabled' : '') + '>' + (pendingReplyCount > 0 ? '<span aria-hidden="true">𝕏</span>' : '') + '<span>' + (pendingReplyCount > 0 ? t('一键批量回复 (') + pendingReplyCount + ')' : L3('保存并关闭', 'Save and close', '保存して閉じる')) + '</span></button>'; // 原版 view.js primaryBtn：起草中禁用、无待发改「保存并关闭」
    host.innerHTML = '<div class="exp-backdrop rg-backdrop' + (firstOpen ? ' is-entering' : '') + '" data-rv="close-overlay"><section class="rg-modal' + (firstOpen ? ' is-entering' : '') + '" role="dialog" aria-modal="true" aria-label="' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '">' +
      '<div class="rg-head"><div class="rg-title-row"><div class="rg-title-main"><span class="rg-head-mascot" aria-hidden="true">' + (items.length ? replySpiritHtml() : spriteHtml()) + '</span><div><div class="rg-title">' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '</div><div class="rg-sub">' + esc(!items.length && !uncertainCount && repliedItems.length ? L3('已自动过滤你回过的评论，展开可查看回复。', 'Comments you replied to are excluded. Expand to view your replies.', '返信済みコメントは除外済み。展開して確認できます。') : items.length ? L3('确认后将逐条核对并发送，已回复的评论会自动跳过。', 'Each comment is checked again before sending. Already answered comments are skipped.', '送信前に1件ずつ確認し、返信済みは自動でスキップします。') : uncertainCount ? L3('以下评论暂时无法确认是否已回复，已排除在批量发送外，请查看原评论或重新巡检。', 'Reply status could not be confirmed for these comments. Open them on X or rescan.', '以下のコメントは返信済みか確認できないため一括送信から除外しました。Xで確認するか再巡回してください。') : t('先核对你已有的回复，再为未回复的评论起草。')) + '</div></div></div>' +
      '<div class="exp-actions"><button type="button" class="chip-xs" data-rv="rescan"' + (reviewSending ? ' disabled' : '') + '>' + t('重新巡检') + '</button><button type="button" class="exp-close" data-rv="close-modal" title="' + t('关闭') + '" aria-label="' + t('关闭') + '">✕</button></div></div>' +
      '<div class="rg-subbar"><div class="rg-sub-info"><span class="rg-chip">' + esc(winText) + '</span>' +
      (postScope && scopeTotalUnreplied > items.length ? '<span class="rg-chip">' + t('本批 ') + items.length + t(' / 共 ') + scopeTotalUnreplied + t(' 条未回复') + '</span>' : '') +
      (uncertainCount ? '<span class="rg-chip is-uncertain">' + t('待核实 ') + uncertainCount + t(' 条') + '</span>' : '') + '<span class="rg-chip is-brain">' + esc(brainLabel()) + '</span>' + (settings.replyReviewVoiceHandle ? '<span class="rg-chip is-voice">' + esc(L3('分身：', 'Voice: ', '分身：') + '@' + String(settings.replyReviewVoiceHandle).replace(/^@+/, '')) + '</span>' : '') + (repliedItems.length ? '<button type="button" class="rg-chip is-replied" data-rv="replied-toggle" aria-expanded="' + (repliedOpen ? 'true' : 'false') + '">' + t('已回复 ') + repliedItems.length + t(' 条') + ' ' + (repliedOpen ? '▴' : '▾') + '</button>' : '') + (filteredBlacklistCount > 0 ? '<span class="rg-chip is-bl">' + t('已自动过滤 ') + filteredBlacklistCount + t(' 条黑名单') + '</span>' : '') +
      ((state.blacklist || []).length ? '<span class="rg-chip is-bl">' + t('黑名单 ') + (state.blacklist || []).length + t(' 人') + '</span>' : '') + '</div>' +
      (reviewSending ? '' : '<div class="rg-sub-acts"><button type="button" class="link-btn" data-rv="select-normal">' + t('仅选正常评论') + '</button><button type="button" class="link-btn" data-rv="skip-all">' + t('全跳过') + '</button></div>') + '</div></div>' +
      '' + (repliedOpen && repliedItems.length ? '<div class="rg-replied-list">' + repliedItems.map((x) => '<div class="rg-replied-item"><div class="rg-replied-hd"><b>' + esc(x.authorName || x.authorHandle) + '</b><span>@' + esc(x.authorHandle) + (x.createdAt ? ' · ' + esc(fmtAgo(x.createdAt, Date.now())) : '') + '</span>' + ((x.replyUrl || x.url) ? '<a class="rg-replied-link" href="' + esc(x.replyUrl || x.url) + '" target="_blank" rel="noopener">' + t('查看回复') + ' ↗</a>' : '') + '</div>' + (x.parentText ? '<div class="rg-parent"><span class="rg-parent-dot" aria-hidden="true"></span><span class="rg-parent-txt"><b>' + t('原帖') + '</b> ' + esc(x.parentText) + '</span></div>' : '') + '<div class="rg-comment">' + esc(x.text) + '</div>' + (x.replyText ? '<div class="rg-replied-mine"><b>' + t('我的回复') + '</b> ' + esc(x.replyText) + '</div>' : '') + '</div>').join('') + '</div>' : '') + '<div class="rg-list">' + body + '</div>' + (reviewNotice ? '<div class="rg-notice' + (reviewNoticeKind === 'err' ? ' err' : '') + '">' + esc(reviewNotice) + '</div>' : '') +
      '<div class="rg-foot"><div class="rg-foot-left">' + muteMenuHtml() + '<span class="rg-foot-stat">' + esc(summary) + '</span></div>' + primaryBtn + '</div></section></div>';
    if (prevScroll) { const nl = host.querySelector('.rg-list'); if (nl) nl.scrollTop = prevScroll; }
    stopScanCanvas();
    if (flightLayer) { const bd = host.querySelector('.rg-backdrop'); if (bd) bd.appendChild(flightLayer); }
    // 仅无卡片 -> 审查卡片的过渡播领飞（原版 renderRgModalPortal 同口径）
    if (previousGrid && !previousGrid.isConnected && stopRgReveal) stopRgReveal();
    if (!previousGrid && items.length && !reviewSending && !reviewFinished) {
      const rf = window.XAM && window.XAM.replyFlight;
      if (rf) stopRgReveal = rf.reveal(host, () => { stopRgReveal = null; });
    }
    syncFlight();
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', async (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { if (reviewSending) reviewStopRequested = true; closeModal(host); return; }
      if (act === 'rescan') { if (postScope) openPostPatrol(postScope.postId); else startSummonScan(); return; }
      if (act === 'replied-toggle') { repliedOpen = !repliedOpen; renderModal(); return; }
      if (act === 'mute-toggle') { muteMenuOpen = !muteMenuOpen; renderModal(); return; }
      if (act === 'snooze') {
        state.mutedUntil = snoozeUntil(b.getAttribute('data-v'), Date.now());
        saveState({ mutedAuthoritative: true }); muteMenuOpen = false; renderModal(); return;
      }
      if (act === 'freq') {
        const v = b.getAttribute('data-v') === 'low' ? 'low' : 'normal';
        settings.replyReviewFreq = v;
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewFreq: v }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewFreq: v }) }); } catch (e) {}
        muteMenuOpen = false; renderModal(); return;
      }
      if (act === 'auto-off') {
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewAuto: false }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewAuto: false }) }); } catch (e) {}
        muteMenuOpen = false; reviewNotice = t('已关闭自动巡检，仍可手动巡检'); renderModal(); return;
      }
      if (act === 'select-normal' || act === 'skip-all') {
        items.forEach((it) => { if (it.sendStatus !== 'sent') it.decision = act === 'skip-all' ? 'skip' : (it.risk === 'none' && String(it.draft || '').trim() ? 'reply' : 'skip'); });
        renderModal(); return;
      }
      if (act === 'stop') { reviewStopRequested = true; renderModal(); return; }
      if (act === 'send-batch') { await sendBatch(); return; }
    }));
    host.querySelectorAll('[data-rv-draft]').forEach((ed) => ed.addEventListener('input', () => {
      const item = items[Number(ed.getAttribute('data-rv-draft'))];
      if (!item) return;
      item.draft = ed.value; item.draftError = '';
      if (item.sendStatus !== 'unknown' && item.sendStatus !== 'sent') { item.sendStatus = ''; item.sendError = ''; }
    }));
    host.querySelectorAll('[data-rv-act]').forEach((b) => b.addEventListener('click', async () => {
      if (reviewSending) return;
      const i = Number(b.getAttribute('data-i')), act = b.getAttribute('data-rv-act');
      const item = items[i];
      if (!item || item.sendStatus === 'sent' || item.reviewApplied) return;
      if (act === 'decide') {
        const v = b.getAttribute('data-v');
        // 已选回复再点只切换 decision（缺陷#10，照原版）：绝不直接发送，
        // 发送只走底部批量按钮的用户点击
        item.decision = (v === 'reply' && item.decision === 'reply') ? 'skip' : v;
        if (item.sendStatus !== 'unknown' && item.sendStatus !== 'sent') { item.sendStatus = ''; item.sendError = ''; }
        renderModal(); return;
      }
      if (act === 'reason') { item.blacklistReason = b.getAttribute('data-v'); renderModal(); return; }
      if (act === 'regen') {
        if (item.busy) return;
        item.busy = true; item.draftError = ''; renderModal();
        try {
          await loadState();
          const [persona, voicePersona] = await Promise.all([loadSpritePersona(), loadVoicePersona(item.id)]);
          const prompt = R.buildDraftPrompt({ candidates: [item], myHandle: selfHandle, persona, voicePersona, template: settings.aiSpriteReplyStyle || '', includeAi: true, lang: uiLang() });
          const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: false, maxTokens: 1200 });
          if (!res || !res.ok) throw new Error(res && res.error || t('AI 起草失败'));
          const next = R.parseDraftResponse(res.text, [item]);
          if (!next.length || !next[0].draft) throw new Error(t('AI 未给出草稿，请重试或手动修改。'));
          item.draft = next[0].draft; item.risk = next[0].risk || item.risk; item.riskNote = next[0].riskNote || '';
        } catch (e) { item.draftError = friendlyAIError(e); }
        finally { item.busy = false; renderModal(); }
      }
    }));
  }

  // 发送前回读 storage 复查：另一标签页可能已回复/已标 unknown，
  // 本页内存态过期时直接发会重复回复。读失败 fail-closed 不发送。
  // 返回 'ok' | 'replied' | 'unknown' | 'unverified'
  async function recheckBeforeSend(item) {
    const id = String(item && item.id || '');
    if (!id) return 'unverified';
    const localReplied = new Set(replied);
    const localUnknown = new Set((state.unknownIds || []).map(String));
    const loaded = await loadState();
    if (!loaded) return 'unverified';
    // 与本地并集：本页刚发送尚未落盘的记录不能被回读旧快照冲掉
    localReplied.forEach((x) => replied.add(x));
    const mergedUnknown = new Set((state.unknownIds || []).map(String));
    localUnknown.forEach((x) => mergedUnknown.add(x));
    state.unknownIds = Array.from(mergedUnknown).slice(-400);
    if (replied.has(id)) return 'replied';
    if (mergedUnknown.has(id)) return 'unknown';
    return 'ok';
  }

  function inlineSend(item) {
    return new Promise((resolve) => {
      const inline = window.XAM && window.XAM.replyReview && window.XAM.replyReview.inlineReply;
      if (typeof inline !== 'function') { resolve(false); return; }
      let settled = false;
      // content.js 以 done(false,'unknown') 表示「点了发送但无法确认」：必须透传，
      // 布尔化吞掉会让上层当普通失败可重试，重复回复同一条评论。
      const done = (ok, reason) => { if (settled) return; settled = true; resolve(reason === 'unknown' ? 'unknown' : !!ok); };
      try { inline(item.id, (R.sanitizeDraft ? R.sanitizeDraft(item.draft) : String(item.draft || '').trim()), true, done); } catch (e) { done(false); }
      setTimeout(() => { if (!settled) { settled = true; resolve('unknown'); } }, 15000); // 原版发送超时 15s（缺陷#49）；超时=状态未知，禁止直接重试防重复发送
    });
  }


  // 跨页签原子预留：claim 拿到才复查+发送，防两页签同时通过复查重复回复
  async function acquireSendClaim(item) {
    if (!window.XAM || !window.XAM.claim) return { ok: true, release: () => {} };
    const key = 'reply-send:' + (selfHandle || 'me') + ':' + String(item && item.id || '');
    const res = await new Promise((r) => window.XAM.claim(key, 120000, (ok, rid) => r({ ok: !!ok, rid })));
    return { ok: res.ok, release: () => { if (res.ok && window.XAM.releaseClaim) window.XAM.releaseClaim(key, res.rid); } };
  }

  async function sendSingle(item) {
    if (reviewSending || !item || item.sendStatus === 'sent' || item.sendStatus === 'unknown' || item.reviewApplied) return;
    const text = R.sanitizeDraft ? R.sanitizeDraft(item.draft) : String(item.draft || '').trim();
    if (!text) { item.sendStatus = 'error'; item.sendError = t('回复内容为空'); renderModal(); return; }
    reviewSending = true; reviewStopRequested = false; reviewFinished = false; reviewNotice = ''; reviewNoticeKind = '';
    let sendClaim = null;
    try {
      // 连发间隔：上一条发出后随机 2.5–4.5 秒内再点，先等满间隔（可停止取消）
      const waitMs = lastReplySentAt ? lastReplySentAt + nextReplyDelayMs - Date.now() : 0;
      if (waitMs > 0) {
        reviewNotice = t('已发送，随机间隔约') + ' ' + Math.ceil(waitMs / 1000) + ' ' + t('秒后继续，可随时停止');
        renderModal();
        const until = Date.now() + waitMs;
        while (!reviewStopRequested && Date.now() < until) {
          await new Promise((resolve) => setTimeout(resolve, Math.min(250, until - Date.now())));
        }
        if (reviewStopRequested) { reviewNotice = t('已停止发送'); return; }
      }
      sendClaim = await acquireSendClaim(item);
      if (!sendClaim.ok) { reviewNotice = t('已在其他标签页处理，已跳过'); return; }
      const recheck = await recheckBeforeSend(item);
      if (recheck === 'replied') { item.sendStatus = 'sent'; item.sendError = ''; reviewNotice = t('已在其他标签页回复，已跳过'); return; }
      if (recheck === 'unknown') { item.sendStatus = 'unknown'; item.sendError = t('发送状态未知，请先去 X 核对，勿重复发送'); reviewNotice = item.sendError; reviewNoticeKind = 'err'; return; }
      if (recheck !== 'ok') { item.sendStatus = 'error'; item.sendError = t('无法确认发送状态，已暂停发送，请刷新后重试'); reviewNotice = item.sendError; reviewNoticeKind = 'err'; return; }
      startFlight([item]);
      item.sendStatus = 'sending'; item.sendError = ''; reviewNotice = ''; renderModal();
      const ok = await inlineSend(item);
      if (ok === 'unknown') { item.sendStatus = 'unknown'; recordUnknown(item); item.sendError = t('发送状态未知，请先去 X 核对，勿重复发送'); reviewNotice = item.sendError; reviewNoticeKind = 'err'; return; }
      item.sendStatus = ok ? 'sent' : 'error';
      item.sendError = ok ? '' : t('发送失败');
      if (!ok) { reviewNotice = t('部分回复发送失败，可点击卡片内链接去 X 手动完成'); reviewNoticeKind = 'err'; }
      else {
        item.replyText = text; replied.add(String(item.id)); recordReplied(item, text);
        state = R.applyDecision(state, Object.assign({}, item, { author: item.authorHandle }), 'reply'); saveState();
        lastReplySentAt = Date.now();
        nextReplyDelayMs = R.randomReplyDelayMs ? R.randomReplyDelayMs() : 3500;
        reviewNotice = t('已发送这一条回复');
      }
    } finally {
      if (sendClaim) sendClaim.release();
      reviewSending = false; if (!modalClosed) renderModal();
    }
  }

  async function sendBatch() {
    if (reviewSending) return;
    reviewSending = true; reviewStopRequested = false; reviewFinished = false; reviewNotice = '';
    renderModal();
    let failedCount = 0;
    try {
      // 发送前统一保存 skip/block（缺陷#9，照原版 executeBatchReplySend）：
      // 中途停止也不会丢黑名单/跳过决定；黑名单带原因/名称/时间落账
      for (const item of currentItems) {
        if (item.sendStatus === 'sent' || item.reviewApplied) continue;
        if (item.decision === 'blacklist' || item.decision === 'skip') {
          state = R.applyDecision(state, Object.assign({}, item, {
            author: item.authorHandle,
            blockReason: item.blacklistReason || (item.risk === 'bot' || item.risk === 'spam' ? item.risk : 'skip'),
          }), item.decision === 'blacklist' ? 'block' : 'skip');
          item.reviewApplied = true;
        }
      }
      await saveState();
      renderModal();
      const queue = currentItems.filter((item) => item.decision === 'reply'
        && item.sendStatus !== 'sent' && item.sendStatus !== 'unknown'
        && (state.unknownIds || []).indexOf(String(item.id)) < 0 && !item.reviewApplied);
      if (queue.length) { renderModal(); startFlight(queue); }
      for (let qi = 0; qi < queue.length; qi++) {
        const item = queue[qi];
        try { if (!chrome.runtime.id) { reviewNotice = t('扩展已更新，请刷新页面后继续'); failedCount++; break; } } catch (e) { failedCount++; break; }
        if (reviewStopRequested) break;
        const text = R.sanitizeDraft ? R.sanitizeDraft(item.draft) : String(item.draft || '').trim();
        if (!text) { item.sendStatus = 'error'; item.sendError = t('回复内容为空'); failedCount++; renderModal(); continue; }
        const sendClaim = await acquireSendClaim(item);
        if (!sendClaim.ok) { reviewNotice = t('已在其他标签页处理，已跳过'); renderModal(); continue; }
        const recheck = await recheckBeforeSend(item);
        if (recheck === 'replied') { sendClaim.release(); item.sendStatus = 'sent'; item.sendError = ''; reviewNotice = t('已在其他标签页回复，已跳过'); renderModal(); continue; }
        if (recheck === 'unknown') { sendClaim.release(); item.sendStatus = 'unknown'; item.sendError = t('发送状态未知，请先去 X 核对，勿重复发送'); reviewNotice = item.sendError; reviewNoticeKind = 'err'; failedCount++; renderModal(); break; }
        if (recheck !== 'ok') { sendClaim.release(); item.sendStatus = 'error'; item.sendError = t('无法确认发送状态，已暂停发送，请刷新后重试'); reviewNotice = item.sendError; reviewNoticeKind = 'err'; failedCount++; renderModal(); break; }
        item.sendStatus = 'sending'; item.sendError = ''; renderModal();
        const ok = await inlineSend(item);
        if (ok === 'unknown') {
          item.sendStatus = 'unknown'; recordUnknown(item); item.sendError = t('发送状态未知，请先去 X 核对，勿重复发送');
          reviewNotice = item.sendError; reviewNoticeKind = 'err'; failedCount++; sendClaim.release(); renderModal(); break;
        }
        sendClaim.release();
        item.sendStatus = ok ? 'sent' : 'error';
        item.sendError = ok ? '' : t('发送失败');
        if (!ok) { failedCount++; reviewNotice = t('部分回复发送失败，可点击卡片内链接去 X 手动完成'); reviewNoticeKind = 'err'; }
        else {
          item.replyText = text; replied.add(String(item.id)); recordReplied(item, text); lastReplySentAt = Date.now(); nextReplyDelayMs = R.randomReplyDelayMs ? R.randomReplyDelayMs() : 3500;
          state = R.applyDecision(state, Object.assign({}, item, { author: item.authorHandle }), 'reply'); saveState();
        }
        renderModal();
        // 队列中间等待 2.5–4.5s（缺陷#9）：最后一条与失败后不等待
        const hasNext = qi < queue.length - 1;
        if (ok && hasNext && !reviewStopRequested) {
          const waitMs = R.randomReplyDelayMs ? R.randomReplyDelayMs() : 3500;
          reviewNotice = t('已发送，随机间隔约') + ' ' + Math.round(waitMs / 1000) + ' ' + t('秒后继续，可随时停止');
          renderModal();
          const until = Date.now() + waitMs;
          while (!reviewStopRequested && Date.now() < until) {
            await new Promise((resolve) => setTimeout(resolve, Math.min(250, until - Date.now())));
          }
          reviewNotice = '';
        }
      }
      // 仅全成功且未停止才 finished（缺陷#9）；失败/停止保留可重试状态
      reviewFinished = failedCount === 0 && !reviewStopRequested;
      if (!reviewNotice) reviewNotice = reviewStopRequested ? t('已停止发送') : (reviewFinished ? t('审查结果已保存') : t('部分未完成，可修正后重试'));
    } finally {
      reviewSending = false; if (!modalClosed) renderModal();
    }
  }

  function spriteUrl() {
    try { return chrome.runtime.getURL(SPRITE); } catch (e) { return SPRITE; }
  }

  // 精灵用内联 SVG（带施法动画）：外部 .svg 作 <img> 时缺 xmlns 会破图，
  // 且依赖 web_accessible_resources；内联零请求、永不破图。核心未就绪才回退图片。
  // 巡检探头精灵：对齐原版 renderReplyGuardPeek 的 .cp-mascot（MASCOT_CLOUD_SVG
  // 66x60、top:-44px/right:40px、cp-peek 3.2s 浮动），无信封/绿勾附加图。
  function peekSpriteHtml() { return spriteHtml(); }
  // 免打扰图标：原版 ICONS.bellOff（cp-bell-ic 13px，hover 摇铃+斜杠动画，AGPL-3.0）
  function muteIconHtml() {
    return '<svg class="cp-bell-ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="cp-bell-body"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H4a1 1 0 0 1-.8-1.6A5.4 5.4 0 0 0 6 11V8c0-.7.1-1.4.4-2"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></g><path class="cp-bell-slash" d="M3 3l18 18"/></svg>';
  }
  function spriteHtml() {
    const core = window.XAM && window.XAM.aiSpriteCore;
    if (core && core.MASCOT_CLOUD_SVG) return core.MASCOT_CLOUD_SVG;
    return '<img src="' + esc(spriteUrl()) + '" alt="" draggable="false">';
  }

  /** 工作台小按钮直达的「待回复审查」空态：先说明规则，再一键召唤精灵巡检。 */
  function showReviewIntro() {
    const host = ensureRoot();
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay">' +
      '<section class="xam-rv-modal is-intro" role="dialog" aria-modal="true" aria-label="' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '">' +
      '<header><div><b>' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '</b><span>' + t('AI 已批量草拟并标注风险，确认后将逐条自然回复') + '</span></div>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-intro-body">' +
      '<div class="xam-rv-intro-icon">' + spriteHtml() + '</div>' +
      '<b>' + t('你可以召唤精灵帮你自动巡查评论区，并编写回复文案') + '</b>' +
      '<p>' + t('自动筛查近 24h 未回复评论，单批最多 5 条；自动跳过 AI 机器人和黑名单') + '</p>' +
      '<button type="button" class="xam-rv-intro-cta" data-rv="intro-start"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/><path d="M19 15l.8 2.7L22.5 18.5l-2.7.8L19 22l-.8-2.7-2.7-.8 2.7-.8z"/></svg> ' + t('立即召唤精灵') + '</button>' +
      '</div>' +
      '<footer><span>' + t('当前大脑：AI（自备 Key）') + '</span>' +
      '<button type="button" data-rv="intro-settings">' + t('调整巡检设置') + '</button></footer>' +
      '</section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { closeModal(host); return; }
      if (act === 'intro-settings') { host.innerHTML = ''; try { window.dispatchEvent(new CustomEvent('xam_open_patrol_settings')); } catch (e) {} return; }
      if (act === 'intro-start') { startSummonScan(); }
    }));
  }


  /* 单帖巡检 + 一键全部回复/点赞（对齐 XGuru 商店版 0.1.26：main.js
   * fetchPostCommentNodes/paginatePostDetail/openPostReplyPatrol/
   * requestTweetLike/cancelReplyGuardScan + pro/post-reply-all 操作条与
   * 丘比特点赞舞台）。咱们全免费：不带 Pro 徽章、直接开放。 */
  let postScope = null; // {postId}
  let uncertainItems = [];
  let scopeTotalUnreplied = 0;
  let patrolRateLimitedUntil = 0;
  const likedTweetIds = new Set(); // requestTweetLike 成功回填（原版 tweetMetaCache.favorited）
  /* 0.1.26 main.js resetPostScopeState/cancelReplyGuardScan 咱们映射：
   * reset 清单帖 scope 全家；cancel 递增代际使在飞巡检结果作废，
   * 起草在飞时发 xam_grok_cancel（后台无此消息则无害忽略）。 */
  function resetPostScopeState() {
    postScope = null;
    scopeTotalUnreplied = 0;
    uncertainItems = [];
    currentItems = [];
    repliedItems = [];
    filteredBlacklistCount = 0;
    reviewFinished = false;
    reviewNotice = '';
    reviewNoticeKind = '';
    finishedWhileClosed = false;
    notifyPending();
  }
  async function cancelReplyGuardScan(clearScope) {
    patrolScanSeq++;
    const hadDraft = draftInFlight;
    scanning = false;
    draftInFlight = false;
    finishedWhileClosed = false;
    if (clearScope !== false) resetPostScopeState();
    if (hadDraft) {
      try { chrome.runtime.sendMessage({ type: 'xam_grok_cancel', kind: 'text' }, () => { void (chrome.runtime && chrome.runtime.lastError); }); } catch (e) {}
    }
  }
  function fetchTweetDetail(postId, cursor) {
    return new Promise((resolve) => {
      const reqId = ++rvSeq;
      const timer = setTimeout(() => { rvWaiters.delete(reqId); resolve({ ok: false, error: 'timeout' }); }, 10000);
      rvWaiters.set(reqId, (data) => { clearTimeout(timer); resolve(data || { ok: false }); });
      rvPost({ type: 'tweetDetail', reqId, postId: String(postId), cursor: cursor || '', timeoutMs: 7500 });
    });
  }
  /* TweetDetail 节点解析（对齐 XGuru 商店版 0.1.26 src/core/copilot.js
   * extractGraphTweetNode/originalPostText）：x-web 新形状把正文放
   * details.full_text/fullText、计数放 counts、回复关系放
   * reply_to_results/reply_to_user_results，note/article 均有 camelCase
   * 别名；originalText 展开 t.co（entities.urls/url_entities）、剥媒体与
   * 引用 permalink 的 t.co。咱们候选只有一份 text，用 originalText 口径。 */
  function originalPostText(note, legacy, tweet) {
    const details = (tweet && tweet.details) || {};
    const raw = String(
      (note && note.text) ||
      details.full_text ||
      details.fullText ||
      legacy.full_text ||
      legacy.fullText ||
      (tweet && tweet.fullText) ||
      ''
    );
    if (!raw.includes('https://t.co/')) return raw.trim();
    const entities = (note && (note.entity_set || note.entitySet)) || legacy.entities;
    const urls = new Map();
    const urlLists = [
      entities && entities.urls,
      tweet && tweet.url_entities,
      tweet && tweet.urlEntities,
    ];
    for (const list of urlLists) {
      for (const item of list || []) {
        const expanded = item && (item.expanded_url || item.expandedUrl);
        if (item && item.url && /^https?:\/\//i.test(expanded)) urls.set(item.url, expanded);
      }
    }
    const mediaLists = [
      legacy.entities && legacy.entities.media,
      tweet && tweet.media_entities2,
      tweet && tweet.mediaEntities2,
      tweet && tweet.media_entities,
      tweet && tweet.mediaEntities,
    ];
    for (const list of mediaLists) {
      for (const item of list || []) {
        if (item && item.url) urls.set(item.url, '');
      }
    }
    if (legacy.quoted_status_permalink && legacy.quoted_status_permalink.url) urls.set(legacy.quoted_status_permalink.url, '');
    return raw.replace(/https:\/\/t\.co\/\w+/g, (url) => (urls.has(url) ? urls.get(url) : url)).trim();
  }
  function parseTweetDetailJson(text) {
    const out = { comments: [], bottomCursor: '', focal: null };
    let json;
    try { json = JSON.parse(text); } catch (e) { return out; }
    const byId = new Map();
    const visit = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 16) return;
      if (Array.isArray(node)) { node.forEach((n) => visit(n, depth + 1)); return; }
      const tweet = node.tweet && typeof node.tweet === 'object' ? node.tweet : node;
      const legacy = (tweet.legacy && typeof tweet.legacy === 'object') ? tweet.legacy : {};
      const details = (tweet.details && typeof tweet.details === 'object') ? tweet.details : {};
      const counts = (tweet.counts && typeof tweet.counts === 'object') ? tweet.counts : {};
      const note = (tweet.note_tweet && tweet.note_tweet.note_tweet_results && tweet.note_tweet.note_tweet_results.result) ||
        (tweet.noteTweet && tweet.noteTweet.noteTweetResults && tweet.noteTweet.noteTweetResults.result) || null;
      const artRes = (tweet.article && tweet.article.article_results && tweet.article.article_results.result) ||
        (tweet.article && tweet.article.articleResults && tweet.article.articleResults.result) || null;
      const articleTitle = artRes ? String(artRes.title || artRes.preview_text || artRes.previewText || '').trim() : '';
      const rawText = originalPostText(note, legacy, tweet) || articleTitle;
      const nodeText = articleTitle && rawText && rawText !== articleTitle && rawText.indexOf(articleTitle) < 0
        ? articleTitle + ' — ' + rawText : rawText;
      const nodeId = tweet.rest_id || tweet.restId || legacy.id_str || legacy.idStr;
      if (nodeText && nodeId) {
        const id = String(nodeId);
        const userRes = (tweet.core && tweet.core.user_results && tweet.core.user_results.result) ||
          (tweet.core && tweet.core.userResults && tweet.core.userResults.result) ||
          (tweet.core && tweet.core.userResult && tweet.core.userResult.result) ||
          (tweet.author && tweet.author.result) || null;
        const core = (userRes && userRes.core) || {};
        const uLegacy = (userRes && userRes.legacy) || {};
        const author = low(core.screen_name || core.screenName || uLegacy.screen_name || uLegacy.screenName || '');
        const prevNode = byId.get(id);
        if (author && (!prevNode || (!prevNode.favorited && (legacy.favorited || (tweet.perspective && tweet.perspective.favorited))))) {
          const detailMs = Number(details.created_at_ms != null ? details.created_at_ms
            : details.createdAtMs != null ? details.createdAtMs : tweet.createdAtMs);
          const parsedTime = (Number.isFinite(detailMs) && detailMs > 0)
            ? detailMs
            : Date.parse(legacy.created_at || legacy.createdAt || tweet.createdAt || '');
          const parentId = String(legacy.in_reply_to_status_id_str || legacy.inReplyToStatusIdStr ||
            (tweet.reply_to_results && tweet.reply_to_results.rest_id) ||
            (tweet.reply_to_results && tweet.reply_to_results.result && tweet.reply_to_results.result.rest_id) ||
            (tweet.replyToResults && tweet.replyToResults.restId) ||
            tweet.inReplyToStatusId || '');
          const replyUser = (tweet.reply_to_user_results && tweet.reply_to_user_results.result) ||
            (tweet.replyToUserResults && tweet.replyToUserResults.result) || null;
          const inReplyToScreenName = low(legacy.in_reply_to_screen_name || legacy.inReplyToScreenName ||
            details.in_reply_to_screen_name || details.inReplyToScreenName ||
            (replyUser && replyUser.core && (replyUser.core.screen_name || replyUser.core.screenName)) ||
            (replyUser && replyUser.legacy && (replyUser.legacy.screen_name || replyUser.legacy.screenName)) || '');
          const qRes = (tweet.quoted_status_result && tweet.quoted_status_result.result) ||
            (tweet.quotedStatusResult && tweet.quotedStatusResult.result) || null;
          const qTw = qRes && (qRes.tweet || qRes);
          const quotedStatusId = String(legacy.quoted_status_id_str || legacy.quotedStatusIdStr ||
            (qTw && (qTw.rest_id || qTw.restId)) || '');
          const rawReplyCount = legacy.reply_count != null ? legacy.reply_count
            : legacy.replyCount != null ? legacy.replyCount
            : counts.reply_count != null ? counts.reply_count : counts.replyCount;
          const attached = legacy.extended_entities && legacy.extended_entities.media ||
            legacy.extendedEntities && legacy.extendedEntities.media ||
            legacy.entities && legacy.entities.media ||
            tweet.media_entities2 || tweet.mediaEntities2 ||
            tweet.media_entities || tweet.mediaEntities;
          const photos = Array.isArray(attached) ? attached.filter((m) => m && m.type === 'photo')
            .map((m) => m.media_url_https || m.mediaUrlHttps)
            .filter((url) => /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.(?:jpg|jpeg|png|webp)$/i.test(url)) : [];
          byId.set(id, Object.assign({}, prevNode || {}, {
            id, authorHandle: author,
            authorName: String(core.name || uLegacy.name || author).slice(0, 80),
            authorAvatar: String((userRes && userRes.avatar && (userRes.avatar.image_url || userRes.avatar.imageUrl)) || uLegacy.profile_image_url_https || uLegacy.profileImageUrlHttps || '').replace(/_normal(\.(?:png|jpe?g|webp))$/i, '_big$1'),
            text: prevNode && prevNode.text && prevNode.text.length > nodeText.length ? prevNode.text : nodeText,
            ...(photos.length ? { photos } : {}),
            createdAt: (Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : 0) || R.snowflakeMs(id),
            parentId,
            inReplyToStatusId: parentId,
            inReplyToScreenName,
            parentHandle: inReplyToScreenName,
            conversationId: String(legacy.conversation_id_str || legacy.conversationIdStr || tweet.conversationId || ''),
            quotedStatusId,
            replyCount: Number.isInteger(rawReplyCount) ? rawReplyCount : null,
            isRetweet: !!(legacy.retweeted_status_result || legacy.retweetedStatusResult ||
              legacy.retweeted_status_id_str || legacy.retweetedStatusIdStr ||
              tweet.retweetedStatusResult || tweet.retweeted_status_result),
            favorited: Boolean((prevNode && prevNode.favorited) || legacy.favorited || (tweet.perspective && tweet.perspective.favorited)), // 0.1.26 copilot.js favorited 口径
            lang: String(legacy.lang || ''),
            url: 'https://x.com/' + author + '/status/' + id,
          }));
        }
      }
      if ((node.cursorType === 'Bottom' || node.cursor_type === 'Bottom') && typeof node.value === 'string' && node.value) {
        out.bottomCursor = node.value;
      }
      if (typeof node.entryId === 'string' && node.entryId.indexOf('cursor-bottom') === 0
        && node.content && typeof node.content.value === 'string' && node.content.value) {
        out.bottomCursor = node.content.value;
      }
      for (const k in node) { if (k !== 'entities') visit(node[k], depth + 1); }
    };
    visit(json, 0);
    out.comments = Array.from(byId.values());
    return out;
  }
  function notePatrolRate(res) {
    if (!res) return;
    if (res.status === 429) {
      patrolRateLimitedUntil = res.rateReset ? Number(res.rateReset) * 1000 : Date.now() + 60000;
    } else if (res.rateRemaining != null && Number(res.rateRemaining) <= 0 && res.rateReset) {
      patrolRateLimitedUntil = Number(res.rateReset) * 1000;
    }
  }
  async function fetchPostRepliesForPatrol(postId, maxBatch) {
    // 0.1.26：fetchPostRepliesForPatrol = paginatePostDetail + 候选够数提前停
    return paginatePostDetail(postId, 3, (pool) => {
      const col = R.collectPostUnrepliedCandidates({
        comments: pool, postId, myHandle: selfHandle,
        maxBatch, blacklist: state.blacklist,
        repliedIds: Array.from(replied).concat(Array.from(ownReplyByParent.keys())),
        handledIds: state.handledIds,
      });
      return col.candidates.length >= maxBatch;
    });
  }
  async function paginatePostDetail(postId, maxPages, shouldStop) {
    const pages = Math.max(1, Number(maxPages) || 5);
    const pool = new Map();
    let cursor = '';
    const seenCursors = new Set();
    let fetchedAny = false;
    let lastStatus = 0;
    let rootText = '';
    for (let page = 0; page < pages; page++) {
      if (Date.now() < patrolRateLimitedUntil) break;
      const res = await fetchTweetDetail(postId, cursor);
      lastStatus = (res && res.status) || 0;
      notePatrolRate(res);
      if (lastStatus === 429) break;
      if (!res || !res.ok || !res.body) break;
      const parsed = parseTweetDetailJson(res.body);
      fetchedAny = true;
      for (const c of parsed.comments) {
        if (c.id === String(postId)) rootText = c.text;
        const prev = pool.get(c.id);
        pool.set(c.id, prev ? Object.assign({}, prev, c, { favorited: Boolean(prev.favorited || c.favorited || likedTweetIds.has(c.id)) }) : c);
        if (low(c.authorHandle) === low(selfHandle) && c.parentId) {
          ownReplyByParent.set(c.parentId, { text: c.text, url: c.url });
        }
      }
      if (typeof shouldStop === 'function' && shouldStop(Array.from(pool.values()))) break;
      const next = parsed.bottomCursor;
      if (!next || seenCursors.has(next)) break;
      seenCursors.add(next);
      cursor = next;
    }
    return { ok: fetchedAny, status: lastStatus, comments: Array.from(pool.values()), rootText };
  }
  /* 0.1.26 main.js fetchPostCommentNodes：整帖评论节点（默认 5 页），
   * 供一键点赞候选/外部调用；咱们返回 comments 并兼容 tweets 别名。 */
  async function fetchPostCommentNodes(postId, maxPages) {
    const pid = String(postId || '');
    if (!/^\d{1,25}$/.test(pid)) return { ok: false, status: 0, comments: [], tweets: [] };
    await loadState(); ensureSelfHandle();
    const res = await paginatePostDetail(pid, maxPages == null ? 5 : maxPages);
    return { ok: res.ok, status: res.status, comments: res.comments, tweets: res.comments, rootText: res.rootText };
  }
  /* 0.1.26 main.js requestTweetLike：经 RV nonce 通道发 inject 的
   * FavoriteTweet（like-send req/done 咱们版），12s 超时，429 记限流，
   * 成功回填 likedTweetIds。DOM 点赞舞台不走此路（原版同样 DOM click），
   * 此为对外 likeTweet 接口与兜底通道。 */
  function requestTweetLike(tweetId) {
    const tid = String(tweetId || '').trim();
    if (!tid) return Promise.resolve({ ok: false, error: 'missing_params' });
    return new Promise((resolve) => {
      const reqId = ++rvSeq;
      const timer = setTimeout(() => {
        rvWaiters.delete(reqId);
        resolve({ ok: false, timedOut: true, error: t('点赞超时，请重试') });
      }, 12000);
      rvWaiters.set(reqId, (data) => {
        clearTimeout(timer);
        const res = data || { ok: false };
        notePatrolRate(res);
        if (res.ok) likedTweetIds.add(tid);
        resolve(res);
      });
      rvPost({ type: 'like', reqId, tweetId: tid });
    });
  }
  async function checkPatrolComment(c) {
    if (replied.has(String(c.id)) || ownReplyByParent.has(String(c.id))) return 'answered';
    if (Date.now() < patrolRateLimitedUntil) return 'unknown';
    const res = await fetchTweetDetail(c.id, '');
    notePatrolRate(res);
    if (!res || !res.ok || !res.body) return 'unknown';
    const parsed = parseTweetDetailJson(res.body);
    const focal = parsed.comments.find((x) => x.id === String(c.id));
    const children = parsed.comments.filter((x) => x.parentId === String(c.id));
    return R.inspectThread({
      myHandle: selfHandle, children,
      replyCount: focal && Number.isInteger(focal.replyCount) ? focal.replyCount : null,
    });
  }
  async function openPostPatrol(postId) {
    const pid = String(postId || '');
    if (!/^\d{1,25}$/.test(pid)) return;
    // 0.1.26 openPostReplyPatrol：同帖在飞→重开弹窗；发送中→不打扰；
    // 异帖/异任务在飞→cancelReplyGuardScan 后接管；关窗完成→直接重开结果。
    if (scanning || reviewSending) {
      if (postScope && postScope.postId === pid) { if (scanning) showScanScanning('scanning'); else { modalClosed = false; renderModal(); } return; }
      if (reviewSending) { showToast(t('正在巡检，请稍候')); return; }
      await cancelReplyGuardScan(true);
    }
    if (postScope && postScope.postId === pid && finishedWhileClosed && currentItems.length) {
      finishedWhileClosed = false;
      modalClosed = false;
      renderModal();
      return;
    }
    resetPostScopeState();
    draftInFlight = false;
    postScope = { postId: pid };
    const seq = ++patrolScanSeq;
    scanning = true;
    showScanScanning('scanning');
    try {
      await loadState(); ensureSelfHandle();
      if (seq !== patrolScanSeq) return;
      if (!selfHandle) { showScanResult({ error: t('尚未识别当前账号，请刷新页面后重试') }); return; }
      const maxBatch = settings.replyReviewBatchLimit || 5;
      const fetched = await fetchPostRepliesForPatrol(pid, maxBatch);
      if (seq !== patrolScanSeq) return;
      if (!fetched.ok) {
        if (modalClosed) resetPostScopeState();
        else showScanResult({ error: fetched.status === 429 ? t('X 暂时限流，请过几分钟再扫描') : scanErrorText('http_' + (fetched.status || '')) });
        return;
      }
      const col = R.collectPostUnrepliedCandidates({
        comments: fetched.comments, postId: pid, myHandle: selfHandle,
        maxBatch, blacklist: state.blacklist,
        repliedIds: Array.from(replied).concat(Array.from(ownReplyByParent.keys())),
        handledIds: state.handledIds, rootText: fetched.rootText,
      });
      scopeTotalUnreplied = col.totalUnreplied;
      filteredBlacklistCount = col.filteredBlacklistCount;
      repliedItems = [];
      for (const a of col.answered) recordReplied(Object.assign({}, a, { authorHandle: a.author }));
      const open = [];
      for (const c of col.candidates) {
        const verdict = await checkPatrolComment(c);
        if (seq !== patrolScanSeq) return;
        if (verdict === 'answered') {
          recordReplied(Object.assign({}, c, { authorHandle: c.author }));
        } else if (verdict === 'unknown') {
          uncertainItems.push(Object.assign({}, c, { authorHandle: c.author }));
        } else open.push(c);
      }
      if (!open.length) {
        currentItems = [];
        if (modalClosed) resetPostScopeState();
        else if (uncertainItems.length || repliedItems.length) renderModal();
        else showScanResult({ empty: true, postScope: true, filteredBlacklist: col.filteredBlacklistCount });
        return;
      }
      scanning = false; // scan() 自行置位/代际，接力起草
      await scan(true, open.map((c) => Object.assign({}, c, { authorHandle: c.author, targetsMe: true })),
        { postScope: true });
    } finally {
      if (seq === patrolScanSeq) scanning = false;
    }
  }
  function uncertainCardHtml(c) {
    const avaHtml = c.authorAvatar && /^https?:\/\//i.test(c.authorAvatar)
      ? '<img class="rg-ava" src="' + esc(c.authorAvatar) + '" alt="">'
      : '<span class="rg-ava fb">' + esc((c.authorName || c.authorHandle || '?').slice(0, 1).toUpperCase()) + '</span>';
    return '<div class="rg-card is-uncertain" data-rg-uncertain="1">' +
      '<div class="rg-card-main"><div class="rg-card-top"><div class="rg-author">' + avaHtml +
      '<div class="rg-author-meta"><b>' + esc(c.authorName || c.authorHandle) + '</b><span>@' + esc(c.authorHandle) +
      (c.createdAt ? ' · ' + esc(fmtAgo(c.createdAt, Date.now())) : '') + '</span></div></div></div>' +
      '<div class="rg-risk-row"><span class="rg-risk-chip is-uncertain" title="' +
      esc(t('暂时无法确认你是否回过，已排除在批量回复之外。请查看原评论或重新巡检。')) + '">' +
      esc(t('⏳ 待核实 · 暂未确认是否回过')) + '</span></div>' +
      (c.parentText ? '<div class="rg-parent"><span class="rg-parent-dot" aria-hidden="true"></span><span class="rg-parent-txt"><b>' + t('原帖') + '</b> ' + esc(c.parentText) + '</span></div>' : '') +
      '<div class="rg-comment">' + esc(c.translatedText || c.text) + '</div>' +
      '<div class="rg-uncertain-note">' + esc(t('已排除在批量回复外，核对后可重新巡检')) + '</div>' +
      '<div class="rg-uncertain-acts">' + (c.url
        ? '<a class="rg-uncertain-link" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + t('查看原评论') + ' ↗</a>' : '') +
      '</div></div></div>';
  }

  /* ===== 一键全部点赞 · 丘比特舞台（照搬 XGuru 商店版 0.1.26
   * src/pro/post-reply-all/index.js：likeAllSpirit/cupidArrowSvg/
   * isLikeButtonLiked/findDomLikeTargets/getLastArticleRect/
   * createLikeStage/runDomLikeShow，动画数值/时长/文案原样）=====
   * 适配：view.actionSpirit→aiSpriteCore.actionSpirit，L(zh,en)→t() 碎片
   * （en/ja 查 i18n-core），proUi 授权/徽章去除（全免费），notify→showToast，
   * isBlacklisted→巡检黑名单，delayMs/scrollWaitMs/animMs 用原版默认值。 */
  const LIKE_BTN_ATTR = 'data-xam-post-like-all';
  const LIKE_STAGE_ATTR = 'data-xam-like-stage';
  const CUPID_ICON_PATH = 'src/assets/like-cupid.webp'; // 原版 src/pro/post-reply-all/like-cupid.webp 同图
  const MAX_LIKE_BATCH = (R && R.MAX_LIKE_BATCH) || 30;
  const MAX_SCROLL_STEPS = 18;
  const NON_LIKE_LABEL_RE = /回复|转发|转帖|书签|收藏|分享|浏览|查看|引用|grok|reply|repost|retweet|bookmark|share|view|quote|more|更多/i;
  const LIKE_LABEL_RE = /点赞|喜欢|\bunlike\b|\blike\b|いいね|좋아요|me gusta|j['’]aime/i;
  const LIKED_STATE_RE = /已点赞|已喜欢|取消点赞|取消喜欢|\bliked\b|\bunlike\b|いいね済み/i;
  const likeDelayMs = undefined;
  const likeScrollWaitMs = undefined;
  const likeAnimMs = undefined;
  let likeRun = null;
  let likeBtnEl = null;
  function spiritAction(prop) {
    const core = window.XAM && window.XAM.aiSpriteCore;
    return core && core.actionSpirit ? core.actionSpirit(prop) : '';
  }
  function cleanHandle(v) {
    return String(v || '').replace(/^@+/, '').trim();
  }
  function isLikeBlacklisted(handle) {
    const black = R && R.blacklistHandles ? R.blacklistHandles(state.blacklist) : [];
    return black.indexOf(low(handle)) >= 0;
  }
  function likeAllSpirit() {
    return spiritAction(
      '<g transform="translate(0 -1)">' +
      '<path fill="#f91880" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" ' +
      'd="M60 51C60 51 43 40.5 43 29.2a9.6 9.6 0 0 1 17-6.1 9.6 9.6 0 0 1 17 6.1C77 40.5 60 51 60 51Z"/>' +
      '<path fill="none" stroke="#ffd4e7" stroke-width="2" stroke-linecap="round" d="M49.5 27.5a5 5 0 0 1 4.2-3.4"/>' +
      '</g>'
    );
  }
  function cupidSpriteHtml() {
    let url = '';
    try { url = chrome.runtime.getURL(CUPID_ICON_PATH); } catch (e) {}
    if (url) {
      return '<span class="xgpla-cupid" aria-hidden="true"><img src="' + esc(url) + '" alt="" draggable="false"></span>';
    }
    return '<span class="xgpla-cupid" aria-hidden="true">' + likeAllSpirit() + '</span>';
  }
  function cupidArrowSvg() {
    return '<svg viewBox="0 0 48 20" fill="none" aria-hidden="true">' +
      '<path d="M2 10L8 5.5H14L10 10L14 14.5H8L2 10Z" fill="#ffb8d9" stroke="#f91880" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<rect x="9" y="8.4" width="24" height="3.2" rx="1.6" fill="#ffc43d"/>' +
      '<path d="M47 10C43.5 14 39.5 16.4 36.2 16.4C33.4 16.4 31.8 14.4 31.8 12.4C31.8 11.1 32.7 10.2 33.8 10C32.7 9.8 31.8 8.9 31.8 7.6C31.8 5.6 33.4 3.6 36.2 3.6C39.5 3.6 43.5 6 47 10Z" fill="#f91880" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/>' +
      '</svg>';
  }
  function isLikeButtonLiked(btn) {
    if (!btn || typeof btn.getAttribute !== 'function') return false;
    const tid = String(btn.getAttribute('data-testid') || '').toLowerCase();
    if (tid === 'unlike') return true;
    if (String(btn.getAttribute('aria-pressed') || '').toLowerCase() === 'true') return true;
    const label = String(btn.getAttribute('aria-label') || '');
    if (LIKED_STATE_RE.test(label)) return true;
    const cls = String(btn.className || '');
    if (/(?:^|\s)text-magenta-/.test(cls)) return true;
    return false;
  }

  function isInsideNestedQuote(el, article) {
    let cur = el ? el.parentElement : null;
    while (cur && cur !== article) {
      if (String(cur.tagName || '').toUpperCase() === 'ARTICLE') return true;
      const role = cur.getAttribute ? String(cur.getAttribute('role') || '').toLowerCase() : '';
      const isCard = role === 'link' || (cur.classList && cur.classList.contains('quoted-card'));
      if (isCard && cur.querySelector && cur.querySelector('a[href*="/status/"]')) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function extractStatusParts(href) {
    const raw = String(href || '').trim();
    if (!raw) return null;
    const clean = raw.replace(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com/i, '').split(/[?#]/)[0];
    const std = clean.match(/^\/([A-Za-z0-9_]+)\/status\/(\d+)\/?$/i);
    if (std) {
      return {
        authorHandle: std[1].toLowerCase() === 'i' ? '' : std[1],
        id: std[2],
      };
    }
    const web = clean.match(/^\/i\/web\/status\/(\d+)\/?$/i);
    if (web) return { authorHandle: '', id: web[1] };
    return null;
  }

  function extractArticleMeta(article) {
    if (!article || typeof article.querySelectorAll !== 'function') return null;
    let found = null;
    for (const a of article.querySelectorAll('a[href*="/status/"]')) {
      if (isInsideNestedQuote(a, article)) continue;
      const href = a.getAttribute ? a.getAttribute('href') : a.href;
      const parts = extractStatusParts(href);
      if (parts) {
        found = parts;
        break;
      }
    }
    if (!found) return null;
    let author = found.authorHandle;
    if (!author) {
      for (const node of article.querySelectorAll('a[href^="/"], span')) {
        if (isInsideNestedQuote(node, article)) continue;
        const txt = String(node.textContent || '').trim();
        const mh = txt.match(/^@([A-Za-z0-9_]{1,30})$/);
        if (mh) {
          author = mh[1];
          break;
        }
      }
    }
    return { id: found.id, authorHandle: cleanHandle(author) };
  }

  function findArticleLikeButton(article) {
    if (!article || typeof article.querySelectorAll !== 'function') return null;
    for (const b of article.querySelectorAll('button, [role="button"]')) {
      if (isInsideNestedQuote(b, article)) continue;
      const tid = b.getAttribute ? String(b.getAttribute('data-testid') || '').toLowerCase() : '';
      if (tid === 'like' || tid === 'unlike') return b;
      const label = b.getAttribute ? String(b.getAttribute('aria-label') || '') : '';
      if (label && NON_LIKE_LABEL_RE.test(label)) continue;
      const cls = String(b.className || '');
      const isXWebEngage = /\bx-engagement-button\b/.test(cls) &&
        (/magenta-/.test(cls) || LIKE_LABEL_RE.test(label));
      if (isXWebEngage) return b;
      if (label && LIKE_LABEL_RE.test(label)) return b;
    }
    return null;
  }

  function findDomLikeTargets(doc, opts) {
    const o = opts || {};
    const pid = String(o.postId || '').trim();
    const myLow = cleanHandle(o.myHandle).toLowerCase();
    const checkBlocked = typeof o.isBlacklisted === 'function' ? o.isBlacklisted : null;
    const visited = o.visitedIds instanceof Set ? o.visitedIds : null;
    if (!doc || typeof doc.querySelectorAll !== 'function') {
      return { targets: [], skippedLiked: 0, skippedBlacklist: 0, totalSeen: 0 };
    }
    const scope = (typeof doc.querySelector === 'function' && doc.querySelector('main')) || doc.body || doc;
    const articles = [...scope.querySelectorAll('article')];
    const targets = [];
    let skippedLiked = 0;
    let skippedBlacklist = 0;
    let totalSeen = 0;

    articles.forEach((article, order) => {
      if (!article || (article.closest && article.closest('[role="dialog"], [inert], [aria-hidden="true"]'))) return;
      if (article.parentElement && article.parentElement.closest && article.parentElement.closest('article, [role="link"]')) return;
      if (typeof article.getClientRects === 'function' && !article.getClientRects().length) return;
      const meta = extractArticleMeta(article);
      if (!meta || !meta.id) return;
      if (pid && meta.id === pid) return;
      totalSeen++;
      if (visited && visited.has(meta.id)) return;
      const authorLow = meta.authorHandle.toLowerCase();
      if (myLow && authorLow && authorLow === myLow) return;
      if (checkBlocked && meta.authorHandle && checkBlocked(meta.authorHandle)) {
        skippedBlacklist++;
        return;
      }
      const button = findArticleLikeButton(article);
      if (!button) return;
      if (typeof button.getClientRects === 'function' && !button.getClientRects().length) return;
      if (isLikeButtonLiked(button)) {
        skippedLiked++;
        return;
      }
      const rect = typeof button.getBoundingClientRect === 'function' ? button.getBoundingClientRect() : null;
      targets.push({
        id: meta.id,
        authorHandle: meta.authorHandle,
        article,
        button,
        top: rect && Number.isFinite(rect.top) ? rect.top : order,
        order,
      });
    });

    targets.sort((a, b) => (a.top - b.top) || (a.order - b.order));
    return { targets, skippedLiked, skippedBlacklist, totalSeen };
  }

  function getLastArticleRect(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const scope = (typeof doc.querySelector === 'function' && doc.querySelector('main')) || doc.body || doc;
    let best = null;
    for (const article of scope.querySelectorAll('article')) {
      if (!article || (article.closest && article.closest('[role="dialog"], [inert], [aria-hidden="true"]'))) continue;
      if (article.parentElement && article.parentElement.closest && article.parentElement.closest('article, [role="link"]')) continue;
      if (typeof article.getClientRects === 'function' && !article.getClientRects().length) continue;
      if (typeof article.getBoundingClientRect !== 'function') continue;
      const r = article.getBoundingClientRect();
      if (!r || !Number.isFinite(r.bottom) || (r.width === 0 && r.height === 0)) continue;
      if (!best || r.bottom >= best.bottom) best = r;
    }
    return best;
  }
  function bindPressIsolation(el) {
    el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    el.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
  }

  function isReducedMotion() {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function pointFromRect(rect, yBias = 0) {
    const r = rect || {};
    const left = Number.isFinite(r.left) ? r.left : 200;
    const width = Number.isFinite(r.width) ? r.width : 36;
    const top = Number.isFinite(r.top) ? r.top : 260;
    const height = Number.isFinite(r.height) ? r.height : 36;
    return { x: left + width / 2, y: top + height / 2 + yBias };
  }

  function viewportSize() {
    return {
      w: (typeof window !== 'undefined' && Number.isFinite(window.innerWidth) && window.innerWidth) || 1280,
      h: (typeof window !== 'undefined' && Number.isFinite(window.innerHeight) && window.innerHeight) || 800,
    };
  }

  function sleep(ms) {
    if (!ms || ms <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function createLikeStage({ isDark, onStop }) {
    const animMs = likeAnimMs;
    const instant = animMs === 0;
    const scale = typeof animMs === 'number' && animMs > 0 ? animMs : 1;
    let stage = null;
    let actor = null;
    let shoutEl = null;
    let hudBtn = null;
    let curPt = { x: 200, y: 200 };
    let destroyed = false;
    const timers = new Set();

    function later(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!destroyed) fn();
      }, ms);
      timers.add(id);
      return id;
    }

    function setActorPos(pt) {
      curPt = pt;
      if (!actor) return;
      actor.style.left = `${Math.round(pt.x)}px`;
      actor.style.top = `${Math.round(pt.y)}px`;
    }

    function spawnSpark(x, y, dx, dy, color, kind, duration, delay = 0) {
      if (!stage || destroyed) return;
      const el = document.createElement('span');
      el.className = `xgpla-spark is-${kind}`;
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.style.color = color;
      stage.appendChild(el);
      if (instant || typeof el.animate !== 'function' || isReducedMotion()) {
        later(() => el.remove(), instant ? 20 : duration);
        return;
      }
      const anim = el.animate([
        { opacity: 0, transform: 'translate(0,0) scale(.2) rotate(0deg)' },
        { opacity: 1, transform: `translate(${Math.round(dx * 0.45)}px,${Math.round(dy * 0.45)}px) scale(1.1) rotate(80deg)`, offset: 0.3 },
        { opacity: 0, transform: `translate(${Math.round(dx)}px,${Math.round(dy)}px) scale(.2) rotate(175deg)` },
      ], { duration, delay, easing: 'ease-out', fill: 'both' });
      const removeIt = () => el.remove();
      if (anim && anim.finished && typeof anim.finished.then === 'function') anim.finished.then(removeIt, removeIt);
      else later(removeIt, duration + delay + 40);
    }

    function emitBurst(x, y, count = 8) {
      if (!stage || destroyed) return;
      const palette = ['#f91880', '#ffb318', '#5bc0ff', '#ff70b8'];
      const ripple = document.createElement('span');
      ripple.className = 'xgpla-ripple';
      ripple.style.left = `${Math.round(x)}px`;
      ripple.style.top = `${Math.round(y)}px`;
      stage.appendChild(ripple);
      later(() => ripple.remove(), instant ? 20 : 540);

      const goldRing = document.createElement('span');
      goldRing.className = 'xgpla-ripple is-gold';
      goldRing.style.left = `${Math.round(x)}px`;
      goldRing.style.top = `${Math.round(y)}px`;
      stage.appendChild(goldRing);
      later(() => goldRing.remove(), instant ? 20 : 560);

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (i % 2 ? 0.2 : -0.15);
        const dist = 24 + (i % 3) * 14;
        spawnSpark(
          x,
          y,
          Math.cos(angle) * dist,
          Math.sin(angle) * dist - 8,
          palette[i % palette.length],
          i % 2 === 0 ? 'heart' : 'star',
          Math.round(520 * scale),
          i * 18
        );
      }
    }

    function emitTag(rect) {
      if (!stage || destroyed) return;
      const pt = pointFromRect(rect, -22);
      const tag = document.createElement('span');
      tag.className = 'xgpla-tag';
      tag.textContent = '♥ ' + t('已点赞');
      tag.style.left = `${Math.round(pt.x)}px`;
      tag.style.top = `${Math.round(pt.y)}px`;
      stage.appendChild(tag);
      if (!instant) later(() => tag.remove(), 980);
    }

    function ensureMounted(startRect) {
      if (destroyed) return;
      if (!stage) {
        stage = document.createElement('div');
        stage.className = 'xgpla-stage' + (typeof isDark === 'function' && isDark() ? ' dark' : '');
        stage.setAttribute(LIKE_STAGE_ATTR, '1');
        stage.setAttribute('data-phase', 'hopping');

        actor = document.createElement('div');
        actor.className = 'xgpla-actor';

        const halo = document.createElement('span');
        halo.className = 'xgpla-halo';
        const spiritWrap = document.createElement('span');
        spiritWrap.className = 'xgpla-spirit';
        spiritWrap.innerHTML = cupidSpriteHtml();
        const drop = document.createElement('i');
        drop.className = 'xgpla-drop';
        const puff = document.createElement('i');
        puff.className = 'xgpla-puff';
        shoutEl = document.createElement('span');
        shoutEl.className = 'xgpla-shout';

        actor.appendChild(halo);
        actor.appendChild(spiritWrap);
        actor.appendChild(drop);
        actor.appendChild(puff);
        actor.appendChild(shoutEl);
        stage.appendChild(actor);

        hudBtn = document.createElement('button');
        hudBtn.type = 'button';
        hudBtn.className = 'xgpla-hud';
        hudBtn.textContent = t('💘 丘比特已赞 ') + '0' + t(' 条 · 点击停止');
        bindPressIsolation(hudBtn);
        hudBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.isTrusted && typeof onStop === 'function') onStop();
        });
        stage.appendChild(hudBtn);

        document.body.appendChild(stage);

        const origin = pointFromRect(startRect, 0);
        setActorPos(origin);
        emitBurst(origin.x, origin.y, 6);
      } else if (!stage.isConnected && document.body) {
        document.body.appendChild(stage);
      }
    }

    async function hopTo(targetRect) {
      if (destroyed) return;
      ensureMounted(targetRect);
      stage.setAttribute('data-phase', 'hopping');
      const heartCenter = pointFromRect(targetRect, 0);
      const shootFromRight = heartCenter.x < 140;
      const dir = shootFromRight ? -1 : 1;
      actor?.classList.toggle('is-flipped', dir < 0);
      const to = { x: heartCenter.x - dir * 86, y: heartCenter.y - 10 };
      const from = curPt;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy);

      if (instant || isReducedMotion() || typeof actor?.animate !== 'function' || dist < 6) {
        setActorPos(to);
        return;
      }

      const duration = Math.round(Math.min(440, Math.max(220, 180 + dist * 0.38)) * scale);
      const arcLift = Math.min(64, 18 + dist * 0.12);
      const lean = dx >= 0 ? 10 : -10;
      const midX = (from.x + to.x) / 2;
      const midY = Math.min(from.y, to.y) - arcLift;

      // Magical trail stars & mini hearts left along Cupid's flight path
      const trailColors = ['#ffb318', '#f91880', '#ff8bc2', '#ffd166'];
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const inv = 1 - t;
        const bx = inv * inv * from.x + 2 * inv * t * midX + t * t * to.x;
        const by = inv * inv * from.y + 2 * inv * t * midY + t * t * to.y;
        spawnSpark(bx, by, (i % 2 ? -10 : 10), 12, trailColors[i % trailColors.length], i % 2 ? 'star' : 'heart', 420, Math.round(duration * t * 0.7));
      }

      const anim = actor.animate([
        { left: `${Math.round(from.x)}px`, top: `${Math.round(from.y)}px`, transform: 'scale(1.04,.94)' },
        { left: `${Math.round(midX)}px`, top: `${Math.round(midY)}px`, transform: `rotate(${lean}deg) scale(.96,1.08)`, offset: 0.48 },
        { left: `${Math.round(to.x)}px`, top: `${Math.round(to.y + 3)}px`, transform: `rotate(${-Math.round(lean * 0.4)}deg) scale(1.06,.92)`, offset: 0.88 },
        { left: `${Math.round(to.x)}px`, top: `${Math.round(to.y)}px`, transform: 'none' },
      ], { duration, easing: 'cubic-bezier(.25,.75,.35,1)', fill: 'both' });

      curPt = to;
      if (anim && anim.finished && typeof anim.finished.then === 'function') {
        await anim.finished.catch(() => {});
      } else {
        await sleep(duration);
      }
      setActorPos(to);
    }

    async function pressAndTag(targetRect, onImpact) {
      if (destroyed) return;
      ensureMounted(targetRect);
      const heartCenter = pointFromRect(targetRect, 0);
      const dir = curPt.x <= heartCenter.x ? 1 : -1;
      actor?.classList.toggle('is-flipped', dir < 0);

      stage.setAttribute('data-phase', 'aiming');
      const bowTip = { x: curPt.x + dir * 24, y: curPt.y + 4 };
      if (!instant && !isReducedMotion()) {
        spawnSpark(bowTip.x, bowTip.y, dir * 10, -10, '#ffb318', 'star', 240, 0);
        await sleep(Math.round(135 * scale));
      }
      if (destroyed) return;

      stage.setAttribute('data-phase', 'shooting');
      const dx = heartCenter.x - bowTip.x;
      const dy = heartCenter.y - bowTip.y;
      const angleDeg = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);

      const arrow = document.createElement('span');
      arrow.className = 'xgpla-arrow';
      arrow.innerHTML = cupidArrowSvg();
      arrow.style.left = `${Math.round(bowTip.x)}px`;
      arrow.style.top = `${Math.round(bowTip.y)}px`;
      arrow.style.transform = `rotate(${angleDeg}deg)`;
      stage.appendChild(arrow);

      if (!instant && !isReducedMotion() && typeof arrow.animate === 'function') {
        const flightMs = Math.round(190 * scale);
        for (let i = 1; i <= 3; i++) {
          const t = i / 4;
          spawnSpark(
            bowTip.x + dx * t,
            bowTip.y + dy * t,
            -dir * 12,
            (i % 2 ? -8 : 8),
            i % 2 ? '#ffb318' : '#f91880',
            i % 2 ? 'heart' : 'star',
            260,
            Math.round(flightMs * t * 0.7)
          );
        }
        const flight = arrow.animate([
          { left: `${Math.round(bowTip.x)}px`, top: `${Math.round(bowTip.y)}px`, transform: `rotate(${angleDeg}deg) scale(.85)` },
          { left: `${Math.round(heartCenter.x)}px`, top: `${Math.round(heartCenter.y)}px`, transform: `rotate(${angleDeg}deg) scale(1.08)` },
        ], { duration: flightMs, easing: 'cubic-bezier(.2,.85,.35,1)', fill: 'both' });
        if (flight && flight.finished && typeof flight.finished.then === 'function') {
          await flight.finished.catch(() => {});
        } else {
          await sleep(flightMs);
        }
      } else {
        arrow.style.left = `${Math.round(heartCenter.x)}px`;
        arrow.style.top = `${Math.round(heartCenter.y)}px`;
      }

      if (destroyed) return;
      if (typeof onImpact === 'function') onImpact();
      emitBurst(heartCenter.x, heartCenter.y, 10);
      emitTag(targetRect);
      if (!instant) {
        await sleep(Math.round((isReducedMotion() ? 70 : 120) * scale));
        arrow.remove();
        await sleep(Math.round((isReducedMotion() ? 40 : 120) * scale));
      }
    }

    function setPhase(phase) {
      if (!stage || destroyed) return;
      stage.setAttribute('data-phase', phase);
    }

    async function finish(anchor, { count, hitLimit }) {
      if (destroyed || !stage || !actor || !shoutEl) return;
      const vp = viewportSize();
      actor.classList.remove('is-flipped');
      const targetPt = anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)
        ? { x: anchor.x, y: anchor.y }
        : (anchor ? pointFromRect(anchor, -36) : curPt);
      const clamped = {
        x: Math.min(vp.w - 130, Math.max(130, targetPt.x)),
        y: Math.min(vp.h - 100, Math.max(165, targetPt.y)),
      };
      if (!instant && !isReducedMotion() && typeof actor.animate === 'function' &&
          Math.hypot(clamped.x - curPt.x, clamped.y - curPt.y) >= 8) {
        const glideMs = Math.round(240 * scale);
        const glide = actor.animate([
          { left: `${Math.round(curPt.x)}px`, top: `${Math.round(curPt.y)}px` },
          { left: `${Math.round(clamped.x)}px`, top: `${Math.round(clamped.y)}px` },
        ], { duration: glideMs, easing: 'ease-out', fill: 'both' });
        if (glide && glide.finished && typeof glide.finished.then === 'function') {
          await glide.finished.catch(() => {});
        } else {
          await sleep(glideMs);
        }
      }
      setActorPos(clamped);
      shoutEl.textContent = hitLimit
        ? t('先赞完 ') + count + t(' 条啦！')
        : t('终于点赞完了！');
      stage.setAttribute('data-phase', 'done');
      emitBurst(clamped.x, clamped.y, 10);
      if (instant) return;
      await sleep(isReducedMotion() ? 2200 : 3400);
      destroy();
    }

    function updateHud(count) {
      if (!hudBtn || destroyed) return;
      hudBtn.textContent = t('💘 丘比特已赞 ') + count + t(' 条 · 点击停止');
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      stage?.remove();
      stage = null;
      actor = null;
      shoutEl = null;
      hudBtn = null;
    }

    return {
      mount: ensureMounted,
      hopTo,
      pressAndTag,
      setPhase,
      updateHud,
      finish,
      destroy,
      getStageEl() { return stage; },
    };
  }
  function readScrollY() {
    if (typeof window !== 'undefined' && Number.isFinite(window.scrollY)) return window.scrollY;
    return document?.documentElement?.scrollTop || 0;
  }

  async function waitForScrollSettle(el, maxWaitMs = 950) {
    if (likeAnimMs === 0 || likeScrollWaitMs === 0) return;
    let prevY = readScrollY();
    let prevTop = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect().top : null;
    let stillTicks = 0;
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      await sleep(45);
      const curY = readScrollY();
      const curTop = el && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect().top : null;
      const yMoved = Math.abs(curY - prevY) >= 1.5;
      const elMoved = prevTop !== null && curTop !== null && Math.abs(curTop - prevTop) >= 1.5;
      if (!yMoved && !elMoved) {
        stillTicks++;
        if (stillTicks >= 2) break;
      } else {
        stillTicks = 0;
      }
      prevY = curY;
      prevTop = curTop;
    }
  }

  async function scrollDownStep(customStep) {
    if (typeof window === 'undefined' || typeof window.scrollBy !== 'function') return false;
    const beforeY = readScrollY();
    const vh = (Number.isFinite(window.innerHeight) && window.innerHeight) || 800;
    const step = Number.isFinite(customStep) && customStep > 0
      ? Math.round(customStep)
      : Math.min(480, Math.max(300, Math.round(vh * 0.52)));
    try {
      window.scrollBy({ top: step, behavior: (likeAnimMs === 0 || isReducedMotion()) ? 'auto' : 'smooth' });
    } catch (_) {
      window.scrollBy(0, step);
    }
    await waitForScrollSettle(null, 850);
    const wait = typeof likeScrollWaitMs === 'number' ? likeScrollWaitMs : 380;
    await sleep(wait);
    const afterY = readScrollY();
    // In fake DOM environments scrollY stays 0 but scrollBy still fires handlers synchronously
    return afterY > beforeY + 6 || beforeY === afterY;
  }

  async function ensureButtonInComfortZone(button) {
    if (!button || typeof button.getBoundingClientRect !== 'function') return;
    const rect = button.getBoundingClientRect();
    const vp = viewportSize();
    const top = Number.isFinite(rect?.top) ? rect.top : 200;
    const bottom = Number.isFinite(rect?.bottom) ? rect.bottom : top + 36;
    if (top >= 110 && bottom <= vp.h - 130) return;
    if (typeof button.scrollIntoView === 'function') {
      try {
        button.scrollIntoView({ behavior: (likeAnimMs === 0 || isReducedMotion()) ? 'auto' : 'smooth', block: 'center' });
      } catch (_) {
        button.scrollIntoView(true);
      }
      await waitForScrollSettle(button, 950);
    }
  }

  async function runDomLikeShow(info, owner, runValid) {
    // Dismiss any leftover finished stage cleanly before starting a fresh run
    document.querySelectorAll('[' + LIKE_STAGE_ATTR + '="1"]').forEach((n) => n.remove());

    let stage = null;
    const run = {
      stopped: false,
      postId: info.postId,
      owner,
      phase: 'scanning',
      done: 0,
      stage: null,
    };
    stage = createLikeStage({
      isDark: () => Boolean(replyAllBar && replyAllBar.classList.contains('dark')),
      onStop: () => {
        run.stopped = true;
        stage.destroy();
      },
    });
    run.stage = stage;
    likeRun = run;
    renderLikeLabel();

    const onKeyDown = (ev) => {
      if (ev && ev.key === 'Escape') {
        run.stopped = true;
        stage.destroy();
      }
    };
    if (typeof document.addEventListener === 'function') document.addEventListener('keydown', onKeyDown);

    const visitedIds = new Set();
    let likedCount = 0;
    let hitLimit = false;
    let lastRect = null;
    let lastTargetBtn = null;
    let idleScrolls = 0;
    let bottomStallScrolls = 0;
    let totalScrolls = 0;
    let lastSeenCount = -1;
    let shallowEndProbed = false;
    const canScroll = typeof window !== 'undefined' && typeof window.scrollBy === 'function';

    try {
      while (!run.stopped && runValid() && !hitLimit) {
        const scanRes = findDomLikeTargets(document, {
          postId: info.postId,
          myHandle: owner,
          isBlacklisted,
          visitedIds,
        });

        if (!scanRes.targets.length) {
          const vp = viewportSize();
          const lastArt = getLastArticleRect(document);
          const atVisibleTail = Boolean(likedCount > 0 && lastArt && Number.isFinite(lastArt.bottom) && lastArt.bottom < vp.h - 140);
          if (!canScroll || idleScrolls >= 3 || bottomStallScrolls >= 2 || totalScrolls >= MAX_SCROLL_STEPS) break;
          if (atVisibleTail && shallowEndProbed && scanRes.totalSeen <= lastSeenCount) break;
          lastSeenCount = scanRes.totalSeen;
          run.phase = likedCount > 0 ? 'liking' : 'scanning';
          stage.setPhase('scrolling');
          const prevY = readScrollY();
          const gentleStep = atVisibleTail ? Math.min(200, Math.max(120, Math.round(vp.h * 0.22))) : undefined;
          if (atVisibleTail) shallowEndProbed = true;
          await scrollDownStep(gentleStep);
          totalScrolls++;
          const nextY = readScrollY();
          if (prevY > 0 && Math.abs(nextY - prevY) < 4) bottomStallScrolls++;
          else bottomStallScrolls = 0;
          idleScrolls++;
          continue;
        }

        idleScrolls = 0;
        bottomStallScrolls = 0;
        shallowEndProbed = false;
        lastSeenCount = scanRes.totalSeen;
        const target = scanRes.targets[0];
        if (!target.button?.isConnected || isLikeButtonLiked(target.button)) {
          visitedIds.add(target.id);
          if (clickedOk) likedTweetIds.add(target.id);
          continue;
        }
        if (likedCount >= MAX_LIKE_BATCH) {
          hitLimit = true;
          break;
        }

        await ensureButtonInComfortZone(target.button);
        if (run.stopped || !runValid()) break;
        if (!target.button.isConnected || isLikeButtonLiked(target.button)) {
          visitedIds.add(target.id);
          continue;
        }

        const rect = typeof target.button.getBoundingClientRect === 'function' ? target.button.getBoundingClientRect() : null;
        if (likedCount === 0) {
          const btnRect = likeBtnEl && likeBtnEl.isConnected && typeof likeBtn.getBoundingClientRect === 'function'
            ? likeBtnEl.getBoundingClientRect()
            : (rect ? { left: rect.left - 86, top: Math.max(120, rect.top - 80), width: 36, height: 36 } : null);
          stage.mount(btnRect);
        }

        run.phase = 'liking';
        renderLikeLabel();

        await stage.hopTo(rect);
        if (run.stopped || !runValid()) break;

        // Re-read coordinates right after Cupid hovers so any late layout settle is accounted for
        const liveRect = typeof target.button.getBoundingClientRect === 'function' ? target.button.getBoundingClientRect() : rect;
        let clickedOk = false;
        await stage.pressAndTag(liveRect, () => {
          if (!target.button.isConnected || isLikeButtonLiked(target.button)) return;
          target.button.click();
          clickedOk = true;
        });
        visitedIds.add(target.id);

        if (clickedOk) {
          await sleep(likeAnimMs === 0 ? 0 : 110);
          likedCount++;
          run.done = likedCount;
          lastRect = liveRect;
          lastTargetBtn = target.button;
          stage.updateHud(likedCount);
          renderLikeLabel();
        }

        if (!run.stopped && runValid() && likedCount < MAX_LIKE_BATCH) {
          const wait = typeof likeDelayMs === 'number' ? likeDelayMs : (340 + Math.floor(Math.random() * 200));
          await sleep(wait);
        }
      }
    } finally {
      if (typeof document.removeEventListener === 'function') document.removeEventListener('keydown', onKeyDown);
      if (likeRun === run) likeRun = null;
      renderLikeLabel();
    }

    if (run.stopped) {
      stage.destroy();
      showToast(t('已暂停批量点赞（已赞 ') + likedCount + t(' 条）。'));
      return;
    }

    if (likedCount === 0) {
      stage.destroy();
      showToast(t('当前帖子评论已全部点赞，暂无可赞新评论。'));
      return;
    }

    if (hitLimit) {
      showToast(t('本批已赞 ') + likedCount + t(' 条（还有更多未赞评论，可再点一次继续）。'));
    }
    const vp = viewportSize();
    const liveBtnRect = lastTargetBtn && lastTargetBtn.isConnected && typeof lastTargetBtn.getBoundingClientRect === 'function'
      ? lastTargetBtn.getBoundingClientRect()
      : null;
    const fallbackRect = liveBtnRect || lastRect;
    const lastArtRect = getLastArticleRect(document);
    let finishAnchor = fallbackRect ? pointFromRect(fallbackRect, -36) : null;
    if (lastArtRect && Number.isFinite(lastArtRect.bottom) && lastArtRect.bottom > 60 && lastArtRect.bottom < vp.h - 140) {
      const ax = finishAnchor ? finishAnchor.x : (lastArtRect.left + lastArtRect.width * 0.72);
      finishAnchor = { x: ax, y: lastArtRect.bottom + 104 };
    }
    await stage.finish(finishAnchor, { count: likedCount, hitLimit });
  }
  function renderLikeLabel() {
    if (!likeBtnEl) return;
    const span = likeBtnEl.querySelector('span');
    let label = t('一键全部点赞');
    let aria = label;
    if (likeRun) {
      if (likeRun.phase === 'scanning') {
        label = t('寻找未赞评论…');
        aria = t('正在查找未点赞评论，点击暂停');
      } else {
        label = t('点赞中 ') + likeRun.done + t(' · 暂停');
        aria = label;
      }
    }
    if (span && span.textContent !== label) span.textContent = label;
    if (likeBtnEl.getAttribute('aria-label') !== aria) likeBtnEl.setAttribute('aria-label', aria);
    if (likeBtnEl.title !== aria) likeBtnEl.title = aria;
    likeBtnEl.classList.toggle('is-running', Boolean(likeRun));
  }
  function stopLikeRun() {
    if (!likeRun) return;
    likeRun.stopped = true;
    if (likeRun.stage) likeRun.stage.destroy();
  }

  /* 一键全部回复/点赞操作条（照搬 0.1.26 pro/post-reply-all locateSlot/CSS，去 Pro 徽章） */
  function isOwnStatusPath(pathname, owner) {
    const m = String(pathname || '').match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})/)
      || String(pathname || '').match(/^\/i\/web\/status\/(\d{1,25})/);
    if (!m) return null;
    if (m.length === 3) {
      return owner && m[1].toLowerCase() === String(owner).toLowerCase() ? m[2] : null;
    }
    return m[1];
  }
  function locateReplyAllSlot() {
    const scope = document.querySelector('main') || document.body;
    if (!scope) return null;
    const visible = (el) => !!(el && el.offsetParent !== null || (el && el.getClientRects && el.getClientRects().length));
    const candidates = scope.querySelectorAll('[data-testid="tweetButtonInline"], .xam-inline-reply-btn');
    for (const btn of candidates) {
      if (!visible(btn)) continue;
      if (btn.closest('[role="dialog"], [aria-hidden="true"]')) continue;
      const label = String(btn.textContent || '').trim();
      if (/^(Post|发帖|發佈|发布)$/.test(label)) continue;
      const form = btn.closest('form');
      const cell = btn.closest('[data-testid="cellInnerDiv"]');
      if (cell && !cell.querySelector('article')) return { parent: cell, before: null };
      if (form && form.parentElement) return { parent: form.parentElement, before: form.nextSibling };
      let p = btn.parentElement;
      for (let i = 0; i < 6 && p; i++) {
        if (p.querySelector && p.querySelector('[data-testid="tweetTextarea_0"], [data-testid="tweetTextarea_0_label"], [contenteditable="true"], textarea')) {
          return { parent: p.parentElement || p, before: p.nextSibling };
        }
        p = p.parentElement;
      }
    }
    // 原版 locateSlot form 兜底：带编辑器 + 回复提交钮的 form
    for (const form of scope.querySelectorAll('form')) {
      if (!form || (form.closest && form.closest('[role="dialog"], [aria-hidden="true"], [data-testid="tweetText"], [role="group"]'))) continue;
      if (form.getClientRects && !form.getClientRects().length) continue;
      const hasEditor = form.querySelector && form.querySelector('textarea, [contenteditable="true"], [data-testid="tweetTextarea_0_label"], .xam-inline-reply-btn');
      const hasReplyBtn = form.querySelector && Array.from(form.querySelectorAll('button, [role="button"]')).some((b) =>
        !(b.closest && b.closest('.xam-inline-reply-btn')) &&
        /^(?:回复|回覆|回復|Reply)$/i.test(String(b.textContent || '').trim()));
      if (hasEditor && hasReplyBtn && form.parentElement) {
        const cell = form.closest ? form.closest('[data-testid="cellInnerDiv"]') : null;
        if (cell && !cell.querySelector('article')) return { parent: cell, before: null };
        return { parent: form.parentElement, before: form.nextSibling };
      }
    }
    return null;
  }
  let replyAllBar = null;
  function syncPostReplyAllBar() {
    try {
      ensureSelfHandle();
      const postId = selfHandle ? isOwnStatusPath(location.pathname, selfHandle) : null;
      if (!postId) {
        stopLikeRun(); // 原版 removeBar(true)：离开自己帖子停批量点赞
        if (replyAllBar) { replyAllBar.remove(); replyAllBar = null; likeBtnEl = null; }
        return;
      }
      const slot = locateReplyAllSlot();
      if (!slot) { if (replyAllBar) { replyAllBar.remove(); replyAllBar = null; likeBtnEl = null; } return; }
      if (!replyAllBar || !replyAllBar.isConnected) {
        replyAllBar = document.createElement('div');
        replyAllBar.className = 'xam-reply-all-bar';
        replyAllBar.setAttribute('data-xam-reply-all', '1');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'xam-reply-all-btn';
        btn.setAttribute('data-xam-post-reply-all', '1');
        const core = window.XAM && window.XAM.aiSpriteCore;
        btn.innerHTML = (core && core.FEED_SPIRITS ? core.FEED_SPIRITS.post : '')
          + '<span></span>';
        bindPressIsolation(btn);
        btn.addEventListener('click', (ev) => {
          if (!ev.isTrusted) return;
          ev.preventDefault(); ev.stopPropagation();
          ensureSelfHandle();
          if (!selfHandle) { showToast(t('请确认当前 X 账号后重试。')); return; }
          const pid = isOwnStatusPath(location.pathname, selfHandle);
          if (pid) openPostPatrol(pid);
        });
        replyAllBar.appendChild(btn);
        // 一键全部点赞（0.1.26 第二钮）：运行中再点 = 暂停
        likeBtnEl = document.createElement('button');
        likeBtnEl.type = 'button';
        likeBtnEl.className = 'xam-reply-all-btn is-like';
        likeBtnEl.setAttribute(LIKE_BTN_ATTR, '1');
        likeBtnEl.innerHTML = likeAllSpirit() + '<span></span>';
        bindPressIsolation(likeBtnEl);
        likeBtnEl.addEventListener('click', async (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          if (!ev.isTrusted) return;
          if (likeRun) { stopLikeRun(); return; }
          ensureSelfHandle();
          if (!selfHandle) { showToast(t('请确认当前 X 账号后重试。')); return; }
          const pid = isOwnStatusPath(location.pathname, selfHandle);
          if (!pid) return;
          await loadState(); // 黑名单以最新巡检状态为准
          const owner = selfHandle;
          const route = location.pathname;
          const runValid = () => location.pathname === route && owner === selfHandle &&
            Boolean(isOwnStatusPath(location.pathname, owner));
          if (runValid()) runDomLikeShow({ postId: pid }, owner, runValid);
        });
        replyAllBar.appendChild(likeBtnEl);
      }
      const btn = replyAllBar.querySelector('[data-xam-post-reply-all]');
      const label = t('一键全部回复');
      if (btn) {
        btn.querySelector('span').textContent = label;
        btn.setAttribute('aria-label', label);
        btn.title = label;
      }
      renderLikeLabel();
      replyAllBar.classList.toggle('dark', document.documentElement.getAttribute('data-xam-theme') === 'dark'
        || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          && getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)'));
      if (replyAllBar.parentElement !== slot.parent || replyAllBar.nextSibling !== slot.before) {
        slot.parent.insertBefore(replyAllBar, slot.before || null);
      }
    } catch (e) {}
  }

  function openModal() { renderModal(); }

  function friendlyAIError(err) {
    const msg = String(err && err.message || err || '');
    if (/extension context invalidated|context invalidated/i.test(msg)) return t('扩展已更新，请刷新页面后重试。');
    if (/abort/i.test(msg)) return t('请求超时，请稍后重新扫描');
    return msg || t('AI 起草失败');
  }

  function sendAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (r) => {
          let lastErr = null;
          try { lastErr = chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (lastErr) resolve({ ok: false, error: friendlyAIError(lastErr.message) });
          else resolve(r || { ok: false, error: t('AI 起草失败') });
        });
      } catch (e) {
        resolve({ ok: false, error: friendlyAIError(e) });
      }
    });
  }


  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== SRC) return;
    ingest(ev.data.items);
  });

  // 对外接口：工作台账号头的「评论区巡检」按钮调用；只在通知页有候选数据，
  // 不在通知页时先引导过去（带 #xam-review 标记），到位后自动巡检一次。
  let pendingReview = false;
  function runFromWorkbench() {
    try {
      if (scanning) { showToast(t('正在巡检，请稍候')); return; }
      // 工作台按钮直达审查弹窗：已有草稿直接进审查，否则先显示空态与召唤入口。
      if (currentItems.length) openModal();
      else showReviewIntro();
    } catch (e) {}
  }
  try {
    window.XAM = window.XAM || {};
    window.XAM.replyReview = window.XAM.replyReview || {};
    window.XAM.replyReview.run = runFromWorkbench;
    window.XAM.replyReview.pendingCount = pendingReplyCount;
    window.XAM.replyReview.scanNow = startSummonScan;
    window.XAM.replyReview.openPostPatrol = openPostPatrol;
    window.XAM.replyReview.syncPostReplyAllBar = syncPostReplyAllBar;
    window.XAM.replyReview.fetchPostComments = fetchPostCommentNodes;
    window.XAM.replyReview.likeTweet = requestTweetLike;
    window.XAM.replyReview.cancelReplyGuardScan = cancelReplyGuardScan;
    window.XAM.replyReview.isBlacklisted = isLikeBlacklisted;
  } catch (e) {}

  loadState().then(() => {
    syncNowBtn();
    // 从工作台跳转带 #xam-review 标记：通知页数据加载后触发一次巡检。
    if (pendingReview || /#xam-review\b/i.test(location.hash)) {
      pendingReview = false;
      setTimeout(() => scan(true), 2600);
    }
    // 通知页可能是 SPA 内切换；轮询路径变化比监听整页导航更轻。
    const tick=() => {
      syncNowBtn();
      // 0.1.26：单帖巡检关窗在飞时离开该帖 → 取消巡检清 scope
      if (postScope && modalClosed && !reviewSending) {
        const m = String(location.pathname || '').match(/\/status\/(\d{1,25})/);
        if (!m || m[1] !== String(postScope.postId)) {
          if (scanning) cancelReplyGuardScan(true);
          else resetPostScopeState();
        }
      }
      syncPostReplyAllBar();
      if (onNotificationsRoute() && candidates.size && !scanning) scheduleScan();
      autoCheck();
    };
    if(window.XAM&&window.XAM.everyVisible)window.XAM.everyVisible(tick,5000);else setInterval(()=>{if(document.visibilityState==='visible')tick();},5000);
  });
})();
