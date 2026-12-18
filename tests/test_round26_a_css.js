/* 商店版 0.1.26 第二十六轮 A 区：CSS 数值/悬浮/动效/深色对齐。
 * 方法：原版全部 JS 内嵌 CSS 模板串与我方 src/*.css + JS 内嵌 CSS
 * （payout-celebration/update-peek/tooltip/follower-lens）数值库存
 * （hex/rgba/时长/缓动/圆角/字号/字重/字距/行高/opacity/cursor/
 * @media/@container）+ 同名选择器声明比对（rg-/cp-/exp- 234 组）+
 * JS 用类无样式扫 + 深色硬编码浅底扫 + hover 无 transition 扫。
 * 真遗漏 5 组：技能架 notes、bmsharechip 深色、bmimporttext、
 * xf-close/xsp-x 过渡、options .btn disabled。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 未移植不补：share-trial/post-markdown/telemetry/local-ai/image-quota/
 * fol-seg-lock（我方无对应 UI）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'),
  sp = read('share-poster.css'), op = read('options.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第二十六轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：技能架 notes 对齐 .desk-import-notes（原版 styles.js:2087-2093）', () => {
  has(tail(wb), '.xwb-skill-notes{flex-wrap:wrap;justify-content:space-evenly;gap:6px 8px;margin:12px 0 4px;font-size:11.5px}');
  has(tail(wb), '.xwb-skill-notes .warn{color:#e69500}');
});

ok('workbench：bmsharechip 深色对齐 .chip-xs/.chip-xs.pri 深色（原版 styles.js:2505-2512）', () => {
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-bmsharechip{background:#262a30;border-color:#3a4048}');
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-bmsharechip.on{background:rgba(29,155,240,.16);border-color:rgba(29,155,240,.35);color:#5bc0ff}');
});

ok('workbench：bmimporttext 对齐 .bm-pack-inp（原版 styles.js:2703-2708）', () => {
  has(tail(wb), '.xwb-bmimporttext{padding:7px 12px 7px 8px;border-radius:8px;border-color:var(--line);background:var(--bg);color:var(--fg);line-height:1.4;min-height:58px}');
  has(tail(wb), '.xwb-bmimporttext:focus{outline:none;border-color:var(--blue)}');
});

ok('ai-sprite-front/share-poster：关闭钮过渡对齐 .exp-close（原版 styles.js:1766-1771）+ reduced 停', () => {
  has(tail(xf), '.xf-close{transition:background .15s ease,color .15s ease}');
  has(tail(xf), '@media (prefers-reduced-motion:reduce){.xf-close{transition:none}}');
  has(tail(sp), '.xsp-x{transition:background .15s ease,color .15s ease}');
  has(tail(sp), '@media (prefers-reduced-motion:reduce){.xsp-x{transition:none}}');
});

ok('options：.btn disabled 对齐 .an-dialog button:disabled（原版 pro/analysis/styles.js:15）', () => {
  has(tail(op), '.btn:disabled{opacity:.45;cursor:default}');
  has(tail(op), '.btn:disabled:active{transform:none}');
});

ok('禁区：曝光比例条轨道保持透明（Stone 去灰口径，不改回原版 .ratio #cfd9de）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '轨道应透明');
});

console.log(`\nround26-a-css: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
