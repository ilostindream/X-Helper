/* v1.9.166：评论巡检间隔与每日上限 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');
const NOW = Date.UTC(2026, 11, 12, 6, 0, 0);
const base = { replyReviewAuto: true, replyReviewIntervalMinutes: 60, replyReviewDailyLimit: 4 };

t('旧存档缺字段时默认每小时、每天 4 次', () => {
  eq(R.normInterval(undefined), 60, '默认间隔');
  eq(R.normDailyLimit(undefined), 4, '默认上限');
  eq(R.canPeek({}, {}, NOW, '2026-12-12'), true, '旧设置可巡检');
});

t('巡检间隔按分钟严格执行', () => {
  // 频率对齐原版 PEEK_PROFILES：normal 冷却 60 分钟，设置只能收紧不能放宽
  const s = Object.assign({}, base, { replyReviewIntervalMinutes: 15 });
  eq(R.canPeek({ lastPeekAt: NOW - 59 * 60000 }, s, NOW, '2026-12-12'), false, '59 分钟不触发');
  eq(R.canPeek({ lastPeekAt: NOW - 60 * 60000 }, s, NOW, '2026-12-12'), true, '60 分钟触发');
  eq(R.canPeek({ lastPeekAt: NOW - 119 * 60000 }, Object.assign({}, base, { replyReviewIntervalMinutes: 120 }), NOW, '2026-12-12'), false, '设置收紧到 120 分钟生效');
  eq(R.canPeek({ lastPeekAt: NOW - 120 * 60000 }, Object.assign({}, base, { replyReviewIntervalMinutes: 120 }), NOW, '2026-12-12'), true, '120 分钟触发');
});

t('达到每日上限后不再巡检，次日恢复', () => {
  const s = Object.assign({}, base, { replyReviewDailyLimit: 2 });
  eq(R.canPeek({ peekDay: '2026-12-12', peekCount: 2 }, s, NOW, '2026-12-12'), false, '当日达上限');
  eq(R.canPeek({ peekDay: '2026-12-11', peekCount: 2 }, s, NOW, '2026-12-12'), true, '次日恢复');
});

t('自动关闭与今日免打扰优先于频率设置', () => {
  eq(R.canPeek({}, Object.assign({}, base, { replyReviewAuto: false }), NOW, '2026-12-12'), false, '关闭不触发');
  eq(R.canPeek({ mutedUntil: NOW + 1 }, base, NOW, '2026-12-12'), false, '免打扰不触发');
  eq(R.canPeek({ mutedUntil: NOW - 1 }, base, NOW, '2026-12-12'), true, '免打扰过期');
});

t('非法频率回退安全默认值', () => {
  eq(R.normInterval(7), 60, '非法间隔');
  eq(R.normDailyLimit(99), 4, '非法上限');
});

t('设置页绑定两个频率控件并回填存档', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');
  const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8');
  assert.ok(html.includes('id="rvInterval"') && html.includes('id="rvDailyLimit"'));
  assert.ok(js.includes("'rvInterval','rvDailyLimit'"));
  assert.ok(js.includes("$('rvInterval')") && js.includes("$('rvDailyLimit')"));
  assert.ok(settings.includes('replyReviewIntervalMinutes: 60') && settings.includes('replyReviewDailyLimit: 4'));
});

t('页面频控委托纯函数并保留每日计数', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/reply-review.js'), 'utf8');
  assert.ok(src.includes('R.canPeek(state, settings, now, dayKey(now))'));
  assert.ok(src.includes('state.peekCount = state.peekDay === today ? (state.peekCount || 0) + 1 : 1'));
});

t('设置归一化与核心导出使用同一组白名单', () => {
  const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8');
  assert.ok(settings.includes('[15, 30, 60, 120, 240, 360]'));
  assert.ok(settings.includes('[1, 2, 4, 6, 12]'));
  eq(R.INTERVAL_OPTIONS.join(','), '15,30,60,120,240,360', '间隔白名单');
  eq(R.DAILY_LIMIT_OPTIONS.join(','), '1,2,4,6,12', '上限白名单');
});

console.log('\n' + pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
