// v1.9.127 回归：设置页页头全局搜索
// 用户要求：后台设置页顶部加全局搜索，能搜全部设置功能。
// 实现：页头（sticky）搜索框；输入时跨全部组按卡片全文过滤，命中卡自动展开，
// 空组整组隐藏，无命中显示空态；清空恢复搜索前的展开状态与当前组。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const optHtml = read('src/options.html');
const optJs = read('src/options.js');
const optCss = read('src/options.css');
const core = require('./helpers/i18n.js').virtualSource();

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 全局搜索 ==');
t('页头有搜索框（sticky 页眉内）', () => {
  const a = optHtml.indexOf('<header class="crumb">');
  const b = optHtml.indexOf('</header>');
  const seg = optHtml.slice(a, b);
  assert.ok(seg.includes('id="globalSearch"'), '页头缺 globalSearch');
  assert.ok(seg.includes('搜索全部设置…'), '缺占位文案');
});
t('空态元素存在', () => {
  assert.ok(optHtml.includes('id="searchEmpty"'), '缺 searchEmpty');
  assert.ok(optHtml.includes('没有找到匹配的设置'), '缺空态文案');
});
t('接线：input 事件 + 卡片全文过滤 + 展开命中卡', () => {
  const a = optJs.indexOf('const searchEl');
  assert.ok(a >= 0, 'options.js 缺搜索接线');
  const seg = optJs.slice(a, a + 2600);
  assert.ok(seg.includes("addEventListener('input', applySearch)"), '没绑 input');
  assert.ok(seg.includes("querySelectorAll('.group .card')"), '没收集全部卡片');
  assert.ok(seg.includes('normQ(c.textContent)'), '没按卡片全文匹配');
  assert.ok(seg.includes("classList.toggle('open', hit)"), '命中卡没展开');
});
t('清空恢复：展开状态快照 + 回当前组；Esc 清空；Enter 跳首个命中', () => {
  const a = optJs.indexOf('const searchEl');
  const seg = optJs.slice(a, a + 2600);
  assert.ok(seg.includes('savedOpen'), '没有展开状态快照');
  assert.ok(seg.includes('activate(curGroupIdx)'), '恢复时没回当前组');
  assert.ok(seg.includes("'Escape'"), '缺 Esc 清空');
  assert.ok(seg.includes('scrollIntoView'), '缺 Enter 跳转');
});
t('样式：.search-box 胶囊输入框', () => {
  assert.ok(/\.search-box input/.test(optCss), 'options.css 缺搜索框样式');
  assert.ok(/border-radius: 999px/.test(optCss), '不是胶囊形');
});
t('词典：占位与空态文案英日各一份', () => {
  assert.strictEqual(core.split('"搜索全部设置…"').length - 1, 2, '占位文案词典条数 != 2');
  assert.strictEqual(core.split('"没有找到匹配的设置"').length - 1, 2, '空态文案词典条数 != 2');
});

console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
