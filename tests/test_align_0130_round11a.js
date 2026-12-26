'use strict';
/* 0.1.30 第十一轮 A 区锁定：SW 闭包瘦身——settings.js+workbench-core.js
 * 移出 importScripts，改载 sw-core.js（逐字搬运 storageKeys 表与换仓
 * planAccountSwitch）。本测试双跑锁死：sw-core 与 settings/workbench-core
 * 同 fixture 输出逐值相等，漂移即失败；并锁闭包字节预算防回退。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; }; // JSON 归一跨 vm realm 原型

ok(JSON.parse(read('manifest.json')).version === '1.9.283', '未升版');

/* ---- 1) importScripts 清册锁定：移出两大件、只在顶层调用一次 ---- */
const bg = read('src/background.js');
const EXPECTED = ['text-core.js', 'sw-core.js', 'i18n-sw.js', 'ai-brain-core.js',
  'license-core.js', 'update-state-core.js', 'update-check-background.js',
  'pro/post-tracking/background.js', 'store/visibility/background.js'];
ok(bg.includes("importScripts('" + EXPECTED.join("', '") + "')"), 'SW importScripts 清册');
ok(!/'settings\.js'|'workbench-core\.js'/.test(bg.split('\n').find((l) => l.startsWith('importScripts')) || ''),
  'settings/workbench-core 已移出 SW 闭包');
/* 经典 SW importScripts 只能初始求值期调用：全文件只许一处真实调用（顶层） */
const calls = bg.split('\n').filter((l) => /^\s*importScripts\(/.test(l));
ok(calls.length === 1, 'importScripts 真实调用仅顶层一处，实际 ' + calls.length);
ok(!bg.includes('XAM.WorkbenchCore'), 'background 不再引用 WorkbenchCore');
ok((bg.match(/XAM\.AccountSwitch/g) || []).length === 2, '换仓两处改走 AccountSwitch');

/* ---- 2) 闭包字节预算（防回退）：background 本体+importScripts 全件 ---- */
const closure = size('src/background.js') + EXPECTED.reduce((s, f) => s + size('src/' + f), 0);
ok(closure < 320000, 'SW 闭包 <320KB（round11 瘦身前 1,402,409；round12 i18n 拆分后 271,759；第十九轮 A 追踪本地趋势历史入 SW +2.6KB 预算 300→305KB；第二十三轮 F visibility 本地存储服务入 SW +8.7KB 预算 305→315KB；第二十九轮 C 错误恢复/异常数据修复入 SW +4.2KB 预算 315→320KB），实际 ' + closure);
ok(size('src/sw-core.js') < 12000, 'sw-core <12KB，实际 ' + size('src/sw-core.js'));

/* ---- 3) storageKeys 双跑：sw-core vs settings.js gapfill55-pure ---- */
const sw = require(path.join(ROOT, 'src/sw-core.js'));
function settingsPure() {
  const src = read('src/settings.js');
  const a = src.indexOf('/* gapfill55-pure:start'), b = src.indexOf('/* gapfill55-pure:end');
  const c = { console }; vm.createContext(c);
  vm.runInContext(src.slice(a, b) +
    '\nglobalThis.__x = { ACCOUNT_SCOPED_KEYS, EXPORT_EXTRA_KEYS, EXPORT_UI_KEYS, EXPORT_BASE_KEYS,' +
    ' EXPORT_LOCAL_KEYS, UNFOLLOW_QUOTA_KEY, SWAP_STATE_KEY, exportHistoryKeys, swapGateDecision, normAcctHandle };', c);
  return c.__x;
}
const SK = settingsPure();
for (const k of ['ACCOUNT_SCOPED_KEYS', 'EXPORT_EXTRA_KEYS', 'EXPORT_UI_KEYS', 'EXPORT_BASE_KEYS', 'EXPORT_LOCAL_KEYS']) {
  eq(sw.storageKeys[k], SK[k], 'storageKeys.' + k + ' 与 settings 逐项相等（含顺序）');
}
ok(sw.storageKeys.UNFOLLOW_QUOTA_KEY === SK.UNFOLLOW_QUOTA_KEY, 'UNFOLLOW_QUOTA_KEY 相等');
ok(sw.storageKeys.SWAP_STATE_KEY === SK.SWAP_STATE_KEY, 'SWAP_STATE_KEY 相等');
eq(sw.storageKeys.exportHistoryKeys(), SK.exportHistoryKeys(), 'exportHistoryKeys() 相等');
for (const args of [[null, '', ''], [{ state: 'pending', from: 'a', to: 'b' }, 'a', 'b'],
    [{ state: 'committed' }, 'a', 'a'], [{ state: 'failed' }, '', ''],
    [null, 'Alice', 'bob'], [null, '@Alice', 'alice'], [null, 'a b', 'ab'], [{ state: 'x' }, '', '']]) {
  eq(sw.storageKeys.swapGateDecision(...args), SK.swapGateDecision(...args),
    'swapGateDecision ' + JSON.stringify(args));
}
for (const h of ['@Alice', ' alice ', 'a_b1', 'elon@musk', '', 123, ['elon'], null, 'x'.repeat(16)]) {
  ok(sw.storageKeys.normAcctHandle(h) === SK.normAcctHandle(h), 'normAcctHandle ' + JSON.stringify(h));
}

/* ---- 4) planAccountSwitch 双跑：sw-core vs workbench-core 同 fixture ---- */
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
eq(sw.AccountSwitch.ACCOUNT_SCOPED_KEYS, WC.ACCOUNT_SCOPED_KEYS,
  'AccountSwitch 账号域键与 workbench-core 逐项相等（含顺序）');
eq([...sw.storageKeys.ACCOUNT_SCOPED_KEYS].sort(), [...WC.ACCOUNT_SCOPED_KEYS].sort(),
  'settings 表与 workbench 表集合相等');
const norm = (v) => JSON.parse(JSON.stringify(v));
const fixtures = [
  [null, null, {}, {}], ['', 'bob', {}, {}], ['alice', 'alice', { xam_rel_v1: 1 }, {}],
  ['@Alice', 'BOB', { xam_rel_v1: 2, xam_data_v1: 9, xam_mutual_v1: { a: 1 } },
    { bob: { xam_rel_v1: 7 }, carol: { xam_rel_v1: 8 } }],
  ['alice', 'bob', {}, { bob: 'dirty', alice: { xam_rel_v1: 1 } }],
  ['alice', 'bob', { xam_celebrate_v1: 0 }, Object.fromEntries(
    ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].map((u) => [u, { xam_rel_v1: u }]))],
  ['a b', 'c_d', { xam_rel_v1: 1 }, null], ['alice', '', {}, {}],
  ['__proto__', 'bob', { xam_rel_v1: 1 }, {}],
];
for (const f of fixtures) {
  eq(norm(sw.AccountSwitch.planAccountSwitch(...f)), norm(WC.planAccountSwitch(...f)),
    'planAccountSwitch ' + JSON.stringify(f.slice(0, 2)));
}
for (const h of ['@Alice', ' a b ', 'a-b_c', '', 42, null]) {
  ok(sw.AccountSwitch.normHandle(h) === WC.normHandle(h), 'normHandle ' + JSON.stringify(h));
}

console.log('round11a SW slim: ' + n + ' pass, 0 fail, closure=' + closure);
