/* X助手 —— 关系手帐（v1.9.70 重写）
 *
 * 完全独立于时间线：只有用户点「开始检测」才经 MAIN world 主动拉取
 * 「我关注的人 Following」+「关注我的人 Followers」两份列表，一次扫描直接分类。
 * 不做「首次建基线、隔几天再测」——打开即有结果。
 * 数据全部保存在浏览器本地（xam_mutual_v1），不上传。
 *
 * 分类口径：
 *  · 互相关注     = 我关注列表里 followedBy===true
 *  · 对方未回关我 = 我关注列表里 followedBy===false（截图「对方未回关我」）
 *  · 我未回关对方 = 关注我的人里，不在我关注列表（截图「我未回关对方」）
 *  · 曾互关现已取关 = 以前互关过、这次不互关（靠历史快照 everMutual）
 *  · 特别关注     = 本地手动标记（X 未在公开响应给出该字段，不猜）
 *  · 账号受限 / 关注数0 单列提示，不算真取关
 */
(() => {
  'use strict';
  if (window.__xamMutual) return;
  window.__xamMutual = true;
  window.XAM = window.XAM || {};

  const REQ = '__XAM_MUTUAL_REQ__';
  const RES = '__XAM_MUTUAL_RES__';
  const PAGE = 100;
  const BULK_GAP_MS = 3500;
  const BULK_MAX_FAIL = 3;

  let S = (window.XAM.settings && window.XAM.settings.DEFAULTS) || {};
  let enabled = false;
  let ST = null;
  let scanning = false, scanStop = false;
  let bulking = false, bulkStop = false;
  let curTab = 'all', curPeriod = 7, curVerify = { blue: false, other: false, none: false }, protect48 = false;
  let curQuery = '', curPage = 0, selected = new Set();
  let host = null, reqSeq = 0;
  const pendingUnfollow = new Map();

  /* ============ 纯逻辑真源（可被测试 vm 切片加载） ============ */
  /* PURE:BEGIN */
  const DAY = 86400000;
  const RESTRICTED = ['fake_account', 'timeout', 'suspended'];
  function accountState(u) {
    if (!u) return 'unknown';
    if (RESTRICTED.indexOf(u.interstitial) >= 0) return 'restricted';
    if (u.followingCount === 0) return 'cleared';
    return 'real';
  }
  function isRealUnfollow(u) { return accountState(u) === 'real'; }

  function indexUsers(list) {
    const out = {};
    for (let i = 0; i < (list || []).length; i++) {
      const u = list[i];
      if (u && u.id) out[String(u.id)] = u;
    }
    return out;
  }

  // 一次扫描直接分成 6 类。following=我关注的人（带 followedBy），followers=关注我的人，
  // everMutual={id:ts} 以前互关过的时间，stars={id:1} 本地特别关注标记。
  function classify(following, followers, everMutual, stars) {
    const fol = indexUsers(following), fan = indexUsers(followers);
    const out = { all: [], mutual: [], notback: [], idont: [], ever: [], star: [] };
    const seen = {};
    for (const id in fol) {
      if (!Object.prototype.hasOwnProperty.call(fol, id)) continue;
      const u = Object.assign({}, fol[id], { id, side: 'following' });
      seen[id] = 1;
      out.all.push(u);
      if (u.followedBy === true) out.mutual.push(u);
      else if (u.followedBy === false) out.notback.push(u);   // 明确未回关才算；null(读不到)不猜
      if (everMutual && everMutual[id] && u.followedBy === false) out.ever.push(u);
      if (stars && stars[id]) out.star.push(u);
    }
    for (const id in fan) {
      if (!Object.prototype.hasOwnProperty.call(fan, id)) continue;
      const u = Object.assign({}, fan[id], { id, side: 'follower' });
      if (!seen[id]) out.all.push(u);
      if (!fol[id]) out.idont.push(u);                // TA 关注我，我没关注 TA
      if (stars && stars[id]) {
        const hit = out.star.some((x) => x.id === id);
        if (!hit) out.star.push(u);
      }
    }
    return out;
  }

  // 查询时段：days<=0 表示全部；自定义由 UI 传入具体天数
  function filterPeriod(list, days, now) {
    const d = Number(days);
    if (!isFinite(d) || d <= 0) return list.slice();
    const since = (now || Date.now()) - d * DAY;
    return list.filter((u) => (u.detectedAt || u.firstSeen || 0) >= since);
  }

  // 认证筛选：三项可多选（取并集）；三项都没勾 = 不过滤。protect48 排除 48h 内新出现的。
  function filterVerify(list, opts, now) {
    const o = opts || {};
    const t = now || Date.now();
    let wantAll = !o.blue && !o.other && !o.none;
    return list.filter((u) => {
      if (o.protect48 && (u.detectedAt || u.firstSeen || 0) > t - 2 * DAY) return false;
      if (wantAll) return true;
      const blue = !!u.blue, verified = !!u.verified;
      if (o.blue && blue) return true;
      if (o.other && verified && !blue) return true;
      if (o.none && !blue && !verified) return true;
      return false;
    });
  }

  function filterSort(list, query, ignored) {
    const q = String(query || '').trim().toLowerCase();
    const ig = ignored || {};
    let out = list.filter((u) => u && u.id && !ig[u.id]);
    if (q) out = out.filter((u) =>
      String(u.handle || '').toLowerCase().indexOf(q) >= 0 ||
      String(u.name || '').toLowerCase().indexOf(q) >= 0);
    out.sort((a, b) => (b.detectedAt || b.firstSeen || 0) - (a.detectedAt || a.firstSeen || 0));
    return out;
  }

  function paginate(list, page, size) {
    const n = Math.max(1, parseInt(size, 10) || PAGE);
    const total = Math.ceil(list.length / n) || 1;
    const p = Math.min(Math.max(0, parseInt(page, 10) || 0), total - 1);
    return { rows: list.slice(p * n, p * n + n), page: p, total: total };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }
  /* PURE:END */
  window.XAM.MutualCore = { accountState, isRealUnfollow, classify, filterPeriod, filterVerify, filterSort, paginate, esc, indexUsers, RESTRICTED };

  /* ============ 存储（走 background 串行） ============ */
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
  function blankState() {
    return { following: {}, followers: {}, seen: {}, everMutual: {}, stars: {}, ignored: {},
      unfollowers: {}, history: [], lastScanAt: 0, lastCount: 0, complete: false };
  }
  async function loadState() {
    const r = await sendBG({ type: 'xam_mutual_get' });
    const d = (r && r.data) || {};
    ST = Object.assign(blankState(), d);
    // 归一：带空对象默认值的字段，防止老数据缺字段
    ['following', 'followers', 'seen', 'everMutual', 'stars', 'ignored', 'unfollowers'].forEach((k) => {
      if (!ST[k] || typeof ST[k] !== 'object') ST[k] = {};
    });
    return ST;
  }
  function saveState() {
    if (!ST) return Promise.resolve();
    ST.savedAt = Date.now();
    return sendBG({ type: 'xam_mutual_set', data: ST });
  }

  /* ============ MAIN world 桥 ============ */
  const post = (data) => { try { window.postMessage(Object.assign({ source: REQ }, data), '*'); } catch (e) {} };
  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== RES) return;
    if (d.type === 'progress') { setStatus(d.note || '检测中…', d.count); if (host && host.style.display !== 'none') render(); return; }
    if (d.type === 'scanDone') onScanDone(d);
    else if (d.type === 'unfollowResult') onUnfollowResult(d);
  });

  function selfHandle() {
    const manual = (S.selfHandle || '').trim();
    if (manual) return manual.replace(/^@/, '');
    const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (a) {
      const h = (a.getAttribute('href') || '').replace(/^\//, '').split(/[/?]/)[0];
      if (h) return h;
    }
    const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (btn) {
      const span = btn.querySelector('span');
      const t = span ? (span.textContent || '').trim() : '';
      if (t.charAt(0) === '@') return t.slice(1);
    }
    return '';
  }

  async function onScanDone(d) {
    scanning = false;
    if (d.error) { setStatus(d.error); render(); return; }
    const fol = d.following || [], fan = d.followers || [];
    if (!fol.length && !fan.length) { setStatus(d.err || '没读到数据，请确认 X 已登录并刷新页面后重试'); render(); return; }
    await loadState();
    const now = Date.now();
    // 打时间戳：首次见到记 firstSeen，关系状态变更记 detectedAt
    function stamp(list) {
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!ST.seen[u.id]) ST.seen[u.id] = now;
        u.firstSeen = ST.seen[u.id];
        u.detectedAt = now;
      }
    }
    stamp(fol); stamp(fan);
    // 刷新「曾经互关」快照：这次互关的记录下来
    for (let i = 0; i < fol.length; i++) {
      if (fol[i].followedBy === true) ST.everMutual[fol[i].id] = ST.everMutual[fol[i].id] || now;
    }
    ST.following = indexUsers(fol);
    ST.followers = indexUsers(fan);
    ST.lastCount = fol.length + fan.length;
    ST.lastScanAt = now;
    ST.complete = !!d.complete;
    ST.history.unshift({ ts: now, following: fol.length, followers: fan.length });
    ST.history = ST.history.slice(0, 30);
    await saveState();
    const c = classify(fol, fan, ST.everMutual, ST.stars);
    setStatus('检测完成：关注 ' + fol.length + ' · 粉丝 ' + fan.length +
      ' · 互关 ' + c.mutual.length + ' · 未回关我 ' + c.notback.length +
      (d.aborted || !d.complete ? '（部分检测）' : ''));
    curTab = 'all'; curPage = 0; selected.clear();
    render();
  }

  function startScan() {
    if (scanning) return;
    scanning = true; scanStop = false;
    setStatus('准备检测…');
    post({ type: 'scan', selfHandle: selfHandle() });
    render();
  }
  function stopScan() { if (!scanning) return; scanStop = true; post({ type: 'stopScan' }); setStatus('正在停止…'); render(); }

  /* ============ 批量取关（写操作） ============ */
  function onUnfollowResult(d) {
    const cb = pendingUnfollow.get(d.reqId);
    if (cb) { pendingUnfollow.delete(d.reqId); cb(d); }
  }
  function unfollowOne(id) {
    return new Promise((resolve) => {
      const reqId = 'u' + (++reqSeq);
      pendingUnfollow.set(reqId, resolve);
      post({ type: 'unfollow', id, reqId });
      setTimeout(() => {
        if (pendingUnfollow.has(reqId)) { pendingUnfollow.delete(reqId); resolve({ ok: false, error: '响应超时' }); }
      }, 15000);
    });
  }
  async function runBulk() {
    if (bulking) return;
    const ids = Array.from(selected);
    if (!ids.length) { setStatus('请先勾选要取关的账号'); return; }
    const names = ids.slice(0, 5).map((id) => {
      const u = ST.following[id] || ST.followers[id];
      return '@' + ((u && u.handle) || id);
    }).join('、');
    const msg = '确定取关选中的 ' + ids.length + ' 个账号？\n' + names + (ids.length > 5 ? ' 等' : '') +
      '\n\n每个之间间隔约 ' + (BULK_GAP_MS / 1000) + ' 秒，过程中点「停止取关」可随时中止。\n这是会修改你关注关系的写操作。';
    if (!window.confirm(msg)) return;
    bulking = true; bulkStop = false;
    let ok = 0, fail = 0, streak = 0;
    render();
    for (let i = 0; i < ids.length; i++) {
      if (bulkStop) break;
      setStatus('取关中 ' + (i + 1) + '/' + ids.length + '（成功 ' + ok + '，失败 ' + fail + '）');
      render();
      const r = await unfollowOne(ids[i]);
      if (r.ok) { ok++; streak = 0; delete ST.following[ids[i]]; delete ST.everMutual[ids[i]]; await saveState(); }
      else { fail++; streak++; }
      selected.delete(ids[i]);
      render();
      if (streak >= BULK_MAX_FAIL) { setStatus('连续失败 ' + streak + ' 次，已自动停止（多为限流或登录态失效）'); break; }
      if (i < ids.length - 1 && !bulkStop) await new Promise((r2) => setTimeout(r2, BULK_GAP_MS));
    }
    bulking = false; bulkStop = false;
    setStatus('取关结束：成功 ' + ok + '，失败 ' + fail);
    render();
  }
  function stopBulk() { if (!bulking) return; bulkStop = true; setStatus('正在停止取关…'); render(); }
  function unfollowSingle(id) {
    if (!window.confirm('确定取关 @' + id + '？这是写操作。')) return;
    (async () => {
      setStatus('取关中…');
      const r = await unfollowOne(id);
      if (r.ok) { delete ST.following[id]; await saveState(); setStatus('已取关'); }
      else setStatus('取关失败：' + (r.error || '未知错误'));
      selected.delete(id); render();
    })();
  }
  function ignoreUser(id) {
    if (!ST) return;
    ST.ignored[id] = 1; selected.delete(id);
    saveState().then(render);
  }
  function toggleStar(id) {
    if (!ST) return;
    if (ST.stars[id]) delete ST.stars[id]; else ST.stars[id] = 1;
    saveState().then(render);
  }

  /* ============ UI ============ */
  const CSS = [
    '.xam-mut{position:fixed;z-index:2147483000;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;color:#0f1419;}',
    '.xam-mut.dark{color:#e7e9ea;}',
    '.xam-mut .bd{width:min(880px,94vw);max-height:84vh;overflow:auto;background:#fff;color:#0f1419;border:1px solid #eff3f4;border-radius:14px;box-shadow:0 8px 40px rgba(0,0,0,.28);}',
    '.xam-mut.dark .bd{background:#15202b;color:#e7e9ea;border-color:#38444d;}',
    '.xam-mut .hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #eff3f4;position:sticky;top:0;background:#fff;z-index:2;}',
    '.xam-mut.dark .hd{background:#15202b;border-color:#38444d;}',
    '.xam-mut .hd b{font-size:17px;}',
    '.xam-mut .hd .sp{flex:1;}',
    '.xam-mut .badge{font-size:11px;padding:2px 8px;border-radius:9999px;background:#eff3f4;color:#536471;}',
    '.xam-mut.dark .badge{background:#273340;color:#8b98a5;}',
    '.xam-mut button{font:inherit;cursor:pointer;border:1px solid #cfd9de;background:transparent;color:inherit;border-radius:9999px;padding:5px 12px;}',
    '.xam-mut button:hover{background:rgba(15,20,25,.06);}',
    '.xam-mut.dark button:hover{background:rgba(255,255,255,.08);}',
    '.xam-mut button.pri{background:#1d9bf0;border-color:#1d9bf0;color:#fff;font-weight:700;}',
    '.xam-mut button.danger{background:#f4212e;border-color:#f4212e;color:#fff;font-weight:700;}',
    '.xam-mut button:disabled{opacity:.45;cursor:not-allowed;}',
    '.xam-mut .tabs{display:flex;gap:6px;flex-wrap:wrap;padding:12px 16px 0;}',
    '.xam-mut .tabs button.on{background:rgba(29,155,240,.14);border-color:#1d9bf0;color:#1d9bf0;font-weight:700;}',
    '.xam-mut .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 16px;}',
    '.xam-mut .bar .lbl{color:#536471;font-size:12px;}',
    '.xam-mut.dark .bar .lbl{color:#71767b;}',
    '.xam-mut input[type=text]{font:inherit;padding:6px 10px;border:1px solid #cfd9de;border-radius:8px;background:transparent;color:inherit;min-width:180px;}',
    '.xam-mut input[type=checkbox]{accent-color:#1d9bf0;}',
    '.xam-mut .filters{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:0 16px 8px;font-size:12px;}',
    '.xam-mut .filters label{display:inline-flex;align-items:center;gap:4px;cursor:pointer;}',
    '.xam-mut .stat{padding:6px 16px;color:#536471;font-size:12px;}',
    '.xam-mut.dark .stat{color:#71767b;}',
    '.xam-mut .selbar{display:flex;align-items:center;gap:10px;margin:0 16px 8px;padding:8px 12px;border-radius:10px;background:#eff3f4;font-size:12px;}',
    '.xam-mut.dark .selbar{background:#1e2732;}',
    '.xam-mut .row{display:flex;align-items:center;gap:10px;padding:8px 16px;border-top:1px solid #f7f9f9;}',
    '.xam-mut.dark .row{border-color:#273340;}',
    '.xam-mut .row:hover{background:rgba(15,20,25,.03);}',
    '.xam-mut.dark .row:hover{background:rgba(255,255,255,.04);}',
    '.xam-mut .row img{width:38px;height:38px;border-radius:50%;object-fit:cover;background:#eff3f4;flex:0 0 auto;}',
    '.xam-mut .row .who{flex:1;min-width:0;}',
    '.xam-mut .row .who b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '.xam-mut .row .who span{color:#536471;font-size:12px;}',
    '.xam-mut.dark .row .who span{color:#71767b;}',
    '.xam-mut .tag{font-size:11px;border-radius:9999px;padding:2px 8px;border:1px solid #cfd9de;white-space:nowrap;}',
    '.xam-mut .tag.real{border-color:#f4212e;color:#f4212e;}',
    '.xam-mut .tag.warn{border-color:#ffd400;color:#a06a00;}',
    '.xam-mut .tag.star{border-color:#ffd400;color:#b8860b;}',
    '.xam-mut .empty{padding:40px 16px;text-align:center;color:#536471;}',
    '.xam-mut.dark .empty{color:#71767b;}',
    '.xam-mut .pg{display:flex;gap:8px;align-items:center;justify-content:center;padding:12px;}',
    '.xam-mut .fab{position:fixed;right:18px;bottom:86px;z-index:2147482999;width:46px;height:46px;border-radius:50%;background:#1d9bf0;color:#fff;border:0;font-size:11px;font-weight:700;box-shadow:0 4px 16px rgba(0,0,0,.3);}',
    '.xam-mut .tip{padding:6px 16px;color:#536471;font-size:11px;}'
  ].join('');

  function injectCss() {
    if (document.getElementById('xam-mut-css')) return;
    const st = document.createElement('style');
    st.id = 'xam-mut-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ||
      (document.documentElement.style && document.documentElement.style.colorScheme === 'dark');
  }
  function ensureFab() {
    let fab = document.getElementById('xam-mut-fab');
    if (!enabled) { if (fab) fab.remove(); return; }
    if (!fab) {
      fab = document.createElement('button');
      fab.id = 'xam-mut-fab'; fab.className = 'xam-mut fab'; fab.textContent = '关系';
      fab.title = '关系手帐'; fab.setAttribute('aria-label', '打开关系手帐');
      fab.addEventListener('click', toggle);
      document.body.appendChild(fab);
    }
  }
  function toggle() { if (host && host.style.display !== 'none') close(); else open(); }
  function close() { if (host) host.style.display = 'none'; }
  function open() {
    injectCss(); ensureFab();
    if (!host) {
      host = document.createElement('div');
      host.className = 'xam-mut'; host.id = 'xam-mut-panel';
      document.body.appendChild(host);
    }
    host.style.display = '';
    host.classList.toggle('dark', isDark());
    if (!ST) loadState().then(render); else render();
  }

  const TAB_LABELS = [
    ['all', '全部'], ['mutual', '互相关注'], ['notback', '对方未回关我'],
    ['idont', '我未回关对方'], ['ever', '曾互关，现已取关我'], ['star', '特别关注']
  ];
  function statusText() {
    if (host && host._status) return host._status;
    return (ST && ST.lastScanAt) ? '上次检测：' + new Date(ST.lastScanAt).toLocaleString() : '尚未检测';
  }
  function setStatus(t, count) {
    if (host) host._status = t + (typeof count === 'number' ? '（已读 ' + count + '）' : '');
  }
  function tagFor(u, tab) {
    if (tab === 'star') return '<span class="tag star">★ 特别</span>';
    if (tab === 'idont') return '<span class="tag">未回关对方</span>';
    if (tab === 'ever') {
      const st = accountState(u);
      if (st === 'restricted') return '<span class="tag warn">账号受限</span>';
      if (st === 'cleared') return '<span class="tag warn">关注数0</span>';
      return '<span class="tag real">已取关我</span>';
    }
    if (tab === 'notback') {
      const st = accountState(u);
      if (st === 'restricted') return '<span class="tag warn">账号受限</span>';
      if (st === 'cleared') return '<span class="tag warn">关注数0</span>';
      return '<span class="tag real">未回关</span>';
    }
    if (u.blue) return '<span class="tag star">蓝V</span>';
    if (u.verified) return '<span class="tag">认证</span>';
    return '<span class="tag">互关</span>';
  }

  function render() {
    if (!host || host.style.display === 'none') return;
    host.classList.toggle('dark', isDark());
    const fol = ST ? Object.keys(ST.following).map((id) => ST.following[id]) : [];
    const fan = ST ? Object.keys(ST.followers).map((id) => ST.followers[id]) : [];
    const cls = classify(fol, fan, ST && ST.everMutual, ST && ST.stars);
    let list = cls[curTab] || cls.all;
    list = filterPeriod(list, curPeriod, Date.now());
    list = filterVerify(list, Object.assign({}, curVerify, { protect48: protect48 }), Date.now());
    list = filterSort(list, curQuery, {});
    const pg = paginate(list, curPage, PAGE); curPage = pg.page;
    const totalAccounts = ST ? Object.keys(ST.following).length + Object.keys(ST.followers).length : 0;

    let html = '<div class="bd">' +
      '<div class="hd"><b>关系手帐</b>' +
      '<span class="badge">' + (ST && ST.lastScanAt ? (ST.complete ? '完整检测' : '部分检测') : '未检测') + '</span>' +
      '<span class="sp"></span>' +
      (scanning ? '<button id="mStop">停止检测</button>' : '<button class="pri" id="mScan"' + (enabled ? '' : ' disabled') + '>开始检测</button>') +
      '<button id="mReload" title="重新读取本地数据">刷新</button>' +
      '<button id="mClose" aria-label="关闭">✕</button></div>' +

      '<div class="tabs">' + TAB_LABELS.map(([k, label]) =>
        '<button data-tab="' + k + '" class="' + (curTab === k ? 'on' : '') + '">' + esc(label) + ' ' + (cls[k] || []).length + '</button>').join('') + '</div>' +

      '<div class="bar">' +
      '<span class="lbl">查询时段</span>' +
      [['1', '1天'], ['3', '3天'], ['7', '7天'], ['0', '全部'], ['custom', '自定义']].map(([v, l]) =>
        '<button data-period="' + v + '" class="' + (String(curPeriod) === v ? 'on' : '') + '">' + l + '</button>').join('') +
      (curPeriod === 'custom' ? '<input type="text" id="mCustomDays" placeholder="天数" style="min-width:70px;width:70px">' : '') +
      '<span class="sp" style="flex:1"></span>' +
      '<input type="text" id="mQ" placeholder="搜索 @用户名 / 昵称" value="' + esc(curQuery) + '">' +
      '</div>' +

      '<div class="filters">' +
      '<label><input type="checkbox" id="fBlue"' + (curVerify.blue ? ' checked' : '') + '> 只看蓝 V</label>' +
      '<label><input type="checkbox" id="fOther"' + (curVerify.other ? ' checked' : '') + '> 只看其他认证</label>' +
      '<label><input type="checkbox" id="fNone"' + (curVerify.none ? ' checked' : '') + '> 只看未认证</label>' +
      '<label><input type="checkbox" id="f48"' + (protect48 ? ' checked' : '') + '> 保护近 48 小时记录</label>' +
      '</div>' +

      '<div class="stat">' + totalAccounts + ' 个账号 · ' + esc(statusText()) +
      (!enabled ? ' · <b>功能未开启：请在设置页打开「关系手帐」</b>' : '') + '</div>' +
      '<div class="selbar"><span>已选 ' + selected.size + ' 人</span><span class="sp" style="flex:1"></span>' +
      (bulking ? '<button class="danger" id="mBulkStop">停止取关</button>' :
        '<button class="danger" id="mBulk"' + (selected.size ? '' : ' disabled') + '>取关选中 ' + selected.size + '</button>') +
      '</div>';

    if (!pg.rows.length) {
      html += '<div class="empty">' + (ST && ST.lastScanAt ? '这个筛选下没有数据' : '点「开始检测」即可列出全部关系') + '</div>';
    } else {
      for (let i = 0; i < pg.rows.length; i++) {
        const u = pg.rows[i];
        const canBulk = curTab === 'notback' || curTab === 'ever' || curTab === 'idont';
        html += '<div class="row">' +
          (canBulk ? '<input type="checkbox" data-sel="' + esc(u.id) + '"' + (selected.has(u.id) ? ' checked' : '') + '>' : '') +
          (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="">' : '') +
          '<div class="who"><b>@' + esc(u.handle || u.id) + '</b><span>' + esc(u.name || '') +
          (u.followers != null ? ' · 粉丝 ' + u.followers : '') + '</span></div>' +
          tagFor(u, curTab) +
          '<button data-star="' + esc(u.id) + '">' + (ST && ST.stars[u.id] ? '☆' : '★') + '</button>' +
          (canBulk ? '<button data-ignore="' + esc(u.id) + '">忽略</button>' : '') +
          '</div>';
      }
      html += '<div class="pg"><button data-pg="prev"' + (pg.page <= 0 ? ' disabled' : '') + '>上一页</button>' +
        '<span>' + (pg.page + 1) + ' / ' + pg.total + '</span>' +
        '<button data-pg="next"' + (pg.page >= pg.total - 1 ? ' disabled' : '') + '>下一页</button></div>';
    }
    html += '<div class="tip">关系数据来自你主动检测时 X 返回的关注/粉丝信息，仅存本地；批量取关为写操作，默认限速并可随时停止。</div>';
    html += '</div>';
    host.innerHTML = html;
    bindRender();
  }

  function bindRender() {
    const q = (s) => host.querySelector(s);
    const qa = (s) => Array.prototype.slice.call(host.querySelectorAll(s));
    qa('[data-tab]').forEach((b) => b.addEventListener('click', () => {
      curTab = b.dataset.tab; curPage = 0; selected.clear(); render();
    }));
    qa('[data-period]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.period === 'custom') {
        curPeriod = 'custom'; curPage = 0; render();
        const inp = host.querySelector('#mCustomDays');
        if (inp) inp.focus();
      } else { curPeriod = parseInt(b.dataset.period, 10); curPage = 0; render(); }
    }));
    const cd = q('#mCustomDays');
    if (cd) cd.addEventListener('change', () => {
      const n = parseInt(cd.value, 10);
      if (n > 0) { curPeriod = n; curPage = 0; render(); }
    });
    [['#fBlue', 'blue'], ['#fOther', 'other'], ['#fNone', 'none']].forEach(([sel, key]) => {
      const el = q(sel);
      if (el) el.addEventListener('change', () => { curVerify[key] = el.checked; curPage = 0; render(); });
    });
    const f48 = q('#f48');
    if (f48) f48.addEventListener('change', () => { protect48 = f48.checked; curPage = 0; render(); });
    qa('[data-sel]').forEach((c) => c.addEventListener('change', () => {
      if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
      render();
    }));
    qa('[data-star]').forEach((b) => b.addEventListener('click', () => toggleStar(b.dataset.star)));
    qa('[data-ignore]').forEach((b) => b.addEventListener('click', () => ignoreUser(b.dataset.ignore)));
    qa('[data-pg]').forEach((b) => b.addEventListener('click', () => {
      curPage += b.dataset.pg === 'next' ? 1 : -1; selected.clear(); render();
    }));
    const search = q('#mQ');
    if (search) {
      let tm = null;
      search.addEventListener('input', () => {
        clearTimeout(tm);
        const v = search.value;
        tm = setTimeout(() => {
          curQuery = v; curPage = 0; render();
          const s2 = host.querySelector('#mQ');
          if (s2) { s2.focus(); try { s2.setSelectionRange(v.length, v.length); } catch (e) {} }
        }, 220);
      });
    }
    const scan = q('#mScan'); if (scan) scan.addEventListener('click', startScan);
    const stop = q('#mStop'); if (stop) stop.addEventListener('click', stopScan);
    const bulk = q('#mBulk'); if (bulk) bulk.addEventListener('click', runBulk);
    const bulkStop = q('#mBulkStop'); if (bulkStop) bulk.addEventListener('click', stopBulk);
    const reload = q('#mReload'); if (reload) reload.addEventListener('click', () => loadState().then(render));
    const x = q('#mClose'); if (x) x.addEventListener('click', close);
  }

  /* ============ 设置接线 ============ */
  function applySettings(s) {
    if (s) S = s;
    const on = S.mutualTracker === true;
    if (on !== enabled) {
      enabled = on;
      ensureFab();
      if (!enabled) close();
    }
  }
  const api = {
    open: function () { loadState().then(() => { ensureFab(); open(); }); },
    refresh: function () { loadState().then(render); }
  };
  window.XAM.Mutual = api;

  if (window.XAM.settings && window.XAM.settings.getSettings) {
    window.XAM.settings.getSettings((s) => applySettings(s));
    window.XAM.settings.onSettings((s) => applySettings(s));
  }
  document.addEventListener('DOMContentLoaded', ensureFab, { once: true });
  if (document.body) ensureFab();

  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg && msg.type === 'xam_mutual_open') {
        loadState().then(() => { open(); });
        if (reply) reply({ ok: true });
      }
    });
  } catch (e) {}
})();
