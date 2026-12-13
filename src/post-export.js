/* X助手 —— 原创推文归档导出（纯函数模块，无副作用）
 *
 * 职责：把归档的推文数组渲染为单文件 HTML / Markdown / CSV 文本。
 * 由 backup.js 在「原创归档」模式收集完成后调用；挂载到 window.XAMPostExport，
 * 单独成文件便于用 Node vm 做真函数回归（tests/test_v1_9_96_postexport.js）。
 *
 * 设计约束：
 *  · 输入 tw 结构与 backup.js 缓存一致：{id,ts,txt,kind,handle,counts,media,...}
 *  · 不发起任何网络请求；媒体只保留直链，不内嵌、不下载图片本体。
 *  · 所有用户可控文本一律 HTML 转义，杜绝归档文件里的脚本注入。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const root = typeof window !== 'undefined' ? window : globalThis;
  if (root.XAMPostExport) return;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function dateOf(ts) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    return isFinite(n) && n > 0 ? n : Date.now();
  }

  // 先转义，再把 URL 变成可点链接；纯文本安全。
  function linkify(text) {
    const s = esc(text);
    return s.replace(/(https?:\/\/[^\s<>"']+)/g, (u) => {
      const clean = u.replace(/&amp;/g, '&');
      return '<a href="' + esc(clean) + '" target="_blank" rel="noopener noreferrer">' + u + '</a>';
    });
  }

  function mediaHtml(tw) {
    if (!Array.isArray(tw.media) || !tw.media.length) return '';
    const imgs = [], links = [];
    tw.media.forEach((m, i) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const u = m && m.u;
      if (!u) return;
      if (m.t === 'photo' || m.t === 'gif') {
        imgs.push('<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer"><img loading="lazy" src="' + esc(u) + t('" alt="媒体 ') + (i + 1) + '"></a>');
      } else {
        links.push('<a href="' + esc(u) + t('" target="_blank" rel="noopener noreferrer">视频 ') + (i + 1) + '</a>');
      }
    });
    let out = '';
    if (imgs.length) out += '<div class="media">' + imgs.join('') + '</div>';
    if (links.length) out += '<div class="vlinks">[' + links.join(' · ') + ']</div>';
    return out;
  }

  function statsText(tw) {
    const c = tw.counts || {};
    const parts = [];
    if (c.like != null) parts.push('♥ ' + c.like);
    if (c.rt != null) parts.push('↻ ' + c.rt);
    if (c.rep != null) parts.push('💬 ' + c.rep);
    if (c.view != null) parts.push('👁 ' + c.view);
    return parts.join(' · ');
  }

  function sortPosts(posts) {
    return (Array.isArray(posts) ? posts.slice() : [])
      .filter((p) => p && p.txt != null)
      .sort((a, b) => validTs(b.ts) - validTs(a.ts));
  }

  function postUrl(tw) {
    const h = tw.handle || tw.h || 'i';
    return 'https://x.com/' + h + '/status/' + (tw.id || '');
  }

  /* ---------- HTML ---------- */

  function buildHtml(posts, meta) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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

    const body = groups.map((g) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const cards = g.items.map((tw) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        const st = statsText(tw);
        return '<article class="post">' +
          '<div class="ph"><time>' + esc(timeOf(validTs(tw.ts))) + '</time>' +
          (tw.kind === 'reply' ? t('<span class="tag">回复</span>') : '') +
          (tw.sens ? t('<span class="tag warn">敏感</span>') : '') + '</div>' +
          '<div class="txt">' + linkify(tw.txt).replace(/\n/g, '<br>') + '</div>' +
          mediaHtml(tw) +
          '<div class="pf"><a href="' + esc(postUrl(tw)) + t('" target="_blank" rel="noopener noreferrer">查看原推</a>') +
          (st ? '<span class="stats">' + esc(st) + '</span>' : '') + '</div>' +
          '</article>';
      }).join('\n');
      return '<section><h2>' + esc(g.date) + '<span class="cnt">' + g.items.length + t(' 条</span></h2>') + cards + '</section>';
    }).join('\n');

    const gen = dateOf(Date.now()) + ' ' + timeOf(Date.now());
    return '<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8">' +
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
      '.txt{white-space:normal;word-wrap:break-word;overflow-wrap:anywhere}' +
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
      t('<p>共 ') + list.length + t(' 条 · 生成于 ') + esc(gen) + t(' · X助手本地导出</p></header>') +
      (body || t('<p>没有符合条件的原创推文。</p>')) +
      t('<footer>由 X助手 在本地生成，未上传任何数据 · ') + esc(gen) + '</footer>' +
      '</div></body></html>';
  }

  /* ---------- Markdown ---------- */

  function buildMd(posts, meta) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const list = sortPosts(posts);
    const m = meta || {};
    const handle = m.handle || (list[0] && (list[0].handle || list[0].h)) || t('我');
    const lines = [
      '# @' + handle + t(' 原创推文归档'),
      '',
      t('> 共 ') + list.length + t(' 条 · 生成于 ') + dateOf(Date.now()) + ' ' + timeOf(Date.now()) + t(' · X助手本地导出'),
      ''
    ];
    let curDate = null;
    list.forEach((tw) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const d = dateOf(validTs(tw.ts));
      if (d !== curDate) { lines.push('## ' + d, ''); curDate = d; }
      lines.push('### ' + timeOf(validTs(tw.ts)) + (tw.kind === 'reply' ? t('（回复）') : ''), '');
      lines.push(String(tw.txt || '').trim(), '');
      const st = statsText(tw);
      if (st) { lines.push('> ' + st, ''); }
      if (Array.isArray(tw.media) && tw.media.length) {
        const ml = tw.media.filter((x) => x && x.u).map((x, i) => '[' + (x.t === 'photo' || x.t === 'gif' ? t('图') : t('视频')) + (i + 1) + '](' + x.u + ')');
        if (ml.length) { lines.push(t('媒体：') + ml.join(' '), ''); }
      }
      lines.push(t('[查看原推](') + postUrl(tw) + ')', '');
    });
    return lines.join('\n');
  }

  /* ---------- CSV ---------- */

  function csvCell(s) {
    const v = String(s == null ? '' : s);
    return '"' + v.replace(/"/g, '""') + '"';
  }

  function buildCsv(posts) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const list = sortPosts(posts);
    const header = [t('推文ID'), t('推文链接'), t('用户名'), t('发布时间'), t('内容'), t('类型'),
      t('点赞数'), t('转发数'), t('评论数'), t('浏览量'), t('媒体类型'), t('媒体链接')];
    const rows = [header];
    list.forEach((tw) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const c = tw.counts || {};
      const types = Array.isArray(tw.media)
        ? Array.from(new Set(tw.media.map((m) => (m && m.t === 'photo' ? t('图片') : t('视频'))))).join('/') : '';
      rows.push([
        tw.id, postUrl(tw), tw.handle || tw.h || '',
        new Date(validTs(tw.ts)).toISOString(), tw.txt,
        tw.kind === 'reply' ? t('回复') : t('原创'),
        c.like != null ? c.like : '', c.rt != null ? c.rt : '',
        c.rep != null ? c.rep : '', c.view != null ? c.view : '',
        types,
        Array.isArray(tw.media) ? tw.media.map((m) => (m && m.u) || '').join(' ') : ''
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
