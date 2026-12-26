'use strict';
/* 工作台最小化↔展开丝滑过渡（第23轮 E 路）：移植原版 XGuru 0.1.45
 * main.js:4628-4705 panelMotionStart/panelSpring/animatePanelToggle、
 * styles.js:1576-1580 [data-unfolding]、1592-1598 .mini 按压回弹。
 * 咱们双卡常驻，旧卡收尾还原而非 remove，其余数值照搬。 */
const fs = require('fs');
const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

// 捕获/还原：切换前捕获、reduced-motion 与无 WAAPI 直切、反向取消在飞弹簧
ok(js.includes('const from = panelMotionStart();'), '切换前捕获旧卡轮廓');
ok(js.includes("window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return null;"), 'reduced-motion 不动画');
ok(js.includes('if (moving) moving.cancel();'), '反向切换先取消在飞弹簧');
ok(js.includes('const rect = (moving ? root : panel).getBoundingClientRect();'), '反向从可见轮廓续起');
ok(js.includes('animatePanelToggle(from, !collapsed);'), '落位后起动画、双向共用');
ok(!js.includes('xguru.org'), '不接 xguru.org');

// 弹簧数值照搬原版 panelSpring
for (const frag of [
  'Math.min(24, room - 4, to.height * .05)',
  'to.height * .075',
  'Math.max(opening ? 1 : 1.12,',
  'Math.log1p(Math.abs(travel) / Math.max(1, overshoot)) / Math.PI',
  'const steps = 40;',
  '2 * Math.PI * t * (.68 + .32 * t)',
  "(opening ? -.065 : .065) * speed + (1 - sy) * .35",
  "transformOrigin: 'right ' + edge",
]) ok(js.includes(frag), 'spring 含 ' + frag);

// 时长/交叉淡化照搬原版 animatePanelToggle
for (const frag of [
  'duration: opening ? 500 : 440',
  'const delay = opening ? 16 : 108;',
  "{ delay, duration: 74, easing: 'ease-in-out', fill: 'forwards' }",
  "{ delay: delay + 42, duration: 94, easing: 'ease-out', fill: 'backwards' }",
  'old.animate([fadeFrame(oldFrom), softText]',
  'next.animate([fadeFrame(nextFrom), clearText]',
  "filter: 'blur(2px)'",
  'old.inert = true;',
  "root.dataset.unfolding = '';",
  'delete root.dataset.unfolding;',
]) ok(js.includes(frag), 'toggle 含 ' + frag);
// 常驻双卡还原（原版 old.remove 的等价收尾）
for (const frag of ['leave.cancel(); enter.cancel();', 'old.style.cssText = oldCss;', 'old.inert = false;', 'old.hidden = true;'])
  ok(js.includes(frag), '还原含 ' + frag);
ok(js.includes('card !== leaving') && js.includes('fab !== leaving'), '动画中外部 applyCollapse 不藏叠层');

// CSS：unfolding 轮廓 + 迷你卡按压回弹（reduced-motion 下不生效）
for (const frag of [
  '.xwb-root[data-unfolding]{overflow:clip;border-radius:16px;background:var(--bg)}',
  '.xwb-root[data-unfolding]>:is(.xwb-minicard,.xwb-card){box-shadow:none}',
  '.xwb-root[data-unfolding]:not(.xwb-embedded){box-shadow:0 8px 28px rgba(0,0,0,.18),0 0 0 1px var(--line)}',
  '.xwb-root[data-unfolding] .xwb-body{pointer-events:none}',
  '.xwb-minicard{transform-origin:center bottom;transition:transform 85ms ease-out,box-shadow .15s ease}',
  '.xwb-minicard:active{transform:scale(1.009,.97)}',
  '.xwb-root.xwb-embedded .xwb-minicard{transform-origin:center top}',
]) ok(css.includes(frag), 'css 含 ' + frag);
ok(/@media \(prefers-reduced-motion:no-preference\)\{\n\.xwb-minicard\{transform-origin:center bottom/.test(css), '按压回弹仅 no-preference');

// 弹簧函数实测：抽源码求值，验起终点/过冲/锚点
const src = js.slice(js.indexOf('function panelSpring'), js.indexOf('function animatePanelToggle'));
const mk = (dockEmbedded) => new Function('dockEmbedded', 'window', src + '; return panelSpring;')(dockEmbedded, { innerHeight: 900 });
const from = { width: 300, height: 120, right: 900, bottom: 860, top: 740 };
const to = { width: 340, height: 560, right: 900, bottom: 860, top: 300 };
const open = mk(false)(from, to, true);
ok(open.length === 41, '41 帧采样');
ok(open[0].height === '120px' && open[40].height === '560px' && open[40].transform === 'none', '展开起终高度');
ok(open[0].transformOrigin === 'right bottom', '悬浮底锚 origin');
ok(open.some((f) => /scale\([^,]+, 1\.\d+\)/.test(f.transform)), '展开落地过冲 sy>1');
const close = mk(false)(to, from, false);
ok(close[0].height === '560px' && close[40].height === '120px', '收起起终高度');
const emb = mk(true)({ ...from, top: 100, bottom: 220 }, { ...to, top: 100, bottom: 660 }, true);
ok(emb[0].transformOrigin === 'right top', '嵌入顶锚 origin');
console.log('test_workbench_collapse_motion: ' + pass + ' passed');
