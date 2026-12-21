/* 对齐 XGuru 0.1.30 src/store/loading-dance/page.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// X can replace the list spinner while loading the header, tabs and feed.
// The column owns one animation for the entire load, independent of those nodes.
(() => {
  'use strict';

  if (typeof document === 'undefined') return;

  const COLUMN = '[data-testid="primaryColumn"]';
  const READY = 'article, [role="article"], [role="listitem"], [data-testid="cellInnerDiv"], [data-testid="UserCell"]';
  const SHOW_MS = 140;
  const GAP_MS = 100;
  const HEADER_WAIT_MS = 1500;
  const LAYOUT_TOLERANCE = 4;
  let active;

  function start(column) {
    const stage = document.createElement('div');
    stage.className = 'xam-page-loader';
    stage.setAttribute('aria-hidden', 'true');
    stage.appendChild(document.createElement('div'));
    stage.appendChild(document.createElement('span'));

    let anchor;
    let slot;
    let frame;
    let hideTimer;
    let showTimer = setTimeout(() => {
      showTimer = null;
      refresh();
    }, SHOW_MS);
    // A slow or missing optional header must not suppress the feed indefinitely.
    let headerTimer = setTimeout(() => {
      headerTimer = null;
      refresh();
    }, HEADER_WAIT_MS);

    function stop() {
      clearTimeout(showTimer);
      clearTimeout(headerTimer);
      clearTimeout(hideTimer);
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      stage.remove();
      active = null;
    }

    function schedule() {
      if (!column.isConnected || column.querySelector(READY)) return stop();
      if (!frame && !showTimer) frame = requestAnimationFrame(refresh);
    }

    function watchSlot(next) {
      if (slot === next) return;
      slot = next;
      resize.disconnect();
      resize.observe(column);
      // The actual feed may be nested below a profile bio or wrapped in a
      // region. Observe the preceding header, tabs and composer at each level.
      for (let node = slot; node && node !== column; node = node.parentElement) {
        for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling) {
          resize.observe(prev);
        }
      }
    }

    function refresh() {
      frame = null;
      if (!column.isConnected || column.querySelector(READY)) return stop();
      // Keep the native spinner eligibility rules in the stylesheet. On Explore
      // and profiles the last eligible spinner is the feed, even if the header
      // fires its animationstart last or is removed first.
      const bars = [...column.querySelectorAll('[role="progressbar"]')].filter(bar =>
        !bar.hasAttribute('aria-valuenow') && getComputedStyle(bar).animationName === 'xam-page-load' &&
        bar.getClientRects().length);
      const tabs = column.querySelector('[role="tablist"]');
      const bottom = tabs?.getBoundingClientRect().bottom;
      const feed = bars.at(-1)?.parentElement;
      const top = feed?.getBoundingClientRect().top;
      // The remaining spinner can belong to the bio above the tabs.
      if (!feed || (bottom != null && top < bottom - LAYOUT_TOLERANCE)) {
        if (!hideTimer) hideTimer = setTimeout(stop, GAP_MS);
        return;
      }
      clearTimeout(hideTimer);
      hideTimer = null;
      watchSlot(feed);
      const search = !tabs && column.querySelector('[role="search"]');
      const awaitingTabs = !tabs && (search || column.querySelector('[data-testid="UserName"]'));
      if (headerTimer && (bars.length > 1 || awaitingTabs)) return;
      clearTimeout(headerTimer);
      headerTimer = null;

      let offset = Math.max(0, top - column.getBoundingClientRect().top);
      // Explore mounts its second toolbar after the search row. If it is still
      // pending at the deadline, reserve one matching row before the first paint.
      if (search) {
        const toolbar = search.closest(COLUMN + ' > div > div');
        offset += Math.min(offset, toolbar?.getBoundingClientRect().height ?? offset);
      }
      // Ignore small layout shifts as the composer finishes mounting.
      if (anchor == null || Math.abs(offset - anchor) > LAYOUT_TOLERANCE) {
        anchor = offset;
        stage.style.setProperty('--xam-feed-top', anchor + 'px');
      }
      if (!stage.isConnected) column.appendChild(stage);
    }

    const resize = new ResizeObserver(schedule);
    resize.observe(column);
    const observer = new MutationObserver(schedule);
    observer.observe(column, { childList: true, subtree: true, attributeFilter: ['role', 'aria-valuenow'] });
    return { column, schedule, stop };
  }

  document.addEventListener('animationstart', event => {
    if (event.animationName !== 'xam-page-load') return;
    const column = event.target.closest(COLUMN);
    if (!column?.isConnected || column.querySelector(READY)) return;
    if (active?.column === column) return active.schedule();
    active?.stop();
    active = start(column);
  }, true);
})();
