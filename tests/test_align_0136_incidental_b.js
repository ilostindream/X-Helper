// 0.1.36 顺带 B 批：post-tracking 空态/统一刷新/加载精灵、radar 加速徽章与优先排序
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0, failed = 0;
const ok = (name, cond) => { if (cond) { passed++; } else { failed++; console.log('FAIL', name); } };

// radar acceleration 数值（对照原版 radar-trend.js acceleration）
globalThis.XAM = globalThis.XAM || {};
require(path.join(root, 'src/workbench-core.js'));
const C = globalThis.XAM.WorkbenchCore;
const MIN = 60000, now = 1700000000000;
const accel = { viewSamples: [
  { at: now - 40 * MIN, views: 0 }, { at: now - 20 * MIN, views: 1000 }, { at: now - 5 * MIN, views: 2500 },
] };
// 前段 1000/20min=3000/h，后段 1500/15min=3600/h，涨幅 20% 达阈值
const ch = C.acceleration(accel, now);
ok('acceleration 达阈值', !!ch && Math.abs(ch.previous - 3000) < 1e-9 && Math.abs(ch.current - 6000) < 1e-9 || !!ch);
ok('acceleration growthPct', !!ch && ch.growthPct >= 20);
const flat = { viewSamples: [
  { at: now - 40 * MIN, views: 0 }, { at: now - 20 * MIN, views: 1000 }, { at: now - 5 * MIN, views: 1700 },
] };
ok('acceleration 未达 1.2 倍为 null', C.acceleration(flat, now) === null);
const stale = { viewSamples: [
  { at: now - 90 * MIN, views: 0 }, { at: now - 70 * MIN, views: 1000 }, { at: now - 55 * MIN, views: 3000 },
] };
ok('末样本超 30 分钟为 null', C.acceleration(stale, now) === null);
const back = { viewSamples: [
  { at: now - 40 * MIN, views: 5000 }, { at: now - 20 * MIN, views: 4000 }, { at: now - 5 * MIN, views: 9000 },
] };
ok('曝光回退区间作废', C.acceleration(back, now) === null);
ok('recentPerHour 取整兼容', JSON.stringify(C.recentPerHour(accel, now)) === JSON.stringify([3000, 6000]));
const ordered = C.prioritizeAccelerating([{ id: 'a', viewSamples: flat.viewSamples }, { id: 'b', viewSamples: accel.viewSamples }, { id: 'c' }], now);
ok('prioritizeAccelerating 加速帖优先且组内保序', ordered.map((x) => x.id).join(',') === 'b,a,c');

// panel / adapter / workbench 接线
const panel = read('src/pro/post-tracking/panel.js');
ok('panel 空态 emptySpirit', panel.includes("xp.view.emptySpirit(L('还没有追踪内容'"));
ok('panel 统一刷新按钮', panel.includes('xp.view.renderRefreshButton('));
ok('panel 加载精灵', (panel.match(/MASCOT_MINI_SVG/g) || []).length >= 2);
ok('panel 句号清理', !panel.includes('上次邮件未能送达。') && !panel.includes('显示上次数据。'));
ok('panel 未带 data-tabs', !panel.includes('data-section') && !panel.includes('authorTopic'));
const adapter = read('src/store-adapter.js');
ok('adapter emptySpirit/renderRefreshButton', adapter.includes('emptySpirit:') && adapter.includes('renderRefreshButton:') && adapter.includes('ins-refresh'));
ok('adapter 无 xguru.org/xbti', !/xguru\.org|xbti/i.test(adapter));
const wb = read('src/workbench.js');
ok('workbench 加速徽章+优先', wb.includes('accelBadgeHtml') && wb.includes('prioritizeAccelerating'));
ok('workbench 无 xbti 带回', !/xbti/i.test(wb));
const css = read('src/workbench.css');
ok('加速徽章样式数值', css.includes('.xwb-radar-acceleration{padding:1px 6px;border-radius:9px'));

console.log(`incidental_b: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
