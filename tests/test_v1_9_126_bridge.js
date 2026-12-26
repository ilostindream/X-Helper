'use strict';
/* v1.9.126 回归：网站联动（配对桥）
 * 覆盖：版本同步 / manifest 接线 / bridge-core 纯逻辑（形状映射、判定、计数解析、
 *      错误映射）/ background 令牌保管（不外传、不打印）/ 设置页与页面层接线。
 * 零依赖：vm 真跑 PURE 区块 + 源码级接线检查（与 v1.9.69 手帐测试同款）。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const vm = require('vm');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }
const deep = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

console.log('v1.9.126 网站联动（配对桥）');

/* ---------- 版本同步 ---------- */
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.126', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.126 在 v1.9.125 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.126') < c.indexOf('## v1.9.125')); });

/* ---------- manifest 接线 ---------- */
t('manifest xhelper.pages.dev 在 host 且不在 optional（第八轮去重）', () =>
  ok((mf.host_permissions || []).includes('https://xhelper.pages.dev/*') && !(mf.optional_host_permissions || []).includes('https://xhelper.pages.dev/*')));
t('内容脚本注册 bridge-core 在 bridge 之前', () => {
  const all = (mf.content_scripts || []).reduce((a, cs) => a.concat(cs.js || []), []);
  ok(all.includes('src/bridge-core.js') && all.includes('src/bridge.js'), '缺注册');
  ok(all.indexOf('src/bridge-core.js') < all.indexOf('src/bridge.js'), '顺序反了');
});

/* ---------- PURE 真跑 ---------- */
const coreSrc = R('src/bridge-core.js');
const s = coreSrc.indexOf('/* PURE:BEGIN */');
const e = coreSrc.indexOf('/* PURE:END */');
ok(s >= 0 && e > s, 'PURE 区块标记缺失');
const PURE_SRC = coreSrc.slice(s + '/* PURE:BEGIN */'.length, e) +
  '\nthis.__core = { isValidState, buildFollowbackPayload, buildAnalyticsPayload, localDateStr, parseXCount, judgeTypeahead, judgeSearchAdaptive, ghostUnknown, buildShadowbanPayload, pairErrorFor, pushErrorFor };';
const ctx = { Date, Object, Array, String, Number, Math, JSON, isFinite, console };
ctx.window = {};
vm.createContext(ctx);
vm.runInContext(PURE_SRC, ctx);
const C = ctx.__core;

t('配对码形状校验', () => {
  ok(C.isValidState('a'.repeat(32)) === true);
  ok(C.isValidState('Ab3_-x'.repeat(8)) === true);
  ok(C.isValidState('short') === false);
  ok(C.isValidState('a'.repeat(31) + '!') === false);
  ok(C.isValidState(null) === false);
  ok(C.isValidState(123) === false);
});

const ST = {
  me: 'lostindream', lastScanAt: 1767225600000,
  diag: { folTotal: 8000, fanTotal: 9000 },
  following: {
    1: { id: '1', handle: 'alice', name: 'Alice', avatar: 'https://img/a.jpg', followedBy: false },
    2: { id: '2', handle: 'bob', name: 'Bob', avatar: '', followedBy: true },
    3: { id: '3', handle: 'carol', name: 'Carol', avatar: 'https://img/c.jpg', followedBy: null }
  },
  followers: { 9: { id: '9', handle: 'dan', name: 'Dan', followedBy: undefined } }
};
t('回关 payload 映射（计数取 X 总数、未回关只认明确 false、avatar→avatar_url）', () => {
  const p = C.buildFollowbackPayload(ST, '');
  ok(p && p.handle === 'lostindream');
  ok(p.checked_at === 1767225600000);
  ok(p.following_count === 8000 && p.followers_count === 9000, '应优先 diag 总数');
  ok(p.mutual_count === 1, '互关只数 followedBy===true');
  deep(p.not_following_back, [{ handle: 'alice', name: 'Alice', avatar_url: 'https://img/a.jpg' }]);
});
t('回关 payload：无 diag 时计数退回名单长度', () => {
  const p = C.buildFollowbackPayload({ me: 'me', lastScanAt: 5, following: ST.following, followers: ST.followers }, '');
  ok(p.following_count === 3 && p.followers_count === 1);
});
t('回关 payload：没检测过 / 名单全空 / 没 handle 一律 null', () => {
  ok(C.buildFollowbackPayload({ me: 'me', lastScanAt: 0, following: ST.following, followers: {} }, '') === null);
  ok(C.buildFollowbackPayload({ me: 'me', lastScanAt: 5, following: {}, followers: {} }, '') === null);
  ok(C.buildFollowbackPayload({ lastScanAt: 5, following: ST.following, followers: {} }, '') === null);
  ok(C.buildFollowbackPayload(null, '') === null);
  const p = C.buildFollowbackPayload({ lastScanAt: 5, following: ST.following, followers: {} }, '@fallback');
  ok(p && p.handle === 'fallback', 'fallback handle 要剥 @');
});

t('本地日期格式', () => {
  const ts = new Date(2026, 0, 5, 23, 59).getTime();
  ok(C.localDateStr(ts) === '2026-01-05', C.localDateStr(ts));
  const ts2 = new Date(2026, 11, 31, 0, 1).getTime();
  ok(C.localDateStr(ts2) === '2026-12-31', C.localDateStr(ts2));
});
t('快照 payload 校验', () => {
  deep(C.buildAnalyticsPayload('@me', '2026-01-05', 1234, 56), { handle: 'me', date: '2026-01-05', followers: 1234, following: 56 });
  ok(C.buildAnalyticsPayload('me', '2026-01-05', -1, 0) === null, '负数不行');
  ok(C.buildAnalyticsPayload('me', '2026/01/05', 1, 0) === null, '日期形状不对不行');
  ok(C.buildAnalyticsPayload('me', '2026-01-05', 'abc', 0) === null, '非数字不行');
  ok(C.buildAnalyticsPayload('', '2026-01-05', 1, 0) === null, '没 handle 不行');
});
t('计数文本解析（万/亿/K/M 与千分位）', () => {
  ok(C.parseXCount('1,234') === 1234);
  ok(C.parseXCount('1.2万') === 12000);
  ok(C.parseXCount('1.25万') === 12500);
  ok(C.parseXCount('3.4K') === 3400);
  ok(C.parseXCount('1.5M') === 1500000);
  ok(C.parseXCount('2亿') === 200000000);
  ok(C.parseXCount('0') === 0);
  ok(C.parseXCount('abc') === null);
  ok(C.parseXCount('') === null);
  ok(C.parseXCount(null) === null);
});

t('搜索建议判定：命中 ok / 未命中 warn / 结构不对 unknown', () => {
  ok(C.judgeTypeahead({ users: [{ screen_name: 'Other' }, { screen_name: 'ME' }] }, 'me').status === 'ok');
  ok(C.judgeTypeahead({ users: [{ screen_name: 'Other' }] }, 'me').status === 'warn');
  ok(C.judgeTypeahead({}, 'me').status === 'unknown');
  ok(C.judgeTypeahead(null, 'me').status === 'unknown');
});
t('搜索判定：只有确认搜到本人原创才 ok，其余 unknown', () => {
  const hit = { globalObjects: { users: { 1: { screen_name: 'me' }, 2: { screen_name: 'x' } }, tweets: { 10: { user_id_str: '1' } } },
    timeline: { instructions: [{ addEntries: { entries: [{ entryId: 'sq-I-t-10' }] } }] } };
  ok(C.judgeSearchAdaptive(hit, 'me').status === 'ok');
  const others = { globalObjects: { users: { 2: { screen_name: 'x' } }, tweets: { 10: { user_id_str: '2' } } } };
  ok(C.judgeSearchAdaptive(others, 'me').status === 'unknown');
  const empty = { globalObjects: { users: {}, tweets: {} } };
  ok(C.judgeSearchAdaptive(empty, 'me').status === 'unknown');
  ok(C.judgeSearchAdaptive({}, 'me').status === 'unknown');
  ok(C.judgeSearchAdaptive(null, 'me').status === 'unknown');
});
t('ghost 固定 unknown 且说明原因', () => {
  const g = C.ghostUnknown();
  ok(g.status === 'unknown' && g.msg.length > 0);
});
t('shadowban payload 组装与状态归一', () => {
  const p = C.buildShadowbanPayload('@me', {
    search: { status: 'ok', msg: 'a' },
    ghost: { status: 'bogus', msg: 'b' },
    search_suggestion: { status: 'warn', msg: 'c' }
  }, 1767225600000);
  ok(p.handle === 'me' && p.checked_at === 1767225600000);
  ok(p.tests.search.status === 'ok');
  ok(p.tests.ghost.status === 'unknown', '非法 status 要归一成 unknown');
  ok(p.tests.search_suggestion.status === 'warn');
  ok(C.buildShadowbanPayload('', {}, 0) === null);
});
t('错误映射：配对 410/409/404 与推送 401 死令牌', () => {
  ok(C.pairErrorFor(410).includes('过期'));
  ok(C.pairErrorFor(409).includes('用过'));
  ok(C.pairErrorFor(404).includes('不对'));
  ok(C.pairErrorFor(0).includes('网络'));
  ok(C.pushErrorFor(401).dead === true && C.pushErrorFor(401).error.includes('重新配对'));
  ok(C.pushErrorFor(400).dead === false);
  ok(C.pushErrorFor(0).dead === false);
});

/* ---------- 接线（源码级） ---------- */
const bg = R('src/background.js');
t('background 有四个桥消息处理且令牌只存 xam_bridge_v1', () => {
  for (const s of ['xam_bridge_pair', 'xam_bridge_status', 'xam_bridge_unpair', 'xam_bridge_push', "BRIDGE_KEY = 'xam_bridge_v1'"])
    ok(bg.includes(s), '缺 ' + s);
  ok(bg.includes("'Authorization': 'Bearer ' + rec.token"), '推送要带 Bearer');
  ok(bg.includes("if (r.status === 401)"), '401 要清令牌');
});
t('background 状态回包不带令牌本体', () => {
  const seg = bg.slice(bg.indexOf('xam_bridge_status'), bg.indexOf('xam_bridge_unpair'));
  ok(!seg.includes('.token'), 'status 回包里出现了 token 字段');
});
t('任何文件都不打印令牌', () => {
  for (const p of ['src/background.js', 'src/bridge.js', 'src/bridge-core.js', 'src/options.js']) {
    const lines = R(p).split('\n');
    lines.forEach((ln, i) => {
      if (/console\.(log|warn|error|info|debug)/.test(ln)) ok(!/token/i.test(ln), p + ':' + (i + 1) + ' 的 console 调用带了 token');
    });
  }
});
const optHtml = R('src/options.html');
t('设置页有联动卡与全部控件，且 bridge-core 先于 options.js 加载', () => {
  for (const id of ['brgCode', 'brgPair', 'brgState', 'brgUnpair', 'brgPushFollowback', 'brgPushAnalytics', 'brgPushShadowban', 'brgMsg', 'mutSyncSite'])
    ok(optHtml.includes('id="' + id + '"'), '缺 #' + id);
  ok(optHtml.indexOf('src="bridge-core.js"') >= 0 && optHtml.indexOf('src="bridge-core.js"') < optHtml.indexOf('src="options.js"'), '脚本顺序');
});
const optJs = R('src/options.js');
t('设置页接线：配对/推送/页面指令三条路都在', () => {
  for (const s of ['xam_bridge_pair', 'xam_bridge_status', 'xam_bridge_unpair', 'xam_bridge_push', 'xam_bridge_cmd', 'buildFollowbackPayload', 'initBridgePanel'])
    ok(optJs.includes(s), '缺 ' + s);
});
const bridgeJs = R('src/bridge.js');
t('页面层接线：主页读数 + 两项会话自查 + ghost 走 core 的 unknown', () => {
  for (const s of ['xam_bridge_cmd', 'typeahead.json', 'adaptive.json', 'ghostUnknown', 'buildAnalyticsPayload', 'buildShadowbanPayload', 'fetchExactCounts'])
    ok(bridgeJs.includes(s), '缺 ' + s);
});
t('页面层 bearer 与 inject 兜底常量逐字一致（不另抄一份）', () => {
  const grab = (src) => {
    const m = src.match(/(?:MUT_FALLBACK_BEARER|WEB_BEARER)\s*=\s*('(?:[^'\\]|\\.)*')/);
    return m && m[1];
  };
  const a = grab(R('src/inject.js')), b = grab(bridgeJs);
  ok(a && b && a === b, '两处 bearer 字面量不一致');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
