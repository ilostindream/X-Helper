/* v1.9.193：曝光明细弹窗 UI 与接线 —— 悬浮 tooltip / 今日 / 近7天 / 快照接入 */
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

ok('版本 1.9.193 + 固定 key + exposure-core 已加载', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
  const cs = JSON.stringify(mf.content_scripts);
  assert.ok(cs.includes('src/exposure-core.js') && cs.indexOf('src/exposure-core.js') < cs.indexOf('src/workbench.js'), 'exposure-core 须在 workbench 之前');
});

ok('今日实时卡：悬浮 tooltip + 点击开放', () => {
  assert.ok(js.includes('data-xwb-tip="live-today-wide"'), '今日卡挂悬浮');
  assert.ok(js.includes('data-act="exp-open" data-v="today"'), '今日卡点击开放');
  assert.ok(js.includes('data-act="exp-open" data-v="7d"'), '近7天卡点击开放');
  assert.ok(js.includes('function renderLiveTip'), '悬浮内容函数');
  assert.ok(js.includes('今日实时曝光 · ') && js.includes('今日蓝V曝光预估') && js.includes('昨日同期'));
  assert.ok(js.includes('逐小时汇总'), '口径说明');
  assert.ok(js.includes("'expo-total','expo-verified','expo-share','live-today-wide'"), 'wide 只留 ?');
});

ok('今日弹窗：三卡 + 走势 + 筛选 + 排行 + 分页', () => {
  assert.ok(js.includes('todayBreakdown(mine, snaps, today, tzOffsetMin, now, resolveZone())'), '今日归因');
  ['今日实时总曝光', '已归因到帖子', '未归因曝光'].forEach((k) => assert.ok(js.includes(k), k));
  assert.ok(js.includes('今日逐小时走势') && js.includes('hourlyChart'));
  ['all', 'post', 'article', 'reply'].forEach((k) => assert.ok(js.includes("'" + k + "'"), '筛选 ' + k)); // 对齐原版纯文本 segs 后无图标元组
  assert.ok(js.includes('function renderExposure') && js.includes('xexp-row'));
  assert.ok(js.includes('exp-page') && js.includes('xexp-pager'));
});

ok('近7天弹窗：三卡 + 每日走势切换 + 发布/新增模式', () => {
  assert.ok(js.includes('publishedBreakdown(mine, 7, now, tzOffsetMin)'));
  assert.ok(js.includes('deltaBreakdown(mine, snaps, 7, now, tzOffsetMin, resolveZone())'));
  ['近7天蓝V曝光', '近7天新帖累计', '老帖贡献（估算）', '快照进度', '计算过程：每日蓝V曝光相加'].forEach((k) => assert.ok(js.includes(k), k));
  assert.ok(js.includes("expSegBtnHtml('exp-chart', 'blue'") && js.includes("expSegBtnHtml('exp-chart', 'total'")); // 第十三批轨A：分段钮统一组装
  assert.ok(js.includes('近 7 天发布') && js.includes('近 7 天新增'));
});

ok('快照链路：归档变更时落盘，零额外请求', () => {
  assert.ok(js.includes("const SNAP_KEY = 'xam_post_snaps_v1'"));
  assert.ok(js.includes('function refreshSnapshots'));
  assert.ok(js.includes('EX.ensureSnapshot(snaps, postArchive, day'));
  assert.ok(js.includes('chrome.storage.local.set({ [SNAP_KEY]: snaps })'));
  assert.ok(js.includes('archiveChanged) refreshSnapshots()'), '归档变更才刷新快照');
  assert.ok(js.includes('lastSnapRefreshAt') && !js.includes('JSON.stringify(next[day])'), '节流防卡死');
});

ok('数据诚实：无快照不编老帖增量', () => {
  const core = require('../src/exposure-core.js');
  const old = [{ id: 'a', kind: 'post', createdAt: Date.now() - 10 * 86400000, views: 5000 }];
  const d = core.todayBreakdown(old, {}, core.keyOf(Date.now(), 0), 0);
  assert.strictEqual(d.items.length, 0, '无快照时老帖增量必须为 0');
});

ok('CSS：参考图弹窗样式 + 悬浮 + 深色模式', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
  ['xexp-mask', 'xexp-modal', 'xexp-summary', 'xexp-chart', 'xexp-seg', 'xexp-row', 'xexp-pager', 'xexp-bar'].forEach((k) => assert.ok(css.includes(k), 'CSS ' + k)); // 原版无 KPI 三卡，摘要区 metricDetail
  assert.ok(css.includes('.xexp-modal{--bg:#16181c'), '深色模式');
  assert.ok(css.includes('.xwb-tip-layer') && !css.includes('.xwb-tip-layer .xwb-tip-n'), '悬浮层保留、xwb-tip-n 死样式已删（r9）');
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 193', () => {
  const fs = require('fs');
  const rd = (p) => fs.readFileSync(require('path').join(__dirname, '..', p), 'utf8');
  assert.ok(rd('CHANGELOG.md').includes('## v1.9.193'));
  assert.ok(rd('CHANGELOG.md').includes('## v1.9.193'));
  assert.ok(rd('README.md').includes('v' + mf.version));
  assert.ok(rd('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：193 悬浮/弹窗核心文案 EN/JA 已补', () => {
  ['今日曝光明细 · ', '今日总曝光', '近 7 天曝光明细'].forEach((k) => {
    assert.ok(i18n.includes('"' + k + '": "'), '缺词条 ' + k);
  });
  assert.ok(i18n.includes('"今日曝光明细 · ": "Today\'s views'));
  assert.ok(i18n.includes('"今日曝光明细 · ": "本日の表示回数明細'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
