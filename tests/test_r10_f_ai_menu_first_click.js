'use strict';
/* 第十轮 F 路回归：AI写稿按钮首击不弹菜单（Stone 2026-12-22 实测）
 * 根因：AI 菜单借原版 studio-actions.js:127-135 picker outside（focusin/scroll
 * 到菜单外即关），但原版 picker 在 studio 面板、开菜单不惊动编辑器；AI 菜单
 * 在回复框内，开菜单焦点移入菜单项 → 编辑框失焦 → X 折叠回复框/回焦/滚动
 * 锚定，紧随的 focusin/scroll 落在菜单外把刚开的菜单关掉。第二次点击编辑框
 * 已失焦、无 churn 才弹。修复：开菜单 350ms 宽限内 outside 不关（同 aiDocDown
 * setTimeout 宽限口径）；残留菜单引用不算已开、首击落到正常打开。
 * 安全口径不变：合成 click/mousedown/focusin/scroll 守卫一条不放。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// ---- 宽限期三件套：声明 / outside 判定 / 打开时打点 ----
ok(content.includes('let aiMenuOpenedAt = 0;'), 'aiMenuOpenedAt 声明');
ok(content.includes('if (Date.now() - aiMenuOpenedAt < 350) return;'), 'outside 宽限判定');
const outsideSeg = content.slice(content.indexOf('function aiMenuOutside'),
  content.indexOf('function aiMenuResize'));
ok(outsideSeg.indexOf('e.isTrusted === false') < outsideSeg.indexOf('aiMenuOpenedAt < 350'),
  '合成守卫先于宽限判定（宽限不放行合成事件）');
ok(outsideSeg.includes('closeAiMenu();'), '宽限后 outside 照常关菜单');
const enhanceSeg = content.slice(content.indexOf('function enhanceAiMenu'),
  content.indexOf('function openAiMenu'));
ok(enhanceSeg.includes('aiMenuOpenedAt = Date.now();'), '开菜单打点宽限起点');
ok(enhanceSeg.indexOf('aiMenuOpenedAt = Date.now();') <
   enhanceSeg.indexOf("items[0].focus({ preventScroll: true })"),
  '打点先于焦点移入菜单项（失焦 churn 落在宽限内）');
// AI 菜单与选题菜单共用 enhanceAiMenu，宽限同覆盖两条打开路径
ok((content.match(/enhanceAiMenu\(m, btn\);/g) || []).length === 2,
  'openAiMenu/openIdeaMenu 均经 enhanceAiMenu 打点');

// ---- 残留菜单引用不吞首击 ----
ok(content.includes('const wasOpen = aiMenuEl.isConnected;'), 'toggle 先查菜单是否真在文档里');
ok(content.includes('if (wasOpen) {'), '真已开才 toggle 关并回焦');
const clickSeg = content.slice(content.indexOf("closest('.xam-ai-btn')"),
  content.indexOf('function aiMenuOutside'));
ok(clickSeg.indexOf('const wasOpen') < clickSeg.indexOf('openAiMenu(btnEl'),
  '残留引用清理后落到正常打开');

// ---- 安全守卫未放开（首击修复不得动合成事件口径）----
ok(content.includes("if (e.isTrusted === false) return; // 商店版 main.js:7690 合成 click 不润色/不开评价/不开 AI 菜单"),
  '合成 click 不开 AI 菜单守卫在');
ok(content.includes('if (e.isTrusted === false) return; // 合成 mousedown 不关 AI 菜单'),
  '合成 mousedown 不关菜单守卫在');
ok(outsideSeg.includes('e.isTrusted === false'), '合成 focusin/scroll 不关菜单守卫在');

// ---- 行为模拟：复刻 outside 判定，验证首击 churn 不关、宽限后照常关 ----
function outsideCloses(openedAt, now, isTrusted, pathHasMenuOrBtn) {
  if (isTrusted === false) return false;
  if (now - openedAt < 350) return false;
  if (pathHasMenuOrBtn) return false;
  return true;
}
ok(outsideCloses(1000, 1016, true, false) === false, '首击后 16ms 折叠 scroll 不关（bug 本体修复）');
ok(outsideCloses(1000, 1200, true, false) === false, '宽限内回焦 focusin 不关');
ok(outsideCloses(1000, 1400, true, false) === true, '宽限后滚动到菜单外照常关');
ok(outsideCloses(1000, 1400, true, true) === false, '焦点/滚动在菜单或触发钮上不关');
ok(outsideCloses(1000, 1400, false, false) === false, '合成事件永不关（守卫不放开）');

console.log('test_r10_f_ai_menu_first_click: ' + n + ' assertions passed');
