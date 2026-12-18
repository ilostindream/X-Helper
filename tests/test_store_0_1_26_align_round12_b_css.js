/* 商店版 0.1.26 第十二轮 B 区：CSS 数值/动效遗漏。
 * 方法：原版 src/content/styles.js（XP.styles 全量 2836 规则）逐选择器扫：
 * 精确映射（xwb-→裸名、xf-→cp-、xexp-→exp-）逐文件合并级联比声明
 * （简写展开+var/hex 等价）+ 注释标注映射逐条核 + 声明指纹改名组件 +
 * 状态变体（hover/active/focus-visible/disabled）全扫 + 深色变体扫 +
 * @keyframes 归一全比 + transition/animation/z-index/断点集合扫 +
 * @container 11 条逐条核。人工甄别误报：同名异组件（.card/.row/.tag/
 * .mini/.chart 等）、作用域覆盖已对齐（.xwb-card .xwb-head/.xwb-acct-bar/
 * .xwb-tools、.xwb-rate-card 后置规则）、继承等价（.xf-dc-tag 承
 * .xf-dc-head 11px/700/mute）、机制等价（scribe-bubble translate 属性、
 * rbar-wrap flex 承 ratio flex:1、spot absolute 在 fixed 容器内）。
 * 只改 CSS：workbench/reply-review/onboarding-spotlight。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), rv = read('reply-review.css'),
  ob = read('onboarding-spotlight.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：tab/idmeta min-width 对齐 panel-tab/.who', () => {
  has(wb, '.xwb-tab{flex:1;min-width:0;/* 原版 styles.js .panel-tabs .panel-tab */');
  has(wb, '.xwb-idmeta b{display:block;min-width:0;/* 原版 styles.js .who */');
});

ok('workbench：body 滚动条高对齐 scrollbarStyles 10px', () => {
  has(wb, '.xwb-body::-webkit-scrollbar{width:10px;height:10px}/* 原版 scrollbarStyles */');
});

ok('workbench：live-open focus-visible 对齐 trend-btn', () => {
  has(wb, '.xwb-live-card.xwb-live-open:focus-visible{outline:2px solid var(--blue);outline-offset:2px}/* 原版 styles.js .trend-btn:focus-visible */');
});

ok('workbench：cta button gap/nowrap 对齐 bm-write-hero', () => {
  has(wb, '.xwb-cta button{display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}/* 原版 styles.js .bm-write-hero gap */');
});

ok('workbench：celeb-list 440 窄屏单列对齐 celeb-grid 断点', () => {
  has(wb, '@media (max-width:440px){.celeb-list{flex-direction:column;align-items:flex-start;gap:8px}}');
});

ok('reply-review：rg-send-btn is-stop hover 不再被蓝 hover 覆盖', () => {
  has(rv, '#xam-rv-root .rg-send-btn:not(.is-stop):hover:not(:disabled){ background: #1a8cd8; }');
  has(rv, '#xam-rv-root .rg-send-btn.is-stop:hover:not(:disabled){ background: #d91b27; }');
  assert.ok(!rv.includes('.rg-send-btn:hover:not(:disabled)'), '无条件 hover 已清');
});

ok('reply-review：is-replied 对齐 rg-answered 色/hover/展开/focus', () => {
  has(rv, '#xam-rv-root .rg-chip.is-replied{ color:#00764e;');
  has(rv, '#xam-rv-root .rg-chip.is-replied:hover,#xam-rv-root .rg-chip.is-replied[aria-expanded="true"]{ background:rgba(0,186,124,.15); border-color:var(--ok); }');
  has(rv, '#xam-rv-root .rg-chip.is-replied:focus-visible{ outline:2px solid var(--blue); outline-offset:2px; }');
});

ok('reply-review：cp-quota-warn 深色对齐 wrap.dark', () => {
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .cp-quota-warn{ color:#fbbf24; background:rgba(245,158,11,.12); }');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .cp-quota-warn.is-empty{ color:#fda4af; }');
});

ok('reply-review：rg-foot 520 窄屏换行对齐原版断点', () => {
  has(rv, '@media (max-width:520px){#xam-rv-root .rg-foot-left{ flex-wrap: wrap; gap: 2px; }#xam-rv-root .rg-foot-stat{ white-space: normal; }}');
});

ok('onboarding：cele-trust flex 列 gap 对齐 celeb-trust', () => {
  has(ob, 'list-style: none; display: flex; flex-direction: column; gap: 6px; margin: 10px 0 0;');
});

ok('比例条去灰保留：rbar-track 透明不回灰', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;');
  assert.ok(!/\.xwb-rbar-track\{[^}]*background:#cfd9de/.test(wb), 'rbar-track 不得灰底');
});

console.log(`\nround12_b_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
