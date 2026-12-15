/* 回归：头部 CSS 字号对齐原版——粉丝数字不得被名字 14px 规则误伤放大 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('名字 14/700/1.25、徽章 11/700/1.35、Pro 10.5/800/1.45', () => {
  assert.ok(css.includes('.xwb-idmeta b{display:block;max-width:100%;color:var(--fg);font-size:14px;font-weight:700;line-height:1.25'), 'name');
  assert.ok(css.includes('padding:1px 6px 1px 3px;font-size:11px;font-weight:700;line-height:1.35'), 'badge');
  assert.ok(css.includes('font-size:10.5px;font-weight:800;line-height:1.45'), 'pro');
});

ok('粉丝行 11/1.3，数字同为 11/700/1.3 不被名字规则放大', () => {
  assert.ok(css.includes('gap:1px 10px;flex-wrap:wrap;overflow:clip;font-size:11px;line-height:1.3'), 'fans row');
  assert.ok(css.includes('.xwb-card .xwb-acct-stat b{font-size:11px;line-height:1.3;font-variant-numeric:tabular-nums}'), 'fans num');
  assert.ok(css.includes('.xwb-acct-stat b{color:var(--fg);font-weight:700;font-size:inherit;line-height:inherit}'), 'base inherit');
  assert.ok(css.includes('.xwb-card .xwb-acct-dot{width:2px;height:2px;border-radius:50%;background:currentColor;opacity:.55;font-size:0;margin:0 -6px}'), 'dot centered in 10px gap');
});

ok('三按钮 12/500/1.45、min-height 30 非固定高、图标 17/16/16', () => {
  assert.ok(css.includes('.xwb-card .xwb-head-act{flex:1;min-height:30px;padding:0;gap:6px;border-radius:7px;color:var(--mute);font-size:12px;font-weight:500;line-height:1.45;white-space:nowrap}'), 'acts');
  assert.ok(!css.includes('.xwb-card .xwb-head-act{flex:1;min-height:30px;height:30px'), 'no fixed height');
  assert.ok(css.includes('.xwb-card .xwb-head-act svg{width:16px;height:16px}'), 'icon 16');
  assert.ok(css.includes('.xwb-card .xwb-head-act.share svg{width:17px;height:17px}'), 'share icon 17');
});

ok('窄宽容器查询：徽章 ≤115px 只剩图标、三按钮 ≤275px 竖排 11px', () => {
  assert.ok(css.includes('@container (max-width:115px)'), 'badge container');
  assert.ok(css.includes('.xwb-nameline>span{display:none}'), 'badge text hidden');
  assert.ok(css.includes('@container (max-width:275px){.xwb-card .xwb-head-act{flex-direction:column;min-height:38px;gap:1px;font-size:11px}}'), 'acts narrow');
});

console.log('gapfill49: ' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
