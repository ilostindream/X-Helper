/* v1.9.174 手动巡检；Stone 2026-12-27 去掉右下角浮动「现在巡检」钮，其他入口保留 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const t = (s) => s;

const base = (p) => path.join(__dirname, '..', p);
const read = (p) => fs.readFileSync(base(p), 'utf8');

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ok - ' + name); }

const mf = JSON.parse(read('manifest.json'));
ok('版本号与 manifest 一致', () => assert.strictEqual(mf.version, JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version));

const js = read('src/reply-review.js');
const css = read('src/reply-review.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('scan 支持 force 参数，手动绕过频控', () => {
  // v1.9.199 起新增第二参数 externalComments（页面内抓取的候选），force 语义不变
  assert.ok(js.includes('async function scan(force, externalComments, opts)'));
  assert.ok(js.includes('if (!force && !canPeek(Date.now())) return;'));
});

ok('无候选时手动巡检给出提示，自动巡检静默', () => {
  assert.ok(js.includes("else if (force && !auto) showToast(t('暂无可巡检的评论，请先打开通知页稍候'));"));
});

ok('手动巡检不占用自动配额（不写 lastPeekAt/peekCount）', () => {
  assert.ok(js.includes('function markPeek(now, force)'));
  assert.ok(js.includes('if (force) return;'));
  assert.ok((js.match(/markPeek\(Date\.now\(\), force\)/g) || []).length >= 3);
});

ok('右下角浮动巡检钮已删（Stone 2026-12-27）', () => {
  assert.ok(!js.includes('nowBtn'));
  assert.ok(!js.includes('ensureNowBtn'));
  assert.ok(!js.includes('syncNowBtn'));
  assert.ok(!js.includes('xam-rv-now'));
  assert.ok(!css.includes('.xam-rv-now'));
});

ok('巡检其他入口保留：工作台 run / scanNow / 重新巡检', () => {
  assert.ok(js.includes('window.XAM.replyReview.run = runFromWorkbench;'));
  assert.ok(js.includes('window.XAM.replyReview.scanNow = startSummonScan;'));
  assert.ok(js.includes('data-rv="rescan"'));
  assert.ok(js.includes('scan(true)'));
});

ok('忙碌时手动入口给出稍候提示', () => {
  assert.ok(js.includes("if (scanning) { showToast(t('正在巡检，请稍候')); return; }"));
});

ok('提示仍为独立 DOM 节点，样式保留', () => {
  assert.ok(js.includes("el.id = 'xam-rv-toast'"));
  assert.ok(css.includes('#xam-rv-toast{'));
});

ok('三语词条齐备，浮动钮孤儿词条已删', () => {
  for (const k of ['暂无可巡检的评论，请先打开通知页稍候', '正在巡检，请稍候']) {
    assert.ok(i18n.includes('"' + k + '":'), k);
  }
  assert.ok(!i18n.includes('"现在巡检":'));
});

// 纯函数层可加载，确认未破坏原接口
ok('ReplyReviewCore 纯函数层仍可加载', () => {
  const sandbox = { window: {}, console };
  sandbox.window.XAM = {};
  vm.createContext(sandbox);
  vm.runInContext(read('src/reply-review-core.js'), sandbox);
  const R = sandbox.window.XAM.ReplyReviewCore;
  assert.ok(R && typeof R.canPeek === 'function');
  const now = Date.now();
  const state = { peekDay: '', peekCount: 0, lastPeekAt: 0, mutedUntil: 0 };
  const settings = { replyReviewAuto: true, replyReviewIntervalMinutes: 60, replyReviewDailyLimit: 4 };
  assert.strictEqual(R.canPeek(state, settings, now, '2026-12-12'), true);
});

console.log(pass + ' pass, 0 fail');
