/* v1.9.203：本期曝光自动更新（时间窗推进）+ 今日实时（时区聚合）专项。
 * 逐行对齐参考 上游 parse.js refreshVariablesObj / estimate.js aggregateTodayLive。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const pass = [];
function t(name, fn) { try { fn(); pass.push(name); console.log('  ✓ ' + name); } catch (e) { console.log('  ✗ ' + name + ' — ' + e.message); process.exitCode = 1; } }

const DAY = 86400000, HOUR = 3600000;
const tap = fs.readFileSync(path.join(ROOT, 'src/earnings-tap.js'), 'utf8');
const TZ = require(path.join(ROOT, 'src/earnings-tz.js'));
const ED = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));
global.window = global; global.XAM = global.XAM || {}; global.XAM.Timezone = TZ;

console.log('=== v1.9.203 时间窗推进 + 今日实时时区聚合 ===');

/* ---------- A. 时间窗推进（照参考 refreshVariablesObj） ---------- */
function loadVars() {
  const src = tap.slice(tap.indexOf('  function refreshVariablesObj('), tap.indexOf('  function expandUrl('));
  const ctx = { Date, Math, Number, Object, String, RegExp, DAY, SPAN: 90 * DAY };
  ctx.setInterval = () => 0; ctx.clearInterval = () => {}; ctx.crypto = { randomUUID: () => 'n' };
  ctx.document = { visibilityState: 'visible', addEventListener: () => {} };
  vm.createContext(ctx);
  vm.runInContext(src + ';this.expandVars=(v)=>refreshVariablesObj(\'accountOverviewDailyQuery\',v,Date.now(),{minSpanDays:90});', ctx);
  return ctx;
}

t('推进到明天 UTC 0 点并同步 ISO（毫秒，不猜测单位）', () => {
  const ctx = loadVars();
  const v = {
    current_from: Date.parse('2026-12-01T00:00:00Z'),
    current_to: Date.parse('2026-12-11T00:00:00Z'),
    current_from_iso: '2026-12-01T00:00:00.000Z',
    current_to_iso: '2026-12-11T00:00:00.000Z',
  };
  assert.strictEqual(ctx.expandVars(v), true);
  const nextMidnight = (Math.floor(Date.now() / DAY) + 1) * DAY;
  assert.strictEqual(v.current_to, nextMidnight, '推进到明天 0 点');
  assert.strictEqual(v.current_to - v.current_from, 90 * DAY, '扩到 90 天');
  assert.strictEqual(v.current_to_iso, new Date(v.current_to).toISOString(), 'ISO 同步');
  assert.strictEqual(v.current_from_iso, new Date(v.current_from).toISOString(), 'from ISO 同步');
});

t('prev_* / backfill_* 与 current 同步推进（照参考，缺一不可）', () => {
  const ctx = loadVars();
  const v = {
    current_from: Date.parse('2026-12-01T00:00:00Z'),
    current_to: Date.parse('2026-12-11T00:00:00Z'),
    prev_from: Date.parse('2026-11-17T00:00:00Z'),
    prev_to: Date.parse('2026-11-30T00:00:00Z'),
    backfill_from: Date.parse('2026-12-09T00:00:00Z'),
    backfill_to: Date.parse('2026-12-11T00:00:00Z'),
  };
  assert.strictEqual(ctx.expandVars(v), true);
  assert.strictEqual(v.prev_to, v.current_from, 'prev_to 接到 current_from');
  assert.ok(v.prev_to > v.prev_from, 'prev 跨度为正');
  assert.strictEqual(v.backfill_to, v.current_to, 'backfill_to 推到 current_to');
  assert.ok(v.backfill_to > v.backfill_from, 'backfill 跨度为正');
});

t('replayOne 两类模板都过 refreshEarnTpl（content 也推进时间窗）', () => {
  assert.ok(tap.includes("const REPLAY_OP = { overview: 'accountOverviewDailyQuery', content: 'contentPageQuery' }"), 'op 映射');
  assert.ok(tap.includes('refreshEarnTpl(tpl, op, Date.now(), opts)'), '两类模板统一刷新');
  assert.ok(tap.includes("kind === 'overview' && expand90 ? { minSpanDays: 90 } : undefined"), '仅历史不足60天扩窗，content 不扩窗');
  assert.ok(tap.includes('const url = next.url'), 'url 变量存在（防 ReferenceError）');
});

/* ---------- B. 今日实时时区聚合（照参考 aggregateTodayLive） ---------- */
const NOW = Date.parse('2026-12-12T17:30:00Z'); // 北京 12-13 01:30
const ZONE = 'Asia/Shanghai';

t('时区工具：北京 01:30 属于本地 12-13，日界 16:00Z', () => {
  assert.strictEqual(TZ.dayKey(NOW, ZONE), '2026-12-13');
  assert.strictEqual(new Date(TZ.dayStartMs('2026-12-13', ZONE)).toISOString(), '2026-12-12T16:00:00.000Z');
  assert.strictEqual(new Date(TZ.dayStartMs('2026-12-14', ZONE)).toISOString(), '2026-12-13T16:00:00.000Z');
  assert.strictEqual(TZ.utcOffsetMinutes(NOW, ZONE), 480, 'UTC+8');
});

t('今日实时按本地时区 [00:00,24:00) 汇总逐小时（UTC+8，含今日全天）', () => {
  const start = TZ.dayStartMs('2026-12-13', ZONE);
  const backfillHourly = [];
  for (let h = 0; h < 2; h++) backfillHourly.push({ ts: start + h * HOUR, imp: 1000 + h * 101 });
  const meta = { recent: {}, recentHourly: {}, backfillHourly, todayTrace: {} };
  const r = ED.aggregateTodayLive(meta, {}, NOW, ZONE);
  assert.strictEqual(r.today.date, '2026-12-13');
  assert.strictEqual(r.today.total, 2101, '今日逐小时求和 = 1000+1101');
  assert.strictEqual(r.todayHourly.length, 2);
});

t('昨日已有日度数据时，今日逐小时仍被计入（修复 daily[d] continue 丢数）', () => {
  const start = TZ.dayStartMs('2026-12-13', ZONE);
  const backfillHourly = [{ ts: start, imp: 1500 }, { ts: start + HOUR, imp: 601 }];
  const daily = { '2026-12-13': { imp: 99999, impV: 9 } }; // 日度里今天有个不同的值
  const meta = { recent: {}, recentHourly: {}, backfillHourly, todayTrace: {} };
  const r = ED.aggregateTodayLive(meta, daily, NOW, ZONE);
  assert.strictEqual(r.today.total, 2101, '用逐小时回填求和，不被 daily 的 99999 覆盖');
});

t('UTC 时区回退到 recent 最后一日总量', () => {
  const meta = { recent: { '2026-12-11': 340000, '2026-12-12': 349000 }, recentHourly: {}, backfillHourly: [], todayTrace: {} };
  const r = ED.aggregateTodayLive(meta, {}, Date.parse('2026-12-12T12:00:00Z'), 'UTC');
  assert.strictEqual(r.today.total, 349000);
  assert.strictEqual(r.today.date, '2026-12-12');
});

t('parseOverview 补 backfillHourly（无条件累加，含 daily 已有日期）', () => {
  const sc = require(path.join(ROOT, 'src/earnings-sync-core.js'));
  const json = {
    data: { viewer: { current_time_series: [
      { timestamp: Date.parse('2026-12-12T00:00:00Z'), count: 5000, engagement_type: 'Displayed' },
    ], hourly_backfill: [
      { timestamp: Date.parse('2026-12-12T01:00:00Z'), count: 100, engagement_type: 'Displayed' },
      { timestamp: Date.parse('2026-12-12T02:00:00Z'), count: 200, engagement_type: 'Displayed' },
    ] } },
  };
  const o = sc.parseOverview(json);
  assert.ok(o, '能解析');
  assert.ok(Array.isArray(o.backfillHourly), '有 backfillHourly 字段');
  assert.strictEqual(o.backfillHourly.reduce((s, p) => s + p.imp, 0), 300, '逐小时全量累加（12-12 已在 daily）');
});

t('本期总曝光 = 日度区间合计 + recent 晚于 dataTo 的回填（会增长的部分）', () => {
  const daily = {};
  for (let d = 2; d <= 11; d++) daily['2026-12-' + String(d).padStart(2, '0')] = { imp: 30000, impV: 3000 };
  const pays = [{ date: '2026-12-04', amount: 5 }]; // 触发窗口
  const recent = { '2026-12-12': 5000, '2026-12-13': 9000 };
  const base = ED.earningsEstimate(daily, pays, Date.parse('2026-12-13T01:30:00Z'), null, null, null, '2026-12-18', null);
  const withRecent = ED.earningsEstimate(daily, pays, Date.parse('2026-12-13T01:30:00Z'), null, null, null, '2026-12-18', recent);
  assert.strictEqual(base.recentExtra, 0, '不传 recent 时 extra=0');
  assert.strictEqual(withRecent.recentExtra, 14000, 'recent 两个晚于 dataTo 的日期合计');
  assert.strictEqual(withRecent.imp, base.imp + 14000, '总曝光含今日回填增量');
  assert.strictEqual(withRecent.impV, base.impV, '蓝V曝光不混入未分认证回填');
  assert.strictEqual(withRecent.recentExtraFrom, '2026-12-12', '未分认证起始日');
  assert.strictEqual(withRecent.recentExtraTo, '2026-12-13', '未分认证末日');
  assert.strictEqual(base.recentExtraFrom, null, '无回填时日期为空');
  // recent 含 daily 已有日期时不重复计入（dataTo 取 ew.lastKey）
  const dup = ED.earningsEstimate(daily, pays, Date.parse('2026-12-13T01:30:00Z'), null, null, null, '2026-12-18',
    { '2026-12-11': 7777, '2026-12-13': 9000 });
  assert.strictEqual(dup.recentExtra, 9000, 'daily 已有日期不重复加');
});

t('manifest 与 options.html 都加载 earnings-tz.js', () => {
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const scripts = mf.content_scripts.reduce((a, c) => a.concat(c.js || []), []);
  assert.ok(scripts.includes('src/earnings-tz.js'), 'content_scripts 含 tz');
  const idx = scripts.indexOf('src/earnings-tz.js');
  assert.ok(idx < scripts.indexOf('src/earnings-dashboard-core.js'), 'tz 在 dashboard-core 之前');
  const html = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8');
  assert.ok(html.indexOf('earnings-tz.js') < html.indexOf('earnings-dashboard-core.js'), 'options 里顺序正确');
});

console.log('\n=== v1.9.203 专项：' + pass.length + ' 通过 / 0 失败 ===');
