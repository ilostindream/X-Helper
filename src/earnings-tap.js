/* 收益数据被动捕获 · MAIN world 拦截层（干净室自写）
 * 只读观察 X 页面自己发出的分析/收益请求响应副本，转交隔离世界解析。
 * v1.9.155 起纯被动观察：不保存 URL 模板、不重放任何请求。
 * v1.9.158：/i/jfapi/creators/original_content_rewards 返回 Jetfuel 二进制帧（非 JSON），
 * 该路径改用 arrayBuffer → base64 转交，避免 text() 得到乱码导致解析失败。
 * 数据只在用户自己打开对应 X 页面、X 自己发请求时才产生，零额外网络请求，
 * 绝不改请求、绝不抓 Bearer/ct0、绝不发写操作。 */
(function () {
  'use strict';
  if (window.__xamEarnTap) return;
  window.__xamEarnTap = true;
  const SRC = '__XAM_EARN__';
  const OPS = { accountoverviewdailyquery: 'overview', contentpagequery: 'content' };
  const JFAPI_RE = /\/i\/jfapi\/creators\/original_content_rewards\b/;
  const OCR_API_RE = /\/i\/(api|jf|jfapi)\//;
  const OCR_PAGE_RE = /^\/i\/jf\/creators\/original_content_rewards/;

  function pathOf(url) {
    try { return new URL(url, location.origin).pathname; } catch (e) { return String(url || ''); }
  }
  function classify(url) {
    try {
      const u = new URL(url, location.origin);
      if (!/(^|\.)(x|twitter)\.com$/.test(u.hostname)) return null;
      const m = /\/graphql\/[^/]+\/([A-Za-z0-9_]+)/.exec(u.pathname);
      if (m && OPS[m[1].toLowerCase()]) return OPS[m[1].toLowerCase()];
      if (JFAPI_RE.test(u.pathname)) return 'rewards';
      if (OCR_PAGE_RE.test(location.pathname) && OCR_API_RE.test(u.pathname)) return 'rewards';
      return null;
    } catch (e) { return null; }
  }
  const isJetfuel = (url) => JFAPI_RE.test(pathOf(url));

  function bytesToB64(bytes) {
    try {
      let out = '';
      const CH = 8192;
      for (let i = 0; i < bytes.length; i += CH) {
        out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length)));
      }
      return btoa(out);
    } catch (e) { return null; }
  }
  function emit(kind, text, encoding) {
    try {
      window.postMessage({
        source: SRC, type: 'capture', kind,
        text: String(text).slice(0, 4000000), encoding: encoding || 'text',
      }, location.origin);
    } catch (e) {}
  }
  function emitBytes(kind, buf) {
    const b64 = bytesToB64(new Uint8Array(buf));
    if (b64) emit(kind, b64, 'base64');
  }

  // 被动 hook：只复制 X 自己发出的响应，不修改请求、不新增请求
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const kind = classify(url);
    const p = origFetch.apply(this, arguments);
    if (kind === 'rewards' && isJetfuel(url)) {
      p.then((res) => res.clone().arrayBuffer().then((buf) => emitBytes(kind, buf)).catch(() => {})).catch(() => {});
    } else if (kind) {
      p.then((res) => res.clone().text().then((t) => emit(kind, t)).catch(() => {})).catch(() => {});
    }
    return p;
  };
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__xamEarnKind = classify(url);
    this.__xamEarnJet = isJetfuel(url);
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__xamEarnKind) {
      const kind = this.__xamEarnKind;
      const jet = this.__xamEarnJet;
      this.addEventListener('load', () => {
        try {
          if (jet && this.responseType === 'arraybuffer' && this.response instanceof ArrayBuffer) {
            emitBytes(kind, this.response);
          } else if (jet && this.responseType === 'blob' && this.response && this.response.arrayBuffer) {
            this.response.arrayBuffer().then((buf) => emitBytes(kind, buf)).catch(() => {});
          } else if (jet && this.responseText) {
            const bytes = new Uint8Array(this.responseText.length);
            let valid = true;
            for (let i = 0; i < this.responseText.length; i++) {
              const c = this.responseText.charCodeAt(i);
              if (c > 255) { valid = false; break; }
              bytes[i] = c;
            }
            if (valid) emitBytes(kind, bytes.buffer);
          } else {
            emit(kind, this.responseText);
          }
        } catch (e) {}
      });
    }
    return origSend.apply(this, arguments);
  };
})();
