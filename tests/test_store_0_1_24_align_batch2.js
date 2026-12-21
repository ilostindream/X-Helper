/* 对齐 XGuru 0.1.24 第二批：发薪到账庆祝全套
 * ① estimate 三函数 ② 快照/庆祝记录 ③ payout-celebration 弹窗
 * ④ earnings-ui 接入 ⑤ share 到账海报卡 ⑥ 双周期柱重排+迷你卡胶囊 */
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
const PC = require(path.join(ROOT, 'src/payout-celebration.js'));
const SP = require(path.join(ROOT, 'src/share-poster.js'));
require(path.join(ROOT, 'src/text-core.js'));
const WC = require(path.join(ROOT, 'src/workbench-core.js'));

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ✓', name); }
console.log('0.1.24 对齐第二批（发薪到账庆祝）');

/* ---------- ① estimate 三函数 ---------- */
ok('isInPayoutWindow：发放日当天+次日，+2 不算（照原版代码）', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.strictEqual(DC.isInPayoutWindow('2026-12-18', now, 'UTC'), true);
  assert.strictEqual(DC.isInPayoutWindow('2026-12-17', now, 'UTC'), true);
  assert.strictEqual(DC.isInPayoutWindow('2026-12-16', now, 'UTC'), false);
  assert.strictEqual(DC.isInPayoutWindow('2026-12-19', now, 'UTC'), false);
  assert.strictEqual(DC.isInPayoutWindow(null, now, 'UTC'), false);
});

ok('computePayoutVariance 快照优先 + tier 分档（slight/notable≥10%/surge≥25%）', () => {
  const snap = { payDate: '2026-12-18', mid: 100, lo: 80, hi: 120 };
  const v1 = DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 105 }, snap);
  assert.strictEqual(v1.source, 'snapshot');
  assert.strictEqual(v1.status, 'above'); assert.strictEqual(v1.tier, 'slight');
  assert.strictEqual(v1.delta, 5); assert.ok(Math.abs(v1.deltaPct - 0.05) < 1e-9);
  assert.strictEqual(DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 110 }, snap).tier, 'notable');
  assert.strictEqual(DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 125 }, snap).tier, 'surge');
  const below = DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 90 }, snap);
  assert.strictEqual(below.status, 'below'); assert.strictEqual(below.tier, 'plain');
  assert.strictEqual(DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 100 }, snap).status, 'match');
  assert.strictEqual(v1.from, '2026-12-02'); assert.strictEqual(v1.to, '2026-12-15'); assert.strictEqual(v1.days, 14);
});

ok('computePayoutVariance 快照 payDate 差 >3 天不用；无历史 no_estimate', () => {
  const v = DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 130 },
    { payDate: '2026-12-10', mid: 100 });
  assert.strictEqual(v.source, 'none'); assert.strictEqual(v.status, 'no_estimate'); assert.strictEqual(v.estimated, null);
  const v2 = DC.computePayoutVariance({}, [], { date: '2026-12-18', amount: 130 },
    { payDate: '2026-12-15', mid: 100 });
  assert.strictEqual(v2.source, 'snapshot', '差 3 天可用');
});

ok('computePayoutVariance 历史校准反推（recomputed）与历史均值（history）', () => {
  // 往期窗口 14 天 impV 合计 100000、发放 $100 → 单价 $1/千次；本期窗口 impV 120000 → 预估 $120
  const daily = {};
  for (let i = 0; i < 14; i++) {
    daily[DC.addDays('2026-11-18', i)] = { imp: 20000, impV: i === 0 ? 100000 - 13 * 7000 : 7000 };
    daily[DC.addDays('2026-12-02', i)] = { imp: 20000, impV: i === 0 ? 120000 - 13 * 8000 : 8000 };
  }
  const pays = [{ date: '2026-12-04', amount: 100 }, { date: '2026-12-18', amount: 132 }];
  const v = DC.computePayoutVariance(daily, pays, pays[1], null);
  assert.strictEqual(v.source, 'recomputed');
  assert.ok(Math.abs(v.estimated - 120) < 0.01, 'estimated=' + v.estimated);
  assert.strictEqual(v.status, 'above'); assert.strictEqual(v.tier, 'notable');
  assert.strictEqual(v.impV, 120000); assert.ok(v.share > 0);
  // 无 daily 校准 → 历史中位数
  const h = DC.computePayoutVariance({}, pays, pays[1], null);
  assert.strictEqual(h.source, 'history'); assert.strictEqual(h.estimated, 100);
});

ok('detectNewPayoutArrival 基线/已庆祝/年龄/预计日差', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const prev = { status: 'enrolled', payouts: [{ date: '2026-12-04', amount: 68 }], nextPayoutDate: '2026-12-18' };
  const next = { status: 'enrolled', payouts: [{ date: '2026-12-18', amount: 130 }, { date: '2026-12-04', amount: 68 }] };
  assert.deepStrictEqual(DC.detectNewPayoutArrival(prev, next, {}, now, 'UTC'), { date: '2026-12-18', amount: 130 });
  assert.strictEqual(DC.detectNewPayoutArrival(null, next, {}, now, 'UTC'), null, '首装无基线不误报');
  assert.strictEqual(DC.detectNewPayoutArrival({ status: 'unknown', payouts: [] }, next, {}, now, 'UTC'), null);
  assert.strictEqual(DC.detectNewPayoutArrival(prev, next, { '2026-12-18': {} }, now, 'UTC'), null, '已庆祝不重弹');
  assert.strictEqual(DC.detectNewPayoutArrival(prev, prev, {}, now, 'UTC'), null, '无新记录');
  const old = { status: 'enrolled', payouts: [{ date: '2026-12-01', amount: 50 }, { date: '2026-11-20', amount: 40 }] };
  assert.strictEqual(DC.detectNewPayoutArrival(
    { status: 'enrolled', payouts: [{ date: '2026-11-20', amount: 40 }], nextPayoutDate: '2026-12-04' },
    old, {}, now, 'UTC'), null, '距今 >7 天不庆祝');
  // 预计日差超 -2~+5 且不晚于上笔 → 不庆祝
  assert.strictEqual(DC.detectNewPayoutArrival(
    { status: 'enrolled', payouts: [{ date: '2026-12-20', amount: 1 }], nextPayoutDate: '2026-12-25' },
    { status: 'enrolled', payouts: [{ date: '2026-12-18', amount: 130 }, { date: '2026-12-20', amount: 1 }] },
    {}, now, 'UTC'), null);
});

/* ---------- ② store 两字段 ---------- */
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

ok('markPayoutCelebrated 保留12期 + meta 字段', () => {
  const meta = {};
  for (let i = 0; i < 14; i++) DC.markPayoutCelebrated(meta, DC.addDays('2026-01-02', i * 14), { amount: i }, 5000 + i);
  assert.strictEqual(Object.keys(meta.celebratedPayouts).length, 12);
  const last = meta.celebratedPayouts[DC.addDays('2026-01-02', 13 * 14)];
  assert.strictEqual(last.amount, 13); assert.strictEqual(last.seenAt, 5013);
});

/* ---------- ③ payout-celebration 弹窗 ---------- */
const payload = {
  payout: { date: '2026-12-18', amount: 130 },
  variance: { payDate: '2026-12-18', actual: 130, estimated: 100, delta: 30, deltaPct: 0.3,
    status: 'above', tier: 'surge', from: '2026-12-02', to: '2026-12-15', actualRpmV: 1.08 },
  recentPayouts: [{ date: '2026-12-18', amount: 130 }, { date: '2026-12-04', amount: 68 }, { date: '2026-11-20', amount: 50 }],
};
ok('弹窗文案全集 zh/en/ja + 查收浮卡', () => {
  const zh = PC.renderModalHtml(payload, { lang: 'zh' });
  for (const t of ['12.18 本期收益已到账', '恭喜！本期收益已出炉', '比预估多 $30.00 (+30.0%)',
    '本期预估', '实际到账', '+$30.00 超出', '计 12.02–12.15 曝光', '单价 $1.08/千次蓝V',
    '近 3 期收益趋势', '生成收益分享图', '查看详情']) assert.ok(zh.includes(t), t);
  const en = PC.renderModalHtml(payload, { lang: 'en' });
  assert.ok(en.includes('Congrats! Your payout is here') && en.includes('Create share card'));
  const ja = PC.renderModalHtml(payload, { lang: 'ja' });
  assert.ok(ja.includes('おめでとう') && ja.includes('収益シェア画像を作成'));
  assert.ok(PC.renderCheckingHtml({ payDate: '2026-12-18', lang: 'zh' }).includes('正在查收本期收益…'));
  assert.ok(PC.renderCheckingHtml({ payDate: '2026-12-18', lang: 'zh' }).includes('预计 12.18 发放'));
  assert.ok(PC.renderCheckingHtml({ lang: 'en' }).includes('Checking for your new payout'));
  assert.ok(PC.renderCheckingHtml({ lang: 'ja' }).includes('今期の収益を確認中'));
});

ok('弹窗 below 形态/校准脚注/趋势徽章 + 精灵5形态', () => {
  const below = PC.renderModalHtml({
    payout: { date: '2026-12-18', amount: 80 },
    variance: { payDate: '2026-12-18', actual: 80, estimated: 100, delta: -20, deltaPct: -0.2, status: 'below', tier: 'plain' },
    recentPayouts: [{ date: '2026-12-18', amount: 80 }, { date: '2026-12-04', amount: 90 }],
  }, { lang: 'zh' });
  assert.ok(below.includes('本期收益已出炉') && !below.includes('恭喜'));
  assert.ok(below.includes('比预估少 $20.00 (-20.0%)'));
  assert.ok(below.includes('已按本期实发自动校准预估单价'));
  assert.ok(below.includes('较上期 -11.1%'));
  for (const m of ['celebrate', 'calibrate', 'wand', 'coin', 'checking']) {
    assert.ok(PC.spiritSvgMarkup(m, { standalone: true }).includes('<svg'), m);
  }
});

ok('弹窗数值：440px/入场920·560/滚轮1100+idx×115/纸屑64+16+16·18/reduced-motion', () => {
  const src = read('src/payout-celebration.js');
  for (const t of ['width: min(440px, 100%)', 'const introMs = isBelow ? 560 : 920',
    'const dur = 1100 + idx * 115', 'const delay = idx * 45',
    'emitBurst(cx, cy, 64', 'emitBurst(cx - 185, cy - 90, 16', 'emitBurst(cx + 185, cy - 90, 16',
    'emitBurst(cx, cy, 18', 'prefers-reduced-motion: reduce',
    "checkingEl.id = 'xam-payout-checking'", "hostEl.id = 'xam-payout-celebration'",
    'root.XAM.payoutCelebration']) assert.ok(src.includes(t), t);
  assert.ok(!src.includes('xguru-') && !src.includes('root.XP'), '命名空间已适配');
});

/* ---------- ④ main 接入 ---------- */
ok('earnings-ui 接入：前后对比/快照冻结/防重弹/showChecking每日一次/事件', () => {
  const src = read('src/earnings-ui.js');
  for (const t of ['detectNewPayoutArrival(prev, m', 'recordEstimateSnapshot(m, estimateForMeta(m)',
    'markPayoutCelebrated(cur, arrived.date', 'isInPayoutWindow(next, Date.now(), uiTz())',
    'payoutCheckingKey === checkKey', 'showChecking({ payDate: next',
    'hideChecking()', "CustomEvent('xam_payout_share'", "CustomEvent('xam_payout_details'",
    'm.payoutEstimateSnapshots = {}; m.celebratedPayouts = {};']) assert.ok(src.includes(t), t);
  const wb = read('src/workbench.js');
  assert.ok(wb.includes("addEventListener('xam_payout_share'") && wb.includes('payoutCelebration: pl'));
  assert.ok(wb.includes("addEventListener('xam_payout_details'") && wb.includes("tab = 'me'"));
  const mf = JSON.parse(read('manifest.json'));
  const js = mf.content_scripts.flatMap((c) => c.js || []);
  assert.ok(js.includes('src/payout-celebration.js'), 'manifest 注册弹窗');
  assert.ok(js.indexOf('src/payout-celebration.js') < js.indexOf('src/share-poster.js'), '弹窗先于海报加载');
});

/* ---------- ⑤ share 到账海报卡 ---------- */
const cel = {
  payout: { date: '2026-12-18', amount: 130 },
  variance: { payDate: '2026-12-18', actual: 130, estimated: 100, delta: 30, deltaPct: 0.3,
    status: 'above', tier: 'surge', impV: 1234567, share: 0.42 },
  totalEarned: 999.5, payoutCount: 7,
  recentPayouts: [{ date: '2026-12-18', amount: 130 }, { date: '2026-12-04', amount: 68 }, { date: '2026-11-20', amount: 50 }],
  handle: 'lostindream', displayName: 'Stone',
};
ok('collectPayout 近3期升序/超预估标记/三栏数据', () => {
  const d = SP.collectPayout({}, cel);
  assert.strictEqual(d.cardType, 'payout');
  assert.strictEqual(d.showBeatEstimate, true); assert.strictEqual(d.tier, 'surge');
  assert.deepStrictEqual(d.recentPayouts.map((p) => p.date), ['2026-11-20', '2026-12-04', '2026-12-18']);
  assert.strictEqual(d.periodVerified, 1234567); assert.strictEqual(d.periodShare, 0.42);
  assert.strictEqual(d.total, 999.5); assert.strictEqual(d.payoutCount, 7);
});

ok('8套模板中英 + 推荐置顶（surge→shock / notable→humble / below→humble）', () => {
  const d = SP.collectPayout({}, cel);
  for (const lang of ['zh', 'en', 'ja']) {
    const t = SP.payoutTemplates(d, lang);
    assert.strictEqual(t.length, 8, lang);
    assert.strictEqual(SP.orderTemplates(t, 'hype')[0].id, 'shock', lang + ' surge 推荐 shock 置顶');
    assert.ok(t.every((x) => x.text.includes('X-Helper') && x.text.includes('https://xhelper.yoxp.com/')), lang + ' 品牌/链接');
    assert.ok(!t.some((x) => x.text.includes('蓝V大神') || x.text.includes('XGuru')), lang + ' 无原版品牌');
  }
  const notable = SP.collectPayout({}, { payout: cel.payout,
    variance: { actual: 115, estimated: 100, delta: 15, deltaPct: 0.15, status: 'above', tier: 'notable' } });
  assert.strictEqual(SP.orderTemplates(SP.payoutTemplates(notable, 'zh'), '')[0].id, 'humble');
});

ok('低于/持平模板绝不出现预估字样', () => {
  const below = SP.collectPayout({}, { payout: { date: '2026-12-18', amount: 80 },
    variance: { payDate: '2026-12-18', actual: 80, estimated: 100, delta: -20, deltaPct: -0.2, status: 'below', tier: 'plain' },
    totalEarned: 500, payoutCount: 3, recentPayouts: [{ date: '2026-12-18', amount: 80 }] });
  assert.strictEqual(below.showBeatEstimate, false);
  assert.ok(!SP.payoutTemplates(below, 'zh').some((t) => t.text.includes('预估')));
  assert.ok(!SP.payoutTemplates(below, 'en').some((t) => /estimat/i.test(t.text)));
  assert.strictEqual(SP.orderTemplates(SP.payoutTemplates(below, 'zh'), '')[0].id, 'humble');
});

ok('海报卡几何/标题/文件名/二维码口径', () => {
  const src = read('src/share-poster.js');
  for (const t of ['const bh = 236', 'const sw = 286', 'font(g, 102, 800)', 'const pillY = 478',
    'const chartTop = 626', 'const chartBase = 918', 'const colW = 148', 'const boxY = 1006',
    'const qrSize = 106', 'const qy = 1190', 'QR.draw(g, SITE_URL, qx, qy, qs',
    "L('分享本期收益卡片', 'Share payout card'", "L('X-Helper-本期收益', 'X-Helper-payout'",
    "L('推荐', 'Pick'", '超出 X-Helper 预估', '第 ${d.payoutCount} 期内容收益 · 持续进账',
    "loadSpiritBitmap(pd.showBeatEstimate ? 'wand' : 'coin')"]) assert.ok(src.includes(t), t);
  assert.strictEqual(SP.SITE_URL, 'https://xhelper.yoxp.com/');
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
