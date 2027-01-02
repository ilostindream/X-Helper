/* 第二十四轮 E 路：工作台底栏对齐原版 0.1.45
 * 出处：xh-store/0.1.45_0/src/content/view.js:737-794 renderUpdateButton/renderFoot、
 *       styles.js:425-433/780-830 .foot/.foot-meta/.sync-st/.foot-ver/.chip/.foot-update/@container */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const mf = JSON.parse(read('manifest.json'));

ok('底栏结构：foot-meta（同步行+版本号下行）→links，不再有重复「更新数据」按钮', () => {
  const foot = js.slice(js.indexOf('class="xwb-foot"'), js.indexOf('class="xwb-foot"') + 2600);
  const order = ['xwb-foot-meta', 'xwb-foot-sync-row', 'id="xwbSync"', "versionBtnHtml('xwb-foot-ver')",
    'xwb-footlinks', '关注作者', 'xwb-foot-rate'];
  let at = -1;
  for (const k of order) { const i = foot.indexOf(k); assert.ok(i > at, k + ' 顺序'); at = i; }
  assert.ok(foot.includes('<div class="xwb-foot-meta">'), 'foot-meta 为 div 纵列');
  assert.ok(!foot.includes('id="xwbFootUpdate"'), '底栏不应再有重复更新数据按钮');
});

ok('同步文案「刚刚同步」非「刚刚已同步」（view.js:765）', () => {
  assert.ok(js.includes("L3('刚刚同步', 'just now'"));
  assert.ok(!js.includes('刚刚已同步'));
});
