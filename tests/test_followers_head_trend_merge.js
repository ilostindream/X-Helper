/* 回归：粉丝总数被头像压住 + 涨粉历史被覆盖清掉
 * 1) acct-bar 必须 grid-column:2/-1（原版 0.1.24 styles.js .acct-bar），
 *    1/-1+负边距会让数字从头像底下排、被头像盖住（Stone 截图「粉丝」前空白，
 *    放大可见 11,144 在头像下）。
 * 2) earnings-ui store() 合并前必须恢复 prev.followDaily，否则 Object.assign
 *    把本次 7 天窗口覆盖历史，30 天涨粉永远只有 7 天（+404 vs 原版 +2,863）。
 * 3) 近 35 天覆盖 <30 天扩窗自愈。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('acct-bar 原版布局：2/-1、11px、gap 1px 10px、无负边距无底边线', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('.xwb-card .xwb-idmeta .xwb-acct-bar{grid-column:2/-1;grid-row:2;display:flex;align-items:center;gap:1px 10px;flex-wrap:wrap;overflow:clip;font-size:11px;line-height:1.3;color:var(--mute)}'));
  assert.ok(!css.includes('grid-column:1/-1;grid-row:2;display:flex;align-items:center;gap:6px'));
  assert.ok(css.includes('.xwb-card .xwb-head{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;padding:8px 10px 3px 12px'));
  assert.ok(css.includes('.xwb-card .xwb-acct-ver svg{width:11px;height:11px'));
});

ok('粉丝诊断一行汇总每环', () => {
  const src = read('src/workbench.js');
  assert.ok(src.includes("recordDiag('info', 'followers.summary'"));
  for (const k of ['authorsFc', 'profile', 'meta', 'trend', 'domCandidates', 'shown']) {
    assert.ok(src.includes(k + ':'), k);
  }
});

ok('store 合并前恢复 prev.followDaily 历史', () => {
  const src = read('src/earnings-ui.js');
  assert.ok(src.includes('m.followDaily = switched ? {} : (prev.followDaily'));
});

ok('近35天覆盖不足30天扩窗自愈', () => {
  const src = read('src/earnings-ui.js');
  assert.ok(src.includes('const followRecent = Object.keys(meta.followDaily || {})'));
  assert.ok(src.includes('meta.followSchemaVersion !== 2 || followRecent < 30'));
});

ok('mergeFollowOverview 历史+新窗口合并后 30 天全覆盖', () => {
  const FT = require('../src/follower-trend-core.js');
  const now = Date.parse('2026-12-16T12:00:00Z');
  const day = (off) => new Date(now - off * 86400000).toISOString().slice(0, 10);
  const acct = { followSchemaVersion: 2, followDaily: {} };
  for (let i = 29; i >= 7; i--) acct.followDaily[day(i)] = { fol: 116, unfol: 21 };
  const win = {};
  for (let i = 6; i >= 0; i--) win[day(i)] = { fol: 116, unfol: 21 };
  FT.mergeFollowOverview(acct, { followDaily: win, followSource: 'legacy', followers: 11144, verifiedFollowers: 6266 }, now, 'UTC', {});
  const t = FT.followerTrend(acct, 30, now, 'UTC');
  assert.strictEqual(t.coveredDays, 30);
  assert.strictEqual(t.net, 30 * 95);
  assert.strictEqual(t.avgPerDay, 95);
});


ok('注释保存按钮全文档找+黑底兜底+已填入不降级重复', () => {
  const src = read('src/article-import.js');
  assert.ok(src.includes('function captionAllButtons()'));
  assert.ok(src.includes('function captionButtonDiag()'));
  assert.ok(src.includes('waitCaptionSaveBtn(dialog, timeoutMs)'));
  assert.ok(src.includes('waitCaptionSaveBtn(dlg.dialog, 3000)'));
  assert.ok(src.includes('不降级重复粘贴'));
  assert.ok(!src.includes('编辑字幕对话框内没找到「保存」按钮，注释将降级为段落'));
  assert.ok(src.includes('图片注释定位 rev4'));
});

console.log('followers-head-trend: ' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
