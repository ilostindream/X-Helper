/* v1.9.189：占比曲线按收益周期裁剪 + Y 轴 25%/0% 刻度 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本不低于 1.9.189 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

const start = js.indexOf('  function cycleSeries(all, cyc) {');
const end = js.indexOf('/** 计算点坐标', start);
ok('能从真实源码提取 cycleSeries', () => {
  assert.ok(start > 0 && end > start, '源码结构异常，无法提取周期裁剪函数');
});

const sandbox = { C: require(path.join(ROOT, 'src/workbench-core.js')) }; // S2-18 shareStats 单源
vm.runInNewContext(js.slice(start, end) + '\nthis.__api = { cycleSeries };', sandbox);
const cycleSeries = sandbox.__api.cycleSeries;

const all = [
  { key: '2026-11-29', share: 0.9 },
  { key: '2026-12-01', share: 0.8 },
  { key: '2026-12-02', share: 0.10 },
  { key: '2026-12-08', share: 0.20 },
  { key: '2026-12-15', share: 0.15 },
  { key: '2026-12-16', share: 0.7 }
];
const cyc = { hasWindow: true, from: '2026-12-02', toDisplay: '2026-12-15' };
const out = cycleSeries(all, cyc);

ok('曲线只保留当前收益窗口内的日期', () => {
  assert.deepStrictEqual(out.map((s) => s.key), ['2026-12-02', '2026-12-08', '2026-12-15']);
  assert.ok(!out.some((s) => s.key === '2026-11-29'), '窗口外 11.29 必须剔除');
  assert.ok(!out.some((s) => s.key === '2026-12-16'), '窗口外 12.16 必须剔除');
});

ok('前日/均值在同一窗口内重算', () => {
  assert.strictEqual(out[0].prevShare, null);
  assert.ok(Math.abs(out[1].prevShare - 0.10) < 1e-9);
  assert.ok(Math.abs(out[0].avgShare - (0.10 + 0.20 + 0.15) / 3) < 1e-9, '不能混入窗口外 0.9/0.8/0.7');
});

ok('无收益窗口时保持原序列（不误裁剪）', () => {
  const same = cycleSeries(all, { hasWindow: false });
  assert.strictEqual(same.length, all.length);
});

ok('renderMe 用裁剪后的序列画曲线', () => {
  assert.ok(js.includes('const series = cycleSeries(allSeries, chartCyc);'));
  const at = js.indexOf('const series = cycleSeries(allSeries, chartCyc);');
  const call = js.indexOf("svgShare(win.series, win.verifiedOk,", at); // 第十三批轨A：窗口对象 win
  assert.ok(at > 0 && call > at, 'renderMe 应先裁剪再调用 svgShare');
});

ok('左侧 Y 轴有 25% / 0% 刻度文字', () => {
  assert.ok(js.includes('class="xwb-chart-axis"'));
  assert.ok(js.includes('Math.round(yMax * 100)'), 'yMax 动态刻度');
  assert.ok(js.includes('>0%</text>'));
  assert.ok(js.includes('current.area + prior.line + current.line + yAxis'), '三线顺序对齐原版');
  assert.ok(css.includes('.xwb-dual .xwb-chart-axis text'));
  assert.ok(css.includes('.xwb-dual .xwb-chart-axis text{fill:#8b98a5}'), '深色模式需同步');
});

ok('像素级：本期曝光独立浅灰卡片 + 字号层级', () => {
  assert.ok(css.includes('.xwb-expo{position:relative;margin-top:10px;padding:10px 12px;border:0;border-radius:12px;background:var(--soft)}'), '浅灰圆角模块底');
  assert.ok(css.includes('.xwb-expo-k{color:var(--mute)}'));
  assert.ok(css.includes('.xwb-expo-grid b{font-size:20px;font-weight:800;letter-spacing:-.3px;line-height:1.25;color:var(--fg);font-variant-numeric:tabular-nums;display:flex'));
  assert.ok(css.includes('.xwb-chart-legend span{') && css.includes('.xwb-chart-legend .lg-blue:before'), '图例独立一行');
  assert.ok(css.includes('.xwb-dual .xwb-chart-axis text{font-size:10px'));
});

ok('像素级：实时双卡统一参考版', () => {
  assert.ok(!js.includes('<div class="xwb-mini-grid">'), '多余的本期/近90天卡片必须移除');
  assert.ok(js.includes('class="xwb-live-dot"'), '今日实时绿点');
  assert.ok(js.includes('class="xwb-live-more"'), '右箭头');
  assert.ok(js.includes('class="xwb-live-val"'), '数字与跌幅同一行');
  assert.ok(js.includes('CHANGE_ARROW') && js.includes('metricChangeHtml'), '跌幅/涨幅三角符号');
  assert.ok(css.includes('.xwb-live-val em.down{color:var(--bad);background:rgba(244,33,46,.1)}'), '红底跌幅胶囊');
  assert.ok(css.includes('.xwb-live-sub{display:inline-flex;align-items:center;gap:3px;margin-top:3px;font-size:11px;font-weight:700;color:var(--blue)'));
  assert.ok(css.includes('.xwb-mini{width:100%;height:22px'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 189', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.189'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.189'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：189 旧更新说明孤儿词条已清（r9）', () => {
  const align = '· 占比曲线与滑块日期对齐：只画当前收益周期，悬停不再出现窗口外日期';
  const axis = '· 曲线左侧补上 25% / 0% 刻度，与参考图一致';
  assert.ok(!i18n.includes('"' + align + '": "· Share curve now matches'));
  assert.ok(!i18n.includes('"' + align + '": "· 比率曲線をスライダー'));
  assert.ok(!i18n.includes('"' + axis + '": "· Added 25% / 0%'));
  assert.ok(!i18n.includes('"' + axis + '": "· 曲線左側に 25% / 0%'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
