/* E 类切除第十二批回归：workbench 庆祝/新手引导组与 content 路由收
 * 浮层/发布定位组自有重写后口径不变。两段均用源码切片真执行，
 * 不是静态扫描。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
const OC = require('../src/onboarding-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const ct = fs.readFileSync(path.join(__dirname, '..', 'src/content.js'), 'utf8');
const slice = (src, a, b) => {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return src.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---- workbench 庆祝/新手引导切片真执行 ---- */
function wbSandbox(lg, extra) {
  const sb = Object.assign({
    esc, C, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>',
    Sprite: { MASCOT_CLOUD_SVG: '<svg data-cloud></svg>' },
    earnings: { dailyRows: [{ views: 5 }], status: 'enrolled', enrolled: true, series: [{ views: 3 }] },
    myPosts: [{ id: '1' }],
    account: { handle: 'Stone', name: '顽石', avatar: 'https://pbs.twimg.com/a.jpg' },
    isAnalyticsLocked: () => false,
    onboardStartedMap: { stone: 123 }, onboardHandle: () => 'stone',
    celebrateSeen: {}, celebrateStep: 1, celebratePersonaDraft: '',
    onboardCore: () => OC, onboardDismissed: false,
    settings: { earnSyncIntervalMin: 5 },
    capSmallMap: (m) => m, plainW: (v) => !!v && typeof v === 'object',
    chrome: { storage: { local: { set() {}, get(k, cb) { cb({}); } } } },
    render: () => {}, console,
  }, extra || {});
  vm.runInNewContext(slice(wb, '  function markCelebrated()', '  /* 蓝V洞察卡')
    + '\nthis.__api={renderCelebrate,renderCelebratePersona,renderOnboardingGuide,'
    + 'celebFirstHtml,personaChipHtml,celebTrustHtml,onboardStepHtml,onboardCompactHtml};', sb);
  return sb.__api;
}

ok('庆祝首步三语渲染：已开通/未开通副标题与第二项、头像与首字母占位', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = wbSandbox(lg).renderCelebrate();
    for (const frag of ['xwb-celeb-modal', 'data-act="celebrate-dismiss"', 'data-act="celebrate-next"',
      'data-act="celebrate-skip"', 'celeb-sparks', 'sp sp-8', 'xwb-cele-ava', 'data-initial="顽"',
      'celeb-list'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
    assert.strictEqual((html.match(/<li>✓ /g) || []).length, 6, lg + ' 六项清单');
    const no = wbSandbox(lg, { earnings: { dailyRows: [{}], status: 'unknown2', series: [] },
      account: { handle: 'bob', name: '', avatar: '' } }).renderCelebrate();
    assert.ok(no.includes('xwb-cele-ava fb'), lg + ' 无头像首字母占位');
  }
  assert.ok(wbSandbox('zh').renderCelebrate().includes('创作者收益与状态已同步'), '已开通第二项');
  assert.ok(wbSandbox('zh', { earnings: { dailyRows: [{}], status: 'x' } }).renderCelebrate()
    .includes('收益门槛与进度已同步'), '未开通第二项');
  assert.strictEqual(wbSandbox('zh', { isAnalyticsLocked: () => true }).renderCelebrate(), '', 'locked 不弹');
  assert.strictEqual(wbSandbox('zh', { celebrateSeen: { stone: 1 } }).renderCelebrate(), '', '已看过不弹');
  assert.strictEqual(wbSandbox('zh', { onboardStartedMap: {} }).renderCelebrate(), '', '未曾未齐不误弹');
});

ok('庆祝第二步三语渲染：persona chips 选中态/信任行图标/字数/按钮组', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = wbSandbox(lg, { celebratePersonaDraft: '口语短句' }).renderCelebratePersona();
    for (const frag of ['xwb-cele-persona', 'data-act="celebrate-back"', 'xwbCelePersona',
      'maxlength="2500"', 'xwb-cele-trust', 'data-act="celebrate-home"',
      'data-act="celebrate-open-api"', 'data-act="celebrate-save-spirit"',
      'data-act="celebrate-open-pro"'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
    assert.ok(html.includes('✦ ') && html.includes('🛡 '), lg + ' 信任行首末图标');
  }
  const zh = wbSandbox('zh', { celebratePersonaDraft: '口语短句，少用破折号' }).renderCelebratePersona();
  assert.ok(zh.includes('xwb-cele-chip on'), '已选 chip 高亮');
  assert.ok(zh.includes('10 / 2500'), '字数计数');
  const bare = wbSandbox('en', { onboardCore: () => null }).renderCelebratePersona();
  assert.ok(!bare.includes('celebrate-persona-chip') && bare.includes('xwb-cele-trust'), '无 core 不崩');
  assert.ok(wbSandbox('en').renderCelebratePersona()
    .includes('Uses your X Grok account by default'), '英文信任首行固定文案');
});

ok('新手引导三语渲染：完整三步/紧凑缺失步/间隔读设置/显隐口径', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const full = wbSandbox(lg, { earnings: {}, myPosts: [] }).renderOnboardingGuide('full');
    for (const frag of ['xwb-ob-modal', 'data-onboard-target="step1"', 'data-onboard-target="step2"',
      'data-onboard-target="stepContent"', 'xwb-ob-prog">0/3', 'data-act="dismiss-onboard"',
      'data-act="persona-preset"', 'https://x.com/lostindream'])
      assert.ok(full.includes(frag), lg + ' ' + frag);
    const c1 = wbSandbox(lg, { earnings: { series: [{ views: 1 }] }, myPosts: [{}] })
      .renderOnboardingGuide('compact');
    assert.ok(c1.includes('compact') && c1.includes('step1'), lg + ' 紧凑缺收益步');
    const c3 = wbSandbox(lg, { earnings: { hasData: true, series: [{ views: 2 }] }, myPosts: [] })
      .renderOnboardingGuide('compact');
    assert.ok(c3.includes('stepContent'), lg + ' 紧凑缺爆款步');
  }
  assert.ok(wbSandbox('zh', { earnings: {}, myPosts: [] }).renderOnboardingGuide('full')
    .includes('每 5 分钟'), '间隔读设置');
  assert.ok(wbSandbox('zh', { earnings: {}, myPosts: [], settings: { earnSyncIntervalMin: 7 } })
    .renderOnboardingGuide('full').includes('每 3 分钟'), '脏间隔回退 3');
  assert.strictEqual(wbSandbox('zh').renderOnboardingGuide('full'), '', '已有数据完整版不显');
  assert.strictEqual(wbSandbox('zh', { earnings: {}, myPosts: [], onboardDismissed: true })
    .renderOnboardingGuide('full'), '', '已关闭不显');
  assert.strictEqual(wbSandbox('zh', { earnings: {}, myPosts: [] })
    .renderOnboardingGuide('compact'), '', '全缺紧凑版不显');
});

/* ---- content 路由收浮层/发布定位切片真执行 ---- */
function ctSandbox(extra) {
  const log = [];
  const listeners = {};
  const mkEl = (name, dataset) => ({ name, dataset: dataset || {}, hidden: false,
    remove() { log.push('remove:' + name); } });
  const sb = Object.assign({
    console, log,
    hideWriteMenu: (v) => log.push('hideWriteMenu:' + v),
    hideHeatTip: () => log.push('hideHeatTip'),
    hideBadgeTip: () => log.push('hideBadgeTip'),
    bkHideNow: () => log.push('bkHideNow'),
    closeAiMenu: () => log.push('closeAiMenu'),
    clearRankLink: () => log.push('clearRankLink'),
    rankBackVisible: (v) => log.push('rankBackVisible:' + v),
    hideRankSettings: () => log.push('hideRankSettings'),
    rankPendingJump: { id: 1 }, rankSavedScrollY: 42,
    aiCardEl: mkEl('ai', { xamRouteAction: '1' }), ideaCardEl: mkEl('idea'),
    optCardEl: mkEl('opt'), cfBarEl: mkEl('cf'), cfBarOpen: true,
    SRC: 'SRCX', INGEST_NONCE: 'nonce1', DIAG: 'DIAGX',
    ingest: (b) => log.push('ingest:' + b.length),
    updateUsers: (b) => log.push('users:' + b.length),
    ingestRels: (b) => log.push('rels:' + b.length),
    chan: { boot: false, resp: 0, lastOp: '', hit: 0, lastTweets: 0 },
    showDiag: false, renderDiag: () => log.push('renderDiag'),
    applyArticlesRoutePanels: () => log.push('applyArticles'),
    isArticlesRoute: () => false,
    detectSelf: () => log.push('detectSelf'),
    scheduleScan: (v) => log.push('scheduleScan:' + v),
    lastRoutePath: '/home', lastRouteSearch: '',
    location: { pathname: '/home', search: '', hash: '', origin: 'https://x.com',
      replace: (u) => log.push('replace:' + u) },
    history: { state: null, replaceState: (s, t, u) => log.push('replaceState:' + u) },
    document: { querySelectorAll: () => [] },
    matchMedia: () => ({ matches: false }),
    isInsideQuotedCard: () => false,
    AbortController, setTimeout: (f, ms) => { log.push('timer:' + ms); return 1; },
  }, extra || {});
  sb.window = { addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); } };
  vm.runInNewContext(slice(ct, '  /* 路由切换收浮层', '  revealPublishedPost();')
    + '\nthis.__api={closeRouteFloatingLayers,revealPublishedPost,routePathChanged,revealTargetOf};', sb);
  return { sb, log, listeners, api: sb.__api };
}

ok('路由收浮层真执行：六类浮层全收、带动作卡删纯复制卡留、状态清零', () => {
  const r = ctSandbox();
  r.api.closeRouteFloatingLayers();
  assert.deepStrictEqual(r.log, ['hideWriteMenu:true', 'hideHeatTip', 'hideBadgeTip', 'bkHideNow',
    'closeAiMenu', 'clearRankLink', 'rankBackVisible:false', 'remove:ai', 'remove:idea',
    'remove:opt', 'hideRankSettings']);
  assert.strictEqual(r.sb.rankPendingJump, null);
  assert.strictEqual(r.sb.rankSavedScrollY, null);
  assert.strictEqual(r.sb.aiCardEl, null);
  assert.strictEqual(r.sb.cfBarEl.hidden, true);
  assert.strictEqual(r.sb.cfBarOpen, false);
  const pure = ctSandbox({ aiCardEl: { dataset: {}, remove() { throw new Error('纯复制卡不应删'); } } });
  pure.api.closeRouteFloatingLayers();
  assert.ok(pure.sb.aiCardEl, '纯复制卡保留');
});

ok('路由消息真执行：同路径去重/真实变化收层/伪造源与错 nonce 拒绝', () => {
  const r = ctSandbox();
  const fire = (e) => r.listeners.message.forEach((f) => f(e));
  const base = { source: r.sb.window, origin: 'https://x.com' };
  fire(Object.assign({}, base, { data: { source: '__XAM_ROUTE__' } }));
  assert.deepStrictEqual(r.log, [], '同路径不收层');
  r.sb.location.pathname = '/explore'; r.sb.location.search = '?q=1';
  fire(Object.assign({}, base, { data: { source: '__XAM_ROUTE__' } }));
  assert.ok(r.log.includes('hideWriteMenu:true') && r.log.includes('applyArticles')
    && r.log.includes('detectSelf') && r.log.includes('scheduleScan:0'), '真实变化收层+切号感知');
  assert.strictEqual(r.sb.lastRoutePath, '/explore');
  const n = r.log.length;
  fire(Object.assign({}, base, { data: { source: '__XAM_ROUTE__' } }));
  fire({ source: {}, origin: 'https://x.com', data: { source: '__XAM_ROUTE__' } });
  fire(Object.assign({}, base, { data: { source: 'SRCX', nonce: 'bad', items: [1] } }));
  assert.strictEqual(r.log.length, n, '重复/伪造/错 nonce 均无动作');
  fire(Object.assign({}, base, { data: { source: 'SRCX', nonce: 'nonce1', items: [1, 2] } }));
  assert.ok(r.log.includes('ingest:2'), '正章入库');
  assert.strictEqual(r.api.routePathChanged('/explore'), false);
  assert.strictEqual(r.api.routePathChanged('/home'), true);
});

ok('发布定位真执行：片段解析/命中滚动高亮/未命中轮询/坏片段不动作', () => {
  const r0 = ctSandbox();
  assert.deepStrictEqual({ ...r0.api.revealTargetOf('#xam-post/123', '/Stone') },
    { id: '123', owner: 'Stone' });
  assert.strictEqual(r0.api.revealTargetOf('#other', '/Stone'), null);
  assert.strictEqual(r0.api.revealTargetOf('#xam-post/123', '/a/b'), null);
  const log2 = [];
  const article = { scrollIntoView: (o) => log2.push('scroll:' + o.behavior),
    animate: (k, o) => log2.push('animate:' + o.duration) };
  const anchor = { href: 'https://x.com/Stone/status/123',
    closest: (s) => (s === 'article' ? article : anchor) };
  const time = { closest: (s) => (s === 'article' ? article : anchor) };
  const loc = { pathname: '/stone', search: '?a=1', hash: '#xam-post/123',
    origin: 'https://x.com', replace: (u) => log2.push('replace:' + u) };
  const r = ctSandbox({ document: { querySelectorAll: () => [time] }, location: loc,
    history: { state: null, replaceState: (s, t, u) => { loc.hash = ''; log2.push('replaceState:' + u); } } });
  r.api.revealPublishedPost();
  assert.deepStrictEqual(log2, ['replaceState:/stone?a=1', 'scroll:smooth', 'animate:1800']);
  for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide', 'popstate'])
    assert.ok(r.listeners[ev] && r.listeners[ev].length === 1, '放弃监听 ' + ev);
  const loc2 = { pathname: '/Stone', search: '', hash: '#xam-post/999',
    origin: 'https://x.com', replace: () => {} };
  const miss = ctSandbox({ location: loc2,
    history: { state: null, replaceState: () => { loc2.hash = ''; } } });
  miss.api.revealPublishedPost();
  assert.ok(miss.log.includes('timer:250'), '未命中 250ms 轮询');
});

ok('本批段落商店版出处注释已清', () => {
  const wbSeg = slice(wb, '  /* 庆祝/新手引导组装', '  /* 蓝V洞察卡');
  assert.ok(!wbSeg.includes('商店版') && !wbSeg.includes('原版'), '庆祝/引导组出处注释清零');
  const ctSeg = slice(ct, '  /* 路由切换收浮层', '  revealPublishedPost();');
  assert.ok(!ctSeg.includes('商店版') && !ctSeg.includes('原版'), '路由收浮层/发布定位组出处注释清零');
});

console.log('e-class-batch12 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
