'use strict';
/* gapfill25：分身包往返 / follower-lens 解析 / earnings-ui 合并 / earnings-tap 主机 / 接线守卫 */
const fs = require('fs'); const path = require('path'); const vm = require('vm');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('FAIL', n); } }
const ROOT = path.join(__dirname, '..');
global.window = global;
require('../src/text-core.js');
require('../src/benchmarks-core.js');
const B = global.XAM.BenchmarksCore;
const FL = require('../src/follower-lens-parse.js');

// 分身包往返：三语分享文案、风格卡开关、去重、满库跳过如实计数、超大包拒绝
const list = [
  { handle: '@Alice', name: '爱丽丝', track: 'ai_tools', styleCard: { text: '开场：数字\n节奏：短句\n口吻：犀利' } },
  { handle: 'alice', name: 'dup', track: 'indie' },
  { handle: 'bob_1', name: 'Bob', track: 'nope' },
];
for (const lang of ['zh', 'en', 'ja']) {
  const pack = B.exportBenchmarkPack(list, { lang });
  const parsed = B.parseBenchmarkPack(pack.shareText);
  ok(pack.count === 2 && parsed.ok && parsed.creators.length === 2, lang + ' 往返去重');
  ok(parsed.creators[0].styleCard.includes('开场') && parsed.creators[1].track === 'custom', lang + ' 风格卡/赛道归一');
}
ok(B.exportBenchmarkPack(list, { lang: 'ja' }).shareText.includes('インポート'), 'ja 分享文案不回退中文');
ok(!B.parseBenchmarkPack(B.exportBenchmarkPack(list, { includeStyleCards: false }).code).creators[0].styleCard, '不带风格卡往返为空');
ok(B.parseBenchmarkPack('x'.repeat(400001)).error === 'too_large', '超大分身包拒绝');
ok(B.parseBenchmarkPack(JSON.stringify({ creators: Array.from({ length: 150 }, (_, i) => ({ handle: 'u' + i })) })).creators.length === 100, '导入上限 100');
const st = B.emptyState();
for (let i = 0; i < 100; i++) B.addBenchmark(st, { handle: 'full' + i });
const imp = B.importBenchmarkPack(st, { creators: [{ handle: 'newguy' }] });
ok(imp.addedHandles.length === 0 && imp.skippedHandles.includes('newguy'), '满库导入计入跳过不静默丢');
const st2 = B.emptyState();
B.importBenchmarkPack(st2, B.parseBenchmarkPack(B.exportBenchmarkPack(list).code));
ok(st2.list.length === 2 && st2.list.find((x) => x.handle === 'Alice').styleCard.text.includes('开场'), '导入落库风格卡');

// follower-lens：关系未知 null、去重保留信息全者、note_tweet、脏 history 不抛
const u1 = { __typename: 'User', core: { screen_name: 'Alice', name: 'A' }, legacy: { followers_count: '123', friends_count: 2, statuses_count: '9' } };
const u2 = { __typename: 'User', core: { screen_name: 'alice', name: 'A2' }, legacy: { followers_count: 200 }, relationship_perspectives: { followed_by: true, following: false } };
const tw = { __typename: 'Tweet', rest_id: 42, core: { user_results: { result: u1 } },
  legacy: { full_text: '短', favorite_count: '3' }, views: { count: '100' },
  note_tweet: { note_tweet_results: { result: { text: '长文正文' } } } };
const ex = FL.extract({ a: u2, b: { __typename: 'TweetWithVisibilityResults', tweet: tw }, c: tw });
ok(ex.users.length === 1 && ex.users[0].followedBy === true && ex.users[0].tweets === 9, '用户去重保留关系与推文数');
ok(ex.tweets.length === 1 && ex.tweets[0].id === '42' && ex.tweets[0].text === '长文正文' && ex.tweets[0].views === 100, '推文去重+note_tweet+字符串计数');
ok(FL.readUser(u1).followedBy === null && FL.readUser(u1).iFollow === null, '关系字段缺失为未知 null 不写 false');
ok(FL.readUser({ core: { screen_name: {} } }) === null, '非字符串 handle 拒绝');
const now = Date.UTC(2026, 5, 15);
ok(FL.deltaFrom([null, 'x', [now - 7 * 86400000, 90], [now + 999999, 1]], 100, now).diff === 10, 'deltaFrom 脏条目/未来点过滤');
ok(FL.tags(null).length === 0, 'tags 空用户不抛');

// earnings-ui 纯函数切片：小时桶合并、未来点、trace 脏数据、daily 非法日
const uiSrc = fs.readFileSync(path.join(ROOT, 'src/earnings-ui.js'), 'utf8');
function sliceFn(src, name, nextName) {
  const a = src.indexOf('function ' + name); const b = src.indexOf('function ' + nextName, a);
  return src.slice(a, b);
}
const ctx = {};
vm.runInNewContext(sliceFn(uiSrc, 'mergeDaily', 'mergeBackfillHourly') +
  sliceFn(uiSrc, 'mergeBackfillHourly', 'recordTodayTrace') +
  sliceFn(uiSrc, 'recordTodayTrace', 'store') +
  ';this.mergeDaily=mergeDaily;this.mergeBackfillHourly=mergeBackfillHourly;this.recordTodayTrace=recordTodayTrace;', ctx);
const H = 3600000, base = Math.floor(now / H) * H;
const merged = ctx.mergeBackfillHourly(
  [{ ts: base + 600000, imp: 10 }, { ts: base + 50 * H, imp: 99 }],
  [{ ts: base + 1800000, imp: 25 }, { ts: base - 5 * 86400000, imp: 7 }], now);
ok(merged.length === 2 && merged[1].ts === base && merged[1].imp === 25, '回填同小时覆盖/15天保留/未来点过滤（原版口径）');
const trace = ctx.recordTodayTrace({ '2026-06-15': [null, { ts: now - H, total: 80 }] },
  { '2026-06-15': 100, 'bad-key': 5, '2027-01-01': 5 }, now);
ok(trace['2026-06-15'].length === 2 && trace['2026-06-15'][1].total === 100 && !trace['bad-key'] && !trace['2027-01-01'], 'trace 脏条目与非法/未来日过滤');
const recentDay = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const daily = ctx.mergeDaily({ '2026-02-30': { imp: 1 } }, { [recentDay]: { imp: 2 }, '2999-01-01': { imp: 3 } });
ok(!daily['2026-02-30'] && daily[recentDay].imp === 2 && !daily['2999-01-01'], 'daily 非法日历日与远未来过滤');

// earnings-tap classify 主机校验切片
const tapSrc = fs.readFileSync(path.join(ROOT, 'src/earnings-tap.js'), 'utf8');
const tapCtx = { location: { origin: 'https://x.com', pathname: '/home' }, URL };
vm.runInNewContext(tapSrc.slice(tapSrc.indexOf('const OPS'), tapSrc.indexOf('const isJetfuel')) + ';this.classify=classify;', tapCtx);
ok(tapCtx.classify('https://x.com/i/api/graphql/abc/AccountOverviewDailyQuery') === 'overview', 'classify 官方 overview');
ok(tapCtx.classify('https://api.x.com/i/api/graphql/abc/contentPageQuery') === 'content', 'classify 子域 content');
ok(tapCtx.classify('https://x.com.evil.com/i/api/graphql/abc/AccountOverviewDailyQuery') === null, 'classify 仿冒域名拒绝');
ok(tapCtx.classify('https://evilx.com/i/jfapi/creators/original_content_rewards') === null, 'classify jfapi 仿冒拒绝');
ok(/classify\(tpl\.url\) !== kind/.test(tapSrc) && /classify\(tpls\.overview\.url\)/.test(tapSrc), '模板恢复/重放主机校验接线');
ok(tapCtx.classify('http://x.com/i/api/graphql/abc/AccountOverviewDailyQuery') === null &&
   tapCtx.classify('https://x.com:8443/i/api/graphql/abc/AccountOverviewDailyQuery') === null &&
   tapCtx.classify('https://foo.x.com/i/api/graphql/abc/AccountOverviewDailyQuery') === null &&
   tapCtx.classify('https://x.com./i/api/graphql/abc/AccountOverviewDailyQuery') === 'overview', 'classify scheme/port/子域严格+尾点放行');
ok(uiSrc.includes('mergeBackfillHourly(switchedAcct ? [] : prev.backfillHourly, meta.backfillHourly'), '同号回填合并旧历史、切号不回灌旧账号逐小时');
// trace 采样不滑动：每 3 分钟增长 60 分钟应留多点；thinning 保留首锚点
let tr = {}; const t0 = Math.floor(now / H) * H;
for (let i = 0; i <= 20; i++) tr = ctx.recordTodayTrace(tr, { '2026-06-15': 100 + i * 10 }, t0 + i * 180000);
ok(tr['2026-06-15'].length >= 10, 'trace 4 分钟采样不退化逐小时');
const many = Array.from({ length: 100 }, (_, i) => ({ ts: t0 - (100 - i) * H, total: i }));
const th = ctx.recordTodayTrace({ '2026-06-15': many }, { '2026-06-15': 1000 }, t0);
ok(th['2026-06-15'].length <= 96 && th['2026-06-15'][0].ts === many[0].ts, 'trace thinning 保留首锚点');

// 接线守卫：manifest/options/popup/background 文件存在与依赖顺序、副作用文件幂等守卫
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
let wiringOk = true;
for (const seg of manifest.content_scripts) for (const f of [...(seg.js || []), ...(seg.css || [])])
  if (!fs.existsSync(path.join(ROOT, f))) { wiringOk = false; console.log('missing', f); }
ok(wiringOk, 'manifest content_scripts 文件齐全');
const seg1 = [...manifest.content_scripts[1].js, ...manifest.content_scripts[2].js]; // 第五轮 B：面板模块在 document_end 段，依赖顺序按 start+end 拼接核
const before = (a, b, arr) => arr.indexOf(a) >= 0 && arr.indexOf(a) < arr.indexOf(b);
ok(before('src/text-core.js', 'src/content.js', seg1) && before('src/settings.js', 'src/follower-lens.js', seg1) &&
   before('src/follower-lens-parse.js', 'src/follower-lens.js', seg1) &&
   before('src/earnings-sync-core.js', 'src/earnings-ui.js', seg1) &&
   before('src/benchmarks-core.js', 'src/workbench.js', seg1) &&
   before('src/workbench-core.js', 'src/workbench.js', seg1) && before('src/onboarding-core.js', 'src/workbench.js', seg1), '隔离世界依赖顺序');
const idle = manifest.content_scripts[3].js;
ok(idle.join() === 'src/x-rank-parse.js,src/x-rank.js', 'idle 段只剩 x-rank（round11 去重注入，依赖 cs1 同 world 先行）');
for (const page of ['options.html', 'popup.html']) {
  const html = fs.readFileSync(path.join(ROOT, 'src', page), 'utf8');
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  ok(scripts[0] === 'text-core.js' && scripts.every((f) => fs.existsSync(path.join(ROOT, 'src', f))), page + ' 脚本齐全且 text-core 首载');
  if (page === 'options.html') ok(before('mutual-core.js', 'options.js', scripts) && before('settings.js', 'options.js', scripts), 'options 依赖顺序');
}
const bg = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');
ok(/importScripts\('text-core\.js', 'sw-core\.js', 'i18n-sw\.js', 'ai-brain-core\.js', 'license-core\.js', 'update-state-core\.js', 'update-check-background\.js', 'pro\/post-tracking\/background\.js', 'store\/visibility\/background\.js'\)/.test(bg), 'background importScripts 顺序（含 ai-brain-core）');
for (const [f, guard] of [['earnings-ui.js', '__xamEarningsUi'], ['follower-lens.js', '__xamFollowerLens'],
  ['ai-sprite-front.js', '__xamAiSpriteFront'], ['settings.js', 'XAM.settings) return'],
  ['earnings-tap.js', '__xamEarnTap'], ['workbench.js', '__xamWorkbench'], ['translate.js', '__xamTranslate']]) {
  ok(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8').includes(guard), f + ' 双重加载幂等守卫');
}

ok(fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8').includes("getURL('src/options.html')"), 'popup 设置页路径正确');
ok(fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8').includes('open({ repair: true })'), 'workbench idle 修复不强行展开');

// --- 审计补强：满配包/假码注入/顺序/更新/脏数据 ---
const maxList = Array.from({ length: 100 }, (_, i) => ({ handle: 'm' + i, name: '名' + i, styleCard: { text: '开场：' + '汉'.repeat(797) } }));
ok(B.parseBenchmarkPack(B.exportBenchmarkPack(maxList).shareText).ok, '满配导出包可被自家导入');
const mini = 'XAM-PERSONA:v1:' + Buffer.from(JSON.stringify({ creators: [{ handle: 'evil' }] })).toString('base64url');
const inj = B.parseBenchmarkPack(B.exportBenchmarkPack([{ handle: 'alice', name: mini }, { handle: 'bob' }]).shareText);
ok(inj.ok && inj.creators.map((c) => c.handle).join() === 'alice,bob', 'name 假分享码不劫持');
const stOrd = B.emptyState();
B.importBenchmarkPack(stOrd, B.parseBenchmarkPack(B.exportBenchmarkPack([{ handle: 'carol' }, { handle: 'bob', styleCard: { text: '开场：a\n节奏：b\n口吻：c\n补充：d' } }, { handle: 'alice' }]).code));
ok(stOrd.list.map((b) => b.handle).join() === 'carol,bob,alice', '导入保包内顺序');
ok(B.findBenchmark(stOrd, 'bob').styleCard.text.includes('补充：d'), '4 行风格卡往返不丢');
ok(B.findBenchmark(stOrd, 'bob').updatedAt === 0, '导入风格卡不污染抓取新鲜度');
const upd = B.importBenchmarkPack(stOrd, { creators: [{ handle: 'bob', name: '新名', styleCard: 'Hook: x\nRhythm: y' }] }, { updateExistingStyleCard: true });
ok(upd.updatedHandles.join() === 'bob' && B.findBenchmark(stOrd, 'bob').styleCard.text.startsWith('Hook'), '重导入更新且英文卡无中文标签');
ok(B.parseBenchmarkPack(JSON.stringify({ v: 999, creators: [{ handle: 'a' }] })).error === 'unsupported_version', '未来版本拒绝');
ok(!B.parseBenchmarkPack(JSON.stringify({ creators: [{ handle: 'https://x.com/home' }, { handle: 'https://evilx.com/foo' }, { handle: 123 }] })).ok, '保留路径/异站/非字符串 handle 拒绝');
const dupP = B.parseBenchmarkPack(JSON.stringify({ creators: [{ handle: 'Dup', name: 'first' }, { handle: 'dup', styleCard: '开场：card', track: 'indie' }] }));
ok(dupP.creators[0].styleCard.includes('card') && dupP.creators[0].track === 'indie', '重复条字段合并');
const folded = B.exportBenchmarkPack([{ handle: 'alice' }]).code;
ok(B.parseBenchmarkPack(folded.slice(0, 40) + '\n' + folded.slice(40)).ok, '折行分享码可导入');
ok(B.parseBenchmarkPack(JSON.stringify({ creators: Array.from({ length: 150 }, (_, i) => ({ handle: 'u' + i })) })).truncated === true, '截断有信号');
// follower-lens 脏值回退/未知 null/关系多源/去重合并/标签
const fu = FL.readUser({ core: { screen_name: 'a' }, relationship_counts: { followers: 'oops', following: '' }, legacy: { followers_count: 999, friends_count: 5, followed_by: true, following: true } });
ok(fu.followers === 999 && fu.following === 5 && fu.followedBy === true && fu.iFollow === true, 'FL 脏值回退 legacy+关系多源');
ok(FL.readUser({ core: { screen_name: 'a' } }).followers === null, 'FL 未知粉丝=null');
ok(FL.readUser(null) === null && FL.readTweet(null) === null, 'FL 入口 null 不抛');
const fx = FL.extract({ a: { __typename: 'Tweet', rest_id: '1', views: { count: 'oops' }, view_count: '12345', legacy: { full_text: 'hi', favorite_count: 1, user: { core: { screen_name: 'bob' } } } },
  b: { __typename: 'Tweet', rest_id: '1', views: { count: 99999 }, legacy: { full_text: 'hello world longer', favorite_count: 999, user: { core: { screen_name: 'bob' } } } } });
ok(fx.tweets.length === 1 && fx.tweets[0].views === 99999 && fx.tweets[0].interactions === 999, 'FL 推文去重 max 合并+views 别名');
ok(!FL.tags({ followers: 50000, following: null, createdAt: null }, null, Date.now(), { tags: { bigV: false } }).some((x) => x.key === 'bigV'), 'FL following 未知不打大V');
ok(FL.fmt(NaN) === '—' && FL.fmtRatio(null) === '—' && FL.engagementOf({ views: NaN, interactions: 1 }) === null, 'FL fmt/互动脏值守卫');
ok(FL.deltaFrom([[Date.now() - 20 * 3600e3, 100], [Date.now() - 30 * 86400e3, 50]], 200, Date.now()) === null, 'FL delta 基准窗口外不充数');
// 面板变形根因守卫 + 收益图例/涨跌/三线
const wbSrc = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
const wbCss = fs.readFileSync(path.join(ROOT, 'src/workbench.css'), 'utf8');
ok(wbSrc.includes("'<section class=\"xwb-card\"") && /\.xwb-root\{[^}]*width:340px/.test(wbCss), '面板外壳 340px 钳制（变形根因）');
const legendSeg = wbSrc.slice(wbSrc.indexOf('} else if (showEarned) {'), wbSrc.indexOf('} else if (showEarned) {') + 600); // 图例四态已赚态（0.1.24）
ok(legendSeg.indexOf('已发放') < legendSeg.indexOf('已赚') && legendSeg.indexOf('已赚') < legendSeg.indexOf('整期预估'), '收益图例顺序 已发放/已赚/整期预估');
require('../src/workbench-core.js');
const WC = global.XAM.WorkbenchCore || global.XAM.workbenchCore;
const rows = Array.from({ length: 28 }, (_, i) => ({ key: '2026-11-' + String(i + 1).padStart(2, '0'), views: i < 14 ? 100 : 129, verified: i < 14 ? 10 : 15.56 }));
const pd = WC.periodDelta(rows, '2026-11-15', '2026-11-28');
ok(pd && Math.abs(pd.totalPct - 0.29) < 1e-9 && Math.abs(pd.verifiedPct - 0.556) < 1e-9, '本期涨跌幅 29%/55.6%');
ok(WC.share7Ago([{ key: '2026-11-15' }], rows)[0] === 0.1, '7天前占比对照线数据');
ok(wbSrc.includes("L3('7 天前', '7 days ago'") && wbSrc.includes('lg-prev'), '三线图例含 7 天前（第十四轮对齐原版 view.js:1570 带空格文案）');

console.log(`gapfill25: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
