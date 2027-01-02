/* X-Helper · 常用片段/短码（零依赖，纯本地 xam_snippets_v1）
 * 在 X 发帖框输入 #关键词 后按 Space/Tab 原地展开，支持 {date} 变量。 */
(function (root) {
  'use strict';
  var KEY = 'xam_snippets_v1';
  var MAX = 50;
  var MAX_TEXT = 800;
  var DEFAULTS = [
    { key: '外链', text: '👉 原文/实测记录：' },
    { key: '免责', text: '以上仅为个人实操记录，不构成投资建议；涉及开户、转账请以银行与官方页面为准。' },
    { key: '邀请', text: '同款工具实测入口：' }
  ];
  function cleanKey(k) { return String(k || '').replace(/^#+/, '').replace(/\s+/g, '').slice(0, 12); }
  function normalize(raw) {
    var out = [], seen = {};
    for (var i = 0; i < DEFAULTS.length; i++) { out.push({ key: DEFAULTS[i].key, text: DEFAULTS[i].text }); seen[DEFAULTS[i].key] = 1; }
    var arr = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.list) ? raw.list : []);
    arr.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var key = cleanKey(it.key || it.k || it.name);
      var text = String(it.text != null ? it.text : (it.value || it.t || '')).slice(0, MAX_TEXT);
      if (!key || !text) return;
      if (seen[key]) {
        for (var j = 0; j < out.length; j++) if (out[j].key === key) out[j].text = text;
        return;
      }
      if (out.length >= MAX) return;
      seen[key] = 1; out.push({ key: key, text: text });
    });
    return out.slice(0, MAX);
  }
  function localDate(now) {
    var d = new Date(Number.isFinite(now) ? now : Date.now());
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function renderText(text, now) {
    return String(text || '').replace(/\{date\}/g, localDate(now));
  }
  function lookup(key, raw, now) {
    var k = cleanKey(key);
    if (!k) return '';
    var list = normalize(raw);
    for (var i = 0; i < list.length; i++) if (list[i].key === k) return renderText(list[i].text, now);
    return '';
  }
  function triggerFromText(beforeCaret, raw, now) {
    var m = /(?:^|\s)#([^\s#]{1,12})$/.exec(String(beforeCaret || ''));
    if (!m) return null;
    var text = lookup(m[1], raw, now);
    if (!text) return null;
    return { token: m[1], length: m[0].length, keyLength: m[1].length, text: text };
  }
  var api = { KEY: KEY, MAX: MAX, MAX_TEXT: MAX_TEXT, defaults: function () { return DEFAULTS.slice(); }, normalize: normalize, renderText: renderText, lookup: lookup, triggerFromText: triggerFromText };
  if (root) { root.XAM = root.XAM || {}; root.XAM.SnippetsCore = api; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
