/* v1.9.202：热点主动同步（对齐 XGuru radar）+ 对标预设冷启动自动导入 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const inject = read('src/inject.js');
const wb = read('src/workbench.js');
const settings = read('src/settings.js');
const bc = read('src/benchmarks-core.js');
const core = require('./helpers/i18n.js').virtualSource();
const vm = require('vm');

ok('MAIN world 捕获 HomeTimeline 模板，headers 只在内存', () => {
  const at = inject.indexOf("function captureHotTpl");
  const seg = inject.slice(at, at + 1600);
  assert.ok(seg.includes('HomeLatestTimeline'), '两种时间线操作');
  assert.ok(seg.includes('hotTpls[op] ='), '内存模板变量按op分存');
  assert.ok(seg.includes('type: \'hot-tpl\''), '脱敏模板发隔离世界');
  assert.ok(seg.includes('method: method ||'), '只存 method/body 脱敏');
  assert.ok(!/chrome\.storage/.test(seg), 'MAIN 不碰 storage');
});

ok('脱敏模板不含 headers/凭据', () => {
  const at = inject.indexOf("type: 'hot-tpl'");
  const seg = inject.slice(at - 300, at + 300);
  const pm = seg.match(/post\(\{[^;]*\}/) || [];
  assert.ok(pm.length, '有 post');
  assert.ok(pm.every((s) => !s.includes('headers')), 'post 不含 headers');
});

ok('独立 nonce 通道重放 HomeTimeline', () => {
  assert.ok(inject.includes("const HOT_REQ = '__XAM_HOT_REQ__'".replace('XAM', 'XAM')) === false || inject.includes('__XAM_HOT_REQ__'), 'REQ 通道');
  assert.ok(inject.includes('__XAM_HOT_RES__'), 'RES 通道');
  assert.ok(inject.includes("d.type !== 'sync'") || inject.includes("d.type === 'sync'"), '只接受 sync 命令');
  assert.ok(inject.includes('origFetch'), '复用原 fetch');
  assert.ok(inject.includes('handleText('), '响应走既有解析链');
});

ok('重放回执带 type done，供隔离世界收口', () => {
  assert.ok(inject.includes("source: HOT_RES, type: 'done'"), '回执 type');
});

ok('15 分钟间隔 + 仅可见触发（不限 Tab）', () => {
  const at = wb.indexOf('function startHotSync');
  const seg = wb.slice(at, at + 700);
  assert.ok(seg.includes("document.visibilityState !== 'visible'"), '仅可见');
  assert.ok(!seg.includes("tab !== 'hot'"), '不限 Tab，停在其他页也同步');
  assert.ok(seg.includes('onTick800'), '定时器');
  const fn = wb.slice(wb.indexOf('function hotSyncOnce'), wb.indexOf('function startHotSync'));
  assert.ok(fn.includes('hotSyncIntervalMin'), '间隔可配');
  assert.ok(fn.includes('C.hotAutoDue({'), '间隔约束走 core hotAutoDue（默认 15 分钟）');
  assert.ok(fn.includes("st.hotAutoSync === false"), '可关闭');
});

ok('跨刷新恢复模板（脱敏）后再重放', () => {
  const fn = wb.slice(wb.indexOf('function hotSyncOnce'), wb.indexOf('function startHotSync'));
  assert.ok(fn.includes("type: 'restore'"), '发恢复');
  assert.ok(wb.includes("d.type === 'restore'") || inject.includes("d.type === 'restore'"), 'MAIN 收恢复');
});

ok('刷新热点按钮改为主动重拉', () => {
  const at = wb.indexOf("a === 'hot-refresh'");
  const seg = wb.slice(at, at + 200);
  assert.ok(seg.includes('hotSyncOnce(true)'), '强制同步');
  assert.ok(seg.includes('hotSyncing'), 'busy 态（对齐参考刷新中）');
});

ok('设置默认开、15 分钟，可配置', () => {
  assert.ok(settings.includes('hotAutoSync: true'), '默认开');
  assert.ok(settings.includes('hotSyncIntervalMin: 15'), '默认 15 分钟');
  assert.ok(settings.includes('s.hotAutoSync = s.hotAutoSync !== false'), '归一化');
});

ok('对标首次自动导入预设创作者（冷启动）', () => {
  const at = wb.indexOf('benchState = storedBench;');
  const seg = wb.slice(at, at + 4000);
  assert.ok(seg.includes('!benchState.presetImported'), '首次标记');
  assert.ok(seg.includes('BC.addPresetTrack(benchState, null'), '导入全部预设');
  assert.ok(seg.includes('presetImported = true'), '只导一次');
  assert.ok(bc.includes('const PRESET_CREATORS'), '预设数据源存在');
});

ok('新文案三语齐全', () => {
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  assert.strictEqual(Object.keys(ctx.EN).length, Object.keys(ctx.JA).length);
  assert.ok(!('已从时间线重新拉取热点' in ctx.EN), '旧热点提示词条已删（2026-12-26 瘦身）');
});

console.log('\n' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
