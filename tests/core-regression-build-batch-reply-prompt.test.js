'use strict';
/**
 * 第二十八轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑后两处修复。
 * 期望值均由商店版同 fixture 实跑得出：
 * 1. core/reply-guard.js:482-499 buildBatchReplyPrompt en 分支整段英文
 *    原文（intro/perspective/guide/persona/任务/risk/输出格式/条目标签），
 *    reply-review-core 此前 en 界面仍发中文默认模板头+中文条目标签。
 *    自定义模板时不覆盖用户模板（原版无模板概念，咱们保留）。
 * 2. core/estimate.js:261-262 payoutStats 以 daily||{} 调 sumRange，
 *    daily=null 返回 covered=0 零统计；earnings-core sumDailyRange
 *    此前直接 daily[key] 抛 TypeError。
 */
const assert = require('assert');
global.window = global;
const RR = require('../src/reply-review-core.js');
const EC = require('../src/earnings-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

const cand = [
  { id: '1', author: 'alice', authorName: 'Alice', text: 'Great post!', parentText: 'My original post about AI tools' },
  { id: '2', author: 'bob', text: 'DM me for promo', replyToHandles: ['carol', 'dave'] },
];

t('buildDraftPrompt en 默认模板走原版英文原文（reply-guard.js:482-499）', () => {
  const p = RR.buildDraftPrompt({ candidates: cand, myHandle: 'me', lang: 'en', persona: 'Be concise' });
  assert.ok(p.startsWith('You are helping X creator @me review unreplied comments and batch-draft natural replies.'));
  assert.ok(p.includes('Write in the first person as the current account'));
  assert.ok(p.includes('[Body layout] Follow explicit formatting requests first'));
  assert.ok(p.includes('Strict creator style rules:\nBe concise'));
  assert.ok(p.includes('For EACH item below:'));
  assert.ok(p.includes('1. Draft a natural, concise 1-2 sentence reply'));
  assert.ok(p.includes('- "review": sensitive/controversial question'));
  assert.ok(p.includes('riskNote":"<short reason in English if risk!=none, else empty string>'));
  assert.ok(p.includes('Comments:\n<<<COMMENTS>>>'));
  // 条目标签照原版 itemsBlock：author=/Parent post:/Comment:/recipient
  assert.ok(p.includes('[1] id="1" author="@alice" (Alice)'));
  assert.ok(p.includes('Parent post: My original post about AI tools'));
  assert.ok(p.includes('Comment: Great post!'));
  assert.ok(p.includes('replying to @carol, @dave (multiple recipients)'));
  // 不再混入中文默认模板头与中文条目标签
  assert.ok(!p.includes('你正在帮 X 创作者'));
  assert.ok(!p.includes('待处理评论'));
  assert.ok(!p.includes('作者=@'));
  // 顺序：intro < perspective < guide < persona < 任务 < 条目
  const idx = (s) => p.indexOf(s);
  assert.ok(idx('You are helping') < idx('Write in the first person'));
  assert.ok(idx('Write in the first person') < idx('[Body layout]'));
  assert.ok(idx('[Body layout]') < idx('Strict creator style rules'));
  assert.ok(idx('Strict creator style rules') < idx('For EACH item below'));
  assert.ok(idx('For EACH item below') < idx('Comments:'));
});

t('buildDraftPrompt en 但模板仍是中文默认文本（设置页回填）同样走英文', () => {
  const p = RR.buildDraftPrompt({ candidates: cand, myHandle: 'me', lang: 'en', template: RR.DEFAULT_REPLY_STYLE });
  assert.ok(p.startsWith('You are helping X creator @me'));
  assert.ok(!p.includes('你正在帮 X 创作者'));
});

t('buildDraftPrompt en 自定义模板不被覆盖', () => {
  const p = RR.buildDraftPrompt({ candidates: cand, myHandle: 'me', lang: 'en', template: 'My custom template @创作者handle\n待处理评论：\n示例' });
  assert.ok(p.includes('My custom template @me'));
});

t('buildDraftPrompt zh 默认路径不变', () => {
  const p = RR.buildDraftPrompt({ candidates: cand, myHandle: 'me', lang: 'zh' });
  assert.ok(p.includes('你正在帮 X 创作者 @me 巡检尚未回复的评论区留言'));
  assert.ok(p.includes('作者=@alice'));
  assert.ok(p.includes('待处理评论：'));
});

t('payoutStats daily=null 返回零统计不抛错（estimate.js:261-262）', () => {
  // 商店版同 fixture 输出
  assert.deepStrictEqual(EC.payoutStats(null, { date: '2026-12-04', amount: 120 }), {
    date: '2026-12-04', amount: 120, from: '2026-11-18', to: '2026-12-02',
    days: 14, covered: 0, partial: true, rawImpV: 0, impV: 0, rawImp: 0, imp: 0,
    hasRate: false, rpmV: null, perViewV: null, viewsPerDollarV: null, per1MTotal: null,
  });
  assert.deepStrictEqual(EC.sumDailyRange(null, '2026-12-01', '2026-12-15'), { sum: 0, covered: 0, days: 14 });
  assert.deepStrictEqual(EC.sumDailyRange(undefined, '2026-12-01', '2026-12-08', 'imp'), { sum: 0, covered: 0, days: 7 });
});

console.log('round28 b core:', n, 'passed');
