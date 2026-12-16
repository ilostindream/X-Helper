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
  bg = read('src/background.js'), backup = read('src/backup.js'), i18n = read('src/i18n-core.js');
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

ok('单一来源：settings 账号域 31 键，导出历史=额外8+账号域31，含补齐的 8 键', () => {
  assert.strictEqual(SK.ACCOUNT_SCOPED_KEYS.length, 39); // +7 C批 Pro/聚光灯/海报键 +1 蓝V洞察缓存键
  assert.strictEqual(new Set(SK.ACCOUNT_SCOPED_KEYS).size, 39, '无重复');
  const hist = SK.exportHistoryKeys();
  assert.strictEqual(hist.length, 47);
  for (const k of NEW8) assert.ok(hist.indexOf(k) >= 0, '导出缺 ' + k);
  for (const bad of ['xam_license_v1', 'xam_bridge_v1', 'xam_ai_cfg_v1', 'xam_settings_v1', 'xam_acct_swap_v1']) {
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

ok('options/backup 接入门控：导出导入等标记清除，归档刷盘阻断保留脏集重试', () => {
  assert.ok(options.includes('function withSwapGate(fn)'));
  assert.ok(options.includes("$('expBtn').addEventListener('click', () => withSwapGate("), '导出走门控');
  assert.ok(options.includes('withSwapGate(() => applyImport(parsed))'), '导入走门控');
  assert.ok(backup.includes('window.XAM.accountGate'), 'backup 查门控');
  assert.ok(backup.includes('gate.whenClear(res, 3000)'), '归档刷盘等清除');
});

ok('批量备份悬浮窗开关：初值回填即应用显隐（关藏球+面板，开补建 UI）', () => {
  assert.ok(backup.includes('function applyBkSettingsUi()'), '统一显隐入口');
  assert.ok(backup.includes('window.XAM.settings.getSettings((s) => { S = s; applyBkSettingsUi(); });'),
    'getSettings 初值回填后应用（此前只回填 S，关了仍显示）');
  const fn = backup.slice(backup.indexOf('function applyBkSettingsUi'), backup.indexOf('if (window.XAM && window.XAM.settings)'));
  assert.ok(fn.includes("if (fab) fab.style.display = 'none';"), '关：藏悬浮球');
  assert.ok(fn.includes("if (panel) panel.style.display = 'none';"), '关：藏面板');
  assert.ok(fn.includes('if (!fab && document.body) buildUI();'), '开：未建 UI 时补建');
  assert.ok(backup.includes('window.XAM.settings.onSettings((s) => {\n      S = s;\n      applyBkSettingsUi();'),
    '热更新同走统一入口');
});

ok('无新文案：阻断提示复用已有三语片段', () => {
  for (const s of ['导入失败：', '保存失败，请重试']) {
    assert.ok((i18n.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length >= 2, s + ' en+ja');
  }
  assert.ok(options.includes("t('导入失败：') + t('保存失败，请重试')"));
});

ok('设置页下载→备份口径：残留仅事实性例外（浏览器下载目录/语言包/多文件提示）', () => {
  const html = read('src/options.html');
  const lines = html.split('\n').filter((l) => l.includes('下载'));
  assert.strictEqual(lines.length, 3, 'options.html 残留行数: ' + lines.join(' | '));
  for (const l of lines) {
    assert.ok(l.includes('浏览器下载目录') || l.includes('下载语言包') || l.includes('多文件下载'), l);
  }
  assert.ok(!backup.includes('下载'), 'backup.js 无下载字样');
  for (const f of ['src/options.js', 'src/settings.js']) {
    const ls = read(f).split('\n').filter((l) => l.includes('下载'));
    assert.ok(ls.every((l) => l.includes('浏览器下载目录')), f + ' 残留: ' + ls.join(' | '));
  }
  for (const s of ['备份勾选项', '备份行为', '备份历史', '并发备份数', '备份间隔（毫秒）', '视频同时备份缩略图', '跳过历史已备份']) {
    assert.ok(html.includes(s), '设置页新名缺 ' + s);
  }
  assert.ok(backup.includes('开始搜索并备份'), '面板按钮文案');
  assert.ok(backup.includes("t('备份这条推文的媒体（原图/视频）')"), '单推按钮悬浮提示');
  assert.ok(backup.includes("t('X 媒体批量备份')"), '悬浮球提示');
});

ok('改名三语同步：新键 en+ja 齐全，旧键仅保留给其他功能（语言包等）', () => {
  for (const k of ['备份勾选项', '备份行为', '备份历史', '备份中', '备份时间', '备份这条推文的媒体']) {
    const n = (i18n.match(new RegExp('"' + k + '":', 'g')) || []).length;
    assert.ok(n >= 2, k + ' en+ja 键数 ' + n);
  }
  assert.ok(i18n.includes('"备份勾选项": "Back up selected"'));
  assert.ok(i18n.includes('"备份历史": "バックアップ履歴"'));
  assert.ok(!i18n.includes('"下载勾选项":'), '旧键已改名');
  assert.ok(i18n.includes('"下载中":') && i18n.includes('"下载时间":'), '语言包等其他功能旧键保留');
  const audit = read('tests/test_rename_audit.js');
  assert.ok(audit.includes('SETTINGS_OLD') && audit.includes("'下载勾选项'") && audit.includes("'下载历史'"),
    '改名审计旧名清单已同步');
});

console.log('gapfill55: ' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exitCode = 1;
