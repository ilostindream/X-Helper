/* 收益同步隔离接收层（干净室）：解析 MAIN 转交响应写 storage 供设置页展示；
 * v1.9.157 移除页面浮层；v1.9.163 历史<60 天请 MAIN 扩 90 天取往期窗口反推单价
 * （仅分析页、默认开可关、12h 一次、只改时间范围）。 */
(function () {
  'use strict';
  const onTick800 = (window.XAM && window.XAM.onTick800) || ((fn, ms) => setInterval(fn, ms)); // S1-15 共用垫片
  if (window.__xamEarningsUi) return; // 双重注入不叠监听/定时器
  const SC = window.XAM && window.XAM.EarningsSyncCore;
  const EC = window.XAM && window.XAM.EarningsCore;
  const DC = window.XAM && window.XAM.EarningsDashboardCore;
  if (!SC) return; // 依赖未就绪不设守卫，后续注入仍可启动
  window.__xamEarningsUi = true;
  const KEY = 'xam_earnings_v1';
  const META = 'xam_earnings_sync_v1';
  const BF = 'xam_earnings_backfill_v1';   // 独立 key，不与 daily 合并链路竞争
  const TPL = 'xam_earn_tpl_v1';           // v1.9.202：脱敏查询模板（只有 url/method/body，无凭据）
  const PROFILE = 'xam_account_profile_v1';// v1.9.202：本人头像/昵称/粉丝快照（对齐 上游 按账号持久保存）
  const AUTO = 'xam_earn_auto_v1';         // 自动同步时间戳
  // 第十七轮 C 存储损坏恢复：盘上收益/meta/内容/资料字符串或数组冒充
  // 对象时 Object.assign 产下标键写回扩散，读-改-写一律 plain 守卫。
  const plainE = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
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
  /* 第二十二轮 B 收益多账号隔离：账号域键写前过 swapGateDecision，换仓未清或
 * 捕获账号≠活跃账号丢弃（下轮正确分账重采），活跃未探明不拦；rewards 以捕获
 * 时刻页面账号盖 _owner 只作门控不落盘。 */
  const ACTIVE_KEY = 'xam_active_account_v1';
  const SWAP_KEY = 'xam_acct_swap_v1';
  function pageHandle() {
    try {
      const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
      const m = btn && /@([A-Za-z0-9_]{1,15})\b/.exec(btn.textContent || '');
      if (m) return m[1].toLowerCase();
      const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      const href = a && a.getAttribute('href');
      const seg = href && /^\/([A-Za-z0-9_]{1,15})\/?$/.exec(href);
      if (seg) return seg[1].toLowerCase();
      // 第二十三轮 A：盖章失败（handle=''）时门控放行是残余漏口，识别源
      // 扩到同 content detectSelf 的导航按钮 @handle（排除主内容区推文钮）
      const btns = document.querySelectorAll('header button, nav button, [role="navigation"] button');
      for (const b of btns) {
        if (b.closest && b.closest('main, [data-testid="primaryColumn"]')) continue;
        const mm = /@([A-Za-z0-9_]{1,15})\b/.exec(b.textContent || '');
        if (mm) return mm[1].toLowerCase();
      }
    } catch (e) {}
    return '';
  }
  function captureBlocked(res, handle) {
    const SK = window.XAM && window.XAM.storageKeys;
    if (SK && SK.swapGateDecision) return SK.swapGateDecision(res && res[SWAP_KEY], res && res[ACTIVE_KEY], handle || '').blocked;
    const marker = res && res[SWAP_KEY];
    if (marker && (marker.state === 'pending' || marker.state === 'committed' || marker.state === 'failed')) return true;
    const active = typeof (res && res[ACTIVE_KEY]) === 'string' ? res[ACTIVE_KEY].toLowerCase() : '';
    const h = typeof handle === 'string' ? handle.replace(/^@+/, '').toLowerCase() : '';
    return !!(active && h && active !== h);
  }

  /* 时区设置缓存（storage 变更同步更新）。收益到账数据（payouts/预估
   * 快照/固化对照）照常同步落盘。 */
  let tzSetting = 'auto';
  // 选定时区同步进 Timezone.setCurrent：首帧渲染前各消费方
  // （工作台/设置页/快照打标）用同一解析值，不各自猜 auto。
  const syncCurrentTz = () => {
    const T = window.XAM && window.XAM.Timezone;
    if (!T || typeof T.setCurrent !== 'function') return;
    try { T.setCurrent(uiTz()); } catch (e) {}
  };
  // 同 workbench resolveZone/module-adapter 迁移口径：迁移前上海默认按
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
      applyTzSetting(changes.xam_settings_v1.newValue);
      syncCurrentTz();
    });
  } catch (e) {}
  const uiLang = () => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang(); return l === 'en' || l === 'ja' ? l : 'zh'; } catch (e) { return 'zh'; } };
  function uiTz() { return window.XAM.settings.resolveTimezone(tzSetting, uiLang()); } // S2-13 单源

  /** 与工作台 computeCycle 同口径（S2-16 组装单源，冻结快照=面板所见预估） */
  function estimateForMeta(m) {
    if (!DC || !EC || !m) return null;
    return DC.assembleEstimate({ meta: m, zone: uiTz() }).est;
  }

  /** 逐日曝光按日期合并（新数据覆盖同日），保留最近 400 天（原版 store.js:14-72）。
   *  分析页每次只给当前所选时间范围，覆盖式写入会让历史期窗口永远凑不满 14 天。 */
  function mergeDaily(oldDaily, newDaily) {
    const out = Object.assign({}, oldDaily || {});
    const calDay = (k) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
      const d = new Date(k + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === k; };
    let cutoff = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
    let latest = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const newKeys = (newDaily && typeof newDaily === 'object')
      ? Object.keys(newDaily).filter((k) => calDay(k) && newDaily[k] && typeof newDaily[k] === 'object') : [];
    // 第十轮E：系统时钟改快/改慢超过保留窗时，按墙钟裁剪会把 400 天
    // 逐日曝光整库删空、新数据也整批拒收并落盘。newDaily 日期来自
    // 服务端：整批落在墙钟窗外且与已存最新日相距 ≤400 天（数据连续、
    // 只是墙钟漂移）时窗口改锚数据最新日；纯历史区间同步与已存数据
    // 不连续、crafted 远未来批次不锚定，仍按墙钟窗拒绝。无新数据时
    // 不按墙钟裁旧史（空同步+时钟漂移同样整库删空），只清非法日键。
    // 时钟正常时与原口径逐日一致。
    if (!newKeys.length) {
      for (const k of Object.keys(out)) if (!calDay(k)) delete out[k];
      return out;
    }
    if (!newKeys.some((k) => k >= cutoff && k <= latest)) {
      const oldKeys = Object.keys(out).filter(calDay).sort();
      const oldMax = oldKeys.length ? oldKeys[oldKeys.length - 1] : null;
      const oldMaxTs = oldMax ? Date.parse(oldMax + 'T00:00:00Z') : null;
      const cand = newKeys.filter((k) => oldMaxTs == null
        || Date.parse(k + 'T00:00:00Z') <= oldMaxTs + 400 * 86400000).sort();
      const anchor = cand.length ? cand[cand.length - 1] : null;
      if (anchor && (oldMaxTs == null || Date.parse(anchor + 'T00:00:00Z') >= oldMaxTs - 400 * 86400000)) {
        const aTs = Date.parse(anchor + 'T00:00:00Z');
        cutoff = new Date(aTs - 400 * 86400000).toISOString().slice(0, 10);
        latest = new Date(aTs + 86400000).toISOString().slice(0, 10);
      }
    }
    const validDay = (k) => calDay(k) && k >= cutoff && k <= latest;
    for (const k of newKeys) if (validDay(k)) out[k] = newDaily[k];
    for (const k of Object.keys(out)) if (!validDay(k)) delete out[k];
    return out;
  }

  /* 照参考 store.js mergeBackfillHourly——逐小时点按 ts 合并、新值覆盖、保留 15 天。 */
  function mergeBackfillHourly(oldList, incoming, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    let cutoff = ts - 15 * 86400000, latest = ts + 3600000;
    // 第十轮E：同 mergeDaily——时钟漂移超过 15 天时整批服务端逐小时
    // 桶落在墙钟窗外会被全滤空并落盘；整批窗外且与已存最新桶相距
    // ≤15 天时窗口改锚数据，crafted 远未来桶不连续不锚定。
    const sane = (pt) => pt && Number.isFinite(pt.ts) && Number.isFinite(Number(pt.imp));
    const inPts = (Array.isArray(incoming) ? incoming : []).filter(sane);
    if (inPts.length && !inPts.some((pt) => pt.ts >= cutoff && pt.ts <= latest)) {
      const oldPts = (Array.isArray(oldList) ? oldList : []).filter(sane);
      const oldMax = oldPts.length ? Math.max(...oldPts.map((pt) => pt.ts)) : null;
      const cand = inPts.filter((pt) => oldMax == null || pt.ts <= oldMax + 15 * 86400000);
      const anchor = cand.length ? Math.max(...cand.map((pt) => pt.ts)) : null;
      if (anchor != null && (oldMax == null || anchor >= oldMax - 15 * 86400000)) {
        cutoff = anchor - 15 * 86400000; latest = anchor + 3600000;
      }
    }
    const byHour = new Map();
    const put = (pt) => { if (!pt || !Number.isFinite(pt.ts) || pt.ts < cutoff || pt.ts > latest) return;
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
    const trace = (oldTrace && typeof oldTrace === 'object' && !Array.isArray(oldTrace)) ? oldTrace : {}; // 第十七轮 C：数组 trace 归一为空
    // 第十轮E：同 mergeDaily——时钟漂移超过 3 天时服务端 recent 日
    // 整批落在墙钟窗外，trace 被拒收+裁空；整批窗外且与已存 trace
    // 最新日相距 ≤3 天时窗口改锚数据日，crafted 远未来日不锚定。
    const calDay = (k) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
      const d = new Date(k + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === k; };
    let trimBefore = new Date(ts - 3 * 86400000).toISOString().slice(0, 10);
    let trimAfter = new Date(ts + 86400000).toISOString().slice(0, 10);
    let acceptUntil = ts + 86400000;
    const recentDays = Object.keys(recent || {}).filter((d) => recent[d] != null && calDay(d));
    if (recentDays.length && !recentDays.some((d) => d >= trimBefore && d <= trimAfter)) {
      const traceDays = Object.keys(trace).filter(calDay).sort();
      const oldMax = traceDays.length ? traceDays[traceDays.length - 1] : null;
      const oldMaxTs = oldMax ? Date.parse(oldMax + 'T00:00:00Z') : null;
      const cand = recentDays.filter((d) => oldMaxTs == null
        || Date.parse(d + 'T00:00:00Z') <= oldMaxTs + 3 * 86400000).sort();
      const anchor = cand.length ? cand[cand.length - 1] : null;
      if (anchor && (oldMaxTs == null || Date.parse(anchor + 'T00:00:00Z') >= oldMaxTs - 3 * 86400000)) {
        const aTs = Date.parse(anchor + 'T00:00:00Z');
        trimBefore = new Date(aTs - 3 * 86400000).toISOString().slice(0, 10);
        trimAfter = new Date(aTs + 86400000).toISOString().slice(0, 10);
        acceptUntil = aTs + 86400000;
      }
    }
    for (const d of Object.keys(recent || {})) {
      if (recent[d] == null || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
      const dayTs = Date.parse(d + 'T00:00:00Z');
      if (!Number.isFinite(dayTs) || dayTs > acceptUntil || new Date(dayTs).toISOString().slice(0, 10) !== d) continue;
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
    for (const k of Object.keys(trace)) if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < trimBefore || k > trimAfter) delete trace[k];
    return trace;
  }


  /* 涨粉日内轨迹采样（自有实现）：每次概览同步落盘时记录当日累计
   * 新增/取关与总粉丝快照到 meta.fanSamples，供工作台今天档画实时轨迹。
   * 密度：跨日/满4分钟/跨小时/变化且满30秒追加，否则变化只更新末点；
   * 保留3天、上限192点。纯本地记录，零额外请求。 */
  function recordFanSample(m, now) {
    const ts = Number.isFinite(now) ? now : Date.now();
    let day = new Date(ts).toISOString().slice(0, 10);
    try {
      const T = window.XAM && window.XAM.Timezone;
      if (T && typeof T.dayKey === 'function') day = T.dayKey(ts, uiTz()) || day;
    } catch (e) {}
    const utcDay = new Date(ts).toISOString().slice(0, 10);
    const row = (m.followDaily && (m.followDaily[day] || m.followDaily[utcDay]))
      || (m.recentFollows && (m.recentFollows[day] || m.recentFollows[utcDay])) || null;
    const cnt = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1e12 ? Math.round(n) : null; };
    const pt = { ts, day, fol: row ? cnt(row.fol) : null, unfol: row ? (cnt(row.unfol) || 0) : 0,
      followers: cnt(m.followers), verifiedFollowers: cnt(m.verifiedFollowers) };
    let list = (Array.isArray(m.fanSamples) ? m.fanSamples : [])
      .filter((x) => x && Number.isFinite(x.ts) && x.ts >= ts - 3 * 86400000 && x.ts <= ts + 3600000)
      .sort((a, b) => a.ts - b.ts);
    if (pt.fol != null || pt.followers != null) {
      const last = list[list.length - 1];
      if (!last) list.push(pt);
      else {
        const changed = pt.fol !== last.fol || pt.unfol !== last.unfol ||
          pt.followers !== last.followers || pt.verifiedFollowers !== last.verifiedFollowers;
        const elapsed = ts - last.ts;
        const crossedHour = Math.floor(ts / 3600000) !== Math.floor(last.ts / 3600000);
        if (pt.day !== last.day || elapsed >= 4 * 60000 || crossedHour || (changed && elapsed >= 30000)) list.push(pt);
        else if (changed) { const keepTs = last.ts; Object.assign(last, pt); last.ts = keepTs; }
      }
      if (list.length > 192) {
        const tailStart = Math.max(1, list.length - 32);
        const thinned = [list[0]];
        for (let i = 1; i < tailStart; i++) {
          const prev = thinned[thinned.length - 1];
          if (Math.floor(list[i].ts / 3600000) !== Math.floor(prev.ts / 3600000)) thinned.push(list[i]);
        }
        for (let i = tailStart; i < list.length; i++) thinned.push(list[i]);
        list = thinned.length > 192 ? thinned.slice(thinned.length - 192) : thinned;
      }
    }
    m.fanSamples = list;
  }

  // v1.9.177：写入串行化。原来多个 capture 同时 get→set，后到的旧快照会把先到的
  // Verified 状态覆盖掉；这里排队到同一条链上，保证每次 set 都基于最新存储。
  let writeChain = Promise.resolve();
  function store(patch, meta) {
    writeChain = writeChain.then(() => new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY, META, ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed()) { resolve(); return; }
          const owner = (meta && (meta.handle || meta._owner)) || pageHandle();
          if (captureBlocked(r, owner)) { resolve(); return; }
          if (meta && meta._owner) { meta = Object.assign({}, meta); delete meta._owner; }
          const cur = plainE(r && r[KEY]) ? r[KEY] : {};
          const prev = plainE(r && r[META]) ? r[META] : {};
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
          // 累计金额同步落 totalSyncedAt；来源为发放记录合计时另落
          // totalPayoutCount=本次笔数、直给累计则清除笔数；本次 total
          // 为空时保留旧同步标记（工作台据此展示同步笔数/时间）。
          const isPayoutMeta = meta && ['payouts', 'total']
            .every((k) => Object.prototype.hasOwnProperty.call(meta, k));
          if (isPayoutMeta && meta.total != null) {
            m.totalSyncedAt = Date.now();
            if (meta.totalSource === 'payouts') {
              m.totalPayoutCount = Array.isArray(meta.payouts) ? meta.payouts.length : 0;
            } else delete m.totalPayoutCount;
          } else if (isPayoutMeta && !switchedAcct) {
            for (const k of ['totalSyncedAt', 'totalPayoutCount']) {
              if (prev[k] != null) m[k] = prev[k];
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
            m.payoutEstimateSnapshots = {}; m.payoutForecasts = {}; delete m.celebratedPayouts; // 快照按账号隔离，防串号；celebratedPayouts 为已删庆祝弹窗遗留字段，顺手清
            m.followDaily = {}; m.recentFollows = {}; m.followerSnapshots = {}; m.followerTrace = []; m.fanSamples = [];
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
          // 粉丝总数随概览落 meta，工作台直接读 meta.followers：
          // 有真实新值才更新；切号清旧值防串号；无新值保留旧值
          // （概览无总粉丝字段时显式传 undefined，Object.assign 会把
          // 已存的精确数洗掉，落盘即消失）。
          const followersIn = meta ? Number(meta.followers) : NaN;
          if (followersIn > 0) m.followers = followersIn;
          else if (switchedAcct) delete m.followers;
          else if (Number(prev.followers) > 0) m.followers = Number(prev.followers);
          // 关注数同口径（D032）：概览带真实值才更新，无新值保留旧值，切号清旧值不串号
          if (meta && Number.isSafeInteger(meta.following) && meta.following >= 0 && meta.following <= 1e10) m.following = meta.following;
          else if (meta && meta.handle && prev.handle && String(meta.handle).toLowerCase() !== String(prev.handle).toLowerCase()) delete m.following;
          else if (Number.isSafeInteger(prev.following) && prev.following >= 0 && prev.following <= 1e10) m.following = prev.following;
          else delete m.following;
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
          if (meta && Object.prototype.hasOwnProperty.call(meta, 'followDaily')) {
            const switched = meta.handle && prev.handle && String(meta.handle).toLowerCase() !== String(prev.handle).toLowerCase();
            const hist = switched ? {} : (prev.followDaily && typeof prev.followDaily === 'object' ? prev.followDaily : {});
            const incoming = meta.followDaily && typeof meta.followDaily === 'object' ? meta.followDaily : {};
            // legacy 首次整库替换（旧口径数据不与新口径混账），其余按日合并保留历史
            m.followDaily = (meta.followSource === 'legacy' && m.followSchemaVersion !== 2)
              ? Object.assign({}, incoming) : Object.assign({}, hist, incoming);
            if (meta.followSource === 'legacy') m.followSchemaVersion = 2;
            const cutoff = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
            for (const k of Object.keys(m.followDaily)) {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < cutoff) delete m.followDaily[k];
            }
            if (meta.recentFollows && typeof meta.recentFollows === 'object' && !Array.isArray(meta.recentFollows)
              && Object.keys(meta.recentFollows).length) m.recentFollows = meta.recentFollows;
            else if (!m.recentFollows || typeof m.recentFollows !== 'object') m.recentFollows = {};
            if (Number(meta.verifiedFollowers) >= 0 && meta.verifiedFollowers != null) m.verifiedFollowers = Number(meta.verifiedFollowers);
            if (Number(meta.followers) > 0) m.followers = Number(meta.followers);
            recordFanSample(m, Date.now()); // 涨粉日内轨迹采样（随概览同步）
            const followDays = Object.keys(m.followDaily).length;
            const replayDailyDays = meta.daily ? Object.keys(meta.daily).length : 0;
            if (m.followSchemaVersion === 2 && (followDays >= 30 || replayDailyDays >= 30)) {
              m.followersMigratedAt = m.followersMigratedAt || Date.now();
            }
          }
          // 预估快照字段默认值（原版 store emptyAccount: payoutEstimateSnapshots）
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
          delete m.celebratedPayouts; // 已删庆祝弹窗遗留字段，合并时清掉不落盘
          const isPayoutSync = !!(meta && Object.prototype.hasOwnProperty.call(meta, 'payouts'));
          const isOverviewSync = !!(meta && Object.prototype.hasOwnProperty.call(meta, 'daily'));
          // 同步冻结下一期预估（原版 mergeOverview/mergeOcr 均 recordEstimateSnapshot）
          if (DC && (isPayoutSync || isOverviewSync)) {
            try { DC.recordEstimateSnapshot(m, estimateForMeta(m), Date.now()); } catch (e) {}
          }
          chrome.storage.local.set({ [KEY]: Object.assign({}, cur, patch), [META]: m }, () => { resolve(); });
        });
      } catch (e) { resolve(); }
    })).catch(() => {});
  }

  function writeHistory(payouts, owner) {
    // 历史到账 + 对应周期认证浏览 → RPM 校准行（有 daily 才拼，不编造）
    try {
      chrome.storage.local.get(META, (res) => {
        if (readFailed()) return;
        const daily = res && res[META] && res[META].daily;
        if (!daily || !payouts.length) return;
        // 发放日 P 对应曝光窗口 [P-16, P-2)，即 P-16 至 P-3 共 14 天
        // （周二截点）；错位窗口会污染 RPM 校准单价，故与面板同源取窗。
        const windowKeysOf = (date) => {
          const w = EC && EC.cycleWindowKeys ? EC.cycleWindowKeys(date) : null;
          if (w) return w;
          const end = Date.parse(date + 'T00:00:00Z');
          const keyAt = (offsetDays) => new Date(end + offsetDays * 86400000).toISOString().slice(0, 10);
          return { from: keyAt(-16), to: keyAt(-2) };
        };
        const lines = payouts.map((p) => {
          const { from: fromKey, to: toKey } = windowKeysOf(p.date);
          let v = 0;
          for (const [d, val] of Object.entries(daily)) {
            const impV = val && Number(val.impV); // 字符串 impV 不拼串、负数不污染校准（数值口径同面板 exactCount 严格有限）
            if (d >= fromKey && d < toKey && Number.isFinite(impV) && impV > 0) v += impV;
          }
          return v > 0 && Number.isFinite(Number(p.amount)) ? p.date + ' ' + p.amount + ' ' + v : null;
        }).filter(Boolean);
        if (lines.length) store({ earnHistory: lines.join('\n') }, { _owner: owner || '' });
      });
    } catch (e) {}
  }

  /** 个人单价需要往期完整 14 天窗口；本机覆盖不足时才请求一次 90 天只读补齐。
   *  条件全部为「只读已有状态」判断，不猜数、不改请求内容。 */
  function maybeBackfill() {
    try {
      chrome.storage.local.get(['xam_settings_v1', META, BF, ACTIVE_KEY, SWAP_KEY], (r) => {
        if (readFailed()) return;
        if (captureBlocked(r, pageHandle())) return;
        const st = (r && r['xam_settings_v1']) || {};
        if (st.earnBackfill90 === false) return;
        const b = plainE(r && r[BF]) ? r[BF] : {};
        const now = Date.now();
        // 第十七轮 C：backfill 标记 at 未来毒值此前压制补齐到未来+12h
        if (typeof b.at === 'number' && isFinite(b.at) && b.at > 0 && b.at <= now && now - b.at < 12 * 3600000) return;
        const daily = (r && r[META] && r[META].daily) || {};
        if (Object.keys(daily).length >= 60) return;
        chrome.storage.local.set({ [BF]: { at: now, status: 'pending' } }, () => {
          try { window.postMessage({ source: SYNC_REQ, type: 'arm', nonce: SYNC_NONCE }, location.origin); } catch (e) {}
          window.postMessage({ source: CTRL, type: 'backfill90', nonce: SYNC_NONCE }, location.origin);
        });
      });
    } catch (e) {}
  }

  /** v1.9.202：把收益/分析接口解析出的本人资料落到持久快照（对齐 上游 账号对象）。
   *  只合并非空的真实值，绝不写 0/空串覆盖已有资料；工作台据此兜底，避免跨天退化。 */
  function saveProfile(patch) {
    if (!patch) return;
    try {
      chrome.storage.local.get([PROFILE, ACTIVE_KEY, SWAP_KEY], (r) => {
        if (readFailed()) return;
        if (captureBlocked(r, patch.handle || patch._owner || pageHandle())) return; // 旧账号资料不覆盖新账号快照槽
        const cur = plainE(r && r[PROFILE]) ? r[PROFILE] : {};
        // 快照是单槽：切号后旧账号 handle/followers 残留会让工作台 hydrate
        // 按 handle 不匹配整包拒绝（粉丝总数恒缺失的根因之一）。新 handle 与
        // 快照不一致时整包重置，只留本次真实值，绝不跨账号合并。
        const crossAcct = typeof patch.handle === 'string' && patch.handle && cur.handle &&
          String(cur.handle).toLowerCase() !== patch.handle.toLowerCase();
        const next = crossAcct ? {} : {
          // 第十七轮 C：盘上资料畸形字段不原样保留写回
          handle: typeof cur.handle === 'string' ? cur.handle : '',
          avatar: typeof cur.avatar === 'string' ? cur.avatar.slice(0, 500) : '',
          name: typeof cur.name === 'string' ? cur.name.slice(0, 80) : '',
          followers: (typeof cur.followers === 'number' && isFinite(cur.followers) && cur.followers > 0 && cur.followers <= 1e10) ? cur.followers : 0,
          followersApprox: cur.followersApprox === true,
          following: (Number.isSafeInteger(cur.following) && cur.following >= 0 && cur.following <= 1e10) ? cur.following : null,
        };
        let changed = false;
        for (const k of ['handle', 'avatar', 'name', 'followers', 'following']) {
          const v = patch[k];
          const valid = k === 'followers' ? (Number(v) > 0)
            : k === 'following' ? (Number.isSafeInteger(v) && v >= 0 && v <= 1e10)
            : (typeof v === 'string' && v.length > 0);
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
  /* 文章标题补全链：无标题文章请 MAIN 拉 UserArticlesTweets 合并标题
 * 缓存（≤400）回填；attempted 按 handle:id 去重，no_webpack_op 重试
 * 2 次隔 3.5s，手动同步清 attempted。 */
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
    // needExcerpt：已开通收益且 AI 引擎为 X Grok 时，近 21 天文章缺节选
    // 也触发补全（不只无标题）；引擎字段 aiEngineMode='grok'（兼容旧
    // aiProvider='x-grok'），默认 custom 不触发。
    const decide = (needExcerpt) => {
      const recent = Date.now() - 21 * 86400000;
      const missing = st.posts.filter((p) => p && p.kind === 'article'
        && (!p.text || (needExcerpt && !p.articleExcerpt && Number(p.createdAt) >= recent))
        && !articleFetchAttempted.has(prefix + (p.articleId || p.id)));
      if (!missing.length) return;
      pendingArticleKeys = missing.map((p) => prefix + (p.articleId || p.id));
      pendingArticleKeys.forEach((k) => articleFetchAttempted.add(k));
      // 先恢复脱敏模板（跨刷新 articlesTpl 为空时靠存储模板重放），再发补全命令
      try {
        chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY], (r) => {
          // r23a 旧账号文章补全不把旧模板/userId 重放到新账号会话
          if (readFailed() || captureBlocked(r, st.handle || pageHandle())) return;
          if (r && r[TPL]) syncPost({ type: 'restore', tpls: r[TPL] });
          syncPost({ type: 'fetchArticles', reqId: ++syncSeq, userId: st.userId || null });
        });
      } catch (e) { /* 门控读失败不盲发补全 */ }
    };
    try {
      chrome.storage.local.get([META, 'xam_settings_v1'], (r) => {
        if (readFailed()) { decide(false); return; }
        const meta = (r && r[META]) || {};
        const set = (r && r['xam_settings_v1']) || {};
        const engine = String(set.aiEngineMode != null ? set.aiEngineMode : set.aiProvider || '').toLowerCase();
        decide(meta.status === 'enrolled' && ['grok', 'x-grok'].includes(engine));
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
    const captureOwner = pageHandle(); // 捕获时刻页面账号：rewards 无 handle 靠它门控晚到串号
    // v1.9.158：收益页接口返回 Jetfuel 二进制帧（非 JSON），专用解析层解码
    if (kind === 'rewards' && encoding === 'base64') {
      const JC = window.XAM && window.XAM.JetfuelCore;
      const r = JC ? JC.parseOcrJetfuel(text) : null;
      // 无派息不丢 rewards：未开通/审核中/暂停账号没有 payouts，但 status/progress/
      // needsPremium/analyticsLocked 都是有效数据，必须落盘（协调者遗留项）。
      const hasRewards = r && (r.payouts.length || r.total != null || r.nextPayoutDate
        || (r.status && r.status !== 'unknown') || (r.progress && r.progress.length)
        || r.needsPremium != null || r.analyticsLocked);
      if (!hasRewards) { store({}, { error: 'rewards-shape', _owner: captureOwner }); return; }
      store({}, { error: null, source: 'rewards', status: r.status, payouts: r.payouts,
        total: r.total, totalSource: r.totalSource || null, nextPayoutDate: r.nextPayoutDate,
        progress: r.progress || [], needsPremium: r.needsPremium != null ? r.needsPremium : null,
        analyticsLocked: !!r.analyticsLocked, _owner: captureOwner });
      if (r.payouts.length) writeHistory(r.payouts, captureOwner);
      return;
    }
    let json;
    try { json = JSON.parse(text); } catch (e) { store({}, { error: 'parse', _owner: captureOwner }); return; }
    if (kind === 'overview') {
      const o = SC.parseOverview(json);
      if (!o) { store({}, { error: 'overview-shape', _owner: captureOwner }); return; }
      const cyc = EC ? EC.cycleInfo(Date.now()) : null;
      const s = SC.summarize(o.daily, Date.now(), cyc ? cyc.startMs : null);
      const patch = {
        earnVi: String(s.verifiedImpressions90d),
        earnCurViews: String(s.cycleVerifiedViews),
        earnTotalViews: String(s.cycleTotalViews),
      };
      if (o.verifiedFollowers != null) patch.earnVf = String(o.verifiedFollowers);
      // v1.9.202：本人粉丝/昵称/头像落持久快照（解析自官方概览响应，权威且与当日统计解耦）
      saveProfile({ handle: o.handle, followers: o.followers, following: o.following, name: o.displayName, avatar: o.avatar });
      if (s.dailyVerified != null) patch.earnDaily = String(s.dailyVerified);
      store(patch, { error: null, followers: Number(o.followers) > 0 ? Number(o.followers) : undefined, following: (Number.isSafeInteger(o.following) && o.following >= 0 && o.following <= 1e10) ? o.following : undefined, daily: o.daily, recent: o.recent || {}, recentHourly: o.recentHourly || {},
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
      if (!r) { store({}, { error: 'rewards-shape', _owner: captureOwner }); return; }
      // 同 jetfuel 路径：无派息也存 status/progress/needsPremium，
      // analyticsLocked 按付费墙判定补齐；累计与下次发放日一并落盘
      // （此前 JSON 路径只存 status/payouts，两者被丢）。
      const rewardsMeta = {
        error: null, source: 'rewards', status: r.status, payouts: r.payouts,
        total: r.total != null ? r.total : null, totalSource: r.totalSource || null,
        nextPayoutDate: r.nextPayoutDate || null,
        progress: r.progress || [], needsPremium: r.needsPremium != null ? r.needsPremium : null,
        analyticsLocked: r.needsPremium === true, _owner: captureOwner,
      };
      store({}, rewardsMeta);
      if (r.payouts.length) writeHistory(r.payouts, captureOwner);
    } else if (kind === 'articleDetail') {
      // 详情页响应补节选：只补已在本人分析库里的文章，
      // 防串他人回复/引用里的文章进库。
      const parsed = SC.parseArticleTitles(json);
      if (!parsed || !parsed.excerpts) return;
      try {
        chrome.storage.local.get(['xam_earnings_content_v1', ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed()) return;
          if (captureBlocked(r, captureOwner)) return;
          const prev = plainE(r && r.xam_earnings_content_v1) ? r.xam_earnings_content_v1 : {};
          const posts = Array.isArray(prev.posts) ? prev.posts : [];
          if (!posts.some((p) => p && p.kind === 'article')) return;
          SC.mergeArticleDetails(posts, parsed);
          // 标题回填不冒充内容同步：保留内容库原 updatedAt，
          // 否则空库也会显示「内容已同步」掩盖今日发布为 0。
          const nextContent = Object.assign({}, prev, { posts });
          chrome.storage.local.set({ xam_earnings_content_v1: nextContent });
          if (lastContentState) lastContentState.posts = posts;
        });
      } catch (e) {}
    } else if (kind === 'articles') {
      // UserArticlesTweets / ArticleEntitiesSlice → 标题映射合并缓存并回填（原版 ingest）
      const parsed = SC.parseArticleTitles(json);
      if (!parsed) return;
      try {
        chrome.storage.local.get(['xam_earnings_content_v1', ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed()) return;
          if (captureBlocked(r, captureOwner)) return;
          const prev = plainE(r && r.xam_earnings_content_v1) ? r.xam_earnings_content_v1 : {};
          const posts = Array.isArray(prev.posts) ? prev.posts : [];
          const articleTitles = SC.mergeArticleTitleCache(prev.articleTitles, parsed);
          SC.applyArticleTitles(posts, articleTitles, parsed.excerpts);
          // 同上：标题缓存合并保留内容库原 updatedAt，不冒充内容同步。
          chrome.storage.local.set({ xam_earnings_content_v1: Object.assign({}, prev, {
            posts, articleTitles,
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
        chrome.storage.local.get(['xam_earnings_content_v1', ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed()) return;
          // 内容帖按 id 合并：旧账号晚到 content 此前整批并入新账号帖库并改 handle
          if (captureBlocked(r, posts.handle || captureOwner)) return;
          const prev = plainE(r && r.xam_earnings_content_v1) ? r.xam_earnings_content_v1 : {};
          const byId = new Map();
          for (const p of (Array.isArray(prev.posts) ? prev.posts : [])) if (p && p.id) byId.set(String(p.id), p);
          for (const p of posts) if (p && p.id) {
            const old = byId.get(String(p.id));
            // 新响应正文为空时保留旧正文，不把已存文字冲掉；
            // 文章字段同原版 store.mergeContent：articleId/title/text/excerpt 旧值兜底
            const mergedPost = Object.assign({}, p);
            if (old) {
              // 0.1.45 core/store.js mergeContent：quotedStatusId/isQuote/isRetweet 旧值兜底不冲掉
              if (old.quotedStatusId && !mergedPost.quotedStatusId) mergedPost.quotedStatusId = old.quotedStatusId;
              if (old.isQuote) mergedPost.isQuote = true;
              if (old.isRetweet) mergedPost.isRetweet = true;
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
      saveProfile({ avatar: posts.avatar, name: posts.displayName, _owner: captureOwner });
    }
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin)) return;
    const d = ev.data;
    // 验章：只认 earnings-tap 回显 SYNC_NONCE 的 capture/tpl/ack（我方加固，原版无）
    if (!d || d.source !== '__XAM_EARN__' || d.nonce !== SYNC_NONCE) return;
    if (d.type === 'capture') onCapture(d.kind, d.text, d.encoding, d.verifiedOnly);
    else if (d.type === 'backfill-ack') {
      try {
        chrome.storage.local.get([ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed() || captureBlocked(r, pageHandle())) return;
          chrome.storage.local.set({ [BF]: { at: Date.now(), status: d.ok ? 'ok' : 'unavailable' } });
        });
      } catch (e) {}
    } else if (d.type === 'tpl-dead') {
      // S2-09：模板连续 404/400，删存储该 kind，下次进分析页重捕获（不永撞死模板）
      if (['overview', 'content', 'articles'].indexOf(d.kind) < 0) return;
      try {
        chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed() || captureBlocked(r, pageHandle())) return;
          const cur = Object.assign({}, (r && r[TPL]) || {});
          if (!cur[d.kind]) return;
          delete cur[d.kind];
          chrome.storage.local.set({ [TPL]: cur });
        });
      } catch (e) {}
    } else if (d.type === 'tpl') {
      // v1.9.202：MAIN world 转来的脱敏模板，落盘供跨刷新恢复；绝不含 headers/凭据
      try {
        chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY], (r) => {
          if (readFailed()) return;
          if (captureBlocked(r, pageHandle())) return; // 旧账号查询模板（含 userId 变量）不落新账号模板槽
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
          if (tplOk) next[d.kind] = { url: String(d.tpl.url).slice(0, 2048), capturedAt: (Number(d.tpl.capturedAt) > 0 && Number(d.tpl.capturedAt) <= Date.now() + 300000) ? Number(d.tpl.capturedAt) : Date.now(), init: { method: (d.tpl.init && d.tpl.init.method) || 'GET',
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
  let autoInflight = 0; // r25a：自动专属计数，settle 事件 syncing 含手动在飞会让底栏 auto 标志卡死
  let followerBackfilling = false;
  function emitSyncState(auto) {
    try { window.dispatchEvent(new CustomEvent('xam_sync_state', { detail: { syncing: syncInflight > 0 || followerBackfilling, auto: !!auto, autoSyncing: autoInflight > 0 } })); } catch (e) {}
  }
  function requestSync(auto) {
    if (followerBackfilling) return Promise.resolve({ ops: [], skipped: true });
    if (!auto) {
      manualForceUntil = Date.now() + 25000; // 手动同步轨迹强制采样
      // 原版 triggerSync('manual')：清文章标题 attempted 并重置 webpack 重试计数
      articleFetchAttempted.clear();
      articleWebpackRetries = 0;
    }
    syncInflight++; if (auto) autoInflight++; emitSyncState(auto);
    return new Promise((resolve) => {
      let settled = false; // r27b：同回填 r26a，settle 幂等+超时后 storage 回调不再补发 sync（按钮已解禁又重放一轮）
      const settle = (v) => { if (settled) return; settled = true; syncInflight = Math.max(0, syncInflight - 1); if (auto) autoInflight = Math.max(0, autoInflight - 1); emitSyncState(auto);
        // S2-07：429 落自动同步冷却（对齐热点 hotRetryAt：reset 或 +15 分钟，钳 1..30 分钟）
        if (v && v.status === 429) {
          const nowMs = Date.now();
          const resetMs = Number(v.rateResetSec) > 0 ? (Number(v.rateResetSec) > 1e11 ? Number(v.rateResetSec) : Number(v.rateResetSec) * 1000) : nowMs + 900000;
          const retryAt = Math.min(nowMs + 1800000, Math.max(nowMs + 60000, resetMs));
          try { chrome.storage.local.get([AUTO], (r) => {
            const prev = (!readFailed() && plainE(r && r[AUTO])) ? r[AUTO] : {};
            chrome.storage.local.set({ [AUTO]: { at: (typeof prev.at === 'number' && prev.at > 0) ? prev.at : nowMs, retryAt } });
          }); } catch (e) {}
        }
        resolve(v); };
      const reqId = ++syncSeq;
      const timer = setTimeout(() => { syncWaiters.delete(reqId); settle({ ops: [] }); }, 20000); // 原版 20 秒超时
      syncWaiters.set(reqId, (data) => { clearTimeout(timer); settle(data || { ops: [] }); });
      // 历史不足 60 天才扩窗到 90 天；已够时保留页面原跨度，不改查询口径
      try {
        chrome.storage.local.get(META, (r) => {
          if (settled) return;
          // 读失败不扩窗（宁可少同步，不按空历史误判）
          const meta = (!readFailed() && r && r[META]) || {};
          const dailyCount = Object.keys(meta.daily || {}).length;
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
    const backfillOwner = pageHandle();
    followerBackfilling = true; emitBackfillState(); emitSyncState(false);
    return new Promise((resolve) => {
      // 第二十六轮 A：25s 看门狗在 storage 回调前就启动且 settle 幂等
      // ——回调不回（上下文失效）时 followerBackfilling 曾永不清，
      // 底栏更新钮被 backfill 标志永久禁用、后续同步全被跳过。
      let settled = false, reqId = 0;
      const timer = setTimeout(() => { if (reqId) syncWaiters.delete(reqId); settle({ ops: [] }); }, 25000);
      const settle = (v) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        followerBackfilling = false; emitBackfillState(); emitSyncState(false);
        if (v && Array.isArray(v.ops) && v.ops.indexOf('overview') >= 0) {
          store({}, { followersBackfilledAt: Date.now(), _owner: backfillOwner });
        }
        resolve(v || { ops: [] });
      };
      try {
        chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY], (r) => {
          if (settled) return;
          if (!readFailed() && captureBlocked(r, backfillOwner)) { settle({ ops: [], skipped: true }); return; } // r23a 换仓/异账号不重放旧模板
          const tpls = (!readFailed() && r && r[TPL]) || {};
          if (!tpls.overview) { settle({ ops: [], skipped: true }); return; }
          syncPost({ type: 'restore', tpls });
          reqId = ++syncSeq;
          syncWaiters.set(reqId, (data) => settle(data || { ops: [] }));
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

  /* v1.9.202 自动同步（对齐 上游）：每 3 分钟重放 overview/content 只读查询
 * （仅可见时、可关/调间隔），刷新后恢复脱敏模板、认证头内存快照补齐。 */
  let autoSyncing = false;
  let autoTimer = null;
  function restoreTpl() {
    try {
      chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY], (r) => {
        if (readFailed()) return;
        if (captureBlocked(r, pageHandle())) return; // 换仓未完成不把旧账号模板重放到新账号会话
        const tpls = (r && r[TPL]) || {};
        if (tpls.overview || tpls.content || tpls.articles) syncPost({ type: 'restore', tpls });
      });
    } catch (e) {}
  }
  function autoSyncOnce(force) {
    if (autoSyncing) return;
    autoSyncing = true;
    // r27b：storage/claim 回调不回时 autoSyncing 曾永真、自动同步死到刷新；45s 看门狗兜底（requestSync 自身 20s 超时）
    let doneFlag = false;
    const watchdog = setTimeout(() => done(), 45000);
    const done = () => { if (doneFlag) return; doneFlag = true; clearTimeout(watchdog); autoSyncing = false; };
    try {
      chrome.storage.local.get(['xam_settings_v1', TPL, AUTO, ACTIVE_KEY, SWAP_KEY], (r) => {
        if (readFailed()) { done(); return; }
        if (captureBlocked(r, pageHandle())) { done(); return; }
        const st = (r && r['xam_settings_v1']) || {};
        if (st.earnAutoSync === false && !force) { done(); return; }
        const tpls = (r && r[TPL]) || {};
        // S2-09：过期模板（capturedAt 超 7 天）不重放并删存储，等重捕获
        let tplPruned = false;
        for (const kk of ['overview', 'content', 'articles']) {
          const ca = Number(tpls[kk] && tpls[kk].capturedAt) || 0;
          if (ca && (ca > Date.now() + 300000 || Date.now() - ca > 7 * 86400000)) { delete tpls[kk]; tplPruned = true; }
        }
        if (tplPruned) { try { chrome.storage.local.set({ [TPL]: tpls }); } catch (e) {} }
        if (!tpls.overview && !tpls.content) { done(); return; }
        const now = Date.now();
        const retryAt = (plainE(r && r[AUTO]) && typeof r[AUTO].retryAt === 'number') ? r[AUTO].retryAt : 0;
        if (!force && retryAt > now && retryAt <= now + 1800000) { done(); return; } // S2-07 429 冷却中自动同步不打
        const rawAt = r && plainE(r[AUTO]) ? r[AUTO].at : 0;
        const last = (typeof rawAt === 'number' && isFinite(rawAt) && rawAt > 0 && rawAt <= now) ? rawAt : 0; // 第十七轮 C：未来 at 不压制自动同步
        const interval = Math.max(3, Number(st.earnSyncIntervalMin) || 3) * 60000; // 原版下限 3 分钟
        if (!force && now - last < interval) { done(); return; }
        if (followerBackfilling) { done(); return; } // 回填中不落 AUTO, 否则本次被 requestSync 跳过还吞掉整间隔
        // 第四轮 C：多页签 claim 防重复重放——只有一个页签真正重放，
        // 其余页签直接让行（不落 AUTO，间隔由持锁页签的落盘统一推进）。
        const replay = (rid) => {
          const fin = () => { if (rid && window.XAM && window.XAM.releaseClaim) window.XAM.releaseClaim('earn-auto-sync', rid); done(); };
          // 第二十三轮 A：claim 是异步的，等待期切号后 AUTO 落盘+旧模板
          // 重放会进新账号分账/会话，真正重放前复查门控。
          try {
            chrome.storage.local.get([ACTIVE_KEY, SWAP_KEY], (gr) => {
              if (readFailed() || captureBlocked(gr, pageHandle())) { fin(); return; }
              try { chrome.storage.local.set({ [AUTO]: { at: Date.now() } }); } catch (e) {}
              syncPost({ type: 'restore', tpls }); // 先恢复模板到 MAIN world 再重放
              requestSync(true).then(fin, fin);
            });
          } catch (e) { fin(); }
        };
        if (window.XAM && window.XAM.claim) {
          window.XAM.claim('earn-auto-sync', 60000, (ok, rid) => { if (ok) replay(rid); else done(); });
        } else replay('');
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
    // 首查延时 3 秒让首屏先稳（热点首刷 1.5 秒，收益不与之抢首屏）。
    const FIRST_CHECK_MS = 3000;
    setTimeout(() => { restoreTpl(); autoSyncOnce(false); }, FIRST_CHECK_MS);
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
  try { chrome.storage.local.get([META, 'xam_earn_purge_v2', ACTIVE_KEY, SWAP_KEY], (r) => {
    if (readFailed()) return;
    if (r && r['xam_earn_purge_v2']) return;
    if (captureBlocked(r, pageHandle())) return; // r23a 换仓/陈旧页签不清新分账逐小时桶，标记不置、下次载入重试
    const m = Object.assign({}, plainE(r && r[META]) ? r[META] : {}, { recent: {}, recentHourly: {}, backfillHourly: [], todayTrace: {} });
    chrome.storage.local.set({ [META]: m, xam_earn_purge_v2: Date.now() });
  }); } catch (e) {}
  startAutoSync();

  // v1.9.157：X 页面不再挂载任何收益浮层；数据只写本地，展示交给设置页总览。
})();
