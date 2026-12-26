/* 商店版 src/content/analytics-range.js 移植（命名空间 XAM）。
 * 第三十六轮 C 深挖偏离原版（探针实证见 tests/test_r36c_analytics_range.js）：
 * 标签认 padded/medium/long+NBSP/连字符变体、隐藏副本不抢先、日历已开短等后
 * 关掉重走、选中判定按标签回读新网格（原读脱离 DOM 的旧节点白等 5s）、月份
 * 偏移 ±120 且容忍附加文案/年份菜单「2026年」、蓝V切换重置日期时重选一轮、
 * aria-expanded 被移除也算关、畸形 lang/区间诚实失败、aria-disabled 快速失败。 */
// X 的日期选择器只改变页面状态；只操作概览按钮明确关联的日历。
(function (root) {
  'use strict';

  function safeLocale(locale) {
    try { return new Intl.DateTimeFormat(locale || 'en').resolvedOptions().locale; }
    catch (_) { return 'en'; }
  }

  function dateLabels(day, locale) {
    const date = new Date(day);
    const loc = safeLocale(locale);
    const format = opts => new Intl.DateTimeFormat(loc, { timeZone: 'UTC', ...opts }).format(date);
    return {
      full: format({ dateStyle: 'full' }),
      long: format({ dateStyle: 'long' }),
      medium: format({ dateStyle: 'medium' }),
      padded: format({ year: 'numeric', month: '2-digit', day: '2-digit' }),
      short: format({ year: 'numeric', month: 'numeric', day: 'numeric' }),
    };
  }

  const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) &&
    new Date(day).toISOString().startsWith(day);
  // 标签空白（NBSP/换行）与分隔符（- – —）变体归一后比对。
  const normalizeLabel = text => String(text || '').replace(/\s+/g, ' ')
    .replace(/\s[-–—]\s/g, ' – ').trim();

  async function selectRange(doc, range, active) {
    range = range || {};
    const locale = safeLocale(doc.documentElement.lang || 'en');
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
    if (!validDay(range.from) || !validDay(range.to) || range.from > range.to) fail('Invalid range');
    const start = dateLabels(range.from, locale);
    const end = dateLabels(range.to, locale);
    const check = () => {
      if (!active()) throw new Error('Range selection stopped');
      if (Date.now() >= deadline) fail('Range selection stopped');
    };
    async function wait(read, limit = 2500, optional = false) {
      const until = Date.now() + limit;
      while (Date.now() < until) {
        check();
        let value;
        try { value = read(); } catch (_) { value = null; } // 重渲染瞬间读失败重试
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (!optional) fail('Calendar unavailable');
    }
    // 隐藏副本不抢先，全隐藏才回退第一个。
    const pickVisible = els => els.find(el => !el.getClientRects || el.getClientRects().length) || els[0] || null;
    const trigger = () => pickVisible([...doc.querySelectorAll('main button[aria-label="Select date range"]')]);
    const wantVerified = range.kind === 'verified' ? true : range.kind === 'total' ? false : null;
    const isPressedToggle = el => {
      if (!el || el === trigger()) return false;
      const pressed = el.getAttribute?.('aria-pressed');
      return pressed === 'true' || pressed === 'false';
    };
    const verifiedButton = () => {
      const direct = pickVisible([...doc.querySelectorAll('main button[aria-label="Verified only"][aria-pressed]')]
        .filter(isPressedToggle));
      if (direct) return direct;
      const dateTrigger = trigger();
      const bar = dateTrigger?.parentElement?.parentElement || dateTrigger?.parentElement;
      const buttons = [...(bar?.querySelectorAll?.('button[aria-pressed]') || [])];
      const fallback = buttons.filter(el => isPressedToggle(el) && el.querySelector?.('[data-icon="icon-verified-premium"]'));
      return pickVisible(fallback);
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
      let btn = await wait(verifiedButton, 2500, true);
      if (!btn) {
        if (wantVerified === true) fail('Verified toggle unavailable');
        return;
      }
      btn = verifiedButton() || btn; // 点击前回读活节点
      if (btn.getAttribute('aria-pressed') === String(wantVerified)) return;
      if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') fail('Verified toggle unavailable');
      btn.click();
      await wait(() => verifiedButton()?.getAttribute('aria-pressed') === String(wantVerified), 2500, true);
      if (!verifiedMatches()) fail('Verified toggle unchanged');
    }
    const labelForms = labels => [labels.short, labels.padded, labels.medium, labels.long];
    const matches = () => {
      const label = normalizeLabel(trigger()?.textContent);
      if (!label) return false;
      for (const a of labelForms(start)) {
        for (const b of labelForms(end)) {
          if (label === normalizeLabel(a + ' – ' + b)) return true;
        }
      }
      return range.from === range.to && labelForms(start).some(form => label === normalizeLabel(form));
    };

    // 日历已被上一轮（hash 切换）或用户打开：短等自关，仍开就关掉重走（原等满 12s 失败）。
    await wait(() => trigger(), 12000);
    if (trigger()?.getAttribute('aria-expanded') === 'true') {
      await wait(() => trigger()?.getAttribute('aria-expanded') !== 'true', 1200, true);
      if (trigger()?.getAttribute('aria-expanded') === 'true') {
        trigger().click();
        await wait(() => trigger()?.getAttribute('aria-expanded') !== 'true');
      }
    }

    async function selectDates() {
      if (matches()) return;
      stage = 'open';
      const button = trigger();
      if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') fail('Calendar unavailable');
      button.click();
      let completed = false;
      try {
        const dialog = await wait(() => {
          const el = doc.getElementById(trigger()?.getAttribute('aria-controls'));
          return el?.matches('[role="dialog"]') && el.querySelector('[role="grid"]') && el;
        });
        // 起止字段：网格外的两个 aria-pressed 钮（日格钮带 aria-pressed 不算）。
        const fields = () => [...dialog.querySelectorAll('button[aria-pressed]')]
          .filter(el => !el.closest('[role="grid"]') && el.getAttribute('aria-haspopup') !== 'menu');
        // 翻月动画会短暂保留上一个月的网格。
        const grid = '[role="grid"]:not([aria-hidden="true"]):not([inert])';
        const allDays = () => [...dialog.querySelectorAll(grid + ' [role="gridcell"] button[aria-label]')];
        const dayMatches = (day, label) => {
          const text = normalizeLabel(day.getAttribute('aria-label'));
          if (!text) return false;
          // 长格式容忍「, selected」后缀；数字短格式只认全等，防子串误配。
          return [label.full, label.long, label.medium].some(form => text === normalizeLabel(form) || text.includes(normalizeLabel(form))) ||
            [label.padded, label.short].some(form => text === normalizeLabel(form));
        };
        const findDay = label => {
          const hits = allDays().filter(day => dayMatches(day, label));
          return hits.find(day => !day.disabled && day.getAttribute('aria-disabled') !== 'true' &&
            (!day.getClientRects || day.getClientRects().length)) || hits[0] || null;
        };
        // 按标签回读当前网格判选中：重渲染换节点后旧节点 aria-selected 不更新。
        const selectedNow = label => {
          const day = findDay(label);
          if (!day) return false;
          return day.getAttribute('aria-selected') === 'true' ||
            day.closest('[role="gridcell"]')?.getAttribute('aria-selected') === 'true';
        };
        const monthButton = () => dialog.querySelector('button[aria-haspopup="menu"]');
        const monthName = () => monthButton()?.getAttribute('aria-label') || '';
        const monthFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' });

        async function jumpYear(year) {
          const button = monthButton();
          if (!button) return;
          const before = monthName();
          if (button.getAttribute('aria-expanded') !== 'true') button.click();
          // 年份菜单在弹窗外，只能使用当前年月按钮明确关联的菜单。
          const menu = await wait(() => {
            const el = doc.getElementById(monthButton()?.getAttribute('aria-controls'));
            return el?.matches('[role="menu"]') && el;
          }, 800, true);
          check();
          const yearRe = new RegExp('(^|\\D)' + year + '(\\D|$)');
          const item = [...(menu?.querySelectorAll('[role="menuitemradio"]') || [])]
            .find(el => yearRe.test(el.textContent.trim()) && el.getAttribute('aria-disabled') !== 'true');
          if (item) item.click();
          else if (menu?.isConnected && monthButton()) monthButton().click();
          await wait(() => monthButton()?.getAttribute('aria-expanded') !== 'true');
          if (item) await wait(() => monthName() !== before && allDays().length, 800, true);
        }

        async function goToMonth(day) {
          const wanted = new Date(day);
          const year = wanted.getUTCFullYear(), month = wanted.getUTCMonth();
          const labelAt = offset => monthFormat.format(Date.UTC(year, month + offset, 1));
          // 按本地化完整年月找偏移（不解析显示文字）；标签可带附加文案，用包含比对。
          function monthOffset() {
            const current = monthName();
            for (let span = 0; span <= 120; span++) {
              for (const offset of span === 0 ? [0] : [-span, span]) {
                if (current && current.includes(labelAt(offset))) return offset;
              }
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
            await wait(() => monthName().includes(expected) && allDays().length);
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
          const target = findDay(label);
          if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') fail('Date unavailable');
          target.click();
          await wait(() => matches() || (selectedNow(label) && fields()[1]?.getAttribute('aria-pressed') === 'true'), 5000);
        }
        await choose(0, start);
        if (!matches()) await choose(1, end);
        completed = true;
      } finally {
        if (active() && trigger()?.getAttribute('aria-expanded') === 'true') trigger().click();
      }
      // aria-expanded 关闭时可能被移除，不只认 'false'。
      await wait(() => trigger()?.getAttribute('aria-expanded') !== 'true');
      // 有的日历关弹窗才应用区间，verify 须在关闭之后。
      if (completed) {
        stage = 'verify';
        await wait(matches, 5000);
      }
    }

    // 蓝V切换可能重置日期（或反之）：重置就重走一轮，仍对不上才报未确认。
    for (let attempt = 0; attempt < 2; attempt++) {
      await selectDates();
      await syncVerified();
      const dateOk = matches();
      const verifiedOk = verifiedMatches();
      if (dateOk && verifiedOk) return true;
      if (attempt === 1) {
        if (!dateOk) { stage = 'verify'; recordFailure('Range reset on close'); }
        else { stage = 'verified'; recordFailure('Verified toggle unchanged'); }
        return false;
      }
    }
    return false;
  }

  const api = { selectRange, dateLabels };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.analyticsRange = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this);
