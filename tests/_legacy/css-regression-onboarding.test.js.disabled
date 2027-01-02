/* 商店版 0.1.26 第九轮 B 区：CSS 数值/动效全量扫遗漏。
 * 出处：原版 src/content/styles.js 逐选择器比对（精确映射 xf-→cp- 等 +
 * 声明指纹 + 人工甄别状态选择器/改名误报）。只改 10 个 CSS：
 * ai-sprite-front/ai-sprite/onboarding-spotlight/reply-review/share-poster/
 * tip/translate/x-rank/options/popup（不动 workbench.css，A 区在改）。
 * 比例条去灰不在这些文件，未改。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const xf = read('ai-sprite-front.css'), as = read('ai-sprite.css'),
  ob = read('onboarding-spotlight.css'), rv = read('reply-review.css'),
  tip = read('tip.css'), tr = read('translate.css'),
  xrk = read('x-rank.css'), opt = read('options.css'), pop = read('popup.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('ai-sprite-front：mute/bell/tpl-ic 对齐原版 cp-mute-bell/cp-bell-ic/cp-tpl-ic', () => {
  has(xf, '.xf-mute{display:inline-flex;align-items:center;gap:4px;'); // .cp-mute.cp-mute-bell
  has(xf, '.xf-mute:hover{color:var(--xf-fg);text-decoration:none}'); // .cp-mute-bell:hover
  has(xf, '.xf-bell-ic{display:block;flex:none;overflow:visible}'); // .cp-bell-ic
  has(xf, 'pointer-events:none;transition:transform .15s ease}/* 原版 styles.js .cp-tpl-ic */');
  has(xf, 'transform:translate3d(0,0,0);transition:transform .62s cubic-bezier(.34,1.28,.64,1)'); // .cp-mascot
});

ok('ai-sprite-front：task/chip-xs/quick/voice/dc 对齐原版', () => {
  has(xf, '.xf-task{position:relative;'); // .cp-tpl
  has(xf, '.xf-chip-xs{display:inline-flex;align-items:center;gap:3px;text-decoration:none;'); // .chip-xs
  has(xf, '.xf-chip-xs:hover{border-color:var(--xf-blue);color:var(--xf-blue);text-decoration:none}'); // .chip-xs:hover
  has(xf, 'font:inherit;font-size:11.5px;box-sizing:border-box}/* 原版 styles.js .cp-quick-voice-inp */');
  has(xf, 'font-weight:600;line-height:1.3;cursor:pointer;padding:0}/* 原版 styles.js .set-more-link */');
  has(xf, '.xf-dc-pick.on{background:rgba(0,186,124,.12);border-color:rgba(0,186,124,.34);color:#008f5d;font-weight:700}');
  has(xf, '.xf-dc-text{display:block;'); // .cp-text
  has(xf, 'font-weight:800;line-height:25px;text-align:center}/* 原版 styles.js .cp-cc-ava */'); // 十一轮 B 补 line-height
});

ok('ai-sprite：tpl-ic/cc-ava/as-task/as-return 对齐原版', () => {
  has(as, '.xf-tpl-ic{width:36px;height:36px;display:block;object-fit:contain;pointer-events:none;transition:transform .15s ease}');
  has(as, '.xf-cc-ava{position:relative;z-index:2;width:28px;height:28px;');
  has(as, 'line-height:25px;text-align:center}/* 原版 styles.js .cp-cc-ava');
  has(as, '.as-task:hover{background:var(--as-line)}'); // .cp-btn.sec:hover
  has(as, 'transition:background .15s ease,color .15s ease}/* 原版 styles.js .cp-btn.sec');
});

ok('onboarding：celeb-back/count/trust 对齐原版（spot 数值前轮已齐）', () => {
  has(ob, 'font-size: 12px; font-weight: 600; padding: 3px 6px; border-radius: 8px;'); // .celeb-back
  has(ob, '.xwb-cele-head button:hover { background: #f7f9f9; color: #0f1419; }');
  has(ob, '.xwb-cele-head button { color: #8b98a5; }'); // dark --mute
  has(ob, 'font-variant-numeric: tabular-nums; } /* 原版 styles.js .cp-persona-count');
  has(ob, '.xwb-cele-trust { width: 100%; box-sizing: border-box;'); // .celeb-trust
});

ok('options：btn/chip/seg/lang 对齐原版', () => {
  has(opt, '.btn.primary:hover { background: #1a8cd8; border-color: #1a8cd8; }');
  has(opt, '.btn.danger { color: #f4212e; border-color: transparent; font-weight: 400; }'); // 十一轮 B
  has(opt, '.btn.danger:hover { background: rgba(244,33,46,.08); }');
  has(opt, '.chip:hover { border-color: rgba(29,155,240,.45); }');
  has(opt, '.chip:has(input:checked) { background: var(--blue); border-color: var(--blue); color: #fff; font-weight: 700; }'); // .pill-f.on
  has(opt, '.seg button.on { background: var(--blue); color: #fff; font-weight: 700; box-shadow: 0 1px 4px rgba(29,155,240,.26); }'); // .seg.on
  has(opt, '.lang-switch button.on { background: var(--blue); color: #fff; font-weight: 700;');
});

ok('popup：switch/seg/lang/subtab/btn 对齐原版', () => {
  has(pop, 'width: 42px;\n  height: 24px;\n  border-radius: 12px;'); // .switch
  has(pop, 'width: 20px; height: 20px;');
  has(pop, '.sw input:checked + i { background: #008f5d; }');
  has(pop, '.sw input:checked + i::after { transform: translateX(18px); }');
  has(pop, 'body[data-theme="dark"] .sw i { background: #62666b; }');
  has(pop, '.seg button.on { background: var(--xh-blue); color: #fff; font-weight: 700; box-shadow: 0 1px 4px rgba(29,155,240,.26); }');
  has(pop, 'body[data-theme="dark"] .seg button.on { background: var(--xh-blue); color: #fff; }');
  has(pop, '.lang-switch button.on { background: var(--xh-blue); color: #fff; font-weight: 700;');
  has(pop, '.subtab-btn.on { background: var(--xh-blue); color: #fff; font-weight: 700; }');
  has(pop, '.btn:active { transform: scale(.97); }');
  has(pop, '.btn.ghost { background: rgba(29,155,240,.10); color: var(--xh-blue); border: 1px solid rgba(29,155,240,.26); }'); // .exp-share-btn（十一轮 B 补边框）
  has(pop, '.btn.ghost:hover { background: rgba(29,155,240,.18); color: var(--xh-blue); border-color: rgba(29,155,240,.48); }');
});

ok('误报守卫：前轮已定数值不回退', () => {
  has(xf, '.cp-rail{display:flex;gap:8px;'); // 候选上下文 .cp-choices .cp-rail（round8）
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;'); // 十一轮 B 补 aspect-ratio（.cp-candidate 上下文）
  assert.ok(!rv.includes('.rg-badge-dot'), 'rg-badge-dot 死样式已删（r9）');
});

console.log(`\nround9_b_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
