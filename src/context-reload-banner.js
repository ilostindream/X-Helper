'use strict';
/* 断连提示条（D005 保留项，D030 自有重写恢复）：扩展在扩展页被重新加载/
   更新后，已打开的 X 标签页里跑的仍是旧一代内容脚本，与后台连接已断。
   本模块主动巡检 chrome.runtime.id 是否消失，断连即在页面顶部居中弹
   胶囊提示条（刷新前保存草稿 + 刷新页面 + 关闭），不自动消失。
   同一页面只提示一次（关闭后本页不再弹），新标签页各自提示。 */
(function (root) {
  var HOST_ID = 'xam-context-reload-banner';
  var POLL_MS = 1200;

  function runtimeId() {
    try {
      var rt = typeof chrome !== 'undefined' ? chrome.runtime : null;
      return rt && rt.id ? String(rt.id) : '';
    } catch (e) { return ''; }
  }

  var hadRuntimeId = !!runtimeId();
  var shown = false;
  var dismissed = false;
  var timer = null;

  function isInvalidated() {
    if (!hadRuntimeId) return false;
    return !runtimeId();
  }

  function pickLang() {
    var raw = '';
    try { raw = (navigator.languages && navigator.languages[0]) || navigator.language || ''; } catch (e) {}
    if (/^ja/i.test(raw)) return 'ja';
    if (/^en/i.test(raw)) return 'en';
    return 'zh';
  }

  var TEXT = {
    zh: { title: '请刷新页面，重新连接 X-Helper', sub: '刷新前请先保存草稿', refresh: '刷新页面', close: '关闭' },
    en: { title: 'Refresh to reconnect X Helper', sub: 'Save your drafts before refreshing', refresh: 'Refresh', close: 'Close' },
    ja: { title: 'ページを更新して Xアシスタントに再接続してください', sub: '更新前に下書きを保存してください', refresh: 'ページを更新', close: '閉じる' }
  };

  function isDark() {
    try {
      if (document.documentElement.getAttribute('data-xam-theme') === 'dark') return true;
      var bg = getComputedStyle(document.body).backgroundColor || '';
      var m = bg.match(/(\d+),\s*(\d+),\s*(\d+)/);
      if (m) return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) < 90;
    } catch (e) {}
    return false;
  }

  var STYLES = [
    ':host{all:initial;position:fixed;top:14px;left:50%;transform:translateX(-50%);',
    'width:max-content;max-width:calc(100vw - 24px);z-index:2147483647}',
    '.bar{--bg:#fff;--fg:#0f1419;--mute:#536471;--line:#eff3f4;--ok:#00ba7c;',
    'display:flex;align-items:center;gap:10px;padding:11px 10px 11px 13px;',
    'border-radius:999px;background:var(--bg);border:1px solid var(--line);',
    'box-shadow:0 6px 26px rgba(15,20,25,.18);color:var(--fg);',
    'font:13px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",Roboto,sans-serif}',
    '.bar.dark{--bg:#16181c;--fg:#e7e9ea;--mute:#8b98a5;--line:#2f3336}',
    '.ic{display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;',
    'background:rgba(0,186,124,.13);color:var(--ok)}',
    '.tx b{display:block;font-size:13px;font-weight:700;white-space:nowrap}',
    '.tx small{display:block;color:var(--mute);font-size:12px;margin-top:1px}',
    'button{flex:none;border:0;background:none;color:inherit;font:inherit;cursor:pointer;',
    'border-radius:999px;padding:6px 12px}',
    'button:hover{background:rgba(83,100,113,.13)}',
    'button:active{transform:scale(.96)}',
    '.x{width:26px;height:26px;padding:0;font-size:18px;color:var(--mute);line-height:1}'
  ].join('');

  var ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3v5h-5"/></svg>';

  function showBanner() {
    if (shown || dismissed) return null;
    if (typeof document === 'undefined' || !document.documentElement) return null;
    shown = true;
    var host = document.getElementById(HOST_ID);
    if (host && host.isConnected) return host;
    host = document.createElement('div');
    host.id = HOST_ID;
    var shadow = host.attachShadow({ mode: 'open' });
    var t = TEXT[pickLang()];
    shadow.innerHTML = '<style>' + STYLES + '</style>' +
      '<div class="bar' + (isDark() ? ' dark' : '') + '" role="alert">' +
      '<span class="ic" aria-hidden="true">' + ICON + '</span>' +
      '<span class="tx"><b></b><small></small></span>' +
      '<button type="button" data-refresh></button>' +
      '<button type="button" class="x" data-dismiss aria-label="">×</button></div>';
    shadow.querySelector('b').textContent = t.title;
    shadow.querySelector('small').textContent = t.sub;
    shadow.querySelector('[data-refresh]').textContent = t.refresh;
    shadow.querySelector('[data-dismiss]').setAttribute('aria-label', t.close);
    shadow.addEventListener('click', function (ev) {
      if (!ev.isTrusted) return;
      if (ev.target.closest('[data-refresh]')) { try { location.reload(); } catch (e) {} }
      else if (ev.target.closest('[data-dismiss]')) { dismissed = true; host.remove(); }
    });
    document.documentElement.appendChild(host);
    return host;
  }

  function check() {
    if (shown || dismissed) { stop(); return false; }
    if (!isInvalidated()) return false;
    showBanner();
    stop();
    return true;
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function start() {
    if (!hadRuntimeId || timer) return;
    timer = setInterval(check, POLL_MS);
    try {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
      root.addEventListener('focus', check);
    } catch (e) {}
    check();
  }

  var api = {
    HOST_ID: HOST_ID,
    isInvalidated: isInvalidated,
    showBanner: showBanner,
    check: check,
    start: start,
    _state: function () { return { hadRuntimeId: hadRuntimeId, shown: shown, dismissed: dismissed }; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    root.XAM = Object.assign(root.XAM || {}, { contextReloadBanner: api });
    start();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
