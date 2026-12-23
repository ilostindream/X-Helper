/* 商店版 0.1.26 第十八轮 A 区：CSS 数值/动效/深色遗漏。
 * 方法：原版内嵌 CSS 逐选择器映射 + 精确同名选择器声明比对 + 同名 keyframes
 * 本体/时长比对 + 级联压死扫（media/container/深色/hover 被后置基础压死）+
 * 简写压长写扫（font:inherit 后置重置字号字重）+ 溢出容器滚动条覆盖扫 +
 * 深色硬编码浅底/白压白扫 + reduced-motion 覆盖扫 + JS 用类无样式扫。
 * 真遗漏：font:inherit 后置 8 处、container290/xf-card 窄屏被压死、
 * scrollbarStyles 全局条只落单容器、tz-list 常显、bmsharechip 深色白底、
 * bars-bubble 深色白压白、period-link color、jelly-rebound 孤儿关键帧、
 * pro-mascot filter、share/onboarding/tip/translate/x-rank reduced 过渡。只改 CSS。
 * 比例条去灰保留：.xwb-rbar-track 透明不改回原版 .ratio 灰底 #cfd9de。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const read = (f) => fs.readFileSync('src/' + f, 'utf8');
const wb = read('workbench.css'), xf = read('ai-sprite-front.css'), as = read('ai-sprite.css'),
  rv = read('reply-review.css'), sp = read('share-poster.css'), ob = read('onboarding-spotlight.css'),
  tip = read('tip.css'), tr = read('translate.css'), xr = read('x-rank.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench：font:inherit 前置，字号字重不再被简写重置（8 处）', () => {
  for (const s of [
    '.xwb-bmsharechip{border:1px solid #cfd9de;background:#fff;color:var(--mute);border-radius:999px;padding:4px 10px;cursor:pointer;font:inherit;font-size:11px}',
    '.xwb-bmsharecheck{border:0;background:transparent;color:var(--mute);cursor:pointer;font:inherit;font-size:11.5px}',
    '.xwb-bmsharecopy{border:0;background:#1d9bf0;color:#fff;border-radius:999px;padding:6px 14px;cursor:pointer;font:inherit;font-size:12px;font-weight:700}',
    'font:inherit;font-size:11px;font-weight:700}',
    'cursor:pointer;font:inherit;font-size:11.5px;font-weight:700}',
    '.xwb-bmcardedit-btns button{border:1px solid var(--line);border-radius:999px;background:transparent;color:var(--fg);padding:5px 14px;cursor:pointer;font:inherit;font-size:11.5px}',
    '.xwb-voice-add{display:flex;align-items:center;gap:4px;min-height:31px;color:#1d9bf0;background:none;border:0;cursor:pointer;font:inherit;font-weight:600}',
    'cursor:pointer;font:inherit;font-size:12px;text-align:left}',
  ]) has(wb, s);
  assert.ok(!/font-size:[\d.]+px;cursor:pointer;font:inherit/.test(wb), '不得再有 font-size 后跟 font:inherit');
});

ok('workbench/front/reply：scrollbarStyles 全局条 :where 低特异性 + 深色三态', () => {
  has(wb, ':where(.xwb-root,.xwb-hotpeek-wrap,.xwb-patrol-portal,.xwb-analysis-portal,.xwb-gallery) *::-webkit-scrollbar{width:10px;height:10px}');
  has(wb, 'html[data-xam-theme="dark"] :where(.xwb-root,.xwb-hotpeek-wrap,.xwb-patrol-portal,.xwb-analysis-portal,.xwb-gallery) *::-webkit-scrollbar-thumb:active{background-color:rgba(231,233,234,.52)}');
  has(xf, ':where(.xf-root,.xf-panel) .xp-scrolling::-webkit-scrollbar-thumb{background-color:rgba(83,100,113,.26)}');
  has(rv, ':where(#xam-rv-root) *::-webkit-scrollbar-thumb:hover{background-color:rgba(83,100,113,.44)}');
  has(rv, '#xam-rv-root .tz-list::-webkit-scrollbar-thumb{ background-color: transparent;');
  has(rv, '#xam-rv-root .tz-list.xp-scrolling::-webkit-scrollbar-thumb{background-color:rgba(83,100,113,.26)}');
  has(rv, 'html[data-xam-theme="dark"] #xam-rv-root .tz-list::-webkit-scrollbar-thumb:active{background-color:rgba(231,233,234,.52)}');
});

ok('container290 窄卡 / xf-card 窄屏被压死重申', () => {
  const tail = wb.slice(wb.lastIndexOf('第十八轮 A 区'));
  has(tail, '@container (max-width:290px){.xwb-pick .xwb-rowfoot{gap:3px}.xwb-pick .xwb-rowfoot .xwb-chip-xs{padding:0 5px}}');
  has(xf.slice(xf.lastIndexOf('第十八轮 A 区')), '@media (max-width:560px){.xf-card{max-height:calc(100vh - 68px)}}');
});

ok('深色 bmsharechip / bars-bubble 白压白修复', () => {
  has(wb, 'html[data-xam-theme="dark"] .xwb-bmsharechip{background:#262a30;border-color:#3a4048;color:var(--mute)}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-bmsharechip.on{background:rgba(29,155,240,.16);border-color:rgba(29,155,240,.35);color:#5bc0ff}');
  has(wb, 'html[data-xam-theme="dark"] .xwb-bars-sprite-bubble{background:rgba(28,34,42,.96);color:#e7e9ea;border-color:rgba(91,192,255,.36)}');
});

ok('period-link color 原值 / jelly-rebound+落地回弹 / pro-mascot filter', () => {
  has(wb, '.period-link svg{color:#76c8ff}');
  has(wb, 'html[data-xam-theme="dark"] .period-link svg{color:#167fbc}');
  has(wb, '.xwb-sprite-inline.is-rebounding .hero-spirit-figure{animation:hs-jelly-rebound .56s cubic-bezier(.22,1.35,.36,1)}');
  has(wb, '.xwb-sprite-inline.flight-returning .hero-spirit-figure{animation:cp-mascot-land .38s cubic-bezier(.22,1.4,.36,1)}');
  has(xf, '.xguru-pro-mascot{filter:drop-shadow(0 6px 12px rgba(180,83,9,.26))}');
  has(as, '.xguru-pro-mascot{filter:drop-shadow(0 6px 12px rgba(180,83,9,.26))}');
});

ok('reduced-motion 过渡补齐 share/onboarding/tip/translate/x-rank', () => {
  has(sp, '@media (prefers-reduced-motion:reduce){.xsp-pv-stage>img,.xsp-ld,.xsp-cp,.xsp-tpl,.xsp-tpl-ic,.xsp-bubble,.xsp-tail,.xsp-btn{transition:none}}');
  has(ob, '@media (prefers-reduced-motion:reduce){.xwb-spotlight,.xwb-spot-ring,.xwb-spot-skip,.xwb-cele-head button,.xwb-cele-chip{transition:none!important}}');
  has(tip, '@media (prefers-reduced-motion:reduce){.xam-tip{transition:none}}');
  has(tr, '@media (prefers-reduced-motion:reduce){.xam-tr-btn{transition:none}}');
  has(xr, '@media (prefers-reduced-motion:reduce){.xrk-btn,.xrk-tab,.xrk-chip,.xrk-row,.xrk-sample,.xrk-list::-webkit-scrollbar-thumb{transition:none}}');
});

ok('全 CSS 括号平衡', () => {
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

ok('精简残余清理锁定：.xwb-cele 死容器样式不回潮（庆祝弹窗走 xwb-celeb-modal，JS 无 xwb-cele 类）', () => {
  assert.ok(!/\.xwb-cele[{ ,]/.test(wb), 'workbench.css 不得再有 .xwb-cele 容器规则');
  has(wb, '.xwb-cele-ava{');
  has(wb, '.xwb-cele-btns{');
});

console.log(`\nround18_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
