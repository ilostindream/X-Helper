/* 商店版 0.1.26 第二十轮 A 区：CSS 数值对齐。
 * 方法：原版内嵌 CSS（content/styles.js、content/share.js、pro 各 styles.js、
 * store/telemetry/styles.js 等 15 文件模板串）全量抽取解析（3718 规则）与
 * 我方 src/*.css（5172 规则，含嵌套展开）逐选择器去前缀映射比对（858 组
 * 同名/同构选择器）+ 数值库存（hex/rgba/时长/px/断点）+ keyframes 本体 +
 * hover/focus/深色缺失扫 + 级联压死扫（media/container/reduced 被后置基础
 * 压死）+ 无效声明/同规则重复/简写压长写扫 + 孤儿动画名扫 + JS 用类无
 * 样式扫 + 深色硬编码浅底扫。
 * 真遗漏 3 组：period-link svg align-self、深色 sw-compare prior/蓝两色、
 * share 海报 tail.slide reduced 特异性。只改 CSS。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de；
 * ins-stream z-index:5 为 Stone 2026-12-16 定口径，不改回原版 1。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), sp = read('share-poster.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：period-link svg align-self:flex-start（原版 content/styles.js .period-link svg）', () => {
  const tail = wb.slice(wb.lastIndexOf('第二十轮 A 区'));
  has(tail, '.period-link svg{align-self:flex-start}');
});

ok('workbench：深色 sw-compare prior/蓝两色（原版 content/styles.js .wrap.dark .sw-compare-table --prior:#7764c4 / td:nth-child(2) #1274ad）', () => {
  const tail = wb.slice(wb.lastIndexOf('第二十轮 A 区'));
  has(tail, 'html[data-xam-theme="dark"] .xwb-sw-compare tbody tr:first-child td:nth-child(2){color:#1274ad}');
  has(tail, 'html[data-xam-theme="dark"] .xwb-sw-compare tbody tr:first-child td:last-child{color:#7764c4}');
  has(tail, 'html[data-xam-theme="dark"] .xwb-sw-compare .xwb-sw-sw.prior{border-top-color:#7764c4}');
  // 浅色（深底 tip）原值保留
  has(wb, '.xwb-sw-compare tbody tr:first-child td:nth-child(2){color:#6cc4ff}');
  has(wb, '.xwb-sw-compare tbody tr:first-child td:last-child{color:#b5a5ff}');
});

ok('share-poster：tail.slide reduced-motion 停过渡（原版 content/share.js .tail.slide left .22s）', () => {
  const tail = sp.slice(sp.lastIndexOf('第二十轮 A 区'));
  has(tail, '@media (prefers-reduced-motion:reduce){.xsp-tail.slide{transition:none}}');
  // 基础过渡值不变
  has(sp, '.xsp-tail.slide{transition:left .22s cubic-bezier(.34,1.35,.64,1),opacity .15s,background .15s,border-color .15s}');
});

ok('禁区保留：比例条去灰 / ins-stream z5 不回退', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;');
  assert.ok(!/\.xwb-rbar-track\{[^}]*background:#cfd9de/.test(wb), 'rbar-track 不得改回灰底');
  has(wb, '.xwb-ins-stream{display:block;position:absolute;inset:0;z-index:5;');
});

console.log(`\n第二十轮 A 区 CSS：${pass} 过 / ${fail} 败`);
process.exit(fail ? 1 : 0);
