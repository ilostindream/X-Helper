/* X助手 —— 关系手帐 / 互关检测 / 批量取关（v1.9.69）
 *
 * 与被动统计严格隔离：本模块默认关闭（设置 mutualTracker === true 才启用），
 * 且只有用户点「开始检测」才经 MAIN world 主动拉取自己的 Following 列表。
 * 数据全部保存在浏览器本地（xam_mutual_v1），不上传。
 *
 * 判定口径：
 *  · 基线 = 上次扫描时「我关注 + 对方也关注我」的账号集合（followed_by === true）
 *  · 取关了我 = 在基线里、本次仍在关注列表、但 followed_by === false 的账号
 *  · 账号状态：interstitial ∈ {fake_account,timeout,suspended} → 受限（不算真取关）；
 *    followingCount === 0 → 清空关注（不算真取关）；其余才算「真的取关」
 *  · 批量取关是写操作：二次确认 + 分批限速 + 随时停止 + 连续失败即停
 */
(() => {
  'use strict';
  if (window.__xamMutual) return;
  window.__xamMutual = true;
  window.XAM = window.XAM || {};

  const REQ = '__XAM_MUTUAL_REQ__';
  const RES = '__XAM_MUTUAL_RES__';
  const PAGE = 100;
  const BULK_GAP_MS = 3500;          // 批量取关每次间隔（错峰，降低风控）
  const BULK_MAX_FAIL = 3;           // 连续失败 N 次自动停止
  const BULK_CONFIRM_AT = 5;         // ≥N 人时二次确认文案更醒目

  let S = (window.XAM.settings && window.XAM.settings.DEFAULTS) || {};
  let enabled = false;
  let ST = null;                     // 本地存储的基线数据
  let scanning = false, scanStop = false;
  let bulking = false, bulkStop = false;
  let curTab = 'unf', curKind = 'real', curQuery = '', curPage = 0, selected = new Set();
  let host = null, reqSeq = 0;
  const pendingUnfollow = new Map();

  /* ============ 纯逻辑真源（可被测试 vm 切片加载） ============ */
  /* PURE:BEGIN */
  const RESTRICTED = ['fake_account', 'timeout', 'suspended'];
  function accountState(u) {
    if (!u) return 'unknown';
    if (RESTRICTED.indexOf(u.interstitial) >= 0) return 'restricted';
    if (u.followingCount === 0) return 'cleared';
    return 'real';
  }
  function isRealUnfollow(u) { return accountState(u) === 'real'; }

  // 由「上次基线 + 本次扫描到的关注列表」算出取关差集。
  // baseline: { [id]: 1 }（上次互关）；cur: 用户数组；endReached: 是否翻到底
  function diffScan(baseline, cur, endReached) {
    const base = baseline || {};
    const byId = {};
    for (let i = 0; i < (cur || []).length; i++) {
      const u = cur[i];
      if (u && u.id) byId[u.id] = u;
    }
    const unfollowers = {};
    for (const id in base) {
      if (!Object.prototype.hasOwnProperty.call(base, id)) continue;
      const u = byId[id];
      // 仅当「本次仍在关注列表、但对方不再关注我」才算取关；本次没读到的人不动（避免半途误判）
      if (u && u.followedBy === false) unfollowers[id] = u;
    }
    // 本次互关集合（跟随新结果滚动更新）
    const nextBase = {};
    for (let i = 0; i < (cur || []).length; i++) {
      const u = cur[i];
      if (u && u.id && u.followedBy === true) nextBase[u.id] = 1;
    }
    return {
      unfollowers,
      baseline: nextBase,
      following: byId,
      mutualCount: Object.keys(nextBase).length,
      followingCount: Object.keys(byId).length,
      complete: !!endReached
    };
  }

  // 合并历史检测到的取关记录：保留已记录的 detectedAt，更新字段；关注回来则删除。
  function mergeUnfollowers(prev, detected, cur, endReached) {
    const out = Object.assign({}, prev || {});
    for (const id in detected) {
      if (!Object.prototype.hasOwnProperty.call(detected, id)) continue;
      const u = detected[id];
      out[id] = Object.assign({}, out[id] || {}, u, {
        detectedAt: (out[id] && out[id].detectedAt) || Date.now()
      });
    }
    const byId = {};
    for (let i = 0; i < (cur || []).length; i++) if (cur[i] && cur[i].id) byId[cur[i].id] = cur[i];
    for (const id in out) {
      if (!Object.prototype.hasOwnProperty.call(out, id)) continue;
      const u = byId[id];
      if (u && u.followedBy === true) delete out[id];           // 又关注回来了
      else if (!u && endReached) delete out[id];               // 我已不再关注他（完整扫描才判）
    }
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function filterSort(list, tab, kind, query, ignored) {
    const q = String(query || '').trim().toLowerCase();
    const ig = ignored || {};
    let out = list.filter((u) => u && u.id && !ig[u.id]);
    if (tab === 'mutual') out = out.filter((u) => u.followedBy === true);
    else if (tab === 'nofb') out = out.filter((u) => u.followedBy === false);
    if (tab === 'unf' || tab === 'ever') {
      if (kind === 'real') out = out.filter(isRealUnfollow);
      else out = out.filter((u) => !isRealUnfollow(u));
    }
    if (q) out = out.filter((u) =>
      String(u.handle || '').toLowerCase().indexOf(q) >= 0 ||
      String(u.name || '').toLowerCase().indexOf(q) >= 0);
    out.sort((a, b) => (b.detectedAt || b.ts || 0) - (a.detectedAt || a.ts || 0));
    return out;
  }

  function paginate(list, page, size) {
    const n = Math.max(1, parseInt(size, 10) || PAGE);
    const total = Math.ceil(list.length / n) || 1;
    const p = Math.min(Math.max(0, parseInt(page, 10) || 0), total - 1);
    return { rows: list.slice(p * n, p * n + n), page: p, total: total };
  }
  /* PURE:END */
  window.XAM.MutualCore = { accountState, isRealUnfollow, diffScan, mergeUnfollowers, esc, filterSort, paginate, RESTRICTED };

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
    return { baseline: {}, following: {}, unfollowers: {}, ignored: {},
      history: [], lastScanAt: 0, lastCount: 0 };
  }
  async function loadState() {
    const r = await sendBG({ type: 'xam_mutual_get' });
    const d = (r && r.data) || {};
    ST = Object.assign(blankState(), d);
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
    const users = d.users || [];
    if (!users.length) { setStatus('没读到关注数据，请刷新页面后再试'); render(); return; }
    const mutualNow = users.filter((u) => u.followedBy === true).length;
    if (users.length >= 20 && mutualNow === 0) {
      setStatus('读到的关注里看不出谁关注了你，X 接口可能变更，本次结果未保存');
      render(); return;
    }
    await loadState();
    const diff = diffScan(ST.baseline, users, d.complete);
    ST.unfollowers = mergeUnfollowers(ST.unfollowers, diff.unfollowers, users, d.complete);
    ST.baseline = diff.baseline;
    ST.following = diff.following;
    ST.lastCount = users.length;
    ST.lastScanAt = Date.now();
    ST.history.unshift({ ts: ST.lastScanAt, count: users.length, mutual: diff.mutualCount });
    ST.history = ST.history.slice(0, 30);
    await saveState();
    const added = Object.keys(diff.unfollowers).filter((id) => isRealUnfollow(diff.unfollowers[id])).length;
    setStatus('检测完成：关注 ' + users.length + '（互关 ' + diff.mutualCount +
      '），新发现 ' + added + ' 人取关你' + (d.aborted ? '（已提前停止，可能不完整）' :
      (d.complete ? '' : '（未读到底，建议再扫一次）')));
    curTab = 'unf'; curKind = 'real'; curPage = 0; selected.clear();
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

  /* ============ 批量取关（写操作：限速 / 停止 / 失败即停） ============ */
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
    const ids = Array.from(selected).filter((id) => ST && ST.unfollowers[id]);
    if (!ids.length) { setStatus('请先勾选要取关的账号'); return; }
    const names = ids.slice(0, 5).map((id) => '@' + (ST.unfollowers[id].handle || id)).join('、');
    const msg = '确定取关选中的 ' + ids.length + ' 个账号？\n' + names +
      (ids.length > 5 ? ' 等' : '') + '\n\n每个之间间隔约 ' + (BULK_GAP_MS / 1000) +
      ' 秒，过程中点「停止取关」可随时中止。\n这是会修改你关注关系的写操作。';
    if (!window.confirm(msg)) return;
    bulking = true; bulkStop = false;
    let ok = 0, fail = 0, streak = 0;
    render();
    for (let i = 0; i < ids.length; i++) {
      if (bulkStop) break;
      setStatus('取关中 ' + (i + 1) + '/' + ids.length + '（成功 ' + ok + '，失败 ' + fail + '）');
      render();
      const r = await unfollowOne(ids[i]);
      if (r.ok) { ok++; streak = 0; delete ST.unfollowers[ids[i]]; await saveState(); }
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
    if (!window.confirm('确定取关 @' + ((ST && ST.unfollowers[id] && ST.unfollowers[id].handle) || id) + '？这是写操作。')) return;
    (async () => {
      setStatus('取关中…');
      const r = await unfollowOne(id);
      if (r.ok) { delete ST.unfollowers[id]; await saveState(); setStatus('已取关'); }
      else setStatus('取关失败：' + (r.error || '未知错误'));
      selected.delete(id); render();
    })();
  }
  function ignoreUser(id) {
    if (!ST) return;
    ST.ignored[id] = 1; selected.delete(id);
    saveState().then(render);
  }

  /* ============ UI ============ */
  const CSS = [
    '.xam-mut{position:fixed;z-index:2147483000;font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;color:#0f1419;}',
    '.xam-mut.dark{color:#e7e9ea;}',
    '.xam-mut .bd{width:min(860px,94vw);max-height:82vh;overflow:auto;background:#fff;color:#0f1419;border:1px solid #eff3f4;border-radius:14px;box-shadow:0 8px 40px rgba(0,0,0,.28);}',
    '.xam-mut.dark .bd{background:#15202b;color:#e7e9ea;border-color:#38444d;}',
    '.xam-mut .hd{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #eff3f4;position:sticky;top:0;background:#fff;z-index:2;}',
    '.xam-mut.dark .hd{background:#15202b;border-color:#38444d;}',
    '.xam-mut .hd b{font-size:16px;}',
    '.xam-mut .hd .sp{flex:1;}',
    '.xam-mut button{font:inherit;cursor:pointer;border:1px solid #cfd9de;background:transparent;color:inherit;border-radius:9999px;padding:5px 12px;}',
    '.xam-mut button:hover{background:rgba(15,20,25,.06);}',
    '.xam-mut.dark button:hover{background:rgba(255,255,255,.08);}',
    '.xam-mut button.pri{background:#1d9bf0;border-color:#1d9bf0;color:#fff;font-weight:700;}',
    '.xam-mut button.danger{background:#f4212e;border-color:#f4212e;color:#fff;font-weight:700;}',
    '.xam-mut button:disabled{opacity:.45;cursor:not-allowed;}',
    '.xam-mut .tabs{display:flex;gap:6px;flex-wrap:wrap;padding:10px 16px 0;}',
    '.xam-mut .tabs button.on{background:rgba(29,155,240,.14);border-color:#1d9bf0;color:#1d9bf0;font-weight:700;}',
    '.xam-mut .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:10px 16px;}',
    '.xam-mut input[type=text]{font:inherit;padding:6px 10px;border:1px solid #cfd9de;border-radius:8px;background:transparent;color:inherit;min-width:180px;}',
    '.xam-mut .stat{padding:8px 16px;color:#536471;font-size:12px;}',
    '.xam-mut.dark .stat{color:#71767b;}',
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
    '.xam-mut .empty{padding:40px 16px;text-align:center;color:#536471;}',
    '.xam-mut.dark .empty{color:#71767b;}',
    '.xam-mut .pg{display:flex;gap:8px;align-items:center;justify-content:center;padding:12px;}',
    '.xam-mut .fab{position:fixed;right:18px;bottom:86px;z-index:2147482999;width:46px;height:46px;border-radius:50%;background:#1d9bf0;color:#fff;border:0;font-size:11px;font-weight:700;box-shadow:0 4px 16px rgba(0,0,0,.3);}',
    '.xam-mut .note{padding:6px 16px;color:#a06a00;font-size:12px;}'
  ].join('');

  function injectCss() {
    if (document.getElementById('xam-mut-css')) return;
    const st = document.createElement('style');
    st.id = 'xam-mut-css';
    st.textContent = CSS;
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
      fab.title = '关系手帐（互关 / 取关检测）';
      fab.setAttribute('aria-label', '打开关系手帐');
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

  function tagFor(u) {
    const st = accountState(u);
    if (st === 'restricted') return '<span class="tag warn" title="账号被 X 限制，主页显示「此账号暂时受限」">账号受限</span>';
    if (st === 'cleared') return '<span class="tag warn" title="对方关注数为 0，通常也是账号异常">关注数0</span>';
    return '<span class="tag real" title="对方已不再关注你">真取关</span>';
  }
  function statusText() {
    if (host && host._status) return host._status;
    return (ST && ST.lastScanAt) ? '上次检测：' + new Date(ST.lastScanAt).toLocaleString() : '尚未检测';
  }
  function setStatus(t, count) {
    if (host) host._status = t + (typeof count === 'number' ? '（已读 ' + count + '）' : '');
  }

  function render() {
    if (!host || host.style.display === 'none') return;
    host.classList.toggle('dark', isDark());
    const unf = ST ? Object.keys(ST.unfollowers).map((id) => ST.unfollowers[id]) : [];
    const fol = ST ? Object.keys(ST.following).map((id) => ST.following[id]) : [];
    const all = ST ? Object.keys(ST.ignored).length : 0;
    let list;
    if (curTab === 'unf' || curTab === 'ever') {
      list = filterSort(unf, curTab, curKind, curQuery, {});
    } else {
      list = filterSort(fol, curTab, curKind, curQuery, ST && ST.ignored);
    }
    const pg = paginate(list, curPage, PAGE); curPage = pg.page;
    const nReal = unf.filter(isRealUnfollow).length;
    const nOdd = unf.length - nReal;
    const tabs = [
      ['unf', '取关了我 ' + unf.length],
      ['mutual', '互关 ' + (ST ? Object.keys(ST.baseline).length : 0)],
      ['nofb', '未回关 ' + fol.filter((u) => u.followedBy === false).length],
      ['ever', '曾取关(全部) ' + unf.length]
    ];
    let html = '<div class="bd">' +
      '<div class="hd"><b>关系手帐</b><span class="sp"></span>' +
      (scanning ? '<button id="mStop">停止检测</button>' : '<button class="pri" id="mScan"' + (enabled ? '' : ' disabled') + '>开始检测</button>') +
      '<button id="mClose" aria-label="关闭">✕</button></div>' +
      '<div class="tabs">' + tabs.map(([k, label]) =>
        '<button data-tab="' + k + '" class="' + (curTab === k ? 'on' : '') + '">' + esc(label) + '</button>').join('') + '</div>' +
      '<div class="bar"><input type="text" id="mQ" placeholder="搜索 @用户名 / 昵称" value="' + esc(curQuery) + '">' +
      ((curTab === 'unf' || curTab === 'ever') ?
        '<button data-kind="real" class="' + (curKind === 'real' ? 'on' : '') + '">真取关 ' + nReal + '</button>' +
        '<button data-kind="odd" class="' + (curKind === 'odd' ? 'on' : '') + '">受限/异常 ' + nOdd + '</button>' : '') +
      '<span class="sp" style="flex:1"></span>' +
      ((curTab === 'unf' || curTab === 'ever') ?
        (bulking ? '<button class="danger" id="mBulkStop">停止取关</button>' :
          '<button class="danger" id="mBulk"' + (selected.size ? '' : ' disabled') + '>取关选中 ' + selected.size + '</button>') : '') +
      '</div>' +
      '<div class="stat">' + esc(statusText()) + ' · 忽略 ' + all + ' 人' +
      (!enabled ? ' · <b>功能未开启：请在设置页打开「关系手帐」</b>' : '') + '</div>';
    if (curTab === 'unf' || curTab === 'ever') {
      html += '<div class="note">「真取关」才是对你取关；「账号受限/关注数为0」多为对方账号异常，恢复后可能重新关注，一般不用急着取关。</div>';
    }
    if (!pg.rows.length) {
      html += '<div class="empty">' + (ST ? '这里还没有数据' : '点「开始检测」建立第一份互关基线') + '</div>';
    } else {
      for (let i = 0; i < pg.rows.length; i++) {
        const u = pg.rows[i];
        const isUnf = curTab === 'unf' || curTab === 'ever';
        html += '<div class="row">' +
          (isUnf ? '<input type="checkbox" data-sel="' + esc(u.id) + '"' + (selected.has(u.id) ? ' checked' : '') + '>' : '') +
          (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="">' : '') +
          '<div class="who"><b>@' + esc(u.handle || u.id) + '</b><span>' + esc(u.name || '') +
          (u.followers != null ? ' · 粉丝 ' + u.followers : '') + '</span></div>' +
          (isUnf ? tagFor(u) : (u.followedBy === true ? '<span class="tag">互关</span>' : '<span class="tag warn">未回关</span>')) +
          (isUnf ? '<button data-ignore="' + esc(u.id) + '">忽略</button><button data-one="' + esc(u.id) + '">取关</button>' : '') +
          '</div>';
      }
      html += '<div class="pg"><button data-pg="prev"' + (pg.page <= 0 ? ' disabled' : '') + '>上一页</button>' +
        '<span>' + (pg.page + 1) + ' / ' + pg.total + '</span>' +
        '<button data-pg="next"' + (pg.page >= pg.total - 1 ? ' disabled' : '') + '>下一页</button></div>';
    }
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
    qa('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      curKind = b.dataset.kind; curPage = 0; render();
    }));
    qa('[data-sel]').forEach((c) => c.addEventListener('change', () => {
      if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
      render();
    }));
    qa('[data-ignore]').forEach((b) => b.addEventListener('click', () => ignoreUser(b.dataset.ignore)));
    qa('[data-one]').forEach((b) => b.addEventListener('click', () => unfollowSingle(b.dataset.one)));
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
    const bulkStop = q('#mBulkStop'); if (bulkStop) bulkStop.addEventListener('click', stopBulk);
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

  // 弹窗「打开关系手帐」按钮：即使功能未开也能打开查看（检测按钮会提示先去设置开启）
  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg && msg.type === 'xam_mutual_open') {
        loadState().then(() => { open(); });
        if (reply) reply({ ok: true });
      }
    });
  } catch (e) {}
})();
