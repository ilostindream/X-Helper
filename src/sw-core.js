/* X助手 · SW 小核心（0.1.30 第十一轮 A 区：SW 闭包瘦身）
 * 背景：background.js 此前 importScripts 整份 settings.js(62.9KB)+
 * workbench-core.js(249.4KB)，SW 实际只用 storageKeys 一表与换仓
 * planAccountSwitch/ACCOUNT_SCOPED_KEYS 两件，每次冷唤醒白解析约 310KB。
 * 本文件逐字搬运这两件（settings.js gapfill55-pure 块 + workbench-core.js
 * 多账号隔离段，含 clean/normHandle 依赖），SW 改载本文件；前台仍载原文件，
 * 两处口径由 tests/test_align_0130_round11a.js 双跑锁死（集合相等+
 * planAccountSwitch 同 fixture 输出逐值相等+storageKeys 逐字段相等），
 * 漂移即测试失败。注：经典 SW 的 importScripts 只能在初始求值期调用，
 * handler 内懒加载会抛错，故不做按需 import，只缩小入口闭包。 */
(function (root) {
  'use strict';
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); // 逐字同 workbench-core.js clean
const ACCOUNT_SCOPED_KEYS = [
  'xam_earnings_v1', 'xam_earnings_sync_v1', 'xam_earnings_backfill_v1',
  'xam_post_archive_v1', 'xam_post_snaps_v1', 'xam_account_profile_v1',
  'xam_benchmarks_v1', 'xam_workbench_bm_v1', 'xam_voice_v1', 'xam_voice_looks_v1',
  'xam_studio_v1', 'xam_ask_history_v1', 'xam_my_formula_v1', 'xam_follower_insights_v1',
  'xam_reply_review_v1', 'xam_metric_alert_v1', 'xam_hot_peek_v1',
  'xam_onboard_style_v1', 'xam_mutual_v1', 'xam_mutual_run_v1',
  'xam_earnings_content_v1', 'xam_earn_tpl_v1', 'xam_earn_auto_v1',
  'xam_hot_cache_v1', 'xam_hot_tpl_v1', '__XAM_HOT_RES__',
  'xam_bk_folders', 'xam_ai_sprite_state_v1', 'xam_rel_v1', 'xam_bm_rate_gate_v1', 'xam_trend_v1', 'xam_celebrate_v1',
  'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1',
  'xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1', 'xam_onboard_started_v1', 'xam_share_poster_tpl_v1', 'xam_exposure_advice_v1'
];
// 导出历史里非账号域的部分（全局历史/保险库/活跃账号标记），与账号域拼成完整导出清单
const EXPORT_EXTRA_KEYS = ['xam_fl_hist', 'xam_fl_dom',     'xam_posts_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_onboard_v1', 'xamAuthorNotes', 'xam_acct_copilot_v1']; // 第七轮 B：作者备注随历史备份（同 settings.js）
const EXPORT_UI_KEYS = ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1', 'xam_mut_autodeep_v1', 'xam_workbench_pos_v1']; // round6 面板位置随 UI 偏好导出
const EXPORT_BASE_KEYS = ['xam_data_v1', 'xam_settings_v1', 'xam_ai_cfg_v1', 'xam_meta_v1'];
// round10 配额键单一来源：取关配额随历史导出（判断见 options round9 注），
// options 导出/导入与 background 导入白名单/合并共用本表，不再三处单列。
const UNFOLLOW_QUOTA_KEY = 'xam_unfollow_quota_v1';
// 第七轮 B：一次性清理标记随备份旅行（同 settings.js）
const EXPORT_LOCAL_KEYS = [UNFOLLOW_QUOTA_KEY, 'xam_rel_clean_v2', 'xam_earn_purge_v2'];
// 第七轮 B：深度解读历史动态键族前缀（同 settings.js）
const DEEP_READ_PREFIX = 'xam_deep_read_v1:';
const SWAP_STATE_KEY = 'xam_acct_swap_v1'; // 换仓事务标记：pending/committed/failed，见 background
const normAcctHandle = (h) => { const s = (typeof h === 'string' ? h : '').trim().replace(/^@+/, '').toLowerCase(); return /^[a-z0-9_]{1,15}$/.test(s) ? s : ''; }; // 第三十轮 E：照原版 benchmarks.normalizeHandle 整串校验——此前 elon@musk 洗成 elonmusk，换仓门控把不同账号判成同一人放行；第三十九轮 E：只认字符串，123/['elon'] 不 String() 洗成假账号（同 options impHandle 第三十三轮口径）
const SERVER_STATE_KEYS = ['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1']; // round3：服务端状态不随备份旅行（同 settings.js）
function exportHistoryKeys() {
  return EXPORT_EXTRA_KEYS.concat(ACCOUNT_SCOPED_KEYS.filter((k) => EXPORT_EXTRA_KEYS.indexOf(k) < 0 && SERVER_STATE_KEYS.indexOf(k) < 0));
}
// 换仓门控判定：标记未清（进行中/已提交未删完/失败）或活跃账号与页面账号不一致时，
// 账号域键一律视为不可读/不可写，防新身份读到旧账号数据串号。
function swapGateDecision(marker, active, detected) {
  const m = marker && typeof marker === 'object' ? marker : null;
  if (m && (m.state === 'pending' || m.state === 'committed' || m.state === 'failed')) {
    return { blocked: true, reason: m.state, from: normAcctHandle(m.from), to: normAcctHandle(m.to) };
  }
  const a = normAcctHandle(active), d = normAcctHandle(detected);
  if (a && d && a !== d) return { blocked: true, reason: 'mismatch', from: a, to: d };
  return { blocked: false, reason: 'clear', from: a, to: d };
}

// 多账号隔离：账号相关键清单（全局共享的设置/许可/AI配置/热点池不在内）。
// 换仓方案：切号时把旧账号这批键整体存入保险库、恢复新账号的（或清空），
// 各模块仍读写原键名，不改调用方。旧数据首次识别账号时直接归属该账号。
const SWAP_ACCOUNT_SCOPED_KEYS = [
  'xam_earnings_v1', 'xam_earnings_sync_v1', 'xam_earnings_backfill_v1',
  'xam_post_archive_v1', 'xam_post_snaps_v1', 'xam_account_profile_v1',
  'xam_benchmarks_v1', 'xam_workbench_bm_v1', 'xam_voice_v1', 'xam_voice_looks_v1',
  'xam_studio_v1', 'xam_ask_history_v1', 'xam_exposure_advice_v1', 'xam_my_formula_v1', 'xam_follower_insights_v1',
  'xam_reply_review_v1', 'xam_metric_alert_v1', 'xam_hot_peek_v1',
  'xam_onboard_style_v1', 'xam_mutual_v1', 'xam_mutual_run_v1',
  'xam_earnings_content_v1', 'xam_earn_tpl_v1', 'xam_earn_auto_v1',
  'xam_hot_cache_v1', 'xam_hot_tpl_v1', '__XAM_HOT_RES__',
  'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1',
  'xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1', 'xam_onboard_started_v1', 'xam_share_poster_tpl_v1',
  'xam_bk_folders', 'xam_ai_sprite_state_v1', 'xam_rel_v1', 'xam_bm_rate_gate_v1', 'xam_trend_v1', 'xam_celebrate_v1'
];
function normHandle(h) { return typeof h === 'string' ? clean(h).replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '') : ''; }
// active=上次记录的账号, detected=当前页面账号, values=当前这批键的值, vault=保险库对象
function planAccountSwitch(active, detected, values, vault) {
  const cur = normHandle(active), next = normHandle(detected);
  const v0 = vault && typeof vault === 'object' && !Array.isArray(vault) ? vault : {}; const v = (cur && next && cur !== next) ? Object.assign(Object.create(null), v0) : v0; // 换仓才复制（null 原型防 __proto__ 账号丢数据），同账号原样返回
  if (!next) return { action: 'none', set: {}, remove: [], vault: v, active: cur };
  if (!cur) return { action: 'adopt', set: {}, remove: [], vault: v, active: next };
  if (cur === next) return { action: 'none', set: {}, remove: [], vault: v, active: cur };
  const stash = {};
  for (const k of SWAP_ACCOUNT_SCOPED_KEYS) if (values && values[k] !== undefined) stash[k] = values[k];
  v[cur] = stash;
  const restore = v[next] && typeof v[next] === 'object' ? v[next] : {};
  const set = {}, remove = [];
  for (const k of SWAP_ACCOUNT_SCOPED_KEYS) {
    if (restore[k] !== undefined) set[k] = restore[k]; else remove.push(k);
  }
  delete v[next]; const vk = Object.keys(v); while (vk.length > 5) delete v[vk.shift()]; // 保险库最多留 5 个账号，防无上限双份占用
  return { action: 'swap', set, remove, vault: v, active: next };
}
  root.XAM = root.XAM || {};
  root.XAM.storageKeys = {
    ACCOUNT_SCOPED_KEYS: ACCOUNT_SCOPED_KEYS.slice(),
    EXPORT_EXTRA_KEYS: EXPORT_EXTRA_KEYS.slice(),
    EXPORT_UI_KEYS: EXPORT_UI_KEYS.slice(),
    EXPORT_BASE_KEYS: EXPORT_BASE_KEYS.slice(),
    EXPORT_LOCAL_KEYS: EXPORT_LOCAL_KEYS.slice(),
    DEEP_READ_PREFIX: DEEP_READ_PREFIX,
    SERVER_STATE_KEYS: SERVER_STATE_KEYS.slice(),
    UNFOLLOW_QUOTA_KEY: UNFOLLOW_QUOTA_KEY,
    SWAP_STATE_KEY: SWAP_STATE_KEY,
    exportHistoryKeys: exportHistoryKeys,
    swapGateDecision: swapGateDecision,
    normAcctHandle: normAcctHandle
  };
  root.XAM.AccountSwitch = {
    ACCOUNT_SCOPED_KEYS: SWAP_ACCOUNT_SCOPED_KEYS.slice(),
    normHandle: normHandle,
    planAccountSwitch: planAccountSwitch
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { storageKeys: root.XAM.storageKeys, AccountSwitch: root.XAM.AccountSwitch };
  }
})(typeof window !== 'undefined' ? window : globalThis);
