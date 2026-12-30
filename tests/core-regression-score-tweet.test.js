/* 商店版 0.1.26 第十二轮 C 区：core 逻辑扫遗漏。
 * 出处：core/radar.js scoreTweet、core/radar-trend.js refreshReason、
 * core/estimate.js:364-390 rate/topPosts、core/log.js buildDiagnosticReport、
 * core/studio.js profileText/rank、core/copilot.js pickNextPeekCandidate、
 * core/store.js updateRateLimit、core/reply-guard.js:571-586、
 * core/parse.js parseGrokCreditsConfig/parseOverview/resolvePayoutTotal/
 * extractJetfuelStrings、core/benchmarks.js mergeBenchmarkTweets、
 * core/store.js recordPostSnaps。 */
'use strict';
const assert = require('assert');
const C = require('../src/workbench-core.js');
const R = require('../src/reply-review-core.js');
const A = require('../src/ai-brain-core.js');
const S = require('../src/earnings-sync-core.js');
const J = require('../src/earnings-jetfuel-core.js');
const E = require('../src/exposure-core.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const now = Date.now();

t('buildRadar/ratioStat/trend 双认 reposts 与 retweets', () => {
  const items = [{ id: '1', authorHandle: 'a', text: 'hello world topic', views: 10000, likes: 100, retweets: 50, replies: 0, bookmarks: 0, createdAt: now - 3600000 }];
  const r = C.buildRadar(items, now, {});
  assert.strictEqual(r.items.length, 1);
  assert.ok(Math.abs(r.items[0].engRate - 0.015) < 1e-9, String(r.items[0].engRate));
  assert.strictEqual(C.ratioStat({ likes: 100, retweets: 30, replies: 0, views: 1000 }).kind, 'spread');
  assert.strictEqual(C.trendSnapshot([{ id: 'x', views: 10, likes: 1, reposts: 2, replies: 3, bookmarks: 4 }])[0].eng, 10);
});

t('trend growing 只在 changed 集内判，未变化 0 曝光帖不误触发', () => {
  // 变化帖曝光 100->101（未涨 10%），其余 0 曝光未变化：30 分钟档不触发、60 分钟 minor 触发
  const pool = Array.from({ length: 8 }, (_, i) => ({ id: String(i), views: i === 0 ? 101 : 0, likes: i === 0 ? 5 : 0, reposts: 0, replies: 0, bookmarks: 0, authorHandle: 'a' + i, text: 'topic ' + i }));
  const snap = pool.map((x, i) => ({ id: x.id, views: i === 0 ? 100 : 0, eng: 0 }));
  assert.strictEqual(C.trendShouldReread(snap, pool, now - 31 * 60000, now, false), false);
  assert.strictEqual(C.trendShouldReread(snap, pool, now - 61 * 60000, now, false), true);
  // 原版口径：互动增长但曝光仍 0 的 changed 帖 growing 成立（0>=0）
  const pool0 = pool.map((x) => ({ ...x, views: 0 }));
  const snap0 = pool.map((x) => ({ id: x.id, views: 0, eng: 0 }));
  assert.strictEqual(C.trendShouldReread(snap0, pool0, now - 31 * 60000, now, false), true);
  const surged = pool.map((x, i) => i === 0 ? { ...x, views: 100 } : x);
  const snap2 = pool.map((x, i) => ({ id: x.id, views: i === 0 ? 50 : 0, eng: 0 }));
  assert.strictEqual(C.trendShouldReread(snap2, surged, now - 31 * 60000, now, false), true);
});

t('buildHitPosts engagements 不含收藏、同分比曝光', () => {
  const mk = (id, views, likes, bookmarks) => ({ id, authorHandle: 'me', kind: 'post', text: 'post ' + id, views, likes, reposts: 0, replies: 0, bookmarks, createdAt: now - 3600000 });
  const r = C.buildHitPosts([mk('a', 1000, 10, 500), mk('b', 2000, 20, 0)], 'me', now, { sortBy: 'eng' });
  const rows = r.top || r.posts || r.items;
  assert.ok(rows && rows.length === 2, JSON.stringify(Object.keys(r)));
  assert.strictEqual(rows[0].id, 'b'); // engRate 同为 1%，曝光大者先；a 的收藏不进分子
  assert.strictEqual(rows.find((x) => x.id === 'a').eng, 10);
});

t('buildDiagnosticReport reporting/deliveryFailures 透传截 20', () => {
  const fails = Array.from({ length: 25 }, (_, i) => ({ i }));
  const r = C.buildDiagnosticReport({ now, reporting: { ok: true }, deliveryFailures: fails });
  assert.deepStrictEqual(r.reporting, { ok: true });
  assert.strictEqual(r.deliveryFailures.length, 20);
  assert.strictEqual(r.deliveryFailures[0].i, 5);
  const r2 = C.buildDiagnosticReport({ now });
  assert.ok(!('reporting' in r2) && !('deliveryFailures' in r2));
  const r3 = C.buildDiagnosticReport({ now, reporting: undefined, deliveryFailures: fails });
  assert.ok(!('reporting' in r3) && r3.deliveryFailures.length === 20);
});

t('profileText 只 trim 保留内部空白与换行', () => {
  const out = C.profileText({ audience: '  独立  开发者 ', tone: '口语\n自然', method: '清单', extra: ' 第一行\n  第二行 ' }, 'zh');
  assert.ok(out.includes('写给谁：独立  开发者'), out);
  assert.ok(out.includes('语气：口语\n自然'), out);
  assert.ok(out.includes('第一行\n  第二行'), out);
});

t('proofTerms 均值 over 全部已知、严格大于、无最少样本', () => {
  const recent = now - 86400000;
  const posts = [
    { views: 46, createdAt: recent, text: 'alpha topic' },
    { views: 34, createdAt: recent, text: 'beta topic' },
  ];
  assert.ok(!C.proofTerms(posts, now).includes('alpha')); // 46 不严格大于 40*1.15
  const posts2 = [
    { views: 200, createdAt: recent, text: 'gamma topic' },
    { views: 100, createdAt: now - 200 * 86400000, text: 'oldpost topic' },
  ];
  const terms = C.proofTerms(posts2, now); // mean=150，200>172.5 且 90 天内
  assert.ok(terms.includes('gamma'), terms.join(','));
  assert.ok(!terms.includes('oldpost'));
});

t('swapPick 排除转帖，rateGateUntil 钳制 60s..30min', () => {
  const items = [
    { id: 'rt', kind: 'retweet', views: 99999, velocity: 9999, isHighMatch: true },
    { id: 'ok', kind: 'post', views: 5000, velocity: 2000 },
  ];
  assert.strictEqual(C.swapPick(items, {}, {}, [], now).id, 'ok');
  assert.strictEqual(C.rateGateUntil(now, 0, 429, (now + 5000) / 1000), now + 60000);
  assert.strictEqual(C.rateGateUntil(now, 0, 429, (now + 3600000) / 1000), now + 30 * 60000);
  assert.strictEqual(C.rateGateUntil(now, 0, 429, 0), now + 15 * 60000);
});

t('reply parseDraftResponse decision/blacklistReason，AI 账号 bot', () => {
  const cands = [
    { id: '1', author: 'alice', text: 'hi' },
    { id: '2', author: 'bob', text: 'spammy' },
    { id: '3', author: 'grok', text: 'ai here' },
  ];
  const raw = JSON.stringify([
    { id: '1', reply: '谢谢分享，这个角度很有意思', risk: 'none', riskNote: '' },
    { id: '2', reply: '', risk: 'spam', riskNote: '广告' },
    { id: '3', reply: 'hello', risk: 'none', riskNote: '' },
  ]);
  const out = R.parseDraftResponse(raw, cands);
  assert.strictEqual(out[0].decision, 'reply');
  assert.strictEqual(out[0].blacklistReason, 'skip');
  assert.strictEqual(out[0].replyText, out[0].draft);
  assert.strictEqual(out[1].decision, 'skip');
  assert.strictEqual(out[1].blacklistReason, 'spam');
  assert.strictEqual(out[2].risk, 'ai');
  assert.strictEqual(out[2].blacklistReason, 'bot');
  const st = R.applyDecision({}, out[2], 'block');
  assert.strictEqual(st.blacklist[0].reason, 'bot');
});

t('parseGrokCreditsConfig 无 usedPct 有时间戳按 0%', () => {
  const sec = Math.floor(now / 1000) + 86400;
  const varint = (v) => { const b = []; let x = v; while (x > 127) { b.push((x % 128) | 128); x = Math.floor(x / 128); } b.push(x); return b; };
  const tsSub = [0x08, ...varint(sec)];
  const cfg = [0x2a, tsSub.length, ...tsSub]; // field 5 reset
  const payload = [0x0a, cfg.length, ...cfg];
  const frame = new Uint8Array([0, 0, 0, 0, payload.length, ...payload]);
  const r = A.parseGrokCreditsConfig(frame);
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  assert.strictEqual(r.usedPct, 0);
  assert.strictEqual(r.remainingPct, 100);
  assert.strictEqual(r.resetAtMs, sec * 1000);
});

t('parseOverview legacy 昵称与 userId，parseRewardsLines totalSource', () => {
  const ts = now - 86400000;
  const o = S.parseOverview({ data: { viewer_v2: { user_results: { result: {
    rest_id: '12345', legacy: { name: '顽石', screen_name: 'lostindream' },
    current_time_series: [{ timestamp: ts, engagement_type: 'Displayed', count: 100, is_engaging_user_verified: true }],
  } } } } });
  assert.strictEqual(o.displayName, '顽石');
  assert.strictEqual(o.userId, '12345');
  const lines = S.parseRewardsLines(['$12.34', '累计收益']);
  assert.strictEqual(lines.total, 12.34);
  assert.strictEqual(lines.totalSource, 'rewards');
  const lines2 = S.parseRewardsLines(['Next payout', 'Dec 18, 2026', '$10.00', 'Dec 4, 2026']);
  assert.strictEqual(lines2.totalSource, 'payouts');
  assert.strictEqual(lines2.total, 10);
});

t('jetfuel 非法 UTF-8 段丢弃、fallback totalSource', () => {
  const good = Buffer.from('Total earnings', 'utf8');
  const bad = Buffer.from([0x61, 0xff, 0x62]); // a<invalid>b
  const frame = Buffer.concat([
    Buffer.from([0, bad.length]), bad,
    Buffer.from([0, good.length]), good,
  ]);
  const strs = J.extractJetfuelStrings(new Uint8Array(frame));
  assert.deepStrictEqual(strs, ['Total earnings']);
  const r = J.parseOcrLines(['$5.00', 'Total']);
  assert.strictEqual(r.totalSource, 'rewards');
});

t('benchmarks merge 双认 reposts', () => {
  const st = { list: [{ handle: 'alice', posts: [] }], candidates: [], dismissed: [] };
  const bm = BC.mergeBenchmarkTweets(st, 'alice', [
    { id: '9', authorHandle: 'alice', text: 'hello benchmark post', createdAt: now - 3600000, views: 100, likes: 10, reposts: 7, replies: 1, bookmarks: 2 },
  ], now, {});
  assert.strictEqual(bm.posts[0].retweets, 7);
});

t('exposure ensureSnapshot 未来帖 open=0', () => {
  const day = E.keyOf(now, 0);
  const posts = { f1: { id: 'f1', ts: now + 86400000, counts: { view: 500 }, kind: 'post' } };
  const out = E.ensureSnapshot({}, posts, day, now, 0);
  assert.strictEqual(out[day].open.f1, 0);
});

console.log(n + ' passed, 0 failed');
