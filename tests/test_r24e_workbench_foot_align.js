/* 第二十四轮 E 路：工作台底栏对齐原版 0.1.45
 * 出处：xguru-store/0.1.45_0/src/content/view.js:737-794 renderUpdateButton/renderFoot、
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

ok('底栏结构：foot-meta（同步行+版本号下行）→更新数据→links（view.js:780-794）', () => {
  const foot = js.slice(js.indexOf('class="xwb-foot"'), js.indexOf('class="xwb-foot"') + 2600);
  const order = ['xwb-foot-meta', 'xwb-foot-sync-row', 'id="xwbSync"', "versionBtnHtml('xwb-foot-ver')",
    'id="xwbFootUpdate"', 'xwb-footlinks', 'xwb-foot-gh', '关注作者', 'xwb-foot-rate'];
  let at = -1;
  for (const k of order) { const i = foot.indexOf(k); assert.ok(i > at, k + ' 顺序'); at = i; }
  assert.ok(foot.includes('<div class="xwb-foot-meta">'), 'foot-meta 为 div 纵列');
});

ok('同步文案「刚刚同步」非「刚刚已同步」（view.js:765）', () => {
  assert.ok(js.includes("L3('刚刚同步', 'just now'"));
  assert.ok(!js.includes('刚刚已同步'));
});

ok('版本号显咱们自己的 manifest 版本、不写原版号', () => {
  assert.strictEqual(mf.version, '1.9.283');
  assert.ok(js.includes('chrome.runtime.getManifest().version'), 'extVersion 读 manifest');
  const foot = js.slice(js.indexOf('class="xwb-foot"'), js.indexOf('class="xwb-foot"') + 2600);
  assert.ok(!foot.includes('0.1.45'), '底栏无原版版本号');
  assert.ok(css.includes('.xwb-foot-ver-dot{width:6px;height:6px'), '蓝点 6px（styles.js:799-802）');
});

ok('更新数据按钮：chip foot-update + sync 图标 + lang（view.js:737-744）', () => {
  assert.ok(js.includes('class="xwb-foot-chip xwb-foot-update" id="xwbFootUpdate" data-act="sync-now"'));
  assert.ok(js.includes("L3('更新数据', 'Update data'"));
  assert.ok(js.includes("L3('更新中…', 'Updating…'"));
  assert.ok(js.includes('data-idle-label'), '同步中撑宽');
});

ok('更新数据接既有真刷新链（与头部立即同步共用 triggerManualSync）', () => {
  assert.ok(js.includes("($('xwbFootUpdate') || { addEventListener() {} }).addEventListener('click'"));
  const seg = js.slice(js.indexOf('function triggerManualSync()'), js.indexOf('function triggerManualSync()') + 2400);
  assert.ok(seg.includes('earningsSync') && seg.includes('S.now()'), '真同步请求');
  assert.ok(seg.includes("setSyncBtnState(true, 'manual')")); // r25a 三路状态标 source
  const paint = js.slice(js.indexOf('function setSyncBtnState'), js.indexOf('function setSyncBtnState') + 1600);
  assert.ok(paint.includes("$('xwbFootUpdate')") && paint.includes("'spinning'") && paint.includes('aria-busy'), '底栏钮同步中态');
});

ok('关注作者无 ↗、好评星为金色 span（view.js:791-792）', () => {
  assert.ok(!js.includes("esc(t('关注作者')) + ' ↗'"));
  assert.ok(js.includes('<span class="xwb-rate-star" aria-hidden="true">★</span> '));
  assert.ok(css.includes('.xwb-foot .xwb-rate-star{color:var(--gold)}'));
  assert.ok(!css.includes('.xwb-foot-chip.xwb-foot-rate{color:var(--blue)'), '好评 chip 无蓝底特殊式');
});

ok('CSS 数值：foot/chip/foot-update/@container 照 styles.js:780-830', () => {
  for (const s of [
    '.xwb-foot{display:flex;flex:none;container-type:inline-size;justify-content:space-between;align-items:center;gap:4px;padding:7px 9px 7px 10px',
    '.xwb-foot-sync-row{display:flex;align-items:center;gap:4px;min-width:0;max-width:100%}',
    '.xwb-footlinks{display:flex;gap:3px',
    'height:24px;padding:0 6px;border-radius:12px',
    'font-size:11.5px;font-weight:600',
    '.xwb-foot .xwb-foot-update{flex:none;border:0;font-weight:650;height:26px;border-radius:14px',
    '.xwb-foot .xwb-foot-update svg{width:14px;height:14px;color:inherit}',
    '.xwb-foot .xwb-foot-update.spinning{color:var(--text-link)',
    '@container (max-width:350px)',
    '@container (max-width:310px)',
    '@container (max-width:392px)',
    'width:25px;justify-content:center;padding:0;gap:0;font-size:0',
    '.xwb-foot-meta{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:1px;min-width:0;line-height:1.25}',
    '.xwb-sync-st.st-ok i{background:#00ba7c;box-shadow:0 0 0 3px rgba(0,186,124,.16)}',
  ]) assert.ok(css.includes(s), '缺 ' + s);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
