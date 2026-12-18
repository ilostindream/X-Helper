'use strict';
/* 第二十轮 C 区：content 悬浮/点击/路由/键盘/焦点遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const sprite = read('ai-sprite-front.js');
const reply = read('reply-review.js');
const xrank = read('x-rank.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// 小精灵面板 stopHotkeys：商店版 main.js:5682-5686/5715-5716
// copilotShadow 输入框按键不冒泡触发 X 快捷键，Esc/Tab 除外
ok(sprite.includes('root.__xfHotkeyBound'), 'sprite stopHotkeys 幂等绑定');
ok(sprite.includes("ev.key !== 'Escape' && ev.key !== 'Tab') ev.stopPropagation();"), 'sprite stopHotkeys Esc/Tab 除外');
for (const ev of ['keydown', 'keypress', 'keyup']) {
  ok(sprite.includes("root.addEventListener('" + ev + "', xfStopHotkeys);"), 'sprite stopHotkeys ' + ev);
}

// 审查弹窗 stopRgHotkeys：商店版 main.js:6238-6242/6257-6258
ok(reply.includes('const stopRgHotkeys = (ev) => {'), 'reply stopRgHotkeys 定义');
ok(reply.includes("(t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && ev.key !== 'Escape') ev.stopPropagation();"), 'reply stopRgHotkeys Esc 除外');
for (const ev of ['keydown', 'keypress', 'keyup']) {
  ok(reply.includes("root.addEventListener('" + ev + "', stopRgHotkeys);"), 'reply stopRgHotkeys ' + ev);
}

// 分身编辑器造型钮标签：商店版 content/voice-avatars.js:14-25/57-58/70
ok(sprite.includes("const VE_SHAPE_LABELS = { cloud: '云朵', sprout: '嫩芽', scholar: '学者', cat: '小猫', phones: '耳机', bolt: '闪电', artist: '画家', orbit: '星球', flower: '小花', wizard: '魔法师' };"), '造型名表与原版一致');
ok(sprite.includes('title="\' + t(VE_SHAPE_LABELS[sh]) + \'" aria-label="\' + t(VE_SHAPE_LABELS[sh])'), '造型钮 title+aria-label');
ok(sprite.includes('<input id="xfVeName" maxlength="24" autocomplete="off"'), '分身名输入 autocomplete=off');

// x-rank 页签角色：商店版 view.js:3369-3371 tablist/tab+aria-selected
ok(xrank.includes("wrap.setAttribute('role', 'tablist');"), 'x-rank tablist 角色');
ok(xrank.includes("b.setAttribute('role', 'tab');"), 'x-rank tab 角色');

console.log('round20 c content: ' + n + ' passed, 0 failed');
