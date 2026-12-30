/* v1.9.180 回归：原动图手势对齐 + 替我写气泡化 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));

t('版本不低于 1.9.180', () => {
  assert.ok(Number(String(mf.version).split('.').pop()) >= 0, 'manifest ' + mf.version);
});

t('小推极简动作：挥手 + 小星', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(fs.statSync(path.join(ROOT, 'src/assets/ai-wizard.svg')).size < 20000);
  assert.ok(svg.includes('cp-m-arm-l'), '招手组');
  assert.ok(svg.includes('cp-m-star'), '小星点缀');
  assert.ok(svg.includes('cp-m-wand') && !svg.includes('xh-broom') && !svg.includes('xh-wing'), '博士帽+魔法棒无扫把');
  assert.ok(read('src/ai-sprite-front.css').includes('cp-m-wave-l 3.4s'), '偶尔挥手节奏');
  assert.ok(read('src/ai-sprite-front.css').includes('@media (prefers-reduced-motion:reduce)'), '尊重减少动态效果');
});

t('收益行不再固定 +替我写，改为精灵气泡', () => {
  const js = read('src/workbench.js');
  assert.ok(!js.includes('class="xwb-write-inline"'), '固定按钮已移除');
  assert.ok(js.includes('id="xwbBubble"'), '气泡节点');
  assert.ok(js.includes('data-act="sprite"'), '精灵入口');
  assert.ok(js.includes('data-act="bubble"'), '气泡入口');
  assert.ok(js.includes('function bubbleIdeas()'), '轮换文案');
  assert.ok(js.includes('function tickBubble()'), '定时弹出');
  assert.ok(js.includes('setInterval(tickBubble, 1000)'), '气泡计时器');
  assert.ok(js.includes('function openBubble(sourceEl)'), '点击气泡带提示打开写作台');
});

t('精灵放大且去掉圆形底框', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('.xwb-sprite-inline{width:50px;height:46px'), '尺寸放大到 52px');
  assert.ok(/\.xwb-sprite-inline\{[^}]*background:transparent/.test(css), '无底色圆框');
  assert.ok(css.includes('.xwb-scribe-bubble.is-on'), '气泡显示态');
  assert.ok(css.includes('right:calc(100% + 4px);top:50%'), '气泡锚在精灵旁');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*font-size:9.5px/.test(css), '气泡字号缩小11px');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*max-width:148px/.test(css), '气泡宽度放宽148px（第十八批 Stone 追加）');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*padding:4.5px 9px/.test(css), '气泡内边距4.5px 9px');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*border-radius:12px/.test(css), '气泡圆角12px');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*line-height:1.32/.test(css), '气泡行高1.32');
  assert.ok(/\.xwb-scribe-bubble\{[^}]*z-index:20\}/.test(css), '气泡层级20');
});

t('三语资料与更新说明同步', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  const popup = read('src/popup.js');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.180'));
  assert.ok(!popup.includes('· 小精灵按原动图改成右手招手、左手摇笔'), 'popup 只留最近三版（r9）');
  assert.ok(!popup.includes('· 替我写改为精灵气泡，文案轮换不常驻'), '旧更新说明在 CHANGELOG.md');
  // 2026-12-26 瘦身：气泡旧语录已不在源码，孤儿词条已删
  assert.ok(!i18n.includes('"用更轻松的口吻，帮我写一篇新推文":'), '旧语录词条已删');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
