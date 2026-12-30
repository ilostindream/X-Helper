'use strict';
/* 悬浮粉丝面板加关注数（Stone 2026-12-28）：users 通道 following 落本人快照，
 * 悬浮总粉丝明细加一行关注；无数据不显示不编数。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const rd = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const wb = rd('src/workbench.js'), ct = rd('src/content.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('content 落盘关注数并校验', () => {
  assert.ok(ct.includes('const validFollowing = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e10;'));
  assert.ok(ct.includes('following: validFollowing(u.following) ? u.following'));
  assert.ok(ct.includes('following: pend.following'));
});

t('workbench 快照读写保关注数', () => {
  assert.ok(wb.includes('if (acc.following == null && snapFollowing != null) acc.following = snapFollowing;'));
  assert.ok(wb.includes('following: acc.following != null ? acc.following : snapFollowing,'));
  assert.ok(wb.includes('following: Number.isSafeInteger(p.following)'));
});

t('悬浮明细关注行三语且无数据不加', () => {
  assert.ok(wb.includes("if (following != null) folSteps.push([L3('关注', 'Following', 'フォロー中'), exactCount(following)]);"));
  assert.ok(wb.includes('steps: folSteps'));
});

console.log(`acct_tip_following: ${n} passed`);
