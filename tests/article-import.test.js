/* v1.9.108：文章导入（Markdown → X 文章编辑器）回归测试
 * 静态断言 + vm 切片执行纯函数（转换器 / 图片提取 / 权限判断），验证真实转换结果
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
const manifest = JSON.parse(read('manifest.json'));
const mod = read('src/article-import.js');
const settings = read('src/settings.js');
const html = read('src/options.html');
const opts = read('src/options.js');

t('版本升到 1.9.108 且各文档同步', () => {
  assert.strictEqual(V, CUR_VER);
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺版本条目');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup 缺版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 未同步');
  assert.ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 未同步');
});

t('manifest 注册模块与站点权限', () => {
  const iso = manifest.content_scripts.find((cs) => cs.js && cs.js.includes('src/settings.js'));
  assert.ok(iso, '缺 ISOLATED 内容脚本组');
  const allJs = manifest.content_scripts.flatMap((cs) => cs.js || []);
  assert.ok(!allJs.includes('src/article-import.js'), 'article-import.js 已改为路由懒加载，不再全站注入');
  const war = manifest.web_accessible_resources.some((w) => (w.resources || []).includes('src/article-import.js'));
  assert.ok(war, 'article-import.js 必须进 web_accessible_resources 供动态 import');
  assert.ok(!manifest.host_permissions.includes('https://hkhelp.pages.dev/*'), 'hkhelp 死域名应移除');
});

t('settings 有 art* 默认值与规范化', () => {
  assert.ok(settings.includes("artUrl: 'https://xarticle.pages.dev/1/article.md'"), '缺默认文章地址'); // v1.9.116 默认地址换新站
  assert.ok(settings.includes('s.artEnabled = s.artEnabled !== false'), '缺 artEnabled 规范化');
  assert.ok(settings.includes('s.artImages = s.artImages !== false'), '缺 artImages 规范化');
  assert.ok(settings.includes('s.artCover = s.artCover !== false'), '缺 artCover 规范化');
});

t('设置页有文章导入卡片与绑定', () => {
  ['artEnabled', 'artUrl', 'artImages', 'artCover'].forEach((id) => {
    assert.ok(html.includes('id="' + id + '"'), 'options.html 缺 #' + id);
    assert.ok(opts.includes("$('" + id + "')"), 'options.js 未引用 #' + id);
  });
  assert.ok(opts.includes("bindToggle('artEnabled', 'artEnabled')"), '缺 artEnabled 绑定');
  assert.ok(opts.includes("bindToggle('artImages', 'artImages')"), '缺 artImages 绑定');
  assert.ok(opts.includes("bindToggle('artCover', 'artCover')"), '缺 artCover 绑定');
  assert.ok(opts.includes('requestArtOrigin'), '缺文章站点授权函数');
});

/* ---- vm 切片：转换器纯函数 ---- */
function loadPure() {
  const seg = slice(mod, '/* ART-IMPORT-PURE-START', '/* ART-IMPORT-PURE-END */');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.__api = { mdToHtml, extractImages };', ctx);
  return ctx.__api;
}
const SAMPLE = [
  '# 文章标题',
  '',
  '![封面：维多利亚港](https://hkhelp.pages.dev/img/hero.webp)',
  '',
  '开头一段，带**加粗**和*斜体*。',
  '',
  '## 第一节',
  '',
  '- **门槛：**无存款要求',
  '- 材料：身份证 + 通行证',
  '',
  '1. 先办港卡',
  '2. 再办手机号',
  '',
  '> ⚠️ 引用一行',
  '',
  '![行前准备](https://hkhelp.pages.dev/img/prep.webp)',
  '',
  '最后一句。'
].join('\n');

t('extractImages：抽图、占位符与封面标记', () => {
  const api = loadPure();
  const ex = api.extractImages(SAMPLE);
  assert.strictEqual(ex.images.length, 2);
  assert.strictEqual(ex.images[0].cover, true, 'alt 以封面开头应标记 cover');
  assert.strictEqual(ex.images[1].cover, false);
  assert.ok(ex.md.includes(ex.images[0].token), '占位符应写回正文');
  assert.ok(!/!\[/.test(ex.md), '图片语法应被全部替换');
});

t('mdToHtml：标题跳过、结构成型、无残留语法', () => {
  const api = loadPure();
  const ex = api.extractImages(SAMPLE);
  const out = api.mdToHtml(ex.md);
  assert.ok(!out.includes('文章标题'), '一级标题（文章标题）应跳过');
  assert.ok(out.includes('<h2>第一节</h2>'), '## 应转 h2');
  assert.strictEqual((out.match(/<strong>/g) || []).length, 2, '加粗数量不对');
  assert.ok(out.includes('<em>斜体</em>'), '斜体应成型');
  assert.strictEqual((out.match(/<li>/g) || []).length, 4, '无序+有序列表共 4 项');
  assert.ok(out.includes('<blockquote>'), '引用应成型');
  assert.ok(!out.includes('**') && !out.includes('##'), '不应残留 Markdown 语法');
  assert.ok(!/<img/.test(out), '图片本体不应进 HTML 载荷');
});

t('mdToHtml：表格压平、代码块转义', () => {
  const api = loadPure();
  const out = api.mdToHtml('| a | b |\n|---|---|\n| 1 | 2 |\n\n```\n<x>\n```');
  assert.ok(!out.includes('<table'), '表格不应生成 table');
  assert.ok(out.includes('a ｜ b'), '表格应压平成段落');
  assert.ok(out.includes('<pre>&lt;x&gt;</pre>'), '代码块应转义');
});

/* ---- vm 切片：options 的权限纯函数 ---- */
t('artPerm：内置站点免授权、外部站点要授权', () => {
  const seg = slice(opts, '/* ART-PERM-PURE-START', '/* ART-PERM-PURE-END */');
  const ctx = { console, URL: URL };
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.__api = { artOriginOf, artNeedsExtraPerm, artPermPattern };', ctx);
  const a = ctx.__api;
  assert.strictEqual(a.artNeedsExtraPerm('https://hkhelp.pages.dev/article.md'), true);
  assert.strictEqual(a.artNeedsExtraPerm('https://example.com/a.md'), true);
  assert.strictEqual(a.artPermPattern('https://example.com/a.md'), 'https://example.com/*');
  assert.strictEqual(a.artNeedsExtraPerm('不是地址'), false, '非法地址不申请');
});

t('封面写入排除面板自己的文件框（防误触发文件导入）', () => {
  const seg = slice(mod, 'async function tryCover', 'async function importMarkdown') // v1.9.113：insertImages 已删除，tryCover 后紧跟 importMarkdown，切片终点随之更新；断言意图不变;
  assert.ok(seg.includes("!inp.closest('#xam-art-panel')"), 'tryCover 未排除面板文件框');
});

/* ---- 整文件在无 DOM 环境下加载不炸、纯 API 可用 ---- */
t('模块整文件可在 Node 环境加载（驱动自动跳过）', () => {
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(mod, ctx);
  assert.ok(ctx.XAM && ctx.XAM.ArticleImport, '应挂载 XAM.ArticleImport');
  assert.strictEqual(typeof ctx.XAM.ArticleImport.mdToHtml, 'function');
  assert.strictEqual(ctx.XAM.ArticleImport.importMarkdown, null, '无 DOM 时驱动不启用');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
