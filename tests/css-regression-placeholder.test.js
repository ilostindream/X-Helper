/* 商店版 0.1.26 第二十三轮 A 区：CSS 数值对齐。
 * 方法：原版全部 JS 内嵌 CSS 模板串抽取解析（4004 规则）与我方 src/*.css
 * （5644 规则）同名选择器比对（595 组）+ 声明块指纹找改名对应规则对
 * （同属性值冲突 123 对逐一核实）+ keyframes 本体比对 + hover/focus/
 * 深色/placeholder/disabled 状态扫 + @media/@container 清单比对。
 * 真遗漏/纠正 4 组：风格卡编辑框误对 bm-pack-inp、引用头像误对 cp-ava.fb、
 * 待核实链接缺 rg-dec-btn 基值、技能架 desk-get/cover/caption 数值。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const xf = read('ai-sprite-front.css'), wb = read('workbench.css'), rv = read('reply-review.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);
const hasnt = (css, s) => assert.ok(!css.includes(s), '不应有 ' + s);

ok('ai-sprite-front：风格卡编辑框对齐 .bm-style-inp 1.45/72px（原版 content/styles.js .bm-style-inp，非 .bm-pack-inp 1.4/58px）', () => {
  has(xf, '.xf-card-editor textarea{padding:7px 12px 7px 8px;line-height:1.45;min-height:72px}');
  hasnt(xf, '.xf-card-editor textarea{padding:7px 12px 7px 8px;line-height:1.4;min-height:58px}');
});

ok('ai-sprite-front：引用头像 fb 恢复 8.5px（原版 content/styles.js .cp-q-ava.fb，非 16px .cp-ava.fb 9px）', () => {
  has(xf, '.xf-q-ava.fb{display:inline-flex;align-items:center;justify-content:center;background:rgba(29,155,240,.14);color:var(--xf-blue);font-size:8.5px;font-weight:800}');
  hasnt(xf, '.xf-q-ava.fb{font-size:9px}');
});

ok('reply-review：待核实链接补 .rg-dec-btn 基值（原版 content/styles.js .rg-dec-btn + .rg-uncertain-link）', () => {
  has(rv, 'padding:4px 8px;font-size:11px;font-weight:700;white-space:nowrap;background:var(--bg)');
  has(rv, 'transition:background .14s ease,border-color .14s ease,color .14s ease}/* 原版 styles.js .rg-dec-btn');
});

ok('workbench：技能架按钮对齐 .desk-get（原版 content/styles.js .desk-get/:hover/:disabled）', () => {
  const tail = wb.slice(wb.lastIndexOf('第二十三轮 A 区'));
  has(tail, '.xwb-skill-get{width:100%;height:auto;min-height:28px;padding:0;border-radius:var(--xh-radius-panel)}');
  has(tail, '.xwb-skill-get:hover{filter:brightness(.93)}');
  has(tail, '.xwb-skill-get:disabled{opacity:.6;cursor:default}');
});

ok('workbench：技能架封面/徽章/说明对齐 .desk-cover/.desk-caption p（原版 content/styles.js）', () => {
  const tail = wb.slice(wb.lastIndexOf('第二十三轮 A 区'));
  has(tail, '.xwb-skill-cover{background:var(--soft);color:var(--mute)}');
  has(tail, '.xwb-skill-cover b{border-radius:9px;background:#fff3d6;color:#8d5000;font-size:11px}');
  has(tail, '.xwb-skill-pack p{margin:3px 0 8px;font-size:11.5px;line-height:16px;min-height:32px}');
});

ok('禁区：曝光比例条轨道保持透明（Stone 去灰口径，不改回原版 .ratio #cfd9de）', () => {
  const m = wb.match(/\.xwb-rbar-track\{[^}]*\}/);
  assert.ok(m, '缺 .xwb-rbar-track');
  assert.ok(m[0].includes('background:transparent'), '轨道应透明: ' + m[0]);
});

console.log(`\nround23-a-css: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
