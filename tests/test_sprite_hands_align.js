/* 回归：小精灵手部动效对齐（Stone 实机：不浮动、右手不招手、左手没拿魔法棒；
 * 补发两图对照：原版右侧金色竖持魔杖+双侧星光，咱们魔杖不可见、手不明显）。
 * 开源原版出处：xguru styles.js cp-m-*（float3.4/blink4.4/wave±8deg3.4/sparkle2.6/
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

ok('魔杖右侧竖持：金色竖杆 x=79 + 星形棒头，右手端点握杆', () => {
  assert.ok(core.includes('<line x1="79" y1="58" x2="79" y2="24" stroke="#f5b301"'), 'vertical gold shaft');
  assert.ok(core.includes('M79 8 81.4 15.6 89 18'), 'star head top');
  assert.ok(!core.includes('x1="74" y1="44" x2="86" y2="22"'), 'old diagonal wand gone');
  assert.ok(core.includes('cp-m-arm-r" d="M67 48c4.5-.5 8.5-1.5 12-3"'), 'arm-r reaches grip (79,45)');
});

ok('双臂伸出身体轮廓（不再同色藏在体内）', () => {
  assert.ok(core.includes('cp-m-arm-l" d="M29 48c-5.5 1.5-9 5.5-9.5 10.5"'), 'arm-l outside left');
  assert.ok(!core.includes('M28 50c-3.5 3.8'), 'old hidden arm-l gone');
  assert.ok(core.includes('fill="#1d9bf0"'), 'body color original #1d9bf0');
});

ok('idle 魔杖可见+轻挥、双侧星光闪烁（截图形态，两份 CSS 同步）', () => {
  for (const css of [front, opts]) {
    assert.ok(css.includes('.cp-m-wand{opacity:1;transform-box:fill-box;transform-origin:50% 82%'), 'wand visible');
    assert.ok(css.includes('animation:cp-m-wand-idle 3.4s ease-in-out infinite'), 'wand idle sway 3.4s');
    assert.ok(css.includes('@keyframes cp-m-wand-idle{0%,100%{transform:rotate(-4deg)}45%{transform:rotate(6deg)}}'), 'wand keyframes');
    assert.ok(css.includes('.cp-m-sparks{opacity:1'), 'sparks visible idle');
    assert.ok(css.includes('.cp-m-sp.sp2{animation:cp-m-sparkle 2.6s ease-in-out .65s infinite}'), 'spark stagger');
    assert.ok(!css.includes('.cp-m-wand{opacity:0'), 'wand not hidden');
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
    assert.ok(css.includes('.cp-mascot-svg .cp-m-wand{opacity:1!important;animation:cp-m-wand-idle 3.4s ease-in-out infinite!important}'), 'wand hardened');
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
  assert.ok(rvcss.includes('.xam-rv-peek-body .cp-mascot-svg') && rvcss.includes('animation:cp-peek 3.2s ease-in-out infinite'), 'peek float');
});

ok('收益行/空状态/指标精灵整身浮动 cp-peek 3.2s', () => {
  assert.ok(wcss.includes('.xwb-sprite-inline .cp-mascot-svg{animation:cp-peek 3.2s'), 'earnings peek');
  assert.ok(wcss.includes('.xwb-hits-empty-ava .cp-mascot-svg,.xwb-metric-spirit .cp-mascot-svg{animation:cp-peek 3.2s'), 'empty/metric peek');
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
