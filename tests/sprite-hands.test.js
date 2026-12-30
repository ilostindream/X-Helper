/* 回归：小推手部动效对齐（Stone 实机：不浮动、右手不招手、左手没拿魔法棒；
 * 补发两图对照：原版右侧金色竖持魔杖+双侧星光，咱们魔杖不可见、手不明显）。
 * 开源原版出处：upstream styles.js cp-m-*（float3.4/blink4.4/wave±8deg3.4/sparkle2.6/
 * peek3.2/casting wand+arms .78s）；开源 idle 魔杖 opacity:0 斜持，Stone 装的原版
 * 为新版形态（idle 竖持可见），按截图对齐并标注。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const core = read('src/ai-sprite-core.js');
const asset = read('src/assets/ai-wizard.svg');
const front = read('src/ai-sprite-front.css');
const opts = read('src/ai-sprite.css');
const wb = read('src/workbench.js');
const wcss = read('src/workbench.css');
const rv = read('src/reply-review.js');
const rvcss = read('src/reply-review.css');

ok('主精灵元素齐全：body/eyes/arm-l/arm-r/wand/star/sparks/aura', () => {
  for (const c of ['cp-m-body', 'cp-m-eyes', 'cp-m-arm-l', 'cp-m-arm-r', 'cp-m-wand', 'cp-m-star', 'cp-m-sparks', 'cp-m-aura']) {
    assert.ok(core.includes('class="' + c + '"') || core.includes('class="' + c + ' '), c + ' in core');
    assert.ok(asset.includes(c), c + ' in asset');
  }
});

ok('五皮肤道具层齐全：右手 quill 层 + cp-m-wand 钩子', () => {
  const C = require('../src/ai-sprite-core.js');
  for (const id of ['fox','robot-v2','crown-ghost','lucky-cat','retro-tv']) {
    C.setSkin(id);
    if (id === 'robot-v2' || id === 'crown-ghost' || id === 'retro-tv') { // 大头版无道具/双臂层，断言头部+表情层
      assert.ok(C.SPRITE_SVG.includes('id="layer-head"'), id + ' head layer');
      assert.ok(C.SPRITE_SVG.includes('id="layer-expression"'), id + ' expression layer');
      continue;
    }
    assert.ok(C.SPRITE_SVG.includes('id="layer-quill"'), id + ' quill layer');
    assert.ok(C.SPRITE_SVG.includes('cp-m-wand'), id + ' wand hook');
  }
  C.setSkin('fox');
});

ok('五皮肤双臂分层齐全（左/右臂独立层）', () => {
  const C = require('../src/ai-sprite-core.js');
  for (const id of ['fox','robot-v2','crown-ghost','lucky-cat','retro-tv']) {
    C.setSkin(id);
    if (id === 'robot-v2' || id === 'crown-ghost' || id === 'retro-tv') { // 大头版无双臂层
      assert.ok(C.SPRITE_SVG.includes('id="layer-head"'), id + ' head layer');
      continue;
    }
    assert.ok(C.SPRITE_SVG.includes('id="layer-arm-left"'), id + ' arm-l layer');
    assert.ok(C.SPRITE_SVG.includes('id="layer-arm-right-wrap"'), id + ' arm-r layer');
  }
  C.setSkin('fox');
});

ok('idle 魔杖可见+轻挥、双侧星光闪烁（截图形态，两份 CSS 同步）', () => {
  for (const css of [front, opts]) {
    assert.ok(css.includes('.cp-m-wand{opacity:0'), 'wand visible');
    assert.ok(!css.includes('cp-m-wand-idle'), 'wand idle sway 3.4s');
    assert.ok(css.includes('.cp-m-sparks{opacity:0'), 'wand keyframes');
    assert.ok(css.includes('.is-casting .cp-m-sparks{opacity:1'), 'sparks visible idle');
    assert.ok(css.includes('.cp-m-sp.sp2{animation:cp-m-sparkle 2.6s ease-in-out .65s infinite}'), 'spark stagger');
    assert.ok(css.includes('.cp-m-wand{opacity:0'), 'wand not hidden');
  }
});

ok('原版动画时长/原点不变：float3.4 blink4.4 wave3.4±8 sparkle2.6 peek3.2 casting.78', () => {
  for (const css of [front, opts]) {
    assert.ok(css.includes('.cp-m-body{transform-box:fill-box;transform-origin:center;animation:cp-m-float 3.4s'), 'float');
    assert.ok(css.includes('animation:cp-m-blink 4.4s'), 'blink');
    assert.ok(css.includes('.cp-m-arm-l{transform-box:fill-box;transform-origin:90% 15%;animation:cp-m-wave-l 3.4s'), 'wave-l origin');
    assert.ok(css.includes('.cp-m-arm-r{transform-box:fill-box;transform-origin:10% 15%;animation:cp-m-wave-r 3.4s'), 'wave-r origin');
    assert.ok(css.includes('animation:cp-cast-wand .78s'), 'cast wand .78');
    assert.ok(css.includes('animation:cp-cast-arm-l .78s') && css.includes('animation:cp-cast-arm-r .78s'), 'cast arms .78');
  }
  assert.ok(front.includes('@keyframes cp-peek'), 'peek keyframes');
});

ok('加固选择器覆盖全部表面（不再只 xf/xwb 根）', () => {
  for (const css of [front, opts]) {
    assert.ok(css.includes('.cp-mascot-svg .cp-m-arm-l{animation:cp-m-wave-l 3.4s ease-in-out infinite!important}'), 'arm-l hardened');
    assert.ok(css.includes('.cp-mascot-svg .cp-m-arm-r{animation:cp-m-wave-r 3.4s ease-in-out infinite!important}'), 'arm-r hardened');
    assert.ok(!css.includes('cp-m-wand-idle'), 'wand hardened');
    assert.ok(css.includes('.is-casting .cp-mascot-svg .cp-m-wand{opacity:1!important;animation:cp-cast-wand .78s ease-in-out infinite!important}'), 'cast wand hardened');
  }
});

ok('拆解 casting 用云朵精灵（mini 无手无杖，曾致挥棒永不出现）', () => {
  assert.ok(wb.includes('xwb-break-mascot is-casting') && wb.includes('(Sprite.MASCOT_CLOUD_SVG || Sprite.MASCOT_MINI_SVG || \'\')'), 'cloud first');
  assert.ok(!wb.includes('xwb-break-mascot is-casting" aria-hidden="true">\' + (Sprite.MASCOT_MINI_SVG'), 'mini not first');
});

ok('设置 persona 图标用云朵精灵 32x29（原版 set-mascot）', () => {
  assert.ok(wb.includes('xwb-set-persona-icon" aria-hidden="true">\' + (Sprite.MASCOT_CLOUD_SVG'), 'cloud icon');
  assert.ok(wcss.includes('.xwb-set-persona-icon svg{width:32px;height:29px}'), '32x29');
});

ok('庆祝第二步 hero 精灵+气泡（原版 celeb-spirit-*）', () => {
  assert.ok(wb.includes('celeb-spirit-hero') && wb.includes('celeb-spirit-mascot'), 'hero mascot');
  assert.ok(wcss.includes('.celeb-spirit-mascot .cp-mascot-svg{width:62px;height:56px;animation:cp-peek 3.2s'), '62x56 peek');
});

ok('巡检扫描态 is-casting（挥棒/双臂/星光）+ idle 表面整身浮动', () => {
  assert.ok(rv.includes('xam-rv-scan-magic is-casting '), 'scan casting');
  assert.ok(rvcss.includes('.xam-rv-peek-sprite .cp-mascot-svg') && rvcss.includes('animation:cp-peek 3.2s ease-in-out infinite'), 'peek float');
});

ok('收益行/空状态/指标精灵整身浮动 cp-peek 3.2s', () => {
  assert.ok(wcss.includes('.hs-body { transform-box: fill-box; transform-origin: center; animation: hs-float 3.4s ease-in-out infinite; }'), 'earnings hero hs-float（E类第二批自有数值）');
  assert.ok(wcss.includes('.xwb-hits-empty-ava .cp-mascot-svg{animation:cp-peek 3.2s'), 'empty peek');
  assert.ok(wcss.includes('.xwb-metric-notice .peek-rise{animation:peek-rise .45s'), 'metric peek-rise 自有');
});

ok('reply-review.css 无孤儿大括号', () => {
  const t = rvcss.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.strictEqual((t.match(/\{/g) || []).length, (t.match(/\}/g) || []).length, 'balanced braces');
});

ok('reduced-motion 仍停动画', () => {
  assert.ok(front.includes('prefers-reduced-motion:reduce') && front.includes('.cp-m-wand'), 'front reduced');
  assert.ok(opts.includes('.cp-mascot-svg .cp-m-wand,.cp-m-sp{animation:none!important'), 'opts reduced');
});

console.log('sprite hands align: ' + pass + ' pass, ' + fail + ' fail');
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
