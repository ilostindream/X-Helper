/* X助手 —— AI 小精灵纯逻辑（v1.9.169）
 * 只构造提示词与任务状态，不请求网络、不写入 X、不读取凭据。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.aiSpriteCore = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TASKS = ['write', 'polish', 'rewrite', 'translate', 'summarize', 'reply', 'topics'];
  const MAX_INPUT = 8000;

  // 主动语录与频控参考“条件触发、克制出现”的产品逻辑，文案和状态机均为本扩展自写。
  const QUOTES = ['主人，写一篇吗？', '有灵感，点我写', '这段话，要不要润一下？', '有评论等你回应', '今天试试这个选题？'];
  const QUOTE_PROFILES = {
    normal: { intervalMs: 10 * 60000, maxPerDay: 6 },
    low: { intervalMs: 60 * 60000, maxPerDay: 2 }
  };

  // 角色形象：本地轻量 SVG（蓝色星尘小团子，内置漂浮/星光动画，约 4KB）。
  // 旧 APNG 5MB 已移除；待命悬浮、施法发光、飞行扫把沿用外层 CSS，不发起网络请求。
  const MASCOT_CLOUD_SVG = `<svg class="cp-mascot-svg" viewBox="0 0 88 80" width="66" height="60" aria-hidden="true">
    <ellipse class="cp-m-aura" cx="48" cy="68" rx="22" ry="5.5" fill="#5bc0ff"/>
    <path class="cp-m-star" fill="#f5b301" d="M14 14 16.3 20.7 23 23 16.3 25.3 14 32 11.7 25.3 5 23 11.7 20.7Z"/>
    <g class="cp-m-sparks">
      <path class="cp-m-sp sp1" fill="#f5b301" d="M18 3 19.7 7.8 24.5 9.5 19.7 11.2 18 16 16.3 11.2 11.5 9.5 16.3 7.8Z"/>
      <path class="cp-m-sp sp2" fill="#c084fc" d="M78 6 79.7 10.6 84.3 12.3 79.7 14 78 18.6 76.3 14 71.7 12.3 76.3 10.6Z"/>
      <path class="cp-m-sp sp3" fill="#5bc0ff" d="M84 31 85.4 34.6 89 36 85.4 37.4 84 41 82.6 37.4 79 36 82.6 34.6Z"/>
      <path class="cp-m-sp sp4" fill="#f5b301" d="M8 38 9.2 41.3 12.5 42.5 9.2 43.7 8 47 6.8 43.7 3.5 42.5 6.8 41.3Z"/>
    </g>
    <g class="cp-m-wand">
      <line x1="74" y1="44" x2="86" y2="22" stroke="#f5b301" stroke-width="3" stroke-linecap="round"/>
      <path fill="#fde047" d="M87 13 88.9 18.6 94.5 20.5 88.9 22.4 87 28 85.1 22.4 79.5 20.5 85.1 18.6Z"/>
    </g>
    <g class="cp-m-body">
      <path fill="#1d9bf0" d="M48 11c5.2 0 9.7 3 11.7 7.4 4.8-.6 9.7 1.7 12.2 6.1 2.4 4.3 1.9 9.5-.9 13.3 3.7 3.2 4.8 8.6 2.3 13.1-2.5 4.6-7.7 6.8-12.7 5.7-2.4 4.4-7.1 7.2-12.6 7.2-5.4 0-10.1-2.8-12.5-7.1-5 1.1-10.2-1.2-12.7-5.8-2.4-4.5-1.4-9.8 2.3-13-2.9-3.8-3.3-9-1-13.3 2.5-4.4 7.4-6.7 12.2-6.1C38.3 14 42.8 11 48 11Z"/>
      <g class="cp-m-eyes">
        <rect fill="#ffffff" x="39" y="29" width="5.5" height="10" rx="2.75" transform="rotate(-8 41.7 34)"/>
        <rect fill="#ffffff" x="51" y="29" width="5.5" height="10" rx="2.75" transform="rotate(6 53.7 34)"/>
      </g>
      <path d="M43 44.5c2.2 2.2 6.8 2.2 9 0" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
      <path class="cp-m-arm-l" d="M28 50c-3.5 3.8-4 8.2-1.5 11.2 2.2 2.6 6.2 2.4 8.5-.4" fill="none" stroke="#1d9bf0" stroke-width="7.5" stroke-linecap="round"/>
      <path class="cp-m-arm-r" d="M68 50c3.5 3.8 4 8.2 1.5 11.2-2.2 2.6-6.2 2.4-8.5-.4" fill="none" stroke="#1d9bf0" stroke-width="7.5" stroke-linecap="round"/>
    </g>
  </svg>`;

  const SCHOLAR_MASCOT_SVG = `<svg class="xguru-scholar-mascot" viewBox="0 0 88 80" width="24" height="22" aria-hidden="true">
    <path class="xguru-sm-star" fill="#f5b301" d="M12 18 14.1 23.4 19.5 25.5 14.1 27.6 12 33 9.9 27.6 4.5 25.5 9.9 23.4Z"/>
    <path fill="#1d9bf0" d="M48 21c5.2 0 9.7 2.8 11.7 7 4.8-.6 9.7 1.6 12.2 5.8 2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-5 1.1-10.2-1.1-12.7-5.5-2.4-4.3-1.4-9.4 2.3-12.5-2.9-3.6-3.3-8.6-1-12.7 2.5-4.2 7.4-6.4 12.2-5.8C38.3 23.8 42.8 21 48 21Z"/>
    <path fill="#0284c7" fill-opacity="0.38" d="M71.9 33.8c2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-4.5 1-9.1-.8-11.7-4.4 4.4 2.4 9.7 3.2 15.4 2.4 14.3-2 25.4-13.1 27.6-27.1 1.7-1 3.5-1.4 5.1-1.7Z"/>
    <g class="xguru-sm-cap">
      <path fill="#1e293b" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round" d="M32 23h32v5.5c-8 4-24 4-32 0Z"/>
      <polygon fill="#334155" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round" points="48,5 76,16.5 48,27 20,16.5"/>
      <path d="M48 15.5l22 4.5v13.5" fill="none" stroke="#f5b301" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle fill="#fde047" cx="48" cy="15.5" r="2.6"/>
      <ellipse fill="#fde047" cx="70" cy="35.5" rx="2.6" ry="3.4"/>
    </g>
    <rect fill="#ffffff" x="35.5" y="38.5" width="5" height="8.6" rx="2.5"/>
    <rect fill="#ffffff" x="53.5" y="38.5" width="5" height="8.6" rx="2.5"/>
    <circle fill="#e0f2fe" fill-opacity="0.22" stroke="#0f172a" stroke-width="2.8" cx="38" cy="43" r="8.2"/>
    <circle fill="#e0f2fe" fill-opacity="0.22" stroke="#0f172a" stroke-width="2.8" cx="56" cy="43" r="8.2"/>
    <path d="M46.2 43h1.6" stroke="#0f172a" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M42.5 55.5c2.4 2.3 7.1 2.3 9.5 0" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
  </svg>`;

  const VELOCITY_MASCOT_SVGS = {
    sprout: `<svg class="xguru-vel-ic xguru-vm-sprout" viewBox="0 0 88 80" width="18" height="16" aria-hidden="true">
      <path class="xguru-vm-prop" d="M48 17V6" stroke="#16a34a" stroke-width="4.4" stroke-linecap="round"/>
      <path class="xguru-vm-prop" fill="#86efac" d="M48 10c-4-7.5-13.5-7.5-15.5-1 3 5.5 11.5 6.5 15.5 1Z"/>
      <path class="xguru-vm-prop" fill="#16a34a" d="M48 10c4-7.5 13.5-7.5 15.5-1-3 5.5-11.5 6.5-15.5 1Z"/>
      <path fill="#4ade80" d="M48 16c5.2 0 9.7 2.8 11.7 7 4.8-.6 9.7 1.6 12.2 5.8 2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-5 1.1-10.2-1.1-12.7-5.5-2.4-4.3-1.4-9.4 2.3-12.5-2.9-3.6-3.3-8.6-1-12.7 2.5-4.2 7.4-6.4 12.2-5.8C38.3 18.8 42.8 16 48 16Z"/>
      <path fill="#22c55e" fill-opacity="0.55" d="M71.9 28.8c2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-4.5 1-9.1-.8-11.7-4.4 4.4 2.4 9.7 3.2 15.4 2.4 14.3-2 25.4-13.1 27.6-27.1 1.7-1 3.5-1.4 5.1-1.7Z"/>
      <rect fill="#0f4c24" x="39" y="33" width="5.2" height="9" rx="2.6" transform="rotate(-6 41.6 37.5)"/>
      <rect fill="#0f4c24" x="51" y="33" width="5.2" height="9" rx="2.6" transform="rotate(6 53.6 37.5)"/>
      <path d="M43 47c2.2 2 6.8 2 9 0" fill="none" stroke="#0f4c24" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`,
    surging: `<svg class="xguru-vel-ic xguru-vm-surging" viewBox="0 0 88 80" width="18" height="16" aria-hidden="true">
      <g class="xguru-vm-jet">
        <path fill="#ef4444" d="M27 51c-10 3.5-19 12-20 24 11-1 20-7.5 25-17.5Z"/>
        <path fill="#f97316" d="M26 53.5c-7.5 2.6-14 8.5-15 17 8-.9 14.5-5.5 18.5-12.5Z"/>
        <path fill="#fde047" d="M25.5 56c-4.8 1.8-9 5.5-9.5 11 5.2-.6 9.5-3.6 12-8Z"/>
      </g>
      <path fill="#dc2626" d="M23 42c-7 2-12 7-13 13 6-1 11-3.5 14-7.5Z"/>
      <path fill="#ef4444" d="M72 42c7 2 12 7 13 13-6-1-11-3.5-14-7.5Z"/>
      <path fill="#ef4444" d="M48 3c5 4 8.5 9 9.6 14.5-6.2-2.2-13-2.2-19.2 0C39.5 12 43 7 48 3Z"/>
      <path fill="#e2e8f0" d="M48 15c5.2 0 9.7 2.9 11.7 7.1 4.8-.6 9.7 1.6 12.2 5.9 2.4 4.2 1.9 9.2-.9 12.9 3.7 3.1 4.8 8.3 2.3 12.7-2.5 4.4-7.7 6.6-12.7 5.5-2.4 4.2-7.1 7-12.6 7-5.4 0-10.1-2.7-12.5-6.9-5 1.1-10.2-1.1-12.7-5.6-2.4-4.3-1.4-9.5 2.3-12.6-2.9-3.7-3.3-8.7-1-12.9 2.5-4.3 7.4-6.5 12.2-5.9C38.3 17.9 42.8 15 48 15Z"/>
      <path fill="#94a3b8" fill-opacity="0.55" d="M71.9 28c2.4 4.2 1.9 9.2-.9 12.9 3.7 3.1 4.8 8.3 2.3 12.7-2.5 4.4-7.7 6.6-12.7 5.5-2.4 4.2-7.1 7-12.6 7-5.4 0-10.1-2.7-12.5-6.9-4.5 1-9.2-.8-11.8-4.5 4.5 2.4 9.9 3.2 15.6 2.4 14.5-2 25.8-13.2 28-27.3 1.6-.9 3.2-1.4 4.6-1.8Z"/>
      <circle fill="#1d9bf0" stroke="#0f172a" stroke-width="2.2" cx="40" cy="36" r="5"/>
      <circle fill="#1d9bf0" stroke="#0f172a" stroke-width="2.2" cx="56" cy="36" r="5"/>
      <circle fill="#ffffff" cx="38.5" cy="34.4" r="1.6"/>
      <circle fill="#ffffff" cx="54.5" cy="34.4" r="1.6"/>
      <path d="M42.5 46.5c2.6 2.7 8.4 2.7 11 0" fill="none" stroke="#0f172a" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`,
    viral: `<svg class="xguru-vel-ic xguru-vm-viral" viewBox="0 0 88 80" width="18" height="16" aria-hidden="true">
      <g class="xguru-vm-flame">
        <path fill="#dc2626" d="M48 0c7 7 10 12.5 7.2 19 3.8-2.8 6-6 6.8-9.8 6 5.2 8.6 12.2 5 19.6-7.5-4.2-24.5-4.2-31.5 0-3.5-6.8-.6-14.6 6.2-19.3 0 3.5 1.4 5.9 3.7 7.4C43.2 10.4 45 5.2 48 0Z"/>
        <path fill="#f97316" d="M48 6c4.2 4.6 6 8.2 4.4 12.6 2.3-1.7 3.7-3.8 4.2-6.2 3.8 3.4 5.2 7.8 3 12.6-4.8-2.6-15.4-2.6-19.8 0-2.2-4.4-.3-9.4 3.8-12.4 0 2.2.9 3.8 2.4 4.8C45 12.8 46.2 9.4 48 6Z"/>
        <path fill="#fde047" d="M48 12c2.2 2.6 3.2 4.8 2.2 7.4 2 1.8 2.6 4.4 1.4 7-2.6-1.4-8.2-1.4-10.6 0-1.2-2.4-.2-5.2 2-6.8 1.8-2.2 3.4-4.8 5-7.6Z"/>
      </g>
      <path class="xguru-vm-star" fill="#fde047" d="M13 18 15.2 23.8 21 26 15.2 28.2 13 34 10.8 28.2 5 26 10.8 23.8Z"/>
      <path class="xguru-vm-star2" fill="#fde047" d="M77 14 78.7 18.8 83.5 20.5 78.7 22.2 77 27 75.3 22.2 70.5 20.5 75.3 18.8Z"/>
      <path fill="#f97316" d="M48 16c5.2 0 9.7 2.9 11.7 7.1 4.8-.6 9.7 1.6 12.2 5.9 2.4 4.2 1.9 9.2-.9 12.9 3.7 3.1 4.8 8.3 2.3 12.7-2.5 4.4-7.7 6.6-12.7 5.5-2.4 4.2-7.1 7-12.6 7-5.4 0-10.1-2.7-12.5-6.9-5 1.1-10.2-1.1-12.7-5.6-2.4-4.3-1.4-9.5 2.3-12.6-2.9-3.7-3.3-8.7-1-12.9 2.5-4.3 7.4-6.5 12.2-5.9C38.3 18.9 42.8 16 48 16Z"/>
      <ellipse fill="#fde047" fill-opacity="0.45" cx="48" cy="46" rx="18" ry="13"/>
      <rect fill="#18181b" stroke="#fde047" stroke-width="2" x="33" y="31" width="12.5" height="9" rx="3"/>
      <rect fill="#18181b" stroke="#fde047" stroke-width="2" x="49.5" y="31" width="12.5" height="9" rx="3"/>
      <path d="M45.5 35h4" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
      <path fill="#ffffff" d="M41 45.5h14c-.7 5.2-3.6 8.3-7 8.3s-6.3-3.1-7-8.3Z"/>
    </svg>`,
  };

  const PRO_MASCOT_SVG = `<svg class="xguru-pro-mascot" viewBox="0 0 96 88" width="54" height="50" aria-hidden="true">
    <path class="xguru-pm-star" fill="#fde047" d="M13 21 15.1 26.4 20.5 28.5 15.1 30.6 13 36 10.9 30.6 5.5 28.5 10.9 26.4Z"/>
    <path class="xguru-pm-star2" fill="#93c5fd" d="M83 14 84.7 18.3 89 20 84.7 21.7 83 26 81.3 21.7 77 20 81.3 18.3Z"/>
    <g class="xguru-pm-crown">
      <path fill="#fde047" stroke="#b45309" stroke-width="2" stroke-linejoin="round" d="M32 23 28 10 39 16 48 5 57 16 68 10 64 23Z"/>
      <rect fill="#f59e0b" stroke="#b45309" stroke-width="1.6" x="31" y="21" width="34" height="4.5" rx="2.2"/>
      <polygon fill="#1d9bf0" stroke="#ffffff" stroke-width="1.2" points="48,12 52.2,16.5 48,21 43.8,16.5"/>
      <circle fill="#ffffff" cx="28" cy="9.5" r="2.2"/>
      <circle fill="#ffffff" cx="48" cy="4.5" r="2.4"/>
      <circle fill="#ffffff" cx="68" cy="9.5" r="2.2"/>
    </g>
    <path fill="#fbbf24" stroke="#b45309" stroke-width="1.8" stroke-linejoin="round" d="M48 23c5.2 0 9.7 2.8 11.7 7 4.8-.6 9.7 1.6 12.2 5.8 2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-5 1.1-10.2-1.1-12.7-5.5-2.4-4.3-1.4-9.4 2.3-12.5-2.9-3.6-3.3-8.6-1-12.7 2.5-4.2 7.4-6.4 12.2-5.8C38.3 25.8 42.8 23 48 23Z"/>
    <path fill="#f59e0b" fill-opacity="0.6" d="M71.9 35.8c2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-4.5 1-9.1-.8-11.7-4.4 4.4 2.4 9.7 3.2 15.4 2.4 14.3-2 25.4-13.1 27.6-27.1 1.7-1 3.5-1.4 5.1-1.7Z"/>
    <ellipse fill="#fef3c7" fill-opacity="0.55" cx="35" cy="36" rx="5.5" ry="3.2" transform="rotate(-24 35 36)"/>
    <ellipse fill="#fb7185" fill-opacity="0.38" cx="33.5" cy="51.5" rx="4.2" ry="2.5"/>
    <ellipse fill="#fb7185" fill-opacity="0.38" cx="62.5" cy="51.5" rx="4.2" ry="2.5"/>
    <rect fill="#451a03" x="37" y="40" width="5.2" height="8.2" rx="2.6"/>
    <circle fill="#ffffff" cx="38.7" cy="42.1" r="1.3"/>
    <circle fill="#bae6fd" fill-opacity="0.34" stroke="#92400e" stroke-width="2.2" cx="56.5" cy="44" r="6.8"/>
    <circle fill="none" stroke="#fef08a" stroke-width="1.2" cx="56.5" cy="44" r="5.6"/>
    <rect fill="#451a03" x="54.1" y="40.3" width="4.8" height="7.6" rx="2.4"/>
    <circle fill="#ffffff" cx="55.6" cy="42.3" r="1.2"/>
    <path d="M63.3 45c2.8 4.2 3.4 9.5 1.2 14.5" fill="none" stroke="#92400e" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2 2"/>
    <path d="M42.5 54.5c2.6 2.8 8.4 2.8 11 0" fill="none" stroke="#451a03" stroke-width="2.6" stroke-linecap="round"/>
    <g class="xguru-pm-coin">
      <circle fill="#fde047" stroke="#92400e" stroke-width="2" cx="72" cy="64" r="11.5"/>
      <circle fill="none" stroke="#d97706" stroke-width="1.3" cx="72" cy="64" r="8.2"/>
      <path d="M72 57.5v13M75.3 60.6c0-1.4-1.5-2.3-3.3-2.3s-3.2.9-3.2 2.3c0 1.5 1.4 2.1 3.2 2.6 1.9.5 3.3 1.1 3.3 2.7 0 1.4-1.5 2.4-3.3 2.4s-3.3-1-3.3-2.4" fill="none" stroke="#92400e" stroke-width="1.8" stroke-linecap="round"/>
    </g>
  </svg>`;

  const PRO_MASCOT_MINI_SVG = `<svg class="xguru-pro-mascot-mini" viewBox="0 0 88 80" width="18" height="17" aria-hidden="true">
    <path class="xguru-pm-spark" fill="#fde047" d="M11 16 13 21 18 23 13 25 11 30 9 25 4 23 9 21Z"/>
    <path fill="#fde047" stroke="#92400e" stroke-width="2.4" stroke-linejoin="round" d="M30 21 26 7 38 14 47 3 56 14 68 7 64 21Z"/>
    <polygon fill="#1d9bf0" points="47,10 51.2,14.8 47,19.5 42.8,14.8"/>
    <path fill="#fbbf24" stroke="#92400e" stroke-width="2.2" stroke-linejoin="round" d="M47 19c5.2 0 9.7 2.8 11.7 7 4.8-.6 9.7 1.6 12.2 5.8 2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-5 1.1-10.2-1.1-12.7-5.5-2.4-4.3-1.4-9.4 2.3-12.5-2.9-3.6-3.3-8.6-1-12.7 2.5-4.2 7.4-6.4 12.2-5.8C37.3 21.8 41.8 19 47 19Z"/>
    <path fill="#f59e0b" fill-opacity="0.65" d="M70.9 31.8c2.4 4.1 1.9 9.1-.9 12.8 3.7 3 4.8 8.2 2.3 12.5-2.5 4.4-7.7 6.5-12.7 5.4-2.4 4.2-7.1 6.9-12.6 6.9-5.4 0-10.1-2.7-12.5-6.8-4.5 1-9.1-.8-11.7-4.4 4.4 2.4 9.7 3.2 15.4 2.4 14.3-2 25.4-13.1 27.6-27.1 1.7-1 3.5-1.4 5.1-1.7Z"/>
    <rect fill="#451a03" x="35.5" y="36" width="5.5" height="9" rx="2.7"/>
    <circle fill="#bae6fd" fill-opacity="0.35" stroke="#78350f" stroke-width="2.6" cx="56" cy="40.5" r="7.2"/>
    <rect fill="#451a03" x="53.5" y="36.2" width="5" height="8.4" rx="2.5"/>
    <path d="M41.5 51.5c2.6 2.8 8.4 2.8 11 0" fill="none" stroke="#451a03" stroke-width="3" stroke-linecap="round"/>
    <circle fill="#fde047" stroke="#92400e" stroke-width="2.4" cx="71" cy="60" r="10.5"/>
    <path d="M71 54.5v11M73.8 57.2c0-1.2-1.3-1.9-2.8-1.9s-2.7.8-2.7 1.9c0 1.2 1.2 1.8 2.7 2.2 1.6.4 2.8 1 2.8 2.3 0 1.2-1.3 2-2.8 2s-2.8-.8-2.8-2" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round"/>
  </svg>`;

  const SPRITE_ASSET = '';
  const SPRITE_SVG = MASCOT_CLOUD_SVG;

  const velocitySvg = (v) => v >= 10000 ? VELOCITY_MASCOT_SVGS.viral : v >= 1000 ? VELOCITY_MASCOT_SVGS.surging : VELOCITY_MASCOT_SVGS.sprout;

  function normalizeTask(task) {
    const id = String(task || '').trim();
    return TASKS.indexOf(id) >= 0 ? id : 'write';
  }

  function cleanInput(input) {
    return String(input == null ? '' : input).replace(/\r\n?/g, '\n').trim().slice(0, MAX_INPUT);
  }

  function getPrompt(task, input, lang) { return buildPrompt(task, input, lang, null); }

  function buildPrompt(task, input, lang, t) {
    const id = normalizeTask(task);
    const text = cleanInput(input);
    const target = String(lang || 'zh').trim().slice(0, 24) || 'zh';
    const tr = typeof t === 'function' ? t : (s) => s;
    const labels = {
      write: tr('写作'), polish: tr('润色'), rewrite: tr('改写'), translate: tr('翻译'),
      summarize: tr('总结'), reply: tr('评论回复'), topics: tr('选题')
    };
    const rules = {
      write: '根据用户输入创作一条适合 X 发布的自然短文；保留事实，不编造经历或数据。',
      polish: '在不改变原意的前提下提升清晰度、节奏和可读性；不添加未经用户确认的事实。',
      rewrite: '换一种表达方式重写，保留原意、语气与关键信息；不要解释改写过程。',
      translate: '把用户内容准确翻译成目标语言；保留语气、链接、话题标签和换行，不擅自增删。',
      summarize: '提炼用户内容的核心信息，输出简洁摘要；不补充原文没有的观点。',
      reply: '草拟一条克制、自然、像真人聊天的回复；不承诺、不夸大、不替用户表态。只输出回复正文。',
      topics: '围绕用户输入提出 5 个具体、可执行的选题方向；每条一行，不写套话。'
    };
    const tail = id === 'translate'
      ? '目标语言：' + target + '。\n\n用户内容：\n' + text
      : '用户内容：\n' + text;
    return {
      task: id,
      system: '你是 X 创作者的通用写作助手。当前任务：' + labels[id] + '。' + rules[id] + '只输出成品内容，不输出解释、标题或代码块。',
      user: tail
    };
  }

  function hasInput(input) { return cleanInput(input).length > 0; }

  function buildVariantsPrompt(task, input, lang, t, style, direction, count) {
    const base = buildPrompt(task, input, lang, t);
    const n = Math.max(2, Math.min(4, Number(count) || 3));
    const notes = [];
    const styleText = String(style || '').trim();
    const directionText = cleanInput(direction);
    if (styleText) notes.push('写作风格：' + styleText.slice(0, 60));
    if (directionText) notes.push('创作方向：' + directionText);
    const user = base.user + (notes.length ? '\n\n补充要求：\n' + notes.join('\n') : '');
    const system = base.system.replace(
      '只输出成品内容，不输出解释、标题或代码块。',
      '给出 ' + n + ' 个不同方向的成品内容；每段只输出正文，不写编号、标题或解释，用单独一行“---”分隔。'
    );
    return { task: base.task, system, user, count: n };
  }

  function splitDrafts(text, count) {
    const raw = String(text == null ? '' : text).trim();
    if (!raw) return [];
    const max = Math.max(2, Math.min(4, Number(count) || 3));
    const dashed = raw.split(/\n\s*---+\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (dashed.length >= 2) return dashed.slice(0, max);
    const numbered = raw.split(/\n\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i)
      .map((s) => s.replace(/^\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i, '').trim()).filter(Boolean);
    if (numbered.length >= 2) return numbered.slice(0, max);
    return [raw];
  }

  function dayKey(now) {
    const d = new Date(Number.isFinite(now) ? now : Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function canQuote(state, settings, now) {
    const s = settings || {}, st = state || {};
    const ts = Number.isFinite(now) ? now : Date.now();
    if (s.aiSpriteQuotes === false) return false;
    if (st.mutedUntil && ts < st.mutedUntil) return false;
    const prof = QUOTE_PROFILES[s.aiSpritePeekFreq === 'low' ? 'low' : 'normal'];
    if (st.lastQuoteAt && ts - st.lastQuoteAt < prof.intervalMs) return false;
    const count = st.quoteDay === dayKey(ts) ? (st.quoteCount || 0) : 0;
    return count < prof.maxPerDay;
  }

  function markQuote(state, settings, now) {
    const st = Object.assign({}, state || {});
    const ts = Number.isFinite(now) ? now : Date.now();
    st.quoteDay = dayKey(ts);
    st.quoteCount = (st.quoteDay === (state || {}).quoteDay ? ((state || {}).quoteCount || 0) : 0) + 1;
    st.lastQuoteAt = ts;
    return st;
  }

  function quoteFor(task, index) {
    const id = normalizeTask(task);
    if (id === 'reply') return QUOTES[3];
    if (id === 'topics') return QUOTES[4];
    if (id === 'polish' || id === 'rewrite') return QUOTES[2];
    return QUOTES[(Number(index) || 0) % 2];
  }

  return {
    TASKS, MAX_INPUT, QUOTES, QUOTE_PROFILES, SPRITE_SVG, SPRITE_ASSET, MASCOT_CLOUD_SVG, SCHOLAR_MASCOT_SVG, VELOCITY_MASCOT_SVGS, PRO_MASCOT_SVG, PRO_MASCOT_MINI_SVG, velocitySvg, normalizeTask, cleanInput,
    buildPrompt, getPrompt, hasInput, buildVariantsPrompt, splitDrafts, dayKey, canQuote, markQuote, quoteFor
  };
});
