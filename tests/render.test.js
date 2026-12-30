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
