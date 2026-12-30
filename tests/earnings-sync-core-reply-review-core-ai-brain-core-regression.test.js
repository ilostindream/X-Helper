/* 第六轮 D 区：core/content 逻辑扫遗漏（share/grok/草稿/巡检/解析）
 * 出处：商店版 0.1.26 core/parse.js parseOcrJson/parseAnyMoney/parseAnyDate/
 * resolvePayoutTotal、core/ai-brain.js trackGrok expire/done、
 * core/reply-guard.js reviewSortTier/inspectThread/parseBatchReplyResponse、
 * core/writing-readability.js hasUnsupportedExperience、
 * content/share.js composeCard/waitForPublishConfirmation/findSendButton、
 * content/main.js:6777 批量起草 55000 / :6882 单条重写 45000 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
const AB = require(path.join(ROOT, 'src/ai-brain-core.js'));
let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ✓ ' + name); };

t('parseRewards total/next/cents/$字符串/秒级日期（parseOcrJson）', () => {
  const r = SC.parseRewards({
    total_earnings: '$1,234.56', next_payout_date: 1767225600,
    payouts: [
      { amount_cents: 12345, payout_date: '2026-12-01' },
      { reward_usd: '10.5', paid_at: 'Dec 18, 2026' },
    ],
  });
  assert.strictEqual(r.status, 'enrolled');
  assert.strictEqual(r.total, 1234.56);
  assert.strictEqual(r.totalSource, 'rewards');
  assert.strictEqual(r.nextPayoutDate, '2026-01-01');
  assert.deepStrictEqual(r.payouts, [
    { date: '2026-12-18', amount: 10.5 },
    { date: '2026-12-01', amount: 123.45 },
  ]);
});
t('parseRewards total 缺失=payouts 合计+totalSource，micros/minor', () => {
  const r = SC.parseRewards({ payouts: [
    { amount: { amount_micros: 12345678 }, disbursement_date: '2026-12-02' },
    { payout_minor: 500, created_at: 1764547200000 },
  ] });
  assert.strictEqual(r.payouts[0].amount, 12.35);
  assert.strictEqual(r.total, 17.35);
  assert.strictEqual(r.totalSource, 'payouts');
});
t('parseRewards 同日去重后到覆盖、金额键排除 count/id/status', () => {
  const r = SC.parseRewards({ payouts: [
    { amount: 10, payout_date: '2026-12-01', payout_count: 99, payout_id: 7 },
    { amount: 20, payout_date: '2026-12-01' },
  ] });
  assert.deepStrictEqual(r.payouts, [{ date: '2026-12-01', amount: 20 }]);
});
t('parseRewards statusHint：is_enrolled/approved/suspend/eligible 否定', () => {
  assert.strictEqual(SC.parseRewards({ is_enrolled: true }).status, 'enrolled');
  assert.strictEqual(SC.parseRewards({ payout_status: 'approved' }).status, 'enrolled');
  assert.strictEqual(SC.parseRewards({ enrollment_status: 'suspended' }).status, 'paused');
  assert.strictEqual(SC.parseRewards({ eligibility_status: 'not_eligible' }).status, 'not_eligible');
  assert.strictEqual(SC.parseRewards({ eligibility_status: 'eligible' }).status, 'eligible');
});
t('parseAnyDate 年份守卫 2020–2035 与 10/13 位数字串', () => {
  assert.strictEqual(SC.parseAnyDate('2019-12-31'), '2019-12-31'); // ISO 前缀原版直取
  assert.strictEqual(SC.parseAnyDate(1546300800), null); // 2019-01-01 UTC，年份守卫外
  assert.strictEqual(SC.parseAnyDate('1767225600'), '2026-01-01');
  assert.strictEqual(SC.parseAnyDate(9999999999999), null);
  assert.strictEqual(SC.parseAnyMoney('1234', 'amount_cents'), 12.34);
  assert.strictEqual(SC.parseAnyMoney({ formatted: '$9.99' }), 9.99);
});
t('earnings-ui JSON rewards 落盘 total/nextPayoutDate', () => {
  const ui = read('src/earnings-ui.js');
  assert.ok(ui.includes('total: r.total != null ? r.total : null'));
  assert.ok(ui.includes('nextPayoutDate: r.nextPayoutDate || null'));
  assert.ok(ui.includes('if (!switchedAcct && meta && !meta.totalSource && prev.totalSource)'), '同号保留 totalSource、切号不继承');
});
t('grok 限流文案 0.1.26 + onTimeout 先取后删（progressLen 分支）', () => {
  assert.strictEqual(AB.classifyGrokError({ kind: 'rate_limit' }).zh,
    'Grok 请求过于频繁或额度已用完，请稍后重试');
  const brain = read('src/ai-brain-core.js');
  const i = brain.indexOf('const onTimeout');
  const seg = brain.slice(i, i + 600);
  assert.ok(seg.indexOf('const ent = pending.get(id)') < seg.indexOf('pending.delete(id)'));
  assert.ok(seg.includes("'Grok 响应超时，请稍后重试'"));
  assert.ok(seg.includes("'Grok 生成中断，请重试'"));
});
t('巡检草稿无依据亲历→review/skip，正常草稿不受影响', () => {
  const out = R.parseDraftResponse(JSON.stringify([
    { id: '1', reply: '我亲测过这个方法，效果很好', risk: 'none', riskNote: '' },
    { id: '2', reply: 'I tried this last week and it worked', risk: 'none', riskNote: '' },
    { id: '3', reply: '说得对，我也这么认为', risk: 'none', riskNote: '' },
  ]), [{ id: '1', author: 'a' }, { id: '2', author: 'b' }, { id: '3', author: 'c' }]);
  // 第十七轮：parseDraftResponse 返回 sortReviewItems 序（reply 档在前），
  // 按 id 对账不断言返回顺序。
  assert.deepStrictEqual(Object.fromEntries(out.map((x) => [x.id, [x.risk, x.suggested]])),
    { 1: ['review', 'skip'], 2: ['review', 'skip'], 3: ['none', 'reply'] });
  assert.strictEqual(R.hasUnsupportedExperience('你亲测过吗？'), false);
});
t('sortReviewItems 档位只认 decision，不认 suggested', () => {
  const items = [
    { id: '1', decision: 'skip', suggested: 'reply', risk: 'none', createdAt: 30 },
    { id: '2', decision: 'reply', risk: 'none', createdAt: 10 },
    { id: '3', decision: 'skip', risk: 'review', createdAt: 20 },
  ];
  assert.deepStrictEqual(R.sortReviewItems(items).map((i) => i.id), ['2', '3', '1']);
});
t('inspectThread 无作者子回复不被过滤凑数、无 myHandle→unknown', () => {
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1,
    children: [{ id: '9', author: '', text: '' }, { id: '8', author: 'x', text: 'hi' }] }), 'unknown');
  assert.strictEqual(R.inspectThread({ myHandle: '', replyCount: 0, children: [] }), 'unknown');
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1,
    children: [{ id: '9', authorHandle: 'me', text: 'hi' }] }), 'answered');
  assert.strictEqual(R.inspectThread({ myHandle: 'me', replyCount: 1,
    children: [{ id: '9', author: 'x', text: '' }] }), 'open');
});
t('巡检 AI 超时批量 55000/单条 45000，sendAI 超时丢弃晚到', () => {
  const rr = read('src/reply-review.js');
  assert.ok(rr.includes('batch: { timeoutMs: 55000, maxTokens: 2400'));
  assert.ok(rr.includes('rewrite: { timeoutMs: 45000, maxTokens: 1200'));
  assert.ok(rr.includes('function sendAI(payload, timeoutMs)'));
  assert.ok(rr.includes("timedOut: true, error: t('请求超时，请稍后重新扫描')"));
});
t('草稿发布确认：settle1200/按钮20s连续2次/确认18s/强弱证据', () => {
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes('await wait(1200);'));
  assert.ok(front.includes('const btnEnd = Date.now() + 20000;'));
  assert.ok(front.includes('readyCount >= 2'));
  assert.ok(front.includes('const confirmEnd = Date.now() + 18000;'));
  assert.ok(front.includes("observed.push('success_toast')"));
  assert.ok(front.includes("observed.push('public_url')"));
  assert.ok(front.includes('if (strong || weak >= 2)'));
  assert.ok(front.includes('发送失败，请核对输入框后重试，不要重复发送'));
  assert.ok(!front.includes('const cleared = !ed.isConnected || !norm(ed.textContent);'),
    '旧任意 toast/清空即成功判据已删');
});
console.log('\nround6d: ' + pass + ' passed');
