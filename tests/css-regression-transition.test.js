/* 商店版 0.1.26 第三十轮 A 区：CSS 数值遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css+JS 全量比对——
 * hex/rgba/时长/字号/圆角/阴影/transition/padding/margin/gap/
 * opacity/transform 值库存、规则声明指纹（同名选择器有效值漂移、
 * 匹配选择器缺失属性）、未匹配选择器（我方有 DOM 载体）、
 * keyframes 体、深色/hover/focus/disabled/reduced-motion 规则。
 * 真遗漏 4 组：voice-copy 已停用徽标 is-off、trend 高亮环、
 * chip-xs disabled、voice-editor 遮罩色。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/非 CSS 文件，不补）：period-reference 数值在
 * workbench.js 内联 style（宽 274/阴影 0 4px 24px #0002 等，
 * 归 C/D 区）；cp-peek-vel/cp-rel/bm-perf-pill/cp-row-thumb-badge/
 * ob-svg/desk-floating/paint 生图我方无对应 DOM；
 * desk-week 与 studio-week 结构不同（归 D 区）；
 * .17s/.88s/120ms/2.7s 时长属 analysis/post-markdown/share-trial
 * 未移植模块。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：已停用徽标对齐 .status-badge.is-off（原版 styles.js:100-109）', () => {
  has(tail(wb), '.xwb-voice-copy em{display:inline-flex;align-items:center;flex:none;gap:2px;padding:0 5px;border-radius:9px;font-size:10.5px;line-height:17px;font-weight:500;white-space:nowrap;color:#606c76;background:#eef0f2}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-voice-copy em{color:#a1aab2;background:#30353a}');
});

ok('workbench：trend 高亮环对齐 .trend-btn.metric-highlight（原版 styles.js:2810）', () => {
  has(tail(wb), '.xwb-live-today.xwb-metric-highlight,.xwb-live-7d.xwb-metric-highlight{box-shadow:0 0 0 1px var(--blue)}');
});

ok('workbench：chip-xs disabled 对齐 .desk .chip-xs:disabled（原版 styles.js:2052）', () => {
  has(tail(wb), '.xwb-chip-xs:disabled{opacity:.5;cursor:default}');
});

ok('ai-sprite-front：voice-editor 遮罩对齐 .desk-editor::backdrop（原版 styles.js:2002）', () => {
  has(tail(xf), '.xf-voice-editor{background:rgba(10,22,36,.44)}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
