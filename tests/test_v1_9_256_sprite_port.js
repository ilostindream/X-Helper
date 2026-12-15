/* v1.9.256 回归：小精灵原版移植（XGuru，AGPL-3.0）全套 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));

t('14 个变体齐全且为原版部件类名', () => {
  const all = [C.MASCOT_CLOUD_SVG, C.MASCOT_MINI_SVG, C.SCHOLAR_MASCOT_SVG,
    ...Object.values(C.VELOCITY_MASCOT_SVGS), C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG,
    ...Object.values(C.PERK_MASCOT_SVGS), ...Object.values(C.ENGINE_MASCOT_SVGS)];
  assert.strictEqual(all.length, 14);
  all.forEach((s) => assert.ok(s.startsWith('<svg') && s.includes('xh-mascot-svg')));
  assert.strictEqual(new Set(all).size, 14);
  assert.ok(C.MASCOT_CLOUD_SVG.includes('cp-m-body') && C.MASCOT_CLOUD_SVG.includes('cp-m-wand'));
  assert.ok(C.SCHOLAR_MASCOT_SVG.includes('xguru-sm-cap'));
  assert.ok(C.PRO_MASCOT_SVG.includes('xguru-pm-crown'));
  assert.deepStrictEqual(Object.keys(C.PERK_MASCOT_SVGS), ['sync', 'wand', 'pack']);
  assert.deepStrictEqual(Object.keys(C.ENGINE_MASCOT_SVGS), ['grok', 'pro', 'custom']);
  assert.strictEqual(C.velocitySvg(20000), C.VELOCITY_MASCOT_SVGS.viral);
  assert.strictEqual(C.SPRITE_SVG, C.MASCOT_CLOUD_SVG);
});

t('动效全套：待机/施法/流速/Pro/学者/铃铛/分身卡', () => {
  for (const f of ['src/ai-sprite.css', 'src/ai-sprite-front.css']) {
    const css = read(f);
    for (const k of ['cp-m-float', 'cp-m-blink', 'cp-m-sparkle', 'cp-m-wave-l', 'cp-m-wave-r',
      'cp-cast-body', 'cp-cast-arm-l', 'cp-cast-wand', 'cp-cast-aura', 'cp-cast-spark', 'cp-cast-star',
      'cp-cast-hover', 'cp-peek', 'vel-flicker', 'vel-twinkle', 'xp-pro-float', 'xp-pro-twinkle',
      'cp-bell-shake', 'cp-bell-slash', 'cp-cast-card-float', 'cp-cc-foil', 'prefers-reduced-motion'])
      assert.ok(css.includes(k), f + ' ' + k);
    assert.ok(css.includes('.is-casting .cp-m-sparks{opacity:1}'), f + ' 施法开关');
  }
});

t('风格模板图标与铃铛、分身卡接线', () => {
  assert.deepStrictEqual(Object.keys(C.TPL_ICONS), ['sharp', 'concise', 'question', 'story']);
  Object.values(C.TPL_ICONS).forEach((s) => assert.ok(s.startsWith('data:image/png;base64,')));
  for (const n of ['contrarian', 'checklist', 'quote', 'story'])
    assert.ok(fs.existsSync(path.join(ROOT, 'icons/tpl-' + n + '.png')), 'icons/tpl-' + n);
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes('cp-bell-ic') && front.includes('cp-bell-slash'), '原版铃铛');
  assert.ok(front.includes('xf-cast-card') && front.includes('xf-cc-foil'), '施法分身卡');
  assert.ok(front.includes('C.TPL_ICONS'), '风格卡用 tpl 图标');
});

t('许可证与署名、版本同步', () => {
  assert.ok(read('LICENSE').includes('GNU AFFERO GENERAL PUBLIC LICENSE'));
  assert.ok(read('README.md').includes('AGPL-3.0') && read('README.md').includes('mileson/xguru'));
  const v = JSON.parse(read('manifest.json')).version;
  assert.strictEqual(v, '1.9.256');
  assert.ok(read('README.md').includes('**当前版本 v' + v + '**'));
  assert.ok(read('CHANGELOG.md').includes('## v' + v));
  assert.ok(read('src/popup.js').includes("'v" + v + "'"));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + v + '.zip'));
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
