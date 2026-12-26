'use strict';
/* 第三十六轮 C：analytics-range（分析页日期区间深链自动选择，此前从未单独深挖、
 * 零行为测试）深挖回归。假 DOM 模拟 X 日历：重渲染换节点、隐藏副本、关弹窗才
 * 应用、蓝V切换重置日期、年月标签附加文案、跨年跳年等。修复前探针实证：
 * 正常选区间因 selected(旧节点) 白等 5s 失败、padded/NBSP 标签已选对仍重开、
 * 日历已开等满 12s、24 月外 Unknown calendar month、closest null 抛 TypeError、
 * aria-disabled 目标日等满 5s 报 Calendar unavailable 等。 */
const assert = require('assert');
const ar = require('../src/analytics-range.js');
const logs = [];
globalThis.XAM = { log: { recordLocal: (lvl, ev, data) => logs.push({ lvl, ev, data }) } };

// ---------- mini DOM ----------
function parseCompound(s) {
  const parts = [];
  let rest = s;
  const tag = /^[a-zA-Z][\w-]*/.exec(rest);
  if (tag) { parts.push({ tag: tag[0].toLowerCase() }); rest = rest.slice(tag[0].length); }
  while (rest) {
    let m;
    if ((m = /^:not\(([^)]*)\)/.exec(rest))) { parts.push({ not: parseCompound(m[1]) }); rest = rest.slice(m[0].length); }
    else if ((m = /^\[([\w-]+)(?:="([^"]*)")?\]/.exec(rest))) { parts.push({ attr: m[1], val: m[2] }); rest = rest.slice(m[0].length); }
    else if ((m = /^:([\w-]+)/.exec(rest))) { parts.push({ pseudo: m[1] }); rest = rest.slice(m[0].length); }
    else throw new Error('selector parse: ' + s + ' @ ' + rest);
  }
  return parts;
}
function splitSelector(sel) {
  const out = []; let cur = '', depth = 0, quote = false;
  for (const ch of sel) {
    if (ch === '"') quote = !quote;
    if (!quote && ch === '[') depth++;
    if (!quote && ch === ']') depth--;
    if (!quote && depth === 0 && /\s/.test(ch)) { if (cur) out.push(cur); cur = ''; }
    else cur += ch;
  }
  if (cur) out.push(cur);
  return out.map(parseCompound);
}
function matchCompound(el, parts) {
  return parts.every(p => {
    if (p.tag) return el.tag === p.tag;
    if (p.attr) { const v = el.getAttribute(p.attr); return p.val === undefined ? v !== null : v === p.val; }
    if (p.not) return !matchCompound(el, p.not);
    if (p.pseudo === 'disabled') return !!el.disabled;
    return false;
  });
}
class El {
  constructor(tag, attrs = {}, text = '') {
    this.tag = tag.toLowerCase(); this.attrs = { ...attrs }; this.children = []; this.parent = null;
    this._text = text; this.onclick = null; this.visible = true;
    this.disabled = !!attrs.disabled;
  }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return !!n._isRoot; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  getAttribute(k) { return k in this.attrs ? String(this.attrs[k]) : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'disabled') this.disabled = true; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') this.disabled = false; }
  append(...kids) { for (const k of kids) { if (k.parent) k.remove(); k.parent = this; this.children.push(k); } return this; }
  remove() { if (this.parent) { const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); this.parent = null; } }
  getClientRects() { return this.visible && this.isConnected ? [{ width: 10, height: 10 }] : []; }
  click() { if (this.disabled) return; if (this.onclick) this.onclick(this); }
  matches(sel) { const c = splitSelector(sel); return c.length === 1 && matchCompound(this, c[0]); }
  closest(sel) { const c = splitSelector(sel)[0]; let n = this; while (n) { if (matchCompound(n, c)) return n; n = n.parent; } return null; }
  descendants(out = []) { for (const c of this.children) { out.push(c); c.descendants(out); } return out; }
  querySelectorAll(sel) {
    const chain = splitSelector(sel);
    return this.descendants().filter(el => {
      if (!matchCompound(el, chain[chain.length - 1])) return false;
      let idx = chain.length - 2, node = el.parent;
      while (idx >= 0 && node) {
        if (matchCompound(node, chain[idx])) idx--;
        if (node === this) break;
        node = node.parent;
      }
      return idx < 0;
    });
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

// ---------- fixture ----------
const fmtShort = d => { const x = new Date(d + 'T00:00:00Z'); return `${x.getUTCMonth() + 1}/${x.getUTCDate()}/${x.getUTCFullYear()}`; };
const fmtPadded = d => { const x = new Date(d + 'T00:00:00Z'); return `${String(x.getUTCMonth() + 1).padStart(2, '0')}/${String(x.getUTCDate()).padStart(2, '0')}/${x.getUTCFullYear()}`; };
const fmtFull = d => new Intl.DateTimeFormat('en', { timeZone: 'UTC', dateStyle: 'full' }).format(new Date(d + 'T00:00:00Z'));
const fmtLong = d => new Intl.DateTimeFormat('en', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(d + 'T00:00:00Z'));
const monthLabel = (y, m) => new Intl.DateTimeFormat('en', { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(Date.UTC(y, m, 1));

function makePage(opts = {}) {
  const o = Object.assign({
    lang: 'en', label: '11/1/2026 – 11/28/2026', labelFormat: (a, b) => fmtShort(a) + ' – ' + fmtShort(b),
    displayY: 2026, displayM: 11, verified: false, hasVerified: true, hasDialog: true,
    monthLabelFormat: monthLabel, yearItemFormat: y => String(y), years: [2024, 2025, 2026, 2027],
    dayLabelFormat: fmtFull, closeRemovesExpanded: false, onVerifiedClick: null,
    dayClickHook: null, disabledDays: [], ariaDisabledDays: [], dialogInitiallyOpen: false,
    hiddenDuplicateTrigger: false, menuCloseRemovesExpanded: false, applyOnClose: false, dayPressedAttr: false, hiddenDuplicateVerified: false,
  }, opts);
  const root = new El('html', { lang: o.lang }); root._isRoot = true; root.lang = o.lang;
  const body = new El('body'); const main = new El('main');
  root.append(body); body.append(main);
  const bar = new El('div'); const barInner = new El('div');
  main.append(bar); bar.append(barInner);
  const state = { start: null, end: null, fieldsPressed: [true, false], arrowClicks: 0, triggerClicks: 0, verifiedClicks: 0, dayClicks: [] };
  let dialog = null, menu = null;
  const trigger = new El('button', { 'aria-label': 'Select date range', 'aria-expanded': 'false', 'aria-controls': 'cal-dialog' }, o.label);
  if (o.hiddenDuplicateTrigger) {
    const dup = new El('button', { 'aria-label': 'Select date range', 'aria-expanded': 'false', 'aria-controls': 'nope' }, '1/1/2020 – 1/2/2020');
    dup.visible = false; barInner.append(dup);
  }
  barInner.append(trigger);
  let verifiedBtn = null;
  if (o.hiddenDuplicateVerified) {
    const dupV = new El('button', { 'aria-label': 'Verified only', 'aria-pressed': 'true' });
    dupV.visible = false; barInner.append(dupV);
  }
  if (o.hasVerified) {
    verifiedBtn = new El('button', { 'aria-label': 'Verified only', 'aria-pressed': String(o.verified) });
    verifiedBtn.onclick = () => {
      state.verifiedClicks++;
      verifiedBtn.setAttribute('aria-pressed', verifiedBtn.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
      if (o.onVerifiedClick) o.onVerifiedClick({ trigger, state });
    };
    barInner.append(verifiedBtn);
  }
  function buildGrid(grid) {
    grid.children = [];
    const daysInMonth = new Date(Date.UTC(o.displayY, o.displayM + 1, 0)).getUTCDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${o.displayY}-${String(o.displayM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cell = new El('div', { role: 'gridcell', 'aria-selected': (key === state.start || key === state.end) ? 'true' : 'false' });
      const attrs = { 'aria-label': o.dayLabelFormat(key) };
      if (o.dayPressedAttr) attrs['aria-pressed'] = (key === state.start || key === state.end) ? 'true' : 'false';
      if (o.ariaDisabledDays.includes(key)) attrs['aria-disabled'] = 'true';
      const btn = new El('button', attrs, String(d));
      if (o.disabledDays.includes(key)) btn.disabled = true;
      btn.onclick = () => {
        if (btn.getAttribute('aria-disabled') === 'true') return;
        state.dayClicks.push(key);
        if (o.dayClickHook) { o.dayClickHook({ btn, cell, key, dialog, state }); return; }
        if (state.fieldsPressed[0]) { state.start = key; state.end = null; state.fieldsPressed = [false, true]; }
        else { state.end = key; if (!o.applyOnClose) trigger.textContent = o.labelFormat(state.start, state.end); }
        refreshDialog();
      };
      cell.append(btn); grid.append(cell);
    }
  }
  function refreshDialog() {
    if (!dialog) return;
    dialog.children = [];
    const f0 = new El('button', { 'aria-pressed': String(state.fieldsPressed[0]) }, state.start || 'Start');
    const f1 = new El('button', { 'aria-pressed': String(state.fieldsPressed[1]) }, state.end || 'End');
    f0.onclick = () => { state.fieldsPressed = [true, false]; refreshDialog(); };
    f1.onclick = () => { state.fieldsPressed = [false, true]; refreshDialog(); };
    const monthBtn = new El('button', { 'aria-haspopup': 'menu', 'aria-expanded': menu ? 'true' : 'false', 'aria-controls': 'year-menu', 'aria-label': o.monthLabelFormat(o.displayY, o.displayM) });
    monthBtn.onclick = () => {
      if (menu) { menu.remove(); menu = null; if (o.menuCloseRemovesExpanded) monthBtn.removeAttribute('aria-expanded'); else monthBtn.setAttribute('aria-expanded', 'false'); return; }
      monthBtn.setAttribute('aria-expanded', 'true');
      menu = new El('div', { role: 'menu', id: 'year-menu' });
      for (const y of o.years) {
        const item = new El('div', { role: 'menuitemradio' }, o.yearItemFormat(y));
        item.onclick = () => {
          o.displayY = y; if (menu) menu.remove(); menu = null;
          refreshDialog();
          const mb = dialog.querySelector('button[aria-haspopup="menu"]');
          if (mb && o.menuCloseRemovesExpanded) mb.removeAttribute('aria-expanded');
        };
        menu.append(item);
      }
      body.append(menu);
    };
    const prev = new El('button', { 'aria-label': 'Previous month' });
    const next = new El('button', { 'aria-label': 'Next month' });
    prev.onclick = () => { state.arrowClicks++; o.displayM--; if (o.displayM < 0) { o.displayM = 11; o.displayY--; } refreshDialog(); };
    next.onclick = () => { state.arrowClicks++; o.displayM++; if (o.displayM > 11) { o.displayM = 0; o.displayY++; } refreshDialog(); };
    const grid = new El('div', { role: 'grid' });
    dialog.append(f0, f1, monthBtn, prev, next, grid);
    buildGrid(grid);
  }
  function openDialog() {
    dialog = new El('div', { role: 'dialog', id: 'cal-dialog' });
    body.append(dialog); refreshDialog();
    trigger.setAttribute('aria-expanded', 'true');
  }
  function closeDialog() {
    if (o.applyOnClose && state.start && state.end) trigger.textContent = o.labelFormat(state.start, state.end);
    if (dialog) dialog.remove(); dialog = null;
    if (menu) { menu.remove(); menu = null; }
    if (o.closeRemovesExpanded) trigger.removeAttribute('aria-expanded');
    else trigger.setAttribute('aria-expanded', 'false');
  }
  trigger.onclick = () => {
    state.triggerClicks++;
    if (!o.hasDialog) { trigger.setAttribute('aria-expanded', trigger.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); return; }
    if (dialog) closeDialog(); else openDialog();
  };
  if (o.dialogInitiallyOpen) openDialog();
  const doc = {
    documentElement: root,
    querySelector: s => root.querySelector(s),
    querySelectorAll: s => root.querySelectorAll(s),
    getElementById: id => root.descendants().find(e => e.getAttribute('id') === id) || null,
  };
  return { doc, trigger, state, opts: o, get dialog() { return dialog; } };
}

const results = [];
async function scenario(name, fn) {
  const t0 = Date.now(); logs.length = 0;
  try { const detail = await fn(); results.push(`PASS ${name} (${Date.now() - t0}ms) ${detail || ''}`); }
  catch (e) { results.push(`FAIL ${name} (${Date.now() - t0}ms): ${e.message}`); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const range = (from, to, kind = 'total') => ({ kind, which: 'current', from, to });
const active = () => true;

(async () => {
  await scenario('Q happy path across months + verified on', async () => {
    const p = makePage({ displayY: 2026, displayM: 10 });
    const ok = await ar.selectRange(p.doc, range('2026-11-20', '2026-12-05', 'verified'), active);
    expect(ok === true, 'returned ' + ok);
    expect(p.trigger.textContent === '11/20/2026 – 12/5/2026', 'label ' + p.trigger.textContent);
  });
  await scenario('A padded range label already correct: no open', async () => {
    const p = makePage({ label: '12/01/2026 – 12/14/2026', hasDialog: false });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true && p.state.triggerClicks === 0, `ok=${ok} clicks=${p.state.triggerClicks}`);
  });
  await scenario('B NBSP+hyphen label already correct: no open', async () => {
    const p = makePage({ label: '12/1/2026 - 12/14/2026', hasDialog: false });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true && p.state.triggerClicks === 0, `ok=${ok} clicks=${p.state.triggerClicks}`);
  });
  await scenario('C single-day range-form label: no open', async () => {
    const p = makePage({ label: '12/5/2026 – 12/5/2026', hasDialog: false });
    const ok = await ar.selectRange(p.doc, range('2026-12-05', '2026-12-05'), active);
    expect(ok === true && p.state.triggerClicks === 0, `ok=${ok} clicks=${p.state.triggerClicks}`);
  });
  await scenario('D calendar 24 months away: year jump', async () => {
    const p = makePage({ displayY: 2024, displayM: 11 });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('E month aria-label with extra text', async () => {
    const p = makePage({ monthLabelFormat: (y, m) => monthLabel(y, m) + ', change year' });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('F year menu item "2026年" used, no arrow clicks', async () => {
    const p = makePage({ displayY: 2026, displayM: 0, yearItemFormat: y => y + '年' });
    const ok = await ar.selectRange(p.doc, range('2027-01-05', '2027-01-14'), active);
    expect(ok === true && p.state.arrowClicks === 0, `ok=${ok} arrows=${p.state.arrowClicks}`);
  });
  await scenario('G day button reparented out of gridcell on click: no TypeError', async () => {
    let hooked = false;
    const p = makePage({ dayClickHook: ({ btn, dialog, state, key }) => {
      if (!hooked) {
        hooked = true;
        btn.remove(); dialog.append(btn); // React rerender: old node detached from gridcell
        const grid = dialog.querySelector('[role="grid"]');
        const cell = new El('div', { role: 'gridcell', 'aria-selected': 'true' });
        cell.append(new El('button', { 'aria-label': fmtFull('2026-12-01') }, '1'));
        grid.append(cell);
        state.start = '2026-12-01'; state.fieldsPressed = [false, true];
        const fields = dialog.querySelectorAll('button[aria-pressed]');
        fields[0].setAttribute('aria-pressed', 'false'); fields[1].setAttribute('aria-pressed', 'true');
      } else {
        state.end = key;
        p.trigger.textContent = fmtShort(state.start) + ' – ' + fmtShort(state.end);
      }
    } });
    // start choose waits matches||selected&&field1; selected() must not throw; then end choose needs normal click -> hook breaks it.
    // So expect: not a TypeError; either success or recorded calendar failure.
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('H hidden duplicate trigger first, visible correct', async () => {
    const p = makePage({ label: '12/1/2026 – 12/14/2026', hiddenDuplicateTrigger: true });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true && p.state.triggerClicks === 0, `ok=${ok} clicks=${p.state.triggerClicks}`);
  });
  await scenario('I verified click resets dates: retry selection', async () => {
    const p = makePage({ onVerifiedClick: ({ trigger }) => { trigger.textContent = '11/1/2026 – 11/28/2026'; } });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14', 'verified'), active);
    expect(ok === true, 'returned ' + ok + ' label ' + p.trigger.textContent);
    expect(p.trigger.textContent === '12/1/2026 – 12/14/2026', 'label ' + p.trigger.textContent);
  });
  await scenario('K invalid html lang en_US falls back', async () => {
    const p = makePage({ lang: 'en_US', label: '12/1/2026 – 12/14/2026', hasDialog: false });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('L invalid range recorded failure', async () => {
    const p = makePage({});
    let err = null;
    try { await ar.selectRange(p.doc, range('garbage', '2026-12-14'), active); } catch (e) { err = e; }
    expect(err && /Invalid range/.test(err.message), 'err=' + (err && err.message));
    expect(logs.some(l => l.ev === 'analytics.range_failed'), 'no failure log: ' + JSON.stringify(logs));
  });
  await scenario('M day aria-label long format + selected suffix', async () => {
    const p = makePage({ dayLabelFormat: d => fmtLong(d) + (d === '2026-12-01' ? ', selected' : '') });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('N close removes aria-expanded instead of false', async () => {
    const p = makePage({ closeRemovesExpanded: true });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('O aria-disabled target day: fast Date unavailable', async () => {
    const p = makePage({ ariaDisabledDays: ['2026-12-01'] });
    const t0 = Date.now(); let err = null;
    try { await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active); } catch (e) { err = e; }
    expect(err && /Date unavailable/.test(err.message), 'err=' + (err && err.message));
    expect(Date.now() - t0 < 3000, 'took ' + (Date.now() - t0) + 'ms');
  });
  await scenario('J dialog already open at start: recover', async () => {
    const p = makePage({ dialogInitiallyOpen: true });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('R total + verified absent = true; verified + absent throws', async () => {
    const p1 = makePage({ label: '12/1/2026 – 12/14/2026', hasVerified: false, hasDialog: false });
    expect(await ar.selectRange(p1.doc, range('2026-12-01', '2026-12-14', 'total'), active) === true, 'total absent');
    const p2 = makePage({ label: '12/1/2026 – 12/14/2026', hasVerified: false, hasDialog: false });
    let err = null;
    try { await ar.selectRange(p2.doc, range('2026-12-01', '2026-12-14', 'verified'), active); } catch (e) { err = e; }
    expect(err && /Verified toggle unavailable/.test(err.message), 'err=' + (err && err.message));
  });
  await scenario('S apply-on-close calendar', async () => {
    const p = makePage({ applyOnClose: true });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok + ' label ' + p.trigger.textContent);
  });
  await scenario('T day buttons carry aria-pressed: fields still 2', async () => {
    const p = makePage({ dayPressedAttr: true });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active);
    expect(ok === true, 'returned ' + ok);
  });
  await scenario('U hidden duplicate verified pressed=true, visible false, total', async () => {
    const p = makePage({ label: '12/1/2026 – 12/14/2026', hiddenDuplicateVerified: true, verified: false });
    const ok = await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14', 'total'), active);
    expect(ok === true && p.state.verifiedClicks === 0, `ok=${ok} vclicks=${p.state.verifiedClicks}`);
  });
  await scenario('V inactive at start: no clicks, stopped', async () => {
    const p = makePage({});
    let err = null;
    try { await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), () => false); } catch (e) { err = e; }
    expect(err && /stopped/.test(err.message), 'err=' + (err && err.message));
    expect(p.state.triggerClicks === 0, 'trigger clicks ' + p.state.triggerClicks);
  });
  await scenario('W from>to invalid + dateLabels locale fallback/zh', async () => {
    const p = makePage({});
    let err = null;
    try { await ar.selectRange(p.doc, range('2026-12-14', '2026-12-01'), active); } catch (e) { err = e; }
    expect(err && /Invalid range/.test(err.message), 'err=' + (err && err.message));
    const bad = ar.dateLabels('2026-12-01', 'en_US');
    expect(bad.short === '12/1/2026' && !!bad.long && !!bad.medium, JSON.stringify(bad));
    expect(ar.dateLabels('2026-12-01', 'zh-CN').full.includes('12'), 'zh full');
  });
  await scenario('X medium label already correct + unknown month honest fail', async () => {
    const med = d => new Intl.DateTimeFormat('en', { timeZone: 'UTC', dateStyle: 'medium' }).format(new Date(d + 'T00:00:00Z'));
    const p = makePage({ label: med('2026-12-01') + ' – ' + med('2026-12-14'), hasDialog: false });
    expect(await ar.selectRange(p.doc, range('2026-12-01', '2026-12-14'), active) === true, 'medium label');
    expect(p.state.triggerClicks === 0, 'opened despite correct medium label');
    const p2 = makePage({ monthLabelFormat: () => '???' });
    let err = null;
    try { await ar.selectRange(p2.doc, range('2026-12-01', '2026-12-14'), active); } catch (e) { err = e; }
    expect(err && /Unknown calendar month/.test(err.message), 'err=' + (err && err.message));
    expect(logs.some(l => l.ev === 'analytics.range_failed'), 'failure not recorded');
  });
  const failed = results.filter(r => r.startsWith('FAIL'));
  console.log(results.join('\n'));
  console.log(`r36c analytics-range: ${results.length - failed.length}/${results.length} passed`);
  assert.strictEqual(failed.length, 0, failed.join('; '));
})();
