/* X-Helper · 零依赖 Canvas 配图工坊（暖米白 3 模板，1200×920 PNG）
 * 纯本地绘制，不联网、不调用任何生图 API；图片不落 chrome.storage。 */
(function (root) {
  'use strict';
  var W = 1200, H = 920;
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Hiragino Sans GB",sans-serif';
  var TEMPLATES = [
    { id: 'compare', name: { zh: '对比表', en: 'Compare', ja: '比較' } },
    { id: 'timeline', name: { zh: '时间轴', en: 'Timeline', ja: '年表' } },
    { id: 'checklist', name: { zh: '避坑清单', en: 'Checklist', ja: 'チェック' } }
  ];
  function wrap(ctx, text, maxWidth) {
    var lines = [];
    String(text || '').split(/\n+/).forEach(function (para) {
      var p = para.trim();
      if (!p) { lines.push(''); return; }
      var cur = '';
      for (var i = 0; i < p.length; i++) {
        var ch = p[i];
        if (ctx.measureText(cur + ch).width > maxWidth && cur) { lines.push(cur); cur = ch; }
        else cur += ch;
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function bg(ctx) {
    ctx.fillStyle = '#f7f1e7';
    ctx.fillRect(0, 0, W, H);
    var g = ctx.createRadialGradient(1040, 60, 10, 1040, 60, 520);
    g.addColorStop(0, 'rgba(232,175,130,.26)');
    g.addColorStop(1, 'rgba(232,175,130,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e2d6c5'; ctx.lineWidth = 2;
    roundRect(ctx, 34, 34, W - 68, H - 68, 30); ctx.stroke();
  }
  function header(ctx, title, sub) {
    ctx.fillStyle = '#b4532a';
    roundRect(ctx, 84, 76, 64, 10, 5); ctx.fill();
    ctx.fillStyle = '#2b2620';
    ctx.font = '800 56px ' + FONT;
    ctx.fillText(String(title || '未命名配图').slice(0, 28), 84, 178);
    if (sub) {
      ctx.fillStyle = '#8a7d6d'; ctx.font = '500 25px ' + FONT;
      ctx.fillText(String(sub).slice(0, 52), 84, 224);
    }
  }
  function footer(ctx) {
    ctx.fillStyle = '#b8aa97'; ctx.font = '500 19px ' + FONT;
    ctx.textAlign = 'right';
    ctx.fillText('X-Helper · 本地 Canvas 生成', W - 84, H - 72);
    ctx.textAlign = 'left';
  }
  function rowLines(body) {
    return String(body || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6);
  }
  function drawCompare(ctx, title, body) {
    var cols = rowLines(body).map(function (s) {
      var parts = s.split(/[|｜]/);
      return { a: (parts[0] || '').trim(), b: (parts[1] || '').trim() };
    }).filter(function (x) { return x.a || x.b; });
    if (!cols.length) cols = [{ a: '左边优势', b: '右边劣势' }];
    var top = 272, rowH = Math.min(110, Math.floor(540 / Math.max(1, cols.length)) - 14);
    ctx.font = '700 24px ' + FONT;
    ctx.fillStyle = '#8c4b2d'; ctx.fillText('A', 110, top - 18);
    ctx.fillStyle = '#2f6fed'; ctx.fillText('B', 650, top - 18);
    cols.forEach(function (it, i) {
      var y = top + 20 + i * (rowH + 14);
      ctx.fillStyle = 'rgba(255,255,255,.74)';
      roundRect(ctx, 84, y, 496, rowH, 18); ctx.fill();
      roundRect(ctx, 620, y, 496, rowH, 18); ctx.fill();
      ctx.fillStyle = '#2b2620'; ctx.font = '600 27px ' + FONT;
      var al = wrap(ctx, it.a, 420), bl = wrap(ctx, it.b, 420);
      var ly = y + rowH / 2 - (al.length - 1) * 18 + 9;
      al.slice(0, 2).forEach(function (line, j) { ctx.fillText(line, 112, ly + j * 36); });
      var ly2 = y + rowH / 2 - (bl.length - 1) * 18 + 9;
      bl.slice(0, 2).forEach(function (line, j) { ctx.fillText(line, 648, ly2 + j * 36); });
    });
  }
  function drawTimeline(ctx, title, body) {
    var rows = rowLines(body);
    if (!rows.length) rows = ['01 | 先写第一条'];
    var startY = 286, step = Math.min(96, Math.floor(520 / Math.max(1, rows.length)));
    ctx.strokeStyle = '#d9b99d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(122, startY); ctx.lineTo(122, startY + step * (rows.length - 1) + 8); ctx.stroke();
    rows.forEach(function (s, i) {
      var parts = s.split(/[|｜]/);
      var date = (parts[0] || ('0' + (i + 1))).trim();
      var txt = (parts[1] || parts[0] || '').trim();
      var y = startY + i * step;
      ctx.fillStyle = '#c96f4a'; ctx.beginPath(); ctx.arc(122, y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8c4b2d'; ctx.font = '800 24px ' + FONT; ctx.fillText(date.slice(0, 12), 150, y + 8);
      ctx.fillStyle = '#2b2620'; ctx.font = '600 29px ' + FONT;
      var lines = wrap(ctx, txt, 760);
      lines.slice(0, 2).forEach(function (line, j) { ctx.fillText(line, 350, y + 8 + j * 34); });
    });
  }
  function drawChecklist(ctx, title, body) {
    var rows = rowLines(body);
    if (!rows.length) rows = ['先核实信息再动手'];
    var top = 282, gap = Math.min(82, Math.floor(540 / rows.length));
    rows.forEach(function (txt, i) {
      var y = top + i * gap;
      ctx.fillStyle = '#fffdf9'; roundRect(ctx, 88, y - 29, 40, 40, 10); ctx.fill();
      ctx.strokeStyle = '#c96f4a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#c96f4a'; ctx.font = '800 26px ' + FONT; ctx.fillText('✓', 99, y);
      ctx.fillStyle = '#2b2620'; ctx.font = '600 29px ' + FONT;
      var lines = wrap(ctx, txt, 880);
      lines.slice(0, 2).forEach(function (line, j) { ctx.fillText(line, 154, y + j * 34); });
    });
  }
  function paint(ctx, opts) {
    var o = opts || {};
    var tpl = o.template === 'timeline' ? 'timeline' : (o.template === 'checklist' ? 'checklist' : 'compare');
    bg(ctx);
    header(ctx, o.title || '', o.subtitle || '');
    if (tpl === 'timeline') drawTimeline(ctx, o.title, o.body);
    else if (tpl === 'checklist') drawChecklist(ctx, o.title, o.body);
    else drawCompare(ctx, o.title, o.body);
    footer(ctx);
    return tpl;
  }
  function makeCanvas(opts) {
    var c = (typeof document !== 'undefined') ? document.createElement('canvas') : null;
    if (!c) return null;
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (!ctx) return null;
    paint(ctx, opts);
    return c;
  }
  function toDataURL(opts) {
    var c = makeCanvas(opts);
    return c ? c.toDataURL('image/png') : '';
  }
  var api = { WIDTH: W, HEIGHT: H, TEMPLATES: TEMPLATES, paint: paint, makeCanvas: makeCanvas, toDataURL: toDataURL };
  if (root) {
    root.XAM = root.XAM || {};
    root.XAM.CardStudio = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
