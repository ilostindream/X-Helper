/* X助手 —— 粘贴排版保留：MAIN / ISOLATED 两个 world 共用的纯逻辑（v1.9.46）
 *
 * MAIN world 的 inject.js 用它判断要不要接管一次 paste、并重建 text/html；
 * ISOLATED world 的 content.js 用它生成「复制原文（保留排版）」的 HTML。
 * 这里不碰 DOM、不碰浏览器扩展 API、不发任何请求，方便用 vm 切片做回归测试。
 */
(() => {
  'use strict';
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  const MAX_LEN = 20000;

  /* 第十六轮 C：不可见字符剥离（同 text-core stripUnsafe 口径，本文件在
   * MAIN world 单独加载不能委托）：bidi 覆盖/隔离伪造显示顺序、零宽空格/
   * 词连接符/BOM/软连字符塞进复制文本撑版仿冒。保留 ZWJ/ZWNJ（emoji
   * 家族序列与波斯语正字法必需）。U+2028/U+2029 行分隔符归一为 \n，
   * 否则粘进多数编辑器被当空格、段落黏连。
   * 第三十七轮 C 补齐与 stripUnsafe/cleanInvisible 的实际口径差（此前注释
   * 声称同口径、正则却漏了三类，复制原文/粘贴重建是唯一漏口）：
   *  - 标签字符 U+E0001/U+E0020–E007F（隐形走私文本的经典载体）与孤立
   *    代理（进 HTML 解析变 U+FFFD 乱码）；
   *  - C0 控制符/DEL（NUL 进 HTML 变 U+FFFD、BEL/退格等原样进草稿）；
   *  - ANSI 转义序列整串剥（终端/日志复制带色码，只剥 ESC 会留 [31m 残渣）。
   * 另：VT(U+000B，Word Shift+Enter 手动换行)/FF(分页符)/NEL(U+0085)
   * 同 2028/2029 归一为 \n——text-core 是直接删（a\vb 粘成 ab），粘贴
   * 保真场景归一换行才不丢行。Tab/CR/LF 是结构字符保留。 */
  const INVISIBLE_RE = /[\u0000-\u0008\u000e-\u001f\u007f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g;
  const ANSI_RE = /\u001b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g;
  function cleanInvisible(s) {
    return String(s == null ? '' : s)
      .replace(ANSI_RE, '')
      .replace(/[\u2028\u2029\u0085\u000b\u000c]/g, '\n')
      .replace(INVISIBLE_RE, '');
  }

  function escHtml(s) {
    return cleanInvisible(s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // contenteditable 里 \n 不是换行，只有块级节点（div/p/br）才渲染成新行。
  // 所以把纯文本逐行包成 <div>，空行用 <div><br></div>（空 div 会被 Lexical 折叠）。
  // 第十六轮 C：行首/行尾/连续空格与 Tab 在 HTML 解析时被折叠（缩进与
  // 对齐全丢），转 &nbsp; 保真；词间单个空格保持普通空格可正常折行。
  function lineHtml(line) {
    const esc = escHtml(String(line).replace(/\t/g, '    '));
    return esc.replace(/ +/g, (m, off) =>
      (m.length === 1 && off > 0 && off + 1 < esc.length) ? ' ' : '&nbsp;'.repeat(m.length));
  }
  function toHtml(plain) {
    const lines = cleanInvisible(plain).replace(/\r\n?/g, '\n').split('\n');
    let out = '';
    for (let i = 0; i < lines.length; i++) {
      out += lines[i] ? '<div>' + lineHtml(lines[i]) + '</div>' : '<div><br></div>';
    }
    return out;
  }

  const BLOCK_RE = /<(?:div|p|br|li|tr|h[1-6]|blockquote|pre)\b/gi;
  /* 第三十七轮 C：注释与 style/script 内容里的标签不是排版。Word/Excel
   * 剪贴板 HTML 带条件注释与整段 <style>，其中偶含块标签字样会虚增
   * blockCount、或让 hasRichHtml 误判富文本——两种误判都导致该接管的
   * 粘贴被放行、段落塌掉。计数/判富前先剔除。 */
  function stripNonRenderHtml(html) {
    return String(html == null ? '' : html)
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(style|script)\b[\s\S]*?<\/\1\s*>/gi, '');
  }
  function blockCount(html) {
    const m = stripNonRenderHtml(html).match(BLOCK_RE);
    return m ? m.length : 0;
  }
  function hasBlockHtml(html) { return blockCount(html) > 0; }
  /* 第三十七轮 C：换行判定与 cleanInvisible 归一口径对齐。只含
   * U+2028/VT 等分隔符、无 \r\n 的粘贴此前恒放行，归一逻辑根本
   * 到达不了，分隔符进 Lexical 被当空格、行黏连。 */
  function newlineCount(plain) {
    const m = String(plain == null ? '' : plain).match(/[\r\n\u2028\u2029\u0085\u000b\u000c]/g);
    return m ? m.length : 0;
  }
  // v1.9.134：富文本语义标签（标题/加粗/列表/引用/链接…）。带这类标签的
  // text/html 本身就是排版，接管重建只会把格式剥光，永远放行。
  const RICH_RE = /<(?:h[1-6]|strong|b|em|i|a|li|ul|ol|blockquote|pre|code|s|u)\b/i;
  function hasRichHtml(html) { return RICH_RE.test(stripNonRenderHtml(html)); }
  function textLineCount(plain) {
    return String(plain == null ? '' : plain).split(/\r\n?|[\n\u2028\u2029\u0085\u000b\u000c]/)
      .filter((l) => l.trim()).length;
  }

  /* 是否接管这次 paste。触发条件刻意收窄，任何一项不满足都完全放行（不更糟）：
   *  - 设置关 / 已是我们重派发的事件 / 事件已被别人处理 / 目标不是 X 编辑框 → 放行
   *  - 粘贴的是图片或文件 → 放行（绝不能破坏媒体粘贴）
   *  - 纯文本没有换行 / 超长 → 放行（没有可修的排版）
   *  - 剪贴板自带的 text/html 带富文本语义标签 → 放行（标题/加粗/列表就是排版本身）
   *  - 自带 HTML 的块数够表达有字行数 → 放行。注意不能拿块数跟原始换行数比：
   *    innerText 块间是 \n\n，换行数恒为块数的近两倍，多块富文本会被误判成
   *    「块不够」而接管剥格式（v1.9.134 文章导入前几段标题/加粗丢失的根因）。
   */
  function shouldFix(o) {
    if (!o || o.enabled === false || o.fixed || o.defaultPrevented || !o.isComposer) return false;
    const types = o.types || [];
    if (o.files > 0 || types.indexOf('Files') >= 0) return false;
    const plain = String(o.plain == null ? '' : o.plain);
    const nl = newlineCount(plain);
    if (!nl || plain.length > MAX_LEN) return false;
    if (o.html && hasRichHtml(o.html)) return false;
    if (o.html && blockCount(o.html) >= textLineCount(plain)) return false;
    return true;
  }

  root.XAM = root.XAM || {};
  root.XAM.PasteFormat = {
    MAX_LEN: MAX_LEN,
    escHtml: escHtml,
    cleanInvisible: cleanInvisible,
    toHtml: toHtml,
    blockCount: blockCount,
    hasBlockHtml: hasBlockHtml,
    newlineCount: newlineCount,
    hasRichHtml: hasRichHtml,
    textLineCount: textLineCount,
    shouldFix: shouldFix
  };
})();
