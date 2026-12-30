/* E 类切除第八批回归：workbench 对标详情组与 content 书签 picker 组
 * 自有重写后口径不变。两段均用源码切片真执行，不是静态扫描。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const NOW = Date.parse('2026-12-29T12:00:00Z');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const ct = fs.readFileSync(path.join(__dirname, '..', 'src/content.js'), 'utf8');
const slice = (src, a, b) => {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return src.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fixedDate = Object.assign(function (...a) { return new Date(...a); },
  { now: () => NOW, parse: Date.parse, UTC: Date.UTC });

/* ---- workbench 对标详情切片真执行 ---- */
function benchSandbox(lg, extra) {
  const b = { handle: 'Alice', name: 'Alice<名>', avatar: 'https://pbs.twimg.com/a.jpg', posts: 12,
    updatedAt: NOW - 7200000, lastError: '', voiceWriteCount: 2,
    styleCard: { text: '开场：先抛结论\n语气：短句\n随便一行' },
    formula: { text: 'x', bullets: ['开头：结论'], topics: ['选题一'] },
    top: [{ id: '1', text: '爆款帖一', views: 50000, engRate: .02, bookmarks: 10, url: 'https://x.com/Alice/status/1' },
      { id: '2', text: '第二帖', views: 10000, engRate: .01, bookmarks: 0 }],
    stats: { followers: 12345, d7: { count: 5, avgViews: 30000, engRate: .015, mediaRate: .4 },
      hasData: true, trend14: Array.from({ length: 14 }, (_, i) => ({ views: 1000 * (i + 1) })) } };
  const sb = Object.assign({ esc, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>', C,
    G: { XAM: { BenchmarksCore: null, InsightCore: { classifyVelocity: () => 'viral' } } },
    Sprite: { SCHOLAR_MASCOT_SVG: '<svg data-scholar></svg>', velocitySvg: (v) => '<svg data-vel="' + v + '"></svg>' },
    benchmarks: [b], benchState: { updatedAt: NOW - 3600000 }, bmSync: null, bmRateLimitedUntil: 0,
    bmDetail: 'alice', voiceSel: null, bmRange: 7, bmSort: 'views', bmLoading: {}, bmCardEdit: null,
    bmStyleBusyHandle: '', bmStyleError: null, bmFormulaBusyHandle: '', voiceLooks: {},
    studioLib: {}, myPosts: [], bmInsight: {}, bmDrawer: null, bmGroup: 'all', bmAddError: '',
    bmImportOpen: false, bmImportText: '',
    formulaBulletsHtml: (l) => '<ul>' + l.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>',
    bmErrorText: (e) => 'ERR:' + e, voiceLookLabel: (lk) => lk.id,
    tweetTitleAttr: (a) => esc(a || ''), velTipHtml: () => '', panelVelocityText: (v) => String(v),
    Date: fixedDate }, extra || {});
  vm.runInNewContext(slice(wb, '  function bmSyncBarHtml()', '  /* 精灵菜单 portal')
    + '\nthis.__api={renderBench,bmSyncBarHtml,bmUpdAgoText};', sb);
  return sb.__api;
}

ok('对标详情三语渲染：头部/资料/统计/公式/风格卡/榜单/同步条', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = benchSandbox(lg).renderBench();
    for (const frag of ['xwb-bmhead', 'xwb-bmprofile', 'xwb-bmstats', 'xwb-bmformula',
      'xwb-bmcardtext', 'xwb-hitlist', 'xwb-bm-syncbar', 'data-act="bm-write"',
      'data-act="bm-borrow"', 'Alice&lt;名&gt;']) assert.ok(html.includes(frag), lg + ' ' + frag);
    const pts = /<polyline points="([^"]+)"/.exec(html)[1].split(' ');
    assert.strictEqual(pts.length, 14, lg + ' 趋势 14 点自绘几何');
    assert.ok(pts[0].startsWith('6.0,'), lg + ' 趋势自绘起点');
  }
});

ok('对标详情空态/流速/错误/编辑态与同步条四态', () => {
  assert.ok(benchSandbox('zh', { bmDetail: 'ghost' }).renderBench().includes('未找到该对标账号'));
  const vel = benchSandbox('zh', { bmSort: 'velocity', benchmarks: [{ handle: 'Alice', name: 'A', posts: 1,
    updatedAt: NOW - 30000, top: [{ id: '9', text: '流速帖', views: 9000, velocity: 42, engRate: .03 }], stats: null }] }).renderBench();
  assert.ok(vel.includes('xwb-vel-hot') && vel.includes('刚刚更新'));
  const err = benchSandbox('zh', { benchmarks: [{ handle: 'Alice', name: 'A', posts: 0, lastError: 'boom', top: [], stats: null }] }).renderBench();
  assert.ok(err.includes('ERR:boom'));
  assert.ok(benchSandbox('zh', { bmCardEdit: { handle: 'Alice', draft: '草稿<稿>' } }).renderBench().includes('草稿&lt;稿&gt;'));
  assert.ok(benchSandbox('zh', { bmRateLimitedUntil: NOW + 125000 }).bmSyncBarHtml().includes('限流冷却中（约 3m）'));
  assert.ok(benchSandbox('en', { bmSync: { done: 2, total: 5 } }).bmSyncBarHtml().includes('Syncing 2/5'));
  const none = benchSandbox('ja', { benchState: null, benchmarks: [] }).bmSyncBarHtml();
  assert.ok(none.includes('自動巡回更新') && none.includes('disabled'));
  const api = benchSandbox('zh');
  assert.strictEqual(api.bmUpdAgoText({ updatedAt: NOW - 7200000 }), '2 小时前更新');
  assert.strictEqual(api.bmUpdAgoText({}), '');
});

/* ---- content 书签 picker 切片真执行 ---- */
function bkSandbox(extra) {
  const calls = [];
  const sb = Object.assign({ console, t: (s) => s, L3: (zh) => zh,
    window: { innerWidth: 1000, innerHeight: 800, XAM: null },
    document: { documentElement: null, createElement: () => ({ style: {}, dataset: {}, appendChild() {}, addEventListener() {} }) },
    S: { bookmarkFolders: true }, BK_CSS: '.bk{}', tweetIdOf: (a) => a && a.__id,
    bkHost: {}, bkRoot: { activeElement: null }, bkWrap: null, bkAnchor: null, bkTweet: '111',
    bkFolders: [{ id: 'f1', name: '收藏<夹>' }, { id: 'f2', name: '' }],
    bkFoldersAt: NOW, bkGen: 1, bkBusyN: 0, bkOpenT: null, bkHideT: null, bkRefreshT: null,
    bkDraftKeep: '', bkDraftDrop: '', bkListScrollKeep: 0,
    setTimeout: (f, ms) => { calls.push(['timer', ms]); return 7; }, clearTimeout: () => {},
    renderToast: (m) => calls.push(['toast', m]), Date: fixedDate }, extra || {});
  sb.bkEnabled = () => true; sb.bkSyncOwner = () => 'me'; sb.bkWriteOwnerOk = () => true;
  sb.bkContainsOf = () => new Set(['f1']); sb.bkContainsFailed = () => false; sb.bkTheme = () => 'dark';
  sb.bkFolderColor = () => '#123456';
  sb.bkFetchFolders = async () => sb.bkFolders; sb.bkFetchContains = async () => new Set(['f1']);
  sb.bkGql = async (op, m, v) => { calls.push(['gql', op, v]); };
  sb.bkSetContains = (id, s) => calls.push(['set', id, [...s]]);
  sb.bkMarkContainsFail = (id) => calls.push(['fail', id]); sb.bkMaybeReloadFolderPage = () => {};
  sb.__calls = calls;
  vm.runInNewContext(slice(ct, '  function bkEnsure()', '  // 正在浏览该文件夹页')
    + '\nthis.__api={bkRender,bkPosition,bkOnKey,bkOnClick,bkErrToast,set:(k,v)=>{eval(k+"=v");},get:()=>({bkWrap,bkTweet})};', sb);
  return sb;
}
const fakeWrap = () => {
  const wrap = { style: {}, dataset: {}, innerHTML: '', offsetHeight: 300,
    __inp: { value: '', disabled: false, classList: { contains: (c) => c === 'in' } },
    __list: { scrollTop: 0 }, __items: [],
    querySelector(sel) { return sel === '.in' ? wrap.__inp : sel === '.list' ? wrap.__list : null; },
    querySelectorAll(sel) { return sel === '.it' ? wrap.__items : []; },
    contains: () => false, matches: () => false };
  return wrap;
};
const fakeAnchor = (rect) => ({ isConnected: true, getBoundingClientRect: () => rect,
  closest: () => ({ __id: '111', querySelector: () => null }) });

ok('书签 picker 三态渲染与自绘丝带图标', () => {
  const html = {};
  for (const state of ['loading', 'error', 'menu']) {
    const sb = bkSandbox(); const w = fakeWrap();
    sb.__api.set('bkWrap', w);
    sb.__api.set('bkAnchor', fakeAnchor({ left: 100, right: 140, top: 100, bottom: 120, width: 40, height: 20 }));
    sb.__api.bkRender(state); html[state] = w.innerHTML;
    assert.strictEqual(w.style.left, '148px', state + ' 贴锚点右侧');
    assert.strictEqual(w.dataset.theme, 'dark');
  }
  assert.ok(html.loading.includes('正在读取书签文件夹'));
  assert.ok(html.error.includes('读取失败') && html.error.includes('disabled'));
  assert.ok(html.menu.includes('已保存到：') && html.menu.includes('收藏&lt;夹&gt;'));
  assert.ok(html.menu.includes('role="menuitemcheckbox" aria-checked="true"'));
  assert.ok(html.menu.includes('M6.6 3.4h10.8'), '丝带自绘几何');
});

ok('书签 picker 定位翻转/离屏收起', () => {
  const pos = (rect) => {
    const sb = bkSandbox(); const w = fakeWrap(); w.style.display = 'block';
    sb.__api.set('bkWrap', w); sb.__api.set('bkAnchor', fakeAnchor(rect));
    sb.__api.bkPosition();
    return [w.style.left, w.style.top, w.style.display, sb.__api.get().bkTweet];
  };
  assert.deepStrictEqual(pos({ left: 900, right: 940, top: 700, bottom: 720, width: 40, height: 20 }),
    ['600px', '492px', 'block', '111'], '右侧放不下翻左并夹顶');
  assert.strictEqual(pos({ left: -100, right: -60, top: 10, bottom: 30, width: 40, height: 20 })[2], 'none', '离屏收起');
  assert.strictEqual(pos({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 })[2], 'none', '零 rect 收起');
});

ok('书签 picker 键盘导航/点击切换/合成守卫/错误分型', async () => {
  const sb = bkSandbox(); const w = fakeWrap();
  const items = ['f1', 'f2'].map((id) => {
    const it = { id, tabIndex: -1, classList: { contains: (c) => c === 'it', add() {}, remove() {} },
      getAttribute: (k) => (k === 'data-id' ? id : null),
      focus() { it.focused = true; }, scrollIntoView() { it.scrolled = true; } };
    it.closest = () => it; return it;
  });
  w.__items.push(...items);
  sb.__api.set('bkWrap', w);
  const ev = (key, target) => ({ key, target, isTrusted: true, preventDefault() { this.pd = true; } });
  await sb.__api.bkOnKey(ev('ArrowDown', items[0]));
  assert.ok(items[1].focused && items[1].tabIndex === 0 && items[0].tabIndex === -1);
  items.forEach((i) => { i.focused = false; });
  await sb.__api.bkOnKey(ev('Home', items[1]));
  assert.ok(items[0].focused && w.__list.scrollTop === 0);
  await sb.__api.bkOnClick({ isTrusted: true, target: items[0] });
  assert.ok(JSON.stringify(sb.__calls).includes('removeFromFolder'), '已在夹点击移出');
  const sb2 = bkSandbox(); const w2 = fakeWrap();
  sb2.__api.set('bkWrap', w2);
  sb2.__api.set('bkAnchor', fakeAnchor({ left: 1, right: 2, top: 1, bottom: 2, width: 1, height: 1 }));
  sb2.bkContainsOf = () => new Set();
  await sb2.__api.bkOnClick({ isTrusted: true, target: items[1] });
  assert.ok(JSON.stringify(sb2.__calls).includes('addToFolder'), '未在夹点击加入');
  const sb3 = bkSandbox();
  await sb3.__api.bkOnClick({ isTrusted: false, target: items[0] });
  assert.strictEqual(sb3.__calls.length, 0, '合成 click 不写');
  assert.ok(sb.__api.bkErrToast({ status: 429 }, 'x').includes('限流'));
  assert.strictEqual(sb.__api.bkErrToast({ status: 400 }, '兜底'), '兜底');
});

ok('本批段落商店版出处注释已清', () => {
  const benchSeg = slice(wb, '  function bmSyncBarHtml()', '    const statOf = (b) =>');
  assert.ok(!benchSeg.includes('商店版'), '对标详情段出处注释清零（列表段属下批）');
  const bkSeg = slice(ct, '  function bkEnsure()', '  // 正在浏览该文件夹页');
  assert.ok(!bkSeg.includes('商店版'), '书签 picker 段出处注释清零');
});

(async () => {
  // async ok() 上方已同步计数；等待微任务后汇总
  await new Promise((r) => setTimeout(r, 50));
  console.log('e-class-batch8 ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
