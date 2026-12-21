/* v1.9.181 回归：参考截图气泡样式、5 句原文与悬停蓝色胶囊 */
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
  assert.ok(Number(String(mf.version).split('.').pop()) >= 181, 'manifest ' + mf.version);
});

t('轮换气泡使用用户截图的 5 句原文', () => {
  const js = read('src/workbench.js');
  const core = read('src/ai-sprite-core.js');
  for (const line of [
    '点我出 3 版草稿',
    '把热帖写成一条？',
    '主人，写一篇吗？',
    '有灵感？点我写~',
    '今天发一条？✨'
  ]) {
    assert.ok(core.includes(line), line);
  }
  assert.ok(js.includes('getHeroSpiritThoughts'), '气泡文案走 core 原版清单');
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

t('白底淡蓝描边气泡样式对齐参考图', () => {
  const css = read('src/workbench.css');
  assert.ok(css.includes('border:1.5px solid #bfe6ff'), '淡蓝描边');
  assert.ok(css.includes('background:#fff'), '白底');
  assert.ok(css.includes('color:var(--fg)'), '灰黑文字');
  assert.ok(css.includes('border-radius:16px'), '圆角');
  assert.ok(css.includes('white-space:normal'), '支持两行换行');
  assert.ok(css.includes('border-right:1.5px solid #bfe6ff'), '指向精灵的小尖角');
});

t('三语资料与更新说明同步', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  const popup = read('src/popup.js');
  assert.ok(popup.includes("'v1.9.181'"));
  assert.ok(popup.includes('· 气泡改成参考截图的白底描边样式与 5 句原文'));
  assert.ok(popup.includes('· 悬停小精灵弹出蓝色「+ 帮我写稿」胶囊'));
  for (const k of [
    '点我出 3 版草稿', '把热帖写成一条？', '主人，写一篇吗？', '有灵感？点我写~', '今天发一条？✨',
    '帮我一次出 3 篇可选草稿', '把热帖写成一条推文', '有灵感？帮我写成一条推文',
    '今天发一条？帮我写一篇新推文', '帮我写稿'
  ]) {
    assert.ok(i18n.includes('"' + k + '":'), k);
  }
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
