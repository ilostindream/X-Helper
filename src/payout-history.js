/* 收益历史（预测偏差对照弹窗）：原居 payout-celebration.js（0.1.36 openHistory
 * 照搬 XGuru，AGPL-3.0，mileson/xguru，保留署名），发薪庆祝弹窗按 Stone
 * 2026-12-22 精简决定删除后，收益历史与海报横幅共用的精灵 SVG 独立保留于此。
 * 命名空间 XAM.payoutHistory / 宿主 id xam-payout-history；数值/文案/样式与
 * 原文件逐字一致，仅摘除庆祝弹窗、查收浮卡与反馈页脚。 */
(function (root) {
  'use strict';

  const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif';
  const SVG_FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', Arial, sans-serif";
  const esc = (s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmtMoney(n, digits) {
    if (n == null || !Number.isFinite(n)) return '—'; // 商店版 view.js:74 严格数值，字符串不强转
    const d = digits == null ? 2 : digits;
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }


  function isImeKey(ev) {
    return !!(ev && (ev.isComposing || ev.keyCode === 229));
  }


  // 采用官方 8 瓣对称云朵轮廓（由 MINI_SPIRIT_OUTLINE 等比放大居中）
  const CLOUD_OUTLINE = 'M48 11c5.2 0 9.7 3 11.7 7.4 4.8-.6 9.7 1.7 12.2 6.1 2.4 4.3 1.9 9.5-.9 13.3 3.7 3.2 4.8 8.6 2.3 13.1-2.5 4.6-7.7 6.8-12.7 5.7-2.4 4.4-7.1 7.2-12.6 7.2-5.4 0-10.1-2.8-12.5-7.1-5 1.1-10.2-1.2-12.7-5.8-2.4-4.5-1.4-9.8 2.3-13-2.9-3.8-3.3-9-1-13.3 2.5-4.4 7.4-6.7 12.2-6.1C38.3 14 42.8 11 48 11Z';
  const SPARKLE_PATH = 'M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8Z';
  const STAR_PATH = 'm0-11 3.3 6.4 7.1 1.3-5 5.2.9 7L0 6.5l-6.3 3.4.9-7-5-5.2 7.1-1.3Z';

  function spiritSvgMarkup(mode, opts) {
    const o = opts || {};
    const kind = ['celebrate', 'calibrate', 'wand', 'coin', 'checking'].includes(mode) ? mode : 'celebrate';
    const uid = `${o.idPrefix || 'pc'}-${kind}`;
    const hasCrown = kind === 'celebrate' || kind === 'wand';
    const isHappy = kind === 'celebrate' || kind === 'wand';
    const showBurst = kind === 'celebrate';

    const paw = `<g fill="url(#${uid}-paw)" stroke="#0872cb" stroke-opacity=".28" stroke-width=".75">
      <ellipse rx="7.2" ry="5.8"/>
      <ellipse cx="-2.4" cy="-2.2" rx="2.1" ry="1.3" fill="#ffffff" opacity=".28"/>
    </g>`;

    const crown = hasCrown
      ? `<g transform="translate(80 18) rotate(8)">
          <g class="pc-crown">
            <g fill="url(#${uid}-gold)" stroke="#cf7400" stroke-width="1.15" stroke-linejoin="round">
              <path d="M-19 7 L-21 -7 L-9 0 L0 -12 L9 0 L21 -7 L19 7 Z"/>
              <rect x="-18" y="6.5" width="36" height="4.8" rx="2.4"/>
              <circle cx="-21" cy="-7" r="2.6"/><circle cx="0" cy="-12.2" r="2.8"/><circle cx="21" cy="-7" r="2.6"/>
            </g>
            <path d="M-12 3 L-11 -2 M-5 2 L0 -6" stroke="#fff9c4" stroke-width="1.7" stroke-linecap="round"/>
          </g>
        </g>`
      : '';

    const sparkles = `<g class="pc-sparkles" aria-hidden="true">
      <g transform="translate(${kind === 'wand' ? 24 : 26} 26) scale(.95)"><g class="pc-sp sp-1"><path d="${SPARKLE_PATH}" fill="#ffbf00"/></g></g>
      <g transform="translate(${kind === 'calibrate' ? 136 : 134} 28) scale(.78)"><g class="pc-sp sp-2"><path d="${SPARKLE_PATH}" fill="${kind === 'calibrate' ? '#38bdf8' : '#ffbf00'}"/></g></g>
      ${kind === 'celebrate' || kind === 'wand' ? `<g transform="translate(132 72) scale(.62)"><g class="pc-sp sp-3"><path d="${SPARKLE_PATH}" fill="#00ba7c"/></g></g>` : ''}
    </g>`;

    let leftProp = `<g class="pc-arm-l" transform="translate(36 82)">${paw}</g>`;
    let rightProp = `<g class="pc-arm-r" transform="translate(124 82)">${paw}</g>`;

    if (kind === 'celebrate') {
      leftProp = `<g transform="translate(26 62)">
        <g class="pc-popper">
          <g transform="rotate(-24)">
            <path d="M-2 10 L-12 -14 L12 -8 Z" fill="url(#${uid}-popper)" stroke="#c2410c" stroke-width="1.2" stroke-linejoin="round"/>
            <path d="M-9 -7 L5 -3 M-6 0 L2 2" stroke="#fff7ed" stroke-width="1.8" stroke-linecap="round"/>
            <ellipse cx="-1" cy="-11" rx="11.5" ry="3.2" transform="rotate(14 -1 -11)" fill="#7c2d12"/>
            <path d="M-7 -18 L-12 -26 M0 -19 L1 -28 M6 -16 L13 -22" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/>
          </g>
          <g transform="translate(14 14)">${paw}</g>
        </g>
      </g>`;
      rightProp = `<g transform="translate(125 68)">
        <g class="pc-coin">
          <g transform="translate(0 11)">${paw}</g>
          <g transform="translate(9 -4)">
            <circle r="13.5" fill="url(#${uid}-coin)" stroke="#d97706" stroke-width="1.4"/>
            <circle r="10.4" fill="none" stroke="#fef9c3" stroke-width="1.5"/>
            <text x="0" y="4.8" text-anchor="middle" font-size="14" font-weight="800" fill="#92400e" font-family="${SVG_FONT}">$</text>
          </g>
        </g>
      </g>`;
    } else if (kind === 'calibrate') {
      rightProp = `<g class="pc-gear-wrap" transform="translate(124 68)">
        <g transform="translate(-1 12)">${paw}</g>
        <g transform="translate(11 -3)">
          <g class="pc-gear">
            <circle r="13.5" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
            <path d="M0-16.5v3.5M0 13v3.5M-16.5 0h3.5M13 0h3.5M-11.7-11.7l2.5 2.5M9.2 9.2l2.5 2.5M11.7-11.7l-2.5 2.5M-9.2 9.2l-2.5 2.5" stroke="#1d9bf0" stroke-width="3.2" stroke-linecap="round"/>
            <circle r="6" fill="url(#${uid}-gold)" stroke="#d97706" stroke-width="1.1"/>
            <circle r="2.2" fill="#fff7ed"/>
          </g>
        </g>
      </g>`;
    } else if (kind === 'wand') {
      leftProp = `<g class="pc-wand" transform="translate(34 74)">
        <line x1="6" y1="6" x2="-13" y2="-36" stroke="#b45309" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="5" y1="3" x2="-12" y2="-35" stroke="#fcd34d" stroke-width="2.2" stroke-linecap="round"/>
        <g transform="translate(-14 -38) scale(1.22)"><path d="${STAR_PATH}" fill="url(#${uid}-gold)" stroke="#e68b00" stroke-width="1.1" stroke-linejoin="round"/></g>
        <path d="M-28 -44 L-33 -46 M-24 -54 L-27 -59 M-12 -56 L-11 -61" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
        <g transform="translate(6 6)">${paw}</g>
      </g>`;
    } else if (kind === 'coin' || kind === 'checking') {
      leftProp = `<g transform="translate(35 68)">
        <g class="pc-coin">
          <g transform="translate(3 12)">${paw}</g>
          <g transform="translate(-10 -5)">
            <circle r="14" fill="url(#${uid}-coin)" stroke="#d97706" stroke-width="1.4"/>
            <circle r="10.8" fill="none" stroke="#fef9c3" stroke-width="1.5"/>
            <text x="0" y="5" text-anchor="middle" font-size="14.5" font-weight="800" fill="#92400e" font-family="${SVG_FONT}">$</text>
          </g>
        </g>
      </g>`;
    }

    const mouth = isHappy
      ? '<path d="M68 78 Q80 82 92 78 C90 91 70 91 68 78 Z" fill="#3b1636"/><path d="M72 84 Q80 80 88 84 Q80 89 72 84 Z" fill="#ff6b8b"/>'
      : '<path d="M71 80 Q80 87 89 80" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round"/>';

    const attrs = o.standalone
      ? 'xmlns="http://www.w3.org/2000/svg" width="320" height="252" '
      : '';
    const burst = showBurst
      ? `<g class="pc-confetti" aria-hidden="true">
          <circle class="pc-cf cf-1" cx="20" cy="44" r="4" fill="#1d9bf0"/>
          <rect class="pc-cf cf-2" x="14" y="76" width="10" height="5" rx="2.5" fill="#fbbf24"/>
          <circle class="pc-cf cf-3" cx="140" cy="40" r="4" fill="#00ba7c"/>
          <rect class="pc-cf cf-4" x="136" y="78" width="10" height="5" rx="2.5" fill="#1d9bf0"/>
          <circle class="pc-cf cf-5" cx="46" cy="17" r="3.4" fill="#fbbf24"/>
          <circle class="pc-cf cf-6" cx="114" cy="17" r="3.4" fill="#fb7185"/>
        </g>`
      : '';

    return `<svg ${attrs}class="pc-spirit pc-spirit-${kind}" viewBox="0 0 160 126" aria-hidden="true">
      <defs>
        <radialGradient id="${uid}-sky" cx="44%" cy="18%" r="92%">
          <stop offset="0%" stop-color="#9be8ff"/>
          <stop offset="44%" stop-color="#27b9ff"/>
          <stop offset="82%" stop-color="#1d9bf0"/>
          <stop offset="100%" stop-color="#0669c8"/>
        </radialGradient>
        <radialGradient id="${uid}-paw" cx="48%" cy="22%" r="86%">
          <stop offset="0%" stop-color="#a3eaff"/>
          <stop offset="65%" stop-color="#2eb6ff"/>
          <stop offset="100%" stop-color="#0b7de0"/>
        </radialGradient>
        <linearGradient id="${uid}-gold" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stop-color="#fff9b0"/>
          <stop offset="38%" stop-color="#ffbf00"/>
          <stop offset="82%" stop-color="#ff9600"/>
          <stop offset="100%" stop-color="#ffd44e"/>
        </linearGradient>
        <linearGradient id="${uid}-coin" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#fff69e"/>
          <stop offset="68%" stop-color="#ffbf00"/>
          <stop offset="100%" stop-color="#e87f00"/>
        </linearGradient>
        <linearGradient id="${uid}-popper" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="55%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#ea580c"/>
        </linearGradient>
        <clipPath id="${uid}-clip">
          <path transform="translate(8 14) scale(1.5)" d="${CLOUD_OUTLINE}"/>
        </clipPath>
      </defs>
      ${burst}
      ${sparkles}
      <g class="pc-bob">
        <ellipse class="pc-shadow" cx="80" cy="115" rx="34" ry="5.5" fill="rgba(13, 122, 224, 0.16)"/>
        <g class="pc-head">
          <path transform="translate(8 14) scale(1.5)" d="${CLOUD_OUTLINE}" fill="url(#${uid}-sky)"/>
          <g clip-path="url(#${uid}-clip)">
            <ellipse cx="72" cy="40" rx="22" ry="7" fill="#ffffff" opacity="0.26"/>
            <ellipse cx="80" cy="112" rx="54" ry="18" fill="#034ea2" opacity="0.18"/>
          </g>
          <ellipse cx="59" cy="74" rx="5.5" ry="3.2" fill="#ff94b6" opacity="0.58"/>
          <ellipse cx="101" cy="74" rx="5.5" ry="3.2" fill="#ff94b6" opacity="0.58"/>
          <g class="pc-eyes">
            <rect x="65.5" y="55" width="8.5" height="15.5" rx="4.25" fill="#ffffff"/>
            <rect x="86" y="55" width="8.5" height="15.5" rx="4.25" fill="#ffffff"/>
          </g>
          ${mouth}
          ${crown}
        </g>
        ${leftProp}
        ${rightProp}
      </g>
    </svg>`;
  }

  function renderSpirit(mode, opts) {
    const o = opts || {};
    return spiritSvgMarkup(mode, { standalone: false, idPrefix: o.idPrefix || 'pc' });
  }

  const CSS = `
@keyframes pc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes pc-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes pc-blink { 0%,42%,46%,100% { transform: scaleY(1); } 44% { transform: scaleY(.08); } }
@keyframes pc-crown { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-4px) rotate(5deg); } }
@keyframes pc-popper { 0%,100% { transform: rotate(0deg); } 30% { transform: translate(-3px, -3px) rotate(-10deg); } 60% { transform: translate(1px, -1px) rotate(5deg); } }
@keyframes pc-coin { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px) rotate(-5deg); } }
@keyframes pc-gear { to { transform: rotate(360deg); } }
@keyframes pc-spark { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.78); } }
@keyframes pc-cf-1 { 0% { opacity: 0; transform: translate(26px, 20px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(-8px, -14px) scale(1); } }
@keyframes pc-cf-2 { 0% { opacity: 0; transform: translate(26px, 6px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(-12px, 12px) rotate(-32deg) scale(1); } }
@keyframes pc-cf-3 { 0% { opacity: 0; transform: translate(-24px, 24px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(10px, -12px) scale(1); } }
@keyframes pc-cf-4 { 0% { opacity: 0; transform: translate(-24px, 4px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(12px, 12px) rotate(28deg) scale(1); } }
:host { font-family: ${FONT}; overflow-wrap:anywhere; } /* 第十六轮 A 文本 */
/* 第三十三轮 B：滚动期暂停精灵/趋势无限动画（settings --xam-scroll-anim 穿透 shadow；.pc-bd 自身入场 fade 不暂停，防冻在透明） */
.pc-bd *, .pc-bd *::before, .pc-bd *::after { animation-play-state: var(--xam-scroll-anim, running); }
.pc-bd {
  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; padding: 18px;
  background: rgba(15, 20, 25, .36); -webkit-backdrop-filter: var(--xam-scroll-backdrop-off, blur(4px)); backdrop-filter: var(--xam-scroll-backdrop-off, blur(4px)); /* 第三十三轮 B：滚动期停毛玻璃（settings 通用变量，静止态原值） */
  animation: pc-fade .2s ease-out; font-family: ${FONT};
}
.pc-bd.dark { background: rgba(0, 0, 0, .6); }
.pc-modal {
  position: relative; width: min(440px, 100%); max-height: calc(100vh - 36px); overflow-y: auto;
  box-sizing: border-box; padding: 20px 22px 18px; border-radius: 24px;
  background: radial-gradient(110% 54% at 50% 0%, #eaf6ff 0%, #ffffff 58%);
  color: #0f1419; text-align: center;
  box-shadow: var(--xam-scroll-shadow, 0 24px 64px rgba(15, 20, 25, .24), 0 0 0 1px rgba(15, 20, 25, .06)); /* 第三十三轮 B：滚动期降大阴影 */
  transition: opacity .34s cubic-bezier(.22, 1, .36, 1), transform .42s cubic-bezier(.18, 1.14, .32, 1);
  z-index: 1;
}
.pc-bd.dark .pc-modal {
  background: radial-gradient(110% 54% at 50% 0%, #152638 0%, #16181c 58%);
  color: #e7e9ea; box-shadow: var(--xam-scroll-shadow, 0 24px 64px rgba(0, 0, 0, .56), 0 0 0 1px #2f3336);
}
.pc-close {
  position: absolute; top: 14px; right: 14px; width: 32px; height: 32px; border-radius: 50%; border: 0;
  background: transparent; color: #536471; font-size: 16px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; transition: background .15s, color .15s;
}
.pc-close:hover { background: rgba(15,20,25,.07); color: #0f1419; }
.pc-bd.dark .pc-close { color: #8b98a5; }
.pc-bd.dark .pc-close:hover { background: rgba(255,255,255,.1); color: #e7e9ea; }
.pc-spirit { width: 132px; height: 102px; overflow: visible; display: block; filter: drop-shadow(0 6px 12px rgba(13, 122, 224, .18)); }
.pc-spirit .pc-eyes,
.pc-spirit .pc-gear,
.pc-spirit .pc-sp,
.pc-spirit .pc-crown,
.pc-spirit .pc-popper,
.pc-spirit .pc-coin,
.pc-spirit .pc-cf { transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: no-preference) {
  .pc-bob { animation: pc-bob 2.8s ease-in-out infinite; }
  .pc-eyes { animation: pc-blink 4.2s infinite; }
  .pc-crown { animation: pc-crown 2.8s ease-in-out infinite; }
  .pc-popper { animation: pc-popper 2.2s ease-in-out infinite; }
  .pc-coin { animation: pc-coin 2.6s ease-in-out infinite; }
  .pc-gear { animation: pc-gear 5.5s linear infinite; }
  .pc-sp { animation: pc-spark 2.1s ease-in-out infinite; }
  .pc-sp.sp-2 { animation-delay: .6s; }
  .pc-sp.sp-3 { animation-delay: 1.1s; }
  .pc-cf.cf-1 { animation: pc-cf-1 2.2s ease-out infinite; }
  .pc-cf.cf-2 { animation: pc-cf-2 2.4s .2s ease-out infinite; }
  .pc-cf.cf-3 { animation: pc-cf-3 2.3s .1s ease-out infinite; }
  .pc-cf.cf-4 { animation: pc-cf-4 2.5s .35s ease-out infinite; }
}
.pc-bd.dark .pc-date-pill { background: rgba(29,155,240,.18); color: #60c2ff; }
.pc-bd.dark .pc-var-above { background: rgba(0,186,124,.18); color: #34d399; }
.pc-bd.dark .pc-var-below { background: rgba(244,63,94,.16); color: #fb7185; }
.pc-bd.dark .pc-var-match { background: rgba(29,155,240,.2); color: #60c2ff; }
.pc-bd.dark .pc-comp { background: #202327; border-color: #2f3336; }
.pc-bd.dark .pc-comp-k { color: #8b98a5; }
.pc-bd.dark .pc-bar-track { background: #2f3336; }
.pc-bd.dark .pc-comp-foot { color: #8b98a5; }
.pc-bd.dark .pc-comp-foot.is-calibrated .pc-ck { color: #34d399; }
.pc-bd.dark .pc-trend { background: #202327; border-color: #2f3336; }
.pc-bd.dark .pc-trend-tt { color: #8b98a5; }
.pc-bd.dark .pc-trend-badge.up { background: rgba(0,186,124,.18); color: #34d399; }
.pc-bd.dark .pc-trend-badge.down { background: rgba(29,155,240,.2); color: #60c2ff; }
.pc-bd.dark .pc-trend-badge.flat { background: rgba(255,255,255,.1); color: #8b98a5; }
.pc-bd.dark .pc-trend-base { stroke: #2f3336; }
.pc-bd.dark .pc-trend-val { fill: #9ba6b2; }
.pc-bd.dark .pc-trend-day.latest { fill: #e7e9ea; }
@media (prefers-reduced-motion: no-preference) {
  .pc-trend.is-active .pc-wave-drift { animation: pc-wave-drift 3.4s linear infinite; }
  .pc-trend.is-active .pc-ripple-1 { animation: pc-ripple-out 2.1s ease-out infinite; }
  .pc-trend.is-active .pc-ripple-2 { animation: pc-ripple-out 2.1s .9s ease-out infinite; }
}
.pc-bd.dark .pc-btn.secondary { border-color: #536471; background: transparent; color: #e7e9ea; }
.pc-bd.dark .pc-btn.secondary:hover { background: rgba(255,255,255,.08); }
@media (prefers-reduced-motion: reduce) {
  .pc-bd, .pc-modal, .pc-bob, .pc-eyes, .pc-crown, .pc-popper, .pc-coin,
  .pc-gear, .pc-sp, .pc-cf { animation: none !important; }
}
`;

  let hostEl = null;
  let prevOverflow = null;
  let activeOnClose = null;

  function close(reason) {
    const cb = activeOnClose;
    activeOnClose = null;
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
    }
    if (prevOverflow) {
      document.documentElement.style.overflow = prevOverflow.html;
      if (document.body) document.body.style.overflow = prevOverflow.body;
      prevOverflow = null;
    }
    if (typeof window !== 'undefined') window.removeEventListener('keydown', onKey, true);
    if (typeof cb === 'function') cb(reason || { action: 'close' });
  }

  function onKey(ev) {
    if (ev.key === 'Escape' && ev.isTrusted !== false && !ev.defaultPrevented && !isImeKey(ev)) { // 合成 Esc 不关收益历史（商店版 main.js:9400-9404 全局 Esc 守卫同口径）
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
      close({ action: 'escape' });
    }
  }


  function mount(markup, styles, opts) {
    if (typeof document === 'undefined') return null;
    close({ action: 'replaced' });
    const o = opts || {};
    activeOnClose = typeof o.onClose === 'function' ? o.onClose : null;
    hostEl = document.createElement('div');
    hostEl.id = 'xam-payout-history';
    hostEl.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483590;';
    const sh = hostEl.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}${styles || ''}</style>${markup}`;
    (document.documentElement || document.body).appendChild(hostEl);
    prevOverflow = {
      html: document.documentElement.style.overflow,
      body: document.body ? document.body.style.overflow : '',
    };
    document.documentElement.style.overflow = 'hidden';
    if (document.body) document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey, true);
    return sh;
  }

  // 0.1.36 openHistory/HISTORY_CSS 照搬（自定义期段、去偏差图、空态精灵、
  // 焦点陷阱、点背景关闭）；metricChange 为本地同口径（view.js 照搬值）。
  // 发薪庆祝弹窗删除后（2026-12-22）收益历史独立保留于本文件，反馈页脚已随
  // payout-feedback 一并删除。
  const CHANGE_ARROW = 'M3 13Q9.2 12 10 3.4M4.3 6.5Q8.9 2.5 10 3Q11.2 3.4 13.4 8.2';
  function metricChange(changePct) {
    if (!Number.isFinite(changePct)) return null;
    if (changePct === 0) return { direction: '', amount: '0%', color: '#536471' };
    const pct = changePct * 100;
    return { direction: pct > 0 ? 'up' : 'down', color: pct > 0 ? '#22795e' : '#b44b53', path: CHANGE_ARROW };
  }
  const HISTORY_CSS = `
.pc-history-backdrop { backdrop-filter:none; -webkit-backdrop-filter:none; }
.pc-history {
  --history-muted:#536471; --history-line:#e1e8ed; --history-soft:#f5f8fa;
  --history-accent:#096aa8; --history-selected:#e4f3ff; --history-bg:#fff;
  display:flex; flex-direction:column; width:min(640px,100%); max-height:100%;
  padding:0; border-radius:16px; background:var(--history-bg); text-align:left;
}
.pc-bd.dark .pc-history {
  --history-muted:#9ba6b2; --history-line:#2f3336; --history-soft:#20252a;
  --history-accent:#69c5ff; --history-selected:#15354c; --history-bg:#16181c;
  background:var(--history-bg); color-scheme:dark;
}
.pc-history.is-empty { width:min(420px,100%); }
.pc-history-header { flex:none; padding:16px 56px 16px 20px; border-bottom:1px solid var(--history-line); }
.pc-history-header h2 { margin:0; font-size:18px; line-height:24px; }
.pc-history .pc-close { top:12px; right:12px; }
.pc-history-empty { display:grid; justify-items:center; text-align:center; gap:8px; padding:24px 16px 28px; font-size:15px; }
.pc-history-empty .pc-spirit { width:88px; height:68px; }
.pc-history-content { display:flex; flex-direction:column; min-height:0; padding:12px 20px 16px; }
.pc-history-controls { display:flex; flex-wrap:wrap; gap:4px; padding:3px; border-radius:10px; background:var(--history-soft); }
.pc-history-controls button {
  flex:1 0 auto; min-height:32px; padding:4px 8px; border:0; border-radius:8px;
  background:none; color:var(--history-muted); font:600 13px/1.35 ${FONT}; cursor:pointer;
}
.pc-history-controls button:hover { color:var(--history-accent); }
.pc-history-controls button[aria-pressed=true] { background:var(--history-selected); color:var(--history-accent); }
.pc-history-range { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:12px 0 0; }
.pc-history-range[hidden] { display:none; }
.pc-history-range label { display:grid; gap:4px; font-size:12px; color:var(--history-muted); }
.pc-history-select { position:relative; display:block; min-width:0; }
.pc-history-range select {
  appearance:none; box-sizing:border-box; width:100%; min-width:0; min-height:34px;
  padding:4px 36px 4px 12px; border:1px solid var(--history-line);
  border-radius:8px; background:var(--history-bg); color:inherit; font:inherit;
}
.pc-history-select svg { position:absolute; top:50%; right:14px; width:12px; height:12px; transform:translateY(-50%); pointer-events:none; }
.pc-history-range select:focus-visible { outline:2px solid var(--history-accent); outline-offset:2px; }
.pc-history-table { min-height:3rem; overflow:auto; overscroll-behavior:contain; margin-top:8px; border-bottom:1px solid var(--history-line); }
.pc-history table { width:100%; border-collapse:separate; border-spacing:0; font-size:13px; font-variant-numeric:tabular-nums; }
.pc-history td,.pc-history th { border-bottom:1px solid var(--history-line); padding:8px 4px; text-align:right; }
.pc-history tbody tr:last-child td { border-bottom:0; }
.pc-history td:first-child,.pc-history th:first-child { text-align:left; }
.pc-history th { position:sticky; top:0; z-index:1; background:var(--history-bg); color:var(--history-muted); font-weight:600; }
.pc-history td { white-space:nowrap; }
.pc-history td[colspan] { white-space:normal; }
.pc-history-actual { color:var(--history-accent); }
.pc-history-difference { display:inline-flex; align-items:center; gap:4px; color:var(--change-color,var(--history-muted)); font-weight:600; }
.pc-history-difference svg { width:12px; height:12px; flex:none; }
.pc-history-difference.down svg { transform:scaleY(-1); }
.pc-bd.dark .pc-history-difference.up { color:#64c4a2; }
.pc-bd.dark .pc-history-difference.down { color:#f48e95; }
.pc-history p { margin:10px 0 0; color:var(--history-muted); font-size:12px; }
@media (forced-colors:active) {
  .pc-history-range select { appearance:auto; padding-right:12px; }
  .pc-history-select svg { display:none; }
}
@media (max-height:360px) {
  .pc-history-content { flex:none; }
  .pc-history-table { max-height:40vh; }
}
`;

  function openHistory(recordsIn, opts = {}) {
    if (typeof document === 'undefined') return;
    const records = (Array.isArray(recordsIn) ? recordsIn : [])
      .filter(r => r && typeof r === 'object' && typeof r.date === 'string');
    const t = (zh, en, ja) => opts.lang === 'en' ? en : opts.lang === 'ja' ? (ja || en) : zh;
    const title = t('预测偏差', 'Forecast accuracy', '予測偏差');
    const shut = t('关闭', 'Close', '閉じる');
    const hasRecords = records.length > 0;
    const periods = [3, 6, 12];
    const dates = records.map(({ date }) => date).reverse();
    const options = dates.map(date => `<option value="${esc(date)}">${esc(date)}</option>`).join('');
    const selectPeriod = (key, label) => `<label for="pc-history-${key}">${label}<span class="pc-history-select">
      <select data-${key} id="pc-history-${key}">${options}</select>
      <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>
    </span></label>`;
    const body = hasRecords
      ? `<div class="pc-history-content">
        <div class="pc-history-controls" role="group" aria-label="${t('期数', 'Payout periods', '期数')}">
          ${periods.map(n => `<button type="button" data-count="${n}">${t(`近 ${n} 期`, `Last ${n}`, `直近${n}期`)}</button>`).join('')}
          <button type="button" data-count="custom">${t('自定义', 'Custom', 'カスタム')}</button>
        </div>
        <div class="pc-history-range" hidden>
          ${selectPeriod('start', t('起始期', 'Start period', '開始期'))}
          ${selectPeriod('end', t('结束期', 'End period', '終了期'))}
        </div>
        <div class="pc-history-table" tabindex="0" role="region" aria-label="${t('发放对照', 'Payout comparison', '支払い比較')}">
          <table><thead><tr>${[t('发放日', 'Date', '支払日'), t('发放前预估', 'Forecast', '支払前予想'), t('实际到账', 'Actual', '実際の入金'), t('偏差', 'Error', '偏差')].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody></tbody></table>
        </div>
        <p>${t('仅统计有发放前预估的期次', 'Only periods with a pre-payout forecast are included.', '支払前予想のある期のみ集計')}</p>
      </div>`
      : `<div class="pc-history-empty">${renderSpirit('checking')}<strong>${t('暂无可对照的发放记录', 'No comparable payouts yet.', '比較できる支払い記録はまだありません')}</strong></div>`;
    const sh = mount(`<div class="pc-bd pc-history-backdrop${opts.dark ? ' dark' : ''}">
      <section class="pc-modal pc-history${hasRecords ? '' : ' is-empty'}" role="dialog" aria-modal="true" aria-labelledby="pc-history-title">
        <header class="pc-history-header"><h2 id="pc-history-title">${title}</h2><button type="button" class="pc-close" aria-label="${shut}">✕</button></header>
        ${body}
      </section></div>`, HISTORY_CSS, opts);
    const closeButton = sh.querySelector('.pc-close');
    closeButton.addEventListener('click', () => close());
    const backdrop = sh.querySelector('.pc-history-backdrop');
    backdrop.addEventListener('click', ev => {
      if (ev.isTrusted === false) return; // 合成 click 不关弹窗（同 open 守卫）
      if (ev.target === backdrop) close({ action: 'dismiss' });
    });
    sh.addEventListener('keydown', ev => {
      if (ev.key !== 'Tab' || ev.defaultPrevented) return;
      const controls = [...sh.querySelectorAll('button:not(:disabled), select, summary, input, textarea, [tabindex="0"]')]
        .filter(control => control.getClientRects().length > 0);
      const boundary = ev.shiftKey ? controls[0] : controls.at(-1);
      if (sh.activeElement !== boundary) return;
      ev.preventDefault();
      (ev.shiftKey ? controls.at(-1) : controls[0]).focus();
    });
    closeButton.focus();
    if (!hasRecords) return;

    const controls = sh.querySelector('.pc-history-controls');
    const range = sh.querySelector('.pc-history-range');
    const start = sh.querySelector('[data-start]');
    const end = sh.querySelector('[data-end]');
    const table = sh.querySelector('.pc-history-table');
    const rowsEl = sh.querySelector('tbody');
    let period = '3';
    const setRange = count => {
      start.value = records[Math.min(count, records.length) - 1].date;
      end.value = records[0].date;
    };
    const paint = () => {
      const custom = period === 'custom';
      range.hidden = !custom;
      controls.querySelectorAll('[data-count]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.count === period));
      });
      const rows = custom
        ? records.filter(({ date }) => date >= start.value && date <= end.value)
        : records.slice(0, Number(period));
      rowsEl.innerHTML = rows.map(row => {
        const direction = row.delta > 0 ? t('偏低', 'Low', '低め') : row.delta < 0 ? t('偏高', 'High', '高め') : t('吻合', 'Match', '一致');
        const error = row.delta ? `${direction} ${fmtMoney(Math.abs(row.delta))}` : direction;
        const percent = row.deltaPct == null ? '' : ` · ${(Math.abs(row.deltaPct) * 100).toFixed(1)}%`;
        const change = metricChange(Math.sign(row.delta));
        const arrow = change?.path ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${change.path}"/></svg>` : '';
        const color = change?.color ? ` style="--change-color:${change.color}"` : '';
        return `<tr><td>${esc(row.date)}</td><td>${fmtMoney(row.estimated)}</td><td><strong class="pc-history-actual">${fmtMoney(row.actual)}</strong></td><td><span class="pc-history-difference ${change?.direction || ''}"${color}>${arrow}${error}${percent}</span></td></tr>
`;
      }).join('');
      table.scrollTop = 0;
    };
    controls.addEventListener('click', ev => {
      const count = ev.target.closest('[data-count]')?.dataset.count;
      if (!count || count === period) return;
      period = count;
      if (count !== 'custom') setRange(Number(count));
      paint();
    });
    range.addEventListener('change', ev => {
      if (start.value > end.value) {
        if (ev.target === start) end.value = start.value;
        else start.value = end.value;
      }
      paint();
    });
    setRange(3);
    paint();
  }

  function isOpen() {
    return !!(hostEl && hostEl.isConnected);
  }

  const api = { openHistory, close, isOpen, spiritSvgMarkup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.payoutHistory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
