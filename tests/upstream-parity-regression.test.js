'use strict';
/* 上游 0.1.22 可跟进对齐（干净室自写）：AI 账号巡检 / 回复提示 / 发帖框填入健壮性。
 * 不做项（nativeMessaging、BYOK 订阅门、Grok 私密自动化、分享奖励、分析 Pro 门控、
 * 认证开关自动点击）只断言未引入。 */
const fs = require('fs');
const assert = require('assert');
const R = require('../src/reply-review-core.js');
const read = (f) => fs.readFileSync(f, 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const eq = (a, b, msg) => { assert.strictEqual(a, b, msg); pass++; };

/* ---- 1) 巡检 AI 账号 ---- */
ok(R.RISKS.includes('ai'), 'risk 枚举含 ai');
eq(R.isAiAccount('@grok'), true, '@grok 命中');
eq(R.isAiAccount('GROK'), true, '忽略大小写');
eq(R.isAiAccount('@@Grok'), true, '忽略多余 @');
eq(R.isAiAccount({ authorHandle: '@Grok' }), true, '对象 authorHandle');
eq(R.isAiAccount('grok2'), false, 'grok2 不误伤');
eq(R.isAiAccount(''), false, '空不命中');

// 覆盖模型判定 + 备注清空 + 默认跳过
const parsed = R.parseDraftResponse(
  JSON.stringify([
    { id: '1', reply: '谢谢', risk: 'none', riskNote: '模型备注' },
    { id: '2', reply: '好的', risk: 'none', riskNote: '' },
  ]),
  [{ id: '1', author: '@GROK' }, { id: '2', author: 'bob' }]);
// 第十七轮：parseDraftResponse 返回 sortReviewItems 序，按 id 查找。
const parsedById = Object.fromEntries(parsed.map((x) => [x.id, x]));
eq(parsedById['1'].risk, 'ai', 'grok 覆盖模型 none -> ai');
eq(parsedById['1'].riskNote, '', 'grok 备注清空');
eq(parsedById['1'].suggested, 'skip', 'grok 默认跳过不选');
eq(parsedById['2'].risk, 'none', '真人不受影响');
eq(parsedById['2'].suggested, 'reply', '真人照常建议回复');

// 不进批量起草；手动单条 includeAi 放行但风险仍 ai
const batch = R.buildDraftPrompt({ myHandle: 'me', candidates: [
  { id: '1', author: 'grok', text: 'hi @me' },
  { id: '2', author: 'bob', text: 'hello @me' },
] });
ok(!batch.includes('id="1"'), '批量起草排除 grok');
ok(batch.includes('id="2"'), '批量起草含真人');
const single = R.buildDraftPrompt({ myHandle: 'me', includeAi: true, candidates: [{ id: '1', author: 'grok', text: 'hi' }] });
ok(single.includes('id="1"'), '手动单条重写可放行');

// 探头门控口径：全 AI 不触发、混真人照常（core 判定 + UI 接线）
eq(R.allAiCandidates([{ author: 'grok' }, { authorHandle: '@GROK' }]), true, '全 AI');
eq(R.allAiCandidates([{ author: 'grok' }, { author: 'bob' }]), false, '混真人');
eq(R.allAiCandidates([]), false, '空不算全 AI');
eq(R.draftableCandidates([{ author: 'grok' }, { author: 'bob' }]).length, 1, '可起草只剩真人');
const rr = read('src/reply-review.js');
ok(rr.includes('R.allAiCandidates(items)'), '探头全 AI 不触发接线');
ok(rr.includes('if (!draftable.length)'), '全 AI 不调 AI 起草');
ok(rr.includes("risk: 'ai', riskNote: '', decision: 'skip'"), '全 AI 默认跳过落账');
ok(rr.includes('疑似机器人'), '审查 chip 原版文案');
const css = read('src/reply-review.css');
ok(css.includes('.rg-risk-chip.is-ai{ background: rgba(14, 165, 233, .12); color: #075985; }'), 'ai 档独立天蓝样式（自有数值，E 区 JS 已挂 is-ai 类）');
ok(css.includes('.rg-risk-chip.is-bot'), 'bot 档样式');
const i18n = require('./helpers/i18n.js').virtualSource();
// 2026-12-26 瘦身：chip 旧文案已不在源码，孤儿词条已删
ok(!i18n.includes('"🤖 AI 账号 · 默认跳过":'), 'chip 旧词条已删');

// normalizeComment 标记与新字段
const norm = R.normalizeComment({ id: '9', authorHandle: '@Grok', text: 'hi @me', targetsMe: true,
  replyToHandles: ['@Alice', 'alice', 'bob'], quoted: { handle: '@Carol', text: 'q' } });
eq(norm.isAi, true, 'normalize 标 isAi');
assert.deepStrictEqual(norm.replyToHandles, ['alice', 'bob']); pass++;
assert.deepStrictEqual(norm.quoted, { handle: 'carol', text: 'q' }); pass++;

/* ---- 2) 回复提示 ---- */
const front = read('src/ai-sprite-front.js');
const storeTpl = read('src/module-adapter.js');
ok(storeTpl.includes('不写“感谢您的认可与支持”这类客服腔') && !front.includes('欢迎继续提意见'), 'S3-04 warm 以 store 去客服腔口径为准（偏离原版登记）');
ok(storeTpl.includes('别为了互动硬凑问题') && !front.includes('明确抛出一个低门槛'), 'S3-04 engage 不硬凑问题（偏离原版登记）');
ok(front.includes('tplOf(id)') && front.includes('tpl.ruleZh'), 'sharp/warm/engage 规则单源 store');
const core = read('src/ai-sprite-core.js');
ok(core.includes('禁止 CTA') && core.includes('不堆 hashtag'), '小推回复视角规则');
ok(core.includes('只接眼前这条外层内容'), '只接外层');

// 引用帖背景：作者+正文、压缩截断 650、仅背景、区分本人帖、中英
const long = 'word '.repeat(400);
const qEn = R.quotedContextBlock({ handle: 'carol', text: long }, { myHandle: 'me' });
ok(qEn.startsWith('Quoted post (background only'), '引用背景英文版');
ok(qEn.includes("@carol") && qEn.includes("someone else's post"), '引用作者+他人帖区分');
ok(Array.from(qEn.split(': ').slice(1).join(': ')).length <= 660, '引用正文截断约 650');
const qMine = R.quotedContextBlock({ handle: '@ME', text: '这是我之前写的帖子内容' }, { myHandle: 'me' });
ok(qMine.includes('仅作背景') && qMine.includes('你本人的帖子'), '引用背景中文+本人帖区分');
eq(R.quotedContextBlock(null), '', '无引用不注入');
eq(R.compressText('a\n\n  b\t c', 650), 'a b c', '压缩空白');

// 视角规则中英 + 注入批量 prompt + replyToHandles 路径
ok(R.replyPerspectiveRules('zh').includes('不要加 #标签'), '视角规则中文禁标签堆砌（对齐 上游）');
ok(R.replyPerspectiveRules('en').includes('no hashtags'), '视角规则英文禁 hashtag');
ok(batch.includes('视角：站在创作者'), '批量 prompt 注入视角规则');
const withCtx = R.buildDraftPrompt({ myHandle: 'me', candidates: [
  { id: '3', author: 'bob', text: '好帖 @me', quoted: { handle: 'carol', text: '被引用的原文' }, replyToHandles: ['alice'] },
] });
ok(withCtx.includes('@carol') && withCtx.includes('被引用的原文'), 'prompt 带引用背景');
ok(withCtx.includes('回复对象：@alice'), 'prompt 带 replyToHandles');
ok(rr.includes('quoted_status_id_str') && rr.includes('replyToHandles'), 'mentions 解析引用/回复对象路径');
const content = read('src/content.js');
ok(content.includes('quotedContextBlock') && content.includes('replyToHandles'), 'content 回复链注入引用背景');
ok(content.includes('视角站我方'), 'content 系统提示视角规则');

/* ---- 3) 发帖框填入健壮性 ---- */
ok(front.includes("querySelectorAll('dialog, [role=\"dialog\"], [aria-modal=\"true\"]')"), 'dialog 候选');
ok(front.includes('for (let d = dialogs.length - 1; d >= 0; d--)'), 'dialog 从后往前');
ok(front.includes('[data-lexical-editor="true"]') && front.includes('[contenteditable="plaintext-only"]'), 'Lexical/plaintext-only 候选');
ok(front.includes('composerVisible') && front.includes('preferEmpty'), '可见优先+空框优先');
const pasteIdx = front.indexOf("new ClipboardEvent('paste'");
const beforeIdx = front.indexOf("new InputEvent('beforeinput'");
const execIdx = front.indexOf("document.execCommand('insertText'");
ok(pasteIdx > 0 && beforeIdx > pasteIdx && execIdx > beforeIdx, '粘贴→beforeinput→execCommand 顺序');
ok(front.includes('o.requireEmpty') && front.includes('输入框已有内容，未填入'), '空框要求不满足失败不继续');
ok(front.includes("setStatus(t('填入失败，请点复制后手动粘贴'), true);\n    return false;"), '文字未填入失败不继续');
ok(!/tweetButton[^)]*\)\.click|publishBtn.*click/.test(front.slice(front.indexOf('pasteIntoComposer'), front.indexOf('pasteIntoComposer') + 3000)), '填入不模拟发布');
ok(content.includes('[contenteditable="plaintext-only"]'), 'content 编辑器选择器含 plaintext-only');
ok(content.includes('弹窗从后往前找'), 'content 无锚点弹窗倒序');

/* ---- 不做项未引入 ---- */
const manifest = read('manifest.json');
ok(!manifest.includes('nativeMessaging'), '不做 nativeMessaging');
eq(JSON.parse(manifest).version, require('./helpers/version').EXPECTED_VERSION, '定版升版');

console.log('upstream022 align ok · ' + pass + ' passed, 0 failed');
