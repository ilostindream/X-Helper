/* 文章导入图片注释（回退整理）：只保留图下内联填入，失败只打日志不降级段落 */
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
t('回退：图片落定后内联填注释，失败不降级段落', () => {
  assert.ok(mod.includes('await fillImageCaption(ed, captionOf(img), log)'), '落定后填注释');
  assert.ok(mod.includes('function findInlineCaption') && mod.includes('function fillInlineCaption'));
  assert.ok(mod.includes("execCommand('insertText', false, caption)"), 'insertText 填入');
  assert.ok(!mod.includes("pasteHtmlInto(ed, '<p>' + esc(caption)"), '不再降级段落乱序');
  assert.ok(!mod.includes('function waitCaptionDialogReady'), '删对话框叠加层');
  assert.ok(mod.includes('回退125基线+原生代码块+内联注释'), '版本戳');
});
t('rev8：填后含注释即成功，祖先容器回读', () => {
  assert.ok(mod.includes('const filledText = captionTextOf(el);'));
  assert.ok(mod.includes('祖先容器回读未命中，填后文本已含注释'));
  assert.ok(mod.includes('✓ 图下内联注释已提交：'));
});
t('等入口渲染最长20秒', () => {
  assert.ok(mod.includes('waitStart + 20000'));
  assert.ok(mod.includes('等图下注释入口出现…已等 '));
});

t('入口已出现却没认出来：放宽识别+点击激活+候选日志', () => {
  assert.ok(mod.includes('const CAPTION_HINT_RE'), '统一放宽提示正则');
  assert.ok(mod.includes('添加字幕') && mod.includes('图片说明'), '文案变体');
  assert.ok(mod.includes("getComputedStyle(el, pseudo)"), 'CSS ::before 占位也认');
  assert.ok(mod.includes('function captionNearImg'), '几何放宽（重叠/祖先容器/portal）');
  assert.ok(mod.includes('imgR.bottom - 96'), '可与图片底边重叠');
  assert.ok(mod.includes('已认出注释入口但未找到可编辑元素，点击激活：'), '认出入口点击激活');
  assert.ok(mod.includes('function captionCandidatesLog'), '候选日志');
  assert.ok(mod.includes('注释候选（图片附近）：'), '候选文本/结构打日志核对');
});

t('候选 div 已出现却没点：点候选本身激活+轮询可编辑+对话框保存', () => {
  // 根因：入口爬 closest 按钮爬到含图片的媒体块，含媒体保护跳过点击干等20秒
  assert.ok(mod.includes("!(btn.querySelector && btn.querySelector('img,video'))) ? btn : best"),
    '按钮容器含媒体时不爬，点候选 div/span 本身');
  assert.ok(mod.includes('function captionEntryClickTarget'), '含媒体容器下降到字幕提示元素');
  assert.ok(mod.includes('const target = captionEntryClickTarget(entry, img);'));
  assert.ok(!mod.includes("if (entry && !(entry.querySelector"), '不再因含媒体整跳点击');
  assert.ok(mod.includes('fullMouseSeq(target)'), '点击该 div 激活');
  assert.ok(mod.includes('function findActivatedCaptionInput'), '轮询激活出的可编辑元素');
  assert.ok(mod.includes('if (!el && clickedEntry) el = findActivatedCaptionInput(ed, img);'));
  assert.ok(mod.includes('注释入口已点击（命中 '), '点击日志带命中元素');
  assert.ok(mod.includes('注释对话框已填入，点击「保存」提交'), '对话框形态点保存提交');
});

t('停止导入按钮：立即终止+清待续任务', () => {
  assert.ok(mod.includes('id="xam-art-stop" disabled'), '按钮行停止导入，平时禁用');
  assert.ok(mod.includes("t('停止导入')"));
  assert.ok(mod.includes('function stopImport()'), '停止入口');
  assert.ok(mod.includes('w.reject(stoppedError())'), '取消全部等待');
  assert.ok(mod.includes('ctl.abort()'), 'abort 进行中下载');
  assert.ok(mod.includes('checkStopped(run); // 停止后绝不注入下一段'), '注入循环逐段检查');
  assert.ok(mod.includes('stopImport(); // 关掉撰写离开文章页'), '离开文章页清待续任务');
  assert.ok(mod.includes('stop.disabled = !importRun'), '导入中可用、平时禁用');
});
t('对话框优先：认编辑字幕对话框填入保存等关闭+光标恢复，不重复点入口', () => {
  assert.ok(mod.includes('function findCaptionDialog'), '全文档认注释对话框（含 portal）');
  assert.ok(mod.includes('编辑字幕|edit caption'), '标题信号');
  assert.ok(mod.includes('signals < 2'), '移除/标题/占位三信号至少两个防误抓保存');
  assert.ok(mod.includes('async function fillCaptionDialog'), '对话框填入保存路径');
  assert.ok(mod.includes('已认出「编辑字幕」对话框，填入注释…'));
  assert.ok(mod.includes('✓ 编辑字幕对话框已保存关闭：'), '点保存后等对话框关闭');
  // 轮询每轮先查对话框，认出即走对话框，入口点击在其后——对话框已开不重复点
  const loop = mod.indexOf('const dlg = findCaptionDialog();');
  const click = mod.indexOf('已认出注释入口但未找到可编辑元素，点击激活：');
  assert.ok(loop > 0 && click > loop, '对话框检测在入口点击之前');
  assert.ok(mod.includes('if (dlg) return fillCaptionDialog(ed, dlg, caption, log);'));
  assert.ok(mod.includes('async function restoreCaretAfterCaption'), '注释后恢复光标');
  assert.ok(mod.includes('注释后光标已恢复到图片后方，继续注入'));
  assert.ok(mod.includes('回退125基线+原生代码块+内联注释+对话框优先'), '版本戳区分新脚本');
});

t('注释日志去重：实物一遍只修日志回读，不动填入逻辑', () => {
  // Stone 截图确证图下注释只显示一遍、完美导入；日志重复是回读拼接
  assert.ok(mod.includes('function captionLogText(filledText, caption)'), '日志去重函数');
  assert.ok(mod.includes('if (cap && txt === cap + cap) return cap;'), '注释两遍拼日志显示一遍');
  assert.ok(mod.includes("captionLogText(filledText, caption).slice(0, 60)"), '对话框/内联日志都去重');
  assert.ok(mod.includes('注释日志去重'), '版本戳区分新脚本');
  // 填入逻辑原样保留（好用的不改坏）
  assert.ok(mod.includes("execCommand('insertText', false, caption)"), '填法不变');
  assert.ok(mod.includes('✓ 编辑字幕对话框已保存关闭：'), '保存路径不变');
});

console.log(`\n图片注释测试：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
