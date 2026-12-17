/* X助手 · 版本更新状态机（对齐 XGuru 商店版 0.1.26 src/core/update-state.js，
 * 逻辑/数值照搬；适配：存储键 xguruUpdateState→xam_update_state_v1、命名空间
 * XP.updateState→XAM.updateState、notes 增加 ja 语言挑选）
 *
 * 插件版本更新状态机（公共纯逻辑）：
 * 统一管理原生更新推送、静默升级亮点与官方离线/商店清单状态，
 * 负责语义版本比较、72 小时稍后冷却、版本忽略及退避节流。
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'xam_update_state_v1';
  const SNOOZE_MS = 72 * 3600 * 1000;
  const CHECK_INTERVAL_MS = 6 * 3600 * 1000;
  const BACKOFF_STEPS_MS = [6 * 3600 * 1000, 12 * 3600 * 1000, 24 * 3600 * 1000];
  const MAX_NOTES = 3;
  const MAX_NOTE_LEN = 60;
  const VERSION_RE = /^\d{1,5}(?:\.\d{1,5}){1,3}$/;

  function cleanVersion(raw) {
    const s = String(raw == null ? '' : raw).trim().replace(/^v/i, '');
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
      const pick = lang === 'en' ? (raw.en || raw.zh) : lang === 'ja' ? (raw.ja || raw.zh || raw.en) : (raw.zh || raw.en);
      if (Array.isArray(pick)) list = pick;
    }
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      const text = String(item == null ? '' : item).replace(/\s+/g, ' ').trim();
      if (!text) continue;
      out.push(text.length > MAX_NOTE_LEN ? text.slice(0, MAX_NOTE_LEN - 1) + '…' : text);
      if (out.length >= MAX_NOTES) break;
    }
    return out;
  }

  function sanitizeActionUrl(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    try {
      const u = new URL(s);
      if (u.protocol === 'https:') return u.toString();
    } catch (_) { /* ignore invalid URL */ }
    return '';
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
      notes: raw.notes && typeof raw.notes === 'object' ? raw.notes : null,
      actionUrl: sanitizeActionUrl(raw.actionUrl),
      lastCheckedAt: Number.isFinite(Number(raw.lastCheckedAt)) ? Math.max(0, Number(raw.lastCheckedAt)) : 0,
      failCount: Number.isFinite(Number(raw.failCount)) ? Math.max(0, Math.floor(Number(raw.failCount))) : 0,
      etag: typeof raw.etag === 'string' ? raw.etag.trim().slice(0, 160) : '',
      snoozeUntil: Number.isFinite(Number(raw.snoozeUntil)) ? Math.max(0, Number(raw.snoozeUntil)) : 0,
      dismissedVersion: cleanVersion(raw.dismissedVersion),
      acknowledgedVersion: cleanVersion(raw.acknowledgedVersion),
      uiExpanded: Boolean(raw.uiExpanded),
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Math.max(0, Number(raw.updatedAt)) : 0,
    };
  }

  function cooldownMsForFailures(failCount) {
    const n = Number.isFinite(Number(failCount)) ? Math.max(0, Math.floor(Number(failCount))) : 0;
    if (n <= 0) return CHECK_INTERVAL_MS;
    const idx = Math.min(n - 1, BACKOFF_STEPS_MS.length - 1);
    return BACKOFF_STEPS_MS[idx];
  }

  function shouldCheckRemote(rawState, now) {
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const st = normalizeState(rawState);
    if (!st.lastCheckedAt) return true;
    return (ts - st.lastCheckedAt) >= cooldownMsForFailures(st.failCount);
  }

  function applyNativeUpdateAvailable(prevRaw, currentVersion, nextVersion, now) {
    const st = normalizeState(prevRaw);
    const cur = cleanVersion(currentVersion);
    const next = cleanVersion(nextVersion);
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!next || (cur && compareSemver(next, cur) <= 0)) return st;
    const versionChanged = st.latestVersion && st.latestVersion !== next;
    return {
      ...st,
      status: 'ready',
      latestVersion: next,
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    if (!cur || !prev || compareSemver(cur, prev) <= 0) return st;
    const keepNotes = st.latestVersion === cur ? st.notes : null;
    return {
      ...st,
      status: 'upgraded',
      latestVersion: cur,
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    return {
      ...st,
      lastCheckedAt: ts,
      failCount: 0,
      etag: typeof etag === 'string' && etag.trim() ? etag.trim().slice(0, 160) : st.etag,
    };
  }

  function applyRemoteCheckFailure(prevRaw, now) {
    const st = normalizeState(prevRaw);
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    return {
      ...st,
      lastCheckedAt: ts,
      failCount: Math.min(10, st.failCount + 1),
    };
  }

  function applySnooze(prevRaw, now) {
    const st = normalizeState(prevRaw);
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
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
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    return {
      ...st,
      uiExpanded: Boolean(expanded),
      snoozeUntil: expanded ? 0 : st.snoozeUntil,
      updatedAt: ts,
    };
  }

  function resolveVisibleUpdate(rawState, currentVersion, now, lang) {
    const st = normalizeState(rawState);
    const cur = cleanVersion(currentVersion);
    const ts = Number.isFinite(Number(now)) ? Number(now) : Date.now();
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

    const displayMode = st.snoozeUntil > ts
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

  const api = {
    STORAGE_KEY,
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
