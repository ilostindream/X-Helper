/* 第二十七轮 C：文章导入 Markdown 解析边界深挖回归
 * 此前轮次挖过图片抽取/代码块/中断恢复，解析器本身浅覆盖。fixture
 * 实测的真实损坏逐项锁定：frontmatter 印进正文、BOM 标题失效、第二
 * 一级标题整段丢失、表格对齐行泄漏/无首竖线整表糊段/转义竖线拆格、
 * 引用多段空段与折行拆段、*** 非法嵌套、双反引号/反斜杠转义失效、
 * 引用式链接/自动链接/mailto/相对链接/相对图原样印语法、链接内
 * 代码占位符裸露、万层引用爆栈。vm 切片执行纯函数，走真实管线顺序
 * extractCodeBlocks → extractTitle → extractImages → mdToHtml(keepH1)。
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const mod = fs.readFileSync(path.join(root, 'src/article-import.js'), 'utf8');
const seg = mod.slice(mod.indexOf('/* ART-IMPORT-PURE-START'), mod.indexOf('/* ART-IMPORT-PURE-END */'));
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(seg + '\n;this.__api = { mdToHtml, extractImages, extractCodeBlocks, extractTitle, inline };', ctx);
const A = ctx.__api;
const pipe = (md) => {
  const ec = A.extractCodeBlocks(md);
  const tt = A.extractTitle(ec.md);
  const ex = A.extractImages(tt.md);
  return { title: tt.title, html: A.mdToHtml(ex.md, { keepH1: true }), imgs: ex.images, codes: ec.codes };
};

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}

/* ---- 文档头：frontmatter / BOM / 标题 ---- */
t('frontmatter 不印进正文，H1 仍作标题', () => {
  const r = pipe('---\ntitle: 元数据标题\ndate: 2026-01-01\n---\n\n# 真标题\n\n正文。');
  assert.strictEqual(r.title, '真标题');
  assert.strictEqual(r.html, '<p>正文。</p>');
});
t('frontmatter title 兜底（无 H1，含列表值）', () => {
  const r = pipe('---\ntitle: "只有元数据标题"\ntags:\n  - a\n  - b\n---\n\n正文一段。');
  assert.strictEqual(r.title, '只有元数据标题');
  assert.strictEqual(r.html, '<p>正文一段。</p>');
});
t('分隔线+引言+分隔线不误吞为 frontmatter', () => {
  const r = pipe('---\n\n引言段落。\n\n---\n\n正文');
  assert.ok(r.html.includes('<hr>') && r.html.includes('引言段落。') && r.html.includes('正文'));
});
t('BOM 不使标题失效', () => {
  const r = pipe('\ufeff# 标题\n\n正文');
  assert.strictEqual(r.title, '标题');
  assert.strictEqual(r.html, '<p>正文</p>');
});
t('第二一级标题降 h2 保留不丢失', () => {
  const r = pipe('# 一\n\n正文\n\n# 二\n\n正文二');
  assert.strictEqual(r.title, '一');
  assert.ok(r.html.includes('<h2>二</h2>') && r.html.includes('正文二'));
});
t('标题剥 Markdown 标记成纯文本', () => {
  assert.strictEqual(pipe('# **加粗**标题 `code` [链接](https://e.com)\n\n正文').title, '加粗标题 code 链接');
});
t('setext 一级标题作文章标题、二级作小节', () => {
  const r = pipe('文章标题\n===\n\n正文一段\n\n小节标题\n---\n\n下一段');
  assert.strictEqual(r.title, '文章标题');
  assert.ok(r.html.includes('<h2>小节标题</h2>') && !r.html.includes('==='));
});
t('段落句号结尾 + --- 仍是分隔线不误判标题', () => {
  const r = pipe('这是一段完整的话。\n---\n后文');
  assert.ok(r.html.includes('<hr>') && !r.html.includes('<h2>'));
});
t('标题尾随井号剥掉、空标题不产空 h2', () => {
  const r = pipe('## 小节 ##\n\n## \n\n正文');
  assert.ok(r.html.includes('<h2>小节</h2>') && !r.html.includes('<h2></h2>'));
});
t('代码块里的 # 不被误抽为标题（管线顺序）', () => {
  const r = pipe('```\n# 不是标题\n```\n\n# 真标题\n\n正文');
  assert.strictEqual(r.title, '真标题');
  assert.strictEqual(r.codes.length, 1);
  assert.ok(r.codes[0].code.includes('# 不是标题'));
});

/* ---- 表格 ---- */
t('表格对齐行 :-: 不泄漏', () => {
  const r = pipe('| 左 | 中 | 右 |\n|:--|:-:|--:|\n| 1 | 2 | 3 |');
  assert.ok(!r.html.includes(':-:') && r.html.includes('左 ｜ 中 ｜ 右') && r.html.includes('1 ｜ 2 ｜ 3'));
});
t('无首竖线 GFM 表格逐行成段', () => {
  const r = pipe('列一 | 列二\n---|---\n甲 | 乙\n丙 | 丁');
  assert.strictEqual(r.html, '<p>列一 ｜ 列二</p>\n<p>甲 ｜ 乙</p>\n<p>丙 ｜ 丁</p>');
});
t('表格转义竖线不拆格', () => {
  const r = pipe('| 列 | 说明 |\n|---|---|\n| 甲 | a \\| b |');
  assert.ok(r.html.includes('甲 ｜ a | b'));
});
t('正文带竖线句子不误判表格', () => {
  const r = pipe('选项是 甲 | 乙 两种。\n下一行继续说。');
  assert.ok(r.html.includes('甲 | 乙') && r.html.includes('下一行继续说'));
});

/* ---- 引用 ---- */
t('引用多段不插空段', () => {
  const r = pipe('> 第一句\n>\n> 第二段\n\n正文');
  assert.ok(!r.html.includes('<p></p>') && r.html.includes('<p>第一句</p>') && r.html.includes('<p>第二段</p>'));
});
t('引用折行合并、懒续行并入', () => {
  const r = pipe('> 引用第一行\n续行没有标记\n\n正文');
  assert.ok(r.html.includes('引用第一行续行没有标记'));
});
t('嵌套引用成嵌套 blockquote 不印 >', () => {
  const r = pipe('> 外层\n> > 内层');
  assert.ok(r.html.includes('<blockquote><p>内层</p></blockquote>') && !r.html.includes('&gt;'));
});
t('引用内标题成标题', () => {
  assert.ok(pipe('> ## 引用内标题\n> 正文').html.includes('<h2>引用内标题</h2>'));
});
t('万层引用不爆栈且内容不丢', () => {
  const html = A.mdToHtml('>'.repeat(10000) + ' 深');
  assert.ok(html.includes('深'));
});
t('引用内图片不留空段', () => {
  const r = pipe('> 引用\n> ![图](https://e.com/a.png)\n> 引用尾');
  assert.strictEqual(r.imgs.length, 1);
  assert.ok(!r.html.includes('<p></p>') && r.html.includes('[[XAMIMG0]]'));
});

/* ---- 列表 ---- */
t('任务列表降级 ☐/☑', () => {
  const r = pipe('- [ ] 待办一\n- [x] 已完成');
  assert.ok(r.html.includes('<li>☐ 待办一</li>') && r.html.includes('<li>☑ 已完成</li>'));
});
t('编号不从 1 起带 start 保留原号', () => {
  assert.ok(pipe('3. 第三\n4. 第四').html.includes('<ol start="3">'));
});
t('图片条目不留空 bullet', () => {
  const r = pipe('- 条目一\n- ![图注](https://e.com/a.png)\n- 条目三');
  assert.ok(!r.html.includes('<li></li>') && r.html.includes('[[XAMIMG0]]'));
});
t('___ 分隔线打断段落', () => {
  const r = pipe('正文\n___\n后文');
  assert.ok(r.html.includes('<hr>') && !r.html.includes('___'));
});

/* ---- 行内 ---- */
t('***粗斜*** 合法嵌套', () => {
  assert.strictEqual(A.inline('***又粗又斜***'), '<strong><em>又粗又斜</em></strong>');
});
t('粗内斜与斜包粗不留孤儿星', () => {
  assert.strictEqual(A.inline('**a *b* c**'), '<strong>a <em>b</em> c</strong>');
  assert.ok(!A.inline('*a **b** c**').includes('</em>*'));
});
t('单下划线斜体认词界、snake_case 不误伤', () => {
  assert.ok(A.inline('变量 snake_case_name 与 _斜体_').includes('snake_case_name 与 <em>斜体</em>'));
});
t('双反引号代码跨', () => {
  assert.strictEqual(A.inline('用 ``code ` 内含`` 表示'), '用 <code>code ` 内含</code> 表示');
});
t('反斜杠转义标点', () => {
  assert.strictEqual(A.inline('\\*不是斜体\\* \\# 不是标题'), '*不是斜体* # 不是标题');
});
t('实体解码不双重转义、代码内实体保留', () => {
  assert.strictEqual(A.inline('&amp; 与 &copy; 与 &#60;tag&#62;'), '&amp; 与 © 与 &lt;tag&gt;');
  assert.strictEqual(A.inline('`&amp;`'), '<code>&amp;amp;</code>');
});
t('链接内代码占位符不裸露', () => {
  assert.strictEqual(A.inline('[`code`](https://e.com)'), '<a href="https://e.com"><code>code</code></a>');
});
t('mailto/tel 链接与空文本链接', () => {
  assert.ok(A.inline('[我](mailto:a@b.com)').includes('href="mailto:a@b.com"'));
  assert.ok(A.inline('[](https://example.com)').includes('>https://example.com</a>'));
});
t('相对/锚点链接降级纯文本不印语法', () => {
  assert.strictEqual(A.inline('见[附录](/appendix)与[锚点](#sec1)'), '见附录与锚点');
});
t('自动链接与裸 URL（中文标点断开）', () => {
  assert.ok(A.inline('访问 <https://example.com/path>').includes('<a href="https://example.com/path">'));
  const bare = A.inline('见https://example.com/a?x=1&y=2。后续');
  assert.ok(bare.includes('href="https://example.com/a?x=1&amp;y=2"') && bare.endsWith('。后续'));
});
t('引用式链接解析、定义行摘掉', () => {
  const r = pipe('看[这篇文章][ref]了解。\n\n[ref]: https://example.com/a "标题"');
  assert.ok(r.html.includes('<a href="https://example.com/a">这篇文章</a>') && !r.html.includes('[ref]:'));
});
t('引用定义 javascript: 降级纯文本', () => {
  assert.strictEqual(A.mdToHtml('[点我][x]\n\n[x]: javascript:alert(1)'), '<p>点我</p>');
});
t('无定义方括号文本原样保留', () => {
  assert.ok(A.mdToHtml('价格 [100] 元').includes('[100]'));
});
t('脚注标记与定义降级呈现不印语法', () => {
  const r = pipe('正文带脚注[^1]。\n\n[^1]: 脚注内容');
  assert.ok(r.html.includes('<sup>[1]</sup>') && r.html.includes('脚注内容') && !r.html.includes('[^1]:'));
});

/* ---- 图片降级 ---- */
t('相对路径/data: 图片降级 alt 不印语法', () => {
  const r = pipe('![图](/img/a.png) 与 ![图2](./b.jpg)\n\n![封面：x](data:image/png;base64,iVBORw0KGgo=)');
  assert.strictEqual(r.imgs.length, 0);
  assert.ok(!r.html.includes('![') && r.html.includes('图 与 图2'));
});
t('链接图外壳相对图同样降级不留残文', () => {
  const r = pipe('[![图注](/a.png)](https://example.com)');
  assert.ok(!r.html.includes('![') && r.html.includes('图注'));
});

/* ---- 静态：管线接线 ---- */
t('导入管线传 keepH1', () => {
  assert.ok(mod.includes('mdToHtml(ex.md, { keepH1: true })'));
});

console.log('\nr27c article-import md: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
