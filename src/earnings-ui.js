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
  const onTick800 = (fn, ms) => (window.XAM && window.XAM.onTick) ? window.XAM.onTick(fn, ms) : setInterval(fn, ms); // 第十一轮 B：常驻任务走 settings 单 800ms tick 分发，settings 未加载时回退独立 interval
  if (window.__xamEarningsUi) return; // 双重注入不叠监听/定时器
  const SC = window.XAM && window.XAM.EarningsSyncCore;
  const EC = window.XAM && window.XAM.EarningsCore;
  const DC = window.XAM && window.XAM.EarningsDashboardCore;
  const FT = window.XAM && window.XAM.FollowerTrendCore; // 涨粉管线（对齐 XGuru 0.1.24 store/estimate）
  if (!SC) return; // 依赖未就绪不设守卫，后续注入仍可启动
  window.__xamEarningsUi = true;
  const KEY = 'xam_earnings_v1';
  const META = 'xam_earnings_sync_v1';
  const BF = 'xam_earnings_backfill_v1';   // 独立 key，不与 daily 合并链路竞争
  const TPL = 'xam_earn_tpl_v1';           // v1.9.202：脱敏查询模板（只有 url/method/body，无凭据）
  const PROFILE = 'xam_account_profile_v1';// v1.9.202：本人头像/昵称/粉丝快照（对齐 XGuru 按账号持久保存）
  const AUTO = 'xam_earn_auto_v1';         // 自动同步时间戳
  const CTRL = '__XAM_EARN_CTRL';
  /* 立即同步/收益捕获通道口令（我方安全加固，原版无此机制）：本页生成随机
   * nonce，加载即 arm 注册（first-arm-wins），命令带 nonce、响应回显，
   * 本侧验章才落盘。常量提前定义避 TDZ（maybeBackfill/监听先于同步段）。 */
  const SYNC_REQ = '__XAM_SYNC_REQ__';
  const SYNC_RES = '__XAM_SYNC_RES__';
  const SYNC_NONCE = (() => {
    try { return crypto.randomUUID(); } catch (e) {}
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  })();
  // 读失败守卫：get 出 lastError 时 r 为空，按空数据整包写回会冲掉存量收益/模板/资料
  const readFailed = () => !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError);

  /* 发薪到账庆祝（对齐 XGuru 0.1.24 main.js:512-570/667-690/876-896）：
   * 同步前后对比 detectNewPayoutArrival → 先 markPayoutCelebrated 落盘防重弹 → 揭晓弹窗；
   * 发薪窗口 showChecking 每日一次。时区设置缓存（storage 变更同步更新）。 */
  let tzSetting = 'auto';
  // 商店版 0.1.31 main.js/view.js：选定时区同步进 tz.setCurrent，
  // 首帧渲染前各消费方（作者卡/年报/快照）用同一解析值。
  const syncCurrentTz = () => {
    try {
      const T = window.XAM && window.XAM.Timezone;
      if (T && typeof T.setCurrent === 'function') T.setCurrent(uiTz());
    } catch (e) {}
  };
  // 同 workbench resolveZone/store-adapter 迁移口径：迁移前上海默认按
  // auto 解析；设置被清空（newValue 缺席）回 auto，不留旧选定值——
  // 否则 clearAll 后本监听会把已清时区重新 setCurrent 回去串桶。
  const applyTzSetting = (st) => {
    let z = st && typeof st.timezone === 'string' ? st.timezone : 'auto';
    if (z === 'Asia/Shanghai' && !(st && st.tzV >= 2)) z = 'auto';
    tzSetting = z;
  };
  try {
    chrome.storage.local.get('xam_settings_v1', (r) => {
      applyTzSetting(r && r['xam_settings_v1']);
      syncCurrentTz();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes.xam_settings_v1) return;
      const prevTz = uiTz();
      applyTzSetting(changes.xam_settings_v1.newValue);
      syncCurrentTz();
      // 商店版 0.1.31 main.js 设置保存切区：recordFollowerSnapshot 按新区重建当日桶
      // （postSnaps 由工作台 refreshSnapshots 同口径重建）；读失败不写回。
      if (uiTz() !== prevTz && FT && typeof FT.recordFollowerSnapshot === 'function') {
        try {
          chrome.storage.local.get(META, (res) => {
            if (readFailed()) return;
            const m = res && res[META];
            if (!m || typeof m !== 'object') return;
            FT.recordFollowerSnapshot(m, Date.now(), uiTz());
            chrome.storage.local.set({ [META]: m }, () => void (chrome.runtime && chrome.runtime.lastError));
          });
        } catch (e) {}
      }
    });
  } catch (e) {}
  const uiLang = () => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang(); return l === 'en' || l === 'ja' ? l : 'zh'; } catch (e) { return 'zh'; } };
  const uiDark = () => { try { return document.documentElement.getAttribute('data-xam-theme') === 'dark'; } catch (e) { return false; } };
  function uiTz() {
    try {
      const S = window.XAM && window.XAM.settings;
      if (S && typeof S.resolveTimezone === 'function') return S.resolveTimezone(tzSetting, uiLang());
    } catch (e) {}
    return tzSetting && tzSetting !== 'auto' ? tzSetting : (uiLang() === 'en' ? 'America/New_York' : 'Asia/Shanghai');
  }
  const payoutCelebration = () => (window.XAM && window.XAM.payoutCelebration) || null;

  /** 与工作台 computeCycle 同口径的 earningsEstimate（冻结的快照=面板所见预估） */
  function estimateForMeta(m) {
    if (!DC || !EC || !m) return null;
    const daily = (m.daily && typeof m.daily === 'object') ? m.daily : {};
    const pays = Array.isArray(m.payouts) ? m.payouts : [];
    const verifiedOk = m.verifiedOnly === true;
    const bands = verifiedOk ? EC.rpmBands(daily, pays) : null;
    const fb = verifiedOk ? EC.historyFallbackEst(pays) : null;
    const recent = (m.recent && typeof m.recent === 'object') ? m.recent : null;
    const zone = uiTz();
    const dmodel = DC.dashboard(daily, pays, Date.now(), EC.cycleInfo(Date.now()), recent, {
      zone,
      backfillHourly: Array.isArray(m.backfillHourly) ? m.backfillHourly : [],
      recentHourly: (m.recentHourly && typeof m.recentHourly === 'object') ? m.recentHourly : {},
      todayTrace: (m.todayTrace && typeof m.todayTrace === 'object') ? m.todayTrace : {},
      syncedAt: Number(m.overviewUpdatedAt) || 0,
    });
    // C区接线：reference 首发估算与工作台 computeCycle 同门（已开通+总收益，认证口径未确认不启用）
    return DC.earningsEstimate(daily, pays, Date.now(), bands, fb,
      verifiedOk && dmodel.last7 ? dmodel.last7.perDay : null, m.nextPayoutDate, recent, zone,
      { enrolled: verifiedOk && m.status === 'enrolled', total: m.total != null ? m.total : null,
        overviewUpdatedAt: Number(m.overviewUpdatedAt) || 0,
        recentHourly: (m.recentHourly && typeof m.recentHourly === 'object') ? m.recentHourly : {},
        backfillHourly: Array.isArray(m.backfillHourly) ? m.backfillHourly : [],
        todayTrace: (m.todayTrace && typeof m.todayTrace === 'object') ? m.todayTrace : {} });
  }

  function maybeCelebrateNewPayout(prev, m, prevSnapshots) {
    try {
      const PC = payoutCelebration();
      if (!DC || !PC || !prev || !m) return;
      const arrived = DC.detectNewPayoutArrival(prev, m, prev.celebratedPayouts || {}, Date.now(), uiTz());
      if (!arrived) return;
      // 0.1.30 main.maybeCelebrateNewPayout：forecast=forecastHistory 同日行，
      // variance 只用 forecast.snapshot（无发放前快照不算偏差）
      const store = window.XAM && window.XAM.store;
      const history = store && store.forecastHistory ? store.forecastHistory({
        ocr: { payouts: m.payouts || [] },
        payoutForecasts: m.payoutForecasts || {},
        payoutEstimateSnapshots: prevSnapshots && typeof prevSnapshots === 'object' ? prevSnapshots : {},
      }) : [];
      const forecast = history.find((row) => row.date === arrived.date) || null;
      const variance = forecast
        ? DC.computePayoutVariance(m.daily || {}, m.payouts || [], arrived, forecast.snapshot)
        : null;
      const payouts = Array.isArray(m.payouts) ? m.payouts : [];
      // 商店版 main.js:543 totalEarned = total ?? null：无累计且无发放记录时
      // 显缺数（null→下游 —），不假装 $0；有记录才按记录求和兜底
      const totalEarned = m.total != null && Number.isFinite(Number(m.total))
        ? Number(m.total)
        : payouts.length ? Math.round(payouts.reduce((t, x) => { const amt = Number(x && x.amount); return t + (Number.isFinite(amt) ? amt : 0); }, 0) * 100) / 100 : null; // Infinity 金额不污染累计（数值口径同面板 exactCount）
      // 先落盘标记防重弹（原版 markPayoutCelebrated 后再 open），再读资料开弹窗
      writeChain = writeChain.then(() => new Promise((resolve) => {
        try {
          chrome.storage.local.get([META, PROFILE], (r) => {
            if (readFailed()) { resolve(); return; }
            const cur = Object.assign({}, (r && r[META]) || {});
            DC.markPayoutCelebrated(cur, arrived.date, {
              amount: arrived.amount,
              status: variance ? variance.status : null,
              tier: variance ? variance.tier : null,
            }, Date.now());
            chrome.storage.local.set({ [META]: cur }, () => {
              const prof = (r && r[PROFILE]) || {};
              const payload = {
                payout: arrived,
                forecast,
                variance,
                totalEarned,
                payoutCount: payouts.length,
                recentPayouts: payouts.slice(0, 6),
                handle: m.handle || prof.handle || '',
                displayName: prof.name || '',
                avatar: prof.avatar || '',
              };
              PC.open(payload, {
                dark: uiDark(),
                lang: uiLang(),
                onShare: (pl) => {
                  // 工作台监听并用完整 sharePosterData 开海报；无人接时直开（collectPayout 以 payload 为主）
                  let handled = false;
                  try {
                    const ev = new CustomEvent('xam_payout_share', { detail: { payload: pl } });
                    window.dispatchEvent(ev);
                    handled = !!(ev.detail && ev.detail.handled);
                  } catch (e) {}
                  if (!handled && window.XAM) {
                    // round11c：海报模块 document_idle 未到时排队等就绪，不静默丢点击
                    const openPayoutPoster = (SP) => { if (SP) SP.openSharePoster({
                      handle: pl.handle, name: pl.displayName, avatar: pl.avatar,
                      total: pl.totalEarned, payouts: pl.recentPayouts, tz: uiTz(),
                    }, { lang: uiLang(), payoutCelebration: pl }); };
                    if (window.XAM.SharePoster) openPayoutPoster(window.XAM.SharePoster);
                    else if (window.XAM.share && window.XAM.share.whenPoster) window.XAM.share.whenPoster().then(openPayoutPoster);
                  }
                },
                onClose: (res) => {
                  if (res && res.action === 'details') {
                    try { window.dispatchEvent(new CustomEvent('xam_payout_details')); } catch (e) {}
                  }
                },
              });
              resolve();
            });
          });
        } catch (e) { resolve(); }
      })).catch(() => {});
    } catch (e) {}
  }

  let payoutCheckingKey = '';
  let payoutSyncActive = false;
  function maybeShowPayoutChecking() {
    try {
      const PC = payoutCelebration();
      if (!DC || !PC || PC.isOpen()) return;
      chrome.storage.local.get(META, (r) => {
        if (readFailed() || !payoutSyncActive) return; // 同步已结束不再弹查收浮卡
        const m = (r && r[META]) || {};
        if (m.status !== 'enrolled') return;
        const pays = Array.isArray(m.payouts) ? m.payouts : [];
        const next = m.nextPayoutDate || (pays[0] && pays[0].date ? DC.addDays(pays[0].date, 14) : null);
        if (!next || !DC.isInPayoutWindow(next, Date.now(), uiTz())) return;
        // 商店版 main.js:876 dayKey(now,tz)：每日一次按用户时区，非 UTC
        const TZ = window.XAM && window.XAM.Timezone;
        const todayKey = TZ && TZ.dayKey ? TZ.dayKey(Date.now(), uiTz()) : new Date().toISOString().slice(0, 10);
        const checkKey = next + ':' + todayKey;
        if (payoutCheckingKey === checkKey) return;
        payoutCheckingKey = checkKey;
        PC.showChecking({ payDate: next, lang: uiLang(), dark: uiDark() });
      });
    } catch (e) {}
  }

  /** 逐日曝光按日期合并（新数据覆盖同日），保留最近 400 天（原版 store.js:14-72）。
   *  分析页每次只给当前所选时间范围，覆盖式写入会让历史期窗口永远凑不满 14 天。 */
  function mergeDaily(oldDaily, newDaily) {
    const out = Object.assign({}, oldDaily || {});
    const cutoff = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    const latest = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const validDay = (k) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < cutoff || k > latest) return false;
      const d = new Date(k + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === k; };
    if (newDaily && typeof newDaily === 'object') {
      for (const [k, v] of Object.entries(newDaily)) {
        if (!validDay(k) || !v || typeof v !== 'object') continue;
        out[k] = v;
      }
    }
    for (const k of Object.keys(out)) if (!validDay(k)) delete out[k];
    return out;
  }

  /* 照参考 store.js mergeBackfillHourly——逐小时点按 ts 合并、新值覆盖、保留 15 天。 */
  function mergeBackfillHourly(oldList, incoming, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    const cutoff = ts - 15 * 86400000;
    const byHour = new Map();
    const put = (pt) => { if (!pt || !Number.isFinite(pt.ts) || pt.ts < cutoff || pt.ts > ts + 3600000) return;
      const hour = Math.floor(pt.ts / 3600000) * 3600000; // 同小时多点只留最新入参，避免走势双点
      const imp = Number(pt.imp); if (!Number.isFinite(imp)) return;
      byHour.set(hour, Math.max(0, imp)); }; // 与参考一致：新响应覆盖同小时，不取历史最大值
    for (const pt of (Array.isArray(oldList) ? oldList : [])) put(pt);
    for (const pt of (Array.isArray(incoming) ? incoming : [])) put(pt);
    return [...byHour.entries()].sort((a, b) => a[0] - b[0]).map(([h, imp]) => ({ ts: h, imp }));
  }
  /* v1.9.203：照参考 store.js:61 recordTodayTrace——逐日累计快照留痕，4 分钟/跨小时采样、保留 3 天。 */
  function recordTodayTrace(oldTrace, recent, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    const trace = oldTrace && typeof oldTrace === 'object' ? oldTrace : {};
    for (const d of Object.keys(recent || {})) {
      if (recent[d] == null || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const dayTs = Date.parse(d + 'T00:00:00Z');
      if (!Number.isFinite(dayTs) || dayTs > ts + 86400000 || new Date(dayTs).toISOString().slice(0, 10) !== d) continue;
      const totalRaw = Number(recent[d]); if (!Number.isFinite(totalRaw)) continue;
      const total = Math.max(0, totalRaw);
      const byTs = new Map();
      for (const x of (Array.isArray(trace[d]) ? trace[d] : []))
        if (x && Number.isFinite(x.ts) && Number.isFinite(x.total)) byTs.set(x.ts, Math.max(byTs.get(x.ts) || 0, x.total));
      const list = [...byTs.entries()].sort((a, b) => a[0] - b[0]).map(([xTs, xTotal]) => ({ ts: xTs, total: xTotal }));
      for (let i = 1; i < list.length; i++) list[i].total = Math.max(list[i].total, list[i - 1].total);
      trace[d] = list;
      const last = list[list.length - 1];
      if (!last) list.push({ ts, total });
      else {
        const val = Math.max(last.total, total);
        const crossedHour = Math.floor(ts / 3600000) !== Math.floor(last.ts / 3600000);
        const elapsed = ts - last.ts;
        if (elapsed >= 4 * 60000 || crossedHour || (list.length === 1 && elapsed >= 30000 && val > last.total)) {
          list.push({ ts, total: val });
        } else if (val > last.total) { last.total = val; } // 不滑动采样时刻，否则 3 分钟同步永不满 4 分钟
      }
      if (list.length > 96) {
        const tailStart = Math.max(1, list.length - 24);
        const thinned = [list[0]];
        for (let i = 1; i < tailStart; i++) {
          const prevKept = thinned[thinned.length - 1];
          if (Math.floor(list[i].ts / 3600000) !== Math.floor(prevKept.ts / 3600000)) thinned.push(list[i]);
        }
        for (let i = tailStart; i < list.length; i++) thinned.push(list[i]);
        trace[d] = thinned.length > 96 ? [thinned[0], ...thinned.slice(thinned.length - 95)] : thinned; // 保留首锚点
      }
    }
    const trimBefore = new Date(ts - 3 * 86400000).toISOString().slice(0, 10);
    const trimAfter = new Date(ts + 86400000).toISOString().slice(0, 10);
    for (const k of Object.keys(trace)) if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < trimBefore || k > trimAfter) delete trace[k];
    return trace;
  }

  // v1.9.177：写入串行化。原来多个 capture 同时 get→set，后到的旧快照会把先到的
  // Verified 状态覆盖掉；这里排队到同一条链上，保证每次 set 都基于最新存储。
  let writeChain = Promise.resolve();
  function store(patch, meta) {
    writeChain = writeChain.then(() => new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY, META], (r) => {
          if (readFailed()) { resolve(); return; }
          const cur = (r && r[KEY]) || {};
          const prev = (r && r[META]) || {};
          const m = Object.assign({}, prev, meta || {}, { updatedAt: Date.now() });
          // 切号判定提前：下方 payouts 合并/旧值保留/daily 合并都要先知道是否换了
          // 账号（原版 store 按账号分账无此问题；咱们单 meta 桶，切号须整桶隔离）。
          const switchedAcct = !!(meta && meta.handle && prev.handle &&
            String(meta.handle).toLowerCase() !== String(prev.handle).toLowerCase());
          // 原版 store.js:412-438 OCR 合并：payouts 按 date 合并、status unknown/缺失字段保留旧值，防整表覆盖清历史
          if (meta && Array.isArray(meta.payouts)) {
            const byDate = new Map((!switchedAcct && Array.isArray(prev.payouts) ? prev.payouts : []).map((p) => [String(p && p.date), p])); // 切号不合并旧账号发放记录
            for (const p of meta.payouts) if (p && p.date) byDate.set(String(p.date), p);
            m.payouts = Array.from(byDate.values()).sort((x, y) => String(y.date).localeCompare(String(x.date)));
          }
          if (!switchedAcct && meta && (!meta.status || meta.status === 'unknown') && prev.status) m.status = prev.status;
          if (!switchedAcct && meta && meta.total == null && prev.total != null) m.total = prev.total;
          if (!switchedAcct && meta && !meta.totalSource && prev.totalSource) m.totalSource = prev.totalSource;
          // 商店版 core/store.js mergeOcr：累计金额同步时落 totalSyncedAt，
          // totalSource='payouts' 时落 totalPayoutCount=本次笔数、否则清
          // 除；total 为空保留旧值（工作台据此展示同步笔数/时间）。
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'payouts')
            && Object.prototype.hasOwnProperty.call(meta, 'total')) {
            if (meta.total != null) {
              m.totalSyncedAt = Date.now();
              if (meta.totalSource === 'payouts') {
                m.totalPayoutCount = Array.isArray(meta.payouts) ? meta.payouts.length : 0;
              } else delete m.totalPayoutCount;
            } else if (!switchedAcct) {
              if (prev.totalSyncedAt != null) m.totalSyncedAt = prev.totalSyncedAt;
              if (prev.totalPayoutCount != null) m.totalPayoutCount = prev.totalPayoutCount;
            }
          }
          if (!switchedAcct && meta && !meta.nextPayoutDate && prev.nextPayoutDate) m.nextPayoutDate = prev.nextPayoutDate;
          if (!switchedAcct && meta && !(Array.isArray(meta.progress) && meta.progress.length) && Array.isArray(prev.progress) && prev.progress.length) m.progress = prev.progress;
          // 账号切换：响应 handle 与存量不一致时清掉旧账号的收益桶，防串号混入今日实时。
          // 第二十四轮补全：此前只清曝光/涨粉桶，发放记录与资格状态仍残留——切号后
          // 先同步 overview 时，面板/预估会把旧账号 payouts/total/status/nextPayoutDate/
          // progress/needsPremium/analyticsLocked/verifiedOnly 与新账号曝光混算
          //（原版 store 按账号分账）。本次 meta 明确带入的新值保留（rewards 同步
          // 不带 handle、不会触发切号，清的只是 overview 触发时的旧值）。
          if (switchedAcct) {
            m.daily = {}; m.recent = {}; m.recentHourly = {}; m.backfillHourly = []; m.todayTrace = {};
            m.payoutEstimateSnapshots = {}; m.celebratedPayouts = {}; m.payoutForecasts = {}; // 快照/庆祝记录按账号隔离，防串号
            m.followDaily = {}; m.recentFollows = {}; m.followerSnapshots = {}; m.followerTrace = [];
            m.followSchemaVersion = 0; m.followersMigratedAt = 0; m.followersBackfilledAt = 0; delete m.verifiedFollowers;
            if (!Array.isArray(meta.payouts)) m.payouts = [];
            if (meta.total == null) { delete m.total; delete m.totalSource; delete m.totalSyncedAt; delete m.totalPayoutCount; }
            if (!meta.status || meta.status === 'unknown') delete m.status;
            if (!meta.nextPayoutDate) { delete m.nextPayoutDate; delete m.nextPayoutDateText; }
            if (!(Array.isArray(meta.progress) && meta.progress.length)) m.progress = [];
            if (meta.needsPremium == null) delete m.needsPremium;
            if (!meta.analyticsLocked) delete m.analyticsLocked;
            if (meta.verifiedOnly !== true) { delete m.verifiedOnly; delete m.verifiedOnlyConfirmedAt; }
          }
          if (meta && meta.handle) m.handle = meta.handle;
          // 粉丝总数随概览落 meta（商店版 store.js:135 acct.followers 同位）；
          // 无效值不覆盖、切号清旧值，工作台 buildEarnings 直接读 meta.followers
          if (meta && Number(meta.followers) > 0) m.followers = Number(meta.followers);
          else if (meta && meta.handle && prev.handle && String(meta.handle).toLowerCase() !== String(prev.handle).toLowerCase()) delete m.followers;
          // 概览无总粉丝字段时 meta.followers 显式传 undefined，Object.assign 会把
          // 已存的精确数洗掉（落盘即消失）——无新值时必须保留旧值。
          else if (Number(prev.followers) > 0) m.followers = Number(prev.followers);
          // Verified 是“已经确认过”的权威状态：刷新页面时 X 自己重新发的 overview
          // 经常在筛选按钮渲染前到达，verifiedFilterOn() 只能给出 null/false。
          // 这种未确认状态绝不能把已确认的 true 洗掉，否则工作台预估柱和已赚图例
          // 会在刷新后凭空消失（表现为“订阅页刚采到的数据一刷新就没了”）。
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'verifiedOnly')) {
            if (meta.verifiedOnly === true) {
              m.verifiedOnly = true;
              m.verifiedOnlyConfirmedAt = Date.now();
            } else if (!switchedAcct && prev.verifiedOnly === true) { // 切号不继承旧账号已确认 Verified
              m.verifiedOnly = true;
            } else if (meta.verifiedOnly === false) {
              m.verifiedOnly = false;
            } else {
              delete m.verifiedOnly;
            }
          }
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'daily')) {
            m.daily = mergeDaily(switchedAcct ? {} : prev.daily, meta.daily); // 切号不把旧账号 daily 合并回来（此前 switch 清了又被此行回灌）
          }
          // 逐小时回填只覆盖最近一两天；新响应没有 recent 时清空，避免展示过期“实时”数字。
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'recent')) {
            m.recent = meta.recent && typeof meta.recent === 'object' ? meta.recent : {};
            m.recentHourly = meta.recentHourly && typeof meta.recentHourly === 'object' ? meta.recentHourly : {};
            // 照参考 store.js mergeBackfillHourly：逐小时回填按小时合并覆盖、保留最近 15 天。
            m.backfillHourly = mergeBackfillHourly(switchedAcct ? [] : prev.backfillHourly, meta.backfillHourly, Date.now()); // 切号同上，不回灌旧账号逐小时
            m.overviewUpdatedAt = Date.now(); // 今日实时 asOf：昨日同期只比到同步时刻为止
            // 照参考 recordTodayTrace：每次 recent 的累计快照留痕，供非 UTC 单日汇总插值拆分。
            m.todayTrace = recordTodayTrace(m.todayTrace, m.recent, Date.now());
          }
          // 涨粉合并（原版 store.mergeOverview 涨粉分支）：legacy 整库清零/schema v2/
          // 快照14天/轨迹采样；手动同步 force 采样（原版 ingest force=reason==='manual'）。
          // 关键：Object.assign 已把 meta.followDaily（本次窗口，如 7 天）覆盖到 m，
          // 合并前必须恢复 prev 的历史 followDaily，否则每次同步清掉历史、30 天卡
          // 永远只有最近 7 天（Stone 实机 +404 vs 原版 +2,863 的根因）。切号已清零除外。
          if (FT && meta && Object.prototype.hasOwnProperty.call(meta, 'followDaily')) {
            const switched = meta.handle && prev.handle && String(meta.handle).toLowerCase() !== String(prev.handle).toLowerCase();
            m.followDaily = switched ? {} : (prev.followDaily && typeof prev.followDaily === 'object' ? prev.followDaily : {});
            try {
              FT.mergeFollowOverview(m, {
                followDaily: meta.followDaily, followSource: meta.followSource,
                recentFollows: meta.recentFollows,
                verifiedFollowers: meta.verifiedFollowers,
                followers: Number(meta.followers) > 0 ? Number(meta.followers) : (Number(m.followers) > 0 ? Number(m.followers) : null),
              }, Date.now(), uiTz(), { force: !!meta.manualSync });
              const followDays = Object.keys(m.followDaily || {}).length;
              const replayDailyDays = meta.daily ? Object.keys(meta.daily).length : 0;
              if (m.followSchemaVersion === 2 && (followDays >= 30 || replayDailyDays >= 30)) {
                m.followersMigratedAt = m.followersMigratedAt || Date.now();
              }
            } catch (e) {}
          }
          // 发薪庆祝新字段默认值（原版 store emptyAccount: payoutEstimateSnapshots/celebratedPayouts）
          if (!m.payoutEstimateSnapshots || typeof m.payoutEstimateSnapshots !== 'object') m.payoutEstimateSnapshots = {};
          if (!m.payoutForecasts || typeof m.payoutForecasts !== 'object') m.payoutForecasts = {};
          // 0.1.30 store.mergeOcr：到账合并后把可对照快照固化进 payoutForecasts
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'payouts')) {
            try {
              const st = window.XAM && window.XAM.store;
              if (st && st.forecastHistory) {
                m.payoutForecasts = Object.fromEntries(st.forecastHistory({
                  ocr: { payouts: m.payouts || [] },
                  payoutForecasts: m.payoutForecasts,
                  payoutEstimateSnapshots: m.payoutEstimateSnapshots,
                }).map(({ date, snapshot }) => [date, snapshot]));
              }
            } catch (e) {}
          }
          if (!m.celebratedPayouts || typeof m.celebratedPayouts !== 'object') m.celebratedPayouts = {};
          const prevSnapshots = prev.payoutEstimateSnapshots;
          const isPayoutSync = !!(meta && Object.prototype.hasOwnProperty.call(meta, 'payouts'));
          const isOverviewSync = !!(meta && Object.prototype.hasOwnProperty.call(meta, 'daily'));
          // 同步冻结下一期预估（原版 mergeOverview/mergeOcr 均 recordEstimateSnapshot）
          if (DC && (isPayoutSync || isOverviewSync)) {
            try { DC.recordEstimateSnapshot(m, estimateForMeta(m), Date.now()); } catch (e) {}
          }
          chrome.storage.local.set({ [KEY]: Object.assign({}, cur, patch), [META]: m }, () => {
            resolve();
            // 同步前后对比：新到账才庆祝（原版 ingest ocr 后 maybeCelebrateNewPayout）
            if (isPayoutSync) maybeCelebrateNewPayout(prev, m, prevSnapshots);
          });
        });
      } catch (e) { resolve(); }
    })).catch(() => {});
  }

  function writeHistory(payouts) {
    // 历史到账 + 对应周期认证浏览 → RPM 校准行（有 daily 才拼，不编造）
    try {
      chrome.storage.local.get(META, (res) => {
        if (readFailed()) return;
        const daily = res && res[META] && res[META].daily;
        if (!daily || !payouts.length) return;
        const lines = payouts.map((p) => {
          // 商店版 core/estimate.js cycleWindow：发放日 P 对应窗口
          // [P-16, P-2)，即 P-16 至 P-3 共 14 天（此前误用 [P-13,P]，
          // 错位窗口会污染 RPM 校准单价）。
          const w = EC && EC.cycleWindowKeys ? EC.cycleWindowKeys(p.date) : null;
          const end = Date.parse(p.date + 'T00:00:00Z');
          const fromKey = w ? w.from : new Date(end - 16 * 86400000).toISOString().slice(0, 10);
          const toKey = w ? w.to : new Date(end - 2 * 86400000).toISOString().slice(0, 10);
          let v = 0;
          for (const [d, val] of Object.entries(daily)) {
            const impV = val && Number(val.impV); // 字符串 impV 不拼串、负数不污染校准（数值口径同面板 exactCount 严格有限）
            if (d >= fromKey && d < toKey && Number.isFinite(impV) && impV > 0) v += impV;
          }
          return v > 0 && Number.isFinite(Number(p.amount)) ? p.date + ' ' + p.amount + ' ' + v : null;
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
        if (readFailed()) return;
        const st = (r && r['xam_settings_v1']) || {};
        if (st.earnBackfill90 === false) return;
        const b = (r && r[BF]) || {};
        const now = Date.now();
        if (b.at && now - b.at < 12 * 3600000) return;
        const daily = (r && r[META] && r[META].daily) || {};
        if (Object.keys(daily).length >= 60) return;
        chrome.storage.local.set({ [BF]: { at: now, status: 'pending' } }, () => {
          try { window.postMessage({ source: SYNC_REQ, type: 'arm', nonce: SYNC_NONCE }, location.origin); } catch (e) {}
          window.postMessage({ source: CTRL, type: 'backfill90', nonce: SYNC_NONCE }, location.origin);
        });
      });
    } catch (e) {}
  }

  /** v1.9.202：把收益/分析接口解析出的本人资料落到持久快照（对齐 XGuru 账号对象）。
   *  只合并非空的真实值，绝不写 0/空串覆盖已有资料；工作台据此兜底，避免跨天退化。 */
  function saveProfile(patch) {
    if (!patch) return;
    try {
      chrome.storage.local.get(PROFILE, (r) => {
        if (readFailed()) return;
        const cur = (r && r[PROFILE]) || {};
        // 快照是单槽：切号后旧账号 handle/followers 残留会让工作台 hydrate
        // 按 handle 不匹配整包拒绝（粉丝总数恒缺失的根因之一）。新 handle 与
        // 快照不一致时整包重置，只留本次真实值，绝不跨账号合并。
        const crossAcct = typeof patch.handle === 'string' && patch.handle && cur.handle &&
          String(cur.handle).toLowerCase() !== patch.handle.toLowerCase();
        const next = crossAcct ? {} : Object.assign({}, cur);
        let changed = false;
        for (const k of ['handle', 'avatar', 'name', 'followers']) {
          const v = patch[k];
          const valid = k === 'followers' ? (Number(v) > 0) : (typeof v === 'string' && v.length > 0);
          if (valid && next[k] !== v) { next[k] = v; changed = true; }
        }
        if (changed) {
          next.updatedAt = Date.now();
          chrome.storage.local.set({ [PROFILE]: next });
        }
      });
    } catch (e) {}
  }

  let manualForceUntil = 0;
  function consumeManualForce() {
    const on = Date.now() <= manualForceUntil;
    if (on) manualForceUntil = 0;
    return on;
  }
  /* 文章标题补全链（照商店版 content/main.js:455-494 maybeFetchArticleTitles +
   * 767-795 ingest UserArticlesTweets/ArticleEntitiesSlice + 3386-3402 重试移植）：
   * content 入库后发现无标题文章帖 → 请 MAIN world 拉 UserArticlesTweets →
   * articles 响应 parseArticleTitles 后合并标题缓存（≤400）并回填帖子。
   * attempted 按 handle:id 去重防重复请求；no_webpack_op 最多重试 2 次（间隔 3.5s，
   * 等 webpack chunk 加载）；手动同步清 attempted（requestSync 非 auto 时）。 */
  const articleFetchAttempted = new Set();
  let articleWebpackRetries = 0;
  let pendingArticleKeys = [];
  let articleRetryTimer = null;
  let lastContentState = null; // { posts, handle, userId } 供重试时复查缺口
  function maybeFetchArticleTitles(state) {
    if (state) lastContentState = state;
    const st = lastContentState;
    if (!st || !Array.isArray(st.posts)) return;
    const prefix = String(st.handle || '').toLowerCase() + ':';
    // needExcerpt 照商店版 content/main.js:466-469：已开通收益且 AI 引擎为
    // X Grok 时，近 21 天文章缺节选也触发补全（不只无标题）；咱们引擎字段
    // aiEngineMode='grok' 对应原版 aiProvider='x-grok'，默认 custom 不触发。
    const decide = (needExcerpt) => {
      const recent = Date.now() - 21 * 86400000;
      const missing = st.posts.filter((p) => p && p.kind === 'article'
        && (!p.text || (needExcerpt && !p.articleExcerpt && Number(p.createdAt) >= recent))
        && !articleFetchAttempted.has(prefix + (p.articleId || p.id)));
      if (!missing.length) return;
      pendingArticleKeys = missing.map((p) => prefix + (p.articleId || p.id));
      for (const k of pendingArticleKeys) articleFetchAttempted.add(k);
      // 先恢复脱敏模板（跨刷新 articlesTpl 为空时靠存储模板重放），再发补全命令
      try {
        chrome.storage.local.get(TPL, (r) => {
          if (!readFailed() && r && r[TPL]) syncPost({ type: 'restore', tpls: r[TPL] });
          syncPost({ type: 'fetchArticles', reqId: ++syncSeq, userId: st.userId || null });
        });
      } catch (e) { syncPost({ type: 'fetchArticles', reqId: ++syncSeq, userId: st.userId || null }); }
    };
    try {
      chrome.storage.local.get([META, 'xam_settings_v1'], (r) => {
        if (readFailed()) { decide(false); return; }
        const meta = (r && r[META]) || {};
        const set = (r && r['xam_settings_v1']) || {};
        const engine = String(set.aiEngineMode != null ? set.aiEngineMode : set.aiProvider || '').toLowerCase();
        decide(meta.status === 'enrolled' && (engine === 'grok' || engine === 'x-grok'));
      });
    } catch (e) { decide(false); }
  }
  function onArticlesDone(d) {
    if (!d.ok && d.reason === 'no_webpack_op' && articleWebpackRetries < 2) {
      for (const k of pendingArticleKeys) articleFetchAttempted.delete(k);
      articleWebpackRetries++;
      clearTimeout(articleRetryTimer);
      articleRetryTimer = setTimeout(() => maybeFetchArticleTitles(), 3500);
    }
  }

  function onCapture(kind, text, encoding, verifiedOnly) {
    // v1.9.158：收益页接口返回 Jetfuel 二进制帧（非 JSON），专用解析层解码
    if (kind === 'rewards' && encoding === 'base64') {
      const JC = window.XAM && window.XAM.JetfuelCore;
      const r = JC ? JC.parseOcrJetfuel(text) : null;
      // 无派息不丢 rewards：未开通/审核中/暂停账号没有 payouts，但 status/progress/
      // needsPremium/analyticsLocked 都是有效数据，必须落盘（协调者遗留项）。
      const hasRewards = r && (r.payouts.length || r.total != null || r.nextPayoutDate
        || (r.status && r.status !== 'unknown') || (r.progress && r.progress.length)
        || r.needsPremium != null || r.analyticsLocked);
      if (!hasRewards) { store({}, { error: 'rewards-shape' }); return; }
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts,
        total: r.total, totalSource: r.totalSource || null, nextPayoutDate: r.nextPayoutDate,
        progress: r.progress || [], needsPremium: r.needsPremium != null ? r.needsPremium : null,
        analyticsLocked: !!r.analyticsLocked });
      if (r.payouts.length) writeHistory(r.payouts);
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
      // v1.9.202：本人粉丝/昵称/头像落持久快照（解析自官方概览响应，权威且与当日统计解耦）
      saveProfile({ handle: o.handle, followers: o.followers, name: o.displayName, avatar: o.avatar });
      if (s.dailyVerified != null) patch.earnDaily = String(s.dailyVerified);
      store(patch, { error: null, followers: Number(o.followers) > 0 ? Number(o.followers) : undefined, daily: o.daily, recent: o.recent || {}, recentHourly: o.recentHourly || {},
        followDaily: o.followDaily || {}, followSource: o.followSource, recentFollows: o.recentFollows || {},
        verifiedFollowers: o.verifiedFollowers != null ? o.verifiedFollowers : undefined,
        manualSync: consumeManualForce(),
        backfillHourly: o.backfillHourly || [],
        verifiedRatio: s.verifiedRatio, source: 'overview', handle: o.handle || null,
        // null = 页面状态未识别；false = 明确未勾选 Verified。两者都不能当认证曝光。
        verifiedOnly: typeof verifiedOnly === 'boolean' ? verifiedOnly : null });
      // 扩窗只走常规同步（requestSync 按 daily<60 决定 expand90），不再独立补齐重放
    } else if (kind === 'rewards') {
      const r = SC.parseRewards(json);
      if (!r) { store({}, { error: 'rewards-shape' }); return; }
      // 同 jetfuel 路径：无派息也存 status/progress/needsPremium，analyticsLocked 按付费墙判定补齐
      // total/nextPayoutDate 照商店版 parseOcrJson→mergeOcr 落盘（此前 JSON
      // 路径只存 status/payouts，累计与下次发放日被丢，jetfuel 路径才有）
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts,
        total: r.total != null ? r.total : null, totalSource: r.totalSource || null,
        nextPayoutDate: r.nextPayoutDate || null,
        progress: r.progress || [], needsPremium: r.needsPremium != null ? r.needsPremium : null,
        analyticsLocked: r.needsPremium === true });
      if (r.payouts.length) writeHistory(r.payouts);
    } else if (kind === 'articleDetail') {
      // 详情页响应补节选（商店版 content/main.js:1604-1618
      // ingestTweetContextCapture + core/store.js mergeArticleDetails）：
      // 只补已在本人分析库里的文章，防串他人回复/引用里的文章。
      const parsed = SC.parseArticleTitles(json);
      if (!parsed || !parsed.excerpts) return;
      try {
        chrome.storage.local.get('xam_earnings_content_v1', (r) => {
          if (readFailed()) return;
          const prev = (r && r.xam_earnings_content_v1) || {};
          const posts = Array.isArray(prev.posts) ? prev.posts : [];
          if (!posts.some((p) => p && p.kind === 'article')) return;
          SC.mergeArticleDetails(posts, parsed);
          chrome.storage.local.set({ xam_earnings_content_v1: Object.assign({}, prev, {
            posts, updatedAt: Date.now(),
          }) });
          if (lastContentState) lastContentState.posts = posts;
        });
      } catch (e) {}
    } else if (kind === 'articles') {
      // UserArticlesTweets / ArticleEntitiesSlice → 标题映射合并缓存并回填（原版 ingest）
      const parsed = SC.parseArticleTitles(json);
      if (!parsed) return;
      try {
        chrome.storage.local.get('xam_earnings_content_v1', (r) => {
          if (readFailed()) return;
          const prev = (r && r.xam_earnings_content_v1) || {};
          const posts = Array.isArray(prev.posts) ? prev.posts : [];
          const articleTitles = SC.mergeArticleTitleCache(prev.articleTitles, parsed);
          SC.applyArticleTitles(posts, articleTitles, parsed.excerpts);
          chrome.storage.local.set({ xam_earnings_content_v1: Object.assign({}, prev, {
            posts, articleTitles, updatedAt: Date.now(),
          }) });
          if (lastContentState) lastContentState.posts = posts;
        });
      } catch (e) {}
    } else if (kind === 'content') {
      // v1.9.199 立即同步：contentPageQuery 解析出的帖子指标落独立 key，不覆盖工作台归档
      const posts = SC.parseContent(json);
      if (!posts) return;
      // 按 id 累积合并（保留 120 天）：单次响应只覆盖所选范围，整表覆盖会把
      // 今日发布在切到旧范围后清空；同 id 以新响应为准。
      try {
        chrome.storage.local.get('xam_earnings_content_v1', (r) => {
          if (readFailed()) return;
          const prev = (r && r.xam_earnings_content_v1) || {};
          const byId = new Map();
          for (const p of (Array.isArray(prev.posts) ? prev.posts : [])) if (p && p.id) byId.set(String(p.id), p);
          for (const p of posts) if (p && p.id) {
            const old = byId.get(String(p.id));
            // 新响应正文为空时保留旧正文，不把已存文字冲掉；
            // 文章字段同原版 store.mergeContent：articleId/title/text/excerpt 旧值兜底
            const mergedPost = Object.assign({}, p);
            if (old) {
              if (!mergedPost.articleId && old.articleId) mergedPost.articleId = old.articleId;
              if (!mergedPost.title && old.title) mergedPost.title = old.title;
              if (!p.text && old.text) mergedPost.text = old.text; // 空正文不冲旧文
              // 原版 store.mergeContent：inReplyTo/noteExcerpt 旧值兜底，补回父帖即回复
              if (!mergedPost.inReplyToStatusId && old.inReplyToStatusId) { mergedPost.inReplyToStatusId = old.inReplyToStatusId; mergedPost.kind = 'reply'; }
              if (!mergedPost.noteExcerpt && old.noteExcerpt) mergedPost.noteExcerpt = old.noteExcerpt;
              if (!mergedPost.publicLinks && old.publicLinks) mergedPost.publicLinks = old.publicLinks; // 0.1.31 parse.js publicLinks 旧值兜底
              if ((!mergedPost.media || mergedPost.media === 'none') && old.media && old.media !== 'none') { mergedPost.media = old.media; mergedPost.hasMedia = true; }
              if (old.articleExcerpt) mergedPost.articleExcerpt = SC.bestExcerpt(old.articleExcerpt, mergedPost.articleExcerpt);
              if (mergedPost.articleId && mergedPost.kind !== 'reply') mergedPost.kind = 'article';
            }
            byId.set(String(p.id), mergedPost);
          }
          const cutoff = Date.now() - 120 * 86400000;
          // 第七轮 B 存储增长：120 天窗口外再封条数 5000（同原创归档
          // POST_ARCHIVE_CAP 口径；原版 store.js mergeContent 亦只有
          // KEEP_POST_DAYS=120，高频发帖/回复 120 天可累积数万条整包重写）。
          const merged = [...byId.values()]
            .filter((p) => Number(p.createdAt) >= cutoff)
            .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
            .slice(0, 5000);
          // 已缓存标题先回填（原版 mergeContent 末尾 applyArticleTitles）
          SC.applyArticleTitles(merged, prev.articleTitles || {});
          const handle = posts.handle || prev.handle || null;
          const userId = posts.userId || prev.userId || null;
          chrome.storage.local.set({ xam_earnings_content_v1: {
            posts: merged, updatedAt: Date.now(), handle, userId,
            articleTitles: SC.mergeArticleTitleCache(prev.articleTitles || {}, {}), // 第七轮 B：同原版标题缓存封顶 400，导入/存量超限在此收敛
          } }, () => maybeFetchArticleTitles({ posts: merged, handle, userId }));
        });
      } catch (e) {}
      // v1.9.202：contentPageQuery 的 viewer 头像/昵称同样落快照
      saveProfile({ avatar: posts.avatar, name: posts.displayName });
    }
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin)) return;
    const d = ev.data;
    // 验章：只认 earnings-tap 回显 SYNC_NONCE 的 capture/tpl/ack（我方加固，原版无）
    if (!d || d.source !== '__XAM_EARN__' || d.nonce !== SYNC_NONCE) return;
    if (d.type === 'capture') onCapture(d.kind, d.text, d.encoding, d.verifiedOnly);
    else if (d.type === 'backfill-ack') {
      try { chrome.storage.local.set({ [BF]: { at: Date.now(), status: d.ok ? 'ok' : 'unavailable' } }); } catch (e) {}
    } else if (d.type === 'tpl') {
      // v1.9.202：MAIN world 转来的脱敏模板，落盘供跨刷新恢复；绝不含 headers/凭据
      try {
        chrome.storage.local.get(TPL, (r) => {
          if (readFailed()) return;
          const cur = (r && r[TPL]) || {};
          // 第七轮 B：模板键白名单收敛（存量/导入塞入的任意键不再永久留盘）
          const next = {};
          for (const kk of ['overview', 'content', 'articles']) if (cur[kk]) next[kk] = cur[kk];
          // 模板只接受 X 官方域名上对应只读查询，防存储被污染后带认证头重放到外站
          const op = d.kind === 'overview' ? 'accountoverviewdailyquery' : d.kind === 'content' ? 'contentpagequery'
            : d.kind === 'articles' ? '(?:userarticlestweets|articleentitiesslice)' : '';
          let tplOk = false;
          try { const u = new URL(d.tpl && d.tpl.url, location.origin);
            tplOk = !!op && u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') &&
              ['x.com', 'api.x.com', 'twitter.com', 'api.twitter.com'].includes(u.hostname.replace(/\.$/, '')) &&
              /^(GET|POST)$/i.test((d.tpl.init && d.tpl.init.method) || 'GET') &&
              new RegExp('/graphql/[^/]+/' + op + '$', 'i').test(u.pathname); } catch (e) {}
          // 第七轮 B：url/body 单条封顶（2048 同媒体 url 口径、32768 足够
          // GraphQL variables；此前 nonce 通道可把任意长字符串落盘）
          if (tplOk) next[d.kind] = { url: String(d.tpl.url).slice(0, 2048), init: { method: (d.tpl.init && d.tpl.init.method) || 'GET',
            ...(d.tpl.init && typeof d.tpl.init.body === 'string' ? { body: d.tpl.init.body.slice(0, 32768) } : {}) } };
          chrome.storage.local.set({ [TPL]: next });
        });
      } catch (e) {}
    }
  });

  /* v1.9.199 立即同步：独立 nonce 命令桥，触发 MAIN world 重放本页自己的
   * overview + content 只读查询；与 90 天补齐通道隔离，结果仍走 onCapture 落盘。 */
  let syncArmed = false;
  function syncPost(data) {
    try {
      if (!syncArmed) { syncArmed = true; window.postMessage({ source: SYNC_REQ, type: 'arm', nonce: SYNC_NONCE }, location.origin); }
      window.postMessage(Object.assign({ source: SYNC_REQ, nonce: SYNC_NONCE }, data), location.origin);
    } catch (e) {}
  }
  try { window.postMessage({ source: SYNC_REQ, type: 'arm', nonce: SYNC_NONCE }, location.origin); } catch (e) {}
  let syncSeq = 0;
  const syncWaiters = new Map();
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin) || !ev.data || ev.data.source !== SYNC_RES || ev.data.nonce !== SYNC_NONCE) return; // 验章+reqId（我方加固，原版无）
    if (ev.data.type === 'articlesDone') { onArticlesDone(ev.data); return; }
    if (ev.data.type !== 'syncDone') return;
    const cb = syncWaiters.get(ev.data.reqId);
    if (!cb) return;
    syncWaiters.delete(ev.data.reqId);
    cb(ev.data);
  });
  let syncInflight = 0;
  let followerBackfilling = false;
  function emitSyncState(auto) {
    try { window.dispatchEvent(new CustomEvent('xam_sync_state', { detail: { syncing: syncInflight > 0 || followerBackfilling, auto: !!auto } })); } catch (e) {}
  }
  function requestSync(auto) {
    if (followerBackfilling) return Promise.resolve({ ops: [], skipped: true });
    if (!auto) {
      manualForceUntil = Date.now() + 25000; // 手动同步轨迹强制采样
      // 原版 triggerSync('manual')：清文章标题 attempted 并重置 webpack 重试计数
      articleFetchAttempted.clear();
      articleWebpackRetries = 0;
    }
    payoutSyncActive = true;
    maybeShowPayoutChecking(); // 发薪窗口查收浮卡（每日一次）
    syncInflight++; emitSyncState(auto);
    return new Promise((resolve) => {
      const settle = (v) => { syncInflight = Math.max(0, syncInflight - 1); emitSyncState(auto); payoutSyncActive = syncInflight > 0; const PC = payoutCelebration(); if (PC) PC.hideChecking(); resolve(v); };
      const reqId = ++syncSeq;
      const timer = setTimeout(() => { syncWaiters.delete(reqId); settle({ ops: [] }); }, 20000); // 原版 20 秒超时
      syncWaiters.set(reqId, (data) => { clearTimeout(timer); settle(data || { ops: [] }); });
      // 历史不足 60 天才扩窗到 90 天；已够时保留页面原跨度，不改查询口径
      try {
        chrome.storage.local.get(META, (r) => {
          // 读失败不扩窗（宁可少同步，不按空历史误判）
          const meta = (!readFailed() && r && r[META]) || {};
          const dailyCount = Object.keys(meta.daily || {}).length;
          const followCount = Object.keys(meta.followDaily || {}).length;
          // 原版 buildReplayTemplates：daily<60 或涨粉迁移未完成 → overview 扩窗 90 天
          // 近 35 天涨粉覆盖不足 30 天就扩窗 90 天自愈（历史曾被覆盖清掉时
          // migratedAt 已置位、原版门禁不再扩窗，30 天卡永远填不满，故去掉该门）
          const followRecent = Object.keys(meta.followDaily || {}).filter((d) => d >= new Date(Date.now() - 35 * 86400000).toISOString().slice(0, 10)).length;
          const needFollowMigration = meta.followSchemaVersion !== 2 || followRecent < 30;
          syncPost({ type: 'sync', reqId, expand90: !readFailed() && (dailyCount < 60 || needFollowMigration) });
        });
      } catch (e) { syncPost({ type: 'sync', reqId, expand90: false }); }
    });
  }
  /* 365 天涨粉回填（原版 main.js triggerFollowerYearBackfill/finishSync）：
   * 只重放 overview、minSpanDays:365+disablePrevious、超时 25 秒；
   * 成功（含 overview）写 followersBackfilledAt。守卫：同步中/回填中/无模板不触发。 */
  function emitBackfillState() {
    try { window.dispatchEvent(new CustomEvent('xam_follower_backfill', { detail: { backfilling: followerBackfilling } })); } catch (e) {}
  }
  function requestFollowerYearBackfill() {
    if (followerBackfilling || syncInflight > 0) return Promise.resolve({ ops: [], skipped: true });
    followerBackfilling = true; emitBackfillState(); emitSyncState(false);
    return new Promise((resolve) => {
      const settle = (v) => {
        followerBackfilling = false; emitBackfillState(); emitSyncState(false);
        if (v && Array.isArray(v.ops) && v.ops.indexOf('overview') >= 0) {
          store({}, { followersBackfilledAt: Date.now() });
        }
        resolve(v || { ops: [] });
      };
      try {
        chrome.storage.local.get(TPL, (r) => {
          const tpls = (!readFailed() && r && r[TPL]) || {};
          if (!tpls.overview) { settle({ ops: [], skipped: true }); return; }
          syncPost({ type: 'restore', tpls });
          const reqId = ++syncSeq;
          const timer = setTimeout(() => { syncWaiters.delete(reqId); settle({ ops: [] }); }, 25000);
          syncWaiters.set(reqId, (data) => { clearTimeout(timer); settle(data || { ops: [] }); });
          syncPost({ type: 'sync', reqId, followerYear: true });
        });
      } catch (e) { settle({ ops: [] }); }
    });
  }
  try {
    window.XAM = window.XAM || {};
    window.XAM.earningsSync = window.XAM.earningsSync || {};
    window.XAM.earningsSync.now = requestSync;
    window.XAM.earningsSync.followerYearBackfill = requestFollowerYearBackfill;
    window.XAM.earningsSync.isFollowerBackfilling = () => followerBackfilling;
  } catch (e) {}

  /* v1.9.202 自动同步（对齐参考 XGuru）：默认每 3 分钟重放本页自己发出的
   * overview/content 只读查询，X 回填的最新曝光才会落库，工作台「本期曝光」
   * 数字才能像参考扩展一样自动增长。仅页面可见时触发；设置可关闭/调间隔。
   * 刷新页面后内存模板丢失，先从存储恢复脱敏模板，认证头由 MAIN world 内存快照补齐。 */
  let autoSyncing = false;
  let autoTimer = null;
  function restoreTpl() {
    try {
      chrome.storage.local.get(TPL, (r) => {
        if (readFailed()) return;
        const tpls = (r && r[TPL]) || {};
        if (tpls.overview || tpls.content || tpls.articles) syncPost({ type: 'restore', tpls });
      });
    } catch (e) {}
  }
  function autoSyncOnce(force) {
    if (autoSyncing) return;
    autoSyncing = true;
    const done = () => { autoSyncing = false; };
    try {
      chrome.storage.local.get(['xam_settings_v1', TPL, AUTO], (r) => {
        if (readFailed()) { done(); return; }
        const st = (r && r['xam_settings_v1']) || {};
        if (st.earnAutoSync === false && !force) { done(); return; }
        const tpls = (r && r[TPL]) || {};
        if (!tpls.overview && !tpls.content) { done(); return; }
        const now = Date.now();
        const last = (r && r[AUTO] && r[AUTO].at) || 0;
        const interval = Math.max(3, Number(st.earnSyncIntervalMin) || 3) * 60000; // 原版下限 3 分钟
        if (!force && now - last < interval) { done(); return; }
        if (followerBackfilling) { done(); return; } // 回填中不落 AUTO, 否则本次被 requestSync 跳过还吞掉整间隔
        try { chrome.storage.local.set({ [AUTO]: { at: now } }); } catch (e) {}
        // 先把存储里的模板恢复到 MAIN world（跨刷新场景），再触发重放
        syncPost({ type: 'restore', tpls });
        requestSync(true).then(done, done);
      });
    } catch (e) { done(); }
  }
  function startAutoSync() {
    if (typeof autoTimer === 'function') autoTimer(); else if (autoTimer) clearInterval(autoTimer); // 第十一轮 B：同 workbench hotTimer 口径
    // 每 30 秒检查一次是否到点，真正间隔由 earnSyncIntervalMin 控制
    autoTimer = onTick800(() => {
      if (document.visibilityState !== 'visible') return;
      autoSyncOnce(false);
    }, 30000);
    // 页面刚载入：恢复模板并尝试一次（受间隔约束，不会每次刷新都打请求）。
    // 商店版 main.js:450 setHandle 后 setTimeout(checkAutoSync, 3000)，
    // 热点首刷才是 1500（:451 radar tab）；收益首查此前 1500 与热点抢首屏。
    setTimeout(() => { restoreTpl(); autoSyncOnce(false); }, 3000);
    document.addEventListener('visibilitychange', (e) => {
      if (e.isTrusted === false) return; // 合成 visibilitychange 不提前拉收益同步（间隔门控外再自守，light DOM/isolated 监听页面可派发）
      if (document.visibilityState === 'visible') autoSyncOnce(false);
    });
  }
  try {
    window.XAM = window.XAM || {};
    window.XAM.earningsSync = window.XAM.earningsSync || {};
    window.XAM.earningsSync.auto = autoSyncOnce;
  } catch (e) {}
  // 一次性清存量逐小时桶：旧模板/旧合并保留的头部桶会让今日实时长期偏高，
  // 清掉后由常规同步按现行模板重新采。模板保留，避免同步链断掉。
  try { chrome.storage.local.get([META, 'xam_earn_purge_v2'], (r) => {
    if (readFailed()) return;
    if (r && r['xam_earn_purge_v2']) return;
    const m = Object.assign({}, (r && r[META]) || {}, { recent: {}, recentHourly: {}, backfillHourly: [], todayTrace: {} });
    chrome.storage.local.set({ [META]: m, xam_earn_purge_v2: Date.now() });
  }); } catch (e) {}
  startAutoSync();

  // v1.9.157：X 页面不再挂载任何收益浮层；数据只写本地，展示交给设置页总览。
})();
