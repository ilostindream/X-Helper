/* gapfill55 回归：导出清单单一来源（补齐顶层 8 个账号域键）+ 换仓失败阻断
 * + 批量备份悬浮窗开关初值应用。
 * 根因1：三份手抄清单漂移，导出顶层漏收益模板/自动同步/热点池/热点模板/热点记录/
 *        精灵状态/对标限流闸/趋势缓存，活跃账号导出即丢（保险库里非活跃账号反而有）。
 * 根因2：换仓失败后调用方照常读账号域键串号；SW 死在 set/remove 之间留混合键无恢复。
 * 根因3：backup 先按默认值建悬浮球，getSettings 异步回填只改 S 不应用显隐，关了仍显示。 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const setEq = (a, b) => a.length === b.length && a.every((k) => b.indexOf(k) >= 0);

const settings = read('src/settings.js'), options = read('src/options.js'),
  bg = read('src/background.js'), backup = read('src/archive-collect.js'), i18n = require('./helpers/i18n.js').virtualSource();
const NEW8 = ['xam_earn_tpl_v1', 'xam_earn_auto_v1', 'xam_hot_cache_v1', 'xam_hot_tpl_v1',
  '__XAM_HOT_RES__', 'xam_ai_sprite_state_v1', 'xam_bm_rate_gate_v1', 'xam_trend_v1'];

// settings 纯切片：单一来源 + 门控判定
function settingsPure() {
  const a = settings.indexOf('/* gapfill55-pure:start'), b = settings.indexOf('/* gapfill55-pure:end');
  assert.ok(a >= 0 && b > a, 'settings 纯切片标记');
  const c = { console };
  vm.createContext(c);
  vm.runInContext(settings.slice(a, b) +
    '\nglobalThis.__x = { ACCOUNT_SCOPED_KEYS, EXPORT_EXTRA_KEYS, EXPORT_UI_KEYS, EXPORT_BASE_KEYS, SWAP_STATE_KEY, exportHistoryKeys, swapGateDecision };', c);
  return c.__x;
}
const SK = settingsPure();

// options 导出纯切片（inject=true 模拟运行时已加载 settings 的单一来源）
function exportPure(inject) {
  const a = options.indexOf('/* EXPORT-PURE-START'), b = options.indexOf('/* EXPORT-PURE-END');
  assert.ok(a >= 0 && b > a, 'options 纯切片标记');
  const c = { URL, JSON, Date, console, t: (s) => s };
  if (inject) c.XAM = { storageKeys: Object.assign({}, SK, {
    ACCOUNT_SCOPED_KEYS: SK.ACCOUNT_SCOPED_KEYS.slice(),
    EXPORT_EXTRA_KEYS: SK.EXPORT_EXTRA_KEYS.slice(),
    EXPORT_UI_KEYS: SK.EXPORT_UI_KEYS.slice(),
    EXPORT_BASE_KEYS: SK.EXPORT_BASE_KEYS.slice()
  }) };
  vm.createContext(c);
  vm.runInContext(options.slice(a, b) +
    '\nglobalThis.__x = { ACCOUNT_SCOPED_KEYS, EXPORT_HISTORY_KEYS, EXPORT_UI_KEYS, EXPORT_BASE_KEYS, IMPORT_SCOPED_KEYS, exportKeyList, buildExportPayload, parseImport };', c);
  return c.__x;
}
const bkFallback = exportPure(false);
const bkRuntime = exportPure(true);
const WC = require('../src/workbench-core.js');

ok('单一来源：导出历史=额外8+账号域37（服务端状态3键不旅行）', () => {
  assert.strictEqual(SK.ACCOUNT_SCOPED_KEYS.length, 40); // 试用键已删
  assert.strictEqual(new Set(SK.ACCOUNT_SCOPED_KEYS).size, 40, '无重复');
  const hist = SK.exportHistoryKeys();
  assert.strictEqual(hist.length, 45); // pro_sync/pro_quota/grok_quota 不随备份旅行；作者备注+copilot 模板默认入额外键（第十五轮 C）
  for (const k of NEW8) assert.ok(hist.indexOf(k) >= 0, '导出缺 ' + k);
  for (const bad of ['xam_license_v1', 'xam_bridge_v1', 'xam_ai_cfg_v1', 'xam_settings_v1', 'xam_acct_swap_v1', 'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_pro_trial_v1', 'xam_grok_quota_v1']) {
    assert.ok(hist.indexOf(bad) < 0, '不应导出 ' + bad);
  }
});

ok('三方锁死：workbench-core / options回退 / options运行时 与 settings 集合相等', () => {
  assert.ok(setEq(WC.ACCOUNT_SCOPED_KEYS, SK.ACCOUNT_SCOPED_KEYS), 'workbench-core 漂移');
  assert.ok(setEq(bkFallback.ACCOUNT_SCOPED_KEYS, SK.ACCOUNT_SCOPED_KEYS), 'options 回退表漂移');
  assert.ok(setEq(bkRuntime.ACCOUNT_SCOPED_KEYS, SK.ACCOUNT_SCOPED_KEYS), 'options 运行时派生漂移');
  assert.ok(setEq(bkFallback.EXPORT_HISTORY_KEYS, SK.exportHistoryKeys()), '回退导出清单漂移');
  assert.ok(setEq(bkRuntime.EXPORT_HISTORY_KEYS, SK.exportHistoryKeys()), '运行时导出清单漂移');
  assert.ok(setEq(bkFallback.IMPORT_SCOPED_KEYS, SK.ACCOUNT_SCOPED_KEYS), '导入保险库清单不再手抄');
  assert.ok(options.includes('const IMPORT_SCOPED_KEYS = ACCOUNT_SCOPED_KEYS.slice();'));
});

ok('导出顶层带齐 8 键（活跃账号不再丢），不勾历史则不带', () => {
  const res = { xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {} };
  NEW8.forEach((k, i) => { res[k] = { v: i }; });
  const p = bkRuntime.buildExportPayload(res, { includeKey: false, includeHistory: true, includeUi: false });
  NEW8.forEach((k, i) => assert.strictEqual(p.extra[k].v, i, k));
  const q = bkRuntime.buildExportPayload(res, { includeKey: false, includeHistory: false, includeUi: false });
  assert.strictEqual(Object.keys(q.extra).length, 0);
});

ok('导入认新键并归一化（proto 丢弃/长字符串不截断），旧备份无新键兼容不清空', () => {
  const extra = {};
  NEW8.forEach((k) => { extra[k] = { ok: 1, __proto__: { polluted: 1 } }; });
  extra.xam_earn_tpl_v1 = { body: 'x'.repeat(50000) };
  const p = bkRuntime.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, extra }));
  for (const k of NEW8) assert.ok(p.extra[k] !== undefined, '导入缺 ' + k);
  assert.strictEqual(p.extra.xam_earn_tpl_v1.body.length, 50000, '顶层长模板不截断');
  assert.ok(!('polluted' in p.extra.xam_hot_cache_v1), 'proto 不进存储');
  const old = bkRuntime.parseImport(JSON.stringify({ _export: 'xam', extra: { xam_ui_v1: { left: 1 } } }));
  for (const k of NEW8) assert.ok(!(k in old.extra), '旧备份不应凭空产生 ' + k);
  assert.strictEqual(old.extra.xam_ui_v1.left, 1);
});

ok('换仓门控判定：pending/committed/failed/mismatch 阻断，clear 放行', () => {
  for (const st of ['pending', 'committed', 'failed']) {
    assert.strictEqual(SK.swapGateDecision({ state: st, from: 'a', to: 'b' }, 'a', 'b').blocked, true, st);
  }
  assert.strictEqual(SK.swapGateDecision(null, 'alice', 'bob').reason, 'mismatch');
  assert.strictEqual(SK.swapGateDecision(null, '@Alice', 'alice').blocked, false);
  assert.strictEqual(SK.swapGateDecision(null, '', 'bob').blocked, false, '未 adopt 不阻断');
  assert.strictEqual(SK.swapGateDecision({ state: 'weird' }, 'a', 'a').blocked, false);
});

ok('settings 运行时门控：标记未清 whenClear 超时阻断，标记清除后放行等待者', () => {
  let store = { xam_acct_swap_v1: { state: 'failed', from: 'a', to: 'b' } };
  let onChanged = null;
  const timers = [];
  const sandbox = {
    console, Intl,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    document: { addEventListener() {} },
    chrome: {
      runtime: {},
      storage: {
        local: { get: (keys, cb) => cb(Object.assign({}, store)) },
        onChanged: { addListener: (fn) => { onChanged = fn; } }
      }
    }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(settings, sandbox);
  const gate = sandbox.XAM.accountGate;
  assert.ok(gate && sandbox.XAM.storageKeys, 'gate/storageKeys 已挂载');
  let first = null;
  gate.whenClear((clear) => { first = clear; }, 20);
  assert.strictEqual(first, null, 'failed 标记下等待中');
  timers.splice(0).forEach((fn) => fn()); // 触发超时
  assert.strictEqual(first, false, 'failed 标记下超时仍阻断');
  let second = null;
  gate.whenClear((clear) => { second = clear; }, 1000);
  store = {};
  onChanged({ xam_acct_swap_v1: { newValue: undefined } }, 'local');
  assert.strictEqual(second, true, '标记清除后放行等待者');
});

ok('background 换仓事务：pending→原子提交→remove→清标记，失败留 failed 标记并回 blocked', () => {
  assert.ok(bg.includes("state: 'pending'"), 'pending 标记');
  assert.ok(bg.includes("state: 'committed'"), 'committed 标记与数据同写');
  assert.ok(bg.includes("state: 'failed', committed: committed"), 'failed 标记带 committed');
  assert.ok(bg.includes('await recoverSwapMarker(); // 先补完上次残留'), '换仓前先恢复');
  assert.ok(bg.includes("chainWrite(() => recoverSwapMarker(), 'xam_acct_swap_recover')"), 'SW 重启对账');
  assert.ok(bg.includes("{ ok: false, error: r.error, blocked: true }"), '失败回 blocked');
  // committed 恢复只补删不重新 plan
  const rec = bg.slice(bg.indexOf('async function recoverSwapMarker'), bg.indexOf('chrome.runtime.onMessage'));
  assert.ok(rec.includes("m.state === 'committed'") && rec.includes('chrome.storage.local.remove(rm)'));
  assert.ok(!rec.includes('planAccountSwitch'), '恢复不重新 plan');
});

ok('background 账号域读写阻断：归档/互关合并与互关/分身读取查标记', () => {
  assert.ok((bg.match(/await assertSwapClear\(\)/g) || []).length >= 2, 'bk_archive+mutual_set 合并阻断');
  assert.ok(bg.includes("error: 'account swap blocked', blocked: true"), 'mutual_get 阻断');
  assert.ok(bg.includes('[VOICE_KEY, BM_STATE_KEY, SWAP_STATE_KEY]'), '分身样本读取查标记');
});

ok('options/archive 接入门控：导出导入等标记清除，归档刷盘阻断保留脏集重试', () => {
  assert.ok(options.includes('function withSwapGate(fn)'));
  // 第十九轮 C：导出 handler 先 busy 防重复再进门控，形状变更口径不变
  assert.ok(options.includes("$('expBtn').addEventListener('click', () => {") && options.includes('withSwapGate(() => {'), '导出走门控');
  assert.ok(options.includes('withSwapGate(() => applyImport(parsed))'), '导入走门控');
  assert.ok(backup.includes('window.XAM.accountGate'), 'archive 查门控');
  assert.ok(backup.includes('gate.whenClear(res, 3000)'), '归档刷盘等清除');
});


ok('无新文案：阻断提示复用已有三语片段', () => {
  for (const s of ['导入失败：', '保存失败，请重试']) {
    assert.ok((i18n.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length >= 2, s + ' en+ja');
  }
  assert.ok(options.includes("t('操作失败：') + t('保存失败，请重试')"));
});

ok('设置页下载字样残留仅事实性例外（语言包）', () => {
  const html = read('src/options.html');
  const lines = html.split('\n').filter((l) => l.includes('下载'));
  assert.strictEqual(lines.length, 1, 'options.html 残留行数: ' + lines.join(' | '));
  for (const l of lines) {
    assert.ok(l.includes('下载语言包'), l);
  }
  assert.ok(!backup.includes('下载'), 'archive-collect.js 无下载字样');
  for (const f of ['src/options.js', 'src/settings.js']) {
    const ls = read(f).split('\n').filter((l) => l.includes('下载'));
    assert.ok(ls.every((l) => l.includes('浏览器下载目录')), f + ' 残留: ' + ls.join(' | '));
  }
});


console.log('gapfill55: ' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exitCode = 1;
