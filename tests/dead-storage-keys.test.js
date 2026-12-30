/* 存量死键主动清理回归（2026-12-29 删减残留清理）
 * 已删功能存量键（分享海报/粉丝洞察/限流检测/更新提示/帖子追踪）
 * 在 background DEAD_KEYS/DEAD_KEY_PREFIXES 表内，SW 启动
 * 即 sweepDeadKeys 一次清扫；现行键（设置/切号保险库/数据）不在表内。
 * 锁三件事：① 死键全在表内；② 现行键不被前缀误伤；③ 启动清扫调用
 * 与 onInstalled 清扫都在场（同 ID 顶替/手动重载也覆盖）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}
const bg = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');

const DEAD = [
  'xam_share_poster_tpl_v1', 'xam_follower_insights_v1', 'xam_visibility_v1',
  'xam_update_state_v1', 'xam_update_shown_v1', 'xam_upgrade_shown_v1',
  'xam_post_tracking:',
];
for (const k of DEAD) ok(bg.includes("'" + k + "'"), '死键在清扫表 ' + k);

// 现行键不得出现在死键表段（DEAD_KEYS/DEAD_KEY_PREFIXES 定义区）
const tableStart = bg.indexOf('const DEAD_KEYS');
const tableEnd = bg.indexOf('function sweepDeadKeys');
const table = bg.slice(tableStart, tableEnd);
for (const live of ['xam_settings_v1', 'xam_data_v1', 'xam_meta_v1', 'xam_acct_vault_v1', 'xam_bridge_v1', 'xam_rel_v1', 'xam_deep_read_v1:']) {
  ok(!table.includes("'" + live + "'"), '现行键不在死键表 ' + live);
}
// 死前缀不得是现行键前缀
const prefixes = [...table.matchAll(/'(xam_[a-z0-9_:*-]+)'/g)].map((m) => m[1]);
for (const live of ['xam_settings_v1', 'xam_data_v1', 'xam_acct_vault_v1', 'xam_vault_abc', 'xam_account_swap', 'xam_deep_read_v1:stone']) {
  ok(!prefixes.some((p) => p.endsWith(':') && live.indexOf(p) === 0),
    '死前缀不误伤现行键 ' + live);
}

ok(/function sweepDeadKeys\(\)/.test(bg), 'sweepDeadKeys 定义在场');
ok((bg.match(/sweepDeadKeys\(\);/g) || []).length >= 2, '启动清扫 + onInstalled 清扫双调用');

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
