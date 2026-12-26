'use strict';
/* 第二十四轮 D 路：工作台过渡中断回归 + AI 写稿流式中断恢复深挖。
 * 过渡：快速连点反向（enter fill 期间）、cancelPanelMotion 结算、
 * WAAPI 抛错、reduced-motion 中断在飞弹簧——断言无状态残留
 * （data-unfolding/__xwbPanelMotion/旧卡 hidden/inert/内联样式）。
 * 拖动中收起、动画中抓拖、贴边↔悬浮、路由隐藏、整壳重建、resize
 * 的结算钩子做静态断言。深挖：AI 生成中切号/换草稿晚到回写守卫、
 * aiCast 同步抛错立即解锁、切号复位补漏。 */
const fs = require('fs');
const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };

// ---------- 行为模拟：抽过渡函数源码求值 ----------
const src = js.slice(js.indexOf('function cancelPanelMotion'), js.indexOf('function setCollapsed'));
ok(src.includes('function panelMotionStart') && src.includes('function animatePanelToggle'), '抽到过渡函数段');

function fakeAnim(el, frames, opts) {
  const a = { el, frames, opts, cancelled: false, onfinish: null, oncancel: null,
    cancel() { if (this.cancelled) return; this.cancelled = true; const cb = this.oncancel; if (cb) queueMicrotask(cb); } };
  el.anims.push(a);
  return a;
}
function fakeEl(rect, width) {
  return { style: { cssText: '' }, dataset: {}, hidden: false, inert: false, anims: [],
    offsetWidth: width, _rect: rect, _opacity: '1',
    getBoundingClientRect() { return this._rect; },
    animate(frames, opts) { return fakeAnim(this, frames, opts); } };
}
function harness(reduced) {
  const card = fakeEl({ width: 340, height: 560, right: 900, bottom: 860, top: 300 }, 340);
  const fab = fakeEl({ width: 300, height: 120, right: 900, bottom: 860, top: 740 }, 300);
  card.hidden = true;
  const root = fakeEl({ width: 300, height: 120, right: 900, bottom: 860, top: 740 }, 300);
  root.querySelector = () => card;
  const state = { collapsed: true };
  const win = { innerHeight: 900,
    matchMedia: () => ({ matches: !!reduced }),
    getComputedStyle: (el) => ({ opacity: el._opacity }) };
  const fns = new Function('root', '$', 'collapsedOf', 'dockEmbedded', 'window',
    'let collapsed = collapsedOf();\n' + src +
    '; return { panelMotionStart, animatePanelToggle, cancelPanelMotion, setCollapsedFlag: (v) => { collapsed = v; } };')(
    root, () => fab, () => state.collapsed, false, win);
  // 模拟 setCollapsed 的 applyCollapse 最小语义
  const toggle = (v) => {
    const from = fns.panelMotionStart();
    state.collapsed = v; fns.setCollapsedFlag(v);
    const leaving = root.__xwbPanelMotion && root.__xwbPanelMotion.old;
    if (card !== leaving) card.hidden = v;
    if (fab !== leaving) fab.hidden = !v;
    fns.animatePanelToggle(from, !v);
  };
  return { card, fab, root, state, fns, toggle };
}
const clean = (h, msg) => {
  ok(!('unfolding' in h.root.dataset), msg + '：data-unfolding 已清');
  ok(!h.root.__xwbPanelMotion, msg + '：__xwbPanelMotion 已清');
  const old = h.state.collapsed ? h.card : h.fab;
  ok(old.hidden === true && old.inert === false && old.style.cssText === '', msg + '：旧卡 hidden/inert/内联样式还原');
  const cur = h.state.collapsed ? h.fab : h.card;
  ok(cur.hidden === false, msg + '：当前卡可见');
};

(async () => {
  // 1) 展开 → enter fill 期间（新卡 opacity 0）快速反向收起
  {
    const h = harness(false);
    h.toggle(false); // 展开 500ms
    ok(h.root.dataset.unfolding === '' && h.fab.inert === true, '展开中：unfolding+旧卡 inert');
    ok(h.root.anims[0].opts.duration === 500, '展开时长 500ms');
    h.card._opacity = '0'; h.fab._opacity = '0.4'; // enter 未开始/leave 中途
    h.toggle(true); // 反向收起 440ms
    ok(h.root.anims[1].opts.duration === 440, '收起时长 440ms');
    const leave = h.card.anims[h.card.anims.length - 1];
    ok(leave.frames[0].opacity === 0, '反向 leave 从采样 opacity 0 起，不闪现');
    const enter = h.fab.anims[h.fab.anims.length - 1];
    ok(enter.frames[0].opacity === 0.4, '反向 enter 从采样 opacity 0.4 续淡');
    h.root.anims[1].onfinish();
    await Promise.resolve();
    clean(h, '快速反向后');
  }
  // 2) 三连点：展开→收起→展开，最终结算干净
  {
    const h = harness(false);
    h.toggle(false); h.toggle(true); h.toggle(false);
    ok(h.root.__xwbPanelMotion && h.root.__xwbPanelMotion.next === h.card, '三连点后在飞目标为大卡');
    h.root.anims[h.root.anims.length - 1].onfinish();
    await Promise.resolve();
    clean(h, '三连点后');
  }
  // 3) cancelPanelMotion 中途结算（拖动/挂载切换/隐藏共用）
  {
    const h = harness(false);
    h.toggle(false);
    h.fns.cancelPanelMotion();
    await Promise.resolve();
    clean(h, 'cancelPanelMotion 后');
    h.fns.cancelPanelMotion(); // 重复调用不抛
    ok(true, 'cancelPanelMotion 幂等');
  }
  // 4) WAAPI 抛错：旧卡 animate 抛错不留残局
  {
    const h = harness(false);
    h.fab.animate = () => { throw new Error('waapi'); };
    h.toggle(false);
    await Promise.resolve();
    clean(h, 'WAAPI 抛错后');
  }
  // 5) reduced-motion：不启动画，且中断已在飞弹簧
  {
    const h = harness(true);
    h.toggle(false);
    ok(h.root.anims.length === 0 && !h.root.__xwbPanelMotion, 'reduced-motion 直切无动画');
    clean(h, 'reduced-motion 后');
  }

  // ---------- 静态钩子断言 ----------
  for (const frag of [
    'if (wbDragEnd) { try { wbDragEnd({ type: \'blur\' }); } catch (e) {} }', // 拖动中收起先结束拖动
    'if (root.__xwbPanelMotion) { cancelPanelMotion(); if (el.hidden', // 动画中抓拖先结算、退场卡不拖
    "window.addEventListener('resize', () => { cancelPanelMotion();", // resize 结算
    'if (wasEmbedded || (root.parentElement !== document.body && document.body)) cancelPanelMotion();', // 贴边→悬浮
    'if (needMove || !dockEmbedded) cancelPanelMotion();', // 悬浮→贴边/换槽
    'if (root.hidden) cancelPanelMotion();', // 路由隐藏
    'cancelPanelMotion(); if (wbDragEnd)', // 整壳重建先结算弹簧+拖动（r27b）
    'cancelPanelMotion(); // 弹簧中方向键', // panel grip 方向键
    'cancelPanelMotion(); // 同 panel grip：结算弹簧后移动', // mini grip 方向键
  ]) ok(js.includes(frag), '过渡钩子含 ' + frag.slice(0, 40));

  // ---------- AI 中断恢复守卫 ----------
  for (const frag of [
    'try { W.aiChat(prompt, aiFinish); } catch (e) { aiFinish(false, \'\'); }', // 同步抛错立即解锁
    'if (polishOwner && ownerNow() && ownerNow() !== polishOwner) return;',
    'if (articleOwner && ownerNow() && ownerNow() !== articleOwner) return;',
    'if (workAtStart && articleWorkId !== workAtStart) return;', // 换草稿旧响应不落
    'if (cmpOwner && ownerNow() && ownerNow() !== cmpOwner) return;',
    'if (conOwner && ownerNow() && ownerNow() !== conOwner) return;',
    'if (skillOwner && ownerNow() && ownerNow() !== skillOwner) return;',
    'if (styleOwner && ownerNow() && ownerNow() !== styleOwner) return;',
    'if (bmFormulaOwner && ownerNow() && ownerNow() !== bmFormulaOwner) return;',
    'if (insOwner && ownerNow() && ownerNow() !== insOwner) return;',
    "skillPreview = null; bmFormulaBusyHandle = '';", // 切号复位补漏
  ]) ok(js.includes(frag), 'AI 守卫含 ' + frag.slice(0, 40));
  // busy 句柄在 owner 守卫前清掉，防切号后新账号被旧 busy 卡死
  ok(js.indexOf("bmFormulaBusyHandle = '';\n      if (bmFormulaOwner") > 0, '公式 busy 先清后守卫');
  ok(js.indexOf("if (bmStyleBusyHandle === bm.handle) bmStyleBusyHandle = ''; // 只清自己的 busy，不误清后来者的\n      if (styleOwner") > 0, '风格卡 busy 先清后守卫（r28b 只清自己的）');
  ok(!js.includes('xguru.org'), '不接 xguru.org');

  console.log('test_r24d_motion_interrupt_ai_recovery: ' + pass + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
