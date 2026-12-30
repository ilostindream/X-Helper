'use strict';
/* v1.9.151：左上角残留浮层修复——锚点失效的书签菜单/tooltip 不再夹到 (8,8)，
 * 面板 host 先定位后挂载，不在文档流左上角露文字残影。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8').replace(/\r\n/g, '\n');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const c = rd('src/content.js');
// 书签菜单：锚点断开/零尺寸/离屏 → 收起而非夹到左上角
ok(/if \(!bkAnchor\.isConnected\) \{ bkHideNow\(\); return; \}/.test(c), 'bk 锚点断开收起');
ok(/const offscreen = \(!r\.width && !r\.height\)/.test(c) && c.includes('if (offscreen) { bkHideNow(); return; }'), 'bk 零尺寸收起');
ok(/r\.bottom < 0 \|\| r\.top > window\.innerHeight/.test(c), 'bk 离屏收起');
ok(/if \(!bkAnchor \|\| !bkAnchor\.isConnected\) \{ bkHideNow\(\); return; \} \/\/ 无锚点不渲染/.test(c), 'bkRender 无锚点不渲染');
// 面板 host 先定位后挂载
ok(/rankHost\.style\.cssText = RANK_BASE_CSS \+ 'left:-9999px;top:-9999px;visibility:hidden;';\s*\n\s*document\.documentElement\.appendChild\(rankHost\);/.test(c), 'rank host 先定位后挂载');
ok(/host\.style\.cssText = 'all:initial;position:fixed;left:-9999px;top:-9999px;visibility:hidden;/.test(c), 'panel host 先定位');
const hostIdx = c.indexOf("host.id = 'xam-host';");
ok(c.indexOf('left:-9999px', hostIdx) < c.indexOf('document.documentElement.appendChild(host);', hostIdx), 'panel host 定位在挂载前');
// tooltip 锚点失效不显示
const tt = rd('src/tooltip-core.js');
ok(/if \(a\.isConnected === false\) \{ hide\(\); return; \}/.test(tt), 'tooltip 锚点断开不显示');
ok(/if \(ar\.width === 0 && ar\.height === 0\) \{ hide\(\); return; \}/.test(tt), 'tooltip 零尺寸不显示');
// 贴边收起 peek 条不露裁剪残字（v1.9.152）
ok(/\.rk\.docked:not\(\.docked-open\) > \* \{ visibility: hidden; \}/.test(c), 'rank peek 条内容隐形');
ok(/\.wrap\.docked:not\(\.docked-open\) > \* \{ visibility: hidden; \}/.test(c), 'panel peek 条内容隐形');
// 版本同步
const v = JSON.parse(rd('manifest.json')).version;
ok(rd('CHANGELOG.md').includes('## v' + v), 'changelog version');
ok(rd('src/popup.js').includes("'v" + v + "'"), 'popup version');
console.log('v1_9_151_stray_overlay: ' + n + ' pass');
