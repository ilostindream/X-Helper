/* 商店版 src/content/analytics-range.js 移植（命名空间 XAM，逻辑原样）。 */
// X 的日期选择器只改变页面状态；只操作概览按钮明确关联的日历。
(function (root) {
  'use strict';

  function dateLabels(day, locale) {
    const date = new Date(day);
    const format = opts => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...opts }).format(date);
    return {
      full: format({ dateStyle: 'full' }),
      padded: format({ year: 'numeric', month: '2-digit', day: '2-digit' }),
      short: format({ year: 'numeric', month: 'numeric', day: 'numeric' }),
    };
  }

  async function selectRange(doc, range, active) {
    const locale = doc.documentElement.lang || 'en';
    const start = dateLabels(range.from, locale);
    const end = dateLabels(range.to, locale);
    const deadline = Date.now() + 18000;
    let stage = 'open';
    function recordFailure(reason) {
      if (active()) root.XAM?.log?.recordLocal?.('warn', 'analytics.range_failed', {
        stage, reason, kind: range.kind, which: range.which,
      });
    }
    function fail(reason) {
      recordFailure(reason);
      throw new Error(reason);
    }
    const check = () => {
      if (!active()) throw new Error('Range selection stopped');
      if (Date.now() >= deadline) fail('Range selection stopped');
    };
    async function wait(read, limit = 2500, optional = false) {
      const until = Date.now() + limit;
      while (Date.now() < until) {
        check();
        const value = read();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!optional) fail('Calendar unavailable');
    }
    const trigger = () => doc.querySelector('main button[aria-label="Select date range"]');
    const wantVerified = range.kind === 'verified' ? true : range.kind === 'total' ? false : null;
    const isPressedToggle = el => {
      if (!el || el === trigger()) return false;
      const pressed = el.getAttribute?.('aria-pressed');
      return pressed === 'true' || pressed === 'false';
    };
    const verifiedButton = () => {
      const direct = doc.querySelector('main button[aria-label="Verified only"][aria-pressed]');
      if (isPressedToggle(direct)) return direct;
      const dateTrigger = trigger();
      const bar = dateTrigger?.parentElement?.parentElement || dateTrigger?.parentElement;
      const buttons = [...(bar?.querySelectorAll?.('button[aria-pressed]') || [])];
      const fallback = buttons.find(el => isPressedToggle(el) && el.querySelector?.('[data-icon="icon-verified-premium"]'));
      return fallback || null;
    };
    const verifiedMatches = () => {
      if (wantVerified === null) return true;
      const btn = verifiedButton();
      if (wantVerified === true) return btn?.getAttribute('aria-pressed') === 'true';
      return !btn || btn.getAttribute('aria-pressed') === 'false';
    };
    async function syncVerified() {
      if (wantVerified === null) return;
      stage = 'verified';
      const btn = await wait(verifiedButton, 2500, true);
      if (!btn) {
        if (wantVerified === true) fail('Verified toggle unavailable');
        return;
      }
      if (btn.getAttribute('aria-pressed') === String(wantVerified)) return;
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') fail('Verified toggle unavailable');
      btn.click();
      await wait(() => verifiedButton()?.getAttribute('aria-pressed') === String(wantVerified), 2500, true);
      if (!verifiedMatches()) fail('Verified toggle unchanged');
    }
    const matches = () => {
      const label = trigger()?.textContent.trim();
      return label === start.short + ' – ' + end.short || (range.from === range.to && [start.short, start.padded].includes(label));
    };
    const button = await wait(() => trigger()?.getAttribute('aria-expanded') === 'false' && trigger(), 12000);
    if (!matches()) {
      button.click();
      try {
        const dialog = await wait(() => {
          const el = doc.getElementById(trigger()?.getAttribute('aria-controls'));
          return el?.matches('[role="dialog"]') && el.querySelector('[role="grid"]') && el;
        });
        const fields = () => dialog.querySelectorAll('button[aria-pressed]');
        // 翻月动画会短暂保留上一个月的网格。
        const grid = '[role="grid"]:not([aria-hidden="true"]):not([inert])';
        const days = () => [...dialog.querySelectorAll(grid + ' [role="gridcell"] button[aria-label]:not(:disabled)')];
        const selected = day => day.closest('[role="gridcell"]').getAttribute('aria-selected') === 'true';
        const monthButton = () => dialog.querySelector('button[aria-haspopup="menu"]');
        const monthName = () => monthButton()?.getAttribute('aria-label');
        const monthFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' });

        async function jumpYear(year) {
          const button = monthButton();
          if (button?.getAttribute('aria-expanded') !== 'false') return;
          const before = monthName();
          button.click();
          // 年份菜单在弹窗外，只能使用当前年月按钮明确关联的菜单。
          const menu = await wait(() => {
            const el = doc.getElementById(monthButton()?.getAttribute('aria-controls'));
            return el?.matches('[role="menu"]') && el;
          }, 800, true);
          check();
          const item = [...(menu?.querySelectorAll('[role="menuitemradio"]') || [])]
            .find(el => el.textContent.trim() === String(year) && el.getAttribute('aria-disabled') !== 'true');
          if (item) item.click();
          else if (monthButton()?.getAttribute('aria-expanded') === 'true') monthButton().click();
          await wait(() => monthButton()?.getAttribute('aria-expanded') === 'false');
          if (item) await wait(() => monthName() !== before && days().length, 800, true);
        }

        async function goToMonth(day) {
          const wanted = new Date(day);
          const year = wanted.getUTCFullYear(), month = wanted.getUTCMonth();
          const labelAt = offset => monthFormat.format(Date.UTC(year, month + offset, 1));
          // 1Y 会让日历停在一年前。按本地化的完整年月找偏移，不解析显示文字。
          function monthOffset() {
            const current = monthName();
            for (let offset = -12; offset <= 12; offset++) {
              if (labelAt(offset) === current) return offset;
            }
            fail('Unknown calendar month');
          }
          let offset = monthOffset();
          // 仅在跨年能减少翻页时使用快捷菜单。菜单不可用时仍可逐月到达。
          if (Math.abs(offset) > 6 && (month + offset < 0 || month + offset >= 12)) {
            await jumpYear(year);
            offset = monthOffset();
          }
          while (offset) {
            check();
            const arrow = dialog.querySelector(offset < 0 ? 'button[aria-label="Next month"]' : 'button[aria-label="Previous month"]');
            if (!arrow || arrow.disabled || arrow.getAttribute('aria-disabled') === 'true') fail('Month unavailable');
            offset -= Math.sign(offset);
            const expected = labelAt(offset);
            arrow.click();
            await wait(() => monthName() === expected && days().length);
          }
        }

        async function choose(index, label) {
          check();
          stage = index ? 'end' : 'start';
          if (fields().length !== 2 || !dialog.isConnected) fail('Unexpected calendar');
          if (fields()[index].getAttribute('aria-pressed') !== 'true') fields()[index].click();
          await wait(() => fields()[index]?.getAttribute('aria-pressed') === 'true');
          await goToMonth(index ? range.to : range.from);
          check();
          const target = days().find(day => day.getAttribute('aria-label') === label.full);
          if (!target) fail('Date unavailable');
          target.click();
          await wait(() => matches() || (selected(target) && fields()[1]?.getAttribute('aria-pressed') === 'true'), 5000);
        }
        await choose(0, start);
        if (!matches()) await choose(1, end);
        stage = 'verify';
        await wait(matches, 5000);
      } finally {
        if (active() && trigger()?.getAttribute('aria-expanded') === 'true') trigger().click();
      }
      await wait(() => trigger()?.getAttribute('aria-expanded') === 'false');
    }
    await syncVerified();
    const dateOk = matches();
    const verifiedOk = verifiedMatches();
    if (!dateOk) recordFailure('Range reset on close');
    else if (!verifiedOk) {
      stage = 'verified';
      recordFailure('Verified toggle unchanged');
    }
    return dateOk && verifiedOk;
  }

  const api = { selectRange, dateLabels };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.analyticsRange = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this);
