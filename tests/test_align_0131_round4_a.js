'use strict';
/* 0.1.31 round4 A 区锁定（2026-12-21）：全新安装与旧版升级模拟。
 * 全新：空 storage 首启（settings 缺省/首写、时区 auto 解析、xbti 偏好缺省、
 * 收益/曝光空态、xbti 首屏 panel/intro 渲染、onInstalled 首装路径）。
 * 升级：0.1.30 态（时区设置、xbti 偏好存量、收益快照无 zone-tag、
 * xbti profile 产品列表/tags 缺失或畸形）→0.1.31 态迁移不丢不串桶、缺省补齐。
 * round4 A 修复：art.labels 缺 tags 崩 hover/mini、adopt 未归一 products/tags
 * 崩 panel、xbti 偏好读入未归一（非字符串/超帽）。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const clone = (o) => JSON.parse(JSON.stringify(o));
const NOW = Date.parse('2026-12-21T04:00:00Z'); // 12:00 Asia/Shanghai
const DAY = '2026-12-21';

/* ---------- settings：空 storage 首启 + 时区升级矩阵 ---------- */
function loadSettings(store) {
  const sb = { console, setTimeout, clearTimeout, URL, Intl };
  sb.window = sb; sb.globalThis = sb;
  sb.document = { documentElement: null, visibilityState: 'visible', addEventListener() {} };
  sb.location = { pathname: '/' };
  sb.chrome = { runtime: {}, storage: { local: {
    get(keys, cb) { const r = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) r[k] = clone(store[k]); }); if (cb) cb(r); },
    set(obj, cb) { Object.assign(store, clone(obj)); if (cb) cb(); },
  }, onChanged: { addListener() {} } } };
  vm.createContext(sb);
  vm.runInContext(read('src/settings.js'), sb);
  return sb.XAM.settings;
}
const S = loadSettings({});
const fresh = S.normSettings(undefined);
ok(fresh.timezone === 'auto' && fresh.tzV === 2, '全新时区缺省 auto/tzV2');
ok(fresh.lang === 'auto' && fresh.aiEngineMode === 'custom' && fresh.wbDisplayMode === 'dock', '全新语言/AI 引擎/面板缺省');
ok(Object.keys(fresh).length >= 120, '全新设置键集完整补齐');
let got; S.getSettings((s) => { got = s; });
ok(got && got.timezone === 'auto' && got.panelWidth === S.DEFAULTS.panelWidth, '空 storage getSettings 不崩给缺省');
const store1 = {}; const S1 = loadSettings(store1);
let saveErr = 'x'; S1.saveSettings({ lang: 'en' }, (s, e) => { saveErr = e; });
ok(saveErr === null && store1.xam_settings_v1.lang === 'en' && store1.xam_settings_v1._rev === 1, '首写落盘 _rev=1');
ok(store1.xam_settings_v1.timezone === 'auto' && store1.xam_settings_v1.tzV === 2, '首写带时区缺省');
const rz = S.resolveTimezone;
ok(rz('auto', 'zh-CN') === 'Asia/Shanghai', 'auto zh→上海');
ok(rz('auto', 'en-US') === 'America/New_York', 'auto en→纽约');
ok(rz('Europe/London', 'zh') === 'Europe/London', '显式 IANA 原样');
ok(rz('Bogus/Zone', 'en') === 'America/New_York', '非法时区落 auto 解析');
ok(rz('AUTO', 'en') === 'America/New_York', 'AUTO 大写同 auto');
ok(rz(null, 'en') === 'America/New_York' && rz(undefined, '') === 'Asia/Shanghai', '空设置时区回退不崩');
/* 0.1.30 态时区升级 */
ok(S.normSettings({ timezone: 'Asia/Shanghai' }).timezone === 'auto', '旧默认上海无 tzV 迁 auto');
ok(S.normSettings({ timezone: 'asia/shanghai' }).timezone === 'auto', '小写旧默认同样迁 auto');
ok(S.normSettings({ timezone: 'America/New_York' }).timezone === 'America/New_York', '旧显式纽约保留');
ok(S.normSettings({ timezone: 'Asia/Shanghai', tzV: 2 }).timezone === 'Asia/Shanghai', 'tzV2 显式上海保留');
ok(S.normSettings({ timezone: 'Mars/Olympus' }).timezone === 'auto', '非法存量时区归 auto');
ok(S.normSettings({ timezone: 42 }).timezone === 'auto' && S.normSettings({ timezone: null }).timezone === 'auto', '非字符串时区归 auto');
const up = S.normSettings({ timezone: 'America/Los_Angeles', tzV: 2, panelWidth: 400, lang: 'ja', _rev: 7 });
ok(up.timezone === 'America/Los_Angeles' && up.panelWidth === 400 && up.lang === 'ja' && up._rev === 7, '升级自定义保留');
ok(up.copilotAutoPeek === true && up.replyReviewWindowHours === 12, '升级新键补默认');
for (const raw of [undefined, {}, { timezone: 'Asia/Shanghai' }, { timezone: 'America/New_York', tzV: 2, panelPos: 'bl', posV: 3 }]) {
  const a = S.normSettings(raw);
  assert.deepStrictEqual(clone(S.normSettings(clone(a))), clone(a), 'normSettings 幂等');
  n++;
}

/* ---------- earnings-tz 首启选定态 ---------- */
{
  const sb = { console, Intl }; sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(read('src/earnings-tz.js'), sb);
  const T = sb.XAM.Timezone;
  ok(T.currentSelection() === null, '首启未选定时 currentSelection=null（不猜测过滤打标桶）');
  ok(typeof T.current() === 'string' && T.current().includes('/'), '首启 current() 可解析');
  T.setCurrent('auto');
  ok(T.currentSelection() === T.current(), 'setCurrent(auto) 后选定值落地');
  ok(T.resolveTimezone('auto', { browserLang: 'zh-CN' }) === 'Asia/Shanghai', 'tz auto zh→上海');
  ok(T.resolveTimezone('auto', { browserLang: 'en-US' }) === 'America/New_York', 'tz auto en→纽约');
  ok(T.resolveTimezone('Bogus/Zone', { browserLang: 'zh-CN' }) === 'Asia/Shanghai', 'tz 非法落 auto');
}

/* ---------- 收益/曝光：空态首屏 + 无 zone-tag 快照升级 ---------- */
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
ok(WC.buildEarnings({}, NOW, 480).hasData === false, '全新收益空态不编造');
ok(WC.buildEarnings(undefined, NOW, 480).hasData === false && WC.buildEarnings(null, NOW, 480).hasData === false, '收益 undefined/null 不崩');
const EC = require(path.join(ROOT, 'src/exposure-core.js'));
const postsById = {
  '1': { id: '1', ts: NOW - 2 * 86400000, kind: 'post', counts: { view: 1500 } },
  '2': { id: '2', ts: NOW - 3600000, kind: 'post', counts: { view: 300 } },
};
ok(EC.todayBreakdown([], {}, DAY, 480, NOW, 'Asia/Shanghai').trackedSum === 0, '全新今日曝光空态');
ok(EC.deltaBreakdown([], null, 7, NOW, 480).sum === 0 && EC.snapKeys(null, 7, DAY, 480).length === 0, '全新区间曝光空态');
const snapFresh = EC.ensureSnapshot({}, postsById, DAY, NOW, 480, 'Asia/Shanghai');
ok(snapFresh[DAY].tz === 'Asia/Shanghai' && snapFresh[DAY].open['1'] === 1500 && snapFresh[DAY].open['2'] === 0, '全新快照打标+基准');
ok(!('tz' in EC.ensureSnapshot(null, postsById, DAY, NOW, 480)[DAY]), '无选定时区不乱打标');
/* 0.1.30 态：无 zone-tag 当日桶保留补标，open/last 不丢 */
const untagged = { [DAY]: { open: { '1': 1000, '9': 50 }, last: { '1': 1200, '9': 60 }, openAt: NOW - 7200000, openFromAt: NOW - 7200000, openSource: 'first', lastAt: NOW - 3600000 } };
const mig = EC.ensureSnapshot(clone(untagged), postsById, DAY, NOW, 480, 'Asia/Shanghai');
ok(mig[DAY].tz === 'Asia/Shanghai' && mig[DAY].open['1'] === 1000 && mig[DAY].open['9'] === 50, '无标签桶补标且 open 保留');
ok(mig[DAY].last['1'] === 1500 && mig[DAY].last['9'] === 60, '无标签桶 last 单调更新不丢旧 id');
/* 无标签昨日桶结转 */
const dayStart = Date.parse('2026-12-20T16:00:00Z');
const prevUntagged = { '2026-12-20': { open: { '1': 900 }, last: { '1': 1000 }, openAt: dayStart - 86400000, openFromAt: dayStart - 86400000, openSource: 'first', lastAt: dayStart - 3600000 } };
const carried = EC.ensureSnapshot(clone(prevUntagged), postsById, DAY, NOW, 480, 'Asia/Shanghai');
ok(carried[DAY].open['1'] === 1000 && carried[DAY].openSource === 'prev', '无标签昨日 last 结转今日 open');
ok(carried['2026-12-20'].open['1'] === 900 && !('tz' in carried['2026-12-20']), '昨日桶原样保留不改写');
/* 冲突标签不串桶 */
const conflict = {
  [DAY]: { tz: 'America/New_York', open: { '1': 10 }, last: { '1': 20 }, openAt: NOW - 7200000, openSource: 'first', lastAt: NOW - 3600000 },
  '2026-12-20': { tz: 'America/New_York', open: { '1': 5 }, last: { '1': 10 }, openAt: NOW - 86400000, openSource: 'first', lastAt: Date.parse('2026-12-20T15:00:00Z') },
};
const rebuilt = EC.ensureSnapshot(clone(conflict), postsById, DAY, NOW, 480, 'Asia/Shanghai');
ok(rebuilt[DAY].tz === 'Asia/Shanghai' && rebuilt[DAY].open['1'] === 1500, '冲突标签当日桶重建不混用基准');
ok(rebuilt['2026-12-20'].tz === 'America/New_York' && rebuilt['2026-12-20'].open['1'] === 5, '他区昨日桶不被改写不结转');
const onePost = [{ id: '1', createdAt: NOW - 2 * 86400000, views: 1500, kind: 'post' }];
ok(EC.todayBreakdown(onePost, clone(untagged), DAY, 480, NOW, 'Asia/Shanghai').trackedSum === 500, '无标签快照在选定区可读');
const confRead = EC.todayBreakdown(onePost, { [DAY]: conflict[DAY] }, DAY, 480, NOW, 'Asia/Shanghai');
ok(confRead.hasSnap === false && confRead.trackedSum === 0, '冲突标签快照读时过滤不串桶');
const mixed = {
  '2026-12-15': { open: { '1': 1000 }, last: { '1': 1100 }, openAt: NOW - 6 * 86400000, openSource: 'first' },
  '2026-12-18': { tz: 'America/New_York', open: { '1': 1 }, last: { '1': 2 }, openAt: NOW - 3 * 86400000, openSource: 'first' },
  [DAY]: { tz: 'Asia/Shanghai', open: { '1': 1800 }, last: { '1': 2000 }, openAt: NOW - 7200000, openSource: 'first' },
};
const delta = EC.deltaBreakdown([{ id: '1', createdAt: NOW - 30 * 86400000, views: 2000, kind: 'post' }], mixed, 7, NOW, 480, 'Asia/Shanghai');
ok(delta.baseDay === '2026-12-15' && delta.sum === 1000, '区间混合桶：无标签+同区计入、他区排除');
const malformed = EC.ensureSnapshot({ [DAY]: 'junk', '2026-12-20': null }, postsById, DAY, NOW, 480, 'Asia/Shanghai');
ok(malformed[DAY].tz === 'Asia/Shanghai' && malformed[DAY].open['1'] === 1500, '畸形桶升级重建不崩');

/* ---------- xbti：首屏渲染 + profile 缺字段升级 ---------- */
function loadXbti() {
  const sb = { console, Intl, URL, setTimeout };
  sb.window = sb; sb.globalThis = sb;
  sb.XAM = { xbti: {}, view: { ICONS: { xLogo: '<i></i>' }, getTimezone: () => 'Asia/Shanghai' },
    share: { saveLabel: (L) => L('保存', 'Save'), fillLabel: (L) => L('填入', 'Fill') },
    tz: { resolveTimezone: () => 'Asia/Shanghai' } };
  sb.chrome = { runtime: { id: 'test', getURL: (p) => 'chrome-extension://x/' + p } };
  sb.document = { documentElement: { appendChild() {} }, activeElement: null, createElement: () => ({}) };
  vm.createContext(sb);
  for (const f of ['src/store/xbti/art.js', 'src/store/xbti/view.js']) vm.runInContext(read(f), sb);
  return sb;
}
const xb = loadXbti();
const xapi = { lang: () => 'zh', isDark: () => false,
  current: () => ({ settings: {}, handle: 'alice', acct: { displayName: 'Alice' }, shadow: null, ui: {} }),
  membership: { active: () => true }, preferences: () => '', avatar: () => '', profile: () => null };
const st = (p, extra) => Object.assign({ profile: p, detail: true, screen: '', busy: false, storeRequired: false,
  notice: '', tone: '', owner: 'alice', email: '', catalog: [], catalogEn: [], items: null,
  productIds: undefined, tags: [], goals: [], notes: '', original: '', picker: false, query: '', form: null }, extra || {});
ok(xb.XAM.xbti.ui(st(null, { detail: false }), xapi).panel().includes('data-xb="open"'), '全新 xbti 入口首屏渲染');
ok(xb.XAM.xbti.ui(st(null, { detail: false, screen: 'intro' }), xapi).modal().length > 500, '全新 xbti intro 渲染不崩');
const noProducts = { handle: 'alice', confirmed: true, typeId: 'P01', type: '测试型', tags: ['AI', '出海', '产品'], revision: 1 };
ok(xb.XAM.xbti.ui(st(noProducts), xapi).panel().includes('未选择展示产品'), '产品列表缺失详情渲染空态');
ok(xb.XAM.xbti.ui(st({ ...noProducts, confirmed: false }, { detail: false, screen: 'edit', items: [], productIds: [], tags: noProducts.tags }),
  xapi).modal().length > 500, '产品列表缺失编辑渲染不崩');
ok(JSON.stringify(xb.XAM.xbti.labels({}, false)) === '[]', 'labels 缺 tags 归空');
ok(JSON.stringify(xb.XAM.xbti.labels({ tags: 'junk' }, true)) === '[]', 'labels 畸形 tags 归空');
ok(JSON.stringify(xb.XAM.xbti.labels({ tags: ['a', 'b'], tagsEn: ['A', 'B'] }, true)) === '["A","B"]', 'labels 合法 en 口径不变');
ok(xb.XAM.xbti.hoverCard({ handle: 'bob', typeId: 'P02', type: '型' }, false, false).length > 200, 'hover 缺 tags/products 不崩');
ok(xb.XAM.xbti.ui(st({ handle: 'alice', confirmed: true, typeId: 'P01', type: '型', revision: 1 }, { detail: false }),
  xapi).panel().length > 200, '入口 mini 缺 tags 不崩');

/* adopt 归一行为级：畸形 profile 经 restore→adopt→publicView */
async function adoptCase(profile) {
  const sb = loadXbti();
  sb.XAM.xbti.observe = () => ({ start() {}, stop() {} });
  sb.XAM.xbti.fail = (code) => { const e = new Error(code); e.code = code; throw e; };
  vm.runInContext(read('src/store/xbti/index.js'), sb);
  const api = { lang: () => 'zh', isDark: () => false, valid: () => true, refresh() {},
    current: () => ({ settings: { proEmail: 'a@b.c' }, handle: 'alice',
      acct: { userId: '123', displayName: 'Alice' }, shadow: null, ui: {} }),
    membership: { active: () => true }, preferences: () => '', savePreferences: async () => {},
    avatar: () => '', profile: () => null,
    send: async () => ({ ok: true, profile, catalog: [], catalogEn: [] }) };
  const tool = sb.XAM.xbti.create(api);
  tool.paint();
  await new Promise((r) => setTimeout(r, 10));
  return sb.XAM.xbti.publicView('alice');
}
(async () => {
  const pv1 = await adoptCase({ handle: 'alice', userId: '123', confirmed: true, typeId: 'P01', type: '型', revision: 1 });
  ok(pv1 && Array.isArray(pv1.tags) && pv1.tags.length === 0 && pv1.products.length === 0, 'adopt 缺 tags/products 补空');
  const pv2 = await adoptCase({ handle: 'alice', userId: '123', confirmed: true, typeId: 'P01', type: '型', revision: 2,
    tags: ['AI', 42, '出海'], products: 'junk', productIds: '0', goal: 7 });
  ok(pv2.tags.join(',') === 'AI,出海' && pv2.products.length === 0, 'adopt 畸形 tags/products 归一');
  const pv3 = await adoptCase({ handle: 'alice', userId: '123', confirmed: true, typeId: 'P01', type: '型', revision: 3,
    tags: ['AI', '出海', '产品'], products: [{ name: '甲', url: 'https://a.example/' }, { name: '乙', url: 'https://b.example/' }],
    productIds: [1, 9, -1, 'x'] });
  ok(pv3.products.length === 1 && pv3.products[0].name === '乙' && pv3.tags.length === 3, 'adopt 合法数据保留、越界 productIds 剔除');

  /* xbti 偏好：缺省/存量归一/不串号（workbench 接线源码锁） */
  const wb = read('src/workbench.js');
  ok(wb.includes("['xam_xbti_prefs_v1:' + h]") && wb.includes("'xam_xbti_prefs_v1:' + curHandle"), '偏好按 handle 分键不串号');
  ok(wb.includes("typeof r[key] === 'string') ? r[key].slice(0, 2500) : ''"), '偏好读入非字符串归空、超帽截断');
  ok(wb.includes('xbtiPrefsHandle === String(panelHandle()'), '偏好读出认当前 handle');
  ok(wb.includes("xbtiPrefsCache = '';") && wb.includes('xbtiPrefsHandle = curHandle'), '切号先清偏好缓存再异步读');

  /* onInstalled 首装/升级路径 + update-state */
  const bg = read('src/background.js');
  ok(bg.includes("details.reason === 'install'") && bg.includes('openOptionsPage'), '全新安装开设置页');
  ok(bg.includes('DEAD_KEYS') && bg.includes('[SCHEMA_KEY]: 1'), '首装/升级清死键写 schema');
  const US = require(path.join(ROOT, 'src/update-state-core.js'));
  ok(US.applyInstalledUpdate(null, '1.9.277', '1.9.278', NOW).status === 'upgraded', '升级状态机空存量不崩');
  ok(US.applyInstalledUpdate(null, '1.9.278', '1.9.278', NOW).status === 'none', '同版重装不误报升级');

  /* 旧备份导入（无时区/xbti 字段）不丢 */
  const opt = read('src/options.js');
  const slice = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END */'));
  const ctx = { console, t: (s) => s }; ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(slice + '\n;globalThis.__x={parseImport,buildExportPayload};', ctx);
  const parsed = ctx.__x.parseImport(JSON.stringify({ _export: 'xam', _ver: 2,
    settings: { lang: 'ja', panelWidth: 400 }, extra: { xam_earnings_v1: { earnTotal: 5 } } }));
  ok(parsed.patch.xam_settings_v1.lang === 'ja' && parsed.extra.xam_earnings_v1.earnTotal === 5, '旧备份导入保留');
  ok(S.normSettings(parsed.patch.xam_settings_v1).timezone === 'auto', '旧备份无时区导入补 auto');
  const expFresh = ctx.__x.buildExportPayload({}, { includeHistory: true });
  ok(expFresh._export === 'xam' && expFresh.settings === null, '全新空 storage 导出不崩');

  console.log('\nround4a: ' + n + ' 通过, 0 失败');
})().catch((e) => { console.error('round4a 失败:', e.stack || e.message); process.exit(1); });
