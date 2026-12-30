/* 商店版 0.1.26 第九轮 C 区：core 逻辑扫遗漏。
 * 出处：core/estimate.js:105-188/847-944、core/copilot.js:217-247/3007-3143、
 * core/writing-readability.js:51-54、core/reply-guard.js:447-517、
 * core/ai-brain.js:176-195、core/parse.js:330-348/431/456-542、
 * content/view.js:51-72。 */
'use strict';
const assert = require('assert');
const EC = require('../src/earnings-core.js');
const DC = require('../src/earnings-dashboard-core.js');
const IC = require('../src/insight-core.js');
const SC = require('../src/ai-sprite-core.js');
const TC = require('../src/text-core.js');
const JF = require('../src/earnings-jetfuel-core.js');
const SY = require('../src/earnings-sync-core.js');
require('../src/benchmarks-core.js');
const BC = globalThis.XAM.BenchmarksCore;
const RR = require('../src/reply-review-core.js');
const AB = require('../src/ai-brain-core.js');
const EX = require('../src/exposure-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };

// estimate.js:169-188 etaDays
t('eta 覆盖值已达标不要求本地数据', () => {
  assert.deepStrictEqual(EC.etaDaysRolling({}, 500000, 'impV', 500000), { days: 0, rough: false });
  assert.deepStrictEqual(EC.etaDaysRolling({}, 500000, 'impV', 600000), { days: 0, rough: false });
});
t('eta rough 含覆盖值与滚动值不一致', () => {
  const daily = {};
  const end = Date.UTC(2026, 11, 17);
  for (let i = 89; i >= 0; i--) {
    const d = new Date(end - i * 86400000).toISOString().slice(0, 10);
    daily[d] = { impV: i < 7 ? 2000 : 1000 };
  }
  const r = EC.etaDaysRolling(daily, 100000, 'impV', 98000);
  assert.ok(r && r.days > 0 && r.rough === true, JSON.stringify(r));
  const local = EC.etaDaysRolling(daily, 90000, 'impV');
  assert.deepStrictEqual(local, { days: 0, rough: false });
});

// estimate.js:112/136 matchedBaseline/compareDays ?? recent 回退
t('compareDays daily 行在但 imp 缺失回退 recent', () => {
  const acct = {
    daily: { '2026-12-10': { imp: null }, '2026-12-03': { imp: null } },
    recent: { '2026-12-10': 100, '2026-12-03': 50 },
  };
  const asOf = Date.UTC(2026, 11, 11);
  const r = DC.compareDays(acct, 'imp', '2026-12-10', '2026-12-10', 100, 7, asOf);
  assert.ok(r && r.previous === 50 && r.changePct === 1, JSON.stringify(r));
});

// writing-readability.js:51-54 sampleText + copilot.js:240
t('DNA 样本保留换行节奏', () => {
  const post = { kind: 'post', createdAt: Date.now(), impressions: 1000,
    text: '第一行文字够长了啊\r\n\r\n\r\n\r\n第二段文字  \n第三行继续写满内容' };
  for (const dna of [IC.extractDna([post]), SC.extractDna([post])]) {
    const s = dna.samples[0].text;
    assert.ok(s.includes('\n\n第二段'), JSON.stringify(s));
    assert.ok(!s.includes('\n\n\n'), JSON.stringify(s));
    assert.ok(!/ {2}\n/.test(s), JSON.stringify(s));
  }
});

// view.js:57-58 fmtCount
t('count 未知值显示 — 不冒充 0', () => {
  assert.strictEqual(TC.count(null, 'zh'), '—');
  assert.strictEqual(TC.count(undefined, 'en'), '—');
  assert.strictEqual(TC.count(NaN, 'zh'), '—');
  assert.strictEqual(TC.count(Infinity, 'en'), '—');
  assert.strictEqual(TC.count(0, 'zh'), '0');
});

// parse.js:431 繁体累计标签
t('jetfuel 繁体累計/總計标签', () => {
  assert.strictEqual(JF.parseOcrLines(['$12.34', '累計收益']).total, 12.34);
  assert.strictEqual(JF.parseOcrLines(['總計', '$56.78']).total, 56.78);
});

// parse.js:510-515 比率步脏目标
t('parseRewardsLines 比率步曝光目标<10000 置 null', () => {
  const r = SY.parseRewardsLines(['Verified impressions', '300 / 500']);
  assert.strictEqual(r.progress.length, 1);
  assert.strictEqual(r.progress[0].current, 300);
  assert.strictEqual(r.progress[0].target, null);
  const ok = SY.parseRewardsLines(['Verified impressions', '300K / 500K']);
  assert.strictEqual(ok.progress[0].target, 500000);
});

// parse.js:343 parseContent 保留正文换行
t('parseContent 正文保留换行只剥尾部 t.co', () => {
  const posts = SY.parseContent({ tweets_results: [{ result: {
    rest_id: '1',
    details: { created_at_ms: Date.UTC(2026, 11, 1), full_text: '第一行\n第二行 https://t.co/abc' },
    organic_metrics_total: [{ metric_type: 'Impressions', metric_value: 10 }],
  } }] });
  assert.strictEqual(posts[0].text, '第一行\n第二行');
});

// copilot.js:3010/3042-3058/3067-3143 + estimate.js:364-366
t('formula 切片键 rangeDays 7 保留其余 30', () => {
  assert.strictEqual(BC.formulaSliceKey({ kind: 'post', rangeDays: 7, lang: 'zh' }), 'post:7:views:zh');
  assert.strictEqual(BC.formulaSliceKey({ kind: 'post', rangeDays: 14, lang: 'zh' }), 'post:30:views:zh');
});
t('formula 样本行紧凑曝光/收藏不进互动率/形式发布时间标签', () => {
  const pr = BC.buildFormulaPrompt([{
    views: 123456, likes: 100, retweets: 50, replies: 50, bookmarks: 10000,
    media: 'video', createdAt: new Date(2026, 11, 1, 9, 5).getTime(), text: '样本正文',
  }], 30, 'zh', {});
  assert.ok(pr.user.includes('曝光 12.3万'), pr.user);
  assert.ok(pr.user.includes('互动率 0.2%'), pr.user); // 200/123456，收藏不进分子
  assert.ok(pr.user.includes('收藏 10000 | 形式 视频 | 发布 09:05'), pr.user);
  const en = BC.buildFormulaPrompt([{
    views: 12345, likes: 100, reposts: 0, replies: 0, media: 'image',
    createdAt: new Date(2026, 11, 1, 9, 5).getTime(), text: 'body',
  }], 7, 'en', {});
  assert.ok(en.user.includes('Views 12.3K'), en.user);
  assert.ok(en.user.includes('Media: image | Time: 09:05'), en.user);
});

// reply-guard.js:472-478
t('回复草稿 prompt 原帖截140且带作者昵称', () => {
  const parent = '原'.repeat(200);
  const out = RR.buildDraftPrompt({ myHandle: 'me', candidates: [{
    id: '1', author: 'alice', authorName: 'Alice L', parentText: parent, text: '评论内容',
  }] });
  assert.ok(out.includes('作者=@alice (Alice L)'), out);
  assert.ok(out.includes('原'.repeat(140)), out);
  assert.ok(!out.includes('原'.repeat(141)), out);
});

// ai-brain.js:176-195 privateChatError
t('Grok 准备步骤与 reason 专属文案', () => {
  assert.ok(AB.classifyGrokError({ preparationStep: 'account' }).zh.includes('确认登录的是当前 X 账号'));
  assert.ok(AB.classifyGrokError({ preparationStep: 'private_toggle' }).zh.includes('未能开启私密对话'));
  assert.ok(AB.classifyGrokError({ preparationStep: 'send' }).zh.includes('内容还没发出'));
  assert.ok(AB.classifyGrokError({ preparationStep: 'wait_input' }).zh.includes('等输入框出现'));
  assert.ok(AB.classifyGrokError({ kind: 'identity' }).zh.includes('请确认 X 当前登录的账号'));
  assert.ok(AB.classifyGrokError({ kind: 'grok_busy' }).zh.includes('Grok 正在生成'));
  assert.ok(AB.classifyGrokError({ kind: 'state_changed' }).zh.includes('未取回本次草稿'));
});

// estimate.js:847-944 delta baseAt/isFull
t('deltaBreakdown baseAt/isFull', () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const empty = EX.deltaBreakdown([], {}, 7, now, 0);
  assert.strictEqual(empty.baseAt, null);
  assert.strictEqual(empty.isFull, false);
  const targetStart = Date.UTC(2026, 11, 11);
  const snaps = { '2026-12-11': { open: { p1: 100 }, openAt: targetStart + 3600000,
    openFromAt: targetStart - 3600000, openSource: 'prev' } };
  const r = EX.deltaBreakdown(
    [{ id: 'p1', createdAt: Date.UTC(2026, 11, 1), views: 300, kind: 'post' }],
    snaps, 7, now, 0);
  assert.strictEqual(r.sum, 200);
  assert.strictEqual(r.baseAt, targetStart - 3600000);
  assert.strictEqual(r.isFull, true);
  snaps['2026-12-11'].openFromAt = targetStart - 3 * 3600000;
  assert.strictEqual(EX.deltaBreakdown(
    [{ id: 'p1', createdAt: Date.UTC(2026, 11, 1), views: 300, kind: 'post' }],
    snaps, 7, now, 0).isFull, false);
});

console.log('\nround9_c_core: ' + n + ' passed');
