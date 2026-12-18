'use strict';
/* 第六轮 B 区：studio per-card 迁移。对照商店版 0.1.26 core/studio.js
 * identities/card/active（self+custom+benchmark 各一张 card，草稿/技能/
 * 学习信号随卡隔离，旧全局设定只迁入 self 卡）。咱们顶层=当前卡投影，
 * cards 存非活跃卡快照，activeCard 记当前卡。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const C = require('../src/workbench-core.js');
const now = Date.now();

// 旧全局库迁移：无 cards/activeCard → 顶层归 self，数据原样，personas 全局保留
let lib = C.normalizeLibrary({
  topic: [{ id: 'hot-1', title: '选题', text: '选题正文', at: now }],
  draft: [{ id: 'd1', title: '草稿', text: 'self 草稿', at: now }],
  work: [{ id: 'w1', title: '作品', text: 'self 作品', at: now }],
  skills: ['guide'], profile: { audience: '新手', tone: '平实', method: '' },
  signals: [{ at: now, kind: 'draft', id: 'd1', text: 'AI 工具教程' }],
  dismissedPosts: ['99'],
  personas: [{ name: '毒舌版', look: 'bolt-amber', profile: { audience: '老手', tone: '直接', method: '先结论' } }],
});
assert.strictEqual(lib.activeCard, 'self');
assert.deepStrictEqual(lib.cards, {});
assert.strictEqual(lib.draft[0].text, 'self 草稿');
assert.strictEqual(lib.personas.length, 1);
assert.deepStrictEqual(lib.dismissedPosts, ['99']);

// 切命名分身：新卡为空（草稿/技能/信号隔离），设定以 personas 注册表为种子
let r = C.switchStudioCard(lib, 'persona:毒舌版', now + 1);
assert.ok(r.ok && r.changed && r.activeCard === 'persona:毒舌版');
lib = r.lib;
assert.strictEqual(lib.draft.length, 0);
assert.strictEqual(lib.topic.length, 0);
assert.deepStrictEqual(lib.skills, []);
assert.strictEqual(lib.signals.length, 0);
assert.strictEqual(lib.profile.tone, '直接');
assert.strictEqual(lib.cards.self.draft[0].text, 'self 草稿'); // self 卡整包存回
assert.deepStrictEqual(lib.dismissedPosts, ['99']); // 热点少看 per-account 不随分身卡变（第七轮 A 区）
assert.strictEqual(lib.personas.length, 1);

// 在毒舌卡写草稿/装技能/记信号/暂停学习，不串回 self
lib = C.libraryAdd(lib, 'draft', { title: 'p', text: '毒舌草稿' }, now + 2).lib;
lib.skills = ['hook'];
lib = C.recordSignal(lib, { id: 's1', type: 'save', text: '股市复盘' }, now + 3).lib;
lib.paused = true;
r = C.switchStudioCard(lib, 'self', now + 4);
lib = r.lib;
assert.strictEqual(lib.draft[0].text, 'self 草稿');
assert.deepStrictEqual(lib.skills, ['guide']);
assert.strictEqual(lib.profile.tone, '平实');
assert.strictEqual(lib.paused, false);
assert.ok(lib.signals.every(x => x.id !== 's1'));
assert.strictEqual(lib.cards['persona:毒舌版'].draft[0].text, '毒舌草稿');
assert.strictEqual(lib.cards['persona:毒舌版'].paused, true);

// 学习隔离：self 卡信号推 learn，毒舌卡（暂停+无此信号）不推
assert.strictEqual(C.studioRank([{ id: 'a', text: 'AI 工具教程' }], lib, [], now)[0].why, 'learn');
const onPersona = C.switchStudioCard(lib, 'persona:毒舌版', now + 5).lib;
assert.notStrictEqual(C.studioRank([{ id: 'a', text: 'AI 工具教程' }], onPersona, [], now)[0].why, 'learn');
assert.deepStrictEqual(C.effectiveSkills(onPersona), ['hook']);
assert.deepStrictEqual(C.effectiveSkills(lib), ['guide']);
// 重置学习只清当前卡
const reset = C.resetLearning(onPersona, now + 6).lib;
assert.strictEqual(reset.signals.length, 0);
assert.ok(reset.cards.self.signals.length >= 1);

// 切对标博主卡：@handle 小写归一，空卡起步，草稿不串 self
r = C.switchStudioCard(lib, '@Foo_Bar', now + 7);
assert.ok(r.ok && r.activeCard === '@foo_bar');
lib = C.libraryAdd(r.lib, 'draft', { title: 'b', text: '对标草稿' }, now + 8).lib;
lib = C.switchStudioCard(lib, 'self', now + 9).lib;
assert.strictEqual(lib.draft.length, 1);
assert.strictEqual(lib.cards['@foo_bar'].draft[0].text, '对标草稿');

// 同卡切换 no-op；非法 id 拒绝且不改当前卡
assert.strictEqual(C.switchStudioCard(lib, 'self', now).changed, false);
const bad = C.switchStudioCard(lib, 'bot-/../x', now);
assert.strictEqual(bad.ok, false);
assert.strictEqual(bad.lib.activeCard, 'self');
assert.strictEqual(C.studioCardId('@bad handle'), null);
assert.strictEqual(C.studioCardId('persona:'), null);

// normalize 清理：非法卡丢弃、与当前卡同 id 快照丢弃（顶层为准）、@ 大写归一
const cleaned = C.normalizeLibrary({ activeCard: 'self', draft: [{ id: 'd', title: 't', text: '顶层', at: now }],
  cards: { self: { draft: [{ id: 'x', title: 't', text: '快照', at: now }] }, 'bad id!': {}, '@UP': { skills: ['hook'] } } });
assert.strictEqual(cleaned.draft[0].text, '顶层');
assert.ok(!cleaned.cards.self && !cleaned.cards['bad id!']);
assert.deepStrictEqual(cleaned.cards['@up'].skills, ['hook']);
assert.strictEqual(C.studioCardView(cleaned, '@up').skills[0], 'hook');
assert.strictEqual(C.studioCardView(cleaned, '@none'), null);

// saveNamedPersona：种子卡/同步设定不冲掉该卡草稿；当前卡同名不另存快照
let lib2 = C.normalizeLibrary({ personas: [{ name: '毒舌版', look: 'bolt-amber', profile: { audience: '', tone: '旧', method: '' } }] });
lib2 = C.switchStudioCard(lib2, 'persona:毒舌版', now).lib;
lib2 = C.libraryAdd(lib2, 'draft', { title: 'p', text: '保留草稿' }, now + 1).lib;
lib2 = C.switchStudioCard(lib2, 'self', now + 2).lib;
lib2 = C.saveNamedPersona(lib2, '毒舌版', 'bolt-amber', { audience: '老手', tone: '更直接', method: '' }).lib;
assert.strictEqual(lib2.cards['persona:毒舌版'].profile.tone, '更直接');
assert.strictEqual(lib2.cards['persona:毒舌版'].draft[0].text, '保留草稿');
lib2 = C.saveNamedPersona(lib2, '新分身', 'star-blue', { audience: '新人', tone: '', method: '' }).lib;
assert.strictEqual(lib2.cards['persona:新分身'].profile.audience, '新人');
assert.strictEqual(lib2.cards['persona:新分身'].draft.length, 0);

// 选择器 per-card：各行草稿数/技能详情/停用标读本卡，不再共用全局
let lib3 = C.normalizeLibrary({
  draft: [{ id: 'd1', title: 't', text: 'self', at: now }, { id: 'd2', title: 't', text: 'self2', at: now }],
  skills: ['guide'],
  personas: [{ name: '毒舌版', look: 'bolt-amber', profile: {} }],
  cards: { 'persona:毒舌版': { draft: [{ id: 'pd', title: 't', text: 'p', at: now }],
    skillPack: { name: '毒舌包', keys: ['hook'], rules: [], selected: [], disabled: true } } },
});
const picker = C.voicePickerModel(lib3, [{ handle: 'Foo', name: 'Foo' }], { mode: 'self' }, '');
assert.strictEqual(picker.mine[0].drafts, 2);
assert.strictEqual(picker.mine[1].drafts, 1);
assert.strictEqual(picker.mine[1].detail, '毒舌包');
assert.strictEqual(picker.mine[1].off, true);
assert.strictEqual(picker.mine[0].off, false);
assert.strictEqual(picker.creators[0].drafts, 0); // 无 @foo 卡=空卡，不再按 voiceHandle 近似

// 写前合并：同卡外部新增保留、本地删除不复活
const snap = { topic: new Set(['hot-1']), draft: new Set(['d1']), work: new Set() };
const local = C.normalizeLibrary({ draft: [] });
const diskSame = { activeCard: 'self', topic: [{ id: 'hot-2', title: '外部选题', text: 'x', at: now }],
  draft: [{ id: 'd1', title: '已删草稿', text: 'x', at: now }, { id: 'd9', title: '外部草稿', text: 'y', at: now }] };
const m1 = C.mergeStudioDisk(local, diskSame, snap);
assert.ok(m1.lib.topic.some(x => x.id === 'hot-2'));
assert.ok(m1.lib.draft.some(x => x.id === 'd9'));
assert.ok(!m1.lib.draft.some(x => x.id === 'd1'));
// 盘上当前卡不同：其顶层条目并入对应卡，不串进本地当前卡；盘上独有卡保留
const diskOther = { activeCard: '@foo', draft: [{ id: 'bd', title: '对标草稿', text: 'z', at: now }],
  cards: { 'persona:新分身': { skills: ['hook'] } } };
const m2 = C.mergeStudioDisk(C.normalizeLibrary({ draft: [{ id: 'd1', title: 't', text: 'self', at: now }] }), diskOther, null);
assert.strictEqual(m2.lib.draft.length, 1);
assert.strictEqual(m2.lib.cards['@foo'].draft[0].id, 'bd');
assert.deepStrictEqual(m2.lib.cards['persona:新分身'].skills, ['hook']);

// UI 接线：切卡入口/合并/加载恢复；applyNamedPersona 不再覆盖全局 profile
const wb = read('src/workbench.js');
for (const needle of ['function switchStudioCardUi', 'C.switchStudioCard', 'C.mergeStudioDisk',
  "switchStudioCardUi('self')", "switchStudioCardUi('persona:' + name)", 'switchStudioCardUi(v)',
  "studioLib.activeCard.indexOf('persona:')"]) {
  assert.ok(wb.includes(needle), 'workbench 接线: ' + needle);
}
assert.ok(!wb.includes('studioLib.profile = Object.assign({}, per.profile)'), '旧覆盖全局设定已移除');
console.log('round6 B studio per-card ok');
