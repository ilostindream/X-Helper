'use strict';
/* 第九轮 A 区：选题画廊 pager/lightbox + isArticle 长文徽标来源。
 * 对照商店版 0.1.26：content/view.js:3224-3226 renderPhotoPager、
 * :3939-3986 renderMediaBlock、:4054-4064 长文徽标；content/gallery.js
 * :8-84 showImage、:143-175 pager 滚动/步进/wheel；content/styles.js
 * :3197-3200 .cp-src-art-badge、:3381-3385 .cp-pager；core/radar.js
 * :341-362/:406-451 artRes、core/copilot.js:1568 article-title、
 * :1987 /article/ URL、core/studio.js:116 topicPreview isArticle。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const C = require('../src/workbench-core.js');

// isArticleOf 实测（抽源码函数求值）：多源任一命中、普通帖不误判
const m = wb.match(/function isArticleOf\(tw\) \{[\s\S]*?\n  \}/);
assert.ok(m, 'isArticleOf 存在');
const isArticleOf = eval('(' + m[0] + ')');
assert.strictEqual(isArticleOf({ isArticle: true }), true);
assert.strictEqual(isArticleOf({ kind: 'article' }), true);
assert.strictEqual(isArticleOf({ article: { article_results: { result: { title: 'x' } } } }), true);
assert.strictEqual(isArticleOf({ article: { articleResults: { result: {} } } }), true);
assert.strictEqual(isArticleOf({ url: 'https://x.com/alice/article/123' }), true);
assert.strictEqual(isArticleOf({ url: 'https://x.com/i/article/123' }), true);
assert.strictEqual(isArticleOf({ url: 'https://x.com/alice/status/123', kind: 'post' }), false);
assert.strictEqual(isArticleOf({ article: { article_results: {} } }), false);
assert.strictEqual(isArticleOf(null), false);

// 上游接线：ingest 新建/更新只升不降、DOM 扫描 article-title、
// 对标映射、拆解入库、热点加入选题（既有 x.isArticle）
assert.ok(wb.includes('if (isArticleOf(tw)) exist.isArticle = true;'));
assert.ok(wb.includes('isArticle: isArticleOf(tw),'));
assert.ok(wb.includes("const titleEl = ownEl('[data-testid=\"article-title\"]')") && wb.includes('isArticle: !!titleEl')) // 第十七批：article-title 节点收口 titleEl;
assert.ok(wb.includes("(ownEl('[data-testid=\"tweetText\"]') || titleEl || {}).textContent")); // 第十七批：正文兜底收口 titleEl
assert.ok(wb.includes('isArticle: isArticleOf(post),'));
assert.ok(wb.includes('isArticle: x.isArticle, velocity:'));

// 入库持久化：libraryAdd -> normalize 后 isArticle 不丢（studio.js:116）
const now = Date.now();
const lib = C.libraryAdd(C.normalizeLibrary(null), 'topic', {
  id: 'hot-9', title: '长文选题', text: '长文选题正文', authorHandle: 'alice',
  url: 'https://x.com/alice/status/9', isArticle: true, source: 'hot',
  mediaItems: [1, 2, 3, 4].map(i => ({ type: 'image', url: 'https://pbs.twimg.com/' + i + '.jpg', durationMs: 0 })),
}, now).lib;
const it = C.normalizeLibrary(lib).topic[0];
assert.strictEqual(it.isArticle, true);
assert.strictEqual(it.mediaItems.length, 4);

// 长文徽标渲染：选题卡 + 热点卡，文案只用原版「长文」
assert.strictEqual((wb.match(/xwb-src-art-badge/g) || []).length, 2);
assert.ok(wb.includes("(it.isArticle ? '<span class=\"xwb-src-art-badge\">' + esc(t('长文'))"));
assert.ok(wb.includes("(x.isArticle ? '<span class=\"xwb-src-art-badge\">' + esc(t('长文'))"));
assert.ok(css.includes('.xwb-src-art-badge{flex:none;padding:1px 7px;border-radius:999px;background:var(--bg);border:1px solid var(--line);color:var(--mute);font-size:10px;font-weight:600;line-height:14px}'));

// 选题画廊 tile 口径：图片 button 开灯箱、视频链原帖、无原帖视频 div
assert.ok(wb.includes("if (!video) return '<button type=\"button\" class=\"' + cls + '\" data-act=\"topic-gallery-open\""));
assert.ok(wb.includes("t(video ? '打开原帖看视频' : '查看大图')"));
assert.ok(wb.includes("'<a class=\"' + cls + '\" href=\"' + esc(postUrl)"));
assert.ok(wb.includes("'<div class=\"' + cls + '\" aria-label=\"' + label + '\">' + inner + '</div>'"));

// pager：count>3 才出、‹ 1/n ›、步进滚一格、滚动更新、wheel 横滚
assert.ok(wb.includes('const pager = items.length > 3'));
assert.ok(wb.includes('class="xwb-topic-pager"'));
assert.ok(wb.includes("data-act=\"topic-gallery-step\" data-v=\"-1\" disabled"));
assert.ok(wb.includes("else if (a === 'topic-gallery-step')"));
assert.ok(wb.includes('rail.scrollLeft += Number(v) * (rail.children[1].offsetLeft - rail.children[0].offsetLeft)'));
assert.ok(wb.includes("pager.querySelector('span').textContent = index + ' / ' + rail.childElementCount"));
assert.ok(wb.includes('.xwb-topic-rail\') // 选题 rail 纵滚转横滚'));
assert.ok(css.includes('.xwb-topic-pager{display:flex;justify-content:center;gap:7px;align-items:center;font-variant-numeric:tabular-nums;color:var(--mute);font-size:11px;margin-top:5px}'));
assert.ok(css.includes('.xwb-topic-pager button{width:23px;height:21px;'));
assert.ok(css.includes('.xwb-topic-pager button:disabled{opacity:.35;cursor:default}'));

// lightbox 复用：topic tile 归一进同一 paintGallery，note=GIF/mm:ss/视频
assert.ok(wb.includes("else if (a === 'topic-gallery-open') openTopicGallery(v);"));
assert.ok(wb.includes('function openTopicGallery(v)'));
assert.ok(wb.includes('function openGalleryItems(items, index)'));
assert.ok(wb.includes("note: video ? (m.type === 'gif' ? 'GIF' : (fmtDur(m.durationMs) || t('视频'))) : ''"));
assert.ok(wb.includes("const note = x.note ? esc(x.note)"));
// 来源卡灯箱原路不破：radar openGallery 仍按 thumb 列表打开
assert.ok(wb.includes('const items = radarItems.filter((x) => x.thumb);'));

console.log('round9 A topic gallery + isArticle OK');
