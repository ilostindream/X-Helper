'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '..', 'src', 'exposure-core.js'));
global.XAM = global.XAM || {};
require(path.join(__dirname, '..', 'src', 'earnings-tz.js'));
const DC = require(path.join(__dirname, '..', 'src', 'earnings-dashboard-core.js'));
const WC = require(path.join(__dirname, '..', 'src', 'workbench-core.js'));
let pass = 0;
const ok = (n, f) => { f(); pass++; console.log('  ✓ ' + n); };

ok('快照昨日结转 + 今日新帖基准0', () => {
  const snaps = { '2026-12-14': { open: { a: 100 }, last: { a: 150 }, lastAt: Date.parse('2026-12-14T20:00:00Z'), openSource: 'first' } }; // 商店版口径：昨日 lastAt 距今日零点 ≤18h 才结转
  const posts = {
    a: { id: 'a', ts: Date.parse('2026-12-10T00:00:00Z'), counts: { view: 180 } },
    b: { id: 'b', ts: Date.parse('2026-12-15T01:00:00Z'), counts: { view: 50 } },
  };
  const n = E.ensureSnapshot(snaps, posts, '2026-12-15', Date.parse('2026-12-15T12:00:00Z'), 0);
  assert.strictEqual(n['2026-12-15'].open.a, 150);
  assert.strictEqual(n['2026-12-15'].open.b, 0);
  assert.strictEqual(n['2026-12-15'].openSource, 'prev');
  // 无 lastAt 的旧快照不结转：老帖以此刻作基准，不冒充开盘
  const stale = E.ensureSnapshot({ '2026-12-14': { open: { a: 100 }, last: { a: 150 }, openSource: 'first' } }, posts, '2026-12-15', Date.parse('2026-12-15T12:00:00Z'), 0);
  assert.strictEqual(stale['2026-12-15'].open.a, 180);
  assert.strictEqual(stale['2026-12-15'].openSource, 'first');
});

ok('昨日同一已过时长对比', () => {
  const day = Date.parse('2026-12-15T00:00:00Z');
  const hourly = [];
  for (let h = 0; h < 24; h++) hourly.push({ ts: day - 86400000 + h * 3600000, imp: 100 });
  for (let h = 0; h < 12; h++) hourly.push({ ts: day + h * 3600000, imp: 150 });
  const agg = DC.aggregateTodayLive({ recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {} }, {}, day + 12 * 3600000, 'UTC');
  assert.strictEqual(agg.today.total, 1800);
  assert.strictEqual(agg.today.prevTotal, 1200); // prevTotal=昨日同一已过时长基准（非昨日整日）
  assert.strictEqual(agg.today.prevSameTotal, 1200);
});

ok('未来 daily 过滤', () => {
  const rows = DC.dailyRows({ '2026-12-15': { imp: 10, impV: 1 }, '2026-12-20': { imp: 999, impV: 99 } }, '2026-12-15');
  assert.strictEqual(rows.length, 1);
});

ok('截止后累计中期独立', () => {
  const daily = {};
  for (let d = 1; d <= 15; d++) daily['2026-12-' + String(d).padStart(2, '0')] = { imp: 1000, impV: 100 };
  // 最近发放 2026-12-02 → 本期窗口 12-02? cycleWindow(12-16)=[11-30,12-14)；today 12-15 已截止
  const ee = DC.earningsEstimate(daily, [{ date: '2026-12-02', amount: 10 }], Date.parse('2026-12-15T12:00:00Z'), null, null, null, null, null, 'UTC');
  assert.ok(ee.accumulating, '应有累计中期');
  assert.strictEqual(ee.accumulating.from, '2026-12-14');
  assert.strictEqual(ee.accumulating.impV, 200); // 12-14 + 12-15
});

ok('爆款池排除回复 + 互动率1000门槛', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  const items = [
    { id: 'r', authorHandle: 'me', kind: 'reply', text: 'x', views: 99999, likes: 999, createdAt: now - 3600000 },
    { id: 'small', authorHandle: 'me', kind: 'post', text: 'x', views: 100, likes: 50, createdAt: now - 3600000 },
    { id: 'big', authorHandle: 'me', kind: 'post', text: 'x', views: 5000, likes: 100, createdAt: now - 3600000 },
    { id: 'art', authorHandle: 'me', kind: 'article', text: 'short', views: 8000, likes: 10, createdAt: now - 3600000 },
  ];
  const eng = WC.buildHitPosts(items, 'me', now, { days: 7, sortBy: 'eng', kind: 'short' });
  assert.deepStrictEqual(eng.items.map((x) => x.id), ['big']);
  const art = WC.buildHitPosts(items, 'me', now, { days: 7, sortBy: 'views', kind: 'article' });
  assert.deepStrictEqual(art.items.map((x) => x.id), ['art']);
});

ok('审查Esc焦点还原 + 备注撤销 + 时区贯穿标记', () => {
  const rv = fs.readFileSync(path.join(__dirname, '..', 'src', 'reply-review.js'), 'utf8');
  assert.ok(rv.includes("ev.key !== 'Escape'") && rv.includes('modalReturnFocus'));
  const opt = fs.readFileSync(path.join(__dirname, '..', 'src', 'options.js'), 'utf8');
  assert.ok(opt.includes('note-undo-bar'));
  const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
  assert.ok(wb.includes('function tzOffsetMin') && wb.includes('tzOffsetMin(nowMs)'));
});

console.log(pass + ' passed, 0 failed');
