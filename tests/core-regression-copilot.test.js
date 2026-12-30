/* 第十九轮 B区 core逻辑：商店版 0.1.26 core 对照修复回归。
 * 出处：core/copilot.js normalizeHandle/parseDraftResponse、
 * core/studio.js rank、core/estimate.js hourlySpan/partialViews。 */
'use strict';
const assert = require('assert');
require('../src/earnings-tz.js');
const R = require('../src/reply-review-core.js');
const SC = require('../src/ai-sprite-core.js');
const W = require('../src/workbench-core.js');
const ED = require('../src/earnings-dashboard-core.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('normHandle 非法归空（copilot normalizeHandle）', () => {
  assert.strictEqual(R.normHandle('@Alice_1'), 'alice_1');
  assert.strictEqual(R.normHandle('@a b'), '');
  assert.strictEqual(R.normHandle('with-dash'), '');
  assert.strictEqual(R.normHandle('toolonghandle1234567'), '');
  assert.strictEqual(R.normHandle(''), '');
  assert.deepStrictEqual(R.normBlacklist(['@a b', '@ok_user']).map((e) => e.handle), ['ok_user']);
});

t('plain/ANGLE 草稿恰为 chrome 词不误杀，围栏纯 chrome 仍拒（copilot parseDraftResponse）', () => {
  assert.deepStrictEqual(SC.parseCopilotDrafts('plain text').drafts, ['plain text']);
  assert.deepStrictEqual(SC.parseCopilotDrafts('ANGLE: 短评\n复制').drafts, ['复制']);
  assert.strictEqual(SC.parseCopilotDrafts('```text\n复制\n```', 1).drafts.length, 0);
});

t('studioRank 词表只取原文不用译文（studio rank）', () => {
  const now = Date.now();
  const lib = { signals: [{ id: 's1', kind: 'save', text: '量子计算入门', at: now }], profile: {} };
  const ranked = W.studioRank([
    { id: 'a', text: '足球比赛', translatedText: '量子计算' },
    { id: 'b', text: '量子计算进展' },
  ], lib, [], now);
  const a = ranked.find((x) => x.id === 'a'), b = ranked.find((x) => x.id === 'b');
  assert.strictEqual(b.why, 'learn');
  assert.notStrictEqual(a.why, 'learn');
});

t('aggregateTodayLive 昨日基准：负小时 imp 整段作废（estimate hourlySpan）', () => {
  const H = 3600000, now = Date.UTC(2026, 11, 17, 12, 30);
  const daily = { '2026-12-16': { imp: 9000, impV: 3000 }, '2026-12-17': { imp: 5000, impV: 1600 } };
  // 昨日逐小时含负值：原版 hourlySpan 整段作废，基准回退整日比例折算
  // 9000 * 12.5/24 = 4688（asOf=同步时刻 12:30）；钳 0 会给出更低的实测值。
  const hourly = [];
  for (let i = 0; i < 24; i++) hourly.push({ ts: Date.UTC(2026, 11, 16, i), imp: i === 3 ? -500 : 375 });
  const r1 = ED.aggregateTodayLive(
    { recent: { '2026-12-17': 5000 }, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now },
    daily, now, 'UTC');
  assert.strictEqual(r1.today.prevTotal, 4688);
});
console.log(n + ' passed');
