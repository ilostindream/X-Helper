const fs = require('fs'); const assert = require('assert');
const C = require('../src/workbench-core.js');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const M = 60000, T = 1000000000000;

// 周期数值对齐原版：15 分钟自动、30 秒检查、18 秒超时、失败 60 秒重试
ok(C.HOT_AUTO_INTERVAL_MS === 15 * M, 'auto interval 15min');
ok(C.HOT_AUTO_CHECK_MS === 30000, 'check every 30s');
ok(C.HOT_SYNC_TIMEOUT_MS === 18000, 'sync timeout 18s');
ok(C.HOT_RETRY_MS === 60000, 'retry 60s');

// 到点判定：距 max(上次自动同步, 池更新) 满 15 分钟
ok(!C.hotAutoDue({ now: T, lastAutoSyncAt: T - 14 * M, updatedAt: 0, hasTemplate: true }), '14min not due');
ok(C.hotAutoDue({ now: T, lastAutoSyncAt: T - 15 * M, updatedAt: 0, hasTemplate: true }), '15min due');
ok(!C.hotAutoDue({ now: T, lastAutoSyncAt: T - 60 * M, updatedAt: T - 1 * M, hasTemplate: true }), 'passive pool update postpones');
ok(C.hotAutoDue({ now: T, lastAutoSyncAt: 0, updatedAt: T - 15 * M, hasTemplate: true }), 'pool stale 15min due');
// 首刷：热点页无当前帖立即触发，无模板也触发；非首刷无模板不触发
ok(C.hotAutoDue({ now: T, first: true, hasTemplate: false, lastAutoSyncAt: T, updatedAt: T }), 'first triggers even without template');
ok(!C.hotAutoDue({ now: T, first: false, hasTemplate: false, lastAutoSyncAt: 0, updatedAt: 0 }), 'no template no auto');
// 守卫：不可见/限流/设置打开/同步中/重试未到都不触发
ok(!C.hotAutoDue({ now: T, first: true, visible: false }), 'hidden no');
ok(!C.hotAutoDue({ now: T, first: true, rateLimited: true }), 'rate limited no');
ok(!C.hotAutoDue({ now: T, first: true, settingsOpen: true }), 'settings open no');
ok(!C.hotAutoDue({ now: T, first: true, syncing: true }), 'syncing no');
ok(!C.hotAutoDue({ now: T, first: true, retryAt: T + 1 }), 'retry pending no');
// 间隔设置选项：5/10/15/30 生效，非法回落 15
ok(C.hotAutoDue({ now: T, lastAutoSyncAt: T - 5 * M, hasTemplate: true, intervalMin: 5 }), '5min option due');
ok(!C.hotAutoDue({ now: T, lastAutoSyncAt: T - 5 * M, hasTemplate: true, intervalMin: 10 }), '10min option not due at 5');
ok(!C.hotAutoDue({ now: T, lastAutoSyncAt: T - 14 * M, hasTemplate: true, intervalMin: 7 }), 'invalid interval falls back 15');
ok(C.hotAutoDue({ now: T, lastAutoSyncAt: T - 30 * M, hasTemplate: true, intervalMin: 30 }), '30min option due');

// 重试：普通失败 60 秒；429 按重置钳制 [60s,30min]，无重置默认 15 分钟
ok(C.hotRetryAt({ now: T }) === T + 60000, 'plain retry 60s');
ok(C.hotRetryAt({ now: T, status: 429 }) === T + 15 * M, '429 no reset +15min');
ok(C.hotRetryAt({ now: T, status: 429, rateResetSec: (T + 5 * M) / 1000 }) === T + 5 * M, '429 reset honored');
ok(C.hotRetryAt({ now: T, status: 429, rateResetSec: (T + 90 * M) / 1000 }) === T + 30 * M, '429 reset capped 30min');
ok(C.hotRetryAt({ now: T, status: 429, rateResetSec: (T - M) / 1000 }) === T + 60000, '429 reset floor 60s');

// 接线：30 秒检查 + 热点页首刷 1.5 秒 + 18 秒超时 + 设置选项
ok(wb.includes('}, C.HOT_AUTO_CHECK_MS);'), 'check timer 30s const');
ok(wb.includes("if (tab === 'hot') setTimeout(() => hotSyncOnce(false), 1500);"), 'initial check 1.5s on hot tab');
ok(wb.includes('}, C.HOT_SYNC_TIMEOUT_MS);'), 'timeout 18s const');
ok(wb.includes('C.hotAutoDue({'), 'due via core helper');
ok(wb.includes('intervalMin: st.hotSyncIntervalMin'), 'interval setting wired');
ok(wb.includes("intervalRow('set-hotmin'"), 'interval option buttons');
ok(wb.includes("intervalRow('set-hotmin', d.hotSyncIntervalMin, [5, 10, 15, 30])"), 'interval options 5/10/15/30');
ok(wb.includes("setToggle('hotAutoSync', '热点自动刷新'"), 'auto toggle in panel settings');
ok(wb.includes("['hotSyncIntervalMin', pickNum([5, 10, 15, 30], 15), ns.hotSyncIntervalMin]"), 'draft interval normalized default 15');

// 动效接线：雷达盘图标、负延迟、成功勾选、行捕获/入场/位移/数值滚动
ok(wb.includes('xwb-radar-dial'), 'scanner dial icon');
ok(!wb.includes("ic('bench') + t('刷新中')"), 'old static bench icon gone');
ok(wb.includes('--xwb-radar-delay:'), 'negative delay var rendered');
ok(wb.includes('captureHotRows()') && wb.includes('applyHotReveal()'), 'capture/reveal wired');
ok(wb.includes('data-hot-id='), 'rows carry hot id');
ok(wb.includes('xwb-vel-num') && wb.includes('xwb-radar-view-count'), 'metric value classes'); // 0.1.45 radar-motion fields 改浏览量计数（原 xwb-radar-eng 互动%行已由浏览量徽章取代）

// 动效数值对齐原版
[['xwb-spin .95s linear', 'dial spin .95s'], ['xwb-radar-sweep 1.04s ease-in-out', 'scan sweep 1.04s'],
 ['xwb-radar-wash .96s ease-out', 'list wash .96s'], ['xwb-radar-done 1.6s ease', 'success 1.6s'],
 ['xwb-radar-in .46s cubic-bezier(.2,.7,.22,1)', 'enter .46s'], ['xwb-radar-highlight 1.45s ease-out', 'highlight 1.45s'],
 ['xwb-radar-shift .46s cubic-bezier(.2,.7,.22,1)', 'move .46s'], ['xwb-radar-number .38s ease-out', 'number roll .38s'],
 ['xwb-radar-metric 1.15s ease-out', 'metric glow 1.15s'], ['transform:scale(.96)', 'button active scale'],
 ['translateX(-32%)', 'sweep end -32%'], ['prefers-reduced-motion:reduce', 'reduced motion guard'],
 ['prefers-reduced-motion:no-preference', 'motion only when allowed']].forEach(([s2, m]) => ok(css.includes(s2), m));

// 三语：新设置文案英/日齐全
['热点自动刷新', '每隔一段时间自动刷新热点', '热点自动刷新间隔', '每隔一段时间自动刷新热点，默认 15 分钟']
  .forEach((k) => ok((i18n.split('"' + k + '":').length - 1) === 2, 'i18n en+ja ' + k));

console.log('gapfill66 ' + n + '/' + n);
