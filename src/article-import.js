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
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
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
        const items = [];
        while (i < lines.length && /^\s*([-*+]|\d+[.、)])\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*([-*+]|\d+[.、)])\s+/, ''));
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
  /* ART-IMPORT-PURE-END */

  const api = {
    mdToHtml: mdToHtml,
    extractImages: extractImages,
    extractTitle: extractTitle,
    importMarkdown: null,   // 浏览器环境下由驱动赋值
    _pure: { esc: esc, inline: inline }
  };
  root.XAM = root.XAM || {};
  root.XAM.ArticleImport = api;

  /* ---------------- 以下为浏览器驱动（Node / vm 环境自动跳过） ---------------- */
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const DEF = { artEnabled: true, artUrl: 'https://hkhelp.pages.dev/article.md', artImages: true, artCover: true };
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

  /* ---------------- 正文注入：paste 事件 → beforeinput → insertHTML ---------------- */
  async function importHtml(html, log) {
    const ed = await waitForEditor();
    if (!ed) { log('✗ 没找到文章编辑器。请先点一下正文区域再导入。'); return false; }
    const text = htmlToText(html);
    const before = (ed.innerText || '').length;
    log('注入前正文长度：' + before);
    try {
      caretToEnd(ed);
      const dt = new DataTransfer();
      dt.setData('text/html', html);
      dt.setData('text/plain', text);
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
      await wait(400);
      const now = (ed.innerText || '').length;
      log('paste 事件注入后长度：' + now);
      if (now > before + 100) { log('✓ 正文成功（paste 事件）'); return true; }
    } catch (e) { log('paste 事件异常：' + e.message); }
    try {
      caretToEnd(ed);
      const dt2 = new DataTransfer();
      dt2.setData('text/html', html);
      dt2.setData('text/plain', text);
      ed.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertFromPaste', dataTransfer: dt2, bubbles: true, cancelable: true, composed: true }));
      await wait(400);
      const now2 = (ed.innerText || '').length;
      log('beforeinput 注入后长度：' + now2);
      if (now2 > before + 100) { log('✓ 正文成功（beforeinput）'); return true; }
    } catch (e) { log('beforeinput 异常：' + e.message); }
    try {
      caretToEnd(ed);
      const ok = document.execCommand('insertHTML', false, html);
      await wait(400);
      const now3 = (ed.innerText || '').length;
      log('insertHTML（返回 ' + ok + '）后长度：' + now3);
      if (now3 > before + 100) { log('✓ 正文成功（insertHTML）'); return true; }
    } catch (e) { log('insertHTML 异常：' + e.message); }
    log('✗ 三种正文注入方式编辑器都没吃进去。把这段日志截图反馈即可定位。');
    return false;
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
  function findTokenRange(ed, token) {
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const idx = node.nodeValue.indexOf(token);
      if (idx >= 0) {
        const r = document.createRange();
        r.setStart(node, idx);
        r.setEnd(node, idx + token.length);
        return r;
      }
    }
    return null;
  }
  function cleanupToken(ed, token) {
    const r = findTokenRange(ed, token);
    if (r) r.deleteContents();
  }
  function countImgs(ed) {
    return ed.querySelectorAll('img, [data-testid*="media" i], [data-testid*="image" i]').length;
  }
  let coverInputEl = null;   // tryCover 命中的封面输入框（仅用于诊断清单标注；v1.9.111 起正文图不再碰任何文件输入框）

  /* ---------------- 标题回填 ---------------- */
  // 标题框是独立的 contenteditable，三策略定位：A 属性带标题提示 →
  // B 占位文字「添加标题」的 contenteditable 祖先 → C 正文之前第一个可编辑区。
  // 填法 insertText 优先、纯文本 paste 兜底，每步回读校验。
  function describeEditable(el) {
    if (!el) return '无';
    const hint = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '');
    return '<' + el.tagName.toLowerCase() + (hint ? ' hint=' + hint.slice(0, 24) : '') + ' 高' + Math.round(el.clientHeight || 0) + '>';
  }
  async function fillTitle(title, log) {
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
    if (cand) how = '属性匹配';
    // 策略 B：占位文字「添加标题」是独立小元素渲染的 → 找它最近的 contenteditable 祖先
    if (!cand) {
      const all = document.querySelectorAll('div, span, p');
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (el.children.length === 0 && /添加标题|Add title/i.test(el.textContent || '')) {
          const host = el.closest ? el.closest('[contenteditable="true"]') : null;
          if (host && host !== body) { cand = host; how = '占位文字定位'; break; }
        }
      }
    }
    // 策略 C：正文之前的可编辑区取第一个（标题在页面最上方）
    if (!cand && body) {
      const before = eds.filter((el) => el !== body &&
        (el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (before.length) { cand = before[0]; how = '正文之前第一个可编辑区'; }
    }
    if (cand) {
      log('标题框定位：' + how + ' → ' + describeEditable(cand));
      // 占位文字若是 DOM 子元素，innerText 会读到「添加标题」——那不算已有内容
      const curText = (cand.innerText || '').trim();
      if (curText && !/^(添加标题|Add title)$/i.test(curText)) { log('标题：标题框已有内容，跳过回填'); return; }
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
      if (filled()) { log('✓ 标题已填入标题框（insertText）'); return; }
      // 填法 2：纯文本 paste
      try {
        selectAll();
        const dt = new DataTransfer();
        dt.setData('text/plain', title);
        cand.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
        await wait(300);
      } catch (e) {}
      if (filled()) { log('✓ 标题已填入标题框（paste）'); return; }
      log('标题：标题框已定位但写入被拒，请手动填「' + title + '」');
      return;
    }
    // 策略 D（v1.9.112）：标题框可能根本不是 contenteditable，而是 textarea / input
    // （v1.9.111 真机 A/B/C 全落空后的新假设）。在正文之前、或带标题提示的文本框里找。
    const fields = Array.prototype.slice.call(document.querySelectorAll('textarea, input[type="text"], input:not([type])'))
      .filter((el) => !el.closest('#xam-art-panel') && (el.offsetParent !== null || el.getClientRects().length > 0));
    let field = fields.find((el) => /标题|title/i.test((el.getAttribute('placeholder') || '') + (el.getAttribute('aria-label') || '')));
    let fhow = field ? '文本框属性匹配' : '';
    if (!field && body) {
      const beforeF = fields.filter((el) => (el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (beforeF.length) { field = beforeF[0]; fhow = '正文之前第一个文本框'; }
    }
    if (field) {
      log('标题框定位：' + fhow + ' → <' + field.tagName.toLowerCase() + ' placeholder=' + (field.getAttribute('placeholder') || '无') + '>');
      if ((field.value || '').trim()) { log('标题：标题框已有内容，跳过回填'); return; }
      try {
        field.focus();
        const proto = field.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        setter.call(field, title);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        await wait(300);
      } catch (e) { log('标题文本框写入异常：' + e.message); }
      if ((field.value || '').includes(title.slice(0, 6))) { log('✓ 标题已填入标题框（文本框）'); return; }
      log('标题：文本框已定位但写入没生效，请手动填「' + title + '」');
      return;
    }
    // 全落空：打印候选盘点，下一轮日志就能定位标题框到底是什么
    const invE = eds.map((el) => describeEditable(el)).join(' ');
    const invF = fields.map((el) => '<' + el.tagName.toLowerCase() + ' ph=' + (el.getAttribute('placeholder') || '无') + '>').join(' ');
    log('标题：没找到标题框（策略 A/B/C/D 都落空）。候选盘点：contenteditable ' + eds.length + ' 个 ' + invE + '；文本框 ' + fields.length + ' 个 ' + invF + '。请手动填「' + title + '」');
  }

  function listFileInputs() {
    return Array.prototype.slice.call(document.querySelectorAll('input[type="file"]'))
      .filter((inp) => !inp.closest('#xam-art-panel'));
  }
  function describeInput(inp) {
    const tid = inp.getAttribute('data-testid') || '';
    let anc = '';
    let node = inp.parentElement;
    for (let k = 0; k < 5 && node; k++) {
      const a = node.getAttribute && node.getAttribute('data-testid');
      if (a) { anc = a; break; }
      node = node.parentElement;
    }
    return '[accept=' + (inp.accept || '*') + (tid ? ' testid=' + tid : '') + (anc ? ' 祖先=' + anc : '') + (inp === coverInputEl ? ' 封面框' : '') + ']';
  }
  function setInputFiles(inp, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    inp.files = dt.files;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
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
  async function cleanupTokenViaEditor(ed, token) {
    const range = findTokenRange(ed, token);
    if (!range) return true;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    await wait(300);
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', '');
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
      await wait(300);
    } catch (e) {}
    if (!findTokenRange(ed, token)) return true;
    try {
      const r2 = findTokenRange(ed, token);
      if (r2) {
        const sel2 = window.getSelection();
        sel2.removeAllRanges();
        sel2.addRange(r2);
        document.execCommand('delete', false, null);
        await wait(300);
      }
    } catch (e) {}
    return !findTokenRange(ed, token);
  }

  async function insertOneImage(ed, img, log) {
    const file = await fetchAsFile(img.url);
    log('图片「' + (img.alt || img.url) + '」已下载（' + Math.round(file.size / 1024) + ' KB），定位占位符…');
    /* v1.9.112 关键时序（v1.9.111 真机教训）：编辑器按它内部选区插入图片，内部选区
     * 靠 selectionchange 异步跟随 DOM 选区；导入正文后内部选区停在文末，若定完选区
     * 立刻派发 paste、或派发前又 focus() 把选区重置，图就全落到文末。故顺序固定为：
     * 先 focus → 再定选区 → 等 450ms 同步 → 派发 paste，中间绝不再碰焦点。 */
    for (let attempt = 1; attempt <= 2; attempt++) {
      const range = findTokenRange(ed, img.token);
      if (!range) { log('✗ 没找到占位符，跳过这张'); return false; }
      const host = range.startContainer.parentElement;
      if (host && host.scrollIntoView) host.scrollIntoView({ block: 'center' });
      ed.focus();
      await wait(150);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      await wait(450);
      const imgsBefore = countImgs(ed);
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
      } catch (e) { log('paste 文件异常：' + e.message); }
      for (let k = 0; k < 16; k++) {
        await wait(500);
        if (countImgs(ed) > imgsBefore) break;
      }
      if (countImgs(ed) > imgsBefore) {
        if (findTokenRange(ed, img.token)) {
          // 图进来了但占位符还在 = 没落在占位符处（多半在文末）：走编辑器通道清掉标记并明说
          const cleaned = await cleanupTokenViaEditor(ed, img.token);
          log('✓ 图片已插入（paste 文件' + (attempt > 1 ? '，第 ' + attempt + ' 次尝试' : '') + '），但没落在占位符处、可能在文末附近' + (cleaned ? '，占位符已清除' : '，占位符还没清掉、可手动删'));
        } else {
          log('✓ 图片已插入（paste 文件' + (attempt > 1 ? '，第 ' + attempt + ' 次尝试' : '') + '）');
        }
        return true;
      }
      if (!findTokenRange(ed, img.token)) {
        log('✗ paste 后占位符消失但图没出现（可能被编辑器吞了），不再重试');
        return false;
      }
      if (attempt === 1) log('paste 未生效，重新定选区再试一次…');
    }
    log('✗ 这张图 paste 两次都没被收下，占位符 ' + img.token + ' 留在原位作标记——手动在标记处插图后删掉标记即可。');
    return false;
  }
  async function tryCover(file, log) {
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
    if (!coverInput) { log('封面：页面上没找到可用的封面上传控件，封面图请手动上传（其余图片不受影响）。'); return; }
    coverInputEl = coverInput;
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      coverInput.files = dt.files;
      coverInput.dispatchEvent(new Event('input', { bubbles: true }));
      coverInput.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(800);
      log('封面：已尝试写入封面上传控件，请看页面顶部封面区是否出现图片；没有的话手动传一下。');
    } catch (e) { log('封面写入异常：' + e.message + '（请手动上传封面）'); }
  }
  async function insertImages(images, log) {
    const ed = findEditor();
    if (!ed) { log('✗ 图片阶段找不到编辑器'); return; }
    const inv = listFileInputs();
    log('页面文件输入框共 ' + inv.length + ' 个：' + (inv.map(describeInput).join(' ') || '无'));
    // v1.9.111：正文图先插、封面最后写。封面写完之后再没有任何步骤碰文件输入，
    // 从流程上杜绝正文图把封面顶掉（v1.9.109 真机事故的另一半原因）。
    const ordered = images.filter((im) => !im.cover).concat(images.filter((im) => im.cover));
    for (let n = 0; n < ordered.length; n++) {
      const img = ordered[n];
      try {
        if (img.cover) {
          cleanupToken(ed, img.token);
          if (cfg.artCover) {
            const f = await fetchAsFile(img.url);
            await tryCover(f, log);
          } else {
            log('封面图已跳过（设置里关了自动封面），请手动上传。');
          }
        } else {
          await insertOneImage(ed, img, log);
        }
      } catch (e) {
        log('✗ 图片「' + (img.alt || img.url) + '」处理失败：' + e.message);
        cleanupToken(ed, img.token);
      }
      await wait(600);
    }
    log('图片阶段结束。');
  }

  async function importMarkdown(md, log) {
    const tt = extractTitle(md);
    if (tt.title) await fillTitle(tt.title, log);
    const ex = extractImages(tt.md);
    const html = mdToHtml(ex.md);
    const imgs = cfg.artImages ? ex.images : [];
    log('Markdown 已转换：' + html.length + ' 字节 HTML，图片 ' + ex.images.length + ' 张' +
        (cfg.artImages ? '' : '（设置里关了自动插图，将只导入正文）') + '，开始注入正文…');
    const ok = await importHtml(html, log);
    if (ok && imgs.length) {
      await wait(800);
      await insertImages(imgs, log);
    } else if (ok && ex.images.length && !cfg.artImages) {
      // 关了自动插图：占位符清掉，避免正文里留标记
      const ed = findEditor();
      if (ed) ex.images.forEach((img) => cleanupToken(ed, img.token));
    }
    return ok;
  }
  api.importMarkdown = importMarkdown;

  /* ---------------- 面板 UI（仅文章编辑页） ---------------- */
  let uiOn = false;
  function isArticlePage() {
    return /^\/(compose\/articles|articles)(\/|$)/.test(location.pathname);
  }
  function buildUi() {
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
    btn.textContent = '📥 导入文章';
    document.body.appendChild(btn);

    const panel = document.createElement('div');
    panel.id = 'xam-art-panel';
    panel.innerHTML =
      '<h3>X 文章导入（X助手）</h3>' +
      '<div class="xam-art-tip">先新建草稿、点一下正文空白处，再导入。标题会自动回填标题框；正文图片按位置自动插入，封面最后自动设置。拖面板标题可移动，拖右下角可缩放。默认地址可在扩展设置页修改。</div>' +
      '<input type="text" id="xam-art-url">' +
      '<button class="act" id="xam-art-go-url">从链接导入</button>' +
      '<button class="act" id="xam-art-go-file">选 .md 文件导入</button>' +
      '<button class="act" id="xam-art-copy-log">复制日志</button>' +
      '<input type="file" id="xam-art-file" accept=".md,.markdown,.txt" style="display:none">' +
      '<div class="xam-art-log" id="xam-art-log">等待导入…</div>';
    document.body.appendChild(panel);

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
    panel.querySelector('#xam-art-go-url').addEventListener('click', async () => {
      const url = panel.querySelector('#xam-art-url').value.trim();
      log('抓取 ' + url + ' …');
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const md = await res.text();
        await importMarkdown(md, log);
      } catch (e) {
        log('✗ 抓取失败：' + e.message + '。若是新站点，去扩展设置页保存一次该地址即可申请权限。');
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
    panel.querySelector('#xam-art-copy-log').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(logEl.textContent);
        log('日志已复制到剪贴板。');
      } catch (e) {
        log('复制日志失败：' + e.message + '（可拖大面板后截图）');
      }
    });
    const fileInput = panel.querySelector('#xam-art-file');
    panel.querySelector('#xam-art-go-file').addEventListener('click', () => { fileInput.click(); });
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      log('读取文件 ' + f.name + ' …');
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
    if (!cfg.artEnabled || !isArticlePage()) {
      if (uiOn) teardownUi();
      return;
    }
    buildUi();
  }
  setInterval(tick, 1200);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick);
  else tick();
})();
