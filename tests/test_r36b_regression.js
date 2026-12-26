'use strict';
/* 第三十六轮 B：滚动降级/书签/新手引导/关联词/卡顿专项回归（探针实证）。
 * 滚动：r35 豁免祖先只认 rv/xwb/xf 根，body 级 owned portal（break
 *   弹窗/hotpeek）豁免不命中；入场 break-card/analysis-hist/skel/
 *   ins-spell/ins-loading/peek-rise/rg-card 与 spinner bench-ref/
 *   trend 刷新/xgai-scan-bar 漏豁免；vis/radar spinner 在伪元素上。
 * 书签：contains 未知时新建文件夹以空集+新夹落缓存抹掉原有成员；
 *   写在途跨 contains 30s 过期点同样丢其余成员。
 * 引导：数据先齐 reward→persona 完成后下次又补弹 welcome；persona
 *   上限字素口径与 maxlength 码元口径不一致，emoji 草稿点 chip 超限
 *   被保存 slice 截半截、slice 劈代理对。
 * 关联词：peekProfile 不排未来帖；旧画像 #港卡汇丰 整串成词且专名被
 *   gram 包含过滤删掉，回复/转帖/未来帖进旧画像。
 * 无新文案，三语无变更。 */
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

t('滚动：豁免祖先含 owned/author-card，入场/spinner/伪元素补齐', () => {
  const css = read('src/settings.js');
  assert.ok(css.includes(':is(#xam-rv-root,.xwb-root,.xf-root,[data-xam-owned],[data-xam-author-card],.xwb-pub-notice)') /* r54c 祖先扩 pub-notice */,
    '豁免祖先未含 body 级 owned portal 根');
  for (const sel of ['.xwb-break-card', '.xwb-analysis-hist', '.xwb-skel', '.xwb-ins-spell',
    '.xwb-ins-loading', '.peek-rise', '.rg-cards.is-revealing .rg-card', '.xf-bench-ref.spinning',
    '.xwb-trend-card.is-loading .xwb-ins-refresh svg', '.xgai-scan-bar'])
    assert.ok(css.includes(sel), 'CSS 豁免缺 ' + sel);
  assert.ok(css.includes(':is(.vis-sheet .v-go:disabled)::before'), 'vis 扫描钮伪元素 spinner 未豁免');
  assert.ok(css.includes(':is(.xwb-radar-scan)::after'), 'radar-scan 伪元素未豁免');
});

/* ---- 书签 vm 切片（同 r35b harness） ---- */
const content = read('src/content.js');
const seg = content.slice(content.indexOf('/* ---------- 书签文件夹菜单'), content.indexOf('function markdownMenuHook()'));
function makeCtx() {
  let resp = null, fakeNow = Date.now();
  const ctx = { console, setTimeout, clearTimeout, AbortController, JSON, Promise, Map, Set,
    Date: { now: () => fakeNow },
    t: (s) => s, L3: (zh) => zh, location: { pathname: '/home' },
    document: { cookie: 'ct0=TESTCSRF', addEventListener: () => {} },
    state: { self: 'alice' }, S: { bookmarkFolders: true },
    innerWidth: 1200, innerHeight: 800, tweetIdOf: () => '100', renderToast: () => {},
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: () => {} } }, runtime: {} },
    fetch: async (url, init) => typeof resp === 'function' ? resp(url, init) : resp };
  ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.API={bkFetchContains,bkRender,bkOnKey,bkOnClick,bkContainsOf,' +
    'setWrap:(w)=>{bkWrap=w;},setRoot:(r)=>{bkRoot=r;},setAnchor:(a,tid)=>{bkAnchor=a;bkTweet=tid;},' +
    'setFolders:(f)=>{bkFolders=f;bkFoldersOwner="alice";}};', ctx);
  const wrap = (items) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items } } } } } }) });
  const ok = { ok: true, status: 200, json: async () => ({ data: {} }) };
  const art = { querySelector: () => ({}) };
  ctx.API.setAnchor({ isConnected: true, closest: () => art,
    getBoundingClientRect: () => ({ width: 20, height: 20, top: 100, bottom: 120, left: 100, right: 120 }) }, '100');
  const wrapEl = { dataset: {}, style: {}, offsetHeight: 300, _html: '',
    set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html; },
    querySelector: () => null, querySelectorAll: () => [] };
  ctx.API.setWrap(wrapEl); ctx.API.setRoot({ activeElement: null });
  return { ctx, API: ctx.API, wrap, ok, setResp: (r) => { resp = r; }, advance: (ms) => { fakeNow += ms; } };
}

t('书签：contains 未知时新建回读真值，不抹原有成员', async () => {
  const h = makeCtx();
  h.API.setFolders([{ id: '1', name: '旧夹' }]);
  h.setResp((url) => {
    if (url.includes('createBookmarkFolder')) return h.ok;
    if (url.includes('BookmarkFoldersSlice')) return h.wrap([
      { id: '1', name: '旧夹', contains_requested_tweet: true },
      { id: '2', name: '新夹', contains_requested_tweet: true }]);
    return h.ok;
  });
  const input = { value: '新夹', disabled: false, classList: { contains: (c) => c === 'in', add: () => {} } };
  await h.API.bkOnKey({ key: 'Enter', isTrusted: true, target: input, preventDefault: () => {} });
  assert.deepStrictEqual([...h.API.bkContainsOf('100')].sort(), ['1', '2'],
    '新建后 contains 只剩新夹，原有成员被抹');
});

t('书签：写在途跨 contains 过期点不丢其余成员', async () => {
  const h = makeCtx();
  h.API.setFolders([{ id: '1', name: '甲' }, { id: '2', name: '乙' }]);
  h.setResp(h.wrap([
    { id: '1', name: '甲', contains_requested_tweet: true },
    { id: '2', name: '乙', contains_requested_tweet: true }]));
  await h.API.bkFetchContains('100');
  h.setResp(() => { h.advance(31000); return h.ok; }); // remove 在途跨 30s 过期
  const el = { getAttribute: () => '1', classList: { add: () => {}, remove: () => {} },
    closest: () => el };
  await h.API.bkOnClick({ isTrusted: true, target: el });
  assert.deepStrictEqual([...h.API.bkContainsOf('100')], ['2'], '移出后其余成员被过期空集抹掉');
});

t('引导：reward 先行做完不回弹 welcome', () => {
  const O = require(path.join(ROOT, 'src/onboarding-core.js'));
  const miles = { earn: { verifiedFollowers: 10 }, postCount: 3, relationCount: 2 };
  let s = {};
  assert.strictEqual(O.nextStage({ ...s, milestones: miles }).stage, 'reward');
  s = O.markSeen(s, 'reward');
  s = O.markSeen(s, 'persona');
  assert.strictEqual(s.completed, true, 'reward+persona 未置 completed');
  assert.strictEqual(O.nextStage({ ...s, milestones: miles }).stage, null, '完成后又补弹 welcome');
  assert.strictEqual(O.nextStage({ celebrated: true, personaDone: true, milestones: miles }).stage, null);
});

t('引导：persona 码元口径，emoji 草稿点 chip 不超限不截半截', () => {
  const O = require(path.join(ROOT, 'src/onboarding-core.js'));
  const chip = '口语短句，少用破折号';
  const draft = '😀'.repeat(1245); // 2490 码元
  assert.strictEqual(O.togglePersonaChip(draft, chip), draft, '装不下整段仍追加超限');
  const fits = '😀'.repeat(1230); // 2460 码元 + ；+ chip 10 = 2471
  const out = O.togglePersonaChip(fits, chip);
  assert.ok(out.length <= 2500 && O.personaChipOn(out, chip), '装得下时 chip 未整段入选');
  const capped = O.capPersona('a'.repeat(2499) + '😀');
  assert.strictEqual(capped.length, 2499, '封顶劈代理对留孤立代理');
  assert.ok(!/[\ud800-\udbff]$/.test(capped));
  assert.ok(O.buildPersona([], '😀'.repeat(1500)).length <= 2000, 'buildPersona emoji 笔记超码元上限');
  const wb = read('src/workbench.js'), opt = read('src/options.js');
  assert.ok(wb.includes('ocp.capPersona(e.target.value)'), 'workbench 输入封顶未走 capPersona');
  assert.ok(opt.includes('oc.capPersona(s)'), 'options persona 封顶未走 capPersona');
});

t('关联词：画像排未来帖，旧画像 hashtag 专名可命中', () => {
  const WB = require(path.join(ROOT, 'src/workbench-core.js'));
  const now = Date.now();
  const prof = WB.peekProfile([
    { text: '汇丰港卡入金教程分享经验总结啊', views: 99999, createdAt: now + 10 * 864e5 },
    { text: '人工智能大模型工作流提示词分享', views: 1000, createdAt: now - 864e5 }], now);
  assert.ok(!prof.keywords.includes('汇丰') && prof.keywords.includes('人工智能'),
    '未来帖进画像: ' + prof.keywords.join(','));
  const bp = WB.buildProfile([{ text: '#港卡汇丰 入金教程分享' }], now);
  assert.ok(bp.keywords.includes('港卡') && bp.keywords.includes('汇丰'),
    'hashtag 专名未入旧画像: ' + bp.keywords.join(','));
  const radar = WB.buildRadar([{ id: '1', text: '港卡入金汇丰开户排队中啊', authorHandle: 'bob',
    views: 5000, createdAt: now - 3600e3 }], now, { profile: bp });
  assert.ok(radar.items[0].isHighMatch && radar.items[0].matchedTerms.includes('港卡'),
    '旧画像专名未命中热帖');
  const bp2 = WB.buildProfile([
    { text: '汇丰港卡入金教程分享经验总结', kind: 'retweet', createdAt: now - 864e5 },
    { text: '众安开户入金压舱教程分享经验', kind: 'reply', createdAt: now - 864e5 },
    { text: '人工智能大模型工作流提示词分享', createdAt: now + 10 * 864e5 }], now);
  assert.ok(!bp2.keywords.includes('汇丰') && !bp2.keywords.includes('众安') &&
    !bp2.keywords.includes('人工智能'), '回复/转帖/未来帖进旧画像: ' + bp2.keywords.join(','));
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
