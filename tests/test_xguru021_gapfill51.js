/* 回归：更新后扩展不加载——面板自愈看门狗 + bind 空守卫 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
ok('看门狗周期检查 root 连接并重挂', () => {
  assert.ok(js.includes('__xamWbWatchdog'));
  assert.ok(js.includes('!root.isConnected'));
  assert.ok(js.includes('ensureRoot(); applyCollapse(); render();'));
});
ok('双隐藏与路由隐藏残留自愈', () => {
  assert.ok(js.includes('card.hidden && fab.hidden'));
  assert.ok(js.includes('root.hidden && C.panelRouteAllowed(location.pathname, panelHandle())'));
});
ok('bind shell 元素空守卫不抛错中断挂载', () => {
  ['xwbCollapse', 'xwbFab', 'xwbRefresh', 'xwbSetup', 'xwbReply', 'xwbShare', 'xwbScribe', 'xwbBody']
    .forEach((id) => assert.ok(js.includes("($('" + id + "') || { addEventListener() {} })"), id));
});
ok('ensureRoot 应用折叠态', () => assert.ok(js.includes('bind();\n    applyCollapse();')));
console.log('gapfill51: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
