/* 截图对齐回归：计数口径（本期占比/近7天对比/整期外推/今日发布日历日）+ 13 项 UI 标记 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const D = require(path.join(__dirname, '..', 'src', 'earnings-dashboard-core.js'));
const E = require(path.join(__dirname, '..', 'src', 'exposure-core.js'));
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

// 截图夹具：本期已统计 13 天，蓝V 41373 / 总 386896（10.69%），发放日 12-17
function fixtureDaily() {
  const daily = {};
  for (let i = 0; i < 13; i++) {
    const k = new Date(Date.parse('2026-12-01') + i * 864e5).toISOString().slice(0, 10);
    daily[k] = { imp: Math.round(386896 / 13), impV: Math.round(41373 / 13) };
  }
  daily['2026-12-13'].imp += 386896 - 13 * Math.round(386896 / 13);
  daily['2026-12-13'].impV += 41373 - 13 * Math.round(41373 / 13);
  return daily;
}

ok('本期占比锚点 dataTo：41373/386896=10.69%，今日 760×占比≈81（不用近7天占比）', () => {
  const daily = fixtureDaily();
  const since = D.sinceShare(daily, [{ date: '2026-12-03', amount: 10 }]);
  assert.strictEqual(since.impV, 41373); assert.strictEqual(since.imp, 386896);
  assert.strictEqual(since.from, '2026-12-01'); assert.strictEqual(since.to, '2026-12-13');
  assert.strictEqual(Math.round(760 * since.share), 81);
  const m = D.dashboard(daily, [{ date: '2026-12-03', amount: 10 }], Date.parse('2026-12-14T04:00:00Z'),
    null, { '2026-12-14': 760 }, { zone: 'Asia/Shanghai', backfillHourly: [{ ts: Date.parse('2026-12-14T01:00:00Z'), imp: 760 }] });
  assert.strictEqual(m.todayLive.shareSource, 'cycle');
  assert.strictEqual(m.todayLive.estVerified, 81);
});

ok('整期外推 41373÷13×14=44556，单价 0.3412 → 约$15，区间 $13~32', () => {
  const ee = D.earningsEstimate(fixtureDaily(), [{ date: '2026-12-03', amount: 10 }],
    Date.parse('2026-12-14T12:00:00Z'),
    { lo: 0.29, mid: 0.3412, hi: 0.72, samples: [{ date: 'a' }, { date: 'b' }] },
    null, null, '2026-12-17', null);
  assert.strictEqual(ee.covered, 13); assert.strictEqual(ee.projectedImpV, 44556);
  assert.strictEqual(Math.round(ee.est.mid), 15);
  assert.strictEqual(Math.round(ee.est.lo), 13); assert.strictEqual(Math.round(ee.est.hi), 32);
  assert.strictEqual(ee.shareImpV, 41373); assert.strictEqual(ee.shareImp, 386896);
});

ok('近7天对比：满7天对满7天合计比（7.7万 vs 前7天 -49%），缺天不给百分比', () => {
  const daily = {};
  for (let i = 0; i < 14; i++) {
    const k = new Date(Date.parse('2026-12-01') + i * 864e5).toISOString().slice(0, 10);
    daily[k] = i < 7 ? { imp: 1500000 / 7, impV: 151000 / 7 } : { imp: 800000 / 7, impV: 77000 / 7 };
  }
  const m = D.dashboard(daily, [], Date.parse('2026-12-15T00:00:00Z'), null, null, null);
  assert.strictEqual(Math.round(m.last7.impV), 77000);
  assert.strictEqual(Math.round(m.last7.deltaPct), -49);
  const partial = Object.assign({}, daily); delete partial['2026-12-02'];
  const m2 = D.dashboard(partial, [], Date.parse('2026-12-15T00:00:00Z'), null, null, null);
  assert.strictEqual(m2.last7.deltaPct, null, '前7天缺一天必须暂无可比数据');
});

ok('今日发布按本地日历日：昨天下午的帖不算今日，近7天发布同理', () => {
  const posts = [
    { id: 'a', kind: 'post', createdAt: Date.parse('2026-12-14T15:00:00Z'), views: 100 }, // 北京 12-14 23:00
    { id: 'b', kind: 'reply', createdAt: Date.parse('2026-12-13T15:00:00Z'), views: 50 }, // 北京 12-13 23:00
    { id: 'c', kind: 'article', createdAt: Date.parse('2026-12-07T16:30:00Z'), views: 70 }, // 北京 12-08 00:30
  ];
  const tp = E.todayPublishedBreakdown(posts, '2026-12-14', 480);
  assert.deepStrictEqual(tp.items.map((x) => x.post.id), ['a']);
  const pub = E.publishedBreakdown(posts, 7, Date.parse('2026-12-14T04:00:00Z'), 480);
  assert.deepStrictEqual(pub.items.map((x) => x.post.id).sort(), ['a', 'b', 'c']);
  assert.strictEqual(pub.fromKey, '2026-12-08');
});

ok('UI 标记齐全（工作台 1-8/11 + 内容脚本 9/10/12/13）', () => {
  const wb = read('workbench.js'), ct = read('content.js'), i18n = require('./helpers/i18n.js').virtualSource();
  for (const k of ['暂无可比数据', '恭喜你，加入 X助手', 'xam_celebrate_v1', // 第28轮D：庆祝标题对齐 view.js:3786（品牌 X助手）
    '下一步：设置写作偏好', '先跳过', '今日发布', '今日新增', '计算过程：每日蓝V曝光相加',
    '行业均值', '每千次蓝V曝光', '博士小精灵正在提炼爆款公式…', 'AI趋势解读', '全部', '高匹配', '高流速',
    'xwb-paycal', '当前估算']) assert.ok(wb.includes(k), 'workbench 缺 ' + k);
  for (const k of ['xam-polish-btn', 'xam-eval-btn', "t('润色')", '基于本文创作', '帮我写引用贴',
    'xam-feed-write-btn', 'heatTier', '刚发芽', '#00ba7c']) assert.ok(ct.includes(k), 'content 缺 ' + k);
  assert.ok(!wb.includes('同步X数据分析内容后查看'), '自创空卡文案已删（原版无数据整卡不渲染）');
  assert.ok(wb.includes("if (!live && !l7) return '';"), '无 trend 数据整卡不渲染');
  assert.ok(wb.includes("t('已赚')"), '图例已赚对齐原版');
  // Pro 只标不锁：常驻钮路径不得查 license
  const seg = ct.slice(ct.indexOf('decorateExtraBtns'), ct.indexOf('function decorateAiBtn'));
  assert.ok(!/licPro\s*\(|proLock/.test(seg), '润色不得锁 license');
  for (const k of ['暂无可比数据', '恭喜成为蓝V大神', '基于本文创作']) // 博士小精灵文案走 L3 内联三语（十四轮D）
    assert.ok(i18n.split('"' + k + '"').length >= 3, '三语缺 ' + k);
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
