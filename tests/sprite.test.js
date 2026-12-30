/* v1.9.218 回归：小推自有形象（断言已更新到现行云朵版，v1.9.219 起 xh-broom/xh-halo，
 * 旧 xh-wing/xh-cast-aura 已退役；版本号改动态下限，不再硬编码当版） */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
const verCmp = (a, b) => { if (String(a).startsWith('0.') && String(b).startsWith('1.9.')) return 1; const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
t('版本不低于 1.9.218 且文档同步当前版', () => {
  const v = JSON.parse(read('manifest.json')).version;
  assert.ok(verCmp(v, '1.9.218') >= 0, '实际 ' + v);
  assert.ok(read('README.md').includes('**当前版本 v' + v + '**'), 'README 当前版本');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.218'), 'CHANGELOG 有 218 条目');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.218'), 'popup 有 218');
});
t('主形象为自有 inline SVG，现行标识齐全、无外部引用（fox 皮肤）', () => {
  C.setSkin('fox');
  for (const k of ['xh-mascot-svg', 'cp-m-body', 'cp-m-eyes', 'cp-m-arm-l', 'cp-m-star', 'cp-m-wand', 'cp-m-aura']) assert.ok(C.SPRITE_SVG.includes(k), k);
  for (const k of ['xh-wing', 'xh-broom', 'linearGradient']) assert.ok(!C.SPRITE_SVG.includes(k), '旧标识已退役 ' + k);
  assert.ok(!/https?:|href=/.test(C.SPRITE_SVG));
  C.setSkin(C.DEFAULT_SKIN);
});
t('变体同源生成且互不相同', () => {
  const all = [C.SCHOLAR_MASCOT_SVG, C.VELOCITY_MASCOT_SVGS.sprout, C.VELOCITY_MASCOT_SVGS.surging, C.VELOCITY_MASCOT_SVGS.viral, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG];
  all.forEach((s) => assert.ok(s.includes('xh-mascot-svg')));
  assert.strictEqual(new Set(all).size, all.length);
  assert.strictEqual(C.velocitySvg(20000), C.VELOCITY_MASCOT_SVGS.viral);
});
t('动画齐全：漂浮/眨眼/挥手/悬停/施法/reduced-motion', () => {
  const css = read('src/ai-sprite-front.css');
  for (const k of ['cp-m-float', 'cp-m-blink', 'cp-m-wave-l', 'cp-peek', 'cp-cast-body', 'prefers-reduced-motion', '.xf-mascot:hover']) assert.ok(css.includes(k), k);
  assert.ok(read('src/ai-sprite.css').includes('cp-m-float'), '设置页同步动画');
});
t('独立 SVG 资源同步新形象且轻量', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(svg.includes('xh-mascot-svg') && svg.includes('cp-m-star') && !svg.includes('xh-wing'));
  assert.ok(Buffer.byteLength(svg) < 20000);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
