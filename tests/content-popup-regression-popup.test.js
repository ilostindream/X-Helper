/* v1.9.37 回归测试：点回复弹出回复框后「本页热点」被清空
 *  现象：时间线点回复 → X 弹出回复框并给底层时间线挂 aria-hidden →
 *        rankArticleVisible 把全部推文判成不可见 → collectRanked 采集为空 →
 *        热榜闪成「本页还没有可排行的推文」，回复完才恢复
 *  修法：renderRank 在弹窗遮挡期间（rankTimelineMasked）沿用最近一次非空榜单
 *        （rankLastTop），关闭弹窗后自动重新采集；dropRank 时清缓存防串页
 * 跑法：node tests/content-popup-regression-popup.test.js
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

/* ---------- 工具：切源码片段 ---------- */
function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

/* ---------- ① rankTimelineMasked 行为级（vm 真实执行） ---------- */
const visibleBlock = slice(content, '  function rankArticleVisible(art) {',
  '  // 弹窗冻结（v1.9.37）');
const maskedBlock = slice(content, '  // 弹窗冻结（v1.9.37）',
  '  // DOM 兜底');
const ctx = {
  console,
  document: { body: {} },
  getComputedStyle: (n) => n.__cs || { display: 'block', visibility: 'visible', opacity: 1 }
};
vm.createContext(ctx);
vm.runInContext(visibleBlock + '\n' + maskedBlock + '\nglobalThis.__out = rankTimelineMasked;', ctx);
const rankTimelineMasked = ctx.__out;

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
function setArticles(list) {
  ctx.document.querySelectorAll = () => list;
}

t('时间线无 article（换页/未加载）→ 不算被遮', () => {
  setArticles([]);
  assert.strictEqual(rankTimelineMasked(), false,
    '换页场景必须照常显示空态，不能沿用旧榜单');
});

t('存在可见推文 → 不算被遮', () => {
  setArticles([mkNode(), mkNode({ __attrs: { 'aria-hidden': 'true' } })]);
  assert.strictEqual(rankTimelineMasked(), false);
});

t('全部推文被 aria-hidden 遮挡（回复弹窗打开）→ 判定为被遮', () => {
  setArticles([mkNode({ __attrs: { 'aria-hidden': 'true' } }),
               mkNode({ __attrs: { 'aria-hidden': 'true' } })]);
  assert.strictEqual(rankTimelineMasked(), true,
    '弹窗打开时若不判被遮，热榜会被刷成空态');
});

t('querySelectorAll 异常时安全返回 false（不阻塞 renderRank）', () => {
  ctx.document.querySelectorAll = () => { throw new Error('boom'); };
  assert.strictEqual(rankTimelineMasked(), false);
  setArticles([]);
});

/* ---------- ② 调用点静态检查 ---------- */
t('renderRank：遮挡期间沿用 rankLastTop，非空时回写缓存', () => {
  const rr = content.slice(content.indexOf('  function renderRank(manual, soft) {'), // r9-perf soft 周期兜底参数
    content.indexOf('  /* ---------- 热榜设置面板'));
  assert.ok(rr.includes('rankTimelineMasked()'), 'renderRank 未接弹窗遮挡判定');
  assert.ok(rr.includes('rankLastTop.filter(') && rr.includes('glanceHotKeep(r, { minVph: S.rankMinVph || 0, ignored: glanceState.ignored })'),
    '遮挡期间未沿用上一份榜单');
  assert.ok(rr.includes('rankLastTop = top.length ? top : null;'),
    '非空榜单未回写缓存');
  // 冻结分支必须在真正采集之前，否则遮挡期间仍会跑一次全量采集
  assert.ok(rr.indexOf('rankTimelineMasked()') < rr.indexOf('collectRanked()'),
    '冻结判定应放在 collectRanked 之前');
});

t('dropRank：面板销毁时清掉 rankLastTop，防重开后沿用旧榜', () => {
  const dr = content.slice(content.indexOf('  function dropRank() {'),
    content.indexOf('  /* ---------- 连线（榜单行 ↔ 推文'));
  assert.ok(dr.includes('rankLastTop = null'), 'dropRank 未清弹窗冻结缓存');
});

t('rankArticleVisible 行为本版未改动（幽灵过滤不被回退）', () => {
  assert.ok(visibleBlock.includes("n.getAttribute('aria-hidden') === 'true'"),
    '祖先 aria-hidden 判定丢失，弹窗遮挡的推文会被误判可见');
  assert.ok(visibleBlock.includes('r.width < 40 || r.height < 20'),
    '零尺寸幽灵过滤丢失');
});

/* ---------- ③ 版本一致性 ---------- */
t('版本：manifest / popup CHANGELOG / README 三处一致', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  const p = manifest.version.split('.').map((x) => parseInt(x, 10));
  const cur = p[0] * 10000 + p[1] * 100 + p[2];
  assert.ok(cur >= 0, '版本不应低于 1.9.37，当前 ' + manifest.version);
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(readme.includes('当前版本 v' + manifest.version), 'README 版本行未更新');
});
// 队列由 t() 首次调用自启动并串行排空；文件末尾不可再调 runQueue()
