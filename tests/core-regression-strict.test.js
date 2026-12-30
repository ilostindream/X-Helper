'use strict';
/**
 * 第二十六轮 B区 core 逻辑：商店版 0.1.26 core vs src/*core*.js 同 fixture 双跑后
 * 仅三处真实口径差直接改（其余差异均为既有有意守卫/形状适配，见轮报）：
 * 1. core/estimate.js:372-390 topPosts engagements 排序档 + rate 优先
 *    分析字段 engagements（buildHitPosts 原只 views/eng 两档、eng 只算赞转回）。
 * 2. core/estimate.js:431 insights 平均字数码点计数（buildHitPosts.avgChars
 *    原 UTF-16 计数，emoji 双计，与 formulaStats.avgChars 不一致）。
 * 3. core/estimate.js:457-458 exposureInsights 两组严格 article/post
 *    （exposureFindings 原短帖组 kind!=='article'，rt 混入）。
 * 期望值均由商店版同 fixture 实跑得出。
 */
const assert = require('assert');
const C = require('../src/workbench-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T12:00:00Z');
const H = 3600000;

t('buildHitPosts engagements 排序档（estimate.js topPosts sortBy=engagements）', () => {
  const posts = [
    { id: '1', authorHandle: 'me', kind: 'post', views: 10000, engagements: 100, createdAt: now - H, text: 'a' },
    { id: '2', authorHandle: 'me', kind: 'post', views: 5000, engagements: 300, createdAt: now - H, text: 'b' },
    { id: '3', authorHandle: 'me', kind: 'post', views: 20000, engagements: 200, createdAt: now - H, text: 'c' },
  ];
  const r = C.buildHitPosts(posts, 'me', now, { days: 7, sortBy: 'engagements' });
  assert.deepStrictEqual(r.items.map((x) => x.id), ['2', '3', '1']); // 商店版同 fixture 输出
});

t('buildHitPosts engRate 优先分析字段 engagements（estimate.js rate）', () => {
  const posts = [
    { id: '1', authorHandle: 'me', kind: 'post', views: 10000, engagements: 500, likes: 1, reposts: 0, replies: 0, createdAt: now - H, text: 'a' },
    { id: '2', authorHandle: 'me', kind: 'post', views: 10000, likes: 100, reposts: 0, replies: 0, createdAt: now - H, text: 'b' },
  ];
  const r = C.buildHitPosts(posts, 'me', now, { days: 7, sortBy: 'eng' });
  assert.deepStrictEqual(r.items.map((x) => x.id), ['1', '2']);
  assert.strictEqual(r.items[0].engRate, 0.05);
  assert.strictEqual(r.items[1].engRate, 0.01); // 无 engagements 字段回退赞+转+回
});

t('buildHitPosts avgChars 码点计数（estimate.js insights [...text]）', () => {
  const posts = ['😀😀😀', 'ab', 'abcd'].map((text, i) => ({
    id: String(i), authorHandle: 'me', kind: 'post', views: 10000 - i, createdAt: now - H, text,
  }));
  const r = C.buildHitPosts(posts, 'me', now, { days: 7 });
  assert.strictEqual(r.avgChars, 3); // 商店版 insights「平均 3 字」；UTF-16 口径为 4
  assert.strictEqual(r.avgChars, r.formulaStats.avgChars);
});

t('exposureFindings rt 不进短帖组（estimate.js:457-458 严格 kind）', () => {
  const posts = [
    { kind: 'rt', views: 10000, follows: 50, text: 'rt-top', createdAt: 1000 },
    { kind: 'post', views: 9000, follows: 9, text: 'peer', createdAt: 1000 },
    { kind: 'post', views: 8000, follows: 8, text: 'peer2', createdAt: 1000 },
  ];
  const f = C.exposureFindings({ dailyRows: [], posts, fromKey: '1970-01-01', todayStartMs: 2000 });
  assert.ok(!f.some((x) => x.type === 'conversion'), JSON.stringify(f));
});

console.log('round26 b core', n, 'passed');
