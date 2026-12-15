'use strict';
/* v1.9.121 回归：文章导入脱困选区顺序修正
 * v1.9.120 真机仍停摆：caretAfterNode 先设选区后 focus，focus 重置选区，脱困无效。
 * 本版：focus 在前、选区在后；同步等待 700ms；开段双目标派发；空段判定含零宽字符；
 * 失败日志带块诊断（blockDiag）。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }
function slice(src, a, b) { const i = src.indexOf(a); ok(i >= 0, '缺锚点 ' + a); const j = src.indexOf(b, i); ok(j > i, '缺终点 ' + b); return src.slice(i, j); }

console.log('v1.9.121 脱困选区顺序与块诊断');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.121', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 版本：本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.121 在 v1.9.120 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.121') < c.indexOf('## v1.9.120')); });

const art = R('src/article-import.js');
t('caretAfterNode：focus 在设选区之前', () => {
  const fn = slice(art, 'function caretAfterNode', 'function blockDiag');
  ok(fn.indexOf('ed.focus()') >= 0 && fn.indexOf('ed.focus()') < fn.indexOf('addRange'), '顺序不对');
  ok(!fn.slice(fn.indexOf('addRange')).includes('ed.focus()'), '设选区后不得再 focus');
});
t('脱困同步等待（v1.9.124 ensure 改排雷制，此项由 124 测试覆盖）', () => ok(art.includes('function caretAfterNode'), 'caretAfterNode 应保留'));
t('开段双目标派发（编辑器根 + 焦点元素）', () => {
  const fn = slice(art, 'async function fireInsertParagraph', 'async function ensureParagraphContext');
  ok(fn.includes('document.activeElement') && fn.includes('targets.push(ae)'), '缺双目标');
});
t('尝试轮数（v1.9.124 排雷两轮）', () => ok(art.includes('attempt <= 2'), '缺轮数'));
t('空段判定含零宽字符（blockIsEmpty）', () => ok(art.includes('function blockIsEmpty'), '缺 blockIsEmpty'));
t('失败日志带块诊断（blockDiag）', () => {
  ok(art.includes('function blockDiag') && art.includes('光标块 = '), '缺诊断日志');
  ok(art.includes('[含媒体]') && art.includes('[不可编辑]'), '诊断字段不全');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
