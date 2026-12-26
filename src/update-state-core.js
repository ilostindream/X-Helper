/* X助手 · 版本更新状态机（对齐 XGuru 商店版 0.1.26 src/core/update-state.js，
 * 逻辑/数值照搬；适配：存储键 xguruUpdateState→xam_update_state_v1、命名空间
 * XP.updateState→XAM.updateState、notes 增加 ja 语言挑选；
 * 第三十五轮 E：数值/布尔/字符串严格口径与 settings strictNum、update-check
 * 第三十四轮 now 只认数字一致——原版 Number(null)=0 使 now=null 时退避/稍后
 * 全错位、Boolean('false') 洗成展开、['1.9.277'] 数组冒充版本）
 *
 * 插件版本更新状态机（公共纯逻辑）：
 * 统一管理原生更新推送、静默升级亮点与官方离线/商店清单状态，
 * 负责语义版本比较、72 小时稍后冷却、版本忽略及退避节流。
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'xam_update_state_v1';
  const UPGRADE_SHOWN = 'xam_upgrade_shown_v1'; // 0.1.30 xguruUpgradeShown（xam 前缀）
  const UPDATE_SHOWN = 'xam_update_shown_v1'; // 0.1.30 xguruUpdateShown
  const SNOOZE_MS = 72 * 3600 * 1000;
  const CHECK_INTERVAL_MS = 6 * 3600 * 1000;
  const BACKOFF_STEPS_MS = [6 * 3600 * 1000, 12 * 3600 * 1000, 24 * 3600 * 1000];
  const MAX_NOTES = 3;
  const MAX_NOTE_LEN = 60;
  const VERSION_RE = /^\d{1,5}(?:\.\d{1,5}){1,3}$/;

  // 第三十五轮 E：数值只认数字/纯数字串（同 settings strictNum），
  // null/true/[123] 不经 Number() 冒充时间戳与失败计数
  function strictNum(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && v.trim() !== '') return Number(v);
    return NaN;
  }
  function tsOrNow(v) {
    const n = strictNum(v);
    return Number.isFinite(n) ? n : Date.now();
  }
  function numOr0(v) {
    const n = strictNum(v);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }

  function cleanVersion(raw) {
    const s = (typeof raw === 'string' ? raw : '').trim().replace(/^v/i, '');
    return VERSION_RE.test(s) ? s : '';
  }

  function compareSemver(a, b) {
    const va = cleanVersion(a);
    const vb = cleanVersion(b);
    if (!va || !vb) return 0;
    const pa = va.split('.').map(Number);
    const pb = vb.split('.').map(Number);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const da = pa[i] || 0;
      const db = pb[i] || 0;
      if (da > db) return 1;
      if (da < db) return -1;
    }
    return 0;
  }

  function normalizeNotes(raw, lang) {
    if (!raw) return [];
    let list = null;
    if (Array.isArray(raw)) {
      list = raw;
    } else if (typeof raw === 'object') {
      // 第三十五轮 E：首选语言非数组（如服务端误发字符串）时继续回退下一语言，
      // 此前 pick 非数组直接空列表、明明有 zh 数组也丢更新说明
      const cands = lang === 'en' ? [raw.en, raw.zh] : lang === 'ja' ? [raw.ja, raw.zh, raw.en] : [raw.zh, raw.en];
      for (const c of cands) if (Array.isArray(c)) { list = c; break; }
    }
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (typeof item !== 'string') continue; // 第三十五轮 E：对象型条目不 String() 洗成 [object Object] 显示
      const text = item.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      out.push(text.length > MAX_NOTE_LEN ? text.slice(0, MAX_NOTE_LEN - 1) + '…' : text);
      if (out.length >= MAX_NOTES) break;
    }
    return out;
  }

  function sanitizeActionUrl(raw) {
    const s = (typeof raw === 'string' ? raw : '').trim(); // 第三十五轮 E：数组不冒充 URL
    if (!s) return '';
    try {
      const u = new URL(s);
      // round7 更新跳转白名单：远程 manifest 被攻破也不能把用户带去任意域名
      const okHost = ['chromewebstore.google.com', 'github.com', 'xhelper.yoxp.com', 'xhelper.pages.dev'].includes(u.hostname);
      if (u.protocol === 'https:' && okHost) return u.toString();
    } catch (_) { /* ignore invalid URL */ }
    return '';
  }

  function sanitizeStoredNotes(raw) { // 第十七轮 C：盘上 notes 封顶防写回扩散
    if (Array.isArray(raw)) { const l = normalizeNotes(raw); return l.length ? l : null; }
    if (!raw || typeof raw !== 'object') return null;
    const out = {};
    for (const lang of ['zh', 'en', 'ja']) if (Array.isArray(raw[lang])) {
      const l = normalizeNotes(raw[lang], lang); if (l.length) out[lang] = l;
    }
    return Object.keys(out).length ? out : null;
  }

  function emptyState() {
    return {
      status: 'none',
      latestVersion: '',
      previousVersion: '',
      channel: '',
      notes: null,
      actionUrl: '',
      lastCheckedAt: 0,
      failCount: 0,
      etag: '',
      snoozeUntil: 0,
      dismissedVersion: '',
      acknowledgedVersion: '',
      uiExpanded: false,
      firstSeenAt: 0,
      updatedAt: 0,
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return emptyState();
    const status = raw.status === 'ready' || raw.status === 'available' || raw.status === 'upgraded'
      ? raw.status
      : 'none';
    return {
      status,
      latestVersion: cleanVersion(raw.latestVersion),
      previousVersion: cleanVersion(raw.previousVersion),
      channel: raw.channel === 'store' || raw.channel === 'zip' ? raw.channel : '',
      notes: sanitizeStoredNotes(raw.notes), // 第十七轮 C
      actionUrl: sanitizeActionUrl(raw.actionUrl),
      lastCheckedAt: numOr0(raw.lastCheckedAt),
      failCount: Math.floor(numOr0(raw.failCount)),
      etag: typeof raw.etag === 'string' ? raw.etag.trim().slice(0, 160) : '',
      snoozeUntil: numOr0(raw.snoozeUntil),
      dismissedVersion: cleanVersion(raw.dismissedVersion),
      acknowledgedVersion: cleanVersion(raw.acknowledgedVersion),
      uiExpanded: raw.uiExpanded === true, // 第三十五轮 E：'false' 字符串不洗成展开（同 settings 默认关只认 true）
      firstSeenAt: numOr0(raw.firstSeenAt) || numOr0(raw.updatedAt), // 第十七轮 C
      updatedAt: numOr0(raw.updatedAt),
    };
  }

  function cooldownMsForFailures(failCount) {
    const n = Math.floor(numOr0(failCount));
    if (n <= 0) return CHECK_INTERVAL_MS;
    const idx = Math.min(n - 1, BACKOFF_STEPS_MS.length - 1);
    return BACKOFF_STEPS_MS[idx];
  }

  function shouldCheckRemote(rawState, now) {
    const ts = tsOrNow(now);
    const st = normalizeState(rawState);
    if (!st.lastCheckedAt) return true;
    // 第十七轮 C：lastCheckedAt 远期毒值立即到期
    if (st.lastCheckedAt > ts + cooldownMsForFailures(st.failCount)) return true;
    return (ts - st.lastCheckedAt) >= cooldownMsForFailures(st.failCount);
  }

  function applyNativeUpdateAvailable(prevRaw, currentVersion, nextVersion, now) {
    const st = normalizeState(prevRaw);
    const cur = cleanVersion(currentVersion);
    const next = cleanVersion(nextVersion);
    const ts = tsOrNow(now);
    if (!next || (cur && compareSemver(next, cur) <= 0)) return st;
    const versionChanged = st.latestVersion && st.latestVersion !== next;
    return {
      ...st,
      status: 'ready',
      latestVersion: next,
      firstSeenAt: st.latestVersion === next && st.firstSeenAt ? st.firstSeenAt : ts,
      channel: 'store',
      snoozeUntil: versionChanged ? 0 : st.snoozeUntil,
      uiExpanded: versionChanged ? false : st.uiExpanded,
      updatedAt: ts,
    };
  }

  function applyInstalledUpdate(prevRaw, previousVersion, currentVersion, now) {
    const st = normalizeState(prevRaw);
    const prev = cleanVersion(previousVersion);
    const cur = cleanVersion(currentVersion);
    const ts = tsOrNow(now);
    if (!cur || !prev || compareSemver(cur, prev) <= 0) return st;
    const keepNotes = st.latestVersion === cur ? st.notes : null;
    return {
      ...st,
      status: 'upgraded',
      latestVersion: cur,
      firstSeenAt: st.status === 'upgraded' && st.latestVersion === cur && st.firstSeenAt ? st.firstSeenAt : ts,
      previousVersion: prev,
      notes: keepNotes,
      snoozeUntil: 0,
      dismissedVersion: st.dismissedVersion === cur ? '' : st.dismissedVersion,
      uiExpanded: false,
      updatedAt: ts,
    };
  }

  function applyRemoteManifest(prevRaw, currentVersion, remote, channel, now) {
    const st = normalizeState(prevRaw);
    const cur = cleanVersion(currentVersion);
    const ts = tsOrNow(now);
    if (!remote || typeof remote !== 'object') return st;
    const remoteVer = cleanVersion(remote.version);
    const remoteNotes = remote.notes && typeof remote.notes === 'object' ? remote.notes : null;
    const remoteUrl = sanitizeActionUrl(channel === 'store' ? (remote.storeUrl || remote.actionUrl) : (remote.downloadUrl || remote.actionUrl));
    const etag = typeof remote.etag === 'string' ? remote.etag.trim().slice(0, 160) : st.etag;

    if (!remoteVer) {
      return { ...st, lastCheckedAt: ts, failCount: 0, etag };
    }

    const cmpCur = cur ? compareSemver(remoteVer, cur) : 1;
    if (cmpCur > 0) {
      const sameVersion = st.latestVersion === remoteVer;
      const keepReady = sameVersion && st.status === 'ready';
      return {
        ...st,
        status: keepReady ? 'ready' : 'available',
        latestVersion: remoteVer,
        firstSeenAt: sameVersion && st.firstSeenAt ? st.firstSeenAt : ts,
        channel: channel === 'store' ? 'store' : 'zip',
        notes: remoteNotes || (sameVersion ? st.notes : null),
        actionUrl: remoteUrl || (sameVersion ? st.actionUrl : ''),
        lastCheckedAt: ts,
        failCount: 0,
        etag,
        snoozeUntil: sameVersion ? st.snoozeUntil : 0,
        uiExpanded: sameVersion ? st.uiExpanded : false,
        updatedAt: ts,
      };
    }

    // Current version has caught up to or exceeded remote: clear stale available/ready states,
    // while preserving an unacknowledged 'upgraded' celebration notes payload if matching.
    if (st.status === 'upgraded' && st.latestVersion === cur) {
      return {
        ...st,
        notes: (remoteVer === cur && remoteNotes) ? remoteNotes : st.notes,
        actionUrl: remoteUrl || st.actionUrl,
        lastCheckedAt: ts,
        failCount: 0,
        etag,
        updatedAt: ts,
      };
    }

    return {
      ...st,
      status: 'none',
      latestVersion: '',
      notes: null,
      actionUrl: '',
      lastCheckedAt: ts,
      failCount: 0,
      etag,
      snoozeUntil: 0,
      uiExpanded: false,
      updatedAt: ts,
    };
  }

  function applyRemoteCheckNotModified(prevRaw, now, etag) {
    const st = normalizeState(prevRaw);
    const ts = tsOrNow(now);
    return {
      ...st,
      lastCheckedAt: ts,
      failCount: 0,
      etag: typeof etag === 'string' && etag.trim() ? etag.trim().slice(0, 160) : st.etag,
    };
  }

  function applyRemoteCheckFailure(prevRaw, now) {
    const st = normalizeState(prevRaw);
    const ts = tsOrNow(now);
    return {
      ...st,
      lastCheckedAt: ts,
      failCount: Math.min(10, st.failCount + 1),
    };
  }

  function applySnooze(prevRaw, now) {
    const st = normalizeState(prevRaw);
    const ts = tsOrNow(now);
    return {
      ...st,
      snoozeUntil: ts + SNOOZE_MS,
      uiExpanded: false,
      updatedAt: ts,
    };
  }

  function applyIgnore(prevRaw, version, now) {
    const st = normalizeState(prevRaw);
    const ver = cleanVersion(version || st.latestVersion);
    const ts = tsOrNow(now);
    if (!ver) return st;
    return {
      ...st,
      dismissedVersion: ver,
      uiExpanded: false,
      updatedAt: ts,
    };
  }

  function applyAcknowledgeUpgraded(prevRaw, version, now) {
    const st = normalizeState(prevRaw);
    const ver = cleanVersion(version || st.latestVersion);
    const ts = tsOrNow(now);
    if (!ver) return st;
    return {
      ...st,
      acknowledgedVersion: ver,
      uiExpanded: false,
      updatedAt: ts,
    };
  }

  function applySetExpanded(prevRaw, expanded, now) {
    const st = normalizeState(prevRaw);
    const ts = tsOrNow(now);
    return {
      ...st,
      uiExpanded: expanded === true,
      snoozeUntil: expanded === true ? 0 : st.snoozeUntil,
      updatedAt: ts,
    };
  }

  function resolveVisibleUpdate(rawState, currentVersion, now, lang) {
    const st = normalizeState(rawState);
    const cur = cleanVersion(currentVersion);
    const ts = tsOrNow(now);
    if (!cur || st.status === 'none' || !st.latestVersion) return null;

    if (st.status === 'ready' || st.status === 'available') {
      if (compareSemver(st.latestVersion, cur) <= 0) return null;
    } else if (st.status === 'upgraded') {
      if (st.latestVersion !== cur || !st.previousVersion) return null;
      if (compareSemver(cur, st.previousVersion) <= 0) return null;
      if (st.acknowledgedVersion === cur) return null;
    } else {
      return null;
    }

    if (st.dismissedVersion && st.dismissedVersion === st.latestVersion) {
      return null;
    }

    // 第十七轮 C：snoozeUntil 远期毒值不压 dot
    const displayMode = (st.snoozeUntil > ts && st.snoozeUntil <= ts + SNOOZE_MS + 3600000)
      ? 'dot'
      : (st.uiExpanded ? 'card' : 'peek');

    return {
      status: st.status,
      currentVersion: cur,
      latestVersion: st.latestVersion,
      previousVersion: st.previousVersion,
      channel: st.channel,
      notes: normalizeNotes(st.notes, lang),
      actionUrl: st.actionUrl,
      displayMode,
    };
  }


  // 0.1.30 update-state transact/handleAction 逐字照搬（键名 xam 前缀）
  let updates = Promise.resolve();
  function transact(local, change) {
    const run = updates.then(async () => {
      const raw = (await local.get(STORAGE_KEY))[STORAGE_KEY];
      const next = await change(normalizeState(raw));
      if (next) await local.set({ [STORAGE_KEY]: next });
      return next;
    });
    updates = run.catch(() => {});
    return run;
  }

  async function handleAction(local, currentVersion, message, now = Date.now()) {
    let claimed = false;
    const next = await transact(local, async st => {
      const visible = resolveVisibleUpdate(st, currentVersion, now);
      if (!visible || visible.latestVersion !== message.version || visible.status !== message.status) return;
      switch (message.action) {
        case 'claim': {
          if (visible.displayMode === 'dot') return;
          const key = visible.status === 'upgraded' ? UPGRADE_SHOWN : UPDATE_SHOWN;
          const shown = (await local.get(key))[key];
          if (cleanVersion(shown) && compareSemver(shown, visible.latestVersion) >= 0) return;
          await local.set({ [key]: visible.latestVersion });
          claimed = true;
          return;
        }
        case 'acknowledge':
          if (st.status === 'upgraded') return applyAcknowledgeUpgraded(st, message.version, now);
          return;
        case 'ignore':
          if (st.status === 'available') return applyIgnore(st, message.version, now);
          return;
        case 'snooze':
          return applySnooze(st, now);
      }
    });
    return { ok: true, claimed, changed: Boolean(next) };
  }

  const api = {
    STORAGE_KEY,
    UPGRADE_SHOWN, UPDATE_SHOWN, transact, handleAction,
    SNOOZE_MS,
    CHECK_INTERVAL_MS,
    BACKOFF_STEPS_MS,
    MAX_NOTES,
    cleanVersion,
    compareSemver,
    normalizeNotes,
    emptyState,
    normalizeState,
    cooldownMsForFailures,
    shouldCheckRemote,
    applyNativeUpdateAvailable,
    applyInstalledUpdate,
    applyRemoteManifest,
    applyRemoteCheckNotModified,
    applyRemoteCheckFailure,
    applySnooze,
    applyIgnore,
    applyAcknowledgeUpgraded,
    applySetExpanded,
    resolveVisibleUpdate,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { updateState: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
