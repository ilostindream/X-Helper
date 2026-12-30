/* v1.9.134 文章导入排版回归测试
 * 背景：用户发布导入的文章后反馈「前 4 点都没有字体大小和加粗，
 * 第五和第六才是正常的」。
 * 根因：粘贴排版保留（inject.js capture 接管 paste）的 shouldFix 拿 HTML
 * 块数跟纯文本原始换行数比；innerText 块间是 \n\n，换行数恒为块数近两倍，
 * 多块富文本段被误判接管、重建成逐行纯文本 div（标题/加粗全剥），短段
 * 块数恰好够被放行——所以前几段丢格式、后面正常。
 * 本测试构造含 6 个编号点的样本，断言每点标题/加粗样式一致，并断言导入
 * 载荷在 shouldFix 下恒放行、合成事件带标记、文章页排除接管。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
const atLeast = (patch) => { if (String(V).startsWith("0.")) return true;
  const p = String(V).split('.').map(Number);
  return p[0] >= 0 || (p[0] === 1 && p[1] > 9) || (p[0] === 1 && p[1] === 9 && p[2] >= patch);
};
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const manifest = JSON.parse(read('manifest.json'));
const art = read('src/article-import.js');
const inject = read('src/inject.js');

// ---- 纯函数：article-import 转换层 ----
const pureCtx = {};
vm.createContext(pureCtx);
vm.runInContext(
  art.slice(art.indexOf('function esc'), art.indexOf('/* ART-IMPORT-PURE-END */')) +
  ';this.mdToHtml=mdToHtml;this.extractImages=extractImages;' +
  'this.splitSegments=splitSegments;this.extractTitle=extractTitle;',
  pureCtx);

// ---- 纯函数：paste-format ----
const pfCtx = {};
vm.createContext(pfCtx);
vm.runInContext(read('src/paste-format.js'), pfCtx);
const PF = pfCtx.XAM.PasteFormat;

// 样本：6 个编号点，每点一个 ## 标题 + 图片 + 正文 + 松散编号列表（空行分隔、续行折行）
const CN = ['一', '二', '三', '四', '五', '六'];
let md = '# 测试文章标题\n\n![封面：x](https://example.com/cover.jpg)\n\n引言 **加粗**。\n\n';
CN.forEach((n, k) => {
  md += '## ' + n + '、第' + n + '点标题\n\n' +
    '![图' + n + '](https://example.com/' + k + '.webp)\n\n' +
    '正文 **重点' + n + '** 内容说明，足够长的一段。\n\n' +
    '1. **第一要点' + n + '：** 说明文字\n' +
    '续行并入本条\n\n' +
    '2. **第二要点' + n + '：** 说明文字\n\n';
});
const tt = pureCtx.extractTitle(md);
const ex = pureCtx.extractImages(tt.md);
const html = pureCtx.mdToHtml(ex.md);
const parts = pureCtx.splitSegments(html);

// 每点标题都是 h2（字体大小一致），共 6 个
CN.forEach((n) => {
  ok(html.includes('<h2>' + n + '、第' + n + '点标题</h2>'), '第' + n + '点标题 h2');
});
ok((html.match(/<h2>/g) || []).length === 6, 'h2 共 6 个');
// 每点正文加粗、列表要点加粗一致
CN.forEach((n) => {
  ok(html.includes('<strong>重点' + n + '</strong>'), '第' + n + '点正文加粗');
  ok(html.includes('<strong>第一要点' + n + '：</strong>'), '第' + n + '点要点一加粗');
  ok(html.includes('<strong>第二要点' + n + '：</strong>'), '第' + n + '点要点二加粗');
});
// 松散列表合并：每点一个 ol、两条 li，编号不重启；续行并入第一条
ok((html.match(/<ol>/g) || []).length === 6, '每点一个 ol（松散列表已合并）');
ok((html.match(/<li>/g) || []).length === 12, 'li 共 12 条');
ok(html.includes('说明文字续行并入本条</li>'), '续行并入条目');

// ---- 核心回归：每个导入段载荷 shouldFix 恒放行（不被剥格式）----
// plain 用 innerText 近似：块间 \n\n（正是旧判定误判的来源）
function approxInnerText(segHtml) {
  return segHtml
    .replace(/<\/(p|h[1-6]|li|blockquote|pre|div)>/g, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n').trim();
}
let segChecked = 0;
parts.forEach((p) => {
  if (p.type !== 'html') return;
  const plain = approxInnerText(p.html);
  if (!plain) return;
  segChecked++;
  ok(PF.shouldFix({
    enabled: true, fixed: false, defaultPrevented: false, isComposer: true,
    types: ['text/plain', 'text/html'], files: 0, plain: plain, html: p.html
  }) === false, '导入段不被接管剥格式（段 ' + segChecked + '）');
});
ok(segChecked >= 6, '至少校验 6 个导入段，实际 ' + segChecked);

// 旧误判场景直测：多块富文本，块数 < 原始换行数，仍必须放行
const richHtml = '<h2>标题</h2>\n<p>正文 <strong>重点</strong>。</p>\n' +
  '<ol><li><strong>要点：</strong> 说明</li></ol>\n<p>收尾。</p>';
const richPlain = '标题\n\n正文 重点。\n\n1. 要点： 说明\n\n收尾。';
ok(PF.blockCount(richHtml) < PF.newlineCount(richPlain), '复现旧误判条件（块数<换行数）');
ok(PF.shouldFix({
  enabled: true, fixed: false, defaultPrevented: false, isComposer: true,
  types: ['text/plain', 'text/html'], files: 0, plain: richPlain, html: richHtml
}) === false, '富文本 HTML 永不接管');
ok(PF.hasRichHtml(richHtml) === true, 'hasRichHtml 识别标题/加粗/列表');
ok(PF.hasRichHtml('<div>AAA</div><div>BBB</div>') === false, '纯 div 不是富文本');
// 纯文本长文粘贴仍接管（原功能不回退）
ok(PF.shouldFix({
  enabled: true, fixed: false, defaultPrevented: false, isComposer: true,
  types: ['text/plain'], files: 0, plain: 'AAA\nBBB\n\nCCC', html: ''
}) === true, '纯文本长文仍接管修排版');

// ---- 防线二/三：文章页排除 + 合成事件标记（静态断言）----
ok(inject.includes('compose\\/articles|articles'), 'inject 文章页排除接管');
ok(art.includes('function markOwnPaste'), 'article-import 有 markOwnPaste');
ok((art.match(/markOwnPaste\(new (ClipboardEvent|InputEvent)/g) || []).length >= 3,
  '导入合成 paste/beforeinput/图片 paste 均打标记');
ok(art.includes("'__xamPasteFixed'"), '标记名与 inject 放行判定一致');

// ---- 版本同步 ----
ok(atLeast(134), 'manifest 版本 >= v1.9.134');
ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
ok(read('CHANGELOG.md').includes('## v1.9.134'), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v1.9.134'), 'CHANGELOG 条目');

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
