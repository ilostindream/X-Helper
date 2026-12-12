/* 收益自动同步 · 隔离世界接收层（干净室自写）
 * 接收 MAIN world 转交的只读响应，解析后写入 chrome.storage，
 * 供设置页「创作者收益 → 收益总览」读取展示。
 * v1.9.157：移除 X 页面右下角固定浮层卡片（与时间线无关、且在首页凭空出现）；
 * 收益数据统一在设置页查看，X 页面不再插入任何浮层。
 * v1.9.163：历史曝光不足 60 天时，请 MAIN world 把本页自己的分析查询扩到 90 天再取一次，
 * 以便 rpmBands 拿到往期完整 14 天窗口、反推出个人单价（竞品 16 刀预估的前提）。
 * 只在数据分析页、默认开、设置页可关、12 小时最多一次、只改时间范围。 */
(function () {
  'use strict';
  const SC = window.XAM && window.XAM.EarningsSyncCore;
  const EC = window.XAM && window.XAM.EarningsCore;
  if (!SC) return;
  const KEY = 'xam_earnings_v1';
  const META = 'xam_earnings_sync_v1';
  const BF = 'xam_earnings_backfill_v1';   // 独立 key，不与 daily 合并链路竞争
  const CTRL = '__XAM_EARN_CTRL';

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
        // 逐小时回填只覆盖最近一两天；新响应没有 recent 时清空，避免展示过期“实时”数字。
        if (meta && Object.prototype.hasOwnProperty.call(meta, 'recent')) {
          m.recent = meta.recent && typeof meta.recent === 'object' ? meta.recent : {};
          m.recentHourly = meta.recentHourly && typeof meta.recentHourly === 'object' ? meta.recentHourly : {};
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

  /** 个人单价需要往期完整 14 天窗口；本机覆盖不足时才请求一次 90 天只读补齐。
   *  条件全部为「只读已有状态」判断，不猜数、不改请求内容。 */
  function maybeBackfill() {
    try {
      chrome.storage.local.get(['xam_settings_v1', META, BF], (r) => {
        const st = (r && r['xam_settings_v1']) || {};
        if (st.earnBackfill90 === false) return;
        const b = (r && r[BF]) || {};
        const now = Date.now();
        if (b.at && now - b.at < 12 * 3600000) return;
        const daily = (r && r[META] && r[META].daily) || {};
        if (Object.keys(daily).length >= 60) return;
        chrome.storage.local.set({ [BF]: { at: now, status: 'pending' } }, () => {
          window.postMessage({ source: CTRL, type: 'backfill90' }, location.origin);
        });
      });
    } catch (e) {}
  }

  function onCapture(kind, text, encoding, verifiedOnly) {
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
      store(patch, { error: null, daily: o.daily, recent: o.recent || {}, recentHourly: o.recentHourly || {},
        verifiedRatio: s.verifiedRatio, source: 'overview',
        // null = 页面状态未识别；false = 明确未勾选 Verified。两者都不能当认证曝光。
        verifiedOnly: typeof verifiedOnly === 'boolean' ? verifiedOnly : null });
      maybeBackfill();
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
    if (d.type === 'capture') onCapture(d.kind, d.text, d.encoding, d.verifiedOnly);
    else if (d.type === 'backfill-ack') {
      try { chrome.storage.local.set({ [BF]: { at: Date.now(), status: d.ok ? 'ok' : 'unavailable' } }); } catch (e) {}
    }
  });

  // v1.9.157：X 页面不再挂载任何收益浮层；数据只写本地，展示交给设置页总览。
})();
