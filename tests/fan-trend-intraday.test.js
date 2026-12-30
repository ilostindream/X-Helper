'use strict';
/* 涨粉趋势补齐回归：今天档日内轨迹 + 悬浮气泡当日涨粉贡献帖子。
   真执行数据页渲染（fanRangeDays=1），验轨迹点/气泡/贡献帖在场。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
{
  const Core = require(path.join(ROOT, 'src/workbench-core.js'));
  const t0 = Date.parse('2026-12-29T01:00:00Z');
  let list = [];
  list = Core.recordFanSample(list, { day: '2026-12-29', fol: 5, unfol: 1, followers: 1005 }, t0);
  list = Core.recordFanSample(list, { day: '2026-12-29', fol: 6, unfol: 1, followers: 1006 }, t0 + 10000);
  assert.strictEqual(list.length, 1, '30秒内变化只更新末点不追加');
  assert.strictEqual(list[0].fol, 6); assert.strictEqual(list[0].ts, t0, '末点时刻不滑动');
  list = Core.recordFanSample(list, { day: '2026-12-29', fol: 12, unfol: 2, followers: 1012 }, t0 + 10 * 60000);
  assert.strictEqual(list.length, 2, '满4分钟追加');
  const ds = Core.fanDaySeries(list, '2026-12-29', t0 - 3600000, t0 + 86400000);
  assert.strictEqual(ds.recorded, 2); assert.strictEqual(ds.points[1].net, 10);
  assert.strictEqual(Core.fanDaySeries([], '2026-12-29', 0, 86400000).recorded, 0, '无点不编造');
  const many = Array.from({ length: 300 }, (_, i) => ({ ts: t0 + i * 60000, day: '2026-12-29', fol: i, unfol: 0 }));
  assert.strictEqual(Core.fanDaySeries(many, '2026-12-29', t0 - 1, t0 + 86400000).points.length, 24, '轨迹抽稀到24点');
  let capped = [];
  for (let i = 0; i < 400; i++) capped = Core.recordFanSample(capped, { day: '2026-12-29', fol: i, unfol: 0, followers: 1000 + i }, t0 + i * 5 * 60000);
  assert.ok(capped.length <= 192, '采样上限192');
  const posts = [
    { id: '11', createdAt: t0, follows: 3, views: 900, text: 'low follows high views' },
    { id: '22', createdAt: t0 + 1000, follows: 8, views: 100, text: 'top contributor post' },
    { id: '22', createdAt: t0 + 2000, follows: 5, views: 9999, text: 'dupe lower' },
    { id: '33', createdAt: t0 - 86400000, follows: 99, views: 1, text: 'yesterday' },
    { id: '44', createdAt: t0, follows: 0, views: 99999, text: 'no follows' },
    { id: '55', createdAt: t0, follows: 8, views: 500, kind: 'reply', text: 'tie views wins' },
  ];
  const top = Core.fanTopPosts(posts, '2026-12-29', '2026-12-29', 0);
  assert.deepStrictEqual(top.map((x) => x.id), ['55', '22', '11'], '贡献帖判定/去重/排序');
  console.log('  \u2713 fanDaySeries/recordFanSample/fanTopPosts 计算层');
}
const now = Date.now();
const DAY = 86400000;
const shKey = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
const daily = {};
for (let i = 10; i >= 1; i--) daily[shKey(now - i * DAY)] = { imp: 20000, impV: 2000 };
const store = {
  xam_settings_v1: { wbDisplayMode: 'float', selfHandle: 'me' },
  xam_earnings_v1: {},
  xam_earnings_sync_v1: {
    handle: 'me', daily,
    followDaily: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [shKey(now - (39 - i) * DAY), { fol: 10 + (i % 5), unfol: 2, folV: 3, unfolV: 1 }])),
    recentFollows: {}, recent: { [shKey(now)]: 5000 },
    fanSamples: [
      { ts: now - 3 * 3600000, day: shKey(now), fol: 4, unfol: 1, followers: 1003, verifiedFollowers: 90 },
      { ts: now - 2 * 3600000, day: shKey(now), fol: 11, unfol: 2, followers: 1009, verifiedFollowers: 93 },
      { ts: now - 3600000, day: shKey(now), fol: 19, unfol: 3, followers: 1016, verifiedFollowers: 96 },
      { ts: now - 60000, day: shKey(now), fol: 26, unfol: 4, followers: 1022, verifiedFollowers: 98 },
    ],
    verifiedOnly: true, status: 'enrolled', total: 100,
    payouts: [{ date: shKey(now - 12 * DAY), amount: 50 }],
    nextPayoutDate: shKey(now + 2 * DAY),
    overviewUpdatedAt: now, updatedAt: now, verifiedFollowers: 100, followers: 1000,
  },
  xam_data_v1: { self: 'me', authors: { me: { handle: 'me', name: 'Me', followers: 1000, verifiedFollowers: 100 } } },
  xam_account_profile_v1: { handle: 'me', name: 'Me', followers: 1000, verifiedFollowers: 100 },
  xam_earnings_content_v1: {
    handle: 'me', updatedAt: now,
    posts: [
      { id: '1234567890123', createdAt: now - 60000, text: 'top contributor post', views: 1234, follows: 9 },
      { id: '1234567890124', createdAt: now - 120000, text: 'second contributor', views: 800, follows: 4, kind: 'reply' },
      { id: '1234567890125', createdAt: now - 86400000, text: 'yesterday post', views: 9999, follows: 50 },
    ],
  },
  xam_ui_v1: { tab: 'me', fanRangeDays: 1 },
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
  t('今天档日内轨迹渲染（4个快照点）', () => {
    const html = bodyEl.innerHTML;
    assert.ok(html.includes('xwb-fan-card'), '缺涨粉卡');
    assert.ok(html.includes('class="on" data-act="fan-range" data-v="1"'), '今天档未选中');
    assert.ok(html.includes('xwb-fan-line') && html.includes('xwb-fan-area'), '缺轨迹折线/面积');
    assert.strictEqual((html.match(/data-xwb-tip="fan-point-wide"/g) || []).length, 4, '轨迹悬浮点应为4');
    assert.ok(html.includes('今日净增') && html.includes('+22'), 'KPI 应为末点净增 +22');
    assert.ok(!html.includes('暂无日内快照') && !html.includes('只有 1 个快照点'), '有点不应出现无点标注');
  });
  t('悬浮气泡含当日涨粉贡献帖子（仅末点）', () => {
    const html = bodyEl.innerHTML;
    assert.ok(html.includes('当日涨粉贡献帖子'), '缺贡献帖子标题');
    assert.ok(html.includes('top contributor post') && html.includes('second contributor'), '缺贡献帖行');
    assert.ok(!html.slice(html.indexOf('当日涨粉贡献帖子'), html.indexOf('当日涨粉贡献帖子') + 2000).includes('yesterday post'), '昨日帖不应进当日贡献');
    assert.strictEqual((html.match(/当日涨粉贡献帖子/g) || []).length, 1, '贡献列表只挂末点');
    assert.ok(html.includes('今日实时涨粉') && html.includes('较上次同步') && html.includes('当时总粉丝'), '缺轨迹气泡明细');
    assert.ok(html.includes('不代表全部涨粉都来自该帖'), '缺归因口径标注');
    assert.ok(html.includes('xwb-metric-spirit ms-views') && html.includes('ms-badge'), '气泡图标应为自绘徽章');
    assert.ok(!html.includes('ms-cloud'), '商店版团子图标应已替换');
    // 深色气泡高对比：奶油亮底实心填充，禁用渐变 defs（多处同名 id 填充失效变暗轮廓）
    assert.ok(html.includes('fill="#fff6e0"') && html.includes('stroke="#ffb300"'), '徽章应为奶油亮底+金边');
    const spirit = html.slice(html.indexOf('xwb-metric-spirit'), html.indexOf('xwb-metric-spirit') + 1200);
    assert.ok(!/xwb-ms-grad|linearGradient|url\(#/.test(spirit), '徽章不得用渐变填充');
  });
  t('redraw 数据页不抛错', () => { sandbox.XAM.workbench.redraw(); });
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, 300);
