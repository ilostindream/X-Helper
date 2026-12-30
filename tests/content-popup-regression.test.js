/* v1.9.34 回归测试：流速勋章（.xam-heat）漏显修复
 *  ① heatMarker 在 meta.heat[id] 缺数据时，从 DOM 兜底（rankDataForArticle）
 *  ② rankDataForArticle 的 article 守卫改为 art.closest(...)，修复信息流里
 *     DOM 兜底恒返回 null 的失效写法（art.parentElement.closest 对 article 本身无效）
 * 跑法：node tests/content-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');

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

t('heatMarker：meta.heat 缺数据时应走 DOM 兜底 rankDataForArticle', () => {
  assert.ok(content.includes('rankDataForArticle(art, idKey)'),
    'heatMarker 未调用 rankDataForArticle 做 DOM 兜底，个别推文会漏显勋章');
  // 兜底成立的前提：rankDataForArticle 能对「article 本身」生效（守卫修复）
  assert.ok(!content.includes("art.parentElement.closest('article[data-testid=\"tweet\"]')"),
    'rankDataForArticle 仍用失效的 art.parentElement.closest 守卫，DOM 兜底在信息流无效');
  assert.ok(content.includes("art.closest('article[data-testid=\"tweet\"]')"),
    'rankDataForArticle 应改为 art.closest 守卫，接受 article 本身');
});

t('版本：manifest 与 popup CHANGELOG 一致，且含 v1.9.34 历史条目', () => {
  // 动态断言：升版本时无需再逐个改历史测试
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'popup CHANGELOG 缺 v1.9.34');
});
// 队列由 t() 首次调用自启动并串行排空；文件末尾不可再调 runQueue()，
// 否则两条链并行消费同一队列，会打印两次「合计」且断言统计被分摊
