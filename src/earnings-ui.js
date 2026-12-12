/* 收益自动同步 · 隔离世界接收层（干净室自写）
 * 接收 MAIN world 转交的只读响应，解析后写入 chrome.storage，
 * 供设置页「创作者收益 → 收益总览」读取展示。
 * v1.9.157：移除 X 页面右下角固定浮层卡片（与时间线无关、且在首页凭空出现）；
 * 收益数据统一在设置页查看，X 页面不再插入任何浮层。 */
(function () {
  'use strict';
  const SC = window.XAM && window.XAM.EarningsSyncCore;
  const EC = window.XAM && window.XAM.EarningsCore;
  if (!SC) return;
  const KEY = 'xam_earnings_v1';
  const META = 'xam_earnings_sync_v1';

  /** 逐日曝光按日期合并（新数据覆盖同日），保留最近 180 天。
   *  分析页每次只给当前所选时间范围，覆盖式写入会让历史期窗口永远凑不满 14 天。 */
  function mergeDaily(oldDaily, newDaily) {
    const out = Object.assign({}, oldDaily || {});
    const cutoff = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    if (newDaily && typeof newDaily === 'object') {
      for (const [k, v] of Object.entries(newDaily)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !v || typeof v !== 'object' || k < cutoff) continue;
        out[k] = v;
      }
    }
    for (const k of Object.keys(out)) if (k < cutoff) delete out[k];
    return out;
  }

  function store(patch, meta) {
    try {
      chrome.storage.local.get([KEY, META], (r) => {
        const cur = (r && r[KEY]) || {};
        const prev = (r && r[META]) || {};
        const m = Object.assign({}, prev, meta || {}, { updatedAt: Date.now() });
        if (meta && Object.prototype.hasOwnProperty.call(meta, 'daily')) {
          m.daily = mergeDaily(prev.daily, meta.daily);
        }
        chrome.storage.local.set({ [KEY]: Object.assign({}, cur, patch), [META]: m });
      });
    } catch (e) {}
  }

  function writeHistory(payouts) {
    // 历史到账 + 对应周期认证浏览 → RPM 校准行（有 daily 才拼，不编造）
    try {
      chrome.storage.local.get(META, (res) => {
        const daily = res && res[META] && res[META].daily;
        if (!daily || !payouts.length) return;
        const lines = payouts.map((p) => {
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

  function onCapture(kind, text, encoding) {
    // v1.9.158：收益页接口返回 Jetfuel 二进制帧（非 JSON），专用解析层解码
    if (kind === 'rewards' && encoding === 'base64') {
      const JC = window.XAM && window.XAM.JetfuelCore;
      const r = JC ? JC.parseOcrJetfuel(text) : null;
      if (!r || !r.payouts.length) { store({}, { error: 'rewards-shape' }); return; }
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts,
        total: r.total, nextPayoutDate: r.nextPayoutDate });
      writeHistory(r.payouts);
      return;
    }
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
    } else if (kind === 'rewards') {
      const r = SC.parseRewards(json);
      if (!r) { store({}, { error: 'rewards-shape' }); return; }
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts });
      writeHistory(r.payouts);
    }
  }

  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || d.source !== '__XAM_EARN__') return;
    if (d.type === 'capture') onCapture(d.kind, d.text, d.encoding);
    // v1.9.155：不再处理同步指令与回执——纯被动观察，零额外请求。
  });

  // v1.9.157：X 页面不再挂载任何收益浮层；数据只写本地，展示交给设置页总览。
})();
