'use strict';
/* 第二十七轮 C 区：content/inject/悬浮点击合成事件与让路守卫
 * 出处：商店版 0.1.26 content/main.js:7634/7690/7717/7730 写/花钱/发布/
 * media- 动作只认真实事件（原版在 shadow 内页面够不着，咱们 light DOM
 * 须自守）、voice-avatars.js:88/102 创建只认真实、:5746 用户输入即停
 * 全集、:9402 合成/已处理 Esc 不关层、:7079-7081 延时回调复检
 * isConnected。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const reply = read('reply-review.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* 审查弹窗/peek/结果/引导：data-rv 五处 + data-rv-act 一处全守卫
 * （send-batch 发送、rescan/regen 花 AI、snooze/freq/auto-off 改设置） */
ok(count(reply, "if (syntheticEvent(ev)) return; // 合成 click 不发送/不巡检/不改设置（守卫见 syntheticEvent）") === 5,
  'reply data-rv 五处合成守卫');
ok(reply.includes("host.querySelectorAll('[data-rv-act]').forEach((b) => b.addEventListener('click', async (ev) => {\n      if (syntheticEvent(ev)) return;"),
  'reply data-rv-act 合成守卫');
ok(reply.includes("if (act === 'send-batch') { await sendBatch(); return; }"),
  'send-batch 仍在守卫后');

/* content：regen 条一键发布/换一个、AI 卡动作、书签文件夹、面板动作、
 * 发帖框四钮委托、微博转发、复制菜单项 */
ok(!content.includes('showRegenBar') && content.includes("['.xam-regen-btn', (el) => runRegen(el)]"), '重写钮委托守卫（浮动条已去掉）');
ok(content.includes('合成 click 不替换草稿/不填入/不刷 AI/不刷新') && content.includes('realClickOnly(fn)'), 'AI 卡动作守卫');
ok(content.includes('async function bkOnClick(ev, internal)') &&
  content.includes('if (!internal && ev.isTrusted === false) return;') &&
  count(content, 'bkOnClick({ target:') === 1 && // 第三十三轮 C contains 回读不再递归续跑，只剩键盘 Enter 一处
  count(content, '}, true);') >= 2, '书签菜单守卫+内部续跑放行');
ok(content.includes('合成 Enter 同不处理'), '书签键盘守卫');
ok(content.includes('const panelKb = new WeakSet();') &&
  content.includes('if (e.isTrusted === false && !panelKb.has(el)) return;') &&
  content.includes('panelKb.add(el);'), '面板动作守卫+键盘放行');
ok(content.includes('if (!a2eClickOk(t, e)) return;') && content.includes('合成 click 不触发 AI 翻译'),
  '中译英委托守卫');
ok(content.includes('合成 click 不撤销用户草稿'), '撤销委托守卫');
ok(content.includes('合成 click 不润色/不开表情面板/不开 AI 菜单'), '润色/表情/AI 菜单委托守卫');
ok(content.includes('合成 click 不写剪贴板') && content.includes('kbActivate = true; item.click();') && !content.includes('__xamKb'),
  '复制菜单项守卫+键盘放行');
ok(count(content, 'ev.isTrusted === false || ev.defaultPrevented') >= 1 && count(content, '= makeResultCard(title,') === 3, 'AI 卡工厂 Esc 守卫');
ok(content.includes('合成键不导航/不激活 AI'), 'AI 菜单键盘守卫');

/* 精灵：Enter 生成/快速分身/创建分身、媒体、风格卡、对标刷新、人设、免打扰 */
ok(count(front, 'e.isTrusted !== false') >= 4, '精灵四处 Enter 守卫');
ok(front.includes('合成 click 不存草稿') && front.includes('创建只认真实点击') &&
  count(front, 'submitQuickVoice(($(\'xfQuickHandle\') || {}).value') === 2 &&
  count(front, 'if (e.isTrusted === false) return; submitQuickVoice') === 3,
  '精灵存草稿/创建/快速分身守卫');
ok(front.includes('media- 只认真实点击') && front.includes('合成 click 不清草稿图') &&
  front.includes('合成 click 不删草稿图'), '精灵媒体守卫');
ok(front.includes('合成 click 不提炼风格卡（AI）') && front.includes('合成 click 不清空风格卡') &&
  front.includes('合成 click 不拉对标推文'), '风格卡/对标守卫');
ok(front.includes('合成 click 不清人设') && front.includes('合成 click 不改免打扰设置/不关菜单'),
  '人设/免打扰守卫');

/* x-rank / 归档 / tip / ai-sprite */
const xrank = read('x-rank.js');
ok(xrank.includes('合成 click 不刷新榜单/不开链接/不改设置') &&
  xrank.includes('合成 Enter/Space 不开链接'), 'x-rank 守卫');
ok(read('archive-collect.js').includes("['wheel', 'touchstart', 'pointerdown', 'keydown']"),
  '归档收集用户让路全集');
ok(read('tip.js').includes('if (el.isConnected !== false) show(el);'), 'tip 延时脱离复检');
ok(read('ai-sprite.js').includes('e.isTrusted !== false && !e.defaultPrevented'),
  'ai-sprite Esc 守卫');

console.log('round27_c_content: ' + n + ' ok');
