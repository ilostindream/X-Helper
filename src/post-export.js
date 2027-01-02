/* X助手 —— 原创推文归档导出（纯函数模块，无副作用）
 *
 * 职责：把归档的推文数组渲染为单文件 HTML / Markdown / CSV 文本。
 * 由 archive-collect.js 收集落库后调用；挂载到 window.XAMPostExport，
 * 单独成文件便于用 Node vm 做真函数回归（tests/postexport.test.js）。
 *
 * 设计约束：
 *  · 输入 tw 结构与归档缓存一致：{id,ts,txt,kind,handle,counts,media,...}
 *  · 不发起任何网络请求；媒体只保留直链，不内嵌、不下载图片本体。
 *  · 所有用户可控文本一律 HTML 转义，杜绝归档文件里的脚本注入。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const root = typeof window !== 'undefined' ? window : globalThis;
  const langOf = () => { try { const l = root.XAM && root.XAM.I18n && root.XAM.I18n.getLang && root.XAM.I18n.getLang(); return l === 'en' || l === 'ja' ? l : 'zh'; } catch (e) { return 'zh'; } };
  const L3 = (zh, en, ja) => { const l = langOf(); return l === 'en' ? en : l === 'ja' ? ja : zh; };
  if (root.XAMPostExport) return;

  function esc(s) { // 统一口径 text-core（五字符全转）
    const T = typeof window !== 'undefined' && window.XAM && window.XAM.Text;
    if (T) return T.esc(s);
    return String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // 第十六轮 A：导出剥不可见毒化字符（同 text-core stripUnsafe）——归档
  // 文件被转发时 bidi 覆盖伪造昵称/帖文顺序、零宽藏字；ZWJ/ZWNJ 保留
  const stripUnsafe = (s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '');
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function dateOf(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return t('未知日期');
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function timeOf(ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function validTs(ts) {
    const n = Number(ts);
    if (!isFinite(n) || n <= 0 || n > 8640000000000000) return NaN; // 无效不冒充导出时刻
    return n >= 1e9 && n < 1e11 ? n * 1000 : n; // 第十五轮 A：秒级漂移换毫秒，导出日期不落 1970
  }

  // 先转义，再把 URL 变成可点链接；纯文本安全。
  function linkify(text) {
    const s = esc(text);
    return s.replace(/(https?:\/\/[^\s<>"']+)/g, (u) => {
      const clean = u.replace(/&amp;/g, '&');
      return '<a href="' + esc(clean) + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
    });
  }

  // 第二十五轮 B：媒体类型只认 photo/gif/video 白名单（inject mediaOf
  // 真源三值）；存量/导入的畸形条目（null、t='weird'）此前在 HTML/MD
  // 被当视频、CSV 类型列也记「视频」，三格式口径不一。编号按过滤后
  // 序号，不再因被滤条目跳号。
  function mediaList(tw) {
    if (!Array.isArray(tw.media)) return [];
    return tw.media.filter((m) => m && (m.t === 'photo' || m.t === 'gif' || m.t === 'video'));
  }
  const mediaHttps = (m) => { const u = m && m.u; return u && /^https:\/\//i.test(String(u)) ? String(u) : ''; };

  function mediaHtml(tw) {
    const imgs = [], links = [];
    mediaList(tw).forEach((m) => {
      const u = mediaHttps(m);
      // 媒体 URL 只认 https：视频 variant 原样来自 X API，javascript: 等
      // scheme 不进导出 HTML（esc 挡不住 scheme）。
      if (!u) return;
      if (m.t === 'photo' || m.t === 'gif') {
        imgs.push('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer"><img loading="lazy" src="' + esc(u) + t('" alt="媒体 ') + (imgs.length + 1) + '"></a>');
      } else {
        links.push('<a href="' + esc(u) + t('" target="_blank" rel="noopener noreferrer">视频 ') + (links.length + 1) + '</a>');
      }
    });
    let out = '';
    if (imgs.length) out += '<div class="media">' + imgs.join('') + '</div>';
    if (links.length) out += '<div class="vlinks">[' + links.join(' · ') + ']</div>';
    return out;
  }

  // 第二十五轮 B：计数只认非负有限数（数字或纯数字字符串）并取整，
  // 超 1e12 视为脏值丢弃。此前 true/[]/[5]/'  ' 都过 Number() 有限判定原样印出
  // （'♥ true'、'👁   '），负数与 1e21 印成 '-3'/'1e+21'，CSV 里对象
  // 计数印 '[object Object]'——畸形存量不编数也不印脏值，缺失即不显。
  function cleanCount(v) {
    if (typeof v !== 'number' && !(typeof v === 'string' && v.trim() !== '')) return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0 || n > 1e12) return null; // 超上限是脏值，丢弃不封顶编数
    return Math.floor(n);
  }

  function statsText(tw) {
    const c = (tw.counts && typeof tw.counts === 'object') ? tw.counts : {};
    const parts = [];
    const like = cleanCount(c.like), rt = cleanCount(c.rt), rep = cleanCount(c.rep), view = cleanCount(c.view);
    if (like != null) parts.push('♥ ' + like);
    if (rt != null) parts.push('↻ ' + rt);
    if (rep != null) parts.push('💬 ' + rep);
    if (view != null) parts.push('👁 ' + view);
    return parts.join(' · ');
  }

  function sortPosts(posts) {
    const sorted = (Array.isArray(posts) ? posts.slice() : [])
      .filter((p) => p && p.txt != null)
      .sort((a, b) => (validTs(b.ts) || 0) - (validTs(a.ts) || 0));
    // 第二十五轮 B：同 id 只导一条（数字/字符串 id 同键，留时间最新
    // 的那条）。归档对象键与条目 id 不一致的导入/存量数据此前会把
    // 同一条推文重复导出、总数虚增；无 id 条目无法判重，原样保留。
    const seen = new Map(), out = [];
    for (const p of sorted) {
      const id = (p.id == null || p.id === '') ? '' : String(p.id);
      if (id && seen.has(id)) {
        // 旧快照只补新条缺失的媒体/计数（同归档 mergeCounts 取大口径），
        // 不覆盖新条正文/时间；不改调用方原对象，合并落在副本上
        const kept = seen.get(id);
        if (!mediaList(kept).length && mediaList(p).length) kept.media = p.media;
        const kc = (kept.counts && typeof kept.counts === 'object') ? kept.counts : null;
        const pc = (p.counts && typeof p.counts === 'object') ? p.counts : null;
        if (pc) {
          if (!kc) kept.counts = Object.assign({}, pc);
          else {
            let merged = null;
            for (const k of ['like', 'rt', 'rep', 'view']) {
              const a = cleanCount(kc[k]), b = cleanCount(pc[k]);
              if (b != null && (a == null || b > a)) { merged = merged || Object.assign({}, kc); merged[k] = b; }
            }
            if (merged) kept.counts = merged;
          }
        }
        continue;
      }
      const item = id ? Object.assign({}, p) : p;
      if (id) seen.set(id, item);
      out.push(item);
    }
    return out;
  }

  function postUrl(tw) {
    // 第十五轮 C：handle/id 逐段编码——存量/导入数据带空格/括号/换行时
    // 链接不破 MD/HTML/CSV 结构（合法 handle/数字 id 编码后不变）。
    const h = tw.handle || tw.h || 'i';
    const seg = (v) => encodeURIComponent(String(v)).replace(/\(/g, '%28').replace(/\)/g, '%29'); // encodeURIComponent 不编括号，MD 目的地会被断链
    return 'https://x.com/' + seg(h) + '/status/' + seg(tw.id || '');
  }
  // MD 标题里的 handle 只作展示：剥换行/控制与 MD 结构字符并封顶，
  // crafted handle 不得在归档文件里注入标题/链接（同 benchmarks cleanLabel 口径）。
  function mdHandle(h) {
    return [...stripUnsafe(h).replace(/[\r\n\u0000-\u001f\u007f\[\]`<>#]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 60).join('') || '我'; // 第十六轮 A：码点封顶不劈代理对
  }
  // MD 媒体链接同 HTML 口径只认 https，且括号/空白/尖括号百分号编码，
  // javascript: 与 `](...)` 断链注入不进归档（此前 MD 版未过滤）。
  function mdMediaUrl(u) {
    const s = String(u || '');
    if (!/^https:\/\//i.test(s)) return '';
    return s.replace(/[\s()<>\u0000-\u001f\u007f]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));
  }

  /* ---------- HTML ---------- */

  function buildHtml(posts, meta) {
    const list = sortPosts(posts);
    const m = meta || {};
    const handle = m.handle || (list[0] && (list[0].handle || list[0].h)) || t('我');
    const groups = [];
    let curDate = null, curItems = [];
    list.forEach((tw) => {
      const d = dateOf(validTs(tw.ts));
      if (d !== curDate) {
        if (curDate != null) groups.push({ date: curDate, items: curItems });
        curDate = d; curItems = [];
      }
      curItems.push(tw);
    });
    if (curDate != null) groups.push({ date: curDate, items: curItems });

    const body = groups.map((g) => {
      const cards = g.items.map((tw) => {
        const st = statsText(tw);
        return '<article class="post">' +
          '<div class="ph"><time>' + esc(timeOf(validTs(tw.ts))) + '</time>' +
          (tw.kind === 'reply' ? t('<span class="tag">回复</span>') : '') +
          (tw.sens ? t('<span class="tag warn">敏感</span>') : '') + '</div>' +
          '<div class="txt" dir="auto">' + linkify(tw.txt).replace(/\n/g, '<br>') + '</div>' + // 第十六轮 A：RTL 帖文段落方向自适应
          mediaHtml(tw) +
          '<div class="pf"><a href="' + esc(postUrl(tw)) + t('" target="_blank" rel="noopener noreferrer">查看原推</a>') +
          (st ? '<span class="stats">' + esc(st) + '</span>' : '') + '</div>' +
          '</article>';
      }).join('\n');
      return '<section><h2>' + esc(g.date) + '<span class="cnt">' + g.items.length + t(' 条</span></h2>') + cards + '</section>';
    }).join('\n');

    const gen = dateOf(Date.now()) + ' ' + timeOf(Date.now());
    const langAttr = L3('zh-CN', 'en', 'ja');
    return '<!DOCTYPE html>\n<html lang="' + langAttr + '"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>@' + esc(handle) + t(' 原创推文归档</title>') +
      '<style>' +
      '*{box-sizing:border-box}body{margin:0;background:#f6f8fa;color:#1f2328;' +
      'font:15px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}' +
      '.wrap{max-width:760px;margin:0 auto;padding:32px 18px 64px}' +
      'header h1{font-size:22px;margin:0 0 6px}header p{color:#57606a;font-size:13px;margin:0 0 28px}' +
      'section{margin-bottom:28px}section h2{font-size:14px;color:#57606a;border-bottom:1px solid #d0d7de;' +
      'padding-bottom:6px;margin:0 0 14px;display:flex;justify-content:space-between}' +
      '.cnt{font-weight:400;color:#8c959f}' +
      '.post{background:#fff;border:1px solid #d0d7de;border-radius:10px;padding:14px 16px;margin-bottom:12px;' +
      'box-shadow:0 1px 2px rgba(31,35,40,.04)}' +
      '.ph{display:flex;gap:8px;align-items:center;color:#8c959f;font-size:12px;margin-bottom:6px}' +
      '.tag{background:#ddf4ff;color:#0969da;border-radius:9999px;padding:1px 8px}' +
      '.tag.warn{background:#fff8c5;color:#7d4e00}' +
      '.txt{white-space:normal;word-wrap:break-word;overflow-wrap:anywhere;unicode-bidi:plaintext}' +
      '.txt a{color:#0969da;text-decoration:none}.txt a:hover{text-decoration:underline}' +
      '.media{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
      '.media img{max-width:100%;max-height:360px;border-radius:8px;display:block}' +
      '.vlinks{font-size:12px;color:#0969da;margin-top:8px}' +
      '.vlinks a{color:inherit;text-decoration:none}' +
      '.pf{display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:12px}' +
      '.pf a{color:#0969da;text-decoration:none}.stats{color:#8c959f}' +
      'footer{color:#8c959f;font-size:12px;text-align:center;margin-top:40px}' +
      '@media print{body{background:#fff}.post{box-shadow:none;break-inside:avoid}}' +
      '</style></head><body><div class="wrap">' +
      '<header><h1>@' + esc(handle) + t(' · 原创推文归档</h1>') +
      t('<p>共 ') + list.length + t(' 条 · 生成于 ') + esc(gen) + t(' · X-Helper本地导出</p></header>') +
      (body || t('<p>没有符合条件的原创推文。</p>')) +
      t('<footer>由 X-Helper 在本地生成，未上传任何数据 · ') + esc(gen) + '</footer>' +
      '</div></body></html>';
  }

  /* ---------- Markdown ---------- */

  function buildMd(posts, meta) {
    const list = sortPosts(posts);
    const m = meta || {};
    const handle = m.handle || (list[0] && (list[0].handle || list[0].h)) || t('我');
    const lines = [
      '# @' + mdHandle(handle) + t(' 原创推文归档'),
      '',
      t('> 共 ') + list.length + t(' 条 · 生成于 ') + dateOf(Date.now()) + ' ' + timeOf(Date.now()) + t(' · X-Helper本地导出'),
      ''
    ];
    if (!list.length) lines.push(L3('没有符合条件的原创推文。', 'No original posts match the filters.', '条件に一致するオリジナルポストがありません。'), ''); // 空态同 HTML 版文案三语
    let curDate = null;
    list.forEach((tw) => {
      const d = dateOf(validTs(tw.ts));
      if (d !== curDate) { lines.push('## ' + d, ''); curDate = d; }
      lines.push('### ' + timeOf(validTs(tw.ts)) + (tw.kind === 'reply' ? t('（回复）') : ''), '');
      lines.push(stripUnsafe(tw.txt || '').trim(), '');
      const st = statsText(tw);
      if (st) { lines.push('> ' + st, ''); }
      if (mediaList(tw).length) {
        const ml = mediaList(tw).map((x) => [x.t === 'video' ? t('视频') : t('图'), mdMediaUrl(x.u)])
          .filter((x) => x[1]).map((x, i) => '[' + x[0] + (i + 1) + '](' + x[1] + ')'); // 编号按过滤后序号（同 HTML）
        if (ml.length) { lines.push(t('媒体：') + ml.join(' '), ''); }
      }
      lines.push(t('[查看原推](') + postUrl(tw) + ')', '');
    });
    return lines.join('\n');
  }

  /* ---------- CSV ---------- */

  function csvCell(s) {
    let v = stripUnsafe(s); // 先剥零宽/bidi 再判公式前缀，塞零宽不绕过
    // 公式注入防护：推文/昵称以 = + - @ 开头时表格软件可能当公式执行，前缀单引号中和（纯数字除外）；
    // 第十五轮 C 补全角变体 ＝＋－＠（OWASP：部分区域设置同样当公式）与 |（DDE 触发符）。
    if (/^[\s]*[=+\-@|\t\r\uff1d\uff0b\uff0d\uff20]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v.trim())) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }

  function buildCsv(posts) {
    const list = sortPosts(posts);
    const header = [t('推文ID'), t('推文链接'), t('用户名'), t('发布时间'), t('内容'), t('类型'),
      t('点赞数'), t('转发数'), t('评论数'), t('浏览量'), t('媒体类型'), t('媒体链接')];
    const rows = [header];
    list.forEach((tw) => {
      const c = (tw.counts && typeof tw.counts === 'object') ? tw.counts : {};
      const ml = mediaList(tw);
      // gif 同 mediaHtml/MD 口径；无直链的真视频仍记类型，畸形条目不记
      const types = Array.from(new Set(ml.map((m) => (m.t === 'video' ? t('视频') : t('图片'))))).join('/');
      const cnt = (v) => { const n = cleanCount(v); return n == null ? '' : n; };
      rows.push([
        tw.id, postUrl(tw), tw.handle || tw.h || '',
        (isFinite(validTs(tw.ts)) ? new Date(validTs(tw.ts)).toISOString() : ''), tw.txt,
        tw.kind === 'reply' ? t('回复') : t('原创'),
        cnt(c.like), cnt(c.rt), cnt(c.rep), cnt(c.view),
        types,
        // 第二十五轮 B：媒体链接同 HTML/MD 只认 https——此前 CSV 原样
        // 带出 javascript: 等 scheme，与另两格式口径不一
        ml.map(mediaHttps).filter(Boolean).join(' ')
      ]);
    });
    return '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  }

  root.XAMPostExport = {
    buildHtml: buildHtml,
    buildMd: buildMd,
    buildCsv: buildCsv,
    sortPosts: sortPosts,
    esc: esc,
    statsText: statsText,
    postUrl: postUrl
  };
})();
