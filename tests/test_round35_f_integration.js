/* 第三十五轮收尾跨区接线：D 区诊断 done 类样式（原版 styles.js:1504/1510/1515）、
 * A 区 share 提示状态色接线（原版 share.js:4292 say(t,cls)、4010-4011 .msg.ok/.err）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const css = read('workbench.css'), sp = read('share-poster.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('diag-card.done 绿边框/绿底照原版 styles.js:1504', () => {
  assert.ok(css.includes('.xwb-diag-card.done{border-color:rgba(0,186,124,.38);background:rgba(0,186,124,.06)}'));
});
ok('diag-card.done 图标与 go 绿字照原版 styles.js:1510/1515', () => {
  assert.ok(css.includes('.xwb-diag-card.done .xwb-diag-ic{color:var(--ok);border-color:rgba(0,186,124,.32)}'));
  assert.ok(css.includes('.xwb-diag-card.done .xwb-diag-go{color:var(--ok)}'));
});
ok('share sayNote 成功 ok/失败 err/清空摘类照原版 share.js:4292', () => {
  assert.ok(sp.includes("noteEl.className = 'xsp-note' + (cls ? ' ' + cls : '')"));
  assert.ok(sp.includes("ダウンロードフォルダに保存しました'), 'ok')"));
  assert.ok(sp.includes("生成に失敗しました。後で再試行してください'), 'err')"));
  assert.ok(sp.includes("sayNote('');"));
  assert.ok(!/noteEl\.textContent = L\(/.test(sp), '仍有直写 noteEl 绕过状态色');
});
console.log(`test_round35_f_integration: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
