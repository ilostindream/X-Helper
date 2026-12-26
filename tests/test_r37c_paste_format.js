/* 第三十七轮 C：粘贴排版（paste-format）换角度深挖守卫。
 * 实证问题（探针复现后修复）：
 *  1. cleanInvisible 注释声称同 text-core stripUnsafe 口径，正则却漏
 *     标签字符 U+E0001/E0020–E007F、孤立代理、C0 控制符/DEL——复制
 *     原文与粘贴重建是隐形走私/乱码的唯一漏口；ANSI 转义只剥 ESC
 *     会留 [31m 残渣（终端/日志复制）。
 *  2. 只含 U+2028/VT(Word 手动换行)/FF/NEL、无 \r\n 的粘贴，shouldFix
 *     恒放行，归一换行逻辑到达不了，行黏连。
 *  3. HTML 注释/style/script 内容里的块标签虚增 blockCount、误判
 *     富文本（Word 条件注释），该接管的粘贴被放行塌段落。
 *  4. content.js 复制原文 PF 未加载时先解引用抛错，!PF 守卫到不了。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0;
const ok = (c, m) => { n++; assert.ok(c, m); };
const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

const pfCtx = { console };
vm.createContext(pfCtx);
vm.runInContext(read('src/paste-format.js'), pfCtx);
const PF = pfCtx.XAM.PasteFormat;
const base = { enabled: true, isComposer: true, types: ['text/plain', 'text/html'], files: 0 };

/* ---- 1. 不可见字符口径补齐 ---- */
eq(PF.cleanInvisible('a\u{E0041}b'), 'ab', '标签字符 U+E0041 剥离');
eq(PF.cleanInvisible('a\u{E0001}b'), 'ab', '语言标签 U+E0001 剥离');
eq(PF.cleanInvisible('x\u{E0068}\u{E0069}y'), 'xy', '标签字符走私串整串剥离');
eq(PF.cleanInvisible('a\ud800b'), 'ab', '孤立高代理剥离');
eq(PF.cleanInvisible('a\udc00b'), 'ab', '孤立低代理剥离');
eq(PF.cleanInvisible('a😀b'), 'a😀b', '正常代理对（emoji）不误剥');
eq(PF.cleanInvisible('a\x00b\x07c\x08d\x7fe'), 'abcde', 'C0 控制符/DEL 剥离');
eq(PF.cleanInvisible('a\tb'), 'a\tb', 'Tab 是结构字符保留（lineHtml 转空格保真）');
eq(PF.cleanInvisible('\x1b[31mred\x1b[0m plain'), 'red plain', 'ANSI CSI 色码整串剥、不留 [31m 残渣');
eq(PF.cleanInvisible('\x1b]8;;https://x\x07link\x1b]8;;\x07'), 'link', 'ANSI OSC 超链接序列整串剥');
eq(PF.cleanInvisible('code [31m here'), 'code [31m here', '无 ESC 的字面 [31m 文本不误剥');
ok(PF.cleanInvisible('👨‍👩‍👧').includes('\u200d'), 'ZWJ 仍保留');
eq(PF.toHtml('x\u{E0068}\ny'), '<div>x</div><div>y</div>', 'toHtml 不带标签字符');

/* 与 text-core stripUnsafe 同串对照：两口径对同一毒化串结果一致 */
global.window = global;
delete global.XAM;
require(path.join(root, 'src/text-core.js'));
const T = global.XAM.Text;
const poison = 'a\u200bb\u{E0041}c\ud800d\u202ee';
eq(PF.cleanInvisible(poison), T.stripUnsafe(poison), 'paste-format 与 text-core stripUnsafe 同口径');

/* ---- 2. 非 \r\n 行分隔符 ---- */
eq(PF.cleanInvisible('a\vb\fc\u0085d'), 'a\nb\nc\nd', 'VT/FF/NEL 归一换行（不删、不黏词）');
eq(PF.toHtml('a\vb'), '<div>a</div><div>b</div>', 'Word 手动换行 VT 重建成两行');
eq(PF.shouldFix(Object.assign({}, base, { plain: 'a\u2028b', html: '' })), true, '仅 U+2028 分隔也接管');
eq(PF.shouldFix(Object.assign({}, base, { plain: 'a\vb', html: '' })), true, '仅 VT 分隔也接管');
eq(PF.shouldFix(Object.assign({}, base, { plain: 'a\u2028b', html: '<div>a</div><div>b</div>' })), false, 'U+2028 且自带 HTML 块数足够仍放行');
eq(PF.shouldFix(Object.assign({}, base, { plain: 'a\u2028b\u2028c', html: '<div>a</div>' })), true, 'textLineCount 按 U+2028 计行、自带 HTML 不足接管');
eq(PF.shouldFix(Object.assign({}, base, { plain: '只有一行', html: '' })), false, '单行仍放行（不扩大接管面）');
eq(PF.newlineCount('a\u2028b\vc'), 2, 'newlineCount 计非 \\r\\n 分隔符');

/* ---- 3. 注释/style/script 不计排版 ---- */
eq(PF.blockCount('<!-- <div><div><div> --><span>a</span>'), 0, '注释内块标签不计数');
eq(PF.blockCount('<!--[if gte mso 9]><xml><div></div></xml><![endif]--><p class=MsoNormal>x</p>'), 1, 'Word 条件注释不虚增、真实 p 照计');
eq(PF.blockCount('<div>a</div><div>b</div>'), 2, '正常块计数不变');
eq(PF.hasRichHtml('<style>.a{content:"<b>"}</style><span>x</span>'), false, 'style 内容不误判富文本');
eq(PF.hasRichHtml('<script>var s="<strong>";</script><span>x</span>'), false, 'script 内容不误判富文本');
eq(PF.hasRichHtml('<p><strong>x</strong></p>'), true, '真实富文本仍判富（放行口径不变）');
eq(PF.shouldFix(Object.assign({}, base, { plain: 'a\nb\nc', html: '<!-- <div><div><div> --><span>a b c</span>' })), true, '注释虚增不再挡接管');

/* ---- 4. content.js PF 守卫顺序 ---- */
const content = read('src/content.js');
ok(content.includes('(PF && PF.cleanInvisible)'), '复制原文 PF 先判空再解引用');
ok(!content.includes('const text = PF.cleanInvisible ?'), '旧的先解引用写法已除');

console.log('test_r37c_paste_format: ' + n + ' 项通过');
