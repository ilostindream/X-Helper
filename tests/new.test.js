// v1.9.101 回归：48 小时保护 / 查询时段的时间口径 + 受限标记采集兜底
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const inj = read('src/inject.js');
const opts = read('src/options.js');
const html = read('src/options.html');

let pass = 0, fail = 0;
function t(name, fn) {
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
const ids = (l) => l.map((u) => u.id).join(',');

console.log('\n== 1. 48 小时保护：firstSeen 优先，detectedAt 不再误伤 ==');

const PURE = slice(mut, '/* PURE:BEGIN */', '/* PURE:END */') +
  '\nthis.__f = filterVerify;';
const ctx = { Date, Object, Array, String, Number, isFinite, console };
vm.createContext(ctx);
vm.runInContext(PURE, ctx);
const filterVerify = ctx.__f;
const NOW = Date.parse('2026-11-21T00:00:00.000Z');
const DAY = 86400000;

// 核心 bug 场景：扫描每轮都把 detectedAt 覆写成 now，老账号不能因此被判成「48 小时内新记录」
const list = [
  { id: 'old', firstSeen: NOW - 20 * DAY, detectedAt: NOW },
  { id: 'new', firstSeen: NOW - 1 * DAY, detectedAt: NOW },
  { id: 'legacyOld', detectedAt: NOW - 10 * DAY },
  { id: 'legacyNew', detectedAt: NOW - 1 * DAY },
  { id: 'noTime' }
];

t('勾保护后老账号保留、48h 内新账号排除', () => {
  assert.strictEqual(ids(filterVerify(list, { protect48: true }, NOW)), 'old,legacyOld,noTime');
});

t('不勾保护时全部保留', () => {
  assert.strictEqual(ids(filterVerify(list, {}, NOW)), 'old,new,legacyOld,legacyNew,noTime');
});

t('注册不足 3 年与保护 48h 可叠加（与关系）', () => {
  const mix = [
    { id: 'a', createdAt: NOW - 30 * DAY, firstSeen: NOW - 20 * DAY },
    { id: 'b', createdAt: NOW - 30 * DAY, firstSeen: NOW - 1 * DAY },
    { id: 'c', createdAt: NOW - 5 * 365 * DAY, firstSeen: NOW - 20 * DAY }
  ];
  assert.strictEqual(ids(filterVerify(mix, { acc3y: true, protect48: true }, NOW)), 'a');
});

t('mutual.js 不再每轮覆写 detectedAt', () => {
  assert.ok(/if \(!u\.detectedAt\) u\.detectedAt = u\.firstSeen;/.test(mut), 'detectedAt 未改成只写一次');
  assert.ok(!/u\.detectedAt = now;/.test(mut), '仍有每轮覆写 detectedAt 的代码');
});

t('options.js 的时段 / 保护 / 排序统一用 seenAt', () => {
  assert.ok(/const seenAt = MC\.seenAt/.test(opts), '设置页 seenAt 未委托 mutual-core');
  assert.ok(/MC\.filterPeriod\(list, period\)/.test(opts), '查询时段未委托 filterPeriod');
  assert.ok(/MC\.filterVerify\(list, verify\)/.test(opts), '48h 保护未委托 filterVerify');
  assert.ok(/MC\.filterSort\(list, query, \{\}\)/.test(opts), '排序未委托 filterSort');
});

console.log('\n== 2. 疑似封号：采集链路补三处 ==');

const NORM = slice(inj, 'function mutBio(L) {', 'async function mutFollowPageRest(op, cursor) {');
const nctx = { Date, Object, Array, String, Number, isFinite, console, P: require(path.join(ROOT, 'src/parse-core.js')) };
vm.createContext(nctx);
vm.runInContext(NORM + '\nthis.__n = mutNorm; this.__v11 = mutNormV11;', nctx);
const mutNorm = nctx.__n, mutNormV11 = nctx.__v11;

t('mutNorm：profile_metadata.profile_interstitial_type', () => {
  const u = mutNorm({ rest_id: '1', profile_metadata: { profile_interstitial_type: 'suspended' } });
  assert.strictEqual(u.interstitial, 'suspended');
});

t('mutNorm：顶层 profile_interstitial_type（v1.1 / 部分 GraphQL）', () => {
  assert.strictEqual(mutNorm({ rest_id: '2', profile_interstitial_type: 'fake_account' }).interstitial, 'fake_account');
});

t('mutNorm：legacy.profile_interstitial_type', () => {
  assert.strictEqual(mutNorm({ rest_id: '3', legacy: { profile_interstitial_type: 'timeout' } }).interstitial, 'timeout');
});

t('v1.1 通道透传 profile_metadata', () => {
  const u = mutNormV11({ id_str: '4', profile_metadata: { profile_interstitial_type: 'suspended' } });
  assert.strictEqual(u.interstitial, 'suspended');
});

t('v1.1 通道直接读顶层标记', () => {
  assert.strictEqual(mutNormV11({ id_str: '5', profile_interstitial_type: 'timeout' }).interstitial, 'timeout');
});

t('没有标记时仍为空串，不臆测', () => {
  assert.strictEqual(mutNorm({ rest_id: '6' }).interstitial, '');
  assert.strictEqual(mutNormV11({ id_str: '7' }).interstitial, '');
});

t('空态说明 X 列表通常不返回该字段（0 命中不等于没有受限账号）', () => {
  assert.ok(/X 的关注\/粉丝列表通常不返回该字段/.test(opts), '缺少 0 命中的解释');
});

t('关注数 0 依旧不算封号', () => {
  assert.ok(/if \(u\.followingCount === 0\) return 'cleared';/.test(mut));
});

console.log('\n== 3. UI 与版本 ==');

t('筛选文案已是「注册不足 3 年」', () => {
  assert.ok(/id="mutFAcc3y"[^>]*>\s*注册不足 3 年/.test(html));
  assert.ok(!/注册超过 10 年/.test(html));
});

t('版本已升到 1.9.101', () => {
  const V = JSON.parse(read('manifest.json')).version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V));
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"));
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
