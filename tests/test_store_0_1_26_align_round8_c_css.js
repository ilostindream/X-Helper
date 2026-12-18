/* 商店版 0.1.26 第八轮 C 区：CSS 数值/动效扫遗漏。
 * 出处：原版 src/content/styles.js、src/pro/membership/styles.js、
 * src/pro/analysis/styles.js 逐选择器比对（精确映射 + 末段复合 + 声明指纹，
 * 人工甄别机制等价/改名误报）。只改 CSS：workbench/ai-sprite-front/
 * reply-review/share-poster。
 * 注意：.xwb-rbar-track 透明是 Stone 曾要求去灰，保留咱们口径，
 * 与原版 .ratio 灰底 #cfd9de 的差异只在代码注释标注，勿改回灰底。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const wb = fs.readFileSync('src/workbench.css', 'utf8');
const xf = fs.readFileSync('src/ai-sprite-front.css', 'utf8');
const rv = fs.readFileSync('src/reply-review.css', 'utf8');
const sp = fs.readFileSync('src/share-poster.css', 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('workbench 头部/收益行数值对齐原版', () => {
  has(wb, '.xwb-money{position:relative;z-index:4;display:flex;flex-wrap:nowrap;'); // .big-row
  has(wb, 'flex:0 1 auto;cursor:default;white-space:nowrap}/* 原版 styles.js .sync-st */');
  has(wb, '.xwb-bartrack{position:relative;'); // .col .track
  has(wb, '.xwb-hitbar{flex:none;'); // .pbar
  has(wb, '.xwb-ins-refresh{flex:none;'); // .ins-refresh
  has(wb, '.xwb-velocity{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px 0 5px;'); // .cp-bd-pill
});

ok('rbar 轨道透明保留 Stone 口径（不改回原版灰底）', () => {
  has(wb, '.xwb-rbar-track{position:relative;height:18px;background:transparent;/* 与原版 .ratio 灰底 #cfd9de 的差异:Stone 要求去灰,轨道保持透明,勿改回灰底 */');
  assert.ok(!wb.includes('.xwb-rbar-track{background:#cfd9de}'), '占比轨道透明（既有断言）');
});

ok('workbench 列表/排行数值对齐原版', () => {
  has(wb, '.xwb-row{display:flex;align-items:flex-start;flex-wrap:wrap;'); // .cp-row
  has(wb, 'word-break:break-word}/* 原版 styles.js .cp-row-txt */');
  has(wb, 'font-variant-numeric:tabular-nums}/* 原版 styles.js .cp-row-meta */');
  has(wb, '.xexp-rank{flex:none;width:20px;height:20px;border-radius:10px;'); // .exp-item .n
  has(wb, '.xwb-topicrow{display:flex;align-items:center;justify-content:space-between;gap:8px;'); // .ins-topic-btn
  has(wb, '.xwb-formula-bullets{display:flex;flex-direction:column;gap:3px;'); // .ins-list
  has(wb, '.xwb-formula-bullets li{position:relative;margin:0;padding-left:11px}');
  has(wb, 'left:2px;top:7px;width:4px;height:4px;'); // .ins-list li::before
  has(wb, '.xwb-scholar svg{width:22px;height:20px;'); // .xguru-scholar-mascot
});

ok('workbench 引导/悬浮数值对齐原版', () => {
  has(wb, '.xwb-ob-top b{font-size:14px;font-weight:800;color:var(--fg);line-height:1.3}'); // .ob-title
  has(wb, '.xwb-ob-top small{display:block;font-size:11px;color:var(--mute);margin-top:2px;'); // .ob-sub
  has(wb, '.xwb-tip-layer.show::before{content:"";position:absolute;left:0;right:0;height:12px}');
  has(wb, '.xwb-sw-txt{flex:0 1 auto;'); // .tip-layer .sw-txt
  has(wb, '.xwb-metric-notice{position:fixed;pointer-events:auto;'); // .metric-notice
  has(wb, '.hero-spirit-perch i{font-style:normal;animation:hs-st-pulse 2s ease-in-out infinite}');
  has(wb, '.xwb-sprite-wrap.xf-away:hover .hero-spirit-perch{border-color:var(--blue);background:rgba(29,155,240,.14)}');
  has(wb, '.cp-spirit{position:relative;display:block;flex:none;width:42px;height:42px;overflow:hidden;pointer-events:none}');
});

ok('workbench 热点工具栏容器对齐原版 radar-tools', () => {
  has(wb, 'flex-wrap:wrap;container-type:inline-size;margin:0;padding:5px 0;'); // .radar-tools
  has(wb, '@container (max-width:274px){.xwb-pill-f,.xwb-mini-act{padding-inline:6px}}');
});

ok('workbench 设置区数值对齐原版', () => {
  has(wb, '.xwb-switch{position:relative;display:inline-block;flex:none;'); // .switch
  has(wb, 'padding:7px 7px 8px;border:1.5px solid var(--line);border-radius:12px;background:var(--soft);color:var(--fg);cursor:pointer;font:inherit;transition:border-color .16s ease,background .16s ease,box-shadow .16s ease}/* 原版 styles.js .mode-card */');
  has(wb, '.xwb-set-engine{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px 7px;border:1.5px solid var(--line);border-radius:12px;background:var(--soft);'); // .ai-engine-card
  has(wb, '.xwb-set-engine.on{border-color:var(--blue);background:rgba(29,155,240,.07);box-shadow:0 0 0 1px rgba(29,155,240,.14)}');
  has(wb, '.xwb-set-engine b{font-size:11.5px;font-weight:700;line-height:1.25}'); // .ai-eng-name
  has(wb, '.xwb-set-engine>span:last-child{font-size:10px;font-weight:500;line-height:1.2;'); // .ai-eng-sub
  has(wb, 'filter:drop-shadow(0 2px 4px rgba(15,23,42,.1))}/* 原版 styles.js .ai-eng-art svg */');
  has(wb, '.xwb-set-peeknums input{height:30px;box-sizing:border-box;padding:0 9px;border:1px solid var(--line);border-radius:8px;background:var(--soft);color:var(--fg);font:inherit;font-size:12px;'); // .set-inp
  has(wb, '.xwb-set-peeknums input:focus{border-color:var(--blue);background:var(--bg)}');
  has(wb, '.xwb-mem-licinput{flex:1;min-width:0;border:1px solid var(--line);border-radius:8px;padding:0 9px;height:30px;font:inherit;font-size:12px;color:var(--fg);background:var(--soft);');
  has(wb, '.xwb-studio-empty p{margin:0;text-wrap:balance}'); // .desk-empty p
  has(wb, 'margin:0;font-size:11.5px;line-height:16px;font-weight:400;color:var(--mute)}/* 原版 styles.js .desk-voice small */');
});

ok('membership 数值对齐原版 pro/membership/styles.js', () => {
  has(wb, 'padding:4px;cursor:default;z-index:32;'); // .account-pop
  has(wb, '.xwb-acct-pop button small{display:flex;align-items:center;margin-left:auto;');
  has(wb, '.xwb-acct-pop button.xwb-acct-exit{color:#f4212e;margin-top:4px;position:relative}');
  has(wb, ".xwb-acct-pop button.xwb-acct-exit::before{content:'';position:absolute;left:1px;right:1px;top:-3px;border-top:1px solid var(--line,#eff3f4)}");
  has(wb, '.xwb-mem-mascot{position:relative;width:70px;height:58px;'); // .pro-hero-mascot
  has(wb, 'width:58px;height:14px;border-radius:999px;background:radial-gradient(ellipse at center,rgba(245,179,1,.42) 0%,rgba(29,155,240,.18) 55%,transparent 78%);filter:blur(4px);'); // .pro-hero-glow
  has(wb, '.xwb-mem-mascot svg{position:relative;z-index:1;width:60px;height:55px;display:block;filter:drop-shadow(0 6px 12px rgba(180,83,9,.26))}'); // .xguru-pro-mascot
  has(wb, '.xwb-mem-perkmascot{width:34px;height:32px;flex:none;display:inline-flex;align-items:center;justify-content:center}'); // .pro-perk-spirit
  has(wb, '.xwb-mem-perkmascot svg{width:34px;height:31px;display:block;filter:drop-shadow(0 2px 4px rgba(15,23,42,.16))}');
  has(wb, 'height:22px;padding:0 2px;border-radius:0;background:transparent;'); // .pro-pay-badge
  has(wb, '.xwb-bmava{width:30px;height:30px;flex:none;border-radius:50%;box-shadow:0 0 0 1px var(--line);'); // .bm-ava
});

ok('analysis 数值对齐原版 pro/analysis/styles.js', () => {
  has(wb, '.xwb-analysis-histbtn{border:0;background:transparent;color:var(--mute);font:inherit;font-size:13px;cursor:pointer;padding:7px;');
  has(wb, '.xwb-analysis-chip .xwb-ic svg{width:21px;height:21px}'); // .an-options svg
  has(wb, 'caret-color:var(--blue)}/* 原版 pro/analysis/styles.js .an-form textarea */');
  has(wb, '.xwb-analysis-input::placeholder{color:var(--mute);opacity:.85}');
  has(wb, '.xwb-analysis-run{display:inline-flex;align-items:center;justify-content:center;gap:9px;width:100%;'); // [data-an=start]
  has(wb, '.xwb-analysis-empty{font-size:12px;color:var(--mute,#536471);padding:12px;text-align:center}'); // .an-note
  has(wb, '.xwb-ask-hist b{font-size:14px;font-weight:600}'); // .an-history-row b
  has(wb, '.xwb-ask-hist small{display:block;font-size:12px;color:var(--mute,#536471);margin-top:3px}');
  has(wb, 'gap:9px;/* 原版 pro/analysis/styles.js .an-recent-list button */');
  has(wb, 'text-align:left;padding:9px 10px;border-radius:10px;');
  has(wb, '.xwb-ask-recent svg,.xwb-ask-back svg{width:16px;height:16px;');
});

ok('ai-sprite-front 数值/动效对齐原版 cp-*', () => {
  has(xf, '.xf-status-badge{display:inline-flex;align-items:center;flex:none;gap:2px;white-space:nowrap;'); // .status-badge
  has(xf, 'transition:transform .62s cubic-bezier(.34,1.28,.64,1);will-change:transform}/* 原版 styles.js .cp-mascot */');
  has(xf, 'overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;'); // .cp-content
  has(xf, 'overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x proximity;'); // .cp-tpl-voice-row
  has(xf, '.xf-cc-ava-ring{position:relative;z-index:2;flex:none;'); // .cp-cc-ava-ring
  has(xf, 'color:var(--xf-fg);text-align:center}/* 原版 styles.js .cp-cc-name */');
  has(xf, '.xf-dc-right{display:inline-flex;align-items:center;gap:5px;flex:none}'); // .cp-dc-right
  has(xf, 'font-family:sans-serif;cursor:pointer;transition:background .12s ease'); // .cp-photo-pick font
  has(xf, 'pointer-events:none;will-change:transform,opacity;'); // .hs-flight-actor
});

ok('reply-review/share-poster 数值对齐原版', () => {
  has(rv, 'position: absolute; top: -2px; right: -2px; width: 6px; height: 6px;'); // .rg-badge-dot
  has(sp, 'gap:8px;padding:9px 15px;/* 原版 share.js .ld-copy */');
  has(sp, 'border:2px solid rgba(29,155,240,.22);'); // share.js .ld-spin（十一轮 B 直源修正）
});

ok('误报守卫：前轮已定数值不回退', () => {
  has(xf, '.cp-rail{display:flex;gap:8px;'); // 候选上下文 .cp-choices .cp-rail
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;');
  has(wb, '.xwb-spark-wrap{position:relative;display:block;width:100%;height:22px;'); // .spark-wrap.compact
  has(wb, '.xwb-money b{font-size:23px;'); // .big-row .big（非 .big 26px）
});

console.log(`\nround8_c_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
