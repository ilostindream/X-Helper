/* v1.9.106：发帖框「撤销上一步」按钮回归测试
 * 静态断言 + vm 切片执行快照栈，验证真实回退行为而非仅匹配字符串
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const slice = (src, start, end) => {
  const i = src.indexOf(start);
  const j = end ? src.indexOf(end, i) : src.length;
  if (i < 0 || j < 0 || j <= i) throw new Error('切片标记缺失: ' + start + ' / ' + end);
  return src.slice(i, j);
};

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}

const V = JSON.parse(read('manifest.json')).version;
const content = read('src/content.js');
const settings = read('src/settings.js');
const html = read('src/options.html');
const opts = read('src/options.js');

t('版本升到 1.9.106 且各文档同步', () => {
  assert.strictEqual(V, '1.9.106');
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺版本条目');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup 缺版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 未同步');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + V + '.zip'), 'STORE 未同步');
});

t('撤销按钮挂到草稿标签旁，并有工具栏降级', () => {
  assert.ok(content.includes("btn.className = 'xam-undo-btn'"), '缺按钮类');
  assert.ok(content.includes("txt !== '草稿'"), '未定位中文草稿标签');
  assert.ok(content.includes("txt !== 'Draft'"), '未定位英文 Draft 标签');
  assert.ok(content.includes('label.parentNode.insertBefore(btn, label)'), '未插到草稿标签前');
  assert.ok(content.includes("bar.querySelector('[data-testid=\"tweetButton\"]"), '缺工具栏降级锚点');
});

t('事件委托绑在 document，React 换节点后仍可用', () => {
  const seg = slice(content, "  // React 换节点后按钮会被移除", '  function decorateToolbars() {');
  assert.ok(/document\.addEventListener\('click'/.test(seg));
  assert.ok(/\.closest\('\.xam-undo-btn'\)/.test(seg));
});

t('主路径派发 Ctrl/⌘+Z，不使用 execCommand', () => {
  const fn = slice(content, '  function undoKeyEvent(type, mac) {', '  function runUndo(btn) {');
  assert.ok(/key: 'z'/.test(fn), '未派发 z');
  assert.ok(/ctrlKey: !mac, metaKey: mac/.test(fn), '未区分平台修饰键');
  assert.ok(/keyCode.*90/.test(fn), '未补 keyCode');
  assert.ok(!/execCommand/.test(fn), '不应使用 execCommand');
});

t('兜底走 replaceEditorText，不写 storage、不发请求', () => {
  const fn = slice(content, '  function runUndo(btn) {', '  const UNDO_BTN_CSS');
  assert.ok(/replaceEditorText\(probe, prev/.test(fn), '未走既有替换通道');
  assert.ok(!/storage\.local\.set/.test(fn), '不应写本地存储');
  assert.ok(!/fetch\(|XMLHttpRequest/.test(fn), '不应发请求');
});

t('快照栈：连续多步回退，且回退后的新输入丢弃未来分支', () => {
  const fn = slice(content, '  function commitUndoSnapshot(text) {', '  // 焦点进入时建立初始快照');
  const ctx = { UNDO_STACK_MAX: 20, undoStack: [], undoIdx: -1 };
  vm.createContext(ctx);
  vm.runInContext(fn + '\nthis.__api = { commitUndoSnapshot, previousUndoSnapshot, get stack(){return undoStack}, get idx(){return undoIdx} };', ctx);
  const api = ctx.__api;
  api.commitUndoSnapshot('A');
  api.commitUndoSnapshot('A');           // 重复内容不应产生新节点
  api.commitUndoSnapshot('B');
  api.commitUndoSnapshot('C');
  assert.strictEqual(api.stack.length, 3, '重复快照未去重');
  assert.strictEqual(api.previousUndoSnapshot('C'), 'B', '第一步应回到 B');
  assert.strictEqual(api.previousUndoSnapshot('B'), 'A', '第二步应回到 A');
  assert.strictEqual(api.previousUndoSnapshot('A'), null, '没有更早记录应返回 null');
  api.commitUndoSnapshot('X');           // 回退后输入新内容
  assert.strictEqual(api.stack.length, 2, '未截断被撤销的未来分支');
  assert.strictEqual(api.stack[1], 'X');
  assert.strictEqual(api.idx, 1);
});

t('弹窗与内联发帖框历史隔离', () => {
  const fn = slice(content, '  function undoOwnerOf(ed) {', '  function commitUndoSnapshot(text) {');
  assert.ok(/role="dialog"|aria-modal="true"/.test(fn), '未识别弹窗');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(fn + '\nthis.__owner = undoOwnerOf;', ctx);
  assert.strictEqual(ctx.__owner({ closest: () => ({}) }), 'modal');
  assert.strictEqual(ctx.__owner({ closest: () => null }), 'inline');
});

t('只在有限祖先内找草稿标签，避免误挂左侧导航', () => {
  assert.ok(/if \(modalRootOf\(bars\[i\]\)\) \{ undoTarget = bars\[i\]; break; \}/.test(content), '未优先选弹窗工具栏');
  const fn = slice(content, '  function composerScopeOf(bar) {', '  function decorateUndoBtn(bar) {');
  assert.ok(/up < 6/.test(fn), '向上层数未受限');
  assert.ok(/n !== document\.body/.test(fn), '未排除 body');
});

t('设置默认开，且设置页三处绑定齐全', () => {
  assert.ok(/undoBtn: true,/.test(settings), '默认值缺失');
  assert.ok(/s\.undoBtn = s\.undoBtn !== false;/.test(settings), '归一化缺失');
  assert.ok(/id="undoBtn"/.test(html), '开关 UI 缺失');
  assert.ok(/\$\('undoBtn'\)\.checked = s\.undoBtn !== false;/.test(opts), '填充缺失');
  assert.ok(/bindToggle\('undoBtn', 'undoBtn'\)/.test(opts), '绑定缺失');
});

console.log('PASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
