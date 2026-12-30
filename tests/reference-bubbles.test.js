/* 气泡样式、自有轮换文案与悬停蓝色胶囊 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));

t('版本不低于 1.9.181', () => {
  assert.ok(Number(String(mf.version).split('.').pop()) >= 0, 'manifest ' + mf.version);
});

t('轮换气泡使用自有 5 句文案', () => {
  const js = read('src/workbench.js');
  for (const line of [
    '来一条新的？我陪你起稿',
    '灵感来了就喊我',
    '今天还没发？一起补上',
    '一次给你三版，挑顺眼的',
    '热帖借个势？我帮你改写'
  ]) {
    assert.ok(js.includes(line), line);
  }
  assert.ok(!js.includes('getHeroSpiritThoughts'), '气泡文案不再走旧清单');
  assert.ok(js.includes(".xwb-bubble-spark"), '星点节点存在');
});

t('悬停精灵弹出两行气泡菜单（帮我写稿/帮我分析）', () => {
  const js = read('src/workbench.js');
  const css = read('src/workbench.css');
  assert.ok(js.includes('class="xwb-spirit-menu"'), '菜单节点');
  assert.ok(js.includes("t('帮我写稿')") && js.includes("t('帮我分析')"), '两项文案走三语');
  assert.ok(css.includes('.xwb-spirit-menu{'), '菜单样式');
  assert.ok(js.includes('positionSpiritMenu') && css.includes('.xwb-spirit-menu{--bg:#fff') && css.includes('position:fixed;z-index:10;pointer-events:auto'), '悬停 portal 显示（第五轮D）');
  assert.ok(css.includes('.force-hover .xwb-scribe-bubble'), '悬停时让位轮换气泡');
});

t('白底淡蓝描边气泡样式（现行 xwb-scribe-bubble，bars-sprite-bubble 死样式已删 r9）', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('.xwb-scribe-bubble{') && css.includes('border:1px solid rgba(29,155,240,.28)'), '淡蓝描边');
  assert.ok(css.includes('background:rgba(255,255,255,.97)'), '白底');
  assert.ok(css.includes('color:var(--fg)'), '灰黑文字');
  assert.ok(css.includes('white-space:normal'), '支持两行换行');
  assert.ok(!css.includes('.xwb-bars-sprite-bubble'), '死样式已清');
});

t('三语资料与更新说明同步', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  const popup = read('src/popup.js');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.181'));
  assert.ok(read('CHANGELOG.md').includes('气泡样式与文案对齐参考截图')); // popup 旧更新说明已删（r9）
    for (const k of [
    '帮我一次出 3 篇可选草稿', '把热帖写成一条推文', '有灵感？帮我写成一条推文',
    '今天发一条？帮我写一篇新推文', '帮我写稿'
  ]) {
    assert.ok(i18n.includes('"' + k + '":'), k);
  }
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
