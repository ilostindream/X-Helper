/* C区深对齐：reference 首发估算 + recentPerHour 采样接线（原版 0.1.26 estimate.js/radar.js/radar-trend.js/view.js） */
'use strict';
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

function load(file) {
  const sandbox = { module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map, Intl };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const dep of ['src/text-core.js', 'src/insight-core.js', 'src/earnings-core.js']) vm.runInContext(read(dep), sandbox); // S2-12/15/17 依赖先行（manifest 序）
  vm.runInContext(read(file), sandbox);
  return sandbox.module.exports;
}
const D = load('src/earnings-dashboard-core.js');
const C = load('src/workbench-core.js');

const DAY = 86400000;
const D0 = Date.UTC(2026, 11, 1);
const key = (ts) => new Date(ts).toISOString().slice(0, 10);
const daily = {};
for (let i = 0; i < 12; i++) daily[key(D0 + i * DAY)] = { impV: 1000, imp: 10000 };
const NOW = D0 + 11 * DAY; // 2026-12-12，官方发放 12-18，窗口 12-02..12-15

t('reference：已开通+无发放+total 未知 → 每万次 $8（原版 !(total>0)）', () => {
  const e = D.earningsEstimate(daily, [], NOW, null, null, 1000, '2026-12-18', null, 'UTC',
    { enrolled: true, total: null });
  assert.strictEqual(e.method, 'reference');
  assert.strictEqual(e.referencePer10k, 8);
  assert.strictEqual(e.projectedImpV, 14000);
  assert.ok(Math.abs(e.est.mid - 11.2) < 1e-9, 'est=' + e.est.mid);
  assert.ok(Math.abs(e.soFar - 8.8) < 1e-9, 'soFar=' + e.soFar);
  assert.strictEqual(e.est.lo, null);
});
t('reference：total>0（已知有收益明细缺失）不冒充首发', () => {
  const e = D.earningsEstimate(daily, [], NOW, null, null, 1000, '2026-12-18', null, 'UTC',
    { enrolled: true, total: 50 });
  assert.strictEqual(e.method, 'none');
  assert.strictEqual(e.est, null);
});
t('reference：未确认开通不估算', () => {
  const e = D.earningsEstimate(daily, [], NOW, null, null, 1000, '2026-12-18', null, 'UTC',
    { enrolled: false, total: 0 });
  assert.strictEqual(e.hasWindow, false);
});
t('reference：无发放且无官方日不崩、无窗口（原版 next 为空）', () => {
  const e = D.earningsEstimate(daily, [], NOW, null, null, 1000, null, null, 'UTC',
    { enrolled: true, total: 0 });
  assert.strictEqual(e.hasWindow, false);
  assert.strictEqual(e.est, null);
});
t('reference：零金额发放日推断下次发放也可参考估算', () => {
  const e = D.earningsEstimate(daily, [{ date: '2026-12-04', amount: 0 }], NOW, null, null, 1000, null, null, 'UTC',
    { enrolled: true, total: 0 });
  assert.strictEqual(e.method, 'reference');
  assert.strictEqual(e.payDate, '2026-12-18');
});

t('recordViewSample：<10 分钟不记、只留 3 个', () => {
  const item = { views: 1000 };
  C.recordViewSample(item, 0 + 3600000);
  item.views = 1100; C.recordViewSample(item, 3600000 + 5 * 60000);
  assert.strictEqual(item.viewSamples.length, 1);
  item.views = 1600; C.recordViewSample(item, 3600000 + 30 * 60000);
  item.views = 2200; C.recordViewSample(item, 3600000 + 60 * 60000);
  item.views = 2800; C.recordViewSample(item, 3600000 + 90 * 60000);
  assert.strictEqual(item.viewSamples.length, 3);
  assert.strictEqual(item.viewSamples[2].views, 2800);
});
t('recentPerHour：两区间时速、末样本超 30 分钟作废', () => {
  const now = 100 * 3600000;
  const item = { viewSamples: [
    { at: now - 60 * 60000, views: 1000 },
    { at: now - 30 * 60000, views: 1600 },
    { at: now, views: 2500 },
  ] };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(C.recentPerHour(item, now))), [1200, 1800]);
  assert.strictEqual(C.recentPerHour(item, now + 31 * 60000), null);
});
t('recentPerHour：不合格区间清空此前累计、其后合格区间保留（原版语义）', () => {
  const now = 100 * 3600000;
  const item = { viewSamples: [
    { at: now - 150 * 60000, views: 0 },
    { at: now - 120 * 60000, views: 600 },   // 合格 1200/h
    { at: now - 30 * 60000, views: 2400 },   // 90 分钟不合格 → 清空
    { at: now, views: 3000 },                // 合格 1200/h 保留
  ] };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(C.recentPerHour(item, now))), [1200]);
});
t('buildTrendPrompt：带 recentPerHour 与自有解读指令', () => {
  const now = 100 * 3600000;
  const items = [{ text: '热帖', velocity: 5000, engRate: 0.05, viewSamples: [
    { at: now - 30 * 60000, views: 1000 }, { at: now, views: 2000 }] }];
  const zh = C.buildTrendPrompt(items, 'zh', ['AI'], now);
  assert.ok(zh.includes('"recentPerHour":[2000]'), zh.slice(0, 200));
  assert.ok(zh.includes('升温或降温只在同主题多帖都具备两段速率且方向一致时才可下结论'));
  assert.ok(C.buildTrendPrompt(items, 'en', [], now).includes('avgPerHour 是自发布起的平均时速，recentPerHour 是由旧到新的分段时速'));
});

t('静态接线：三处调用传 opts、悬浮/说明条/采样/now 均已接', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('assembleEstimate'), 'workbench 组装单源（S2-16）');
  assert.ok(read('src/earnings-dashboard-core.js').includes("enrolled: verifiedOk && meta.status === 'enrolled'"), 'assemble opts');
  assert.ok(wb.includes('renderReferenceTip(false)') && wb.includes('renderReferenceTip(earned)') && wb.includes('renderEarnedTip()'), 'reference tips');
  assert.ok(wb.includes('xwb-reference-note') && wb.includes('暂无发放记录，暂按行业参考单价每千次蓝V曝光'), 'reference note');
  assert.ok((wb.match(/C\.recordViewSample\(/g) || []).length >= 2, 'ingest sampling');
  assert.ok(wb.includes('buildTrendPrompt(items, trendRunLang, keywords, Date.now())'), 'trend now');
  assert.ok(read('src/options.js').includes("ee.method==='reference'"), 'options reference');
  assert.ok(read('src/earnings-ui.js').includes('assembleEstimate'), 'earnings-ui 组装单源（S2-16）');
  assert.ok(read('src/workbench.css').includes('.xwb-reference-note{display:flex;gap:7px;margin-top:9px;padding:8px 9px'), 'note css 自有数值');
  const i18n = require('./helpers/i18n.js').virtualSource();
  assert.ok(i18n.includes('"参考单价": "Reference rate"') && i18n.includes('"参考单价": "参考単価"'), 'i18n');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
