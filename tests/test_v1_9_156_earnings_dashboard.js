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
  for (const f of ['dailyRows', 'payoutRows', 'payoutSeries', 'sumRange', 'deltaPct', 'dashboard', 'projectCycle', 'estimateNext',
    'addDays', 'cycleWindow', 'currentWindow', 'rangeStats', 'estimateWindow', 'earningsEstimate', 'bars'])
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

t('estimateNext 有 RPM 区间 → kind=rpm 且给出 lo/mid/hi', () => {
  const daily = mkDaily(100, () => 100, () => 1000);
  const now = D0 + 100 * 86400000;
  const cyc = EC.cycleInfo(now);
  const m = D.dashboard(daily, [], now, cyc);
  const e = D.estimateNext(m, { lo: 1, mid: 2, hi: 3 }, [], cyc, null);
  eq(e.kind, 'rpm', 'kind');
  assert.ok(e.lo <= e.mid && e.mid <= e.hi, 'ordered band');
  assert.ok(e.mid > 0, 'nonzero');
  assert.ok(e.projectedImpV >= e.soFarMid, 'projected present');
});

t('estimateNext 无 RPM → 退到历史到账中位数，不伪造区间', () => {
  const daily = mkDaily(100, () => 100, () => 1000);
  const now = D0 + 100 * 86400000;
  const cyc = EC.cycleInfo(now);
  const m = D.dashboard(daily, [], now, cyc);
  const pays = [{ date: '2026-12-04', amount: 30 }, { date: '2026-11-20', amount: 10 }, { date: '2026-11-06', amount: 20 }];
  const e = D.estimateNext(m, null, pays, cyc, null);
  eq(e.kind, 'history', 'kind');
  close(e.mid, 20, 'median of 10/20/30');
  eq(e.lo, null, 'no fake lo');
  eq(e.hi, null, 'no fake hi');
});

t('estimateNext 传入 fallback 优先使用，且记录 sampleCount', () => {
  const daily = mkDaily(10, () => 100, () => 1000);
  const cyc = EC.cycleInfo(D0 + 10 * 86400000);
  const m = D.dashboard(daily, [], D0 + 10 * 86400000, cyc);
  const e = D.estimateNext(m, null, [], cyc, { mid: 42.5, sampleCount: 3 });
  eq(e.kind, 'history', 'kind');
  close(e.mid, 42.5, 'explicit fallback');
  eq(e.sampleCount, 3, 'sampleCount');
});

t('estimateNext 无校准无到账 → kind=none，全部为 null', () => {
  const daily = mkDaily(10, () => 100, () => 1000);
  const cyc = EC.cycleInfo(D0 + 10 * 86400000);
  const m = D.dashboard(daily, [], D0 + 10 * 86400000, cyc);
  const e = D.estimateNext(m, null, [], cyc, null);
  eq(e.kind, 'none', 'kind');
  eq(e.mid, null, 'no number');
  eq(e.lo, null, 'no lo');
  eq(e.hi, null, 'no hi');
});

t('estimateNext 偶数期取中位均值', () => {
  const daily = mkDaily(10, () => 100, () => 1000);
  const cyc = EC.cycleInfo(D0 + 10 * 86400000);
  const m = D.dashboard(daily, [], D0 + 10 * 86400000, cyc);
  const pays = [{ date: '2026-12-04', amount: 40 }, { date: '2026-11-20', amount: 20 }];
  const e = D.estimateNext(m, null, pays, cyc, null);
  close(e.mid, 30, 'mean of 20/40');
});

t('cycleWindow 发放日 P → [P-16, P-2) 共 14 天', () => {
  const w = D.cycleWindow('2026-12-18');
  eq(w.from, '2026-12-02', 'P-16');
  eq(w.to, '2026-12-16', 'P-2 半开上界');
  eq(D.addDays(w.to, -1), '2026-12-15', '显示截止到 P-3');
  close((Date.parse(w.to) - Date.parse(w.from)) / 86400000, 14, '14 days');
});

t('currentWindow 按 14 天步进定位正在累计的那一期', () => {
  const w = D.currentWindow('2026-12-04', '2026-12-12');
  eq(w.payDate, '2026-12-18', 'next payout');
  eq(w.from, '2026-12-02', 'window from');
  const w2 = D.currentWindow('2026-11-20', '2026-12-12');
  eq(w2.payDate, '2026-12-18', 'steps to current');
  eq(D.currentWindow(null, '2026-12-12'), null, 'no last payout');
});

t('rangeStats 统计窗口内曝光、覆盖天数与最后记录日', () => {
  const daily = mkDaily(20, () => 100, () => 1000);
  const r = D.rangeStats(D.dailyRows(daily), '2026-12-02', '2026-12-16', 'impV');
  eq(r.days, 14, '14 days');
  eq(r.covered, 14, 'all covered');
  eq(r.sum, 1400, '100 × 14');
  eq(r.lastKey, '2026-12-15', 'last covered day');
});

t('estimateWindow 覆盖不足时按已有日均补全整期', () => {
  const daily = mkDaily(7, () => 100, () => 1000); // 只有 12-01..12-07
  const w = { from: '2026-12-02', to: '2026-12-16' };
  const e = D.estimateWindow(D.dailyRows(daily), w, { mid: 2, lo: 1, hi: 3 }, 0, true);
  eq(e.covered, 6, '6 days covered');
  eq(e.days, 14, '14 days total');
  assert.ok(e.projected, 'projected');
  eq(e.projectedImpV, 1400, '6×100 + 8×100');
  close(e.est.mid, 2.8, '1400/1000 × 2');
  close(e.soFar, 1.2, '600/1000 × 2 = 已累计');
});

t('estimateWindow 不补全时只用已累计', () => {
  const daily = mkDaily(7, () => 100, () => 1000);
  const e = D.estimateWindow(D.dailyRows(daily), { from: '2026-12-02', to: '2026-12-16' }, { mid: 2, lo: 1, hi: 3 }, 0, false);
  eq(e.projected, false, 'not projected');
  eq(e.projectedImpV, 600, 'only accumulated');
});

t('earningsEstimate 无打款记录 → hasWindow=false', () => {
  const e = D.earningsEstimate(mkDaily(20, () => 100, () => 1000), [], D0 + 20 * 86400000, null, null, 100);
  eq(e.hasWindow, false, 'no window');
  eq(e.est, null, 'no estimate');
  eq(e.method, 'none', 'none');
});

t('earningsEstimate 完整链路：窗口明细 + RPM 区间预估', () => {
  const daily = mkDaily(40, () => 1000, () => 10000); // 每日 1000 认证曝光
  const now = D0 + 40 * 86400000;
  const pays = [{ date: '2026-12-18', amount: 28 }, { date: '2026-12-04', amount: 28 }];
  const bands = { mid: 2, lo: 1.5, hi: 2.5 };
  const e = D.earningsEstimate(daily, pays, now, bands, null, 1000);
  eq(e.hasWindow, true, 'has window');
  eq(e.method, 'rpm', 'rpm method');
  assert.ok(e.est && e.est.mid > 0, 'has estimate');
  assert.ok(e.est.lo <= e.est.mid && e.est.mid <= e.est.hi, 'ordered band');
  eq(e.days, 14, '14-day window');
  assert.ok(e.impV >= 0, 'impV present');
  assert.ok(e.imp >= e.impV, 'total >= verified');
  assert.ok(e.ratio > 0 && e.ratio <= 1, 'ratio valid');
  eq(e.toDisplay, D.addDays(e.to, -1), 'display cutoff');
});

t('earningsEstimate 无 RPM 校准 → history 兜底且标注', () => {
  const daily = mkDaily(40, () => 1000, () => 10000);
  const now = D0 + 40 * 86400000;
  const pays = [{ date: '2026-12-18', amount: 28 }, { date: '2026-12-04', amount: 20 }];
  const e = D.earningsEstimate(daily, pays, now, null, { mid: 24, lo: 17, hi: 32, mode: 'history' }, 1000);
  eq(e.method, 'history', 'history method');
  close(e.est.mid, 24, 'fallback mid');
  close(e.est.lo, 17, 'fallback lo');
});

t('earningsEstimate 两者皆无 → method=none 且 est=null', () => {
  const daily = mkDaily(40, () => 1000, () => 10000);
  const e = D.earningsEstimate(daily, [{ date: '2026-12-18', amount: 28 }], D0 + 40 * 86400000, null, null, 1000);
  eq(e.method, 'none', 'none');
  eq(e.est, null, 'no fabricated number');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
