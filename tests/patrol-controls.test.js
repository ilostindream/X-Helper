/* v1.9.167：巡检五项设置集中在后台 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

t('后台具备自动开关、时间窗、批量、间隔与每日上限', () => {
  const html = read('src/options.html');
  for (const id of ['rvAuto', 'rvWindow', 'rvBatch', 'rvInterval', 'rvDailyLimit']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});

t('后台今日暂不巡检写入次日零点的 mutedUntil', () => {
  const js = read('src/options.js');
  assert.ok(js.includes("$('rvMuteToday')"));
  assert.ok(js.includes('state.mutedUntil=muted?0:'));
  assert.ok(js.includes('d.setHours(24,0,0,0)'));
  assert.ok(js.includes("muted?t('恢复自动巡检'):t('今日暂不巡检')"));
});

t('免打扰生效时阻止巡检，过期后恢复', () => {
  const now = Date.UTC(2026, 11, 12, 6);
  const settings = { replyReviewAuto: true, replyReviewIntervalMinutes: 15, replyReviewDailyLimit: 12 };
  eq(R.canPeek({ mutedUntil: now + 1 }, settings, now, '2026-12-12'), false, '免打扰生效');
  eq(R.canPeek({ mutedUntil: now - 1 }, settings, now, '2026-12-12'), true, '免打扰过期');
});

t('后台可添加与清空不再回复名单', () => {
  const js = read('src/options.js');
  const html = read('src/options.html');
  assert.ok(html.includes('id="rvBlockHandle"') && html.includes('id="rvBlockAdd"') && html.includes('id="rvUnblock"'));
  assert.ok(js.includes("$('rvBlockAdd')") && js.includes('R.normHandle'));
  assert.ok(js.includes('state.blacklist.push(h)'));
});

t('黑名单按用户名去重且自动巡检排除', () => {
  eq(R.normHandle('@Example'), 'example', '归一化');
  const comments = [{ id: '1', author: 'example', text: 'hello', ts: Date.now() }];
  const out = R.collectCandidates({ comments, myHandle: 'me', nowMs: Date.now(), windowHours: 24, maxBatch: 5, blacklist: ['example'], handledIds: [] });
  eq(out.candidates.length, 0, '黑名单排除');
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
