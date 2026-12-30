'use strict';
/* 回归：删粉丝洞察整组时连带删掉数据页共用小工具，renderMe 抛错整页空白。
   今日实时悬浮与蓝V洞察引用的三个 helper 必须有定义，旧 fol* 名不得残留。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

for (const fn of ['dataDayLabel', 'dataTimeHM', 'cleanPostText', 'postKindLabel']) {
  t(fn + ' 有定义', () => assert.ok(new RegExp('function ' + fn + '\\(').test(src), fn + ' 未定义'));
}
t('旧 fol* helper 引用清零', () => {
  assert.ok(!/\bfol(TimeHM|CleanText|KindLabel|Day)\b/.test(src), '仍有 fol* 残留引用');
});
t('数据页仍引用新 helper', () => {
  assert.ok(/dataTimeHM\(/.test(src) && /cleanPostText\(/.test(src) && /postKindLabel\(/.test(src));
});
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
