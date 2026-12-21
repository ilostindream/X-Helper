'use strict';
/* 0.1.30 英文态渲染实证锁定（2026-12-20，harness: .en-render-c）：
 * notification 卡本体此前永不渲染（host.metadata 缺图节点字段 +
 * media 形状映射错 + 轻量写入抹父帖/媒体）；xbti 身份链 uid 被丢
 * （ensureAuthor/mergeAuthors/buildAccount 三处）；年度 banner split
 * 媒体查询级联顺序漂移；巡检卡 handle 空（author/authorHandle 形状）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

{ // 年度 banner：@media min-width:344 须在 split 10.5px 规则之后（原版
  // store/annual-report/index.js 同序），否则同特异性后写覆盖、11.5px 永不生效
  const s = read('src/annual-report.js');
  const splitRule = s.indexOf('.ar-banner-row.ar-split .ar-panel-entry {');
  const media = s.indexOf('@media (min-width: 344px)');
  ok(splitRule > 0 && media > splitRule, 'annual media 查询在 split 规则之后');
}
{ // notification：metadata 暴露完整图节点字段（原版 main.js:11100）
  const s = read('src/content.js');
  ok(/metadata: \(id\) => \{[\s\S]*?inReplyToStatusId: String\(m\.parentId \|\| ''\), mediaItems: storeMediaItems\(m\), isArticle: !!m\.isArticle/.test(s),
    'metadata 暴露 inReplyToStatusId/mediaItems/isArticle');
  ok(s.includes("const type = x.t === 'photo' || x.type === 'photo' ? 'image'"), 'media 映射认 inject t/thumb 形状');
  ok(!s.includes('x && x.url ? { url: x.url'), '旧错误 media 映射已除');
  ok(s.includes('parentId: rec.parentId || prev.parentId'), 'putTweetData 合并保留 parentId');
  ok(s.includes('media: (Array.isArray(rec.media) && rec.media.length) ? rec.media : (prev.media || [])'),
    'putTweetData 合并保留 media');
}
{ // xbti 身份链：uid 三处不丢
  const s = read('src/content.js');
  ok(s.includes('ensureAuthor(h, it.name, it.avatar, it.fc, it.uid)'), 'record 传 uid 给 ensureAuthor');
  ok(/if \(!a\.uid && \/\^\\d\{1,25\}\$\/\.test\(String\(uid \|\| ''\)\)\) a\.uid = String\(uid\)/.test(s),
    'ensureAuthor 只认数字 uid 且不覆盖');
  const T = require(path.join(ROOT, 'src/text-core.js'));
  const merged = T.mergeAuthors({ alice: { name: 'Alice', uid: '42', post: ['1'] } },
    { alice: { name: 'Alice2', post: ['2'] }, bob: { name: 'Bob', uid: 'not-num', post: [] } });
  ok(merged.alice.uid === '42', 'mergeAuthors 保留 base uid');
  ok(merged.bob.uid === '', 'mergeAuthors 非数字 uid 不留');
  const merged2 = T.mergeAuthors({}, { carol: { name: 'Carol', uid: '777', post: [] } });
  ok(merged2.carol.uid === '777', 'mergeAuthors 保留 add uid');
  const WC = require(path.join(ROOT, 'src/workbench-core.js'));
  const acct = WC.buildAccount({ self: 'alice', authors: { alice: { name: 'Alice', uid: '42', fc: 10 } } }, 0);
  ok(acct.userId === '42', 'buildAccount 输出 userId');
  const acct2 = WC.buildAccount({ self: 'alice', authors: { alice: { name: 'Alice', uid: 'x' } } }, 0);
  ok(acct2.userId === '', 'buildAccount 非数字 uid 不冒充');
}
{ // 巡检卡 handle：normalizeComment 输出 author，渲染须回退
  const s = read('src/reply-review.js');
  ok((s.match(/esc\(c\.authorHandle \|\| c\.author\)/g) || []).length >= 2,
    'itemHtml/uncertainCardHtml handle 回退 author');
}
console.log('test_align_0130_en_render: ' + n + ' assertions ok');
