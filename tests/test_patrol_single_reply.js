/* 回归：审查弹窗单卡「回复」已选中时点击必须发送此条，不能只是重复选中无反应 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const js = read('src/reply-review.js');
const i18n = read('src/i18n-core.js');

t('已选中回复再点触发单条发送', () => {
  assert.ok(js.includes("if (v === 'reply' && item.decision === 'reply') { await sendSingle(item); return; }"));
  assert.ok(js.includes('async function sendSingle(item)'));
});
t('单条发送走就地回复并落账', () => {
  const seg = js.slice(js.indexOf('async function sendSingle'), js.indexOf('async function sendBatch'));
  assert.ok(seg.includes('await inlineSend(item)'));
  assert.ok(seg.includes("item.sendStatus = ok ? 'sent' : 'error'"));
  assert.ok(seg.includes("R.applyDecision(state"));
  assert.ok(seg.includes('saveState()'));
});
t('连发保留随机间隔且可停止', () => {
  const seg = js.slice(js.indexOf('async function sendSingle'), js.indexOf('async function sendBatch'));
  assert.ok(seg.includes('nextReplyDelayMs'));
  assert.ok(seg.includes('randomReplyDelayMs'));
  assert.ok(seg.includes('reviewStopRequested'));
});
t('选中态按钮文案为发送此条，三语齐全', () => {
  assert.ok(js.includes("dec === 'reply' ? t('发送此条') : t('回复')"));
  for (const k of ['发送此条', '点击发送这一条回复', '已发送这一条回复']) {
    assert.ok(i18n.split('"' + k + '"').length - 1 >= 2, k);
  }
});
t('重写按钮带卡片索引（此前恒作用于第一张）', () => {
  assert.ok(js.includes('data-rv-act="regen" data-i="'));
});
console.log('test_patrol_single_reply: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
