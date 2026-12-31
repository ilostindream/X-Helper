/* X-Helper · Local multi-task post schedule queue (zero deps, NO auto-posting) */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'xh_schedule_queue_v1';
  const ALARM_PREFIX = 'xh_sched_';

  function uid() {
    return 'sch_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  /**
   * Create a normalized scheduled task item.
   * Status: 'pending' | 'reminded' | 'done' | 'cancelled'
   */
  function createItem(input) {
    const src = input || {};
    const text = String(src.text || '').trim();
    const firstReply = String(src.firstReply || '').trim();
    const note = String(src.note || '').trim();
    const ts = typeof src.scheduledAt === 'number' ? src.scheduledAt : Date.parse(src.scheduledAt || '');
    if (!text) throw new Error('EMPTY_TEXT');
    if (!Number.isFinite(ts) || ts <= 0) throw new Error('INVALID_TIME');
    return {
      id: src.id || uid(),
      text,
      firstReply,
      note,
      scheduledAt: ts,
      status: src.status || 'pending',
      createdAt: src.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
  }

  function sortQueue(list) {
    return (Array.isArray(list) ? list.slice() : []).sort((a, b) => (a.scheduledAt || 0) - (b.scheduledAt || 0));
  }

  function loadQueue(cb) {
    try {
      chrome.storage.local.get(STORAGE_KEY, (res) => {
        cb(sortQueue((res && res[STORAGE_KEY]) || []));
      });
    } catch (e) {
      cb([]);
    }
  }

  function saveQueue(list, cb) {
    const sorted = sortQueue(list);
    try {
      chrome.storage.local.set({ [STORAGE_KEY]: sorted }, () => { if (cb) cb(sorted); });
    } catch (e) {
      if (cb) cb(sorted);
    }
  }

  function syncAlarm(item) {
    try {
      if (!chrome || !chrome.alarms) return;
      const name = ALARM_PREFIX + item.id;
      if (item.status === 'pending' && item.scheduledAt > Date.now() + 5000) {
        chrome.alarms.create(name, { when: item.scheduledAt });
      } else {
        chrome.alarms.clear(name);
      }
    } catch (e) {}
  }

  function addTask(input, cb) {
    const item = createItem(input);
    loadQueue((list) => {
      list.push(item);
      syncAlarm(item);
      saveQueue(list, (saved) => { if (cb) cb(item, saved); });
    });
  }

  function updateTask(id, patch, cb) {
    loadQueue((list) => {
      let updated = null;
      const next = list.map((it) => {
        if (it.id !== id) return it;
        updated = Object.assign({}, it, patch || {}, { updatedAt: Date.now() });
        syncAlarm(updated);
        return updated;
      });
      saveQueue(next, (saved) => { if (cb) cb(updated, saved); });
    });
  }

  function removeTask(id, cb) {
    try { if (chrome && chrome.alarms) chrome.alarms.clear(ALARM_PREFIX + id); } catch (e) {}
    loadQueue((list) => {
      saveQueue(list.filter((it) => it.id !== id), cb);
    });
  }

  function getDuePending(list, nowTs) {
    const now = typeof nowTs === 'number' ? nowTs : Date.now();
    return sortQueue(list).filter((it) => it.status === 'pending' && it.scheduledAt <= now);
  }

  const api = { STORAGE_KEY, ALARM_PREFIX, createItem, sortQueue, loadQueue, saveQueue, addTask, updateTask, removeTask, getDuePending, syncAlarm };
  root.XAM = root.XAM || {};
  root.XAM.scheduleCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
