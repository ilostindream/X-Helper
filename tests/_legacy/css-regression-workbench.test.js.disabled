/* 商店版 0.1.26 第十一轮 B 区：CSS 数值/动效（workbench.css 除外，A 区）。
 * 方法：原版全部 JS 内嵌 CSS 逐模板解析（content/styles.js、share.js、
 * membership/analysis/telemetry styles、main/update-peek/payout 等）与咱们
 * 非 workbench 10 个 CSS 逐选择器映射（xf-→cp-、xwb-→裸名、xsp-→share.js
 * 裸名、xrk-→cp-/pill-f/icon-btn）+ 声明指纹 + @keyframes 全比 + 时长/
 * z-index/断点集合扫 + JS 用类无 CSS 扫 + prefers/data-theme 深色镜像扫。
 * 人工甄别误报：通用名（.btn/.card/.row 等跨 shadow 根）、简写覆盖、
 * var/hex 等价、机制等价（spot absolute 在 fixed 容器内、cast-card
 * left/top 过渡、cc-ava grid 居中、loading flex-end 舞台）。
 * 禁止恢复媒体备份/post-markdown 样式；比例条去灰在 workbench（A 区）不动。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const xf = read('ai-sprite-front.css'),
  ob = read('onboarding-spotlight.css'), xrk = read('x-rank.css'),
  tip = read('tip.css'), opt = read('options.css'), pop = read('popup.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('ai-sprite-front：cp-gallery/dc/cc/tpl 对齐原版', () => {
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;/* 原版 styles.js .cp-candidate .cp-gallery-item */');
  has(xf, '.xf-dc-tag{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}/* 原版 styles.js .cp-dc-tag */');
  has(xf, 'font-size:12px;font-weight:800;line-height:25px;text-align:center}/* 原版 styles.js .cp-cc-ava */');
  has(xf, 'transition:border-color .15s,background .15s,color .15s}/* 原版 styles.js .cp-tpl transition */');
  assert.ok(!xf.includes('transition:all .15s ease'), 'xf-style transition:all 已清');
});

ok('onboarding：data-theme 深色镜像 cele-chip/pro/count', () => {
  has(ob, 'html[data-xam-theme="dark"] .xwb-cele-chip { border-color: #2f3336; }');
  has(ob, 'html[data-xam-theme="dark"] .xwb-cele-pro span, html[data-xam-theme="dark"] .xwb-cele-count { color: #71767b; }');
});

ok('x-rank：xrk-btn icon-btn 按压动效', () => {
  has(xrk, '.xrk-btn { transition: background .14s ease, color .14s ease, transform .12s ease; }');
  has(xrk, '.xrk-btn:active { transform: scale(.93); } /* 原版 styles.js .tools .icon-btn:active */');
});

ok('tip：tip-layer box-sizing/overflow-wrap', () => {
  has(tip, 'box-sizing: border-box; /* 原版 styles.js .tip-layer */');
  has(tip, 'overflow-wrap: anywhere; /* 原版 styles.js .tip-layer */');
  has(tip, 'border-radius: 8px;'); // 既有黑气泡规格保留（原版 tip-layer 12，见报告残差）
});

ok('options/popup：danger 字重/chip 过渡/ghost 边框对齐原版', () => {
  has(opt, '.btn.danger { color: #f4212e; border-color: transparent; font-weight: 400; } /* 原版 styles.js .btns .danger */');
  has(opt, 'transition: background .14s ease, color .14s ease, border-color .14s ease; /* 原版 styles.js .pill-f 动效 */');
  has(pop, '.btn.ghost { background: rgba(29,155,240,.10); color: var(--xh-blue); border: 1px solid rgba(29,155,240,.26); }');
  has(pop, '.btn.ghost:hover { background: rgba(29,155,240,.18); color: var(--xh-blue); border-color: rgba(29,155,240,.48); }');
});

ok('误报守卫：机制等价/上下文数值不回退', () => {
  has(xf, '.xf-gallery-item{display:block;position:relative;flex:0 0 min(80px,29%);aspect-ratio:3/4;border-radius:9px;overflow:hidden;background:#172431;cursor:zoom-in}'); // .cp-gallery-item 本体
  has(xf, '.xf-rail{display:flex;gap:6px;'); // .cp-rail 基础 gap
  has(ob, '.xwb-spot-dim { position: absolute;'); // fixed 容器内 absolute 等价原版 fixed
});

console.log(`\nround11_b_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
