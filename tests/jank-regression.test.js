// 第三十八轮 B 路：r54 三项卡顿改动专项回归（基线 aea8793）。
// 探针发现并修复的真实缺陷：
// 1. r54a follower-lens 观察器回调残留游离标识符「分配」→ 每批
//    ReferenceError 被总线吞掉，scheduleRender 永不触发，关注徽章
//    脏集渲染整路失效（只剩其它触发的全量）。
// 2. 装饰延后队列封顶丢新留旧：长滚队列满 200 后当前视口新帖被丢，
//    队列里多是已滚出/断开的旧帖，补齐时被过滤，视口帖等全量兜底。
// 3. 强制补齐窗 500ms 按调度时刻起算：补扫被 scanGuard/合并推迟超窗
//    即失效、整集重延后一轮 2.5s；且窗内无关脏批陪跑全装饰、全断开
//    空集也开窗。改强制集逐条消费、8s 过期、空集不开窗。
// 4. 已即时装饰的帖仍留在延后队列，停滚后重复补齐一轮。
// 5. scanTail trailing 定时器不随截止变化重排（停滚后拖满 1600ms），
//    即时跑尾巴不撤旧定时器（重复一轮且截止被推后）。
// 6. r54c pub-notice 入暂停根误伤 done 有限入场动画：shout 冻
//    opacity:0、actor 冻屏外，JS 3.4s 移除不等动画（reply-review
//    同名 rg-flight 同病）；sending/waiting 无限 halo 仍暂停。
// 7. dirtyArticles 备忘在计算前写入：文章页空集被备忘跨路由复用、
//    异常半成品毒化后续订阅者。改算完再备忘、文章页不备忘。
// 8. translate bioSeen 初值 false：禁用期残留 bio 块在非 profile
//    页永不清。初值 true 只多查首轮。
// 9. User-Name/time 节点缓存校验补 testid/锚点包含，回收改作他用失效。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const settings = read('src/settings.js');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== r38b 卡顿专项回归 ==');

t('follower 观察器回调无游离标识符，脏集命中真触发 scheduleRender', () => {
  const src = read('src/follower-lens.js');
  assert.ok(!src.includes('}分配'), '残留游离标识符');
  const seg = src.slice(src.indexOf('const REL ='), src.indexOf('/* ---------- 悬停详情卡'));
  let cb = null, rendered = null;
  const ctx = {
    S: { flEnabled: true },
    window: { XAM: { allOwnedMutations: () => false, dirtyArticles: () => new Set(['a']),
      observeMutations: (f) => { cb = f; } } },
    scheduleRender: (d) => { rendered = d; },
  };
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  const added = { nodeType: 1, className: '', matches: () => true, closest: () => null, querySelector: () => null };
  const target = { nodeType: 1, isConnected: true, closest: () => null };
  cb([{ target, addedNodes: [added], removedNodes: [] }]);
  assert.ok(rendered && rendered.has('a'), '命中未触发 scheduleRender（回调抛错被吞）');
});

function decorHarness() {
  const seg = content.slice(content.indexOf('const decorDeferred'),
    content.indexOf('function scan(dirty)'));
  let now = 100000, attr = '1';
  const timers = [], scans = [];
  const ctx = {
    document: { documentElement: { getAttribute: () => attr } },
    window: { XAM: { isScrolling: () => true } },
    decorMemo: new WeakMap(),
    scheduleScan: (d, dirty) => scans.push(dirty),
    setTimeout: (fn, ms) => { timers.push(fn); return timers.length; },
    Date: { now: () => now },
  };
  vm.createContext(ctx);
  vm.runInContext(seg + ';globalThis.__x={deferDecor,scrollDegrading,' +
    'get q(){return decorDeferred},get force(){return decorForceArts}};', ctx);
  return {
    x: ctx.__x, scans,
    art: (id) => ({ id, isConnected: true }),
    setAttr: (v) => { attr = v; },
    advance: (ms) => { now += ms; },
    runTimer: () => { const f = timers.shift(); assert.ok(f, '无待跑定时器'); f(); },
    timers,
  };
}

t('延后队列封顶淘汰最旧不丢新帖，重复延后只入队一次', () => {
  const h = decorHarness();
  const arts = [];
  for (let i = 0; i < 250; i++) { const a = h.art(i); arts.push(a); h.x.deferDecor(a); }
  assert.strictEqual(h.x.q.size, 200);
  assert.ok(h.x.q.has(arts[249]), '当前视口新帖被封顶丢弃');
  assert.ok(!h.x.q.has(arts[0]), '最旧帖未淘汰');
  h.x.deferDecor(arts[249]);
  assert.strictEqual(h.x.q.size, 200, '重复延后不应膨胀');
});

t('停滚补齐：降级期 tick 重排、停滚后整集补扫且登记强制集', () => {
  const h = decorHarness();
  const arts = [h.art(1), h.art(2), h.art(3)];
  arts.forEach((a) => h.x.deferDecor(a));
  h.runTimer(); // 仍降级且未满 2.5s → 重排
  assert.strictEqual(h.scans.length, 0);
  h.setAttr(null); h.advance(300);
  h.runTimer();
  assert.strictEqual(h.scans.length, 1);
  assert.strictEqual(h.scans[0].size, 3);
  assert.ok(h.x.force && arts.every((a) => h.x.force.has(a)), '强制集未登记补齐帖');
  assert.strictEqual(h.x.q.size, 0);
});

t('长滚最迟 2.5s 强制补齐（仍在降级也刷）', () => {
  const h = decorHarness();
  h.x.deferDecor(h.art(1));
  h.advance(2600);
  h.runTimer();
  assert.strictEqual(h.scans.length, 1, '长滚未强制补齐');
});

t('队列全断开：不补扫、不开强制窗', () => {
  const h = decorHarness();
  h.x.deferDecor({ id: 1, isConnected: false });
  h.setAttr(null);
  h.runTimer();
  assert.strictEqual(h.scans.length, 0);
  assert.strictEqual(h.x.force, null);
});

t('强制集逐条消费+已装饰出队（scan 内口径）', () => {
  assert.ok(content.includes('arts.some((a) => decorForceArts.has(a))'));
  assert.ok(content.includes('arts.forEach((a) => decorForceArts.delete(a));'));
  assert.ok(content.includes('decorDeferred.delete(art); // r38b 已即时装饰的帖出队'));
  assert.ok(!content.includes('decorForceUntil = Date.now() + 500'),
    '旧 500ms  blanket 强制窗不应残留');
});

t('scanTail 截止变化重排、即时跑尾巴撤旧 trailing', () => {
  assert.ok(content.includes('due !== scanTailDue'));
  assert.ok(content.includes('if (scanTailTimer) { clearTimeout(scanTailTimer); scanTailTimer = null; } // r38b 即时跑尾巴'));
  assert.ok(content.includes('tailMs') && content.includes('scrollDegrading()'), 'tailGap 阈值表 700/1600（S1-12）');
});

t('rg-flight done/sent 有限动画豁免，sending 无限 halo 仍暂停', () => {
  const exempt = settings.slice(settings.indexOf('.xwb-pub-notice) :is(.xexp-mask'),
    settings.indexOf('animation-play-state:running!important}',
      settings.indexOf('.xwb-pub-notice) :is(.xexp-mask')));
  for (const sel of ['.rg-flight[data-phase="done"]',
    '.rg-flight[data-phase="done"] .rg-flight-shout',
    '.rg-flight[data-phase="done"] .rg-flight-actor',
    '.rg-flight[data-phase="sent"] .work-spirit', '.cp-spin,']) {
    assert.ok(exempt.includes(sel), '豁免名单缺 ' + sel);
  }
  assert.ok(!exempt.includes('data-phase="sending"'), 'sending 无限 halo 不应豁免');
  assert.ok(!exempt.includes('data-phase="waiting"'), 'waiting 无限 halo 不应豁免');
  assert.ok(settings.includes('.rg-flight[data-phase="done"]::before'),
    'done 伪元素动画未豁免');
  assert.ok(settings.includes('.rg-flight[data-phase="done"] .ws-frame::after'),
    'ws-frame 伪元素动画未豁免');
});

t('dirtyArticles 文章页空集不备忘、算完再备忘（真实执行）', () => {
  const seg = settings.slice(settings.indexOf('const onArticlesRoute'),
    settings.indexOf('root.XAM.scanTask'));
  const ctx = { window: { XAM: {} }, location: { pathname: '/articles' } }; ctx.root = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  const art = {
    nodeType: 1,
    closest: (sel) => (sel.includes('data-xam-owned') ? null : art),
    matches: (sel) => sel === 'article',
    querySelectorAll: () => [],
  };
  const muts = [{ target: art, addedNodes: [], removedNodes: [] }];
  assert.strictEqual(ctx.window.XAM.dirtyArticles(muts).size, 0, '文章页应空集');
  ctx.location.pathname = '/home';
  const out = ctx.window.XAM.dirtyArticles(muts);
  assert.ok(out.has(art), '同批跨路由复用了文章页空集备忘');
  assert.strictEqual(ctx.window.XAM.dirtyArticles(muts), out, '正常批仍备忘同集');
  const segFn = settings.slice(settings.indexOf('root.XAM.dirtyArticles'),
    settings.indexOf('root.XAM.scanTask'));
  assert.ok(segFn.indexOf('dirtyMemo.set') > segFn.indexOf('catch (e) {}'),
    '备忘写入应在计算之后');
});

t('bioSeen 初值 true 清禁用期残留，节点缓存校验补齐', () => {
  assert.ok(read('src/translate.js').includes('let bioSeen = true;'));
  assert.ok(content.includes("hit.getAttribute('data-testid') === 'User-Name'"));
  assert.ok(content.includes('hit.a.contains(hit.tm)'));
  // TDZ 硬化：声明在先用函数之前
  assert.ok(content.indexOf('const tweetAnchorMemo') < content.indexOf('function timeElOf'));
  assert.ok(content.indexOf('let scanTailAt') < content.indexOf('function scan(dirty)'));
  assert.strictEqual((content.match(/lastScrollAt = 0/g) || []).length, 1,
    'lastScrollAt 只声明一次');
});

console.log(`\nr38b 卡顿回归：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
