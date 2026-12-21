'use strict';
/* 0.1.31 round5 A 区锁定（2026-12-21）：xbti posts 三 tab 与 hover dock 键盘语义。
 * 对照原版 ~/workspace/xguru-store/0.1.31_0/src/store/xbti/{posts,hover}.js：
 * 原版有：三 tab/modes/timing 均为原生 button（Tab 可达、Enter/Space 原生激活）
 *   + aria-pressed 切换（非 tablist/tab/aria-selected、无方向键/roving tabindex）；
 *   帖子行/升级条/产品轨为原生 a、空态原生 button 且回焦目标 tab、timing 切换回焦
 *   自身、图表点 tabindex=0+role=img+aria-label、tip Esc 关层回焦图表点、
 *   Tab 进 tip 链接、section aria-busy、骨架 aria-hidden、空态/notice role=status。
 * 原版无（本轮不擅加、只标注清册）：tablist 语义与方向键、dock Esc 关闭、
 *   dock 打开时夺焦/焦点陷阱、dock 拆除时焦点回退（回焦触发链接可能被 X 重新
 *   触发 hover 卡，未实机验证不做）、nav/section aria-label、行 stats 数字的
 *   AT 标签、按钮显式 focus-visible 样式（靠 UA outline；row/图表点有显式样式）、
 *   Pro 锁定 modes disabled 不可聚焦。
 * round5 A 修复（内部一致性/宿主口径，偏离原版已在源码注）：
 *   1) 图表点 Esc 补 stopPropagation 与同文件 tip Esc 同口径（只关 tip 一层，
 *      不连带冒泡关 X 卡/宿主层）；tip/点 Esc 补合成/IME/已处理守卫，tip 回焦防空。
 *   2) posts 三 tab/modes/timing/空态按钮与 hover 产品轨按钮补合成点击守卫
 *      （xbti/index.js round3 口径）；空态改直调 show() 不走合成 tab.click()。
 *   3) update() 异步重绘销毁 metrics/section 内焦点时回退对应 mode/当前 tab。
 *   4) Mix numbers 可聚焦 div 补 role=img（同文件 plot/heat/mix 点同口径）；
 *      行 stats 装饰 svg、related tab 装饰星号补 aria-hidden。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/xbti/posts.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const posts = read('src/store/xbti/posts.js');
const hover = read('src/store/xbti/hover.js');
const view = read('src/store/xbti/view.js');

/* ---- 原版对照：有/无清单 ---- */
if (hasOrig) {
  const op = fs.readFileSync(path.join(ORIG, 'src/store/xbti/posts.js'), 'utf8');
  const oh = fs.readFileSync(path.join(ORIG, 'src/store/xbti/hover.js'), 'utf8');
  ok(op.includes('<button type="button" data-tab="${key}">'), '原版三 tab 原生 button');
  ok(op.includes("b.setAttribute('aria-pressed',String(b.dataset.tab===key))"), '原版 tab aria-pressed');
  ok(!/role="tab|tablist|aria-selected|ArrowLeft|ArrowRight/.test(op), '原版无 tablist/方向键');
  ok(!/Escape/.test(oh) && !/\.focus\(/.test(oh), '原版 dock 无 Esc/夺焦/回焦');
  ok(op.includes("if(e.key==='Escape'){hide();return;}"), '原版图表点 Esc 未 stopPropagation（本轮修复点）');
  ok(!/isTrusted/.test(op) && !/isTrusted/.test(oh), '原版 posts/hover 无合成守卫（本轮按宿主口径补）');
}
ok(!/role="tab|tablist|aria-selected|ArrowLeft|ArrowRight/.test(posts), '咱们不擅加 tablist/方向键（清册标注）');
ok(!/Escape/.test(hover) && !/\.focus\(/.test(hover), '咱们 dock 不擅加 Esc 关闭/夺焦（清册标注）');
ok(posts.includes('<button type="button" data-tab="${key}">'), '三 tab 原生 button（Enter/Space 原生激活）');
ok(posts.includes("['hot',L('近期热门','Popular')],['latest',L('最新发布','Latest')]"), 'tab 文案对齐原版');
ok(posts.includes('button[aria-pressed=true]') && posts.includes('nav button[aria-pressed=true]:after'), 'tab 选中样式靠 aria-pressed');
ok(!/outline\s*:\s*(none|0)/.test(posts), '未移除 UA focus outline（按钮靠原生焦点环）');
ok(posts.includes('.row:is(:hover,:focus-visible)::before'), '帖子行 focus-visible 显式样式');
ok(posts.includes('section.setAttribute(\'aria-busy\',String(waiting))'), 'section aria-busy');
ok(posts.includes('aria-hidden="true" class="skeleton"'), '骨架 aria-hidden');
ok(posts.includes('<b role="status">${title}</b>') && posts.includes('class="notice" role="status"'), '空态/notice role=status');
ok(posts.includes('target="_blank" rel="noopener noreferrer"'), '行/升级链接新开+rel');
ok(posts.includes('alt="">'), '行缩略图装饰 alt 空');
ok(view.includes('aria-label="${en?\'Previous\':\'上一个\'}"'), '产品轨按钮 aria-label');
ok(hover.includes("panel.dataset.xamUi='creator-panel'"), 'dock 面板标识');
ok(!/tabindex|autofocus/.test(hover), 'dock 面板本身不可聚焦不夺焦');

/* ---- round5 A 修复静态锁 ---- */
ok(posts.includes("if(e.key==='Escape'){e.stopPropagation();hide();return;}"), '图表点 Esc 只关 tip 一层');
ok((posts.match(/e\.isTrusted===false\|\|e\.isComposing\|\|e\.defaultPrevented/g) || []).length === 2, 'tip/点 Esc 合成+IME+已处理守卫');
ok(posts.includes('active?.focus({preventScroll:true})'), 'tip Esc 回焦防空');
ok((posts.match(/if\(e\.isTrusted===false\)return;/g) || []).length === 4, 'posts 四处按钮合成守卫（timing/空态/nav + modes 内联）');
ok(posts.includes('b.onclick=e=>{if(e.isTrusted===false)return;switchTo(i);}'), 'modes 合成守卫');
ok(hover.includes('b.onclick=e=>{if(e.isTrusted===false)return;rail.scrollBy'), '产品轨合成守卫');
ok(posts.includes('show(target); // 不走合成 tab.click()'), '空态直调 show 不被合成守卫误拦');
ok(!/^\s*tab\.click\(\);/m.test(posts), '无合成 tab.click() 代码残留');
ok(posts.includes("point(i)+' role=\"img\"'"), 'Mix numbers role=img');
ok(posts.includes('fill="none" aria-hidden="true"><path d="${paths[i]}"'), '行 stats 装饰 svg aria-hidden');
ok(posts.includes('<i aria-hidden="true">✦</i>'), 'related 装饰星号 aria-hidden');
ok(posts.includes('inMetrics||!!active&&section.contains(active)'), 'update 焦点回退判定（区分 metrics/section）');
ok(posts.includes('target&&!target.disabled?target:'), 'update 回退避开 disabled mode');

/* ---- fake DOM 行为测 ---- */
class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase(); this.children = []; this.dataset = {};
    this.attrs = {}; this.style = { setProperty() {} }; this.classList = { toggle() {} };
    this._qs = {}; this._qsa = {}; this.focused = 0; this.hidden = false;
    this.offsetWidth = 100; this.offsetHeight = 40; this.disabled = false;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  append(c) { this.children.push(c); return c; }
  replaceChildren() { this.children = []; }
  contains(el) { return !!el && (el === this || this.children.some((c) => c.contains && c.contains(el))); }
  focus() { this.focused++; }
  querySelector(sel) { return this._qs[sel] || null; }
  querySelectorAll(sel) { return this._qsa[sel] || []; }
  getBoundingClientRect() { return { top: 100, left: 0, width: 200, height: 50, bottom: 150, right: 200 }; }
  matches() { return false; }
  closest() { return null; }
  getRootNode() { return { host: null }; }
}
const created = [];
const ctx = { console, Intl, setTimeout, clearTimeout, URL, innerHeight: 900,
  document: { createElement: (t) => { const e = new El(t); created.push(e); return e; } } };
ctx.globalThis = ctx; ctx.window = ctx;
ctx.XAM = { xbti: { escape: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    asset: (p) => 'chrome-extension://x/' + p },
  proView: { PRO_MASCOT_SVG: '<svg aria-hidden="true"></svg>' },
  tz: { isValidTimezone: () => false, postingCell: () => 0 } };
vm.createContext(ctx);
vm.runInContext(posts, ctx, { filename: 'posts.js' });
const drawPosts = ctx.XAM.xbti.drawPosts;
ok(typeof drawPosts === 'function', 'drawPosts 暴露');

const tabs = ['hot', 'latest', 'related'].map((k) => { const b = new El('button'); b.dataset.tab = k; return b; });
const section = new El('section');
const metrics = new El('div'); const chart = new El('div');
const modeBtns = [0, 1, 2].map((i) => { const b = new El('button'); b.dataset.mode = String(i); return b; });
const toggle = new El('button'); const spirit = new El('i'); const emptyBtn = new El('button');
chart._qs = { '.numbers': new El('div'), '.timing-title button': toggle };
metrics._qs = { '.chart': chart }; metrics._qsa = { button: modeBtns };
metrics.children = [...modeBtns, chart];
metrics.replaceChildren = () => { metrics.children = [...modeBtns, chart]; }; // 真 DOM innerHTML 重建等价
section._qs = { '.spirit': spirit, button: emptyBtn };
let points = [];
function setPoints(count) {
  points = Array.from({ length: count }, (_, i) => { const p = new El('i'); p.dataset.chartPoint = String(i); return p; });
  chart._qsa = { '[data-chart-point]': points, '.heat i,.slot-bars i': [] };
}
setPoints(2);
const shadow = { activeElement: null, innerHTML: '', addEventListener() {},
  querySelector(sel) {
    if (sel === 'section') return section;
    if (sel === '.performance') return metrics;
    let m = sel.match(/data-tab="?(\w+)"?/); if (m) return tabs.find((t) => t.dataset.tab === m[1]) || null;
    m = sel.match(/data-mode="(\d)"/); if (m) return modeBtns[+m[1]];
    if (sel.includes('aria-pressed')) return modeBtns.find((b) => b.attrs['aria-pressed'] === 'true') || null;
    return null;
  },
  querySelectorAll(sel) { return sel === 'nav button' ? tabs : []; } };
let pro = false;
const api = { lang: () => 'zh', isDark: () => false,
  membership: { active: () => pro }, feedZone: () => 'Asia/Shanghai' };
const now = Date.now();
const row = { id: '1', authorHandle: 'someone', createdAt: now - 3600000, text: 'hello post',
  views: 100, replies: 2, likes: 3, mediaItems: [{ url: 'https://pbs.twimg.com/media/A.jpg' }] };
const perf = { count: 2, windowDays: 30, views: [10, 20], average: 15, median: 15, engagement: 5,
  hours: Array(24).fill(1), types: [1, 1, 0],
  slots: Array.from({ length: 12 }, () => ({ count: 6, median: 100, engagement: 5 })) };
const data = { posts: [row], performance: perf };

const view2 = drawPosts({ attachShadow: () => shadow, isConnected: true }, api, null, 'someone',
  async () => ({ rows: [] }));
ok(shadow.innerHTML.includes('data-tab="hot"') && shadow.innerHTML.includes('近期热门'), '三 tab 渲染');
ok(tabs[0].attrs['aria-pressed'] === 'true' && tabs[2].attrs['aria-pressed'] === 'false', '初始 aria-pressed=hot');
ok(section.attrs['aria-busy'] === 'true' && section.innerHTML.includes('aria-hidden="true"'), '等待骨架 aria-busy+aria-hidden');
/* 合成 tab 点击被拦、真实点击生效 */
tabs[2].onclick({ isTrusted: false });
ok(tabs[0].attrs['aria-pressed'] === 'true', '合成 tab 点击不切换');
shadow.activeElement = tabs[2];
tabs[2].onclick({ isTrusted: true });
ok(tabs[2].attrs['aria-pressed'] === 'true', '真实 tab 点击切换 related');
/* update：非 Pro related 升级条；焦点在 tab 上不被回退逻辑抢 */
view2.update(data);
ok(section.innerHTML.includes('开通 Pro') && section.innerHTML.includes('https://xhelper.yoxp.com/pricing'), '升级条渲染+定价链');
ok(section.innerHTML.includes('<svg aria-hidden="true"></svg>'), '升级条吉祥物装饰');
ok(tabs[2].focused === 0, '焦点在 tab 时 update 不抢焦');
ok(section.attrs['aria-busy'] === 'false', '数据到 aria-busy=false');
/* 热门行 */
tabs[0].onclick({ isTrusted: true });
ok(section.innerHTML.includes('class="row"') && section.innerHTML.includes('hello post'), '帖子行渲染');
ok(section.innerHTML.includes('aria-hidden="true"><path'), '行 stats svg 装饰');
ok(section.innerHTML.includes('alt=""'), '行缩略图 alt 空');
/* update 焦点回退：section 内 / metrics 内 */
const rowEl = new El('a'); section.children = [rowEl]; shadow.activeElement = rowEl;
view2.update(data);
ok(tabs[0].focused === 1, 'section 焦点被重绘销毁→回退当前 tab');
shadow.activeElement = modeBtns[0];
view2.update(data);
ok(modeBtns[0].focused === 1, 'metrics 焦点被重绘销毁→回退对应 mode');
shadow.activeElement = null;
/* 图表点/tip Esc 分层 */
const tip = created[created.length - 1];
points[0].onfocus();
ok(tip.hidden === false, '图表点聚焦显示 tip');
let stopped = 0; const esc = (extra) => Object.assign(
  { key: 'Escape', isTrusted: true, stopPropagation() { stopped++; } }, extra);
points[0].onkeydown(esc({ isTrusted: false }));
ok(tip.hidden === false && stopped === 0, '合成 Esc 不关 tip');
points[0].onkeydown(esc({ isComposing: true }));
ok(tip.hidden === false && stopped === 0, 'IME Esc 不关 tip');
points[0].onkeydown(esc({ defaultPrevented: true }));
ok(tip.hidden === false && stopped === 0, '已处理 Esc 不关 tip');
points[0].onkeydown(esc());
ok(tip.hidden === true && stopped === 1, '真实 Esc 关 tip 且 stopPropagation 只关一层');
points[0].onfocus();
tip.onkeydown(esc({ isTrusted: false }));
ok(tip.hidden === false && stopped === 1, '合成 Esc 在 tip 内不关');
const pointFocused = points[0].focused;
tip.onkeydown(esc());
ok(tip.hidden === true && stopped === 2 && points[0].focused === pointFocused + 1, 'tip Esc 关层+回焦图表点');
/* modes 合成守卫 + Mix role=img + timing 守卫/回焦 */
pro = true; setPoints(2); view2.update(data);
modeBtns[2].onclick({ isTrusted: false });
ok(modeBtns[0].attrs['aria-pressed'] === 'true', '合成 mode 点击不切换');
setPoints(3); modeBtns[2].onclick({ isTrusted: true });
ok(modeBtns[2].attrs['aria-pressed'] === 'true', '真实 mode 点击切换 Mix');
ok((chart.innerHTML.match(/role="img"/g) || []).length >= 3, 'Mix numbers/条 role=img');
setPoints(0); modeBtns[1].onclick({ isTrusted: true });
ok(modeBtns[1].attrs['aria-pressed'] === 'true' && typeof toggle.onclick === 'function', 'Timing 模式+切换按钮绑定');
const chartHtml = chart.innerHTML, toggleFocused = toggle.focused;
toggle.onclick({ isTrusted: false });
ok(chart.innerHTML === chartHtml && toggle.focused === toggleFocused, '合成 timing 点击不切换不回焦');
toggle.onclick({ isTrusted: true });
ok(toggle.focused === toggleFocused + 1, '真实 timing 切换后回焦自身');
/* 空态按钮合成守卫 + 真实点击直调 show 回焦目标 tab */
pro = false; shadow.activeElement = null;
tabs[0].onclick({ isTrusted: true });
view2.update({ posts: [{ id: '2', authorHandle: 'someone', createdAt: now - 40 * 86400000,
  text: 'old post', views: 0, replies: 0, likes: 0, mediaItems: [] }] });
ok(section.innerHTML.includes('feed-empty') && section.innerHTML.includes('role="status"'), '空态渲染 role=status');
ok(section.innerHTML.includes('看看最新发布'), '空态目标按钮文案');
emptyBtn.onclick({ isTrusted: false });
ok(tabs[0].attrs['aria-pressed'] === 'true', '合成空态点击不切换');
const latestFocused = tabs[1].focused;
emptyBtn.onclick({ isTrusted: true });
ok(tabs[1].attrs['aria-pressed'] === 'true' && section.innerHTML.includes('old post'), '空态真实点击切到 latest 行');
ok(tabs[1].focused === latestFocused + 1, '空态点击回焦目标 tab');

console.log('\nround5a: ' + n + ' 通过, 0 失败');
