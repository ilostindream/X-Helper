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
  assert.ok(Number(String(mf.version).split('.').pop()) >= 180, 'manifest ' + mf.version);
});

t('小精灵动作对齐原 APNG：右手招手、左手摇笔', () => {
  const svg = read('src/assets/ai-wizard.svg');
  assert.ok(fs.statSync(path.join(ROOT, 'src/assets/ai-wizard.svg')).size < 20000);
  assert.ok(svg.includes('class="arm-wave"'), '右手招手组');
  assert.ok(svg.includes('class="arm-pen"'), '左手握笔组');
  assert.ok(svg.includes('class="wand"'), '笔对象');
  assert.ok(svg.includes('animation:xwWaveR 2.8s'), '右手连续招手节奏');
  assert.ok(svg.includes('animation:xwWand .9s'), '笔尖快速摇动节奏');
  assert.ok(svg.includes('transform-origin:37px 78px'), '右手肩部轴心');
  assert.ok(svg.includes('transform-origin:104px 70px'), '笔尖握持轴心');
  assert.ok(svg.includes('@media (prefers-reduced-motion:reduce)'), '尊重减少动态效果');
  assert.ok(svg.includes('.arm-wave,.arm-pen,.wand'), '新手部动画也被减少动态效果覆盖');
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
  assert.ok(css.includes('.xwb-sprite-inline{width:52px;height:52px'), '尺寸放大到 52px');
  assert.ok(/\.xwb-sprite-inline\{[^}]*background:transparent/.test(css), '无底色圆框');
  assert.ok(css.includes('.xwb-scribe-bubble.is-on'), '气泡显示态');
  assert.ok(css.includes('right:50px;top:-14px'), '气泡锚在精灵旁');
});

t('三语资料与更新说明同步', () => {
  const i18n = read('src/i18n-core.js');
  const popup = read('src/popup.js');
  assert.ok(popup.includes("'v1.9.180'"));
  assert.ok(popup.includes('· 小精灵按原动图改成右手招手、左手摇笔'));
  assert.ok(popup.includes('· 替我写改为精灵气泡，文案轮换不常驻'));
  for (const k of [
    '写条热点短评？', '给数据起个标题？', '润色一句开场白？', '换个口吻试试？',
    '借一个当前热点，写一条短评推文', '给这组创作数据起一个吸引人的标题',
    '帮我润色一句适合发在 X 上的开场白', '用更轻松的口吻，帮我写一篇新推文'
  ]) {
    assert.ok(i18n.includes('"' + k + '":'), k);
  }
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
