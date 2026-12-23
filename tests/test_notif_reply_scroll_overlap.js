'use strict';
/* 通知页回复滚动/文字叠加回归（Stone 2026-12-23 实测）：
 * 根因：通知虚拟列表格高首测后，作者卡档案晚到插入撑高已测格，
 * 下一格按旧高定位压上来；点回复开弹窗的 mutation 风暴触发背景
 * 重扫+重测，表现为页面自动滚动。修复三件套锁定。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const content = read('src/content.js');
ok(/function composerModalOpen\(\)/.test(content), '弹窗守卫存在');
ok(content.includes("arts = arts.filter((a) => a.closest && a.closest('[role=\"dialog\"], [aria-modal=\"true\"]'))"),
  '弹窗开着只扫弹窗内 article，背景通知格不动');
ok(content.includes('if (composerModalOpen()) { decorateToolbars(); return; }'),
  'scanTail 弹窗期只装饰合成器，不扫作者卡/人物卡');
ok(content.includes('拖滚动条下拉期间脏装饰也延迟到滚动停稳'), '通知页滚动期延迟装饰防放开回滚');
ok(content.includes('scheduleComposerDecorate'), '合成器快通道保留，AI写稿/帮我评价不受守卫影响');

const card = read('src/author-card.js');
ok(card.includes("closest?.('[data-testid=\"notification\"]')"), '占位只限通知格');
ok(card.includes("ph.style.minHeight = '54px'"), '首扫占同高位防晚撑');
ok(card.includes('Date.now() - since <= 6000'), '占位 6 秒过期撤除不留空档');
ok(card.includes('delete card.dataset.xgacPendingSince'), '档案到后清占位原位填充');
ok(card.includes('if (existing0 && existing0.dataset.xgacRenderKey)'), '已渲染卡无档案时保留不塌');

const people = read('src/store/notification-people/index.js');
ok(people.includes('const prevH=old?.node?.offsetHeight||0;'), '人物卡重挂载记旧高');
ok(people.includes("row.node.style.minHeight=prevH+'px';"), '新节点先撑旧高防塌陷叠加');
ok(people.includes("requestAnimationFrame(()=>{row.node.style.minHeight='';});"), '下一帧放开自然高');

console.log('test_notif_reply_scroll_overlap: ' + n + ' assertions passed');
