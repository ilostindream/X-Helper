/* 第五轮 B 区：Copilot 蓝V三态与 quote 模式对齐商店版 0.1.26
* 出处：core/copilot.js buildDraftPrompt/resolveAccountBlueVerified/
* countXWeightedChars/prepareDraftBody/describeSourceMedia、
* content/view.js formatDraftCharBadge、content/main.js
* resolveQuotePublishTarget/quoteCurrentPost/showWriteMenu。 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name);};
const C = require('../src/ai-sprite-core.js');
const front = read('src/ai-sprite-front.js');
const content = read('src/content.js');
const workbench = read('src/workbench.js');

const srcQuote = {
text: '外层点评', authorHandle: 'outer', id: '999', url: 'https://x.com/outer/status/999',
quoted: { text: '被引原帖内容', authorHandle: 'orig', id: '111', url: 'https://x.com/orig/status/111'},
};

t('蓝V三态解析 resolveAccountBlueVerified（copilot.js:35）', () => {
assert.strictEqual(C.resolveAccountBlueVerified(null), null);
assert.strictEqual(C.resolveAccountBlueVerified({ isBlueVerified: false, analyticsLocked: false}), false);
assert.strictEqual(C.resolveAccountBlueVerified({ grokQuota: { tier: 'Premium'}}), true);
assert.strictEqual(C.resolveAccountBlueVerified({ grokQuota: { tier: 'free'}}), null);
assert.strictEqual(C.resolveAccountBlueVerified({ ocr: { status: 'enrolled'}}), true);
assert.strictEqual(C.resolveAccountBlueVerified({ daily: { '2026-12-17': {}}}), true);
assert.strictEqual(C.resolveAccountBlueVerified({ analyticsLocked: true}), false);
assert.strictEqual(C.resolveAccountBlueVerified({}), null);
assert.strictEqual(C.getPostCharLimit(true), 25000);
assert.strictEqual(C.getPostCharLimit(false), 280);
assert.strictEqual(C.getPostCharLimit(null), null);
});

t('quote prompt：被引原帖为主体、外层点评仅参考、不附链接（copilot.js:612）', () => {
const p = C.buildStructuredPrompt({ mode: 'quote', lang: 'zh', sourceTweet: srcQuote, isBlueVerified: null});
assert.ok(p.includes('直接引用（Quote）下方'));
assert.ok(p.includes(''));
assert.ok(p.includes('被引原帖内容'));
assert.ok(p.includes(''));
assert.ok(p.includes('不要在正文里附加原帖链接'));
assert.ok(!p.includes('【引用帖（仅作背景'), 'quote 模式不再把被引帖降为背景');
});

t('quoteSelf prompt：引外层帖本身、无外层点评段（copilot.js:449）', () => {
const p = C.buildStructuredPrompt({
mode: 'quote', quoteSelf: true, lang: 'en',
sourceTweet: { text: 'my hot post', authorHandle: 'me', quoted: { text: 'nested', authorHandle: 'x'}},
});
assert.ok(p.includes('[Quoted Original Post (this Quote Post will directly quote this post)]')); // 0.1.38 头行改作者显示名，无显示名不拼 @handle
assert.ok(p.includes('my hot post'));
assert.ok(!p.includes('Outer Feed Quote Commentary'));
});

t('蓝V三态 post prompt：false 硬限 280 / true 放开 25000 / null 不下硬限', () => {
const mk = (blue) => C.buildStructuredPrompt({
mode: 'post', lang: 'zh', topic: '选题', idea: '整理 10 个工具', isBlueVerified: blue,
sourceTweet: { text: '素材', authorHandle: 'bob'},
});
const f = mk(false), tr = mk(true), nu = mk(null);
assert.ok(f.includes('中文短帖候选') && f.includes('硬上限为 280 加权字符') && f.includes('纯中文必须严格控制在 135 字以内'));
assert.ok(f.includes(''));
assert.ok(tr.includes('中文推文候选') && tr.includes('25,000 加权字符') && tr.includes('严禁擅自缩水成前 3 条'));
assert.ok(tr.includes('优先级高于模板默认条数与历史短帖长度'));
assert.ok(!nu.includes('硬上限为 280') &&!nu.includes('已开通 X 蓝V'));
assert.ok(nu.includes('不要擅自缩水成 3 条'));
});

t('蓝V三态 reply prompt limit 行（copilot.js:511/561）', () => {
const mk = (blue) => C.buildStructuredPrompt({
mode: 'reply', lang: 'zh', isBlueVerified: blue,
sourceTweet: { text: '评论', authorHandle: 'bob', isReply: true},
});
assert.ok(mk(false).includes('每条回复必须严格控制在 280 加权字符以内'));
assert.ok(mk(true).includes('评论区回复默认保持精炼自然'));
assert.ok(!mk(null).includes('账号发帖字数'));
});

t('freeWrite idea 三态 guidance（copilot.js:630/762）', () => {
const mk = (blue) => C.buildStructuredPrompt({
mode: 'post', lang: 'en', freeWrite: true, idea: 'Top 10 tools', isBlueVerified: blue, sourceTweet: {},
});
assert.ok(mk(true).includes('list every requested item in full without truncating to 3 items'));
assert.ok(mk(false).includes('strictly within the standard 280 weighted-character limit'));
assert.ok(mk(null).includes('fulfill the full count rather than truncating to 3 items'));
});

t('describeSourceMedia 媒体描述（copilot.js:314，photo 别名适配）', () => {
assert.strictEqual(C.describeSourceMedia({ mediaItems: [{ type: 'video', durationMs: 65000}]}, 'zh'),
'\u3010原帖媒体\u3011附带 1 段 01:05视频');
assert.strictEqual(C.describeSourceMedia({ mediaItems: [{ type: 'gif'}]}, 'en'),
'[Source Media] Includes an animated GIF');
assert.strictEqual(C.describeSourceMedia({ mediaItems: [{ type: 'photo'}, { type: 'image', alt: '图注'}]}, 'zh'),
'\u3010原帖媒体\u3011附带 2 张图片（图片说明：图注）');
assert.strictEqual(C.describeSourceMedia({ text: '纯文本'}, 'zh'), '');
});

t('countXWeightedChars + formatDraftCharBadge 三态（copilot.js:58 / view.js:4887）', () => {
assert.strictEqual(C.countXWeightedChars('hello'), 5);
assert.strictEqual(C.countXWeightedChars('你好'), 4);
assert.strictEqual(C.countXWeightedChars('see https://x.com/a/b now'), 4 + 23 + 4);
const over = C.formatDraftCharBadge('你'.repeat(141), false, 'zh');
assert.strictEqual(over.count, 282); assert.strictEqual(over.cls, ' over'); assert.strictEqual(over.fill, '100%');
assert.ok(over.title.startsWith('已超限 · '));
const warn = C.formatDraftCharBadge('你'.repeat(130), false, 'zh');
assert.strictEqual(warn.cls, ' warn'); // 260 起 warn，仅 false 态
assert.strictEqual(C.formatDraftCharBadge('你'.repeat(130), true, 'zh').cls, '');
const unk = C.formatDraftCharBadge('hi', null, 'en');
assert.strictEqual(unk.limit, null); assert.strictEqual(unk.fill, '0%');
assert.ok(unk.title.includes('limit 280 / 25,000'));
assert.strictEqual(C.formatDraftCharBadge('x', true, 'en').label, '1 char');
});

t('resolveQuotePublishTarget：quote 引被引帖 / quoteSelf 引外层 / 模板兜底（main.js:8638）', () => {
assert.deepStrictEqual(
C.resolveQuotePublishTarget({ mode: 'quote', source: srcQuote}),
{ quoteUrl: 'https://x.com/orig/status/111', quoteTweetId: '111'});
assert.deepStrictEqual(
C.resolveQuotePublishTarget({ mode: 'quote', quoteSelf: true, source: srcQuote}),
{ quoteUrl: 'https://x.com/outer/status/999', quoteTweetId: '999'});
assert.strictEqual(
C.resolveQuotePublishTarget({ mode: 'quote', source: { quoted: { id: '42', authorHandle: 'a'}}}).quoteUrl,
'https://x.com/a/status/42');
assert.strictEqual(
C.resolveQuotePublishTarget({ mode: 'post', templateId: 'quote', source: srcQuote}).quoteUrl,
'https://x.com/outer/status/999');
assert.strictEqual(C.resolveQuotePublishTarget({ mode: 'post', source: srcQuote}).quoteUrl, null);
assert.strictEqual(C.resolveQuotePublishTarget({ mode: 'quote', source: {}}).quoteUrl, null);
});

t('prepareDraftBody checklist 排版不超上限（copilot.js:872）', () => {
const space = (x) => x.replace('\n', '\n\n');
assert.strictEqual(C.prepareDraftBody('a\nb', { templateId: 'checklist', isBlueVerified: false}, space), 'a\n\nb');
const long = '你'.repeat(140) + '\n' + '你'.repeat(5);
assert.strictEqual(C.prepareDraftBody(long, { templateId: 'checklist', isBlueVerified: false}, space), long);
assert.strictEqual(C.prepareDraftBody('a\nb', { templateId: 'checklist', idea: 'x'}, space), 'a\nb');
assert.strictEqual(C.prepareDraftBody('a\nb', { templateId: 'quote'}, space), 'a\nb');
});

t('buildDraftCacheKey quote/quote-self 分开（copilot.js:1267）', () => {
const a = C.buildDraftCacheKey({ mode: 'quote', sourceId: '1'});
const b = C.buildDraftCacheKey({ mode: 'quote', quoteSelf: true, sourceId: '1'});
assert.notStrictEqual(a, b);
assert.ok(a.startsWith('quote|') && b.startsWith('quote-self|'));
});

t('front 接线：mode quote + isBlueVerified + 徽章 + 发布目标', () => {
assert.ok(front.includes("mode: isReply ? 'reply' : (isQuoteMode() ? 'quote' : 'post')"));
assert.ok(front.includes('isBlueVerified: blueState'));
assert.ok(front.includes('C.formatDraftCharBadge(text, blueState, uiLang())'));
assert.ok(front.includes('C.resolveQuotePublishTarget({'));
assert.ok(front.includes("sourceCtx.mode === 'quote'"), 'isQuoteMode 按 mode 判定');
assert.ok(!front.includes("activeStyle === 'question'? sourceCtx.quoteUrl"), '发布不再以模板风格为门');
assert.ok(front.includes('暂未获取到引用原帖链接，请点开原帖或刷新页面后重试'));
assert.ok(front.includes('xam_earnings_sync_v1') && front.includes('xam_grok_quota_v1'), '蓝V数据源');
});

t('入口区分：feed quote 引被引帖、菜单/动作条/radar quoteSelf', () => {
assert.ok(content.includes("mode: 'quote', quoteSelf,"));
assert.ok(content.includes("act === 'feed-quote-self'"));
assert.ok(content.includes('function showWriteMenu(btnEl)'));
assert.ok(/btnEl\.dataset\.xamMode !== 'post'/.test(content));
assert.ok(workbench.includes("mode: 'quote', quoteSelf: true"));
assert.ok(!content.includes("style: 'question', quoteUrl: source.url"), '不再传外层 URL 当引用目标');
});

console.log(n + ' passed');
