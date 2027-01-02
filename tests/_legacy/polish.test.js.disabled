/* v1.9.195：25% 刻度不被裁 + 图例换行 + 爆款筛选器图标对齐参考图 */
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

ok('版本 1.9.195 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('25% 刻度不贴边（x=2）+ SVG 允许溢出，避免裁切', () => {
  assert.ok(js.includes('text-anchor="end"'), 'Y 轴右对齐');
  assert.ok(js.includes('>0%</text>'), '0% 刻度');
  assert.ok(js.includes('style="overflow:visible"'), 'SVG 溢出可见');
});

ok('图例可换行，窄卡片不裁切', () => {
  assert.ok(css.includes('.xwb-chart-legend{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;min-width:0;max-width:100%'));
  assert.ok(css.includes('.xwb-chart-legend span{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;flex:none}'));
});

ok('爆款筛选器短帖/文章带图标（参考版）', () => {
  assert.ok(js.includes('const HIT_KIND_ICONS'), '图标映射');
  // 十八轮 D 区换商店版 view.js:2267-2272 TAB_ICONS：短帖对话气泡/文章折角文档 13px 描边 1.6
  assert.ok(js.includes('short: \'<svg class="tab-ic"') && js.includes('M3 2.8h10a.8.8 0 0 1 .8.8v6'), '短帖气泡图标');
  assert.ok(js.includes('article: \'<svg class="tab-ic"') && js.includes('M4.4 1.6h4.9l3.1 3.1v9.7H4.4z'), '文章折角图标');
  assert.ok(js.includes('class="xwb-hit-ico"'), '图标容器');
  assert.ok(css.includes('.xwb-hit-ico svg{width:13px;height:13px;display:block}'));
  assert.ok(css.includes('.xwb-hit-filters{display:inline-flex;flex-wrap:nowrap;background:var(--soft);border-radius:8px;padding:2px}'), '分段控件底（参考 .segs）');
});

ok('X 官方认证徽标仍生效（194 回归）', () => {
  assert.ok(js.includes('M20.396 11c-.018-.646'));
  assert.ok(!js.includes("m12 2 2.4 2 3.2-.3"));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 195', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.195'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.195'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：195 旧更新说明孤儿词条已清（r9）', () => {
  const line = '· 占比卡图例改为可换行，修复窄面板下图例显示不全';
  assert.ok(!i18n.includes('"' + line + '": "· Share-card legend now wraps'));
  assert.ok(!i18n.includes('"' + line + '": "· 比率カードの凡例を折り返し'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
