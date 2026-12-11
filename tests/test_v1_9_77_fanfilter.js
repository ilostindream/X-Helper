// v1.9.77 回归：关系手帐筛选「粉丝少于 1万 / 1000 / 500」
// v1.9.98：原 5000/2000 阈值下调为 1000/500（内部 key ff5000/ff2000 沿用历史名）。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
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

console.log('\n== 1. UI 上有这两个选项 ==');

t('设置页出现「粉丝少于 1 万 / 1000 / 500」三个复选框', () => {
  assert.ok(/id="mutFF10k"[^>]*>\s*粉丝少于 1 万/.test(html), '缺少 1 万选项');
  assert.ok(/id="mutFF5k"[^>]*>\s*粉丝少于 1000/.test(html), '缺少 1000 选项');
  assert.ok(/id="mutFF2k"[^>]*>\s*粉丝少于 500/.test(html), '缺少 500 选项');
});

t('筛选区在 flex-wrap 容器里，新增项会自动换行不撑破', () => {
  const css = read('src/options.css');
  assert.ok(/\.mut-filters[^{]*\{[^}]*flex-wrap:\s*wrap/.test(css) || /\.mut-tabs[^{]*\{[^}]*flex-wrap:\s*wrap/.test(css),
    '筛选区没有 flex-wrap');
});

console.log('\n== 2. 状态与事件绑定 ==');

t('verify 初始状态包含三个新键', () => {
  assert.ok(/let verify = \{[^}]*ff10000:\s*false/.test(opts), '缺少 ff10000');
  assert.ok(/let verify = \{[^}]*ff5000:\s*false/.test(opts), '缺少 ff5000');
  assert.ok(/let verify = \{[^}]*ff2000:\s*false/.test(opts), '缺少 ff2000');
});

t('三个复选框都绑定了 change 事件', () => {
  assert.ok(/\['mutFF10k', 'ff10000'\]/.test(opts), 'mutFF10k 未绑定');
  assert.ok(/\['mutFF5k', 'ff5000'\]/.test(opts), 'mutFF5k 未绑定');
  assert.ok(/\['mutFF2k', 'ff2000'\]/.test(opts), 'mutFF2k 未绑定');
});

console.log('\n== 3. 过滤行为（vm 真跑） ==');

const PURE = slice(mut, 'function verifyCtx', 'function filterSort');
function makeFilter() {
  const ctx = { DAY: 86400000 };
  vm.createContext(ctx);
  vm.runInContext(PURE + '\nthis.__f = filterVerify;', ctx);
  return ctx.__f;
}
// v1.9.98：数据围绕新阈值 1000/500 设计，保持下方期望结果字符串不变
const users = [
  { id: 'a', followers: 100, blue: false, verified: false },
  { id: 'b', followers: 499, blue: false, verified: false },
  { id: 'c', followers: 500, blue: false, verified: false },
  { id: 'd', followers: 999, blue: false, verified: false },
  { id: 'e', followers: 1000, blue: false, verified: false },
  { id: 'f', followers: 50000, blue: false, verified: false },
  { id: 'g', followers: null, blue: false, verified: false }
];
const ids = (l) => l.map((u) => u.id).join(',');

t('不勾选时不影响结果（未知粉丝数也保留）', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(users, {}, 1e12)), 'a,b,c,d,e,f,g');
});

t('粉丝少于 1000：严格小于，等于 1000 被排除，未知被排除', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(users, { ff5000: true }, 1e12)), 'a,b,c,d');
});

t('粉丝少于 500：500 被排除', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(users, { ff2000: true }, 1e12)), 'a,b');
});

t('粉丝少于 1 万：等于 10000 被排除', () => {
  const f = makeFilter();
  const list = users.concat([{ id: 'h', followers: 9999 }, { id: 'i', followers: 10000 }]);
  assert.strictEqual(ids(f(list, { ff10000: true }, 1e12)), 'a,b,c,d,e,h');
});

t('勾多个时取最严格的 500', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f(users, { ff10000: true, ff5000: true, ff2000: true }, 1e12)), 'a,b');
  assert.strictEqual(ids(f(users, { ff10000: true, ff2000: true }, 1e12)), 'a,b');
});

t('粉丝筛选与认证筛选是「与」关系', () => {
  const f = makeFilter();
  const list = [
    { id: 'x', followers: 500, blue: true, verified: true },
    { id: 'y', followers: 500, blue: false, verified: false },
    { id: 'z', followers: 90000, blue: true, verified: true }
  ];
  assert.strictEqual(ids(f(list, { ff5000: true, blue: true }, 1e12)), 'x');
});

t('粉丝为 0 的账号算作小于阈值（会被保留）', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f([{ id: 'z0', followers: 0 }], { ff5000: true }, 1e12)), 'z0');
});

t('字符串型粉丝数不被误判为数字', () => {
  const f = makeFilter();
  assert.strictEqual(ids(f([{ id: 's', followers: '120' }], { ff5000: true }, 1e12)), '');
});

console.log('\n== 4. 设置页与核心库口径一致 ==');

t('options.js 用 Math.min 取最严格阈值', () => {
  assert.ok(/const fanCap = caps\.length \? Math\.min\.apply\(null, caps\) : 0/.test(opts), '设置页缺少 fanCap 逻辑');
  assert.ok(/if \(o\.ff10000\) caps\.push\(10000\)/.test(opts), '设置页没有 1 万阈值');
  assert.ok(/typeof u\.followers === 'number' && u\.followers < fanCap/.test(opts), '设置页没有排除未知粉丝数');
});

t('mutual.js 与设置页同样先套粉丝筛选再套认证筛选', () => {
  const fn = slice(mut, 'function verifyMatch', 'function filterVerify');
  assert.ok(fn.indexOf('c.cap') >= 0 && fn.indexOf('c.cap') < fn.indexOf('c.all'),
    '粉丝筛选应在认证维度之前生效');
});

t('列表行本身会显示粉丝数，便于核对筛选结果', () => {
  assert.ok(/t\(' · 粉丝 '\) \+ u\.followers/.test(opts), '行内没有粉丝数');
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
