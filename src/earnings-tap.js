/* 收益自动同步 · MAIN world 拦截层（干净室自写）
 * 只读观察 X 页面自己发出的分析/收益请求响应副本，转交隔离世界解析；
 * 收到同步指令时用已捕获的只读请求地址同源重放。绝不改请求、绝不发写操作。 */
(function () {
  'use strict';
  if (window.__xamEarnTap) return;
  window.__xamEarnTap = true;
  const SRC = '__XAM_EARN__';
  const OPS = { accountoverviewdailyquery: 'overview', contentpagequery: 'content' };
  const templates = {}; // kind -> url（只读 GET 模板，供重放）
  try { Object.assign(templates, JSON.parse(sessionStorage.getItem('xam_earn_tpl') || '{}')); } catch (e) {}

  function classify(url) {
    try {
      const u = new URL(url, location.origin);
      if (!/(^|\.)(x|twitter)\.com$/.test(u.hostname)) return null;
      const m = /\/graphql\/[^/]+\/([A-Za-z0-9_]+)/.exec(u.pathname);
      if (m && OPS[m[1].toLowerCase()]) return OPS[m[1].toLowerCase()];
      if (/\/i\/(jfapi|jf|api)\/creators\/original_content_rewards/.test(u.pathname)) return 'rewards';
      return null;
    } catch (e) { return null; }
  }
  function emit(kind, text) {
    try { window.postMessage({ source: SRC, type: 'capture', kind, text: String(text).slice(0, 4000000) }, location.origin); } catch (e) {}
  }
  function remember(kind, url) {
    templates[kind] = url;
    try { sessionStorage.setItem('xam_earn_tpl', JSON.stringify(templates)); } catch (e) {}
  }

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const kind = classify(url);
    const p = origFetch.apply(this, arguments);
    if (kind) {
      remember(kind, url);
      p.then((res) => { try { res.clone().text().then((t) => emit(kind, t)).catch(() => {}); } catch (e) {} }).catch(() => {});
    }
    return p;
  };
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__xamEarnKind = classify(url);
    if (this.__xamEarnKind) remember(this.__xamEarnKind, url);
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__xamEarnKind) {
      const kind = this.__xamEarnKind;
      this.addEventListener('load', () => { try { emit(kind, this.responseText); } catch (e) {} });
    }
    return origSend.apply(this, arguments);
  };

  // 同步指令：重放已捕获的只读模板（同源、带登录态 cookie）
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || d.source !== SRC || d.type !== 'sync') return;
    const kinds = Object.keys(templates);
    if (!kinds.length) {
      window.postMessage({ source: SRC, type: 'sync-done', ok: false, error: 'no-template' }, location.origin);
      return;
    }
    let done = 0, okAny = false;
    kinds.forEach((kind) => {
      origFetch(templates[kind], { credentials: 'include' })
        .then((r) => r.text())
        .then((t) => { okAny = true; emit(kind, t); })
        .catch(() => {})
        .finally(() => {
          if (++done === kinds.length) {
            window.postMessage({ source: SRC, type: 'sync-done', ok: okAny, error: okAny ? null : 'replay-failed' }, location.origin);
          }
        });
    });
  });
})();
