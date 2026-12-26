/* 第十八轮收尾：剩余真实失败修复 + B 区残差调用方接线
 * - audit_e #51 / store 热点按钮 / v195 图标：十八轮对齐后旧断言更新
 *   （在各自测试文件内，本文件只锁接线）
 * - remaining：inject 对标抓取回传 x-rate-limit 头 → benchmarks-ui
 *   成功/失败都透传 → workbench bmApplyFetch 传 rateGateUntil
 *   （商店版 core/store.js updateRateLimit remaining≤2 提前闸；
 *   顺修 res.rateResetSec 从未有人传、429 reset 不生效）
 * - workId：存草稿箱记 entry.id+activeCard，采纳文本匹配才绑
 *   workId/cardId/postId（商店版 copilot.js recordAdoptedDraft）
 * - cacheKey：cardId 分卡/temporary 临时分身接线
 *   （商店版 copilot.js buildDraftCacheKey） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const inject = read('src/inject.js');
const bmUi = read('src/benchmarks-ui.js');
const wb = read('src/workbench.js');
const front = read('src/ai-sprite-front.js');

t('remaining：inject 对标抓取抓限流头并随 finish 回传', () => {
  const seg = inject.slice(inject.indexOf('async function bmFetchUserTweets'), inject.indexOf('window.__xamSetSelfId'));
  assert.ok(seg.includes("res.headers.get('x-rate-limit-remaining')"));
  assert.ok(seg.includes("res.headers.get('x-rate-limit-reset')"));
  assert.strictEqual((seg.match(/finish\(\{[^}]*rateRemaining, rateReset \}\)/g) || []).length, 9, '成功3+429五处+最终失败1处（第十七轮 B users/show 与 UserByScreenName 429 早停加两处）');
});

t('remaining：benchmarks-ui 成功/失败都透传 rateRemaining/rateReset', () => {
  assert.ok(bmUi.includes('rateRemaining: res.rateRemaining, rateReset: res.rateReset'));
  // XBTI 移除：fetchRaw/creatorPage 三处透传已删，5→2
  assert.strictEqual((bmUi.match(/rateRemaining: res\.rateRemaining/g) || []).length, 3); // r23d fetchRaw 抽取后成功/失败/fetchTweets 三处透传
});

t('remaining：workbench bmApplyFetch 全状态过闸且字段名对齐 rateReset', () => {
  assert.ok(wb.includes('res.rateReset != null ? res.rateReset : res.rateResetSec, res.rateRemaining'));
  assert.ok(!wb.includes('rateGateUntil(Date.now(), bmRateLimitedUntil, 429, res.rateResetSec)'), '旧死字段调用已清');
  const seg = wb.slice(wb.indexOf('function bmApplyFetch'), wb.indexOf('function bmFetchOne'));
  assert.ok(seg.indexOf('rateGateUntil') < seg.indexOf('if (res.ok)'), '成功路径也过闸（remaining≤2 提前闸）');
});

t('remaining：rateGateUntil 行为（≤2 提前闸/>2 不闸/429 闸 reset）', () => {
  const W = require(path.join(ROOT, 'src/workbench-core.js'));
  const now = 1000000;
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 600000) / 1000, 2), now + 600000);
  assert.strictEqual(W.rateGateUntil(now, 0, 200, (now + 600000) / 1000, 3), 0);
  assert.strictEqual(W.rateGateUntil(now, 0, 429, (now + 600000) / 1000, 0), now + 600000);
});

t('workId：存草稿箱记 entry.id+activeCard，采纳文本匹配才绑', () => {
  assert.ok(front.includes('savedWork = { workId: entry.id, cardId: res.lib.activeCard'));
  assert.ok(front.includes('savedWork.text === String(text || \'\').trim()'));
  assert.ok(front.includes('workId: bound.workId, cardId: bound.cardId'));
});

t('cacheKey：cardId 分卡/temporary 临时分身接线', () => {
  assert.ok(front.includes("cardId: benchVoice.mode === 'benchmark' ? '@' + benchVoice.handle"));
  assert.ok(front.includes('temporary: !!tempRef'));
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
