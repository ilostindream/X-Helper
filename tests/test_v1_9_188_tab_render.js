/* v1.9.188：修复「我的」Tab 高亮后正文不切换（占比曲线面积路径崩溃） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本不低于 1.9.188 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 188))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('面积路径不再把线段多包一层数组', () => {
  assert.ok(!js.includes('smoothPath([seg])'), '旧错误写法必须移除');
  assert.ok(js.includes('const line = smoothPath(seg);'), '必须直接平滑当前线段');
});

// 直接执行真实的 smoothPath/areaPath，捕获 v1.9.187 的 undefined.toFixed() 崩溃
const start = js.indexOf('  function smoothPath(pts) {');
const end = js.indexOf('  function svgShare(', start);
ok('能从真实源码提取曲线函数', () => {
  assert.ok(start > 0 && end > start, '源码结构异常，无法提取曲线函数');
});

const sandbox = {};
vm.runInNewContext(js.slice(start, end) + '\nthis.__api = { smoothPath, areaPath };', sandbox);
const { smoothPath, areaPath } = sandbox.__api;

ok('areaPath 对连续数据点不再抛错并生成闭合面积', () => {
  const pts = [
    { x: 10, y: 40 }, { x: 60, y: 20 }, { x: 120, y: 35 }, { x: 180, y: 10 }
  ];
  const d = areaPath(pts, 62);
  assert.strictEqual(typeof d, 'string');
  assert.ok(d.startsWith('M10.0,40.0'), '路径应从第一个点开始：' + d);
  assert.ok(d.includes('C'), '应为平滑曲线');
  assert.ok(d.endsWith('L180.0,62L10.0,62Z'), '应闭合到底部：' + d);
});

ok('areaPath 遇缺数据点断开，不产生假数据', () => {
  const d = areaPath([{ x: 10, y: 40 }, null, { x: 120, y: 35 }, { x: 180, y: 10 }], 62);
  assert.strictEqual(typeof d, 'string');
  assert.ok(d.trim().startsWith('M120.0,35.0C'), '只有单点的一段不应画面积：' + d);
  assert.ok(!d.includes('NaN') && !d.includes('undefined'));
});

ok('Tab 点击仍会重绘正文', () => {
  assert.ok(js.includes("tab = b.getAttribute('data-tab');"));
  assert.ok(js.indexOf("tab === 'me' ? renderMe()") > 0 && js.indexOf('body.innerHTML = html') > 0);
  const tabAt = js.indexOf("root.querySelectorAll('.xwb-tab')");
  const renderAt = js.indexOf('render();', tabAt);
  assert.ok(tabAt > 0 && renderAt > tabAt && renderAt - tabAt < 600, 'Tab 点击后应调用 render()');
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 188', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.188'));
  assert.ok(read('src/popup.js').includes("'v1.9.188'"));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

ok('三语：188 更新说明 EN/JA 已补', () => {
  const key = '· 修复点击「我的」后只有标签高亮、正文仍停留在「热点」的问题';
  assert.ok(i18n.includes('"' + key + '": "· Fixed the Me tab'), '英文缺失');
  assert.ok(i18n.includes('"' + key + '": "· 「マイ」タブ'), '日文缺失');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
