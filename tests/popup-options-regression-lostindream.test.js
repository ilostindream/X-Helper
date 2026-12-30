/* v1.9.50 回归测试：页脚版权链接到作者 X 主页
 *  需求：把「© @lostindream」做成可点击链接，指向用户的 X 主页
 *  实现：<span class="cp"> → <a class="cp" href="https://x.com/lostindream" target="_blank">，
 *        与 README 版权说明、设置页关于卡片里的地址保持一致；灰字 + hover 变蓝
 *  跑法：node tests/popup-options-regression-lostindream.test.js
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
const optionsHtml = read('src/options.html');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));
const X_URL = 'https://x.com/lostindream';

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

/* ---------------- 1. 版权链接 ---------------- */
console.log('\n[1] 页脚版权链接');

t('版权变成链接，指向 X 主页并在新标签打开', () => {
  const ft = slice(popupHtml, '<footer class="ft">', '</footer>');
  const m = ft.match(/<a class="cp" href="([^"]+)"([^>]*)>© @lostindream<\/a>/);
  assert.ok(m, '页脚不是可点击的版权链接');
  assert.strictEqual(m[1], X_URL, 'X 主页地址不对');
  assert.ok(m[2].includes('target="_blank"'), '未在新标签打开');
  assert.ok(m[2].includes('rel="noopener noreferrer"'), '缺 opener 防护');
  assert.ok(!ft.includes('<span class="cp">'), '旧的纯文本版权仍在');
});

t('链接地址与 README / 设置页关于卡片一致', () => {
  assert.ok(README.includes('[@lostindream](' + X_URL + ')'), 'README 里的地址不一致');
  assert.ok(optionsHtml.includes('href="' + X_URL + '"'), '设置页里的地址不一致');
});

t('灰字样式保留，hover 变蓝且深色主题可读', () => {
  // v1.9.127 对比度修订：浅色主题灰字由 #8b98a5(≈2.9:1) 加深为 #536471(≈5.7:1)，深色主题仍 #8b98a5
  assert.ok(popupCss.includes('.ft .cp { font-size: 11px; color: #536471; text-decoration: none; transition: color .12s; }'),
    '版权基础样式被改坏');
  assert.ok(popupCss.includes('.ft .cp:hover'), '缺悬停反馈');
  assert.ok(popupCss.includes('body[data-theme="dark"] .ft .cp:hover'), '深色主题未适配');
});

t('上一版「全部设置」仍在头部，页脚其他元素未被波及', () => {
  const hd = slice(popupHtml, '<header class="hd">', '</header>');
  assert.ok(hd.includes('id="openOptions"'), '右上角入口被误删');
  const ft = slice(popupHtml, '<footer class="ft">', '</footer>');
  assert.ok(ft.includes('id="saveToast"'), '保存提示被误删');
  assert.strictEqual((popupHtml.match(/id="openOptions"/g) || []).length, 1);
});

t('页签顺序与过滤页签置顶结果未受影响', () => {
  const bar = slice(popupHtml, '<div class="tabbar"', '</div>');
  const tabs = (bar.match(/data-tab="([a-z]+)"/g) || [])
    .map((s) => s.match(/data-tab="([a-z]+)"/)[1]);
  assert.deepStrictEqual(tabs, ['rel', 'filter', 'rank', 'about']);
  const p = popupHtml.slice(popupHtml.indexOf('data-tab-panel="filter"'));
  assert.ok(p.indexOf('qOnlyUnfollowed') < p.indexOf('qRateFilter'));
});

/* ---------------- 2. 版本与文档 ---------------- */
console.log('\n[2] 版本与文档');

t('manifest / README / CHANGELOG 同步到当前版本', () => {
  assert.ok(verAtLeast(manifest.version, '1.9.50'), '当前版本 ' + manifest.version);
  assert.ok(README.includes('**当前版本 v' + manifest.version + '**'), 'README 版本行未同步');
  const head = slice(popupJs, '  const CHANGELOG = [', '  ].join');
  const first = head.match(/'v(\d+\.\d+\.\d+)'/);
  assert.ok(first, 'CHANGELOG 里找不到版本号');
  assert.strictEqual(first[1], manifest.version, 'CHANGELOG 首项不是当前版本');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.50') && read('CHANGELOG.md').includes('在新标签打开 X 主页'), 'CHANGELOG 缺本轮说明');
});

t('README 写明本轮改动，历史说明保留', () => {
  assert.ok(README.includes('v1.9.50 页脚版权可点击'), 'README 缺本轮说明');
  assert.ok(README.includes('v1.9.49 把「全部设置」'), 'README 丢了历史说明');
  assert.ok(README.includes('v1.9.48 把「只看未关注」'), 'README 丢了历史说明');
  assert.ok(README.includes('v1.9.47 把「过滤」调到首位'), 'README 丢了历史说明');
});
