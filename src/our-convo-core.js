/* X-Helper · 咱俩聊过什么（纯本地归档互动回顾核心）
 * 对标 Tweet Hunter X Our Conversations，纯本地计算零网络请求。
 * 暴露：window.XAM.OurConvo.summarize(handle, archiveItems, myHandle)
 */
(function (root) {
  'use strict';

  function normHandle(h) {
    return String(h || '').trim().replace(/^@+/, '').toLowerCase();
  }

  function tsOf(item) {
    var raw = item && (item.ts || item.createdAt || item.time || item.date);
    if (!raw) return 0;
    if (typeof raw === 'number') return raw > 1e12 ? raw : raw * 1000;
    var n = Date.parse(raw);
    return Number.isFinite(n) ? n : 0;
  }

  function clip(s, maxLen) {
    var t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length > maxLen ? t.slice(0, maxLen) + '…' : t;
  }

  /**
   * 汇总「我」与目标博主 handle 的本地互动记录。
   * archiveItems 支持常见字段：{ id, author, inReplyTo, replyToAuthor, text, ts/createdAt, url }
   */
  function summarize(targetHandle, archiveItems, myHandle) {
    var target = normHandle(targetHandle);
    var me = normHandle(myHandle);
    if (!target || !Array.isArray(archiveItems)) {
      return { handle: target, total: 0, iReplied: 0, theyReplied: 0, lastAt: 0, items: [] };
    }

    var hits = [];
    var iReplied = 0;
    var theyReplied = 0;

    for (var i = 0; i < archiveItems.length; i++) {
      var it = archiveItems[i];
      if (!it) continue;
      var author = normHandle(it.author || it.handle || it.screenName);
      var replyTo = normHandle(it.replyToAuthor || it.inReplyToAuthor || it.inReplyToHandle);
      var mentionHit = String(it.text || '').toLowerCase().indexOf('@' + target) !== -1;

      var matched = false;
      var dir = 'mention';
      if (me && author === me && (replyTo === target || mentionHit)) {
        matched = true; dir = 'me_to_them'; iReplied++;
      } else if (author === target && (!me || replyTo === me || mentionHit)) {
        matched = true; dir = 'them_to_me'; theyReplied++;
      }

      if (matched) {
        hits.push({
          id: it.id || '',
          dir: dir,
          ts: tsOf(it),
          text: clip(it.text, 64),
          url: it.url || (it.id ? 'https://x.com/i/status/' + it.id : '')
        });
      }
    }

    hits.sort(function (a, b) { return b.ts - a.ts; });
    return {
      handle: target,
      total: hits.length,
      iReplied: iReplied,
      theyReplied: theyReplied,
      lastAt: hits.length ? hits[0].ts : 0,
      items: hits.slice(0, 5)
    };
  }

  var api = { summarize: summarize, normHandle: normHandle };
  if (root) {
    root.XAM = root.XAM || {};
    root.XAM.OurConvo = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
