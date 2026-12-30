'use strict';
/* 迷你卡左侧 hover 拖动手柄（Stone 2026-12-24 要求移植截图功能）：
 * 对照原版 上游 0.1.45 view.js:628-631 renderMoveGrip / 5824 迷你卡挂载、
 * styles.js:280 --grip-width / 4668-4696 .panel-grip、main.js:6240-6248 方向键 16px。 */
const fs = require('fs');
const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

// 结构：手柄按钮在迷你卡内、三语标签
ok(js.includes("shellGripHtml('xwb-mini-grip', 'xwbFabGrip')") && js.includes('function shellGripHtml(cls, id)'), '手柄按钮存在');
ok(js.includes("L3('拖动或用方向键移动窗口', 'Drag or use the arrow keys to move this window', 'ドラッグまたは方向キーでウィンドウを移動')"), '三语标签');
ok(!js.includes('上游域名'), '不接 上游域名');

// 样式自有数值
for (const frag of [
  'right:100%;top:11px;width:23px;height:37px',
  'border-radius:9px 0 0 9px',
  'box-shadow:-3px 3px 9px rgba(0,0,0,.08)',
  'width:13px;height:20px;background:radial-gradient(circle,currentColor 1.9px,transparent 2.2px) 0 0/6.5px 6.5px',
  'color:color-mix(in srgb,var(--mute) 70%,var(--bg))',
  '.xwb-mini-grip:active,.xwb-panel-grip:active,.xwb-hotpeek-grip:active',
  '.xwb-root:not(:hover)>.xwb-panel-grip:not(:focus-visible,:active),.xwb-hotpeek-wrap:not(:hover)>.xwb-hotpeek-grip:not(:focus-visible,:active){opacity:0;pointer-events:none}',
  'transition:opacity .11s ease',
  '.xwb-root.xwb-collapsed .xwb-panel-grip{display:none}',
]) ok(css.includes(frag), 'css 含 ' + frag);

// 行为：手柄点击不展开、方向键 16px 移动落盘
ok(js.includes("e.target.closest('.xwb-mini-grip')) return; // 手柄只拖动"), '手柄点击不展开');
ok(js.includes('ArrowUp: [0, -16]') && js.includes('savePanelPos(c.x, c.y)'), '方向键 16px 移动并落盘');

// 大工作台手柄（Stone 2026-12-24 截图要求，数值与迷你卡一致）
ok(js.includes("shellGripHtml('xwb-panel-grip', 'xwbPanelGrip')"), '大面板手柄存在');
ok(js.includes('[head, mini, grip].forEach'), '大面板手柄走 bindDrag');
ok(css.includes('.xwb-mini-grip,.xwb-panel-grip,.xwb-hotpeek-grip{position:absolute;right:100%'), '大面板手柄共用数值');
console.log('mini_grip_hover: ' + pass + ' passed');

/* 手柄专项回归（2026-12-24）：贴左缘出屏 + 拖后吞点击。
 * 场景构造：手柄在面板左外 24px，旧钳制左留白 8 → 手柄 -16..8 大半出屏；
 * 新口径左留白 32（24+8），窄屏放不下时让步右缘、靠 CSS 限宽补齐。 */
const C = require('../src/workbench-core.js');
const M = { left: 32, right: 8, top: 8, bottom: 8 };
ok(C.clampPanelPos(-50, 100, 340, 500, 1280, 800, M).x === 32, '贴左缘钳到 32，手柄 8..32 完整在屏');
ok(C.clampPanelPos(8, 8, 340, 500, 1280, 800, M).x === 32, '旧存量位置 x=8 读回自动右移');
ok(C.clampPanelPos(9999, 9999, 340, 500, 1280, 800, M).x === 932, '右缘仍留 8');
ok(C.clampPanelPos(-50, 100, 320, 500, 360, 640, M).x === 32, '窄屏 360 卡宽 320（CSS 限宽后）左缘 32');
ok(C.clampPanelPos(9999, 100, 340, 500, 360, 640, M).x === 12, '放不下时左留白让步、面板右缘优先在屏');
ok(C.clampPanelPos(-50, 9999, 300, 150, 1000, 800, 8).x === 8, '数字 margin 旧口径不变');
ok((js.match(/window\.innerHeight, PANEL_MARGIN/g) || []).length === 5, '五处钳制（拖/双手柄键/存量/收起）全走 PANEL_MARGIN');
ok(js.includes('setTimeout(() => { dragMoved = false; }, 0)'), '拖后 dragMoved 下一任务清，不吞下次展开');
ok(css.includes('@media (max-width:420px)') && css.includes('calc(100vw - 40px)'), '窄屏限宽预留手柄位');
ok(css.includes('.xwb-root.xwb-collapsed:not(.xwb-embedded){max-width:calc(100vw - 40px)}'), '收起态窄屏同样预留');
console.log('mini_grip_hover (grip regression): ' + pass + ' passed total');
