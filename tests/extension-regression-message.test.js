/* 回归：头部移植跟进 + 四按钮图标加文字 + 失败恢复/边界深挖 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const wb = read('workbench.js'), wcss = read('workbench.css'), content = read('content.js');
const i18n = require('./helpers/i18n.js').virtualSource(), bg = read('background.js'), options = read('options.js');

ok('面板头部：认证账号徽章在名字旁，粉丝行在名字下', () => {
  assert.ok(wb.includes('xwb-namerow') && wb.includes("t('认证账号')") && wb.includes("'未认证'"), 'badge');
  const shell = wb.slice(wb.indexOf('function shell()'), wb.indexOf('function applySavedPos'));
  assert.ok(shell.indexOf('xwbName') < shell.indexOf('xwbVbadge'), 'name before badge');
  assert.ok(shell.indexOf('xwbVbadge') < shell.indexOf('xwbFollowers'), 'stats below name row');
  assert.ok(wcss.includes('.xwb-head-actions'), '文字按钮行');
});

ok('面板头部：评论巡检/立即同步文字行，开通 Pro 按许可状态', () => {
  for (const k of ['评论巡检', '立即同步']) assert.ok(wb.includes("t('" + k + "')"), k);
  assert.ok(wb.includes("L3('开通 Pro'"), '开通 Pro');
  assert.ok(wb.includes('function paintProBadge()'), 'paint pro');
  assert.ok(wb.includes("txt.textContent = isPro ? 'Pro' : L3('开通 Pro'"), 'pro text by license');
  assert.ok(!wb.includes('probadge.hidden = !account.verified'), 'pro not gated by verified');
  for (const k of ['立即同步', '认证账号']) {
    assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
  }
});

ok('发布框四按钮始终图标+文字，窄宽不隐藏文案', () => {
  const seg = content.slice(content.indexOf('四按钮始终图标+文字'), content.indexOf('const have = Array.from(row.children)'));
  assert.ok(seg.includes("sp.style.display = ''"), 'label visible');
  assert.ok(!seg.includes("display = narrow ? 'none'"), 'never icon-only');
});

ok('CSV 公式注入中和，纯数字不误伤', () => {
  for (const f of ['post-export.js']) {
    assert.ok(read(f).includes("[=+\\-@|\\t\\r\\uff1d\\uff0b\\uff0d\\uff20]"), f + ' formula guard（含全角/|，第十五轮 C）');
  }
});


ok('导入导出查 lastError，损坏类型与超大文件拦截', () => {
  assert.ok(options.includes("const plainObj = (v) => v && typeof v === 'object' && !Array.isArray(v)"), 'plain check');
  assert.ok(options.includes('f.size > 20 * 1024 * 1024'), 'size cap');
  assert.ok(options.includes('rd.onerror'), 'reader error');
  assert.ok((options.match(/chrome\.runtime\.lastError/g) || []).length >= 3, 'checked');
});

ok('Skill ZIP 防解压炸弹：文件/条目/解压量上限', () => {
  assert.ok(wb.includes('file.size > 0 && file.size <= 4194304'), 'file cap 4MiB');
  assert.ok(wb.includes('count > 0 && count <= 64'), 'entry cap 64');
  assert.ok(wb.includes('size <= 131072 && total <= 524288'), '单文档/总解压量上限');
  assert.ok(wb.includes('pos + value.length > n'), 'stream cap 精确产出声明大小');
});

ok('工作台设置未加载时不整包冲掉存量', () => {
  assert.ok(wb.includes('settingsLoaded'), 'loaded flag');
  assert.ok(wb.includes('Object.assign({}, plainW(r && r[STORE]) ? r[STORE] : {}, plainW(patch) ? patch : {})'), 'merge stored'); // 第十七轮 C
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

ok('曲线悬浮卡：百分点差+双列三行+Top5+来源行', () => {
  assert.ok(wb.includes('weekRows[i]'), 'week-ago row passed');
  assert.ok(wb.includes('xwb-sw-compare') && wb.includes("vs. 7 days ago"), 'compare columns');
  assert.ok(wb.includes('xwb-tip-delta'), 'delta header');
  assert.ok(wb.includes('xwb-tip-detail-foot'), 'source row');
  assert.ok(wcss.includes('.xwb-sw-compare{width:100%'), 'cmp css');
  for (const k of ['相比 7 天前']) assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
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
  assert.ok(wb.includes("mePayoutCountdownHtml(e, cyc) +"), 'inside expo header'); // 第十三批轨A：倒计时抽函数
  for (const k of ['距收益发放', '距下次收益发放', '下次发放日']) assert.ok((i18n.match(new RegExp('"' + k + '":', 'g')) || []).length >= 2, k + ' en+ja');
});

console.log('gapfill33: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
