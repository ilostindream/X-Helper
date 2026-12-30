'use strict';
/* 第三十四轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js。
 * 出处：原版 src/content/studio-view.js、studio-actions.js、view.js、
 * voice-avatars.js、gallery.js 对应行（见各断言注释）。
 * 未碰 CSS/core/content/设置/i18n 词典；保留项：迷你卡三格、比例条去灰（CSS 未动）；
 * 无服务端/Grok 生图/媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };

// --- 学习日历全部记录展开（studio-view.js:124-149 / studio-actions.js:180-183,228-232）---