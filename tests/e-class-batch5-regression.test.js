/* E 类切除第五批回归：core 尾组（创作者画像/匹配/证明词/比率与拆解/
 * 换一条/proof-learn 排序/学习上下文/分身选择器模型）与 workbench 数据组
 * （占比波形命中区 aria/单日悬停明细/按天排行聚合/占比条）自有重写后
 * 口径不变。workbench 段用源码切片真执行渲染函数，不是静态扫描。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const NOW = Date.parse('2026-12-29T12:00:00Z');
const DAY = 86400000, H = 3600000;
const myPosts = [
  { id: '1', text: '香港汇丰银行开户攻略，众安银行碎股活动实测记录分享', views: 50000, impV: 9000, createdAt: NOW - 2 * DAY },
  { id: '2', text: 'AI 工具效率提升，工作流自动化实测，Muse 使用心得分享', views: 30000, impressions: 20000, createdAt: NOW - 5 * DAY },
  { id: '5', text: '回复帖不该进画像，香港汇丰银行开户攻略长文内容', views: 88888, kind: 'reply', createdAt: NOW - DAY },
  { id: '6', text: '未来毒帖不该进画像，香港汇丰银行开户攻略长文', views: 77777, createdAt: NOW + 2 * H },
  { id: '7', text: 'English post about workflow automation tools and AI agents today', views: 4000, createdAt: NOW - 100 * DAY },
];

ok('创作者画像：回复/未来毒帖排除、空样本 lang=zh、词表上限', () => {
  const p = C.peekProfile(myPosts, NOW);
  assert.strictEqual(p.postCount, 3);
  assert.ok(p.keywords.length <= 48 && p.keywords.length > 0);
  assert.strictEqual(C.peekProfile([], NOW).lang, 'zh');
  assert.deepStrictEqual(C.peekProfile(null, NOW), { keywords: [], weights: {}, lang: 'zh', postCount: 0 });
});

ok('匹配打分：正权重才认、展示前4、高匹配口径、引用帖语言', () => {
  const m = C.matchScoreFor({ text: '香港汇丰银行开户' },
    { weights: { '汇丰': 30, '香港': -5, '银行': NaN, '开户': 10 }, lang: 'zh' });
  assert.deepStrictEqual(m.hits, ['汇丰', '开户']);
  assert.strictEqual(m.hitCount, 2);
  assert.strictEqual(m.isHigh, true);
  assert.deepStrictEqual(C.matchScoreFor(null, null), { hits: [], hitCount: 0, score: 0, isHigh: false });
});

ok('证明词：均值1.15倍/90天/未来毒帖排除', () => {
  const proof = C.proofTerms(myPosts, NOW);
  assert.ok(proof.length > 0);
  assert.deepStrictEqual(C.proofTerms([], NOW), []);
  const old = C.proofTerms([
    { text: '香港汇丰银行开户攻略长文内容', views: 100000, createdAt: NOW - 100 * DAY },
    { text: '普通帖子内容随便写写看看啊', views: 100, createdAt: NOW - DAY },
  ], NOW);
  assert.ok(!old.includes('汇丰'), '90 天外成功帖不成证明词');
});

ok('比率与拆解：藏赞/转赞/互动三档、负计数钳制、流速回退', () => {
  assert.deepStrictEqual(C.ratioStat({ likes: 100, bookmarks: 50, reposts: 5, replies: 3, views: 10000 }),
    { kind: 'save', pct: 50 });
  assert.strictEqual(C.ratioStat({ likes: 100, bookmarks: 5, reposts: 40, views: 10000 }).kind, 'spread');
  assert.deepStrictEqual(C.ratioStat({ likes: -5, views: -100 }), { kind: 'engage', pct: 0 });
  const b = C.breakdownMeta({ views: 50000, likes: 800, reposts: 200, replies: 100, bookmarks: 400, createdAt: NOW - 10 * H }, NOW);
  assert.strictEqual(b.velocity, 5000);
  assert.ok(b.kind && b.stage);
  assert.strictEqual(C.breakdownMeta({ views: 0, velocity: 1200 }, NOW).velocity, 1200);
  assert.deepStrictEqual(C.breakdownMeta({}, NOW), { velocity: null, score: null, kind: null, stage: null });
});

ok('换一条：同文指纹排除、回复转帖不进池、三级降级', () => {
  const items = [
    { id: 'a', text: '香港汇丰银行开户攻略长文内容分享', views: 9000, velocity: 800, isHighMatch: true },
    { id: 'b', text: '香港汇丰银行开户攻略长文内容分享！', views: 9500, velocity: 900 },
    { id: 'c', text: '另一条完全不同的热点帖子内容在这里', views: 500, velocity: 50 },
    { id: 'd', text: '回复帖排除内容长一点', views: 99999, velocity: 9999, kind: 'reply' },
  ];
  assert.strictEqual(C.swapPick(items, { seenIds: [] }, {}, ['a'], NOW).id, 'c');
  assert.strictEqual(C.swapPick([], {}, {}, [], NOW), null);
});

ok('proof/learn 排序：less 隐藏、暂停不叠权重、why 优先级', () => {
  const lib = { signals: [
    { id: 's1', kind: 'save', at: NOW - DAY, text: '香港汇丰银行开户攻略' },
    { id: 'hot-x1', kind: 'less', at: NOW - DAY, text: '被隐藏的帖子', acct: 'me' },
  ], dismissedAccount: 'me', profile: { topics: '香港银行开户' } };
  const ranked = C.studioRank([
    { id: 'x1', text: '被隐藏的帖子内容', isHighMatch: true },
    { id: 'h1', text: '香港汇丰银行开户攻略更新了', isHighMatch: true, matchedTerms: ['汇丰'] },
    { id: 'h3', text: '完全无关的热点新闻内容啊', matchedTerms: [] },
  ], lib, myPosts, NOW, 'me');
  assert.ok(!ranked.some((x) => x.id === 'x1'), 'less 30 天内隐藏');
  assert.strictEqual(ranked[0].id, 'h1');
  assert.ok(['result', 'learn', 'topic', 'hot'].includes(ranked[0].why));
  const paused = C.studioRank([{ id: 'h3', text: '香港汇丰银行开户', matchedTerms: [] }],
    { ...lib, paused: true }, [], NOW, 'me');
  assert.strictEqual(paused[0].learnWeight, 0);
});

ok('学习上下文与分身选择器模型口径不变', () => {
  const lib = { signals: [{ id: 's1', kind: 'publish', at: NOW, text: '香港汇丰银行开户攻略众安碎股' }] };
  assert.ok(C.studioInterests(lib, NOW).length > 0);
  assert.deepStrictEqual(C.studioInterests({ ...lib, paused: true }, NOW), []);
  assert.strictEqual(C.learnedLength([]).count, 0);
  const picker = C.voicePickerModel(
    { activeCard: 'self', personas: [{ name: '毒舌版', look: 'cat' }], skillPack: { name: '长文包' }, skills: [], draft: [{}],
      cards: { '@amy': { skills: ['x'], draft: [] } } },
    [{ handle: '@Amy', name: 'Amy' }, { handle: '' }], null, null);
  assert.strictEqual(picker.mine[0].selected, true);
  assert.strictEqual(picker.mine[0].detail, '长文包');
  assert.strictEqual(picker.creators.length, 1);
  assert.ok(picker.creators[0].detail.startsWith('@Amy'));
  assert.strictEqual(picker.current.id, 'self');
});

/* ---- workbench 切片真执行 ---- */
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const slice = (a, b) => {
  const s = wb.indexOf(a), e = wb.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return wb.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

ok('单日悬停明细真执行渲染：对比/持平/无对比/pending/排行三语', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const dayPosts = { '2026-12-29': [
      { id: '101', url: 'https://x.com/me/status/101', text: '今日第一帖', views: 9000, kind: 'post' },
      { id: '102', text: '', views: 5000, kind: 'article' }],
      '2026-12-22': [{ id: '201', text: '上周帖', views: 7000, kind: 'post' }] };
    const sb = { esc, lang: () => lg, t: (s) => s,
      L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
      addDaysStr: (key, d) => new Date(Date.parse(key + 'T00:00:00Z') + d * DAY).toISOString().slice(0, 10),
      shareRatio: (day) => (day.views > 0 && day.verified != null ? day.verified / day.views : null),
      exactCount: (v) => (v != null && Number.isFinite(Number(v)) ? Number(v).toLocaleString('en-US') : '—'),
      G: { XAM: { EarningsDashboardCore: { INDUSTRY_VERIFIED_SHARE: 0.1, ratioBar: null } } },
      postsOfDay: (k) => dayPosts[k] || [], myPosts: [1], TIP_POST_BADGE_HTML: '<i></i>',
      C: { count: (v) => String(v), num: (v) => Number(v) || 0 } };
    vm.runInNewContext(slice('  function renderShareDayTip', '  /** 本人帖合并源')
      + slice('  function ratioBarHtml', '  /** 今日实时')
      + '\nthis.__api={renderShareDayTip,ratioBarHtml};', sb);
    const a = sb.__api;
    const cmp = a.renderShareDayTip({ key: '2026-12-29', views: 100000, verified: 15000 }, true,
      { share: 0.14 }, 0.12, { key: '2026-12-22', views: 80000, verified: 9600 });
    assert.ok(cmp.includes('xwb-sw-compare') && cmp.includes('+3.0') && cmp.includes('xwb-sw-posts-pair'), cmp.slice(0, 200));
    assert.ok(cmp.includes('href="https://x.com/me/status/101"'));
    const flat = a.renderShareDayTip({ key: '2026-12-29', views: 100000, verified: 12000 }, true,
      null, 0.12, { key: '2026-12-22', views: 80000, verified: 9600 });
    assert.ok(flat.includes(lg === 'en' ? 'Verified share vs. 7 days ago' : '持平') || flat.includes('持平'));
    const noCmp = a.renderShareDayTip({ key: '2026-12-29', views: 100000, verified: 15000 }, true,
      { share: 0.14 }, null, null);
    assert.ok(noCmp.includes('xwb-detail-formula') && noCmp.includes('xwb-detail-step') && !noCmp.includes('xwb-sw-compare'));
    const pending = a.renderShareDayTip({ key: '2026-12-23', pending: true, views: null, verified: null },
      false, null, null, null);
    assert.ok(pending.includes('待更新') && !pending.includes('xwb-sw-compare'));
    assert.ok(a.ratioBarHtml(0.15, true, '12.22', '12.29').includes('xwb-rbar-val'));
    assert.ok(a.ratioBarHtml(0.03, true, '12.22', '12.29').includes('xwb-rbar-out'));
    const nullBar = a.ratioBarHtml(null, false, '', '');
    assert.ok(!nullBar.includes('xwb-rbar-val') && !nullBar.includes('xwb-rbar-out'));
  }
});

ok('按天排行聚合真执行：归日/排序/文本压空白/保留 id-url', () => {
  const sb = { C: { num: (v) => Number(v) || 0 },
    EX: { keyOf: (ts) => new Date(ts).toISOString().slice(0, 10), kindOf: (p) => p.kind || 'post' },
    tzOffsetMin: () => 480,
    myPosts: [
      { id: '1', text: '  多  空格\n文本 ', views: 100, createdAt: Date.parse('2026-12-29T02:00:00Z'), kind: 'post', url: 'https://x.com/me/status/1' },
      { id: '2', title: '文章标题', impressions: 300, createdAt: Date.parse('2026-12-29T03:00:00Z'), kind: 'article' },
      { id: '3', text: '别日帖', views: 999, createdAt: Date.parse('2026-12-28T03:00:00Z'), kind: 'post' },
    ] };
  vm.runInNewContext(slice('  function postsOfDay', '  function ratioBarHtml') + '\nthis.__api={postsOfDay};', sb);
  const rows = sb.__api.postsOfDay('2026-12-29');
  assert.strictEqual(rows.map((r) => r.id).join(','), '2,1');
  assert.strictEqual(rows[1].text, '多 空格 文本');
  assert.strictEqual(sb.__api.postsOfDay('').length, 0);
});

ok('本批段落商店版出处注释已清（残留计数方向）', () => {
  const core = fs.readFileSync(path.join(__dirname, '..', 'src/workbench-core.js'), 'utf8');
  for (const gone of ['extractCreatorProfile', 'detectDominantLang', 'matchRelevance',
    'core/studio.js rank success', 'scoreTweet/buildVelocityInsight', 'pickNextPeekCandidate',
    'profile()+rank()', 'interestsFor/learned/context', 'voiceMenu/picker']) {
    assert.ok(!core.includes(gone), gone);
  }
  for (const gone of ['view.js:1548-1570', 'shareComparison', 'renderSinceWaveDayTip', 'renderWaveRankings',
    'rankedPostRows', 'share=null 不挂']) {
    assert.ok(!wb.includes(gone), gone);
  }
});

console.log('e-class-batch5 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
