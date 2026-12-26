'use strict';
/* 第十五轮 C 区：content/悬浮/点击/路由/菜单遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const tt = read('tooltip-core.js');

// main.js:4181/4769 拖拽中不弹悬浮/菜单：五处 mouseenter 直开路径补 buttons 守卫
{
  for (const k of [
    "badge.addEventListener('mouseenter', (ev) => { if (!ev.buttons && ev.isTrusted !== false) showBadgeTip(badge); })",
    'if (ev.buttons || ev.isTrusted === false) return; if (quoted) ev.stopPropagation(); showHeatTip',
    "if (!ev.buttons && ev.isTrusted !== false && btn.dataset.xamMode !== 'reply') showWriteMenu(btn)",
    'if (ev.buttons || ev.isTrusted === false || !meta || (S && S.aiSpriteTweetEntry === false)',
  ]) assert.ok(content.includes(k), 'buttons 守卫 ' + k.slice(0, 40));
  // 浏览量按钮 click-only（main.js:10052-10065）：悬停不开卡，mouseleave 仅锚点走廊
  assert.ok(!content.includes("btn.addEventListener('mouseenter', (ev) => { if (!ev.buttons) openTip(); })"), '浏览量 mouseenter 开卡已删');
  assert.ok(content.includes('if (!tt || (tt.isShownFor && !tt.isShownFor(btn))) return;'), 'mouseleave 仅当前卡锚点');
  assert.ok(content.includes('if (tt && tt.isShownFor && tt.isShownFor(btn)) tt.hide();\n        else openTip();'), 'click toggle 开/关卡');
}

// main.js:9402 合成 Esc 不关层 + 7124 onTipOut containment 移入浮层子元素不算离开
{
  assert.ok(tt.includes("e.key !== 'Escape' || e.isTrusted === false"), 'tooltip Esc isTrusted');
  assert.ok(tt.includes('el.contains && el.contains(to)'), 'tooltip mouseout containment');
}

// main.js:7634 合成事件不触发发送：enterReply isTrusted
assert.ok(content.includes("if (!S.enterReply || e.key !== 'Enter' || e.isTrusted === false) return;"),
  'enterReply isTrusted');

// 书签菜单：view.js:6747 IME Enter 不新建；7044 focusin 保活/focusout 排关；
// 4749 canClose hover+focus-within；菜单项 menuitemcheckbox 键盘导航
{
  const key = content.slice(content.indexOf('async function bkOnKey'),
    content.indexOf('async function bkOnKey') + 1600);
  assert.ok(key.includes('if (ev.isComposing || ev.keyCode === 229 || ev.isTrusted === false) return;'), 'bk IME+合成守卫');
  assert.ok(key.includes("ev.key === 'ArrowDown'") && key.includes("ev.key === 'ArrowUp'"), 'bk 方向键');
  assert.ok(key.includes('bkOnClick({ target: item }, true)'), 'bk Enter/Space 同点击（内部放行）');
  assert.ok(content.includes('role="menuitemcheckbox" aria-checked='), 'bk item role/aria');
  assert.ok(content.includes("bkWrap.addEventListener('focusin'"), 'bk focusin 保活');
  assert.ok(content.includes("bkWrap.addEventListener('focusout', bkScheduleHide)"), 'bk focusout 排关');
  assert.ok(content.includes("bkWrap.matches(':hover')"), 'bk scheduleHide hover 守卫');
  assert.ok(content.includes('bkRestoreFocus'), 'bk 重渲染恢复焦点');
  assert.ok(content.includes('if (alive()) bkRender(\'error\')'), 'bk 旧请求失败不覆盖新菜单（第三十三轮 C 代次守卫）');
}

// AI 菜单：studio-actions.js:74 closePicker 复位 aria-expanded；
// 137-144 focusin/scroll 外部关 + resize 关；无焦点 ArrowUp 到末项
{
  const seg = content.slice(content.indexOf('function aiMenuOutside'),
    content.indexOf('function openAiMenu'));
  assert.ok(seg.includes("aiMenuBtn.setAttribute('aria-expanded', 'false')"), 'closeAiMenu 复位 aria');
  assert.ok(seg.includes("addEventListener('focusin', aiMenuOutside, true)"), 'AI focusin 外部关');
  assert.ok(seg.includes("addEventListener('scroll', aiMenuOutside"), 'AI scroll 外部关');
  assert.ok(seg.includes("addEventListener('resize', aiMenuResize"), 'AI resize 关');
  assert.ok(seg.includes('path.indexOf(aiMenuEl) >= 0 || (aiMenuBtn && path.indexOf(aiMenuBtn) >= 0)) return;'), 'AI 菜单自身滚动不关');
  assert.ok(seg.includes("i < 0 ? items.length - 1"), 'AI ArrowUp 无焦点到末项');
  assert.ok(seg.includes("i < 0 ? 0 : (i + 1)"), 'AI ArrowDown 无焦点到首项');
}

// studio-actions.js:142 resize 关选择器：创作悬停菜单 resize 收
{
  const seg = content.slice(content.indexOf("document.addEventListener('pointerdown', (ev) => {\n      if (ev.isTrusted === false) return; // 合成 pointerdown 不关创作菜单"),
    content.indexOf('function feedWriteBtn'));
  assert.ok(seg.includes("window.addEventListener('resize', (ev)"), 'writeMenu resize 关');
  assert.ok(seg.includes('hideWriteMenu(true)'), 'writeMenu resize hide');
}

// main.js:3759 hidePanelUi：路由收榜单连线 + 取消待跳转观察器
{
  const fn = content.slice(content.indexOf('function closeRouteFloatingLayers'),
    content.indexOf("window.addEventListener('message'", content.indexOf('function closeRouteFloatingLayers')));
  assert.ok(fn.includes('clearRankLink();'), '路由清连线');
  assert.ok(fn.includes('rankPendingJump = null;'), '路由取消待跳转');
}

// main.js:4319 role=button Enter/Space：榜单行/面板行/页脚键盘可达
{
  assert.ok(content.includes("row.setAttribute('role', 'button');"), 'rank row role');
  assert.ok(content.includes('rankListEl.addEventListener(\'keydown\''), 'rank row keydown');
  assert.ok(content.includes('data-act="sync" role="button" tabindex="0"'), 'panel row keyboard');
  assert.ok(content.includes('<a data-act="auto" role="button" tabindex="0">'), 'panel footer keyboard');
  // 第十三轮 C：Esc 分层处理器排在 Enter/Space 处理器之前，按注释定位后者
  const kbAt = content.indexOf("wrap.addEventListener('keydown'", content.indexOf('面板行/页脚键盘可达'));
  const seg = content.slice(kbAt, kbAt + 500);
  assert.ok(seg.includes("el.tagName === 'BUTTON') return;"), 'panel 原生 button 不双触发');
  assert.ok(seg.includes('e.keyCode === 229'), 'panel IME 守卫');
}

console.log('round15_c_content ok');
