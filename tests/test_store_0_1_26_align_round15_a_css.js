/* 商店版 0.1.26 第十五轮 A 区：CSS 数值/颜色/悬浮遗漏。
 * 方法：原版内嵌 CSS 逐选择器归一比对 + 深色基础规则特异性压死 hover/focus
 * 全扫 + 深色硬编码浅底/白字扫。真遗漏：深色 tip 反白后 sw/tip 内件无深色值
 * （白字压白底）、options 深色白底控件、popup/share/onboarding/ai-sprite
 * 深色 hover/focus 被压死、celeb ghost hover、vi-body 焦点。只改 CSS。
 * 比例条去灰保留不改回。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), as = read('ai-sprite.css'), ob = read('onboarding-spotlight.css'),
  pop = read('popup.css'), sp = read('share-poster.css'), opt = read('options.css'), rv = read('reply-review.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：深色 tip sw 内件对齐 wrap.dark .tip-layer .sw-*', () => {
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-txt{color:#0f1419}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-posts-h{color:#0f1419}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-rk,html[data-xam-theme="dark"] .xwb-tip-rank{background:rgba(15,20,25,.08);color:#536471}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-chip.k-reply,html[data-xam-theme="dark"] .xwb-tip-chip.reply{background:rgba(29,155,240,.12);color:#0c7abf}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-bar i,html[data-xam-theme="dark"] .xwb-tip-bar i{background:#1d9bf0}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-sw-ranking.prior .xwb-sw-val{color:#7052bd}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-tip-layer .xwb-detail-formula{color:#126b9e;background:rgba(29,155,240,.09)}');
});

ok('workbench：celeb ghost hover / vi-body 焦点 / reading 深色边框 / ob padding', () => {
  has(wb, '.celeb-btn:not(.primary):hover{background:var(--line)}');
  has(wb, '.xwb-vi-body b[data-xwb-tip]{cursor:help;white-space:nowrap;text-decoration:underline dotted;text-underline-offset:3px}');
  has(wb, '.xwb-vi-body [data-xwb-tip]:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:3px}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-reading-src .xwb-chip-xs.pri:hover{border-color:transparent}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-pick .xwb-rowfoot .xwb-chip-xs:hover{background:#262a30}');
  has(wb, '.xwb-ob{margin:0;padding:4px 0 2px;');
});

ok('ai-sprite/onboarding/share：深色 hover 恢复', () => {
  has(as, 'html[data-xam-theme="dark"] .as-task:hover{background:var(--as-line)}');
  has(as, 'html[data-xam-theme="dark"] .as-task.on:hover{background:#1a8cd8;color:#fff}');
  has(ob, 'html[data-xam-theme="dark"] .xwb-cele-chip:hover { border-color: rgba(29, 155, 240, .35); }');
  has(sp, 'html[data-xam-theme="dark"] .xsp-tpl:hover{border-color:rgba(29,155,240,.45)}');
  has(sp, 'html[data-xam-theme="dark"] .xsp-note{color:#8b98a5}');
});

ok('popup：深色 chk hover / 输入 focus / 滚动条', () => {
  has(pop, 'body[data-theme="dark"] .chk:hover { border-color: rgba(29,155,240,.45); }');
  has(pop, 'body[data-theme="dark"] .fld input[type="number"]:focus,body[data-theme="dark"] .fld select:focus,body[data-theme="dark"] .rule-row2 input:focus { border-color: #1d9bf0; }');
  has(pop, 'body[data-theme="dark"]::-webkit-scrollbar-thumb { background: #38444d; }');
});

ok('options：深色白底控件改深色面', () => {
  has(opt, '.search-box input,.lang-switch,.intel-tab,input[type="text"],input[type="password"],textarea,select,.btn,.chip,.rel-color,.earn-grid input,.earn-grid select,.earn-ta textarea,.onboard-card,.onboard-card textarea,.rv-opts input,.rv-opts select{background:var(--card)}');
  has(opt, '.btn:hover{background:#202327}');
  has(opt, '.crumb{background:rgba(15,20,25,.7)}');
});

ok('reply-review：深色 risk/empty', () => {
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .xam-rv-risk{background:#202327;color:#8b98a5}');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .xam-rv-risk.is-review{background:rgba(139,92,246,.16);color:#c4b5fd}');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .xam-rv-empty{color:#8b98a5}');
});

ok('比例条去灰保留：rbar-track 透明不回灰', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;');
  assert.ok(!/\.xwb-rbar-track\{[^}]*background:#cfd9de/.test(wb), 'rbar-track 不得灰底');
});

console.log(`\nround15_a_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
