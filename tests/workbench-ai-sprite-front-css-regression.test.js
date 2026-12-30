/* 商店版 0.1.26 第六轮 C 区：CSS/UI 数值动效全量扫遗漏。
 * 出处：原版 src/content/styles.js 逐选择器比对（映射 xwb-→裸名、xf-→cp-、xexp-→exp-，
 * 另加声明指纹匹配改名组件）。只改 CSS：src/workbench.css、src/ai-sprite-front.css。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const wb = fs.readFileSync('src/workbench.css', 'utf8');
const xf = fs.readFileSync('src/ai-sprite-front.css', 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const has = (css, s) => assert.ok(css.includes(s), '缺 ' + s);

ok('ai-sprite-front 数值对齐原版 cp-*', () => {
  has(xf, '.xf-dc-pick{flex:none;padding:1px 6px;'); // .cp-dc-pick
  has(xf, 'background:var(--xf-bg);color:var(--xf-muted);border:1px solid var(--xf-line)}/* 原版 styles.js .cp-dc-pick */');
  has(xf, '.xf-qv-row{display:flex;gap:5px;align-items:center}'); // .cp-qv-row
  has(xf, 'transition:color .15s}/* 原版 styles.js .cp-mute-act */');
  has(xf, '.xf-mute-chev{font-size:9px;line-height:1;opacity:.72;'); // .cp-mute-chev
  has(xf, '.cp-ai-id{display:inline-flex;align-items:center;gap:4px;flex:none;min-width:0}');
  has(xf, 'object-fit:contain;color:var(--xf-muted)}/* 原版 styles.js .cp-ai-ic */');
  has(xf, '.cp-ai-quota{flex:1;min-width:0;');
  has(xf, '.xf-cc-ava-ring{position:relative;z-index:2;'); // .cp-cc-ava-ring
  has(xf, '.xf-cc-name{position:relative;z-index:2;max-width:100%;padding:0 2px;'); // .cp-cc-name
  has(xf, '.xf-styles-voice{display:flex;flex-wrap:nowrap;align-items:stretch;gap:6px;margin:10px 0 8px;'); // .cp-tpl-voice-row
  has(xf, '.xf-ava-wrap{position:relative;width:22px;height:22px;'); // .cp-v-avawrap
  has(xf, 'line-height:1.25;max-width:100%;overflow:hidden;'); // .ai-eng-name
  has(xf, 'aspect-ratio:1;min-width:0}/* 原版 styles.js .cp-candidate */');
});

ok('workbench 数值对齐原版', () => {
  has(wb, '.xexp-meta{display:flex;align-items:center;flex-wrap:wrap;gap:6px;'); // 曝光明细 meta 行（E类第二批自有数值）
  has(wb, '.xwb-detail-result{display:flex;align-items:baseline;gap:2px 6px;'); // .detail-result
  has(wb, '.xwb-metric-spirit{display:block;width:40px;height:36px;margin:-5px 0;'); // .metric-spirit
  has(wb, 'width:30px;height:30px;border-radius:10px;cursor:pointer;font-size:14px;'); // .ob-close
  has(wb, '.xwb-set-head{display:flex;align-items:center;gap:8px;padding:2px 0 8px;border-bottom:1px solid var(--line);margin-bottom:8px}'); // .set-head
  has(wb, 'justify-content:center;gap:1px;min-width:0;line-height:1.25}/* 原版 styles.js .foot-meta */');
  has(wb, 'color:var(--mute);font:inherit;font-size:10px;line-height:1.2;font-weight:500;letter-spacing:.02em;white-space:nowrap;opacity:.76;'); // .foot-ver
  has(wb, 'font-size:11px;line-height:1.2;font-weight:500;letter-spacing:.02em;white-space:nowrap;opacity:.8;'); // .set-ver
  has(wb, '.xwb-set-ver:hover{background:var(--soft);color:var(--fg);opacity:1}');
  has(wb, '.xwb-mini-act{flex:none;margin-left:auto;display:inline-flex;gap:4px;'); // .mini-act
  has(wb, 'box-shadow:0 0 0 1px var(--line)}/* 原版 styles.js .cp-ava */');
  has(wb, '.celeb-title{font-size:18px;font-weight:800;line-height:1.3;color:var(--fg)}');
  has(wb, '.spot-title{font-size:14px;font-weight:800;margin-top:6px;line-height:1.35;color:var(--fg)}');
});

ok('动效时长/过渡对齐原版', () => {
  has(wb, '.xwb-diag-card,.xwb-rate-card{transition:background .15s ease,border-color .15s ease;'); // .diag-card/.rate-card
  has(wb, 'transition:background .15s ease,color .15s ease}/* 原版 styles.js .spot-skip */');
  has(wb, 'transition:background .15s ease,color .15s ease}/* 原版 styles.js .ins-topic-go */');
  has(wb, 'transition:transform .14s ease,color .14s ease}/* 原版 styles.js .trend-go */');
  has(wb, '.xwb-live-card.xwb-live-open:hover .xwb-live-more{color:var(--blue);transform:translateX(1px)}');
  has(wb, 'transition:opacity .14s ease,transform .14s ease;z-index:2}/* 原版 styles.js .tip-layer z-index */');
});

ok('误报守卫：候选上下文数值不回退', () => {
  // .cp-rail/.cp-gallery-item 在咱们是照片候选上下文，原版 .cp-choices .cp-rail gap:8px、
  // .cp-candidate .cp-gallery-item radius:12px/background:var(--soft)，非图库 rail 的 6px/9px/#172431
  has(xf, '.cp-rail{display:flex;gap:8px;');
  has(xf, '.cp-gallery-item{position:relative;width:100%;height:100%;aspect-ratio:1;');
  // .xwb-spark-wrap 是原版 .spark-wrap.compact（100%/22px），非 120px/28px
  has(wb, '.xwb-spark-wrap{position:relative;display:block;width:100%;height:22px;');
});

console.log(`\nround6_c_css: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
