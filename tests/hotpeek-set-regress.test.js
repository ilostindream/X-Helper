'use strict';
// 第22轮A：原版仍 0.1.45（商店页 2026-12-24 复核），起势热帖+设置页专项回归锁定
const fs = require('fs'), path = require('path'), assert = require('assert');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const C = require('../src/workbench-core.js');
let pass = 0; const ok = (c, n) => { assert(c, n); pass++; };

// 拖动：wrap top .2s 过渡须在拖中关闭，落盘用钳制目标非动画中途 rect
ok(css.includes('.xwb-hotpeek-wrap.xwb-dragging{transition:none}'), 'drag kills top transition');
ok(wb.includes("el.classList.add('xwb-dragging')") && wb.includes("el.classList.remove('xwb-dragging')"), 'wrap dragging class toggled');
ok(wb.includes('if (lastC) saveHotPeekPos(lastC.x, lastC.y)'), 'save clamped target not rect');
ok(wb.includes('const c = lastC = C.clampPanelPos(ox + dx'), 'lastC tracked in move');
// 方向键连按以 style 目标为基（rect 过渡中途吃步长）
ok(wb.includes('parseFloat(el.style.left)') && wb.includes('parseFloat(el.style.top)'), 'keyboard base from style');
// 拖动态残留：关闭/换卡/宿主摘除都复位，否则下一张卡 positionHotPeek 恒早退冻在默认位
ok((wb.match(/hotPeekDragging = false/g) || []).length >= 4, 'dragging reset on close/keep/host-removed');
// pointercancel 恢复同时清 right/bottom 锚
ok(wb.includes("el.style.right = 'auto'; el.style.bottom = 'auto'; return; } // 系统打断"), 'cancel clears anchors');
// 重渲染回焦同 data-peek 钮，菜单项消失回落免打扰钮，初弹不抢焦（focusPeek 仅旧卡内焦点）
ok(wb.includes("ae0.getAttribute('data-peek')") && wb.includes('hotPeekEl.contains(ae0)'), 'focus captured from old card only');
ok(wb.includes("|| el.querySelector('[data-peek=\"mute-toggle\"]')"), 'focus fallback mute-toggle');
// 设置页签箭头回焦须限定 .xwb-set-tabs（主页签 display:none 仍在 DOM）
ok(wb.includes("'.xwb-set-tabs [role=\"tab\"]'") && wb.includes("'#xwbTabs [role=\"tab\"]'"), 'tab refocus scoped');
ok(!wb.includes("root.querySelectorAll('[role=\"tab\"]')[j]"), 'no unscoped tab refocus');
// 免打扰毒值：设置 hint/freq 条与 core 48h 守卫同口径
ok(wb.includes('const muted = !!(d.mutedUntil && d.mutedUntil > nowMs && d.mutedUntil <= nowMs + 48 * 3600000)'), 'muted 48h window in settings 收口');
const now = Date.now(), item = [{ id: 'a', views: 99999, velocity: 9999 }];
ok(C.peekCandidates(item, { mutedUntil: now + 3600000 }, {}, now).length === 0, 'core mute within 48h blocks');
ok(C.peekCandidates(item, { mutedUntil: now + 72 * 3600000 }, {}, now).length === 1, 'core far-future mute poison ignored');
// 异常存储位置钳制不崩（NaN/Infinity/超界/窄屏左缘）
const M = { left: 32, right: 8, top: 8, bottom: 8 };
assert.deepStrictEqual(C.clampPanelPos(NaN, Infinity, 328, 280, 1200, 800, M), { x: 32, y: 8 }); pass++;
ok(C.clampPanelPos(-1e9, 1e9, 328, 280, 1200, 800, M).x === 32, 'clamp left grip margin 32');
ok(C.clampPanelPos(100, 100, 296, 280, 320, 400, M).x === 16, 'narrow viewport panel priority');
// 既有对齐面不回退：grip hover/嵌入隐藏/徽章三档/按钮主次/四行序
for (const v of ['.xwb-hotpeek-wrap:not(:hover)>.xwb-hotpeek-grip:not(:focus-visible,:active){opacity:0;pointer-events:none}',
  '.xwb-hotpeek-wrap.xwb-embedded .xwb-hotpeek-grip{display:none}',
  '.xwb-hotpeek-cap.vel-sprout{', '.xwb-hotpeek-cap.vel-surging{', '.xwb-hotpeek-cap.vel-viral{'])
  ok(css.includes(v), 'css keep ' + v.slice(0, 40));
ok(wb.includes('quoteSource ? postBtn + quoteBtn : quoteBtn + postBtn'), 'pri/sec order keep');
const seg = wb.slice(wb.indexOf('xwb-set-reminders-title'), wb.indexOf('xwb-set-peeknums'));
const order = ["setToggle('aiSpriteQuotes'", "setToggle('metricAutoPeek'", "setToggle('replyReviewAuto'"];
ok(order.every((k, i) => seg.indexOf(k) > (i ? seg.indexOf(order[i - 1]) : -1)), 'reminder rows order keep');
ok(!wb.includes('上游域名'), 'no 上游域名');
console.log(pass + ' pass, 0 fail');
