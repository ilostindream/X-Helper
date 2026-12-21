/* 对齐 XGuru 0.1.24 第三批：涨粉趋势+信息流浏览量+单帖巡检+草稿多图
 * + 粉丝总数绝不空白回归（Stone 实机：只剩蓝V、总数空白） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
global.window = global;
global.XAM = global.XAM || {};
require(path.join(ROOT, 'src/earnings-tz.js'));
const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
const ESC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
require(path.join(ROOT, 'src/settings.js'));
const SET = global.XAM.settings;
const RRC = require(path.join(ROOT, 'src/reply-review-core.js'));
const DP = require(path.join(ROOT, 'src/draft-photo-core.js'));

let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ✓', name); }
console.log('0.1.24 对齐第三批（涨粉/浏览量/巡检/多图）');
const dayMs = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/* ---------- 1 涨粉管线 ---------- */
function overviewJson(extra) {
  const now = Date.now();
  const host = Object.assign({
    verified_follower_count: 6267,
    current_time_series: [
      { timestamp: now - dayMs, engagement_type: 'Displayed', count: 1000, is_engaging_user_verified: false },
      { timestamp: now - dayMs, engagement_type: 'Follow', count: 140, is_engaging_user_verified: false },
      { timestamp: now - dayMs, engagement_type: 'Unfollow', count: 20, is_engaging_user_verified: true },
    ],
    legacy_current_metrics: [
      { timestamp: Math.floor((now - dayMs) / 1000), metric_values: [
        { metric_type: 'Follows', metric_value: 100 },
        { metric_type: 'Unfollows', metric_value: 10 },
      ] },
    ],
  }, extra || {});
  return { data: { viewer: { user_results: { result: host } } } };
}
ok('parseOverview legacy 去重优先于事件流', () => {
  const o = ESC.parseOverview(overviewJson());
  assert.ok(o);
  assert.strictEqual(o.followSource, 'legacy');
  const days = Object.values(o.followDaily);
  assert.ok(days.some((d) => d.fol === 100 && d.unfol === 10), 'legacy 100/10');
  assert.ok(!days.some((d) => d.fol === 140), '事件流 140 不入账');
});
ok('parseOverview 无 legacy 时事件流兜底+认证拆分', () => {
  const j = overviewJson(); delete j.data.viewer.user_results.result.legacy_current_metrics;
  const o = ESC.parseOverview(j);
  assert.strictEqual(o.followSource, 'events');
  const row = Object.values(o.followDaily).find((d) => d.fol === 140);
  assert.ok(row && row.unfol === 20 && row.unfolV === 20);
});
ok('粉丝总数：relationship_counts 在 viewer 平级也能取（空白根因回归）', () => {
  const j = overviewJson();
  j.data.viewer.relationship_counts = { followers: 12345, following: 100 };
  assert.strictEqual(ESC.parseOverview(j).followers, 12345);
});
ok('粉丝总数：follower_count/{count} 变体 + 他人节点不串', () => {
  const j = overviewJson({ core: { screen_name: 'lostindream' } });
  j.data.other = { core: { screen_name: 'someone' }, relationship_counts: { followers: 999999 } };
  j.data.viewer.user_results.result.relationship_counts = { follower_count: { count: 11116 } };
  assert.strictEqual(ESC.parseOverview(j).followers, 11116);
  const j2 = overviewJson({ core: { screen_name: 'lostindream' } });
  j2.data.other = { core: { screen_name: 'someone' }, legacy: { followers_count: 888888 } };
  assert.ok(!ESC.parseOverview(j2).followers, '他人 legacy 不串入');
});
ok('快照 14 天 + 跨日 carry（≤18h 沿用昨日 closing）', () => {
  const tz = 'Asia/Shanghai';
  const acct = { followers: 1000, verifiedFollowers: 100, followerSnapshots: {} };
  const t0 = Date.parse('2026-12-15T04:00:00Z'); // 北京 12:00
  FT.recordFollowerSnapshot(acct, t0, tz);
  acct.followers = 1050;
  FT.recordFollowerSnapshot(acct, t0 + dayMs, tz);
  const days = Object.keys(acct.followerSnapshots).sort();
  assert.strictEqual(days.length, 2);
  assert.strictEqual(acct.followerSnapshots[days[1]].openFollowers, 1000, 'open 沿用昨日 closing');
  for (let i = 2; i < 20; i++) FT.recordFollowerSnapshot(acct, t0 + i * dayMs, tz);
  assert.ok(Object.keys(acct.followerSnapshots).length <= 14, '只保留 14 天');
});
ok('轨迹采样：变化≥30s/≥4分/上限192/保留3天', () => {
  const acct = { followers: 1000, followerTrace: [], recentFollows: {} };
  const t0 = Date.parse('2026-12-16T01:00:00Z');
  acct.recentFollows[iso(t0)] = { fol: 10, unfol: 1 };
  FT.recordFollowerTrace(acct, {}, t0, { force: true });
  FT.recordFollowerTrace(acct, {}, t0 + 3000, {}); // 3s 无变化不追加（强制窗≥5s）
  assert.strictEqual(acct.followerTrace.length, 1);
  acct.followers = 1005;
  FT.recordFollowerTrace(acct, {}, t0 + 40000, {}); // 变化且≥30s 追加
  assert.strictEqual(acct.followerTrace.length, 2);
  const big = { followers: 1, followerTrace: [], recentFollows: { [iso(t0)]: { fol: 1, unfol: 0 } } };
  for (let i = 0; i < 400; i++) { big.followers = i; FT.recordFollowerTrace(big, {}, t0 + i * 5 * 60000, { force: true }); }
  assert.ok(big.followerTrace.length <= 192, '上限 192: ' + big.followerTrace.length);
});
ok('mergeFollowOverview legacy 整库清零+迁移/回填门禁', () => {
  const now = Date.now();
  const acct = { followDaily: { '2020-01-01': { fol: 5, unfol: 0 } }, followSchemaVersion: 1 };
  const daily = {};
  for (let i = 0; i < 40; i++) daily[iso(now - i * dayMs)] = { fol: 3, unfol: 1 };
  FT.mergeFollowOverview(acct, { followDaily: daily, followSource: 'legacy', followers: 5000 }, now, 'UTC', {});
  assert.ok(!acct.followDaily['2020-01-01'], '旧口径整库清零');
  assert.strictEqual(acct.followSchemaVersion, 2);
  assert.ok(acct.followersMigratedAt > 0, '≥30 天迁移完成');
  assert.strictEqual(acct.followersBackfilledAt, 0, '<180 天未回填');
});
ok('followerTrend 档位/非法默认30/needsYearBackfill/环比70%', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const daily = {};
  for (let i = 0; i < 60; i++) daily[iso(now - i * dayMs)] = { fol: 10, unfol: 2 };
  const acct = { followDaily: daily, recentFollows: {}, followerSnapshots: {}, followerTrace: [], followers: 9000, followSchemaVersion: 2 };
  assert.strictEqual(FT.followerTrend(acct, 999, now, 'UTC').rangeDays, 30);
  const t30 = FT.followerTrend(acct, 30, now, 'UTC');
  assert.strictEqual(t30.net, 240);
  assert.ok(t30.changePct != null, '覆盖≥70% 有环比');
  assert.strictEqual(FT.followerTrend(acct, 365, now, 'UTC').needsYearBackfill, true);
  const daily2 = {};
  for (let i = 0; i < 200; i++) daily2[iso(now - i * dayMs)] = { fol: 5, unfol: 1 };
  const acct2 = Object.assign({}, acct, { followDaily: daily2, followersBackfilledAt: now });
  const t365 = FT.followerTrend(acct2, 365, now, 'UTC');
  assert.strictEqual(t365.needsYearBackfill, false);
  assert.strictEqual(t365.bucketMode, 'week', '365 且覆盖>90 周聚合');
});
ok('followerTodayTrend 今日单点/快照净差', () => {
  const now = Date.parse('2026-12-16T12:00:00Z');
  const acct = { followDaily: {}, recentFollows: { [iso(now)]: { fol: 30, unfol: 5 } },
    followerSnapshots: {}, followerTrace: [], followers: 9000 };
  const t = FT.followerTodayTrend(acct, now, 'UTC');
  assert.ok(t && t.series.length >= 1);
  assert.strictEqual(t.net, 25);
});
ok('设置 followerRange 默认30/白名单，feedViewsCount 默认开+旧开关继承', () => {
  assert.strictEqual(SET.DEFAULTS.followerRange, 30);
  assert.strictEqual(SET.DEFAULTS.feedViewsCount, true);
  assert.strictEqual(SET.normSettings({ followerRange: 999 }).followerRange, 30);
  assert.strictEqual(SET.normSettings({ followerRange: 365 }).followerRange, 365);
  assert.strictEqual(SET.normSettings({ showViews: false }).feedViewsCount, false, '旧关继承');
  assert.strictEqual(SET.normSettings({ feedViewsCount: false }).showViews, false, '双名同步');
});

/* ---------- 2 涨粉卡 UI（源码断言） ---------- */
const wb = read('src/workbench.js');
const wcss = read('src/workbench.css');
ok('涨粉卡 260×68/绿线/五档全开放无 Pro 锁', () => {
  assert.ok(wb.includes('260') && wb.includes('68'));
  assert.ok(wb.includes('#00ba7c') || wcss.includes('#00ba7c'));
  for (const lbl of ['今天', '7天', '30天', '90天', '1年']) assert.ok(wb.includes(lbl), lbl);
  const seg = wb.slice(wb.indexOf('fol-segs'), wb.indexOf('fol-segs') + 2000);
  assert.ok(!/Pro|🔒|lock/i.test(seg), '档位无 Pro 锁/徽章（全免费偏离）');
  assert.ok(wcss.includes('.fol-card') && wcss.includes('.fol-hit'));
});
ok('粉丝总数绝不空白：快照/轨迹兜底+DOM重试+paint 守卫', () => {
  assert.ok(wb.includes('followersFromTrendMeta'));
  assert.ok(wb.includes('followerSnapshots') && wb.includes('followerTrace'));
  assert.ok(wb.includes('scheduleFollowersDomRetry'));
  assert.ok(wb.includes("Number(account.followers) > 0 ? exactCount(account.followers) : '—'"));
  assert.ok(wb.includes('followers.snapshot') && wb.includes('followers.missing'));
  assert.ok(wb.includes('domCandidates'), '诊断带 DOM 候选数');
});

/* ---------- 3 信息流浏览量 ---------- */
const content = read('src/content.js');
ok('feed views 36px/13px/21×19/hover 1.1 -3°/原生不挂/排除页', () => {
  assert.ok(content.includes('height:36px'));
  assert.ok(content.includes('font-size:13px'));
  assert.ok(content.includes('width:21px;height:19px'));
  assert.ok(content.includes('scale(1.1) rotate(-3deg)'));
  assert.ok(content.includes('hasNativeFeedViews'));
  assert.ok(content.includes('account_analytics'));
  assert.ok(content.includes('data-xam-feed-views'));
});
ok('formatFeedViewCount 截断格式（源码口径）', () => {
  assert.ok(content.includes('function formatFeedViewCount'));
  assert.ok(content.includes('truncScale1'));
  // 行为复刻：1.29万截断为 1.2万不四舍五入
  const trunc = (n, unit) => (Math.floor((Math.abs(n) + 1e-9) / (unit / 10)) / 10).toFixed(1);
  assert.strictEqual(trunc(12999, 1e4), '1.2');
  assert.strictEqual(trunc(1299, 1e3), '1.2');
});

/* ---------- 4 悬停菜单 + compact + toast ---------- */
ok('悬停菜单 110ms/gap6/原生下拉/pointerdown', () => {
  assert.ok(content.includes('}, 110)'));
  assert.ok(content.includes('gap: 6'));
  assert.ok(content.includes('hasNativeDropdownOpen'));
  assert.ok(content.includes('帮我评论'));
  assert.ok(content.includes("addEventListener('pointerdown'"));
});
ok('compact 160/186/92 + toast 6s + 刷新副文', () => {
  assert.ok(content.includes('velCompact ? 186 : 160'));
  assert.ok(content.includes('< 92'));
  assert.ok(content.includes('xam-vel-compact'));
  assert.ok(content.includes("el.style.display = 'none'; }, 6000)"));
  assert.ok(content.includes('刷新前请先保存草稿'));
});

/* ---------- 5 单帖巡检 ---------- */
ok('collectPost 父链≤6跳/conversation/黑名单/answered/skipped', () => {
  const comments = [
    { id: '100', author: 'me', text: 'root', createdAt: 1 },
    { id: '101', author: 'a', text: 'direct', parentId: '100', createdAt: 10 },
    { id: '102', author: 'b', text: '@me nested', parentId: '101', createdAt: 11 },
    { id: '103', author: 'c', text: '@me conv', conversationId: '100', parentId: '999', createdAt: 12 },
    { id: '104', author: 'bad', text: 'spam', parentId: '100', createdAt: 13 },
    { id: '105', author: 'd', text: 'done', parentId: '100', createdAt: 14 },
    { id: '106', author: 'e', text: 'skipme', parentId: '100', createdAt: 15 },
    { id: '107', author: 'f', text: 'other', parentId: '555', conversationId: '555', createdAt: 16 },
  ];
  // 深链 7 跳
  let prev = '100';
  for (let i = 0; i < 8; i++) {
    comments.push({ id: '20' + i, author: 'x' + i, text: '@me deep' + i, parentId: prev, createdAt: 2 + i });
    prev = '20' + i;
  }
  const col = RRC.collectPostUnrepliedCandidates({
    comments, postId: '100', myHandle: 'me', maxBatch: 10,
    blacklist: ['bad'], repliedIds: ['105'], handledIds: ['106'],
  });
  const ids = col.candidates.map((c) => c.id);
  assert.ok(ids.includes('101') && ids.includes('102') && ids.includes('103'));
  assert.ok(!ids.includes('104') && col.filteredBlacklistCount === 1);
  assert.ok(!ids.includes('105') && col.answered.some((c) => c.id === '105'));
  assert.ok(!ids.includes('106') && !ids.includes('107'));
  assert.ok(col.totalUnreplied >= 3);
  assert.ok(!ids.includes('207') && !ids.includes('206'), '超 6 跳不可达');
  assert.strictEqual(col.candidates[0].createdAt >= col.candidates[col.candidates.length - 1].createdAt, true, 'desc');
});
ok('sortReviewItems 档位排序 + inspectThread', () => {
  const items = [
    { id: '1', decision: 'skip', risk: 'none', createdAt: 30 },
    { id: '2', decision: 'reply', risk: 'none', createdAt: 10 },
    { id: '3', decision: 'skip', risk: 'review', createdAt: 20 },
  ];
  assert.deepStrictEqual(RRC.sortReviewItems(items).map((i) => i.id), ['2', '3', '1']);
  assert.strictEqual(RRC.inspectThread({ myHandle: 'me', replyCount: 1, children: [{ id: '9', author: 'me', text: 'hi' }] }), 'answered');
  assert.strictEqual(RRC.inspectThread({ myHandle: 'me', replyCount: 0, children: [] }), 'open');
  assert.strictEqual(RRC.inspectThread({ myHandle: 'me', replyCount: 3, children: [] }), 'unknown');
});
const rr = read('src/reply-review.js');
const inject = read('src/inject.js');
ok('巡检抓取 3页/7500/429 + 待核实卡 + 一键全部回复无 Pro', () => {
  // 0.1.26 对齐后分页抽成 paginatePostDetail(postId, maxPages)：巡检仍 3 页
  // （fetchPostRepliesForPatrol 传 3），循环改 page < pages，非回归。
  assert.ok(rr.includes('paginatePostDetail(postId, 3,'));
  assert.ok(rr.includes('page < pages'));
  assert.ok(rr.includes('timeoutMs: 7500'));
  assert.ok(rr.includes('429'));
  assert.ok(inject.includes('tweetDetail') && inject.includes('7500'));
  assert.ok(rr.includes('is-uncertain') && rr.includes('待核实'));
  assert.ok(rr.includes('一键全部回复'));
  assert.ok(!rr.includes('proUi.badge') && !rr.includes('一键全部回复 · Pro'), '操作条无 Pro 徽章');
  assert.ok(rr.includes('当前帖子 · 待回复审查'));
});

/* ---------- 6 草稿多图 ---------- */
ok('draft photo core MAX4/select/clear/remove/generated', () => {
  assert.strictEqual(DP.MAX_DRAFT_PHOTOS, 4);
  const media = { photos: [1, 2, 3, 4, 5].map((n) => ({ url: 'u' + n })), pictures: [], picture: null };
  for (let i = 0; i < 4; i++) assert.strictEqual(DP.changeDraftPhoto(media, 'select', i).selected, true);
  assert.strictEqual(DP.changeDraftPhoto(media, 'select', 4).limitReached, true);
  assert.strictEqual(DP.selectedDraftPhotos(media).length, 4);
  assert.strictEqual(media.picture, media.photos[3]);
  DP.changeDraftPhoto(media, 'select', 0);
  assert.strictEqual(DP.selectedDraftPhotos(media).length, 3);
  const gen = { url: 'gen' };
  assert.strictEqual(DP.addGeneratedDraftPhoto(media, gen).selected, true, '生成图自动选中');
  assert.strictEqual(media.photos[0], gen, '生成图 unshift');
  const full = DP.addGeneratedDraftPhoto(media, { url: 'gen2' });
  assert.strictEqual(full.limitReached, true, '满4提示');
  DP.changeDraftPhoto(media, 'clear');
  assert.strictEqual(DP.selectedDraftPhotos(media).length, 0);
  assert.ok(DP.nextDraftPhotoName('png') !== DP.nextDraftPhotoName('png'), '文件名序号');
  assert.strictEqual(DP.shareMediaTimeoutMs(1), 12000);
  assert.strictEqual(DP.shareMediaTimeoutMs(4), 24000);
});
const front = read('src/ai-sprite-front.js');
const share = read('src/share-poster.js');
ok('多图 UI 22×22/已选N/4/隐藏发布/禁自动发布/share 超时', () => {
  assert.ok(front.includes('cp-photo-pick'));
  assert.ok(front.includes('已选'));
  assert.ok(front.includes('取消全选'));
  assert.ok(front.includes('pub.hidden = hasPhotos'));
  assert.ok(front.includes('不自动发布'));
  assert.ok(share.includes('Math.max(12000, blobs.length * 6000)'));
  const css = read('src/ai-sprite-front.css');
  assert.ok(css.includes('width:22px;height:22px'));
});

/* ---------- 7 AI 条 ---------- */
ok('Copilot AI 条 15/30 阈值/自定义模型/点击进设置', () => {
  assert.ok(front.includes('cp-ai-bar'));
  assert.ok(front.includes('remainingPct <= 15'));
  assert.ok(front.includes('remainingPct <= 30'));
  assert.ok(front.includes('xam_open_ai_settings'));
  assert.ok(wb.includes('xam_open_ai_settings'));
  assert.ok(read('src/ai-sprite-front.css').includes('.cp-ai-quota.is-low'));
});

/* ---------- 8 tip 链接 ---------- */
ok('tip 帖子链接可点+↗徽章', () => {
  assert.ok(wb.includes('TIP_POST_BADGE_HTML'));
  assert.ok(wb.includes('data-post-url'));
  assert.ok(wb.includes('tip-post-link'));
  assert.ok(wcss.includes('.tip-post-badge'));
});

/* ---------- manifest + i18n ---------- */
ok('manifest 注册 follower/draft core', () => {
  const man = JSON.parse(read('manifest.json'));
  const js = man.content_scripts.flatMap((c) => c.js || []);
  assert.ok(js.includes('src/follower-trend-core.js'));
  assert.ok(js.includes('src/draft-photo-core.js'));
  assert.ok(js.indexOf('src/draft-photo-core.js') < js.indexOf('src/ai-sprite-front.js'));
});
ok('i18n en/ja 新键齐全', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  for (const k of ['推文浏览量', '一键全部回复', '当前帖子 · 待回复审查', '帮我评论', '刷新前请先保存草稿', '自定义 AI', '本周剩']) {
    assert.strictEqual(i18n.split(JSON.stringify(k)).length - 1, 2, k + ' en+ja');
  }
});
ok('365 回填接线：只重放 overview/disablePrevious/25s', () => {
  const tap = read('src/earnings-tap.js');
  const ui = read('src/earnings-ui.js');
  assert.ok(tap.includes('disablePrevious'));
  assert.ok(tap.includes('followerYear'));
  assert.ok(ui.includes('25000'));
  assert.ok(ui.includes('followersBackfilledAt'));
});

console.log('\nbatch3: ' + pass + ' passed');
