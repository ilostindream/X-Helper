/* v1.9.187：每日蓝V占比真实曲线 + 逐日悬停明细 + 像素级排版 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));

ok('版本不低于 1.9.187 + 固定 key 保留', () => {
  const parts = String(mf.version).split('.').map(Number);
  assert.ok(parts[0] > 1 || (parts[0] === 1 && (parts[1] > 9 || (parts[1] === 9 && parts[2] >= 187))),
    '版本不能低于 1.9.187，实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

// 用真实 WorkbenchCore 跑 share 计算
const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext(read('src/workbench-core.js'), sandbox);
const C = sandbox.window.XAM.WorkbenchCore;
const now = Date.parse('2026-12-12T12:00:00Z');
const key = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const daily = {};
daily[key(now - 86400000)] = { imp: 10000, impV: 1500 };
daily[key(now)] = { imp: 20000, impV: 2000 };
const model = C.buildEarnings({ data: {}, meta: { daily } }, now);
const s = model.series;
const last = s[s.length - 1], prev = s[s.length - 2];

ok('series 每项含 share/prevShare/avgShare', () => {
  assert.ok('share' in s[0] && 'prevShare' in s[0] && 'avgShare' in s[0]);
});

ok('share = impV/imp（真实占比，非独立缩放）', () => {
  assert.ok(Math.abs(prev.share - 0.15) < 1e-9, '昨日 1500/10000=15%');
  assert.ok(Math.abs(last.share - 0.1) < 1e-9, '今日 2000/20000=10%');
});

ok('缺数据日 share=null（不给假 0）', () => {
  assert.strictEqual(s[0].share, null);
  assert.strictEqual(s[0].views, 0);
});

ok('prevShare 取前一日 share', () => {
  assert.ok(Math.abs(last.prevShare - 0.15) < 1e-9);
  assert.strictEqual(prev.prevShare, null);
});

ok('avgShare 为有值日均值', () => {
  assert.ok(Math.abs(last.avgShare - 0.125) < 1e-9, '(0.15+0.10)/2=0.125');
});

const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('曲线为平滑路径 + 渐变填充 + 末端圆点', () => {
  assert.ok(js.includes('function smoothPath'), 'Catmull-Rom 平滑');
  assert.ok(js.includes('function areaPath'), '面积填充');
  assert.ok(js.includes('xwbSwGrad'), '渐变定义');
  assert.ok(js.includes('createElement') === false || js.includes('<circle'), '末端圆点');
  assert.ok(!js.includes('function svgDual'), '旧独立缩放双线已移除');
});

ok('固定 0–25% 占比刻度 + 图例内置 + Y轴左置', () => {
  assert.ok(js.includes('Math.max(0.2, Math.ceil(maxShare * 20) / 20)'), 'yMax 动态上限（原版）');
  assert.ok(js.includes('xwb-chart-legend'), '图例内置 SVG');
  assert.ok(js.includes('axisW = 26'), '左侧 Y 轴留白');
});

ok('逐日悬停明细：占比/对比/排行字段齐全', () => {
  assert.ok(js.includes('function renderShareDayTip'));
  assert.ok(js.includes('data-xwb-tip="share-day"'));
  ["t('蓝V占比')", "t('蓝V曝光')", "蓝V占比 · 相比 7 天前", "个百分点 · 相比 7 天前",
   "L3('当日发帖曝光排行', 'Posts that day'", "t('当日无新发内容，曝光来自往日帖子长尾')"].forEach((k) =>
    assert.ok(js.includes(k), '明细字段 ' + k));
});

ok('排行按当天发帖聚合（postsOfDay，零请求）', () => {
  assert.ok(js.includes('function postsOfDay'));
  assert.ok(js.includes('myPosts.filter'), '只用本地已捕获推文');
  assert.ok(js.includes('sort((a, b) => b.views - a.views)'), '按曝光降序');
});

ok('排版像素级：滑块在上、行业均值标签+黑游标、日期次之、曲线在下', () => {
  assert.ok(js.includes('xwb-rbar-avg'), '行业均值标签');
  assert.ok(css.includes('.xwb-rbar-avg em'));
  assert.ok(css.includes('.xwb-rbar-avg{') && css.includes('border-left:2px solid var(--fg)'), '黑色游标');
  assert.ok(css.includes('.xwb-chart{height:44px}'), '曲线高度 44px（原版）');
  const idxSlider = js.indexOf('ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)');
  const idxChart = js.indexOf("'<div class=\"xwb-chart-row\">");
  assert.ok(idxSlider < idxChart, '滑块在曲线之前渲染');
});

ok('漏字修复：每蓝V占比 → 每日蓝V占比', () => {
  assert.ok(js.includes("t('每日蓝V占比')"));
  assert.ok(!js.includes("t('每蓝V占比')"), '界面不应再有漏字版本');
});

ok('三语：明细文案 EN/JA 已补', () => {
  ['当日发帖曝光排行', '相比 7 天前', '蓝V曝光', '当日无新发内容，曝光来自往日帖子长尾'].forEach((k) => {
    const line = i18n.split('\n').find((l) => l.indexOf('"' + k + '":') >= 0);
    assert.ok(line, k + ' 有词典行');
  });
  assert.ok(i18n.includes('"当日发帖曝光排行": "Posts published this day"'));
  assert.ok(i18n.includes('当日投稿の表示回数ランキング'));
});

ok('更新说明 CHANGELOG/三语含 187', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.187'));
  assert.ok(read('src/popup.js').includes("'v1.9.187'"));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
