// 回归：滚动降级专项（第三十三轮 B，r46/0c39ad0 中央滚动状态降级）。
// 探针实证缺陷：①单次 scroll/稀疏两跳在停滚后仍挂降级闪烁（旧
// engage 只看 scrollActive）；②恢复定时器不重置，停滚后最迟 359ms
// 才恢复，scrollend 缩短被已挂定时器吞（210ms）；③ctrl+wheel 缩放/
// 双指捏合/自有面板与编辑区内滚动/边界空滚 wheel 全触发全局降级；
// ④暂停 * 冻入场动画（opacity:0 弹窗不可见）与 spinner，
// transition:none 杀 minicard/tip 过渡，embedded 无阴影卡被加阴影；
// ⑥setScrollDegraded 先改标志后写 DOM，失败不重试；peek/rewards
// 滚动跳过吞掉宿主摘除/路由离开的自停。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== 滚动降级 r33b ==');

function loadSettings(opts) {
  const o = opts || {};
  let now = 1000000;
  const timers = new Map(); let timerSeq = 0;
  const intervals = new Map(); let ivSeq = 0;
  const winListeners = {}; const docListeners = {};
  const attrs = {}; const appended = [];
  let failSetAttr = !!o.failSetAttr;
  const documentElement = {
    setAttribute: (k, v) => { if (failSetAttr) throw new Error('boom'); attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
    getAttribute: (k) => attrs[k] || null,
    appendChild: (el) => { appended.push(el); return el; },
  };
  const rafQueue = [];
  const sb = {
    navigator: { language: 'zh' }, console, location: { pathname: '/home' },
    Date: { now: () => now },
    document: {
      addEventListener: (type, fn) => { (docListeners[type] = docListeners[type] || []).push(fn); },
      createElement: () => ({ setAttribute() {}, style: {} }),
      getElementById: (id) => appended.find((e) => e.id === id) || null,
    },
    addEventListener: (type, fn, opts2) => { (winListeners[type] = winListeners[type] || []).push({ fn, opts: opts2 }); },
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, at: now + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => { const id = ++ivSeq; intervals.set(id, { fn, ms }); return id; },
    clearInterval: (id) => intervals.delete(id),
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    MutationObserver: class { observe() {} disconnect() {} },
    chrome: { runtime: {}, storage: { local: { get: (k, cb) => cb({}), set: (obj, cb) => cb && cb() }, onChanged: { addListener() {} } } },
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(read('src/settings.js'), sb);
  const advance = (ms) => {
    const target = now + ms;
    for (;;) {
      let next = null;
      for (const [id, tm] of timers) if (tm.at <= target && (!next || tm.at < next.tm.at)) next = { id, tm };
      if (!next) break;
      timers.delete(next.id); now = next.tm.at; next.tm.fn();
    }
    now = target;
  };
  const fire = (type, ev) => (winListeners[type] || []).forEach((l) => l.fn(ev || { isTrusted: true, type }));
  const scrollFor = (ms, step) => { const st = step || 16; for (let e = 0; e < ms; e += st) { fire('scroll'); advance(st); } };
  return { sb, attrs, appended, intervals, advance, fire, scrollFor, winListeners, docListeners,
    setFailSetAttr: (v) => { failSetAttr = v; }, pendingTimers: () => timers.size };
}
const degraded = (h) => h.attrs['data-xam-scrolling'] === '1';

t('短滚不闪降级：单次 scroll / 稀疏两跳 / 60ms flick 全程不挂属性', () => {
  let h = loadSettings();
  h.fire('scroll');
  for (let i = 0; i < 40; i++) { h.advance(10); assert.ok(!degraded(h), '单次 scroll 挂了降级 @' + i * 10); }
  h = loadSettings();
  h.fire('scroll'); h.advance(170); h.fire('scroll'); // 稀疏两跳
  for (let i = 0; i < 40; i++) { h.advance(10); assert.ok(!degraded(h), '稀疏两跳挂了降级'); }
  h = loadSettings();
  h.scrollFor(48); // 约 48ms flick
  for (let i = 0; i < 40; i++) { h.advance(10); assert.ok(!degraded(h), '短 flick 挂了降级'); }
});









t('CSS 豁免入场/spinner、还原过渡、embedded 无阴影、通用 shadow 变量', () => {
  const h = loadSettings();
  const css = h.sb.XAM.scrollPerfCss;
  assert.ok(css.includes('--xam-scroll-backdrop-off:none'));
  assert.ok(!css.includes('--xam-scroll-shadow:'),'阴影不降级防闪烁');
  const pauseAt = css.indexOf('animation-play-state:paused!important');
  const exemptAt = css.indexOf('animation-play-state:running!important');
  assert.ok(pauseAt >= 0 && exemptAt > pauseAt, '豁免规则须在暂停规则之后');
  for (const sel of ['.xexp-mask', '.xwb-hotpeek', '.xf-quote', '.xf-spin', '.xwb-break-spin',
    '.xam-rv-scan-copy i', '.rg-cast-spin', '.is-syncing svg', '.spinning svg',
    '#xam-rv-root .xam-rv-modal', '#xam-tt']) {
    assert.ok(css.slice(exemptAt - 1400, exemptAt).includes(sel), '豁免缺 ' + sel); // 第三十五轮 B：豁免列表补齐后超 600 字符窗口
  }
  assert.ok(css.includes('.xwb-minicard{transition:transform 85ms ease-out!important}'));
  assert.ok(css.includes('.xwb-tip-layer{transition:opacity .14s ease,transform .14s ease!important}'));
  assert.ok(!css.includes('box-shadow:0 2px 8px'),'滚动期不改阴影');
  // 静止态口径不变
  assert.ok(read('src/workbench.css').includes('.xwb-minicard{position:relative'));
});


t('peek/rewards 自停不被滚动跳过吞掉', () => {
  const wb = read('src/workbench.js');
  const rv = read('src/reply-review.js');
  assert.ok(wb.includes('hotPeekEl.isConnected === false) { positionHotPeek(); return; }'));
  assert.ok(rv.includes('host.isConnected === false) { positionPeek(host); return; }'));
  const checkAt = wb.indexOf('const watchStartedAt = Date.now();');
  const skipAt = wb.indexOf('滚动期不读 main innerText', checkAt);
  assert.ok(checkAt > 0 && skipAt > checkAt);
  assert.ok(wb.slice(checkAt, skipAt).includes("location.pathname || '') !== path"), 'rewards 路由检查须在滚动跳过之前');
  assert.ok(wb.slice(checkAt, skipAt).includes('45000'), 'rewards 缺墙钟上限');
});

t('监听 passive+capture 且含 pagehide，合成事件不触发', () => {
  const h = loadSettings();
  for (const type of ['scroll', 'wheel', 'touchmove', 'scrollend']) {
    const ls = h.winListeners[type] || [];
    assert.ok(ls.length >= 1 && ls.every((l) => l.opts && l.opts.passive === true && l.opts.capture === true), type);
  }
  assert.ok((h.winListeners.pagehide || []).length >= 1);
  for (let i = 0; i < 20; i++) { h.fire('scroll', { isTrusted: false, type: 'scroll' }); h.advance(16); }
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), '合成 scroll 触发降级');
});

console.log(`\n滚动降级 r33b：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
