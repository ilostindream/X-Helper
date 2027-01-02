'use strict';
// 商店版 hero 精灵心情系统移植回归（B批）：心情清单/触发/揉脸/姿态资产内嵌
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/ai-sprite-core.js');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('心情清单与随机轮动排除当前（原版 HERO_MOODS/pickNextHeroMood）', () => {
  assert.deepStrictEqual(C.HERO_MOODS, ['idle', 'look', 'wave', 'doodle', 'wink']);
  for (const m of C.HERO_MOODS) assert.notStrictEqual(C.pickNextHeroMood(m, () => 0), m);
  assert.strictEqual(C.pickNextHeroMood('idle', () => 0), 'look');
});
ok('想法气泡文案 zh/en 原版顺序', () => {
  assert.deepStrictEqual(C.getHeroSpiritThoughts('zh'),
    ['主人，写一篇吗？', '有灵感？点我写~', '今天发一条？✨', '点我出 3 版草稿', '把热帖写成一条？']);
  assert.strictEqual(C.getHeroSpiritThoughts('en')[0], 'Draft a post?');
});
ok('揉脸文案四类三条且不连复', () => {
  for (const k of ['pout', 'stretch', 'dizzy', 'pat']) {
    assert.strictEqual(C.HERO_SPIRIT_KNEAD_THOUGHTS.zh[k].length, 3);
    assert.strictEqual(C.HERO_SPIRIT_KNEAD_THOUGHTS.en[k].length, 3);
    const first = C.HERO_SPIRIT_KNEAD_THOUGHTS.zh[k][0];
    assert.notStrictEqual(C.pickHeroSpiritKneadThought(k, 'zh', first, () => 0), first);
  }
});
ok('HERO_SPIRIT_SVG 原版部件齐全（fox 皮肤）', () => {
  C.setSkin('fox');
  for (const k of ['hs-svg', 'hs-body', 'hs-eyes-squish', 'hs-eyes-dizzy', 'hs-eyes-wide',
    'hs-eyes-happy', 'hs-mouth-pout', 'hs-mouth-o', 'hs-sweat', 'hs-hearts', 'hs-lobe-l', 'hs-quill'])
    assert.ok(C.HERO_SPIRIT_SVG.includes(k), k);
  assert.ok(C.HERO_SPIRIT_SVG.includes('viewBox="0 0 96 86"'));
  C.setSkin(C.DEFAULT_SKIN);
});
ok('姿态资产内嵌 data URI 且帧结构原版', () => {
  for (const d of [C.LOADING_SPIRITS_DATA, C.INSIGHT_POSES_DATA, C.DRAFT_SPIRITS_DATA])
    assert.ok(d.startsWith('data:image/webp;base64,'), 'data uri');
  assert.ok(C.loadingSpirit('writer').includes('work-spirit ws-writer'));
  assert.ok(C.loadingSpirit('scholar', 'insight').includes('ws-scholar ws-insight'));
  assert.ok(C.draftSpirit().includes('cp-spirit'));
});
ok('workbench 接线：心情轮动/气泡交替/揉脸阈值/点击抑制', () => {
  const wb = read('src/workbench.js');
  for (const k of ['scheduleHeroMoodTick', '4200 + Math.floor(Math.random() * 1800)',
    "bubbleState.idx % 2 === 0 ? 'wave' : 'doodle'", 'bubbleState.hideAt = now + 5200',
    '17000 + Math.floor(Math.random() * 7000)', 'heroSuppressClickUntil = Date.now() + 340',
    'Math.abs(accumAngle) >= 130', 'force > 0.62', "['pointerdown', onHeroPointerDown]",
    'data-mood=', 'hero-spirit-figure', 'hero-spirit-perch', 'Sprite.HERO_SPIRIT_SVG',
    "Sprite.loadingSpirit('scholar', 'insight')", "Sprite.loadingSpirit('scout', 'insight')",
    'Sprite.draftSpirit()'])
    assert.ok(wb.includes(k), k);
});
ok('CSS 心情/揉脸/work-spirit 数值（E类第二批自有化）', () => {
  const css = read('src/workbench.css');
  for (const k of ['animation: hs-float 3.4s ease-in-out infinite',
    '.xwb-sprite-inline[data-mood="knead-dizzy"] .hs-eyes-dizzy',
    '.xwb-sprite-inline[data-mood="wave"] .hs-arm-l { animation: hs-wave-hi .62s',
    '.xwb-sprite-inline[data-mood="doodle"] .hs-arm-r-wrap { animation: hs-doodle .72s',
    '.xwb-sprite-inline[data-mood="wink"] .hs-wink-r',
    'var(--hs-tx, 0px)', '.ws-writer .ws-frame{animation:ws-write 1.5s',
    '.work-spirit.ws-insight .ws-frame img{width:400%}',
    '.xwb-studio-scholar .cp-spirit{width:60px;height:60px}'])
    assert.ok(css.includes(k), k);
  const t = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.strictEqual((t.match(/\}/g) || []).length - (t.match(/\{/g) || []).length, 0, 'brace balanced (round17 css cleanup)');
});
console.log(n + ' passed');
