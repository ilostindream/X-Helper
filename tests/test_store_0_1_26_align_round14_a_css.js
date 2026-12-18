/* 商店版 0.1.26 第十四轮 A 区：CSS 数值/动效/悬浮遗漏。
 * 方法：原版全部 JS 内嵌 CSS 逐选择器映射比对（xwb-→裸名、xf-→cp-、
 * xsp-→share.js 裸名）+ hover/focus/active 全扫 + .wrap.dark 深色扫 +
 * @keyframes 归一全比 + media/container 特异性压死扫。
 * 本轮真遗漏：深色基础规则（html[data-xam-theme=dark] 前缀）特异性高于
 * 浅色 hover，致深色悬浮失效一簇；rg-cards 窄屏 media 未加根作用域被
 * ID 基础规则压死。只改 CSS：workbench/ai-sprite-front/reply-review/
 * popup/onboarding-spotlight。比例条去灰保留不改回。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'),
  rv = read('reply-review.css'), pop = read('popup.css'), ob = read('onboarding-spotlight.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：深色 topicrow/hitgo hover 对齐 ins-topic-btn/ins-topic-go', () => {
  has(wb, 'html[data-xam-theme="dark"] .xwb-topicrow:hover{background:rgba(29,155,240,.14)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-topicrow .xwb-hitgo{background:rgba(29,155,240,.18);color:#5bc0ff}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-topicrow:hover .xwb-hitgo');
});

ok('workbench：深色 probadge/foot-rate/chip-xs hover 对齐原版', () => {
  has(wb, 'html[data-xam-theme="dark"] .xwb-card .xwb-probadge:hover,html[data-xam-theme="dark"] .xwb-probadge:hover{background:rgba(245,179,1,.24)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-foot-chip.xwb-foot-rate:hover{background:rgba(29,155,240,.18);box-shadow:inset 0 0 0 1px rgba(29,155,240,.45)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-chip-xs:hover,html[data-xam-theme="dark"] .xwb-pick .xwb-chip-xs:hover{border-color:var(--blue);color:var(--blue)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-chip-xs.pri:hover');
});

ok('workbench：ask-hist 当前项背景对齐 an-history-row aria-current', () => {
  has(wb, '.xwb-ask-hist[aria-current="true"]{background:var(--soft,#f7f9f9)}');
});

ok('ai-sprite-front：深色 chip-xs hover + card-editor focus 对齐原版', () => {
  has(xf, 'html[data-xam-theme="dark"] .xf-chip-xs:hover{border-color:var(--xf-blue);color:var(--xf-blue)}');
  has(xf, 'html[data-xam-theme="dark"] .xf-chip-xs.pri:hover{background:rgba(29,155,240,.2)}');
  has(xf, '.xf-card-editor textarea:focus{outline:none;border-color:var(--xf-blue)}');
});

ok('reply-review：rg-cards 窄屏 media 加根作用域（原版 1240/1000/760/520）', () => {
  has(rv, '@media (max-width: 1240px) { #xam-rv-root .rg-cards { grid-template-columns: repeat(4, minmax(0, 1fr)); } }');
  has(rv, '@media (max-width: 1000px) { #xam-rv-root .rg-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }');
  has(rv, '@media (max-width: 760px) { #xam-rv-root .rg-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } }');
  has(rv, '@media (max-width: 520px) { #xam-rv-root .rg-cards { grid-template-columns: 1fr; } }');
  assert.ok(!/@media \(max-width: \d+px\) \{ \.rg-cards/.test(rv), '未作用域 rg-cards media 已清');
});

ok('reply-review：深色 chip-xs hover / editor focus 恢复', () => {
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .chip-xs:hover{border-color:var(--blue);color:var(--blue)}');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .chip-xs.pri:hover{background:rgba(29,155,240,.2)}');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .xam-rv-editor:focus{border-color:#1d9bf0}');
});

ok('popup：深色 seg/lang/subtab hover 对齐 seg:hover var(--fg)', () => {
  has(pop, 'body[data-theme="dark"] .seg button:hover:not(.on),body[data-theme="dark"] .lang-switch button:hover,body[data-theme="dark"] .subtab-btn:hover:not(.on) { color: #e7e9ea; }');
});

ok('onboarding：深色 celeb textarea focus 对齐 celeb-textarea:focus', () => {
  has(ob, '@media (prefers-color-scheme: dark) { .xwb-cele-persona textarea:focus { border-color: #1d9bf0; } }');
  has(ob, 'html[data-xam-theme="dark"] .xwb-cele-persona textarea:focus { border-color: #1d9bf0; }');
});

ok('比例条去灰保留：rbar-track 透明不回灰', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;');
  assert.ok(!/\.xwb-rbar-track\{[^}]*background:#cfd9de/.test(wb), 'rbar-track 不得灰底');
});

console.log(`\nround14_a_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
