'use strict';
/* 回归：删粉丝洞察整组连带删掉 TIP_POST_BADGE_HTML 定义，今日实时悬浮
   (renderLiveTip) 引用未定义常量抛 ReferenceError，renderMe 中断、
   数据页整块不渲染（真机：数据页空白、切页签旧 DOM 不清除）。
   本测试真执行 workbench 数据页渲染路径（同步后 fixture：今日有帖），
   不是静态扫描。修复前红、修复后绿。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const now = Date.now();
const DAY = 86400000;
const shKey = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
const daily = {};
for (let i = 10; i >= 1; i--) daily[shKey(now - i * DAY)] = { imp: 20000, impV: 2000 };
const store = {
  xam_settings_v1: { wbDisplayMode: 'float', selfHandle: 'me' },
  xam_earnings_v1: {},
  xam_earnings_sync_v1: {
    handle: 'me', daily, recent: { [shKey(now)]: 5000 },
    verifiedOnly: true, status: 'enrolled', total: 100,
    payouts: [{ date: shKey(now - 12 * DAY), amount: 50 }],
    nextPayoutDate: shKey(now + 2 * DAY),
    overviewUpdatedAt: now, updatedAt: now, verifiedFollowers: 100, followers: 1000,
  },
  xam_data_v1: { self: 'me', authors: { me: { handle: 'me', name: 'Me', followers: 1000, verifiedFollowers: 100 } } },
  xam_account_profile_v1: { handle: 'me', name: 'Me', followers: 1000, verifiedFollowers: 100 },
  xam_earnings_content_v1: {
    handle: 'me', updatedAt: now,
    posts: [{ id: '1234567890123', createdAt: now - 60000, text: 'today post', views: 1234 }],
  },
  xam_ui_v1: { tab: 'me' },
};

class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = []; this.dataset = {}; this.attrs = {};
    this._html = ''; this.textContent = ''; this.hidden = false;
    this.scrollTop = 0; this.scrollLeft = 0; this.offsetHeight = 0; this.offsetLeft = 0;
    this.parentElement = null; this.isConnected = true; this.disabled = false;
    const set = new Set();
    this.classList = {
      add: (...c) => c.forEach((x) => set.add(x)),
      remove: (...c) => c.forEach((x) => set.delete(x)),
      toggle: (c, f) => { if (f === undefined) f = !set.has(c); f ? set.add(c) : set.delete(c); return f; },
      contains: (c) => set.has(c),
    };
    this.style = new Proxy({}, { get: (t, k) => (k === 'setProperty' ? () => {} : (t[k] || '')), set: (t, k, v) => { t[k] = v; return true; } });
  }
  set innerHTML(v) { this._html = String(v); }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = v; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  prepend(c) { this.children.unshift(c); }
  remove() {}
  addEventListener() {}
  removeEventListener() {}
  querySelector() { return new El('div'); }
  querySelectorAll() { return []; }
  contains() { return false; }
  closest() { return null; }
  getBoundingClientRect() { return { width: 300, height: 600, top: 0, left: 0, right: 300, bottom: 600 }; }
  focus() {}
  click() {}
  scrollIntoView() {}
}
const byId = new Map();
const body = new El('body');
const documentStub = {
  body, head: new El('head'), documentElement: new El('html'),
  readyState: 'complete', activeElement: null, hidden: false, visibilityState: 'visible',
  cookie: '', title: 'Home / X',
  createElement: (t) => new El(t),
  createElementNS: (ns, t) => new El(t),
  createTextNode: (t) => ({ textContent: t }),
  getElementById: (id) => { if (!byId.has(id)) { const el = new El('div'); el.id = id; byId.set(id, el); } return byId.get(id); },
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
};
const errors = [];
const sandbox = {
  console: { log: console.log, info: () => {}, warn: () => {}, error: (...a) => { errors.push(a); console.error(...a); } },
  document: documentStub,
  location: { pathname: '/home', origin: 'https://x.com', href: 'https://x.com/home', hostname: 'x.com', search: '' },
  navigator: { language: 'zh-CN', userAgent: 'node', clipboard: { writeText: async () => {} } },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  MutationObserver: class { observe() {} disconnect() {} },
  IntersectionObserver: class { observe() {} disconnect() {} },
  ResizeObserver: class { observe() {} disconnect() {} },
  requestAnimationFrame: (fn) => { fn(0); return 0; },
  cancelAnimationFrame() {},
  getComputedStyle: () => ({ position: 'static', lineHeight: '18px', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
  setTimeout: (fn, ms, ...a) => { const t = setTimeout(fn, Math.min(ms || 0, 30), ...a); if (t.unref) t.unref(); return t; },
  clearTimeout,
  setInterval: () => 0,
  clearInterval() {},
  URL, URLSearchParams, performance, TextEncoder, TextDecoder, crypto: require('crypto').webcrypto,
  fetch: () => Promise.reject(new Error('no fetch in harness')),
  Image: class {},
  HTMLElement: El, Element: El, Node: El,
  CustomEvent: class { constructor(type, o) { this.type = type; Object.assign(this, o); } },
  Event: class { constructor(type) { this.type = type; } },
  chrome: {
    storage: {
      local: {
        get: (keys, cb) => {
          const ks = Array.isArray(keys) ? keys : [keys];
          const out = {};
          ks.forEach((k) => { if (k in store) out[k] = store[k]; });
          if (cb) cb(out);
          return Promise.resolve(out);
        },
        set: (obj, cb) => { Object.assign(store, obj); if (cb) cb(); return Promise.resolve(); },
        remove: (keys, cb) => { if (cb) cb(); return Promise.resolve(); },
      },
      onChanged: { addListener() {} },
    },
    runtime: {
      lastError: null,
      sendMessage: (msg, cb) => { if (cb) cb({ ok: true }); return Promise.resolve({ ok: true }); },
      getURL: (p) => 'chrome-extension://test/' + p,
      getManifest: () => ({ version: '0.0.1' }),
      onMessage: { addListener() {} },
    },
    i18n: { getMessage: () => '', getUILanguage: () => 'zh-CN' },
  },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
sandbox.self = sandbox;
sandbox.postMessage = () => {};
sandbox.addEventListener = () => {};
sandbox.removeEventListener = () => {};
sandbox.innerWidth = 1400; sandbox.innerHeight = 900;
vm.createContext(sandbox);

const files = [
  'src/text-core.js', 'src/parse-core.js', 'src/insight-core.js', 'src/tooltip-core.js',
  'src/hover-intent.js', 'src/app-ready.js', 'src/settings.js', 'src/i18n-core.js',
  'src/monetization-config.js', 'src/license-core.js', 'src/paste-format.js',
  'src/follower-lens-parse.js', 'src/prompt-core.js', 'src/ai-brain-core.js',
  'src/benchmarks-core.js', 'src/earnings-core.js', 'src/earnings-tz.js',
  'src/earnings-dashboard-core.js', 'src/earnings-sync-core.js', 'src/earnings-jetfuel-core.js',
  'src/reply-review-core.js',
  'src/onboarding-core.js', 'src/ai-sprite-core.js', 'src/draft-photo-core.js',
  'src/ai-sprite-front.js', 'src/workbench-core.js', 'src/exposure-core.js',
  'src/module-adapter.js', 'src/workbench.js',
];
for (const f of files) {
  try { vm.runInContext(read(f), sandbox, { filename: f }); }
  catch (e) { console.log('LOAD ERROR', f, e.stack.split('\n').slice(0, 4).join('\n')); }
}
setTimeout(() => {
  const bodyEl = byId.get('xwbBody');
  let pass = 0, fail = 0;
  const t = (name, fn) => { try { fn(); pass++; console.log('  \u2713 ' + name); } catch (e) { fail++; console.log('  \u2717 ' + name + ' \u2014 ' + e.message); } };
  t('数据页正文已渲染（非整块缺失）', () => {
    assert.ok(bodyEl && bodyEl.innerHTML.length > 1000, 'xwbBody 为空或过短: ' + (bodyEl ? bodyEl.innerHTML.length : 'no el'));
  });
  t('今日实时卡与今日发布行在场', () => {
    assert.ok(bodyEl.innerHTML.includes('xwb-live-grid'), '缺今日实时卡');
    assert.ok(bodyEl.innerHTML.includes('today post'), '缺今日发布行');
  });
  t('帖子外链徽标已渲染', () => {
    assert.ok(bodyEl.innerHTML.includes('tip-post-badge'), '缺 tip-post-badge');
  });
  t('redraw 数据页不抛错', () => { sandbox.XAM.workbench.redraw(); });
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, 300);
