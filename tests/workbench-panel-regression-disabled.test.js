'use strict';
/* 第四十轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js/css。
 * 扫法：view.js/main.js 文案/aria/title/placeholder、disabled、数值格式化、
 * 悬浮/点击逐项比对。出处：原版 view.js:3034-3049/3811-3823、
 * styles.js:5008-5026。保留项未动：迷你卡三格；服务端/Grok 生图不做。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));
const hasCss = (s, msg) => ok(css.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- Grok 额度盒（view.js:3034-3049 / styles.js:5008-5026）---
has("const tier = [[15, ' is-low'], [30, ' is-warn']].find(([cap]) => rem <= cap);",
  '额度条三态阈值 0/≤15/≤30');
has('xwb-elig-track xwb-gq-bar', '额度条专用类（block 5px，此前 inline span 高度失效）');
has("L3('本周剩余 <b>' + rem + '%</b>', '<b>' + rem + '%</b> left this week'",
  '剩余百分比加粗（view.js:3035-3036）');
has('class="xwb-gq-refresh', '刷新为圆形图标钮类');
ok(/data-act="refresh-grok-quota"[^>]*>↻<\/button>/.test(wb), '刷新钮内容 ↻（view.js:3046）');
ok(!wb.includes('xwb-patrol-more\' + (grokQuotaBusy'), '旧文字刷新钮已除');
has("xwb-gq-hint' + hint[0]", '用尽提示 is-low 红字'); has("[' is-low', L3('本周额度已用尽", '用尽提示分档');
hasCss('.xwb-gq-bar{display:block;height:5px;background:var(--line)', '额度条 5px block');
hasCss('.xwb-gq-bar.is-warn i{background:#f59e0b}', 'warn 条色 #f59e0b');
hasCss('.xwb-gq-bar.is-low i,.xwb-gq-bar.is-empty i{background:var(--bad)}', 'low/empty 条色 --bad');
hasCss('.xwb-gq-refresh{width:19px;height:19px;border-radius:50%', '刷新钮 19px 圆形');
hasCss('.xwb-gq-refresh.is-busy{opacity:.6;animation:xwb-spin .9s linear infinite}', '刷新 busy 旋转 .9s');
hasCss('.xwb-gq-hint.is-low{color:var(--bad);font-weight:600}', '提示 is-low 红字 600');

// --- 面板流速徽章数值（view.js:3811-3816 fmtVelocity，恒一位小数）---
// 同 fixture 跑原版公式与咱们 panelVelocityText，逐值对照
const m = wb.match(/const panelVelocityText = \(v\) => \{[\s\S]*?\n  \};/);
ok(!!m, 'panelVelocityText 存在');
const panelVelocityText = eval('(' + m[0].replace('const panelVelocityText = ', '').replace(/;$/, '') + ')');
const truncScale1 = (n, unit) => { // 原版 view.js:51-55
  const sign = n < 0 ? '-' : '';
  const tenths = Math.floor((Math.abs(n) + 1e-9) / (unit / 10));
  return (tenths > 0 ? sign : '') + (tenths / 10).toFixed(1);
};
const fmtVelocity = (v) => { // 原版 view.js:3811-3816
  if (!Number.isFinite(v) || v <= 0) return '0/h';
  if (v >= 1000000) return truncScale1(v, 1000000) + 'M/h';
  if (v >= 1000) return truncScale1(v, 1000) + 'k/h';
  return Math.floor(v) + '/h';
};
for (const v of [0, -5, NaN, 1, 999, 999.9, 1000, 2000, 2800, 9999, 10000, 10999, 100000, 930100, 999999, 1000000, 2200000, 12345678]) {
  assert.strictEqual(panelVelocityText(v), fmtVelocity(v), '流速 ' + v);
  pass++;
}
assert.strictEqual(panelVelocityText(10000), '10.0k/h'); pass++;
assert.strictEqual(panelVelocityText(930100), '930.1k/h'); pass++;
ok((wb.match(/panelVelocityText\(/g) || []).length === 4, '面板三徽章+悬浮卡 value 四处统一');
ok(!wb.includes('C.velocityText('), '面板不再借信息流去 .0 口径');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("t('今日涨粉')", '迷你卡三格无焦虑-今日涨粉');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');
ok(!wb.includes('一键 X 发布'), '一键发布未移植');

console.log('round40-d-panel: ' + pass + ' passed');
