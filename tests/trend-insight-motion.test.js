/* 趋势解读加载动效编排回归（商店版 main.js:4705-4796 + styles.js:386-582） */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const wb = read('src/workbench.js'), css = read('src/workbench.css');

ok('卡片 data-insight + ins-flight 精灵常驻标题位', () => {
  assert.ok(wb.includes('data-insight="trend"'));
  assert.ok(wb.includes('class="xwb-ins-flight"'));
  assert.ok(!wb.includes('xwb-reading-stage-spirit'));
  assert.ok(css.includes('.xwb-ins-flight{position:absolute;inset:var(--iy) calc(var(--ix) + 22px) calc(var(--iy) + 22px) var(--ix);transform-origin:11px 11px'));
});
ok('精灵飞入/飞回原版时长缓动', () => {
  assert.ok(wb.includes('const duration = busy ? 480'));
  assert.ok(wb.includes('Math.min(520, elapsed * 1.2)'));
  assert.ok(css.includes('animation:xwb-ins-fly var(--xwb-ins-duration) cubic-bezier(.32,.14,.36,1)'));
  assert.ok(css.includes('animation:xwb-ins-home var(--xwb-ins-duration) cubic-bezier(.52,0,.32,1)'));
  assert.ok(css.includes('--xwb-ins-zoom:2.55'));
});
ok('热点行光点环绕汇聚：3 行/起源/路径/3s 错峰', () => {
  assert.ok(wb.includes('function mountInsightStreams(card, startDelay)'));
  assert.ok(wb.includes('[0.23, 0.64, 0.34]'));
  assert.ok(wb.includes('const period = 3000'));
  assert.ok(wb.includes('width * 0.435'));
  assert.ok(wb.includes('cy + 100') && wb.includes('cy + 54'));
  assert.ok(wb.includes("stream.innerHTML = '<i></i><i></i><i></i>'"));
  assert.ok(css.includes('offset-path:var(--xwb-ins-path)'));
  assert.ok(css.includes('@keyframes xwb-ins-absorb{0%{offset-distance:0%'));
  assert.ok(css.includes('animation-delay:calc(var(--xwb-ins-stagger) + 105ms)'));
  assert.ok(css.includes('animation-delay:calc(var(--xwb-ins-stagger) + 185ms)'));
});
ok('重绘相位续接 read/syncInsightMotion 接线', () => {
  assert.ok(wb.includes('function readInsightMotion(card)'));
  assert.ok(wb.includes('function syncInsightMotion(previous, card)'));
  assert.ok(wb.includes("readInsightMotion(body.querySelector('[data-insight]'))"));
  assert.ok(wb.includes("syncInsightMotion(previousInsight, body.querySelector('[data-insight]'))"));
  assert.ok(wb.includes("card.style.setProperty('--xwb-ins-delay', -age + 'ms')"));
});
ok('轨道/星光/曲线自有数值', () => {
  assert.ok(css.includes('@keyframes xwb-ins-orbit{to{stroke-dashoffset:-184}}'));
  assert.ok(wb.includes('d="M30 14Q31.4 21.6 39 23Q31.4 24.4 30 32Q28.6 24.4 21 23Q28.6 21.6 30 14"'));
  assert.ok(css.includes('.xwb-ins-star:nth-last-child(2){fill:var(--xh-blue)}'));
  assert.ok(css.includes('56%,82%{stroke-dashoffset:0;opacity:.9}'));
});
ok('热点行查看原帖紧跟正文 + 长文截断定位', () => {
  assert.ok(wb.includes("t('查看原帖') + ' ↗</a>'"));
  assert.ok(wb.includes("'https://x.com/i/status/' + x.id"));
  assert.ok(css.includes('.xwb-post-original{white-space:nowrap;margin-inline-start:5px;font-size:12.5px;color:var(--xh-blue)'));
  assert.ok(css.includes('-webkit-line-clamp:4'));
  assert.ok(css.includes('shape-outside:inset(75% 0 0)'));
  assert.ok(wb.includes("el.classList.add('xwb-is-long')"));
});
ok('光点不被热点行裁剪：ins-source 豁免 content-visibility（原版行无此裁剪）', () => {
  assert.ok(css.includes('.xwb-row{content-visibility:auto'));
  assert.ok(css.includes('.xwb-ins-source{position:relative;content-visibility:visible}'));
  /* Stone 要求展示完整：stream z5 压过吸顶工具栏 hotbar z4（原版 z1 在后），pointer-events:none 不挡点击 */
  assert.ok(css.includes('.xwb-ins-stream{display:block;position:absolute;inset:0;z-index:5;border-radius:9px;pointer-events:none'));
  assert.ok(css.includes('.xwb-hotbar{position:sticky;top:0;z-index:4'));
});
ok('reduced-motion 停汇聚与法阵', () => {
  assert.ok(wb.includes("matchMedia('(prefers-reduced-motion: reduce)').matches) return;"));
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce){.xwb-ins-spell{display:none}'));
});
ok('借势写/写引用贴结构化来源 + quote 模式绑定', () => {
  assert.ok(wb.includes("mode: 'quote', quoteSelf: true")); // 第五轮B radar-quote=quoteSelf（main.js:8274）
  assert.ok(wb.includes("W.openWriting('', sourceEl, { source, task: 'write' })"));
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes("intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(quoteUrl)"));
  assert.ok(front.includes('quotePublishUrl'));
  assert.ok(css.includes('.xwb-radar-quote{position:absolute;bottom:100%;right:0'));
});
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
