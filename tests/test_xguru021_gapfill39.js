'use strict';
const assert = require('assert');
const fs = require('fs');
const C = require('../src/workbench-core.js');

const items = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1), text: '热帖内容' + i, translatedText: i === 0 ? '译文零' : '',
  velocity: 2000 + i, engRate: 0.0123, isHighMatch: i === 1,
  hasVideo: i === 2, mediaCount: i === 3 ? 2 : 0, authorHandle: 'secret' + i,
  views: 10000 + i * 100, createdAt: Date.now() - 5*3600e3, likes: 10, retweets: 2, replies: 3, bookmarks: 4
}));

// prompt 口径照商店版 radar-trend buildPrompt：JSON rows{n,text,media,avgPerHour,engagementPct,match}，不传 handle
const zh = C.buildTrendPrompt(items, 'zh', ['AI', '智能体']);
const payload = JSON.parse(zh.split('\n').pop());
assert.deepStrictEqual(payload.keywords, ['AI', '智能体'], 'keywords in json');
assert.strictEqual(payload.rows[0].text, '译文零', 'row1 translated first');
assert.strictEqual(payload.rows[0].avgPerHour, 2000, 'avgPerHour rounded velocity');
assert.strictEqual(payload.rows[0].engagementPct, 1.23, 'engagementPct 2dp');
assert.strictEqual(payload.rows[0].media, 'none', 'media none');
assert.strictEqual(payload.rows[1].match, true, 'high match mark');
assert.strictEqual(payload.rows[2].media, 'video', 'media video');
assert.strictEqual(payload.rows[3].media, 'image', 'media image');
assert.ok(zh.includes('40至70字') && zh.includes('"summary"') && zh.includes('"sources"'), 'json short summary');
assert.ok(!zh.includes('@secret') && !zh.includes('secret0'), 'no handle leaked');
assert.ok(C.buildTrendPrompt(items, 'en').includes('at most 25 words'), 'en length');
assert.ok(C.buildTrendPrompt(items, 'ja').includes('40〜70'), 'ja length');
const capped = JSON.parse(C.buildTrendPrompt(Array.from({ length: 50 }, (_, i) => ({ id: i, text: 'x' })), 'zh').split('\n').pop());
assert.strictEqual(capped.rows.length, 40, 'pool cap 40');

// 解析校验
const ok = C.parseTrendReading('前缀 {"summary":"多帖集中在AI智能体发布，互动高，适合用对比实测切入。","sources":[2,1,2,99]} 后缀', items, 'zh');
assert.deepStrictEqual(ok.ids, ['2', '1'], 'sources dedupe map');
assert.ok(!/[#*`]/.test(ok.summary), 'no markdown in summary');
assert.strictEqual(C.parseTrendReading('## 主题一 **什么在热** 长文', items, 'zh'), null, 'markdown longform rejected');
assert.strictEqual(C.parseTrendReading('{"summary":"' + '长'.repeat(90) + '","sources":[1,2]}', items, 'zh'), null, 'overlong rejected');
assert.strictEqual(C.parseTrendReading('{"summary":"短","sources":[1]}', items, 'zh'), null, 'need >=2 sources');
assert.strictEqual(C.parseTrendReading('{"summary":"短","sources":[1.5,"x"]}', items, 'zh'), null, 'bad source numbers');
assert.strictEqual(C.parseTrendReading('not json', items, 'zh'), null, 'no json rejected');

// 快照与重读判定
const snap = C.trendSnapshot(items);
assert.strictEqual(snap.length, 12);
assert.ok(!('text' in snap[0]), 'snapshot no post text');
const now = 1000000000000;
assert.strictEqual(C.trendShouldReread(null, items, 0, now, false), true, 'first read');
assert.strictEqual(C.trendShouldReread(snap, items, now - 10 * 60000, now, false), false, 'within 15m never');
assert.strictEqual(C.trendShouldReread(snap, items, now - 20 * 60000, now, true), true, 'lang change after 15m');
assert.strictEqual(C.trendShouldReread(snap, items, now - 90 * 60000, now, false), false, 'no change no reread');
const churned = items.map((x, i) => i < 4 ? { ...x, id: 'new' + i } : x);
assert.strictEqual(C.trendShouldReread(snap, churned, now - 20 * 60000, now, false), true, 'top10 churn >=4');
const surged = items.map((x, i) => i === 0 ? { ...x, views: x.views * 1.2 } : x);
assert.strictEqual(C.trendShouldReread(snap, surged, now - 31 * 60000, now, false), true, '30m surge');
assert.strictEqual(C.trendShouldReread(snap, items.slice(0, 5), now - 90 * 60000, now, false), false, 'too few never');

// UI 接线：加载舞台/来源截 3/旧缓存作废/头部粉丝单行
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
assert.ok(wb.includes('xwb-ins-flight') && wb.includes("t('正在解读热点…')"), 'loading flight stage（商店版 ins-flight 替代静态舞台）');
assert.ok(wb.includes('xwb-ins-orbit') && wb.includes('xwb-ins-star'), 'orbit + stars');
assert.ok(wb.includes('parseTrendReading') && wb.includes('trendShouldReread'), 'parse + reread wired');
assert.ok(wb.includes('slice(0, 3)'), 'sources capped 3');
assert.ok(wb.includes('旧版长 Markdown 解读缓存直接作废'), 'old cache invalidated');
assert.ok(css.includes('.xwb-trend-card.is-loading{min-height:122px}'), 'loading min height');
assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion');
assert.ok(css.includes('.xwb-idmeta .xwb-acct-bar{display:flex'), 'header fans single line');
assert.ok(css.includes('.xwb-idmeta .xwb-acct-bar .xwb-acct-stat{display:inline-flex'), 'header fans inline');
const i18n = require('./helpers/i18n.js').virtualSource();
assert.ok(i18n.includes('"正在解读热点…": "Reading trends…"'), 'en loading text');
assert.ok(i18n.includes('"正在解读热点…": "ホットトピックを解説中…"'), 'ja loading text');

// 头部逐像素：grid 骨架/粉丝行横跨/浅蓝徽章/Pro 纯色/动作行/tab
assert.ok(css.includes('grid-template-columns:auto minmax(0,1fr) auto'), 'head grid');
assert.ok(css.includes('padding:8px 10px 3px 12px'), 'head padding orig');
assert.ok(css.includes('.xwb-card .xwb-idmeta .xwb-acct-bar{grid-column:2/-1'), 'fans right of avatar orig');
assert.ok(css.includes('font-size:11px;line-height:1.3'), 'fans 11px');
assert.ok(css.includes('background:rgba(29,155,240,.1);color:#1d9bf0'), 'badge light blue');
assert.ok(css.includes('background:rgba(245,179,1,.14);color:#925800'), 'pro solid no gradient');
assert.ok(css.includes('font-size:10.5px'), 'pro 10.5px');
assert.ok(css.includes('.xwb-head-actions'), '头部文字按钮行');
assert.ok(css.includes('.xwb-card .xwb-tab{font-size:12px;gap:3px;padding:5px 2px}'), 'tab 12px（商店版 .panel-tabs .panel-tab）');
// 数据页底部：分享横幅固定条/爆款行/回复占比/空状态
assert.ok(wb.includes('xwb-share-banner') && wb.includes("t('分享赚会员')"), 'share banner');
assert.ok(css.includes('.xwb-share-banner{display:flex;align-items:center;gap:6px;margin:6px 11px 8px;min-height:42px'), 'banner size');
assert.ok(css.includes('.xwb-card .xwb-hitrank{width:18px;height:18px'), 'rank 18');
assert.ok(css.includes('.xwb-card .xwb-hitreply{margin-top:6px;padding:6px 8px'), 'reply share row');
assert.ok(wb.includes('xwb-hits-empty'), 'hits empty guide');
console.log('gapfill39 ok');
