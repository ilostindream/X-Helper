'use strict';
/* 0.1.30 第二轮深挖 A 区锁定（xbti + loading-dance，2026-12-20）：
 * 1) 九文件归一化后与原版逐字一致（命名空间/品牌/键名映射外零漂移）；
 * 2) 同 fixture 双跑原版 vs 咱们：collect/recommend/art.draw/hoverCard/ui/
 *    background.request 逐值比对；
 * 3) art 失败态：场景失败→code art、头像失败→首字母、logo 失败→跳过、
 *    loadBitmap 抛错（咱们适配层契约）收敛回原版 null 契约（art.js 垫片）；
 * 4) loading-dance：动画时长逐值、prefers-reduced-motion 结构、首载时序。
 * 原版树缺席时跳过双跑段（与 round8 先例一致），结构断言照跑。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(ROOT, '..', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/xbti/art.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };
const normBrand = (s) => String(s)
  .replace(/蓝 V 大神|XGuru/g, 'BRAND').replace(/X助手|X Helper/g, 'BRAND')
  .replace(/xhelper\.yoxp\.com/g, 'HOST').replace(/xguru\.org/g, 'HOST')
  .replace(/chrome-extension:\/\/[^/"']+\//g, 'EXT/');

/* ---- 1) 归一化逐字锁 ---- */
// 0.1.31 起 xbti 五文件逐字锁移交 test_align_0131_a（对 0.1.31_0），本文件只锁未变件
const FILES = ['src/store/xbti/art.js', 'src/store/xbti/recommend.js',
  'src/store/loading-dance/page.js', 'src/store/loading-dance/spinner.css'];
// 原版→咱们的既定映射（命名空间/品牌/消息键/存储键/CSS 名），此外不许有任何差异
const MAP = [
  [/root\.XP/g, 'root.XAM'], [/dataset\.xguruUi/g, 'dataset.xamUi'],
  [/'xguru:xbti'/g, "'xam:xbti'"], [/'xguru:account-start'/g, "'xam:account-start'"],
  [/callXguruProApi/g, 'callXamProApi'],
  [/'acct:'\+owner/g, "'xam_acct:'+owner"],
  [/\['lastHandle','settings',key\]/g, "['xam_active_account_v1','xam_settings_v1',key]"],
  [/state\.lastHandle\?\.toLowerCase\(\)/g, "String(state.xam_active_account_v1 || '').toLowerCase()"],
  [/state\.settings\?\.proEmail/g, 'state.xam_settings_v1?.proEmail'],
  [/蓝 V 大神/g, 'X助手'], [/XGuru/g, 'X Helper'], [/xguru\.org/g, 'xhelper.yoxp.com'],
  [/\.xguru-page-loader/g, '.xam-page-loader'], [/'xguru-page-loader'/g, "'xam-page-loader'"],
  [/xguru-page-load/g, 'xam-page-load'], [/xguru-page-reveal/g, 'xam-page-reveal'],
  [/xguru-shell-wait/g, 'xam-shell-wait'], [/xguru-dance-/g, 'xam-dance-'],
  [/--xg-/g, '--xam-'],
];
function stripOursExtras(rel, src) {
  let s = src.replace(/^\/\* 对齐 XGuru 0\.1\.30[^\n]*\n/, ''); // 出处头
  if (rel.endsWith('xbti/background.js')) {
    s = s.replace(/\/\/ 适配：存储键映射[\s\S]*?变更文件段）。\n/, '');
    // 第二轮整合偏离：子域 sender 放行（manifest *.x.com）+ ja lang 对齐 UI 中文回退
    s = s.replace('(?:[a-z0-9-]+\\.)?(?:x|twitter)', '(?:x|twitter)')
         .replace("lang:msg.lang==='en'?'en':'zh'", "lang:msg.lang==='zh'?'zh':'en'");
  }
  if (rel.endsWith('xbti/art.js')) {
    // loadBitmap 契约垫片（原版 content/share.js 失败返回 null；适配层抛错）
    s = s.replace(/ {2}\/\/ 原版 share\.loadBitmap[\s\S]*?\.catch\(\(\)=>null\);\n/, '');
    s = s.replace('const photo=await loadBitmap(url,signal);', 'const photo=await xp.share.loadBitmap(url,signal);');
    s = s.replace('const load = loadBitmap;', 'const load = xp.share.loadBitmap;');
    // 0.1.31 round4 A 偏离：labels 缺 tags 归空防 hover/mini 崩首屏（合法口径不变）
    s = s.replace(/ {2}\/\/ round4 A 全新\/升级模拟：[\s\S]*?const labels = [^\n]*\n/,
      "  const labels = (p,en)=>en && p.tagsEn?.length === p.tags.length ? p.tagsEn : p.tags;\n");
  }
  if (rel.endsWith('xbti/index.js')) {
    // 第三轮偏离：服务端未上线诚实降级 server_pending，不误报请登录（D6）
    s = s.replace(/ *server_pending:L\([^\n]*\n/, '');
    s = s.replace("if (!r?.ok) { s.awaitLogin=0; x.fail(r && r.code === 'server_pending' ? 'server_pending' : 'login_required'); }",
      "if (!r?.ok) x.fail('login_required');");
  }
  return s;
}
if (hasOrig) {
  for (const rel of FILES) {
    let expected = readOrig(rel);
    for (const [re, to] of MAP) expected = expected.replace(re, to);
    eq(stripOursExtras(rel, read(rel)), expected, '归一化逐字一致 ' + rel);
  }
  for (const rel of ['src/store/xbti/goals.webp', 'src/store/loading-dance/partners.webp',
    ...Array.from({ length: 12 }, (_, i) => 'src/store/xbti/scenes/P' + String(i + 1).padStart(2, '0') + '.webp')]) {
    const h = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
    eq(h(path.join(ROOT, rel)), h(path.join(ORIG, rel)), '资源字节一致 ' + rel);
  }
} else console.log('（原版树缺席，跳过逐字/双跑段）');

/* ---- 2) vm 双跑装配 ---- */
function makeSide(rootDir, ns, loadBitmapImpl) {
  const ops = [];
  const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout, AbortSignal,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://ext/' + p, id: 'ext' } },
    document: { createElement: (tag) => {
      if (tag !== 'canvas') return {};
      const c = { width: 0, height: 0, getContext: () => g, toBlob: (cb) => cb({ type: 'image/png' }) };
      const g = new Proxy({}, {
        get: (t, k) => {
          if (k === 'measureText') return (txt) => {
            const size = parseFloat((t.font || '10px').match(/([\d.]+)px/)[1]);
            let w = 0; for (const ch of String(txt)) w += (ch.codePointAt(0) > 0x2e7f ? 1 : 0.55) * size;
            return { width: w };
          };
          if (k === 'createLinearGradient') return (...a) => { ops.push(['gradient', ...a]);
            return { addColorStop: (...b) => ops.push(['stop', ...b]) }; };
          if (typeof k === 'string') return (...a) => ops.push([k, ...a.map((v) =>
            v && typeof v === 'object' ? { bmp: v.__id, w: v.width, h: v.height } : v)]);
          return undefined;
        },
        set: (t, k, v) => { t[k] = v; ops.push(['set', k, v]); return true; },
      });
      return c;
    } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx[ns] = {};
  ctx[ns].share = { loadBitmap: loadBitmapImpl, saveLabel: (L) => L('保存到本地', 'Save image'), fillLabel: (L) => L('填入到 X', 'Fill in X') };
  ctx[ns].view = { ICONS: { xLogo: '<svg></svg>' } };
  ctx[ns].copilot = { extractTweetGraphFromJson: () => ({ byId: new Map() }), restrictedPost: () => false };
  ctx[ns].radar = { extractTimelineTweets: (json) => json.__items || [] };
  vm.createContext(ctx);
  for (const f of ['collect', 'recommend', 'art', 'hover', 'view'])
    vm.runInContext(fs.readFileSync(path.join(rootDir, 'src/store/xbti', f + '.js'), 'utf8'), ctx, { filename: f });
  return { ctx, x: ctx[ns].xbti, ops };
}
const bmp = (id, w, h) => ({ __id: id, width: w, height: h, close() {} });
const okBitmap = async (url) => url.includes('scenes') ? bmp('scene', 1585, 990)
  : url.includes('icon128') ? bmp('logo', 128, 128) : bmp('avatar', 400, 400);
const PROFILE = { typeId: 'P07', type: '深夜爆款制造机', typeEn: 'Midnight Hit Maker', name: '顽石 Stone',
  handle: 'lostindream', tags: ['AI 辅助编程', '自媒体运营', 'X 涨粉', '股市复盘', '开源项目'],
  tagsEn: ['AI coding', 'Creator growth', 'X growth', 'Stock reviews', 'Open source'] };
const AVATAR = 'https://pbs.twimg.com/profile_images/1234567890/abc_normal.jpg';

async function fixtureRuns(side) {
  const x = side.x, out = {};
  const now = Date.UTC(2026, 11, 20), day = 86400000;
  const rows = [];
  for (let i = 0; i < 80; i++) rows.push({ id: String(2000 + i), createdAt: now - i * day * 1.1,
    text: '帖子 ' + i + ' AI 编程实践', impressions: (i * 977) % 9000, bookmarks: (i * 131) % 800,
    follows: i % 17, media: i % 4 ? 'text' : 'image', isReply: i % 11 === 0, isRetweet: i % 13 === 0,
    kind: i % 9 ? 'post' : 'article', articleId: i % 9 ? null : 'a' + i,
    mediaItems: [{ type: 'image', url: 'https://pbs.twimg.com/media/M' + i + '.jpg?format=jpg&name=large' },
      { type: 'image', url: 'https://pbs.twimg.com/media/N' + i + '.png' }] });
  rows.push({ id: 'x1', createdAt: now, text: 'bad id', impressions: 99999 });
  rows.push({ id: '3001', createdAt: now + day, text: 'future', impressions: 99999 });
  rows.push({ id: '3002', createdAt: now - 91 * day, text: 'old', impressions: 99999 });
  out.sample = x.sample(rows.map((r) => ({ ...r })), now).map((p) => p.id);
  out.project = x.project(rows.slice(0, 6));
  out.bodyFor = x.bodyFor({ a: [{ rest_id: '42', article: { article_results: { result:
    { content_state: { blocks: [{ text: '第一段' }, { text: '第二段' }] } } } } }] }, '42');
  const prof = { confirmed: true, tags: ['AI 编程', '开源项目', '股市'], tagIds: ['D01', 'D07', 'D17'],
    tagsEn: ['AI coding', 'Open source', 'Stocks'] };
  for (const en of [false, true]) {
    const m = x.matcher(prof, en);
    out['matcher' + en] = [
      m({ text: '聊聊 Claude Code 和开源项目，顺便看看股市' }),
      m({ text: 'open source 与 AI coding 的日常' }),
      m({ text: '今天天气不错', quoted: { text: '比特币和股市' } }),
      m({ text: '无关内容' }),
    ];
  }
  out.avatarSources = [AVATAR, 'https://pbs.twimg.com/profile_images/123/abc_400x400.png?name=small',
    'https://pbs.twimg.com/sticky/default_profile_images/default_profile_normal.png',
    'https://evil.com/profile_images/123/abc_normal.jpg', 'not a url', '']
    .map((u) => x.avatarSources(u));
  out.scene = ['P01', 'P12', 'P13', 'P00', '', null].map((t) => x.scene(t));
  out.titleLabels = [x.title(PROFILE, true), x.title(PROFILE, false),
    x.labels(PROFILE, true), x.labels({ ...PROFILE, tagsEn: ['only'] }, true)];
  out.hover = [false, true].flatMap((en) => [false, true].map((dark) => normBrand(x.hoverCard(PROFILE, en, dark))));
  // ui panel/modal 多状态
  const api = (en, dark) => ({ lang: () => en ? 'en' : 'zh', isDark: () => dark,
    profile: () => ({ name: '顽石 Stone' }), current: () => ({ acct: { displayName: '顽石' } }) });
  const full = { ...PROFILE, confirmed: true, visible: true, verified: true, summary: '简介摘要',
    goal: 'followers,sales', revision: 3, shareCode: 'XBTI-TEST', sparse: false,
    products: [{ name: 'X助手', roles: ['开发者', '维护者'] }] };
  const base = { owner: 'lostindream', profile: full, catalog: ['AI 编程', '开源项目', '股市', '摄影'],
    catalogEn: ['AI coding', 'Open source', 'Stocks', 'Photo'], tags: [...PROFILE.tags], goals: ['followers'],
    query: '', picker: true, prefs: true, notes: '偏好', notice: '', busy: false, email: 'a@b.c', login: false };
  out.ui = [];
  for (const en of [false, true]) for (const dark of [false, true]) {
    out.ui.push(normBrand(x.ui({ ...base, detail: true, screen: '' }, api(en, dark)).panel()));
    out.ui.push(normBrand(x.ui({ ...base, detail: false, screen: '' }, api(en, dark)).panel()));
    for (const screen of ['intro', 'edit', 'share', 'verify', 'progress'])
      out.ui.push(normBrand(x.ui({ ...base, screen, status: '进行中', note: '说明', url: '' }, api(en, dark)).modal()));
  }
  // collect 全链（stub api 同 fixture）
  const acctPosts = rows.slice(0, 30).map((r) => ({ ...r }));
  const progress = [];
  const collectApi = {
    profile: () => ({ handle: 'lostindream', userId: '777', name: '顽石 Stone', avatar: AVATAR,
      bio: 'bio', website: { url: 'https://example.com' }, protected: false }),
    syncPosts: async () => {}, recent: async () => ({ profile: null, tweetsBody: JSON.stringify({ __items: [
      { id: '2001', authorHandle: 'lostindream', authorUserId: '777', text: '更新后的文本', views: 4242,
        mediaItems: [{ type: 'image', url: 'https://pbs.twimg.com/media/UPD.jpg' }] },
      { id: '2002', authorHandle: 'someoneelse', text: '别人的', views: 1 },
      { id: '2003', authorHandle: 'lostindream', isRetweet: true, text: 'RT', views: 1 }] }) }),
    detail: async () => ({ ok: false }), current: () => ({ acct: { userId: '777', posts: acctPosts, displayName: '顽石' } }),
  };
  out.collect = await x.collect(collectApi, 'lostindream', () => true, (cnt) => progress.push(cnt));
  out.collectProgress = progress;
  return out;
}

(async () => {
  const ours = makeSide(ROOT, 'XAM', okBitmap);
  const oursOut = await fixtureRuns(ours);
  if (hasOrig) {
    const orig = makeSide(ORIG, 'XP', okBitmap);
    eq(oursOut, await fixtureRuns(orig), '同 fixture 双跑逐值一致（sample/project/bodyFor/matcher/avatarSources/scene/hover/ui/collect）');
  }
  ok(oursOut.sample.length > 0 && oursOut.sample.length <= 42, 'sample 上限 42');
  eq(oursOut.collect.posts.length, oursOut.collectProgress[0], 'collect progress 计数与产出一致');

  /* draw 绘制 ops 双跑 + 失败态 */
  async function drawOps(rootDir, ns, impl, profile, avatar, en) {
    const side = makeSide(rootDir, ns, impl);
    try {
      const c = await side.x.draw(profile, avatar, en);
      return { ok: true, w: c.width, h: c.height, ops: side.ops.map((o) => o.map((v) => normBrand(v))) };
    } catch (e) { return { ok: false, code: e.code || String(e), ops: side.ops }; }
  }
  const LONG = { typeId: 'P99', type: '一个名字特别特别长的创作者类型啊啊啊', typeEn: 'An Extremely Long Creator Type Name',
    name: '名字也特别长的用户朋友啊', handle: 'verylonghandle15',
    tags: ['这是一个非常非常长的标签文字啊', 'Another extremely long tag label', '短', '第四个标签也挺长的呢', '第五个'],
    tagsEn: ['An extremely long tag label here', 'Second very long label', 'Short', 'Fourth longish', 'Fifth'] };
  for (const [label, prof, av, en] of [['zh', PROFILE, AVATAR, false], ['en', PROFILE, AVATAR, true],
    ['long', LONG, AVATAR, false], ['longen', LONG, AVATAR, true], ['nophoto', PROFILE, 'https://example.com/x.jpg', false]]) {
    const mine = await drawOps(ROOT, 'XAM', okBitmap, prof, av, en);
    ok(mine.ok && mine.w === 1440 && mine.h === 900, 'draw 1440x900 ' + label);
    if (hasOrig) eq(mine, await drawOps(ORIG, 'XP', okBitmap, prof, av, en), 'draw ops 双跑一致 ' + label);
  }
  // 失败态（原版契约：loadBitmap 返回 null）
  const nullScene = async (url) => url.includes('scenes') ? null : okBitmap(url);
  eq((await drawOps(ROOT, 'XAM', nullScene, PROFILE, AVATAR, false)).code, 'art', '场景失败→code art');
  const nullAvatar = async (url) => url.includes('pbs.twimg') ? null : okBitmap(url);
  const noPhoto = await drawOps(ROOT, 'XAM', nullAvatar, PROFILE, AVATAR, false);
  ok(noPhoto.ok && JSON.stringify(noPhoto.ops).includes('"顽"'), '头像全失败→首字母绘制');
  const nullLogo = async (url) => url.includes('icon128') ? null : okBitmap(url);
  ok((await drawOps(ROOT, 'XAM', nullLogo, PROFILE, AVATAR, false)).ok, 'logo 失败→跳过不崩');
  // 咱们适配层契约：loadBitmap 抛错 → 垫片收敛为原版 null 行为
  const throwAvatar = async (url) => { if (url.includes('pbs.twimg')) throw new Error('http_404'); return okBitmap(url); };
  const thrown = await drawOps(ROOT, 'XAM', throwAvatar, PROFILE, AVATAR, false);
  ok(thrown.ok, 'loadBitmap 抛错（头像）→回退首字母不崩（垫片）');
  eq(thrown.ops, noPhoto.ops, '抛错与返回 null 的绘制 ops 完全一致');
  const throwScene = async (url) => { if (url.includes('scenes')) throw new Error('http_404'); return okBitmap(url); };
  eq((await drawOps(ROOT, 'XAM', throwScene, PROFILE, AVATAR, false)).code, 'art', 'loadBitmap 抛错（场景）→code art 而非裸错');
  // 头像回退链：第一源失败须试第二源（抛错契约下同样成立）
  const chain = [];
  const chainImpl = async (url) => { chain.push(url);
    if (url.endsWith('abc.jpg')) throw new Error('http_404'); return okBitmap(url); };
  ok((await drawOps(ROOT, 'XAM', chainImpl, PROFILE, AVATAR, false)).ok, '头像第一源抛错→第二源成功');
  ok(chain.some((u) => u.includes('_400x400')), '头像回退链试到 _400x400 源');

  /* background.request 双跑 */
  async function bgRun(rootDir, ns, keys) {
    const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout, crypto, module: { exports: {} } };
    ctx.globalThis = ctx; ctx[ns] = {};
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(rootDir, 'src/store/xbti/background.js'), 'utf8'), ctx);
    const { request } = ctx.module.exports;
    const store = {}; store[keys.active] = 'LostInDream'; store[keys.settings] = { proEmail: 'a@b.c' };
    store[keys.acct] = { userId: '777' };
    const browser = { runtime: { id: 'ext' }, storage: { local: { get: async (ks) =>
      Object.fromEntries(ks.map((k) => [k, store[k]])) } } };
    const sender = { id: 'ext', frameId: 0, tab: { id: 1, incognito: false }, url: 'https://x.com/home' };
    const calls = [];
    const api = async (p, o) => { calls.push([p, o.method, o.timeoutMs, o.body]);
      return o.body.action === 'permit' ? { ok: true, ticket: 'TKT' } : { ok: true, profile: { handle: 'lostindream' } }; };
    const msg = (input, extra = {}) => ({ owner: 'lostindream', email: 'a@b.c', userId: '777', lang: 'zh', input, ...extra });
    const out = {};
    out.self = await request(msg({ action: 'self' }), sender, browser, api);
    out.generate = await request(msg({ action: 'generate', posts: [{ id: '1' }] }), sender, browser, api);
    out.badAction = await request(msg({ action: 'hack' }), sender, browser, api);
    out.noEmail = await request(msg({ action: 'self' }, { email: '' }), sender, browser, api);
    out.wrongSender = await request(msg({ action: 'self' }), { ...sender, url: 'https://evil.com/' }, browser, api);
    out.ticketInject = await request(msg({ action: 'generate', ticket: 'x' }), sender, browser, api);
    out.calls = calls;
    return out;
  }
  const oursBg = await bgRun(ROOT, 'XAM', { active: 'xam_active_account_v1', settings: 'xam_settings_v1', acct: 'xam_acct:lostindream' });
  if (hasOrig) {
    const origBg = await bgRun(ORIG, 'XP', { active: 'lastHandle', settings: 'settings', acct: 'acct:lostindream' });
    eq(oursBg, origBg, 'background.request 双跑一致（含 permit digest/失败码）');
  }
  eq(oursBg.badAction, { ok: false, code: 'account_changed' }, '非法 action 拒绝');
  eq(oursBg.noEmail, { ok: false, code: 'login_required' }, '无邮箱→login_required');

  /* ---- 4) loading-dance ---- */
  const css = read('src/store/loading-dance/spinner.css');
  const durations = (s) => [...s.matchAll(/animation:\s*([^;]+);/g)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  if (hasOrig) {
    const origCss = readOrig('src/store/loading-dance/spinner.css');
    eq(durations(css).map((d) => d.replace(/xam-/g, 'P-')),
       durations(origCss).map((d) => d.replace(/xguru-/g, 'P-')), '动画时长/缓动逐值一致');
  }
  for (const frag of ['xam-dance-across 3s cubic-bezier(.37,0,.63,1) infinite',
    'xam-dance-depth 3s linear infinite', 'xam-dance-column 375ms steps(9) infinite',
    'xam-dance-row 3s steps(8) infinite', 'xam-page-load 1ms', 'xam-shell-wait 1s step-end',
    'xam-page-reveal 100ms', 'transition: top 160ms ease-out'])
    ok(css.includes(frag), 'spinner 时长锁定 ' + frag);
  // reduced-motion：舞蹈/显形动画只在 no-preference 内；信号动画在媒体外（减动效也要触发 page.js）
  const noPref = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
  ok(noPref.includes('xam-dance-across'), '舞蹈动画在 no-preference 内');
  ok(css.indexOf('@keyframes xam-page-load') > css.indexOf('@media (forced-colors: none)'),
    'xam-page-load keyframes 在 forced-colors 块外');
  ok(!/@media \(prefers-reduced-motion: reduce\)[^}]*xam-page-load/.test(css), '减动效不关信号动画');
  const page = read('src/store/loading-dance/page.js');
  for (const frag of ['SHOW_MS = 140', 'GAP_MS = 100', 'HEADER_WAIT_MS = 1500', 'LAYOUT_TOLERANCE = 4'])
    ok(page.includes(frag), 'page.js 时序常量 ' + frag);
  // 首载时序：document_start + spinner.css/page.js 各自首位（与原版相对顺序一致）
  const manifest = JSON.parse(read('manifest.json'));
  const block = manifest.content_scripts.find((cs) => (cs.js || []).includes('src/store/loading-dance/page.js'));
  eq(block.run_at, 'document_start', 'loading-dance document_start 首载');
  eq(block.js[0], 'src/store/loading-dance/page.js', 'page.js 为首个 content script');
  eq(block.css[0], 'src/store/loading-dance/spinner.css', 'spinner.css 为首个样式');
  eq(manifest.version, '1.9.280', '未升版');

  console.log('align 0.1.30 round2 A (xbti+loading-dance) ok', n, 'assertions');
})().catch((e) => { console.error(e); process.exit(1); });
