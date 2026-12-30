/* X助手 —— 原创推文归档收集
 * 数据源：inject.js 截获的 GraphQL 推文对象，经 background 串行合并入
 * xam_post_archive_v1（原创主贴 + 本人回复，含纯文字，供 HTML/MD/CSV 导出）。
 * 设置页发 xam_arc_collect 消息驱动静默滚动收集；另含自动显示敏感内容开关。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  if (window.__xamArchiveCollect) return;
  window.__xamArchiveCollect = true;

  const SRC = '__XAM_TWEETS__';
  const ARCHIVE_KEY = 'xam_post_archive_v1';
  const STALL_MS = 25000;
  const cap = (v, a, b) => Math.min(b, Math.max(a, v));

  let S = window.XAM && window.XAM.settings ? window.XAM.settings.DEFAULTS : {};
  window.XAM = window.XAM || {};

  function sendBG(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (r) => {
          void chrome.runtime.lastError;
          resolve(r || { ok: false, error: 'no response' });
        });
      } catch (e) { resolve({ ok: false, error: String(e) }); }
    });
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(ts) {
    if (ts >= 1e9 && ts < 1e11) ts *= 1000; // 第十五轮 A：秒级漂移，归档日期范围过滤不落 1970
    const d = new Date(ts);
    return isNaN(d.getTime()) ? '' : d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  // 脏集增量刷盘：只发变化条目，ack 后且 seq 未变才清脏；启动载入为干净基线
  const archiveDirty = new Map();
  let dirtySeq = 0, archiveDirtySince = 0;
  const sameTw = (a,b)=>!!a&&!!b&&a.h===b.h&&a.n===b.n&&a.uid===b.uid&&a.ts===b.ts&&a.kind===b.kind&&a.txt===b.txt&&a.lang===b.lang&&a.sens===b.sens&&JSON.stringify(a.counts||null)===JSON.stringify(b.counts||null)&&JSON.stringify(a.media||null)===JSON.stringify(b.media||null);
  function markDirty(map,id,tw){
    map.set(id,{tw:tw,seq:++dirtySeq});
    // 刷盘长期失败时脏集持有整条推文只增不减（archive 本体封顶被绕过）；
    // 超限丢最旧脏条目，内存有界优先（落盘 LRU 本就只留 5000）。
    while (map.size > ARCHIVE_MEM_CAP) map.delete(map.keys().next().value);
  }
  function scheduleDirtyFlush() {
    const now = Date.now();
    if (!archiveDirtySince) archiveDirtySince = now;
    clearTimeout(archiveFlushTimer);
    const wait = Math.max(0, Math.min(2500, 10000 - (now - archiveDirtySince)));
    archiveFlushTimer = setTimeout(() => { flushArchive(); }, archiveDirty.size >= 500 ? 0 : wait);
  }
  async function flushDirty(map,type,field){
    let okAll=true;
    while(map.size){
      const batch=Array.from(map.entries()).slice(0,500); const out={};
      batch.forEach(([id,e])=>{out[id]=e.tw;});
      const r=await sendBG({type:type,[field]:out});
      if(!r||!r.ok){ okAll=false; break; }
      batch.forEach(([id,e])=>{ const cur=map.get(id); if(cur&&cur.seq===e.seq)map.delete(id); });
    }
    return okAll;
  }

  function mergeCounts(oldC, newC) {
    if (!newC || typeof newC !== 'object') return oldC || null;
    if (!oldC || typeof oldC !== 'object') return newC;
    const out = Object.assign({}, oldC);
    for (const k of ['like', 'rt', 'rep', 'quote', 'bm', 'view', 'views']) {
      const a = typeof oldC[k] === 'number' ? oldC[k] : null;
      const b = typeof newC[k] === 'number' ? newC[k] : null;
      out[k] = a === null ? b : b === null ? a : Math.max(a, b);
    }
    return out;
  }

  const archive = new Map();          // id → tweet（原创主贴 + 可选本人回复）
  let archiveFlushTimer = null;
  const ARCHIVE_MEM_CAP = 6000;

  function putArchive(tw) {
    if (!tw || !tw.id || !tw.handle) return;
    tw.id = String(tw.id); // 第十五轮 B：归档键统一字符串，数字/字符串 id 不分裂两条
    const changed = !sameTw(archive.get(tw.id), tw);
    archive.delete(tw.id);
    archive.set(tw.id, tw);
    if (archive.size > ARCHIVE_MEM_CAP) {
      const ks = Array.from(archive.keys()).slice(0, archive.size - ARCHIVE_MEM_CAP);
      ks.forEach((k) => archive.delete(k));
    }
    if (changed) { markDirty(archiveDirty, tw.id, tw); scheduleDirtyFlush(); }
  }

  async function flushArchive() {
    clearTimeout(archiveFlushTimer); archiveFlushTimer = null;
    if (!archiveDirty.size) { archiveDirtySince = 0; return true; }
    // 归档是账号域键：换仓进行中/失败时不刷盘（脏集留内存，5 秒后重试），
    // 防新账号原创归档合并进旧账号；正常换仓标记毫秒级清除，不受影响。
    const gate = window.XAM && window.XAM.accountGate;
    if (gate && gate.whenClear) {
      const clear = await new Promise((res) => gate.whenClear(res, 3000));
      if (!clear) { archiveFlushTimer = setTimeout(() => { flushArchive(); }, 5000); return false; }
    }
    const ok = await flushDirty(archiveDirty, 'xam_archive', 'posts');
    if (!archiveDirty.size) archiveDirtySince = 0;
    else { archiveDirtySince = Date.now(); archiveFlushTimer = setTimeout(()=>{flushArchive();}, ok ? 0 : 5000); }
    return ok;
  }

  // 导出取数：按 handle 过滤（空=不过滤）、可选含回复、日期范围；按时间倒序。
  function archivePosts(handle, includeReply, from, to) {
    const h = String(handle || '').toLowerCase().replace(/^@+/, '');
    // 第二十五轮 B：秒/毫秒 ts 统一归一再比（此前混合存量排序把秒级
    // 新帖排到毫秒级旧帖后面）；无有效时间不冒充今天进日期范围
    const tsOf = (tw) => { const n = Number(tw.ts); return Number.isFinite(n) && n > 0 ? (n >= 1e9 && n < 1e11 ? n * 1000 : n) : 0; };
    const list = [];
    for (const tw of archive.values()) {
      // 存量/导入条目 h 可能带大写或 @（putTweet 写入时已小写，载入
      // 存量不归一），比较前同口径归一，否则按 handle 筛选恒为空
      if (h && String(tw.h || tw.handle || '').toLowerCase().replace(/^@+/, '') !== h) continue;
      if (tw.kind === 'rt') continue;
      if (tw.kind === 'reply' && !includeReply) continue;
      const day = tsOf(tw) ? fmtDate(tsOf(tw)) : '';
      if ((from || to) && !day) continue;
      if (from && day < from) continue;
      if (to && day > to) continue;
      list.push(tw);
    }
    list.sort((a, b) => tsOf(b) - tsOf(a) || String(b.id).localeCompare(String(a.id))); // 第十五轮 B：同刻定序
    return list;
  }

  function putTweet(it) {
    if (!it || !it.id || !it.handle) return;
    const kind = it.kind === 'reply' ? 'reply' : it.kind === 'rt' ? 'rt' : 'post';
    if (kind === 'rt') return;   // 转推不归档
    const h = String(it.handle).toLowerCase();
    const prev = archive.get(String(it.id)) || {};
    putArchive({
      id: String(it.id), h: h, n: it.name || h, uid: it.uid || '',
      handle: h,
      ts: it.ts, kind: kind,
      txt: it.txt || '', lang: it.lang || '', sens: it.sens === true,
      counts: mergeCounts(prev.counts, it.counts || null),
      media: it.media || prev.media || null,
      t: it.ts
    });
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.source !== SRC) return;
    // round10 验章：只认 inject 以入库 nonce 盖章的数据（nonce 由
    // content.js 挂隔离世界 XAM.ingestNonce），伪造 items 不进归档库。
    const __n = window.XAM && window.XAM.ingestNonce;
    if (!__n || e.data.nonce !== __n) return;
    if (Array.isArray(e.data.items)) {
      for (let i = 0; i < e.data.items.length; i++) putTweet(e.data.items[i]);
    }
  });

  (async () => {
    try {
      const res = await chrome.storage.local.get([ARCHIVE_KEY]);
      const arc = (res && res[ARCHIVE_KEY]) || {};
      for (const id in arc) {
        const t = arc[id];
        if (t && t.id && t.h) {
          t.handle = t.handle || t.h;
          t.id = String(t.id); // 第十五轮 B：存量数字 id 与 putTweet 字符串键同键
          archive.set(t.id, t);
        }
      }
      // 存量/导入归档可超内存封顶：载入后修剪到 ARCHIVE_MEM_CAP（删最旧）
      while (archive.size > ARCHIVE_MEM_CAP) archive.delete(archive.keys().next().value);
    } catch (e) {}
  })();

  /* ---------- 原创归档：后台（设置页）驱动的静默收集 ----------
   * v1.9.97：X 页面前台不再有任何归档 UI。设置页发 xam_arc_collect 消息启动；
   * 本脚本只做「滚动页面」，推文仍由 inject.js 被动截获 → putTweet → putArchive 落库，
   * 零新增请求。进度通过 sendResponse / runtime 消息回报给设置页。
   */
  const arcRun = { on: false, timer: null, handle: '', seen: 0, lastNew: 0, reason: '' };

  function arcMessage(payload) {
    try { chrome.runtime.sendMessage(Object.assign({ type: 'xam_arc_progress' }, payload), () => void chrome.runtime.lastError); } catch (e) {}
  }

  function startArcCollect(opts) {
    if (arcRun.on) { stopArcCollect('restart'); }
    const h = String((opts && opts.handle) || '').toLowerCase().replace(/^@/, '');
    arcRun.on = true; arcRun.handle = h;
    arcRun.seen = archivePosts(h, false, '', '').length;
    arcRun.lastNew = Date.now(); arcRun.reason = '';
    arcMessage({ running: true, phase: 'start', handle: h, n: arcRun.seen });
    const sMin = cap(S.bkScrollMin || 900, 300, 10000);
    const sMax = cap(Math.max(S.bkScrollMax || 1800, sMin), sMin, 20000);
    let ticks = 0;
    const step = () => {
      if (!arcRun.on) return;
      window.scrollBy({ top: 700 + Math.floor(Math.random() * 600), behavior: 'instant' });
      ticks++;
      const cur = archivePosts(arcRun.handle, false, '', '').length;
      if (cur > arcRun.seen) {
        arcRun.seen = cur; arcRun.lastNew = Date.now();
        arcMessage({ running: true, phase: 'tick', handle: arcRun.handle, n: cur, ticks: ticks });
      }
      if (Date.now() - arcRun.lastNew > STALL_MS) { stopArcCollect('stall'); return; }
      // 硬上限 400 次滚动，防止设置页被关后无人叫停时无限滚
      if (ticks > 400) { stopArcCollect('limit'); return; }
      arcRun.timer = setTimeout(step, sMin + Math.floor(Math.random() * (sMax - sMin)));
    };
    step();
  }

  function stopArcCollect(reason) {
    if (!arcRun.on) return;
    arcRun.on = false;
    clearTimeout(arcRun.timer);
    arcRun.reason = reason || 'manual';
    const h = arcRun.handle, why = arcRun.reason;
    // 停止前等落库完成再回报，确保设置页随后导出的 storage 是最新的
    flushArchive().then(() => {
      arcMessage({ running: false, phase: 'done', handle: h,
        n: archivePosts(h, false, '', '').length, reason: why });
    });
  }

  /* 收集锚定当前主页：SPA 换页后继续滚新页只会把无关页面滚走，
   * 用户自己滚轮/触摸/按键也要让路，不与人抢滚动。路由消息只认
   * 本窗口发出的 __XAM_ROUTE__，且路径真变了才停——伪造或重复
   * 消息不误停。pagehide/popstate 由路由消息覆盖，不另挂监听。 */
  let arcLastRoutePath = location.pathname;
  const onRouteMessage = (e) => {
    if (e.source !== window || !e.data || e.data.source !== '__XAM_ROUTE__') return;
    if (location.pathname === arcLastRoutePath) return;
    arcLastRoutePath = location.pathname;
    if (arcRun.on) stopArcCollect('route');
  };
  window.addEventListener('message', onRouteMessage);
  const USER_TAKEOVER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const onUserTakeover = (e) => {
    if (e.isTrusted && arcRun.on) stopArcCollect('user');
  };
  for (const evName of USER_TAKEOVER_EVENTS) {
    window.addEventListener(evName, onUserTakeover, { passive: true, capture: true });
  }

  // 设置页驱动入口：start / stop / status。status 只读当前计数，不滚动。
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || msg.type !== 'xam_arc_collect') return;
    // sender 门（同 bridge.js 口径）：start 会驱动页面滚动收集，只认本扩展发送方
    const __optUrl = chrome.runtime.getURL('src/options.html');
    if (!sender || sender.id !== chrome.runtime.id || typeof sender.url !== 'string' ||
        !(sender.url === __optUrl || sender.url.indexOf(__optUrl + '?') === 0 ||
          sender.url.indexOf(__optUrl + '#') === 0)) return; // 第九轮 A：只认设置页本体（同 background isOptionsSender），X 页内容脚本不得借道发写指令
    const h = String((msg.handle || '').toLowerCase().replace(/^@/, ''));
    if (msg.cmd === 'start') {
      startArcCollect({ handle: h });
      if (reply) reply({ ok: true, running: true });
    } else if (msg.cmd === 'stop') {
      stopArcCollect('manual');
      if (reply) reply({ ok: true, running: false, n: archivePosts(h, false, '', '').length });
    } else if (msg.cmd === 'status') {
      if (reply) reply({ ok: true, running: arcRun.on, handle: arcRun.handle,
        n: archivePosts(h || arcRun.handle, false, '', '').length, reason: arcRun.reason });
    }
    return true;
  });

  /* ---------- 自动显示敏感内容 ---------- */

  // 只匹配敏感内容真实遮罩文案；不能匹配「显示更多/Show more」——那会把每条长推文的展开按钮
  // 每轮扫描都点一次，X 反复重渲染 → 推文剧烈抖动
  const NSFW_RE = /显示可能包含敏感内容|敏感内容|Show (possibly )?sensitive|sensitive content/i;
  const NSFW_EXCLUDE = /更多|more|回复|repl/i;

  function revealNsfw() {
    if (S.bkNsfw !== true) return;
    // 1) 自动点「显示」遮罩按钮（X 的敏感内容遮罩是覆盖在媒体上的按钮）
    const btns = document.querySelectorAll('div[role="button"], button');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (b.__xamNsfw) continue;
      const txt = (b.textContent || '').trim();
      if (txt.length <= 40 && NSFW_RE.test(txt) && !NSFW_EXCLUDE.test(txt) && b.querySelector) {
        // 必须在媒体容器内，不能只看 article（article 里任何按钮都算）
        const inMedia = b.closest('[data-testid="tweetPhoto"], [data-testid="tweet-photo"], [data-testid="videoPlayer"], [data-testid="videoComponent"]');
        if (inMedia) {
          b.__xamNsfw = true;
          try { b.click(); } catch (e) {}
        }
      }
    }
    // 2) 时间线内被模糊的图片直接去模糊
    const imgs = document.querySelectorAll('article img[src*="pbs.twimg.com/media"]');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (img.__xamNsfw) continue;
      const f = img.style.filter || '';
      if (/blur/.test(f)) { img.__xamNsfw = true; img.style.filter = 'none'; }
    }
  }


  /* ---------- 敏感内容扫描（节流，滚动期间让路） ---------- */
  let sched = false;
  let lastScrollAt = 0;
  window.addEventListener('scroll', (e) => { if (e.isTrusted === false) return; lastScrollAt = Date.now(); }, { capture: true, passive: true }); // 合成 scroll 不抑制归档扫描（同 content 顶部保护口径）
  function scheduleScan() {
    if (S.bkNsfw !== true || sched) return;
    sched = true;
    setTimeout(() => {
      sched = false;
      if (Date.now() - lastScrollAt < 400) { scheduleScan(); return; }
      requestAnimationFrame(revealNsfw);
    }, 300);
  }
  const nsfwObsCb = (muts) => { if (S.bkNsfw !== true) return; if (window.XAM && window.XAM.allOwnedMutations && window.XAM.allOwnedMutations(muts)) return; scheduleScan(); }; // 第四轮 A；r54a 关时早退
  if (window.XAM && window.XAM.observeMutations) window.XAM.observeMutations(nsfwObsCb);
  else new MutationObserver(nsfwObsCb).observe(document.documentElement, { childList: true, subtree: true }); // S1-16 回退：生产不可达（总线恒在），测试切片专用，登记到期 v1.9.286

  if (window.XAM && window.XAM.settings) {
    window.XAM.settings.getSettings((s) => { S = s; scheduleScan(); });
    window.XAM.settings.onSettings((s) => { S = s; scheduleScan(); });
  }
})();
