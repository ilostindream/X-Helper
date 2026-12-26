/* 第二十九轮 B：工作台数据刷新与缓存一致性深挖守卫。
 * 探针实证的真实问题逐项锁定：涨粉毒键毁趋势、空 recentFollows 抹今日
 * 实时、快照/轨迹数值毒化、雷达未来偏差口径不一、韩语缩写解析、热点
 * 缓存洪泛截断、保险库淘汰、跨页签热点/换仓同写变更被吞、时区偏移毒值。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

global.XAM = {};
const TZ = require(path.join(ROOT, 'src/earnings-tz.js'));
global.XAM.Timezone = TZ;
const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const now = Date.parse('2026-12-25T12:00:00Z');

function daily30() {
  const d = {};
  for (let i = 0; i < 30; i++) d[new Date(now - i * 86400000).toISOString().slice(0, 10)] = { fol: 10, unfol: 2, folV: 3, unfolV: 1 };
  return d;
}

/* ---- 涨粉趋势毒键 ---- */
t('未来毒键 2999 不再把 30 天趋势窗口拖走', () => {
  const r = FT.followerTrend({ followDaily: { ...daily30(), '2999-01-01': { fol: 1, unfol: 0 } } }, 30, now, 'UTC');
  assert.strictEqual(r.coveredDays, 30); assert.strictEqual(r.net, 240); assert.strictEqual(r.to, '2026-12-25');
});
t('垃圾键/溢出日键不再让趋势归零，trimDaily 清无效键留未来真日', () => {
  const r = FT.followerTrend({ followDaily: { ...daily30(), zzzz: { fol: 1, unfol: 0 }, '2026-02-30': { fol: 99, unfol: 0 } } }, 30, now, 'UTC');
  assert.strictEqual(r.coveredDays, 30); assert.strictEqual(r.net, 240);
  const trimmed = FT.trimDaily({ ...daily30(), zzzz: { fol: 1 }, '2026-02-30': { fol: 1 }, '2999-01-01': { fol: 1 } }, now);
  assert.ok(!('zzzz' in trimmed) && !('2026-02-30' in trimmed) && ('2999-01-01' in trimmed));
});
t('recentFollows 远期毒键不拖窗口；全未来键（时钟回拨）保留原窗口', () => {
  const r = FT.followerTrend({ followDaily: daily30(), recentFollows: { '2999-01-01': { fol: 5, unfol: 0 } } }, 30, now, 'UTC');
  assert.strictEqual(r.to, '2026-12-25'); assert.strictEqual(r.coveredDays, 30);
  const back = FT.followerTrend({ followDaily: daily30() }, 30, now - 365 * 86400000, 'UTC');
  assert.strictEqual(back.coveredDays, 30); assert.strictEqual(back.to, '2026-12-25');
});

/* ---- 空 vs 未知 ---- */
t('mergeFollowOverview 空/缺 recentFollows 不抹今日实时，非空才替换', () => {
  const acct = { followers: 100, recentFollows: { '2026-12-25': { fol: 5, unfol: 1 } }, followDaily: {} };
  FT.mergeFollowOverview(acct, { followers: 101, followDaily: { '2026-12-24': { fol: 3, unfol: 1 } }, recentFollows: {} }, now, 'UTC');
  assert.deepStrictEqual(acct.recentFollows, { '2026-12-25': { fol: 5, unfol: 1 } });
  FT.mergeFollowOverview(acct, { followers: 102, recentFollows: { '2026-12-25': { fol: 9, unfol: 2 } } }, now, 'UTC');
  assert.deepStrictEqual(acct.recentFollows, { '2026-12-25': { fol: 9, unfol: 2 } });
});

/* ---- 快照/轨迹数值毒化 ---- */
t('负数/NaN/超大粉丝数不入快照，真 0 保留', () => {
  const a = { followers: -50, verifiedFollowers: 1e300 };
  FT.recordFollowerSnapshot(a, now, 'UTC');
  assert.ok(!a.followerSnapshots || !Object.keys(a.followerSnapshots).length);
  const b = { followers: 0, verifiedFollowers: 0 };
  FT.recordFollowerSnapshot(b, now, 'UTC');
  assert.strictEqual(b.followerSnapshots['2026-12-25'].followers, 0);
  const c = { followers: 'abc', verifiedFollowers: 42 };
  FT.recordFollowerSnapshot(c, now, 'UTC');
  assert.strictEqual(c.followerSnapshots['2026-12-25'].followers, null);
  assert.strictEqual(c.followerSnapshots['2026-12-25'].verifiedFollowers, 42);
});
t('轨迹 fol 超大钳制、远期点清除且新点不乱序', () => {
  const a = { followers: 100, followDaily: { '2026-12-25': { fol: 1e300, unfol: -5 } },
    followerTrace: [{ ts: now + 10 * 86400000, utcDay: '2027-01-04', fol: 1, unfol: 0, followers: 1 }] };
  FT.recordFollowerTrace(a, {}, now, {});
  assert.strictEqual(a.followerTrace.length, 1);
  assert.strictEqual(a.followerTrace[0].fol, 1e12);
  assert.strictEqual(a.followerTrace[0].ts, now);
});
t('存量畸形快照不让今日趋势出 NaN', () => {
  const r = FT.followerTodayTrend({ followerSnapshots: { '2026-12-25': { tz: 'UTC', openFollowers: 'abc', followers: 'xyz', openVerified: null, verifiedFollowers: 10 } }, followers: null }, now, 'UTC');
  assert.strictEqual(r.series.length, 0); assert.strictEqual(r.net, 0);
  assert.strictEqual(r.currentFollowers, null); assert.strictEqual(r.liveVerifiedDelta, null);
  const ok = FT.followerTodayTrend({ followerSnapshots: { '2026-12-25': { tz: 'UTC', openFollowers: 100, followers: 130, openVerified: 10, verifiedFollowers: 14, updatedAt: now } }, followers: 130 }, now, 'UTC');
  assert.strictEqual(ok.net, 30); assert.strictEqual(ok.liveVerifiedDelta, 4);
});

/* ---- 热点池口径 ---- */
t('buildRadar 容忍 +1h 时钟偏差（与入池/首刷同口径），+2h 仍剔除', () => {
  const mk = (dt) => [{ id: '1', authorHandle: 'a', text: 'hello world', views: 5000, createdAt: now + dt, likes: 10 }];
  assert.strictEqual(C.buildRadar(mk(10 * 60000), now, {}).items.length, 1);
  assert.strictEqual(C.buildRadar(mk(2 * 3600000), now, {}).items.length, 0);
  assert.strictEqual(C.visibleHotTweets([{ id: '2', authorHandle: 'a', text: 'x', views: 900, createdAt: now + 23 * 3600000 }], now, 'me').length, 0);
  assert.strictEqual(C.visibleHotTweets([{ id: '2', authorHandle: 'a', text: 'x', views: 900, createdAt: now + 10 * 60000 }], now, 'me').length, 1);
});
t('sanitizeHotCache 超量按流速保留头部，dropped 计数含截断', () => {
  const items = [];
  for (let i = 0; i < 400; i++) items.push({ id: String(i), authorHandle: 'a', text: 'x', views: 500 + i, createdAt: now - 3600000 });
  const sc = C.sanitizeHotCache({ items, updatedAt: now }, now);
  assert.strictEqual(sc.items.length, 300);
  assert.strictEqual(Math.max(...sc.items.map((x) => x.views)), 899);
  assert.strictEqual(sc.dropped, 100);
});

/* ---- 数字解析 ---- */
t('韩语缩写 천/만/억 解析与既有单位不回归', () => {
  assert.strictEqual(C.parseCompactMetricCount('2.5천'), 2500);
  assert.strictEqual(C.parseCompactMetricCount('1.2만'), 12000);
  assert.strictEqual(C.parseCompactMetricCount('1.5억'), 150000000);
  assert.strictEqual(C.parseCompactMetricCount('1.2万'), 12000);
  assert.strictEqual(C.parseCompactMetricCount('3.4萬'), 34000);
  assert.strictEqual(C.parseCompactMetricCount('12,345'), 12345);
  assert.strictEqual(C.parseCompactMetricCount('1,2万'), 12000);
  for (const f of ['src/workbench.js', 'src/inject.js', 'src/content.js', 'src/bridge-core.js']) {
    assert.ok(read(f).includes('천만억'), f + ' 单位集须同步韩语缩写');
  }
  const vm = require('vm');
  const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx); vm.runInContext(read('src/bridge-core.js'), ctx);
  assert.strictEqual(ctx.XAM.BridgeCore.parseXCount('1.2만'), 12000);
  assert.strictEqual(ctx.XAM.BridgeCore.isAbbreviatedCount('1.2만'), true, '韩语缩写不得当精确数记账');
});

/* ---- 跨账号保险库 ---- */
t('保险库超量淘汰不删刚换出的 cur', () => {
  const vault = {};
  ['cur', 'a1', 'a2', 'a3', 'a4', 'a5'].forEach((h, i) => { vault[h] = { xam_earnings_v1: { old: i } }; });
  const plan = C.planAccountSwitch('cur', 'newacct', { xam_earnings_v1: { fresh: 1 } }, vault);
  assert.deepStrictEqual(plan.vault.cur, { xam_earnings_v1: { fresh: 1 } });
  assert.strictEqual(Object.keys(plan.vault).length, 5);
});

/* ---- 时区毒值 ---- */
t('utcOffsetMinutes 超 Date 范围不算天文偏移；dayStartMs 带空格键正确', () => {
  assert.strictEqual(TZ.utcOffsetMinutes(1e20, 'Asia/Shanghai'), 480);
  assert.strictEqual(TZ.fmtUtcOffset('Asia/Shanghai', 1e20), 'UTC+8');
  assert.strictEqual(TZ.dayStartMs(' 2026-12-25 ', 'Asia/Shanghai'), TZ.dayStartMs('2026-12-25', 'Asia/Shanghai'));
  assert.strictEqual(TZ.dayKey(TZ.dayStartMs('2026-12-25', 'Asia/Shanghai'), 'Asia/Shanghai'), '2026-12-25');
});

/* ---- workbench 接线（源码守卫） ---- */
t('onChanged 归档+收益同写取并集，热点缓存/记录跨页签刷新', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('if (changes[HOT_CACHE_KEY]) loadHotCache();'), '热点池跨页签刷新');
  assert.ok(wb.includes('if (changes[HOT_RES])'), '同步记录跨页签刷新');
  assert.ok(wb.includes("const earnChanged = [EARN_KEY, EARN_META, DATA_KEY, 'xam_earnings_content_v1']"), '同写并集判定');
  assert.ok(!wb.includes('const group = archiveChanged ? [POST_ARCHIVE_KEY, SNAP_KEY]'), '旧二选一分组已移除');
});
t('loadHotCache 同 id 计数只升不降合并，归档单独重读重算 myPosts', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes("for (const k of ['views', 'likes', 'reposts', 'replies', 'bookmarks'])"), '同 id 计数合并');
  assert.ok(wb.includes('if (changed && tab === \'hot\') scheduleRender();'), '无变化不重绘防自激');
  assert.ok(wb.includes('if (!has(DATA_KEY) && account && account.handle) myPosts = mergedMyPosts();'), '归档重读重算');
});

console.log(`\nr29b-workbench-data: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
