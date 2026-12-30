// v1.9.78 回归：关系手帐筛选新增「注册不足 1 年」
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

console.log('\n== 1. 扫描结果带上注册时间 ==');

// mutNorm 是 IIFE 内独立函数，可整段切片真跑
// v1.9.86：mutNorm 里用到了 mutBio（简介解析），切片起点前移到它，否则 vm 里 ReferenceError
const NORM = slice(inj, 'function mutBio(L) {', 'function mutCollect(o, out, depth) {');
function makeNorm() {
  const ctx = { P: require('../src/parse-core.js') };
  vm.createContext(ctx);
  vm.runInContext(NORM + '\nthis.__n = mutNorm;', ctx);
  return ctx.__n;
}

t('新版 core.created_at（ISO）能解析成毫秒时间戳', () => {
  const n = makeNorm();
  const u = n({ rest_id: '1', core: { screen_name: 'a', created_at: '2025-06-01T00:00:00.000Z' } });
  assert.strictEqual(u.createdAt, Date.parse('2025-06-01T00:00:00.000Z'));
  assert.strictEqual(typeof u.createdAt, 'number');
});

t('旧版 legacy.created_at（Tue May 19 20:21:32 +0000 2009）也能解析', () => {
  const n = makeNorm();
  const u = n({ rest_id: '2', legacy: { screen_name: 'b', created_at: 'Tue May 19 20:21:32 +0000 2009' } });
  assert.strictEqual(u.createdAt, Date.parse('Tue May 19 20:21:32 +0000 2009'));
});

t('core 优先于 legacy', () => {
  const n = makeNorm();
  const u = n({
    rest_id: '3',
    core: { screen_name: 'c', created_at: '2026-01-01T00:00:00.000Z' },
    legacy: { created_at: 'Tue May 19 20:21:32 +0000 2009' }
  });
  assert.strictEqual(u.createdAt, Date.parse('2026-01-01T00:00:00.000Z'));
});

t('字段缺失时 createdAt 为 null，不猜成今天', () => {
  const n = makeNorm();
  assert.strictEqual(n({ rest_id: '4', core: { screen_name: 'd' } }).createdAt, null);
  assert.strictEqual(n({ rest_id: '5' }).createdAt, null);
});

t('无法解析的脏字符串也是 null', () => {
  const n = makeNorm();
  assert.strictEqual(n({ rest_id: '6', core: { created_at: '不是日期' } }).createdAt, null);
});

t('不影响原有字段（粉丝数/认证/followedBy 仍在）', () => {
  const n = makeNorm();
  const u = n({
    rest_id: '7',
    is_blue_verified: true,
    core: { screen_name: 'e', created_at: '2025-01-01T00:00:00.000Z' },
    relationship_counts: { followers: 12 },
    relationship_perspectives: { followed_by: true }
  });
  assert.strictEqual(u.followers, 12);
  assert.strictEqual(u.blue, true);
  assert.strictEqual(u.followedBy, true);
  assert.strictEqual(typeof u.createdAt, 'number');
});

console.log('\n== 2. UI 与绑定 ==');

t('设置页出现「注册不足 1 年」复选框', () => {
  assert.ok(/id="mutFAcc1y"[^>]*>\s*注册不足 1 年/.test(html), '缺少注册时间选项');
});

t('verify 初始状态含 acc1y: false', () => {
  assert.ok(/let verify = \{[^}]*acc1y:\s*false/.test(opts), '缺少 acc1y');
});

t('复选框绑定了 change 事件', () => {
  assert.ok(/\['mutFAcc1y', 'acc1y'\]/.test(opts), 'mutFAcc1y 未绑定');
});

t('列表行会显示注册年月，便于核对', () => {
  assert.ok(/const regText = \(u\) =>/.test(opts), '缺少 regText');
  assert.ok(/t\(' · 注册 '\) \+ d\.getFullYear\(\)/.test(opts), '行内没有注册时间');
  assert.ok(/regText\(u\)/.test(opts), 'regText 未被调用');
});

console.log('\n== 3. 过滤行为（vm 真跑 filterVerify） ==');

const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeFilter() {
  const ctx = { DAY: 86400000, RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nthis.__f = filterVerify;', ctx);
  return ctx.__f;
}
const NOW = Date.parse('2026-11-19T00:00:00.000Z');
const DAY = 86400000;
const ids = (l) => l.map((u) => u.id).join(',');

const age = [
  { id: 'new30', createdAt: NOW - 30 * DAY, followers: 10 },
  { id: 'new300', createdAt: NOW - 300 * DAY, followers: 10 },
  { id: 'd364', createdAt: NOW - 364 * DAY, followers: 10 },
  { id: 'd366', createdAt: NOW - 366 * DAY, followers: 10 },
  { id: 'old', createdAt: Date.parse('2015-01-01T00:00:00.000Z'), followers: 10 },
  { id: 'unk', createdAt: null, followers: 10 },
  { id: 'miss', followers: 10 }
];

t('不勾选时完全不影响结果（含注册时间未知的）', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(age, {}, NOW)), 'new30,new300,d364,d366,old,unk,miss');
});

t('注册不足 1 年：保留 364 天内，排除 366 天前', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(age, { acc1y: true }, NOW)), 'new30,new300,d364');
});

t('注册时间未知（null / 缺字段）一律排除', () => {
  const f = makeFilter();
  const got = ids(f(age, { acc1y: true }, NOW));
  assert.ok(got.indexOf('unk') < 0, 'null 注册时间被误留');
  assert.ok(got.indexOf('miss') < 0, '缺字段被误留');
});

t('字符串型注册时间不被误判', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f([{ id: 's', createdAt: String(NOW - 10 * DAY) }], { acc1y: true }, NOW)), '');
});

t('与粉丝数筛选、认证筛选是「与」关系', () => {
  const f = makeFilter();
  const list = [
    { id: 'x', createdAt: NOW - 10 * DAY, followers: 500, blue: true },
    { id: 'y', createdAt: NOW - 10 * DAY, followers: 500, blue: false },
    { id: 'z', createdAt: NOW - 10 * DAY, followers: 90000, blue: true },
    { id: 'w', createdAt: Date.parse('2015-01-01T00:00:00.000Z'), followers: 500, blue: true }
  ];
  assert.strictEqual(ids(f(list, { acc1y: true, ff5000: true, blue: true }, NOW)), 'x');
});

t('边界：恰好 365 天前被排除（严格大于 1 年内）', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f([{ id: 'e365', createdAt: NOW - 365 * DAY }], { acc1y: true }, NOW)), '');
});

t('protect48 与注册筛选互不干扰', () => {
  const f = makeFilter();
  const list = [
    { id: 'fresh', createdAt: NOW - 10 * DAY, detectedAt: NOW - 3600000 },
    { id: 'calm', createdAt: NOW - 10 * DAY, detectedAt: NOW - 10 * DAY }
  ];
  assert.strictEqual(ids(f(list, { acc1y: true, protect48: true }, NOW)), 'calm');
});

console.log('\n== 4. 设置页与核心库口径一致 ==');

t('options.js 有 accCut 且判断同样严格（v1.9.101 改为日历法减年）', () => {
  assert.ok(/MC\.filterVerify/.test(opts), '设置页委托 mutual-core filterVerify');
  const mc = read('src/mutual-core.js');
  assert.ok(/let accCut = 0;/.test(mc) && /setFullYear/.test(mc), 'mutual-core 日历法减年');
  assert.ok(/typeof u\.createdAt === 'number' && u\.createdAt > c\.accCut/.test(mc), '判断口径一致');
});

t('mutual.js 与设置页都排除注册时间未知的记录', () => {
  const fn = slice(mut, 'function verifyCtx', 'function filterSort');
  assert.ok(/typeof u\.createdAt === 'number' && u\.createdAt > c\.accCut/.test(fn), '核心库未排除未知注册时间');
});

t('旧结果没有注册时间时给出可操作提示，而不是谎报「没有新号」', () => {
  assert.ok(/这批结果里没有注册时间/.test(opts), '缺少旧数据提示');
  assert.ok(/请点「开始检测」重新扫一次/.test(opts), '缺少重新扫描指引');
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
