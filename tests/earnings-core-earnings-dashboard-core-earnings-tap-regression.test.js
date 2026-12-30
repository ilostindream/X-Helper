/* v1.9.163 回归测试
 * ① 用截图数字完整复现竞品「16 刀预估」：两期窗口反推个人单价 → 本期外推曝光相乘
 * ② 90 天只读补齐：只改时间范围、原样复用请求对象、响应走被动捕获、同页最多一次
 * ③ 补齐触发条件（覆盖 <60 天 / 开关 / 12h 限流）与设置默认值
 * ④ 三语、隐私披露（八类联网情形）、版本文档同步
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const DAY = 86400000;
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, m + ' (got ' + a + ', want ~' + b + ')');

const EC = require(path.join(ROOT, 'src/earnings-core.js'));
const DC = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));

/* ===== ① 16 刀算式复现 ===== */
// 竞品截图：11/20 发放 $254、12/04 发放 $68（累计约 $322）；
// 对应周二截止 14 天窗口认证曝光约 84.7 万 / 9.4 万 → 单价 $0.30 / $0.72，
// 加权 mid ≈ $0.342/1K；本期 [12/02,12/16) 已 10 天 3.4 万 → 外推 4.76 万。
const PAYS = [{ date: '2026-11-20', amount: 254 }, { date: '2026-12-04', amount: 68 }];
function fill(o, from, n, perDay) {
  const t0 = Date.parse(from + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    const k = new Date(t0 + i * DAY).toISOString().slice(0, 10);
    o[k] = { imp: perDay * 10, impV: perDay };
  }
  return o;
}
const daily = {};
fill(daily, '2026-11-04', 14, 846667 / 14);   // 11/20 期窗口 [11/04,11/18)
fill(daily, '2026-11-18', 14, 94444 / 14);    // 12/04 期窗口 [11/18,12/02)
fill(daily, '2026-12-02', 10, 3400);          // 本期已统计 10 天，合计 3.4 万

t('两期窗口反推个人单价 ≈ $0.342/1K，区间取各期 min/max', () => {
  const b = EC.rpmBands(daily, PAYS);
  assert.ok(b, '命中校准');
  assert.strictEqual(b.mode, 'exact', '14 天全覆盖的精确样本');
  assert.strictEqual(b.samples.length, 2, '两期样本');
  near(b.mid, 0.342, 0.01, '加权单价');
  near(b.lo, 0.30, 0.01, '下界 = 11/20 期单价');
  near(b.hi, 0.72, 0.01, '上界 = 12/04 期单价');
  near(b.totalAmount, 322, 0.01, '实发合计');
});

t('本期外推 4.7 万 × 个人单价 → 整期预估约 $16', () => {
  const now = Date.parse('2026-12-12T00:00:00Z');
  const ee = DC.earningsEstimate(daily, PAYS, now, EC.rpmBands(daily, PAYS), EC.historyFallbackEst(PAYS), 3400);
  assert.strictEqual(ee.method, 'rpm', '走单价校准，不降级到历史中位数');
  assert.strictEqual(ee.payDate, '2026-12-18', '下次发放日');
  assert.strictEqual(ee.from, '2026-12-02', '曝光期起点');
  assert.strictEqual(ee.toDisplay, '2026-12-15', '曝光期末日');
  assert.strictEqual(ee.covered, 10, '已统计 10 天');
  near(ee.impV, 34000, 1, '本期蓝V曝光 3.4 万');
  near(ee.projectedImpV, 47600, 1, '外推整期曝光 4.7 万');
  near(ee.est.mid, 16, 1, '整期预估约 $16');
  near(ee.soFar, 11, 1, '目前已赚约 $11');
  near(ee.est.lo, 14, 1, '区间下界约 $14');
  near(ee.est.hi, 34, 1, '区间上界约 $34');
  assert.strictEqual(ee.rangeFromRates, true, '区间来自各期单价 min/max');
  assert.strictEqual(ee.rateSamples, 2, '校准样本 2 期');
});

t('没有往期窗口数据时才降级，绝不把 $161 冒充本期预估', () => {
  const thin = fill({}, '2026-12-02', 10, 3400);
  assert.strictEqual(EC.rpmBands(thin, PAYS), null, '无校准样本');
  const ee = DC.earningsEstimate(thin, PAYS, Date.parse('2026-12-12T00:00:00Z'), null, EC.historyFallbackEst(PAYS), 3400);
  assert.strictEqual(ee.method, 'history', '明确标为历史兜底');
  near(ee.est.mid, 161, 0.1, '历史中位数参考值');
});

/* ===== ② 90 天补齐（MAIN world 真跑） ===== */
const tap = read('src/earnings-tap.js');
const calls = [], msgs = [], listeners = {};
const sandbox = {
  window: {
    // 真实页面可有多个 message 监听器（补齐 + 立即同步各自独立），测试桩需全部保留
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
    postMessage: (d) => msgs.push(d),
    fetch: (...a) => { calls.push(a); return Promise.resolve({ clone: () => ({ text: () => Promise.resolve('{"ok":1}') }) }); },
  },
  location: { origin: 'https://x.com', pathname: '/i/account_analytics' },
  XMLHttpRequest: function () {},
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  URL, Date, Math, Number, Object, String, RegExp, Promise, Set, console,
  setTimeout, clearTimeout,
};
sandbox.XMLHttpRequest.prototype = { open() {}, send() {}, addEventListener() {} };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(tap, sandbox);

const vars0 = {
  current_from: Date.parse('2026-12-05T00:00:00Z'),
  current_to: Date.parse('2026-12-11T00:00:00Z'),
  current_from_iso: '2026-12-05T00:00:00.000Z',
  current_to_iso: '2026-12-11T00:00:00.000Z',
};
const reqUrl = 'https://x.com/i/api/graphql/ABC/accountOverviewDailyQuery?variables=' + encodeURIComponent(JSON.stringify(vars0));
const init = { method: 'GET', headers: { authorization: 'Bearer page-own' }, signal: null, body: JSON.stringify({ variables: JSON.parse(JSON.stringify(vars0)), query: 'Q' }) };
sandbox.window.fetch(reqUrl, init);
// round6 nonce 回显：隔离侧 arm 注册后，被动捕获盖章补发、CTRL 带 nonce 才执行
(listeners.message || []).forEach((fn) => fn({ source: sandbox.window, origin: 'https://x.com', data: { source: '__XAM_SYNC_REQ__', type: 'arm', nonce: 'test-nonce' } }));

t('被动捕获仍先于补齐工作（不改原请求）', () => {
  assert.strictEqual(calls.length, 1, '只发过页面自己那一次');
  assert.strictEqual(calls[0][0], reqUrl, '原 URL 未被改写');
});

t('补齐只把时间范围扩到 90 天，其余变量/请求头/请求体原样', () => {
  (listeners.message || []).forEach((fn) => fn({ source: sandbox.window, origin: 'https://x.com', data: { source: '__XAM_EARN_CTRL', type: 'backfill90', nonce: 'test-nonce' } }));
  assert.strictEqual(calls.length, 2, '重放一次');
  const u = new URL(calls[1][0]);
  const v = JSON.parse(u.searchParams.get('variables'));
  assert.strictEqual(v.current_to - v.current_from, 90 * DAY, '90 天跨度');
  // v1.9.203 对齐参考 parse.js:868：推进到「明天 UTC 0 点」（含今天全天），不是今天 0 点。
  const nextMidnight = (Math.floor(Date.now() / DAY) + 1) * DAY;
  assert.ok(v.current_to === nextMidnight, 'current_to 推进到明天 UTC 0 点');
  assert.ok(v.current_to > Date.now(), '覆盖今天剩余时段（参考行为，非超前猜测）');
  assert.strictEqual(v.current_to_iso, new Date(v.current_to).toISOString(), 'iso 字段同步');
  assert.strictEqual(v.current_from_iso, new Date(v.current_from).toISOString(), 'from iso 同步');
  assert.strictEqual(calls[1][1].headers, init.headers, '请求头对象原样复用（不提取、不落盘）');
  assert.ok(!('signal' in calls[1][1]), '不复用可能失效的 signal');
  assert.strictEqual(calls[1][1].method, 'GET', '只读 GET');
  const body = JSON.parse(calls[1][1].body);
  assert.strictEqual(body.variables.current_to - body.variables.current_from, 90 * DAY, 'body 时间范围同步扩窗');
  assert.strictEqual(body.query, 'Q', '其他变量不变');
});

t('毫秒时间窗推进到明天 UTC 0 点，保留原跨度（对齐参考，不做单位猜测）', () => {
  const src = tap.slice(tap.indexOf('  function refreshVariablesObj('), tap.indexOf('  function expandUrl('));
  const ctx = { Date, Math, Number, Object, String, RegExp, DAY, SPAN: 90 * DAY };
  ctx.setInterval = () => 0; ctx.clearInterval = () => {}; ctx.crypto = { randomUUID: () => 'n' }; ctx.document = { visibilityState: 'visible', addEventListener: () => {} };
  vm.createContext(ctx);
  vm.runInContext(src + ';this.expandVars=(v)=>refreshVariablesObj(\'accountOverviewDailyQuery\',v,Date.now(),{minSpanDays:90});', ctx);
  // 参考 上游 parse.js 用 new Date(vars.current_to).toISOString()，即毫秒时间戳，
  // 不做任何秒/毫秒换算；旧实现的「秒级探测」是臆造，已移除。
  const v = { current_from: Date.parse('2026-12-05T00:00:00Z'), current_to: Date.parse('2026-12-11T00:00:00Z') };
  assert.strictEqual(ctx.expandVars(v), true, '可扩窗');
  const nextMidnight = (Math.floor(Date.now() / DAY) + 1) * DAY;
  assert.strictEqual(v.current_to, nextMidnight, '推进到明天 UTC 0 点');
  assert.ok(v.current_to - v.current_from >= 90 * DAY, '扩到至少 90 天');
  assert.strictEqual(v.current_to_iso, undefined, '不臆造 ISO 字段（参考只在字段已存在时同步）');
});

t('结构不对上就放弃，不构造猜测请求', () => {
  const src = tap.slice(tap.indexOf('  function refreshVariablesObj('), tap.indexOf('  function expandUrl('));
  const ctx = { Date, Math, Number, Object, String, RegExp, DAY, SPAN: 90 * DAY };
  vm.createContext(ctx);
  vm.runInContext(src + ';this.expandVars=(v)=>refreshVariablesObj(\'accountOverviewDailyQuery\',v,Date.now(),{minSpanDays:90});', ctx);
  assert.strictEqual(ctx.expandVars({}), false, '无 current_to');
  assert.strictEqual(ctx.expandVars(null), false, 'null');
});

/* ===== ③ 补齐触发条件（ISOLATED world 真跑） ===== */
const ui = read('src/earnings-ui.js');
let store = {}, uiMsgs = [], uiListeners = {};
const mkGet = () => (keys, cb) => {
  const out = {};
  (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = store[k]; });
  cb(out);
};
const uiSb = {
  window: {
    XAM: { EarningsSyncCore: { parseOverview: () => ({ daily: { '2026-12-02': { imp: 1, impV: 1 } }, verifiedFollowers: 300 }), summarize: () => ({ verifiedImpressions90d: 0, cycleVerifiedViews: 0, cycleTotalViews: 0, verifiedRatio: 0, dailyVerified: 0 }) }, EarningsCore: { cycleInfo: () => null } },
    addEventListener: (type, fn) => { (uiListeners[type] = uiListeners[type] || []).push(fn); },
    postMessage: (d) => uiMsgs.push(d),
  },
  chrome: { storage: { local: {
    get: (...a) => mkGet()(a[0], a[1]),
    set: (o, cb) => { Object.assign(store, o); if (cb) cb(); },
  } } },
  location: { origin: 'https://x.com' },
  Date, Math, Number, Object, String, RegExp, Promise, JSON, console,
  // v1.9.202：earnings-ui 新增自动同步定时器/可见性判断，vm 环境补桩
  setTimeout, setInterval: () => 0, clearInterval: () => {},
  crypto: { randomUUID: () => 'test-nonce' },
  document: { visibilityState: 'visible', addEventListener: () => {} },
};
uiSb.window.window = uiSb.window;
vm.createContext(uiSb);
vm.runInContext(ui, uiSb);
const capture = () => (uiListeners.message || []).forEach((fn) => fn({ source: uiSb.window, origin: 'https://x.com', data: { source: '__XAM_EARN__', type: 'capture', kind: 'overview', text: '{}', encoding: 'text', nonce: 'test-nonce' } }));
const sent = () => uiMsgs.filter((m) => m.source === '__XAM_EARN_CTRL' && m.type === 'backfill90').length;

t('曝光不足 60 天 → 不再独立补齐重放，扩窗走常规同步', () => {
  store = {}; uiMsgs = [];
  capture();
  assert.strictEqual(sent(), 0, '不发独立补齐指令');
});

t('开关关闭 / 覆盖够 60 天 / 12 小时内补过 → 都不发', () => {
  store = { xam_settings_v1: { earnBackfill90: false } }; uiMsgs = [];
  capture(); assert.strictEqual(sent(), 0, '关掉后不发');

  const many = {}; for (let i = 0; i < 70; i++) many['2026-09-' + i] = { imp: 1, impV: 1 };
  store = { xam_earnings_sync_v1: { daily: many } }; uiMsgs = [];
  capture(); assert.strictEqual(sent(), 0, '覆盖足够不发');

  store = { xam_earnings_backfill_v1: { at: Date.now(), status: 'ok' } }; uiMsgs = [];
  capture(); assert.strictEqual(sent(), 0, '12h 内不重复');
});

t('回执写独立 key，不污染 daily 合并链路', () => {
  (uiListeners.message || []).forEach((fn) => fn({ source: uiSb.window, origin: 'https://x.com', data: { source: '__XAM_EARN__', type: 'backfill-ack', ok: true, nonce: 'test-nonce' } }));
  assert.strictEqual(store['xam_earnings_backfill_v1'].status, 'ok', '回执落地');
  assert.ok(!('daily' in store['xam_earnings_backfill_v1']), '不含 daily');
});

t('settings 默认值与归一化', () => {
  const s = read('src/settings.js');
  assert.ok(s.includes('earnBackfill90: true'), '默认开');
  assert.ok(s.includes('s.earnBackfill90 = s.earnBackfill90 !== false'), '归一化默认开');
});

/* ===== ④ 隐私披露 / 三语 / 版本 ===== */
t('README 与 STORE 如实披露联网三组口径（含 90 天补齐）', () => {
  const r = read('README.md'), st = read('LISTING.md');
  assert.ok(r.includes('网络请求按默认状态分三组'), 'README 三组口径');
  assert.ok(r.includes('90 天曝光补齐'), 'README 具名');
  assert.ok(st.includes('按隐私段三组口径'), 'STORE 远程代码声明三组');
  assert.ok(st.includes('90 天曝光补齐'), 'STORE 声明补齐');
  assert.ok(st.includes('默认开启、可关闭'), 'STORE 隐私段');
  assert.ok(st.includes('不作「零额外请求」全局承诺') || st.includes('不要把「零额外请求」写成全局承诺'), '不冒充统计类零请求');
});

t('设置页开关、状态提示与三语文案齐备', () => {
  const o = read('src/options.js'), h = read('src/options.html'), i18n = require('./helpers/i18n.js').virtualSource();
  assert.ok(h.includes('id="earnBackfill90"'), '开关 DOM');
  assert.ok(o.includes("bindToggle('earnBackfill90', 'earnBackfill90')"), '开关绑定');
  assert.ok(o.includes("xam_earnings_backfill_v1"), '状态读取');
  const keys = ['自动补齐 90 天曝光（反推个人单价）',
    '历史曝光不足，打开数据分析页时会自动把查询范围扩到 90 天再取一次（只改时间范围，不抓凭据）。'];
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {}; vm.createContext(ctx); vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  for (const k of keys) assert.ok(k in ctx.EN && k in ctx.JA, '三语齐备: ' + k.slice(0, 24));
});

t('版本与发布物一致（动态读 manifest）', () => {
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup CHANGELOG');
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README');
  assert.ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
});

(async () => {
  await new Promise((r) => setTimeout(r, 0));
  t('重放响应走同一条被动捕获链路并发回执', () => {
    assert.ok(msgs.some((m) => m.source === '__XAM_EARN__' && m.type === 'capture' && m.kind === 'overview'), 'emit overview');
    assert.ok(msgs.some((m) => m.source === '__XAM_EARN__' && m.type === 'backfill-ack' && m.ok), 'ack 成功');
  });
  t('同一页面会话最多重放一次', () => {
    const before = calls.length;
    (listeners.message || []).forEach((fn) => fn({ source: sandbox.window, origin: 'https://x.com', data: { source: '__XAM_EARN_CTRL', type: 'backfill90', nonce: 'test-nonce' } }));
    assert.strictEqual(calls.length, before, '第二次不重放');
    assert.ok(msgs.some((m) => m.type === 'backfill-ack' && m.reason === 'already'), '回执 already');
  });
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
