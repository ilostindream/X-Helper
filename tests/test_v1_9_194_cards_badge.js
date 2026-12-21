/* v1.9.194：双卡像素级对齐 + 所有认证图标统一 X 官方徽标 */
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

ok('版本 1.9.194 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 194))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('双卡通栏浅灰底 + 胶囊跌幅（参考 CSS 值）', () => {
  assert.ok(css.includes('.xwb-live-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr)'), '参考版通栏比例');
  assert.ok(css.includes('background:var(--soft)'), '浅灰底走主题变量');
  assert.ok(css.includes('.xwb-live-val em.down{color:var(--bad);background:rgba(244,33,46,.1)}'), '红底胶囊跌幅');
  assert.ok(css.includes('.xwb-live-val em.up{color:var(--ok);background:rgba(0,186,124,.12)}'));
});

ok('蓝V估算副文案带图标且字号对齐参考版', () => {
  assert.ok(js.includes('data-xwb-tip="live-est"'), '约蓝V独立悬浮（原版）');
  const pos = js.indexOf('data-xwb-tip="live-est"');
  assert.ok(js.indexOf('IC.verified', pos) < js.indexOf('</span></span>', pos), '副文案内含认证图标');
  assert.ok(css.includes('.xwb-live-sub{display:inline-flex;align-items:center;gap:3px;margin-top:3px;font-size:11px;font-weight:700;color:var(--blue)'));
  assert.ok(css.includes('.xwb-live-sub svg{width:11px;height:11px'));
  assert.ok(js.includes('class="xwb-live-sub-pct"'));
});

ok('迷你曲线高度/线宽对齐参考版', () => {
  assert.ok(css.includes('.xwb-mini{width:100%;height:22px;margin-top:3px;display:block}'));
  assert.ok(css.includes('.xwb-mini polyline{fill:none;stroke:var(--blue);stroke-width:1.7;stroke-linecap:round')); // 第十轮 B 区：原版 styles.js .spark .ln 1.7
  assert.ok(css.includes('.xwb-mini polygon{fill:rgba(29,155,240,.12)}'));
});

ok('所有工作台认证图标统一为 X 官方徽标 path', () => {
  const official = 'M20.396 11c-.018-.646';
  assert.ok(js.includes(official), 'IC.verified 用官方 path');
  assert.ok(js.includes('fill="#fff" d="M9.662 14.85'), '官方白勾 path');
  assert.ok(!js.includes('m12 2 2.4 2 3.2-.3'), '自画齿轮勾已移除');
  const uses = js.split('IC.verified').length - 1;
  assert.ok(uses >= 4, '工作台认证图标至少 4 处，全部走同一官方常量：' + uses);
  // options.js 也已是官方 path
  assert.ok(read('src/options.js').includes(official), '设置页官方徽标');
});

ok('深色模式同步浅灰底改深灰', () => {
  assert.ok(css.includes('.xwb-live-grid{background:#202327}'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 194', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.194'));
  assert.ok(read('src/popup.js').includes("'v1.9.194'"));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

ok('三语：194 更新说明 EN/JA 已补', () => {
  const line = '· 今日实时/近7天双卡像素级对齐参考图，认证图标统一用 X 官方徽标';
  assert.ok(i18n.includes('"' + line + '": "· Today Live'));
  assert.ok(i18n.includes('"' + line + '": "· 今日リアルタイム'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
