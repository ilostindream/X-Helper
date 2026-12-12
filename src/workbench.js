/* X助手 · 完整前台工作台（高保真原创重做 · 高对齐交互）
 * 右侧常驻卡片：账号头 + 我的/热点/对标 三 Tab + 底部同步栏。
 * 小精灵只是面板上的一个按钮，点击才打开 AI 写作面板。
 * 全程只读本地缓存与页面已加载的推文响应，零额外 X 请求，不替用户发送。 */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const C = G.XAM && G.XAM.WorkbenchCore;
  if (!C) return;
  if (G.__xamWorkbench) return;
  G.__xamWorkbench = true;

  const t = (s) => { try { return (G.XAM && G.XAM.t) ? G.XAM.t(s) : s; } catch (e) { return s; } };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);
  const STORE = 'xam_settings_v1';
  const EARN_KEY = 'xam_earnings_v1';
  const EARN_META = 'xam_earnings_sync_v1';
  const DATA_KEY = 'xam_data_v1';
  const BM_KEY = 'xam_workbench_bm_v1';
  const TWEET_SRC = '__XAM_TWEETS__';

  let root = null;
  let tab = 'me';
  let collapsed = false;
  let settings = {};
  let earnings = null;
  let radarItems = [];
  let myPosts = [];
  let benchmarks = [];
  let bmGroup = 'all';
  let bmDetail = '';
  let lastSyncAt = 0;

  const TWEET_KEYS = ['id', 'id_str', 'text', 'full_text', 'authorHandle', 'authorName', 'avatar',
    'views', 'favorite_count', 'retweet_count', 'reply_count', 'bookmark_count', 'createdAt', 'url'];

  function onSettings(s) { settings = s || {}; applyVisibility(); }
  function applyVisibility() {
    if (!root) return;
    root.hidden = settings.workbench === false;
  }

  function ensureRoot() {
    if ($('xam-workbench-root')) return $('xam-workbench-root');
    const el = document.createElement('div');
    el.id = 'xam-workbench-root';
    el.className = 'xwb-root';
    el.innerHTML = shell();
    (document.body || document.documentElement).appendChild(el);
    root = el;
    bind();
    applyVisibility();
    return el;
  }

  function shell() {
    return '' +
      '<section class="xwb-card" role="region" aria-label="' + t('创作工作台') + '">' +
      '<div class="xwb-head" id="xwbHead">' +
        '<div class="xwb-id"><div class="xwb-ava" id="xwbAva">@</div>' +
        '<div class="xwb-idmeta"><b id="xwbName">…</b><span id="xwbStats">' + t('正在读取账号…') + '</span></div></div>' +
        '<div class="xwb-tools">' +
          '<button type="button" class="xwb-ico" id="xwbScribe" title="' + t('打开 AI 小精灵') + '" aria-label="' + t('打开 AI 小精灵') + '">✦</button>' +
          '<button type="button" class="xwb-ico" id="xwbCollapse" title="' + t('收起') + '" aria-label="' + t('收起') + '">—</button>' +
        '</div>' +
      '</div>' +
      '<div class="xwb-tabs" role="tablist">' +
        '<button type="button" class="xwb-tab' + (tab === 'me' ? ' on' : '') + '" data-tab="me">' + t('我的') + '</button>' +
        '<button type="button" class="xwb-tab' + (tab === 'hot' ? ' on' : '') + '" data-tab="hot">' + t('热点') + '</button>' +
        '<button type="button" class="xwb-tab' + (tab === 'bench' ? ' on' : '') + '" data-tab="bench">' + t('对标') + '</button>' +
      '</div>' +
      '<div class="xwb-body" id="xwbBody"></div>' +
      '<div class="xwb-foot"><span class="xwb-sync" id="xwbSync">● ' + t('本地数据') + '</span>' +
        '<span class="xwb-footlinks"><a href="https://x.com/i/verified_accounts/creator" target="_blank" rel="noopener">' + t('创作者中心') + '</a></span>' +
      '</div>' +
      '</section>' +
      '<button type="button" class="xwb-fab" id="xwbFab" aria-label="' + t('展开工作台') + '" hidden>✦</button>';
  }

  function bind() {
    $('xwbCollapse').addEventListener('click', () => { collapsed = true; applyCollapse(); });
    $('xwbFab').addEventListener('click', () => { collapsed = false; applyCollapse(); });
    $('xwbScribe').addEventListener('click', () => {
      const W = G.XAM && G.XAM.workbench;
      if (W && W.openWriting) W.openWriting('');
    });
    root.querySelectorAll('.xwb-tab').forEach((b) => b.addEventListener('click', () => {
      tab = b.getAttribute('data-tab');
      root.querySelectorAll('.xwb-tab').forEach((x) => x.classList.toggle('on', x === b));
      render();
    }));
    $('xwbBody').addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const a = act.getAttribute('data-act');
      const v = act.getAttribute('data-v') || '';
      if (a === 'hot-filter') { settings.workbenchHotFilter = v; saveSettings(); render(); }
      else if (a === 'bench-group') { bmGroup = v; render(); }
      else if (a === 'bench-open') { bmDetail = v; render(); }
      else if (a === 'bench-back') { bmDetail = ''; render(); }
      else if (a === 'bench-add') addBenchmark();
      else if (a === 'bench-remove') removeBenchmark(v);
      else if (a === 'draft') openDraft(v);
    });
    $('xwbBody').addEventListener('change', (e) => {
      if (e.target.id === 'xwbBenchInput') return;
    });
    $('xwbBody').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'xwbBenchInput') addBenchmark();
    });
    window.addEventListener('message', (ev) => {
      if (ev.source !== window || !ev.data || ev.data.source !== TWEET_SRC) return;
      const items = ev.data.items;
      if (!Array.isArray(items)) return;
      items.forEach((tw) => ingestTweet(tw));
      lastSyncAt = Date.now();
      if (tab === 'hot') scheduleRender();
    });
  }

  let renderTimer = null;
  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 600);
  }

  function applyCollapse() {
    if (!root) return;
    const card = root.querySelector('.xwb-card');
    const fab = $('xwbFab');
    if (card) card.hidden = collapsed;
    if (fab) fab.hidden = !collapsed;
  }

  function saveSettings() {
    try { chrome.storage.local.set({ [STORE]: settings }); } catch (e) {}
  }

  function ingestTweet(tw) {
    if (!tw || typeof tw !== 'object') return;
    const id = String(tw.id || tw.id_str || tw.rest_id || '');
    if (!id) return;
    const author = clean(tw.authorHandle || (tw.user && (tw.user.screen_name || tw.user.username)) || '').replace(/^@/, '');
    const text = clean(tw.text || tw.full_text || (tw.legacy && tw.legacy.full_text) || '');
    if (!text) return;
    const metrics = tw.metrics || tw.legacy || tw;
    const views = C.num(tw.views || tw.view_count || metrics.views || metrics.view_count || metrics.impression_count);
    if (radarItems.some((x) => x.id === id)) return;
    radarItems.push({
      id, text: text.slice(0, 500),
      authorHandle: author,
      authorName: clean(tw.authorName || (tw.user && tw.user.name) || author),
      avatar: tw.avatar || (tw.user && (tw.user.profile_image_url_https || tw.user.avatar)) || '',
      views,
      likes: C.num(metrics.favorite_count || metrics.likes),
      reposts: C.num(metrics.retweet_count || metrics.reposts),
      replies: C.num(metrics.reply_count || metrics.replies),
      bookmarks: C.num(metrics.bookmark_count || metrics.bookmarks),
      createdAt: C.num(tw.createdAt || metrics.created_at) || Date.now(),
      url: tw.url || (author ? 'https://x.com/' + author + '/status/' + id : '')
    });
    if (radarItems.length > 300) radarItems = radarItems.slice(-200);
  }

  function loadData(cb) {
    const keys = [EARN_KEY, EARN_META, DATA_KEY, BM_KEY, STORE];
    chrome.storage.local.get(keys, (r) => {
      r = r || {};
      earnings = C.buildEarnings({ data: r[EARN_KEY], meta: r[EARN_META] }, Date.now());
      settings = r[STORE] || settings;
      benchmarks = Array.isArray(r[BM_KEY]) ? r[BM_KEY] : [];
      const data = r[DATA_KEY] || {};
      const self = data.self || {};
      $('xwbName').textContent = self.name || self.handle || t('我的账号');
      const vf = earnings.verifiedFollowers;
      const followers = C.num(self.followers);
      $('xwbStats').textContent = C.count(followers) + ' ' + t('粉丝') + (vf ? ' · ' + C.count(vf) + ' ' + t('蓝V粉丝') : '');
      const ava = $('xwbAva');
      if (self.avatar) ava.style.backgroundImage = 'url(' + self.avatar + ')';
      else ava.textContent = (self.name || self.handle || '@').slice(0, 1).toUpperCase();

      // 我的推文（用于主题画像）；从 data.authors 里找自己
      const authors = data.authors || {};
      const meKey = Object.keys(authors).find((k) => k.toLowerCase() === String(self.handle || '').replace(/^@/, '').toLowerCase());
      const mine = (meKey && authors[meKey] && authors[meKey].posts) || [];
      myPosts = Array.isArray(mine) ? mine : [];

      // 若没有手动对标，从 authors 自动给候选（不落盘，只展示）
      if (!benchmarks.length) {
        const cands = C.candidatesFromAuthors(authors, self.handle, 8);
        benchmarks = cands.map((c) => ({ handle: c.handle, name: c.name, group: '候选', posts: 0, top: [], peakViews: 0 }));
      }
      lastSyncAt = data.savedAt || earnings.updatedAt || lastSyncAt;
      if (cb) cb();
    });
  }

  function render() {
    if (!root) return;
    const body = $('xwbBody');
    if (tab === 'me') body.innerHTML = renderMe();
    else if (tab === 'hot') body.innerHTML = renderHot();
    else body.innerHTML = renderBench();
    const sync = $('xwbSync');
    if (sync) sync.textContent = '● ' + (lastSyncAt ? t('更新于 ') + C.ago(lastSyncAt, Date.now(), lang()) : t('本地数据'));
    bindBody();
  }

  function lang() { try { return (G.XAM.I18n && G.XAM.I18n.getLang && G.XAM.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } }

  function svgLine(series) {
    const vals = series.map((s) => s.verified);
    if (!vals.length) return '';
    const max = Math.max(1, ...vals);
    const w = 300, h = 54, pad = 2;
    const pts = vals.map((v, i) => {
      const x = pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
      const y = h - pad - (v / max) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="xwb-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }

  function renderMe() {
    const e = earnings || { total: 0, series: [], payouts: [] };
    const series = e.series || [];
    const verified = series.reduce((s, x) => s + x.verified, 0);
    const totalViews = e.totalViews || series.reduce((s, x) => s + x.views, 0);
    const ratio = e.verifiedRatio || (totalViews > 0 ? verified / totalViews : 0);
    const payouts = (e.payouts || []).slice(0, 4);

    let barsHtml = '';
    if (payouts.length) {
      const max = Math.max(1, ...payouts.map((p) => C.num(p.amount)));
      barsHtml = '<div class="xwb-bars">' + payouts.map((p) => {
        const amt = C.num(p.amount);
        const pct = Math.max(6, Math.round(amt / max * 100));
        return '<div class="xwb-barcol"><span class="xwb-barval">' + C.money(amt) + '</span>' +
          '<div class="xwb-bartrack"><i style="height:' + pct + '%"></i></div>' +
          '<span class="xwb-bardate">' + esc(String(p.date || '').slice(5)) + '</span></div>';
      }).join('') + '</div>';
    }

    const cycle = e.daysToNext != null
      ? '<div class="xwb-cycle"><div class="xwb-cyc-row"><span>' + t('距下次发放内容奖励') + '</span><b>' + e.daysToNext + ' ' + t('天') + '</b></div>' +
        '<div class="xwb-segs">' + Array.from({ length: 14 }, (_, i) => '<i class="' + (i < (14 - e.daysToNext) ? 'on' : '') + '"></i>').join('') + '</div></div>'
      : '';

    return '' +
      '<div class="xwb-money"><b>' + C.money(e.total) + '</b><span>' + t('累计收益') + '</span></div>' +
      barsHtml +
      cycle +
      '<div class="xwb-expo"><div class="xwb-expo-h"><b>' + t('本期曝光') + '</b><span>' + (e.daysToNext != null ? t('计入') + ' ' + esc(String(e.nextPayoutDate || '').slice(5, 10)) : t('近 14 天')) + '</span></div>' +
        '<div class="xwb-expo-grid"><div><span>' + t('总曝光') + '</span><b>' + C.count(totalViews, lang()) + '</b></div>' +
        '<div><span>' + t('蓝V曝光') + '</span><b class="blue">' + C.count(e.curViews || verified, lang()) + '</b></div></div>' +
        '<div class="xwb-ratio"><span>' + t('每日蓝V占比') + '</span><span>' + (ratio * 100).toFixed(1) + '%</span></div>' +
        '<div class="xwb-chart">' + svgLine(series) + '</div></div>' +
      '<div class="xwb-mini-grid"><div><span>' + t('本期认证曝光') + '</span><b>' + C.count(e.curViews || verified, lang()) + '</b></div>' +
        '<div><span>' + t('近 90 天认证曝光') + '</span><b>' + C.count(e.verified90, lang()) + '</b></div></div>' +
      (e.hasData ? '' : '<div class="xwb-empty">' + t('打开 X 的创作者收益与分析页一次，数据会自动同步到这里') + '</div>') +
      '<div class="xwb-cta"><button type="button" data-act="draft" data-v="me">' + t('✦ 借势写一篇') + '</button>' +
        '<a href="https://grow.twitter.com/creator/rewards" target="_blank" rel="noopener">' + t('收益页 →') + '</a></div>';
  }

  function renderHot() {
    const profile = C.buildProfile(myPosts);
    const r = C.buildRadar(radarItems, Date.now(), { profile, limit: 15, minViews: 500 });
    let items = r.items;
    const filter = settings.workbenchHotFilter || 'all';
    if (filter === 'match') items = items.filter((x) => x.isHighMatch);
    else if (filter === 'fast') items = items.filter((x) => x.velocity >= 2000);
    const filt = [['all', t('全部')], ['match', t('高匹配')], ['fast', t('高流速')]];
    const filterHtml = '<div class="xwb-subbar">' + filt.map(([k, lb]) =>
      '<button type="button" class="' + (filter === k ? 'on' : '') + '" data-act="hot-filter" data-v="' + k + '">' + esc(lb) + '</button>').join('') + '</div>';
    if (!items.length) {
      return filterHtml + '<div class="xwb-empty">' +
        (radarItems.length ? t('当前筛选下暂无热帖，切到「全部」看看') : t('正常刷 X 时间线，热帖会自动出现在这里（零额外请求）')) + '</div>';
    }
    return filterHtml + '<div class="xwb-list">' + items.map((x, i) => {
      const ava = x.avatar ? '<img src="' + esc(x.avatar) + '" alt="">' : '<span>' + esc((x.authorName || x.authorHandle || '?').slice(0, 1)) + '</span>';
      return '<div class="xwb-row' + (i < 3 ? ' r' + (i + 1) : '') + '">' +
        '<b class="xwb-rank">' + (i + 1) + '</b><div class="xwb-rowmain">' +
        '<a class="xwb-rowtext" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.text.slice(0, 60)) + '</a>' +
        '<div class="xwb-rowmeta">' + ava + '<span>@' + esc(x.authorHandle) + '</span>' +
        '<em>' + C.count(x.views, lang()) + ' ' + t('浏览') + '</em>' +
        (x.isHighMatch ? '<i class="xwb-tag">' + t('高匹配') + '</i>' : '') + '</div>' +
        '<div class="xwb-rowfoot"><span>' + t('流速') + ' ' + C.count(x.velocity, lang()) + '/h · ' + t('互动') + ' ' + (x.engRate * 100).toFixed(1) + '%</span>' +
        '<button type="button" data-act="draft" data-v="' + esc(x.id) + '">✦ ' + t('借势写') + '</button></div>' +
        '</div></div>';
    }).join('') + '</div>';
  }

  function renderBench() {
    if (bmDetail) {
      const b = benchmarks.find((x) => x.handle.toLowerCase() === bmDetail.toLowerCase());
      if (!b) { bmDetail = ''; return renderBench(); }
      return '<div class="xwb-bmhead"><button type="button" data-act="bench-back">← ' + t('返回') + '</button><b>@' + esc(b.handle) + '</b>' +
        '<button type="button" data-act="bench-remove" data-v="' + esc(b.handle) + '">' + t('移出') + '</button></div>' +
        '<div class="xwb-bmprofile"><b>' + esc(b.name) + '</b><span>' + b.posts + ' ' + t('条归档') + ' · ' + t('峰值') + ' ' + C.count(b.peakViews, lang()) + '</span></div>' +
        (b.top.length ? '<div class="xwb-list">' + b.top.map((p, i) =>
          '<div class="xwb-row"><b class="xwb-rank">' + (i + 1) + '</b><div class="xwb-rowmain">' +
          '<a class="xwb-rowtext" href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.text.slice(0, 60)) + '</a>' +
          '<div class="xwb-rowmeta"><em>' + C.count(p.views, lang()) + ' ' + t('浏览') + '</em></div></div></div>').join('') + '</div>'
          : '<div class="xwb-empty">' + t('该账号暂无归档爆款') + '</div>') +
        '<div class="xwb-cta"><button type="button" data-act="draft" data-v="bench:' + esc(b.handle) + '">✦ ' + t('用 TA 风格写') + '</button></div>';
    }
    const groups = ['all', '候选', '自定义'];
    const list = benchmarks.filter((b) => bmGroup === 'all' || b.group === bmGroup);
    return '<div class="xwb-subbar xwb-bmgroups">' + groups.map((g) =>
      '<button type="button" class="' + (bmGroup === g ? 'on' : '') + '" data-act="bench-group" data-v="' + esc(g) + '">' +
      esc(g === 'all' ? t('全部') : g === '候选' ? t('候选') : t('自定义')) + '</button>').join('') + '</div>' +
      '<div class="xwb-bmadd"><input type="text" id="xwbBenchInput" maxlength="30" placeholder="' + t('输入 @handle 加入对标') + '">' +
      '<button type="button" data-act="bench-add">' + t('添加') + '</button></div>' +
      (list.length ? '<div class="xwb-bmlist">' + list.map((b) =>
        '<div class="xwb-bmcard"><div class="xwb-bmava">' + esc(b.name.slice(0, 1)) + '</div>' +
        '<div class="xwb-bminfo"><b>' + esc(b.name) + '</b><span>@' + esc(b.handle) + ' · ' + esc(b.group) + '</span></div>' +
        '<button type="button" data-act="bench-open" data-v="' + esc(b.handle) + '">' + t('查看') + ' →</button></div>').join('') + '</div>'
        : '<div class="xwb-empty">' + t('输入 @handle 添加对标账号，追踪其近期爆款') + '</div>');
  }

  function bindBody() {
    // 事件委托已在 bind() 挂在 body 上，这里只补充需要重绑的输入框回车（委托已覆盖）
  }

  function addBenchmark() {
    const inp = $('xwbBenchInput');
    if (!inp) return;
    const handle = C.clean(inp.value).replace(/^@/, '').toLowerCase();
    if (!handle || !/^[a-z0-9_]{1,15}$/.test(handle)) { inp.value = ''; inp.placeholder = t('请输入有效的 @handle'); return; }
    if (!benchmarks.some((b) => b.handle.toLowerCase() === handle)) {
      benchmarks.push({ handle, name: handle, group: '自定义', posts: 0, top: [], peakViews: 0 });
      try { chrome.storage.local.set({ [BM_KEY]: benchmarks }); } catch (e) {}
    }
    bmGroup = 'all';
    render();
  }

  function removeBenchmark(handle) {
    benchmarks = benchmarks.filter((b) => b.handle.toLowerCase() !== handle.toLowerCase());
    try { chrome.storage.local.set({ [BM_KEY]: benchmarks }); } catch (e) {}
    bmDetail = '';
    render();
  }

  function openDraft(v) {
    const W = G.XAM && G.XAM.workbench;
    if (!W || !W.openWriting) return;
    let text = '';
    if (v === 'me') {
      text = t('帮我写一篇关于近期创作数据的复盘推文');
    } else if (v.indexOf('bench:') === 0) {
      const handle = v.slice(6);
      text = t('参考 @') + handle + t(' 的风格，写一篇新推文');
    } else {
      const tw = radarItems.find((x) => x.id === v);
      if (tw) text = t('借这个热点写一篇推文：') + tw.text.slice(0, 200);
    }
    W.openWriting(text);
  }

  function boot() {
    ensureRoot();
    if (G.XAM && G.XAM.workbench && G.XAM.workbench.hideWritingDock) G.XAM.workbench.hideWritingDock();
    loadData(() => { render(); });
    setInterval(() => { loadData(() => { if (tab !== 'hot') render(); }); }, 60000);
  }

  try {
    G.XAM = G.XAM || {};
    G.XAM.workbench = G.XAM.workbench || {};
    G.XAM.workbench.open = () => { collapsed = false; ensureRoot(); applyCollapse(); render(); };
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings((s) => { onSettings(s); boot(); });
      G.XAM.settings.onSettings(onSettings);
    } else {
      chrome.storage.local.get(STORE, (r) => { onSettings(r && r[STORE]); boot(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { /* 工作台失败不影响其他功能 */ }
})();
