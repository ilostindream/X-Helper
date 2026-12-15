/* 整期预估 ? 悬浮：金额头+图标 / 预估区间 / 公式 / 两步算式 / 来源注（截图对齐） */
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

ok('结构：金额头 + 区间 + 公式 + 两步 + 来源', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('xwb-est-head') && seg.includes('xwb-est-coin'), '金额头+金币图标');
  assert.ok(seg.includes('MASCOT_MINI_SVG'), '精灵图标');
  assert.ok(seg.includes("t('整期预估')") && seg.includes("t('预估区间')"), '标题与区间');
  assert.ok(seg.includes('本期蓝V曝光 × 每千次单价 ÷ 1000'), '公式行');
  assert.ok(seg.includes('预计整期蓝V曝光'), '第 1 步');
  assert.ok(seg.includes('近 N 期参考单价'), '第 2 步');
  assert.ok(seg.includes('以 X 实际发放为准'), '来源说明');
});

ok('历史粗估降级分支（method=history / 无单价）', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes("cyc.method === 'history'"), '识别历史粗估');
  assert.ok(seg.includes('预估 ≈ 最近几次发放金额的中间值'), '粗估文案');
  assert.ok(seg.includes('还缺少数据，暂时估不出来'), '缺数据空态');
});

ok('Step1 预计整期曝光：已统计 ÷ 天数 × 整期天数，精确计数', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('exact(cyc.impV)') && seg.includes('covered') && seg.includes('days'), '外推算式');
  assert.ok(seg.includes('exact(projectedImpV)'), '预计整期精确值');
});

ok('Step2 参考单价：合计金额 ÷ 合计曝光 × 1000，四位小数', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.includes('tipMoney(cyc.totalAmount, 2)') && seg.includes('exact(cyc.totalImpV)'), '合计换算');
  assert.ok(seg.includes('toFixed(4)'), '单价四位小数');
  assert.ok(seg.includes("t('每千次')"), '每千次标签');
});

ok('区间行在公式上方', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 5200);
  assert.ok(seg.indexOf('xwb-est-range') < seg.indexOf('xwb-calc-f'), '区间先于公式');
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
  const keys = ['整期预估', '预估区间', '预计整期蓝V曝光', '近 N 期参考单价', '每千次',
    '本期蓝V曝光 × 每千次单价 ÷ 1000',
    '来源 X 收益页的发放记录和 X 数据分析的曝光量 以 X 实际发放为准。'];
  assert.strictEqual(Object.keys(ctx.EN).length, Object.keys(ctx.JA).length, '词条数一致');
  for (const k of keys) {
    assert.ok(k in ctx.EN, 'EN 缺 ' + k);
    assert.ok(k in ctx.JA, 'JA 缺 ' + k);
  }
});

console.log('\n' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
