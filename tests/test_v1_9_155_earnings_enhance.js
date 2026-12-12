/* v1.9.155：收益模块增强——区间校准/滚动扣减达标/单期折算/历史兜底/快照差分，
 * 以及 earnings-tap 纯被动化（无 replay/sync/模板保存）与行业基准移除。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const E = require('../src/earnings-core.js');
const S = require('../src/earnings-sync-core.js');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(a === b, m + ' (got ' + a + ', want ' + b + ')');
const near = (a, b, m) => ok(typeof a === 'number' && Math.abs(a - b) < 1e-6, m + ' (got ' + a + ', want ' + b + ')');
const D = 86400000;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

// ---- 纯函数导出齐全 ----
for (const f of ['rolling90', 'trend7', 'etaDaysRolling', 'rpmBands', 'payoutStats',
  'historyFallbackEst', 'estimateBands', 'snapshotDiff', 'sumDailyRange', 'cycleWindowKeys'])
  eq(typeof E[f], 'function', 'export ' + f);

// ---- 构造 daily：近 90 天，每天 impV=1000、imp=4000，最近 7 天涨到 2000/天 ----
const end = Date.UTC(2026, 11, 12);
const daily = {};
for (let i = 89; i >= 0; i--) {
  const v = i < 7 ? 2000 : 1000; // 最近 7 天日均 2000
  daily[day(end - i * D)] = { imp: v * 4, impV: v };
}
const r90 = E.rolling90(daily);
eq(r90.value, 83 * 1000 + 7 * 2000, 'rolling90 sums last 90 days by impV');
eq(r90.coveredDays, 90, 'rolling90 covered 90');
const t7 = E.trend7(daily);
near(t7.perDay, 2000, 'trend7 perDay 2000');
near(t7.prev, 7 * 1000, 'trend7 prev 7d sum 7000');
ok(t7.changePct > 0.9, 'trend7 changePct positive');

// ---- etaDaysRolling：滚动扣减，未来净增 = 日均(2000) - 滚出那天(逐渐 1000/2000) ----
// 目标设为当前值 + 少量，必有正数天数；目标远大于当前则 180 天内 null
const eta = E.etaDaysRolling(daily, r90.value + 11000);
ok(eta && eta.days > 0, 'etaDaysRolling returns positive days');
eq(eta.rough, false, 'etaDaysRolling not rough when 90d covered');
eq(E.etaDaysRolling(daily, 1).days, 0, 'already above target -> 0 days');
eq(E.etaDaysRolling(daily, 1e12), null, 'unreachable target -> null');
eq(E.etaDaysRolling({}, 500000), null, 'empty daily -> null');
eq(E.etaDaysRolling(daily, 0), null, 'invalid target -> null');
// 无增长（全 0）不估
const flat = {}; for (let i = 0; i < 90; i++) flat[day(end - i * D)] = { imp: 0, impV: 0 };
eq(E.etaDaysRolling(flat, 500000), null, 'no growth -> null');

// ---- rpmBands：两期单价不同 -> 区间 lo/hi；双 pass exact ----
// payout 日期取窗口能覆盖到的日子；daily 窗口 P-16..P-3 全有数据
const payouts = [
  { date: day(Date.UTC(2026, 11, 8)), amount: 20 },
  { date: day(Date.UTC(2026, 10, 25)), amount: 30 },
];
const bands = E.rpmBands(daily, payouts);
ok(bands && bands.mid > 0, 'rpmBands mid positive');
ok(bands.lo <= bands.mid && bands.mid <= bands.hi, 'rpmBands lo<=mid<=hi');
eq(bands.mode, 'exact', 'rpmBands mode exact (14d covered)');
eq(bands.samples.length, 2, 'rpmBands 2 samples');
near(bands.totalAmount, 50, 'rpmBands total amount');
eq(E.rpmBands(daily, []), null, 'no payouts -> null');
eq(E.rpmBands({}, payouts), null, 'no daily -> null');
// 单期 -> ±25% 区间
const one = E.rpmBands(daily, [payouts[0]]);
near(one.hi, one.mid * 1.25, 'single sample hi = mid*1.25');
near(one.lo, one.mid * 0.75, 'single sample lo = mid*0.75');

// ---- payoutStats：含 per1MTotal ----
const st = E.payoutStats(daily, payouts[0]);
ok(st && st.hasRate, 'payoutStats hasRate');
ok(st.rpmV > 0 && st.per1MTotal > 0, 'payoutStats rpmV & per1MTotal positive');
eq(E.payoutStats(daily, null), null, 'payoutStats null payout');
eq(E.payoutStats(daily, { date: 'bad-date', amount: 5 }), null, 'payoutStats bad date');

// ---- historyFallbackEst：近 3 期中位数 ----
const fb = E.historyFallbackEst([{ amount: 10 }, { amount: 20 }, { amount: 30 }]);
eq(fb.mid, 20, 'historyFallback median 20');
eq(fb.mode, 'history', 'historyFallback mode');
eq(E.historyFallbackEst([]), null, 'no history -> null');
eq(E.historyFallbackEst([{ amount: 0 }, { amount: -1 }]), null, 'invalid amounts -> null');

// ---- estimateBands ----
const eb = E.estimateBands({ mid: 10, lo: 8, hi: 12, currentVerifiedViews: 1000 });
eq(eb.mid, 10, 'estimateBands mid'); eq(eb.lo, 8, 'estimateBands lo'); eq(eb.hi, 12, 'estimateBands hi');
eq(E.estimateBands({ mid: 10, lo: 8, hi: 12 }), null, 'estimateBands missing views -> null');
eq(E.estimateBands({ mid: -1, lo: 8, hi: 12, currentVerifiedViews: 10 }), null, 'negative rpm -> null');

// ---- snapshotDiff：只看两期都存在，负差值记 0 ----
const prev = [{ id: 'a', views: 100 }, { id: 'b', views: 50 }, { id: 'gone', views: 999 }];
const next = [{ id: 'a', views: 150 }, { id: 'b', views: 30 }, { id: 'new', views: 10 }];
const diff = E.snapshotDiff(prev, next);
eq(diff.length, 2, 'snapshotDiff only common posts');
eq(diff[0].id, 'a', 'snapshotDiff sorted by delta');
eq(diff[0].viewsDelta, 50, 'snapshotDiff delta');
eq(diff[1].viewsDelta, 0, 'snapshotDiff negative clamped to 0');
eq(E.snapshotDiff(null, next), null, 'snapshotDiff null safe');

// ---- cycleWindowKeys：P-16..P-3 共 14 天 ----
const w = E.cycleWindowKeys('2026-12-08');
// 半开区间 [P-16, P-2)，实际覆盖 P-16..P-3 共 14 天
eq(w.from, day(Date.UTC(2026, 11, 8) - 16 * D), 'cycleWindow from P-16');
eq(w.to, day(Date.UTC(2026, 11, 8) - 2 * D), 'cycleWindow to P-2 (exclusive)');
eq(E.cycleWindowKeys('nope'), null, 'cycleWindow bad date null');

// ---- earnings-tap 纯被动化：不得出现重放/模板/指令处理 ----
const tap = fs.readFileSync(path.join(ROOT, 'src/earnings-tap.js'), 'utf8');
// v1.9.163 起允许受控的 90 天补齐；v1.9.199 起允许「立即同步」只读重放 overview/content。
// 底线仍是纯只读：不得发写操作、不得抓/传凭据、不得有通用模板外泄。
ok(!/method:\s*'POST'|friendships\/destroy|type:\s*'unfollow'|xam_earn_tpl/.test(tap), 'tap 无写操作/无凭据外泄');
ok(/type: 'capture'/.test(tap) && /type: 'backfill-ack'/.test(tap), 'tap 保留被动捕获 + 补齐回执');
ok(/source: SRC/.test(tap) && /type: 'capture'/.test(tap) && /window\.postMessage\(/.test(tap), 'tap still captures passively');
const ui = fs.readFileSync(path.join(ROOT, 'src/earnings-ui.js'), 'utf8');
ok(!/postMessage\(\{ source: '__XAM_EARN__', type: 'sync' \}|setTimeout\(\(\) =>[\s\S]{0,120}type: 'sync'/.test(ui), 'ui no auto sync');
// ---- 行业基准彻底移除（i18n 残留键允许，但运行时不得引用）----
for (const f of ['src/earnings-ui.js', 'src/options.js', 'src/earnings-sync-core.js']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  ok(!/行业基准/.test(src), 'no benchmark text in ' + f);
}
ok(S.BENCHMARK_VERIFIED_RATIO === undefined, 'sync-core benchmark constant removed');

console.log('test_v1_9_155_earnings_enhance: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
