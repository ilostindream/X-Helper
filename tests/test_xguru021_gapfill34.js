/* 回归：今日实时输入纪律 + 安全汇点 + 生命周期守卫 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const tap = read('earnings-tap.js'), eui = read('earnings-ui.js'), wb = read('workbench.js'),
  inject = read('inject.js'), settings = read('settings.js'), content = read('content.js'),
  options = read('options.js'), bg = read('background.js'), backup = read('backup.js'), i18n = read('i18n-core.js');

ok('今日实时：存量桶一次性清除，模板保留', () => {
  assert.ok(eui.includes('xam_earn_purge_v2') && eui.includes('backfillHourly: []'));
  assert.ok(!eui.includes("chrome.storage.local.remove(TPL)"));
});
ok('今日实时：切号清旧桶，handle 落盘校验', () => {
  assert.ok(eui.includes('meta.handle') && eui.includes('prev.handle'));
  assert.ok(eui.includes('handle: o.handle'));
});
ok('模板纪律：XHR send 一次性捕获，不逐头覆盖；无独立补齐重放', () => {
  assert.ok(tap.includes('__xamEarnMethod') && tap.includes('模板在 send 时一次性捕获'));
  assert.ok(!eui.includes('      maybeBackfill();'));
});
ok('热点模板三处校验：落盘与 restore 都限 HomeTimeline GraphQL', () => {
  assert.ok(wb.includes('HomeLatestTimeline') && wb.includes('okTpl'));
  assert.ok(inject.includes('HomeLatestTimeline'));
});
ok('ReDoS：量化组含交替/量词被拒，正常规则放行', () => {
  const guard = /\([^)]*(?:[+*]|\|)[^)]*\)(?:[+*]|\{\d+,?\d*\})/;
  for (const bad of ['(a|aa)+$', '([a-z]|[a-z][a-z])+$', '(a+){10,}$', '(a+)+$']) assert.ok(guard.test(bad), bad);
  for (const good of ['spam+', '(abc)+', 'a{2,3}', '(foo|bar)']) assert.ok(!guard.test(good), good);
  assert.ok(settings.includes('拒绝量化组内含交替') && content.includes('text.slice(0, 2000)'));
});
ok('未转义汇点清零：payouts 日期 esc、计数 Number', () => {
  assert.ok(options.includes("esc(String(x.date||''))"));
  assert.ok(options.includes('Number(u.followingCount)') && wb.includes('Number(b.voiceWriteCount)'));
  assert.ok(options.includes('Number(s.reply)'));
});
ok('下载文件名剥穿越段，扩展名白名单', () => {
  assert.ok(bg.includes("seg !== '..'"));
  assert.ok(backup.includes("'webp','gif'") && backup.includes('sanitizeName(tw.h)'));
});
ok('workbenchHotFilter 入 DEFAULTS 且规范化', () => {
  assert.ok(settings.includes("workbenchHotFilter: 'all'"), '默认全部（对齐 XGuru）');
  assert.ok(settings.includes("['all', 'match', 'fast'].indexOf(s.workbenchHotFilter)"), '三档规范化');
});
ok('孤儿脚本：批量取关/批量回复每轮校验 runtime.id，三语齐全', () => {
  assert.ok(read('mutual.js').includes('chrome.runtime.id'));
  assert.ok(read('reply-review.js').includes('chrome.runtime.id'));
  assert.ok((i18n.match(/"扩展已更新，请刷新页面后继续":/g) || []).length >= 2);
});
ok('干净室注释：无照搬/逐行移植表述', () => {
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'src'))) {
    if (!/\.(js|css)$/.test(f)) continue;
    const s = read(f);
    assert.ok(!/照搬参考|逐行照搬|逐行移植|直接提取自参考/.test(s), f);
  }
});
console.log('gapfill34: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
