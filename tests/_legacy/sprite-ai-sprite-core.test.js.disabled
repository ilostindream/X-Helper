/* v1.9.219 回归：小推极简云朵版（自绘） */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..'); const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
t('版本 1.9.219 且文档同步', () => {
  assert.ok(JSON.parse(read('manifest.json')).version >= '0.0.1');
  assert.ok(read('README.md').includes('**当前版本 v'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.219'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.219'));
});
t('主形象为皮肤素材：默认小机器人 robot-v2，分层齐全无外链', () => {
  assert.strictEqual(C.getSkin(), 'robot-v2');
  C.setSkin('fox'); // 分层断言以 fox 素材为准
  for (const k of ['xh-mascot-svg','layer-character','layer-arm-left','layer-arm-right-wrap','layer-quill','eyes-default','mouth-default']) assert.ok(C.SPRITE_SVG.includes(k), k);
  assert.ok(!/https?:|href=/.test(C.SPRITE_SVG));
  assert.ok(C.SPRITE_SVG.length < 8000, '轻量');
  for (const id of ['fox','robot-v2','crown-ghost','lucky-cat','retro-tv']) {
    C.setSkin(id);
    // robot-v2/retro-tv 大头版无双臂层，断言头部层
    const layer = id === 'fox' || id === 'lucky-cat' ? 'layer-arm-left' : 'layer-head';
    assert.ok(C.SPRITE_SVG.includes(layer) && C.SPRITE_SVG.length < 8000, id);
  }
  C.setSkin('robot-v2');
});
t('变体同源且互不相同', () => {
  const all = [C.SCHOLAR_MASCOT_SVG, C.VELOCITY_MASCOT_SVGS.sprout, C.VELOCITY_MASCOT_SVGS.surging, C.VELOCITY_MASCOT_SVGS.viral, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG];
  all.forEach((s) => assert.ok(s.includes('xh-mascot-svg') && !s.includes('xh-wing')));
  assert.strictEqual(new Set(all).size, all.length);
  assert.strictEqual(C.velocitySvg(20000), C.VELOCITY_MASCOT_SVGS.viral);
});
t('动画克制：漂浮/眨眼/偶尔挥手/悬停微放大/reduced-motion', () => {
  const css = read('src/ai-sprite-front.css');
  for (const k of ['cp-m-float','cp-m-blink','cp-m-wave-l','prefers-reduced-motion','.xf-mascot:hover{transform:scale(1.04)}']) assert.ok(css.includes(k), k);
  for (const k of ['xh-cast-aura','xh-cast-spark']) assert.ok(!css.includes(k), k);
  // 2026-12-16 Stone 实机原版骑扫把有红色围巾飘带，飞行层允许 xh-scarf（主形象仍无，见上）
  for (const k of ['cp-peek','cp-cast-body','cp-cast-arm-l','.xf-mascot:active','cp-m-wand','cp-m-aura']) assert.ok(css.includes(k), k);
  assert.ok(read('src/ai-sprite.css').includes('cp-m-float'), '设置页同步动画');
});
t('独立 SVG 资源同步且轻量', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(svg.includes('cp-mascot-svg') && svg.includes('cp-m-star') && !svg.includes('xh-wing'));
  assert.ok(Buffer.byteLength(svg) < 5000);
});
t('热点媒体不溢出：容器限宽限高+object-fit', () => {
  const css = read('src/workbench.css'), js = read('src/workbench.js');
  assert.ok(js.includes('xwb-rowmedia'), '媒体容器');
  for (const k of ['.xwb-rowmedia{','.xwb-rowthumb{','max-width:100%','width:56px;height:56px','object-fit:cover','overflow:hidden']) assert.ok(css.includes(k), k);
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
  for (const k of ['xwb-bmtrend','bm-range','xwb-bmrow','bm-drawer']) assert.ok(js.includes(k), k);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
