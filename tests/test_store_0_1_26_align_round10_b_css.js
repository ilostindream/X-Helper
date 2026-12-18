/* 商店版 0.1.26 第十轮 B 区：CSS 数值遗漏全量扫。
 * 出处：原版 src/content/styles.js（+ pro/membership、pro/analysis、
 * store/telemetry styles.js）逐选择器比对：精确映射（xwb-→裸名、xf-→cp-、
 * xexp-→exp-）合并级联后比声明 + 声明指纹匹配改名组件 + @keyframes 全比，
 * 人工甄别机制等价/上下文误报（见报告清单）。只改 CSS：
 * ai-sprite-front/workbench/reply-review/options/popup/x-rank。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const xf = read('ai-sprite-front.css'), wb = read('workbench.css'),
  rv = read('reply-review.css'), opt = read('options.css'),
  pop = read('popup.css'), xrk = read('x-rank.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('ai-sprite-front：style-ic/topic/idea 输入框对齐原版 cp-tpl-ic/cp-topic-inp/cp-idea-inp', () => {
  has(xf, 'object-fit:contain;pointer-events:none;/* 原版 styles.js .cp-tpl-ic */');
  has(xf, '.xf-topic textarea{width:100%;box-sizing:border-box;min-height:0;padding:1px 0;border:0;background:transparent;color:var(--xf-fg);font:inherit;font-size:12px;line-height:1.4}/* 原版 styles.js .cp-topic-inp */');
  has(xf, 'font:inherit;font-size:12px;line-height:1.5;/* 原版 styles.js .cp-idea-inp font:inherit */');
  assert.ok(!xf.includes('font:12px/1.5 inherit'), '无效 font 简写已清');
});

ok('ai-sprite-front：ld-waves/ld-edge 对齐原版 .ld-waves/.ld-edge', () => {
  has(xf, '.xf-ld-waves{position:absolute;inset:0;z-index:0;width:100%;height:100%;pointer-events:none}/* 原版 styles.js .ld-waves */');
  has(xf, '.xf-ld-edge{box-sizing:border-box;position:absolute;inset:0;z-index:1;border-radius:12px;padding:6px;pointer-events:none;/* 原版 styles.js .ld-edge */');
});

ok('ai-sprite-front：carousel stack 全套对齐原版 .cp-carousel.stack', () => {
  has(xf, '.xf-carousel-stack{flex-direction:column;gap:7px;overflow-x:visible;overflow-y:auto;max-height:296px;scroll-snap-type:none;padding:2px 10px 2px 2px;margin:0 -8px 0 -2px;overscroll-behavior-y:contain}/* 原版 styles.js .cp-carousel.stack */');
  has(xf, '.xf-carousel-stack .xf-draft{flex:none;width:100%;padding:7px 9px;scroll-snap-align:none}');
  has(xf, '.xf-carousel-stack .xf-dc-head{margin-bottom:3px}/* 原版 styles.js .cp-carousel.stack .cp-dc-head */');
  has(xf, '.xf-carousel-stack .xf-dc-text{min-height:38px;max-height:92px;line-height:1.45;padding:1px 10px 1px 2px}');
});

ok('ai-sprite-front：xf-pop 关键帧/滚动条色对齐原版 xp-pop/scrollbarStyles', () => {
  has(xf, '@keyframes xf-pop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}/* 原版 styles.js xp-pop */');
  has(xf, '.xf-card::-webkit-scrollbar-thumb:hover{background:rgba(83,100,113,.44)}/* 原版 scrollbarStyles --xp-scroll-hover */');
  has(xf, '.xf-card::-webkit-scrollbar-thumb:active{background:rgba(83,100,113,.56)}/* 原版 scrollbarStyles --xp-scroll-active */');
  has(xf, '.xf-persona-list::-webkit-scrollbar-thumb:hover{background:rgba(83,100,113,.44)}');
  has(xf, '.xf-carousel::-webkit-scrollbar-thumb:hover{background:rgba(83,100,113,.44)}');
  assert.ok(!xf.includes('rgba(83,100,113,.42)}'), '旧滚动条 hover .42 已清');
});

ok('workbench：head flex/mini 折线/studio-empty 对齐原版', () => {
  has(wb, '.xwb-card .xwb-head{display:grid;flex:none;/* 原版 styles.js .head */');
  has(wb, '.xwb-mini polyline{fill:none;stroke:var(--blue);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}/* 原版 styles.js .spark .ln */');
  has(wb, 'color:var(--mute);font-size:13px;line-height:1.5}/* 原版 styles.js .exp-empty */');
});

ok('workbench：ins-flight scholar 变量/chip/rate/diag 对齐原版', () => {
  has(wb, '.xwb-ins-flight .ws-scholar{--xwb-ins-loop:ws-read;--xwb-ins-rest:-5deg}/* 原版 styles.js .ins-flight .ws-scholar */');
  has(wb, '.xwb-chip-xs:hover{border-color:var(--blue);color:var(--blue);text-decoration:none}/* 原版 styles.js .chip-xs:hover */');
  has(wb, '.xwb-rate-card:hover{background:rgba(29,155,240,.12);border-color:rgba(29,155,240,.45);text-decoration:none}/* 原版 styles.js .rate-card:hover */');
  has(wb, '.xwb-diag-txt b,.xwb-rate-txt b{font-size:12px;color:var(--fg)}/* 原版 styles.js .diag-txt b/.rate-txt b */');
});

ok('reply-review：scan spin box-sizing/xgpla-spark will-change 对齐原版', () => {
  has(rv, 'flex:none;box-sizing:border-box;/* 原版 styles.js .cp-spin */border:2px solid rgba(29,155,240,.24);');
  has(rv, 'pointer-events:none;will-change:transform,opacity;/* 原版 styles.js .hs-fly-spark */color:#f91880');
});

ok('options/popup：switch cursor/input 定位/live-dot flex 对齐原版', () => {
  has(opt, '.sw { position: relative; display: inline-block; width: 42px; height: 24px; flex: none; cursor: pointer; } /* 原版 styles.js .switch */');
  has(opt, '.sw input { position: absolute; opacity: 0; width: 0; height: 0; } /* 原版 styles.js .switch input */');
  has(opt, 'background:#00ba7c;flex:none;/* 原版 styles.js .live-dot */');
  has(pop, '.sw { position: relative; display: inline-block; flex: none; cursor: pointer; } /* 原版 styles.js .switch */');
});

ok('x-rank：sample-text 行高对齐原版 .cp-row-txt', () => {
  has(xrk, 'line-height: 1.38; /* 原版 styles.js .cp-row-txt */');
});

ok('比例条去灰保留（Stone 口径，不改回原版灰底）', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;/* 与原版 .ratio 灰底 #cfd9de 的差异:Stone 要求去灰,轨道保持透明,勿改回灰底 */');
  assert.ok(!wb.includes('.xwb-rbar-track{background:#cfd9de}'), '占比轨道透明');
});

ok('误报守卫：机制等价/上下文数值不回退', () => {
  has(wb, '.xwb-money b{font-size:23px;'); // .big-row .big（非 .big 26px）
  has(xf, '.cp-rail{display:flex;gap:8px;'); // .cp-choices .cp-rail 上下文
  has(xf, '.xf-rail{display:flex;gap:6px;'); // .cp-rail 基础值
  has(xf, '.xf-gallery-item{display:block;position:relative;flex:0 0 min(80px,29%);aspect-ratio:3/4;border-radius:9px;overflow:hidden;background:#172431;cursor:zoom-in}'); // .cp-gallery-item
  has(wb, '.xwb-spark-wrap{position:relative;display:block;width:100%;height:22px;margin-top:3px;flex:none}'); // .spark-wrap.compact
});

console.log(`\nround10_b_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
