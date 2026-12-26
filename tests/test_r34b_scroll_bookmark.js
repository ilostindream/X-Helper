'use strict';
/* 第三十四轮 B：滚动降级 + 书签文件夹专项回归（r47 残留探针实证）。
 * 滚动：①wheel 预热跨度冒充持续滚动、稀疏三跳闪降级；②降级后边界
 * 空滚推后恢复永冻；③wheel-only engage 定时器 40ms 空转；④豁免漏
 * modal 子件/spinner、自有遮罩与 x-rank 内滚动误触、shadow 大阴影
 * 未同步降级变量、rank-link 脉冲未暂停。
 * 书签：⑤inflight 去重跨账号共享、未识别来源文件夹首次识别不作废且
 * 落盘毒化；⑥重渲染冲掉新建输入草稿与列表滚动；⑦锚点回收后菜单
 * 仍挂新推文；⑧busy 期间排关被丢弃菜单常驻；⑨写流程跨 await 切号
 * 仍拿旧 folderId 写。无新文案，三语无变更。 */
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

/* ---- 滚动降级 vm（同 r33b harness + 定时器触发计数） ---- */
function loadSettings() {
  let now = 1000000; const timers = new Map(); let seq = 0, fires = 0;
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
      if (!next) break; timers.delete(next.id); now = next.tm.at; fires++; next.tm.fn(); }
    now = target; };
  const fire = (type, ev) => (winL[type] || []).forEach((l) => l.fn(ev || { isTrusted: true, type }));
  const scrollFor = (ms) => { for (let e = 0; e < ms; e += 16) { fire('scroll'); advance(16); } };
  return { sb, attrs, advance, fire, scrollFor, fires: () => fires, resetFires: () => { fires = 0; } };
}
const deg = (h) => h.attrs['data-xam-scrolling'] === '1';

t('滚动：wheel 预热不冒充跨度、稀疏三跳不闪、持续滚仍降级且停滚恢复', () => {
  let h = loadSettings();
  h.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 }); h.advance(150);
  h.fire('scroll'); h.advance(16); h.fire('scroll'); h.advance(16); h.fire('scroll'); h.advance(60);
  assert.ok(!deg(h), '预热150ms+32ms短滚闪降级');
  h = loadSettings();
  h.fire('scroll'); h.advance(170); h.fire('scroll'); h.advance(170); h.fire('scroll'); h.advance(60);
  assert.ok(!deg(h), '稀疏三跳闪降级');
  h = loadSettings(); h.scrollFor(320);
  assert.ok(deg(h), '持续滚动未降级');
  h.advance(200); assert.ok(!deg(h), '停滚未恢复');
  // 预热后真持续滚：首个 scroll 后约 70ms 降级
  h = loadSettings();
  h.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 }); h.advance(150);
  h.scrollFor(160); assert.ok(deg(h), '预热后持续滚未降级');
});

t('滚动：降级后边界空滚不推后恢复、wheel-only 不空转 engage', () => {
  const h = loadSettings(); h.scrollFor(320); assert.ok(deg(h));
  for (let i = 0; i < 20; i++) { h.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 }); h.advance(16); }
  assert.ok(!deg(h), '边界空滚把降级续命');
  const h2 = loadSettings(); h2.resetFires();
  for (let i = 0; i < 125; i++) { h2.fire('wheel', { isTrusted: true, type: 'wheel', deltaY: 100 }); h2.advance(16); }
  assert.ok(h2.fires() <= 15, 'wheel-only 定时器空转 ' + h2.fires() + ' 次/2s（旧版 60）');
  assert.ok(!deg(h2));
});

t('滚动：豁免补 modal 子件/spinner、owned 补遮罩/x-rank、shadow 阴影变量同步', () => {
  const h = loadSettings(); const css = h.sb.XAM.scrollPerfCss;
  for (const sel of ['.xexp-modal', '.xwb-ob-modal', '.ob-modal', '.xwb-celeb-modal', '.celeb-modal',
    '.xsp-modal', '.xsp-spin', '.xsp-ld-spin', '.cp-spin', '.xwb-radar-dial', '.xam-rank-link'])
    assert.ok(css.includes(sel), 'CSS 缺 ' + sel);
  const set = read('src/settings.js');
  assert.ok(/SCROLL_OWNED_SEL[^;]*\.xsp-backdrop/.test(set) && /SCROLL_OWNED_SEL[^;]*data-xam-xrank-root/.test(set), 'owned 缺分享遮罩/x-rank');
  const content = read('src/content.js');
  for (const frag of ['box-shadow: var(--xam-scroll-shadow, 0 8px 28px', // 面板 .wrap
    'box-shadow: var(--xam-scroll-shadow, 0 10px 28px', // 榜单 .rk/.setp
    'box-shadow: var(--xam-scroll-shadow, 0 18px 42px', // 书签菜单
    'box-shadow:var(--xam-scroll-shadow,0 8px 24px']) // 创作菜单
    assert.ok(content.includes(frag), 'content shadow 缺 ' + frag);
  assert.ok(read('src/x-rank.css').includes('var(--xam-scroll-shadow, var(--xrk-shadow))'));
  assert.ok(read('src/update-peek.js').includes('var(--xam-scroll-shadow, var(--shadow))'));
  assert.ok(read('src/pro/post-deep-read/styles.js').includes('var(--xam-scroll-shadow,0 24px 80px'));
  assert.ok(read('src/store/notification-parent/resurface.js').includes('var(--xam-scroll-shadow,0 6px 28px'));
});

/* ---- 书签文件夹 vm 切片 ---- */
const content = read('src/content.js');
const seg = content.slice(content.indexOf('/* ---------- 书签文件夹菜单'), content.indexOf('function markdownMenuHook()'));
function makeCtx(opts) {
  opts = opts || {}; let resp = null, stored = null; const calls = [];
  const ctx = { console, setTimeout, clearTimeout, AbortController, JSON, Promise, Map, Set,
    t: (s) => s, L3: (zh) => zh, window: {}, document: { cookie: 'ct0=TESTCSRF' },
    state: { self: opts.self || '' }, S: { bookmarkFolders: true },
    innerWidth: 1200, innerHeight: 800, tweetIdOf: () => '100',
    chrome: { storage: { local: { get: (k, cb) => {}, set: (o) => { stored = o; } } }, runtime: {} },
    fetch: async (url, init) => { calls.push({ url, init }); return typeof resp === 'function' ? resp(url, init) : resp; } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.API={bkFetchFolders,bkFetchContains,bkSyncOwner,bkWriteOwnerOk,bkRender,bkPosition,bkScheduleHide,' +
    'bkFolders:()=>bkFolders,busyN:()=>bkBusyN,setBusy:(n)=>{bkBusyN=n;},setWrap:(w)=>{bkWrap=w;},setRoot:(r)=>{bkRoot=r;},' +
    'setAnchor:(a,tid)=>{bkAnchor=a;bkTweet=tid;},anchor:()=>bkAnchor};', ctx);
  const wrap = (items) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items } } } } } }) });
  return { ctx, API: ctx.API, wrap, calls, setResp: (r) => { resp = r; }, stored: () => stored };
}

t('书签：inflight 去重不跨账号共享、落盘 owner 正确', async () => {
  const h = makeCtx({ self: 'alice' });
  const resolvers = [];
  h.setResp(() => { const who = h.ctx.state.self;
    return new Promise((res) => resolvers.push(() => res(h.wrap([{ id: '1', name: who + '的' }])))); });
  const p1 = h.API.bkFetchFolders();
  h.ctx.state.self = 'bob';
  const p2 = h.API.bkFetchFolders();
  resolvers.forEach((f) => f());
  const [, r2] = await Promise.all([p1, p2]);
  assert.strictEqual(h.calls.length, 2, '切号后仍共享上一账号在途请求');
  assert.strictEqual(r2[0].name, 'bob的', 'bob 拿到 alice 文件夹');
  assert.strictEqual(h.stored().xam_bk_folders.owner, 'bob');
  assert.strictEqual(h.stored().xam_bk_folders.folders[0].name, 'bob的');
});

t('书签：未识别来源不落盘、首次识别异账号作废、写前复核', async () => {
  const h = makeCtx({ self: '' });
  h.setResp(h.wrap([{ id: '1', name: 'Alice的' }]));
  await h.API.bkFetchFolders();
  assert.strictEqual(h.stored(), null, '来源不明落盘覆盖好缓存');
  h.ctx.state.self = 'bob'; h.API.bkSyncOwner();
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '首次识别 bob 仍展示来源不明文件夹');
  // 写前复核：已知账号切号 / 未识别途中识别 都中止
  const h2 = makeCtx({ self: 'alice' });
  assert.ok(h2.API.bkWriteOwnerOk('alice'));
  h2.ctx.state.self = 'bob';
  assert.ok(!h2.API.bkWriteOwnerOk('alice'), '切号后写复核未拦');
  const h3 = makeCtx({ self: '' });
  assert.ok(h3.API.bkWriteOwnerOk(''), '未识别且未变化应放行');
  h3.ctx.state.self = 'alice';
  assert.ok(!h3.API.bkWriteOwnerOk(''), '途中识别出来应中止来源不明写');
  assert.ok(seg.includes('!bkWriteOwnerOk(startOwner)'), 'click/create 未接写前复核');
});

t('书签：重渲染保留新建草稿与列表滚动、锚点回收收起菜单', () => {
  const h = makeCtx({ self: 'alice' });
  const mkInp = (v) => ({ classList: { contains: (c) => c === 'in' }, value: v, disabled: false,
    selectionStart: 2, selectionEnd: 2, focus() {}, setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; } });
  let inp = mkInp('我的文件夹'), list = { scrollTop: 123 };
  const wrapEl = { dataset: {}, style: {}, offsetHeight: 300,
    set innerHTML(v) { this._html = v; inp = mkInp(''); list = { scrollTop: 0 }; },
    get innerHTML() { return this._html; },
    querySelector: (sel) => (sel === '.in' ? inp : sel === '.list' ? list : null),
    querySelectorAll: () => [] };
  h.API.setWrap(wrapEl);
  h.API.setRoot({ activeElement: inp });
  const art = { querySelector: () => null };
  const anchor = { isConnected: true, closest: () => art,
    getBoundingClientRect: () => ({ width: 20, height: 20, top: 100, bottom: 120, left: 100, right: 120 }) };
  h.API.setAnchor(anchor, '100');
  h.API.bkRender('menu');
  assert.strictEqual(inp.value, '我的文件夹', '重渲染冲掉新建草稿');
  assert.strictEqual(list.scrollTop, 123, '重渲染冲掉列表滚动');
  // 锚点回收到另一条推文：定位即收起
  h.ctx.tweetIdOf = () => '999';
  wrapEl.style.display = 'block';
  h.API.bkPosition();
  assert.strictEqual(wrapEl.style.display, 'none', '回收锚点菜单未收起');
  assert.strictEqual(h.API.anchor(), null);
});

t('书签：busy 期间排关顺延、写完自动收起', async () => {
  const h = makeCtx({ self: 'alice' });
  const wrapEl = { style: { display: 'block' }, matches: () => false, contains: () => false };
  h.API.setWrap(wrapEl); h.API.setRoot({ activeElement: null });
  h.API.setBusy(1); h.API.bkScheduleHide();
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(wrapEl.style.display, 'block', 'busy 期间误关');
  h.API.setBusy(0);
  await new Promise((r) => setTimeout(r, 350));
  assert.strictEqual(wrapEl.style.display, 'none', '写完菜单常驻不关（排关被丢弃）');
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
