/* X助手 —— 文章导入（v1.9.108）：把 Markdown 长文直接注入 X 文章（Articles）编辑器。
 *
 * 为什么不用剪贴板：部分浏览器（Edge 实测）的剪贴板层会把富文本压成纯文本，
 * 「网页一键复制 → 编辑器粘贴」标题 / 加粗 / 列表全丢。本模块绕过系统剪贴板：
 * 正文用合成 paste 事件（DataTransfer 带 text/html）直接喂给编辑器；
 * 图片逐张下载后以「带文件的 paste / drop 事件」走编辑器自己的上传通道。
 * 代码块（自有功能补强，原版 上游 无文章导入）：X 编辑器粘贴 HTML 会丢弃
 * <pre> 格式、代码被压成普通段落（2026-12-16 实机证实），故围栏代码块像图片
 * 一样抽成分段，导入时驱动编辑器原生 Insert → Code 弹窗插入，成灰底等宽、
 * 可复制的原生代码块；驱动失败降级为普通段落粘贴，内容绝不丢。Insert 菜单
 * 含 Code 项、弹窗 textarea 填代码的流程借鉴开源项目 x-md-to-article
 * （ximhear，MIT）的公开说明，实现为自写。
 *
 * 结构与 paste-format.js / post-export.js 同构：
 *  · 纯逻辑（Markdown → HTML、图片提取）包在 ART-IMPORT-PURE 标记内，无 DOM 依赖，
 *    供 tests 用 vm 切片回归（tests/article-import.test.js）；
 *  · DOM 驱动只在文章编辑页（/compose/articles、/articles/*）激活，其余页面零打扰；
 *  · 设置读 XAM.settings：artEnabled（总开关）/ artUrl（默认文章地址）/
 *    artImages（自动插图）/ artCover（尝试自动封面）；标题自动回填编辑器标题框。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const L3 = (zh, en, ja) => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } }; // 第九轮 D：新报错文案三语直写（同 options L3）
  const root = typeof window !== 'undefined' ? window : globalThis;
  if (root.XAM && root.XAM.ArticleImport) return;
  // 第十六轮 C：统一复制通道（text-core copyText：拒绝降级 execCommand、空文本不覆盖剪贴板）
  const copyTextShared = (txt) => { const T = window.XAM && window.XAM.Text; if (T && T.copyText) return T.copyText(txt); try { return navigator.clipboard.writeText(String(txt || '')).then(() => true, () => false); } catch (e) { return Promise.resolve(false); } };

  /* ART-IMPORT-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  function esc(s) { // 统一口径 text-core（五字符全转）
    const T = typeof window !== 'undefined' && window.XAM && window.XAM.Text;
    if (T) return T.esc(s);
    return String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  // 第二十七轮 C：文章导入 Markdown 解析边界深挖——此前只挖过图片/代码块/
  // 中断恢复，解析器本身浅覆盖。fixture 实测的真实损坏：frontmatter 整段
  // 印进正文、BOM 使标题失效且「# 标题」成段落、第二篇一级标题被当标题
  // 跳过整段丢失（extractTitle 已抽走真标题，mdToHtml 再跳一个）、表格
  // 对齐行:-: 泄漏/无首竖线表格整表糊成一段/转义竖线拆格、引用多段
  // 插空段且折行拆段、***粗斜*** 产非法嵌套、双反引号代码跨与反斜杠
  // 转义失效、引用式链接/自动链接/mailto/相对链接原样印出 Markdown
  // 语法、相对路径与 data: 图片原样印出、链接内代码占位符裸露。
  function decodeEntities(x) {
    // 源稿里的 &amp;/&copy;/&#169; 在 esc 后成 &amp;amp; 等，双重转义会把
    // 实体原文印进文章；只认白名单与合法码点，解码后仍经 esc 口径
    // （&lt; 解回 &lt; 显示为 <，不产生真标签）。
    const named = { amp: '&amp;', lt: '&lt;', gt: '&gt;', quot: '&quot;', apos: '&#39;', nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»', middot: '·', bull: '•', deg: '°', plusmn: '±', times: '×', divide: '÷', le: '≤', ge: '≥', ne: '≠', larr: '←', rarr: '→', check: '✓' };
    return x.replace(/&amp;(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, body) => {
      if (body[0] === '#') {
        const cp = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
        if (!(cp >= 32) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return m;
        return esc(String.fromCodePoint(cp));
      }
      return Object.prototype.hasOwnProperty.call(named, body) ? named[body] : m;
    });
  }
  function refKey(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function inline(s, refs) {
    s = String(s == null ? '' : s).replace(/\u0000/g, '');
    // 代码跨与链接先占位保护：代码里的 **/[] 是代码文本、链接 URL 里的
    // 下划线/星号是地址的一部分，后续强调替换不得钻进去改写（端到端
    // 模拟实测：`code` 内的 ** 被转成 <strong> 嵌进 <code>）。
    const held = [];
    const hold = (html) => '\u0000' + (held.push(html) - 1) + '\u0000';
    const emphasis = (x) => decodeEntities(x)
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/(?<![\w])___([^_]+)___(?![\w])/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(?<![\w])__(.+?)__(?![\w])/g, '<strong>$1</strong>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    // 单星斜体开/闭都不许紧贴另一个星：*a **b** c** 的尾 ** 是粗体
    // 闭合，旧正则把它拆成 <em>…c</em>* 留孤儿星号。
      .replace(/(^|[^\*\w])\*(?!\*)(?=[^\s*])([^*\n]+?)(?<![\s*])\*(?!\*)/g, '$1<em>$2</em>')
    // 单下划线斜体认词界：snake_case_name 里的下划线不误伤。
      .replace(/(^|[^\w])_([^_\n]+)_(?![\w])/g, '$1<em>$2</em>');
    const linkHtml = (text, url) => '<a href="' + esc(url) + '">' + emphasis(text || esc(url)) + '</a>';
    // 代码跨认双反引号（``内含 ` 反引号`` 此前拆成碎片）；须在 esc 前
    // 抽，代码里的 &amp; 是代码文本不许被实体解码。
    s = s.replace(/(``+)([\s\S]*?)\1|`([^`\n]+)`/g, (m, ticks, dbl, single) => {
      let code = dbl != null ? dbl : single;
      if (dbl != null && /^ /.test(code) && / $/.test(code) && /\S/.test(code)) code = code.slice(1, -1);
      return hold('<code>' + esc(code) + '</code>');
    });
    // HTML 注释不进正文；常见行内标签（微信/Typora 导出）转 Markdown
    // 等价标记再走同一强调管线，此前 <b>粗</b> 把标签原文印进文章。
    // 只认白名单标签名、属性一律丢弃，不产生任意 HTML 注入面。
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/<\/?(b|strong|em|i|s|del|u|code|br)\b[^>]*>/gi, (m, tag) => {
      const close = m[1] === '/';
      const t2 = tag.toLowerCase();
      if (t2 === 'br') return '\u0001';
      if (t2 === 'b' || t2 === 'strong') return '**';
      if (t2 === 'em' || t2 === 'i') return '*';
      if (t2 === 's' || t2 === 'del') return '~~';
      if (t2 === 'code') return '`';
      return ''; // u：X 文章无下划线格式，剥标签留文本
    });
    // 反斜杠转义标点：\* 不是斜体、\# 不是标题（此前反斜杠与强调一起印出）。
    s = s.replace(/\\([\\`*{}\[\]()#+\-.!_>|~])/g, (m, ch) => hold(esc(ch)));
    s = esc(s);
    s = s.replace(/\[\^([^\]]+)\]/g, (m, label) => hold('<sup>[' + label + ']</sup>'));
    // 图片引用式 ![alt][ref] 无图可插（引用定义只认链接），降级 alt 文本，
    // 不把语法印进正文；行内图已由 extractImages 抽走/降级。
    s = s.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, (m, alt) => (alt? hold(emphasis(alt)): ''));
    // 链接认带 title 与一层平衡括号的 URL（维基式 A_(b) 此前被截断
    // href 并在正文留一个孤儿右括号）；title 在 esc 后是 &quot;/&#39;。
    // mailto:/tel: 同认；空链接文本以 URL 本身作显示文本。
    // 尖括号地址 [x](<https://…/a b>)：地址可含空格，href 内编码。
    s = s.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\(&lt;((?:https?:\/\/|mailto:|tel:)[^&<>]+?)&gt;(?:\s+(?:&quot;[^&]*?&quot;|&#39;[^&]*?&#39;))?\)/g,
    (m, text, url) => hold('<a href="' + url.replace(/ /g, '%20') + '">' + emphasis(text || url) + '</a>'));
    s = s.replace(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+|mailto:[^\s()]+|tel:[^\s()]+)(?:\s+(?:&quot;[^&]*?&quot;|&#39;[^&]*?&#39;))?\)/g,
    (m, text, url) => hold('<a href="' + url + '">' + emphasis(text || url) + '</a>'));
    // 空地址链接 [x]() 降级纯文本，不印语法。
    s = s.replace(/\[([^\]]+)\]\(\s*\)/g, (m, text) => hold(emphasis(text)));
    // 相对路径/锚点链接在 X 文章里无处可指，降级为纯文本，不印语法。
    s = s.replace(/\[([^\]]+)\]\((?:\/|\.\.?\/|#)[^\s()]*(?:\s+(?:&quot;[^&]*?&quot;|&#39;[^&]*?&#39;))?\)/g,
    (m, text) => hold(emphasis(text)));
    if (refs) {
      s = s.replace(/\[([^\]]+)\]\[([^\]]*)\]/g, (m, text, label) => {
        const url = refs[refKey(label || text)];
        if (!url) return m;
        return /^(https?:\/\/|mailto:|tel:)/.test(url)? hold(linkHtml(text, url)): hold(emphasis(text));
      });
      s = s.replace(/\[([^\]]+)\](?![\[(])/g, (m, text) => {
        const url = refs[refKey(text)];
        if (!url) return m;
        return /^(https?:\/\/|mailto:|tel:)/.test(url)? hold(linkHtml(text, url)): hold(emphasis(text));
      });
    }
    // 自动链接 <https://…> / <邮箱>：esc 后是 &lt;…&gt;，此前原样印出。
    s = s.replace(/&lt;(https?:\/\/[^\s]+?)&gt;/g, (m, url) => hold('<a href="' + url + '">' + url + '</a>'));
    s = s.replace(/&lt;([\w.+-]+@[\w-]+(?:\.[\w-]+)+)&gt;/g, (m, mail) => hold('<a href="mailto:' + mail + '">' + mail + '</a>'));
    // www. 裸域名（GFM 自动链接）同认，href 补 https://。
    s = s.replace(/(^|[^\w"'>])(www\.[A-Za-z0-9\-._~:\/?#\[\]@!$&'()*+,;=%]+)/g, (m, pre, url) => {
      let tail = '';
      while (/[.,;:!?*~]$/.test(url) || (url.endsWith(')') && (url.split(')').length > url.split('(').length))) {
        tail = url.slice(-1) + tail; url = url.slice(0, -1);
      }
      return /\.[A-Za-z]{2,}(?:[/?#]|$)/.test(url)
        ? pre + hold('<a href="https://' + url + '">' + url + '</a>') + tail : m;
    });
    // 裸 URL（GFM 自动链接）：字符集限 ASCII，中文标点/汉字自动断开；
    // 尾随句读与未配平右括号不进 href。
    s = s.replace(/(^|[^\w"'>])(https?:\/\/[A-Za-z0-9\-._~:\/?#\[\]@!$&'()*+,;=%]+)/g, (m, pre, url) => {
      let tail = '';
      while (/[.,;:!?*~]$/.test(url) || (url.endsWith(')') && (url.split(')').length > url.split('(').length))) {
        tail = url.slice(-1) + tail;
        url = url.slice(0, -1);
      }
      return pre + hold('<a href="' + url + '">' + url + '</a>') + tail;
    });
    s = emphasis(s);
    // 占位符可嵌套（链接文本里的代码跨先占位、链接再占位），单趟还原
    // 会把内层 \0n\0 裸露进正文；循环还原到无占位为止。
    for (let guard = 0; guard < 10 && /\u0000\d+\u0000/.test(s); guard++) {
      s = s.replace(/\u0000(\d+)\u0000/g, (m, n) => held[Number(n)] || '');
    }
    return s.replace(/\u0001/g, '<br>');
  }
  // 段落/列表续行折行合并：中文折行不加空格（源稿按宽折行），英文
  // 折行须补空格，否则 first line/second line 粘成 linesecond。
  function joinLines(parts) {
    const cjk = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef，。、；：？！·…—「」『』（）]/;
    return parts.reduce((acc, part) => {
      const b = String(part == null ? '' : part).replace(/^\s+/, '');
      if (!acc) return b;
      if (!b) return acc;
      // 硬换行（行尾两空格或反斜杠）此前被折行合并吞掉、两行粘连；
      // 以 \u0001 标记穿过 inline 还原为 <br>。
      if (/ {2,}$/.test(acc) || /(^|[^\\])\\$/.test(acc)) {
        return acc.replace(/\s+$/, '').replace(/\\$/, '') + '\u0001' + b;
      }
      const a = acc.replace(/\s+$/, '');
      return a + (cjk.test(a.slice(-1)) || cjk.test(b[0])? '': ' ') + b;
    }, '');
  }
  // YAML frontmatter（Obsidian/Typora/Hugo 导出的.md 常见）：只认文首
  // --- 包裹、内部每行都是 key: 值/缩进/列表项的块，防把「分隔线+
  // 引言+分隔线」误吞；title: 供 extractTitle 兜底。
  function stripFrontmatter(src) {
    const m = String(src).match(/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/);
    if (!m) return null;
    const lines = m[1].split('\n');
    if (lines.length > 60) return null;
    let title = '';
    let sawKey = false;
    for (const line of lines) {
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const kv = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
      if (kv) {
        sawKey = true;
        if (kv[1].toLowerCase() === 'title') title = kv[2].trim().replace(/^(['"])(.*)\1$/, '$2');
        continue;
      }
      if (/^\s+/.test(line) || /^\s*-\s/.test(line)) continue;
      return null;
    }
    if (!sawKey) return null;
    return { title: title, md: String(src).slice(m[0].length)};
  }
  // 标题框是纯文本：标题里的 **加粗**/`code`/[链接](url) 此前原样填进
  // 标题框；剥成纯文本（图片取 alt、链接取文本、下划线只剥配对的）。
  function plainTitle(s) {
    return String(s == null ? '' : s)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/`+([^`]*)`+/g, '$1')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/(^|[^\w])_([^_]+)_(?![\w])/g, '$1$2')
      .replace(/<[^>]+>/g, '')
      .replace(/[ \t]+#+[ \t]*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function splitRow(l) {
    let s = String(l).trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    const cells = [];
    let cur = '';
    let inCode = false;
    for (let k = 0; k < s.length; k++) {
      if (s[k] === '`') { inCode = !inCode; cur += s[k]; }
      else if (!inCode && s[k] === '\\' && s[k + 1] === '|') { cur += '|'; k++;}
      else if (!inCode && s[k] === '|') { cells.push(cur.trim()); cur = ''; }
      else cur += s[k];
    }
    cells.push(cur.trim());
    return cells;
  }
  // 分隔行认:-: /:-- / --:（旧口径 -{2,} 使:-: 整行泄漏成段落）。
  function isSepRow(l) {
    if (!String(l).includes('|')) return false;
    const cells = splitRow(l);
    return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
  }
  // GFM 表格首行可不带首竖线（列一 | 列二）：以「本行含 | 且下一行是
  // 同列数分隔行」判定，不误吞正文里带 | 的句子。
  function isTableStart(lines, i) {
    return i + 1 < lines.length && lines[i].includes('|') && !/^\s*>/.test(lines[i]) &&
    isSepRow(lines[i + 1]) && splitRow(lines[i]).length === splitRow(lines[i + 1]).length;
  }
  // Markdown 子集 → 干净语义 HTML：一级标题视为文章标题（编辑器有独立标题框）跳过；
  // ## → h2、### 及更深 → h3（X 编辑器只有两级标题）；表格压平成段落（粘贴必坏，不如降级）。
  // opts.keepH1：导入管线已用 extractTitle 抽走真标题，正文再出现的一级
  // 标题是章节标题，须降 h2 保留——旧口径在此整段丢失。
  function mdToHtml(md, opts) {
    opts = opts || {};
    let src = String(md == null ? '' : md).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    if (!opts.inner) {
      const fm = stripFrontmatter(src);
      if (fm) src = fm.md;
    }
    let lines = src.split('\n');
    // 引用式链接/脚注定义先收集并从正文摘掉（围栏代码里的同形行是
    // 代码文本不摘）；脚注定义在文末以 [n] 段落呈现，不印 [^1]: 语法。
    let refs = opts.refs || null;
    const footnotes = [];
    if (!refs) {
      refs = {};
      let inFence = false;
      let lastFootnote = null;
      let pendingRefTitle = false;
      lines = lines.map((l) => {
        if (/^(```|~~~)/.test(l)) { inFence =!inFence; lastFootnote = null; pendingRefTitle = false; return l;}
        if (inFence) return l;
        // 引用定义 title 可在下一行（CommonMark），此前成孤儿段落印出。
        if (pendingRefTitle) {
          pendingRefTitle = false;
          if (/^ {0,3}(?:"[^"]*"|'[^']*'|\([^)]*\))[ \t]*$/.test(l)) return '';
        }
        // 脚注续行（缩进）并回脚注，此前成正文孤儿段且排在脚注前。
        if (lastFootnote && /^(?: {4}|\t)/.test(l)) {
          lastFootnote.text = joinLines([lastFootnote.text, l.trim()]);
          return '';
        }
        if (!/^\s*$/.test(l)) lastFootnote = null;
        const f = l.match(/^ {0,3}\[\^([^\]]+)\]:[ \t]*(.*)$/);
        if (f) { lastFootnote = { label: f[1], text: f[2]}; footnotes.push(lastFootnote); return ''; }
        const m = l.match(/^ {0,3}\[([^\]]+)\]:[ \t]*(\S+)(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/);
        if (m) {
          // 重复定义首个生效（CommonMark），旧口径后定义覆盖。
          if (!Object.prototype.hasOwnProperty.call(refs, refKey(m[1]))) {
            refs[refKey(m[1])] = m[2].replace(/^<|>$/g, '');
          }
          pendingRefTitle = true;
          return '';
        }
        return l;
      });
    }
    const out = [];
    let i = 0;
    let skippedTitle = false;
    const isBlank = (l) => /^\s*$/.test(l);
    const headingHtml = (level, text) => {
      const clean = String(text).replace(/[ \t]+#+[ \t]*$/, '').trim();
      if (!clean) return null;
      if (level === 1 && !opts.keepH1 && !skippedTitle) { skippedTitle = true; return null;}
      const tag = level <= 2? 'h2': 'h3';
      return '<' + tag + '>' + inline(clean, refs) + '</' + tag + '>';
    };
    while (i < lines.length) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }
      if (/^(```|~~~)/.test(line)) {
        const fenceCh = line.slice(0, 3);
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].startsWith(fenceCh)) { buf.push(lines[i]); i++; }
        i++;
        out.push('<pre>' + esc(buf.join('\n')) + '</pre>');
        continue;
      }
      if (/^ {0,3}#{1,6}[ \t]*$/.test(line)) { i++; continue; } // 空标题不印井号段
      const h = line.match(/^ {0,3}(#{1,6})[ \t]+(.*)$/);
      if (h) {
        const html = headingHtml(h[1].length, h[2]);
        if (html) out.push(html);
        i++;
        continue;
      }
      if (/^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) { out.push('<hr>'); i++; continue; }
      if (/^=+[ \t]*$/.test(line)) { i++; continue; } // 孤儿 setext 下划线不印
      if (/^\s*>/.test(line)) {
        const q = [];
        while (i < lines.length) {
          if (/^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; continue; }
          // 懒续行：引用段落的折行可省 >（CommonMark）；上一内行是
          // 普通段落文本且本行不是新块时才并入，不吞引用后的正文段。
          const last = q[q.length - 1];
          if (!isBlank(lines[i]) && last != null && !isBlank(last) &&
          !/^\s*(#{1,6}\s|>|[-*+]\s|\d+[.、)]\s|```|~~~|\|)/.test(last) &&
          !/^ {0,3}(#{1,6})\s/.test(lines[i]) && !/^\s*([-*+]|\d+[.、)])\s+/.test(lines[i]) &&
          !/^(```|~~~)/.test(lines[i]) && !/^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(lines[i]) &&
          !isTableStart(lines, i)) { q.push(lines[i]); i++; continue; }
          break;
        }
        // 引用内递归解析：多段/折行/嵌套 >>/引用内标题列表各归其位，
        // 旧口径逐行成段并插空 <p></p>、嵌套 > 原样印出。
        // 嵌套深度封顶：>>>>…万层畸形稿递归会爆栈整篇导入崩掉，
        // 超限层剥掉 > 按普通段落呈现，内容不丢。
        const inner = (opts.depth || 0) >= 20
          ? q.filter((l) => l.trim()).map((l) => '<p>' + inline(l.replace(/^\s*(>\s?)+/, ''), refs) + '</p>').join('')
          : mdToHtml(q.join('\n'), { keepH1: true, inner: true, refs: refs, depth: (opts.depth || 0) + 1 });
        if (inner.trim()) out.push('<blockquote>' + inner + '</blockquote>');
        continue;
      }
      if (isTableStart(lines, i) || /^\s*\|/.test(line)) {
        const rows = [];
        if (isTableStart(lines, i)) {
          rows.push(splitRow(line));
          i += 2;
          while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|') &&
          !/^ {0,3}(#{1,6})\s/.test(lines[i])) {
            if (!isSepRow(lines[i])) rows.push(splitRow(lines[i]));
            i++;
          }
        } else {
          while (i < lines.length && /^\s*\|/.test(lines[i])) {
            if (!isSepRow(lines[i])) rows.push(splitRow(lines[i]));
            i++;
          }
        }
        rows.forEach((cells) => {
          const txt = cells.filter((c) => c!== '').join(' ｜ ');
          if (txt) out.push('<p>' + inline(txt, refs) + '</p>');
        });
        continue;
      }
      if (/^\s*([-*+]|\d+[.、)])\s+/.test(line)) {
        const ordered = /^\s*\d+[.、)]/.test(line);
        const itemRe = ordered? /^\s*(\d+)[.、)]\s+/: /^\s*[-*+]\s+/;
        const firstNum = ordered? parseInt(line.match(itemRe)[1], 10): 0;
        const items = [];
        let prevNum = 0;
        // v1.9.134：松散列表（条目间空行）合并成一个列表，编号才不会每条重启为 1；
        // 条目紧跟的续行（源稿折行）并入该条目，加粗标记跨折行也不丢。
        while (i < lines.length) {
          const m = lines[i].match(itemRe);
          if (m) {
            const num = ordered? parseInt(m[1], 10): 0;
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
            const nm = j < lines.length? lines[j].match(itemRe): null;
            if (nm && !(ordered && parseInt(nm[1], 10) === 1 && prevNum > 1)) { i = j; continue; }
            break;
          }
          if (/^ {0,3}(#{1,6})\s/.test(lines[i]) || /^\s*>/.test(lines[i]) || /^```/.test(lines[i]) ||
          /^\s*\|/.test(lines[i]) || /^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(lines[i]) ||
          /^\s*([-*+]|\d+[.、)])\s+/.test(lines[i]) || isTableStart(lines, i)) break;
          items[items.length - 1] = joinLines([items[items.length - 1], lines[i].trim()]);
          i++;
        }
        const tag2 = ordered? 'ol': 'ul';
        // 空条目（图片条目被抽成占位段后剩的「- 」）不留空 bullet；
        // 任务列表 []/[x] 降级 ☐/☑；编号不从 1 起的带 start 保留原号。
        const lis = items.map((it) => it.trim()).filter((it) => it!== '').map((it) =>
        '<li>' + inline(it.replace(/^\[( |x|X)\]\s+/, (m, c) => (c === ' ' ? '☐ ' : '☑ ')), refs) + '</li>');
        if (lis.length) {
          out.push('<' + tag2 + (ordered && firstNum !== 1? ' start="' + firstNum + '"': '') + '>' + lis.join('') + '</' + tag2 + '>');
        }
        continue;
      }
      const para = [line];
      i++;
      while (i < lines.length && !isBlank(lines[i]) &&
      !/^ {0,3}(#{1,6})\s/.test(lines[i]) && !/^\s*>/.test(lines[i]) &&
      !/^\s*([-*+]|\d+[.、)])\s+/.test(lines[i]) && !/^(```|~~~)/.test(lines[i]) &&
      !/^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(lines[i]) && !/^=+[ \t]*$/.test(lines[i]) &&
      !isTableStart(lines, i)) {
        para.push(lines[i]);
        i++;
      }
      const joined = joinLines(para);
      // setext 标题：标题行 + === / --- 下划线（旧口径 === 糊进段落、
      // --- 成分隔线）。--- 只认单行且不以句读结尾的短行，防把
      // 「段落。\n---」的分隔线意图误判成标题；=== 无此歧义。
      const under = i < lines.length? lines[i].match(/^\s*(=+|-{2,})\s*$/): null;
      if (under && joined.trim() && joined.length <= 120 &&
      (under[1][0] === '=' || (para.length === 1 && !/[。．.!?！？；;：:，,、…]$/.test(joined.trim())))) {
        i++;
        const html = headingHtml(under[1][0] === '=' ? 1 : 2, joined);
        if (html) out.push(html);
        continue;
      }
      const paraHtml = inline(joined, refs);
      if (paraHtml.trim()) out.push('<p>' + paraHtml + '</p>'); // 纯注释段不留空 p
    }
    footnotes.forEach((f) => {
      out.push('<p><sup>[' + esc(f.label) + ']</sup> ' + inline(f.text, refs) + '</p>');
    });
    return out.join('\n');
  }
  // 图片先抽成占位符：正文注入后按 token 逐张定位插入，图片本体不进 HTML 载荷
  // （base64 内嵌会让载荷膨胀到 MB 级，编辑器转换失败直接降级纯文本）。
  function extractImages(md) {
    // HTML <img>（微信/Typora 导出常见）先转 Markdown 图再走同一扫描器，
    // 此前标签原文印进正文且 src 里的裸 URL 被自动链接拆碎。
    let src = String(md == null ? '' : md).replace(/<img\b[^>]*>/gi, (tag) => {
      const attr = (name) => {
        const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|' + "'([^']*)'" + '|([^\\s>]+))', 'i'));
        return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) : '';
      };
      const url = attr('src').replace(/&amp;/g, '&');
      const alt = attr('alt').replace(/[\[\]]/g, '');
      return url ? '![' + alt + '](' + url + ')' : alt;
    });
    const images = [];
    // 引用式图片定义先收集（![alt][ref]/![alt] 此前整张丢图只剩 alt）；
    // 定义行本身留给 mdToHtml 摘除。重复定义首个生效。
    const imgRefs = {};
    src.split('\n').forEach((l) => {
      const m = l.match(/^ {0,3}\[([^\]]+)\]:[ \t]*(\S+)/);
      if (m && !Object.prototype.hasOwnProperty.call(imgRefs, refKey(m[1]))) {
        imgRefs[refKey(m[1])] = m[2].replace(/^<|>$/g, '');
      }
    });
    // 扫描器而非单正则（端到端模拟实测三类静默损坏）：带 title 的图片
    // 整张漏抽成正文乱码、URL 带平衡括号被截断留孤儿段、链接图
    // [![alt](img)](url) 留下 [ 与 ](url) 两段残文；alt 认一层嵌套 []。
    let out = '';
    let i = 0;
    let coverTaken = false;
    while (i < src.length) {
      const at = src.indexOf('![', i);
      if (at < 0) { out += src.slice(i); break; }
      // alt：括号深度计数，\] 转义不计
      let j = at + 2;
      let depth = 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') depth++;
        else if (src[j] === ']') depth--;
        j++;
      }
      const alt = depth === 0 ? src.slice(at + 2, j - 1) : null;
      let url = null;
      let end = -1;
      let degrade = false;
      if (alt != null && src[j] === '[') {
        const close = src.indexOf(']', j + 1);
        if (close > j) {
          const label = src.slice(j + 1, close) || alt;
          const refUrl = imgRefs[refKey(label)];
          if (refUrl) {
            if (/^https?:\/\/\S+$/.test(refUrl)) { url = refUrl; end = close + 1; }
            else { degrade = true; end = close + 1; }
          }
        }
      } else if (alt != null && src[j] !== '(') {
        const refUrl = imgRefs[refKey(alt)];
        if (refUrl) {
          if (/^https?:\/\/\S+$/.test(refUrl)) { url = refUrl; end = j; }
          else { degrade = true; end = j; }
        }
      }
      if (alt != null && src[j] === '(') {
        // (url "title")：URL 认平衡括号，title 认 "…"/'…'/(…)
        let k = j + 1;
        while (k < src.length && /\s/.test(src[k])) k++;
        const urlStart = k;
        let paren = 0;
        while (k < src.length) {
          const ch = src[k];
          if (ch === '(') paren++;
          else if (ch === ')') { if (paren === 0) break; paren--; }
          else if (/\s/.test(ch) && paren === 0) break;
          k++;
        }
        const rawUrl = src.slice(urlStart, k).replace(/^<|>$/g, '');
        let m = k;
        while (m < src.length && /\s/.test(src[m])) m++;
        if (src[m] === '"' || src[m] === "'") {
          const close = src.indexOf(src[m], m + 1);
          m = close < 0 ? -1 : close + 1;
          while (m > 0 && m < src.length && /\s/.test(src[m])) m++;
        }
        if (m > 0 && src[m] === ')' && /^https?:\/\/\S+$/.test(rawUrl)) {
          url = rawUrl;
          end = m + 1;
        } else if (m > 0 && src[m] === ')') {
          // 相对路径/data:/空地址图无从下载（管线无源站 base 可解析），
          // 旧口径把 ![alt](/img/a.png) 语法原样印进文章；降级为 alt
          // 文本保留图注信息，语法不进正文。
          degrade = true;
          end = m + 1;
        }
      }
      if (url == null && !degrade) { out += src.slice(i, at + 2); i = at + 2; continue; }
      // 链接图外壳 [![alt](img)](link)：连外壳一起消费，链接目标丢弃
      // （X 文章图片节点无外链位），不留残文段。
      let start = at;
      if (at - 1 >= i && src[at - 1] === '[' && src[end] === ']' && src[end + 1] === '(') {
        const closeParen = src.indexOf(')', end + 2);
        if (closeParen > 0 && !/\s/.test(src.slice(end + 2, closeParen))) {
          start = at - 1; // [ 尚未进 out（out 只到 i），下方 slice(i,start) 自然排除
          end = closeParen + 1;
        }
      }
      out += src.slice(i, start);
      if (degrade) {
        out += alt.replace(/^\s*封面\s*[:：]?\s*/, '').trim();
        i = end;
        continue;
      }
      const token = '[[XAMIMG' + images.length + ']]';
      // 封面只认第一张：第二张「封面」此前覆盖 coverImg、第一张整张
      // 丢失；降级为正文图并剥掉封面字样免注释显示「封面：…」。
      let cover = /^\s*封面/.test(alt);
      let cleanAlt = alt;
      if (cover && coverTaken) {
        cover = false;
        cleanAlt = alt.replace(/^\s*封面\s*[:：]?\s*/, '');
      }
      if (cover) coverTaken = true;
      images.push({ alt: cleanAlt || '', url: url, token: token, cover: cover });
      out += '\n\n' + token + '\n\n';
      i = end;
    }
    return { md: out, images: images };
  }
  // 围栏代码块抽成占位符（与图片同构）：导入时逐块驱动编辑器原生 Insert → Code
  // 弹窗，代码本体不进 HTML 载荷（<pre> 粘贴必被 X 压成普通段落）。
  // 必须在 extractImages 之前跑：代码里的 ![..](..) 是代码文本，不是图片。
  // 围栏可带语言名（```powershell），闭合围栏反引号数须 ≥ 开启数，
  // 这样 ```` 包住的、内部含 ``` 的代码不会被提前截断；未闭合的围栏收到文末。
  function extractCodeBlocks(md) {
    const lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').split('\n');
    const codes = [];
    const out = [];
    let i = 0;
    // frontmatter 内的缩进是 YAML 结构不是代码块，跳过其区间防误抽。
    let fmEnd = -1;
    if (/^---[ \t]*$/.test(lines[0] || '')) {
      for (let k = 1; k < lines.length; k++) {
        if (/^(---|\.\.\.)[ \t]*$/.test(lines[k])) { fmEnd = k; break; }
      }
    }
    while (i < lines.length) {
      const open = lines[i].match(/^\s*(`{3,}|~{3,})([^`~]*)$/);
      if (!open) {
        // 缩进代码块（4 空格/Tab，CommonMark）：此前压成普通段落粘连。
        // 只认空行后起块、非列表标记行；frontmatter 区间不抽。
        const prevBlank = i === 0 || /^\s*$/.test(lines[i - 1]);
        if (i > fmEnd && prevBlank && /^(?: {4}|\t)\S/.test(lines[i]) &&
            !/^(?: {4}|\t)\s*([-*+]|\d+[.、)])\s/.test(lines[i])) {
          const buf = [];
          while (i < lines.length && (/^(?: {4}|\t)/.test(lines[i]) || /^\s*$/.test(lines[i]))) {
            buf.push(lines[i].replace(/^(?: {4}|\t)/, ''));
            i++;
          }
          while (buf.length && !buf[buf.length - 1].trim()) buf.pop();
          const token2 = '[[XAMCODE' + codes.length + ']]';
          codes.push({ lang: '', code: buf.join('\n'), token: token2 });
          out.push('', token2, '');
          continue;
        }
        out.push(lines[i]); i++; continue;
      }
      const fenceLen = open[1].length;
      const fenceCh = open[1][0];
      const lang = (open[2].trim().split(/\s+/)[0] || '').toLowerCase();
      const buf = [];
      i++;
      while (i < lines.length) {
        const close = lines[i].match(/^\s*(`{3,}|~{3,})\s*$/);
        if (close && close[1][0] === fenceCh && close[1].length >= fenceLen) { i++; break; }
        buf.push(lines[i]); i++;
      }
      const token = '[[XAMCODE' + codes.length + ']]';
      codes.push({ lang: lang, code: buf.join('\n'), token: token });
      out.push('', token, '');
    }
    return { md: out.join('\n'), codes: codes };
  }
  // 取出第一个一级标题作为文章标题（要回填编辑器的独立标题框），其余正文原样返回
  function extractTitle(md) {
    // BOM（Windows 记事本另存）此前使标题正则失效、「# 标题」成正文段；
    // frontmatter 的 title: 兜底；setext 一级标题（标题行+===）同认；
    // 标题剥 Markdown 标记成纯文本再填标题框。
    let src = String(md == null ? '' : md).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    let fmTitle = '';
    const fm = stripFrontmatter(src);
    if (fm) { fmTitle = fm.title; src = fm.md; }
    const atx = src.match(/^ {0,3}#[ \t]+(.+)$/m);
    const setext = src.match(/^([^\s#>|`][^\n]*)\n=+[ \t]*$/m);
    let m = null;
    let raw = '';
    if (atx && (!setext || atx.index <= setext.index)) { m = atx; raw = atx[1]; }
    else if (setext) { m = setext; raw = setext[1]; }
    if (m) {
      return { title: plainTitle(raw) || plainTitle(fmTitle), md: src.slice(0, m.index) + src.slice(m.index + m[0].length) };
    }
    return { title: plainTitle(fmTitle), md: src };
  }
  // v1.9.113：把正文 HTML 按图片占位符段落切成片段序列——文字段与图片段交替。
  // 导入时逐段在编辑器活光标处 paste，图片天然落在它在原文中的位置，
  // 不再依赖事后定位选区（真机三轮证明那条路不可靠）。
  function splitSegments(html) {
    const parts = [];
    const re = /<p>\[\[XAM(IMG|CODE)(\d+)\]\]<\/p>/g;
    let last = 0, m;
    while ((m = re.exec(html)) !== null) {
      if (m.index > last) parts.push({ type: 'html', html: html.slice(last, m.index) });
      parts.push({ type: m[1] === 'IMG' ? 'img' : 'code', index: parseInt(m[2], 10) });
      last = m.index + m[0].length;
    }
    if (last < html.length) parts.push({ type: 'html', html: html.slice(last) });
    return parts;
  }
  // 图片注释 = markdown alt 文本（封面图除外）。分段注入只 paste 图片文件，
  // alt 不进 HTML 载荷，必须在图片落定后单独填进 X 图片节点的注释框，
  // 否则注释小字整批丢失（2026-12-16 No.8 实机）。
  function captionOf(img) {
    if (!img || img.cover) return '';
    return String(img.alt || '').replace(/\s+/g, ' ').trim();
  }

  // rev9 完整性核对纯逻辑：空白全去掉后比对（标题被合并进段落时顺序/空格
  // 都会变，旧探针取整段前 14 字含标题+正文，编辑器里顺序一变就误判
  // 「没存活」整段重粘 → 段落重复，Stone 截图实锤）。
  /* ART-IMPORT-PURE-END */

  const api = {
    mdToHtml: mdToHtml,
    extractImages: extractImages,
    extractCodeBlocks: extractCodeBlocks,
    extractTitle: extractTitle,
    splitSegments: splitSegments,
    captionOf: captionOf,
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

  /* 停止导入（Stone 2026-12-16）：面板「停止导入」点后立即终止——所有
   * wait() 等待立刻拒绝、进行中的下载 abort、注入循环逐段检查停止标记；
   * 离开文章页（关掉撰写）也自动停止并清掉待续任务，重开不续旧导入。 */
  let importRun = null;
  function stoppedError() {
    const e = new Error('import stopped');
    e.__xamImportStopped = true;
    return e;
  }
  function isStoppedErr(e) { return !!(e && e.__xamImportStopped); }
  function updateImportButtons() {
    const stop = document.getElementById('xam-art-stop');
    if (stop) stop.disabled = !importRun;
    for (const id of ['xam-art-go-url', 'xam-art-go-file']) {
      const b = document.getElementById(id);
      if (b) b.disabled = !!importRun;
    }
    // 键盘流焦点交接：开始导入禁用刚激活的导入钮→焦点移停止钮；
    // 结束禁用停止钮且焦点还在它上面→回链接导入钮。焦点在别处不抢。
    const ae = document.activeElement;
    if (importRun && ae && (ae.id === 'xam-art-go-url' || ae.id === 'xam-art-go-file') && stop) {
      stop.focus({ preventScroll: true });
    } else if (!importRun && ae && ae.id === 'xam-art-stop') {
      const go = document.getElementById('xam-art-go-url');
      if (go) go.focus({ preventScroll: true });
    }
  }
  function beginImport(log) {
    if (importRun) {
      if (log) log(t('已有导入进行中，请先点「停止导入」。'));
      return null;
    }
    importRun = { stopped: false, controllers: new Set(), waiters: new Set(), log: log || null };
    updateImportButtons();
    return importRun;
  }
  function endImport(run) {
    if (importRun === run) importRun = null; // 只清自己，防旧任务清掉新任务
    updateImportButtons();
  }
  function stopImport() {
    const run = importRun;
    if (!run) return false;
    run.stopped = true;
    importRun = null; // 立即清掉待续任务，关掉重开撰写不续旧导入
    for (const ctl of run.controllers) { try { ctl.abort(); } catch (e) {} }
    run.controllers.clear();
    for (const w of run.waiters) { clearTimeout(w.timer); w.reject(stoppedError()); }
    run.waiters.clear();
    updateImportButtons();
    if (run.log) run.log(t('⏹ 已停止导入，后续段落不再注入。'));
    return true;
  }
  function checkStopped(run) {
    if (run && run.stopped) throw stoppedError();
  }
  function wait(ms) {
    const run = importRun;
    if (!run) return new Promise((res) => setTimeout(res, ms));
    if (run.stopped) return Promise.reject(stoppedError());
    return new Promise((resolve, reject) => {
      const w = { reject, timer: setTimeout(() => { run.waiters.delete(w); resolve(); }, ms) };
      run.waiters.add(w);
    });
  }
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
  async function pasteHtmlInto(ed, html, log) {
    const text = htmlToText(html);
    const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim();
    // rev9：探针只取第一块文本。整段探针含标题+正文，标题被编辑器合并/
    // 换序后探针永不命中 → 误判没落入 → 整段重粘重复。
    const firstLine = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
    const probe = norm(firstLine).slice(0, 24);
    const countProbe = () => {
      if (!probe) return 0;
      const hay = norm(ed.textContent || '');
      let n = 0, i = 0;
      while ((i = hay.indexOf(probe, i)) >= 0) { n++; i += probe.length; }
      return n;
    };
    const beforeLen = (ed.textContent || '').length;
    const beforeCount = countProbe();
    // 成功判定：探针出现次数增加，或正文有正增量（短段不再因固定 +30 误判而重复粘贴）
    const landed = () => countProbe() > beforeCount || (ed.textContent || '').length > beforeLen;
    const waitLanded = async () => {
      for (let k = 0; k < 6; k++) { await wait(300); if (landed()) return true; }
      return landed();
    };
    const attempts = [
      () => { const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', text);
        ed.dispatchEvent(markOwnPaste(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }))); },
      () => { const dt2 = new DataTransfer(); dt2.setData('text/html', html); dt2.setData('text/plain', text);
        ed.dispatchEvent(markOwnPaste(new InputEvent('beforeinput', { inputType: 'insertFromPaste', dataTransfer: dt2, bubbles: true, cancelable: true, composed: true }))); },
      () => { document.execCommand('insertHTML', false, html); },
    ];
    for (const attempt of attempts) {
      try { attempt(); } catch (e) { log(t('paste 段异常：') + e.message); continue; }
      if (await waitLanded()) return true;
      if ((ed.textContent || '').length > beforeLen) return true; // 部分落入也停，禁止整段重粘
    }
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
  // v1.9.120：普通段落的判定放宽（原块注释未闭合，曾把下面三个函数吞进注释，
  // 2026-12-29 导入 No.14 真机报 blockDiag is not defined 后修复）。
  function blockDiag(blk) {
    if (!blk) return '无选区';
    const txt = (blk.textContent || '').replace(/\s+/g, ' ').slice(0, 18);
    return '<' + blk.tagName.toLowerCase() + '>' +
      (blk.isContentEditable === false ? '[不可编辑]' : '') +
      (blk.querySelector && blk.querySelector('img,video,figure,iframe') ? '[含媒体]' : '') +
      (txt ? ' 文本「' + txt + '」' : '[空]');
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
  // 2026-12-29 No.14 第 5 张图钉光标三连失败：旧 blockAfter 取图片块后
  // 文档序第一个块，常是 figure 内的图注块/不可编辑块，点击不落光标，
  // 编辑器把光标恢复到图前正文段；前几张「成功」多半是光标落在图注块
  // 被 following 判定误报。改：先爬到媒体容器根（figure 或只含单图+图注
  // 的 div），再在其后找第一个可编辑叶子块，跳过图注/含媒体/包装块。
  function mediaRootOf(ed, blk) {
    let root = blk;
    while (root && root.parentElement && root.parentElement !== ed) {
      const p = root.parentElement;
      if (!/^(DIV|FIGURE)$/.test(p.tagName || '')) break;
      if (p.querySelectorAll('img,video').length > 1) break;
      // 父容器若还包着正文段落/标题（figure 内的图注段除外）或空段落
      // （钉光标目标本身），说明已爬到包装层，停，目标须留在根外
      const textBlk = p.tagName !== 'FIGURE' && Array.prototype.slice.call(
        p.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre'))
        .some((el) => !root.contains(el));
      if (textBlk) break;
      root = p;
    }
    return root;
  }
  function pinTargetOk(el) {
    if (!el || el.isContentEditable === false) return false;
    if (/^FIGCAPTION$/.test(el.tagName || '')) return false;
    if (el.querySelector && el.querySelector('img,video,figure,iframe')) return false;
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt && /(提供字幕|添加字幕|字幕\s*[（(]可选[）)]|添加说明|图片说明|provide a caption|add a caption|caption\s*\(optional\))/i.test(txt)) return false;
    // 包装块（内含块级子元素）跳过，等其内叶子块；叶子才点得准
    if (el.querySelector && el.querySelector('p,div,h1,h2,h3,h4,h5,h6,li,blockquote,pre,figure')) return false;
    return true;
  }
  function blockAfter(ed, blk) {
    if (!blk) return null;
    const all = ed.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,li,blockquote,pre,figure');
    const cands = [];
    let seen = false;
    for (const el of all) {
      if (el === blk) { seen = true; continue; }
      if (!seen) continue;
      if (blk.contains(el)) continue;
      const fig = el.closest && el.closest('figure');
      if (fig && fig.contains(blk)) continue; // 同 figure 内的图注块
      if (!pinTargetOk(el)) continue;
      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (r && r.height === 0 && !(el.textContent || '').trim()) continue;
      cands.push(el);
      if (cands.length >= 4) break;
    }
    for (let i = 0; i < cands.length; i++) {
      const el = cands[i];
      const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      // 紧贴图片的短文本非段落块、其后跟着空段：是已保存的图注，跳过
      if (txt && txt.length <= 80 && !/^P$/.test(el.tagName || '') &&
          cands.slice(i + 1).some((n) => !(n.textContent || '').trim())) continue;
      return el;
    }
    return cands.length ? cands[cands.length - 1] : null;
  }
  async function waitUploadDone(ed, log) {
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) {
      const imgs = ed.querySelectorAll('img');
      const last = imgs[imgs.length - 1];
      const busy = ed.querySelector('[role="progressbar"], [data-testid*="progress" i]');
      if (last && !String(last.getAttribute('src') || '').startsWith('blob:') && !busy) return true;
      await wait(500);
    }
    log('⚠ 等图片上传收尾超时（20 秒），继续尝试钉光标');
    return false;
  }
  function clickInto(el) {
    // 先滚到视口内再取坐标：旧版不滚动，目标在折叠线下时坐标被钳到
    // 视口底边，编辑器按坐标把光标落到无关的可见段落（No.14 第 5 图）。
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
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
  function selectionIntoBlock(ed, target) {
    // focus 在前、选区在后（v1.9.121 教训：focus 会重置选区）
    try { ed.focus(); } catch (e) {}
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(target, 0);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    } catch (e) {}
  }
  async function pinCaretAfterImage(ed, log) {
    const caretOk = (root) => {
      const selBlk = selectionBlock(ed);
      if (!selBlk || root.contains(selBlk)) return null;
      const pos = root.compareDocumentPosition(selBlk) & Node.DOCUMENT_POSITION_FOLLOWING;
      if (!pos) return null;
      if (selBlk.isContentEditable === false) return null;
      if (/^FIGCAPTION$/.test(selBlk.tagName || '')) return null;
      if (selBlk.querySelector && selBlk.querySelector('img,video,figure')) return null;
      return selBlk;
    };
    for (let attempt = 1; attempt <= 3; attempt++) {
      const mediaBlk = lastMediaBlock(ed);
      if (!mediaBlk) return true;
      const root = mediaRootOf(ed, mediaBlk);
      let target = blockAfter(ed, root);
      if (!target) {
        // 图片后无可编辑块：只在光标已在图片后/无选区时开段，
        // 光标在图前正文段时开段会劈开正文，绝不做
        const selBlk0 = selectionBlock(ed);
        if (!selBlk0 || caretOk(root)) { await fireInsertParagraph(ed); target = blockAfter(ed, root); }
      }
      if (!target) { log('⚠ 钉光标第 ' + attempt + ' 次：图片后找不到可点的块'); continue; }
      if (attempt === 2) {
        // 第二轮换招：DOM 选区直设目标块首（点击被编辑器吞掉时）
        selectionIntoBlock(ed, target);
      } else {
        try { target.scrollIntoView({ block: 'center' }); } catch (e) {}
        await wait(350);
        clickInto(target);
        if (attempt === 3) {
          // 第三轮：点击后再补方向键，推编辑器把选区同步到图片后
          for (const key of ['ArrowRight', 'ArrowDown']) {
            try {
              ed.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true, cancelable: true }));
              ed.dispatchEvent(new KeyboardEvent('keyup', { key: key, bubbles: true }));
            } catch (e) {}
          }
        }
      }
      await wait(500);
      let selBlk = caretOk(root);
      if (selBlk) {
        // 字幕对话框关闭后编辑器可能异步恢复旧光标，隔 400ms 复验稳定才算钉住
        await wait(400);
        selBlk = caretOk(root);
        if (selBlk) {
          log('钉光标成功：光标块 = ' + blockDiag(selBlk));
          return true;
        }
      }
      log('⚠ 钉光标第 ' + attempt + ' 次未生效：光标块 = ' + blockDiag(selectionBlock(ed)) +
        '（目标块 = ' + blockDiag(target) + '）');
    }
    return false;
  }

  /* v1.9.124：上下文处理降为「只排雷、不停摆」。三轮真机证明：图片之后光标所在
   * 的块形态多变（P / 空 DIV / 包全文的大 DIV），逐一白名单校验只会误杀；真正会
   * 把整段粘成大字加黑的只有标题 / 引用 / 列表这三种块。所以：最近块是这三种时
   * 才尝试开段脱困（两次），其余情况一律信任编辑器活光标直接粘——用户手动在
   * 编辑器里任意位置粘贴长文都是这么工作的。脱困失败也继续粘，只在日志里标红
   * 提醒，绝不再因校验停掉整篇文章。 */
  async function ensureParagraphContext(ed, log, label) {
    let blk = selectionBlock(ed);
    log(label + '：当前光标块 = ' + blockDiag(blk));
    if (!blk || !/^(H1|H2|H3|H4|H5|H6|BLOCKQUOTE|LI|PRE)$/.test(blk.tagName || '')) return true;
    for (let attempt = 1; attempt <= 2; attempt++) {
      await fireInsertParagraph(ed);
      blk = selectionBlock(ed);
      if (!blk || !/^(H1|H2|H3|H4|H5|H6|BLOCKQUOTE|LI|PRE)$/.test(blk.tagName || '')) {
        log(label + '：已开段脱困，光标块 = ' + blockDiag(blk));
        return true;
      }
      log('⚠ ' + label + '：第 ' + attempt + ' 次开段后仍在 ' + blockDiag(blk));
    }
    log('⚠ ' + label + '：光标仍在标题类块里，已按活光标继续粘贴这一段；若这段格式异常请把日志发我');
    return true;
  }


  /* ---------------- 图片注释（最小改动：图下内联填入） ---------------- */
  // 回退整理（2026-12-16）：只保留 rev8 实机填成功的内联路径——等入口渲染、
  // 取内层可编辑元素填入、失焦提交、填后含注释即成功。删对话框逐入口试、
  // 降级段落、完整性补缺等叠加层；填不上只打日志请手动补，绝不乱序注入。
  // Stone 2026-12-16 23:50 亲眼看到入口已出现、检测却没认出来：占位可能不在
  // textContent 里（data-placeholder/aria/CSS ::before），文案也有变体
  // （添加字幕/图片说明/半角括号），几何也可能与图片底边重叠。识别一并放宽，
  // 仍靠「提示命中+图片附近+短文本」三重约束防误抓正文。
  const CAPTION_HINT_RE = /(提供字幕|添加字幕|字幕\s*[（(]可选[）)]|添加说明|图片说明|说明\s*[（(]可选[）)]|provide a caption|add a caption|add caption|caption\s*\(optional\)|image caption)/i;
  function captionLabelOf(el) {
    const parts = [el.getAttribute('placeholder'), el.getAttribute('data-placeholder'),
      el.getAttribute('aria-label'), el.getAttribute('aria-placeholder'),
      el.getAttribute('title'), el.textContent];
    for (const pseudo of ['::before', '::after']) {
      try {
        const c = getComputedStyle(el, pseudo).content;
        if (c && c !== 'none' && c !== 'normal') parts.push(c.replace(/^"|"$/g, ''));
      } catch (e) {}
    }
    return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  function captionHintOf(el) { return captionLabelOf(el); }
  // 入口与图片的几何关系放宽：可与图片底边重叠（绝对定位字幕条）、可在图片
  // 祖先容器内（figure/group 含图+字幕）、也可在编辑器外 portal 里（靠几何认）。
  function captionNearImg(ed, img, el) {
    if (!img || !el) return false;
    const imgR = img.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 || r.height > 0)) return false;
    const horiz = r.right >= imgR.left - 40 && r.left <= imgR.right + 40;
    if (horiz && r.top >= imgR.bottom - 96 && r.top <= imgR.bottom + 320 &&
        r.height <= 200) return true;
    if (el.contains && el.contains(img)) {
      return r.height <= imgR.height + 200; // 含图+字幕的容器本身
    }
    for (let anc = img.parentElement, d = 0; anc && anc !== ed && d < 4;
         anc = anc.parentElement, d++) {
      if (anc.contains(el) && !(el.contains && el.contains(img))) {
        const ar = anc.getBoundingClientRect();
        if (ar.height <= imgR.height + 320) return true;
      }
    }
    return false;
  }
  // 候选日志（Stone 要求记录便于核对）：图片附近短文本/可编辑元素逐个打
  // 标签、文本、占位、相对位置、祖先链，认不出来时一眼看出卡在哪条条件。
  function captionCandidatesLog(ed, img) {
    if (!img) return '（无图片节点）';
    const imgR = img.getBoundingClientRect();
    const seen = new Set(), rows = [];
    const scope = ed && ed.querySelectorAll ? ed : document.body;
    const els = Array.prototype.slice.call(scope.querySelectorAll(
      'button, [role="button"], figcaption, div, span, p, [contenteditable], textarea, input'));
    for (const el of els) {
      if (isOurs(el) || el === ed) continue;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      if (r.top < imgR.bottom - 120 || r.top > imgR.bottom + 360) continue;
      if (r.right < imgR.left - 40 || r.left > imgR.right + 40) continue;
      if (r.height > 200) continue;
      const label = captionLabelOf(el);
      const editable = isCaptionEditable(el);
      if (!editable && (!label || label.length > 60)) continue;
      const key = el.tagName + '|' + label.slice(0, 30) + '|' + Math.round(r.top);
      if (seen.has(key)) continue;
      seen.add(key);
      const chain = [];
      for (let anc = el.parentElement, d = 0; anc && anc !== ed && d < 3;
           anc = anc.parentElement, d++) chain.push(anc.tagName.toLowerCase());
      rows.push({ dist: Math.abs(r.top - imgR.bottom), txt:
        '<' + el.tagName.toLowerCase() + (editable ? ' 可编辑' : '') +
        (el.querySelector && el.querySelector('img,video') ? ' 含媒体' : '') +
        ' 文本「' + label.slice(0, 30) + '」@底边' +
        (r.top >= imgR.bottom ? '+' : '') + Math.round(r.top - imgR.bottom) +
        ' ' + Math.round(r.width) + 'x' + Math.round(r.height) +
        (chain.length ? ' 祖先:' + chain.join('>') : '') + '>' });
    }
    rows.sort((a, b) => a.dist - b.dist);
    return rows.slice(0, 8).map((x) => x.txt).join(' ') || '（图片附近无短文本候选）';
  }
  function captionEditables(ed) {
    const sel = '[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], textarea, input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])';
    const seen = new Set(), out = [];
    const collect = (scope) => {
      if (!scope || !scope.querySelectorAll) return;
      scope.querySelectorAll(sel).forEach((el) => {
        if (seen.has(el) || el === ed || isOurs(el)) return;
        seen.add(el); out.push(el);
      });
    };
    collect(ed); collect(document.body);
    return out;
  }
  function captionVisible(el) {
    try {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }
  function hoverImage(img) {
    const r = img.getBoundingClientRect();
    const x = Math.max(1, Math.min(innerWidth - 2, r.left + r.width / 2));
    const y = Math.max(1, Math.min(innerHeight - 2, r.top + r.height / 2));
    const opts = { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window };
    for (const type of ['pointerover', 'mouseover', 'pointermove', 'mousemove']) {
      try { img.dispatchEvent(new MouseEvent(type, opts)); } catch (e) {}
    }
  }
  // hover/点击后 X 唤出的「添加说明」入口（按钮或 role=button，祖先外也找）
  /* Stone 截图确证交互（2026-12-16）：点图片弹「编辑字幕」对话框，输入框占位
   * 「提供字幕（可选）」，右上「移除/保存」。主路径按此走；保存按钮只在对话框
   * 容器内找，绝不点「移除」。对话框没出现才退 hover/添加说明/diff 扩宽查找。 */
  async function fillCaptionInput(cap, caption) {
    clickInto(cap);
    await wait(300);
    if (cap.tagName === 'TEXTAREA' || cap.tagName === 'INPUT') {
      const proto = cap.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(cap, caption); else cap.value = caption;
      cap.dispatchEvent(new Event('input', { bubbles: true }));
      cap.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      try { document.execCommand('selectAll', false, null); } catch (e) {}
      try { document.execCommand('insertText', false, caption); } catch (e) {}
    }
    await wait(400);
    return String((cap.tagName === 'TEXTAREA' || cap.tagName === 'INPUT' ? cap.value : cap.textContent) || '')
      .replace(/\s+/g, ' ').trim();
  }
  /* Stone 补截图（2026-12-16）：图片下方有「提供字幕（可选）」小字入口，
   * hover 图片左上出现「编辑」黑钮。优先级：图下入口 → hover 编辑钮 → 点图片。 */
  function findCaptionEntryBelow(ed, img) {
    if (!img) return null;
    const imgR = img.getBoundingClientRect();
    // 全文档找（入口可能在编辑器外 portal），靠提示命中+图片附近几何约束
    const cands = Array.prototype.slice.call(document.querySelectorAll(
      'button, [role="button"], figcaption, div, span, p, [contenteditable], textarea, input'));
    let best = null, bestScore = -Infinity;
    for (const el of cands) {
      if (isOurs(el) || el === ed || !captionVisible(el)) continue;
      const label = captionLabelOf(el);
      if (!label || label.length > 60 || !CAPTION_HINT_RE.test(label)) continue;
      if (!captionNearImg(ed, img, el)) continue;
      const r = el.getBoundingClientRect();
      // 离图片底边近、面积小（深层元素）者优先，防抓含图大容器
      let score = -Math.abs(r.top - imgR.bottom) - Math.min(60, (r.width * r.height) / 8000);
      if (isCaptionEditable(el)) score += 30;
      if (el.querySelector && el.querySelector('img,video')) score -= 20;
      if (score > bestScore) { bestScore = score; best = el; }
    }
    if (!best) return null;
    // Stone 2026-12-17 截图+日志：图下「提供字幕（可选）」div/span 很快出现
    // 且候选日志已抓到，却始终没点。根因：这里往上爬 closest 按钮，常爬到
    // 含图片的媒体块容器，填入循环见含媒体就跳过点击，入口从没被激活。
    // 只在按钮容器不含媒体时才爬；含媒体就点候选 div/span 本身（事件冒泡）。
    const btn = best.closest && best.closest('button, [role="button"]');
    return (btn && !(btn.querySelector && btn.querySelector('img,video'))) ? btn : best;
  }
  // 入口若仍是含媒体容器，下降到其内图下字幕提示元素本身再点，绝不点媒体块
  function captionEntryClickTarget(entry, img) {
    if (!entry) return null;
    if (!(entry.querySelector && entry.querySelector('img,video'))) return entry;
    let best = null, bestScore = -Infinity;
    const cands = entry.querySelectorAll('div, span, p, figcaption, [role="button"], button');
    for (const el of cands) {
      if (isOurs(el) || !captionVisible(el)) continue;
      if (el.querySelector && el.querySelector('img,video')) continue;
      const label = captionLabelOf(el);
      if (!label || label.length > 60 || !CAPTION_HINT_RE.test(label)) continue;
      const r = el.getBoundingClientRect();
      const score = -Math.min(60, (r.width * r.height) / 8000);
      if (score > bestScore) { bestScore = score; best = el; }
    }
    return best;
  }
  // 点击激活后可能弹「编辑字幕」对话框（输入框占位「提供字幕（可选）」，
  // 几何不在图片附近）或入口本身变可编辑：全文档找占位命中的输入框，
  // 以及当前焦点落在图下附近的可编辑元素。
  function findActivatedCaptionInput(ed, img) {
    const dlg = findCaptionDialog();
    if (dlg) return dlg.input;
    for (const el of captionEditables(ed)) {
      if (!captionVisible(el)) continue;
      if (el.querySelector && el.querySelector('img,video')) continue;
      const hint = captionHintOf(el);
      if (CAPTION_HINT_RE.test(hint) && hint.replace(/\s+/g, '').length <= 80) return el;
    }
    const ae = document.activeElement;
    if (ae && ae !== ed && isCaptionEditable(ae) && !isOurs(ae) &&
        !(ae.querySelector && ae.querySelector('img,video')) &&
        captionNearImg(ed, img, ae)) return ae;
    return null;
  }
  /* Stone 实测截图（2026-12-17）：点图下注释入口成功弹出「编辑字幕」
   * 对话框（图片预览+占位「提供字幕（可选）」输入框+右上「移除/保存」，
   * portal 挂在编辑器外），旧检测只在图片几何附近找内联可编辑框，没认出
   * 对话框，反复点入口、注释未填、光标丢失停注入。改对话框优先：全文档
   * 找「保存」按钮，向上爬祖先容器，容器内须有输入框且移除按钮/编辑字幕
   * 标题/占位提示三信号至少两个（或 role=dialog 加一个），才认作注释
   * 对话框，防误抓页面别处保存。绝不点「移除」。 */
  function findCaptionDialog() {
    const btnSel = 'button, [role="button"]';
    const inputSel = '[contenteditable="true"], [contenteditable=""], ' +
      '[contenteditable="plaintext-only"], textarea, ' +
      'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"])' +
      ':not([type="radio"]):not([type="button"]):not([type="submit"])';
    const saves = Array.prototype.slice.call(document.querySelectorAll(btnSel))
      .filter((b) => !isOurs(b) && captionVisible(b) &&
        /^(保存|save)$/i.test((b.textContent || '').replace(/\s+/g, ' ').trim()));
    let best = null, bestScore = -Infinity;
    for (const save of saves) {
      for (let anc = save.parentElement, depth = 0;
           anc && anc !== document.body && depth < 10;
           anc = anc.parentElement, depth++) {
        if (isOurs(anc) || !anc.querySelectorAll) continue;
        const inputs = Array.prototype.slice.call(anc.querySelectorAll(inputSel))
          .filter((el) => !isOurs(el) && captionVisible(el) &&
            !(el.querySelector && el.querySelector('img,video')));
        if (!inputs.length) continue;
        const btns = Array.prototype.slice.call(anc.querySelectorAll(btnSel))
          .filter((b) => !isOurs(b) && captionVisible(b));
        const remove = btns.find((b) =>
          /^(移除|remove)$/i.test((b.textContent || '').replace(/\s+/g, ' ').trim())) || null;
        const hasTitle = /编辑字幕|edit caption/i.test(anc.textContent || '');
        const hintInput = inputs.find((el) => CAPTION_HINT_RE.test(captionHintOf(el))) || null;
        const signals = (remove ? 1 : 0) + (hasTitle ? 1 : 0) + (hintInput ? 1 : 0);
        const isDialogRole = anc.getAttribute && anc.getAttribute('role') === 'dialog';
        if (signals < 2 && !(isDialogRole && signals >= 1)) continue;
        const r = anc.getBoundingClientRect();
        // 信号多、容器小（贴近对话框卡片本身）者优先，防抓到整页大容器
        const score = signals * 100 + (isDialogRole ? 20 : 0) -
          Math.min(60, (r.width * r.height) / 30000) - depth;
        if (score > bestScore) {
          bestScore = score;
          best = { root: anc, input: hintInput || inputs[0], save: save, remove: remove };
        }
      }
    }
    return best;
  }
  // 注释后光标恢复：对话框关闭/内联失焦后编辑器活光标常丢失，重新定位
  // 最后一张图片（React 可能已换节点），钉回图片后方再继续注入下一段。
  async function restoreCaretAfterCaption(ed, log) {
    try {
      const nodes = mediaNodes(ed);
      const img = nodes.length ? nodes[nodes.length - 1] : null;
      if (img) { try { img.scrollIntoView({ block: 'center' }); } catch (e) {} }
      await wait(300);
      const pinned = await pinCaretAfterImage(ed, log);
      log(pinned ? t('注释后光标已恢复到图片后方，继续注入')
                 : t('⚠ 注释后光标未能钉回图片后方，下一段注入前会再钉'));
      return pinned;
    } catch (e) {
      if (isStoppedErr(e)) throw e;
      return false;
    }
  }
  // 对话框路径：填入→回读→点保存→等对话框关闭→恢复光标。对话框已开时
  // 绝不再点图下入口（重复点击会把对话框关掉/光标打丢）。
  async function fillCaptionDialog(ed, dlg, caption, log) {
    log(t('已认出「编辑字幕」对话框，填入注释…'));
    const cap = dlg.input;
    try { cap.scrollIntoView({ block: 'center' }); } catch (e) {}
    fullMouseSeq(cap);
    try { cap.focus && cap.focus(); } catch (e) {}
    await wait(300);
    if (cap.tagName === 'TEXTAREA' || cap.tagName === 'INPUT') {
      await fillCaptionInput(cap, caption);
    } else {
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(cap);
        sel.removeAllRanges(); sel.addRange(range);
      } catch (e) {}
      let ok = false;
      try { ok = document.execCommand('insertText', false, caption); } catch (e) {}
      if (!ok || !captionTextOf(cap).includes(caption.slice(0, 12))) {
        try {
          cap.dispatchEvent(new InputEvent('beforeinput',
            { inputType: 'insertText', data: caption, bubbles: true, cancelable: true }));
          cap.dispatchEvent(new InputEvent('input',
            { inputType: 'insertText', data: caption, bubbles: true }));
        } catch (e) {}
      }
    }
    await wait(400);
    const filledText = captionTextOf(cap);
    log(t('编辑字幕对话框填后文本「') + captionLogText(filledText, caption).slice(0, 60) + '」');
    if (!filledText.includes(captionNorm(caption).slice(0, 12))) {
      log(t('⚠ 编辑字幕对话框未回读到注释，未点保存，请手动补图下小字：') + caption);
      return false;
    }
    log(t('注释对话框已填入，点击「保存」提交'));
    fullMouseSeq(dlg.save);
    try { dlg.save.click && dlg.save.click(); } catch (e) {}
    // 等对话框关闭（输入框脱离文档/不可见，或全文档再认不出注释对话框）
    const closeStart = Date.now();
    let closed = false;
    while (Date.now() - closeStart < 5000) {
      await wait(300);
      if (!cap.isConnected || !captionVisible(cap) || !findCaptionDialog()) {
        closed = true; break;
      }
    }
    log(closed ? t('✓ 编辑字幕对话框已保存关闭：') + caption
               : t('⚠ 点了保存但对话框未关闭，注释可能未提交：') + caption);
    await restoreCaretAfterCaption(ed, log);
    return closed;
  }
  function fullMouseSeq(el, opts) {
    opts = opts || {};
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    const r = el.getBoundingClientRect();
    const x = Math.max(1, Math.min(innerWidth - 2, r.left + r.width / 2));
    const y = Math.max(1, Math.min(innerHeight - 2, r.top + r.height / 2));
    let hit = null;
    try { hit = document.elementFromPoint(x, y); } catch (e) {}
    const targets = [el];
    if (hit && hit !== el && !isOurs(hit)) targets.push(hit);
    const base = { bubbles: true, cancelable: true, clientX: x, clientY: y,
      screenX: x, screenY: y, button: 0, buttons: 1, view: window,
      pointerId: 1, pointerType: 'mouse', isPrimary: true };
    const fire = (type, detail, buttons) => {
      for (const tg of targets) {
        const o = Object.assign({}, base, { detail: detail || 0, buttons: buttons == null ? 0 : buttons });
        try {
          tg.dispatchEvent(type.indexOf('pointer') === 0
            ? new PointerEvent(type, o) : new MouseEvent(type, o));
        } catch (e) {}
      }
    };
    fire('pointerover'); fire('mouseover'); fire('pointermove'); fire('mousemove');
    const rounds = opts.dbl ? 2 : 1;
    for (let i = 1; i <= rounds; i++) {
      fire('pointerdown', i, 1); fire('mousedown', i, 1);
      try { el.focus && el.focus(); } catch (e) {}
      fire('pointerup', i, 0); fire('mouseup', i, 0); fire('click', i, 0);
    }
    if (opts.dbl) fire('dblclick', 2, 0);
    const hitLabel = hit ? (hit.tagName + '「' +
      ((hit.getAttribute && (hit.getAttribute('aria-label') || '')) + ' ' +
       (hit.textContent || '')).replace(/\s+/g, ' ').trim().slice(0, 20) + '」') : '无';
    return { x: Math.round(x), y: Math.round(y), hit: hitLabel };
  }
  function captionTextOf(el) {
    return String((el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT'
      ? el.value : el.textContent)) || '').replace(/\s+/g, ' ').trim();
  }
  // 日志回读去重（Stone 2026-12-17 截图确证：图下注释实物只显示一遍，
  // 完美导入；日志填后文本却重复两遍——回读 textContent 把对话框内镜像
  // 节点拼了两份）。只修日志显示，填入/校验/保存逻辑不动，别把好用的改坏。
  function captionLogText(filledText, caption) {
    const txt = String(filledText || '').replace(/\s+/g, ' ').trim();
    const cap = String(caption || '').replace(/\s+/g, ' ').trim();
    if (cap && txt === cap + cap) return cap;
    if (txt.length % 2 === 0 && txt.slice(0, txt.length / 2) === txt.slice(txt.length / 2)) {
      return txt.slice(0, txt.length / 2);
    }
    return txt;
  }
  function isCaptionEditable(el) {
    return !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');
  }
  /* rev11（Stone rev10 日志）：图片落定快了，但内联注释元素含媒体被整跳、
   * 首图未找到内联元素，注释降级段落。rev8 内联填法曾成功，rev9 保护过宽：
   * 命中的常是含 img+字幕占位的编辑器容器。改取其内层不含媒体的可编辑
   * 子元素填（优先字幕提示命中、图下、面积小者），不整跳；未找到时扩宽：
   * 图下占位文本节点祖先链逐层取内层可编辑。 */
  function innerCaptionEditable(container, img) {
    if (!container || !container.querySelectorAll) return null;
    const imgR = img ? img.getBoundingClientRect() : null;
    let best = null, bestScore = -Infinity;
    const cands = container.querySelectorAll(
      '[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], textarea, input[type="text"]');
    for (const el of cands) {
      if (el === container || isOurs(el)) continue;
      if (el.querySelector && el.querySelector('img,video')) continue; // 只填不含媒体的内层
      const r = el.getBoundingClientRect();
      let score = 0;
      if (CAPTION_HINT_RE.test(captionHintOf(el))) score += 100;
      if (imgR && r.top >= imgR.bottom - 96 && r.top <= imgR.bottom + 320) score += 40;
      if (r.width > 0 && r.height > 0) score += 10;
      score -= Math.min(30, (r.width * r.height) / 20000); // 小者优先，防抓大段正文容器
      if (score > bestScore) { bestScore = score; best = el; }
    }
    return best;
  }
  function findInlineCaption(ed, img) {
    if (!img) return null;
    const imgR = img.getBoundingClientRect();
    const belowImg = (el) => captionNearImg(ed, img, el);
    // 1) 图下入口本身/其内层/其可编辑祖先的内层（入口即内联注释框的常见形态）
    const entry = findCaptionEntryBelow(ed, img);
    if (entry) {
      // rev8：入口容器文本是「编辑提供字幕（可选）」= 编辑钮+占位合并，
      // 先取内层可编辑元素，避免全选填入把编辑钮一起替换掉。
      const inner = innerCaptionEditable(entry, img);
      if (inner) return inner;
      if (isCaptionEditable(entry) && entry !== ed &&
          !(entry.querySelector && entry.querySelector('img,video'))) return entry;
      const anc = entry.closest && entry.closest('[contenteditable="true"], [contenteditable=""]');
      if (anc && anc !== ed && ed.contains(anc)) {
        // rev11：祖先含媒体不再整跳，取其内层不含媒体的可编辑子元素
        const ancInner = innerCaptionEditable(anc, img);
        if (ancInner) return ancInner;
        if (!(anc.querySelector && anc.querySelector('img,video'))) return anc;
      }
    }
    // 2) 编辑器内图下方的可编辑元素，占位/aria/文本命中字幕提示，取最近的；
    //    含媒体的容器降到内层可编辑子元素，不再跳过（rev11）
    let best = null, bestDist = Infinity;
    for (const el of captionEditables(ed)) {
      if (!captionVisible(el) || !belowImg(el)) continue; // portal 在编辑器外也认
      if (!CAPTION_HINT_RE.test(captionHintOf(el))) continue;
      const target = (el.querySelector && el.querySelector('img,video'))
        ? innerCaptionEditable(el, img) : el;
      if (!target) continue;
      const dist = el.getBoundingClientRect().top - imgR.bottom;
      if (dist < bestDist) { bestDist = dist; best = target; }
    }
    if (best) return best;
    // 3) rev11 扩宽：图下占位文本节点（「提供字幕（可选）」）祖先链逐层
    //    取内层可编辑——占位可能只是普通 div/span 文本，不在可编辑清单里
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!CAPTION_HINT_RE.test(node.nodeValue || '')) continue;
        let anc = node.parentElement;
        if (!anc || isOurs(anc)) continue;
        if (!captionNearImg(ed, img, anc)) continue;
        for (let depth = 0; anc && anc !== ed && depth < 5; depth++) {
          const inner = innerCaptionEditable(anc, img);
          if (inner) return inner;
          if (isCaptionEditable(anc) &&
              !(anc.querySelector && anc.querySelector('img,video'))) return anc;
          anc = anc.parentElement;
        }
      }
    } catch (e) {}
    return null;
  }
  function captionNorm(txt) {
    return String(txt || '').replace(/\s+/g, ' ').trim();
  }
  function captionShownBelow(ed, img, caption) {
    if (!img) return false;
    const needle = captionNorm(caption).slice(0, 12);
    if (!needle) return false;
    // rev8：先在图片祖先容器内找注释文本（figure/group 起向上爬 4 层，
    // 不越编辑器根）。提交后 React 常换节点，几何回读易误判未命中。
    let anc = img.closest && img.closest('figure, [role="group"]');
    if (!anc) anc = img.parentElement;
    for (let depth = 0; anc && anc !== ed && depth < 4; depth++) {
      if (captionNorm(anc.textContent).includes(needle)) return true;
      anc = anc.parentElement;
    }
    const imgR = img.getBoundingClientRect();
    const els = Array.prototype.slice.call(ed.querySelectorAll('figcaption, div, span, p'));
    return els.some((el) => {
      if (isOurs(el) || (el.querySelector && el.querySelector('img,video'))) return false;
      const r = el.getBoundingClientRect();
      return r.top >= imgR.bottom - 4 && r.top <= imgR.bottom + 240 && r.height > 0 &&
        r.height <= 200 && captionNorm(el.textContent).includes(needle);
    });
  }
  async function fillInlineCaption(ed, img, caption, log) {
    let el = null;
    // rev12（Stone rev11 日志）：rev8 成功时图片等了 20 秒入口才渲染，
    // 现在落定快入口没出来。等图下注释入口出现最长 20 秒轮询，期间每
    // 2 秒重新 hover 唤入口、每 5 秒打等待日志，出现再填；超时才降级。
    try { hoverImage(img); } catch (e) {}
    const waitStart = Date.now();
    const deadline = waitStart + 20000;
    let lastHover = waitStart, lastLog = waitStart, lastClick = 0, clickedEntry = false;
    for (;;) {
      // 对话框优先（Stone 2026-12-17 截图）：点入口弹的是「编辑字幕」
      // 对话框时先认对话框填入保存，绝不重复点入口、绝不按内联框处理；
      // 没对话框才走图下内联。每轮轮询先查，点击后 600ms 回到这里即认出。
      const dlg = findCaptionDialog();
      if (dlg) return fillCaptionDialog(ed, dlg, caption, log);
      el = findInlineCaption(ed, img);
      // 点过入口后，激活出的可编辑框可能在对话框里（不在图片几何附近）
      if (!el && clickedEntry) el = findActivatedCaptionInput(ed, img);
      if (el || Date.now() >= deadline) break;
      // 入口已出现但还不是可编辑元素（Stone 截图：图下「提供字幕（可选）」
      // div/span 很快出现、候选日志已抓到）：认出候选就点击该 div 本身激活，
      // 再轮询等可编辑元素出现填入；每 4 秒最多点一次。含媒体的容器绝不
      // 整跳——下降到字幕提示元素本身点（旧版爬到媒体块后被保护跳过，
      // 入口从没被点，干等 20 秒）。
      const entry = findCaptionEntryBelow(ed, img);
      const target = captionEntryClickTarget(entry, img);
      if (target && Date.now() - lastClick >= 4000) {
        lastClick = Date.now();
        clickedEntry = true;
        log(t('已认出注释入口但未找到可编辑元素，点击激活：') +
          target.tagName.toLowerCase() + t(' 文本「') +
          captionLabelOf(target).slice(0, 30) + '」');
        const hit = fullMouseSeq(target);
        try { target.click && target.click(); } catch (e) {}
        try { target.focus && target.focus(); } catch (e) {}
        log(t('注释入口已点击（命中 ') + hit.hit + ' @' + hit.x + ',' + hit.y +
          t('），轮询等可编辑元素出现…'));
        await wait(600);
        continue;
      }
      await wait(200);
      if (Date.now() - lastHover >= 2000) {
        lastHover = Date.now();
        try { hoverImage(img); } catch (e) {}
      }
      if (Date.now() - lastLog >= 5000) {
        lastLog = Date.now();
        log(t('等图下注释入口出现…已等 ') +
          Math.round((Date.now() - waitStart) / 1000) + t(' 秒（最长 20 秒）'));
        log(t('注释候选（图片附近）：') + captionCandidatesLog(ed, img));
      }
    }
    if (el && Date.now() - waitStart >= 4000) {
      log(t('图下注释入口已出现（等了 ') +
        Math.round((Date.now() - waitStart) / 1000) + t(' 秒）'));
    }
    if (!el) {
      log(t('⚠ 未找到图下内联注释元素，注释未填入，请手动补图下小字'));
      log(t('注释候选（图片附近）：') + captionCandidatesLog(ed, img));
      return false;
    }
    // rev9：注释元素含媒体节点时绝不直接操作——selectAll/insertText 会把图片
    // 整个替换成注释文本。rev11 不再整跳：取其内层不含媒体的可编辑子元素填，
    // 内层也没有才跳过保护图片。
    if (el.querySelector && el.querySelector('img,video')) {
      const inner = innerCaptionEditable(el, img);
      if (!inner) {
        log(t('⚠ 内联注释元素含媒体节点，跳过注释保护图片'));
        return false;
      }
      log(t('内联注释容器含媒体，取内层可编辑元素填入'));
      el = inner;
    }
    const ph = el.getAttribute('placeholder') || el.getAttribute('data-placeholder') ||
      el.getAttribute('aria-placeholder') || el.getAttribute('aria-label') || '';
    log(t('图下内联注释元素：') + el.tagName.toLowerCase() + t(' 占位「') + ph +
      t('」填前文本「') + captionTextOf(el).slice(0, 40) + '」');
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    fullMouseSeq(el);
    try { el.focus && el.focus(); } catch (e) {}
    await wait(300);
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      await fillCaptionInput(el, caption);
    } else {
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        sel.removeAllRanges(); sel.addRange(range);
      } catch (e) {}
      let ok = false;
      try { ok = document.execCommand('insertText', false, caption); } catch (e) {}
      if (!ok || !captionTextOf(el).includes(caption.slice(0, 12))) {
        try {
          el.dispatchEvent(new InputEvent('beforeinput',
            { inputType: 'insertText', data: caption, bubbles: true, cancelable: true }));
          el.dispatchEvent(new InputEvent('input',
            { inputType: 'insertText', data: caption, bubbles: true }));
        } catch (e) {}
      }
      // rev9：不再用 textContent= 兜底——会销毁容器内全部子节点（含媒体/编辑钮）
    }
    await wait(400);
    const filledText = captionTextOf(el);
    log(t('图下内联注释填后文本「') + captionLogText(filledText, caption).slice(0, 60) + '」');
    if (!filledText.includes(captionNorm(caption).slice(0, 12))) {
      log(t('⚠ 图下内联注释未回读到，注释未填入，请手动补图下小字：') + caption);
      return false;
    }
    // 点击激活若弹的是「编辑字幕」对话框，失焦不提交，须点对话框内「保存」
    // （只认与移除/编辑字幕共现的保存，绝不点移除、绝不点页面别处保存）
    try {
      const dlg = el.closest && el.closest('[role="dialog"]');
      const scope = dlg || document;
      const btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"]'))
        .filter((b) => !isOurs(b) && captionVisible(b));
      const hasRemove = btns.some((b) => /^(移除|remove)$/i.test((b.textContent || '').trim()));
      const save = (dlg || hasRemove) && btns.find((b) =>
        /^(保存|save)$/i.test((b.textContent || '').trim()));
      if (save) {
        log(t('注释对话框已填入，点击「保存」提交'));
        fullMouseSeq(save);
        await wait(600);
      }
    } catch (e) {}
    // rev8（Stone rev7 日志）：填后文本正确但几何回读未命中，被误判失败
    // 改走对话框再降级，注释反而丢。填后含注释即原生节点已收下：失焦提交
    // 后直接成功，祖先容器回读只作日志佐证，不再对话框/降级防重复。
    try {
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
      el.blur && el.blur();
    } catch (e) {}
    await wait(600);
    log(t('✓ 图下内联注释已提交：') + caption +
      (captionShownBelow(ed, img, caption) ? '' : t('（祖先容器回读未命中，填后文本已含注释）')));
    await restoreCaretAfterCaption(ed, log);
    return true;
  }

  async function fillImageCaption(ed, caption, log) {
    if (!caption) return true;
    const imgs = ed.querySelectorAll('img,video');
    const img = imgs.length ? imgs[imgs.length - 1] : null;
    if (!img) { log(t('⚠ 没找到图片节点，注释未填入：') + caption); return false; }
    try { img.scrollIntoView({ block: 'center' }); } catch (e) {}
    await wait(400);
    return fillInlineCaption(ed, img, caption, log);
  }

  /* ---------------- 原生代码块（最小改动：Insert → Code 弹窗） ---------------- */
  function visibleish(el) {
    return !!(el && (el.offsetParent !== null || el.getClientRects().length > 0));
  }
  // 一个元素可能同时有可见文本与 aria-label，且两者不一致：Insert 按钮可见文本
  // 是「Insert/插入」，aria-label 却是「Add Media/添加媒体」（x-md-to-article
  // src/editor.js insertButton() 实测口径，MIT）。v1.9.266 只取 aria-label
  // 优先的单一 label，真机三块代码全在找按钮阶段降级——故所有标签一并收集、
  // 任一命中即算匹配。
  function elLabels(el) {
    if (!el || !el.getAttribute) return [];
    const raw = [el.textContent, el.getAttribute('aria-label'),
                 el.getAttribute('title'), el.getAttribute('data-testid')];
    const out = [];
    for (const v of raw) {
      const n = String(v || '').replace(/\s+/g, ' ').trim();
      if (n && !out.includes(n)) out.push(n);
    }
    return out;
  }
  function elLabel(el) { return elLabels(el)[0] || ''; }
  function labelMatches(el, re) { return elLabels(el).some((l) => re.test(l)); }
  function visibleText(el) {
    return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  }
  // Insert 触发钮多策略候选（按可信度排序、去重、封顶防乱点）。
  // 真机形态（Stone 2026-12-16 菜单截图）：菜单项 媒体/GIF/帖子/链接预览/
  // 分割线/代码（</> 图标）/LaTeX/表格；触发钮在工具栏、疑为 + 或插入图标，
  // 可能无可见文本、无 aria-haspopup、hover 空行才显形。v1.9.267 六策略只认
  // Insert/Add Media 文本与 haspopup，+ 图标钮无一命中——本批扩宽：
  // ①可见文本 Insert/插入 ②aria Add Media/添加媒体 ③任一标签 Insert/插入
  // ④标签含 insert/插入/add media/添加媒体/添加 ⑤testid 含 insert/add
  // ⑥文本恰为 +/＋ ⑦aria-haspopup 且在编辑器附近 ⑧光标块左侧 gutter 的
  // 小图标钮（+ 钮的典型位置）⑨编辑器上方工具栏带内无标签/+ 的小图标钮。
  // 每个候选点开后必须在菜单里验到已知项（媒体/GIF/帖子/代码/LaTeX 等
  // 同级结构）才算找对，点错关菜单换下一个；已知格式化/发布类按钮永不试。
  const INSERT_EXCLUDE_RE = /^(publish|post|preview|save|drafts?|delete|close|back|undo|redo|bold|italic|underline|strikethrough|heading|quote|link|发布|发帖|预览|保存|草稿|删除|关闭|返回|撤销|重做|加粗|粗体|斜体|下划线|删除线|标题|引用|链接|列表|有序列表|无序列表)$/i;
  function insertButtonCandidates(ed) {
    const all = Array.prototype.slice.call(document.querySelectorAll(
      'button, [role="button"], [aria-haspopup], a[href="#"]'))
      .filter((el) => !el.closest('#xam-art-panel') && !el.closest('[role="dialog"]') &&
                      !el.disabled && !labelMatches(el, INSERT_EXCLUDE_RE));
    const rectOf = (el) => { try { return el.getBoundingClientRect(); } catch (e) { return null; } };
    const edRect = ed ? rectOf(ed) : null;
    const caretBlk = ed ? selectionBlock(ed) : null;
    const caretRect = caretBlk ? rectOf(caretBlk) : null;
    const nearEditor = (el) => {
      const r = rectOf(el);
      return !!(r && edRect && r.bottom >= edRect.top - 240 && r.top <= edRect.bottom + 80 &&
             r.right >= edRect.left - 160 && r.left <= edRect.right + 120);
    };
    const smallIcon = (el) => {
      const r = rectOf(el);
      return !!(r && r.width > 0 && r.width <= 64 && r.height > 0 && r.height <= 64);
    };
    const noLabel = (el) => !elLabels(el).length;
    const inGutter = (el) => {
      const r = rectOf(el);
      if (!r || !edRect || !smallIcon(el)) return false;
      const leftOfEditor = r.right <= edRect.left + 24 && r.left >= edRect.left - 160;
      const nearCaretRow = caretRect
        ? (r.bottom >= caretRect.top - 48 && r.top <= caretRect.bottom + 48)
        : (r.bottom >= edRect.top - 40 && r.top <= edRect.bottom + 40);
      return leftOfEditor && nearCaretRow && (noLabel(el) || labelMatches(el, /^(\+|＋|insert|插入|add|添加)$/i));
    };
    const inToolbarBand = (el) => {
      const r = rectOf(el);
      if (!r || !edRect || !smallIcon(el)) return false;
      const aboveEditor = r.bottom <= edRect.top + 24 && r.top >= edRect.top - 260;
      const withinX = r.right >= edRect.left - 80 && r.left <= edRect.right + 80;
      return aboveEditor && withinX && (noLabel(el) || labelMatches(el, /^(\+|＋)$/));
    };
    const strategies = [
      (el) => /^(insert|插入)$/i.test(visibleText(el)),
      (el) => labelMatches(el, /^(add media|添加媒体|新增媒体)$/i),
      (el) => labelMatches(el, /^(insert|插入)$/i),
      (el) => labelMatches(el, /(insert|插入|add media|添加媒体)/i),
      (el) => /insert|add[-_]?media/i.test(String(el.getAttribute('data-testid') || '')),
      (el) => /^(\+|＋)$/.test(visibleText(el)) && nearEditor(el),
      (el) => !!el.getAttribute('aria-haspopup') && nearEditor(el),
      (el) => inGutter(el),
      (el) => inToolbarBand(el),
    ];
    const out = [];
    for (const hit of strategies) {
      // 可见的先试，hover 才显形/opacity 隐藏的后试（el.click 仍可触发）
      const pool = all.filter(hit).sort((a, b) => (visibleish(b) ? 1 : 0) - (visibleish(a) ? 1 : 0));
      for (const el of pool) {
        if (!out.includes(el)) out.push(el);
        if (out.length >= 12) return out;
      }
    }
    return out;
  }
  // + 钮常 hover 空行才显形：先把光标块滚入视野、模拟 hover 光标块与左侧
  // gutter，再找候选。只派发 mouseover/mousemove，不点击正文，不动选区。
  async function revealInsertTrigger(ed) {
    try {
      const blk = selectionBlock(ed) || ed;
      if (blk.scrollIntoView) blk.scrollIntoView({ block: 'center' });
      await wait(250);
      const r = blk.getBoundingClientRect();
      const pts = [
        [r.left + Math.min(40, Math.max(4, r.width / 4)), r.top + Math.min(14, Math.max(4, r.height / 2))],
        [Math.max(2, r.left - 28), r.top + Math.min(14, Math.max(4, r.height / 2))],
        [Math.max(2, r.left - 12), r.top + Math.min(14, Math.max(4, r.height / 2))],
      ];
      for (const [x, y] of pts) {
        const target = document.elementFromPoint(x, y) || blk;
        for (const type of ['mouseover', 'mousemove']) {
          target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }));
        }
      }
      await wait(450);
    } catch (e) { /* hover 唤出尽力而为，失败走候选直点 */ }
  }
  // 找不到时把页面全部按钮清单打进日志（不只可见/附近：触发钮可能 hover
  // 才显形或被裁切，只打可见的会把真凶滤掉）。每项带标签/testid/haspopup/
  // 可见性/坐标，下次真机日志直接定位。
  function logInsertDiagnostics(ed, log) {
    const btns = Array.prototype.slice.call(document.querySelectorAll(
      'button, [role="button"], [aria-haspopup]'))
      .filter((el) => !el.closest('#xam-art-panel'));
    const desc = btns.slice(0, 60).map((el) => {
      const parts = elLabels(el).map((l) => l.slice(0, 32));
      const tid = el.getAttribute('data-testid');
      if (tid) parts.push('tid=' + tid.slice(0, 32));
      if (el.getAttribute('aria-haspopup')) parts.push('haspopup=' + el.getAttribute('aria-haspopup'));
      let geo = '';
      try {
        const r = el.getBoundingClientRect();
        geo = '@' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' +
              Math.round(r.width) + 'x' + Math.round(r.height) + (visibleish(el) ? '' : ' hidden');
      } catch (e) {}
      return '[' + (parts.join('/') || t('无标签')) + geo + ']';
    }).join(' ');
    log(t('⚠ Insert 按钮诊断（页面全部按钮，共 ') + btns.length + t(' 个）：') + (desc || t('无')));
  }
  // rev4：咱们全部 DOM 排除（写作面板/工作台/导入面板/shadow host），
  // rev3 只排 #xam-art-panel，误把写作面板当代码弹窗。
  function isOurs(el) {
    if (!el || !el.closest) return true;
    if (el.closest('#xam-art-panel, #xam-workbench-root, #xfPanel, #xfRoot, .xwb-root, .xf-panel, [id^="xam-"], [id^="xf"]')) return true;
    try { const r = el.getRootNode && el.getRootNode(); const h = r && r.host;
      if (h && /^(xam-|xf|xwb)/.test(h.id || '')) return true; } catch (e) {}
    return false;
  }
  function menuItemCandidates() {
    return Array.prototype.slice.call(document.querySelectorAll(
      '[role="menu"] [role="menuitem"], [role="menu"] button, [role="menu"] [role="button"], ' +
      '[role="menuitem"], [role="listbox"] [role="option"], ' +
      'button, [role="button"]'))
      .filter((el) => !isOurs(el) && !el.closest('[role="dialog"]'));
  }
  // 菜单项真机形态：媒体/GIF/帖子/链接预览/分割线/代码/LaTeX/表格（中文界面
  // 代码不叫 Code）。项文本可能带图标字形或副标题，故短文本包含匹配也认，
  // 但必须与同级已知项共现（菜单结构验证）才点，防误点页面别处同名元素。
  const CODE_ITEM_RE = /^(code|代码|代码块)$/i;
  const KNOWN_ITEM_RE = /^(code|代码|代码块|media|媒体|gif|posts?|帖子|divider|分割线|分隔线|table|表格|latex|link preview|链接预览)$/i;
  function itemText(el) { return visibleText(el); }
  function isCodeItem(el) {
    const txt = itemText(el);
    return CODE_ITEM_RE.test(txt) ||
      (txt.length <= 12 && /(^|\s)(code|代码|代码块)(\s|$)/i.test(txt)) ||
      labelMatches(el, CODE_ITEM_RE);
  }
  function isKnownItem(el) {
    const txt = itemText(el);
    return KNOWN_ITEM_RE.test(txt) ||
      (txt.length <= 16 && /(media|媒体|gif|posts?|帖子|divider|分割线|分隔线|table|表格|latex|link preview|链接预览|code|代码)/i.test(txt));
  }
  // 在当前 DOM 里找「Insert 菜单结构」：同容器内已知项 >=3 且含代码项，
  // 或新出现元素里已知项 >=2 且含代码项。返回代码项或 null。
  function findCodeMenuItem(before) {
    const items = menuItemCandidates();
    const fresh = before ? items.filter((el) => !before.has(el)) : items;
    const freshKnown = fresh.filter(isKnownItem);
    const freshCode = fresh.find(isCodeItem);
    if (freshCode && freshKnown.length >= 2) return freshCode;
    // 菜单容器结构：任一祖先容器内已知项 >=3（含代码）即认（菜单可能在
    // 点击前已预渲染在 DOM 里、只是隐藏，fresh 判据会漏）
    const codeItems = items.filter(isCodeItem);
    for (const ci of codeItems) {
      let n = ci.parentElement;
      for (let depth = 0; n && depth < 6; depth++, n = n.parentElement) {
        const inside = Array.prototype.slice.call(n.querySelectorAll('button, [role="button"], [role="menuitem"]'))
          .filter(isKnownItem);
        if (inside.length >= 3) return ci;
      }
    }
    if (freshCode && freshKnown.length >= 1) return freshCode;
    return null;
  }
  async function closeMenu() {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await wait(350);
  }
  async function clickCodeItemAndWaitDialog(item, log) {
    if (visibleish(item)) clickInto(item); else item.click(); // 被裁切的项没有可点坐标
    for (let k = 0; k < 16; k++) {
      await wait(250);
      const dlg = codeDialog();
      if (dlg) return dlg;
    }
    log(t('⚠ 点了 Code 项但代码弹窗没出现'));
    return null;
  }
  // 备选：空行打 / 唤菜单（块编辑器通用形态，X 是否支持未实证——只在按钮
  // 全失败后试，菜单不出现就删掉斜杠恢复原样，绝不留污染）。
  async function trySlashMenu(ed, log) {
    const blk = selectionBlock(ed);
    if (!blk || !blockIsEmpty(blk)) return null;
    const before = new Set(menuItemCandidates());
    try {
      ed.focus();
      document.execCommand('insertText', false, '/');
    } catch (e) { return null; }
    let item = null;
    for (let k = 0; k < 6 && !item; k++) {
      await wait(300);
      item = findCodeMenuItem(before);
    }
    if (!item) {
      // 清理斜杠：beforeinput 删除 + execCommand 兜底，验块恢复为空
      try {
        ed.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true, composed: true }));
      } catch (e) {}
      await wait(250);
      if (!blockIsEmpty(selectionBlock(ed) || blk)) {
        try { document.execCommand('delete', false, null); } catch (e) {}
        await wait(250);
      }
      log(blockIsEmpty(selectionBlock(ed) || blk)
        ? t('⚠ 斜杠菜单未出现，已删斜杠恢复空行')
        : t('⚠ 斜杠菜单未出现且斜杠没删干净，请手动删掉空行里的 /'));
      return null;
    }
    log(t('✓ 斜杠菜单已唤出，点代码项'));
    return clickCodeItemAndWaitDialog(item, log);
  }
  async function openCodeDialog(ed, log) {
    await revealInsertTrigger(ed);
    const cands = insertButtonCandidates(ed);
    log(t('Insert 触发候选 ') + cands.length + t(' 个，逐个试开验证菜单结构…'));
    for (const btn of cands) {
      const before = new Set(menuItemCandidates());
      if (visibleish(btn)) clickInto(btn); else btn.click();
      let item = null;
      for (let k = 0; k < 8 && !item; k++) {
        await wait(250);
        item = findCodeMenuItem(before);
      }
      if (!item) {
        log(t('⚠ Insert 候选「') + (elLabel(btn) || t('无标签')) +
            t('」打开的菜单里没找到 Code（代码）项，换下一个候选'));
        await closeMenu();
        continue;
      }
      const dlg = await clickCodeItemAndWaitDialog(item, log);
      if (dlg) return dlg;
      return null;
    }
    const slashDlg = await trySlashMenu(ed, log);
    if (slashDlg) return slashDlg;
    log(t('⚠ 没找到 Insert（插入）按钮'));
    logInsertDiagnostics(ed, log);
    return null;
  }
  function codeDialog() {
    const dlgs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"]'))
      .filter((el) => !isOurs(el) && el.querySelector('textarea'));
    return dlgs[dlgs.length - 1] || null;
  }
  function setNativeValue(el, value) {
    // React 受控组件：走原型 setter 再派发 input，React 才认账（同 fillTitle 文本框写法）
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // 语言名归一：大小写/空格/连字符/下划线不敏感（PowerShell vs powershell
  // 真机没匹配上的根因之一），别名先映射到规范名再比。
  const LANG_ALIASES = { ps1: 'powershell', pwsh: 'powershell', ps: 'powershell',
    js: 'javascript', ts: 'typescript', sh: 'bash', shell: 'bash', zsh: 'bash',
    py: 'python', rb: 'ruby', cs: 'csharp', 'c#': 'csharp', cpp: 'c++',
    'objective-c': 'objectivec', objc: 'objectivec', yml: 'yaml', md: 'markdown' };
  const LANG_DISPLAY = { powershell: 'PowerShell', javascript: 'JavaScript',
    typescript: 'TypeScript', csharp: 'C#', 'c++': 'C++', objectivec: 'Objective-C' };
  function normLang(v) {
    return String(v || '').toLowerCase().replace(/[\s_-]+/g, '');
  }
  function langMatches(text, want) {
    const n = normLang(text), w = normLang(want);
    return !!n && !!w && (n === w || n.startsWith(w) || w.startsWith(n));
  }
  async function pickCodeLanguage(dlg, lang, log) {
    if (!lang) return;
    const want = LANG_ALIASES[String(lang).toLowerCase()] || String(lang).toLowerCase();
    const display = LANG_DISPLAY[want] || want;
    const sel = dlg.querySelector('select');
    if (sel) {
      const opt = Array.prototype.slice.call(sel.options)
        .find((o) => langMatches(o.value, want) || langMatches(o.textContent, want));
      if (opt) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, opt.value);
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        log(t('代码语言已选：') + display);
        return;
      }
    }
    // 自定义下拉：触发器可能是 combobox input、带 haspopup 的按钮，或文本为
    // 当前语言（如 Plain text/纯文本）的按钮。先点开，再在搜索框里输入
    // 规范大小写（PowerShell）与小写各试一轮，建议项可能渲染在弹窗外的
    // portal 里，故全文档找；只点归一后命中的建议项，绝不盲点第一个
    // （旧版盲点 opts[0] 会选错语言）。
    const findOptions = () => Array.prototype.slice.call(document.querySelectorAll(
      '[role="option"], [role="listbox"] [role="menuitem"], [role="menu"] [role="menuitem"]'))
      .filter((o) => !isOurs(o) && (dlg.contains(o) || o.closest('[role="listbox"], [role="menu"]')));
    const tryPickOption = async () => {
      for (let k = 0; k < 6; k++) {
        await wait(200);
        const opt = findOptions().find((o) => elLabels(o).some((l) => langMatches(l, want)));
        if (opt) {
          if (visibleish(opt)) clickInto(opt); else opt.click();
          await wait(200);
          log(t('代码语言已选：') + display);
          return true;
        }
      }
      return false;
    };
    try {
      let input = dlg.querySelector('input:not([type="file"])');
      if (!input) {
        const trigger = Array.prototype.slice.call(dlg.querySelectorAll('button, [role="button"], [role="combobox"]'))
          .find((el) => el.getAttribute('aria-haspopup') ||
            labelMatches(el, /(language|语言|plain ?text|纯文本|text)$/i));
        if (trigger) {
          if (visibleish(trigger)) clickInto(trigger); else trigger.click();
          await wait(350);
          dlg = codeDialog() || dlg;
          input = dlg.querySelector('input:not([type="file"])'); // 只找弹窗内，绝不全文档
          if (!input && await tryPickOption()) return;
        }
      }
      if (input) {
        for (const term of [display, want]) {
          input.focus();
          if (input.click) input.click();
          await wait(150);
          setNativeValue(input, '');
          setNativeValue(input, term);
          input.dispatchEvent(new KeyboardEvent('keydown', { key: term.slice(-1), bubbles: true }));
          input.dispatchEvent(new KeyboardEvent('keyup', { key: term.slice(-1), bubbles: true }));
          if (await tryPickOption()) return;
          // 建议列表已开但无精确项：方向键+回车选高亮项前先验列表里确有
          // 含 want 的文本，否则不按（防选错）
          const anyHit = findOptions().some((o) => normLang(elLabel(o)).includes(normLang(want)));
          if (anyHit) {
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            await wait(150);
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            await wait(250);
            const now = (input.value || '') + ' ' + elLabel(input);
            if (langMatches(now, want)) { log(t('代码语言已选：') + display); return; }
          }
        }
      }
    } catch (e) { /* 语言是尽力而为，失败按纯等宽继续 */ }
    log(t('代码语言选择器没匹配上「') + lang + t('」，按纯等宽代码块插入'));
    logDialogDiagnostics(dlg, log);
  }
  // 弹窗全部按钮/输入清单（确认钮或语言没找到时打进日志，下次真机直接定位）
  function logDialogDiagnostics(dlg, log) {
    try {
      const btns = Array.prototype.slice.call(dlg.querySelectorAll('button, [role="button"]'));
      const desc = btns.slice(0, 30).map((el) => {
        const parts = elLabels(el).map((l) => l.slice(0, 28));
        const tid = el.getAttribute('data-testid');
        if (tid) parts.push('tid=' + tid.slice(0, 28));
        if (el.getAttribute('type')) parts.push('type=' + el.getAttribute('type'));
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') parts.push('disabled');
        let geo = '';
        try {
          const r = el.getBoundingClientRect();
          geo = '@' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' +
                Math.round(r.width) + 'x' + Math.round(r.height) + (visibleish(el) ? '' : ' hidden');
          const bg = window.getComputedStyle(el).backgroundColor;
          if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') geo += ' bg=' + bg;
        } catch (e) {}
        return '[' + (parts.join('/') || t('无标签')) + geo + ']';
      }).join(' ');
      const inputs = Array.prototype.slice.call(dlg.querySelectorAll('input, select'))
        .map((el) => '[' + el.tagName.toLowerCase() +
          (el.getAttribute('placeholder') ? ' ph=' + el.getAttribute('placeholder').slice(0, 24) : '') +
          (el.getAttribute('aria-label') ? ' aria=' + el.getAttribute('aria-label').slice(0, 24) : '') +
          ' val=' + String(el.value || '').slice(0, 24) + ']').join(' ');
      log(t('⚠ 代码弹窗诊断（按钮共 ') + btns.length + t(' 个）：') + (desc || t('无')) +
          (inputs ? ' ' + t('输入框：') + inputs : ''));
    } catch (e) { /* 诊断尽力而为 */ }
  }
  // 确认钮多策略（真机 268：弹窗已开、旧版只认整词 Insert/插入等，没命中）：
  // ①整词 插入/确定/确认/完成/保存/添加/Insert/Done/Save/Confirm/OK/Apply
  // ②短标签包含上述词（插入代码/Insert code）③testid 含 insert/confirm/
  // submit/done/save ④主按钮启发式：可见、非取消/关闭/语言触发器，背景为
  // 饱和色或 type=submit 或 class 含 primary，取最靠右下者；仍无则取弹窗
  // 底部最右的可见非取消按钮（图标钮形态）。取消/关闭/返回/删除永不点。
  const CONFIRM_EXCLUDE_RE = /^(cancel|close|back|delete|remove|取消|关闭|返回|删除|移除|×|✕|x)$/i;
  function findCodeConfirm(dlg) {
    const btns = Array.prototype.slice.call(dlg.querySelectorAll('button, [role="button"]'))
      .filter((el) => !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
                      !labelMatches(el, CONFIRM_EXCLUDE_RE));
    const exact = /^(insert|插入|add|添加|done|完成|save|保存|confirm|确认|确定|ok|apply|应用|submit|提交)$/i;
    const contains = /(insert|插入|confirm|确认|确定|done|完成|save|保存|submit|提交)/i;
    let hit = btns.find((el) => labelMatches(el, exact));
    if (hit) return hit;
    hit = btns.find((el) => elLabels(el).some((l) => l.length <= 16 && contains.test(l)));
    if (hit) return hit;
    hit = btns.find((el) => /(insert|confirm|submit|done|save)/i.test(String(el.getAttribute('data-testid') || '')));
    if (hit) return hit;
    const dlgRect = (() => { try { return dlg.getBoundingClientRect(); } catch (e) { return null; } })();
    const isLangTrigger = (el) => !!el.getAttribute('aria-haspopup') ||
      labelMatches(el, /(language|语言|plain ?text|纯文本)$/i) ||
      elLabels(el).some((l) => Object.keys(LANG_DISPLAY).some((k) => langMatches(l, k)) ||
        /^(bash|python|javascript|typescript|java|c\+\+|c#|go|rust|sql|html|css|json|yaml|markdown|text)$/i.test(l));
    const visible = btns.filter((el) => visibleish(el) && !isLangTrigger(el));
    const saturatedBg = (el) => {
      try {
        const m = String(window.getComputedStyle(el).backgroundColor)
          .match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!m) return false;
        const [r, g, b] = [+m[1], +m[2], +m[3]];
        const a = m[4] === undefined ? 1 : +m[4];
        return a > 0.5 && (Math.max(r, g, b) - Math.min(r, g, b)) > 40;
      } catch (e) { return false; }
    };
    const score = (el) => {
      let sc = 0;
      if (el.getAttribute('type') === 'submit') sc += 4;
      if (/primary/i.test(String(el.className || ''))) sc += 3;
      if (saturatedBg(el)) sc += 3;
      try {
        const r = el.getBoundingClientRect();
        if (dlgRect && r.top > dlgRect.top + dlgRect.height * 0.55) sc += 2; // 底部区
        sc += Math.min(2, Math.max(0, (r.left - (dlgRect ? dlgRect.left : 0)) / 400)); // 靠右
        if (r.width >= 56 && r.height >= 28) sc += 1; // 主按钮尺寸
      } catch (e) {}
      return sc;
    };
    const ranked = visible.map((el) => ({ el, sc: score(el) })).sort((a, b) => b.sc - a.sc);
    if (ranked.length && ranked[0].sc >= 4) return ranked[0].el;
    // 最后兜底：底部区最右的可见按钮（图标钮），且弹窗里可见按钮不多
    if (ranked.length && visible.length <= 4) {
      const bottom = visible.filter((el) => {
        try {
          const r = el.getBoundingClientRect();
          return dlgRect && r.top > dlgRect.top + dlgRect.height * 0.55;
        } catch (e) { return false; }
      }).sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left);
      if (bottom.length) return bottom[0];
    }
    return null;
  }
  function codeBlockNodes(ed) {
    return Array.prototype.slice.call(ed.querySelectorAll(
      'pre, [class*="code-block" i], [class*="codeblock" i], [data-testid*="code" i]'));
  }
  async function insertNativeCode(ed, codeSeg, log) {
    const norm = (v) => String(v || '').replace(/\s+/g, ' ').trim();
    const probe = norm(codeSeg.code).slice(0, 40);
    const beforeBlocks = codeBlockNodes(ed).length;
    const dlg0 = await openCodeDialog(ed, log);
    if (!dlg0) return { ok: false, stage: 'menu' };
    let dlg = codeDialog() || dlg0;
    const ta = dlg.querySelector('textarea');
    try { ta.focus(); setNativeValue(ta, codeSeg.code); } catch (e) {
      log(t('⚠ 代码弹窗填入异常：') + e.message);
      return { ok: false, stage: 'fill' };
    }
    await wait(300);
    dlg = codeDialog() || dlg;
    if (!dlg.querySelector('textarea') || dlg.querySelector('textarea').value !== codeSeg.code) {
      log(t('⚠ 代码弹窗填入后回读不一致'));
      return { ok: false, stage: 'fill' };
    }
    await pickCodeLanguage(dlg, codeSeg.lang, log);
    await wait(200);
    dlg = codeDialog() || dlg;
    // 语言下拉可能还开着遮住确认钮：点回 textarea 收起（不用 Esc，怕关弹窗）
    try { const ta2 = dlg.querySelector('textarea'); if (ta2) ta2.focus(); } catch (e) {}
    await wait(150);
    // 确认钮可能填入/选语言后才启用或渲染：轮询重查约 2 秒
    let confirm = null;
    for (let k = 0; k < 8 && !confirm; k++) {
      dlg = codeDialog() || dlg;
      confirm = findCodeConfirm(dlg);
      if (!confirm) await wait(250);
    }
    if (!confirm) {
      log(t('⚠ 代码弹窗里没找到确认（Insert）按钮'));
      logDialogDiagnostics(dlg, log);
      return { ok: false, stage: 'confirm' };
    }
    log(t('代码弹窗确认按钮：') + (elLabel(confirm) || t('无标签（主按钮启发式）')));
    if (visibleish(confirm)) clickInto(confirm); else confirm.click();
    // 已确认：只等落定+回读，绝不降级重粘（防重复）
    for (let k = 0; k < 16; k++) {
      await wait(300);
      const blocks = codeBlockNodes(ed);
      const inBlock = blocks.some((b) => norm(b.textContent).includes(probe));
      if (!codeDialog() && inBlock && blocks.length > beforeBlocks) {
        log(t('✓ 原生代码块已插入') + (codeSeg.lang ? '（' + codeSeg.lang + '）' : ''));
        return { ok: true };
      }
      if (!codeDialog() && k >= 6 && norm(ed.innerText || '').includes(probe)) break;
    }
    if (norm(ed.innerText || '').includes(probe)) {
      log(t('⚠ 代码已进编辑器，但没观测到原生代码块节点特征，请实机确认样式（不重复粘贴）'));
      return { ok: true, unverified: true };
    }
    log(t('⚠ 点了确认但代码没进编辑器'));
    return { ok: false, stage: 'landed' };
  }
  async function closeCodeDialog() {
    const dlg = codeDialog();
    if (!dlg) return;
    const cancel = Array.prototype.slice.call(dlg.querySelectorAll('button, [role="button"]'))
      .find((el) => labelMatches(el, /^(cancel|取消|close|关闭)$/i));
    if (cancel) { if (visibleish(cancel)) clickInto(cancel); else cancel.click(); }
    else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(400);
  }


  // rev9：html 段拆顶层块逐块粘。标题与正文同段一次粘，caret 在段落里时
  // Lexical 把标题文本并进段落尾（截图「…运行这一条：装完一件事」），
  // 且整段探针误判重试造成重复。逐块粘 + 标题前开新段，标题独立成段。

  async function importSegments(parts, images, codes, log) {
    const run = importRun;
    const ed = await waitForEditor();
    checkStopped(run);
    if (!ed) { log('✗ 没找到文章编辑器。请先点一下正文区域再导入。'); return false; }
    log('注入前正文长度：' + (ed.innerText || '').length);
    caretToEnd(ed);
    let coverImg = null;
    let bodyOk = false;
    let seenImg = false;
    let seenCode = false;
    for (const part of parts) {
      checkStopped(run); // 停止后绝不注入下一段
      if (part.type === 'html') {
        const segText = htmlToText(part.html);
        if (!segText.trim()) continue;
        // v1.9.125：图片之后的文字段，粘之前先把光标钉回图片后方（点击式），
        // 粘之后还要验「存活」——v1.9.124 真机里段落粘进了图片节点的临时容器，
        // 长度当时涨了、随后被编辑器重渲染吞掉，开局三张图连排、文字丢了好几段。
        if (seenImg || seenCode) {
          const pinned = await pinCaretAfterImage(ed, log);
          if (!pinned) { log('✗ 图片后光标钉不住，已停止注入，避免再次错乱。把这份日志发我。'); return false; }
          await ensureParagraphContext(ed, log, '图片后正文段');
        }
        let okSeg = await pasteHtmlInto(ed, part.html, log);
        checkStopped(run);
        if (okSeg && (seenImg || seenCode)) {
          const probe = segText.replace(/\s+/g, ' ').trim().slice(0, 14);
          await wait(900);
          const alive = (ed.innerText || '').replace(/\s+/g, ' ').includes(probe);
          if (!alive) {
            log('⚠ 刚粘的段落没存活（疑似被图片节点重渲染吞掉），重新钉光标再粘一次');
            okSeg = false;
            if (await pinCaretAfterImage(ed, log)) {
              okSeg = await pasteHtmlInto(ed, part.html, log);
              await wait(900);
              if (okSeg && !(ed.innerText || '').replace(/\s+/g, ' ').includes(probe)) {
                log('✗ 段落重试后仍未存活，已停止注入，避免再次错乱。把这份日志发我。');
                return false;
              }
            }
          }
        }
        if (okSeg) bodyOk = true;
        else log('⚠ 有一段正文没注入成功，已继续后面的段落（缺段位置看日志上下文）');
      } else if (part.type === 'code') {
        const codeSeg = (codes || [])[part.index];
        if (!codeSeg) continue;
        if (seenImg || seenCode) {
          const pinned = await pinCaretAfterImage(ed, log);
          if (!pinned) { log('✗ 代码块前光标钉不住，已停止注入，避免再次错乱。把这份日志发我。'); return false; }
          await ensureParagraphContext(ed, log, '代码块前正文段');
        }
        log(t('代码块（') + (codeSeg.lang || t('无语言')) + t('，') + codeSeg.code.split('\n').length + t(' 行）走原生 Insert → Code 插入…'));
        const res = await insertNativeCode(ed, codeSeg, log);
        checkStopped(run);
        if (!res.ok) {
          await closeCodeDialog();
          log(t('⚠ 原生代码块插入失败（阶段：') + res.stage + t('），已降级为普通段落粘贴代码文本'));
          await pasteHtmlInto(ed, '<p>' + esc(codeSeg.code).replace(/\n/g, '<br>') + '</p>', log);
        }
        seenCode = true;
        bodyOk = true;
      } else {
        const img = images[part.index];
        if (!img) continue;
        if (img.cover) { coverImg = img; continue; }   // 封面不进正文，最后单独写
        if (!cfg.artImages) continue;
        let file;
        try { file = await fetchAsFile(img.url); }
        catch (e) {
          checkStopped(run);
          log('✗ 图片「' + (img.alt || img.url) + '」下载失败，已跳过继续后面的内容：' + e.message); continue;
        }
        log('图片「' + (img.alt || img.url) + '」已下载（' + Math.round(file.size / 1024) + ' KB），在光标处插入…');
        const beforeCount = countImgs(ed);
        let okImg = await pasteImageAtCaret(ed, file);
        // 第十六轮 C：首 paste 慢上传时图可能在等待窗后才落节点，无条件
        // 第二 paste 会插出重复图；重试前先回读计数，落了就不重粘
        if (!okImg) { await wait(600); okImg = countImgs(ed) > beforeCount || await pasteImageAtCaret(ed, file); }
        if (okImg) {
          // 等图片节点落定 + 上传收尾，再把光标钉到图片后方（v1.9.125）
          await waitImgSettle(ed, beforeCount + 1);
          await waitUploadDone(ed, log);
          log('✓ 图片已插入并落定（光标处 paste）');
          seenImg = true;
          await fillImageCaption(ed, captionOf(img), log);
          checkStopped(run);
        } else {
          log('✗ 图片「' + (img.alt || img.url) + '」两次 paste 都没被收下——这一张请手动插到它前后两段文字之间');
        }
      }
    }
    checkStopped(run);
    log(bodyOk ? '✓ 正文分段注入完成' : '✗ 正文一段都没注入成功');
    // 封面最后写（与 v1.9.111 起的顺序一致，杜绝被正文图顶替）
    if (coverImg && cfg.artImages && cfg.artCover) {
      const inputs = listFileInputs();
      log('页面文件输入框共 ' + inputs.length + ' 个：' + inputs.map(describeInput).join(' '));
      try {
        const coverFile = await fetchAsFile(coverImg.url);
        await tryCover(coverFile, log);
      } catch (e) { log('⚠ 封面图下载失败，已跳过（正文不受影响）：' + e.message); }
    } else if (coverImg && cfg.artImages && !cfg.artCover) {
      // 关了自动封面时封面图不进正文也不设封面，此前静默整张消失
      log('封面图已跳过（设置里关了「尝试自动设置封面」）：' + coverImg.url);
    }
    log('图片阶段结束。');
    return bodyOk;
  }


  /* ---------------- 图片注入 ---------------- */

  // 第十七轮 B：抓取失败映射人话（限流/服务端/超时/断网），不裸露状态码与英文原文
  function fetchErrText(e, status) {
    const st = Number(status) || 0;
    if (st === 429) return L3('请求太频繁被限流：稍等片刻再重试，不要连续点击', 'Rate limited: wait a moment and retry', 'レート制限中です：少し待って再試行してください');
    if (st >= 500) return L3('对方服务端临时故障：稍后再重试', 'Server error on the other side: retry later', '相手側サーバー障害：後で再試行してください');
    if (st === 404) return L3('链接打不开：确认链接没写错、文章已发布且能公开访问，再重试', 'Link unreachable: check it is correct and publicly accessible, then retry', 'リンクを開けません：正しく公開されているか確認して再試行してください');
    if (st) return L3('链接打不开：确认链接可公开访问，再重试', 'Link unreachable: check it is publicly accessible, then retry', 'リンクを開けません：公開アクセス可能か確認して再試行してください');
    if (e && e.name === 'AbortError') return L3('抓取超时：网络太慢，稍后再重试', 'Fetch timed out: retry later', '取得タイムアウト：後で再試行してください');
    if (e && (e.name === 'TypeError' || /Failed to fetch|NetworkError|Load failed|Invalid URL/i.test(String(e.message || '')))) return L3('连不上该地址：检查网络与链接是否写对，再重试', 'Could not reach that address: check your network and the link, then retry', '接続できません：ネットワークとリンクを確認して再試行してください');
    return (e && e.message) || L3('抓取失败，请稍后重试', 'Fetch failed, please retry', '取得に失敗しました。再試行してください');
  }
  async function fetchAsFile(url) {
    const ctl = new AbortController();
    if (importRun) importRun.controllers.add(ctl); // 停止导入时一并 abort 下载
    const to = setTimeout(() => ctl.abort(), 30000);
    let blob;
    try {
      // 图片只认 https（本机调试 localhost 除外），不带 X Cookie
      const iu = new URL(String(url), location.origin);
      if (!(iu.protocol === 'https:' || (iu.protocol === 'http:' && (iu.hostname === 'localhost' || iu.hostname === '127.0.0.1')))) throw new Error(t('图片地址须为 https'));
      const res = await fetch(iu.toString(), { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(fetchErrText(null, res.status));
      const len = Number(res.headers && res.headers.get && res.headers.get('content-length')) || 0;
      if (len > 25 * 1024 * 1024) throw new Error(t('图片超过 25MB，已跳过'));
      // 第十六轮 C：无 content-length 时 res.blob() 会把超大响应整包读进
      // 内存才判超限；流式读、超 25MB 立即断。类型先验：错误页 HTML/SVG/
      // 视频以 200 返回时此前当图片 paste 进编辑器（type 还谎报 png）
      const ctype = String((res.headers && res.headers.get && res.headers.get('content-type')) || '').split(';')[0].trim().toLowerCase();
      if (ctype && ctype !== 'application/octet-stream' && !/^image\/(jpeg|png|gif|webp|avif)$/.test(ctype)) {
        throw new Error(L3('图片格式不支持（' + ctype + '），已跳过', 'Unsupported image type (' + ctype + '), skipped', '未対応の画像形式（' + ctype + '）のためスキップ'));
      }
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        const chunks = []; let total = 0;
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          total += part.value ? part.value.byteLength : 0;
          if (total > 25 * 1024 * 1024) { try { await reader.cancel(); } catch (e) {} throw new Error(t('图片超过 25MB，已跳过')); }
          if (part.value) chunks.push(part.value);
        }
        blob = new Blob(chunks, { type: /^image\//.test(ctype) ? ctype : '' });
      } else {
        blob = await res.blob();
      }
    } catch (e) {
      if (importRun && importRun.stopped) throw e;
      throw new Error(fetchErrText(e, 0));
    } finally {
      clearTimeout(to);
      if (importRun) importRun.controllers.delete(ctl);
    }
    if (blob.size > 25 * 1024 * 1024) throw new Error(t('图片超过 25MB，已跳过'));
    if (!blob.size) throw new Error(L3('图片格式不支持，已跳过', 'Unsupported image type, skipped', '未対応の画像形式のためスキップ'));
    if (!/^image\/(jpeg|png|gif|webp|avif)$/.test(blob.type || '')) {
      // 第十六轮 C：CDN 以 octet-stream/无类型发真图时按魔数嗅探定型，
      // 嗅不出（HTML 错误页/SVG/视频）才拒，不误杀也不误判
      const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
      const ascii = (a, b) => String.fromCharCode.apply(null, Array.from(head.slice(a, b)));
      let sniffed = '';
      if (head[0] === 0xff && head[1] === 0xd8) sniffed = 'image/jpeg';
      else if (head[0] === 0x89 && ascii(1, 4) === 'PNG') sniffed = 'image/png';
      else if (ascii(0, 4) === 'GIF8') sniffed = 'image/gif';
      else if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') sniffed = 'image/webp';
      else if (ascii(4, 8) === 'ftyp' && /^(avif|avis)$/.test(ascii(8, 12))) sniffed = 'image/avif';
      if (!sniffed) throw new Error(L3('图片格式不支持，已跳过', 'Unsupported image type, skipped', '未対応の画像形式のためスキップ'));
      blob = new Blob([blob], { type: sniffed });
    }
    // 第十六轮 C：文件名按真实类型定扩展名（URL 尾段可能是无扩展名/错扩展名/
    // 带 # 片段），编辑器按扩展名+type 双判时不误判
    const extByType = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };
    let baseName = 'image';
    try { baseName = decodeURIComponent((url.split('/').pop() || 'image').split(/[?#]/)[0]).replace(/\.[\w]+$/, '') || 'image'; } catch (e) {}
    const name = baseName.replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 80) + '.' + (extByType[blob.type] || 'png');
    if (/^image\/(webp|avif)/.test(blob.type)) {
      try {
        const bmp = await createImageBitmap(blob);
        // 第十六轮 B：25MB 内 webp/avif 可达 16383x16383，位图 ~1GB；
        // 超 64MP 不转码、回退原图文件（编辑器自行拒收优于页面 OOM）。
        if (bmp.width * bmp.height > 64 * 1024 * 1024) { if (bmp.close) bmp.close(); throw new Error('image_too_large'); }
        const scale = Math.min(1, 4096 / Math.max(bmp.width, bmp.height, 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        const jpg = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.9); });
        if (jpg) return new File([jpg], name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
      } catch (e) { /* 转码失败就用原图 */ }
    }
    return new File([blob], name, { type: blob.type });
  }
  // 回退整理漏删定义修复：countImgs 依赖 mediaNodes（回退时随叠加层误删，
  // Stone 实机导入首图即报 mediaNodes is not defined）。只数真实 img/video，
  // 排除自家面板内的图，避免计数虚高、落定误判。
  function mediaNodes(ed) {
    return Array.prototype.slice.call(ed.querySelectorAll('img,video'))
      .filter((el) => !(el.closest && el.closest('#xam-art-panel')));
  }
  function countImgs(ed) { return mediaNodes(ed).length; }
  let coverInputEl = null;   // tryCover 命中的封面输入框（仅用于诊断清单标注；v1.9.111 起正文图不再碰任何文件输入框）

  /* ---------------- 标题回填 ---------------- */
  // 标题框是独立的 contenteditable，三策略定位：A 属性带标题提示 →
  // B 占位文字「添加标题」的 contenteditable 祖先 → C 正文之前第一个可编辑区。
  // 填法 insertText 优先、纯文本 paste 兜底，每步回读校验。
  function describeEditable(el) {
    if (!el) return t('无');
    const hint = (el.getAttribute('placeholder') || el.getAttribute('data-placeholder') || el.getAttribute('aria-label') || '');
    return '<' + el.tagName.toLowerCase() + (hint ? ' hint=' + hint.slice(0, 24) : '') + t(' 高') + Math.round(el.clientHeight || 0) + '>';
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
  function describeInput(inp) {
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
  async function importMarkdown(md, log) {
    const ownRun = importRun ? null : beginImport(log);
    if (!importRun) return false; // 已有导入进行中
    try {
      return await importMarkdownInner(md, log);
    } finally {
      if (ownRun) endImport(ownRun);
    }
  }
  async function importMarkdownInner(md, log) {
    // 版本戳：扩展更新后未刷新文章页时，页面里跑的仍是旧 content script，
    // 日志无新诊断行无法区分新旧——每轮导入先打版本号+代码块驱动修订号，
    // 下次真机日志一眼可判装的/跑的是哪一版。
    let ver = '';
    try { ver = chrome.runtime.getManifest().version; } catch (e) {}
    log(t('文章导入模块 v') + (ver || t('未知')) + t('（代码块驱动 rev4+回退125基线+原生代码块+内联注释+对话框优先+注释日志去重）'));
    // 第九轮 D：空 Markdown 此前一路走到「开始注入正文」再无声结束，用户
    // 以为导完了；先拦下说清下一步。只有标题没正文同理（标题已填也不算导入）。
    if (!String(md || '').trim()) {
      log(L3('✗ 这份 Markdown 是空的，没有可导入的内容。请确认链接/文件选对了，内容不为空再导入。',
        '✗ This Markdown is empty — nothing to import. Check the link/file and that it has content, then retry.',
        '✗ この Markdown は空です。リンク／ファイルと中身を確認して再試行してください。'));
      return false;
    }
    // 先抽代码块再抽标题/图片：代码里的 # 和 ![..](..) 都是代码文本，不能误抽
    const ec = extractCodeBlocks(md);
    const tt = extractTitle(ec.md);
    if (tt.title) await fillTitle(tt.title, log);
    checkStopped(importRun);
    const ex = extractImages(tt.md);
    const html = mdToHtml(ex.md, { keepH1: true }); // 标题已抽走，正文一级标题是章节标题降 h2 保留，不再整段丢失
    if (!html.trim() && !ex.images.length && !ec.codes.length) {
      log(L3('✗ 这份 Markdown 只有标题、没有正文，已停止导入。请补上正文内容后再导入。',
        '✗ This Markdown has a title but no body — import stopped. Add body content and retry.',
        '✗ タイトルだけで本文がありません。インポートを中止しました。本文を追加して再試行してください。'));
      return false;
    }
    const imgs = cfg.artImages ? ex.images : [];
    log(t('Markdown 已转换：') + html.length + t(' 字节 HTML，图片 ') + ex.images.length + t(' 张，代码块 ') + ec.codes.length + t(' 块') +
        (cfg.artImages ? '' : t('（设置里关了自动插图，将只导入正文）')) + t('，开始注入正文…'));
    const parts = splitSegments(html);
    const ok = await importSegments(parts, imgs, ec.codes, log);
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
    if (document.getElementById('xam-art-btn')) { uiOn = true; updateImportButtons(); return; }
    const style = document.createElement('style');
    style.id = 'xam-art-style';
    style.setAttribute('data-xam-owned', '1');
    style.textContent =
      '#xam-art-btn{position:fixed;right:18px;bottom:96px;z-index:2147483000;background:#0c5b4d;color:#fff;border:none;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 10px 24px -8px rgba(12,91,77,.6);font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif}' +
      '#xam-art-panel{position:fixed;right:18px;bottom:150px;z-index:2147483000;width:360px;min-width:min(300px,calc(100vw - 36px));min-height:220px;max-width:calc(100vw - 36px);box-sizing:border-box;resize:both;overflow:hidden;background:var(--xh-bg,#fff);color:var(--xh-fg,#1c1b1a);border:1px solid #ddd6cc;border-radius:var(--xh-radius-panel,16px);box-shadow:var(--xh-shadow-panel,0 8px 28px rgba(0,0,0,.18));padding:14px;font-family:system-ui,"PingFang SC","Microsoft YaHei",sans-serif;font-size:13px;line-height:1.45;animation:xp-pop .2s cubic-bezier(.2,.8,.2,1);display:none}' +
      '#xam-art-panel h3{margin:0 0 8px;font-size:14px;cursor:grab;user-select:none;touch-action:none;display:flex;align-items:center;justify-content:space-between;gap:8px}' +
      '#xam-art-panel .xam-art-toggle{flex:none;height:26px;background:transparent;color:inherit;border:1px solid #c9c4bb;border-radius:8px;padding:0 10px;font-size:12px;font-weight:700;cursor:pointer;transition:background .15s ease,color .15s ease}' +
      '#xam-art-panel .xam-art-toggle:hover{background:rgba(83,100,113,.12)}#xam-art-panel h3:active{cursor:grabbing}' +
      'html[data-xam-theme="dark"] #xam-art-panel .xam-art-toggle{border-color:#38444d}' +
      '#xam-art-panel.xam-art-collapsed{min-height:0;min-width:0;width:196px;max-width:calc(100vw - 36px);resize:none;padding:10px 12px}' +
      '#xam-art-panel.xam-art-collapsed h3 span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#xam-art-panel.xam-art-collapsed h3{margin-bottom:0}' +
      '#xam-art-panel.xam-art-collapsed .xam-art-body{display:none}' +
      'html[data-xam-theme="dark"] #xam-art-panel{background:#16181c;color:#e7e9ea;border-color:#2f3336}html[data-xam-theme="dark"] #xam-art-panel input[type=text]{background:#202327;color:#e7e9ea;border-color:#38444d}html[data-xam-theme="dark"] #xam-art-panel .xam-art-log{background:#202327}' +
      '#xam-art-panel input[type=text]{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #c9c4bb;border-radius:8px;font-size:13px;margin:4px 0 8px}' +
      '#xam-art-panel button.act{background:#0c5b4d;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer;margin:2px 4px 2px 0;transition:background .15s ease,opacity .15s ease}' +
      '#xam-art-panel button.act:disabled{opacity:.45;cursor:default}' +
      '#xam-art-panel #xam-art-stop{background:#b3261e}' +
      '#xam-art-panel .xam-art-log{background:#f6f3ec;border-radius:8px;padding:8px 10px;margin-top:10px;white-space:pre-wrap;word-break:break-all;max-height:320px;overflow:auto;font-size:12.5px}' +
      '#xam-art-panel .xam-art-tip{color:#6f6e69;font-size:12.5px}' +
      '#xam-art-btn:focus-visible,#xam-art-panel button:focus-visible,#xam-art-panel input:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}' +
      '@media (prefers-reduced-motion:reduce){#xam-art-panel{animation:none}#xam-art-panel .xam-art-toggle,#xam-art-panel button.act{transition:none}}';
    document.documentElement.appendChild(style);
    if (!window.__xamArtResizeBound) { window.__xamArtResizeBound = true;
      window.addEventListener('resize', () => { const p = document.getElementById('xam-art-panel');
        if (p && p.style.left) { p.style.left = Math.max(0, Math.min(window.innerWidth - 80, parseFloat(p.style.left) || 0)) + 'px';
          p.style.top = Math.max(0, Math.min(window.innerHeight - 40, parseFloat(p.style.top) || 0)) + 'px'; } }, { passive: true }); }

    const btn = document.createElement('button');
    btn.id = 'xam-art-btn';
    btn.className = 'xam-art-btn';
    btn.setAttribute('data-xam-owned', '1');   // 自有节点：content 观察器跳过，防 tick 写字触发全量扫描自激
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'xam-art-panel');
    btn.textContent = licPro() ? t('📥 导入文章') : t('🔒 导入文章 Pro');
    document.body.appendChild(btn);

    const panel = document.createElement('div');
    panel.id = 'xam-art-panel';
    panel.setAttribute('data-xam-owned', '1');
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', t('X 文章导入（X-Helper）'));
    panel.innerHTML =
      '<h3><span>' + t('X 文章导入（X-Helper）') + '</span>' +
      '<button type="button" class="xam-art-toggle" id="xam-art-toggle" aria-expanded="true" aria-controls="xam-art-body">' + t('收起') + '</button></h3>' +
      '<div class="xam-art-body" id="xam-art-body">' +
      t('<div class="xam-art-tip">先新建草稿、点一下正文空白处，再导入。标题会自动回填标题框；正文图片按位置自动插入，封面最后自动设置。拖面板标题可移动，拖右下角可缩放。默认地址可在扩展设置页修改。</div>') +
      '<input type="text" id="xam-art-url" inputmode="url" autocomplete="off" aria-label="' + t('文章 Markdown 地址') + '" placeholder="https://…">' +
      '<button type="button" class="act" id="xam-art-go-url">' + t('从链接导入') + '</button>' +
      '<button type="button" class="act" id="xam-art-go-file">' + t('选 .md 文件导入') + '</button>' +
      '<button type="button" class="act" id="xam-art-copy-log">' + t('复制日志') + '</button>' +
      '<button type="button" class="act" id="xam-art-stop" disabled>' + t('停止导入') + '</button>' +
      '<input type="file" id="xam-art-file" accept=".md,.markdown,.txt" style="display:none" aria-hidden="true" tabindex="-1">' +
      '<div class="xam-art-log" id="xam-art-log" role="log" aria-live="polite">' + t('等待导入…') + '</div></div>';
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
    // 收起/展开：只留标题栏，导入中也可收起（日志照常记录，展开可见）；
    // 收起前存下缩放过的 inline 高度，展开时恢复，免得面板高度被压没。
    const toggleBtn = panel.querySelector('#xam-art-toggle');
    let artExpandedHeight = '', artExpandedWidth = '';
    // 收起缩成 196px 窄条（只够标题+展开钮，不再占编辑框）；展开恢复
    // 用户缩放过的 inline 宽高。拖过位置（inline left/top）时：收起若在
    // 右半屏锚定右缘缩宽（不向左盖编辑框），展开后夹回视口不溢出；
    // 未拖动时 right/bottom 锚定天然向右下收缩，不跳位。
    const clampArtPanel = () => {
      if (!panel.style.left) return;
      const w = panel.offsetWidth || 196, h = panel.offsetHeight || 0;
      panel.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, parseFloat(panel.style.left) || 8)) + 'px';
      if (panel.style.top) panel.style.top = Math.max(8, Math.min(window.innerHeight - h - 8, parseFloat(panel.style.top) || 8)) + 'px';
    };
    toggleBtn.addEventListener('click', (e) => { if (e.isTrusted === false) return; // 面板在 light DOM：合成 click 不开合面板（同 reply-review 口径）
      const rectBefore = panel.getBoundingClientRect();
      const collapsed = panel.classList.toggle('xam-art-collapsed');
      if (collapsed) {
        artExpandedHeight = panel.style.height; artExpandedWidth = panel.style.width;
        panel.style.height = ''; panel.style.width = '196px';
        if (panel.style.left && rectBefore.right > window.innerWidth / 2) {
          panel.style.left = (rectBefore.right - (panel.offsetWidth || 196)) + 'px'; // 锚右缘缩宽
        }
        clampArtPanel();
      } else {
        panel.style.width = artExpandedWidth; panel.style.height = artExpandedHeight;
        clampArtPanel(); // 展开恢复原宽后位置夹回视口
      }
      toggleBtn.textContent = collapsed ? t('展开') : t('收起');
      toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      // 收起时焦点若在被藏的面板体内，回交收起钮
      if (collapsed && panel.querySelector('.xam-art-body').contains(document.activeElement)) {
        toggleBtn.focus({ preventScroll: true });
      }
    });
    const setPanelOpen = (open) => {
      panel.style.display = open ? 'block' : 'none';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        panel.querySelector('#xam-art-url').value = cfg.artUrl;
        // 第十九轮 C：键盘打开面板焦点进链接框（此前焦点留在入口钮，
        // Esc 关面板 handler 挂在面板内、焦点不在内时 Esc 无效）
        panel.querySelector('#xam-art-url').focus({ preventScroll: true });
      } else if (panel.contains(document.activeElement)) {
        btn.focus({ preventScroll: true }); // 关面板不把焦点留在隐藏面板内
      }
    };
    btn.addEventListener('click', (e) => { if (e.isTrusted === false) return; // 合成 click 不开面板
      setPanelOpen(panel.style.display === 'none');
    });
    // Esc 分层：焦点在面板内时 Esc 只关面板并回焦入口钮，不穿透到 X
    // 编辑器（组词中 Esc 先取消组词，不关面板）。
    panel.addEventListener('keydown', (e) => {
      if (e.isTrusted === false || e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); e.stopPropagation();
      setPanelOpen(false);
      btn.focus({ preventScroll: true });
    });
    const proGuard = () => {
      if (licPro()) return true;
      const L = window.XAM && window.XAM.License;
      log(L ? L.lockText(t('文章导入')) : t('🔒 文章导入为 Pro 功能，请在设置页「注册许可」里激活'));
      return false;
    };
    panel.querySelector('#xam-art-stop').addEventListener('click', (e) => { if (e.isTrusted === false) return; stopImport(); }); // 合成 click 不停导入
    const goUrl = async (e) => { if (e.isTrusted === false) return; // 合成 click 不抓取 URL/不写编辑器：页面脚本改输入框值再派发 click 即可借导入写草稿，须自守
      if (!proGuard()) return;
      const run = beginImport(log);
      if (!run) return;
      const url = panel.querySelector('#xam-art-url').value.trim();
      // 第九轮 D：链接框清空点导入，此前 new URL('', origin) 解析成 x.com
      // 首页并把首页 HTML 当 Markdown 抓回来导入；空链接直接拦下。
      if (!url) { log(L3('✗ 还没填文章链接：粘贴 Markdown 的 https 链接，或点「选择 .md 文件」从本地导入。',
        '✗ No article link yet: paste the https link to the Markdown, or use the .md file picker.',
        '✗ リンクが未入力です：Markdown の https リンクを貼るか、.md ファイルを選んでください。')); endImport(run); return; }
      log(t('抓取 ') + url + ' …');
      try {
        const ctl = new AbortController();
        run.controllers.add(ctl);
        const to = setTimeout(() => ctl.abort(), 30000);
        let md;
        try {
          // 面板临时改 URL 也走设置页同口径校验：https 或 localhost，且不带 Cookie
          const au = new URL(String(url), location.origin);
          if (!(au.protocol === 'https:' || (au.protocol === 'http:' && (au.hostname === 'localhost' || au.hostname === '127.0.0.1')))) throw new Error(t('文章地址须为 https（本地调试可用 localhost）'));
          const res = await fetch(au.toString(), { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
          if (!res.ok) throw new Error(fetchErrText(null, res.status));
          // 第十七轮 B：正文流式封顶 2M 字符量级，不整包读进内存再截断
          if (res.body && typeof res.body.getReader === 'function') {
            const reader = res.body.getReader();
            const dec = new TextDecoder();
            let out = '';
            for (;;) {
              const part = await reader.read();
              if (part.done) break;
              out += dec.decode(part.value, { stream: true });
              if (out.length > 2000000) { try { await reader.cancel(); } catch (e2) {} out = out.slice(0, 2000000); break; }
            }
            md = out + dec.decode();
          } else {
            md = (await res.text()).slice(0, 2000000);
          }
        } finally { clearTimeout(to); run.controllers.delete(ctl); }
        checkStopped(run);
        await importMarkdown(md, log);
      } catch (e) {
        if (!isStoppedErr(e) && !run.stopped) {
          log(t('✗ 抓取失败：') + fetchErrText(e, 0) + t('。若是新站点，去扩展设置页保存一次该地址即可申请权限。'));
        }
      } finally { endImport(run); }
    };
    panel.querySelector('#xam-art-go-url').addEventListener('click', goUrl);
    // 链接框 Enter 直接导入（真实按键事件传入，合成守卫口径不变）
    panel.querySelector('#xam-art-url').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); goUrl(e); }
    });
    // v1.9.111：面板可拖动（拖标题栏）——日志长时能把面板拉到顺手的位置看全
    const head = panel.querySelector('h3');
    let artDragId = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.isTrusted === false) return; // 合成 pointerdown 不拖面板
      if (e.button !== 0 || !e.isPrimary || artDragId != null) return;
      if (e.target.closest && e.target.closest('#xam-art-toggle')) return; // 点收起按钮不触发拖动
      artDragId = e.pointerId;
      const r = panel.getBoundingClientRect();
      const dx = e.clientX - r.left, dy = e.clientY - r.top;
      panel.style.left = r.left + 'px';
      panel.style.top = r.top + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      const move = (ev) => {
        if (ev.pointerId !== artDragId || ev.isTrusted === false) return;
        if (ev.buttons === 0) { up(ev); return; } // 第十六轮 C：失焦丢 pointerup 后收尾，不留 artDragId 堵下一次拖动
        panel.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)) + 'px';
        panel.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px';
      };
      const up = (ev) => {
        if (ev && ev.type !== 'blur' && ev.pointerId !== artDragId) return;
        artDragId = null;
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        window.removeEventListener('blur', up);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
      window.addEventListener('blur', up); // 第十六轮 C：失焦收尾
      e.preventDefault();
    });
    // 复制完整日志：截图截不全时，直接粘贴文本反馈
    panel.querySelector('#xam-art-copy-log').addEventListener('click', async (e) => { if (e.isTrusted === false) return; // 合成 click 不写剪贴板
      if (await copyTextShared(logEl.textContent)) log(t('日志已复制到剪贴板。'));
      else log(t('复制日志失败：') + t('剪贴板不可用') + t('（可拖大面板后截图）'));
    });
    const fileInput = panel.querySelector('#xam-art-file');
    panel.querySelector('#xam-art-go-file').addEventListener('click', (e) => { if (e.isTrusted === false) return; if (proGuard()) fileInput.click(); }); // 合成 click 不开文件选择
    fileInput.addEventListener('change', async (e) => { if (e.isTrusted === false) return; // 合成 change 不导入
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const run = beginImport(log);
      if (!run) { fileInput.value = ''; return; }
      try {
        if (f.size > 5 * 1024 * 1024) { log(L3('✗ 文件超过 5MB，太大了：请拆小或删减图片链接后再导入。',
          '✗ File is over 5MB: split it or trim it, then import again.',
          '✗ ファイルが 5MB を超えています。分割・削減して再試行してください。')); return; }
        log(t('读取文件 ') + f.name + ' …');
        const md = await f.text();
        checkStopped(run);
        await importMarkdown(md, log);
      } catch (e) { if (!isStoppedErr(e) && !run.stopped) log(L3('✗ 文件没读成：确认选的是 .md 文本文件、文件没被占用，再重新选择。',
        '✗ Could not read the file: make sure it is a .md text file and not locked, then pick it again.',
        '✗ ファイルを読めませんでした。.md テキストファイルか確認して選び直してください。')); }
      finally { fileInput.value = ''; endImport(run); }
    });
    uiOn = true;
  }
  function teardownUi() {
    stopImport(); // 关掉撰写离开文章页：清掉待续任务，重开不续旧导入
    ['xam-art-btn', 'xam-art-panel', 'xam-art-style'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });
    uiOn = false;
  }
  function tick() {
    const b = document.getElementById('xam-art-btn');
    if (b) { const label = licPro() ? t('📥 导入文章') : t('🔒 导入文章 Pro'); if (b.textContent !== label) b.textContent = label; }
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

