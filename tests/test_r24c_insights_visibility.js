'use strict';
/* 第二十四轮 C 路：作者洞察 + 限流检测专项回归。
 * 样本不足/畸形不编数、切账号不串、收起落盘竞态、Pro 门控不绕过、
 * 检测状态机竞态去重/冷却、搜索建议/收录解析边界。 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const DAY = 86400000;
const now = Date.UTC(2026, 11, 24, 12, 0, 0);

/* ================= 作者洞察：畸形样本 ================= */
const tz = require('../src/earnings-tz.js');
globalThis.XAM = { tz: { postingCell: tz.postingCell, current: () => 'Asia/Shanghai' } };
const M = require('../src/author-profile-insights.js');
const post = (id, ago, views, extra) => Object.assign({
  id: String(id), authorHandle: 'Alice', createdAt: now - ago * DAY,
  views, likes: 10, replies: 2, text: 'post ' + id,
}, extra || {});

{
  // 畸形指标：负数/Infinity/字符串不进平均/中位数/互动率，不产 NaN
  const r = M.withPerformance({ posts: [
    post(1, 3, 100), post(2, 2, -500, { likes: 10000 }),
    post(3, 1, Infinity), post(4, 1, '300', { likes: '5' }),
    post(5, 1, NaN, { likes: Infinity, replies: -3 }),
  ] }, 'alice', undefined, now);
  const p = r.performance;
  ok(p.views.join(',') === '100,0,0,0,0', '畸形 views 按无数据 0: ' + p.views);
  ok(p.average === 100 && p.median === 100, '平均/中位数只算真曝光');
  ok(p.engagement === 12, '互动率只算有曝光帖真指标: ' + p.engagement);
  ok(Number.isFinite(p.average) && Number.isFinite(p.median), '三指标不产 NaN/Infinity');
  ok(p.postIds.join(',') === '1,2,3,4,5', 'performance 带 postIds 对齐');
}
{
  // 样本不足：全无曝光 → 平均/中位数/互动率 null（显 –），不编 0%
  const p = M.withPerformance({ posts: [post(1, 1, 0), post(2, 2, 0)] }, 'alice', undefined, now).performance;
  ok(p.average === null && p.median === null && p.engagement === null, '无曝光三指标 null 不编数');
  ok(M.withPerformance({ posts: [] }, 'alice', undefined, now).performance === null, '空样本 performance null');
  ok(M.withPerformance({ posts: [post(1, 40, 999)] }, 'alice', undefined, now).performance === null,
    '30 天外样本不冒充近30天');
  const one = M.withPerformance({ posts: [post(1, 1, 50)] }, 'alice', undefined, now).performance;
  ok(one.count === 1 && one.average === 50 && one.median === 50, '单样本真算');
}
{
  // originals 畸形不崩：authorHandle 非字符串、items 非数组、秒级时间戳、未来帖
  ok(M.originals([post(1, 1, 1, { authorHandle: 123 })], 'alice', now).length === 0,
    'authorHandle 畸形不崩且不入');
  ok(M.originals({ a: 1 }, 'alice', now).length === 0, 'items 非数组回空');
  ok(M.originals('alice', 'alice', now).length === 0, 'items 字符串回空');
  ok(M.originals([post(1, 1, 1, { createdAt: Math.floor(now / 1000) })], 'alice', now).length === 0,
    '秒级 createdAt 不冒充毫秒（1970 帖）');
  ok(M.originals([post(1, 1, 1, { createdAt: 'x' }), post(2, 1, 1, { id: 2 })], 'alice', now).length === 0,
    'createdAt/id 畸形不入');
  ok(M.originals([post(1, 1, 1)], 'ALICE', now).length === 1, 'handle 大小写归一');
  ok(M.originals([post(1, 1, 1, { authorHandle: 'bob' })], 'alice', now).length === 0,
    '他人帖不串入作者样本');
}
{
  // candidates 非字符串文本不拼 [object Object] 进 AI prompt
  const c = M.candidates([post(1, 1, 1, { text: { x: 1 }, articleTitle: 123 })], 'alice', now);
  ok(c.length === 0, 'candidates 畸形文本不入候选');
  const prompt = M.buildRelatedPrompt({ handle: 'alice', lang: 'zh',
    posts: [{ id: '1', text: 'hi' }], ownPosts: [null, { text: 5 }, { text: '我的帖' }], ownBio: 42 });
  ok(!prompt.includes('[object Object]'), 'related prompt 不拼畸形对象');
}
{
  // lists 热门畸形曝光不排前，match 畸形权重不崩
  const l = M.lists([post(1, 1, Infinity), post(2, 2, 100), post(3, 1, '9999')], 'alice',
    () => ({ weight: NaN }), now);
  ok(l.hot.map(p => p.id).join(',') === '2', '热门只认真曝光: ' + l.hot.map(p => p.id));
  ok(l.related.length === 0, 'match NaN 权重不入相关');
  const l2 = M.lists([post(1, 1, 10)], 'alice', () => { throw new Error('x'); }, now);
  ok(l2.related.length === 0, 'match 抛错不崩');
}
{
  // Pro 时段：非法时区整段降级，三指标照常；免费永不产 hours/types
  const items = [post(1, 2, 100), post(2, 1, 300, { isArticle: true })];
  const bad = M.withPerformance({ posts: items }, 'alice', 'Mars/Olympus', now).performance;
  ok(bad.average === 200 && !bad.hours && !bad.types, '非法时区 Pro 段降级不崩');
  const free = M.withPerformance({ posts: items }, 'alice', undefined, now).performance;
  ok(!free.hours && !free.types && !free.slots, '免费不算时段/分布（Pro 门）');
  const pro = M.withPerformance({ posts: items }, 'alice', 'Asia/Shanghai', now).performance;
  ok(pro.hours.length === 24 && pro.types.join(',') === '1,1,0', 'Pro 时段/分布真算');
}
{
  // performancePosts 按 postIds 对齐：同曝光帖增删不串位
  const items = [post(1, 3, 100), post(2, 2, 100), post(3, 1, 100)];
  const r = M.withPerformance({ posts: items }, 'alice', 'Asia/Shanghai', now);
  const shifted = { posts: [post(9, 0, 100), ...items], performance: r.performance };
  const samples = M.performancePosts(shifted, 'alice');
  ok(samples.map(p => p.id).join(',') === '1,2,3', 'postIds 对齐不串位: ' + samples.map(p => p.id));
  const gone = { posts: items.slice(1), performance: r.performance };
  ok(M.performancePosts(gone, 'alice').length === 0, '样本缺失回空不拿别的帖顶');
}
{
  // parseRelated 白名单：候选外 id（回复/他人/旧帖由调用方过滤）不入
  const cand = [post(1, 1, 1), post(2, 1, 1)];
  const rows = M.parseRelated('[{"id":"2","reason":"契合"},{"id":"99","reason":"假"},' +
    '{"id":1,"reason":123},{"id":"2","reason":"重复"}]', cand);
  ok(rows.length === 2 && rows[0].id === '2' && rows[1].reason === '', 'parseRelated 白名单+去重+畸形 reason');
  ok(M.parseRelated('[{"id":"1"}]', 'nope') === null, 'parseRelated posts 畸形回 null');
  const src = read('src/author-profile-insights.js');
  ok(src.includes('parseRelated(res.text, candPosts)'), 'related 白名单只认候选集不认全量 items');
  ok(src.includes('factText(ownBio, 300), basis'), 'related 缓存键含本人样本指纹（切账号不串）');
  ok(src.includes('result?.posts!==postsAtStart'), 'related AI 返回时样本已换丢弃旧排序');
  ok(src.includes("data?.posts!==rankedPosts"), 'update 换样本清旧 ranked');
  ok(src.includes('seq === collapseSeq'), '收起旧读不覆盖新落盘');
  ok(src.includes('.catch(() => write())'), '收起落盘失败重试一次');
  ok(src.includes('host?.membership?.active?.() === true'), 'Pro 判定只认严格 true');
  ok(src.includes('href="${esc(url(p))}"'), '帖子行链接转义');
}

/* ================= 搜索建议/收录解析边界 ================= */
global.window = globalThis;
require('../src/bridge-core.js');
const BC = globalThis.XAM.BridgeCore;
{
  ok(BC.judgeTypeahead({ users: [{ screen_name: '' }] }, '').status === 'unknown',
    'typeahead 空 handle 不误命中');
  ok(BC.judgeTypeahead({ users: [], errors: [{ code: 88 }] }, 'alice').status === 'unknown',
    'typeahead 带 errors 未命中不下 missing');
  ok(BC.judgeTypeahead({ users: [{ screen_name: 'ALICE' }], errors: [{ code: 1 }] }, 'alice').status === 'ok',
    'typeahead 真命中不受 errors 影响');
  ok(BC.judgeTypeahead({ users: [null, {}, { screen_name: 5 }] }, 'alice').status === 'warn',
    'typeahead 畸形条目跳过后仍 warn');
  ok(BC.judgeTypeahead({ users: 'alice' }, 'alice').code === 'unparseable',
    'typeahead 结构畸形标 unparseable');
}
{
  const tl = (ids) => ({ instructions: [{ addEntries: {
    entries: ids.map(id => ({ entryId: 'sq-I-t-' + id,
      content: { item: { content: { tweet: { id: String(id) } } } } })) } }] });
  const go = (tweets, users) => ({ globalObjects: { tweets, users } });
  const users = { 1: { screen_name: 'alice' }, 2: { screen_name: 'bob' } };
  // 被引用嵌入帖：globalObjects 有本人帖，但 timeline 结果只有他人帖
  let j = BC.judgeSearchAdaptive({ ...go(
    { 10: { user_id_str: '1' }, 11: { user_id_str: '2' } }, users), timeline: tl([11]) }, 'alice');
  ok(j.status === 'unknown' && j.code === 'not_confirmed', 'adaptive 嵌入引用帖不冒充收录');
  j = BC.judgeSearchAdaptive({ ...go({ 10: { user_id_str: '1' } }, users), timeline: tl([10]) }, 'alice');
  ok(j.status === 'ok' && j.tweetId === '10', 'adaptive 结果条目本人原创 ok 带 tweetId');
  j = BC.judgeSearchAdaptive({ ...go(
    { 10: { user_id_str: '1', in_reply_to_status_id_str: '99' } }, users), timeline: tl([10]) }, 'alice');
  ok(j.status === 'unknown', 'adaptive 回复不算原创收录');
  j = BC.judgeSearchAdaptive({ ...go(
    { 10: { user_id_str: '1', retweeted_status_id_str: '99' } }, users), timeline: tl([10]) }, 'alice');
  ok(j.status === 'unknown', 'adaptive 转推不算原创收录');
  j = BC.judgeSearchAdaptive({ ...go(
    { 10: { user_id_str: '1', full_text: 'RT @bob hi' } }, users), timeline: tl([10]) }, 'alice');
  ok(j.status === 'unknown', 'adaptive RT 文本不算原创收录');
  j = BC.judgeSearchAdaptive(go({ 10: { user_id_str: '1' } }, users), 'alice');
  ok(j.status === 'unknown' && j.code === 'unparseable', 'adaptive 无 timeline 不拿 globalObjects 编数');
  j = BC.judgeSearchAdaptive({ ...go({ 10: { user_id_str: '1' } }, users),
    timeline: { instructions: [] } }, 'alice');
  ok(j.status === 'unknown' && j.code === 'unparseable', 'adaptive 条目抽不出标 unparseable');
  j = BC.judgeSearchAdaptive({ globalObjects: { tweets: {}, users: {} },
    timeline: { instructions: [] } }, 'alice');
  ok(j.status === 'unknown' && j.code === 'empty', 'adaptive 真空结果标 empty');
  j = BC.judgeSearchAdaptive({ globalObjects: { tweets: [], users: [] }, timeline: tl([]) }, 'alice');
  ok(j.status === 'unknown' && j.code === 'unparseable', 'adaptive 数组冒充对象拒');
  ok(BC.judgeSearchAdaptive({ ...go({ 10: { user_id_str: '1' } }, users), timeline: tl([10]) }, '').status === 'unknown',
    'adaptive 空 handle 不判定');
}

/* ================= 限流 background ================= */
const bg = require('../src/store/visibility/background.js');
function fakeBrowser(seed) {
  const store = Object.assign({}, seed);
  return { runtime: { id: 'ext1' }, _store: store,
    storage: { local: {
      get: async (ks) => { const o = {}; for (const k of ks) if (k in store) o[k] = store[k]; return o; },
      set: async (obj) => { Object.assign(store, obj); },
    } } };
}
const sender = { id: 'ext1', tab: { id: 1, incognito: false }, frameId: 0, url: 'https://x.com/home' };
const msg = (input, owner = 'alice') => ({ type: 'xam:visibility', owner, email: '', lang: 'zh', input });
const found = { people: 'found', post: 'found', reply: 'unknown', ranking: 'unknown' };

(async () => {
  // 枚举白名单：伪造 clear / 越界结论整单拒
  let b = fakeBrowser({});
  ok((await bg.request(msg({ action: 'check',
    checks: { people: 'found', post: 'found', reply: 'found', ranking: 'found' } }), sender, b)).code === 'invalid',
    'check reply/ranking found 伪造 clear 拒');
  ok((await bg.request(msg({ action: 'check',
    checks: { ...found, post: 'missing' } }), sender, b)).code === 'invalid',
    'check post missing（本地判不了）拒');
  ok((await bg.request(msg({ action: 'check',
    checks: { ...found, people: 'latest_only' } }), sender, b)).code === 'invalid',
    'check people latest_only 拒');
  ok((await bg.request(msg({ action: 'check', checks: found, automatic: 'yes' }), sender, b)).ok === true,
    'check automatic 非布尔按手动落盘');
  let d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.history[0].automatic === false && d.report.state === 'partial', '手动行 automatic 严格布尔');

  // Pro 过期：due 停跑、automatic 拒、手动照常、设置保留
  b = fakeBrowser({ xam_visibility_v1: {
    settings: { handle: 'alice', time: '00:00', zone: 'UTC', plugin: true, changes: false,
      since: Date.now() - 7 * DAY }, history: [], lastNotice: 0 } });
  d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.tier === 'free' && d.due === false && d.nextCheck === null && d.settings.handle === 'alice',
    'Pro 过期 due 停跑设置保留');
  ok((await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, b)).code === 'pro_required',
    'Pro 过期 automatic 落盘拒（不绕门）');
  d = await bg.request(msg({ action: 'check', checks: found }), sender, b);
  ok(d.ok && d.history.length === 1, 'Pro 过期手动检测照常');
  // 免费无设置 automatic 拒
  b = fakeBrowser({});
  ok((await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, b)).code === 'pro_required',
    '免费 automatic 拒');

  // 自动去重：同周期第二标签页 automatic 不重复落行；手动查过也算本周期
  const bp = fakeBrowser({ xam_settings_v1: { proActive: true } });
  await bg.request(msg({ action: 'settings', enabled: true, time: '00:00', zone: 'UTC', plugin: true }), sender, bp);
  await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, bp);
  d = await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, bp);
  ok(d.ok && d.history.length === 1 && d.due === false, 'automatic 同周期去重不重复落行');
  const bp2 = fakeBrowser({ xam_settings_v1: { proActive: true } });
  await bg.request(msg({ action: 'settings', enabled: true, time: '00:00', zone: 'UTC', plugin: true }), sender, bp2);
  await bg.request(msg({ action: 'check', checks: found }), sender, bp2); // 手动先查
  d = await bg.request(msg({ action: 'status' }), sender, bp2);
  ok(d.due === false, '手动查过本周期不再自动重复跑');

  // 畸形落盘清洗：未来行/伪造结论/畸形设置不回面板
  b = fakeBrowser({ xam_visibility_v1: {
    settings: { handle: 'alice', time: { x: 1 }, zone: 'Mars/Olympus', plugin: 'yes', since: 'soon' },
    history: [
      { handle: 'alice', at: Date.now() + 365 * DAY, checks: found, state: 'clear', attention: 0, automatic: true },
      { handle: 'alice', at: Date.now() - 1000,
        checks: { people: 'found', post: 'found', reply: 'found', ranking: 'found' },
        state: 'clear', attention: 0, post: '123' },
      { handle: 'alice', at: Date.now() - 2000, checks: 'bogus', state: 'weird', attention: 'x' },
      { handle: 123, at: Date.now() - 3000, checks: found, state: 'clear', attention: 0 },
    ], lastNotice: 'x' } });
  d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.settings === null, '畸形设置清洗为 null 不编排期');
  ok(d.history.length === 1 && d.history[0].state === 'partial' &&
     d.history[0].checks.reply === 'unknown', '未来/畸形行丢弃，伪造 clear 降 partial');
  ok(d.due === false, '畸形设置不触发 due');

  // 跨账号配额：bob 120 行不挤掉 alice 历史
  const hist = [];
  for (let i = 0; i < 120; i++) hist.push({ handle: 'bob', at: Date.now() - i * 1000,
    checks: found, state: 'partial', attention: 0 });
  hist.push({ handle: 'alice', at: Date.now() - 200000, checks: found, state: 'partial', attention: 0 });
  b = fakeBrowser({ xam_visibility_v1: { settings: null, history: hist, lastNotice: 0 } });
  d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.history.length === 1 && d.history[0].handle === 'alice', '跨账号历史互不挤占/不串');

  // dueInfo 边界：畸形设置、手动满足、DST 不存在/重复时刻
  const set = { handle: 'alice', time: '09:00', zone: 'Asia/Shanghai', since: 0 };
  ok(bg.dueInfo({ ...set, time: '25:00' }, [], 'alice', now).due === false, 'due 畸形时间不编午夜');
  ok(bg.dueInfo({ ...set, zone: 'Mars/Olympus' }, [], 'alice', now).nextCheck === null,
    'due 畸形时区不编 UTC');
  ok(bg.dueInfo(set, [{ handle: 'alice', automatic: false,
    at: Date.parse('2026-12-24T01:05:00Z') }], 'alice',
    Date.parse('2026-12-24T02:00:00Z')).due === false, 'due 手动今日已查不重复');
  ok(bg.dueInfo(set, [{ handle: 'bob', automatic: true,
    at: Date.parse('2026-12-24T01:05:00Z') }], 'alice',
    Date.parse('2026-12-24T02:00:00Z')).due === true, 'due 他人行不满足本人周期');
  const dstGap = bg.wallToUtc(2026, 3, 8, 2, 30, 'America/New_York');
  ok(new Date(dstGap).toISOString() === '2026-03-08T07:30:00.000Z', 'DST 不存在时刻顺延到 03:30 EDT');
  const dstFold = bg.wallToUtc(2026, 11, 1, 1, 30, 'America/New_York');
  ok(new Date(dstFold).toISOString() === '2026-11-01T05:30:00.000Z', 'DST 重复时刻取第一次');

  // deriveReport 帖子链接/searchUnavailable 边界
  const row = bg.deriveReport('alice', { checks: { ...found, post: 'unknown' }, post: '123',
    searchUnavailable: { post: true, reply: true } }, now);
  ok(row && !row.post && row.searchUnavailable.post === true && !row.searchUnavailable.reply,
    'derive 未确认收录不挂帖链接，unavailable 只认 people/post');

  /* ---- panel/text 畸形防御 ---- */
  const visibilityText = require('../src/store/visibility/text.js');
  const T = (zh, en, ja) => zh;
  const vt = visibilityText(T);
  ok(!vt.headline({ state: 'attention', attention: 'x', checks: null }).includes('undefined'),
    'headline 畸形 attention 不编数');
  ok(!vt.headline(null).includes('undefined'), 'headline null 不崩');
  const tl = vt.timeline('nope', 1e9, 'alice');
  ok(tl.cells.length <= 366 && tl.total === 0, 'timeline 畸形 days/history 封顶不崩');
  globalThis.XAM.visibilityText = visibilityText;
  globalThis.XAM.proUi = { badge: '<sup>Pro</sup>' };
  globalThis.XAM.view = { ICONS: { clock: '', bell: '' }, MASCOT_CLOUD_SVG: '' };
  delete require.cache[require.resolve('../src/store/visibility/panel.js')];
  const panel = require('../src/store/visibility/panel.js');
  ok(panel.chip({ at: Date.now() + 365 * DAY, state: 'clear', attention: 0 }, T)[0] === 'stale',
    'chip 未来行不显正常');
  ok(panel.chip({ at: 'x', state: 'clear' }, T)[0] === 'start', 'chip 畸形时间回 start');
  const s = { owner: 'alice', name: 123, screen: 'report', data: { tier: 'free', days: 30,
    history: [{ handle: 'alice', at: Date.now(), state: 'partial', attention: 0,
      checks: found, post: '../../evil' }],
    report: null, settings: { handle: 'alice', time: '09:00' } } };
  s.data.report = s.data.history[0];
  const html = panel.render(s, T, '', 123);
  ok(!html.includes('../../evil') && html.includes('我的账号'), 'panel 畸形帖 id 不拼链接、畸形名回退');
  ok(html.includes('开启自动检测'), 'panel Pro 过期监测不冒充生效（显开启入口）');

  /* ---- index 状态机静态守卫 ---- */
  const idx = read('src/store/visibility/index.js');
  ok(idx.includes('autoCooldownUntil'), 'index 自动失败冷却防请求风暴');
  ok(idx.includes("j.code==='unparseable'"), 'index 结构无法解析标搜索不可用');
  ok(idx.includes('post=j.tweetId'), 'index 抽查帖只认判定确认 id');
  ok(!idx.includes('search.value?.globalObjects'), 'index 不再在 globalObjects 乱捡抽查帖');
  ok(read('src/store/visibility/background.js').includes("if(!pro) return {ok:false,code:'pro_required'}"),
    'background automatic Pro 门');
  ok(!read('src/author-profile-insights.js').includes('xguru.org'), '作者洞察不接 xguru.org');
  for (const f of ['src/store/visibility/index.js', 'src/store/visibility/background.js',
    'src/store/visibility/panel.js', 'src/store/visibility/text.js']) {
    ok(!read(f).includes('xguru.org'), '限流不接 xguru.org: ' + f);
  }

  console.log('r24c-insights-visibility: ' + pass + ' pass, ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
