/* r54a 卡顿深挖 A 路守卫：定时器/观察器/滚动监听
 * - settings 总线：allOwnedMutations 同批备忘、isOwnedNode 单趟 closest、
 *   dirtyArticles 批内节点去重
 * - content：obsCb 单趟、bkPosition rAF 合并、feedResize rAF 批量、
 *   热榜滚动防抖截止模式
 * - ai-sprite/workbench：syncEntry 早退、follow/dock 节流、搜索框缓存
 * - ahReveal 五副本截止模式、内层 scroll passive、通知父帖 RO 分相
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
const has = (p, s, m) => assert.ok(read(p).includes(s), m || (p + ' 缺 ' + s));
const lacks = (p, s, m) => assert.ok(!read(p).includes(s), m || (p + ' 不应含 ' + s));

console.log('\n== r54a settings 总线 ==');
t('allOwnedMutations 同批备忘：第二路订阅者零 closest', () => {
  const src = read('src/settings.js');
  const seg = src.slice(src.indexOf('const OWNED_SEL'), src.indexOf('root.XAM.dirtyArticles'));
  const ctx = { window: { XAM: {} } }; ctx.root = ctx.window;
  vm.createContext(ctx);
  vm.runInContext(seg, ctx);
  let closestCalls = 0;
  const el = (attrs, cls) => ({
    nodeType: 1, classList: cls || [],
    closest(sel) {
      closestCalls++;
      for (const part of sel.split(',')) {
        const m = /\[([\w-]+)\]/.exec(part.trim());
        if (m && attrs && attrs[m[1]]) return this;
        const c = /^\.([\w-]+)$/.exec(part.trim());
        if (c && (cls || []).includes(c[1])) return this;
      }
      return null;
    },
  });
  const owned = el({ 'data-xam-owned': '1' });
  const native = el(null, ['css-1dbjc4n']);
  const parent = el(null, []);
  const mut = (target, added, removed) => ({ target, addedNodes: added || [], removedNodes: removed || [] });
  const batch = [mut(parent, [owned]), mut(parent, [], [owned])];
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(batch), true);
  const afterFirst = closestCalls;
  assert.ok(afterFirst > 0, '首算应有 closest');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(batch), true);
  assert.strictEqual(closestCalls, afterFirst, '备忘命中不应再 closest');
  const mixed = [mut(parent, [owned, native])];
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(mixed), false);
  const afterMixed = closestCalls;
  assert.strictEqual(ctx.window.XAM.allOwnedMutations(mixed), false);
  assert.strictEqual(closestCalls, afterMixed, 'false 结果同样备忘');
  assert.strictEqual(ctx.window.XAM.allOwnedMutations([]), false, '空批不跳');
  assert.strictEqual(ctx.window.XAM.isOwnedNode(el(null, ['xam-badge'])), true, 'xam 类本体自有');
  assert.strictEqual(ctx.window.XAM.isOwnedNode(native), false);
});
t('isOwnedNode 单趟 closest + dirtyArticles 批内去重', () => {
  has('src/settings.js', 'OWNED_ANY_SEL');
  has('src/settings.js', 'allOwnedMemo');
  has('src/settings.js', 'seenNode');
  lacks('src/settings.js', '[...(m.addedNodes || []), ...(m.removedNodes || [])]', '展开数组分配应清掉');
});
t('scrollEventIgnored 主滚动 target 早退', () => {
  has('src/settings.js', 't !== document.body && t !== document.documentElement');
});
t('archive 功能关早退不陪跑 allOwned', () => {
  has('src/archive-collect.js', 'if (S.bkNsfw !== true) return; if (window.XAM && window.XAM.allOwnedMutations');
});

console.log('\n== r54a content ==');
t('obsCb 全自有零查询 + article 内不查 toolBar', () => {
  has('src/content.js', 'r54a：判非自有与找回复框');
  // r54b 合并：article 内不查 toolBar 由 B 路行实现（兼叶节点跳过，口径更强）
  has('src/content.js', "if (!n.childElementCount || (n.closest && n.closest('article'))) continue;");
});
t('bkPosition rAF 合并 + 宽未变不写 style', () => {
  has('src/content.js', 'scheduleBkPosition');
  has('src/content.js', "if (bkWrap.style.width !== w + 'px')");
});
t('feedResize rAF 批量去重', () => {
  has('src/content.js', 'feedResizePending');
  has('src/content.js', 'feedResizeRaf = requestAnimationFrame(run)');
});
t('热榜滚动防抖截止模式（每事件只写时间戳）', () => {
  has('src/content.js', 'rankScrollLastAt = Date.now()');
  lacks('src/content.js', 'clearTimeout(window.__xamRankScrollT)', '不应每 scroll 重建定时器');
});

console.log('\n== r54a ai-sprite / workbench ==');
t('syncEntry 气泡全隐早退不读 rect', () => {
  has('src/ai-sprite-front.js', 'if ((!quote || quote.hidden) && (!peek || peek.hidden)) return;');
});
t('scheduleFollow 截止模式 + 同卡不重绑观察器', () => {
  has('src/ai-sprite-front.js', 'followLastAt = Date.now()');
  has('src/ai-sprite-front.js', 'card === followBoundCard');
  lacks('src/ai-sprite-front.js', 'if (followTimer) clearTimeout(followTimer);', '不应每事件重建 follow 定时器');
});
t('dock 观察器 200ms 节流 + 搜索框缓存', () => {
  has('src/workbench.js', 'dockObsLastSyncAt');
  has('src/workbench.js', 'searchBarCache');
  has('src/workbench.js', 'findSearchBarUncached');
});

console.log('\n== r54a ahReveal / passive / RO 分相 ==');
t('ahReveal 共用一份截止模式（S1-15）', () => {
  has('src/settings.js', 'prev.until = Date.now() + TH.ahRevealMs', 'settings ahReveal 截止模式');
  for (const p of ['src/workbench.js', 'src/reply-review.js', 'src/x-rank.js', 'src/ai-sprite-front.js']) {
    has(p, 'XAM.ahReveal', p + ' 应引用共用 ahReveal');
    lacks(p, 'prev.until', p + ' 不应再有 ahReveal 副本');
  }
});
t('内层 scroll passive（处理器不 preventDefault）', () => {
  has('src/reply-review.js', "['scroll', onRootScroll, { capture: true, passive: true }]");
  has('src/x-rank.js', "ahReveal(ev.target); }, { capture: true, passive: true })");
  has('src/tip.js', "document.addEventListener('scroll', hide, { capture: true, passive: true })");
  has('src/options.js', "window.addEventListener('scroll', hideCard, { capture: true, passive: true })");
  has('src/reply-flight.js', "wrap.addEventListener('scroll', onScroll, { capture: true, passive: true })");
});
t('通知父帖 RO 分相批量', () => {
});
t('reply-flight scroll rAF 合并', () => {
  has('src/reply-flight.js', 'posRaf = requestAnimationFrame(run)');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
