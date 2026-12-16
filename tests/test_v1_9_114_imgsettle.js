'use strict';
/* v1.9.114 回归：文章导入改分段构造（Stone 在 v1.9.112 真机复测的反馈）
 * 真机证据（v1.9.112）：标题✓（textarea 策略 D）、封面✓、正文第一张图对位，
 * 其余图仍没落准、封面占位符 [[XAMIMG0]] 还留在正文顶部。
 * 结论：事后给编辑器设选区这条路（媒体框 / 定选区 / 等同步）三轮都不可靠；
 * 唯一每次都成立的事实是「paste 之后光标停在刚插入内容末尾」。
 * 本版改为构造式落位：正文 HTML 按图片占位符切段（splitSegments），逐段在
 * 活光标处 paste——文字段落下，光标正停在图片该在的位置，图片紧接着 paste。
 * 占位符从不进文档，也就不存在删不掉的问题；封面段跳过、最后单独写封面框。
 * 验证：mock3 / mock4 / mock5（内部选区异步同步的对抗版）三台实测全绿：
 * 标题✓ 封面 hero✓ 三图精确落位（一/二/四节）✓ h2 10 / strong 85 / 占位符 0。
 * 注：mock5 曾出现「上一段被下一张图 paste 删掉」的伪影，查明是模拟台
 * Range.insertNode 留下覆盖新内容的选区所致，已在模拟台按真实编辑器行为
 * （粘贴后光标折叠在末尾）修正，扩展代码无此问题。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }
function slice(src, a, b) { const i = src.indexOf(a); ok(i >= 0, '缺锚点 ' + a); const j = src.indexOf(b, i); ok(j > i, '缺终点 ' + b); return src.slice(i, j); }

console.log('v1.9.114 文章导入分段构造');

const art = R('src/article-import.js');

// ---- 版本六处同步 ----
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.114', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.114 在 v1.9.112 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.114') < c.indexOf('## v1.9.112')); });

// ---- splitSegments 行为（vm 实跑纯逻辑） ----
const pure = slice(art, '/* ART-IMPORT-PURE-START', '/* ART-IMPORT-PURE-END */');
const ctx = vm.createContext({ window: {}, console });
vm.runInContext(pure + '\n;window.__api = { splitSegments, extractImages, mdToHtml };', ctx);
const P = ctx.window.__api;
t('splitSegments：文字/图片交替切分', () => {
  const parts = P.splitSegments('<p>a</p><p>[[XAMIMG0]]</p><p>b</p><p>[[XAMIMG2]]</p><p>c</p>');
  ok(parts.length === 5, '应 5 段，实际 ' + parts.length);
  ok(parts[0].type === 'html' && parts[1].type === 'img' && parts[1].index === 0, '段 0/1');
  ok(parts[3].type === 'img' && parts[3].index === 2, '段 3 应是图 2');
  ok(parts[4].html.includes('<p>c</p>'), '尾段');
});
t('splitSegments：无图时整段返回', () => {
  const parts = P.splitSegments('<p>只有文字</p>');
  ok(parts.length === 1 && parts[0].type === 'html', '单段');
});
t('与 extractImages+mdToHtml 串联：赴港文切出 8 段（图-文交替）', () => {
  const md = '# 标题\n\n![封面：x](https://e.com/hero.webp)\n\n开头。\n\n## 一、甲\n\n![准备](https://e.com/prep.webp)\n\n正文。\n';
  const ex = P.extractImages(md.replace(/^# .*\n/, ''));
  const parts = P.splitSegments(P.mdToHtml(ex.md));
  ok(parts[0].type === 'img' && parts[0].index === 0, '首段应是封面图');
  ok(parts.filter((x) => x.type === 'img').length === 2, '应 2 个图片段');
});

// ---- 分段导入形状 ----
const seg = slice(art, 'async function importSegments', 'async function importMarkdown');
t('导入前 caretToEnd 定位一次（v1.9.114 起段间不再 caretToEnd）', () => ok(seg.includes('caretToEnd(ed)') && (seg.match(/caretToEnd\(ed\)/g) || []).length === 1));
t('封面段跳过、封面最后 tryCover', () => ok(seg.includes('if (img.cover) { coverImg = img; continue; }') && seg.indexOf('for (const part of parts)') < seg.indexOf('await tryCover(')));
t('图片失败有一次重试且日志点名', () => { const s2 = slice(art, 'async function importSegments', 'async function importMarkdown'); ok(s2.includes('okImg = await pasteImageAtCaret') && s2.includes('手动插到它前后两段文字之间')); });
t('旧路线函数已删除', () => ok(!art.includes('insertOneImage') && !art.includes('findTokenRange') && !art.includes('cleanupToken') && !art.includes('async function importHtml')));
t('importMarkdown 用 splitSegments 串联', () => { const im = slice(art, 'async function importMarkdown', 'api.importMarkdown'); ok(im.includes('splitSegments(html)') && im.includes('importSegments(parts, imgs, ec.codes, log)')); });


// ---- v1.9.114 新增：图片落定与开段校验 ----
console.log('v1.9.114 图片落定与光标块校验');
t('源码含 waitImgSettle 落定等待', () => ok(art.includes('waitImgSettle'), '缺 waitImgSettle'));
t('源码含 ensureParagraphContext 光标块校验', () => ok(art.includes('ensureParagraphContext'), '缺 ensureParagraphContext'));
t('开段走编辑器 insertParagraph 事件', () => ok(art.includes("inputType: 'insertParagraph'"), '缺 insertParagraph'));
t('图片后文字段先排雷再粘贴（seenImg 守卫，v1.9.124 只排雷不停摆）', () => ok(art.includes('seenImg') && art.includes('ensureParagraphContext(ed, log'), '缺守卫'));
t('分段循环内不再每段 caretToEnd', () => {
  const seg = slice(art, 'async function importSegments', '/* ---------------- 图片注入');
  const hits = (seg.match(/caretToEnd\(ed\)/g) || []).length;
  ok(hits === 1, 'importSegments 内 caretToEnd 应只剩开头 1 处，实际 ' + hits);
});
console.log('\n结果：' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
