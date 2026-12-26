// 回归：滚动仍卡顿（2026-12-25 Stone 实测，r42 修一轮不够）第三十二轮 D。
// 量化探针（基线 71422b3）：常驻 CSS 无限动画声明 workbench 73 /
// ai-sprite-front 30 / reply-review 13；backdrop-filter 全仓 31 处
// （tip blur14、整屏遮罩 blur5-6）；大面板 box-shadow 模糊 28-60px；
// will-change 仅 9 处且为瞬态元素（非滥用）；800ms tick 约 17 个
// 常驻任务中多路每轮 rect/getComputedStyle 强制布局；content 写 DOM
// 后 follower 同帧逐条 rect 读。根治：中央滚动状态持续 70ms 后降级
// （暂停自有动画/停毛玻璃/降大阴影，停滚 180ms 恢复，静止态不变）、
// tick 滚动期顺延停滚补跑、peek 250ms 定位跳过、scanTask 同帧错峰。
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
console.log('\n== 滚动卡顿 r32d ==');

t('量化探针：常驻无限动画/backdrop 规模（降级对象真实存在）', () => {
  const inf = (p) => (read(p).match(/animation\s*:[^;{}]*infinite/g) || []).length;
  assert.ok(inf('src/workbench.css') >= 60, 'workbench 无限动画 ' + inf('src/workbench.css'));
  assert.ok(inf('src/ai-sprite-front.css') >= 25, 'sprite 无限动画 ' + inf('src/ai-sprite-front.css'));
  assert.ok(inf('src/reply-review.css') >= 10, 'reply 无限动画 ' + inf('src/reply-review.css'));
  const bd = ['src/workbench.css', 'src/reply-review.css', 'src/share-poster.css', 'src/tooltip-core.js']
    .reduce((n, p) => n + (read(p).match(/backdrop-filter/g) || []).length, 0);
  assert.ok(bd >= 15, 'backdrop-filter ' + bd);
  // will-change 非滥用：常驻 CSS 合计个位数，不做无谓改动
  const wc = ['src/workbench.css', 'src/ai-sprite-front.css', 'src/reply-review.css']
    .reduce((n, p) => n + (read(p).match(/will-change/g) || []).length, 0);
  assert.ok(wc <= 10, 'will-change ' + wc);
});

function loadSettings() {
  let now = 1000000;
  const timers = new Map(); let timerSeq = 0;
  const intervals = new Map(); let ivSeq = 0;
  const winListeners = {}; const docListeners = {};
  const attrs = {}; const appended = [];
  const documentElement = {
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
    getAttribute: (k) => attrs[k] || null,
    appendChild: (el) => { appended.push(el); return el; },
  };
  const rafQueue = [];
  const sb = {
    navigator: { language: 'zh' }, console, location: { pathname: '/home' },
    Date: { now: () => now },
    document: {
      documentElement, visibilityState: 'visible',
      addEventListener: (type, fn) => { (docListeners[type] = docListeners[type] || []).push(fn); },
      createElement: () => ({ setAttribute() {}, style: {} }),
      getElementById: (id) => appended.find((e) => e.id === id) || null,
    },
    addEventListener: (type, fn, opts) => { (winListeners[type] = winListeners[type] || []).push({ fn, opts }); },
    setTimeout: (fn, ms) => { const id = ++timerSeq; timers.set(id, { fn, at: now + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => { const id = ++ivSeq; intervals.set(id, { fn, ms }); return id; },
    clearInterval: (id) => intervals.delete(id),
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    MutationObserver: class { observe() {} disconnect() {} },
    chrome: { runtime: {}, storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } } },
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
  const frame = (ts) => { const q = rafQueue.splice(0); q.forEach((fn) => fn(ts)); };
  return { sb, attrs, appended, intervals, advance, fire, frame, winListeners, setNow: (v) => { now = v; }, getNow: () => now };
}

t('持续滚动 70ms 后降级、停滚 180ms 恢复，样式只注入一份', () => {
  const h = loadSettings();
  assert.strictEqual(h.appended.filter((e) => e.id === 'xam-scroll-perf').length, 1);
  h.fire('scroll');
  assert.ok(h.sb.XAM.isScrolling(), '滚动状态未激活');
  assert.ok(!h.attrs['data-xam-scrolling'], '首帧即降级（应等持续滚动）');
  // 第三十三轮 B：持续滚动须活动跨度+次数达门槛（旧场景两次稀疏
  // scroll 即降级正是短滚闪降级缺陷，见 test_scroll_degrade_r33b）
  for (let i = 0; i < 6; i++) { h.advance(16); h.fire('scroll'); }
  assert.strictEqual(h.attrs['data-xam-scrolling'], '1', '持续滚动未降级');
  h.advance(100); h.fire('scroll'); // 连滚不断档
  assert.strictEqual(h.attrs['data-xam-scrolling'], '1');
  h.advance(300);
  assert.ok(!h.attrs['data-xam-scrolling'], '停滚未恢复');
  assert.ok(!h.sb.XAM.isScrolling());
  assert.strictEqual(h.appended.filter((e) => e.id === 'xam-scroll-perf').length, 1, '降级样式重复注入');
});

t('短 flick 不降级、合成 scroll/wheel 不降级', () => {
  const h = loadSettings();
  h.fire('scroll'); h.advance(30);
  h.advance(300);
  assert.ok(!h.attrs['data-xam-scrolling'], '短 flick 被降级');
  h.fire('scroll', { isTrusted: false, type: 'scroll' });
  h.fire('wheel', { isTrusted: false, type: 'wheel' });
  h.advance(500);
  assert.ok(!h.sb.XAM.isScrolling(), '合成事件激活滚动状态');
  assert.ok(!h.attrs['data-xam-scrolling']);
});

t('降级 CSS：暂停动画/停毛玻璃/阴影不降级防闪烁，覆盖常驻根与每帖装饰', () => {
  const h = loadSettings();
  const css = h.sb.XAM.scrollPerfCss;
  assert.ok(css.includes('animation-play-state:paused!important'));
  assert.ok(css.includes('backdrop-filter:none!important'));
  assert.ok(!css.includes('--xam-scroll-shadow:'),'阴影不降级防闪烁');
  for (const sel of ['.xwb-root', '.xf-root', '#xam-rv-root', '[data-xam-author-card]', '.xam-feed-write-btn', '.xwb-tip-layer', '#xam-tt', '.xgpla-hud']) {
    assert.ok(css.includes(sel), '降级选择器缺 ' + sel);
  }
  assert.ok(css.includes('--xam-scroll-anim:paused'));
  assert.ok(css.includes('--xam-scroll-backdrop:none'));
  // 静止态视觉口径不变：原 CSS 大阴影/动画声明未被改动
  assert.ok(read('src/workbench.css').includes('.xwb-card{width:340px'));
  assert.ok(read('src/workbench.css').includes('box-shadow:0 8px 28px rgba(0,0,0,.18)'));
  assert.ok(read('src/ai-sprite-front.css').includes('box-shadow:0 12px 34px rgba(0,0,0,.22)'));
});

t('shadow 常驻件经继承变量同步降级（update-peek/潮汐/tip）', () => {
  assert.ok(read('src/update-peek.js').includes('animation-play-state: var(--xam-scroll-anim, running)'));
  assert.ok(read('src/store-adapter.js').includes('animation-play-state:var(--xam-scroll-anim,running)'));
  assert.ok(read('src/store-adapter.js').includes('backdrop-filter: var(--xam-scroll-backdrop, blur(14px) saturate(1.4))'));
});

t('tick 滚动期顺延、停滚立即补跑、长滚超 3s 放行防饿死', () => {
  const h = loadSettings();
  let ticks = 0;
  h.sb.XAM.onTick(() => { ticks++; }, 800);
  const dispatch = [...h.intervals.values()][0].fn;
  h.advance(900); dispatch();
  assert.strictEqual(ticks, 1, '静止态 tick 未跑');
  // 滚动中到期：顺延
  h.fire('scroll'); h.advance(900); h.fire('scroll'); dispatch();
  assert.strictEqual(ticks, 1, '滚动期 tick 未顺延');
  // 停滚：scrollEndHook 立即补跑（不等下一 800ms 网格）
  h.advance(300);
  assert.strictEqual(ticks, 2, '停滚未补跑 tick');
  // 长滚：持续滚动超过上限后放行一轮
  h.fire('scroll');
  for (let i = 0; i < 8; i++) { h.advance(500); h.fire('scroll'); dispatch(); }
  assert.ok(ticks >= 3, '长滚 tick 饿死，ticks=' + ticks);
  h.advance(300);
});

t('scanTask 同帧错峰：follower 顺延一帧，content 当帧', () => {
  const h = loadSettings();
  const order = [];
  h.sb.XAM.scanTask('content', () => order.push('content'), 0, new Set([{ id: 1 }]), () => 0);
  h.sb.XAM.scanTask('follower', () => order.push('follower'), 0, new Set([{ id: 1 }]), () => 0);
  h.advance(1); // 两路 timer 到期，各排 rAF
  h.frame(1000); // 同一帧：content 跑，follower 顺延
  assert.deepStrictEqual(order, ['content'], '同帧未错峰 ' + order);
  h.frame(1016);
  assert.deepStrictEqual(order, ['content', 'follower']);
});

t('peek 250ms 定位与 rewards 巡检滚动期跳过', () => {
  const wb = read('src/workbench.js');
  const rv = read('src/reply-review.js');
  assert.ok(wb.includes('G.XAM.isScrolling()) return; positionHotPeek();')); // r33b 宿主摘除自停在前
  assert.ok(rv.includes('window.XAM.isScrolling()) return; positionPeek(host);'));
  assert.ok(wb.includes('G.XAM.isScrolling()) return; // 第三十二轮 D：滚动期不读 main innerText'));
});

t('滚动监听 passive+capture，不阻塞滚动', () => {
  const h = loadSettings();
  for (const type of ['scroll', 'wheel', 'touchmove']) {
    const ls = h.winListeners[type] || [];
    assert.ok(ls.length >= 1, type + ' 监听缺失');
    assert.ok(ls.every((l) => l.opts && l.opts.passive === true && l.opts.capture === true), type + ' 非 passive/capture');
  }
});

console.log(`\n滚动卡顿 r32d：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
