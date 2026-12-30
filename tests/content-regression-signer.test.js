'use strict';
/* 第三十八轮 C 区：content 悬浮/点击/路由/合成事件守卫/键盘/动效遗漏
 * 出处：商店版 0.1.26 page/xct-signer.js:266 DOMContentLoaded once
 * （MAIN 世界页面可合成派发抢跑，stopCapture 断观察器后动画帧/chunk
 * 永不捕获，同 main.js:10807 once 口径）；page/net-tap.js:819 popstate
 * 路由（合成 popstate 不抢跑收层，800ms 轮询兜底）+ main.js:5746
 * pagehide 只认用户离页（合成 pagehide 不提前投递）；main.js:9402
 * 已处理事件不抢 + 长按 Enter repeat 不连发回复。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* inject 合成 popstate/pagehide 守卫（注册行不变，入口自守） */
{
  const inject = read('inject.js');
  ok(inject.includes('合成 popstate 不发路由消息') &&
    inject.includes("window.addEventListener('popstate', notifyRouteChange);") &&
    inject.includes('function notifyRouteChange(ev)') &&
    inject.includes('notifyRouteChange();'),
    'inject 合成 popstate 不发路由、pushState 内部调用不受影响');
  ok(inject.includes('合成 pagehide 不提前投递') &&
    inject.includes("window.addEventListener('pagehide', flush);") &&
    inject.includes('function flush(ev)') &&
    inject.includes('setTimeout(flush, 300)'),
    'inject 合成 pagehide 不投递、内部 flush 不受影响');
}

/* content Enter 发送：已处理/长按 repeat 不连发 */
{
  const content = read('content.js');
  ok(content.includes('if (e.defaultPrevented || e.repeat) return;') &&
    content.includes('长按 Enter 的 repeat 不连发'),
    'enterReply defaultPrevented/repeat 不发送');
}

console.log('round38_c_content: ' + n + ' ok');
