/* 商店版 0.1.26 第二十九轮 A 区：CSS 数值遗漏。
 * 方法：原版全部 JS 内嵌 CSS 与我方 src/*.css+JS 全量比对——
 * 数值库存（hex/rgba/时长/字号/阴影/圆角）、规则声明指纹、
 * 同名选择器漂移、JS 用类无样式、keyframes 体、深色规则值、
 * hover/focus/active/disabled 值、transition/animation 全声明、
 * @media/@container 断点库存。
 * 真遗漏 5 组：ob 弹窗内步距/标题、since-wave 竖线/圆点/pending、
 * cp-vm-pill hover 徽标内描边、desk-editor 输入 focus 环、
 * celeb-textarea/options 精灵面板输入 focus。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio #cfd9de。
 * 未移植不补：share-trial/post-markdown/telemetry/local-ai/
 * grok-image/paint 生图/image-quota/fol-seg-lock/celeb-sparks
 * （我方无对应 DOM，CSS 单独补无载体）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'),
  as = read('ai-sprite.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const tail = (css) => css.slice(css.lastIndexOf('第二十九轮 A 区'));
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：ob 弹窗步距对齐 .ob-modal .ob-step（原版 styles.js:1487-1489）', () => {
  has(tail(wb), '.xwb-ob-modal .xwb-ob-step,.xwb-ob-modal .xwb-ob-final{padding:10px 11px;gap:12px}');
  has(tail(wb), '.xwb-ob-modal .xwb-ob-info b{font-size:13px}');
});

ok('workbench：chart-hit 竖线/圆点对齐 .since-wave-vline/.since-wave-dot（原版 styles.js:1282-1291）', () => {
  has(tail(wb), 'top:2px;bottom:2px;background:rgba(29,155,240,.38)}');
  has(tail(wb), '.xwb-chart-hit.is-pending:hover::before,.xwb-chart-hit.is-pending:focus::before,.xwb-chart-hit.is-pending.is-tip-active::before{background:none;border-left:1px dashed var(--blue);opacity:1}');
  has(tail(wb), 'border:1.5px solid var(--bg);box-sizing:border-box;box-shadow:0 0 0 3px rgba(29,155,240,.22);transform:translate(-50%,-50%) scale(1.2)}');
});

ok('ai-sprite-front：bench-pill hover 徽标对齐 .cp-vm-pill.on:hover（原版 styles.js:3019）', () => {
  has(tail(xf), '.xf-bench-pill.on:hover:not(:disabled) .xf-status-badge{box-shadow:inset 0 0 0 1px currentColor}');
});

ok('ai-sprite-front：ve 输入 focus 对齐 .desk-editor input:focus（原版 styles.js:2012）', () => {
  has(tail(xf), '.xf-ve-card input:focus{outline:2px solid rgba(29,155,240,.15)}');
});

ok('ai-sprite：options 精灵面板 focus 对齐 .celeb-textarea:focus/.desk-editor input:focus（原版 styles.js:1696/2012）', () => {
  has(tail(as), '.as-field textarea:focus{outline:none;border-color:var(--as-blue);box-shadow:0 0 0 2px rgba(29,155,240,.12)}');
  has(tail(as), '.as-lang select:focus{outline:2px solid rgba(29,155,240,.15);border-color:var(--as-blue)}');
});

ok('禁区保留：比例条轨道透明（Stone 去灰口径）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m && m[0].includes('background:transparent'), '.xwb-rbar-track 应保持 transparent');
});

console.log(`\n第二十九轮 A 区 CSS：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
