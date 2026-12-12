'use strict';
/* v1.9.153：收益助手纯逻辑层 earnings-core——资格/周期/RPM 校准/预估/洞察/粘贴解析。
 * 核心口径：无增速不估天数、无样本不估 RPM、缺 RPM 不估金额，一律 null 不编造。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const E = require('../src/earnings-core.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };
const near = (a, b, m) => { assert(Math.abs(a - b) < 1e-9, m + ' (got ' + a + ', want ' + b + ')'); n++; };
const DAY = 86400000;

// ---- UMD 双导出：Node require + 浏览器 window.XAM.EarningsCore ----
for (const f of ['eligibility', 'cycleInfo', 'rpmCalibration', 'estimate', 'topInsights', 'parsePayoutLines'])
  eq(typeof E[f], 'function', 'export ' + f);
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src/earnings-core.js'), 'utf8'), sandbox);
eq(typeof sandbox.window.XAM.EarningsCore.eligibility, 'function', 'browser UMD export');

// ---- 1) eligibility ----
let r = E.eligibility({ premium: true, verifiedFollowers: 500, verifiedImpressions90d: 500000 });
eq(r.eligible, true, 'all met -> eligible');
eq(r.estimatedDays, 0, 'eligible -> 0 days');
eq(r.progress.premium, 1, 'premium progress');
eq(r.progress.verifiedFollowers, 1, 'followers progress full');
eq(r.verifiedImpressions90d.remaining, 0, 'impressions remaining 0');

r = E.eligibility({ premium: false, verifiedFollowers: 250, verifiedImpressions90d: 125000 });
eq(r.eligible, false, 'not eligible');
eq(r.premium.met, false, 'premium required');
eq(r.premium.progress, 0, 'premium progress 0');
near(r.verifiedFollowers.progress, 0.5, 'followers half');
eq(r.verifiedFollowers.remaining, 250, 'followers remaining');
near(r.verifiedImpressions90d.progress, 0.25, 'impressions quarter');
eq(r.verifiedImpressions90d.remaining, 375000, 'impressions remaining');
eq(r.verifiedImpressions90d.estimatedDaysToThreshold, null, 'no growth rate -> null, not invented');
eq(r.estimatedDays, null, 'no growth rate -> overall null');

// 只差浏览量 + 有增速：ceil(100000 / 30000) = 4
r = E.eligibility({ premium: true, verifiedFollowers: 800, verifiedImpressions90d: 400000, dailyVerifiedImpressions: 30000 });
eq(r.verifiedImpressions90d.estimatedDaysToThreshold, 4, 'days from daily rate, ceil');
eq(r.estimatedDays, 4, 'overall days when only impressions missing');
// 粉丝也差：浏览天数可估，整体不可估（没有粉丝增速数据）
r = E.eligibility({ premium: true, verifiedFollowers: 100, verifiedImpressions90d: 400000, dailyVerifiedImpressions: 30000 });
eq(r.verifiedImpressions90d.estimatedDaysToThreshold, 4, 'impressions days still estimable');
eq(r.estimatedDays, null, 'followers short -> overall null');
// 增速为 0 / 负 / 缺失都不估；超门槛进度封顶 1；脏输入按 0
eq(E.eligibility({ premium: true, verifiedFollowers: 500, verifiedImpressions90d: 0, dailyVerifiedImpressions: 0 }).estimatedDays, null, 'zero rate -> null');
eq(E.eligibility({ premium: true, verifiedFollowers: 500, verifiedImpressions90d: 0, dailyVerifiedImpressions: -5 }).estimatedDays, null, 'negative rate -> null');
r = E.eligibility({ premium: true, verifiedFollowers: 99999, verifiedImpressions90d: 9999999 });
eq(r.progress.verifiedFollowers, 1, 'progress capped at 1');
eq(r.progress.verifiedImpressions90d, 1, 'impressions progress capped');
r = E.eligibility({});
eq(r.verifiedFollowers.current, 0, 'missing followers -> 0');
eq(r.eligible, false, 'empty input not eligible');
eq(E.eligibility(null).estimatedDays, null, 'null input safe');

// ---- 2) cycleInfo：14 天、周二截点、锚点可校准 ----
const A = E.CYCLE_ANCHOR_MS;
eq(new Date(A).getUTCDay(), 2, 'anchor is a Tuesday (UTC)');
eq(E.CYCLE_DAYS, 14, 'cycle length 14d');
let c = E.cycleInfo(A);
eq(c.startMs, A, 'at anchor: cycle starts');
eq(c.endMs, A + 14 * DAY, 'at anchor: ends +14d');
eq(c.cutoffMs, c.endMs, 'cutoff = end');
eq(new Date(c.endMs).getUTCDay(), 2, 'cutoff is Tuesday');
eq(c.remainingDays, 14, 'at anchor: 14 days remain');
eq(c.progress, 0, 'at anchor: progress 0');
c = E.cycleInfo(A + 7 * DAY);
near(c.progress, 0.5, 'mid-cycle progress');
eq(c.remainingDays, 7, 'mid-cycle remaining');
eq(c.startMs, A, 'mid-cycle start');
c = E.cycleInfo(A + 14 * DAY); // 恰在截点 -> 新周期
eq(c.startMs, A + 14 * DAY, 'at cutoff: new cycle starts');
eq(c.progress, 0, 'at cutoff: progress resets');
c = E.cycleInfo(A - 1); // 截点前 1ms -> 上一周期尾巴
eq(c.endMs, A, 'before anchor: previous cycle ends at anchor');
eq(c.remainingDays, 1, 'before cutoff: ceil to 1 day');
ok(c.progress > 0.99 && c.progress < 1, 'before cutoff: progress near 1');
c = E.cycleInfo(A + 100 * 14 * DAY + 3 * DAY); // 远期滚动仍对齐锚点
eq(c.startMs, A + 100 * 14 * DAY, 'far future stays anchor-aligned');
eq(new Date(c.endMs).getUTCDay(), 2, 'far future cutoff still Tuesday');
eq(E.cycleInfo(NaN), null, 'invalid now -> null');
ok(E.cycleInfo().endMs > Date.now() - DAY, 'default now works');

// ---- 3) rpmCalibration：只用有效行、总量加权、无样本 null ----
eq(E.rpmCalibration([]), null, 'empty history -> null');
eq(E.rpmCalibration(null), null, 'null history -> null');
eq(E.rpmCalibration([{ amount: 10, verifiedViews: 0 }, { amount: 'x', verifiedViews: 100 },
  { amount: -1, verifiedViews: 100 }, null, {}]), null, 'all invalid -> null, no estimate');
let cal = E.rpmCalibration([
  { date: '2026-11-01', amount: 10, verifiedViews: 1000 },   // rpm 10
  { date: '2026-11-15', amount: 10, verifiedViews: 9000 },   // rpm ~1.11
  { amount: 999, verifiedViews: 0 },                          // 无效行忽略
]);
near(cal.rpm, 2, 'rpm is total-weighted (20/10000*1000), not mean of rows');
eq(cal.sampleCount, 2, 'sample count = valid rows only');
eq(cal.totalAmount, 20, 'total amount');
eq(cal.totalVerifiedViews, 10000, 'total views');
eq(cal.rows.length, 2, 'detail rows');
eq(cal.rows[0].date, '2026-11-01', 'detail rows keep original fields');
near(cal.rows[0].rpm, 10, 'per-row rpm');
cal = E.rpmCalibration([{ amount: 0, verifiedViews: 5000 }]);
eq(cal.rpm, 0, 'zero payout is a valid sample, rpm 0');

// ---- 4) estimate：缺 rpm 返回 null ----
eq(E.estimate({ rpm: 2, currentVerifiedViews: 50000 }), 100, 'estimate = rpm*views/1000');
eq(E.estimate({ currentVerifiedViews: 50000 }), null, 'missing rpm -> null');
eq(E.estimate({ rpm: null, currentVerifiedViews: 50000 }), null, 'null rpm -> null');
eq(E.estimate({ rpm: NaN, currentVerifiedViews: 50000 }), null, 'NaN rpm -> null');
eq(E.estimate({ rpm: -1, currentVerifiedViews: 50000 }), null, 'negative rpm -> null');
eq(E.estimate({ rpm: 2 }), null, 'missing views -> null');
eq(E.estimate({ rpm: 0, currentVerifiedViews: 50000 }), 0, 'rpm 0 -> 0, not null');
eq(E.estimate(null), null, 'null input -> null');

// ---- 5) topInsights ----
const now = new Date(2026, 11, 12, 12, 0, 0).getTime(); // 本地时间，小时桶与时区无关
const at = (daysAgo, hour) => new Date(2026, 11, 12 - daysAgo, hour, 0, 0).getTime();
const posts = [
  { id: 'a', text: 'A', views: 100, likes: 10, replies: 0, reposts: 0, createdAt: at(1, 9), hasMedia: true, isReply: false },
  { id: 'b', text: 'B', views: 300, likes: 3, replies: 0, reposts: 0, createdAt: at(2, 9), hasMedia: false, isReply: false },
  { id: 'c', text: 'C', views: 150, likes: 30, replies: 15, reposts: 15, createdAt: at(1, 21), hasMedia: true, isReply: true },
  { id: 'd', text: 'D', views: 50, likes: 1, replies: 0, reposts: 0, createdAt: at(3, 21), hasMedia: false, isReply: true },
  { id: 'old', text: 'old', views: 99999, likes: 0, replies: 0, reposts: 0, createdAt: at(30, 9), hasMedia: true, isReply: false },
  { id: 'future', text: 'f', views: 99999, likes: 0, replies: 0, reposts: 0, createdAt: now + DAY, hasMedia: false, isReply: false },
  { id: 'bad', text: 'x', views: 99999, createdAt: 'not-a-date' },
];
let ins = E.topInsights(posts, 7, now);
eq(ins.count, 4, 'window excludes old/future/bad-date');
eq(ins.totalViews, 600, 'total views in window');
eq(ins.topByViews.map(p => p.id).join(','), 'b,c,a,d', 'top by views');
eq(ins.topByEngagementRate[0].id, 'c', 'top engagement rate first (60/150)');
near(ins.topByEngagementRate[0].engagementRate, 0.4, 'engagement rate value');
eq(ins.topByEngagementRate[1].id, 'a', 'second engagement rate (10/100)');
eq(ins.bestHour.hour, 9, 'best hour by avg views (200 vs 100)');
near(ins.bestHour.avgViews, 200, 'best hour avg views');
eq(ins.bestHour.posts, 2, 'best hour post count');
eq(ins.hourBuckets.length, 2, 'hour buckets present only');
near(ins.mediaShare, 0.5, 'media share 2/4');
eq(ins.mediaPosts, 2, 'media post count');
near(ins.replyViewShare, 200 / 600, 'reply view share');
eq(ins.replyViews, 200, 'reply views');
// Top5 上限 + ISO 字符串时间
const many = Array.from({ length: 8 }, (_, i) => ({
  id: 'p' + i, views: (i + 1) * 10, likes: i, replies: 0, reposts: 0,
  createdAt: new Date(at(1, 10)).toISOString(), hasMedia: false, isReply: false,
}));
ins = E.topInsights(many, 7, now);
eq(ins.topByViews.length, 5, 'top capped at 5');
eq(ins.topByViews[0].id, 'p7', 'highest views first');
eq(ins.topByEngagementRate.length, 5, 'engagement top capped at 5');
// 空输入：占比 null 不编造
ins = E.topInsights([], 7, now);
eq(ins.count, 0, 'empty count');
eq(ins.topByViews.length, 0, 'empty top');
eq(ins.bestHour, null, 'empty best hour null');
eq(ins.mediaShare, null, 'empty media share null');
eq(ins.replyViewShare, null, 'empty reply share null');
ins = E.topInsights([{ id: 'z', views: 0, likes: 5, createdAt: at(1, 8) }], 7, now);
eq(ins.topByEngagementRate.length, 0, 'zero-view post excluded from engagement ranking');
eq(ins.topByViews[0].engagementRate, null, 'zero-view engagement rate null');
eq(ins.replyViewShare, null, 'zero total views -> reply share null');

// ---- 6) parsePayoutLines：容错跳过坏行并报告 ----
let parsed = E.parsePayoutLines([
  '2026-12-01 12.34 56789',
  '2026/12/2, $10.50, 56,789',
  '2026年12月3日 20 5.6万',
  '2026.12.4\t8\t56.8k',
  '',
  '日期 金额 认证浏览',
  '2026-02-30 10 1000',
  '2026-12-05 10',
  '2026-12-06 10 1000 2000',
  '2026-12-07 -5 1000',
  '2026-12-08 10 0',
  'garbage line',
].join('\n'));
eq(parsed.rows.length, 4, 'valid rows parsed');
eq(parsed.rows[0].date, '2026-12-01', 'date normalized');
near(parsed.rows[0].amount, 12.34, 'amount');
eq(parsed.rows[0].verifiedViews, 56789, 'views');
eq(parsed.rows[1].date, '2026-12-02', 'slash date + padding');
near(parsed.rows[1].amount, 10.5, 'dollar amount');
eq(parsed.rows[1].verifiedViews, 56789, 'comma views');
eq(parsed.rows[2].verifiedViews, 56000, '万 suffix');
eq(parsed.rows[3].verifiedViews, 56800, 'k suffix');
eq(parsed.skippedCount, 7, 'bad lines skipped (blank line not counted)');
eq(parsed.skipped.length, 7, 'skipped detail reported');
eq(parsed.skipped[0].lineNumber, 6, 'skipped line number');
ok(parsed.skipped.every(s => s.line && s.reason), 'skipped entries carry line + reason');
eq(parsed.skipped.find(s => s.line.startsWith('2026-02-30')).reason, 'invalid-date', 'nonexistent date reason');
// 解析结果可直接喂校准
cal = E.rpmCalibration(parsed.rows);
eq(cal.sampleCount, 4, 'parsed rows feed rpmCalibration');
ok(cal.rpm > 0, 'calibrated rpm positive');
eq(E.parsePayoutLines('').rows.length, 0, 'empty text');
eq(E.parsePayoutLines(null).skippedCount, 0, 'null text safe');
eq(E.parsePayoutLines('2026-12-01 1,234.56 1000000').rows[0].amount, 1234.56, 'comma amount');

console.log('test_v1_9_153_earnings_core: ' + n + ' pass');
