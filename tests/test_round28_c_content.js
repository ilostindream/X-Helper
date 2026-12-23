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

/* 0.1.36：生成舞台/分享弹窗波纹 canvas 已摘除，改蓝色潮汐边光 ld-edge */
ok(!front.includes('startWaves') && front.includes('<div class="ld-edge" aria-hidden="true"></div>'),
  'front 无波纹、潮汐边光在位');
ok(share.includes('function bindAutoHideScrollbars(rootEl, delayMs)') &&
  !share.includes('startLoadingWaves'),
  'share 无波纹、自动隐藏滚动条函数在位');
ok(share.includes("cur.matches('.xsp-text, .xsp-main')") &&
  share.includes("el.classList.add('xp-scrolling');"),
  'share 自动隐藏滚动条选择器/加类');
ok(share.includes('stopAutoHideScrollbars = bindAutoHideScrollbars(backdrop);'),
  'share open 启滚动条');
ok(share.includes('stopAutoHideScrollbars(); stopAutoHideScrollbars = null;'),
  'share close 停滚动条');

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
