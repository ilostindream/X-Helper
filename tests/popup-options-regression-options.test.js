/* v1.9.48 回归测试：快捷弹窗「过滤」页签把「只看未关注」置顶
 *  需求：截图里「只看未关注」在「其他过滤」分组中，要放到本页签最顶部
 *  实现：只把该开关行从「其他过滤」移到 filter 面板第一行；开关靠 id 绑定，
 *        与 DOM 顺序无关；其余开关、设置页完整版卡片、页签顺序均不变
 *  跑法：node tests/popup-options-regression-options.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const popupHtml = read('src/popup.html');
const popupJs = read('src/popup.js');
const optionsHtml = read('src/options.html');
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

function filterPanel() {
  const a = popupHtml.indexOf('<section role="tabpanel" data-tab-panel="filter"');
  assert.ok(a >= 0, '找不到过滤面板');
  const b = popupHtml.indexOf('<section role="tabpanel"', a + 10);
  assert.ok(b > a, '找不到下一个面板');
  return popupHtml.slice(a, b);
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

/* ---------------- 1. 置顶位置 ---------------- */
console.log('\n[1] 「只看未关注」置顶');

t('过滤面板第一行就是「只看未关注」开关', () => {
  const p = filterPanel();
  const rows = [];
  const re = /<div class="row">/g;
  let m;
  while ((m = re.exec(p))) rows.push(m.index);
  assert.ok(rows.length >= 4, '过滤面板行数异常：' + rows.length);
  const first = p.slice(rows[0], rows[1]);
  assert.ok(first.includes('id="qOnlyUnfollowed"'), '第一行不是只看未关注');
  assert.ok(first.includes('<b>只看未关注</b>'), '第一行标题缺失');
  assert.ok(first.includes('未关注'), '第一行彩色标签缺失');
});

t('开关只出现一次，「其他过滤」里不再有副本', () => {
  assert.strictEqual((popupHtml.match(/id="qOnlyUnfollowed"/g) || []).length, 1,
    '弹窗里出现了重复的 qOnlyUnfollowed');
  const p = filterPanel();
  const otherAt = p.indexOf('<div class="sec-t">其他过滤</div>');
  assert.ok(otherAt >= 0, '「其他过滤」分组被误删');
  const other = p.slice(otherAt);
  assert.ok(!other.includes('qOnlyUnfollowed'), '「其他过滤」里仍有副本');
  assert.ok(other.includes('id="qHideAds"'), '广告过滤丢失');
  assert.ok(other.includes('id="qContentFilter"'), '内容屏蔽丢失');
});

t('其余开关顺序未乱，popup.js 仍按 id 绑定', () => {
  const p = filterPanel();
  assert.ok(p.indexOf('qOnlyUnfollowed') < p.indexOf('qRateFilter'), '未排在流速过滤之前');
  assert.ok(p.indexOf('qRateFilter') < p.indexOf('qHideAds'), '流速过滤次序变了');
  assert.ok(p.indexOf('qHideAds') < p.indexOf('qContentFilter'), '广告过滤次序变了');
  assert.ok(popupJs.includes("{ id: 'qOnlyUnfollowed', key: 'onlyUnfollowed' }"),
    'FILTERS 里缺「只看未关注」绑定');
  assert.ok(popupJs.includes("document.getElementById(f.id)"), '绑定不是按 id 查找');
});

t('设置页完整版卡片与页签顺序不受影响', () => {
  assert.ok(optionsHtml.includes('<b>只看未关注</b>'), '设置页卡片丢失');
  assert.ok(optionsHtml.includes('id="onlyUnfollowed"'), '设置页开关丢失');
  const bar = slice(popupHtml, '<div class="tabbar"', '</div>');
  const tabs = (bar.match(/data-tab="([a-z]+)"/g) || [])
    .map((s) => s.match(/data-tab="([a-z]+)"/)[1]);
  assert.deepStrictEqual(tabs, ['rel', 'filter', 'rank', 'about'], 'S4-17-9 页签序对齐默认');
});

/* ---------------- 2. 版本与文档 ---------------- */
console.log('\n[2] 版本与文档');

t('manifest / README / CHANGELOG 同步到当前版本', () => {
  assert.ok(verAtLeast(manifest.version, '1.9.48'), '当前版本 ' + manifest.version);
  assert.ok(README.includes('**当前版本 v' + manifest.version + '**'), 'README 版本行未同步');
  const head = slice(popupJs, '  const CHANGELOG = [', '  ].join');
  const first = head.match(/'v(\d+\.\d+\.\d+)'/);
  assert.ok(first, 'CHANGELOG 里找不到版本号');
  assert.strictEqual(first[1], manifest.version, 'CHANGELOG 首项不是当前版本');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.48') && read('CHANGELOG.md').includes('移到最顶部'), 'CHANGELOG 缺本轮说明');
});

t('README 写明本轮置顶，且保留上一版页签对调说明', () => {
  assert.ok(README.includes('v1.9.48 把「只看未关注」'), 'README 缺本轮说明');
  assert.ok(README.includes('v1.9.47 把「过滤」调到首位'), 'README 丢了历史说明');
});
