'use strict';
/* 第十七轮 B：网络异常全链路回归。
 * 断网/超时/429/5xx/4xx 各出网点：不裸露 HTTP 码与英文原文（人话+下一步、
 * 三语）、POST 写操作不盲重试、429 有限退避/早停、超时真 abort 不挂死、
 * 空结果不覆盖已有缓存、loading 必收尾。mock fetch 真实执行切片。 */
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
const noRaw = (msg) => !/HTTP\s*\d{3}|http_\d|Failed to fetch|NetworkError|AbortError/.test(String(msg || ''));

console.log('\n== Pro/Grok 错误分类 ==');
const B = require('../src/ai-brain-core.js');
t('classifyProError：5xx 服务端故障（不误报网络）、429 限流/额度、404 待服务端，三语无裸码', () => {
  for (const st of [500, 502, 504]) {
    const c = B.classifyProError({ status: st });
    assert.strictEqual(c.code, 'server_error', st);
    assert.ok(c.zh.includes('服务端') && c.en && c.ja && noRaw(c.zh + c.en + c.ja));
  }
  const q = B.classifyProError({ status: 429 });
  assert.ok(/太频繁|额度/.test(q.zh) && noRaw(q.zh));
  assert.strictEqual(B.classifyProError({ status: 503 }).code, 'hosted_ai_not_configured', '503 待开通语义保留');
  assert.strictEqual(B.classifyProError({ status: 404 }).serverPending, true);
  assert.strictEqual(B.classifyProError({ code: 'timeout' }).code, 'timeout');
  assert.strictEqual(B.classifyProError({ code: 'network' }).code, 'network');
});
t('classifyGrokError：未知英文/状态码不直达，已人话化文案保留', () => {
  for (const msg of ['HTTP 500 Internal Server Error', 'Failed to fetch', 'jwt_http_401', 'network_error']) {
    const c = B.classifyGrokError({ error: msg });
    assert.ok(noRaw(c.zh) && !c.zh.includes(msg), msg + ' -> ' + c.zh);
  }
  const human = '未能开启私密对话。请打开 Grok，检查私密开关后重试';
  assert.strictEqual(B.classifyGrokError({ error: human, kind: 'private_unavailable' }).zh, human);
  assert.strictEqual(B.classifyGrokError({ kind: 'rate_limit' }).code, 'grok_rate_limited');
  assert.strictEqual(B.classifyGrokError({ kind: 'timeout' }).timedOut, true);
});

console.log('\n== bridge 配对/推送/自查文案 ==');
t('bridge-core pairErrorFor/pushErrorFor：429/5xx/其他 4xx 人话无状态码', () => {
  const src = read('src/bridge-core.js');
  const seg = slice(src, 'function pairErrorFor', '/* PURE:END */');
  const ctx = { t: (s) => s };
  vm.createContext(ctx);
  vm.runInContext('function t(s){return s;}\n' + seg + '\n;globalThis.__api={pairErrorFor,pushErrorFor};', ctx);
  const { pairErrorFor, pushErrorFor } = ctx.__api;
  for (const st of [429, 500, 502, 418]) {
    assert.ok(noRaw(pairErrorFor(st, '')), 'pair ' + st + ' ' + pairErrorFor(st, ''));
    assert.ok(noRaw(pushErrorFor(st, '').error), 'push ' + st);
  }
  assert.ok(pairErrorFor(429, '').includes('限流') && pushErrorFor(500, '').error.includes('本地数据不受影响'));
  assert.strictEqual(pushErrorFor(401, '').dead, true);
  assert.ok(pairErrorFor(0, '').includes('连不上'));
});
t('bridge.js 自查：状态码只挂字段、catch 映射人话', () => {
  const src = read('src/bridge.js');
  assert.ok(src.includes("e.status = r.status") && src.includes('function shadowErrText'));
  assert.ok(!src.includes("t('搜索建议接口请求失败（') + String"), '不再拼英文原文');
  assert.ok(src.includes('API_TIMEOUT = 20000'), '单请求 20s 封顶保留');
});

console.log('\n== background：BYOK 校验 / 榜单抓取（mock fetch）==');
function bgSliceCtx(fetchFn, extra) {
  const src = read('src/background.js');
  const seg = slice(src, 'function aiHttpHint(status) {', '/* ==================== X 榜单');
  const ctx = Object.assign({
    console, URL, AbortController, setTimeout, clearTimeout,
    t: (s) => s, L3: (zh) => zh,
    aiBaseOk: (b) => b, hasHostPerm: async () => true,
    permDeniedError: () => new Error('perm'),
    fetch: fetchFn,
  }, extra || {});
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__api={aiHttpHint,testLLM,redactKey};', ctx);
  return ctx.__api;
}
t('testLLM：401/429/500 不裸露状态码与英文原文，Key 不回显', async () => {
  for (const st of [401, 403, 404, 429, 500]) {
    const api = bgSliceCtx(async () => ({
      ok: false, status: st,
      text: async () => '{"error":{"message":"Invalid API key sk-secret123"}}',
      headers: { get: () => null },
    }));
    await assert.rejects(api.testLLM('https://api.example.com', 'sk-secret123'), (e) => {
      assert.ok(noRaw(e.message) && !e.message.includes('sk-secret123') && !/Invalid API/.test(e.message), st + ' ' + e.message);
      return true;
    });
  }
  const okApi = bgSliceCtx(async () => ({
    ok: true, status: 200, text: async () => '{"data":[{"id":"m1"}]}', headers: { get: () => null },
  }));
  assert.strictEqual(JSON.stringify((await okApi.testLLM('https://api.example.com', 'k')).models), '["m1"]');
});
t('callLLM 错误文案源头人话化（静态锁定）', () => {
  const src = read('src/background.js');
  assert.ok(src.includes('const err = new Error(aiHttpHint(r.status));'), 'HTTP 错误只给人话');
  assert.ok(!src.includes("'（HTTP ' + r.status"), '不再拼状态码+原文');
  assert.ok(src.includes("ee.body = redactKey(raw, cfg.key)"), '原文只挂内部 body');
  assert.ok(src.includes('超时不自动重试：服务端可能已生成并计费'), '超时/网络不重试口径保留');
});
function xrCtx(fetchFn, cache) {
  const src = read('src/background.js');
  const seg = slice(src, "const XR_CACHE_KEY", '\n}\n', );
  const full = src.slice(src.indexOf('const XR_CACHE_KEY'));
  const store = { xam_xrank_cache_v1: cache || {} };
  const ctx = {
    console, URL, AbortController, setTimeout, clearTimeout, Date, JSON, Promise, Map,
    t: (s) => s, L3: (zh) => zh, strictNumBg: (v) => Number(v),
    chrome: {
      permissions: { contains: async () => true },
      storage: { local: {
        get: async (ks) => Object.fromEntries(ks.map((k) => [k, store[k]])),
        set: async (o) => { Object.assign(store, o); },
      } },
    },
    fetch: fetchFn,
  };
  vm.createContext(ctx);
  vm.runInContext(full + '\n;globalThis.__api={xrFetch,xrGet};', ctx);
  return { api: ctx.__api, store };
}
t('xrFetch：429/500/断网/超时人话无裸码', async () => {
  const mk = (fetchFn) => xrCtx(fetchFn).api.xrFetch('https://xbangdan.com/hot.json', 'https://xbangdan.com/*', 'json');
  await assert.rejects(mk(async () => ({ ok: false, status: 429, headers: { get: () => null } })),
    (e) => noRaw(e.message) && e.message.includes('限流'));
  await assert.rejects(mk(async () => ({ ok: false, status: 502, headers: { get: () => null } })),
    (e) => noRaw(e.message) && e.message.includes('服务端'));
  await assert.rejects(mk(async () => { throw new TypeError('Failed to fetch'); }),
    (e) => noRaw(e.message) && e.message.includes('连不上'));
  await assert.rejects(mk(async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }),
    (e) => noRaw(e.message) && e.message.includes('超时'));
});
t('xrGet：200 空榜不覆盖已有缓存（stale 回退）、无缓存如实失败', async () => {
  const prev = { summary: { fetchedAt: Date.now() - 20 * 60000, data: { topics: [{ a: 1 }], rate: [1], views: [2] } } };
  const emptyFetch = async () => ({ ok: true, status: 200, headers: { get: () => null },
    text: async () => JSON.stringify({ topics: [], rate: [], views: [] }) });
  const { api, store } = xrCtx(emptyFetch, JSON.parse(JSON.stringify(prev)));
  const r = await api.xrGet('summary', 'words', true);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.stale, true, '空结果走 stale');
  assert.strictEqual(r.data.topics.length, 1, '旧数据保留');
  assert.strictEqual(store.xam_xrank_cache_v1.summary.data.topics.length, 1, '缓存未被空结果覆盖');
  const bare = xrCtx(emptyFetch, {});
  const r2 = await bare.api.xrGet('summary', 'words', true);
  assert.strictEqual(r2.ok, false); assert.ok(noRaw(r2.error));
});

console.log('\n== Grok / 收益 / inject 超时与早停（静态锁定）==');
t('grok-client：生成空闲30s+总85s真abort、流封顶1M、JWT/额度15s、错误无状态码', () => {
  const src = read('src/grok-client.js');
  assert.ok(src.includes('signal,\n    }).catch(fetchFailure(signal))'), '生成 POST 带 signal');
  assert.ok(src.includes('}, 30000)') && src.includes('}, 85000)'), '空闲/总时长封顶');
  assert.ok(src.includes('pending.length > 1000000') && src.includes('finalText.length > 1000000'), '流封顶');
  assert.ok((src.match(/timedSignal\(15000\)/g) || []).length >= 2, 'JWT/额度超时');
  assert.ok(!src.includes('Grok 请求失败（${status}）'), '不裸露状态码');
  assert.ok(src.includes("kind: 'timeout'"), 'abort 映射 timeout');
});
t('earnings-tap：重放/补齐/文章20s封顶、失败解锁、429不换通道', () => {
  const src = read('src/earnings-tap.js');
  assert.ok((src.match(/timedInit\(/g) || []).length >= 5, '各重放点带 signal');
  assert.ok(src.includes('backfillDone = false; ack(false'), '补齐失败解锁可重试');
  assert.ok(src.includes("reason: 'rate_limited'"), '429 早停');
});
t('inject：取关/作者/反查超时、关系链body看门狗、对标429早停+35s总时限', () => {
  const src = read('src/inject.js');
  assert.ok(src.includes("error: ok ? '' : (res.status === 429 ? 'rate_limited'"), '取关只回分类码');
  assert.ok(!src.includes("error: ok ? '' : (msg || 'HTTP '"), '取关不拼英文/状态码');
  assert.ok((src.match(/看门狗覆盖 body/g) || []).length >= 4, '四条关系链 body 纳入看门狗');
  assert.ok(src.includes('bmDeadline') && src.includes('bmExpired()'), '对标整链时限');
  assert.ok((src.match(/status === 429\) \{ finish\(\{ ok: false, status: 429/g) || []).length >= 4, '对标各阶段 429 早停');
});
t('content 书签：写POST仅429退避、失败分型提示', () => {
  const src = read('src/content.js');
  assert.ok(src.includes("(method !== 'GET' && e.status !== 429)"), '写操作结果不明不重发');
  assert.ok(src.includes('function bkErrToast'), '分型提示');
});
t('workbench bmErrorText：内部错误串不原样存显', () => {
  const src = read('src/workbench.js');
  const seg = slice(src, 'function bmErrorText(err) {', 'function bmApplyFetch');
  const ctx = { L3: (zh) => zh };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__f=bmErrorText;', ctx);
  const f = ctx.__f;
  for (const e of ['users_show_http_500 / timeline_http_503', 'timeline_Failed to fetch', 'http_502', 'fetch_failed']) {
    assert.ok(noRaw(f(e)) && !f(e).includes('users_show'), e + ' -> ' + f(e));
  }
  assert.ok(f('users_show_http_429').includes('限流'));
  assert.ok(f('timeout').includes('超时'));
});

console.log('\n== 文章导入 / 榜单面板 / 设置页 ==');
t('article-import fetchErrText：429/5xx/404/超时/断网/坏链接人话', () => {
  const src = read('src/article-import.js');
  const seg = slice(src, 'function fetchErrText(e, status) {', 'async function fetchAsFile');
  const ctx = { L3: (zh) => zh };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;globalThis.__f=fetchErrText;', ctx);
  const f = ctx.__f;
  assert.ok(f(null, 429).includes('限流') && noRaw(f(null, 429)));
  assert.ok(f(null, 500).includes('服务端') && noRaw(f(null, 500)));
  assert.ok(f(null, 404).includes('链接打不开'));
  const ab = new Error('aborted'); ab.name = 'AbortError';
  assert.ok(f(ab, 0).includes('超时') && noRaw(f(ab, 0)));
  assert.ok(f(new TypeError('Failed to fetch'), 0).includes('连不上'));
  assert.ok(f(new TypeError('Invalid URL'), 0).includes('连不上'));
  assert.ok(src.includes('reader.cancel()') && src.includes('out.length > 2000000'), '正文流式封顶');
});
t('x-rank：loading 20s收尾、空结果保留旧榜', () => {
  const src = read('src/x-rank.js');
  assert.ok(src.includes('var loadTimer = setTimeout') && src.includes('榜单加载超时'));
  assert.ok(src.includes('probeEmpty && hadData'), '空结果守卫');
});
t('options bridge：同步防连点、tabCmd 45s收尾', () => {
  const src = read('src/options.js');
  assert.ok(src.includes('let bridgeBusy = false'));
  assert.ok(src.includes('45000)'), 'tabCmd 超时兜底');
});

console.log('\n== 词典与边界 ==');
t('i18n en/ja 键数一致、新文案三语齐、旧 HTTP 键已清', () => {
  const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
  assert.strictEqual(Object.keys(en).length, Object.keys(ja).length);
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(ja).sort());
  for (const k of ['配对请求太频繁被限流：稍等片刻再点「配对」，不要连续点击', '榜单暂时没有数据，已保留上次缓存',
    '搜索接口请求失败：', '连不上 X，请检查网络后重试']) {
    assert.ok(en[k] && ja[k], k);
  }
  assert.ok(!('配对失败（HTTP ' in en) && !('同步失败（HTTP ' in en), '旧裸码键清除');
});
t('边界：版本未升、改动文件无 上游域名 请求、已删模块不带回', () => {
  assert.strictEqual(JSON.parse(read('manifest.json')).version, require('./helpers/version').EXPECTED_VERSION);
  for (const f of ['src/background.js', 'src/grok-client.js', 'src/inject.js', 'src/earnings-tap.js',
    'src/article-import.js', 'src/bridge.js', 'src/bridge-core.js', 'src/x-rank.js']) {
    const src = read(f);
    assert.ok(!/fetch\([^)]*upstream\.org/.test(src), f + ' 无 上游域名 请求');
    assert.ok(!/loading-dance/i.test(src), f + ' 无已删模块');
  }
});

Promise.all(pending).then(() => {
  console.log('\nnet round17b: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
});
