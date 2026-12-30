/* 商店版 0.1.26 第十一轮 C 区：core 逻辑扫遗漏。
 * 出处：core/estimate.js:449-521 exposureInsights、core/studio.js:43-99
 * profileText/snapshot、core/tz.js getOptionMeta searchText、
 * core/copilot.js:36/60-94 X_URL_RE/countXWeightedChars、
 * core/radar.js:611-659 buildVelocityInsight、
 * core/benchmarks.js:57-61 trackLabel、489-505 sortBenchmarksForVoice。 */
'use strict';
const assert = require('assert');
const C = require('../src/workbench-core.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };

// estimate.js conversionOpportunity：best 可为曝光第一名、对照为其余汇总、
// 无 1.5 倍门槛，率 2 位小数严格高于基线即报；三类信号可同时返回。
t('conversion 第一名也可报、无倍数门槛', () => {
  const posts = [
    { kind: 'post', views: 10000, follows: 30, text: 'top', createdAt: 1000 },
    { kind: 'post', views: 9000, follows: 9, text: 'peer', createdAt: 1000 },
  ];
  const f = C.exposureFindings({ dailyRows: [], posts, fromKey: '1970-01-01', todayStartMs: 2000 });
  assert.strictEqual(f.length, 1);
  assert.strictEqual(f[0].type, 'conversion');
  assert.strictEqual(f[0].text, 'top');
  assert.strictEqual(f[0].rank, 1);
  assert.strictEqual(f[0].ratePct, 0.3);
  assert.strictEqual(f[0].basePct, 0.1);
});
t('conversion 第一名无实测值整组跳过、engagements 不含收藏', () => {
  const posts = [
    { kind: 'post', views: 10000, text: 'top', createdAt: 1000 },
    { kind: 'post', views: 2000, follows: 50, text: 'gem', createdAt: 1000 },
    { kind: 'post', views: 1500, follows: 3, text: 'peer', createdAt: 1000 },
  ];
  const f = C.exposureFindings({ dailyRows: [], posts, fromKey: '1970-01-01', todayStartMs: 2000 });
  assert.ok(!f.some((x) => x.type === 'conversion' && x.metric === 'follows'), JSON.stringify(f));
});
t('format 两率不等即报（无 1.5 倍门槛）', () => {
  const posts = [
    { kind: 'article', views: 10000, follows: 12, text: 'a1', createdAt: 1000 },
    { kind: 'article', views: 10000, follows: 12, text: 'a2', createdAt: 1000 },
    { kind: 'post', views: 10000, follows: 10, text: 'p1', createdAt: 1000 },
    { kind: 'post', views: 10000, follows: 10, text: 'p2', createdAt: 1000 },
  ];
  const f = C.exposureFindings({ dailyRows: [], posts, fromKey: '1970-01-01', todayStartMs: 2000 });
  const fmt = f.find((x) => x.type === 'format');
  assert.ok(fmt, JSON.stringify(f));
  assert.strictEqual(fmt.articleRate, 12);
  assert.strictEqual(fmt.postRate, 10);
  assert.strictEqual(fmt.text, 'p1');
});
// estimate.js reachOpportunity：小幅反向也报、今日 UTC 行不比、
// 无上周配对时比量最高日与占比最高日。
t('reach 小幅反向即报、排除今日行', () => {
  const daily = [
    { key: '2026-12-01', views: 10000, verified: 1000 },
    { key: '2026-12-08', views: 11000, verified: 1050 },
    { key: '2026-12-09', views: 99999, verified: 1 },
  ];
  const f = C.exposureFindings({ dailyRows: daily, posts: [], fromKey: '2026-12-01', utcTodayKey: '2026-12-09' });
  const r = f.find((x) => x.type === 'reach');
  assert.ok(r, JSON.stringify(f));
  assert.strictEqual(r.key, '2026-12-08');
  assert.strictEqual(r.dViews, 50);
});
t('reach 无上周配对走本期极值日对比', () => {
  const daily = [
    { key: '2026-12-05', views: 10000, verified: 2000 },
    { key: '2026-12-06', views: 30000, verified: 3000 },
  ];
  const f = C.exposureFindings({ dailyRows: daily, posts: [], fromKey: '2026-12-05', utcTodayKey: '2026-12-09' });
  const r = f.find((x) => x.type === 'reach');
  assert.ok(r, JSON.stringify(f));
  assert.strictEqual(r.key, '2026-12-06');
  assert.strictEqual(r.priorKey, '2026-12-05');
});

// studio.js snapshot/translationFields：译文随选题保留、正文空回退译文。
t('选题归一保留译文与语言、正文空回退', () => {
  const lib = C.normalizeLibrary({ topic: [
    { id: '1', text: '原文', translatedText: '译'.repeat(4000), translatedLang: 'zh-CN', authorName: '名'.repeat(90) },
    { id: '2', text: '', translatedText: '只有译文' },
  ] });
  assert.strictEqual(lib.topic[0].translatedText.length, 3500);
  assert.strictEqual(lib.topic[0].translatedLang, 'zh-CN');
  assert.strictEqual(lib.topic[0].authorName.length, 80);
  assert.strictEqual(lib.topic[1].text, '只有译文');
});
// studio.js profileText：en Style + 冒号空格、extra 附尾。
t('profileText en 标签与 extra', () => {
  assert.strictEqual(
    C.profileText({ audience: 'beginners', tone: 'plain', method: 'steps', extra: 'note' }, 'en'),
    'Audience: beginners\nTone: plain\nStyle: steps\nnote');
  assert.strictEqual(C.profileText({ audience: '新手' }, 'zh'), '写给谁：新手');
});
// tz.js searchText 含 cityEn/regionEn 全表（São Paulo 带音标可搜）。
t('时区搜索 São Paulo / Brazil', () => {
  assert.deepStrictEqual(C.matchTimezones('são').map((x) => x[0]), ['America/Sao_Paulo']);
  assert.ok(C.matchTimezones('brazil').some((x) => x[0] === 'America/Sao_Paulo'));
  assert.ok(C.matchTimezones('china').some((x) => x[0] === 'Asia/Shanghai'));
});
// copilot.js countXWeightedChars：多码点簇计 2、URL 终止符含】。
t('weightedChars 分解式与 URL 终止符', () => {
  assert.strictEqual(C.weightedChars('é'), 2);
  assert.strictEqual(C.weightedChars('https://x.com/a】'), 25);
  assert.strictEqual(C.weightedChars('www.example.com'), 23);
});
// radar.js buildVelocityInsight 归因兜底 fresh/steady。
t('radarTags fresh/steady 兜底', () => {
  const now = Date.now();
  assert.deepStrictEqual(
    C.radarTags({ views: 10, likes: 0, createdAt: now }, now).map((x) => x.id),
    ['sprout', 'fresh']);
  assert.deepStrictEqual(
    C.radarTags({ views: 10, likes: 0, createdAt: now - 5 * 3600000 }, now).map((x) => x.id),
    ['sprout', 'steady']);
});
// benchmarks.js trackLabel / sortBenchmarksForVoice。
t('trackLabel 与分身排序', () => {
  assert.strictEqual(BC.trackLabel('indie', 'en'), 'Indie & SaaS');
  assert.strictEqual(BC.trackLabel('growth', 'zh'), '蓝V运营');
  assert.strictEqual(BC.trackLabel('nope', 'en'), 'Custom');
  assert.strictEqual(BC.trackLabel('nope', 'zh'), '自定义');
  const list = [
    { handle: 'a', maxViews7d: 9, posts: [1], addedAt: 3 },
    { handle: 'b', lastUsedAsVoiceAt: 5 },
    { handle: 'c', maxViews7d: 99, posts: [1], addedAt: 1 },
    { handle: 'd', maxViews7d: 999, addedAt: 9 },
    { handle: '' },
  ];
  assert.deepStrictEqual(BC.sortBenchmarksForVoice(list).map((x) => x.handle), ['b', 'c', 'a', 'd']);
  assert.strictEqual(list[0].handle, 'a'); // 不改入参
});

console.log('\nround11_c_core: ' + n + ' passed');
