'use strict';
/* 0.1.29 第九轮 A 区锁定：导入导出并发与警告、pending/取关配额/诊断/
 * 更新状态入导出判断、license 到期主动刷新。行为断言优先。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; }; // vm 切片跨 realm，原型不同

ok(JSON.parse(read('manifest.json')).version === '1.9.283', '未升版');
const opt = read('src/options.js'), bg = read('src/background.js'),
  wb = read('src/workbench.js'), lic = read('src/license-core.js');

// ---- 切片：settings 单一来源 + options 导出纯函数（同 gapfill55 手法）----
function settingsPure() {
  const src = read('src/settings.js');
  const a = src.indexOf('/* gapfill55-pure:start'), b = src.indexOf('/* gapfill55-pure:end');
  const c = { console }; vm.createContext(c);
  vm.runInContext(src.slice(a, b) +
    '\nglobalThis.__x = { ACCOUNT_SCOPED_KEYS, EXPORT_EXTRA_KEYS, EXPORT_UI_KEYS, EXPORT_BASE_KEYS, exportHistoryKeys };', c);
  return c.__x;
}
const SK = settingsPure();
function exportPure() {
  const a = opt.indexOf('/* EXPORT-PURE-START'), b = opt.indexOf('/* EXPORT-PURE-END');
  const c = { URL, JSON, Date, console, t: (s) => s,
    XAM: { storageKeys: Object.assign({}, SK, {
      ACCOUNT_SCOPED_KEYS: SK.ACCOUNT_SCOPED_KEYS.slice(),
      EXPORT_EXTRA_KEYS: SK.EXPORT_EXTRA_KEYS.slice(),
      EXPORT_UI_KEYS: SK.EXPORT_UI_KEYS.slice(),
      EXPORT_BASE_KEYS: SK.EXPORT_BASE_KEYS.slice() }) } };
  vm.createContext(c);
  vm.runInContext(opt.slice(a, b) +
    '\nglobalThis.__x = { EXPORT_LOCAL_KEYS, EXPORT_KEY_CAP, exportKeyList, buildExportPayload, parseImport, normalizeImportQuota };', c);
  return c.__x;
}
const EX = exportPure();

// ---- 3) 四键入/不入导出判断 ----
eq(EX.EXPORT_LOCAL_KEYS, ['xam_unfollow_quota_v1', 'xam_rel_clean_v2', 'xam_earn_purge_v2'], '取关配额+一次性清理标记入导出（第七轮 B）');
const histKeys = EX.exportKeyList(true, true);
ok(histKeys.includes('xam_unfollow_quota_v1'), '配额随历史导出');
ok(!EX.exportKeyList(false, true).includes('xam_unfollow_quota_v1'), '不勾历史不带配额');
for (const bad of ['xam_pending_v1', 'xam_diag_logs_v1', 'xam_update_state_v1',
                   'xam_license_v1', 'xam_bridge_v1', 'xam_acct_swap_v1']) {
  ok(!histKeys.includes(bad), '不入导出: ' + bad);
}
ok(opt.includes('xam_pending_v1 不入') && opt.includes('xam_diag_logs_v1 不入') &&
   opt.includes('xam_update_state_v1 不入'), '三键不入理由已写明');

// ---- 2) 导出超限跳过 + _skipped 清单 ----
const today = new Date().toDateString();
const payload = EX.buildExportPayload({
  xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {},
  xam_unfollow_quota_v1: { date: today, accounts: { stone: 3 } },
  xam_hot_cache_v1: { blob: 'x'.repeat(EX.EXPORT_KEY_CAP + 10) },
  xam_trend_v1: { ok: 1 }
}, { includeKey: false, includeHistory: true, includeUi: false });
eq(payload._skipped, ['xam_hot_cache_v1'], '超限键跳过并列入 _skipped');
ok(payload.extra.xam_hot_cache_v1 === undefined, '超限键不进备份 extra');
eq(payload.extra.xam_unfollow_quota_v1.accounts.stone, 3, '配额正常导出');
eq(payload.extra.xam_trend_v1, { ok: 1 }, '未超限键照常导出');
const payload2 = EX.buildExportPayload({ xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {} },
  { includeKey: false, includeHistory: true, includeUi: false });
ok(payload2._skipped === undefined, '无跳过不写 _skipped');
ok(opt.includes("t('跳过超大键')") && opt.includes('payload._skipped.join'),
  '导出警告用户可见且列清跳过键');
ok(opt.includes("warn.push(t('文件过大'))"), '整包超 20MB 同样警告');

// ---- 3) 配额导入归一 + crafted 三键进不来 ----
const parsed = EX.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, extra: {
  xam_unfollow_quota_v1: { date: today, accounts: { Stone: 4, '__proto__': 9, bad: 'x' } },
  xam_pending_v1: { a: { status: 'running' } },
  xam_diag_logs_v1: [{ event: 'x' }],
  xam_update_state_v1: { ignoredVersion: '9.9.9' },
  xam_license_v1: { key: 'XH1.fake' }
} }));
eq(parsed.extra.xam_unfollow_quota_v1, { date: today, accounts: { stone: 4, bad: 0 } },
  '配额归一：handle 小写、proto 丢弃、非数字计数归 0');
for (const bad of ['xam_pending_v1', 'xam_diag_logs_v1', 'xam_update_state_v1', 'xam_license_v1']) {
  ok(parsed.extra[bad] === undefined, 'crafted 备份带不进: ' + bad);
}
ok(EX.normalizeImportQuota({ date: new Date(Date.now() + 30 * 86400000).toDateString(), accounts: {} }) === null,
  '未来日期配额拒绝（防刷额度）');
ok(EX.normalizeImportQuota({ date: 'not-a-date', accounts: {} }) === null, '脏日期配额拒绝');
eq(EX.normalizeImportQuota({ date: today, count: 7 }), { date: today, accounts: {}, count: 7 },
  '旧版全局计数保留');

// ---- 1) background planImportApply 行为 ----
function bgPure() {
  const a = bg.indexOf('/* IMPORT-APPLY-PURE-START */'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END */');
  assert.ok(a >= 0 && b > a, 'background 纯切片标记');
  const c = { console, Date, JSON }; vm.createContext(c);
  vm.runInContext(bg.slice(a, b) +
    '\nglobalThis.__x = { planImportApply, mergeUnfollowQuotaBg, IMPORT_LOCAL_KEYS_BG };', c);
  return c.__x;
}
const BG = bgPure();
const SCOPED = SK.ACCOUNT_SCOPED_KEYS;
const baseOk = (v) => (typeof v === 'string' && v.startsWith('https://')) ? v : '';

// 白名单：敏感/运行时键一律不进 patch
let patch = BG.planImportApply({}, { patch: { xam_data_v1: { date: '2026-12-20' }, xam_license_v1: { key: 'x' } },
  extra: { xam_pending_v1: {}, xam_diag_logs_v1: [], xam_update_state_v1: {},
           xam_bridge_v1: { token: 't' }, xam_trend_v1: { v: 1 }, xam_active_account_v1: 'not a handle!' },
  ai: {}, backupAccount: '' }, SCOPED, today, baseOk);
eq(Object.keys(patch).sort(), ['xam_ai_cfg_v1', 'xam_data_v1', 'xam_trend_v1'],
  '白名单外键（pending/诊断/更新/license/bridge）不落盘，非法活跃账号丢弃');

// AI 合并：非空覆盖、空不覆盖、非法 base 不覆盖
patch = BG.planImportApply({ xam_ai_cfg_v1: { base: 'https://old.example', model: 'm1', key: 'k1' } },
  { patch: {}, extra: {}, ai: { base: 'http://evil.example', model: '  ', key: ' k2 ' }, backupAccount: '' },
  SCOPED, today, baseOk);
eq(patch.xam_ai_cfg_v1, { base: 'https://old.example', model: 'm1', key: 'k2' },
  'AI 合并语义不变：非法 base/空 model 不覆盖，Key trim 覆盖');

// 跨账号 stash：当前账号顶层数据入 vault，备份账号数据落顶层
patch = BG.planImportApply(
  { xam_active_account_v1: 'alice', xam_trend_v1: { who: 'alice' }, xam_acct_vault_v1: {} },
  { patch: {}, extra: { xam_trend_v1: { who: 'bob' }, xam_active_account_v1: 'bob' },
    ai: {}, backupAccount: 'bob' }, SCOPED, today, baseOk);
eq(patch.xam_acct_vault_v1.alice.xam_trend_v1, { who: 'alice' }, 'round6 stash 当前账号入 vault');
eq(patch.xam_trend_v1, { who: 'bob' }, '备份账号数据落顶层');
eq(patch.xam_active_account_v1, 'bob', '活跃账号切到备份账号');

// 备注墓碑 revive + 合并不清现有
patch = BG.planImportApply(
  { xam_meta_v1: { notes: { carol: { t: 'old', c: '#1d9bf0' } }, notesTomb: { dave: 123 }, heat: { carol: 5 } } },
  { patch: {}, extra: {}, notes: { dave: { t: 'back', c: '#1d9bf0' } },
    metaExtra: { notesTomb: {}, rel: {}, heat: {} }, ai: {}, backupAccount: '' },
  SCOPED, today, baseOk);
ok(patch.xam_meta_v1.notes.carol && patch.xam_meta_v1.notes.dave, '备注合并保留现有+导入');
ok(!patch.xam_meta_v1.notesTomb.dave, '导入备注 revive 墓碑');
eq(patch.xam_meta_v1.heat, { carol: 5 }, 'heat 合并不清现有');

// 配额合并：同日取大、旧备份不刷回、换机采纳今日、未来不覆盖今日
const yesterday = new Date(Date.now() - 86400000).toDateString();
eq(BG.mergeUnfollowQuotaBg({ date: today, accounts: { stone: 8 } },
     { date: today, accounts: { stone: 3, other: 2 } }, today),
   { date: today, accounts: { stone: 8, other: 2 } }, '同日逐账号取最大值');
eq(BG.mergeUnfollowQuotaBg({ date: today, accounts: { stone: 8 } },
     { date: yesterday, accounts: { stone: 0 } }, today),
   { date: today, accounts: { stone: 8 } }, '旧日期备份不能刷回今日额度');
eq(BG.mergeUnfollowQuotaBg({ date: yesterday, accounts: { stone: 9 } },
     { date: today, accounts: { stone: 3 } }, today),
   { date: today, accounts: { stone: 3 } }, '换机迁移采纳备份今日额度');
eq(BG.mergeUnfollowQuotaBg(null, { date: today, accounts: { stone: 3 } }, today),
   { date: today, accounts: { stone: 3 } }, '本地无配额直接采纳');
ok(BG.mergeUnfollowQuotaBg({ date: today, accounts: {} }, { date: 123 }, today) === null,
  '脏配额不合并');

// 换仓标记未清：串行段内阻断
assert.throws(() => BG.planImportApply({ xam_acct_swap_v1: { state: 'failed' } },
  { patch: {}, extra: {}, ai: {} }, SCOPED, today, baseOk), /swap blocked/); n++;

// 串行通道接线
ok(bg.includes("msg.type === 'xam_import_apply' && isOptionsSender(sender)"), '导入通道只认设置页');
ok(bg.includes("chainWrite(async () => {") && bg.includes("'xam_import_apply'"), '导入排进 writeChain');
const applySeg = opt.slice(opt.indexOf('function applyImport'), opt.indexOf('getBytesInUse'));
ok(applySeg.includes("type: 'xam_import_apply'"), 'options 导入改走 background 消息');
ok(!applySeg.includes('chrome.storage.local.set') && !applySeg.includes('chrome.storage.local.get'),
  'options 导入不再直写/直读 storage 合并');
ok(opt.includes('withSwapGate(() => applyImport(parsed))'), '换仓门控保留');
ok(opt.includes('合并导入：备注合并保留') && opt.includes('备份将开启'), '确认披露不变');

// ---- 4) license 到期主动刷新 ----
const LIC = require(path.join(ROOT, 'src/license-core.js'));
ok(LIC.expiryDelayMs(null, 1000) === null, '终身版不排程');
ok(LIC.expiryDelayMs(NaN, 1000) === null, '脏 exp 不排程');
ok(LIC.expiryDelayMs(700, 1000) === 0, '已过期超缓冲立即刷新');
ok(LIC.expiryDelayMs(900, 1000) === 150, '刚过期在缓冲内短延迟刷新');
ok(LIC.expiryDelayMs(10000, 1000) === 9250, 'exp+250ms 缓冲');
ok(LIC.expiryDelayMs(1000 + 365 * 86400000, 1000) === 2147483647, '年付延迟封顶防溢出');
ok(lic.includes('clearExpiryTimer(); // 防重复定时器'), '排程前清旧定时器');
ok(lic.includes('scheduleExpiryTimer();\n    notify();'), '状态变更后排程再通知');
ok(lic.includes("window.addEventListener('pagehide', clearExpiryTimer)"), '页面关闭清理定时器');
ok(lic.includes('scheduleExpiryTimer(); // 封顶分段未真正到期'), '封顶分段续排');
ok(wb.includes("window.addEventListener('xam-license-change'") && wb.includes('paintProBadge();\n      if (wbMemberOpen) render();'),
  'workbench 收到到期事件重绘徽章/会员页');
ok(wb.includes('注册许可已过期，已降级为免费版'), '过期呈现文案与 round6 一致');
ok(opt.includes('LIC().onChange(renderLic)'), 'options 会员状态随事件重绘（既有）');

console.log('align-0129-round9a: ' + n + ' passed, 0 failed');
