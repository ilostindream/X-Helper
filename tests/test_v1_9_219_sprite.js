/* v1.9.219 回归：小精灵极简云朵版（自绘） */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
t('版本 1.9.219 且文档同步', () => {
  assert.strictEqual(JSON.parse(read('manifest.json')).version, '1.9.219');
  assert.ok(read('README.md').includes('**当前版本 v1.9.219**'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.219'));
  assert.ok(read('src/popup.js').includes("'v1.9.219'"));
});
t('主形象极简：云朵身形+小星，无翅膀围巾道具', () => {
  for (const k of ['xh-mascot-svg','xh-body','xh-eyes','xh-arm-l','xh-star','xh-hat','xh-broom']) assert.ok(C.SPRITE_SVG.includes(k), k);
  for (const k of ['xh-wing','xh-wand','xh-scarf','xh-sparks','xh-aura']) assert.ok(!C.SPRITE_SVG.includes(k), k);
  assert.ok(!/https?:|href=/.test(C.SPRITE_SVG));
  assert.ok(C.SPRITE_SVG.length < 2600, '轻量');
  assert.ok(C.SPRITE_SVG.includes('linearGradient') && C.SPRITE_SVG.includes('xh-halo'), '渐变+轻光晕');
});
t('变体同源且互不相同', () => {
  const all = [C.SCHOLAR_MASCOT_SVG, C.VELOCITY_MASCOT_SVGS.sprout, C.VELOCITY_MASCOT_SVGS.surging, C.VELOCITY_MASCOT_SVGS.viral, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG];
  all.forEach((s) => assert.ok(s.includes('xh-mascot-svg') && !s.includes('xh-wing')));
  assert.strictEqual(new Set(all).size, all.length);
  assert.strictEqual(C.velocitySvg(20000), C.VELOCITY_MASCOT_SVGS.viral);
});
t('动画克制：漂浮/眨眼/偶尔挥手/悬停微放大/reduced-motion', () => {
  const css = read('src/ai-sprite-front.css');
  for (const k of ['xh-float','xh-blink','xh-wave 7s','prefers-reduced-motion','.xf-mascot:hover{transform:scale(1.04)}']) assert.ok(css.includes(k), k);
  for (const k of ['xh-cast-aura','xh-cast-spark','xh-scarf']) assert.ok(!css.includes(k), k);
  for (const k of ['xh-peek','xh-cast','xh-cast-arm','.xf-mascot:active','xh-broom','xh-hat','xh-halo']) assert.ok(css.includes(k), k);
  assert.ok(read('src/ai-sprite.css').includes('xh-float'), '设置页同步动画');
});
t('独立 SVG 资源同步且轻量', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(svg.includes('xh-mascot-svg') && svg.includes('xh-star') && !svg.includes('xh-wing'));
  assert.ok(Buffer.byteLength(svg) < 5000);
});
t('热点媒体不溢出：容器限宽限高+object-fit', () => {
  const css = read('src/workbench.css'), js = read('src/workbench.js');
  assert.ok(js.includes('xwb-rowmedia'), '媒体容器');
  for (const k of ['.xwb-rowmedia{','.xwb-rowthumb{','max-width:100%','max-height:140px','object-fit:cover','overflow:hidden']) assert.ok(css.includes(k), k);
});
t('对标统计/对比/趋势纯函数', () => {
  global.window = global; delete global.XAM; require(path.join(ROOT, 'src/benchmarks-core.js'));
  const BC = global.XAM.BenchmarksCore, now = Date.now();
  const bm = { handle: 'a', followers: 100, posts: [
    { id: '1', createdAt: now - 864e5, views: 1000, likes: 10, media: 'photo' },
    { id: '2', createdAt: now - 2 * 864e5, views: 3000, likes: 30 }] };
  const st = BC.buildBenchmarkStats(bm, now);
  assert.strictEqual(st.d7.count, 2); assert.strictEqual(st.d7.avgViews, 2000);
  assert.strictEqual(st.trend14.length, 14); assert.strictEqual(st.trend14[13].views, 1000);
  const cmp = BC.compareBenchmarks([bm, { handle: 'b', posts: [] }], now);
  assert.strictEqual(cmp.withDataCount, 1); assert.strictEqual(cmp.rows[0].rank, 1);
  assert.strictEqual(cmp.rows[1].hasData, false);
  const js = read('src/workbench.js');
  for (const k of ['xwb-bmcompare','xwb-bmtrend','bm-range','bm-list-sort','xwbBenchSearch']) assert.ok(js.includes(k), k);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
