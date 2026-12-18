'use strict';
/* 第二十七轮 D 区（主面板）对齐商店版 0.1.26：悬浮标题/英文逐字/跳转参数/缺数。
 * 出处：原版 src/content/view.js、studio-view.js、main.js 对应行（见各断言注释）。
 * 只改 src/workbench.js、src/earnings-ui.js；benchmarks-ui/share-poster 扫过无差异。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const eu = fs.readFileSync('src/earnings-ui.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 60));

// 占比悬浮大字标题 view.js:1407-1411（持平/百分点单复数）
has("'Verified share vs. 7 days ago'", '持平标题英文');
has("(Math.abs(delta).toFixed(1) === '1.0' ? 'percentage point' : 'percentage points') + ' vs. 7 days ago'", '百分点单复数');
// 当日排行标题/计数 view.js:1426-1429
ok((wb.match(/'Posts that day'/g) || []).length === 1, '当日发帖曝光排行配对列英文一处 view.js:1427');
ok((wb.match(/'Posts published this day'/g) || []).length === 1, '当日排行无配对空态英文 view.js:1445（第32轮修正）');
has("'Top 5 of ' + total", 'Top 5 of N');
has("total + ' ' + (total === 1 ? 'post' : 'posts')", 'N post(s) 单复数');
ok(!wb.includes("t('当日发帖曝光排行')"), '当日排行不再走词典旧英文');
// 公式 loading / 排序段 view.js:2242/2277
has("'Scholar Spirit is distilling your formula…'", '博士小精灵英文');
has("L3('互动率', 'Eng. rate'", '排序段 Eng. rate');
// 倒计时 aria/value/note view.js:1738-1749/1758 + fmtRange:132
has("'Next rewards payout in ' + days + 'd'", '倒计时 aria 英文');
has("value: L3(days + ' 天', days + 'd', days + ' 日')", '倒计时 value 无空格 d');
has("'Views from ' + day(cyc.from) + ' – ' + day(addDaysStr(cyc.to, -1))", '对应曝光期英文注脚');
has("'对应曝光期 ' + day(cyc.from) + ' ～ '", '对应曝光期中文全角波浪');
// 新手引导副文案 view.js:3613 + Premium 跳转参数 view.js:740
has("'For X Premium (Blue) accounts. Open each once to sync every 3 min'", '引导副文案英文');
ok(!wb.includes('https://x.com/i/premium_sign_up"'), 'Premium 链接带 referring_page');
has('premium_sign_up?referring_page=analytics', 'Premium 参数');
// 巡检分身 chip / 对标副行 / 黑名单空态 view.js:4775/4689/6314
has("L3('我的风格', 'My Voice'", '巡检我的风格英文');
has("L3('待拉取', 'Tap to load'", '对标列表副行待拉取英文');
has("'No blocked accounts yet. Blocked bots and spam accounts are skipped automatically.'", '黑名单空态英文');
// 工作室 studio-view.js:79/81/104/135
has("'Additional preferences'", '补充偏好英文');
has("'Anything else to follow or avoid?'", '补充偏好占位英文');
has("'Only for this voice. Shared with your AI when drafting'", '范围说明英文');
has("'No activity that day'", '学习空日英文');
// 收益庆祝缺数 main.js:543 total ?? null，不假装 $0
ok(eu.includes('payouts.length ? Math.round(payouts.reduce') && eu.includes(': null;'), 'totalEarned 缺数 null');

console.log('round27-d-panel: ' + pass + ' passed');
