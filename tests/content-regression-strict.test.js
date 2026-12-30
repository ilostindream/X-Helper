'use strict';
/* 第十八轮 C 区：content 悬浮/点击/路由/键盘/拖拽遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const tooltip = read('tooltip-core.js');
const sprite = read('ai-sprite-front.js');
const reply = read('reply-review.js');
const xrank = read('x-rank.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// 拖拽/拉伸 blur finish：商店版 main.js:4531 dragExposureInsights blur end
// + 9329 onDragStart blur finish。此前四处只靠 buttons=0 move 收尾，
// Alt-Tab 失焦且无后续 move 时 dragging/resizing 态残留、尺寸不落盘。
// 第十一轮 D：blur 改单槽/登记表口径（拆除可摘），收尾语义不变
ok(content.includes("rankResizeBlur = (e) => { if (e.isTrusted === false) return; if (rankResize) up(); };"), '热榜拉伸 blur 收尾');
ok(content.includes("rankDragBlur = (e) => { if (e.isTrusted === false) return; if (st) up({ pointerId: st.id }); };"), '热榜拖拽 blur 收尾');
ok(content.includes("onGlobal(window, 'blur', (e) => { if (e.isTrusted === false) return; if (st && dragUp) dragUp({ pointerId: st.id }); });"), '面板拖拽 blur 收尾（第二十二轮 E：up hoist 为 dragUp 供手柄共用）');
ok(content.includes("onGlobal(window, 'blur', (e) => { if (e.isTrusted === false) return; if (P.resize) up(); });"), '面板拉伸 blur 收尾');

// tooltip 路由收起：商店版 main.js:3626-3658 handleRouteChange hideTip
ok(tooltip.includes("e.data.source !== '__XAM_ROUTE__'"), 'tooltip 路由消息守卫');
ok(tooltip.includes('hide();\n  });'), 'tooltip 路由 hide');

// reply-review renderModal 焦点/选区保留：商店版 view.js patchOverlayShell
// preserveInputSelector + main.js:4559 render 焦点守卫
ok(reply.includes('const focusCap = (ae0 && host.contains(ae0)'), '审查弹窗捕获焦点身份');
ok(reply.includes("['draft', 'data-rv-draft']") && reply.includes('FOCUS_ID_ATTRS'), '草稿框身份捕获');
ok(reply.includes('cand.setSelectionRange(focusCap.start, focusCap.end)'), '草稿选区恢复');
ok(reply.includes("cand.focus({ preventScroll: true })"), '审查弹窗焦点恢复 preventScroll');

// share-poster 焦点：商店版 gallery.js:18 autofocus 关闭钮 +
// studio-actions.js:74-83 closePicker(true) 回焦触发元素

// ai-sprite 分身编辑器回焦：商店版 voice-avatars.js 原生 dialog showModal
// 关闭自动回焦触发钮；div 浮层手动回焦，创建成功不抢偏好框焦点
ok(sprite.includes('function closeVoiceEditor(refocus)'), '分身编辑器 refocus 参数');
ok(sprite.includes("const nv = $('xfNewVoice'); if (nv) nv.focus({ preventScroll: true });"), '分身编辑器回焦新建钮');
ok(sprite.includes('closeVoiceEditor(false);'), '创建成功不回焦');

// x-rank：商店版 view.js:6747 isImeKey + main.js:4559-4605 render 焦点/滚动保留
ok(xrank.includes('return !ev.isComposing && ev.keyCode !== 229 && ev.isTrusted !== false') && xrank.includes('if (!keyActivateOk(ev)) return;'), 'x-rank IME+合成守卫（39轮加已处理/repeat）');
ok(xrank.includes("full.setAttribute('role', 'link');"), 'x-rank 页脚完整榜单 role=link');
ok(xrank.includes("full.setAttribute('tabindex', '0');"), 'x-rank 页脚完整榜单 tabindex');
ok(xrank.includes('var lastRenderTab = null;'), 'x-rank 同 tab 滚动保留口径');
ok(xrank.includes('if (prevScroll) list.scrollTop = prevScroll;'), 'x-rank 列表滚动恢复');
ok((xrank.match(/restoreFocus\(\);/g) || []).length === 2, 'x-rank 折叠/展开两路焦点恢复');

console.log('round18 content: ' + n + ' passed, 0 failed');
