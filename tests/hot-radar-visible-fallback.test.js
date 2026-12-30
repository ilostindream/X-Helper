/* 热点刷不出修复：对照商店版 radar 链补三条兜底 + 首刷/池时间口径。
 * 原版出处：main.js checkRadarAutoSync/finishRadarSync/visibleHomeTweets/readHome、
 * radar.js mergeRadar/currentItems/collectHomeTweets、net-tap.js buildGqlRequestUrl。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const wb = read('src/workbench.js');
const inject = read('src/inject.js');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const now = 1800000000000;
const row = (over) => Object.assign({
  id: '1', authorHandle: 'alice', text: 'hello', views: 600, createdAt: now - 3600000,
}, over || {});

ok('hasCurrentHotItems 按 mergeRadar 门槛（500/24h/非本人）', () => {
  assert.strictEqual(C.hasCurrentHotItems([row()], now, 'me'), true);
  assert.strictEqual(C.hasCurrentHotItems([row({ views: 499 })], now, 'me'), false, '低浏览被动帖不冒充热点');
  assert.strictEqual(C.hasCurrentHotItems([row({ createdAt: now - 86400001 })], now, 'me'), false);
  assert.strictEqual(C.hasCurrentHotItems([row({ authorHandle: 'Me' })], now, 'me'), false);
  assert.strictEqual(C.hasCurrentHotItems([], now, 'me'), false);
});

ok('visibleHotTweets 按 collectHomeTweets 过滤', () => {
  const rows = [row(), row({ id: '2', promoted: true }), row({ id: '3', socialContext: true }),
    row({ id: '4', isReply: true }), row({ id: '5', views: 100 }), row({ id: '6', authorHandle: 'me' }),
    row({ id: '1' }), row({ id: '7', text: '' })];
  assert.deepStrictEqual(C.visibleHotTweets(rows, now, 'me').map((x) => x.id), ['1']);
});

ok('parseCompactMetricCount 原版口径', () => {
  assert.strictEqual(C.parseCompactMetricCount('1,234 views'), 1234);
  assert.strictEqual(C.parseCompactMetricCount('1.2万次查看'), 12000);
  assert.strictEqual(C.parseCompactMetricCount('3.4M'), 3400000);
  assert.strictEqual(C.parseCompactMetricCount(''), 0);
});

ok('hotSyncState 新增 visible/filtered 分型', () => {
  assert.strictEqual(C.hotSyncState({ reason: 'visible', retryAt: now + 60000 }, now, true).kind, 'visible');
  assert.strictEqual(C.hotSyncState({ reason: 'filtered' }, now, true).kind, 'filtered');
  assert.strictEqual(C.hotSyncState({ reason: 'network' }, now, true).kind, 'network');
});

ok('首刷判定走 hasCurrentHotItems，不再裸看 createdAt', () => {
  assert.ok(wb.includes("first: tab === 'hot' && !C.hasCurrentHotItems(radarItems, now"), 'first 口径');
  assert.ok(!wb.includes('first: tab === \'hot\' && !radarItems.some'), '旧裸判定已除');
});

ok('空池不刷新 updatedAt（防自动同步被反复压制）', () => {
  assert.ok(wb.includes('if (items.length) hotPoolUpdatedAt = Date.now();'), '空池不推新');
  assert.ok(wb.includes('C.hasCurrentHotItems(cacheRec.items, now'), '缓存池时间只认当前热点');
});

ok('DOM 可见帖兜底三接线：切页即扫/1.5s扫描/同步失败兜底', () => {
  assert.ok(wb.includes('function collectVisibleHomeTweets()'), 'DOM 采集');
  assert.ok(wb.includes('function scanVisibleHot(onlyUnknown)'), '入池');
  assert.ok(wb.includes("if (tab === 'hot') { try { scanVisibleHot(true); }"), '切热点页即扫');
  assert.ok(wb.includes('nextHomeScanAt = Date.now() + 1500'), '原版 1.5s 扫描节流');
  assert.ok(wb.includes('if (hotOutcomeNeedsVisibleScan(finalOutcome))') && wb.includes("!['ok', 'limited', 'login'].includes(outcome)"), 'finishRadarSync 兜底门控'); // 第十七批：判定收口 hotOutcomeNeedsVisibleScan
  assert.ok(wb.includes("finalOutcome = 'visible'"), 'visible outcome');
});

ok('状态行原版 notices + updatedAt 口径', () => {
  for (const s of ['请在 X 首页向下滚动，加载更多帖子后重试。', '这批帖子没有符合条件的热点。', '刷新超时，请稍后重试。']) {
    assert.ok(wb.includes(s), s);
  }
  assert.ok(wb.includes('Math.max((hotRec && hotRec.successAt) || 0, hotPoolUpdatedAt || 0)'), 'hotAt 随池');
});

ok('inject 无模板自建 HomeTimeline（原版 variables）+ 资源计时恢复', () => {
  assert.ok(inject.includes('mutPerfTpls()'), '资源计时捞模板');
  assert.ok(inject.includes("mutDiscoverQidOp('HomeTimeline', false)"), 'queryId 发现');
  assert.ok(inject.includes("requestContext: 'launch'"), '原版 variables');
  assert.ok(inject.includes('count: 20, includePromotedContent: true, latestControlAvailable: true'), '原版 variables');
  assert.ok(inject.includes("reason: 'network'"), '网络失败分型');
});

console.log('\n' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
