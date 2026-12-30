/* 第十八批收口轨：皮肤三处硬编码清单（workbench/settings/front，
 * options fallback 同步；第十九批轨H 精简五款、默认 robot-v2）
 * + 自定义皮肤眨眼 DOM 接线（workbench 4800ms /
 * front 默认 4400ms，只接 main 变体 img）+ scribe 气泡五值优化
 * （Stone 追加：148px/4.5px 9px/12px/1.32/z20，其余不变）。 */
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
const SETTINGS = src('settings.js');
const SPRITE_JS = src('ai-sprite.js');
const CSS = src('workbench.css');
const FIVE = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'];
const NEW = FIVE.slice(2); // crown-ghost/lucky-cat/retro-tv
const J = (v) => JSON.parse(JSON.stringify(v));
const idsIn = (seg) => [...seg.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((m) => m[1]);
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
  assert.ok(m, 'img src 在: ' + html.slice(0, 80));
  return m[1];
};
const fakeImg = (srcAttr) => ({
  src: srcAttr, isConnected: true,
  getAttribute(k) { return k === 'src' ? srcAttr : null; },
});
const fakeScope = (imgs) => ({ querySelectorAll: () => imgs });

/* ---------- 三处白名单一致 ---------- */
test('core 注册表五款+custom 槽，默认 robot-v2', () => {
  test('探头徽记去重叠：星光层隐藏+徽记右上外移5px+白描边', () => {
  const css = src('workbench.css'); const core = src('ai-sprite-core.js');
  assert.ok(css.includes('.peek-spirit #layer-stars,.peek-spirit .hs-stars,.peek-spirit .cp-m-sparks{display:none}'));
  assert.ok(css.includes('.peek-spirit .peek-prop{filter:drop-shadow(0 1px 2px rgba(255,255,255,.9))}'));
  assert.strictEqual((core.match(/peek-prop\" transform=\"translate\(51 11\) scale\(0\.92\)/g) || []).length, 2);
  assert.ok(!core.includes('translate(46 16) scale(0.92)'));
});

C.registerCustomSkin(''); C.setSkin('fox');
  assert.deepStrictEqual(C.SKINS.map((s) => s.id), FIVE);
  assert.strictEqual(C.CUSTOM_SKIN_ID, 'custom');
  assert.strictEqual(C.DEFAULT_SKIN, 'robot-v2');
  for (const id of NEW) assert.strictEqual(C.normalizeSkin(id), id, id);
});
test('三处硬编码清单与 core 五款一致（workbench fallback/pickStr/兜底段、settings、front、options fallback）', () => {
  const wbFallback = slice(WB, 'const SPRITE_SKINS_FALLBACK', 'const SPRITE_SKIN_IDS');
  assert.deepStrictEqual([...wbFallback.matchAll(/\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1]), FIVE,
    'workbench SPRITE_SKINS_FALLBACK 五款');
  for (const id of NEW) { // fallback 三语名与 core 同名
    const core = C.SKINS.find((s) => s.id === id);
    assert.ok(wbFallback.includes("zh: '" + core.name.zh + "', en: '" + core.name.en + "', ja: '" + core.name.ja + "'"),
      id + ' fallback 三语名同 core');
  }
  const pick = WB.match(/\['aiSpriteSkin', pickStr\(\[([^\]]+)\], 'robot-v2'\)/);
  assert.ok(pick, 'workbench pickStr 在');
  assert.deepStrictEqual(idsIn(pick[1]), FIVE.concat(['custom']), 'workbench 规格表五款+custom');
  const bodySeg = slice(WB, 'const skinNorm =', 'const replyHint');
  const bodyLists = [...bodySeg.matchAll(/\[((?:'[a-z0-9-]+'(?:, )?)+)\]/g)].map((m) => idsIn(m[1]));
  assert.ok(bodyLists.some((l) => JSON.stringify(l) === JSON.stringify(FIVE)),
    'workbench 选择器兜底归一白名单五款');
  assert.deepStrictEqual([...bodySeg.matchAll(/\['([a-z0-9-]+)', '[^']*[一-鿿][^']*'\]/g)].map((m) => m[1]), FIVE,
    'workbench 选择器兜底清单五款');
  const setList = SETTINGS.match(/s\.aiSpriteSkin = \[([^\]]+)\]\.indexOf/);
  assert.ok(setList, 'settings 白名单在');
  assert.deepStrictEqual(idsIn(setList[1]), FIVE.concat(['custom']), 'settings 五款+custom');
  const frontList = FRONT.match(/const SKIN_IDS = \[([^\]]+)\];/);
  assert.ok(frontList, 'front SKIN_IDS 在');
  assert.deepStrictEqual(idsIn(frontList[1]), FIVE, 'front 五款');
  const optFallback = slice(SPRITE_JS, 'const SKIN_FALLBACK', 'let curSkin');
  assert.deepStrictEqual([...optFallback.matchAll(/\{ id: '([a-z0-9-]+)'/g)].map((m) => m[1]), FIVE,
    'options SKIN_FALLBACK 五款');
});

/* ---------- settings 归一 ---------- */
test('settings：保留 id 落盘保留/往返不漂移，非法与 custom 无图回默认 robot-v2', () => {
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SETTINGS, sandbox);
  const SET = sandbox.XAM.settings;
  for (const id of FIVE) {
    assert.strictEqual(SET.normSettings({ aiSpriteSkin: id }).aiSpriteSkin, id, id + ' 保留');
    const once = SET.normSettings({ aiSpriteSkin: id });
    assert.strictEqual(SET.normSettings(JSON.parse(JSON.stringify(once))).aiSpriteSkin, id, id + ' 往返');
  }
  for (const bad of ['cat', '', 'LUCKY-CAT', ' lucky-cat', null, 42, ['retro-tv']]) {
    assert.strictEqual(SET.normSettings({ aiSpriteSkin: bad }).aiSpriteSkin, 'robot-v2', String(bad) + ' 回默认');
  }
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'custom' }).aiSpriteSkin, 'robot-v2', 'custom 无图回默认');
  assert.strictEqual(
    SET.normSettings({ aiSpriteSkin: 'custom', aiSpriteCustomSvg: LAYERED }).aiSpriteSkin,
    'custom', 'custom 有图保留');
});

/* ---------- workbench 助手 + 选择器 ---------- */
function loadWbHelpers(Sprite) {
  const helpers = slice(WB, 'const SPRITE_SKINS_FALLBACK', '  // 第十六轮 C');
  const sb = { Sprite, L3: (zh) => zh, console };
  vm.createContext(sb);
  vm.runInContext(helpers
    + '\nthis.api = { SPRITE_SKINS_FALLBACK, normalizeSpriteSkin, spriteSkinList,'
    + ' spriteSkinName, spriteSkinSvg, applySpriteSkin, wireCustomBlink };', sb);
  return sb.api;
}
test('workbench 助手（真 core）：清单五款同 core 名、保留 id 归一/点选 setSkin', () => {
  C.registerCustomSkin(''); C.setSkin('fox');
  const api = loadWbHelpers(C);
  const list = api.spriteSkinList();
  assert.deepStrictEqual(J(list.map((s) => s.id)), FIVE);
  assert.deepStrictEqual(J(list.map((s) => s.name.zh)), C.SKINS.map((s) => s.name.zh), '名读 core');
  for (const id of NEW) {
    assert.strictEqual(api.normalizeSpriteSkin(id), id, id);
    assert.strictEqual(api.applySpriteSkin(id, ''), id, id + ' apply');
    assert.strictEqual(C.getSkin(), id, id + ' core 跟随');
    assert.ok(api.spriteSkinSvg(id).startsWith('<svg'), id + ' 预览图');
  }
  assert.strictEqual(api.normalizeSpriteSkin('bogus'), 'robot-v2');
  assert.strictEqual(api.normalizeSpriteSkin('custom'), 'robot-v2', 'custom 无图回默认');
  C.setSkin('fox');
});
test('workbench 选择器：五卡+自定义槽，retro-tv 选中态', () => {
  const api = loadWbHelpers(C);
  const cardSeg = slice(WB, 'const skinNorm =', 'const customNote');
  const sb = {
    d: { aiSpriteSkin: 'retro-tv', aiSpriteCustomSvg: LAYERED },
    normalizeSpriteSkin: api.normalizeSpriteSkin,
    spriteSkinList: api.spriteSkinList,
    spriteSkinName: api.spriteSkinName,
    spriteSkinSvg: api.spriteSkinSvg,
    esc: (s) => String(s),
    t: (s) => s,
    L3: (zh) => zh,
  };
  vm.createContext(sb);
  vm.runInContext(cardSeg + '\nthis.skinCard = skinCard; this.skinList = skinList; this.customCard = customCard;', sb);
  const html = sb.skinList.map(sb.skinCard).join('') + sb.customCard;
  assert.strictEqual((html.match(/data-act="set-sprite-skin"/g) || []).length, 6, '五卡+自定义槽点选钮');
  assert.deepStrictEqual([...html.matchAll(/data-v="([^"]+)"/g)].map((m) => m[1]),
    FIVE.concat(['custom']), '五款顺序+custom 最后');
  assert.ok(html.includes('data-v="retro-tv" aria-pressed="true"'), 'retro-tv 选中');
  assert.strictEqual((html.match(/aria-pressed="true"/g) || []).length, 1, '仅一张选中');
});

/* ---------- front 跟随 ---------- */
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
  vm.runInContext(seg + '\nthis.api = { applySkin, normSkin, wireCustomBlink };', ctx);
  return { api: ctx.api, surfaces };
}
test('front（真 core）：保留新款 applySkin 即时重渲染探头/面板，非法回默认', () => {
  C.registerCustomSkin(''); C.setSkin('fox');
  const { api, surfaces } = loadFront(C);
  for (const id of NEW) {
    assert.strictEqual(api.normSkin(id), id, id);
    assert.strictEqual(api.applySkin(id, ''), true, id + ' 切换');
    assert.strictEqual(C.getSkin(), id);
    assert.ok(surfaces['.xf-peek-sprite'].innerHTML.startsWith('<svg'), id + ' 探头重渲染');
    assert.strictEqual(surfaces['.xf-mascot-cloud'].innerHTML,
      surfaces['.xf-peek-sprite'].innerHTML, id + ' 面板同图');
    assert.strictEqual(api.applySkin(id, ''), false, id + ' 同皮肤不重复');
  }
  assert.strictEqual(api.applySkin('bogus', ''), true);
  assert.strictEqual(C.getSkin(), 'robot-v2', '非法回默认');
  assert.strictEqual(api.normSkin('custom'), 'robot-v2', 'custom 无图回默认');
});

/* ---------- 眨眼接线 ---------- */
test('眨眼接线字符串核：workbench render 后 4800、front 重渲染/首渲染默认周期', () => {
  assert.ok(WB.includes('wireCustomBlink(body); // 自定义皮肤默认眼 img 眨眼扩面'), 'workbench render 接线点（第十九批扩面）');
  assert.ok(WB.includes('Sprite.startCustomBlink(img, { variant, cycleMs: 4800 })'),
    'workbench 逐 variant 传 cycleMs 4800');
  assert.ok(WB.includes('Sprite.customBlinkFrames(variant, 4800)'), 'workbench 正常帧同周期');
  assert.ok(FRONT.includes('wireCustomBlink(root); // 新渲染的自定义默认眼 img 眨眼接线扩面'),
    'front rerenderSkinSurfaces 接线点');
  assert.ok(FRONT.includes('wireCustomBlink(el); // 首渲染自定义默认眼 img 眨眼接线扩面'),
    'front ensureRoot 接线点');
  assert.ok(FRONT.includes('C.startCustomBlink(img, { variant })'),
    'front 逐 variant 不传 cycleMs 走 core 默认 4400');
});
test('眨眼真执行 workbench：main/mini/hero 扩面接线、4800 周期、重复渲染不叠、非 custom 不接', () => {
  const api = loadWbHelpers(C);
  assert.strictEqual(api.applySpriteSkin('custom', LAYERED), 'custom');
  const mainImg = fakeImg(imgSrcOf(C.skinSvg('custom', 'main')));
  const miniImg = fakeImg(imgSrcOf(C.skinSvg('custom', 'mini')));
  const heroImg = fakeImg(imgSrcOf(C.HERO_SPIRIT_SVG));
  const scope = fakeScope([mainImg, miniImg, heroImg]);
  assert.strictEqual(api.wireCustomBlink(scope), 3, 'main/mini/hero 三张扩面接线');
  assert.ok(mainImg.__xhCustomBlink, 'main 已接线');
  assert.strictEqual(mainImg.__xhCustomBlink.cycleMs, 4800, 'workbench 周期 4800');
  assert.strictEqual(mainImg.__xhCustomBlink.frames.length, 3, '正常/压扁/回弹三帧');
  assert.ok(miniImg.__xhCustomBlink && heroImg.__xhCustomBlink, 'mini/hero 复合 img 已接对应 variant 帧');
  assert.strictEqual(api.wireCustomBlink(scope), 0, '重复渲染不叠定时器');
  mainImg.__xhCustomBlink.stop(); miniImg.__xhCustomBlink.stop(); heroImg.__xhCustomBlink.stop();
  // 皮肤切走后新 img 不接线（core plan 为 null）
  assert.strictEqual(api.applySpriteSkin('fox', LAYERED), 'fox');
  const fresh = fakeImg(mainImg.getAttribute('src'));
  assert.strictEqual(api.wireCustomBlink(fakeScope([fresh])), 0, '非 custom 不接线');
  assert.ok(!fresh.__xhCustomBlink);
  C.registerCustomSkin(''); C.setSkin('fox');
});
test('眨眼真执行 front：默认 4400 周期、main/mini 扩面、重复不叠', () => {
  const { api } = loadFront(C);
  assert.strictEqual(api.applySkin('custom', LAYERED), true);
  const mainImg = fakeImg(imgSrcOf(C.SPRITE_SVG));
  const miniImg = fakeImg(imgSrcOf(C.MASCOT_MINI_SVG));
  const scope = fakeScope([mainImg, miniImg]);
  assert.strictEqual(api.wireCustomBlink(scope), 2, 'main/mini 两张扩面接线');
  assert.strictEqual(mainImg.__xhCustomBlink.cycleMs, 4400, 'front 默认周期 4400');
  assert.ok(miniImg.__xhCustomBlink, 'mini img 已接 mini 帧');
  assert.strictEqual(api.wireCustomBlink(scope), 0, '重复渲染不叠定时器');
  mainImg.__xhCustomBlink.stop(); miniImg.__xhCustomBlink.stop();
  C.registerCustomSkin(''); C.setSkin('fox');
});

/* ---------- scribe 气泡五值（Stone 追加） ---------- */
test('气泡五值：148px/4.5px 9px/12px/1.32/z20，位置/尾巴/深色/悬停让位不变', () => {
  const rule = CSS.match(/\.xwb-scribe-bubble\{[^}]+\}/)[0];
  for (const frag of ['max-width:148px', 'padding:4.5px 9px', 'border-radius:12px',
    'line-height:1.32', 'z-index:20', 'right:calc(100% + 4px)', 'font-size:9.5px']) {
    assert.ok(rule.includes(frag), frag);
  }
  for (const gone of ['max-width:82px', 'padding:3.5px 7px', 'line-height:1.25', 'z-index:8}']) {
    assert.ok(!rule.includes(gone), '旧值已去 ' + gone);
  }
  assert.ok(CSS.includes('.xwb-scribe-bubble::before{width:4.5px;height:4.5px;right:-5px;top:52%}'), '尾巴小圆点1不变');
  assert.ok(CSS.includes('.xwb-scribe-bubble::after{width:3px;height:3px;right:-9px;top:64%}'), '尾巴小圆点2不变');
  assert.ok(CSS.includes('html[data-xam-theme="dark"]{.xwb-scribe-bubble,.xwb-scribe-bubble::after,.xwb-scribe-bubble::before{background:#1d2733'),
    '深色配色不变');
  assert.ok(CSS.includes(':hover .xwb-scribe-bubble') && CSS.includes('visibility:hidden;opacity:0!important'),
    '悬停让位不变');
  assert.ok(rule.includes('animation') === false && CSS.includes('animation:xwb-thought-bob 3.2s'),
    '浮动动画不变');
});

C.registerCustomSkin(''); C.setSkin('fox');
console.log('batch18c ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
