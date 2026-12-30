'use strict';
/* 首装横幅 hidden 被内联 display:flex 压过（Stone 2026-12-28 实测）：
 * 非首装时横幅文案/按钮为空，但蓝 primary 空钮 + 白 dismiss 空钮常驻
 * 设置页右上角，点蓝钮跳 x.com 新窗口。布局必须走 CSS 且 [hidden] 压过。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const rd = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const html = rd('src/options.html'), css = rd('src/options.css');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('横幅默认 hidden 且无内联 display', () => {
  const m = html.match(/<div id="firstRunBanner"[^>]*>/);
  assert.ok(m, 'firstRunBanner 存在');
  assert.ok(/\bhidden\b/.test(m[0]), '默认 hidden');
  assert.ok(!/style="[^"]*display/.test(m[0]), '无内联 display 压 hidden');
});

t('布局走 CSS 且 [hidden] 明确 display:none', () => {
  assert.ok(/#firstRunBanner\s*\{[^}]*display:\s*flex/.test(css));
  assert.ok(/#firstRunBanner\[hidden\]\s*\{[^}]*display:\s*none/.test(css));
});

t('全站无 hidden + 内联 display:flex 同类残留', () => {
  for (const f of ['src/options.html', 'src/popup.html']) {
    assert.ok(!/hidden\s+style="[^"]*display/.test(rd(f)), f);
  }
});

console.log(`firstrun_banner_hidden: ${n} passed`);
