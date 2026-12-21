'use strict';
/**
 * 第三十轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑后一处修复 + 对齐锁。
 * 1. content/view.js:135-142 fmtAgo：90 秒内「刚刚」，分钟/小时/天均
 *    Math.round（89 秒仍刚刚、90 秒=2 分钟前、90 分钟=2 小时前、
 *    36 小时=2 天前）；workbench-core ago 此前 floor 截断且 60 秒即报
 *    1 分钟前，同步/更新时间文案与原版不一致。ja 与未来脏值回 — 保留。
 * 以下期望值均由商店版同 fixture 实跑得出（双跑对齐锁，防回归）：
 * 2. core/estimate.js computePayoutVariance/calibrate 数值。
 * 3. core/parse.js parseOcrLines progress/status（sync parseRewardsLines）。
 * 4. core/benchmarks.js mergeBenchmarkTweets 计数取 max、作者过滤。
 * 5. content/qr.js encode 矩阵（qr-core 移植）。
 * 6. core/copilot.js shouldRefreshTopFormula 判定。
 */
const assert = require('assert');
global.window = global;
const WB = require('../src/workbench-core.js');
const EC = require('../src/earnings-core.js');
global.XAM = global.XAM || {};
global.XAM.EarningsCore = EC;
const DB = require('../src/earnings-dashboard-core.js');
const SY = require('../src/earnings-sync-core.js');
const QR = require('../src/qr-core.js');
require('../src/benchmarks-core.js');
const BM = global.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T08:00:00Z');

t('ago 90 秒内刚刚、分钟/小时/天四舍五入（view.js fmtAgo）', () => {
  const cases = [
    [0, '刚刚', 'just now'], [89, '刚刚', 'just now'],
    [90, '2 分钟前', '2m ago'], [149, '2 分钟前', '2m ago'],
    [150, '3 分钟前', '3m ago'], [3570, '60 分钟前', '60m ago'],
    [3600, '1 小时前', '1h ago'], [5400, '2 小时前', '2h ago'],
    [84600, '24 小时前', '24h ago'], [86400, '1 天前', '1d ago'],
    [129600, '2 天前', '2d ago'],
  ];
  for (const [sec, zh, en] of cases) {
    assert.strictEqual(WB.ago(now - sec * 1000, now, 'zh'), zh, sec + 's zh');
    assert.strictEqual(WB.ago(now - sec * 1000, now, 'en'), en, sec + 's en');
  }
  assert.strictEqual(WB.ago(now - 5400 * 1000, now, 'ja'), '2時間前'); // ja 保留文案同舍入
  assert.strictEqual(WB.ago(0, now, 'zh'), '—');
  assert.strictEqual(WB.ago(now + 86400000, now, 'zh'), '—'); // 未来脏值保留口径
});

t('computePayoutVariance/calibrate 数值对齐（estimate.js）', () => {
  const daily = {};
  for (let i = 0; i < 90; i++) {
    const k = new Date(Date.parse('2026-09-20T00:00:00Z') + i * 86400000).toISOString().slice(0, 10);
    daily[k] = { imp: 10000, impV: 6000 };
  }
  const payouts = [{ date: '2026-12-04', amount: 120 }, { date: '2026-11-20', amount: 110 }];
  const v = DB.computePayoutVariance(daily, payouts, payouts[0], null);
  assert.strictEqual(v.estimated, 110);
  assert.strictEqual(v.lo, 82.5);
  assert.strictEqual(v.hi, 137.5);
  assert.strictEqual(v.status, 'above');
  assert.strictEqual(v.impV, 84000);
  assert.strictEqual(v.covered, 14);
  const bands = EC.rpmBands(daily, payouts);
  assert.strictEqual(bands.mode, 'exact');
  assert.ok(Math.abs(bands.mid - 1.369047619047619) < 1e-12);
  assert.strictEqual(EC.rpmBands({}, payouts), null);
});

t('parseRewardsLines progress/status 对齐（parse.js parseOcrLines）', () => {
  const r = SY.parseRewardsLines(['412.3K / 500K', 'Verified followers', '500 / 500']);
  assert.strictEqual(r.status, 'not_eligible');
  assert.deepStrictEqual(r.progress, [
    { label: '', current: 412300, target: 500000 },
    { label: 'Verified followers', current: 500, target: 500 },
  ]);
  const paid = SY.parseRewardsLines(['Next payout', 'Dec 18, 2026', '$120.50', 'Dec 4, 2026', '$110.00', 'Nov 20, 2026']);
  assert.strictEqual(paid.status, 'enrolled');
  assert.strictEqual(paid.total, 230.5);
  assert.strictEqual(paid.nextPayoutDate, '2026-12-18');
});

t('mergeBenchmarkTweets 计数取 max、异作者过滤（benchmarks.js）', () => {
  const st = { list: [{ handle: 'alice', name: 'Alice', posts: [{ id: '1', text: 'old', createdAt: now - 86400000, views: 500, likes: 50 }] }], candidates: [], dismissed: [] };
  BM.mergeBenchmarkTweets(st, 'alice', [
    { id: '1', authorHandle: 'alice', text: 'old v2', createdAt: now - 86400000, views: 200, likes: 5 },
    { id: '3', authorHandle: 'Alice', text: 'new', createdAt: now - 3600000, views: 300 },
    { id: '6', authorHandle: 'bob', text: 'other', createdAt: now, views: 10 },
    { id: '7', authorHandle: 'alice', text: 'rt', createdAt: now, isRetweet: true, views: 10 },
  ], now);
  const posts = st.list[0].posts;
  assert.deepStrictEqual(posts.map((p) => p.id), ['3', '1']);
  assert.strictEqual(posts[1].views, 500); // 不回退
  assert.strictEqual(posts[1].likes, 50);
});

t('qr encode 矩阵对齐（content/qr.js）', () => {
  const m = QR.encode('https://x.com');
  assert.strictEqual(m.length, 25);
  assert.strictEqual(m.flat().filter(Boolean).length, 322);
  assert.strictEqual(m[0].map((x) => (x ? 1 : 0)).join(''), '1111111000111110001111111');
  const zh = QR.encode('中文链接测试');
  assert.strictEqual(zh.length, 29);
  assert.strictEqual(zh.flat().filter(Boolean).length, 417);
  assert.strictEqual(QR.encode('x'.repeat(300)), null); // 超长咱们回 null（原版抛错，调用方已处理）
});

t('shouldRefreshFormula 判定对齐（copilot.js shouldRefreshTopFormula）', () => {
  const entry = { bullets: ['a', 'b'], topics: ['x'], v: BM.FORMULA_VERSION, updatedAt: now - 3600000, signature: '1,2,3' };
  assert.deepStrictEqual(BM.shouldRefreshFormula({ topCount: 2, entry, now, signature: '1,2,3' }), { refresh: false, reason: 'too_few' });
  assert.deepStrictEqual(BM.shouldRefreshFormula({ topCount: 12, force: true, entry, now }), { refresh: true, reason: 'manual' });
  assert.strictEqual(BM.shouldRefreshFormula({ topCount: 12, entry, now, signature: '1,2,3' }).refresh, false);
});

console.log('round30 b core:', n, 'passed');
