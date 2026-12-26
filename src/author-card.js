/* 对齐 XGuru 0.1.29 src/store/author-card/index.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function (root) {
  'use strict';

  const CARD_ATTR = 'data-xam-author-card';
  const STYLE_ID = 'xam-author-card-style';

  const CSS = `
[${CARD_ATTR}] {
  --xgac-bg: #ffffff;
  --xgac-surface: #f7f9f9;
  --xgac-surface-2: #eff3f4;
  --xgac-fg: #0f1419;
  --xgac-mute: #536471;
  --xgac-icon: #9aa6b2;
  --xgac-line: #eff3f4;
  --xgac-border: #cfd9de;
  --xgac-blue: #1d9bf0;
  --xgac-blue-soft: rgba(29, 155, 240, 0.1);
  --xgac-blue-bd: rgba(29, 155, 240, 0.28);
  --xgac-ok-fg: #047857;
  --xgac-ok-bg: #ecfdf5;
  --xgac-ok-bd: #a7f3d0;
  --xgac-warn-fg: #b45309;
  --xgac-warn-bg: #fffbeb;
  --xgac-warn-bd: #fde68a;
  --xgac-fresh-fg: #376d50;
  --xgac-fresh-bg: #eff9f2;
  --xgac-fresh-bd: #c9e7d4;
  --xgac-card-bg: #ffffff;
  --xgac-card-bd: #e2e8ec;
  --xgac-card-shadow: 0 2px 10px rgba(15, 20, 25, 0.045);
  --xgac-tile-bg: #f7f9fa;
  --xgac-tile-bd: #ebeff2;
  --xgac-ai-bg: #f4f9fe;
  --xgac-ai-bd: #dbeafe;
  --xgac-cta-bg: #14171a;
  --xgac-cta-fg: #ffd86b;
  display: block;
  width: 100%;
  box-sizing: border-box;
  margin: 2px 0 5px;
  font: 12px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  font-variant-numeric: tabular-nums;
  color: var(--xgac-fg);
}
[${CARD_ATTR}][data-xgac-open="0"] {
  padding-bottom: 6px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--xgac-line);
}
[${CARD_ATTR}][data-xgac-focal="1"] {
  margin-top: 8px;
}
[${CARD_ATTR}][data-xgac-theme="dark"] {
  --xgac-bg: #000000;
  --xgac-surface: #16181c;
  --xgac-surface-2: #202327;
  --xgac-fg: #e7e9ea;
  --xgac-mute: #8b98a5;
  --xgac-icon: #6e767d;
  --xgac-line: #2f3336;
  --xgac-border: #3e4144;
  --xgac-blue-soft: rgba(29, 155, 240, 0.14);
  --xgac-blue-bd: rgba(29, 155, 240, 0.34);
  --xgac-ok-fg: #41dba5;
  --xgac-ok-bg: #143b30;
  --xgac-ok-bd: rgba(65, 219, 165, 0.28);
  --xgac-warn-fg: #fbbf24;
  --xgac-warn-bg: rgba(245, 158, 11, 0.16);
  --xgac-warn-bd: rgba(245, 158, 11, 0.34);
  --xgac-fresh-fg: #78a58b;
  --xgac-fresh-bg: rgba(167, 222, 192, 0.10);
  --xgac-fresh-bd: rgba(167, 222, 192, 0.25);
  --xgac-card-bg: #16181c;
  --xgac-card-bd: #2f3336;
  --xgac-card-shadow: 0 2px 12px rgba(0, 0, 0, 0.36);
  --xgac-tile-bg: #1d2025;
  --xgac-tile-bd: #2f3336;
  --xgac-ai-bg: rgba(29, 155, 240, 0.08);
  --xgac-ai-bd: rgba(29, 155, 240, 0.24);
  --xgac-cta-bg: #f5c542;
  --xgac-cta-fg: #1a1200;
}
:where([${CARD_ATTR}]) * { box-sizing: border-box; }
:where([${CARD_ATTR}]) button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
:where([${CARD_ATTR}]) a { color: var(--xgac-blue); text-decoration: none; }
:where([${CARD_ATTR}]) a:hover { text-decoration: underline; }
[${CARD_ATTR}] .xgac-bar {
  width: 100%; display: flex; align-items: center; justify-content: flex-start; flex-wrap: wrap; gap: 3px 6px;
  padding: 0; border-radius: 0; background: transparent; border: 0; color: var(--xgac-mute); text-align: left;
  cursor: pointer;
}
[${CARD_ATTR}] .xgac-bar[data-xgac-static="1"] { cursor: default; }
.xgac-ic { flex: none; width: 12px; height: 12px; color: var(--xgac-icon); display: inline-block; }
.xgac-fact { display: inline-flex; align-items: center; gap: 3px; min-width: 0; color: var(--xgac-mute); }
.xgac-fact i { font-style: normal; }
.xgac-fact strong { color: var(--xgac-fg); font-weight: 700; }
.xgac-loc i { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.xgac-site { color: var(--xgac-blue); font-weight: 500; text-decoration: none; }
.xgac-site i { max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.xgac-sep { opacity: 0.45; }
.xgac-pill {
  display: inline-flex; align-items: center; gap: 3px; padding: 0 6px; height: 18px;
  border-radius: 999px; font-size: 11px; font-weight: 600; white-space: nowrap;
}
.xgac-pill i { font-style: normal; }
.xgac-pill.suspect { height:16px; padding:0 5px; border:0; background:#fcf1f5; color:#171717; font:400 11px/16px system-ui,sans-serif; }
[${CARD_ATTR}][data-xgac-theme="dark"] .xgac-pill.rel { color: var(--xgac-blue); background: var(--xgac-blue-soft); }
.xgac-pill.fresh {
  font-size: 10px; padding-inline: 8px;
  color: var(--xgac-fresh-fg); background: var(--xgac-fresh-bg); border: 1px solid var(--xgac-fresh-bd);
}
.xgac-pill.note { color: var(--xgac-ok-fg); background: var(--xgac-ok-bg); max-width: 170px; }
.xgac-pill.note i { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.xgac-pill.fresh .xgac-ic, .xgac-pill.note .xgac-ic { color: currentColor; opacity: 0.72; }
[${CARD_ATTR}] .xgac-toggle-btn {
  display: inline-flex; align-items: center; gap: 3px; flex: none;
  height: 19px; padding: 0 6px; margin-left: 2px; border-radius: 999px;
  background: var(--xgac-surface); border: 1px solid var(--xgac-line);
  font-size: 11.5px; font-weight: 500; color: var(--xgac-mute); line-height: 1;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;
}
[${CARD_ATTR}] .xgac-bar:hover .xgac-toggle-btn,
[${CARD_ATTR}] .xgac-toggle-btn:hover { border-color: var(--xgac-border); color: var(--xgac-fg); }
.xgac-toggle-btn[aria-expanded="true"] .xgac-chev { transform: rotate(180deg); }
.xgac-chev { transition: transform 0.16s ease; }
.xgac-peek {
  margin-top: 2px; padding: 0; display: flex; align-items: center;
  font-size: 12px; line-height: 1.4; color: var(--xgac-mute); min-width: 0;
}
.xgac-peek-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
.xgac-dossier {
  margin: 7px 0 8px; border-radius: 14px; border: 1px solid var(--xgac-card-bd);
  background: var(--xgac-card-bg); box-shadow: var(--xgac-card-shadow); overflow: hidden;
}
.xgac-free { padding: 12px 14px 11px; display: flex; flex-direction: column; gap: 7px; }
.xgac-free-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.xgac-stats { margin: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; color: var(--xgac-mute); }
.xgac-stats b { color: var(--xgac-fg); font-weight: 700; }
[${CARD_ATTR}] .xgac-close-btn {
  display: inline-flex; align-items: center; gap: 2px; flex: none; margin-left: auto;
  height: 20px; padding: 0 5px; border-radius: 999px; border: 0; background: transparent;
  font-size: 11px; font-weight: 500; color: var(--xgac-icon); line-height: 1;
  transition: color 0.14s ease, background-color 0.14s ease;
}
[${CARD_ATTR}] .xgac-close-btn i { font-style: normal; }
[${CARD_ATTR}] .xgac-close-btn .xgac-chev { transform: rotate(180deg); opacity: 0.85; }
[${CARD_ATTR}] .xgac-close-btn:hover { color: var(--xgac-mute); background: var(--xgac-surface); }
.xgac-bio { margin: 0; font-size: 13px; line-height: 1.5; color: var(--xgac-fg); white-space: pre-line; overflow-wrap: anywhere; }
.xgac-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; font-size: 12px; color: var(--xgac-mute); }
.xgac-meta-item { display: inline-flex; align-items: center; gap: 4px; }
.xgai-zone { border-top: 1px solid var(--xgac-line); background: var(--xgac-card-bg); padding: 12px 14px 13px; display: flex; flex-direction: column; gap: 10px; }
.xgai-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.xgai-title { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 700; color: var(--xgac-fg); }
.xgai-mini-link { font-size: 11.5px; font-weight: 400; color: var(--xgac-mute); }
.xgai-mini-link:hover { color: var(--xgac-fg); text-decoration: underline; }
.xgai-mini-link:disabled { opacity: .55; cursor: default; text-decoration: none; }
.xgai-mini-link:focus-visible { outline: 2px solid var(--xgac-mute); outline-offset: 2px; border-radius: 4px; }
.xgai-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@media (max-width: 500px) { .xgai-grid { grid-template-columns: 1fr; } }
.xgai-cell { background: var(--xgac-tile-bg); border: 1px solid var(--xgac-tile-bd); border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.xgai-k { font-size: 11px; color: var(--xgac-mute); display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.xgai-k-lbl { display: inline-flex; align-items: center; gap: 4px; min-width: 0; }
.xgai-k-lbl i { font-style: normal; }
.xgai-v { font-size: 13px; font-weight: 700; color: var(--xgac-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.xgai-flag { font-size: 10.5px; font-weight: 600; padding: 0 6px; height: 17px; line-height: 15px; border: 1px solid transparent; border-radius: 999px; white-space: nowrap; }
.xgai-flag.warn { color: var(--xgac-warn-fg); background: var(--xgac-warn-bg); border-color: var(--xgac-warn-bd); }
.xgai-flag.ok { color: var(--xgac-ok-fg); background: var(--xgac-ok-bg); border-color: var(--xgac-ok-bd); }
.xgai-ai-box { background: var(--xgac-ai-bg); border: 1px solid var(--xgac-ai-bd); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 7px; }
.xgai-ai-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.xgai-ai-title { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 700; color: var(--xgac-fg); }
.xgai-ai-title small { font-weight: 500; color: var(--xgac-mute); font-size: 11px; }
.xgai-ai-btns { display: inline-flex; align-items: center; gap: 8px; }
.xgai-ai-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 3px; font-size: 12px; line-height: 1.45; color: var(--xgac-fg); }
.xgai-ai-list li b, .xgai-ai-list li span { color: var(--xgac-mute); font-weight: 600; }
.xgai-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-top: 2px; }
.xgai-chips { display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.xgai-chip { display: inline-flex; align-items: center; gap: 3px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--xgac-tile-bg); border: 1px solid var(--xgac-tile-bd); font-size: 11.5px; font-weight: 600; color: var(--xgac-fg); }
.xgai-chip i { font-style: normal; }
.xgai-chip b { color: var(--xgac-blue); }
.xgai-btns { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
[${CARD_ATTR}] .xgai-btn-pri, [${CARD_ATTR}] .xgai-btn-sec {
  height: 28px; padding: 0 12px; border-radius: 999px; font-size: 12px; font-weight: 700;
  display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;
}
[${CARD_ATTR}] .xgai-btn-pri { background: var(--xgac-blue); color: #ffffff; border: 0; }
[${CARD_ATTR}] .xgai-btn-pri:hover { filter: brightness(1.06); }
[${CARD_ATTR}] .xgai-btn-pri:disabled { opacity: 0.65; cursor: default; }
[${CARD_ATTR}] .xgai-btn-sec { background: var(--xgac-card-bg); color: var(--xgac-fg); border: 1px solid var(--xgac-border); }
[${CARD_ATTR}] .xgai-btn-sec:hover { border-color: var(--xgac-mute); }
[${CARD_ATTR}] .xgai-btn-sec.is-saved { border-color: #00ba7c; color: var(--xgac-ok-fg); background: var(--xgac-ok-bg); }
.xgai-lock-card {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  background: var(--xgac-tile-bg); border: 1px solid var(--xgac-tile-bd); border-radius: 10px; padding: 11px 12px;
}
.xgai-lock-copy { display: flex; flex-direction: column; gap: 5px; min-width: 0; flex: 1; }
.xgai-lock-title { display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 700; color: var(--xgac-fg); }
.xgai-lock-chips { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.xgai-lock-chips span { padding: 2px 7px; border-radius: 6px; background: var(--xgac-card-bg); border: 1px solid var(--xgac-tile-bd); color: var(--xgac-mute); font-size: 11px; }
[${CARD_ATTR}] .xgai-pro-btn {
  height: 30px; padding: 0 14px; border-radius: 999px; font-size: 12px; font-weight: 700;
  background: var(--xgac-cta-bg); color: var(--xgac-cta-fg); white-space: nowrap;
  border: 0; box-shadow: 0 1px 2px rgba(15, 20, 25, 0.14);
}
[${CARD_ATTR}] .xgai-pro-btn:hover { filter: brightness(1.03); }
[${CARD_ATTR}] .xam-pro-corner { transform: translateY(-4px) rotate(-11deg); margin-left: 1px; }
.xgai-status-msg { font-size: 11.5px; color: var(--xgac-mute); }
.xgai-status-msg.warn { color: var(--xgac-warn-fg); }
.xgai-status-msg.err { color: #f4212e; }
.xgai-note-form { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.xgai-note-inp {
  flex: 1; min-width: 0; height: 28px; padding: 0 9px; border-radius: 8px;
  border: 1px solid var(--xgac-border); background: var(--xgac-bg); color: var(--xgac-fg);
  font: inherit; font-size: 12px;
}
.xgai-ai-box.is-busy {
  background: radial-gradient(ellipse closest-side at 50% 56%, rgba(29, 155, 240, 0.14), rgba(245, 179, 1, 0.04) 64%, var(--xgac-ai-bg) 100%);
}
[${CARD_ATTR}][data-xgac-theme="dark"] .xgai-ai-box.is-busy {
  background: radial-gradient(ellipse closest-side at 50% 56%, rgba(29, 155, 240, 0.2), rgba(245, 179, 1, 0.05) 64%, rgba(29, 155, 240, 0.08) 100%);
}
.xgai-spell-wrap { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 4px 0 2px; }
.xgai-spell-stage {
  position: relative; margin: 0 auto; width: 232px; max-width: 100%; height: 88px;
  display: flex; align-items: center; justify-content: center;
}
.xgai-spell-fx { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
.xgai-mage-spirit { position: relative; z-index: 1; width: 64px; height: 59px; transform: translateX(-22px); overflow: visible; }
.xgai-orbit { opacity: 0.45; }
.xgai-star { transform-box: fill-box; transform-origin: center; }
.xgai-wand { transform-box: view-box; transform-origin: 60px 60px; }
.xgai-scan-bar { transform-box: fill-box; transform-origin: left center; }
.xgai-spell-status { margin: 0; font-size: 11.5px; font-weight: 600; color: #1074b6; text-align: center; }
[${CARD_ATTR}][data-xgac-theme="dark"] .xgai-spell-status { color: #66c1ff; }
[${CARD_ATTR}][data-xgac-theme="dark"] .xgai-scan-card rect:first-child { fill: #1d2025; stroke: rgba(56, 189, 248, 0.45); }
[${CARD_ATTR}][data-xgac-theme="dark"] .xgai-scan-card rect:nth-child(3) { fill: #3e4144; }
@media (prefers-reduced-motion: no-preference) {
  .xgai-mage-spirit { animation: xgai-float 2.6s ease-in-out infinite; }
  .xgai-wand { animation: xgai-wand-wave 1.8s ease-in-out infinite; }
  .xgai-orbit { animation: xgai-orbit-spin 3.2s linear infinite; }
  .xgai-star { animation: xgai-glint 1.8s ease-in-out infinite; }
  .xgai-star:nth-last-child(2) { animation-delay: -0.6s; }
  .xgai-star:last-child { animation-delay: 0.7s; }
  .xgai-scan-card { animation: xgai-card-bob 2.4s ease-in-out infinite; }
  .xgai-scan-bar { animation: xgai-scan-pulse 1.5s ease-in-out infinite; }
  .xgai-scan-bar:nth-child(5) { animation-delay: 0.22s; }
  .xgai-scan-bar:nth-child(6) { animation-delay: 0.44s; }
}
@keyframes xgai-float {
  0%, 100% { transform: translateX(-22px) translateY(0) rotate(-1deg); }
  50% { transform: translateX(-22px) translateY(-5px) rotate(2deg); }
}
@keyframes xgai-wand-wave {
  0%, 100% { transform: rotate(-6deg); }
  50% { transform: rotate(9deg); }
}
@keyframes xgai-orbit-spin { to { stroke-dashoffset: -162; } }
@keyframes xgai-glint {
  0%, 100% { opacity: 0.45; transform: scale(0.75) rotate(0deg); }
  50% { opacity: 1; transform: scale(1.18) rotate(12deg); }
}
@keyframes xgai-card-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}
@keyframes xgai-scan-pulse {
  0%, 100% { opacity: 0.35; transform: scaleX(0.65); }
  50% { opacity: 1; transform: scaleX(1); }
}
`;

  function svgIc(paths) {
    return `<svg class="xgac-ic" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  const ICONS = {
    calendar: svgIc('<rect x="2.5" y="3.2" width="11" height="10.3" rx="2"/><path d="M5.2 1.8v2.4M10.8 1.8v2.4M2.5 6.4h11"/>'),
    pin: svgIc('<path d="M8 14s4.2-3.7 4.2-7.1a4.2 4.2 0 1 0-8.4 0C3.8 10.3 8 14 8 14Z"/><circle cx="8" cy="6.9" r="1.4"/>'),
    link: svgIc('<path d="M6.7 9.3a3.2 3.2 0 0 0 4.5 0l2-2a3.2 3.2 0 0 0-4.5-4.5l-1.1 1.1"/><path d="M9.3 6.7a3.2 3.2 0 0 0-4.5 0l-2 2a3.2 3.2 0 0 0 4.5 4.5l1.1-1.1"/>'),
    org: svgIc('<rect x="2.5" y="6" width="11" height="7.5" rx="1.5"/><path d="M5.5 6V4a2.5 2.5 0 0 1 5 0v2"/>'),
    tag: svgIc('<path d="M2.5 8.5V3.5a1 1 0 0 1 1-1h5l5 5-5 5-5-5Z"/><circle cx="5.7" cy="5.7" r=".8"/>'),
    pinned: svgIc('<path d="M5.5 2.5h5l-.8 3.8 2 1.9H4.3l2-1.9-.8-3.8Z"/><path d="M8 8.2v5.3"/>'),
    note: svgIc('<path d="M11.3 2.5a1.5 1.5 0 0 1 2.2 2.2L6.1 12.1l-2.9.7.7-2.9Z"/>'),
    chevron: '<svg class="xgac-chev" viewBox="0 0 14 14" width="11" height="11" fill="none" aria-hidden="true"><path d="M3.5 5.25L7 8.75L10.5 5.25" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  function fmtMod() {
    return root.XAM?.authorCardFormat || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  }

  function escHtml(str) {
    const V = root.XAM?.view;
    if (V && typeof V.esc === 'function') return V.esc(str);
    return String(str ?? '').replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveSlot(target, getStyle) {
    const header = target?.headerRow;
    const container = target?.tweetContainer;
    if (!header || !container || !header.parentElement) return null;
    const isRowFlex = (el) => {
      if (!el) return false;
      const st = typeof getStyle === 'function' ? getStyle(el) : null;
      const flexDir = st?.flexDirection || el?._style?.flexDirection || '';
      const display = st?.display || el?._style?.display || '';
      return flexDir.startsWith('row') && (!display || display.includes('flex'));
    };
    const isHeaderOnlyWrap = (el) => {
      if (!el || el === container || !el.parentElement) return false;
      if (el.querySelector?.('[data-testid="tweetText"], [role="group"]')) return false;
      if (typeof el.getBoundingClientRect === 'function') {
        const r = el.getBoundingClientRect();
        if (r && Number.isFinite(r.height) && r.height > 72) return false;
      }
      return true;
    };
    let anchor = header;
    for (let i = 0; i < 6; i++) {
      const parent = anchor.parentElement;
      if (!isHeaderOnlyWrap(parent)) break;
      const gp = parent.parentElement;
      const rowSelf = isRowFlex(parent);
      const rowParent = gp && gp !== container && isRowFlex(gp) && isHeaderOnlyWrap(gp);
      if (!rowSelf && !rowParent) break;
      anchor = parent;
    }
    if (!anchor.parentElement) return null;
    return { insertParent: anchor.parentElement, insertAfter: anchor, isFocalSlot: anchor !== header };
  }

  function create(host) {
    const F = fmtMod();
    let expandedKey = '';
    let lastTargets = [];
    let listenersBound = false;
    let insightsBooted = false;

    function ensureStyle() {
      if (typeof document === 'undefined' || !document.documentElement) return;
      if (document.getElementById(STYLE_ID)) return;
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = (root.XAM?.proUi?.css || '') + CSS;
      document.documentElement.appendChild(st);
    }

    // 内部重扫只认 lastTargets 覆盖范围（partial）：lastTargets 常是宿主脏集
    // 子集，全量清理会删光子集外卡片，与下一轮子集扫描轮流删/加 ping-pong
    // （停滚反复跳动根因）。原版宿主永远传全量 targets 才可全删；咱们宿主
    // 传脏集子集（防停滚批量撑高），清理口径随之收窄到覆盖 article 内，
    // 同 notification-people changedCells 只删变更 cell 内。
    function rescanLast() {
      if (lastTargets.length) scan(lastTargets, true, null, { partial: true });
    }

    function bindGlobalEvents() {
      if (listenersBound || typeof window === 'undefined' || typeof document === 'undefined') return;
      listenersBound = true;
      window.addEventListener('xam:author-profiles-updated', () => {
        rescanLast();
      });
      document.addEventListener('keydown', (ev) => {
        // Esc 分层（第二轮深挖）：合成/IME/已处理 Esc 不关层；原生 dialog[open]
        // （深度解读/追踪弹窗）在上层时先关弹窗，不连带收起作者卡
        if (ev.key !== 'Escape' || !expandedKey) return;
        if (ev.isTrusted === false || ev.defaultPrevented || ev.isComposing || ev.keyCode === 229) return;
        try { const path = ev.composedPath ? ev.composedPath() : []; if (path.some((n) => n && n.tagName === 'DIALOG' && n.open)) return; } catch (e) {}
        ev.stopPropagation();
        expandedKey = '';
        rescanLast();
      });
    }

    function removeAllCards() {
      if (typeof document === 'undefined') return;
      document.querySelectorAll(`[${CARD_ATTR}]`).forEach((el) => el.remove());
    }

    function renderCard(card, ctx) {
      const { handle, tweetId, profile, metrics, tweetContainer, source, lang, theme, open, note } = ctx;
      const en = lang === 'en';
      const L = (zh, enText, jaText) => (en ? enText : lang === 'ja' ? (jaText || ((root.XAM?.I18n?.t?.(zh) ?? zh) !== zh ? root.XAM.I18n.t(zh) : enText)) : zh); // ja 第三参>词典>英文
      const now = Date.now();
      const aboutCreated = ctx.aboutCreatedAt;
      const createdAt = Number.isFinite(profile.createdAt) ? profile.createdAt : aboutCreated;
      const joined = F ? F.formatJoined(createdAt, now, lang) : null;
      const rel = F ? F.formatRelation(profile, lang) : null;
      const parody = F ? F.formatParody(profile.parodyLabel, lang) : '';
      const bio = typeof profile.bio === 'string' ? profile.bio.trim() : '';
      const loc = typeof profile.location === 'string' ? profile.location.trim() : '';
      const siteUrl = F ? F.safeHttpUrl(profile.website?.url) : '';
      const siteLabel = siteUrl ? String(profile.website?.label || '').trim() : '';
      const pinnedUrl = /^\d{1,25}$/.test(String(profile.pinnedTweetId || ''))
        ? `https://x.com/${encodeURIComponent(handle)}/status/${profile.pinnedTweetId}`
        : '';

      const hasDetails = Boolean(
        bio || loc || siteUrl || pinnedUrl || profile.affiliate || profile.category
        || parody || joined || profile.legacyPreSnowflake || Number.isFinite(profile.following) || root.XAM?.authorInsights
      );

      const factItems = [];
      if (Number.isFinite(profile.followers)) {
        const num = F ? F.formatCompactCount(profile.followers, lang) : String(profile.followers);
        factItems.push(`<span class="xgac-fact"><strong>${escHtml(num)}</strong> ${escHtml(L('粉丝', 'followers'))}</span>`);
      }
      if (Number.isFinite(profile.following)) {
        const num = F ? F.formatCompactCount(profile.following, lang) : String(profile.following);
        factItems.push(`<span class="xgac-fact"><strong>${escHtml(num)}</strong> ${escHtml(L('关注', 'following'))}</span>`);
      }
      if (joined) {
        factItems.push(
          joined.fresh
            ? `<span class="xgac-pill fresh" title="${escHtml(joined.full)}">${ICONS.calendar}<i>${escHtml(joined.short)}</i></span>`
            : `<span class="xgac-fact" title="${escHtml(joined.full)}">${ICONS.calendar}<i>${escHtml(joined.short)}</i></span>`
        );
      } else if (profile.legacyPreSnowflake) {
        factItems.push(
          `<span class="xgac-fact" title="${escHtml(L('2016年及以前注册的早期账号', 'Early account joined in 2016 or earlier'))}">${ICONS.calendar}<i>${escHtml(L('≤2016年', '≤2016'))}</i></span>`
        );
      }
      if (loc) {
        factItems.push(`<span class="xgac-fact xgac-loc" title="${escHtml(loc)}">${ICONS.pin}<i>${escHtml(loc)}</i></span>`);
      }
      if (siteUrl && siteLabel) {
        factItems.push(`<a class="xgac-fact xgac-site" href="${escHtml(siteUrl)}" target="_blank" rel="noopener noreferrer" data-xgac-ext title="${escHtml(siteUrl)}">${ICONS.link}<i>${escHtml(siteLabel)}</i></a>`);
      }

      const pills = [];
      if (rel) pills.push(`<span class="xgac-pill rel">${escHtml(rel.label)}</span>`);
      const followBack = F && F.followBackLabel ? F.followBackLabel(profile.following, profile.followers, lang) : '';
      if (followBack) pills.push(`<span class="xgac-pill suspect" title="${escHtml(L('粉丝数超过 1,000，且关注数 ≥ 粉丝数', 'More than 1,000 followers, and following ≥ followers', 'フォロワー1,000超でフォロー数≥フォロワー数'))}">${escHtml(followBack)}</span>`);
      if (parody) pills.push(`<span class="xgac-pill">${escHtml(parody)}</span>`);
      if (note) pills.push(`<span class="xgac-pill note" title="${escHtml(note)}">${ICONS.note}<i>${escHtml(note)}</i></span>`);

      const freeStats = [];
      if (Number.isFinite(profile.followers)) {
        const exact = F ? F.formatExactCount(profile.followers, lang) : String(profile.followers);
        freeStats.push(`<span><b>${escHtml(exact)}</b> ${escHtml(L('粉丝', 'followers'))}</span>`);
      }
      if (Number.isFinite(profile.following)) {
        const exact = F ? F.formatExactCount(profile.following, lang) : String(profile.following);
        freeStats.push(`<span><b>${escHtml(exact)}</b> ${escHtml(L('关注', 'following'))}</span>`);
      }
      if (joined) freeStats.push(`<span class="xgac-meta-item">${ICONS.calendar}${escHtml(joined.full)}</span>`);
      else if (profile.legacyPreSnowflake) {
        freeStats.push(`<span class="xgac-meta-item">${ICONS.calendar}${escHtml(L('2016年及以前加入（早期账号）', 'Joined ≤2016 (early account)'))}</span>`);
      }

      const freeMeta = [];
      if (profile.affiliate) freeMeta.push(`<span class="xgac-meta-item">${ICONS.org}${escHtml(L('隶属', 'Affiliated:'))} ${escHtml(profile.affiliate)}</span>`);
      if (profile.category) freeMeta.push(`<span class="xgac-meta-item">${ICONS.tag}${escHtml(profile.category)}</span>`);
      if (loc) freeMeta.push(`<span class="xgac-meta-item">${ICONS.pin}${escHtml(L('自填地区：', 'Location: '))}${escHtml(loc)}</span>`);
      if (siteUrl && siteLabel) freeMeta.push(`<a class="xgac-meta-item" href="${escHtml(siteUrl)}" target="_blank" rel="noopener noreferrer" data-xgac-ext>${ICONS.link}${escHtml(siteLabel)}</a>`);
      if (pinnedUrl) freeMeta.push(`<a class="xgac-meta-item" href="${escHtml(pinnedUrl)}" target="_blank" rel="noopener noreferrer" data-xgac-ext>${ICONS.pinned}${escHtml(L('查看置顶帖', 'Pinned post'))}</a>`);

      card.setAttribute('data-xgac-theme', theme);
      card.setAttribute('data-xgac-handle', handle);
      card.setAttribute('data-xgac-open', open ? '1' : '0');
      card.replaceChildren ? card.replaceChildren() : (card.innerHTML = '');

      const barEl = document.createElement('div');
      barEl.className = 'xgac-bar';
      barEl.setAttribute('data-xgac-bar', '');
      if (!hasDetails) barEl.setAttribute('data-xgac-static', '1');
      const toggleHtml = hasDetails
        ? `<button type="button" class="xgac-toggle-btn" data-xgac-toggle aria-expanded="${open ? 'true' : 'false'}"><span>${escHtml(open ? L('收起', 'Hide') : L('展开', 'Details'))}</span>${ICONS.chevron}</button>`
        : '';
      barEl.innerHTML =
        factItems.join('<span class="xgac-sep" aria-hidden="true">·</span>') +
        pills.join('') +
        toggleHtml;
      card.appendChild(barEl);

      if (!open && bio) {
        const peekEl = document.createElement('div');
        peekEl.className = 'xgac-peek';
        peekEl.innerHTML = `<span class="xgac-peek-text">${escHtml(bio.replace(/\s+/g, ' '))}</span>`;
        card.appendChild(peekEl);
      }

      if (open) {
        const dossier = document.createElement('div');
        dossier.className = 'xgac-dossier';
        const freeBox = document.createElement('div');
        freeBox.className = 'xgac-free';
        freeBox.innerHTML =
          `<header class="xgac-free-top">` +
            (freeStats.length ? `<p class="xgac-stats">${freeStats.join('')}</p>` : '') +
            `<button type="button" class="xgac-close-btn" data-xgac-close aria-label="${escHtml(L('收起', 'Hide'))}" title="${escHtml(L('收起', 'Hide'))}"><i>${escHtml(L('收起', 'Hide'))}</i>${ICONS.chevron}</button>` +
          `</header>` +
          (bio ? `<p class="xgac-bio">${escHtml(bio)}</p>` : '') +
          (freeMeta.length ? `<footer class="xgac-meta">${freeMeta.join('')}</footer>` : '');
        dossier.appendChild(freeBox);
        const proSlot = document.createElement('div');
        proSlot.setAttribute('data-xgac-pro-slot', '');
        dossier.appendChild(proSlot);
        card.appendChild(dossier);
      }

      card.querySelectorAll('[data-xgac-ext]').forEach((a) => {
        a.onclick = (ev) => ev.stopPropagation();
      });

      if (hasDetails) {
        const toggleCard = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const cardKey = `${handle}|${tweetId || ''}`;
          expandedKey = expandedKey === cardKey ? '' : cardKey;
          rescanLast();
        };
        const toggleBtn = barEl.querySelector('[data-xgac-toggle]');
        if (toggleBtn) toggleBtn.onclick = toggleCard;
        const closeBtn = card.querySelector('[data-xgac-close]');
        if (closeBtn) {
          closeBtn.onclick = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            expandedKey = '';
            rescanLast();
          };
        }
        barEl.onclick = (ev) => {
          if (ev.target?.closest?.('[data-xgac-ext], [data-xgac-toggle]')) return;
          toggleCard(ev);
        };
      }

      if (open) {
        const proSlot = card.querySelector('[data-xgac-pro-slot]');
        const insights = root.XAM?.authorInsights;
        if (proSlot && insights && typeof insights.renderSlot === 'function') {
          insights.renderSlot(proSlot, {
            handle,
            tweetId,
            profile,
            metrics,
            source,
            tweetContainer,
            host,
            lang,
            dark: theme === 'dark',
            rerender: () => {
              card.dataset.xgacRenderKey = '';
              rescanLast();
            },
          });
        }
      }
    }

    const slotMemo = new WeakMap(); // headerRow -> slot（r42 几何缓存）
    function scan(targets, _canWrite, _changedCells, opts) {
      bindGlobalEvents();
      lastTargets = Array.isArray(targets) ? targets : [];
      if (host?.isAuthorCardEnabled?.() === false) {
        removeAllCards();
        return;
      }
      ensureStyle();
      const C = root.XAM?.copilot;
      const getStyle = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle : null;
      const theme = host?.isDark?.() ? 'dark' : 'light';
      const lang = host?.lang?.() || 'zh';
      const clock = root.XAM?.tz;
      const zone = clock?.current();
      const today = clock?.dayKey(Date.now(), zone);
      const proActive = Boolean(host?.membership?.active?.());
      const insights = root.XAM?.authorInsights;
      if (proActive && insights?.ensureLoaded && !insightsBooted) {
        insightsBooted = true;
        Promise.resolve(insights.ensureLoaded(host?.local)).then(() => {
          rescanLast();
        });
      }
      const keep = new Set();

      for (const target of lastTargets) {
        if (!target || !target.tweetContainer || !target.headerRow) continue;
        if (C && typeof C.isInsideQuotedCard === 'function' && C.isInsideQuotedCard(target.headerRow, target.tweetContainer)) continue;
        const rawHandle = target.linkInfo?.authorHandle;
        if (!rawHandle) continue;
        const handle = String(rawHandle).replace(/^@+/, '').trim().toLowerCase();
        const profile = host?.authorProfile?.(handle);
        const tweetId = String(target.linkInfo?.id || '');
        // r42：resolveSlot 逐祖先 getComputedStyle+rect，此前每批每条重算；
        // 同 headerRow 缓存槽位，落点仍挂载即复用，X 重排后校验失效重算。
        // r29a：加 2.5s 过期——头部 wrap 重构后旧 anchor 仍挂载同父，
        // 校验查不出，卡片落点永久过期；过期后下一轮重算刷新。
        let slot = slotMemo.get(target.headerRow);
        if (!slot || Date.now() - (slot.at || 0) >= 2500 ||
            !slot.insertParent.isConnected || slot.insertAfter.parentElement !== slot.insertParent) {
          slot = resolveSlot(target, getStyle);
          if (slot) { slot.at = Date.now(); slotMemo.set(target.headerRow, slot); } else slotMemo.delete(target.headerRow);
        }
        if (!slot) continue;
        if (!profile) {
          // 通知页虚拟列表格高在首测时定型：档案经 relay 晚到再插入作者卡
          // 会把已测格撑高、下一格按旧高定位压上来（几行字叠加），点回复
          // 开弹窗触发重测又表现为页面自动滚动。通知格内首扫先占同高位，
          // 档案到后原位填充；6 秒仍无档案撤占位，不留空档。
          const inNotif = target.tweetContainer.closest?.('[data-testid="notification"]');
          if (inNotif) {
            const existing0 = [...slot.insertParent.children].find((ch) => ch.hasAttribute && ch.hasAttribute(CARD_ATTR)) || null;
            if (existing0 && existing0.dataset.xgacRenderKey) { keep.add(existing0); continue; }
            const since = existing0 ? Number(existing0.dataset.xgacPendingSince || 0) : 0;
            if (!existing0 || (since && Date.now() - since <= 6000)) {
              const ph = existing0 || document.createElement('div');
              if (!existing0) {
                ph.setAttribute(CARD_ATTR, '1');
                ph.setAttribute('data-xam-ui', '1');
                ph.setAttribute('data-xam-owned', '1');
                ph.dataset.xgacPendingSince = String(Date.now());
                ph.style.minHeight = '54px';
                slot.insertParent.insertBefore(ph, slot.insertAfter.nextSibling || null);
              }
              keep.add(ph);
            }
          }
          continue;
        }

        const existing = [...slot.insertParent.children].find((ch) => ch.hasAttribute && ch.hasAttribute(CARD_ATTR)) || null;
        const card = existing || document.createElement('div');
        if (!existing) {
          card.setAttribute(CARD_ATTR, '1');
          card.setAttribute('data-xam-ui', '1');
        }
        // 卡根纳入 owned 过滤：删/加 mutation 不再自激触发脏扫描（旧版
        // 残留卡在此回填标记）。只切自激不够，子集删卡靠下方 partial 清理根治。
        if (!card.hasAttribute('data-xam-owned')) card.setAttribute('data-xam-owned', '1');
        if (slot.isFocalSlot) card.setAttribute('data-xgac-focal', '1');
        else if (card.hasAttribute('data-xgac-focal')) card.removeAttribute('data-xgac-focal');
        if (card.parentElement !== slot.insertParent || card.previousElementSibling !== slot.insertAfter) {
          slot.insertParent.insertBefore(card, slot.insertAfter.nextSibling || null);
        }
        keep.add(card);
        if (card.dataset.xgacPendingSince) { delete card.dataset.xgacPendingSince; card.style.minHeight = ''; }

        const activeInput = typeof document !== 'undefined' && document.activeElement && card.contains(document.activeElement)
          && document.activeElement.classList?.contains('xgai-note-inp');
        if (activeInput) continue;

        const cardKey = `${handle}|${tweetId}`;
        const open = expandedKey === cardKey;
        const note = proActive && insights?.getNote ? insights.getNote(handle) : '';
        const aboutCreatedAt = proActive && insights?.getAbout ? (insights.getAbout(handle)?.createdAt || 0) : 0;
        const metrics = tweetId ? host?.metrics?.(tweetId) : null;
        const renderKey = [
          handle, tweetId, theme, lang, zone, today, open ? '1' : '0', proActive ? 'P' : 'F',
          profile.observedAt || 0, profile.createdAt || (profile.legacyPreSnowflake ? 'L' : ''),
          profile.followers ?? '', profile.following ?? '',
          aboutCreatedAt, note, metrics?.views ?? '', host?.hasBenchmark?.(handle) ? 'B' : '',
        ].join('|');

        if (card.dataset.xgacRenderKey === renderKey) continue;
        card.dataset.xgacRenderKey = renderKey;
        const source = open && host?.extract ? host.extract(target) : null;
        renderCard(card, {
          handle, tweetId, profile, metrics, tweetContainer: target.tweetContainer,
          source, lang, theme, open, note, aboutCreatedAt,
        });
      }

      if (typeof document !== 'undefined') {
        // partial（脏集子集/内部重扫）：只清理覆盖 article 内的失效卡，
        // 子集外卡片一律不动，空子集不删任何卡；全量扫描才全局清理
        // （含虚拟列表已回收、路由切换后的残留卡，2.5s 全量兜底）。
        const partial = Boolean(opts && opts.partial);
        let covered = null;
        if (partial) {
          covered = new Set();
          for (const t of lastTargets) if (t && t.tweetContainer) covered.add(t.tweetContainer);
          if (opts.covered) for (const art of opts.covered) if (art) covered.add(art);
        }
        const sweepCard = (el) => {
          if (keep.has(el)) return;
          if (covered) {
            // r42：原 O(卡数×覆盖数) contains 循环改最近 article 查集
            const hostArt = el.closest ? el.closest('article') : null;
            if (!covered.has(el) && !(hostArt && covered.has(hostArt))) return;
          }
          el.remove();
        };
        if (covered && covered.size <= 40) {
          // r54b：脏集子集清理此前每批全文档 querySelectorAll 扫全部
          // 作者卡再逐个 closest 判覆盖；卡片落点恒在覆盖 article 内
          // （resolveSlot 锚点不越出 tweetContainer），只查覆盖子树，
          // 覆盖过大（>40）时全文档一扫反而便宜，走原路。
          const seenCards = new Set();
          for (const art of covered) {
            if (!art || !art.querySelectorAll) continue;
            art.querySelectorAll(`[${CARD_ATTR}]`).forEach((el) => {
              if (!seenCards.has(el)) { seenCards.add(el); sweepCard(el); }
            });
          }
        } else {
          document.querySelectorAll(`[${CARD_ATTR}]`).forEach(sweepCard);
        }
      }
    }

    return { scan, removeAllCards };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { create, resolveSlot, CARD_ATTR };
  } else {
    const xp = (root.XAM ||= {});
    xp.authorCardAvailable = true;
    (xp.feedTools ||= []).push(create);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
