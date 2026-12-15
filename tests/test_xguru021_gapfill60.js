'use strict';
/* gapfill60：精灵菜单两项对齐 + 海报无残留 + 收益柱悬浮图标 */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const mi = wb.indexOf('小精灵菜单'); const menu = wb.slice(mi, mi + 700);
ok(menu.includes("t('帮我写稿')") && menu.includes("t('帮我分析')"), '菜单两项');
ok(!menu.includes('生成海报') && !wb.includes('makePoster') && !wb.includes('xam-make-poster'), '海报无残留');
ok(css.includes('.xwb-spirit-menu{position:absolute;right:58px') && css.includes('border-radius:14px') && css.includes('font-size:13px'), '菜单尺寸圆角');
ok(css.includes('justify-content:flex-start') && css.includes('.xwb-spirit-menu svg{width:16px'), '菜单左对齐图标');
ok(wb.includes('TIP_WALLET') && wb.includes('TIP_CAL'), '柱悬浮图标定义');
ok(wb.includes('xwb-est-mascot') && wb.includes('renderEstInfo()'), '柱悬浮精灵金币图标');
console.log('gapfill60 ' + n + '/' + n);
