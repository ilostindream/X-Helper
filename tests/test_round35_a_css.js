/* 商店版 0.1.26 第三十五轮 A 区：CSS 数值/悬浮/动效遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 声明值库存、精确选择器有效值漂移、后缀映射（cp-/xwb-/xf-）、
 * 深色变体映射、@media/@container 断点、@keyframes 帧体、
 * 伪类/属性选择器库存、JS 用类无样式、无效声明、
 * !important 压死后置态、简写覆盖长写；逐候选回原版上下文
 * 与我方载体核对，改名等值/内联覆盖/全局 reduced 覆盖剔除。
 * 真遗漏 3 组：hover-preview align-items 基值、analysis 历史行
 * 字重基值、share 海报提示状态色。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/JS 接线归 C 区，不补）：share-trial、
 * post-markdown、desk 编辑器/标签整卡、analysis an-details/
 * an-log/an-composer 简化形、membership pro-wait/pro-activate/
 * image-quota/set-pq、rg-history/rg-all-done/rg-settings-layer、
 * celeb-sparks、paint 生图、cp-peek-vel、bm-perf-pill、
 * ins-bars、set-select 自定义 chevron（既有口径）；
 * .xsp-note 状态色 CSS 已补，share-poster.js 尚未给 noteEl
 * 加 ok/err 类（C 区接线后才生效）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), sp = read('share-poster.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十五轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：hover-preview 垂直居中对齐 .cp-hover-preview（原版 styles.js:3386-3388）', () => {
  has(tail(wb), '.xwb-hover-preview{align-items:center}');
});

ok('workbench：analysis 历史行字重对齐 .an-dialog button/.an-recent-list（原版 analysis/styles.js:13,66）', () => {
  has(tail(wb), '.xwb-ask-recent,.xwb-ask-all,.xwb-ask-back{font-weight:500}');
  has(tail(wb), '.xwb-ask-recent[aria-current="true"]{font-weight:600}');
});

ok('share-poster：提示状态色对齐 .msg.ok/.msg.err（原版 share.js:4010-4011）', () => {
  has(tail(sp), '.xsp-note.ok{color:#00a36c}');
  has(tail(sp), '.xsp-note.err{color:#c77700}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十五轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
