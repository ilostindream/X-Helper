'use strict';
/* 第二十九轮 C：错误恢复与异常数据全链路深挖回归。
 * fixture 实证的真实问题：
 * 1) grok-client fetchGrokJwt 的 const json 困在 try 块内、块外引用恒
 *    ReferenceError——Grok 周额度链自第十七轮超时改造起必失败；
 * 2) 额度畸形数值 Number(null/'')=0 洗成「0/0 已用尽」、Grok remainingPct
 *    null 洗成 0% empty、脏 lastSyncAt 显示「已自动云同步」、分身包对象字段
 *    洗成 [object Object]；
 * 3) BYOK 测试连接 200 非模型列表假报 Key 有效 / data 非数组抛英文
 *    TypeError；SSE 200 流内 error 事件被吞（空误报无内容、部分误报完整）；
 * 4) 网站联动配对纯空白令牌假报配对成功；
 * 5) 书签文件夹畸形 items 抛错 / id=null 洗成假文件夹 / contains 'false'
 *    字符串误判已收藏；
 * 6) 工作台存量 Pro 额度/同步状态只查 plain 对象、脏值原样进展示。
 * 无新文案（复用既有 L3 三语串），三语无变更。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const pending = [];
function t(name, fn) {
  const r = (() => { try { return fn(); } catch (e) { return Promise.reject(e); } })();
  pending.push(Promise.resolve(r).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + ' :: ' + e.message); }));
}
function slice(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, '切片锚点缺失 ' + a + ' .. ' + b);
  return src.slice(i, j);
}

/* ---- ai-brain：畸形额度/同步/分身包 ---- */
const B = require('../src/ai-brain-core.js');
t('normalizeDailyQuota：null/空串/布尔/数组不洗成 0，数字串仍认，巨额封顶', () => {
  assert.strictEqual(B.normalizeDailyQuota({ used: null, limit: null, remaining: null }), null);
  assert.strictEqual(B.normalizeDailyQuota({ used: '', limit: '', remaining: '' }), null);
  assert.strictEqual(B.normalizeDailyQuota({ used: true, limit: [100], remaining: {} }), null);
  assert.deepStrictEqual(B.normalizeDailyQuota({ used: '9', limit: '100', remaining: 91 }),
    { limit: 100, used: 9, remaining: 91, resetAt: null });
  assert.strictEqual(B.normalizeDailyQuota({ remaining: -3 }).remaining, 0, '负数钳 0');
  assert.strictEqual(B.normalizeDailyQuota({ remaining: 1e308 }).remaining, 1000000000, '巨额封顶');
  assert.strictEqual(B.normalizeDailyQuota({ remaining: 5, resetAt: {} }).resetAt, null, 'resetAt 对象不透传');
});
t('grokQuotaModel：remainingPct null/空串/布尔为 unknown，不假报 0% 用尽', () => {
  for (const v of [null, '', true, [50], {}, undefined]) {
    const m = B.grokQuotaModel({ remainingPct: v }, Date.now());
    assert.strictEqual(m.state, 'unknown', JSON.stringify(v));
    assert.strictEqual(m.remainingPct, null);
  }
  assert.strictEqual(B.grokQuotaModel({ remainingPct: 0 }, Date.now()).state, 'empty', '真 0 仍 empty');
  assert.strictEqual(B.grokQuotaModel({ remainingPct: '50', resetAtMs: 'x' }, Date.now()).remainingPct, 50);
  assert.strictEqual(B.grokQuotaModel({ remainingPct: 50, resetAtMs: {} }, Date.now()).resetAtMs, null);
});
t('sync 状态自愈：脏 lastSyncAt/phase 不假报已同步，合法状态保留', () => {
  assert.strictEqual(B.syncStripModel({ phase: 'idle', lastSyncAt: {} }, { isPro: true }).phase, 'idle');
  assert.strictEqual(B.syncStripModel({ phase: 'bogus', lastSyncAt: 'not-a-date' }, { isPro: true }).phase, 'idle');
  assert.strictEqual(B.syncStripModel({ phase: 'idle', lastSyncAt: '2026-12-25T00:00:00.000Z' }, { isPro: true }).phase, 'ok');
  assert.deepStrictEqual(B.syncReducer({ phase: 'bogus', lastSyncAt: {}, note: {}, code: 7 }, {}),
    { phase: 'idle', lastSyncAt: null, note: '', code: '' });
  assert.strictEqual(B.syncReducer({ phase: 'idle' }, { type: 'ok', at: {} }).lastSyncAt, null,
    'ok 事件脏 at 不落假同步时间');
  assert.strictEqual(B.classifyProError({ status: [429] }).code, 'network', '[429] 不冒充限流');
  assert.strictEqual(B.classifyProError({ status: 429 }).code, 'daily_quota_exceeded');
});
t('normalizePacks：对象字段不洗 [object Object]，合法包保留', () => {
  const bad = B.normalizePacks({ version: {}, packs: [{ id: {}, title: {}, creators: [{ handle: 'abc', name: {}, styleCardText: {} }] }] });
  assert.deepStrictEqual(bad, { version: '', packs: [] });
  const good = B.normalizePacks({ version: '2', packs: [{ id: 'p1', title: 'T', creators: [{ handle: '@Abc', name: 'N', styleCardText: 'S' }] }] });
  assert.strictEqual(good.packs[0].creators[0].handle, 'abc');
  assert.strictEqual(good.packs[0].creators[0].styleCardText, 'S');
});

/* ---- grok-client：额度链作用域崩溃（vm 全文件 + mock fetch） ---- */
t('grok-client 额度链：JWT 解析不再 ReferenceError，credits 正常回包', async () => {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, x_subscription: 'Premium' })).toString('base64url');
  const token = 'h.' + payload + '.s';
  // credits config fixture：grpc 帧 + field1 cfg{ field1 float usedPct=25 }
  const cfg = Buffer.alloc(5); cfg[0] = 0x0d; cfg.writeFloatLE(25, 1);
  const inner = Buffer.concat([Buffer.from([0x0a, cfg.length]), cfg]);
  const frame = Buffer.alloc(5 + inner.length); frame.writeUInt32BE(inner.length, 1); inner.copy(frame, 5);
  const calls = [];
  const handlers = [];
  const posted = [];
  const ctx = {
    console, setTimeout, clearTimeout, AbortController, TextDecoder, URL,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    navigator: { language: 'zh' },
    crypto: { randomUUID: () => 'uuid-1' },
    document: { cookie: 'ct0=TESTCSRF' },
    location: { origin: 'https://x.com', pathname: '/home', hash: '' },
    XMLHttpRequest: function () {},
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      if (String(url).includes('grokAccountJwtQuery')) {
        return { ok: true, status: 200, json: async () => ({ data: { grok_account_jwt: { token } } }) };
      }
      const buf = frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength);
      return { ok: true, status: 200, clone: () => ({ arrayBuffer: async () => buf }), arrayBuffer: async () => buf };
    },
  };
  ctx.window = ctx;
  ctx.addEventListener = (type, fn) => { if (type === 'message') handlers.push(fn); };
  ctx.postMessage = (msg) => posted.push(msg);
  vm.createContext(ctx);
  vm.runInContext(read('src/grok-client.js'), ctx);
  assert.strictEqual(handlers.length, 1, 'message 监听已挂');
  const winRef = vm.runInContext('window', ctx); // vm 全局代理与 sandbox 对象不同一
  await handlers[0]({ source: winRef, origin: 'https://x.com', data: { source: 'xam:grok-arm', nonce: 'n1' } });
  await handlers[0]({ source: winRef, origin: 'https://x.com', data: { source: 'xam:grok-quota-req', id: 7, nonce: 'n1' } });
  const done = posted.find((m) => m.source === 'xam:grok-quota-done');
  assert.ok(done && done.ok === true, 'quota done ok: ' + JSON.stringify(done));
  assert.strictEqual(calls.length, 2, 'JWT + credits 两请求');
  assert.strictEqual(calls[1].init.headers.authorization, 'Bearer ' + token, '令牌进 credits 头');
  const parsed = B.parseGrokCreditsConfig(done.dataB64);
  assert.strictEqual(parsed.remainingPct, 75, 'used 25% -> remaining 75%');
});
t('grok-client：WS 分片/额度回包封顶静态锁定', () => {
  const src = read('src/grok-client.js');
  assert.ok(src.includes('rec.textLen < 1000000'), 'WS 累计文本封顶');
  assert.ok(src.includes("buf.length > 1000000"), 'credits 回包封顶');
  assert.ok(src.includes('let json = null;'), 'json 作用域修复');
});

/* ---- background：testLLM / bridgePair / SSE ---- */
function bgTestCtx(fetchFn) {
  const src = read('src/background.js');
  const seg = slice(src, 'function aiHttpHint(status) {', '/* ==================== X 榜单');
  const ctx = {
    console, URL, AbortController, setTimeout, clearTimeout,
    t: (s) => s, L3: (zh) => zh,
    aiBaseOk: (b) => b, hasHostPerm: async () => true,
    permDeniedError: () => new Error('perm'),
    fetch: fetchFn,
  };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__api={testLLM};', ctx);
  return ctx.__api;
}
t('testLLM：200 HTML/data 非数组不假报 Key 有效、不抛英文 TypeError', async () => {
  for (const body of ['<html>login</html>', '{"data":{}}', '{"data":"m1"}', 'null', '{}']) {
    const api = bgTestCtx(async () => ({ ok: true, status: 200, text: async () => body, headers: { get: () => null } }));
    await assert.rejects(api.testLLM('https://api.example.com', 'k'), (e) => {
      assert.ok(!/map is not a function|TypeError/.test(e.message), body + ' -> ' + e.message);
      assert.ok(e.message.includes('AI 接口返回错误'), body + ' -> ' + e.message);
      return true;
    });
  }
  const empty = bgTestCtx(async () => ({ ok: true, status: 200, text: async () => '{"data":[]}', headers: { get: () => null } }));
  assert.strictEqual(JSON.stringify((await empty.testLLM('https://api.example.com', 'k')).models), '[]', '空数组仍算接口通');
  const mixed = bgTestCtx(async () => ({ ok: true, status: 200, text: async () => '{"data":[{"id":" m1 "},{"id":7},{"id":""},null]}', headers: { get: () => null } }));
  assert.strictEqual(JSON.stringify((await mixed.testLLM('https://api.example.com', 'k')).models), '[" m1 "]');
});
t('bridgePair：纯空白令牌不假报配对成功，带空格令牌 trim 落盘', async () => {
  const src = read('src/background.js');
  const seg = slice(src, 'async function bridgePair(state) {', '// 推送：');
  for (const [tok, wantOk] of [['   ', false], ['', false], ['  abc123  ', true]]) {
    const stored = {};
    const ctx = {
      console, Date,
      bridgeFetchJson: async () => ({ status: 200, json: { token: tok, site_id: 's1' } }),
      chrome: { storage: { local: { set: async (o) => Object.assign(stored, o) } } },
      BRIDGE_KEY: 'xam_bridge_v1',
    };
    vm.createContext(ctx);
    vm.runInContext(seg + '\n;globalThis.__pair=bridgePair;', ctx);
    const r = await ctx.__pair('state1');
    assert.strictEqual(r.ok, wantOk, JSON.stringify(tok));
    if (wantOk) assert.strictEqual(stored.xam_bridge_v1.token, 'abc123', 'trim 后落盘');
    else assert.ok(!stored.xam_bridge_v1, '失败不落盘');
  }
});
t('SSE 流内 error 事件：解析透出 code，choices 非数组不崩', () => {
  const src = read('src/background.js');
  const seg = slice(src, 'function createSseParser() {', '/* gapfill11-pure:end */');
  const createSseParser = new Function(seg + ';return createSseParser;')();
  const p = createSseParser();
  p.feed('data: {"error":{"code":"insufficient_quota","message":"no balance"}}\n\ndata: [DONE]\n');
  assert.strictEqual(p.result().error.code, 'insufficient_quota');
  assert.strictEqual(p.result().text, '');
  const p2 = createSseParser();
  p2.feed('data: {"choices":"oops"}\n');
  p2.feed('data: {"choices":[{"delta":{"content":"hi"}}]}\n');
  p2.feed('data: {"error":{"code":429,"message":"slow down"}}\n');
  assert.strictEqual(p2.result().text, 'hi');
  assert.strictEqual(p2.result().error.code, '429');
  assert.ok(src.includes('got.error && got.text.trim()'), '部分文本+error 标 interrupted');
  assert.ok(src.includes('aiHttpHint(st)'), '流内 error 按状态人话化');
});

/* ---- content：书签文件夹畸形响应 ---- */
t('bk 文件夹：畸形 items 不抛错、不造假文件夹、contains 只认 true', async () => {
  const src = read('src/content.js');
  const seg = slice(src, '/* ---------- 书签文件夹菜单', 'function markdownMenuHook()');
  let resp = null;
  const ctx = {
    console, setTimeout, clearTimeout, AbortController, JSON, Promise, Map, Set,
    t: (s) => s, L3: (zh) => zh,
    window: {}, document: { cookie: 'ct0=TESTCSRF' },
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: () => {} } }, runtime: {} },
    fetch: async () => resp,
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.API={bkFetchFolders,bkFetchContains,bkFolders:()=>bkFolders};', ctx);
  const wrap = (items) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items } } } } } }) });
  resp = wrap('oops');
  assert.strictEqual(JSON.stringify(await ctx.API.bkFetchFolders()), '[]', 'items 字符串不崩');
  resp = wrap([null, { id: null, name: {} }, { id: 'a', name: {}, contains_requested_tweet: 'false' },
    { id: 12, name: '设计', contains_requested_tweet: true }, { id: 'a', name: 'dup' }]);
  const ids = await ctx.API.bkFetchContains('999');
  assert.deepStrictEqual([...ids], ['12'], "contains 'false' 字符串不误判、数字 id 归一");
  assert.strictEqual(JSON.stringify(ctx.API.bkFolders()),
    JSON.stringify([{ id: 'a', name: '' }, { id: '12', name: '设计' }]), '假文件夹/对象名/重复 id 清除');
});

/* ---- workbench：存量状态读回归一（静态锁定接线） ---- */
t('workbench loadProClientState：额度/同步状态经 ai-brain 归一读回', () => {
  const src = read('src/workbench.js');
  const seg = slice(src, 'function loadProClientState() {', 'function collectSyncPayload()');
  assert.ok(seg.includes('B.normalizeDailyQuota(r.xam_pro_quota_v1)'), '额度归一');
  assert.ok(seg.includes('B.normSyncState(r.xam_pro_sync_v1)'), '同步状态归一');
  assert.ok(!seg.includes('proQuota = r.xam_pro_quota_v1'), '不再原样进展示');
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
