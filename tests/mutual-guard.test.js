// v1.9.127 回归：关系手帐借鉴互关检测助手的三道防线
//  1) 数据可信度防护：完整扫描 0 互关但历史有互关 → 拒绝保存，绝不污染 everMutual
//  2) unknown 计数入 diag + 回关状态大面积读不到时状态行警告
//  3) 批量取关确认框提示「异常账号（受限/清空关注）非主动取关」；死字段 unfollowers 删除
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mutSrc = read('src/mutual-core.js') + read('src/mutual.js');
const optSrc = read('src/options.js');
const mfSrc = read('manifest.json');

let pass = 0, fail = 0;
const asyncCases = [];
function t(name, fn) {
  // async 用例先收集，最后统一 await 顺序执行
  if (fn.length > 0 || fn.constructor.name === 'AsyncFunction') { asyncCases.push([name, fn]); return; }
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

function makeCtx(stOverride) {
  const ctx = {
    Date, Object, Array, Number, String, Math, JSON, console, Infinity,
    scanning: true, scanStop: false, deepOpts: null, gentleOn: false, lastProgress: '',
    post: () => {}, selfHandle: () => 'me',
  };
  ctx.ST = Object.assign({
    following: {}, followers: {}, seen: {}, everMutual: {}, stars: {}, ignored: {},
    activity: {}, history: [], lastScanAt: 0, lastCount: 0, complete: false,
    diag: { mutual: 5000 }, uiStatus: ''
  }, stOverride || {});
  ctx.loadState = async () => ctx.ST;
  ctx.saveState = async () => ({ ok: true });
  ctx.setStatus = (msg) => { ctx.status = String(msg); };
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  // PURE 区真源切片：classify/indexUsers 用真实实现
  vm.runInContext(slice(mutSrc, '  const DAY = 86400000;', '  /* PURE:END */'), ctx);
  vm.runInContext(slice(mutSrc, '  async function onScanDone(d) {', '  function startDeepPage') +
    '\nthis.__onScanDone = onScanDone;', ctx);
  return ctx;
}
function mkFol(n, fb) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ id: 'u' + i, handle: 'u' + i, name: 'u' + i,
      followedBy: typeof fb === 'function' ? fb(i) : fb });
  }
  return out;
}

console.log('\n== 1. 数据可信度防护 ==');
t('读满 50 人却 0 互关、历史有互关 → 拒绝保存，基线不动', async () => {
  const ctx = makeCtx({ following: { old1: { id: 'old1', followedBy: true } }, diag: { mutual: 5000 } });
  await ctx.__onScanDone({ following: mkFol(50, false), followers: [], folTotal: 50, complete: true });
  assert.ok(/检测结果可疑/.test(ctx.status), '状态行没提示可疑: ' + ctx.status);
  assert.strictEqual(Object.keys(ctx.ST.following).length, 1, '快照被覆盖了');
  assert.strictEqual(Object.keys(ctx.ST.everMutual).length, 0, 'everMutual 被污染');
});
t('同样 0 互关但 everMutual 池有记录 → 同样拒绝', async () => {
  const ctx = makeCtx({ following: {}, diag: {}, everMutual: { a: 1, b: 2 } });
  await ctx.__onScanDone({ following: mkFol(50, false), followers: [], folTotal: 50, complete: true });
  assert.ok(/检测结果可疑/.test(ctx.status), '状态行没提示可疑');
  assert.strictEqual(Object.keys(ctx.ST.everMutual).length, 2, '池子被改动');
});
t('0 互关但历史上也没互关过（新号/纯单关注）→ 正常保存，不误伤', async () => {
  const ctx = makeCtx({ following: {}, diag: {}, everMutual: {} });
  await ctx.__onScanDone({ following: mkFol(50, false), followers: [], folTotal: 50, complete: true });
  assert.ok(!/检测结果可疑/.test(ctx.status), '误伤：正常场景被拒绝');
  assert.strictEqual(Object.keys(ctx.ST.following).length, 50, '快照没保存');
});
t('部分扫描（没读到 90%）0 互关 → 不触发防护（前几页没互关可能是真的）', async () => {
  const ctx = makeCtx({ diag: { mutual: 5000 } });
  await ctx.__onScanDone({ following: mkFol(50, false), followers: [], folTotal: 5000, complete: false });
  assert.ok(!/检测结果可疑/.test(ctx.status), '部分扫描被误拦');
  assert.strictEqual(Object.keys(ctx.ST.following).length, 50, '部分结果没保存');
});
t('互关正常 → 防护不拦，prevFol 对比照常重建 everMutual（v1.9.90 不回归）', async () => {
  const ctx = makeCtx({ following: { m1: { id: 'm1', followedBy: true } }, diag: { mutual: 1 } });
  const fol = mkFol(30, true);
  fol[0] = Object.assign({}, fol[0], { id: 'm1', handle: 'm1', followedBy: false });
  await ctx.__onScanDone({ following: fol, followers: [], folTotal: 30, complete: true });
  assert.ok(!/检测结果可疑/.test(ctx.status), '误拦');
  assert.ok(ctx.ST.everMutual.m1 > 0, '重建机制坏了');
});

console.log('\n== 2. unknown 计数与警告 ==');
t('回关状态大面积读不到 → 状态行警告 + diag.folUnknown 记录', async () => {
  const ctx = makeCtx({ diag: { mutual: 31 } });
  await ctx.__onScanDone({ following: mkFol(20, true).concat(mkFol(30, () => null)), followers: [], folTotal: 50, complete: true });
  assert.ok(/读不到回关状态/.test(ctx.status), '状态行没警告: ' + ctx.status);
  assert.strictEqual(ctx.ST.diag.folUnknown, 30, 'folUnknown 没记录');
  assert.strictEqual(ctx.ST.diag.folMutual, 20, 'folMutual 没记录');
});
t('unknown 少于一半 → 不警告，但计数照记', async () => {
  const ctx = makeCtx({ diag: { mutual: 21 } });
  await ctx.__onScanDone({ following: mkFol(20, true).concat(mkFol(5, () => null)), followers: [], folTotal: 25, complete: true });
  assert.ok(!/读不到回关状态/.test(ctx.status), '误警告');
  assert.strictEqual(ctx.ST.diag.folUnknown, 5, 'folUnknown 没记录');
});

console.log('\n== 3. 死字段与确认框 ==');
t('blankState 不再有从未读写的 unfollowers 字段', () => {
  const src = slice(mutSrc, 'function blankState() {', 'let baseSavedAt');
  assert.ok(!/unfollowers\s*:/.test(src), 'blankState 仍含 unfollowers 字段');
});
t('批量取关确认框：选中含异常账号时单独提示（受限/清空关注）', () => {
  const seg = slice(optSrc, "mut('mutBulk').addEventListener('click'", "mut('mutBulkStop').addEventListener");
  assert.ok(/异常账号/.test(seg) && /不是主动取关/.test(seg), '确认框没有异常账号提示');
  assert.ok(/followingCount === 0/.test(seg) && /MC\.RESTRICTED/.test(seg), '异常判定口径不完整');
});
t('诊断行：曾互关里拆出「账号异常，非主动取关」', () => {
  const seg = slice(optSrc, "let line = '本次读到：关注 '", 'dg.textContent = line;');
  assert.ok(/账号异常，非主动取关/.test(seg), '诊断行没拆分异常账号');
});

console.log('\n== 4. 版本 ==');
t('manifest 升到 1.9.127', () => {
  assert.strictEqual(JSON.parse(mfSrc).version, CUR_VER);
});

(async () => {
  for (const [name, fn] of asyncCases) {
    try { await fn(); pass++; console.log('  ok  ' + name); }
    catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
  }
  console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
