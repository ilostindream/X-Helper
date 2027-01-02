/* 第十九批轨H（Stone 定）：皮肤精简五款 + 两改名 + 默认小机器人。
 * 砍 robot/snowman/astronaut/hooded；保留 fox、robot-v2 小机器人
 * （默认）、crown-ghost 皇冠幽灵、lucky-cat 招财猫、retro-tv
 * 复古小电视 + 自定义槽。被砍/非法存量归一回 robot-v2，存量
 * 合法值（如 fox）不覆盖。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/ai-sprite-core.js');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const root = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const FIVE = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'];
const CUT = ['robot', 'snowman', 'astronaut', 'hooded'];
const J = (v) => JSON.parse(JSON.stringify(v));
const slice = (code, from, to) => {
  const i = code.indexOf(from); assert.ok(i >= 0, '缺切片起点 ' + from);
  const j = code.indexOf(to, i); assert.ok(j > i, '缺切片终点 ' + to);
  return code.slice(i, j);
};

test('core 五款清单、默认 robot-v2、改名三语（小机器人/招财猫，皇冠幽灵不变）', () => {
  C.registerCustomSkin(''); C.setSkin(C.DEFAULT_SKIN);
  assert.deepStrictEqual(C.SKINS.map((s) => s.id), FIVE);
  assert.strictEqual(C.DEFAULT_SKIN, 'robot-v2');
  assert.strictEqual(C.getSkin(), 'robot-v2', '初始默认小机器人');
  const name = (id) => { const s = C.SKINS.find((x) => x.id === id); return [s.name.zh, s.name.en, s.name.ja]; };
  assert.deepStrictEqual(name('robot-v2'), ['小机器人', 'Mini Robot', 'ミニロボット']);
  assert.deepStrictEqual(name('lucky-cat'), ['招财猫', 'Lucky Cat', '招き猫']);
  assert.deepStrictEqual(name('crown-ghost'), ['皇冠幽灵', 'Crown Ghost', '王冠ゴースト']);
  assert.strictEqual(C.CUSTOM_SKIN_ID, 'custom', '自定义槽保留');
});

test('core 被砍四款/非法归一回 robot-v2，保留款与存量 fox 原样', () => {
  for (const id of CUT) {
    assert.strictEqual(C.normalizeSkin(id), 'robot-v2', id + ' 归一回默认');
    assert.strictEqual(C.setSkin(id), 'robot-v2', id + ' setSkin 回默认');
    assert.strictEqual(C.skinSvg(id, 'main'), C.skinSvg('robot-v2', 'main'), id + ' 素材回默认款');
  }
  for (const bad of ['', null, undefined, 'bogus', 42, 'custom']) {
    assert.strictEqual(C.normalizeSkin(bad), 'robot-v2', String(bad) + '（custom 无图）回默认');
  }
  for (const id of FIVE) assert.strictEqual(C.normalizeSkin(id), id, id + ' 保留');
  assert.strictEqual(C.setSkin('fox'), 'fox', '存量手动选 fox 不被默认覆盖');
  assert.strictEqual(C.getSkin(), 'fox');
  C.setSkin('robot-v2');
});

test('巫师帽映射表无被砍项：7 键，crown-ghost/retro-tv 不叠帽，余款叠帽', () => {
  assert.deepStrictEqual(Object.keys(C.BROOM_HAT_FIT).sort(),
    ['crown-ghost', 'custom', 'default', 'fox', 'lucky-cat', 'retro-tv', 'robot-v2']);
  for (const id of CUT) assert.ok(!(id in C.BROOM_HAT_FIT), id + ' 无映射条目');
  assert.strictEqual(C.BROOM_HAT_FIT['crown-ghost'].show, false, '皇冠幽灵自带冠不叠帽');
  assert.strictEqual(C.BROOM_HAT_FIT['retro-tv'].show, false);
  for (const id of ['fox', 'robot-v2', 'lucky-cat', 'custom', 'default']) {
    assert.strictEqual(C.BROOM_HAT_FIT[id].show, true, id + ' 叠帽');
  }
  C.setSkin('crown-ghost');
  assert.ok(!C.HERO_SPIRIT_BROOM_SVG.includes('hs-broom-hat'), 'crown-ghost 骑扫帚无帽层');
  assert.ok(C.HERO_SPIRIT_BROOM_SVG.includes('hs-broom-scarf'), '围巾照旧');
  C.setSkin('lucky-cat');
  assert.ok(C.HERO_SPIRIT_BROOM_SVG.includes('id="layer-torso"'), '招财猫 torso 特殊处理不回退');
  assert.ok(C.HERO_SPIRIT_BROOM_SVG.includes('hs-broom-hat'), '招财猫叠帽照旧');
  C.setSkin('robot-v2');
  assert.ok(C.skinSvg('robot-v2', 'mini').includes('viewBox="4 0 112 104"'), '小机器人大头 miniBox 不回退');
});

test('settings 全链：默认 robot-v2、被砍/缺失/custom 无图回默认、存量 fox 保留', () => {
  const sb = { console, URL }; sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(src('settings.js'), sb);
  const SET = sb.XAM.settings;
  assert.strictEqual(SET.DEFAULTS.aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings({}).aiSpriteSkin, 'robot-v2', '存量缺失回默认');
  for (const id of CUT) {
    assert.strictEqual(SET.normSettings({ aiSpriteSkin: id }).aiSpriteSkin, 'robot-v2', id + ' 回默认');
  }
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'fox' }).aiSpriteSkin, 'fox', '存量 fox 保留');
  for (const id of FIVE) assert.strictEqual(SET.normSettings({ aiSpriteSkin: id }).aiSpriteSkin, id, id);
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'custom' }).aiSpriteSkin, 'robot-v2', 'custom 无图回默认');
});

test('workbench 全链：fallback 五款改名、被砍归一回默认、存量 fox 保留', () => {
  const WB = src('workbench.js');
  const helpers = slice(WB, 'const SPRITE_SKINS_FALLBACK', '  // 第十六轮 C');
  const sb = { Sprite: C, L3: (zh) => zh, console };
  vm.createContext(sb);
  vm.runInContext(helpers + '\nthis.api = { SPRITE_SKINS_FALLBACK, normalizeSpriteSkin, spriteSkinList };', sb);
  assert.deepStrictEqual(J(sb.api.SPRITE_SKINS_FALLBACK.map((s) => s.id)), FIVE);
  assert.deepStrictEqual(J(sb.api.SPRITE_SKINS_FALLBACK.map((s) => s.name.zh)),
    ['灵笔小狐', '小机器人', '皇冠幽灵', '招财猫', '复古小电视']);
  assert.deepStrictEqual(J(sb.api.spriteSkinList().map((s) => s.id)), FIVE);
  for (const id of CUT) assert.strictEqual(sb.api.normalizeSpriteSkin(id), 'robot-v2', id);
  assert.strictEqual(sb.api.normalizeSpriteSkin('fox'), 'fox');
  assert.strictEqual(sb.api.normalizeSpriteSkin('custom'), 'robot-v2', 'custom 无图回默认');
  assert.ok(WB.includes("pickStr(['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv', 'custom'], 'robot-v2')"),
    'persist 规格表五款+custom、默认 robot-v2');
});

test('front 全链：SKIN_IDS 五款、被砍归一回默认、存量 fox 保留', () => {
  const FRONT = src('ai-sprite-front.js');
  assert.ok(FRONT.includes("const SKIN_IDS = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'];"));
  const seg = slice(FRONT, 'const SKIN_IDS', 'function applySettings');
  const sb = {
    C, root: { querySelector: () => null, querySelectorAll: () => [] },
    syncStylesRow: () => {}, console,
  };
  vm.createContext(sb);
  vm.runInContext(seg + '\nthis.api = { normSkin, applySkin };', sb);
  for (const id of CUT) assert.strictEqual(sb.api.normSkin(id), 'robot-v2', id);
  assert.strictEqual(sb.api.normSkin('fox'), 'fox');
  assert.strictEqual(sb.api.normSkin('custom'), 'robot-v2', 'custom 无图回默认');
  assert.strictEqual(sb.api.applySkin('hooded', ''), true, '被砍存量 apply 切回默认');
  assert.strictEqual(C.getSkin(), 'robot-v2');
});

test('options 全链：五卡+自定义槽、被砍存量回填默认选中、存量 fox 保留', () => {
  class FakeEl {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.children = []; this.dataset = {}; this.style = {}; this.attrs = {};
      this.listeners = {}; this.className = ''; this.hidden = false; this._innerHTML = '';
    }
    set innerHTML(v) { this._innerHTML = v; if (v === '') this.children = []; }
    get innerHTML() { return this._innerHTML; }
    setAttribute(k, v) { this.attrs[k] = v; }
    appendChild(c) { this.children.push(c); return c; }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  }
  const els = {};
  ['asLaunch', 'asPanel', 'asPanelSprite', 'asTasks', 'asLangRow', 'asClose',
    'asReturn', 'asRun', 'asCopy', 'asClear', 'asSkinRow']
    .forEach((id) => { els[id] = new FakeEl('div'); });
  const window = { XAM: { aiSpriteCore: C, aiSpriteSkinPick: () => {} } };
  const document = {
    readyState: 'complete',
    getElementById: (id) => els[id] || null,
    createElement: (tag) => new FakeEl(tag),
    addEventListener: () => {}, body: new FakeEl('body'),
  };
  const ctx = { window, document, navigator: {}, chrome: { runtime: {} }, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src('ai-sprite.js'), ctx);
  const cards = els.asSkinRow.children;
  assert.deepStrictEqual(cards.slice(0, 5).map((c) => c.dataset.skin), FIVE, '五卡顺序');
  assert.ok(cards[5].className.includes('as-skin-custom'), '自定义槽排五款之后');
  assert.strictEqual(cards[1].attrs['aria-pressed'], 'true', '默认 robot-v2 选中');
  assert.deepStrictEqual(cards.slice(0, 5).map((c) => c.children[1].textContent),
    ['灵笔小狐', '小机器人', '皇冠幽灵', '招财猫', '复古小电视'], '卡名改名同步');
  window.XAM.aiSpriteSkinUI.render('hooded'); // 被砍存量回填
  assert.strictEqual(window.XAM.aiSpriteSkinUI.current(), 'robot-v2', '被砍回默认');
  window.XAM.aiSpriteSkinUI.render('fox');
  assert.strictEqual(window.XAM.aiSpriteSkinUI.current(), 'fox', '存量 fox 保留');
  C.setSkin('robot-v2');
});

test('文案五款三语 + 旧名/被砍提及清零（src/README/LISTING）', () => {
  assert.ok(src('options.html').includes('五款皮肤，点选即时生效'));
  const en = JSON.parse(src('i18n-en.json')), ja = JSON.parse(src('i18n-ja.json'));
  const key = '五款皮肤，点选即时生效，X 前台与工作台同步跟随';
  assert.ok(en[key] && en[key].startsWith('Five skins'), 'en 五款');
  assert.ok(ja[key] && ja[key].startsWith('5つのスキン'), 'ja 五款');
  assert.ok(!('九款皮肤，点选即时生效，X 前台与工作台同步跟随' in en), 'en 旧键已换');
  assert.ok(!('九款皮肤，点选即时生效，X 前台与工作台同步跟随' in ja), 'ja 旧键已换');
  const all = ['ai-sprite-core.js', 'ai-sprite.js', 'ai-sprite-front.js', 'workbench.js',
    'settings.js', 'options.html', 'options.js', 'i18n-en.json', 'i18n-ja.json']
    .map(src).join('\n') + root('README.md') + root('LISTING.md');
  for (const gone of ['九款', '蓝版', '三花', 'Calico', '三毛', '兜帽坏笑', 'Hooded',
    '机器人二代', 'snowman', 'astronaut', 'hooded', "'robot'"]) {
    assert.ok(!all.includes(gone), '无残留 ' + gone);
  }
});

C.registerCustomSkin(''); C.setSkin('robot-v2');
console.log('batch19h ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
