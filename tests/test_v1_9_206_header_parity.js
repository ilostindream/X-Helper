/* v1.9.206 回归：账号头与工具区逐项对齐参考扩展 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const css = read('src/workbench.css');
const js = read('src/workbench.js');

t('版本为 1.9.206', () => assert.strictEqual(JSON.parse(read('manifest.json')).version, '1.9.206'));

t('姓名与认证标签使用参考字号和间距', () => {
  assert.ok(css.includes('align-items:flex-start;gap:3px;flex:1;min-width:0'));
  assert.ok(css.includes('font-size:14px;font-weight:700;line-height:1.25'));
  assert.ok(css.includes('gap:3px;flex:none;max-width:100%;padding:1px 7px 1px 3px'));
  assert.ok(css.includes('font-size:11px;font-weight:700;line-height:1.35'));
});

t('认证标签图标为参考 14px 且文字继承蓝色', () => {
  assert.ok(css.includes('.xwb-nameline svg{width:14px;height:14px'));
  assert.ok(css.includes('.xwb-nameline span{display:inline;color:inherit;font:inherit}'));
  assert.ok(js.includes("IC.verified + '<span>' + t('认证账号')"));
});

t('工具图标路径与参考一致', () => {
  assert.ok(js.includes('M12 15V3.5M7.5 8 12 3.5 16.5 8'));
  assert.ok(js.includes('M21 11.5a8.38 8.38 0 0 1-.9 3.8'));
  assert.ok(js.includes('M19.4 15a1.65 1.65 0 0 0 .33 1.82'));
  assert.ok(js.includes('M5 12h14'));
});

t('隐藏额外小精灵按钮，Pro 右侧不留额外间距', () => {
  assert.ok(css.includes('#xwbScribe{display:none}'));
  assert.ok(css.includes('.xwb-tools .xwb-probadge{margin-right:0}'));
  assert.ok(js.includes('id="xwbScribe"'), '保留功能节点与既有接线');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
