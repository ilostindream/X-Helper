/* 商店版 0.1.26 第六轮 A 区：曝光建议（蓝V洞察）上屏位置/触发/数值。
 * 出处：content/view.js:1716-1732 renderExposureInsights、1763/1822/1838
 * renderSince（${wave}${wave && renderExposureInsights(m, s)}）、1504-1511
 * renderSinceWave 无波形返回 ''、content/main.js:2876-2888
 * scheduleExposureCheck（isEnrolled 门控、2200ms 延时）、2890-2898
 * canReadExposure（要求 .since-wave-plot 在 DOM）、
 * content/styles.js:1294-1333 .view-insights/.vi-card/.vi-head/.vi-action。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('上屏位：本期曝光卡内、波形正下方（view.js:1838；今日实时已按 Stone 2026-12-25 移到最上面）', () => {
  const expo = wb.indexOf('class="xwb-expo">');
  const chart = wb.indexOf('chartHtml +', expo);
  const call = wb.indexOf('renderExposureInsights(e, cyc)', expo);
  const live = wb.lastIndexOf('return renderLiveCards() +', expo);
  assert.ok(expo > 0 && chart > expo && call > chart && live > 0 && live < expo, [expo, chart, call, live].join(','));
  // 调用点唯一（另一处是函数定义），且在曝光卡闭合之前
  assert.strictEqual(wb.split('renderExposureInsights(e, cyc)').length - 1, 2);
  assert.strictEqual(wb.split('? renderExposureInsights(e, cyc)').length - 1, 1);
  assert.ok(wb.indexOf("'</div>' +", call) > call);
});

ok('波形门控：nochart 占位时不渲染洞察（view.js:1838 wave && …）', () => {
  assert.ok(wb.includes("(pageState !== 'nochart' ? renderExposureInsights(e, cyc) : '')"));
});

ok('AI 触发：已开通收益才调度、延时 2200ms（main.js:2878/2888）', () => {
  const seg = wb.slice(wb.indexOf('function scheduleExposureAdvice'), wb.indexOf('function renderExposureInsights'));
  assert.ok(seg.includes("e.enrolled || e.status === 'enrolled' || (e.payouts && e.payouts.length)"));
  assert.ok(seg.includes('document.hidden'));
  assert.ok(seg.includes('}, 2200);'));
  assert.ok(!seg.includes('}, 1200);'));
});

ok('本地信号卡：data-period 齐备、动作无下篇试试前缀（view.js:1731/1656）', () => {
  assert.strictEqual(wb.split('data-period="').length - 1, 2, 'grok 卡与本地卡各一处');
  const local = wb.slice(wb.indexOf("const findings = C.exposureFindings"), wb.indexOf('function pageProgressOf'));
  assert.ok(local.includes('data-period="\' + esc(handle + \':\' + from)'));
  assert.ok(!local.includes("t('下篇试试')"), '本地卡无前缀');
  const grok = wb.slice(wb.indexOf('const readings = C.exposureAdviceReadings'), wb.indexOf('const findings = C.exposureFindings'));
  assert.ok(grok.includes("t('下篇试试')"), 'grok 卡带前缀');
});

ok('CSS 数值照 styles.js:1294-1333', () => {
  for (const s of [
    '.xwb-vi{position:relative;display:flex;gap:8px;margin:7px -5px -2px;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:none;font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums}',
    '.xwb-vi-card{flex:0 0 100%;min-width:0;box-sizing:border-box;scroll-snap-align:start;padding:7px 9px;border:1px solid var(--line);border-radius:10px;background:var(--bg);overflow-wrap:anywhere}',
    '.xwb-vi-card:not(:only-child){flex-basis:calc(100% - clamp(30px,13%,42px))}',
    '.xwb-vi-card:last-child{scroll-snap-align:end}',
    '.xwb-vi-head{display:flex;align-items:center;gap:5px;margin-bottom:3px}',
    '.xwb-vi-head svg{flex:none;color:var(--blue)}',
    '.xwb-vi-head strong{white-space:nowrap}',
    ".xwb-vi-head>span::before{content:'·';margin-right:5px}",
    '.xwb-vi-action{display:block;margin-top:2px;text-wrap:balance}',
    '.xwb-vi-card[data-type="grok"] .xwb-vi-action{text-wrap:wrap}',
  ]) assert.ok(css.includes(s), s);
  assert.ok(!css.includes('.xwb-vi-body{display:inline'), 'body 不再 inline 11px');
  assert.ok(!css.includes('.xwb-vi-head{display:inline-flex'), 'head 不再 inline-flex');
});

console.log('round6a ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
