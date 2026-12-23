/* 发薪庆祝完整去除后保留项（Stone 2026-12-22 精简五项之二）：
 * ① 预估快照冻结（收益历史对照数据）② 双周期柱重排+迷你卡胶囊
 * ③ 庆祝弹窗/查收浮卡/到账海报卡/反馈已删锁定，收益历史独立保留。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

global.window = global;
global.XAM = global.XAM || {};
require(path.join(ROOT, 'src/earnings-tz.js'));
global.XAM.EarningsCore = require(path.join(ROOT, 'src/earnings-core.js'));
const DC = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));
const PH = require(path.join(ROOT, 'src/payout-history.js'));
require(path.join(ROOT, 'src/text-core.js'));
const WC = require(path.join(ROOT, 'src/workbench-core.js'));

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ✓', name); }
console.log('发薪庆祝去除后保留项');

/* ---------- ① 预估快照冻结 ---------- */
ok('recordEstimateSnapshot 冻结字段/保留6期/已发放不冻结/非 enrolled 不冻结', () => {
  const meta = { status: 'enrolled', payouts: [{ date: '2026-12-04', amount: 68 }] };
  const ee = { payDate: '2026-12-18', est: { mid: 100, lo: 80, hi: 120 }, impV: 90000, projectedImpV: 100000,
    covered: 12, days: 14, method: 'rpm', rateMid: 1, from: '2026-12-02', to: '2026-12-16' };
  DC.recordEstimateSnapshot(meta, ee, 1000);
  const snap = meta.payoutEstimateSnapshots['2026-12-18'];
  assert.strictEqual(snap.mid, 100); assert.strictEqual(snap.covered, 12);
  assert.strictEqual(snap.fromHistory, false); assert.strictEqual(snap.rpmMid, 1); assert.strictEqual(snap.updatedAt, 1000);
  DC.recordEstimateSnapshot(meta, Object.assign({}, ee, { payDate: '2026-12-04' }), 2000);
  assert.ok(!meta.payoutEstimateSnapshots['2026-12-04'], '已发放日不冻结');
  const m2 = { status: 'unknown', payouts: [] };
  DC.recordEstimateSnapshot(m2, ee, 1000);
  assert.ok(!m2.payoutEstimateSnapshots, '非 enrolled 不冻结');
  for (let i = 0; i < 8; i++) {
    DC.recordEstimateSnapshot(meta, Object.assign({}, ee, { payDate: DC.addDays('2027-01-01', i * 14) }), 3000 + i);
  }
  assert.strictEqual(Object.keys(meta.payoutEstimateSnapshots).length, 6, '保留 6 期');
});

ok('recordEstimateSnapshot 满14天非历史快照不被回退覆盖', () => {
  const meta = { status: 'enrolled', payouts: [] };
  const full = { payDate: '2026-12-18', est: { mid: 100, lo: 90, hi: 110 }, impV: 100000, projectedImpV: 100000,
    covered: 14, days: 14, method: 'rpm', rateMid: 1, from: '2026-12-02', to: '2026-12-16' };
  DC.recordEstimateSnapshot(meta, full, 1000);
  DC.recordEstimateSnapshot(meta, Object.assign({}, full, { est: { mid: 60 }, covered: 3, method: 'history' }), 2000);
  assert.strictEqual(meta.payoutEstimateSnapshots['2026-12-18'].mid, 100, '历史回退不覆盖');
  DC.recordEstimateSnapshot(meta, Object.assign({}, full, { est: { mid: 70 }, covered: 10 }), 3000);
  assert.strictEqual(meta.payoutEstimateSnapshots['2026-12-18'].mid, 100, '覆盖天数回退不覆盖');
  DC.recordEstimateSnapshot(meta, Object.assign({}, full, { est: { mid: 110 } }), 4000);
  assert.strictEqual(meta.payoutEstimateSnapshots['2026-12-18'].mid, 110, '满14天新值可更新');
});

/* ---------- ② 庆祝已删、收益历史保留 ---------- */
ok('庆祝弹窗/反馈/到账海报卡已完整删除，收益历史保留', () => {
  for (const p of ['src/payout-celebration.js', 'src/store/payout-feedback/view.js',
    'src/store/payout-feedback/background.js']) {
    assert.ok(!fs.existsSync(path.join(ROOT, p)), p + ' 已删');
  }
  const mf = JSON.parse(read('manifest.json'));
  const js = mf.content_scripts.flatMap((x) => x.js || []);
  assert.ok(!js.some((p) => p.includes('payout-celebration') || p.includes('payout-feedback')), 'manifest 无庆祝/反馈注入');
  assert.ok(js.includes('src/payout-history.js'), 'manifest 注册收益历史');
  const eu = read('src/earnings-ui.js');
  assert.ok(!eu.includes('maybeCelebrate') && !eu.includes('showChecking'), 'earnings-ui 无庆祝触发');
  assert.ok(eu.includes('recordEstimateSnapshot(m, estimateForMeta(m)'), '快照冻结保留');
  assert.ok(eu.includes('delete m.celebratedPayouts'), '遗留 celebratedPayouts 合并时清');
  const wb = read('src/workbench.js');
  assert.ok(!wb.includes('xam_payout_share') && wb.includes('X.payoutHistory.openHistory'), '工作台只留收益历史入口');
  assert.strictEqual(typeof PH.openHistory, 'function');
  for (const m of ['celebrate', 'calibrate', 'wand', 'coin', 'checking']) {
    assert.ok(PH.spiritSvgMarkup(m, { standalone: true }).includes('<svg'), m);
  }
  assert.ok(!DC.detectNewPayoutArrival && !DC.markPayoutCelebrated && !DC.computePayoutVariance, 'core 庆祝检测已删');
});

/* ---------- ⑥ 双周期柱重排 ---------- */
ok('柱序：累计中→预估/已封账→已发放；填充 clamp；计费中/待估柱', () => {
  const bars = WC.buildPayoutBars(
    [{ date: '2026-12-04', amount: 68 }, { date: '2026-11-20', amount: 50 }],
    { mid: 100, date: '2026-12-18', soFar: 100, locked: true,
      accrual: { mid: 5, date: '2027-01-01', covered: 2, days: 14, show: true } }, 12);
  assert.deepStrictEqual(bars.map((b) => b.kind), ['accrual', 'estimate', 'paid', 'paid']);
  assert.strictEqual(bars[0].accFillPct, 43, 'clamp(2/14*300)=43');
  assert.strictEqual(bars[1].locked, true); assert.strictEqual(bars[1].soFar, 100);
  const full = WC.buildPayoutBars([], { mid: 0, accrual: { mid: 5, date: '2027-01-01', covered: 14, days: 14, show: true } }, 12);
  assert.strictEqual(full[0].accFillPct, 100);
  const low = WC.buildPayoutBars([], { mid: 0, accrual: { mid: 5, date: '2027-01-01', covered: 1, days: 14, show: true } }, 12);
  assert.strictEqual(low[0].accFillPct, 28, '下限 28');
  const pending = WC.buildPayoutBars([{ date: '2026-12-04', amount: 68 }],
    { mid: 0, date: '2026-12-18', pending: true, accrual: { mid: 0, date: '2027-01-01', show: true } }, 12);
  assert.strictEqual(pending[0].hasAmt, false); assert.strictEqual(pending[1].pending, true);
  const noAcc = WC.buildPayoutBars([{ date: '2026-12-04', amount: 68 }], { mid: 99, date: '2026-12-18', soFar: 40 }, 12);
  assert.strictEqual(noAcc[0].kind, 'estimate', '无累计时预估最左（旧断言兼容）');
});

ok('renderMe 封账胶囊/图例四态/柱高下限/计费中悬浮卡/迷你卡胶囊', () => {
  const wb = read('src/workbench.js');
  for (const t of ["'✓ ' + t('已封账')", 'xwb-lock-pill', 'has-lock',
    'Math.max(24, Math.round(amt / max * 100))', 'p.hasAmt ? Math.max(24', ': 26', 'p.pending || (p.kind === \'estimate\' && !amt) ? 42',
    "t('待估')", "t('计费中')", "t('待发')", "t('待发放')", "t('累计中')",
    '新周期计费中', '收益已封账等待发放', 'xwb-mini-acc-pill', 'xwb-mini-earned-pill', 'xwbFabLock']) {
    assert.ok(wb.includes(t), t);
  }
  const css = read('src/workbench.css');
  for (const t of ['.xwb-bars.has-lock,.xwb-chart-split.has-lock{height:136px}',
    '.xwb-lock-pill{display:inline-flex', 'background:#e6f9f1;color:#009965;border:1px solid #b8ecd5',
    'background:rgba(245,179,1,.14);border:1.5px dashed #d97706',
    'background:linear-gradient(180deg,#fbbf24,#f59e0b)',
    '.xwb-mini-lock{', '.xwb-mini-acc-pill{', '.xwb-mini-earned-pill{']) assert.ok(css.includes(t), t);
});

ok('i18n 新键 EN/JA 齐全', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pure = s.slice(s.indexOf('/* PURE:BEGIN */'), s.indexOf('/* PURE:END */'));
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  for (const k of ['已封账', '计费中', '待估', '待发', '待发放', '累计']) {
    assert.ok(ctx.EN[k] && ctx.EN[k] !== k, 'EN ' + k);
    assert.ok(ctx.JA[k] && ctx.JA[k] !== k, 'JA ' + k);
  }
});

console.log(`  ${pass}/${pass} 通过`);
