'use strict';
/* gapfill24：盲区审计回归——mutual 边界 / earnings-tz DST / 资料库作者与手写草稿 / 流速进位 / 账号键完整性 */
const fs = require('fs'); const path = require('path');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('FAIL', n); } }
global.window = global;
require('../src/text-core.js');
const T = global.XAM.Text;
const W = require('../src/workbench-core.js');
const M = require('../src/mutual-core.js');
const TZ = require('../src/earnings-tz.js');
const DAY = 86400000;

// 资料库：作者保留且可搜；手写草稿不净化
let r = W.libraryAdd(null, 'topic', { text: 'hello', authorHandle: '@alice' }, 1000);
ok(W.librarySearch(r.lib, 'topic', 'alice').length === 1, '按作者搜得到');
ok(W.normalizeLibrary(r.lib).topic[0].authorHandle === 'alice', '归一保留作者');
r = W.libraryAdd(null, 'draft', { text: '我的草稿\nrisk: none' }, 1000);
ok(r.entry.text === '我的草稿\nrisk: none', '手写草稿尾行不剥');
ok(W.normalizeLibrary(r.lib).draft[0].text === '我的草稿\nrisk: none', '草稿重载不剥');

// 流速进位
ok(T.velocity(99949) === '99.9k/h' && T.velocity(999500) === '999k/h' && T.velocity(1000000) === '1M/h', 'velocity 进位（对齐 上游 formatVelocity：k 档到 1000k、满 1M 才进 M）');
ok(W.capsuleText(999499).text === '999k/h' && W.capsuleText(999500).text === '999k/h' && W.capsuleText(1000000).text === '1M/h', '胶囊截断不进位（商店版 radar formatVelocity）');
ok(T.count(9999, 'en') === '9,999' && T.count(10000, 'en') === '10.0K' && T.count(NaN, 'en') === '—', 'count 边界');

// earnings-tz DST 与非法日期
ok(TZ.dayStartMs('2026-03-08', 'America/New_York') === Date.UTC(2026, 2, 8, 5), 'DST 春跳日始');
ok(TZ.dayStartMs('2026-03-09', 'America/New_York') - TZ.dayStartMs('2026-03-08', 'America/New_York') === 23 * 3600000, 'DST 春跳 23 小时日');
ok(TZ.dayStartMs('2026-11-02', 'America/New_York') - TZ.dayStartMs('2026-11-01', 'America/New_York') === 25 * 3600000, 'DST 秋回 25 小时日');
ok(Number.isNaN(TZ.dayStartMs('2026-13-40', 'UTC')) && Number.isNaN(TZ.dayStartMs('2026-02-30', 'UTC')), '非法日历日 NaN');
ok(TZ.isValidTimezone('auto') === false && TZ.isValidTimezone('Mars/Olympus') === false && TZ.isValidTimezone(42) === false && TZ.isValidTimezone('Asia/Shanghai') === true, '时区校验');
ok(TZ.dayKey(Date.UTC(2026, 0, 1, 16, 30), 'Asia/Shanghai') === '2026-01-02', '上海跨日键');

// mutual 边界
const now = Date.UTC(2026, 5, 15);
let c = M.classify([{ id: 1, followedBy: null }, { id: 2, followedBy: false }, { id: 3, followedBy: true }], [{ id: '2' }, { id: 4 }], { 2: 1, 3: 1 }, { 2: 1, 4: 1 });
ok(c.mutual.length === 1 && c.notback.length === 1, 'followedBy null 不猜分类');
ok(c.ever.length === 1 && c.ever[0].id === '2', 'ever 只算已取关');
ok(c.star.length === 2, 'star 两侧去重+粉丝侧入列');
ok(c.idont.length === 1 && c.idont[0].id === '4', 'idont 粉丝侧独有');
ok(M.accountState({ interstitial: 'fake_account', followingCount: 0 }) === 'restricted', '受限优先于清零');
ok(M.accountState({ followingCount: undefined }) === 'real' && M.accountState(null) === 'unknown', 'accountState 兜底');
const lst = [{ firstSeen: now - 7 * DAY }, { firstSeen: now - 7 * DAY - 1 }, { firstSeen: 0, detectedAt: now }, {}];
ok(M.filterPeriod(lst, 7, now).length === 2, 'filterPeriod 等号保留/兜底/无时间过滤');
ok(M.filterPeriod(lst, 0, now).length === 4 && M.filterPeriod(lst, NaN, now).length === 4, 'filterPeriod 全量');
let ctx = M.verifyCtx({ ff5000: true }, now);
ok(ctx.cap === 1000, 'ff5000 实际 cap 1000');
ok(M.verifyMatch({ followers: 999 }, ctx) === true && M.verifyMatch({ followers: 1000 }, ctx) === false && M.verifyMatch({}, ctx) === false, '粉丝上限等号/未知排除');
ctx = M.verifyCtx({ reply10: true }, now);
ok(M.verifyMatch({ replyN: 10 }, ctx) === false && M.verifyMatch({ replyN: 11 }, ctx) === true, 'reply10 等号');
ctx = M.verifyCtx({ acc1y: true, acc3y: true }, now);
ok(ctx.accCut === Date.UTC(2023, 5, 15), 'acc1y+acc3y 取 3 年');
const pg = M.paginate(Array.from({ length: 250 }, (_, i) => i), 99, 100);
ok(pg.page === 2 && pg.rows.length === 50 && pg.total === 3, 'paginate 钳末页');
ok(M.paginate([], 0, 0).total === 1, 'paginate 空列表');

// 账号键完整性（S2-02 扩守卫）：递归扫 src 子目录、任意引号、动态族、
// 无后缀键常量；此前只扫顶层单引号 _v[12]，xam_visibility_v1 由此漏登记。
// 死键不在 GLOBAL_OK 冒充活键，改从 background DEAD_KEYS 解析豁免；
// GLOBAL_OK 删 bk 死键与重复的 celebrate（本就在 scoped 表）。
const scoped = new Set(W.ACCOUNT_SCOPED_KEYS);
const GLOBAL_OK = new Set(['xam_settings_v1', 'xam_ai_cfg_v1', 'xam_license_v1', 'xam_data_v1', 'xam_meta_v1', 'xam_bridge_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_ui_v1', 'xam_workbench_pos_v1', 'xam_hot_peek_pos_v1', 'xam_onboard_v1', 'xam_autosync_v1', 'xam_tr_cache_v2', 'xam_xrank_cache_v1', 'xam_xrank_ui_v1', 'xam_mut_autodeep_v1', 'xam_unfollow_quota_v1', 'xam_posts_v1', 'xam_as_lock_v1', 'xam_claim_v1', 'xam_rel_clean_v2', 'xam_earn_purge_v2', 'xam_pending_v1', 'xam_acct_swap_v1', 'xam_diag_logs_v1', 'xam_update_state_v1', 'xam_opened_tabs_v1', 'xam_acct_copilot_v1', 'xam_upgrade_shown_v1', 'xam_update_shown_v1', 'xam_first_run_v1', 'xam_visibility_v1', 'xam_glance_v1', // D042 动态速览标记全局键
  // 无后缀/驼峰/信号键
  'xam_fl_hist', 'xam_fl_dom', 'xam_popup_tab', 'xamAuthorNotes', 'xamAuthorAboutCache', 'xam_xrank_bust', 'xam:audit',
  // 动态键族
  'xam_deep_read_v1:*', 'xam_deep_read_v1:', 'xam_spirit_pause_v1:*', 'xam_post_tracking:*', 'xam:resurface:*', 'xam:card-tab:*', 'xam:card-tab', 'xam_mut_qid_188_*',
  // 页面 localStorage 键
  'xam_about_qid', 'xam:debug', 'xam_mut_qid_188_UserByScreenName', 'xam_mut_qid_UserByScreenName',
  // S2-05/06/08 接口编号成功缓存（页面 localStorage，404 淘汰）
  'xam_bk_qid_*', 'xam_bk_qid_', 'xam_grok_jwt_qid', 'xam_mut_qid_*', 'xam_mut_qid_', 'xam_mut_qid_188_']);
const bgSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'background.js'), 'utf8');
const deadKeys = new Set([...bgSrc.match(/DEAD_KEYS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
for (const m of bgSrc.match(/DEAD_KEY_PREFIXES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)) deadKeys.add(m[1] + '*');
function srcFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...srcFiles(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const keys = new Set();
for (const f of srcFiles(path.join(__dirname, '..', 'src'))) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/['"`](xam_[a-z0-9_]+_v\d+)['"`]/g)) keys.add(m[1]);
  for (const m of s.matchAll(/['"`](xamAuthor[A-Za-z]+|__XAM_HOT_RES__)['"`]/g)) keys.add(m[1]);
  for (const m of s.matchAll(/['"`](xam[:_][a-z0-9_:\-]*[:_])['"`]\s*\+/g)) keys.add(m[1] + '*');
  for (const m of s.matchAll(/['"`](xam[:_][a-z0-9_:\-]*:)['"`]/g)) keys.add(m[1] + '*');
  for (const m of s.matchAll(/(?:KEY|_KEY|STORE|PREFIX|marker)\s*=\s*['"`](xam[:_A-Za-z][A-Za-z0-9_:\-]*)['"`]/g)) keys.add(m[1]);
  for (const m of s.matchAll(/storage\.(?:local|session)\.set\(\{\s*['"]?(xam[:_][a-z0-9_:\-]*)['"]?\s*:/g)) keys.add(m[1]);
  for (const m of s.matchAll(/localStorage\.(?:get|set|remove)Item\(['"`](xam[:_][A-Za-z0-9_:\-]*)['"`]/g)) keys.add(m[1]);
  for (const m of s.matchAll(/['"`](annualPeekDismiss:|xam-xbti-public-feed:)['"`]/g)) keys.add(m[1] + '*');
}
const unlisted = [...keys].filter((k) => !scoped.has(k) && !GLOBAL_OK.has(k) && !deadKeys.has(k) && !deadKeys.has(k.replace(/\*$/, '')));
ok(unlisted.length === 0, '账号键完整性未登记: ' + unlisted.join(','));
ok(!GLOBAL_OK.has('xam_bk_history_v1') && !GLOBAL_OK.has('xam_celebrate_v1'), 'S2-02 GLOBAL_OK 无死键/重复');

console.log(`gapfill24: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
