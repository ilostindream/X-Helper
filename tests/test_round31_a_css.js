/* 商店版 0.1.26 第三十一轮 A 区：CSS 数值遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css+JS 全量比对——
 * 声明值库存（prop:value 缺失）、同名选择器有效值漂移、
 * 缺失声明的 DOM 载体核查、@media/@container 断点库存、
 * @keyframes 名库存、JS 用类无样式核查；逐候选回原版上下文
 * 与我方载体核对，改名等值（xwb-/xf- 前缀、0.25/.25、
 * transition 顺序）与无载体项剔除。
 * 真遗漏 4 组：bmgroups 横滚行 padding-bottom、bm-err
 * margin/字号、深色 tip 内涨跌色、slot-title 标题行
 * 最小高/居中/右留位。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/结构不同/非 CSS 文件，不补）：ins-bars/
 * ins-spell-scholar（我方只有 scout 曲线）、an-bar/an-log/
 * an-composer/an-welcome/an-thinker（我方分析弹窗简化形）、
 * vel-badge/vp-card（我方无 feed 徽标载体）、set-select
 * （设置无 select）、cp-persona-collapse（我方 hidden 开关
 * +pop）、desk-editor 整卡（我方 300px 面板内卡 vs 原版
 * 374px dialog，页脚/标题/输入结构不同）、ai-engine-card
 * 网格（我方纵排卡）、composer-polish/xgp 与 vel 徽标样式
 * 在 content.js 内联（归 C 区）；paint 生图/cp-peek-vel/
 * bm-perf-pill/cp-row-thumb-badge/desk-floating/ob-svg/
 * celeb-sparks 未移植不补。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十一轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：bmgroups 底部留白对齐 .pill-filters.scroll-x（原版 styles.js:2303-2307）', () => {
  has(tail(wb), '.xwb-bmgroups{padding-bottom:1px}');
});

ok('workbench：bm-err 间距字号对齐 .bm-err（原版 styles.js:2558）', () => {
  has(tail(wb), '.xwb-bmerr{font-size:11px}');
  has(tail(wb), 'div.xwb-bmerr{margin:-4px 0 8px}');
});

ok('workbench：深色 tip 涨跌色对齐 .wrap.dark .tip-layer .metric-change（原版 styles.js:1043）', () => {
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-tip-layer .xwb-delta{color:var(--change-color,#536471)}');
});

ok('ai-sprite-front：slot-title 标题行对齐 .cp-slot-title .cp-top（原版 styles.js:3350）', () => {
  has(tail(xf), '.xf-slot-title .xf-top{min-height:24px;align-items:center;padding-right:32px}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十一轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
