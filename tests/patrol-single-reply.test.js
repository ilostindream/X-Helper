/* 回归：审查弹窗单卡「回复」已选中时再点只切换 decision，绝不直接发送（缺陷#10） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const js = read('src/reply-review.js');
const i18n = require('./helpers/i18n.js').virtualSource();

t('已选中回复再点触发单条发送', () => {
  assert.ok(js.includes("item.decision = (v === 'reply' && item.decision === 'reply') ? 'skip' : v;")) // 已选回复再点只切换 decision，不直接发送（缺陷#10）;
  assert.ok(!js.includes('async function sendSingle'), 'sendSingle 死代码已删（r9 瘦身），单卡不直发');
});
t('批量发送走就地回复并落账', () => {
  const seg = js.slice(js.indexOf('async function sendBatch'), js.indexOf('function spriteUrl()'));
  assert.ok(seg.includes('await inlineSend(item)'));
  assert.ok(seg.includes("item.sendStatus = ok ? 'sent' : 'error'"));
  assert.ok(seg.includes("R.applyDecision(state"));
  assert.ok(seg.includes('saveState()'));
});
t('连发保留随机间隔且可停止', () => {
  const seg = js.slice(js.indexOf('async function sendBatch'), js.indexOf('function spriteUrl()'));
  assert.ok(seg.includes('nextReplyDelayMs'));
  assert.ok(seg.includes('randomReplyDelayMs'));
  assert.ok(seg.includes('reviewStopRequested'));
});
t('选中态按钮文案仍为回复（不暗示点击即发送）', () => {
  assert.ok(!js.includes("t('发送此条')"));
  for (const k of ['发送此条']) { // '已发送这一条回复' 随 sendSingle 删除，孤儿词条已清（r9）
    assert.ok(i18n.split('"' + k + '"').length - 1 >= 2, k);
  }
});
t('重写按钮带卡片索引（此前恒作用于第一张）', () => {
  assert.ok(js.includes('data-rv-act="regen" data-i="'));
});
console.log('patrol_single_reply: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
