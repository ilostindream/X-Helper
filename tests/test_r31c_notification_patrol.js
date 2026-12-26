'use strict';
/* 第三十一轮 C：通知中心与巡检链路深挖回归。
 * 分类（ja/en）/去重作者不顶替/多账号隔离（velocity）/巡检批量提示词
 * 不可见字符/提醒开关未来毒化/畸形数据自愈/长列表封顶。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };
const now = Date.now(), WEEK = 7 * 86400000;
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
const rules = require(path.join(ROOT, 'src/store/notification-parent/resurface-rules.js'));

// --- resurface-rules：未来 lastAt 自愈、畸形不抛、账本封顶 ---
eq(rules.update({ lastAt: 9e15 }, {}, now).lastAt, 0, '未来 lastAt 作废不永久挡提醒');
eq(rules.update({}, null, now), { quoted: {}, shown: {}, lastAt: 0, events: [] }, 'null patch 不抛');
eq(rules.pick({ events: [null, null, null], lastAt: 0 }, null, now), null, 'pick 畸形 posts/events 不抛');
{
  const big = { quoted: {}, shown: {}, events: [], lastAt: 0 };
  for (let i = 0; i < 20000; i++) { big.quoted[String(100000 + i)] = true; big.shown[String(200000 + i)] = i % 2 === 0; }
  big.quoted['bogus-key'] = true;
  const out = rules.update(big, {}, now);
  ok(Object.keys(out.quoted).length === 5000 && !out.quoted['bogus-key'], 'quoted 封顶 5000 且滤畸形键');
  ok(Object.keys(out.shown).length <= 5000, 'shown 封顶 5000');
  ok(out.quoted['119999'] === true, '账本保留最近入账');
}

// --- 通知分类：ja 全覆盖 + en replied to you + 新帖通知排除 ---
{
  const src = read('src/store/notification-people/index.js');
  const m = src.match(/function isInteractionNotification\(summary\) \{([\s\S]*?)\n  \}/);
  ok(m, 'isInteractionNotification 可提取');
  const fn = new Function('summary', m[1]);
  for (const s of ['田中さんがあなたをフォローしました', '田中さんがあなたの投稿にいいねしました',
    '田中さんがあなたのポストをリポストしました', '田中さんがあなたに返信しました',
    '田中さんがあなたをメンションしました', '田中さんがあなたの投稿を引用しました',
    'Alice replied to you', '小明关注了你'])
    ok(fn(s) === true, '互动分类: ' + s);
  for (const s of ['新しいポストの通知', 'New post notifications for Alice', 'Alice 发布了新帖子', '登录提醒'])
    ok(fn(s) === false, '非互动分类: ' + s);
  ok(src.includes('result.length > 50') && src.includes('people.size > 50'), '人物长列表降级原生');
}

// --- velocity：多账号隔离 + 计数消毒 + ids 并集 + 畸形封顶 ---
function fakeEl(props) {
  return Object.assign({
    children: [], dataset: {}, style: {},
    querySelector: () => null, querySelectorAll: () => [],
    hasAttribute: () => false, setAttribute() {},
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    remove() { this.removed = true; }, attachShadow() { this.shadowRoot = { innerHTML: '' }; },
  }, props || {});
}
{
  const ctx = { console, URL, setTimeout, clearTimeout };
  ctx.globalThis = ctx; ctx.window = ctx;
  ctx.location = { pathname: '/notifications' };
  const stamp = now - 3600000;
  const headerMsg = fakeEl({ textContent: '某人 喜欢了你的帖子' });
  const timeEl = fakeEl({ dateTime: new Date(stamp).toISOString() });
  const header = fakeEl({ children: [headerMsg], firstChild: headerMsg, firstElementChild: headerMsg });
  timeEl.closest = () => header;
  const cover = fakeEl({ querySelector: () => null, nextElementSibling: null });
  const card = fakeEl({}); cover.parentElement = card;
  const row = fakeEl({ contains: () => true,
    querySelector: (sel) => sel.startsWith('time') ? timeEl : sel.includes('article-cover') ? cover : null });
  ctx.document = { querySelectorAll: (sel) => sel.includes('notification') ? [row] : [], createElement: () => fakeEl({}) };
  ctx.XAM = {
    copilot: { parseStatusHref: (h) => { const mm = /\/status\/(\d+)/.exec(String(h || '')); return mm ? { id: mm[1], url: h } : null; },
      restrictedPost: () => false },
    view: { formatFeedViewCount: (v) => String(v) },
  };
  vm.createContext(ctx);
  vm.runInContext(read('src/store/notification-parent/velocity.js'), ctx);
  let account = 'alice', targets = null;
  const host = {
    activeAccount: () => account,
    metadata: (id) => ({ id, isArticle: true, articleTitle: '标题', mediaItems: [],
      observedCounts: { replies: '3', retweets: '4', likes: -5, views: 1e308 }, quoteCount: '2' }),
    notificationMetrics: () => null,
    settings: () => ({ feedVelocityBadge: true }),
    lang: () => 'zh', isDark: () => false,
    renderVelocity: (t) => { targets = t; },
  };
  const tool = ctx.XAM.feedTools[0](host);
  const capture = (objects) => tool.captureNotifications({ globalObjects: { notifications: { a: {
    timestampMs: stamp, message: { text: '某人 喜欢了你的帖子' },
    url: { url: 'https://x.com/i/status/123' },
    template: { aggregateUserActionsV1: { targetObjects: objects } } } } } });
  capture([{ tweet_results: { result: { rest_id: '123' } } }]);
  capture([]); // 后批目标缺失不冲掉已捕获 ids
  tool.scan();
  ok(targets && targets.length === 1 && targets[0].linkInfo.id === '123', '同账号通知徽章出队');
  const footer = (card.children[0] && card.children[0].shadowRoot.innerHTML) || '';
  ok(footer.includes('回复 3') && footer.includes('转发 6'), '字符串计数正确相加: ' + footer.slice(0, 100));
  ok(footer.includes('点赞 —') && footer.includes('浏览量 —'), '负数/巨额计数显示未知');
  // 切号：同时间戳+同文案行不得命中上一账号事件
  account = 'bob'; targets = null;
  tool.scan();
  eq(targets, null, '切号后 velocity 缓存清、徽章不串号');
  // 畸形巨响应有界：200k target_objects + 非字符串文案不抛不卡
  const t0 = Date.now();
  tool.captureNotifications({ globalObjects: { notifications: { a: {
    timestampMs: stamp, message: { text: { x: 1 } }, url: { url: 'https://x.com/i/status/9' },
    template: { aggregateUserActionsV1: { targetObjects: Array.from({ length: 200000 }, (_, i) => ({ tweet_results: { result: { rest_id: String(i) } } })) } } } } } });
  ok(Date.now() - t0 < 1000, 'velocity 畸形巨响应有界处理');
}

// --- 巡检去重：同 id 作者冲突保留首见 ---
{
  const dup = R.collectCandidates({ myHandle: 'me', nowMs: now, comments: [
    { id: '111', author: 'alice', text: 'short @me', createdAt: now, targetsMe: true },
    { id: '111', author: 'mallory', text: 'much longer promo text @me spam spam', createdAt: now, targetsMe: true, sources: ['Mentions'] },
  ] });
  eq(dup.candidates.map((c) => c.author), ['alice'], 'collectCandidates 作者不被长文本顶替');
  const merged = R.mergePatrolComments([
    [{ id: '1', author: 'alice', text: 'a', sources: ['All'] }],
    [{ id: '1', author: 'mallory', text: 'longer', sources: ['Mentions'] }],
    [{ id: { x: 1 }, text: 'bad' }, { id: '', text: 'bad' }, { id: '2', author: 'bob', text: 'b' }],
  ]);
  eq(merged.map((c) => [c.id, c.author]), [['1', 'alice'], ['2', 'bob']], 'mergePatrolComments 作者不顶替+畸形 id 滤除');
  eq(merged[0].sources, ['All', 'Mentions'], '来源仍并集');
  const like = R.collectPostLikeCandidates({ postId: '999', myHandle: 'me', blacklist: ['mallory'], comments: [
    { id: '111', authorHandle: 'mallory', parentId: '999', createdAt: now },
    { id: '111', authorHandle: 'alice', parentId: '999', createdAt: now },
  ] });
  eq(like.candidates.length, 0, '点赞候选作者顶替不绕黑名单');
}

// --- 巡检批量提示词：不可见字符编码串剥除，合法 emoji VS 保留 ---
{
  const prompt = R.buildDraftPrompt({ myHandle: 'me', candidates: [
    { id: '111', author: 'alice', authorName: 'A\ufe0f\ufe0f\u034f\u17b4\u2800\ufffc',
      text: 'hi\ufe0f\ufe0f\ufe0f there ❤️ ok', parentText: 'x' },
  ] });
  ok(!/[\u034f\u17b4\u2800\ufffc]/.test(prompt), '提示词剥不可见格式符');
  ok(!prompt.includes('hi\ufe0f'), 'VS 编码串剥除');
  ok(prompt.includes('❤️'), '合法 emoji 变体选择符保留');
  ok(prompt.includes('<<<COMMENTS>>>') && prompt.includes('<<<END_COMMENTS>>>'), '定界块保留');
}

// --- 巡检状态合并：大小写分账并集、未来毒化自愈、统计封顶 ---
{
  const m = R.mergePatrolState(
    { _account: 'alice', byAccount: { Alice: { handledIds: ['1'] }, alice: { handledIds: ['2'] }, ALICE: { handledIds: ['3'] } } },
    { _account: 'alice', handledIds: ['4'] });
  eq([...m.byAccount.alice.handledIds].sort(), ['1', '2', '3', '4'], '大小写重复分账 id 并集不丢');
  const poison = R.mergePatrolState(
    { _account: 'a', peekDay: '9999-99-99', peekCount: 99, mutedUntil: 1e15, lastPeekAt: 1e15, stats: { reply: 1e308 } },
    { _account: 'a', peekDay: new Date(now).toISOString().slice(0, 10), peekCount: 1 });
  ok(poison.peekDay !== '9999-99-99' && poison.mutedUntil === 0 && poison.lastPeekAt === 0, '未来毒化字段合并自愈');
  eq(poison.stats.reply, 1e9, '统计封顶');
  const proto = R.mergePatrolState(
    JSON.parse('{"_account":"alice","byAccount":{"__proto__":{"handledIds":["x"]},"alice":{"handledIds":["1"]}}}'),
    { _account: 'alice', handledIds: ['2'] });
  ok(Object.prototype.hasOwnProperty.call(proto.byAccount, '__proto__') && !({}).handledIds, '__proto__ 分账不污染原型');
}

// --- 提醒门控：远未来暂停毒化自愈 ---
{
  const src = read('src/store-adapter.js');
  const m = src.match(/function allowsReminder\(settings, category, pause, eventTime, now = Date\.now\(\)\) \{([\s\S]*?)\n  \}/);
  ok(m, 'allowsReminder 可提取');
  const allows = new Function('settings', 'category', 'pause', 'eventTime', 'now', m[1]);
  eq(allows({}, 'copilotAutoPeek', { until: 1e15 }, now, now), true, '远未来暂停作废');
  eq(allows({}, 'copilotAutoPeek', { until: now + 3600000 }, now, now), false, '正常暂停仍挡');
  eq(allows({ copilotAutoPeek: false }, 'copilotAutoPeek', null, null, now), false, '分类开关关仍挡');
  eq(allows({}, 'copilotAutoPeek', { until: now - 1000 }, NaN, now), true, '畸形 eventTime 不永久挡');
}

// --- 源码接线：inject/resurface/parent 畸形守卫与封顶 ---
ok(read('src/inject.js').includes('Array.isArray(timeline?.instructions)'), 'inject instructions 畸形守卫');
ok(read('src/store/notification-parent/resurface.js').includes('Array.isArray(timeline?.instructions)'), 'resurface instructions 畸形守卫');
ok(read('src/store/notification-parent/resurface.js').includes('いいねしました'), 'resurface 分类补日语');
const parent = read('src/store/notification-parent/index.js');
ok(parent.includes('capG(String(source.title') && parent.includes('seenMedia'), '父帖文本封顶+媒体去重');
ok(read('src/reply-review.js').includes('同 id 作者冲突保留首见身份'), 'ingest 作者不顶替');

console.log(n + ' pass, 0 fail');
