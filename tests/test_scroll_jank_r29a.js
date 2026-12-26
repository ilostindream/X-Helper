// 回归：第二十九轮 A——r41/r42 滚动卡顿修复专项回归。
// r42 稳态跳过/缓存的失效条件不全：虚拟列表回收换作者、引用卡凑数、
// 动作条晚渲染、引用卡/原生浏览量晚出现、头部重排、节点复用改作他用
// 等场景下旧 memo 无过期永久生效（功能缺失/错位），或空脏集陪跑全套
// feedTools。钉住：每处快路径都有同作者/本体归属校验或 2.5s 过期，
// 且脏集 churn 内仍跳过（不回退卡顿修复）。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const authorCard = read('src/author-card.js');
const workbench = read('src/workbench.js');
const inject = read('src/inject.js');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== 滚动卡顿回归 r29a ==');
t('noteVisible 1s 跳过须同作者（回收换 handle 不漏记）', () => {
  assert.ok(content.includes("memo0.key.indexOf('|' + handles[i].toLowerCase() + '|') !== -1"));
});
t('稳态跳过存在性认本体装饰（引用卡徽章/钮不凑数）', () => {
  assert.ok(content.includes('let ownBadge = !S.showBadge, ownBtn = S.aiSpriteTweetEntry === false;'));
  assert.ok(content.includes("el.closest('article') !== art || isInsideQuotedCard(el, art)"));
  assert.ok(content.includes('if (ownBadge && ownBtn) continue;'));
  assert.ok(!content.includes("length >= want"));
});
t('空脏集无待处理通知格跳过 scanAuthorCards，全量照常', () => {
  assert.ok(content.includes('if (!dirty || arts.length || (pendingNotifCells && pendingNotifCells.size)) scanAuthorCards(arts, dirty, preInfo);'));
});
t('tweetIdOf 快路径不认引用卡内 time', () => {
  assert.ok(content.includes("tm.closest('article') === art && !isInsideQuotedCard(tm, art)"));
});
t('hover memo 按钮含 null 不得跳过（晚渲染后仍绑定）', () => {
  assert.ok(content.includes('memoA.btns.every((b) => b && b.isConnected)'));
  assert.ok(!content.includes('every((b) => !b || b.isConnected)'));
});
t('feedWriteBtn 快路径 2.5s 过期且全量路径刷新 xamAt', () => {
  assert.ok(content.includes('Date.now() - Number(btn0.dataset.xamAt || 0) < 2500'));
  assert.ok(content.includes('btn.dataset.xamAt = String(Date.now());'));
});
t('quotedCardMemo 带过期（引用卡晚渲染补徽章）', () => {
  assert.ok(content.includes('qMemo.id === String(outerId) && Date.now() - qMemo.at < 2500'));
  assert.ok(content.includes('quotedCardMemo.set(art, { id: String(outerId), at: Date.now() })'));
});
t('viewsMark 快路径 2.5s 过期且刷新 xamViewsAt（原生浏览量晚出现撤槽）', () => {
  assert.ok(content.includes('Date.now() - Number(existingSlot.dataset.xamViewsAt || 0) < 2500'));
  assert.ok(content.includes('slot.dataset.xamViewsAt = String(Date.now());'));
});
t('detectSelf 缓存钮须仍带原 testid（节点复用不误判切号）', () => {
  assert.ok(content.includes("detectSelfBtnCache.getAttribute('data-testid') === 'SideNav_AccountSwitcher_Button'"));
});
t('author-card slotMemo 2.5s 过期（头部重构后落点重算）', () => {
  assert.ok(authorCard.includes('Date.now() - (slot.at || 0) >= 2500'));
  assert.ok(authorCard.includes('slot.at = Date.now(); slotMemo.set(target.headerRow, slot);'));
});
t('workbench sidebarColCache 带过期（节点复用/换栏重查）', () => {
  assert.ok(workbench.includes('sidebarColCache.el.isConnected'));
  assert.ok(workbench.includes('Date.now() - sidebarColCache.at < 2500'));
  assert.ok(!workbench.includes('sidebarColCache = byTestId'));
  assert.ok(!workbench.includes('sidebarColCache = best'));
});
t('inject 空闲队列单条抛错不堵死后续', () => {
  assert.ok(inject.includes('try { processHandleText(job.text, job.op); } catch (e) {}'));
});

// ---- 行为 fixture 1：tweetIdOf 引用卡 time 不得当本体 id ----
t('fixture: role=link 引用卡 time 在前仍取本体 analytics id', () => {
  const seg = content.slice(content.indexOf('function isInsideQuotedCard'),
    content.indexOf('const ACTION_REPLY_ARIA'));
  const seg2 = content.slice(content.indexOf('function tweetIdOf'),
    content.indexOf('/* ---------- 时间线增强 ---------- */'));
  const art = { tagName: 'ARTICLE', getAttribute: () => 'tweet' };
  const quotedCard = { tagName: 'DIV', parentElement: art, getAttribute: (k) => (k === 'role' ? 'link' : null) };
  const quotedLink = { getAttribute: () => '/quoted/status/222' };
  const tm = {
    tagName: 'TIME', parentElement: quotedCard,
    closest: (sel) => (sel === 'article' ? art : quotedLink),
  };
  const ownAnalytics = {
    closest: () => art,
    getAttribute: () => '/me/status/111/analytics',
  };
  art.querySelector = (sel) => (sel === 'time[datetime]' ? tm : null);
  art.querySelectorAll = (sel) => (sel.includes('analytics') ? [ownAnalytics] : []);
  const ctx = { tweetDataStore: new Map() };
  vm.createContext(ctx);
  vm.runInContext('const tweetAnchorMemo = new WeakMap();\n' + seg + '\n' + seg2 + '\nthis.__f = tweetIdOf;', ctx); // r38b 备忘声明移至 timeElOf 前，切片外补声明
  assert.strictEqual(ctx.__f(art), '111');
});

// ---- 行为 fixture 2：inject 队列首条抛错、次条仍处理 ----
t('fixture: 空闲队列首条 processHandleText 抛错后次条照常', () => {
  const seg = inject.slice(inject.indexOf('const handleQueue = [];'),
    inject.indexOf('function processHandleText'));
  const done = [];
  const ctx = {
    requestIdleCallback: (fn) => fn(),
    processHandleText: (text) => { if (text === 'boom') throw new Error('x'); done.push(text); },
  };
  vm.createContext(ctx);
  vm.runInContext(seg + '\nthis.__q = handleQueue; this.__s = scheduleHandleQueue;', ctx);
  ctx.__q.push({ text: 'boom', op: 'a' }, { text: 'ok', op: 'b' });
  ctx.__s();
  assert.deepStrictEqual(done, ['ok']);
  assert.strictEqual(ctx.__q.length, 0);
});

console.log(`\n滚动卡顿回归 r29a：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
