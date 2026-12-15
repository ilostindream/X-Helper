'use strict';
/* gapfill63：距收益发放贴纸右下角翻页角（纯 CSS 自绘，无图片资产） */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 贴纸本体不变：64×44、倾斜、overflow:hidden 收住翻角
ok(css.includes('.xwb-paycal{position:absolute;top:0;right:10px'), '贴纸压角');
ok(css.includes('width:max-content;height:42px') && css.includes('overflow:hidden'), '贴纸尺寸与裁剪');
ok(css.includes('transform:rotate(15deg) skewX(-2deg)'), '贴纸倾斜');
// 翻角页背：右下 12px 三角、浅蓝渐变（页背受光面），不遮天数
ok(css.includes('.xwb-paycal::after{content:"";position:absolute;left:0;bottom:0;width:12px;height:6px'), '翻角定位尺寸');
ok(css.includes('background:linear-gradient(33deg,#afc4e1'), '翻角页背渐变');
ok(css.includes('clip-path:polygon(100% 0,0 100%,100% 100%)'), '翻角三角裁剪');
// 折痕阴影：略大三角上左偏移+模糊，落在折线外侧
ok(css.includes('.xwb-paycal::before{content:"";position:absolute;right:0;bottom:0;width:14px;height:14px'), '折痕阴影定位');
ok(css.includes('transform:translate(-2px,-2px);filter:blur(1.5px)'), '折痕阴影偏移模糊');
// 纯装饰：不挡悬浮/点击，不新增文案，markup 与悬浮面板入口不变
ok((css.match(/\.xwb-paycal::(?:before|after)\{[^}]*pointer-events:none/g) || []).length === 2, '翻角不挡交互');
ok(wb.includes('class="xwb-paycal" data-xwb-tip="payout-count"'), '悬浮面板入口不变');
ok(!/xwb-paycal::(?:before|after)\{[^}]*url\(/.test(css), '翻角无图片资产');
console.log('gapfill63 ' + n + '/' + n);
