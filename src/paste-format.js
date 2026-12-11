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

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // contenteditable 里 \n 不是换行，只有块级节点（div/p/br）才渲染成新行。
  // 所以把纯文本逐行包成 <div>，空行用 <div><br></div>（空 div 会被 Lexical 折叠）。
  function toHtml(plain) {
    const lines = String(plain == null ? '' : plain).replace(/\r\n?/g, '\n').split('\n');
    let out = '';
    for (let i = 0; i < lines.length; i++) {
      out += lines[i] ? '<div>' + escHtml(lines[i]) + '</div>' : '<div><br></div>';
    }
    return out;
  }

  const BLOCK_RE = /<(?:div|p|br|li|tr|h[1-6]|blockquote|pre)\b/gi;
  function blockCount(html) {
    const m = String(html == null ? '' : html).match(BLOCK_RE);
    return m ? m.length : 0;
  }
  function hasBlockHtml(html) { return blockCount(html) > 0; }
  function newlineCount(plain) {
    const m = String(plain == null ? '' : plain).match(/[\r\n]/g);
    return m ? m.length : 0;
  }
  // v1.9.134：富文本语义标签（标题/加粗/列表/引用/链接…）。带这类标签的
  // text/html 本身就是排版，接管重建只会把格式剥光，永远放行。
  const RICH_RE = /<(?:h[1-6]|strong|b|em|i|a|li|ul|ol|blockquote|pre|code|s|u)\b/i;
  function hasRichHtml(html) { return RICH_RE.test(String(html == null ? '' : html)); }
  function textLineCount(plain) {
    return String(plain == null ? '' : plain).split(/\r\n?|\n/)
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
    toHtml: toHtml,
    blockCount: blockCount,
    hasBlockHtml: hasBlockHtml,
    newlineCount: newlineCount,
    hasRichHtml: hasRichHtml,
    textLineCount: textLineCount,
    shouldFix: shouldFix
  };
})();
