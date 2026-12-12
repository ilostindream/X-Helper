/* v1.9.156 收益仪表盘纯计算层测试 */
'use strict';
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const sandbox = { module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/earnings-dashboard-core.js'), 'utf8'), sandbox);
const D = sandbox.module.exports;
const EC = require(path.join(ROOT, 'src/earnings-core.js'));

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ' (' + a + ' vs ' + b + ')');

const D0 = Date.UTC(2026, 11, 1);
const key = (ts) => new Date(ts).toISOString().slice(0, 10);
const mkDaily = (n, impV, imp) => {
  const o = {};
  for (let i = 0; i < n; i++) o[key(D0 + i * 86400000)] = { impV: impV(i), imp: imp ? imp(i) : impV(i) * 10 };
  return o;
};

t('导出齐全', () => {
  for (const f of ['dailyRows', 'payoutRows', 'payoutSeries', 'sumRange', 'deltaPct', 'dashboard', 'projectCycle', 'bars'])
    eq(typeof D[f], 'function', 'export ' + f);
});

t('dailyRows 归一化并排序、丢弃非法键', () => {
  const r = D.dailyRows({ 'bad': { impV: 1 }, '2026-12-03': { imp: 10, impV: 2 }, '2026-12-01': { imp: 5, impV: 1 } });
  eq(r.length, 2, 'two valid');
  eq(r[0].key, '2026-12-01', 'ascending');
  eq(r[1].impV, 2, 'value kept');
});

t('dailyRows 负值钳为 0、null 输入返回空', () => {
  eq(D.dailyRows(null).length, 0, 'null → []');
  eq(D.dailyRows({ '2026-12-01': { imp: -5, impV: -3 } })[0].impV, 0, 'clamped');
});

t('payoutRows 去重、降序、丢弃无效', () => {
  const p = D.payoutRows([
    { date: '2026-11-20', amount: 10 }, { date: '2026-12-04', amount: 30 },
    { date: '2026-11-20', amount: 10 }, { date: 'bad', amount: 99 }, { date: '2026-12-01', amount: -1 },
  ]);
  eq(p.length, 2, 'two valid');
  eq(p[0].date, '2026-12-04', 'newest first');
});

t('payoutSeries 时间正序且限长', () => {
  const p = [{ date: '2026-12-04', amount: 4 }, { date: '2026-12-03', amount: 3 }, { date: '2026-12-02', amount: 2 }];
  const s = D.payoutSeries(p, 2);
  eq(s.length, 2, 'cap 2');
  eq(s[0].date, '2026-12-03', 'oldest of the two first');
});

t('deltaPct 旧值为 0 返回 null，不编造', () => {
  eq(D.deltaPct(10, 0), null, 'no baseline');
  close(D.deltaPct(15, 10), 50, '+50%');
  close(D.deltaPct(5, 10), -50, '-50%');
});

t('dashboard 空数据诚实返回 hasData=false', () => {
  const m = D.dashboard(null, null, D0 + 20 * 86400000, null);
  eq(m.hasData, false, 'no data');
  eq(m.totalPaid, null, 'no paid');
  eq(m.today, null, 'no today');
  eq(m.last7, null, 'no last7');
});

t('dashboard 累计收益/期数/最近一期/均值', () => {
  const daily = mkDaily(20, (i) => 100 + i, (i) => (100 + i) * 10);
  const pays = [{ date: '2026-12-04', amount: 30 }, { date: '2026-11-20', amount: 10 }];
  const m = D.dashboard(daily, pays, D0 + 20 * 86400000, null);
  eq(m.hasData, true, 'has data');
  close(m.totalPaid, 40, 'total paid');
  eq(m.payoutCount, 2, 'count');
  eq(m.lastPayout.amount, 30, 'last payout');
  close(m.avgPayout, 20, 'avg');
  eq(m.series.length, 2, 'series');
});

t('dashboard 今日实时含对比', () => {
  const daily = mkDaily(3, (i) => [10, 20, 30][i], (i) => [100, 200, 300][i]);
  const m = D.dashboard(daily, [], D0 + 3 * 86400000, null);
  eq(m.today.key, '2026-12-03', 'latest day');
  eq(m.today.impV, 30, 'today impV');
  close(m.today.impVDeltaPct, 50, 'vs yesterday +50%');
});

t('dashboard 近7天/近90天与周期累计', () => {
  const daily = mkDaily(100, () => 100, () => 1000);
  const now = D0 + 100 * 86400000;
  const cyc = EC.cycleInfo(now);
  const m = D.dashboard(daily, [], now, cyc);
  eq(m.last7.impV, 700, '7d impV');
  eq(m.last7.perDay, 100, 'perDay');
  eq(m.last90.impV, 9000, '90d impV');
  eq(m.cycleViews.impV, D.sumRange(D.dailyRows(daily), cyc.startMs, Math.min(now, cyc.endMs), 'impV').sum, 'cycle acc');
  close(m.verifiedRatio, 0.1, 'ratio 10%');
});

t('dashboard 周期累计为 0 时不给假占比', () => {
  const daily = { '2020-01-01': { imp: 10, impV: 2 } };
  const cyc = EC.cycleInfo(D0);
  const m = D.dashboard(daily, [], D0, cyc);
  eq(m.verifiedRatio, null, 'no fake ratio');
});

t('projectCycle 用个人 RPM 区间外推整期', () => {
  const daily = mkDaily(100, () => 100, () => 1000);
  const now = D0 + 100 * 86400000;
  const cyc = EC.cycleInfo(now);
  const m = D.dashboard(daily, [], now, cyc);
  const bands = { lo: 1, mid: 2, hi: 3 };
  const p = D.projectCycle(m, bands, cyc);
  assert.ok(p, 'has projection');
  close(p.soFarMid, 2 * (m.cycleViews.impV / 1000), 'soFar uses accumulated only');
  assert.ok(p.projectedImpV >= p.accumulatedImpV, 'projected >= accumulated');
  assert.ok(p.mid >= p.lo && p.mid <= p.hi, 'mid within band');
});

t('projectCycle 无 bands / 无累计曝光 → null', () => {
  const daily = mkDaily(100, () => 100, () => 1000);
  const now = D0 + 100 * 86400000;
  const cyc = EC.cycleInfo(now);
  const m = D.dashboard(daily, [], now, cyc);
  eq(D.projectCycle(m, null, cyc), null, 'no bands');
  eq(D.projectCycle({ cycleViews: { impV: 0 } }, { lo: 1, mid: 2, hi: 3 }, cyc), null, 'no accumulated');
});

t('bars 相对高度合法且最小值不为 0', () => {
  const b = D.bars([{ date: '2026-12-01', amount: 0 }, { date: '2026-12-02', amount: 10 }]);
  eq(b.length, 2, 'two bars');
  eq(b[1].h, 1, 'max = 1');
  assert.ok(b[0].h > 0 && b[0].h < 1, 'zero still visible');
  eq(D.bars([]).length, 0, 'empty');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
