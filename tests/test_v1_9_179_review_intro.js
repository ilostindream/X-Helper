/* v1.9.179 回归：紧凑认证胶囊 + 评论区待回复审查直达弹窗 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));

t('版本不低于 1.9.179', () => {
  assert.ok(Number(String(mf.version).split('.').pop()) >= 179, 'manifest ' + mf.version);
});

t('认证胶囊紧凑，不再撑高账号头', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('.xwb-nameline{display:inline-flex;align-items:center;gap:3px;flex:none;max-width:100%;padding:1px 6px 1px 3px;'), 'badge metrics');
  assert.ok(css.includes('.xwb-nameline svg{width:14px;height:14px'), 'badge icon');
  assert.ok(css.includes('.xwb-idmeta{display:flex;flex-direction:column;align-items:flex-start;gap:3px'), 'meta gap');
});

t('评论入口图标改为聊天气泡勾选，提示保持审查语义', () => {
  const js = read('src/workbench.js');
  assert.ok(js.includes('M21 11.5a8.38 8.38 0 0 1-.9 3.8') && js.includes('M9 12l2 2 4-4'), 'reference reply icon');
  assert.ok(js.includes("t('评论巡检')"), 'tooltip');
});

t('工作台按钮直达待回复审查空态弹窗', () => {
  const js = read('src/reply-review.js');
  const css = read('src/reply-review.css');
  for (const k of ['function showReviewIntro()', '评论区待回复审查', '立即召唤精灵', '当前大脑：AI（自备 Key）', '调整巡检设置', 'intro-start', 'intro-settings']) {
    assert.ok(js.includes(k), k);
  }
  assert.ok(/if \(currentItems\.length\) openModal\(\);\s*else showReviewIntro\(\);/.test(js), 'workbench entry');
  assert.ok(css.includes('.xam-rv-modal.is-intro{width:480px'), 'intro modal CSS');
  assert.ok(css.includes('.xam-rv-intro-icon'), 'intro sprite CSS');
});

t('三语词条覆盖新增弹窗文案', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  for (const k of ['"评论区待回复审查"', '"立即召唤精灵"', '"调整巡检设置"']) { // 请先打开通知页…旧文案 2026-12-26 瘦身删词条
    assert.ok(i18n.includes(k), k);
  }
  assert.ok(read('src/popup.js').includes("'v1.9.179'"));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
