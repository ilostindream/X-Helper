'use strict';
/* 0.1.31 A 区原为 xbti 对齐锁定；XBTI 模块已完整移除（2026-12-21 Stone 定），
 * 本文件改为移除锁定 + 宿主接线保留项：
 * 1) src/store/xbti/ 整目录已删，manifest 无 xbti content script / WAR
 *    （WAR 现 20 条、document_start ISOLATED 现 65 文件）；
 * 2) background 不再 importScripts store/xbti/background.js，仅保留升级时
 *    清 xbti 偏好/悬停帖子流缓存死键；bgHandlers 来源剩 post-tracking 与
 *    payout-feedback 两处；
 * 3) workbench 宿主去掉 xbti 专属 api（preferences/savePreferences/
 *    creatorPage/recent/profile/avatar/syncPosts/detail/recommendations/
 *    generate），benchmarks-ui 去掉 fetchRaw/creatorPage，
 *    store-adapter 去掉 view.STORE_ID/proView/share.saveLabel/fillLabel；
 * 4) 非 xbti 宿主接线保留：adapter tz resolveTimezone/postingCell/
 *    getTimezone、benchmarks.fetchTweets、版本不升。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---- manifest / 目录移除实情 ---- */
const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === '1.9.281', '未升版');
ok(!fs.existsSync(path.join(ROOT, 'src/store/xbti')), 'src/store/xbti 整目录已删除');
const allCs = manifest.content_scripts.flatMap((c) => [...(c.js || []), ...(c.css || [])]);
ok(!allCs.some((p) => p.includes('xbti')), 'manifest 无 xbti content script');
ok(manifest.content_scripts[1].js.length === 65, 'document_start ISOLATED 现 65 文件');
const war = manifest.web_accessible_resources.flatMap((g) => g.resources || []);
ok(war.length === 20, 'WAR 现 20 条，实际 ' + war.length);
ok(!war.some((p) => p.includes('xbti')), 'manifest 无 xbti WAR');

/* ---- background ---- */
const bg = read('src/background.js');
ok(!bg.includes('store/xbti/background.js'), 'background 不再 importScripts xbti');
ok(bg.includes("const DEAD_KEY_PREFIXES = ['xam_xbti_prefs_v1:', 'xam-xbti-public-feed:'];"),
  '升级清 xbti 偏好/帖子流缓存死键');
ok(bg.includes('pro/post-tracking/background.js') && bg.includes('store/payout-feedback/background.js'),
  'bgHandlers 来源剩 post-tracking/payout-feedback 两处');

/* ---- 宿主接线：保留项 ---- */
const adapter = read('src/store-adapter.js');
for (const s of ['getTimezone', 'resolveTimezone:', 'postingCell:'])
  ok(adapter.includes(s), 'adapter 接线保留 ' + s);
const bench = read('src/benchmarks-ui.js');
ok(bench.includes('fetchTweets: fetchTweets'), 'benchmarks.fetchTweets 保留');

/* ---- 宿主接线：xbti 专属面已移除 ---- */
for (const s of ['saveLabel:', 'fillLabel:', 'STORE_ID', 'proView'])
  ok(!adapter.includes(s), 'adapter 已去掉 ' + s);
ok(!bench.includes('fetchRaw') && !bench.includes('creatorPage'),
  'benchmarks-ui 已去掉 fetchRaw/creatorPage');
const wb = read('src/workbench.js');
ok(!wb.includes('creatorPage'), 'workbench 已去掉 creatorPage');
const hostApi = wb.slice(wb.indexOf('function panelHostApi()'), wb.indexOf('function ensurePanelAliases()'));
ok(hostApi.length > 0, 'panelHostApi 在位');
for (const k of ['preferences', 'savePreferences', 'creatorPage', 'recent', 'profile',
  'avatar', 'syncPosts', 'detail', 'recommendations', 'generate'])
  ok(!new RegExp('(^|\\s)' + k + ':', 'm').test(hostApi), 'panelHostApi 无 xbti 专属 api ' + k);

console.log('align 0.1.31 A xbti-removed ok', n, 'assertions');
