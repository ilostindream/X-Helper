/* X助手 · hover-intent 悬停意图（照搬 XGuru 0.1.24 src/content/hover-intent.js，AGPL-3.0）
 * 几何与数值原样：closeDelay 260 / switchDelay 140 / buffer 8 / originPad 6 /
 * towardSlope 0.35；安全走廊多边形（凸包）+ 朝向判定，防鼠标斜移向浮层时误关/误切。
 * 仅命名空间 XP.hoverIntent -> XAM.hoverIntent。 */
(function (root) {
  'use strict';

  const CLOSE_DELAY = 260;
  const SWITCH_DELAY = 140;
  const BUFFER = 8;
  const ORIGIN_PAD = 6;
  const TOWARD_SLOPE = 0.35;

  function cross(o, a, b) {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  function convexHull(points) {
    if (!Array.isArray(points) || points.length < 3) return Array.isArray(points) ? points.slice() : [];
    const pts = points
      .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
      .map((p) => ({ x: p.x, y: p.y }))
      .sort((a, b) => (a.x - b.x) || (a.y - b.y));
    if (pts.length < 3) return pts;
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (lower.length && lower[lower.length - 1].x === p.x && lower[lower.length - 1].y === p.y) continue;
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
        lower.pop();
      }
      lower.push(p);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      if (upper.length && upper[upper.length - 1].x === p.x && upper[upper.length - 1].y === p.y) continue;
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
        upper.pop();
      }
      upper.push(p);
    }
    if (lower.length + upper.length <= 2) return lower;
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  function buildSafePolygon(origin, rect, opts = {}) {
    if (!origin || !rect || !Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return [];
    const buffer = Number.isFinite(opts.buffer) ? opts.buffer : BUFFER;
    const originPad = Number.isFinite(opts.originPad) ? opts.originPad : ORIGIN_PAD;
    const left = rect.left - buffer;
    const right = rect.right + buffer;
    const top = rect.top - buffer;
    const bottom = rect.bottom + buffer;
    const ox = origin.x;
    const oy = origin.y;
    return convexHull([
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
      { x: ox - originPad, y: oy - originPad },
      { x: ox + originPad, y: oy - originPad },
      { x: ox + originPad, y: oy + originPad },
      { x: ox - originPad, y: oy + originPad },
    ]);
  }

  function pointInPolygon(point, polygon) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (!Array.isArray(polygon) || polygon.length < 3) return false;
    let hasPos = false;
    let hasNeg = false;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      const c = cross(a, b, point);
      if (c > 1e-9) hasPos = true;
      else if (c < -1e-9) hasNeg = true;
      if (hasPos && hasNeg) return false;
    }
    return true;
  }

  function distanceToRect(point, rect) {
    if (!point || !rect) return Infinity;
    const cx = Math.max(rect.left, Math.min(rect.right, point.x));
    const cy = Math.max(rect.top, Math.min(rect.bottom, point.y));
    return Math.hypot(point.x - cx, point.y - cy);
  }

  function pointInRect(point, rect) {
    return Boolean(
      point && rect
      && point.x >= rect.left && point.x <= rect.right
      && point.y >= rect.top && point.y <= rect.bottom
    );
  }

  function isMovingToward(prev, curr, rect, side) {
    if (!prev || !curr || !rect) return false;
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (Math.hypot(dx, dy) < 1.5) return false;
    if (side === 'top' || side === 'above') return dy < 0 && Math.abs(dy) >= Math.abs(dx) * TOWARD_SLOPE;
    if (side === 'bottom' || side === 'below') return dy > 0 && Math.abs(dy) >= Math.abs(dx) * TOWARD_SLOPE;
    if (side === 'left') return dx < 0 && Math.abs(dx) >= Math.abs(dy) * TOWARD_SLOPE;
    if (side === 'right') return dx > 0 && Math.abs(dx) >= Math.abs(dy) * TOWARD_SLOPE;
    return distanceToRect(curr, rect) < distanceToRect(prev, rect) - 0.5;
  }

  function getRect(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    const r = el.getBoundingClientRect();
    if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top) || r.width <= 0 || r.height <= 0) return null;
    return r;
  }

  function eventPoint(ev) {
    // 合成事件坐标不进轨迹/走廊（原版 hover-intent.js:115 eventPoint 在
    // shadow 触发面内，咱们 document 捕获+light DOM 调用方须自守；
    // 商店版 main.js:4181 isTrusted 口径，onPointerMove 已守、入口补齐）
    if (!ev || ev.isTrusted === false || !Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return null;
    return { x: ev.clientX, y: ev.clientY };
  }

  function create(options = {}) {
    const closeDelay = Number.isFinite(options.closeDelay) ? options.closeDelay : CLOSE_DELAY;
    const switchDelay = Number.isFinite(options.switchDelay) ? options.switchDelay : SWITCH_DELAY;
    const buffer = Number.isFinite(options.buffer) ? options.buffer : BUFFER;
    const onClose = typeof options.onClose === 'function' ? options.onClose : null;
    const canClose = typeof options.canClose === 'function' ? options.canClose : null;
    const docOption = options.doc;

    let active = null;
    let closeTimer = 0;
    let switchTimer = 0;
    let pendingSwitch = null;
    let corridor = null;
    let trail = [];
    let listeningDoc = null;

    function resolveDoc() {
      if (docOption !== undefined) return docOption;
      return typeof document !== 'undefined' ? document : null;
    }

    function clearCloseTimer() {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = 0;
      }
    }

    function cancelSwitch() {
      if (switchTimer) {
        clearTimeout(switchTimer);
        switchTimer = 0;
      }
      pendingSwitch = null;
    }

    function recordPoint(pt) {
      if (!pt) return;
      trail.push({ x: pt.x, y: pt.y, t: Date.now() });
      if (trail.length > 6) trail.shift();
    }

    function latestPoint(ev) {
      const pt = eventPoint(ev);
      if (pt) return pt;
      return trail.length ? trail[trail.length - 1] : null;
    }

    function getMotionRef(curr) {
      if (!curr || !trail.length) return null;
      const now = Date.now();
      for (let i = trail.length - 1; i >= 0; i--) {
        const p = trail[i];
        if (now - p.t > 140) break;
        if (Math.hypot(curr.x - p.x, curr.y - p.y) >= 5) return p;
      }
      const oldest = trail[0];
      return now - oldest.t <= 140 ? oldest : null;
    }

    function scheduleClose(delay) {
      clearCloseTimer();
      const ms = Number.isFinite(delay) ? delay : closeDelay;
      closeTimer = setTimeout(() => {
        closeTimer = 0;
        if (!canClose || canClose()) {
          detach();
          if (onClose) onClose();
        }
      }, ms);
    }

    function onPointerMove(ev) {
      if (ev && ev.isTrusted === false) return; // 合成 pointermove 不伪造安全走廊/切换意图（原版 shadow 触发面页面够不着，咱们 document 捕获须自守；商店版 main.js:4181 isTrusted 口径）
      const curr = eventPoint(ev);
      if (!curr) return;
      recordPoint(curr);

      if (corridor) {
        if (pointInRect(curr, corridor.rect)) {
          clearCloseTimer();
          corridor = null;
        } else if (pointInPolygon(curr, corridor.polygon)) {
          const dist = distanceToRect(curr, corridor.rect);
          if (dist <= corridor.lastDist + 2) {
            corridor.lastDist = Math.min(corridor.lastDist, dist);
            scheduleClose(closeDelay);
          }
        } else {
          corridor = null;
          scheduleClose(Math.min(closeDelay, 140));
        }
      }

      if (pendingSwitch && active) {
        const distFromStart = Math.hypot(curr.x - pendingSwitch.start.x, curr.y - pendingSwitch.start.y);
        if (distFromStart >= 6) {
          const rect = getRect(active.popup);
          if (!rect || !isMovingToward(pendingSwitch.start, curr, rect, active.side)) {
            const fn = pendingSwitch.fn;
            cancelSwitch();
            fn();
          }
        }
      }
    }

    function ensureListening() {
      const d = resolveDoc();
      if (!d || typeof d.addEventListener !== 'function') return;
      if (listeningDoc === d) return;
      if (listeningDoc && typeof listeningDoc.removeEventListener === 'function') {
        listeningDoc.removeEventListener('pointermove', onPointerMove, true);
      }
      d.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
      listeningDoc = d;
    }

    function stopListening() {
      if (listeningDoc && typeof listeningDoc.removeEventListener === 'function') {
        listeningDoc.removeEventListener('pointermove', onPointerMove, true);
      }
      listeningDoc = null;
    }

    function attach(trigger, popup, meta = {}) {
      clearCloseTimer();
      cancelSwitch();
      corridor = null;
      active = {
        trigger: trigger || null,
        popup: popup || null,
        side: meta && meta.side ? meta.side : null,
      };
      ensureListening();
    }

    function enterTrigger() {
      clearCloseTimer();
      corridor = null;
    }

    function enterPopup() {
      clearCloseTimer();
      cancelSwitch();
      corridor = null;
    }

    function leaveTrigger(ev) {
      if (ev && ev.isTrusted === false) return; // 合成 mouseleave 不排关浮层（同 content/tip 调用方口径，入口自守防漏守调用方）
      clearCloseTimer();
      const pt = latestPoint(ev);
      if (ev && eventPoint(ev)) recordPoint(pt);
      const rect = active ? getRect(active.popup) : null;
      if (rect && pt) {
        corridor = {
          polygon: buildSafePolygon(pt, rect, { buffer }),
          rect,
          lastDist: distanceToRect(pt, rect),
          side: active.side,
        };
      } else {
        corridor = null;
      }
      scheduleClose(closeDelay);
    }

    function leavePopup(ev) {
      if (ev && ev.isTrusted === false) return; // 合成 mouseleave 不排关浮层（同 leaveTrigger）
      if (ev && eventPoint(ev)) recordPoint(eventPoint(ev));
      corridor = null;
      scheduleClose(closeDelay);
    }

    function shouldDeferSwitch(ev) {
      if (ev && ev.isTrusted === false) return false; // 合成 mouseover 不延迟切换（坐标不可信，不拿旧轨迹凑判定）
      if (!active || !active.popup) return false;
      const rect = getRect(active.popup);
      if (!rect) return false;
      const curr = latestPoint(ev);
      if (!curr) return false;
      if (ev && eventPoint(ev)) recordPoint(curr);
      const ref = getMotionRef(curr);
      if (!ref) return false;
      const poly = buildSafePolygon(ref, rect, { buffer });
      return pointInPolygon(curr, poly) && isMovingToward(ref, curr, rect, active.side);
    }

    function deferSwitch(fn, opts = {}) {
      cancelSwitch();
      if (typeof fn !== 'function') return;
      const start = latestPoint(opts.ev) || { x: 0, y: 0 };
      pendingSwitch = { fn, trigger: opts.trigger || null, start };
      switchTimer = setTimeout(() => {
        const next = pendingSwitch;
        cancelSwitch();
        if (next) next.fn();
      }, switchDelay);
    }

    function detach() {
      clearCloseTimer();
      cancelSwitch();
      corridor = null;
      active = null;
      trail = [];
      stopListening();
    }

    return {
      attach,
      enterTrigger,
      enterPopup,
      leaveTrigger,
      leavePopup,
      scheduleClose,
      shouldDeferSwitch,
      deferSwitch,
      cancelSwitch,
      detach,
    };
  }

  const api = {
    CLOSE_DELAY,
    SWITCH_DELAY,
    BUFFER,
    ORIGIN_PAD,
    TOWARD_SLOPE,
    convexHull,
    buildSafePolygon,
    pointInPolygon,
    distanceToRect,
    isMovingToward,
    create,
  };

  root.XAM = root.XAM || {};
  root.XAM.hoverIntent = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
