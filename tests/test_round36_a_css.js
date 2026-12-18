/* 商店版 0.1.26 第三十六轮 A 区：CSS 数值/悬浮/动效遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css 全量比对——
 * 声明值库存、精确选择器有效值漂移、后缀/归一映射状态类
 * （hover/active/focus-visible/disabled）、深色变体映射、
 * @media/@container 断点块、@keyframes 帧体、属性/:has
 * 选择器、JS 用类无样式、!important 压死后置态、同选择器
 * 级联覆盖；逐候选回原版上下文与我方载体核对，改名等值/
 * 继承等值/内联覆盖/结构不同剔除。
 * 真遗漏 3 组：topic-go 深色变体（同值误映射 hitgo）、
 * bmwrite 与 chip-xs pri/bm-write-btn 形制漂移、set-mode
 * 借 ai-engine-card.on 数值且深色 hover 与 set-engine 互换。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 残差（无载体/未移植/结构不同/既有口径，不补）：share-trial、
 * post-markdown、desk 编辑器/标签/技能架整卡与 248/255/265/
 * 284 容器块、analysis an-* 简化形、membership pro-wait/
 * pro-activate/image-quota/set-pq、rg-history/rg-all-done、
 * celeb-sparks、paint 生图、cp-peek-vel、bm-perf-pill、
 * ins-bars、cp-persona-collapse、cp-bd-cards、set-select
 * 自定义 chevron（既有口径）；.xf-slot-title:empty 原版
 * styles.js:3349 有载体类但我方 JS 恒填充标题行，不补；
 * max-height:440 is-discover src-card 收缩我方无 is-discover
 * 载体（src-card 恒 compact），不扩大套用。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第三十六轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：topic-go 深色对齐 .wrap.dark .ins-topic-go（原版 styles.js:321）', () => {
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-topic-go{background:rgba(29,155,240,.18);color:#5bc0ff}');
});

ok('workbench：bmwrite 对齐 .chip-xs.pri/.bm-write-btn（原版 styles.js:2505-2512,2669,4318）', () => {
  has(tail(wb), '.xwb-bmwrite{display:inline-flex;align-items:center;gap:3px;height:22px;padding:0 8px;font-size:11px;font-family:inherit;white-space:nowrap;background:rgba(29,155,240,.11);border-color:rgba(29,155,240,.28);color:var(--blue)}');
  has(tail(wb), '.xwb-bmwrite:hover{background:rgba(29,155,240,.2);border-color:var(--blue);color:var(--blue)}');
  has(tail(wb), '.xwb-bmwrite[data-act="bm-write"]{height:23px;padding:0 6px;gap:2px}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-bmwrite{background:rgba(29,155,240,.16);border-color:rgba(29,155,240,.35);color:#5bc0ff}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-bmwrite:hover{background:rgba(29,155,240,.2);border-color:var(--blue);color:#5bc0ff}');
});

ok('workbench：set-mode/set-engine 对齐 .mode-card.on/.ai-engine-card:hover（原版 styles.js:616-621,4332）', () => {
  has(tail(wb), '.xwb-set-mode.on{background:rgba(29,155,240,.06)}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-set-mode.on{background:rgba(29,155,240,.12)}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-set-mode:hover{border-color:#b9cad3}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-set-engine:hover{border-color:#4a525c}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第三十六轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
