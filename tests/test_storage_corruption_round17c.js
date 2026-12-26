'use strict';
/* 第十七轮 C 路：存储损坏恢复回归。
 * 各 chrome.storage.local 键注入畸形值（类型错/深嵌套/超大/NaN·Infinity
 * 残留/原型污染键/旧形态）模拟启动与读取：不崩、不整包覆盖合法数据、
 * 部分损坏只丢坏条目、不把畸形值写回扩散、license/Pro 畸形不误判。
 * 纯核直接 require；background/content/workbench 的读-改-写归一函数
 * 按既有口径 vm 切片抽取实测（非源码字符串断言）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { const r = fn(); if (r && r.then) return r.then(() => { pass++; console.log('  ✓ ' + name); }, (e) => { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); });
    pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
const now = Date.now();
const src = (f) => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
function slice(code, startMark, endMark) {
  const a = code.indexOf(startMark); const b = code.indexOf(endMark, a);
  assert.ok(a >= 0 && b > a, 'slice marks: ' + startMark);
  return code.slice(a, b);
}
const eq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const BAD = ['junk-string', 42, null, true, ['a', 'b'], { nested: { deep: { x: 1 } } }];

/* ---- background 切片：pending 账本 / meta 三表 / rel 合并 ---- */
const bg = src('background.js');
const bgCtx = { Date, JSON, Object, Array, Math, isFinite, console };
vm.createContext(bgCtx);
vm.runInContext(
  slice(bg, 'const plainObjBg', 'async function ledgerMutate') +
  'const NOTES_CAP = 5000; const REL_CAP = 20000;\n' +
  slice(bg, 'function normRel(', 'function mergeAuthors') +
  slice(bg, 'function mergeRelMap', '/* v1.9.111：rel / notes') +
  slice(bg, 'function strictNumBg', 'async function mergeMetaIntoStorage') +
  '\n;({ plainObjBg, ledgerPrune, mergeRelMap, normHeatDelta, normNotesMapBg, normTombMapBg });',
  bgCtx);
const BG = vm.runInContext('({ plainObjBg, ledgerPrune, mergeRelMap, normHeatDelta, normNotesMapBg, normTombMapBg })', bgCtx);

t('pending 账本整包畸形归一为空，部分损坏只丢坏条目', () => {
  for (const bad of BAD) eq(BG.ledgerPrune(bad, now), {});
  const out = BG.ledgerPrune({
    good: { kind: 'ai', status: 'running', startedAt: now - 1000, chars: 10 },
    bad1: 'junk', bad2: { status: 5 }, bad3: { status: 'done', startedAt: 'x', finishedAt: NaN },
    '__proto__': { status: 'running', startedAt: now },
    huge: { kind: 'k'.repeat(5000), status: 'done', startedAt: now - 1000, finishedAt: now, error: 'e'.repeat(5000) },
  }, now);
  eq(Object.keys(out).sort(), ['good', 'huge']);
  assert.strictEqual(out.good.chars, 10);
  assert.ok(out.huge.kind.length <= 64 && out.huge.error.length <= 200);
  assert.strictEqual({}.polluted, undefined);
});
t('meta heat/notes/tomb 畸形归一，合法条目保留不下标键扩散', () => {
  for (const bad of BAD) {
    eq(BG.normHeatDelta(bad), {});
    eq(BG.normNotesMapBg(bad), {});
    eq(BG.normTombMapBg(bad), {});
  }
  const heat = BG.normHeatDelta({ '123': { h: 'Alice', ts: now, v: 5 }, 'x': { ts: now }, '456': { ts: 'bad' }, '789': 'junk' });
  eq(Object.keys(heat), ['123']);
  assert.strictEqual(heat['123'].h, 'alice');
  const notes = BG.normNotesMapBg(JSON.parse('{"alice":{"t":"hi","c":"#ff0000"},"__proto__":{"t":"evil"},"bob":{"t":{"x":1}},"carol":"note"}'));
  eq(Object.keys(notes).sort(), ['alice', 'carol']);
  assert.strictEqual({}.polluted, undefined);
  const tomb = BG.normTombMapBg({ alice: now, bob: 'junk', carol: -1, dave: Infinity });
  eq(Object.keys(tomb), ['alice']);
});
t('rel 合并盘上字符串/数组不产下标键，合法关系保留', () => {
  eq(BG.mergeRelMap('junk', { alice: { f: true, fb: false } }),
    { alice: { f: true, fb: false } });
  eq(BG.mergeRelMap(['x'], 'junk'), {});
  const out = BG.mergeRelMap({ alice: { f: true, fb: null }, bob: 'junk', 'bad handle!': { f: true } },
    { alice: { f: null, fb: true } });
  eq(out, { alice: { f: true, fb: true } });
});

/* ---- content 切片：heat/rel/notes 读入归一 ---- */
const ct = src('content.js');
const ctCtx = { Date, JSON, Object, Array, Math, isFinite, console };
vm.createContext(ctCtx);
vm.runInContext(
  slice(ct, 'const plainObjC', 'let metaSaveTimer') +
  '\n;({ normHeatMapC, normRelMapC, normalizeNotes });', ctCtx);
const CT = vm.runInContext('({ normHeatMapC, normRelMapC, normalizeNotes })', ctCtx);

t('content heat/rel 字符串读入归一（严格模式赋值不再抛错）', () => {
  for (const bad of BAD) {
    eq(CT.normHeatMapC(bad), {});
    eq(CT.normRelMapC(bad), {});
    eq(CT.normalizeNotes(bad), {});
  }
  const heat = CT.normHeatMapC({ '1': { h: 'bob', ts: now, v: 3 }, '2': { ts: NaN } });
  heat['3'] = { h: 'carol', ts: now }; // 归一后是普通对象，可赋值
  assert.strictEqual(Object.keys(heat).length, 2);
  const notes = CT.normalizeNotes(JSON.parse('{"__proto__":"evil","alice":{"t":"' + 'x'.repeat(900) + '"},"bob":{"t":{"a":1}}}'));
  eq(Object.keys(notes), ['alice']);
  assert.strictEqual(notes.alice.t.length, 500);
  assert.strictEqual({}.polluted, undefined);
});

/* ---- workbench 切片：精灵/探头分账、capSmallMap、hotRec ---- */
const wb = src('workbench.js');
const wbCtx = { Date, JSON, Object, Array, Math, isFinite, console,
  peekHandle: () => 'alice', HOT_PEEK_KEY: 'xam_hot_peek_v1',
  chrome: { storage: { local: { set: (v) => { wbCtx.__written = v; } } } } };
vm.createContext(wbCtx);
vm.runInContext(
  slice(wb, 'const plainW', '// 线性图标') +
  slice(wb, 'function spriteAcctState', 'function openPanelSettings') +
  slice(wb, 'function capSmallMap', 'function setVoiceLook') +
  slice(wb, 'function peekAccountState', 'function maybeHotPeek') +
  '\n;({ plainW, normHotRecW, spriteAcctState, spriteStateWith, capSmallMap, peekAccountState, writePeekAccountState });',
  wbCtx);
const WB = vm.runInContext('({ plainW, normHotRecW, spriteAcctState, spriteStateWith, capSmallMap, peekAccountState, writePeekAccountState })', wbCtx);

t('精灵状态畸形分账归一，合法分账保留', () => {
  for (const bad of BAD.slice(0, 5)) eq(WB.spriteAcctState(bad), {}); // plain 对象为 legacy flat 形态，照常返回
  eq(WB.spriteAcctState({ byAccount: 'junk' }), {});
  eq(WB.spriteAcctState({ byAccount: { alice: 'junk' } }), {});
  const out = WB.spriteStateWith({ byAccount: { alice: { persona: 'p' }, bob: 'junk' } }, { mutedUntil: 0 });
  assert.strictEqual(out.byAccount.alice.persona, 'p');
  assert.strictEqual(out.byAccount.bob, undefined);
  const out2 = WB.spriteStateWith('junk-string', { mutedUntil: 0 });
  eq(Object.keys(out2), ['mutedUntil']); // 无下标键
});
t('探头账本畸形归一 + capSmallMap 畸形不下标键', () => {
  eq(WB.peekAccountState('junk'), {});
  eq(WB.peekAccountState({ byAccount: ['x'] }), {});
  WB.writePeekAccountState({ byAccount: { alice: 'junk', bob: { seenIds: [1] } } }, { mutedUntil: 0 });
  const written = wbCtx.__written['xam_hot_peek_v1'].byAccount;
  eq(written.alice, { mutedUntil: 0 });
  eq(written.bob, { seenIds: [1] });
  eq(WB.capSmallMap('junk', 20, 'alice'), {});
  eq(WB.capSmallMap(['a'], 20, null), {});
});
t('hotRec 远期 retryAt/畸形字段归一，不永久拦截手动刷新', () => {
  assert.strictEqual(WB.normHotRecW('junk'), null);
  const rec = WB.normHotRecW({ successAt: now + 365 * 86400000, status: 429, retryAt: now + 365 * 86400000, failCount: 'x', reason: { a: 1 } });
  assert.strictEqual(rec.retryAt, 0);
  assert.strictEqual(rec.successAt, 0);
  assert.strictEqual(rec.status, 429);
  const ok = WB.normHotRecW({ successAt: now - 1000, status: 200, retryAt: now + 60000, failCount: 2, reason: '' });
  assert.strictEqual(ok.retryAt, now + 60000);
});

/* ---- 纯核：诊断日志 / UI prefs / 更新状态 / 巡检合并 ---- */
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
t('诊断日志超大 ts 不抛错、旧超大条目清洗、合法保留', () => {
  const out = WC.appendDiagEntry([
    { ts: 1e20, event: 'x'.repeat(100000), data: { a: 'y'.repeat(100000) } },
    { ts: now - 1000, event: 'ok-event', data: { n: 1 } },
    'junk', null,
  ], { ts: 1e20, event: 'new' });
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out[0].event, 'ok-event');
  assert.ok(JSON.stringify(out).length < 2000);
  const out2 = WC.appendDiagEntry('junk', { event: { x: 1 } });
  assert.strictEqual(out2[0].event, '');
});
t("UI prefs collapsed 'false' 不折叠，数组整包归一默认", () => {
  assert.strictEqual(WC.normalizeUiPrefs({ collapsed: 'false' }).collapsed, false);
  assert.strictEqual(WC.normalizeUiPrefs({ collapsed: true }).collapsed, true);
  assert.strictEqual(WC.normalizeUiPrefs(['x']).tab, 'me');
});

const US = require(path.join(ROOT, 'src/update-state-core.js'));
t('更新状态 notes 深嵌套/超大封顶，远期时间戳不压制检查/稍后', () => {
  const st = US.normalizeState({ status: 'available', latestVersion: '9.9.9',
    notes: { zh: ['a'.repeat(500), { deep: { x: 1 } }, 'ok'], evil: ['x'.repeat(5000)] },
    lastCheckedAt: now + 365 * 86400000, snoozeUntil: now + 365 * 86400000,
    firstSeenAt: [123] });
  assert.ok(JSON.stringify(st.notes).length < 300);
  assert.strictEqual(st.firstSeenAt, 0);
  assert.strictEqual(US.shouldCheckRemote(st, now), true);
  const vis = US.resolveVisibleUpdate(
    { status: 'available', latestVersion: '9.9.9', snoozeUntil: now + 365 * 86400000 }, '1.0.0', now, 'zh');
  assert.ok(vis && vis.displayMode !== 'dot');
  for (const bad of BAD) assert.strictEqual(US.normalizeState(bad).status, 'none');
});

const RR = require(path.join(ROOT, 'src/reply-review-core.js'));
t('巡检合并数组/字符串账本不下标键扩散，合法账本并集保留', () => {
  const out = RR.mergePatrolState(['a', 'b'], { _account: 'alice', handledIds: ['1'], blacklist: [] }, {});
  assert.strictEqual(out['0'], undefined);
  assert.deepStrictEqual(out.handledIds, ['1']);
  const out2 = RR.mergePatrolState(
    { byAccount: { alice: { handledIds: ['1'], blacklist: [], mutedUntil: now + 1000 } } },
    { _account: 'alice', handledIds: ['2'], blacklist: [] }, {});
  assert.deepStrictEqual(out2.byAccount.alice.handledIds.sort(), ['1', '2']);
});

/* ---- license / Pro 畸形不误判 ---- */
const LIC = require(path.join(ROOT, 'src/license-core.js'));
t('license 畸形钥不解析为 Pro，合法形状校验不放宽', () => {
  for (const bad of [null, 42, {}, [], '', 'x'.repeat(5000), 'XAM.pro.junk.junk']) {
    assert.strictEqual(LIC.parseLicenseKey(bad), null);
  }
  assert.strictEqual(LIC.isPro(), false);
});

const PT = require(path.join(ROOT, 'src/pro/post-tracking/background.js'));
function ptBrowser(settings) {
  const store = { xam_active_account_v1: 'alice', xam_settings_v1: settings };
  return { runtime: { id: 'ext' }, storage: { local: {
    get: async (keys) => { const o = {}; for (const k of keys) if (k in store) o[k] = store[k]; return o; },
    set: async (v) => Object.assign(store, v),
    remove: async (k) => { delete store[k]; },
  } } };
}
const ptMsg = { owner: 'alice', email: '', input: { action: 'list' } };
const ptSender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
const ptApi = async () => ({ ok: true, active: true });
t('post-tracking Pro 字段畸形：不误激活、不误清合法激活', async () => {
  globalThis.XAM = globalThis.XAM || {};
  // 'false' 字符串 proActive + 无 license → 不得冒充已激活
  globalThis.XAM.License = { ready: async () => {}, isPro: () => false };
  let r = await PT.request(ptMsg, ptSender, ptBrowser({ proActive: 'false' }), ptApi);
  assert.strictEqual(r.code, 'subscription_inactive');
  // 合法 license + 畸形 proPeriodEnd/proEmail → 不得误判过期/串号
  globalThis.XAM.License = { ready: async () => {}, isPro: () => true };
  r = await PT.request(ptMsg, ptSender, ptBrowser({ proPeriodEnd: { junk: 1 }, proEmail: 42 }), ptApi);
  assert.strictEqual(r.ok, true);
  // 真过期日期仍拦截
  r = await PT.request(ptMsg, ptSender, ptBrowser({ proPeriodEnd: '2020-01-01T00:00:00Z' }), ptApi);
  assert.strictEqual(r.code, 'subscription_inactive');
});

/* ---- follower-lens 切片：原型污染键 ---- */
const fl = src('follower-lens.js');
const flCtx = { Date, JSON, Object, Array, Math, Map, Set, isFinite, console };
vm.createContext(flCtx);
vm.runInContext('const HIST_MAX_USERS = 3000; const HIST_MAX_POINTS = 24;\n' +
  slice(fl, 'function normFlHist', 'function pruneFlHalf') +
  '\n;({ normFlHist, normFlDom });', flCtx);
const FL = vm.runInContext('({ normFlHist, normFlDom })', flCtx);
t('粉丝历史/方向分原型键隔离，合法条目保留', () => {
  const hist = FL.normFlHist(JSON.parse('{"__proto__":[[1,2]],"alice":[[' + (now - 1000) + ',100]]}'), now);
  eq(Object.keys(hist), ['alice']);
  assert.strictEqual({}.polluted, undefined);
  const dom = FL.normFlDom(JSON.parse('{"alice":[' + (now - 1000) + ',{"__proto__":5,"tech":3}]}'));
  eq(dom.get('alice').s, { tech: 3 });
  for (const bad of BAD) eq(FL.normFlHist(bad, now), {});
});

/* ---- 源码守卫存在性（读-改-写路径 plain 守卫，防回退） ---- */
t('各读-改-写路径 plain 守卫在位（防下标键扩散回退）', () => {
  const checks = [
    ['background.js', 'plainObjBg(r && r[PENDING_KEY])'],
    ['background.js', "plainObjBg(r && r[k]) ? r[k] : {}"],
    ['background.js', 'normMutualData(storedRaw)'],
    ['content.js', 'normHeatMapC(m && m.heat)'],
    ['workbench.js', 'plainW(r[STORE]) ? r[STORE] : settings'],
    ['earnings-ui.js', 'plainE(r && r[KEY]) ? r[KEY] : {}'],
    ['ai-sprite-front.js', 'plainSprite(r && r[STATE_KEY])'],
    ['reply-review.js', 'plainRR(r && r[KEY])'],
    ['options.js', "typeof r[KEY]==='object'&&!Array.isArray(r[KEY])"],
    ['store-adapter.js', 'plainCopilot(raw)'],
  ];
  for (const [f, mark] of checks) assert.ok(src(f).includes(mark), f + ' 缺守卫: ' + mark);
  // 不接 xguru.org（本路边界）
  for (const f of ['background.js', 'content.js', 'workbench.js', 'earnings-ui.js']) {
    assert.ok(!/fetch\([^)]*xguru\.org/.test(src(f)), f + ' 不得请求 xguru.org');
  }
});

setTimeout(() => {
  console.log('storage-corruption-round17c: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, 50);
