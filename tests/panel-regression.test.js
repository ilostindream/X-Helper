'use strict';
/* 第二十轮 D区主面板对齐商店版 0.1.26（出处见 src/workbench.js 注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
global.window = globalThis;
require(path.join(__dirname, '..', 'src', 'benchmarks-core.js'));
const BC = globalThis.XAM.BenchmarksCore;
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('exactCount 未知显 — 不显 0 view.js:859', () => {
  assert.ok(wb.includes("typeof v === 'number' ? v"));
  assert.ok(!wb.includes('const exactCount = (v) => { const n = C.num(v)'));
});
t('热点徽章悬浮固定明细 view.js:4175', () => {
  assert.ok(wb.includes("WHY_DETAILS = { result: '同主题作品曝光高于平均', learn: '符合近期兴趣', topic: '与你的发帖方向相符', hot: '热点探索' }"));
  assert.ok(!wb.includes('detail: x.termSource'));
});
t('对标添加认主页链接+错误条+保留赛道 main.js:8042/view.js:4514', () => {
  assert.strictEqual(BC.normalizeHandle('https://x.com/Karpathy'), 'Karpathy');
  assert.strictEqual(BC.normalizeHandle('https://twitter.com/@swyx?x=1'), 'swyx');
  assert.strictEqual(BC.normalizeHandle('https://x.com/home'), '');
  assert.ok(wb.includes('BC.normalizeHandle(inp.value)'));
  assert.ok(wb.includes('请输入有效的 @handle 或 x.com 主页链接'));
  assert.ok(wb.includes("bmGroup !== 'ungrouped' && !isCustomGroup ? bmGroup : 'custom'"), '保留赛道分组，自设组归 groupId');
  assert.ok(wb.includes('bmDrawer = false;'));
  assert.ok(!wb.includes("BC.addBenchmark(benchState, { handle, name: handle, track: 'custom' })"));
});
t('对标详情更新时间四舍五入+头像首字母 view.js:135/4392', () => {
  assert.ok(wb.includes('if (sec < 90)'));
  assert.ok(wb.includes('Math.round(sec / row[1])'));
  assert.ok(wb.includes("const initial = esc(String(b.handle || '?').slice(0, 1).toUpperCase())"));
});
t('对标详情有错误无帖空卡只显错误 view.js:4466', () =>
  assert.ok(wb.includes('bmErrorText(b.lastError)')));
t('创作资料库计数/搜索/截断/写按钮/原帖 studio-view.js:241-266', () => {
  assert.ok(wb.includes("k !== 'work' && lib[k].length"));
  assert.ok(wb.includes('const search = lib[studioKind].length'));
  assert.ok(wb.includes('type="search" placeholder="\' + esc(t(\'搜索内容或作者\'))'));
  assert.ok(wb.includes('.slice(0, 145)'));
  assert.ok(wb.includes("L3('开始写', 'Start writing'"));
  assert.ok(wb.includes("L3('继续写', 'Continue'"));
  assert.ok(wb.includes("t('查看原帖') + ' ↗</a>' : '';"));
});
t('分身行 title 已停用+草稿单复数 studio-view.js:303/307', () => {
  assert.ok(wb.includes("(x.off ? ' · ' + t('已停用') : '')"));
  assert.ok(wb.includes("x.drafts === 1 ? ' draft' : ' drafts'"));
});
t('精灵气泡 tabindex/aria-hidden view.js:2065', () => {
  assert.ok(wb.includes('data-act="bubble" tabindex="-1"'));
  assert.ok(wb.includes("bubble.setAttribute('aria-hidden', (!away && heroState.thoughtOpen) ? 'false' : 'true')"));
});
t('底栏版本 trim 去 v/V view.js:656', () =>
  assert.ok(wb.includes(".trim().replace(/^v/i, '')")));
t('爆款行无 url 按 id 跳原帖 view.js:4187', () =>
  assert.ok(wb.includes("const hitUrl = radarPostUrl(x);"))); // 第21轮
t('禁区未动：比例条去灰保留、无新增 Pro 锁', () => {
  assert.ok(wb.includes('ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)'));
  assert.ok(!wb.includes('post-markdown'));
});

console.log('round20 d panel: ' + n + ' passed');
