'use strict';
/* 第七轮 D 区 core/content 逻辑扫遗漏断言（原版出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/workbench-core.js');
const SC = require('../src/earnings-sync-core.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

// studio-view article: subject maxlength=500 / body maxlength=24000；
// studio-actions write 素材门槛 8000 不变；core/studio compose 总长 11980 保尾 2600
{
  const lib = C.normalizeLibrary(null);
  const r = C.articleDraftUpsert(lib, { id: 'a1', topic: '题'.repeat(600), text: '文'.repeat(25000) }, 1000);
  assert.strictEqual(r.ok, true);
  assert.strictEqual([...r.entry.topic].length, 500);
  assert.strictEqual([...r.entry.text].length, 24000);
  const back = C.normalizeLibrary(r.lib);
  assert.strictEqual([...back.draft[0].text].length, 24000, 'normalize 不得把文章草稿截回 8000');
  assert.strictEqual([...back.draft[0].topic].length, 500);
  const capped = C.capStudioPrompt('x'.repeat(20000));
  assert.strictEqual(capped.length, 11979);
  assert.ok(capped.endsWith('x'.repeat(2600)));
  assert.strictEqual(C.capStudioPrompt('short'), 'short');
  const wb = read('workbench.js');
  assert.ok(wb.includes('id="xwbArticleTopic" class="xwb-libtopic" maxlength="500"'));
  assert.ok(wb.includes('id="xwbArticleMaterial" class="xwb-polish-ta" rows="12" maxlength="24000"'));
  assert.ok(wb.includes('material.length > 8000'), '生成素材门槛仍 8000');
}

// radar-trend refreshReason growing: prev views=0 且互动增长、age>=30min 应触发
{
  const now = 100 * 60000;
  const snap = Array.from({ length: 8 }, (_, i) => ({ id: String(i), views: 0, eng: 0 }));
  const items = snap.map((x, i) => ({ id: x.id, views: 0, likes: i === 0 ? 5 : 0, retweets: 0, replies: 0, bookmarks: 0, text: 't' + i, authorHandle: 'a' + i }));
  assert.strictEqual(C.trendShouldReread(snap, items, now - 31 * 60000, now, false), true);
}

// parse.js parseContent: media/inReplyToStatusId/noteExcerpt/全文 text
{
  const json = { data: { viewer: { result: {
    rest_id: 'u1', core: { screen_name: 'me', name: 'Me' },
    tweets_results: [
      { result: { rest_id: '111', legacy: { full_text: '长'.repeat(400), in_reply_to_status_id_str: '99' },
        details: { created_at_ms: 1700000000000 }, organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }],
        media_entities2: [{ type: 'animated_gif' }] } },
      { result: { rest_id: '222', legacy: { full_text: 'hi' },
        details: { created_at_ms: 1700000001000 }, organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 20 }],
        note_tweet: { note_tweet_results: { result: { text: '注'.repeat(700) } } },
        reply_to_results: { result: { tweet: { rest_id: '88' } } } } },
    ] } } } };
  const posts = SC.parseContent(json);
  assert.ok(posts && posts.length === 2, 'parseContent 应解析 2 帖');
  assert.strictEqual(posts[0].media, 'video');
  assert.strictEqual(posts[0].inReplyToStatusId, '99');
  assert.strictEqual(posts[0].kind, 'reply');
  assert.strictEqual([...posts[0].text].length, 400, 'text 不再截 280');
  assert.strictEqual(posts[1].inReplyToStatusId, '88');
  assert.strictEqual(posts[1].media, 'none');
  // noteExcerpt 仅 kind=post（原版 parseContent）
  const json2 = JSON.parse(JSON.stringify(json));
  delete json2.data.viewer.result.tweets_results[1].result.reply_to_results;
  const posts2 = SC.parseContent(json2);
  assert.strictEqual(posts2[1].kind, 'post');
  assert.strictEqual([...posts2[1].noteExcerpt].length, 650);
}

// parse.js isOcrPremiumRow/classifyOcrRequirementIcon + main detectOcrPremiumStatus 接线
{
  assert.strictEqual(SC.isOcrPremiumRow('Subscribe to a paid X subscription'), true);
  assert.strictEqual(SC.isOcrPremiumRow('订阅 X Premium'), true);
  assert.strictEqual(SC.isOcrPremiumRow('At least 500 Verified followers'), false);
  assert.strictEqual(SC.classifyOcrRequirementIcon(['M1 3.54 3.22 5.41-6.84']), 'met');
  assert.strictEqual(SC.classifyOcrRequirementIcon(['M15.7 9.7 l-3.28 3.3']), 'unmet');
  assert.strictEqual(SC.classifyOcrRequirementIcon(['M0 0h24v24H0z', 'm0 2a8 8 0 1 0 16 0']), 'unmet');
  assert.strictEqual(SC.classifyOcrRequirementIcon([]), 'unknown');
  assert.strictEqual(SC.classifyOcrRequirementIcon(['M0 0']), 'unknown');
  const wb = read('workbench.js');
  assert.ok(wb.includes('SC.classifyOcrRequirementIcon(paths)'));
  assert.ok(wb.includes('parsed.needsPremium = st === \'unmet\''));
  assert.ok(wb.includes('patch.needsPremium = parsed.needsPremium'));
}

// radar.js extractMediaItems/extractCardMediaItems 字段变体与 card 兜底（inject 源码断言）
{
  const inj = read('inject.js');
  for (const k of ['player_image_original', 'summary_photo_image', 'unified_card', 'content_duration_seconds',
    'preview_image', 'original_info', 'cover_media', 'ext_alt_text', 'durationMillis']) {
    assert.ok(inj.includes(k), 'inject 缺 ' + k);
  }
}

// share.js attachmentPreviewCount/hasUploadProgress/findUploadErrorNotice（front 源码断言）
{
  const front = read('ai-sprite-front.js');
  assert.ok(front.includes('const baseline = previewCount();'));
  assert.ok(front.indexOf('const baseline = previewCount();') < front.indexOf('input.dispatchEvent(new Event(\'change\''));
  assert.ok(front.includes('[data-testid="attachments"] [role="progressbar"]'));
  assert.ok(front.includes('upload failed|failed to upload'));
  assert.ok(!front.includes('[data-testid="removeMedia"]\')'), '旧双计数选择器应移除');
}

// radar detectMedia 对标 ingest 分类
{
  const wb = read('workbench.js');
  assert.ok(wb.includes("? 'video' : 'image') : 'none'"));
}

console.log('round7d ok');
