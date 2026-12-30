/* X助手 —— 关系梳理引擎（v1.9.71 后台化重写）
 *
 * 纯后台功能：本文件注入 X 页面只为借用页面登录态调用 X 自己的 GraphQL。
 * 页面上不显示任何按钮 / 浮窗 / 面板；入口与结果全部在扩展设置页「关系梳理」分组。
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
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const L3 = (zh, en, ja) => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } };
  if (window.__xamMutual) return;
  window.__xamMutual = true;
  window.XAM = window.XAM || {};

  const REQ = '__XAM_MUTUAL_REQ__';
  const RES = '__XAM_MUTUAL_RES__';
  // v1.9.105：运行态（进度文字 / 是否正在跑 / 心跳时间）单独存一个小 key。
  // 原来倒计时每 2 秒把 1.6 万账号的整包关系数据写盘一次，是取关时电脑卡顿的根因。
  const RUN_KEY = 'xam_mutual_run_v1';
  // v1.9.91：取关间隔改成随机区间。原来固定 3.5 秒（温和模式 5 秒）——精确节拍是
  // 最容易被判成脚本的特征之一，真人取关不会一秒不差。默认 5–15 秒随机，温和模式 8–20 秒。
  const BULK_MAX_FAIL = 3;
  // v1.9.81：单次深度检测最多补查多少个账号。每个账号 1 次 UserTweets 请求，
  // 150 个约 1 分钟；再多就容易撞 X 的限流，反而更慢。
  const DEEP_LIMIT = 150;
  // v1.9.89：温和模式。默认关；开启后只改「节奏」，不改「读多少」——
  // 取关间隔更宽、单次补查上限 150 → 80，注入层翻页/深检间隔同步放慢。
  // 目的是尽量不撞 429：撞限流本身不会封号，但检测会断在半路，体验更差。
  const GENTLE_DEEP_LIMIT = 80;
  const BULK_GAP_RANGE = [5000, 15000];
  const GENTLE_BULK_GAP_RANGE = [8000, 20000];
  let gentleOn = false;
  const deepLimit = () => (gentleOn ? GENTLE_DEEP_LIMIT : DEEP_LIMIT);
  const bulkGapRange = () => (gentleOn ? GENTLE_BULK_GAP_RANGE : BULK_GAP_RANGE);
  // 区间内均匀取一个整数毫秒。宁可随机也不要固定值。
  const bulkGapMs = () => {
    const r = bulkGapRange();
    return r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
  };

  let S = (window.XAM.settings && window.XAM.settings.DEFAULTS) || {};
  let enabled = false;
  let ST = null;
  let scanning = false, scanStop = false;
  let scanStartedAt = 0;
  // v1.9.81：本次扫描的筛选条件（设置页在发 scan 指令时一并带来），
  // 深度检测要用它算候选——注入层不复制筛选逻辑，口径只在 PURE 区一处。
  let deepOpts = null;
  let lastDeep = '';
  let lastProgress = '';
  let bulking = false, bulkStop = false;
  let reqSeq = 0;
  const pendingUnfollow = new Map();

  /* ============ 纯逻辑真源（可被测试 vm 切片加载） ============ */
  /* 纯逻辑真源在 mutual-core.js（与设置页共用），此处只委托不复制 */
  const MC = window.XAM.MutualCore;
  const { accountState, isRealUnfollow, classify, filterPeriod, filterVerify, verifyCtx,
    verifyMatch, seenAt, deepCandidates, filterSort, paginate, esc, indexUsers, RESTRICTED, DAY } = MC;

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
      // v1.9.81 activity = 深度检测结果 {id: {ts: 最后一条推文毫秒时间戳(0=无推文), at: 查询时间}}
      activity: {},
      history: [], lastScanAt: 0, lastCount: 0, complete: false,
      uiStatus: '', scanning: false, bulking: false, deep: false };
  }
  let baseSavedAt = 0;   // v1.9.111：本页加载到的盘上版本（savedAt），保存时带给后台做乐观锁
  async function loadState() {
    const r = await sendBG({ type: 'xam_mutual_get' });
    const d = (r && r.data) || {};
    baseSavedAt = (typeof d.savedAt === 'number' && isFinite(d.savedAt) && d.savedAt > 0) ? d.savedAt : 0;
    ST = Object.assign(blankState(), (d && typeof d === 'object' && !Array.isArray(d)) ? d : {});
    delete ST.unfollowers;   // v1.9.127：死字段，旧盘上数据顺手清掉
    // 第五轮 C：xam_mutual_get 回的是盘上原样（导入畸形形状绕过 set 侧
    // normMutualData），history 非数组此前在检测完成 unshift 时抛错、
    // 名单为数组时按下标键冒充账号表。读侧归一化降级为默认空形状。
    ['following', 'followers', 'seen', 'everMutual', 'stars', 'ignored', 'activity'].forEach((k) => {
      if (!ST[k] || typeof ST[k] !== 'object' || Array.isArray(ST[k])) ST[k] = {};
    });
    ST.history = (Array.isArray(ST.history) ? ST.history : [])
      .filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 30);
    if (!ST.diag || typeof ST.diag !== 'object' || Array.isArray(ST.diag)) ST.diag = {};
    if (typeof ST.lastScanAt !== 'number' || !isFinite(ST.lastScanAt) || ST.lastScanAt < 0) ST.lastScanAt = 0;
    if (typeof ST.lastCount !== 'number' || !isFinite(ST.lastCount) || ST.lastCount < 0) ST.lastCount = 0;
    // 第十七轮 C：uiStatus/complete/scanning 等畸形不原样进运行态写回
    ST.uiStatus = typeof ST.uiStatus === 'string' ? ST.uiStatus.slice(0, 500) : '';
    ST.complete = ST.complete === true;
    ST.scanning = ST.scanning === true;
    ST.bulking = ST.bulking === true;
    ST.deep = ST.deep === true;
    return ST;
  }
  function saveState() {
    if (!ST) return Promise.resolve();
    ST.savedAt = Date.now();
    // v1.9.111：带 base（加载时的盘上版本）给后台；保存成功后推进 base。
    // 后台发现 base 已过期会做冲突合并并回 conflict:true，本页下次 loadState 自然对齐。
    return sendBG({ type: 'xam_mutual_set', data: ST, base: baseSavedAt }).then((r) => {
      if (r && r.ok) baseSavedAt = ST.savedAt;
      return r;
    });
  }

  // v1.9.105：只写几百字节的运行态，不碰整包关系数据。
  // savedAt 同时是心跳：设置页据此判断「上次检测/取关是否已中断」。
  function writeRun(patch) {
    const run = Object.assign({
      uiStatus: (ST && ST.uiStatus) || '',
      scanning: !!scanning,
      bulking: !!bulking,
      deep: !!(ST && ST.deep),
      savedAt: Date.now()
    }, patch || {});
    if (ST) Object.assign(ST, run);
    try { chrome.storage.local.set({ [RUN_KEY]: run }, () => { void chrome.runtime.lastError; }); } catch (e) {}
  }
  // 把运行态写进小 key，设置页读取后刷新（页面本身不渲染任何东西）
  function setStatus(t) {
    if (!ST) ST = Object.assign(blankState());
    ST.uiStatus = String(t || '');
    ST.scanning = !!scanning;
    // 不在检测中就没有「待补查」这回事，顺手清掉，免得界面一直显示半截状态
    if (!scanning) ST.deep = false;
    ST.bulking = !!bulking;
    writeRun();
  }

  /* ============ MAIN world 桥（页面零 UI，只借登录态） ============ */
  /* v1.9.110：命令通道会话口令（与 inject.js 的 MUT 门闩配套）。
   * 本页加载生成一次随机 nonce，首条消息前先发 arm 注册，之后每条命令都带上。 */
  const NONCE = (() => {
    try { return crypto.randomUUID(); } catch (e) {}
    return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  })();
  let armed = false;
  // v1.9.111：加载即抢注口令（inject 侧 first-arm-wins，先注册者赢）；
  // 若 inject 尚未就绪这条会丢，post() 首发时还会再补一次（同 nonce，重注册无副作用）。
  try { window.postMessage({ source: REQ, type: 'arm', nonce: NONCE }, location.origin); } catch (e) {}
  const post = (data) => {
    try {
      if (!armed) { armed = true; window.postMessage({ source: REQ, type: 'arm', nonce: NONCE }, location.origin); }
      window.postMessage(Object.assign({ source: REQ, nonce: NONCE }, data), location.origin);
    } catch (e) {}
  };
  const trStatus = (s) => { try { return (typeof window !== 'undefined' && window.XAM && XAM.I18n && XAM.I18n.translateFragments) ? XAM.I18n.translateFragments(s) : s; } catch (e) { return s; } };
  window.addEventListener('message', (e) => {
    if (e.source !== window || (e.origin && e.origin !== location.origin)) return;
    const d = e.data;
    // 验章：只认 inject 回显本页 NONCE 的响应（我方加固，原版无），盲伪造不落盘
    if (!d || d.source !== RES || d.nonce !== NONCE) return;
    if (d.type === 'progress') {
      // v1.9.73：显示「已读 N / 共 M」，让进度可见（原来 note 有值时 count 被吞掉，看起来像卡死）
      // v1.9.75：count 明确为 null 时沿用上一次数字——限流等待只更新提示，不能把已读数打回 0
      const note = trStatus(d.note) || t('检测中…');
      if (d.count == null) { setStatus((lastProgress ? lastProgress + ' · ' : '') + note); return; }
      const n = Number(d.count || 0);
      const m = Number(d.total || 0);
      lastProgress = m > n ? t('已读 ') + n + t(' / 共 ') + m : t('已读 ') + n;
      setStatus(lastProgress + ' · ' + note);
      return;
    }
    if (d.type === 'scanDone') onScanDone(d);
    else if (d.type === 'unfollowResult') onUnfollowResult(d);
    else if (d.type === 'deepProgress') onDeepProgress(d);
    else if (d.type === 'deepDone') onDeepDone(d);
  });

  // v1.9.81 深度检测（补查「最后发推时间」）的两条回执。
  // 进度必须每次落盘：设置页靠 savedAt 判断「是否僵尸」，长时间不写会被当成中断。
  function onDeepProgress(d) {
    // done 为 null 表示「只更新提示」（如限流倒计时），不能把已查计数打回 0
    if (d.done == null) {
      setStatus((lastDeep ? lastDeep + ' · ' : '') + (trStatus(d.note) || t('等待中…')));
      return;
    }
    lastDeep = t('补查发推时间与回复往来 ') + Number(d.done || 0) + (d.total ? ' / ' + d.total : '');
    setStatus(lastDeep + (d.note ? ' · ' + trStatus(d.note) : ''));
  }
  async function onDeepDone(d) {
    scanning = false;
    await loadState();    const map = (d && d.map) || {};
    const now = Date.now();
    const outOk = !!(d && d.outOk);
    let n = 0;
    for (const id in map) {
      if (!Object.prototype.hasOwnProperty.call(map, id)) continue;
      const v = map[id];
      // 兼容旧格式（纯数字 = 只有最后发推时间）
      if (typeof v === 'number') { ST.activity[id] = { ts: v, at: now }; n++; continue; }
      if (!v || typeof v !== 'object' || typeof v.ts !== 'number') continue;
      ST.activity[id] = {
        ts: v.ts, at: now,
        inN: Number(v.inN) || 0, inLast: Number(v.inLast) || 0,
        outN: Number(v.outN) || 0, outLast: Number(v.outLast) || 0,
        outOk: outOk,
        // 这一条到底统计过互动没有：含回复的时间线拿不到时是 false，
        // 下次勾互动筛选要重查，不能拿「0 次」冒充「没互动」
        hasRep: !!(d && d.rep)
      };
      n++;
    }
    ST.deep = false;
    await saveState();
    const cut = now - 365 * DAY;
    let idle = 0, chat = 0;
    for (const id in ST.activity) {
      if (!Object.prototype.hasOwnProperty.call(ST.activity, id)) continue;
      const a = ST.activity[id];
      if (!a) continue;
      if (a.ts === 0 || a.ts < cut) idle++;
      if ((Number(a.inN) || 0) + (Number(a.outN) || 0) > 0) chat++;
    }
    let msg = t('检测完成：已补查 ') + n + t(' 个账号的最后发推时间') +
      (idle ? t('，其中 ') + idle + t(' 个超过 1 年未更新') : '');
    if (outOk || chat) msg += '，' + chat + t(' 个有过回复往来');
    // 含回复的时间线拿不到时必须说清楚，否则「互动 0」会被当成真的没互动
    if (d && d.rep === false) msg += t('（本次没读到「含回复」的时间线，互动次数未统计）');
    // v1.9.93：走备用通道时注明，用户能自己判断数据是不是换路拿到的
    if (d && d.viaRest) msg += t('（其中 ') + d.viaRest + t(' 个走备用通道）');
    if (d && d.err) msg += '（' + trStatus(d.err) + '）';
    // v1.9.93：一个都没查到时不能只说「已补查 0 个」，那读起来像成功
    if (!n && !(d && d.aborted)) {
      msg = t('一个账号也没查到') +
        (d && d.err ? '：' + trStatus(d.err) : t('，可能是接口已改版或登录态失效')) +
        t('。可先打开任意人的主页停 2 秒，再回来重试（页面会带上真实请求参数）。');
    }
    // v1.9.83：只是补查「当前这一页」，措辞别跟整轮检测混在一起
    if (d && d.page) {
      msg = t('本页补查完成：') + n + t(' 个账号的最后更新时间已更新') +
        (d.aborted ? t('（中途停止，只补了一部分）') : '') +
        (d && d.err ? '（' + trStatus(d.err) + '）' : '');
    }
    setStatus(msg);
  }

  /* 本人 handle 识别：DOM 识别为准、手动指定只兜底（与 content.js
   * detectSelf 同口径：此前手动优先，填过一次切号永久串号）。
   * 候选链依次试：账号切换钮的 @ 首 span → 个人资料标签 → 各语言
   * aria-label 的资料链接 → 主导航里的单段路径链接；系统保留路径
   * （home/settings 等）一律不算 handle。 */
  const MUT_RESERVED = new Set(('home explore notifications messages settings compose search i jobs lists '
    + 'bookmarks communities premium grok tos privacy login logout signup intent share download about '
    + 'help money calls chat articles history verified creators').split(' '));
  const isHandleCandidate = (h) => !!h && /^[A-Za-z0-9_]{1,15}$/.test(h)
    && !MUT_RESERVED.has(h.toLowerCase());
  const hrefHandle = (link) => (link.getAttribute('href') || '').replace(/^\//, '').split(/[/?#]/)[0];
  function selfHandle() {
    const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    const bm = btn && /@([A-Za-z0-9_]{1,15})/.exec(btn.textContent || '');
    if (bm && !MUT_RESERVED.has(bm[1].toLowerCase())) return bm[1];
    const profile = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (profile && isHandleCandidate(hrefHandle(profile))) return hrefHandle(profile);
    const ariaLinks = document.querySelectorAll(
      'nav a[aria-label="Profile" i], nav a[aria-label="个人资料"], nav a[aria-label="個人資料"], nav a[aria-label="プロフィール"], nav a[aria-label="Perfil" i], nav a[aria-label="Profil" i], nav a[aria-label="프로필"]'
    );
    for (const link of ariaLinks) {
      if (isHandleCandidate(hrefHandle(link))) return hrefHandle(link);
    }
    for (const nav of document.querySelectorAll('nav, [role="navigation"]')) {
      if (!nav.querySelector('a[href="/home"], a[href="/explore"]')) continue;
      for (const link of nav.querySelectorAll('a[href]')) {
        const m = /^\/([A-Za-z0-9_]{1,15})$/.exec(String(link.getAttribute('href') || '').trim());
        if (m && !MUT_RESERVED.has(m[1].toLowerCase())) return m[1];
      }
    }
    const manual = (S.selfHandle || '').trim();
    return manual ? manual.replace(/^@/, '') : '';
  }

  async function onScanDone(d) {
    // v1.9.75：busy 只是「已经在扫」的回执，不能把 scanning 置 false，
    // 否则真实扫描还在跑，界面却显示已停止。
    if (d.error && d.busy) { setStatus(trStatus(d.error)); return; }
    scanning = false;
    if (d.error) { setStatus(trStatus(d.error)); return; }
    const fol = d.following || [], fan = d.followers || [];
    // v1.9.87：只补粉丝时 fol 必然为空，不能拿「两表都空」当失败
    if (!d.onlyFollowers && !fol.length && !fan.length) {
      setStatus(trStatus(d.err) || t('没读到数据，请确认 X 已登录并刷新页面后重试')); return;
    }
    await loadState();
    // v1.9.127：回关状态计数。true=互关、false=未回关，其余（null/缺失）=接口没给，单列 unknown。
    const folMutualN = fol.filter((u) => u && u.followedBy === true).length;
    const folUnknownN = fol.filter((u) => u && u.followedBy !== true && u.followedBy !== false).length;
    // v1.9.127 数据可信度防护：完整扫描（读到 ≥90%）却 0 互关、而历史明明有互关，
    // 大概率是接口整体异常（回关字段全丢）。拿这份数据覆盖快照会把 everMutual 冲成假数据，
    // 所以直接拒绝保存、基线不动，等用户稍后重试。
    if (!d.onlyFollowers && d.complete && Number(d.folTotal || 0) > 0 &&
        fol.length >= Number(d.folTotal || 0) * 0.9 && folMutualN === 0) {
      const prevFol0 = ST.following || {};
      const histMutual = Object.keys(prevFol0).some((k) => prevFol0[k] && prevFol0[k].followedBy === true) ||
        Object.keys(ST.everMutual || {}).length > 0;
      if (histMutual) {
        setStatus(t('检测结果可疑：这次完整读到 ') + fol.length +
          t(' 个关注却 0 互关，与历史记录不符（接口可能整体异常），已拒绝保存本次结果，基线未动。请稍后重试。'));
        return;
      }
    }
    const now = Date.now();
    function stamp(list) {
      for (let i = 0; i < list.length; i++) {
        const u = list[i];
        if (!ST.seen[u.id]) ST.seen[u.id] = now;
        u.firstSeen = ST.seen[u.id];
        // v1.9.101：detectedAt 是「这次进入结果集的时间」，只在首次写入。
        // 旧版每轮覆盖成 now，导致 48h 保护把全部账号判成新记录而清空列表。
        if (!u.detectedAt) u.detectedAt = u.firstSeen;
      }
    }
    stamp(fol); stamp(fan);
    for (let i = 0; i < fol.length; i++) {
      if (fol[i].followedBy === true) ST.everMutual[fol[i].id] = ST.everMutual[fol[i].id] || now;
    }
    if (d.onlyFollowers) {
      // 合并：粉丝只增不减（X 这次没返回的人不代表取关了，可能只是没读到）
      const add = indexUsers(fan);
      for (const k in add) if (Object.prototype.hasOwnProperty.call(add, k)) ST.followers[k] = add[k];
    } else {
      // v1.9.90：「曾互关，现已取关我」原来只靠 everMutual 累积，一旦这个表因为
      // 换设备/清数据/旧版本没这个字段而变空，就再也算不出来，用户看到恒 0。
      // 现在覆盖快照之前先和上一次的 following 比一遍：上次还互关（followedBy=true）、
      // 这次变成未回关（false）的，直接把 id 补进 everMutual——即使表是空的也能重建。
      const prevFol = ST.following || {};
      const nextFol = indexUsers(fol);
      for (const id in prevFol) {
        if (!Object.prototype.hasOwnProperty.call(prevFol, id)) continue;
        const was = prevFol[id] && prevFol[id].followedBy;
        const now2 = nextFol[id] && nextFol[id].followedBy;
        if (was === true && now2 === false) ST.everMutual[id] = ST.everMutual[id] || now;
      }
      ST.following = nextFol;
      ST.followers = indexUsers(fan);
      ST.lastCount = fol.length + fan.length;
      ST.lastScanAt = now;
      ST.complete = !!d.complete;
      ST.history.unshift({ ts: now, following: fol.length, followers: fan.length });
      ST.history = ST.history.slice(0, 30);
    }
    // v1.9.87：只补粉丝时本次 fol 为空，但分类必须用「已存的关注 + 新的粉丝」一起算，
    // 否则互关/未回关我全都会算成 0 —— 那正是用户看到「我未回关 0」的另一种假象。
    const folUse = Object.keys(ST.following || {}).map((k) => ST.following[k]);
    const fanUse = Object.keys(ST.followers || {}).map((k) => ST.followers[k]);
    const c = classify(folUse, fanUse, ST.everMutual, ST.stars);
    // v1.9.81：把「接口读到多少 / 页面显示多少」和各类计数一起存下来。
    // 出现「某一类恒为 0」时，先看这里就能判断是列表没读全，还是这一类本来就没有。
    // v1.9.87：只补粉丝时本次没读关注列表，计数沿用上次存的，别把「关注 5321」显示成 0
    const prev = ST.diag || {};
    const folN = d.onlyFollowers ? Object.keys(ST.following || {}).length : fol.length;
    const fanN = Object.keys(ST.followers || {}).length;
    ST.diag = {
      fol: folN, fan: fanN,
      folTotal: Number(d.folTotal || 0) || Number(prev.folTotal || 0),
      fanTotal: Number(d.fanTotal || 0) || Number(prev.fanTotal || 0),
      folTrunc: d.onlyFollowers ? !!prev.folTrunc : !!d.folTrunc,
      fanTrunc: !!d.fanTrunc,
      folPages: d.onlyFollowers ? Number(prev.folPages || 0) : Number(d.folPages || 0),
      fanPages: Number(d.fanPages || 0),
      fanLastRaw: Number(d.fanLastRaw || 0),
      mutual: c.mutual.length, notback: c.notback.length,
      // v1.9.127：回关状态读到的/没读到的分开记，诊断行和状态行警告都靠它
      folUnknown: d.onlyFollowers ? Number(prev.folUnknown || 0) : folUnknownN,
      folMutual: d.onlyFollowers ? Number(prev.folMutual || 0) : folMutualN,
      idont: c.idont.length, ever: c.ever.length, star: c.star.length,
      // 只补粉丝时「是否读全」取决于粉丝这份，关注份沿用上次
      complete: d.onlyFollowers ? !!(prev.complete && d.complete) : !!d.complete,
      aborted: !!d.aborted,
      // v1.9.85：列表是「真到底」还是「第 N 页起返回空」，诊断行要能分辨
      folEnd: String(d.folEnd || ''), fanEnd: String(d.fanEnd || ''),
      fanEmptyAt: Number(d.fanEmptyAt || 0), folEmptyAt: Number(d.folEmptyAt || 0),
      // v1.9.87：粉丝列表滚动补齐的结局（offpage 表示检测时那个 X 标签页根本不在粉丝页）
      fanScroll: String(d.fanScroll || ''), fanScrollN: Number(d.fanScrollN || 0),
      // v1.9.88：这份列表是走 GraphQL 还是 v1.1 备用通道（'rest' 表示自动降级过）
      folVia: String(d.folVia || (d.onlyFollowers ? prev.folVia : '') || ''),
      fanVia: String(d.fanVia || ''),
      // v1.9.90：本地到底存了多少条「曾经互关」记录。ever 恒 0 时一眼能分辨：
      // 池子有几千条但 ever=0 = 真的没人取关你；池子是空的 = 还没有历史可比。
      everPool: Object.keys(ST.everMutual || {}).length,
      // v1.9.94：粉丝/关注里认证账号各多少。粉丝这边为 0 而关注那边不为 0，
      // 就说明粉丝列表走的那条通道没返回认证字段（不是「真的没有蓝V」）。
      folBlue: folUse.filter((u) => u && u.blue).length,
      fanBlue: fanUse.filter((u) => u && u.blue).length,
      fanVerified: fanUse.filter((u) => u && u.verified).length
    };
    // v1.9.85：记下自己的 handle，设置页要用它拼「打开我的粉丝页」的链接
    const me = selfHandle();
    if (me) ST.me = me;
    // 读到的明显少于页面显示的总数 → 大概率被限流/接口截断，必须说清楚，不能让人以为「就这么点」
    const miss = (got, tot, label, trunc) => {
      if (got > 0 && tot > 0 && got < tot * 0.9) {
        return t('；注意：') + label + t('只读到 ') + got + '/' + tot +
          (trunc ? t('（翻页被截断，') : '（') + t('建议稍后重试）');
      }
      // 数量看着够了但接口自己承认翻不动了，也要说，别让分类的 0 被当成结论
      if (trunc && tot > 0) return t('；注意：') + label + t('翻页被 X 截断（读到 ') + got + '/' + tot + '）';
      return '';
    };
    const dTip = miss(fanUse.length, ST.diag.fanTotal, t('粉丝'), !!d.fanTrunc) ||
      miss(folUse.length, ST.diag.folTotal, t('关注'), !!d.folTrunc);
    // v1.9.88：粉丝列表一条都没读到时，绝不能只报「粉丝 0」——用户会把 0 当成事实。
    // 「我未回关」「曾互关」这两类完全由粉丝列表算出，这时必须显式标成「—」。
    const fanZero = !fanUse.length && String(d.fanEnd || '') !== 'no-cursor';
    const fanBad = fanZero
      ? t('；粉丝列表这次没读到（') + (String(d.fanEnd || '') === 'qid' ? t('接口编号失效') : t('请求失败')) +
        t('），「我未回关」「曾互关」暂时算不出来，不是 0')
      : '';
    // v1.9.127：回关状态大面积读不到（≥一半）时，分类里的 0 不能当结论，状态行必须警告
    const unkTip = (!d.onlyFollowers && fol.length > 0 && folUnknownN * 2 >= fol.length)
      ? t('；注意：') + folUnknownN + '/' + fol.length +
        t(' 个账号读不到回关状态（接口未返回），未回关/曾互关分类可能不准，建议稍后重试')
      : '';
    const saved = await saveState();
    if (!saved || !saved.ok) { setStatus(t('检测完成但保存失败，请检查浏览器存储后重试')); return; }
    const base = (d.onlyFollowers
        ? t('已补读粉丝列表：粉丝 ') + fanUse.length
        : t('检测完成：关注 ') + folUse.length + t(' · 粉丝 ') + fanUse.length) +
      t(' · 互关 ') + c.mutual.length + t(' · 未回关我 ') + c.notback.length +
      (fanZero ? t(' · 我未回关 — · 曾互关 —')
        : t(' · 我未回关 ') + c.idont.length + t(' · 曾互关 ') + c.ever.length) +
      (d.aborted || !d.complete ? t('（部分检测）') : '') + dTip + fanBad + unkTip;
    // v1.9.81：勾了「超过 1 年未更新」时，列表读完还要补查每个候选的最后发推时间。
    // 这阶段不能收尾——要保持 scanning=true，让「停止检测」一直可用，直到 deepDone。
    if (d.deep && !d.aborted && !scanStop) {
      const cand = deepCandidates(c.all, deepOpts, ST.activity, now);
      const lim = deepLimit();
      const items = cand.slice(0, lim).map((u) => ({ id: String(u.id), handle: u.handle || '' }));
      ST.deep = !!items.length;
      if (items.length) {
        scanning = true;
        setStatus(base + t('；正在补查 ') + items.length + t(' 个账号（发推时间/回复往来）…') +
          (gentleOn ? t('（温和模式，节奏放慢）') : ''));
        post({ type: 'deep', items: items, selfHandle: selfHandle(), limit: lim, gentle: gentleOn });
        return;
      }
      // 候选为空：可能是筛选条件太窄，也可能都刚查过，说清楚而不是干等
      setStatus(base + t('；没有需要补查的账号') +
        (cand.length === 0 && c.all.length ? t('（当前筛选下没有符合条件的账号）') : ''));
      return;
    }
    ST.deep = false;
    setStatus(base);
  }

  // v1.9.83：只补查「设置页当前这一页」的账号。
  // 列表接口本身不返回最后发推时间，只能逐个查；整轮检测为了控限流只补 150 个，
  // 而用户往往只想先看清楚眼前这 20 个人有没有停更——那就按页按需补，几秒就好。
  function startDeepPage(items) {
    const list = (items || [])
      .filter((x) => x && x.id)
      .map((x) => ({ id: String(x.id), handle: String(x.handle || '').replace(/^@/, '') }));
    if (!list.length) { setStatus(t('本页没有需要补查的账号')); return false; }
    if (scanning && Date.now() - scanStartedAt < 90000) {
      setStatus(t('正在检测或补查中，等这一轮结束再补查本页…'));
      return false;
    }
    if (!enabled) { setStatus(t('请先在设置页开启「关系梳理」开关')); return false; }
    scanning = true; scanStop = false; scanStartedAt = Date.now(); lastDeep = '';
    setStatus(t('正在补查本页 ') + list.length + t(' 个账号的最后更新时间…') +
      (gentleOn ? t('（温和模式，节奏放慢）') : ''));
    post({ type: 'deep', items: list, selfHandle: selfHandle(), page: true, gentle: gentleOn });
    // v1.9.94：把「有没有真的发起」告诉设置页——自动补查撞上正在跑的检测时，
    // 设置页要能重试，而不是以为查过了、这一页十分钟都不再问。
    return true;
  }

  function startScan(opts) {
    // v1.9.75：上次检测若因页面刷新/扩展重载彻底没回包，scanning 会永久为 true，
    // 之后点「开始检测」只会静默返回。超过 90 秒无进展即视为僵尸，强制复位后重启。
    if (scanning && Date.now() - scanStartedAt < 90000) { setStatus(t('检测进行中…')); return { ok: false, busy: true, error: t('检测进行中…') }; }
    if (!enabled) { setStatus(t('请先在设置页开启「关系梳理」开关')); return { ok: false, error: t('请先在设置页开启「关系梳理」开关') }; }
    deepOpts = (opts && typeof opts === 'object') ? opts : null;
    // v1.9.89：温和模式开关随本轮检测走，改节奏不改范围
    gentleOn = !!(deepOpts && deepOpts.gentle);
    // v1.9.87：只补读粉丝列表。关注列表上次已经存在本地，没必要为补两千个粉丝
    // 再把五千个关注重新翻一遍（那才是每次检测最慢、最容易被限流的一段）。
    const onlyFan = !!(deepOpts && deepOpts.onlyFollowers);
    // 任何一项「要靠补查才能判」的筛选都要触发深度检测
    const wantDeep = !onlyFan && !!(deepOpts && (deepOpts.inactive1y || deepOpts.reply10 || deepOpts.reply0));
    scanning = true; scanStop = false; scanStartedAt = Date.now(); lastProgress = ''; lastDeep = '';
    setStatus(onlyFan ? t('只补读粉丝列表…（关注列表沿用上次结果）')
      : (wantDeep ? t('准备检测（读完列表后会补查发推时间与回复往来，稍慢）…') : t('准备检测…')) +
        (gentleOn ? t('（温和模式：放慢请求节奏）') : ''));
    post({ type: 'scan', selfHandle: selfHandle(), deep: wantDeep, onlyFollowers: onlyFan, gentle: gentleOn });
    return { ok: true, started: true };
  }
  // v1.9.75：原来这里是 if (!scanning) return —— 一旦 storage 里残留 scanning=true
  // 而内存中并不在扫（扩展重载 / 页面未刷新 / 上次卡死），点「停止」会静默返回、
  // 一个字都不写，设置页重新读到的还是旧状态，表现就是「点停止没有任何反应」。
  // 现在无条件停：既真的停当前扫描，也顺手把僵尸状态清掉。
  function stopScan() {
    scanStop = true;
    scanning = false;
    post({ type: 'stopScan' });
    setStatus(t('已停止检测（可重新开始）'));
    return { ok: true, stopped: true };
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
        if (pendingUnfollow.has(reqId)) { pendingUnfollow.delete(reqId); resolve({ ok: false, error: t('响应超时') }); }
      }, 15000);
    });
  }
  // v1.9.92：原来按列表/勾选顺序一个一个取关，从上到下、整整齐齐，这是最不像人的地方。
  // 真人是东点一个西点一个，所以这里做 Fisher-Yates 洗牌：只改「先取关谁」，
  // 不改「取关谁」——勾选集合完全不动。洗牌在本地完成，不发任何请求。
  function shuffleIds(arr) {
    const a = (arr || []).slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  async function runBulk(ids) {
    if (bulking) return { ok: false, busy: true, error: t('取关中…') };
    if (!enabled) { setStatus(t('请先在设置页开启「关系梳理」')); return { ok: false, error: t('请先在设置页开启「关系梳理」') }; }
    if (!ST) await loadState();
    const list = shuffleIds((ids || []).filter((id) => ST.following[id] || ST.followers[id]));
    if (!list.length) { setStatus(t('请先勾选要取关的账号')); return { ok: false, error: t('请先勾选要取关的账号') }; }
    let claimRid = '';
    if (window.XAM && window.XAM.claim) { const cok = await new Promise((r) => window.XAM.claim('bulk-unfollow', 90000, (o, rid) => { claimRid = rid || ''; r(o); })); if (!cok) { setStatus(t('另一页签正在批量取关，请稍候再试')); return { ok: false, busy: true, error: t('另一页签正在批量取关，请稍候再试') }; } }
    bulking = true; bulkStop = false;
    // 先回执已启动（设置页据此确认配额预扣不退），长循环后台跑，进度走运行态
    const task = (async () => {
    let ok = 0, fail = 0, streak = 0;
    for (let i = 0; i < list.length; i++) {
      try { if (!chrome.runtime.id) { setStatus(t('扩展已更新，请刷新页面后继续')); break; } } catch (e) { break; } // 孤儿脚本停写
      if (bulkStop || !enabled) break; // 关开关双保险：applySettings 已 stopBulk，此处再拦一轮
      setStatus(t('取关中 ') + (i + 1) + '/' + list.length + t('（成功 ') + ok + t('，失败 ') + fail + '）');
      const r = await unfollowOne(list[i]);
      if (r.ok) { ok++; streak = 0; delete ST.following[list[i]]; delete ST.everMutual[list[i]]; await saveState(); }
      else { fail++; streak++; }
      if (streak >= BULK_MAX_FAIL) { setStatus(t('连续失败 ') + streak + t(' 次，已自动停止（多为限流或登录态失效）')); break; }
      // v1.9.91：随机等待 + 倒计时。等待期间给秒数，否则 15 秒没有任何反馈很像卡死。
      if (i < list.length - 1 && !bulkStop) {
        const until = Date.now() + bulkGapMs();
        while (!bulkStop && Date.now() < until) {
          setStatus(t('取关中 ') + (i + 1) + '/' + list.length + t('（成功 ') + ok + t('，失败 ') + fail + '）· ' +
            Math.max(1, Math.ceil((until - Date.now()) / 1000)) + t(' 秒后取关下一个'));
          await new Promise((r2) => setTimeout(r2, 2000));
        }
      }
    }
    bulking = false; bulkStop = false;
    if (claimRid && window.XAM && window.XAM.releaseClaim) window.XAM.releaseClaim('bulk-unfollow', claimRid);
    setStatus(t('取关结束：成功 ') + ok + t('，失败 ') + fail + t('（设置页点「刷新」更新名单）'));
    })();
    task.catch(() => { bulking = false; });
    return { ok: true, started: true, count: list.length };
  }
  // v1.9.104：停止必须幂等。页面重载 / 扩展更新 / 浏览器退出后，bulking 这个内存变量
  // 已经随页面消失，但 storage 里还留着 bulking=true 和「取关中 20/25」。
  // 原实现 !bulking 直接 return，设置页点停止自然毫无反应。
  // 现在无论有没有任务在跑，都清掉持久状态并给明确回执；已执行的取关不回滚。
  async function stopBulk() {
    const wasRunning = !!bulking;
    if (wasRunning) bulkStop = true;
    if (!ST) await loadState();
    const msg = wasRunning
      ? t('正在停止取关…（已执行的不会回滚）')
      : t('取关任务已停止：未发现正在运行的任务，残留状态已清除');
    if (ST) {
      ST.bulking = false;
      ST.uiStatus = msg;
      ST.savedAt = Date.now();
      // v1.9.105：停止只动运行态小 key，不再写整包关系数据
      writeRun({ bulking: false, uiStatus: msg });
    }
    return { ok: true, stopped: wasRunning };
  }
  async function unfollowSingle(id) {
    if (!enabled) { setStatus(t('请先在设置页开启「关系梳理」')); return { ok: false, error: t('请先在设置页开启「关系梳理」') }; }
    if (!ST) await loadState();
    setStatus(t('取关中…'));
    const r = await unfollowOne(id);
    // 第二十四轮：状态文案此前拼数字 user id（「已取关 @12345」），改显 handle；
    // everMutual 与批量取关同口径一并清（原版无关系梳理，此为自有功能一致性修复）。
    if (r.ok) { const who = (ST.following[id] && ST.following[id].handle) || (ST.followers[id] && ST.followers[id].handle) || ''; delete ST.following[id]; if (ST.everMutual) delete ST.everMutual[id]; const sv = await saveState(); setStatus(who ? t('已取关 @') + who : L3('已取关', 'Unfollowed', 'フォローを解除しました')); return { ok: !sv || sv.ok !== false, error: sv && sv.ok === false ? (sv.error || t('保存失败，请重试')) : undefined }; }
    // 第十七轮 B：inject 只回分类码，这里三语映射（429 等待/超时/断网/服务端）
    const failMsg = r.error === 'rate_limited' ? L3('X 暂时限流，没取关成：过几分钟再试，不要连续点击', 'Rate limited by X — wait a few minutes and retry', 'X のレート制限中です。数分待って再試行してください')
      : r.error === 'timeout' ? L3('取关请求超时，结果不确定：刷新页面确认是否已取关，再决定是否重试', 'Unfollow timed out — refresh to check before retrying', 'タイムアウトしました。再読み込みして結果を確認してください')
      : r.error === 'network' ? L3('连不上 X，没取关成：检查网络后重试', 'Could not reach X — check your network and retry', 'X に接続できません。ネットワークを確認して再試行してください')
      : r.error === 'server_error' ? L3('X 服务端临时故障，没取关成：稍后再试', 'X server error — retry later', 'X のサーバー障害です。後で再試行してください')
      : (r.error && r.error !== 'rejected' ? r.error : L3('没取关成（原因不明）：刷新 X 页面后重试，或到对方主页手动取关', 'Unfollow did not go through (unknown reason): refresh X and retry, or unfollow from their profile', 'フォロー解除できませんでした（原因不明）：X を再読み込みして再試行するか、プロフィールから手動で解除してください')); // 第九轮 D：「未知错误」无下一步
    setStatus(t('取关失败：') + failMsg);
    return { ok: false, error: failMsg };
  }
  async function ignoreUser(id) {
    if (!ST) await loadState();
    ST.ignored[id] = 1;
    const sv = await saveState();
    return { ok: !sv || sv.ok !== false, error: sv && sv.ok === false ? (sv.error || t('保存失败，请重试')) : undefined };
  }
  async function toggleStar(id) {
    // v1.9.129：星标为 Pro（关系梳理全量 + 筛选/星标）
    if (!(window.XAM && window.XAM.License && window.XAM.License.isPro())) return { ok: false, error: L3('未开通 Pro', 'Pro not active', 'Pro 未加入') };
    if (!ST) await loadState();
    if (ST.stars[id]) delete ST.stars[id]; else ST.stars[id] = 1;
    const sv = await saveState();
    return { ok: !sv || sv.ok !== false, starred: !!ST.stars[id], error: sv && sv.ok === false ? (sv.error || t('保存失败，请重试')) : undefined };
  }

  /* ============ 设置接线（页面上不再有任何 UI） ============ */
  function applySettings(s) {
    if (s) S = s;
    const was = enabled;
    enabled = S.mutualTracker === true;
    // 第四轮 B（最高优先）：关开关立即停 bulk 取关——写操作不许在功能
    // 已关闭后继续逐个执行；循环每轮查 bulkStop，等待段同样退出。
    if (was && !enabled && bulking) stopBulk();
  }
  window.XAM.Mutual = {
    getState: () => loadState(),
    scan: startScan,
    deepPage: startDeepPage,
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

  const normAcct = (v) => String(v || '').trim().replace(/^@+/, '').toLowerCase();
  function accountOk(msg, reply) {
    const expected = normAcct(msg && msg.account);
    if (!expected) return true;
    if (normAcct(selfHandle()) === expected) return true;
    const error = t('当前 X 标签页账号与检测结果不一致，已拒绝执行。请切回 @') + expected + t(' 后重试。');
    setStatus(error);
    if (reply) reply({ ok: false, error: error, accountMismatch: true });
    return false;
  }
  // 设置页 → 本页：后台指令（页面不弹窗、不渲染，只发请求/写存储）
  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg || msg.type !== 'xam_mutual_cmd') return;
      // sender 门（同 bridge.js 口径）：bulk/unfollow 是写操作，只认本扩展
      // 顶层帧/扩展页发送方，不认来历不明的发送方。
      const __optUrl = chrome.runtime.getURL('src/options.html');
      if (!sender || sender.id !== chrome.runtime.id || typeof sender.url !== 'string' ||
          !(sender.url === __optUrl || sender.url.indexOf(__optUrl + '?') === 0 ||
            sender.url.indexOf(__optUrl + '#') === 0)) return; // 第九轮 A：只认设置页本体（同 background isOptionsSender），X 页内容脚本不得借道发写指令
      const cmd = msg.cmd;
      if (['scan', 'deepPage', 'bulk', 'unfollow', 'ignore', 'star'].indexOf(cmd) >= 0 && !accountOk(msg, reply)) return true;
      const replyResult = (p) => { Promise.resolve(p).then((r) => { if (reply) reply(r && typeof r === 'object' ? r : { ok: true }); }).catch((e) => { if (reply) reply({ ok: false, error: String((e && e.message) || e) }); }); };
      if (cmd === 'scan') replyResult(startScan(msg.verify));
      // v1.9.83：只补查设置页当前这一页（不等整轮检测，按需看「最后更新」）
      else if (cmd === 'deepPage') {
        const started = startDeepPage(msg.items || []);
        if (reply) reply({ ok: started === true, busy: started === false && scanning === true });
      }
      else if (cmd === 'stop') replyResult(stopScan());
      else if (cmd === 'bulk') {
        // v1.9.89：取关也吃温和模式（间隔 3.5s → 5s）。设置页每次都会带当前值，
        // 不再依赖「上一次扫描时留下的状态」。
        if (typeof msg.gentle === 'boolean') gentleOn = msg.gentle;
        replyResult(runBulk(msg.ids || []));
      }
      else if (cmd === 'stopBulk') {
        // v1.9.104：必须回执。原来同步调用后什么都不回，设置页把 undefined 当成功，
        // 再读一遍 storage 还是旧的「取关中」，表现就是点了没反应。
        stopBulk().then((r) => { if (reply) reply(r); })
          .catch((e) => { if (reply) reply({ ok: false, error: String(e) }); });
      }
      else if (cmd === 'unfollow') replyResult(unfollowSingle(msg.id));
      else if (cmd === 'ignore') replyResult(ignoreUser(msg.id));
      else if (cmd === 'star') replyResult(toggleStar(msg.id));
      else if (cmd === 'state') loadState().then((st) => { if (reply) reply({ ok: true, data: st }); return undefined; });
      else if (cmd === 'ping') {
        if (reply) reply({ ok: true, enabled: enabled, scanning: scanning, path: String(location.pathname || ''), handle: normAcct(selfHandle()) });
      }
      // v1.9.75：设置页用它校正僵尸状态——以页面里真实运行态为准，而不是只信 storage
      else if (cmd === 'stat') { if (reply) reply({ ok: true, enabled: enabled, scanning: scanning, progress: lastProgress }); }
      else if (reply) reply({ ok: false, error: t('未知指令') });
      return true;
    });
  } catch (e) {}
})();
