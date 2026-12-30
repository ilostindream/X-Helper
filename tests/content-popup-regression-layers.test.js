/* v1.9.38 回归测试：右侧抽屉式回复框下，v1.9.37 的弹窗冻结不生效
 *  现象：点时间线回复 → X 在 #layers 里渲染回复抽屉（内含被回复推文的可见
 *        article）→ rankTimelineMasked 看到「有可见 article」误判未被遮挡 →
 *        冻结不触发，热榜照样闪成「本页还没有可排行的推文」
 *  修法：① isModalArticle 把 #layers 弹层 article 从遮挡判定与 collectRanked
 *        采集中排除；② rankArticleVisible 补 inert 隐藏判定
 * 跑法：node tests/content-popup-regression-layers.test.js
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
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n');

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

function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

/* ---------- ① 行为级：isModalArticle + rankTimelineMasked ---------- */
const visibleBlock = slice(content, '  function rankArticleVisible(art) {',
  '  // 弹窗冻结（v1.9.37）');
const frozenBlock = slice(content, '  // 弹窗冻结（v1.9.37）',
  '  // DOM 兜底');
const ctx = {
  console,
  document: { body: {} },
  getComputedStyle: (n) => n.__cs || { display: 'block', visibility: 'visible', opacity: 1 }
};
vm.createContext(ctx);
vm.runInContext(visibleBlock + '\n' + frozenBlock +
  '\nglobalThis.__out = { masked: rankTimelineMasked, isModal: isModalArticle };', ctx);
const rankTimelineMasked = ctx.__out.masked;
const isModalArticle = ctx.__out.isModal;

const OK_RECT = { width: 600, height: 200, left: 0, top: 300, right: 600, bottom: 500 };
function mkNode(o) {
  return Object.assign({
    hidden: false,
    isConnected: true,
    parentElement: null,
    __attrs: {},
    __inLayers: false,
    __cs: { display: 'block', visibility: 'visible', opacity: 1 },
    __rect: OK_RECT,
    getAttribute: function (k) {
      return Object.prototype.hasOwnProperty.call(this.__attrs, k) ? this.__attrs[k] : null;
    },
    closest: function (sel) {
      return (this.__inLayers && sel === '#layers') ? { id: 'layers' } : null;
    },
    getBoundingClientRect: function () { return this.__rect; }
  }, o || {});
}
function setArticles(list) {
  ctx.document.querySelectorAll = () => list;
}
const HIDDEN = { __attrs: { 'aria-hidden': 'true' } };

t('isModalArticle：#layers 内 true，时间线内 false，缺 closest 安全 false', () => {
  assert.strictEqual(isModalArticle(mkNode({ __inLayers: true })), true);
  assert.strictEqual(isModalArticle(mkNode()), false);
  assert.strictEqual(isModalArticle({ getAttribute: () => null }), false, '无 closest 方法不应抛错');
  assert.strictEqual(isModalArticle(null), false);
});

t('【v1.9.37 缺陷场景】回复抽屉 article 可见 + 时间线全遮挡 → 必须判被遮', () => {
  setArticles([
    mkNode(Object.assign({ __inLayers: true }, {})),   // 弹层里被回复推文，可见
    mkNode(HIDDEN), mkNode(HIDDEN)                     // 时间线全被 aria-hidden
  ]);
  assert.strictEqual(rankTimelineMasked(), true,
    '弹层可见 article 干扰判定，冻结不触发，热榜闪空');
});

t('只有弹层 article、时间线无 article → 不算被遮（照常空态）', () => {
  setArticles([mkNode({ __inLayers: true })]);
  assert.strictEqual(rankTimelineMasked(), false);
});

t('时间线存在可见推文（无弹窗）→ 不算被遮', () => {
  setArticles([mkNode(), mkNode(HIDDEN)]);
  assert.strictEqual(rankTimelineMasked(), false);
});

t('无任何 article → 不算被遮', () => {
  setArticles([]);
  assert.strictEqual(rankTimelineMasked(), false);
});

t('时间线全部 inert（若 X 改用 inert 隐藏）→ 判被遮', () => {
  const inertRoot = mkNode({ inert: true });
  const a = mkNode(HIDDEN);
  a.parentElement = inertRoot;
  setArticles([a]);
  assert.strictEqual(rankTimelineMasked(), true);
});

/* ---------- ② 调用点静态检查 ---------- */
t('collectRanked：弹层推文在隐藏过滤之前就被排除', () => {
  const cr = content.slice(content.indexOf('  function collectRanked() {'),
    content.indexOf('  function renderRank(manual, soft) {')); // r9-perf soft 周期兜底参数
  const iModal = cr.indexOf('if (isModalArticle(art)) continue;');
  const iHidden = cr.indexOf('if (isRankArticleHidden(art)) continue;');
  assert.ok(iModal >= 0, 'collectRanked 未排除弹层推文，回复框推文可能混进热榜');
  assert.ok(iHidden >= 0, 'collectRanked 未过滤隐藏 article（v1.9.36 回退）');
  assert.ok(iModal < iHidden, '弹层排除应放在最前面');
});

t('rankArticleVisible：inert 判定在位，且在 aria-hidden 同一层级', () => {
  assert.ok(visibleBlock.includes('n.inert || n.hidden'),
    '缺 inert 隐藏判定，X 换用 inert 时遮挡检测会失效');
});

t('renderRank：冻结分支保持完整（沿用 rankLastTop + 回写缓存）', () => {
  const rr = content.slice(content.indexOf('  function renderRank(manual, soft) {'),
    content.indexOf('  /* ---------- 热榜设置面板'));
  assert.ok(rr.includes('rankTimelineMasked()'), 'renderRank 未接弹窗遮挡判定');
  assert.ok(rr.includes('rankLastTop.filter(') && rr.includes('glanceHotKeep'), '遮挡期间未沿用上一份榜单');
  assert.ok(rr.includes('rankLastTop = top.length ? top : null;'), '非空榜单未回写缓存');
  assert.ok(rr.indexOf('rankTimelineMasked()') < rr.indexOf('collectRanked()'),
    '冻结判定应放在 collectRanked 之前');
});

t('dropRank：清缓存逻辑保持完整', () => {
  const dr = content.slice(content.indexOf('  function dropRank() {'),
    content.indexOf('  /* ---------- 连线（榜单行 ↔ 推文'));
  assert.ok(dr.includes('rankLastTop = null'), 'dropRank 未清弹窗冻结缓存');
});

/* ---------- ③ 版本一致性 ---------- */
t('版本：manifest / popup CHANGELOG / README 三处一致', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(readme.includes('当前版本 v' + manifest.version), 'README 版本行未同步');
});
// 队列由 t() 首次调用自启动并串行排空；文件末尾不可再调 runQueue()
