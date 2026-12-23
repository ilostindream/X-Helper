/* v1.9.172：X 前台 AI 小精灵与主动搭话 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const C = require(path.join(ROOT, 'src/ai-sprite-core.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const VER = JSON.parse(read('manifest.json')).version;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

t('版本与文档同步', () => {
  assert.ok(read('README.md').includes('**当前版本 v' + VER + '**'));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + VER + '.zip'));
  assert.ok(read('CHANGELOG.md').includes('## v' + VER));
  assert.ok(read('src/popup.js').includes("'v" + VER + "'"));
});

t('形象使用本地轻量 SVG，扫把只在飞行显示', () => {
  assert.ok(C.SPRITE_SVG.includes('xh-mascot-svg'));
  assert.ok(C.SPRITE_SVG.includes('cp-m-body'));
  const css = read('src/ai-sprite-front.css');
  assert.ok(css.includes('.xf-fly.is-flying .xf-broom{display:block!important}'));
  assert.ok(css.includes('.as-fly.is-flying .xf-broom{display:block!important}'));
});

t('主动语录按上下文切换', () => {
  assert.strictEqual(C.quoteFor('reply'), C.QUOTES[3]);
  assert.strictEqual(C.quoteFor('topics'), C.QUOTES[4]);
  assert.strictEqual(C.quoteFor('polish'), C.QUOTES[2]);
  assert.strictEqual(C.quoteFor('write'), C.QUOTES[0]);
  assert.strictEqual(C.quoteFor('write', 1), C.QUOTES[1]);
});

t('主动搭话有冷却与每日上限', () => {
  const now = new Date(2026, 11, 12, 10, 0, 0).getTime();
  const s = { aiSpriteQuotes: true };
  // 频控对齐原版探头：normal 45 分钟/天 5 次
  assert.strictEqual(C.canQuote({ lastQuoteAt: now - 44 * 60000 }, s, now), false);
  assert.strictEqual(C.canQuote({ lastQuoteAt: now - 46 * 60000 }, s, now), true);
  const capped = { quoteDay: C.dayKey(now), quoteCount: 5, lastQuoteAt: now - 46 * 60000 };
  assert.strictEqual(C.canQuote(capped, s, now), false);
  assert.strictEqual(C.canQuote({}, { aiSpriteQuotes: false }, now), false);
  const next = C.markQuote({ quoteDay: C.dayKey(now), quoteCount: 2 }, s, now);
  assert.strictEqual(next.quoteCount, 3);
  assert.strictEqual(next.lastQuoteAt, now);
});

t('低频档冷却更长', () => {
  const now = Date.now();
  const s = { aiSpritePeekFreq: 'low' };
  assert.strictEqual(C.QUOTE_PROFILES.low.intervalMs > C.QUOTE_PROFILES.normal.intervalMs, true);
  assert.strictEqual(C.canQuote({ lastQuoteAt: now - 30 * 60000 }, s, now), false);
});

t('manifest 注入前台脚本与样式', () => {
  const mf = JSON.parse(read('manifest.json'));
  // 第五轮 B：小精灵三件在 document_end 段，顺序按 start+end 拼接核
  const group = mf.content_scripts.find((g) => g.run_at === 'document_end');
  assert.ok(group, 'document_end 面板组');
  assert.ok(group.js.includes('src/ai-sprite-core.js'));
  assert.ok(group.js.includes('src/ai-sprite-front.js'));
  assert.ok(group.css.includes('src/ai-sprite-front.css'));
  assert.ok(group.js.indexOf('src/ai-sprite-core.js') < group.js.indexOf('src/ai-sprite-front.js'));
});

t('设置页提供前台常驻、主动搭话与频率开关', () => {
  const html = read('src/options.html'), js = read('src/options.js'), settings = read('src/settings.js');
  for (const id of ['asFront', 'asQuotes', 'asPeekFreq']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.ok(js.includes("bindToggle('asFront', 'aiSpriteFront')"));
  assert.ok(js.includes("bindToggle('asQuotes', 'aiSpriteQuotes')"));
  assert.ok(js.includes("bindSelect('asPeekFreq', 'aiSpritePeekFreq')"));
  assert.ok(settings.includes('aiSpriteFront: true'));
  assert.ok(settings.includes("s.aiSpritePeekFreq = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal'"));
});

t('前台精灵伏在面板边缘，待命与施法动画独立', () => {
  const js = read('src/ai-sprite-front.js');
  const css = read('src/ai-sprite-front.css');
  assert.ok(js.includes('xf-mascot') && js.includes('flyBetween'));
  assert.ok(js.includes("root.classList.add('is-casting')"));
  assert.ok(css.includes('@keyframes xf-idle') && css.includes('@keyframes xf-cast-glow'));
  assert.ok(css.includes('.xf-fly.is-flying .xf-broom'));
});

t('本地形象资源和飞行层接线完整', () => {
  assert.strictEqual(C.SPRITE_ASSET, 'src/assets/ai-wizard.svg');
  assert.ok(C.SPRITE_SVG.includes('cp-m-eyes'));
  assert.ok(read('src/ai-sprite.js').includes("className = 'as-fly is-flying'"));
});

t('前台可读取与填回 X 输入框，但不自动发送', () => {
  const js = read('src/ai-sprite-front.js');
  assert.ok(js.includes("type: 'xam_ai'"));
  assert.ok(js.includes('xfRead') && js.includes('xfFill'));
  assert.ok(js.includes("ClipboardEvent('paste'"));
  assert.ok(!js.includes('CreateTweet') && !js.includes('click() // send'));
  assert.ok(js.includes('不会自动发送'));
});

t('频控按冷却与每日上限生效，免打扰优先', () => {
  const now = new Date(2026, 11, 12, 12).getTime();
  const s = { aiSpriteQuotes: true, aiSpritePeekFreq: 'normal' };
  assert.strictEqual(C.canQuote({}, s, now), true);
  assert.strictEqual(C.canQuote({ lastQuoteAt: now - 1000 }, s, now), false);
  assert.strictEqual(C.canQuote({ mutedUntil: now + 1000 }, s, now), false);
  const full = { quoteDay: C.dayKey(now), quoteCount: 6, lastQuoteAt: now - 11 * 60000 };
  assert.strictEqual(C.canQuote(full, s, now), false);
  const next = C.markQuote(full, s, now + 11 * 60000);
  assert.strictEqual(next.quoteCount, 7);
});

t('主动语录与三语词条齐全', () => {
  const core = require('./helpers/i18n.js').virtualSource();
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  for (const k of C.QUOTES.concat(['X 前台常驻', '主动搭话', '搭话频率', '读取输入框', '填入输入框', '只生成草稿，不会自动发送'])) {
    assert.ok(ctx.EN[k] && ctx.EN[k] !== k, 'EN: ' + k);
    assert.ok(ctx.JA[k] && ctx.JA[k] !== k, 'JA: ' + k);
  }
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
