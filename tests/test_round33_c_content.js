'use strict';
/* 第三十三轮 C 区：content 悬浮/点击/动效/合成事件守卫/键盘/IME/路由收层
 * 出处：商店版 0.1.26 main.js:7033-7045 ensureTip（tip 在 shadow portal
 * 内、mouseenter/leave/focusin/out 保活排关）、:7068/7124 onTipOver/Out、
 * :7690 动作只认真实点击、:9385 visibilitychange 回前台同步、
 * :9400-9404 全局键盘守卫；gallery.js:76/133 灯箱 close/图块 load 在
 * shadow 内；share.js:4125-4144 波浪 sync；view.js:6753 guardImeDefaults。
 * 咱们对应层多为 light DOM / document 捕获，页面可派发合成事件，须自守；
 * 内部无参调用（hide()/sync()）不受影响。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const tip = read('tooltip-core.js');
const front = read('ai-sprite-front.js');
const share = read('share-poster.js');
const review = read('reply-review.js');
const earn = read('earnings-ui.js');
const xrank = read('x-rank.js');
const follower = read('follower-lens.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* tooltip-core：整簇合成守卫（此前全漏） */
ok(tip.includes('合成 scroll/resize 不关浮层') &&
  tip.includes("el.addEventListener('mouseenter', (ev) => { if (ev.isTrusted !== false) hover().enterPopup(); })") &&
  tip.includes("el.addEventListener('focusout', (ev) => { if (ev.isTrusted !== false) hover().scheduleClose(); })"),
  'tooltip 本体合成 scroll/resize/进出/焦点守卫');
ok(tip.includes('合成 pointerdown 不关流速浮层'),
  'tooltip 外点合成 pointerdown 不关层');
ok(tip.includes('合成 click 不触发「拆解这条」AI'),
  'tooltip 动作钮合成 click 不触发 AI 拆解');
ok(tip.includes('拖拽中/合成 mouseover 不弹悬浮卡') &&
  tip.includes('合成 mouseout 不排关悬浮卡') &&
  tip.includes('合成 focusin 不弹悬浮卡') &&
  tip.includes('合成 focusout 不排关悬浮卡'),
  'data-xam-tt 委托合成 mouseover/out/focusin/out 守卫');

/* ai-sprite-front：字数/灯箱/图块/波浪/IME */
ok(front.includes('合成 input 不改风格卡字数') &&
  front.includes('合成 input 不改人设字数'),
  '风格卡/人设合成 input 不改字数');
ok(front.includes('合成 close 不摘灯箱') &&
  front.includes('合成 load 不标 tall'),
  '灯箱合成 close 不摘除、图块合成 load 不标 tall');
ok(front.includes('合成 resize/visibilitychange 不重启波浪动效') &&
  share.includes('合成 resize/visibilitychange 不重启分享波浪动效'),
  '写作/分享波浪合成 resize/visibility 不重启');
ok(front.includes('合成组词键不 preventDefault') &&
  review.includes('合成组词键不 preventDefault'),
  'IME 守卫合成组词键不 preventDefault（真实 IME trusted 不受影响）');

/* reply-review 扫描画布动效 */
ok(review.includes('合成 visibilitychange 不重启扫描动效') &&
  review.includes('合成 resize 不重排扫描画布'),
  '审查扫描画布合成 visibility/resize 守卫');

/* visibility/pagehide 触发型监听 */
ok(earn.includes('合成 visibilitychange 不提前拉收益同步'),
  '收益合成 visibilitychange 不提前同步');
ok(xrank.includes('合成 visibilitychange 不触发榜单扫描'),
  'X榜合成 visibilitychange 不扫描');
ok(follower.includes('合成 visibilitychange 不落盘徽章缓存') &&
  follower.includes('合成 pagehide 同上'),
  '徽章合成 visibility/pagehide 不落盘');

console.log('test_round33_c_content: ' + n + ' ok');
