/* E区：本期曝光口径对齐商店版 0.1.26 sincePayout/compareDays（view.js:533-583、
 * estimate.js:106-148）+ 目前累计悬浮 estimateTip accrual（view.js:1910-1970）。
 * Stone 截图场景：12.4 发放、12.18 下次发放、本期 12.2-12.15 总 39.8万 ↓28.7%、
 * 蓝V 4.3万 ↓53.7%；累计中 12.16 起 1 天蓝V 3,549、$1。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const DC = require('../src/earnings-dashboard-core.js');

const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const daily = {};
for (let i = 0; i < 14; i++) daily[add('2026-11-18', i)] = { imp: 558000 / 14, impV: 92900 / 14 };
for (let i = 0; i < 14; i++) daily[add('2026-12-02', i)] = { imp: 398000 / 14, impV: 43000 / 14 };
const pays = [{ date: '2026-12-04', amount: 160 }, { date: '2026-11-20', amount: 161.96 }];
const now = Date.parse('2026-12-17T05:39:00Z');
const bands = { mid: 0.3412, lo: 0.3, hi: 0.38, samples: [{}, {}], totalAmount: 321.96, totalImpV: 943495, mode: 'exact' };

// dataTo=12.15（截止日）：本期仍是封账期，不受官方下次发放日已滚到 1.1 影响
let ee = DC.earningsEstimate(daily, pays, now, bands, null, 3000, '2027-01-01', {}, 'Asia/Shanghai', {});
assert.strictEqual(ee.since.from, '2026-12-02');
assert.strictEqual(ee.since.cutoff, '2026-12-15');
assert.strictEqual(ee.since.payDate, '2026-12-18');
assert.strictEqual(Math.round(ee.since.total), 398000);
assert.strictEqual(Math.round(ee.since.verified), 43000);
assert.ok(Math.abs(ee.since.comparison.total.changePct + 0.287) < 0.001, '总曝光 ↓28.7%');
assert.ok(Math.abs(ee.since.comparison.verified.changePct + 0.537) < 0.001, '蓝V ↓53.7%');
assert.strictEqual(ee.since.comparison.total.previous, 558000);
assert.strictEqual(ee.since.days, 14);

// 官方日正常 12.18：预估窗口封账、累计中 12.16 起（daily 补 12.16 后）
const daily16 = Object.assign({}, daily, { '2026-12-16': { imp: 23000, impV: 3549 } });
ee = DC.earningsEstimate(daily16, pays, now, bands, null, 3000, '2026-12-18', {}, 'Asia/Shanghai', {});
assert.strictEqual(ee.from, '2026-12-02');
assert.strictEqual(Math.round(ee.impV), 43000);
assert.strictEqual(ee.accumulating.from, '2026-12-16');
assert.strictEqual(ee.accumulating.impV, 3549);
assert.strictEqual(ee.accumulating.covered, 1);
assert.strictEqual(Math.round(ee.accumulating.impV * bands.mid / 1000), 1, '目前累计 $1');
// dataTo 进 12.16 后原版 sincePayout 同步滚到新期（与原版源码一致），环比前移 14 天比 12.2
assert.strictEqual(ee.since.from, '2026-12-16');
assert.strictEqual(ee.since.total, 23000);
assert.strictEqual(ee.since.comparison.from, '2026-12-02');

// recent 未分认证只补总曝光、不进蓝V/占比分母（原版 extra 口径）
const s = DC.sincePayout({ daily, recent: { '2026-12-16': 99999 } }, pays, now, now);
assert.strictEqual(Math.round(s.total), 398000, 'recent 12.16 不在本期窗口 to=12.16 内');
const daily14 = Object.assign({}, daily); delete daily14['2026-12-15'];
const s2 = DC.sincePayout({ daily: daily14, recent: { '2026-12-15': 10000 } }, pays, now, now);
assert.strictEqual(s2.extra, 10000);
assert.strictEqual(s2.recentTo, '2026-12-15');
assert.ok(Math.abs(s2.share - s2.verified / (s2.total - s2.extra)) < 1e-9, '占比分母不含 extra');

// 本期缺一天 → compareDays 不给百分比（原版：任一天缺数据 return null）
const dailyHole = Object.assign({}, daily); delete dailyHole['2026-12-10'];
const s3 = DC.sincePayout({ daily: dailyHole, recent: {} }, pays, now, now);
assert.strictEqual(s3.comparison.total, null);
assert.strictEqual(s3.days, 13);
assert.strictEqual(s3.dailyLength, 14);

// 无发放记录 → since null（原版 sincePayout !last return null）
assert.strictEqual(DC.sincePayout({ daily, recent: {} }, [], now, now), null);

// UI 接线：本期曝光/mini/options 吃 since，accrual 悬浮为原版 estimateTip 格式
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
assert.ok(wb.includes('const totalViews = since ? since.total'), '本期总曝光吃 since');
assert.ok(wb.includes('cyc.since ? cyc.since.verified'), 'mini 本期蓝V吃 since');
assert.ok(wb.includes("title: t('目前累计'), value: tipMoney(mid, 0)"), '目前累计 detailTip');
assert.ok(wb.includes("summary: t('按已统计的曝光估算')"), 'accrual summary');
assert.ok(wb.includes("formula: t('本期蓝V曝光 × 每千次单价 ÷ 1000')"), 'accrual formula');
assert.ok(wb.includes('minimumFractionDigits: 2, maximumFractionDigits: 4'), '单价 $0.3412 四位');
assert.ok(wb.includes('since.comparison.total.changePct'), '环比 compareDays');
const opt = fs.readFileSync(path.join(__dirname, '..', 'src', 'options.js'), 'utf8');
assert.ok(opt.includes('ee.since?ee.since.total:ee.imp'), 'options 本期总曝光吃 since');

console.log('test_e_since_payout_align OK');
