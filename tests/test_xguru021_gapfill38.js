'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const C = require('../src/workbench-core.js');
const wb = fs.readFileSync(path.join(__dirname, '../src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../src/workbench.css'), 'utf8');
const i18n = fs.readFileSync(path.join(__dirname, '../src/i18n-core.js'), 'utf8');

// weekAgoRows：整行回溯 7 天，跨月正确，缺失 null 不编造
const all = [
  { key: '2026-12-08', views: 37432, verified: 5696 },
  { key: '2026-11-24', views: 1000, verified: 100, share: 0.12 }
];
const rows = C.weekAgoRows([{ key: '2026-12-15' }, { key: '2026-12-01' }, { key: '2026-12-16' }, { key: 'bad' }], all);
assert.strictEqual(rows[0].key, '2026-12-08');
assert.strictEqual(rows[0].views, 37432);
assert.strictEqual(rows[0].verified, 5696);
assert.ok(Math.abs(rows[0].share - 5696 / 37432) < 1e-9);
assert.strictEqual(rows[1].key, '2026-11-24');
assert.strictEqual(rows[1].share, 0.12, '已有 share 优先');
assert.strictEqual(rows[2], null, '缺失不编造');
assert.strictEqual(rows[3], null, '坏日期 null');
// 截图口径：31.5% vs 15.2% 差 +16.3 个百分点
assert.strictEqual(((0.315 - 0.152) * 100).toFixed(1), '16.3');
// 接线：大字差、双列三行、来源、Top5
for (const k of ['xwb-tip-delta', 'xwb-sw-compare', "个百分点 · 相比 7 天前", "vs. 7 days ago",
  "t('X 数据分析 · 概览')", "Posts that day", 'C.weekAgoRows(series']) {
  assert.ok(wb.includes(k), k);
}
assert.ok(css.includes('.xwb-tip-delta b{font-size:21px'), 'delta css');
for (const k of ['相比 7 天前', '来源 X 数据分析 · 概览', '各日帖子按累计曝光排序，数据来自 X 数据分析「内容」。']) {
  assert.strictEqual(i18n.split('"' + k + '":').length - 1, 2, '三语键 ' + k);
}
console.log('gapfill38 ok');

// 审计轮：计数整万/进位、未来时间、无效日、locale 解析、dayStart 午夜不存在
const T = (() => { const g = {}; require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '../src/text-core.js'), 'utf8'), { window: g, console }); return g.XAM.Text; })();
assert.strictEqual(T.count(10000, 'en', { precise: true, upperK: true }), '10K');
assert.strictEqual(T.count(100000, 'en', { precise: true, upperK: true }), '100K');
assert.strictEqual(T.count(999950000, 'en'), '999.9M');
assert.strictEqual(T.count(99999999, 'zh', { precise: true }), '9999.9万');
assert.strictEqual(T.velocity(999999999), '999M/h', '流速不设 B 档（对齐 XGuru formatVelocity）');
assert.strictEqual(T.count(-0.4), '0');
assert.strictEqual(C.ago(Date.now() + 86400000, Date.now(), 'zh'), '—');
assert.strictEqual(C.money(-0.001), '$0.00');
const TZ = require('../src/earnings-tz.js');
assert.strictEqual(TZ.dayKey(TZ.dayStartMs('2026-03-08', 'America/Havana'), 'America/Havana'), '2026-03-08');
const B = (() => { const g = { window: {} }; require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '../src/bridge-core.js'), 'utf8'), g); return g.window.XAM.BridgeCore; })();
if (B && B.parseXCount) {
  assert.strictEqual(B.parseXCount('12.345'), 12345);
  assert.strictEqual(B.parseXCount('1,2万'), 12000);
  assert.strictEqual(B.parseXCount('1.2億'), 120000000);
  assert.strictEqual(B.parseXCount('1,234'), 1234);
}
console.log('gapfill38 audit ok');
const wbSrc = fs.readFileSync(path.join(__dirname, '../src/workbench.js'), 'utf8');
assert.ok(wbSrc.includes("t('认证账号')") && wbSrc.includes('xwb-scribe-bubble'), '头部徽章+精灵气泡');
assert.ok(wbSrc.includes("t('已赚')") && wbSrc.includes('C.money(amt, 0)'), '图例已赚+金额取整');
const setSrc = fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8');
assert.ok(setSrc.includes('读失败禁止整包写回') && setSrc.includes('写失败不做对账重试'), 'settings 错误处理');
assert.ok(fs.readFileSync(path.join(__dirname, '../src/content.js'), 'utf8').includes("cleared ? 'sent' : 'unknown'"), '发送确认');
console.log('gapfill38 header ok');
