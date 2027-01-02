/* 第十九批轨B：自定义皮肤眨眼扩面。core 默认眼表面全清单
 * （main/mini/scholar/velocity-sprout/hero/engine/perk 复合）派生
 * 三帧，workbench(4800)/front(4400)/options(4400) 逐表面接线；
 * 表情/皇冠派生图（pro/proMini/casting/proud/dizzy/thinking/
 * velocity-rocket/velocity-flame/gift/broom/feed/peek）不接、
 * 不覆盖。portal（analysis/patrol/break/hotpeek）单独接线，
 * 精灵菜单 portal 本身无自定义 img（只有按钮图标）不接。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const C = require('../src/ai-sprite-core.js');
const WB = src('workbench.js');
const FRONT = src('ai-sprite-front.js');
const SPRITE_JS = src('ai-sprite.js');
const OPTIONS_JS = src('options.js');
const OPTIONS_HTML = src('options.html');
const slice = (code, from, to) => {
  const i = code.indexOf(from); assert.ok(i >= 0, '缺切片起点 ' + from);
  const j = code.indexOf(to, i); assert.ok(j > i, '缺切片终点 ' + to);
  return code.slice(i, j);
};
const LAYERED = '<svg viewBox="0 0 120 120">'
  + '<g id="layer-shadow"><ellipse cx="62" cy="103" rx="28" ry="6" fill="#fed7aa"/></g>'
  + '<g id="layer-character"><circle cx="62" cy="55" r="30" fill="#f97316"/>'
  + '<g id="eyes-default"><circle cx="50" cy="48" r="4"/><circle cx="74" cy="48" r="4"/></g>'
  + '<g id="mouth-default"><path d="M55 62q7 5 14 0" fill="none" stroke="#431407"/></g></g></svg>';
const imgSrcOf = (html) => {
  const m = html.match(/<img src="([^"]+)"/);
  assert.ok(m, 'img src 在: ' + String(html).slice(0, 80));
  return m[1];
};
const fakeImg = (srcAttr) => ({
  src: srcAttr, isConnected: true,
  getAttribute(k) { return k === 'src' ? srcAttr : null; },
});
const fakeScope = (imgs) => ({ querySelectorAll: () => imgs });
const VARIANTS = ['main', 'mini', 'scholar', 'velocity-sprout', 'hero',
  'engine-grok', 'engine-custom', 'perk-sync', 'perk-wand', 'perk-pack'];
const fieldOf = () => ({
  main: C.SPRITE_SVG, mini: C.MASCOT_MINI_SVG, scholar: C.SCHOLAR_MASCOT_SVG,
  'velocity-sprout': C.VELOCITY_MASCOT_SVGS.sprout, hero: C.HERO_SPIRIT_SVG,
  'engine-grok': C.ENGINE_MASCOT_SVGS.grok, 'engine-custom': C.ENGINE_MASCOT_SVGS.custom,
  'perk-sync': C.PERK_MASCOT_SVGS.sync, 'perk-wand': C.PERK_MASCOT_SVGS.wand,
  'perk-pack': C.PERK_MASCOT_SVGS.pack,
});
const applyCustom = () => { C.registerCustomSkin(LAYERED); C.setSkin('custom'); };
const reset = () => { C.registerCustomSkin(''); C.setSkin('fox'); };

/* ---------- core 扩面帧 ---------- */
test('core：CUSTOM_BLINK_VARIANTS 十表面清单，正常帧与各渲染字段 img src 逐字一致', () => {
  applyCustom();
  assert.deepStrictEqual(C.CUSTOM_BLINK_VARIANTS, VARIANTS);
  const fields = fieldOf();
  for (const v of VARIANTS) {
    const plan = C.customBlinkFrames(v, 4800);
    assert.ok(plan, v + ' 有帧');
    assert.strictEqual(plan.variant, v, v + ' variant 回报');
    assert.strictEqual(plan.frames.length, 3, v + ' 三帧');
    assert.strictEqual(plan.frames[0].src, imgSrcOf(fields[v]), v + ' 正常帧=渲染 src（接线精确匹配）');
    assert.notStrictEqual(plan.frames[1].src, plan.frames[0].src, v + ' 压扁帧不同');
    assert.ok(plan.frames[1].svg.includes('scale(1.06 0.42)'), v + ' 压扁变换在 eyes 层');
    assert.ok(plan.frames[2].svg.includes('scale(0.98 1.04)'), v + ' 回弹变换');
    assert.strictEqual(plan.frames[1].atMs, 4416, v + ' 4800 周期 92%');
  }
  // 复合/叠加部件在眨眼帧内保留（不覆盖派生图）
  assert.ok(C.customBlinkFrames('hero').frames[1].svg.includes('viewBox="0 0 96 86"'), 'hero 复合画布保留');
  assert.ok(C.customBlinkFrames('engine-grok').frames[1].svg.includes('xh-eng-badge'), 'engine 徽记保留');
  assert.ok(C.customBlinkFrames('perk-pack').frames[1].svg.includes('xh-perk-badge'), 'perk 徽记保留');
  assert.ok(C.customBlinkFrames('scholar').frames[1].svg.includes('xh-sm-cap'), 'scholar 帽保留');
  assert.ok(C.customBlinkFrames('velocity-sprout').frames[1].svg.includes('xh-vm-prop'), 'sprout 芽保留');
  // loadingSpirit scholar 经 slot 换类名，src 仍与 scholar 正常帧一致
  assert.strictEqual(imgSrcOf(C.loadingSpirit('scholar', 'insight')),
    C.customBlinkFrames('scholar').frames[0].src, 'scholar 加载 img src 命中');
  reset();
});
test('core：表情/皇冠 variant 与复合表情图不眨，正常帧不误配其 src', () => {
  applyCustom();
  for (const v of ['pro', 'proMini', 'casting', 'proud', 'dizzy', 'thinking',
    'velocity-rocket', 'velocity-flame']) {
    assert.strictEqual(C.customBlinkFrames(v), null, v + ' 表情不眨');
  }
  const normalSrcs = new Set(VARIANTS.map((v) => C.customBlinkFrames(v).frames[0].src));
  const faceImgs = {
    pro: C.PRO_MASCOT_SVG, proMini: C.PRO_MASCOT_MINI_SVG,
    thinking: C.THINKING_MASCOT_SVG, gift: C.GIFT_SPIRIT_SVG,
    broom: C.HERO_SPIRIT_BROOM_SVG, feed: C.FEED_SPIRITS.post,
    peek: C.renderPeekSpirit('today', false), enginePro: C.ENGINE_MASCOT_SVGS.pro,
    surging: C.VELOCITY_MASCOT_SVGS.surging, viral: C.VELOCITY_MASCOT_SVGS.viral,
  };
  for (const [k, html] of Object.entries(faceImgs)) {
    assert.ok(!normalSrcs.has(imgSrcOf(html)), k + ' src 不命中任何正常帧（接线不动它）');
  }
  reset();
});
test('core：帧缓存同 def 复用、换图失效；非 custom/无分层整图全 null', () => {
  applyCustom();
  const a = C.customBlinkFrames('hero', 4800);
  assert.strictEqual(C.customBlinkFrames('hero', 4800), a, '同 variant+周期缓存复用');
  assert.notStrictEqual(C.customBlinkFrames('hero'), a, '不同周期分开缓存');
  C.registerCustomSkin(LAYERED.replace('#f97316', '#22c55e')); C.setSkin('custom');
  const b = C.customBlinkFrames('hero', 4800);
  assert.notStrictEqual(b, a, '换图后缓存失效');
  assert.ok(decodeURIComponent(b.frames[0].src).includes('#22c55e'), '新帧用新图');
  C.setSkin('fox');
  for (const v of VARIANTS) assert.strictEqual(C.customBlinkFrames(v), null, v + ' 非 custom 不眨');
  C.registerCustomSkin('<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="30"/></svg>');
  C.setSkin('custom');
  for (const v of VARIANTS) assert.strictEqual(C.customBlinkFrames(v), null, v + ' 无 eyes 分层不眨');
  reset();
});
test('core：hero startCustomBlink 元素移除/皮肤切走自动停（不恢复旧帧）', () => {
  applyCustom();
  const timers = [];
  const fake = {
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
  };
  const img = fakeImg(imgSrcOf(C.HERO_SPIRIT_SVG));
  const ctl = C.startCustomBlink(img, { variant: 'hero', cycleMs: 4800, ...fake });
  assert.ok(ctl && ctl.cycleMs === 4800, 'hero 已启动');
  assert.strictEqual(timers[0].ms, 4416, '首跳 92%');
  timers.shift().fn(); // 压扁帧
  assert.strictEqual(img.src, ctl.frames[1].src, '切到压扁帧');
  img.isConnected = false;
  timers.shift().fn(); // 移除后 tick 自动停
  assert.strictEqual(img.src, ctl.frames[1].src, '移除后不再切帧/不恢复');
  assert.strictEqual(timers.length, 0, '定时链终止');
  const img2 = fakeImg(imgSrcOf(C.MASCOT_MINI_SVG));
  const ctl2 = C.startCustomBlink(img2, { variant: 'mini', ...fake });
  C.setSkin('fox');
  timers.shift().fn();
  assert.strictEqual(timers.length, 0, '皮肤切走定时链终止');
  assert.ok(ctl2);
  reset();
});

/* ---------- workbench 接线 ---------- */
function loadWbHelpers(Sprite) {
  const helpers = slice(WB, 'const SPRITE_SKINS_FALLBACK', '  // 第十六轮 C');
  const sb = { Sprite, L3: (zh) => zh, console };
  vm.createContext(sb);
  vm.runInContext(helpers
    + '\nthis.api = { applySpriteSkin, wireCustomBlink };', sb);
  return sb.api;
}
test('workbench 真执行：十表面全接 4800、表情图不动、重复渲染不叠', () => {
  const api = loadWbHelpers(C);
  assert.strictEqual(api.applySpriteSkin('custom', LAYERED), 'custom');
  const fields = fieldOf();
  const imgs = {}; const list = [];
  for (const v of VARIANTS) { imgs[v] = fakeImg(imgSrcOf(fields[v])); list.push(imgs[v]); }
  const proImg = fakeImg(imgSrcOf(C.PRO_MASCOT_SVG));
  const giftImg = fakeImg(imgSrcOf(C.GIFT_SPIRIT_SVG));
  const scope = fakeScope(list.concat([proImg, giftImg]));
  assert.strictEqual(api.wireCustomBlink(scope), 10, '十表面全接线');
  for (const v of VARIANTS) {
    assert.ok(imgs[v].__xhCustomBlink, v + ' 已接线');
    assert.strictEqual(imgs[v].__xhCustomBlink.cycleMs, 4800, v + ' 周期 4800');
    assert.strictEqual(imgs[v].__xhCustomBlink.frames[0].src, imgs[v].getAttribute('src'),
      v + ' 用对应 variant 帧');
  }
  assert.ok(!proImg.__xhCustomBlink && !giftImg.__xhCustomBlink, '皇冠/礼物表情图不动');
  assert.strictEqual(api.wireCustomBlink(scope), 0, '重复渲染不叠定时器（__xhCustomBlink 守卫）');
  list.forEach((img) => img.__xhCustomBlink.stop());
  assert.strictEqual(api.applySpriteSkin('fox', LAYERED), 'fox');
  const fresh = fakeImg(imgSrcOf(fields.hero));
  assert.strictEqual(api.wireCustomBlink(fakeScope([fresh])), 0, '非 custom 不接线');
  reset();
});
test('workbench portal 接线点：analysis/patrol/break/hotpeek 各自 wire，精灵菜单无 img', () => {
  assert.ok(WB.includes('wireCustomBlink(analysisPortal);'), 'analysis portal hero/mini');
  assert.ok(WB.includes('wireCustomBlink(patrolPortal);'), 'patrol portal mini');
  assert.ok(WB.includes('wireCustomBlink(bmBreakPortal);'), 'break portal main');
  assert.ok(WB.includes('wireCustomBlink(el); // hotpeek 在 root 外'), 'hotpeek main');
  const menuTpl = slice(WB, '<template><span class="xwb-spirit-menu"', 'xwb-scribe-bubble');
  assert.ok(!menuTpl.includes('xh-custom-skin') && !menuTpl.includes('HERO_SPIRIT'),
    '精灵菜单 portal 只有按钮图标、无自定义 img 可接');
  assert.ok(WB.includes("querySelectorAll('img.xh-custom-skin, img.ws-skin-svg')"),
    '选择器含 ws-skin-svg（scholar 加载 slot 换类名）');
  assert.ok(WB.includes('img.__xhCustomBlink'), '不叠定时器守卫在');
});

/* ---------- front 接线 ---------- */
function loadFront(core) {
  const surfaces = {
    '.xf-peek-sprite': { innerHTML: '' },
    '.xf-mascot-cloud': { innerHTML: '' },
    '.xf-engine-row': { innerHTML: '' },
  };
  const ctx = {
    C: core,
    root: { querySelector: (sel) => surfaces[sel] || null, querySelectorAll: () => [] },
    syncStylesRow: () => {},
  };
  vm.createContext(ctx);
  const seg = FRONT.slice(FRONT.indexOf('const SKIN_IDS'), FRONT.indexOf('function applySettings'));
  vm.runInContext(seg + '\nthis.api = { applySkin, wireCustomBlink };', ctx);
  return ctx.api;
}
test('front 真执行：main/mini/engine-*/velocity-sprout 接 4400、表情脸不动、不叠', () => {
  const api = loadFront(C);
  assert.strictEqual(api.applySkin('custom', LAYERED), true);
  const fields = fieldOf();
  const pick = ['main', 'mini', 'engine-grok', 'engine-custom', 'velocity-sprout'];
  const imgs = pick.map((v) => fakeImg(imgSrcOf(fields[v])));
  const viralImg = fakeImg(imgSrcOf(C.VELOCITY_MASCOT_SVGS.viral));
  const scope = fakeScope(imgs.concat([viralImg]));
  assert.strictEqual(api.wireCustomBlink(scope), pick.length, 'front 五表面接线');
  imgs.forEach((img, i) => {
    assert.strictEqual(img.__xhCustomBlink.cycleMs, 4400, pick[i] + ' 默认周期 4400');
    assert.strictEqual(img.__xhCustomBlink.frames[0].src, img.getAttribute('src'),
      pick[i] + ' 对应 variant 帧');
  });
  assert.ok(!viralImg.__xhCustomBlink, 'viral 表情脸不动');
  assert.strictEqual(api.wireCustomBlink(scope), 0, '重复渲染不叠定时器');
  imgs.forEach((img) => img.__xhCustomBlink.stop());
  assert.ok(FRONT.includes('wireCustomBlink(box); // 风格卡 mini/velocity-sprout 脸眨眼'),
    'syncStylesRow 重绘后接线');
  reset();
});

/* ---------- options 接线 ---------- */
test('options：core 先于 ai-sprite.js 加载，预览/启动/面板/perk 接线点齐', () => {
  const coreAt = OPTIONS_HTML.indexOf('ai-sprite-core.js');
  const spriteAt = OPTIONS_HTML.indexOf('ai-sprite.js');
  assert.ok(coreAt >= 0 && spriteAt > coreAt, 'options.html core 在 ai-sprite.js 前加载');
  assert.ok(SPRITE_JS.includes('wireCustomBlink(a);') && SPRITE_JS.includes('wireCustomBlink(b);'),
    'refreshSprite 启动钮/面板 main 接线');
  assert.ok(SPRITE_JS.includes('wireCustomBlink(row); // 皮肤预览 main 眨眼'), '皮肤预览接线');
  assert.ok(SPRITE_JS.includes('G.XAM.aiSpriteWireCustomBlink = wireCustomBlink'),
    'wire 暴露给 options 许可区');
  assert.ok(SPRITE_JS.includes('G.XAM.refreshLicPerks'), '皮肤应用后刷新许可区 perk');
  assert.ok(OPTIONS_JS.includes('window.XAM.refreshLicPerks = '), 'options 暴露 refreshLicPerks');
  assert.ok(OPTIONS_JS.includes('window.XAM.aiSpriteWireCustomBlink(row); // perk-* 眨眼（4400ms）'),
    'perk 行重建后接眨眼');
});
test('options 真执行 wire：main/perk-* 接 4400、proMini 皇冠不动、不叠', () => {
  applyCustom();
  const seg = slice(SPRITE_JS, 'function wireCustomBlink(scope)', 'G.XAM.aiSpriteWireCustomBlink');
  const sb = { C, console };
  vm.createContext(sb);
  vm.runInContext(seg + '\nthis.wireCustomBlink = wireCustomBlink;', sb);
  const fields = fieldOf();
  const pick = ['main', 'perk-sync', 'perk-wand', 'perk-pack'];
  const imgs = pick.map((v) => fakeImg(imgSrcOf(fields[v])));
  const proMiniImg = fakeImg(imgSrcOf(C.PRO_MASCOT_MINI_SVG));
  const scope = fakeScope(imgs.concat([proMiniImg]));
  assert.strictEqual(sb.wireCustomBlink(scope), pick.length, 'options 四表面接线');
  imgs.forEach((img, i) => {
    assert.strictEqual(img.__xhCustomBlink.cycleMs, 4400, pick[i] + ' 周期 4400');
    assert.strictEqual(img.__xhCustomBlink.frames[0].src, img.getAttribute('src'),
      pick[i] + ' 对应 variant 帧');
  });
  assert.ok(!proMiniImg.__xhCustomBlink, 'proMini 皇冠表情不动');
  assert.strictEqual(sb.wireCustomBlink(scope), 0, '重复渲染不叠定时器');
  imgs.forEach((img) => img.__xhCustomBlink.stop());
  reset();
});

/* ---------- 安全口径不变 ---------- */
test('安全：恶意自定义图净化后眨眼帧无脚本/事件属性，img 隔离不变', () => {
  const evil = '<svg viewBox="0 0 120 120" onload="alert(1)"><script>alert(2)</script>'
    + '<g id="layer-character"><circle cx="62" cy="55" r="30"/>'
    + '<g id="eyes-default"><circle cx="50" cy="48" r="4" onclick="x()"/>'
    + '<circle cx="74" cy="48" r="4"/></g></g></svg>';
  const r = C.sanitizeCustomSvg(evil);
  assert.ok(r.ok, '净化通过');
  C.registerCustomSkin(evil); C.setSkin('custom');
  for (const v of VARIANTS) {
    const plan = C.customBlinkFrames(v);
    assert.ok(plan, v + ' 净化后仍可眨');
    for (const f of plan.frames) {
      assert.ok(!/<script|onload|onclick/i.test(f.svg), v + ' 帧无脚本/事件属性');
      assert.ok(f.src.startsWith('data:image/svg+xml'), v + ' 帧 data URI 隔离');
    }
  }
  assert.ok(C.HERO_SPIRIT_SVG.startsWith('<img '), 'hero 仍 img 隔离渲染');
  reset();
});

console.log('\nbatch19b: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
