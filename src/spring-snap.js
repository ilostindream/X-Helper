/* X-Helper zero-dependency damped spring helper for floating 小推 & panels.
 * Exposes window.XAM.SpringSnap (no external dependencies, respects reduced-motion).
 */
(function (root) {
  'use strict';

  var prefersReduced = function () {
    try {
      return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (_) {
      return false;
    }
  };

  function animateValue(opts) {
    var from = Number(opts && opts.from) || 0;
    var to = Number(opts && opts.to) || 0;
    var stiffness = (opts && opts.stiffness) || 290;
    var damping = (opts && opts.damping) || 24;
    var mass = (opts && opts.mass) || 1;
    var onUpdate = opts && opts.onUpdate;
    var onDone = opts && opts.onDone;

    if (prefersReduced() || Math.abs(to - from) < 0.25 || !root.requestAnimationFrame) {
      if (typeof onUpdate === 'function') onUpdate(to);
      if (typeof onDone === 'function') onDone(to);
      return function () {};
    }

    var x = from;
    var v = (opts && opts.velocity) || 0;
    var last = 0;
    var rafId = 0;
    var cancelled = false;

    function step(ts) {
      if (cancelled) return;
      if (!last) last = ts;
      var dt = Math.min((ts - last) / 1000, 0.032);
      last = ts;

      var force = -stiffness * (x - to);
      var damper = -damping * v;
      var a = (force + damper) / mass;
      v += a * dt;
      x += v * dt;

      if (Math.abs(v) < 0.15 && Math.abs(x - to) < 0.35) {
        if (typeof onUpdate === 'function') onUpdate(to);
        if (typeof onDone === 'function') onDone(to);
        return;
      }

      if (typeof onUpdate === 'function') onUpdate(x);
      rafId = root.requestAnimationFrame(step);
    }

    rafId = root.requestAnimationFrame(step);
    return function cancel() {
      cancelled = true;
      if (rafId && root.cancelAnimationFrame) root.cancelAnimationFrame(rafId);
    };
  }

  function snapToEdge(el, opts) {
    if (!el || !el.getBoundingClientRect) return function () {};
    var margin = (opts && typeof opts.margin === 'number') ? opts.margin : 12;
    var rect = el.getBoundingClientRect();
    var vw = root.innerWidth || 1280;
    var vh = root.innerHeight || 720;

    var curLeft = rect.left;
    var curTop = rect.top;
    var targetLeft = (curLeft + rect.width / 2 < vw / 2)
      ? margin
      : Math.max(margin, vw - rect.width - margin);
    var targetTop = Math.min(
      Math.max(margin, curTop),
      Math.max(margin, vh - rect.height - margin)
    );

    el.style.right = 'auto';
    el.style.bottom = 'auto';

    var cancelX = animateValue({
      from: curLeft,
      to: targetLeft,
      stiffness: (opts && opts.stiffness) || 300,
      damping: (opts && opts.damping) || 24,
      velocity: (opts && opts.vx) || 0,
      onUpdate: function (val) { el.style.left = val.toFixed(1) + 'px'; },
      onDone: function () {
        if (opts && typeof opts.onSnap === 'function') {
          opts.onSnap({
            edge: targetLeft === margin ? 'left' : 'right',
            left: Math.round(targetLeft),
            top: Math.round(targetTop)
          });
        }
      }
    });

    var cancelY = animateValue({
      from: curTop,
      to: targetTop,
      stiffness: 320,
      damping: 26,
      onUpdate: function (val) { el.style.top = val.toFixed(1) + 'px'; }
    });

    return function cancelAll() {
      cancelX();
      cancelY();
    };
  }

  var api = {
    animateValue: animateValue,
    snapToEdge: snapToEdge
  };

  root.XAM = root.XAM || {};
  root.XAM.SpringSnap = api;
})(typeof window !== 'undefined' ? window : globalThis);
