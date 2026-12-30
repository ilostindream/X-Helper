/* v1.9.199：头部「立即同步」对齐参考 REPLAYABLE_OPS */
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

const tap = read('src/earnings-tap.js');
const ui = read('src/earnings-ui.js');
const wb = read('src/workbench.js');
const mf = JSON.parse(read('manifest.json'));

ok('版本 1.9.199 + 固定 key', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(mf.version), '版本格式应为 1.9.x（动态读 manifest）');
  assert.ok(mf.key && mf.key.length > 100);
});

ok('缓存 overview + content 两类页面请求模板', () => {
  assert.ok(tap.includes("accountoverviewdailyquery: 'overview', contentpagequery: 'content'"), 'OPS 含两类');
  assert.ok(tap.includes('let contentTpl = null'), '有 content 模板变量');
  assert.ok(/if \(kind === 'content'\) \{ contentTpl =/.test(tap), '每次页面查询都更新 content 模板');
});

ok('可重放清单 = 参考 REPLAYABLE_OPS（overview + content）', () => {
  const at = tap.indexOf('async function runSync');
  const seg = tap.slice(at, at + 900);
  assert.ok(seg.includes("replayOne(overviewTpl, 'overview', expand90, followerYear)"), '重放收益概览');
  assert.ok(seg.includes("!followerYear") && seg.includes("await replayOne(contentTpl, 'content', expand90)"), '重放帖子数据（365回填除外）');
  assert.ok(!/ocr|rewards/i.test(seg), '不重放 OCR（参考也走独立路径）');
});

ok('重放只读：复用页面请求对象，删 signal，不发写操作', () => {
  const at = tap.indexOf('async function replayOne');
  const end = tap.indexOf('async function runSync', at);
  const seg = tap.slice(at, end > at ? end : at + 1200);
  assert.ok(seg.includes('delete init.signal'), '不复用失效 signal');
  assert.ok(/origFetch\(url, timed\.init\)/.test(seg) && seg.includes('timedInit(init, 20000)'), '复用原请求对象+20s超时（第十七轮 B）');
  assert.ok(!/method:\s*'POST'/.test(seg), '无写操作');
});

ok('独立 nonce 同步通道，与 90 天补齐隔离', () => {
  assert.ok(tap.includes("const SYNC_REQ = '__XAM_SYNC_REQ__'"));
  assert.ok(tap.includes("const SYNC_RES = '__XAM_SYNC_RES__'"));
  assert.ok(tap.includes('d.type === \'sync\''), '只接受 sync 命令');
  assert.ok(ui.includes('const SYNC_NONCE'), 'ISOLATED 侧独立 nonce');
});

ok('content 结果落独立 key，不覆盖工作台归档', () => {
  const at = ui.indexOf("kind === 'content'");
  const seg = ui.slice(at, at + 400);
  assert.ok(seg.includes('SC.parseContent(json)'), '用现有解析器');
  assert.ok(seg.includes('xam_earnings_content_v1'), '独立存储 key');
  assert.ok(!seg.includes('xam_post_archive_v1'), '不碰工作台归档');
});

ok('ISOLATED 暴露 earningsSync.now 供工作台调用', () => {
  assert.ok(ui.includes('window.XAM.earningsSync.now = requestSync'));
  assert.ok(ui.includes('syncWaiters'), '有回执等待表');
});

ok('刷新按钮接上同步并留本地刷新兜底', () => {
  const at = wb.indexOf("function manualSyncNote(ops)"); // 头部/底栏共用真刷新链，提示判定抽 manualSyncNote
  const seg = wb.slice(at, at + 2400);
  assert.ok(seg.includes('earningsSync'), '调用同步');
  assert.ok(seg.includes('S.now()'), '发同步请求');
  assert.ok(seg.includes('请先打开一次「分析」页以建立自动同步'), '无模板时照原版 main.js:865 提示');
  assert.ok(seg.includes("setSyncBtnState(true, 'manual')"), '同步中态'); // r25a 三路状态
});

ok('同步中旋转样式 + 三语文案', () => {
  assert.ok(read('src/workbench.css').includes('.xwb-ico.is-syncing svg{animation:xwb-spin'));
  assert.ok(require('./helpers/i18n.js').virtualSource().includes('"同步完成": "Sync complete"'));
  assert.ok(require('./helpers/i18n.js').virtualSource().includes('"同步完成": "同期完了"'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
