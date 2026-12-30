// 关系手帐「注册年限 / 查询时段」回归
// v1.9.80 建立；v1.9.101 按用户需求把「注册超过 10 年」替换为「注册不足 3 年」，断言同步更新。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual-core.js') + read('src/mutual.js');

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

t('设置页出现「注册不足 3 年 / 超过 15 年」两个复选框', () => {
  assert.ok(/id="mutFAcc3y"[^>]*>\s*注册不足 3 年/.test(html), '缺少 3 年选项');
  assert.ok(/id="mutFOld15y"[^>]*>\s*注册超过 15 年/.test(html), '缺少 15 年选项');
  assert.ok(!/注册超过 10 年/.test(html), '旧的 10 年选项应已移除');
});

t('verify 初始状态含 acc3y / old15y 均为 false', () => {
  assert.ok(/let verify = \{[^}]*acc3y:\s*false/.test(opts), '缺少 acc3y');
  assert.ok(/let verify = \{[^}]*old15y:\s*false/.test(opts), '缺少 old15y');
});

t('两个复选框都绑定了 change 事件', () => {
  assert.ok(/\['mutFAcc3y', 'acc3y'\]/.test(opts), 'mutFAcc3y 未绑定');
  assert.ok(/\['mutFOld15y', 'old15y'\]/.test(opts), 'mutFOld15y 未绑定');
});

console.log('\n== 2. 过滤行为（vm 真跑 filterVerify） ==');

const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeFilter() {
  const ctx = { DAY: 86400000, RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nthis.__f = filterVerify;', ctx);
  return ctx.__f;
}
function cutOf(ts, years) {
  const d = new Date(ts);
  d.setFullYear(d.getFullYear() - years);
  return d.getTime();
}
const NOW = Date.parse('2026-11-19T00:00:00.000Z');
const CUT15 = cutOf(NOW, 15);
const CUT3 = cutOf(NOW, 3);
const DAY = 86400000;
const ids = (l) => l.map((u) => u.id).join(',');
const has = (got, id) => (',' + got + ',').indexOf(',' + id + ',') >= 0;

const list = [
  { id: 'ancient', createdAt: Date.parse('2008-03-01T00:00:00.000Z') },
  { id: 'y15', createdAt: Date.parse('2011-01-01T00:00:00.000Z') },
  { id: 'y12', createdAt: Date.parse('2014-01-01T00:00:00.000Z') },
  { id: 'edge15Old', createdAt: CUT15 - 1 },
  { id: 'edge15', createdAt: CUT15 },
  { id: 'edge15New', createdAt: CUT15 + 1 },
  { id: 'edge3Old', createdAt: CUT3 - 1 },
  { id: 'edge3', createdAt: CUT3 },
  { id: 'edge3New', createdAt: CUT3 + 1 },
  { id: 'fresh', createdAt: NOW - 30 * DAY },
  { id: 'unk', createdAt: null },
  { id: 'miss' }
];

t('注册超过 15 年：只留早于「15 年前的今天」的账号', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { old15y: true }, NOW)), 'ancient,y15,edge15Old');
});

t('15 年边界：恰好 15 年整排除，早 1ms 保留，晚 1ms 排除', () => {
  const f = makeFilter();
  const got = ids(f(list, { old15y: true }, NOW));
  assert.ok(!has(got, 'edge15'));
  assert.ok(has(got, 'edge15Old'));
  assert.ok(!has(got, 'edge15New'));
});

t('注册不足 3 年：只留晚于「3 年前的今天」的账号', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { acc3y: true }, NOW)), 'edge3New,fresh');
  assert.ok(!has(ids(f(list, { acc3y: true }, NOW)), 'y12'), '12 年前的号不该入选');
});

t('3 年边界：恰好 3 年整排除，早 1ms 排除，晚 1ms 保留', () => {
  const f = makeFilter();
  const got = ids(f(list, { acc3y: true }, NOW));
  assert.ok(!has(got, 'edge3'), '恰好 3 年应排除');
  assert.ok(!has(got, 'edge3Old'), '早 1ms 应排除');
  assert.ok(has(got, 'edge3New'), '晚 1ms 应保留');
});

t('不足 1 年与不足 3 年同勾：取更宽松的 3 年', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { acc1y: true, acc3y: true }, NOW)),
    ids(f(list, { acc3y: true }, NOW)));
});

t('不足 3 年与超过 15 年互斥：同勾结果必为空', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { acc3y: true, old15y: true }, NOW)), '');
  assert.strictEqual(ids(f(list, { acc1y: true, old15y: true }, NOW)), '');
});

t('注册时间未知（null / 缺字段）一律排除', () => {
  const f = makeFilter();
  const got = ids(f(list, { acc3y: true }, NOW));
  assert.ok(!has(got, 'unk'), 'null 被误留');
  assert.ok(!has(got, 'miss'), '缺字段被误留');
});

t('不勾选时完全不影响结果', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, {}, NOW)),
    'ancient,y15,y12,edge15Old,edge15,edge15New,edge3Old,edge3,edge3New,fresh,unk,miss');
});

t('与粉丝数、认证、疑似封号仍是「与」关系', () => {
  const f = makeFilter();
  const mix = [
    { id: 'a', createdAt: Date.parse('2009-05-01T00:00:00.000Z'), followers: 100, blue: true, interstitial: '' },
    { id: 'b', createdAt: Date.parse('2009-05-01T00:00:00.000Z'), followers: 90000, blue: true, interstitial: '' },
    { id: 'c', createdAt: Date.parse('2020-05-01T00:00:00.000Z'), followers: 100, blue: true, interstitial: '' },
    { id: 'd', createdAt: Date.parse('2009-05-01T00:00:00.000Z'), followers: 100, blue: true, interstitial: 'suspended' }
  ];
  assert.strictEqual(ids(f(mix, { old15y: true, ff5000: true, blue: true }, NOW)), 'a,d');
  assert.strictEqual(ids(f(mix, { old15y: true, ff5000: true, blue: true, suspect: true }, NOW)), 'd');
});

console.log('\n== 3. 查询时段新增 30 天 ==');

const PERIOD = slice(mut, 'function filterPeriod', 'function verifyCtx');
function makePeriod() {
  const ctx = { DAY: 86400000 };
  vm.createContext(ctx);
  vm.runInContext(PERIOD + '\nthis.__p = filterPeriod;', ctx);
  return ctx.__p;
}

t('设置页有「30天」按钮且在全部之前', () => {
  assert.ok(/data-period="30"[^>]*>30天/.test(html), '缺少 30 天按钮');
  assert.ok(html.indexOf('data-period="30"') < html.indexOf('data-period="0">全部'), '30天 应排在全部之前');
});

t('30 天时段：30 天内保留，31 天前排除', () => {
  const f = makePeriod();
  const l = [
    { id: 'd1', firstSeen: NOW - 1 * DAY },
    { id: 'd29', firstSeen: NOW - 29 * DAY },
    { id: 'd30', firstSeen: NOW - 30 * DAY },
    { id: 'd31', firstSeen: NOW - 31 * DAY }
  ];
  assert.strictEqual(ids(f(l, 30, NOW)), 'd1,d29,d30');
});

t('时段看的是记录进入结果集的时间，不是注册时间', () => {
  const f = makePeriod();
  const l = [{ id: 'oldAcc', createdAt: Date.parse('2009-01-01T00:00:00.000Z'), firstSeen: NOW - 1 * DAY }];
  assert.strictEqual(ids(f(l, 30, NOW)), 'oldAcc');
});

t(' detectedAt 每轮被覆写也不影响时段（firstSeen 优先）', () => {
  const f = makePeriod();
  const l = [
    { id: 'old', firstSeen: NOW - 20 * DAY, detectedAt: NOW },
    { id: 'new', firstSeen: NOW - 1 * DAY, detectedAt: NOW }
  ];
  assert.strictEqual(ids(f(l, 7, NOW)), 'new');
});

console.log('\n== 4. 设置页口径与提示 ==');

t('mutual-core 用日历法减年，不足 1/3 年取较宽松的 3 年（设置页委托）', () => {
  const opts = read('src/mutual-core.js');
  assert.ok(/if \(o\.acc1y\) newYears = Math\.max\(newYears, 1\)/.test(opts), '设置页没有 1 年阈值');
  assert.ok(/if \(o\.acc3y\) newYears = Math\.max\(newYears, 3\)/.test(opts), '设置页没有 3 年阈值');
  assert.ok(/d\.setFullYear\(d\.getFullYear\(\) - 15\)/.test(opts), '没有 15 年阈值');
  assert.ok(/typeof u\.createdAt === 'number' && u\.createdAt > c\.accCut/.test(opts), '不足 N 年口径不一致');
  assert.ok(/typeof u\.createdAt === 'number' && u\.createdAt < c\.oldCut/.test(opts), '超过 15 年口径不一致');
});

t('互斥条件给出提示，而不是静默空白', () => {
  assert.ok(/不可能同时成立/.test(opts), '缺少互斥提示');
});

t('旧结果没有注册时间时仍给出重新扫描指引', () => {
  assert.ok(/这批结果里没有注册时间/.test(opts), '缺少旧数据提示');
  assert.ok(/请点「开始检测」重新扫一次/.test(opts), '缺少重新扫描指引');
});

t('版本已升到 1.9.101', () => {
  const mf = JSON.parse(read('manifest.json'));
  const V = mf.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺少当前版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
