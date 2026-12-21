/* v1.9.205 回归：评论区待回复审查按参考扩展 DOM / CSS / 交互重写 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const js = read('src/reply-review.js');
const css = read('src/reply-review.css');
const mf = JSON.parse(read('manifest.json'));

t('版本不低于 1.9.205', () => assert.ok(Number(String(mf.version).split('.').pop()) >= 205, mf.version));

t('参考弹窗主结构完整移植', () => {
  for (const k of ['exp-backdrop rg-backdrop', 'rg-title-row', 'rg-subbar', 'rg-cards', 'rg-card-main', 'rg-card-foot', 'rg-foot-left']) {
    assert.ok(js.includes(k), k);
  }
});

t('卡片包含参考头像、风险、原帖、评论、编辑和决策区', () => {
  for (const k of ['rg-ava', 'rg-risk-chip', 'rg-parent-txt', 'rg-comment', 'rg-draft-inp', 'rg-regen-btn', 'rg-dec-bar', 'rg-bl-reasons', 'rg-ext']) {
    assert.ok(js.includes(k), k);
  }
});

t('参考网格与关键尺寸直接保留', () => {
  assert.ok(css.includes('grid-template-columns: repeat(5, minmax(0, 1fr))'));
  assert.ok(css.includes('width: min(1360px, calc(100vw - 40px))'));
  assert.ok(css.includes('height: 84px; box-sizing: border-box; padding: 8px 10px 28px'));
  assert.ok(css.includes('padding: 4px 8px; border-radius: 999px; font-size: 11px'));
  assert.ok(css.includes('height: 34px; padding: 0 16px; border-radius: 17px'));
});

t('批量操作与停止发送接入就地回复接口', () => {
  assert.ok(js.includes('async function sendBatch()'));
  assert.ok(js.includes('window.XAM.replyReview.inlineReply'));
  assert.ok(js.includes("data-rv=\"stop\""));
  assert.ok(js.includes('randomReplyDelayMs'));
  assert.ok(js.includes("item.sendStatus = ok ? 'sent' : 'error'"));
});

t('快捷筛选和免打扰菜单可操作', () => {
  for (const k of ['select-normal', 'skip-all', 'mute-toggle', 'auto-off', 'replyReviewAuto: false']) assert.ok(js.includes(k), k);
});

t('三语词条覆盖新界面', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  for (const k of ['评论区待回复审查', '仅选正常评论', '全跳过', '一键批量回复 (', '完成并关闭', '审查结果已保存']) {
    assert.ok(i18n.split(k).length - 1 >= 2, k);
  }
});

t('巡检弹出提示：精灵探头气泡卡/今日免打扰/审查并批量回复', () => {
  for (const k of ['xam-rv-peek-wrap', 'xam-rv-peek-sprite', "t('审查并批量回复')", 'muteIconHtml']) assert.ok(js.includes(k), k);
  assert.ok(css.includes('.xam-rv-peek-sprite{position:absolute;top:-44px'), '精灵探头定位');
  const i18n = require('./helpers/i18n.js').virtualSource();
  assert.ok(i18n.split('审查并批量回复').length - 1 >= 2, '三语词条');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
