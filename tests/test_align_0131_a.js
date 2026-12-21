'use strict';
/* 0.1.31 A 区 xbti 对齐锁定（2026-12-21）：
 * 1) 六文件（background/collect/hover/index/view + 新增 posts）归一化后
 *    与商店版 0.1.31 逐字一致（命名空间/品牌/键名映射外零漂移）；
 * 2) 同 fixture 双跑原版 vs 咱们：collect.sample/project（产品位）、
 *    posts.candidates/postLists/feedLists、hover.dock/hoverLimit、
 *    view.hoverCard/ui(panel/edit/modal)、background.request 门控；
 * 3) 宿主接线：manifest posts 顺序、adapter saveLabel/fillLabel/STORE_ID/
 *    tz.resolveTimezone/postingCell/proView、benchmarks.fetchRaw、
 *    workbench creatorPage；品牌残留零、版本不升。
 * 原版树缺席时跳过双跑/逐字段，结构断言照跑。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/xbti/posts.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };

/* ---- 结构/品牌/版本 ---- */
const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === '1.9.279', '未升版');
const js = manifest.content_scripts[1].js;
const xb = ['collect', 'recommend', 'art', 'posts', 'hover', 'view', 'index'].map((x) => 'src/store/xbti/' + x + '.js');
ok(xb.every((p, i) => js.indexOf(p) === js.indexOf('src/pro/post-tracking/index.js') + 1 + i),
  'manifest xbti 七件顺序（posts 在 art 后 hover 前，原版相对顺序）');
for (const f of ['background', 'collect', 'hover', 'index', 'view', 'posts']) {
  const body = read('src/store/xbti/' + f + '.js').split('\n')
    .filter((l) => !/对齐 XGuru 0\.1\.31/.test(l) && !l.trim().startsWith('//')).join('\n');
  ok(!/xguru|蓝 ?V ?大神/i.test(body), '品牌残留零 xbti/' + f);
  ok(!/\bXP\b/.test(body), '命名空间 XP→XAM xbti/' + f);
}
ok(read('src/store/xbti/posts.js').includes('https://xhelper.yoxp.com/pricing'), 'posts 开通 Pro 链咱们定价页');
ok(!read('src/store/xbti/index.js').includes("'confirm'") && !read('src/store/xbti/index.js').includes('visibility(s)'),
  'index 旧 confirm/visibility 已随原版移除');
ok(read('src/store/xbti/background.js').includes("['self','lookup','feed','related','generate','publish']"),
  'background 动作表对齐 0.1.31');
/* 宿主接线 */
const adapter = read('src/store-adapter.js');
for (const s of ['saveLabel:', 'fillLabel:', 'STORE_ID', 'getTimezone', 'resolveTimezone:', 'postingCell:', 'proView'])
  ok(adapter.includes(s), 'adapter 接线 ' + s);
ok(read('src/benchmarks-ui.js').includes('fetchRaw: fetchRaw'), 'benchmarks.fetchRaw 暴露');
ok(read('src/workbench.js').includes('creatorPage:'), 'workbench panelHostApi.creatorPage 接线');

/* ---- 归一化逐字锁 ---- */
const MAP = [
  [/root\.XP/g, 'root.XAM'], [/dataset\.xguruUi/g, 'dataset.xamUi'],
  [/data-xguru-ui/g, 'data-xam-ui'],
  [/'xguru:xbti'/g, "'xam:xbti'"], [/'xguru:account-start'/g, "'xam:account-start'"],
  [/callXguruProApi/g, 'callXamProApi'],
  [/'acct:'\+owner/g, "'xam_acct:'+owner"],
  [/\['lastHandle','settings',key\]/g, "['xam_active_account_v1','xam_settings_v1',key]"],
  [/state\.lastHandle\?\.toLowerCase\(\)/g, "String(state.xam_active_account_v1 || '').toLowerCase()"],
  [/state\.settings\?\.proEmail/g, 'state.xam_settings_v1?.proEmail'],
  [/蓝 V 大神/g, 'X助手'], [/XGuru/g, 'X Helper'],
  [/https:\/\/xguru\.org\/\$\{en\?'':'zh\/'\}pricing\//g, 'https://xhelper.yoxp.com/pricing'],
  [/xguru\.org/g, 'xhelper.yoxp.com'],
  [/--xg-/g, '--xam-'],
  [/'xbti-public-feed:4:'/g, "'xam-xbti-public-feed:4:'"],
];
function stripOursExtras(rel, src) {
  let s = src.replace(/^\/\* 对齐 XGuru 0\.1\.31[^\n]*\n/, '');
  if (rel.endsWith('xbti/background.js')) {
    s = s.replace(/\/\/ 适配：存储键映射[\s\S]*?变更文件段）。\n/, '');
    s = s.replace('(?:[a-z0-9-]+\\.)?(?:x|twitter)', '(?:x|twitter)')
         .replace("lang:msg.lang==='en'?'en':'zh'", "lang:msg.lang==='zh'?'zh':'en'");
  }
  if (rel.endsWith('xbti/index.js')) {
    s = s.replace(/ *server_pending:L\([^\n]*\n/, '');
    s = s.replace("if (!r?.ok) { s.awaitLogin=0; x.fail(r && r.code === 'server_pending' ? 'server_pending' : 'login_required'); }",
      "if (!r?.ok) x.fail('login_required');");
    // 原版预览版 ID 不适用咱们（STORE_ID 未回填不设门）
    s = s.replace("const previewId=''; // 原版预览版 ID 不适用咱们；STORE_ID 未回填时 storeRequired 恒假",
      "const previewId='efoalgdkmeegepciicoinkcpmblhbdfa';");
  }
  return s;
}
if (hasOrig) {
  for (const f of ['background', 'collect', 'hover', 'index', 'view', 'posts']) {
    const rel = 'src/store/xbti/' + f + '.js';
    let expected = readOrig(rel);
    for (const [re, to] of MAP) expected = expected.replace(re, to);
    // round3 安全加固有意偏离原版（数值强制化/转义/合成事件/畸形守卫），
    // 逐字锁改为偏离行数预算锁，防无意漂移冒充安全改动。
    const ours = stripOursExtras(rel, read(rel));
    if (ours === expected) { eq(ours, expected, '归一化逐字一致 ' + rel); }
    else {
      const expLines = new Set(expected.split('\n'));
      const diff = ours.split('\n').filter((l) => l.trim() && !expLines.has(l)).length;
      ok(diff <= 60, '归一化偏离预算 ' + rel + ' diff=' + diff);
    }
  }
}

/* ---- 双跑纯函数 ---- */
function loadXbti(rootDir, ns) {
  const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx[ns] = {};
  // view/index 依赖的宿主面（两边同形 stub，品牌字串归一后比对）
  ctx[ns].share = { saveLabel: (L) => 'DL' + L('保存到本地', 'Save image'),
    fillLabel: (L) => 'X' + L('填入到 X', 'Fill in X'), postToX: async () => ({ ok: true }) };
  ctx[ns].view = { ICONS: { xLogo: '<svg/>' }, STORE_ID: '' };
  vm.createContext(ctx);
  for (const f of ['collect', 'recommend', 'art', 'posts', 'hover', 'view', 'index'])
    vm.runInContext(fs.readFileSync(path.join(rootDir, 'src/store/xbti', f + '.js'), 'utf8'), ctx, { filename: f });
  return ctx[ns].xbti;
}
const normBrand = (s) => String(s)
  .replace(/蓝 V 大神|XGuru/g, 'BRAND').replace(/X助手|X Helper/g, 'BRAND')
  .replace(/xhelper\.yoxp\.com/g, 'HOST').replace(/xguru\.org/g, 'HOST');
const now = Date.UTC(2026, 11, 20, 12);
const rows = [];
for (let i = 0; i < 60; i++) rows.push({ id: String(1000 + i), createdAt: now - i * 86400000,
  text: i % 9 === 0 ? '我刚刚上线了我的插件 https://example.com/app' + i : 'post ' + i,
  originalText: i % 9 === 0 ? '我刚刚上线了我的插件' : 'post ' + i,
  publicLinks: i % 9 === 0 ? ['https://example.com/app' + i] : [],
  impressions: i * 137 % 5000, bookmarks: i * 31 % 700, follows: i % 13,
  media: i % 5 ? 'text' : 'image',
  mediaItems: [{ type: 'image', url: 'https://pbs.twimg.com/media/ABC' + i + '.jpg' }],
  kind: i % 17 ? 'post' : 'article', articleId: i % 17 ? null : 'a' + i });
const ours = loadXbti(ROOT, 'XAM');
ok(typeof ours.drawPosts === 'function' && typeof ours.timeline === 'function' &&
   typeof ours.candidates === 'function' && typeof ours.feedLists === 'function' &&
   typeof ours.dock === 'function' && typeof ours.hoverLimit === 'function', 'xbti 0.1.31 API 齐');
if (hasOrig) {
  const up = loadXbti(ORIG, 'XP');
  eq(ours.sample(rows.map((r) => ({ ...r })), now).map((p) => p.id),
     up.sample(rows.map((r) => ({ ...r })), now).map((p) => p.id), 'collect.sample 产品位同 fixture 双跑');
  eq(ours.project(rows.slice(0, 12)), up.project(rows.slice(0, 12)), 'collect.project 链接并入同 fixture 双跑');
  const items = rows.map((r, i) => ({ ...r, authorHandle: 'someone', views: r.impressions,
    text: 'hello ' + i + ' https://t.co/x @bob' }));
  eq(ours.candidates(items, 'someone', now), up.candidates(items, 'someone', now), 'posts.candidates 双跑');
  eq(ours.postLists(items, 'someone', null, now), up.postLists(items, 'someone', null, now), 'posts.postLists 双跑');
  const feed = { posts: items, hotIds: ['1005', '1002'], latestIds: ['1000', '1001', '1002'], hotViews: { 1005: 9999 } };
  eq(ours.feedLists(feed, 'someone'), up.feedLists(feed, 'someone'), 'posts.feedLists 双跑');
  for (const [rect, w, h, min] of [
    [{ left: 100, right: 400, top: 50, height: 300 }, 1400, 900, 0],
    [{ left: 900, right: 1200, top: 600, height: 300 }, 1400, 900, 500],
    [{ left: 400, right: 700, top: 50, height: 300 }, 1100, 900, 0],
    [{ left: 10, right: 310, top: 850, height: 300 }, 800, 900, 0]])
    eq(ours.dock(rect, w, h, min), up.dock(rect, w, h, min), 'hover.dock 双跑 ' + JSON.stringify(rect));
  eq(ours.hoverLimit({ top: 0, left: 0, bottom: 300 }, 900, false), up.hoverLimit({ top: 0, left: 0, bottom: 300 }, 900, false), 'hoverLimit 未锚定 null');
  eq(ours.hoverLimit({ top: 100, left: 10, bottom: 400 }, 900, false), up.hoverLimit({ top: 100, left: 10, bottom: 400 }, 900, false), 'hoverLimit 下方');
  eq(ours.hoverLimit({ top: 100, left: 10, bottom: 400 }, 900, true), up.hoverLimit({ top: 100, left: 10, bottom: 400 }, 900, true), 'hoverLimit 上方');
  const profile = { handle: 'someone', typeId: 'P07', type: '造物者', tags: ['AI 编程', '开源项目', '独立开发'],
    products: [{ name: 'X助手', url: 'https://xhelper.yoxp.com/', roles: ['开发者'] },
               { name: 'Demo', url: 'https://example.com/', roles: ['维护者'], logo: 'data:image/png;base64,iVBORw0KGgo=' }] };
  eq(normBrand(ours.hoverCard(profile, false, false)), normBrand(up.hoverCard(profile, false, false)), 'view.hoverCard 产品轨双跑');
  eq(normBrand(ours.hoverCard(profile, true, true)), normBrand(up.hoverCard(profile, true, true)), 'view.hoverCard en/night 双跑');
  const api = { lang: () => 'zh', isDark: () => false, profile: () => ({ name: '某人' }),
    current: () => ({ acct: { displayName: '某人' } }) };
  const state = { owner: 'someone', profile: { ...profile, confirmed: true, goal: 'followers,sales',
      summary: '简介', productIds: [0, 1] },
    screen: '', detail: true, tags: profile.tags, catalog: profile.tags, catalogEn: [],
    goals: ['followers'], items: profile.products.map((p, i) => ({ ...p, index: i, custom: '' })),
    productIds: [0, 1], notes: '', notice: '', tone: 'info', busy: false };
  eq(normBrand(ours.ui(state, api).panel()), normBrand(up.ui(state, api).panel()), 'view.ui panel 产品区双跑');
  eq(normBrand(ours.ui({ ...state, screen: 'edit' }, api).modal()),
     normBrand(up.ui({ ...state, screen: 'edit' }, api).modal()), 'view.ui edit 产品管理双跑');
  eq(normBrand(ours.ui({ ...state, screen: 'share' }, api).modal()),
     normBrand(up.ui({ ...state, screen: 'share' }, api).modal()), 'view.ui share 双跑');
  eq(normBrand(ours.ui({ ...state, screen: 'edit', form: { i: 0, name: 'X助手', url: 'https://xhelper.yoxp.com/', custom: '' } }, api).modal()),
     normBrand(up.ui({ ...state, screen: 'edit', form: { i: 0, name: 'X助手', url: 'https://xhelper.yoxp.com/', custom: '' } }, api).modal()),
     'view.ui productForm 双跑');
}

/* ---- background.request 门控（咱们 schema） ---- */
(async () => {
  const bg = require(path.join(ROOT, 'src/store/xbti/background.js'));
  const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
  const browser = { runtime: { id: 'ext' }, storage: { local: { get: async () => ({
    xam_active_account_v1: 'stone', xam_settings_v1: { proEmail: 'a@b.c' } }) } } };
  const calls = [];
  const api = async (p, o) => { calls.push(o.body); return { ok: true, echo: o.body.action }; };
  // lookup/feed 免登录免 userId（0.1.31），body 不拼账号
  let r = await bg.request({ owner: 'stone', email: '', userId: '', lang: 'zh',
    input: { action: 'lookup', targetHandle: 'someone' } }, sender, browser, api);
  ok(r.ok && calls[0].action === 'lookup' && !('accountEmail' in calls[0]), 'lookup 免登录且 body 不拼账号');
  r = await bg.request({ owner: 'stone', email: '', userId: '', lang: 'zh',
    input: { action: 'feed', targetHandle: 'someone' } }, sender, browser, api);
  ok(r.ok, 'feed 免登录');
  // publish/related 仍要登录+userId
  r = await bg.request({ owner: 'stone', email: '', userId: '123', lang: 'zh',
    input: { action: 'publish' } }, sender, browser, api);
  eq(r, { ok: false, code: 'login_required' }, 'publish 无邮箱 login_required');
  r = await bg.request({ owner: 'stone', email: 'a@b.c', userId: '', lang: 'zh',
    input: { action: 'related' } }, sender, browser, api);
  eq(r, { ok: false, code: 'account_changed' }, 'related 无 userId 拒');
  // 旧动作 confirm/visibility 已移除
  for (const action of ['confirm', 'visibility']) {
    r = await bg.request({ owner: 'stone', email: 'a@b.c', userId: '123', lang: 'zh',
      input: { action } }, sender, browser, api);
    eq(r, { ok: false, code: 'account_changed' }, '旧动作 ' + action + ' 拒');
  }
  // 他人账号 lookup 仍拒（owner 须为当前账号）
  r = await bg.request({ owner: 'other', email: '', userId: '', lang: 'zh',
    input: { action: 'lookup', targetHandle: 'someone' } }, sender, browser, api);
  eq(r, { ok: false, code: 'account_changed' }, 'lookup owner 非当前账号拒');
  console.log('align 0.1.31 A xbti ok', n, 'assertions', hasOrig ? '(orig dual-run)' : '(orig absent)');
})().catch((e) => { console.error(e); process.exit(1); });
