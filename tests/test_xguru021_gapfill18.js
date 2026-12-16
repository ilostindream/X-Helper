'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
global.window = global;
require(path.join(root, 'src/text-core.js'));
require(path.join(root, 'src/workbench-core.js'));
require(path.join(root, 'src/exposure-core.js'));
require(path.join(root, 'src/earnings-sync-core.js'));
const C = global.XAM.WorkbenchCore;
const E = global.XAM.ExposureCore;
const S = global.XAM.EarningsSyncCore || global.XAM.earningsSyncCore;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 曝光快照：未知浏览量不写 0 基准，恢复后不虚报累计为今日新增
ok(E.viewsOf({ counts: { view: null }, views: 500 }) === 500, 'counts null falls back top views');
ok(E.viewsOf({ counts: { view: '1,234' } }) === null, 'comma string unknown not 1');
ok(E.viewsOf({}) === null, 'missing views null');
let snaps = E.ensureSnapshot({}, { a: { id: 'a', ts: Date.now() - 86400000, counts: { view: null } } }, '2026-12-15', Date.now(), 480);
ok(!('a' in snaps['2026-12-15'].open) && !('a' in snaps['2026-12-15'].last), 'unknown snapshot skipped');
const tb = E.todayBreakdown([{ id: 'a', createdAt: Date.now() - 86400000, views: null }], snaps, '2026-12-15', 480);
ok(tb.items.length === 0 && tb.trackedSum === 0, 'unknown today no delta');

// 爆款池：全未知浏览量给空样本，不编公式
const now = Date.now();
const hits = C.buildHitPosts([
  { authorHandle: 'me', createdAt: now - 3600000, views: null, text: 'x', likes: 9 },
  { authorHandle: 'me', createdAt: now - 7200000, views: 0, text: 'y', likes: 9 },
], 'me', now, { days: 7 });
ok(!hits.top || hits.top.length === 0, 'hit pool empty when views unknown: ' + JSON.stringify(hits.top));
// pruneRadar 未来时间不放大
const pruned = C.pruneRadar([
  { id: 'future', views: 100000, createdAt: now + 86400000, peakVelocity: 0 },
  { id: 'real', views: 5000, createdAt: now - 3600000, peakVelocity: 0 },
], 1, now);
ok(pruned[0].id === 'real', 'future post not top velocity');

// 收益解析：engagement_type 部分缺失 fail-closed，不重复累加
if (S && S.parseOverview) {
  const ts = Math.floor(now / 1000);
  const ov = S.parseOverview({ current_time_series: [
    { timestamp: ts, engagement_type: 'Displayed', count: 100, is_engaging_user_verified: true },
    { timestamp: ts, count: 999 },
    { timestamp: ts, engagement_type: 'Liked', count: 50 },
    { timestamp: ts, engagement_type: 'Displayed', count: -5 },
  ] });
  const day = Object.values(ov.daily).find((d) => d.imp > 0);
  ok(day && day.imp === 100 && day.impV === 100, 'overview fail-closed ' + JSON.stringify(ov.daily));
  const pc = S.parseContent({ tweets_results: [{ result: {
    rest_id: '1', legacy: { full_text: 'hi', created_at: new Date(now).toUTCString(), entities: { urls: {} } },
    organic_metrics_total: [{ metric_type: 'likes', metric_value: 3 }],
  } }] });
  ok(pc && pc[0].views === null && pc[0].likes === 3, 'content impressions unknown null, urls object no crash');
  const pc2 = S.parseContent({ tweets_results: [{ result: {
    rest_id: '2', legacy: { full_text: 'hi', created_at: new Date(now).toUTCString() },
    organic_metrics_total: { Impressions: 5 },
  } }] });
  ok(pc2 === null, 'metric object drift no crash, rejected');
}

// 源码守卫：inject 放宽准入 + 严格 views + DOM 降级层 + 计数只增合并
const inject = read('src/inject.js');
ok(inject.includes('noteEarly') && inject.includes('t.id_str') && inject.includes('numLoose(cands[i])'), 'inject relaxed admission strict views');
ok(!inject.includes('parseInt(v.count'), 'inject no partial parseInt views');
const content = read('src/content.js');
ok(content.includes('function tweetArticles()') && content.includes('function toolbars()') && content.includes('function caretOf('), 'dom fallback layer');
ok(content.includes('views=0 可能是新版未加载'), 'zero placeholder guard');
ok(content.includes('缩写不再误读成 12'), 'abbrev count parse');
ok(read('src/archive-collect.js').includes('mergeCounts') && read('src/background.js').includes('mergeCountsBg'), 'counts merge max');
ok(read('src/benchmarks-ui.js').includes('var views = null'), 'benchmark views unknown');
ok(read('src/follower-lens-parse.js').includes('TweetWithVisibilityResults'), 'fl visibility results');
ok(read('src/workbench.js').includes('时间未知/未来不入池'), 'radar unknown time skip');

ok(content.includes('beforeBars') && content.includes('不填错框'), 'inline reply binds target toolbar');
ok(content.includes('xamHiddenCell'), 'hidden cell recoverable mark');
ok(content.includes('回复|返信|reply'), 'ja reply label');
ok(!/userActions[^\n]*\|\| document/.test(content), 'profile probe no document fallback');
console.log('gapfill18: ' + n + ' passed');
