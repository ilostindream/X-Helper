/* v1.9.23 回归：热榜贴边两个 bug
 *  ① 没靠近屏幕边缘就贴边收起  —— snapEdgeAt 阈值 30 → 14，且区分「指针贴边」与「面板贴边」
 *  ② 拖出时无限闪屏            —— 展开位置必须覆盖指针所在 peek 条，不能瞬移回旧位置
 * 跑法：node tests/extension-regression-snap-edge-at.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '../src/content.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + e.message); }
}
function slice(startMark, endMark) {
  const a = src.indexOf(startMark);
  const b = src.indexOf(endMark, a);
  assert.ok(a >= 0 && b > a, '找不到切片边界：' + startMark);
  return src.slice(a, b);
}

// ---- 用最小 stub 跑真实源码里的三个函数 ----
const sandbox = `
var rankHost = { style: {} };
var W = 1440, H = 900, RW = 286, RH = 200;
var rankDock = null, rankDockAnchor = 200, rankDockOpen = false, rankExpanded = null;
var RANK_PEEK = 34, RANK_SNAP = 14, RANK_PIN_PT = 8;
function rankRect() { return { width: RW, height: RH }; }
function clampRankX(l) { return Math.max(8, Math.min(l, W - RW - 8)); }
function clampRankY(t) { return Math.max(8, Math.min(t, H - RH - 8)); }
function placeRank(l, t) { placeLog = { left: Math.round(l), top: Math.round(t) }; }
function updateRankEdgeBtn() {}   // v1.9.31 起 applyRankDock 末尾会刷新 › 按钮；几何测试里为空实现
var placeLog = null;
`;
const body =
  slice('  function rankDockOpenPos(edge) {', '  function setRankDockOpen(open) {') +
  slice('  function snapEdgeAt(px, py, r) {', '  // 全局监听只挂一次');
const ctx = vm.createContext({ Math: Math, console: console, window: { innerWidth: 1440, innerHeight: 900 } });
vm.runInContext(sandbox + body + '\nthis.API = { snapEdgeAt: snapEdgeAt, rankDockOpenPos: rankDockOpenPos, applyRankDock: applyRankDock };', ctx);
const API = ctx.API;

console.log('v1.9.23 热榜贴边回归');

t('新阈值常量为 14 / peek 34', () => {
  assert.ok(src.includes('const RANK_SNAP = 14;'), 'RANK_SNAP 应为 14');
  assert.ok(src.includes('const RANK_PEEK = 34;'));
  assert.ok(!src.includes('const RANK_SNAP = 30;'), '旧的 30px 宽判应已删除');
});

t('距边 20px 不再误判贴边（旧版会命中）', () => {
  const r = { left: 20, right: 306, top: 300, bottom: 500 };
  assert.strictEqual(API.snapEdgeAt(200, 400, r), null);
});

t('距边 12px 仍算贴边（clamp 到 8 时一定是这个量级）', () => {
  const r = { left: 8, right: 294, top: 300, bottom: 500 };
  assert.strictEqual(API.snapEdgeAt(200, 400, r), 'left');
});

t('面板没到边，但指针推到屏幕最左 → 也算贴边意图', () => {
  const r = { left: 300, right: 586, top: 300, bottom: 500 };
  assert.strictEqual(API.snapEdgeAt(5, 400, r), 'left');
});

t('右侧：面板距边 40px + 指针在中间 → 不贴边', () => {
  const r = { left: 700, right: 1100, top: 300, bottom: 500 };
  assert.strictEqual(API.snapEdgeAt(900, 400, r), null);
});

t('底部：面板底部距屏底 8px → bottom', () => {
  const r = { left: 700, right: 986, top: 692, bottom: 892 };
  assert.strictEqual(API.snapEdgeAt(800, 700, r), 'bottom');
});

t('展开位置完全覆盖 peek 条（右侧）→ 不会 mouseleave', () => {
  ctx.rankDockAnchor = 200;
  const p = API.rankDockOpenPos('right');
  assert.strictEqual(p.top, 200);
  assert.ok(p.left + 286 >= 1440, '右边缘必须贴到屏幕右边');
  assert.ok(p.left <= 1440 - 34, '必须盖住 34px peek 条');
});

t('展开位置完全覆盖 peek 条（底部 / 左侧 / 顶部）', () => {
  ctx.rankDockAnchor = 500;
  const b = API.rankDockOpenPos('bottom');
  assert.ok(b.top + 200 >= 900 && b.top <= 900 - 34, 'bottom 展开应盖住底部 peek');
  const l = API.rankDockOpenPos('left');
  assert.ok(l.left === 0 && l.left + 286 >= 34);
  const tp = API.rankDockOpenPos('top');
  assert.ok(tp.top === 0 && tp.top + 200 >= 34);
});

t('收起位置只露 34px（右侧）', () => {
  ctx.rankDock = 'right'; ctx.rankDockOpen = false; ctx.rankDockAnchor = 200;
  API.applyRankDock();
  assert.strictEqual(ctx.placeLog.left, 1440 - 34);
  assert.strictEqual(ctx.placeLog.top, 200);
});

t('展开后位置 = 贴右边，锚点不变', () => {
  ctx.rankDock = 'right'; ctx.rankDockOpen = true; ctx.rankDockAnchor = 200;
  API.applyRankDock();
  assert.strictEqual(ctx.placeLog.left, 1440 - 286);
  assert.strictEqual(ctx.placeLog.top, 200);
});

t('模拟悬停：指针落在 peek 条内，展开后仍在面板矩形内（不再来回抖）', () => {
  ctx.rankDock = 'right'; ctx.rankDockOpen = false; ctx.rankDockAnchor = 200;
  API.applyRankDock();
  const closed = { left: ctx.placeLog.left, top: ctx.placeLog.top };
  const pt = { x: 1440 - 10, y: 260 };              // 指针在露出的 24px 处
  assert.ok(pt.x >= closed.left && pt.x <= 1440 && pt.y >= closed.top && pt.y <= closed.top + 200, '收起时指针应在 peek 条内');
  ctx.rankDockOpen = true;
  API.applyRankDock();
  const open = { left: ctx.placeLog.left, top: ctx.placeLog.top };
  assert.ok(pt.x >= open.left && pt.x <= open.left + 286 && pt.y >= open.top && pt.y <= open.top + 200,
    '展开后指针必须仍在面板内，否则会立刻 mouseleave 形成闪屏');
});

t('源码：mouseleave 有三道保险（pinned / 设置面板打开 / 指针仍在矩形内）', () => {
  assert.ok(src.includes('if (rankDockPinned) return;'));
  assert.ok(src.includes('if (rankSetEl && !rankSetEl.hidden) return;'));
  assert.ok(src.includes('rankWrap.matches(\':hover\')'));
  assert.ok(src.includes('if (p && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return;'));
});

t('源码：dropRank 清空贴边状态（避免重建面板后无故贴边）', () => {
  const s = src.slice(src.indexOf('function dropRank()'), src.indexOf('/* ---------- 连线'));
  assert.ok(s.includes('rankDock = null; rankDockOpen = false; rankDockPinned = false; rankDockAnchor = 0;'));
});

t('源码：从贴边拖动时先展开到屏内，再按光标接管', () => {
  const s = src.slice(src.indexOf("hd.addEventListener('pointerdown'"), src.indexOf("hd.addEventListener('pointermove'"));
  assert.ok(s.includes('const pos = rankDockOpenPos(rankDock);'));
  assert.ok(s.includes('rankDock = null;'));
  assert.ok(s.includes('placeRank(pos.left, pos.top);'));
});

console.log('\n通过 ' + pass + ' 项' + (fail ? '，失败 ' + fail + ' 项' : '') + '');
process.exit(fail ? 1 : 0);
