/* 商店版 0.1.26 深度对比第三轮残差：
 * 详情页 mergeArticleDetails 触发 / needExcerpt / 分享卡统计时区 /
 * spot-tip 箭头淡入 / share-poster 结构层 820 / 趋势 JSON rows /
 * rpm 已赚悬浮。出处：net-tap.js、main.js:466/1604、share.js、
 * styles.js spot、radar-trend.js、view.js estimateTip。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (p) => fs.readFileSync(p, 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

// 1 详情页触发
ok('tap: TweetDetail/TweetResultByRestId → articleDetail，ok/status 门+article 正则', () => {
  const tap = read('src/earnings-tap.js');
  assert.ok(tap.includes("['tweetdetail', 'tweetresultbyrestid'].map((op) => [op, 'articleDetail'])"));
  assert.ok(tap.includes('ARTICLE_BODY_RE') && tap.includes('article(?:_results|Results)'));
  assert.ok(tap.includes("kind === 'articleDetail'") && tap.includes('!res.ok') && tap.includes('this.status < 200'));
  assert.ok(!/Bearer [A-Za-z0-9]/.test(tap), '不硬编码 bearer');
});
ok('ui: articleDetail 分支 mergeArticleDetails 只补库内 article', () => {
  const ui = read('src/earnings-ui.js');
  assert.ok(ui.includes("kind === 'articleDetail'"));
  assert.ok(ui.includes('SC.mergeArticleDetails(posts, parsed)'));
  const SC = require('../src/earnings-sync-core.js');
  const posts = [
    { id: '1', kind: 'article', text: '标题', articleExcerpt: null },
    { id: '2', kind: 'article', text: null, articleExcerpt: null },
    { id: '3', kind: 'post', text: 'x' },
  ];
  const out = SC.mergeArticleDetails(posts, {
    titles: { 2: '新标题', 9: '他人' },
    excerpts: { 1: { kind: 'excerpt', text: '摘要一' }, 2: { kind: 'excerpt', text: '摘要二' }, 3: { kind: 'excerpt', text: '不该补' }, 9: { kind: 'excerpt', text: '他人摘要' } },
  });
  assert.strictEqual(out[0].articleExcerpt.text, '摘要一');
  assert.strictEqual(out[1].title, '新标题');
  assert.strictEqual(out[2].articleExcerpt, undefined);
  assert.strictEqual(out.length, 3, '不串入他人文章');
});
ok('needExcerpt: enrolled+grok 引擎+21 天窗口（原版 main.js:466）', () => {
  const ui = read('src/earnings-ui.js');
  assert.ok(ui.includes("meta.status === 'enrolled'"));
  assert.ok(ui.includes("['grok', 'x-grok'].includes(engine)"));
  assert.ok(ui.includes('Date.now() - 21 * 86400000'));
  assert.ok(ui.includes('needExcerpt && !p.articleExcerpt'));
});

// 2 分享卡统计时区

// 3 share-poster 结构层

// 4 spot-tip
ok('spot-tip 箭头四边+--ax/--ay+持久 DOM+淡入 show', () => {
  const wb = read('src/workbench.js');
  const css = read('src/workbench.css');
  const ocss = read('src/onboarding-spotlight.css');
  for (const side of ['left', 'right', 'top', 'bottom']) {
    assert.ok(css.includes('.spot-tip[data-side="' + side + '"]::after'), side);
    assert.ok(ocss.includes('.xwb-spot-tip[data-side="' + side + '"]::after'), 'ocss ' + side);
  }
  assert.ok(wb.includes('function ensureSpotlight()'));
  assert.ok(wb.includes("arrowVar: '--ay'") && wb.includes("arrowVar: '--ax'") && wb.includes('setProperty(place.arrowVar'));
  assert.ok(wb.includes('tipEl.dataset.side = place.side'));
  assert.ok(wb.includes("classList.add('show')") && wb.includes('requestAnimationFrame'));
  assert.ok(!wb.includes("spotlightEl.innerHTML =\n      '<div class=\"xwb-spotlight"), '不再每次重建');
  assert.ok(wb.includes('已嵌入主页右侧栏') && wb.includes('已常驻在页面右下角'), 'homeCard 双版文案');
  assert.ok(wb.includes("target.getAttribute('href') || cfg.href"), 'hint href 来源原版');
});

// 5 趋势 JSON rows
ok('buildTrendPrompt 原版 JSON rows 全字段', () => {
  const C = require('../src/workbench-core.js');
  const now = Date.now();
  const items = [
    { text: '原文', translatedText: ' 译文 ', views: 7200, createdAt: now - 3600000, engRate: 0.05, isHighMatch: true, hasVideo: true },
    { text: '二', views: 100, createdAt: now - 3600000, engRate: 0 },
  ];
  const p = C.buildTrendPrompt(items, 'zh', ['AI'], now);
  const payload = JSON.parse(p.split('\n').pop());
  assert.deepStrictEqual(payload.keywords, ['AI']);
  assert.strictEqual(payload.rows[0].text, '译文');
  assert.strictEqual(payload.rows[0].media, 'video');
  assert.strictEqual(payload.rows[0].avgPerHour, 7200);
  assert.strictEqual(payload.rows[0].engagementPct, 5);
  assert.strictEqual(payload.rows[0].match, true);
  assert.ok(!('match' in payload.rows[1]) && !('recentPerHour' in payload.rows[1]));
  assert.ok(p.includes('你帮一位 X 创作者看热点') && p.includes('用简体中文，合计40至70字，最多两句。'));
  assert.ok(C.buildTrendPrompt(items, 'en', [], now).includes('Write in English, at most 25 words.'));
});

// 6 rpm 已赚悬浮
ok('earned 悬浮全模式挂图例，柱内 fillPx>=18 门，estimateTip 三分支', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('function renderEstimateTip(kind)'));
  assert.ok(wb.includes('function renderEarnedTip()'));
  assert.ok(wb.includes('ctx.refEarnedTip = ctx.showEarnedAll')); // 第十三批轨A：柱图上下文 ctx
  assert.ok(wb.includes('withTip ? ctx.refEarnedTip')); // 第十三批轨A：fillPx>=18 门收口 withTip
  assert.ok(wb.includes("cyc.method === 'history'"));
  assert.ok(wb.includes('取最近几次发放金额的中位数'));
  assert.ok(wb.includes('近 3 期参考单价') || wb.includes("'近 ' + n + ' 期参考单价'"));
});

console.log('align round3: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
