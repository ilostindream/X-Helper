'use strict';
/* 第八轮 A 区：studio mediaItems 预览字段补全。对照商店版 0.1.26
 * core/studio.js:111-129 topicPreview（mediaItems ≤4 项 {type,url,
 * durationMs}、media/isArticle/velocity/views/engRate）+ content/view.js
 * :3939-3986 renderMediaBlock 选题卡多图画廊预览。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const C = require('../src/workbench-core.js');
const now = Date.now();

// topicPreview 原版口径：slice 4、type≤16、url 仅 https≤2048、durationMs 非有限归 0
const long = 'https://pbs.twimg.com/media/' + 'a'.repeat(2100);
let p = C.topicPreview({
  createdAt: now, authorName: '甲', authorAvatar: 'https://pbs.twimg.com/a.jpg',
  media: 'video', isArticle: true, velocity: 1234, views: 50000, engRate: 0.02,
  mediaItems: [
    { type: 'video', url: 'https://pbs.twimg.com/v.jpg', durationMs: 65000 },
    { type: 'image', url: 'http://insecure.example/x.jpg', durationMs: NaN },
    null,
    { type: 'gif', url: long, durationMs: 3000 },
    { type: 'image', url: 'https://pbs.twimg.com/4.jpg', durationMs: 0 },
    { type: 'image', url: 'https://pbs.twimg.com/5.jpg', durationMs: 0 },
  ],
});
assert.strictEqual(p.mediaItems.length, 4); // filter(Boolean) 后 slice(0,4)：null 被滤、5.jpg 被截
assert.deepStrictEqual(p.mediaItems[0], { type: 'video', url: 'https://pbs.twimg.com/v.jpg', durationMs: 65000 });
assert.strictEqual(p.mediaItems[1].url, ''); // 非 https 清空（原版 studio.js:123）
assert.strictEqual(p.mediaItems[1].durationMs, 0);
assert.strictEqual(p.mediaItems[2].url.length, 2048);
assert.strictEqual(p.media, 'video'); assert.strictEqual(p.isArticle, true);
assert.strictEqual(p.velocity, 1234); assert.strictEqual(p.engRate, 0.02);
// media=none / 无媒体不留字段（原版 :116-117 只在有值时写）
p = C.topicPreview({ media: 'none', text: '纯文本' });
assert.ok(!('media' in p) && !('mediaItems' in p) && !('isArticle' in p));

// 咱们 inject 形状 {t,thumb,dur 秒} 归一：photo→image（radar.js:243）、dur→durationMs
assert.deepStrictEqual(C.mediaItemsOf({ media: [
  { t: 'photo', thumb: 'https://pbs.twimg.com/p.jpg', dur: 0 },
  { t: 'video', thumb: 'https://pbs.twimg.com/v.jpg', dur: 65 },
]}), [
  { type: 'image', url: 'https://pbs.twimg.com/p.jpg', durationMs: 0 },
  { type: 'video', url: 'https://pbs.twimg.com/v.jpg', durationMs: 65000 },
]);

// 入库：libraryAdd 存 mediaItems/media/isArticle/velocity/engRate/videoDur，归一后不丢
let lib = C.libraryAdd(C.normalizeLibrary(null), 'topic', {
  id: 'hot-1', title: '多图选题', text: '多图选题正文', authorHandle: 'alice', authorName: 'Alice',
  avatar: 'https://pbs.twimg.com/ava.jpg', url: 'https://x.com/alice/status/1',
  views: 100000, likes: 1000, reposts: 500, replies: 500, bookmarks: 200,
  mediaItems: [
    { type: 'image', url: 'https://pbs.twimg.com/1.jpg', durationMs: 0 },
    { type: 'image', url: 'https://pbs.twimg.com/2.jpg', durationMs: 0 },
    { type: 'gif', url: 'https://pbs.twimg.com/3.jpg', durationMs: 4000 },
  ],
  media: 'image', isArticle: false, velocity: 8000, postedAt: now - 3600000, source: 'hot',
}, now).lib;
let it = C.normalizeLibrary(lib).topic[0];
assert.strictEqual(it.mediaItems.length, 3);
assert.strictEqual(it.mediaItems[2].type, 'gif');
assert.strictEqual(it.thumb, 'https://pbs.twimg.com/1.jpg'); // mediaItems 回填 thumb
assert.strictEqual(it.hasVideo, true); // gif 计视频（view.js:3942）
assert.strictEqual(it.mediaCount, 3);
assert.strictEqual(it.velocity, 8000);
assert.ok(Math.abs(it.engRate - 0.02) < 1e-9); // (1000+500+500)/100000
assert.strictEqual(it.videoDur, 4);

// 旧条目只有单 thumb+videoDur：合成一项 mediaItems，选题卡可出预览
lib = C.normalizeLibrary({ topic: [{ id: 'hot-old', title: '旧', text: '旧正文', at: now,
  thumb: 'https://pbs.twimg.com/old.jpg', hasVideo: true, mediaCount: 1, views: 10 }] });
it = lib.topic[0];
assert.deepStrictEqual(it.mediaItems, [{ type: 'video', url: 'https://pbs.twimg.com/old.jpg', durationMs: 0 }]);
assert.strictEqual(it.media, 'video');

// 纯文本选题不编造媒体字段
lib = C.libraryAdd(C.normalizeLibrary(null), 'topic', { title: '手动', text: '手动选题', source: 'manual' }, now).lib;
it = lib.topic[0];
assert.deepStrictEqual(it.mediaItems, []); assert.strictEqual(it.media, ''); assert.strictEqual(it.isArticle, false);

// per-card 快照里 mediaItems 随卡保留（normalizeCardFields 共用 libPostFields）
lib = C.libraryAdd(C.normalizeLibrary(null), 'topic', { id: 'hot-2', title: '卡', text: '卡正文',
  mediaItems: [{ type: 'image', url: 'https://pbs.twimg.com/c.jpg', durationMs: 0 }] }, now).lib;
const switched = C.switchStudioCard(lib, 'persona:毒舌版', now + 1).lib;
assert.strictEqual(switched.cards.self.topic[0].mediaItems.length, 1);

// 接线与渲染断言：雷达保留 mediaItems、加入选题透传、选题卡画廊+角标+chip
const wb = read('src/workbench.js'), css = read('src/workbench.css');
assert.ok(wb.includes('mediaItems: C.mediaItemsOf({ media })'), 'ingestTweet 应保留 mediaItems');
assert.ok(wb.includes('mediaItems: x.mediaItems'), 'toggleHotTopic 应透传 mediaItems');
assert.ok(wb.includes('mediaItems: post.mediaItems'), 'addBreakTopic 应透传 mediaItems');
assert.ok(wb.includes('xwb-topic-gallery-item') && wb.includes('xwb-topic-media-ph'), '选题卡应渲染多图画廊/占位');
assert.ok(wb.includes("m.type === 'gif' ? 'GIF'"), 'gif 角标应为 GIF（view.js:3963）');
assert.ok(css.includes('.xwb-topic-gallery-item:only-child{flex-basis:100%;height:106px'), '单图高度照搬 cp-gallery-item:only-child');
assert.ok(css.includes('.xwb-media-badge.sm{right:3px;bottom:3px'), '小角标数值照搬 cp-media-badge.sm');

console.log('round8a studio mediaItems ok');
