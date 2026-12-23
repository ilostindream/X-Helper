'use strict';
/* 第五轮审计 C：错误恢复深挖回归。
 * storage 畸形值恢复（fl_hist/fl_dom/翻译缓存/mutual）、optional 权限
 * pattern 去端口与 request 抛错降级、429/网络退避（Pro 幂等方法、
 * bridge 推送仅 429、AI 降级模型同走退避；POST 生成不重试防重复计费）。
 * 纯函数/函数切片真实执行，不只静态钉字符串。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const pending = [];
function t(name, fn) {
  const r = (() => { try { return fn(); } catch (e) { return Promise.reject(e); } })();
  pending.push(Promise.resolve(r).then(
    () => { pass++; console.log('  ok  ' + name); },
    (e) => { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }));
}
function slice(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, '切片锚点缺失 ' + a + ' .. ' + b);
  return src.slice(i, j);
}

console.log('\n== storage 畸形值恢复 ==');
t('follower-lens normFlHist/normFlDom：畸形条目丢弃、合法保留、封顶', () => {
  const src = read('src/follower-lens.js');
  const seg = slice(src, '/* FL-STORAGE-PURE-START', '/* FL-STORAGE-PURE-END */');
  const ctx = { HIST_MAX_USERS: 3000, HIST_MAX_POINTS: 24, Map };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__api = { normFlHist, normFlDom };', ctx);
  const { normFlHist, normFlDom } = ctx.__api;
  assert.strictEqual(JSON.stringify(normFlHist(null)), '{}');
  assert.strictEqual(JSON.stringify(normFlHist('garbage')), '{}');
  assert.strictEqual(JSON.stringify(normFlHist([1, 2])), '{}');
  const h = normFlHist({ alice: 5, bob: [], carol: [[1000, 10], ['x', 1], [2000, '9'], null, [3000, 12]], dave: 'x' });
  assert.deepStrictEqual(Object.keys(h), ['carol'], '非数组/空数组条目应丢弃');
  assert.strictEqual(JSON.stringify(h.carol), '[[1000,10],[3000,12]]', '畸形点丢弃、合法点保留');
  assert.strictEqual(normFlDom(null).size, 0);
  assert.strictEqual(normFlDom('x').size, 0);
  const d = normFlDom({ alice: null, bob: [123, null], carol: ['bad-ts', { ai: 3, fin: '2', neg: -1 }], dave: [456, {}] });
  assert.strictEqual(d.size, 1, 'null/无计数条目应丢弃（此前 alice:null 直接抛错）');
  assert.strictEqual(JSON.stringify(d.get('carol')), JSON.stringify({ ts: 0, s: { ai: 3 }, n: 3 }));
  assert.ok(src.includes('flLoadFailed'), '读盘失败须有覆盖保护');
  assert.ok(src.includes('if (!Array.isArray(hist[u.handle]))'), 'recordHistory 纵深守卫');
});
t('translate validCacheRec/plainCacheObj：对象型 dst 不入缓存、整体畸形回空', () => {
  const src = read('src/translate.js');
  const seg = slice(src, '/* TR-CACHE-PURE-START', '/* TR-CACHE-PURE-END */');
  const ctx = { CACHE_VER: 2 };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__api = { validCacheRec, plainCacheObj };', ctx);
  const { validCacheRec, plainCacheObj } = ctx.__api;
  assert.strictEqual(validCacheRec({ ver: 2, src: 'hi', dst: '你好' }), true);
  assert.strictEqual(validCacheRec({ ver: 2, src: 'hi', dst: { x: 1 } }), false, '对象型 dst 此前能命中渲染 [object Object]');
  assert.strictEqual(validCacheRec({ ver: 2, src: 'hi', dst: 123 }), false);
  assert.strictEqual(validCacheRec({ ver: 2, src: 'hi', dst: '' }), false);
  assert.strictEqual(validCacheRec({ ver: 1, src: 'hi', dst: 'x' }), false);
  assert.strictEqual(validCacheRec(null), false);
  assert.strictEqual(JSON.stringify(plainCacheObj('abc')), '{}', '字符串缓存此前 flush 写回下标键');
  assert.strictEqual(JSON.stringify(plainCacheObj([1])), '{}');
  assert.strictEqual(JSON.stringify(plainCacheObj({ a: 1 })), '{"a":1}');
  assert.ok(src.includes('if (!validCacheRec(obj[k])) { delete obj[k]; continue; }'), 'flush 须清畸形盘上条目');
});
t('mutual loadState：history/diag/名单畸形形状归一化不抛错', async () => {
  const src = read('src/mutual.js');
  const seg = slice(src, 'function blankState()', 'function saveState()');
  const ctx = {
    sendBG: async () => ({ ok: true, data: {
      following: [1, 2], followers: 'x', history: 'not-array', diag: [1],
      lastScanAt: 'yesterday', lastCount: NaN, savedAt: '5' } }),
  };
  vm.createContext(ctx);
  vm.runInContext('let ST = null;\n' + seg + '\n;globalThis.__load = loadState; globalThis.__get = () => ST;', ctx);
  const st = await ctx.__load();
  assert.strictEqual(JSON.stringify(st.following), '{}');
  assert.strictEqual(JSON.stringify(st.followers), '{}');
  assert.strictEqual(JSON.stringify(st.history), '[]', 'history 非数组此前检测完成 unshift 抛错');
  assert.strictEqual(JSON.stringify(st.diag), '{}');
  assert.strictEqual(st.lastScanAt, 0);
  assert.strictEqual(st.lastCount, 0);
  st.history.unshift({ ts: 1 }); // 不抛错即恢复
});

console.log('\n== optional 权限降级 ==');
t('options ai/art PermPattern 去端口（Ollama localhost:11434 / 带端口中转）', () => {
  const src = read('src/options.js');
  const art = slice(src, '/* ART-PERM-PURE-START', '/* ART-PERM-PURE-END */');
  const ai = slice(src, '/* AI-PERM-PURE-START', '/* AI-PERM-PURE-END */');
  const ctx = { URL };
  vm.createContext(ctx);
  vm.runInContext(art + '\n' + ai + '\n;globalThis.__api = { artPermPattern, aiPermPattern };', ctx);
  assert.strictEqual(ctx.__api.aiPermPattern('http://localhost:11434/v1'), 'http://localhost/*');
  assert.strictEqual(ctx.__api.aiPermPattern('https://relay.example.com:8443/v1'), 'https://relay.example.com/*');
  assert.strictEqual(ctx.__api.aiPermPattern('https://api.deepseek.com'), 'https://api.deepseek.com/*');
  assert.strictEqual(ctx.__api.artPermPattern('https://example.com:8443/a.md'), 'https://example.com/*');
  assert.strictEqual(ctx.__api.aiPermPattern('not a url'), '');
  assert.ok(src.includes('} catch (e) { cb(false); }'), 'request 同步抛错不得假报已授权');
});
t('background hasHostPerm：contains 收到去端口 pattern、未授权如实回 false', async () => {
  const src = read('src/background.js');
  const seg = slice(src, 'async function hasHostPerm(url) {', '\n}\n') + '\n}';
  const seen = [];
  const ctx = { URL, chrome: { permissions: { contains: async (q) => { seen.push(q.origins[0]); return false; } } } };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__f = hasHostPerm;', ctx);
  assert.strictEqual(await ctx.__f('https://relay.example.com:8443/v1'), false);
  assert.strictEqual(seen[0], 'https://relay.example.com/*', '非法带端口 pattern 此前抛错被吞成已授权');
  assert.strictEqual(await ctx.__f('http://localhost:11434/v1'), false);
  assert.strictEqual(seen[1], 'http://localhost/*');
});

console.log('\n== 429 / 网络退避 ==');
function bgCtx(extra) {
  const ctx = Object.assign({
    AI_RETRY_MAX: 2,
    isRetryableStatus: (s) => [408, 429, 500, 502, 503, 504, 529].includes(Number(s)),
    parseRetryAfterMs: (v) => (v ? Math.min(15000, Number(v) * 1000) : 0),
    aiRetryDelayMs: () => 1,
    BRIDGE_BASE: 'https://xhelper.pages.dev',
    BRIDGE_KEY: 'xam_bridge_v1',
    BRAIN: () => null,
    hasHostPerm: async () => true,
    proAuthToken: async () => ({ token: 'tok' }),
    globalThis: null, AbortController, setTimeout, clearTimeout, URL,
  }, extra || {});
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  return ctx;
}
const resp = (status, body, retryAfter) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: (k) => (k === 'retry-after' ? (retryAfter || null) : null) },
  text: async () => JSON.stringify(body),
});
t('proFetch GET 429 后退避重试成功；POST 429 不重试（防重复计费）', async () => {
  const src = read('src/background.js');
  const seg = slice(src, 'async function proFetch(path, opts) {', 'async function handleProMessage(msg) {');
  let calls = 0;
  const ctx = bgCtx({ fetch: async () => { calls++; return calls === 1 ? resp(429, { ok: false }, '0') : resp(200, { ok: true, v: 1 }); } });
  vm.runInContext(seg + '\n;globalThis.__f = proFetch;', ctx);
  const r = await ctx.__f('/api/pro/status');
  assert.strictEqual(r.ok, true); assert.strictEqual(calls, 2, 'GET 429 应重试一次后成功');
  calls = 0;
  const ctx2 = bgCtx({ fetch: async () => { calls++; return resp(429, { ok: false, code: 'daily_quota_exceeded' }); } });
  vm.runInContext(seg + '\n;globalThis.__f = proFetch;', ctx2);
  const r2 = await ctx2.__f('/api/pro/ai/draft', { method: 'POST', body: {} });
  assert.strictEqual(r2.ok, false); assert.strictEqual(calls, 1, 'POST 生成 429 不自动重试');
});
t('proFetch GET 网络失败重试、重试耗尽回失败；PUT 502 重试', async () => {
  const src = read('src/background.js');
  const seg = slice(src, 'async function proFetch(path, opts) {', 'async function handleProMessage(msg) {');
  let calls = 0;
  const ctx = bgCtx({ fetch: async () => { calls++; if (calls < 3) throw new Error('Failed to fetch'); return resp(200, { ok: true }); } });
  vm.runInContext(seg + '\n;globalThis.__f = proFetch;', ctx);
  assert.strictEqual((await ctx.__f('/api/pro/sync')).ok, true);
  assert.strictEqual(calls, 3, 'GET 网络失败最多额外重试 2 次');
  calls = 0;
  const ctx2 = bgCtx({ fetch: async () => { calls++; return resp(502, { ok: false }); } });
  vm.runInContext(seg + '\n;globalThis.__f = proFetch;', ctx2);
  const r = await ctx2.__f('/api/pro/sync', { method: 'PUT', body: { a: 1 } });
  assert.strictEqual(r.ok, false); assert.strictEqual(calls, 3, 'PUT 502 重试耗尽（合计 3 次）不无限重试');
  calls = 0;
  const ctx3 = bgCtx({ fetch: async () => { calls++; return resp(404, { ok: false }); } });
  vm.runInContext(seg + '\n;globalThis.__f = proFetch;', ctx3);
  await ctx3.__f('/api/pro/status');
  assert.strictEqual(calls, 1, '404 非临时故障不重试');
});
t('bridgePush 仅 429 退避重试，500/网络不重试，401 清令牌', async () => {
  const src = read('src/background.js');
  const seg = slice(src, 'async function bridgePush(kind, payload) {', '\n/* 换仓事务标记');
  const mk = (seq) => {
    let calls = 0; const removed = [];
    const ctx = bgCtx({
      bridgeGetRecord: async () => ({ token: 'tok' }),
      bridgeFetchJson: async () => seq[Math.min(calls++, seq.length - 1)],
      chrome: { storage: { local: { remove: async (k) => { removed.push(k); } } } },
    });
    vm.runInContext(seg + '\n;globalThis.__f = bridgePush;', ctx);
    return { ctx, calls: () => calls, removed };
  };
  let m = mk([{ status: 429, retryAfterMs: 0 }, { status: 200 }]);
  assert.strictEqual((await m.ctx.__f('analytics', {})).ok, true);
  assert.strictEqual(m.calls(), 2, '429 应退避后重推');
  m = mk([{ status: 429, retryAfterMs: 0 }]);
  assert.strictEqual((await m.ctx.__f('analytics', {})).status, 429);
  assert.strictEqual(m.calls(), 3, '429 重试上限合计 3 次');
  m = mk([{ status: 500 }]);
  assert.strictEqual((await m.ctx.__f('analytics', {})).status, 500);
  assert.strictEqual(m.calls(), 1, '500 结果不明不自动重试');
  m = mk([{ status: 0, error: 'network' }]);
  await m.ctx.__f('analytics', {});
  assert.strictEqual(m.calls(), 1, '网络失败不自动重试');
  m = mk([{ status: 401 }]);
  const dead = await m.ctx.__f('analytics', {});
  assert.strictEqual(dead.dead, true);
  assert.strictEqual(JSON.stringify(m.removed), '[["xam_bridge_v1"]]');
});
t('AI BYOK 降级模型同走退避（onceWithRetry 共用）', () => {
  const src = read('src/background.js');
  assert.ok(src.includes('result = await onceWithRetry(model);'), '首发走 onceWithRetry');
  assert.ok(src.includes('result = await onceWithRetry(DEFAULT_MODEL);'),
    '模型失效降级此前 once(DEFAULT_MODEL) 绕过 429 退避');
  assert.ok(!src.includes('result = await once(DEFAULT_MODEL);'), '旧直发降级不应残留');
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
