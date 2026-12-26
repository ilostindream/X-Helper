/* 评论巡检 · X 页面自动发现 + AI 草拟 + 页面内审查（干净室自写）
 * 自动巡检（默认开，可关）：在首页/通知页按设置间隔只读抓通知 All+Mentions 双路，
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
  // 链接 scheme 白名单：esc 挡不住 javascript:（crafted 备份导入可写进
  // repliedLog），渲染/落盘/读盘三处统一只认 https。
  const safeHttps = (u) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' ? x.toString() : ''; } catch (e) { return ''; } };
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  const firstG = (v) => (window.XAM && window.XAM.Text && window.XAM.Text.firstGrapheme) ? window.XAM.Text.firstGrapheme(v) : (Array.from(String(v || ''))[0] || ''); // 第十六轮 A：首字不劈 emoji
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
  /* 会话缓存封顶：replied 落盘只留 400、内存此前只增不减；myPosts/
   * ownReplyByParent（含回复原文）/likedTweetIds 同理。长跑删最旧，
   * 淘汰的只是会话内去重记忆，落盘账本口径不变。 */
  function trimSessionCaches() {
    const trim = (m, cap) => { while (m.size > cap) m.delete(m.keys().next().value); };
    trim(replied, 4000); trim(myPosts, 4000); trim(ownReplyByParent, 1000);
    if (typeof likedTweetIds !== 'undefined') trim(likedTweetIds, 4000);
  }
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
  // 商店版 main.js:3953-3981 setScrollLock：优先 tooltip-core 共享锁（与
  // workbench 同计数），否则本地 html+body 双轴保存/恢复（简写 overflow
  // 会丢 X 单轴值，只锁 html 锁不住 body 滚动）。
  function lockScroll() {
    try {
      const shared = window.XAM && window.XAM.scrollLock;
      if (shared) { shared.lock('reply-review'); return; }
      if (savedOverflow == null) {
        savedOverflow = [];
        for (const el of [document.documentElement, document.body]) {
          if (!el) continue;
          for (const axis of ['overflow-x', 'overflow-y']) {
            savedOverflow.push({ style: el.style, axis, value: el.style.getPropertyValue(axis), priority: el.style.getPropertyPriority(axis) });
            el.style.setProperty(axis, 'hidden', 'important');
          }
        }
      }
    } catch (e) {}
  }
  function unlockScroll() {
    try {
      const shared = window.XAM && window.XAM.scrollLock;
      if (shared) { shared.unlock('reply-review'); return; }
      if (savedOverflow != null) {
        for (const it of savedOverflow) {
          if (it.style.getPropertyValue(it.axis) === 'hidden' && it.style.getPropertyPriority(it.axis) === 'important') {
            it.style.setProperty(it.axis, it.value, it.priority);
          }
        }
      }
    } catch (e) {}
    savedOverflow = null;
  }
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
    // 商店版 main.js:9400-9404 全局 Esc 守卫：合成 Esc/已处理/IME 不抢关审查窗
    if (ev.key !== 'Escape' || ev.isComposing || ev.keyCode === 229 || ev.isTrusted === false || ev.defaultPrevented) return;
    if (!root) return;
    // 商店版 main.js:9402-9404：Esc 落在原生 dialog[open]（X 发帖框/
    // 灯箱/设置弹窗）内时交 dialog 自己 cancel，不连带关审查窗。
    if (ev.composedPath && ev.composedPath().some((el) => el && el.matches && el.matches('dialog[open]'))) return;
    if (root.querySelector('[aria-modal="true"], .xam-rv-peek, .cp-mute-menu')) { ev.stopPropagation(); ev.stopImmediatePropagation(); }
    // 商店版 main.js:9414-9419/9436-9450 Esc 分层：先关免打扰菜单，再关
    // peek，最后才关审查弹窗（此前菜单开着按 Esc 直接整窗关掉）。
    if (muteMenuOpen && root.querySelector('.cp-mute-menu')) {
      muteMenuOpen = false;
      if (root.querySelector('[aria-modal="true"]')) renderModal();
      else if (lastPeekOpts) showPeek(lastPeekOpts);
      // 原版 main.js:9652-9657 Esc 关 mute 只重渲染、无焦点回送；
      // 咱们 hotpeek（workbench.js Esc 分层）与 ai-sprite-front round5
      // 已回 toggle，此处同口径补齐（内部一致，非原版照搬），防重渲染
      // 摘掉菜单项后焦点落 body。
      const tg = root.querySelector('[data-rv="mute-toggle"], [data-rv="peek-mute-toggle"]');
      if (tg) tg.focus({ preventScroll: true });
      return;
    }
    if (!root.querySelector('[aria-modal="true"]')) {
      if (root.querySelector('.xam-rv-peek')) { stopPeekPos(); muteMenuOpen = false; root.innerHTML = ''; }
      return;
    }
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
          const plainRR = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
          const savedAll = plainRR(r && r[KEY]) ? r[KEY] : {}; // 第十七轮 C：巡检账本畸形不下标键进内存被写回
          const data0 = r && r.xam_data_v1;
          const self0 = data0 && data0.self ? low(data0.self) : selfHandle;
          // 账号隔离：byAccount 已存在则只读本账号分账（无分账=新账号空账，
          // flat 是上一账号镜像不得继承）；byAccount 不存在才把 flat 作 legacy 迁移。
          const saved = plainRR(savedAll.byAccount) ? (plainRR(self0 && savedAll.byAccount[self0]) ? savedAll.byAccount[self0] : {}) : savedAll;
          state = Object.assign({ handledIds: [], blacklist: [], stats: { reply: 0, ignore: 0, skip: 0, block: 0 }, repliedIds: [], repliedLog: [], unknownIds: [], mutedUntil: 0, lastPeekAt: 0, peekDay: '', peekCount: 0 }, saved);
          state._account = self0 || saved._account || '';
          if (plainRR(savedAll.byAccount)) state.byAccount = savedAll.byAccount;
          // 第三十一轮 C：读账封顶+类型过滤（落盘口径 handled/replied
          // 各 400），畸形巨账本不整表进内存/Set；repliedLog 只认对象行。
          const idList = (v) => Array.isArray(v) ? Array.from(new Set(v.filter((x) => typeof x === 'string' || typeof x === 'number').map(String))).slice(-500) : [];
          state.handledIds = idList(saved.handledIds);
          state.blacklist = R.normBlacklist ? R.normBlacklist(saved.blacklist) : (Array.isArray(saved.blacklist) ? saved.blacklist : []);
          state.repliedIds = idList(saved.repliedIds);
          state.repliedLog = (Array.isArray(saved.repliedLog) ? saved.repliedLog.slice(-100) : []).filter((x) => x && typeof x === 'object' && !Array.isArray(x)).map((x) => Object.assign({}, x, { url: safeHttps(x.url), replyUrl: safeHttps(x.replyUrl) }));
          state.unknownIds = Array.isArray(saved.unknownIds) ? Array.from(new Set(saved.unknownIds.map(String))).slice(-400) : [];
          state.stats = Object.assign({ reply: 0, ignore: 0, skip: 0, block: 0 }, plainRR(saved.stats) ? saved.stats : {});
          for (const k of ['reply', 'ignore', 'skip', 'block']) {
            const n = state.stats[k];
            state.stats[k] = (typeof n === 'number' && isFinite(n) && n > 0) ? Math.floor(n) : 0;
          }
          // 第十七轮 C：mutedUntil/lastPeekAt/peekCount 畸形归一（canPeek 另有未来守卫）
          state.mutedUntil = (typeof saved.mutedUntil === 'number' && isFinite(saved.mutedUntil) && saved.mutedUntil > 0) ? saved.mutedUntil : 0;
          state.lastPeekAt = (typeof saved.lastPeekAt === 'number' && isFinite(saved.lastPeekAt) && saved.lastPeekAt > 0) ? saved.lastPeekAt : 0;
          state.peekDay = typeof saved.peekDay === 'string' ? saved.peekDay.slice(0, 10) : '';
          state.peekCount = (typeof saved.peekCount === 'number' && isFinite(saved.peekCount) && saved.peekCount > 0) ? Math.floor(saved.peekCount) : 0;
          // 被动捕获的本人回复可能先于首次 loadState 到达（UserRepliesTimeline
          // 等）：与落盘账本取并集，不整表覆盖冲掉（原版 rememberObservedReplies
          // 先查 existing 再 markReplied 落盘，main.js:6480-6497）。
          const memReplied = replied;
          replied = new Set(state.repliedIds.map(String));
          memReplied.forEach((x) => replied.add(x));
          settings = plainRR(r && r[SETTINGS_KEY]) ? r[SETTINGS_KEY] : {}; aiCfg = plainRR(r && r.xam_ai_cfg_v1) ? r.xam_ai_cfg_v1 : aiCfg;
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
      replyUrl: safeHttps(replyUrl || own.url || ''),
      url: safeHttps(item.url) || (item.authorHandle ? 'https://x.com/' + String(item.authorHandle).replace(/^@+/, '') + '/status/' + id : ''),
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
  /* 本人回复账本落盘（0.1.29 main.js rememberObservedReplies 口径）：
   * 被动捕获（UserRepliesTimeline/UserTweetsAndReplies 等通用 walk）与
   * 巡检双路响应里发现的本人回复，父帖 id 进 replied 并持久化，
   * 不只留在内存等下一次偶然 saveState。新增才防抖落盘。 */
  let ownReplySaveTimer = 0;
  function rememberOwnReply(parentId, text, url) {
    const pid = String(parentId || '');
    if (!pid) return;
    if (text || url) ownReplyByParent.set(pid, { text: String(text || ''), url: String(url || '') });
    if (replied.has(pid)) return;
    replied.add(pid);
    trimSessionCaches();
    if (ownReplySaveTimer) return;
    ownReplySaveTimer = setTimeout(() => { ownReplySaveTimer = 0; saveState(); }, 800);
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
   * 只读 GET 通知双路，不再跳转页面。解析在隔离世界做，MAIN world 只回传 JSON 文本。 */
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
    // 验章：只认 inject 回显 RV_NONCE 的响应（我方加固，原版无），再按 reqId 配对
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin) || !ev.data || ev.data.source !== RV_RES || ev.data.nonce !== RV_NONCE || (ev.data.type !== 'mentionsResult' && ev.data.type !== 'tweetDetailResult' && ev.data.type !== 'likeResult')) return;
    const cb = rvWaiters.get(ev.data.reqId);
    if (!cb) return;
    rvWaiters.delete(ev.data.reqId);
    cb(ev.data);
  });
  function fetchMentions(timelineType) {
    return new Promise((resolve) => {
      const reqId = ++rvSeq;
      const timer = setTimeout(() => { rvWaiters.delete(reqId); resolve({ ok: false, error: 'timeout' }); }, 25000); // 注入侧单次 fetch 20s，隔离侧等待须更长，否则慢响应被误判超时丢弃
      rvWaiters.set(reqId, (data) => { clearTimeout(timer); resolve(data || { ok: false }); });
      rvPost({ type: 'mentions', reqId, timelineType: timelineType === 'All' ? 'All' : 'Mentions' });
    });
  }

  /* 巡检响应解析（双路共用）：REST globalObjects 走 parseMentionsJson；
   * GraphQL NotificationsTimeline 走单帖巡检同款 parseTweetDetailJson
   * 节点解析后按 targetsMe 严格判定过滤（@我/父帖作者是我/父帖在
   * 本人帖集合），本人回复记账本。原版两路都 indexTweetGraphFromJson
   * 进同一池（main.js applyPatrolFetch），咱们在此等价合并。 */
  function parsePatrolBody(body, source) {
    const rest = parseMentionsJson(body).map((c) => Object.assign({}, c, { sources: [source] }));
    let graph = [];
    try { graph = parseTweetDetailJson(body).comments || []; } catch (e) { graph = []; }
    const byId = new Map(graph.map((c) => [String(c.id), c]));
    const gql = [];
    for (const c of graph) {
      const author = low(c.authorHandle);
      if (!author || c.isRetweet) continue;
      if (selfHandle && author === selfHandle) {
        if (c.parentId) rememberOwnReply(c.parentId, c.text, c.url);
        if (c.id) myPosts.add(String(c.id));
        continue;
      }
      const parentTw = c.parentId ? byId.get(String(c.parentId)) : null;
      const parentAuthor = parentTw ? low(parentTw.authorHandle) : '';
      const targets = mentionsMe(c.text, c.parentHandle || parentAuthor, c.parentId)
        || (selfHandle && parentAuthor === selfHandle);
      if (!targets) continue;
      gql.push(Object.assign({}, c, {
        targetsMe: true,
        parentHandle: c.parentHandle || parentAuthor,
        parentText: parentTw ? String(parentTw.text || '').replace(/\s+/g, ' ').trim().slice(0, 200) : '',
        sources: [source],
      }));
    }
    return R.mergePatrolComments ? R.mergePatrolComments([rest, gql]) : rest.concat(gql);
  }

  /* All + Mentions 双路抓取（照搬商店版 0.1.29 src/content/main.js
   * runReplyGuardScan 非单帖分支 + src/page/net-tap.js RG_FETCH：
   * 先 All（GQL 优先、REST all.json 兜底，inject 侧已接线），
   * All 未触发限流才再抓 Mentions（REST mentions 优先、GQL 兜底）；
   * 两路合并去重、来源标记；scanFailed = 两路全失败，单路失败
   * 用另一路继续（失败降级），不整轮报错。 */
  async function fetchPatrolDual() {
    const allRes = await fetchMentions('All');
    const allOk = !!(allRes && allRes.ok && allRes.body);
    const until = R.patrolRateLimitUntil ? R.patrolRateLimitUntil(allRes, Date.now()) : 0;
    if (until > Date.now()) {
      state.rateLimitedUntil = Math.max(Number(state.rateLimitedUntil) || 0, until);
      patrolRateLimitedUntil = Math.max(patrolRateLimitedUntil, until);
      saveState();
    }
    let mentionsRes = null;
    let mentionsOk = false;
    if (!(Number(state.rateLimitedUntil) > Date.now())) {
      mentionsRes = await fetchMentions('Mentions');
      mentionsOk = !!(mentionsRes && mentionsRes.ok && mentionsRes.body);
      const until2 = R.patrolRateLimitUntil ? R.patrolRateLimitUntil(mentionsRes, Date.now()) : 0;
      if (until2 > Date.now()) {
        state.rateLimitedUntil = Math.max(Number(state.rateLimitedUntil) || 0, until2);
        patrolRateLimitedUntil = Math.max(patrolRateLimitedUntil, until2);
        saveState();
      }
    }
    const lists = [];
    if (allOk) lists.push(parsePatrolBody(allRes.body, 'All'));
    if (mentionsOk) lists.push(parsePatrolBody(mentionsRes.body, 'Mentions'));
    const comments = R.mergePatrolComments ? R.mergePatrolComments(lists) : lists.flat();
    return {
      ok: allOk || mentionsOk,
      scanFailed: !allOk && !mentionsOk,
      allOk, mentionsOk,
      comments,
      error: (mentionsRes && mentionsRes.error) || (allRes && allRes.error) || '',
      status: (mentionsRes && mentionsRes.status) || (allRes && allRes.status) || 0,
    };
  }

  /** 从 X 的 mentions REST 响应里抽 @我 / 回复我的评论，输出 collectCandidates 需要的字段。 */
  function parseMentionsJson(text) {
    const out = [];
    let json;
    try { json = JSON.parse(text); } catch (e) { return out; }
    const byId = new Map();
    // round10 模糊测试：visit 此前无深度上限，深嵌套响应（1 万层）栈溢出
    // 崩巡检解析；与 parseTweetDetailJson 同口径封顶 16 层。
    const visit = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 16) return;
      if (Array.isArray(node)) { node.forEach((n) => visit(n, depth + 1)); return; }
      // REST v2 的 tweet 对象：id_str / text / user / created_at / in_reply_to_status_id_str
      if (node.id_str && typeof node.text === 'string' && node.user) {
        byId.set(String(node.id_str), node);
      }
      for (const k in node) { if (k !== 'user' && k !== 'entities') visit(node[k], depth + 1); }
    };
    visit(json, 0);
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
        if (parentId) rememberOwnReply(parentId, txt, 'https://x.com/' + author + '/status/' + tw.id_str);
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
        authorAvatar: String((tw.user && (tw.user.profile_image_url_https || tw.user.profile_image_url)) || '').replace(/_normal(\.(?:png|jpe?g|webp|gif))(\?.*)?$/i, '_bigger$1$2') /* 第十六轮 B：pbs 无 _big 规格（实测 404），原版 parse.js 用 _bigger */,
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
    return L3('未能读取评论，请重新扫描', 'Could not load comments. Scan again.', 'コメントを読み込めません。再スキャンしてください'); // 商店版 main.js:6747
  }

  // 商店版 main.js:286-312 detectHandle 链 + RESERVED_X_PATHS(:241-246)：
  // 账号切换钮 @handle → AppTabBar_Profile_Link → nav 个人资料 aria 多语言
  // → 含 /home 主导航单段链接。此前只认个人资料链接，x-web/多语言界面
  // 识别不到本人，巡检探头永不触发/单帖 bar 不出。
  const RV_RESERVED = /^(home|explore|notifications|messages|settings|compose|search|i|jobs|lists|bookmarks|communities|premium|grok|tos|privacy|login|logout|signup|intent|share|download|about|help|money|calls|chat|articles|history|verified|creators)$/i;
  function ensureSelfHandle() {
    if (selfHandle) return selfHandle;
    try {
      const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
      const bm = btn && /@([A-Za-z0-9_]{1,15})/.exec(btn.textContent || '');
      if (bm && !RV_RESERVED.test(bm[1])) { selfHandle = low(bm[1]); return selfHandle; }
      const seg = (href) => {
        const m = /^\/([A-Za-z0-9_]{1,15})(?:[/?#]|$)/.exec(String(href || ''));
        return m && !RV_RESERVED.test(m[1]) ? low(m[1]) : '';
      };
      const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      if (a && seg(a.getAttribute('href'))) { selfHandle = seg(a.getAttribute('href')); return selfHandle; }
      const ariaLinks = document.querySelectorAll(
        'nav a[aria-label="Profile" i], nav a[aria-label="个人资料"], nav a[aria-label="個人資料"], nav a[aria-label="プロフィール"], nav a[aria-label="Perfil" i], nav a[aria-label="Profil" i], nav a[aria-label="프로필"]'
      );
      for (const link of ariaLinks) {
        const h = seg(link.getAttribute('href'));
        if (h) { selfHandle = h; return selfHandle; }
      }
      const navs = document.querySelectorAll('nav, [role="navigation"]');
      for (const nav of navs) {
        if (!nav.querySelector('a[href="/home"], a[href="/explore"]')) continue;
        for (const link of nav.querySelectorAll('a[href]')) {
          const href = String(link.getAttribute('href') || '').trim();
          if (!/^\/[A-Za-z0-9_]{1,15}$/.test(href)) continue;
          const h = seg(href);
          if (h) { selfHandle = h; return selfHandle; }
        }
      }
    } catch (e) {}
    return selfHandle;
  }
  async function scanMentions() {
    try {
      await loadState(); ensureSelfHandle();
      if (!selfHandle) { showScanResult({ error: t('尚未识别当前账号，请刷新页面后重试') }); return; }
      const res = await fetchPatrolDual();
      if (res.scanFailed) {
        // 双路全失败才回退到页面已捕获的候选/报错（原版 scanFailed 口径）；
        // 单路成功已在 res.comments 里降级继续。
        if (candidates.size) { await scan(true, Array.from(candidates.values())); return; }
        showScanResult({ error: scanErrorText(res.error) });
        return;
      }
      await scan(true, R.mergePatrolComments
        ? R.mergePatrolComments([res.comments, Array.from(candidates.values())])
        : res.comments.concat(Array.from(candidates.values())));
    } finally { summoning = false; }
  }

  /** 工作台召唤：显示扫描中舞台 → 只读抓取通知双路 → 三段式结果。全程不跳页。 */
  function startSummonScan() {
    if (scanning || summoning) { showToast(t('正在巡检，请稍候')); return; }
    summoning = true;
    showScanScanning('scanning');
    scanMentions();
  }

  /* 自动巡检（探头弹窗的真正触发链）：此前只有通知页被动候选一条路，
   * 而通知接口被 inject 跳过、首页又不触发，探头实际上永远弹不出来。
   * 现在与原版同构：首页/通知页可见时按设置间隔只读抓通知 All+Mentions 双路，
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
    const onHome = /^\/home\/?$/.test(location.pathname); // 原版 main.js HOME_PATH（根路径重定向后才算首页）
    if (!onHome && !onNotificationsRoute()) { nextAutoCheckAt = now + 60000; return; }
    if (document.visibilityState !== 'visible') { nextAutoCheckAt = now + 30000; return; }
    if (busyUiOpen()) { nextAutoCheckAt = now + 60000; return; }
    if (Number(state.rateLimitedUntil) > now) { nextAutoCheckAt = Number(state.rateLimitedUntil); return; }
    autoChecking = true;
    try {
      const loaded = await loadState();
      if (!loaded) { nextAutoCheckAt = Date.now() + 2 * 60000; return; }
      if (!selfHandle) ensureSelfHandle(); // 全链识别（见 ensureSelfHandle 出处）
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
      const res = await fetchPatrolDual();
      if (res.scanFailed) {
        // 双路全失败不落账等满间隔：2 分钟后重试，否则首查失败就静默一小时
        // （429 的 rateLimitedUntil 已在 fetchPatrolDual 按原版口径落账）
        autoDiag('fetch-failed', { error: String(res.error || 'empty') });
        nextAutoCheckAt = Date.now() + 2 * 60000;
        if (candidates.size) await scan(false, Array.from(candidates.values()), { auto: true });
        return;
      }
      state.lastAutoCheckAt = Date.now();
      nextAutoCheckAt = Date.now() + intervalMs;
      autoDiag('fetched', { parsed: res.comments.length, passive: candidates.size, allOk: res.allOk, mentionsOk: res.mentionsOk });
      await scan(false, R.mergePatrolComments
        ? R.mergePatrolComments([res.comments, Array.from(candidates.values())])
        : res.comments.concat(Array.from(candidates.values())), { auto: true });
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
        if (it.parentId) rememberOwnReply(it.parentId, it.txt || '', 'https://x.com/' + author + '/status/' + id);
        continue;
      }
      if (it.kind === 'rt') continue;
      if (!mentionsMe(it.txt, it.parentHandle, it.parentId)) continue;
      const prev = candidates.get(id);
      // 同 id 作者冲突保留首见身份（同 core 去重口径），长文本不顶替收件人
      if (prev && low(prev.authorHandle) && low(prev.authorHandle) !== author) continue;
      if (!prev || String(it.txt || '').length > String(prev.text || '').length) {
        candidates.set(id, {
          id, authorHandle: author, authorName: it.name || author, authorAvatar: it.avatar || it.authorAvatar || '',
          text: it.txt || '', parentText: it.parentText || '', parentId: it.parentId || '', parentHandle: it.parentHandle || '',
          replyToHandles: it.replyToHandles || [], quoted: it.quoted || null,
          targetsMe: true, createdAt: it.ts || 0, sources: ['passive'],
        });
      }
    }
    trimSessionCaches();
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
          maxBatch: settings.replyReviewBatchLimit || 10, blacklist: state.blacklist,
          repliedIds: Array.from(replied).concat(Array.from(ownReplyByParent.keys())),
          handledIds: state.handledIds.concat(state.unknownIds || []),
        }); return { candidates: c.candidates.map((x) => Object.assign({}, x, { authorHandle: x.author, targetsMe: true })),
          filteredBlacklist: c.filteredBlacklistCount, filteredWindow: 0, filteredHandled: 0 }; })()
      : R.collectCandidates({
      comments, myHandle: selfHandle, nowMs: Date.now(),
      windowHours: settings.replyReviewWindowHours || 12,
      maxBatch: settings.replyReviewBatchLimit || 10,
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
        res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: false, maxTokens: 2400 }, 55000); // 商店版 main.js:6777 批量起草 timeoutMs:55000
      } finally {
        if (!stale()) draftInFlight = false;
      }
      if (stale()) return;
      if (!res || !res.ok) {
        currentItems = col.candidates.map((c) => (R.applyAiRisk ? R.applyAiRisk(Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })) : Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' })));
        notifyPending();
        if (manual && postScope && modalClosed) resetPostScopeState(); // 0.1.26：关窗后失败清 scope
        else if (manual) showScanResult({ error: (res && res.error) || L3('AI 批量起草失败，请稍后重试', 'AI batch drafting failed, please retry', 'AI 一括起草に失敗しました。後で再試行してください') }) /* 商店版 main.js:6788 */;
        else if (!auto) showPeek({ error: (res && res.error) || L3('AI 批量起草失败，请稍后重试', 'AI batch drafting failed, please retry', 'AI 一括起草に失敗しました。後で再試行してください') }) /* 商店版 main.js:6788 */;
        // 自动探头失败不弹（缺陷#35）：只记 diag，下轮再试
        else autoDiag('draft-failed', { error: String((res && res.error) || '') });
        markPeek(Date.now(), force);
        return;
      }
      const byId = new Map(col.candidates.map((c) => [c.id, c]));
      // 0.1.29 main.js:6835 parseBatchReplyResult 两档提示：全灭报错、
      // 部分缺失 notice（文案照原版，ja 补译）。
      const parsed = R.parseDraftResult ? R.parseDraftResult(res.text, draftable)
        : { items: R.parseDraftResponse(res.text, draftable), expectedCount: draftable.length, matchedCount: draftable.length, missingNormalCount: 0, parseError: '' };
      const batchParseFailed = parsed.expectedCount > 0 &&
        (parsed.matchedCount === 0 || parsed.missingNormalCount >= parsed.expectedCount);
      const drafted = new Map(parsed.items.map((c) => [c.id, c]));
      currentItems = col.candidates.map((c) => {
        const d = drafted.get(c.id);
        return d ? Object.assign({}, byId.get(c.id) || {}, d)
          : Object.assign({}, c, { draft: '', risk: 'ai', riskNote: '' });
      });
      currentItems.forEach((it) => { it.decision = (it.risk === 'none' && String(it.draft || '').trim()) ? 'reply' : 'skip'; it.sendStatus = ''; });
      currentItems = R.sortReviewItems(currentItems);
      notifyPending();
      if (batchParseFailed) {
        const parseErrText = L3('AI 返回格式异常，未能生成回复草稿，请点「重新扫描」或单条点「回复」起草',
          'AI returned an unexpected format and no reply drafts could be parsed. Click Retry or click Reply on a card to draft individually.',
          'AI の返答形式が異常で返信案を生成できませんでした。「再スキャン」またはカードの「返信」から個別に起草してください');
        // 0.1.29 main.js:6894：postScope 关窗且有 error 清 scope；auto 不探头
        if (manual && postScope && modalClosed) resetPostScopeState();
        else if (manual) showScanResult({ error: parseErrText });
        else if (!auto) showPeek({ error: parseErrText });
        else autoDiag('draft-parse-failed', { parseError: parsed.parseError || 'invalid_response' });
      } else {
        if (parsed.missingNormalCount > 0) {
          reviewNoticeKind = 'err';
          reviewNotice = L3('有 ' + parsed.missingNormalCount + ' 条评论未解析出草稿，已暂设跳过；点卡片上的「回复」可单独起草',
            parsed.missingNormalCount + ' comment(s) could not be parsed and were set to Skip; click Reply on a card to draft individually.',
            parsed.missingNormalCount + ' 件のコメントは解析できずスキップに設定しました。カードの「返信」から個別に起草できます');
        }
        // 0.1.26 finishedWhileClosed：关窗期间起草完成不抢弹窗，下次点一键全部回复重开
        if (manual && postScope && modalClosed && currentItems.length) finishedWhileClosed = true;
        else if (manual) showScanResult({ items: currentItems });
        else showPeek();
      }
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
    root.id = 'xam-rv-root'; root.setAttribute('data-xam-owned', '1'); // 深读/追踪弹窗根：增删不自激扫描
    document.documentElement.appendChild(root);
    // 商店版 main.js:4072-4111 bindAutoHideScrollbars：滚动/滚轮时给滚动区加
    // xp-scrolling 露出滚动条，1100ms 无滚动后摘掉（CSS 侧 .xp-scrolling 已有，
    // 此前 JS 从不加类，滚动条永不露出）。
    const ahTimers = new WeakMap();
    const ahReveal = (el) => {
      if (!el || !el.classList) return;
      if (!el.classList.contains('xp-scrolling')) el.classList.add('xp-scrolling');
      const prev = ahTimers.get(el);
      if (prev) { prev.until = Date.now() + 1100; return; }
      const st = { until: Date.now() + 1100, timer: 0 };
      const arm = () => { st.timer = setTimeout(() => {
        const remain = st.until - Date.now();
        if (remain > 0) { arm(); return; }
        ahTimers.delete(el); el.classList.remove('xp-scrolling');
      }, Math.max(0, st.until - Date.now())); };
      ahTimers.set(el, st); arm();
    };
    const ahWheel = (sel) => (ev) => {
      if (ev && ev.isTrusted === false) return; // 合成 wheel 不露滚动条（商店版 main.js:6280 bindAutoHideScrollbars 在 rgShadow 内，咱们 light DOM 自守）
      let cur = ev && ev.target;
      while (cur && cur.nodeType === 1) {
        if (cur.matches && cur.matches(sel)) {
          if (cur.scrollHeight > cur.clientHeight + 1 || cur.scrollWidth > cur.clientWidth + 1) { ahReveal(cur); return; }
        }
        cur = cur.parentElement;
      }
    };
    root.addEventListener('scroll', (ev) => { if (ev.isTrusted !== false && ev.target && ev.target.nodeType === 1) ahReveal(ev.target); }, { capture: true, passive: true }); // 合成 scroll 不露滚动条
    // 商店版 main.js:4162-4174 shadow error 委托 .cp-ava[data-initial]→
    // fallback span：审查卡头像图挂了换首字母占位（.rg-ava.fb 样式已备，
    // 此前只在无头像时用）；合成 error 不摘头像（light DOM 自守）。
    root.addEventListener('error', (ev) => {
      if (ev.isTrusted === false) return; // 合成 error 不换审查头像占位
      const img = ev.target;
      if (!img || img.tagName !== 'IMG' || !img.classList || !img.classList.contains('rg-ava')) return;
      const fb = document.createElement('span');
      fb.className = 'rg-ava fb';
      fb.textContent = img.getAttribute('data-initial') || '?';
      img.replaceWith(fb);
    }, true);
    root.addEventListener('wheel', ahWheel('.rg-list, .rg-set-body, .rg-draft-inp'), { passive: true });
    // 商店版 view.js:6753-6763 guardImeDefaults + main.js:6216 rgShadow
    // 捕获挂载：IME 组词中 Esc 不触发 search 清空/原生 dialog 关闭、
    // Enter 不触发 form 提交。只挂审查根内。
    root.addEventListener('keydown', (ev) => {
      if (ev.isTrusted === false) return; // 合成组词键不 preventDefault（真实 IME 为 trusted；商店版 view.js:6753 guardImeDefaults 在 rgShadow 内）
      if (!(ev.isComposing || ev.keyCode === 229)) return;
      const t = ev.target;
      if (!t) return;
      if (ev.key === 'Escape' || ev.code === 'Escape') {
        if (t.type === 'search' || (t.closest && t.closest('dialog[open]'))) ev.preventDefault();
      } else if (ev.key === 'Enter' || ev.code === 'Enter' || ev.code === 'NumpadEnter') {
        if (t.tagName === 'INPUT' && t.form) ev.preventDefault();
      }
    }, true);
    // 商店版 main.js:6238-6242/6257-6258 rgShadow stopRgHotkeys：审查弹窗
    // 内 input/textarea（草稿/黑名单/快速分身）按键不冒泡触发 X 快捷键，
    // Esc 除外留给分层关窗。keydown/keypress/keyup 三键齐。
    const stopRgHotkeys = (ev) => {
      const t = ev.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && ev.key !== 'Escape') ev.stopPropagation();
    };
    root.addEventListener('keydown', stopRgHotkeys);
    root.addEventListener('keypress', stopRgHotkeys);
    root.addEventListener('keyup', stopRgHotkeys);
    // 商店版 main.js:6226/7668-7687 点免打扰菜单外关闭菜单（捕获先行只摘
    // 标记，动作按钮自己的重渲染带上关闭态；点空白处则立即重渲染）。
    root.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // 合成 click 不关免打扰菜单/不触发重渲染（light DOM 自守）
      if (!muteMenuOpen) return;
      if (ev.target && ev.target.closest && ev.target.closest('.cp-mute-wrap')) return;
      muteMenuOpen = false;
      if (!(ev.target && ev.target.closest && ev.target.closest('[data-rv]'))) {
        if (root.querySelector('[aria-modal="true"]')) renderModal();
        else if (lastPeekOpts && root.querySelector('.xam-rv-peek')) showPeek(lastPeekOpts);
      }
    }, true);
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
    nowBtn.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // 商店版 main.js:7690 花钱动作只认真实点击，防页面脚本合成 click 刷巡检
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
    // 商店版 view.js:6441 winText：>=168 近 7 天，否则近 Nh
    const h = Number(settings.replyReviewWindowHours) || 12;
    if (h >= 168) return L3('近 7 天', '7d', '直近7日');
    return L3('近 ' + h + 'h', h + 'h', '直近' + h + '時間');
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
    const onVis = (ev) => { if (ev && ev.isTrusted === false) return; if (!dead && document.visibilityState === 'visible' && !reduced) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } }; // 合成 visibilitychange 不重启扫描动效（商店版 share.js:4125 sync 在 shadow 内）
    const onResize = (ev) => { if (ev && ev.isTrusted === false) return; size(); }; // 合成 resize 不重排扫描画布（同上）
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
      if (ev.isTrusted === false) return; // 商店版 main.js:7690/9076-9077 rg 动作在 shadow 内页面够不着，咱们 light DOM：合成 click 不发送/不巡检/不改设置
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
      '<header><div class="xam-rv-scan-title-main"><span class="rg-head-mascot" aria-hidden="true">' + spriteHtml() + '</span><div><b>' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '</b><span>' + t('先核对你已有的回复，再为未回复的评论起草。') + '</span></div></div>' + // 商店版 view.js rg-head-mascot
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
      if (ev.isTrusted === false) return; // 商店版 main.js:7690/9076-9077 rg 动作在 shadow 内页面够不着，咱们 light DOM：合成 click 不发送/不巡检/不改设置
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { closeModal(host); return; }
      if (act === 'rescan') { if (postScope) openPostPatrol(postScope.postId); else startSummonScan(); }
    }));
  }

  let peekPosTimer = null;
  let lastPeekOpts = null; // Esc/外部点击关菜单后重渲染 peek 用
  function stopPeekPos() { if (peekPosTimer) { clearInterval(peekPosTimer); peekPosTimer = null; } }
  /* 探头坐标对齐参考：贴工作台面板左/右侧 14px、top=面板顶+88（钳制见 core.peekPlacement）；
   * 面板拖动/窗口变化时跟随重算，top 过渡 .2s（positioned 类），两侧放不下右下 16/16。 */
  function positionPeek(host) {
    const wrap = host && host.querySelector ? host.querySelector('.xam-rv-peek-wrap') : null;
    if (!wrap || host.isConnected === false) { stopPeekPos(); return; } // 宿主被摘除后 250ms 定时器自停，不空转定位脱离节点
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
  // 0.1.30 mute menu 改版对齐（第二轮深挖）：原版 content/view.js
  // renderReminderMenu(m,state,'rg') 逐项照搬——开关「免打扰」+ 菜单
  // 头「暂停全部提醒」/暂停 2 小时(clock)/今日免打扰(moon)+明天 0:00
  // 恢复/分隔/减少巡检提醒|恢复正常频率(bell)/关闭巡检提醒(bellOff)/
  // 分隔/管理所有提醒(settings)›；图标照搬原版 ICONS（view.js:2370
  // settings、2383 clock、2384 moon、2385 bell、2386 bellOff）。
  // 点击口径照原版 main.js:9144-9192：snooze=pauseReminders 全局暂停
  // （spiritPause，非仅巡检）、freq/off 改本类设置、manage 打开设置
  // 小精灵页（原版 settingsTab='spirit'，咱们 xam_open_ai_settings）。
  const MM_ICONS = {
    clock: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4"/></svg>',
    settings: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
  };
  function muteMenuHtmlRg(prefix) {
    const isLow = settings.replyReviewFreq === 'low';
    const p = prefix || '';
    return '<span class="cp-mute-wrap"><button type="button" class="cp-mute cp-mute-bell' + (muteMenuOpen ? ' open' : '') + '" data-rv="' + p + 'mute-toggle" aria-haspopup="menu" aria-expanded="' + (muteMenuOpen ? 'true' : 'false') + '">' + muteIconHtml() + '<span>' + L3('免打扰', 'Mute', 'ミュート') + '</span><span class="cp-mute-chev" aria-hidden="true">▾</span></button>' +
      (muteMenuOpen ? '<span class="cp-mute-menu" role="menu" aria-label="' + L3('管理提醒', 'Alerts', '通知の管理') + '">' +
      '<span class="cp-mm-head">' + L3('暂停全部提醒', 'Pause all alerts', 'すべての通知を一時停止') + '</span>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="' + p + 'snooze" data-v="2h">' + MM_ICONS.clock + '<b>' + L3('暂停 2 小时', 'Pause for 2 hours', '2時間一時停止') + '</b></button>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="' + p + 'snooze" data-v="today">' + MM_ICONS.moon + '<b>' + L3('今日免打扰', 'Mute today', '今日はミュート') + '</b><small>' + L3('明天 0:00 恢复', 'Until midnight', '明日0時に再開') + '</small></button>' +
      '<span class="cp-mm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="' + p + 'freq" data-v="' + (isLow ? 'normal' : 'low') + '">' + MM_ICONS.bell + '<b>' + (isLow ? L3('恢复正常频率', 'Normal frequency', '通常の頻度に戻す') : L3('减少巡检提醒', 'Fewer patrol alerts', '巡回通知を減らす')) + '</b></button>' +
      '<button type="button" class="cp-mm-item is-off" role="menuitem" data-rv="' + p + 'auto-off">' + muteIconHtml() + '<b>' + L3('关闭巡检提醒', 'Turn off patrol alerts', '巡回通知をオフ') + '</b></button>' +
      '<span class="cp-mm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="cp-mm-item" role="menuitem" data-rv="' + p + 'manage-reminders">' + MM_ICONS.settings + '<b>' + L3('管理所有提醒', 'Manage all alerts', 'すべての通知を管理') + '</b><span aria-hidden="true">›</span></button></span>' : '') + '</span>';
  }
  function peekMuteMenuHtml() { return muteMenuHtmlRg('peek-'); }
  // 原版 pauseReminders（main.js:1381-1402）：nextSpiritPause 计算、
  // 按账号落盘 spiritPause、内存态供 allowsReminder 读；巡检自身
  // mutedUntil 同步到同一 until（today=次日零点，0.1.30 口径）。
  function applySpiritPause(kind) {
    const store = window.XAM && window.XAM.store;
    let pause = null;
    try { pause = store && store.nextSpiritPause ? store.nextSpiritPause(kind, window.__xamSpiritPause || null) : null; } catch (e) { pause = null; }
    if (!pause) pause = { since: Date.now(), until: snoozeUntil(kind, Date.now()) };
    window.__xamSpiritPause = pause;
    if (store && store.saveSpiritPause && selfHandle) { try { store.saveSpiritPause(selfHandle, pause); } catch (e) {} }
    state.mutedUntil = pause.until;
    saveState({ mutedAuthoritative: true });
    return pause;
  }
  function openManageReminders() {
    muteMenuOpen = false;
    try { window.dispatchEvent(new Event('xam_open_ai_settings')); } catch (e) {}
  }
  function showPeek(opts) {
    const host = ensureRoot();
    const o = opts || {};
    lastPeekOpts = o;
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
    peekPosTimer = setInterval(() => { if (host && host.isConnected === false) { positionPeek(host); return; } if (window.XAM && window.XAM.isScrolling && window.XAM.isScrolling()) return; positionPeek(host); }, 250); // 第三十二轮 D 滚动期跳过定位；第三十三轮 B 宿主已摘除先自停
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // 商店版 main.js:7690/9076-9077 rg 动作在 shadow 内页面够不着，咱们 light DOM：合成 click 不发送/不巡检/不改设置
      const act = b.getAttribute('data-rv');
      if (act === 'close-peek') { stopPeekPos(); muteMenuOpen = false; host.innerHTML = ''; }
      else if (act === 'peek-mute-toggle') { muteMenuOpen = !muteMenuOpen; showPeek(o); }
      else if (act === 'peek-snooze') {
        applySpiritPause(b.getAttribute('data-v')); stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
      }
      else if (act === 'peek-manage-reminders') { stopPeekPos(); host.innerHTML = ''; openManageReminders(); }
      else if (act === 'peek-freq') {
        const v = b.getAttribute('data-v') === 'low' ? 'low' : 'normal';
        settings.replyReviewFreq = v;
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewFreq: v }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewFreq: v }) }); } catch (e) {}
        stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
        showToast(v === 'low' ? L3('巡检提醒间隔已调为 4 小时', 'Patrol alerts are now at least 4 hours apart', '巡回通知の間隔を4時間にしました') : L3('已恢复评论巡检正常频率', 'Restored normal reply patrol frequency', 'コメント巡回の通常頻度に戻しました')); // 商店版 main.js:9107-9108
      }
      else if (act === 'peek-auto-off') {
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewAuto: false }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewAuto: false }) }); } catch (e) {}
        stopPeekPos(); muteMenuOpen = false; host.innerHTML = '';
      }
      else if (act === 'open') { stopPeekPos(); muteMenuOpen = false; openModal(); }
    }));
  }

  function fmtAgo(ms, now) {
    // 商店版 view.js:135-142 fmtAgo：90 秒内「刚刚」、分钟/小时/天均
    // Math.round；优先调 workbench-core ago 等价实现，未加载时同口径兜底。
    const WC = window.XAM && window.XAM.WorkbenchCore;
    if (WC && WC.ago) return WC.ago(ms, now, uiLang());
    const t0 = Number(ms) >= 1e9 && Number(ms) < 1e11 ? Number(ms) * 1000 : Number(ms || 0); // 第十五轮 A：秒级漂移
    const s = Math.max(0, (Number(now) - t0) / 1000);
    if (!ms || s < 90) return t('刚刚');
    if (s < 3600) return Math.round(s / 60) + t(' 分钟前');
    if (s < 86400) return Math.round(s / 3600) + t(' 小时前');
    return Math.round(s / 86400) + t(' 天前');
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
      ? '<img class="rg-ava" data-initial="' + esc(firstG(c.authorName || c.authorHandle || '?').toUpperCase()) + '" src="' + esc(c.authorAvatar) + '" alt="">'
      : '<span class="rg-ava fb">' + esc(firstG(c.authorName || c.authorHandle || '?').toUpperCase()) + '</span>';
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
      '<div class="rg-card-main"><div class="rg-card-top"><div class="rg-author">' + avaHtml + '<div class="rg-author-meta"><b>' + esc(c.authorName || c.authorHandle || c.author) + '</b><span>@' + esc(c.authorHandle || c.author) + (timeStr ? ' · ' + esc(timeStr) : '') + '</span></div></div>' +
      '<div class="rg-top-right">' + (safeHttps(c.url) ? '<a class="rg-ext" href="' + esc(safeHttps(c.url)) + '" target="_blank" rel="noopener" title="' + t('查看原评论') + '">↗</a>' : '') + '</div></div>' +
      (riskTag ? '<div class="rg-risk-row">' + riskTag + '</div>' : '') + parentLine + '<div class="rg-comment">' + esc(c.translatedText || c.text) + '</div></div>' +
      draftArea + '<div class="rg-card-foot"><div class="rg-dec-bar" role="group" aria-label="' + t('审查结论') + '">' +
      '<button type="button" class="rg-dec-btn' + (dec === 'reply' ? ' on is-reply' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="reply"' + (disabled ? ' disabled' : '') + '>✓ ' + t('回复') + '</button>' +
      '<button type="button" class="rg-dec-btn' + (dec === 'skip' ? ' on is-skip' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="skip"' + (disabled ? ' disabled' : '') + '>' + t('跳过') + '</button>' +
      '<button type="button" class="rg-dec-btn' + (dec === 'blacklist' ? ' on is-bl' : '') + '" data-rv-act="decide" data-i="' + i + '" data-v="blacklist"' + (disabled ? ' disabled' : '') + '>🚫 ' + t('不再回复') + '</button></div>' +
      (reviewSending && dec === 'reply' && !c.sendStatus ? '<span class="rg-next">' + t('准备回复…') + '</span>' : '') + sendBadge + reasonBar + '</div></div>';
  }

  function muteMenuHtml() { return muteMenuHtmlRg(''); }

  function renderModal() {
    rememberFocus(); modalClosed = false;
    const host = ensureRoot();
    const prevList = host.querySelector('.rg-list');
    const prevScroll = prevList ? prevList.scrollTop : 0;
    // 商店版 view.js patchOverlayShell preserveInputSelector + main.js:4559
    // render 焦点守卫：整段 innerHTML 重绘会丢草稿框焦点/选区与键盘激活的
    // 按钮焦点（mute/决定/全跳过后 Tab 从头开始）。按 data-rv 身份捕获恢复。
    const ae0 = document.activeElement;
    const focusCap = (ae0 && host.contains(ae0) && ae0.getAttribute) ? {
      rv: ae0.getAttribute('data-rv'), act: ae0.getAttribute('data-rv-act'),
      i: ae0.getAttribute('data-i'), v: ae0.getAttribute('data-v'),
      draft: ae0.getAttribute('data-rv-draft'),
      start: typeof ae0.selectionStart === 'number' ? ae0.selectionStart : null,
      end: typeof ae0.selectionEnd === 'number' ? ae0.selectionEnd : null,
    } : null;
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
      '' + (repliedOpen && repliedItems.length ? '<section class="rg-history rg-replied-list">' + repliedItems.map((x) => '<div class="rg-history-row"><div class="rg-history-top"><b>@' + esc(x.authorHandle) + '</b>' + (x.createdAt ? '<span>' + esc(fmtAgo(x.createdAt, Date.now())) + '</span>' : '') + ((safeHttps(x.replyUrl) || safeHttps(x.url)) ? '<a href="' + esc(safeHttps(x.replyUrl) || safeHttps(x.url)) + '" target="_blank" rel="noopener noreferrer">' + t(x.replyUrl ? '查看回复' : '查看原评论') + ' ↗</a>' : '') + '</div>' + (x.parentText ? '<div class="rg-history-text"><b>' + t('原帖') + '</b> ' + esc(x.parentText) + '</div>' : '') + '<div class="rg-history-text">' + esc(x.text) + '</div>' + (x.replyText ? '<div class="rg-history-own"><b>' + t('我的回复') + '</b>' + esc(x.replyText) + '</div>' : '') + '</div>').join('') + '</section>' : '') + '<div class="rg-list">' + body + '</div>' + (reviewNotice ? '<div class="rg-notice' + (reviewNoticeKind === 'err' ? ' err' : '') + '">' + esc(reviewNotice) + '</div>' : '') +
      '<div class="rg-foot"><div class="rg-foot-left">' + (postScope ? '' : muteMenuHtml()) + // round6 原版 view.js:6753 单帖审查不挂免打扰
       '<span class="rg-foot-stat">' + esc(summary) + '</span></div>' + primaryBtn + '</div></section></div>';
    if (prevScroll) { const nl = host.querySelector('.rg-list'); if (nl) nl.scrollTop = prevScroll; }
    if (focusCap && (focusCap.rv || focusCap.act || focusCap.draft != null)) {
      const cand = [...host.querySelectorAll('[data-rv],[data-rv-act],[data-rv-draft]')].find((el) =>
        el.getAttribute('data-rv') === focusCap.rv
        && el.getAttribute('data-rv-act') === focusCap.act
        && el.getAttribute('data-i') === focusCap.i
        && el.getAttribute('data-v') === focusCap.v
        && el.getAttribute('data-rv-draft') === focusCap.draft);
      if (cand && !cand.disabled && cand.focus) {
        cand.focus({ preventScroll: true });
        if (focusCap.start != null && cand.setSelectionRange) {
          try { cand.setSelectionRange(focusCap.start, focusCap.end); } catch (e) {}
        }
      }
    }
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
      if (ev.isTrusted === false) return; // 商店版 main.js:7690/9076-9077 rg 动作在 shadow 内页面够不着，咱们 light DOM：合成 click 不发送/不巡检/不改设置
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { if (reviewSending) reviewStopRequested = true; closeModal(host); return; }
      if (act === 'rescan') { if (postScope) openPostPatrol(postScope.postId); else startSummonScan(); return; }
      if (act === 'replied-toggle') { repliedOpen = !repliedOpen; renderModal(); return; }
      if (act === 'mute-toggle') { muteMenuOpen = !muteMenuOpen; renderModal(); return; }
      if (act === 'snooze') {
        applySpiritPause(b.getAttribute('data-v')); muteMenuOpen = false; renderModal(); return;
      }
      if (act === 'manage-reminders') { openManageReminders(); renderModal(); return; }
      if (act === 'freq') {
        const v = b.getAttribute('data-v') === 'low' ? 'low' : 'normal';
        settings.replyReviewFreq = v;
        try { if (window.XAM.settings && window.XAM.settings.saveSettings) window.XAM.settings.saveSettings({ replyReviewFreq: v }); else chrome.storage.local.set({ [SETTINGS_KEY]: Object.assign({}, settings, { replyReviewFreq: v }) }); } catch (e) {}
        muteMenuOpen = false;
        reviewNotice = v === 'low' ? L3('巡检提醒间隔已调为 4 小时', 'Patrol alerts are now at least 4 hours apart', '巡回通知の間隔を4時間にしました') : L3('已恢复评论巡检正常频率', 'Restored normal reply patrol frequency', 'コメント巡回の通常頻度に戻しました'); // 商店版 main.js:9107-9108
        reviewNoticeKind = '';
        renderModal(); return;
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
    host.querySelectorAll('[data-rv-draft]').forEach((ed) => ed.addEventListener('input', (ev) => {
      if (ev.isTrusted === false) return; // 合成 input 不改待发送草稿（shadow 原版页面够不着，咱们 light DOM 自守）
      const item = items[Number(ed.getAttribute('data-rv-draft'))];
      if (!item) return;
      item.draft = ed.value; item.draftError = '';
      if (item.sendStatus !== 'unknown' && item.sendStatus !== 'sent') { item.sendStatus = ''; item.sendError = ''; }
    }));
    host.querySelectorAll('[data-rv-act]').forEach((b) => b.addEventListener('click', async (ev) => {
      if (ev.isTrusted === false) return; // 同上：单条 regen 花 AI、decide 改发送决定，合成 click 不触发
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
          const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: false, maxTokens: 1200 }, 45000); // 商店版 main.js:6882 单条重写 timeoutMs:45000
          if (!res || !res.ok) throw new Error(res && res.error || L3('单条重写失败，请重试', 'Rewrite failed, please retry', '書き換えに失敗しました。再試行してください')); // 商店版 main.js:6893
          const next = R.parseDraftResponse(res.text, [item]);
          if (!next.length || !next[0].draft) throw new Error(t('AI 未给出草稿，请重试或手动修改。'));
          item.draft = next[0].draft; item.risk = next[0].risk || item.risk; item.riskNote = next[0].riskNote || '';
          // 0.1.29 main.js:6981：单条起草成功清解析失败 err 提示
          if (reviewNoticeKind === 'err') { reviewNotice = ''; reviewNoticeKind = ''; }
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

  /* CreateTweet 限流错误透传（inject 捕获页面自己的 CreateTweet 响应
   * errors，344/226/88）：DOM 代点发送拿不到 API 返回，靠此区分
   * 原版三档提示与暂停口径（0.1.29 net-tap extractCreateTweetRateLimitCode
   * + main.js executeBatchReplySend）。只认发送开始后到达的错误，
   * 避免旧错误误伤下一条；同账号手动发帖撞限流同样暂停批量（安全侧）。 */
  let lastCreateLimit = null; // {code, at}
  const createLimitWaiters = new Set();
  function noteCreateLimit(code, at) {
    const c = Number(code) || 0;
    if (c !== 88 && c !== 226 && c !== 344) return;
    lastCreateLimit = { code: c, at: Number(at) || Date.now() };
    for (const w of Array.from(createLimitWaiters)) w(lastCreateLimit);
  }
  function applySendLimit(code) {
    // 原版口径：344/226 只暂停不落限流账；88（及 429/无码）落
    // rateLimitUntil（store.js updateRateLimit 429 档：无 reset 用 +15min）。
    const act = R.patrolSendLimitAction ? R.patrolSendLimitAction(code, 0) : { markRateLimited: code === 88 };
    if (act.markRateLimited) {
      state.rateLimitedUntil = Math.max(Number(state.rateLimitedUntil) || 0, Date.now() + 15 * 60000);
      patrolRateLimitedUntil = Math.max(patrolRateLimitedUntil, state.rateLimitedUntil);
      saveState();
    }
    return R.createTweetLimitNotice ? R.createTweetLimitNotice(code, uiLang())
      : L3('触发 X 发帖限流，已安全暂停后续发送', 'Rate limited by X — batch send paused safely', 'X の投稿レート制限に達しました。後続の送信を安全に一時停止しました');
  }

  function inlineSend(item) {
    return new Promise((resolve) => {
      const inline = window.XAM && window.XAM.replyReview && window.XAM.replyReview.inlineReply;
      if (typeof inline !== 'function') { resolve(false); return; }
      let settled = false;
      const startedAt = Date.now();
      const finish = (v) => {
        if (settled) return; settled = true;
        createLimitWaiters.delete(onLimit);
        resolve(v);
      };
      const onLimit = (hit) => { if (hit && hit.at >= startedAt - 1000) finish('limit:' + hit.code); };
      createLimitWaiters.add(onLimit);
      // content.js 以 done(false,'unknown') 表示「点了发送但无法确认」：必须透传，
      // 布尔化吞掉会让上层当普通失败可重试，重复回复同一条评论。
      // 限流错误已透传时优先报 limit 档（编辑器未清空的 unknown 不盖过它）。
      const done = (ok, reason) => {
        if (!ok && lastCreateLimit && lastCreateLimit.at >= startedAt - 1000) { finish('limit:' + lastCreateLimit.code); return; }
        finish(reason === 'unknown' ? 'unknown' : !!ok);
      };
      try { inline(item.id, (R.sanitizeDraft ? R.sanitizeDraft(item.draft) : String(item.draft || '').trim()), true, done); } catch (e) { done(false); }
      setTimeout(() => finish('unknown'), 15000); // 原版发送超时 15s（缺陷#49）；超时=状态未知，禁止直接重试防重复发送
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
      if (typeof ok === 'string' && ok.indexOf('limit:') === 0) {
        item.sendStatus = 'error';
        reviewNotice = applySendLimit(Number(ok.slice(6)) || 0);
        item.sendError = reviewNotice; reviewNoticeKind = 'err'; return;
      }
      item.sendStatus = ok ? 'sent' : 'error';
      item.sendError = ok ? '' : L3('未确认发送成功，请到 X 查看', 'Check X to confirm whether your reply was sent', '送信を確認できません。X で確認してください'); // 商店版 main.js:6982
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
    // 商店版 main.js:6914-6920 executeBatchReplySend：有待发但回复文案
    // 全空时不进发送、不落 skip/block，先提示填写或改跳过（此前逐条
    // 标 error 且已保存筛选，与原版口径不一致）。
    const pendingCount = pendingReplyCount();
    const hasTextQueue = currentItems.some((item) => item.decision === 'reply'
      && item.sendStatus !== 'sent'
      && String((R.sanitizeDraft ? R.sanitizeDraft(item.draft) : item.draft) || '').trim());
    if (!hasTextQueue && pendingCount > 0) {
      reviewNoticeKind = 'err';
      reviewNotice = L3('请填写回复内容或选择跳过', 'Write a reply or choose Skip.', '返信内容を入力するかスキップを選んでください');
      renderModal();
      return;
    }
    const saveOnly = pendingCount === 0;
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
      const ledgerSaved = await saveState();
      // 第十轮 D：账本落盘失败（配额压满等）不静默。saveOnly 不假报
      // 「筛选已保存」不关窗；批量发送继续但明示账本未存，刷新后
      // 可能重复提醒，免得用户以为跳过/拉黑决定已生效。
      if (!ledgerSaved && saveOnly) {
        reviewSending = false;
        reviewNoticeKind = 'err';
        reviewNotice = L3('筛选保存失败，请检查剩余空间后重试', 'Could not save filters — check storage space and retry', 'フィルターを保存できませんでした。空き容量を確認して再試行してください');
        renderModal();
        return;
      }
      if (!ledgerSaved) { reviewNoticeKind = 'err'; reviewNotice = L3('巡检账本保存失败，跳过/拉黑决定刷新后可能失效', 'Patrol ledger not saved — skip/block choices may not survive a refresh', '巡回台帳を保存できませんでした'); }
      // 商店版 main.js:6936-6940 saveOnly（无待发、只保存跳过/拉黑筛选）：
      // 保存后关审查窗 + toast「筛选已保存」（view.js:3317 filtersSaved），
      // 与底部按钮「保存并关闭」文案一致（此前只改 notice 不关窗）。
      if (saveOnly) {
        reviewSending = false;
        closeModal(root);
        showToast(L3('筛选已保存', 'Filters saved', 'フィルターを保存しました'));
        return;
      }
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
        if (typeof ok === 'string' && ok.indexOf('limit:') === 0) {
          // 344/226/88：原版 executeBatchReplySend 安全暂停后续发送（break），
          // 不逐条重试撞风控；提示文案逐字照原版三档。
          item.sendStatus = 'error';
          reviewNotice = applySendLimit(Number(ok.slice(6)) || 0);
          item.sendError = reviewNotice; reviewNoticeKind = 'err';
          failedCount++; sendClaim.release(); renderModal(); break;
        }
        sendClaim.release();
        item.sendStatus = ok ? 'sent' : 'error';
        item.sendError = ok ? '' : L3('未确认发送成功，请到 X 查看', 'Check X to confirm whether your reply was sent', '送信を確認できません。X で確認してください'); // 商店版 main.js:6982
        if (!ok) { failedCount++; reviewNotice = t('部分回复发送失败，可点击卡片内链接去 X 手动完成'); reviewNoticeKind = 'err'; }
        else {
          item.replyText = text; replied.add(String(item.id)); recordReplied(item, text); lastReplySentAt = Date.now(); nextReplyDelayMs = R.randomReplyDelayMs ? R.randomReplyDelayMs() : 3500;
          state = R.applyDecision(state, Object.assign({}, item, { author: item.authorHandle }), 'reply');
          // 第十轮 D：已回复账本写失败明示（刷新后可能重复提醒该条）
          saveState().then((okSaved) => { if (!okSaved) showToast(L3('已回复账本保存失败，请检查剩余空间', 'Reply ledger not saved — check storage space', '返信台帳を保存できませんでした')); });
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
      '<header><div class="xam-rv-scan-title-main"><span class="rg-head-mascot" aria-hidden="true">' + spriteHtml() + '</span><div><b>' + t(postScope ? '当前帖子 · 待回复审查' : '评论区待回复审查') + '</b><span>' + t('先核对你已有的回复，再为未回复的评论起草。') + '</span></div></div>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-intro-body">' +
      '<div class="xam-rv-intro-icon">' + spriteHtml() + '</div>' +
      '<b>' + t('你可以召唤精灵帮你自动巡查评论区，并编写回复文案') + '</b>' +
      '<p>' + esc(L3('自动筛查' + windowText() + '未回复评论 · 单批最多 ' + (settings.replyReviewBatchLimit || 10) + ' 条 · 自动跳过 AI 机器人与黑名单', 'Checks unreplied comments from the last ' + windowText() + ' · up to ' + (settings.replyReviewBatchLimit || 10) + ' cards · filters AI bots & blocklist', windowText() + 'の未返信コメントを自動確認 · 1回最大' + (settings.replyReviewBatchLimit || 10) + '件 · AI ボットとブロックリストを自動除外')) + '</p>' + // 商店版 view.js:6522 动态 win/batch
      '<button type="button" class="xam-rv-intro-cta" data-rv="intro-start"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/><path d="M19 15l.8 2.7L22.5 18.5l-2.7.8L19 22l-.8-2.7-2.7-.8 2.7-.8z"/></svg> ' + t('立即召唤精灵') + '</button>' +
      '<div class="xam-rv-intro-meta"><span>' + t('当前大脑：AI（自备 Key）') + '</span><span>·</span>' +
      '<button type="button" data-rv="intro-settings">' + t('调整巡检设置') + '</button></div></div>' + // 商店版 view.js rg-summon-meta 在 body 内居中，非 footer 栏
      '</section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // 商店版 main.js:7690/9076-9077 rg 动作在 shadow 内页面够不着，咱们 light DOM：合成 click 不发送/不巡检/不改设置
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
            ? (detailMs >= 1e9 && detailMs < 1e11 ? detailMs * 1000 : detailMs) // 第十五轮 A：秒级漂移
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
            authorAvatar: String((userRes && userRes.avatar && (userRes.avatar.image_url || userRes.avatar.imageUrl)) || uLegacy.profile_image_url_https || uLegacy.profileImageUrlHttps || '').replace(/_normal(\.(?:png|jpe?g|webp|gif))(\?.*)?$/i, '_bigger$1$2') /* 第十六轮 B：pbs 无 _big 规格（实测 404），原版 parse.js 用 _bigger */,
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
      const maxBatch = settings.replyReviewBatchLimit || 10;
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
      ? '<img class="rg-ava" data-initial="' + esc(firstG(c.authorName || c.authorHandle || '?').toUpperCase()) + '" src="' + esc(c.authorAvatar) + '" alt="">'
      : '<span class="rg-ava fb">' + esc(firstG(c.authorName || c.authorHandle || '?').toUpperCase()) + '</span>';
    return '<div class="rg-card is-uncertain" data-rg-uncertain="1">' +
      '<div class="rg-card-main"><div class="rg-card-top"><div class="rg-author">' + avaHtml +
      '<div class="rg-author-meta"><b>' + esc(c.authorName || c.authorHandle || c.author) + '</b><span>@' + esc(c.authorHandle || c.author) +
      (c.createdAt ? ' · ' + esc(fmtAgo(c.createdAt, Date.now())) : '') + '</span></div></div></div>' +
      '<div class="rg-risk-row"><span class="rg-risk-chip is-uncertain" title="' +
      esc(t('暂时无法确认你是否回过，已排除在批量回复之外。请查看原评论或重新巡检。')) + '">' +
      esc(t('⏳ 待核实 · 暂未确认是否回过')) + '</span></div>' +
      (c.parentText ? '<div class="rg-parent"><span class="rg-parent-dot" aria-hidden="true"></span><span class="rg-parent-txt"><b>' + t('原帖') + '</b> ' + esc(c.parentText) + '</span></div>' : '') +
      '<div class="rg-comment">' + esc(c.translatedText || c.text) + '</div>' +
      '<div class="rg-uncertain-note">' + esc(t('已排除在批量回复外，核对后可重新巡检')) + '</div>' +
      '<div class="rg-uncertain-acts">' + (safeHttps(c.url)
        ? '<a class="rg-uncertain-link" href="' + esc(safeHttps(c.url)) + '" target="_blank" rel="noopener">' + t('查看原评论') + ' ↗</a>' : '') +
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
  const CUPID_ICON_DATA = 'data:image/webp;base64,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'; // 原版 src/pro/post-reply-all/like-cupid.webp 同图内嵌（仓库只传文本）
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
  /* 原版 0.1.45 pro/post-reply-all/index.js:21-30 replyAllSpirit 原样
   * （此前误用 FEED_SPIRITS.post 的草稿铅笔道具，与原版白回复气泡不一致） */
  function replyAllSpirit() {
    return spiritAction(
      '<g transform="translate(0 -1)">' +
      '<path fill="#ffffff" stroke="#1176c7" stroke-width="2.5" stroke-linejoin="round" d="M47 16h25a8 8 0 0 1 8 8v15a8 8 0 0 1-8 8H59l-9 7v-7h-3a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Z"/>' +
      '<circle cx="53" cy="31.5" r="2.4" fill="#1d9bf0"/>' +
      '<circle cx="60" cy="31.5" r="2.4" fill="#1d9bf0"/>' +
      '<circle cx="67" cy="31.5" r="2.4" fill="#1d9bf0"/>' +
      '</g>'
    );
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
    url = CUPID_ICON_DATA;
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
    let firstReply = null; // 0.1.45 post-reply-all：首条回复锚点（结束后回滚）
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
      if (!firstReply) {
        // 第二十轮 A 对齐原版 readReplyAnchor：锚点存绝对 top，长帖虚拟
        // 列表把首条回复卸载后仍能滚回存值（只存元素时回滚直接放弃）。
        const r = typeof article.getBoundingClientRect === 'function' ? article.getBoundingClientRect() : null;
        firstReply = { id: meta.id, article, top: r && Number.isFinite(r.top) ? readScrollY() + r.top : null };
      }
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
    return { targets, skippedLiked, skippedBlacklist, totalSeen, firstReply };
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
    el.addEventListener('pointerdown', (ev) => { if (ev.isTrusted !== false) ev.stopPropagation(); });
    el.addEventListener('mousedown', (ev) => {
      if (ev.isTrusted === false) return; // 合成 mousedown 不 preventDefault 抢焦点口径（light DOM 自守）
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

  // 0.1.45 post-reply-all/index.js REPLY_TOP_INSET/readReplyAnchor/returnToReply 照搬适配：
  // 内联回复栏（咱们 replyAllBar 所在槽）之后首条回复为锚，滚回其顶部下方 56px。
  const REPLY_TOP_INSET = 56;
  function readReplyAnchor(firstReply) {
    const bar = replyAllBar && replyAllBar.isConnected ? replyAllBar : null;
    const scope = document.querySelector('main') || document.body;
    if (!scope) return null;
    for (const article of scope.querySelectorAll('article')) {
      if (article.closest && article.closest('[role="dialog"], [inert], [aria-hidden="true"]')) continue;
      if (article.parentElement && article.parentElement.closest && article.parentElement.closest('article, [role="link"]')) continue;
      if (bar && !(bar.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      if (firstReply && firstReply.id) {
        const meta = extractArticleMeta(article);
        if (!meta || meta.id !== firstReply.id) continue;
      }
      return article;
    }
    return firstReply && firstReply.article && firstReply.article.isConnected ? firstReply.article : null;
  }
  function returnToReplyTop(firstReply) {
    const article = readReplyAnchor(firstReply);
    // 原版 returnToReply：现读锚点优先，首条已被虚拟列表卸载时用捕获存值
    const anchorTop = article && typeof article.getBoundingClientRect === 'function'
      ? readScrollY() + article.getBoundingClientRect().top
      : (firstReply && Number.isFinite(firstReply.top) ? firstReply.top : null);
    if (anchorTop == null) return;
    const top = Math.max(0, anchorTop - REPLY_TOP_INSET);
    if (Math.abs(readScrollY() - top) < 2) return; // 原版同口径：已在目标位不滚
    try {
      window.scrollTo({ top, behavior: (likeAnimMs === 0 || isReducedMotion()) ? 'auto' : 'smooth' });
    } catch (_) { window.scrollTo(0, top); }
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
      // 商店版 main.js:9402 全局 Esc 守卫：合成/已处理 Esc 不停批量点赞
      if (ev && ev.key === 'Escape' && !ev.isComposing && ev.keyCode !== 229
        && ev.isTrusted !== false && !ev.defaultPrevented) {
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
    let firstReply = null;
    const canScroll = typeof window !== 'undefined' && typeof window.scrollBy === 'function';

    try {
      while (!run.stopped && runValid() && !hitLimit) {
        const scanRes = findDomLikeTargets(document, {
          postId: info.postId,
          myHandle: owner,
          isBlacklisted,
          visitedIds,
        });

        if (!firstReply && scanRes.firstReply) firstReply = scanRes.firstReply;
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
        if (!firstReply && scanRes.firstReply) firstReply = scanRes.firstReply;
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
      if (runValid()) returnToReplyTop(firstReply); // 0.1.45：0 赞也回滚首条回复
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
    // 0.1.45 finishLikeShow：完成气泡期间用户滚动/触摸/按键则取消回滚；达上限不回滚。
    // 咱们舞台 finish 自带喊话停留（3.4s），回滚在其后执行（与原版 1050ms 气泡口径的适配偏离）。
    let returnCancelled = false;
    const cancelReturn = () => { returnCancelled = true; };
    const cancelEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    if (!hitLimit) cancelEvents.forEach((n) => addEventListener(n, cancelReturn, { passive: true, once: true }));
    await stage.finish(finishAnchor, { count: likedCount, hitLimit });
    cancelEvents.forEach((n) => removeEventListener(n, cancelReturn));
    if (!hitLimit && !returnCancelled && runValid()) returnToReplyTop(firstReply);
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

  /* 一键全部回复/点赞操作条（照搬 0.1.45 pro/post-reply-all locateSlot/CSS，去 Pro 徽章） */
  function isOwnStatusPath(pathname, owner) {
    // 对齐原版 post-reply-all/index.js:141 isOwnStatusPath：标准路径 $ 锚（子路由不出条）；
    // /i/web/status/ 必须靠 focal 帖作者==本人判定，他人帖不出条
    const p = String(pathname || '');
    const std = p.match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})\/?$/i);
    if (std) return owner && std[1].toLowerCase() === String(owner).toLowerCase() ? std[2] : null;
    const web = p.match(/^\/i\/web\/status\/(\d{1,25})\/?$/i);
    if (!web || !owner) return null;
    try {
      const links = document.querySelectorAll('article a[href*="/status/' + web[1] + '"]');
      for (const a of links) {
        const mm = String(a.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]{1,15})\/status\/(\d{1,25})/);
        if (mm && mm[2] === web[1]) return mm[1].toLowerCase() === String(owner).toLowerCase() ? web[1] : null;
      }
    } catch (e) {}
    return null;
  }
  /* 挂载定位照搬原版 0.1.45 pro/post-reply-all/index.js:311-379
   * isVisibleControl/nextNonBarSibling/locateSlot（数值/分支顺序原样），
   * 仅类名映射：data-xguru-inline-reply-btn→.xam-inline-reply-btn
   * （content.js 内联回复钮）、data-xguru-write-btn→.xam-ai-btn、
   * data-xguru-polish→.xam-polish-btn、BAR_ATTR→data-xam-reply-all。
   * 落点：回复编辑器所在 cellInnerDiv 末尾（append）；无 cell 时
   * form 之后首个非本条兄弟之前；再无 form 时含编辑器信号的祖先之后。 */
  function isVisibleReplyAllControl(el) {
    if (!el || el.closest('[role="dialog"], [inert], [aria-hidden="true"]')) return false;
    if (el.closest('article, [role="article"]') && !el.closest('form')) return false;
    if (typeof el.getClientRects === 'function' && !el.getClientRects().length) return false;
    return true;
  }
  function nextNonReplyAllBarSibling(node) {
    let next = node ? node.nextSibling : null;
    while (next && next.nodeType === 1 && next.getAttribute && next.getAttribute('data-xam-reply-all') === '1') {
      next = next.nextSibling;
    }
    return next || null;
  }
  function locateReplyAllSlot() {
    const scope = document.querySelector('main') || document.body;
    if (!scope) return null;
    const candidates = Array.from(scope.querySelectorAll('[data-testid="tweetButtonInline"], .xam-inline-reply-btn')).filter((el) => {
      if (!isVisibleReplyAllControl(el)) return false;
      if (el.getAttribute('data-testid') === 'tweetButtonInline' && /^(?:Post|发帖|發佈|发布)$/i.test(String(el.textContent || '').trim())) {
        return false;
      }
      return true;
    });
    for (const btn of candidates) {
      const cell = btn.closest ? btn.closest('[data-testid="cellInnerDiv"]') : null;
      if (cell && !cell.closest('article, [role="article"], [role="dialog"]')) {
        return { parent: cell, before: null };
      }
      const form = btn.closest ? btn.closest('form') : null;
      if (form && !form.closest('[role="dialog"], [inert], [aria-hidden="true"]') && form.parentElement) {
        return { parent: form.parentElement, before: nextNonReplyAllBarSibling(form) };
      }
      let cur = btn.parentElement;
      while (cur && cur !== scope) {
        if (/^(?:MAIN|SECTION|BODY|HTML)$/.test(cur.tagName || '')) break;
        const hasSignal = cur.querySelector && cur.querySelector('[contenteditable="true"][data-testid^="tweetTextarea_"], [data-testid="tweetTextarea_0_label"], textarea');
        if (hasSignal && cur.parentElement && cur.parentElement !== scope) {
          return { parent: cur.parentElement, before: nextNonReplyAllBarSibling(cur) };
        }
        cur = cur.parentElement;
      }
    }
    for (const form of scope.querySelectorAll('form')) {
      if (!form || (form.closest && form.closest('[role="dialog"], [inert], [aria-hidden="true"], [data-testid="tweetText"], [role="group"]'))) continue;
      if (typeof form.getClientRects === 'function' && !form.getClientRects().length) continue;
      const hasEditor = form.querySelector && form.querySelector('textarea, [contenteditable="true"], [data-testid="tweetTextarea_0_label"], .xam-inline-reply-btn');
      const hasReplyBtn = form.querySelector && Array.from(form.querySelectorAll('button, [role="button"]')).some((b) =>
        !(b.closest && b.closest('.xam-ai-btn, .xam-polish-btn, .xam-inline-reply-btn')) &&
        /^(?:回复|回覆|回復|Reply)$/i.test(String(b.textContent || '').trim()));
      if (hasEditor && hasReplyBtn && form.parentElement) {
        const cell = form.closest ? form.closest('[data-testid="cellInnerDiv"]') : null;
        if (cell && !cell.closest('article, [role="article"], [role="dialog"]')) {
          return { parent: cell, before: null };
        }
        return { parent: form.parentElement, before: nextNonReplyAllBarSibling(form) };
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
        replyAllBar.setAttribute('data-xam-reply-all', '1'); replyAllBar.setAttribute('data-xam-owned', '1');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'xam-reply-all-btn';
        btn.setAttribute('data-xam-post-reply-all', '1');
        btn.innerHTML = replyAllSpirit() + '<span></span>'; // 原版 ensureBar: spirit + span + Pro 角标（去角标）
        bindPressIsolation(btn);
        btn.addEventListener('click', (ev) => {
          if (!ev.isTrusted) return;
          ev.preventDefault(); ev.stopPropagation();
          ensureSelfHandle();
          if (!selfHandle) { showToast(L3('请先确认当前 X 账号，再试一次。', 'Check the current X account and try again.', '現在の X アカウントを確認して再試行してください。')); /* 商店版 main.js:2441 */ return; }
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
          if (!selfHandle) { showToast(L3('请先确认当前 X 账号，再试一次。', 'Check the current X account and try again.', '現在の X アカウントを確認して再試行してください。')); /* 商店版 main.js:2441 */ return; }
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
      if (btn) { // 第四轮 A：标签相等不写 DOM，防每轮同步自激 mutation
        const span = btn.querySelector('span');
        if (span && span.textContent !== label) span.textContent = label;
        if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
        if (btn.title !== label) btn.title = label;
      }
      renderLikeLabel();
      replyAllBar.classList.toggle('dark', document.documentElement.getAttribute('data-xam-theme') === 'dark'
        || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          && getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)'));
      // 原版 scan 插入守卫（index.js:1311-1314）：cell 落点 before=null 时
      // 已在 cell 内即不挪位（X 后加节点不把操作条顶到其后）；form/祖先
      // 落点则强制紧贴目标兄弟之前。
      const targetBefore = slot.before === replyAllBar ? replyAllBar.nextSibling : (slot.before || null);
      if (replyAllBar.parentElement !== slot.parent || (targetBefore && replyAllBar.nextSibling !== targetBefore)) {
        slot.parent.insertBefore(replyAllBar, targetBefore);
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

  // timeoutMs 照商店版 callAiProvider 口径（批量 55000/单条 45000）：
  // 此前 sendAI 无超时，后台慢响应时巡检一直转圈；超时后晚到响应丢弃。
  function sendAI(payload, timeoutMs) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v); } };
      const timer = Number(timeoutMs) > 0
        ? setTimeout(() => done({ ok: false, timedOut: true, error: t('请求超时，请稍后重新扫描') }), Number(timeoutMs))
        : null;
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (r) => {
          let lastErr = null;
          try { lastErr = chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (lastErr) done({ ok: false, error: friendlyAIError(lastErr.message) });
          else done(r || { ok: false, error: t('AI 起草失败') });
        });
      } catch (e) {
        done({ ok: false, error: friendlyAIError(e) });
      }
    });
  }


  let routeTickFn = null; // loadState 完成后赋值（见文末 routeTick）
  let rvLastRoutePath = location.pathname;
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data) return;
    // 商店版 main.js:3376 路由消息即时 handleRouteChange（replyGuard 离帖
    // 清理 :3645-3652）：此前只靠 800ms routeTick，换页后单帖巡检在飞结果
    // 最多晚 800ms 才作废；路由消息到即同步，800ms 轮询仍兜底。
    if (ev.data.source === '__XAM_ROUTE__') {
      // 商店版 main.js:3627 路径未变即返回：伪造/重复路由消息不触发巡检路由同步
      if (location.pathname === rvLastRoutePath) return;
      rvLastRoutePath = location.pathname;
      if (routeTickFn) routeTickFn();
      return;
    }
    if (ev.data.source !== SRC) return;
    // round10 验章：伪造 items 不进巡检池、伪造 create-tweet-error
    // 不触发限流暂停（nonce 见 content.js XAM.ingestNonce）。
    const __n = window.XAM && window.XAM.ingestNonce;
    if (!__n || ev.data.nonce !== __n) return;
    if (ev.data.type === 'create-tweet-error') { noteCreateLimit(ev.data.limitCode, ev.data.at); return; }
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
    window.XAM.replyReview.fetchNotifications = fetchMentions; // 0.1.36 粉丝洞察复用通知双路（All=GraphQL 先 REST 兜底）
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
    // 商店版 main.js:3661 路由感知轮询 800ms：通知页按钮显隐、单帖 scope
    // 离帖清理（handleRouteChange :3645-3652）、一键回复 bar 都随路由即时同步；
    // 此前全挤在 5s tick 里，SPA 切页后按钮/scope 最多滞后 5 秒。
    // 扫描/自动巡检检查仍 5s（原版自动检查 30s 间隔 + 15 分钟门，咱们 autoCheck
    // 自带 nextAutoCheckAt 门；scheduleScan 1600ms 防抖不能被 800ms tick 反复重置饿死）。
    const routeTick=() => {
      syncNowBtn();
      // 0.1.26：单帖巡检关窗在飞时离开该帖 → 取消巡检清 scope
      if (postScope && modalClosed && !reviewSending) {
        // 商店版 core/copilot.js:1369-1373 parseStatusHref 锚定口径
        // （/handle/status/id 或 /i/web/status/id，子路由仍算同帖）；
        // 此前任意位置 /status/ 都命中，搜索等路由会误判未离帖。
        const m = String(location.pathname || '').match(/^\/(?:i\/web|[A-Za-z0-9_]{1,30})\/status\/(\d+)(?=[/?#]|$)/i);
        if (!m || m[1] !== String(postScope.postId)) {
          if (scanning) cancelReplyGuardScan(true);
          else resetPostScopeState();
        }
      }
      syncPostReplyAllBar();
    };
    const tick=() => {
      if (onNotificationsRoute() && candidates.size && !scanning) scheduleScan();
      autoCheck();
    };
    routeTickFn = routeTick; // 路由消息即时同步入口（见上方 message 监听）
    if(window.XAM&&window.XAM.everyVisible){window.XAM.everyVisible(routeTick,800);window.XAM.everyVisible(tick,5000);}
    else{setInterval(()=>{if(document.visibilityState==='visible')routeTick();},800);setInterval(()=>{if(document.visibilityState==='visible')tick();},5000);}
  });
})();
