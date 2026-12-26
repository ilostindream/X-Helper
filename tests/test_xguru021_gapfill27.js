const fs = require('fs'); const assert = require('assert');
const C = require('../src/workbench-core.js');
const T = require('../src/text-core.js');
require('../src/benchmarks-core.js'); const B = globalThis.XAM.BenchmarksCore;
const R = require('../src/reply-review-core.js');
const L = require('../src/license-core.js');
const vm = require('vm');
function loadBrowser(file, pick) {
  const sandbox = { console, setTimeout, clearTimeout, setInterval, clearInterval, URL, TextEncoder, TextDecoder, crypto: require('crypto').webcrypto, document: { visibilityState: 'visible', addEventListener() {} } };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  return pick(sandbox);
}
const BR = loadBrowser('src/bridge-core.js', (sb) => sb.XAM.BridgeCore);
const S = loadBrowser('src/settings.js', (sb) => sb.XAM.settings);
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();

// 1 __proto__ 账号换仓不丢数据；非字符串 handle 不造假账号
const plan = C.planAccountSwitch('__proto__', 'bob', { xam_studio_v1: { a: 1 } }, {});
assert.strictEqual(plan.action, 'swap');
assert.deepStrictEqual(JSON.parse(JSON.stringify(plan.vault)).__proto__.xam_studio_v1, { a: 1 }, 'vault keeps __proto__ account');
assert.strictEqual(C.planAccountSwitch({}, 'bob', {}, {}).action, 'adopt', 'object handle -> adopt not swap');
assert.strictEqual({}.xam_studio_v1, undefined, 'no prototype pollution');

// 2 mergeAuthors __proto__ / 脏类型
const merged = T.mergeAuthors({}, JSON.parse('{"__proto__":{"name":"x","post":["1"]}}'));
assert.deepStrictEqual(merged['__proto__'].post, ['1']);
assert.strictEqual({}.name, undefined, 'no pollution');
assert.deepStrictEqual(T.mergeAuthors('abc', null), Object.create(null));
const m2 = T.mergeAuthors({ a: { name: {}, avatar: 5, fc: Infinity, post: ['1', '1', 2] } }, null);
assert.strictEqual(m2.a.name, 'a'); assert.strictEqual(m2.a.avatar, ''); assert.strictEqual(m2.a.fc, -1);
assert.deepStrictEqual(m2.a.post, ['1', '2']); // 第十五轮 B：数字 id 归一保留

// 3 benchmarks ensureState 元素归一 + 候选 null 不抛
const st = B.ensureState({ list: [{ handle: 'alice', posts: 'nope', styleCard: 'str', followers: '1e999', name: {}, updatedAt: 'soon' }], candidates: [null, { handle: 'Bob', followers: 'x' }] });
assert.strictEqual(st.list[0].followers, 0); assert.deepStrictEqual(st.list[0].posts, []);
assert.strictEqual(st.list[0].styleCard, null); assert.strictEqual(st.candidates.length, 1);
assert.doesNotThrow(() => B.collectCandidates({ candidates: [null] }, [], 'me', Date.now()));

// 4 mergeBenchmarkTweets 未来帖不霸榜、计数不毒化、engRate 数值
const now = Date.now();
const st2 = B.ensureState({ list: [{ handle: 'alice', posts: [] }] });
const future = Array.from({ length: 60 }, (_, i) => ({ id: 'f' + i, text: 'x', createdAt: now + 1e13, views: '1e999' }));
B.mergeBenchmarkTweets(st2, 'alice', future.concat([{ id: 'real', text: 'hello', createdAt: now - 3600000, views: 100, likes: '50' }]), now);
assert.strictEqual(st2.list[0].posts.length, 1, 'future posts dropped');
assert.strictEqual(st2.list[0].posts[0].id, 'real');
const top = B.getBenchmarkTopPosts(st2.list[0], { now });
assert.strictEqual(top.top[0].engRate, 0.5, 'string likes numeric eng');

// 5 normalizeLibrary 先截断 + 对象字段不洗成 [object Object]
const big = { topic: Array.from({ length: 5000 }, (_, i) => ({ id: 't' + i, title: 'x'.repeat(4000), text: 'y'.repeat(4000) })) };
const t0 = Date.now(); const lib = C.normalizeLibrary(big);
assert.ok(Date.now() - t0 < 800, 'library normalize fast');
assert.strictEqual(lib.topic.length, 200);
const lib2 = C.normalizeLibrary({ topic: [{ id: {}, title: {}, text: {} }, { id: {}, title: {}, text: 'real' }] });
assert.ok(!JSON.stringify(lib2).includes('[object Object]'), 'no object stringify');

// 6 settings customRules 白名单/截断/嵌套量词拒绝；未知键丢弃；坐标钳制；selfHandle 字符集
const s = S.normSettings({ junk: 'x'.repeat(100000), panelPosFree: { left: 1e9, top: 1e9 }, selfHandle: '@Ab_C!'.padEnd(50, 'z'),
  contentFilter: { customRules: [{ type: 'regex', value: '(a+)+$' }, { type: 'bogus', field: 'bogus', severity: 'bogus', value: 'ok'.repeat(300) }, null, { value: 5 }] },
  rateFilter: { shortRate: 1e20 } });
assert.strictEqual(s.junk, undefined, 'unknown key dropped');
assert.strictEqual(s.panelPosFree.left, 4000);
assert.ok(s.selfHandle.length <= 15 && /^[a-z0-9_]*$/.test(s.selfHandle));
assert.strictEqual(s.contentFilter.customRules.length, 1, 'evil regex + dirty dropped');
assert.strictEqual(s.contentFilter.customRules[0].value.length, 200);
assert.strictEqual(s.contentFilter.customRules[0].type, 'keyword');
assert.ok(s.rateFilter.shortRate <= 1000000);

// 7 reply-review 未来时间戳/对象字段/canPeek 脏值
assert.strictEqual(R.normalizeComment({ id: {}, author: 'bob', text: 'hi' }), null);
assert.strictEqual(R.normalizeComment({ id: '1', author: 'bob', text: {} }), null);
const fc = R.normalizeComment({ id: '1234567890123456789', author: 'bob', text: 'hi', createdAt: 1e20 });
assert.ok(fc.createdAt <= Date.now() + 3600000, 'future createdAt clamped to snowflake');
assert.strictEqual(R.canPeek({ mutedUntil: 1e20, lastPeekAt: 1e20, peekDay: 'd', peekCount: 0 }, { replyReviewIntervalMinutes: 30, replyReviewFreq: 'normal', replyReviewDailyLimit: 5 }, now, 'd'), true, 'future peek stamps ignored');

// 8 applyDecision stats 数值化；候选 null 不抛；skillRules 字符串不误装配
const dec = R.applyDecision({ stats: { reply: '9' }, handledIds: [null, 'a'], blacklist: [{}] }, { id: 'x', author: 'bob' }, 'reply');
assert.strictEqual(dec.stats.reply, 10); assert.deepStrictEqual(dec.handledIds, ['a', 'x']); assert.deepStrictEqual(dec.blacklist, []);
assert.doesNotThrow(() => R.parseDraftResponse('[]', [null]));
assert.doesNotThrow(() => R.buildDraftPrompt({ candidates: [null] }));
assert.deepStrictEqual(C.skillRules('xxconcisexx', []), [], 'string ids no substring equip');
assert.doesNotThrow(() => C.adoptionStats(null, [null]));

// 9 license 额度/长 key
assert.strictEqual(L.unfollowRemaining(false, -5), 10);
assert.strictEqual(L.parseLicenseKey('XH1.' + 'a'.repeat(5000) + '.sig'), null);

// 10 bridge 钳制
const fb = BR.buildFollowbackPayload({ me: {}, lastScanAt: now, diag: { folTotal: '1e999' }, following: { a: { handle: {}, followedBy: false }, b: { handle: 'bob', followedBy: false, name: {}, avatar: 'x'.repeat(900) } }, followers: {} }, 'me');
assert.strictEqual(fb.handle, 'me'); assert.ok(Number.isFinite(fb.following_count));
assert.strictEqual(fb.not_following_back.length, 1); assert.ok(fb.not_following_back[0].avatar_url.length <= 500);
assert.strictEqual(BR.buildAnalyticsPayload('bob', '2026-02-30', 1, 1), null, 'invalid calendar date');
assert.strictEqual(BR.buildAnalyticsPayload('bob', '2026-02-28', 1e20, 1), null, 'huge followers');
assert.ok(Number.isFinite(BR.buildShadowbanPayload('bob', {}, Infinity).checked_at));

// 文章技能自写等效包 + 货架 UI + 三语
assert.ok(Array.isArray(C.ARTICLE_SKILL_BUNDLE) && C.ARTICLE_SKILL_BUNDLE.length >= 6);
assert.ok(C.ARTICLE_SKILL_BUNDLE.every((id) => C.WRITING_SKILLS.some((sk) => sk.id === id)), 'bundle ids exist');
assert.ok(C.skillRules(C.ARTICLE_SKILL_BUNDLE, []).length >= 6, 'bundle rules resolve');
assert.ok(wb.includes('xwb-skill-shelf') && wb.includes("data-act=\"skill-bundle\"") && wb.includes('equipArticleBundle'), 'shelf ui');
assert.ok(css.includes('.xwb-skill-shelf') && css.includes('.xwb-skill-cover'), 'shelf css');
for (const k of ['精选技能', 'X 文章创作技能', '个人导入', '本机读取', '不运行脚本', '不检测病毒', '一键装配']) {
  assert.ok(i18n.split('"' + k + '":').length - 1 >= 2, 'trilingual ' + k);
}
console.log('gapfill27 ok');
