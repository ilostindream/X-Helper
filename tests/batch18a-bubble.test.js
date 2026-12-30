/* 第十八批轨A：小推/XBot 分时段冒泡 + 数据信号彩蛋纯判定 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

// 抽取 front 纯判定块直测（同 gapfill pure 抽取口径）
const front = read('src/ai-sprite-front.js');
const a = front.indexOf('/* batch18a-pure:start */');
const b = front.indexOf('/* batch18a-pure:end */');
assert.ok(a >= 0 && b > a, 'batch18a pure 块存在');
const pure = new Function(front.slice(a, b) +
  '\nreturn { BUBBLE_SEGMENTS, BUBBLE_EASTER, bubbleSegmentAt, bubbleGate, canBubble, pickBubbleIndex, decideBubble, deriveBubbleSignals, bubbleDayKey };')();
const { bubbleSegmentAt, bubbleGate, canBubble, pickBubbleIndex, decideBubble, deriveBubbleSignals } = pure;

const at = (h, m) => new Date(2026, 11, 29, h, m || 0, 0).getTime();
const segAt = (h, m) => bubbleSegmentAt(h * 60 + (m || 0)).id;

t('7 个时段边界（含跨夜 22–02、02–06:30）', () => {
  assert.strictEqual(segAt(6, 29), 'deepnight');
  assert.strictEqual(segAt(6, 30), 'morning');
  assert.strictEqual(segAt(9, 29), 'morning');
  assert.strictEqual(segAt(9, 30), 'forenoon');
  assert.strictEqual(segAt(11, 59), 'forenoon');
  assert.strictEqual(segAt(12, 0), 'noon');
  assert.strictEqual(segAt(13, 59), 'noon');
  assert.strictEqual(segAt(14, 0), 'afternoon');
  assert.strictEqual(segAt(17, 59), 'afternoon');
  assert.strictEqual(segAt(18, 0), 'evening');
  assert.strictEqual(segAt(21, 59), 'evening');
  assert.strictEqual(segAt(22, 0), 'night');
  assert.strictEqual(segAt(23, 59), 'night');
  assert.strictEqual(segAt(0, 0), 'night');
  assert.strictEqual(segAt(1, 59), 'night');
  assert.strictEqual(segAt(2, 0), 'deepnight');
  assert.strictEqual(segAt(6, 30), 'morning');
  assert.strictEqual(pure.BUBBLE_SEGMENTS.length, 7);
  // 全天每分钟恰落一段
  for (let m = 0; m < 1440; m++) assert.ok(bubbleSegmentAt(m).id, 'minute ' + m);
});

t('文案表：每段句数与三语齐全、深夜带 knead-dizzy', () => {
  const counts = { morning: 3, forenoon: 3, noon: 2, afternoon: 3, evening: 3, night: 3, deepnight: 2 };
  for (const seg of pure.BUBBLE_SEGMENTS) {
    assert.strictEqual(seg.lines.length, counts[seg.id], seg.id);
    for (const line of seg.lines) {
      assert.strictEqual(line.length, 3, seg.id + ' 三语');
      line.forEach((s) => assert.ok(typeof s === 'string' && s.trim().length > 3, seg.id));
    }
  }
  assert.strictEqual(bubbleSegmentAt(3 * 60).mood, 'knead-dizzy');
  const pick = decideBubble({ now: at(3, 0), settings: {}, state: {}, rand: () => 0 });
  assert.strictEqual(pick.segment, 'deepnight');
  assert.strictEqual(pick.mood, 'knead-dizzy');
});

t('同段随机不连续重复', () => {
  for (const len of [2, 3]) {
    for (let last = 0; last < len; last++) {
      for (let i = 0; i <= 100; i++) {
        assert.notStrictEqual(pickBubbleIndex(len, last, () => i / 100), last, `len${len} last${last} r${i}`);
      }
    }
  }
  // decideBubble 串联：上次索引喂回，永不连重复
  let lastIdx = {};
  let prev = -1;
  for (let i = 0; i < 50; i++) {
    const pick = decideBubble({ now: at(8, 0), settings: {}, state: {}, lastIdx, rand: () => (i * 37 % 100) / 100 });
    assert.notStrictEqual(pick.index, prev);
    prev = pick.index;
    lastIdx = { morning: pick.index };
  }
});

t('彩蛋优先于时段句，彩蛋间 rising > follower > idle，同信号不重复', () => {
  const base = { now: at(8, 0), settings: {}, state: {}, rand: () => 0 };
  const all = { rising: 'p1', follower: '2026-12-29', idle: '2026-12-29' };
  assert.strictEqual(decideBubble({ ...base, signals: all }).easter, 'rising');
  assert.strictEqual(decideBubble({ ...base, signals: all, marks: { rising: 'p1' } }).easter, 'follower');
  assert.strictEqual(decideBubble({ ...base, signals: all, marks: { rising: 'p1', follower: '2026-12-29' } }).easter, 'idle');
  const done = decideBubble({ ...base, signals: all, marks: { rising: 'p1', follower: '2026-12-29', idle: '2026-12-29' } });
  assert.strictEqual(done.kind, 'time', '彩蛋全触发过回落时段句');
  assert.strictEqual(done.segment, 'morning');
  // 新帖换 id 可再触发
  assert.strictEqual(decideBubble({ ...base, signals: { rising: 'p2' }, marks: { rising: 'p1' } }).easter, 'rising');
});

t('开关关不冒（时段句与彩蛋都不冒）', () => {
  const off = { aiSpriteQuotes: false };
  assert.strictEqual(decideBubble({ now: at(8, 0), settings: off, state: {} }), null);
  assert.strictEqual(decideBubble({ now: at(8, 0), settings: off, state: {}, signals: { rising: 'p1' } }), null);
  assert.strictEqual(canBubble({}, off, at(8, 0)), false);
});

t('冷却内不冒 / 每日上限 / 免打扰（默认 45 分钟、5 次）', () => {
  const now = at(10, 0);
  assert.deepStrictEqual(bubbleGate({}), { cooldownMs: 45 * 60000, maxPerDay: 5 });
  assert.strictEqual(decideBubble({ now, settings: {}, state: { lastQuoteAt: now - 44 * 60000 } }), null);
  assert.ok(decideBubble({ now, settings: {}, state: { lastQuoteAt: now - 45 * 60000 }, rand: () => 0 }));
  const capped = { quoteDay: pure.bubbleDayKey(now), quoteCount: 5, lastQuoteAt: now - 3600000 };
  assert.strictEqual(decideBubble({ now, settings: {}, state: capped, signals: { rising: 'p1' } }), null, '彩蛋同样受每日上限');
  assert.strictEqual(decideBubble({ now, settings: {}, state: { mutedUntil: now + 60000 } }), null);
  // 跨日计数重置
  assert.ok(decideBubble({ now, settings: {}, state: { quoteDay: '2026-12-28', quoteCount: 5, lastQuoteAt: now - 3600000 }, rand: () => 0 }));
});

t('低频档与自定义冷却/上限只更严不放宽', () => {
  assert.deepStrictEqual(bubbleGate({ aiSpritePeekFreq: 'low' }), { cooldownMs: 3 * 3600000, maxPerDay: 1 });
  assert.deepStrictEqual(bubbleGate({ aiSpritePeekCooldownMin: 120, aiSpritePeekDailyMax: 2 }),
    { cooldownMs: 120 * 60000, maxPerDay: 2 });
  // 自定义调松（5 分钟/50 次）不放宽既有 45 分钟/5 次
  assert.deepStrictEqual(bubbleGate({ aiSpritePeekCooldownMin: 5, aiSpritePeekDailyMax: 50 }),
    { cooldownMs: 45 * 60000, maxPerDay: 5 });
  // 畸形值回落默认
  assert.deepStrictEqual(bubbleGate({ aiSpritePeekCooldownMin: 'x', aiSpritePeekDailyMax: 0 }),
    { cooldownMs: 45 * 60000, maxPerDay: 5 });
});

t('信号推导：新帖起量（归档曝光+流速阈值、回复/转发不算、他人帖不算）', () => {
  const now = at(10, 0);
  const arch = {
    p1: { id: 'p1', h: 'me', ts: now - 3600000, counts: { view: 5000 } },
    p2: { id: 'p2', h: 'me', ts: now - 3600000, kind: 'reply', counts: { view: 90000 } },
    p3: { id: 'p3', h: 'other', ts: now - 3600000, counts: { view: 90000 } },
    p4: { id: 'p4', h: 'me', ts: now - 8 * 3600000, counts: { view: 90000 } },
  };
  assert.strictEqual(deriveBubbleSignals({ archive: arch, selfHandle: 'me', now }).rising, 'p1');
  // 曝光够但流速不够（5h 3000 曝光 = 600/h）
  const slow = { p1: { id: 'p1', h: 'me', ts: now - 5 * 3600000, counts: { view: 3000 } } };
  assert.strictEqual(deriveBubbleSignals({ archive: slow, selfHandle: 'me', now }).rising, '');
  // 账号不明不触发
  assert.deepStrictEqual(deriveBubbleSignals({ archive: arch, selfHandle: '', now }),
    { rising: '', follower: '', idle: '' });
});

t('信号推导：今日净增涨粉（fanSamples / followDaily，串号不认）', () => {
  const now = at(10, 0);
  const meta = { handle: 'me', fanSamples: [
    { ts: at(8, 0), fol: 3, unfol: 1 }, { ts: at(9, 0), fol: 5, unfol: 2 },
  ] };
  assert.strictEqual(deriveBubbleSignals({ meta, selfHandle: 'me', now }).follower, '2026-12-29');
  const flat = { handle: 'me', fanSamples: [{ ts: at(9, 0), fol: 2, unfol: 2 }] };
  assert.strictEqual(deriveBubbleSignals({ meta: flat, selfHandle: 'me', now }).follower, '');
  const daily = { handle: 'me', followDaily: { '2026-12-29': { fol: 4, unfol: 1 } } };
  assert.strictEqual(deriveBubbleSignals({ meta: daily, selfHandle: 'me', now }).follower, '2026-12-29');
  const other = { handle: 'someone', fanSamples: [{ ts: at(9, 0), fol: 9, unfol: 0 }] };
  assert.strictEqual(deriveBubbleSignals({ meta: other, selfHandle: 'me', now }).follower, '');
  // 昨日采样不算今日
  const yday = { handle: 'me', fanSamples: [{ ts: at(9, 0) - 86400000, fol: 9, unfol: 0 }] };
  assert.strictEqual(deriveBubbleSignals({ meta: yday, selfHandle: 'me', now }).follower, '');
});

t('信号推导：连续 3 小时无发帖（归档最新一条，含回复算动作，无归档不编造）', () => {
  const now = at(15, 0);
  const arch = { p1: { id: 'p1', h: 'me', ts: now - 3 * 3600000, counts: { view: 10 } } };
  assert.strictEqual(deriveBubbleSignals({ archive: arch, selfHandle: 'me', now }).idle, '2026-12-29');
  const recent = { p1: { id: 'p1', h: 'me', ts: now - 2 * 3600000, kind: 'reply' } };
  assert.strictEqual(deriveBubbleSignals({ archive: recent, selfHandle: 'me', now }).idle, '');
  assert.strictEqual(deriveBubbleSignals({ archive: {}, selfHandle: 'me', now }).idle, '');
});

t('接入面：沿用 xfQuote/canQuote/markQuote/开关，深夜表情走 data-mood', () => {
  assert.ok(front.includes("chrome.storage.local.get(['xam_post_archive_v1', 'xam_earnings_sync_v1']"), '只读已落盘信号');
  assert.ok(front.includes('C.canQuote(state, settings'), '既有频控复查保留');
  assert.ok(front.includes('state = C.markQuote(state, settings, now)'), '既有账本落账');
  assert.ok(front.includes('state.bubbleMarks') && front.includes('state.bubbleLastIdx'), '标记/上次索引入 state 持久化');
  assert.ok(front.includes("document.querySelector('.xwb-sprite-inline')"), 'knead-dizzy 切工作台 hero');
  assert.ok(read('src/workbench.css').includes('[data-mood="knead-dizzy"]'), '表情规则存在于 workbench.css');
  assert.ok(!front.includes('quoteFor(ctx'), '旧语录轮换已被时段句接管');
});

console.log(`\nbatch18a-bubble: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
