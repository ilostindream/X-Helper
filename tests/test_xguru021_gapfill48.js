/* 回归：回复框排版错乱（占位竖排）——四按钮行不得挂进含编辑框的容器 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('permissionSlotOf 拒绝含编辑框/工具栏的挂载容器', () => {
  const seg = content.slice(content.indexOf('function permissionSlotOf'), content.indexOf('function decorateExtraBtns'));
  assert.ok(seg.includes('slot.contains(editor)'), 'editor guard');
  assert.ok(seg.includes('slot.contains(bar)'), 'toolbar guard');
  assert.ok(seg.includes('slot.offsetHeight > 72'), 'height guard');
});

ok('已误挂位置自愈搬移，不保留挤窄编辑框的旧位置', () => {
  const seg = content.slice(content.indexOf('function ensureComposerActions'), content.indexOf('function decorateToolbars'));
  assert.ok(seg.includes('placedOk'), 'placed validation');
  assert.ok(seg.includes('row.parentElement.contains(editorEl)'), 'editor squeeze check');
  assert.ok(seg.includes('const slot = placedOk ? row.parentElement : permissionSlotOf(bar, box)'), 'relocate when invalid');
  assert.ok(seg.includes('const target = slot || bar'), 'fallback toolbar');
});

ok('四按钮行不收缩、按钮横排 nowrap', () => {
  assert.ok(content.includes('flex:0 0 auto;width:max-content;max-width:100%;margin-left:auto;white-space:nowrap'), 'row no shrink');
  assert.ok(content.includes('flex-direction:row;flex-wrap:nowrap'), 'row nowrap');
});

console.log('gapfill48: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
