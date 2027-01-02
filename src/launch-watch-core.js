/* X-Helper · 黄金 60 分钟冷启动雷达核心（零依赖，纯本地存储）
 * 存储：xam_launch_watch_v1 = { items: [...最近 10 条], pending: [{id,tier,dueAt,notified}] }
 * 仅做本地提醒与快照，不自动发帖、不请求第三方服务。 */
(function (root) {
  'use strict';
  var KEY = 'xam_launch_watch_v1';
  var ALARM_PREFIX = 'xam_lw_';
  var TIERS = [15, 30, 60];
  var WINDOW_MS = 90 * 60000;
  var MAX_ITEMS = 10;

  function num(v) { var n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; }
  function normItem(it) {
    if (!it || typeof it !== 'object' || !it.id) return null;
    var samples = (it.samples && typeof it.samples === 'object') ? it.samples : {};
    return {
      id: String(it.id),
      url: String(it.url || ''),
      text: String(it.text || '').slice(0, 280),
      handle: String(it.handle || ''),
      createdAt: num(it.createdAt),
      samples: samples,
      pending: Array.isArray(it.pending) ? it.pending.filter(function (t) { return TIERS.indexOf(Number(t)) >= 0; }).map(Number) : [],
      addedAt: num(it.addedAt) || num(it.createdAt)
    };
  }
  function normalize(raw) {
    var out = { items: [], pending: [] };
    if (!raw || typeof raw !== 'object') return out;
    var arr = Array.isArray(raw.items) ? raw.items : [];
    var seen = {};
    arr.forEach(function (x) {
      var it = normItem(x);
      if (!it || seen[it.id]) return;
      seen[it.id] = 1; out.items.push(it);
    });
    out.items.sort(function (a, b) { return b.createdAt - a.createdAt; });
    out.items = out.items.slice(0, MAX_ITEMS);
    var pend = Array.isArray(raw.pending) ? raw.pending : [];
    pend.forEach(function (p) {
      if (!p || !p.id) return;
      var tier = Number(p.tier);
      if (TIERS.indexOf(tier) < 0) return;
      var item = out.items.filter(function (x) { return x.id === String(p.id); })[0];
      if (!item) return;
      if (item.samples && item.samples[tier]) return;
      if (item.pending.indexOf(tier) < 0) item.pending.push(tier);
      out.pending.push({ id: item.id, tier: tier, dueAt: num(p.dueAt) || (item.createdAt + tier * 60000), notified: !!p.notified });
    });
    return out;
  }
  function findItem(state, id) {
    var s = String(id || '');
    return (state && Array.isArray(state.items) ? state.items : []).filter(function (x) { return x.id === s; })[0] || null;
  }
  function syncPending(state) {
    var list = [];
    (state.items || []).forEach(function (it) {
      (it.pending || []).forEach(function (tier) {
        list.push({ id: it.id, tier: tier, dueAt: it.createdAt + tier * 60000, notified: true });
      });
    });
    state.pending = list;
    return state;
  }
  function alarmName(id, tier) { return ALARM_PREFIX + String(id) + '_' + Number(tier); }

  /** 登记一条刚发的本人原创帖；返回待创建的 alarms（内容脚本/后台都可调）。 */
  function registerPost(state, post, now) {
    state = normalize(state);
    now = Number.isFinite(now) ? now : Date.now();
    if (!post || !post.id) return { state: state, added: false, alarms: [] };
    var id = String(post.id);
    var existing = findItem(state, id);
    if (existing) return { state: state, added: false, alarms: [] };
    var ts = num(post.createdAt || post.ts);
    if (!ts || now - ts > WINDOW_MS || ts > now + 5 * 60000) return { state: state, added: false, alarms: [] };
    var item = normItem({
      id: id, url: post.url || '', text: post.text || '', handle: post.handle || '',
      createdAt: ts, samples: {}, pending: [], addedAt: now
    });
    var alarms = [];
    TIERS.forEach(function (tier) {
      var dueAt = ts + tier * 60000;
      if (dueAt > now) {
        item.pending.push(tier);
        alarms.push({ name: alarmName(id, tier), when: dueAt });
      } else if (now - ts <= WINDOW_MS && !item.samples[tier]) {
        // 页面中途打开：错过的时间点补一次近点采样
        alarms.push({ name: alarmName(id, tier), when: now + 2000 });
        item.pending.push(tier);
      }
    });
    state.items.unshift(item);
    state.items = state.items.slice(0, MAX_ITEMS);
    syncPending(state);
    return { state: state, added: true, alarms: alarms };
  }

  /** 闹钟到点：标记该 tier 待采样并返回新状态。 */
  function noteDue(state, id, tier, now) {
    state = normalize(state);
    var it = findItem(state, id);
    if (!it) return { state: state, found: false };
    var item = normItem(it);
    if (TIERS.indexOf(Number(tier)) < 0) return { state: state, found: false };
    if (item.samples && item.samples[tier]) return { state: state, found: true, sampled: true };
    if (item.pending.indexOf(Number(tier)) < 0) item.pending.push(Number(tier));
    var idx = (state.items || []).findIndex(function (x) { return x.id === item.id; });
    if (idx >= 0) state.items[idx] = item;
    syncPending(state);
    return { state: state, found: true, sampled: false };
  }

  /** 到点后记录一次采样，清除对应 pending。 */
  function recordSample(state, id, metrics, now) {
    state = normalize(state);
    var item = findItem(state, id);
    if (!item) return state;
    var tier = Number(metrics && metrics.tier);
    if (TIERS.indexOf(tier) < 0) {
      var mins = Math.floor(((Number(now) || Date.now()) - item.createdAt) / 60000);
      tier = mins >= 60 ? 60 : mins >= 30 ? 30 : mins >= 15 ? 15 : 0;
    }
    if (!tier) return state;
    var m = metrics || {};
    item.samples[tier] = {
      at: Number.isFinite(now) ? now : Date.now(),
      views: num(m.views), likes: num(m.likes), replies: num(m.replies),
      reposts: num(m.reposts), bookmarks: num(m.bookmarks),
      questions: num(m.questions)
    };
    item.pending = (item.pending || []).filter(function (t) { return Number(t) !== tier; });
    var idx = (state.items || []).findIndex(function (x) { return x.id === item.id; });
    if (idx >= 0) state.items[idx] = item;
    syncPending(state);
    return state;
  }

  function latestSample(item) {
    var out = null;
    TIERS.forEach(function (t) {
      if (item && item.samples && item.samples[t]) out = { tier: t, sample: item.samples[t] };
    });
    return out;
  }
  function delta(sample, prev) {
    if (!sample) return 0;
    return num(sample.views) - num(prev && prev.views);
  }

  var api = {
    KEY: KEY, ALARM_PREFIX: ALARM_PREFIX, TIERS: TIERS, WINDOW_MS: WINDOW_MS, MAX_ITEMS: MAX_ITEMS,
    normalize: normalize, findItem: findItem, alarmName: alarmName, registerPost: registerPost,
    noteDue: noteDue, recordSample: recordSample, latestSample: latestSample, delta: delta
  };
  if (root) {
    root.XAM = root.XAM || {};
    root.XAM.LaunchWatchCore = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
