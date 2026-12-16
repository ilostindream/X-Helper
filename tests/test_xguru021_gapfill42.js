'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
global.window = global;
require(path.join(root, 'src/text-core.js'));
require(path.join(root, 'src/workbench-core.js'));
const C = global.XAM.WorkbenchCore;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// 面板隐藏时矩形为零：必须返回 null 排队，绝不算出左上角坐标
ok(C.metricPlacement({ left: 0, right: 0 }, 0, 258, 90, 1400, 900) === null, 'zero panel rect -> null');
ok(C.metricPlacement(null, 300, 258, 90, 1400, 900) === null, 'null panel -> null');
ok(C.metricPlacement({ left: NaN, right: 340 }, 300, 258, 90, 1400, 900) === null, 'NaN panel -> null');
ok(C.metricPlacement({ left: 1000, right: 1020 }, 300, 258, 90, 1400, 900) === null, 'sliver panel -> null');
// 面板在右侧（默认 right:14 top:64 宽340）：气泡贴面板左侧、精灵探头在气泡上方
let pos = C.metricPlacement({ left: 1046, right: 1386 }, 160, 258, 90, 1400, 900);
ok(pos.side === 'left' && pos.left === 1046 - 258 - 12 && pos.top === 115, 'beside panel sprite row ' + JSON.stringify(pos));
// 面板顶部区兜底 y=panel.top+96：气泡不越顶、精灵探头不被裁
pos = C.metricPlacement({ left: 1046, right: 1386 }, 64 + 96, 258, 90, 1400, 900);
ok(pos.top >= 55 && pos.left > 700, 'panel top area, never top-left');
// 面板拖到左侧：气泡放面板右侧
pos = C.metricPlacement({ left: 10, right: 350 }, 160, 258, 90, 1400, 900);
ok(pos.side === 'right' && pos.left === 362, 'panel left -> bubble right');

// 接线守卫：隐藏排队、精灵锚点、定位前藏视口外、无锚点不丢弃
const wb = read('src/workbench.js');
ok(wb.includes('function metricPanelRect()') && wb.includes('root.hidden || collapsed'), 'hidden panel guard');
ok(wb.includes('function metricDefer()') && wb.includes('queuedAt'), 'defer queue while hidden');
ok(wb.includes('METRIC_ANCHOR[a.kind]') && wb.includes('renderPeekSpirit'), 'metric row anchor + peek spirit（原版）');
ok(wb.includes("el.style.left = '-9999px'") && wb.includes("el.style.visibility = 'hidden'"), 'no top-left flash before placement');
ok(!wb.includes('if (!anchor) continue;'), 'missing anchor no longer discards bubble');
ok(wb.includes('metricQueue.length) showMetricNext()'), 'flush on panel visible/expand');
console.log('gapfill42 ' + n + '/' + n + ' passed');
