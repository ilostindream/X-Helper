// v1.9.127 回归：设置页第二轮打磨（impeccable craft-floor + Vercel 界面规范复审）
// 钉住：卡片去掉一侧色条、手风琴键盘可达、全局焦点环、减动效、锚点偏移、数字等宽、
// 保存提示 aria-live、搜索框 aria-label。关系手帐状态面板的左侧色条是 v1.9.103 既定设计，不在此列。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'src/options.css'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8').replace(/\r\n/g, '\n');
const js = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 设置页打磨不变量 ==');
t('卡片去掉左侧蓝条，改轻影（状态面板色条保留）', () => {
  const a = css.indexOf('.card {');
  const seg = css.slice(a, css.indexOf('}', a));
  assert.ok(!seg.includes('border-left'), '.card 还有左侧色条');
  assert.ok(seg.includes('box-shadow'), '.card 缺轻影补偿');
  assert.ok(css.includes('border-left:4px solid var(--st-accent)'), '状态面板既定色条被误删');
});
t('全局焦点环 + chip 焦点环 + 选区/光标/滚动条', () => {
  assert.ok(css.includes(':focus-visible { outline: 2px solid rgba(29,155,240,.55);'), '缺全局焦点环');
  assert.ok(css.includes('.chip:focus-within'), 'chip 缺焦点环');
  assert.ok(css.includes('::selection { background: rgba(29,155,240,.25); }'), '缺选区色');
  assert.ok(css.includes('caret-color: var(--blue)'), '缺光标色');
  assert.ok(css.includes('scrollbar-color: #c3ccd4'), '缺滚动条着色');
});
t('减动效 + 锚点偏移 + 数字等宽', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), '缺减动效');
  assert.ok(css.includes('.group { scroll-margin-top: 84px; }'), '缺锚点偏移');
  assert.ok(css.includes('output { color: var(--blue-d); font-weight: 600; font-variant-numeric: tabular-nums; }'), '读数未等宽');
});
t('手风琴键盘可达：tabindex/role/aria-expanded + Enter/空格', () => {
  const a = js.indexOf('卡片手风琴：点击标题展开');
  const seg = js.slice(a, a + 1500);
  assert.ok(seg.includes('hd.tabIndex = 0'), '标题没进 Tab 序');
  assert.ok(seg.includes("setAttribute('role', 'button')"), '缺 role');
  assert.ok(seg.includes("setAttribute('aria-expanded'"), '缺 aria-expanded');
  assert.ok(seg.includes("e.key === 'Enter' || e.key === ' '"), '缺键盘切换');
});
t('无障碍标注：保存提示 aria-live、搜索框 aria-label', () => {
  assert.ok(html.includes('id="saveHint" class="save-hint" aria-live="polite"'), 'saveHint 缺 aria-live');
  assert.ok(html.includes('id="globalSearch" placeholder="搜索全部设置…" autocomplete="off" aria-label="搜索全部设置"'), '搜索框缺 aria-label');
});
t('AI 接口/模型输入补 autocomplete=off', () => {
  assert.ok(html.includes('id="aiBase" maxlength="500" placeholder="https://api.deepseek.com" spellcheck="false" autocomplete="off"'), 'aiBase 缺 autocomplete');
  assert.ok(html.includes('id="aiModel" maxlength="200" placeholder="deepseek-flash" spellcheck="false" autocomplete="off"'), 'aiModel 缺 autocomplete');
});

console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
