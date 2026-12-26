'use strict';
/* 0.1.31 round2 A 区原为 xbti 状态机深挖锁定；XBTI 已完整移除
 * （2026-12-21 Stone 定），xbti 本体双跑与专属宿主接线断言删除，
 * 保留仍在的宿主面并改成移除后实情：
 * 1) inject bmFetchUserTweets 只剩 reqId/handle 两参、count 40，
 *    creator-page 分页分支已去，flightKey 即 low 本体，profile
 *    比对键与 in-flight 键同为 handle 本体；profile 带 bio/website；
 * 2) 作者档案桥保留在 content authorCardHost（authorProfile:
 *    getAuthorProfile），workbench panelHostApi 不再有 xbti 专属
 *    profile/recent/creatorPage，current 仍回宿主账号 userId；
 * 3) benchmarks-ui 去掉 fetchRaw/creatorPage，fetchTweets 回
 *    rateRemaining/rateReset 限流字段保留；
 * 4) panelTools paint 回到只在 tab=me showing 时（xbti 任意 tab
 *    paint 的 offerSetup 放行已去），收起 hide 保留。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---- 1) inject 抓取（creator-page 分页已移除） ---- */
const inject = read('src/inject.js');
ok(inject.includes('async function bmFetchUserTweets(reqId, handle)'), 'bmFetchUserTweets 只剩 reqId/handle 两参');
ok(inject.includes('bmFetchUserTweets(d.reqId, d.handle)'), 'fetch 消息只传 reqId/handle');
ok(inject.includes('count: 40'), 'UserTweets count 40');
ok(!inject.includes('opts.pageSize === 60') && !inject.includes('paging'), 'creator-page 分页分支已移除');
ok(inject.includes('const low = h.toLowerCase();'), 'low 只含 handle 本体');
ok(inject.includes('const flightKey = low;'), 'in-flight 键即 handle 本体');
ok(inject.includes('bmInFlight[flightKey]') && inject.includes('delete bmInFlight[flightKey]'),
  'in-flight 存取走 flightKey');
ok(inject.includes("String(j.screen_name || '').toLowerCase() === low"), 'users/show 与 low 比较');
ok(inject.includes('String(res0.handle).toLowerCase() === low'), 'UserByScreenName 与 low 比较');
/* profile bio/website（对标抓取仍消费） */
ok(inject.includes("bio: capG(String(j.description || ''), 1200)"), 'users/show profile 带 bio');
ok(inject.includes('extractAuthorRecordFromNode(res0.raw)'), 'GraphQL profile 展开作者记录（bio/website）');

/* ---- 2) 作者档案桥 + panelHostApi ---- */
const content = read('src/content.js');
ok(content.includes('authorProfile: getAuthorProfile'), 'content authorCardHost 桥 authorProfile');
const wb = read('src/workbench.js');
const hostApi = wb.slice(wb.indexOf('function panelHostApi()'), wb.indexOf('function ensurePanelAliases()'));
ok(hostApi.length > 0, 'panelHostApi 在位');
for (const k of ['profile', 'recent', 'creatorPage', 'preferences', 'savePreferences'])
  ok(!new RegExp('(^|\\s)' + k + ':', 'm').test(hostApi), 'panelHostApi 无 xbti 专属 api ' + k);
ok(wb.includes("acct.userId = (account && account.userId) || acct.userId || '';"),
  'current 仍回宿主账号 userId');

/* ---- 3) benchmarks fetchTweets（fetchRaw/creatorPage 已移除） ---- */
const bench = read('src/benchmarks-ui.js');
ok(bench.includes('function fetchRaw') && bench.includes('fetchCreatorPage: fetchCreatorPage'), 'benchmarks-ui fetchRaw/fetchCreatorPage 供 r23d 作者主页洞察');
ok(bench.includes('fetchTweets: fetchTweets'), 'benchmarks.fetchTweets 保留');
ok(bench.includes('rateRemaining: res.rateRemaining, rateReset: res.rateReset'),
  'fetchTweets 回限流字段供记闸');

/* ---- 4) panelTools paint 时机 ---- */
ok(wb.includes("const showing = tab === 'me' && !wbSetOpen && !wbMemberOpen && !collapsed;"),
  'panelTools 只在 tab=me showing 时 paint');
ok(wb.includes('if (showing && tool.paint) tool.paint();'), 'showing paint');
ok(wb.includes('else if (collapsed && tool.hide) tool.hide();'), '收起 hide 保观察器（旧锁串保留）');
ok(!wb.includes('offerSetup'), 'xbti offerSetup 任意 tab 放行已移除');
ok(!read('src/pro/post-tracking/panel.js').includes('offerSetup'), 'post-tracking 无 offerSetup');

console.log('align 0.1.31 round2 a xbti-removed ok', n, 'assertions');
