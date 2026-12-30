/* 第十九批轨 C：src 之外用户可见残留复核。
 * _locales/README/LISTING/manifest（及上架权限说明）不得再出现
 * 「商店版」与旧角色称呼；文件名/内部标识（ai-sprite-*、
 * *-spirits.png 等）为既有路径，剥离文件名字符串后再断言。
 * 历史登记（docs/decision-log.md、docs/naming-changes.md、
 * CHANGELOG）不在本断言范围，保留原文。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

/* 剥离含 sprite/spirit 的文件名字符串（路径/文件名/测试文件名），
 * 余下正文再查旧称呼；mascot/精灵等无文件名豁免。 */
const stripFilenames = (text) =>
  text.replace(/[A-Za-z0-9_./-]*(?:sprite|spirit)[A-Za-z0-9_./-]*/gi, '');
const FORBIDDEN = /商店版|小精灵|精灵|mascot|sprite|spirit|妖精|マスコット|スプライト|精霊/i;
const assertClean = (file) => {
  const body = stripFilenames(read(file));
  const m = body.match(FORBIDDEN);
  assert.ok(!m, file + ' 残留旧称呼: ' + (m && m[0]));
};

const LOCALES = ['en', 'ja', 'zh_CN'];
for (const loc of LOCALES) {
  test('_locales/' + loc + ' 无商店版与旧角色称呼（message+description）', () => {
    assertClean('_locales/' + loc + '/messages.json');
  });
}
test('_locales 三语四键齐、message 文案未被 description 清理误伤', () => {
  const expect = {
    en: ['X Helper', 'X Helper'],
    ja: ['Xアシスタント', 'Xアシスタント'],
    zh_CN: ['X助手', 'X助手'],
  };
  for (const loc of LOCALES) {
    const d = JSON.parse(read('_locales/' + loc + '/messages.json'));
    assert.deepStrictEqual(Object.keys(d).sort(),
      ['actionTitle', 'appDesc', 'appName', 'appShortName'], loc);
    assert.strictEqual(d.appName.message, expect[loc][0], loc + ' appName');
    assert.strictEqual(d.appShortName.message, expect[loc][1], loc + ' appShortName');
    assert.ok(d.appDesc.message.length <= 132, loc + ' appDesc ≤132');
    for (const k of Object.keys(d)) {
      if (d[k].description) {
        assert.ok(!/商店版|\bstore\b/i.test(d[k].description),
          loc + ' ' + k + ' description 中性: ' + d[k].description);
      }
    }
  }
});
for (const f of ['README.md', 'LISTING.md', 'manifest.json']) {
  test(f + ' 无商店版与旧角色称呼用户可见残留（文件名除外）', () => assertClean(f));
}
test('listing-assets/PERMISSION-JUSTIFICATIONS.md 无商店版与旧角色称呼用户可见残留（文件名除外）', () => {
  if (!fs.existsSync(path.join(ROOT, 'listing-assets/PERMISSION-JUSTIFICATIONS.md'))) { console.log('  skip: listing-assets/ 未入仓'); return; }
  assertClean('listing-assets/PERMISSION-JUSTIFICATIONS.md');
});
test('manifest 仍引用既有 ai-sprite 文件名（内部标识保留）', () => {
  const mf = read('manifest.json');
  assert.ok(mf.includes('src/ai-sprite-core.js'), 'ai-sprite-core 引用在');
  assert.ok(mf.includes('icons/loading-spirits.png'), 'loading-spirits 引用在');
});

console.log('batch19c-regression: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
