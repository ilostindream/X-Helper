/* 审计修复接线测试：写作/巡查域（缺陷#1-#11/#14/#24-#39/#47-#49、遗漏#2-#5/#7-#12）
* 以纯函数行为断言为主，前台接线用结构断言（调用关系而非仅字符串存在）。 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name);};

const C = require('../src/ai-sprite-core.js');
const RC = require('../src/reply-review-core.js');
const front = read('src/ai-sprite-front.js');
const rr = read('src/reply-review.js');
const content = read('src/content.js');
const bg = read('src/background.js');
const benchUi = read('src/benchmarks-ui.js');

/* ---------- 结构化来源上下文（遗漏#3） ---------- */
t('reply prompt 分别建模 thread/评论/回复对象/引用/persona 并限长', () => {
const p = C.buildStructuredPrompt({
mode: 'reply', lang: 'zh',
sourceTweet: {
text: '评论'.repeat(500), authorHandle: 'bob', isReply: true,
threadContext: [{ text: '原帖正文', authorHandle: 'me'}],
replyToHandles: ['me'],
quoted: { handle: 'carol', text: '引用内容'},
},
idea: '思路'.repeat(300), persona: '人设'.repeat(1500),
templateLabel: '机智', templateRule: '规则X',
});
assert.ok(p.includes('【原帖上下文') && p.includes('原帖（@me）：原帖正文'));
assert.ok(p.includes('<<<COMMENT>>>'), '评论仍定界');
assert.ok(p.includes('【对方引用的帖子（@carol），仅作背景】引用内容'), '引用帖单行标签+正文（copilot replyQuoteContext）');
assert.ok(p.includes('<<<QUOTED>>>') && p.includes('<<<END_QUOTED>>>'), 'S3-12 引用围栏定界');
assert.ok(p.includes('对方正在回复 @me'));
assert.ok(p.includes('【用户自定义小推设定（最高优先级'));
assert.ok(p.length < 7000, '各段限长后总长受控: ' + p.length);
assert.ok(p.includes('WHY:') && p.includes('ANGLE:'));
});
t('post prompt: topic 必写核心、原帖仅结构参考；voice 与 template 两维度', () => {
const p = C.buildStructuredPrompt({
mode: 'post', lang: 'zh', topic: '我的选题',
sourceTweet: { text: '别人的原帖', authorHandle: 'bob', views: 50000},
voiceLines: '样本一', templateLabel: '反常识', templateRule: '破误区',
});
assert.ok(p.includes('必写核心主题') && p.includes('我的选题'));
assert.ok(p.includes('仅作结构') && p.includes('样本一') && p.includes('破误区'));
});
t('normalize 限长 persona2500/idea500/topic120（商店版 copilot.js:19）', () => {
assert.strictEqual(C.normalizePersona('x'.repeat(3000)).length, 2500);
assert.strictEqual(C.normalizeIdea('x'.repeat(900)).length, 500);
assert.strictEqual(C.normalizeTopic('x '.repeat(200)).length, 120);
});

/* ---------- WHY/ANGLE/fenced 解析（遗漏#7/#27） ---------- */
t('parseCopilotDrafts 解析 WHY/ANGLE/fenced 与流式未闭合尾块', () => {
const full = 'WHY: 切入点好\nANGLE: 反常识\n```text\n草稿一内容\n```\nANGLE: 清单\n```text\n草稿二内容\n```';
const r = C.parseCopilotDrafts(full, 3);
assert.strictEqual(r.reason, '切入点好');
assert.deepStrictEqual(r.drafts, ['草稿一内容', '草稿二内容']);
assert.deepStrictEqual(r.angles, ['反常识', '清单']);
const streaming = full + '\nANGLE: 故事\n```text\n第三条正在生成的草稿内容';
assert.strictEqual(C.parseCopilotDrafts(streaming, 3).drafts.length, 3);
});
t('splitDrafts 不按编号拆清单', () => {
assert.deepStrictEqual(C.splitDrafts('1. 第一条\n2. 第二条\n3. 第三条', 3),
['1. 第一条\n2. 第二条\n3. 第三条']);
});

/* ---------- DNA（遗漏#4） ---------- */
t('extractDna 近90天/非回复/≥12字/top5', () => {
const now = Date.now();
const posts = [
{ text: '这是一条足够长的原创帖子内容啊', views: 100, createdAt: now},
{ text: '这是一条足够长的原创帖子内容啊二', views: 9000, createdAt: now},
{ text: '回复帖不该入选这条足够长啊啊', views: 99999, kind: 'reply', createdAt: now},
{ text: '太短', views: 88888, createdAt: now},
{ text: '过期的帖子内容足够长啊啊啊', views: 77777, createdAt: now - 100 * 86400000},
];
const dna = C.extractDna(posts, now);
assert.strictEqual(dna.samples.length, 2);
assert.ok(dna.samples[0].text.includes('二'), '按曝光降序');
});

/* ---------- 战绩回流（遗漏#5） ---------- */
t('adopted 记录/匹配真实发帖/lift 计算', () => {
const acct = { posts: [
{ id: 'p1', text: '采纳的草稿开头在这里继续写下去', views: 2000, createdAt: Date.now()},
{ id: 'p2', text: '本人其他帖子内容足够长啊', views: 1000, createdAt: Date.now()},
]};
C.recordAdoptedDraft(acct, { text: '采纳的草稿开头在这里继续写下去', voiceHandle: 'Bob', templateId: 'sharp'});
assert.strictEqual(C.reconcileAdopted(acct), 1);
const perf = C.summarizeVoicePerformance(acct);
assert.strictEqual(perf.bob.count, 1);
assert.strictEqual(perf.bob.matchedCount, 1);
assert.strictEqual(perf.bob.avgImpressions, 2000);
assert.strictEqual(perf.bob.liftPct, 33); // 基线 (2000+1000)/2=1500
});

/* ---------- 拆解（遗漏#8） ---------- */
t('breakdown prompt/parse/seed 四段', () => {
const prompt = C.buildBreakdownPrompt({
sourceTweet: { text: '爆款正文', authorHandle: 'bob'},
insight: { views: 100000, likes: 5000, velocityLabel: '5000/h', score: 88, engRate: 0.08},
lang: 'zh',
});
assert.ok(prompt.includes('[HOOK]') && prompt.includes('100000') && prompt.includes('@bob'));
const bd = C.parseBreakdownResponse('[HOOK] 钩子句\n[WHY] 爆点\n[FORMULA] 公式\n[REUSE] 切入');
assert.deepStrictEqual([bd.hook, bd.why, bd.formula, bd.reuse], ['钩子句', '爆点', '公式', '切入']);
assert.ok(C.buildBreakdownIdeaSeed(bd, 'zh').includes('结构公式：公式'));
});

/* ---------- 缓存 key / snooze / 频控（#29/#30/#31） ---------- */
t('cacheKey 全量参与不截断碰撞', () => {
const a = C.buildDraftCacheKey({ mode: 'post', voiceHandle: 'bob', templateId: 'sharp', persona: 'x'.repeat(120) + 'A', topic: 't'});
const b = C.buildDraftCacheKey({ mode: 'post', voiceHandle: 'bob', templateId: 'sharp', persona: 'x'.repeat(120) + 'B', topic: 't'});
assert.notStrictEqual(a, b);
});
t('calcSnoozeUntil today = max(次日零点, now+4h)', () => {
const late = new Date(2026, 11, 16, 23, 30).getTime();
assert.strictEqual(C.calcSnoozeUntil('today', late), late + 4 * 3600000);
const morning = new Date(2026, 11, 16, 8, 0).getTime();
assert.strictEqual(C.calcSnoozeUntil('today', morning), new Date(2026, 11, 17).getTime());
});
t('探头频控对齐原版且触发时复查面板/可见', () => {
assert.strictEqual(C.QUOTE_PROFILES.normal.intervalMs, 45 * 60000);
assert.strictEqual(C.QUOTE_PROFILES.normal.maxPerDay, 5);
assert.strictEqual(C.QUOTE_PROFILES.low.intervalMs, 3 * 3600000);
assert.strictEqual(C.canQuote({}, {}, Date.now(), { panelOpen: true}), false);
assert.strictEqual(C.canQuote({}, {}, Date.now(), { hidden: true}), false);
assert.strictEqual(C.canQuote({}, {}, Date.now(), {}), true);
});

/* ---------- 通用任务分任务规则 + 语言（#26/遗漏#12） ---------- */
t('polish/topics 单输出不注入风格；topics 恰好5条；en/ja prompt', () => {
const polish = C.buildVariantsPrompt('polish', '原文', { uiLang: 'zh'}, null, '简洁', '方向', 3);
assert.strictEqual(polish.count, 1);
assert.ok(!polish.user.includes('写作风格') &&!polish.system.includes('WHY'));
const topics = C.buildVariantsPrompt('topics', '主题', { uiLang: 'en'}, null, '', '', 3);
assert.ok(topics.system.includes('exactly 5') && topics.count === 1);
const ja = C.buildPrompt('summarize', '本文', { uiLang: 'ja'});
assert.ok(ja.system.includes('要約'));
const tr = C.buildPrompt('translate', 'hello', { uiLang: 'ja', targetLang: 'en'});
assert.ok(tr.user.includes('対象言語：en'));
});

/* ---------- 巡查 core（#9/#32/#33/#36/遗漏#11） ---------- */
t('批量延迟 2.5-4.5s；巡查频控原版数值', () => {
assert.strictEqual(RC.randomReplyDelayMs(() => 0), 2500);
assert.ok(RC.randomReplyDelayMs(() => 0.999) <= 4500);
const now = Date.now();
assert.strictEqual(RC.canPeek({ lastPeekAt: now - 59 * 60000}, { replyReviewIntervalMinutes: 15, replyReviewDailyLimit: 12}, now, 'd'), false);
assert.strictEqual(RC.canPeek({ peekDay: 'd', peekCount: 4}, { replyReviewDailyLimit: 12}, now, 'd'), false);
assert.strictEqual(RC.canPeek({ lastPeekAt: now - 3 * 3600000}, { replyReviewFreq: 'low'}, now, 'd'), false);
});
t('collectCandidates 去重保留较长、targetsMe 严格、黑名单对象过滤', () => {
const now = Date.now();
const out = RC.collectCandidates({
myHandle: 'me', nowMs: now, windowHours: 24, maxBatch: 5,
blacklist: [{ handle: 'bad', reason: 'bot', addedAt: 1}], handledIds: [],
comments: [
{ id: '1', author: 'a', text: '短', targetsMe: true, createdAt: now},
{ id: '1', author: 'a', text: '更长的完整版本文本在这里', targetsMe: true, createdAt: now},
{ id: '2', author: 'b', text: '回复别人', parentId: '9', parentHandle: 'someone', createdAt: now},
{ id: '3', author: 'bad', text: '@me hi', createdAt: now},
{ id: '4', author: 'c', text: '回复我的', parentHandle: 'me', createdAt: now},
],
});
assert.deepStrictEqual(out.candidates.map((c) => c.id).sort(), ['1', '4']);
assert.ok(out.candidates.find((c) => c.id === '1').text.includes('更长'));
assert.strictEqual(out.filteredBlacklist, 1);
});
t('黑名单条目原因/名称/时间持久化与旧字符串迁移', () => {
const st = RC.applyDecision({ blacklist: ['legacy']},
{ id: 'x', author: 'Bob', authorName: '鲍勃', risk: 'spam'}, 'block');
const bob = st.blacklist.find((e) => e.handle === 'bob');
assert.strictEqual(bob.name, '鲍勃');
assert.strictEqual(bob.reason, 'spam');
assert.ok(bob.addedAt > 0);
assert.strictEqual(st.blacklist.find((e) => e.handle === 'legacy').reason, 'skip');
const merged = RC.mergePatrolState({ blacklist: [{ handle: 'a', reason: 'bot', addedAt: 5}]},
{ blacklist: [], _account: 'me'}, {});
assert.strictEqual(merged.blacklist[0].reason, 'bot');
assert.ok(merged.byAccount && merged.byAccount.me, '账号分账镜像');
});
t('回复规则对齐原版（copilot replyPerspective 全文，含不硬凑追问）', () => {
const rules = RC.replyPerspectiveRules('zh');
assert.ok(rules.includes('不硬凑追问') && rules.includes('回话'));
assert.ok(RC.replyPerspectiveRules('ja').includes('視点'));
});

/* ---------- 前台接线（结构断言） ---------- */
t('#1/#2 voice 两维度注入、无样本停止生成', () => {
assert.ok(front.includes('function hasVoice()'));
assert.ok(front.includes('if (structured && benchLike)'));
assert.ok(front.includes('还没有可用样本') && front.includes('已停止生成'));
assert.ok(!front.includes("if (activeStyle === 'follow') {\n const BX"));
});
t('#3 临时分身自动拉样本；#38 follow 卡仅有 voice', () => {
assert.ok(front.includes('BX.voiceForHandle(handle, {}, (voice) =>'));
assert.ok(front.includes("id !== 'follow' || hasVoice()"));
assert.ok(front.includes('BX.fetchTweets(handle, (res) =>')); // 仅本次参考直拉、不入对标库
assert.ok(benchUi.includes('function voiceForHandle'));
assert.ok(benchUi.includes('!pack.samples.length) return null'));
});
t('#6/#7/遗漏#2/#9 真回复绑目标、替换填入、一键发布 quoteUrl', () => {
assert.ok(content.includes("task: 'reply', replyTargetEl: art"));
assert.ok(content.includes('source.threadContext = threadContextFor(art)'));
assert.ok(front.includes('function boundComposer()'));
assert.ok(front.includes('selectAll()') && front.includes('waitStable'));
assert.ok(front.includes('async function publishDraft()'));
assert.ok(front.includes('C.resolveQuotePublishTarget({')); // 第五轮B quote 发布目标解析（main.js:8638）
assert.ok(front.includes("pubBtn.addEventListener('click', (e) => { if (e.isTrusted === false) return; publishDraft(); })"), '一键发布只认真实点击');
});
t('#14 selfHandle 改读 state.self', () => {
assert.ok(content.includes('const selfH = state.self'));
assert.ok(!content.includes('window.XAM.selfHandle'));
});
t('遗漏#7 流式 port + WHY/ANGLE 展示；#28 请求序号', () => {
assert.ok(bg.includes('xam_ai_stream'));
assert.ok(front.includes('callAIStream(') && front.includes('parseCopilotDrafts(partial, 3,'));
assert.ok(front.includes('const seq = ++runSeq') && front.includes('seq !== runSeq'));
assert.ok(bg.includes('truncated:'), '截断结构化标记不拼正文');
assert.ok(!bg.includes('生成被长度上限截断，结果可能不完整'));
});
t('#24/#37/#39 persona 2500 统一、任务风格持久化、打开不覆盖选题', () => {
assert.ok(front.includes('maxlength="2500"'));
assert.ok(!front.includes('settings.aiNotes'));
assert.ok(front.includes('state.activeStyleReply = activeStyle'));
assert.ok(front.includes("if (!$('xfInput') || !$('xfInput').value.trim()) readComposer(true)"));
});
t('遗漏#10 风格卡查看/编辑/清空；遗漏#8 拆解入口', () => {
assert.ok(front.includes('xfStyleCardSave') && front.includes('xfStyleCardClear'));
assert.ok(front.includes('async function openBreakdown'));
assert.ok(content.includes('W.openBreakdown(source, insight, anchor)'));
});

/* ---------- 巡查接线 ---------- */
t('#4/#5 去双注入、persona 统一、单条重写不丢 persona', () => {
assert.ok(!rr.includes('useVoice: true'));
assert.ok(rr.includes('loadSpritePersona'));
assert.ok(rr.includes('persona, voicePersona, template: settings.aiSpriteReplyStyle'));
assert.ok(!rr.includes("persona: ''"));
});
t('#8/#35 自动巡查门控、失败不弹', () => {
assert.ok(rr.includes('function busyUiOpen()'));
assert.ok(rr.includes('onHome') && rr.includes('rateLimitedUntil'));
assert.ok(rr.includes("autoDiag('draft-failed'"));
});
t('#9/#10 批量统一保存/队列等待/仅全成功 finished；再点只切换', () => {
assert.ok(rr.includes('发送前统一保存 skip/block'));
assert.ok(rr.includes('const hasNext = qi < queue.length - 1'));
assert.ok(rr.includes('reviewFinished = failedCount === 0 && !reviewStopRequested'));
assert.ok(rr.includes("item.decision = (v === 'reply' && item.decision === 'reply') ? 'skip' : v;"));
});
t('#48/#49 弹窗细节与超时数值', () => {
assert.ok(rr.includes("h >= 168 ? L3('近 7 天'"));
assert.ok(rr.includes('esc(brainLabel())'));
assert.ok(rr.includes('}, 25000);') && rr.includes(', 15000);'));
assert.ok(rr.includes('maxTokens: 2400') && rr.includes('maxTokens: 1200'));
});

console.log('\naudit-fix-writing-patrol: ' + n + ' pass');
