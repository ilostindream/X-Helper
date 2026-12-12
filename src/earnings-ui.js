/* 收益自动同步 · 隔离世界接收 + 侧栏迷你仪表盘（干净室自写）
 * 接收 MAIN world 转交的只读响应，解析后写入 chrome.storage，
 * 设置页「创作者收益」自动填充；主页侧栏显示资格/周期迷你卡。 */
(function () {
  'use strict';
  const SC = window.XAM && window.XAM.EarningsSyncCore;
  const EC = window.XAM && window.XAM.EarningsCore;
  if (!SC) return;
  const t = (s) => (window.XAM && window.XAM.t ? window.XAM.t(s) : s);
  const KEY = 'xam_earnings_v1';
  const META = 'xam_earnings_sync_v1';

  function store(patch, meta) {
    try {
      chrome.storage.local.get([KEY, META], (r) => {
        const cur = (r && r[KEY]) || {};
        const m = Object.assign({}, (r && r[META]) || {}, meta || {}, { updatedAt: Date.now() });
        chrome.storage.local.set({ [KEY]: Object.assign({}, cur, patch), [META]: m }, () => renderCard());
      });
    } catch (e) {}
  }
  const fmtDate = (ts) => new Date(ts).toISOString().slice(0, 10);

  function onCapture(kind, text) {
    let json;
    try { json = JSON.parse(text); } catch (e) { store({}, { error: 'parse' }); return; }
    if (kind === 'overview') {
      const o = SC.parseOverview(json);
      if (!o) { store({}, { error: 'overview-shape' }); return; }
      const cyc = EC ? EC.cycleInfo(Date.now()) : null;
      const s = SC.summarize(o.daily, Date.now(), cyc ? cyc.startMs : null);
      const patch = {
        earnVi: String(s.verifiedImpressions90d),
        earnCurViews: String(s.cycleVerifiedViews),
        earnTotalViews: String(s.cycleTotalViews),
      };
      if (o.verifiedFollowers != null) patch.earnVf = String(o.verifiedFollowers);
      if (s.dailyVerified != null) patch.earnDaily = String(s.dailyVerified);
      store(patch, { error: null, daily: o.daily, verifiedRatio: s.verifiedRatio, source: 'overview' });
    } else if (kind === 'content') {
      const posts = SC.parseContent(json);
      if (!posts) { store({}, { error: 'content-shape' }); return; }
      const lines = posts.map((p) => [fmtDate(p.createdAt), p.views, p.likes, p.replies, p.reposts,
        p.hasMedia ? 1 : 0, p.isReply ? 1 : 0, p.text].join(' '));
      store({ earnPosts: lines.join('\n') }, { error: null, source: 'content', postCount: posts.length });
    } else if (kind === 'rewards') {
      const r = SC.parseRewards(json);
      if (!r) { store({}, { error: 'rewards-shape' }); return; }
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts });
      // 历史到账 + 对应周期认证浏览 → RPM 校准行（有 daily 才拼，不编造）
      try {
        chrome.storage.local.get(META, (res) => {
          const daily = res && res[META] && res[META].daily;
          if (!daily || !r.payouts.length) return;
          const lines = r.payouts.map((p) => {
            const end = Date.parse(p.date + 'T00:00:00Z');
            let v = 0;
            for (const [d, val] of Object.entries(daily)) {
              const ts = Date.parse(d + 'T00:00:00Z');
              if (ts <= end && ts > end - 14 * 86400000) v += val.impV || 0;
            }
            return v > 0 ? p.date + ' ' + p.amount + ' ' + v : null;
          }).filter(Boolean);
          if (lines.length) store({ earnHistory: lines.join('\n') }, {});
        });
      } catch (e) {}
    }
  }

  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || d.source !== '__XAM_EARN__') return;
    if (d.type === 'capture') onCapture(d.kind, d.text);
    if (d.type === 'sync-done' && !d.ok) store({}, { error: d.error || 'sync' });
  });

  // 在分析/收益页自动请求重放一次（模板已捕获时），拿到最新数
  if (/^\/(i\/account_analytics|i\/jf\/creators\/)/.test(location.pathname)) {
    setTimeout(() => {
      try { window.postMessage({ source: '__XAM_EARN__', type: 'sync' }, location.origin); } catch (e) {}
    }, 1500);
  }

  /* ---- 侧栏迷你仪表盘：仅主页/探索/通知白名单路由 ---- */
  const ROUTES = [/^\/home$/, /^\/explore/, /^\/notifications/];
  function renderCard() {
    if (!ROUTES.some((re) => re.test(location.pathname))) return;
    try {
      chrome.storage.local.get([KEY, META], (r) => {
        const o = (r && r[KEY]) || {};
        const m = (r && r[META]) || {};
        if (!o.earnVf && !o.earnVi) return; // 没同步过就不打扰
        let el = document.getElementById('xam-earn-card');
        if (!el) {
          el = document.createElement('div');
          el.id = 'xam-earn-card';
          el.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;background:var(--xam-card,#fff);color:inherit;border:1px solid rgba(128,128,128,.35);border-radius:16px;padding:12px 14px;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,.18);max-width:260px';
          document.body.appendChild(el);
        }
        const ratio = m.verifiedRatio != null ? Math.round(m.verifiedRatio * 100) + '%' : '—';
        const cyc = EC ? EC.cycleInfo(Date.now()) : null;
        el.innerHTML = '<b>💰 ' + t('创作者收益') + '</b><div>' +
          t('认证粉丝') + ' ' + (o.earnVf || '—') + '/500 · ' + t('90 天认证浏览') + ' ' + (o.earnVi || '—') + '/500000</div><div>' +
          t('本期蓝V占比') + ' ' + ratio + '（' + t('行业基准约') + ' 10%）' +
          (cyc ? ' · ' + t('周期剩余约') + ' ' + cyc.remainingDays + ' ' + t('天') : '') + '</div>';
      });
    } catch (e) {}
  }
  setInterval(renderCard, 5000);
  renderCard();
})();
