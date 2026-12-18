/* 商店版 0.1.26 第七轮 C 区：CSS/UI 数值全量扫遗漏。
 * 出处：原版 src/content/styles.js、src/pro/membership/styles.js、
 * src/pro/analysis/styles.js 逐选择器比对（映射 xwb-→裸名、xf-→cp-、
 * xexp-→exp-、xsp-→裸名，另加声明指纹匹配改名组件）。
 * 只改 CSS：src/workbench.css、src/ai-sprite-front.css、src/reply-review.css。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const wb = fs.readFileSync('src/workbench.css', 'utf8');
const xf = fs.readFileSync('src/ai-sprite-front.css', 'utf8');
const rv = fs.readFileSync('src/reply-review.css', 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench 头部/快捷行数值对齐原版', () => {
  has(wb, '.xwb-head-actions{display:flex;flex:none;container-type:inline-size;margin-bottom:4px;padding:0 8px 3px;'); // .panel-actions
  has(wb, '.xwb-tools{position:relative;'); // .tools
  has(wb, 'line-height:1;background:rgba(15,20,25,.08);color:#333;'); // .pt-badge
  has(wb, 'transition:background .15s ease,color .15s ease,border-color .15s ease,box-shadow .15s ease,transform .12s ease}/* 原版 pro/membership/styles.js .tools .pro-head-btn */');
  has(wb, '.xwb-card .xwb-probadge .xwb-pro-mascot{transition:transform .18s cubic-bezier(.2,.8,.2,1)}');
  has(wb, '.xwb-card .xwb-probadge:hover .xwb-pro-mascot{transform:translateY(-1px) scale(1.06)}');
});

ok('workbench 卡片/引导/tip 数值对齐原版', () => {
  has(wb, '.xwb-diag-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;'); // .diag-ic
  has(wb, '.xwb-diag-go,.xwb-rate-go{flex:none;font-size:11px;font-weight:700;color:var(--blue);white-space:nowrap}');
  has(wb, '.xwb-ob-top{display:flex;align-items:flex-start;'); // .ob-top
  has(wb, '.celeb-btn{flex:0 0 auto;min-width:176px;'); // .celeb-btn
  has(wb, '.cp-spirit img{display:block;position:absolute;'); // .cp-spirit img
  has(wb, '.xwb-tip-layer a.sw-post{text-decoration:none;color:inherit;border-radius:6px;cursor:pointer;margin:0 -5px;padding:3px 5px;transition:background-color .12s ease}');
  has(wb, 'transition:transform .16s ease}'); // .radar-write .pri i
});

ok('analysis 数值对齐原版 pro/analysis/styles.js', () => {
  has(wb, '.xwb-analysis-chip{min-height:38px;padding:0 12px;border-radius:24px;border:0;background:transparent;color:var(--mute);');
  has(wb, '.xwb-analysis-chip.on{background:rgba(29,155,240,.13);color:var(--an-accent);font-weight:700}');
  has(wb, '.xwb-analysis-sug{padding:6px 11px;border-radius:8px;border:0;');
  has(wb, '.xwb-analysis-sug.on,.xwb-analysis-sug:hover{color:var(--an-accent);background:var(--line)}');
  has(wb, '.xwb-analysis-input:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 2px rgba(29,155,240,.07)}');
  has(wb, '.xwb-analysis-run:hover:not(:disabled){background:#168bda}');
  has(wb, '.xwb-analysis-run:disabled{opacity:.45;cursor:default}');
  has(wb, '@media (max-width:465px){.xwb-analysis-chip{padding:0 7px;font-size:13px}');
});

ok('ai-sprite-front 面板/草稿数值对齐原版 cp-*', () => {
  has(xf, '.xf-top{align-items:flex-start;padding-right:28px}'); // .cp-top
  has(xf, '.xf-close{top:10px;right:10px}'); // .cp-x
  has(xf, '.xf-slot-title{position:relative;'); // .cp-slot-title
  has(xf, '.xf-slot-foot{position:relative;'); // .cp-slot-foot
  has(xf, '.cp-photo-tag{position:absolute;left:6px;bottom:6px;'); // .cp-candidate .cp-gallery-item span
  has(xf, '.xf-dc-count{--fill-color:rgba(29,155,240,.28);min-width:62px;box-sizing:border-box;'); // .cp-dc-cnt
  has(xf, 'color:var(--xf-fg);');
  has(xf, '.xf-dc-count.warn{--fill-color:rgba(245,179,1,.2);color:#854600}');
  has(xf, '.xf-dc-count.over{--fill-color:rgba(244,33,46,.12);color:#b31243;font-weight:700}');
});

ok('ai-sprite-front AI条/免打扰/火花数值对齐原版', () => {
  has(xf, '.cp-ai-quota{flex:1;min-width:0;display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;');
  has(xf, '.cp-ai-act{flex:none;padding-left:6px;');
  has(xf, 'font-weight:600;white-space:nowrap}/* 原版 styles.js .cp-ai-act */');
  has(xf, '.cp-ai-ic svg{width:12px;height:12px;display:block}');
  has(xf, '.xf-mute-wrap{position:relative;display:inline-flex;align-items:center}'); // .cp-mute-wrap
  has(xf, '.xf-bell-ic svg{width:13px;height:13px;display:block}');
  has(xf, '.cp-bell-ic{display:block;flex:none;overflow:visible}');
  has(xf, 'clip-path:polygon(50% 0%,63% 37%,100% 50%,63% 63%,50% 100%,37% 63%,0% 50%,37% 37%)'); // .hs-fly-spark
  has(xf, 'will-change:transform,opacity;clip-path:polygon(50% 0%,63% 37%');
});

ok('reply-review 数值对齐原版', () => {
  has(rv, '.rg-segs .seg{ flex: 1; text-align: center; padding: 5px 0; font-size: 11.5px; }');
  has(rv, '.rg-uncertain-link{display:inline-flex;align-items:center;');
  has(rv, '.tz-flag-wrap{box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}');
});

ok('误报守卫：前轮已定数值不回退', () => {
  has(xf, '.cp-rail{display:flex;gap:8px;'); // 候选上下文 .cp-choices .cp-rail
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;');
  has(wb, '.xwb-spark-wrap{position:relative;display:block;width:100%;height:22px;'); // .spark-wrap.compact
  assert.ok(!wb.includes('.xwb-rbar-track{background:#cfd9de}'), '占比轨道透明（既有断言）');
});

console.log(`\nround7_c_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
