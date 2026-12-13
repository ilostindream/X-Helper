/* v1.9.218 回归：小精灵自有形象「星尘信使」 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
t('版本 1.9.218 且文档同步', () => {
  assert.strictEqual(JSON.parse(read('manifest.json')).version, '1.9.218');
  assert.ok(read('README.md').includes('**当前版本 v1.9.218**'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.218'));
  assert.ok(read('src/popup.js').includes("'v1.9.218'"));
});
t('主形象为自有 inline SVG，无外部引用', () => {
  for (const k of ['xh-mascot-svg','xh-body','xh-eyes','xh-arm-l','xh-wing','xh-star','xh-wand','xh-aura']) assert.ok(C.SPRITE_SVG.includes(k), k);
  assert.ok(!/https?:|href=/.test(C.SPRITE_SVG));
});
t('变体同源生成且互不相同', () => {
  const all = [C.SCHOLAR_MASCOT_SVG, C.VELOCITY_MASCOT_SVGS.sprout, C.VELOCITY_MASCOT_SVGS.surging, C.VELOCITY_MASCOT_SVGS.viral, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG];
  all.forEach((s) => assert.ok(s.includes('xh-mascot-svg')));
  assert.strictEqual(new Set(all).size, all.length);
  assert.strictEqual(C.velocitySvg(20000), C.VELOCITY_MASCOT_SVGS.viral);
});
t('动画齐全：漂浮/眨眼/挥手/星光/悬停/施法/reduced-motion', () => {
  const css = read('src/ai-sprite-front.css');
  for (const k of ['xh-float','xh-blink','xh-wave','xh-twinkle','xh-peek','xh-cast-aura','xh-cast-spark','prefers-reduced-motion','.xf-mascot:hover']) assert.ok(css.includes(k), k);
  assert.ok(read('src/ai-sprite.css').includes('xh-float'), '设置页同步动画');
});
t('独立 SVG 资源同步新形象且轻量', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(svg.includes('xh-mascot-svg') && svg.includes('星尘信使'));
  assert.ok(Buffer.byteLength(svg) < 20000);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
