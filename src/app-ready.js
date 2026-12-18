/* X助手 · X 主内容就绪门控
 * 启动页（黑底 X + #placeholder）期间不挂载前台面板，等真正的主栏出现后再显示。
 * 判据对齐参考扩展：占位页不算就绪；primaryColumn / main 出现即就绪；最多等 10 秒兜底。
 * 纯本地 DOM 观察，零额外请求。 */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  G.XAM = G.XAM || {};
  if (G.XAM.appReady) return;

  const startedAt = Date.now();
  const MAX_WAIT = 10000;
  const SELECTOR = '[data-testid="primaryColumn"], main[role="main"], main';
  const callbacks = [];
  let observer = null;
  let fallbackTimer = null;
  let fired = false;

  function isReady() {
    try {
      if (document.getElementById('placeholder')) return false;
      if (document.querySelector(SELECTOR)) return true;
      return Date.now() - startedAt > MAX_WAIT;
    } catch (e) { return true; }
  }

  function flush() {
    if (fired) return;
    fired = true;
    if (observer) { try { observer.disconnect(); } catch (e) {} observer = null; }
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    const list = callbacks.splice(0);
    for (const cb of list) { try { cb(); } catch (e) {} }
  }

  function watch() {
    if (fired || observer) return;
    if (!document.documentElement) { setTimeout(watch, 50); return; }
    try {
      observer = new MutationObserver(() => { if (isReady()) flush(); });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) { observer = null; }
    // 商店版 main.js:3696-3700 appReady：#placeholder 在场永远不算就绪，
    // 10 秒兜底只对无占位页成立。此前兜底无条件 flush，启动页卡住超
    // 10 秒会在黑底 X 上挂面板；改为到点复核，占位页还在就短周期重等，
    // 占位页消失（或主栏出现）才放行。
    const armFallback = () => {
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null;
        if (isReady()) flush();
        else armFallback();
      }, Math.max(0, MAX_WAIT - (Date.now() - startedAt)) || 500);
    };
    armFallback();
  }

  function whenReady(cb) {
    if (typeof cb !== 'function') return;
    if (fired || isReady()) { if (!fired) flush(); cb(); return; }
    callbacks.push(cb);
    watch();
  }

  G.XAM.appReady = { isReady, whenReady, startedAt, maxWait: MAX_WAIT, selector: SELECTOR };
})();
