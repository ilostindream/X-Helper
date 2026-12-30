'use strict';
/* 第十四轮 C 区：content/悬浮/点击/路由遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const tt = read('tooltip-core.js');
const tip = read('tip.js');

// main.js:9778 showVelocityPopover 先 hideWriteMenu(true)：流速卡与创作菜单不叠
{
  const seg = content.slice(content.indexOf('function showHeatTip'), content.indexOf('function showHeatTip') + 220);
  assert.ok(seg.includes('hideWriteMenu(true)'), 'showHeatTip 先收创作菜单');
  assert.ok(seg.includes('两浮层不叠'), '先收菜单注释');
}

// main.js:10332-10349 菜单点击先捕获 activeBtn 再 hide（hide 清 writeActiveBtn）
{
  const seg = content.slice(content.indexOf("const activeBtn = writeActiveBtn;"),
    content.indexOf('function openFloatingActionMenu'));
  assert.ok(seg.indexOf('const activeBtn') < seg.indexOf('hideWriteMenu(true)'), '先捕获后收菜单');
  assert.ok(seg.includes("openFeedWriting(meta.art, meta.id, 'quote', activeBtn"), 'quote 传捕获锚点');
  assert.ok(seg.includes("'quote', activeBtn,"), 'bar 传捕获锚点');
  assert.ok(!seg.includes(', writeActiveBtn'), '不再传已被清的 writeActiveBtn');
}

// main.js:3652 handleRouteChange + 3759 hidePanelUi：路由收全部锚定旧页浮层
{
  const fn = content.slice(content.indexOf('/* 路由切换收浮层'),
    content.indexOf("window.addEventListener('message'", content.indexOf('/* 路由切换收浮层')));
  for (const k of ['hideWriteMenu(true)', 'hideHeatTip()', 'hideBadgeTip()', 'bkHideNow()', 'closeAiMenu()']) {
    assert.ok(fn.includes(k), '路由收层含 ' + k);
  }
  assert.strictEqual((content.match(/closeRouteFloatingLayers\(\);/g) || []).length, 3,
    'route 消息、syncRouteTracking（800ms 轮询+回前台共用）与 hashchange 三入口共用收层');
}

// main.js:9287-9329 onDragStart：3px 阈值、起拖 hideTip、纯点击不贴边/不存位、贴边恢复
{
  assert.strictEqual((content.match(/Math\.abs\(cx - st\.sx\) \+ Math\.abs\(cy - st\.sy\) <= 3/g) || []).length
    + (content.match(/!panelDragMoved\(st, cx, cy\)/g) || []).length, 2,
    '面板+榜单双拖拽 3px 阈值');
  assert.strictEqual((content.match(/st\.moved = true;/g) || []).length, 2, '双拖拽 moved 标记');
  assert.ok(content.includes('if (drag.wasDock) { dock(drag.wasDock, grip && drag.el === grip); if (drag.wasOpen) setOpen(true); }'),
    '面板纯点击恢复贴边+展开');
  assert.ok(content.includes('if (drag.wasDock) { dockRank(drag.wasDock); if (drag.wasOpen) setRankDockOpen(true); }'),
    '榜单纯点击恢复贴边+展开');
  assert.strictEqual((content.match(/if \(drag\.moved\) flush\(\);/g) || []).length, 2,
    '未拖动不 flush 移位');
}

// main.js:7124 onTipOut containment + 4181 buttons 守卫：bk 悬停子元素间移动不误判
{
  assert.strictEqual((content.match(/bkInsideBtn\(btn, e\.relatedTarget\)/g) || []).length, 2,
    'bk mouseover/mouseout containment');
  assert.ok(content.includes('S.bookmarkFolders !== false && !e.buttons'), 'bk 拖拽中不弹');
}

// main.js:5683-5716 stopHotkeys：bk shadow 输入三键不冒泡（Esc 除外）
{
  for (const ev of ['keydown', 'keypress', 'keyup']) {
    assert.ok(content.includes("['" + ev + "', bkStopHotkeys]"), 'bk ' + ev + ' stopHotkeys');
  }
  assert.ok(content.includes("(t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && ev.key !== 'Escape'"),
    'bk stopHotkeys 口径');
}

// 分享菜单追加项 menuitem 键盘可达（原版菜单项皆 button）
{
  const seg = content.slice(content.indexOf("item.addEventListener('keydown'"),
    content.indexOf("item.addEventListener('keydown'") + 320);
  assert.ok(seg.includes("e.key === 'Enter' || e.key === ' '"), 'menuitem Enter/Space');
  assert.ok(seg.includes('e.keyCode === 229'), 'menuitem IME 守卫');
}

// view.js:6747 isImeKey：回车发送组词边界 229 不发送
{
  assert.ok(content.includes('e.isComposing || e.keyCode === 229) return; // isImeKey 组词边界 229 不发送'),
    'enterReply 229 守卫');
}

// main.js:7068/4181 拖拽中不弹悬浮：tooltip-core 委托 + tip.js
{
  assert.ok(tt.includes("['mouseover', (e) => {") && tt.includes('if (e.buttons) return; // 拖拽中不弹悬浮卡')
    && tt.includes('document.addEventListener(type, onReal(fn), true);'),
    'tooltip-core buttons 守卫（第33轮加合成守卫）');
  assert.ok(tip.includes('const hoverBlocked = (e) => syntheticEvent(e) || !!(e && e.buttons);'), 'tip buttons 守卫');
  // main.js:9402/7046 IME Esc 不关层
  assert.ok(tip.includes("e.key === 'Escape'") && tip.includes('!e.isComposing && e.keyCode !== 229'),
    'tip Esc IME 守卫');
}

console.log('round14_c_content ok');
