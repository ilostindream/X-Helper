/* v1.9.109：文章导入修复——标题回填 + 正文图改走编辑器原生媒体框
 * 背景（用户实测 v1.9.108）：封面成功；标题没进标题框；正文图 drop 落到文末、另两张未收。
 * 静态断言 + vm 切片执行 extractTitle，验证真实行为。
 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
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
const mod = read('src/article-import.js');

t('版本升到 1.9.109 且各文档同步', () => {
  assert.strictEqual(V, CUR_VER);
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺版本条目');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup 缺版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 未同步');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + V + '.zip'), 'STORE 未同步');
});

t('extractTitle：取一级标题、正文去掉标题行', () => {
  const seg = slice(mod, '/* ART-IMPORT-PURE-START', '/* ART-IMPORT-PURE-END */');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.__api = { extractTitle };', ctx);
  const r = ctx.__api.extractTitle('# 赴港办齐指南\n\n正文第一段\n\n## 小节\n');
  assert.strictEqual(r.title, '赴港办齐指南');
  assert.ok(!/^# /m.test(r.md), '正文不应再含一级标题行');
  assert.ok(r.md.includes('正文第一段'));
  const r2 = ctx.__api.extractTitle('没有标题的正文');
  assert.strictEqual(r2.title, '');
  assert.strictEqual(r2.md, '没有标题的正文');
});

t('importMarkdown 先回填标题再导正文', () => {
  const seg = slice(mod, 'async function importMarkdown', 'api.importMarkdown = importMarkdown;');
  assert.ok(seg.indexOf('fillTitle(tt.title, log)') >= 0, '未调用 fillTitle');
  assert.ok(seg.indexOf('fillTitle(tt.title, log)') < seg.indexOf('extractImages(tt.md)'), '标题应在正文之前处理');
});

t('fillTitle 按提示词定位标题框、纯文本回填', () => {
  // v1.9.111 起 fillTitle 后紧跟 listFileInputs（图片节头已挪位），切片终点随之更新；断言意图不变
  const seg = slice(mod, 'async function fillTitle', 'function listFileInputs');
  assert.ok(seg.includes('data-placeholder'), '应检查 data-placeholder');
  assert.ok(seg.includes("/标题|title/i"), '应按标题提示词匹配');
  assert.ok(seg.includes("setData('text/plain', title)"), '应纯文本粘贴');
  assert.ok(seg.includes("execCommand('insertText'"), '应有 insertText 兜底');
});

/* v1.9.111 路线重定（真机事故后）：正文图只走 paste（两次尝试），媒体输入框路线
 * 已删除——它把正文图喂进封面框顶替了封面；drop 也删除——落点被编辑器无视掉到文末。
 * 下面两条按新设计校验，原「路线要可靠、落位要准」的意图不变。 */
t('正文图路线：分段光标处 paste、无媒体框无 drop（v1.9.113 再重定）', () => {
  // v1.9.113：事后定位选区的路线（109 的媒体框、111/112 的选区同步）真机三轮都不可靠，
  // 改为正文按图片位置分段、逐段在活光标处 paste，位置由构造保证。意图不变：路线可靠、落位准。
  const seg = slice(mod, 'async function importSegments', 'async function importMarkdown');
  assert.ok(seg.includes('pasteImageAtCaret'), '图片应在光标处 paste');
  assert.ok(seg.includes('pasteHtmlInto'), '文字段应逐段 paste');
  assert.ok(!mod.includes('DragEvent'), '不应再用 drop');
  assert.ok(!mod.includes('insertViaMediaInput'), '媒体框路线应已删除');
  assert.ok(!mod.includes('openInsertMediaMenu'), '不应再点插入菜单');
  assert.ok(!mod.includes('findTokenRange'), '占位符定位路线应已删除');
});

t('正文图成功以媒体计数为准、封面最后写（v1.9.113 再重定）', () => {
  const seg = slice(mod, 'async function pasteImageAtCaret', 'async function importSegments');
  assert.ok(seg.includes('countImgs(ed) > before'), '成功判定应看媒体计数增长');
  assert.ok(mod.includes("!inp.closest('#xam-art-panel')"), '封面/清单应排除面板自己的文件框');
  const seq = slice(mod, 'async function importSegments', 'async function importMarkdown');
  assert.ok(seq.indexOf('for (const part of parts)') < seq.indexOf('await tryCover('), '封面应在所有分段之后写');
  assert.ok(seq.includes('if (img.cover) { coverImg = img; continue; }'), '封面段应跳过不进正文');
});

t('tryCover 记录封面框、图片阶段打印输入框清单', () => {
  assert.ok(mod.includes('coverInputEl = coverInput;'), 'tryCover 应记录命中的封面框');
  assert.ok(mod.includes('页面文件输入框共'), '图片阶段应打印诊断清单');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
