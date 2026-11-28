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
 *    artImages（自动插图）/ artCover（尝试自动封面）；标题仍需手动填到编辑器标题框。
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

  /* ---------------- 正文注入：paste 事件 → beforeinput → insertHTML ---------------- */
  async function importHtml(html, log) {
    const ed = findEditor();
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
  let coverInputEl = null;   // tryCover 命中的封面输入框，正文图路线要排除它

  /* ---------------- 标题回填 ---------------- */
  // 标题框是独立的 contenteditable：优先按 placeholder / aria-label 找，
  // 找不到就取正文编辑器之前紧邻的那个可编辑区。用纯文本粘贴 / insertText，不带格式。
  async function fillTitle(title, log) {
    if (!title) return;
    const body = findEditor();
    const eds = Array.prototype.slice.call(document.querySelectorAll('[contenteditable="true"]'))
      .filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
    let cand = eds.filter((el) => el !== body).find((el) => {
      const hint = (el.getAttribute('placeholder') || '') + (el.getAttribute('data-placeholder') || '') + (el.getAttribute('aria-label') || '');
      return /标题|title/i.test(hint);
    });
    if (!cand && body) {
      const before = eds.filter((el) => el !== body &&
        (el.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING));
      cand = before[before.length - 1];
    }
    if (!cand) { log('标题：没找到标题框，请手动填「' + title + '」'); return; }
    if ((cand.innerText || '').trim()) { log('标题：标题框已有内容，跳过回填'); return; }
    cand.focus();
    const sel = window.getSelection();
    const r = document.createRange();
    r.selectNodeContents(cand);
    sel.removeAllRanges();
    sel.addRange(r);
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', title);
      cand.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
      await wait(300);
    } catch (e) { /* 走兜底 */ }
    if ((cand.innerText || '').includes(title.slice(0, 6))) { log('✓ 标题已填入标题框'); return; }
    try {
      cand.focus();
      const sel2 = window.getSelection();
      const r2 = document.createRange();
      r2.selectNodeContents(cand);
      sel2.removeAllRanges();
      sel2.addRange(r2);
      document.execCommand('insertText', false, title);
      await wait(300);
    } catch (e) { /* 忽略，走人工提示 */ }
    if ((cand.innerText || '').includes(title.slice(0, 6))) { log('✓ 标题已填入标题框（insertText）'); return; }
    log('标题：自动回填没生效，请手动填「' + title + '」');
  }

  /* ---------------- 正文图：优先走编辑器原生媒体输入框 ----------------
   * v1.9.108 实测教训：合成 drop 事件编辑器虽收下文件，但落点不认坐标、图掉到文末；
   * 而封面走的「给页面自带文件输入框赋值」一次成功。故正文图改同一路线：
   * 先把选区定在占位符上，再触发编辑器自己的媒体输入框，由编辑器在光标处上传插入。 */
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
  async function openInsertMediaMenu(log) {
    const btns = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"]'));
    const ins = btns.find((b) => /^(插入|Insert)$/.test((b.textContent || '').trim()) || /insert/i.test(b.getAttribute('aria-label') || ''));
    if (!ins) { log('媒体框：工具栏没找到「插入」按钮'); return false; }
    ins.click();
    await wait(500);
    const items = Array.prototype.slice.call(document.querySelectorAll('[role="menuitem"], [role="option"], button'));
    const media = items.find((b) => /媒体|图片|Media|Image|Photo/i.test((b.textContent || '').trim()));
    if (!media) { log('媒体框：「插入」菜单里没找到媒体项'); return false; }
    media.click();
    await wait(600);
    return true;
  }
  async function insertViaMediaInput(ed, img, file, log) {
    let inputs = listFileInputs().filter((inp) => inp !== coverInputEl);
    if (!inputs.length) {
      log('媒体框：页面暂无现成输入框，试着从「插入」菜单打开…');
      if (await openInsertMediaMenu(log)) {
        inputs = listFileInputs().filter((inp) => inp !== coverInputEl);
      }
    }
    if (!inputs.length) { log('媒体框：还是没找到，退回粘贴/拖放路线'); return false; }
    const range = findTokenRange(ed, img.token);
    if (!range) return false;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    ed.focus();
    const inp = inputs.find((i) => /image/.test(i.accept || '')) || inputs[0];
    const imgsBefore = countImgs(ed);
    setInputFiles(inp, file);
    for (let k = 0; k < 24; k++) {
      await wait(500);
      if (countImgs(ed) > imgsBefore) {
        log('✓ 图片已插入（编辑器原生媒体框）');
        cleanupToken(ed, img.token);
        return true;
      }
      if (!findTokenRange(ed, img.token) && k > 3) {
        // 占位符已被编辑器替换成上传占位块、媒体计数口径不同：再等一轮确认
        await wait(1000);
        if (countImgs(ed) > imgsBefore || !findTokenRange(ed, img.token)) {
          log('✓ 图片已插入（媒体框，占位符已被替换）');
          return true;
        }
      }
    }
    log('媒体框：触发后图没出现，退回粘贴/拖放路线');
    return false;
  }

  async function insertOneImage(ed, img, log) {
    const file = await fetchAsFile(img.url);
    log('图片「' + (img.alt || img.url) + '」已下载（' + Math.round(file.size / 1024) + ' KB），定位占位符…');
    let range = findTokenRange(ed, img.token);
    if (!range) { log('✗ 没找到占位符，跳过这张'); return false; }
    const host = range.startContainer.parentElement;
    if (host && host.scrollIntoView) host.scrollIntoView({ block: 'center' });
    await wait(300);
    // 路线 1：编辑器原生媒体输入框（封面同款机制，落点由编辑器按光标决定）
    try {
      if (await insertViaMediaInput(ed, img, file, log)) return true;
    } catch (e) { log('媒体框路线异常：' + e.message); }
    // 路线 2：paste 事件带文件
    range = findTokenRange(ed, img.token);
    if (range) {
      const imgsBefore = countImgs(ed);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      ed.focus();
      try {
        const dt = new DataTransfer();
        dt.items.add(file);
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
        for (let k = 0; k < 16; k++) {
          await wait(500);
          if (countImgs(ed) > imgsBefore) break;
        }
        if (countImgs(ed) > imgsBefore) {
          log('✓ 图片已插入（paste 文件）');
          cleanupToken(ed, img.token);
          return true;
        }
        if (!findTokenRange(ed, img.token)) {
          log('✗ paste 后占位符消失但图没出现（可能被编辑器吞了），继续试拖放');
        }
      } catch (e) { log('paste 文件异常：' + e.message); }
    }
    // 路线 3：drop 事件带文件（v1.9.108 实测能收但落点可能到文末，仅作兜底）
    try {
      range = findTokenRange(ed, img.token);
      if (range) {
        const imgsBefore = countImgs(ed);
        const rect = range.getBoundingClientRect();
        const target = document.elementFromPoint(rect.left + 5, rect.top + 5) || ed;
        const dt2 = new DataTransfer();
        dt2.items.add(file);
        const opts = { dataTransfer: dt2, bubbles: true, cancelable: true, composed: true, clientX: rect.left + 5, clientY: rect.top + 5 };
        target.dispatchEvent(new DragEvent('dragenter', opts));
        target.dispatchEvent(new DragEvent('dragover', opts));
        target.dispatchEvent(new DragEvent('drop', opts));
        for (let k = 0; k < 16; k++) {
          await wait(500);
          if (countImgs(ed) > imgsBefore) break;
        }
        if (countImgs(ed) > imgsBefore) {
          log('✓ 图片已插入（drop 文件；请核对位置，拖放落点编辑器可能放到文末）');
          cleanupToken(ed, img.token);
          return true;
        }
      }
    } catch (e) { log('drop 文件异常：' + e.message); }
    log('✗ 这张图三条路线都没收下（占位符还在）。可手动在占位符处插图。');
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
    for (let n = 0; n < images.length; n++) {
      const img = images[n];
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
      '#xam-art-panel{position:fixed;right:18px;bottom:150px;z-index:2147483000;width:340px;background:#fff;color:#1c1b1a;border:1px solid #ddd6cc;border-radius:14px;box-shadow:0 18px 40px -12px rgba(0,0,0,.35);padding:14px 16px;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13.5px;line-height:1.6;display:none}' +
      '#xam-art-panel h3{margin:0 0 8px;font-size:15px}' +
      '#xam-art-panel input[type=text]{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #c9c4bb;border-radius:8px;font-size:13px;margin:4px 0 8px}' +
      '#xam-art-panel button.act{background:#0c5b4d;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;margin:2px 4px 2px 0}' +
      '#xam-art-panel .xam-art-log{background:#f6f3ec;border-radius:8px;padding:8px 10px;margin-top:10px;white-space:pre-wrap;word-break:break-all;max-height:200px;overflow:auto;font-size:12.5px}' +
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
      '<div class="xam-art-tip">先新建草稿、点一下正文空白处，再导入。标题请手动填到标题框；正文图片会按位置自动插入，封面会尝试自动设置。默认地址可在扩展设置页修改。</div>' +
      '<input type="text" id="xam-art-url">' +
      '<button class="act" id="xam-art-go-url">从链接导入</button>' +
      '<button class="act" id="xam-art-go-file">选 .md 文件导入</button>' +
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
