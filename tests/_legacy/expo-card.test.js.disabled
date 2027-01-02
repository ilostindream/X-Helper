// 本期曝光卡对齐商店版 0.1.22（view.js:1159-1492 / styles.js:1055-1165）
const fs = require('fs'); const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
const readDash = () => fs.readFileSync('src/earnings-dashboard-core.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, e.message); } };
t('占比条 inside 阈值与 passed 白游标', () => {
  assert.ok(js.includes('const inside = pctW >= 22'));
  assert.ok(js.includes("pctW >= avgX ? ' passed'"));
  assert.ok(css.includes('.xwb-rbar-track{position:relative;height:18px'));
  assert.ok(css.includes('.xwb-rbar-avg.passed{border-color:#fff;opacity:.9}'));
  assert.ok(css.includes('.xwb-rbar-out{'));
});
t('曲线几何与归一化原值', () => {
  assert.ok(js.includes('const W = 260, H = 44, PAD_T = 5, PAD_B = 41, X_PAD = 4'));
  assert.ok(js.includes('Math.max(0.2, Math.ceil(maxShare * 20) / 20)'));
  assert.ok(js.includes('maxImp * 1.08'));
  assert.ok(js.includes('const avgY = PAD_B - (0.1 / yMax) * spanY'));
  assert.ok(!js.slice(js.indexOf('function svgShare'), js.indexOf('function renderShareDayTip')).includes('waveMean'));
});
t('三线颜色宽度渐变原值', () => {
  assert.ok(js.includes('stroke="rgba(83,100,113,.32)" stroke-width="1.1"'));
  assert.ok(js.includes('stroke="#7764c4" stroke-width="1.3" stroke-dasharray="4 3"'));
  assert.ok(js.includes('stroke="#1d9bf0" stroke-width="1.8"'));
  assert.ok(js.includes('stop-opacity="0.22"') && js.includes('stop-opacity="0.01"'));
  assert.ok(js.includes('stroke-dasharray="2.5 3"'));
});
t('今日实时 syncedAt 只认概览同步时刻', () => {
  assert.ok(readDash().includes('syncedAt: Number(meta.overviewUpdatedAt) || 0'), 'S2-16 assemble syncedAt 只认概览时刻');
});
t('逐元素悬浮原版字段', () => {
  assert.ok(js.includes('function expoPeriodTip') && js.includes('function expoMetricTip') && js.includes('function expoShareTip'));
  assert.ok(js.includes('data-xwb-tip="expo-total"') && js.includes('data-xwb-tip="expo-verified"') && js.includes('data-xwb-tip="expo-share"'));
  assert.ok(!js.includes('data-xwb-tip="expo" tabindex'), '整卡 tip 已撤');
  assert.ok(js.includes('function renderLiveEstTip') && js.includes('function renderWeekTip'));
  assert.ok(js.includes('今日发布 · 共'));
  assert.ok(css.includes('.xwb-tip-layer.show{pointer-events:auto}'));
});
t('贴纸/占比/图标/箭头整段原版结构且无通用覆盖源', () => {
  assert.ok(js.includes('<div class="xwb-paycal"') && js.includes('xwb-expo-top') && js.includes('xwb-expo-k'));
  assert.ok(!css.includes('.xwb-expo-h') && !css.includes('.xwb-expo-grid span{'));
  assert.ok(css.includes('.xwb-expo-grid>div>span{color:var(--mute);font-size:11px'));
  assert.ok(css.includes('.xwb-paycal + .xwb-expo-grid{margin-top:clamp(6px,290px - 100%,23px)}'));
  assert.ok(css.includes('.xwb-expo-vlabel svg{width:13px;height:13px'));
  assert.ok(js.includes('width="13" height="13" aria-hidden="true" style="flex:none"'));
  assert.ok(!css.includes('.xwb-rbar-track{background:#cfd9de}'), '占比轨道原版透明无灰底');
  assert.ok(css.includes('.xwb-delta{color:var(--change-color,var(--mute));font-size:11.5px;font-weight:650'));
});
console.log(`结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
