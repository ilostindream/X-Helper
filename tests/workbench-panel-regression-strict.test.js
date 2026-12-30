'use strict';
/* 第二十五轮 D 区（主面板渲染）对齐商店版 0.1.26。
 * 出处：原版 src/content/view.js render/renderTrend/renderTop/renderSkeleton/
 * renderPayoutCountdown/renderSince 对应行（见各断言注释）。只改 workbench.js。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };

// 子视图/锁定态 chrome 显隐 view.js:5647 inSubView、5711-5712 showTabs、5740 panelActions
ok(!wb.includes('shareBannerEl'), '分享横幅已删（Stone 2026-12-22）');

// 占比条 share=null 不挂 0% view.js:1820-1822；去灰轨道保留（不改 CSS）
ok(!wb.includes("const pctTxt = verifiedOk ? Math.round(r * 100)"), '旧 0% 标签已清');

// 今日实时：单卡整行 view.js:1300-1343；sharePct=null 不挂百分比 view.js:1325-1330
ok(!wb.includes('Math.round((live.share || 0) * 100)'), '旧 (0%) 已清');

// 爆款榜正文全文 view.js:2308-2315；筛选 aria-pressed；公式 busy inert view.js:2349-2352