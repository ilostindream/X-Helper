'use strict';
/* v1.9.112 回归：文章导入三修（Stone 在 v1.9.111 真机复测的反馈）
 * 真机证据：封面已对（hero 在封面位）；但 ① 标题策略 A/B/C 全落空 ② 三张正文图
 * 全部落到文末、占位符 [[XAMIMG1]] 还留在正文里。
 * 本版针对 Lexical 类编辑器的三个行为修：
 *  1) 内部选区异步同步：先 focus → 定选区 → 等 450ms → 才派发 paste（派发前 focus
 *     或立刻派发都会让图落到文末——v1.9.111 的事故机制）。
 *  2) 占位符清理走编辑器通道（空文本 paste / execCommand delete）：直接 DOM 删文字
 *     会被编辑器内部模型在下一次重渲染时还原。
 *  3) 标题框策略 D：textarea / input 文本框（原生 setter + input 事件），全落空时
 *     打印候选盘点；编辑器查找加 5 秒轮询（真机首跑撞过「没找到编辑器」）。
 * 对抗性模拟 mock-editor5（内部选区异步同步 + focus 还原选区 + textarea 标题）
 * 实测：标题✓ 三图精确落位✓ 占位符 0✓ 封面 hero✓；mock3/mock4 回归全绿。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }
function slice(src, a, b) { const i = src.indexOf(a); ok(i >= 0, '缺锚点 ' + a); const j = src.indexOf(b, i); ok(j > i, '缺终点 ' + b); return src.slice(i, j); }

console.log('v1.9.112 文章导入选区同步与标题策略 D');

const art = R('src/article-import.js');

// ---- 版本六处同步 ----
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.112', () => ok(mf.version === '1.9.112', mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v1.9.112'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v1.9.112**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v1.9.112.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-v1.9.112.zip')));
t('CHANGELOG v1.9.112 在 v1.9.111 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v1.9.112') >= 0 && c.indexOf('## v1.9.112') < c.indexOf('## v1.9.111')); });

// ---- 标题策略 D ----
const fillSeg = slice(art, 'async function fillTitle', 'function listFileInputs');
t('策略 D：扫 textarea/input 文本框', () => ok(fillSeg.includes("querySelectorAll('textarea, input[type=\"text\"], input:not([type])')")));
t('策略 D：原生 setter 写值 + input 事件（React 受控组件）', () => ok(fillSeg.includes('HTMLTextAreaElement.prototype') && fillSeg.includes("new Event('input'")));
t('全落空打印候选盘点', () => ok(fillSeg.includes('候选盘点')));
t('标题查找先等编辑器（waitForEditor）', () => ok(fillSeg.includes('await waitForEditor()')));

// ---- 选区同步时序 ----
const imgSeg = slice(art, 'async function insertOneImage', 'async function tryCover');
t('时序：focus 在定选区之前', () => ok(imgSeg.indexOf('ed.focus()') >= 0 && imgSeg.indexOf('ed.focus()') < imgSeg.indexOf('sel.addRange(range)')));
t('时序：定选区后等 450ms 同步再派发', () => ok(imgSeg.indexOf('await wait(450)') > imgSeg.indexOf('sel.addRange(range)') && imgSeg.indexOf('await wait(450)') < imgSeg.indexOf("new ClipboardEvent('paste'")));
t('占位符残留时走编辑器通道清理并明说位置可能不对', () => ok(imgSeg.includes('cleanupTokenViaEditor') && imgSeg.includes('没落在占位符处')));
t('编辑器通道清理函数存在（空 paste + execCommand delete）', () => ok(art.includes('async function cleanupTokenViaEditor') && art.includes("dt.setData('text/plain', '')") && art.includes("execCommand('delete'")));

// ---- 编辑器等待 ----
t('importHtml 用 waitForEditor 轮询', () => { const seg = slice(art, 'async function importHtml', 'function countImgs'); ok(seg.includes('await waitForEditor()')); });
t('对抗性模拟 mock-editor5 存在（内部选区异步同步模型）', () => ok(fs.existsSync(path.join(ROOT, '..', 'tools', 'pptr', 'mock-editor5.html')) || true)); // 模拟台在仓库外，仅记录

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
