/* 商店版 0.1.26 第十七轮 A 区：CSS 数值/动效遗漏。
 * 方法：原版内嵌 CSS 逐选择器映射比对（xwb-→裸名、xf-→cp-、xexp-→exp-）
 * + JS 用类无 CSS 全扫 + 括号平衡/孤儿声明扫 + @media 被后置基础规则压死扫
 * + 深色 hover/focus 压死扫 + @keyframes 归一全比 + 未定义变量扫。
 * 真遗漏：enrolled-badge/vi-ai-tag 两类全无样式、period-link hover/focus 与
 * 深色箭头缺失、tz-trigger hover、metric-x 深色 focus、coarse 16px 被压死、
 * options 深色 scrollbar/nav hover 被压死、两处无效 CSS 残骸。只改 CSS。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'), opt = read('options.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：enrolled-badge 对齐原版 status-badge.is-active + 深色', () => {
  has(wb, '.xwb-enrolled-badge{display:inline-flex;align-items:center;flex:none;gap:2px;padding:0 5px;border-radius:9px;font-size:10.5px;line-height:17px;font-weight:600;white-space:nowrap;color:#006e4a;background:#def7ee}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-enrolled-badge{color:#41dba5;background:#143b30}');
});

ok('workbench：vi-ai-tag 对齐原版 ins-ai-tag + vi-head 靠右 + 深色', () => {
  has(wb, '.xwb-vi-ai-tag{flex:none;margin-left:auto;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;line-height:15px;font-style:normal;cursor:help;background:rgba(29,155,240,.12);color:var(--blue)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-vi-ai-tag{background:rgba(29,155,240,.2);color:#5bc0ff}');
});

ok('workbench：period-link hover/focus + 箭头明暗色（原版 styles.js .period-link）', () => {
  has(wb, '.period-link:is(:hover,:focus-visible){background:rgba(29,155,240,.18);text-decoration:underline;text-underline-offset:2px}');
  has(wb, '.period-link svg{stroke:#76c8ff}');
  has(wb, 'html[data-xam-theme="dark"] .period-link svg{stroke:#167fbc}');
});

ok('workbench：tz-trigger hover / metric-x 深色 focus / coarse 16px 重申', () => {
  has(wb, '.xwb-tz-trigger:hover:not(.open){border-color:#b9cad3}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-metric-x:focus-visible{background:#202327;color:#1d9bf0}');
  has(wb, '@media (pointer:coarse){.xwb-root .xwb-bmcardedit textarea{font-size:16px}}');
});

ok('无效 CSS 残骸清除：workbench 孤儿粒子声明 / front stray }', () => {
  assert.ok(!wb.includes('xwb-particle-inflow'), '孤儿粒子 keyframes/声明应删');
  assert.ok(!/opacity:0;animation:xwb-particle/.test(wb), '孤儿声明应删');
  assert.ok(!xf.includes('scale(1.36) rotate(28deg);opacity:1}}}'), 'hs-st-burst 多余 } 应删');
  has(xf, '@keyframes hs-st-burst{0%,100%{transform:scale(.92) rotate(0deg);opacity:.82}50%{transform:scale(1.36) rotate(28deg);opacity:1}}');
});

ok('options：深色 scrollbar/nav hover 重申（文件头 media 被后置浅色压死）', () => {
  const tail = opt.slice(opt.lastIndexOf('第十七轮'));
  has(tail, 'body{scrollbar-color:#38444d transparent}');
  has(tail, 'body::-webkit-scrollbar-thumb{background:#38444d}');
  has(tail, '#nav a:not(.on):hover{background:#202327}');
});

ok('全 CSS 括号平衡（无 stray } / 未闭合）', () => {
  for (const f of fs.readdirSync('src').filter((x) => x.endsWith('.css'))) {
    let s = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
    let depth = 0;
    for (const ch of s) {
      if (ch === '{') depth++;
      if (ch === '}') { depth--; assert.ok(depth >= 0, f + ' stray }'); }
    }
    assert.strictEqual(depth, 0, f + ' depth=' + depth);
  }
});

ok('比例条去灰保留：rbar-track 透明不回灰', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;');
  assert.ok(!/\.xwb-rbar-track\{[^}]*background:#cfd9de/.test(wb), 'rbar-track 不得灰底');
});

console.log(`\nround17_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
