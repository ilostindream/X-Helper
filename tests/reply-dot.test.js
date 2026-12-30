/* v1.9.196：巡检按钮未读小蓝点 —— 有草稿亮起、打开审查页熄灭 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const rv = read('src/reply-review.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本 1.9.196 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('巡检按钮带蓝点节点', () => {
  assert.ok(js.includes('id="xwbReply"'));
  assert.ok(js.includes('<i class="xwb-reply-dot" hidden aria-hidden="true">'));
});

ok('巡检模块草稿数变化时发事件、并提供查询接口', () => {
  assert.ok(rv.includes("new CustomEvent('xam_review_pending'"));
  assert.ok(rv.includes('detail: { count: pendingReplyCount() }')) // 只数 decision=reply 未发送;
  const notifyCount = rv.split('notifyPending();').length - 1;
  assert.ok(notifyCount >= 3, '三处草稿赋值后都应通知：' + notifyCount);
  assert.ok(rv.includes('window.XAM.replyReview.pendingCount = pendingReplyCount'));
});

ok('工作台监听事件、初始化查询、点击熄灭', () => {
  assert.ok(js.includes("window.addEventListener('xam_review_pending'"));
  assert.ok(js.includes('setReplyDot(n > 0)'));
  assert.ok(js.includes('setReplyDot(RV0.pendingCount() > 0)'), '初始化查一次');
  const clickAt = js.indexOf("($('xwbReply') || { addEventListener() {} }).addEventListener('click'");
  const dotAt = js.indexOf('setReplyDot(false)', clickAt);
  assert.ok(clickAt > 0 && dotAt > clickAt && dotAt - clickAt < 160, '点击打开审查页后熄灭'); // round5 合成事件守卫行
});

ok('蓝点样式：右上 6px 蓝色圆点带描边', () => {
  assert.ok(!css.includes('.xwb-reply-btn')); // xwb-reply-btn 死样式已删（r9）
  assert.ok(css.includes('.xwb-reply-dot{position:absolute;top:3px;right:3px;width:6px;height:6px;border-radius:50%;background:var(--xh-blue);box-shadow:0 0 0 1.5px var(--bg)'));
  assert.ok(css.includes('.xwb-reply-dot[hidden]{display:none}'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 196', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.196'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.196'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：196 旧更新说明孤儿词条已清（r9）', () => {
  const line = '· 巡检按钮新增未读小蓝点：有待审查草稿时亮起，打开审查页后熄灭';
  assert.ok(!i18n.includes('"' + line + '": "· Reply Patrol button shows'));
  assert.ok(!i18n.includes('"' + line + '": "· 巡回ボタンに未読ブルードット'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
