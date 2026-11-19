// v1.9.93 回归：粉丝列表也要标蓝V
//   · 用户要求：粉丝列表里同样要标明蓝V
//   · 渲染层 v1.9.92 已让 followers 页签并排显示蓝V，真正漏的是**字段解析**：
//     蓝V 在不同接口/不同结构里位置不一样（顶层 / verification 嵌套 / v1.1 列表），
//     只认顶层就会出现「粉丝那一栏没蓝V」
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const inj = read('src/inject.js');
const opts = read('src/options.js');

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

// mutNorm 依赖 mutBio（简介解析），切片起点前移，否则 vm 里 ReferenceError
const NORM = slice(inj, 'function mutBio(L) {', 'function mutCollect(o, out, depth) {');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(NORM + '\nthis.__n = mutNorm;', ctx);
const norm = ctx.__n;

console.log('\n== 1. 三种结构的蓝V 都能认出来 ==');

t('GraphQL 新结构：顶层 is_blue_verified', () => {
  assert.strictEqual(norm({ rest_id: '1', is_blue_verified: true }).blue, true, '顶层蓝V没识别');
  assert.strictEqual(norm({ rest_id: '2', is_blue_verified: false }).blue, false);
});

t('GraphQL 旧结构：verification.is_blue_verified', () => {
  assert.strictEqual(norm({ rest_id: '3', verification: { is_blue_verified: true } }).blue, true,
    '嵌套蓝V没识别（粉丝列表缺蓝V 的根因）');
});

t('v1.1 列表接口：legacy 里的字段也认', () => {
  assert.strictEqual(norm({ rest_id: '4', legacy: { is_blue_verified: true } }).blue, true, 'legacy 蓝V没识别');
});

t('确实不是蓝V 的不许误标', () => {
  assert.strictEqual(norm({ rest_id: '5' }).blue, false, '无字段时误判成蓝V');
  assert.strictEqual(norm({ rest_id: '6', is_blue_verified: false }).blue, false);
});

t('企业认证（verified）与蓝V 分开记录', () => {
  const u = norm({ rest_id: '7', verification: { verified: true } });
  assert.strictEqual(u.verified, true, '认证没识别');
  assert.strictEqual(u.blue, false, '认证被误当成蓝V');
});

console.log('\n== 2. v1.1 备用通道不能把蓝V 压成 false ==');

t('is_blue_verified 缺字段时传 undefined，不传 false', () => {
  // 传 false 会阻断 mutNorm 的嵌套兜底，等于把蓝V 吃掉
  assert.ok(/is_blue_verified: \(typeof u\.is_blue_verified === 'boolean'\) \? u\.is_blue_verified : undefined/.test(inj),
    'v1.1 归一化把未知蓝V 写成了 false');
});

console.log('\n== 3. 粉丝页签真的会把蓝V 渲染出来 ==');

const TAG = slice(opts, 'function tagFor(u, t, cls) {', '// ===== v1.9.86');
const tctx = {};
vm.createContext(tctx);
// tagFor 里用到 esc()（蓝V 徽章的 title 转义），vm 上下文补一个最小实现
vm.runInContext('function esc(s){return String(s==null?"":s);}', tctx);
vm.runInContext(TAG + '\nthis.__t = tagFor;', tctx);
const tag = tctx.__t;
const CLS = { mutual: [{ id: 'm1' }], notback: [{ id: 'n1' }], idont: [{ id: 'i1' }] };

t('粉丝页：蓝V + 未回关对方 两个标签都在', () => {
  const h = tag({ id: 'i1', blue: true }, 'followers', CLS);
  assert.ok(h.indexOf('mut-vb') >= 0, '粉丝列表没标蓝V：' + h);
  assert.ok(h.indexOf('未回关对方') >= 0, '关系标签丢了：' + h);
});

t('粉丝页：蓝V + 互关 两个标签都在', () => {
  const h = tag({ id: 'm1', blue: true }, 'followers', CLS);
  assert.ok(h.indexOf('mut-vb') >= 0 && h.indexOf('互关') >= 0, '得到 ' + h);
});

t('非蓝V 的粉丝不显示蓝V', () => {
  assert.ok(tag({ id: 'i1' }, 'followers', CLS).indexOf('mut-vb') < 0, '把普通账号标成了蓝V');
});

t('企业认证在粉丝页也显示（没有蓝V 时）', () => {
  const h = tag({ id: 'i1', verified: true }, 'followers', CLS);
  assert.ok(h.indexOf('mut-vb gold') >= 0, '企业认证没显示（应为金色徽章）：' + h);
});

t('蓝V 用 X 官方徽章图形，不再是文字胶囊', () => {
  const h = tag({ id: 'i1', blue: true }, 'followers', CLS);
  assert.ok(/<svg class="mut-vb"/.test(h), '不是内联 SVG 徽章：' + h);
  assert.ok(/viewBox="0 0 22 22"/.test(h), '徽章尺寸不对：' + h);
  assert.ok(h.indexOf('>蓝V<') < 0, '还在用文字胶囊');
});

t('简介卡用同一枚徽章，不再是文字 ✓', () => {
  assert.ok(/vbIcon\('X 蓝V 认证'\)/.test(opts), '简介卡未用 vbIcon');
  assert.ok(opts.indexOf('mc-vf" title="蓝V认证">✓') < 0, '简介卡仍是文字勾');
});

console.log('\n== 4. 版本 ==');
t('版本已升到 1.9.93', () => {
  const man = JSON.parse(read('manifest.json'));
  const V = man.version;
  assert.ok(V >= '1.9.93', '版本未升: ' + V);
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), '弹窗更新说明缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
if (fail) process.exit(1);
