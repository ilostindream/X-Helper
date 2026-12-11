/* X助手 · 时间线统一悬浮提示（v1.9.130）
 * 全时间线只用这一套 tooltip：账号卡 / 帖子数据卡 / 今发昨发卡 / 各面板与按钮的
 * 说明提示（原原生 title）全部走这里，禁止再各自建浮层或写原生 title。
 *
 * 统一规范（改样式只改这里）：
 *   字体 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif；正文 13px/1.5
 *   内边距 10px 12px；圆角 12px；阴影 0 4px 18px rgba(0,0,0,.22)
 *   边框 1px rgba(113,118,123,.3)（深色 .5）；底色 #fff / 深色 #16181c
 *   标题 13px 700；行 = 标签左（灰 rgb(113,118,123)）/ 数值右（600，等宽数字）
 *   脚注 12px/1.4 灰；纯文本提示同字号同内边距，无标题无图标
 *   图标：一律不用。emoji 在不同系统渲染大小/基线不一，是旧版三卡不一致的主因；
 *         档位等语义靠标题文字 + 数值着色（accent）表达。
 * 深浅色按 X 页面 body 背景亮度判定（与旧三卡同口径）。
 *
 * 用法：
 *   XAM.tooltip.show(anchor, { title, titleAccent, rows: [[标签, 值, 值class?]], note })
 *   XAM.tooltip.show(anchor, { text })          纯文本说明
 *   元素上写 data-xam-tt="说明" 即可（事件委托，含 shadow DOM 面板内元素）
 *   XAM.tooltip.setText(el, text)               动态改说明（替代 el.title =）
 * 可访问性：role=tooltip + aria-describedby 指向浮层；focus 显示、Esc/滚动收起；
 * pointer-events:none 不挡鼠标与点击。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.__xamTooltipCore) return;
  window.__xamTooltipCore = true;

  const CSS = `
#xam-tt { position:fixed; z-index:2147483647; display:none; min-width:178px; max-width:280px; padding:10px 12px; border-radius:12px; font:13px/1.5 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif; pointer-events:none; box-shadow:0 4px 18px rgba(0,0,0,.22); background:#fff; color:#0f1419; border:1px solid rgba(113,118,123,.3); }
#xam-tt[data-theme="dark"] { background:#16181c; color:#e7e9ea; border-color:rgba(113,118,123,.5); }
#xam-tt .xam-tt-h { display:flex; justify-content:space-between; gap:16px; font-weight:700; margin-bottom:4px; word-break:break-all; }
#xam-tt .xam-tt-h .xam-tt-accent { font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-r { display:flex; justify-content:space-between; gap:16px; }
#xam-tt .xam-tt-r > span { color:rgb(113,118,123); }
#xam-tt .xam-tt-r > b { font-weight:600; text-align:right; font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-note { margin-top:6px; color:rgb(113,118,123); font-size:12px; line-height:1.4; }
#xam-tt .xam-tt-text { white-space:pre-wrap; word-break:break-word; }
#xam-tt .dim { color:rgb(113,118,123); font-weight:400; }
#xam-tt .up { color:rgb(0,160,108); }
#xam-tt .down { color:rgb(226,22,116); }
`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let el = null, anchor = null;
  function ensure() {
    if (!document.getElementById('xam-tt-style')) {
      const st = document.createElement('style');
      st.id = 'xam-tt-style';
      st.textContent = CSS;
      document.documentElement.appendChild(st);
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'xam-tt';
      el.setAttribute('role', 'tooltip');
      el.style.display = 'none';
      document.documentElement.appendChild(el);
      window.addEventListener('scroll', hide, { passive: true, capture: true });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }, true);
    }
    return el;
  }
  function theme() {
    try {
      const m = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [255, 255, 255]);
      return (+m[0] * 299 + +m[1] * 587 + +m[2] * 114) / 1000 < 128 ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }
  // rows 值允许内部生成的 <span class="dim|up|down">（调用方已转义用户数据）
  function htmlOf(c) {
    if (!c) return '';
    if (c.text != null) return '<div class="xam-tt-text">' + esc(c.text) + '</div>';
    let h = '';
    if (c.title) {
      h += '<div class="xam-tt-h"><span>' + esc(c.title) + '</span>' +
        (c.titleAccent ? '<span class="xam-tt-accent"' +
          (c.accentColor ? ' style="color:' + esc(c.accentColor) + '"' : '') + '>' +
          esc(c.titleAccent) + '</span>' : '') + '</div>';
    }
    if (c.rows) {
      h += c.rows.map((r) => '<div class="xam-tt-r"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
    }
    if (c.note) h += '<div class="xam-tt-note">' + esc(c.note) + '</div>';
    return h;
  }
  function show(a, content) {
    if (!a || !content) return;
    const tip = ensure();
    const html = htmlOf(content);
    if (!html) return;
    if (anchor && anchor !== a) anchor.removeAttribute('aria-describedby');
    anchor = a;
    tip.innerHTML = html;
    tip.dataset.theme = theme();
    tip.style.display = 'block';
    a.setAttribute('aria-describedby', 'xam-tt');
    const r = a.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - tw - 8));
    let top = r.bottom + 6;
    if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 6);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function hide() {
    if (anchor) anchor.removeAttribute('aria-describedby');
    anchor = null;
    if (el) el.style.display = 'none';
  }
  function setText(node, text) {
    if (!node) return;
    if (text) node.setAttribute('data-xam-tt', String(text));
    else node.removeAttribute('data-xam-tt');
    node.removeAttribute('title');
  }

  // data-xam-tt 事件委托：composedPath 穿透 shadow DOM（今日活跃/本页热点/X榜单面板）
  function targetOf(e) {
    const path = e.composedPath ? e.composedPath() : [e.target];
    for (const n of path) {
      if (n && n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-xam-tt')) return n;
      if (n === document) break;
    }
    return null;
  }
  document.addEventListener('mouseover', (e) => {
    const n = targetOf(e);
    if (n) { if (n !== anchor) show(n, { text: n.getAttribute('data-xam-tt') }); }
    else if (anchor && anchor.hasAttribute && anchor.hasAttribute('data-xam-tt')) hide();
  }, true);
  document.addEventListener('mouseout', (e) => {
    const n = targetOf(e);
    if (n && n === anchor) {
      const to = e.relatedTarget;
      if (!(to && n.contains && n.contains(to))) hide();
    }
  }, true);
  document.addEventListener('focusin', (e) => {
    const n = targetOf(e);
    if (n) show(n, { text: n.getAttribute('data-xam-tt') });
  }, true);
  document.addEventListener('focusout', (e) => {
    const n = targetOf(e);
    if (n && n === anchor) hide();
  }, true);

  window.XAM = window.XAM || {};
  window.XAM.tooltip = { show: show, hide: hide, setText: setText, htmlOf: htmlOf, CSS: CSS };
})();
