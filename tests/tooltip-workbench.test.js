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
const cycAt = wb.indexOf('function mePayoutCountdownHtml'); // 第十三批轨A：倒计时抽函数
const cycSeg = wb.slice(cycAt, cycAt + 1600);

t('距下次发放日历贴纸悬浮卡为倒计时明细，无独立进度段', () => {
  assert.ok(cycSeg.includes('xwb-paycal') && cycSeg.includes('payout-count'), '贴纸+悬浮卡');
  assert.ok(cycSeg.includes('下次发放日 − 今天'), '日历倒计时 tip 原版字段');
  assert.ok(!wb.includes('const cycleHtml') && !wb.includes('xwb-segs'), '无独立进度段');
});

t('图例「整期预估 ?」仍用 renderEstInfo', () => {
  const legendAt = wb.indexOf('const qbtn =');
  const legendSeg = wb.slice(legendAt, legendAt + 900);
  assert.ok(legendSeg.includes('renderEstInfo()'), '整期预估保留三步算式');
  assert.ok(!legendSeg.includes('renderEstBasis()'), '整期预估未换成简表');
});

t('renderEstBasis 死代码已删（r9，日历贴纸 tip 已由 metricDetailHtml 倒计时明细取代）', () => {
  assert.ok(!wb.includes('function renderEstBasis()'));
});

t('renderEstInfo 三步算式（原版 renderCalc 标题 + 公式 + ①②③）', () => {
  const at = wb.indexOf('function renderEstInfo()');
  const seg = wb.slice(at, at + 6000);
  assert.ok(!seg.includes('xwb-est-head') && seg.includes('下次收益是怎么估出来的'), '原版标题行');
  assert.ok(seg.includes('xwb-calc-f') && seg.includes('xwb-calc-t'), '算式样式');
});

t('「N 天」不用蓝色 #1d9bf0（xwb-cyc-row 死样式已删 r9，现行 xwb-paycal-days）', () => {
  const m = css.match(/\.xwb-paycal-days\{([^}]+)\}/);
  assert.ok(m, '存在 .xwb-paycal-days 规则');
  assert.ok(!m[1].includes('#1d9bf0'), '不是蓝色');
  assert.ok(!css.includes('.xwb-cyc-row'), '死样式已清');
});

console.log('\n=== v1.9.203 tooltip 专项：' + pass.length + ' 通过 / 0 失败 ===');
