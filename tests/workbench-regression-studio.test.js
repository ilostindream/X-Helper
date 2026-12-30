'use strict';
/* 第十九轮 D区主面板对齐商店版 0.1.26 view.js/studio-view.js（出处见 src 注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.js');
const C = require(path.join(__dirname, '..', 'src', 'workbench-core.js'));
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('涨跌箭头 amount 转义 view.js:851', () => assert.ok(wb.includes("esc(amount) + '</span>'")));
t('同步类链接同页跳转 view.js:2289/3622/3678/5658/6155', () => {
  assert.ok(!wb.includes('account_analytics/content" target="_blank"'));
  assert.ok(!wb.includes('premium_sign_up?referring_page=analytics" target="_blank"'));
  assert.ok(!wb.includes('original_content_rewards" target="_blank"'));
});
t('小推自动弹出四态提示 view.js:46/3342', () => {
  assert.ok(wb.includes('已关闭自动弹出，仍可从热点或推文旁打开'));
  assert.ok(wb.includes('已调低频次（每天最多 1 次，仅大爆点提醒）'));
  assert.ok(wb.includes('小推在数据变化时提醒你，抓到高匹配热点时主动探头递稿'));
  assert.ok(wb.includes('function muteUntilLabel'));
  assert.ok(wb.includes('当前为低打扰频率'));
});
t('巡检关闭态提示 view.js:3370', () => assert.ok(wb.includes('已关闭自动巡检，仍可从顶栏随时手动开启审查')));
t('热点作者不重复 handle、引用 i/status view.js:3924/4091', () => {
  assert.ok(wb.includes("x.authorName && x.authorHandle ? '<span class=\"xwb-pick-handle\">"));
  assert.ok(wb.includes("const url = radarPostUrl(x.quoted);")); // 第21轮
  assert.ok(!wb.includes("x.quoted.name || ('@' + x.quoted.handle)"));
});
t('对标详情流速徽章/rank/风格行 view.js:4426/4482', () => {
  assert.ok(wb.includes("bmSort === 'velocity'"));
  assert.ok(wb.includes('xwb-hitrank\' + (i < 3'));
  assert.ok(wb.includes('[^：:]{1,12}[：:]'));
  assert.ok(wb.includes('esc(b.name || b.handle)'));
});
t('分享分身包 chip aria-pressed+关闭钮 view.js:4647', () => {
  assert.ok(wb.includes('data-act="bm-share-chip" data-v="\' + esc(b.handle) + \'" aria-pressed='));
  assert.ok(wb.includes('data-act="bm-export" aria-label="\' + esc(t(\'关闭\'))'));
});
t('学习日历 aria-current+空态 studio-view.js:130/143', () => {
  assert.ok(wb.includes('aria-current="date"'));
  assert.ok(wb.includes('这一天还没有学习记录'));
});
t('分身设定补充偏好 studio-view.js:82', () => {
  assert.ok(wb.includes('id="xwbProfExtra"'));
  assert.ok(wb.includes('仅用于当前分身，写稿时会发给所选 AI'));
  const lib = C.normalizeLibrary({ profile: { audience: 'a', extra: '忌用感叹号\r\n多用短句' } });
  assert.strictEqual(lib.profile.extra, '忌用感叹号\n多用短句');
  const r = C.saveNamedPersona(lib, '测试分身', '', { tone: '平', extra: 'x'.repeat(3000) });
  assert.strictEqual(r.persona.profile.extra.length, 2500);
  assert.ok(C.profileText(lib.profile, 'zh').includes('忌用感叹号'));
});
t('蓝V洞察本地卡引文链接+率悬浮 view.js:1606/1636', () => {
  assert.ok(wb.includes('function viLocalQuoteLink(handle, f)')); // 第十三批轨A：本地卡引文链接抽函数
  assert.ok(wb.includes('仅比较本期累计曝光达到 1,000 次的'));
  const posts = [
    { id: '1', kind: 'post', text: '甲', title: '', views: 5000, follows: 50, createdAt: 1000, url: 'https://x.com/a/status/1' },
    { id: '2', kind: 'post', text: '乙', title: '', views: 9000, follows: 9, createdAt: 1000, url: 'https://x.com/a/status/2' },
  ];
  const f = C.exposureFindings({ dailyRows: [], posts, fromKey: '1970-01-01', todayStartMs: 2000 });
  const conv = f.find((x) => x.type === 'conversion');
  assert.ok(conv && conv.id === '1' && conv.count === 50 && conv.views === 5000);
});
t('技能预览逐条确认说明 studio-view.js:194', () => assert.ok(wb.includes('请逐条确认。所选文字会随写作要求发送给当前 AI')));

console.log('round19 d workbench: ' + n + ' passed');
