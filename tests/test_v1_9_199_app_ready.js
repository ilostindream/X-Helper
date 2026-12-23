/* v1.9.199：X 主内容就绪门控 —— 启动页期间不挂载面板 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const readySrc = read('src/app-ready.js');
const wbJs = read('src/workbench.js');
const spJs = read('src/ai-sprite-front.js');
const i18n = require('./helpers/i18n.js').virtualSource();

/** 在受控 DOM/计时器环境下加载 app-ready.js */
function loadReady(opts) {
  opts = opts || {};
  const doc = {
    documentElement: { nodeType: 1 },
    getElementById: (id) => (opts.placeholder && id === 'placeholder' ? {} : null),
    querySelector: (sel) => (opts.main && sel.indexOf('primaryColumn') >= 0 ? {} : null)
  };
  class FakeObs {
    constructor(cb) { this.cb = cb; FakeObs.last = this; }
    observe() { this.observed = true; }
    disconnect() { this.disconnected = true; }
  }
  const timers = [];
  const ctx = {
    window: {},
    document: doc,
    MutationObserver: FakeObs,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Date: opts.Date || Date
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(readySrc, ctx);
  return { ctx, api: ctx.window.XAM.appReady, doc, timers, Obs: FakeObs };
}

ok('版本 1.9.199 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 199))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('manifest：app-ready.js 排在两个面板之前', () => {
  const list = mf.content_scripts.flatMap((s) => s.js || []); // 第五轮 B：app-ready 在 start、面板在 end，跨段顺序按拼接核
  const ar = list.indexOf('src/app-ready.js');
  assert.ok(ar >= 0, 'content script 缺 app-ready.js');
  assert.ok(ar < list.indexOf('src/ai-sprite-front.js'), '须早于小精灵');
  assert.ok(ar < list.indexOf('src/workbench.js'), '须早于工作台');
});

ok('判据：#placeholder 存在时不算就绪', () => {
  const env = loadReady({ placeholder: true });
  assert.strictEqual(env.api.isReady(), false, '启动页应为未就绪');
});

ok('判据：主栏出现即就绪', () => {
  const env = loadReady({ main: true });
  assert.strictEqual(env.api.isReady(), true, '主栏存在应为就绪');
});

ok('判据：启动页 + 主栏同时存在仍算未就绪（占位优先）', () => {
  const env = loadReady({ placeholder: true, main: true });
  assert.strictEqual(env.api.isReady(), false, '占位元素优先判未就绪');
});

ok('兜底：超过 10 秒即就绪，防止面板永不出', () => {
  const base = Date.now();
  let now = base;
  const FakeDate = function () { return now; };
  FakeDate.now = () => now;
  const env = loadReady({ Date: FakeDate }); // 加载时 startedAt = base
  assert.strictEqual(env.api.isReady(), false, '刚加载未超时');
  now = base + 10001;                        // 推进时间后应放行
  assert.strictEqual(env.api.isReady(), true, '超时后应放行');
  assert.strictEqual(env.api.maxWait, 10000);
});

ok('whenReady：就绪时同步执行回调', () => {
  const env = loadReady({ main: true });
  let called = 0;
  env.api.whenReady(() => { called++; });
  assert.strictEqual(called, 1);
});

ok('whenReady：未就绪时排队，主栏出现后触发', () => {
  const env = loadReady({ placeholder: true });
  let called = 0;
  env.api.whenReady(() => { called++; });
  assert.strictEqual(called, 0, '启动页不应执行');
  env.doc.getElementById = () => null;
  env.doc.querySelector = () => ({});
  env.Obs.last.cb();
  assert.strictEqual(called, 1, '主栏出现后应执行一次');
  assert.strictEqual(env.Obs.last.disconnected, true, '就绪后断开观察器');
});

ok('whenReady：多个回调只触发一次且不重复', () => {
  const env = loadReady({ placeholder: true });
  let a = 0, b = 0;
  env.api.whenReady(() => { a++; });
  env.api.whenReady(() => { b++; });
  env.doc.getElementById = () => null;
  env.doc.querySelector = () => ({});
  env.Obs.last.cb();
  env.Obs.last.cb();
  assert.strictEqual(a, 1);
  assert.strictEqual(b, 1);
});

ok('工作台：boot / open 都经门控且门控在 ensureRoot 之前', () => {
  assert.ok(wbJs.includes('function mountWhenReady(cb)'), '工作台有门控助手');
  const bootAt = wbJs.indexOf('function boot()');
  const seg = wbJs.slice(bootAt, bootAt + 300);
  assert.ok(seg.indexOf('mountWhenReady') < seg.indexOf('ensureRoot'), 'boot 门控先于挂载');
  const openAt = wbJs.indexOf('G.XAM.workbench.open =');
  const openSeg = wbJs.slice(openAt, openAt + 600);
  assert.ok(openSeg.indexOf('ensureRoot') >= 0 && openSeg.indexOf('document.body') >= 0, 'open 入口直达修复路径');
});

ok('小精灵：boot / hideDockForWorkbench 都经门控', () => {
  assert.ok(spJs.includes('function mountWhenReady(cb)'), '小精灵有门控助手');
  const hideAt = spJs.indexOf('function hideDockForWorkbench()');
  const hideSeg = spJs.slice(hideAt, hideAt + 220);
  assert.ok(hideSeg.indexOf('mountWhenReady') < hideSeg.indexOf('ensureRoot'), 'hideDock 门控先于挂载');
  const bootAt = spJs.indexOf('function boot()');
  assert.ok(spJs.slice(bootAt, bootAt + 300).indexOf('mountWhenReady') >= 0, 'boot 接入门控');
});

ok('门控纯本地：不发起网络请求', () => {
  assert.ok(!/fetch\(|XMLHttpRequest|\.get\(/.test(readySrc), '门控模块不得发请求');
});

ok('三语：199 更新说明 EN/JA 已补', () => {
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const key = '· X 启动页期间不再提前显示面板，等主内容加载完成后再出现';
  assert.ok(ctx.EN[key] && ctx.EN[key] !== key, 'EN 缺译文');
  assert.ok(ctx.JA[key] && ctx.JA[key] !== key, 'JA 缺译文');
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 199', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.199'));
  assert.ok(read('src/popup.js').includes("'v1.9.199'"));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
