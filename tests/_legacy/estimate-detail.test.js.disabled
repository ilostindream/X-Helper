/* v1.9.160 预估精细口径测试：分层明细字段、官方发放日、三步算式与设置页明细卡 */
'use strict';
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sandbox = { module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const dep of ['src/text-core.js', 'src/earnings-core.js']) vm.runInContext(read(dep), sandbox);
vm.runInContext(read('src/earnings-dashboard-core.js'), sandbox);
const D = sandbox.module.exports;
const mf = JSON.parse(read('manifest.json'));
const V = mf.version;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');
const close = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ' (' + a + ' vs ' + b + ')');

const DAY = 86400000;
const D0 = Date.UTC(2026, 11, 1);
const key = (ts) => new Date(ts).toISOString().slice(0, 10);
const mkDaily = (n, impV, imp) => {
  const o = {};
  for (let i = 0; i < n; i++) o[key(D0 + i * DAY)] = { impV: impV(i), imp: imp ? imp(i) : impV(i) * 10 };
  return o;
};
const NOW = D0 + 11 * DAY; // 2026-12-12
const PAYS = [{ date: '2026-12-04', amount: 28 }];
const SAMPLE = (date, amount, impV, rpm) => ({
  date, amount, from: '2026-11-18', to: '2026-12-02', impV, covered: 14, days: 14, rpm,
});
const bands2 = {
  mid: 2, lo: 1.5, hi: 2.5, mode: 'partial',
  samples: [SAMPLE('2026-12-04', 28, 14000, 2), SAMPLE('2026-11-20', 21, 14000, 1.5)],
  totalAmount: 49, totalImpV: 28000,
};
const bands1 = {
  mid: 2, lo: 1.5, hi: 2.5, mode: 'partial',
  samples: [SAMPLE('2026-12-04', 28, 14000, 2)],
  totalAmount: 28, totalImpV: 14000,
};

t('新导出 estimateCalc 存在', () => {
  eq(typeof D.estimateCalc, 'function', 'estimateCalc export');
});

t('estimateWindow 输出算式基数与未统计天数', () => {
  const daily = mkDaily(12, () => 1000, () => 10000); // 12-01..12-12
  const e = D.estimateWindow(D.dailyRows(daily), { from: '2026-12-02', to: '2026-12-16' }, { mid: 2, lo: 1, hi: 3 }, 0, true);
  eq(e.covered, 11, '11 天有数据');
  eq(e.days, 14, '窗口 14 天');
  eq(e.remainingDays, 3, '未到 3 天');
  eq(e.usedImpV, 14000, '算式基数=预计整期曝光');
  eq(e.projectedImpV, 14000, '预计整期曝光');
  close(e.est.mid, 28, '整期预估');
  close(e.soFar, 22, '当前估算');
});

t('earningsEstimate 精细字段：预计曝光/RPM 样本/区间依据/置信度', () => {
  const daily = mkDaily(12, () => 1000, () => 10000);
  const e = D.earningsEstimate(daily, PAYS, NOW, bands2, null, 1000);
  eq(e.method, 'rpm', 'rpm');
  eq(e.payDate, '2026-12-18', '推断发放日');
  eq(e.payDateSource, 'inferred', '未给官方日期时标注推断');
  eq(e.from, '2026-12-02', '窗口起点');
  eq(e.toDisplay, '2026-12-15', '窗口显示截止');
  eq(e.covered, 11, '已统计 11 天');
  eq(e.remainingDays, 3, '未到 3 天');
  eq(e.projectedImpV, 14000, '预计整期曝光');
  eq(e.usedImpV, 14000, '算式基数');
  eq(e.confidence, 'ok', '≥4 天 → ok');
  eq(e.rateSamples, 2, '两期校准样本');
  eq(e.rateMode, 'partial', '校准模式');
  eq(e.rateMid, 2, '中位单价');
  eq(e.rateLo, 1.5, '最低单价');
  eq(e.rateHi, 2.5, '最高单价');
  eq(e.totalAmount, 49, '校准实发合计');
  eq(e.totalImpV, 28000, '校准曝光合计');
  eq(e.rangeFromRates, true, '≥2 期才算客观区间');
  close(e.est.mid, 28, '整期预估');
  close(e.est.lo, 21, '区间下限');
  close(e.est.hi, 35, '区间上限');
  close(e.soFar, 22, '当前估算');
});

t('单期样本：区间不冒充各期单价 min/max', () => {
  const e = D.earningsEstimate(mkDaily(12, () => 1000, () => 10000), PAYS, NOW, bands1, null, 1000);
  eq(e.rateSamples, 1, '1 期样本');
  eq(e.rangeFromRates, false, '单期 ±25% 只是参考区间');
});

t('官方下次发放日优先，过期/异常日期退回推断', () => {
  const daily = mkDaily(12, () => 1000, () => 10000);
  const a = D.earningsEstimate(daily, PAYS, NOW, bands2, null, 1000, '2026-12-18');
  eq(a.payDateSource, 'official', '官方日期生效');
  eq(a.payDate, '2026-12-18', '官方发放日');
  eq(a.from, '2026-12-02', '官方窗口起点');
  const b = D.earningsEstimate(daily, PAYS, NOW, bands2, null, 1000, '2026-12-01');
  eq(b.payDateSource, 'inferred', '过期日期不采用');
  const c = D.earningsEstimate(daily, PAYS, NOW, bands2, null, 1000, '不是日期');
  eq(c.payDateSource, 'inferred', '异常日期不采用');
});

t('数据不足时置信度低、无 RPM 时不算客观区间', () => {
  const daily = mkDaily(3, () => 1000, () => 10000); // 只有 12-01..12-03
  const e = D.earningsEstimate(daily, PAYS, NOW, bands2, null, 1000);
  eq(e.covered, 2, '窗口内 2 天');
  eq(e.confidence, 'low', '低覆盖');
  eq(e.remainingDays, 12, '未到 12 天');
  eq(e.perDay, 1000, '按已有日均');
  const n = D.earningsEstimate(daily, PAYS, NOW, null, { mid: 24, lo: 17, hi: 32 }, 1000);
  eq(n.method, 'history', '历史兜底');
  eq(n.rangeFromRates, false, '兜底不算客观区间');
  eq(n.rateSamples, 0, '无校准样本');
});

t('estimateCalc 给出三步算式所需全部数值', () => {
  const e = D.earningsEstimate(mkDaily(12, () => 1000, () => 10000), PAYS, NOW, bands2, null, 1000);
  const c = D.estimateCalc(e);
  assert.ok(c, 'has calc');
  eq(c.samples.length, 2, '逐期样本');
  eq(c.samples[0].date, '2026-12-04', '样本日期');
  eq(c.samples[0].impV, 14000, '样本曝光');
  eq(c.totalAmount, 49, '合计金额');
  eq(c.totalImpV, 28000, '合计曝光');
  eq(c.rateMid, 2, '加权单价');
  eq(c.covered, 11, '已统计天数');
  eq(c.days, 14, '窗口天数');
  eq(c.perDay, 1000, '本期日均');
  eq(c.impV, 11000, '本期已累计');
  eq(c.usedImpV, 14000, '算式基数');
  eq(c.projectedImpV, 14000, '预计整期');
  eq(c.projected, true, '含外推');
  close(c.est.mid, 28, '预估中值');
  close(c.soFar, 22, '已赚');
  eq(c.rangeFromRates, true, '客观区间');
  eq(D.estimateCalc(null), null, '空输入返回 null');
  eq(D.estimateCalc({ method: 'history', est: { mid: 1 } }), null, '非 rpm 返回 null');
});

/* ===== 设置页明细卡：把 estCardHtml 从 options.js 切片出来真跑一遍 ===== */
const optsSrc = read('src/options.js');
const cardStart = optsSrc.indexOf('      function estCardHtml(ee){');
const cardEnd = optsSrc.indexOf('\n      // S2-13 时区', cardStart);
t('options.js 含 estCardHtml 明细卡函数', () => {
  assert.ok(cardStart > 0 && cardEnd > cardStart, '函数可切片');
});
const cardCtx = {
  t: (k) => k,
  usd: (n) => '$' + Number(n).toFixed(2),
  fmt: (n) => n == null ? '—' : Math.round(n).toLocaleString('en-US'),
  compact: (n) => n == null ? '—' : (n >= 10000 ? (n / 10000).toFixed(1) + '万' : Math.round(n).toLocaleString('en-US')),
  DC: D, Date, Math, Number, Object, Array, String, JSON,
};
vm.createContext(cardCtx);
vm.runInContext(optsSrc.slice(cardStart, cardEnd) + ';this.estCardHtml=estCardHtml;', cardCtx);
const estCardHtml = cardCtx.estCardHtml;
const ee = D.earningsEstimate(mkDaily(12, () => 1000, () => 10000), PAYS, NOW, bands2, null, 1000, '2026-12-18');
const html = estCardHtml(ee);

t('明细卡分层列出整期预估/当前估算/区间/曝光期/预计整期曝光', () => {
  for (const s of ['整期预估', '当前估算', '区间', '对应曝光期', '本期蓝V曝光', '预计整期曝光', '本期日均蓝V曝光']) {
    assert.ok(html.includes(s), '缺行: ' + s);
  }
  assert.ok(html.includes('~$28.00'), '整期预估数值');
  assert.ok(html.includes('~$22.00'), '当前估算数值');
  assert.ok(html.includes('$21.00 ～ $35.00'), '区间数值');
  assert.ok(html.includes('2026-12-02 ~ 2026-12-15'), '对应曝光期');
  assert.ok(html.includes('按各期单价最低/最高'), '区间依据');
  assert.ok(html.includes('发放日来自 X 收益页'), '官方发放日标注');
  assert.ok(html.includes('已统计 11 / 14 天'), '覆盖天数');
  assert.ok(html.includes('按本期目前日均曝光推算整期，估算仅供参考。'), '口径说明');
});

t('明细卡含可展开的三步算式浮层', () => {
  assert.ok(html.includes('data-est-toggle'), '展开按钮');
  assert.ok(html.includes('预估怎么算的'), '按钮文案');
  assert.ok(html.includes('class="dash-calc" hidden'), '默认收起');
  for (const s of ['预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000', '算单价：最近 ', ' 期发放 ÷ 对应蓝V曝光',
    '合计 $49.00 ÷ 28,000 × 1000', '每千次 $2.000', '本期已统计 11', '日均 1,000 × 14',
    '相乘得出预估', '其中当前估算', '按各期单价最低/最高算的区间']) {
    assert.ok(html.includes(s), '算式缺: ' + s);
  }
  assert.ok(html.includes('14,000 × $2.000 ÷ 1000'), '相乘算式');
  assert.ok(html.includes('≈ $28.00'), '相乘结果');
});

t('history / none 降级卡不编造明细', () => {
  const h = estCardHtml(D.earningsEstimate(mkDaily(12, () => 1000, () => 10000), PAYS, NOW, null, { mid: 24, lo: 17, hi: 32 }, 1000));
  assert.ok(h.includes('历史到账中位数'), '标注历史中位数');
  assert.ok(!h.includes('预计整期曝光'), '不伪造曝光明细');
  const n = estCardHtml(D.earningsEstimate(mkDaily(12, () => 1000, () => 10000), PAYS, NOW, null, null, 1000));
  assert.ok(n.includes('暂无依据'), '标注暂无依据');
  assert.ok(!n.includes('data-est-toggle'), '无算式可展开');
});

t('设置页绑定展开事件、样式与三语文案齐备', () => {
  assert.ok(optsSrc.includes("box.querySelector('[data-est-toggle]')"), '事件绑定');
  assert.ok(optsSrc.includes("box.querySelector('.dash-calc')"), '算式容器查询');
  assert.ok(read('src/earnings-dashboard-core.js').includes('meta.nextPayoutDate'), '官方发放日透传（S2-16 assemble）');
  const css = read('src/options.css');
  for (const c of ['.dash-estcard', '.dash-ec-row', '.dash-estbar', '.dash-calc[hidden]', '.dash-q']) {
    assert.ok(css.includes(c), 'CSS 缺: ' + c);
  }
});

t('版本与发布物一致（动态读 manifest）', () => {
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup CHANGELOG 含当前版');
  assert.ok(read('CHANGELOG.md').startsWith('# X助手 · 更新历史'), 'CHANGELOG 存在');
  assert.ok(new RegExp('^## v' + V.replace(/\./g, '\\.') + ' ', 'm').test(read('CHANGELOG.md')), 'CHANGELOG 首条目');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 当前版本');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
