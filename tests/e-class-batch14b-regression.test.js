/* E 类切除第十四批轨B回归：benchmarks-core / benchmarks-ui /
 * exposure-core / tooltip-core 自有重组（表驱动、判定收口）后
 * 功能/数据口径/渲染不变。四模块均真执行，不是静态扫描。
 * 对标行为保持：预设只留 @lostindream（D027）、分组自设置
 * 新建/改名/删组/移账号删组不删账号（D028）、一键移除旧预设
 * 保留风格卡归档可恢复（D029）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const NOW = 1767000000000, DAY = 86400000;
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);

/* ---- benchmarks-core + benchmarks-ui 同上下文真执行 ---- */
const ctx = { TextEncoder, TextDecoder, Buffer, console, crypto: require('crypto').webcrypto };
ctx.window = ctx; ctx.location = { origin: 'https://x.com', pathname: '/home' };
ctx.addEventListener = () => {}; ctx.postMessage = () => {};
ctx.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() } }, runtime: {} };
vm.createContext(ctx);
vm.runInContext(read('src/benchmarks-core.js'), ctx);
const B = ctx.XAM.BenchmarksCore;
vm.runInContext(read('src/benchmarks-ui.js'), ctx);
const UI = ctx.XAM.benchmarks;

ok('D027 预设只留 @lostindream：冷启动只装本人、抽屉赛道名表', () => {
  assert.strictEqual(B.PRESET_CREATORS.length, 1);
  assert.strictEqual(B.PRESET_CREATORS[0].handle, 'lostindream');
  const st = B.emptyState();
  eq(B.addPresetTrack(st, null, NOW),
    { added: ['lostindream'], existing: [], skipped: [], total: 1 });
  eq(B.addPresetTrack(st, 'growth', NOW + 1),
    { added: [], existing: ['lostindream'], skipped: [], total: 0 });
  eq(B.addPresetTrack(st, 'indie', NOW + 2),
    { added: [], existing: [], skipped: [], total: 0 });
  assert.strictEqual(st.list.length, 1);
  assert.strictEqual(B.trackLabel('growth', 'zh'), '蓝V运营');
  assert.strictEqual(B.trackLabel('growth', 'en'), 'X Growth');
  assert.strictEqual(B.trackLabel('nope', 'en'), 'Custom');
  assert.strictEqual(B.trackLabel('nope', 'ja'), '自定义');
});

ok('D028 分组自设置：新建/重名拒绝/改名/移账号/删组不删账号', () => {
  const st = B.emptyState();
  B.addPresetTrack(st, null, NOW);
  const created = B.createGroup(st, ' 核心圈 ', NOW + 3);
  assert.strictEqual(created.ok, true);
  const gid = created.group.id;
  assert.strictEqual(B.createGroup(st, '核心圈', NOW + 4).error, 'dup');
  assert.strictEqual(B.createGroup(st, '  ', NOW + 4).error, 'empty');
  assert.strictEqual(B.renameGroup(st, gid, '主力', NOW + 5).group.name, '主力');
  assert.strictEqual(B.renameGroup(st, 'g_no', 'x', NOW + 5).error, 'missing');
  B.addBenchmark(st, { handle: 'myown', groupId: gid }, NOW + 6);
  assert.strictEqual(B.findBenchmark(st, 'myown').groupId, gid);
  assert.strictEqual(B.setBenchmarkGroup(st, 'myown', '', NOW + 7).ok, true);
  assert.strictEqual(B.setBenchmarkGroup(st, 'myown', 'g_no', NOW + 7).error, 'missing-group');
  assert.strictEqual(B.setBenchmarkGroup(st, 'myown', gid, NOW + 8).ok, true);
  const del = B.deleteGroup(st, gid, NOW + 9);
  eq(del, { ok: true, moved: 1 });
  assert.ok(B.findBenchmark(st, 'myown'), '删组不删账号');
  assert.strictEqual(B.findBenchmark(st, 'myown').groupId, '', '回未分组');
  assert.strictEqual(B.deleteGroup(st, gid, NOW + 9).ok, false);
});

ok('D029 一键移除旧预设：预览/归档保留风格卡与帖/恢复回填/自加不动', () => {
  const st = B.emptyState();
  B.addPresetTrack(st, null, NOW);
  const gid = B.createGroup(st, '圈子', NOW + 1).group.id;
  B.addBenchmark(st, { handle: 'op7418', name: '归藏', groupId: gid }, NOW + 2);
  B.addBenchmark(st, { handle: 'myown', groupId: gid }, NOW + 3);
  B.saveBenchmarkStyleCard(st, 'op7418', '开场：直给\n节奏：短句\n语气：克制', { now: NOW + 4, sampleCount: 3 });
  B.mergeBenchmarkTweets(st, 'op7418',
    [{ id: 't1', text: '帖一内容足够长足够长足够长', createdAt: NOW - DAY, views: 100 }], NOW);
  const preview = B.legacyPresetPreview(st);
  eq([preview.count, preview.styleCards, preview.posts], [1, 1, 1]);
  const removed = B.removeLegacyPresets(st, NOW + 5);
  eq(removed,
    { removed: ['op7418'], removedCount: 1, keptStyleCards: 1, keptPosts: 1, archivedCount: 1 });
  eq(st.list.map((x) => x.handle), ['myown', 'lostindream']);
  assert.strictEqual(st.archivedPresets[0].groupId, '', '归档清分组归属');
  assert.strictEqual(st.groups.length, 1, '分组本身保留');
  assert.strictEqual(B.findBenchmark(st, 'myown').groupId, gid, '自加账号归属不动');
  assert.strictEqual(B.removeLegacyPresets(st, NOW + 6).removedCount, 0, '无旧预设零副作用');
  const back = B.addBenchmark(st, { handle: 'OP7418' }, NOW + 7);
  assert.strictEqual(back.styleCard.text, '开场：直给\n节奏：短句\n语气：克制');
  eq(back.posts.map((p) => p.id), ['t1']);
  assert.strictEqual(st.archivedPresets.length, 0, '恢复清归档');
});

ok('core 排序键表/handle 归一/资料回填判定不变', () => {
  const list = [
    { handle: 'a', lastUsedAsVoiceAt: 5, posts: [1], maxViews7d: 9, addedAt: 1 },
    { handle: 'b', lastUsedAsVoiceAt: 5, posts: [], maxViews7d: 99, addedAt: 9 },
    { handle: 'c', lastUsedAsVoiceAt: 5, posts: [1], maxViews7d: 20, addedAt: 2 },
    { handle: 'd', lastUsedAsVoiceAt: 9, posts: [], maxViews7d: 0, addedAt: 0 },
    null, { handle: '' },
  ];
  eq(B.sortBenchmarksForVoice(list).map((x) => x.handle), ['d', 'c', 'a', 'b']);
  assert.strictEqual(B.normalizeHandle('https://mobile.twitter.com/Foo/status/1'), 'Foo');
  assert.strictEqual(B.normalizeHandle('https://evil.com/foo'), '');
  assert.strictEqual(B.normalizeHandle('https://x.com/home'), '');
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'user', name: 'user' }, NOW);
  const bm = B.mergeBenchmarkProfile(st, 'user',
    { userId: 42, name: '新名', followers: Infinity }, NOW + 1);
  assert.strictEqual(bm.userId, '42');
  assert.strictEqual(bm.followers, 0, 'Infinity 粉丝不入账');
  assert.strictEqual(bm.profileUpdatedAt, NOW + 1);
  B.mergeBenchmarkProfile(st, 'user', { followers: 1234 }, undefined);
  assert.strictEqual(bm.followers, 1234);
  assert.strictEqual(bm.profileUpdatedAt, NOW + 1, '缺 now 不冒充更新时间');
  assert.strictEqual(B.removeBenchmark(st, 'ghost'), false);
  eq(Object.keys(st.tombstones), [], '删不在库零副作用');
});

ok('core 推文合并/Top/样本/统计计数口径不变', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'user', name: 'user' }, NOW);
  const bm = B.mergeBenchmarkTweets(st, 'user', [
    { id: '1', text: '', createdAt: NOW - DAY, views: 100, likes: 5, retweets: 2, replies: 1, bookmarks: 3, translatedText: '译文一', translatedLang: 'zh', sourceLang: 'en', authorName: '作者' },
    { id: '2', text: '过期', createdAt: NOW - 40 * DAY, views: 999 },
    { id: '1', text: '更新', createdAt: NOW - DAY, views: 50, likes: 9, reposts: 7 },
  ], NOW);
  assert.strictEqual(bm.posts.length, 1);
  assert.strictEqual(bm.posts[0].views, 100, '计数取最大值');
  assert.strictEqual(bm.posts[0].retweets, 7, 'reposts 双认');
  assert.strictEqual(bm.posts[0].translatedText, '译文一', '无新译文保留旧译文');
  assert.strictEqual(bm.name, '作者');
  const top = B.getBenchmarkTopPosts(bm, { now: NOW, rangeDays: 7, lang: 'zh' });
  assert.strictEqual(top.totalCount, 1);
  assert.strictEqual(top.top[0].engRate, (9 + 7 + 1) / 100);
  const voice = B.extractBenchmarkVoiceSamples({ handle: 'w', posts: [
    { id: 'a', text: '原文很长很长很长很长很长很长', translatedText: '译文优先出现在这里足够长了啊继续写下去凑够样本合格长度为止啊', createdAt: NOW - DAY, views: 1000, likes: 10 },
  ] }, { now: NOW });
  assert.strictEqual(voice.samples[0].text, '译文优先出现在这里足够长了啊继续写下去凑够样本合格长度为止啊');
  const stats = B.buildBenchmarkStats(bm, NOW);
  assert.strictEqual(stats.d7.views, 100);
  assert.strictEqual(stats.d7.engRate, 17 / 100, '收藏不进互动分子');
});

ok('core 候选发现/公式判定表/紧凑计数/公式解析不变', () => {
  const st = B.emptyState();
  B.addBenchmark(st, { handle: 'inlib' }, NOW);
  st.dismissed = ['dismissed1'];
  B.collectCandidates(st, [
    { id: 'p1', authorHandle: 'hot', views: 20000, createdAt: NOW - 3600000 },
    { id: 'p1', authorHandle: 'hot', views: 30000, createdAt: NOW - 3600000 },
    { id: 'p2', authorHandle: 'hot', views: 100, createdAt: NOW - 60000 },
    { id: 'p3', authorHandle: '@me', views: 99999, createdAt: NOW - 3600000 },
    { id: 'p4', authorHandle: 'cold', views: 100, createdAt: NOW - 10 * 3600000 },
    { id: 'p5', authorHandle: 'inf', views: Infinity, createdAt: NOW - 3600000 },
  ], '@me', NOW);
  eq(st.candidates.map((c) => c.handle), ['hot']);
  assert.strictEqual(st.candidates[0].hits, 2, '重复 id 不累加 hits');
  assert.strictEqual(st.candidates[0].peakViews, 30000);
  assert.strictEqual(B.formulaSliceKey({ kind: 'article', rangeDays: 7, sortBy: 'eng', lang: 'en-US' }),
    'article:7:eng:en');
  assert.strictEqual(B.topSignature([{ id: ' 1 ' }, { id: '' }, { id: 2 }]), '1,2');
  assert.strictEqual(B.shouldRefreshFormula({ topCount: 2 }).reason, 'too_few');
  assert.strictEqual(B.shouldRefreshFormula({ topCount: 5, force: true }).reason, 'manual');
  assert.strictEqual(B.shouldRefreshFormula({ topCount: 5 }).reason, 'missing');
  assert.strictEqual(B.shouldRefreshFormula({ topCount: 5, entry: { bullets: ['b'], topics: ['t'], at: NOW - 25 * 3600000 }, now: NOW }).reason, 'expired');
  assert.strictEqual(B.shouldRefreshFormula({ topCount: 5, entry: { bullets: ['b'], topics: ['t'], at: NOW, topSig: 'a' }, now: NOW, topSig: 'a' }).reason, 'fresh');
  const prompt = B.buildFormulaPrompt([{ views: 12345, text: '样本文本' }], 7, 'en');
  assert.ok(prompt.user.includes('Views 12.3K'), prompt.user);
  const parsed = B.parseFormula('[FORMULA]\n- 开头/选题：钩子**加粗**先行\n```\n[TOPICS]\n选题一够长\n选题一够长\n输出');
  eq(parsed.bullets, ['开头/选题：钩子加粗先行']);
  eq(parsed.topics, ['选题一够长']);
  for (const lang of ['zh', 'en', 'ja']) {
    assert.ok(B.buildFormulaPrompt([{ views: 10, text: 'x' }], 30, lang).system.length > 10, lang);
    assert.ok(B.normalizeStyleCard('a\nb\nc', lang).split('\n').length === 3, lang);
  }
});

ok('benchmarks-ui 时间线解析：推广剔除/媒体判定/计数钳制', () => {
  const body = JSON.stringify({ data: { list: [
    { legacy: { id_str: '1', full_text: '正常帖', created_at: new Date(NOW - DAY).toUTCString(),
      favorite_count: 5, retweet_count: 2, reply_count: 1, bookmark_count: 3,
      extended_entities: { media: [{ type: 'photo' }, { type: 'animated_gif' }] },
      user: { rest_id: 'u1', legacy: { screen_name: 'alice', name: 'Alice', followers_count: 100 } } },
      views: { count: '12345' } },
    { legacy: { id_str: '2', full_text: '推广帖', created_at: new Date(NOW - DAY).toUTCString(),
      promotedMetadata: {}, user: { legacy: { screen_name: 'alice' } } } },
    { rest_id: '3', legacy: { full_text: 'RT @bob 转发', created_at: String(Math.floor((NOW - 2 * DAY) / 1000)),
      favorite_count: -3, in_reply_to_status_id_str: '9',
      user: { legacy: { screen_name: 'bob' } } }, view_count: 777 },
  ] } });
  const parsed = UI.parseTimeline(body, 'alice');
  eq(parsed.posts.map((p) => p.id), ['1', '3']);
  assert.strictEqual(parsed.posts[0].media, 'video', '动图归 video');
  assert.strictEqual(parsed.posts[0].views, 12345);
  assert.strictEqual(parsed.posts[1].isReply, true);
  assert.strictEqual(parsed.posts[1].isRetweet, true);
  assert.strictEqual(parsed.posts[1].likes, 0, '负计数钳 0');
  assert.strictEqual(parsed.profile.handle, 'alice');
  eq(UI.parseTimeline('not json', 'alice'), { posts: [], profile: null });
});

ok('benchmarks-ui 分身上下文/风格卡 prompt 三语组装逐字口径', () => {
  const voice = { handle: 'alice', name: 'Alice', avgLen: 120, detectedLang: 'zh',
    styleCard: { text: '开场：直给' }, samples: [{ text: '样本一' }] };
  const en = UI.buildVoiceLines(voice, 'en', true);
  assert.ok(en.startsWith('[Persona Style Card for @alice (Alice)]'));
  assert.ok(en.includes('writes primarily in Chinese'), '跨语言行');
  assert.ok(en.includes('10-45 words'), '回复行');
  const zh = UI.buildVoiceLines({ ...voice, detectedLang: 'en' }, 'zh', false);
  assert.ok(zh.includes('跨语言要求'));
  assert.ok(!zh.includes('评论区回复场景'));
  const ja = UI.buildVoiceLines(voice, 'ja', false);
  assert.ok(ja.includes('スタイルカード'));
  const bm = { handle: 'alice', name: 'Alice',
    posts: [{ id: '1', text: '认真写的长推文内容足够长足够长啊继续补充到合格长度为止', createdAt: Date.now() - DAY, views: 100 }] };
  for (const lang of ['zh', 'en', 'ja']) {
    const p = UI.buildStyleCardPrompt(bm, lang);
    assert.ok(p.system.includes('@alice'), lang);
    assert.ok(p.user.includes('[1]'), lang);
  }
  assert.ok(UI.buildStyleCardPrompt(bm, 'zh').user.includes('语气：'));
});

/* ---- exposure-core 真执行 ---- */
const E = require('../src/exposure-core.js');
ok('exposure 时区匹配/结转/单调 last/open 决策链', () => {
  assert.strictEqual(E.inZone({ tz: 'UTC' }, 'Asia/Shanghai'), null);
  assert.ok(E.inZone({}, 'UTC'));
  assert.ok(E.inZone({ tz: 'UTC' }, null));
  const day = E.keyOf(NOW, 480), prev = E.shiftDay(day, -1);
  const dayStart = E.tsOf(day) - 480 * 60000;
  const snaps = { [prev]: { tz: 'Asia/Shanghai', open: { a: 800 }, openAt: NOW - DAY,
    openFromAt: NOW - DAY, openSource: 'first', last: { a: 900, z: 33 }, lastAt: dayStart - 3600000 } };
  const postsById = {
    a: { id: 'a', ts: NOW - 5 * DAY, counts: { view: 1000 }, kind: 'post' },
    b: { id: 'b', ts: NOW, counts: { view: 50 }, kind: 'post' },
  };
  const out = E.ensureSnapshot(JSON.parse(JSON.stringify(snaps)), postsById, day, NOW, 480, 'Asia/Shanghai');
  assert.strictEqual(out[day].open.a, 900, '昨日 last 结转作开盘');
  assert.strictEqual(out[day].open.z, 33, '缺席老帖也种子结转');
  assert.strictEqual(out[day].open.b, 0, '今日新发记 0');
  assert.strictEqual(out[day].openSource, 'prev');
  const cur = { [day]: { tz: 'Asia/Shanghai', open: { a: 850 }, openAt: NOW - 3600000,
    openFromAt: NOW - 3600000, openSource: 'prev', last: { a: 1200 }, lastAt: NOW - 3600000 } };
  const out2 = E.ensureSnapshot(cur, postsById, day, NOW, 480, 'Asia/Shanghai');
  assert.strictEqual(out2[day].open.a, 850, '已有 open 永不覆盖');
  assert.strictEqual(out2[day].last.a, 1200, 'last 单调不回退');
});

ok('exposure 今日归因/窗口 delta 基准口径不变', () => {
  const day = E.keyOf(NOW, 480);
  const dayStart = E.tsOf(day) - 480 * 60000;
  const posts = [
    { id: 'a', createdAt: NOW - 5 * DAY, views: 1000, kind: 'post' },
    { id: 'b', createdAt: NOW, views: 50, kind: 'reply' },
    { id: 'f', createdAt: NOW + DAY, views: 70, kind: 'post' },
  ];
  const snaps = { [day]: { tz: 'Asia/Shanghai', open: { a: 900, b: 10 }, openAt: NOW - 3600000,
    openFromAt: dayStart - 3600000, openSource: 'prev', last: { a: 950, b: 40, f: 60 }, lastAt: NOW } };
  const tb = E.todayBreakdown(posts, snaps, day, 480, NOW, 'Asia/Shanghai');
  eq(tb.items.map((x) => [x.post.id, x.delta, x.base]),
    [['a', 100, 900], ['f', 70, 0], ['b', 40, 10]]);
  assert.strictEqual(tb.baseline, 'full_day');
  assert.strictEqual(tb.sinceAt, dayStart);
  const past = E.todayBreakdown(posts, snaps, day, 480, NOW + 2 * DAY, 'Asia/Shanghai');
  eq(past.items.map((x) => [x.post.id, x.delta]),
    [['f', 60], ['a', 50], ['b', 30]], '历史日取收盘 last');
  assert.strictEqual(E.todayBreakdown(posts, {}, day, 480, NOW).baseline, 'no_snap');
  const empty = E.deltaBreakdown(posts, {}, 7, NOW, 480);
  eq([empty.baseDay, empty.baseAt, empty.isFull], [null, null, false]);
  const baseDay = E.shiftDay(day, -6);
  const fullSnaps = { [baseDay]: { open: { a: 800 },
    openAt: E.tsOf(baseDay) - 480 * 60000 - 3600000,
    openFromAt: E.tsOf(baseDay) - 480 * 60000 - 3600000, openSource: 'prev' } };
  const db = E.deltaBreakdown(posts, fullSnaps, 7, NOW, 480);
  assert.strictEqual(db.isFull, true);
  assert.strictEqual(db.baseDay, baseDay);
});

/* ---- tooltip-core 假 DOM 真执行 ---- */
function loadTooltip() {
  const listeners = { window: {}, document: {} };
  const mkEl = (tag) => {
    const el = { tagName: tag, id: '', dataset: {}, attrs: {}, children: [],
      offsetWidth: 200, offsetHeight: 80, isConnected: true, nodeType: 1,
      style: { setProperty(k, v, p) { this['v_' + k] = v; this['p_' + k] = p || ''; this[k] = v; },
        getPropertyValue(k) { return this['v_' + k] || ''; },
        getPropertyPriority(k) { return this['p_' + k] || ''; } },
      classList: { _s: new Set(), toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
        contains(c) { return this._s.has(c); } },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
      removeAttribute(k) { delete this.attrs[k]; },
      hasAttribute(k) { return k in this.attrs; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener(t, fn) { (this._l = this._l || {})[t] = fn; },
      querySelector() { return this._actBtn || null; },
      contains(n) { return n === this; }, matches() { return false; },
      focus() { this.focused = true; },
      getBoundingClientRect() { return { left: 100, right: 160, top: 200, bottom: 220, width: 60, height: 20 }; } };
    return el;
  };
  const docEl = mkEl('html'); docEl.dataset = {};
  const sandbox = { console, setTimeout, clearTimeout, location: { pathname: '/home' },
    innerWidth: 1000, innerHeight: 800,
    getComputedStyle: () => ({ backgroundColor: sandbox._bg || 'rgb(255,255,255)' }),
    document: { documentElement: docEl, body: mkEl('body'), activeElement: null,
      getElementById: (id) => id === 'placeholder' ? sandbox._placeholder || null
        : (docEl.children.find((c) => c.id === id) || null),
      createElement: (t) => mkEl(t),
      addEventListener: (t, fn) => { listeners.document[t] = fn; } } };
  sandbox.addEventListener = (t, fn) => { listeners.window[t] = fn; };
  vm.createContext(sandbox);
  vm.runInContext('window = globalThis', sandbox);
  vm.runInContext(read('src/tooltip-core.js'), sandbox);
  sandbox._win = vm.runInContext('window', sandbox);
  return { sandbox, listeners, mkEl, tt: sandbox.XAM.tooltip };
}

ok('tooltip 渲染三态/气泡判定/内容拆行不变', () => {
  const { mkEl, tt } = loadTooltip();
  assert.strictEqual(tt.htmlOf({ text: '你好<世界>' }),
    '<div class="xam-tt-text">你好&lt;世界&gt;</div>');
  assert.ok(tt.htmlOf({ title: 'T', rows: [['曝光', '1,000']], note: '脚注' })
    .includes('xam-tt-note-sep'));
  const card = tt.htmlOf({ layout: 'card', headline: '2.9k/h', pill: '起量',
    rows: [['曝光', '9,838']], action: { label: '拆解', onClick() {} } });
  assert.ok(card.includes('xam-tt-grid') && card.includes('拆解'));
  eq(
    [tt.isBubble({ text: 'x' }), tt.isBubble({ title: 't', rows: [['a', 'b']] }),
     tt.isBubble({ layout: 'card' }), tt.isBubble(null)],
    [true, false, false, false]);
  const n = mkEl('span'); n.attrs = { 'data-xam-tt': '标题 | 说明' };
  eq(tt.contentOf(n), { title: '标题', note: '说明' });
  assert.strictEqual(tt.SPEC.hideDelay, 260);
  assert.strictEqual(tt.SPEC.switchDelay, 140);
});

ok('tooltip 守卫收口：合成事件不关层/Escape 回焦/外部 pointerdown/路由收层', () => {
  const { sandbox, listeners, mkEl, tt } = loadTooltip();
  const anchor = mkEl('span');
  tt.show(anchor, { text: '气泡' });
  const tip = sandbox.document.documentElement.children.find((c) => c.id === 'xam-tt');
  assert.strictEqual(tip.style.display, 'block');
  assert.strictEqual(tip.dataset.side, 'top');
  tip.innerHTML = 'SENTINEL';
  tt.show(anchor, { text: '气泡' });
  assert.strictEqual(tip.innerHTML, 'SENTINEL', '同锚点同内容早退');
  listeners.window.scroll({ isTrusted: false });
  assert.strictEqual(tip.style.display, 'block', '合成 scroll 不关层');
  const kd = listeners.document.keydown;
  kd({ key: 'Escape', isComposing: true });
  assert.strictEqual(tip.style.display, 'block', 'IME 中 Escape 不抢关');
  kd({ key: 'Escape', composedPath: () => [{ matches: (s) => s === 'dialog[open]' }] });
  assert.strictEqual(tip.style.display, 'block', '原生 dialog 打开不抢关');
  sandbox.document.activeElement = anchor;
  kd({ key: 'Escape' });
  assert.strictEqual(tip.style.display, 'none');
  assert.strictEqual(anchor.focused, true, 'Escape 后回焦');
  tt.show(anchor, { text: 'pd' });
  listeners.document.pointerdown({ isTrusted: true, composedPath: () => [anchor] });
  assert.strictEqual(tip.style.display, 'block', '内部 pointerdown 不收');
  listeners.document.pointerdown({ isTrusted: true, composedPath: () => [mkEl('div')] });
  assert.strictEqual(tip.style.display, 'none', '外部 pointerdown 即收');
  const trig = mkEl('span'); trig.attrs = { 'data-xam-tt': '悬停' };
  listeners.document.mouseover({ buttons: 1, composedPath: () => [trig] });
  assert.strictEqual(tip.style.display, 'none', '拖拽中不弹卡');
  listeners.document.mouseover({ composedPath: () => [trig] });
  assert.strictEqual(tip.style.display, 'block');
  listeners.window.message({ source: sandbox._win, data: { source: '__XAM_ROUTE__' } });
  assert.strictEqual(tip.style.display, 'block', '路径未变不收层');
  sandbox.location.pathname = '/explore';
  listeners.window.message({ source: sandbox._win, data: { source: '__XAM_ROUTE__' } });
  assert.strictEqual(tip.style.display, 'none', '路由变化收层');
});

ok('tooltip 主题判定/动作真实点击/共享滚动锁不变', () => {
  const { sandbox, mkEl, tt } = loadTooltip();
  const anchor = mkEl('span');
  const tipOf = () => sandbox.document.documentElement.children.find((c) => c.id === 'xam-tt');
  sandbox._bg = 'rgb(0,0,0)';
  tt.show(anchor, { text: 'dark' });
  assert.strictEqual(tipOf().dataset.theme, 'dark');
  sandbox._bg = 'rgba(0,0,0,0)';
  sandbox.document.documentElement.style.colorScheme = 'dark';
  tt.hide(); tt.show(anchor, { text: 'transparent' });
  assert.strictEqual(tipOf().dataset.theme, 'dark', '透明底退 colorScheme');
  sandbox._placeholder = {};
  sandbox.document.documentElement.style.colorScheme = 'light';
  sandbox._bg = 'rgb(0,0,0)';
  tt.hide(); tt.show(anchor, { text: 'placeholder' });
  assert.strictEqual(tipOf().dataset.theme, 'light', '启动页黑底不判暗');
  let clicks = 0;
  const actBtn = mkEl('button');
  tipOf()._actBtn = actBtn;
  tt.show(anchor, { layout: 'card', headline: 'H', action: { label: '拆解', onClick() { clicks++; } } });
  actBtn._l.click({ preventDefault() {}, stopPropagation() {}, isTrusted: false });
  assert.strictEqual(clicks, 0, '合成 click 不触发动作');
  actBtn._l.click({ preventDefault() {}, stopPropagation() {}, isTrusted: true });
  assert.strictEqual(clicks, 1);
  const sl = sandbox.XAM.scrollLock;
  const htmlEl = sandbox.document.documentElement;
  htmlEl.style.setProperty('overflow-y', 'auto', '');
  sl.lock('a'); sl.lock('b'); sl.lock('a');
  assert.strictEqual(htmlEl.style.getPropertyValue('overflow-y'), 'hidden');
  assert.strictEqual(htmlEl.style.getPropertyPriority('overflow-y'), 'important');
  sl.unlock('a');
  assert.strictEqual(htmlEl.style.getPropertyValue('overflow-y'), 'hidden', '计数未归零不恢复');
  sl.unlock('b');
  assert.strictEqual(htmlEl.style.getPropertyValue('overflow-y'), 'auto', '恢复原值');
});

console.log('e-class-batch14b: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
