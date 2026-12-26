'use strict';
/* 设置导入导出往返 + 分享海报边界（换角度深挖轮）：
 * 导出：data/notes/metaExtra 导出即归一往返相等、未知设置键 sanitize、
 *   深度解读动态键总量封顶（导出/导入/background 三层）、部分损坏只丢
 *   坏条目且 corrupt 报告、__proto__ 合法形 handle 备注不丢不污染。
 * 海报：缺数据不编 0（fmtCount null）、超大数值进位不溢出、payouts/
 *   topPosts/collectExposure 畸形条目不崩、spark/daily7 超长不爆栈、
 *   长昵称/RTL/emoji/长标题徽章 fitText、粉丝数畸形不画 NaN/∞、
 *   图片加载失败/零尺寸降级、canvas 尺寸封顶。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
let n = 0;
const ok = (c, m) => { n++; assert.ok(c, m); };
const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

/* ---- settings + options 纯函数切片 ---- */
global.window = global;
global.chrome = { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } }, runtime: {} };
require(path.join(root, 'src/settings.js'));
const SET = global.XAM.settings;
const optSrc = fs.readFileSync(path.join(root, 'src/options.js'), 'utf8');
const slice = optSrc.slice(optSrc.indexOf('/* EXPORT-PURE-START'), optSrc.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, t: (s) => s, URL };
ctx.globalThis = ctx; ctx.XAM = global.XAM;
vm.createContext(ctx);
vm.runInContext(slice + ';this.__x={buildExportPayload,parseImport,EXPORT_HISTORY_KEYS,EXPORT_UI_KEYS,EXPORT_LOCAL_KEYS,DEEP_READ_KEY_CAP};', ctx);
const X = ctx.__x;
const J = (v) => JSON.parse(JSON.stringify(v));

/* 全部设置键 + 整合面板六项 + 手柄/自由位置往返 */
const base = SET.normSettings({});
const custom = Object.assign({}, base, {
  panelDefaultTab: 'hot', panelTabBadge: false, panelHeadId: false, panelHideSelf: true,
  panelScopes: { home: false, list: true, profile: false, detail: true },
  panelSkin: 'blue', panelOpacity: 73, panelCompact: true, panelAutoCollapse: true,
  panelHotkey: 'alt+p', panelPosFree: { left: 321, top: 123 }, rankPosFree: { left: 11, top: 22 },
  panelHiddenEdge: 'left', rankHiddenEdge: 'right',
});
const res = {
  xam_data_v1: { date: '2026-01-01', authors: { stone: { name: 'S', avatar: '', fc: 5, rel: null, post: ['1'], reply: [], rt: [] } }, self: 'stone', yesterday: null, savedAt: 123, blob: 'drop-me' },
  xam_settings_v1: custom,
  xam_meta_v1: {
    // __proto__ 自有键须 JSON.parse 构造（对象字面量会设原型）；真实存量来自 storage JSON 同此形态
    notes: JSON.parse('{"alice":{"t":"hi","c":"#ff0000"},"__proto__":{"t":"proto-note","c":"#00ff00"},"bad handle!":{"t":"x"}}'),
    notesTomb: JSON.parse('{"bob":1700000000000,"__proto__":1700000000001}'),
    rel: JSON.parse('{"carol":{"f":true,"fb":false},"__proto__":{"f":false,"fb":true}}'),
    heat: { dave: 42 },
  },
  xam_ai_cfg_v1: { base: 'https://api.example.com', model: 'm', notes: 'n', key: 'k' },
  xam_workbench_pos_v1: { x: 999, y: 888 },
  xam_ui_v1: { tab: 'hot', collapsed: true },
};
for (const k of X.EXPORT_HISTORY_KEYS.concat(X.EXPORT_UI_KEYS, X.EXPORT_LOCAL_KEYS)) {
  if (!(k in res)) res[k] = { probe: k, n: 1 };
}
res.xam_unfollow_quota_v1 = { date: new Date().toDateString(), accounts: { stone: 3 } };
res.xam_rel_clean_v2 = 1; res.xam_earn_purge_v2 = 1700000000000;
res.xam_active_account_v1 = 'stone';
res.xam_rel_v1 = { erin: { f: true, fb: null } };
res['xam_deep_read_v1:stone'] = { entries: [{ a: 1 }] };
const payload = X.buildExportPayload(res, { includeKey: true, includeHistory: true, includeUi: true });
const back = X.parseImport(JSON.stringify(payload));
eq(J(SET.normSettings(back.patch.xam_settings_v1)), J(custom), '全部设置键（含整合面板六项/手柄自由位置）往返相等');
eq(J(back.notes), J(payload.notes), 'notes 导出即归一往返相等');
ok(back.notes['__proto__'] && back.notes['__proto__'].t === 'proto-note', '__proto__ 合法形 handle 备注保留为自有键');
ok(!({}).t, '备注 __proto__ 不污染 Object.prototype');
eq(J(back.metaExtra), J(payload.metaExtra), 'metaExtra（墓碑/rel/heat）往返相等');
eq(J(back.patch.xam_data_v1), J(payload.data), 'data 导出即归一往返相等（未知 blob 字段导出即剥）');
eq(J(back.extra.xam_workbench_pos_v1), { x: 999, y: 888 }, '工作台手柄位置键往返');
eq(J(back.extra['xam_deep_read_v1:stone']), { entries: [{ a: 1 }] }, '深度解读键往返');

/* 超量 notes 导出即截断到导入口径，不再导入静默丢 */
const bigNotes = {};
for (let i = 0; i < 6000; i++) bigNotes['user' + i] = { t: 'x'.repeat(600), c: '#1d9bf0' };
const bigExp = X.buildExportPayload({ xam_meta_v1: { notes: bigNotes }, xam_settings_v1: Object.assign({ futureKey: 'z'.repeat(3000000) }, JSON.parse('{"__proto__":{"p":1}}')) }, {});
ok(Object.keys(bigExp.notes).length === 5000, '导出 notes 封顶 5000（同导入）');
ok(bigExp.settings.futureKey.length === 200000, '未知设置键超长值导出封顶 200k');
ok(!Object.prototype.hasOwnProperty.call(bigExp.settings, '__proto__') && !({}).p, '导出 settings 剥 __proto__ 不污染');
eq(Object.keys(X.parseImport(JSON.stringify(bigExp)).notes).length, 5000, '超量 notes 往返条数一致');

/* 深度解读动态键总量封顶：crafted 2 万小键只收 500，其余记 skipped */
const many = { _export: 'xam', extra: {} };
for (let i = 0; i < 20000; i++) many.extra['xam_deep_read_v1:user' + i] = { entries: [{ x: 'y'.repeat(50) }] };
many.extra.xam_ui_v1 = { tab: 'me' };
const manyBack = X.parseImport(JSON.stringify(many));
ok(Object.keys(manyBack.extra).filter((k) => k.startsWith('xam_deep_read_v1:')).length === X.DEEP_READ_KEY_CAP, '导入深度解读键封顶 500');
ok(manyBack.skipped.length === 20000 - X.DEEP_READ_KEY_CAP, '超量深度解读键记 skipped');
ok(manyBack.extra.xam_ui_v1, '超量动态键不连累其它键导入');
const manyRes = {};
for (let i = 0; i < 600; i++) manyRes['xam_deep_read_v1:user' + i] = { entries: [{ a: i }] };
const manyExp = X.buildExportPayload(manyRes, { includeHistory: true });
ok(Object.keys(manyExp.extra).length === X.DEEP_READ_KEY_CAP && manyExp._skipped.length === 100, '导出深度解读键同封顶并警告');

/* 部分损坏：深嵌套坏键只丢该键且 corrupt 报告，好键照常 */
const deepBad = '{"_export":"xam","settings":{"panelTab":"hot"},"extra":{"xam_ui_v1":'
  + '{"a":'.repeat(5000) + '1' + '}'.repeat(5000)
  + ',"xam_popup_tab":"earn","xam_benchmarks_v1":"' + 'x'.repeat(2000001) + '"}}';
const partial = X.parseImport(deepBad);
ok(partial.patch.xam_settings_v1.panelTab === 'hot', '部分损坏：settings 照常导入');
ok(partial.extra.xam_popup_tab === 'earn', '部分损坏：好键照常导入');
ok(!('xam_ui_v1' in partial.extra) && partial.corrupt.includes('xam_ui_v1'), '深嵌套坏键丢弃且 corrupt 报告');
ok(partial.skipped.includes('xam_benchmarks_v1'), '超大键 skipped 报告');
ok(partial.message.includes('跳过损坏键'), '导入消息明示损坏键');

/* 畸形/旧版/未来版/原型污染 */
for (const v of [undefined, 1, 2]) ok(X.parseImport(JSON.stringify({ _export: 'xam', _ver: v, settings: {} })).kind === 'xam', '旧版 _ver=' + v + ' 可导入');
for (const v of [3, 0, -1, 2.5, '2', true, null]) {
  assert.throws(() => X.parseImport(JSON.stringify({ _export: 'xam', _ver: v, settings: {} })), /备份版本过新/); n++;
}
const evil = X.parseImport('{"_export":"xam","settings":{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}},"panelTab":"hot"},'
  + '"extra":{"xam_ui_v1":{"__proto__":{"polluted":3}}}}');
ok(!({}).polluted, '原型污染三路不生效');
ok(evil.patch.xam_settings_v1.panelTab === 'hot'
  && !Object.prototype.hasOwnProperty.call(evil.patch.xam_settings_v1, '__proto__'), 'settings 危险键剥离、好键保留');

/* background 落盘层：__proto__ 备注/保险库/配额 + 深读封顶 */
const bgSrc = fs.readFileSync(path.join(root, 'src/background.js'), 'utf8');
const bgSlice = bgSrc.slice(bgSrc.indexOf('/* IMPORT-APPLY-PURE-START'), bgSrc.indexOf('/* IMPORT-APPLY-PURE-END'));
const bctx = { console, t: (s) => s, URL };
bctx.globalThis = bctx; bctx.XAM = global.XAM;
vm.createContext(bctx);
vm.runInContext(bgSlice + ';this.__b={planImportApply};', bctx);
const plan = bctx.__b.planImportApply;
const scoped = global.XAM.storageKeys.ACCOUNT_SCOPED_KEYS;
const patchBg = plan(
  { xam_active_account_v1: 'stone', xam_meta_v1: { notes: {}, notesTomb: JSON.parse('{"__proto__":5}'), rel: {}, heat: {} } },
  {
    patch: { xam_settings_v1: JSON.parse('{"__proto__":{"polluted":9},"panelTab":"hot","proEmail":"x@y.z"}') },
    extra: Object.assign(
      { xam_acct_vault_v1: JSON.parse('{"__proto__":{"xam_rel_v1":{"a":{"f":true}}}}'),
        xam_unfollow_quota_v1: { date: new Date().toDateString(), accounts: JSON.parse('{"__proto__":7}') } },
      Object.fromEntries(Array.from({ length: 600 }, (_, i) => ['xam_deep_read_v1:user' + i, { entries: [{}] }]))),
    notes: JSON.parse('{"__proto__":{"t":"keep","c":"#00ff00"}}'),
    metaExtra: { notesTomb: {}, rel: JSON.parse('{"__proto__":{"f":true,"fb":null}}'), heat: {} },
    ai: {}, backupAccount: '',
  },
  scoped, new Date().toDateString(), () => '');
ok(!({}).polluted, 'background 落盘不污染原型');
ok(patchBg.xam_meta_v1.notes['__proto__'].t === 'keep', 'background __proto__ 备注保留');
ok(!Object.prototype.hasOwnProperty.call(patchBg.xam_meta_v1.notesTomb, '__proto__'), 'background 备注 revive 清墓碑（含 __proto__）');
ok(patchBg.xam_meta_v1.rel['__proto__'].f === true, 'background __proto__ rel 保留');
ok(patchBg.xam_acct_vault_v1['__proto__'], 'background __proto__ 保险库账号保留');
ok(patchBg.xam_unfollow_quota_v1.accounts['__proto__'] === 7, 'background __proto__ 配额保留');
ok(Object.keys(patchBg).filter((k) => k.startsWith('xam_deep_read_v1:')).length === 500, 'background 深度解读键封顶 500');
ok(!('proEmail' in patchBg.xam_settings_v1) && patchBg.xam_settings_v1.panelTab === 'hot', 'background settings 剥身份字段');

/* ---- 分享海报 ---- */
const api = require(path.join(root, 'src/share-poster.js'));
eq(api.fmtCount(null), '—', 'fmtCount 缺数据不编 0');
eq(api.fmtCount(''), '—', 'fmtCount 空串不编 0');
eq(api.fmtCount(true), '—', 'fmtCount 布尔不冒充 1');
eq(api.fmtCount([]), '—', 'fmtCount 数组不冒充 0');
eq(api.fmtCount(123456), '12.3万', 'fmtCount 正常口径不变');
ok(api.fmtCount(1e21).length <= 10, 'fmtCount 超大进位有界：' + api.fmtCount(1e21));
ok(api.fmtCountLang(1e21, 'en').length <= 10, 'fmtCountLang 超大进位有界');
ok(api.fmtMoney(1e21).length <= 12, 'fmtMoney 超大紧凑有界：' + api.fmtMoney(1e21));
eq(api.fmtMoney(1234.5), '$1,234.50', 'fmtMoney 正常口径不变');
ok(api.buildTemplates({ progress: { impressions: { pct: 1e9 } }, trendSum: 5 }, 'zh')[0].text.includes('100%'), '模板 pct 钳 100%');

/* 假 canvas 记录 fillText，断言不溢出不崩 */
let texts = [];
function makeG() {
  const g = {
    font: '', fillStyle: '', strokeStyle: '', textAlign: 'left', textBaseline: 'alphabetic', direction: 'ltr', lineWidth: 1,
    measureText(s) { const m = /(\d+(?:\.\d+)?)px/.exec(g.font); return { width: [...String(s)].length * (m ? +m[1] : 16) * 0.55 }; },
    fillText(s, x, y) { texts.push({ s: String(s), x, align: g.textAlign, w: g.measureText(s).width }); },
    save() {}, restore() {}, beginPath() {}, closePath() {}, arc() {}, arcTo() {}, moveTo() {}, lineTo() {},
    fill() {}, stroke() {}, clip() {}, fillRect() {}, drawImage() {}, setLineDash() {},
    createLinearGradient() { return { addColorStop() {} }; }, bezierCurveTo() {}, translate() {}, scale() {},
  };
  return g;
}
let canvases = [];
global.document = {
  createElement(tag) {
    const c = { tag, width: 0, height: 0, getContext: () => c._g || (c._g = makeG()), toBlob(cb) { cb({ size: 1 }); } };
    canvases.push(c); return c;
  },
};
global.chrome = { runtime: { getURL: () => 'chrome-extension://x/icon128.png' } };
global.Image = class {
  set src(v) { this._src = v; queueMicrotask(() => this.onerror && this.onerror()); }
  get src() { return this._src; }
};
async function trial(name, data, opts) {
  texts = []; canvases = [];
  const blob = await api.drawPoster(data, opts || { lang: 'zh' });
  ok(!!blob, name + ' 生成 blob');
  ok(canvases.every((c) => c.width <= 1080 && c.height <= 1600), name + ' canvas 尺寸封顶 ' + canvases.map((c) => c.width + 'x' + c.height));
  const over = texts.filter((t) => (t.align === 'left' && t.x + t.w > 1081)
    || (t.align === 'right' && t.x - t.w < -1)
    || (t.align === 'center' && (t.x - t.w / 2 < -1 || t.x + t.w / 2 > 1081)));
  eq(over.map((t) => t.s.slice(0, 30)), [], name + ' 无文字溢出画布');
  ok(!texts.some((t) => /NaN|Infinity|∞|undefined|\[object/.test(t.s)), name + ' 无 NaN/∞/undefined 上图');
}
(async () => {
  await trial('空数据', null);
  await trial('长昵称RTLemoji超大数值', {
    displayName: '😀'.repeat(200) + 'مرحبا بالعالم '.repeat(50), handle: 'x'.repeat(100),
    followers: 1e21, verifiedFollowers: 'abc', enrolled: true, total: 1e21, nextEst: 1e18,
    periodVerified: null, share: 1e9,
    payouts: [null, { amount: 1e21, date: '2026-01-01' }, 'junk'],
    topPosts: [null, { text: '长'.repeat(5000), impressions: 1e21 }, 42],
  });
  await trial('粉丝畸形', { displayName: 'A', followers: Infinity, verifiedFollowers: NaN });
  await trial('spark超长', { trendSum: 1e21, spark: Array.from({ length: 200000 }, (_, i) => i), progress: { impressions: { current: 1e21, target: 1, pct: 1e9 }, followers: { current: 'x', target: 10 } } });
  await trial('highlight超长', { highlight: { days: 1e9, metric: 'impV', sum: 1e21, current: Array.from({ length: 100000 }, () => 1) } });
  await trial('曝光直传畸形', {
    cardType: 'exposure', displayName: 'N'.repeat(500), followers: 'xyz',
    heroLabel: '标'.repeat(200), scopeBadge: '徽'.repeat(200), heroHasValue: true,
    heroValue: 1e21, heroDeltaPct: 1e9,
    chart: { title: '题'.repeat(200), cap: '注'.repeat(200), points: Array.from({ length: 50000 }, (_, i) => ({ val: i, label: 'L'.repeat(50) })) },
    stats: [['k'.repeat(100), 'v'.repeat(100), '#000', 'sub'.repeat(50), false], null, 'junk'],
    items: [{ text: '文'.repeat(5000), kind: 'post', value: 1e21, total: 1e21, isDelta: true }, null],
    scope: 'today', isDelta: true,
  });
  await trial('曝光收集畸形today', {
    handle: 'me',
    exposure: { today: { items: {}, counts: 'x', published: { items: {}, views: 'x' } }, range7: { published: { items: 'str' }, delta: { items: [null, 42] } } },
    daily7: [null, null], todayHourly: Array.from({ length: 100000 }, (_, i) => ({ ts: i * 3600000, imp: i })),
  }, { lang: 'zh', exposure: { scope: 'today', kind: 'all', mode: 'published' } });
  await trial('曝光收集畸形7d', {
    handle: 'me',
    exposure: { range7: { published: { items: [null], counts: null }, delta: { items: {} } } },
    daily7: 'nope', trendTotal: { sum: 'abc' },
  }, { lang: 'en', exposure: { scope: '7d' } });
  /* 图片加载失败已由 Image onerror 覆盖；零尺寸图降级 */
  global.Image = class {
    set src(v) { this._src = v; this.naturalWidth = 0; this.naturalHeight = 0; queueMicrotask(() => this.onload && this.onload()); }
    get src() { return this._src; }
  };
  await trial('头像零尺寸', { displayName: 'Zero', avatar: 'https://pbs.twimg.com/profile_images/1/a_normal.jpg' });
  eq(await api.loadBitmap(123), null, 'loadBitmap 非字符串回 null');
  eq(await api.loadBitmap({}), null, 'loadBitmap 对象回 null');
  ok(api.posterMetrics({ topPosts: [null, {}, {}, {}, {}] }).height <= 1600, 'posterMetrics 高度封顶');
  console.log('export_poster_boundary: ' + n + ' passed, 0 failed');
})().catch((e) => { console.error(e); process.exit(1); });
