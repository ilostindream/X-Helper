/* 第十九批轨E：扫帚底座加回红围巾飘带——绑扫帚木柄（结 x90.5,y48 压柄、金箍左侧），
   不绑角色；层序 stick 之后、rider/自定义图之下，不遮脸、不盖刷头主体。 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const core = read('src/ai-sprite-core.js'), css = read('src/ai-sprite-front.css');
const C = require('../src/ai-sprite-core.js');
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };

ok('围巾组存在：红飘带+金条纹+结圆，结压木柄 (90.5,48)', () => {
  assert.ok(core.includes('<g class="hs-broom-scarf">'));
  assert.ok(core.includes('fill="#ef4444" stroke="#991b1b" stroke-width="1.15"'));
  assert.ok(core.includes('M90.5 46.5c4-7 10-14 19-16.5'));
  assert.ok(core.includes('<circle cx="90.5" cy="48" r="2.7" fill="#dc2626" stroke="#7f1d1d"'));
  assert.ok(core.includes('M103 33.5l2.8 4.2M112 30.2l2.4 4.2'));
});
ok('迷你帽按映射表加回（轨F）、上一批孤儿残片已清', () => {
  assert.ok(core.includes('hs-broom-hat') && core.includes('BROOM_HAT_FIT'));
  assert.ok(!core.includes('M66 38.8l2 4.1'));
  assert.ok(!core.includes('M36 20.5c3.5-8'));
});
for (const id of ['fox', 'robot-v2', 'lucky-cat']) {
  ok(id + ' 骑扫帚：围巾层序 stick<scarf<rider', () => {
    C.setSkin(id);
    const b = C.HERO_SPIRIT_BROOM_SVG;
    assert.ok(b.includes('hs-broom-scarf'), 'scarf');
    assert.ok(b.indexOf('hs-broom-stick') < b.indexOf('hs-broom-scarf'), 'stick 先于 scarf');
    assert.ok(b.indexOf('hs-broom-scarf') < b.indexOf('hs-broom-rider'), 'scarf 在 rider 下不压皮肤');
    assert.ok(b.indexOf('hs-broom-bristles') < b.indexOf('hs-broom-scarf'), 'scarf 在刷头上沿之上');
  });
}
ok('自定义皮肤 broom 同样带围巾（img 版内嵌）', () => {
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><g id="layer-character"><circle cx="60" cy="60" r="42" fill="#0ea5e9"/>'
    + '<g id="eyes-default"><circle cx="45" cy="55" r="5" fill="#111"/><circle cx="75" cy="55" r="5" fill="#111"/></g>'
    + '<g id="mouth-default"><path d="M48 74q12 10 24 0" stroke="#111" fill="none"/></g></g></svg>');
  C.setSkin('custom');
  const b = dec(C.HERO_SPIRIT_BROOM_SVG);
  assert.ok(b.includes('hs-broom-scarf'));
  assert.ok(b.indexOf('hs-broom-stick') < b.indexOf('hs-broom-scarf'));
  C.setSkin('fox');
});
ok('CSS 动画：原点绑柄 (90px,48px) .42s alternate + keyframes 摆动', () => {
  assert.ok(css.includes('.hs-broom-scarf{transform-box:view-box;transform-origin:90.5px 48px;animation:hs-broom-scarf .45s ease-in-out infinite alternate}'));
  assert.ok(css.includes('@keyframes hs-broom-scarf{from{transform:rotate(-2deg)}to{transform:rotate(3deg) skewY(-3deg)}}'));
});
ok('reduced-motion 覆盖围巾（.hs-broom-svg * 通配）', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.hs-broom-svg *{animation:none!important;transition:none!important}}'));
});
ok('workbench.css 无 broom 样式需同步', () => {
  assert.ok(!read('src/workbench.css').includes('hs-broom'));
});
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
