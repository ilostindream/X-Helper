// v1.9.79 回归：关系手帐筛选新增「疑似封号/受限」
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');
const inj = read('src/inject.js');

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

console.log('\n== 1. UI 与绑定 ==');

t('设置页出现「疑似封号/受限」复选框', () => {
  assert.ok(/id="mutFSuspect"[^>]*>\s*疑似封号\/受限/.test(html), '缺少疑似封号选项');
});

t('verify 初始状态含 suspect: false', () => {
  assert.ok(/let verify = \{[^}]*suspect:\s*false/.test(opts), '缺少 suspect');
});

t('复选框绑定了 change 事件', () => {
  assert.ok(/\['mutFSuspect', 'suspect'\]/.test(opts), 'mutFSuspect 未绑定');
});

console.log('\n== 2. 筛选行为（vm 真跑 filterVerify） ==');

const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeFilter() {
  const ctx = { DAY: 86400000, RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nthis.__f = filterVerify;', ctx);
  return ctx.__f;
}
const NOW = Date.parse('2026-11-19T00:00:00.000Z');
const ids = (l) => l.map((u) => u.id).join(',');

const list = [
  { id: 'susp', interstitial: 'suspended', followers: 10 },
  { id: 'fake', interstitial: 'fake_account', followers: 10 },
  { id: 'timeout', interstitial: 'timeout', followers: 10 },
  { id: 'ok', interstitial: '', followers: 10, followingCount: 20 },
  { id: 'zero', interstitial: '', followers: 10, followingCount: 0 },
  { id: 'noField', followers: 10 }
];

t('只留 X 明确标记为受限/封禁的账号', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { suspect: true }, NOW)), 'susp,fake,timeout');
});

t('关注数 0 的正常账号不入选（避免误伤新号）', () => {
  const f = makeFilter();
  assert.ok(ids(f(list, { suspect: true }, NOW)).indexOf('zero') < 0, '关注数0 被误判成封号');
});

t('没有受限字段的账号不入选', () => {
  const f = makeFilter();
  assert.ok(ids(f(list, { suspect: true }, NOW)).indexOf('noField') < 0, '缺字段被误判');
});

t('不勾选时完全不影响结果', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, {}, NOW)), 'susp,fake,timeout,ok,zero,noField');
});

t('与注册时间、粉丝数、认证筛选是「与」关系', () => {
  const f = makeFilter();
  const mix = [
    { id: 'a', interstitial: 'suspended', createdAt: NOW - 10 * 86400000, followers: 100, blue: true },
    { id: 'b', interstitial: 'suspended', createdAt: NOW - 10 * 86400000, followers: 90000, blue: true },
    { id: 'c', interstitial: 'suspended', createdAt: Date.parse('2015-01-01T00:00:00.000Z'), followers: 100, blue: true },
    { id: 'd', interstitial: '', createdAt: NOW - 10 * 86400000, followers: 100, blue: true }
  ];
  assert.strictEqual(ids(f(mix, { suspect: true, acc1y: true, ff5000: true, blue: true }, NOW)), 'a');
});

console.log('\n== 3. 页面上能看出为什么被标记 ==');

t('受限标记在所有页签都优先展示（不再只在未回关页签）', () => {
  const fn = slice(opts, 'function tagFor(u, t, cls) {', 'function render() {');
  assert.ok(/疑似封禁/.test(fn), '缺少「疑似封禁」文案');
  assert.ok(fn.indexOf('疑似封禁') < fn.indexOf("t === 'idont'"), '受限判断应在页签判断之前');
  assert.ok(fn.indexOf('疑似封禁') < fn.indexOf("t === 'ever'"), '受限判断应在 ever 分支之前');
});

t('「账号受限」与「疑似封禁」区分显示', () => {
  assert.ok(/u\.interstitial === 'suspended' \? tt\('疑似封禁'\) : tt\('账号受限'\)/.test(opts), '未区分封禁与受限');
});

console.log('\n== 4. 解析层带上了判断依据 ==');

// v1.9.86：mutNorm 里用到了 mutBio（简介解析），切片起点前移到它，否则 vm 里 ReferenceError
const NORM = slice(inj, 'function mutBio(L) {', 'function mutCollect(o, out, depth) {');
function makeNorm() {
  const ctx = { P: require('../src/parse-core.js') };
  vm.createContext(ctx);
  vm.runInContext(NORM + '\nthis.__n = mutNorm;', ctx);
  return ctx.__n;
}

t('interstitial 取自 profile_metadata，供疑似封号判断', () => {
  const n = makeNorm();
  const u = n({ rest_id: '1', profile_metadata: { profile_interstitial_type: 'suspended' } });
  assert.strictEqual(u.interstitial, 'suspended');
});

t('同时解析发推总数 posts（statuses_count）', () => {
  const n = makeNorm();
  assert.strictEqual(n({ rest_id: '2', legacy: { statuses_count: 0 } }).posts, 0);
  assert.strictEqual(n({ rest_id: '3', legacy: { statuses_count: 128 } }).posts, 128);
  assert.strictEqual(n({ rest_id: '4' }).posts, null);
});

t('版本已升到 1.9.80', () => {
  const mf = JSON.parse(read('manifest.json'));
  const V = mf.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺少当前版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
