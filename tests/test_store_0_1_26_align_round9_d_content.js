'use strict';
/* 第九轮 D 区 content 逻辑扫遗漏 + A 区残差 isArticle（原版出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');

// A 区残差：core/radar.js:406-451 isArticle=!!artRes 随 pickTweet 带出；
// :341-362 引用摘要同带。抽真实函数实跑（依赖桩只替计数/关系等旁支）。
{
  const src = read('inject.js');
  const start = src.indexOf('const asText');
  const end = src.indexOf('const num =');
  assert.ok(start > 0 && end > start, 'pickTweet 切片定位');
  const slice = src.slice(start, end);
  const factory = new Function(
    'followersOf', 'relOf', 'viewsOf', 'mediaOf', 'countsOf',
    slice + '\nreturn pickTweet;'
  );
  const pickTweet = factory(() => null, () => null, () => 100, () => 'none', () => ({}));
  const base = (over) => Object.assign({
    rest_id: '123',
    legacy: { id_str: '123', full_text: '正文', created_at: 'Wed Dec 17 10:00:00 +0000 2026' },
    core: { user_results: { result: { rest_id: '9', core: { screen_name: 'alice', name: 'Alice' }, legacy: {} } } },
  }, over || {});
  const plain = pickTweet(base());
  assert.strictEqual(plain.isArticle, false, '普通推 isArticle=false');
  const art = pickTweet(base({
    article: { article_results: { result: { title: '长文标题' } } },
  }));
  assert.strictEqual(art.isArticle, true, 'article_results 非空即长文');
  assert.ok(art.txt.includes('长文标题'), '标题仍拼正文');
  const artCamel = pickTweet(base({
    article: { articleResults: { result: { previewText: '预览' } } },
  }));
  assert.strictEqual(artCamel.isArticle, true, 'camelCase articleResults 同认');
  const quotedArt = pickTweet(base({
    quoted_status_result: { result: {
      rest_id: '456',
      legacy: { id_str: '456', full_text: '被引正文' },
      article: { article_results: { result: { title: '被引长文' } } },
      core: { user_results: { result: { core: { screen_name: 'bob', name: 'Bob' }, legacy: {} } } },
    } },
  }));
  assert.strictEqual(quotedArt.quoted.isArticle, true, '引用摘要带 isArticle');
  assert.strictEqual(quotedArt.isArticle, false, '外层不因引用长文误标');
}

// main.js textNeedsTranslationHint 非 CJK 文字集含泰文 \u0E00-\u0E7F：
// detectLang 补 th，泰文不再误判 en 源语言喂内置翻译器。
{
  const tr = read('translate.js');
  // 第三十二轮 B：detectLang 改文字占比，泰文计数判定（行为见 test_r32b_translate）
  assert.ok(tr.includes("const thai = cnt(/[\\u0e00-\\u0e7f]/g);") && tr.includes("if (thai && latn <= thai * 3) return 'th';"), 'detectLang 泰文');
}

// page/net-tap.js DEFAULT_GQL_FEATURES：两份兜底 features 补齐缺项
{
  const inj = read('inject.js');
  for (const k of [
    'responsive_web_graphql_skip_user_profile_image_extensions_enabled: false',
    'hidden_profile_subscriptions_enabled: true',
    'subscriptions_verification_info_is_identity_verified_enabled: true',
    'subscriptions_verification_info_verified_since_enabled: true',
    'highlights_tweets_tab_ui_enabled: true',
    'responsive_web_twitter_article_notes_tab_enabled: true',
    'subscriptions_feature_can_gift_premium: true',
  ]) {
    assert.strictEqual(inj.split(k).length - 1, 2, k + ' 两份 features 都有');
  }
  assert.ok(inj.includes('responsive_web_grok_show_grok_translated_post: true'));
  assert.ok(inj.includes('tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true'));
}

// main.js isDark（3710-3727）：亮度<128、alpha=0 不判、#placeholder 黑底不判、退 colorScheme。
// content 两处 + x-rank 一处统一，旧 140/110 阈值清掉。
{
  const content = read('content.js');
  const xrank = read('x-rank.js');
  assert.ok(!content.includes('> 140'), 'content 旧阈值 140 已清');
  assert.ok(!xrank.includes('< 110'), 'x-rank 旧阈值 110 已清');
  assert.strictEqual(content.split('< 128').length - 1, 2, 'content 两处 128');
  assert.ok(xrank.includes('< 128'), 'x-rank 128');
  for (const [name, s] of [['content', content], ['x-rank', xrank]]) {
    assert.ok(s.includes("getElementById('placeholder')"), name + ' placeholder 守卫');
    assert.ok(s.includes('Number(m[4]) > 0'), name + ' alpha 守卫');
  }
}

// main.js HOME_PATH=/^\/home\/?$/：自动巡检首页门与原版一致（根路径不算）
{
  const rr = read('reply-review.js');
  assert.ok(rr.includes('const onHome = /^\\/home\\/?$/.test(location.pathname);'), 'HOME_PATH 对齐');
}

// 已核无差（防回滚锚点）：hover-intent/reply-flight 与原版逐字一致（仅命名空间），
// payout/update-peek 仅 JA 增补，posterMetrics 数值与 share.js:1305 一致。
{
  const sp = read('share-poster.js');
  assert.ok(sp.includes('const ch = hasChart ? 690 : 410;'), 'posterMetrics 曝光高');
  assert.ok(sp.includes('const ty = 950;'), 'posterMetrics 数据卡 ty');
  const hi = read('hover-intent.js');
  assert.ok(hi.includes('towardSlope') || hi.includes('0.35'), 'hover-intent 数值在');
}

console.log('round9_d_content ok');
