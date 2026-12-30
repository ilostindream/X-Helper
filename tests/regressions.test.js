/* v1.9.177 回归：回复分类多源判定 + Verified 状态刷新持久化 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const ta = async (name, fn) => { try { await fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, (m || '') + ' (got ' + JSON.stringify(a) + ')');

/* ---- 1. inject.js 的多源回复判定 ---- */
function loadPickTweet() {
  const src = fs.readFileSync(path.join(ROOT, 'src/inject.js'), 'utf8');
  const a = src.indexOf('  const asText = (v) =>');
  const b = src.indexOf('  const numLoose ='); // S2-11 解析核委托
  assert.ok(a >= 0 && b > a, 'inject.js 切片边界');
  const ctx = {
    console, Date, Math, Number, Object, Array, String, isFinite, RegExp,
    P: require(path.join(ROOT, 'src/parse-core.js')),
    followersOf: () => null, relOf: () => null, viewsOf: () => 0,
    mediaOf: () => [], countsOf: () => ({})
  };
  ctx.location = { origin: 'https://x.com' };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b), ctx);
  return ctx.pickTweet;
}
const pickTweet = loadPickTweet();
const baseTweet = (legacyPatch, topPatch) => Object.assign({
  rest_id: '100',
  legacy: Object.assign({ full_text: 'hello', created_at: 'Sat Dec 12 10:00:00 +0000 2026' }, legacyPatch || {}),
  core: { user_results: { result: { rest_id: 'u1', core: { screen_name: 'alice' }, legacy: {} } } }
}, topPatch || {});

t('legacy 的 in_reply_to_user_id_str 仍判定为回复', () => {
  const it = pickTweet(baseTweet({ in_reply_to_user_id_str: '42' }));
  eq(it.kind, 'reply', 'kind');
  eq(it.parentUserId, '42', 'parentUserId');
});

t('顶层 in_reply_to 对象可判定回复并带出父推文信息', () => {
  const it = pickTweet(baseTweet({}, {
    in_reply_to: {
      rest_id: '999', screen_name: 'bob',
      core: { user_results: { result: { rest_id: '42', legacy: { screen_name: 'bob' } } } }
    }
  }));
  eq(it.kind, 'reply', 'kind');
  eq(it.parentId, '999', 'parentId');
  eq(it.parentHandle, 'bob', 'parentHandle');
  eq(it.parentUserId, '42', 'parentUserId');
});

t('正文里的 @ 提及不会被猜成回复', () => {
  const it = pickTweet(baseTweet({ full_text: '@bob 早上好' }));
  eq(it.kind, 'post', 'kind');
  eq(it.parentId, '', 'parentId');
});

t('转推优先于回复字段，仍归 rt', () => {
  const it = pickTweet(baseTweet({ retweeted: true, in_reply_to_user_id_str: '42' }));
  eq(it.kind, 'rt', 'kind');
});

/* ---- 2. content.js 的单向自愈状态机 ---- */
function loadAddRec() {
  const src = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8');
  const a = src.indexOf("  // 返回 'new' | 'moved' | 'dup' | 'skip'");
  const b = src.indexOf('  function record(it)');
  assert.ok(a >= 0 && b > a, 'content.js 切片边界');
  const ctx = {
    console, Date, Math, Number, Object, Array, String,
    state: { authors: { alice: { post: [], reply: [], rt: [] } } },
    recMap: new Map(),
    stats: { fixed: 0, stored: 0 }
  };
  ctx.ensureAuthor = (h) => ctx.state.authors[h];
  ctx.location = { origin: 'https://x.com' };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b), ctx);
  return ctx;
}

t('post→reply 单向自愈：后续轻量副本不能把回复洗回主贴', () => {
  const ctx = loadAddRec();
  const A = ctx.state.authors.alice;
  eq(ctx.addRec('alice', 'post', '1', 'A', '', 'dom', -1), 'new', 'first');
  eq(ctx.addRec('alice', 'reply', '1', 'A', '', 'api', -1), 'moved', 'self-heal');
  eq(A.post.length, 0, 'post cleared');
  eq(A.reply.length, 1, 'reply stored');
  eq(ctx.addRec('alice', 'post', '1', 'A', '', 'api', -1), 'dup', 'no downgrade');
  eq(A.reply.length, 1, 'reply kept');
  eq(ctx.stats.fixed, 1, 'fixed count');
});

/* ---- 3. earnings-ui.js 的 Verified 状态持久化 ---- */
async function loadEarningsUi() {
  const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
  const storage = {};
  const listeners = [];
  const ctx = {
    console, Date, Math, Number, Object, Array, String, JSON, Set, Map, Promise,
    setTimeout,
    // v1.9.202：earnings-ui 新增自动同步定时器/页面可见性判断，vm 环境补桩
    setInterval: () => 0, clearInterval: () => {},
    crypto: { randomUUID: () => 'test-nonce' },
    document: { visibilityState: 'visible', addEventListener: () => {} },
    window: {
      XAM: { EarningsSyncCore: SC, EarningsCore: { cycleInfo: () => ({ startMs: Date.now() - 7 * 86400000 }) } },
      addEventListener: (name, fn) => { if (name === 'message') listeners.push(fn); },
      postMessage: () => {}
    },
    chrome: {
      storage: { local: {
        get: (keys, cb) => {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (storage[k] !== undefined) out[k] = storage[k]; });
          cb(out);
        },
        set: (obj, cb) => { Object.assign(storage, obj); if (cb) cb(); }
      } }
    }
  };
  ctx.location = { origin: 'https://x.com' };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/earnings-ui.js'), 'utf8'), ctx);
  const emit = (verifiedOnly) => {
    const text = JSON.stringify({ data: { accountOverviewDailyQuery: {
      current_time_series: [{ timestamp: Date.now(), count: 100, engagement_type: 'Displayed', is_engaging_user_verified: true }]
    } } });
    listeners.forEach((fn) => fn({ source: ctx.window, origin: 'https://x.com', data: { source: '__XAM_EARN__', type: 'capture', kind: 'overview', text, verifiedOnly, nonce: 'test-nonce' } })); // round6 回显 nonce 验章
  };
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return { storage, emit, flush };
}

(async () => {
  await ta('刷新后未确认 Verified 不会洗掉已确认状态', async () => {
    const ui = await loadEarningsUi();
    const META = 'xam_earnings_sync_v1';
    ui.emit(true);
    await ui.flush();
    eq(ui.storage[META] && ui.storage[META].verifiedOnly, true, 'confirmed');
    ui.emit(false);   // 刷新后 X 默认视图/筛选按钮尚未渲染
    await ui.flush();
    eq(ui.storage[META].verifiedOnly, true, 'still confirmed after false');
    ui.emit(null);    // 识别不到筛选状态
    await ui.flush();
    eq(ui.storage[META].verifiedOnly, true, 'still confirmed after null');
    assert.ok(ui.storage[META].verifiedOnlyConfirmedAt > 0, 'confirmedAt kept');
  });

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})();
