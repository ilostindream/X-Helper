/* E 类切除第九批回归：workbench 对标列表段与 content 私密对话组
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

/* ---- workbench 对标列表切片真执行 ---- */
const BC = {
  PRESET_TRACKS: [{ id: 'ai', zh: 'AI赛道' }, { id: 'fin', zh: '财经' }],
  PRESET_CREATORS: [
    { handle: 'Preset1', name: '预设一', track: 'ai', avatar: 'https://pbs.twimg.com/p.jpg' },
    { handle: 'Preset2', name: '预设二', track: 'ai' },
    { handle: 'Fin1', name: '财经一', track: 'fin' }],
  computePresetInstallState: () => ({ installed: 1, total: 3, allInstalled: false, missing: 2 }),
  getBenchmarkTopPosts: () => ({ top: [] }), buildFeatureSummary: () => '', buildBenchmarkStats: () => null,
};
function listSandbox(lg, extra) {
  const bms = [
    { handle: 'Alice', name: 'Alice<名>', avatar: 'https://pbs.twimg.com/a.jpg', track: 'ai', posts: 12,
      updatedAt: NOW - 3600000, stats: { d7: { avgViews: 1, peakViews: 50000, count: 3 }, hasData: true } },
    { handle: 'bob', name: 'Bob', track: 'custom', posts: 0, updatedAt: 0, lastError: 'boom', styleCard: { text: '' } },
    { handle: 'Carol', name: 'Carol', track: 'fin', posts: 5, updatedAt: NOW - 86400000,
      styleCard: { text: '卡' }, stats: { d7: { avgViews: 1, peakViews: 0, count: 0 }, hasData: true } }];
  const sb = Object.assign({ esc, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>', C,
    G: { XAM: { BenchmarksCore: BC, InsightCore: { classifyVelocity: () => 'viral' } } },
    Sprite: { SCHOLAR_MASCOT_SVG: '<svg data-scholar></svg>', velocitySvg: (v) => '<svg data-vel="' + v + '"></svg>' },
    benchmarks: bms,
    benchState: { updatedAt: NOW - 3600000, candidates: [
      { handle: 'Cand1', name: '候选一', maxViews: 88000 },
      { handle: 'Preset1', name: '预设一候选', maxViews: 0 },
      { handle: 'Alice', name: 'Alice' }] },
    bmSync: null, bmRateLimitedUntil: 0, bmDetail: '', voiceSel: null, bmRange: 7, bmSort: 'views',
    bmLoading: {}, bmCardEdit: null, bmStyleBusyHandle: '', bmStyleError: null, bmFormulaBusyHandle: '',
    voiceLooks: {}, studioLib: {}, myPosts: [], bmInsight: {}, bmDrawer: null, bmGroup: 'all', bmAddError: '',
    bmImportOpen: false, bmImportText: '', bmImportPreview: null, bmImportUpdateCards: false,
    bmPresetOpen: false, bmShareOpen: false, bmShareSel: null, bmShareCards: true,
    bmGroups: () => [], bmGroupEdit: null, bmGroupDelArm: '', bmGroupEditorHtml: () => '',
    trackLabel: (id) => ({ ai: 'AI赛道', fin: '财经' }[id] || id),
    formulaBulletsHtml: () => '<ul></ul>', bmErrorText: (e) => 'ERR:' + e, voiceLookLabel: (lk) => lk.id,
    tweetTitleAttr: (a) => esc(a || ''), velTipHtml: () => '', panelVelocityText: (v) => String(v),
    Date: fixedDate }, extra || {});
  vm.runInNewContext(slice(wb, '  function bmSyncBarHtml()', '  /* 精灵菜单 portal')
    + '\nthis.__api={renderBench,bmDrawerHtml,bmListHtml};', sb);
  return sb.__api;
}

ok('对标列表三语渲染：分组/添加行/抽屉/行徽章/同步条', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = listSandbox(lg, { bmDrawer: true }).renderBench();
    for (const frag of ['xwb-bmgroups', 'xwbBenchInput', 'data-act="bm-drawer"', 'xwb-bmdrawer',
      'is-cand', 'data-act="bm-cand-dismiss"', 'xwb-bmlist', 'data-act="bench-open"',
      'data-act="bm-write"', 'Alice&lt;名&gt;', 'xwb-bm-syncbar',
      '<path d="M2.7 4.2Q6 7.6 9.3 4.2"/>']) assert.ok(html.includes(frag), lg + ' ' + frag);
    assert.ok(!html.includes('M2.5 4.5 6 8'), lg + ' chevron 已自绘');
  }
  const zh = listSandbox('zh').renderBench();
  for (const frag of ['已存 12 条', '拉取失败 · 点刷新重试', '风格卡已生成', '7天峰值', '待拉取', '近7天暂无记录'])
    assert.ok(zh.includes(frag), '徽章/副行 ' + frag);
});

ok('对标列表面板态：精选包/导入预览/分享勾选/分身条/空态', () => {
  const preset = listSandbox('zh', { bmPresetOpen: true, bmDrawer: false }).renderBench();
  assert.ok(preset.includes('xwb-bm-opack-card') && preset.includes('补齐未加入'));
  const imp = listSandbox('en', { bmImportOpen: true, bmDrawer: false, bmImportText: '码<文>',
    bmImportPreview: { total: 3, fresh: 2, existing: 1, sel: new Set(['new1']), creators: [
      { handle: 'New1', name: '新一', existing: false, styleCard: true },
      { handle: 'Alice', name: 'Alice', existing: true, styleCard: true }] } }).renderBench();
  assert.ok(imp.includes('Found 3 creators (2 new, 1 already watched)') && imp.includes('码&lt;文&gt;'));
  const share = listSandbox('zh', { bmShareOpen: true, bmDrawer: false,
    bmShareSel: new Set(['alice']), bmShareCards: false }).renderBench();
  assert.ok(share.includes('已选 1 位') && share.includes('aria-pressed="false"'));
  const voice = listSandbox('ja', { bmDrawer: false, bmAddError: '添加<失败>',
    voiceSel: { mode: 'benchmark', handle: 'Alice' } }).renderBench();
  assert.ok(voice.includes('xwb-bmvoicebar') && voice.includes('添加&lt;失败&gt;'));
  const empty = listSandbox('zh', { benchmarks: [], benchState: { candidates: [] } }).renderBench();
  assert.ok(empty.includes('xwb-empty') && empty.includes('添加或导入分身包即可使用'));
  const groupEmpty = listSandbox('en', { bmGroup: 'fin', benchmarks: [], bmDrawer: false }).renderBench();
  assert.ok(groupEmpty.includes('Pick starter creators above'));
  const trackEmpty = listSandbox('en', { bmGroup: 'fin', bmDrawer: false }).renderBench();
  assert.ok(trackEmpty.includes('xwb-bmlist') || trackEmpty.includes('No creators in this track yet.'));
});

/* ---- content 私密对话切片真执行 ---- */
function grokSandbox(opts) {
  opts = opts || {};
  let listener = null;
  const sent = [];
  const AB = Object.assign({ callGrok: async () => ({ ok: true, text: '稿' }),
    canStartPrivateChat: (d) => !d.ok,
    privateChatError: (r, L, step) => '私密错:' + r + ':' + (step || '-'),
    refreshGrokQuota: () => sent.push(['quota']), grokNonce: () => 'N1' }, opts.AB || {});
  const sb = { console, L3: (zh) => zh, state: { self: 'Me' }, detectSelf: () => {},
    location: { origin: 'https://x.com' },
    window: { XAM: { AiBrain: opts.noAB ? null : AB }, addEventListener: () => {}, removeEventListener: () => {} },
    chrome: { runtime: { id: 'ext1', getURL: (p) => 'chrome-extension://ext1/' + p,
      onMessage: { addListener: (f) => { listener = f; } },
      sendMessage: async () => opts.nativeResult } },
    Date: fixedDate };
  vm.runInNewContext(slice(ct, '  // 免费 X Grok 桥', '  const AI_CFG_KEY')
    + '\nthis.__api={grokSenderOk,grokPrivateEligible,grokPrivateFailPayload};', sb);
  return { api: sb.__api, sent,
    fire: async (msg, sender) => {
      const ret = listener(Object.assign({ type: 'xam_grok_generate', prompt: '写一条', reqId: 'r1' }, msg || {}),
        Object.assign({ id: 'ext1', frameId: 0 }, sender || {}), (r) => sent.push(['resp', r]));
      await new Promise((r) => setTimeout(r, 30));
      return ret;
    } };
}

ok('私密对话纯判定：发送方门/转通道资格/失败载荷分型', () => {
  const { api } = grokSandbox();
  const opt = 'chrome-extension://ext1/src/options.html';
  assert.strictEqual(api.grokSenderOk({ id: 'ext1', frameId: 0 }, opt, 'ext1'), true);
  assert.strictEqual(api.grokSenderOk({ id: 'other', frameId: 0 }, opt, 'ext1'), false);
  assert.strictEqual(api.grokSenderOk({ id: 'ext1', frameId: 2 }, opt, 'ext1'), false);
  assert.strictEqual(api.grokSenderOk({ id: 'ext1', tab: {}, url: 'https://x.com/' }, opt, 'ext1'), false);
  assert.strictEqual(api.grokSenderOk({ id: 'ext1', tab: {}, url: opt + '?x=1' }, opt, 'ext1'), true);
  const AB = { canStartPrivateChat: (d) => !d.ok, privateChatError: (r, L, s) => 'E:' + r + ':' + (s || '-') };
  assert.strictEqual(api.grokPrivateEligible({}, 0, AB, { ok: false }), true);
  assert.strictEqual(api.grokPrivateEligible({ background: true }, 0, AB, { ok: false }), false);
  assert.strictEqual(api.grokPrivateEligible({}, 5, AB, { ok: false }), false);
  const un = api.grokPrivateFailPayload({ reason: 'unavailable', stage: 'channel' }, {}, { apiFailures: ['f'] }, AB);
  assert.strictEqual(un.kind, 'private_unavailable');
  assert.strictEqual(un.code, 'grok_private_chat');
  const to = api.grokPrivateFailPayload({ reason: 'timeout', stage: 'prepare', step: 'login' }, {}, {}, AB);
  assert.ok(to.timedOut && to.needWarmup && to.preparationStep === 'login' && to.error === 'E:timeout:login');
  const ab = api.grokPrivateFailPayload({ reason: 'abort', stage: 'read' }, {}, {}, AB);
  assert.strictEqual(ab.cancelled, true);
});

ok('私密对话监听真执行：成功/后台不转/私密成功/失败如实报', async () => {
  const s1 = grokSandbox();
  assert.strictEqual(await s1.fire(), true);
  assert.ok(JSON.stringify(s1.sent).includes('"text":"稿"'));
  const s2 = grokSandbox({ AB: { callGrok: async () => ({ ok: false, error: 'API挂' }) } });
  await s2.fire({ background: true });
  assert.ok(JSON.stringify(s2.sent).includes('API挂') && !JSON.stringify(s2.sent).includes('grok_private_chat'));
  const s3 = grokSandbox({ AB: { callGrok: async () => ({ ok: false, error: 'API挂', apiFailures: ['f1'] }) },
    nativeResult: { ok: true, text: '私密稿' } });
  await s3.fire();
  assert.ok(JSON.stringify(s3.sent).includes('"route":"native"'));
  const s4 = grokSandbox({ AB: { callGrok: async () => ({ ok: false, error: 'API挂' }) },
    nativeResult: { ok: false, reason: 'unavailable', stage: 'channel' } });
  await s4.fire();
  assert.ok(JSON.stringify(s4.sent).includes('private_unavailable'));
  const s5 = grokSandbox();
  assert.strictEqual(await s5.fire(null, { id: 'other' }), false);
  assert.strictEqual(s5.sent.length, 0);
});

ok('本批段落商店版出处注释已清', () => {
  const listSeg = slice(wb, '  // 对标列表：推荐抽屉', '  /* 精灵菜单 portal');
  assert.ok(!listSeg.includes('商店版'), '对标列表段出处注释清零');
  const grokSeg = slice(ct, '  // 免费 X Grok 桥', '  const AI_CFG_KEY');
  assert.ok(!grokSeg.includes('商店版'), '私密对话段出处注释清零');
});

(async () => {
  await new Promise((r) => setTimeout(r, 80));
  console.log('e-class-batch9 ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
