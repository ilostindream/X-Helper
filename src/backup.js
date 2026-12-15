/* X助手 —— 媒体备份模块
 *
 * 全功能集（无登录、无每日次数限制，全部本地）：
 *  · 单推备份按钮：备份该推文全部图片原图 + 最高码率视频（+缩略图）
 *  · 批量备份悬浮窗：自动滚动收集 → 按条件筛选（日期/点赞/浏览/转发/评论/关键词/前 N 条）
 *    → 备份队列（并发+间隔防 429）→ 可选 zip 分卷打包 → 推文数据表格 CSV
 *  · 搜索页模式：按日期范围构造 from:user since:until: 搜索页收集更早的帖子
 *  · 备份历史（跳过已备份）、文件名模板、子文件夹/按用户分组
 *  · 自动显示敏感内容
 *
 * 数据源：inject.js 截获的 GraphQL 推文对象（含 media/counts），经 background 串行合并入
 * xam_bk_tweets_v1 缓存（LRU 3000）。视频地址只存在于接口数据，DOM 兜底仅覆盖图片。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  if (window.__xamBackup) return;
  window.__xamBackup = true;

  // v1.9.129 注册许可门控：免费版媒体批量备份每批 ≤20 条、zip 分卷与数据表格 CSV 为 Pro。
  // 单推备份（免费）不受影响。判定全在 license-core.js。
  const licPro = () => !!(window.XAM && window.XAM.License && window.XAM.License.isPro());

  const SRC = '__XAM_TWEETS__';
  const HISTORY_KEY = 'xam_bk_history_v1';
  const CACHE_KEY = 'xam_bk_tweets_v1';
  const ARCHIVE_KEY = 'xam_post_archive_v1';   // 原创推文归档（含纯文字，导出 HTML/MD/CSV 用）
  const ZIP_PER_VOL = 120;          // 每卷文件数
  const STALL_MS = 25000;           // 无新数据超时（结束收集）
  const cap = (v, a, b) => Math.min(b, Math.max(a, v));

  let S = window.XAM && window.XAM.settings ? window.XAM.settings.DEFAULTS : {};
  window.XAM = window.XAM || {};

  /* ---------- 小工具 ---------- */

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

  function toast(text, ms) {
    try {
      let t = document.querySelector('.xam-bk-toast');
      if (!t) {
        t = document.createElement('div');
        t.className = 'xam-bk-toast';
        t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);' +
          'z-index:2147483647;background:rgba(15,20,25,.92);color:#fff;padding:10px 16px;' +
          'border-radius:10px;font-size:13px;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;' +
          'box-shadow:0 4px 16px rgba(0,0,0,.35);transition:opacity .25s;opacity:0;pointer-events:none;max-width:70vw;';
        document.body.appendChild(t);
      }
      t.textContent = text;
      t.style.opacity = '1';
      clearTimeout(t.__tm);
      t.__tm = setTimeout(() => { t.style.opacity = '0'; }, ms || 2600);
    } catch (e) {}
  }

  function sanitizeName(s) {
    return String(s || '').replace(/[<>:\"\\\/|?*\u0000-\u001f]/g, '_').replace(/^\.+/, '').replace(/\s+/g, ' ').trim().slice(0, 100);
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(ts) { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtDateTime(ts) { const d = new Date(ts); return fmtDate(ts) + '_' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()); }

  // 从媒体地址推扩展名（photo 靠 format= 参数或路径后缀；video 恒 mp4）
  function extOf(m) {
    if (m.t === 'photo') {
      const fm = /[?&]format=([a-z0-9]+)/i.exec(m.u);
      if (fm && ['jpg','jpeg','png','webp','gif'].includes(fm[1].toLowerCase())) return fm[1].toLowerCase();
      const pe = /\.([a-z0-9]{3,4})(?:[?#]|$)/i.exec(m.u);
      if (pe && ['jpg','jpeg','png','webp','gif'].includes(pe[1].toLowerCase())) return pe[1].toLowerCase();
      return 'jpg';
    }
    return 'mp4';
  }

  function hashOf(url) {
    const m = /\/([^/?#]+?)(?:\?|#|$)/.exec(url);
    return m ? m[1].replace(/\.[a-z0-9]{3,4}$/i, '') : '';
  }

  // 文件名模板：{account} {tweetid} {serial} {hash} {date} {datetime} {tweetdate} {tweetdatetime}
  function makeName(tw, m, serial) {
    const base = S.bkPattern || '{account}_{tweetid}_{serial}';
    const out = base
      .replace(/\{account\}/g, tw.h || 'unknown')
      .replace(/\{tweetid\}/g, tw.id || '')
      .replace(/\{serial\}/g, String(serial))
      .replace(/\{hash\}/g, hashOf(m.u))
      .replace(/\{date\}/g, fmtDate(Date.now()))
      .replace(/\{datetime\}/g, fmtDateTime(Date.now()))
      .replace(/\{tweetdate\}/g, fmtDate(tw.ts || Date.now()))
      .replace(/\{tweetdatetime\}/g, fmtDateTime(tw.ts || Date.now()));
    return sanitizeName(out) + '.' + extOf(m);
  }

  // 备份相对路径：子文件夹 / 用户文件夹 / 文件名
  function pathFor(tw, m, serial) {
    const parts = [];
    if (S.bkFolder) parts.push(S.bkFolder);
    if (S.bkByUser && tw.h) parts.push(sanitizeName(tw.h));
    parts.push(makeName(tw, m, serial));
    return parts.join('/');
  }

  /* ---------- 推文缓存 ---------- */

  const cache = new Map();          // id → tweet
  let cacheFlushTimer = null;
  // 脏集增量刷盘：只发变化条目，ack 后且 seq 未变才清脏；启动载入为干净基线
  const cacheDirty = new Map(); const archiveDirty = new Map();
  let dirtySeq = 0, cacheDirtySince = 0, archiveDirtySince = 0;
  const sameTw = (a,b)=>!!a&&!!b&&a.h===b.h&&a.n===b.n&&a.uid===b.uid&&a.ts===b.ts&&a.kind===b.kind&&a.txt===b.txt&&a.lang===b.lang&&a.sens===b.sens&&JSON.stringify(a.counts||null)===JSON.stringify(b.counts||null)&&JSON.stringify(a.media||null)===JSON.stringify(b.media||null);
  function markDirty(map,id,tw){ map.set(id,{tw:tw,seq:++dirtySeq}); }
  function scheduleDirtyFlush(kind){
    const now=Date.now();
    if(kind==='cache'){ if(!cacheDirtySince)cacheDirtySince=now; clearTimeout(cacheFlushTimer); const wait=Math.max(0,Math.min(2000,10000-(now-cacheDirtySince))); cacheFlushTimer=setTimeout(flushCache, cacheDirty.size>=500?0:wait); }
    else { if(!archiveDirtySince)archiveDirtySince=now; clearTimeout(archiveFlushTimer); const wait=Math.max(0,Math.min(2500,10000-(now-archiveDirtySince))); archiveFlushTimer=setTimeout(()=>{flushArchive();}, archiveDirty.size>=500?0:wait); }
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

  // 计数逐字段只增合并：未知(null)/占位0 不覆盖已有正数，轻量响应不清零归档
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
  function putTweet(it) {
    if (!it || !it.id || !it.handle) return;
    const h = String(it.handle).toLowerCase();
    const tw = {
      id: String(it.id), h: h, n: it.name || h, uid: it.uid || '',
      handle: h,
      ts: it.ts, kind: it.kind === 'reply' ? 'reply' : it.kind === 'rt' ? 'rt' : 'post',
      txt: it.txt || '', lang: it.lang || '', sens: it.sens === true,
      counts: mergeCounts((cache.get(String(it.id)) || archive.get(String(it.id)) || {}).counts, it.counts || null),
      media: it.media || (cache.get(String(it.id)) || {}).media || null,
      t: it.ts
    };
    const prevTw = cache.get(tw.id);
    const changed = !sameTw(prevTw, tw);
    cache.delete(tw.id);          // Map 顺序 = 新鲜度
    cache.set(tw.id, tw);
    if (cache.size > 6000) {
      const ks = Array.from(cache.keys()).slice(0, cache.size - 6000);
      ks.forEach((k) => cache.delete(k));
    }
    if (changed && (tw.media || tw.counts)) { markDirty(cacheDirty, tw.id, tw); scheduleDirtyFlush('cache'); }
    // 原创归档：主贴与回复都收（都是本人所写），转推不收。纯文字同样留档。
    // 导出时再用面板「包含我的回复」复选框决定是否输出回复，避免双重开关。
    // 归档在内存常驻，落库独立 key，不占用媒体缓存的容量判断。
    if (tw.kind === 'post' || tw.kind === 'reply') putArchive(tw);
  }

  async function flushCache() {
    cacheFlushTimer = null;
    if (!cacheDirty.size) { cacheDirtySince = 0; return true; }
    const ok = await flushDirty(cacheDirty, 'xam_bk_cache', 'tweets');
    if (!cacheDirty.size) cacheDirtySince = 0;
    else { cacheDirtySince = Date.now(); cacheFlushTimer = setTimeout(flushCache, ok ? 0 : 5000); }
    return ok;
  }

  /* ---------- 原创推文归档（含纯文字，供 HTML/MD/CSV 导出） ---------- */

  const archive = new Map();          // id → tweet（原创主贴 + 可选本人回复）
  let archiveFlushTimer = null;
  const ARCHIVE_MEM_CAP = 6000;

  function putArchive(tw) {
    if (!tw || !tw.id || !tw.handle) return;
    const changed = !sameTw(archive.get(tw.id), tw);
    archive.delete(tw.id);
    archive.set(tw.id, tw);
    if (archive.size > ARCHIVE_MEM_CAP) {
      const ks = Array.from(archive.keys()).slice(0, archive.size - ARCHIVE_MEM_CAP);
      ks.forEach((k) => archive.delete(k));
    }
    if (changed) { markDirty(archiveDirty, tw.id, tw); scheduleDirtyFlush('archive'); }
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
    const ok = await flushDirty(archiveDirty, 'xam_bk_archive', 'posts');
    if (!archiveDirty.size) archiveDirtySince = 0;
    else { archiveDirtySince = Date.now(); archiveFlushTimer = setTimeout(()=>{flushArchive();}, ok ? 0 : 5000); }
    return ok;
  }

  // 导出取数：按 handle 过滤（空=不过滤）、可选含回复、日期范围；按时间倒序。
  function archivePosts(handle, includeReply, from, to) {
    const h = String(handle || '').toLowerCase().replace(/^@/, '');
    const list = [];
    for (const tw of archive.values()) {
      if (h && tw.h !== h) continue;
      if (tw.kind === 'rt') continue;
      if (tw.kind === 'reply' && !includeReply) continue;
      const day = fmtDate(tw.ts || Date.now());
      if (from && day < from) continue;
      if (to && day > to) continue;
      list.push(tw);
    }
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return list;
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.source !== SRC) return;
    if (Array.isArray(e.data.items)) {
      for (let i = 0; i < e.data.items.length; i++) putTweet(e.data.items[i]);
      if (run.on) onPoolChanged();
      scheduleScan();   // 新截获的媒体可能让某条推文需要补插「⬇」
    }
  });

  (async () => {
    try {
      const res = await chrome.storage.local.get([CACHE_KEY, ARCHIVE_KEY]);
      const stored = (res && res[CACHE_KEY]) || {};
      for (const id in stored) {
        const t = stored[id];
        if (t && t.id && t.h) cache.set(t.id, t);
      }
      const arc = (res && res[ARCHIVE_KEY]) || {};
      for (const id in arc) {
        const t = arc[id];
        if (t && t.id && t.h) {
          t.handle = t.handle || t.h;
          archive.set(t.id, t);
        }
      }
      if (Object.keys(stored).length) scheduleScan();   // 历史缓存里的媒体数据影响按钮显隐
    } catch (e) {}
  })();

  /* ---------- 备份历史 ---------- */

  let histMap = null;             // url → rec（启动时加载）
  (async () => {
    try {
      const res = await chrome.storage.local.get([HISTORY_KEY]);
      histMap = (res && res[HISTORY_KEY]) || {};
    } catch (e) { histMap = {}; }
  })();

  function saveHistory(recs) {
    recs = recs.filter((r) => r && r.u && !(histMap && histMap[r.u]));
    if (!recs.length) return;
    const items = recs.map((r) => ({ u: r.u, f: r.f, h: r.h, id: r.id, t: r.t, ts: r.ts }));
    sendBG({ type: 'xam_bk_history', items: items });
    if (!histMap) histMap = {};
    recs.forEach((r) => { histMap[r.u] = { u: r.u, ts: r.ts }; });
  }

  function alreadyDl(url) {
    return !!(histMap && histMap[url]);
  }

  /* ---------- 备份引擎（单推与批量共用）---------- */

  const engine = {
    queue: [], running: 0, concurrency: 2, delay: 600,
    onDone: null, onItem: null, stopped: false,
    busy: false,                   // v1.9.110：单条备份与批量备份共用引擎，占用标记防互相冲掉队列/回调
    results: []                    // {ok, rec} 供历史落库
  };

  function pump() {
    while (engine.running < engine.concurrency && engine.queue.length && !engine.stopped && !run.paused) {
      engine.running++;
      runTask(engine.queue.shift()).catch(() => { engine.results.push({ ok: false, rec: null }); }).finally(() => {
        engine.running--;
        if (engine.queue.length && !engine.stopped) setTimeout(pump, engine.delay);
        else pump();
      });
    }
    if (!engine.queue.length && engine.running === 0 && engine.onDone && !run.paused) {
      const cb = engine.onDone;
      engine.onItem = null;
      engine.onDone = null;      // 只触发一次
      cb();
    }
  }

  async function runTask(task) {
    const tw = task.tw, m = task.m;
    const serial = task.serial || 1;
    const name = task.name || makeName(tw, m, serial);
    const path = task.path || pathFor(tw, m, serial);
    if (S.bkSkipDl !== false && alreadyDl(m.u)) {
      engine.results.push({ ok: false, skip: true, rec: { u: m.u, f: path, h: tw.h, id: tw.id, t: m.t, ts: tw.ts } });
      if (engine.onItem) engine.onItem(task, 'skip');
      return;
    }
    const r = await sendBG({ type: 'xam_bk_download', url: m.u, filename: path });
    if (r && r.ok) {
      engine.results.push({ ok: true, rec: { u: m.u, f: path, h: tw.h, id: tw.id, t: m.t, ts: tw.ts } });
      if (engine.onItem) engine.onItem(task, 'ok');
    } else {
      engine.results.push({ ok: false, rec: { u: m.u, f: path, h: tw.h, id: tw.id, t: m.t, ts: tw.ts } });
      if (engine.onItem) engine.onItem(task, 'fail');
    }
  }

  /* ---------- 单推备份按钮 ---------- */

  function tweetIdOf(art) {
    const links = art.querySelectorAll('a[href*="/status/"]');
    for (let i = 0; i < links.length; i++) {
      const m = /\/status\/(\d+)/.exec(links[i].getAttribute('href') || '');
      if (m) return m[1];
    }
    return null;
  }

  // 该推文是否带媒体：优先查缓存（接口数据含视频），DOM 兜底只覆盖图片和 video 标签
  function hasMedia(art, tw) {
    if (tw && Array.isArray(tw.media) && tw.media.length) return true;
    if (art.querySelector('img[src*="pbs.twimg.com/media"]')) return true;
    if (art.querySelector('video, [data-testid="videoPlayer"]')) return true;
    return false;
  }

  function decorate(art) {
    if (S.bkBtn === false) return;
    // 锚定工具栏的「回复」按钮：不能拿第一个 div[role="group"]——
    // 视频推文里播放器控件（播放/静音）也包在 role=group 里且排在前面，
    // 会把按钮插进视频控件导致永远不可见
    const id = tweetIdOf(art);
    const stale = art.querySelector('.xam-bk-btn');
    // 只在带图片/视频的推文上显示；无媒体的推文要清掉残留按钮
    //（X 虚拟列表复用 article 时，上一条有媒体、下一条没有）
    if (!id) { if (stale) stale.remove(); return; }
    const tw = cache.get(id);
    if (!hasMedia(art, tw)) { if (stale) stale.remove(); return; }
    const reply = art.querySelector('[data-testid="reply"]');
    const group = reply ? reply.closest('div[role="group"]') : art.querySelector('div[role="group"]');
    if (!group) return;
    const existBtn = group.querySelector('.xam-bk-btn');
    if (existBtn && existBtn.dataset.bkId === id) return;
    if (existBtn) existBtn.remove(); // article 复用换推文：旧按钮闭包 id 已过期，必须重绑
    const btn = document.createElement('button');
    btn.className = 'xam-bk-btn'; btn.dataset.bkId = id;
    btn.type = 'button';
    btn.setAttribute('aria-label', t('备份这条推文的媒体'));
    globalThis.XAM?.tooltip?.setText(btn, t('备份这条推文的媒体（原图/视频）'));
    btn.textContent = '⬇';
    btn.style.cssText = 'background:none;border:none;cursor:pointer;color:rgb(113,118,123);' +
      'font-size:13px;line-height:1;padding:8px;border-radius:9999px;user-select:none;';
    btn.addEventListener('mouseenter', () => { btn.style.color = 'rgb(29,155,240)'; btn.style.backgroundColor = 'rgba(29,155,240,.1)'; });
    btn.addEventListener('mouseleave', () => { btn.style.color = 'rgb(113,118,123)'; btn.style.backgroundColor = 'transparent'; });
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      backupOne(id);
    });
    group.appendChild(btn);
  }

  async function backupOne(id) {
    const tw = cache.get(id);
    const items = [];
    if (tw && Array.isArray(tw.media)) {
      tw.media.forEach((m, i) => items.push({ tw: tw, m: m, serial: i + 1 }));
      if (S.bkThumb && tw.media.some((m) => m.t === 'video')) {
        tw.media.forEach((m, i) => {
          if (m.t !== 'video') return;
          const th = { t: 'photo', u: (m.thumb || '') + '?name=small' };
          items.push({ tw: tw, m: th, serial: i + 1, name: makeName(tw, th, i + 1).replace(/\.[a-z0-9]+$/i, '_thumb.jpg') });
        });
      }
    } else {
      // 缓存未命中：DOM 图片兜底（转原图），视频只能等接口数据
      const art = Array.from(document.querySelectorAll('article[data-testid="tweet"], article[role="article"]'))
        .find((a) => tweetIdOf(a) === id);
      if (art) {
        let serial = 1;
        art.querySelectorAll('img[src*="pbs.twimg.com/media"]').forEach((img) => {
          const raw = img.getAttribute('src') || '';
          const u = /[?&]name=/.test(raw) ? raw.replace(/name=\w+/, 'name=orig') : raw + '?name=orig';
          items.push({ tw: { id: id, h: profileHandle() || 'unknown', ts: Date.now() }, m: { t: 'photo', u: u }, serial: serial++ });
        });
      }
      if (!items.length) { toast(t('这条推文的媒体还没加载到缓存，请滚动到它出现后再试（视频数据只能来自接口截获）')); return; }
    }
    if (!items.length) { toast(t('这条推文没有图片或视频')); return; }
    if (engine.busy) { toast(t('有备份任务正在进行，等它完成再备份单条')); return; }
    engine.busy = true;
    engine.results = []; engine.stopped = false; engine.onDone = null;
    engine.concurrency = cap(S.bkConcurrent || 2, 1, 5);
    engine.delay = cap(S.bkDelay || 600, 100, 10000);
    engine.queue = items.slice();
    const total = engine.queue.length;
    let okN = 0, failN = 0, skipN = 0;
    engine.onItem = (item, st) => {
      if (st === 'ok') okN++; else if (st === 'skip') skipN++; else failN++;
      toast(t('备份中 ') + (okN + skipN + failN) + '/' + total + (skipN ? t(' · 跳过 ') + skipN : '') + (failN ? t(' · 失败 ') + failN : ''), 1500);
    };
    engine.onDone = () => {
      engine.busy = false;
      const recs = engine.results.filter((r) => r.ok).map((r) => r.rec);
      saveHistory(recs);
      toast(t('备份完成：成功 ') + okN + (skipN ? t(' · 跳过 ') + skipN : '') + (failN ? t(' · 失败 ') + failN : ''));
    };
    pump();
  }

  /* ---------- 批量备份面板 ---------- */

  let panel = null, fab = null;
  const run = {
    on: false, paused: false, handle: '', target: 0, pool: new Map(),
    lastNew: 0, timer: null, tasks: [], csv: true
  };

  function profileHandle() {
    const link = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    const m = link && /^\/([A-Za-z0-9_]{1,15})$/.exec(link.getAttribute('href') || '');
    return m ? m[1].toLowerCase() : '';
  }

  // 当前页面上下文的作者 handle：资料页取路径第一段；时间线/搜索页取本人
  function pageHandle() {
    const m = /^\/([A-Za-z0-9_]{1,15})(?:$|[/?#])/.exec(location.pathname);
    if (m && ['home', 'explore', 'notifications', 'messages', 'i', 'search', 'settings'].indexOf(m[1]) === -1) return m[1].toLowerCase();
    return profileHandle();
  }

  function $(id) { return panel ? panel.querySelector('#' + id) : null; }

  function buildUI() {
    if (panel) return;
    panel = document.createElement('div');
    panel.className = 'xam-bk-panel';
    panel.style.cssText = 'position:fixed;right:76px;bottom:112px;z-index:2147483010;width:330px;' +
      'max-height:66vh;overflow-y:auto;overscroll-behavior:contain;display:none;background:' + (document.documentElement.dataset.xamTheme === 'dark' ? '#16181c' : '#fff') + ';color:' + (document.documentElement.dataset.xamTheme === 'dark' ? '#e7e9ea' : '#0f1419') + ';' +
      'border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.28);border:1px solid rgba(0,0,0,.08);' +
      'font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;';
    panel.innerHTML = [
      '<div style="padding:12px 14px;font-weight:700;font-size:14px;display:flex;justify-content:space-between;align-items:center;">',
      t('  <span>⬇ 媒体批量备份</span>'),
      '  <span id="bkClose" style="cursor:pointer;opacity:.5;font-size:16px;">×</span>',
      '</div>',
      '<div style="padding:0 14px 14px;display:grid;grid-gap:8px;">',
      t('  <label>作者 handle<input id="bkH" placeholder="自动识别当前主页" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      '  <div style="display:flex;grid-gap:8px;">',
      t('    <label style="flex:1">只分析前<input id="bkN" type="number" min="0" placeholder="0=不限" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;">条</label>'),
      t('    <label style="flex:1">最低点赞<input id="bkLike" type="number" min="0" placeholder="0" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      '  </div>',
      '  <div style="display:flex;grid-gap:8px;">',
      t('    <label style="flex:1">最低浏览<input id="bkView" type="number" min="0" placeholder="0" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      t('    <label style="flex:1">最低转发<input id="bkRt" type="number" min="0" placeholder="0" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      '  </div>',
      t('  <label>包含关键词（逗号分隔，可空）<input id="bkKw" placeholder="新闻,科技" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      '  <div style="display:flex;grid-gap:8px;">',
      t('    <label style="flex:1">开始日期<input id="bkFrom" type="date" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      t('    <label style="flex:1">结束日期<input id="bkTo" type="date" style="width:100%;box-sizing:border-box;margin-top:2px;padding:6px 8px;border:1px solid rgba(127,127,127,.35);border-radius:8px;background:transparent;color:inherit;"></label>'),
      '  </div>',
      '  <div style="display:flex;grid-gap:10px;flex-wrap:wrap;">',
      t('    <label><input id="bkImg" type="checkbox" checked> 图片</label>'),
      t('    <label><input id="bkVid" type="checkbox" checked> 视频/GIF</label>'),
      t('    <label><input id="bkZip" type="checkbox"> 打包 zip</label>'),
      t('    <label><input id="bkCsv" type="checkbox" checked> 数据表格</label>'),
      '  </div>',
      '  <div style="display:flex;grid-gap:8px;margin-top:2px;">',
      t('    <button id="bkStart" style="flex:2;padding:8px 0;border:none;border-radius:9999px;background:rgb(29,155,240);color:#fff;font-weight:700;cursor:pointer;">开始搜索并备份</button>'),
      t('    <button id="bkPause" style="flex:1;padding:8px 0;border:1px solid rgba(127,127,127,.4);border-radius:9999px;background:transparent;color:inherit;cursor:pointer;">暂停</button>'),
      t('    <button id="bkStop" style="flex:1;padding:8px 0;border:1px solid rgba(127,127,127,.4);border-radius:9999px;background:transparent;color:inherit;cursor:pointer;">停止</button>'),
      '  </div>',
      t('  <div id="bkStat" style="margin-top:4px;line-height:1.7;opacity:.85;">已发现推文 0 · 已入队 0 · 已备份 0 · 已跳过 0</div>'),
      t('  <div style="opacity:.55;font-size:11px;line-height:1.6;">先用日期范围可走搜索页备份更早的帖子；填了开始+结束日期时自动切搜索页模式。</div>'),
      '</div>',
      // v1.9.97：原创归档的 UI 全部移到扩展设置页（后台），X 页面前台零归档按钮。
      // 数据仍在后台被动截获落库；收集/导出由设置页通过消息驱动本脚本。
      '<!-- 原创归档入口已移至设置页，前台不显示 -->'
    ].join('\n');
    document.body.appendChild(panel);
    /* date 输入框 lang 跟随界面语言，避免 yyyy/mm/日 中英混排 */
    try {
      const uiLang = (window.XAM && XAM.I18n && ({ en: 'en', ja: 'ja', zh: 'zh-CN' })[XAM.I18n.getLang()]) || 'zh-CN';
      panel.querySelectorAll('input[type="date"]').forEach((el) => { el.lang = uiLang; });
    } catch (e) {}
    // v1.9.110：面板的 zip/表格默认值取自设置页（bkZip/bkCsv 此前是死设置——
    // 设置页有开关、这里却写死，未勾 zip / 已勾表格，改了不生效）。
    // URL hash 参数（autoStartFromHash）在此之后运行，仍可覆盖这里的默认值。
    if ($('bkZip')) $('bkZip').checked = !!S.bkZip;
    if ($('bkCsv')) $('bkCsv').checked = S.bkCsv !== false;

    fab = document.createElement('button');
    fab.className = 'xam-bk-fab';
    fab.type = 'button';
    globalThis.XAM?.tooltip?.setText(fab, t('X 媒体批量备份'));
    fab.textContent = '⬇';
    // 右侧垂直居中：右下角被「今日活跃」排行面板占用，放底部会被完全盖住
    fab.style.cssText = 'position:fixed;right:20px;bottom:112px;z-index:2147483010;width:44px;height:44px;' +
      'border:none;border-radius:50%;background:linear-gradient(135deg,#1d9bf0,#8b5cf6);color:#fff;font-size:19px;' +
      'cursor:pointer;box-shadow:0 4px 14px rgba(29,155,240,.45);display:' + (S.bkFab === false ? 'none' : 'block') + ';';
    fab.addEventListener('click', () => {
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
      if (panel.style.display === 'block') {
        if (!$('bkH').value) {
          $('bkH').value = pageHandle() || '';
          $('bkH').placeholder = t('自动识别：') + ($('bkH').value || t('无'));
        }
      }
    });
    document.body.appendChild(fab);

    $('bkClose').addEventListener('click', () => { panel.style.display = 'none'; });
    $('bkStart').addEventListener('click', startBatch);
    $('bkPause').addEventListener('click', () => {
      run.paused = !run.paused;
      $('bkPause').textContent = run.paused ? t('继续') : t('暂停');
      if (!run.paused) pump(); // 暂停对备份阶段同样生效，继续时恢复 pump
    });
    $('bkStop').addEventListener('click', stopBatch);
    // v1.9.97：原创归档事件绑定已移除，改由设置页通过 xam_arc_collect 消息驱动。
  }

  function collectOpts() {
    return {
      h: ($('bkH').value || pageHandle() || '').toLowerCase().replace(/^@+/, ''),
      n: parseInt($('bkN').value, 10) || 0,
      like: parseInt($('bkLike').value, 10) || 0,
      view: parseInt($('bkView').value, 10) || 0,
      rt: parseInt($('bkRt').value, 10) || 0,
      kw: ($('bkKw').value || '').split(/[,，]/).map((s) => s.trim().toLowerCase()).filter(Boolean),
      from: $('bkFrom').value || '',
      to: $('bkTo').value || '',
      img: $('bkImg').checked,
      vid: $('bkVid').checked,
      zip: $('bkZip').checked,
      csv: $('bkCsv').checked
    };
  }

  function matchTweet(tw, o) {
    if (tw.h !== o.h) return false;
    if (tw.kind === 'rt') return false;               // 转推无自有媒体
    if (o.from && fmtDate(tw.ts) < o.from) return false;
    if (o.to && fmtDate(tw.ts) > o.to) return false;
    const c = tw.counts || {};
    if (o.like > 0 && !((c.like || 0) >= o.like)) return false;
    if (o.view > 0 && !((c.view || 0) >= o.view)) return false;
    if (o.rt > 0 && !((c.rt || 0) >= o.rt)) return false;
    if (o.kw.length) {
      const txt = (tw.txt || '').toLowerCase();
      if (!o.kw.some((k) => txt.indexOf(k) !== -1)) return false;
    }
    return true;
  }

  function poolFor(o) {
    const pool = new Map();
    for (const tw of cache.values()) {
      if (!matchTweet(tw, o)) continue;
      if (!o.img && (!tw.media || !tw.media.some((m) => m.t === 'photo'))) continue;
      if (!o.vid && (!tw.media || !tw.media.some((m) => m.t !== 'photo'))) continue;
      if (!tw.media || !tw.media.length) continue;
      pool.set(tw.id, tw);
      if (o.n > 0 && pool.size >= o.n) break;
    }
    return pool;
  }

  function onPoolChanged() {
    if (!run.on || run.paused) return;
    const o = run.opts;
    run.pool = poolFor(o);
    if (run.pool.size !== run.foundN) {
      run.foundN = run.pool.size;
      run.lastNew = Date.now();
      stat();
    }
    if (o.n > 0 && run.foundN >= o.n) finishCollect();
    else if (Date.now() - run.lastNew > STALL_MS) finishCollect(true);
  }

  function stat() {
    if (!panel) return;
    $('bkStat').textContent = t('已发现推文 ') + (run.foundN || 0) + t(' · 已入队 ') + run.enqueued +
      t(' · 已备份 ') + run.doneN + (run.skipN ? t(' · 已跳过 ') + run.skipN : '') +
      (run.failN ? t(' · 失败 ') + run.failN : '') + (run.phase ? ' · ' + run.phase : '');
  }

  function startBatch() {
    const o = collectOpts();
    if (!o.h) { toast(t('没有识别到作者 handle，请在面板里手动填写')); return; }
    // 搜索页模式：同时填了日期范围 → 打开搜索页收集更早的帖子
    if (o.from && o.to && !/\/search\?/.test(location.search)) {
      const toEx = new Date(o.to + 'T00:00:00');
      toEx.setDate(toEx.getDate() + 1);                     // until 为开区间，取次日
      const until = toEx.getFullYear() + '-' + pad2(toEx.getMonth() + 1) + '-' + pad2(toEx.getDate());
      const q = 'from%3A' + o.h + '%20since%3A' + o.from + '%20until%3A' + until +
        (o.kw.length ? '%20' + o.kw.map((k) => encodeURIComponent('"' + k + '"')).join('%20') : '');
      const hash = '#xam_bk=1&h=' + encodeURIComponent(o.h) +
        (o.n ? '&n=' + o.n : '') + (o.like ? '&like=' + o.like : '') +
        (o.view ? '&view=' + o.view : '') + (o.rt ? '&rt=' + o.rt : '') +
        (o.kw.length ? '&kw=' + encodeURIComponent(o.kw.join(',')) : '') +
        '&img=' + (o.img ? 1 : 0) + '&vid=' + (o.vid ? 1 : 0) +
        '&zip=' + (o.zip ? 1 : 0) + '&csv=' + (o.csv ? 1 : 0);
      sendBG({ type: 'xam_open_tab', url: 'https://x.com/search?q=' + q + '&f=live' + hash, active: true });
      toast(t('已打开搜索页（') + o.from + ' ~ ' + o.to + t('），将在新页签自动开始'));
      run.on = false;
      return;
    }
    if (run.on || engine.busy) { toast(t('批量任务进行中')); return; } // 停止后旧批次未收尾不许重开，防串批
    if (!licPro() && (o.zip || o.csv)) {
      const L = window.XAM && window.XAM.License;
      toast(L ? L.lockText(t('zip 分卷 / 数据表格 CSV')) : t('🔒 zip 分卷与 CSV 为 Pro 功能'));
      o.zip = false; o.csv = false; // 本批降级为逐个备份，不静默失效：上方已明说
    }
    run.on = true; run.paused = false;
    run.opts = o;
    run.foundN = 0; run.lastNew = Date.now();
    run.doneN = 0; run.skipN = 0; run.failN = 0; run.enqueued = 0; run.phase = t('搜索中');
    run.pool = new Map();
    if (panel) { $('bkPause').textContent = t('暂停'); }
    toast(t('开始收集 @') + o.h + t(' 的媒体推文，页面将自动滚动…'));
    stat();
    // 自动滚动：随机节奏（设置 bkScrollMin/Max），X 虚拟列表需要持续向下
    const sMin = cap(S.bkScrollMin || 900, 300, 10000);
    const sMax = cap(Math.max(S.bkScrollMax || 1800, sMin), sMin, 20000);
    const step = () => {
      if (!run.on) return;
      if (!run.paused) {
        window.scrollBy({ top: 700 + Math.floor(Math.random() * 600), behavior: 'instant' });
        onPoolChanged();
      }
      run.timer = setTimeout(step, sMin + Math.floor(Math.random() * (sMax - sMin)));
    };
    step();
  }

  function finishCollect(stalled) {
    if (!run.on) return;
    run.on = false;
    clearTimeout(run.timer);
    const o = run.opts;
    const pool = run.pool;
    run.phase = stalled ? t('已到无新数据边界') : t('准备备份');
    stat();
    if (!pool.size) { toast('@' + o.h + t(' 没有匹配条件的媒体推文')); run.phase = ''; stat(); return; }
    // 组任务
    const tasks = [];
    let sorted = Array.from(pool.values()).sort((a, b) => b.ts - a.ts);
    const batchLimit = (window.XAM && window.XAM.License)
      ? window.XAM.License.mediaBatchLimit(licPro()) : 20;
    if (sorted.length > batchLimit) {
      toast(t('免费版媒体批量备份每批最多 ') + batchLimit + t(' 条，本批取最新 ') + batchLimit +
        t(' 条；Pro 不限量（设置页「注册许可」激活）'));
      sorted = sorted.slice(0, batchLimit);
    }
    for (const tw of sorted) {
      (tw.media || []).forEach((m, i) => {
        if (m.t === 'photo' && !o.img) return;
        if (m.t !== 'photo' && !o.vid) return;
        tasks.push({ tw: tw, m: m, serial: i + 1 });
      });
    }
    if (!tasks.length) { toast(t('没有可备份的媒体文件')); return; }
    run.enqueued = tasks.length; run.batchPool = pool; run.batchTotal = tasks.length;
    run.phase = o.zip ? t('zip 打包中') : t('备份中');
    stat();
    // v1.9.110：占用检查必须在重置 engine.results 之前——否则批量一启动就先把
    // 正在跑的单条备份已积累的结果清掉，它的历史会缺记录。
    if (engine.busy) { toast(t('有单条备份正在进行，请稍候再开始批量备份')); run.phase = ''; stat(); return; }
    engine.results = []; engine.stopped = false;
    engine.concurrency = cap(S.bkConcurrent || 2, 1, 5);
    engine.delay = cap(S.bkDelay || 600, 100, 10000);

    if (o.zip && S.bkSkipDl !== false) { const before = tasks.length; for (let i = tasks.length - 1; i >= 0; i--) if (alreadyDl(tasks[i].m.u)) tasks.splice(i, 1); run.skipN += before - tasks.length; if (!tasks.length) { toast(t('没有可备份的媒体文件')); run.phase=''; stat(); return; } run.enqueued = tasks.length; }
    if (o.zip) {
      engine.busy = true;
      // zip：分卷（每 ZIP_PER_VOL 卷），文件名卷内全路径
      const vols = [];
      for (let i = 0; i < tasks.length; i += ZIP_PER_VOL) vols.push(tasks.slice(i, i + ZIP_PER_VOL));
      let volI = 0;
      const nextVol = () => {
        if (engine.stopped || volI >= vols.length) { engine.busy = false; finishBatch(o, tasks.length); return; }
        const vol = vols[volI];
        const files = vol.map((t) => {
          t.zipName = (S.bkByUser ? (t.tw.h + '/') : '') + makeName(t.tw, t.m, t.serial); // 组卷时定名，回包复用不重算
          return { url: t.m.u, name: t.zipName };
        });
        const outBase = 'xam-backup-' + o.h + '-' + fmtDate(Date.now()) + (vols.length > 1 ? '-part' + (volI + 1) : '') + '.zip';
        const total = files.length;
        const progHandler = (msg) => {
          if (msg && msg.type === 'xam_bk_zip_prog') {
            run.doneN += 0;
            run.phase = t('zip 第') + (volI + 1) + '/' + vols.length + t('卷 ') + msg.done + '/' + msg.total;
            stat();
          }
        };
        try { chrome.runtime.onMessage.addListener(progHandler); } catch (e) {}
        sendBG({ type: 'xam_bk_zip', files: files, out: outBase }).then((r) => {
          try { chrome.runtime.onMessage.removeListener(progHandler); } catch (e) {}
          if (engine.stopped) r = { ok: false, stopped: true }; // 已停止：当前卷回包不触发保存/不记历史
          if (r && r.ok && r.b64) { try { const bin = atob(r.b64); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); const u = URL.createObjectURL(new Blob([buf], { type: 'application/zip' })); const a = document.createElement('a'); a.href = u; a.download = r.out || outBase; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); } catch (e) { r = { ok: false }; } }
          if (r && r.ok) {
            // 卷内单文件失败有占位 .failed.txt：计数与历史只记真成功的，失败件下次可重下
            const failedSet = new Set(Array.isArray(r.failedNames) ? r.failedNames : []);
            const okTasks = vol.filter((t) => !failedSet.has(t.zipName));
            run.doneN += okTasks.length;
            run.failN += total - okTasks.length;
            const recs = okTasks.map((t) => ({ u: t.m.u, f: outBase + '!' + t.zipName, h: t.tw.h, id: t.tw.id, t: t.m.t, ts: t.tw.ts }));
            saveHistory(recs);
          } else if (!r.stopped) run.failN += total;
          volI++;
          nextVol();
        });
      };
      nextVol();
    } else {
      engine.busy = true;
      engine.queue = tasks.slice();
      engine.onItem = (item, st) => {
        if (st === 'ok') run.doneN++; else if (st === 'skip') run.skipN++; else run.failN++;
        stat();
      };
      engine.onDone = () => { engine.busy = false; finishBatch(o, tasks.length); };
      pump();
    }
  }

  function finishBatch(o, total) {
    if (engine.stopped) {
      run.phase = t('已停止'); stat();
      if (!o.zip) saveHistory(engine.results.filter((r) => r.ok).map((r) => r.rec));
      toast(t('已停止') + '：' + run.doneN + '/' + total);
      setTimeout(() => { run.phase = ''; if (panel) stat(); }, 4000);
      return;
    }
    run.phase = t('完成');
    stat();
    // 历史落库（zip 已逐卷落过）
    if (!o.zip) {
      const recs = engine.results.filter((r) => r.ok).map((r) => r.rec);
      saveHistory(recs);
    }
    // CSV 数据表格
    if (o.csv) {
      exportCsv(Array.from((run.batchPool || run.pool).values())); // 用启动时快照，防串批
    }
    toast(t('备份完成：') + total + t(' 个文件') + (run.skipN ? t('（跳过 ') + run.skipN + '）' : '') + (run.failN ? t('，失败 ') + run.failN : ''));
    setTimeout(() => { run.phase = ''; if (panel) stat(); }, 4000);
  }

  function stopBatch() {
    run.on = false;
    clearTimeout(run.timer);
    engine.stopped = true;
    engine.queue = [];
    run.phase = t('已停止');
    stat();
    toast(t('已停止'));
  }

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

  // 设置页驱动入口：start / stop / status。status 只读当前计数，不滚动。
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg || msg.type !== 'xam_arc_collect') return;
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

  /* ---------- CSV 导出（字段对齐原扩展 xlsxExport*）---------- */

  function csvCell(s) {
    let v = String(s == null ? '' : s);
    // 公式注入防护：推文/昵称以 = + - @ 开头时表格软件可能当公式执行，前缀单引号中和（纯数字除外）
    if (/^[\s]*[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v.trim())) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }

  // v1.9.97：原创归档导出已移到设置页（后台）执行；本脚本只负责滚动截获与落库。
  // post-export.js 仍保留在 content script 供后台无关路径复用；导出函数在 options.js。

  function exportCsv(tweets) {
    const header = [t('推文ID'), t('推文链接'), t('用户名'), t('用户昵称'), t('用户ID'), t('推文内容'), t('发布时间'),
      t('点赞数'), t('转发数'), t('评论数'), t('浏览量'), t('书签数'), t('媒体类型'), t('媒体数量'), t('媒体链接'),
      t('是否敏感内容'), t('语言'), t('话题标签'), t('提及用户')];
    const rows = [header];
    tweets.sort((a, b) => b.ts - a.ts).forEach((tw) => {
      const c = tw.counts || {};
      const tags = [];
      const mens = [];
      // 从正文提取话题与提及（接口 entities 不在缓存里，正文兜底）
      (tw.txt || '').replace(/#([\w\u4e00-\u9fa5]+)/g, (all, t) => { tags.push(t); return all; });
      (tw.txt || '').replace(/@([A-Za-z0-9_]{1,15})/g, (all, t) => { mens.push(t); return all; });
      rows.push([
        tw.id,
        'https://x.com/' + tw.h + '/status/' + tw.id,
        tw.h, tw.n, tw.uid,
        tw.txt, (Number(tw.ts) > 0 && Number(tw.ts) <= 8640000000000000 ? new Date(tw.ts).toISOString() : ''),
        c.like != null ? c.like : '', c.rt != null ? c.rt : '', c.rep != null ? c.rep : '',
        c.view != null ? c.view : '', c.bm != null ? c.bm : '',
        tw.media ? Array.from(new Set(tw.media.map((m) => m.t === 'gif' ? t('视频') : m.t === 'video' ? t('视频') : t('图片')))).join('/') : '',
        tw.media ? tw.media.length : 0,
        tw.media ? tw.media.map((m) => m.u).join(' ') : '',
        tw.sens ? t('是') : t('否'),
        tw.lang, tags.join(' '), mens.join(' ')
      ]);
    });
    const csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xam-tweets-' + run.opts.h + '-' + fmtDate(Date.now()) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 5000);
  }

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

  /* ---------- 扫描循环 ---------- */

  let sched = false;
  let lastScrollAt = 0;
  window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { capture: true, passive: true });

  function scan(dirty) {
    sched = false;
    // 顶部保护区（由 content.js 在「返回顶部」跳转后置位）：停在顶部期间不写任何 DOM，
    // 否则会打断 X 虚拟列表的位置校正，出现「下拉一点被弹回顶部」
    try {
      const se = document.scrollingElement;
      if (window.__XAM_TOPGUARD && se && se.scrollTop < 160) { scheduleScan(600); return; }
    } catch (e) {}
    const arts = dirty ? Array.from(dirty).filter((a)=>a&&a.isConnected) : document.querySelectorAll('article[data-testid="tweet"], article[role="article"]');
    for (let i = 0; i < arts.length; i++) decorate(arts[i]);
    if (!dirty || !dirty.size) revealNsfw();
  }

  function scheduleScan(dirty) {
    if (window.XAM && window.XAM.scanTask) { window.XAM.scanTask('backup', scan, 300, dirty === undefined ? null : dirty, () => (Date.now() - lastScrollAt < 400 ? 400 - (Date.now() - lastScrollAt) : 0)); return; }
    if (sched) return;
    sched = true;
    // 节流：原来每帧都扫，X 的时间线（视频进度、计数刷新）会持续触发，
    // 全量扫描 + 写入会和 X 自身渲染叠加成高频重排（抖动）。
    // 滚动期间整体让路：不与 X 的虚拟列表抢主线程，否则会出现「滚不动」
    setTimeout(() => {
      if (Date.now() - lastScrollAt < 400) { sched = false; scheduleScan(); return; }
      requestAnimationFrame(scan);
    }, 300);
  }

  // 忽略我们自己插入的节点引起的变更，避免扫描自激
  const bkObsCb = (muts) => {
    for (let i = 0; i < muts.length; i++) {
      const t = muts[i].target;
      if (t && t.nodeType === 1 && t.closest && t.closest('.xam-bk-btn, .xam-bk-fab, #xam-bk-panel')) continue;
      scheduleScan(window.XAM && window.XAM.dirtyArticles ? window.XAM.dirtyArticles(muts) : null);
      return;
    }
  };
  if (window.XAM && window.XAM.observeMutations) window.XAM.observeMutations(bkObsCb);
  else new MutationObserver(bkObsCb).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- 设置热更新 + hash 自动启动 ---------- */

  // 开关显隐统一入口：初值回填与热更新都走这里。此前 getSettings 只回填 S 不应用显隐，
  // 而 buildUI 已按默认值（bkFab=true）同步建好悬浮球，关掉开关刷新页面仍显示。
  function applyBkSettingsUi() {
    if (S.bkFab === false) {
      if (fab) fab.style.display = 'none';
      if (panel) panel.style.display = 'none';
    } else {
      if (!fab && document.body) buildUI(); // 初次双关未建 UI 时，热开启也要能出现
      if (fab) fab.style.display = 'block';
    }
    if (S.bkBtn === false) document.querySelectorAll('.xam-bk-btn').forEach((b) => b.remove());
  }
  if (window.XAM && window.XAM.settings) {
    window.XAM.settings.getSettings((s) => { S = s; applyBkSettingsUi(); });
    window.XAM.settings.onSettings((s) => {
      S = s;
      applyBkSettingsUi();
      if (S.bkBtn === false) scheduleScan();
    });
  }

  function autoStartFromHash() {
    const m = /xam_bk=1/.test(location.hash) ? new URLSearchParams(location.hash.slice(1)) : null;
    if (!m) return false;
    setTimeout(() => {
      buildUI();
      panel.style.display = 'block';
      $('bkH').value = m.get('h') || '';
      if (m.get('n')) $('bkN').value = m.get('n');
      if (m.get('like')) $('bkLike').value = m.get('like');
      if (m.get('view')) $('bkView').value = m.get('view');
      if (m.get('rt')) $('bkRt').value = m.get('rt');
      if (m.get('kw')) $('bkKw').value = m.get('kw');
      if (m.get('img')) $('bkImg').checked = m.get('img') === '1';
      if (m.get('vid')) $('bkVid').checked = m.get('vid') === '1';
      if (m.get('zip')) $('bkZip').checked = m.get('zip') === '1';
      if (m.get('csv')) $('bkCsv').checked = m.get('csv') !== '0';
      history.replaceState(null, '', location.pathname + location.search);
      setTimeout(startBatch, 2000);   // 等搜索页首批数据
    }, 800);
    return true;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { if (S.bkFab !== false || S.bkBtn !== false) buildUI(); autoStartFromHash(); });
  } else {
    if (S.bkFab !== false || S.bkBtn !== false) buildUI();
    autoStartFromHash();
  }
})();
