/* 对齐 XGuru 0.1.29 src/store/annual-report/peek.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告左侧探出挂件：
 * 1. 锚定在 X助手 主面板左外缘中上部，向左侧弹性探出（peek out to the left）；
 * 2. 呈现蓝V小精灵探头、双爪举着「2026 年度报告」倾斜发光迷你卡片；
 * 3. 智能避让左下角的 #xam-update-peek 更新挂件，点击即刻打开年度报告弹窗。
 */
(function (root) {
  'use strict';

  const PORTAL_ID = 'xam-annual-peek';

  const CLOUD_LOBES = [
    [114, 44, 32],
    [144, 64, 27],
    [151, 95, 28],
    [129, 114, 25],
    [96, 114, 25],
    [77, 56, 29],
    [73, 92, 26],
    [112, 82, 34],
  ];
  const cloudCircles = CLOUD_LOBES.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join('');
  const SPARKLE_PATH = 'M0-13.5 Q2.8-2.8 12.8 0 Q2.8 2.8 0 13.5 Q-2.8 2.8-12.8 0 Q-2.8-2.8 0-13.5 Z';

  const esc = (s) => String(s == null ? '' : s).replace(/[\u202A-\u202E\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const PEEK_CSS = `
:host { all: initial; }
.ap-wrap {
  --bg: #ffffff;
  --fg: #0f1419;
  --mute: #536471;
  --blue: #1d9bf0;
  --gold: #f59e0b;
  --card-rim: #c4d5e6;
  --card-inner: #e4edf6;
  --mini-shadow: 0 10px 26px rgba(18, 42, 70, .2);
  font: 13px/1.4 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", Roboto, sans-serif;
  color: var(--fg);
}
.ap-wrap.dark {
  --bg: #16181c;
  --fg: #e7e9ea;
  --mute: #8b98a5;
  --card-rim: #3a4756;
  --card-inner: #28313c;
  --mini-shadow: 0 12px 28px rgba(0, 0, 0, .62);
}
.ap-anchor {
  position: fixed;
  pointer-events: auto;
  transform-origin: right center;
}
.ap-shell {
  position: relative;
  width: 196px;
  height: 152px;
}
.ap-anchor:not(.ap-narrow) .ap-shell {
  left: 6px;
}
@media (prefers-reduced-motion: no-preference) {
  .ap-anchor.ap-enter .ap-shell {
    animation: ap-peek-left .46s cubic-bezier(.22, 1.24, .36, 1) both;
  }
  @keyframes ap-peek-left {
    0% { opacity: 0; transform: translateX(30px) scale(.9); }
    100% { opacity: 1; transform: translateX(0) scale(1); }
  }
  .ap-spirit-bob {
    animation: ap-float 4.2s ease-in-out infinite;
    transform-origin: 112px 92px;
  }
  @keyframes ap-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-2.5px); }
  }
  .ap-star-pulse {
    animation: ap-twinkle 2.6s ease-in-out infinite;
    transform-box: fill-box;
    transform-origin: center;
  }
  @keyframes ap-twinkle {
    0%, 100% { transform: scale(1) rotate(0deg); opacity: .95; }
    50% { transform: scale(1.16) rotate(10deg); opacity: 1; }
  }
}
.ap-btn {
  position: relative;
  display: block;
  width: 196px;
  height: 152px;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  user-select: none;
  text-align: left;
  overflow: visible;
  transition: transform .22s cubic-bezier(.22, 1, .36, 1);
}
.ap-btn:hover, .ap-btn:focus-visible {
  transform: translateX(-5px);
  outline: none;
}
.ap-spirit-svg {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 196px;
  height: 152px;
  overflow: visible;
  filter: drop-shadow(0 8px 18px rgba(24, 128, 224, .22));
}
.ap-card {
  position: absolute;
  left: 10px;
  top: 43px;
  z-index: 2;
  width: 86px;
  box-sizing: border-box;
  padding: 7px 6px 8px;
  border-radius: 14px;
  background: var(--bg);
  border: 2px solid var(--card-rim);
  box-shadow: var(--mini-shadow);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  transform: rotate(-10deg);
  transition: transform .22s cubic-bezier(.22, 1, .36, 1), box-shadow .22s ease;
}
.ap-card::before {
  content: "";
  position: absolute;
  inset: 3.5px;
  border-radius: 10px;
  border: 1.5px solid var(--card-inner);
  pointer-events: none;
}
.ap-btn:hover .ap-card,
.ap-btn:focus-visible .ap-card {
  transform: rotate(-5.5deg) translateY(-2px);
}
.ap-yr {
  position: relative;
  z-index: 1;
  font-size: 16px;
  font-weight: 900;
  line-height: 1.05;
  letter-spacing: -.02em;
  background: linear-gradient(135deg, #f59e0b 0%, #eab308 48%, #d97706 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.ap-wrap.dark .ap-yr {
  background: linear-gradient(135deg, #fef08a 0%, #facc15 52%, #f59e0b 100%);
  -webkit-background-clip: text;
  background-clip: text;
  filter: drop-shadow(0 1px 4px rgba(250, 204, 21, .32));
}
.ap-title {
  position: relative;
  z-index: 1;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--fg);
  white-space: nowrap;
}
.ap-pill {
  position: relative;
  z-index: 1;
  margin-top: 1px;
  padding: 2px 8px;
  border-radius: 999px;
  background: linear-gradient(135deg, #1d9bf0, #0284c7);
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.25;
  white-space: nowrap;
}
.ap-paws {
  position: absolute;
  inset: 0;
  z-index: 3;
  width: 196px;
  height: 152px;
  pointer-events: none;
}
.ap-close {
  position: absolute;
  left: 2px;
  top: 28px;
  z-index: 5;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--card-rim);
  background: var(--bg);
  color: var(--mute);
  font: 700 12px/1 sans-serif;
  display: grid;
  place-items: center;
  cursor: pointer;
  opacity: 0;
  transform: scale(.86);
  transition: opacity .16s ease, transform .16s ease, color .16s ease;
  box-shadow: 0 2px 8px rgba(0, 0, 0, .14);
}
.ap-shell:hover .ap-close,
.ap-shell:focus-within .ap-close,
.ap-close:focus-visible {
  opacity: 1;
  transform: scale(1);
}
.ap-close:hover {
  color: var(--fg);
  border-color: var(--blue);
}
`;

  function spiritMarkup() {
    return `<svg class="ap-spirit-svg" viewBox="0 0 185 145" aria-hidden="true">
      <defs>
        <linearGradient id="ap-fill" x1="18%" y1="6%" x2="84%" y2="92%">
          <stop offset="0%" stop-color="#22a1f6"/>
          <stop offset="60%" stop-color="#1893ee"/>
          <stop offset="100%" stop-color="#1489e6"/>
        </linearGradient>
        <linearGradient id="ap-star" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stop-color="#ffe45e"/>
          <stop offset="100%" stop-color="#ffb014"/>
        </linearGradient>
        <clipPath id="ap-clip">${cloudCircles}</clipPath>
      </defs>
      <g transform="translate(152 24) scale(1.0)">
        <g class="ap-star-pulse">
          <path d="${SPARKLE_PATH}" fill="url(#ap-star)" stroke="#f59e0b" stroke-width="1.2" stroke-linejoin="round"/>
        </g>
      </g>
      <g class="ap-spirit-bob">
        <g clip-path="url(#ap-clip)">
          <rect x="44" y="8" width="140" height="136" fill="url(#ap-fill)"/>
          <ellipse cx="114" cy="40" rx="28" ry="12" fill="#ffffff" opacity=".2"/>
          <ellipse cx="114" cy="130" rx="48" ry="14" fill="#0969be" opacity=".22"/>
        </g>
        <!-- 小贝雷帽点缀 -->
        <ellipse cx="104" cy="24" rx="18" ry="8" transform="rotate(-14 104 24)" fill="#7c3aed"/>
        <circle cx="100" cy="15" r="3.5" fill="#8b5cf6"/>
        <rect fill="#ffffff" x="103" y="54" width="10" height="20" rx="5" transform="rotate(-4 108 64)"/>
        <rect fill="#ffffff" x="125" y="54" width="10" height="20" rx="5" transform="rotate(4 130 64)"/>
        <path d="M 106 83 Q 119 92 132 82" fill="none" stroke="#ffffff" stroke-width="4.6" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  function pawsMarkup() {
    return `<svg class="ap-paws" viewBox="0 0 185 145" aria-hidden="true">
      <defs>
        <linearGradient id="ap-paw-r" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#249ff4"/>
          <stop offset="78%" stop-color="#229bf2"/>
          <stop offset="100%" stop-color="#229bf2" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <ellipse cx="12" cy="96" rx="8.2" ry="10" transform="rotate(-10 12 96)" fill="#24a0f5" stroke="#1686e0" stroke-width="1.4"/>
      <path d="M 122 93 C 109 93, 98 88, 88 90 C 78 92, 77 105, 87 108 C 97 111, 110 111, 122 112 Z" fill="url(#ap-paw-r)"/>
    </svg>`;
  }

  function renderHtml(opts) {
    const lang = opts?.lang === 'en' ? 'en' : 'zh';
    const year = opts?.year || '2026';
    const pill = opts?.pill || (lang === 'en' ? 'Your Wrap' : '查看报告');
    const title = lang === 'en' ? 'Year Review' : '年度报告';
    const aria = lang === 'en' ? `Open ${year} X Year in Review` : `打开 ${year} X 年度报告`;
    const closeAria = lang === 'en' ? 'Hide 2026 report shortcut' : '暂时收起年度报告挂件';

    return `<div class="ap-shell">
      <button type="button" class="ap-btn" data-ap-act="open" aria-label="${esc(aria)}">
        ${spiritMarkup()}
        <div class="ap-card">
          <span class="ap-yr">${esc(year)}</span>
          <span class="ap-title">${esc(title)}</span>
          <span class="ap-pill">${esc(pill)}</span>
        </div>
        ${pawsMarkup()}
      </button>
      <button type="button" class="ap-close" data-ap-act="dismiss" aria-label="${esc(closeAria)}" title="${esc(closeAria)}">×</button>
    </div>`;
  }

  function computeAnchorPlacement(panelRect, viewport, elSize, updateRect) {
    const vw = viewport?.width || 1280;
    const vh = viewport?.height || 800;
    const elW = elSize?.width || 196;
    const elH = elSize?.height || 152;

    const narrow = panelRect.left < elW + 14;
    const rightPx = narrow
      ? Math.max(12, Math.round(vw - panelRect.right + 12))
      : Math.round(vw - panelRect.left);

    let topPx = Math.round(Math.max(12, Math.min(vh - elH - 12, panelRect.top + 82)));
    if (updateRect && updateRect.width > 0 && updateRect.height > 0) {
      const minGap = 12;
      if (topPx + elH + minGap > updateRect.top) {
        topPx = Math.round(Math.max(12, updateRect.top - elH - minGap));
      }
    }
    return { narrow, rightPx, topPx };
  }

  function createController(handlers) {
    const cb = handlers || {};
    let portal = null;
    let shadow = null;
    let wrap = null;
    let anchor = null;
    let lastKey = '';
    let hasEntered = false;

    function ensurePortal() {
      if (portal && portal.isConnected) return true;
      if (typeof document === 'undefined' || !document.documentElement) return false;
      portal = document.getElementById(PORTAL_ID);
      if (!portal) {
        portal = document.createElement('div');
        portal.id = PORTAL_ID;
        portal.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483385;pointer-events:none;display:none;';
        shadow = portal.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = PEEK_CSS;
        wrap = document.createElement('div');
        wrap.className = 'ap-wrap';
        anchor = document.createElement('div');
        anchor.className = 'ap-anchor';
        wrap.appendChild(anchor);
        shadow.appendChild(style);
        shadow.appendChild(wrap);
        wrap.addEventListener('click', (ev) => {
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-ap-act]') : null;
          if (!btn) return;
          ev.stopPropagation();
          const act = btn.getAttribute('data-ap-act');
          if (act === 'open') cb.onOpen?.();
          else if (act === 'dismiss') cb.onDismiss?.();
        });
        document.documentElement.appendChild(portal);
      } else {
        shadow = portal.shadowRoot;
        wrap = shadow?.querySelector('.ap-wrap') || null;
        anchor = shadow?.querySelector('.ap-anchor') || null;
      }
      return Boolean(portal && shadow && wrap && anchor);
    }

    function hide() {
      if (portal) portal.style.display = 'none';
      if (anchor) anchor.classList.remove('ap-enter');
      hasEntered = false;
    }

    function reposition(hostEl) {
      if (!portal || portal.style.display === 'none' || !anchor) return;
      if (typeof window === 'undefined') return;
      const targetEl = hostEl && hostEl.isConnected
        ? (hostEl.shadowRoot?.querySelector?.('.card') || hostEl)
        : null;
      const rect = targetEl && typeof targetEl.getBoundingClientRect === 'function'
        ? targetEl.getBoundingClientRect()
        : null;
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        portal.style.display = 'none';
        return;
      }
      const updatePortal = document.getElementById('xam-update-peek');
      const updateAnchor = updatePortal && updatePortal.style.display !== 'none'
        ? updatePortal.shadowRoot?.querySelector?.('.up-anchor')
        : null;
      const updateRect = updateAnchor && typeof updateAnchor.getBoundingClientRect === 'function'
        ? updateAnchor.getBoundingClientRect()
        : null;

      const pos = computeAnchorPlacement(
        rect,
        { width: window.innerWidth || 1280, height: window.innerHeight || 800 },
        { width: anchor.offsetWidth || 196, height: anchor.offsetHeight || 152 },
        updateRect
      );
      anchor.classList.toggle('ap-narrow', pos.narrow);
      anchor.style.right = pos.rightPx + 'px';
      anchor.style.top = pos.topPx + 'px';
      anchor.style.left = 'auto';
      anchor.style.bottom = 'auto';
    }

    function sync(opts) {
      const o = opts || {};
      if (!o.visible) {
        hide();
        return;
      }
      if (!ensurePortal()) return;
      const lang = o.lang === 'en' ? 'en' : 'zh';
      wrap.className = 'ap-wrap' + (o.dark ? ' dark' : '');
      const key = `${lang}|${o.year || '2026'}|${o.pill || ''}`;
      if (key !== lastKey) {
        anchor.innerHTML = renderHtml({ lang, year: o.year, pill: o.pill });
        lastKey = key;
      }
      if (!hasEntered) {
        anchor.classList.remove('ap-enter');
        void anchor.offsetWidth;
        anchor.classList.add('ap-enter');
        hasEntered = true;
      }
      portal.style.display = '';
      reposition(o.hostEl);
    }

    return {
      sync,
      reposition,
      hide,
      getPortal: () => portal,
    };
  }

  const api = {
    PORTAL_ID,
    PEEK_CSS,
    renderHtml,
    computeAnchorPlacement,
    createController,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportPeek: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
