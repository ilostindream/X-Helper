/* X助手 · Grok 签名器（移植自 XGuru src/page/xct-signer.js，AGPL-3.0，保留署名）
 * 运行在页面主环境（MAIN world）：
 * 复用 X 页面自身的 webpack runtime 加载 ondemand.s 与页面动画路径，
 * 生成同源请求所需的 x-client-transaction-id 签名，不引入外链或 eval。
 */
(() => {
  'use strict';
  if (window.__xamXct) return;

  let buildingPromise = null;
  const FRAME_SEL = '[id^="loading-x-anim-"]';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function getRuntime(chunks) {
    let runtime;
    const tag = `xam-xct-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
    const entry = [[tag], {}, (r) => { runtime = r; }];
    chunks.push(entry);
    const idx = chunks.indexOf(entry);
    if (idx >= 0) chunks.splice(idx, 1);
    if (typeof runtime !== 'function' || typeof runtime.e !== 'function') {
      throw new Error('xct: X webpack runtime unavailable');
    }
    return runtime;
  }

  function makeFrames(homeDoc) {
    const host = document.createElement('div');
    host.hidden = true;
    const frames = Array.from(homeDoc.querySelectorAll(FRAME_SEL));
    if (frames.length !== 4) throw new Error('xct: animation frames missing');
    for (let i = 0; i < frames.length; i++) {
      const source = frames[i];
      const paths = Array.from(source.querySelectorAll('path'));
      if (paths.length < 2) throw new Error('xct: animation paths missing');
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.id = `loading-x-anim-${i}`;
      svg.setAttribute('class', source.getAttribute('class') || '');
      const group = document.createElementNS(SVG_NS, 'g');
      for (const path of paths) {
        const copy = document.createElementNS(SVG_NS, 'path');
        copy.setAttribute('d', path.getAttribute('d') || '');
        group.appendChild(copy);
      }
      svg.appendChild(group);
      host.appendChild(svg);
    }
    return host;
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

  async function build() {
    const chunks = window.webpackChunk_twitter_responsive_web;
    if (!Array.isArray(chunks)) throw new Error('xct: X bundle not ready');
    const runtime = getRuntime(chunks);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let homeHtml;
    try {
      const fetchHome = window.__xamOrigFetch || window.fetch;
      const res = await fetchHome.call(window, 'https://x.com/', { credentials: 'include', signal: controller.signal });
      if (!res.ok) throw new Error(`xct: home fetch ${res.status}`);
      if (res.bodyUsed) homeHtml = await fetchHomeViaXhr();
      else homeHtml = await res.text();
    } catch (e) {
      if (String((e && e.message) || '').includes('body stream')) homeHtml = await fetchHomeViaXhr();
      else throw e;
    } finally {
      clearTimeout(timer);
    }

    const idMatch = homeHtml.match(/["']?(\d+)["']?\s*:\s*["']ondemand\.s["']/);
    if (!idMatch) throw new Error('xct: ondemand.s chunk not found');
    const chunkId = Number(idMatch[1]);
    await runtime.e(chunkId);
    const chunk = chunks.find((entry) => entry[0] && entry[0].includes(chunkId));
    const moduleIds = Object.keys((chunk && chunk[1]) || {});
    if (moduleIds.length !== 1) throw new Error('xct: unsupported transaction module');
    const mod = runtime(moduleIds[0]);
    const initialize = mod && mod.default;
    if (typeof initialize !== 'function') throw new Error('xct: transaction initializer missing');
    const generate = initialize();
    if (typeof generate !== 'function') throw new Error('xct: transaction generator missing');

    const verification = document.querySelector('meta[name="twitter-site-verification"]');
    if (!verification || !verification.getAttribute('content')) {
      throw new Error('xct: site verification meta missing');
    }

    const homeDoc = new DOMParser().parseFromString(homeHtml, 'text/html');
    const host = makeFrames(homeDoc);
    const originals = Array.from(document.querySelectorAll(FRAME_SEL));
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

  async function generateTxId(method, path) {
    const generate = await ensureReady();
    return generate(path, method);
  }

  function reset() {
    buildingPromise = null;
  }

  function warmup() {
    ensureReady().catch(() => {});
  }

  window.__xamXct = { generateTxId, ensureReady, reset, warmup };
})();
