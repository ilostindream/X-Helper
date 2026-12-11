// v1.9.84 回归：分页新增「跳至第 N 页」与「尾页」
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const css = read('src/options.css');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

// 分页栏的构建段（从 pg.innerHTML 到「翻页不清空已选」之前的绑定结束）
const pgSrc = slice(opts, 'pg.innerHTML = (canBulk', "box.querySelectorAll('[data-sel]')");

console.log('\n== 1. 跳页输入框 ==');

t('分页栏渲染了数字输入框，并带 min/max 约束', () => {
  assert.ok(/id="mutPgInput"[^>]*type="number"/.test(pgSrc), '缺少 number 输入框');
  assert.ok(/min="1"/.test(pgSrc), '缺少最小值');
  assert.ok(/max="' \+ total/.test(pgSrc), 'max 应随总页数生成');
});

t('输入框默认值是当前页，且限制只能输数字（移动端数字键盘）', () => {
  assert.ok(/value="' \+ \(page \+ 1\) \+ '"/.test(pgSrc), '默认值不是当前页');
  assert.ok(/inputmode="numeric"/.test(pgSrc), '缺少 inputmode');
  assert.ok(/aria-label="' \+ t\('跳转到第几页'\)/.test(pgSrc), '缺少无障碍标签');
});

t('把输入框夹在分页栏里，不是浮在外面', () => {
  assert.ok(/<span class="mut-pgjump">' \+ t\('跳至'\) \+ '<input/.test(pgSrc), '结构不对');
  assert.ok(pgSrc.indexOf('mutPgNext') < pgSrc.indexOf('mutPgInput'), '输入框应排在「下一页」之后');
  assert.ok(pgSrc.indexOf('mutPgInput') < pgSrc.indexOf('mutPgLast'), '「尾页」应排在输入框之后');
});

console.log('\n== 2. 尾页按钮 ==');

t('存在「尾页」按钮，最后一页时禁用', () => {
  assert.ok(/id="mutPgLast"/.test(pgSrc), '缺少尾页按钮');
  assert.ok(/mutPgLast"' \+ \(page >= total - 1 \? ' disabled' : ''\)/.test(pgSrc), '尾页未按边界禁用');
});

t('点尾页跳到最后一页', () => {
  assert.ok(/mut\('mutPgLast'\)\.addEventListener\('click', \(\) => goPage\(total\)\)/.test(pgSrc),
    '尾页未调用 goPage(total)');
});

console.log('\n== 3. 跳转逻辑 ==');

t('goPage 把任意输入夹到 [1, total] 并换算成 0 基下标', () => {
  const seg = slice(pgSrc, 'const goPage = (n) =>', 'const jin = mut(');
  assert.ok(/Math\.min\(Math\.max\(1, Math\.floor\(Number\(n\) \|\| 1\)\), total\) - 1/.test(seg),
    '未做夹取换算');
});

t('越界输入（0 / 999 / 空 / 非数字）不会把页码弄坏', () => {
  // 等价复刻 goPage 的换算表达式，真跑一遍边界值
  const go = (n, total) => Math.min(Math.max(1, Math.floor(Number(n) || 1)), total) - 1;
  assert.strictEqual(go(0, 150), 0, '0 应落到第 1 页');
  assert.strictEqual(go(-5, 150), 0, '负数应落到第 1 页');
  assert.strictEqual(go(999, 150), 149, '超出应落到末页');
  assert.strictEqual(go('', 150), 0, '空值应落到第 1 页');
  assert.strictEqual(go('abc', 150), 0, '非数字应落到第 1 页');
  assert.strictEqual(go('4', 150), 3, '正常值应转成 0 基');
  assert.strictEqual(go(4.9, 150), 3, '小数应向下取整');
});

t('回车即跳，不用去点按钮', () => {
  assert.ok(/addEventListener\('keydown', \(e\) => \{[\s\S]{0,120}?e\.key === 'Enter'[\s\S]{0,80}?goPage\(jin\.value\)/.test(pgSrc),
    '未绑定回车');
  assert.ok(/e\.preventDefault\(\)/.test(pgSrc), '回车应阻止默认行为（避免表单提交/刷新）');
});

t('失焦（change）也跳，输完点别处同样生效', () => {
  assert.ok(/addEventListener\('change', \(\) => goPage\(jin\.value\)\)/.test(pgSrc), '未绑定 change');
});

t('页码没变时不重渲染，但会把输入框还原成规范值', () => {
  const seg = slice(pgSrc, 'const goPage = (n) =>', 'const jin = mut(');
  assert.ok(/if \(p === page\) \{/.test(seg), '缺少「未变化」分支');
  assert.ok(/inp\.value = String\(page \+ 1\)/.test(seg), '未还原输入框');
});

t('跳页后仍走 render()，与其它翻页一致（已选不清空）', () => {
  const seg = slice(pgSrc, 'const goPage = (n) =>', 'const jin = mut(');
  assert.ok(/page = p; render\(\);/.test(seg), '跳页未重渲染');
  assert.ok(!/selected\.clear\(\)/.test(seg), '跳页不该清空已选');
});

console.log('\n== 4. 样式 ==');

t('分页栏允许换行，多了跳页控件也不会挤成一团', () => {
  assert.ok(/\.mut-pg \{[^}]*flex-wrap:wrap/.test(css), '分页栏未允许换行');
});

t('输入框有独立样式，且隐藏 number 的上下箭头', () => {
  const seg = slice(css, '.mut-pgjump input {', '.mut-pgjump input:focus');
  assert.ok(/width:54px/.test(seg), '宽度未限制');
  assert.ok(/text-align:center/.test(seg), '未居中');
  assert.ok(css.indexOf('-webkit-inner-spin-button') >= 0, '未隐藏上下箭头');
});

t('输入框用的是主题变量，不写死颜色', () => {
  const seg = slice(css, '.mut-pgjump input {', '.mut-pgjump input:focus');
  assert.ok(/var\(--line\)/.test(seg) && /var\(--tx\)/.test(seg), '未用主题变量');
  assert.ok(!/#[0-9a-f]{3,6}/i.test(seg), '不该写死颜色');
});

console.log('\n== 5. 版本 ==');

t('版本号至少 1.9.84', () => {
  const mf = JSON.parse(read('manifest.json'));
  assert.ok(Number(String(mf.version).split('.')[2]) >= 84, '版本应不低于 1.9.84');
  assert.ok(read('README.md').includes('**当前版本 v' + mf.version + '**'), 'README 未同步');
  assert.ok(read('CHANGELOG.md').includes('## v' + mf.version), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + mf.version + "'"), '弹窗说明缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
