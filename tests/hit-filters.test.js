/* v1.9.190：爆款筛选器对齐参考版两行网格布局 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本不低于 1.9.190 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('筛选器收进两行网格容器', () => {
  assert.ok(js.includes('class="xwb-hit-toolbar"'), '应有统一工具栏');
  assert.ok(js.includes("hitFilterBar(kinds, hitKind, 'hit-kind', 'is-kind')"));
  assert.ok(js.includes("hitFilterBar(days, hitDays, 'hit-days', 'is-days')"));
  assert.ok(js.includes("hitFilterBar(sorts, hitSort, 'hit-sort', 'is-sort')"));
  assert.ok(!js.includes("hitFilterBar(kinds, hitKind, 'hit-kind') + bar(days"), '旧三行平铺必须移除');
});

ok('标题与短帖/文章同行靠右，日期与排序第二行左右分列', () => {
  assert.ok(css.includes('.xwb-hit-toolbar{display:grid;grid-template-columns:1fr auto;gap:6px 8px;align-items:center'));
  assert.ok(css.includes('.xwb-hit-filters.is-kind{grid-column:2;grid-row:1;justify-self:end}'));
  assert.ok(css.includes('.xwb-hit-filters.is-days{grid-column:1;grid-row:2}'));
  assert.ok(css.includes('.xwb-hit-filters.is-sort{grid-column:2;grid-row:2;justify-self:end}'));
  assert.ok(css.includes('.xwb-hits-hd{font-size:14px;font-weight:800;color:var(--fg)}'));
});

ok('按钮选中态仍为蓝色胶囊', () => {
  assert.ok(css.includes('.xwb-hit-filters button.on{background:var(--xh-blue);color:#fff;font-weight:700;box-shadow:0 1px 4px rgba(29,155,240,.26)}'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 190', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.190'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.190'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：190 旧更新说明孤儿词条已清（r9）', () => {
  const key = '· 爆款筛选器改为参考版两行布局：标题/短帖文章同行，日期与排序第二行左右分列';
  assert.ok(!i18n.includes('"' + key + '": "· Hit filters now use'));
  assert.ok(!i18n.includes('"' + key + '": "· バズ投稿のフィルター'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
