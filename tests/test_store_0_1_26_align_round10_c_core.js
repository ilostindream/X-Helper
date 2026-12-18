/* 商店版 0.1.26 第十轮 C 区：core 逻辑扫遗漏。
* 出处：core/copilot.js:905-955 parseDraftResponse、25-28/3014-3040/
* 3103-3139/3143-3180 formula、3188-3280 素材链接/配图；
* core/radar-trend.js:14-31 hasNewTopic + core/radar.js:808-827 tokenizeText。 */
'use strict';
const assert = require('assert');
const SC = require('../src/ai-sprite-core.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
const WC = require('../src/workbench-core.js');
const DP = require('../src/draft-photo-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok - ' + name);};

// copilot.js:924-955 plain ANGLE 段
t('plain ANGLE 多段拆多稿带角度', () => {
const r = SC.parseCopilotDrafts(
'WHY: 切入点好\nANGLE: 反常识\n第一条正文内容啊\nANGLE: 清单\n第二条正文内容啊', 3);
assert.strictEqual(r.reason, '切入点好');
assert.deepStrictEqual(r.drafts, ['第一条正文内容啊', '第二条正文内容啊']);
assert.deepStrictEqual(r.angles, ['反常识', '清单']);
});
t('plain 与 fenced 共存、末标签留给围栏', () => {
const r = SC.parseCopilotDrafts(
'ANGLE: 甲\nplain正文一啊啊\nANGLE: 乙\n```text\n围栏正文二啊啊\n```', 3);
assert.deepStrictEqual(r.drafts, ['plain正文一啊啊', '围栏正文二啊啊']);
assert.deepStrictEqual(r.angles, ['甲', '乙']);
});
t('无标记正文里的 ANGLE 标题不拆、WHY 只认首行', () => {
const r = SC.parseCopilotDrafts('正文开头一段啊\nANGLE: 这是正文标题\n继续正文内容啊', 3);
assert.strictEqual(r.drafts.length, 1);
assert.ok(r.drafts[0].includes('ANGLE: 这是正文标题'));
const r2 = SC.parseCopilotDrafts('第一行正文内容啊\nWHY: 不是理由\n第二行正文内容啊', 3);
assert.strictEqual(r2.reason, '');
assert.strictEqual(r2.drafts.length, 1);
});
t('编号清单仍一篇、--- 回退仍拆', () => {
assert.deepStrictEqual(SC.splitDrafts('1. 第一条\n2. 第二条\n3. 第三条', 3),
['1. 第一条\n2. 第二条\n3. 第三条']);
assert.deepStrictEqual(SC.splitDrafts('甲\n---\n乙\n---\n丙', 3), ['甲', '乙', '丙']);
});

// copilot.js:3018-3040 shouldRefreshTopFormula
t('formula 版本不符/无 topics 归 upgrade、旧条目无 v 不刷环', () => {
const now = Date.now();
const base = { bullets: ['a'], topics: ['t'], at: now, topSig: '1'};
assert.strictEqual(BC.FORMULA_VERSION, 2);
assert.deepStrictEqual(
BC.shouldRefreshFormula({ topCount: 5, entry: {...base, v: 1}, topSig: '1', now}),
{ refresh: true, reason: 'upgrade'});
assert.deepStrictEqual(
BC.shouldRefreshFormula({ topCount: 5, entry: { bullets: ['a'], at: now}, now}),
{ refresh: true, reason: 'upgrade'});
assert.deepStrictEqual(
BC.shouldRefreshFormula({ topCount: 5, entry: base, topSig: '1', now}),
{ refresh: false, reason: 'fresh'});
assert.deepStrictEqual(
BC.shouldRefreshFormula({ topCount: 5, entry: { bullets: ['a'], topics: ['t'], v: 2, updatedAt: now}, topSig: '', now}),
{ refresh: false, reason: 'fresh'});
assert.strictEqual(BC.topSignature([{ id: ' 1 '}, { id: ''}, { id: '2'}]), '1,2');
});

// copilot.js:3103-3139 buildTopFormulaPrompt 指导行
t('formula prompt 指导行与选题字数', () => {
const zh = BC.buildFormulaPrompt(
[{ views: 1000, likes: 10, text: '样本', createdAt: Date.now()}], 30, 'zh', {});
assert.ok(zh.system.includes('公式看真实标题/开头钩子'), zh.system);
assert.ok(zh.system.includes('禁止使用“——”和“不是……而是……”句式'), zh.system);
assert.ok(zh.user.includes('') && zh.user.includes(''), zh.user);
const en = BC.buildFormulaPrompt(
[{ views: 1000, likes: 10, text: 'body', createdAt: Date.now()}], 7, 'en',
{ sortBy: 'engagementRate'});
assert.ok(en.system.includes('Focus on concrete copy hooks'), en.system);
assert.ok(en.system.includes('28-75 chars'), en.system);
assert.ok(en.system.includes('sorted by engagement rate'), en.system);
});

// copilot.js:3143-3180 parseTopFormulaResponse
t('parseFormula 无表头收 bullets、选题表头词表', () => {
const r = BC.parseFormula('- 开头/选题：数字截停注意力\n- 结构/表达：清单促收藏啊\n近期可写选题：\n- 选题一具体\n- 选题二具体');
assert.strictEqual(r.bullets.length, 2, JSON.stringify(r));
assert.strictEqual(r.topics.length, 2, JSON.stringify(r));
const en = BC.parseFormula('[FORMULA]\n- Hook: stop the scroll\nNext topic ideas\n- Concrete topic one\n- Concrete topic two');
assert.strictEqual(en.topics.length, 2, JSON.stringify(en));
const out = BC.parseFormula('输出\n- 开头/选题：数字截停注意力');
assert.strictEqual(out.bullets.length, 1, JSON.stringify(out));
});

// radar-trend.js hasNewTopic + radar.js tokenizeText
t('tokenizeNgrams 英文整词/中文 gram/停用词', () => {
const toks = WC.tokenizeNgrams('The quantum-computing 量子计算突破');
assert.ok(toks.has('quantum-computing'));
assert.ok(!toks.has('the'));
assert.ok(toks.has('量子计') && toks.has('量子'));
assert.ok(!WC.tokenizeNgrams('这个我们').has('这个'));
});
t('trend 新话题走 ngram：三作者共用三字 gram 触发', () => {
const now = Date.now();
const old = Array.from({ length: 8}, (_, i) => ({
id: 'o' + i, views: 1000, likes: 1, authorHandle: 'old' + i,
text: '日常记录第' + i + '篇随手写写',
}));
const snap = WC.trendSnapshot(old);
const added = ['alice', 'bob', 'carol'].map((h, i) => ({
id: 'n' + i, views: 900, likes: 1, authorHandle: h,
text: '量子计算又有新突破值得聊聊',
}));
// age 20 分钟：normal/minor 均不触发，只有 topic 能触发
assert.strictEqual(
WC.trendShouldReread(snap, old.concat(added), now - 20 * 60000, now, false), true);
// 只共用双字词（gram 长度<3 且非英文）不触发
const added2 = ['alice', 'bob', 'carol'].map((h, i) => ({
id: 'm' + i, views: 900, likes: 1, authorHandle: h, text: '猫咪 猫咪',
}));
assert.strictEqual(
WC.trendShouldReread(snap, old.concat(added2), now - 20 * 60000, now, false), false);
// 既有帖已含该 gram 时不算新话题
const oldKnown = old.map((x, i) => i === 0? {...x, text: '量子计算又有新突破值得聊聊'}: x);
assert.strictEqual(
WC.trendShouldReread(snap, oldKnown.concat(added), now - 20 * 60000, now, false), false);
});

// copilot.js:3188-3280 素材链接/配图
t('parseMaterialLinks 去重截140最多3条', () => {
const links = DP.parseMaterialLinks([
'- https://x.com/alice/status/123456789 | 摘要一',
'[链接](https://x.com/bob/status/987654321) | ' + '长'.repeat(200),
'https://x.com/alice/status/123456789/photo/1 | 摘要一更新',
'https://x.com/carol/status/555555555 | 摘要三',
'https://x.com/dave/status/666666666 | 摘要四不收',
'https://x.com/eve/status/123 | id太短不收',
].join('\n'));
assert.strictEqual(links.length, 3);
assert.strictEqual(links[0].summary, '摘要一更新');
assert.strictEqual(links[1].summary.length, 140);
});
t('materialPhotos 作者须与链接一致', () => {
const graph = new Map([['123456789', { authorHandle: 'Alice', photos: [{ url: 'p'}]}]]);
assert.strictEqual(DP.materialPhotos({ url: 'https://x.com/alice/status/123456789'}, graph).length, 1);
assert.deepStrictEqual(DP.materialPhotos({ url: 'https://x.com/bob/status/123456789'}, graph), []);
assert.deepStrictEqual(DP.materialPhotos({ url: 'bad'}, graph), []);
});
t('imageOptions 额度耗尽/封锁 limited、picturePrompt 截断', () => {
const now = Date.now();
assert.deepStrictEqual(DP.imageOptions({}, { remainingPct: 0, resetAtMs: now + 1000}, 0, now),
{ grok: true, limited: true, cloud: false});
assert.deepStrictEqual(
DP.imageOptions({ aiProvider: 'openai-compatible'}, { remainingPct: 0}, now + 1000, now),
{ grok: false, limited: false, cloud: false});
assert.strictEqual(
DP.imageOptions({}, { remainingPct: 50}, 0, now, (s, g, l) => g &&!l).cloud, true);
const p = DP.picturePrompt('文'.repeat(3000),
[{ selected: true, summary: '素材摘要'}, { selected: false, summary: '不收'}]);
assert.ok(p.startsWith('Create one original square editorial illustration'));
assert.ok(p.includes('素材摘要') &&!p.includes('不收'));
assert.ok(p.length <= 3600 + 200, String(p.length));
});

console.log('\nround10_c_core: ' + n + ' passed');
