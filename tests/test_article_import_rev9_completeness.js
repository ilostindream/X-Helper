/* 回退整理：导入回退 v1.9.125 基线，删完整性补缺叠加层 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const mod = fs.readFileSync(path.join(root, 'src/article-import.js'), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}
t('125基线：钉光标+等上传收尾+段落存活校验，钉不住即停', () => {
  assert.ok(mod.includes('async function pinCaretAfterImage'));
  assert.ok(mod.includes('await waitUploadDone(ed, log)'));
  assert.ok(mod.includes('刚粘的段落没存活'));
  assert.ok(mod.includes('图片后光标钉不住，已停止注入，避免再次错乱'));
});
t('删叠加层：无完整性补缺/逐块粘贴/对话框逐入口试', () => {
  assert.ok(!mod.includes('missingExpectedBlocks'));
  assert.ok(!mod.includes('完整性报告'));
  assert.ok(!mod.includes('function splitHtmlBlocks'));
  assert.ok(!mod.includes('function pasteHtmlSegment'));
  assert.ok(!mod.includes('换下一个入口'));
});
t('最小改动保留：原生代码块+内联注释+paste标记', () => {
  assert.ok(mod.includes('async function insertNativeCode'));
  assert.ok(mod.includes('async function fillInlineCaption'));
  assert.ok(mod.includes('markOwnPaste'), '合成paste标记防格式丢失');
  assert.ok(mod.includes('回退125基线+原生代码块+内联注释'), '版本戳');
});
t('回退漏删修复：mediaNodes 有定义，countImgs 不再报未定义', () => {
  assert.ok(mod.includes('function mediaNodes(ed)'), 'mediaNodes 必须有定义（回退时误删，实机首图即失败）');
  assert.ok(mod.includes("ed.querySelectorAll('img,video')"), '只数真实 img/video');
  assert.ok(mod.includes('function countImgs(ed) { return mediaNodes(ed).length; }'));
});
console.log(`\n回退整理测试：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
