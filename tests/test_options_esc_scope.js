// 回归：options.js 各 IIFE 内 esc( 调用必须有同作用域定义
// （2026-12-21 实机报错 ReferenceError: esc is not defined——
//  initEarnings 用了 esc 却没定义，定义在另外两个 IIFE 里）。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== options esc 作用域 ==');
t('initEarnings 内 esc 先定义后使用', () => {
  const start = src.indexOf('(function initEarnings()');
  assert.ok(start >= 0, '找不到 initEarnings');
  const seg = src.slice(start, src.indexOf('(function initReplyReview()', start));
  const def = seg.search(/const esc\s*=/);
  const use = seg.search(/\besc\(/);
  assert.ok(use >= 0, 'initEarnings 无 esc 调用（测试失效）');
  assert.ok(def >= 0 && def < use, 'initEarnings 内 esc 未定义就使用');
});

console.log(`\n结果：${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
