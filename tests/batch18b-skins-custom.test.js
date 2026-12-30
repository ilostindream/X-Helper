/* 第十八批轨 B：新大头皮肤注册/变体派生 + 自定义通道三修复
 * （viewBox 保留、锚点推算、眨眼派生帧）。净化/隔离口径不变，
 * 恶意样本全覆盖仍在 e-class-batch16d。第十九批轨H 精简至五款，
 * 本文件只验保留的新款 crown-ghost/lucky-cat/retro-tv，默认 robot-v2。 */
'use strict';
const assert = require('assert');
const C = require('../src/ai-sprite-core.js');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const dec = (img) => {
  assert.ok(img.startsWith('<img src="data:image/svg+xml;charset=utf-8,'), 'img 隔离: ' + img.slice(0, 60));
  return decodeURIComponent(img.slice(img.indexOf(',') + 1, img.indexOf('" class=')));
};
const reset = () => { C.registerCustomSkin(''); C.setSkin('robot-v2'); };
const NEW = ['crown-ghost', 'lucky-cat', 'retro-tv'];
const VARIANTS = ['main', 'mini', 'pro', 'proMini', 'casting', 'proud', 'dizzy',
  'thinking', 'scholar', 'velocity-sprout', 'velocity-rocket', 'velocity-flame'];
// 锚点按各素材 eyes-default/mouth-default 实际坐标校准（见 core 注册表）
const ANCHORS = {
  'crown-ghost': { eyeL: [43, 57], eyeR: [77, 57], mouth: [60, 72], cx: 60, top: 16, ink: '#1e1b4b', pixel: false, miniBox: '10 2 100 102' },
  'lucky-cat': { eyeL: [46.5, 47], eyeR: [73.5, 47], mouth: [60, 58], cx: 60, top: 14, ink: '#5c2d16', pixel: false, miniBox: '18 8 84 70' },
  'retro-tv': { eyeL: [37.5, 59.5], eyeR: [66.5, 59.5], mouth: [52, 76], cx: 52, top: 24, ink: '#2dd4bf', pixel: true, miniBox: '6 4 108 102' },
};

/* ---------- 任务1：保留新皮肤注册 ---------- */
test('注册表：五款顺序、custom 不进 SKINS、默认 robot-v2', () => {
  reset();
  assert.deepStrictEqual(C.SKINS.map((s) => s.id), ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv']);
  assert.strictEqual(C.DEFAULT_SKIN, 'robot-v2');
  assert.strictEqual(C.getSkin(), 'robot-v2');
  for (const id of NEW) assert.strictEqual(C.normalizeSkin(id), id, id + ' 白名单');
  assert.strictEqual(C.normalizeSkin('nope'), 'robot-v2');
  assert.strictEqual(C.normalizeSkin('custom'), 'robot-v2', 'custom 无图仍回默认');
});
test('三语皮肤名齐全且为短名', () => {
  const want = { 'crown-ghost': ['皇冠幽灵', 'Crown Ghost', '王冠ゴースト'],
    'lucky-cat': ['招财猫', 'Lucky Cat', '招き猫'],
    'retro-tv': ['复古小电视', 'Retro TV', 'レトロテレビ'] };
  for (const id of NEW) {
    const sk = C.SKINS.find((s) => s.id === id);
    assert.deepStrictEqual([sk.name.zh, sk.name.en, sk.name.ja], want[id], id);
  }
});
test('锚点在画布内、左右眼序、嘴在眼下、miniBox 合法', () => {
  // 经 scholar 眼镜圈/velocity 等派生反证锚点落点，并直接核对注册表数值
  for (const id of NEW) {
    const a = ANCHORS[id];
    for (const q of [a.eyeL, a.eyeR, a.mouth]) {
      assert.ok(q[0] >= 0 && q[0] <= 120 && q[1] >= 0 && q[1] <= 120, id + ' 锚点在画布内');
    }
    assert.ok(a.eyeL[0] < a.eyeR[0] && a.mouth[1] > a.eyeL[1], id + ' 眼嘴相对位置');
    const scholar = C.skinSvg(id, 'scholar');
    assert.ok(scholar.includes('cx="' + a.eyeL[0] + '" cy="' + a.eyeL[1] + '"'), id + ' scholar 左镜对锚点');
    assert.ok(scholar.includes('cx="' + a.eyeR[0] + '" cy="' + a.eyeR[1] + '"'), id + ' scholar 右镜对锚点');
    assert.ok(C.skinSvg(id, 'mini').includes('viewBox="' + a.miniBox + '"'), id + ' miniBox');
  }
});
test('12 变体派生不崩、viewBox 口径（mini 裁切/其余全画布）', () => {
  for (const id of NEW) {
    for (const v of VARIANTS) {
      const out = C.skinSvg(id, v);
      assert.ok(out.startsWith('<svg'), id + '/' + v);
      const vb = (out.match(/viewBox="([^"]+)"/) || [])[1];
      const mini = ['mini', 'proMini', 'thinking', 'scholar', 'velocity-sprout', 'velocity-flame'].includes(v);
      assert.strictEqual(vb, mini ? ANCHORS[id].miniBox : '0 0 120 120', id + '/' + v + ' viewBox');
      assert.ok(!out.includes('<!--'), id + '/' + v + ' 注释已剥');
    }
    assert.strictEqual(C.setSkin(id), id);
    for (const f of [C.SPRITE_SVG, C.HERO_SPIRIT_SVG, C.HERO_SPIRIT_BROOM_SVG, C.MASCOT_MINI_SVG,
      C.THINKING_MASCOT_SVG, C.SCHOLAR_MASCOT_SVG, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG,
      C.GIFT_SPIRIT_SVG, C.FEED_SPIRITS.post, C.VELOCITY_MASCOT_SVGS.sprout,
      C.VELOCITY_MASCOT_SVGS.surging, C.VELOCITY_MASCOT_SVGS.viral,
      C.PERK_MASCOT_SVGS.sync, C.ENGINE_MASCOT_SVGS.grok, C.renderPeekSpirit('today', false, ''),
      C.actionSpirit('<circle r="3"/>')]) {
      assert.ok(typeof f === 'string' && f.length > 50, id + ' 表面槽位非空');
    }
  }
  reset();
});
test('表情变体优先素材自带层（happy/dizzy/casting/proud），thinking 重绘+pout', () => {
  const shown = (svg, id) => new RegExp('id="' + id + '"[^>]*style="opacity:1"').test(svg);
  const hidden = (svg, id) => new RegExp('id="' + id + '"[^>]*style="opacity:0"').test(svg);
  for (const id of NEW) {
    const pro = C.skinSvg(id, 'pro');
    assert.ok(shown(pro, 'eyes-happy') && hidden(pro, 'eyes-default'), id + ' pro 用自带 happy 眼');
    assert.ok(pro.includes('xh-pm-crown'), id + ' pro 皇冠叠加');
    const dizzy = C.skinSvg(id, 'dizzy');
    assert.ok(shown(dizzy, 'eyes-dizzy') && shown(dizzy, 'mouth-pout') && hidden(dizzy, 'mouth-default'), id + ' dizzy 自带层');
    const casting = C.skinSvg(id, 'casting');
    assert.ok(shown(casting, 'eyes-wide') && shown(casting, 'mouth-o'), id + ' casting wide+o');
    const proud = C.skinSvg(id, 'proud');
    assert.ok(shown(proud, 'eyes-squish') && hidden(proud, 'eyes-default'), id + ' proud squish 眼');
    const thinking = C.skinSvg(id, 'thinking');
    assert.ok(shown(thinking, 'mouth-pout'), id + ' thinking 自带 pout 嘴');
    assert.ok(!shown(thinking, 'eyes-happy'), id + ' thinking 眼为锚点重绘');
    const main = C.skinSvg(id, 'main');
    assert.ok(!shown(main, 'eyes-happy') && main.includes('id="eyes-default"'), id + ' main 默认表情');
  }
});
test('HERO 心情层不与素材层重复（每类只一份）', () => {
  for (const id of NEW) {
    C.setSkin(id);
    for (const cls of ['hs-eyes-happy', 'hs-eyes-squish', 'hs-eyes-dizzy', 'hs-eyes-wide', 'hs-mouth-pout', 'hs-mouth-o']) {
      assert.strictEqual((C.HERO_SPIRIT_SVG.match(new RegExp(cls, 'g')) || []).length, 1, id + ' ' + cls);
    }
    assert.ok(C.HERO_SPIRIT_SVG.includes('hs-wink-r') && C.HERO_SPIRIT_SVG.includes('hs-hearts'), id + ' wink/爱心仍注入');
  }
  C.setSkin('fox');
  assert.strictEqual((C.HERO_SPIRIT_SVG.match(/hs-eyes-happy/g) || []).length, 1, 'fox moodKit 照旧');
  assert.ok(!shown0(C.skinSvg('fox', 'pro')), 'fox pro 仍锚点重绘');
  function shown0(svg) { return /id="eyes-happy"[^>]*style="opacity:1"/.test(svg); }
});

/* ---------- 任务2①：viewBox 保留 ---------- */
const LAYERED_240 = '<svg viewBox="0 0 240 240" preserveAspectRatio="xMidYMid meet">'
  + '<g id="layer-shadow"><ellipse cx="120" cy="220" rx="60" ry="10" fill="#94a3b8"/></g>'
  + '<g id="layer-character"><circle cx="120" cy="120" r="90" fill="#111827"/>'
  + '<g id="eyes-default"><rect x="70" y="105" width="20" height="30" fill="#2dd4bf"/>'
  + '<rect x="150" y="105" width="20" height="30" fill="#2dd4bf"/></g>'
  + '<g id="mouth-default"><path d="M100 145q20 12 40 0" stroke="#2dd4bf" fill="none"/></g></g></svg>';
test('修复① 分层图保留 viewBox 与根属性，mini 裁切按比例映射', () => {
  assert.ok(C.registerCustomSkin(LAYERED_240).ok);
  assert.strictEqual(C.setSkin('custom'), 'custom');
  const main = dec(C.skinSvg('custom', 'main'));
  assert.ok(main.includes('viewBox="0 0 240 240"'), 'main 保留 240');
  assert.ok(main.includes('preserveAspectRatio="xMidYMid meet"'), '根属性保留');
  assert.ok(!main.includes('viewBox="0 0 120 120"'), '不再强制 120');
  // 锚点 cx=60,top=30（归一）→ miniBox 归一 12 16 96 76 → 原坐标 ×2
  assert.ok(dec(C.skinSvg('custom', 'mini')).includes('viewBox="24 32 192 152"'), 'mini 映射');
  const pro = dec(C.skinSvg('custom', 'pro'));
  assert.ok(pro.includes('viewBox="0 0 240 240"') && pro.includes('scale(2 2)'), 'pro 皇冠按原坐标映射');
  assert.ok(dec(C.ENGINE_MASCOT_SVGS.grok).includes('viewBox="0 0 240 240"'), '复合嵌套保留 viewBox');
  assert.ok(dec(C.PERK_MASCOT_SVGS.sync).includes('viewBox="24 32 192 152"'), 'perk mini 嵌套映射');
});
test('修复① 无分层图保留 viewBox；无 viewBox 兜底 0 0 120 120', () => {
  C.registerCustomSkin('<svg viewBox="10 20 300 200"><circle cx="160" cy="120" r="80" fill="#0ea5e9"/></svg>');
  C.setSkin('custom');
  for (const v of ['main', 'mini', 'pro']) {
    assert.ok(dec(C.skinSvg('custom', v)).includes('viewBox="10 20 300 200"'), v + ' 保留');
  }
  C.registerCustomSkin('<svg><g id="layer-character"><circle cx="60" cy="60" r="40" fill="#0ea5e9"/></g></svg>');
  C.setSkin('custom');
  assert.ok(dec(C.skinSvg('custom', 'main')).includes('viewBox="0 0 120 120"'), '无 viewBox 兜底现值');
  reset();
});

/* ---------- 任务2②：锚点推算 ---------- */
test('修复② 锚点从图层包围盒推算并归一（240 画布）', () => {
  C.registerCustomSkin(LAYERED_240); C.setSkin('custom');
  const f = C.customSkinFace();
  assert.deepStrictEqual(f.eyeL, [40, 60]);
  assert.deepStrictEqual(f.eyeR, [80, 60]);
  assert.deepStrictEqual(f.raw.eyeL, [80, 120]);
  assert.deepStrictEqual(f.raw.eyeR, [160, 120]);
  assert.strictEqual(f.mouth[0], 60);
  assert.ok(f.mouth[1] > 60 && f.mouth[1] < 80, '嘴锚点在眼下: ' + f.mouth);
  assert.strictEqual(f.cx, 60); assert.strictEqual(f.top, 30);
  assert.strictEqual(f.ink, '#2dd4bf', 'ink 从眼层推算');
  assert.strictEqual(f.pixel, true, 'rect 眼判 pixel');
  reset();
});
test('修复② 120 画布分层图锚点与 miniBox 与旧口径一致（16d 样本）', () => {
  const layered = '<svg viewBox="0 0 120 120">'
    + '<g id="layer-shadow"><ellipse cx="62" cy="103" rx="28" ry="6" fill="#fed7aa"/></g>'
    + '<g id="layer-stars"><path d="M98 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f59e0b"/></g>'
    + '<g id="layer-character"><circle cx="62" cy="55" r="30" fill="#f97316"/>'
    + '<g id="eyes-default"><circle cx="50" cy="48" r="4"/><circle cx="74" cy="48" r="4"/></g>'
    + '<g id="mouth-default"><path d="M55 62q7 5 14 0" fill="none" stroke="#431407"/></g></g></svg>';
  C.registerCustomSkin(layered); C.setSkin('custom');
  const f = C.customSkinFace();
  assert.deepStrictEqual(f.eyeL, [50, 48]);
  assert.deepStrictEqual(f.eyeR, [74, 48]);
  assert.strictEqual(f.cx, 62); assert.strictEqual(f.top, 18);
  assert.strictEqual(f.miniBox, '14 4 96 76');
  assert.ok(dec(C.skinSvg('custom', 'mini')).includes('viewBox="14 4 96 76"'), 'mini 与旧口径一致');
  reset();
});
test('修复② 推不出兜底旧值（无图层/眼层无图形/嘴在眼上）', () => {
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40" fill="#0ea5e9"/></svg>');
  C.setSkin('custom');
  let f = C.customSkinFace();
  assert.deepStrictEqual(f.eyeL, [50, 48]); assert.deepStrictEqual(f.eyeR, [74, 48]);
  assert.deepStrictEqual(f.mouth, [62, 60]); assert.strictEqual(f.miniBox, '14 4 96 76');
  assert.strictEqual(f.raw.eyeL, null);
  // 眼层只有 rotate 变换图形（不支持的变换不猜）+ 嘴在眼上方
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><g id="layer-character"><circle cx="60" cy="60" r="40" fill="#111"/>'
    + '<g id="eyes-default"><rect x="40" y="40" width="10" height="10" transform="rotate(30 45 45)"/></g>'
    + '<g id="mouth-default"><circle cx="60" cy="20" r="4"/></g></g></svg>');
  C.setSkin('custom');
  f = C.customSkinFace();
  assert.deepStrictEqual(f.eyeL, [50, 48], '眼推不出兜底');
  assert.deepStrictEqual(f.mouth, [62, 60], '嘴在眼上兜底');
  reset();
  assert.strictEqual(C.customSkinFace(), null, '无自定义图返回 null');
});
test('修复② 图层 translate 变换计入锚点；自带表情层自定义图走素材层', () => {
  const svg = '<svg viewBox="0 0 120 120"><g id="layer-character"><circle cx="60" cy="62" r="42" fill="#f8fafc"/>'
    + '<g id="eyes-default" transform="translate(10 5)"><circle cx="33" cy="52" r="6" fill="#1e1b4b"/><circle cx="67" cy="52" r="6" fill="#1e1b4b"/></g>'
    + '<g id="eyes-happy" opacity="0"><path d="M35 60q8-10 16 0M69 60q8-10 16 0" stroke="#1e1b4b" fill="none"/></g>'
    + '<g id="mouth-default"><path d="M50 76q10 8 20 0" stroke="#1e1b4b" fill="none"/></g></g></svg>';
  C.registerCustomSkin(svg); C.setSkin('custom');
  const f = C.customSkinFace();
  assert.deepStrictEqual(f.eyeL, [43, 57]);
  assert.deepStrictEqual(f.eyeR, [77, 57]);
  const pro = dec(C.skinSvg('custom', 'pro'));
  assert.ok(/id="eyes-happy"[^>]*style="opacity:1"/.test(pro), '自定义 pro 用自带 happy 层');
  reset();
});

/* ---------- 任务2③：眨眼派生帧 ---------- */
test('修复③ 眨眼帧派生：时序/压扁/回弹与内置 blink 一致', () => {
  C.registerCustomSkin(LAYERED_240); C.setSkin('custom');
  const plan = C.customBlinkFrames('main');
  assert.ok(plan, '有分层眼可眨');
  assert.strictEqual(plan.cycleMs, 4400, 'cp-m-blink 周期');
  assert.strictEqual(C.CUSTOM_BLINK.workbenchCycleMs, 4800, 'hs-blink 周期备选');
  assert.deepStrictEqual(plan.frames.map((x) => x.atMs), [0, 4048, 4180], '92%/95% 时点');
  assert.deepStrictEqual(plan.frames.map((x) => x.scaleY), [1, 0.42, 1.04]);
  assert.deepStrictEqual(plan.frames.map((x) => x.scaleX), [1, 1.06, 0.98]);
  assert.ok(plan.frames[1].svg.includes('scale(1.06 0.42)'), '压扁帧');
  assert.ok(plan.frames[1].svg.includes('translate(120 120)'), '绕双眼中心（原坐标）');
  assert.ok(plan.frames[2].svg.includes('scale(0.98 1.04)'), '回弹帧');
  assert.ok(plan.frames.every((x) => x.src.startsWith('data:image/svg+xml;charset=utf-8,')), 'data URI 隔离');
  assert.ok(plan.frames[0].svg.includes('viewBox="0 0 240 240"'), '眨眼帧保留 viewBox');
  assert.strictEqual(C.customBlinkFrames('main', 4800).frames[1].atMs, 4416, 'hs 周期可注入');
  assert.strictEqual(C.customBlinkFrames('pro'), null, '表情变体不眨');
  reset();
});
test('修复③ 无分层/无眼层/非自定义皮肤不眨（降级）', () => {
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40" fill="#0ea5e9"/></svg>');
  C.setSkin('custom');
  assert.strictEqual(C.customBlinkFrames('main'), null, '整图不眨');
  assert.strictEqual(C.startCustomBlink({ src: '', isConnected: true }), null);
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><g id="layer-character"><circle cx="60" cy="60" r="40" fill="#111"/></g></svg>');
  C.setSkin('custom');
  assert.strictEqual(C.customBlinkFrames('main'), null, '无 eyes-default 不眨');
  C.registerCustomSkin(LAYERED_240); C.setSkin('fox');
  assert.strictEqual(C.customBlinkFrames('main'), null, '非当前自定义皮肤不眨');
  reset();
});
test('修复③ 定时切换序列、stop 恢复、无定时器泄漏', () => {
  C.registerCustomSkin(LAYERED_240); C.setSkin('custom');
  let seq = 0; const timers = new Map();
  const fake = {
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
  };
  const fire = () => { const [id, t] = [...timers.entries()][0]; timers.delete(id); t.fn(); return t.ms; };
  const img = { src: 'orig', isConnected: true };
  const ctl = C.startCustomBlink(img, fake);
  assert.ok(ctl && timers.size === 1, '单链定时器');
  assert.strictEqual(img.src, ctl.frames[0].src, '先正常帧');
  assert.strictEqual([...timers.values()][0].ms, 4048);
  fire(); assert.strictEqual(img.src, ctl.frames[1].src, '92% 压扁帧');
  assert.strictEqual([...timers.values()][0].ms, 132);
  fire(); assert.strictEqual(img.src, ctl.frames[2].src, '95% 回弹帧');
  assert.strictEqual([...timers.values()][0].ms, 220);
  fire(); assert.strictEqual(img.src, ctl.frames[0].src, '周期末回正常帧');
  ctl.stop();
  assert.strictEqual(timers.size, 0, 'stop 后无定时器');
  assert.strictEqual(img.src, ctl.frames[0].src, 'stop 恢复正常帧');
  // 皮肤切走自动停且不恢复旧帧
  const img2 = { src: 'orig2', isConnected: true };
  const ctl2 = C.startCustomBlink(img2, fake);
  C.setSkin('fox');
  fire();
  assert.strictEqual(timers.size, 0, '切肤后定时器停');
  assert.strictEqual(img2.src, ctl2.frames[0].src, '切肤不闪回（保持切走前帧）');
  // 元素移除自动停
  C.setSkin('custom');
  const img3 = { src: 'orig3', isConnected: true };
  C.startCustomBlink(img3, fake);
  img3.isConnected = false;
  fire();
  assert.strictEqual(timers.size, 0, '元素移除后定时器停');
  reset();
});
test('安全口径不变：恶意自定义图净化+img 隔离（抽查）', () => {
  const evil = '<svg viewBox="0 0 120 120" onload="alert(1)"><script>alert(2)</script>'
    + '<g id="layer-character"><circle cx="60" cy="60" r="40" fill="#111"/>'
    + '<g id="eyes-default"><circle cx="50" cy="48" r="4"/><circle cx="74" cy="48" r="4"/></g></g></svg>';
  const r = C.registerCustomSkin(evil);
  assert.ok(r.ok && !/script|onload|alert/.test(r.svg), '净化剥除');
  C.setSkin('custom');
  const main = C.skinSvg('custom', 'main');
  assert.ok(main.startsWith('<img ') && !main.includes('<svg'), '原文不内联');
  assert.ok(C.customBlinkFrames('main'), '净化后分层仍可眨');
  reset();
});

console.log('\nbatch18b: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
