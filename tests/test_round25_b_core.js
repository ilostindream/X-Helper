// 第二十五轮 B 区 core 纯逻辑深度对比（商店版 0.1.26）
// 出处：core/estimate.js:788-796 todayPostBreakdown useSnapLast、
// core/store.js:358-360 recordPostSnaps open 不覆盖、core/estimate.js
// calibrate/trend7/followerTrend、core/radar.js tokenizeText/scoreTweet、
// core/copilot.js countXWeightedChars、core/tz.js DST、core/parse.js。
// 数值录自原版模块同 fixture 双跑（2026-12-18）。
'use strict';
const assert = require('assert');
const path = require('path');
const R = path.join(__dirname, '..');
globalThis.XAM = globalThis.XAM || {};
require(path.join(R, 'src/text-core.js'));
require(path.join(R, 'src/earnings-tz.js'));
const EC = require(path.join(R, 'src/earnings-core.js'));
const EX = require(path.join(R, 'src/exposure-core.js'));
const FT = require(path.join(R, 'src/follower-trend-core.js'));
const IC = require(path.join(R, 'src/insight-core.js'));
const SC = require(path.join(R, 'src/ai-sprite-core.js'));
const ETZ = require(path.join(R, 'src/earnings-tz.js'));
require(path.join(R, 'src/workbench-core.js'));
const WC = globalThis.XAM.WorkbenchCore;

let pass = 0, fail = 0;
const check = (n, f) => { try { f(); pass++; console.log(' ✓ ' + n); } catch (e) { fail++; console.log(' ✗ ' + n + ' — ' + e.message); } };
const now = Date.parse('2026-12-18T12:00:00Z');

/* todayBreakdown 过去日取 snap.last（estimate.js useSnapLast） */
check('todayBreakdown 查过去日 cur=snap.last，trackedSum 与原版同值 437000', () => {
  const posts = Array.from({ length: 30 }, (_, i) => ({ id: String(i), kind: i % 3 ? 'post' : 'reply', impressions: 1000 * (i + 1), views: 1000 * (i + 1), createdAt: now - i * 36e5 }));
  const snaps = { '2026-12-17': { tz: 'Asia/Shanghai', open: { '29': 25000 }, last: { '29': 29000, '28': 27000 } } };
  const r = EX.todayBreakdown(posts, snaps, '2026-12-17', 480, now);
  assert.strictEqual(r.trackedSum, 437000);
  assert.strictEqual(r.replySum, 145000);
  assert.deepStrictEqual(r.counts, { all: 30, post: 20, article: 0, reply: 10 });
  const p29 = r.items.find((x) => x.post.id === '29');
  assert.deepStrictEqual([p29.delta, p29.base], [4000, 25000], '29 用 last 29000-open 25000');
  const p28 = r.items.find((x) => x.post.id === '28');
  assert.strictEqual(p28.delta, 27000, '28 用 last 不用当前 29000');
});
check('todayBreakdown 查今日不用 last（当前累计）', () => {
  const posts = [{ id: '1', kind: 'post', views: 5000, createdAt: now - 36e5 }];
  const snaps = { '2026-12-18': { open: { '1': 1000 }, last: { '1': 3000 }, openSource: 'first', openAt: now - 7200e3 } };
  const r = EX.todayBreakdown(posts, snaps, '2026-12-18', 480, now);
  assert.strictEqual(r.trackedSum, 4000);
});

/* ensureSnapshot open 不覆盖（store.js recordPostSnaps hasOwnProperty 守卫） */
check('ensureSnapshot 今日新帖已有 open 基准不被 0 覆盖', () => {
  const byId = { '1': { id: '1', kind: 'post', ts: now, counts: { view: 5000 } } };
  const cur = { '2026-12-18': { open: { '1': 1200 }, openAt: now - 36e5, openSource: 'prev', openFromAt: now - 864e5, last: { '1': 3000 }, lastAt: now - 36e5 } };
  const out = EX.ensureSnapshot(cur, byId, '2026-12-18', now, 480);
  assert.strictEqual(out['2026-12-18'].open['1'], 1200);
  assert.strictEqual(out['2026-12-18'].last['1'], 5000);
});
check('ensureSnapshot 今日新帖无基准仍记 0', () => {
  const byId = { '1': { id: '1', kind: 'post', ts: now, counts: { view: 5000 } } };
  const out = EX.ensureSnapshot({}, byId, '2026-12-18', now, 480);
  assert.strictEqual(out['2026-12-18'].open['1'], 0);
});

/* calibrate/rpmBands + trend7 数值同原版（estimate.js:219/128） */
check('rpmBands mid/lo/hi 与原版 calibrate 同值', () => {
  const daily = {}; const t0 = Date.parse('2026-08-20T00:00:00Z');
  for (let i = 0; i < 121; i++) { const k = new Date(t0 + i * 864e5).toISOString().slice(0, 10); daily[k] = { imp: 1000 + i * 37 + (i % 7) * 111, impV: 400 + i * 13 + (i % 5) * 77 }; }
  const payouts = [{ date: '2026-12-04', amount: 123.45 }, { date: '2026-11-20', amount: 98.7 }, { date: '2026-11-06', amount: 150 }];
  const r = EC.rpmBands(daily, payouts);
  assert.strictEqual(r.samples.length, 3);
  assert.strictEqual(r.samples[0].impV, 25165);
  assert.ok(Math.abs(r.mid - 5.441585027050738) < 1e-12, 'mid ' + r.mid);
  assert.ok(Math.abs(r.lo - 4.305343511450381) < 1e-12);
  assert.ok(Math.abs(r.hi - 7.389162561576354) < 1e-12);
  const t7 = EC.trend7(daily, 'impV');
  assert.strictEqual(t7.sum, 14525); assert.strictEqual(t7.prev, 13965);
});

/* followerTrend 同原版（estimate.js:1389） */
check('followerTrend 7d net/avgPerDay 与原版同值', () => {
  const acct = { followers: 12345, verifiedFollowers: 3000,
    followDaily: { '2026-12-15': { fol: 50, unfol: 10, folV: 5, unfolV: 1 }, '2026-12-16': { fol: 60, unfol: 12, folV: 6, unfolV: 2 }, '2026-12-17': { fol: 45, unfol: 9, folV: 4, unfolV: 1 } },
    recentFollows: { '2026-12-18': { fol: 20, unfol: 3 } },
    followerSnapshots: { '2026-12-18': { openFollowers: 12300, openVerified: 2990, followers: 12345, verifiedFollowers: 3000, updatedAt: now - 36e5 } },
    followerTrace: [{ ts: now - 6 * 36e5, fol: 5, unfol: 1, followers: 12310, verifiedFollowers: 2992 }, { ts: now - 36e5, fol: 18, unfol: 3, followers: 12340, verifiedFollowers: 2999 }] };
  const r = FT.followerTrend(JSON.parse(JSON.stringify(acct)), 7, now, 'Asia/Shanghai');
  assert.strictEqual(r.net, 141); // (50+60+45+20)-(10+12+9+3)
  assert.strictEqual(r.totalFollow, 175);
  assert.strictEqual(r.netV, 11);
});

/* radar tokenizeText ngram / scoreTweet（radar.js:812/scoreTweet） */
check('tokenizeNgrams 与原版 tokenizeText 同集（an/of 保留、中文 2/3-gram）', () => {
  assert.deepStrictEqual([...WC.tokenizeNgrams('The AI tools and 世界和平 test123 an of')],
    ['ai', 'tools', 'test123', 'an', 'of', '世界和平', '世界', '界和', '和平', '世界和', '界和平']);
});
check('scoreTweet velocity/engRate/score 与原版同值', () => {
  const r = IC.scoreTweet({ views: 50000, likes: 1000, retweets: 200, replies: 80, bookmarks: 300, createdAt: now - 2 * 36e5 }, now);
  assert.strictEqual(r.velocity, 25000);
  assert.strictEqual(r.engRate, 0.0256);
  assert.strictEqual(r.score, 49);
});

/* copilot countXWeightedChars（copilot.js） */
check('countXWeightedChars URL/中文/emoji 与原版同值', () => {
  assert.strictEqual(SC.countXWeightedChars('hello'), 5);
  assert.strictEqual(SC.countXWeightedChars('你好世界'), 8);
  assert.strictEqual(SC.countXWeightedChars('https://example.com/path?q=1 test'), 28);
});

/* tz DST（tz.js） */
check('tz 美东 DST 切换日 dayKey/offset 与原版同值', () => {
  assert.strictEqual(ETZ.dayKey(Date.parse('2026-03-08T07:30:00Z'), 'America/New_York'), '2026-03-08');
  assert.strictEqual(ETZ.utcOffsetMinutes(Date.parse('2026-03-08T07:30:00Z'), 'America/New_York'), -240);
  assert.strictEqual(ETZ.utcOffsetMinutes(Date.parse('2026-01-15T12:00:00Z'), 'America/New_York'), -300);
  assert.strictEqual(ETZ.dayKey(now, 'Asia/Shanghai'), '2026-12-18');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
