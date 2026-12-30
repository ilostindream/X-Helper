/* 商店版 0.1.26 第三十四轮 A 区：CSS 数值/悬浮/动效遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 声明值库存、同名选择器有效值漂移、@keyframes 名与帧体、
 * @media/@container 断点、伪类与深色规则、CSS 变量库存、
 * JS 用类无样式、无效声明、!important/特异性压死后置态；
 * 逐候选回原版上下文与我方载体核对，改名等值与无载体项剔除。
 * 真遗漏 3 处：两处无单位角度 0（声明被浏览器丢弃）、
 * bench 刷新钮 hover 底色被基础 !important 压死。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/既有口径，不补）：share-trial、analysis、
 * membership 的 image-quota/pro-cloud/pro-activate/pro-wait/
 * pro-spinner/fol-pro/bm-opack/set-pq/set-pro-ai、telemetry
 * report-notice、local-ai account、desk 编辑器整卡、celeb-sparks、
 * cp-peek-vel、bm-perf-pill、paint 生图、cp-publish-notice、
 * ins-bars、desk-floating 等未移植模块的规则/断点/keyframes；
 * set-select 自定义 chevron（我方保留原生箭头，既有口径）；
 * metric-notice 关闭钮深色 focus-visible 已于第十七轮补齐，
 * 本轮核对无重复添加。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'), rv = read('reply-review.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十四轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('ai-sprite-front：围巾帧角度带单位对齐 hs-scarf-flutter（原版 styles.js:4080-4081）', () => {
  has(xf, '@keyframes hs-scarf-flutter{0%,100%{transform:skewY(0deg) scaleY(1)}');
  assert.ok(!/transform:skewY\(0\)/.test(xf), '不得残留无单位 skewY(0) 声明');
});

ok('reply-review：火花帧角度带单位对齐 cp-cast-spark（原版 styles.js:3776-3777）', () => {
  has(rv, '@keyframes xam-rv-spark{0%,100%{transform:translateY(0) scale(.85) rotate(0deg);opacity:.5}');
  assert.ok(!/scale\(\.85\) rotate\(0\)/.test(rv), '不得残留无单位 rotate(0) 声明');
});

ok('ai-sprite-front：bench 刷新钮 hover 底色对齐 .cp-vm-ref（原版 styles.js:3025）', () => {
  has(xf, '.xf-bench-ref{width:20px;height:20px;padding:0!important;border:0!important;background:transparent!important;');
  has(tail(xf), '.xf-bench-ref:hover:not(:disabled){background:var(--xf-bg)!important}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十四轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
