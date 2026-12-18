'use strict';
/* gapfill60：精灵菜单两项对齐 + 海报无残留 + 收益柱悬浮图标 */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const mi = wb.indexOf('小精灵菜单'); const menu = wb.slice(mi, mi + 700);
ok(menu.includes("t('帮我写稿')") && menu.includes("t('帮我分析')"), '菜单两项');
ok(!menu.includes('生成海报') && !wb.includes('makePoster') && !wb.includes('xam-make-poster'), '海报无残留');
ok(css.includes('position:fixed;z-index:10;pointer-events:auto;display:flex;flex-direction:column') && css.includes('padding:1px 4px;border-radius:10px') && css.includes('font-size:12px;font-weight:600'), '菜单尺寸圆角字号对齐原版');
ok(css.includes('.xwb-spirit-menu button{display:flex;align-items:center;justify-content:center;gap:5px;padding:4px 3px') && css.includes('.xwb-spirit-menu svg{width:14px;height:14px'), '菜单居中按钮图标对齐原版');
ok(!wb.includes('TIP_WALLET') && !wb.includes('TIP_CAL'), 'v1.9.260 tip 标题行无图标（原版仅 .tt）');
ok(!wb.includes('xwb-est-mascot') && wb.includes('renderEstInfo()'), 'v1.9.260 tip 无大数字头+吉祥物（原版仅 .tt）');
console.log('gapfill60 ' + n + '/' + n);
