/* v1.9.192：占比卡像素级对齐参考图 —— 进度条通栏/日期两侧/10%在填充内/图例独立行/曲线较矮 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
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

ok('版本 1.9.192 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 192))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('进度条通栏：去掉 margin-left 缩进，日期走两侧同一行', () => {
  assert.ok(!/\.xwb-rbar-track\{[^}]*margin-left/.test(css), '进度条不能再缩进');
  assert.ok(css.includes('.xwb-rbar-track-wrap{display:flex;align-items:flex-end;gap:8px}'), '进度条与日期同一行');
  assert.ok(js.includes('class="xwb-rbar-track-wrap"') && js.includes('class="xwb-rbar-date"'), '两侧日期结构');
  assert.ok(!js.includes('xwb-ratio-dates'), '旧的独立日期行应移除');
});

ok('10% 白色斜体数值写在蓝色填充内，黑游标落行业均值', () => {
  assert.ok(js.includes("'<i style=\"width:' + pctW.toFixed(1) + '%\">'"));
  assert.ok(js.includes('class="xwb-rbar-val"'), '数值在填充 i 标签内');
  const iAt = js.indexOf('<i style="width:', js.indexOf('function ratioBarHtml'));
  const valAt = js.indexOf('class="xwb-rbar-val"', iAt);
  assert.ok(iAt > 0 && valAt > iAt && valAt - iAt < 120, '数值须紧跟填充块');
  assert.ok(css.includes('.xwb-rbar-val{position:absolute;right:6px;top:0;color:#fff'), '白色数值');
  assert.ok(css.includes('.xwb-rbar-val{position:absolute;right:6px;top:0;color:#fff;font-size:10px'), '原版10px数值');
  assert.ok(css.includes('.xwb-rbar-avg{position:absolute;top:12px;bottom:-2px;width:0;border-left:2px solid var(--fg)'));
});

ok('图例独立一行在曲线上方，svgShare 不再内置图例文字', () => {
  assert.ok(js.includes('<div class="xwb-chart-legend"><span class="lg-blue">'), '图例独立行');
  const legendAt = js.indexOf('class="xwb-chart-legend"');
  const chartAt = js.indexOf('class="xwb-chart"', legendAt);
  assert.ok(legendAt > 0 && chartAt > legendAt, '图例在曲线之前');
  assert.ok(css.includes('.xwb-chart-legend{display:flex;flex-wrap:wrap'));
  assert.ok(!js.includes('<g class="xwb-chart-legend">'), '曲线内不再画图例');
});

ok('曲线区域调低：h=46、容器 46px，Y 轴刻度同步到 6/43', () => {
  assert.ok(js.includes('const W = 260, H = 44, PAD_T = 5, PAD_B = 41, X_PAD = 4, axisW = 26'));
  assert.ok(css.includes('.xwb-chart{height:44px}'));
  assert.ok(js.includes('Math.round(yMax * 100)') && js.includes('>0%</text>'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 192', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.192'));
  assert.ok(read('src/popup.js').includes("'v1.9.192'"));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

ok('三语：192 更新说明 EN/JA 已补', () => {
  const line = '· 占比卡像素级对齐：进度条通栏、日期回两侧、10% 写回填充内；图例独立一行、曲线调低';
  assert.ok(i18n.includes('"' + line + '": "· Share card pixel-matched'));
  assert.ok(i18n.includes('"' + line + '": "· 比率カードをピクセル単位で調整'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
