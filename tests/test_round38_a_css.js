/* 商店版 0.1.26 第三十八轮 A 区：CSS 数值/悬浮/字体族遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 冷门属性库存（animation-name/all/appearance/cursor:text·wait/
 * backdrop-filter/mask 等）、后缀映射缺失新属性、单类选择器
 * 有效值漂移、后代元素（svg/img/span/b/em）规则、font 简写
 * 拆长写丢 font-family、button/input 字体族载体、深色双镜像
 * （prefers vs data-xam-theme）完整性、同选择器级联冲突、
 * !important 压死后置态；逐候选回原版上下文与我方载体核对，
 * 改名等值/简写等值/继承等值/内联覆盖/结构不同剔除。
 * 真遗漏 3 组：tip 内 detail-result 列距、foot chip svg
 * 颜色/过渡/flex、share 海报 tpl/cp 钮字体族。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/结构不同/既有口径/非 CSS 文件，不补）：
 * share-trial、post-markdown、desk 编辑器/标签/技能架整卡与
 * desk-floating sp-* animation-name、analysis an-* 简化形、
 * membership pro-wait/pro-activate/image-quota/set-pq/fol-seg-lock、
 * rg-history/rg-all-done、celeb-sparks、paint 生图、cp-peek-vel、
 * bm-perf-pill、ins-bars、cp-persona-collapse、cp-bd-cards、
 * set-group 分组结构、set-select 自定义 chevron（既有口径）；
 * .status-badge.is-off/is-neutral、.cp-v-chip/.cp-vm-pill 基值、
 * .set-gq-bar 基值、.xf-read-link 我方 JS 无载体（死样式）；
 * .spot-dim/.spot-ring/.spot-tip absolute 在 fixed inset:0
 * 容器内与原版 fixed 等值；button{font:inherit} 全局重置
 * 我方非 shadow 不照搬（特异性会压单类字号），仅补原版
 * 显式 font 简写处的 font-family；payout-celebration/
 * update-peek/composer-polish 样式在 JS 内联（归 C 区）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), sp = read('share-poster.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十八轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：tip 内 detail-result 列距对齐 .tip-layer .detail-result（原版 styles.js:1048）', () => {
  has(tail(wb), '.xwb-tip-layer .xwb-detail-result{column-gap:8px}');
});

ok('workbench：foot chip svg 对齐 .foot .chip svg/.gh svg/:hover svg（原版 styles.js:568-571）', () => {
  has(tail(wb), '.xwb-foot-chip svg{color:var(--mute);transition:color .15s;flex:none;display:block}');
  has(tail(wb), '.xwb-foot-chip.xwb-foot-gh svg{color:var(--fg)}');
  has(tail(wb), '.xwb-foot-chip:hover svg{color:var(--blue)}');
  // hover 规则须在 gh 规则之后（同特异性，后置胜出）
  assert.ok(tail(wb).indexOf('.xwb-foot-chip:hover svg') > tail(wb).indexOf('.xwb-foot-chip.xwb-foot-gh svg'), 'hover svg 应在 gh svg 之后');
});

ok('share-poster：tpl/cp 钮字体族对齐 .tpl/.cp-btn font 简写 FONT 栈（原版 share.js:13,3951,3962）', () => {
  has(tail(sp), '.xsp-cp,.xsp-tpl{font-family:inherit}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十八轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
