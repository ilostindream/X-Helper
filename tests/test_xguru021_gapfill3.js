/* XGuru v0.1.21 三轮深度排查补齐回归（干净室自写） */
'use strict';
const fs = require('fs');
const assert = require('assert');
const C = require('../src/workbench-core.js');

// Skill ZIP 条目解析：取 SKILL.md+同前缀 refs；脚本条目一律拒（第五轮C区
// 对齐商店版 writing-pack unzip：只收 .md/.txt，不再忽略脚本）
const zip = C.parseSkillZipEntries([
{ name: 'pack/SKILL.md', text: '# 我的技能\n- 先给结论\n- 每段一件事\n最多 280 字'},
{ name: 'pack/refs.md', text: '- 开头直接点明读者关系'}
]);
assert.strictEqual(zip.ok, true);
assert.deepStrictEqual(zip.rules, ['conclusion', 'hook', '最多 280 字']); // refs 参与方法键（原版 inspect refs）
assert.strictEqual(zip.ignoredScripts, 0);
assert.strictEqual(C.parseSkillZipEntries([
{ name: 'pack/SKILL.md', text: '# 我的技能\n- 先给结论'},
{ name: 'pack/run.js', text: 'eval(1)'}
]).ok, false, '脚本条目拒绝');
assert.strictEqual(C.parseSkillZipEntries([{ name: 'a.png', text: ''}]).ok, false);

// 对比试写提示与解析
const cp = C.buildCompareTrialPrompt('选题X', { lang: 'zh', skills: ['hook'], profile: { audience: '新手'}, media: { hasImage: true}});
assert.ok(cp.includes('选题X') && cp.includes('\u3010A\u3011') && cp.includes('附带媒体'));
assert.deepStrictEqual(C.parseCompareTrial('\u3010A\u3011甲版\n\u3010B\u3011乙版'), { a: '甲版', b: '乙版'});

// 关联已发布帖：成功、重复拒绝、坏链接拒绝
let lib = C.libraryAdd(null, 'draft', { id: 'd1', title: '草稿', text: '正文'}, 1000).lib;
let linked = C.linkPublished(lib, 'draft', 'd1', 'https://x.com/me/status/1234567890');
assert.strictEqual(linked.ok, true);
assert.strictEqual(linked.lib.work[0].linkedId, '1234567890');
assert.strictEqual(C.linkPublished(linked.lib, 'draft', 'd1', 'https://x.com/me/status/1234567890').error, 'already-linked');
assert.strictEqual(C.linkPublished(lib, 'draft', 'd1', 'https://example.com').ok, false);

// 命名分身 + 学习记录重置（保留设定）
let per = C.saveNamedPersona(linked.lib, '毒舌版', 'bolt-amber', { audience: '老手', tone: '直接', method: ''});
assert.strictEqual(per.ok, true);
assert.strictEqual(per.lib.personas[0].look, 'bolt-amber');
const reset = C.resetLearning(per.lib);
assert.strictEqual(reset.lib.signals.length, 0);
assert.strictEqual(reset.lib.personas.length, 1);

// AI 对照洞察选对与提示
const pair = C.pickContrastPair([
{ id: '1', text: '高涨粉帖', views: 10000, likes: 500, followersGained: 80},
{ id: '2', text: '相近曝光低涨粉', views: 10500, likes: 100, followersGained: 5},
{ id: '3', text: '远曝光', views: 90000, likes: 900, followersGained: 10}
]);
assert.strictEqual(pair.hi.id, '1');
assert.strictEqual(pair.lo.id, '2');
assert.ok(C.buildContrastPrompt(pair, 'zh').includes('不编造'));

// 媒体上下文 + 采纳曝光回流
assert.ok(C.mediaContextText({ hasVideo: true}, 'zh').includes('视频'));
assert.strictEqual(C.mediaContextText({}, 'zh'), '');
let adopt = C.recordAdoption(reset.lib, { text: '采纳稿正文', voiceHandle: 'someone', linkedUrl: 'https://x.com/me/status/1234567890'}, 2000);
assert.strictEqual(adopt.ok, true);
const stats = C.adoptionStats(adopt.lib, [
{ id: '1234567890', text: '采纳稿正文', views: 20000},
{ id: '9', text: '其他', views: 10000}
]);
assert.strictEqual(stats.linked, 1);
assert.strictEqual(stats.avgViews, 20000);

// 对标轮转冷却
const now = 100000000;
const rot = C.benchRotation([{ handle: 'a', updatedAt: now - 7 * 3600000}, { handle: 'b', updatedAt: now - 3600000}, { handle: 'c'}], now);
assert.deepStrictEqual(rot.due.map((r) => r.handle).sort(), ['a', 'c']);
assert.strictEqual(rot.cooling[0].handle, 'b');
assert.ok(rot.nextWaitMs > 0);

// UI 接线
const wb = fs.readFileSync('src/workbench.js', 'utf8');
['skill-zip-btn', 'xwbSkillFile', 'unzipTextEntries', 'compare-run', 'contrast-run', 'learn-reset',
'persona-save-named', 'lib-link', 'adopt-record', 'benchRotation', 'mediaContextText'].forEach((s) => assert.ok(wb.includes(s), s));
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.ok(manifest.version >= '1.9.240', manifest.version);
console.log('xguru021 gapfill3 ok');
