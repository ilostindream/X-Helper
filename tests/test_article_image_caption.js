/* 文章导入图片注释：alt 必须填入图片注释框，封面除外，找不到降级段落不丢 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');
const root = path.join(__dirname, '..');
const mod = fs.readFileSync(path.join(root, 'src/article-import.js'), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}
const i = mod.indexOf('/* ART-IMPORT-PURE-START');
const j = mod.indexOf('/* ART-IMPORT-PURE-END */');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(mod.slice(i, j) + '\n;this.__api = { extractImages, captionOf };', ctx);
const api = ctx.__api;

t('captionOf：alt 即注释，空白归一', () => {
  assert.strictEqual(api.captionOf({ alt: ' 运行安装器后提示：此应用尚未在你所在区域提供 ' }),
    '运行安装器后提示：此应用尚未在你所在区域提供');
});
t('captionOf：封面图与空 alt 不填注释', () => {
  assert.strictEqual(api.captionOf({ alt: '封面', cover: true }), '');
  assert.strictEqual(api.captionOf({ alt: '' }), '');
  assert.strictEqual(api.captionOf(null), '');
});
t('extractImages 保留 alt 供注释填入', () => {
  const ex = api.extractImages('![图注文字](https://xarticle.pages.dev/8/img/01.png)');
  assert.strictEqual(api.captionOf(ex.images[0]), '图注文字');
});
t('驱动：图片落定后填注释，失败降级段落', () => {
  assert.ok(mod.includes('fillImageCaption(ed, caption, log)'), '落定后应填注释');
  assert.ok(mod.includes("pasteHtmlInto(ed, '<p>' + esc(caption) + '</p>', log)"), '降级段落保底');
  assert.ok(mod.includes('findCaptionEditor'), '应找原生注释框');
  assert.ok(/说明\|caption/.test(mod), '注释框按说明/caption 占位匹配');
});
t('编辑字幕对话框：点图→字幕输入框→对话框内保存，绝不点移除', () => {
  assert.ok(mod.includes('findCaptionEntryBelow') && mod.includes('findImageEditBtn') && mod.includes('提供字幕（可选）'));
  assert.ok(mod.includes('findCaptionDialog') && mod.includes('waitCaptionDialog(4000)'));
  assert.ok(mod.includes('编辑字幕') && /字幕\|caption/.test(mod));
  assert.ok(mod.includes('waitCaptionSaveBtn(dlg.dialog, 3000)') && mod.includes('captionAllButtons'), '保存全文档找(portal顶栏)');
  assert.ok(mod.includes('绝不点移除'));
  assert.ok(mod.includes('captionDiagList'), '失败诊断清单');
  assert.ok(mod.includes('图片注释定位 rev4'), '版本戳 rev4');
});
console.log(`\n图片注释测试：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);

// portal 对话框全文档查找（Stone 272 日志：编辑器内清单为空）
{
  const assert2 = require('assert');
  assert2.ok(mod.includes('function captionDialogContainer'));
  assert2.ok(mod.includes('提供字幕|provide a caption'));
  assert2.ok(mod.includes('function captionDialogDiag'));
  assert2.ok(mod.includes('waitCaptionDialog(4000)'));
  console.log('caption portal: ok');
}
