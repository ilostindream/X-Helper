/* X助手 · X 榜单（右栏组件）
 *
 * 独立内容脚本：不修改、不依赖 content.js 的任何内部状态。
 * 数据由 service worker 拉取公开只读榜单并缓存，这里只负责解析与渲染。
 * 所有外部文本一律用 textContent 写入，链接走白名单校验后交给后台打开。
 */
(function () {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  var P = window.XAM && window.XAM.XRankParse;
  if (!P || !window.chrome || !chrome.runtime) return;
  if (window.__XAM_XRANK__) return;
  window.__XAM_XRANK__ = true;

  var SET_KEY = 'xam_settings_v1';
  var UI_KEY = 'xam_xrank_ui_v1';
  var HOST_ATTR = 'data-xam-xrank-root';
  var DEFAULT_FILTERS = {
    rate: { lane: 'all', hours: 3 },
    views: { lane: 'all', hours: 24 }
  };
  var LANE_LABEL = { all: '全部', ai_coding: 'AI', finance: '财经', growth: '创作者' };
  var SRC_LABEL = {
    summary: 'AI 汇总榜 · ai-catcher/ai-data-server',
    website: '官网原始榜 · xbangdan.com',
    global: '海外榜 · xbangdan.com/global'
  };
  var FULL_URL = {
    words: 'https://xbangdan.com/words/',
    rate: 'https://xbangdan.com/posts/',
    views: 'https://xbangdan.com/posts/',
    global: 'https://xbangdan.com/global/'
  };

  var host = null, shadow = null, app = null;
  var mountedSidebar = null, mountedTarget = null;
  var observer = null, watchdog = null, scanTimer = null, themeTimer = null;
  // 默认与 settings.js 的 DEFAULTS 保持一致：storage 读取失败时也要能显示组件
  var enabled = true, source = 'summary', tab = 'words', collapsed = false;
  var showGlobal = true, showZh = true, onlyEn = true;
  var filters = clone(DEFAULT_FILTERS);
  var expanded = {};
  var cache = { words: null, rate: null, views: null, global: null };
  var meta = { words: null, posts: null, global: null };
  var fetched = { words: 0, posts: 0, global: 0 };
  var stale = { words: false, posts: false, global: false };
  var error = { words: '', posts: '', global: '' };
  var loading = { words: null, posts: null, global: null };
  var globalCat = 'all', globalSort = 'views';
  var theme = 'light';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function $(sel) { return shadow ? shadow.querySelector(sel) : null; }

  /* ---------- 偏好 ---------- */
  function readPrefs(cb) {
    try {
      chrome.storage.local.get([SET_KEY, UI_KEY], function (res) {
        var s = (res && res[SET_KEY]) || {};
        var ui = (res && res[UI_KEY]) || {};
        enabled = s.xRankEnabled !== false;
        showGlobal = s.xRankGlobal !== false;
        showZh = s.xRankGlobalZh !== false;
        onlyEn = s.xRankGlobalOnlyEn !== false;
        source = P.normalizeSource(s.xRankSource);
        tab = P.normalizeTab(ui.tab || s.xRankTab);
        collapsed = ui.collapsed === true;
        filters = {
          rate: P.normalizeFilters(ui.filters || s.xRankFilters, 'rate'),
          views: P.normalizeFilters(ui.filters || s.xRankFilters, 'views')
        };
        expanded = (ui.expanded && typeof ui.expanded === 'object') ? ui.expanded : {};
        globalCat = P.GLOBAL_CATS.indexOf(ui.globalCat) >= 0 ? ui.globalCat : 'all';
        globalSort = P.GLOBAL_SORTS.indexOf(ui.globalSort) >= 0 ? ui.globalSort : 'views';
        if (!showGlobal && tab === 'global') tab = 'words';
        cb && cb();
      });
    } catch (e) { cb && cb(); }
  }

  function saveUI() {
    try {
      chrome.storage.local.set({
        [UI_KEY]: { tab: tab, collapsed: collapsed, filters: filters, expanded: expanded,
          globalCat: globalCat, globalSort: globalSort }
      }, function () { void chrome.runtime.lastError; });
    } catch (e) {}
  }

  function clearCache() {
    cache = { words: null, rate: null, views: null, global: null };
    meta = { words: null, posts: null, global: null };
    error = { words: '', posts: '', global: '' };
  }

  /* ---------- 主题：跟随 X 当前明暗 ---------- */
  function bodyIsDark() {
    try {
      var bg = getComputedStyle(document.body).backgroundColor || '';
      var m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return false;
      return (Number(m[1]) * 0.299 + Number(m[2]) * 0.587 + Number(m[3]) * 0.114) < 110;
    } catch (e) { return false; }
  }
  function syncTheme() {
    var next = bodyIsDark() ? 'dark' : 'light';
    if (next === theme && host && host.hasAttribute('data-theme')) return;
    theme = next;
    if (host) host.setAttribute('data-theme', theme);
  }

  /* ---------- 挂载：X 右栏 SPA 会反复重建，需可重入 ---------- */
  function findTarget(sidebar) {
    var search = sidebar.querySelector('[data-testid="SearchBox_Search_Input"]');
    var node = search;
    while (node && node !== sidebar) {
      if (node.getAttribute && node.getAttribute('tabindex') === '0' && node.hasAttribute('aria-label')) return node;
      node = node.parentElement;
    }
    var labelled = sidebar.querySelector('div[aria-label]');
    if (labelled && labelled.parentElement) return labelled.parentElement;
    return sidebar;
  }

  function ensureHost() {
    if (!enabled) return false;
    var sidebar = document.querySelector('[data-testid="sidebarColumn"]');
    if (!sidebar) return false;
    var target = findTarget(sidebar);
    if (target === host || (host && host.contains(target))) target = sidebar;
    if (target !== sidebar && !sidebar.contains(target)) target = sidebar;
    if (!host) {
      host = document.createElement('div');
      host.setAttribute(HOST_ATTR, '1');
      shadow = host.attachShadow({ mode: 'open' });
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = chrome.runtime.getURL('src/x-rank.css');
      app = el('div', 'xrk-card');
      shadow.append(link, app);
      shadow.addEventListener('click', onClick);
      host.setAttribute('data-theme', theme);
    }
    try {
      // 只在「还没挂上 / 宿主被替换」时插入：X 右栏会不停插入新模块，
      // 若每次扫描都重排 firstChild，组件会被反复搬动导致闪烁。
      if (!host.isConnected || host.parentElement !== target) {
        var anchor = null;
        if (target === sidebar) {
          var search = sidebar.querySelector('[data-testid="SearchBox_Search_Input"]');
          var top = search;
          while (top && top.parentElement !== sidebar) top = top.parentElement;
          // 搜索框是 sticky，插到它后面才不会被盖住
          anchor = top && top.parentElement === sidebar ? top.nextSibling : sidebar.firstChild;
        } else {
          anchor = Array.prototype.slice.call(target.children).find(function (c) { return c !== host; }) || null;
        }
        if (anchor === host || (host && host.contains(anchor))) anchor = null;
        target.insertBefore(host, anchor);
      }
    } catch (e) {
      try {
        if (!host.contains(sidebar)) sidebar.insertBefore(host, sidebar.firstChild);
      } catch (e2) { return false; }
    }
    mountedSidebar = sidebar;
    mountedTarget = target;
    return true;
  }

  function removeHost() {
    if (host && host.parentElement) host.remove();
    host = null; shadow = null; app = null;
    mountedSidebar = null; mountedTarget = null;
  }

  function scheduleScan(delay) {
    if (scanTimer) return;
    scanTimer = setTimeout(function () {
      scanTimer = null;
      if (!enabled) return;
      if (!ensureHost()) { armWatchdog(true); return; }
      syncTheme();
      if (!app.childElementCount) render();
      if (!cache.words && !loading.words) load('words', false);
      if (!cache.rate && !cache.views && !loading.posts) load('posts', false);
      armWatchdog(false);
    }, delay == null ? 250 : delay);
  }

  function armWatchdog(recovering) {
    clearTimeout(watchdog);
    watchdog = setTimeout(function () {
      watchdog = null;
      if (!enabled || document.hidden) return;
      var broken = !host || !host.isConnected || !mountedTarget || !mountedTarget.isConnected ||
        host.parentElement !== mountedTarget || !app || !app.childElementCount;
      if (broken) scheduleScan(0);
      else { syncTheme(); armWatchdog(false); }
    }, recovering ? 1200 : 8000);
  }

  function installObserver() {
    if (observer) return;
    observer = new MutationObserver(function (muts) {
      if (!enabled) return;
      // 只监听节点增删：若连 subtree 的 style/class 也听，X 时间线滚动时
      // 每秒会产生成百上千条记录。主题切换由 5 秒定时 + 页面可见性变化兜底。
      var structural = false;
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].type === 'childList') { structural = true; break; }
      }
      if (!structural) return;
      clearTimeout(scanTimer); scanTimer = null;
      scheduleScan(400);
    });
    if (window.XAM && window.XAM.observeMutations) { window.XAM.observeMutations(function(muts){ if(!enabled)return; for(var i=0;i<muts.length;i++){if(muts[i].type==='childList'){clearTimeout(scanTimer);scanTimer=null;scheduleScan(400);break;}} }); observer = true; }
    else observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  /* ---------- 数据 ---------- */
  function bucketOf(type) { return type === 'global' ? 'global' : (type === 'words' ? 'words' : 'posts'); }

  function load(bucket, force) {
    if (!enabled || loading[bucket]) return;
    var hasData = bucket === 'words' ? !!cache.words
      : (bucket === 'global' ? !!cache.global : !!(cache.rate || cache.views));
    if (!force && hasData) { render(); return; }
    var token = {};
    loading[bucket] = token;
    error[bucket] = '';
    render();
    try {
      chrome.runtime.sendMessage({ type: 'xam_xrank_get', kind: bucket,
        source: bucket === 'global' ? 'website' : source, force: force === true }, function (res) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        void chrome.runtime.lastError;
        if (loading[bucket] !== token) return;
        loading[bucket] = null;
        var r = res || {};
        if (!r.ok || !r.data) {
          error[bucket] = String(r.error || t('榜单加载失败'));
          render();
          return;
        }
        try { absorb(bucket, r); }
        catch (e) { error[bucket] = t('榜单数据解析失败：') + String(e && e.message || e); }
        render();
      });
    } catch (e) {
      loading[bucket] = null;
      error[bucket] = String(e && e.message || e);
      render();
    }
  }

  function absorb(bucket, res) {
    var d = res.data;
    fetched[bucket] = res.fetchedAt || Date.now();
    stale[bucket] = !!res.stale;
    if (bucket === 'global') {
      var g = P.parseGlobalHtml(d);
      cache.global = g.items;
      meta.global = { generatedAt: g.generatedAt, date: g.date, total: g.total, cats: g.cats };
      return;
    }
    if (source === 'summary') {
      var s = P.normalizeSummary(d);
      if (bucket === 'words') {
        cache.words = s.words.topics;
        meta.words = { generatedAt: s.generatedAt, modelId: s.modelId };
      } else {
        cache.rate = s.posts.rate;
        cache.views = s.posts.views;
        meta.posts = { updated: s.updated };
      }
    } else if (bucket === 'words') {
      var w = P.parseWordsHtml(d);
      cache.words = w.topics;
      meta.words = { sourceUpdated: w.sourceUpdated };
    } else {
      var h = P.normalizeHot(d);
      cache.rate = h.rate;
      cache.views = h.views;
      meta.posts = { updated: h.updated };
    }
  }

  function preload(force) {
    load('words', force === true);
    load('posts', force === true);
    // 海外榜是 1MB 页面，只在用户真的切到该页签时才拉
    if (tab === 'global' && showGlobal) load('global', force === true);
  }

  /* ---------- 渲染 ---------- */
  function linkNode(cls, url, text, tweetId) {
    var n = el('span', cls, text);
    n.setAttribute('data-xr-url', url);
    if (tweetId) n.setAttribute('data-xr-id', tweetId);
    return n;
  }

  function button(cls, action, text, attrs) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.setAttribute('data-xr-action', action);
    for (var k in (attrs || {})) b.setAttribute('data-xr-' + k, String(attrs[k]));
    return b;
  }

  function headerNode() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var hd = el('div', 'xrk-hd');
    var main = el('div', 'xrk-hd-main');
    var title = el('div', 'xrk-title');
    title.append(el('span', 'xrk-title-ico', '📊'), el('span', '', t('X 榜单')));
    main.append(title);
    var st = el('div', 'xrk-status');
    var m = tab === 'global' ? meta.global : (bucketOf(tab) === 'words' ? meta.words : meta.posts);
    var when = m && m.sourceUpdated ? m.sourceUpdated :
      P.formatClock((m && m.generatedAt) || (m && m.updated) || fetched[bucketOf(tab)]);
    if (when) st.append(el('span', '', t('更新 ') + when));
    if (stale[bucketOf(tab)]) st.append(el('span', 'xrk-stale', t('缓存')));
    if (m && m.modelId) {
      var model = el('span', '', t('模型 ') + String(m.modelId).slice(0, 28));
      model.style.cursor = 'default'; // 纯信息提示，非可点击（光标规范见 tooltip-core）
      globalThis.XAM?.tooltip?.setText(model, m.modelId);
      st.append(model);
    }
    if (!st.childElementCount) st.append(el('span', '', t(SRC_LABEL[tab === 'global' ? 'global' : source])));
    main.append(st);
    hd.append(main);
    var tools = el('div', 'xrk-tools');
    var refresh = button('xrk-btn', 'refresh', '↻');
    globalThis.XAM?.tooltip?.setText(refresh, t('刷新榜单'));
    refresh.disabled = !!loading[bucketOf(tab)];
    tools.append(refresh);
    var fold = button('xrk-btn', 'fold', collapsed ? '＋' : '−');
    globalThis.XAM?.tooltip?.setText(fold, collapsed ? t('展开 X 榜单') : t('收起 X 榜单'));
    tools.append(fold);
    hd.append(tools);
    return hd;
  }

  function tabsNode() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var wrap = el('div', 'xrk-tabs');
    // 四个页签统一「emoji 图标 + 中文名」结构；图标单独成 span，字号与字重不受页签粗体影响。
    var tabList = [
      ['words', '💬', '话题榜'],
      ['rate', '📈', '增速榜'],
      ['views', '🔥', '热贴榜']
    ];
    if (showGlobal) tabList.push(['global', '🌍', '海外榜']);
    tabList.forEach(function (row) {
      var b = button('xrk-tab' + (tab === row[0] ? ' is-active' : ''), 'tab', '', { tab: row[0] });
      b.append(el('span', 'xrk-tab-ic', row[1]));
      b.append(el('span', '', t(row[2])));
      b.setAttribute('aria-selected', tab === row[0] ? 'true' : 'false');
      wrap.append(b);
    });
    return wrap;
  }

  function filtersNode() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var wrap = el('div', 'xrk-filters');
    if (tab === 'global') {
      var catRow = el('div', 'xrk-frow');
      catRow.append(el('span', 'xrk-flabel', t('分类')));
      var cats = ['all'].concat(((meta.global && meta.global.cats) || [])
        .filter(function (c) { return c !== 'all'; }));
      if (cats.length === 1) cats = P.GLOBAL_CATS.slice();
      cats.forEach(function (cat) {
        catRow.append(button('xrk-chip' + (globalCat === cat ? ' is-active' : ''),
          'glane', t(P.GLOBAL_CAT_LABEL[cat] || cat), { value: cat }));
      });
      wrap.append(catRow);
      var sortRow = el('div', 'xrk-frow');
      sortRow.append(el('span', 'xrk-flabel', t('排序')));
      P.GLOBAL_SORTS.forEach(function (s) {
        sortRow.append(button('xrk-chip' + (globalSort === s ? ' is-active' : ''),
          'gsort', t(P.GLOBAL_SORT_LABEL[s]), { value: s }));
      });
      wrap.append(sortRow);
      return wrap;
    }
    var cur = P.normalizeFilters(filters, tab);
    var laneRow = el('div', 'xrk-frow');
    laneRow.append(el('span', 'xrk-flabel', t('分类')));
    P.LANES.forEach(function (lane) {
      laneRow.append(button('xrk-chip' + (cur.lane === lane ? ' is-active' : ''),
        'lane', t(LANE_LABEL[lane]), { value: lane }));
    });
    wrap.append(laneRow);
    var timeRow = el('div', 'xrk-frow');
    timeRow.append(el('span', 'xrk-flabel', t('时间')));
    P.HOURS.forEach(function (h) {
      timeRow.append(button('xrk-chip' + (cur.hours === h ? ' is-active' : ''),
        'hours', h + 'h', { value: h }));
    });
    wrap.append(timeRow);
    return wrap;
  }

  function topicNode(topic, rank) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var box = el('div');
    var row = el('div', 'xrk-row');
    row.append(el('span', 'xrk-rank' + (rank <= 3 ? ' is-top' : ''), String(rank)));
    var main = el('div', 'xrk-main');
    var first = topic.samples && topic.samples[0];
    var titleUrl = first ? first.url : topic.searchUrl;
    main.append(linkNode('xrk-topic-title', titleUrl, topic.title, first ? first.id : ''));
    var metaText = [topic.meta, topic.median, topic.views].filter(Boolean).join(' · ');
    if (metaText) main.append(el('span', 'xrk-meta', metaText));
    row.append(main);
    var isOpen = !!expanded[topic.rank];
    var toggle = button('xrk-expand', 'toggle', isOpen ? '−' : '+', { rank: topic.rank });
    globalThis.XAM?.tooltip?.setText(toggle, isOpen ? t('收起该话题的推文') : t('展开该话题的推文'));
    row.append(toggle);
    box.append(row);
    if (isOpen) {
      var details = el('div', 'xrk-details');
      if (topic.tags && topic.tags.length) {
        details.append(el('div', 'xrk-tags', topic.tags.map(function (t) { return '#' + t; }).join('  ')));
      }
      (topic.samples || []).forEach(function (s) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        var a = linkNode('xrk-sample', s.url, '', s.id);
        a.append(el('span', 'xrk-sample-text', s.text || t('（图片或视频推文）')));
        var v = Number(s.rawViews) > 0 ? P.formatCount(s.rawViews) : s.views;
        a.append(el('span', 'xrk-sample-meta', [s.handle, v].filter(Boolean).join(' · ')));
        details.append(a);
      });
      if (!(topic.samples || []).length) details.append(el('div', 'xrk-sample-meta', t('暂无代表推文')));
      box.append(details);
    }
    return box;
  }

  function postNode(post, rank, metric) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var row = linkNode('xrk-row', post.url, '', post.id);
    row.append(el('span', 'xrk-rank' + (rank <= 3 ? ' is-top' : ''), String(rank)));
    var main = el('div', 'xrk-main');
    main.append(el('span', 'xrk-post-text', post.text || t('（图片或视频推文）')));
    main.append(el('span', 'xrk-post-author',
      (post.name || '@' + post.handle) + ' · ' + P.formatCount(post.likes) + t(' 赞')));
    row.append(main);
    var stat = el('span', 'xrk-stat');
    stat.append(el('b', '', P.formatCount(metric === 'rate' ? post.rate : post.views)));
    stat.append(el('small', '', metric === 'rate' ? t('浏览/h') : t('浏览')));
    row.append(stat);
    return row;
  }

  /* v1.9.53：海外推文 —— 原文 + 中文机翻对照，链接仍只走自己拼的 x.com/status */
  function globalNode(post, rank) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var row = linkNode('xrk-row', post.url, '', post.id);
    row.append(el('span', 'xrk-rank' + (rank <= 3 ? ' is-top' : ''), String(rank)));
    var main = el('div', 'xrk-main');
    main.append(el('span', 'xrk-post-text', post.text));
    if (showZh && post.translation) {
      main.append(el('span', 'xrk-global-zh', post.translation));
    }
    var bits = [post.name || '@' + post.handle, P.formatCount(post.likes) + t(' 赞'),
      t(P.GLOBAL_CAT_LABEL[post.category] || post.category)];
    if (post.lang && post.lang !== 'en') bits.push(post.lang.toUpperCase());
    main.append(el('span', 'xrk-post-author', bits.join(' · ')));
    row.append(main);
    var stat = el('span', 'xrk-stat');
    stat.append(el('b', '', P.formatCount(post.views)));
    stat.append(el('small', '', t('浏览')));
    row.append(stat);
    return row;
  }

  function messageNode(text, isError, action) {
    var box = el('div', 'xrk-msg' + (isError ? ' is-error' : ''));
    box.append(el('p', '', text));
    if (action) {
      var b = el('button', 'xrk-retry', action.label);
      b.type = 'button';
      b.setAttribute('data-xr-action', action.name);
      box.append(b);
    }
    return box;
  }

  function footerNode() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    var ft = el('div', 'xrk-ft');
    var srcLabel = SRC_LABEL[tab === 'global' ? 'global' : source];
    var src = el('span', 'xrk-src', t('来源：') + t(srcLabel));
    globalThis.XAM?.tooltip?.setText(src, t(srcLabel));
    src.setAttribute('data-xr-url', FULL_URL[tab]);
    ft.append(src);
    var full = el('span', '', t('查看完整榜单 ↗'));
    full.setAttribute('data-xr-url', FULL_URL[tab]);
    ft.append(full);
    return ft;
  }

  function render() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!enabled) { removeHost(); return; }
    if (!ensureHost()) return;
    syncTheme();
    app.replaceChildren();
    app.className = 'xrk-card';
    app.append(headerNode());
    if (collapsed) {
      var c = el('div', 'xrk-collapsed');
      c.append(messageNode(t('已收起 · 点右上角 ＋ 展开'), false, null));
      app.append(c);
      return;
    }
    app.append(tabsNode());
    if (tab !== 'words') app.append(filtersNode());
    var bucket = bucketOf(tab);
    var list = el('div', 'xrk-list');
    if (loading[bucket] && !cache[bucket] && !(bucket === 'posts' && (cache.rate || cache.views))) {
      list.append(messageNode(tab === 'global' ? t('正在加载海外榜…') : t('正在加载榜单…'), false, null));
    } else if (error[bucket]) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      list.append(messageNode(t('榜单加载失败：') + error[bucket], true, { label: t('重试'), name: 'refresh' }));
    } else {
      var items = [];
      if (tab === 'words') items = cache.words || [];
      else if (tab === 'global') items = P.filterGlobal(cache.global || [], globalCat, globalSort, onlyEn, 60);
      else items = P.filterPosts(tab === 'rate' ? cache.rate : cache.views, tab, filters);
      if (!items.length) {
        if (tab === 'global' && !cache.global) {
          list.append(messageNode(t('海外榜尚未加载'), false, { label: t('加载海外榜'), name: 'loadGlobal' }));
        } else {
          list.append(messageNode(
            cache[bucket] || (bucket === 'posts' && cache.views) ? t('当前筛选条件下没有数据') : t('暂无榜单数据'),
            false, { label: t('刷新'), name: 'refresh' }));
        }
      } else if (tab === 'words') {
        items.slice(0, 60).forEach(function (t, i) { list.append(topicNode(t, i + 1)); });
      } else if (tab === 'global') {
        items.forEach(function (p, i) { list.append(globalNode(p, i + 1)); });
      } else {
        items.slice(0, 60).forEach(function (p, i) { list.append(postNode(p, i + 1, tab)); });
      }
    }
    app.append(list);
    app.append(footerNode());
  }

  /* ---------- 交互 ---------- */
  function openUrl(raw) {
    var url = String(raw || '');
    if (!/^https:\/\//.test(url)) return;
    if (/^https:\/\/(x|twitter)\.com\//.test(url)) {
      try {
        chrome.runtime.sendMessage({ type: 'xam_open_tab', url: url, active: true },
          function () { void chrome.runtime.lastError; });
        return;
      } catch (e) {}
    }
    try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (e) {}
  }

  function onClick(ev) {
    var target = ev.target;
    if (!(target instanceof Element)) return;
    var btn = target.closest('button[data-xr-action]');
    if (btn) {
      var action = btn.getAttribute('data-xr-action');
      if (action === 'refresh') {
        if (tab === 'global') load('global', true); else preload(true);
        return;
      }
      if (action === 'loadGlobal') { load('global', true); return; }
      if (action === 'fold') { collapsed = !collapsed; saveUI(); render(); return; }
      if (action === 'tab') {
        var next = P.normalizeTab(btn.getAttribute('data-xr-tab'));
        if (next !== tab) { tab = next; saveUI(); render(); load(bucketOf(tab), false); }
        return;
      }
      if (action === 'lane' || action === 'hours') {
        var v = btn.getAttribute('data-xr-value');
        var f = P.normalizeFilters(filters, tab);
        if (action === 'lane' && P.LANES.indexOf(v) >= 0) f.lane = v;
        if (action === 'hours' && P.HOURS.indexOf(Number(v)) >= 0) f.hours = Number(v);
        filters[tab] = f;
        saveUI();
        render();
        return;
      }
      if (action === 'glane' || action === 'gsort') {
        var gv = btn.getAttribute('data-xr-value');
        if (action === 'glane' && P.GLOBAL_CATS.indexOf(gv) >= 0) globalCat = gv;
        if (action === 'gsort' && P.GLOBAL_SORTS.indexOf(gv) >= 0) globalSort = gv;
        saveUI();
        render();
        return;
      }
      if (action === 'toggle') {
        var rank = btn.getAttribute('data-xr-rank');
        if (expanded[rank]) delete expanded[rank]; else expanded[rank] = 1;
        saveUI();
        render();
        return;
      }
    }
    var link = target.closest('[data-xr-url]');
    if (link) {
      ev.preventDefault();
      openUrl(link.getAttribute('data-xr-url'));
    }
  }

  /* ---------- 设置变更 ---------- */
  function onStorage(changes, area) {
    if (area !== 'local') return;
    // 关闭状态下忽略刷新广播，严格保证「不再发起任何榜单请求」
    if (changes.xam_xrank_bust && enabled) { clearCache(); preload(true); }
    if (changes[UI_KEY]) {
      var ui = changes[UI_KEY].newValue || {};
      var nextTab = P.normalizeTab(ui.tab);
      if (!showGlobal && nextTab === 'global') nextTab = 'words';
      var nextCat = P.GLOBAL_CATS.indexOf(ui.globalCat) >= 0 ? ui.globalCat : 'all';
      var nextSort = P.GLOBAL_SORTS.indexOf(ui.globalSort) >= 0 ? ui.globalSort : 'views';
      var changed = nextTab !== tab || ui.collapsed !== collapsed ||
        nextCat !== globalCat || nextSort !== globalSort;
      tab = nextTab;
      collapsed = ui.collapsed === true;
      globalCat = nextCat;
      globalSort = nextSort;
      filters = {
        rate: P.normalizeFilters(ui.filters, 'rate'),
        views: P.normalizeFilters(ui.filters, 'views')
      };
      expanded = (ui.expanded && typeof ui.expanded === 'object') ? ui.expanded : {};
      if (changed) render();
    }
    if (changes[SET_KEY]) {
      var s = changes[SET_KEY].newValue || {};
      var wasEnabled = enabled;
      var nextEnabled = s.xRankEnabled !== false;
      var nextSource = P.normalizeSource(s.xRankSource);
      var srcChanged = nextSource !== source;
      var turnedOn = !wasEnabled && nextEnabled;
      showGlobal = s.xRankGlobal !== false;
      showZh = s.xRankGlobalZh !== false;
      onlyEn = s.xRankGlobalOnlyEn !== false;
      enabled = nextEnabled;
      source = nextSource;
      if (srcChanged || turnedOn) clearCache();
      if (!enabled) { removeHost(); return; }
      if (!showGlobal && tab === 'global') tab = 'words';
      // 关→开：清缓存、立刻重挂并重拉，避免已打开的页面停留在旧状态
      if (turnedOn) { render(); scheduleScan(0); preload(true); }
      else if (srcChanged) { render(); preload(true); }
      else { render(); scheduleScan(0); }
    }
  }

  /* ---------- 启动 ---------- */
  readPrefs(function () {
    installObserver();
    chrome.storage.onChanged.addListener(onStorage);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && enabled) { syncTheme(); scheduleScan(0); }
    });
    syncTheme();
    themeTimer = (window.XAM&&window.XAM.everyVisible)?window.XAM.everyVisible(syncTheme,5000):setInterval(function(){if(document.visibilityState==='visible')syncTheme();},5000);
    scheduleScan(0);
  });
})();
