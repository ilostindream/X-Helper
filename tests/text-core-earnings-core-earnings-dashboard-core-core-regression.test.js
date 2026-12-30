// 第二十三轮 B 区 core 纯逻辑深度对比（商店版 0.1.26）
// 出处：core/estimate.js:128-161 compareDays/trend7、
// core/copilot.js:444-900 buildDraftPrompt、1088-1118 buildStyleCardPrompt、
// 1138+ buildBreakdownPrompt、core/reply-guard.js:500-518 buildBatchReplyPrompt。
'use strict';
const assert = require('assert');
const path = require('path');
const R = path.join(__dirname, '..');
globalThis.XAM = globalThis.XAM || {};
require(path.join(R, 'src/text-core.js'));
const EC = require(path.join(R, 'src/earnings-core.js'));
const DC = require(path.join(R, 'src/earnings-dashboard-core.js'));
const last7 = (daily) => DC.dashboard(daily, [], Date.UTC(2026, 11, 15)).last7;
const SC = require(path.join(R, 'src/ai-sprite-core.js'));
require(path.join(R, 'src/benchmarks-core.js'));
const BC = globalThis.XAM.BenchmarksCore;
const RR = require(path.join(R, 'src/reply-review-core.js'));

let pass = 0, fail = 0;
const check = (n, f) => { try { f(); pass++; console.log(' ✓ ' + n);} catch (e) { fail++; console.log(' ✗ ' + n + ' — ' + e.message);}};

function mkDaily(n, start, fn) {
const d = {}; const t = Date.parse(start + 'T00:00:00Z');
for (let i = 0; i < n; i++) { const k = new Date(t + i * 864e5).toISOString().slice(0, 10); const v = fn(i, k); if (v!== undefined) d[k] = v;}
return d;
}

/* last7：上期基准有效性（S2-18 trend7 退役、dashboard last7 正源） */
check('last7 正常双周 prev/deltaPct 与原 trend7 同值', () => {
const daily = mkDaily(14, '2026-12-01', (i) => ({ imp: 100 + i, impV: 50 + i}));
assert.strictEqual(EC.trend7, undefined);
const r = last7(daily);
assert.strictEqual(r.impV, 7 * 50 + (7 + 8 + 9 + 10 + 11 + 12 + 13));
assert.strictEqual(r.prevImpV, 7 * 50 + (0 + 1 + 2 + 3 + 4 + 5 + 6));
assert.ok(r.deltaPct > 0);
});
check('last7 上期某天 impV 缺失（行在）→ deltaPct=null 不虚高', () => {
const daily = mkDaily(14, '2026-12-01', (i) => (i === 2? { imp: 100}: { imp: 100, impV: 50}));
const r = last7(daily);
assert.strictEqual(r.prevDays, 6);
assert.strictEqual(r.deltaPct, null);
});
check('last7 本期负数日 → impDeltaPct=null（compareDays n<0 作废）', () => {
const daily = mkDaily(14, '2026-12-01', (i) => ({ imp: i === 10? -100: 1000, impV: 50}));
assert.strictEqual(last7(daily).impDeltaPct, null);
assert.strictEqual(last7(daily).prevImpV, 350);
});
check('last7 上期 NaN → deltaPct=null', () => {
const daily = mkDaily(14, '2026-12-01', (i) => ({ imp: 100, impV: i === 1? NaN: 50}));
assert.strictEqual(last7(daily).deltaPct, null);
});

/* 风格卡标签（copilot buildStyleCardPrompt 输出格式） */
check('normalizeStyleCard zh 语气标签不叠层', () => {
assert.strictEqual(BC.normalizeStyleCard('开场：抛结论\n节奏：短句\n语气：克制', 'zh'),
'开场：抛结论\n节奏：短句\n语气：克制');
assert.strictEqual(BC.normalizeStyleCard('抛结论\n短句\n克制', 'zh'),
'开场：抛结论\n节奏：短句\n语气：克制');
});
check('normalizeStyleCard en Opening/Pacing/Tone 不叠层，旧标签兼容', () => {
assert.strictEqual(BC.normalizeStyleCard('Opening: hook\nPacing: short\nTone: calm', 'en'),
'Opening: hook\nPacing: short\nTone: calm');
assert.strictEqual(BC.normalizeStyleCard('Hook: x\nRhythm: y\nTone: z', 'en'),
'Hook: x\nRhythm: y\nTone: z');
});

/* buildStructuredPrompt（copilot buildDraftPrompt） */
check('样本块 [i] 格式 + srcMeta 流速四舍五入', () => {
const p = SC.buildStructuredPrompt({
mode: 'post', lang: 'zh',
sourceTweet: { text: '素材', authorHandle: 'a', views: 12345, velocity: 1234.6},
dna: { samples: [{ text: '样本一'}, { text: '样本二'}], avgLen: 100},
});
assert.ok(p.includes('[1]\n样本一\n\n[2]\n样本二'), 'samples [i]');
assert.ok(p.includes('1,235/h'), 'velocity round');
});
check('zh post intro/边界/格式行照原版原文', () => {
const p = SC.buildStructuredPrompt({ mode: 'post', lang: 'zh', idea: '主题'});
assert.ok(p.includes('严格贴合这位创作者自己的历史爆款口吻与表达节奏，从 3 个明显不同的切入方向，帮 ta 起草 3 条可直接发布到 X 的中文推文候选。'));
assert.ok(p.includes('禁止“在这个时代”“不得不说”“干货满满”“太炸裂了”等 AI 腔和感叹号堆砌。'));
assert.ok(p.includes('严格按以下格式输出：第一行用 `WHY:` 开头用一句话说明为什么这个切入点适合他；'));
});
check('zh reply 边界客服腔例句 + 回复格式行', () => {
const p = SC.buildStructuredPrompt({ mode: 'reply', lang: 'zh', sourceTweet: { text: '评论', isReply: true}});
assert.ok(p.includes('禁止“感谢关注与认可”“非常赞同您的观点”“期待更多交流”等客服腔/AI腔。'));
assert.ok(p.includes('绝对不要脑补或编造原帖里没提到的软件配置、命令行步骤或功能。'));
assert.ok(p.includes('说明这样回应为什么讨喜'));
assert.ok(p.includes('代码块内只放可直接发送的回复正文'));
});
check('customPrompt：默认参考 → persona 说明 → 输出格式要求 顺序', () => {
const p = SC.buildStructuredPrompt({ mode: 'post', lang: 'zh', idea: '主题', persona: '说话简短'});
const i1 = p.indexOf('默认写作参考（若与下方用户设定冲突');
const i2 = p.indexOf('以下内容由创作者本人配置，必须优先且严格遵循。');
const i3 = p.indexOf('输出格式要求（仅用于程序解析');
assert.ok(i1 >= 0 && i2 > i1 && i3 > i2, i1 + ',' + i2 + ',' + i3);
assert.ok(!p.includes('硬性写作边界'));
});
check('en post intro/边界照原版原文', () => {
const p = SC.buildStructuredPrompt({ mode: 'post', lang: 'en', idea: 'topic'});
assert.ok(p.includes("You are an X (Twitter) creator writing copilot. Draft 3 ready-to-post X drafts from 3 distinct angles around the creator's topic below, written in the creator's own voice."));
assert.ok(p.includes('No hollow openings ("In today\'s fast-paced world", "Game changer"), no hashtag spam, no excessive emojis.'));
assert.ok(p.includes('- Output strictly: first line starting with `WHY:` explaining in 1 short sentence why this fits the creator,'));
});
check('breakdown en REUSE 行照原版', () => {
const p = SC.buildBreakdownPrompt({ sourceTweet: { text: 'x', authorHandle: 'a'}, lang: 'en'});
assert.ok(p.includes('[REUSE] A crisp 1-2 sentence reusable angle explaining how another creator can apply this formula to their own topic (do NOT write a fabricated example tweet).'));
});

/* reply-review 默认模板（reply-guard buildBatchReplyPrompt） */
check('DEFAULT_REPLY_STYLE 正文照原版 + persona 占位清理', () => {
assert.ok(RR.DEFAULT_REPLY_STYLE.includes('巡检尚未回复的评论区留言，请为下面每条评论批量起草克制、自然的回复草稿，并标注潜在风险或疑似 AI 机器人账号。'));
assert.ok(RR.DEFAULT_REPLY_STYLE.includes('- "bot"：疑似 AI 刷评机器人（套话、机械附和、无关泛赞等）。'));
assert.ok(RR.DEFAULT_REPLY_STYLE.includes('非 none 时给一句简短中文原因（不超过 18 字），none 时留空字符串'));
const p = RR.buildDraftPrompt({ myHandle: 'me', candidates: [{ id: '1', author: 'u', text: '好帖'}]});
assert.ok(!p.includes('最高优先级 · 创作者自定义口吻与要求'), '无 persona 不留空头');
const p2 = RR.buildDraftPrompt({ myHandle: 'me', persona: '简短', candidates: [{ id: '1', author: 'u', text: '好帖'}]});
assert.ok(p2.includes('最高优先级 · 创作者自定义口吻与要求：\n简短'));
});

console.log('\nround23-b-core: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail? 1: 0);
