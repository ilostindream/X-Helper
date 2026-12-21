/* 本期收益到账揭晓动效弹窗（移植自 XGuru 0.1.24 content/payout-celebration.js，AGPL-3.0，mileson/xguru，保留署名）：
 * 1. showChecking：发薪窗口刷新加载期间展示轻量小精灵查收浮卡；
 * 2. open：确认新发薪记录落袋后居中弹出恭喜揭晓动画 + 预估差异对比 + 一键出图引导。
 * 适配：命名空间 XAM.payoutCelebration / 宿主 id xam-*；去 view.js 依赖（本地回退同口径）；
 * L(zh,en,ja) 补日文。数值/文案/动效/精灵 SVG 与原版一致。 */
(function (root) {
  'use strict';

  const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif';
  const SVG_FONT = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', Arial, sans-serif";

  let LANG = 'zh';
  const L = (zh, en, ja) => (LANG === 'en' ? en : LANG === 'ja' ? (ja != null ? ja : en) : zh);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmtMoney(n, digits) {
    if (n == null || !Number.isFinite(n)) return '—'; // 商店版 view.js:74 严格数值，字符串不强转
    const d = digits == null ? 2 : digits;
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtDay(d) {
    if (!d) return '—';
    const parts = String(d).split('-');
    return parts.length >= 3 ? `${parts[1].padStart(2, '0')}.${parts[2].padStart(2, '0')}` : String(d);
  }

  function fmtRange(from, to) {
    if (!from) return '';
    return to && to !== from ? `${fmtDay(from)}–${fmtDay(to)}` : fmtDay(from);
  }

  function isImeKey(ev) {
    return !!(ev && (ev.isComposing || ev.keyCode === 229));
  }

  /* ---------- 精雕多渐变小精灵矢量 SVG（DOM 与 Canvas 共用） ---------- */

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

  function renderCelebrationSpirit(mode, opts) {
    const o = opts || {};
    return spiritSvgMarkup(mode, { standalone: false, idPrefix: o.idPrefix || 'pc' });
  }

  function fmtCompactMoney(n) {
    if (n == null || !Number.isFinite(Number(n))) return '—';
    return '$' + Math.round(Number(n)).toLocaleString('en-US');
  }

  function buildSmoothPath(coords) {
    if (!coords || !coords.length) return '';
    if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(0, i - 1)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(coords.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(68, Math.max(16, p1.y + (p2.y - p0.y) / 6));
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(68, Math.max(16, p2.y - (p3.y - p1.y) / 6));
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function collectTrendPoints(payload, actual, payDate) {
    const p = payload || {};
    const byDate = new Map();
    const list = Array.isArray(p.recentPayouts) ? p.recentPayouts : [];
    for (const item of list) {
      if (!item || !item.date || !(Number(item.amount) > 0)) continue;
      byDate.set(String(item.date), Number(item.amount));
    }
    if (payDate && actual > 0) {
      byDate.set(String(payDate), Number(actual));
    } else if (p.payout && p.payout.date && Number(p.payout.amount) > 0) {
      byDate.set(String(p.payout.date), Number(p.payout.amount));
    }
    return [...byDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([date, amount]) => ({ date, amount }));
  }

  function renderTrendWaveHtml(payload, actual, payDate, status) {
    const pts = collectTrendPoints(payload, actual, payDate);
    if (pts.length < 2) return '';

    const latest = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    let streak = 0;
    for (let i = pts.length - 1; i > 0; i--) {
      if (pts[i].amount > pts[i - 1].amount) streak++;
      else break;
    }
    const pct = prev.amount > 0 ? Math.abs(((latest.amount - prev.amount) / prev.amount) * 100).toFixed(1) : '0.0';

    let badgeClass = 'flat';
    let badgeText = L('与上期持平', 'Flat vs last', '前回と同額');
    if (latest.amount > prev.amount + 0.005) {
      badgeClass = 'up';
      badgeText = streak >= 2
        ? L(`↗ 连续 ${streak + 1} 期上涨 (+${pct}%)`, `↗ ${streak + 1}-cycle streak (+${pct}%)`, `↗ ${streak + 1}期連続上昇 (+${pct}%)`)
        : L(`↑ 较上期 +${pct}%`, `↑ +${pct}% vs last`, `↑ 前回比 +${pct}%`);
    } else if (latest.amount < prev.amount - 0.005) {
      badgeClass = 'down';
      badgeText = L(`↓ 较上期 -${pct}%`, `↓ -${pct}% vs last`, `↓ 前回比 -${pct}%`);
    }

    const amounts = pts.map((pt) => pt.amount);
    const minA = Math.min(...amounts);
    const maxA = Math.max(...amounts);
    const span = maxA - minA;
    const pad = Math.max(span * 0.28, maxA * 0.12, 1);
    const lo = Math.max(0, minA - pad);
    const hi = maxA + pad * 0.38;
    const xStart = 30;
    const xEnd = 330;
    const stepX = (xEnd - xStart) / (pts.length - 1);
    const coords = pts.map((pt, idx) => ({
      date: pt.date,
      amount: pt.amount,
      x: xStart + idx * stepX,
      y: hi > lo ? 62 - ((pt.amount - lo) / (hi - lo)) * 38 : 42,
    }));

    const linePath = buildSmoothPath(coords);
    const first = coords[0];
    const last = coords[coords.length - 1];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} 70 L ${first.x.toFixed(1)} 70 Z`;

    const useMintAccent = status !== 'below' && latest.amount >= prev.amount;
    const accent = useMintAccent ? '#00ba7c' : '#1d9bf0';
    const strokeStart = '#1d9bf0';
    const strokeEnd = useMintAccent ? '#00ba7c' : '#38bdf8';
    const uid = `pc-tw-${status || 'std'}`;

    const nodesHtml = coords.map((pt, idx) => {
      const isLast = idx === coords.length - 1;
      const cx = pt.x.toFixed(1);
      const cy = pt.y.toFixed(1);
      const ly = Math.max(11, pt.y - (isLast ? 10 : 8)).toFixed(1);
      if (isLast) {
        return `<g class="pc-trend-peak">
          <circle class="pc-ripple pc-ripple-1" cx="${cx}" cy="${cy}" r="5" fill="none" stroke="${accent}" stroke-width="1.8"/>
          <circle class="pc-ripple pc-ripple-2" cx="${cx}" cy="${cy}" r="5" fill="none" stroke="${accent}" stroke-width="1.4"/>
          <circle cx="${cx}" cy="${cy}" r="6.2" fill="#ffffff" stroke="${accent}" stroke-width="2.4"/>
          <circle cx="${cx}" cy="${cy}" r="2.6" fill="${accent}"/>
          <text class="pc-trend-val latest" x="${cx}" y="${ly}" text-anchor="middle" fill="${accent}">${esc(fmtCompactMoney(pt.amount))}</text>
          <text class="pc-trend-day latest" x="${cx}" y="85" text-anchor="middle">${esc(fmtDay(pt.date))}</text>
        </g>`;
      }
      return `<g class="pc-trend-node" style="--i:${idx}">
        <circle cx="${cx}" cy="${cy}" r="3.4" fill="#ffffff" stroke="#1d9bf0" stroke-width="1.8"/>
        <text class="pc-trend-val" x="${cx}" y="${ly}" text-anchor="middle">${esc(fmtCompactMoney(pt.amount))}</text>
        <text class="pc-trend-day" x="${cx}" y="85" text-anchor="middle">${esc(fmtDay(pt.date))}</text>
      </g>`;
    }).join('');

    const title = L(`近 ${pts.length} 期收益趋势`, `Last ${pts.length} payout trend`, `直近${pts.length}期の収益推移`);

    return `<div class="pc-trend" data-pc-trend="1">
      <div class="pc-trend-hd">
        <span class="pc-trend-tt">${esc(title)}</span>
        <span class="pc-trend-badge ${badgeClass}">${esc(badgeText)}</span>
      </div>
      <svg class="pc-trend-svg" viewBox="0 0 360 92" preserveAspectRatio="none" role="img" aria-label="${esc(title)}">
        <defs>
          <linearGradient id="${uid}-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="${strokeStart}"/>
            <stop offset="100%" stop-color="${strokeEnd}"/>
          </linearGradient>
          <linearGradient id="${uid}-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0.02"/>
          </linearGradient>
          <clipPath id="${uid}-clip">
            <path d="${areaPath}"/>
          </clipPath>
        </defs>
        <line x1="20" y1="70" x2="340" y2="70" class="pc-trend-base"/>
        <g class="pc-trend-area-wrap">
          <path d="${areaPath}" fill="url(#${uid}-area)"/>
          <g clip-path="url(#${uid}-clip)">
            <path class="pc-wave-drift" d="M-120 44 Q-90 36 -60 44 T0 44 T60 44 T120 44 T180 44 T240 44 T300 44 T360 44 T420 44 T480 44 L480 74 L-120 74 Z" fill="${accent}" fill-opacity="0.14"/>
          </g>
        </g>
        <path class="pc-trend-line" pathLength="1" d="${linePath}" fill="none" stroke="url(#${uid}-stroke)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        ${nodesHtml}
      </svg>
    </div>`;
  }

  /* ---------- 纯字符串渲染（便于 Node 测试与 Shadow DOM 复用） ---------- */

  function renderCheckingHtml(opts) {
    const o = opts || {};
    LANG = o.lang === 'en' ? 'en' : o.lang === 'ja' ? 'ja' : 'zh';
    const text = L('正在查收本期收益…', 'Checking for your new payout…', '今期の収益を確認中…');
    const sub = o.payDate
      ? L(`预计 ${fmtDay(o.payDate)} 发放`, `Expected payout · ${fmtDay(o.payDate)}`, `${fmtDay(o.payDate)} 支払い予定`)
      : L('正在核对 X 创作者收益记录', 'Syncing X Creator Rewards', 'X クリエイター収益記録を確認中');
    return `<div class="pc-checking-wrap${o.dark ? ' dark' : ''}" role="status" aria-live="polite">
      <div class="pc-checking-card">
        <div class="pc-checking-spirit">${renderCelebrationSpirit('checking')}</div>
        <div class="pc-checking-copy">
          <div class="pc-checking-title">${esc(text)}</div>
          <div class="pc-checking-sub">${esc(sub)}</div>
        </div>
        <span class="pc-checking-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>
    </div>`;
  }

  function renderModalHtml(payload, opts) {
    const o = opts || {};
    LANG = o.lang === 'en' ? 'en' : o.lang === 'ja' ? 'ja' : 'zh';
    const p = payload || {};
    const v = p.variance || {};
    const actual = v.actual != null ? Number(v.actual) : (p.payout && Number(p.payout.amount)) || 0;
    const payDate = v.payDate || (p.payout && p.payout.date) || '';
    const status = v.status || 'no_estimate';
    const hasEst = v.estimated != null && Number.isFinite(Number(v.estimated)) && Number(v.estimated) > 0;
    const est = hasEst ? Number(v.estimated) : null;
    const delta = v.delta != null && Number.isFinite(Number(v.delta)) ? Number(v.delta) : null;
    const deltaPct = v.deltaPct != null && Number.isFinite(Number(v.deltaPct)) ? Number(v.deltaPct) : null;
    const isBelow = status === 'below';
    const isAbove = status === 'above';
    const spiritMode = isBelow ? 'calibrate' : 'celebrate';

    const pillDate = payDate
      ? L(`${fmtDay(payDate)} 本期收益已到账`, `${fmtDay(payDate)} Payout landed`, `${fmtDay(payDate)} 今期の収益が入金されました`)
      : L('本期收益已到账', 'Payout landed', '今期の収益が入金されました');
    const title = isBelow
      ? L('本期收益已出炉', 'Your payout has landed', '今期の収益が確定しました')
      : L('恭喜！本期收益已出炉', 'Congrats! Your payout is here', 'おめでとう！今期の収益が確定しました');

    let varianceHtml = '';
    if (hasEst && delta != null) {
      const absDiff = fmtMoney(Math.abs(delta));
      const absPct = deltaPct != null ? Math.abs(deltaPct * 100).toFixed(1) : '0.0';
      if (isAbove) {
        varianceHtml = `<div class="pc-var pc-var-above">↑ ${esc(L(`比预估多 ${absDiff} (+${absPct}%)`, `${absDiff} above estimate (+${absPct}%)`, `予想より ${absDiff} 多い (+${absPct}%)`))}</div>`;
      } else if (isBelow) {
        varianceHtml = `<div class="pc-var pc-var-below">↓ ${esc(L(`比预估少 ${absDiff} (-${absPct}%)`, `${absDiff} below estimate (-${absPct}%)`, `予想より ${absDiff} 少ない (-${absPct}%)`))}</div>`;
      } else {
        varianceHtml = `<div class="pc-var pc-var-match">✓ ${esc(L('与本期预估精准吻合', 'Right on your estimate', '予想とぴったり一致'))}</div>`;
      }
    }

    let compareHtml = '';
    if (hasEst) {
      let barHtml = '';
      if (isBelow) {
        const fillPct = Math.max(8, Math.min(97, Math.round((actual / est) * 100)));
        barHtml = `<div class="pc-bar-track is-below">
          <div class="pc-bar-fill pc-bar-blue" data-target-w="${fillPct}%" style="width:0%"></div>
          <span class="pc-bar-marker" aria-hidden="true"></span>
        </div>`;
      } else if (isAbove) {
        const extraPct = Math.max(24, Math.min(46, Math.round((delta / actual) * 100 * 1.65)));
        const basePct = 100 - extraPct;
        const overflowLabel = L(`+${fmtMoney(delta)} 超出`, `+${fmtMoney(delta)} extra`, `+${fmtMoney(delta)} 超過`);
        const tagRightPct = Math.max(0, Math.min(62, Math.round(extraPct / 2 - 14)));
        barHtml = `<div class="pc-bar-stage has-overflow">
          <div class="pc-overflow-tag" style="right:${tagRightPct}%">${esc(overflowLabel)}</div>
          <div class="pc-bar-track is-above">
            <div class="pc-bar-fill pc-bar-blue" data-target-w="${basePct}%" style="width:0%"></div><div class="pc-bar-fill pc-bar-mint" data-target-w="${extraPct}%" style="width:0%"></div>
          </div>
        </div>`;
      } else {
        barHtml = `<div class="pc-bar-track is-match">
          <div class="pc-bar-fill pc-bar-blue" data-target-w="100%" style="width:0%"></div>
        </div>`;
      }

      const rangeTxt = fmtRange(v.from, v.to);
      const rpmTxt = v.actualRpmV != null && Number.isFinite(v.actualRpmV)
        ? `$${Number(v.actualRpmV).toFixed(2)}`
        : null;
      let footHtml = '';
      if (isBelow) {
        footHtml = `<div class="pc-comp-foot is-calibrated"><span class="pc-ck" aria-hidden="true">✓</span><span>${esc(L('已按本期实发自动校准预估单价', 'Estimate rate auto-calibrated from this payout', '今回の実績で予想単価を自動校正しました'))}</span></div>`;
      } else {
        const parts = [];
        if (rangeTxt) parts.push(L(`计 ${rangeTxt} 曝光`, `Views ${rangeTxt}`, `${rangeTxt} のインプレッション`));
        if (rpmTxt) parts.push(L(`单价 ${rpmTxt}/千次蓝V`, `Rate ${rpmTxt}/1K verified`, `単価 ${rpmTxt}/認証1K回`));
        if (parts.length) {
          footHtml = `<div class="pc-comp-foot"><span>${esc(parts.join(' · '))}</span></div>`;
        }
      }

      compareHtml = `<div class="pc-comp">
        <div class="pc-comp-head">
          <div class="pc-comp-col">
            <span class="pc-comp-k">${esc(v.source === 'snapshot' ? L('发放前预估', 'Pre-payout forecast', '入金前の予想') : L('本期预估', 'Estimated', '今期の予想'))}</span>
            <strong class="pc-comp-v">${esc(fmtMoney(est))}</strong>
          </div>
          <div class="pc-comp-col right">
            <span class="pc-comp-k">${esc(L('实际到账', 'Actual payout', '実際の入金'))}</span>
            <strong class="pc-comp-v${isBelow ? '' : ' blue'}">${esc(fmtMoney(actual))}</strong>
          </div>
        </div>
        ${barHtml}
        ${footHtml}
      </div>`;
    }

    const trendHtml = renderTrendWaveHtml(p, actual, payDate, status);

    const shareLabel = L('生成收益分享图', 'Create share card', '収益シェア画像を作成');
    const detailLabel = L('查看详情', 'View details', '詳細を見る');
    const closeLabel = L('关闭', 'Close', '閉じる');

    return `<div class="pc-bd${o.dark ? ' dark' : ''}" data-pc-close="1">
      <canvas class="pc-fx-canvas" aria-hidden="true"></canvas>
      <div class="pc-intro" data-pc-intro="1" aria-hidden="true">
        <div class="pc-intro-spirit">${renderCelebrationSpirit(spiritMode, { idPrefix: 'pc-intro' })}</div>
      </div>
      <div class="pc-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-pc-stop="1">
        <button type="button" class="pc-close" data-pc-close="1" title="${esc(closeLabel)}" aria-label="${esc(closeLabel)}">✕</button>
        <div class="pc-stage">${renderCelebrationSpirit(spiritMode)}</div>
        <div class="pc-date-pill">${esc(pillDate)}</div>
        <h2 class="pc-title">${esc(title)}</h2>
        <div class="pc-hero-amt" data-pc-amt="${actual}" aria-label="${esc(fmtMoney(actual))}">${esc(fmtMoney(actual))}</div>
        ${varianceHtml}
        ${compareHtml}
        ${trendHtml}
        <div class="pc-actions">
          <button type="button" class="pc-btn primary" data-pc-act="share">${esc(shareLabel)}</button>
          <button type="button" class="pc-btn secondary" data-pc-act="details">${esc(detailLabel)}</button>
        </div>
        <div data-pc-footer></div>
      </div>
    </div>`;
  }

  /* ---------- 样式 ---------- */

  const CSS = `
@keyframes pc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes pc-pop { from { opacity: 0; transform: translateY(14px) scale(.94); } to { opacity: 1; transform: none; } }
@keyframes pc-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
@keyframes pc-blink { 0%,42%,46%,100% { transform: scaleY(1); } 44% { transform: scaleY(.08); } }
@keyframes pc-crown { 0%,100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-4px) rotate(5deg); } }
@keyframes pc-popper { 0%,100% { transform: rotate(0deg); } 30% { transform: translate(-3px, -3px) rotate(-10deg); } 60% { transform: translate(1px, -1px) rotate(5deg); } }
@keyframes pc-coin { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px) rotate(-5deg); } }
@keyframes pc-shimmer { 0% { transform: translateX(-110%); } 65%,100% { transform: translateX(160%); } }
@keyframes pc-tag-pop { from { opacity: 0; transform: translateY(5px) scale(.9); } to { opacity: 1; transform: none; } }
@keyframes pc-gear { to { transform: rotate(360deg); } }
@keyframes pc-spark { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.78); } }
@keyframes pc-cf-1 { 0% { opacity: 0; transform: translate(26px, 20px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(-8px, -14px) scale(1); } }
@keyframes pc-cf-2 { 0% { opacity: 0; transform: translate(26px, 6px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(-12px, 12px) rotate(-32deg) scale(1); } }
@keyframes pc-cf-3 { 0% { opacity: 0; transform: translate(-24px, 24px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(10px, -12px) scale(1); } }
@keyframes pc-cf-4 { 0% { opacity: 0; transform: translate(-24px, 4px) scale(.3); } 28% { opacity: 1; } 100% { opacity: 0; transform: translate(12px, 12px) rotate(28deg) scale(1); } }
@keyframes pc-dot { 0%,80%,100% { opacity: .28; transform: scale(.8); } 40% { opacity: 1; transform: scale(1.1); } }
@keyframes pc-amt-pop { 0% { transform: scale(.96); } 60% { transform: scale(1.04); } 100% { transform: none; } }
@keyframes pc-spirit-emerge {
  0% { opacity: 0; transform: scale(.06) translateY(28px); }
  36% { opacity: 1; transform: scale(1.22) translateY(-8px); }
  62% { opacity: 1; transform: scale(.96) translateY(2px); }
  82% { opacity: 1; transform: scale(1.05) translateY(-2px); }
  100% { opacity: 1; transform: scale(1) translateY(0); }
}
@keyframes pc-wave-drift {
  from { transform: translateX(0); }
  to { transform: translateX(-120px); }
}
@keyframes pc-ripple-out {
  0% { opacity: .82; transform: scale(1); }
  100% { opacity: 0; transform: scale(3.2); }
}

:host { font-family: ${FONT}; }
.pc-checking-wrap {
  position: fixed; top: 20px; left: 0; right: 0; z-index: 2147483590;
  display: flex; justify-content: center; pointer-events: none;
}
.pc-checking-card {
  display: inline-flex; align-items: center; gap: 10px; padding: 8px 16px 8px 10px;
  border-radius: 999px; background: rgba(255,255,255,.96); color: #0f1419;
  border: 1px solid rgba(29,155,240,.22); box-shadow: 0 12px 32px rgba(15,20,25,.14);
  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  animation: pc-pop .24s cubic-bezier(.2,.8,.2,1);
}
.pc-checking-wrap.dark .pc-checking-card {
  background: rgba(22,24,28,.94); color: #e7e9ea; border-color: rgba(29,155,240,.35);
  box-shadow: 0 14px 36px rgba(0,0,0,.48);
}
.pc-checking-spirit { width: 42px; height: 34px; flex: none; }
.pc-checking-spirit svg { width: 100%; height: 100%; display: block; overflow: visible; }
.pc-checking-copy { display: flex; flex-direction: column; gap: 1px; text-align: left; }
.pc-checking-title { font: 700 13px/1.25 ${FONT}; }
.pc-checking-sub { font: 500 11px/1.25 ${FONT}; color: #536471; }
.pc-checking-wrap.dark .pc-checking-sub { color: #8b98a5; }
.pc-checking-dots { display: inline-flex; align-items: center; gap: 4px; margin-left: 2px; }
.pc-checking-dots i { width: 5px; height: 5px; border-radius: 50%; background: #1d9bf0; display: block; animation: pc-dot 1.2s infinite ease-in-out; }
.pc-checking-dots i:nth-child(2) { animation-delay: .18s; }
.pc-checking-dots i:nth-child(3) { animation-delay: .36s; }

.pc-bd {
  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; padding: 18px;
  background: rgba(15, 20, 25, .36); -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
  animation: pc-fade .2s ease-out; font-family: ${FONT};
}
.pc-bd.dark { background: rgba(0, 0, 0, .6); }
.pc-fx-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 3;
}
.pc-intro {
  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
  pointer-events: none; z-index: 2; transition: opacity .22s ease, transform .22s cubic-bezier(.22, 1, .36, 1);
}
.pc-intro.is-exiting { opacity: 0; transform: scale(.74) translateY(-18px); }
.pc-intro-spirit {
  position: relative; z-index: 1; transform-origin: center;
  animation: pc-spirit-emerge .84s cubic-bezier(.18, 1.15, .32, 1) both;
}
.pc-intro-spirit .pc-spirit { width: 186px; height: 146px; }
.pc-modal {
  position: relative; width: min(440px, 100%); max-height: calc(100vh - 36px); overflow-y: auto;
  box-sizing: border-box; padding: 20px 22px 18px; border-radius: 24px;
  background: radial-gradient(110% 54% at 50% 0%, #eaf6ff 0%, #ffffff 58%);
  color: #0f1419; text-align: center;
  box-shadow: 0 24px 64px rgba(15, 20, 25, .24), 0 0 0 1px rgba(15, 20, 25, .06);
  transition: opacity .34s cubic-bezier(.22, 1, .36, 1), transform .42s cubic-bezier(.18, 1.14, .32, 1);
  z-index: 1;
}
.pc-modal.is-waiting {
  opacity: 0; transform: translateY(22px) scale(.86); pointer-events: none;
}
.pc-modal.is-revealed {
  opacity: 1; transform: none;
}
.pc-bd.dark .pc-modal {
  background: radial-gradient(110% 54% at 50% 0%, #152638 0%, #16181c 58%);
  color: #e7e9ea; box-shadow: 0 24px 64px rgba(0, 0, 0, .56), 0 0 0 1px #2f3336;
}
.pc-close {
  position: absolute; top: 14px; right: 14px; width: 32px; height: 32px; border-radius: 50%; border: 0;
  background: transparent; color: #536471; font-size: 16px; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; transition: background .15s, color .15s;
}
.pc-close:hover { background: rgba(15,20,25,.07); color: #0f1419; }
.pc-bd.dark .pc-close { color: #8b98a5; }
.pc-bd.dark .pc-close:hover { background: rgba(255,255,255,.1); color: #e7e9ea; }

.pc-stage { display: flex; justify-content: center; margin: 0 auto 2px; }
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

.pc-date-pill {
  display: inline-flex; align-items: center; justify-content: center;
  padding: 4px 12px; border-radius: 999px; background: rgba(29,155,240,.1); color: #1d9bf0;
  font: 700 12px/1.3 ${FONT};
}
.pc-bd.dark .pc-date-pill { background: rgba(29,155,240,.18); color: #60c2ff; }
.pc-title { margin: 8px 0 2px; font: 800 19px/1.28 ${FONT}; color: inherit; letter-spacing: -.01em; }
.pc-hero-amt {
  font: 800 38px/44px ${FONT}; font-variant-numeric: tabular-nums; letter-spacing: -.02em;
  color: inherit; margin: 2px 0 8px; height: 44px; display: flex; align-items: center; justify-content: center;
}
.pc-hero-amt.settled { animation: pc-amt-pop .28s cubic-bezier(.22, 1, .36, 1); }
.pc-sr-only {
  position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0;
}
.pc-od-wrap {
  display: inline-flex; align-items: center; justify-content: center; height: 44px; line-height: 44px;
  font-variant-numeric: tabular-nums;
}
.pc-od-sep { display: inline-block; height: 44px; line-height: 44px; }
.pc-od-col {
  display: inline-block; height: 44px; overflow: hidden; vertical-align: top;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0%, #000 12%, #000 88%, transparent 100%);
}
.pc-od-strip { display: flex; flex-direction: column; will-change: transform; transform: translateY(0); }
.pc-od-cell { display: block; height: 44px; line-height: 44px; text-align: center; }

.pc-var {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  padding: 4px 12px; border-radius: 999px; font: 700 12.5px/1.3 ${FONT}; margin-bottom: 10px;
}
.pc-var-above { background: #e6f9f1; color: #009965; }
.pc-var-below { background: #fff1f2; color: #e11d48; }
.pc-var-match { background: #e8f5fe; color: #1d9bf0; }
.pc-bd.dark .pc-var-above { background: rgba(0,186,124,.18); color: #34d399; }
.pc-bd.dark .pc-var-below { background: rgba(244,63,94,.16); color: #fb7185; }
.pc-bd.dark .pc-var-match { background: rgba(29,155,240,.2); color: #60c2ff; }

.pc-comp {
  background: #f7fafc; border: 1px solid #e5ecf1; border-radius: 15px;
  padding: 11px 14px; margin: 2px 0 10px; text-align: left;
}
.pc-bd.dark .pc-comp { background: #202327; border-color: #2f3336; }
.pc-comp-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.pc-comp-col { display: flex; flex-direction: column; gap: 2px; }
.pc-comp-col.right { text-align: right; }
.pc-comp-k { font: 600 12px/1.3 ${FONT}; color: #536471; }
.pc-bd.dark .pc-comp-k { color: #8b98a5; }
.pc-comp-v { font: 800 17px/1.25 ${FONT}; font-variant-numeric: tabular-nums; color: inherit; }
.pc-comp-v.blue { color: #1d9bf0; }

.pc-bar-stage { position: relative; padding-top: 28px; }
.pc-overflow-tag {
  position: absolute; top: 0; display: inline-flex; align-items: center;
  padding: 3px 10px; border-radius: 999px;
  background: linear-gradient(135deg, #00ba7c, #059669); color: #fff;
  font: 800 11px/1.25 ${FONT}; font-variant-numeric: tabular-nums; white-space: nowrap;
  box-shadow: 0 4px 12px rgba(0, 186, 124, .34);
  animation: pc-tag-pop .4s .28s cubic-bezier(.22, 1, .36, 1) both;
}
.pc-overflow-tag::after {
  content: ''; position: absolute; left: 50%; bottom: -4px; transform: translateX(-50%) rotate(45deg);
  width: 8px; height: 8px; background: #059669; border-radius: 1px;
}
.pc-bar-track {
  position: relative; height: 14px; border-radius: 999px; background: #e5ecf1; overflow: visible;
  display: flex; align-items: stretch;
}
.pc-bd.dark .pc-bar-track { background: #2f3336; }
.pc-bar-fill { height: 100%; transition: width .62s cubic-bezier(.22, 1, .36, 1); }
.pc-bar-blue { background: #1d9bf0; border-radius: 999px 0 0 999px; }
.pc-bar-track.is-below .pc-bar-blue,
.pc-bar-track.is-match .pc-bar-blue { border-radius: 999px; }
.pc-bar-mint {
  position: relative; overflow: hidden; box-sizing: border-box;
  background: linear-gradient(90deg, #00ba7c, #1ee2a1);
  border-left: 2.5px solid #ffffff; border-radius: 0 999px 999px 0;
  box-shadow: 0 0 14px rgba(0, 186, 124, .48);
}
.pc-bar-mint::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,.55), transparent);
  animation: pc-shimmer 2.4s .7s ease-in-out infinite;
}
.pc-bar-marker {
  position: absolute; right: 2px; top: 0; bottom: 0; width: 0;
  border-right: 2px dashed rgba(83, 100, 113, .55); pointer-events: none;
}

.pc-comp-foot {
  margin-top: 9px; font: 500 12px/1.35 ${FONT}; color: #536471;
  display: flex; align-items: center; gap: 6px;
}
.pc-bd.dark .pc-comp-foot { color: #8b98a5; }
.pc-comp-foot.is-calibrated .pc-ck { color: #009965; font-weight: 800; }
.pc-bd.dark .pc-comp-foot.is-calibrated .pc-ck { color: #34d399; }

.pc-trend {
  background: #f7fafc; border: 1px solid #e5ecf1; border-radius: 15px;
  padding: 10px 14px 8px; margin: 0 0 14px; text-align: left;
}
.pc-bd.dark .pc-trend { background: #202327; border-color: #2f3336; }
.pc-trend-hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.pc-trend-tt { font: 700 12px/1.3 ${FONT}; color: #536471; }
.pc-bd.dark .pc-trend-tt { color: #8b98a5; }
.pc-trend-badge {
  display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px;
  font: 700 11px/1.3 ${FONT}; font-variant-numeric: tabular-nums;
}
.pc-trend-badge.up { background: #e6f9f1; color: #009965; }
.pc-trend-badge.down { background: #e8f5fe; color: #1d9bf0; }
.pc-trend-badge.flat { background: #eef2f6; color: #536471; }
.pc-bd.dark .pc-trend-badge.up { background: rgba(0,186,124,.18); color: #34d399; }
.pc-bd.dark .pc-trend-badge.down { background: rgba(29,155,240,.2); color: #60c2ff; }
.pc-bd.dark .pc-trend-badge.flat { background: rgba(255,255,255,.1); color: #8b98a5; }

.pc-trend-svg { width: 100%; height: 90px; display: block; overflow: visible; }
.pc-trend-base { stroke: #e5ecf1; stroke-width: 1; }
.pc-bd.dark .pc-trend-base { stroke: #2f3336; }
.pc-trend-area-wrap {
  clip-path: inset(0 100% 0 0); transition: clip-path .95s cubic-bezier(.22, 1, .36, 1);
}
.pc-trend.is-active .pc-trend-area-wrap { clip-path: inset(0 0 0 0); }
.pc-trend-line {
  stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset .95s cubic-bezier(.22, 1, .36, 1);
}
.pc-trend.is-active .pc-trend-line { stroke-dashoffset: 0; }
.pc-trend-node, .pc-trend-peak { opacity: 0; transition: opacity .3s ease; }
.pc-trend.is-active .pc-trend-node { opacity: 1; transition-delay: calc(.18s + var(--i, 0) * .09s); }
.pc-trend.is-active .pc-trend-peak { opacity: 1; transition-delay: .65s; }
.pc-trend-val { font: 600 9.5px/1 ${FONT}; font-variant-numeric: tabular-nums; fill: #536471; }
.pc-bd.dark .pc-trend-val { fill: #9ba6b2; }
.pc-trend-val.latest { font-weight: 800; font-size: 10.5px; }
.pc-trend-day { font: 500 9.5px/1 ${FONT}; font-variant-numeric: tabular-nums; fill: #8b98a5; }
.pc-trend-day.latest { font-weight: 700; fill: #0f1419; }
.pc-bd.dark .pc-trend-day.latest { fill: #e7e9ea; }
.pc-ripple { transform-box: fill-box; transform-origin: center; }

@media (prefers-reduced-motion: no-preference) {
  .pc-trend.is-active .pc-wave-drift { animation: pc-wave-drift 3.4s linear infinite; }
  .pc-trend.is-active .pc-ripple-1 { animation: pc-ripple-out 2.1s ease-out infinite; }
  .pc-trend.is-active .pc-ripple-2 { animation: pc-ripple-out 2.1s .9s ease-out infinite; }
}

.pc-actions { display: flex; align-items: center; gap: 10px; margin-top: 4px; }
.pc-btn {
  flex: 1; height: 42px; padding: 0 16px; border-radius: 999px; cursor: pointer;
  font: 700 14px/1 ${FONT}; display: inline-flex; align-items: center; justify-content: center;
  transition: background .15s, transform .1s, box-shadow .15s; white-space: nowrap;
}
.pc-btn:active { transform: scale(.97); }
.pc-btn.primary { border: 0; background: #1d9bf0; color: #fff; box-shadow: 0 6px 16px rgba(29,155,240,.32); }
.pc-btn.primary:hover { background: #1a8cd8; }
.pc-btn.secondary { border: 1px solid #cfd9de; background: #fff; color: #0f1419; }
.pc-btn.secondary:hover { background: #f2f4f5; }
.pc-bd.dark .pc-btn.secondary { border-color: #536471; background: transparent; color: #e7e9ea; }
.pc-bd.dark .pc-btn.secondary:hover { background: rgba(255,255,255,.08); }

@media (prefers-reduced-motion: reduce) {
  .pc-checking-card, .pc-bd, .pc-modal, .pc-bob, .pc-eyes, .pc-crown, .pc-popper, .pc-coin,
  .pc-gear, .pc-sp, .pc-cf, .pc-checking-dots i, .pc-hero-amt.settled, .pc-overflow-tag, .pc-bar-mint::after,
  .pc-intro-spirit, .pc-wave-drift, .pc-ripple { animation: none !important; }
  .pc-bar-fill, .pc-trend-area-wrap, .pc-trend-line, .pc-trend-node, .pc-trend-peak, .pc-od-strip { transition: none !important; }
}
`;

  /* ---------- DOM 挂载与动画控制 ---------- */

  let checkingEl = null;
  let hostEl = null;
  let prevOverflow = null;
  let activeOnClose = null;
  let activeRaf = 0;
  let fxRaf = 0;
  let activeTimers = [];

  function trackTimeout(fn, ms) {
    const id = setTimeout(() => {
      activeTimers = activeTimers.filter((t) => t !== id);
      fn();
    }, ms);
    activeTimers.push(id);
    return id;
  }

  function clearMotionHandles() {
    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = 0;
    }
    if (fxRaf) {
      cancelAnimationFrame(fxRaf);
      fxRaf = 0;
    }
    for (const id of activeTimers) clearTimeout(id);
    activeTimers = [];
  }

  function hideChecking() {
    if (!checkingEl) return;
    checkingEl.remove();
    checkingEl = null;
  }

  function showChecking(opts) {
    if (typeof document === 'undefined' || hostEl) return;
    hideChecking();
    checkingEl = document.createElement('div');
    checkingEl.id = 'xam-payout-checking';
    checkingEl.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483585;';
    const sh = checkingEl.attachShadow({ mode: 'open' });
    sh.innerHTML = `<style>${CSS}</style>${renderCheckingHtml(opts)}`;
    (document.documentElement || document.body).appendChild(checkingEl);
  }

  function close(reason) {
    clearMotionHandles();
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
    if (ev.key === 'Escape' && ev.isTrusted !== false && !ev.defaultPrevented && !isImeKey(ev)) { // 合成 Esc 不关收益庆祝（商店版 main.js:9400-9404 全局 Esc 守卫同口径）
      ev.stopPropagation();
      if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
      close({ action: 'escape' });
    }
  }

  function drawStarShape(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const na = a + Math.PI / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(na) * (r * 0.36), Math.sin(na) * (r * 0.36));
    }
    ctx.closePath();
    ctx.fill();
  }

  function startConfettiCanvas(canvas, opts) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const isBelow = !!(opts && opts.isBelow);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = isBelow
      ? ['#1d9bf0', '#38bdf8', '#9be8ff', '#fbbf24']
      : ['#1d9bf0', '#38bdf8', '#00ba7c', '#10b981', '#fbbf24', '#ffbf00', '#fb7185', '#a855f7'];
    const particles = [];

    function emitBurst(x, y, count, speedMin, speedMax, upBias) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.36;
        const speed = speedMin + Math.random() * (speedMax - speedMin);
        const shapeRoll = i % 4;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - upBias,
          gravity: isBelow ? 0.08 : 0.24 + Math.random() * 0.1,
          drag: 0.976,
          size: isBelow ? 3.5 + Math.random() * 3.5 : 5 + Math.random() * 6,
          color: palette[i % palette.length],
          shape: shapeRoll === 0 ? 'ribbon' : shapeRoll === 1 ? 'circle' : shapeRoll === 2 ? 'star' : 'diamond',
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.22,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 0.08 + Math.random() * 0.14,
          life: 0,
          maxLife: isBelow ? 78 + Math.random() * 24 : 96 + Math.random() * 44,
        });
      }
    }

    const cx = vw * 0.5;
    const cy = vh * 0.5 - 18;
    trackTimeout(() => {
      if (!hostEl) return;
      if (isBelow) emitBurst(cx, cy, 18, 2.2, 6.2, 2.4);
      else emitBurst(cx, cy, 64, 4.5, 13.5, 5.2);
    }, isBelow ? 240 : 320);

    if (!isBelow) {
      trackTimeout(() => {
        if (!hostEl) return;
        emitBurst(cx - 185, cy - 90, 16, 3.6, 9.4, 4.2);
        emitBurst(cx + 185, cy - 90, 16, 3.6, 9.4, 4.2);
      }, 920);
    }

    let idleTicks = 0;
    const tick = () => {
      if (!hostEl) {
        fxRaf = 0;
        return;
      }
      ctx.clearRect(0, 0, vw, vh);

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life++;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.vx *= pt.drag;
        pt.vy = pt.vy * pt.drag + pt.gravity;
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.rot += pt.vRot;
        pt.tilt += pt.vTilt;

        const fadeStart = pt.maxLife * 0.65;
        const alpha = pt.life > fadeStart ? Math.max(0, 1 - (pt.life - fadeStart) / (pt.maxLife - fadeStart)) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.scale(1, Math.max(0.24, Math.abs(Math.cos(pt.tilt))));
        ctx.fillStyle = pt.color;
        if (pt.shape === 'ribbon') {
          ctx.fillRect(-pt.size * 0.6, -pt.size * 0.28, pt.size * 1.2, pt.size * 0.56);
        } else if (pt.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, pt.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.shape === 'star') {
          drawStarShape(ctx, pt.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -pt.size * 0.55);
          ctx.lineTo(pt.size * 0.42, 0);
          ctx.lineTo(0, pt.size * 0.55);
          ctx.lineTo(-pt.size * 0.42, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      if (particles.length === 0) idleTicks++;
      else idleTicks = 0;

      if (idleTicks < 180) fxRaf = requestAnimationFrame(tick);
      else fxRaf = 0;
    };
    fxRaf = requestAnimationFrame(tick);
  }

  function animateHeroAmount(el, target) {
    if (!el || !(target > 0)) return;
    const formatted = fmtMoney(target);
    const reduced = typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof requestAnimationFrame !== 'function') {
      el.textContent = formatted;
      el.dataset.pcSettled = '1';
      return;
    }

    let digitIdx = 0;
    const colsHtml = [];
    for (const ch of formatted) {
      if (ch >= '0' && ch <= '9') {
        const d = Number(ch);
        const turns = 1 + Math.min(3, Math.floor(digitIdx * 0.65));
        const steps = turns * 10 + d;
        let cells = '';
        for (let k = 0; k <= steps; k++) {
          cells += `<span class="pc-od-cell">${k % 10}</span>`;
        }
        colsHtml.push(`<span class="pc-od-col"><span class="pc-od-strip" data-idx="${digitIdx}" data-steps="${steps}">${cells}</span></span>`);
        digitIdx++;
      } else {
        colsHtml.push(`<span class="pc-od-sep">${esc(ch)}</span>`);
      }
    }

    el.innerHTML = `<span class="pc-sr-only">${esc(formatted)}</span><span class="pc-od-wrap" aria-hidden="true">${colsHtml.join('')}</span>`;
    const strips = el.querySelectorAll('.pc-od-strip');
    const maxDelay = digitIdx > 0 ? 1100 + (digitIdx - 1) * 160 : 400;

    activeRaf = requestAnimationFrame(() => {
      if (!hostEl || el.dataset.pcSettled === '1') return;
      activeRaf = requestAnimationFrame(() => {
        activeRaf = 0;
        if (!hostEl || el.dataset.pcSettled === '1') return;
        strips.forEach((strip) => {
          const idx = Number(strip.dataset.idx || 0);
          const steps = Number(strip.dataset.steps || 0);
          const dur = 1100 + idx * 115;
          const delay = idx * 45;
          strip.style.transition = `transform ${dur}ms cubic-bezier(.14, .96, .24, 1) ${delay}ms`;
          strip.style.transform = `translateY(-${steps * 44}px)`;
        });
      });
    });

    trackTimeout(() => {
      if (!hostEl || el.dataset.pcSettled === '1') return;
      el.dataset.pcSettled = '1';
      el.classList.add('settled');
    }, maxDelay + 80);
  }

  // 0.1.30 payout-feedback 接入点（原版 registerFooter/mountFooter 同口径）：
  // payload.forecast 存在时把反馈表单挂到 data-pc-footer 槽。
  let mountFooter;
  function registerFooter(render) {
    mountFooter = render;
  }


  // 0.1.30 mount(markup,styles,opts) 抽出（open/openHistory 共用宿主）
  function mount(markup, styles, opts) {
    if (typeof document === 'undefined') return null;
    hideChecking();
    close({ action: 'replaced' });
    const o = opts || {};
    activeOnClose = typeof o.onClose === 'function' ? o.onClose : null;
    hostEl = document.createElement('div');
    hostEl.id = 'xam-payout-celebration';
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

  function open(payload, opts) {
    if (typeof document === 'undefined') return;
    const o = opts || {};
    const sh = mount(renderModalHtml(payload, o), '', o);
    if (!sh) return;
    if (payload && payload.forecast && mountFooter) mountFooter(sh.querySelector('[data-pc-footer]'), payload.forecast, o);

    sh.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // 合成 click 不关庆祝/不触发分享图/详情（open shadow 页面可达；原版 payout-celebration.js:1104 同漏，Esc 已按 main.js:9402 守卫，此处同口径补）
      const target = ev.target;
      if (!target || !target.closest) return;
      const actBtn = target.closest('[data-pc-act]');
      if (actBtn) {
        const act = actBtn.dataset.pcAct;
        if (act === 'share') {
          activeOnClose = null;
          close({ action: 'share' });
          if (typeof o.onShare === 'function') o.onShare(payload);
        } else if (act === 'details') {
          close({ action: 'details' });
        }
        return;
      }
      const closeBtn = target.closest('[data-pc-close]');
      if (closeBtn && (closeBtn.classList.contains('pc-close') || target === closeBtn)) {
        close({ action: 'dismiss' });
      }
    });

    const modalEl = sh.querySelector('.pc-modal');
    const introEl = sh.querySelector('[data-pc-intro]');
    const fxCanvas = sh.querySelector('.pc-fx-canvas');
    const amtEl = sh.querySelector('[data-pc-amt]');
    const targetAmt = Number(amtEl?.dataset?.pcAmt);
    const fills = sh.querySelectorAll('.pc-bar-fill[data-target-w]');
    const trendEl = sh.querySelector('[data-pc-trend]');
    const isBelow = payload && payload.variance && payload.variance.status === 'below';
    const applyBars = () => {
      fills.forEach((f) => { f.style.width = f.dataset.targetW; });
    };
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      if (introEl) introEl.style.display = 'none';
      if (modalEl) modalEl.classList.add('is-revealed');
      animateHeroAmount(amtEl, targetAmt);
      applyBars();
      if (trendEl) trendEl.classList.add('is-active');
      return;
    }

    if (modalEl) modalEl.classList.add('is-waiting');
    startConfettiCanvas(fxCanvas, { isBelow });

    const introMs = isBelow ? 560 : 920;
    trackTimeout(() => {
      if (!hostEl) return;
      if (introEl) introEl.classList.add('is-exiting');
      if (modalEl) {
        modalEl.classList.remove('is-waiting');
        modalEl.classList.add('is-revealed');
      }
      trackTimeout(() => { if (introEl) introEl.style.display = 'none'; }, 240);
      trackTimeout(() => { if (hostEl) animateHeroAmount(amtEl, targetAmt); }, 60);
      trackTimeout(() => { if (hostEl) applyBars(); }, 260);
      trackTimeout(() => { if (hostEl && trendEl) trendEl.classList.add('is-active'); }, 440);
    }, introMs);
  }

  // 0.1.30 openHistory/HISTORY_CSS 逐字照搬
  const HISTORY_CSS = `
.pc-history { width: min(640px, 100%); text-align: left; }
.pc-history h2 { margin: 0 40px 16px 0; }
.pc-history-controls { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.pc-history-controls span { margin-left:auto; font-size:12px; }
.pc-history button[data-count] { border:1px solid #8999a6; border-radius:999px; padding:5px 10px; background:none; color:inherit; cursor:pointer; }
.pc-history button[aria-pressed=true] { background:#137fc4; color:white; border-color:#137fc4; }
.pc-history-chart { margin:16px 0; }
.pc-history-chart svg { display:block; width:100%; color:inherit; }
.pc-history-table { overflow-x:auto; }
.pc-history table { width:100%; border-collapse:collapse; font-size:13px; white-space:nowrap; }
.pc-history td,.pc-history th { border-bottom:1px solid #8999a655; padding:8px; text-align:left; }
.pc-history p { font-size:12px; }
`;

  function openHistory(records, opts = {}) {
    const t = (zh, en) => opts.lang === 'en' ? en : zh;
    const title = t('预测偏差', 'Forecast accuracy');
    const shut = t('关闭', 'Close');
    const sh = mount(`<div class="pc-bd${opts.dark ? ' dark' : ''}">
      <section class="pc-modal pc-history" role="dialog" aria-modal="true" aria-label="${title}">
        <button type="button" class="pc-close" aria-label="${shut}">✕</button><h2>${title}</h2>
        <div class="pc-history-controls">${[3, 6, 12].map(n => `<button type="button" data-count="${n}">${t(`近 ${n} 期`, `Last ${n}`)}</button>`).join('')}<span></span></div>
        <div data-history-body></div>
        <p>${t('仅统计有发放前预估的期次', 'Only periods with a pre-payout forecast are included.')}</p>
      </section></div>`, HISTORY_CSS, opts);
    const controls = sh.querySelector('.pc-history-controls');
    const body = sh.querySelector('[data-history-body]');
    const paint = count => {
      const rows = records.slice(0, count);
      controls.querySelectorAll('[data-count]').forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.count) === count)));
      controls.querySelector('span').textContent = t(`${rows.length} 期可对照`, `${rows.length} comparable payouts`);
      if (!rows.length) {
        body.textContent = t('暂无可对照的发放记录', 'No comparable payouts yet.');
        return;
      }
      const points = [...rows].reverse();
      const peak = Math.max(.01, ...points.map(row => Math.abs(row.deltaPct ?? 0)));
      const xy = points.map((row, i) => row.deltaPct == null ? null : [
        32 + i * (496 / Math.max(1, points.length - 1)), 98 - Math.abs(row.deltaPct) / peak * 65,
      ]);
      const path = xy.map((p, i) => p ? `${i && xy[i - 1] ? 'L' : 'M'}${p.join(' ')}` : '').join(' ');
      body.innerHTML = `<div class="pc-history-chart"><b>${t('偏差幅度', 'Error magnitude')}</b>
        <svg viewBox="0 0 560 126" role="img" aria-label="${t('逐期偏差趋势', 'Forecast error trend')}">
        <path d="M32 98H528" stroke="currentColor" opacity=".22"/>
        <path d="${path}" stroke="#1d9bf0" stroke-width="2" fill="none"/>
        ${points.map((row, i) => {
          const x = 32 + i * (496 / Math.max(1, points.length - 1));
          const y = xy[i]?.[1];
          return `${y == null ? '' : `<circle cx="${x}" cy="${y}" r="4" fill="#1d9bf0"><title>${esc(row.date)} · ${(Math.abs(row.deltaPct) * 100).toFixed(1)}%</title></circle>${points.length <= 6 ? `<text x="${x}" y="${y - 8}" text-anchor="middle" font-size="12" fill="currentColor">${(Math.abs(row.deltaPct) * 100).toFixed(1)}%</text>` : ''}`}
            ${points.length <= 6 || i % 2 === 0 || i === points.length - 1 ? `<text x="${x}" y="120" text-anchor="middle" font-size="11" fill="currentColor">${esc(row.date.slice(5))}</text>` : ''}`;
        }).join('')}</svg></div>
        <div class="pc-history-table"><table><thead><tr>${[t('发放日', 'Date'), t('发放前预估', 'Forecast'), t('实际到账', 'Actual'), title].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(row => {
          const direction = row.delta > 0 ? t('偏低', 'Low') : row.delta < 0 ? t('偏高', 'High') : t('吻合', 'Match');
          const error = row.delta ? `${direction} ${fmtMoney(Math.abs(row.delta))}` : direction;
          const percent = row.deltaPct == null ? ' —' : ` · ${(Math.abs(row.deltaPct) * 100).toFixed(1)}%`;
          return `<tr><td>${esc(row.date)}</td><td>${fmtMoney(row.estimated)}</td><td>${fmtMoney(row.actual)}</td><td>${error}${percent}</td></tr>
          ${mountFooter ? '<tr><td colspan="4" data-history-footer></td></tr>' : ''}`;
        }).join('')}</tbody></table></div>`;
      body.querySelectorAll('[data-history-footer]').forEach((slot, i) => mountFooter(slot, rows[i], { ...opts, compact: true }));
    };
    controls.addEventListener('click', e => {
      if (e.target.dataset.count) paint(Number(e.target.dataset.count));
    });
    sh.querySelector('.pc-close').addEventListener('click', () => close());
    sh.querySelector('.pc-close').focus();
    paint(3);
  }

  function isOpen() {
    return !!(hostEl && hostEl.isConnected);
  }

  const api = {
    spiritSvgMarkup,
    renderCheckingHtml,
    renderModalHtml,
    renderCelebrationSpirit,
    showChecking,
    hideChecking,
    open,
    openHistory,
    registerFooter,
    close,
    isOpen,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.payoutCelebration = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
