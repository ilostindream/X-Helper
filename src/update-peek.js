/* X助手 · 版本更新左侧探出挂件（对齐 XGuru 商店版 0.1.26
 * src/content/update-peek.js，UI/动效/位置数值照搬；适配：命名空间
 * XP.updatePeek→XAM.updatePeek、PORTAL_ID xguru-→xam-、文案补 ja、
 * 锚点卡片选择器 .card→.xwb-card）
 * 文件末尾附扩展更新后刷新提示 toast：对齐原版 view.js renderToast +
 * main.js showToast + styles.js .xguru-toast 数值，文案品牌换 X助手，
 * 触发判定对齐 store/telemetry/errors.js contextInvalidated。
 *
 * 插件版本更新左侧探出挂件（公共 UI 组件）：
 * 复用独立顶层 fixed Shadow DOM 锚定在主面板左缘下方，
 * 还原蓝V小精灵探头举卡（peek）与完整更新卡片（card）双形态及亮/暗主题。
 */
(function (root) {
  'use strict';

  const PORTAL_ID = 'xam-update-peek';
  // 依据效果图轮廓拟合的 8 圆胖云朵并集（基准坐标系云朵占 x: 47..179, y: 12..139，宽高约 132×127）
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
  const cloudCirclesMarkup = (dx) => CLOUD_LOBES.map(
    ([cx, cy, r]) => `<circle cx="${cx + (dx || 0)}" cy="${cy}" r="${r}"/>`
  ).join('');
  const SPARKLE_PATH = 'M0-13.5 Q2.8-2.8 12.8 0 Q2.8 2.8 0 13.5 Q-2.8 2.8-12.8 0 Q-2.8-2.8 0-13.5 Z';

  const esc = (s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const PEEK_STYLES = `
:host { all: initial; overflow-wrap:anywhere; } /* 第十六轮 A 文本 */
/* 第三十二轮 D：滚动期暂停呼吸/漂浮/闪烁（settings 中央滚动状态经
 * 继承变量 --xam-scroll-anim 穿透 shadow；静止态 running 不变） */
.up-wrap *, .up-wrap *::before, .up-wrap *::after { animation-play-state: var(--xam-scroll-anim, running); }
/* 第三十三轮 B：展开入场动画不暂停（冻在 both 首帧会让卡片不可见）；常驻呼吸/漂浮/闪烁照常暂停 */
.up-wrap :is(.up-card,.up-mini-ghost,.up-card-head,.up-card-notes,.up-card-actions,.up-card-foot) { animation-play-state: running; }
.up-wrap {
  --bg: #ffffff;
  --fg: #0f1419;
  --mute: #536471;
  --line: #e2e9ef;
  --soft: #eff3f4;
  --soft-hover: #e2e8ec;
  --blue: #1d9bf0;
  --blue-hover: #1a8cd8;
  --blue-pill-bg: #e7f4fd;
  --blue-pill-fg: #1d9bf0;
  --card-rim: #c4d5e6;
  --card-inner-rim: #e4edf6;
  --shadow: 0 14px 34px rgba(15, 20, 25, .14), 0 0 0 1px var(--line);
  --mini-shadow: 0 10px 24px rgba(18, 42, 70, .18);
  font: 13px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  color: var(--fg);
}
.up-wrap.dark {
  --bg: #16181c;
  --fg: #e7e9ea;
  --mute: #8b98a5;
  --line: #2f3336;
  --soft: #202327;
  --soft-hover: #2c3036;
  --blue-pill-bg: rgba(29, 155, 240, .18);
  --blue-pill-fg: #5ec1ff;
  --card-rim: #3a4756;
  --card-inner-rim: #28313c;
  --shadow: 0 16px 36px rgba(0, 0, 0, .62), 0 0 0 1px var(--line);
  --mini-shadow: 0 12px 26px rgba(0, 0, 0, .58);
}
button {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  padding: 0;
  margin: 0;
  cursor: pointer;
}
.up-anchor {
  position: fixed;
  pointer-events: auto;
  transform-origin: right bottom;
  transition: transform .24s cubic-bezier(.22, 1, .36, 1), opacity .2s ease;
}
.up-anchor.is-hidden {
  opacity: 0;
  pointer-events: none;
  transform: translateX(16px) scale(.96);
}

/* ---------- 态 1：完整大尺寸胖云朵怀抱倾斜双框迷你卡（100% 复刻 spirit_upgrade_mascot） ---------- */
.up-peek {
  position: relative;
  display: block;
  width: 192px;
  height: 150px;
  margin-right: 0;
  padding: 0;
  cursor: pointer;
  user-select: none;
  background: transparent;
}
.up-anchor:not(.up-narrow) .up-peek {
  left: 6px;
}
.up-peek-spirit {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 192px;
  height: 150px;
  filter: drop-shadow(0 8px 18px rgba(24, 128, 224, .2));
  transition: transform .24s cubic-bezier(.22, 1, .36, 1);
}
.up-peek:hover .up-peek-spirit {
  transform: translateY(-1px);
}
.up-peek-card {
  position: absolute;
  left: 13px;
  top: 47px;
  z-index: 2;
  width: 80px;
  box-sizing: border-box;
  padding: 8px 6px 9px;
  border-radius: 13px;
  background: var(--bg);
  border: 2px solid var(--card-rim);
  box-shadow: var(--xam-scroll-shadow, var(--mini-shadow));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2.5px;
  transform: rotate(-10.5deg);
  transition: transform .24s cubic-bezier(.22, 1, .36, 1), box-shadow .24s ease;
}
.up-peek-card::before {
  content: "";
  position: absolute;
  inset: 3.5px;
  border-radius: 9px;
  border: 1.5px solid var(--card-inner-rim);
  pointer-events: none;
}
.up-peek:hover .up-peek-card,
.up-peek:focus-visible .up-peek-card {
  transform: rotate(-6deg) translateY(-2px);
}
.up-rocket {
  position: relative;
  z-index: 1;
  width: 22px;
  height: 24px;
  display: block;
}
.up-peek-title {
  position: relative;
  z-index: 1;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.18;
  letter-spacing: -.01em;
  color: var(--fg);
  white-space: nowrap;
}
.up-peek-ver {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--blue);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.up-peek-paws {
  position: absolute;
  inset: 0;
  z-index: 3;
  width: 192px;
  height: 150px;
  pointer-events: none;
  transition: transform .24s cubic-bezier(.22, 1, .36, 1);
}
.up-peek:hover .up-peek-paws,
.up-peek:focus-visible .up-peek-paws {
  transform: translateY(-1px);
}

/* ---------- 态 2：展开更新卡 + 侧边栏探头胖云朵（100% 复刻 spirit_upgrade_sidebar_peek） ---------- */
.up-expanded {
  position: relative;
  display: inline-flex;
  align-items: flex-end;
  gap: 0;
}
.up-anchor:not(.up-narrow) .up-expanded {
  left: 30px;
}
.up-mini-ghost {
  display: none;
  position: absolute;
  right: 134px;
  bottom: 18px;
  z-index: 4;
  width: 78px;
  height: 90px;
  box-sizing: border-box;
  border-radius: 13px;
  background: var(--bg);
  border: 2px solid var(--card-rim);
  box-shadow: var(--xam-scroll-shadow, var(--mini-shadow));
  pointer-events: none;
}
.up-mini-ghost::before {
  content: "";
  position: absolute;
  inset: 3.5px;
  border-radius: 9px;
  border: 1.5px solid var(--card-inner-rim);
}
.up-mini-ghost::after {
  content: "";
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 14px;
  height: 15px;
  border-radius: 999px;
  background: var(--blue);
  opacity: .72;
}
.up-card {
  position: relative;
  z-index: 2;
  width: 256px;
  max-width: calc(100vw - 104px);
  box-sizing: border-box;
  padding: 16px 17px 14px;
  border-radius: 18px;
  background: var(--bg);
  box-shadow: var(--xam-scroll-shadow, var(--shadow)); /* 第三十四轮 B：滚动期阴影降级 */
  margin-right: 0;
}
.up-card::after {
  content: "";
  position: absolute;
  right: -6px;
  bottom: 50px;
  width: 12px;
  height: 12px;
  background: var(--bg);
  border-top: 1px solid var(--line);
  border-right: 1px solid var(--line);
  transform: rotate(45deg);
}
.up-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.up-card-title {
  font-size: 15px;
  font-weight: 800;
  line-height: 1.25;
  color: var(--fg);
  white-space: nowrap;
}
.up-card-ver {
  display: inline-flex;
  align-items: center;
  padding: 2.5px 9px;
  border-radius: 999px;
  background: var(--blue-pill-bg);
  color: var(--blue-pill-fg);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.up-card-notes {
  list-style: none;
  margin: 11px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 5.5px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--fg);
}
.up-card-notes li {
  display: flex;
  align-items: flex-start;
  gap: 7.5px;
}
.up-card-notes li::before {
  content: "";
  width: 4.5px;
  height: 4.5px;
  border-radius: 50%;
  background: var(--fg);
  opacity: .76;
  margin-top: 7px;
  flex: none;
}
.up-card-actions {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 14px;
}
.up-btn-primary {
  flex: 1;
  min-width: 0;
  height: 35px;
  padding: 0 15px;
  border-radius: 999px;
  background: var(--blue);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  transition: background-color .15s ease, transform .12s ease;
}
.up-btn-primary:hover {
  background: var(--blue-hover);
}
.up-btn-primary:active {
  transform: scale(.98);
}
.up-btn-secondary {
  height: 35px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--soft);
  color: var(--fg);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  transition: background-color .15s ease;
}
.up-btn-secondary:hover {
  background: var(--soft-hover);
}
.up-card-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 7px;
}
.up-btn-ignore {
  font-size: 11px;
  color: var(--mute);
  line-height: 1.2;
}
.up-btn-ignore:hover {
  color: var(--fg);
  text-decoration: underline;
}
.up-peek-spirit svg,
.up-card-spirit svg {
  overflow: visible;
}
.up-card-spirit {
  position: relative;
  z-index: 3;
  width: 136px;
  height: 127px;
  flex: none;
  margin-right: 0;
  margin-bottom: -4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 8px 18px rgba(24, 128, 224, .22));
  transition: transform .18s ease;
}
.up-card-spirit:hover {
  transform: translateX(-2px);
}

/* 窄屏降级：左侧空间不足时收回面板边角内侧避免裁切 */
.up-anchor.up-narrow .up-card::after {
  display: none;
}
.up-anchor.up-narrow .up-peek-spirit svg,
.up-card-spirit svg {
  overflow: visible;
}
.up-card-spirit {
  margin-right: 0;
}
.up-anchor.up-narrow .up-edge-clipped {
  clip-path: none;
}

@media (prefers-reduced-motion: no-preference) {
  .up-sparkle {
    transform-box: fill-box;
    transform-origin: center;
    animation: up-twinkle 2.2s ease-in-out infinite;
  }
  .up-sparkle-hop {
    transform-box: fill-box;
    transform-origin: center;
  }
  .up-eyes {
    transform-box: fill-box;
    transform-origin: center;
    animation: up-idle-blink 5.6s 1.8s ease-in-out infinite;
  }
  .up-body-anim {
    transform-box: fill-box;
    transform-origin: 55% 65%;
  }
  .up-handrail-paw {
    transform-box: fill-box;
    transform-origin: 18% 68%;
  }
  .up-card-spirit .up-body-anim {
    animation: up-card-breathe 3.6s ease-in-out infinite;
  }
  .up-peek {
    animation: up-float 3.2s ease-in-out infinite;
  }

  /* A. 拿牌子 -> 扒扶手展开卡片（up-from-peek） */
  .up-from-peek .up-mini-ghost {
    display: block;
    animation: up-ghost-morph .24s cubic-bezier(.22, 1, .36, 1) both;
  }
  .up-from-peek .up-card {
    transform-origin: calc(100% + 14px) calc(100% - 56px);
    animation: up-card-bloom .38s .04s cubic-bezier(.22, 1.15, .36, 1) both;
  }
  .up-from-peek .up-card-head { animation: up-fade-up .24s .1s ease-out both; }
  .up-from-peek .up-card-notes { animation: up-fade-up .24s .14s ease-out both; }
  .up-from-peek .up-card-actions { animation: up-fade-up .24s .18s ease-out both; }
  .up-from-peek .up-card-foot { animation: up-fade-up .22s .21s ease-out both; }
  .up-from-peek .up-peek-spirit svg,
.up-card-spirit svg {
  overflow: visible;
}
.up-card-spirit {
    transform-origin: 68% 82%;
    animation: up-spirit-to-rail .42s cubic-bezier(.22, 1.22, .36, 1) both;
  }
  .up-from-peek .up-handrail-paw {
    animation: up-paw-reach .36s .11s cubic-bezier(.22, 1.24, .36, 1) both;
  }
  .up-from-peek .up-sparkle-hop {
    animation: up-star-hop-to-card .46s cubic-bezier(.25, 1, .35, 1) both;
  }
  .up-from-peek .up-eyes {
    animation: up-wink-blink .46s ease-in-out both;
  }

  /* B. 扒扶手收起 -> 重新抱回迷你牌子（up-from-card） */
  .up-from-card .up-peek-spirit {
    transform-origin: 72% 80%;
    animation: up-spirit-from-rail .4s cubic-bezier(.22, 1.2, .36, 1) both;
  }
  .up-from-card .up-peek-card {
    animation: up-card-flip-out .42s cubic-bezier(.22, 1.18, .36, 1) both;
  }
  .up-from-card .up-peek-paws {
    transform-origin: 65% 75%;
    animation: up-paws-hug .32s .1s cubic-bezier(.22, 1.2, .36, 1) both;
  }
  .up-from-card .up-sparkle-hop {
    animation: up-star-hop-to-peek .44s cubic-bezier(.25, 1, .35, 1) both;
  }
  .up-from-card .up-eyes {
    animation: up-wink-blink .44s ease-in-out both;
  }

  /* C. 从底栏蓝点/收起态探出卡片（up-from-dot）与首次举牌出场（up-from-init） */
  .up-from-dot .up-peek-spirit svg,
.up-card-spirit svg {
  overflow: visible;
}
.up-card-spirit {
    transform-origin: 85% 80%;
    animation: up-spirit-emerge .38s cubic-bezier(.22, 1.18, .36, 1) both;
  }
  .up-from-dot .up-handrail-paw {
    animation: up-paw-reach .32s .09s cubic-bezier(.22, 1.24, .36, 1) both;
  }
  .up-from-dot .up-card {
    transform-origin: calc(100% + 14px) calc(100% - 56px);
    animation: up-card-bloom .38s .05s cubic-bezier(.22, 1.12, .36, 1) both;
  }
  .up-from-dot .up-sparkle-hop {
    animation: up-star-pop .34s .12s cubic-bezier(.22, 1.28, .36, 1) both;
  }
  .up-from-init .up-peek-spirit {
    transform-origin: 82% 82%;
    animation: up-spirit-emerge .36s cubic-bezier(.22, 1.18, .36, 1) both;
  }
  .up-from-init .up-peek-card {
    animation: up-card-flip-out .38s .04s cubic-bezier(.22, 1.15, .36, 1) both;
  }
  .up-from-init .up-peek-paws {
    transform-origin: 65% 75%;
    animation: up-paws-hug .3s .09s cubic-bezier(.22, 1.2, .36, 1) both;
  }
}
@keyframes up-twinkle {
  0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; }
  50% { transform: scale(.8) rotate(10deg); opacity: .78; }
}
@keyframes up-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2px); }
}
@keyframes up-card-breathe {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-1.5px); }
}
@keyframes up-idle-blink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(.12); }
}
@keyframes up-wink-blink {
  0%, 10% { transform: scaleY(1); }
  22% { transform: scaleY(.1); }
  36%, 100% { transform: scaleY(1); }
}
@keyframes up-ghost-morph {
  0% { opacity: .94; transform: rotate(-10.5deg) scale(1); }
  45% { opacity: .62; transform: rotate(-3deg) translate(-28px, -12px) scale(1.14); }
  100% { opacity: 0; transform: rotate(0deg) translate(-64px, -18px) scale(1.3); }
}
@keyframes up-card-bloom {
  0% { opacity: 0; transform: rotate(-5deg) scale(.28, .42); }
  58% { opacity: 1; transform: rotate(.5deg) scale(1.025, 1.02); }
  100% { opacity: 1; transform: rotate(0deg) scale(1, 1); }
}
@keyframes up-fade-up {
  0% { opacity: 0; transform: translateY(6px); }
  100% { opacity: 1; transform: translateY(0); }
}
@keyframes up-spirit-to-rail {
  0% { transform: translateX(-22px) translateY(4px) rotate(11deg) scale(1.05, .94); }
  56% { transform: translateX(2px) translateY(-2px) rotate(-2deg) scale(.98, 1.02); }
  100% { transform: translateX(0) translateY(0) rotate(0deg) scale(1, 1); }
}
@keyframes up-paw-reach {
  0% { opacity: .88; transform: translate(-22px, 6px) rotate(18deg) scaleX(.7); }
  58% { opacity: 1; transform: translate(3px, -2.5px) rotate(-4deg) scaleX(1.05); }
  100% { opacity: 1; transform: translate(0, 0) rotate(0deg) scaleX(1); }
}
@keyframes up-star-hop-to-card {
  0% { transform: translate(66px, -4px) scale(.46) rotate(-38deg); opacity: .78; }
  48% { transform: translate(26px, -16px) scale(1.16) rotate(12deg); opacity: 1; }
  100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
}
@keyframes up-spirit-from-rail {
  0% { transform: translateX(16px) translateY(-2px) rotate(-10deg) scale(.95, 1.05); }
  58% { transform: translateX(-2px) translateY(1px) rotate(2deg) scale(1.03, .98); }
  100% { transform: translateX(0) translateY(0) rotate(0deg) scale(1, 1); }
}
@keyframes up-card-flip-out {
  0% { opacity: 0; transform: translate(26px, 6px) rotate(4deg) scale(.58); }
  62% { opacity: 1; transform: translate(-2px, -2px) rotate(-13deg) scale(1.04); }
  100% { opacity: 1; transform: translate(0, 0) rotate(-10.5deg) scale(1); }
}
@keyframes up-paws-hug {
  0% { opacity: 0; transform: translateX(18px) scale(.86); }
  60% { opacity: 1; transform: translateX(-2px) scale(1.03); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}
@keyframes up-star-hop-to-peek {
  0% { transform: translate(-86px, -6px) scale(.48) rotate(36deg); opacity: .75; }
  50% { transform: translate(-36px, -22px) scale(1.15) rotate(-10deg); opacity: 1; }
  100% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
}
@keyframes up-spirit-emerge {
  0% { opacity: 0; transform: translateX(36px) scale(.88); }
  60% { opacity: 1; transform: translateX(-3px) scale(1.02); }
  100% { opacity: 1; transform: translateX(0) scale(1); }
}
@keyframes up-star-pop {
  0% { opacity: 0; transform: scale(.2) rotate(-25deg); }
  65% { opacity: 1; transform: scale(1.18) rotate(8deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}
`;

  function rocketSvgMarkup() {
    return `<svg class="up-rocket" viewBox="0 0 28 30" aria-hidden="true">
      <defs>
        <linearGradient id="up-rkt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffe45e"/>
          <stop offset="55%" stop-color="#ffb627"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
      <path d="M9.4 13.8 5.2 17.4c-.5.4-.3 1.2.4 1.3l4.1.6v-5.5Zm9.2 0 4.2 3.6c.5.4.3 1.2-.4 1.3l-4.1.6v-5.5Z" fill="#f59e0b"/>
      <path d="M14 2.4c3.8 2.8 5.8 7.3 5.4 12.6l-2.4 3.1h-6L8.6 15C8.2 9.7 10.2 5.2 14 2.4Z" fill="url(#up-rkt)"/>
      <circle cx="14" cy="10.4" r="2.3" fill="#ffffff" opacity=".96"/>
      <path d="M11.6 19.6h4.8l-2.4 6.2-2.4-6.2Z" fill="#ff7a18"/>
      <path d="M12.7 19.6h2.6L14 23.6l-1.3-4Z" fill="#ffe580"/>
    </svg>`;
  }

  function spiritSvgMarkup(opts) {
    const o = opts || {};
    const uid = o.uid || 'up-sp';
    const isCardMode = Boolean(o.cardMode);
    const dx = isCardMode ? -34 : 0;
    const vb = isCardMode ? '0 0 156 146' : '0 0 185 145';
    const circles = cloudCirclesMarkup(dx);
    const bodyShift = isCardMode ? 'rotate(-11 76 72)' : '';
    const starX = isCardMode ? 17 : 163;
    const starY = isCardMode ? 16 : 20;
    const starScale = isCardMode ? 0.82 : 1;

    const eyeLX = (isCardMode ? 57.5 : 91.5).toFixed(1);
    const eyeRX = (isCardMode ? 83.5 : 118.5).toFixed(1);
    const eyeW = isCardMode ? 11.5 : 12;
    const eyeH = isCardMode ? 23.5 : 24;
    const eyeRx = eyeW / 2;
    const eyeLY = isCardMode ? 54 : 55.5;
    const eyeRY = isCardMode ? 55.5 : 58;
    const eyeLCx = Number(eyeLX) + eyeRx;
    const eyeRCx = Number(eyeRX) + eyeRx;
    const eyeLCy = eyeLY + eyeH / 2;
    const eyeRCy = eyeRY + eyeH / 2;
    const smilePath = isCardMode
      ? 'M 63.5 84 Q 74.5 94.5 86 85.5'
      : 'M 98.5 85.5 Q 109.5 96.5 121.0 87.5';

    const edgeClipDef = isCardMode
      ? `<clipPath id="${uid}-edge-clip"><rect x="-20" y="-20" width="142" height="190"/></clipPath>`
      : '';

    const bodyContent = `<g ${bodyShift ? `transform="${bodyShift}"` : ''}>
      <g clip-path="url(#${uid}-clip)">
        <rect x="-10" y="0" width="210" height="160" fill="#0d74d1"/>
        <g transform="translate(-3.5 -5.5)" fill="url(#${uid}-fill)">
          ${circles}
        </g>
      </g>
      <g class="up-eyes">
        <rect fill="#ffffff" x="${eyeLX}" y="${eyeLY}" width="${eyeW}" height="${eyeH}" rx="${eyeRx}" transform="rotate(4 ${eyeLCx} ${eyeLCy})"/>
        <rect fill="#ffffff" x="${eyeRX}" y="${eyeRY}" width="${eyeW}" height="${eyeH}" rx="${eyeRx}" transform="rotate(4 ${eyeRCx} ${eyeRCy})"/>
      </g>
      <path d="${smilePath}" fill="none" stroke="#ffffff" stroke-width="4.8" stroke-linecap="round"/>
    </g>`;

    // Layer 2：cardMode 前景扶手小手，跨过 x=122（侧边栏左缘）延伸到 x=139 稳稳扒在面板边缘上
    const handrailPawLayer = isCardMode
      ? `<g class="up-handrail-paw">
          <path d="M 68 112 C 88 120, 115 117, 134 110" fill="none" stroke="#0c6cc4" stroke-width="7.2" stroke-linecap="round" opacity=".26"/>
          <path d="M 69 99 C 78 105, 96 107, 112 100 C 120 96, 129 91, 136 94.5 C 141.5 97.5, 140.5 107.5, 131.5 110.5 C 118 114.5, 90 117, 68 109 Z" fill="url(#${uid}-hand)"/>
          <path d="M 70 109 C 89 116, 115 114.5, 134.5 107" fill="none" stroke="#0d74d1" stroke-width="3.4" stroke-linecap="round"/>
          <path d="M 116 98.5 C 124 95, 131.5 94, 136 96.5" fill="none" stroke="#0d74d1" stroke-width="1.8" stroke-linecap="round" opacity=".38"/>
        </g>`
      : '';

    return `<svg viewBox="${vb}" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-fill" x1="18%" y1="6%" x2="84%" y2="92%">
          <stop offset="0%" stop-color="#22a1f6"/>
          <stop offset="60%" stop-color="#1893ee"/>
          <stop offset="100%" stop-color="#1489e6"/>
        </linearGradient>
        <linearGradient id="${uid}-hand" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1d9af2"/>
          <stop offset="100%" stop-color="#168ee9"/>
        </linearGradient>
        <linearGradient id="${uid}-star" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stop-color="#ffe45e"/>
          <stop offset="100%" stop-color="#ffb014"/>
        </linearGradient>
        <clipPath id="${uid}-clip">
          ${circles}
        </clipPath>
        ${edgeClipDef}
      </defs>
      <g transform="translate(${starX} ${starY}) scale(${starScale})">
        <g class="up-sparkle-hop">
          <g class="up-sparkle">
            <path d="${SPARKLE_PATH}" fill="url(#${uid}-star)" stroke="#f59e0b" stroke-width="1.3" stroke-linejoin="round"/>
          </g>
        </g>
      </g>
      <g class="up-body-anim">
        ${isCardMode ? `<g class="up-edge-clipped" clip-path="url(#${uid}-edge-clip)">${bodyContent}</g>` : bodyContent}
      </g>
      ${handrailPawLayer}
    </svg>`;
  }

  function peekPawsSvgMarkup() {
    return `<svg class="up-peek-paws" viewBox="0 0 185 145" aria-hidden="true">
      <defs>
        <linearGradient id="up-paw-fill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#249ff4"/>
          <stop offset="78%" stop-color="#229bf2"/>
          <stop offset="100%" stop-color="#229bf2" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="up-lpaw-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#28a7f9"/>
          <stop offset="100%" stop-color="#229cf2"/>
        </linearGradient>
        <clipPath id="up-lpaw-clip">
          <ellipse cx="14" cy="101.5" rx="8.4" ry="10.2" transform="rotate(-10 14 101.5)"/>
        </clipPath>
      </defs>
      <!-- 左爪：与身体同源天蓝 + 右下柔和赛璐璐暗边，紧扣倾斜迷你卡左外缘 -->
      <g clip-path="url(#up-lpaw-clip)">
        <rect x="0" y="85" width="32" height="32" fill="#1686e0"/>
        <ellipse cx="12.5" cy="99.5" rx="8.4" ry="10.2" transform="rotate(-10 12.5 99.5)" fill="url(#up-lpaw-fill)"/>
      </g>
      <!-- 右手：从小精灵胸腹平滑过渡伸出并托住卡片右缘，底缘带干净赛璐璐折痕线 -->
      <path d="M 119 95 C 107 95, 96 90, 86 92 C 76 94, 75 107, 85 110 C 95 113, 108 113, 119 114 Z" fill="url(#up-paw-fill)"/>
      <path d="M 84 111 C 94 115, 106 114, 114 110" fill="none" stroke="#1686e0" stroke-width="3.2" stroke-linecap="round" opacity=".76"/>
    </svg>`;
  }

  function stringsFor(data, lang) {
    const L = (zh, e, ja) => (lang === 'en' ? e : lang === 'ja' ? (ja || e) : zh); // ja 缺译回退英文不裸露中文
    const cur = data.currentVersion ? 'v' + data.currentVersion : '';
    const next = data.latestVersion ? 'v' + data.latestVersion : '';
    const notes = Array.isArray(data.notes) && data.notes.length
      ? data.notes
      : (data.status === 'ready'
        ? [
            L('浏览器已在后台准备好新版本', 'New version is ready in Chrome', '新しいバージョンの準備ができました'),
            L('刷新扩展即可生效，草稿与数据不丢失', 'Reload to apply — local data stays intact', '再読み込みで適用されます。データはそのまま残ります'),
          ]
        : data.status === 'upgraded'
          ? [
              L('已平滑升至最新扩展版本', 'Updated smoothly to the latest release', '最新バージョンへ更新されました'),
              L('继续在当前页面使用全部能力', 'Continue right where you left off', 'このページでそのまま使い続けられます'),
            ]
          : [
              L('包含最新体验改进与问题修复', 'Includes the latest fixes and improvements', '最新の改善と修正を含みます'),
              L('下载新版后替换安装即可继续使用', 'Download the latest package to update', '最新版をダウンロードして更新してください'),
            ]);

    if (data.status === 'ready') {
      return {
        peekTitle: L('新版就绪', 'Ready', '準備完了'),
        peekVer: next,
        title: L('新版本已就绪', 'Update ready', '更新の準備完了'),
        verPill: cur && next ? `${cur} → ${next}` : next,
        notes,
        primaryLabel: L('立即刷新生效', 'Reload now', '今すぐ再読み込み'),
        secondaryLabel: L('稍后', 'Later', '後で'),
        showIgnore: false,
      };
    }
    if (data.status === 'upgraded') {
      return {
        peekTitle: L('已升新版', 'Updated', '更新済み'),
        peekVer: next || cur,
        title: L('已升至新版本', 'Updated to latest', '最新版に更新済み'),
        verPill: next || cur,
        notes,
        primaryLabel: L('知道了', 'Got it', '了解'),
        secondaryLabel: L('稍后', 'Later', '後で'),
        showIgnore: false,
      };
    }
    return {
      peekTitle: L('升级新版', 'Update', '更新'),
      peekVer: next,
      title: L('发现新版本', 'New update', '新しい更新'),
      verPill: cur && next ? `${cur} → ${next}` : next,
      notes,
      primaryLabel: L('立即更新', 'Update now', '今すぐ更新'),
      secondaryLabel: L('稍后', 'Later', '後で'),
      showIgnore: true,
      ignoreLabel: L('忽略此版', 'Skip version', 'このバージョンを無視'),
    };
  }

  function renderHtml(data, opts) {
    const o = opts || {};
    const lang = o.lang === 'en' || o.lang === 'ja' ? o.lang : 'zh';
    const s = stringsFor(data, lang);
    const expanded = data.displayMode === 'card';
    if (!expanded) {
      const aria = `${s.peekTitle} ${s.peekVer}`.trim();
      return `<button type="button" class="up-peek" data-up-act="expand" aria-label="${esc(aria)}">
        <span class="up-peek-spirit" aria-hidden="true">${spiritSvgMarkup({ uid: 'up-peek-sp', cardMode: false })}</span>
        <div class="up-peek-card">
          ${rocketSvgMarkup()}
          <span class="up-peek-title">${esc(s.peekTitle)}</span>
          ${s.peekVer ? `<span class="up-peek-ver">${esc(s.peekVer)}</span>` : ''}
        </div>
        ${peekPawsSvgMarkup()}
      </button>`;
    }

    const listHtml = s.notes.map((line) => `<li><span>${esc(line)}</span></li>`).join('');
    const ignoreHtml = s.showIgnore
      ? `<div class="up-card-foot"><button type="button" class="up-btn-ignore" data-up-act="ignore">${esc(s.ignoreLabel)}</button></div>`
      : '';

    return `<div class="up-expanded">
      <div class="up-mini-ghost" aria-hidden="true"></div>
      <div class="up-card" role="dialog" aria-label="${esc(s.title)}">
        <div class="up-card-head">
          <span class="up-card-title">${esc(s.title)}</span>
          ${s.verPill ? `<span class="up-card-ver">${esc(s.verPill)}</span>` : ''}
        </div>
        <ul class="up-card-notes">${listHtml}</ul>
        <div class="up-card-actions">
          <button type="button" class="up-btn-primary" data-up-act="primary">${esc(s.primaryLabel)}</button>
          <button type="button" class="up-btn-secondary" data-up-act="snooze">${esc(s.secondaryLabel)}</button>
        </div>
        ${ignoreHtml}
      </div>
      <button type="button" class="up-card-spirit" data-up-act="collapse" aria-label="${esc(lang === 'en' ? 'Collapse update card' : lang === 'ja' ? '更新カードを閉じる' : '收起更新卡片')}">
        ${spiritSvgMarkup({ uid: 'up-card-sp', cardMode: true })}
      </button>
    </div>`;
  }

  function createController(handlers) {
    const cb = handlers || {};
    let portal = null;
    let shadow = null;
    let wrap = null;
    let anchor = null;
    let lastKey = '';
    let lastMode = 'dot';
    let currentData = null;

    function ensurePortal() {
      if (portal && portal.isConnected) return true;
      if (typeof document === 'undefined' || !document.documentElement) return false;
      portal = document.getElementById(PORTAL_ID);
      if (!portal) {
        portal = document.createElement('div');
        portal.id = PORTAL_ID;
        portal.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483390;pointer-events:none;display:none;';
        shadow = portal.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = PEEK_STYLES;
        wrap = document.createElement('div');
        wrap.className = 'up-wrap';
        anchor = document.createElement('div');
        anchor.className = 'up-anchor';
        wrap.appendChild(anchor);
        shadow.appendChild(style);
        shadow.appendChild(wrap);
        wrap.addEventListener('click', (ev) => {
          if (!ev.isTrusted) return; // 与下方 refresh toast 同口径：合成点击不触发更新动作
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-up-act]') : null;
          if (!btn || !currentData) return;
          const act = btn.getAttribute('data-up-act');
          if (act === 'expand') cb.onToggleExpand?.(true, currentData);
          else if (act === 'collapse') cb.onToggleExpand?.(false, currentData);
          else if (act === 'primary') cb.onPrimary?.(currentData);
          else if (act === 'snooze') cb.onSnooze?.(currentData);
          else if (act === 'ignore') cb.onIgnore?.(currentData);
        });
        document.documentElement.appendChild(portal);
      } else {
        shadow = portal.shadowRoot;
        wrap = shadow?.querySelector('.up-wrap') || null;
        anchor = shadow?.querySelector('.up-anchor') || null;
      }
      return Boolean(portal && shadow && wrap && anchor);
    }

    function hide() {
      if (portal) portal.style.display = 'none';
      if (anchor) anchor.classList.remove('up-from-peek', 'up-from-card', 'up-from-dot', 'up-from-init');
      currentData = null;
      lastKey = '';
      lastMode = 'dot';
    }

    function reposition(hostEl) {
      if (!portal || portal.style.display === 'none' || !anchor) return;
      if (typeof window === 'undefined') return;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 800;
      const targetEl = hostEl && hostEl.isConnected
        ? ((hostEl.shadowRoot && hostEl.shadowRoot.querySelector('.card')) || hostEl.querySelector?.('.xwb-card') || hostEl)
        : null;
      const rect = targetEl && typeof targetEl.getBoundingClientRect === 'function'
        ? targetEl.getBoundingClientRect()
        : null;
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        portal.style.display = 'none';
        return;
      }
      const elW = anchor.offsetWidth || 280;
      const elH = anchor.offsetHeight || 120;
      const narrow = rect.left < elW + 14;
      anchor.classList.toggle('up-narrow', narrow);
      const rightPx = narrow
        ? Math.max(12, Math.round(vw - rect.right + 12))
        : Math.round(vw - rect.left);
      const rawBottom = vh - rect.bottom + 14;
      const maxBottom = Math.max(12, vh - elH - 12);
      const bottomPx = Math.round(Math.max(12, Math.min(maxBottom, rawBottom)));
      anchor.style.right = rightPx + 'px';
      anchor.style.bottom = bottomPx + 'px';
      anchor.style.left = 'auto';
      anchor.style.top = 'auto';
    }

    function sync(data, opts) {
      const o = opts || {};
      if (!data || data.displayMode === 'dot') {
        hide();
        return;
      }
      if (!ensurePortal()) return;
      currentData = data;
      const lang = o.lang === 'en' || o.lang === 'ja' ? o.lang : 'zh';
      wrap.className = 'up-wrap' + (o.dark ? ' dark' : '');
      const nextKey = JSON.stringify([
        data.status,
        data.currentVersion,
        data.latestVersion,
        data.displayMode,
        lang,
        data.notes,
      ]);
      if (nextKey !== lastKey) {
        const nextMode = data.displayMode === 'card' ? 'card' : 'peek';
        let transCls = '';
        if (lastMode !== nextMode) {
          if (nextMode === 'card') {
            transCls = lastMode === 'peek' ? 'up-from-peek' : 'up-from-dot';
          } else {
            transCls = lastMode === 'card' ? 'up-from-card' : 'up-from-init';
          }
        }
        anchor.classList.remove('up-from-peek', 'up-from-card', 'up-from-dot', 'up-from-init');
        anchor.innerHTML = renderHtml(data, { lang });
        if (transCls) anchor.classList.add(transCls);
        lastKey = nextKey;
        lastMode = nextMode;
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


  /* ---------- 扩展更新后刷新提示（对齐原版 view.js renderToast('refresh') +
   * main.js showToast + styles.js :host(#xguru-toast)/.xguru-toast 数值；
   * 文案品牌 XGuru→X助手，补 ja。原版触发：telemetry/errors.js
   * contextInvalidated → controller showReportFeedback('refresh')，此处同口径
   * 暴露 contextInvalidated() 判定 + showRefreshToast() 展示，refresh 态不自动消失） ---------- */
  const TOAST_ID = 'xam-refresh-toast';
  // 原版 view.js ICONS.sync
  const SYNC_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>';
  // 原版 styles.js toast 数值；--bg/--fg/--mute/--line/--blue/--ok 取原版 .wrap 变量口径
  const TOAST_STYLES = `
:host { all: initial; position: fixed; inset: 16px auto auto 50%; transform: translateX(-50%);
  width: max-content; max-width: calc(100vw - 24px); z-index: 2147483647; }
.xam-toast-wrap {
  --bg: #ffffff; --fg: #0f1419; --mute: #536471; --line: #eff3f4; --blue: #1d9bf0; --ok: #00ba7c;
  font: 13px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
  color: var(--fg);
}
.xam-toast-wrap.dark { --bg: #16181c; --fg: #e7e9ea; --mute: #8b98a5; --line: #2f3336; }
.xam-toast {
  display: flex; align-items: center; gap: 10px; padding: 12px 10px 12px 14px;
  border-radius: 16px; background: var(--bg); border: 1px solid var(--line);
  box-shadow: var(--xam-scroll-shadow, 0 4px 22px rgba(15,20,25,.17)); line-height: 1.4;
}
.xam-toast small { display: block; color: var(--mute); font-size: 12px; margin-top: 2px; }
.xam-toast-ic {
  display: grid; place-items: center; flex: none; width: 28px; height: 28px;
  background: rgba(0,186,124,.12); color: var(--ok); font-size: 17px; font-weight: 700; border-radius: 50%;
}
.xam-toast button {
  flex: none; border-radius: 20px; font: inherit; color: inherit;
  background: none; border: 0; padding: 6px 12px; cursor: pointer;
}
.xam-toast [data-dismiss-toast] { width: 24px; height: 24px; padding: 0; font-size: 19px; color: var(--mute); }
.xam-toast button:hover { box-shadow: inset 0 0 0 30px rgba(83,100,113,.12); }
.xam-toast button:active { transform: scale(.96); }
.xam-toast button:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
`;

  function renderRefreshToast(lang) {
    const L = (zh, e, ja) => (lang === 'en' ? e : lang === 'ja' ? (ja || e) : zh); // ja 缺译回退英文（此前 ja 缺参返回 undefined）
    return `<div class="xam-toast refresh" role="alert">
      <span class="xam-toast-ic" aria-hidden="true">${SYNC_ICON}</span>
      <div><b>${L('请刷新页面，重新连接 X助手', 'Refresh to reconnect X Helper', 'ページを更新して Xアシスタントに再接続してください')}</b><small>${L('刷新前请先保存草稿', 'Save your drafts before refreshing', '更新する前に下書きを保存してください')}</small></div>
      <button type="button" data-refresh-page>${L('刷新页面', 'Refresh', 'ページを更新')}</button>
      <button type="button" data-dismiss-toast aria-label="${L('关闭', 'Close', '閉じる')}">×</button>
    </div>`;
  }

  let toastHost = null;
  function showRefreshToast(opts) {
    const o = opts || {};
    if (typeof document === 'undefined' || !document.documentElement) return null;
    if (!toastHost || !toastHost.isConnected) {
      toastHost = document.getElementById(TOAST_ID);
      if (!toastHost) {
        toastHost = document.createElement('div');
        toastHost.id = TOAST_ID;
        const shadowRoot = toastHost.attachShadow({ mode: 'open' });
        shadowRoot.innerHTML = `<style>${TOAST_STYLES}</style><div class="xam-toast-wrap"></div>`;
        shadowRoot.addEventListener('click', (ev) => {
          if (!ev.isTrusted) return;
          if (ev.target.closest('[data-refresh-page]')) location.reload();
          if (ev.target.closest('[data-dismiss-toast]')) toastHost.remove();
        });
      }
    }
    const wrapEl = toastHost.shadowRoot.querySelector('.xam-toast-wrap');
    wrapEl.classList.toggle('dark', Boolean(o.dark));
    wrapEl.innerHTML = renderRefreshToast(o.lang);
    if (!toastHost.isConnected) document.documentElement.appendChild(toastHost);
    // 原版 main.js showToast：refresh 态不设自动消失定时器
    return toastHost;
  }

  // 原版 store/telemetry/errors.js contextInvalidated：旧内容脚本活过扩展更新时
  // chrome.runtime.id 消失或调用抛 Extension context invalidated；判定后闩锁。
  let invalidated = false;
  function contextInvalidated(error) {
    if (invalidated) return true;
    try {
      const rt = typeof chrome !== 'undefined' ? chrome.runtime : null;
      if (rt && rt.id && !/extension context invalidated/i.test((error && error.message) || '')) return false;
    } catch (_) { /* 访问已卸载的 runtime 本身可能抛错 */ }
    invalidated = true;
    return true;
  }

  const api = {
    PORTAL_ID,
    PEEK_STYLES,
    stringsFor,
    renderHtml,
    createController,
    TOAST_ID,
    TOAST_STYLES,
    renderRefreshToast,
    showRefreshToast,
    contextInvalidated,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { updatePeek: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
