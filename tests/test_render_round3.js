'use strict';
/* 渲染实证第三轮回归（无头 Chrome 同 fixture 实测后钉住）：
 * ① 粉丝洞察长 AI 选题不得撑破工作台卡：选题文本照原版 .ins-topic-txt
 *    两行钳制（此前复用 xwb-topictext 的 nowrap，实测选题行 639px、
 *    分类 grid 双列各 308px，300px 面板右半被裁）；
 * ② 通知缎带 popover 键盘焦点滚动不得误关（Tab 到 rail 视口外缎带，
 *    focus 后 scroll 事件曾立刻关掉 popover）；
 * ③ 设置页窄屏（≤760px）页头与设置行换行收缩（390px 时语言钮右缘
 *    曾到 487px、g-art 保存钮被卡片 overflow 裁掉）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const fi = require(path.join(root, 'src/store/follower-insights/index.js'));
const NOW = Date.now();
const people = fi.classifyPeople(Array.from({ length: 6 }, (_, i) => ({
  id: String(i), handle: 'user' + i, name: '新粉丝' + i,
  bio: 'AI 工具独立开发者，做浏览器扩展实测与工作流落地',
  at: NOW - i * 3600e3, avatar: '',
})));
const html = fi.render(
  { handle: 'me', now: NOW, tz: 'Asia/Shanghai', data: { people, updatedAt: NOW } },
  { filter: '', topics: ['长选题'.repeat(40)] },
  { L3: (zh) => zh, esc: (s) => String(s ?? ''), refresh: () => '', spirit: () => '' });

t('粉丝洞察选题文本两行钳制（照原版 ins-topic-txt，非 nowrap）', () => {
  assert.ok(html.includes('-webkit-line-clamp:2'), '缺两行钳制');
  assert.ok(/\.fi-advice \.xwb-topictext\{[^}]*white-space:normal/.test(html), '选题文本仍 nowrap');
  assert.ok(/\.fi-advice \.xwb-topictext\{[^}]*overflow-wrap:anywhere/.test(html), '缺 anywhere 断行');
});
t('粉丝洞察面板子项 min-width:0 + 选题行 border-box', () => {
  assert.ok(html.includes('.fi-panel>*{min-width:0}'), '面板子项可被 min-content 撑宽');
  assert.ok(/\.fi-topicrow\{[^}]*box-sizing:border-box/.test(html), '选题行 width:100%+padding 溢出');
});

const notif = read('src/store/notification-people/index.js');
t('通知缎带 popover 焦点滚动 350ms 内不误关、之后滚动仍关', () => {
  assert.ok(notif.includes('function hideOnScroll() { if (Date.now() - shownAt >= 350) hide(); }'),
    '缺焦点滚动宽限');
  assert.ok(notif.includes("window.addEventListener('scroll', hideOnScroll, { capture: true, passive: true })"), 'window scroll 未走宽限'); // r54a passive
  assert.ok(notif.includes("rail.addEventListener('scroll', hideOnScroll, { passive: true })"), 'rail scroll 未走宽限');
  assert.ok(notif.includes("window.removeEventListener('scroll', hideOnScroll, true)"), 'hide 未摘宽限监听');
  assert.ok(notif.includes("window.addEventListener('resize', hide, { passive: true })"), 'resize 仍应立即关'); // r54a passive
});

const optionsCss = read('src/options.css');
t('设置页窄屏页头/设置行换行收缩（≤760px 媒体查询内）', () => {
  const media = optionsCss.slice(optionsCss.indexOf('@media (max-width: 760px)'));
  const block = media.slice(0, media.indexOf('\n}\n'));
  assert.ok(block.includes('.crumb { flex-wrap: wrap;'), '页头不换行，语言钮被推出视口');
  assert.ok(block.includes('.search-box { flex: 1 1 140px; min-width: 0;'), '搜索框不可收缩');
  assert.ok(block.includes('.row { flex-wrap: wrap; }'), '设置行不换行');
  assert.ok(block.includes('.row > span > input[type="text"] { flex: 1 1 160px; }'),
    'g-art 地址输入框不可收缩，保存钮被裁');
});

console.log(`\n结果：${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
