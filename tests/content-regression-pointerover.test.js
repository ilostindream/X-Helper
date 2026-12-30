'use strict';
/* 第三十轮 C 区：content 悬浮/点击/路由收层/合成事件守卫
 * 出处：商店版 0.1.26 content/main.js:4181 pointerover isTrusted、
 * :7690 动作只认真实点击、:9400-9404 全局 Esc 守卫；
 * hover-intent.js:192 onPointerMove（原版 shadow 触发面页面够不着，
 * 咱们 document 捕获须自守）、reply-flight.js:144-158 reveal stop
 * （原版 rgShadow 内，咱们 light DOM 自守）、gallery.js:143/147
 * pointerout/scroll 关预览。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const inject = read('inject.js');
const follower = read('follower-lens.js');
const translate = read('translate.js');
const front = read('ai-sprite-front.js');
const reply = read('reply-review.js');
const hover = read('hover-intent.js');
const flight = read('reply-flight.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* follower-lens：粉丝徽章悬浮/点击/离开（同 content 粉丝徽章口径） */
ok(follower.includes('!ev.buttons && ev.isTrusted !== false) showTip(wrap)') &&
  follower.includes("if (ev.type === 'click' && ev.isTrusted === false) return; // 合成 click 不开悬停卡") &&
  follower.includes('合成 mouseleave 不关悬停卡'),
  '粉丝徽章合成 mouseenter/click/mouseleave 守卫');

/* inject：合成 paste 不注入草稿 */
ok(inject.includes("document.addEventListener('paste', (e) => {\n    if (e.isTrusted === false) return;"),
  '合成 paste 不接管不注入草稿');

/* translate：合成 click 不收起译文 */
ok(translate.includes('合成 click 不收起译文'), '译文收起合成守卫');

/* hover-intent / reply-flight：合成事件不伪造走廊/不停动画 */
ok(hover.includes('合成 pointermove 不伪造安全走廊/切换意图'), 'hover-intent 合成 pointermove 守卫');
ok(flight.includes('const stopOnUser = (ev) => { if (!ev || ev.isTrusted !== false) stop(); };') &&
  count(flight, 'stopOnUser, options') === 3,
  'reply-flight 合成事件不停动画（内部 onfinish stop 不受影响）');

/* front：图块预览/横滚合成守卫 */
ok(front.includes('合成 pointerout 不关图块预览') &&
  front.includes('合成 scroll 不关图块预览/不改分页钮') &&
  front.includes('合成 wheel 不横滚条带'),
  '精灵图块预览/横滚合成守卫');

/* reply-review：按下隔离合成守卫 */
ok(reply.includes('合成 mousedown 不 preventDefault 抢焦点口径') &&
  reply.includes("el.addEventListener('pointerdown', (ev) => { if (!syntheticEvent(ev)) ev.stopPropagation(); });"),
  '审查按下隔离合成守卫');

/* content：徽章/流速/浏览量 mouseleave 不关卡 */
ok(count(content, "addEventListener('mouseleave', (ev) => { if (ev.isTrusted === false) return; const tt") === 2 &&
  content.includes('合成 mouseleave 不关浏览量卡'),
  '徽章/流速/浏览量合成 mouseleave 不关卡');

/* content：创作菜单全关闭路径合成守卫 */
ok(count(content, '合成 mouseleave 不关创作菜单') === 3 &&
  content.includes('合成 pointerdown 不关创作菜单') &&
  content.includes('合成 click 不关创作菜单') &&
  content.includes('合成 scroll 不关创作菜单') &&
  content.includes('合成 resize 不关创作菜单') &&
  content.includes('合成 mouseenter 不保活创作菜单'),
  '创作菜单合成关闭/保活守卫');

/* content：caret/撤销栈污染守卫 */
ok(content.includes('合成 pointerdown 不污染 lastCaretArt') &&
  content.includes('合成 focusin 不重置撤销栈') &&
  content.includes('合成 focusin 不触发发帖框装饰扫描'),
  'caret/撤销栈/装饰合成守卫');

/* content：书签菜单合成关闭守卫 */
ok(content.includes('合成 mouseout 不取消书签菜单开启/不排关') &&
  content.includes('合成 pointerdown 不关书签菜单'),
  '书签菜单合成守卫');

/* content：菜单项悬停点亮合成守卫 */
ok(content.includes('合成 mouseenter 不点亮菜单项') &&
  count(content, '合成 mouseenter 不点亮 AI 菜单项') === 2,
  '菜单项合成 mouseenter 不点亮');

/* content：热榜/面板贴边合成守卫 */
ok(count(content, '合成 pointermove 不伪造贴边指针位置') === 2 &&
  content.includes('合成 mouseenter 不展开贴边热榜') &&
  content.includes('合成 mouseleave 不收贴边热榜') &&
  content.includes('合成 pointerdown 不收贴边/不关热榜设置/不清除连线') &&
  content.includes('合成 mouseenter 不展开贴边面板') &&
  content.includes('合成 mouseleave 不收贴边面板') &&
  content.includes('合成 pointerdown 不收贴边面板'),
  '热榜/面板贴边合成守卫');

/* content：操作条/结果卡关闭合成守卫 */
ok(!content.includes('regenBarEl') &&
  count(content, 'if (ev.isTrusted === false) return; closeCard();') === 1 && count(content, '= makeResultCard(title,') === 3,
  '结果卡合成 click 不关（满意操作条已去掉）');

/* content：AI 菜单外点/隔离合成守卫 */
ok(content.includes('合成 mousedown 不关 AI 菜单') &&
  content.includes('合成 focusin/scroll 不关 AI 菜单') &&
  content.includes('合成 resize 不关 AI 菜单') &&
  content.includes('合成按下不隔离'),
  'AI 菜单合成外点守卫');

/* content：合成 scroll 不触发顶部保护 */
ok(content.includes('合成 scroll 不触发顶部保护/不抑制扫描'), '顶部保护合成 scroll 守卫');

console.log('round30_c_content: ' + n + ' ok');
