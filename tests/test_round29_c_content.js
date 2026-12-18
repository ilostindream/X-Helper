'use strict';
/* 第二十九轮 C 区：content 悬浮/点击/键盘/Esc/合成守卫/路由/动效
 * 出处：商店版 0.1.26 content/main.js:4181 拖拽/合成不弹悬浮、
 * :4242/7690/7717/7730 写/花钱/发布/media 只认真实事件（原版 shadow
 * 内页面够不着，咱们 light DOM 须自守）、:4769 创作菜单悬停、
 * :9287 onDragStart、:9402 全局键盘守卫、:3643-3647 路由收浮层、
 * :9905-9918/:10052-10065/:10325/:10542 徽章/浏览量/创作菜单/创作钮；
 * gallery.js:61/68/168 灯箱。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const reply = read('reply-review.js');
const translate = read('translate.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* content：徽章/流速/浏览量悬浮+点击合成守卫 */
ok(content.includes('!ev.buttons && ev.isTrusted !== false) showBadgeTip(badge)') &&
  content.includes("if (ev.type === 'click' && ev.isTrusted === false) return;"),
  '粉丝徽章合成 mouseenter/click 不开卡');
ok(content.includes('合成 mouseenter 不弹流速卡') &&
  content.includes('合成 click 不开卡\n      ev.preventDefault(); ev.stopPropagation();\n      const tt = globalThis.XAM && globalThis.XAM.tooltip;\n      if (tt && tt.isShownFor && tt.isShownFor(el))'),
  '流速徽章合成 mouseenter/click 不开卡');
ok(content.includes('浏览量钮 click toggle 在 shadow 内，咱们 light DOM 合成 click 不开卡'),
  '浏览量钮合成 click 不开卡');

/* content：创作菜单/创作钮/书签悬浮 */
ok(content.includes('合成 click 不开写作面板\n      const itemBtn') &&
  count(content, '合成 click 不开写作面板') === 2,
  '创作菜单+创作钮合成 click 不开面板');
ok(count(content, '拖拽中/合成 mouseenter 不弹菜单') === 2 &&
  content.includes('合成 mouseover 不弹书签菜单'),
  '创作/书签合成悬停不弹菜单');

/* content：热榜/设置/过滤条/撤销栈 */
ok(content.includes('合成 click 不关榜/不贴边/不开设置') &&
  content.includes('const rankKb = new WeakSet();') &&
  content.includes('if (e.isTrusted === false && !rankKb.has(row)) return;') &&
  content.includes('rankKb.add(row);'),
  '热榜合成 click 守卫+键盘放行');
ok(content.includes('合成 change 不改热榜设置/不落盘') &&
  content.includes('合成 click 不关热榜设置'),
  '热榜设置合成 change/click 守卫');
ok(content.includes('合成 click 不恢复被过滤评论') &&
  content.includes('合成 input 不污染撤销栈'),
  '过滤条/撤销栈合成守卫');

/* content：选题/优化卡花钱/填入/复制 + 路由收卡 */
ok(content.includes('合成 click 不扩写选题刷 AI/不填草稿') &&
  content.includes('合成 click 不替换用户草稿') &&
  count(content, '合成 click 不写剪贴板（同 showAiCard mkBtn 口径）') === 2,
  '选题/优化卡合成守卫');
ok(content.includes('if (ideaCardEl) { ideaCardEl.remove(); ideaCardEl = null; }') &&
  content.includes('if (optCardEl) { optCardEl.remove(); optCardEl = null; }'),
  '路由变收选题/优化卡');

/* content：拖拽/拉伸合成 pointerdown 不存位/不落盘 */
ok(count(content, '合成 pointerdown 不抢拉伸') === 2 &&
  content.includes('合成 pointerdown 不拖榜单/不存位') &&
  content.includes('合成 pointerdown 不拖面板/不存位'),
  '拖拽/拉伸合成 pointerdown 守卫');

/* translate/reply：复制/免打扰/草稿 input */
ok(translate.includes('合成 click 不写剪贴板（同重译守卫口径'),
  '译文复制合成守卫');
ok(reply.includes('合成 click 不关免打扰菜单') &&
  reply.includes('合成 input 不改待发送草稿'),
  '审查免打扰/草稿合成守卫');

/* front：媒体勾选/灯箱/图块预览 */
ok(front.includes('合成 click 不勾选草稿图') &&
  front.includes('合成 click 不关灯箱/不切图') &&
  front.includes('合成方向键不切图') &&
  front.includes('合成 click 不开灯箱/不翻页') &&
  front.includes('拖拽中/合成 pointerover 不弹图块预览'),
  '精灵媒体/灯箱/预览合成守卫');

/* front：面板开关/任务/风格/分身/编辑器/草稿/输入/免打扰 */
ok(count(front, '合成 click 不开写作面板') === 2 &&
  front.includes('合成 click 不关写作面板') &&
  front.includes('合成 click 不开 AI 设置'),
  '精灵面板开关合成守卫');
ok(front.includes('合成 click 不切任务') &&
  front.includes('合成 click 不切风格/不落盘') &&
  front.includes('合成 click 不切分身/不落盘') &&
  front.includes('合成 click 不结束参考/不改分身落盘'),
  '精灵任务/风格/分身合成守卫');
ok(count(front, '合成 click 不关分身编辑器') === 2 &&
  front.includes('合成 click 不开分身编辑器') &&
  front.includes('合成 click 不改分身形象') &&
  front.includes('合成 click 不改分身配色'),
  '分身编辑器合成守卫');
ok(count(front, '合成 click 不切稿') === 2 &&
  front.includes('合成 input 不改草稿') &&
  front.includes('合成 input 不改选题态') &&
  front.includes('合成 click 不清选题') &&
  front.includes('合成 input 不改思路/不落盘') &&
  front.includes('合成 click 不清思路/不落盘'),
  '精灵草稿/输入合成守卫');
ok(front.includes('合成 click 不写剪贴板') &&
  front.includes('合成 click 不填创作思路') &&
  front.includes('合成 click 不开免打扰菜单') &&
  front.includes('合成 click 不展开人设抽屉') &&
  front.includes('合成 click 不读发帖框草稿'),
  '精灵复制/拆解/免打扰合成守卫');

/* front：Tab 焦点陷阱合成/已处理/IME 不抢焦点 */
ok(front.includes("if (e.key === 'Tab' && panelOpen && e.isTrusted !== false && !e.defaultPrevented") &&
  front.includes('&& !e.isComposing && e.keyCode !== 229) {'),
  'Tab 陷阱合成守卫');

console.log('test_round29_c_content: ' + n + ' ok');
