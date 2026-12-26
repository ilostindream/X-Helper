// 回归：时间线滚动间歇卡顿（2026-12-25 Stone 实测，r41 passive+rAF 不够）。
// 根因：脏集即时装饰下，同一 article 被 mutation churn 反复脏化时每批
// 重跑十余个标记函数（探针每条约 42 qS/20 qSA/18 布局读调用点）；
// scanTail 全文档查询每批全跑；follower 孤儿清理+rect、作者卡槽位
// getComputedStyle、workbench 非 passive scroll 监听逐事件布局读。
// 钉住：稳态跳过、尾巴节流、几何/槽位缓存、passive+rAF 合并，
// 且新/回收 article 仍当帧装饰（脏集放行口径不回退）。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const follower = read('src/follower-lens.js');
const authorCard = read('src/author-card.js');
const workbench = read('src/workbench.js');
const sprite = read('src/ai-sprite-front.js');
const inject = read('src/inject.js');
const xrank = read('src/x-rank.js');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== 滚动卡顿 r42 ==');
t('content 同 id/handle/代次稳态跳过重装饰，存在性检查防抹除', () => {
  assert.ok(content.includes('const decorMemo = new WeakMap()'));
  assert.ok(content.includes("memo.key === key && Date.now() - memo.at < 2000"));
  assert.ok(content.includes("querySelectorAll('.xam-badge, .xam-feed-write-btn')"));
  assert.ok(content.includes('decorEpoch++;'));
});
t('content 脏集仍即时放行（新 article 当帧装饰不回退）', () => {
  const seg = content.slice(content.indexOf('function scanGuard'), content.indexOf('function scheduleScan'));
  assert.ok(seg.includes('if (info && !info.full && info.dirtySize > 0) return 0;'));
});
t('scanTail 作者卡即时、其余尾巴脏集节流 700ms trailing', () => {
  assert.ok(content.includes('scanAuthorCards(arts, dirty, preInfo);'));
  assert.ok(content.includes('now - scanTailAt < tailGap')); // r38b tailGap 非滚动=700 等价合并
  assert.ok(content.includes('function scanTailRest()'));
});
t('tweetIdOf time 链接快路径在全子树兜底之前', () => {
  const seg = content.slice(content.indexOf('function tweetIdOf'), content.indexOf('function tweetIdOf') + 900);
  assert.ok(seg.includes("art.querySelector('time[datetime]')"));
  assert.ok(seg.indexOf("time[datetime]") < seg.indexOf('art.querySelectorAll'));
});
t('feedWriteBtn/viewsMark/hover/引用卡稳态快路径', () => {
  assert.ok(content.includes('btn0.dataset.xamTid === String(id)'));
  assert.ok(content.includes('existingSlot.dataset.xamViewsKey === views'));
  assert.ok(content.includes('actionHoverArtMemo'));
  assert.ok(content.includes('quotedCardMemo'));
});
t('follower 孤儿清理节流、已挂徽章跳过 rect', () => {
  assert.ok(follower.includes('Date.now() - pruneOrphansAt > 2000'));
  assert.ok(follower.includes("if (dirty && a.querySelector && a.querySelector('.xamfl-badge')) continue;"));
});
t('author-card 槽位缓存、覆盖清理查集', () => {
  assert.ok(authorCard.includes('const slotMemo = new WeakMap()'));
  assert.ok(authorCard.includes('covered.has(hostArt)'));
});
t('workbench scroll passive+rAF 合并、无浮层跳过', () => {
  assert.ok(workbench.includes('wbScrollRaf'));
  assert.ok(workbench.includes("}, { capture: true, passive: true });"));
  assert.ok(!workbench.includes("updateCtrl.reposition(root); }, true);"));
});
t('全局常驻：精灵 scroll 早退/侧栏缓存/detectSelf 缓存/x-rank 稳态', () => {
  assert.ok(sprite.includes("(!quote || quote.hidden) && (!peek || peek.hidden)")); // r54a 早退扩到巡检/resize
  assert.ok(workbench.includes('sidebarColCache'));
  assert.ok(content.includes('detectSelfBtnCache'));
  assert.ok(xrank.includes('host.parentElement === mountedTarget) return true;'));
});
t('inject 响应解析延空闲帧逐个处理', () => {
  assert.ok(inject.includes('requestIdleCallback(run, { timeout: 400 })'));
  assert.ok(inject.includes('function processHandleText(text, op)'));
  assert.ok(inject.includes('handleQueue.push({ text, op })'));
});
console.log(`\n滚动卡顿 r42：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
