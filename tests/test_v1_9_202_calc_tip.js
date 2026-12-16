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

ok('结构：原版 renderCalc 标题 + 公式 + 三步 + 注脚（v1.9.260）', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 6000);
  assert.ok(!seg.includes('xwb-est-head') && seg.includes('下次收益是怎么估出来的'), '标题行无大数字头');
  assert.ok(seg.includes('预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000'), '公式行');
  assert.ok(seg.includes('算单价：最近 ') && seg.includes('相乘得出预估'), '三步');
  assert.ok(seg.includes('以 X 实际发放为准'), '注脚');
});

ok('历史粗估降级分支（method=history / 无单价）', () => {
  const at = wb.indexOf('function renderEstInfo');
  const seg = wb.slice(at, at + 6000);
  assert.ok(seg.includes("cyc.method === 'history'"), '识别历史粗估');
  assert.ok(seg.includes('预估 ≈ 最近几次发放金额的中间值'), '粗估文案');
  assert.ok(seg.includes('还缺少数据，暂时估不出来'), '缺数据空态');
});

ok('? 号恒渲染且 wide 只留 est（v1.9.260）', () => {
  assert.ok(wb.includes('renderEstInfo()'), '有调用');
  assert.ok(wb.includes("classList.toggle('wide', host.getAttribute('data-xwb-tip') === 'est' || host.getAttribute('data-xwb-tip') === 'share-day')"), 'wide 只留 est');
});

ok('移植参考 calc-* 样式（含蓝色圆序号、虚线分隔、深色模式）', () => {
  for (const c of ['.xwb-calc-f', '.xwb-calc-s', '.xwb-calc-t em', '.xwb-calc-r.sum']) {
    assert.ok(css.includes(c), '缺样式 ' + c);
  }
  assert.ok(css.includes('background:#1d9bf0'), '蓝色圆序号');
  assert.ok(css.includes('border-top:1px dashed'), '虚线分隔');
  assert.ok(css.includes('.xwb-tip-layer .xwb-calc-r.sum b{color:#6cc4ff;'), '黑底统一适配');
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
