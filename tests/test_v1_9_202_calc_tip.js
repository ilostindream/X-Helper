/* v1.9.202：「整期预估 ⓘ」悬浮提示移植参考扩展 renderCalc（公式 + 三步算式） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const core = read('src/i18n-core.js');

ok('renderCalc 结构：标题 + 公式 + 三步 + 说明', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('下次收益是怎么估出来的'), '参考版标题');
  assert.ok(seg.includes('预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000'), '公式行');
  assert.ok(seg.includes('算单价：最近'), '第 1 步');
  assert.ok(seg.includes('本期蓝V曝光'), '第 2 步');
  assert.ok(seg.includes('相乘得出预估'), '第 3 步');
  assert.ok(seg.includes('按各期单价最低/最高算的区间'), '区间行');
  assert.ok(seg.includes('以 X 实际发放为准'), '参考版说明');
});

ok('历史粗估降级分支（method=history / 无单价）', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes("cyc.method === 'history'"), '识别历史粗估');
  assert.ok(seg.includes('预估 ≈ 最近几次发放金额的中间值'), '粗估文案');
  assert.ok(seg.includes('还缺少数据，暂时估不出来'), '缺数据空态');
});

ok('Step1 逐期样本行：发放日 + 区间 + 金额 ÷ 曝光', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('samples.map'), '遍历样本');
  assert.ok(seg.includes('（按已同步 ') && seg.includes(' 天推算）'), '覆盖不足标注');
  assert.ok(seg.includes('合计 ') && seg.includes(' × 1000'), '合计换算');
  assert.ok(seg.includes('每千次'), '单价结果');
});

ok('Step2 本期曝光：全期 / 日均外推两种口径', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('cyc.projected'), '按 projected 分支');
  assert.ok(seg.includes('本期已统计') && seg.includes(' 天'), '已统计天数');
  assert.ok(seg.includes('日均') && seg.includes('天，预计整期'), '日均外推');
  assert.ok(seg.includes('天合计'), '非外推时整期合计');
});

ok('Step3 相乘 + 已赚 + 区间', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('÷ 1000') && seg.includes('≈ '), '相乘结果');
  assert.ok(seg.includes('其中目前已赚'), '已赚行');
  assert.ok(seg.includes('按各期单价最低/最高算的区间'), '区间行');
});

ok('ⓘ 两处入口都接新提示，且浮层用 wide 宽度', () => {
  assert.ok(wb.includes('renderEstInfo()'), '有调用');
  assert.ok(wb.includes("['est', 'est-full'"), 'wide 判断含 est');
});

ok('移植参考 calc-* 样式（含蓝色圆序号、虚线分隔、深色模式）', () => {
  for (const c of ['.xwb-calc-f', '.xwb-calc-s', '.xwb-calc-t em', '.xwb-calc-r.sum']) {
    assert.ok(css.includes(c), '缺样式 ' + c);
  }
  assert.ok(css.includes('background:#1d9bf0'), '蓝色圆序号');
  assert.ok(css.includes('border-top:1px dashed'), '虚线分隔');
  assert.ok(css.includes('.xwb-tip-layer .xwb-calc-r.sum b{color:#1d9bf0}'), '深色模式适配');
});

ok('新文案三语齐全（EN/JA 词条数一致）', () => {
  const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const keys = ['下次收益是怎么估出来的', '周二截止', '本期蓝V曝光', '每千次',
    '算单价：最近', '相乘得出预估', '其中目前已赚', '按各期单价最低/最高算的区间',
    '预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000'];
  assert.strictEqual(Object.keys(ctx.EN).length, Object.keys(ctx.JA).length, '词条数一致');
  for (const k of keys) {
    assert.ok(k in ctx.EN, 'EN 缺 ' + k);
    assert.ok(k in ctx.JA, 'JA 缺 ' + k);
  }
});

console.log('\n' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
