'use strict';
/* 第三十六轮 C 区：content 悬浮/点击/动效/合成事件守卫/路由收层/文案遗漏
 * 出处：商店版 0.1.26 gallery.js:57/115 灯箱/悬停预览 img.onerror（原版
 * 在 shadow 内，咱们 light DOM 页面可派发合成 error，须自守，同既有
 * click/close/load 守卫）；view.js:910/2233/3046/3324/3663 图标钮
 * title+aria-label 成对（咱们头部图标钮只有 data-xam-tt、拆解卡关闭钮
 * 只有 ×）；main.js:7690 动作只认真实触发（earnings-tap CTRL 通道 round6
 * 起带 nonce 验章，早到 backfill90 不得烧掉本页唯一一次补齐闩锁）。
 * 分享菜单键盘激活标记对齐 aiMenuKb/panelKb/rankKb 闭包/WeakSet 口径。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const tap = read('earnings-tap.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* gallery 合成 error 守卫（原版 gallery.js:57/115） */
ok(front.includes('合成 error 不藏灯箱图/不改说明') &&
  front.includes('合成 error 不摘悬停预览'),
  'ai-sprite-front 灯箱/悬停预览合成 error 不藏图不摘层');

/* 图标钮 aria-label（原版 view.js title+aria-label 成对） */
ok(content.includes('function syncTipAria(rootEl)') &&
  (content.match(/syncTipAria\((rankWrap|rankSetEl|wrap)\)/g) || []).length === 3,
  'content 热榜头/热榜设置/面板头图标钮 data-xam-tt 同步 aria-label');
ok(front.includes(`id="xfBdClose" title="' + t('关闭') + '" aria-label="' + t('关闭')`),
  'ai-sprite-front 拆解卡关闭钮 title+aria-label');

/* 分享菜单键盘激活标记闭包化（同 aiMenuKb/panelKb/rankKb 口径） */
ok(!content.includes('__xamKb') && content.includes('let kbActivate = false'),
  'content 分享菜单键盘放行标记在闭包，不挂元素 expando');

/* earnings-tap：伪造/早到 backfill90 不烧闩锁（行为验证） */
ok(tap.indexOf("ack(false, 'no-template')") < tap.indexOf('backfillDone = true;'),
  'earnings-tap 无模板不闩锁（源码序）');
{
  const calls = [], msgs = [], listeners = {};
  const sandbox = {
    window: {
      addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
      postMessage: (d) => msgs.push(d),
      fetch: (...a) => {
        calls.push(a);
        return Promise.resolve({ clone: () => ({ text: () => Promise.resolve('{"ok":1}') }) });
      },
    },
    location: { origin: 'https://x.com', pathname: '/i/account_analytics' },
    XMLHttpRequest: function () {},
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    URL, Date, Math, Number, Object, String, RegExp, Promise, Set, console,
    setTimeout, clearTimeout,
  };
  sandbox.XMLHttpRequest.prototype = { open() {}, send() {}, addEventListener() {} };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(tap, sandbox);
  // round6 合法时序：隔离侧先 arm 注册 nonce，CTRL 带 nonce
  (listeners.message || []).forEach((fn) => fn({
    source: sandbox.window, origin: 'https://x.com',
    data: { source: '__XAM_SYNC_REQ__', type: 'arm', nonce: 'test-nonce' },
  }));
  const fire = () => (listeners.message || []).forEach((fn) => fn({
    source: sandbox.window, origin: 'https://x.com',
    data: { source: '__XAM_EARN_CTRL', type: 'backfill90', nonce: 'test-nonce' },
  }));
  fire(); // 模板未捕获时伪造/早到
  ok(calls.length === 0 && msgs.some((m) => m.type === 'backfill-ack' && m.reason === 'no-template'),
    '无模板 backfill90 只回 no-template 不重放');
  const DAY = 86400000;
  const vars0 = {
    current_from: Date.now() - 6 * DAY, current_to: Date.now(),
    current_from_iso: new Date(Date.now() - 6 * DAY).toISOString(),
    current_to_iso: new Date(Date.now()).toISOString(),
  };
  const reqUrl = 'https://x.com/i/api/graphql/ABC/accountOverviewDailyQuery?variables=' +
    encodeURIComponent(JSON.stringify(vars0));
  sandbox.window.fetch(reqUrl, { method: 'GET', headers: {} }); // 页面自己请求，捕获模板
  const before = calls.length;
  fire(); // 真正补齐仍可执行（闩锁未被烧）
  ok(calls.length === before + 1, '早到消息后真正 backfill90 仍重放一次');
  fire();
  ok(calls.length === before + 1 &&
    msgs.some((m) => m.type === 'backfill-ack' && m.reason === 'already'),
    '重放后闩锁生效，第二次 already 不再重放');
}

console.log('test_round36_c_content: ' + n + ' ok');
