'use strict';
/* 第二十八轮 C 区：content 悬浮/点击/路由/键盘/拖拽/动效触发
 * 出处：商店版 0.1.26 content/share.js:4037-4145 bindAutoHideScrollbars/
 * startLoadingWaves、:4247-4248 open 挂载、:4159-4166 close 停、
 * :4345-4352 finishLoading isCurrent；main.js:7690 合成事件不激活
 * （light DOM 自守）、studio-actions.js:92 navigatePicker Home 回顶。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const share = read('share-poster.js');
const lens = read('follower-lens.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* 精灵生成舞台波纹：原版公式 + visibility/motion/resize 同步 */
ok(front.includes('const flow = Math.sin(u * 9 + v * 5 - t0 * 0.8) + 0.55 * Math.sin(v * 13 - u * 4 + t0 * 0.55);') &&
  front.includes('Math.hypot(u - 0.35, v - 0.45) * 24 - t0 * 1.65 + flow'),
  'front 波纹原版 flow/ripple 公式');
ok(!front.includes('Math.sin(x * 0.045'), 'front 自创波纹公式已摘除');
ok(front.includes("document.addEventListener('visibilitychange', sync);") &&
  front.includes("motion.addEventListener('change', sync)") &&
  front.includes("window.addEventListener('resize', sync);") &&
  front.includes('if (!alive || document.hidden) return;'),
  'front 波纹 sync 三监听+隐藏停帧');
ok(front.includes("document.removeEventListener('visibilitychange', sync);") &&
  front.includes("window.removeEventListener('resize', sync);"),
  'front 波纹 stop 摘监听');

/* 分享弹窗：波纹 + 自动隐藏滚动条全生命周期 */
ok(share.includes('function startLoadingWaves(container)') &&
  share.includes('function bindAutoHideScrollbars(rootEl, delayMs)'),
  'share 波纹/滚动条函数在位');
ok(share.includes("cur.matches('.xsp-text, .xsp-main')") &&
  share.includes("el.classList.add('xp-scrolling');"),
  'share 自动隐藏滚动条选择器/加类');
ok(share.includes("stopLoadingWaves = startLoadingWaves(backdrop.querySelector('[data-xsp-ld]'));") &&
  share.includes('stopAutoHideScrollbars = bindAutoHideScrollbars(backdrop);'),
  'share open 启波纹+滚动条');
ok(count(share, 'stopLoadingWaves(); stopLoadingWaves = null;') === 2 &&
  share.includes('stopAutoHideScrollbars(); stopAutoHideScrollbars = null;'),
  'share close/finish 停波纹、close 停滚动条');
ok(share.includes('if (activeEl === backdrop && stopLoadingWaves)'),
  'share finishLoading isCurrent 守卫');
ok(share.includes("canvas.className = 'ld-waves';") &&
  share.includes("document.addEventListener('visibilitychange', sync);"),
  'share 波纹 canvas+可见性同步');

/* 合成 Enter/Space 不激活 light DOM 徽章/榜单行 */
ok(content.includes('合成 Enter/Space 不开悬停卡（light DOM 自守，同面板行）'),
  'content 粉丝徽章合成键盘守卫');
ok(content.includes('合成 Enter/Space 不跳推文（light DOM 自守）'),
  'content 热榜行合成键盘守卫');
ok(lens.includes('合成 Enter/Space 不开悬停卡（light DOM 自守）'),
  'follower-lens 徽章合成键盘守卫');

/* navigatePicker Home 回顶 */
ok(content.includes("if (e.key === 'Home') m.scrollTop = 0;"),
  'AI 菜单 Home 回顶');
ok(content.includes("bkWrap.querySelector('.list')") &&
  content.includes('bkList.scrollTop = 0;'),
  '书签菜单 Home 回顶 .list');

console.log('test_round28_c_content: ' + n + ' ok');
