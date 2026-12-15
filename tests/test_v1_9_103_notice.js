// v1.9.103 回归：关注页「对方未回关」文案 + 操作通知栏醒目化
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const opts = read('src/options.js');
const css = read('src/options.css');
const html = read('src/options.html');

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

console.log('\n== 1. 两个方向的未互关标签 ==');
const TAG = slice(opts, 'function tagFor(u, t, cls) {', '// ===== v1.9.86');
const tagCtx = { String, Object, Array, console };
vm.createContext(tagCtx);
tagCtx.t = tagCtx.t || ((s) => s); tagCtx.MC = tagCtx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(TAG + '\nthis.__t = tagFor;', tagCtx);
const tag = tagCtx.__t;
const CLS = { mutual: [{ id: 'm1' }], notback: [{ id: 'n1' }], idont: [{ id: 'i1' }] };

t('关注页：未回关显示「对方未回关」，仍是红底', () => {
  const s = tag({ id: 'n1' }, 'following', CLS);
  assert.ok(/mut-tag real[^>]*>对方未回关</.test(s), '关注页文案不对: ' + s);
  assert.ok(s.indexOf('>未回关<') < 0, '旧文案仍存在: ' + s);
});

t('对方未回关我页签：与关注页文案一致', () => {
  const s = tag({ id: 'n1' }, 'notback', CLS);
  assert.ok(/mut-tag real[^>]*>对方未回关</.test(s), '页签文案不对: ' + s);
});

t('粉丝页仍是「未回关对方」，两方向不混淆', () => {
  const s = tag({ id: 'i1' }, 'followers', CLS);
  assert.ok(/mut-tag real[^>]*>未回关对方</.test(s), '粉丝页文案被改坏: ' + s);
  const own = tag({ id: 'i1' }, 'idont', CLS);
  assert.ok(/mut-tag real[^>]*>未回关对方</.test(own), '我未回关页签被改坏: ' + own);
});

t('互关仍是绿底，未知仍是默认灰', () => {
  assert.ok(/mut-tag ok[^>]*>互关</.test(tag({ id: 'm1' }, 'following', CLS)));
  assert.ok(/class="mut-tag"/.test(tag({ id: 'x', followedBy: null }, 'following', CLS)));
});

console.log('\n== 2. 操作通知栏 ==');

t('通知栏是带标签、色条与状态分色的面板', () => {
  assert.ok(/\.mut-status\s*\{[^}]*border-left:4px solid/.test(css), '缺左侧色条');
  assert.ok(/\.mut-status::before\s*\{[^}]*content:attr\(data-notice-label\)/.test(css), '缺操作通知标签');
  ['is-error', 'is-warn', 'is-busy', 'is-ok'].forEach((c) =>
    assert.ok(css.indexOf('.mut-status.' + c) >= 0, '缺状态样式 ' + c));
});

t('通知栏可访问性：role=status / aria-live / 说明 title', () => {
  const m = /<div id="mutStatus"[^>]*>/.exec(html);
  assert.ok(m, '通知栏元素缺失');
  assert.ok(/role="status"/.test(m[0]) && /aria-live="polite"/.test(m[0]), '缺播报属性');
  assert.ok(/title="[^"]+"/.test(m[0]), '缺鼠标悬停说明');
});

// 真跑 setStatusText，验证按消息分色
const FN = slice(opts, 'function setStatusText(msg) {', 'function filtered()');
const sctx = { String, console, t: (x) => x };
sctx.__el = { textContent: '', className: '', setAttribute(k, v) { this[k] = v; } };
sctx.mut = (id) => (id === 'mutStatus' ? sctx.__el : null);
vm.createContext(sctx);
sctx.t = sctx.t || ((s) => s); sctx.MC = sctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(FN + '\nthis.__set = setStatusText;', sctx);
const set = sctx.__set;

t('错误类消息（找不到 X 标签页）→ 红色并闪烁', () => {
  set('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试');
  assert.strictEqual(sctx.__el.className, 'mut-status is-error');
  assert.strictEqual(sctx.__el['data-state'], 'error');
  assert.ok(/\.mut-status\.is-error[^}]*animation/.test(css), '错误态没有闪烁提示');
});

t('结果类消息（本次读到）→ 绿色', () => {
  set('本次读到：关注 7440 粉丝 6994 互关 3918');
  assert.strictEqual(sctx.__el.className, 'mut-status is-ok');
});

t('进行中 / 提醒 / 中性消息分色正确', () => {
  set('正在补查本页 20 个账号…');
  assert.strictEqual(sctx.__el.className, 'mut-status is-busy');
  set('粉丝列表被截断，建议先打开粉丝页');
  assert.strictEqual(sctx.__el.className, 'mut-status is-warn');
  set('尚未检测');
  assert.strictEqual(sctx.__el.className, 'mut-status is-info');
});

t('通知只写纯文本，不把消息当 HTML 执行', () => {
  set('<img src=x onerror=alert(1)>');
  assert.strictEqual(sctx.__el.textContent, '<img src=x onerror=alert(1)>');
  assert.ok(FN.indexOf('innerHTML') < 0, 'setStatusText 不应使用 innerHTML');
});

console.log('\n== 3. 版本 ==');
t('版本在各文档同步', () => {
  const V = JSON.parse(read('manifest.json')).version;
  assert.ok(/^1\.9\.\d+$/.test(V), '版本号格式异常: ' + V);
  assert.ok(read('CHANGELOG.md').includes('## v' + V));
  assert.ok(read('src/popup.js').includes("'v" + V + "'"));
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + V + '.zip'));
});

console.log('\nPASS=' + pass + ' FAIL=' + fail + '\n');
process.exit(fail ? 1 : 0);
