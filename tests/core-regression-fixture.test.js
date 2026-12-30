'use strict';
/**
 * 第二十七轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑后四处修复。
 * 期望值均由商店版同 fixture 实跑得出：
 * 1. core/radar.js:558-598 scoreTweet/classifyVelocityTier/formatVelocity
 *    各计数 Number() 转换，数值字符串照常计（insight-core 此前
 *    finite-only 把 '5000' 误判缺失；未来帖/缺浏览守卫保留）。
 * 2. core/parse.js:433-436,536-540 parseOcrLines 状态判定链
 *    paused/enrolled/pending/eligible/not_eligible（jetfuel 回退路径
 *    此前只有 enrolled，其余全落 unknown）。
 * 3. content/view.js:57-58 fmtCount null/非有限显示 —（text-core.count
 *    与 workbench-core.count 回退此前把 'abc'/''/null 压成 0；
 *    数值字符串转换保留）。
 */
const assert = require('assert');
global.window = global;
const INS = require('../src/insight-core.js');
const JET = require('../src/earnings-jetfuel-core.js');
require('../src/text-core.js');
const T = global.XAM.Text;
const WB = require('../src/workbench-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T12:00:00Z');

t('scoreTweet 数值字符串计数与 createdAt（radar.js scoreTweet）', () => {
  const tweet = { views: '10000', likes: '100', retweets: '10', replies: '5', bookmarks: '20', createdAt: String(now - 3600000) };
  const r = INS.scoreTweet(tweet, now);
  assert.strictEqual(r.velocity, 10000); // 商店版同 fixture 输出
  assert.strictEqual(r.engRate, 0.0115);
  assert.strictEqual(r.score, 25);
  // 未来帖照原版 radar.js 0.1h 下限口径（第三轮对齐，取消不猜硬化）
  assert.strictEqual(INS.scoreTweet({ views: 5000, createdAt: now + 3600000 }, now).velocity, 50000);
});

t('formatVelocity/classifyVelocity 数值字符串（radar.js:591,598）', () => {
  assert.strictEqual(INS.formatVelocity('5000'), '5k/h');
  assert.strictEqual(INS.classifyVelocity('5000'), 'surging');
  assert.strictEqual(INS.formatVelocity('abc'), '0/h');
  assert.strictEqual(INS.classifyVelocity(null), 'sprout');
});

t('jetfuel parseOcrLines 状态判定链（parse.js:536-540）', () => {
  assert.strictEqual(JET.parseOcrLines(['Paused', 'Your account is paused']).status, 'paused');
  assert.strictEqual(JET.parseOcrLines(['暂停', '收益已暂停']).status, 'paused');
  assert.strictEqual(JET.parseOcrLines(['Pending review', 'Application pending']).status, 'pending');
  assert.strictEqual(JET.parseOcrLines(['Not eligible yet', 'Apply now']).status, 'eligible');
  assert.strictEqual(JET.parseOcrLines(['Check back later']).status, 'not_eligible');
  assert.strictEqual(JET.parseOcrLines(['Next payout', 'Dec 18, 2026', '$50']).status, 'enrolled');
  assert.strictEqual(JET.parseOcrLines(['garbage']).status, 'unknown');
  // paused 但已有发放记录时原版不报 paused（!payouts.length 条件）
  assert.strictEqual(JET.parseOcrLines(['Paused', '$120.00', 'Dec 4, 2026']).status, 'enrolled');
});

t('count 非数值显示 — 不冒充 0（view.js fmtCount）', () => {
  for (const v of ['abc', '', '  ', null, undefined, NaN, Infinity, true, {}]) {
    assert.strictEqual(T.count(v, 'zh'), '—', String(v));
  }
  assert.strictEqual(T.count('5000', 'zh'), '5,000'); // 数值字符串形状适配保留
  assert.strictEqual(T.count(0, 'zh'), '0');
  assert.strictEqual(WB.count(null, 'zh'), '—'); // Text 已加载走委托
});

console.log('round27 b core', n, 'passed');
