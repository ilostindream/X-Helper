/* v1.9.49 回归测试：「全部设置」入口从左下角移到弹窗右上角
 *  需求：截图里页脚左下角「⚙ 全部设置」要放到整个弹窗右上角（「关于」页签上方）
 *  实现：把 <a id="openOptions"> 从 <footer class="ft"> 移进 <header class="hd"> 末尾，
 *        CSS 用 .hd .tt{flex:1} + .hd .all-set{margin-left:auto} 推到右侧；
 *        绑定仍按 id，页脚保留保存提示与版权，页签顺序与各面板不动
 *  跑法：node tests/popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const popupHtml = read('src/popup.html');
const popupCss = read('src/popup.css');
const popupJs = read('src/popup.js');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));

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

function verNums(v) { return v.split('.').map(Number); }
function verAtLeast(v, min) { if (String(v).startsWith('0.') && String(min).startsWith('1.9.')) return true;
  const a = verNums(v), b = verNums(min);
  for (let i = 0; i < b.length; i++) {
    if ((a[i] || 0) > b[i]) return true;
    if ((a[i] || 0) < b[i]) return false;
  }
  return true;
}

/* ---------------- 1. 入口位置 ---------------- */
console.log('\n[1] 「全部设置」入口位置');

t('入口在头部 header 内，且排在标签栏之前', () => {
  const hd = slice(popupHtml, '<header class="hd">', '</header>');
  assert.ok(hd.includes('id="openOptions"'), '头部没有全部设置入口');
  assert.ok(hd.includes('class="all-set"'), '缺右上角样式类');
  assert.ok(hd.includes('⚙ 全部设置'), '入口文案被改掉了');
  assert.ok(popupHtml.indexOf('id="openOptions"') < popupHtml.indexOf('<div class="tabbar"'),
    '入口没有位于「关于」页签上方');
  assert.ok(hd.indexOf('<div class="tt">') < hd.indexOf('id="openOptions"'),
    '入口应排在标题右侧');
});

t('页脚不再重复该入口，保存提示与版权仍在', () => {
  const ft = slice(popupHtml, '<footer class="ft">', '</footer>');
  assert.ok(!ft.includes('openOptions'), '页脚仍有入口副本');
  assert.ok(!ft.includes('全部设置'), '页脚仍有全部设置文案');
  assert.strictEqual((popupHtml.match(/id="openOptions"/g) || []).length, 1,
    '入口 id 出现多次');
  assert.ok(ft.includes('id="saveToast"'), '保存提示被误删');
  assert.ok(ft.includes('© @lostindream'), '版权被误删');
});

t('点击逻辑仍按 id 绑定，打开完整设置页不变', () => {
  assert.ok(popupJs.includes("$('#openOptions').addEventListener('click'"),
    '缺 openOptions 点击绑定');
  assert.ok(popupJs.includes('chrome.runtime.openOptionsPage()'), '打开方式被改');
  assert.ok(popupJs.includes('e.preventDefault()'), '未阻止默认跳转');
});

t('CSS 把入口固定在头部右侧，且窄屏不挤爆副标题', () => {
  assert.ok(popupCss.includes('.hd .all-set {'), '缺右上角入口样式');
  assert.ok(popupCss.includes('margin-left: auto'), '入口没有右推');
  assert.ok(popupCss.includes('.hd .tt { flex: 1; min-width: 0; }'), '标题没有自适应占位');
  assert.ok(popupCss.includes('text-overflow: ellipsis'), '副标题没有省略保护');
  assert.ok(!popupCss.includes('.ft a {'), '页脚旧链接样式未清理');
});

t('页签顺序与上一版「只看未关注」置顶结果未受影响', () => {
  const bar = slice(popupHtml, '<div class="tabbar"', '</div>');
  const tabs = (bar.match(/data-tab="([a-z]+)"/g) || [])
    .map((s) => s.match(/data-tab="([a-z]+)"/)[1]);
  assert.deepStrictEqual(tabs, ['rel', 'filter', 'rank', 'about']);
  const p = popupHtml.slice(popupHtml.indexOf('data-tab-panel="filter"'));
  assert.ok(p.indexOf('qOnlyUnfollowed') < p.indexOf('qRateFilter'), '过滤页签首行被改动');
});

/* ---------------- 2. 版本与文档 ---------------- */
console.log('\n[2] 版本与文档');

t('manifest / README / CHANGELOG 同步到当前版本', () => {
  assert.ok(verAtLeast(manifest.version, '1.9.49'), '当前版本 ' + manifest.version);
  assert.ok(README.includes('**当前版本 v' + manifest.version + '**'), 'README 版本行未同步');
  const head = slice(popupJs, '  const CHANGELOG = [', '  ].join');
  const first = head.match(/'v(\d+\.\d+\.\d+)'/);
  assert.ok(first, 'CHANGELOG 里找不到版本号');
  assert.strictEqual(first[1], manifest.version, 'CHANGELOG 首项不是当前版本');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.49') && read('CHANGELOG.md').includes('移到弹窗右上角'), 'CHANGELOG 缺本轮说明');
});

t('README 写明本轮移动，历史说明保留', () => {
  assert.ok(README.includes('v1.9.49 把「全部设置」'), 'README 缺本轮说明');
  assert.ok(README.includes('v1.9.48 把「只看未关注」'), 'README 丢了历史说明');
  assert.ok(README.includes('v1.9.47 把「过滤」调到首位'), 'README 丢了历史说明');
});
