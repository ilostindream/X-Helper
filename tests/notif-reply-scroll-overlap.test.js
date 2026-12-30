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

console.log('notif_reply_scroll_overlap: ' + n + ' assertions passed');
