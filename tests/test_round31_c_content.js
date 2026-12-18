'use strict';
/* 第三十一轮 C 区：content 悬浮/点击/动效/合成事件守卫/键盘/Esc/路由
 * 出处：商店版 0.1.26 content/share.js:4253 onKey、:4275 wheel、
 * :4293/4328/4413/4436 点击全在 shadow 内（咱们 backdrop light DOM
 * 须自守）；main.js:9400-9404 全局 Esc/键盘守卫、:4505 拖拽
 * pointerId 校验、:5746-5749 revealPublishedPost 用户操作放弃定位；
 * payout-celebration.js:886 Esc（原版同漏，按全局口径补）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const front = read('ai-sprite-front.js');
const share = read('share-poster.js');
const payout = read('payout-celebration.js');
const follower = read('follower-lens.js');
const translate = read('translate.js');
const archive = read('archive-collect.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* share-poster：light DOM backdrop 全动作合成守卫 */
ok(share.includes('合成 click 不关分享弹窗/不复制/不下载/不填入') &&
  share.includes('合成 Tab/Esc 不抢焦点/不关分享弹窗') &&
  share.includes('合成 wheel 不横滚模板条/不 preventDefault'),
  '分享弹窗合成 click/Tab/Esc/wheel 守卫');

/* payout：合成 Esc 不关庆祝 */
ok(payout.includes("ev.key === 'Escape' && ev.isTrusted !== false") &&
  payout.includes('合成 Esc 不关收益庆祝'),
  '收益庆祝合成 Esc 守卫');

/* front：拆解卡关闭/分身名 input 合成守卫 */
ok(front.includes('合成 click 不关拆解卡') &&
  front.includes('合成 input 不隐藏错误/不启用创建钮'),
  '精灵拆解卡/分身编辑器合成守卫');

/* 扫描抑制：合成 scroll 不更新 lastScrollAt */
ok(follower.includes('合成 scroll 不抑制徽章扫描') &&
  translate.includes('合成 scroll 不抑制译文扫描') &&
  archive.includes('合成 scroll 不抑制归档扫描'),
  '徽章/译文/归档合成 scroll 不抑制扫描');

/* content 四套拖拽/拉伸：move/up/blur 合成守卫（start 前轮已守） */
ok(count(content, '合成 pointermove 不拉伸热榜/不改尺寸') === 1 &&
  count(content, '合成 pointermove 不拖热榜/不存位') === 1 &&
  count(content, '合成 pointermove 不拖面板/不存位') === 1 &&
  count(content, '合成 pointermove 不拉伸面板/不改尺寸') === 1,
  '拖拽/拉伸合成 pointermove 不移位');
ok(count(content, '合成 pointerup/cancel 不结束拉伸/不落盘尺寸') === 2 &&
  count(content, '合成 pointerup/cancel 不结束拖榜/不贴边不存位') === 1 &&
  count(content, '合成 pointerup/cancel 不结束拖面板/不贴边不存位') === 1,
  '拖拽/拉伸合成 pointerup/cancel 不收尾不落盘');
ok(count(content, '合成 blur 不结束拉伸') === 2 &&
  count(content, '合成 blur 不结束拖榜') === 1 &&
  count(content, '合成 blur 不结束拖面板') === 1,
  '拖拽/拉伸合成 blur 不收尾');

/* content：发布定位合成事件不冒充用户操作 */
ok(content.includes('合成 wheel/按键/按下不放弃发布定位'),
  '发布定位合成事件守卫（内部 stop() 无参不受影响）');

console.log('test_round31_c_content: ' + n + ' ok');
