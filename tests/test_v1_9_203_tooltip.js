/* v1.9.203：两处 tooltip 严格分工 + N 天文字颜色。
 * - 距下次发放 ⓘ → 估算依据简表（renderEstBasis）
 * - 整期预估 ⓘ → 三步算式（renderEstInfo）保持不变
 * - 「N 天」用默认文字色，不是蓝色链接色 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const wb = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src/workbench.css'), 'utf8');
const pass = [];
function t(name, fn) { try { fn(); pass.push(name); console.log('  ✓ ' + name); } catch (e) { console.log('  ✗ ' + name + ' — ' + e.message); process.exitCode = 1; } }
console.log('=== v1.9.203 tooltip 分工与 N 天颜色 ===');

// 距下次收益发放已整合进本期曝光头部日历贴纸，悬浮卡为倒计时明细
const cycAt = wb.indexOf('const payoutCountdownHtml');
const cycSeg = wb.slice(cycAt, cycAt + 1600);

t('距下次发放日历贴纸悬浮卡为倒计时明细，无独立进度段', () => {
  assert.ok(cycSeg.includes('xwb-paycal') && cycSeg.includes('payout-count'), '贴纸+悬浮卡');
  assert.ok(cycSeg.includes('renderEstBasis()'), 'v1.9.260 tip 估算依据字段');
  assert.ok(!wb.includes('const cycleHtml') && !wb.includes('xwb-segs'), '无独立进度段');
});

t('图例「整期预估 ?」仍用 renderEstInfo', () => {
  const legendAt = wb.indexOf("'<div class=\"xwb-barlegend\"");
  const legendSeg = wb.slice(legendAt, legendAt + 900);
  assert.ok(legendSeg.includes('renderEstInfo()'), '整期预估保留三步算式');
  assert.ok(!legendSeg.includes('renderEstBasis()'), '整期预估未换成简表');
});

t('renderEstBasis 逐行对齐参考：6 个字段 + 底部说明', () => {
  const at = wb.indexOf('function renderEstBasis()');
  const end = wb.indexOf('function renderEstInfo()', at);
  const seg = wb.slice(at, end);
  ['估算依据', '下次发放对应', '本期蓝V曝光', '每千次认证曝光', '单价区间', '校准依据', '数据截至', '估算仅供参考，以 X 实际发放为准']
    .forEach((k) => assert.ok(seg.includes(k), '含 ' + k));
  assert.ok(seg.includes('xwb-tip-tt') && seg.includes('xwb-tip-tr') && seg.includes('xwb-tip-tn'), '标题/行/说明三段结构');
  assert.ok(seg.includes('class="hl"'), '蓝V曝光与单价用 hl 高亮');
});

t('renderEstInfo 三步算式（原版 renderCalc 标题 + 公式 + ①②③）', () => {
  const at = wb.indexOf('function renderEstInfo()');
  const seg = wb.slice(at, at + 6000);
  assert.ok(!seg.includes('xwb-est-head') && seg.includes('下次收益是怎么估出来的'), '原版标题行');
  assert.ok(seg.includes('xwb-calc-f') && seg.includes('xwb-calc-t'), '算式样式');
});

t('「N 天」用 var(--fg)（浅色黑/深色白），不是蓝色 #1d9bf0', () => {
  const m = css.match(/\.xwb-cyc-row b\{color:([^}]+)\}/);
  assert.ok(m, '存在 .xwb-cyc-row b 规则');
  assert.ok(m[1].includes('var(--fg)'), '用默认文字色');
  assert.ok(!m[1].includes('#1d9bf0'), '不是蓝色');
});

console.log('\n=== v1.9.203 tooltip 专项：' + pass.length + ' 通过 / 0 失败 ===');
