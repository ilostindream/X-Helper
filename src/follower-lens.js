/* 用户透镜 · 渲染层（已本地化并接入本扩展设置）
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
  const P = (window.XAM && window.XAM.FLParse) || null;
  const SET = (window.XAM && window.XAM.settings) || null;
  if (!P || !SET) return;

  const HIST_KEY = 'xam_fl_hist';
  const DOM_KEY = 'xam_fl_dom';
  const HIST_MAX_USERS = 3000;
  const HIST_MAX_POINTS = 24;
  const HIST_MIN_GAP = 6 * 3600e3;

  const users = new Map();        // handle -> 完整用户画像
  const tweetSeen = new Set();    // 去重，避免同一条推文重复累计
  const stats = new Map();        // handle -> { views, interactions }
  const authorTweets = new Map();  // handle -> Map(推文 id -> { views, createdAt, text })
  const domScores = new Map();     // handle -> { n, ts, s:{ 方向key: 命中推文条数 } }
  let hist = {};                  // handle -> [[ts, followers], ...]
  /* v1.9.110：内存缓存封顶。落盘侧早有 HIST_MAX_USERS 上限，内存这几个 Map/Set
   * 却只增不减（authorTweets 还存整条推文文本），长时间刷时间线必然越开越卡。
   * 在 decorateAll 里顺带修剪：超限删最旧条目（Map/Set 迭代序即插入序）。 */
  const MEM_CAPS = [[users, 6000], [stats, 6000], [authorTweets, 3000], [tweetSeen, 20000], [domScores, 6000]];
  function pruneMem() {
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
  }
  function applyFromStorage() {
    if (!storage) { hist = {}; return; }
    storage.get([HIST_KEY, DOM_KEY], (res) => {
      hist = (res && res[HIST_KEY]) || {};
      const saved = (res && res[DOM_KEY]) || {};
      for (const h in saved) {
        const v = saved[h];
        domScores.set(h, { ts: v[0], s: v[1], n: Object.values(v[1]).reduce((a, b) => a + b, 0) });
      }
    });
  }

  /* ---------- 历史与持久化 ---------- */
  function recordHistory(u, now) {
    if (!S.flHistory) return;
    const arr = hist[u.handle] || (hist[u.handle] = []);
    const last = arr[arr.length - 1];
    if (last && now - last[0] < HIST_MIN_GAP) return;
    arr.push([now, u.followers]);
    if (arr.length > HIST_MAX_POINTS) arr.shift();
    histDirty = true;
  }
  let saveTimer = null;
  function doSave() {
    saveTimer = null;
    if (!storage) return;
    const out = {};
    if (histDirty) {
      histDirty = false;
      const handles = Object.keys(hist);
      if (handles.length > HIST_MAX_USERS) {
        handles.sort((a, b) => hist[a][hist[a].length - 1][0] - hist[b][hist[b].length - 1][0])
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
    if (Object.keys(out).length) { try { storage.set(out); } catch (_) {} }
  }
  function scheduleSave() { if (!storage || saveTimer) return; saveTimer = setTimeout(doSave, 20000); }
  function flushSave() { if (saveTimer) { clearTimeout(saveTimer); doSave(); } }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
  window.addEventListener('pagehide', flushSave);

  /* ---------- 数据包处理 ---------- */
  function flush() {
    while (pending.length) handleMessage(pending.shift());
    scheduleRender();
  }

  // inject.js 直接给出结构化数据（用户 / 推文 / 关系），无需再解析原始 GraphQL 文本
  function handleMessage(msg) {
    if (Array.isArray(msg.users)) handleUsers(msg.users);
    if (Array.isArray(msg.items)) handleItems(msg.items);
    if (Array.isArray(msg.rels)) handleRels(msg.rels);
    if (histDirty || domDirty) scheduleSave();
  }

  function mergeUser(u) {
    const h = String(u.handle).toLowerCase();
    const cur = users.get(h) || { handle: h, name: '', avatar: '', followers: null, following: null, tweets: null, createdAt: null, bio: '', followedBy: null, iFollow: null };
    if (u.name) cur.name = u.name;
    if (u.avatar) cur.avatar = u.avatar;
    if (typeof u.fc === 'number') cur.followers = u.fc;
    if (typeof u.following === 'number') cur.following = u.following;
    if (typeof u.tweets === 'number') cur.tweets = u.tweets;
    if (u.createdAt) cur.createdAt = u.createdAt;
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
      if (!users.has(h)) users.set(h, { handle: h, name: t.name || '', avatar: t.avatar || '', followers: (typeof t.fc === 'number' ? t.fc : null), following: null, tweets: null, createdAt: null, bio: '', followedBy: null, iFollow: null });
      const id = String(t.id);
      if (tweetSeen.has(id)) continue;
      tweetSeen.add(id);
      const views = typeof t.views === 'number' ? t.views : 0;
      const counts = (t.counts && typeof t.counts === 'object') ? t.counts : null;
      const interactions = counts
        ? (numOr0(counts.like) + numOr0(counts.rt) + numOr0(counts.rep) + numOr0(counts.quote))
        : 0;
      const st = stats.get(h) || { views: 0, interactions: 0 };
      st.views += views; st.interactions += interactions; stats.set(h, st);
      let ai = authorTweets.get(h);
      if (!ai) authorTweets.set(h, (ai = new Map()));
      ai.set(id, { views, createdAt: t.ts ? new Date(t.ts).toISOString() : null, text: (typeof t.txt === 'string' ? t.txt : '') });
      if (S.flTags && S.flTags.domain && t.txt) {
        const keys = P.tweetDomains(t.txt, S.flCustomDomains);
        if (keys.length) {
          const d = domScores.get(h) || { n: 0, ts: 0, s: {} };
          for (const k of keys) d.s[k] = (d.s[k] || 0) + 1;
          d.n += keys.length; d.ts = Date.now();
          domScores.set(h, d); domDirty = true;
        }
      }
    }
  }
  const numOr0 = (v) => (typeof v === 'number' ? v : 0);

  /* ---------- 渲染 ---------- */
  function handleOf(container) {
    const links = container.querySelectorAll('a[role="link"][href^="/"]');
    for (const a of links) {
      const m = (a.getAttribute('href') || '').match(/^\/([A-Za-z0-9_]{1,15})$/);
      if (m && a.textContent.trim().startsWith('@')) return m[1].toLowerCase();
    }
    return null;
  }

  function buildBadge(handle, compact) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const u = users.get(handle);
    if (!u) return null;
    const stat = stats.get(handle);
    const doms = (S.flTags && S.flTags.domain) ? P.pickDomains(u.bio, (domScores.get(handle) || {}).s, S.flCustomDomains) : [];
    const list = P.tags(u, stat, Date.now(), { tags: S.flTags, customDomains: S.flCustomDomains }, { domain: doms[0] || null });

    const wrap = document.createElement('span');
    wrap.className = 'xamfl-badge';
    wrap.dataset.flHandle = handle;

    // 徽标上的事件不让冒泡给 X，避免触发 X 自己的资料悬浮卡
    for (const ev of ['mouseover', 'mouseout', 'pointerover', 'pointerout', 'mousemove', 'pointermove']) {
      wrap.addEventListener(ev, (e) => e.stopPropagation());
    }
    wrap.addEventListener('mouseenter', () => showTip(wrap));
    wrap.addEventListener('mouseleave', hideTip);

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
    return [u.followers, u.following, s ? s.views : 0, u.followedBy, u.iFollow,
      settingsVer, compact ? 1 : 0, S.flMaxTags, S.flLayout, d ? d.n : 0,
      S.flFollowerBadge ? 1 : 0, S.flShowRatio ? 1 : 0, S.flTierColors ? 1 : 0,
      S.flCustomDomains || ''].join('|');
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
    const line = document.createElement('div');
    line.className = 'xamfl-line';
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
    if (S.flLayout === 'below') {
      line = placeBelow(un, built.wrap);
      if (!line) un.append(built.wrap);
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
    if (!built) return;
    built.wrap.dataset.flSig = sig;
    const nameLink = [...cell.querySelectorAll('a[role="link"]')]
      .find((a) => /^\/[A-Za-z0-9_]{1,15}$/.test(a.getAttribute('href') || ''));
    const anchor = (nameLink && (nameLink.closest('[dir="ltr"]') || nameLink).parentElement) || cell;
    anchor.append(built.wrap);
    cell.classList.toggle('xamfl-dim', S.flDimLowQuality && P.shouldDim(built.list));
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

  function decorateAll() {
    if (!S || !S.flEnabled) { cleanup(); return; }
    pruneMem();
    pruneOrphans();
    // 推文作者（信息流）
    const arts = [];
    for (const a of document.querySelectorAll('article[data-testid="tweet"]')) {
      const r = a.getBoundingClientRect();
      if (r.bottom < -600 || r.top > window.innerHeight + 600) continue;   // 视口外很远的不装饰
      arts.push(a);
    }
    for (const a of arts) {
      const un = a.querySelector('[data-testid="User-Name"]');
      if (un) decorateTweet(un);
    }
    // 关注 / 粉丝列表
    document.querySelectorAll('[data-testid="UserCell"]').forEach(decorateCell);
    // 个人主页头部
    document.querySelectorAll('[data-testid="UserName"]').forEach(decorateTweet);
  }

  function cleanup() {
    document.querySelectorAll('.xamfl-badge').forEach((b) => b.remove());
    document.querySelectorAll('.xamfl-dim').forEach((c) => c.classList.remove('xamfl-dim'));
    document.querySelectorAll('.xamfl-line').forEach((l) => l.remove());
  }

  let timer = null;
  let lastScrollAt = 0;
  window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { capture: true, passive: true });
  function scheduleRender() {
    if (timer) return;
    // v1.9.110：防抖 60ms -> 250ms 且滚动后 350ms 内不扫（与 translate.js 同口径）。
    // 旧版快速滚动时每秒可触发十余次全文档扫描，正好在滚动最需要主线程时抢占。
    const wait = Math.max(250, 350 - (Date.now() - lastScrollAt));
    timer = setTimeout(() => { timer = null; decorateAll(); }, wait);
  }

  // 只关心推文 / 用户行 / 个人主页头部的变动；我们自己插入的元素变动一律忽略
  const REL = 'article, [data-testid="UserCell"], [data-testid="UserName"], [data-testid="User-Name"]';
  function isOurs(n) { return n.nodeType === 1 && (n.id === 'xamfl-tip' || (typeof n.className === 'string' && n.className.indexOf('xamfl-') >= 0)); }
  const OURS_SEL = '.xamfl-badge, .xamfl-line, #xamfl-tip';
  const flObserve = (cb) => {   // v1.9.111：走共享总线（全页一个观察器），不可用时自建
    if (window.XAM && window.XAM.observeMutations) { window.XAM.observeMutations(cb); return; }
    new MutationObserver(cb).observe(document.documentElement, { childList: true, subtree: true });
  };
  flObserve((muts) => {
    if (S && !S.flEnabled) return;   // v1.9.110：功能关着时观察器直接歇着，别陪跑过滤逻辑
    for (const m of muts) {
      const t = m.target;
      if (t.nodeType === 1 && t.closest && t.closest(OURS_SEL)) continue;
      let hit = false;
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1 || isOurs(n)) continue;
        if (n.matches && n.matches(REL) || (n.querySelector && n.querySelector(REL))) { hit = true; break; }
      }
      if (!hit) for (const n of m.removedNodes) { if (isOurs(n) && t.isConnected) { hit = true; break; } }
      if (!hit && t.nodeType === 1 && t.closest && t.closest(REL) && [...m.addedNodes].some((n) => n.nodeType === 1 && !isOurs(n))) hit = true;
      if (hit) { scheduleRender(); return; }
    }
  });

  /* ---------- 悬停详情卡 ---------- */
  let tip = null;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function accountAge(createdAt, now) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const d = new Date(createdAt);
    if (isNaN(d)) return '';
    const months = Math.floor((now - d.getTime()) / (30.44 * 86400e3));
    const y = Math.floor(months / 12), m = months % 12;
    const span = y > 0 ? `${y}${t(' 年')}${m ? ` ${m}${t(' 个月')}` : ''}` : `${m}${t(' 个月')}`;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')} · ${span}`;
  }
  function tipHtml(handle) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const u = users.get(handle);
    if (!u) return '';
    const now = Date.now();
    const stat = stats.get(handle);
    const er = P.engagementOf(stat);
    const rows = [];
    if (typeof u.followers === 'number') rows.push([t('粉丝'), u.followers.toLocaleString()]);
    if (typeof u.following === 'number') rows.push([t('关注'), u.following.toLocaleString()]);
    if (typeof u.followers === 'number' && typeof u.following === 'number') rows.push([t('粉丝/关注比'), P.fmtRatio(P.ratioOf(u))]);
    if (u.tweets !== null && u.tweets !== undefined) rows.push([t('推文数'), Number(u.tweets).toLocaleString()]);
    if (u.createdAt) rows.push([t('注册'), accountAge(u.createdAt, now)]);
    rows.push([t('互动率'), er === null ? t('<span class="dim">样本不足(需浏览量合计 ≥ 2000)</span>') : `${(er * 100).toFixed(2)}%`]);
    if (S.flHistory) {
      const d = P.deltaFrom(hist[handle], (typeof u.followers === 'number' ? u.followers : 0), now);
      if (d) {
        const sign = d.diff > 0 ? '+' : d.diff < 0 ? '' : '±';
        const cls = d.diff > 0 ? 'up' : d.diff < 0 ? 'down' : '';
        const pct = d.base > 0 ? ` (${sign}${((d.diff / d.base) * 100).toFixed(1)}%)` : '';
        rows.push([`${t('近 ')}${d.days}${t(' 天')}`, `<span class="${cls}">${sign}${d.diff.toLocaleString()}${pct}</span>`]);
      } else if (typeof u.followers === 'number') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        rows.push([t('变化'), t('<span class="dim">已开始记录，明日显示</span>')]);
      }
    }
    if (S.flTags && S.flTags.domain) {
      const doms = P.pickDomains(u.bio, (domScores.get(handle) || {}).s, S.flCustomDomains).slice(0, 2);
      rows.push([t('内容方向'), doms.length ? doms.map((x) => esc(x.name)).join(' · ') : t('<span class="dim">还看不出(多刷几条 TA 的推文)</span>')]);
    }
    const rel = (u.followedBy && u.iFollow) ? t('互相关注') : u.followedBy ? t('TA 关注了你') : u.iFollow ? t('你关注了 TA') : '';
    if (rel) rows.push([t('关系'), rel]);
    return `<div class="xamfl-tip-h">@${esc(handle)}</div>` +
      rows.map(([k, v]) => `<div class="xamfl-tip-r"><span>${k}</span><b>${v}</b></div>`).join('');
  }
  function placeTip(anchor, html) {
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'xamfl-tip';
      document.documentElement.append(tip);
    }
    tip.innerHTML = html;
    const m = getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [255, 255, 255];
    tip.dataset.theme = (+m[0] * 299 + +m[1] * 587 + +m[2] * 114) / 1000 < 128 ? 'dark' : 'light';
    tip.style.display = 'block';
    const r = anchor.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - tw - 8);
    let top = r.bottom + 6;
    if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 6);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function showTip(badge) {
    if (!S || !S.flHoverCard) return;
    placeTip(badge, tipHtml(badge.dataset.flHandle));
  }
  function hideTip() { if (tip) tip.style.display = 'none'; }
  window.addEventListener('scroll', hideTip, { passive: true });

  /* ---------- 样式 ---------- */
  function injectStyles() {
    if (document.getElementById('xamfl-style')) return;
    const css = `
.xamfl-badge { display:inline-flex; align-items:center; flex-wrap:nowrap; white-space:nowrap; gap:4px; flex:none; margin-left:6px; font-size:12px; line-height:1; vertical-align:middle; cursor:default; }
.xamfl-badge > * { flex:none; white-space:nowrap; }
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
#xamfl-tip { position:fixed; z-index:2147483647; display:none; min-width:190px; padding:10px 12px; border-radius:12px; font:13px/1.5 -apple-system,"PingFang SC","Helvetica Neue",sans-serif; pointer-events:none; box-shadow:0 4px 18px rgba(0,0,0,0.22); background:#fff; color:#0f1419; border:1px solid rgba(113,118,123,0.3); }
#xamfl-tip[data-theme="dark"] { background:#16181c; color:#e7e9ea; border-color:rgba(113,118,123,0.5); }
#xamfl-tip .xamfl-tip-h { font-weight:700; margin-bottom:4px; }
#xamfl-tip .xamfl-tip-r { display:flex; justify-content:space-between; gap:16px; }
#xamfl-tip .xamfl-tip-r span { color:rgb(113,118,123); }
#xamfl-tip .xamfl-tip-r b { font-weight:600; text-align:right; }
#xamfl-tip .dim { color:rgb(113,118,123); font-weight:400; }
#xamfl-tip .up { color:rgb(0,160,108); }
#xamfl-tip .down { color:rgb(226,22,116); }
`;
    const st = document.createElement('style');
    st.id = 'xamfl-style';
    st.textContent = css;
    document.documentElement.appendChild(st);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    injectStyles();
    window.addEventListener('message', (e) => {
      if (e.source !== window || !e.data || e.data.source !== '__XAM_TWEETS__') return;
      const msg = { users: e.data.users, items: e.data.items, rels: e.data.rels };
      if (!S) { pending.push(msg); return; }            // 设置读完前先缓存
      if (!S.flEnabled) return;                          // 总开关关着：丢弃，不解析不记录
      handleMessage(msg);
      scheduleRender();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  init();
})();
