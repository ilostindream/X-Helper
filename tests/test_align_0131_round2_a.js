'use strict';
/* 0.1.31 round2 A 区 xbti 状态机深挖锁定（2026-12-21）：
 * xbti 本体六文件 round1 已归一化逐字（test_align_0131_a），本轮查宿主接线：
 * 1) inject creator-page 分页 profile 恒 null（low 带 |60| 后缀又与
 *    screen_name 比较）→ posts 本地回退 collect 全灭，已拆 flightKey；
 * 2) panelHostApi.profile 他人恒 null（原版 main.js getAuthorProfile 任意
 *    作者）→ content 桥 XAM.authorProfile，hover lookup/feed 带 userId；
 * 3) panelHostApi.recent 回 posts 数组（原版 fetchBenchmarkOne 'profile'
 *    回 {profile,tweetsBody}）→ 走 fetchRaw，collect 读 bio/website；
 * 4) xbti paint 只在 tab=me（原版每 render paint，paint/hide 都
 *    hover.start）→ offerSetup 标记放行任意 tab，收起 hide 保观察器；
 * 5) creatorPage/recent 抓取中切号守卫（原版 handleBmFetchDone 回 ok:false）；
 * 6) inject profile 补 bio/website（原版 parseUserByScreenName 展开作者记录）。
 * 状态机纯逻辑双跑（原版树在时）：posts feedLists 空态目标、hover dock、
 * view edit 空态/上限文案。run_all 自动收录 test_*.js。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/xbti/posts.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };

/* ---- 1) inject 分页 profile ---- */
const inject = read('src/inject.js');
ok(inject.includes("const low = h.toLowerCase();"), 'low 只含 handle 本体');
ok(inject.includes("const flightKey = low + (paging ? '|60|' + (paging.cursor || '') : '');"),
  'in-flight 键独立带分页后缀');
ok(!inject.includes("h.toLowerCase() + (paging"), '旧 low 带后缀比较已除');
ok(inject.includes('bmInFlight[flightKey]') && inject.includes('delete bmInFlight[flightKey]'),
  'in-flight 存取走 flightKey');
ok(inject.includes("String(j.screen_name || '').toLowerCase() === low"), 'users/show 与 low 比较');
ok(inject.includes('String(res0.handle).toLowerCase() === low'), 'UserByScreenName 与 low 比较');
/* ---- 6) profile bio/website ---- */
ok(inject.includes('bio: String(j.description || \'\').slice(0, 1200)'), 'users/show profile 带 bio');
ok(inject.includes('extractAuthorRecordFromNode(res0.raw)'), 'GraphQL profile 展开作者记录（bio/website）');

/* ---- 2) profile 桥 ---- */
const content = read('src/content.js');
ok(content.includes('window.XAM.authorProfile = getAuthorProfile'), 'content 桥 authorProfile');
const wb = read('src/workbench.js');
ok(wb.includes('X.authorProfile ? X.authorProfile(h) : null'), 'panelHostApi.profile 他人走档案缓存');
ok(wb.includes("userId: (account && account.userId) || ''"), 'profile 自己仍回宿主账号');

/* ---- 3) recent 形状 + 5) 切号守卫 ---- */
ok(wb.includes('recent: async (owner) => {'), 'recent 异步原始体');
ok(wb.includes('BX.fetchRaw(owner, resolve)'), 'recent 走 fetchRaw 通道');
ok(!wb.includes('recent: () => annualAcctModel().acct.posts'), 'recent 不再回 posts 数组');
ok((wb.match(/String\(panelHandle\(\) \|\| ''\)\.toLowerCase\(\) !== viewer/g) || []).length >= 2,
  'creatorPage/recent 切号守卫两处');
const bench = read('src/benchmarks-ui.js');
ok(bench.includes('rateRemaining: res.rateRemaining, rateReset: res.rateReset });'),
  'fetchRaw 回限流字段供 recent 记闸');

/* ---- 4) paint 时机 ---- */
ok(wb.includes('else if (tool.offerSetup && !collapsed && tool.paint) tool.paint();'),
  'xbti 任意 tab paint（hover 观察器启动）');
ok(wb.includes('else if (collapsed && tool.hide) tool.hide()'), '收起 hide 保观察器（旧锁串保留）');
ok(read('src/store/xbti/index.js').includes('offerSetup(){'), 'offerSetup 为 xbti 独有标记');
ok(!read('src/pro/post-tracking/panel.js').includes('offerSetup'), 'post-tracking 无 offerSetup 不误放行');

/* ---- 状态机纯逻辑双跑 ---- */
function loadXbti(rootDir, ns) {
  const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx[ns] = {};
  ctx[ns].share = { saveLabel: (L) => 'DL', fillLabel: (L) => 'X', postToX: async () => ({ ok: true }) };
  ctx[ns].view = { ICONS: { xLogo: '<svg/>' }, STORE_ID: '' };
  vm.createContext(ctx);
  for (const f of ['collect', 'recommend', 'art', 'posts', 'hover', 'view', 'index'])
    vm.runInContext(fs.readFileSync(path.join(rootDir, 'src/store/xbti', f + '.js'), 'utf8'), ctx, { filename: f });
  return ctx[ns].xbti;
}
const ours = loadXbti(ROOT, 'XAM');
const now = Date.now();
const mk = (i, views, ageH) => ({ id: String(3000 + i), createdAt: now - ageH * 3600000,
  text: 'post ' + i, views, replies: i, likes: i, authorHandle: 'someone', mediaItems: [] });
// 三 tab 数据口径：hot=近30天按 views 前3，latest=时间序
const feed = { posts: [mk(1, 9000, 5), mk(2, 100, 2), mk(3, 5000, 24 * 40), mk(4, 7000, 50)] };
const lists = ours.feedLists(feed, 'someone');
eq(lists.hot.map((p) => p.id), ['3001', '3004', '3002'], 'hot 近30天 views 序前3（40天前排除）');
eq(lists.latest[0].id, '3002', 'latest 时间序首条');
// 空态：全空 / 只有旧帖
eq(ours.feedLists({ posts: [] }, 'someone'), { hot: [], latest: [], related: [] }, '空 feed 三空');
const oldOnly = ours.feedLists({ posts: [mk(9, 10, 24 * 40)] }, 'someone');
ok(oldOnly.hot.length === 0 && oldOnly.latest.length === 1, '只有旧帖 hot 空 latest 有（空态跳转目标）');
if (hasOrig) {
  const up = loadXbti(ORIG, 'XP');
  eq(ours.feedLists(feed, 'someone'), up.feedLists(feed, 'someone'), 'feedLists 双跑');
  eq(ours.feedLists({ posts: [mk(9, 10, 24 * 40)] }, 'someone'),
     up.feedLists({ posts: [mk(9, 10, 24 * 40)] }, 'someone'), 'feedLists 旧帖双跑');
  // 产品管理编辑页：空态/满员/表单双跑（品牌归一）
  const norm = (s) => String(s).replace(/蓝 V 大神|XGuru|X助手|X Helper/g, 'BRAND')
    .replace(/xhelper\.yoxp\.com|xguru\.org/g, 'HOST');
  const api = { lang: () => 'zh', isDark: () => false, profile: () => ({ name: '某人' }),
    current: () => ({ acct: { displayName: '某人' } }) };
  const base = { owner: 'someone', screen: 'edit', detail: true, tags: ['AI 编程', '开源', '独立'],
    catalog: [], catalogEn: [], goals: [], notes: '', notice: '', tone: 'info', busy: false,
    profile: { handle: 'someone', typeId: 'P07', type: '造物者', tags: ['AI 编程', '开源', '独立'],
      confirmed: true, goal: '', summary: '', productIds: [], revision: 1 } };
  for (const [label, st] of [
    ['edit 空产品', { ...base, items: [], productIds: [] }],
    ['edit 三产品', { ...base, items: [0, 1, 2].map((i) => ({ name: 'P' + i, url: 'https://e' + i + '.example/', index: i, custom: '', roles: ['开发者'] })), productIds: [0, 2] }],
    ['form 新增', { ...base, items: [], productIds: [], form: { i: -1, name: '', url: '', custom: '' } }],
    ['form 编辑', { ...base, items: [{ name: 'P0', url: 'https://e0.example/', index: 0, custom: '', roles: ['开发者'] }], productIds: [0], form: { i: 0, name: 'P0', url: 'https://e0.example/', custom: '' } }],
  ]) eq(norm(ours.ui(st, api).modal()), norm(up.ui(st, api).modal()), label + ' 双跑');
}
console.log('align 0.1.31 round2 a xbti ok', n, 'assertions', hasOrig ? '(orig dual-run)' : '(orig absent)');
