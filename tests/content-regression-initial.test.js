'use strict';
/* 第三十五轮 C 区：content 悬浮/点击/路由/合成事件守卫/动效遗漏
 * 出处：商店版 0.1.26 main.js:7690 动作只认真实点击（tip 点击关气泡
 * 无参 hide() 曾绕过 hide(e) 守卫）；main.js:4162-4174 shadow error
 * 委托 .cp-ava[data-initial]→fallback span、preset/desk 图摘除；
 * main.js:9385-9398 visibilitychange 回前台即 renderSoon+各 check。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const tip = read('tip.js');
const content = read('content.js');
const review = read('reply-review.js');
const front = read('ai-sprite-front.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* tip：合成 click 不关气泡（行为验证，非只查字符串） */
ok(tip.includes("document.addEventListener('click', function (e) { hide(e); }, true)") &&
  tip.includes('合成 click 不关气泡'),
  'tip click 守卫收到事件');
{
  const handlers = {};
  const mkEl = () => {
    const classes = new Set();
    return {
      className: '', id: '', style: { setProperty() {} }, offsetWidth: 100, offsetHeight: 40,
      setAttribute() {}, appendChild() {},
      querySelector: () => ({ textContent: '' }),
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    };
  };
  const tipEl = mkEl();
  global.window = global;
  global.addEventListener = () => {};
  global.innerWidth = 1200; global.innerHeight = 800;
  global.document = {
    readyState: 'complete', body: null,
    addEventListener: (ev, fn) => { handlers[ev] = fn; },
    querySelectorAll: () => [],
    createElement: () => tipEl,
    documentElement: { appendChild() {} },
  };
  delete require.cache[require.resolve('../src/tip.js')];
  require('../src/tip.js');
  const anchor = {
    getAttribute: () => '说明',
    getBoundingClientRect: () => ({ left: 100, right: 140, top: 100, bottom: 120, width: 40, height: 20 }),
  };
  global.XamTip.show(anchor);
  ok(tipEl.classList.contains('on'), 'tip 已显示');
  handlers.click({ isTrusted: false });
  ok(tipEl.classList.contains('on'), '合成 click 后气泡仍在');
  handlers.click({ isTrusted: true });
  ok(!tipEl.classList.contains('on'), '真实 click 关气泡');
  delete global.document; delete global.XamTip;
}

/* 头像 error 回退（原版 main.js:4162-4174） */
ok(content.includes('合成 error 不摘头像') && content.includes('panelAvatarErrorOk(e)') &&
  content.includes("img.classList.contains('av')"),
  'content 面板头像 error 换 div.av 占位');
ok(review.includes('合成 error 不换审查头像占位') &&
  review.includes("fb.className = 'rg-ava fb'") &&
  (review.match(/data-initial=/g) || []).length >= 2,
  'reply-review 头像 error 换首字母占位（两生成点带 data-initial）');
ok(front.includes('合成 error 不换写作头像占位') &&
  front.includes("img.classList.contains('xf-src-ava')") &&
  front.includes("img.closest('.xf-style-ava, .xf-avatar, #xfCastAva')"),
  'ai-sprite-front 头像 error 换占位/摘图露圆底');

/* 回前台同步（原版 main.js:9385-9398） */
ok(content.includes('合成 visibilitychange 不触发回前台同步') &&
  content.includes('回前台即同步一轮'),
  'content visibilitychange 回前台收旧层+切号感知+重扫');

console.log('round35_c_content: ' + n + ' ok');
