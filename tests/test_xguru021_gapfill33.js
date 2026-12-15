/* 回归：头部移植跟进 + 四按钮图标加文字 + 失败恢复/边界深挖 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const wb = read('workbench.js'), wcss = read('workbench.css'), content = read('content.js');
const i18n = read('i18n-core.js'), bg = read('background.js'), options = read('options.js');

ok('面板头部：蓝V大神徽章在名字旁，粉丝行在名字下', () => {
  assert.ok(wb.includes('xwb-namerow') && wb.includes("t('蓝V大神')"), 'badge');
  const shell = wb.slice(wb.indexOf('function shell()'), wb.indexOf('function applySavedPos'));
  assert.ok(shell.indexOf('xwbName') < shell.indexOf('xwbVbadge'), 'name before badge');
  assert.ok(shell.indexOf('xwbVbadge') < shell.indexOf('xwbFollowers'), 'stats below name row');
  assert.ok(wcss.includes('.xwb-head-actions'), 'actions row css');
});

ok('面板头部：分享数据/评论巡检/立即同步文字行，开通Pro按许可状态', () => {
  for (const k of ['分享数据', '评论巡检', '立即同步', '开通Pro']) assert.ok(wb.includes("t('" + k + "')"), k);
  assert.ok(wb.includes('function paintProBadge()'), 'paint pro');
  assert.ok(wb.includes("txt.textContent = isPro ? 'Pro' : t('开通Pro')"), 'pro text by license');
  assert.ok(!wb.includes('probadge.hidden = !account.verified'), 'pro not gated by verified');
  for (const k of ['分享数据', '立即同步', '开通Pro', '蓝V大神']) {
    assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
  }
});

ok('发布框四按钮始终图标+文字，窄宽不隐藏文案', () => {
  const seg = content.slice(content.indexOf('四按钮始终图标+文字'), content.indexOf('const have = Array.from(row.children)'));
  assert.ok(seg.includes("sp.style.display = ''"), 'label visible');
  assert.ok(!seg.includes("display = narrow ? 'none'"), 'never icon-only');
});

ok('CSV 公式注入三处中和，纯数字不误伤', () => {
  for (const f of ['backup.js', 'post-export.js', 'options.js']) {
    assert.ok(read(f).includes("[=+\\-@\\t\\r]"), f + ' formula guard');
  }
});

ok('下载超时不报假成功：对账续等，最终失败不写历史', () => {
  assert.ok(!bg.includes('setTimeout(() => finish(true), 4 * 60 * 1000)'), 'no timeout success');
  assert.ok(bg.includes('chrome.downloads.search({ id: id }'), 'reconcile');
  assert.ok(bg.includes('download timeout: still in progress'), 'pending is failure');
});

ok('导入导出查 lastError，损坏类型与超大文件拦截', () => {
  assert.ok(options.includes("const plainObj = (v) => v && typeof v === 'object' && !Array.isArray(v)"), 'plain check');
  assert.ok(options.includes('f.size > 20 * 1024 * 1024'), 'size cap');
  assert.ok(options.includes('rd.onerror'), 'reader error');
  assert.ok((options.match(/chrome\.runtime\.lastError/g) || []).length >= 3, 'checked');
});

ok('Skill ZIP 防解压炸弹：文件/条目/解压量上限', () => {
  assert.ok(wb.includes('file.size > 5 * 1024 * 1024'), 'file cap');
  assert.ok(wb.includes('count > 200'), 'entry cap');
  assert.ok(wb.includes('usize > 1048576'), 'usize cap');
  assert.ok(wb.includes('got > 1048576'), 'stream cap');
});

ok('工作台设置未加载时不整包冲掉存量', () => {
  assert.ok(wb.includes('settingsLoaded'), 'loaded flag');
  assert.ok(wb.includes('Object.assign({}, (r && r[STORE]) || {}, patch)'), 'merge stored');
});

ok('加权字数 emoji 序列整簇计2，www 网址计23', () => {
  const C = require('../src/workbench-core.js');
  assert.strictEqual(C.weightedChars('👨‍👩‍👧‍👦'), 2);
  assert.strictEqual(C.weightedChars('🇨🇳'), 2);
  assert.strictEqual(C.weightedChars('👍🏽'), 2);
  assert.strictEqual(C.weightedChars('www.example.com'), 23);
  assert.strictEqual(C.weightedChars('中文a'), 5);
});

ok('esc 剥 bidi 控制符，草稿截断不切坏字素', () => {
  const T = require('../src/text-core.js');
  assert.strictEqual(T.esc('a\u202Ebc'), 'abc');
  const out = T.sanitizeDraft('ab👨‍👩‍👧cd', { maxLen: 4 });
  assert.ok(out.length <= 4 && !/[\uD800-\uDBFF]$/.test(out), 'no lone surrogate: ' + JSON.stringify(out));
});


ok('无障碍 P0：免打扰菜单可点、Esc 分层、工作台 tab 键盘与 aria 同步', () => {
  const front = read('ai-sprite-front.js');
  assert.ok(front.includes("closest('[data-xf-mute]')"), 'mute click delegate');
  assert.ok(front.includes('if (muteOpen) { setMute'), 'esc closes menu first');
  assert.ok(front.includes('aria-expanded="false" aria-controls="xfPanel"'), 'dock expanded');
  assert.ok(!front.includes('xf-quote" id="xfQuote" role="status"'), 'quote not live');
  assert.ok(wb.includes('const syncTabs =') && wb.includes("x.setAttribute('aria-selected', String(on))"), 'tab aria sync');
  assert.ok(wb.includes("tablist.addEventListener('keydown'"), 'tab arrow keys');
});

ok('曲线悬浮卡：对比7天前双列、双日排行Top5双列、来源行', () => {
  assert.ok(wb.includes('renderShareDayTip(s, verifiedOk, i > 0 ? series[i - 1] : null, prevVals[i])'), 'week-ago passed');
  assert.ok(wb.includes('xwb-tip-cmp') && wb.includes("t('较7天前')"), 'compare columns');
  assert.ok(wb.includes('xwb-tip-rankcols'), 'dual rank columns');
  assert.ok(wb.includes('xwb-tip-srcrow'), 'source row');
  assert.ok(wcss.includes('.xwb-tip-cmp{display:grid;grid-template-columns:1fr 1fr'), 'cmp css');
  for (const k of ['当日', '较7天前']) assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
});

ok('收益资格进度条只给没开通用户：enrolled/有发放/累计>0 隐藏', () => {
  const C = require('../src/workbench-core.js');
  const now = Date.now();
  assert.strictEqual(C.buildEarnings({ data: {}, meta: { status: 'enrolled' } }, now).enrolled, true);
  assert.strictEqual(C.buildEarnings({ data: {}, meta: { payouts: [{ date: '2026-12-01', amount: 3 }] } }, now).enrolled, true);
  assert.strictEqual(C.buildEarnings({ data: { earnTotal: 12 }, meta: {} }, now).enrolled, true);
  assert.strictEqual(C.buildEarnings({ data: {}, meta: { status: 'not_eligible' } }, now).enrolled, false);
  assert.ok(wb.includes("e.enrolled || e.status === 'enrolled'"), 'render guard');
});

ok('距下次收益发放整合进本期曝光：日历贴纸+悬浮卡，无独立进度段', () => {
  assert.ok(!wb.includes('const cycleHtml'), 'no standalone cycle block');
  assert.ok(!wb.includes('xwb-segs'), 'no 14-seg progress');
  assert.ok(wb.includes('xwb-paycal') && wb.includes("t('距收益发放')"), 'calendar sticker');
  assert.ok(wb.includes('data-xwb-tip="payout-count"'), 'hover card');
  assert.ok(wb.includes("payoutCountdownHtml + '</div>'"), 'inside expo header');
  for (const k of ['距收益发放', '距下次收益发放', '下次发放日']) assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
});

console.log('gapfill33: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
