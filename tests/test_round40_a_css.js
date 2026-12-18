/* 商店版 0.1.26 第四十轮 A 区：CSS 显隐态遗漏。
 * 方法：原版 content/styles.js + content/share.js 与我方
 * src/*.css 全量比对——冷门属性值库存（outline/caret/
 * letter-spacing/aspect-ratio/inset/定位偏移/min-max/
 * line-clamp/filter/transform-origin/stroke/fill 等）、
 * 伪类/伪元素/属性选择器库存、@media/@container 断点
 * 逐条、@keyframes 名映射、组合符（+/~）/:has/:is/:empty/
 * [hidden]/!important 规则逐条、逻辑属性与 animation-delay
 * 库存；逐候选回原版上下文与我方 JS 载体核对，改名等值/
 * 简写等值/继承等值/内联覆盖/结构不同剔除。另审我方
 * JS .hidden 赋值载体：CSS display 声明压过 UA
 * [hidden]{display:none} 者即真遗漏。
 * 真遗漏 4 组：head-actions 钮 hidden、画廊失败图 hidden、
 * 飞行期 xf-hidden 无效、施法期 mascot-cloud hidden。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/结构不同/既有口径/非 CSS 文件，不补）：
 * share-trial、post-markdown、desk 编辑器/标签/技能架整卡与
 * desk-floating sp-*、analysis an-* 简化形、membership
 * pro-wait/pro-activate/image-quota/set-pq/fol-seg-lock、
 * rg-history/rg-all-done、celeb-sparks、paint 生图、
 * cp-peek-vel、bm-perf-pill、ins-bars 与 ins-spell-scholar
 * orbit reverse、cp-persona-collapse、cp-bd-cards、
 * set-group 分组结构（含 :last-of-type）、set-select 自定义
 * chevron（既有口径）、ob-svg 插画（咱们 ob-step 无 svg
 * 载体）、cp-src-body-text.is-long line-clamp 6（咱们 JS
 * 未加 is-long 类，归 C 区）、cp-author-wrap max-width 132
 * 与 rg-list>.cp-err max-width 448（无对应载体）、
 * radar-reading ins-refresh var(--ix/iy) 定位（咱们趋势卡
 * 固定 right 10/31 结构不同）、cp-bubble ≤1080px fixed
 * right/bottom 16（咱们 xf-card 跟随定位结构不同）、
 * .status-badge.is-off/is-neutral、.cp-v-chip/.cp-vm-pill
 * 基值、.set-gq-bar 基值我方无载体；payout-celebration/
 * update-peek/composer-polish 样式在 JS 内联（归 C 区）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), af = read('ai-sprite-front.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第四十轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：head-actions 钮 hidden 对齐 button.b[hidden]（原版 share.js:4021、styles.js:185-199）', () => {
  has(tail(wb), '.xwb-head-actions button[hidden]{display:none}');
});

ok('workbench：画廊失败图 hidden 对齐 .cp-light-stage img 无 display（原版 styles.js:3412-3413）', () => {
  has(tail(wb), '.xwb-gallery-stage img[hidden]{display:none}');
});

ok('ai-sprite-front：飞行期 xf-hidden 对齐 .cp-mascot.flight-hidden（原版 styles.js:4059）', () => {
  has(tail(af), '.xf-mascot.xf-hidden,.xf-peek-sprite.xf-hidden{opacity:0!important;transition:none!important}');
});

ok('ai-sprite-front：施法期 mascot-cloud hidden 对齐 casting:has(.cp-work) 藏 svg（原版 styles.js:526）', () => {
  has(tail(af), '.xf-mascot .xf-mascot-cloud[hidden]{display:none}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第四十轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
