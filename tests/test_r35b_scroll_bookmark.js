'use strict';
/* 第三十五轮 B：滚动降级 + 书签文件夹再回归（r48 残留探针实证）。
 * 滚动：①wheel/touchmove-only 边界空滚此前永续 isScrolling——降级虽不
 *   挂，800ms tick 却被顺延到只剩 3s 一轮、peek/hotpeek 定位永跳过
 *   （r34 只修了降级后空滚续命，未降级的空滚仍永冻 tick）；②入场动画
 *   豁免漏 .xf-panel/.xf-mute-menu/.xwb-break-modal/.xwb-hotpeek-menu/
 *   .rg-modal.is-entering/.xwb-reading-stage/.xwb-row-enter/.celeb-badge/
 *   .xwb-cele-ava/.xwb-spot-tip，滚动中打开冻在 opacity:0。
 * 书签：③拉取途中本人从未识别变识别，旧账号 contains 被盖新账号 key
 *   入缓存、文件夹列表照常展示（r34 只防已知账号切号）；④新建草稿经
 *   error 渲染或创建中 disabled 渲染仍被冲掉；⑤真空列表已权威落定后
 *   迟到缓存回调把已删文件夹复活；⑥Esc 回焦不核对锚点本体，虚拟列表
 *   回收后焦点跳到另一条推文的书签钮。无新文案，三语无变更。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0; const pending = [];
function t(name, fn) {
  const r = (() => { try { return fn(); } catch (e) { return Promise.reject(e); } })();
  pending.push(Promise.resolve(r).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + ' :: ' + e.message); }));
}

/* ---- 滚动降级 vm（同 r34b harness） ---- */
function loadSettings() {
  let now = 1000000; const timers = new Map(); let seq = 0;
  const winL = {}, docL = {}, attrs = {}, appended = [];
  const de = { setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; },
    getAttribute: (k) => attrs[k] || null, appendChild: (el) => { appended.push(el); return el; } };
  const sb = { navigator: { language: 'zh' }, console, location: { pathname: '/home' }, Date: { now: () => now },
    document: { documentElement: de, visibilityState: 'visible',
      addEventListener: (ty, fn) => { (docL[ty] = docL[ty] || []).push(fn); },
      createElement: () => ({ setAttribute() {}, style: {} }),
      getElementById: (id) => appended.find((e) => e.id === id) || null },
    addEventListener: (ty, fn, o) => { (winL[ty] = winL[ty] || []).push({ fn, opts: o }); },
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, { fn, at: now + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id), setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: () => 1, MutationObserver: class { observe() {} disconnect() {} },
    chrome: { runtime: {}, storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } } } };
  sb.window = sb; vm.createContext(sb); vm.runInContext(read('src/settings.js'), sb);
  const advance = (ms) => { const target = now + ms;
    for (;;) { let next = null;
      for (const [id, tm] of timers) if (tm.at <= target && (!next || tm.at < next.tm.at)) next = { id, tm };
      if (!next) break; timers.delete(next.id); now = next.tm.at; next.tm.fn(); }
    now = target; };
  const fire = (type, ev) => (winL[type] || []).forEach((l) => l.fn(ev || { isTrusted: true, type }));
  const scrollFor = (ms) => { for (let e = 0; e < ms; e += 16) { fire('scroll'); advance(16); } };
  return { sb, attrs, advance, fire, scrollFor };
}
const deg = (h) => h.attrs['data-xam-scrolling'] === '1';
const wheel = (h) => h.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 });

t('滚动：wheel/touchmove-only 空滚不永续 isScrolling，真滚/停顿后预热恢复', () => {
  let h = loadSettings();
  wheel(h); h.advance(16);
  assert.ok(h.sb.XAM.isScrolling(), 'wheel 预热失效（真滚前 tick 应顺延）');
  for (let i = 0; i < 125; i++) { wheel(h); h.advance(16); } // 边界空滚 2s
  assert.ok(!h.sb.XAM.isScrolling(), 'wheel-only 空滚 2s 后 isScrolling 仍真（tick 永顺延）');
  assert.ok(!deg(h));
  // 空滚中真 scroll 到达：持续滚仍降级
  h.scrollFor(320); assert.ok(deg(h), '空滚后真持续滚未降级');
  h.advance(200); assert.ok(!deg(h), '停滚未恢复');
  // 停顿足够久后 wheel 预热恢复（页面可能已能滚）
  h = loadSettings();
  for (let i = 0; i < 60; i++) { wheel(h); h.advance(16); }
  assert.ok(!h.sb.XAM.isScrolling(), '空滚未停 isScrolling');
  h.advance(900); wheel(h); h.advance(16);
  assert.ok(h.sb.XAM.isScrolling(), '停顿后 wheel 预热未恢复');
  // touchmove-only 同理
  h = loadSettings();
  for (let i = 0; i < 125; i++) { h.fire('touchmove', { isTrusted: true, type: 'touchmove', touches: [{}] }); h.advance(16); }
  assert.ok(!h.sb.XAM.isScrolling(), 'touchmove-only 空拖永续 isScrolling');
  // 正常 wheel+scroll 持续滚：isScrolling 全程真、降级照常
  h = loadSettings();
  for (let i = 0; i < 20; i++) { wheel(h); h.fire('scroll'); h.advance(16); }
  assert.ok(h.sb.XAM.isScrolling() && deg(h), '正常持续滚被空滚判定误伤');
});

t('滚动：入场动画豁免补齐面板/菜单/弹窗/引导子件', () => {
  const css = loadSettings().sb.XAM.scrollPerfCss;
  for (const sel of ['.xf-panel', '.xf-mute-menu', '.xwb-break-modal', '.xwb-hotpeek-menu',
    '.rg-modal.is-entering', '.xwb-reading-stage', '.xwb-row-enter', '.celeb-badge',
    '.xwb-cele-ava', '.xwb-spot-tip'])
    assert.ok(css.includes(sel), 'CSS 豁免缺 ' + sel);
});

/* ---- 书签文件夹 vm 切片 ---- */
const content = read('src/content.js');
const seg = content.slice(content.indexOf('/* ---------- 书签文件夹菜单'), content.indexOf('function markdownMenuHook()'));
function makeCtx(opts) {
  opts = opts || {}; let resp = null, stored = null, cacheRes = null; const calls = [], docL = {};
  const ctx = { console, setTimeout, clearTimeout, AbortController, JSON, Promise, Map, Set,
    t: (s) => s, L3: (zh) => zh, window: {}, location: { pathname: '/home' },
    document: { cookie: 'ct0=TESTCSRF', addEventListener: (ty, fn) => { (docL[ty] = docL[ty] || []).push(fn); } },
    state: { self: opts.self || '' }, S: { bookmarkFolders: true },
    innerWidth: 1200, innerHeight: 800, tweetIdOf: () => '100', renderToast: () => {},
    chrome: { storage: { local: { get: (k, cb) => cb(cacheRes || {}), set: (o) => { stored = o; } } }, runtime: {} },
    fetch: async (url, init) => { calls.push({ url, init }); return typeof resp === 'function' ? resp(url, init) : resp; } };
  ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.API={bkFetchFolders,bkFetchContains,bkSyncOwner,bkRender,bkLoadCache,bindBookmarkFolders,' +
    'bkFolders:()=>bkFolders,bkContainsOf,setWrap:(w)=>{bkWrap=w;},setRoot:(r)=>{bkRoot=r;},' +
    'setAnchor:(a,tid)=>{bkAnchor=a;bkTweet=tid;}};', ctx);
  const wrap = (items) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items } } } } } }) });
  return { ctx, API: ctx.API, wrap, calls, docL, setResp: (r) => { resp = r; },
    setCache: (c) => { cacheRes = c; }, stored: () => stored };
}

t('书签：拉取途中未识别变识别，旧结果不入新账号 contains/列表', async () => {
  const h = makeCtx({ self: '' });
  h.setResp(() => { h.ctx.state.self = 'bob'; // 拉取途中识别出 bob（列表可能是 alice 的）
    return h.wrap([{ id: '1', name: 'Alice的', contains_requested_tweet: true }]); });
  await assert.rejects(() => h.API.bkFetchContains('100'), /account-changed/, 'contains 途中识别未中止');
  h.API.bkSyncOwner();
  assert.strictEqual(h.API.bkContainsOf('100'), null, 'alice contains 盖 bob key 入缓存');
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '来源不明列表仍展示');
  const h2 = makeCtx({ self: '' });
  h2.setResp(() => { h2.ctx.state.self = 'bob'; return h2.wrap([{ id: '1', name: 'Alice的' }]); });
  await h2.API.bkFetchFolders();
  assert.strictEqual(JSON.stringify(h2.API.bkFolders()), '[]', 'folders 途中识别仍落来源不明列表');
  assert.strictEqual(h2.stored(), null, '来源不明落盘');
});

t('书签：草稿经 error/disabled 渲染不丢、列表滚动同保', () => {
  const h = makeCtx({ self: 'alice' });
  const mkInp = (v, dis) => ({ classList: { contains: (c) => c === 'in' }, value: v, disabled: !!dis,
    selectionStart: 2, selectionEnd: 2, focus() {}, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } });
  let inp = mkInp('我的文件夹'), list = { scrollTop: 123 };
  const wrapEl = { dataset: {}, style: {}, offsetHeight: 300, _html: '<div class="list"></div><input class="in">',
    set innerHTML(v) { this._html = v;
      inp = v.includes('disabled') ? mkInp('', true) : mkInp(''); list = { scrollTop: 0 }; },
    get innerHTML() { return this._html; },
    querySelector(sel) { return sel === '.in' ? inp
      : sel === '.list' ? (this._html.includes('class="list"') ? list : null) : null; },
    querySelectorAll: () => [] };
  h.API.setWrap(wrapEl); h.API.setRoot({ activeElement: null });
  const art = { querySelector: () => null };
  h.API.setAnchor({ isConnected: true, closest: () => art,
    getBoundingClientRect: () => ({ width: 20, height: 20, top: 100, bottom: 120, left: 100, right: 120 }) }, '100');
  h.API.bkRender('error');           // 草稿在 error 渲染时被换成死输入框
  h.API.bkRender('menu');
  assert.strictEqual(inp.value, '我的文件夹', 'error 渲染后草稿丢失');
  assert.strictEqual(list.scrollTop, 123, 'error 渲染后列表滚动丢失');
  inp.value = '创建中名字'; inp.disabled = true; // 创建在途 disabled 时被刷新渲染
  h.API.bkRender('menu');
  assert.strictEqual(inp.value, '创建中名字', 'disabled 草稿被刷新渲染冲掉');
});

t('书签：真空列表落定后迟到缓存不复活已删文件夹', async () => {
  const h = makeCtx({ self: 'alice' });
  h.setResp(h.wrap([])); // 权威真空：文件夹全删
  await h.API.bkFetchFolders();
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]');
  h.setCache({ xam_bk_folders: { owner: 'alice', at: Date.now() - 60000,
    folders: [{ id: '9', name: '已删的' }] } });
  h.API.bkLoadCache(); // 迟到回调
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '迟到缓存复活已删文件夹');
  // 无权威结果时缓存照常可用
  const h2 = makeCtx({ self: 'alice' });
  h2.setCache({ xam_bk_folders: { owner: 'alice', at: Date.now() - 60000,
    folders: [{ id: '9', name: '缓存的' }] } });
  h2.API.bkLoadCache();
  assert.strictEqual(h2.API.bkFolders()[0].name, '缓存的', '正常缓存被误弃');
});

t('书签：Esc 回焦核对锚点本体，回收后不跳另一条推文', () => {
  const h = makeCtx({ self: 'alice' });
  h.API.bindBookmarkFolders();
  const wrapEl = { style: { display: 'block' } };
  h.API.setWrap(wrapEl);
  let focused = 0;
  const art = {};
  const anchor = { isConnected: true, closest: () => art, focus: () => { focused++; } };
  h.API.setAnchor(anchor, '100');
  h.ctx.tweetIdOf = () => '999'; // 锚点已被虚拟列表回收到另一条推文
  const esc = { key: 'Escape', isTrusted: true, stopPropagation() {}, composedPath: () => [] };
  (h.docL.keydown || []).forEach((fn) => fn(esc));
  assert.strictEqual(wrapEl.style.display, 'none', 'Esc 未关菜单');
  assert.strictEqual(focused, 0, 'Esc 焦点跳到回收后的另一条推文书签钮');
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
