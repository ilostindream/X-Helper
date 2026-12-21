/* XGuru 0.1.29 round9 C区锁定：全新安装完整性 + 旧版数据升级不丢不串。
 * 全新安装：sync-load-dir 同步集（manifest+src+icons+_locales）内，
 * manifest/WAR/html/getURL 全部引用存在、三语 __MSG_ 可解析且键集一致、
 * 图标 PNG 实际尺寸与声明一致（round8 _locales 修复的实物面锁定）。
 * 升级：fixture 按 1.9.278/0.1.26 期及更早形态构造，过当前真实读取/迁移
 * 逻辑（core 直接 require；settings.js vm 整载；normalizeNotes 切片抽取）。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clone = (o) => JSON.parse(JSON.stringify(o));
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

/* ---------- 全新安装完整性 ---------- */
const manifest = JSON.parse(read('manifest.json'));

check('manifest 全部文件引用存在（content/background/popup/options/icons/WAR）', () => {
  const refs = new Set();
  if (manifest.background && manifest.background.service_worker) refs.add(manifest.background.service_worker);
  if (manifest.options_page) refs.add(manifest.options_page);
  if (manifest.action && manifest.action.default_popup) refs.add(manifest.action.default_popup);
  Object.values(manifest.icons || {}).forEach((p) => refs.add(p));
  Object.values((manifest.action && manifest.action.default_icon) || {}).forEach((p) => refs.add(p));
  (manifest.content_scripts || []).forEach((cs) => { (cs.js || []).forEach((p) => refs.add(p)); (cs.css || []).forEach((p) => refs.add(p)); });
  (manifest.web_accessible_resources || []).forEach((w) => (w.resources || []).forEach((p) => { if (!p.includes('*')) refs.add(p); }));
  const missing = [...refs].filter((r) => !fs.existsSync(path.join(ROOT, r)));
  assert.deepStrictEqual(missing, [], '缺失引用');
  assert.ok(refs.size >= 80, '引用数异常少: ' + refs.size);
});

check('popup/options 内部引用与 getURL 字面量存在', () => {
  for (const html of ['src/popup.html', 'src/options.html']) {
    const inner = [...read(html).matchAll(/(?:src|href)="([^"#]+)"/g)].map((x) => x[1])
      .filter((u) => !/^(https?:|data:|chrome)/.test(u));
    const miss = inner.filter((u) => !fs.existsSync(path.join(ROOT, 'src', u.replace(/^\.\//, ''))) && !fs.existsSync(path.join(ROOT, u)));
    assert.deepStrictEqual(miss, [], html + ' 缺失');
  }
  const gu = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))) {
    for (const x of read('src/' + f).matchAll(/getURL\(\s*['"]([^'"]+)['"]\s*\)/g)) gu.add(x[1]);
  }
  const miss = [...gu].filter((r) => !r.includes('${') && !fs.existsSync(path.join(ROOT, r)));
  assert.deepStrictEqual(miss, [], 'getURL 缺失');
});

check('三语 messages 落地、__MSG_ 键可解析、键集一致', () => {
  const locales = ['zh_CN', 'en', 'ja'];
  const msgs = {};
  for (const loc of locales) {
    msgs[loc] = JSON.parse(read('_locales/' + loc + '/messages.json'));
    for (const [k, v] of Object.entries(msgs[loc])) assert.ok(v && typeof v.message === 'string' && v.message, loc + '.' + k);
  }
  assert.ok(locales.includes(manifest.default_locale), 'default_locale 在三语内');
  const keys = [...new Set([...JSON.stringify(manifest).matchAll(/__MSG_([A-Za-z0-9_]+)__/g)].map((x) => x[1]))];
  assert.ok(keys.length >= 4, '__MSG_ 键数');
  for (const loc of locales) for (const k of keys) assert.ok(msgs[loc][k] && msgs[loc][k].message, loc + ' 缺 ' + k);
  const base = Object.keys(msgs.zh_CN).sort();
  for (const loc of ['en', 'ja']) assert.deepStrictEqual(Object.keys(msgs[loc]).sort(), base, loc + ' 键集');
});

check('图标 PNG 实际尺寸与 manifest 声明一致', () => {
  const pngSize = (p) => { const b = fs.readFileSync(path.join(ROOT, p)); assert.strictEqual(b.toString('ascii', 1, 4), 'PNG', p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const [size, p] of Object.entries(manifest.icons || {})) assert.deepStrictEqual(pngSize(p), [+size, +size], p);
  for (const [size, p] of Object.entries((manifest.action && manifest.action.default_icon) || {})) assert.deepStrictEqual(pngSize(p), [+size, +size], p);
});

/* ---------- 旧版数据升级 ---------- */
const store = {};
const sandbox = { console, setTimeout, clearTimeout, URL };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
sandbox.document = { documentElement: null, visibilityState: 'visible', addEventListener() {} };
sandbox.location = { pathname: '/' };
sandbox.chrome = {
  runtime: {},
  storage: {
    local: {
      get(keys, cb) { const r = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) r[k] = clone(store[k]); }); if (cb) cb(r); },
      set(obj, cb) { Object.assign(store, clone(obj)); if (cb) cb(); },
    },
    onChanged: { addListener() {} },
  },
};
vm.createContext(sandbox);
vm.runInContext(read('src/settings.js'), sandbox);
const S = sandbox.XAM.settings, SK = sandbox.XAM.storageKeys;
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
const RRC = require(path.join(ROOT, 'src/reply-review-core.js'));
global.window = global;
require(path.join(ROOT, 'src/benchmarks-core.js'));
const BC = global.XAM.BenchmarksCore;

check('设置升级：0.1.26 期存量自定义保留、旧名迁移、新键补默认、死键丢弃', () => {
  const s = S.normSettings({
    badgeStyle: 'classic', showViews: false, heatRise: 100, heatHot: 1000,
    panelWidth: 360, panelPos: 'bl', posV: 3, selfHandle: 'https://x.com/LostInDream',
    listLimit: 90, hideAds: true, _rev: 41, unknownOldKey: 'x',
  });
  assert.strictEqual(s.panelWidth, 360); assert.strictEqual(s.panelPos, 'bl');
  assert.strictEqual(s.listLimit, 90); assert.strictEqual(s.hideAds, true);
  assert.strictEqual(s.feedViewsCount, false); assert.strictEqual(s.showViews, false);
  assert.strictEqual(s.feedAuthorCard, true);
  assert.strictEqual(s.heatRise, 1000); assert.strictEqual(s.heatHot, 10000); assert.strictEqual(s.heatV, 2);
  assert.strictEqual(s.selfHandle, 'lostindream'); assert.strictEqual(s._rev, 41);
  assert.ok(!('badgeStyle' in s) && !('unknownOldKey' in s));
  const s2 = S.normSettings({ heatV: 2, heatRise: 100, heatHot: 1000 });
  assert.strictEqual(s2.heatRise, 100, 'heatV=2 后手动改回不被迁');
  const s3 = S.normSettings({ feedViewsCount: true, showViews: false });
  assert.strictEqual(s3.feedViewsCount, true, '显式新名不被旧名覆盖');
  for (const raw of [null, undefined, 'junk', 42, [1]]) assert.strictEqual(S.normSettings(raw).panelWidth, S.DEFAULTS.panelWidth);
});

check('收益账本升级：旧结构数值不丢、daily.views 兼容、空存量不编造', () => {
  const m = WC.buildEarnings({
    data: { earnTotal: 123.45, earnVf: 812, earnVi: 456789, earnCurViews: 1000, earnTotalViews: 900000 },
    meta: {
      payouts: [{ date: '2026-12-02', amount: 50.5 }, { date: '2026-11-18', amount: 72.95 }],
      daily: { '2026-12-19': { views: 5000, impV: 3000 } },
      followers: 11144, status: 'enrolled',
    },
  }, Date.parse('2026-12-20T12:00:00Z'), 480);
  assert.strictEqual(m.total, 123.45); assert.strictEqual(m.payouts.length, 2);
  assert.strictEqual(m.verifiedFollowers, 812); assert.strictEqual(m.verified90, 456789);
  assert.strictEqual(m.followers, 11144); assert.strictEqual(m.hasData, true);
  assert.strictEqual(m.dailyRows.find((r) => r.key === '2026-12-19').views, 5000);
  assert.strictEqual(WC.buildEarnings({}, Date.now(), 480).hasData, false);
});

check('巡检账本升级：旧扁平并集不丢、byAccount 不串号', () => {
  const merged = RRC.mergePatrolState(
    { handledIds: ['111', '222'], repliedIds: ['333'], blacklist: [{ handle: 'spam1' }], stats: { reply: 5, ignore: 2, skip: 1, block: 0 } },
    { handledIds: ['222', '444'], repliedIds: ['333', '555'], repliedLog: [{ id: '555', url: 'https://x.com/a/status/555' }], unknownIds: ['666'], blacklist: [], stats: { reply: 6, ignore: 2, skip: 1, block: 0 } }, {});
  for (const id of ['111', '222', '444']) assert.ok(merged.handledIds.map(String).includes(id), id);
  for (const id of ['333', '555']) assert.ok(merged.repliedIds.map(String).includes(id), id);
  assert.ok(merged.unknownIds.map(String).includes('666'));
  assert.ok(JSON.stringify(merged.blacklist).includes('spam1'));
  // flat = 当前账号镜像（saveState 落盘形态）
  const disk = { handledIds: ['a1'], repliedIds: ['a2'], _account: 'alice', byAccount: { alice: { handledIds: ['a1'], repliedIds: ['a2'] }, bob: { handledIds: ['b1'], repliedIds: [] } } };
  const m2 = RRC.mergePatrolState(clone(disk), { handledIds: ['a3'], repliedIds: ['a2'], _account: 'alice', byAccount: clone(disk.byAccount) }, {});
  assert.ok(m2.handledIds.includes('a1') && m2.handledIds.includes('a3'), 'alice 并集');
  assert.ok(JSON.stringify(m2.byAccount.bob).includes('b1'), 'bob 账本保留');
  assert.ok(!JSON.stringify(m2.byAccount.bob).includes('a3'), 'alice 不串入 bob');
  // flat 缺失但 byAccount 有数据（导入备份形态）：当前账号分账 id 不被空 flat 冲掉
  const m3 = RRC.mergePatrolState(
    { _account: 'alice', byAccount: { alice: { handledIds: ['a1'], repliedIds: ['a2'] }, bob: { handledIds: ['b1'] } } },
    { handledIds: ['a3'], _account: 'alice', byAccount: { alice: { handledIds: ['a1'], repliedIds: ['a2'] }, bob: { handledIds: ['b1'] } } }, {});
  assert.ok(m3.handledIds.includes('a1') && m3.handledIds.includes('a3'), 'flat 缺失时分账并集保留');
  assert.ok(m3.repliedIds.includes('a2'), 'repliedIds 分账保留');
  assert.ok(JSON.stringify(m3.byAccount.bob).includes('b1') && !JSON.stringify(m3.byAccount.bob).includes('a3'), 'bob 不受影响不串号');
});

check('对标/分身升级：旧 list 不丢、风格卡与样本保留、墓碑不复活', () => {
  const st = BC.ensureState({
    list: [
      { handle: 'Mileson07', name: 'Mileson', followers: 5000, posts: [{ id: '1', text: 'x'.repeat(40), views: 100 }], styleCard: { text: '风格卡内容' } },
      { handle: 'someone', track: 'ai' },
    ],
    dismissed: ['@SpamA', 'spama', 'other'], candidates: [{ handle: 'cand1' }], updatedAt: 1700000000000,
  });
  assert.strictEqual(st.list.length, 2);
  assert.strictEqual(st.list[0].styleCard.text, '风格卡内容');
  assert.strictEqual(st.list[0].posts.length, 1);
  assert.deepStrictEqual(st.dismissed, ['spama', 'other']);
  assert.deepStrictEqual(st.tombstones, {});
  assert.strictEqual(st.updatedAt, 1700000000000);
  assert.ok(BC.findBenchmark(st, 'mileson07'), '旧 voice handle 定位');
  const st2 = BC.ensureState({ list: [{ handle: 'gone', addedAt: 100 }], tombstones: { gone: 200 } });
  assert.strictEqual(st2.list.length, 0, '墓碑不复活');
  assert.ok(BC.addBenchmark(st2, { handle: 'gone' }, 300) && st2.list.length === 1 && !st2.tombstones.gone);
});

check('备注升级：旧三形态（字符串/{text}/{note}）全保留', () => {
  const m = read('src/content.js').match(/function normalizeNotes\(raw\) \{[\s\S]*?\n  \}/);
  assert.ok(m, 'normalizeNotes 切片');
  const normalizeNotes = eval('(' + m[0].replace('function normalizeNotes', 'function') + ')');
  const out = normalizeNotes({ '@Alice': '老朋友', bob: { text: '同行', c: '#00ba7c' }, Carol: { note: '客户' }, dave: { t: '现行形态', c: 'red' }, empty: '   ', bad: 42 });
  assert.deepStrictEqual(out.alice, { t: '老朋友', c: '#1d9bf0' });
  assert.deepStrictEqual(out.bob, { t: '同行', c: '#00ba7c' });
  assert.deepStrictEqual(out.carol, { t: '客户', c: '#1d9bf0' });
  assert.deepStrictEqual(out.dave, { t: '现行形态', c: '#1d9bf0' });
  assert.ok(!out.empty && !out.bad);
});

check('账号域升级：legacy adopt 不动键、A→B→A 往返逐键恢复不串、键集双处一致', () => {
  const adopt = WC.planAccountSwitch('', 'lostindream', { xam_earnings_v1: { earnTotal: 9 } }, {});
  assert.strictEqual(adopt.action, 'adopt');
  assert.deepStrictEqual(adopt.set, {}); assert.deepStrictEqual(adopt.remove, []);
  const aVals = {};
  for (const k of WC.ACCOUNT_SCOPED_KEYS) aVals[k] = { owner: 'alice', k };
  const p1 = WC.planAccountSwitch('alice', 'bob', clone(aVals),
    { bob: { xam_earnings_v1: { owner: 'bob' }, xam_voice_v1: { mode: 'benchmark', handle: 'bobvoice' } } });
  assert.strictEqual(p1.action, 'swap');
  assert.strictEqual(p1.set.xam_earnings_v1.owner, 'bob');
  assert.ok(p1.remove.includes('xam_benchmarks_v1'), 'B 无此键移除防串');
  assert.strictEqual(p1.vault.alice.xam_benchmarks_v1.owner, 'alice');
  const p2 = WC.planAccountSwitch('bob', 'alice', clone(p1.set), clone(p1.vault));
  for (const k of WC.ACCOUNT_SCOPED_KEYS) assert.deepStrictEqual(p2.set[k], aVals[k], 'A 恢复 ' + k);
  assert.strictEqual(p2.remove.length, 0);
  assert.strictEqual(p2.vault.bob.xam_voice_v1.handle, 'bobvoice');
  assert.strictEqual(WC.planAccountSwitch('alice', 'alice', {}, {}).action, 'none');
  assert.deepStrictEqual([...SK.ACCOUNT_SCOPED_KEYS].sort(), [...WC.ACCOUNT_SCOPED_KEYS].sort(), '键集一致');
});

check('换仓门控：pending/committed/failed/mismatch 阻断，clear 放行', () => {
  for (const st of ['pending', 'committed', 'failed'])
    assert.strictEqual(SK.swapGateDecision({ state: st, from: 'alice', to: 'bob' }, 'alice', 'bob').blocked, true, st);
  assert.strictEqual(SK.swapGateDecision(null, 'alice', 'bob').blocked, true);
  assert.strictEqual(SK.swapGateDecision(null, 'alice', 'alice').blocked, false);
  assert.strictEqual(SK.swapGateDecision(null, '', 'alice').blocked, false);
});

check('涨粉账本升级：legacy followDaily merge 不清零', () => {
  const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
  const out = FT.mergeFollowOverview(
    { followDaily: { '2026-12-01': 10000, '2026-12-10': 10500 }, followSchemaVersion: 1 },
    { followers: 11144 }, { now: Date.parse('2026-12-20T12:00:00Z'), tz: 'Asia/Shanghai' });
  const s = JSON.stringify(out);
  assert.ok(s.includes('10000') || s.includes('10500'), '旧 followDaily 保留');
});

console.log('\nround9c: ' + pass + ' 通过, ' + fail + ' 失败');
if (fail) process.exit(1);
