'use strict';
/* 第十九轮 C 区：content 悬浮/点击/键盘/路由/焦点遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const wb = read('workbench.js');
const sprite = read('ai-sprite-front.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// 发帖框按钮按下隔离：商店版 pro/composer-polish/index.js:263-267
ok(content.includes("'.xam-ai-btn,.xam-polish-btn,.xam-a2e-btn,.xam-undo-btn,.xam-regen-btn,.xam-emoji-btn,.xam-emoji-panel'"), 'composer 钮按下隔离选择器');
ok(content.includes("{ e.preventDefault(); e.stopPropagation(); }"), 'mousedown preventDefault+stopPropagation');

// window scroll/resize 收 tip + metric/spotlight 重定位：商店版 main.js:9479-9500
ok(wb.includes("window.addEventListener('scroll', () => {") && wb.includes('hideSpiritMenu(); hideTip(); scheduleMetricPos(); scheduleSpotlight();') && wb.includes('wbScrollRaf'), 'window scroll 收 tip+重定位（r42 passive+rAF 合并）');
ok(wb.includes("window.addEventListener('resize', settleFloatingLayers)") && wb.includes('hideSpiritMenu(); hideTip(); scheduleMetricPos(); scheduleSpotlight();'), 'window resize 收 tip+重定位'); // 第十七批：收口 settleFloatingLayers
ok(wb.includes('function scheduleSpotlight()'), 'scheduleSpotlight rAF 合并');
ok(wb.includes('function scheduleMetricPos()'), 'scheduleMetricPos rAF 合并');
ok(wb.includes("el.dataset.side = edge || (kind === 'week' && pos.side === 'left') ? 'detached' : pos.side;"), 'metric 重定位 side/edge 同步');

// 分析弹窗：商店版 pro/analysis/dialog.js:223/425-430/458/465
ok(wb.includes('requestAnimationFrame(() => { if (analysisPortal) focusAnalysisQuestion(true); })'), '分析打开聚焦输入框'); // 第十七批：收口 focusAnalysisQuestion
ok(wb.includes("'.xwb-analysis-chip[aria-pressed=\"true\"]'"), '切话题焦点落选中钮');
ok(wb.includes("histMenu.addEventListener('focusout'"), '历史菜单 focusout 关闭');
ok(wb.includes("e.key === 'Enter' && !e.shiftKey && e.isTrusted !== false && !C.isImeEvent(e)"), '分析 Enter 发送 Shift+Enter 不发送（合成 Enter 不触发，round34）');

// 时区选择器：商店版 main.js:7827-7832 打开滚动到选中项
ok(wb.includes("'#xwbTzList [aria-selected=\"true\"]'"), '时区打开定位选中项');
ok(wb.includes("on.scrollIntoView({ block: 'nearest' })"), '时区选中项 scrollIntoView nearest');
ok(wb.includes("const trig = root.querySelector('.xwb-tz-trigger'); if (trig) trig.focus({ preventScroll: true });"), '时区选中回焦触发钮');

// 小推：商店版 voice-avatars.js:82-85/96-99 + main.js:5691-5694
ok(sprite.includes("const err = $('xfVeErr'); if (err) err.hidden = true; renderVoiceEditor();"), '分身名输入清错误提示');
ok(sprite.includes('\'" aria-pressed="\' + (c[0] === color) + \'" title="\''), '分身颜色钮 aria-pressed');
ok(sprite.includes("(activeTask === 'write' || activeTask === 'topics')"), '主题框 Enter write/topics 都生成');

console.log('round19 content: ' + n + ' passed, 0 failed');
