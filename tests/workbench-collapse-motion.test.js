'use strict';
/* 工作台最小化↔展开过渡：自有动效参数，双卡常驻，旧卡收尾还原。 */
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
ok(!js.includes('上游域名'), '不接 上游域名');

// 弹簧自有数值 panelSpring
for (const frag of [
  'Math.min(22, room - 5, to.height * .046)',
  'to.height * .068',
  'Math.max(opening ? .96 : 1.08,',
  'Math.log1p(Math.abs(travel) / Math.max(1, overshoot)) / Math.PI',
  'const steps = 36;',
  '2 * Math.PI * t * (.64 + .36 * t)',
  "(opening ? -.058 : .058) * speed + (1 - sy) * .32",
  "transformOrigin: 'right ' + edge",
]) ok(js.includes(frag), 'spring 含 ' + frag);

// 时长/交叉淡化自有数值 animatePanelToggle
for (const frag of [
  'duration: opening ? 480 : 425',
  'const delay = opening ? 14 : 100;',
  "{ delay, duration: 70, easing: 'ease-in-out', fill: 'forwards' }",
  "{ delay: delay + 38, duration: 88, easing: 'ease-out', fill: 'backwards' }",
  'old.animate([fadeFrame(oldFrom), softText]',
  'next.animate([fadeFrame(nextFrom), clearText]',
  "filter: 'blur(1.8px)'",
  'old.inert = true;',
  "root.dataset.unfolding = '';",
  'delete root.dataset.unfolding;',
]) ok(js.includes(frag), 'toggle 含 ' + frag);
// 常驻双卡还原收尾
for (const frag of ['leave.cancel(); enter.cancel();', 'old.style.cssText = oldCss;', 'old.inert = false;', 'old.hidden = true;'])
  ok(js.includes(frag), '还原含 ' + frag);
ok(js.includes('card !== leaving') && js.includes('fab !== leaving'), '动画中外部 applyCollapse 不藏叠层');

// CSS：unfolding 轮廓 + 迷你卡按压回弹（reduced-motion 下不生效）
for (const frag of [
  '.xwb-root[data-unfolding]{overflow:clip;border-radius:var(--xh-radius-panel);background:var(--bg)}',
  '.xwb-root[data-unfolding]>:is(.xwb-minicard,.xwb-card){box-shadow:none}',
  '.xwb-root[data-unfolding]:not(.xwb-embedded){box-shadow:0 7px 26px rgba(0,0,0,.17),0 0 0 1px var(--line)}',
  '.xwb-root[data-unfolding] .xwb-body{pointer-events:none}',
  '.xwb-minicard{transform-origin:center bottom;transition:transform 80ms ease-out,box-shadow .14s ease}',
  '.xwb-minicard:active{transform:scale(1.008,.972)}',
  '.xwb-root.xwb-embedded .xwb-minicard{transform-origin:center top}',
]) ok(css.includes(frag), 'css 含 ' + frag);
ok(/@media \(prefers-reduced-motion:no-preference\)\{\n\.xwb-minicard\{transform-origin:center bottom/.test(css), '按压回弹仅 no-preference');

// 弹簧函数实测：抽源码求值，验起终点/过冲/锚点
const src = js.slice(js.indexOf('function panelSpring'), js.indexOf('function animatePanelToggle'));
const mk = (dockEmbedded) => new Function('dockEmbedded', 'window', src + '; return panelSpring;')(dockEmbedded, { innerHeight: 900 });
const from = { width: 300, height: 120, right: 900, bottom: 860, top: 740 };
const to = { width: 340, height: 560, right: 900, bottom: 860, top: 300 };
const open = mk(false)(from, to, true);
ok(open.length === 37, '37 帧采样');
ok(open[0].height === '120px' && open[36].height === '560px' && open[36].transform === 'none', '展开起终高度');
ok(open[0].transformOrigin === 'right bottom', '悬浮底锚 origin');
ok(open.some((f) => /scale\([^,]+, 1\.\d+\)/.test(f.transform)), '展开落地过冲 sy>1');
const close = mk(false)(to, from, false);
ok(close[0].height === '560px' && close[36].height === '120px', '收起起终高度');
const emb = mk(true)({ ...from, top: 100, bottom: 220 }, { ...to, top: 100, bottom: 660 }, true);
ok(emb[0].transformOrigin === 'right top', '嵌入顶锚 origin');
console.log('workbench_collapse_motion: ' + pass + ' passed');
