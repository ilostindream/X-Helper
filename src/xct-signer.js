/* X助手 · Grok 签名器（照搬 XGuru 0.1.29 src/page/xct-signer.js，AGPL-3.0，保留署名；仅命名空间 xguru→xam）
 * 运行在页面主环境（MAIN world）：
 * 复用 X 页面自身的 webpack runtime 加载 ondemand.s 与页面动画路径，
 * 0.1.29 起兼容 x-web 新前端（无 webpackChunk 时走 startup-dynamic ESM 签名器），
 * 生成同源请求所需的 x-client-transaction-id 签名，不引入外链或 eval。
 */
(() => {
  'use strict';
  if (window.__xamXct) return;

  let buildingPromise = null;
  let capturedChunkId = null;
  let capturedFrames = null;
  let capturedXWebSignerUrl = null;
  const FRAME_SEL = '[id^="loading-x-anim-"]';
  const FRAME_ID_RE = /^loading-x-anim-\d+$/;
  const XWEB_STARTUP_RE = /^https:\/\/abs\.twimg\.com\/x-web\/.*startup-dynamic-[^/?#]+\.js(?:$|\?)/;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Only page compatibility failures are eligible for a native conversation.
  // Keep transport errors distinct, even when they occur during initialization.
  function unsupported(detail, kind = 'runtime_unavailable') {
    return Object.assign(new Error('xct: ' + detail), {kind});
  }

  function readChunkIdFromText(text) {
    const m = String(text || '').match(/["']?(\d+)["']?\s*:\s*["']ondemand\.s["']/);
    return m ? Number(m[1]) : null;
  }

  function selectAnimFrames(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    const all = Array.from(doc.querySelectorAll(FRAME_SEL));
    const numbered = all.filter((el) => el && typeof el.id === 'string' && FRAME_ID_RE.test(el.id));
    if (numbered.length) return numbered;
    return all.filter((el) => {
      if (!el) return false;
      const id = typeof el.id === 'string' ? el.id : '';
      return !id || FRAME_ID_RE.test(id);
    });
  }

  function extractFrameSpecs(doc, strict) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return null;
    const frames = selectAnimFrames(doc);
    if (frames.length !== 4) {
      if (strict) throw unsupported('animation frames missing');
      return null;
    }
    const specs = [];
    for (const source of frames) {
      const paths = Array.from(source.querySelectorAll('path'));
      if (paths.length < 2) {
        if (strict) throw unsupported('animation paths missing');
        return null;
      }
      specs.push({
        id: (typeof source.id === 'string' && FRAME_ID_RE.test(source.id)) ? source.id : '',
        className: source.getAttribute('class') || '',
        paths: paths.map((p) => p.getAttribute('d') || ''),
      });
    }
    return specs;
  }

  function readFrameSpecs(doc) {
    return extractFrameSpecs(doc, false);
  }

  function buildFrameHost(specs) {
    const host = document.createElement('div');
    host.hidden = true;
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.id = spec.id || `loading-x-anim-${i}`;
      svg.setAttribute('class', spec.className || '');
      const group = document.createElementNS(SVG_NS, 'g');
      for (const d of spec.paths) {
        const copy = document.createElementNS(SVG_NS, 'path');
        copy.setAttribute('d', d || '');
        group.appendChild(copy);
      }
      svg.appendChild(group);
      host.appendChild(svg);
    }
    return host;
  }

  function captureFromDoc(doc) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return false;
    if (!capturedFrames) {
      capturedFrames = readFrameSpecs(doc);
    }
    if (capturedChunkId === null) {
      const scripts = Array.from(doc.querySelectorAll('script') || []);
      for (const s of scripts) {
        if (s?.getAttribute?.('src')) continue;
        const id = readChunkIdFromText(s?.textContent);
        if (id !== null) {
          capturedChunkId = id;
          break;
        }
      }
    }
    return capturedChunkId !== null && Boolean(capturedFrames);
  }

  function getRuntime(chunks) {
    let runtime;
    const tag = `xam-xct-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
    const entry = [[tag], {}, (r) => { runtime = r; }];
    chunks.push(entry);
    const idx = chunks.indexOf(entry);
    if (idx >= 0) chunks.splice(idx, 1);
    if (typeof runtime !== 'function' || typeof runtime.e !== 'function') {
      throw unsupported('X webpack runtime unavailable');
    }
    return runtime;
  }

  function fetchHomeViaXhr() {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', 'https://x.com/', true);
      xhr.withCredentials = true;
      xhr.timeout = 15000;
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.responseText || '');
        else reject(new Error(`xct: home fetch ${xhr.status}`));
      };
      xhr.onerror = () => reject(new Error('xct: home xhr error'));
      xhr.ontimeout = () => reject(new Error('xct: home xhr timeout'));
      xhr.send();
    });
  }

  function isTimeoutError(err) {
    return Boolean(err && (err.kind === 'timeout' || err.name === 'AbortError' || err.message === 'xct: home xhr timeout'));
  }

  async function fetchHomeHtmlOnce(timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const fetchHome = window.__xamOrigFetch || window.fetch;
      const res = await fetchHome.call(window, 'https://x.com/', { credentials: 'include', signal: controller.signal });
      if (!res.ok) throw new Error(`xct: home fetch ${res.status}`);
      if (res.bodyUsed) return await fetchHomeViaXhr();
      return await res.text();
    } catch (e) {
      if (String((e && e.message) || '').includes('body stream')) return await fetchHomeViaXhr();
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchHomeHtml() {
    try {
      return await fetchHomeHtmlOnce(15000);
    } catch (e) {
      if (!isTimeoutError(e)) throw e;
    }
    try {
      return await fetchHomeHtmlOnce(15000);
    } catch (e) {
      if (isTimeoutError(e)) {
        throw Object.assign(new Error('xct: home fetch timeout'), { name: 'AbortError', kind: 'timeout' });
      }
      throw e;
    }
  }

  function findXWebStartupDynamicUrl() {
    try {
      if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
        const entries = performance.getEntriesByType('resource') || [];
        for (const e of entries) {
          const name = e && typeof e.name === 'string' ? e.name : '';
          if (XWEB_STARTUP_RE.test(name)) return name;
        }
      }
    } catch (_) {}
    try {
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        const scripts = Array.from(document.querySelectorAll('script[src]') || []);
        for (const s of scripts) {
          const src = s?.getAttribute?.('src') || '';
          if (XWEB_STARTUP_RE.test(src)) return src;
        }
      }
    } catch (_) {}
    return '';
  }

  function parseXWebSignerUrl(startupText, startupUrl) {
    const text = String(startupText || '');
    const txIdx = text.indexOf('x-client-transaction-id');
    if (txIdx <= 0) return '';
    const win = text.slice(Math.max(0, txIdx - 1600), txIdx);
    const thenRe = /import\(\s*["'`](\.\.?\/[^"'`]+\.js)["'`]\s*\)\s*\.then\(\s*[\w$]+\s*=>\s*[\w$]+\.default\(\)\s*\)/g;
    let rel = '';
    for (const m of win.matchAll(thenRe)) rel = m[1];
    if (!rel) {
      const shortWin = text.slice(Math.max(0, txIdx - 700), txIdx);
      const importRe = /import\(\s*["'`](\.\.?\/[^"'`]+\.js)["'`]\s*\)/g;
      for (const m of shortWin.matchAll(importRe)) rel = m[1];
    }
    if (!rel) return '';
    try {
      const u = new URL(rel, startupUrl);
      if (u.origin === 'https://abs.twimg.com' && u.pathname.startsWith('/x-web/') && u.pathname.endsWith('.js')) {
        return u.href;
      }
    } catch (_) {}
    return '';
  }

  async function fetchTextWithTimeout(url, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const fetchFn = window.__xamOrigFetch || window.fetch;
      const res = await fetchFn.call(window, url, { signal: controller.signal });
      if (!res || !res.ok) throw unsupported('x-web startup fetch failed');
      return await res.text();
    } catch (e) {
      if (e && e.kind) throw e;
      throw unsupported('x-web startup fetch failed');
    } finally {
      clearTimeout(timer);
    }
  }

  function loadEsmModule(url) {
    return import(url);
  }

  async function resolveXWebInitializer() {
    if (!capturedXWebSignerUrl) {
      const startupUrl = findXWebStartupDynamicUrl();
      if (!startupUrl) return null;
      const startupText = await fetchTextWithTimeout(startupUrl);
      const signerUrl = parseXWebSignerUrl(startupText, startupUrl);
      if (!signerUrl) throw unsupported('x-web transaction module not found');
      capturedXWebSignerUrl = signerUrl;
    }
    let mod;
    try {
      mod = await loadEsmModule(capturedXWebSignerUrl);
    } catch (_) {
      throw unsupported('x-web transaction module load failed');
    }
    const initialize = mod && mod.default;
    if (typeof initialize !== 'function') throw unsupported('transaction initializer missing');
    return initialize;
  }

  async function build() {
    const chunks = window.webpackChunk_twitter_responsive_web;
    let initialize;
    let frameSpecs;
    if (Array.isArray(chunks)) {
      const runtime = getRuntime(chunks);

      captureFromDoc(document);
      let chunkId = capturedChunkId;
      frameSpecs = capturedFrames;
      if (chunkId === null || !frameSpecs) {
        const homeHtml = await fetchHomeHtml();
        chunkId = readChunkIdFromText(homeHtml);
        if (chunkId === null) throw unsupported('ondemand.s chunk not found');
        const homeDoc = new DOMParser().parseFromString(homeHtml, 'text/html');
        frameSpecs = extractFrameSpecs(homeDoc, true);
        capturedChunkId = chunkId;
        capturedFrames = frameSpecs;
      }

      await runtime.e(chunkId);
      const chunk = chunks.find((entry) => entry[0] && entry[0].includes(chunkId));
      const moduleIds = Object.keys((chunk && chunk[1]) || {});
      if (moduleIds.length !== 1) throw unsupported('unsupported transaction module');
      const mod = runtime(moduleIds[0]);
      initialize = mod && mod.default;
      if (typeof initialize !== 'function') throw unsupported('transaction initializer missing');
    } else {
      initialize = await resolveXWebInitializer();
      if (!initialize) throw unsupported('X bundle not ready', 'bundle_not_ready');
      captureFromDoc(document);
      frameSpecs = capturedFrames;
      if (!frameSpecs) {
        const homeHtml = await fetchHomeHtml();
        const homeDoc = new DOMParser().parseFromString(homeHtml, 'text/html');
        frameSpecs = extractFrameSpecs(homeDoc, true);
        capturedFrames = frameSpecs;
      }
    }

    const generate = initialize();
    if (typeof generate !== 'function') throw unsupported('transaction generator missing');

    const verification = document.querySelector('meta[name="twitter-site-verification"]');
    if (!verification || !verification.getAttribute('content')) {
      throw unsupported('site verification meta missing');
    }

    const host = buildFrameHost(frameSpecs);
    const originals = selectAnimFrames(document);
    const ids = originals.map((n) => n.id);
    const classes = originals.map((n) => n.getAttribute('class'));
    let pending;
    try {
      originals.forEach((n, i) => {
        n.id = `xam-saved-frame-${i}`;
        n.removeAttribute('class');
      });
      (document.body || document.documentElement).appendChild(host);
      pending = generate('/2/grok/add_response.json', 'POST');
    } finally {
      host.remove();
      originals.forEach((n, i) => {
        n.id = ids[i];
        if (classes[i] !== null) n.setAttribute('class', classes[i]);
      });
    }
    await pending;
    return generate;
  }

  function ensureReady() {
    if (!buildingPromise) {
      buildingPromise = build().catch((err) => {
        buildingPromise = null;
        throw err;
      });
    }
    return buildingPromise;
  }

  // Only Grok requires this runtime. Do not delay unrelated X requests on x-web.
  // At document_start the queue may exist before X installs its push handler.
  async function waitForGrokRuntime() {
    for (let n = 0; n < 12; n++) {
      if (findXWebStartupDynamicUrl()) break;
      const chunks = window.webpackChunk_twitter_responsive_web;
      if (Array.isArray(chunks) && Object.hasOwn(chunks, 'push')) break;
      if (document.readyState === 'complete' && n >= 2) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  async function generateTxId(method, path) {
    if (!buildingPromise && path === '/2/grok/add_response.json') await waitForGrokRuntime();
    const generate = await ensureReady();
    return generate(path, method);
  }

  function reset() {
    buildingPromise = null;
    capturedChunkId = null;
    capturedFrames = null;
    capturedXWebSignerUrl = null;
  }

  function warmup() {
    ensureReady().catch(() => {});
  }

  if (!captureFromDoc(document) && document.readyState === 'loading') {
    let observer = null;
    const stopCapture = () => {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    };
    if (typeof MutationObserver === 'function' && document.documentElement) {
      observer = new MutationObserver(() => {
        if (captureFromDoc(document)) stopCapture();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    if (typeof document.addEventListener === 'function') {
      // 合成 DOMContentLoaded 不抢跑/不吃掉 once：MAIN 世界页面脚本可
      // 派发，抢跑会 stopCapture 断开观察器、动画帧/ chunk 未捕获即停
      // （原版 page/xct-signer.js 同挂 once，咱们同 content 口径自守；
      // 真实事件到达才摘监听，内部 captureFromDoc 不受影响）
      const onCaptureReady = (e) => {
        if (e && e.isTrusted === false) return;
        document.removeEventListener('DOMContentLoaded', onCaptureReady);
        captureFromDoc(document);
        stopCapture();
      };
      document.addEventListener('DOMContentLoaded', onCaptureReady);
    }
  }

  window.__xamXct = { generateTxId, ensureReady, reset, warmup };
})();
