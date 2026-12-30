// 回归：卡顿深挖 B 路 r54b——mutation 装饰与强制布局。
// 静态探针（HEAD aa806f5）：content scan 路径调用点 qS 61/qSA 27、
// 全文档查询 11 处；稳态每条每批仍 detectHandle 3 查 + tweetIdOf 1 查
// + 存在性 qSA + scanAuthorCards 2 查，translate ensureWrap 2 qSA+3 qS，
// 3 次全文档查询，allOwnedMutations 五订阅者各算一遍。
// 钉住：滚动降级期非必要装饰延后且停滚/最迟 2.5s 补齐不丢、节点缓存
// 失效校验、尾巴滚动期延长、整批判定备忘、清理范围收窄。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const settings = read('src/settings.js');
const translate = read('src/translate.js');
const follower = read('src/follower-lens.js');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== 滚动卡顿 r54b（mutation 装饰与强制布局）==');


t('延后装饰停滚补齐不丢：队列+删 memo 绕稳态跳过+最迟 2.5s 强制', () => {
  assert.ok(content.includes('const decorDeferred = new Set();'));
  assert.ok(content.includes('deferForceMs||2500'), '最迟 2.5s 强制（S1-12）');
  assert.ok(content.includes('deferSettleMs||220'), '补齐节流 220（S1-12）');
  assert.ok(content.includes('decorMemo.delete(a)')); // r38b 与强制集登记同循环
  assert.ok(content.includes('scheduleScan(0, new Set(arts));')); assert.ok(content.includes('if (!arts.length) return;')); // r38b 空集不开强制窗
  assert.ok(content.includes('decorForceUntil = Date.now() + 8000;')); // r38b 强制集逐条消费，过期 8s
  assert.ok(content.includes('deferCap||200'), '队列封顶防长滚囤积（S1-12）');
  assert.ok(content.includes("document.documentElement.getAttribute('data-xam-scrolling') === '1'"), '认中央降级态');
});

t('noteVisible rect 读滚动降级期跳过（读写分离不回退）', () => {
  assert.ok(content.includes('if (handles[i] && !scanDegrading &&'));
  assert.ok(content.includes('noteVisible(arts[i], handles[i].toLowerCase())'));
});


t('composerModalOpen 同任务缓存、微任务失效（一轮 scan 3 查→1 查）', () => {
  assert.ok(content.includes('let composerModalCache = null;'));
  assert.ok(content.includes('queueMicrotask(() => { composerModalCache = null; })'));
  assert.ok(content.includes('if (composerModalOpen()) { decorateToolbars(); return; }'), '弹窗守卫口径不变');
});

t('scanTail 滚动降级期 700→1600ms 节流且 trailing 补跑', () => {
  assert.ok(content.includes('tailMs'), 'tailGap 700/1600 阈值表（S1-12）');
  assert.ok(content.includes('now - scanTailAt < tailGap'), '非滚动口径不变（tailGap 非滚动=700，r38b 合并等价式）');
  assert.ok(content.includes('scanTailTimer = setTimeout'));
});

t('composer 快通道跳过 article 子树查询、follower 同口径', () => {
  assert.ok(content.includes("if (!n.childElementCount || (n.closest && n.closest('article'))) continue;"));
  assert.ok(follower.includes("(n.closest && n.closest('article'))"));
  assert.ok(follower.includes('!scrollingNow()'), '孤儿清理滚动中顺延（S1-03）');
});


t('translate 稳态整钮快路径+锚点/正文缓存+bio 非 profile 跳过全文档查', () => {
  assert.ok(translate.includes('const trWrapMemo = new WeakMap();'));
  assert.ok(translate.includes("(tEl.textContent || '') === memo.cheapText"));
  assert.ok(translate.includes("aHit.a.getAttribute('href') === aHit.href"));
  assert.ok(translate.includes('if (!bioHandle() && !bioSeen) return;'));
  assert.ok(translate.includes('hasText(art)'), '廉价正文判定口径不变');
});

t('allOwnedMutations 整批备忘真实执行：同批只算一次、口径不变', () => {
  const seg = settings.slice(settings.indexOf('const OWNED_SEL'), settings.indexOf('root.XAM.dirtyArticles'));
  const ctx = { window: { XAM: {} } }; ctx.root = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  let closestCalls = 0;
  const el = (attrs) => ({
    nodeType: 1, classList: [],
    closest(sel) {
      closestCalls++;
      for (const part of sel.split(',')) {
        const m = /\[([\w-]+)\]/.exec(part.trim());
        if (m && attrs && attrs[m[1]]) return this;
      }
      return null;
    },
  });
  const owned = el({ 'data-xam-owned': '1' });
  const native = el(null);
  const parent = el(null);
  const mut = (target, added) => ({ target, addedNodes: added || [], removedNodes: [] });
  const batch = [mut(parent, [owned])];
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(batch), true);
  const afterFirst = closestCalls;
  assert.ok(afterFirst > 0);
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(batch), true, '同批备忘命中');
  assert.strictEqual(closestCalls, afterFirst, '同批第二次零 closest');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([mut(parent, [native])]), false, '新批口径不变');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([]), false, '空批不跳');
});

console.log(`\n滚动卡顿 r54b：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
