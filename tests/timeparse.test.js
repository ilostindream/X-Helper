/* 第十五轮 A：全扩展时间解析同类排查回归。
 * 商店复核：上游 仍 0.1.40（2026-12-22，4.57MiB），无新版。
 * 排查：相对时间文本全仓无解析（只有格式化 + time[datetime] 属性读），
 * 中英日「x分钟前/2h/3日前/昨天/yesterday」不进解析链。
 * fixture 实测误读（手算对照）：
 *  1. 秒级时间戳漂移按毫秒读成 1970 年：workbench-core ago 显示
 *     「20790 天前」、earnings-core topInsights 秒级帖 count=0、数字串
 *     毫秒 Date.parse 恒 NaN、inject/benchmarks-ui/workbench 热点/
 *     reply-review/content 作者注册/archive 归档/bridge 快照日期/
 *     post-export 导出日期同病（同 earnings-sync parseContent 既有口径
 *     [1e9,1e11) 换算）；
 *  2. 非法日历日 Date.parse 滚动：addCalendarDays('2026-02-31',1)
 *     ='2026-03-04'、exposure shiftDay/workbench addDaysStr/
 *  3. 已是毫秒再 *1000：ai-brain proto 时间戳、grok JWT exp 永不刷新；
 * 未改（原版逐字/实测正确）：module-adapter parseTweetCreatedAt 与
 * fmtAgo（商店版 radar.js:89/view.js:135 逐字）、store velocity stamp
 * （原版 parse.js:411 + 咱们 validYmd 硬化，闰年/跨年实测正确）、
 * earnings-tz dayStartMs/calendarDaysBetween（DST 实测正确）、
 * yesterdayStr（setDate 日历减，跨年/闰年正确）、雪花 ID 兜底、
 * earnings-sync parseOverview/parseAnyDate 秒毫秒与范围防御。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
function eq(got, exp, name) { ok(got === exp, name + '（得 ' + got + '，期望 ' + exp + '）'); }

function extract(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) throw new Error('not found: ' + marker);
  let k = src.indexOf('{', i), depth = 0;
  for (; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (!depth) break; }
  }
  return src.slice(i, k + 1);
}

const now = Date.parse('2026-12-23T08:00:00Z');
const sec = Math.floor(now / 1000);

// --- 纯核：时区/日历 ---
const tz = require('../src/earnings-tz.js');
eq(tz.addCalendarDays('2026-02-31', 1), '', 'addCalendarDays 非法日不滚动');
eq(tz.addCalendarDays('2024-02-28', 1), '2024-02-29', 'addCalendarDays 闰年');
eq(tz.addCalendarDays('2026-12-31', 1), '2027-01-01', 'addCalendarDays 跨年');
eq(tz.addCalendarDays('2027-01-01', -1), '2026-12-31', 'addCalendarDays 跨年回退');
eq(tz.addCalendarDays('2026-12-23', 1.5), '', 'addCalendarDays 小数天不认');
eq(new Date(tz.dayStartMs('2026-03-08', 'America/New_York')).toISOString(), '2026-03-08T05:00:00.000Z', 'dayStartMs DST 春跳');
eq(new Date(tz.dayStartMs('2026-11-01', 'America/New_York')).toISOString(), '2026-11-01T04:00:00.000Z', 'dayStartMs DST 秋回');
eq(tz.calendarDaysBetween(Date.parse('2026-03-07T12:00Z'), Date.parse('2026-03-09T12:00Z'), 'America/New_York'), 2, 'calendarDaysBetween DST');

const ex = require('../src/exposure-core.js');
eq(ex.shiftDay('2026-02-31', 1), '', 'exposure shiftDay 非法日');
eq(ex.shiftDay('2024-02-28', 1), '2024-02-29', 'exposure shiftDay 闰年');
eq(ex.keyOf(now, 480), '2026-12-23', 'exposure keyOf 毫秒');

const wc = require('../src/workbench-core.js');
eq(wc.ago(sec - 3600, now, 'zh'), '1 小时前', 'ago 秒级换算');
eq(wc.ago(now - 3600000, now, 'ja'), '1時間前', 'ago 日文');
eq(wc.ago(now + 86400000, now, 'zh'), '—', 'ago 未来不装刚刚');
eq(wc.ago(now - 90000, now, 'en'), '2m ago', 'ago 原版 round 口径');
eq(JSON.stringify(wc.share7Ago([{ key: '2026-02-31' }], [{ key: '2026-02-24', share: 0.5 }])), '[null]', 'share7Ago 非法键不串日');
eq(JSON.stringify(wc.weekAgoRows([{ key: '2026-02-31' }], [{ key: '2026-02-24', views: 1 }])), '[null]', 'weekAgoRows 非法键');
eq(wc.periodDelta([{ key: '2026-03-03', views: 1 }], '2026-02-31', '2026-03-03'), null, 'periodDelta 非法 from');

const ec = require('../src/earnings-core.js');
eq(ec.topInsights, undefined, 'topInsights 已删（S2-19）');

const jet = require('../src/earnings-jetfuel-core.js');
eq(jet.parseDate('Dec 18, 2026'), '2026-12-18', 'jetfuel 英文日期');
eq(jet.parseDate('2026年12月18日'), '2026-12-18', 'jetfuel 中文日期');
eq(jet.parseDate('2024/2/29'), '2024-02-29', 'jetfuel 闰日');
eq(jet.parseDate('2026/2/29'), null, 'jetfuel 非闰年 2/29 不认');
