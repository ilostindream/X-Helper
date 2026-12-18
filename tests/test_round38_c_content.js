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

/* xct-signer 合成 DOMContentLoaded 不抢跑/不吃掉 once（行为验证） */
{
  let complete = false;
  let disconnected = 0;
  const listeners = {};
  const frame = () => ({
    getAttribute: () => '',
    querySelectorAll: () => [
      { getAttribute: () => 'M0 0' }, { getAttribute: () => 'M1 1' },
    ],
  });
  const documentStub = {
    readyState: 'loading',
    documentElement: {},
    querySelectorAll: (sel) => {
      if (!complete) return [];
      if (sel === 'script') {
        return [{ getAttribute: () => null, textContent: '123:"ondemand.s"' }];
      }
      return [frame(), frame(), frame(), frame()];
    },
    addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); },
    removeEventListener: (t, fn) => {
      listeners[t] = (listeners[t] || []).filter((f) => f !== fn);
    },
  };
  class FakeMO {
    observe() {}
    disconnect() { disconnected++; }
  }
  const sandbox = {
    window: {},
    document: documentStub,
    MutationObserver: FakeMO,
    crypto: {},
    console, Promise, Math, Number, String, Array, Object, RegExp, Error,
    setTimeout, clearTimeout,
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(read('xct-signer.js'), sandbox);
  ok(sandbox.window.__xamXct, 'xct 已挂载');
  const fire = (trusted) =>
    (listeners.DOMContentLoaded || []).slice().forEach((fn) => fn({ isTrusted: trusted }));
  ok((listeners.DOMContentLoaded || []).length === 1, 'DOMContentLoaded 监听已注册');
  fire(false);
  ok(disconnected === 0, '合成 DOMContentLoaded 不断开捕获观察器');
  ok((listeners.DOMContentLoaded || []).length === 1, '合成 DOMContentLoaded 不吃掉监听');
  complete = true;
  fire(true);
  ok(disconnected === 1, '真实 DOMContentLoaded 捕获后断开观察器');
  ok((listeners.DOMContentLoaded || []).length === 0, '真实 DOMContentLoaded 后摘监听');
  ok(!read('xct-signer.js').includes("{ once: true }"),
    'xct 不再用 once 注册 DOMContentLoaded');
}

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

console.log('test_round38_c_content: ' + n + ' ok');
