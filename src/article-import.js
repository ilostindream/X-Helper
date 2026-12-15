/* X助手 —— 文章导入（v1.9.108）：把 Markdown 长文直接注入 X 文章（Articles）编辑器。
 *
 * 为什么不用剪贴板：部分浏览器（Edge 实测）的剪贴板层会把富文本压成纯文本，
 * 「网页一键复制 → 编辑器粘贴」标题 / 加粗 / 列表全丢。本模块绕过系统剪贴板：
 * 正文用合成 paste 事件（DataTransfer 带 text/html）直接喂给编辑器；
 * 图片逐张下载后以「带文件的 paste / drop 事件」走编辑器自己的上传通道。
 *
 * 结构与 paste-format.js / post-export.js 同构：
 *  · 纯逻辑（Markdown → HTML、图片提取）包在 ART-IMPORT-PURE 标记内，无 DOM 依赖，
 *    供 tests 用 vm 切片回归（tests/test_v1_9_108_article_import.js）；
 *  · DOM 驱动只在文章编辑页（/compose/articles、/articles/*）激活，其余页面零打扰；
 *  · 设置读 XAM.settings：artEnabled（总开关）/ artUrl（默认文章地址）/
 *    artImages（自动插图）/ artCover（尝试自动封面）；标题自动回填编辑器标题框。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const root = typeof window !== 'undefined' ? window : globalThis;
  if (root.XAM && root.XAM.ArticleImport) return;

  /* ART-IMPORT-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<s>$1</s>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
    return s;
  }
  // Markdown 子集 → 干净语义 HTML：一级标题视为文章标题（编辑器有独立标题框）跳过；
  // ## → h2、### 及更深 → h3（X 编辑器只有两级标题）；表格压平成段落（粘贴必坏，不如降级）。
  function mdToHtml(md) {
    const lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    let skippedTitle = false;
    const isBlank = (l) => /^\s*$/.test(l);
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }
      if (/^```/.test(line)) {
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre>' + esc(buf.join('\n')) + '</pre>');
        continue;
      }
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const level = h[1].length;
        if (level === 1 && !skippedTitle) { skippedTitle = true; i++; continue; }
        const tag = level <= 2 ? 'h2' : 'h3';
        out.push('<' + tag + '>' + inline(h[2]) + '</' + tag + '>');
        i++;
        continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(line)) {
        const q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          q.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        out.push('<blockquote>' + q.map((p) => '<p>' + inline(p) + '</p>').join('') + '</blockquote>');
        continue;
      }
      if (/^\s*\|/.test(line)) {
        const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) {
          const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
          if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells.join(' ｜ '));
          i++;
        }
        rows.forEach((r) => { out.push('<p>' + inline(r) + '</p>'); });
        continue;
      }
      if (/^\s*([-*+]|\d+[.、)])\s+/.test(line)) {
        const ordered = /^\s*\d+[.、)]/.test(line);
        const itemRe = ordered ? /^\s*(\d+)[.、)]\s+/ : /^\s*[-*+]\s+/;
        const items = [];
        let prevNum = 0;
        // v1.9.134：松散列表（条目间空行）合并成一个列表，编号才不会每条重启为 1；
        // 条目紧跟的续行（源稿折行）并入该条目，加粗标记跨折行也不丢。
        while (i < lines.length) {
          const m = lines[i].match(itemRe);
          if (m) {
            const num = ordered ? parseInt(m[1], 10) : 0;
            if (ordered && items.length && num === 1 && prevNum > 1) break; // 编号重启 = 新列表
            prevNum = num;
            items.push(lines[i].replace(itemRe, ''));
            i++;
            continue;
          }
          if (isBlank(lines[i])) {
            // 空行后还是同类条目（且编号不重启）才算同一松散列表
            let j = i;
            while (j < lines.length && isBlank(lines[j])) j++;
            const nm = j < lines.length ? lines[j].match(itemRe) : null;
            if (nm && !(ordered && parseInt(nm[1], 10) === 1 && prevNum > 1)) { i = j; continue; }
            break;
          }
          if (/^(#{1,6})\s/.test(lines[i]) || /^\s*>/.test(lines[i]) || /^```/.test(lines[i]) ||
              /^\s*\|/.test(lines[i]) || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(lines[i]) ||
              /^\s*([-*+]|\d+[.、)])\s+/.test(lines[i])) break;
          items[items.length - 1] += lines[i].trim();
          i++;
        }
        const tag2 = ordered ? 'ol' : 'ul';
        out.push('<' + tag2 + '>' + items.map((it) => '<li>' + inline(it) + '</li>').join('') + '</' + tag2 + '>');
        continue;
      }
      const para = [line];
      i++;
      while (i < lines.length && !isBlank(lines[i]) &&
             !/^(#{1,6})\s/.test(lines[i]) && !/^\s*>/.test(lines[i]) &&
             !/^\s*([-*+]|\d+[.、)])\s+/.test(lines[i]) && !/^```/.test(lines[i]) &&
             !/^\s*(-{3,}|\*{3,})\s*$/.test(lines[i])) {
        para.push(lines[i]);
        i++;
      }
      out.push('<p>' + inline(para.join('')) + '</p>');
    }
    return out.join('\n');
  }
  // 图片先抽成占位符：正文注入后按 token 逐张定位插入，图片本体不进 HTML 载荷
  // （base64 内嵌会让载荷膨胀到 MB 级，编辑器转换失败直接降级纯文本）。
  function extractImages(md) {
    const images = [];
    const replaced = String(md == null ? '' : md).replace(/!\[([^\]]*)\]\((https?:[^)\s]+)\)/g, (m, alt, url) => {
      const token = '[[XAMIMG' + images.length + ']]';
      images.push({ alt: alt || '', url: url, token: token, cover: /^\s*封面/.test(alt || '') });
      return '\n\n' + token + '\n\n';
    });
    return { md: replaced, images: images };
  }
  // 取出第一个一级标题作为文章标题（要回填编辑器的独立标题框），其余正文原样返回
  function extractTitle(md) {
    const src = String(md == null ? '' : md);
    const m = src.match(/^#\s+(.+)$/m);
    if (!m) return { title: '', md: src };
    return { title: m[1].trim(), md: src.replace(m[0], '') };
  }
  // v1.9.113：把正文 HTML 按图片占位符段落切成片段序列——文字段与图片段交替。
  // 导入时逐段在编辑器活光标处 paste，图片天然落在它在原文中的位置，
  // 不再依赖事后定位选区（真机三轮证明那条路不可靠）。
  function splitSegments(html) {
    const parts = [];
    const re = /<p>\[\[XAMIMG(\d+)\]\]<\/p>/g;
    let last = 0, m;
    while ((m = re.exec(html)) !== null) {
      if (m.index > last) parts.push({ type: 'html', html: html.slice(last, m.index) });
      parts.push({ type: 'img', index: parseInt(m[1], 10) });
      last = m.index + m[0].length;
    }
    if (last < html.length) parts.push({ type: 'html', html: html.slice(last) });
    return parts;
  }
  /* ART-IMPORT-PURE-END */

  const api = {
    mdToHtml: mdToHtml,
    extractImages: extractImages,
    extractTitle: extractTitle,
    splitSegments: splitSegments,
    importMarkdown: null,   // 浏览器环境下由驱动赋值
    _pure: { esc: esc, inline: inline }
  };
  root.XAM = root.XAM || {};
  root.XAM.ArticleImport = api;

  /* ---------------- 以下为浏览器驱动（Node / vm 环境自动跳过） ---------------- */
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // v1.9.129 注册许可门控：文章导入为 Pro。未激活时按钮带锁标，点导入给出解锁引导，不静默失效。
  const licPro = () => !!(window.XAM && window.XAM.License && window.XAM.License.isPro());
  const DEF = { artEnabled: true, artUrl: 'https://xarticle.pages.dev/1/article.md', artImages: true, artCover: true };
  let cfg = { artEnabled: DEF.artEnabled, artUrl: DEF.artUrl, artImages: DEF.artImages, artCover: DEF.artCover };
  function applySettings(s) {
    if (!s) return;
    cfg = {
      artEnabled: s.artEnabled !== false,
      artUrl: String(s.artUrl || DEF.artUrl),
      artImages: s.artImages !== false,
      artCover: s.artCover !== false
    };
    tick();
  }
  try {
    if (root.XAM.settings) {
      root.XAM.settings.getSettings(applySettings);
      root.XAM.settings.onSettings(applySettings);
    }
  } catch (e) {}

  function wait(ms) { return new Promise((res) => setTimeout(res, ms)); }
  // v1.9.134：导入的合成 paste/beforeinput 打上与粘贴排版重派发相同的标记，
  // inject.js 的 paste 接管见标记即放行，绝不把富文本段重建成纯文本 div
  // （前几段标题字号/加粗丢失、短段却正常的根因）。
  function markOwnPaste(ev) {
    try { Object.defineProperty(ev, '__xamPasteFixed', { value: true }); }
    catch (e) { try { ev.__xamPasteFixed = true; } catch (e2) {} }
    return ev;
  }
  function htmlToText(html) {
    const d = document.createElement('div');
    d.innerHTML = html;
    return d.innerText;
  }

  /* ---------------- 编辑器定位 ---------------- */
  let lastFocusedEditor = null;
  document.addEventListener('focusin', (e) => {
    const ed = e.target && e.target.closest ? e.target.closest('[contenteditable="true"]') : null;
    if (ed) lastFocusedEditor = ed;
  }, true);

  function findEditor() {
    const eds = Array.prototype.slice.call(document.querySelectorAll('[contenteditable="true"]'))
      .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
    if (!eds.length) return null;
    if (lastFocusedEditor && document.contains(lastFocusedEditor) && lastFocusedEditor.clientHeight > 120) {
      return lastFocusedEditor;
    }
    eds.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
    return eds[0];
  }
  function caretToEnd(ed) {
    ed.focus();
    const sel = window.getSelection();
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }

  // v1.9.112：编辑器挂载有延迟（真机首跑就撞上「没找到编辑器」），给 5 秒轮询
  async function waitForEditor(tries) {
    for (let i = 0; i < (tries || 10); i++) {
      const ed = findEditor();
      if (ed) return ed;
      await wait(500);
    }
    return null;
  }

  /* ---------------- 分段注入（v1.9.113） ----------------
   * 为什么分段：编辑器按它自己的内部选区插图，脚本事后设的 DOM 选区它不认
   * （v1.9.109–112 真机三轮：图落文末、顶替封面、占位符删不掉）。但每次 paste 之后
   * 光标必然停在刚插入内容的末尾——于是把正文按图片位置切段、逐段在活光标处
   * paste：文字段先落，光标正好停在图片该在的位置，图片段紧接着 paste 进去，
   * 位置由构造保证，不需要任何选区定位。 */
  async function pasteHtmlInto(ed, html, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const text = htmlToText(html);
    const before = (ed.innerText || '').length;
    try {
      const dt = new DataTransfer();
      dt.setData('text/html', html);
      dt.setData('text/plain', text);
      ed.dispatchEvent(markOwnPaste(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true })));
      await wait(500);
      if ((ed.innerText || '').length > before + 30) return true;
    } catch (e) { log(t('paste 段异常：') + e.message); }
    try {
      const dt2 = new DataTransfer();
      dt2.setData('text/html', html);
      dt2.setData('text/plain', text);
      ed.dispatchEvent(markOwnPaste(new InputEvent('beforeinput', { inputType: 'insertFromPaste', dataTransfer: dt2, bubbles: true, cancelable: true, composed: true })));
      await wait(500);
      if ((ed.innerText || '').length > before + 30) return true;
    } catch (e) { log(t('beforeinput 段异常：') + e.message); }
    try {
      document.execCommand('insertHTML', false, html);
      await wait(500);
      if ((ed.innerText || '').length > before + 30) return true;
    } catch (e) { log(t('insertHTML 段异常：') + e.message); }
    return false;
  }

  async function pasteImageAtCaret(ed, file) {
    const before = countImgs(ed);
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      ed.dispatchEvent(markOwnPaste(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true })));
    } catch (e) { return false; }
    for (let k = 0; k < 16; k++) {
      await wait(500);
      if (countImgs(ed) > before) return true;
    }
    return false;
  }

  /* v1.9.114：图片 paste 成功 ≠ 编辑器处理完毕。图片节点是异步建的（上传/转码），
   * 处理期间编辑器的内部光标会回滚到图片前一个块里——v1.9.113 真机实锤：第二张图
   * 前一段以二级标题结尾，下一段文字被粘进那个标题节点，整段变大加黑，图片节点
   * 也被后续粘贴挤掉（日志却显示每张图都「插入成功」）。第一张图幸存只是因为它
   * 前一段的回滚点和时序恰好没撞上。
   * 对策：①等图片计数连续两次采样稳定才算真落定；②落定后用编辑器自己的
   * insertParagraph 在图片后新建一个空白正文段——由编辑器亲手把内部光标放进
   * 新段落，而不是脚本去猜选区；③回读光标所在块的标签，是普通段落才粘下一段，
   * 是标题/引用/列表就重试新建段，两次都不行宁可停下报错也不硬粘污染全文。 */
  function selectionBlock(ed) {
    // v1.9.124：取「最近的块级祖先」，不再一路爬到编辑器根的直接子元素。
    // v1.9.121 真机诊断实锤：X 编辑器根下面是一个包住全文的大 <div>（含媒体、
    // 文本从文章第一段开始），旧爬法永远返回那个大 div → 校验永远失败、整篇停摆。
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode) return null;
    let n = sel.anchorNode;
    if (n.nodeType === 3) n = n.parentElement;
    while (n && n !== ed) {
      if (/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE|PRE|FIGURE)$/.test(n.tagName || '')) return n;
      n = n.parentElement;
    }
    return null;
  }
  async function waitImgSettle(ed, minCount) {
    let last = -1, stable = 0;
    for (let k = 0; k < 20; k++) {
      await wait(500);
      const c = countImgs(ed);
      if (c >= minCount && c === last) { stable++; if (stable >= 1) return true; }
      else stable = 0;
      last = c;
    }
    return countImgs(ed) >= minCount;
  }
  /* v1.9.120：普通段落的判定放宽。真机实锤（11 图版文章）：图片块之后编辑器新开的
   * 段落是 <div> 不是 <p>，v1.9.114 的 /^P$/ 白名单把正常段落误判成失败、整篇停摆。
   * 真正要防的只有标题/引用/列表（粘进去会变大加黑）和媒体块本身（含 img 的 div、
   * 不可编辑块）——其余 P / 纯文本 DIV 都算普通段落。 */
  function isPlainTextBlock(blk) {
    if (!blk) return false;
    if (blk.tagName === 'P') return true;
    if (blk.tagName !== 'DIV') return false;
    if (blk.isContentEditable === false) return false;
    if (blk.querySelector('img,video,figure,iframe')) return false;
    return true;
  }
  function caretAfterNode(ed, node) {
    try {
      // v1.9.121：先 focus 再设选区。v1.9.120 是反的——focus 会把刚设好的选区重置，
      // 脱困等于没做（v1.9.112 就学过这个教训，120 写代码时又踩了）。
      ed.focus();
      const sel = window.getSelection();
      const r = document.createRange();
      r.setStartAfter(node);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch (e) {}
  }
  function blockDiag(blk) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!blk) return t('无选区');
    const txt = (blk.textContent || '').replace(/\s+/g, ' ').slice(0, 18);
    return '<' + blk.tagName.toLowerCase() + '>' +
      (blk.isContentEditable === false ? t('[不可编辑]') : '') +
      (blk.querySelector && blk.querySelector('img,video,figure,iframe') ? t('[含媒体]') : '') +
      (txt ? t(' 文本「') + txt + '」' : t('[空]'));
  }
  function blockIsEmpty(blk) {
    // 零宽字符 / NBSP 不算有内容（编辑器爱在空段落里塞 ​ 占位）
    return !((blk.textContent || '').replace(/[​﻿\s]/g, ''));
  }
  async function fireInsertParagraph(ed) {
    // 同时往编辑器根和当前焦点元素派发：Lexical 的监听挂在根上，但焦点元素
    // 可能是内层可编辑区，两个都喂到才稳。
    const targets = [ed];
    const ae = document.activeElement;
    if (ae && ae !== ed && ed.contains(ae)) targets.push(ae);
    for (const t of targets) {
      try { t.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertParagraph', bubbles: true, cancelable: true, composed: true })); } catch (e) {}
    }
    await wait(500);
    try { document.execCommand('insertParagraph', false, null); } catch (e) {}
    await wait(500);
  }
  /* ---------------- v1.9.125：点击钉光标 ----------------
   * v1.9.124 真机结果「完全错乱」：图片上传完成时编辑器会把光标拽回图片处，
   * 后续段落粘到错误位置。脚本设的 DOM 选区编辑器不认账，但用户真实点击它认——
   * 所以图片落定后：等上传收尾 → 在图片后第一个块上派发真实鼠标事件序列把
   * 光标钉过去 → 校验选区块确实在图片之后才粘下一段；钉不住就停，宁停勿乱。 */
  function nearestBlockOf(node, ed) {
    let n = node;
    if (n && n.nodeType === 3) n = n.parentElement;
    while (n && n !== ed) {
      if (/^(P|DIV|H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE|PRE|FIGURE)$/.test(n.tagName || '')) return n;
      n = n.parentElement;
    }
    return null;
  }
  function lastMediaBlock(ed) {
    const imgs = ed.querySelectorAll('img,video');
    if (!imgs.length) return null;
    return nearestBlockOf(imgs[imgs.length - 1], ed);
  }
  function blockAfter(ed, blk) {
    if (!blk) return null;
    const all = ed.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,blockquote,pre,figure');
    let seen = false;
    for (const el of all) {
      if (el === blk) { seen = true; continue; }
      if (!seen) continue;
      if (blk.contains(el)) continue;
      return el;
    }
    return null;
  }
  async function waitUploadDone(ed, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const imgs = ed.querySelectorAll('img');
      const last = imgs[imgs.length - 1];
      const busy = ed.querySelector('[role="progressbar"], [data-testid*="progress" i]');
      if (last && !String(last.getAttribute('src') || '').startsWith('blob:') && !busy) return true;
      await wait(500);
    }
    log(t('⚠ 等图片上传收尾超时（20 秒），继续尝试钉光标'));
    return false;
  }
  function clickInto(el) {
    const r = el.getBoundingClientRect();
    const x = Math.max(1, Math.min(innerWidth - 2, r.left + 6));
    const y = Math.max(1, Math.min(innerHeight - 2, r.top + Math.max(2, Math.min(10, r.height / 2))));
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
  }
  async function pinCaretAfterImage(ed, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    for (let attempt = 1; attempt <= 3; attempt++) {
      const mediaBlk = lastMediaBlock(ed);
      if (!mediaBlk) return true;
      let target = blockAfter(ed, mediaBlk);
      if (!target) { await fireInsertParagraph(ed); target = blockAfter(ed, mediaBlk); }
      if (!target) { log(t('⚠ 钉光标第 ') + attempt + t(' 次：图片后找不到可点的块')); continue; }
      clickInto(target);
      await wait(400);
      const selBlk = selectionBlock(ed);
      const pos = selBlk ? (mediaBlk.compareDocumentPosition(selBlk) & Node.DOCUMENT_POSITION_FOLLOWING) : 0;
      if (selBlk && (pos || mediaBlk.contains(selBlk) === false && selBlk === target)) {
        log(t('钉光标成功：光标块 = ') + blockDiag(selBlk));
        return true;
      }
      log(t('⚠ 钉光标第 ') + attempt + t(' 次未生效：光标块 = ') + blockDiag(selBlk));
    }
    return false;
  }

  /* v1.9.124：上下文处理降为「只排雷、不停摆」。三轮真机证明：图片之后光标所在
   * 的块形态多变（P / 空 DIV / 包全文的大 DIV），逐一白名单校验只会误杀；真正会
   * 把整段粘成大字加黑的只有标题 / 引用 / 列表这三种块。所以：最近块是这三种时
   * 才尝试开段脱困（两次），其余情况一律信任编辑器活光标直接粘——用户手动在
   * 编辑器里任意位置粘贴长文都是这么工作的。脱困失败也继续粘，只在日志里标红
   * 提醒，绝不再因校验停掉整篇文章。 */
  async function ensureParagraphContext(ed, log, label) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    let blk = selectionBlock(ed);
    log(label + t('：当前光标块 = ') + blockDiag(blk));
    if (!blk || !/^(H1|H2|H3|H4|H5|H6|BLOCKQUOTE|LI|PRE)$/.test(blk.tagName || '')) return true;
    for (let attempt = 1; attempt <= 2; attempt++) {
      await fireInsertParagraph(ed);
      blk = selectionBlock(ed);
      if (!blk || !/^(H1|H2|H3|H4|H5|H6|BLOCKQUOTE|LI|PRE)$/.test(blk.tagName || '')) {
        log(label + t('：已开段脱困，光标块 = ') + blockDiag(blk));
        return true;
      }
      log('⚠ ' + label + t('：第 ') + attempt + t(' 次开段后仍在 ') + blockDiag(blk));
    }
    log('⚠ ' + label + t('：光标仍在标题类块里，已按活光标继续粘贴这一段；若这段格式异常请把日志发我'));
    return true;
  }

  async function importSegments(parts, images, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const ed = await waitForEditor();
    if (!ed) { log(t('✗ 没找到文章编辑器。请先点一下正文区域再导入。')); return false; }
    log(t('注入前正文长度：') + (ed.innerText || '').length);
    caretToEnd(ed);
    let coverImg = null;
    let bodyOk = false;
    let seenImg = false;
    for (const part of parts) {
      if (part.type === 'html') {
        const segText = htmlToText(part.html);
        if (!segText.trim()) continue;
        // v1.9.125：图片之后的文字段，粘之前先把光标钉回图片后方（点击式），
        // 粘之后还要验「存活」——v1.9.124 真机里段落粘进了图片节点的临时容器，
        // 长度当时涨了、随后被编辑器重渲染吞掉，开局三张图连排、文字丢了好几段。
        if (seenImg) {
          const pinned = await pinCaretAfterImage(ed, log);
          if (!pinned) { log(t('✗ 图片后光标钉不住，已停止注入，避免再次错乱。把这份日志发我。')); return false; }
          await ensureParagraphContext(ed, log, t('图片后正文段'));
        }
        let okSeg = await pasteHtmlInto(ed, part.html, log);
        if (okSeg && seenImg) {
          const probe = segText.replace(/\s+/g, ' ').trim().slice(0, 14);
          await wait(900);
          const alive = (ed.innerText || '').replace(/\s+/g, ' ').includes(probe);
          if (!alive) {
            log(t('⚠ 刚粘的段落没存活（疑似被图片节点重渲染吞掉），重新钉光标再粘一次'));
            okSeg = false;
            if (await pinCaretAfterImage(ed, log)) {
              okSeg = await pasteHtmlInto(ed, part.html, log);
              await wait(900);
              if (okSeg && !(ed.innerText || '').replace(/\s+/g, ' ').includes(probe)) {
                log(t('✗ 段落重试后仍未存活，已停止注入，避免再次错乱。把这份日志发我。'));
                return false;
              }
            }
          }
        }
        if (okSeg) bodyOk = true;
        else log(t('⚠ 有一段正文没注入成功，已继续后面的段落（缺段位置看日志上下文）'));
      } else {
        const img = images[part.index];
        if (!img) continue;
        if (img.cover) { coverImg = img; continue; }   // 封面不进正文，最后单独写
        if (!cfg.artImages) continue;
        const file = await fetchAsFile(img.url);
        log(t('图片「') + (img.alt || img.url) + t('」已下载（') + Math.round(file.size / 1024) + t(' KB），在光标处插入…'));
        const beforeCount = countImgs(ed);
        let okImg = await pasteImageAtCaret(ed, file);
        if (!okImg) { await wait(600); okImg = await pasteImageAtCaret(ed, file); }
        if (okImg) {
          // 等图片节点落定 + 上传收尾，再把光标钉到图片后方（v1.9.125）
          await waitImgSettle(ed, beforeCount + 1);
          await waitUploadDone(ed, log);
          log(t('✓ 图片已插入并落定（光标处 paste）'));
          seenImg = true;
        } else {
          log(t('✗ 图片「') + (img.alt || img.url) + t('」两次 paste 都没被收下——这一张请手动插到它前后两段文字之间'));
        }
      }
    }
    log(bodyOk ? t('✓ 正文分段注入完成') : t('✗ 正文一段都没注入成功'));
    // 封面最后写（与 v1.9.111 起的顺序一致，杜绝被正文图顶替）
    if (coverImg && cfg.artImages && cfg.artCover) {
      const inputs = listFileInputs();
      log(t('页面文件输入框共 ') + inputs.length + t(' 个：') + inputs.map(describeInput).join(' '));
      const coverFile = await fetchAsFile(coverImg.url);
      await tryCover(coverFile, log);
    }
    log(t('图片阶段结束。'));
    return bodyOk;
  }


  /* ---------------- 图片注入 ---------------- */
  async function fetchAsFile(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    const name = (url.split('/').pop() || 'image').split('?')[0];
    if (/^image\/(webp|avif)/.test(blob.type)) {
      try {
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        const jpg = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.9); });
        if (jpg) return new File([jpg], name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
      } catch (e) { /* 转码失败就用原图 */ }
    }
    return new File([blob], name, { type: blob.type || 'image/png' });
  }
  function countImgs(ed) {
    return ed.querySelectorAll('img, [data-testid*="media" i], [data-testid*="image" i]').length;
  }
  let coverInputEl = null;   // tryCover 命中的封面输入框（仅用于诊断清单标注；v1.9.111 起正文图不再碰任何文件输入框）

  /* ---------------- 标题回填 ---------------- */
  // 标题框是独立的 contenteditable，三策略定位：A 属性带标题提示 →
  // B 占位文字「添加标题」的 contenteditable 祖先 → C 正文之前第一个可编辑区。
  // 填法 insertText 优先、纯文本 paste 兜底，每步回读校验。
  function describeEditable(el) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!el) return t('无');
    const hint = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '');
    return '<' + el.tagName.toLowerCase() + (hint ? ' hint=' + hint.slice(0, 24) : '') + t(' 高') + Math.round(el.clientHeight || 0) + '>';
  }
  async function fillTitle(title, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!title) return;
    const body = await waitForEditor();
    const eds = Array.prototype.slice.call(document.querySelectorAll('[contenteditable="true"]'))
      .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
    let cand = null, how = '';
    // 策略 A：属性（placeholder / data-placeholder / aria-label）带标题提示
    cand = eds.filter((el) => el !== body).find((el) => {
      const hint = (el.getAttribute('placeholder') || '') + (el.getAttribute('data-placeholder') || '') + (el.getAttribute('aria-label') || '');
      return /标题|title/i.test(hint);
    });
    if (cand) how = t('属性匹配');
    // 策略 B：占位文字「添加标题」是独立小元素渲染的 → 找它最近的 contenteditable 祖先
    if (!cand) {
      const all = document.querySelectorAll('div, span, p');
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (el.children.length === 0 && /添加标题|Add title/i.test(el.textContent || '')) {
          const host = el.closest ? el.closest('[contenteditable="true"]') : null;
          if (host && host !== body) { cand = host; how = t('占位文字定位'); break; }
        }
      }
    }
    // 策略 C：正文之前的可编辑区取第一个（标题在页面最上方）
    if (!cand && body) {
      const before = eds.filter((el) => el !== body &&
        (el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (before.length) { cand = before[0]; how = t('正文之前第一个可编辑区'); }
    }
    if (cand) {
      log(t('标题框定位：') + how + ' → ' + describeEditable(cand));
      // 占位文字若是 DOM 子元素，innerText 会读到「添加标题」——那不算已有内容
      const curText = (cand.innerText || '').trim();
      if (curText && !/^(添加标题|Add title)$/i.test(curText)) { log(t('标题：标题框已有内容，跳过回填')); return; }
      const filled = () => (cand.innerText || '').includes(title.slice(0, 6));
      const selectAll = () => {
        cand.focus();
        const sel = window.getSelection();
        const r = document.createRange();
        r.selectNodeContents(cand);
        sel.removeAllRanges();
        sel.addRange(r);
      };
      // 填法 1：insertText（对纯文本标题框最原生）
      try { selectAll(); document.execCommand('insertText', false, title); await wait(300); } catch (e) {}
      if (filled()) { log(t('✓ 标题已填入标题框（insertText）')); return; }
      // 填法 2：纯文本 paste
      try {
        selectAll();
        const dt = new DataTransfer();
        dt.setData('text/plain', title);
        cand.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
        await wait(300);
      } catch (e) {}
      if (filled()) { log(t('✓ 标题已填入标题框（paste）')); return; }
      log(t('标题：标题框已定位但写入被拒，请手动填「') + title + '」');
      return;
    }
    // 策略 D（v1.9.112）：标题框可能根本不是 contenteditable，而是 textarea / input
    // （v1.9.111 真机 A/B/C 全落空后的新假设）。在正文之前、或带标题提示的文本框里找。
    const fields = Array.prototype.slice.call(document.querySelectorAll('textarea, input[type="text"], input:not([type])'))
      .filter((el) => !el.closest('#xam-art-panel') && (el.offsetParent !== null || el.getClientRects().length > 0));
    let field = fields.find((el) => /标题|title/i.test((el.getAttribute('placeholder') || '') + (el.getAttribute('aria-label') || '')));
    let fhow = field ? t('文本框属性匹配') : '';
    if (!field && body) {
      const beforeF = fields.filter((el) => (el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (beforeF.length) { field = beforeF[0]; fhow = t('正文之前第一个文本框'); }
    }
    if (field) {
      log(t('标题框定位：') + fhow + ' → <' + field.tagName.toLowerCase() + ' placeholder=' + (field.getAttribute('placeholder') || t('无')) + '>');
      if ((field.value || '').trim()) { log(t('标题：标题框已有内容，跳过回填')); return; }
      try {
        field.focus();
        const proto = field.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(field, title);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await wait(300);
      } catch (e) { log(t('标题文本框写入异常：') + e.message); }
      if ((field.value || '').includes(title.slice(0, 6))) { log(t('✓ 标题已填入标题框（文本框）')); return; }
      log(t('标题：文本框已定位但写入没生效，请手动填「') + title + '」');
      return;
    }
    // 全落空：打印候选盘点，下一轮日志就能定位标题框到底是什么
    const invE = eds.map((el) => describeEditable(el)).join(' ');
    const invF = fields.map((el) => '<' + el.tagName.toLowerCase() + ' ph=' + (el.getAttribute('placeholder') || t('无')) + '>').join(' ');
    log(t('标题：没找到标题框（策略 A/B/C/D 都落空）。候选盘点：contenteditable ') + eds.length + t(' 个 ') + invE + t('；文本框 ') + fields.length + t(' 个 ') + invF + t('。请手动填「') + title + '」');
  }

  function listFileInputs() {
    return Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'))
      .filter((inp) => !inp.closest('#xam-art-panel'));
  }
  function describeInput(inp) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const tid = inp.getAttribute('data-testid') || '';
    let anc = '';
    let node = inp.parentElement;
    for (let k = 0; k < 5 && node; k++) {
      const a = node.getAttribute && node.getAttribute('data-testid');
      if (a) { anc = a; break; }
      node = node.parentElement;
    }
    return '[accept=' + (inp.accept || '*') + (tid ? ' testid=' + tid : '') + (anc ? t(' 祖先=') + anc : '') + (inp === coverInputEl ? t(' 封面框') : '') + ']';
  }
  /* 正文图只走 paste 文件（v1.9.111 路线重定）。
   * v1.9.109 真机事故：媒体输入框路线把正文图喂进了封面框——tryCover 后页面重渲染
   * 换掉了封面框元素，排除名单（coverInputEl）指向旧节点，后续每张正文图都写进
   * 新的封面框，最后封面被第三张正文图顶替；点「插入」菜单还会冲掉选区，随后的
   * paste 落到文末。paste 路线两次真机实测都能把图送进正文，关键是派发前一瞬才
   * 定选区、中间不做任何点击。失败宁可留占位符作位置标记，也不 drop 到文末误导。 */
  /* v1.9.112：占位符清理也必须走编辑器通道。v1.9.111 真机证明：直接用 DOM Range
   * 删占位符文字会被编辑器（Lexical）的内部模型在下一次重渲染时还原——所以改为
   * 选中占位符后派发一次空文本 paste 让编辑器自己删，再不行 execCommand('delete')。 */
  async function tryCover(file, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    // 必须排除导入面板自己的 .md 文件框：误写它会触发面板的文件导入，把封面图当 Markdown 读
    const inputs = Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'))
      .filter((inp) => !inp.closest('#xam-art-panel'));
    let coverInput = null;
    inputs.forEach((inp) => {
      const scope = inp.closest('div');
      const txt = scope ? (scope.textContent || '') : '';
      if (/封面|cover/i.test(txt) || /image/.test(inp.accept || '')) coverInput = coverInput || inp;
    });
    if (!coverInput && inputs.length === 1) coverInput = inputs[0];
    if (!coverInput) { log(t('封面：页面上没找到可用的封面上传控件，封面图请手动上传（其余图片不受影响）。')); return; }
    coverInputEl = coverInput;
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      coverInput.files = dt.files;
      coverInput.dispatchEvent(new Event('input', { bubbles: true }));
      coverInput.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(800);
      log(t('封面：已尝试写入封面上传控件，请看页面顶部封面区是否出现图片；没有的话手动传一下。'));
    } catch (e) { log(t('封面写入异常：') + e.message + t('（请手动上传封面）')); }
  }
  async function importMarkdown(md, log) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const tt = extractTitle(md);
    if (tt.title) await fillTitle(tt.title, log);
    const ex = extractImages(tt.md);
    const html = mdToHtml(ex.md);
    const imgs = cfg.artImages ? ex.images : [];
    log(t('Markdown 已转换：') + html.length + t(' 字节 HTML，图片 ') + ex.images.length + t(' 张') +
        (cfg.artImages ? '' : t('（设置里关了自动插图，将只导入正文）')) + t('，开始注入正文…'));
    const parts = splitSegments(html);
    const ok = await importSegments(parts, imgs, log);
    return ok;
  }
  api.importMarkdown = importMarkdown;

  /* ---------------- 面板 UI（仅文章编辑页） ---------------- */
  let uiOn = false;
  function isArticlePage() {
    return /^\/(compose\/articles|articles)(\/|$)/.test(location.pathname);
  }
  function buildUi() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (uiOn || !document.body) return;
    if (document.getElementById('xam-art-btn')) { uiOn = true; return; }
    const style = document.createElement('style');
    style.id = 'xam-art-style';
    style.textContent =
      '#xam-art-btn{position:fixed;right:18px;bottom:96px;z-index:2147483000;background:#0c5b4d;color:#fff;border:none;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 10px 24px -8px rgba(12,91,77,.6);font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif}' +
      '#xam-art-panel{position:fixed;right:18px;bottom:150px;z-index:2147483000;width:360px;min-width:300px;min-height:220px;max-width:92vw;resize:both;overflow:hidden;background:#fff;color:#1c1b1a;border:1px solid #ddd6cc;border-radius:14px;box-shadow:0 18px 40px -12px rgba(0,0,0,.35);padding:14px 16px;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13.5px;line-height:1.6;display:none}' +
      '#xam-art-panel h3{margin:0 0 8px;font-size:15px;cursor:move;user-select:none}' +
      '#xam-art-panel input[type=text]{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #c9c4bb;border-radius:8px;font-size:13px;margin:4px 0 8px}' +
      '#xam-art-panel button.act{background:#0c5b4d;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;margin:2px 4px 2px 0}' +
      '#xam-art-panel .xam-art-log{background:#f6f3ec;border-radius:8px;padding:8px 10px;margin-top:10px;white-space:pre-wrap;word-break:break-all;max-height:320px;overflow:auto;font-size:12.5px}' +
      '#xam-art-panel .xam-art-tip{color:#6f6e69;font-size:12.5px}';
    document.documentElement.appendChild(style);

    const btn = document.createElement('button');
    btn.id = 'xam-art-btn';
    btn.textContent = licPro() ? t('📥 导入文章') : t('🔒 导入文章 Pro');
    document.body.appendChild(btn);

    const panel = document.createElement('div');
    panel.id = 'xam-art-panel';
    panel.innerHTML =
      t('<h3>X 文章导入（X助手）</h3>') +
      t('<div class="xam-art-tip">先新建草稿、点一下正文空白处，再导入。标题会自动回填标题框；正文图片按位置自动插入，封面最后自动设置。拖面板标题可移动，拖右下角可缩放。默认地址可在扩展设置页修改。</div>') +
      '<input type="text" id="xam-art-url">' +
      t('<button class="act" id="xam-art-go-url">从链接导入</button>') +
      t('<button class="act" id="xam-art-go-file">选 .md 文件导入</button>') +
      t('<button class="act" id="xam-art-copy-log">复制日志</button>') +
      '<input type="file" id="xam-art-file" accept=".md,.markdown,.txt" style="display:none">' +
      t('<div class="xam-art-log" id="xam-art-log">等待导入…</div>');
    document.body.appendChild(panel);
    // v1.9.115：面板的 display:none 只写在样式表里，元素 inline style 初始是空串；
    // 开关逻辑读的是 inline style，第一次点击会把空串误判成「已打开」而写回 none，
    // 表现为第一次点按钮没反应、第二次才弹出。这里显式初始化 inline 值对齐。
    panel.style.display = 'none';

    const logEl = panel.querySelector('#xam-art-log');
    function log(msg) {
      const time = new Date().toTimeString().slice(0, 8);
      logEl.textContent += '\n[' + time + '] ' + msg;
      logEl.scrollTop = logEl.scrollHeight;
    }
    btn.addEventListener('click', () => {
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
      if (panel.style.display === 'block') panel.querySelector('#xam-art-url').value = cfg.artUrl;
    });
    const proGuard = () => {
      if (licPro()) return true;
      const L = window.XAM && window.XAM.License;
      log(L ? L.lockText(t('文章导入')) : t('🔒 文章导入为 Pro 功能，请在设置页「注册许可」里激活'));
      return false;
    };
    panel.querySelector('#xam-art-go-url').addEventListener('click', async () => {
      if (!proGuard()) return; try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const url = panel.querySelector('#xam-art-url').value.trim();
      log(t('抓取 ') + url + ' …');
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const md = await res.text();
        await importMarkdown(md, log);
      } catch (e) {
        log(t('✗ 抓取失败：') + e.message + t('。若是新站点，去扩展设置页保存一次该地址即可申请权限。'));
      }
    });
    // v1.9.111：面板可拖动（拖标题栏）——日志长时能把面板拉到顺手的位置看全
    const head = panel.querySelector('h3');
    head.addEventListener('pointerdown', (e) => {
      const r = panel.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      panel.style.left = r.left + 'px';
      panel.style.top = r.top + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      const move = (ev) => {
        panel.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)) + 'px';
        panel.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px';
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      e.preventDefault();
    });
    // 复制完整日志：截图截不全时，直接粘贴文本反馈
    panel.querySelector('#xam-art-copy-log').addEventListener('click', async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      try {
        await navigator.clipboard.writeText(logEl.textContent);
        log(t('日志已复制到剪贴板。'));
      } catch (e) {
        log(t('复制日志失败：') + e.message + t('（可拖大面板后截图）'));
      }
    });
    const fileInput = panel.querySelector('#xam-art-file');
    panel.querySelector('#xam-art-go-file').addEventListener('click', () => { if (proGuard()) fileInput.click(); });
    fileInput.addEventListener('change', async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      log(t('读取文件 ') + f.name + ' …');
      const md = await f.text();
      await importMarkdown(md, log);
      fileInput.value = '';
    });
    uiOn = true;
  }
  function teardownUi() {
    ['xam-art-btn', 'xam-art-panel', 'xam-art-style'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    uiOn = false;
  }
  function tick() {
    const b = document.getElementById('xam-art-btn');
    if (b) b.textContent = licPro() ? t('📥 导入文章') : t('🔒 导入文章 Pro');
    if (!cfg.artEnabled || !isArticlePage()) {
      if (uiOn) teardownUi();
      return;
    }
    buildUi();
  }
  if (window.XAM && window.XAM.everyVisible) window.XAM.everyVisible(tick, 1200); else setInterval(() => { if (document.visibilityState==='visible') tick(); }, 1200);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
