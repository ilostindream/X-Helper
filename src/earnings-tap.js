/* 收益数据被动捕获 · MAIN world 拦截层（干净室自写）
 * 只读观察 X 页面自己发出的分析/收益请求响应副本，转交隔离世界解析。
 * v1.9.155 起改为纯被动观察：不再保存 URL 模板、不再重放任何请求。
 * 数据只在用户自己打开对应 X 页面、X 自己发请求时才产生，零额外网络请求，
 * 绝不改请求、绝不抓 Bearer/ct0、绝不发写操作。 */
(function () {
  'use strict';
  if (window.__xamEarnTap) return;
  window.__xamEarnTap = true;
  const SRC = '__XAM_EARN__';
  const OPS = { accountoverviewdailyquery: 'overview', contentpagequery: 'content' };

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

  // 被动 hook：只复制 X 自己发出的响应文本，不修改请求、不新增请求
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const kind = classify(url);
    const p = origFetch.apply(this, arguments);
    if (kind) {
      p.then((res) => { try { res.clone().text().then((t) => emit(kind, t)).catch(() => {}); } catch (e) {} }).catch(() => {});
    }
    return p;
  };
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__xamEarnKind = classify(url);
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__xamEarnKind) {
      const kind = this.__xamEarnKind;
      this.addEventListener('load', () => { try { emit(kind, this.responseText); } catch (e) {} });
    }
    return origSend.apply(this, arguments);
  };
})();
