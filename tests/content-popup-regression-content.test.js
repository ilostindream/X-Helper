/* v1.9.36 回归测试：本页热点首条混入「幽灵推文」修复
 *  现象：榜首推文不在当前时间线、点击跳不过去、连线画到屏幕左上角（像指向浏览器外）
 *  根因：collectRanked 遍历全文档 article，把隐藏/零尺寸占位节点也收进榜；
 *        updateRankLinkGeo 用 rect 全 0 算出端点 (0,8)；scrollIntoView 对隐藏节点无效
 *  修法：新增 rankArticleVisible，进榜 / 跳转 / 连线三处统一过滤
 * 跑法：node tests/content-popup-regression-content.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(root, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(root, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

/* ---------- 工具：切出 rankArticleVisible，在 vm 里真实执行 ---------- */
function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

const visibleBlock = slice(content, '  function rankArticleVisible(art) {',
  '  // DOM 兜底');
const BODY = {};
const ctx = {
  console,
  document: { body: BODY },
  getComputedStyle: (n) => n.__cs || { display: 'block', visibility: 'visible', opacity: 1 }
};
vm.createContext(ctx);
vm.runInContext(visibleBlock + '\nglobalThis.__out = rankArticleVisible;', ctx);
const rankArticleVisible = ctx.__out;

const OK_RECT = { width: 600, height: 200, left: 0, top: 300, right: 600, bottom: 500 };
function mkNode(o) {
  return Object.assign({
    hidden: false,
    isConnected: true,
    parentElement: null,
    __attrs: {},
    __cs: { display: 'block', visibility: 'visible', opacity: 1 },
    __rect: OK_RECT,
    getAttribute: function (k) {
      return Object.prototype.hasOwnProperty.call(this.__attrs, k) ? this.__attrs[k] : null;
    },
    getBoundingClientRect: function () { return this.__rect; }
  }, o || {});
}

/* ---------- ① rankArticleVisible 行为级 ---------- */
t('正常可见推文应通过', () => {
  assert.strictEqual(rankArticleVisible(mkNode()), true);
});

t('rect 全 0 / 极小占位（幽灵 article）应剔除', () => {
  const zero = { width: 0, height: 0, left: 0, top: 0, right: 0, bottom: 0 };
  assert.strictEqual(rankArticleVisible(mkNode({ __rect: zero })), false,
    'rect 全 0 会让连线端点算成 (0,8) 画到屏幕外');
  assert.strictEqual(rankArticleVisible(mkNode({ __rect: { width: 1, height: 1 } })), false);
});

t('href/rect 正常但滚出视口的推文不应被误伤', () => {
  // 本页热点本就统计「已加载」的推文，只剔除折叠/隐藏，不剔除滚出视口
  const off = { width: 600, height: 200, left: 0, top: -5000, right: 600, bottom: -4800 };
  assert.strictEqual(rankArticleVisible(mkNode({ __rect: off })), true);
});

t('hidden / aria-hidden / display:none / visibility:hidden / opacity:0 全部剔除', () => {
  assert.strictEqual(rankArticleVisible(mkNode({ hidden: true })), false);
  assert.strictEqual(rankArticleVisible(mkNode({ __attrs: { 'aria-hidden': 'true' } })), false);
  assert.strictEqual(rankArticleVisible(mkNode({
    __cs: { display: 'none', visibility: 'visible', opacity: 1 }
  })), false);
  assert.strictEqual(rankArticleVisible(mkNode({
    __cs: { display: 'block', visibility: 'hidden', opacity: 1 }
  })), false);
  assert.strictEqual(rankArticleVisible(mkNode({
    __cs: { display: 'block', visibility: 'visible', opacity: 0 }
  })), false);
});

t('祖先隐藏 / 节点已脱离 DOM 也应剔除', () => {
  const hiddenParent = mkNode({ __cs: { display: 'none', visibility: 'visible', opacity: 1 } });
  assert.strictEqual(rankArticleVisible(mkNode({ parentElement: hiddenParent })), false);
  assert.strictEqual(rankArticleVisible(mkNode({ isConnected: false })), false);
  assert.strictEqual(rankArticleVisible(null), false);
});

/* ---------- ② 三处调用点都在位 ---------- */
t('collectRanked：进榜前过滤幽灵 article', () => {
  const cr = content.slice(content.indexOf('  function collectRanked() {'),
    content.indexOf('  function renderRank() {'));
  assert.ok(cr.includes('if (!rankArticleVisible(art)) continue;'),
    'collectRanked 未过滤隐藏/零尺寸 article，幽灵推文仍会排进榜首');
});

t('jumpToTweet：不可见目标不 scrollIntoView，改走坐标兜底', () => {
  const jt = content.slice(content.indexOf('  function jumpToTweet(id, rowEl) {'),
    content.indexOf('  let rankPendingJump = null;'));
  assert.ok(jt.includes('if (art && !rankArticleVisible(art)) art = null;'),
    '未把隐藏节点视为找不到，scrollIntoView 会静默失败');
});

t('updateRankLinkGeo：rect 全 0 时隐藏连线，不画到 (0,8)', () => {
  const ug = content.slice(content.indexOf('  function updateRankLinkGeo() {'),
    content.indexOf('  function scheduleRankLink() {'));
  assert.ok(ug.includes('ar.width < 40 || ar.height < 20'), '缺目标 rect 几何守卫');
  assert.ok(ug.includes("svg.style.display = 'none'"), '几何异常时应隐藏连线');
  // 守卫必须在算端点之前
  assert.ok(ug.indexOf('ar.width < 40') < ug.indexOf('const startRight'),
    '几何守卫必须放在端点计算之前');
});

t('rankArticleVisible 不引用视口边界判定（避免误伤滚出视口的正常推文）', () => {
  assert.ok(!visibleBlock.includes('window.innerHeight') && !visibleBlock.includes('window.innerWidth'),
    '可见性判定不应加视口边界限制');
});

/* ---------- ③ 版本 ---------- */
t('版本：manifest 与 popup CHANGELOG 一致', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
});
// 队列由 t() 首次调用自启动并串行排空；文件末尾不可再调 runQueue()，
// 否则两条链并行消费同一队列，会打印两次「合计」且断言统计被分摊
