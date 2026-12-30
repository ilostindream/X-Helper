/* 商店版 0.1.26 第二十七轮 A 区：CSS 数值遗漏。
 * 方法：原版全部 JS 内嵌 CSS（3616 规则/193 keyframes/71 media·container）
 * 与我方 src/*.css（5123 规则）+ JS 内嵌 CSS（3591 规则）全量比对——
 * 同名选择器上下文感知比对、逐属性数值库存、改名规则声明指纹匹配
 * （简写展开+变量前缀归一）、keyframes 体比对、断点库存、深色覆盖、
 * hover/active/focus/disabled 状态库存、JS 用类无样式扫、inline style 扫、
 * ai-sprite.css/ai-sprite-front.css 漂移扫、reduced-motion 覆盖扫。
 * 真遗漏 6 组：bmgroups 横滚渐隐、bmsharecheck 复选框 accent、
 * tz 搜索 placeholder、cp-photo-pick hover 禁用守卫、cele-pro hover/active、
 * set-engine 深色 .on 底色。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 未移植不补：share-trial/post-markdown/telemetry/local-ai/grok-image/
 * image-quota/fol-seg-lock（我方无对应 UI）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'),
  ob = read('onboarding-spotlight.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第二十七轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：bmgroups 横滚渐隐对齐 .pill-filters.scroll-x（原版 styles.js:2304-2309）', () => {
  has(tail(wb), '.xwb-bmgroups{overflow-x:auto;scrollbar-width:none;padding-right:10px;');
  has(tail(wb), 'mask-image:linear-gradient(90deg,#000 0,#000 calc(100% - 14px),transparent 100%)}');
  has(tail(wb), '.xwb-bmgroups::-webkit-scrollbar{display:none}');
});

ok('workbench：bmsharecheck 复选框对齐 .bm-pack-opt input（原版 styles.js:2699）', () => {
  has(tail(wb), '.xwb-bmsharecheck input{margin:0;accent-color:var(--blue)}');
});

ok('workbench：tz 搜索 placeholder 对齐 .tz-search-inp::placeholder（原版 styles.js:4982）', () => {
  has(tail(wb), '.xwb-tz-search-inp::placeholder{color:var(--mute)}');
});

ok('ai-sprite-front：cp-photo-pick hover 禁用守卫（原版 styles.js:3643）', () => {
  has(xf, '.cp-photo-pick:not([aria-pressed="true"]):hover:enabled{background:#091624a8;border-color:var(--xf-blue)}');
  assert.ok(!xf.includes('.cp-photo-pick[aria-pressed="false"]:hover'), '旧无守卫 hover 应已移除');
});

ok('onboarding：cele-pro hover/active 对齐 .celeb-pro-card（原版 pro/membership/styles.js:64-83）', () => {
  has(tail(ob), '.xwb-cele-pro{transition:background .15s ease,border-color .15s ease,transform .12s ease}');
  has(tail(ob), '.xwb-cele-pro:hover{background:linear-gradient(135deg,rgba(245,179,1,.18) 0%,rgba(245,179,1,.07) 100%);border-color:rgba(245,179,1,.52)}');
  has(tail(ob), '.xwb-cele-pro:active{transform:scale(.99)}');
  has(tail(ob), 'html[data-xam-theme="dark"] .xwb-cele-pro:hover{background:linear-gradient(135deg,rgba(245,179,1,.24) 0%,rgba(245,179,1,.09) 100%);border-color:rgba(245,179,1,.56)}');
  has(tail(ob), '@media (prefers-reduced-motion:reduce){.xwb-cele-pro{transition:none}');
});

ok('workbench：set-engine 深色 .on 对齐 .wrap.dark .ai-engine-card.on（原版 styles.js:4335）', () => {
  has(tail(wb), 'html[data-xam-theme="dark"] .xwb-set-engine.on{background:rgba(29,155,240,.14)}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第二十七轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
