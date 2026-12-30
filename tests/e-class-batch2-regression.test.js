/* E 类切除第二批回归：蓝V洞察/AI 建议自有重写后功能口径不变，
 * CSS 五段数值自有化后布局类名与交互选择器不变。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const DAY = 86400000;
const fromMs = Date.parse('2026-12-20T00:00:00Z');
const mk = (id, kind, views, extra, dayOff) => Object.assign({
  id, kind, views, createdAt: fromMs + (dayOff == null ? 1 : dayOff) * DAY + 3600000,
  text: '帖子正文 ' + id + ' 谈工具效率与复盘方法', title: '标题 ' + id + ' 工具效率复盘',
  url: 'https://x.com/a/status/' + id,
}, extra || {});
const posts = [
  mk('1', 'post', 20000, { follows: 10, bookmarks: 50, likes: 200, replies: 20, reposts: 30 }),
  mk('2', 'post', 10000, { follows: 40, bookmarks: 30, likes: 150, replies: 10, reposts: 10 }),
  mk('3', 'post', 5000, { follows: 5, bookmarks: 10, likes: 40, replies: 2, reposts: 3 }),
  mk('4', 'article', 30000, { follows: 20, bookmarks: 200, likes: 300, replies: 30, reposts: 40 }),
  mk('5', 'article', 15000, { follows: 60, bookmarks: 100, likes: 200, replies: 20, reposts: 20 }),
  mk('6', 'article', 8000, { follows: 8, bookmarks: 40, likes: 80, replies: 5, reposts: 5 }),
];
const daily = [];
for (let i = -7; i < 6; i++) {
  daily.push({
    key: new Date(fromMs + i * DAY).toISOString().slice(0, 10),
    views: 100000 + i * 1000, verified: i < 0 ? 20000 : 15000 + i * 2000,
  });
}

ok('exposureFindings 三类信号口径不变（转化/形态/触达）', () => {
  const f = C.exposureFindings({
    dailyRows: daily, posts, fromKey: '2026-12-20',
    todayStartMs: fromMs + 6 * DAY, utcTodayKey: '2026-12-26',
  });
  assert.deepStrictEqual(f.map((x) => x.type), ['conversion', 'format', 'reach']);
  assert.deepStrictEqual([f[0].metric, f[0].id, f[0].ratePct, f[0].basePct], ['follows', '5', 0.4, 0.07]);
  assert.deepStrictEqual([f[1].articleRate, f[1].postRate], [17, 16]);
  assert.deepStrictEqual([f[2].key, f[2].priorKey, f[2].dShare, f[2].dViews], ['2026-12-23', '2026-12-16', -0.4, 1000]);
  assert.deepStrictEqual(C.exposureFindings({}), []);
});

ok('AI 建议样本/解析/刷新口径不变，提示词为自有表达', () => {
  const ap = [];
  for (let i = 0; i < 8; i++) {
    ap.push(mk('a' + i, i % 2 ? 'article' : 'post', 5000 + i * 3000, {
      follows: 5 + i * 7, bookmarks: 20 + i * 11, engagements: 100 + i * 40,
      text: '工具效率复盘方法 第' + i + '篇 具体做法与例子',
      title: '工具效率复盘方法 ' + i, noteExcerpt: '工具效率复盘方法 节选 ' + i,
    }, i % 5));
  }
  const now = fromMs + 6 * DAY;
  const sample = C.exposureAdviceSample(ap, daily, { from: '2026-12-20', now, lang: 'zh' });
  assert.ok(sample && sample.sources.length >= 2 && sample.sources.length <= 10);
  const prompt = C.exposureAdvicePrompt(sample, 'zh');
  for (const s of ['第一步查重', '第二步配对', '第三步选指标', '引文规则', '最后反查', '{"cards":[]}']) {
    assert.ok(prompt.includes(s), s);
  }
  assert.strictEqual(C.parseExposureAdvice('{"cards":[]}', sample, now).cards.length, 0);
  assert.strictEqual(C.parseExposureAdvice('不是 JSON', sample, now), null);
  assert.strictEqual(C.exposureAdviceDue(null, sample.signature, now, { from: '2026-12-20', lang: 'zh' }), true);
});

ok('小段口径不变：分栏/序列化/可见帖过滤', () => {
  const split = C.payoutBarSplit([{ kind: 'accrual' }, { kind: 'estimate' },
    ...Array.from({ length: 6 }, () => ({ kind: 'paid' }))]);
  assert.deepStrictEqual([split.left.length, split.right.length, split.useSplit, split.showScrollHint], [2, 6, true, true]);
  assert.ok(C.classifySkillPrompt({}).endsWith('[null,null]'));
  assert.ok(C.classifySkillPrompt({ summary: 'S' }).endsWith('["S",null]'));
  const now = fromMs + 6 * DAY;
  const visible = C.visibleHotTweets([
    { id: '1', authorHandle: 'bob', text: 'hi', views: 1000, createdAt: now - 3600000 },
    { id: '1', authorHandle: 'bob', text: 'dup', views: 2000, createdAt: now - 3600000 },
    { id: '2', authorHandle: 'me', text: 'self', views: 2000, createdAt: now - 3600000 },
    { id: '3', authorHandle: 'amy', text: 'low', views: 499, createdAt: now - 3600000 },
  ], now, 'me');
  assert.deepStrictEqual(visible.map((x) => x.id), ['1']);
});

ok('CSS 五段自有数值且交互选择器保留', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.css'), 'utf8');
  for (const s of [
    '.xexp-modal{', 'max-width:528px', 'border-radius:20px',
    '.xwb-vi{position:relative;display:flex;gap:9px',
    '.xwb-vi-card{', 'scroll-snap-align:start',
    '.xwb-delta svg{width:1.08em', '.xwb-delta.down svg{transform:scaleY(-1)}',
    '.xwb-tip-layer.wide{max-width:min(332px', '.xwb-sw-posts-pair{display:grid;gap:11px 26px}',
    'animation: hs-float 3.4s ease-in-out infinite',
    '.xwb-sprite-inline[data-mood="wave"] .hs-arm-l { animation: hs-wave-hi .62s',
    '@media (prefers-reduced-motion: reduce){.xwb-sprite-inline',
  ]) assert.ok(css.includes(s), s);
  const core = fs.readFileSync(path.join(__dirname, '..', 'src/workbench-core.js'), 'utf8');
  assert.ok(!core.includes('提示词逐字照原版') && !core.includes('照商店版 core/estimate.js:449'), 'core 本批段落出处自述已清');
});

console.log('e-class-batch2 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
