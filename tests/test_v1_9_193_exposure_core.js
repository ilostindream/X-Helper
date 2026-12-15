/* v1.9.193：曝光归因核心纯函数 —— 开盘快照 + 今日/近7天真实增量 */
'use strict';
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'src', 'exposure-core.js'));
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const TODAY = Date.parse('2026-12-12T12:00:00Z');
const weekAgo = Date.parse('2026-12-08T10:00:00Z');
const before = Date.parse('2026-11-20T10:00:00Z');
const posts = {
  'p1': { id: 'p1', kind: 'post', ts: TODAY - 3600000, counts: { view: 1200 } },
  'p2': { id: 'p2', kind: 'reply', ts: weekAgo, counts: { view: 3400 } },
  'p3': { id: 'p3', kind: 'post', ts: before, counts: { view: 9000 } },
  'p4': { id: 'p4', kind: 'rt', ts: TODAY, counts: { view: 5000 } }
};
const list = [
  { id: 'p1', kind: 'post', createdAt: TODAY - 3600000, views: 1200 },
  { id: 'p2', kind: 'reply', createdAt: weekAgo, views: 3400 },
  { id: 'p3', kind: 'post', createdAt: before, views: 9000 }
];

ok('日键与时区偏移', () => {
  assert.strictEqual(E.keyOf(TODAY, 0), '2026-12-12');
  assert.strictEqual(E.keyOf(TODAY, 480), '2026-12-12');
  assert.strictEqual(E.shiftDay('2026-12-12', -1), '2026-12-11');
  assert.strictEqual(E.tsOf('bad'), NaN); // 非法键不编日期
});

let snaps = {};
ok('首次快照：今日新帖基准0、老帖以当前曝光作开盘基准，转发不入库', () => {
  snaps = E.ensureSnapshot({}, posts, '2026-12-12', TODAY, 0);
  assert.strictEqual(snaps['2026-12-12'].open.p1, 0); // p1 今日新发，基准 0
  assert.strictEqual(snaps['2026-12-12'].open.p2, 3400);
  assert.ok(!Object.prototype.hasOwnProperty.call(snaps['2026-12-12'].open, 'p4'), 'rt 不进快照');
  assert.strictEqual(snaps['2026-12-12'].openSource, 'first');
});

ok('再次快照：open 不变，last 更新', () => {
  const posts2 = Object.assign({}, posts, { p1: { id: 'p1', kind: 'post', ts: posts.p1.ts, counts: { view: 1500 } } });
  const next = E.ensureSnapshot(snaps, posts2, '2026-12-12', TODAY + 3600000, 0);
  assert.strictEqual(next['2026-12-12'].open.p1, 0, '开盘基准不能被覆盖');
  assert.strictEqual(next['2026-12-12'].last.p1, 1500);
});

ok('今日归因：新帖基准 0、老帖按 open 作差', () => {
  // p1 今日新发 open=0 全算 1500；p5 快照后新发基准 0 全算
  const posts2 = [
    { id: 'p1', kind: 'post', createdAt: TODAY - 3600000, views: 1500 }, // 老帖 +300
    { id: 'p2', kind: 'reply', createdAt: weekAgo, views: 3600 },        // 老帖 +200
    { id: 'p3', kind: 'post', createdAt: before, views: 9000 },          // 老帖无增量，不列
    { id: 'p5', kind: 'post', createdAt: TODAY, views: 800 }             // 新帖，全算
  ];
  const d = E.todayBreakdown(posts2, snaps, '2026-12-12', 0);
  assert.strictEqual(d.items.length, 3);
  assert.strictEqual(d.trackedSum, 1500 + 200 + 800);
  assert.strictEqual(d.replySum, 200);
  assert.strictEqual(d.counts.reply, 1);
  assert.strictEqual(d.baseline, 'since_first');
  assert.deepStrictEqual(d.items.map((x) => x.post.id), ['p1', 'p5', 'p2']);
});

ok('无快照时不编老帖新增', () => {
  const d = E.todayBreakdown(list, {}, '2026-12-12', 0);
  assert.strictEqual(d.baseline, 'no_snap');
  assert.strictEqual(d.items.filter((x) => !x.isNewToday).length, 0, '没快照不能把老帖当前值当今日新增');
});

ok('近7天发布：按 createdAt 窗口，老帖不混入', () => {
  const d = E.publishedBreakdown(list, 7, TODAY, 0);
  assert.deepStrictEqual(d.items.map((x) => x.post.id), ['p2', 'p1']);
  assert.strictEqual(d.sum, 1200 + 3400);
  assert.strictEqual(d.replySum, 3400);
});

ok('近7天新增：窗口内首个快照作基准', () => {
  const s = {
    '2026-12-08': { open: { p2: 3000, p3: 9000 }, openSource: 'prev', last: {} },
    '2026-12-12': { open: { p2: 3300, p3: 9000 }, openSource: 'prev', last: {} }
  };
  const list2 = list.filter((x) => x.id !== 'p1'); // p1 不在任何快照里，基准=当前=0 增量
  const d = E.deltaBreakdown(list2, s, 7, TODAY, 0);
  assert.strictEqual(d.baseDay, '2026-12-08');
  assert.strictEqual(d.coveredDays, 5);
  // p2 创建日=baseDay(12-08)，按口径基准 0，全算 3400（当天新发）
  const p2 = d.items.find((x) => x.post.id === 'p2');
  assert.strictEqual(p2.delta, 3400);
  assert.strictEqual(p2.base, 0);
  assert.ok(!d.items.some((x) => x.post.id === 'p3'), '无增量不列');
});

ok('无快照时近7天新增为空而非猜测', () => {
  const d = E.deltaBreakdown(list, {}, 7, TODAY, 0);
  assert.strictEqual(d.items.length, 0);
  assert.strictEqual(d.coveredDays, 0);
});

ok('小时波形按给定时区归桶', () => {
  const recent = [
    { ts: Date.parse('2026-12-12T01:00:00Z'), imp: 10 },
    { ts: Date.parse('2026-12-12T09:00:00Z'), imp: 20 }
  ];
  const h = E.hourlySeries(recent, '2026-12-12', 480);
  assert.strictEqual(h.length, 24);
  assert.strictEqual(h[9], 10, 'UTC+8 下 01Z→09 点');
  assert.strictEqual(h[17], 20, 'UTC+8 下 09Z→17 点');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
