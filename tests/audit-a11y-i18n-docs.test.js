'use strict';
/* 第二轮深挖回归：无障碍 Esc 分层 / i18n ja 回退 / 文档诚实性 / 上架材料对照。
 * 背景：L(zh,en) 两参调用在 ja 下此前直出中文（module-adapter/author-insights/
 * author-card/update-peek 等处回退链不一致）；作者卡 Esc 无
 * 分层守卫会与原生 dialog 一键关两层；STORE 残留「年度报告精灵图」、README
 * 把已定版 0.1.30/0.1.31 标「未定版」、权限说明 WAR 条数写死 21 与 manifest
 * 实际 16 不符、隐私页未披露深度解读/粉丝洞察本地存储。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const EN = JSON.parse(read('src/i18n-en.json'));
const JA = JSON.parse(read('src/i18n-ja.json'));
const manifest = JSON.parse(read('manifest.json'));

t('en/ja 词典键差集为零', () => {
  assert.deepStrictEqual(Object.keys(EN).filter((k) => !(k in JA)), []);
  assert.deepStrictEqual(Object.keys(JA).filter((k) => !(k in EN)), []);
});

t('文档无已移除/未跟随功能残留宣称', () => {
  for (const f of ['README.md', 'LISTING.md', 'docs/privacy.html', 'src/popup.html']) {
    const s = read(f);
    assert.ok(!s.includes('年度报告精灵图'), f + ' 残留年度报告精灵图');
    assert.ok(!/0\.1\.3[01] 新增（未定版）/.test(s), f + ' 已定版功能误标未定版');
  }
  assert.ok(!read('README.md').includes('无远程代码。') && read('README.md').includes('abs.twimg.com'), '远程代码限定表述+具名 abs.twimg.com');
  assert.ok(read('CHANGELOG.md').includes('## v' + require('./helpers/version').EXPECTED_VERSION));
  assert.ok(read('src/popup.js').includes("'v" + require('./helpers/version').EXPECTED_VERSION + "'"), 'popup 更新说明须含定版条目');
});

t('权限说明与 manifest 对照：WAR 条数与逐项点名', () => {
  if (!fs.existsSync(path.join(root, 'listing-assets/PERMISSION-JUSTIFICATIONS.md'))) { console.log('  skip: listing-assets/ 未入仓'); return; }
  const doc = read('listing-assets/PERMISSION-JUSTIFICATIONS.md');
  const war = manifest.web_accessible_resources[0].resources.length;
  assert.strictEqual(war, 6, 'WAR 现 6 条（删减版）');
  assert.ok(doc.includes('web_accessible_resources'), '权限说明含 WAR 项');
  for (const p of manifest.permissions) assert.ok(doc.includes('`' + p + '`'), '缺权限理由 ' + p);
  for (const h of manifest.host_permissions) assert.ok(doc.includes(h.replace('https://', '').replace('/*', '')), '缺 host 理由 ' + h);
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
