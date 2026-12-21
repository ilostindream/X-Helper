'use strict';
/* 第十八轮 D区主面板对齐商店版 0.1.26 view.js（出处见 src 注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.js');
const css = read('workbench.css');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('分享数据 total=0 也显示 view.js:5628', () => {
  assert.ok(wb.includes('earnings.total != null)); // 商店版 view.js:5628'));
  assert.ok(!wb.includes('earnings.total != null && earnings.total > 0'));
});
t('设置按钮 active 态', () => {
  assert.ok(wb.includes("setupBtn.classList.toggle('active', !!wbSetOpen)"));
  assert.ok(css.includes('.xwb-ico.active{background:var(--soft);color:var(--fg)}'));
});
t('账号栏未知隐藏 view.js:5592', () => {
  assert.ok(wb.includes('id="xwbAcctBar"') && wb.includes("bar.hidden = inSubView || lockedForChrome || (!folKnown && !vfKnown)"));
  assert.ok(css.includes('.xwb-acct-bar[hidden]'));
});
t('名字 title 带 handle', () => assert.ok(wb.includes("account.name + ' (@' + account.handle + ')'")));
t('爆款 kind 图标照 TAB_ICONS view.js:2267', () => {
  assert.ok(wb.includes('M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z'));
  assert.ok(wb.includes('M4 1.8h5.5l3 3v9.4H4z'));
});
t('公式卡样本>=3 且选题 busy inert', () => {
  assert.ok(wb.includes('r.items.length >= 3 && r.avgChars != null'));
  assert.ok(wb.includes("wbAiBusy ? '<div inert>' + topicsHtml"));
});
t('爆款整行链接+空态内容页链接', () => {
  assert.ok(wb.includes("const hitUrl = radarPostUrl(x);")); // 第21轮
  assert.ok(wb.includes('account_analytics/content">\' + esc(L3(\'内容页\'')); // 第十九轮：原版 view.js:2289 同页跳转
  assert.ok(css.includes('a.xwb-hitrow{color:inherit;text-decoration:none'));
});
t('趋势来源 busy inert+禁用 view.js:4148', () => {
  assert.ok(wb.includes("trendBusy ? ' inert' : ''"));
  assert.ok(wb.includes("trendBusy ? ' disabled' : '') + '>' + ic('sparkle')"));
});
t('对标底栏文案 view.js:4726', () => {
  assert.ok(wb.includes("'同步中 ' + bmSync.done") && wb.includes('自动轮转更新') && wb.includes('同步 · 自动轮转')); // round12 同步中 done/total
});
t('热点缩略图媒体 title/N图/未知作者/取消对标✓', () => {
  assert.ok(wb.includes('查看原帖媒体') && wb.includes("x.mediaCount + '图'"));
  assert.ok(wb.includes('未知作者'));
  assert.ok(wb.includes('<span aria-hidden="true">✓</span>'));
  assert.ok(!wb.includes("t('✓取消对标')"));
});
t('骨架 aria view.js:2923', () => assert.ok(wb.includes("L3('正在同步数据', 'Syncing data'")));
console.log('\n' + n + ' passed');
