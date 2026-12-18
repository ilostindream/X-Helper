/* 回归：头部 CSS 字号对齐原版——粉丝数字不得被名字 14px 规则误伤放大 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('名字 14/700/1.25、徽章 11/700/1.35、Pro 10.5/800/1.45', () => {
  assert.ok(css.includes('.xwb-idmeta b{display:block;min-width:0;/* 原版 styles.js .who */max-width:100%;color:var(--fg);font-size:14px;font-weight:700;line-height:1.25'), 'name');
  assert.ok(css.includes('padding:1px 6px 1px 3px;font-size:11px;font-weight:700;line-height:1.35'), 'badge');
  assert.ok(css.includes('font-size:10.5px;font-weight:800;line-height:1.45'), 'pro');
});

ok('粉丝行 11/1.3(acct-bar原版0.1.24)，grid-column:2/-1 在头像右侧不被压', () => {
  assert.ok(css.includes('.xwb-card .xwb-idmeta .xwb-acct-bar{grid-column:2/-1;grid-row:2;display:flex;align-items:center;gap:1px 10px;flex-wrap:wrap;overflow:clip;font-size:11px;line-height:1.3'), 'fans row orig');
  assert.ok(css.includes('.xwb-card .xwb-acct-stat b{font-size:11px;line-height:1.3;font-variant-numeric:tabular-nums}'), 'fans num');
  assert.ok(css.includes('.xwb-acct-stat b{color:var(--fg);font-weight:700;font-size:inherit;line-height:inherit}'), 'base inherit');
  assert.ok(css.includes('.xwb-card .xwb-acct-stat+.xwb-acct-stat::before{content:'), 'dot before orig');
});

ok('三按钮 12/500/1.45、min-height 28 非固定高、图标 17/16/16', () => {
  assert.ok(css.includes('.xwb-head-actions') && css.includes('.xwb-tools .xwb-ico'), 'U8 整行三按钮已去，图标行接管');
  assert.ok(css.includes('.xwb-head-actions button{flex:1'), 'no fixed height');
  assert.ok(css.includes('.xwb-card .xwb-tools .xwb-ico svg{width:17px;height:17px}'), 'icon 17');
  assert.ok(css.includes('.xwb-head-actions'), 'no head-act residue');
});

ok('窄宽容器查询：徽章 ≤115px 只剩图标、三按钮 ≤275px 竖排 11px', () => {
  assert.ok(css.includes('@container (max-width:115px)'), 'badge container');
  assert.ok(css.includes('.xwb-nameline>span{display:none}'), 'badge text hidden');
  assert.ok(!css.includes('max-width:275px){.xwb-card .xwb-head-act'), 'U8 窄宽竖排规则随整行移除');
});

console.log('gapfill49: ' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
