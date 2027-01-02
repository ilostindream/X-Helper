/* X-Helper · Zero-dependency lazy script loader for MV3 extension pages */
(function (root) {
  'use strict';

  const loaded = new Map();

  function loadScript(relPath) {
    if (loaded.has(relPath)) return loaded.get(relPath);
    const p = new Promise((resolve, reject) => {
      try {
        const s = document.createElement('script');
        s.src = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
          ? chrome.runtime.getURL(relPath)
          : relPath;
        s.async = true;
        s.onload = () => resolve(true);
        s.onerror = () => { loaded.delete(relPath); reject(new Error('LOAD_FAILED:' + relPath)); };
        document.head.appendChild(s);
      } catch (e) {
        loaded.delete(relPath);
        reject(e);
      }
    });
    loaded.set(relPath, p);
    return p;
  }

  function loadModule(relPath) {
    if (loaded.has(relPath)) return loaded.get(relPath);
    const p = new Promise((resolve, reject) => {
      try {
        const url = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL)
          ? chrome.runtime.getURL(relPath) : relPath;
        Promise.resolve(import(url)).then((m) => resolve(m || true), reject);
      } catch (e) { reject(e); }
    });
    loaded.set(relPath, p);
    return p;
  }
  const api = { loadScript, loadModule, isLoaded: (p) => loaded.has(p) };
  root.XAM = root.XAM || {};
  root.XAM.lazyLoader = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
