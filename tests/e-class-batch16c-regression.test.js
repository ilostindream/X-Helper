/* E 类切除第十六批轨C 回归：ai-sprite-front.js / ai-sprite-front.css /
 * ai-sprite.js 商店版提及清零（137/7/3 → 0）+ 小推皮肤跟随接线。
 * 皮肤契约（轨A core 实现）：设置键 aiSpriteSkin，取值五款
 * robot-v2 小机器人（默认）/fox/crown-ghost/lucky-cat/retro-tv
 * + custom（第十九批轨H 精简），
 * core 导出 SKINS/DEFAULT_SKIN/normalizeSkin/getSkin/setSkin/skinSvg，
 * setSkin 后 SVG 字段自动换肤。本轨全守卫：core 无皮肤 API 时不崩。
 * DOM 段用假 DOM + stub core 真执行，源码段断言接线顺序。 */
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
const front = src('ai-sprite-front.js');
const frontCss = src('ai-sprite-front.css');
const sprite = src('ai-sprite.js');
const options = src('options.js');
const optionsHtml = src('options.html');

test('提及清零：front/css/ai-sprite 三文件无商店版字样', () => {
  for (const [name, code] of [['ai-sprite-front.js', front], ['ai-sprite-front.css', frontCss], ['ai-sprite.js', sprite]]) {
    assert.strictEqual((code.match(/商店版/g) || []).length, 0, name);
  }
});

test('front 接线顺序：boot 先 applySkin 后 ensureRoot，applySettings 喂 aiSpriteSkin', () => {
  const boot = front.slice(front.indexOf('function boot()'));
  assert.ok(boot.indexOf('applySkin(settings.aiSpriteSkin)') >= 0, 'boot applySkin');
  assert.ok(boot.indexOf('applySkin(settings.aiSpriteSkin)') < boot.indexOf('ensureRoot()'), 'setSkin 在渲染前');
  assert.ok(front.includes('applySkin(settings.aiSpriteSkin); // 皮肤变化即时重渲染已挂载表面'), 'applySettings 皮肤');
  assert.ok(front.includes('G.XAM.settings.onSettings(applySettings)'), 'settings 变更监听');
  assert.ok(front.includes('chrome.storage.onChanged.addListener'), '无 settings 模块时 storage 兜底监听');
  assert.ok(front.includes("C.HERO_SPIRIT_BROOM_SVG || skinSvgOf('mini') || C.SPRITE_SVG"), '飞行形象随皮肤守卫回退');
  assert.ok(front.includes("const SKIN_IDS = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv']"), '五值含 retro-tv 排最后');
});

function frontSkinHarness(core) {
  const surfaces = {
    '.xf-peek-sprite': { innerHTML: 'old-peek' },
    '.xf-mascot-cloud': { innerHTML: 'old-cloud' },
    '.xf-engine-row': { innerHTML: 'old-row' },
  };
  const ctx = {
    C: core,
    root: { querySelector: (sel) => surfaces[sel] || null },
    syncStylesRowCalls: 0,
  };
  ctx.syncStylesRow = () => { ctx.syncStylesRowCalls++; };
  vm.createContext(ctx);
  const slice = front.slice(front.indexOf('const SKIN_IDS'), front.indexOf('function applySettings'));
  vm.runInContext(slice + '\nthis.__api = { applySkin, normSkin, skinSvgOf, engineRowHtml };', ctx);
  return { ctx, surfaces, api: ctx.__api };
}

test('front applySkin（stub core）：setSkin 后探头/面板/引擎行/风格卡即时重渲染', () => {
  const calls = [];
  const core = {
    SPRITE_SVG: '<svg data-skin="fox">', MASCOT_MINI_SVG: '<svg data-mini="fox">',
    ENGINE_MASCOT_SVGS: { grok: 'g', pro: 'p', custom: 'c' },
    normalizeSkin: (id) => (['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'].includes(id) ? id : 'robot-v2'),
    setSkin: (id) => { calls.push(id); core.SPRITE_SVG = '<svg data-skin="' + id + '">'; core.MASCOT_MINI_SVG = '<svg data-mini="' + id + '">'; },
    skinSvg: (id, variant) => '<svg data-' + variant + '="' + id + '">',
  };
  const { ctx, surfaces, api } = frontSkinHarness(core);
  assert.strictEqual(api.applySkin('crown-ghost'), true);
  assert.deepStrictEqual(calls, ['crown-ghost']);
  assert.strictEqual(surfaces['.xf-peek-sprite'].innerHTML, '<svg data-skin="crown-ghost">');
  assert.strictEqual(surfaces['.xf-mascot-cloud'].innerHTML, '<svg data-skin="crown-ghost">');
  assert.ok(surfaces['.xf-engine-row'].innerHTML.includes('data-mini="crown-ghost"'), '引擎行 mini 随皮肤');
  assert.strictEqual(ctx.syncStylesRowCalls, 1, '风格卡脸重渲染');
  assert.strictEqual(api.skinSvgOf('broom'), '<svg data-broom="crown-ghost">');
  assert.strictEqual(api.applySkin('crown-ghost'), false, '同皮肤不重复 setSkin');
  assert.strictEqual(api.applySkin('bogus'), true, '非法值兜底默认 robot-v2');
  assert.deepStrictEqual(calls, ['crown-ghost', 'robot-v2']);
  assert.strictEqual(api.applySkin(undefined), false, 'undefined 兜底 robot-v2 且不重复');
});

test('front applySkin（core 无皮肤 API）：全守卫不崩，五值本地判定', () => {
  const core = { SPRITE_SVG: '<svg>', MASCOT_MINI_SVG: '<svg>', ENGINE_MASCOT_SVGS: {} };
  const { surfaces, api } = frontSkinHarness(core);
  assert.strictEqual(api.normSkin('robot-v2'), 'robot-v2');
  assert.strictEqual(api.normSkin('crown-ghost'), 'crown-ghost');
  assert.strictEqual(api.normSkin('lucky-cat'), 'lucky-cat', '保留款本地白名单认');
  assert.strictEqual(api.normSkin('retro-tv'), 'retro-tv');
  assert.strictEqual(api.normSkin('nope'), 'robot-v2');
  assert.strictEqual(api.applySkin('robot-v2'), true);
  assert.strictEqual(surfaces['.xf-peek-sprite'].innerHTML, '<svg>', '无 API 时表面原样重渲染');
  assert.strictEqual(api.skinSvgOf('broom'), '', '无 skinSvg 回退空串走 broom 字段');
});

/* ---- options 选择器假 DOM ---- */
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
  click(trusted) { (this.listeners.click || []).forEach((fn) => fn({ isTrusted: trusted })); }
}
function spriteHarness(core) {
  const els = {};
  ['asLaunch', 'asPanel', 'asPanelSprite', 'asTasks', 'asLangRow', 'asClose', 'asReturn', 'asRun', 'asCopy', 'asClear', 'asSkinRow']
    .forEach((id) => { els[id] = new FakeEl('div'); });
  const picks = [];
  const window = {
    XAM: { aiSpriteCore: core, aiSpriteSkinPick: (id) => picks.push(id) },
  };
  const document = {
    readyState: 'complete',
    getElementById: (id) => els[id] || null,
    createElement: (tag) => new FakeEl(tag),
    addEventListener: () => {},
    body: new FakeEl('body'),
  };
  const ctx = { window, document, navigator: {}, chrome: { runtime: {} }, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(sprite, ctx);
  return { els, picks, window };
}
const stubCore = () => {
  const core = {
    TASKS: ['write'], SPRITE_SVG: '<svg data-skin="fox">',
    normalizeTask: (id) => id, cleanInput: (s) => String(s || '').trim(),
    SKINS: ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'].map((id) => ({ id, name: { zh: '名-' + id, en: 'N-' + id, ja: '名-' + id } })),
    DEFAULT_SKIN: 'robot-v2',
    normalizeSkin: (id) => (core.SKINS.some((s) => s.id === id) ? id : 'robot-v2'),
    setSkin: (id) => { core.SPRITE_SVG = '<svg data-skin="' + id + '">'; },
    skinSvg: (id, variant) => '<svg data-preview="' + id + ':' + variant + '">',
  };
  return core;
};

test('options 选择器：五卡顺序/预览/点选写键回调/本页即时换肤，合成 click 不触发', () => {
  const { els, picks, window } = spriteHarness(stubCore());
  const cards = els.asSkinRow.children;
  assert.strictEqual(cards.length, 7, '五张卡+自定义槽+图层规范说明（轨D）');
  assert.deepStrictEqual(cards.slice(0, 5).map((c) => c.dataset.skin), ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv']);
  assert.ok(cards[5].className.includes('as-skin-custom'), '自定义槽排五款之后');
  assert.ok(cards[4].children[0].innerHTML.includes('data-preview="retro-tv:main"'), '预览 skinSvg(id,main)');
  assert.strictEqual(cards[1].attrs['aria-pressed'], 'true', '默认 robot-v2 选中');
  window.XAM.aiSpriteSkinUI.render('crown-ghost'); // fill 回填存量
  assert.ok(els.asLaunch.innerHTML.includes('data-skin="crown-ghost"'), '回填即换本页精灵');
  assert.strictEqual(els.asSkinRow.children[2].attrs['aria-pressed'], 'true');
  els.asSkinRow.children[3].click(false); // 合成 click
  assert.deepStrictEqual(picks, [], '合成 click 不落盘');
  els.asSkinRow.children[3].click(true);
  assert.deepStrictEqual(picks, ['lucky-cat'], '点选回调带皮肤 id');
  assert.ok(els.asLaunch.innerHTML.includes('data-skin="lucky-cat"'), '点选即时刷新本页精灵');
  assert.ok(els.asPanelSprite.innerHTML.includes('data-skin="lucky-cat"'));
  assert.strictEqual(window.XAM.aiSpriteSkinUI.current(), 'lucky-cat');
});

test('options 选择器（core 无皮肤 API）：五卡占位不崩，点选仍回调', () => {
  const core = stubCore();
  delete core.SKINS; delete core.setSkin; delete core.skinSvg; delete core.normalizeSkin;
  const { els, picks } = spriteHarness(core);
  const cards = els.asSkinRow.children;
  assert.strictEqual(cards.length, 7, '五卡+自定义槽+说明（轨D）');
  assert.strictEqual(cards[4].dataset.skin, 'retro-tv');
  assert.ok(cards[4].children[0].innerHTML.includes('✦'), '无素材占位');
  assert.strictEqual(cards[4].children[1].textContent, '复古小电视', '本地三语名兜底');
  cards[1].click(true);
  assert.deepStrictEqual(picks, ['robot-v2']);
});

test('options 写入通道：aiSpriteSkinPick 走 SET.saveSettings 同键，fill 回填，html 容器在', () => {
  assert.ok(options.includes('window.XAM.aiSpriteSkinPick = (id) => { SET.saveSettings({ aiSpriteSkin: id }, savedFlash); };'));
  assert.ok(options.includes('window.XAM.aiSpriteSkinUI.render(s.aiSpriteSkin, s.aiSpriteCustomSvg'), 'fill 回填含自定义图（轨D）');
  assert.ok(optionsHtml.includes('id="asSkinRow"'));
  assert.ok(optionsHtml.includes('<b>小推形象</b>'));
  const en = JSON.parse(src('i18n-en.json')), ja = JSON.parse(src('i18n-ja.json'));
  assert.ok(en['小推形象'] && ja['小推形象'], 'i18n 标题键');
});

test('CSS：皮肤素材尺寸约束在，hs-/cp-m- 动画钩子保留', () => {
  assert.ok(frontCss.includes('.xf-peek-sprite svg,.xf-mascot-cloud svg,.xf-engine-row svg,.xf-style-face svg,.hs-broom-flip svg{max-width:100%;max-height:100%}'));
  assert.ok(frontCss.includes('.cp-m-body{') && frontCss.includes('.hs-flight-actor{'), '动画钩子未删');
  assert.ok(frontCss.includes('.xf-mascot{position:absolute;top:-44px;right:40px;width:66px;height:60px'), '精灵尺寸不变');
});

test('表达重组等价：风格卡脸表/底栏标签表/pending 文案表口径不变', () => {
  assert.ok(front.includes("const FACE_KIND = { sharp: 'viral', concise: 'mini', question: 'sprout', story: 'surging', witty: 'viral', warm: 'sprout', engage: 'mini', value: 'surging', thanks: 'sprout', connect: 'mini' };"));
  assert.ok(front.includes("const FILL_LB = { reply: '填入回复', quote: '一键填入', post: '填入到 X' };"));
  assert.ok(front.includes("const PUB_LB = { reply: '一键回复', quote: '一键发布 X', post: '一键 X 发布' };"));
  // markParamsChanged 真执行四档
  const bar = { hidden: true }, txt = { textContent: '' };
  const ctx = {
    $: (id) => (id === 'xfPending' ? bar : txt),
    L3: (zh) => zh, t: (s) => s, syncFoot: () => {}, activeTask: 'write', paramsChanged: false,
  };
  vm.createContext(ctx);
  const fn = front.slice(front.indexOf('function markParamsChanged'), front.indexOf('function clearParamsChanged'));
  vm.runInContext(fn + '\nthis.__m = markParamsChanged;', ctx);
  ctx.__m('阿南', 'voice'); assert.strictEqual(txt.textContent, '已切到「阿南」，点击用新风格重写');
  ctx.__m('', 'topic'); assert.strictEqual(txt.textContent, '创作选题已更新，点击重新生成');
  ctx.__m('', 'idea'); assert.strictEqual(txt.textContent, '创作思路已更新，点击重新生成');
  ctx.__m('干货清单', 'style'); assert.strictEqual(txt.textContent, '已选「干货清单」，点击重新生成');
  assert.strictEqual(bar.hidden, false);
});

test('不回退：合成事件守卫/passive+rAF 滚动/绝不自动发送文案仍在', () => {
  assert.ok((front.match(/isTrusted === false/g) || []).length >= 20, '合成守卫保留');
  assert.ok(front.includes("{ capture: true, passive: true }"), '滚动 passive');
  assert.ok(front.includes('requestAnimationFrame'), 'rAF 合并');
  assert.ok(sprite.includes('不会自动发送') || sprite.includes('不自动发送'), '不自动发送口径');
});

console.log('\nbatch16c: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
