// 回归：时间线滚动停止后页面上下跳（2026-12-21 Stone 麒麟机实测，关扩展即消失）。
// 根因：三路扫描（content/follower/translate）滚动期抑制、停滚后批量注入，
// 作者卡等块级元素撑高已渲染卡片，虚拟列表重测跳动；relay 全局 8s 节流
// 让作者档案迟到批量到达。原版口径：MutationObserver→rAF 即时装饰
// （main.js scheduleTimelineScan）、relay 按 id 冷却 8s 新 id 立即发批。
// 钉住：脏集扫描不被滚动抑制、全量仍抑制、relay 按 id 冷却无全局节流。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const settings = read('src/settings.js');
const follower = read('src/follower-lens.js');
const translate = read('src/translate.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 时间线停滚跳动 ==');
t('scanTask 守卫收到脏集/全量信息', () => {
  assert.ok(settings.includes('t.guard({ full: t.full, dirtySize: t.dirty.size })'), 'guard 未传 info');
});
t('content 脏集扫描不被滚动抑制，全量仍抑制', () => {
  const seg = content.slice(content.indexOf('function scanGuard'), content.indexOf('function scheduleScan'));
  assert.ok(seg.includes('if (info && !info.full && info.dirtySize > 0) return 0;'), '脏集未放行');
  assert.ok(seg.includes('if (Date.now() - lastScrollAt < 400) return 250;'), '全量抑制丢失');
  assert.ok(seg.indexOf('dirtySize > 0') < seg.indexOf('lastScrollAt < 400'), '脏集放行须在滚动抑制之前');
  assert.ok(seg.includes('topGuard'), '顶部保护丢失');
});
t('content mutation 脏集即时调度（delay 0）', () => {
  assert.ok(content.includes('scheduleScan(0, (typeof window'), 'mutation 仍延迟调度');
  assert.ok(!content.includes('scheduleScan(150,'), '残留 150ms 延迟');
});
t('relay 按 id 冷却，无全局节流', () => {
  assert.ok(!content.includes('relayLastAt'), '残留全局节流 relayLastAt');
  assert.ok(content.includes('const relayQueried = new Map();'), 'relayQueried 不是 Map');
  assert.ok(content.includes('now - (relayQueried.get(x) || 0) >= 8000'), '未按 id 冷却 8s');
});
t('follower 脏集即时、全量滚动抑制', () => {
  assert.ok(follower.includes('info && !info.full && info.dirtySize > 0 ? 0'), 'follower 脏集未放行');
});
t('translate 脏集即时、全量滚动抑制', () => {
  assert.ok(translate.includes('if (!dirty && Date.now() - lastScrollAt < 350)'), 'translate 脏集仍被抑制');
  assert.ok(translate.includes('scheduleScan(0, window.XAM'), 'translate mutation 仍延迟');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
