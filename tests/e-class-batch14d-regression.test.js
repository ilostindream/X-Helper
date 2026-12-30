/* E 类切除第十四批轨D 回归：AI/注入/后台簇十一文件商店版表达段
 * 自有重写后口径不变。纯核直接 require 真执行，DOM/监听段用源码
 * 切片 + 假 DOM 真执行，不是静态扫描；改前金标准 fixture 50 键
 * 逐字对照一致（见交付报告）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { const r = fn(); if (r && r.then) return r.then(() => { pass++; console.log('  ✓ ' + name); }, (e) => { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } return Promise.resolve(); };
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
function extractFn(code, name) {
  let i = code.indexOf('function ' + name + '(');
  assert.ok(i >= 0, name);
  if (code.slice(Math.max(0, i - 6), i) === 'async ') i -= 6;
  let d = 0;
  for (let k = code.indexOf('{', i); k < code.length; k++) {
    if (code[k] === '{') d++;
    else if (code[k] === '}' && --d === 0) return code.slice(i, k + 1);
  }
  throw new Error(name);
}
function slice(code, a, b) {
  const s = code.indexOf(a), e = code.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return code.slice(s, e);
}
const run = (code, sb) => { vm.runInNewContext(code, sb); return sb; };

const pending = [];
const test = (name, fn) => pending.push(ok(name, fn));

test('ai-brain-core：引擎就绪表/额度 proto/错误分类表/转私密判定', async () => {
  const B = require('../src/ai-brain-core.js');
  assert.deepStrictEqual(
    [['grok', {}], ['pro', {}], ['pro', { paired: 1 }], ['custom', {}],
     ['custom', { hasCustomKey: 1 }], ['custom', { aiBaseUrl: ' https://x ' }],
     ['custom', { aiBaseUrl: '  ' }]].map(([e, c]) => B.isEngineReady(e, c)),
    [true, false, true, false, true, true, false]);
  const varint = (n) => { const a = []; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 0x80; a.push(b); } while (n); return a; };
  const lenField = (f, bytes) => [(f << 3) | 2, ...varint(bytes.length), ...bytes];
  const tsSub = (sec) => [(1 << 3) | 0, ...varint(sec)];
  const floatField = (f, v) => { const buf = Buffer.alloc(4); buf.writeFloatLE(v); return [(f << 3) | 5, ...buf]; };
  const frame = (cfg) => { const payload = lenField(1, cfg); return Buffer.from([0, 0, 0, 0, payload.length, ...payload]).toString('base64'); };
  assert.deepStrictEqual(
    B.parseGrokCreditsConfig(frame([...floatField(1, 37.6), ...lenField(4, tsSub(1767225600)), ...lenField(5, tsSub(1767830400))])),
    { ok: true, usedPct: 38, remainingPct: 62, periodStartMs: 1767225600000, resetAtMs: 1767830400000 });
  // 无 usedPct 但有周期时间戳按 0% 已用；兜底周期字段同口径
  assert.strictEqual(B.parseGrokCreditsConfig(frame([...lenField(4, tsSub(1767225600))])).usedPct, 0);
  assert.strictEqual(B.parseGrokCreditsConfig(frame([...lenField(8, [...lenField(2, tsSub(1767225600))])])).periodStartMs, 1767225600000);
  assert.deepStrictEqual(B.parseGrokCreditsConfig(frame([...floatField(1, 150)])), { ok: false });
  // 准备步骤优先于 kind；显式 kind 不被 needWarmup 抢分类
  assert.strictEqual(B.classifyGrokError({ preparationStep: 'account', kind: 'network' }).code, 'identity');
  assert.strictEqual(B.classifyGrokError({ preparationStep: 'private_state' }).kind, 'private_state');
  assert.strictEqual(B.classifyGrokError({ kind: 'network', needWarmup: true }).code, 'grok_network');
  assert.strictEqual(B.classifyGrokError({ kind: 'invalid_response' }).zh, 'Grok 生成失败，请稍后重试');
  assert.strictEqual(B.classifyGrokError({ error: '未检测到登录会话' }).zh, '未检测到登录会话');
  assert.strictEqual(B.privateChatError('rate_limit', 'en'), 'Grok usage limit reached. Please try again later.');
  assert.ok(B.privateChatError('', 'ja', 'fill').includes('送信'));
  const F = (op, status, extra) => Object.assign({ op, stage: 'prepare', status }, extra);
  assert.strictEqual(B.canStartPrivateChat({ kind: 'bundle_not_ready',
    apiFailures: [{ op: 'GrokResponse', status: 404 }, F('GrokBootstrap', 0, { reason: 'bundle_not_ready' })] }), true);
  assert.strictEqual(B.canStartPrivateChat({ kind: 'bundle_not_ready',
    apiFailures: [{ op: 'GrokResponse', status: 500 }, F('GrokBootstrap', 0, { reason: 'bundle_not_ready' })] }), false);
  const brain = B.createBrain({ callCustom: async () => { throw new Error(''); } });
  assert.strictEqual((await brain.generate('p', { engine: 'custom' })).error, 'API 调用失败');
});

test('insight-core：势能分权重表/流速分档/样本摘录', () => {
  const I = require('../src/insight-core.js');
  const NOW = 1767225600000;
  const sc = I.scoreTweet({ views: 50000, likes: 1000, retweets: 300, replies: 100, bookmarks: 400, createdAt: NOW - 3600000 }, NOW);
  assert.deepStrictEqual([sc.score, sc.velocity, sc.ageHours], [74, 50000, 1]);
  // 显式 retweets=0 不被 reposts 别名覆盖
  const sc2 = I.scoreTweet({ views: 2000, likes: 50, retweets: 0, reposts: 99, replies: 20, bookmarks: 1, createdAt: NOW - 3600000 }, NOW);
  assert.strictEqual(sc2.score, I.scoreFromCounts({ velocity: 2000, views: 2000, likes: 50, rts: 0, replies: 20, bookmarks: 1 }).score);
  assert.deepStrictEqual([0, 999, 1000, 10000, -5, 'x'].map((v) => I.classifyVelocity(v)),
    ['sprout', 'sprout', 'surging', 'viral', 'sprout', 'sprout']);
  assert.strictEqual(I.tierLabel('viral', 'ja'), 'バズ級');
  const dna = I.extractDna([{ id: 'a', text: 'line1\r\nline2  \n\n\n\nline3 ' + 'x'.repeat(300),
    impressions: 5000, createdAt: NOW - 1000 }], NOW);
  assert.ok(dna.samples[0].text.startsWith('line1\nline2\n\nline3'));
  assert.ok(!dna.samples[0].text.includes('\r'));
});

test('settings：handle 统一归一/巡检迁移表/频率三档', () => {
  const SET = require('../src/settings.js');
  const pick = (s) => [s.replyReviewWindowHours, s.replyReviewBatchLimit, s.replyReviewFreq, s.selfHandle, s.replyReviewVoiceHandle];
  assert.deepStrictEqual(pick(SET.normSettings({ replyReviewWindowHours: 24, replyReviewBatchLimit: 5 })), [12, 10, 'normal', '', '']);
  assert.deepStrictEqual(pick(SET.normSettings({ replyReviewWindowHours: 24, replyReviewBatchLimit: 5, replyReviewDefaultsVersion: 2, replyReviewFreq: 'high' })), [24, 5, 'high', '', '']);
  assert.strictEqual(SET.normSettings({ selfHandle: 'https://x.com/Stone_1?x=1' }).selfHandle, 'stone_1');
  assert.strictEqual(SET.normSettings({ selfHandle: 'elon@musk' }).selfHandle, '');
  assert.strictEqual(SET.normSettings({ replyReviewVoiceHandle: '@https://twitter.com/Alice/' }).replyReviewVoiceHandle, 'alice');
  const cf = SET.normSettings({ contentFilter: { whitelistHandles: ['https://x.com/Jack', '@jack', 'bad handle!', 123, 'ok_1'] } });
  assert.deepStrictEqual(cf.contentFilter.whitelistHandles, ['jack', 'ok_1']);
  assert.strictEqual(SET.normSettings({ replyReviewFreq: 'bogus' }).replyReviewFreq, 'normal');
});

test('tip：合成事件守卫/Esc 放行判定/拖拽不弹', () => {
  const listeners = {};
  const mkEl = () => ({ nodeType: 1, attrs: {}, style: { setProperty() {} },
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    children: [], offsetWidth: 200, offsetHeight: 40,
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    querySelector(sel) { return this.children.find((c) => ('.' + c.className) === sel) || null; },
    getBoundingClientRect() { return { left: 100, top: 100, width: 50, bottom: 120 }; },
    closest() { return this._tipEl || null; }, contains(n) { return n === this._child; },
    focus(o) { this.focused = o; } });
  const body = mkEl();
  const timers = [];
  const sb = { console, document: { readyState: 'complete', body, documentElement: mkEl(),
      createElement: () => mkEl(), querySelectorAll: () => [],
      addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); } },
    window: { innerWidth: 1000, innerHeight: 800, addEventListener() {} },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].dead = true; },
    MutationObserver: undefined };
  run(src('tip.js'), sb);
  const tipEl = mkEl(); tipEl.attrs['data-xam-tip'] = 'hello'; tipEl.isConnected = true;
  const target = mkEl(); target._tipEl = tipEl;
  const fire = (t, e) => (listeners[t] || []).forEach((f) => f(e));
  fire('mouseover', { isTrusted: false, target });
  fire('mouseover', { isTrusted: true, buttons: 1, target });
  assert.strictEqual(timers.length, 0);
  fire('mouseover', { isTrusted: true, buttons: 0, target });
  timers.filter((t) => !t.dead).forEach((t) => t.f());
  const node = body.children[0];
  assert.ok(node.classList.contains('on') && node.children[0].textContent === 'hello');
  fire('keydown', { key: 'Escape', isTrusted: true, isComposing: true });
  fire('keydown', { key: 'Escape', isTrusted: false });
  assert.ok(node.classList.contains('on'));
  fire('keydown', { key: 'Escape', isTrusted: true });
  assert.ok(!node.classList.contains('on') && tipEl.focused);
  sb.window.XamTip.show(tipEl);
  fire('click', { isTrusted: false });
  assert.ok(node.classList.contains('on'));
  fire('click', { isTrusted: true });
  assert.ok(!node.classList.contains('on'));
});

test('grok-client：失败链记账分类不变', async () => {
  const code = src('grok-client.js');
  const sb = run(extractFn(code, 'grokTrace') + '\nthis.__f=grokTrace;', { console });
  const scrub = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === 'elapsedMs' ? 0 : v)));
  let tr = sb.__f();
  await tr.request('GrokResponse', 'POST', async () => ({ ok: false, status: 404 }));
  await tr.request('GrokResponse', 'POST', async () => { throw Object.assign(new Error('x'), { kind: 'bundle_not_ready' }); }).catch(() => 0);
  assert.deepStrictEqual(scrub(tr.finish(false)).apiFailures.map((f) => [f.op, f.status, f.stage, f.reason || '']),
    [['GrokResponse', 404, 'http', ''], ['GrokBootstrap', 0, 'prepare', 'bundle_not_ready']]);
  tr = sb.__f();
  await tr.request('GrokAccount', 'GET', async () => { throw Object.assign(new Error('n'), { kind: 'network' }); }).catch(() => 0);
  assert.deepStrictEqual(scrub(tr.finish(false)).apiFailures.map((f) => [f.stage, f.reason]), [['network', 'network']]);
  tr = sb.__f();
  await tr.request('GrokCredits', 'POST', async () => ({ ok: true, status: 200 }));
  assert.deepStrictEqual(scrub(tr.finish(false)).apiFailures.map((f) => [f.stage, f.reason]), [['decode', 'invalid_response']]);
});

test('inject：host 门/路由通知/card 媒体/模板表/点赞模板/紧凑计数/paste 守卫', () => {
  const code = src('inject.js');
  const sb = run(slice(code, '  const API_RE', '  const MAX_DEPTH')
    + '\nthis.__api={parseXUrl:(u)=>{const r=parseXUrl(u);return r?r.href:null;},worth,isNotifRest};',
    { console, URL, location: { origin: 'https://x.com' } });
  assert.strictEqual(sb.__api.parseXUrl('https://evil.example/i/api/graphql/a/Home'), null);
  assert.strictEqual(sb.__api.worth('https://x.com/i/api/graphql/a/Home'), true);
  assert.strictEqual(sb.__api.worth('https://evil.example/i/api/graphql/a/Home'), false);
  assert.strictEqual(sb.__api.isNotifRest('/i/api/2/notifications/all.json'), true);
  const posts = []; const loc = { pathname: '/home', origin: 'https://x.com' };
  const sb2 = run('let lastEmittedPath="/home"; const ROUTE_MSG="__XAM_ROUTE__";\n'
    + extractFn(code, 'notifyRouteChange') + '\nthis.__f=notifyRouteChange;',
    { console, location: loc, window: { postMessage: (m, o) => posts.push([m.pathname, o]) } });
  loc.pathname = '/explore';
  sb2.__f({ isTrusted: false }); sb2.__f(); sb2.__f();
  assert.deepStrictEqual(posts, [['/explore', 'https://x.com']]);
  const sb3 = run('const capG=(s,n)=>String(s||"").slice(0,n);\n'
    + slice(code, '  function cardMediaOf(t) {', '  function mediaOf(L, t) {') + '\nthis.__f=cardMediaOf;', { console });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sb3.__f({ card: { legacy: { name: 'player', binding_values: {
    player_url: { string_value: 'https://v' }, content_duration_seconds: { string_value: '42' },
    player_image_original: { image_value: { url: 'https://img/p.jpg', width: 10, height: 20 } } } } } }))),
    [{ t: 'video', thumb: 'https://img/p.jpg', u: '', alt: '', dur: 42, w: 10, h: 20 }]);
  const auths = [];
  const sb4 = run('let mutTpl="",mutFanTpl="",mutFolTpl="",mutUserTpl="",mutRepTpl="",mutTwTpl="",capturedAboutQueryId="";'
    + 'const xamRelayTpls={}; const mutAuth=(h)=>__auths.push(h);\n'
    + extractFn(code, 'mutObserve')
    + '\nthis.__f=mutObserve; this.__s=()=>({mutTpl,mutFanTpl,mutFolTpl,mutRepTpl,mutTwTpl,capturedAboutQueryId,xamRelayTpls});',
    { console, __auths: auths });
  sb4.__f('https://x.com/i/api/graphql/q1/Following?x=1', { headers: { a: 1 } });
  sb4.__f('https://x.com/i/api/graphql/q2/Followers', null);
  sb4.__f('https://x.com/i/api/graphql/q4/UserTweetsAndReplies', null);
  sb4.__f('https://x.com/i/api/graphql/q5/AboutAccountQuery', null);
  const st = sb4.__s();
  assert.ok(st.mutTpl.includes('Following') && st.mutFanTpl.includes('Followers')
    && st.mutFolTpl.includes('Followers') && st.mutRepTpl.includes('Replies')
    && st.mutTwTpl === '' && st.capturedAboutQueryId === 'q5');
  assert.deepStrictEqual(auths[0], { a: 1 });
  const sb5 = run(slice(code, '  const ALLOWED_X_HOSTS', '  const worth')
    + 'let capturedFavoriteTweet=null;\n' + extractFn(code, 'captureFavoriteTweetOp')
    + '\nthis.__f=captureFavoriteTweetOp; this.__s=()=>capturedFavoriteTweet;',
    { console, URL, location: { origin: 'https://x.com' } });
  sb5.__f('https://evil.example/i/api/graphql/qq/FavoriteTweet', 'POST', '{"variables":{}}');
  assert.strictEqual(sb5.__s(), null);
  sb5.__f('https://api.x.com/graphql/qr/FavoriteTweet', 'POST', '{"variables":{"tweetId":"1"}}');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sb5.__s())),
    { queryId: 'qr', origin: 'https://api.x.com', prefix: '/graphql', isRelay: true });
  const link = (href, text) => ({ getAttribute: () => href, textContent: text });
  const total = (op, links) => run(extractFn(code, 'mutListTotal') + '\nthis.__f=mutListTotal;',
    { console, document: { querySelectorAll: () => links } }).__f(op);
  assert.strictEqual(total('Following', [link('/a/following', '3.4万 正在关注')]), 34000);
  assert.strictEqual(total('Followers', [link('/a/followers', '12.5K Followers')]), 12500);
  assert.strictEqual(total('Followers', [link('/a/followers', '1,234 Followers')]), 1234);
  let handler = null; const calls = [];
  run(slice(code, "  document.addEventListener('paste'", '    const target = e.target;') + '\n});',
    { console, document: { addEventListener: (t, f) => { handler = f; } },
      window: { XAM: { PasteFormat: { shouldFix: (o) => { calls.push(o.plain); return false; }, toHtml: (s) => s } } },
      pasteKeepFormat: true, composerRootOf: () => ({ innerText: '' }) });
  handler({ isTrusted: false, target: {}, clipboardData: { types: [], getData: () => 'x', files: [] } });
  handler({ isTrusted: true, target: {}, clipboardData: { types: ['text/plain'], getData: () => 'hello', files: [] } });
  assert.deepStrictEqual(calls, ['hello']);
});

test('background：sender 门禁/AI 地址/取消注册表/trend 账本/页签与 Grok 入口', async () => {
  const code = src('background.js');
  const chromeStub = { runtime: { id: 'ext1', getURL: (p) => 'chrome-extension://ext1/' + p } };
  const sb = run([extractFn(code, 'isXDomainUrl'), extractFn(code, 'isExtSender'),
    extractFn(code, 'isOptionsSender'), extractFn(code, 'isXSender'), extractFn(code, 'aiBaseOk'),
    extractFn(code, 'isUntouchedGrokJobUrl')].join('\n')
    + '\nthis.__api={isXDomainUrl,isExtSender,isOptionsSender,isXSender,aiBaseOk,isUntouchedGrokJobUrl};',
    { console, URL, chrome: chromeStub });
  const A = sb.__api;
  assert.deepStrictEqual([
    A.isXDomainUrl('https://sub.twitter.com/'), A.isXDomainUrl('https://evilx.com/'),
    A.isExtSender({ id: 'ext1', frameId: 2 }), A.isExtSender({ id: 'ext1' }),
    A.isOptionsSender({ id: 'ext1', url: 'chrome-extension://ext1/src/options.htmlXYZ' }),
    A.isXSender({ id: 'ext1', frameId: 0, url: 'https://x.com/home' }),
  ], [true, false, false, true, false, true]);
  assert.deepStrictEqual(['https://api.deepseek.com/', 'http://localhost:11434', 'http://evil.com',
    'https://user:pw@api.x.com', ''].map((u) => A.aiBaseOk(u)),
    ['https://api.deepseek.com', 'http://localhost:11434', '', '', '']);
  const sb2 = run('const _activeGrokJobs=new Map();\n' + extractFn(code, 'cancelGrokViaTabJob')
    + '\nthis.__f=cancelGrokViaTabJob; this.__jobs=_activeGrokJobs;', { console, setTimeout });
  let cancelled = 0;
  sb2.__jobs.set('a', { kind: 'text', sourceTabId: 5, cancel: () => cancelled++, done: Promise.resolve() });
  sb2.__jobs.set('b', { kind: 'image', sourceTabId: 5, cancel: () => cancelled += 10, done: Promise.resolve() });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await sb2.__f(9, 'text'))), { ok: true, cancelled: false });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(await sb2.__f(5, 'text'))), { ok: true, cancelled: true });
  assert.strictEqual(cancelled, 1);
  // trend claim scope 表
  const store = {}; const resp = [];
  const seg = slice(code, "  if (msg.type === 'xam_trend_claim'", "  if (msg.type === 'xam_ai'");
  const mk = (msg) => run('const msg=__msg, sender={}; const sendResponse=(r)=>__resp.push(r);'
    + 'const isXSender=()=>true; const chainWrite=async(fn)=>{try{return {ok:true,value:await fn()};}catch(e){return {ok:false};}};\n(function(){'
    + seg + '})();', { console, __msg: msg, __resp: resp, Date,
      chrome: { storage: { local: {
        get: async (k) => (typeof k === 'string' ? { [k]: store[k] } : Object.fromEntries((k || []).map((x) => [x, store[x]]))),
        set: async (o) => Object.assign(store, o),
        remove: async (ks) => ks.forEach((k) => delete store[k]),
        getKeys: async () => Object.keys(store) } } } });
  store['trendAttempt:old'] = Date.now() - 20 * 60000;
  for (const m of [{ type: 'xam_trend_claim', account: 'Stone' },
    { type: 'xam_trend_claim', account: 'Stone' },
    { type: 'xam_trend_claim', account: 'Stone', scope: 'exposure' }]) {
    mk(m);
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.deepStrictEqual(resp.map((r) => r.ok), [true, false, true]);
  assert.ok(!('trendAttempt:old' in store) && 'exposureAttempt:stone' in store);
  // 页签动作共用 sender 判定
  const log = [];
  const seg2 = slice(code, '  // sender 校验', "  if (msg.type === 'xam_merge'");
  const chrome2 = { runtime: { id: 'ext1', lastError: null, openOptionsPage: (cb) => cb && cb(),
      getURL: (p) => 'chrome-extension://ext1/' + p },
    tabs: { create: (o, cb) => { log.push(['create', o.url, o.active]); cb({ id: 77 }); },
      get: (id, cb) => cb({ id, url: 'https://x.com/home' }),
      remove: (id, cb) => { log.push(['remove', id]); cb && cb(); } } };
  const runSeg = (msg) => run('const msg=__msg, sender=__sender; const sendResponse=(r)=>__log.push(["resp",r]);\n(function(){' + seg2 + '})();',
    { console, __msg: msg, __log: log,
      __sender: { id: 'ext1', frameId: 0, url: 'https://x.com/home', tab: { id: 3, windowId: 9 } },
      chrome: chrome2, isXDomainUrl: A.isXDomainUrl,
      openedTabAdd: async (id) => log.push(['add', id]),
      openedTabHas: async () => true, openedTabDrop: async (id) => log.push(['drop', id]) });
  runSeg({ type: 'xam_open_tab', url: 'https://x.com/Stone/status/1', active: false });
  runSeg({ type: 'xam_open_tab', url: 'https://evil.example/x' });
  runSeg({ type: 'xam_close_tab', tabId: 77 });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepStrictEqual(log.filter((x) => x[0] !== 'resp'),
    [['create', 'https://x.com/Stone/status/1', false], ['add', 77], ['drop', 77], ['remove', 77]]);
  // Grok 文本/取消入口共用 fromXTab
  const log3 = [];
  const seg3 = slice(code, '  // 私密对话文本通道入口', '  // sender 校验');
  const runGrok = (msg) => run('const msg=__msg, sender=__sender; const sendResponse=(r)=>__log.push(["resp",r]);\n(function(){' + seg3 + '})();',
    { console, __msg: msg, __log: log3,
      __sender: { id: 'ext1', frameId: 0, url: 'https://x.com/home', tab: { id: 3 } },
      chrome: { runtime: { id: 'ext1' }, tabs: {} }, isXDomainUrl: A.isXDomainUrl,
      nativeGrokTextTab: async (m, t, s) => { log3.push(['native', s.url]); return { ok: true }; },
      cancelNativeGrokJob: async (id, k) => { log3.push(['cancelNative', id, k]); return { cancelled: false }; },
      cancelGrokViaTabJob: async (id, k) => { log3.push(['cancelVia', id, k]); return { cancelled: true }; } });
  runGrok({ type: 'xam_grok_text' });
  runGrok({ type: 'xam_grok_cancel', kind: 'image' });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepStrictEqual(log3.filter((x) => x[0] !== 'resp'),
    [['native', 'https://x.com/home'], ['cancelNative', 3, 'image'], ['cancelVia', 3, 'image']]);
});

test('x-rank：无右栏门/链接与页签语义/合成点击/路由同步', () => {
  const code = src('x-rank.js');
  const el = (tag, cls, text) => ({ tag, className: cls || '', textContent: text || '', attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    append(...c) { this.children.push(...c); } });
  const sb = run('var tab="words", showGlobal=true; const t=(s)=>s;\n'
    + extractFn(code, 'linkNode') + '\n' + extractFn(code, 'button') + '\n' + extractFn(code, 'tabsNode')
    + '\nthis.__api={linkNode,tabsNode};', { console, el });
  const ln = sb.__api.linkNode('c1', 'https://x.com/a', 'txt', '42');
  assert.deepStrictEqual([ln.attrs.role, ln.attrs.tabindex, ln.attrs['data-xr-url']], ['link', '0', 'https://x.com/a']);
  const tabs = sb.__api.tabsNode();
  assert.strictEqual(tabs.attrs.role, 'tablist');
  assert.deepStrictEqual(tabs.children.map((b) => [b.attrs.role, b.attrs['aria-selected']]),
    [['tab', 'true'], ['tab', 'false'], ['tab', 'false'], ['tab', 'false']]);
  const gate = (pathname) => {
    const host = { parentElement: {}, remove() { this.removed = true; } };
    const sbx = run('var enabled=true, host=__host, shadow=null, app=null, mountedTarget=null, mountedSidebar=null, theme="light";\n'
      + extractFn(code, 'ensureHost') + '\nthis.__f=ensureHost;',
      { console, __host: host, location: { pathname },
        document: { querySelector: () => null, createElement: () => el('div') },
        window: {}, chrome: { runtime: { getURL: () => '' } } });
    return [sbx.__f(), !!host.removed];
  };
  assert.deepStrictEqual(gate('/messages'), [false, true]);
  assert.deepStrictEqual(gate('/home'), [false, false]);
  const log = [];
  class FakeEl {}
  const btn = new FakeEl();
  btn.closest = (sel) => (sel.includes('button') ? btn : null);
  btn.getAttribute = (k) => ({ 'data-xr-action': 'refresh' })[k] || null;
  const sbx = run('var tab="words", collapsed=false, expanded={}, filters={};'
    + 'const P={normalizeTab:(x)=>x,normalizeFilters:(f)=>f,LANES:[],HOURS:[],GLOBAL_CATS:[],GLOBAL_SORTS:[]};'
    + 'const load=(...a)=>__log.push(["load",...a]); const preload=(f)=>__log.push(["preload",f]);'
    + 'const saveUI=()=>__log.push(["save"]); const render=()=>__log.push(["render"]); const openUrl=(u)=>__log.push(["open",u]);\n'
    + extractFn(code, 'onClick') + '\nthis.__f=onClick;', { console, __log: log, Element: FakeEl });
  sbx.__f({ isTrusted: false, target: btn, preventDefault() {} });
  sbx.__f({ isTrusted: true, target: btn, preventDefault() {} });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(log)), [['preload', true]]);
  const log2 = []; let h = null;
  const seg = slice(code, '    var xrLastRoutePath', "    document.addEventListener('visibilitychange'");
  const loc = { pathname: '/home' }; const win = { addEventListener: (t, f) => { h = f; } };
  run('var enabled=true; const scheduleScan=(n)=>__log.push(n);\n' + seg,
    { console, __log: log2, location: loc, window: win });
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  loc.pathname = '/explore';
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  assert.deepStrictEqual(log2, [0]);
});

test('follower-lens：徽章守卫/无侧栏门/路由同步', () => {
  const code = src('follower-lens.js');
  const mkEl = () => ({ className: '', dataset: {}, style: {}, attrs: {}, children: [], listeners: {},
    setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { this.children.push(...c); },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); } });
  const log = [];
  const sb = run('const users=new Map([["stone",{followers:12345,following:100,bio:""}]]);'
    + 'const stats=new Map(); const domScores=new Map();'
    + 'const S={flTags:{domain:false},flCustomDomains:"",flFollowerBadge:true,flShowRatio:true,flTierColors:true,flMaxTags:3};'
    + 'const P={pickDomains:()=>[],tags:()=>[{cls:"rel",text:"互关"}],tier:()=>"big",fmt:(n)=>String(n),fmtRatio:(r)=>String(r),ratioOf:()=>2};'
    + 'const licPro=()=>false; const t=(s)=>s; const showTip=(w)=>__log.push("show"); const hideTip=()=>__log.push("hide");\n'
    + extractFn(code, 'buildBadge') + '\nthis.__f=buildBadge;',
    { console, __log: log, document: { createElement: () => mkEl() },
      globalThis: { XAM: { tooltip: { isShownFor: () => false, leave: () => log.push('leave'), hideDelayed: (ms) => log.push('delay' + ms), hide: () => log.push('ttHide') } } } });
  const built = sb.__f('stone', false);
  const wrap = built.wrap;
  const fire = (t, ev) => (wrap.listeners[t] || []).forEach((f) => f(Object.assign({ preventDefault() {}, stopPropagation() {} }, ev)));
  fire('mouseenter', { buttons: 1, isTrusted: true });
  fire('mouseenter', { buttons: 0, isTrusted: false });
  fire('mouseenter', { buttons: 0, isTrusted: true });
  fire('click', { type: 'click', isTrusted: false });
  fire('keydown', { key: 'Enter', isComposing: true });
  fire('keydown', { key: ' ', repeat: true });
  fire('keydown', { key: 'Enter' });
  fire('mouseleave', { isTrusted: false });
  fire('mouseleave', { isTrusted: true });
  assert.deepStrictEqual(log, ['show', 'show', 'leave']);
  assert.strictEqual(wrap.attrs.role, 'button');
  const gate = (pathname) => {
    const l = [];
    const sbx = run('const S={flEnabled:true}; const cleanup=()=>__l.push("cleanup"); const pruneMem=()=>{};'
      + 'const scrollingNow=()=>false; const pruneOrphans=()=>__l.push("prune"); let pruneOrphansAt=0;'
      + 'const decorateTweet=()=>{}; const decorateCell=()=>{};\n'
      + extractFn(code, 'decorateAll') + '\nthis.__f=decorateAll;',
      { console, __l: l, location: { pathname }, window: { innerHeight: 800 },
        document: { querySelectorAll: () => [] } });
    sbx.__f();
    return l;
  };
  assert.deepStrictEqual(gate('/messages'), ['cleanup']);
  assert.deepStrictEqual(gate('/home'), ['prune']);
  const log2 = []; const handlers = [];
  const loc = { pathname: '/home' }; const win = { addEventListener: (t, f) => handlers.push(f) };
  run('const injectStyles=()=>{}; const scheduleRender=()=>__log.push("sched");'
    + 'const S={flEnabled:true}; const pending=[]; const handleMessage=()=>{};\n'
    + extractFn(code, 'boot') + '\nboot();',
    { console, __log: log2, location: loc, window: win });
  handlers[0]({ source: win, data: { source: '__XAM_ROUTE__' } });
  loc.pathname = '/explore';
  handlers[0]({ source: win, data: { source: '__XAM_ROUTE__' } });
  handlers[0]({ source: win, data: { source: '__XAM_ROUTE__' } });
  assert.deepStrictEqual(log2, ['sched']);
});

test('translate：真实点击/保留段/路由门与同步', () => {
  const code = src('translate.js');
  const mkEl = () => ({ className: '', attrs: {}, children: [], listeners: {}, style: {},
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || null; },
    appendChild(c) { this.children.push(c); }, addEventListener(t, f) { this.listeners[t] = f; } });
  const log = [];
  const sb = run('const setBtnBusy=()=>{}; const doTranslate=(w)=>__log.push(w.getAttribute("data-tr-id"));\n'
    + extractFn(code, 'buildWrap') + '\nthis.__f=buildWrap;',
    { console, __log: log, document: { createElement: () => mkEl() } });
  const wrap = sb.__f('t1');
  wrap.children[0].listeners.click({ preventDefault() {}, stopPropagation() {}, isTrusted: false });
  wrap.children[0].listeners.click({ preventDefault() {}, stopPropagation() {}, isTrusted: true });
  assert.deepStrictEqual(log, ['t1']);
  const bio = (pathname) => run(extractFn(code, 'bioHandle') + '\nthis.__f=bioHandle;',
    { console, location: { pathname } }).__f();
  assert.deepStrictEqual(['/Stone', '/lists', '/premium', '/grok', '/Stone/status/1'].map(bio),
    ['Stone', null, null, null, 'Stone']);
  const gate = (pathname) => {
    const l = [];
    const sbx = run('let s={trEnabled:true}, scanScheduled=true; const removeAll=()=>__l.push("remove");'
      + 'const scrollingNow=()=>false; const scheduleScan=()=>__l.push("sched");'
      + 'const ensureWrap=()=>{}; const ensureBioWrap=()=>__l.push("bio");\n'
      + extractFn(code, 'scan') + '\nthis.__f=scan;',
      { console, __l: l, location: { pathname }, document: { querySelectorAll: () => [] } });
    sbx.__f();
    return l;
  };
  assert.deepStrictEqual(gate('/messages'), ['remove']);
  assert.deepStrictEqual(gate('/home'), ['bio']);
  const log2 = []; let h = null;
  const seg = slice(code, '  let trLastRoutePath', '  try {\n    // v1.9.111');
  const loc = { pathname: '/home' }; const win = { addEventListener: (t, f) => { h = f; } };
  run('let s={trEnabled:true}; const scheduleScan=(n)=>__log.push(n);\n' + seg,
    { console, __log: log2, location: loc, window: win });
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  loc.pathname = '/explore';
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  h({ source: win, data: { source: '__XAM_ROUTE__' } });
  assert.deepStrictEqual(log2, [0]);
});

test('options：AI 权限表/本账号剥 URL/persona 清洗/巡检显示迁移/语言档', () => {
  const code = src('options.js');
  const seg = slice(code, '  /* AI-PERM-PURE-START', '  /* AI-PERM-PURE-END */');
  const sb = run(seg + '\nthis.__api={AI_FIXED_ORIGINS,aiOriginOf,aiNeedsExtraPerm,aiPermPattern};', { console, URL });
  assert.strictEqual(sb.__api.AI_FIXED_ORIGINS.length, 9);
  assert.strictEqual(sb.__api.AI_FIXED_ORIGINS[2], 'https://openrouter.ai');
  assert.strictEqual(sb.__api.aiPermPattern('http://localhost:11434/v1'), 'http://localhost/*');
  assert.strictEqual(sb.__api.aiPermPattern('https://*.evil.com'), '');
  const log = [];
  const selfInput = { value: 'https://x.com/Stone_1?x=1' };
  run('const selfInput=__input; const SET={saveSettings:(o,cb)=>{__log.push(o);cb({selfHandle:"stone_1"},null);}};'
    + 'const savedFlash=(n,e)=>__log.push(["flash",e]);\n'
    + slice(code, '  const saveSelf = () => {', '  selfInput.addEventListener') + '\nsaveSelf();',
    { console, __input: selfInput, __log: log });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(log[0])), { selfHandle: 'Stone_1' });
  assert.strictEqual(selfInput.value, 'stone_1');
  const store = {};
  const fields = { aiBase: { value: 'https://api.deepseek.com' }, aiKey: { value: ' k ' },
    aiModel: { value: ' m ' }, aiNotes: { value: '  line1\r\nline2\rline3  ' + 'x'.repeat(3000) },
    aiTestOut: { textContent: '' } };
  let clickFn = null;
  const $ = (id) => Object.assign(fields[id] || { value: '', textContent: '' },
    { addEventListener: (t, f) => { clickFn = f; } });
  run('const t=(s)=>s; const normalizeAiBase=(v)=>({base:v}); const requestAiOrigin=(b,cb)=>cb(true);'
    + 'const savedFlash=()=>{}; const aiPermHint=" hint";\n'
    + slice(code, "  $('aiSave').addEventListener('click'", "  $('aiTest').addEventListener('click'"),
    { console, $, AI_KEY: 'xam_ai_v1',
      chrome: { runtime: {}, storage: { local: { set: (o, cb) => { Object.assign(store, o); cb(); } } } } });
  clickFn();
  assert.strictEqual(store.xam_ai_v1.notes.length, 2000);
  assert.ok(store.xam_ai_v1.notes.startsWith('line1\nline2\nline3'));
  const segRv = slice(code, "      const s=(r&&r['xam_settings_v1'])||{};", '      renderState();');
  const runRv = (s) => {
    const els = {};
    const $$ = (id) => els[id] || (els[id] = { value: '' });
    run('const r=__r; const strictNumOpt=(v)=>(typeof v==="number"&&Number.isFinite(v))?v:(typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v))?Number(v):NaN);'
      + 'const renderState=()=>{};\n' + segRv, { console, __r: { xam_settings_v1: s }, $: $$ });
    return [els.rvWindow.value, els.rvBatch.value];
  };
  assert.deepStrictEqual(runRv({ replyReviewWindowHours: 24, replyReviewBatchLimit: 5 }), ['12', '10']);
  assert.deepStrictEqual(runRv({ replyReviewWindowHours: 24, replyReviewBatchLimit: 5, replyReviewDefaultsVersion: 2 }), ['24', '5']);
  const log2 = [];
  const btns = [{ dataset: { lang: 'auto' } }, { dataset: { lang: 'en' } }];
  btns.forEach((b) => { b.addEventListener = (t, f) => { b._click = f; }; });
  run('const SET={saveSettings:(o,cb)=>{__log.push(o);cb({},null);}}; const savedFlash=()=>{};\n'
    + slice(code, '  const langSwitchEl', '  bindToggle('),
    { console, __log: log2, $: (id) => (id === 'langSwitch' ? { querySelectorAll: () => btns } : null),
      location: { reload: () => log2.push('reload') } });
  btns[0]._click(); btns[1]._click();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(log2)), [{ lang: 'auto' }, 'reload', { lang: 'en' }, 'reload']);
});

test('十一文件商店版提及清零', () => {
  for (const f of ['ai-brain-core.js', 'inject.js', 'background.js', 'x-rank.js', 'tip.js',
    'settings.js', 'follower-lens.js', 'grok-client.js', 'translate.js', 'options.js', 'insight-core.js']) {
    assert.ok(!src(f).includes('商店版'), f + ' 不再有商店版出处注释');
  }
});

Promise.all(pending).then(() => {
  console.log('e-class-batch14d ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
});
