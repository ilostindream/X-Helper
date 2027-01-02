'use strict';
/* 第十六批轨A：小推皮肤系统（注册表/变体派生/导出跟随，第十九批轨H 精简至五款、默认 robot-v2）+ 商店版提及清零 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/ai-sprite-core.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

const VARIANTS = ['main', 'mini', 'pro', 'proMini', 'casting', 'proud', 'dizzy',
  'thinking', 'scholar', 'velocity-sprout', 'velocity-rocket', 'velocity-flame'];

ok('五款皮肤注册表完整（id/三语名，默认 robot-v2）', () => {
  assert.deepStrictEqual(C.SKINS.map((s) => s.id),
    ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv']);
  assert.strictEqual(C.SKINS[0].name.zh, '灵笔小狐');
  assert.strictEqual(C.SKINS[2].name.zh, '皇冠幽灵');
  assert.strictEqual(C.SKINS[4].name.zh, '复古小电视');
  for (const s of C.SKINS) {
    assert.ok(s.name.zh && s.name.en && s.name.ja, s.id + ' 三语名');
    assert.deepStrictEqual(Object.keys(s).sort(), ['id', 'name'], s.id + ' 只暴露 id/name');
  }
  assert.strictEqual(C.DEFAULT_SKIN, 'robot-v2');
  assert.strictEqual(C.getSkin(), 'robot-v2');
});

ok('normalizeSkin 非法兜底默认 robot-v2，合法原样', () => {
  for (const bad of ['', null, undefined, 'bogus', 42, {}, 'FOX']) {
    assert.strictEqual(C.normalizeSkin(bad), 'robot-v2', String(bad));
  }
  for (const s of C.SKINS) assert.strictEqual(C.normalizeSkin(s.id), s.id);
  assert.strictEqual(C.setSkin('bogus'), 'robot-v2');
  assert.strictEqual(C.getSkin(), 'robot-v2');
});

ok('每皮肤 × 每 variant 输出非空 SVG', () => {
  for (const s of C.SKINS) {
    for (const v of VARIANTS) {
      const svg = C.skinSvg(s.id, v);
      assert.ok(svg.startsWith('<svg'), s.id + '/' + v);
      assert.ok(svg.includes('</svg>') && svg.length > 400, s.id + '/' + v + ' 非空');
      assert.ok(svg.includes('viewBox="'), s.id + '/' + v + ' viewBox');
      assert.ok(!svg.includes('width="512"'), s.id + '/' + v + ' 不带素材大尺寸');
    }
    // 非法 variant / 非法皮肤安全降级
    assert.strictEqual(C.skinSvg(s.id, 'nope'), C.skinSvg(s.id, 'main'));
  }
  assert.strictEqual(C.skinSvg('bogus', 'main'), C.skinSvg('robot-v2', 'main'));
});

ok('mini 只留头部层：无 torso/shadow/stars，viewBox 已裁', () => {
  for (const s of C.SKINS) {
    const mini = C.skinSvg(s.id, 'mini');
    for (const layer of ['layer-torso', 'layer-shadow', 'layer-stars', 'layer-legs']) {
      assert.ok(!mini.includes('id="' + layer + '"'), s.id + ' mini 无 ' + layer);
    }
    assert.ok(mini.includes('id="layer-head"'), s.id + ' mini 留头部');
    assert.ok(mini.includes('id="eyes-default"'), s.id + ' mini 留表情');
    assert.ok(!mini.includes('viewBox="0 0 120 120"'), s.id + ' mini viewBox 已裁');
  }
  assert.ok(C.skinSvg('crown-ghost', 'mini').includes('id="layer-hat"'), '皇冠幽灵 mini 留皇冠层');
  assert.ok(C.skinSvg('fox', 'mini').includes('id="layer-ears"'), '狐 mini 留耳朵层');
});

ok('变体派生标记：pro 皇冠/scholar 博士帽/casting 星光/表情替换', () => {
  for (const s of C.SKINS) {
    assert.ok(C.skinSvg(s.id, 'pro').includes('xh-pm-crown'), s.id + ' pro 皇冠');
    assert.ok(C.skinSvg(s.id, 'proMini').includes('xh-pm-crown'), s.id + ' proMini 皇冠');
    assert.ok(C.skinSvg(s.id, 'scholar').includes('xh-sm-cap'), s.id + ' scholar 博士帽');
    assert.ok(C.skinSvg(s.id, 'casting').includes('id="layer-stars"'), s.id + ' casting 星光层');
    assert.ok(C.skinSvg(s.id, 'thinking').includes('an-thoughts'), s.id + ' thinking 思考泡');
    assert.notStrictEqual(C.skinSvg(s.id, 'proud'), C.skinSvg(s.id, 'main'), s.id + ' proud 表情不同');
    assert.notStrictEqual(C.skinSvg(s.id, 'dizzy'), C.skinSvg(s.id, 'main'), s.id + ' dizzy 表情不同');
    assert.notStrictEqual(C.skinSvg(s.id, 'casting'), C.skinSvg(s.id, 'main'), s.id + ' casting 表情不同');
  }
});

ok('setSkin 后全部既有导出字段同步切换', () => {
  const FIELDS = ['SPRITE_SVG', 'MASCOT_CLOUD_SVG', 'HERO_SPIRIT_SVG', 'HERO_SPIRIT_BROOM_SVG',
    'MASCOT_MINI_SVG', 'THINKING_MASCOT_SVG', 'SCHOLAR_MASCOT_SVG', 'PRO_MASCOT_SVG',
    'PRO_MASCOT_MINI_SVG', 'GIFT_SPIRIT_SVG'];
  const before = {};
  FIELDS.forEach((f) => { before[f] = C[f]; });
  const feedBefore = C.FEED_SPIRITS.post;
  const perkBefore = C.PERK_MASCOT_SVGS.sync;
  const engineBefore = C.ENGINE_MASCOT_SVGS.grok;
  assert.strictEqual(C.setSkin('crown-ghost'), 'crown-ghost');
  assert.strictEqual(C.getSkin(), 'crown-ghost');
  FIELDS.forEach((f) => {
    assert.ok(C[f].startsWith('<svg'), f + ' 仍是 SVG');
    assert.notStrictEqual(C[f], before[f], f + ' 已切换');
  });
  assert.strictEqual(C.SPRITE_SVG, C.MASCOT_CLOUD_SVG);
  assert.strictEqual(C.MASCOT_CLOUD_SVG, C.skinSvg('crown-ghost', 'main'));
  assert.strictEqual(C.MASCOT_MINI_SVG, C.skinSvg('crown-ghost', 'mini'));
  assert.strictEqual(C.PRO_MASCOT_SVG, C.skinSvg('crown-ghost', 'pro'));
  assert.strictEqual(C.PRO_MASCOT_MINI_SVG, C.skinSvg('crown-ghost', 'proMini'));
  assert.strictEqual(C.THINKING_MASCOT_SVG, C.skinSvg('crown-ghost', 'thinking'));
  assert.strictEqual(C.SCHOLAR_MASCOT_SVG, C.skinSvg('crown-ghost', 'scholar'));
  assert.notStrictEqual(C.FEED_SPIRITS.post, feedBefore, 'FEED 跟随');
  assert.notStrictEqual(C.PERK_MASCOT_SVGS.sync, perkBefore, 'PERK 跟随');
  assert.notStrictEqual(C.ENGINE_MASCOT_SVGS.grok, engineBefore, 'ENGINE 跟随');
  // 函数型形象跟随当前皮肤
  assert.ok(C.loadingSpirit('writer').includes('work-spirit ws-writer'));
  assert.ok(C.draftSpirit().includes('cp-spirit'));
  assert.ok(C.actionSpirit('<circle r="4"/>').startsWith('<svg'));
  const peek = C.renderPeekSpirit('hot', false, '123');
  assert.ok(peek.includes('peek-spirit') && peek.includes('data-peek-kind="hot"'));
  // 切回默认恢复
  assert.strictEqual(C.setSkin('robot-v2'), 'robot-v2');
  FIELDS.forEach((f) => assert.strictEqual(C[f], before[f], f + ' 切回恢复'));
});

ok('velocitySvg 三档分界与改前一致（0/1000/10000）', () => {
  assert.deepStrictEqual(Object.keys(C.VELOCITY_MASCOT_SVGS), ['sprout', 'surging', 'viral']);
  assert.strictEqual(C.velocitySvg(0), C.VELOCITY_MASCOT_SVGS.sprout);
  assert.strictEqual(C.velocitySvg(999), C.VELOCITY_MASCOT_SVGS.sprout);
  assert.strictEqual(C.velocitySvg(1000), C.VELOCITY_MASCOT_SVGS.surging);
  assert.strictEqual(C.velocitySvg(9999), C.VELOCITY_MASCOT_SVGS.surging);
  assert.strictEqual(C.velocitySvg(10000), C.VELOCITY_MASCOT_SVGS.viral);
  assert.strictEqual(C.velocitySvg('x'), C.VELOCITY_MASCOT_SVGS.sprout);
  // 换肤后三档同步且互不相同
  C.setSkin('crown-ghost');
  const tiers = [C.velocitySvg(0), C.velocitySvg(5000), C.velocitySvg(50000)];
  assert.strictEqual(new Set(tiers).size, 3);
  assert.strictEqual(tiers[0], C.skinSvg('crown-ghost', 'velocity-sprout'));
  assert.strictEqual(tiers[2], C.skinSvg('crown-ghost', 'velocity-flame'));
  C.setSkin('robot-v2');
});

ok('既有导出 API 与纯逻辑抽样等价', () => {
  for (const name of ['TASKS', 'SPRITE_SVG', 'HERO_SPIRIT_SVG', 'MASCOT_CLOUD_SVG',
    'MASCOT_MINI_SVG', 'PRO_MASCOT_SVG', 'PRO_MASCOT_MINI_SVG', 'THINKING_MASCOT_SVG',
    'SCHOLAR_MASCOT_SVG', 'VELOCITY_MASCOT_SVGS', 'velocitySvg', 'loadingSpirit',
    'draftSpirit', 'actionSpirit', 'renderPeekSpirit', 'PERK_MASCOT_SVGS',
    'ENGINE_MASCOT_SVGS', 'GIFT_SPIRIT_SVG', 'FEED_SPIRITS', 'PEEK_PROPS', 'TPL_ICONS']) {
    assert.ok(name in C, name + ' 导出保留');
  }
  assert.deepStrictEqual(C.TASKS, ['write', 'polish', 'rewrite', 'translate', 'summarize', 'reply', 'topics']);
  assert.strictEqual(C.normalizeTask('unknown'), 'write');
  assert.deepStrictEqual(Object.keys(C.PERK_MASCOT_SVGS), ['sync', 'wand', 'pack']);
  assert.deepStrictEqual(Object.keys(C.ENGINE_MASCOT_SVGS), ['grok', 'pro', 'custom']);
  assert.deepStrictEqual(Object.keys(C.FEED_SPIRITS), ['post', 'reply', 'quote', 'polish']);
  assert.strictEqual(C.countXWeightedChars('hello 世界'), 10);
  assert.strictEqual(C.formatDraftCharBadge('hi', false, 'zh').label, '2 字');
  assert.strictEqual(C.buildCanonicalStatusUrl('@abc', '123'), 'https://x.com/abc/status/123');
  assert.strictEqual(C.isIncompleteStructuredDraft('WHY: x'), true);
  assert.strictEqual(C.describeDraftParseFailure('').shape, 'empty');
  assert.strictEqual(C.getHeroSpiritThoughts('en')[0], 'Draft a post?');
  assert.strictEqual(C.pickNextHeroMood('idle', () => 0), 'look');
  const p = C.buildPrompt('write', '测试主题', 'zh', null);
  assert.ok(p.system.includes('写作') && p.user.includes('测试主题'));
});

ok('商店版提及清零（53 → 0）', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/ai-sprite-core.js'), 'utf8');
  assert.strictEqual((src.match(/商店版/g) || []).length, 0);
});

console.log(n + ' passed');
