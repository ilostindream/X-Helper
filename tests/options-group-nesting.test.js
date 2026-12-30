// 回归：设置页分组不得互相嵌套（2026-12-21 实机发现 g-art 缺一个 </div>，
// 后续 9 组全嵌进 g-art，点开时祖先被 hidden 整组空白）。
// 钉住：每个 .group 起始处 div 深度一致、全文件 div 开闭平衡。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 设置页分组嵌套 ==');
t('每个 .group 同深度（不嵌进前一组）', () => {
  const depths = [];
  for (const m of html.matchAll(/<div class="group" id="(g-[\w-]+)"/g)) {
    const before = html.slice(0, m.index);
    const depth = (before.match(/<div\b/g) || []).length - (before.match(/<\/div>/g) || []).length;
    depths.push([m[1], depth]);
  }
  assert.ok(depths.length >= 10, '分组数异常: ' + depths.length);
  const base = depths[0][1];
  const bad = depths.filter(([, d]) => d !== base);
  assert.deepStrictEqual(bad, [], '嵌套分组: ' + JSON.stringify(bad));
});
t('全文件 div 开闭平衡', () => {
  const opens = (html.match(/<div\b/g) || []).length;
  const closes = (html.match(/<\/div>/g) || []).length;
  assert.strictEqual(opens, closes, `div 开 ${opens} 闭 ${closes}`);
});

console.log(`\n结果：${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
