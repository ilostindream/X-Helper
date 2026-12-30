// v1.9.127 回归：弹窗第二轮打磨（按 impeccable critique + Vercel Web Interface Guidelines 复审）
// 钉住：旧主题色清零、次级文字对比度、全局焦点环、减动效、深色 color-scheme、间距对齐。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
// 本地 Windows 检出（core.autocrlf=true）会把文件转成 CRLF，子串断言一律先归一成 LF
const css = fs.readFileSync(path.join(ROOT, 'src/popup.css'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 弹窗打磨不变量 ==');
t('旧棕橙主题色 #bf5a2a 在弹窗样式与结构中清零', () => {
  assert.ok(!css.includes('#bf5a2a'), 'popup.css 还有旧色');
  assert.ok(!html.includes('#bf5a2a'), 'popup.html 还有旧色');
  assert.ok(!css.includes('86,60,34'), 'popup.css 还有棕色边框');
  assert.ok(!css.includes('#faf7f1') && !css.includes('#fffcf6'), '还有米色底');
});
t('次级小字用 #536471（对比度 ≈5.7:1），不再用 #8b98a5 做浅色正文灰', () => {
  assert.ok(css.includes('.info span { font-size: 11px; color: #536471; }'), 'info 次级字未加深');
  assert.ok(css.includes('.hd .tt span {\n  display: block;\n  font-size: 11px;\n  color: #536471;'), '头部副标题未加深');
});
t('全局焦点环：:focus-visible + 开关焦点环', () => {
  assert.ok(css.includes(':focus-visible { outline: 2px solid var(--xh-blue);'), '缺全局焦点环');
  assert.ok(css.includes('.sw input:focus-visible + i'), '开关缺焦点环');
});
t('减动效与点按优化齐备', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), '缺减动效');
  assert.ok(css.includes('-webkit-tap-highlight-color: transparent'), '缺点按高亮处理');
  assert.ok(css.includes('touch-action: manipulation'), '缺 touch-action');
});
t('深色主题 color-scheme 与选区/光标着色', () => {
  assert.ok(css.includes('color-scheme: dark'), '缺 color-scheme');
  assert.ok(css.includes('::selection { background: rgba(29,155,240,.25); }'), '缺选区色');
  assert.ok(css.includes('caret-color: var(--xh-blue)'), '缺光标色');
});
t('间距对齐：行内边距 14px、分区标签 24px 内缩', () => {
  assert.ok(css.includes('padding: 10px 14px;'), '行内边距未统一');
  assert.ok(css.includes('.sec-t {\n  padding: 14px 24px 4px;'), '分区标签未对齐');
});

console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
