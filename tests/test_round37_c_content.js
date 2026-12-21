'use strict';
/* 第三十七轮 C 区：content 悬浮/点击/路由/合成事件守卫/动效遗漏
 * 出处：商店版 0.1.26 net-tap.js:662 XHR load 喂响应（MAIN 世界页面可对
 * 自家 XHR 合成派发 load，真实 load 为 trusted，同 gallery.js load 自守）；
 * hover-intent.js:115 eventPoint + main.js:4181 isTrusted 口径（入口
 * leaveTrigger/leavePopup/shouldDeferSwitch 此前只靠调用方守卫）；
 * main.js:10807 DOMContentLoaded once（合成事件抢跑吃掉 once 后
 * startObserve/boot 永不补跑，light DOM 页面可派发须自守）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* XHR 合成 load 守卫（inject + earnings-tap） */
ok(read('inject.js').includes('合成 load 不喂空/重复响应'),
  'inject XHR 合成 load 不喂 handleText');
ok(read('earnings-tap.js').includes('合成 load 不 emit 空/重复收益响应'),
  'earnings-tap XHR 合成 load 不 emit');
{
  // 行为验证：earnings-tap XHR 合成 load 不 emit，真实 load 才 emit
  const tap = read('earnings-tap.js');
  const msgs = [];
  function FakeXHR() { this._ls = {}; this.status = 200; this.responseText = '{"ok":1}'; this.responseType = ''; }
  FakeXHR.prototype.open = function () {};
  FakeXHR.prototype.send = function () {};
  FakeXHR.prototype.setRequestHeader = function () {};
  FakeXHR.prototype.addEventListener = function (t, fn) { (this._ls[t] = this._ls[t] || []).push(fn); };
  const tapListeners = [];
  const sandbox = {
    window: {
      addEventListener: (t, fn) => { if (t === 'message') tapListeners.push(fn); },
      postMessage: (d) => msgs.push(d),
      fetch: () => Promise.reject(new Error('unused')),
    },
    location: { origin: 'https://x.com', pathname: '/i/account_analytics' },
    XMLHttpRequest: FakeXHR,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    URL, Date, Math, Number, Object, String, RegExp, Promise, Set, Uint8Array, ArrayBuffer, console,
    setTimeout, clearTimeout,
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(tap, sandbox);
  // round6 合法时序：隔离侧 arm 后 capture 才盖章发出（arm 前入队）
  tapListeners.forEach((fn) => fn({ source: sandbox.window, origin: 'https://x.com',
    data: { source: '__XAM_SYNC_REQ__', type: 'arm', nonce: 'test-nonce' } }));
  const xhr = new FakeXHR();
  xhr.open('GET', 'https://x.com/i/api/graphql/ABC/accountOverviewDailyQuery?variables=%7B%7D');
  xhr.send();
  const fireLoad = (trusted) => (xhr._ls.load || []).forEach((fn) => fn.call(xhr, { isTrusted: trusted }));
  const captures = () => msgs.filter((m) => m.type === 'capture').length;
  fireLoad(false);
  ok(captures() === 0, '合成 XHR load 不 emit 收益响应');
  fireLoad(true);
  ok(captures() === 1, '真实 XHR load 正常 emit');
}

/* hover-intent 入口合成守卫（行为验证） */
{
  const hover = require('../src/hover-intent.js');
  let closed = 0;
  const popup = { getBoundingClientRect: () => ({ left: 100, right: 200, top: 100, bottom: 160, width: 100, height: 60 }) };
  const h = hover.create({ closeDelay: 5, onClose: () => { closed++; }, doc: null });
  h.attach(null, popup, { side: 'bottom' });
  h.leaveTrigger({ isTrusted: false, clientX: 10, clientY: 10 });
  h.leavePopup({ isTrusted: false, clientX: 10, clientY: 10 });
  ok(h.shouldDeferSwitch({ isTrusted: false, clientX: 150, clientY: 90 }) === false,
    '合成 mouseover 不延迟切换');
  return new Promise((resolve) => setTimeout(() => {
    ok(closed === 0, '合成 mouseleave 不排关浮层');
    h.leavePopup({ isTrusted: true, clientX: 150, clientY: 170 });
    setTimeout(() => {
      ok(closed === 1, '真实 mouseleave 正常排关浮层');
      finish();
      resolve();
    }, 30);
  }, 30));
}
function finish() {
  /* DOMContentLoaded 合成抢跑守卫（x.com 侧三文件，once 不被吃） */
  const content = read('content.js');
  ok(content.includes('合成 DOMContentLoaded 不抢跑/不吃掉 once') &&
    content.includes('合成 DOMContentLoaded 不抢跑 boot') &&
    !content.includes("addEventListener('DOMContentLoaded', startObserve, { once: true })") &&
    !content.includes("addEventListener('DOMContentLoaded', safeBoot, { once: true })"),
    'content startObserve/safeBoot 合成 DOMContentLoaded 不抢跑不吃 once');
  ok(read('ai-sprite-front.js').includes('合成 DOMContentLoaded 不抢跑写作面板 boot'),
    'ai-sprite-front 合成 DOMContentLoaded 不抢跑 boot');
  const fl = read('follower-lens.js');
  ok(fl.includes('合成 DOMContentLoaded 不抢跑/不吃掉 once') &&
    !fl.includes("addEventListener('DOMContentLoaded', boot, { once: true })"),
    'follower-lens 合成 DOMContentLoaded 不抢跑不吃 once');
  console.log('test_round37_c_content: ' + n + ' ok');
}
