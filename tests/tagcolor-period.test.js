// v1.9.102 回归：关系标签配色统一 + 查询时段即时反馈
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const css = read('src/options.css');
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

console.log('\n== 1. 互关绿底 / 未回关红底（粉丝页与关注页统一） ==');

// 用 vm 真跑 tagFor
const TAG = slice(opts, 'function tagFor(u, t, cls) {', '// ===== v1.9.86');
const ctx = { String, Object, Array, console };
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(TAG + '\nthis.__t = tagFor;', ctx);
const tag = ctx.__t;
const CLS = { mutual: [{ id: 'm1' }, { id: 'm2' }], notback: [{ id: 'n1' }], idont: [{ id: 'i1' }] };

t('CSS 定义互关绿底样式 .mut-tag.ok', () => {
  assert.ok(/\.mut-tag\.ok\s*\{[^}]*background:#e6f7f0/.test(css), '缺互关绿底');
});

t('CSS 定义未回关红底样式 .mut-tag.real 且带背景', () => {
  assert.ok(/\.mut-tag\.real\s*\{[^}]*background:#fdecee/.test(css), '缺未回关红底');
});

t('粉丝页：互关绿底、未回关对方红底', () => {
  const mut = tag({ id: 'm1' }, 'followers', CLS);
  const nb = tag({ id: 'i1' }, 'followers', CLS);
  assert.ok(/mut-tag ok[^>]*>互关/.test(mut), '粉丝页互关不是绿底: ' + mut);
  assert.ok(/mut-tag real[^>]*>未回关对方/.test(nb), '粉丝页未回关对方不是红底: ' + nb);
});

t('关注页：互关绿底、对方未回关红底', () => {
  const mut = tag({ id: 'm1' }, 'following', CLS);
  const nb = tag({ id: 'n1' }, 'following', CLS);
  assert.ok(/mut-tag ok[^>]*>互关/.test(mut), '关注页互关不是绿底: ' + mut);
  assert.ok(/mut-tag real[^>]*>对方未回关</.test(nb), '关注页未回关不是红底: ' + nb);
});

t('我未回关对方页签：红底，与关注页未回关一致', () => {
  assert.ok(/mut-tag real[^>]*>未回关对方/.test(tag({ id: 'i1' }, 'idont', CLS)));
});

t('中性「未知」「—」保持无背景的默认灰', () => {
  const unk = tag({ id: 'x1', followedBy: null }, 'following', CLS);
  assert.ok(/class="mut-tag"/.test(unk), '未知被误加了配色: ' + unk);
  const dash = tag({ id: 'x2' }, 'mutual', CLS);
  assert.ok(/class="mut-tag"/.test(dash), '— 被误加了配色: ' + dash);
});

t('受限/封禁仍优先且保持黄色 warn 不被覆盖', () => {
  const s = tag({ id: 'm1', interstitial: 'suspended' }, 'followers', CLS);
  assert.ok(/mut-tag warn[^>]*>疑似封禁/.test(s), '受限标记被覆盖: ' + s);
});

console.log('\n== 2. 查询时段即时反馈 ==');

t('设置页有时段命中数元素（带口径说明）', () => {
  assert.ok(/id="mutPeriodCount"/.test(html), '缺时段反馈元素');
  assert.ok(/按账号首次进入本地列表的时间筛选/.test(html), '缺口径说明');
});

t('render 里按当前时段与命中数写入反馈文案', () => {
  const fn = slice(opts, 'function render() {', 'const total = Math.max');
  assert.ok(/mutPeriodCount/.test(fn), 'render 未写反馈');
  assert.ok(/r\.list\.length/.test(fn), '反馈未用筛选后命中数');
  assert.ok(/近.*d0.*天|label = /.test(fn), '反馈未带时段标签');
});

t('五个时段按钮齐全（1/3/7/30/全部）', () => {
  ['1', '3', '7', '30', '0'].forEach((v) =>
    assert.ok(html.indexOf('data-period="' + v + '"') >= 0, '缺时段 ' + v));
});

t('版本在各文档同步', () => {
  const V = JSON.parse(read('manifest.json')).version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式异常: ' + V);
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"));
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
