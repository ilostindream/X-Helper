'use strict';
/* 第三十九轮 C 区：content 悬浮/点击/合成守卫/键盘 repeat 遗漏
 * 出处：商店版 0.1.26 main.js:9402 已处理事件不抢、:7634 发布闩锁
 * （长按 Enter repeat 不连发，同第38轮 enterReply 口径推广到全部
 * 激活类 Enter/Space：写接口/AI 生成/开新页/toggle 连翻）；
 * main.js:4181 buttons 拖拽中不弹悬浮（贴边展开此前漏）。
 * 方向键/Home/End/Tab 导航 repeat 是原生连走，不拦。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const follower = read('follower-lens.js');
const xrank = read('x-rank.js');
const share = read('share-poster.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* content 激活类 repeat/defaultPrevented */
ok(content.includes('已处理/长按 repeat 不连翻 toggle') &&
  content.includes('长按 Enter repeat 不连翻文件夹加入/移出') &&
  content.includes('长按 Enter repeat 不重复新建文件夹') &&
  content.includes('长按 Enter repeat 不重复写剪贴板/派发 Esc') &&
  content.includes('长按 repeat 不连翻连线') &&
  content.includes('长按 Enter repeat 不连翻折叠/重复同步/清空') &&
  content.includes('长按 Enter repeat 不重复触发 AI'),
  'content 徽章/书签/分享菜单/榜单行/面板/AI菜单 repeat 不连发');
ok(content.includes("if (e.key === 'Escape') { if (e.defaultPrevented) return;"),
  'AI 菜单已处理 Esc 不抢关');
/* 导航 repeat 不拦：方向键分支无 repeat 守卫 */
ok(content.includes("if (ev.key === 'ArrowDown') j = i < 0 ? 0") &&
  content.includes("if (e.key === 'ArrowDown') j = i < 0 ? 0"),
  '书签/AI菜单方向键 repeat 导航保留');

/* 贴边悬浮 buttons 守卫 */
ok(count(content, '拖拽中同不展开') === 2 &&
  content.includes('ev.isTrusted === false || ev.buttons'),
  '贴边热榜/面板拖拽中 mouseenter 不展开');

/* follower / x-rank */
ok(follower.includes('已处理/长按 repeat 不连翻 toggle'),
  'follower 徽章 repeat 不连翻');
ok(xrank.includes('已处理/长按 repeat 不连开新页'),
  'x-rank Enter repeat 不连开链接');

/* ai-sprite-front Enter 提交类 */
ok(count(front, '!e.defaultPrevented && !e.repeat') === 4 &&
  front.includes('长按 repeat 不重复拉取') &&
  front.includes('长按 repeat 不重复创建') &&
  front.includes('长按 repeat 不重复生成刷 AI') &&
  front.includes('合成/长按 repeat Ctrl+Enter 不重复生成'),
  'front 快速分身/建分身/主题生成/方向生成 repeat 不连发');

/* share Tab 已处理不抢（Esc 分支此前已有） */
ok(share.includes('if (ev.defaultPrevented) return; // 商店版 main.js:9402 已处理 Tab') &&
  share.includes('已处理 Tab 不抢焦点'),
  'share 焦点陷阱已处理 Tab 不抢');

console.log('test_round39_c_content: ' + n + ' ok');
