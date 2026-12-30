'use strict';
/* 第二十八轮 D 区（主面板）对齐商店版 0.1.26：文案逐字/空态/busy/悬浮/数值拼接。
 * 出处：原版 src/content/view.js、studio-view.js、studio-actions.js 对应行（见各断言注释）。
 * 只改 src/workbench.js；earnings-ui/benchmarks-ui 扫过无新增差异（见报告残差）。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };

// 日期引用三态 view.js:902-906（词典未收录，英/日不裸露中文）
ok(!wb.includes("t(range.kind === 'verified' ? '已选好日期"), '日期引用不再走词典');
// 转粉率 view.js:1598