/* E 类切除第十五批轨B 回归：小文件簇十文件商店版表达段自有重写后
 * 口径不变（reply-review 飞行/耳机精灵段冻结，残留 3 处如实保留）。
 * 纯核直接 require 真执行，DOM/监听段用源码切片 + 假 DOM 真执行；
 * 改前金标准 fixture 78 键逐字对照（差异仅更新说明 1 行与
 * reply-review.css 4 条规则数值，见交付报告）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const pending = [];
const test = (name, fn) => pending.push((async () => {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
})());
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const J = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v));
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

test('draft-photo-core：素材链接解析/取图作者校验/生图通道判定', () => {
  const D = require('../src/draft-photo-core.js');
  assert.deepStrictEqual(
    D.parseMaterialLinks('- https://x.com/alice/status/123456789 | 第一条摘要'),
    [{ url: 'https://x.com/alice/status/123456789', summary: '第一条摘要' }]);
  assert.deepStrictEqual(
    D.parseMaterialLinks('1. [链接](https://x.com/Bob_1/status/987654321/photo/2) | markdown 展开'),
    [{ url: 'https://x.com/Bob_1/status/987654321', summary: 'markdown 展开' }]);
  assert.deepStrictEqual(D.parseMaterialLinks('https://x.com/dan/status/123 | id 太短'), []);
  assert.deepStrictEqual(D.parseMaterialLinks('https://x.com/eve/status/555666777 | '), []);
  const four = ['a', 'b', 'c', 'd'].map((h, i) =>
    'https://x.com/' + h + '/status/10000000' + (i + 1) + ' | ' + h).join('\n');
  assert.strictEqual(D.parseMaterialLinks(four).length, 3);
  const dup = D.parseMaterialLinks(
    'https://x.com/a/status/100000001 | 旧\nhttps://x.com/b/status/100000001 | 新覆盖');
  assert.deepStrictEqual(dup, [{ url: 'https://x.com/b/status/100000001', summary: '新覆盖' }]);
  assert.strictEqual(D.parseMaterialLinks('https://x.com/g/status/777888999 | ' + '长'.repeat(200))[0].summary.length, 140);
  const graph = new Map([['123456789', { authorHandle: 'Alice', photos: ['p1'] }]]);
  assert.deepStrictEqual(D.materialPhotos({ url: 'https://x.com/alice/status/123456789' }, graph), ['p1']);
  assert.deepStrictEqual(D.materialPhotos({ url: 'https://x.com/mallory/status/123456789' }, graph), []);
  assert.deepStrictEqual(D.materialPhotos(null, null), []);
  const NOW = 1767225600000;
  assert.deepStrictEqual(D.imageOptions({}, { remainingPct: 0, resetAtMs: NOW + 1 }, 0, NOW),
    { grok: true, limited: true, cloud: false });
  assert.deepStrictEqual(D.imageOptions({}, { remainingPct: 0, resetAtMs: NOW - 1 }, 0, NOW),
    { grok: true, limited: false, cloud: false });
  assert.deepStrictEqual(D.imageOptions({ aiProvider: 'custom' }, { remainingPct: 0 }, NOW + 9, NOW),
    { grok: false, limited: false, cloud: false });
  assert.deepStrictEqual(D.imageOptions({}, null, NOW + 9, NOW, (s, g, l) => g && !l),
    { grok: true, limited: true, cloud: false });
});

test('text-core count：缺失显示 —、三语缩写口径不变', () => {
  const T = require('../src/text-core.js');
  for (const v of [null, undefined, '', '  ', 'abc', NaN, Infinity, {}, true, 1e12 + 1]) {
    assert.strictEqual(T.count(v, 'zh'), '—', String(v));
  }
  assert.strictEqual(T.count(0, 'zh'), '0');
  assert.strictEqual(T.count(9999, 'zh'), '9,999');
  assert.strictEqual(T.count(12345, 'zh'), '1.2万');
  assert.strictEqual(T.count(123456789, 'zh'), '1.2亿');
  assert.strictEqual(T.count(123456789, 'ja'), '1.2億');
  assert.strictEqual(T.count(12345, 'en'), '12.3K');
  assert.strictEqual(T.count(1234567, 'en'), '1.2M');
  assert.strictEqual(T.count('12345', 'zh'), '1.2万');
  assert.strictEqual(T.count(-12345, 'zh'), '-1.2万');
  assert.strictEqual(T.count(10000, 'zh', { trim: true }), '1万');
});

test('bridge-core parseXCount：单位表含繁体/韩语、locale 口径不变', () => {
  const code = src('bridge-core.js');
  const sb = {};
  vm.runInNewContext(extractFn(code, 'parseXCount') + '\n' + extractFn(code, 'isAbbreviatedCount') +
    '\nthis.f = parseXCount; this.g = isAbbreviatedCount;', sb);
  const vals = ['1,234', '1.2万', '3.4K', '1.5M', '2亿', '10万+', '12.345', '1,2万',
    '3萬', '5億', '2천', '3만', '1억', '0', 'abc', '', null, '5+', '1.5万+'];
  assert.deepStrictEqual(vals.map((v) => sb.f(v)),
    [1234, 12000, 3400, 1500000, 200000000, 100000, 12345, 12000,
     30000, 500000000, 2000, 30000, 100000000, 0, null, null, null, 5, 15000]);
  assert.deepStrictEqual(vals.map((v) => sb.g(v)),
    [false, true, true, true, true, true, false, true,
     true, true, true, true, true, false, false, false, false, true, true]);
});

test('hover-intent：合成 pointermove 不进轨迹/走廊', () => {
  const H = require('../src/hover-intent.js');
  const listeners = {};
  const doc = { addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); },
    removeEventListener: () => {} };
  let closed = 0;
  const inst = H.create({ doc, closeDelay: 50, onClose: () => closed++ });
  const rect = { left: 100, top: 100, right: 200, bottom: 200, width: 100, height: 100 };
  const el = () => ({ getBoundingClientRect: () => rect });
  inst.attach(el(), el(), { side: 'bottom' });
  inst.enterTrigger();
  const move = (listeners.pointermove || [])[0];
  assert.strictEqual(typeof move, 'function');
  move({ isTrusted: false, clientX: 150, clientY: 150 });
  move({ isTrusted: true, clientX: 150, clientY: 150 });
  move({ clientX: 'x', clientY: 1 });
  move(null);
  assert.strictEqual(closed, 0);
  inst.detach();
});

test('app-ready：占位页不就绪、到点复核重等、主栏出现放行', () => {
  const timers = [];
  const sb = { console, Date,
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; },
    clearTimeout: () => {} };
  sb.window = sb; sb.globalThis = sb;
  sb.document = { documentElement: {}, getElementById: () => ({ id: 'placeholder' }),
    querySelector: () => null };
  vm.runInNewContext(src('app-ready.js'), sb);
  assert.strictEqual(sb.XAM.appReady.isReady(), false);
  let fired = 0;
  sb.XAM.appReady.whenReady(() => fired++);
  assert.strictEqual(fired, 0);
  timers[timers.length - 1].f(); // 到点复核：占位仍在 -> 重等
  assert.strictEqual(fired, 0);
  assert.ok(timers[timers.length - 1].ms > 9000);
  sb.document.getElementById = () => null;
  sb.document.querySelector = () => ({});
  timers[timers.length - 1].f();
  assert.strictEqual(fired, 1);
  assert.strictEqual(sb.XAM.appReady.maxWait, 10000);
});

test('mutual selfHandle：DOM 候选链优先、保留路径不算、手动兜底', () => {
  const code = src('mutual.js');
  const seg = code.slice(code.indexOf('const MUT_RESERVED'), code.indexOf('async function onScanDone'));
  const runCase = (dom, manual) => {
    const sb = { document: dom, S: { selfHandle: manual || '' } };
    vm.runInNewContext(seg + '\nthis.f = selfHandle;', sb);
    return sb.f();
  };
  const el = (attrs, text) => ({ textContent: text || '',
    getAttribute: (k) => attrs[k] || null, querySelector: () => null, querySelectorAll: () => [] });
  const mkDoc = (o) => ({
    querySelector: (sel) => sel.includes('SideNav') ? (o.btn || null) : (o.profile || null),
    querySelectorAll: (sel) => sel.startsWith('nav a[aria') ? (o.aria || []) : (o.navs || []),
  });
  const nav = (links, hasHome) => ({ querySelector: () => hasHome ? {} : null,
    querySelectorAll: () => links });
  assert.strictEqual(runCase(mkDoc({ btn: el({}, '@Stone_1 切换') })), 'Stone_1');
  assert.strictEqual(runCase(mkDoc({ btn: el({}, '@home') }), 'manual1'), 'manual1');
  assert.strictEqual(runCase(mkDoc({ profile: el({ href: '/alice_2' }) })), 'alice_2');
  assert.strictEqual(runCase(mkDoc({ profile: el({ href: '/settings' }) }), '@bob'), 'bob');
  assert.strictEqual(runCase(mkDoc({ aria: [el({ href: '/explore' }), el({ href: '/dave' })] })), 'dave');
  assert.strictEqual(runCase(mkDoc({ navs: [nav([el({ href: '/erin' })], false),
    nav([el({ href: '/home' }), el({ href: '/frank' })], true)] })), 'frank');
  assert.strictEqual(runCase(mkDoc({}), '@grace'), 'grace');
  assert.strictEqual(runCase(mkDoc({}), ''), '');
  assert.strictEqual(runCase(mkDoc({ profile: el({ href: '/TOOLONGHANDLE12345' }) }), 'judy'), 'judy');
});

test('popup：语言高亮认档位本身、更新说明文案自有', () => {
  const code = src('popup.js');
  const segStart = code.indexOf('const LANG_CHOICES');
  assert.ok(segStart >= 0);
  const seg = code.slice(segStart, code.indexOf('};', code.indexOf('paintLang = (lang)')) + 2);
  const btns = ['auto', 'zh', 'en', 'ja'].map((l) => ({ dataset: { lang: l },
    classList: { toggle(c, v) { this._v = v; } } }));
  const sb = { langSwitchEl: { querySelectorAll: () => btns } };
  vm.runInNewContext('let paintLang; ' + seg + '\nthis.f = paintLang;', sb);
  assert.deepStrictEqual(['auto', 'zh', 'xx', null].map((l) => {
    sb.f(l); return btns.map((b) => !!b.classList._v);
  }), [[true, false, false, false], [false, true, false, false],
       [true, false, false, false], [true, false, false, false]]);
  assert.ok(code.includes('· 深度解读、通知升级、分享高光、粉丝洞察上线（免费默认折叠）'));
});

test('archive-collect：路由真变才停、合成输入不停、真人输入让路', () => {
  const code = src('archive-collect.js');
  const seg = code.slice(code.indexOf('let arcLastRoutePath'), code.indexOf('// 设置页驱动入口'));
  const runCase = () => {
    const listeners = [], stops = [];
    const sb = { location: { pathname: '/alice' },
      window: { addEventListener: (t, f, o) => listeners.push({ t, f, o }) },
      arcRun: { on: true }, stopArcCollect: (r) => { stops.push(r); sb.arcRun.on = false; } };
    vm.runInNewContext(seg, sb);
    return { listeners, stops, sb };
  };
  const c1 = runCase();
  assert.deepStrictEqual(c1.listeners.map((l) => l.t),
    ['message', 'wheel', 'touchstart', 'pointerdown', 'keydown']);
  assert.deepStrictEqual(J(c1.listeners[1].o), { passive: true, capture: true });
  const msg = c1.listeners[0].f;
  msg({ source: {}, data: { source: '__XAM_ROUTE__' } });
  msg({ source: c1.sb.window, data: { source: '__XAM_ROUTE__' } }); // 路径未变
  assert.deepStrictEqual(c1.stops, []);
  c1.sb.location.pathname = '/bob';
  msg({ source: c1.sb.window, data: { source: '__XAM_ROUTE__' } });
  assert.deepStrictEqual(c1.stops, ['route']);
  const c2 = runCase();
  for (const l of c2.listeners.slice(1)) { c2.sb.arcRun.on = true; l.f({ isTrusted: false }); }
  assert.deepStrictEqual(c2.stops, []);
  for (const l of c2.listeners.slice(1)) { c2.sb.arcRun.on = true; l.f({ isTrusted: true }); }
  assert.deepStrictEqual(c2.stops, ['user', 'user', 'user', 'user']);
});

test('reply-review 非飞行段：原文展开/节点解析/焦点捕获恢复/丘比特判定', async () => {
  const code = src('reply-review.js');
  const sb = { low: (s) => String(s || '').toLowerCase(),
    R: { snowflakeMs: (id) => 1700000000000 + Number(String(id).slice(-3)) } };
  vm.runInNewContext(extractFn(code, 'originalPostText') + '\n' +
    extractFn(code, 'parseTweetDetailJson') + '\nthis.opt = originalPostText; this.parse = parseTweetDetailJson;', sb);
  assert.strictEqual(sb.opt({ text: 'note 正文 https://t.co/abc' },
    { entities: { urls: [{ url: 'https://t.co/abc', expanded_url: 'https://example.com/x' }] } }, {}),
    'note 正文 https://example.com/x');
  assert.strictEqual(sb.opt(null, { full_text: '带媒体 https://t.co/m1 结尾',
    entities: { media: [{ url: 'https://t.co/m1' }] } }, {}), '带媒体  结尾');
  assert.strictEqual(sb.opt(null, {}, { details: { fullText: 'details 正文' } }), 'details 正文');
  const tweet = (id, handle, text, extra) => Object.assign({ rest_id: id,
    legacy: { full_text: text, created_at: 'Wed Dec 24 10:00:00 +0000 2026', reply_count: 2 },
    core: { user_results: { result: { core: { screen_name: handle, name: handle + ' 名' },
      legacy: { profile_image_url_https: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' } } } } }, extra || {});
  const parsed = sb.parse(JSON.stringify({ data: { threaded: [
    { tweet: tweet('1000000001', 'Alice', '主帖') },
    { tweet: tweet('1000000002', 'bob', '回复一', { legacy: { full_text: '回复一',
      in_reply_to_status_id_str: '1000000001', in_reply_to_screen_name: 'alice',
      favorited: true, reply_count: 0 } }) },
  ] } }));
  assert.strictEqual(parsed.comments.length, 2);
  assert.strictEqual(parsed.comments[0].authorHandle, 'alice');
  assert.strictEqual(parsed.comments[1].parentId, '1000000001');
  assert.deepStrictEqual(J(sb.parse('not json')), { comments: [], bottomCursor: '', focal: null });
  // reset / cancel
  const notes = [], sent = [];
  const sb2 = { postScope: { postId: '1' }, scopeTotalUnreplied: 5, uncertainItems: [1],
    currentItems: [2], repliedItems: [3], filteredBlacklistCount: 4, reviewFinished: true,
    reviewNotice: 'n', reviewNoticeKind: 'err', finishedWhileClosed: true,
    patrolScanSeq: 7, draftInFlight: true, scanning: true,
    notifyPending: () => notes.push('notify'),
    chrome: { runtime: { sendMessage: (m) => sent.push(m), lastError: null } } };
  vm.runInNewContext(code.slice(code.indexOf('function resetPostScopeState()'),
    code.indexOf('function fetchTweetDetail')) +
    '\nthis.reset = resetPostScopeState; this.cancel = cancelReplyGuardScan;', sb2);
  sb2.reset();
  assert.deepStrictEqual(J([sb2.postScope, sb2.currentItems, sb2.reviewNotice, notes]),
    [null, [], '', ['notify']]);
  sb2.postScope = { postId: '9' };
  await sb2.cancel();
  assert.deepStrictEqual(J([sb2.patrolScanSeq, sb2.scanning, sb2.postScope, sent]),
    [8, false, null, [{ type: 'xam_grok_cancel', kind: 'text' }]]);
  // 焦点捕获/恢复
  const capSeg = code.slice(code.indexOf('const ae0 = document.activeElement;'),
    code.indexOf('const previousGrid'));
  const ae = { getAttribute: (k) => k === 'data-rv-draft' ? '2' : null,
    selectionStart: 3, selectionEnd: 7 };
  const sb3 = { document: { activeElement: ae }, host: { contains: () => true } };
  vm.runInNewContext(capSeg + '\nthis.cap = focusCap; this.attrs = FOCUS_ID_ATTRS;', sb3);
  assert.deepStrictEqual(J(sb3.cap), { rv: null, act: null, i: null, v: null, draft: '2', start: 3, end: 7 });
  const restStart = code.indexOf('if (focusCap && (focusCap.rv');
  const restSeg = code.slice(restStart, code.indexOf('stopScanCanvas();', restStart));
  const events = [];
  const cand = (id, attrs, disabled) => ({ id, disabled: !!disabled,
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    focus: () => events.push('focus:' + id),
    setSelectionRange: (a, b) => events.push('sel:' + id + ':' + a + '-' + b) });
  const sb4 = { host: { querySelectorAll: () => [cand('a', { 'data-rv-draft': '1' }),
      cand('b', { 'data-rv-draft': '2' })] },
    focusCap: sb3.cap, FOCUS_ID_ATTRS: sb3.attrs };
  vm.runInNewContext(restSeg, sb4);
  assert.deepStrictEqual(events, ['focus:b', 'sel:b:3-7']);
  // 丘比特小函数
  const sb5 = { window: { XAM: { aiSpriteCore: { actionSpirit: (p) => '<svg>' + p + '</svg>' } } },
    esc: (s) => String(s), R: { MAX_LIKE_BATCH: 30,
      blacklistHandles: (b) => (b || []).map((x) => String(x).toLowerCase()) },
    state: { blacklist: ['Mallory'] }, low: (s) => String(s || '').toLowerCase() };
  const names = ['spiritAction', 'cleanHandle', 'isLikeBlacklisted', 'replyAllSpirit',
    'likeAllSpirit', 'cupidArrowSvg', 'isLikeButtonLiked', 'extractStatusParts'];
  vm.runInNewContext(code.slice(code.indexOf('const NON_LIKE_LABEL_RE'), code.indexOf('let likeRun')) +
    '\n' + names.map((n) => extractFn(code, n)).join('\n') +
    '\nthis.api = {' + names.join(',') + '};', sb5);
  const A = sb5.api;
  assert.ok(A.cupidArrowSvg().startsWith('<svg viewBox="0 0 48 20"'));
  assert.deepStrictEqual(['@alice', '@@bob', ''].map((v) => A.cleanHandle(v)), ['alice', 'bob', '']);
  assert.deepStrictEqual(['mallory', 'alice'].map((v) => A.isLikeBlacklisted(v)), [true, false]);
  const btn = (tid, label, cls, pressed) => ({ className: cls || '',
    getAttribute: (k) => k === 'data-testid' ? tid : k === 'aria-label' ? label
      : k === 'aria-pressed' ? pressed : null });
  assert.deepStrictEqual([btn('unlike', ''), btn('like', '点赞'), btn('', '已点赞'),
    btn('', '', 'text-magenta-500'), btn('', 'Like', '', 'true'), null].map((b) => A.isLikeButtonLiked(b)),
    [true, false, true, true, true, false]);
  assert.deepStrictEqual(J(['/alice/status/123456', 'https://twitter.com/i/web/status/555',
    '/alice'].map((h) => A.extractStatusParts(h))),
    [{ authorHandle: 'alice', id: '123456' }, { authorHandle: '', id: '555' }, null]);
});

test('reply-review.css：目标规则数值自有化、布局语义不变', () => {
  const css = src('reply-review.css');
  assert.ok(css.includes('.xam-rv-modal.is-intro header{text-align:left;width:100%;box-sizing:border-box;padding:13px 15px 11px}'));
  assert.ok(css.includes('.xam-rv-intro-body{padding:25px 23px 29px;display:flex;flex-direction:column;align-items:center;text-align:center}'));
  assert.ok(css.includes('.rg-risk-chip.is-ai{ background: rgba(14, 165, 233, .12); color: #075985; }'));
  assert.ok(css.includes('dark"] #xam-rv-root .rg-risk-chip.is-ai{color:#7cc7f5}'));
});

test('十文件提及清零（reply-review 第十九批清零）', () => {
  for (const f of ['reply-review.css', 'draft-photo-core.js', 'archive-collect.js', 'popup.js',
    'hover-intent.js', 'text-core.js', 'mutual.js', 'bridge-core.js', 'app-ready.js']) {
    assert.ok(!src(f).includes('商店版'), f + ' 不再有商店版出处');
  }
  const rv = src('reply-review.js');
  assert.strictEqual((rv.match(/商店版/g) || []).length, 0, 'reply-review 第十九批飞行段清零');
});

Promise.all(pending).then(() => {
  console.log('e-class-batch15b ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
});
