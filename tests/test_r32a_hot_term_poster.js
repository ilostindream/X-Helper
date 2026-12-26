'use strict';
/* 第三十二轮 A：XGuru 商店实查无新版（0.1.46），上一轮关联词/海报专项回归。
 * 关联词：韩/俄/泰整段丢弃、重音拉丁碎片、n't 碎片、裸域名残留、繁体专名
 * 切碎、buildRadar 无权重子串误命中、换一条同文指纹、海报畸形输入。 */
const assert = require('assert');
const path = require('path');
const wb = require(path.join(__dirname, '..', 'src/workbench-core.js'));
const SP = require(path.join(__dirname, '..', 'src/share-poster.js'));
let pass = 0, fail = 0;
const check = (n, f) => { try { f(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const now = Date.now();

check('韩文帖分词不为空、虚词过滤', () => {
  const toks = wb.tokenizeWords('비트코인 가격이 오늘 크게 올랐다 삼성전자 주식 그리고 정말');
  assert.ok(toks.includes('비트코인') && toks.includes('삼성전자') && toks.includes('주식'), toks.join(','));
  assert.ok(!toks.includes('오늘') && !toks.includes('그리고') && !toks.includes('정말'));
});
check('俄文/泰文分词入词、时间词过滤', () => {
  const ru = wb.tokenizeWords('Москва биткоин криптовалюта сегодня');
  assert.ok(ru.includes('биткоин') && ru.includes('криптовалюта') && !ru.includes('сегодня'), ru.join(','));
  const th = wb.tokenizeWords('กรุงเทพมหานคร ประเทศไทย วันนี้');
  assert.ok(th.includes('ประเทศไทย') && !th.includes('วัน'), th.join(','));
});
check('重音拉丁整词折叠不碎片', () => {
  assert.deepStrictEqual(wb.tokenizeWords('café résumé naïve über São Paulo façade'),
    ['cafe', 'resume', 'naive', 'uber', 'sao', 'paulo', 'facade']);
  assert.deepStrictEqual(wb.tokenizeWords('cafe\u0301 bitcoin'), ['cafe', 'bitcoin']); // 分解式重音
});
check("n't 缩略不碎出 don、所有格保词干", () => {
  const toks = wb.tokenizeWords("don't can't won't bitcoin's price we're");
  assert.ok(!toks.includes('don') && !toks.includes('can') && toks.includes('bitcoin') && toks.includes('price'), toks.join(','));
});
check('裸域名/www 残留剔除、Node.js 专名保留', () => {
  assert.deepStrictEqual(wb.tokenizeWords('www.example.com/path 汇丰 example.com 汇丰'), ['汇丰']);
  const toks = wb.tokenizeWords('Node.js 和 GPT-5.5 发布');
  assert.ok(toks.includes('node') && toks.includes('gpt-5'), toks.join(','));
});
check('繁体专名整词切出', () => {
  const toks = wb.tokenizeWords('繁體中文 比特幣 加密貨幣 港卡開戶 匯豐銀行 恆生眾安');
  for (const w of ['比特幣', '加密貨幣', '港卡', '開戶', '匯豐', '恆生', '眾安'])
    assert.ok(toks.includes(w), w + ' missing in ' + toks.join(','));
});
check('ngram 假名/韩文入集、重音同折', () => {
  const ja = wb.tokenizeNgrams('アップルストアで買いました');
  assert.ok(ja.has('アップル'), [...ja].join(','));
  assert.ok(wb.tokenizeNgrams('비트코인 삼성전자').has('비트코인'));
  assert.ok(wb.tokenizeNgrams('café bitcoin').has('cafe'));
});
check('buildRadar 无权重兜底英文整词不子串误命中', () => {
  const items = [
    { id: '1', text: 'he said again plainly education', authorHandle: 'a', views: 50000, likes: 10, createdAt: now - 3600000 },
    { id: '2', text: 'AI tools and cat pictures', authorHandle: 'b', views: 50000, likes: 10, createdAt: now - 3600000 },
  ];
  const r = wb.buildRadar(items, now, { profile: { keywords: ['ai', 'cat'], lang: 'en' }, minViews: 500 });
  const byId = Object.fromEntries(r.items.map((x) => [x.id, x]));
  assert.strictEqual(byId['1'].isHighMatch, false);
  assert.deepStrictEqual(byId['1'].matchedTerms, []);
  assert.strictEqual(byId['2'].isHighMatch, true);
});
check('matchReason 重音选题词命中折叠分词、韩文整词命中', () => {
  assert.strictEqual(wb.matchReason({ text: 'cafe culture grows', matchedTerms: [] }, { topicTerms: ['café'] }).term, 'café');
  assert.strictEqual(wb.matchReason({ text: '비트코인 가격이 올랐다', matchedTerms: [] }, { topicTerms: ['비트코인'] }).term, '비트코인');
  assert.strictEqual(wb.matchReason({ text: '비트코인 가격이 올랐다', matchedTerms: [] }, { topicTerms: ['트코'] }), null);
});
check('旧画像 hashtag 标点截断、韩文入画像', () => {
  const p = wb.buildProfile([
    { text: '#港卡，汇丰开户入金记录分享' },
    { text: '#港卡。汇丰压舱完成记录' },
    { text: '비트코인 삼성전자 주식 기록' },
    { text: '비트코인 삼성전자 주식 분석' },
  ]);
  assert.ok(!p.keywords.some((k) => k.includes('，') || k.includes('。')), p.keywords.join(','));
  assert.ok(p.keywords.includes('비트코인'), p.keywords.join(','));
});
check('换一条同文标点/emoji/链接差异不重复', () => {
  const items = [
    { id: '1', text: '汇丰港卡入金到账很快压舱完成！', views: 90000, velocity: 9000 },
    { id: '2', text: '汇丰港卡入金到账很快压舱完成 🎉 https://example.com/x', views: 80000, velocity: 8000 },
    { id: '3', text: '人工智能大模型工作流提示词优化实测', views: 70000, velocity: 7000 },
  ];
  const pick = wb.swapPick(items, {}, {}, ['1'], now);
  assert.strictEqual(pick && pick.id, '3');
});
check('海报 fmtCount/fmtMoney 毒值封顶、畸形 digits 不抛错', () => {
  assert.strictEqual(SP.fmtCount(1e308), '9999.9京');
  assert.strictEqual(SP.fmtCountLang(1e308, 'en'), '9999.9Q');
  assert.strictEqual(SP.fmtMoney(1e308), '$9999.9E');
  assert.strictEqual(SP.fmtMoney(1234.5, -1), '$1,235');
  assert.strictEqual(SP.fmtMoney(1234.5, NaN), '$1,234.50');
  assert.ok(SP.fmtMoney(1.5, 101).length < 30);
});
check('海报 fitText/wrapLines 畸形宽高不溢出不写负索引', () => {
  const g = { measureText: (s) => ({ width: [...String(s)].length * 10 }) };
  assert.strictEqual(SP.fitText(g, 'hello', NaN), '');
  assert.strictEqual(SP.fitText(g, 'hello', -5), '');
  assert.strictEqual(SP.fitText(g, '', 100), '');
  assert.strictEqual(SP.fitText(g, 'hello world', 35), 'he…');
  assert.deepStrictEqual(SP.wrapLines(g, 'hello world', 50, 0), []);
  assert.deepStrictEqual(SP.wrapLines(g, 'hello world', NaN, 2), []);
  assert.deepStrictEqual(SP.wrapLines(g, 'hello world', 50, -1), []);
  const lines = SP.wrapLines(g, '字'.repeat(50), 100, 2);
  assert.strictEqual(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
});

console.log(`r32a_hot_term_poster: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
