// v1.9.80 回归：关系手帐筛选新增「注册超过 10 年 / 15 年」
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('src/options.html');
const opts = read('src/options.js');
const mut = read('src/mutual.js');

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

t('设置页出现「注册超过 10 年 / 15 年」两个复选框', () => {
  assert.ok(/id="mutFOld10y"[^>]*>\s*注册超过 10 年/.test(html), '缺少 10 年选项');
  assert.ok(/id="mutFOld15y"[^>]*>\s*注册超过 15 年/.test(html), '缺少 15 年选项');
});

t('verify 初始状态含 old10y / old15y 均为 false', () => {
  assert.ok(/let verify = \{[^}]*old10y:\s*false/.test(opts), '缺少 old10y');
  assert.ok(/let verify = \{[^}]*old15y:\s*false/.test(opts), '缺少 old15y');
});

t('两个复选框都绑定了 change 事件', () => {
  assert.ok(/\['mutFOld10y', 'old10y'\]/.test(opts), 'mutFOld10y 未绑定');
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
// 与实现同一套日历算法算切点，避免时区/闰年差异让断言变脆
function cutOf(ts, years) {
  const d = new Date(ts);
  d.setFullYear(d.getFullYear() - years);
  return d.getTime();
}
const NOW = Date.parse('2026-11-19T00:00:00.000Z');
const CUT15 = cutOf(NOW, 15);
const CUT10 = cutOf(NOW, 10);
const DAY = 86400000;
const ids = (l) => l.map((u) => u.id).join(',');
// id 之间是子串关系（edge15 / edge15Old），必须整段精确匹配
const has = (got, id) => (',' + got + ',').indexOf(',' + id + ',') >= 0;

const list = [
  { id: 'ancient', createdAt: Date.parse('2008-03-01T00:00:00.000Z') },
  { id: 'y15', createdAt: Date.parse('2011-01-01T00:00:00.000Z') },
  { id: 'y12', createdAt: Date.parse('2014-01-01T00:00:00.000Z') },
  { id: 'edge15Old', createdAt: CUT15 - 1 },
  { id: 'edge15', createdAt: CUT15 },
  { id: 'edge15New', createdAt: CUT15 + 1 },
  { id: 'edge10Old', createdAt: CUT10 - 1 },
  { id: 'edge10', createdAt: CUT10 },
  { id: 'edge10New', createdAt: CUT10 + 1 },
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
  assert.ok(!has(got, 'edge15'), '恰好 15 年应排除');
  assert.ok(has(got, 'edge15Old'), '早 1ms 应保留');
  assert.ok(!has(got, 'edge15New'), '晚 1ms 应排除');
});

t('注册超过 10 年：10~15 年之间的老号都算', () => {
  const f = makeFilter();
  const got = ids(f(list, { old10y: true }, NOW));
  assert.strictEqual(got, 'ancient,y15,y12,edge15Old,edge15,edge15New,edge10Old');
  assert.ok(has(got, 'y12'), '12 年前的号应在 10 年结果里');
  assert.ok(!has(got, 'fresh'), '新号不该入选');
});

t('10 年边界：恰好 10 年整排除，早 1ms 保留', () => {
  const f = makeFilter();
  const got = ids(f(list, { old10y: true }, NOW));
  assert.ok(!has(got, 'edge10'), '恰好 10 年应排除');
  assert.ok(has(got, 'edge10Old'), '早 1ms 应保留');
  assert.ok(!has(got, 'edge10New'), '晚 1ms 应排除');
});

t('注册时间未知（null / 缺字段）一律排除', () => {
  const f = makeFilter();
  const got = ids(f(list, { old10y: true, old15y: true }, NOW));
  assert.ok(!has(got, 'unk'), 'null 被误留');
  assert.ok(!has(got, 'miss'), '缺字段被误留');
});

t('不勾选时完全不影响结果', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, {}, NOW)),
    'ancient,y15,y12,edge15Old,edge15,edge15New,edge10Old,edge10,edge10New,fresh,unk,miss');
});

t('10 年与 15 年同勾取更严格的 15 年', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { old10y: true, old15y: true }, NOW)),
    ids(f(list, { old15y: true }, NOW)));
});

t('与「注册不足 1 年」互斥：同勾结果必为空', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(list, { acc1y: true, old10y: true }, NOW)), '');
  assert.strictEqual(ids(f(list, { acc1y: true, old15y: true }, NOW)), '');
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
    { id: 'd1', detectedAt: NOW - 1 * DAY },
    { id: 'd29', detectedAt: NOW - 29 * DAY },
    { id: 'd30', detectedAt: NOW - 30 * DAY },
    { id: 'd31', detectedAt: NOW - 31 * DAY }
  ];
  assert.strictEqual(ids(f(l, 30, NOW)), 'd1,d29,d30');
});

t('时段看的是记录进入结果集的时间，不是注册时间', () => {
  const f = makePeriod();
  const l = [{ id: 'oldAcc', createdAt: Date.parse('2009-01-01T00:00:00.000Z'), detectedAt: NOW - 1 * DAY }];
  assert.strictEqual(ids(f(l, 30, NOW)), 'oldAcc');
});

console.log('\n== 4. 设置页口径与提示 ==');

t('options.js 用日历法减年，阈值由勾选项取最大', () => {
  assert.ok(/od\.setFullYear\(od\.getFullYear\(\) - oldYears\)/.test(opts), '设置页没有日历法减年');
  assert.ok(/if \(o\.old10y\) oldYears = Math\.max\(oldYears, 10\)/.test(opts), '设置页没有 10 年阈值');
  assert.ok(/if \(o\.old15y\) oldYears = Math\.max\(oldYears, 15\)/.test(opts), '设置页没有 15 年阈值');
  assert.ok(/typeof u\.createdAt === 'number' && u\.createdAt < oldCut/.test(opts), '设置页判断口径不一致');
});

t('两个注册条件互斥时给出提示，而不是静默空白', () => {
  assert.ok(/不可能同时成立/.test(opts), '缺少互斥提示');
});

t('旧结果没有注册时间时仍给出重新扫描指引', () => {
  assert.ok(/这批结果里没有注册时间/.test(opts), '缺少旧数据提示');
  assert.ok(/请点「开始检测」重新扫一次/.test(opts), '缺少重新扫描指引');
});

t('版本已升到 1.9.80', () => {
  const mf = JSON.parse(read('manifest.json'));
  const V = mf.version;
  assert.ok(/^1\.9\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺少当前版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
