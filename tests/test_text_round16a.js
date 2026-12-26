/* 第十六轮 A：全扩展文本处理（emoji 截断/RTL bidi/零宽/超长无空格串）回归。
 * fixture 实测发现（修前）：esc 只剥 bidi 嵌入覆盖，零宽空格/WJ/BOM/LRM/
 * 标签字符/孤立代理全漏，昵称塞零宽撑版仿冒、U+202E 伪造顺序；
 * update-peek/payout-history/author-card/author-insights/ai-sprite escA/
 * store-adapter 回退 esc 连 bidi 都不剥；头像首字 slice(0,1) 劈 emoji 成 �
 * （ai-sprite-front/reply-review/share-poster）；存储封顶 slice 劈 ZWJ/国旗
 * （bridge 昵称/benchmarks 帖文/follower-insights bio/workbench 500 等）；
 * 搜索/关键词过滤被塞零宽绕过（librarySearch/mutual filterSort/content
 * cfMatchRule）；面板根无 overflow-wrap，长 URL/哈希撑版；RTL 昵称/帖文
 * 无 bidi 隔离翻乱同行 handle/数字；海报 canvas 无 direction、昵称不剥毒；
 * 导出 MD/CSV 带 bidi/零宽、CSV 公式判定可被前置零宽绕。
 * 未改保留：ZWJ/ZWNJ/变体选择符保留
 * （emoji 家族/波斯语必需）；capGraphemes 存草稿不剥零宽只去孤立代理。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
function eq(got, exp, name) { ok(got === exp, name + '（得 ' + JSON.stringify(got) + '，期望 ' + JSON.stringify(exp) + '）'); }

global.window = globalThis;
const T = require(path.join(ROOT, 'src/text-core.js'));
require(path.join(ROOT, 'src/workbench-core.js'));
const C = globalThis.XAM.WorkbenchCore;
const mutual = require(path.join(ROOT, 'src/mutual-core.js'));
require(path.join(ROOT, 'src/post-export.js'));
const PE = globalThis.XAMPostExport;
const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));

// stripUnsafe：毒化集全剥，合法序列保留
eq(T.stripUnsafe('a\u202eb\u202ac\u2066d\u2069e'), 'abcde', 'bidi 覆盖/嵌入/隔离剥');
eq(T.stripUnsafe('a\u200bb\u2060c\ufeffd\u00ade\u180ef\u200eg\u200fh\u061ci'), 'abcdefghi', '零宽/WJ/BOM/软连字符/LRM/RLM/ALM 剥');
eq(T.stripUnsafe('a\udb40\udc67b\udb40\udc01c\ufff9d'), 'abcd', '标签字符/行间注释剥');
eq(T.stripUnsafe('a\ud83db\udc00c'), 'abc', '孤立代理剥');
eq(T.stripUnsafe('👨‍👩‍👧'), '👨‍👩‍👧', 'ZWJ 家族保留');
eq(T.stripUnsafe('می‌خواهم'), 'می‌خواهم', 'ZWNJ 波斯语保留');
eq(T.stripUnsafe('❤️'), '❤️', '变体选择符保留');
eq(T.stripUnsafe('a' + '\u0301'.repeat(50)).length, 11, 'zalgo 组合标记封顶 10');
eq(T.esc('<b>\u202e\u200b&</b>'), '&lt;b&gt;&amp;&lt;/b&gt;', 'esc 剥毒+转义');

// capGraphemes / firstGrapheme：字素簇不劈
eq(T.capGraphemes('👨‍👩‍👧🇨🇳👍🏽e\u0301x', 3), '👨‍👩‍👧🇨🇳👍🏽', '封顶不劈 ZWJ/国旗/肤色');
eq(T.capGraphemes('e\u0301e\u0301e\u0301', 2), 'e\u0301e\u0301', '封顶不劈组合字');
eq(T.capGraphemes('abcdef', 80), 'abcdef', '短串原样');
eq(T.firstGrapheme('\u200b🇨🇳x'), '🇨🇳', '首字跳零宽取国旗整簇');
eq(T.firstGrapheme('👨‍👩‍👧家'), '👨‍👩‍👧', '首字 ZWJ 整簇');
eq(C.firstGrapheme('\u202e😀x'), '😀', 'workbench-core 首字剥 bidi');
eq(C.truncateText('a\u200b'.repeat(30), 5), 'aaaaa…', 'truncateText 剥零宽再截');
eq(C.capGraphemes('草\u200b稿', 8000), '草\u200b稿', 'capGraphemes 存草稿不剥零宽');
eq(C.capGraphemes('a\ud83d', 8000), 'a', 'capGraphemes 去孤立代理');

// searchFold 与搜索匹配
eq(T.searchFold('免\u200b费ＦＯＯ\u202e'), '免费foo', 'searchFold 剥零宽/bidi+NFKC+小写');
const lib = { topic: [{ title: '免\u200b费教程', text: 'x', authorHandle: 'foo' }], draft: [], work: [] };
ok(C.librarySearch(lib, 'topic', '免费').length === 1, 'librarySearch 零宽帖可搜');
ok(mutual.filterSort([{ id: '1', handle: 'foo', name: '阿\u200b明' }], '阿明', {}).length === 1, 'mutual 搜索零宽昵称可搜');
ok(mutual.filterSort([{ id: '1', handle: 'foo', name: 'x' }], 'ＦＯＯ', {}).length === 1, 'mutual 搜索全角可搜');
ok(read('src/content.js').includes('cfFold(text).indexOf(cfFold(rule.value))'), 'content 关键词过滤折叠匹配');

// mergeAuthors：handle 仿冒不分裂、昵称封顶不劈
const merged = T.mergeAuthors({ '＠Ｆｏｏ\u200b': { name: '😀'.repeat(100) }, foo: { name: 'B' } }, {});
eq(Object.keys(merged).join(','), 'foo', 'mergeAuthors 全角/零宽 handle 归一');
eq([...merged.foo.name].length <= 80 && !/[\ud800-\udbff]$/.test(merged.foo.name), true, 'mergeAuthors 昵称封顶无孤立代理');

// AI 草稿/prompt 定界剥毒
eq(T.sanitizeDraft('你好\u202e世界\u200b'), '你好世界', 'sanitizeDraft 剥 bidi/零宽');
ok(!T.wrapUntrusted('X', 'a\u200bb\udb40\udc67c').includes('\u200b'), 'wrapUntrusted 剥零宽/标签藏指令');

// 导出：MD/CSV 剥毒、公式前置零宽不绕、HTML dir=auto
const posts = [{ id: '1', ts: Date.now(), txt: 'hi\u202e\u200bthere', handle: 'fo\u200bo', kind: 'post', counts: {} }];
ok(!PE.buildMd(posts, { handle: 'fo\u200bo' }).includes('\u200b'), 'MD 导出剥零宽');
ok(!PE.buildCsv([{ id: '2', ts: Date.now(), txt: '\u200b=cmd', handle: 'x', kind: 'post', counts: {} }]).includes('\u200b'), 'CSV 剥前置零宽');
ok(PE.buildCsv([{ id: '2', ts: Date.now(), txt: '\u200b=cmd', handle: 'x', kind: 'post', counts: {} }]).includes('"\'=cmd"'), 'CSV 公式判定剥毒后命中');
ok(PE.buildHtml(posts, {}).includes('dir="auto"'), 'HTML 导出 RTL 段落 dir=auto');
ok(PE.buildHtml(posts, {}).includes('unicode-bidi:plaintext'), 'HTML 导出 bidi 隔离');

// follower-insights bio/name 封顶不劈
const fiMerged = FI.merge({ people: [] }, [{ id: '1', handle: 'foo', name: '🇨🇳'.repeat(100), bio: '👨‍👩‍👧'.repeat(400), at: Date.now() }], Date.now());
ok(fiMerged.people.length === 1 && !/[\ud800-\udbff]$/.test(fiMerged.people[0].name), 'FI name 封顶无孤立代理');
ok(!/[\ud800-\udbff]$/.test(fiMerged.people[0].bio), 'FI bio 封顶无孤立代理');

// esc 回退副本同口径（含此前无剥离六处）
for (const f of ['src/update-peek.js', 'src/payout-history.js', 'src/author-card.js',
  'src/author-insights.js', 'src/ai-sprite-core.js', 'src/store-adapter.js',
  'src/workbench.js', 'src/content.js', 'src/reply-review.js', 'src/options.js']) {
  ok(read(f).includes('\\u00ad\\u061c\\u180e\\u200b'), f + ' esc 剥毒集同口径');
}
// 首字接线
ok(!read('src/ai-sprite-front.js').includes(".slice(0, 1).toUpperCase()"), 'ai-sprite-front 首字无 slice(0,1)');
ok(!read('src/reply-review.js').includes(".slice(0, 1).toUpperCase()"), 'reply-review 首字无 slice(0,1)');
ok(read('src/share-poster.js').includes("g.direction = 'auto'"), '海报 RTL direction=auto');
ok(read('src/share-poster.js').includes('stripUnsafe(typeof d.displayName'), '海报昵称剥毒');
// CSS 根 overflow-wrap + bidi 隔离
for (const [f, sel] of [['src/workbench.css', '.xwb-root{overflow-wrap:anywhere}'],
  ['src/ai-sprite-front.css', '.xf-root{overflow-wrap:anywhere}'],
  ['src/reply-review.css', '#xam-rv-root,#xam-rv-toast{overflow-wrap:anywhere}'],
  ['src/options.css', 'body{overflow-wrap:anywhere}'],
  ['src/popup.css', 'body{overflow-wrap:anywhere}'],
  ['src/x-rank.css', ':host{overflow-wrap:anywhere}'],
  ['src/translate.css', '.xam-tr-text{unicode-bidi:plaintext}'],
  ['src/share-poster.css', '.xsp-backdrop{overflow-wrap:anywhere}']]) {
  ok(read(f).includes(sel), f + ' 长串不撑版/RTL 隔离');
}
ok(read('src/workbench.css').includes('unicode-bidi:plaintext'), 'workbench 用户文本 bidi 隔离');
ok(read('src/content.js').includes(':host{all:initial;overflow-wrap:anywhere}'), 'content shadow 根 overflow-wrap');

console.log('text_round16a: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
