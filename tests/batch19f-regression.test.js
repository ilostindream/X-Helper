/* 第十九批轨F：骑扫帚骑手加回 .hs-broom-hat 迷你歪戴巫师帽，按皮肤 ID
   动态定位（BROOM_HAT_FIT 映射表，x/y 为 broom 画布帽檐中心底锚点）；
   内置款帽层在 rider 组内（皮肤上方、跟随倾斜），custom 叠 customNested 上方。
   show:false：crown-ghost/retro-tv（第十九批轨H 精简五款）。 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const core = read('src/ai-sprite-core.js'), css = read('src/ai-sprite-front.css');
const C = require('../src/ai-sprite-core.js');
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
const FIT = C.BROOM_HAT_FIT;
const SHOW = ['fox', 'robot-v2', 'lucky-cat', 'custom'];
const HIDE = ['crown-ghost', 'retro-tv'];

ok('映射表 show 清单：default+4 款显示，2 款不显示', () => {
  assert.ok(FIT && FIT.default && FIT.default.show === true, 'default show:true');
  for (const id of SHOW) assert.strictEqual(FIT[id].show, true, id);
  for (const id of HIDE) assert.strictEqual(FIT[id].show, false, id);
  assert.deepStrictEqual(Object.keys(FIT).sort(),
    ['default'].concat(SHOW, HIDE).sort(), '映射表键齐全无多余');
});
ok('每款 {x,y,rotate,scale} 微调字段齐全，歪戴（rotate<0）缩放约 0.85', () => {
  for (const id of Object.keys(FIT)) {
    const f = FIT[id];
    for (const k of ['x', 'y', 'rotate', 'scale']) assert.strictEqual(typeof f[k], 'number', id + '.' + k);
    assert.ok(f.rotate < 0 && f.rotate >= -24, id + ' rotate 歪戴');
    assert.ok(f.scale >= 0.7 && f.scale <= 0.95, id + ' scale 约 0.85');
    assert.ok(f.x >= 0 && f.x <= 132 && f.y >= -10 && f.y <= 82, id + ' 锚点在 broom 画布内');
  }
});
for (const id of SHOW.filter(i => i !== 'custom')) {
  ok(id + ' 骑扫帚有且仅一层迷你帽，层序 scarf<rider<hat 且帽在 rider 组内', () => {
    C.setSkin(id);
    const b = C.HERO_SPIRIT_BROOM_SVG;
    assert.strictEqual((b.match(/hs-broom-hat/g) || []).length, 1, '一层帽');
    assert.ok(b.includes('class="hs-broom-hat" data-skin="' + id + '"'), 'data-skin');
    assert.ok(b.indexOf('hs-broom-scarf') < b.indexOf('hs-broom-rider'), 'scarf<rider');
    assert.ok(b.indexOf('hs-broom-rider') < b.indexOf('hs-broom-hat'), 'rider<hat 帽在皮肤上方');
    assert.ok(b.endsWith('</g></g></svg>'), '帽在 rider 组内收尾，跟随倾斜/起伏');
  });
}
for (const id of HIDE) {
  ok(id + ' show:false 骑扫帚无帽层', () => {
    C.setSkin(id);
    assert.ok(!C.HERO_SPIRIT_BROOM_SVG.includes('hs-broom-hat'), id + ' 无帽');
    assert.ok(C.HERO_SPIRIT_BROOM_SVG.includes('hs-broom-scarf'), id + ' 围巾照旧');
  });
}
ok('锚点换算：rider 本地 transform 还原 broom 画布 x/y/rotate/scale（fox）', () => {
  C.setSkin('fox');
  const m = C.HERO_SPIRIT_BROOM_SVG.match(/hs-broom-hat"[^>]*transform="translate\(([\d.-]+) ([\d.-]+)\) rotate\(([\d.-]+)\) scale\(([\d.-]+)\)"/);
  assert.ok(m, 'hat transform 可解析');
  const [px, py, rot, sc] = m.slice(1).map(Number);
  // rider: translate(-2 -12) scale(0.78) rotate(-6 60 50)
  const rad = -6 * Math.PI / 180, dx = px - 60, dy = py - 50;
  const bx = -2 + 0.78 * (60 + dx * Math.cos(rad) - dy * Math.sin(rad));
  const by = -12 + 0.78 * (50 + dx * Math.sin(rad) + dy * Math.cos(rad));
  assert.ok(Math.abs(bx - FIT.fox.x) < 0.05 && Math.abs(by - FIT.fox.y) < 0.05,
    '锚点还原 ' + bx.toFixed(2) + ',' + by.toFixed(2) + ' ≈ ' + FIT.fox.x + ',' + FIT.fox.y);
  assert.ok(Math.abs(rot - 6 - FIT.fox.rotate) < 0.01, '总倾角 = 映射 rotate');
  assert.ok(Math.abs(sc * 0.78 - FIT.fox.scale) < 0.01, '总缩放 = 映射 scale');
});
ok('custom 骑扫帚有帽，叠在 customNested 上方，锚点直用映射表', () => {
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><g id="layer-character"><circle cx="60" cy="62" r="40" fill="#0ea5e9"/>'
    + '<g id="eyes-default"><circle cx="45" cy="58" r="5" fill="#111"/><circle cx="75" cy="58" r="5" fill="#111"/></g>'
    + '<g id="mouth-default"><path d="M48 76q12 10 24 0" stroke="#111" fill="none"/></g></g></svg>');
  C.setSkin('custom');
  const b = dec(C.HERO_SPIRIT_BROOM_SVG);
  assert.strictEqual((b.match(/hs-broom-hat/g) || []).length, 1, '一层帽');
  assert.ok(b.indexOf('<svg x="16" y="-6" width="78" height="78"') < b.indexOf('hs-broom-hat'),
    'customNested<hat');
  assert.ok(b.indexOf('hs-broom-scarf') < b.indexOf('hs-broom-hat'), 'scarf<hat');
  const f = FIT.custom;
  assert.ok(b.includes('transform="translate(' + f.x + ' ' + f.y + ') rotate(' + f.rotate + ') scale(' + f.scale + ')"'),
    'custom transform = 映射表 broom 坐标');
  C.setSkin('fox');
});
ok('造型：黑蓝帽身+金帽带+黄色帽尖小圆点，内联投影/原点（img 版同效）', () => {
  C.setSkin('fox');
  const b = C.HERO_SPIRIT_BROOM_SVG;
  assert.ok(b.includes('fill="#1e293b"') && b.includes('fill="#334155"'), '黑蓝帽身');
  assert.ok(b.includes('stroke="#f5b301" stroke-width="2.4"'), '金帽带');
  assert.ok(b.includes('<circle cx="12" cy="-17.9" r="2.1" fill="#fde047"/>'), '黄色帽尖小圆点');
  assert.ok(b.includes('style="transform-box:fill-box;transform-origin:center bottom;'
    + 'filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.18))"'), '内联 origin+filter');
});
ok('CSS .hs-broom-hat 同口径，reduced-motion 通配覆盖（帽无动画不受影响）', () => {
  assert.ok(css.includes('.hs-broom-hat{transform-box:fill-box;transform-origin:center bottom;'
    + 'filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.18))}'));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.hs-broom-svg *{animation:none!important;transition:none!important}}'));
  assert.ok(!/\.hs-broom-hat\{[^}]*animation/.test(css), '帽层无独立动画不单独漂移');
});
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
