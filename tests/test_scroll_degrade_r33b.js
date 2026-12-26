// 回归：滚动降级专项（第三十三轮 B，r46/0c39ad0 中央滚动状态降级）。
// 探针实证缺陷：①单次 scroll/稀疏两跳在停滚后仍挂降级闪烁（旧
// engage 只看 scrollActive）；②恢复定时器不重置，停滚后最迟 359ms
// 才恢复，scrollend 缩短被已挂定时器吞（210ms）；③ctrl+wheel 缩放/
// 双指捏合/自有面板与编辑区内滚动/边界空滚 wheel 全触发全局降级；
// ④暂停 * 冻入场动画（opacity:0 弹窗不可见）与 spinner，
// transition:none 杀 minicard/tip 过渡，embedded 无阴影卡被加阴影；
// ⑤payout/author-insights/pro dialog shadow 无限动画与毛玻璃无同步；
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
      documentElement, visibilityState: 'visible',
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

t('持续滚动降级、停滚恰 180ms 恢复（非旧版最迟 359ms）', () => {
  const h = loadSettings();
  h.scrollFor(320);
  assert.ok(degraded(h), '持续滚动未降级');
  h.advance(163); // 距最后 scroll 约 179ms（scrollFor 末尾多走一步 16）
  assert.ok(degraded(h), '恢复过早');
  h.advance(2);
  assert.ok(!degraded(h), '停滚 180ms 未恢复');
  assert.ok(!h.sb.XAM.isScrolling());
});

t('scrollend 同容器缩短恢复至 80ms，异容器不缩短', () => {
  let h = loadSettings();
  const targetA = { closest: () => null };
  for (let i = 0; i < 20; i++) { h.fire('scroll', { isTrusted: true, type: 'scroll', target: targetA }); h.advance(16); }
  assert.ok(degraded(h));
  h.fire('scrollend', { isTrusted: true, type: 'scrollend', target: targetA });
  h.advance(79); assert.ok(degraded(h), 'scrollend 后恢复过早');
  h.advance(2); assert.ok(!degraded(h), 'scrollend 后 80ms 未恢复');
  h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('scroll', { isTrusted: true, type: 'scroll', target: targetA }); h.advance(16); }
  h.fire('scrollend', { isTrusted: true, type: 'scrollend', target: { closest: () => null } });
  h.advance(100); assert.ok(degraded(h), '异容器 scrollend 缩短了恢复');
  h.advance(100); assert.ok(!degraded(h));
});

t('误触过滤：ctrl+wheel/捏合/自有面板/编辑区/边界空滚不降级', () => {
  let h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('wheel', { isTrusted: true, type: 'wheel', ctrlKey: true, deltaY: -100 }); h.advance(16); }
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), 'ctrl+wheel 缩放触发降级');
  h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('touchmove', { isTrusted: true, type: 'touchmove', touches: [{}, {}] }); h.advance(16); }
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), '双指捏合触发降级');
  h = loadSettings();
  const owned = { closest: (sel) => (sel.includes('data-xam-owned') ? {} : null) };
  for (let i = 0; i < 20; i++) { h.fire('scroll', { isTrusted: true, type: 'scroll', target: owned }); h.advance(16); }
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), '自有面板内滚动触发全局降级');
  h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('wheel', { isTrusted: true, type: 'wheel', deltaX: 100, deltaY: 0 }); h.advance(16); }
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), '横向 wheel 触发降级');
  h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 }); h.advance(16); }
  assert.ok(!degraded(h), '无 scroll 的边界空滚 wheel 挂降级');
  assert.ok(h.sb.XAM.isScrolling(), 'wheel 预热 isScrolling 应保留（tick 顺延）');
  // 真滚页面：wheel 后 scroll 事件照常降级
  h.scrollFor(160);
  assert.ok(degraded(h), 'wheel+scroll 真滚未降级');
});

t('键盘/触摸真滚：scroll 事件驱动降级，单指 touchmove+scroll 亦然', () => {
  const h = loadSettings();
  for (let i = 0; i < 20; i++) { h.fire('touchmove', { isTrusted: true, type: 'touchmove', touches: [{}] }); h.fire('scroll'); h.advance(16); }
  assert.ok(degraded(h), '触摸滚动未降级');
  h.advance(300); assert.ok(!degraded(h));
  // 键盘单次跳滚（一个 scroll）不闪，连续平滑滚降级
  h.fire('scroll'); h.advance(300); assert.ok(!degraded(h), '键盘单跳闪降级');
  h.scrollFor(200); assert.ok(degraded(h), '键盘连续滚未降级');
});

t('快速启停：恢复后立即再滚重新走门槛，不残留不粘连', () => {
  const h = loadSettings();
  h.scrollFor(200); assert.ok(degraded(h));
  h.advance(200); assert.ok(!degraded(h));
  h.fire('scroll'); h.advance(30);
  assert.ok(!degraded(h), '再滚首帧即降级');
  h.scrollFor(160); assert.ok(degraded(h), '再滚持续未降级');
  h.advance(200); assert.ok(!degraded(h) && !h.sb.XAM.isScrolling());
  assert.strictEqual(h.pendingTimers(), 0, '停滚后残留定时器 ' + h.pendingTimers());
});

t('写 DOM 失败不改标志、滚动期内重试成功；pagehide 结束状态', () => {
  const h = loadSettings({ failSetAttr: true });
  h.scrollFor(160);
  assert.ok(!degraded(h), '写失败却挂了属性');
  h.setFailSetAttr(false);
  h.scrollFor(80);
  assert.ok(degraded(h), '写恢复后未重试降级');
  h.fire('pagehide', { isTrusted: true, type: 'pagehide' });
  assert.ok(!degraded(h) && !h.sb.XAM.isScrolling(), 'pagehide 未结束降级状态');
});

t('旧版残留样式同步新 CSS，不重复注入', () => {
  const h = loadSettings();
  const st = h.appended.find((e) => e.id === 'xam-scroll-perf');
  assert.ok(st);
  st.textContent = 'old';
  h.scrollFor(200);
  assert.strictEqual(st.textContent, h.sb.XAM.scrollPerfCss, '残留旧样式未同步');
  assert.strictEqual(h.appended.filter((e) => e.id === 'xam-scroll-perf').length, 1);
});

t('tick 顺延不饿死不重复：停滚补一轮、长滚放行、补跑后不连发', () => {
  const h = loadSettings();
  let ticks = 0;
  h.sb.XAM.onTick(() => { ticks++; }, 800);
  const dispatch = [...h.intervals.values()][0].fn;
  h.advance(900); dispatch(); assert.strictEqual(ticks, 1);
  h.scrollFor(200);
  h.advance(700); h.fire('scroll'); dispatch();
  assert.strictEqual(ticks, 1, '滚动期未顺延');
  h.advance(300);
  assert.strictEqual(ticks, 2, '停滚未补跑');
  dispatch(); dispatch();
  assert.strictEqual(ticks, 2, '补跑后重复连发');
  // 长滚 >3s 放行
  for (let i = 0; i < 10; i++) { h.scrollFor(400); dispatch(); }
  assert.ok(ticks >= 3, '长滚 tick 饿死 ticks=' + ticks);
  h.advance(300);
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
    '#xam-rv-root .xam-rv-modal', '#xam-tt', '.xsp-backdrop']) {
    assert.ok(css.slice(exemptAt - 1400, exemptAt).includes(sel), '豁免缺 ' + sel); // 第三十五轮 B：豁免列表补齐后超 600 字符窗口
  }
  assert.ok(css.includes('.xwb-minicard{transition:transform 85ms ease-out!important}'));
  assert.ok(css.includes('.xwb-tip-layer{transition:opacity .14s ease,transform .14s ease!important}'));
  assert.ok(!css.includes('box-shadow:0 2px 8px'),'滚动期不改阴影');
  // 静止态口径不变
  assert.ok(read('src/workbench.css').includes('.xwb-minicard{position:relative'));
});

t('shadow 同步补齐：payout/author-insights/pro dialog/update-peek 入场', () => {
  const payout = read('src/payout-history.js');
  assert.ok(payout.includes('.pc-bd *, .pc-bd *::before, .pc-bd *::after { animation-play-state: var(--xam-scroll-anim, running); }'));
  assert.ok(payout.includes('backdrop-filter: var(--xam-scroll-backdrop-off, blur(4px))'));
  assert.ok(payout.includes('box-shadow: var(--xam-scroll-shadow, 0 24px 64px'));
  assert.ok(!payout.includes('.pc-bd, .pc-bd *'), 'pc-bd 自身入场 fade 不应暂停');
  assert.ok(read('src/author-profile-insights.js').includes('animation-play-state:var(--xam-scroll-anim,running)'));
  const dialog = read('src/pro/post-tracking/dialog.js');
  assert.ok(dialog.includes('backdrop-filter:var(--xam-scroll-backdrop-off,blur(2px))'));
  assert.ok(dialog.includes('.ghost{animation:tracking-shimmer 1.35s ease-in-out infinite;animation-play-state:var(--xam-scroll-anim,running)}'));
  assert.ok(!/\.pending:before\{[^}]*--xam-scroll/.test(dialog), 'dialog spinner 不应暂停');
  assert.ok(read('src/update-peek.js').includes('.up-wrap :is(.up-card,.up-mini-ghost,.up-card-head,.up-card-notes,.up-card-actions,.up-card-foot) { animation-play-state: running; }'));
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
