// v1.9.127 回归：语言设置归位 + 两处右上角语言切换按钮
// 用户裁定：语言是全局设置，不属于「今日活跃面板」卡 → 移到「其他设置」组；
// 设置页页头与弹窗右上角各加一个分段胶囊切换按钮（中文/EN/日本語），
// 与下拉框写同一个 settings.lang，切换后刷新生效。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const optHtml = read('src/options.html');
const optJs = read('src/options.js');
const optCss = read('src/options.css');
const popHtml = read('src/popup.html');
const popJs = read('src/popup.js');
const popCss = read('src/popup.css');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
function slice(src, start, end) {
  const a = src.indexOf(start);
  assert.ok(a >= 0, '找不到起点: ' + start);
  const b = end ? src.indexOf(end, a + start.length) : src.length;
  assert.ok(b > a, '找不到终点: ' + end);
  return src.slice(a, b);
}

console.log('\n== 语言设置归位 ==');
t('langSel 在「其他设置」组内（语言卡）', () => {
  const seg = slice(optHtml, '组：其他设置', 'id="selfHandle"');
  assert.ok(seg.includes('id="langSel"'), '其他设置组里没有 langSel');
  assert.ok(seg.includes('语言 / Language'), '语言卡标题缺失');
});
t('今日活跃面板卡里不再有 langSel', () => {
  const a = optHtml.indexOf('<b>动态速览</b>');
  assert.ok(a >= 0, '找不到动态速览卡');
  const seg = optHtml.slice(a, a + 3000);
  assert.ok(!seg.includes('id="langSel"'), 'langSel 还留在动态速览卡里');
});
t('langSel 全页只有一个（id 不重复）', () => {
  assert.strictEqual(optHtml.split('id="langSel"').length - 1, 1, 'langSel 出现次数 != 1');
});

console.log('\n== 切换按钮 ==');
t('设置页页头有 langSwitch 三段按钮', () => {
  const seg = slice(optHtml, 'id="langSwitch"', '</header>');
  ['zh', 'en', 'ja'].forEach((v) => assert.ok(seg.includes('data-lang="' + v + '"'), '缺 ' + v + ' 按钮'));
});
t('弹窗有 langSwitch 三段按钮', () => {
  const seg = slice(popHtml, 'id="langSwitch"', 'tabbar');
  ['zh', 'en', 'ja'].forEach((v) => assert.ok(seg.includes('data-lang="' + v + '"'), '缺 ' + v + ' 按钮'));
});
t('两处样式都有 .lang-switch 的选中态', () => {
  assert.ok(/\.lang-switch button\.on/.test(optCss), 'options.css 缺选中态');
  assert.ok(/\.lang-switch button\.on/.test(popCss), 'popup.css 缺选中态');
});
t('设置页接线：点击写 settings.lang 并刷新', () => {
  const seg = slice(optJs, 'const langSwitchEl', 'bindToggle');
  assert.ok(/saveSettings\(\{ lang: b\.dataset\.lang \}/.test(seg), '没写 settings.lang');
  assert.ok(!/paintLang/.test(seg), 'options paintLang 死代码已删（r9，定义后从未调用；高亮接线另行修复）');
});
t('弹窗接线：点击写 settings.lang 并重载', () => {
  const seg = slice(popJs, 'const langSwitchEl', 'flashSaved');
  assert.ok(/saveSettings\(\{ lang: b\.dataset\.lang \}/.test(seg), '没写 settings.lang');
  // 第二十六轮 B：高亮改由 renderAllSettings 全量回填绘制（启动读+onSettings），不再单读一次
  assert.ok(/paintLang/.test(seg) && popJs.includes('paintLang(s.lang'), '没有读设置绘高亮');
});

console.log('\n== 页头快捷开关已移除（用户裁定突兀）==');
t('页头不再有 panelEnabledQuick，卡片内开关仍在', () => {
  assert.ok(!optHtml.includes('panelEnabledQuick'), 'html 还留着快捷开关');
  assert.ok(!optJs.includes('panelEnabledQuick'), 'js 还留着快捷开关接线');
  assert.ok(optHtml.includes('id="panelEnabled"'), '卡片内总开关被误删');
  assert.ok(!optCss.includes('.quick-sw'), 'options.css 还留着 .quick-sw 死样式');
  assert.ok(/\.lang-switch \{\n  margin-left: auto;/.test(optCss), '语言胶囊没靠右');
});
t('「显示面板」说明不再提页头快捷开关（英日词典同步）', () => {
  assert.ok(!optHtml.includes('页头也有快捷开关'), 'html 说明未更新');
  const core = require('./helpers/i18n.js').virtualSource();
  assert.ok(!core.includes('页头也有快捷开关'), '词典旧键未清');
});

console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
