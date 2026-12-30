/* v1.9.202：收益自动同步——对齐参考 上游，让本期曝光数字自动更新 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const tap = read('src/earnings-tap.js');
const ui = read('src/earnings-ui.js');
const settings = read('src/settings.js');
const options = read('src/options.js');
const optionsHtml = read('src/options.html');
const core = require('./helpers/i18n.js').virtualSource();
const mf = JSON.parse(read('manifest.json'));

ok('版本格式合法（动态读 manifest）', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(mf.version), mf.version);
});

ok('脱敏模板落盘：只带 url/method/body，无 headers', () => {
  const at = tap.indexOf('function persistTpl');
  const seg = tap.slice(at, at + 500);
  assert.ok(seg.includes('type: \'tpl\''), '发 tpl 消息给隔离世界');
  assert.ok(seg.includes('url: String(tpl.url)'), '存 url');
  assert.ok(seg.includes('init.body'), '存 body');
  assert.ok(!/headers/.test(seg), '绝不落盘 headers/凭据');
});

ok('认证头只在内存快照，不落盘/不 postMessage 出去', () => {
  const at = tap.indexOf('function pickAuthHeaders');
  const seg = tap.slice(at, at + 1400);
  assert.ok(seg.includes('authorization'), '挑认证头');
  assert.ok(seg.includes('x-csrf-token'), '挑 csrf');
  assert.ok(seg.includes('authSnap = h'), '进内存快照');
  assert.ok(!/chrome\.storage/.test(seg), '隔离世界才落盘，MAIN 不碰 storage');
  const pm = seg.match(/postMessage[^;]*/g) || [];
  assert.ok(pm.every((s) => !/headers/.test(s)), 'postMessage 不带 headers');
});

ok('fetch/XHR 两条捕获链路都刷新认证头 + 落盘模板', () => {
  const f = tap.indexOf('window.fetch = function');
  const fseg = tap.slice(f, f + 700);
  assert.ok(fseg.includes('rememberAuth(url, init)'), 'fetch 抓认证头');
  assert.ok(fseg.includes("persistTpl('overview', overviewTpl)"), 'fetch 落盘 overview 模板');
  assert.ok(fseg.includes("persistTpl('content', contentTpl)"), 'fetch 落盘 content 模板');
  assert.ok(tap.includes('XMLHttpRequest.prototype.setRequestHeader'), 'hook XHR setRequestHeader');
  assert.ok(tap.includes("persistTpl('overview', overviewTpl)"), 'XHR 也落盘');
});

ok('重放时用内存认证快照补齐 headers（跨刷新恢复场景）', () => {
  const at = tap.indexOf('async function replayOne');
  const seg = tap.slice(at, at + 1100);
  assert.ok(seg.includes('!init.headers && authSnap'), '无 headers 时补快照');
  assert.ok(seg.includes('init.headers = Object.assign({}, authSnap)'), '深拷认证头');
});

ok('支持跨刷新恢复脱敏模板', () => {
  assert.ok(tap.includes("d.type === 'restore'"), 'MAIN 收 restore 命令');
  assert.ok(tap.includes('if (!overviewTpl && tpls.overview'), '恢复 overview');
  assert.ok(tap.includes('if (!contentTpl && tpls.content'), '恢复 content');
  assert.ok(ui.includes("syncPost({ type: 'restore', tpls })"), 'ISOLATED 发恢复');
});

ok('自动同步定时器：页面可见 + 间隔约束 + 可关闭', () => {
  const at = ui.indexOf('function autoSyncOnce');
  const seg = ui.slice(at, at + 2400);
  assert.ok(seg.includes('earnAutoSync === false'), '可关闭');
  assert.ok(seg.includes('now - last < interval'), '间隔约束');
  assert.ok(seg.includes('earnSyncIntervalMin'), '间隔可配');
  const timer = ui.slice(ui.indexOf('function startAutoSync'));
  assert.ok(timer.includes("document.visibilityState !== 'visible'"), '仅可见时触发');
  assert.ok(timer.includes('onTick800'), '有定时器');
  assert.ok(timer.includes("'visibilitychange'"), '回到前台补一次');
  assert.ok(timer.includes('setTimeout'), '载入后延迟尝试');
});

ok('自动同步落盘模板 key 与隔离世界恢复 key 一致', () => {
  assert.ok(tap.includes("type: 'tpl'"), 'MAIN 发 tpl');
  assert.ok(ui.includes("d.type === 'tpl'"), '隔离世界收 tpl');
  assert.ok(ui.includes("const TPL = 'xam_earn_tpl_v1'"), '落盘 key');
  assert.ok(ui.includes('chrome.storage.local.get([TPL, ACTIVE_KEY, SWAP_KEY]'), '恢复时读 TPL（r23a 带换仓门控）');
});

ok('暴露 earningsSync.auto，工作台可手动触发', () => {
  assert.ok(ui.includes('window.XAM.earningsSync.auto = autoSyncOnce'));
});

ok('设置默认开、间隔 3 分钟，并在设置页可配', () => {
  assert.ok(settings.includes('earnAutoSync: true'), '默认开');
  assert.ok(settings.includes('earnSyncIntervalMin: 3'), '默认 3 分钟');
  assert.ok(settings.includes("s.earnAutoSync !== false"), '归一化保默认');
  assert.ok(optionsHtml.includes('id="earnAutoSync"'), '设置页开关');
  assert.ok(optionsHtml.includes('id="earnSyncIntervalMin"'), '设置页间隔');
  assert.ok(options.includes("bindToggle('earnAutoSync'"), '绑定开关');
  assert.ok(options.includes("bindNum('earnSyncIntervalMin'"), '绑定间隔');
});

ok('三语：新文案 en/ja 都有译文', () => {
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  for (const k of ['自动同步最新曝光与收益', '分钟自动刷新']) {
    assert.ok(k in ctx.EN, 'en: ' + k);
    assert.ok(k in ctx.JA, 'ja: ' + k);
  }
});

ok('隐私铁律：MAIN world 不引入 chrome.storage、不发新网络写操作', () => {
  assert.ok(!/chrome\.storage/.test(tap), 'MAIN 不碰 storage');
  assert.ok(!/method:\s*'POST'/.test(tap.slice(tap.indexOf('async function replayOne'))), '重放无写操作');
});

console.log('\n=== v1.9.202 自动同步专项：' + pass + ' 通过 / ' + fail + ' 失败 ===');
process.exit(fail ? 1 : 0);
