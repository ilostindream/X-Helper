'use strict';
/* 第五轮 E 区：studio 轻量架构（分身选择器悬浮/文章自动保存提案/技能装配模型/学习信号模型）
 * 对照商店版 0.1.26 core/studio.js、core/writing-pack.js、content/studio-view.js、content/studio-actions.js。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const C = require('../src/workbench-core.js');
const now = Date.now();

// 学习信号：typed 去重/置顶语义、paused 除 less 不记、forget、less 30 天隐藏
let lib = C.normalizeLibrary(null);
lib = C.recordSignal(lib, { id: '1', type: 'save', text: 'AI 工具教程' }, now - 1000).lib;
lib = C.recordSignal(lib, { id: '1', type: 'save', text: 'AI 工具实操' }, now).lib;
assert.strictEqual(lib.signals.filter(x => x.id === '1' && x.kind === 'save').length, 1);
assert.strictEqual(lib.signals[0].text, 'AI 工具实操');
const paused = C.normalizeLibrary({ paused: true });
assert.strictEqual(C.recordSignal(paused, { id: '2', type: 'save', text: 'x' }, now).ok, false);
assert.strictEqual(C.recordSignal(paused, { id: '2', type: 'less', text: '足球' }, now).ok, true);
lib = C.dismissHotPost(lib, '99', '足球比赛').lib;
assert.ok(!C.studioRank([{ id: '99', text: '足球比赛' }, { id: '3', text: 'AI 工具' }], lib, [], now).some(x => x.id === '99'));
lib = C.undismissHotPost(lib, '99').lib;
assert.ok(C.studioRank([{ id: '99', text: '足球比赛' }], lib, [], now).length === 1);
assert.strictEqual(C.forgetSignal(lib, '1', 'save').changed, true);
// libraryAdd 发 typed 信号；重置后旧条目不重建学习
let lib2 = C.libraryAdd(C.normalizeLibrary(null), 'topic', { id: 'hot-7', title: '量子计算突破', text: '量子计算突破' }, now).lib;
assert.ok(lib2.signals.some(x => x.kind === 'save' && x.id === 'hot-7'));
assert.strictEqual(C.studioRank([{ id: 'a', text: '量子计算' }], lib2, [], now)[0].why, 'learn');
lib2 = C.resetLearning(lib2, now + 1).lib;
assert.strictEqual(lib2.signals.length, 0);
assert.strictEqual(C.studioRank([{ id: 'a', text: '量子计算' }], lib2, [], now + 2)[0].why, 'hot');
// interests/learned/context
let lib3 = C.recordSignal(C.normalizeLibrary(null), { id: '1', type: 'publish', text: 'AI 工具 AI 工具' }, now).lib;
assert.ok(C.studioInterests(lib3, now).length >= 1);
assert.strictEqual(C.studioContext(lib3, 'reply', [], now), '');
assert.ok(C.studioContext(lib3, 'post', [], now).includes('Interests'));
assert.strictEqual(C.learnedLength([{ text: 'abc' }, { text: 'abcde' }, { text: 'a' }]).length, 3);

// 技能装配模型：pack 元数据/勾选原文<=5/停用不卸载/effective 剔除
const parsed = C.parseSkillText('---\nname: 教程包\ndescription: 推文写作教程\n---\n- 开头直接点明读者关系\n- 每段最多 2 句，全文不超过 300 字\n引用帖也适用，写长文章时用小标题');
assert.ok(parsed.ok && parsed.candidates.length >= 1);
let lib4 = C.skillPackInstall(C.normalizeLibrary({ skills: ['story'] }), parsed, parsed.candidates.concat(['x1','x2','x3','x4','x5','x6']), now).lib;
assert.strictEqual(lib4.skillPack.name, '教程包');
assert.ok(lib4.skillPack.selected.length <= 5);
assert.ok(lib4.skills.includes('story'));
assert.ok(C.effectiveSkillRules(lib4).join('\n').includes('Creator-approved style references'));
lib4 = C.skillPackSetDisabled(lib4, true).lib;
assert.ok(lib4.skillPack && lib4.skills.length > 1, '停用不卸载');
assert.ok(!C.effectiveSkills(lib4).some(x => lib4.skillPack.rules.includes(x)));
assert.ok(C.effectiveSkills(lib4).includes('story'), '手动技能不受包停用影响');

// 文章自动保存/提案：同 id upsert、满 40 拒、提案不覆盖
let lib5 = C.articleDraftUpsert(C.normalizeLibrary(null), { id: 'article-1', topic: '选题', text: '初稿' }, now).lib;
lib5 = C.articleDraftUpsert(lib5, { id: 'article-1', topic: '选题2', text: '改稿' }, now + 1).lib;
assert.strictEqual(lib5.draft.filter(x => x.id === 'article-1').length, 1);
assert.strictEqual(lib5.draft[0].text, '改稿');
assert.strictEqual(lib5.draft[0].mode, 'article');
assert.deepStrictEqual(C.articleProposal('原稿', '新版'), { body: '原稿', proposal: '新版' });
assert.deepStrictEqual(C.articleProposal('', '新版'), { body: '新版', proposal: '' });
const full = C.normalizeLibrary({ draft: Array.from({ length: 40 }, (_, i) => ({ id: 'a' + i, title: 't', text: 'x', mode: 'article', at: now })) });
assert.strictEqual(C.articleDraftUpsert(full, { id: 'new', topic: 't', text: 'x' }, now).ok, false);

// 分身选择器模型：两组/选中/草稿数/停用标
const picker = C.voicePickerModel(lib4, [{ handle: 'Foo', name: 'Foo' }], { mode: 'benchmark', handle: 'foo' }, '');
assert.strictEqual(picker.current.handle, 'Foo');
assert.strictEqual(picker.mine[0].off, true);
assert.ok(picker.creators[0].detail.includes('@Foo'));
const picker2 = C.voicePickerModel(C.normalizeLibrary({ personas: [{ name: '测评达人', look: 'bolt-amber', profile: {} }] }), [], { mode: 'self' }, '测评达人');
assert.strictEqual(picker2.current.name, '测评达人');

// UI 接线
const wb = read('src/workbench.js'), css = read('src/workbench.css');
for (const needle of ['studio-picker', 'xwb-voice-menu', 'voicePickerTimer', '}, 100);', 'closeDelay: 260',
  'queueArticleSave', '}, 400);', 'article-apply', 'article-discard', '采用此版', '保留原稿',
  'skill-line', 'skill-pack-disable', 'learn-forget', 'C.voicePickerModel', 'C.effectiveSkillRules', 'C.articleDraftUpsert']) {
  assert.ok(wb.includes(needle), 'workbench 接线: ' + needle);
}
assert.ok(css.includes('.xwb-voice-menu') && css.includes('max-height:340px'));
assert.ok(!wb.includes('<select id="xwbStudioVoice"'), '原生 select 已换悬浮选择器');
console.log('round5 E studio ok');
