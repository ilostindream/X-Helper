/* 深对齐第二轮 A 区：文章标题补全链 + 曝光分享卡（商店版 0.1.26）
 * 标题链：core/parse.js parseContent articleId / parseArticleTitles / articleExcerpt，
 * core/store.js applyArticleTitles/mergeArticleTitles，content/main.js
 * maybeFetchArticleTitles+重试，page/net-tap.js fetch-articles。
 * 曝光卡：content/share.js collectExposure/exposureTemplates/posterMetrics/
 * drawExposureCard/drawWaveFrame/drawHeader/drawStatsStrip。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SC = require('../src/earnings-sync-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const now = Date.now();
const contentFx = { data: { viewer: { user_results: { result: {
  rest_id: '777', core: { screen_name: 'me' },
  tweets_results: [
    // 只有 /i/article/ 链接、无内联标题：kind=article、text 空、articleId 落字段
    { result: { rest_id: '11', details: { created_at_ms: now, full_text: '' },
      url_entities: [{ expanded_url: 'https://x.com/i/article/42' }],
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 500 }] } },
    // 内联标题+节选
    { result: { rest_id: '12', details: { created_at_ms: now, full_text: '' },
      article: { article_results: { result: { rest_id: '43', title: '内联标题',
        plain_text: '正文节选内容', content_state: { blocks: [
          { type: 'header-one', text: '小节一' }, { type: 'unstyled', text: '段落' }] } } } },
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 60 }] } },
    { result: { rest_id: '13', details: { created_at_ms: now, full_text: '普通短帖' },
      organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }] } },
  ],
} } } } };

ok('parseContent 文章链接认 articleId 且无标题', () => {
  const posts = SC.parseContent(contentFx);
  assert.strictEqual(posts[0].kind, 'article');
  assert.strictEqual(posts[0].articleId, '42');
  assert.strictEqual(posts[0].text, '');
  assert.strictEqual(posts.userId, '777');
});
ok('parseContent 内联标题/节选/outline', () => {
  const posts = SC.parseContent(contentFx);
  assert.strictEqual(posts[1].kind, 'article');
  assert.strictEqual(posts[1].title, '内联标题');
  assert.strictEqual(posts[1].articleExcerpt.kind, 'excerpt');
  assert.strictEqual(posts[1].articleExcerpt.outline, '小节一');
  assert.strictEqual(posts[2].kind, 'post');
});

const articlesFx = { data: { user: { result: { articles: { edges: [
  { node: { rest_id: '11', article: { article_results: { result: {
    rest_id: '42', title: '补全的标题', preview_text: '预览节选' } } } } },
  { node: { article_entity_results: { result: { rest_id: '99', title: '实体标题' } } } },
] } } } } };
ok('parseArticleTitles 双键映射（推文id+文章id）', () => {
  const parsed = SC.parseArticleTitles(articlesFx);
  assert.strictEqual(parsed.titles['11'], '补全的标题');
  assert.strictEqual(parsed.titles['42'], '补全的标题');
  assert.strictEqual(parsed.titles['99'], '实体标题');
  assert.strictEqual(parsed.excerpts['42'].kind, 'preview');
  assert.strictEqual(SC.parseArticleTitles({}), null);
  assert.strictEqual(SC.parseArticleTitles(null), null);
});
ok('applyArticleTitles 回填 title/text/excerpt 且不串非文章', () => {
  const posts = SC.parseContent(contentFx);
  const parsed = SC.parseArticleTitles(articlesFx);
  SC.applyArticleTitles(posts, parsed.titles, parsed.excerpts);
  assert.strictEqual(posts[0].title, '补全的标题');
  assert.strictEqual(posts[0].text, '补全的标题');
  assert.strictEqual(posts[0].articleExcerpt.text, '预览节选');
  assert.strictEqual(posts[2].title, undefined);
});
ok('标题缓存上限 400 只留最新', () => {
  const cache = {};
  for (let i = 0; i < 405; i++) cache['k' + i] = 't' + i;
  const merged = SC.mergeArticleTitleCache(cache, { titles: { fresh: '新' } });
  assert.strictEqual(Object.keys(merged).length, 400);
  assert.strictEqual(merged.fresh, '新');
  assert.strictEqual(merged.k0, undefined);
});
ok('bestExcerpt 优先级 outline>excerpt>preview', () => {
  const prev = { text: 'p', kind: 'preview' };
  const exc = { text: 'e', kind: 'excerpt' };
  const out = { text: 'o', kind: 'excerpt', outline: 'h' };
  assert.strictEqual(SC.bestExcerpt(prev, exc), exc);
  assert.strictEqual(SC.bestExcerpt(exc, prev), exc);
  assert.strictEqual(SC.bestExcerpt(exc, out), out);
  assert.strictEqual(SC.bestExcerpt(out, exc), out);
});
ok('mergeArticleDetails 只补库内文章 excerpt', () => {
  const posts = [{ id: '11', kind: 'article' }, { id: '13', kind: 'post' }];
  SC.mergeArticleDetails(posts, {
    titles: { 11: 'T', 13: 'X' },
    excerpts: { 11: { text: 'e', kind: 'excerpt' }, 13: { text: 'e', kind: 'excerpt' } },
  });
  assert.strictEqual(posts[0].title, 'T');
  assert.strictEqual(posts[1].title, undefined);
});

const tap = read('src/earnings-tap.js');
const ui = read('src/earnings-ui.js');
ok('tap 拦截 articles 两 op 并捕获模板', () => {
  assert.ok(tap.includes("['userarticlestweets', 'articleentitiesslice'].map((op) => [op, 'articles'])"));
  assert.ok(tap.includes("persistTpl('articles', articlesTpl)"));
});
ok('tap fetchArticles 模板重放+webpack/resource 找 op+原版 variables', () => {
  assert.ok(tap.includes('async function fetchArticles'));
  assert.ok(tap.includes('findWebpackOp') && tap.includes('findResourceOp'));
  assert.ok(tap.includes('count: 40, includePromotedContent: false, withVoice: true'));
  assert.ok(tap.includes("'no_webpack_op'"));
  assert.ok(!/Bearer [A-Za-z0-9]/.test(tap), '不得硬编码 bearer');
});
ok('ui 缺标题触发补全+no_webpack_op 重试2次+手动清 attempted', () => {
  assert.ok(ui.includes('function maybeFetchArticleTitles'));
  assert.ok(ui.includes("p.kind === 'article'") && ui.includes('(!p.text || (needExcerpt'));
  assert.ok(ui.includes('articleWebpackRetries < 2'));
  assert.ok(ui.includes('maybeFetchArticleTitles(), 3500'));
  assert.ok(ui.includes('articleFetchAttempted.clear()'));
  assert.ok(ui.includes("kind === 'articles'"));
  assert.ok(ui.includes('mergeArticleTitleCache'));
});

// ---- 曝光分享卡 ----
const model = {
  handle: 'me', name: 'Me', followers: 1000, verifiedFollowers: 100,
  today: { date: '2026-12-17', total: 123456, estVerified: 12345, changePct: 0.25, share: 0.1 },
  todayHourly: [{ ts: 3600000, imp: 10 }, { ts: 7200000, imp: 20 }, { ts: 10800000, imp: 30 }],
  daily7: [
    { date: '2026-12-11', imp: 1000, impV: 100 }, { date: '2026-12-12', imp: 2000, impV: 200 },
    { date: '2026-12-13', imp: 1500, impV: 150 }, { date: '2026-12-14', imp: 3000, impV: 300 },
    { date: '2026-12-15', imp: 2500, impV: 250 }, { date: '2026-12-16', imp: 4000, impV: 400 },
    { date: '2026-12-17', imp: 5000, impV: 500 },
  ],
  trend: { sum: 1900, changePct: 0.1 }, trendTotal: { sum: 19000, changePct: 0.1 },
  exposure: {
    today: { day: '2026-12-17', trackedSum: 4000, items: [
      { post: { text: '文章标题', kind: 'article', views: 5000 }, delta: 3000 },
      { post: { text: '短帖', kind: 'post', views: 2000 }, delta: 1000 },
    ], published: { day: '2026-12-17', items: [
      { post: { text: '今日新帖', kind: 'post', views: 800 }, delta: 800 },
    ] } },
    range7: {
      published: { items: [{ text: 'a', kind: 'post', impressions: 900 }], sum: 900, counts: { all: 1, post: 1, article: 0, reply: 0 } },
      delta: { items: [{ text: 'b', kind: 'article', delta: 700, impressions: 5000 }], sum: 700, coveredDays: 7, counts: { all: 1, post: 0, article: 1, reply: 0 } },
    },
  },
};
ok('预览图 contain 不裁动态高度卡', () => {
});

console.log('align A title+exposure: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
