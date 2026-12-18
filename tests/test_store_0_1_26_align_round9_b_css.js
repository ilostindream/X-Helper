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
  sp = read('share-poster.css'), tip = read('tip.css'), tr = read('translate.css'),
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

ok('reply-review：peek-sprite/overlay/modal/btn/rescan 对齐原版', () => {
  has(rv, 'transform:translate3d(0,0,0);transition:transform .62s cubic-bezier(.34,1.28,.64,1);will-change:transform}/* 原版 styles.js .cp-mascot */');
  has(rv, 'padding:20px;background:rgba(15,20,25,.48);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);animation:xp-fade-in .18s ease-out'); // .ob-backdrop
  has(rv, '#xam-rv-root .xam-rv-overlay{background:rgba(0,0,0,.64)}'); // .wrap.dark .ob-backdrop
  has(rv, 'box-shadow:0 22px 60px rgba(0,0,0,.32),0 0 0 1px #eff3f4;overflow:hidden;animation:xp-pop .2s cubic-bezier(.2,.8,.2,1)'); // .rg-modal
  has(rv, '#xam-rv-root .xam-rv-btn{border:1px solid #eff3f4;');
  has(rv, '#xam-rv-root .xam-rv-btn:hover{background:#f7f9f9;border-color:#1d9bf0;color:#1d9bf0}'); // .mini-act:hover
  has(rv, '#xam-rv-root .xam-rv-btn:active{transform:scale(.97)}');
  has(rv, '#xam-rv-root .xam-rv-rescan:hover{background:#f7f9f9;border-color:#1d9bf0;color:#1d9bf0}');
  has(rv, '#xam-rv-root .xam-rv-rescan:active{transform:scale(.97)}');
});

ok('share-poster：tpl hover/tpls/ld-copy/pop/fade 对齐原版', () => {
  has(sp, '.xsp-tpl:hover{border-color:rgba(29,155,240,.45)}'); // .cp-tpl:hover
  has(sp, 'overflow-x:auto;overscroll-behavior-x:contain;'); // .cp-tpl-voice-row
  has(sp, 'color:#e7e9ea;font-size:12px;font-weight:600;line-height:1.3}'); // share.js .ld-copy（十一轮 B 直源修正）
  has(sp, 'animation:xsp-pop .2s ease'); // share.js .dlg pop（十一轮 B 直源修正）
  has(sp, '@keyframes xsp-pop{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}');
  has(sp, 'animation:xsp-fade .18s ease;'); // share.js .bd fade（十一轮 B 直源修正）
});

ok('tip：tip-layer 数值/动效对齐，黑气泡圆角8/内边距6-10 规格保留', () => {
  has(tip, 'max-width: min(280px, calc(100vw - 16px));'); // 既有规格保留（原版 284）
  has(tip, 'box-shadow: 0 10px 30px rgba(0, 0, 0, .25), 0 0 0 1px rgba(255, 255, 255, .06) inset;');
  has(tip, 'backdrop-filter: blur(14px) saturate(1.4);');
  has(tip, 'line-height: 1.5;');
  has(tip, 'transform: translateY(4px) scale(.98);');
  has(tip, 'transition: opacity .14s ease, transform .14s ease, visibility .14s ease;');
  has(tip, '.xam-tip.on { opacity: 1; visibility: visible; transform: none; }');
  has(tip, '.xam-tip[data-side="bottom"]:not(.on) { transform: translateY(-4px) scale(.98); }');
  has(tip, 'background: inherit; /* 原版 styles.js .tip-layer::after */');
  has(tip, 'border-radius: 8px;'); // 既有黑气泡规格（test_tooltip_black_bubble）
  has(tip, 'padding: 6px 10px;');
});

ok('translate：原版 styles.js 无翻译组件，仅蓝底/disabled 对齐通用值', () => {
  has(tr, 'background: rgba(29, 155, 240, .1);');
  has(tr, '.xam-tr-btn:disabled { opacity: .5; cursor: default; }'); // .cp-btn:disabled
});

ok('x-rank：row/sample/cp-row-txt/pill-f 动效对齐原版', () => {
  has(xrk, 'transition: background .12s ease; /* 原版 styles.js .cp-row */');
  has(xrk, '.xrk-sample { transition: background .12s ease; }');
  has(xrk, 'line-height: 1.38; font-weight: 500; /* 原版 styles.js .cp-row-txt */');
  has(xrk, '.xrk-btn { transition: background .14s ease, color .14s ease, transform .12s ease; }'); // .pill-f + .icon-btn（十一轮 B）
  has(xrk, '.xrk-tab:hover { background: var(--xrk-bg-soft); color: var(--xrk-text); }'); // .seg:hover
  has(xrk, '.xrk-chip:hover { background: var(--xrk-bg-soft); color: var(--xrk-text); }'); // .pill-f:hover
});

ok('options：switch/primary/danger/chip/seg/lang 对齐原版', () => {
  has(opt, '.sw input:focus-visible + i { outline: none; box-shadow: 0 0 0 2px rgba(29,155,240,.35); }'); // .switch focus
  has(opt, 'background: #cfd9de; transition: background .18s ease;'); // .switch .slider
  has(opt, 'width: 20px; height: 20px; border-radius: 50%; background: #fff;');
  has(opt, 'transition: transform .18s cubic-bezier(.4, 0, .2, 1); box-shadow: 0 1px 3px rgba(0,0,0,.22);');
  has(opt, '.sw input:checked + i { background: #00ba7c; }'); // .switch checked --ok
  has(opt, '@media (prefers-color-scheme: dark) { .sw i { background: #3e4144; }');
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
  has(pop, '.sw input:checked + i { background: #00ba7c; }');
  has(pop, '.sw input:checked + i::after { transform: translateX(18px); }');
  has(pop, 'body[data-theme="dark"] .sw i { background: #3e4144; }');
  has(pop, '.seg button.on { background: #1d9bf0; color: #fff; font-weight: 700; box-shadow: 0 1px 4px rgba(29,155,240,.26); }');
  has(pop, 'body[data-theme="dark"] .seg button.on { background: #1d9bf0; color: #fff; }');
  has(pop, '.lang-switch button.on { background: #1d9bf0; color: #fff; font-weight: 700;');
  has(pop, '.subtab-btn.on { background: #1d9bf0; color: #fff; font-weight: 700; }');
  has(pop, '.btn:active { transform: scale(.97); }');
  has(pop, '.btn.ghost { background: rgba(29,155,240,.10); color: #1d9bf0; border: 1px solid rgba(29,155,240,.26); }'); // .exp-share-btn（十一轮 B 补边框）
  has(pop, '.btn.ghost:hover { background: rgba(29,155,240,.18); color: #1d9bf0; border-color: rgba(29,155,240,.48); }');
});

ok('误报守卫：前轮已定数值不回退', () => {
  has(xf, '.cp-rail{display:flex;gap:8px;'); // 候选上下文 .cp-choices .cp-rail（round8）
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;'); // 十一轮 B 补 aspect-ratio（.cp-candidate 上下文）
  has(sp, '.xsp-tpl:hover{background:#f7f9f9}'); // 既有断言字符串保留，border 另行叠加
  has(rv, 'position: absolute; top: -2px; right: -2px; width: 6px; height: 6px;'); // round8 rg-badge-dot
});

console.log(`\nround9_b_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
