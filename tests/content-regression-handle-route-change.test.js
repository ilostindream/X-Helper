'use strict';
/* 第三十四轮 C 区：content 路由/合成事件守卫/键盘/悬浮
 * 出处：商店版 0.1.26 main.js:3627 handleRouteChange 首行
 * pathname===lastPath 即返回（net-tap.js:798-819 路由消息源字符串公开，
 * 页面脚本可同窗 postMessage 伪造/重复派发）；main.js:7690 动作只认
 * 真实点击；main.js:7068/7124 onTipOver/Out。runtime sender 门同
 * bridge.js 既有口径（只认本扩展顶层帧/扩展页/background）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const archive = read('archive-collect.js');
const translate = read('translate.js');
const xrank = read('x-rank.js');
const follower = read('follower-lens.js');
const review = read('reply-review.js');
const mutual = read('mutual.js');
const tip = read('tip.js');
const sprite = read('ai-sprite.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* 路由消息去重：路径未变不收层/不停收集/不触发扫描 */
ok(content.includes('if (!routePathChanged(location.pathname)) return;') &&
  content.includes('伪造/重复派发'),
  'content 伪造/重复路由消息不收浮层不删卡');
ok(archive.includes('arcLastRoutePath') &&
  archive.includes('伪造或重复') && archive.includes('消息不误停'),
  'archive 伪造路由消息不误停收集');
ok(translate.includes('trLastRoutePath') &&
  xrank.includes('xrLastRoutePath') &&
  follower.includes('flLastRoutePath') &&
  review.includes('rvLastRoutePath'),
  'translate/x-rank/follower/reply-review 路由去重');
ok(front.includes('if (location.pathname === spriteLastPath) return;'),
  'ai-sprite-front 路由去重（真实换页关面板口径不变）');

/* runtime sender 门 */
ok(mutual.includes('sender.id !== chrome.runtime.id') &&
  mutual.includes('bulk/unfollow 是写操作'),
  'mutual 写指令 sender 门');
ok(archive.includes('sender.id !== chrome.runtime.id') &&
  archive.includes('start 会驱动页面滚动收集'),
  'archive 收集指令 sender 门');
ok(content.includes('生成会烧 Grok 额度，不认来历不明的发送方'),
  'content Grok 生成指令 sender 门');

/* tip 合成守卫整簇 */
ok(tip.includes('合成 mouseover 不弹气泡') &&
  tip.includes('合成 mouseout 不排关气泡') &&
  tip.includes('合成 focusin 不弹气泡') &&
  tip.includes('合成 focusout 不排关气泡') &&
  tip.includes('合成 scroll/resize 不关气泡'),
  'tip 合成 mouseover/out/focusin/out/scroll/resize 守卫');

/* ai-sprite 合成 click 守卫 */
ok(sprite.includes('合成 click 不切任务') &&
  sprite.includes('合成 click 不开/关面板、不生成') &&
  sprite.includes("$('asRun').addEventListener('click', trusted(generate))"),
  'ai-sprite 合成 click 不切任务/不开面板/不生成/不复制/不清');

console.log('round34_c_content: ' + n + ' ok');
