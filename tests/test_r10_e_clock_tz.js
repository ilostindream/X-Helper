'use strict';
/* 第十轮 E 路：时钟漂移与时区边界。
 * 核查面：跨年/跨月/闰年、美东与伦敦 DST 切换日、旅行改系统时区、
 * 系统时钟改快/改慢下，日界/周界（滚动 7 天）/月界（滚动 30 天）、
 * 收益期段、通知流速窗口、粉丝洞察时间窗是否错位/重复/漏计。
 * 本轮修复（原版 0.1.38 同病、属漏计/整库裁剪而非口径差异）：
 * 1. earnings-dashboard aggregateTodayLive：冬令时偏移为 0 的时区
 *    （伦敦/里斯本）秋回拨日走 UTC 快捷口径漏计零点前一小时桶。
 * 2. earnings-dashboard currentWindow：步进上限 60 期，发放日距
 *    数据末端 >840 天时窗口停在旧期、数年曝光算进一期。
 * 3. 时钟漂移整库裁剪：earnings-ui mergeDaily/mergeBackfillHourly/
 *    recordTodayTrace、follower-trend trimDaily、follower-insights
 *    merge 按墙钟窗过滤，时钟改快/改慢超保留窗即整批滤空并落盘；
 *    改为服务端数据整批窗外且与已存数据连续时锚定数据窗。
 * 其余边界（tz 日长/午夜跳变/跳日、周期划分、滚动窗分区、时区变更
 * 快照标签、流速绝对时长）实测无错位，下方断言锁定。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); }
}
const H = 3600000, D = 86400000;
globalThis.XAM = { Timezone: require('../src/earnings-tz.js') };
const TZ = globalThis.XAM.Timezone;
const DC = require('../src/earnings-dashboard-core.js');
const EC = require('../src/earnings-core.js');
const FT = require('../src/follower-trend-core.js');
const FI = require('../src/store/follower-insights/index.js');
const EX = require('../src/exposure-core.js');
const IC = require('../src/insight-core.js');

/* ---- tz 日界：DST 日长、午夜跳变、跳日、跨年 ---- */
t('美东 DST 日长 23/25 小时且日界连续无重叠', () => {
  for (const [day, len] of [['2026-03-08', 23], ['2026-11-01', 25], ['2026-12-31', 24]]) {
    const s = TZ.dayStartMs(day, 'America/New_York');
    const e = TZ.dayStartMs(TZ.addCalendarDays(day, 1), 'America/New_York');
    assert.strictEqual((e - s) / H, len, day);
    assert.strictEqual(TZ.dayKey(s, 'America/New_York'), day);
    assert.strictEqual(TZ.dayKey(s - 1, 'America/New_York'), TZ.addCalendarDays(day, -1));
    assert.strictEqual(TZ.dayKey(e - 1, 'America/New_York'), day);
  }
});
t('伦敦回拨日始于前一 UTC 日 23:00Z（25 小时）', () => {
  assert.strictEqual(new Date(TZ.dayStartMs('2026-10-25', 'Europe/London')).toISOString(), '2026-10-24T23:00:00.000Z');
  assert.strictEqual((TZ.dayStartMs('2026-10-26', 'Europe/London') - TZ.dayStartMs('2026-10-25', 'Europe/London')) / H, 25);
  assert.strictEqual((TZ.dayStartMs('2026-03-30', 'Europe/London') - TZ.dayStartMs('2026-03-29', 'Europe/London')) / H, 23);
});
t('午夜不存在（哈瓦那跳 00:00）与整日跳过（阿皮亚）不抛错不错位', () => {
  const s = TZ.dayStartMs('2026-03-08', 'America/Havana');
  assert.strictEqual(TZ.dayKey(s, 'America/Havana'), '2026-03-08');
  assert.strictEqual((TZ.dayStartMs('2026-03-09', 'America/Havana') - s) / H, 23);
  // 2011-12-30 在阿皮亚不存在：其 dayStart 与 12-31 重合、12-29 仍 24 小时
  assert.strictEqual(TZ.dayStartMs('2011-12-30', 'Pacific/Apia'), TZ.dayStartMs('2011-12-31', 'Pacific/Apia'));
  assert.strictEqual((TZ.dayStartMs('2011-12-30', 'Pacific/Apia') - TZ.dayStartMs('2011-12-29', 'Pacific/Apia')) / H, 24);
});
t('跨年/跨月/闰年日历加减与 calendarDaysBetween 不受 DST 影响', () => {
  assert.strictEqual(TZ.addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(TZ.addCalendarDays('2027-01-01', -1), '2026-12-31');
  assert.strictEqual(TZ.addCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(TZ.addCalendarDays('2026-02-28', 1), '2026-03-01');
  assert.strictEqual(TZ.calendarDaysBetween(Date.parse('2026-03-07T12:00:00Z'), Date.parse('2026-03-09T12:00:00Z'), 'America/New_York'), 2);
  assert.strictEqual(TZ.calendarDaysBetween(Date.parse('2026-10-31T12:00:00Z'), Date.parse('2026-11-02T12:00:00Z'), 'America/New_York'), 2);
  assert.strictEqual(TZ.nextMidnightMs(Date.parse('2026-12-31T10:00:00Z'), 'Asia/Shanghai'),
    TZ.dayStartMs('2027-01-01', 'Asia/Shanghai'));
});
t('回拨重复小时 postingCell 同格、时区变更同刻不同日键', () => {
  assert.strictEqual(TZ.postingCell(Date.parse('2026-11-01T05:30:00Z'), 'America/New_York'),
    TZ.postingCell(Date.parse('2026-11-01T06:30:00Z'), 'America/New_York'));
  const ts = Date.parse('2026-12-20T20:00:00Z');
  assert.strictEqual(TZ.dayKey(ts, 'Asia/Shanghai'), '2026-12-21');
  assert.strictEqual(TZ.dayKey(ts, 'America/New_York'), '2026-12-20');
});

/* ---- 收益期段：周期划分、窗口跨年、滚动窗分区 ---- */
t('cycleInfo 跨年相邻周期首尾相接不重不漏', () => {
  const a = EC.cycleInfo(Date.parse('2026-12-31T23:59:59Z'));
  const b = EC.cycleInfo(a.endMs);
  assert.strictEqual(b.startMs, a.endMs);
  assert.strictEqual(b.elapsedMs, 0);
  assert.strictEqual(a.endMs - a.startMs, 14 * D);
  assert.strictEqual(EC.cycleInfo(a.startMs - 1).endMs, a.startMs);
});
t('cycleWindowKeys 跨年/闰年二月窗口恒 14 天', () => {
  assert.deepStrictEqual(EC.cycleWindowKeys('2027-01-05'), { from: '2026-12-20', to: '2027-01-03' });
  const w = EC.cycleWindowKeys('2028-03-07');
  assert.strictEqual((Date.parse(w.to) - Date.parse(w.from)) / D, 14);
  assert.strictEqual(w.from, '2028-02-20');
});
t('rolling90/trend7 跨年求和分区不重不漏', () => {
  const daily = {};
  for (let i = 0; i < 120; i++) daily[TZ.addCalendarDays('2027-01-10', -i)] = { imp: 10, impV: 1 };
  const r = EC.rolling90(daily, 'impV');
  assert.strictEqual(r.value, 90); assert.strictEqual(r.coveredDays, 90);
  assert.strictEqual(r.from, '2026-10-13'); assert.strictEqual(r.to, '2027-01-10');
  const tr = EC.trend7(daily, 'impV');
  assert.strictEqual(tr.sum, 7); assert.strictEqual(tr.prev, 7); assert.strictEqual(tr.changePct, 0);
});
t('currentWindow 算术跳步与逐期步进等价且长间隔落当期', () => {
  const loop = (last, day) => {
    let pay = DC.addDays(last, 14), w = DC.cycleWindow(pay);
    for (let i = 0; i < 60 && day >= w.to; i++) { pay = DC.addDays(pay, 14); w = DC.cycleWindow(pay); }
    return { ...w, payDate: pay };
  };
  for (let diff = -30; diff <= 840; diff++) {
    const day = DC.addDays('2026-01-06', diff);
    assert.deepStrictEqual(DC.currentWindow('2026-01-06', day), loop('2026-01-06', day), 'diff=' + diff);
  }
  const w = DC.currentWindow('2023-01-03', '2026-12-20');
  assert.ok(w.from <= '2026-12-20' && '2026-12-20' < w.to, JSON.stringify(w));
  assert.strictEqual(DC.currentWindow(null, '2026-12-20'), null);
});

/* ---- 今日实时：DST 日逐小时求和 ---- */
function hourlyRange(fromIso, toIso, imp) {
  const out = [];
  for (let ts = Date.parse(fromIso); ts <= Date.parse(toIso); ts += H) out.push({ ts, imp });
  return out;
}
t('伦敦回拨日今日实时不漏零点前一小时（逐小时路）', () => {
  const now = Date.parse('2026-10-25T12:00:00Z');
  const hourly = hourlyRange('2026-10-24T23:00:00Z', '2026-10-25T11:00:00Z', 10);
  const recentHourly = {
    '2026-10-24': hourly.filter((p) => p.ts < Date.parse('2026-10-25T00:00:00Z')),
    '2026-10-25': hourly.filter((p) => p.ts >= Date.parse('2026-10-25T00:00:00Z')),
  };
  const agg = DC.aggregateTodayLive(
    { recent: { '2026-10-25': 120 }, recentHourly, backfillHourly: hourly, todayTrace: {}, syncedAt: now },
    {}, now, 'Europe/London');
  assert.strictEqual(agg.today.total, 130);
  assert.strictEqual(agg.todayHourly.length, 13);
});
t('伦敦回拨日今日实时不漏零点前一小时（单日汇总 trace 拆分路）', () => {
  const now = Date.parse('2026-10-25T12:00:00Z');
  const agg = DC.aggregateTodayLive({
    recent: { '2026-10-24': 1000, '2026-10-25': 120 }, recentHourly: {}, backfillHourly: [],
    todayTrace: { '2026-10-24': [{ ts: Date.parse('2026-10-24T23:00:00Z'), total: 990 }] },
    syncedAt: now,
  }, {}, now, 'Europe/London');
  assert.strictEqual(agg.today.total, 130);
  assert.strictEqual(agg.today.source, 'trace');
});
t('美东春跳/秋回拨日逐小时桶数 23/25 口径求和', () => {
  // 春跳 2026-03-08 美东日 [05:00Z, 次日04:00Z)，截至 17:00Z 共 12 桶
  let now = Date.parse('2026-03-08T17:00:00Z');
  let hourly = hourlyRange('2026-03-08T05:00:00Z', '2026-03-08T16:00:00Z', 10);
  let agg = DC.aggregateTodayLive({ recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now }, {}, now, 'America/New_York');
  assert.strictEqual(agg.today.total, 120);
  assert.strictEqual(agg.todayHourly.length, 12);
  // 秋回拨重复 01:00 两桶都计：[04:00Z,17:00Z) 13 桶
  now = Date.parse('2026-11-01T17:00:00Z');
  hourly = hourlyRange('2026-11-01T04:00:00Z', '2026-11-01T16:00:00Z', 10);
  agg = DC.aggregateTodayLive({ recent: {}, recentHourly: {}, backfillHourly: hourly, todayTrace: {}, syncedAt: now }, {}, now, 'America/New_York');
  assert.strictEqual(agg.today.total, 130);
  assert.strictEqual(agg.todayHourly.length, 13);
});
t('UTC 区今日实时口径不变（快捷路保留）', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const hourly = hourlyRange('2026-12-20T00:00:00Z', '2026-12-20T11:00:00Z', 10);
  const agg = DC.aggregateTodayLive({
    recent: { '2026-12-20': 125 }, recentHourly: { '2026-12-20': hourly },
    backfillHourly: hourly, todayTrace: {}, syncedAt: now,
  }, {}, now, 'UTC');
  assert.strictEqual(agg.today.total, 125);
});

/* ---- 时钟漂移整库裁剪 ---- */
const uiSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'earnings-ui.js'), 'utf8');
function sliceFn(name, next) {
  const a = uiSrc.indexOf('function ' + name);
  return uiSrc.slice(a, uiSrc.indexOf('function ' + next, a));
}
function mergeDailyAt(fakeNow, oldD, newD) {
  class FakeDate extends Date { static now() { return fakeNow; } }
  const ctx = { Date: FakeDate, console };
  vm.runInNewContext(sliceFn('mergeDaily', 'mergeBackfillHourly') + ';this.mergeDaily=mergeDaily;', ctx);
  return ctx.mergeDaily(oldD, newD);
}
t('mergeDaily 时钟改快/改慢 500 天不整库删空', () => {
  const oldD = { '2026-12-19': { imp: 1 }, '2026-12-20': { imp: 2 } };
  const newD = { '2026-12-20': { imp: 3 }, '2026-12-21': { imp: 4 } };
  for (const fakeNow of [Date.parse('2028-05-05T12:00:00Z'), Date.parse('2025-08-08T12:00:00Z')]) {
    const r = mergeDailyAt(fakeNow, oldD, newD);
    assert.strictEqual(r['2026-12-19'].imp, 1);
    assert.strictEqual(r['2026-12-20'].imp, 3);
    assert.strictEqual(r['2026-12-21'].imp, 4);
  }
  // 空同步+时钟漂移不裁旧史；非法日键仍清
  const r2 = mergeDailyAt(Date.parse('2028-05-05T12:00:00Z'), { ...oldD, '2026-02-30': { imp: 9 } }, {});
  assert.deepStrictEqual(Object.keys(r2).sort(), ['2026-12-19', '2026-12-20']);
});
t('mergeDaily 时钟正常时 crafted 远未来/纯历史区间仍拒绝', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const r = mergeDailyAt(now, { '2026-12-20': { imp: 2 } }, { '2026-12-21': { imp: 4 }, '2999-01-01': { imp: 9 } });
  assert.ok(!r['2999-01-01'] && r['2026-12-21'].imp === 4);
  const hist = mergeDailyAt(now, { '2026-12-20': { imp: 2 } }, { '2024-01-01': { imp: 5 } });
  assert.ok(!hist['2024-01-01'] && hist['2026-12-20'].imp === 2);
  const craftedOnly = mergeDailyAt(now, { '2026-12-20': { imp: 2 } }, { '2999-01-01': { imp: 9 } });
  assert.ok(!craftedOnly['2999-01-01'] && craftedOnly['2026-12-20'].imp === 2);
});
t('mergeBackfillHourly/recordTodayTrace 时钟漂移不滤空', () => {
  const ctx = {};
  vm.runInNewContext(sliceFn('mergeBackfillHourly', 'recordTodayTrace') +
    sliceFn('recordTodayTrace', 'store') +
    ';this.mergeBackfillHourly=mergeBackfillHourly;this.recordTodayTrace=recordTodayTrace;', ctx);
  const base = Date.parse('2026-12-20T12:00:00Z');
  const oldPts = [{ ts: base - H, imp: 5 }];
  const inPts = [{ ts: base, imp: 7 }];
  for (const fakeNow of [base + 40 * D, base - 40 * D]) {
    const merged = ctx.mergeBackfillHourly(oldPts, inPts, fakeNow);
    assert.strictEqual(merged.length, 2, 'now offset ' + (fakeNow - base) / D);
    assert.strictEqual(merged[1].imp, 7);
  }
  const trace = ctx.recordTodayTrace({ '2026-12-19': [{ ts: base - D, total: 50 }] },
    { '2026-12-20': 100 }, base + 40 * D);
  assert.ok(trace['2026-12-20'] && trace['2026-12-20'].length >= 1);
  assert.ok(trace['2026-12-19'], '旧 trace 不被漂移裁掉');
});
t('trimDaily 时钟改快不删 400 天涨粉史、正常时钟口径不变', () => {
  const daily = {};
  for (let i = 0; i < 500; i++) daily[TZ.addCalendarDays('2026-12-20', -i)] = { fol: 1, unfol: 0 };
  const sane = FT.trimDaily(daily, Date.parse('2026-12-20T12:00:00Z'));
  assert.strictEqual(Object.keys(sane).length, 401);
  assert.strictEqual(Object.keys(FT.trimDaily(daily, Date.parse('2028-05-01T00:00:00Z'))).length, 401);
  assert.strictEqual(Object.keys(FT.trimDaily(daily, Date.parse('2025-08-01T00:00:00Z'))).length, 500);
  const dirty = FT.trimDaily({ ...daily, '2999-01-01': { fol: 9, unfol: 0 } }, Date.parse('2026-12-20T12:00:00Z'));
  assert.strictEqual(Object.keys(dirty).length, 402); // 脏未来键不反噬真数据裁剪
});
t('粉丝洞察 merge 时钟改快/改慢 40 天不滤空、crafted 远未来仍拒', () => {
  const prev = { updatedAt: Date.parse('2026-12-20T00:00:00Z'), people: [{ id: '1', handle: 'a', at: Date.parse('2026-12-19T00:00:00Z') }] };
  const inc = [{ id: '2', handle: 'b', at: Date.parse('2026-12-20T01:00:00Z') }];
  assert.strictEqual(FI.merge(prev, inc, Date.parse('2027-01-30T00:00:00Z')).people.length, 2);
  assert.strictEqual(FI.merge(prev, inc, Date.parse('2026-11-10T00:00:00Z')).people.length, 2);
  const crafted = FI.merge(prev, [{ id: '3', handle: 'c', at: Date.parse('2999-01-01T00:00:00Z') }], Date.parse('2026-12-20T12:00:00Z'));
  assert.strictEqual(crafted.people.length, 1);
  assert.strictEqual(crafted.people[0].handle, 'a');
  // 正常老化：31 天后无新数据 incoming 为空仍按窗老化
  assert.strictEqual(FI.merge(prev, [], Date.parse('2027-01-25T00:00:00Z')).people.length, 0);
});

/* ---- 时区变更（旅行）快照标签 ---- */
t('粉丝快照切区建新桶不混用、曝光快照同理', () => {
  const acct = { followers: 1000, verifiedFollowers: 10, followerSnapshots: {} };
  FT.recordFollowerSnapshot(acct, Date.parse('2026-12-20T20:00:00Z'), 'Asia/Shanghai');
  acct.followers = 1010;
  FT.recordFollowerSnapshot(acct, Date.parse('2026-12-20T21:00:00Z'), 'America/New_York');
  assert.strictEqual(acct.followerSnapshots['2026-12-21'].tz, 'Asia/Shanghai');
  assert.strictEqual(acct.followerSnapshots['2026-12-21'].followers, 1000);
  assert.strictEqual(acct.followerSnapshots['2026-12-20'].tz, 'America/New_York');
  assert.strictEqual(acct.followerSnapshots['2026-12-20'].openFollowers, 1010);
  const off = (z) => (ms) => TZ.utcOffsetMinutes(ms, z);
  const ts = Date.parse('2026-12-20T20:00:00Z');
  let snaps = EX.ensureSnapshot({}, { p1: { id: 'p1', ts: ts - D, views: 100 } }, '2026-12-21', ts, off('Asia/Shanghai'), 'Asia/Shanghai');
  snaps = EX.ensureSnapshot(snaps, { p1: { id: 'p1', ts: ts - D, views: 130 } }, '2026-12-20', ts, off('America/New_York'), 'America/New_York');
  assert.deepStrictEqual(EX.snapKeys(snaps, 7, '2026-12-20', off('America/New_York'), 'America/New_York'), ['2026-12-20']);
  assert.strictEqual(snaps['2026-12-21'].open.p1, 100);
});
t('粉丝趋势跨年窗口与周桶分区', () => {
  const followDaily = {};
  for (let i = 0; i < 40; i++) followDaily[TZ.addCalendarDays('2027-01-10', -i)] = { fol: 3, unfol: 1 };
  const acct = { followDaily, recentFollows: {}, followerSnapshots: {}, posts: [], followSchemaVersion: 2 };
  const tr = FT.followerTrend(acct, 30, Date.parse('2027-01-10T12:00:00Z'), 'Asia/Shanghai');
  assert.strictEqual(tr.from, '2026-12-12'); assert.strictEqual(tr.to, '2027-01-10');
  assert.strictEqual(tr.coveredDays, 30); assert.strictEqual(tr.net, 60);
  const slots = Array.from({ length: 14 }, (_, i) => ({ date: TZ.addCalendarDays('2027-01-10', i - 13), fol: 1, unfol: 0, folV: 0, unfolV: 0 }));
  const weeks = FT.bucketFollowerWeeks(slots);
  assert.strictEqual(weeks.length, 2);
  assert.strictEqual(weeks[0].net + weeks[1].net, 14);
  assert.strictEqual(weeks[0].to, '2027-01-03'); assert.strictEqual(weeks[1].from, '2027-01-04');
});

/* ---- 通知流速窗口：绝对时长、DST 无关、未来守卫 ---- */
t('流速按绝对时长计，DST 切换不改变年龄', () => {
  // 美东春跳夜发帖：墙钟差 3 小时、绝对差 2 小时
  const created = Date.parse('2026-03-08T06:00:00Z'); // 01:00 EST
  const now = Date.parse('2026-03-08T08:00:00Z');     // 04:00 EDT
  const sc = IC.scoreTweet({ views: 2000, createdAt: created }, now);
  assert.strictEqual(sc.ageHours, 2);
  assert.strictEqual(sc.velocity, 1000);
  // 秋回拨：墙钟差 1 小时、绝对差 2 小时
  const sc2 = IC.scoreTweet({ views: 2000, createdAt: Date.parse('2026-11-01T05:00:00Z') }, Date.parse('2026-11-01T07:00:00Z'));
  assert.strictEqual(sc2.ageHours, 2);
});
t('流速未来帖（时钟改慢）超 1 小时按未知钳制、0.1h 地板不爆', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const sc = IC.scoreTweet({ views: 1000, createdAt: now + 2 * D }, now);
  assert.strictEqual(sc.ageHours, 0.1);
  assert.strictEqual(sc.velocity, 10000);
  const sc2 = IC.scoreTweet({ views: 1000, createdAt: now - 60 * D }, now); // 时钟改快：年龄虚长、流速只低不高
  assert.ok(sc2.velocity < 1);
});

console.log(`r10-e clock/tz: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
