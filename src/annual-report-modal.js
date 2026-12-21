/* 对齐 XGuru 0.1.29 src/store/annual-report/modal.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告分享弹窗：
 * 1. 上方悬浮 Coverflow 海报轮播，支持左右滑动/拖拽/点击/方向键切换 9 套实时渲染海报（含 Pro 黑金），并支持「隐藏具体金额」隐私脱敏；
 * 2. 下方悬浮控制卡复用X助手原生平铺精灵卡片与对话气泡文案区，支持 5 种语气一键切换与自由编辑；
 * 3. 底部提供「保存到本地」「填入到 X」「填入图文到 X」；不自动代发，用户审核后手动发布。
 */
(function (root) {
  'use strict';

  const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif';
  const DATA = () => (root.XAM && root.XAM.annualReportData) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const COPY = () => (root.XAM && root.XAM.annualReportCopy) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const RENDER = () => (root.XAM && root.XAM.annualReportRender) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const SHARE = () => (root.XAM && root.XAM.share) || null;
  const V = () => (root.XAM && root.XAM.view) || null;

  const esc = (s) => String(s == null ? '' : s).replace(/[\u202A-\u202E\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const THUMB_BG = {
    'futu-jackpot': 'linear-gradient(160deg, #ff3b6b, #be123c)',
    'futu-sprint': 'linear-gradient(160deg, #fb923c, #c2410c)',
    'futu-growth': 'linear-gradient(160deg, #38bdf8, #1d4ed8)',
    'futu-coffee': 'linear-gradient(160deg, #475569, #1e293b)',
    'revenue-report': 'linear-gradient(160deg, #e0f2fe, #bae6fd)',
    'mbti-persona': 'linear-gradient(160deg, #1e3a8a, #0f172a)',
    'bento-365': 'linear-gradient(160deg, #f8fafc, #e2e8f0)',
    'receipt-story': 'linear-gradient(160deg, #38bdf8, #f8fafc)',
    'black-gold': 'linear-gradient(155deg, #1b1507, #090b10)',
  };

  function getStoreAssetUrl(relPath, opts) {
    if (!relPath) return '';
    if (opts && opts.assetBase) {
      return `${String(opts.assetBase).replace(/\/+$/, '')}/${relPath.replace(/^\/+/, '')}`;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL(relPath);
      }
    } catch (_) {}
    return '';
  }

  function getMoodIconUrl(iconId, opts) {
    return iconId ? getStoreAssetUrl(`icons/mood-${iconId}.png`, opts) : '';
  }

  const DIRECTOR_SPIRIT_DEFS = `<svg style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none" aria-hidden="true">
    <defs>
      <filter id="dir-glow" x="-45%" y="-45%" width="190%" height="190%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="2.6" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <radialGradient id="dir-cloud" cx="36%" cy="22%" r="78%">
        <stop offset="0%" stop-color="#9ee8ff"/>
        <stop offset="42%" stop-color="#2ea7f8"/>
        <stop offset="82%" stop-color="#0b7ad8"/>
        <stop offset="100%" stop-color="#044c9c"/>
      </radialGradient>
      <radialGradient id="dir-cloud-rim" cx="28%" cy="18%" r="65%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity=".46"/>
        <stop offset="55%" stop-color="#bae6fd" stop-opacity=".16"/>
        <stop offset="100%" stop-color="#bae6fd" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="dir-blush" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ff6b9d" stop-opacity=".72"/>
        <stop offset="55%" stop-color="#ff8ab3" stop-opacity=".28"/>
        <stop offset="100%" stop-color="#ff8ab3" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="dir-gold" x1="0" y1="0" x2=".9" y2="1">
        <stop offset="0%" stop-color="#fff8cc"/>
        <stop offset="35%" stop-color="#ffd54f"/>
        <stop offset="76%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="dir-gold-shade" x1=".1" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="60%" stop-color="#b45309"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
      <linearGradient id="dir-beret" x1=".2" y1="0" x2=".85" y2="1">
        <stop offset="0%" stop-color="#4b5a70"/>
        <stop offset="48%" stop-color="#1e293b"/>
        <stop offset="100%" stop-color="#090e1a"/>
      </linearGradient>
      <linearGradient id="dir-lens" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity=".26"/>
        <stop offset="52%" stop-color="#7dd3fc" stop-opacity=".10"/>
        <stop offset="100%" stop-color="#0284c7" stop-opacity=".22"/>
      </linearGradient>
      <linearGradient id="dir-red" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fb7185"/>
        <stop offset="50%" stop-color="#e11d48"/>
        <stop offset="100%" stop-color="#9f1239"/>
      </linearGradient>
      <linearGradient id="dir-red-deep" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#be123c"/>
        <stop offset="100%" stop-color="#7f1030"/>
      </linearGradient>
      <linearGradient id="dir-slate" x1="0" y1="0" x2=".9" y2="1">
        <stop offset="0%" stop-color="#283548"/>
        <stop offset="58%" stop-color="#141c29"/>
        <stop offset="100%" stop-color="#090d16"/>
      </linearGradient>
      <linearGradient id="dir-trail-g" x1=".4" y1="0" x2=".5" y2="1">
        <stop offset="0%" stop-color="#fff9d6" stop-opacity=".95"/>
        <stop offset="48%" stop-color="#fbbf24" stop-opacity=".75"/>
        <stop offset="100%" stop-color="#f59e0b" stop-opacity=".06"/>
      </linearGradient>
      <linearGradient id="dir-trail-b" x1=".4" y1="0" x2=".5" y2="1">
        <stop offset="0%" stop-color="#e0f2fe" stop-opacity=".92"/>
        <stop offset="52%" stop-color="#38bdf8" stop-opacity=".68"/>
        <stop offset="100%" stop-color="#1d9bf0" stop-opacity=".05"/>
      </linearGradient>
      <clipPath id="dir-clap-bar-clip">
        <rect x="122" y="96.5" width="40" height="7.5" rx="2.4"/>
      </clipPath>
    </defs>
  </svg>`;

  const DIRECTOR_SPIRIT_SVG = `<svg class="dir-svg" viewBox="0 0 186 164" aria-hidden="true">
    <ellipse class="dir-shadow" cx="93" cy="152" rx="34" ry="5" fill="rgba(14,116,204,.28)"/>
    <g class="dir-magic">
      <g filter="url(#dir-glow)" fill="none" stroke-linecap="round">
        <path class="dir-trail-g" d="M31 32C11 47 12 71 34 83C52 92 17 110 30 135" stroke="url(#dir-trail-g)" stroke-width="2.5"/>
        <path class="dir-trail-b" d="M34 37C18 54 20 74 39 85C54 94 25 113 36 130" stroke="url(#dir-trail-b)" stroke-width="1.9"/>
        <path class="dir-trail-b" d="M144 74C165 66 174 52 170 36" stroke="url(#dir-trail-b)" stroke-width="1.8"/>
      </g>
      <circle class="dir-sp dir-sp-1" cx="15" cy="48" r="1.9" fill="#fff3b0" filter="url(#dir-glow)"/>
      <circle class="dir-sp dir-sp-2" cx="46" cy="54" r="1.5" fill="#7dd3fc" filter="url(#dir-glow)"/>
      <circle class="dir-sp dir-sp-3" cx="22" cy="116" r="1.7" fill="#fde047" filter="url(#dir-glow)"/>
      <path class="dir-sp dir-sp-1" fill="#fde047" d="M16 17L17.8 22L22.8 23.8L17.8 25.6L16 30.6L14.2 25.6L9.2 23.8L14.2 22Z"/>
      <path class="dir-sp dir-sp-2" fill="#7dd3fc" d="M51 24L52.4 27.6L56 29L52.4 30.4L51 34L49.6 30.4L46 29L49.6 27.6Z"/>
      <path class="dir-sp dir-sp-3" fill="#f5b9ea" d="M19 135L20.4 138.6L24 140L20.4 141.4L19 145L17.6 141.4L14 140L17.6 138.6Z"/>
      <path class="dir-sp dir-sp-4" fill="#fde047" d="M150 32L151.6 36.2L155.8 37.8L151.6 39.4L150 43.6L148.4 39.4L144.2 37.8L148.4 36.2Z"/>
      <path class="dir-sp dir-sp-5" fill="#7dd3fc" d="M171 78L172.3 81.3L175.6 82.6L172.3 83.9L171 87.2L169.7 83.9L166.4 82.6L169.7 81.3Z"/>
    </g>
    <g class="dir-body">
      <g transform="translate(23.4 26) scale(1.45)">
        <path class="dir-cloud" fill="url(#dir-cloud)" stroke="rgba(186,230,253,.42)" stroke-width=".9" d="M48 16c5.4 0 10.1 3.1 12.1 7.6 5-.6 10 1.8 12.6 6.4 2.5 4.4 2 9.8-.9 13.7 3.8 3.3 5 8.9 2.4 13.6-2.6 4.7-8 7-13.2 5.9-2.5 4.6-7.4 7.4-13 7.4-5.6 0-10.5-2.8-13-7.3-5.2 1.1-10.6-1.2-13.1-6-2.5-4.7-1.5-10.1 2.4-13.5-3-3.9-3.4-9.3-1-13.7 2.6-4.6 7.6-7 12.6-6.4C37.9 19.1 42.6 16 48 16Z"/>
        <path fill="url(#dir-cloud-rim)" d="M36 21c4.5-3.6 11-4.5 16.5-2.4 4.2 1.6 7.2 4.8 8.6 8.6-4.2-2.9-9.8-4.1-15.6-3.1-4.3.7-8.2 2.4-11 4.6-.5-2.7 0-5.7 1.5-7.7Z"/>
        <path fill="#034994" fill-opacity=".34" d="M72.6 46c2.9 3.6 3.2 8.7.6 12.7-2.6 4-7.4 5.9-12.2 4.9-2.5 4.3-7.2 7-13 7-5.6 0-10.5-2.7-13-7-4.1.9-8.3-.7-10.9-3.9 4.2 2.4 9.3 3.3 14.8 2.6 13.4-1.7 24.4-11 26.8-22.9 1 2 1.7 4.3 1.9 6.6Z"/>
      </g>
      <ellipse cx="87" cy="56" rx="23" ry="4.5" transform="rotate(-11 87 56)" fill="#033b7a" fill-opacity=".40"/>
      <ellipse cx="93" cy="119.5" rx="14" ry="3.5" fill="#033b7a" fill-opacity=".32"/>
      <g class="dir-beret">
        <g transform="translate(5 7.5) rotate(-11 82 48)">
          <path d="M80.5 31c0-2.5 3-2.5 3 0" fill="none" stroke="url(#dir-gold-shade)" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="82" cy="27" r="4.2" fill="url(#dir-gold)" stroke="#92400e" stroke-width=".8"/>
          <circle cx="80.8" cy="25.6" r="1.3" fill="#fffbeb" fill-opacity=".85"/>
          <path d="M51 48c-1.5-13.5 13-21.5 31-21.5S114.5 34.5 113 48c-10 3.4-52 3.4-62 0Z" fill="url(#dir-beret)" stroke="#070b14" stroke-width="1.1"/>
          <path d="M58 37c7-6 20-8 32-5.5" fill="none" stroke="#94a3b8" stroke-opacity=".38" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M55 46.5c13 2.5 41 2.5 54 0" fill="none" stroke="#020617" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>
          <path d="M52.5 48c14 3.4 45 3.4 59 0" fill="none" stroke="url(#dir-gold)" stroke-width="3.6" stroke-linecap="round"/>
          <path d="M56 47.4c12 2.4 39 2.4 52 0" fill="none" stroke="#fffbeb" stroke-opacity=".52" stroke-width=".9" stroke-linecap="round"/>
          <g transform="translate(82 39.5)">
            <polygon points="0,-6.8 1.9,-1.9 0,0" fill="#fff8cc"/>
            <polygon points="0,-6.8 -1.9,-1.9 0,0" fill="url(#dir-gold)"/>
            <polygon points="6.8,0 1.9,1.9 0,0" fill="url(#dir-gold-shade)"/>
            <polygon points="6.8,0 1.9,-1.9 0,0" fill="url(#dir-gold)"/>
            <polygon points="0,6.8 -1.9,1.9 0,0" fill="url(#dir-gold-shade)"/>
            <polygon points="0,6.8 1.9,1.9 0,0" fill="#b45309"/>
            <polygon points="-6.8,0 -1.9,-1.9 0,0" fill="#fff8cc"/>
            <polygon points="-6.8,0 -1.9,1.9 0,0" fill="url(#dir-gold)"/>
          </g>
        </g>
      </g>
      <g class="dir-face">
        <circle cx="67.5" cy="94.5" r="8" fill="url(#dir-blush)"/>
        <circle cx="118.5" cy="94.5" r="8" fill="url(#dir-blush)"/>
        <g class="dir-eyes">
          <rect fill="#ffffff" x="79" y="75.5" width="7.6" height="13.6" rx="3.8"/>
          <circle cx="81.6" cy="79" r="1.5" fill="#bae6fd"/>
          <rect fill="#ffffff" x="99.4" y="75.5" width="7.6" height="13.6" rx="3.8"/>
          <circle cx="102" cy="79" r="1.5" fill="#bae6fd"/>
        </g>
        <g class="dir-glasses">
          <path d="M72.6 82.2h-4.5M113.4 82.2h4.5" stroke="url(#dir-gold)" stroke-width="2" stroke-linecap="round"/>
          <path d="M92.2 82.4Q93 79.8 93.8 82.4" fill="none" stroke="url(#dir-gold)" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="82.8" cy="82.2" r="10.2" fill="url(#dir-lens)" stroke="url(#dir-gold)" stroke-width="2.1"/>
          <circle cx="103.2" cy="82.2" r="10.2" fill="url(#dir-lens)" stroke="url(#dir-gold)" stroke-width="2.1"/>
          <path class="dir-lens-glint" d="M77 77.2l4.8 9.6M97.4 77.2l4.8 9.6" stroke="#ffffff" stroke-opacity=".46" stroke-width="1.6" stroke-linecap="round"/>
        </g>
        <path class="dir-mouth" d="M86 98.5c3.5 3.6 10.5 3.6 14 0" fill="none" stroke="#ffffff" stroke-width="3.1" stroke-linecap="round"/>
      </g>
      <g class="dir-bowtie">
        <path d="M91 113.5C85 107 79 105.5 76.5 108c-2 2-2 9 0 11 2.5 2.5 8.5 1 14.5-5.5Z" fill="url(#dir-red)" stroke="#fbbf24" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M95 113.5C101 107 107 105.5 109.5 108c2 2 2 9 0 11-2.5 2.5-8.5 1-14.5-5.5Z" fill="url(#dir-red)" stroke="#fbbf24" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M89.5 113.5l-9-2.8M89.5 114l-8.5 2.8M96.5 113.5l9-2.8M96.5 114l8.5 2.8" fill="none" stroke="url(#dir-red-deep)" stroke-width="1.15" stroke-linecap="round"/>
        <path d="M79 109c3-1.2 6.5-.2 9 1.8M107 109c-3-1.2-6.5-.2-9 1.8" fill="none" stroke="#fda4af" stroke-opacity=".55" stroke-width="1.1" stroke-linecap="round"/>
        <rect x="89.2" y="109.6" width="7.6" height="7.8" rx="2.6" fill="url(#dir-gold)" stroke="#92400e" stroke-width=".9"/>
        <line x1="91.2" y1="111.2" x2="94.8" y2="111.2" stroke="#fffbeb" stroke-opacity=".75" stroke-width="1" stroke-linecap="round"/>
      </g>
      <g class="dir-arm-wand">
        <path d="M58 91c-9-1.5-16-8.5-18-18.5" fill="none" stroke="#188fe8" stroke-width="10" stroke-linecap="round"/>
        <path d="M55 88c-6.5-1.5-11.5-6-13.5-13" fill="none" stroke="#8be0ff" stroke-opacity=".35" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="39.5" cy="71" r="5.5" fill="url(#dir-cloud)"/>
        <line x1="40" y1="72.5" x2="31" y2="31" stroke="url(#dir-gold)" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="39.3" y1="70.5" x2="31.5" y2="33" stroke="#fffbeb" stroke-opacity=".68" stroke-width="1" stroke-linecap="round"/>
        <g transform="translate(30.5 27.5)">
          <g class="dir-wand-star" filter="url(#dir-glow)">
            <polygon points="0,-11.5 3.3,-3.8 0,0" fill="#fff8cc"/>
            <polygon points="0,-11.5 -3.3,-3.8 0,0" fill="url(#dir-gold)"/>
            <polygon points="11,-3.6 4.8,1.8 0,0" fill="url(#dir-gold)"/>
            <polygon points="11,-3.6 3.3,-3.8 0,0" fill="#fff8cc"/>
            <polygon points="6.8,9.4 0,5.2 0,0" fill="url(#dir-gold-shade)"/>
            <polygon points="6.8,9.4 4.8,1.8 0,0" fill="#d97706"/>
            <polygon points="-6.8,9.4 -4.8,1.8 0,0" fill="url(#dir-gold-shade)"/>
            <polygon points="-6.8,9.4 0,5.2 0,0" fill="#92400e"/>
            <polygon points="-11,-3.6 -3.3,-3.8 0,0" fill="#fff8cc"/>
            <polygon points="-11,-3.6 -4.8,1.8 0,0" fill="url(#dir-gold)"/>
            <circle cx="0" cy="0" r="2.2" fill="#fffbeb" fill-opacity=".8"/>
          </g>
        </g>
      </g>
      <g class="dir-arm-clap">
        <path d="M127 97c6 6 7 15 2.5 23.5" fill="none" stroke="#0b7ad8" stroke-width="9.5" stroke-linecap="round"/>
        <g class="dir-clapper" transform="rotate(-4 142 114)">
          <rect x="122" y="104" width="40" height="28" rx="4.2" fill="url(#dir-slate)" stroke="url(#dir-gold)" stroke-width="1.3"/>
          <rect x="123.6" y="105.6" width="36.8" height="24.8" rx="2.8" fill="none" stroke="#ffffff" stroke-opacity=".08" stroke-width=".8"/>
          <path d="M142 110.5l1.9 4.5 4.5 1.9-4.5 1.9-1.9 4.5-1.9-4.5-4.5-1.9 4.5-1.9Z" fill="url(#dir-gold)"/>
          <line x1="129.5" y1="126.5" x2="154.5" y2="126.5" stroke="#fbbf24" stroke-opacity=".7" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="133" y1="129" x2="151" y2="129" stroke="#94a3b8" stroke-opacity=".42" stroke-width="1.1" stroke-linecap="round"/>
          <g class="dir-clapper-top">
            <rect x="122" y="96.5" width="40" height="7.5" rx="2.4" fill="#0f172a" stroke="url(#dir-gold)" stroke-width="1.15"/>
            <g clip-path="url(#dir-clap-bar-clip)">
              <path d="M127 95l5 10.5M136 95l5 10.5M145 95l5 10.5M154 95l5 10.5" stroke="url(#dir-gold)" stroke-width="3.6" stroke-linecap="butt"/>
            </g>
            <circle cx="125.8" cy="102.2" r="2.2" fill="url(#dir-gold)" stroke="#78350f" stroke-width=".6"/>
            <circle cx="125.8" cy="102.2" r=".8" fill="#fffbeb"/>
          </g>
        </g>
        <circle cx="125" cy="125.5" r="5.2" fill="url(#dir-cloud)" stroke="rgba(186,230,253,.35)" stroke-width=".7"/>
      </g>
    </g>
  </svg>`;

  const MODAL_CSS = `
:host { all: initial; }
.ar-bd {
  position: fixed; inset: 0; z-index: 2147483601;
  display: flex; align-items: flex-end; justify-content: center;
  padding: 18px 16px 14px; box-sizing: border-box;
  overflow-x: hidden; overflow-y: auto; scrollbar-width: none;
  background: rgba(15, 23, 42, .56);
  -webkit-backdrop-filter: blur(11px); backdrop-filter: blur(11px);
  font: 14px/1.45 ${FONT}; color: #0f1419;
  animation: ar-fade .18s ease;
}
.ar-bd::-webkit-scrollbar { display: none; }
.ar-bd.dk { background: rgba(6, 10, 15, .76); }
@keyframes ar-fade { from { opacity: 0; } }
@keyframes ar-pop { from { opacity: 0; transform: translateY(10px) scale(.985); } }
.ar-shell {
  width: min(1040px, 100%);
  height: calc(100vh - 32px);
  max-height: calc(100vh - 32px);
  display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 16px;
  pointer-events: none;
  animation: ar-pop .24s cubic-bezier(.22, 1, .36, 1);
}
.ar-x, .ar-empty-tip, .ar-carousel, .ar-deck { pointer-events: auto; }
.ar-x {
  position: fixed; top: 18px; right: 20px; z-index: 10;
  width: 38px; height: 38px; border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .24);
  background: rgba(15, 23, 42, .42); color: #fff;
  font-size: 16px; cursor: pointer; display: grid; place-items: center;
  backdrop-filter: blur(8px);
  transition: background .15s, transform .12s;
}
.ar-x:hover { background: rgba(255, 255, 255, .24); }
.ar-x:active { transform: scale(.95); }
.ar-empty-tip {
  width: min(580px, 100%); margin: 0;
  padding: 7px 12px; border-radius: 10px; font-size: 12px; box-sizing: border-box;
  background: rgba(245, 158, 11, .2); color: #fde68a; border: 1px solid rgba(245, 158, 11, .38);
}

/* 悬浮 Coverflow 海报轮播 */
.ar-carousel {
  position: relative;
  flex: 1 1 auto;
  min-height: 280px;
  max-height: min(65vh, 540px);
  width: 100%;
  display: flex; align-items: center; justify-content: center;
  perspective: 1200px;
  user-select: none;
  touch-action: pan-y;
}
.ar-slide {
  position: absolute;
  height: 100%;
  aspect-ratio: var(--sw, 1080) / var(--sh, 1350);
  max-width: min(78vw, 440px);
  padding: 0; border: 0; border-radius: 18px; overflow: hidden;
  background: var(--t-bg, #1e293b);
  cursor: pointer;
  transform-style: preserve-3d;
  will-change: transform, opacity;
  transition: transform .36s cubic-bezier(.22, 1, .36, 1), opacity .28s ease, filter .28s ease;
}
.ar-carousel.dragging .ar-slide { transition: none; }
.ar-slide[data-offset="0"] {
  transform: translateX(var(--drag-x, 0px)) translateZ(0) scale(1);
  opacity: 1; z-index: 5; cursor: grab;
  box-shadow: 0 24px 56px rgba(0, 0, 0, .52), 0 0 0 1.5px rgba(255, 255, 255, .26);
}
.ar-carousel.dragging .ar-slide[data-offset="0"] { cursor: grabbing; }
.ar-slide[data-offset="-1"] {
  transform: translateX(calc(-76% + var(--drag-x, 0px) * .5)) scale(.82) rotateY(9deg);
  opacity: .72; z-index: 3; filter: brightness(.86);
  box-shadow: 0 14px 32px rgba(0, 0, 0, .38);
}
.ar-slide[data-offset="1"] {
  transform: translateX(calc(76% + var(--drag-x, 0px) * .5)) scale(.82) rotateY(-9deg);
  opacity: .72; z-index: 3; filter: brightness(.86);
  box-shadow: 0 14px 32px rgba(0, 0, 0, .38);
}
.ar-slide[data-offset="-2"] {
  transform: translateX(calc(-130% + var(--drag-x, 0px) * .25)) scale(.66) rotateY(15deg);
  opacity: .34; z-index: 2; filter: brightness(.72);
  box-shadow: 0 10px 24px rgba(0, 0, 0, .3);
}
.ar-slide[data-offset="2"] {
  transform: translateX(calc(130% + var(--drag-x, 0px) * .25)) scale(.66) rotateY(-15deg);
  opacity: .34; z-index: 2; filter: brightness(.72);
  box-shadow: 0 10px 24px rgba(0, 0, 0, .3);
}
.ar-slide[data-offset="hidden"] {
  transform: translateX(0) scale(.52);
  opacity: 0; pointer-events: none; z-index: 1;
}
.ar-slide[data-offset="-1"]:hover,
.ar-slide[data-offset="1"]:hover {
  opacity: .94; filter: brightness(.98);
}
.ar-thumb-img,
.ar-hi-img {
  position: absolute; inset: 0;
  display: block; width: 100%; height: 100%;
  object-fit: cover; object-position: top center;
  opacity: 0; transition: opacity .2s ease;
  pointer-events: none;
}
.ar-thumb-img { z-index: 1; }
.ar-hi-img { z-index: 2; }
.ar-thumb-img.ready,
.ar-hi-img.ready { opacity: 1; }
.ar-slide:not(.on):not(.thumb-ready)::after {
  content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none;
  background: linear-gradient(110deg, transparent 20%, rgba(255, 255, 255, .14) 50%, transparent 80%);
  background-size: 220% 100%;
  animation: ar-shimmer 1.8s linear infinite;
}
.ar-ld {
  position: absolute; inset: 0; z-index: 3; margin: 0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;
  border-radius: inherit; overflow: hidden;
  background: radial-gradient(circle at 50% 42%, #1d2738 0%, #131720 68%, #0d1017 100%);
  color: #f3f7ff;
  opacity: 0; pointer-events: none;
  transition: opacity .26s ease;
}
.ar-slide[data-offset="0"].loading .ar-ld { opacity: 1; }
.ar-ld-waves {
  position: absolute; inset: 0; width: 100%; height: 100%;
  pointer-events: none; z-index: 0;
}
.ar-ld-edge-blur {
  position: absolute; inset: 0; filter: blur(10px); opacity: .92;
  pointer-events: none; z-index: 1;
}
.ar-ld-edge {
  box-sizing: border-box; position: absolute; inset: 0; padding: 6px; border-radius: inherit;
  background: linear-gradient(115deg, #ffd166, #f59e0b, #38bdf8, #8d9fff, #c686ff, #f5b9ea, #ffd166);
  background-size: 300% 300%;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
  animation: ar-ld-glow 4.2s linear infinite alternate;
  pointer-events: none; z-index: 1;
}
.ar-ld-edge-crisp { padding: 2px; opacity: .94; }
.ar-dir-stage {
  position: relative; z-index: 2;
  width: clamp(190px, 60%, 248px); aspect-ratio: 186 / 164;
  display: grid; place-items: center;
}
.ar-dir-aura {
  position: absolute; inset: -10%; border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 209, 102, .32) 0%, rgba(29, 155, 240, .24) 48%, transparent 72%);
  animation: ar-aura-pulse 2.4s ease-in-out infinite;
  pointer-events: none;
}
.dir-svg {
  position: relative; z-index: 2;
  width: 100%; height: 100%; display: block; overflow: visible;
  filter: drop-shadow(0 12px 24px rgba(0, 0, 0, .44));
}
.dir-svg [class^="dir-"] { transform-box: fill-box; transform-origin: center; }
.dir-shadow { animation: dir-shadow-pulse 3.2s ease-in-out infinite; }
.dir-magic { animation: dir-magic-drift 3.8s ease-in-out infinite; }
.dir-body { animation: dir-body-float 3.2s ease-in-out infinite; }
.dir-beret { transform-origin: 50% 82%; animation: dir-beret-bob 3.2s ease-in-out infinite; }
.dir-face { animation: dir-gaze 5.2s ease-in-out infinite; }
.dir-eyes { animation: dir-blink 4.2s ease-in-out infinite; }
.dir-lens-glint { animation: dir-lens-glint 4.2s ease-in-out infinite; }
.dir-bowtie { animation: dir-bow-pulse 2.6s ease-in-out infinite; }
.dir-arm-wand { transform-origin: 85% 78%; animation: dir-wand-wave 2.1s ease-in-out infinite; }
.dir-wand-star { animation: dir-wand-star-flare 2.1s ease-in-out infinite; }
.dir-clapper-top { transform-origin: 10% 82%; animation: dir-clap-snap 2.8s ease-in-out infinite; }
.dir-trail-g { animation: dir-trail-pulse 2.4s ease-in-out infinite; }
.dir-trail-b { animation: dir-trail-pulse 2.4s ease-in-out .9s infinite; }
.dir-sp-1 { animation: dir-spark-twinkle 2.1s ease-in-out 0s infinite; }
.dir-sp-2 { animation: dir-spark-twinkle 2.1s ease-in-out .45s infinite; }
.dir-sp-3 { animation: dir-spark-twinkle 2.1s ease-in-out .9s infinite; }
.dir-sp-4 { animation: dir-spark-twinkle 2.1s ease-in-out 1.3s infinite; }
.dir-sp-5 { animation: dir-spark-twinkle 2.1s ease-in-out 1.65s infinite; }
.ar-ld-copy {
  position: relative; z-index: 2;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 8px 14px; border-radius: 999px;
  background: rgba(15, 20, 28, .88);
  border: 1px solid rgba(255, 209, 102, .28);
  box-shadow: 0 8px 24px rgba(0, 0, 0, .44);
  color: #f3f7ff; font: 600 12px/1.3 ${FONT};
}
.ar-spin {
  width: 14px; height: 14px; border-radius: 50%;
  border: 2px solid rgba(255, 209, 102, .25); border-top-color: #ffd166;
  animation: ar-spin .8s linear infinite; box-sizing: border-box; flex: none;
}
@keyframes ar-spin { to { transform: rotate(360deg); } }
@keyframes ar-ld-glow { from { background-position: 0% 50%; } to { background-position: 100% 50%; } }
@keyframes ar-aura-pulse {
  0%, 100% { transform: scale(.94); opacity: .76; }
  50% { transform: scale(1.08); opacity: 1; }
}
@keyframes dir-body-float {
  0%, 100% { transform: translateY(0) rotate(-1.5deg); }
  50% { transform: translateY(-7px) rotate(1.5deg); }
}
@keyframes dir-shadow-pulse {
  0%, 100% { transform: scaleX(1); opacity: .38; }
  50% { transform: scaleX(.82); opacity: .22; }
}
@keyframes dir-beret-bob {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-1.8px) rotate(-3deg); }
}
@keyframes dir-gaze {
  0%, 24%, 100% { transform: translate(0, 0); }
  38%, 62% { transform: translate(2.5px, -1px); }
  76%, 88% { transform: translate(-2px, -.6px); }
}
@keyframes dir-blink {
  0%, 42%, 48%, 92%, 96%, 100% { transform: scaleY(1); }
  45%, 94% { transform: scaleY(.08); }
}
@keyframes dir-lens-glint {
  0%, 60%, 100% { opacity: .25; transform: translateX(0); }
  75% { opacity: .85; transform: translateX(2px); }
}
@keyframes dir-bow-pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.07, .94); }
}
@keyframes dir-magic-drift {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-4px) scale(1.02); }
}
@keyframes dir-wand-wave {
  0%, 100% { transform: rotate(-8deg); }
  35% { transform: rotate(13deg); }
  65% { transform: rotate(-3deg); }
}
@keyframes dir-wand-star-flare {
  0%, 100% { transform: scale(.96) rotate(-6deg); }
  35% { transform: scale(1.18) rotate(14deg); }
  65% { transform: scale(1.02) rotate(0deg); }
}
@keyframes dir-clap-snap {
  0%, 58%, 78%, 100% { transform: rotate(0deg); }
  18%, 42% { transform: rotate(-22deg); }
  65% { transform: rotate(3deg); }
}
@keyframes dir-trail-pulse {
  0%, 100% { opacity: .62; }
  50% { opacity: 1; }
}
@keyframes dir-spark-twinkle {
  0%, 100% { transform: scale(.55) rotate(0deg); opacity: .35; }
  50% { transform: scale(1.25) rotate(35deg); opacity: 1; }
}
@keyframes ar-shimmer {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
@media (prefers-reduced-motion: reduce) {
  .ar-ld-edge, .ar-dir-aura, .dir-svg [class^="dir-"], .ar-spin, .ar-slide:not(.on):not(.thumb-ready)::after { animation: none; }
  .ar-shell, .ar-slide { animation: none; transition: none; }
}

.ar-nav {
  position: absolute; top: 50%; transform: translateY(-50%); z-index: 8;
  width: 40px; height: 40px; border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, .26);
  background: rgba(15, 20, 25, .52); color: #fff;
  backdrop-filter: blur(8px);
  display: grid; place-items: center; cursor: pointer;
  box-shadow: 0 8px 22px rgba(0, 0, 0, .32);
  transition: background .15s, transform .12s;
}
.ar-nav:hover { background: rgba(29, 155, 240, .86); border-color: rgba(255, 255, 255, .42); }
.ar-nav:active { transform: translateY(-50%) scale(.94); }
.ar-nav.prev { left: max(12px, calc(50% - 275px)); }
.ar-nav.next { right: max(12px, calc(50% - 275px)); }
.ar-nav svg { width: 18px; height: 18px; display: block; }

.ar-privacy {
  display: inline-flex; align-items: center; gap: 5px; margin-right: auto;
  font-size: 12px; font-weight: 600; color: #536471;
  cursor: pointer; user-select: none; white-space: nowrap;
}
.ar-bd.dk .ar-privacy { color: #94a3b8; }
.ar-privacy[hidden] { display: none; }
.ar-privacy input { accent-color: #1d9bf0; cursor: pointer; margin: 0; }

/* 底部悬浮文案与操作卡（对齐 share.js 原生卡片与气泡风格） */
.ar-deck {
  width: min(580px, 100%);
  background: #fff; color: #0f1419;
  border-radius: 22px;
  padding: 12px 15px 12px;
  box-sizing: border-box;
  display: flex; flex-direction: column; gap: 9px;
  box-shadow: 0 22px 54px rgba(0, 0, 0, .36);
}
.ar-bd.dk .ar-deck {
  background: #16181c; color: #e7e9ea;
  box-shadow: 0 24px 60px rgba(0, 0, 0, .65), 0 0 0 1px #2f3336;
}
.ar-tones {
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px;
  padding-top: 6px;
}
.ar-tone {
  position: relative;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  min-width: 0; padding: 7px 4px 6px; border-radius: 14px;
  border: 1px solid #cfd9de; background: #fff; color: #0f1419;
  font: 600 11.5px/1.25 ${FONT}; text-align: center; cursor: pointer;
  transition: border-color .15s, background .15s, color .15s, transform .12s;
}
.ar-tone:hover { background: #f7f9f9; }
.ar-tone:active { transform: scale(.97); }
.ar-tone.on {
  border-color: #1d9bf0; background: rgba(29, 155, 240, .1);
  color: #1d9bf0; font-weight: 700;
}
.ar-bd.dk .ar-tone { border-color: #2f3336; background: #202327; color: #e7e9ea; }
.ar-bd.dk .ar-tone:hover { background: #2a2e33; }
.ar-bd.dk .ar-tone.on {
  border-color: #1d9bf0; background: rgba(29, 155, 240, .18); color: #5bc0ff;
}
.ar-tone-rec {
  position: absolute; top: -7px; right: 4px;
  padding: 1.5px 5px; border-radius: 999px;
  background: #1d9bf0; color: #fff;
  font: 700 9px/1.25 ${FONT}; white-space: nowrap;
  box-shadow: 0 2px 6px rgba(29, 155, 240, .28);
  pointer-events: none;
}
.ar-tone-ic {
  width: 34px; height: 34px; object-fit: contain; display: block;
  pointer-events: none; transition: transform .15s ease;
}
.ar-tone:hover .ar-tone-ic { transform: translateY(-1px) scale(1.06); }
.ar-tone.on .ar-tone-ic { transform: translateY(-1px) scale(1.08); }
.ar-tone-lb {
  display: block; max-width: 100%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}

.ar-bubble {
  position: relative; display: flex; flex-direction: column;
  margin-top: 2px; border-radius: 15px;
  border: 1px solid #e6ecf0; background: #f7f9f9;
  min-height: 92px;
  transition: border-color .15s, background .15s;
}
.ar-bubble:focus-within { border-color: #1d9bf0; background: #fff; }
.ar-bd.dk .ar-bubble { background: #202327; border-color: #2f3336; }
.ar-bd.dk .ar-bubble:focus-within { border-color: #1d9bf0; background: #16181c; }
.ar-tail {
  position: absolute; top: -7px; left: var(--tail, 52px);
  width: 12px; height: 12px; margin-left: -6px;
  background: inherit; border-top: 1px solid; border-left: 1px solid; border-color: inherit;
  border-top-left-radius: 3px; transform: rotate(45deg);
  transition: opacity .15s, background .15s, border-color .15s;
  pointer-events: none;
}
.ar-tail.slide { transition: left .22s cubic-bezier(.34, 1.35, .64, 1), opacity .15s, background .15s, border-color .15s; }
.ar-txt {
  position: relative; z-index: 1; flex: 1; width: 100%;
  min-height: 90px; max-height: 118px; resize: none; border: 0; background: transparent;
  padding: 10px 13px 34px; box-sizing: border-box;
  font: 400 13px/1.55 ${FONT}; color: inherit; outline: none;
}
.ar-box-acts {
  position: absolute; right: 10px; bottom: 8px; z-index: 2; margin: 0; display: flex; gap: 6px;
}
.ar-mini-btn {
  border: 1px solid rgba(29, 155, 240, .3); background: rgba(255, 255, 255, .94);
  color: #1d9bf0; border-radius: 9px; padding: 3.5px 10px; font: 600 11.5px/1.25 ${FONT}; cursor: pointer;
}
.ar-bd.dk .ar-mini-btn { background: rgba(22, 24, 28, .9); border-color: rgba(29, 155, 240, .4); }
.ar-mini-btn.ok { color: #00a36c; border-color: rgba(0, 186, 124, .45); }
.ar-ft { display: flex; align-items: center; justify-content: flex-end; gap: 9px; }
.ar-msg { font-size: 12px; color: #536471; line-height: 1.35; }
.ar-msg:empty { display: none; }
.ar-bd.dk .ar-msg { color: #8b98a5; }
.ar-msg.ok { color: #00a36c; }
.ar-msg.err { color: #d97706; }
button.ar-b {
  height: 38px; padding: 0 15px; border-radius: 20px; font: 700 13.5px ${FONT};
  cursor: pointer; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; flex: none;
  border: 1px solid #cfd9de; background: #fff; color: #0f1419;
}
.ar-bd.dk button.ar-b { background: transparent; color: #e7e9ea; border-color: #536471; }
button.ar-b:hover { background: #f2f4f5; }
.ar-bd.dk button.ar-b:hover { background: rgba(255, 255, 255, .08); }
button.ar-b.pri { background: #1d9bf0; border-color: #1d9bf0; color: #fff; padding: 0 19px; box-shadow: 0 6px 16px rgba(29, 155, 240, .35); }
button.ar-b.pri:hover { background: #1a8cd8; }
button.ar-b:disabled { opacity: .55; cursor: default; }
button.ar-b[hidden] { display: none; }
button.ar-b.ar-b-pro {
  background: linear-gradient(135deg, #ffe066, #f59e0b);
  border-color: #f59e0b; color: #1c1917; font-weight: 800; padding: 0 20px;
  box-shadow: 0 8px 22px rgba(245, 184, 0, .38);
}
button.ar-b.ar-b-pro:hover { filter: brightness(1.06); background: linear-gradient(135deg, #ffe57f, #fbbf24); }
.ar-slide[data-pro-locked="1"] {
  box-shadow: 0 22px 54px rgba(0, 0, 0, .62), 0 0 0 1.5px rgba(251, 191, 36, .48);
}
.ar-pro-badge {
  position: absolute; top: 10px; right: 10px; z-index: 6;
  padding: 3px 8px; border-radius: 999px;
  background: linear-gradient(135deg, #ffe066, #f59e0b); color: #111827;
  font: 900 10px/1.2 ${FONT}; letter-spacing: .04em;
  box-shadow: 0 4px 12px rgba(0, 0, 0, .42); pointer-events: none;
}
.ar-slide:not([data-pro-locked="1"]) .ar-pro-badge,
.ar-slide:not([data-pro-locked="1"]) .ar-pro-curtain { display: none; }
.ar-pro-curtain {
  position: absolute; inset: 0; z-index: 5; border-radius: inherit; overflow: hidden;
  display: flex; flex-direction: column; justify-content: flex-end; align-items: center;
  padding: 16px 14px 18px; box-sizing: border-box; pointer-events: none;
}
.ar-slide[data-offset="0"] .ar-pro-curtain { pointer-events: auto; }
.ar-pro-frost {
  position: absolute; left: 0; right: 0; top: 31%; bottom: 0; z-index: 1;
  background: linear-gradient(180deg, rgba(9, 11, 16, .08) 0%, rgba(9, 11, 16, .74) 24%, rgba(8, 10, 15, .94) 100%);
  -webkit-backdrop-filter: blur(7px); backdrop-filter: blur(7px);
  -webkit-mask-image: linear-gradient(180deg, transparent 0%, #000 18%);
  mask-image: linear-gradient(180deg, transparent 0%, #000 18%);
  pointer-events: none;
}
.ar-pro-card {
  position: relative; z-index: 2; width: 100%; box-sizing: border-box;
  border-radius: 16px; padding: 15px 14px 14px; text-align: center;
  background: linear-gradient(160deg, rgba(24, 28, 39, .94), rgba(11, 14, 22, .96));
  border: 1px solid rgba(251, 191, 36, .45);
  box-shadow: 0 16px 36px rgba(0, 0, 0, .55), inset 0 1px 0 rgba(255, 243, 176, .16);
}
.ar-slide:not([data-offset="0"]) .ar-pro-card { display: none; }
.ar-pro-pill {
  display: inline-flex; align-items: center; gap: 4px; margin-bottom: 8px;
  padding: 3px 9px; border-radius: 999px;
  background: rgba(251, 191, 36, .16); border: 1px solid rgba(251, 191, 36, .45);
  color: #fde047; font: 800 10.5px/1.2 ${FONT};
}
.ar-pro-title {
  margin: 0 0 8px; color: #fff8e1; font: 800 15px/1.3 ${FONT};
}
.ar-pro-tags {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; margin-bottom: 12px;
}
.ar-pro-tags span {
  padding: 3px 7px; border-radius: 8px;
  background: rgba(255, 255, 255, .07); border: 1px solid rgba(251, 191, 36, .2);
  color: #e2e8f0; font: 600 10.5px/1.25 ${FONT};
}
.ar-pro-cta {
  width: 100%; height: 38px; border: 0; border-radius: 12px; cursor: pointer;
  background: linear-gradient(135deg, #ffe066, #f59e0b); color: #111827;
  font: 800 13px/1 ${FONT}; box-shadow: 0 6px 18px rgba(245, 184, 0, .4);
  transition: transform .12s, filter .15s;
}
.ar-pro-cta:hover { filter: brightness(1.06); }
.ar-pro-cta:active { transform: scale(.98); }
.ar-pro-cta:disabled { opacity: .65; cursor: wait; }
.ar-pro-note {
  margin: 8px 0 0; color: #94a3b8; font: 500 10.5px/1.35 ${FONT};
}
@media (max-width: 640px) {
  .ar-carousel { min-height: 240px; max-height: 46vh; }
  .ar-nav.prev { left: 4px; }
  .ar-nav.next { right: 4px; }
  .ar-tones { gap: 5px; }
  .ar-tone { padding: 6px 2px 5px; font-size: 10.5px; }
  .ar-tone-ic { width: 28px; height: 28px; }
  .ar-ft { flex-wrap: wrap; justify-content: flex-end; }
  .ar-privacy { flex: 1 0 100%; margin-right: 0; }
}
`;

  const IC_DL = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  const IC_X = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z"/></svg>';
  const IC_PREV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';
  const IC_NEXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>';

  let hostEl = null;
  let prevOverflow = null;
  let activeUrl = '';
  let onCloseCb = null;
  let keyTarget = null;
  let stopLoadingWaves = null;

  function startLoadingWaves(container) {
    if (!container || typeof document === 'undefined' || typeof window === 'undefined') return () => {};
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return () => {};
    canvas.className = 'ar-ld-waves';
    canvas.setAttribute('aria-hidden', 'true');
    container.prepend(canvas);

    const motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let lastDraw = -Infinity;
    let active = true;

    function drawFrame(time) {
      const rect = typeof container.getBoundingClientRect === 'function' ? container.getBoundingClientRect() : null;
      const width = Math.max(1, Math.round(container.clientWidth || rect?.width || 360));
      const height = Math.max(1, Math.round(container.clientHeight || rect?.height || 450));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      const step = Math.max(8, Math.ceil(Math.sqrt((width * height) / 3200)));
      const t = time / 1000;
      for (let y = step / 2; y < height; y += step) {
        const v = y / height;
        for (let x = step / 2; x < width; x += step) {
          const u = x / width;
          const flow = Math.sin(u * 9 + v * 5 - t * 0.85) + 0.55 * Math.sin(v * 13 - u * 4 + t * 0.6);
          const ripple = Math.sin(Math.hypot(u - 0.5, v - 0.42) * 24 - t * 1.7 + flow);
          const intensity = 0.08 + 0.92 * Math.pow((ripple + 1) / 2, 3);
          const size = 1.1 + intensity * 1.45;
          ctx.fillStyle = (x + y) % 5 === 0 ? '#ffd166' : '#5ec1ff';
          ctx.globalAlpha = 0.05 + intensity * 0.16;
          ctx.fillRect(x - (size + 1) / 2, y - (size + 1) / 2, size + 1, size + 1);
          ctx.fillStyle = (x + y) % 5 === 0 ? '#fff3c4' : '#ffffff';
          ctx.globalAlpha = 0.10 + intensity * 0.64;
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }

    function tick(time) {
      if (!active) return;
      if (time - lastDraw >= 50) {
        drawFrame(time);
        lastDraw = time;
      }
      frame = window.requestAnimationFrame(tick);
    }

    function sync() {
      window.cancelAnimationFrame(frame);
      if (!active || document.hidden) return;
      lastDraw = -Infinity;
      if (motion && motion.matches) drawFrame(0);
      else frame = window.requestAnimationFrame(tick);
    }

    document.addEventListener('visibilitychange', sync);
    if (motion && motion.addEventListener) motion.addEventListener('change', sync);
    window.addEventListener('resize', sync);
    sync();

    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', sync);
      if (motion && motion.removeEventListener) motion.removeEventListener('change', sync);
      window.removeEventListener('resize', sync);
      if (canvas.parentNode) canvas.remove();
    };
  }

  function clearLoadingWaves() {
    if (stopLoadingWaves) {
      stopLoadingWaves();
      stopLoadingWaves = null;
    }
  }

  function isImeKey(ev) {
    const V_ = V();
    if (V_ && typeof V_.isImeKey === 'function') return V_.isImeKey(ev);
    return !!(ev && (ev.isComposing || ev.keyCode === 229));
  }

  function close() {
    clearLoadingWaves();
    if (activeUrl && activeUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(activeUrl); } catch (_) {}
    }
    activeUrl = '';
    const cb = onCloseCb;
    onCloseCb = null;
    keyTarget = null;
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
    if (typeof cb === 'function') cb();
  }

  function onKey(ev) {
    if (isImeKey(ev)) return;
    if (ev.key === 'Escape' && !ev.defaultPrevented) {
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
      close();
      return;
    }
    if (keyTarget && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
      if (keyTarget.isEditingText()) return;
      ev.preventDefault();
      ev.stopPropagation();
      keyTarget.step(ev.key === 'ArrowLeft' ? -1 : 1);
    }
  }

  function isOpen() {
    return Boolean(hostEl && hostEl.isConnected);
  }

  async function open(acct, model, opts) {
    close();
    const D = DATA();
    const C_ = COPY();
    const R = RENDER();
    const S = SHARE();
    const o = opts || {};
    const stats = o.stats || D.collectAnnualData(acct, model, o.now);
    const lang = stats.lang === 'en' ? 'en' : 'zh';
    const en = lang === 'en';
    const L = (zh, e) => (en ? e : zh);

    const templates = D.orderTemplatesForUser(stats);
    const recId = D.recommendedTemplateId(stats);
    let activeTplId = o.initialTemplateId && templates.some((t) => t.id === o.initialTemplateId)
      ? o.initialTemplateId
      : templates[0].id;
    let activeIndex = Math.max(0, templates.findIndex((t) => t.id === activeTplId));
    let activeTone = C_.COPY_TONES[0].id;
    let hideMoney = Boolean(o.hideMoney);
    let textEdited = false;
    let currentBlob = null;
    let renderSeq = 0;
    let thumbSeq = 0;
    let busy = null;
    let postLockedAfterNeedsCheck = false;
    let proUnlocked = Boolean(o.proActive || o.membership?.active?.());
    let unlockingPro = false;

    const isSlideLocked = (tplId) => {
      const meta = D.getTemplateMeta(tplId);
      return Boolean(meta?.proOnly && !proUnlocked);
    };

    onCloseCb = typeof o.onClose === 'function' ? o.onClose : null;

    hostEl = document.createElement('div');
    hostEl.id = 'xam-annual-report';
    hostEl.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483601;';
    const sh = hostEl.attachShadow({ mode: 'open' });
    const meta0 = D.getTemplateMeta(activeTplId);

    const calcOffset = (idx) => {
      const n = templates.length;
      if (!n) return 'hidden';
      const half = Math.floor(n / 2);
      const d = ((idx - activeIndex + n + half) % n) - half;
      return Math.abs(d) <= 2 ? String(d) : 'hidden';
    };

    sh.innerHTML = `<style>${MODAL_CSS}</style>
      <div class="ar-bd${o.dark ? ' dk' : ''}" data-ar-close="1">
        ${DIRECTOR_SPIRIT_DEFS}
        <button type="button" class="ar-x" data-ar-close="1" aria-label="${esc(L('关闭', 'Close'))}">✕</button>
        <section class="ar-shell" role="dialog" aria-modal="true" aria-label="${esc(L(`${stats.year} X 年度数据报告`, `${stats.year} X Year in Review`))}">
          ${stats.hasData ? '' : `<p class="ar-empty-tip">${esc(L('当前账号暂无同步过的曝光或帖子数据，可先体验海报效果；打开 X 数据分析页刷新后将自动填入你的真实数据。', 'No synced analytics yet — preview templates now, then refresh your X Analytics page to populate your real stats.'))}</p>`}
          <div class="ar-carousel" aria-roledescription="carousel" aria-label="${esc(L('左右滑动切换海报', 'Swipe posters left or right'))}">
            <button type="button" class="ar-nav prev" data-ar-nav="-1" aria-label="${esc(L('上一张海报', 'Previous poster'))}">${IC_PREV}</button>
            ${templates.map((t, i) => {
              const locked = Boolean(t.proOnly && !proUnlocked);
              return `
              <div role="button" tabindex="0" class="ar-slide${t.id === activeTplId ? ' on loading' : ''}" data-ar-tpl="${t.id}" data-offset="${calcOffset(i)}"${locked ? ' data-pro-locked="1"' : ''} aria-pressed="${t.id === activeTplId ? 'true' : 'false'}" aria-label="${esc(en ? t.nameEn : t.nameZh)}" style="--sw:${t.width};--sh:${t.height};--t-bg:${THUMB_BG[t.id] || t.accent}" title="${esc(en ? t.nameEn : t.nameZh)}">
                <img class="ar-thumb-img" data-ar-thumb="${t.id}" alt="" decoding="async"/>
                <img class="ar-hi-img" data-ar-hi="${t.id}" alt="${esc(en ? t.nameEn : t.nameZh)}"/>
                ${t.proOnly ? `
                  <span class="ar-pro-badge" aria-hidden="true">PRO</span>
                  <div class="ar-pro-curtain">
                    <div class="ar-pro-frost" aria-hidden="true"></div>
                    <div class="ar-pro-card">
                      <span class="ar-pro-pill">👑 ${esc(L('Pro 专属示例', 'Pro Preview'))}</span>
                      <h3 class="ar-pro-title">${esc(L(`解锁你的 ${stats.year} 黑金全景战报`, `Unlock Your ${stats.year} Black-Gold Report`))}</h3>
                      <div class="ar-pro-tags">
                        <span>${esc(L('24h 极坐标时钟', '24h Clock'))}</span>
                        <span>${esc(L('年度 Top 3 爆款', 'Top 3 Posts'))}</span>
                        <span>${esc(L('个人创作词云', 'Keyword Cloud'))}</span>
                      </div>
                      <button type="button" class="ar-pro-cta" data-ar-act="unlock-pro">${esc(L('一键开通 Pro · 立即生成我的战报', 'Unlock Pro · Generate My Report'))}</button>
                      <p class="ar-pro-note">${esc(L(`开通后自动填入你 ${stats.year} 真实数据`, `Populates your real ${stats.year} stats`))}</p>
                    </div>
                  </div>` : ''}
                <div class="ar-ld">
                  <div class="ar-ld-edge-blur" aria-hidden="true"><div class="ar-ld-edge"></div></div>
                  <div class="ar-ld-edge ar-ld-edge-crisp" aria-hidden="true"></div>
                  <div class="ar-dir-stage" aria-hidden="true">
                    <span class="ar-dir-aura"></span>
                    ${DIRECTOR_SPIRIT_SVG}
                  </div>
                  <div class="ar-ld-copy">
                    <span class="ar-spin" aria-hidden="true"></span>
                    <span>${esc(L(`总导演正在施法绘制 ${stats.year} 报告…`, `Director is crafting your ${stats.year} report…`))}</span>
                  </div>
                </div>
              </div>`;
            }).join('')}
            <button type="button" class="ar-nav next" data-ar-nav="1" aria-label="${esc(L('下一张海报', 'Next poster'))}">${IC_NEXT}</button>
          </div>
          <div class="ar-deck">
            <div class="ar-tones" role="group" aria-label="${esc(L('选择分享文案语气', 'Choose share copy tone'))}">
              ${C_.COPY_TONES.map((tn) => {
                const ic = getMoodIconUrl(tn.icon, o);
                const on = tn.id === activeTone;
                return `<button type="button" class="ar-tone${on ? ' on' : ''}" data-ar-tone="${tn.id}" aria-pressed="${on ? 'true' : 'false'}">
                  ${tn.recommended ? `<span class="ar-tone-rec">${esc(L('推荐', 'Pick'))}</span>` : ''}
                  ${ic ? `<img class="ar-tone-ic" src="${esc(ic)}" alt="" aria-hidden="true"/>` : ''}
                  <span class="ar-tone-lb">${esc(en ? tn.en : tn.zh)}</span>
                </button>`;
              }).join('')}
            </div>
            <div class="ar-bubble">
              <span class="ar-tail" aria-hidden="true"></span>
              <textarea class="ar-txt" aria-label="${esc(L('分享文案内容', 'Share copy text'))}"></textarea>
              <p class="ar-box-acts">
                <button type="button" class="ar-mini-btn" data-ar-act="reset-copy" hidden>${esc(L('恢复推荐', 'Reset'))}</button>
                <button type="button" class="ar-mini-btn" data-ar-act="copy">${esc(L('复制文案', 'Copy text'))}</button>
              </p>
            </div>
            <span class="ar-msg"></span>
            <footer class="ar-ft">
              <label class="ar-privacy"${meta0.supportsHideMoney ? '' : ' hidden'}>
                <input type="checkbox" data-ar-privacy${hideMoney ? ' checked' : ''}/>
                <span>${esc(L('隐藏具体金额', 'Hide amounts'))}</span>
              </label>
              <button type="button" class="ar-b" data-ar-act="save" disabled>${IC_DL}${esc(L('保存到本地', 'Save image'))}</button>
              <button type="button" class="ar-b" data-ar-act="fill" disabled>${IC_X}${esc(L('填入到 X', 'Fill in X'))}</button>
              <button type="button" class="ar-b pri" data-ar-act="post" disabled>${IC_X}${esc(L('填入图文到 X', 'Fill post in X'))}</button>
              <button type="button" class="ar-b ar-b-pro" data-ar-act="unlock-pro" hidden>👑 ${esc(L('开通 Pro 解锁高清导出', 'Unlock Pro to Export'))}</button>
            </footer>
          </div>
        </section>
      </div>`;

    document.documentElement.appendChild(hostEl);
    prevOverflow = {
      html: document.documentElement.style.overflow,
      body: document.body ? document.body.style.overflow : '',
    };
    document.documentElement.style.overflow = 'hidden';
    if (document.body) document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey, true);

    const carouselEl = sh.querySelector('.ar-carousel');
    const slides = Array.from(sh.querySelectorAll('.ar-slide'));
    const privacyWrap = sh.querySelector('.ar-privacy');
    const privacyInput = sh.querySelector('[data-ar-privacy]');
    const bubbleEl = sh.querySelector('.ar-bubble');
    const tailEl = sh.querySelector('.ar-tail');
    const txtEl = sh.querySelector('.ar-txt');
    const resetCopyBtn = sh.querySelector('[data-ar-act="reset-copy"]');
    const copyBtn = sh.querySelector('[data-ar-act="copy"]');
    const msgEl = sh.querySelector('.ar-msg');
    const saveBtn = sh.querySelector('[data-ar-act="save"]');
    const fillBtn = sh.querySelector('[data-ar-act="fill"]');
    const postBtn = sh.querySelector('[data-ar-act="post"]');
    const unlockBtns = Array.from(sh.querySelectorAll('[data-ar-act="unlock-pro"]'));
    const unlockFooterBtn = sh.querySelector('.ar-b-pro');

    const say = (text, cls) => {
      msgEl.textContent = text || '';
      msgEl.className = 'ar-msg' + (cls ? ' ' + cls : '');
    };

    const updateTail = (animate) => {
      const activeBtn = sh.querySelector('.ar-tone.on');
      if (!activeBtn || !bubbleEl || !tailEl || typeof activeBtn.getBoundingClientRect !== 'function' || typeof bubbleEl.getBoundingClientRect !== 'function') return;
      const aRect = activeBtn.getBoundingClientRect();
      const bRect = bubbleEl.getBoundingClientRect();
      if (!bRect.width || !aRect.width) return;
      const centerX = aRect.left + aRect.width / 2 - bRect.left;
      tailEl.classList.toggle('slide', Boolean(animate));
      if (centerX < 14 || centerX > bRect.width - 14) {
        tailEl.style.opacity = '0';
      } else {
        tailEl.style.opacity = '1';
        bubbleEl.style.setProperty('--tail', `${Math.round(centerX)}px`);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => updateTail(false));
    else updateTail(false);

    const storeUrl = o.storeUrl || (S && typeof S.storeUrl === 'function' ? S.storeUrl('annual_2026') : 'https://xhelper.yoxp.com/');
    const syncCopy = (force) => {
      if (textEdited && !force) return;
      // 偏离原版（Stone 口径）：锁定态海报预览可用标注「Pro 专属示例」的
      // 示例数据，但可复制文案绝不用示例数字冒充真实数据，恒用本人 stats。
      const copyStats = stats;
      txtEl.value = C_.buildShareCopy(activeTplId, copyStats, {
        tone: activeTone,
        hideMoney,
        lang,
        storeUrl,
      });
      textEdited = false;
      resetCopyBtn.hidden = true;
    };

    const setBusy = (mode) => {
      busy = mode;
      const isBusy = Boolean(mode);
      const locked = isSlideLocked(activeTplId);
      const noBlob = !currentBlob;
      saveBtn.disabled = isBusy || noBlob || locked;
      fillBtn.disabled = isBusy || noBlob || locked;
      postBtn.disabled = isBusy || noBlob || locked || postLockedAfterNeedsCheck;

      fillBtn.innerHTML = mode === 'fill'
        ? `<span class="ar-spin" aria-hidden="true"></span>${esc(L('正在填入 X…', 'Filling X…'))}`
        : `${IC_X}${esc(L('填入到 X', 'Fill in X'))}`;
      postBtn.innerHTML = mode === 'post'
        ? `<span class="ar-spin" aria-hidden="true"></span>${esc(L('正在填入…', 'Filling…'))}`
        : mode === 'published'
          ? `${IC_X}${esc(L('已填入 ✓', 'Filled ✓'))}`
          : `${IC_X}${esc(L('填入图文到 X', 'Fill post in X'))}`;
      saveBtn.hidden = locked || isBusy;
      fillBtn.hidden = locked || mode === 'post' || mode === 'published';
      postBtn.hidden = locked || mode === 'fill';
      if (unlockFooterBtn) {
        unlockFooterBtn.hidden = !locked;
        unlockFooterBtn.disabled = unlockingPro;
      }
      unlockBtns.forEach((btn) => { btn.disabled = unlockingPro; });
    };

    const syncCarousel = () => {
      const meta = D.getTemplateMeta(activeTplId);
      const locked = isSlideLocked(activeTplId);
      slides.forEach((slide, i) => {
        const off = calcOffset(i);
        const on = i === activeIndex;
        const tplId = slide.dataset.arTpl;
        slide.setAttribute('data-offset', off);
        slide.dataset.offset = off;
        slide.classList.toggle('on', on);
        slide.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (isSlideLocked(tplId)) slide.setAttribute('data-pro-locked', '1');
        else slide.removeAttribute('data-pro-locked');
        if (!on) slide.classList.remove('loading');
      });
      privacyWrap.hidden = locked || !meta.supportsHideMoney;
      setBusy(busy);
    };

    const syncLoadingWaves = () => {
      clearLoadingWaves();
      const activeLoadingSlide = sh.querySelector('.ar-slide[data-offset="0"].loading .ar-ld');
      if (activeLoadingSlide) {
        stopLoadingWaves = startLoadingWaves(activeLoadingSlide);
      }
    };

    const renderPoster = async () => {
      const seq = ++renderSeq;
      const targetId = activeTplId;
      const locked = isSlideLocked(targetId);
      const activeSlide = sh.querySelector(`[data-ar-tpl="${targetId}"]`);
      const hiEl = sh.querySelector(`[data-ar-hi="${targetId}"]`);
      const thumbEl = sh.querySelector(`[data-ar-thumb="${targetId}"]`);

      sh.querySelectorAll('.ar-hi-img.ready').forEach((el) => {
        if (el !== hiEl) el.classList.remove('ready');
      });
      if (activeSlide && (!thumbEl || !thumbEl.classList.contains('ready'))) {
        activeSlide.classList.add('loading');
      } else {
        activeSlide?.classList.remove('loading');
      }
      syncLoadingWaves();
      if (hiEl) hiEl.classList.remove('ready');
      currentBlob = null;
      setBusy(null);

      let blob;
      let nextUrl = '';
      try {
        blob = await R.drawAnnualPoster(targetId, stats, {
          hideMoney,
          storeUrl,
          assetBase: o.assetBase,
          proPreview: locked,
        });
        if (!hostEl || seq !== renderSeq) return;
        nextUrl = URL.createObjectURL(blob);
        if (hiEl) {
          hiEl.src = nextUrl;
          if (typeof hiEl.decode === 'function') await Promise.race([hiEl.decode().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]); // round5：decode 在部分宿主环境永不返回会卡死 crafting，超时放行（图已赋值）
        }
      } catch (e) {
        if (nextUrl && nextUrl.startsWith('blob:')) URL.revokeObjectURL(nextUrl);
        if (!hostEl || seq !== renderSeq) return;
        activeSlide?.classList.remove('loading');
        clearLoadingWaves();
        say(L('海报绘制失败，请重试', 'Failed to render poster'), 'err');
        return;
      }

      if (!hostEl || seq !== renderSeq) {
        if (nextUrl && nextUrl.startsWith('blob:')) URL.revokeObjectURL(nextUrl);
        return;
      }
      if (activeUrl && activeUrl.startsWith('blob:')) URL.revokeObjectURL(activeUrl);
      activeUrl = nextUrl;
      currentBlob = locked ? null : blob;
      if (hiEl) hiEl.classList.add('ready');
      activeSlide?.classList.remove('loading');
      clearLoadingWaves();
      setBusy(null);
    };

    const applyThumb = (id, url) => {
      const thumbEl = sh.querySelector(`[data-ar-thumb="${id}"]`);
      const slideEl = sh.querySelector(`[data-ar-tpl="${id}"]`);
      if (thumbEl && url) {
        thumbEl.src = url;
        thumbEl.classList.add('ready');
        slideEl?.classList.add('thumb-ready');
      }
      if (id === activeTplId) {
        slideEl?.classList.remove('loading');
        clearLoadingWaves();
      }
    };

    const renderThumbs = (ids) => {
      const seq = ++thumbSeq;
      const list = Array.isArray(ids) ? ids : [];
      if (!list.length || !R) return;
      const lockedIds = list.filter(isSlideLocked);
      const thumbOpts = (id) => ({
        hideMoney,
        storeUrl,
        assetBase: o.assetBase,
        thumbWidth: 540,
        proPreview: id ? isSlideLocked(id) : false,
        proPreviewIds: lockedIds,
        isCancelled: () => !hostEl || seq !== thumbSeq,
      });
      if (typeof R.drawAnnualThumbs === 'function') {
        Promise.resolve(
          R.drawAnnualThumbs(list, stats, thumbOpts(null), (id, url) => {
            if (hostEl && seq === thumbSeq) applyThumb(id, url);
          })
        ).catch(() => {});
      } else if (typeof R.drawAnnualThumb === 'function') {
        (async () => {
          for (const id of list) {
            if (!hostEl || seq !== thumbSeq) return;
            try {
              const url = await R.drawAnnualThumb(id, stats, thumbOpts(id));
              if (hostEl && seq === thumbSeq) applyThumb(id, url);
            } catch (_) {}
          }
        })();
      }
    };

    const selectByIndex = (nextIdx) => {
      const n = templates.length;
      if (!n) return;
      const wrapped = ((nextIdx % n) + n) % n;
      if (wrapped === activeIndex) return;
      activeIndex = wrapped;
      activeTplId = templates[activeIndex].id;
      syncCarousel();
      say('');
      syncCopy(false);
      renderPoster();
    };

    keyTarget = {
      isEditingText: () => sh.activeElement === txtEl || document.activeElement === txtEl,
      step: (delta) => selectByIndex(activeIndex + delta),
    };

    const stopXHotkeys = (ev) => {
      if (ev.key !== 'Escape') ev.stopPropagation();
    };
    txtEl.addEventListener('keydown', stopXHotkeys);
    txtEl.addEventListener('keypress', stopXHotkeys);
    txtEl.addEventListener('keyup', stopXHotkeys);
    txtEl.addEventListener('input', () => {
      textEdited = true;
      resetCopyBtn.hidden = false;
    });

    sh.addEventListener('click', (ev) => {
      const closeTarget = ev.target.closest?.('[data-ar-close]');
      if (closeTarget && (ev.target === closeTarget || closeTarget.classList.contains('ar-x'))) {
        close();
      }
    });

    let suppressSlideClick = false;
    let pointerStartX = null;
    let pointerId = null;
    let wheelTimer = null;

    if (carouselEl) {
      carouselEl.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.target.closest?.('.ar-nav') || ev.target.closest?.('[data-ar-act="unlock-pro"]')) return;
        pointerStartX = ev.clientX;
        pointerId = ev.pointerId;
      });
      carouselEl.addEventListener('pointermove', (ev) => {
        if (pointerStartX == null || ev.pointerId !== pointerId) return;
        const dx = ev.clientX - pointerStartX;
        if (Math.abs(dx) > 6) {
          carouselEl.classList.add('dragging');
          carouselEl.style.setProperty('--drag-x', `${Math.max(-140, Math.min(140, dx))}px`);
        }
      });
      const endDrag = (ev) => {
        if (pointerStartX == null || (ev.pointerId != null && ev.pointerId !== pointerId)) return;
        const dx = (ev.clientX ?? pointerStartX) - pointerStartX;
        pointerStartX = null;
        pointerId = null;
        carouselEl.classList.remove('dragging');
        carouselEl.style.removeProperty('--drag-x');
        if (Math.abs(dx) >= 36) {
          suppressSlideClick = true;
          setTimeout(() => { suppressSlideClick = false; }, 0);
          selectByIndex(activeIndex + (dx < 0 ? 1 : -1));
        }
      };
      carouselEl.addEventListener('pointerup', endDrag);
      carouselEl.addEventListener('pointercancel', endDrag);
      carouselEl.addEventListener('wheel', (ev) => {
        const dominantX = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : 0;
        if (Math.abs(dominantX) < 18) return;
        ev.preventDefault();
        if (wheelTimer) return;
        selectByIndex(activeIndex + (dominantX > 0 ? 1 : -1));
        wheelTimer = setTimeout(() => { wheelTimer = null; }, 240);
      }, { passive: false });
    }

    slides.forEach((slide, i) => {
      slide.addEventListener('click', (ev) => {
        if (suppressSlideClick || ev.target.closest?.('[data-ar-act="unlock-pro"]')) return;
        selectByIndex(i);
      });
    });

    const onProUnlocked = () => {
      if (!hostEl) return;
      proUnlocked = true;
      unlockingPro = false;
      sh.querySelectorAll('.ar-slide[data-pro-locked]').forEach((sEl) => {
        sEl.removeAttribute('data-pro-locked');
        sEl.classList.remove('thumb-ready');
        sEl.querySelector('.ar-thumb-img')?.classList.remove('ready');
        sEl.querySelector('.ar-hi-img')?.classList.remove('ready');
      });
      syncCarousel();
      syncCopy(true);
      say(L('Pro 已解锁，正在为你生成专属黑金全景战报！', 'Pro unlocked — crafting your personal Black-Gold report!'), 'ok');
      renderPoster().then(() => {
        if (hostEl && !isSlideLocked(activeTplId)) {
          say(L('Pro 已解锁，已为你生成专属黑金全景战报！', 'Pro unlocked — your personal Black-Gold report is ready!'), 'ok');
        }
      });
      renderThumbs(templates.filter((t) => t.proOnly).map((t) => t.id));
    };

    const handleUnlockPro = async (ev) => {
      ev?.stopPropagation?.();
      if (unlockingPro || !hostEl) return;
      const mbr = o.membership;
      if (!mbr || typeof mbr.verify !== 'function' || typeof mbr.open !== 'function') {
        say(L('请在主面板开通 X助手 Pro 会员后解锁此战报', 'Activate X助手 Pro in the main panel to unlock'), 'err');
        return;
      }
      const validFn = typeof o.valid === 'function' ? o.valid : () => Boolean(hostEl && hostEl.isConnected);
      unlockingPro = true;
      setBusy(busy);
      say(L('正在核验会员权益…', 'Checking Pro membership…'));
      try {
        const verified = await mbr.verify();
        if (!hostEl) return;
        if (verified === true && mbr.active?.()) {
          onProUnlocked();
          return;
        }
        if (verified !== false) {
          unlockingPro = false;
          setBusy(busy);
          say(L('暂时无法确认会员状态，请稍后重试', 'Could not verify membership. Please try again.'), 'err');
          return;
        }
        const dlg = mbr.open(validFn);
        if (!dlg) {
          unlockingPro = false;
          setBusy(busy);
          say(L('未能打开会员开通面板，请稍后重试', 'Could not open Pro panel. Please try again.'), 'err');
          return;
        }
        say(L('完成会员开通后将自动生成你的黑金战报…', 'Complete Pro activation to generate your report…'));
        await new Promise((resolve) => dlg.addEventListener('close', resolve, { once: true }));
        if (!hostEl) return;
        const postVerify = await mbr.verify();
        if (!hostEl) return;
        if (postVerify === true && mbr.active?.()) {
          onProUnlocked();
          return;
        }
        unlockingPro = false;
        setBusy(busy);
        say('');
      } catch (_) {
        if (!hostEl) return;
        unlockingPro = false;
        setBusy(busy);
        say(L('暂时无法确认会员状态，请稍后重试', 'Could not verify membership. Please try again.'), 'err');
      }
    };

    unlockBtns.forEach((btn) => btn.addEventListener('click', handleUnlockPro));

    sh.querySelectorAll('[data-ar-nav]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev?.stopPropagation?.();
        const delta = Number(btn.dataset.arNav) || 0;
        if (delta) selectByIndex(activeIndex + delta);
      });
    });

    sh.querySelectorAll('[data-ar-tone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTone = btn.dataset.arTone;
        if (!nextTone) return;
        activeTone = nextTone;
        sh.querySelectorAll('[data-ar-tone]').forEach((b) => {
          const on = b.dataset.arTone === activeTone;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        updateTail(true);
        syncCopy(true);
      });
    });

    privacyInput.addEventListener('change', () => {
      hideMoney = Boolean(privacyInput.checked);
      syncCopy(false);
      renderPoster();
      renderThumbs(templates.filter((t) => t.supportsHideMoney).map((t) => t.id));
    });

    resetCopyBtn.addEventListener('click', () => syncCopy(true));

    let copyTimer = null;
    copyBtn.addEventListener('click', async () => {
      const text = (txtEl.value || '').trim();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.classList.add('ok');
        copyBtn.textContent = L('已复制 ✓', 'Copied ✓');
      } catch (_) {
        copyBtn.textContent = L('复制失败', 'Failed');
      }
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (!hostEl) return;
        copyBtn.classList.remove('ok');
        copyBtn.textContent = L('复制文案', 'Copy text');
      }, 1800);
    });

    saveBtn.addEventListener('click', () => {
      if (busy || !currentBlob || !activeUrl) return;
      const a = document.createElement('a');
      a.href = activeUrl;
      a.download = `${L('X助手-2026年度报告', 'X助手-2026-Wrap')}-${activeTplId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      say(L('已保存到下载文件夹', 'Saved to Downloads'), 'ok');
    });

    const getPostText = () => (txtEl.value || '').trim() || C_.buildShareCopy(activeTplId, stats, {
      tone: activeTone, hideMoney, lang, storeUrl,
    });

    fillBtn.addEventListener('click', async () => {
      if (busy || !currentBlob || !S || typeof S.postToX !== 'function') return;
      setBusy('fill');
      say('');
      try {
        const r = await S.postToX(currentBlob, getPostText(), { autoPublish: false });
        if (!hostEl) return;
        if (r.ok || r.partial) {
          close();
          return;
        }
        setBusy(null);
        if (r.intent) {
          say(
            r.copied
              ? L('已打开发帖页，图片已复制，按 ⌘V / Ctrl+V 粘贴即可', 'Composer opened. Image copied — paste with ⌘V / Ctrl+V')
              : L('已打开发帖页，请手动添加图片', 'Composer opened. Please attach the image manually'),
            'err'
          );
        }
      } catch (_) {
        if (!hostEl) return;
        setBusy(null);
        say(L('打开发帖框失败，请稍后重试', 'Could not open X composer'), 'err');
      }
    });

    postBtn.addEventListener('click', async () => {
      if (busy || postLockedAfterNeedsCheck || !currentBlob || !S || typeof S.postToX !== 'function') return;
      setBusy('post');
      say(L('正在打开发帖框并填入图文…', 'Opening X composer and attaching card…'));
      try {
        const r = await S.postToX(currentBlob, getPostText(), {
          autoPublish: false, // round7 不自动代发，只填入发帖框
          isCancelled: () => !hostEl,
          onStatus: (stage) => {
            if (!hostEl) return;
            if (stage === 'waiting_publish_button') say(L('图文已填入，等待图片上传完成…', 'Attached, waiting for upload…'));
            else if (stage === 'submitting') say(L('正在提交发布到 X…', 'Publishing to X…'));
          },
        });
        if (!hostEl) return;
        if (r.ok) {
          setBusy('published');
          say(L('已填入发帖框，请审核后手动发布', 'Filled in composer — review and post manually'), 'ok');
          setTimeout(() => { if (hostEl) close(); }, 1200);
          return;
        }
        if (r.blocked && r.reason === 'composer_occupied') {
          setBusy(null);
          say(L('X 发帖框已有未发送内容，请先清空后再试', 'X composer already has a draft — clear it first'), 'err');
          return;
        }
        if (r.intent) {
          setBusy(null);
          say(
            r.copied
              ? L('当前页未找到发帖框，已打开发帖页并复制图片，请粘贴后发布', 'Opened compose page & copied image — paste to post')
              : L('当前页未找到发帖框，已打开发帖页，请手动添加图片', 'Opened compose page — attach image manually'),
            'err'
          );
          return;
        }
        if (r.needsCheck) {
          postLockedAfterNeedsCheck = true;
          setBusy(null);
          say(L('已触发发布但未确认回执，请到主页核对是否已发出', 'Submitted, awaiting confirmation — check your profile'), 'err');
          return;
        }
        if (r.publishFailed) {
          setBusy(null);
          say(r.detail ? L(`X 返回发布失败：${r.detail}`, `X publish failed: ${r.detail}`) : L('发布失败，请检查发帖框', 'Publish failed — check composer'), 'err');
          return;
        }
        setBusy(null);
        say(L('填入未完成，可改用「填入到 X」', 'Fill incomplete — try Fill in X'), 'err');
      } catch (_) {
        if (!hostEl) return;
        setBusy(null);
        say(L('填入失败，请改用「填入到 X」', 'Fill failed — try Fill in X'), 'err');
      }
    });

    syncCarousel();
    syncCopy(true);
    await renderPoster();
    renderThumbs(templates.map((t) => t.id));
  }

  const api = {
    MODAL_CSS,
    DIRECTOR_SPIRIT_SVG,
    open,
    close,
    isOpen,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportModal: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
