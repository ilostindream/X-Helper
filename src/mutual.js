/* X助手 —— 关系手帐引擎（v1.9.71 后台化重写）
 *
 * 纯后台功能：本文件注入 X 页面只为借用页面登录态调用 X 自己的 GraphQL。
 * 页面上不显示任何按钮 / 浮窗 / 面板；入口与结果全部在扩展设置页「关系手帐」分组。
 * 设置页通过 chrome.tabs.sendMessage 发指令，状态写 xam_mutual_v1 供设置页读取。
 *
 * 只有用户点「开始检测」才经 MAIN world 主动拉取
 * 「我关注的人 Following」+「关注我的人 Followers」两份列表，一次扫描直接分类。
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
  let scanStartedAt = 0;
  let lastProgress = '';
  let bulking = false, bulkStop = false;
  let reqSeq = 0;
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
    // 粉丝数上限：勾多个取最严格（最小）阈值；粉丝数未知的记录排除
    const caps = [];
    if (o.ff10000) caps.push(10000);
    if (o.ff5000) caps.push(5000);
    if (o.ff2000) caps.push(2000);
    const fanCap = caps.length ? Math.min.apply(null, caps) : 0;
    // v1.9.78 注册时间筛选：只留注册不足 1 年的新号；注册时间读不到（null）的排除，
    // 否则「小于 1 年」会把老号也算进来。
    const accCut = o.acc1y ? t - 365 * DAY : 0;
    // v1.9.80 注册超过 N 年（老号）：勾多个取最老（最严格）的阈值；
    // 按日历减年，避免用 365 天近似累积出几天误差
    let oldYears = 0;
    if (o.old10y) oldYears = Math.max(oldYears, 10);
    if (o.old15y) oldYears = Math.max(oldYears, 15);
    let oldCut = 0;
    if (oldYears) {
      const d = new Date(t);
      d.setFullYear(d.getFullYear() - oldYears);
      oldCut = d.getTime();
    }
    // v1.9.79 疑似封号：只认 X 自己给出的受限标记（suspended/fake_account/timeout）。
    // 不把「关注数 0」算进来——新注册的正常号也可能是 0，会误伤。
    const wantSuspect = !!o.suspect;
    let wantAll = !o.blue && !o.other && !o.none;
    return list.filter((u) => {
      if (fanCap && !(typeof u.followers === 'number' && u.followers < fanCap)) return false;
      if (accCut && !(typeof u.createdAt === 'number' && u.createdAt > accCut)) return false;
      if (oldCut && !(typeof u.createdAt === 'number' && u.createdAt < oldCut)) return false;
      if (wantSuspect && RESTRICTED.indexOf(u.interstitial) < 0) return false;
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
      unfollowers: {}, history: [], lastScanAt: 0, lastCount: 0, complete: false,
      uiStatus: '', scanning: false, bulking: false };
  }
  async function loadState() {
    const r = await sendBG({ type: 'xam_mutual_get' });
    const d = (r && r.data) || {};
    ST = Object.assign(blankState(), d);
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

  // 把运行态写进 storage，设置页读取后刷新（页面本身不渲染任何东西）
  function setStatus(t) {
    if (!ST) ST = Object.assign(blankState());
    ST.uiStatus = String(t || '');
    ST.scanning = !!scanning;
    ST.bulking = !!bulking;
    return saveState();
  }

  /* ============ MAIN world 桥（页面零 UI，只借登录态） ============ */
  const post = (data) => { try { window.postMessage(Object.assign({ source: REQ }, data), '*'); } catch (e) {} };
  window.addEventListener('message', (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== RES) return;
    if (d.type === 'progress') {
      // v1.9.73：显示「已读 N / 共 M」，让进度可见（原来 note 有值时 count 被吞掉，看起来像卡死）
      // v1.9.75：count 明确为 null 时沿用上一次数字——限流等待只更新提示，不能把已读数打回 0
      const note = d.note || '检测中…';
      if (d.count == null) { setStatus((lastProgress ? lastProgress + ' · ' : '') + note); return; }
      const n = Number(d.count || 0);
      const m = Number(d.total || 0);
      lastProgress = m > n ? '已读 ' + n + ' / 共 ' + m : '已读 ' + n;
      setStatus(lastProgress + ' · ' + note);
      return;
    }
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
    // v1.9.75：busy 只是「已经在扫」的回执，不能把 scanning 置 false，
    // 否则真实扫描还在跑，界面却显示已停止。
    if (d.error && d.busy) { setStatus(d.error); return; }
    scanning = false;
    if (d.error) { setStatus(d.error); return; }
    const fol = d.following || [], fan = d.followers || [];
    if (!fol.length && !fan.length) { setStatus(d.err || '没读到数据，请确认 X 已登录并刷新页面后重试'); return; }
    await loadState();
    const now = Date.now();
    function stamp(list) {
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!ST.seen[u.id]) ST.seen[u.id] = now;
        u.firstSeen = ST.seen[u.id];
        u.detectedAt = now;
      }
    }
    stamp(fol); stamp(fan);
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
    const c = classify(fol, fan, ST.everMutual, ST.stars);
    setStatus('检测完成：关注 ' + fol.length + ' · 粉丝 ' + fan.length +
      ' · 互关 ' + c.mutual.length + ' · 未回关我 ' + c.notback.length +
      (d.aborted || !d.complete ? '（部分检测）' : ''));
  }

  function startScan() {
    // v1.9.75：上次检测若因页面刷新/扩展重载彻底没回包，scanning 会永久为 true，
    // 之后点「开始检测」只会静默返回。超过 90 秒无进展即视为僵尸，强制复位后重启。
    if (scanning && Date.now() - scanStartedAt < 90000) { setStatus('检测进行中…'); return; }
    if (!enabled) { setStatus('请先在设置页开启「关系手帐」开关'); return; }
    scanning = true; scanStop = false; scanStartedAt = Date.now(); lastProgress = '';
    setStatus('准备检测…');
    post({ type: 'scan', selfHandle: selfHandle() });
  }
  // v1.9.75：原来这里是 if (!scanning) return —— 一旦 storage 里残留 scanning=true
  // 而内存中并不在扫（扩展重载 / 页面未刷新 / 上次卡死），点「停止」会静默返回、
  // 一个字都不写，设置页重新读到的还是旧状态，表现就是「点停止没有任何反应」。
  // 现在无条件停：既真的停当前扫描，也顺手把僵尸状态清掉。
  function stopScan() {
    scanStop = true;
    scanning = false;
    post({ type: 'stopScan' });
    return setStatus('已停止检测（可重新开始）');
  }

  /* ============ 批量取关（写操作，确认在设置页完成） ============ */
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
  async function runBulk(ids) {
    if (bulking) return;
    if (!enabled) { setStatus('请先在设置页开启「关系手帐」'); return; }
    if (!ST) await loadState();
    const list = (ids || []).filter((id) => ST.following[id] || ST.followers[id]);
    if (!list.length) { setStatus('请先勾选要取关的账号'); return; }
    bulking = true; bulkStop = false;
    let ok = 0, fail = 0, streak = 0;
    for (let i = 0; i < list.length; i++) {
      if (bulkStop) break;
      setStatus('取关中 ' + (i + 1) + '/' + list.length + '（成功 ' + ok + '，失败 ' + fail + '）');
      const r = await unfollowOne(list[i]);
      if (r.ok) { ok++; streak = 0; delete ST.following[list[i]]; delete ST.everMutual[list[i]]; await saveState(); }
      else { fail++; streak++; }
      if (streak >= BULK_MAX_FAIL) { setStatus('连续失败 ' + streak + ' 次，已自动停止（多为限流或登录态失效）'); break; }
      if (i < list.length - 1 && !bulkStop) await new Promise((r2) => setTimeout(r2, BULK_GAP_MS));
    }
    bulking = false; bulkStop = false;
    setStatus('取关结束：成功 ' + ok + '，失败 ' + fail + '（设置页点「刷新」更新名单）');
  }
  function stopBulk() { if (!bulking) return; bulkStop = true; setStatus('正在停止取关…'); }
  async function unfollowSingle(id) {
    if (!enabled) { setStatus('请先在设置页开启「关系手帐」'); return; }
    if (!ST) await loadState();
    setStatus('取关中…');
    const r = await unfollowOne(id);
    if (r.ok) { delete ST.following[id]; await saveState(); setStatus('已取关 @' + id); }
    else setStatus('取关失败：' + (r.error || '未知错误'));
  }
  async function ignoreUser(id) {
    if (!ST) await loadState();
    ST.ignored[id] = 1;
    await saveState();
  }
  async function toggleStar(id) {
    if (!ST) await loadState();
    if (ST.stars[id]) delete ST.stars[id]; else ST.stars[id] = 1;
    await saveState();
  }

  /* ============ 设置接线（页面上不再有任何 UI） ============ */
  function applySettings(s) {
    if (s) S = s;
    enabled = S.mutualTracker === true;
  }
  window.XAM.Mutual = {
    getState: () => loadState(),
    scan: startScan,
    stop: stopScan,
    bulk: runBulk,
    stopBulk: stopBulk,
    unfollow: unfollowSingle,
    ignore: ignoreUser,
    star: toggleStar,
    isEnabled: () => enabled
  };

  if (window.XAM.settings && window.XAM.settings.getSettings) {
    window.XAM.settings.getSettings((s) => applySettings(s));
    window.XAM.settings.onSettings((s) => applySettings(s));
  }

  // 设置页 → 本页：后台指令（页面不弹窗、不渲染，只发请求/写存储）
  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg || msg.type !== 'xam_mutual_cmd') return;
      const cmd = msg.cmd;
      if (cmd === 'scan') startScan();
      else if (cmd === 'stop') stopScan();
      else if (cmd === 'bulk') runBulk(msg.ids || []);
      else if (cmd === 'stopBulk') stopBulk();
      else if (cmd === 'unfollow') unfollowSingle(msg.id);
      else if (cmd === 'ignore') ignoreUser(msg.id);
      else if (cmd === 'star') toggleStar(msg.id);
      else if (cmd === 'state') loadState().then((st) => { if (reply) reply({ ok: true, data: st }); return undefined; });
      else if (cmd === 'ping') { if (reply) reply({ ok: true, enabled: enabled, scanning: scanning }); }
      // v1.9.75：设置页用它校正僵尸状态——以页面里真实运行态为准，而不是只信 storage
      else if (cmd === 'stat') { if (reply) reply({ ok: true, enabled: enabled, scanning: scanning, progress: lastProgress }); }
      return true;
    });
  } catch (e) {}
})();
