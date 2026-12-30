/* 批量回复飞行动画（AGPL-3.0，作者 上游作者/超级峰）
 * 两段编排：审查打开时领飞入场，批量发送时逐条跟随落点；命名空间 XAM。
 * Review and batch reply animations. No animation gates a send. */
(function (root) {
  'use strict';

  const FLIGHT_MS = 936; // 原520放慢约1.8倍（Stone 定扫帚飞行放慢，缓动 ease-in-out 不变）
  const STEP_MS = 155, TURN_MS = 270;
  const crossingTime = (from, to) => Math.abs(from.x - to.x) * .34;

  // Measure the rendered grid, not the viewport breakpoints. Only the flight changes order.
  function revealRoute(cards) {
    const rows = new Map();
    for (const card of cards) {
      const top = card.offsetTop;
      if (!rows.has(top)) rows.set(top, []);
      rows.get(top).push({
        card, x: card.offsetLeft + card.offsetWidth / 2,
        y: top + Math.min(76, card.offsetHeight * .3),
      });
    }
    const route = [];
    const launch = 240, limit = 1800;
    let direction = 1, at = launch;
    for (const row of rows.values()) {
      row.sort((a, b) => direction * (a.x - b.x));
      // A short final row needs a longer turn across the unoccupied columns.
      const prev = route.at(-1);
      if (prev) at += TURN_MS - STEP_MS + crossingTime(prev, row[0]);
      for (const point of row) {
        route.push({ ...point, direction, at });
        at += STEP_MS;
      }
      direction *= -1;
    }
    const last = route.at(-1);
    if (last && last.at > limit) {
      const pace = (limit - launch) / (last.at - launch);
      for (const point of route) point.at = Math.round(launch + (point.at - launch) * pace);
    }
    return route;
  }

  // The 3 × 2 sheet reads right profile, right ¾, front / bow, left ¾, left profile.
  const RIGHT = 0, RIGHT_BANK = 1, FRONT = 2, BOW = 3, LEFT_BANK = 4, LEFT = 5;

  function addTurn(prev, next, vertical, frame, pose) {
    // The duration cap can compress long routes. Reserve the same fraction of
    // this leg for crossing any empty columns after completing the U-turn.
    const crossing = crossingTime(prev, next);
    const turn = (next.at - prev.at) * TURN_MS / (TURN_MS + crossing);
    const radius = vertical ? 15 : prev.card.offsetWidth * .36;
    for (let k = 1; k < 8; k++) {
      const t = k / 8, bank = Math.sin(Math.PI * t), heading = Math.cos(Math.PI * t);
      const y = prev.y + (next.y - prev.y) * (1 - heading) / 2;
      frame(prev.at + turn * t, prev.x + prev.direction * radius * bank, y,
        prev.direction * (7 * heading + 14 * bank), 1 + .08 * bank);
    }
    if (crossing) frame(prev.at + turn, prev.x, next.y, 5 * next.direction);
    if (vertical) return;
    pose(prev.at + turn * .10, prev.direction > 0 ? RIGHT_BANK : LEFT_BANK);
    pose(prev.at + turn * .28, FRONT);
    pose(prev.at + turn * .44, BOW);
    pose(prev.at + turn * .66, next.direction > 0 ? RIGHT_BANK : LEFT_BANK);
    pose(prev.at + turn * .86, next.direction > 0 ? RIGHT : LEFT);
  }

  // The face banks only a little, but the ribbon follows the tangent of the path.
  function flightFrames(points, trail = false) {
    let heading = 0;
    return points.map(({ offset, x, y, tilt, scale, opacity }, i) => {
      if (trail) {
        const a = points[i - 1] || points[i], b = points[i + 1] || points[i];
        const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
        // Keep the shortest arc when the heading crosses ±180° on a leftward pass.
        heading = angle + 360 * Math.round((heading - angle) / 360);
      }
      return {
        offset, opacity,
        transform: `translate(${x}px,${y}px) rotate(${trail ? heading : tilt}deg) scale(${scale})`,
      };
    });
  }

  function revealFrames(route, head) {
    const last = route.at(-1);
    const duration = last.at + 210;
    const vertical = route.length > 1 && route.every(p => p.x === last.x);
    const points = [], poses = [];
    function pose(time, cell) {
      poses.push({
        offset: time / duration, easing: 'step-end',
        transform: `translate(${-(cell % 3) * 100 / 3}%, ${cell < 3 ? 0 : -50}%)`,
      });
    }
    function frame(time, x, y, tilt, scale = 1, opacity = 1) {
      points.push({ offset: time / duration, x, y, tilt, scale, opacity });
    }
    frame(0, head.offsetLeft + head.offsetWidth / 2, head.offsetTop + head.offsetHeight / 2, 0, .46);
    pose(0, FRONT);
    if (vertical) pose(100, BOW);
    else {
      pose(70, RIGHT_BANK);
      pose(190, RIGHT);
    }
    for (const [i, p] of route.entries()) {
      const prev = route[i - 1];
      if (prev && prev.direction !== p.direction) {
        addTurn(prev, p, vertical, frame, pose);
      } else if (prev) {
        for (const t of [.25, .5, .75]) {
          const arc = 4 * t * (1 - t);
          frame(prev.at + (p.at - prev.at) * t, prev.x + (p.x - prev.x) * t,
            p.y - 19 * arc, (5 + 7 * arc) * p.direction, 1 + .06 * arc);
        }
      }
      frame(p.at, p.x, p.y, 5 * p.direction);
    }
    pose(duration, vertical ? BOW : last.direction > 0 ? RIGHT : LEFT);
    if (vertical) frame(duration, last.x, last.y + 55, 0, .2, 0);
    else frame(duration, last.x + last.direction * last.card.offsetWidth * .37, last.y - 42, 18 * last.direction, .2, 0);
    return { frames: flightFrames(points), trail: flightFrames(points, true), poses, duration };
  }

  function reveal(wrap, onStop) {
    const grid = wrap.querySelector('.rg-cards');
    const head = wrap.querySelector('.rg-head-mascot .work-spirit');
    if (!grid || !head?.querySelector('img')?.animate || root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const list = grid.closest('.rg-list');
    const route = revealRoute(grid.querySelectorAll('[data-rg-card]'));
    if (!route.length || !list.clientHeight || list.scrollTop) return;

    // The modal itself scales in. Use its local layout coordinates for the entire flight.
    const { frames, trail, poses, duration } = revealFrames(route, head);
    const layer = document.createElement('div');
    layer.className = 'rg-flight rg-reveal';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.height = (list.offsetTop + list.clientHeight) + 'px';
    const actor = document.createElement('div');
    actor.className = 'rg-flight-actor';
    actor.appendChild(head.cloneNode(true));
    layer.appendChild(actor);
    grid.closest('.rg-modal').appendChild(layer);

    const listeners = new AbortController();
    function stop() {
      if (listeners.signal.aborted) return;
      listeners.abort();
      layer.remove();
      grid.classList.remove('is-revealing');
      for (const { card } of route) {
        card.style.removeProperty('--rg-delay');
        card.style.removeProperty('--rg-direction');
      }
      onStop();
    }
    const options = { capture: true, signal: listeners.signal };
    // 合成 pointerdown/focusin/scroll/resize/keydown 不停飞行动画（原版
    // rgShadow 内页面够不着，咱们 light DOM 自守；onfinish 内部 stop 不受影响）
    const stopOnUser = (ev) => { if (!ev || ev.isTrusted !== false) stop(); };
    for (const event of ['pointerdown', 'focusin', 'scroll']) wrap.addEventListener(event, stopOnUser, options);
    root.addEventListener('resize', stopOnUser, options);
    root.addEventListener('keydown', stopOnUser, options);

    // A short trail follows the exact same curve and clock as the spirit.
    actor.animate(frames, { duration, fill: 'both' });
    actor.querySelector('img').animate(poses, { duration, fill: 'both' });
    let tail;
    for (const [i, drift] of [3, -8, 10, -3, -11, 6, 1].entries()) {
      const star = document.createElement('i');
      star.className = 'rg-stardust';
      star.style.setProperty('--size', (14 - i * 1.45) + 'px');
      star.style.setProperty('--drift', drift + 'px');
      layer.appendChild(star);
      tail = star.animate(trail, { duration, delay: 34 + i * 16 });
    }
    tail.onfinish = tail.oncancel = stop;
    for (const { card, at, direction } of route) {
      card.style.setProperty('--rg-delay', (at - 80) + 'ms');
      card.style.setProperty('--rg-direction', direction);
    }
    grid.classList.add('is-revealing');
    return stop;
  }

  function followBatch(queue, show) {
    let current, phase, timer, landing = false;

    function paint(item, stage) {
      current = item;
      phase = stage;
      show(item, stage);
    }

    function stop() {
      clearTimeout(timer);
      if (phase !== 'hide') paint(null, 'hide');
    }

    function depart(state, next) {
      if (next && state.sending) {
        paint(next, 'waiting');
      } else if (state.finished && queue.every(item => item.sendStatus === 'sent')) {
        paint(null, 'done');
        timer = setTimeout(stop, 3400);
      } else stop();
    }

    function sync(state) {
      if (phase === 'hide') return;
      if (!state.modalOpen || state.stopRequested || state.loading ||
          (!state.sending && (!state.finished || state.pendingCount || state.noticeKind === 'err'))) {
        stop();
        return;
      }
      const active = queue.find(item => item.sendStatus === 'sending');
      if (active && (active !== current || phase !== 'sending')) {
        clearTimeout(timer);
        landing = active !== current;
        paint(active, 'sending');
        // Even an immediate receipt should pop at the destination, never in midair.
        if (landing) timer = setTimeout(() => {
          landing = false;
          sync(state);
        }, FLIGHT_MS + 140);
        return;
      }
      if (landing || phase !== 'sending' || active) return;
      const next = queue[queue.indexOf(current) + 1];
      paint(current, current.sendStatus === 'sent' ? 'sent' : 'error');
      timer = setTimeout(() => depart(state, next), 800);
    }
    return { sync, stop };
  }

  function center(rect) {
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  // Translate relative to the landing point so that a resize also moves the destination.
  function fly(layer, actor, from, to, scale) {
    if (!actor.animate || root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dx = from.x - to.x, dy = from.y - to.y;
    const lift = Math.min(108, 54 + Math.hypot(dx, dy) * .15, Math.min(from.y, to.y) - 20);
    const point = t => `translate(${dx * (1 - t)}px,${dy * (1 - t) - 4 * lift * t * (1 - t)}px)`;
    const angle = dx > 0 ? -12 : 12;
    actor.animate([
      { transform: point(0) + ` scale(${scale})` },
      { transform: point(.22) + ` rotate(${angle * .8}deg)`, offset: .22 },
      { transform: point(.48) + ` rotate(${angle}deg) scale(1.14)`, offset: .48 },
      { transform: point(.73) + ' scale(1.06)', offset: .73 },
      { transform: point(.88) + ` rotate(${-angle * .5}deg) scale(.96,1.06)`, offset: .88 },
      { transform: 'none' },
    ], { duration: FLIGHT_MS, easing: 'ease-in-out' });
    const count = Math.min(16, Math.max(7, Math.ceil(Math.hypot(dx, dy) / 68)));
    for (let i = 1; i <= count; i++) {
      const star = document.createElement('i');
      star.className = 'hs-fly-spark';
      star.style.background = ['#0dd5ae', '#ffb318', '#54bcff'][i % 3];
      star.style.left = (to.x - 6) + 'px';
      star.style.top = (to.y - 6 + (i % 2 ? 7 : -7)) + 'px';
      layer.appendChild(star);
      const t = i / (count + 1);
      const pos = point(t);
      const glint = star.animate([
        { transform: pos + ' scale(.3)', opacity: 0 },
        { transform: pos + ' scale(1.2)', opacity: 1, offset: .28 },
        { transform: pos + ' translateY(14px) rotate(70deg) scale(0)', opacity: 0 },
      ], { delay: FLIGHT_MS * (.11 + .75 * t), duration: 360, fill: 'both' });
      glint.onfinish = () => star.remove();
    }
  }

  // The overlay shell survives card HTML replacement. Keep one actor on that shell.
  function mount(wrap, queue, html, onStop) {
    const backdrop = wrap.querySelector('.rg-backdrop');
    const layer = document.createElement('div');
    layer.className = 'rg-flight';
    layer.innerHTML = html;
    const actor = layer.firstElementChild;
    let target = null, card = null;

    function position(reveal = false) {
      if (!target) return;
      if (!card?.isConnected) {
        card = Array.from(wrap.querySelectorAll('[data-rg-card]')).find(el => el.dataset.rgCard === String(target.id));
      }
      if (!card) {
        actor.hidden = true;
        return;
      }
      if (card.dataset.flight !== layer.dataset.phase) card.dataset.flight = layer.dataset.phase;
      const list = card.closest('.rg-list');
      const foot = card.querySelector('.rg-card-foot');
      const bounds = list.getBoundingClientRect();
      let dest = foot.getBoundingClientRect();
      if (reveal && (dest.bottom + 10 > bounds.bottom || dest.top - 10 < bounds.top)) {
        list.scrollTop += center(dest).y - center(bounds).y;
        dest = foot.getBoundingClientRect();
      }
      const y = center(dest).y;
      actor.hidden = y - 24 < bounds.top || y + 24 > bounds.bottom;
      actor.style.left = (dest.right - 30) + 'px';
      actor.style.top = y + 'px';
    }

    let posRaf = 0;
    const onScroll = (ev) => {
      if ((ev && ev.isTrusted === false) || posRaf) return; // 合成 scroll 不移飞行 actor
      const run = () => { posRaf = 0; position(); };
      if (typeof requestAnimationFrame === 'function') posRaf = requestAnimationFrame(run); else run();
    };
    const onResize = (ev) => { if (!ev || ev.isTrusted !== false) position(true); }; // 合成 resize 同上

    function unmount() {
      if (card) delete card.dataset.flight;
      target = card = null;
      layer.remove();
      wrap.removeEventListener('scroll', onScroll, true);
      root.removeEventListener('resize', onResize);
      onStop();
    }

    function show(item, phase) {
      if (phase === 'hide') return unmount();
      const moved = target !== item;
      const origin = actor.isConnected && !actor.hidden ? actor : wrap.querySelector('.rg-head-mascot');
      const start = origin?.getBoundingClientRect();
      if (moved && card) delete card.dataset.flight;
      target = item;
      if (moved) card = null;
      if (!layer.isConnected) {
        backdrop.appendChild(layer);
        wrap.addEventListener('scroll', onScroll, { capture: true, passive: true });
        root.addEventListener('resize', onResize);
      }
      layer.dataset.phase = phase;
      if (item) position(moved);
      else {
        actor.hidden = false;
        actor.style.left = actor.style.top = '50%';
      }
      if (!moved || !start?.width || actor.hidden) return;
      const end = actor.getBoundingClientRect();
      if (end.width) fly(layer, actor, center(start), center(end), start.width / end.width);
    }
    const run = followBatch(queue, show);
    return {
      sync(state) {
        run.sync(state);
        if (target && !card?.isConnected) position();
      },
      stop: run.stop,
    };
  }

  const api = { followBatch, mount, reveal, revealRoute, revealFrames };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.replyFlight = api; }
})(globalThis);
