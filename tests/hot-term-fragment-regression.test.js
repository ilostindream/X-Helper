// D040 起势热帖碎词根治回归（Stone 三真实样本）
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = require(path.join(__dirname, '..', 'src/workbench-core.js'));
let pass = 0, fail = 0;
const check = (n, f) => { try { f(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const now = Date.now(), DAY = 864e5;
// 本人语料含三样本话题词，证明词/画像均可命中
const mine = [
  { text: '用 Claude 写代码做应用，系统指纹识别这块聊过，GPT 和 Tailscale 也在用', views: 60000, createdAt: now - DAY },
  { text: '用户花费时间这个指标值得盯，保存跨年选题清单', views: 50000, createdAt: now - 2 * DAY },
  { text: '普通帖子曝光一般般随便写写生活日常记录一下', views: 1000, createdAt: now - 3 * DAY },
  { text: '另一篇普通帖子也是随便写写没有什么特别内容啊', views: 1200, createdAt: now - 4 * DAY },
];
const reason = (text) => wb.peekReason({ text }, wb.peekProfile(mine), { proofTerms: wb.proofTerms(mine, now) });

check('样本1 Addy Osmani《Claude 应用系统指纹识别》命中 Claude，严禁无法', () => {
  const hot = 'Claude 应用系统指纹识别：新研究发现，Claude 生成的应用带有可识别的系统指纹，无法被简单伪装，开发者无法靠改名隐藏来源。';
  assert.ok(!wb.tokenizeWords(hot).includes('无法'));
  assert.ok(!wb.tokenizeNgrams(hot).has('无法'));
  const r = reason(hot);
  assert.ok(r, '应有理由');
  assert.strictEqual(r.term, 'claude', JSON.stringify(r));
});
check('样本2 X Freeze《用户花费时间都在飙升》不得出现都在', () => {
  const hot = 'X 用户花费时间都在飙升，官方数据说大家停留时长都在涨，广告主都在看这个指标。';
  assert.ok(!wb.tokenizeWords(hot).includes('都在'));
  assert.ok(!wb.tokenizeNgrams(hot).has('都在'));
  const r = reason(hot);
  assert.ok(!r || r.term !== '都在', JSON.stringify(r));
});
check('样本3 娜娜酱《保存下来跨年发》不得出现下来', () => {
  const hot = '这张图先保存下来跨年发，文案也存下来，到了跨年夜再发出来。';
  assert.ok(!wb.tokenizeWords(hot).includes('下来'));
  assert.ok(!wb.tokenizeNgrams(hot).has('下来'));
  const r = reason(hot);
  assert.ok(!r || r.term !== '下来', JSON.stringify(r));
});
check('黑名单碎词两套分词全过滤', () => {
  const bad = '无法 不能 可以 应该 已经 正在 都在 下来 出来 起来 进去 过去 过来 觉得 感觉 发现 看到 知道 其实 不过 但是 因为 所以 如果 虽然 甚至 完全 根本 居然 一直 还是 就是 只是 还有 只有 只要 以及 关于 对于 作为 通过 或者 比如 例如 这样 那样 这里 那里 这么 那么 什么 怎么 为何 多少 一些 一个 一次 一定 非常 特别 比较 有点 可能 或许 大概 肯定 必须 需要 开始 继续 成为 出现 表示 认为 希望 建议 看看 试试 聊聊 说说 自己 大家 他们 我们 你们 别人 本身 真正 直接 最后 最近 现在 今天 明天 昨天 时候 时间 东西 事情 情况 问题 原因 结果 确实 简直 难怪 竟然 突然 立刻 马上 依然 依旧 并且 而且 于是 因此 否则 除非 即使 哪怕 尽管 无论 不管 所有 全部 大部分 很多 不少';
  const words = wb.tokenizeWords(bad), grams = wb.tokenizeNgrams(bad);
  for (const w of bad.split(' ')) {
    assert.ok(!words.includes(w), 'words 漏 ' + w);
    assert.ok(!grams.has(w), 'ngrams 漏 ' + w);
    assert.ok(!wb.isDisplayableTerm(w), 'gate 漏 ' + w);
  }
});
check('专名优先：Claude/GPT/Tailscale/DNS 压过纯二字中文词，复合词压过二字词', () => {
  assert.strictEqual(wb.bestTerm(['指纹', 'claude']), 'claude');
  assert.strictEqual(wb.bestTerm(['识别', 'gpt']), 'gpt');
  assert.strictEqual(wb.bestTerm(['系统', 'tailscale']), 'tailscale');
  assert.strictEqual(wb.bestTerm(['应用', 'dns']), 'dns');
  assert.strictEqual(wb.bestTerm(['指纹', '人工智能']), '人工智能');
});
check('宁缺毋滥门槛：泛词/碎词不可展示，专名可展示，UI 中性文案在位', () => {
  assert.ok(!wb.isDisplayableTerm('电脑'));
  assert.ok(!wb.isDisplayableTerm('无法'));
  assert.ok(wb.isDisplayableTerm('claude'));
  assert.ok(wb.isDisplayableTerm('汇丰'));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
  assert.ok(src.includes('高流速起势热帖 · 适合抢评/引用'));
  assert.ok(src.includes('Fast-rising post'));
});
check('ngram 中文整词不再产碎片', () => {
  const g = wb.tokenizeNgrams('人工智能大模型，量子计算突破');
  assert.ok(g.has('人工智能') && g.has('大模型') && g.has('量子'));
  assert.ok(!g.has('人工智') && !g.has('工智能') && !g.has('量子计'));
});
console.log('hot-term-fragment: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
