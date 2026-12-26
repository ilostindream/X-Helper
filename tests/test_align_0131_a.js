'use strict';
/* 0.1.31 A 区原为 xbti 对齐锁定；XBTI 模块已完整移除（2026-12-21 Stone 定），
 * 本文件改为移除锁定 + 宿主接线保留项：
 * 1) src/store/xbti/ 整目录已删，manifest 无 xbti content script / WAR
 *    （WAR 现 5 条（第十八轮 B 删 6 条无引用）、document_start ISOLATED 现 33 文件 + document_end 28 文件（第五轮 B））；
 * 2) background 不再 importScripts store/xbti/background.js，仅保留升级时
 *    清 xbti 偏好/悬停帖子流缓存死键；bgHandlers 来源剩 post-tracking 与
 *    payout-feedback 已删（2026-12-22 精简）；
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
ok(manifest.version === '1.9.283', '未升版');
ok(!fs.existsSync(path.join(ROOT, 'src/store/xbti')), 'src/store/xbti 整目录已删除');
const allCs = manifest.content_scripts.flatMap((c) => [...(c.js || []), ...(c.css || [])]);
ok(!allCs.some((p) => p.includes('xbti')), 'manifest 无 xbti content script');
ok(manifest.content_scripts[1].js.length === 33 && manifest.content_scripts[2].run_at === 'document_end' && manifest.content_scripts[2].js.length === 35, 'document_start ISOLATED 现 33 文件 + document_end 31 文件（第五轮 B 面板模块挪 end，第十九轮 A resurface 两件，r23d 作者主页洞察 +1）');
const war = manifest.web_accessible_resources.flatMap((g) => g.resources || []);
ok(war.length === 7, 'WAR 现 7 条（r23d 空态精灵图 +2），实际 ' + war.length);
ok(!war.some((p) => p.includes('xbti')), 'manifest 无 xbti WAR');

/* ---- background ---- */
const bg = read('src/background.js');
ok(!bg.includes('store/xbti/background.js'), 'background 不再 importScripts xbti');
ok(bg.includes("'xam_xbti_prefs_v1:'") && bg.includes("'xam-xbti-public-feed:'"),
  '升级清 xbti 偏好/帖子流缓存死键');
ok(bg.includes('pro/post-tracking/background.js') && !bg.includes('store/payout-feedback/background.js'),
  'bgHandlers 来源剩 post-tracking 一处（payout-feedback 已删）');

/* ---- 宿主接线：保留项 ---- */
const adapter = read('src/store-adapter.js');
for (const s of ['getTimezone', 'resolveTimezone:', 'postingCell:'])
  ok(adapter.includes(s), 'adapter 接线保留 ' + s);
const bench = read('src/benchmarks-ui.js');
ok(bench.includes('fetchTweets: fetchTweets'), 'benchmarks.fetchTweets 保留');

/* ---- 宿主接线：xbti 专属面已移除 ---- */
for (const s of ['saveLabel:', 'fillLabel:', 'STORE_ID', 'proView'])
  ok(!adapter.includes(s), 'adapter 已去掉 ' + s);
ok(bench.includes('function fetchRaw') && bench.includes('fetchCreatorPage: fetchCreatorPage'),
  'benchmarks-ui fetchRaw/fetchCreatorPage 供 r23d 作者主页洞察本地拉帖');
const wb = read('src/workbench.js');
ok(!wb.includes('creatorPage'), 'workbench 已去掉 creatorPage');
const hostApi = wb.slice(wb.indexOf('function panelHostApi()'), wb.indexOf('function ensurePanelAliases()'));
ok(hostApi.length > 0, 'panelHostApi 在位');
for (const k of ['preferences', 'savePreferences', 'creatorPage', 'recent', 'profile',
  'syncPosts', 'detail', 'recommendations', 'generate'])
  ok(!new RegExp('(^|\\s)' + k + ':', 'm').test(hostApi), 'panelHostApi 无 xbti 专属 api ' + k);

console.log('align 0.1.31 A xbti-removed ok', n, 'assertions');
