/* 账号情报 · 渲染层（已本地化并接入本扩展设置）
 *
 * 职责：把 inject.js 截获到的用户数据，变成时间线 / 关注列表 / 粉丝列表 / 个人主页上的
 * 「粉丝数徽标 + 质量标签 + 内容方向标签 + 悬停详情卡 + 近 7 天粉丝变化」。
 * 纯逻辑见 follower-lens-parse.js（window.XAM.FLParse），配置见 settings.js（window.XAM.settings）。
 *
 * 与 content.js 完全解耦：它只监听 inject.js 同一条 window.postMessage，自管一套 userStore，
 * 不碰 content.js 的 state.authors。类名统一前缀 xamfl-，避免与「互关标记 / 流速勋章」等混淆。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  // v1.9.129 注册许可门控：账号情报高级（近 7 天粉丝变化 / 低质淡化 / 自定义方向词典）为 Pro，
  // 基础徽标与标签免费。未激活时高级项按关闭处理，设置值本身不改。
  const licPro = () => !!(window.XAM && window.XAM.License && window.XAM.License.isPro());
  const P = (window.XAM && window.XAM.FLParse) || null;
  const SET = (window.XAM && window.XAM.settings) || null;
  if (!P || !SET || window.__xamFollowerLens) return;
  window.__xamFollowerLens = true;

  const HIST_KEY = 'xam_fl_hist';
  const DOM_KEY = 'xam_fl_dom';
  const HIST_MAX_USERS = 3000;
  const HIST_MAX_POINTS = 24;
  const HIST_MIN_GAP = 6 * 3600e3;

  const users = new Map();        // handle -> 完整用户画像
  const tweetSeen = new Set();    // 去重，避免同一条推文重复累计
  const stats = new Map();        // handle -> { views, interactions }
  const domScores = new Map();     // handle -> { n, ts, s:{ 方向key: 命中推文条数 } }
  let hist = {};                  // handle -> [[ts, followers], ...]
  /* v1.9.110：内存缓存封顶。落盘侧早有 HIST_MAX_USERS 上限，内存这几个 Map/Set
   * 却只增不减，长时间刷时间线必然越开越卡。decorateAll 与 ingest 双路修剪：
   * 超限删最旧条目（Map/Set 迭代序即插入序）。只写不读的 authorTweets
   * （存整条推文文本）已整表删除，不再保留死缓存。 */
  const MEM_CAPS = [[users, 6000], [stats, 6000], [tweetSeen, 20000], [domScores, 6000]];
  function pruneMem() {
    // hist 落盘侧 doSave 才修剪；storage 不可用/保存未触发时内存侧同样封顶
    const histKeys = Object.keys(hist);
    if (histKeys.length > HIST_MAX_USERS) {
      for (const h of histKeys.slice(0, histKeys.length - HIST_MAX_USERS)) delete hist[h];
    }
    for (const [m, capN] of MEM_CAPS) {
      if (m.size <= capN) continue;
      let ex = m.size - capN;
      for (const k of m.keys()) { if (ex-- <= 0) break; m.delete(k); }
    }
  }

  let S = null;                   // 设置（读完存储后才渲染）
  let settingsVer = 0;
  let histDirty = false;
  let domDirty = false;
  const pending = [];             // 设置读完前收到的数据包

  const storage = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;

  /* ---------- 设置 ---------- */
  function init() {
    SET.getSettings((s) => { S = s; applyFromStorage(); flush(); });
    SET.onSettings((s) => {
      S = s; settingsVer++;
      flush();
      scheduleRender();
    });
    try { window.addEventListener('xam-license-change', () => { settingsVer++; scheduleRender(); }); } catch (e) {}
  }
  /* FL-STORAGE-PURE-START —— 第五轮 C：存储畸形值归一化（供 tests 切片）。
   * 导入备份对 fl_hist/fl_dom 只做通用 sanitize，{alice:5}/{bob:null}
   * 这类形状可原样落盘；此前读取 v[0]/Object.values(v[1]) 直接抛错、
   * recordHistory 对非数组 arr.push 抛错、doSave 排序对空数组取 [0]
   * 抛错，账号情报整模块在每次刷页时崩。归一化后只留合法形状，
   * 畸形条目丢弃降级为「无历史」，不崩、不洗成假数据。 */
  function normFlHist(raw, now) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    const t = (typeof now === 'number' && isFinite(now) && now > 0) ? now : Date.now();
    for (const h of Object.keys(raw).slice(-HIST_MAX_USERS)) {
      if (h === '__proto__' || h === 'constructor' || h === 'prototype') continue; // 第十七轮 C：原型键不改 out 原型
      const arr = raw[h];
      if (!Array.isArray(arr)) continue;
      const pts = [];
      for (const p of arr.slice(-HIST_MAX_POINTS)) {
        // 第十四轮 C：未来点（recordHistory 间隔判定被其压制、delta 基准错位）
        // 与超大粉丝数（delta 显示天文负数）丢弃；乱序点排序后同刻去重。
        if (Array.isArray(p) && typeof p[0] === 'number' && isFinite(p[0]) && p[0] > 0 && p[0] <= t + 5 * 60000 &&
            typeof p[1] === 'number' && isFinite(p[1]) && p[1] >= 0 && p[1] <= 1e10) pts.push([p[0], p[1]]);
      }
      pts.sort((a, b) => a[0] - b[0]);
      const dedup = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0]);
      if (dedup.length) out[h] = dedup;
    }
    return out;
  }
  function normFlDom(raw) {
    const out = new Map();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const h of Object.keys(raw).slice(-HIST_MAX_USERS)) {
      if (h === '__proto__' || h === 'constructor' || h === 'prototype') continue;
      const v = raw[h];
      if (!Array.isArray(v) || !v[1] || typeof v[1] !== 'object' || Array.isArray(v[1])) continue;
      const s = {};
      let n = 0;
      for (const k of Object.keys(v[1]).slice(0, 64)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        const c = v[1][k];
        if (typeof c === 'number' && isFinite(c) && c > 0 && c <= 1e6) { s[k] = c; n += c; } // 第十四轮 C：方向计数上限
      }
      if (!n) continue;
      // 第十四轮 C：未来 ts 不冒充最新方向分（applyFromStorage 按 ts 新者胜）
      out.set(h, { ts: (typeof v[0] === 'number' && isFinite(v[0]) && v[0] > 0 && v[0] <= Date.now() + 5 * 60000) ? v[0] : 0, s: s, n: n });
    }
    return out;
  }
  /* 第十轮 D：配额拒写时淘汰最旧一半（纯函数供 tests 切片）。
   * 粉丝历史/方向分是可重采缓存，降级顺序里先砍它保用户数据；
   * hist 按末点时间、dom 按 ts，保留较新一半，原地修改。 */
  function pruneFlHalf(histObj, domMap) {
    const hs = Object.keys(histObj || {});
    if (hs.length > 1) {
      const lastTs = (h) => { const a = histObj[h]; const q = Array.isArray(a) ? a[a.length - 1] : null; return (Array.isArray(q) && isFinite(q[0])) ? q[0] : 0; };
      hs.sort((a, b) => lastTs(a) - lastTs(b)).slice(0, Math.floor(hs.length / 2)).forEach((h) => delete histObj[h]);
    }
    if (domMap && domMap.size > 1) {
      const rows = [...domMap.entries()].sort((a, b) => (a[1].ts || 0) - (b[1].ts || 0));
      rows.slice(0, Math.floor(rows.length / 2)).forEach(([h]) => domMap.delete(h));
    }
  }
  /* FL-STORAGE-PURE-END */
  let flLoadFailed = false; // 读盘失败时禁止 doSave 整包覆盖存量（同 translate flush 口径）
  let flLoaded = false; // 第十轮 D：载入完成前 doSave 同样禁止整包覆盖（pagehide 早于 get 回调）
  function applyFromStorage() {
    if (!storage) { hist = {}; flLoaded = true; return; }
    storage.get([HIST_KEY, DOM_KEY], (res) => {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) { flLoadFailed = true; return; }
      // 第十轮 D：载入前已记录的本页新点并入存量，不被整包赋值冲掉
      const preHist = hist;
      hist = normFlHist(res && res[HIST_KEY]);
      for (const h of Object.keys(preHist)) {
        const seen = new Set((hist[h] || []).map((q) => q[0]));
        const fresh = (preHist[h] || []).filter((q) => Array.isArray(q) && !seen.has(q[0]));
        if (fresh.length) { hist[h] = (hist[h] || []).concat(fresh).sort((a, b) => a[0] - b[0]).slice(-HIST_MAX_POINTS); histDirty = true; }
      }
      for (const [h, v] of normFlDom(res && res[DOM_KEY])) {
        const cur = domScores.get(h);
        if (!cur || (v.ts || 0) > (cur.ts || 0)) domScores.set(h, v); // 本页更新的方向分不被旧存量覆盖
      }
      flLoaded = true;
      if (histDirty || domDirty) scheduleSave();
    });
  }

  /* ---------- 历史与持久化 ---------- */
  function recordHistory(u, now) {
    if (!S.flHistory || !licPro()) return;
    if (!Array.isArray(hist[u.handle])) hist[u.handle] = []; // 第五轮 C：纵深，畸形存量不进 push
    const arr = hist[u.handle];
    const last = arr[arr.length - 1];
    if (last && now - last[0] < HIST_MIN_GAP) return;
    arr.push([now, u.followers]);
    if (arr.length > HIST_MAX_POINTS) arr.shift();
    histDirty = true;
  }
  let saveTimer = null;
  function doSave(quotaRetries) {
    saveTimer = null;
    if (!storage) return;
    if (flLoadFailed) { histDirty = false; domDirty = false; return; } // 读失败：本页新记录不落盘，保盘上存量不被空包覆盖
    if (!flLoaded) { saveTimer = setTimeout(() => doSave(quotaRetries), 2000); return; } // 第十轮 D：载入未完成不整包覆盖，延后到载入后合并落盘
    const out = {};
    const histWasDirty = histDirty, domWasDirty = domDirty;
    if (histDirty) {
      histDirty = false;
      const handles = Object.keys(hist);
      if (handles.length > HIST_MAX_USERS) {
        const lastTs = (h) => { const a = hist[h]; const p = Array.isArray(a) ? a[a.length - 1] : null; return (Array.isArray(p) && isFinite(p[0])) ? p[0] : 0; }; // 第五轮 C：空/畸形条目排序不抛错
        handles.sort((a, b) => lastTs(a) - lastTs(b))
          .slice(0, handles.length - HIST_MAX_USERS).forEach((h) => delete hist[h]);
      }
      out[HIST_KEY] = hist;
    }
    if (domDirty) {
      domDirty = false;
      const rows = [...domScores.entries()].sort((a, b) => b[1].ts - a[1].ts).slice(0, HIST_MAX_USERS);
      const obj = {};
      for (const [h, v] of rows) obj[h] = [v.ts, v.s];
      out[DOM_KEY] = obj;
    }
    if (!Object.keys(out).length) return;
    try {
      storage.set(out, () => {
        const err = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) || null;
        if (!err) return;
        // 第十轮 D：写失败不再清脏静默丢。配额拒写淘汰最旧一半重试
        // （可重采缓存先降级）；非配额失败回填脏标记延时重试。
        if (histWasDirty) histDirty = true;
        if (domWasDirty) domDirty = true;
        const tries = (typeof quotaRetries === 'number' && quotaRetries > 0) ? quotaRetries : 0;
        if (/quota/i.test(String(err.message || err)) && tries < 3) {
          pruneFlHalf(histWasDirty ? hist : {}, domWasDirty ? domScores : null);
          doSave(tries + 1);
        } else if (!/quota/i.test(String(err.message || err))) {
          scheduleSave();
        } // 配额修剪三轮仍写不进：放弃本轮落盘，盘上旧存量原样保留
      });
    } catch (_) { if (histWasDirty) histDirty = true; if (domWasDirty) domDirty = true; }
  }
  function scheduleSave() { if (!storage || saveTimer) return; saveTimer = setTimeout(doSave, 20000); }
  function flushSave() { if (saveTimer) { clearTimeout(saveTimer); doSave(); } }
  document.addEventListener('visibilitychange', (e) => { if (e.isTrusted !== false && document.hidden) flushSave(); }); // 合成 visibilitychange 不落盘徽章缓存
  window.addEventListener('pagehide', (e) => { if (e.isTrusted !== false) flushSave(); }); // 合成 pagehide 同上（真实离页为 trusted）

  /* ---------- 数据包处理 ---------- */
  function flush() {
    while (pending.length) handleMessage(pending.shift());
    scheduleRender();
  }

  // inject.js 直接给出结构化数据（用户 / 推文 / 关系），无需再解析原始 GraphQL 文本
  function handleMessage(msg) {
    pruneMem(); // decorateAll 在排除路由提前返回不修剪，ingest 侧兜底封顶
    if (Array.isArray(msg.users)) handleUsers(msg.users);
    if (Array.isArray(msg.items)) handleItems(msg.items);
    if (Array.isArray(msg.rels)) handleRels(msg.rels);
    if (histDirty || domDirty) scheduleSave();
  }

  function mergeUser(u) {
    const h = String(u.handle).toLowerCase();
    const cur = users.get(h) || { handle: h, name: '', avatar: '', followers: null, following: null, tweets: null, createdAt: null, bio: '', followedBy: null, iFollow: null };
    // 第三十八轮 C：摄入守卫——NaN/Infinity/负数计数此前 typeof number 直通，
    // 粉丝数变 NaN 后徽标显示「— 粉丝」、历史落 [now,NaN] 毒点；非字符串
    // name/avatar/createdAt 直达悬停卡。只认有限非负数与字符串/毫秒数。
    if (typeof u.name === 'string' && u.name) cur.name = u.name;
    if (typeof u.avatar === 'string' && u.avatar) cur.avatar = u.avatar;
    if (Number.isFinite(u.fc) && u.fc >= 0) cur.followers = u.fc;
    if (Number.isFinite(u.following) && u.following >= 0) cur.following = u.following;
    if (Number.isFinite(u.tweets) && u.tweets >= 0) cur.tweets = u.tweets;
    if ((typeof u.createdAt === 'string' && u.createdAt) || (Number.isFinite(u.createdAt) && u.createdAt > 0)) cur.createdAt = u.createdAt;
    if (typeof u.bio === 'string' && u.bio) cur.bio = u.bio;
    if (u.rel && typeof u.rel === 'object') {
      if (u.rel.fb === true || u.rel.fb === false) cur.followedBy = u.rel.fb;
      if (u.rel.f === true || u.rel.f === false) cur.iFollow = u.rel.f;
    }
    if (u.followedBy === true || u.followedBy === false) cur.followedBy = u.followedBy;
    if (u.iFollow === true || u.iFollow === false) cur.iFollow = u.iFollow;
    users.set(h, cur);
    return cur;
  }
  function handleUsers(list) {
    const now = Date.now();
    for (const u of list) {
      if (!u || !u.handle) continue;
      const merged = mergeUser(u);
      if (typeof merged.followers === 'number') recordHistory(merged, now);
    }
  }
  function handleRels(list) {
    for (const r of list) {
      if (!r || !r.handle) continue;
      const h = String(r.handle).toLowerCase();
      const cur = users.get(h) || { handle: h, name: '', avatar: '', followers: null, following: null, tweets: null, createdAt: null, bio: '', followedBy: null, iFollow: null };
      if (r.fb === true || r.fb === false) cur.followedBy = r.fb;
      if (r.f === true || r.f === false) cur.iFollow = r.f;
      users.set(h, cur);
    }
  }
  function handleItems(list) {
    const now = Date.now();
    for (const t of list) {
      if (!t || !t.handle) continue;
      const h = String(t.handle).toLowerCase();
      if (!users.has(h)) users.set(h, { handle: h, name: typeof t.name === 'string' ? t.name : '', avatar: typeof t.avatar === 'string' ? t.avatar : '', followers: (Number.isFinite(t.fc) && t.fc >= 0 ? t.fc : null), following: null, tweets: null, createdAt: null, bio: '', followedBy: null, iFollow: null });
      if (typeof t.id !== 'string' && typeof t.id !== 'number') continue; // 缺 id 此前 String(undefined) 全表撞一个键、后续推文全被去重吞掉
      const id = String(t.id);
      if (tweetSeen.has(id)) continue;
      tweetSeen.add(id);
      const viewsKnown = Number.isFinite(t.views) && t.views >= 0; // NaN 浏览量此前毒化 stats 合计、互动率永为样本不足
      const views = viewsKnown ? t.views : 0;
      const counts = (t.counts && typeof t.counts === 'object') ? t.counts : null;
      const interactions = counts
        ? (numOr0(counts.like) + numOr0(counts.rt) + numOr0(counts.rep) + numOr0(counts.quote))
        : 0;
      const st = stats.get(h) || { views: 0, interactions: 0 };
      st.views += views; if (viewsKnown) st.interactions += interactions; stats.set(h, st); // 未知浏览量不进互动率分子防虚高
      if (S.flTags && S.flTags.domain && t.txt) {
        const keys = P.tweetDomains(t.txt, licPro() ? S.flCustomDomains : '');
        if (keys.length) {
          const d = domScores.get(h) || { n: 0, ts: 0, s: {} };
          for (const k of keys) d.s[k] = (d.s[k] || 0) + 1;
          d.n += keys.length; d.ts = Date.now();
          domScores.set(h, d); domDirty = true;
        }
      }
    }
  }
  const numOr0 = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

  /* ---------- 渲染 ---------- */
  function handleOf(container) {
    const links = container.querySelectorAll('a[role="link"][href^="/"]');
    for (const a of links) {
      const m = (a.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]{1,15})$/);
      if (m && a.textContent.trim().startsWith('@')) return m[1].toLowerCase();
    }
    return null;
  }

  function buildBadge(handle, compact) {
    const u = users.get(handle);
    if (!u) return null;
    const stat = stats.get(handle);
    const doms = (S.flTags && S.flTags.domain) ? P.pickDomains(u.bio, (domScores.get(handle) || {}).s, licPro() ? S.flCustomDomains : '') : [];
    const list = P.tags(u, stat, Date.now(), { tags: S.flTags, customDomains: licPro() ? S.flCustomDomains : '' }, { domain: doms[0] || null });

    const wrap = document.createElement('span');
    wrap.className = 'xamfl-badge'; wrap.setAttribute('data-xam-owned', '1');
    wrap.dataset.flHandle = handle;

    // 徽标上的事件不让冒泡给 X，避免触发 X 自己的资料悬浮卡
    for (const ev of ['mouseover', 'mouseout', 'pointerover', 'pointerout', 'mousemove', 'pointermove']) {
      wrap.addEventListener(ev, (e) => e.stopPropagation());
    }
    /* 徽章悬停卡守卫：拖拽中/合成 mouseenter 不弹（light DOM 自守）；
     * click toggle 浮层供触屏开合，合成 Enter/Space 不开悬停卡（light DOM 自守），
     * IME 组词/已处理/长按 repeat 不连翻 toggle。 */
    const keyToggleOk = (ev) => !ev.isComposing && ev.keyCode !== 229
      && ev.isTrusted !== false && !ev.defaultPrevented && !ev.repeat;
    wrap.addEventListener('mouseenter', (ev) => { if (!ev.buttons && ev.isTrusted !== false) showTip(wrap); });
    wrap.setAttribute('role', 'button');
    wrap.tabIndex = 0;
    wrap.setAttribute('aria-label', '@' + handle);
    const badgeToggle = (ev) => {
      if (ev.type === 'click' && ev.isTrusted === false) return; // 合成 click 不开悬停卡（键盘 keydown 已守卫直调，同 content 粉丝徽章）
      ev.preventDefault(); ev.stopPropagation();
      const tt = globalThis.XAM && globalThis.XAM.tooltip;
      if (tt && tt.isShownFor && tt.isShownFor(wrap)) tt.hide(); else showTip(wrap);
    };
    wrap.addEventListener('click', badgeToggle);
    wrap.addEventListener('keydown', (ev) => {
      if (!keyToggleOk(ev)) return;
      if (ev.key === 'Enter' || ev.key === ' ') badgeToggle(ev);
    });
    wrap.addEventListener('mouseleave', (ev) => {
      if (ev.isTrusted === false) return; // 合成 mouseleave 不关悬停卡
      // 离开走 260ms 延迟关 + 安全走廊（与流速徽章同口径），
      // 斜移向悬停卡不误关。
      const tt = globalThis.XAM && globalThis.XAM.tooltip;
      if (tt && tt.leave) tt.leave(ev);
      else if (tt && tt.hideDelayed) tt.hideDelayed(260);
      else hideTip();
    });

    let any = false;
    if (S.flFollowerBadge && typeof u.followers === 'number') {
      const main = document.createElement('span');
      main.className = 'xamfl-main' + (S.flTierColors ? ' t' + P.tier(u.followers) : '');
      main.textContent = `${P.fmt(u.followers)}${t(' 粉丝')}`;
      wrap.append(main); any = true;
    }
    if (S.flShowRatio && u.following > 0) {
      const r = document.createElement('span');
      r.className = 'xamfl-ratio';
      r.textContent = `${t('比 ')}${P.fmtRatio(P.ratioOf(u))}`;
      wrap.append(r); any = true;
    }
    const maxTags = S.flMaxTags | 0;
    for (const t of list.slice(0, maxTags)) {
      const el = document.createElement('span');
      el.className = 'xamfl-tag ' + t.cls;
      el.textContent = t.text;
      if (t.dom) {
        el.dataset.dom = t.dom;
        if (t.dom.indexOf('custom') === 0) {  // 自定义方向：按名字算固定色相
          let h = 0;
          for (const ch of t.text) h = (h * 31 + ch.charCodeAt(0)) % 360;
          el.style.background = `hsl(${h}, 62%, 40%)`;
          el.style.color = '#fff';
        }
      }
      wrap.append(el); any = true;
    }
    if (!any) return null;
    return { wrap, list };
  }

  function sigOf(handle, compact) {
    const u = users.get(handle), s = stats.get(handle);
    const d = domScores.get(handle);
    return [handle, u.followers, u.following, s ? s.views : 0, u.followedBy, u.iFollow,
      settingsVer, compact ? 1 : 0, S.flMaxTags, S.flLayout, d ? d.n : 0,
      S.flFollowerBadge ? 1 : 0, S.flShowRatio ? 1 : 0, S.flTierColors ? 1 : 0,
      (licPro() ? S.flCustomDomains : '') || ''].join('|');
  }

  // 头部整行：名字区 + 其它小标 + 菜单
  function headerRow(un) {
    const row = un.parentElement && un.parentElement.parentElement && un.parentElement.parentElement.parentElement;
    const host = row && row.parentElement;
    if (!row || !host) return null;
    const rs = getComputedStyle(row), hs = getComputedStyle(host);
    return rs.display === 'flex' && rs.flexDirection === 'row' && hs.flexDirection === 'column' ? row : null;
  }
  function crowded(un, badge) {
    for (const n of un.querySelectorAll('*')) {
      if (n === badge || badge.contains(n)) continue;
      if (n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1) return true;
    }
    return false;
  }
  function placeBelow(un, badge) {
    const row = headerRow(un);
    if (!row) return null;
    // v1.9.64：headerRow 只按「向上三层 + flex 方向」猜，帖子详情 / 评论区层级不同，
    // 可能命中 X 的布局外层容器。若把徽标行插到 article 之外，X 虚拟列表回收推文时
    // 带不走它，滚动久了就会在页面左边缘堆出几十行孤儿徽标。
    // 因此只在推文容器内部另起一行；找不到就返回 null，由调用方回退到行内挂载。
    // 注意 row.after(line) 的落点是 row 的父节点，必须保证该父节点也在 article 内，
    // 否则 row 恰好等于 article 时，行仍会被插到推文外面。
    const art = un.closest && un.closest('article');
    const host = row.parentElement;
    if (!art || !host || !art.contains(host)) return null;
    // 2027-01-02：若内容侧已建共享操作条（发N / 流速 / 参考本文创作），
    // 直接把关注者徽章放进同一条，避免第二行割裂。
    const shared = typeof art.querySelector === 'function' ? art.querySelector('.xam-actions-row') : null;
    if (shared && shared.closest && shared.closest('article') === art) {
      shared.insertBefore(badge, shared.firstChild);
      return null;
    }
    const line = document.createElement('div');
    line.className = 'xamfl-line'; line.setAttribute('data-xam-owned', '1');
    line.append(badge);
    row.after(line);
    return line;
  }

  const placed = new WeakMap();   // User-Name 元素 -> { badge, line, sig }
  function decorateTweet(un) {
    const handle = handleOf(un);
    if (!handle || !users.has(handle)) return;
    const sig = sigOf(handle, false);
    const rec = placed.get(un);
    if (rec && rec.badge.isConnected && rec.sig === sig) return;
    if (rec) { rec.badge.remove(); if (rec.line) rec.line.remove(); }
    const built = buildBadge(handle, false);
    if (!built) return;
    let line = null;
    const artEl = un.closest && un.closest('article');
    const sharedRow = artEl && typeof artEl.querySelector === 'function' ? artEl.querySelector('.xam-actions-row') : null;
    if (sharedRow) {
      sharedRow.insertBefore(built.wrap, sharedRow.firstChild);
    } else if (S.flLayout === 'below') {
      line = placeBelow(un, built.wrap);
      // placeBelow 命中共享操作条时返回 null（徽章已搬进第二行），不能当失败再塞回名字行
      if (!line && !(built.wrap.closest && built.wrap.closest('.xam-actions-row'))) un.append(built.wrap);
    } else {
      un.append(built.wrap);
      if (S.flLayout === 'auto' && crowded(un, built.wrap)) line = placeBelow(un, built.wrap);
    }
    placed.set(un, { badge: built.wrap, line, sig });
  }

  // 关注 / 粉丝列表里的用户行
  function decorateCell(cell) {
    const handle = handleOf(cell);
    if (!handle || !users.has(handle)) return;
    const compact = !!cell.closest('[data-testid="sidebarColumn"]');
    const sig = sigOf(handle, compact);
    const old = cell.querySelector('.xamfl-badge');
    if (old && old.dataset.flHandle === handle && old.dataset.flSig === sig) return;
    if (old) old.remove();
    const built = buildBadge(handle, compact);
    if (!built) { cell.classList.remove('xamfl-dim'); return; } // 第四轮 B：无徽章不留低质变暗残留
    built.wrap.dataset.flSig = sig;
    const nameLink = [...cell.querySelectorAll('a[role="link"]')]
      .find((a) => /^\/[A-Za-z0-9_]{1,15}$/.test(a.getAttribute('href') || ''));
    const anchor = (nameLink && (nameLink.closest('[dir="ltr"]') || nameLink).parentElement) || cell;
    anchor.append(built.wrap);
    cell.classList.toggle('xamfl-dim', licPro() && S.flDimLowQuality && P.shouldDim(built.list));
  }

  // v1.9.64：X 虚拟列表会回收/重建 article，徽标行若留在推文之外就成了孤儿，
  // 旧的 placed 记录以 User-Name 元素为键，节点被回收后再也无人认领。
  // 每轮扫描前统一清掉「不在任何有效宿主内」的残骸，避免随滚动无限累积。
  const FL_HOST_SEL = 'article, [data-testid="UserCell"], [data-testid="UserName"]';
  function pruneOrphans() {
    document.querySelectorAll('.xamfl-line').forEach((l) => {
      if (l.closest && !l.closest(FL_HOST_SEL)) l.remove();
    });
    document.querySelectorAll('.xamfl-badge').forEach((b) => {
      if (b.closest && !b.closest(FL_HOST_SEL)) b.remove();
    });
  }

  let pruneOrphansAt = 0;
  function decorateAll(dirty) {
    if (!S || !S.flEnabled) { cleanup(); return; }
    // 无侧栏/文章页不装饰：切入即清徽章
    const NO_DECORATE_ROUTE = /^\/(i\/account_analytics|i\/jf\/|settings\/|messages|compose\/articles|articles)(\/|$)/;
    if (NO_DECORATE_ROUTE.test(location.pathname || '')) { cleanup(); return; }
    pruneMem();
    // r42：孤儿清理是 2 次全文档 querySelectorAll，此前每批脏扫描都跑；
    // 脏集路径节流 2s（全量照常），孤儿徽章最迟 2s 清掉不影响滚动。
    // r54b 滚动中孤儿清理顺延
    if (!dirty || (Date.now() - pruneOrphansAt > 2000 && !scrollingNow())) { pruneOrphansAt = Date.now(); pruneOrphans(); }
    // 推文作者（信息流）
    const arts = [];
    for (const a of (dirty ? Array.from(dirty).filter((x)=>x&&x.isConnected) : document.querySelectorAll('article[data-testid="tweet"]'))) {
      // r42：脏集里已挂徽章的推文跳过 rect 布局读与重复装饰，
      // 签名刷新由全量扫描（2.5s 兜底/数据变化）完成。
      if (dirty && a.querySelector && a.querySelector('.xamfl-badge')) continue;
      const r = a.getBoundingClientRect();
      if (r.bottom < -600 || r.top > window.innerHeight + 600) continue;   // 视口外很远的不装饰
      arts.push(a);
    }
    for (const a of arts) {
      const un = a.querySelector('[data-testid="User-Name"]');
      if (un) decorateTweet(un);
    }
    if (!dirty || !dirty.size) {
      document.querySelectorAll('[data-testid="UserCell"]').forEach(decorateCell);
      document.querySelectorAll('[data-testid="UserName"]').forEach(decorateTweet);
    }
  }

  function cleanup() {
    document.querySelectorAll('.xamfl-badge').forEach((b) => b.remove());
    document.querySelectorAll('.xamfl-dim').forEach((c) => c.classList.remove('xamfl-dim'));
    document.querySelectorAll('.xamfl-line').forEach((l) => l.remove());
  }

  let timer = null;
  // S1-03 滚动判定统一查中央 XAM.isScrolling()，不再自挂 scroll 监听/lastScrollAt
  const scrollingNow = () => !!(window.XAM && window.XAM.isScrolling && window.XAM.isScrolling());
  function scheduleRender(dirty) {
    if (window.XAM && window.XAM.scanTask) { window.XAM.scanTask('follower', decorateAll, dirty && dirty.size ? 0 : 250, dirty === undefined ? null : dirty, (info) => (info && !info.full && info.dirtySize > 0 ? 0 : (scrollingNow() ? 200 : 0))); return; } // S1-03 中央滚动状态；脏集即时（行内徽章白名单，防停滚撑高）
    if (timer) return;
    // v1.9.110：防抖 60ms -> 250ms 且滚动后 350ms 内不扫（与 translate.js 同口径）。
    // 旧版快速滚动时每秒可触发十余次全文档扫描，正好在滚动最需要主线程时抢占。
    const wait = scrollingNow() ? 350 : 250; // S1-03
    timer = setTimeout(() => { timer = null; if (scrollingNow()) { scheduleRender(); return; } decorateAll(); }, wait);
  }

  // 只关心推文 / 用户行 / 个人主页头部的变动；我们自己插入的元素变动一律忽略
  const REL = 'article, [data-testid="UserCell"], [data-testid="UserName"], [data-testid="User-Name"]';
  function isOurs(n) { return n.nodeType === 1 && ((typeof n.className === 'string' && n.className.indexOf('xamfl-') >= 0)); }
  const OURS_SEL = '.xamfl-badge, .xamfl-line';
  const flObserve = (cb) => {   // v1.9.111：走共享总线（全页一个观察器），不可用时自建
    if (window.XAM && window.XAM.observeMutations) { window.XAM.observeMutations(cb); return; }
    new MutationObserver(cb).observe(document.documentElement, { childList: true, subtree: true }); // S1-16 回退：生产不可达（总线恒在），测试切片专用，登记到期 v1.9.286
  };
  flObserve((muts) => {
    if (S && !S.flEnabled) return;
    if (window.XAM && window.XAM.allOwnedMutations && window.XAM.allOwnedMutations(muts)) return; // 第四轮 A   // v1.9.110：功能关着时观察器直接歇着，别陪跑过滤逻辑
    for (const m of muts) {
      const t = m.target;
      if (t.nodeType === 1 && t.closest && t.closest(OURS_SEL)) continue;
      let hit = false;
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1 || isOurs(n)) continue;
        // r54b article 内增删直接命中
        if (n.matches && n.matches(REL) || (n.closest && n.closest('article')) || (n.querySelector && n.querySelector(REL))) { hit = true; break; }
      }
      if (!hit) for (const n of m.removedNodes) { if (isOurs(n) && t.isConnected) { hit = true; break; } }
      if (!hit && t.nodeType === 1 && t.closest && t.closest(REL)) { for (const n of m.addedNodes) if (n.nodeType === 1 && !isOurs(n)) { hit = true; break; } }
      if (hit) { scheduleRender(window.XAM && window.XAM.dirtyArticles ? window.XAM.dirtyArticles(muts) : null); return; }
    }
  });

  /* ---------- 悬停详情卡 ---------- */
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  function accountAge(createdAt, now) {
    // 秒级时间戳同 parse 层口径换算毫秒（此前落 1970 显示「56 年」）；
    // 无效/未来注册时间返回空，调用方不推空行。
    let ms = typeof createdAt === 'number' ? createdAt : Date.parse(createdAt);
    if (Number.isFinite(ms) && ms >= 1e9 && ms < 1e11) ms *= 1000;
    const d = new Date(ms);
    if (isNaN(d) || d.getTime() <= 0 || d.getTime() > now + 86400000) return '';
    const nd = new Date(now);
    let months = (nd.getFullYear() - d.getFullYear()) * 12 + nd.getMonth() - d.getMonth() - (nd.getDate() < d.getDate() ? 1 : 0);
    months = Math.max(0, months);
    const y = Math.floor(months / 12), m = months % 12;
    const span = y > 0 ? `${y}${t(' 年')}${m ? ` ${m}${t(' 个月')}` : ''}` : `${m}${t(' 个月')}`;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')} · ${span}`;
  }
  function tipHtml(handle) {
    const u = users.get(handle);
    if (!u) return '';
    const now = Date.now();
    const stat = stats.get(handle);
    const er = P.engagementOf(stat);
    const rows = [];
    const F = (S && S.flCardFields) || {};   // 字段开关：未配置时全开（旧设置兼容）
    const on = (k) => F[k] !== false;
    if (on('followers') && typeof u.followers === 'number') rows.push([t('粉丝'), u.followers.toLocaleString('en-US')]);
    if (on('following') && typeof u.following === 'number') rows.push([t('关注'), u.following.toLocaleString('en-US')]);
    if (on('ratio') && typeof u.followers === 'number' && typeof u.following === 'number') rows.push([t('粉丝/关注比'), P.fmtRatio(P.ratioOf(u))]);
    if (on('tweets') && u.tweets !== null && u.tweets !== undefined) rows.push([t('推文数'), Number(u.tweets).toLocaleString('en-US')]);
    if (on('created') && u.createdAt) { const age = accountAge(u.createdAt, now); if (age) rows.push([t('注册'), age]); }
    if (on('engagement')) rows.push([t('互动率'), er === null ? '<span class="dim">' + t('样本不足(需浏览量合计 ≥ 2000)') + '</span>' : `${(er * 100).toFixed(2)}%`]);
    if (on('delta') && S.flHistory && licPro()) {
      const d = P.deltaFrom(hist[handle], (typeof u.followers === 'number' ? u.followers : 0), now);
      if (d) {
        const sign = d.diff > 0 ? '+' : d.diff < 0 ? '' : '±';
        const cls = d.diff > 0 ? 'up' : d.diff < 0 ? 'down' : '';
        const pct = d.base > 0 ? ` (${sign}${((d.diff / d.base) * 100).toFixed(1)}%)` : '';
        rows.push([`${t('近 ')}${d.days}${t(' 天')}`, `<span class="${cls}">${sign}${d.diff.toLocaleString('en-US')}${pct}</span>`]);
      } else if (typeof u.followers === 'number') {
        rows.push([t('变化'), '<span class="dim">' + t('已开始记录，明日显示') + '</span>']);
      }
    }
    if (on('domain') && S.flTags && S.flTags.domain) {
      const doms = P.pickDomains(u.bio, (domScores.get(handle) || {}).s, licPro() ? S.flCustomDomains : '').slice(0, 2);
      rows.push([t('内容方向'), doms.length ? doms.map((x) => esc(x.name)).join(' · ') : '<span class="dim">' + t('还看不出(多刷几条 TA 的推文)') + '</span>']);
    }
    const rel = (u.followedBy && u.iFollow) ? t('互相关注') : u.followedBy ? t('TA 关注了你') : u.iFollow ? t('你关注了 TA') : '';
    if (rel) rows.push([t('关系'), rel]);
    return { layout: 'card', headline: '@' + handle, avatar: u.avatar || '', rows: rows };
  }
  function showTip(badge) {
    if (!S || !S.flHoverCard) return;
    const c = tipHtml(badge.dataset.flHandle);
    if (c && window.XAM && globalThis.XAM.tooltip) globalThis.XAM?.tooltip?.show(badge, c);
  }
  function hideTip() { if (window.XAM && globalThis.XAM.tooltip) globalThis.XAM?.tooltip?.hide(); }
  // 滚动收起由 tooltip-core 统一处理

  /* ---------- 样式 ---------- */
  function injectStyles() {
    if (document.getElementById('xamfl-style')) return;
    const css = `
.xamfl-badge { display:inline-flex; align-items:center; flex-wrap:nowrap; white-space:nowrap; gap:4px; flex:none; margin-left:6px; font-size:12px; line-height:1; vertical-align:middle; cursor:default; }
.xamfl-badge > * { flex:none; white-space:nowrap; cursor:default; }
.xamfl-line { margin:1px 0 3px; }
.xamfl-line .xamfl-badge { margin-left:0; }
.xamfl-main { padding:2px 7px; border-radius:999px; background:rgba(29,155,240,0.12); color:rgb(29,155,240); font-weight:700; }
.xamfl-main.t0 { background:rgba(113,118,123,0.16); color:rgb(113,118,123); }
.xamfl-main.t1 { background:rgba(29,155,240,0.13); color:rgb(29,155,240); }
.xamfl-main.t2 { background:rgba(0,186,124,0.15); color:rgb(0,160,108); }
.xamfl-main.t3 { background:rgba(255,159,10,0.18); color:rgb(214,126,0); }
.xamfl-main.t4 { background:linear-gradient(135deg,rgba(249,24,128,0.18),rgba(255,159,10,0.18)); color:rgb(226,22,116); }
.xamfl-ratio { padding:2px 5px; border-radius:4px; border:1px solid rgba(113,118,123,0.35); color:rgb(113,118,123); font-variant-numeric:tabular-nums; }
.xamfl-tag { padding:2px 5px; border-radius:4px; background:rgba(113,118,123,0.18); color:rgb(113,118,123); }
.xamfl-tag.hi { background:rgba(0,186,124,0.15); color:rgb(0,150,100); }
.xamfl-tag.warn { background:rgba(249,24,128,0.12); color:rgb(220,30,110); }
/* 内容方向：实心底 + 白字，每个方向一种颜色 */
.xamfl-tag.dom { background:#0284c7; color:#fff; font-weight:600; }
.xamfl-tag.dom[data-dom="code"] { background:#4f46e5; }
.xamfl-tag.dom[data-dom="agent"] { background:#0d9488; }
.xamfl-tag.dom[data-dom="video"] { background:#e11d48; }
.xamfl-tag.dom[data-dom="design"] { background:#c026d3; }
.xamfl-tag.dom[data-dom="model"] { background:#2563eb; }
.xamfl-tag.dom[data-dom="biz"] { background:#ea580c; }
.xamfl-tag.dom[data-dom="tools"] { background:#0891b2; }
.xamfl-tag.dom[data-dom="creator"] { background:#4d7c0f; }
.xamfl-tag.dom[data-dom="invest"] { background:#b45309; }
.xamfl-tag.dom[data-dom="web3"] { background:#7c3aed; }
.xamfl-tag.dom[data-dom="product"] { background:#db2777; }
.xamfl-tag.dom[data-dom="life"] { background:#64748b; }
.xamfl-tag.dom[data-dom="ai"] { background:#334155; }
.xamfl-tag.dom[data-dom="model"] { background:#2563eb; }
.xamfl-tag.rel { background:rgba(120,86,255,0.15); color:rgb(120,86,255); }
[data-testid="UserCell"].xamfl-dim { opacity:0.45; transition:opacity 0.15s; }
[data-testid="UserCell"].xamfl-dim:hover { opacity:1; }
@media (prefers-reduced-motion: reduce) { [data-testid="UserCell"].xamfl-dim { transition: none; } }
`;
    const st = document.createElement('style');
    st.id = 'xamfl-style';
    st.textContent = css;
    document.documentElement.appendChild(st);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    injectStyles();
    // 路由即时同步：切入无侧栏/文章页立刻清徽章（decorateAll
    // 内门控），不等 mutation 触发；路径未变即返回，伪造/重复
    // 路由消息不触发徽章重绘。
    let flLastRoutePath = location.pathname;
    const flRouteChanged = () => {
      if (location.pathname === flLastRoutePath) return false;
      flLastRoutePath = location.pathname;
      return true;
    };
    window.addEventListener('message', (e) => {
      if (e.source !== window || !e.data || e.data.source !== '__XAM_ROUTE__') return;
      if (!flRouteChanged()) return;
      scheduleRender();
    });
    window.addEventListener('message', (e) => {
      if (e.source !== window || !e.data || e.data.source !== '__XAM_TWEETS__') return;
      // round10 验章（同 archive-collect）：无章/错章不进 pending 缓存
      const __n = window.XAM && window.XAM.ingestNonce;
      if (!__n || e.data.nonce !== __n) return;
      const msg = { users: e.data.users, items: e.data.items, rels: e.data.rels };
      if (!S) { pending.push(msg); if (pending.length > 50) pending.splice(0, pending.length - 50); return; } // 设置读完前先缓存，有界丢最旧（同 inject ingestQueue 口径）
      if (!S.flEnabled) return;                          // 总开关关着：丢弃，不解析不记录
      handleMessage(msg);
      scheduleRender();
    });
  }
  if (document.readyState === 'loading') {
    // 合成 DOMContentLoaded 不抢跑/不吃掉 once（同 content 口径：document
    // 未解析完时 injectStyles 挂载点可能未就绪，once 被吃后不再补跑）
    const onBootReady = (e) => {
      if (e && e.isTrusted === false) return;
      document.removeEventListener('DOMContentLoaded', onBootReady);
      boot();
    };
    document.addEventListener('DOMContentLoaded', onBootReady);
  }
  else boot();
  init();
})();
