/* 第二十轮 B区 core逻辑：商店版 0.1.26 core 对照修复回归。
* 出处：estimate.js exposureInsights/reachOpportunity（reach 本期过滤）、
* copilot.js buildDraftPrompt guide/replyPerspective、reply-guard.js
* buildBatchReplyPrompt guide('batch')、writing-pack.js inspect excerpt
* 与 articlePrompt guide/voice480、benchmarks.js 导出常量。 */
'use strict';
const assert = require('assert');
global.window = global;
const W = require('../src/workbench-core.js');
const SC = require('../src/ai-sprite-core.js');
const RR = require('../src/reply-review-core.js');
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name);};

t('exposureFindings reach 只报本期日，上周对照查全历史（estimate reachOpportunity）', () => {
// 本期前有一对强反向旧日（11-01 vs 11-08），本期只有弱反向（12-08 vs 12-01）
const daily = [
{ key: '2026-11-01', views: 10000, verified: 5000},
{ key: '2026-11-08', views: 100000, verified: 6000},
{ key: '2026-12-01', views: 10000, verified: 1000},
{ key: '2026-12-08', views: 11000, verified: 1050},
];
const f = W.exposureFindings({ dailyRows: daily, posts: [], fromKey: '2026-12-01', utcTodayKey: '2026-12-09'});
const r = f.find((x) => x.type === 'reach');
assert.ok(r, JSON.stringify(f));
assert.strictEqual(r.key, '2026-12-08');
assert.strictEqual(r.priorKey, '2026-12-01');
// 本期无反向时不回退报旧日极值
const daily2 = [
{ key: '2026-11-01', views: 10000, verified: 5000},
{ key: '2026-11-08', views: 100000, verified: 6000},
{ key: '2026-12-05', views: 10000, verified: 1000},
{ key: '2026-12-06', views: 20000, verified: 2000},
];
const f2 = W.exposureFindings({ dailyRows: daily2, posts: [], fromKey: '2026-12-01', utcTodayKey: '2026-12-09'});
assert.ok(!f2.find((x) => x.type === 'reach'), JSON.stringify(f2));
});

t('buildStructuredPrompt 恒带 readability guide，回复另带回话身份（copilot buildDraftPrompt）', () => {
const post = SC.buildStructuredPrompt({ mode: 'post', lang: 'zh', topic: 'AI工具', idea: '心得'});
assert.ok(post.includes('正文排版'));
assert.ok(post.includes('个人经历'));
assert.ok(!post.includes('回话身份'));
const reply = SC.buildStructuredPrompt({ mode: 'reply', lang: 'zh', sourceTweet: { text: '好帖', authorHandle: 'bob'}});
assert.ok(reply.includes('简短回复自然写成一段'));
assert.ok(reply.includes('用当前账号本人的第一人称'));
assert.ok(reply.includes('说完就停，默认不加行动号召'));
const en = SC.buildStructuredPrompt({ mode: 'quote', lang: 'en', sourceTweet: { text: 'hi', quoted: { text: 'orig', authorHandle: 'a'}}});
assert.ok(en.includes('[Body layout]'));
assert.ok(en.includes('[Personal experience]'));
// guide 位置在 intro 后、素材前（原版顺序）
assert.ok(post.indexOf('正文排版') < post.indexOf('AI工具'));
});

t('批量回复提示词带 perspective 全文 + guide(batch)（reply-guard buildBatchReplyPrompt）', () => {
const p = RR.buildDraftPrompt({ myHandle: 'me', candidates: [{ id: '1', author: 'a', text: 'hi'}]});
assert.ok(p.includes('回话身份'));
assert.ok(p.includes('JSON 字符串内的换行用 \\n 转义'));
assert.ok(p.includes('个人经历'));
assert.ok(p.indexOf('回话身份') < p.indexOf('正文排版'));
assert.ok(p.indexOf('正文排版') < p.indexOf('待处理评论'));
assert.ok(RR.replyPerspectiveRules('zh').includes('不要加 #标签'));
assert.ok(RR.replyPerspectiveRules('en').includes('no hashtags'));
assert.ok(RR.readabilityGuideBatch('en').includes('encode line breaks as \\n'));
});

t('parseSkillText 返回 excerpt 截 1800（writing-pack inspect）', () => {
const md = '---\nname: test-skill\ndescription: 写作推文的方法\n---\n# 标题\n开头用反问钩子\n' + '正文段落短句\n'.repeat(300);
const out = W.parseSkillText(md, '参考行');
assert.strictEqual(out.ok, true);
assert.ok(typeof out.excerpt === 'string' && out.excerpt.length === 1800);
assert.ok(out.excerpt.startsWith('# 标题'));
});

t('buildArticlePrompt 带 guide(article) 与 voice 截 480（writing-pack articlePrompt）', () => {
const p = W.buildArticlePrompt('选题', '素材', { lang: 'zh', voice: '风'.repeat(600)});
assert.ok(p.includes('长文章按主题组织段落'));
assert.ok(p.includes('Style reference only, never borrow personal facts:') && p.includes('<<<VOICE_REF>>>') && p.includes('风'.repeat(480)), 'S3-14 voice 回喂定界截 480');
assert.ok(!p.includes('风'.repeat(481)));
});

t('benchmarks 常量导出与原版一致（benchmarks.js exports）', () => {
assert.strictEqual(BC.CACHE_TTL_MS, 21600000);
assert.strictEqual(BC.VOICE_SAMPLE_MAX_COUNT, 10);
assert.strictEqual(BC.VOICE_SAMPLE_MAX_CHARS, 2800);
assert.strictEqual(BC.VOICE_SAMPLE_MAX_POST_CHARS, 450);
});
console.log(n + ' passed');
