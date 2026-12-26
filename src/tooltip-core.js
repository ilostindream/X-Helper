/* X助手 · 时间线统一悬浮提示（v1.9.133）
 * 全时间线只用这一套 tooltip：账号卡 / 帖子数据卡 / 今发昨发卡 / 各面板与按钮的
 * 说明提示（原原生 title）全部走这里，禁止再各自建浮层或写原生 title。
 *
 * 统一规范（改样式只改这里）：
 *   纯文本 / 标题+说明（无数据行）：黑底小气泡，与工作台图标提示同一规格——
 *     rgba(15,20,25,.92) 底、#e7e9ea 字、内边距 6px 10px、圆角 8px、12px 字、
 *     宽随内容（上限 280px）、水平居中于锚点、带指向锚点的小箭头，
 *     深浅色页面都是黑底（用户 2026-12-15 定版，图二「开通Pro」样式）。
 *   数据卡（rows / layout:'card'）：保持卡片布局，
 *     字体 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif；正文 12.5px/1.4
 *     内边距 12px；圆角 14px；底色 #fff / 深色 #16181c
 *     行 = 标签左（灰 rgb(113,118,123)）/ 数值右（600，等宽数字）；脚注 12px/1.4 灰
 *   脚注分隔：数据行之后的脚注（今发卡口径 / 数据卡「发布于…」）上方加
 *         细分隔线 + 上边距，与正文过渡；仅标题+说明两行结构不加线
 *   光标规范（v1.9.132）：纯信息徽章/标记（今发昨发、流速、账号情报、互关、
 *         备注）一律 cursor:default（含子元素，防 X 侧样式覆盖成手型）；
 *         可点击元素（按钮、面板行、链接）cursor:pointer；拖动手柄 move、
 *         缩放手柄 *-resize 为功能例外；禁用态 default。禁止 help 光标
 *         （带问号光标与其它徽章不一致，用户截图反馈）。
 *   图标：一律不用。emoji 在不同系统渲染大小/基线不一，是旧版三卡不一致的主因；
 *         档位等语义靠标题文字 + 数值着色（accent）表达。
 * 深浅色按 X 页面 body 背景亮度判定（与旧三卡同口径）。
 *
 * 用法：
 *   XAM.tooltip.show(anchor, { title, titleAccent, rows: [[标签, 值, 值class?]], note })
 *   XAM.tooltip.show(anchor, { text })          纯文本说明
 *   元素上写 data-xam-tt="说明" 即可（事件委托，含 shadow DOM 面板内元素）
 *   长说明拆两行：data-xam-tt="标题行" + data-xam-tt-note="说明行"（脚注样式），
 *   不要把标题和长说明拼成一整句靠自动断行（会在词中间断，如「同/步」）
 *   XAM.tooltip.setText(el, text)               动态改说明（替代 el.title =）
 *   原生 title 一律不转换（v1.9.260 对齐原版 XGuru：原版全是原生 title，
 *   黑气泡转换是自创已停用）；只有显式 data-xam-tt / show() 才走本浮层，
 *   data-xwb-tip 富卡宿主不碰（工作台浮层自理）。
 * 悬停意图（对齐 XGuru 0.1.24 hover-intent + main.js tipHover/velHover）：
 *   closeDelay 260 / switchDelay 140，安全走廊内斜移向浮层不误关、
 *   朝浮层移动时延迟切换相邻触发器；速度徽章浮层同走本实例（260）。
 * 可访问性：role=tooltip + aria-describedby 指向浮层；focus 显示、Esc/滚动收起；
 * pointer-events:none 不挡鼠标与点击。
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.__xamTooltipCore) return;
  window.__xamTooltipCore = true;

  const CSS = `
#xam-tt { position:fixed; z-index:2147483647; display:none; min-width:min(224px,calc(100vw - 16px)); max-width:min(284px,calc(100vw - 16px)); width:max-content; padding:10px 12px 9px; border-radius:12px; font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; pointer-events:none; box-shadow:0 10px 30px rgba(0,0,0,.25), 0 0 0 1px rgba(255,255,255,.06) inset; background:rgba(15,20,25,.92); color:#e7e9ea; border:0; box-sizing:border-box; animation:xam-tt-in .14s ease; }
@keyframes xam-tt-in { from { opacity:0; transform:translateY(-3px) scale(.98); } to { opacity:1; transform:none; } }
@media (prefers-reduced-motion: reduce) { #xam-tt { animation: none; } }
#xam-tt { -webkit-backdrop-filter:blur(14px) saturate(1.4); backdrop-filter:blur(14px) saturate(1.4); }
#xam-tt[data-theme="dark"]:not(.xam-tt-bubble):not(.xam-tt-card) { background:rgba(255,255,255,.94); color:#0f1419; box-shadow:0 10px 30px rgba(0,0,0,.45); }
#xam-tt:not(.xam-tt-bubble):not(.xam-tt-card)::after { content:""; position:absolute; left:var(--ax,50%); width:10px; height:10px; margin-left:-5px; background:inherit; transform:rotate(45deg); border-radius:2px; }
#xam-tt[data-side="top"]:not(.xam-tt-card)::after { bottom:-4px; }
#xam-tt[data-side="bottom"]:not(.xam-tt-card)::after { top:-4px; }
/* 流速卡外壳原数值：定宽274 pad12 圆角14 白/深16181c 边框 阴影 12.5/1.4 */
#xam-tt.xam-tt-card { width:274px; min-width:0; max-width:calc(100vw - 16px); padding:12px; border-radius:14px; background:#fff; color:#0f1419; border:1px solid #eff3f4; box-shadow:0 12px 32px rgba(0,0,0,.20),0 0 0 1px rgba(0,0,0,.04); font:12.5px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",Roboto,sans-serif; backdrop-filter:none; }
#xam-tt.xam-tt-card[data-theme="dark"] { background:#16181c; color:#e7e9ea; border-color:#2f3336; box-shadow:0 14px 36px rgba(0,0,0,.55); }
#xam-tt.xam-tt-card .xam-tt-mark { background:#f7f9f9; }
#xam-tt.xam-tt-card[data-theme="dark"] .xam-tt-mark { background:#202327; }
#xam-tt.xam-tt-card .xam-tt-pill { background:#f7f9f9; color:#536471; }
#xam-tt.xam-tt-card[data-theme="dark"] .xam-tt-pill { background:#202327; color:#8b98a5; }
#xam-tt.xam-tt-card .xam-tt-mood { color:#536471; }
#xam-tt.xam-tt-card[data-theme="dark"] .xam-tt-mood { color:#8b98a5; }
#xam-tt.xam-tt-card .xam-tt-score,#xam-tt.xam-tt-card .xam-tt-cell { background:#f7f9f9; border-color:#eff3f4; }
#xam-tt.xam-tt-card[data-theme="dark"] .xam-tt-score,#xam-tt.xam-tt-card[data-theme="dark"] .xam-tt-cell { background:#202327; border-color:#2f3336; }
#xam-tt.xam-tt-card .xam-tt-k { color:#536471; }
#xam-tt.xam-tt-card .xam-tt-foot { border-top-color:#eff3f4; }
#xam-tt.xam-tt-card .xam-tt-ago { font-size:10.5px; color:#536471; text-decoration:underline dotted; text-underline-offset:3px; }
/* 黑底小气泡（纯文本/标题+说明）：规格对齐工作台 .xwb-tip-layer.narrow，深浅色同黑底 */
#xam-tt.xam-tt-bubble { min-width:0; width:max-content; max-width:min(280px,calc(100vw - 16px)); padding:6px 10px; border:0; border-radius:8px; background:rgba(15,20,25,.92); color:#e7e9ea; font-size:12px; line-height:1.45; text-align:center; box-shadow:0 10px 30px rgba(0,0,0,.25); }
#xam-tt.xam-tt-bubble::after { content:""; position:absolute; left:var(--ax,50%); width:10px; height:10px; margin-left:-5px; background:inherit; transform:rotate(45deg); border-radius:2px; }
#xam-tt.xam-tt-bubble[data-side="top"]::after { bottom:-4px; }
#xam-tt.xam-tt-bubble[data-side="bottom"]::after { top:-4px; }
#xam-tt.xam-tt-bubble .xam-tt-h { justify-content:center; margin-bottom:0; font-weight:600; word-break:normal; overflow-wrap:break-word; }
#xam-tt.xam-tt-bubble .xam-tt-note { margin-top:2px; color:rgba(231,233,234,.75); font-size:11.5px; }
#xam-tt .xam-tt-head { display:flex; align-items:center; gap:9px; margin-bottom:10px; }
#xam-tt .xam-tt-mark { width:38px; height:34px; border-radius:10px; flex:none; background:rgba(255,255,255,.10); position:relative; display:flex; align-items:center; justify-content:center; overflow:hidden; color:#8b98a5; }
#xam-tt[data-theme="dark"] .xam-tt-mark { background:#202327; color:#71767b; }
#xam-tt .xam-tt-mark svg { width:20px; height:20px; flex:none; display:block; }
/* v1.9.184：流速档位 emoji 图标（🌱/🚀/🔥）居中，尺寸对齐原 SVG */
#xam-tt .xam-tt-mark .xam-tt-markicon { font-size:20px; line-height:1; flex:none; }
#xam-tt .xam-tt-main { flex:1; min-width:0; }
#xam-tt .xam-tt-vel-row { display:flex; align-items:center; gap:6px; }
#xam-tt .xam-tt-vel { font-size:18px; font-weight:800; letter-spacing:-.3px; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#xam-tt .xam-tt-pill { font-size:10.5px; font-weight:700; padding:1px 7px; border-radius:999px; background:rgba(255,255,255,.12); color:#cfe4f7; flex:none; }
#xam-tt[data-theme="dark"] .xam-tt-pill { background:#202327; color:#8b98a5; }
#xam-tt .xam-tt-mood { font-size:11.5px; color:#8fa3b5; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#xam-tt[data-theme="dark"] .xam-tt-mood { color:#8b98a5; }
#xam-tt .xam-tt-score { padding:8px 9px; border-radius:10px; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.09); margin-bottom:9px; }
#xam-tt[data-theme="dark"] .xam-tt-score { background:#202327; border-color:#2f3336; }
#xam-tt .xam-tt-score-top { display:flex; justify-content:space-between; align-items:center; font-size:11.5px; margin-bottom:5px; }
#xam-tt .xam-tt-score-top span { color:#536471; font-weight:600; }
#xam-tt .xam-tt-score-top b { font-weight:800; font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-bar { height:5px; border-radius:999px; background:rgba(15,20,25,.07); overflow:hidden; }
#xam-tt[data-theme="dark"] .xam-tt-bar { background:rgba(255,255,255,.1); }
#xam-tt .xam-tt-bar i { display:block; height:100%; border-radius:999px; background:#1d9bf0; }
#xam-tt .xam-tt-bar i.xam-tt-bar-hot { background:linear-gradient(90deg,#f59e0b,#f97316); }
#xam-tt .xam-tt-attr { margin-top:6px; font-size:11px; font-weight:600; color:#1d9bf0; }
#xam-tt .xam-tt-pill.t-sprout { background:rgba(22,163,74,.25); color:#0f6b32; }
#xam-tt .xam-tt-pill.t-surging { background:rgba(234,88,12,.25); color:#c2410c; }
#xam-tt .xam-tt-pill.t-viral { background:rgba(220,38,38,.25); color:#b91c1c; }
#xam-tt .xam-tt-bar i.t-sprout { background:linear-gradient(90deg,#34d399,#00ba7c); }
#xam-tt .xam-tt-bar i.t-surging { background:linear-gradient(90deg,#fbbf24,#f97316); }
#xam-tt .xam-tt-bar i.t-viral { background:linear-gradient(90deg,#fb923c,#f4212e); }
#xam-tt .xam-tt-mark .xam-sprite-ic { width:30px; height:28px; }
#xam-tt .xam-tt-actrow { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:0; padding-top:8px; border-top:1px solid #eff3f4; }
#xam-tt[data-theme="dark"] .xam-tt-actrow { border-top-color:#2f3336; }
#xam-tt .xam-tt-time-wrap { position:relative; min-width:0; display:inline-flex; align-items:center; }
#xam-tt .xam-tt-time-wrap.is-rel { cursor:default; }
#xam-tt .xam-tt-time-wrap.is-rel .xam-tt-ago { border-bottom:1px dashed rgba(83,100,113,.45); transition:color .12s ease,border-color .12s ease; }
#xam-tt[data-theme="dark"] .xam-tt-time-wrap.is-rel .xam-tt-ago { border-bottom-color:rgba(139,152,165,.45); }
#xam-tt .xam-tt-time-wrap.is-rel:hover .xam-tt-ago { color:inherit; border-bottom-color:currentColor; }
#xam-tt .xam-tt-time-wrap[data-tip]::after { content:attr(data-tip); position:absolute; left:0; bottom:calc(100% + 6px); padding:4px 8px; border-radius:7px; background:#0f1419; color:#fff; font-size:10.5px; font-weight:600; line-height:1.3; white-space:nowrap; font-variant-numeric:tabular-nums; box-shadow:0 6px 16px rgba(0,0,0,.24); opacity:0; transform:translateY(3px); pointer-events:none; z-index:4; transition:opacity .12s ease,transform .12s ease; }
#xam-tt[data-theme="dark"] .xam-tt-time-wrap[data-tip]::after { background:#2f3336; color:#e7e9ea; box-shadow:0 8px 20px rgba(0,0,0,.48); }
#xam-tt .xam-tt-time-wrap[data-tip]:hover::after { opacity:1; transform:translateY(0); }
#xam-tt .xam-tt-actrow .xam-tt-action { width:auto; margin-top:0; height:26px; padding:0 10px; flex:none; font-size:11.5px; }
#xam-tt .xam-tt-ago { font-size:11px; color:#8b98a5; white-space:nowrap; }
#xam-tt .xam-tt-formula { padding:8px 9px; border-radius:10px; background:rgba(29,155,240,.08); border:1px solid rgba(29,155,240,.18); margin-bottom:8px; font-size:11.5px; font-weight:600; color:#1d9bf0; font-variant-numeric:tabular-nums; }
#xam-tt[data-theme="dark"] .xam-tt-formula { background:rgba(29,155,240,.14); border-color:rgba(29,155,240,.28); }
#xam-tt .xam-tt-source { display:flex; gap:6px; font-size:11px; color:#536471; margin-bottom:9px; line-height:1.45; }
#xam-tt[data-theme="dark"] .xam-tt-source { color:#8b98a5; }
#xam-tt .xam-tt-source b { font-weight:700; flex:none; }
#xam-tt .xam-tt-eng { padding:8px 9px; border-radius:10px; background:#f7f9f9; border:1px solid #eff3f4; margin-bottom:10px; }
#xam-tt[data-theme="dark"] .xam-tt-eng { background:#202327; border-color:#2f3336; }
#xam-tt .xam-tt-eng-top { display:flex; justify-content:space-between; align-items:center; font-size:11.5px; margin-bottom:4px; }
#xam-tt .xam-tt-eng-top span { color:#536471; font-weight:600; }
#xam-tt .xam-tt-eng-top b { font-weight:800; font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-eng-line { font-size:11px; color:#536471; line-height:1.55; font-variant-numeric:tabular-nums; }
#xam-tt[data-theme="dark"] .xam-tt-eng-line { color:#8b98a5; }
#xam-tt .xam-tt-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:5px; margin-bottom:10px; }
#xam-tt .xam-tt-cell { padding:5px 6px; border-radius:8px; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.09); display:flex; flex-direction:column; gap:1px; min-width:0; }
#xam-tt[data-theme="dark"] .xam-tt-cell { background:#202327; border-color:#2f3336; }
#xam-tt .xam-tt-k { font-size:10px; color:#8fa3b5; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#xam-tt .xam-tt-v { font-size:12px; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
#xam-tt .xam-tt-extra { margin-bottom:8px; }
#xam-tt .xam-tt-foot { margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,.1); opacity:.62; font-size:11px; line-height:1.45; overflow-wrap:break-word; }
#xam-tt[data-theme="dark"] .xam-tt-foot { border-color:#2f3336; color:#8b98a5; }
#xam-tt .xam-tt-h { display:flex; justify-content:space-between; gap:16px; font-weight:800; font-size:12px; margin-bottom:6px; letter-spacing:.2px; word-break:break-all; }
#xam-tt .xam-tt-h .xam-tt-accent { font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-r { display:flex; justify-content:space-between; gap:16px; padding:2px 0; }
#xam-tt .xam-tt-r > span { opacity:.65; }
#xam-tt .xam-tt-r > b { font-weight:700; text-align:right; font-variant-numeric:tabular-nums; }
#xam-tt .xam-tt-note { margin-top:7px; padding-top:6px; border-top:1px solid rgba(255,255,255,.1); opacity:.62; font-size:11px; line-height:1.45; word-break:normal; overflow-wrap:break-word; line-break:strict; }
#xam-tt .xam-tt-h + .xam-tt-note { margin-top:2px; }
#xam-tt .xam-tt-note-sep { margin-top:8px; padding-top:7px; border-top:1px solid rgba(113,118,123,.22); }
.xam-badge, .xam-badge *, .xamfl-badge, .xamfl-badge *, .xam-rel, .xam-note { cursor:default !important; }
.xam-heat, .xam-heat * { cursor:pointer !important; }
#xam-tt .xam-tt-text { white-space:pre-wrap; word-break:normal; overflow-wrap:break-word; line-break:strict; }
#xam-tt .xam-tt-action { display:block;width:100%;margin-top:9px;padding:7px 10px;border:0;border-radius:999px;background:#1d9bf0;color:#fff;font:700 11.5px/1.2 inherit;cursor:pointer; transition:background-color .15s ease,transform .1s ease; }
#xam-tt .xam-tt-action:active { transform:scale(.96); }
#xam-tt .xam-tt-action:hover { background:#1a8cd8; }
#xam-tt .dim { color:#8fa3b5; font-weight:400; }
#xam-tt .up { color:#64c4a2; }
#xam-tt .down { color:#f48e95; }
`;
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core

  let el = null, anchor = null;
  function ensureStyle() {
    if (!document.getElementById('xam-tt-style')) {
      const st = document.createElement('style');
      st.id = 'xam-tt-style';
      st.textContent = CSS;
      document.documentElement.appendChild(st);
    }
  }
  // 样式（含纯信息徽章 cursor:default 规范）加载即注入，不等第一次悬停，
  // 否则首个 tooltip 出现前徽章光标仍由 X 侧样式决定（手型/help 不一致）。
  try { ensureStyle(); } catch (e) {}
  function ensure() {
    ensureStyle();
    if (!el) {
      el = document.createElement('div');
      el.id = 'xam-tt';
      el.setAttribute('role', 'tooltip');
      el.style.display !== 'none' && (el.style.display = 'none');
      document.documentElement.appendChild(el);
      // 商店版 main.js:7033-7045 tip 在 shadow portal 内页面够不着，咱们
      // #xam-tt light DOM 自守：合成 scroll/resize 不关浮层（内部 hide()
      // 无参调用不受影响）、合成进出/焦点不保活不排关。
      window.addEventListener('scroll', (e) => { if (e.isTrusted !== false) hide(); }, { passive: true, capture: true });
      window.addEventListener('resize', (e) => { if (e.isTrusted !== false) hide(); }, { passive: true });
      if (el.addEventListener) {
        el.addEventListener('mouseenter', (ev) => { if (ev.isTrusted !== false) hover().enterPopup(); });
        el.addEventListener('mouseleave', (ev) => { if (ev.isTrusted !== false) hover().leavePopup(ev); });
        el.addEventListener('focusin', (ev) => { if (ev.isTrusted !== false) hover().enterPopup(); });
        el.addEventListener('focusout', (ev) => { if (ev.isTrusted !== false) hover().scheduleClose(); });
      }
      // 商店版 main.js:9400-9410 全局 Escape：IME/已处理/原生 dialog 打开时
      // 不抢关浮层；ensureTip:7046-7048 Escape 后回焦触发元素。
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || e.isTrusted === false || e.isComposing || e.keyCode === 229 || e.defaultPrevented) return; // 商店版 main.js:9402 合成 Esc 不关层
        if (e.composedPath && e.composedPath().some((n) => n && n.matches && n.matches('dialog[open]'))) return;
        const a = anchor;
        const wasFocused = a && (document.activeElement === a || (el && el.contains && el.contains(document.activeElement)));
        hide();
        if (wasFocused && a.focus && a.isConnected !== false) a.focus({ preventScroll: true });
      }, true);
      // 商店版 main.js:9803-9808 流速浮层 pointerdown 外部即收（触发徽章/
      // 浏览量钮与浮层本体除外）；此前只能等 mouseleave/scroll 才关。
      document.addEventListener('pointerdown', (e) => {
        if (e.isTrusted === false) return; // 合成 pointerdown 不关流速浮层（同上 light DOM 自守）
        if (!el || el.style.display === 'none' || !anchor) return;
        const path = e.composedPath ? e.composedPath() : [e.target];
        if (path.indexOf(el) >= 0 || path.indexOf(anchor) >= 0) return;
        hide();
      }, true);
    }
    return el;
  }
  function theme() {
    try { const f = document.documentElement.dataset.xamTheme; if (f === 'dark' || f === 'light') return f; } catch (e) {}
    try {
      // 商店版 main.js:3710-3727 isDark：启动页 #placeholder 黑底不判、
      // alpha=0（透明 body）不判、亮度<128 为暗，判不了退 colorScheme。
      // 此前裸 match 数字：rgba(0,0,0,0) 与启动页黑底都误判 dark，
      // 浅色页首悬浮卡先黑一下（content/x-rank 同口径已对齐，唯独此处漏）。
      if (!document.getElementById('placeholder')) {
        const bg = getComputedStyle(document.body).backgroundColor || '';
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(bg);
        if (m && (m[4] == null || Number(m[4]) > 0)) {
          return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) < 128 ? 'dark' : 'light';
        }
      }
      const cs = document.documentElement && document.documentElement.style && document.documentElement.style.colorScheme;
      if (cs === 'dark') return 'dark';
      if (cs === 'light') return 'light';
    } catch (e) {}
    return 'light';
  }
  /* v1.9.161 卡片式布局：数据类悬停卡（流速/今发/账号情报）改为
   * 头部色块+大字标题+胶囊 / 分数卡+进度条 / 3 列数值网格 / 长文本补行 / 底部脚注。
   * 不传 layout 时完全走旧路径，纯文本说明与既有两行结构行为不变。
   * rows 里短数值自动进网格，含长文本或 HTML 的行退回左右对齐行，避免挤爆窄格。 */
  const isCell = (r) => {
    const v = String(r && r[1] != null ? r[1] : '');
    return v.length <= 12 && !/[<（(]/.test(v) && !/[\u4e00-\u9fff]{3,}/.test(v);
  };
  /* v1.9.162：头部色块不再空着。账号卡优先用已同步的公开头像；
     没有头像时放一个内联用户轮廓图标（无新增权限、无额外请求）；
     流速卡仍用档位色块（markColor），不塞图标干扰档位配色。 */
  const MARK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.6 20c.7-3.8 3.6-6 7.4-6s6.7 2.2 7.4 6"/></svg>';
  // 头像只走 https 白名单字符，避免把页面解析出的字符串拼进 style 造成注入
  const safeAvatar = (u) => {
    const s = String(u == null ? '' : u);
    return /^https:\/\/[^\s"'();\\]+$/.test(s) ? s : '';
  };
  function cardHtml(c) {
    const av = safeAvatar(c.avatar);
    // 用背景图而非 <img>：头像加载失败时不会露破图图标，底层 SVG 自然顶上
    const bg = (c.markColor ? 'background:' + esc(c.markColor) + ';' : '') +
      (av ? 'background-image:url(&quot;' + esc(av) + '&quot;);background-size:cover;background-position:center;' : '');
    // v1.9.184：流速卡要显示档位图标（🌱/🚀/🔥）。markIcon 由调用方显式传入，
    // 只在给了图标时渲染；未传时维持旧行为（有 markColor 则空、否则轮廓图标）。
    // markSvg 只收调用方自绘的内联 SVG（精灵图标），不收页面/用户字符串
    const markInner = c.markSvg
      ? c.markSvg
      : c.markIcon
        ? '<span class="xam-tt-markicon">' + esc(c.markIcon) + '</span>'
        : (c.markColor ? '' : MARK_ICON);
    let h = '<div class="xam-tt-head"><span class="xam-tt-mark"' +
      (bg ? ' style="' + bg + '"' : '') + '>' + markInner + '</span>' +
      '<div class="xam-tt-main"><div class="xam-tt-vel-row"><b class="xam-tt-vel">' +
      esc(c.headline || c.title || '') + '</b>' +
      (c.pill ? '<span class="xam-tt-pill' + (c.pillTone ? ' t-' + esc(c.pillTone) : '') + '">' + esc(c.pill) + '</span>' : '') + '</div>' +
      (c.mood ? '<div class="xam-tt-mood">' + esc(c.mood) + '</div>' : '') + '</div></div>';
    // 流速公式行+来源行（新版原版截图，Stone 要求补齐）：公式→来源→势能
    if (c.formula) h += '<div class="xam-tt-formula">' + esc(c.formula) + '</div>';
    if (c.source) h += '<div class="xam-tt-source">' + (c.source.label ? '<b>' + esc(c.source.label) + '</b>' : '') + '<span>' + esc(c.source.text || '') + '</span></div>';
    for (const hint of c.hints || []) h += '<div class="xam-tt-source"><span>' + esc(hint) + '</span></div>';
    if (c.score) {
      const sc = c.score;
      const pct = Math.max(0, Math.min(100, Number(sc.pct) || 0));
      h += '<div class="xam-tt-score"><div class="xam-tt-score-top"><span>' + esc(sc.label || '') +
        '</span><b>' + esc(sc.value || '') + '</b></div><div class="xam-tt-bar"><i' +
        (sc.tone ? ' class="t-' + esc(sc.tone) + '"' : '') + ' style="width:' + pct + '%"></i></div>' +
        (sc.tag ? '<div class="xam-tt-attr">' + esc(sc.tag) + '</div>' : '') + '</div>';
    }
    const cells = [], extra = [];
    for (const r of c.rows || []) (isCell(r) ? cells : extra).push(r);
    if (cells.length) {
      h += '<div class="xam-tt-grid">' + cells.map((r) =>
        '<div class="xam-tt-cell"><span class="xam-tt-k">' + r[0] + '</span><b class="xam-tt-v">' + r[1] + '</b></div>').join('') + '</div>';
    }
    if (extra.length) {
      h += '<div class="xam-tt-extra">' + extra.map((r) =>
        '<div class="xam-tt-r"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div>';
    }
    // 互动率区块（新版原版截图）：率+公式+构成+收藏不计入；六格保留在上方
    if (c.eng) {
      const eg = c.eng;
      h += '<div class="xam-tt-eng"><div class="xam-tt-eng-top"><span>' + esc(eg.label || '') +
        '</span><b>' + esc(eg.rate || '') + '</b></div>' +
        (eg.formula ? '<div class="xam-tt-eng-line">' + esc(eg.formula) + '</div>' : '') +
        (eg.parts ? '<div class="xam-tt-eng-line">' + esc(eg.parts) + '</div>' : '') +
        (eg.note ? '<div class="xam-tt-eng-line">' + esc(eg.note) + '</div>' : '') + '</div>';
    }
    if (c.note) h += '<div class="xam-tt-foot">' + esc(c.note) + '</div>';
    // 底部完整时间 CSS data-tip 悬浮照搬原版 main.js:6130-6148（相对时间虚线下划线）
    const footTime = c.footLeft
      ? '<span class="xam-tt-time-wrap' + (c.footTip ? ' is-rel" data-tip="' + esc(c.footTip) + '" aria-label="' + esc(c.footTip) : '') + '"><span class="xam-tt-ago">' + esc(c.footLeft) + '</span></span>'
      : '';
    if (c.action && c.action.label) {
      const btn = '<button type="button" class="xam-tt-action">' + esc(c.action.label) + '</button>';
      h += '<div class="xam-tt-actrow">' + footTime + btn + '</div>';
    } else if (c.footLeft) {
      h += '<div class="xam-tt-actrow">' + footTime + '</div>';
    }
    return h;
  }

  // rows 值允许内部生成的 <span class="dim|up|down">（调用方已转义用户数据）
  function htmlOf(c) {
    if (!c) return '';
    if (c.text != null) return '<div class="xam-tt-text">' + esc(c.text) + '</div>';
    if (c.layout === 'card') return cardHtml(c);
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
    if (c.note) h += '<div class="xam-tt-note' + (c.rows && c.rows.length ? ' xam-tt-note-sep' : '') + '">' + esc(c.note) + '</div>';
    return h;
  }
  // 纯文本 / 标题+说明走黑底小气泡；带数据行、卡片布局或动作按钮的是数据卡，不进气泡
  function isBubble(c) {
    if (!c || c.layout === 'card' || c.action) return false;
    if (c.text != null) return true;
    return !(c.rows && c.rows.length);
  }
  // mouseover/focusin 即时显示；关闭走 hover-intent（0.1.24 tipHover/
  // velHover：closeDelay 260、tip switchDelay 140），不再即时隐藏。
  const SPEC = { showDelay: 0, hideDelay: 260, switchDelay: 140, gap: 10, pad: 8, arrow: 10, axClamp: 14 };
  let hoverInst = null;
  function hover() {
    if (hoverInst) return hoverInst;
    const HI = window.XAM && window.XAM.hoverIntent;
    if (HI && typeof HI.create === 'function') {
      hoverInst = HI.create({
        closeDelay: 260,
        switchDelay: 140,
        onClose: hideNow,
        canClose: () => !el || (!el.matches(':hover') && !el.querySelector(':focus-visible') && !(anchor && anchor.matches(':hover'))),
      });
    } else {
      // hover-intent 未加载（单测沙箱等）时的同数值回退：只做延迟关闭
      let t = 0;
      const sched = (ms) => { clearTimeout(t); t = setTimeout(hideNow, Number.isFinite(ms) ? ms : 260); };
      hoverInst = {
        attach() {}, enterTrigger() { clearTimeout(t); }, enterPopup() { clearTimeout(t); },
        leaveTrigger() { sched(260); }, leavePopup() { sched(260); }, scheduleClose: sched,
        shouldDeferSwitch() { return false; }, deferSwitch(fn) { if (fn) fn(); },
        cancelSwitch() {}, detach() { clearTimeout(t); },
      };
    }
    return hoverInst;
  }
  let showTimer = null;
  function show(a, content) { showNow(a, content); }
  function showNow(a, content) {
    if (!a || !content) return;
    hover().cancelSwitch();
    hover().enterTrigger();
    // v1.9.151：锚点被虚拟列表回收/零尺寸时 rect 归零，旧逻辑把提示夹到
    // 左上角残留。失效锚点直接不显示。
    if (a.isConnected === false) { hide(); return; }
    const ar = a.getBoundingClientRect();
    if (ar.width === 0 && ar.height === 0) { hide(); return; }
    const tip = ensure();
    const html = htmlOf(content);
    if (!html) return;
    // 商店版 main.js:7093-7097 showTip 同触发器早退：同锚点同内容重复
    // show（focusin/mouseover 交替）不重写 innerHTML、不重启动画；
    // 内容变了照常刷新（数据卡更新不被挡）。
    if (anchor === a && tip.style.display !== 'none' && tip.__xamHtml === html) return;
    tip.__xamHtml = html;
    if (anchor && anchor !== a) anchor.removeAttribute('aria-describedby');
    anchor = a;
    tip.innerHTML = html;
    tip.style.pointerEvents = (content.action || content.layout === 'card') ? 'auto' : 'none'; // 数据卡可移入（0.1.24 velPopover pointer-events:auto），气泡不挡
    const actBtn = tip.querySelector ? tip.querySelector('.xam-tt-action') : null;
    if (actBtn && content.action && typeof content.action.onClick === 'function') {
      actBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (e.isTrusted === false) return; const fn = content.action.onClick; hide(); fn(); }); // 商店版 main.js:7690 动作只认真实点击：合成 click 不触发「拆解这条」AI（light DOM 自守）
    }
    tip.dataset.theme = theme();
    const bubble = isBubble(content);
    if (tip.classList) { tip.classList.toggle('xam-tt-bubble', bubble); tip.classList.toggle('xam-tt-card', !!(content && content.layout === 'card')); }
    if (bubble) { tip.style.left = '0px'; tip.style.top = '0px'; } // max-content 先归零再量，防旧位置挤窄
    tip.style.display = 'block';
    a.setAttribute('aria-describedby', 'xam-tt');
    const r = a.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    if (bubble) {
      // 与工作台窄提示同定位：水平居中于锚点，优先上方、空间不够翻下方，箭头跟随锚点中心
      const gap = 10, pad = 8;
      const left = Math.max(pad, Math.min(window.innerWidth - tw - pad, r.left + r.width / 2 - tw / 2));
      const above = (r.top - th - gap) >= pad || (r.top - th - gap) > (window.innerHeight - r.bottom - th - gap);
      const top = Math.max(pad, Math.min(window.innerHeight - th - pad, above ? r.top - th - gap : r.bottom + gap));
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
      tip.dataset.side = above ? 'top' : 'bottom';
      if (tip.style.setProperty) tip.style.setProperty('--ax', Math.max(14, Math.min(tw - 14, r.left + r.width / 2 - left)) + 'px');
      hover().attach(a, tip, { side: tip.dataset.side });
      return;
    }
    const gap = content && content.layout === 'card' ? 8 : 10, pad = 8;
    const left = Math.max(pad, Math.min(window.innerWidth - tw - pad, r.left + r.width / 2 - tw / 2));
    // 流速卡定位照原版 main.js:6282-6285：默认下方 bottom+8，下方不足且上方足够才翻上
    const above = content && content.layout === 'card'
      ? (r.bottom + gap + th > window.innerHeight - pad && r.top - th - gap >= pad)
      : ((r.top - th - gap) >= pad || (r.top - th - gap) > (window.innerHeight - r.bottom - th - gap));
    const top = content && content.layout === 'card'
      ? (above ? r.top - th - gap : r.bottom + gap)
      : Math.max(pad, Math.min(window.innerHeight - th - pad, above ? r.top - th - gap : r.bottom + gap));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    tip.dataset.side = above ? 'top' : 'bottom';
    if (tip.style.setProperty) tip.style.setProperty('--ax', Math.max(14, Math.min(tw - 14, r.left + r.width / 2 - left)) + 'px');
    hover().attach(a, tip, { side: tip.dataset.side });
  }
  let hideTimer = null;
  function hideDelayed(ms) { hover().scheduleClose(Number.isFinite(ms) ? ms : SPEC.hideDelay); }
  function leave(ev) { hover().leaveTrigger(ev); }
  function hideNow() { clearTimeout(hideTimer); clearTimeout(showTimer); showTimer = null;
    if (anchor) anchor.removeAttribute('aria-describedby');
    anchor = null;
    if (el) el.style.display !== 'none' && (el.style.display = 'none');
  }
  function hide() { hover().detach(); hideNow(); }
  function setText(node, text) {
    if (!node) return;
    if (text) node.setAttribute('data-xam-tt', String(text));
    else node.removeAttribute('data-xam-tt');
    node.removeAttribute('data-xam-tt-note');
    node.removeAttribute('title');
  }
  // data-xam-tt + 可选 data-xam-tt-note → 标题行 + 脚注说明行（两行结构）
  function contentOf(node) {
    const text = node.getAttribute('data-xam-tt');
    const note = node.getAttribute('data-xam-tt-note');
    if (note) return { title: text, note: note };
    // 兼容旧版行 DOM：扩展重载不重新注入已打开页面，旧 content script 渲染的
    // 今日活跃行仍是「标题 | 说明」整句拼接（v1.9.133 用户截图）。识别后拆两行，
    // 免得用户必须刷新页面才生效。
    const m = typeof text === 'string' && text.match(/^(.+?)\s*[|｜]\s*(.+)$/);
    if (m) return { title: m[1], note: m[2] };
    return { text: text };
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
    if (e.buttons || e.isTrusted === false) return; // 商店版 main.js:7068/4181 拖拽中/合成 mouseover 不弹悬浮卡（原版 onTipOver 在 shadow 内，咱们 document 捕获自守）
    const n = targetOf(e);
    if (!n) return;
    if (n === anchor) { hover().enterTrigger(); return; }
    // 朝当前浮层移动时延迟切换（0.1.24 tipHover.shouldDeferSwitch/deferSwitch）
    if (anchor && hover().shouldDeferSwitch(e)) {
      hover().deferSwitch(() => {
        if (n.isConnected && n.matches && n.matches(':hover')) show(n, contentOf(n));
      }, { trigger: n, ev: e });
      return;
    }
    hover().cancelSwitch();
    show(n, contentOf(n));
  }, true);
  document.addEventListener('mouseout', (e) => {
    if (e.isTrusted === false) return; // 合成 mouseout 不排关悬浮卡（同上）
    const n = targetOf(e);
    if (n && n === anchor) {
      const to = e.relatedTarget;
      if (!(to && n.contains && n.contains(to)) && !(to && el && el.contains && el.contains(to))) hover().leaveTrigger(e); // 商店版 main.js:7124 onTipOut containment：移入浮层子元素不算离开
    }
  }, true);
  document.addEventListener('focusin', (e) => {
    if (e.isTrusted === false) return; // 合成 focusin 不弹悬浮卡（同上）
    const n = targetOf(e);
    if (n) showNow(n, contentOf(n)); // 聚焦立即显示，与 tip/workbench 一致
  }, true);
  document.addEventListener('focusout', (e) => {
    if (e.isTrusted === false) return; // 合成 focusout 不排关悬浮卡（同上）
    const n = targetOf(e);
    if (n && n === anchor) hover().scheduleClose();
  }, true);
  // 商店版 main.js:3626-3658 handleRouteChange 先 hideVelocityPopover/
  // hideTip 再重扫：data-xam-tt 锚点随旧页 DOM 摘除，浮层不收会残留新页
  // （content.js closeRouteFloatingLayers 只收 heat/badge 同实例之外的层）。
  let ttLastRoutePath = (typeof location !== 'undefined' && location.pathname) || '';
  if (window.addEventListener) window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.source !== '__XAM_ROUTE__') return;
    // 原版 main.js:3627 handleRouteChange 路径未变即返回：防页面脚本伪造/重复派发路由消息关悬浮卡
    if (typeof location !== 'undefined' && location.pathname === ttLastRoutePath) return;
    if (typeof location !== 'undefined') ttLastRoutePath = location.pathname;
    hide();
  });

  // 商店版 main.js:3953-3981 setScrollLock 共享版：workbench/reply-review
  // 同一计数集，html+body 双轴保存原值+优先级、hidden !important 锁定，
  // 恢复仅当仍是咱们的 hidden 才写回（两模块各自存恢复会互相踩出 stuck hidden）。
  const scrollLockNames = new Set();
  let scrollLockSaved = null;
  window.XAM = window.XAM || {};
  window.XAM.scrollLock = {
    lock(name) {
      if (scrollLockNames.has(name)) return;
      if (!scrollLockNames.size) {
        scrollLockSaved = [];
        for (const el of [document.documentElement, document.body]) {
          if (!el) continue;
          for (const axis of ['overflow-x', 'overflow-y']) {
            scrollLockSaved.push({ style: el.style, axis, value: el.style.getPropertyValue(axis), priority: el.style.getPropertyPriority(axis) });
            el.style.setProperty(axis, 'hidden', 'important');
          }
        }
      }
      scrollLockNames.add(name);
    },
    unlock(name) {
      if (!scrollLockNames.delete(name)) return;
      if (!scrollLockNames.size && scrollLockSaved) {
        for (const it of scrollLockSaved) {
          if (it.style.getPropertyValue(it.axis) === 'hidden' && it.style.getPropertyPriority(it.axis) === 'important') {
            it.style.setProperty(it.axis, it.value, it.priority);
          }
        }
        scrollLockSaved = null;
      }
    },
  };
  window.XAM.tooltip = { show: show, showNow: showNow, hide: hide, hideDelayed: hideDelayed, leave: leave, isShownFor: function (a) { return !!a && anchor === a && !!el && el.style.display !== 'none'; }, setText: setText, htmlOf: htmlOf, contentOf: contentOf, isBubble: isBubble, CSS: CSS, SPEC: SPEC };
})();
