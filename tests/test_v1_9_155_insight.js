/* v1.9.155：时间线情报纯函数——势能评分/流速分档/格式化/风格DNA。零请求、无DOM。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const I = require('../src/insight-core.js');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (got ' + a + ', want ' + b + ')'); n++; };
const near = (a, b, m) => { assert(Math.abs(a - b) < 1e-6, m + ' (got ' + a + ', want ' + b + ')'); n++; };
const HOUR = 3600000;

for (const f of ['scoreTweet', 'classifyVelocity', 'tierLabel', 'formatVelocity', 'velocityBadge', 'rankWithVelocity', 'buildStyleDna'])
  eq(typeof I[f], 'function', 'export ' + f);
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/insight-core.js'), 'utf8'), sandbox);
eq(typeof sandbox.window.XAM.InsightCore.scoreTweet, 'function', 'browser UMD export');

// scoreTweet：1 小时 50000 浏览 + 10% 互动 -> velocity 50000, score 40+25=65
const now = Date.UTC(2026, 11, 12, 12);
let sc = I.scoreTweet({ createdAt: now - HOUR, views: 50000, likes: 5000 }, now);
near(sc.velocity, 50000, 'velocity 50k/h');
near(sc.engRate, 0.1, 'engRate 10%');
eq(sc.score, 65, 'score 40 velocity + 25 engagement (no rt/bm)');
// score 封顶 100
sc = I.scoreTweet({ createdAt: now - HOUR, views: 1e7, likes: 1e6, retweets: 1e6, bookmarks: 1e6 }, now);
ok(sc.score <= 100, 'score capped 100');
// 缺数据不猜
eq(I.scoreTweet({}, now).velocity, 0, 'no views -> velocity 0');
eq(I.scoreTweet({ views: 100 }, now).score, 1, 'no createdAt -> 原版 radar.js 默认 now/0.1h 地板 score 1');
eq(I.scoreTweet({ views: 100, createdAt: now - HOUR, likes: 'x' }, now).engRate, 0, 'bad likes treated 0');
eq(I.scoreTweet(null, now).score, 0, 'null safe');

// 流速分档
eq(I.classifyVelocity(0), 'sprout', '0 -> sprout');
eq(I.classifyVelocity(999), 'sprout', '999 -> sprout');
eq(I.classifyVelocity(1000), 'surging', '1000 -> surging');
eq(I.classifyVelocity(9999), 'surging', '9999 -> surging');
eq(I.classifyVelocity(10000), 'viral', '10000 -> viral');
eq(I.classifyVelocity(NaN), 'sprout', 'NaN -> sprout');
eq(I.tierLabel('viral', 'zh'), '核爆级', 'zh label');
eq(I.tierLabel('viral', 'en'), 'Viral', 'en label');

// 格式化
eq(I.formatVelocity(341), '341/h', 'format small');
eq(I.formatVelocity(1800), '1.8k/h', 'format k');
eq(I.formatVelocity(128000), '128k/h', 'format 128k');
eq(I.formatVelocity(1200000), '1.2M/h', 'format M');
eq(I.formatVelocity(-5), '0/h', 'negative clamped');

// velocityBadge
const badge = I.velocityBadge({ createdAt: now - HOUR, views: 5000, likes: 100 }, now);
ok(badge && badge.tier === 'surging', 'badge surging');
eq(badge.velocityText, '5k/h', 'badge velocity text (trailing .0 stripped)');
eq(I.velocityBadge({}, now), null, 'no data -> null badge');

// rankWithVelocity
const posts = [
  { id: 'slow', createdAt: now - 10 * HOUR, views: 1000, text: 'slow' },
  { id: 'fast', createdAt: now - HOUR, views: 20000, text: 'fast' },
  { id: 'noview', createdAt: now - HOUR, views: 0, text: 'no view' },
];
const ranked = I.rankWithVelocity(posts, now, 'zh', 5);
eq(ranked.length, 2, 'rank excludes no-view');
eq(ranked[0].id, 'fast', 'fast ranks first');
ok(ranked[0]._badge && ranked[0]._score > 0, 'rank attaches badge + score');
eq(I.rankWithVelocity(posts, now, 'zh', 1).length, 1, 'topN cap');
eq(I.rankWithVelocity(null, now).length, 0, 'null safe');
eq(posts[0]._score, undefined, 'input not mutated');

// buildStyleDna
const dnaPosts = [
  { views: 5000, likes: 100, text: '第一行表达' },
  { views: 2000, likes: 20, text: '第二行表达' },
  { views: 100, likes: 1, text: '低浏览不入选' },
];
const dna = I.buildStyleDna(dnaPosts, 1000);
eq(dna.sampleCount, 2, 'dna samples >=1000 views only');
ok(dna.samples.includes('第一行表达'), 'dna sample content');
ok(dna.avgEngRate > 0, 'dna avgEngRate positive');
eq(I.buildStyleDna([{ views: 10, text: 'x' }], 1000), null, 'no qualifying sample -> null');
eq(I.buildStyleDna(null, 1000), null, 'null safe');

// 硬边界
const core = fs.readFileSync(path.join(ROOT, 'src/insight-core.js'), 'utf8');
ok(!/fetch\(|chrome\.|document\.|XMLHttpRequest|\.click\(|execCommand/i.test(core), 'core has no network/DOM/write');

console.log('test_v1_9_155_insight: ' + n + ' pass');
