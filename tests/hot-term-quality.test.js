// 起势热帖关联词质量（Stone 2026-12-25 反馈「昨天」类弱智词优化守卫）
'use strict';
const assert = require('assert');
const path = require('path');
const wb = require(path.join(__dirname, '..', 'src/workbench-core.js'));
let pass = 0, fail = 0;
const check = (n, f) => { try { f(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const now = Date.now();
const mine = [
  { text: '昨天试了新工具，港卡入金到账很快，汇丰压舱完成', views: 50000, createdAt: now - 864e5 },
  { text: '今天聊聊人工智能大模型工作流，昨天又更新了提示词', views: 40000, createdAt: now - 2 * 864e5 },
  { text: '普通帖子曝光一般般随便写写生活日常记录一下', views: 1000, createdAt: now - 3 * 864e5 },
  { text: '另一篇普通帖子也是随便写写没有什么特别内容啊', views: 1200, createdAt: now - 4 * 864e5 },
];
check('时间词/口语泛词不进分词', () => {
  const toks = wb.tokenizeWords('昨天明天前天去年上周早上刚才哈哈感觉随便普通很快完成聊聊更新');
  assert.deepStrictEqual(toks, []);
});
check('实词保留', () => {
  const toks = wb.tokenizeWords(mine[0].text);
  assert.ok(toks.includes('汇丰') && toks.includes('入金') && !toks.includes('昨天'));
});
check('证明词按区分度×质量排序，长实词靠前', () => {
  const proof = wb.proofTerms(mine, now);
  assert.ok(!proof.includes('昨天'));
  assert.strictEqual(proof[0], '人工智能');
});
check('关联理由选实词不选时间词', () => {
  const hot = { text: '昨天港卡又火了，汇丰开户排队，人工智能也在涨' };
  const r = wb.peekReason(hot, wb.peekProfile(mine), { proofTerms: wb.proofTerms(mine, now) });
  assert.strictEqual(r.kind, 'proof');
  assert.strictEqual(r.term, '人工智能');
});
check('今日/几个过滤，电脑泛词降权让位专名', () => {
  assert.deepStrictEqual(wb.tokenizeWords('今日几个电脑和汇丰'), ['电脑', '汇丰']);
  const m2 = [
    { text: '今日用电脑聊汇丰港卡，几个朋友都问人工智能', views: 50000, createdAt: now - 864e5 },
    { text: '普通帖子随便写写生活日常记录一下内容啊', views: 1000, createdAt: now - 2 * 864e5 },
    { text: '另一篇普通帖子也是随便写写没有特别啊', views: 1100, createdAt: now - 3 * 864e5 },
  ];
  const r = wb.peekReason({ text: '今日几个电脑都装了，汇丰也在涨' }, wb.peekProfile(m2), { proofTerms: wb.proofTerms(m2, now) });
  assert.strictEqual(r.term, '汇丰');
});
check('ngram 停用同步时间词', () => {
  assert.ok(!wb.tokenizeNgrams('昨天汇丰开户').has('昨天'));
});
/* ---- 第三十一轮 A 深挖回归 ---- */
const DAY = 864e5;
check('专名复合词整词切出（Segmenter 不再拆碎港卡/众安/比特币）', () => {
  const toks = wb.tokenizeWords('港卡开户入金，众安恒生中银，比特币以太坊英伟达拼多多小红书腾讯华为谷歌');
  for (const w of ['港卡', '开户', '众安', '中银', '比特币', '以太坊', '英伟达', '拼多多', '小红书', '腾讯', '华为', '谷歌'])
    assert.ok(toks.includes(w), w + ' in ' + toks.join(','));
  assert.deepStrictEqual(wb.tokenizeWords('#港卡 #比特币'), ['港卡', '比特币']);
});
check('纯英文帖虚词过滤、专名保留', () => {
  assert.deepStrictEqual(
    wb.tokenizeWords('Yesterday I tried this amazing stuff, Claude Code and GPT-5 coding daily'),
    ['claude', 'code', 'gpt-5', 'coding']);
});
check('日文帖假名专名分词、虚词过滤', () => {
  const toks = wb.tokenizeWords('今日は東京で新しいAIツールを試しました。アップルストアで買いました');
  assert.ok(toks.includes('東京') && toks.includes('ツール') && toks.includes('アップル'), toks.join(','));
  assert.ok(!toks.includes('今日') && !toks.includes('です') && !toks.includes('新しい'));
});
check('中英混排与专名大小写归一', () => {
  const toks = wb.tokenizeWords('用Claude写代码，GPT-5和HSBC港卡入金，CLAUDE也行');
  assert.ok(toks.includes('claude') && toks.includes('gpt-5') && toks.includes('hsbc') && toks.includes('港卡'));
  assert.strictEqual(toks.filter((t) => t === 'claude').length, 1, '重复词去重');
});
check('全角英文/数字归一', () => {
  assert.deepStrictEqual(wb.tokenizeWords('Ｃｌａｕｄｅ ＧＰＴ－５ 港卡'), ['claude', 'gpt-5', '港卡']);
});
check('数字年份不成分词，带数字专名保留', () => {
  const toks = wb.tokenizeWords('2026年港卡回顾，500万曝光，GPT-5和iPhone17发布');
  assert.ok(!toks.some((t) => /^\d+$/.test(t)), toks.join(','));
  assert.ok(toks.includes('gpt-5') && toks.includes('iphone17') && toks.includes('港卡'));
});
check('hashtag/@提及/URL/邮箱残留不进分词', () => {
  const toks = wb.tokenizeWords('#港卡 @lostindream 看 https://example.com/claude-guide 联系 test@example.com 汇丰');
  assert.ok(toks.includes('港卡') && toks.includes('汇丰'), toks.join(','));
  for (const bad of ['lostindream', 'example', 'claude', 'test']) assert.ok(!toks.includes(bad), bad);
  const grams = wb.tokenizeNgrams('昨天 https://example.com/claude @lostindream #港卡 汇丰');
  assert.ok(!grams.has('example') && !grams.has('claude') && !grams.has('lostindream') && !grams.has('yesterday'));
  assert.ok(grams.has('港卡'));
});
check('只有泛词命中仍兜底、只有停用词无理由', () => {
  const m = [
    { text: '电脑手机软件网站平台', views: 50000, createdAt: now - DAY },
    { text: '普通帖子随便写写生活', views: 1000, createdAt: now - 2 * DAY },
    { text: '另一普通帖子随便写', views: 1000, createdAt: now - 3 * DAY },
  ];
  const r = wb.peekReason({ text: '电脑又坏了手机也卡' }, wb.peekProfile(m), { proofTerms: wb.proofTerms(m, now) });
  assert.ok(r && r.term === '电脑', JSON.stringify(r));
  assert.strictEqual(wb.peekReason({ text: '昨天哈哈感觉随便大家' }, wb.peekProfile(m), { proofTerms: wb.proofTerms(m, now) }), null);
});
check('证明泛词让位画像高匹配专名', () => {
  const m = [
    { text: '电脑汇丰港卡入金教程分享经验总结', views: 5000, createdAt: now - DAY },
    { text: '汇丰港卡众安开户入金压舱完成记录啊', views: 4500, createdAt: now - 2 * DAY },
  ];
  const r = wb.peekReason({ text: '电脑汇丰港卡都涨了' }, wb.peekProfile(m), { proofTerms: ['电脑'] });
  assert.strictEqual(r.kind, 'mine');
  assert.ok(r.term === '汇丰' || r.term === '港卡', r.term);
});
check('证明词理由与热点排序同口径（IDF 首命中不被质量重选）', () => {
  const m = [
    { text: '汇丰人工智能教程', views: 50000, createdAt: now - DAY },
    ...Array.from({ length: 9 }, (_, i) => ({ text: '人工智能普通帖子随便写写', views: 1000, createdAt: now - (i + 2) * DAY })),
  ];
  const proof = wb.proofTerms(m, now);
  assert.strictEqual(proof[0], '汇丰', proof.join(','));
  assert.strictEqual(wb.peekReason({ text: '汇丰人工智能都涨' }, wb.peekProfile(m), { proofTerms: proof }).term, '汇丰');
  assert.strictEqual(wb.studioRank([{ id: 'a', text: '汇丰人工智能都涨' }], null, m, now, 'me')[0].term, '汇丰');
});
check('画像/证明词排除回复与转帖、未来日期不认', () => {
  const m = [
    { text: '汇丰港卡入金教程分享经验总结啊', views: 99999, kind: 'retweet', createdAt: now - DAY },
    { text: '众安开户入金压舱教程分享经验啊', views: 88888, kind: 'reply', createdAt: now - DAY },
    { text: '人工智能大模型工作流提示词分享', views: 1000, createdAt: now - 2 * DAY },
  ];
  const prof = wb.peekProfile(m);
  assert.ok(!prof.keywords.includes('汇丰') && !prof.keywords.includes('众安'), prof.keywords.join(','));
  assert.ok(prof.keywords.includes('人工智能'));
  const future = [
    { text: '汇丰港卡入金教程', views: 50000, createdAt: now + 10 * DAY },
    { text: '普通帖子随便写写生活', views: 1000, createdAt: now - DAY },
    { text: '另一普通帖子随便写', views: 1000, createdAt: now - 2 * DAY },
  ];
  assert.deepStrictEqual(wb.proofTerms(future, now), []);
  const old = [
    { text: '汇丰港卡入金教程', views: 50000, createdAt: now - 100 * DAY },
    { text: '普通帖子随便写写生活', views: 1000, createdAt: now - DAY },
    { text: '另一普通帖子随便写', views: 1000, createdAt: now - 2 * DAY },
  ];
  assert.deepStrictEqual(wb.proofTerms(old, now), [], '老帖超 90 天不作证明词');
});
check('matchReason 英文整词不子串误命中、泛词不抢专名', () => {
  assert.strictEqual(wb.matchReason({ text: 'he said again plainly', matchedTerms: [] }, { topicTerms: ['ai'] }), null);
  assert.strictEqual(wb.matchReason({ text: 'education matters', matchedTerms: [] }, { topicTerms: ['cat'] }), null);
  assert.strictEqual(wb.matchReason({ text: '电脑汇丰都涨', matchedTerms: [] }, { topicTerms: ['电脑', '汇丰'] }).term, '汇丰');
  assert.strictEqual(wb.matchReason({ text: '聊聊 AI 工具', matchedTerms: ['AI'] }, { topicTerms: ['工具'] }).term, '工具');
});
check('换一条同文不同 id 不重复', () => {
  const items = [
    { id: '1', text: '汇丰港卡入金教程分享经验总结', views: 10000, velocity: 5000, isHighMatch: true },
    { id: '2', text: '汇丰港卡入金教程分享经验总结', views: 9000, velocity: 4000, isHighMatch: true },
    { id: '3', text: '人工智能大模型工作流提示词', views: 8000, velocity: 3000, isHighMatch: true },
  ];
  assert.strictEqual(wb.swapPick(items, { seenIds: ['1'] }, {}, ['1'], now).id, '3');
});
check('超长帖分词去重不爆', () => {
  const toks = wb.tokenizeWords('汇丰港卡入金人工智能大模型。'.repeat(2000));
  assert.ok(toks.includes('港卡') && toks.length <= 8, toks.join(','));
});
check('workbench 补充理由层与热点选题词同口径接线', () => {
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
  assert.ok(src.includes('C.bestTerm((list || []).filter'), 'notes/read/publish 按质量选词');
  assert.ok(src.includes('C.tokenizeWords(it.title || it.text'), '热点选题词同分词口径');
});
console.log(`hot_term_quality: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
