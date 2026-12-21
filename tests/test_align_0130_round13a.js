'use strict';
/* 0.1.30 第十三轮 A 区锁定：AiBrain 在 SW 未挂载修复。
 * 病灶：background.js 先 globalThis.window = globalThis shim，
 * ai-brain-core 纯逻辑版此前仅 typeof window === 'undefined' 时挂载、
 * 桥版要求 window + document，SW 内两条件皆不满足，AiBrain 永不
 * 挂载、BRAIN() 恒 null（引擎恒 custom、Pro 端点表恒空、错误英文码
 * 直出）。对照商店版 0.1.30 core/ai-brain.js 末尾无条件挂载口径，
 * 改按 document 分流：无 document 挂纯逻辑版，window + document
 * 挂桥版，重复加载不覆盖/不重复 arm/listener，纯版可升桥版。
 * 本测试锁三环境挂载 + i18n-sw 子集覆盖 + SW 冷唤醒首条消息。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === '1.9.281', '未升版');

/* ---- 静态守卫：旧 window 守卫已除、document 分流与桥版防重在位 ---- */
const brainSrc = read('src/ai-brain-core.js');
ok(!brainSrc.includes("if (typeof window === 'undefined') { root.XAM"),
  '旧纯版 window 守卫已除（SW shim 下永不挂载的病灶）');
ok(brainSrc.includes("if (typeof document === 'undefined' && !root.XAM.AiBrain) root.XAM.AiBrain = api;"),
  '无 document 挂纯逻辑版（SW/Node）');
ok(brainSrc.includes("typeof root.XAM.AiBrain.callGrok === 'function'"),
  '桥版以 callGrok 判已挂载（纯版可升级、桥版不重复 arm/listener）');
ok(brainSrc.includes('if (typeof module !== \'undefined\' && module.exports) module.exports = api;'),
  'Node module.exports 不变');
ok(read('src/background.js').includes('round13a：ai-brain-core 挂载修复前'),
  'background BRAIN 消费点行为变更已注释标注');

const PURE_KEYS = ['normalizeEngine', 'resolveEngine', 'providerIdOf', 'isEngineReady',
  'parseGrokCreditsConfig', 'grokQuotaModel', 'classifyProError', 'classifyGrokError',
  'errorText', 'buildSyncPayload', 'applySyncPayload', 'syncReducer', 'syncStripModel',
  'normalizeDailyQuota', 'normalizePacks', 'normalizeTrial', 'isSharePostUrl',
  'canStartPrivateChat', 'privateChatError', 'createBrain'];
const BRIDGE_KEYS = ['callGrok', 'refreshGrokQuota', 'readGrokQuota', 'warmupGrok', 'grokNonce'];

/* ---- 环境一：SW（window shim、无 document），按 importScripts 顺序载 i18n-sw + ai-brain ---- */
function swCtx() {
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, URL,
    crypto: require('crypto').webcrypto, navigator: { language: 'en-US', languages: ['en-US'] } };
  ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext('globalThis.window = globalThis;', ctx); // background.js:8 shim
  return ctx;
}
const sw = swCtx();
ok(vm.runInContext("typeof document === 'undefined' && window === globalThis", sw) === true,
  'SW 模拟前提：有 window shim、无 document');
vm.runInContext(read('src/i18n-sw.js'), sw, { filename: 'i18n-sw.js' });
vm.runInContext(brainSrc, sw, { filename: 'ai-brain-core.js' });
const swBrain = sw.XAM && sw.XAM.AiBrain;
ok(!!swBrain, 'SW 内 AiBrain 已挂载（修复前为 undefined）');
for (const k of PURE_KEYS) ok(typeof swBrain[k] === 'function', 'SW 纯版含 ' + k);
for (const k of BRIDGE_KEYS) ok(!(k in swBrain), 'SW 纯版不带桥函数 ' + k);
ok(swBrain.normalizeEngine('grok') === 'grok' && swBrain.normalizeEngine('pro') === 'pro',
  'SW normalizeEngine 认 grok/pro（修复前 readEngineMode 恒 custom）');
ok(swBrain.resolveEngine({ aiEngineMode: 'pro' }) === 'pro', 'SW resolveEngine 读 settings');
ok(swBrain.PRO_API_BASE === 'https://xhelper.pages.dev' &&
   swBrain.PRO_ENDPOINTS.status === '/api/pro/status' &&
   swBrain.PRO_ENDPOINTS.generate === '/api/pro/ai/draft',
  'SW Pro 端点表非空且指向 xhelper.pages.dev（不接 xguru.org）');
const clsEn = swBrain.errorText(swBrain.classifyProError({ code: 'missing_pro_token' }), 'en');
ok(clsEn !== 'missing_pro_token' && /Pro/.test(clsEn), 'SW Pro 错误走 errorText 英文文案非英文码直出');
const clsJa = swBrain.errorText(swBrain.classifyGrokError({ kind: 'rate_limit' }), 'ja');
ok(clsJa !== 'grok_rate_limited' && clsJa.length > 5, 'SW Grok 错误走 errorText 日文文案');
vm.runInContext(brainSrc, sw, { filename: 'ai-brain-core.js' });
ok(sw.XAM.AiBrain === swBrain, 'SW 重复加载不覆盖已挂载纯版（保身份）');

/* createBrain 的 tt 通道在 SW 内经 i18n-sw 生效（en 译文非中文原文） */
async function swBrainChecks() {
  sw.XAM.I18n.setLang('en');
  const r = await swBrain.createBrain({}).generate('hi', { engine: 'grok' });
  ok(r.ok === false && r.code === 'engine_unavailable' && r.error === 'X Grok client unavailable',
    'SW createBrain tt 键经 i18n-sw 译出 en');
}

/* ---- 环境二：Node（module.exports 不变，且与全局挂载同体） ---- */
delete globalThis.XAM;
delete require.cache[require.resolve('../src/ai-brain-core.js')];
const nodeApi = require('../src/ai-brain-core.js');
for (const k of PURE_KEYS) ok(typeof nodeApi[k] === 'function', 'Node exports 含 ' + k);
for (const k of BRIDGE_KEYS) ok(!(k in nodeApi), 'Node exports 不带桥函数 ' + k);
ok(globalThis.XAM && globalThis.XAM.AiBrain === nodeApi, 'Node 全局挂载与 module.exports 同体（原口径不变）');
delete globalThis.XAM;

/* ---- 环境三：content（window + document）桥版 + 重复加载防重 + 纯版升桥版 ---- */
function contentCtx(withDoc) {
  const posts = [], listeners = [];
  const ctx = { console, setTimeout, clearTimeout, URL,
    crypto: require('crypto').webcrypto,
    location: { origin: 'https://x.com' },
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: () => {} } } },
    postMessage: (m) => posts.push(m),
    addEventListener: (t, f) => { if (t === 'message') listeners.push(f); } };
  if (withDoc) ctx.document = {};
  ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  return { ctx, posts, listeners };
}
async function contentChecks() {
  const { ctx, posts, listeners } = contentCtx(true);
  vm.runInContext(brainSrc, ctx, { filename: 'ai-brain-core.js' });
  const bridge = ctx.XAM && ctx.XAM.AiBrain;
  ok(!!bridge, 'content AiBrain 已挂载');
  for (const k of PURE_KEYS) ok(typeof bridge[k] === 'function', 'content 桥版含纯逻辑 ' + k);
  for (const k of BRIDGE_KEYS) ok(typeof bridge[k] === 'function', 'content 桥版含 ' + k);
  ok(bridge.GROK_QUOTA_KEY === 'xam_grok_quota_v1', 'content 桥版 GROK_QUOTA_KEY 不变');
  ok(posts.length === 1 && posts[0].source === 'xam:grok-arm' && !!posts[0].nonce,
    'content 首次加载 arm 一次');
  ok(listeners.length === 1, 'content 首次加载 message listener 一个');
  const nonce = bridge.grokNonce();
  ok(nonce === posts[0].nonce, 'grokNonce 与 arm 口令一致');
  const postsAfterNonce = posts.length;
  vm.runInContext(brainSrc, ctx, { filename: 'ai-brain-core.js' });
  ok(ctx.XAM.AiBrain === bridge, 'content 重复加载不覆盖已挂载桥版');
  ok(posts.length === postsAfterNonce && listeners.length === 1,
    'content 重复加载不重复 arm/listener');
  ok(bridge.grokNonce() === nonce, 'content 重复加载 nonce 不变（first-arm-wins）');

  /* callGrok 往返：req 带 nonce，done 回显 nonce 才 resolve */
  const before = posts.length;
  const p = bridge.callGrok('hello', { timeoutMs: 5000 });
  const req = posts.slice(before).find((m) => m.source === 'xam:grok-req');
  ok(!!req && req.nonce === nonce && req.prompt === 'hello', 'callGrok 发 req 带 nonce');
  listeners[0]({ source: vm.runInContext('window', ctx), origin: 'https://x.com',
    data: { source: 'xam:grok-done', id: req.id, nonce, ok: true, text: 'draft' } });
  const done = await p;
  ok(done.ok === true && done.text === 'draft' && done.engine === 'grok', 'callGrok done 往返 resolve');

  /* 纯版先挂（无 document）→ document 出现后重载升级桥版，只 arm/listener 一次 */
  const up = contentCtx(false);
  vm.runInContext(brainSrc, up.ctx, { filename: 'ai-brain-core.js' });
  ok(!!up.ctx.XAM.AiBrain && !('callGrok' in up.ctx.XAM.AiBrain), '升级前为纯版');
  up.ctx.document = {};
  vm.runInContext(brainSrc, up.ctx, { filename: 'ai-brain-core.js' });
  ok(typeof up.ctx.XAM.AiBrain.callGrok === 'function' &&
     typeof up.ctx.XAM.AiBrain.grokNonce === 'function', '纯版重载升级为桥版');
  ok(up.posts.filter((m) => m.source === 'xam:grok-arm').length === 1 && up.listeners.length === 1,
    '升级只 arm/listener 一次');
  const upgraded = up.ctx.XAM.AiBrain;
  delete up.ctx.document; // 反向：桥版已挂后无 document 重载不降级
  vm.runInContext(brainSrc, up.ctx, { filename: 'ai-brain-core.js' });
  ok(up.ctx.XAM.AiBrain === upgraded && typeof up.ctx.XAM.AiBrain.callGrok === 'function',
    '桥版不被无 document 重载降级覆盖');
}

/* ---- i18n-sw 30 键子集覆盖挂载后实际用键（无需补键，round12 守卫口径） ---- */
function i18nChecks() {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(read('src/i18n-sw.js'), ctx);
  const { EN, JA } = ctx.XAM.I18n;
  ok(Object.keys(EN).length === 30 && Object.keys(JA).length === 30, 'i18n-sw 子集仍 30 键（未扩面）');
  /* ai-brain createBrain tt 七键（Grok 调用失败与 background 共用）+
   * background 新可达路径 t 两键；classify/errorText 与 L3 为内联三语不查词典 */
  const usedKeys = ['当前页面无法访问 X Grok', '当前环境不支持 Pro 云端', '当前环境不支持自定义 API',
    'AI 返回格式异常', 'Grok 调用失败', 'API 调用失败', 'AI 调用失败', 'Grok 生成失败'];
  for (const k of usedKeys) {
    ok(k in EN && k in JA && EN[k] !== k && JA[k] !== k, 'i18n-sw 子集覆盖实际用键: ' + k);
  }
}

/* ---- 冷唤醒：vm 全量载 background.js（importScripts 真顺序），首条消息不丢 ---- */
async function coldWakeChecks() {
  const store = { xam_settings_v1: { lang: 'en', aiEngineMode: 'grok' },
    xam_bridge_v1: { token: 'test-token' } };
  const listeners = { onMessage: [], onInstalled: [], onUpdateAvailable: [],
    onConnect: [], onAlarm: [], onStartup: [], storageChanged: [] };
  const ev = (arr) => ({ addListener: (f) => arr.push(f) });
  const area = {
    get: (keys, cb) => { const r = {}; for (const k of [].concat(keys)) if (k in store) r[k] = store[k];
      if (cb) { cb(r); return undefined; } return Promise.resolve(r); },
    set: (obj, cb) => { Object.assign(store, obj); if (cb) cb(); return Promise.resolve(); },
    remove: (keys, cb) => { for (const k of [].concat(keys)) delete store[k];
      if (cb) cb(); return Promise.resolve(); },
  };
  const tabMsgs = [];
  const chrome = {
    runtime: { id: 'test-ext-id', lastError: null,
      onMessage: ev(listeners.onMessage), onInstalled: ev(listeners.onInstalled),
      onUpdateAvailable: ev(listeners.onUpdateAvailable), onConnect: ev(listeners.onConnect),
      onStartup: ev(listeners.onStartup),
      getURL: (p) => 'chrome-extension://test-ext-id/' + p,
      getManifest: () => ({ version: '1.9.279' }),
      getPlatformInfo: (cb) => cb && cb({}), openOptionsPage: (cb) => cb && cb(), reload: () => {} },
    storage: { local: area, session: area, onChanged: ev(listeners.storageChanged) },
    alarms: { onAlarm: ev(listeners.onAlarm), create: () => {}, get: (nm, cb) => cb && cb(null), clear: () => {} },
    permissions: { contains: async () => true },
    tabs: { create: (o, cb) => cb && cb({ id: 1 }),
      sendMessage: (id, msg, cb) => { tabMsgs.push(msg);
        cb && cb({ ok: false, code: 'rate_limit', kind: 'rate_limit' }); },
      query: async () => [], get: async () => null, update: async () => {}, remove: async () => {} },
  };
  const fetchCalls = [];
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, URL,
    TextEncoder, TextDecoder, AbortController, atob, btoa, chrome,
    crypto: require('crypto').webcrypto,
    navigator: { language: 'en-US', languages: ['en-US'] },
    fetch: async (url, opts) => { fetchCalls.push({ url, opts });
      return { ok: false, status: 404,
        text: async () => JSON.stringify({ ok: false, error: 'endpoint_missing' }) }; } };
  ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  ctx.importScripts = (...files) => {
    for (const f of files) vm.runInContext(read('src/' + f), ctx, { filename: f });
  };
  vm.runInContext(read('src/background.js'), ctx, { filename: 'background.js' });

  /* 初始求值期同步挂载 + 监听齐全（冷唤醒首条消息不丢的前提） */
  ok(!!(ctx.XAM && ctx.XAM.AiBrain) && typeof ctx.XAM.AiBrain.classifyProError === 'function',
    '冷唤醒 AiBrain 同步挂载');
  ok(listeners.onMessage.length === 3, '冷唤醒 onMessage 监听齐全（3）');
  ok(listeners.onInstalled.length >= 2 && listeners.onConnect.length === 1 &&
     listeners.onAlarm.length === 1 && listeners.onStartup.length === 1,
    '冷唤醒 onInstalled/onConnect/onAlarm/onStartup 监听齐全');
  ok((ctx.XAM.bgHandlers || []).length === 2, '冷唤醒新模块 bgHandlers 已注册（2，xbti 已移除）');
  ok(ctx.XAM.I18n.getLang() === 'en', '冷唤醒 i18n 语言已按 settings 生效');

  const sender = { id: 'test-ext-id', frameId: 0, url: 'https://x.com/home', tab: { id: 7, windowId: 1 } };
  const dispatch = (msg) => new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve({ __timeout: true }); } }, 3000);
    const send = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    const rets = listeners.onMessage.map((f) => { try { return f(msg, sender, send); }
      catch (e) { return 'ERR:' + e.message; } });
    ok(rets[0] === true, '首条/相关消息被主监听器接住（return true 异步回包）: ' + msg.type);
  });

  /* 首条消息即 Pro 状态：端点表生效、真发 xhelper 请求、404 走三语降级文案 */
  const st = await dispatch({ type: 'xam_pro_status' });
  ok(!st.__timeout && st.ok === false && st.code === 'endpoint_missing' && st.serverPending === true,
    '首条 xam_pro_status 不丢且 endpoint_missing 降级');
  ok(st.error !== 'endpoint_missing' && /Pro/.test(st.error),
    '首条消息错误文案走 errorText 英文而非英文码直出');
  ok(fetchCalls.length === 1 && fetchCalls[0].url === 'https://xhelper.pages.dev/api/pro/status',
    'Pro 状态请求打到 xhelper.pages.dev 真端点（修复前端点表恒空）');
  ok(fetchCalls[0].opts.headers.Authorization === 'Bearer test-token',
    'Pro 请求带配对令牌头（仅 background 内）');

  /* packs：主端点 404 后降级公开预览目录（normalizePacks 消费点） */
  const packs = await dispatch({ type: 'xam_pro_packs' });
  ok(packs.ok === false && packs.code === 'endpoint_missing', 'packs 双端点缺失诚实降级不假造');
  ok(fetchCalls.some((c) => c.url === 'https://xhelper.pages.dev/api/pro/packs') &&
     fetchCalls.some((c) => c.url === 'https://xhelper.pages.dev/api/packs/preview'),
    'packs 先主端点后公开预览端点');
  ok(fetchCalls.every((c) => c.url.startsWith('https://xhelper.pages.dev/')),
    '全部 Pro 请求只打 xhelper.pages.dev（不接 xguru.org）');

  /* trial 提交坏链接：isSharePostUrl 门禁生效（修复前 B 空恒 bad_post_url 同码，
   * 此处锁好链接能过门禁真发请求，证明 B 已挂载） */
  const bad = await dispatch({ type: 'xam_pro_trial_submit', postUrl: 'https://example.com/x' });
  ok(bad.ok === false && bad.code === 'bad_post_url', 'trial 坏链接被 isSharePostUrl 拦下');
  const good = await dispatch({ type: 'xam_pro_trial_submit',
    postUrl: 'https://x.com/someone/status/123456' });
  ok(good.ok === false && good.code === 'endpoint_missing' &&
     fetchCalls.some((c) => c.url === 'https://xhelper.pages.dev/api/pro/trial/share'),
    'trial 好链接过门禁真发请求（B 已挂载实证）');

  /* Grok 引擎（settings 选 grok、无 payload.engine）：resolveEngine 生效，
   * 经 sender tab 调内容脚本，classifyGrokError 三语文案回传 */
  const grok = await dispatch({ type: 'xam_ai', payload: { system: '', user: 'hi' } });
  ok(tabMsgs.length === 1 && tabMsgs[0].type === 'xam_grok_generate',
    'Grok 引擎路径可达（修复前恒 custom 走 BYOK）');
  ok(grok.ok === false && grok.code === 'grok_rate_limited' && grok.degradeTo === 'pro' &&
     grok.error === 'Grok usage limit reached. Please try again later.',
    'Grok 失败 classify+errorText 英文文案与 degradeTo 生效');

  /* Pro 引擎（payload.engine=pro）：normalizeEngine + callProHosted 可达 */
  const pro = await dispatch({ type: 'xam_ai', payload: { engine: 'pro', system: '', user: 'hi' } });
  ok(pro.ok === false && pro.code === 'endpoint_missing' && pro.degradeTo === 'grok' &&
     fetchCalls.some((c) => c.url === 'https://xhelper.pages.dev/api/pro/ai/draft'),
    'Pro 引擎路径可达且降级文案/方向生效');
}

(async () => {
  await swBrainChecks();
  await contentChecks();
  i18nChecks();
  await coldWakeChecks();
  console.log('round13a AiBrain SW mount: ' + n + ' pass, 0 fail');
})().catch((e) => { console.error(e); process.exit(1); });
