/* X助手 · 完整前台工作台（高保真原创重做 · 高对齐交互）
 * 右侧常驻卡片：账号头 + 我的/热点/对标 三 Tab + 底部同步栏。
 * 小精灵只是面板上的一个按钮，点击才打开 AI 写作面板。
 * 全程只读本地缓存与页面已加载的推文响应，零额外 X 请求，不替用户发送。 */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const C = G.XAM && G.XAM.WorkbenchCore;
  const Sprite = (G.XAM && G.XAM.aiSpriteCore) || { PRO_MASCOT_SVG: '', velocitySvg: function () { return ''; } };
  const EX = G.XAM && G.XAM.ExposureCore;
  if (!C || !EX) {
    console.error('[X-Helper] Workbench skipped: missing dependency', { workbenchCore: !!C, exposureCore: !!EX });
    return;
  }
  if (G.__xamWorkbench) {
    // X can replace its shell after document_start and detach injected nodes.
    // The document_idle pass must reopen the existing instance in that case.
    try { if (G.XAM.workbench && G.XAM.workbench.open) G.XAM.workbench.open({ repair: true }); } catch (e) {}
    return;
  }
  G.__xamWorkbench = true;

  const t = (s) => { try { return (G.XAM && G.XAM.t) ? G.XAM.t(s) : s; } catch (e) { return s; } };
  // 新增文案三语内联（i18n 字典未收录前不裸露中文）；lang() 为函数声明、已提升
  const L3 = (zh, en, ja) => { const l = lang(); return l === 'en' ? en : l === 'ja' ? ja : zh; };
  // 商店版 view.js:129-133 fmtRange：日期区间中文「 ～ 」、英文「 – 」；金额区间 view.js:1942 英文「–」无空格
  const rngSep = () => (lang() === 'en' ? ' – ' : ' ～ ');
  const moneySep = () => (lang() === 'en' ? '–' : ' ～ ');
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  const $ = (id) => document.getElementById(id);
  // 商店版 view.js:4187-4190 radarPostUrl：只认 x.com 的 url，否则数字 id
  // 拼 i/status，再否则为空（调用方据此渲染非链接容器，不留 # 死链）
  const radarPostUrl = (x) => /^https:\/\/(?:www\.)?x\.com\//.test(String((x && x.url) || ''))
    ? x.url
    : /^\d+$/.test(String((x && x.id) || '')) ? 'https://x.com/i/status/' + x.id : '';
  function setReplyDot(on) {
    const d = $('xwbReplyDot') || document.querySelector('#xwbReply .xwb-reply-dot'); if (d) d.hidden = !on;
    // 商店版 view.js:5628-5639 renderPanelActions：待处理时按钮 aria-label 带「，有待处理评论」
    const btn = $('xwbReply');
    if (btn) btn.setAttribute('aria-label', on
      ? L3('评论巡检，有待处理评论', 'Reply Patrol, comments pending', 'コメント巡回、未処理コメントあり')
      : L3('评论区巡检 · 批量起草回复', 'Reply Patrol · Batch draft comments', 'コメント巡回 · 一括返信下書き'));
  }
  const STORE = 'xam_settings_v1';
  const EARN_KEY = 'xam_earnings_v1';
  const EARN_META = 'xam_earnings_sync_v1';
  const DATA_KEY = 'xam_data_v1';
  const POST_ARCHIVE_KEY = 'xam_post_archive_v1';
  const SNAP_KEY = 'xam_post_snaps_v1';
  const PROFILE_KEY = 'xam_account_profile_v1';  // v1.9.202：账号头像/昵称/粉丝快照，跨天缺数据时兜底
  const HOT_TPL_KEY = 'xam_hot_tpl_v1';           // v1.9.202：HomeTimeline 脱敏查询模板（无凭据）
  const HOT_CACHE_KEY = 'xam_hot_cache_v1';       // 24h 热点池持久缓存，打开即有
  const HOT_PEEK_KEY = 'xam_hot_peek_v1';        // 小精灵探头递稿频控/已看/免打扰账本
  const BM_KEY = 'xam_workbench_bm_v1';
  const BM_STATE_KEY = 'xam_benchmarks_v1';
  const VOICE_KEY = 'xam_voice_v1';
  const STUDIO_KEY = 'xam_studio_v1'; // 创作台：选题库/草稿箱/作品/技能/分身设定（本地）
  const ASK_KEY = 'xam_ask_history_v1';
  const TREND_KEY = 'xam_trend_v1';
  const ADVICE_KEY = 'xam_exposure_advice_v1'; // 蓝V洞察 AI 卡缓存（exposure-advice） // AI趋势解读缓存（按账号隔离，2h内复用）
  const POS_KEY = 'xam_workbench_pos_v1';
  const TWEET_SRC = '__XAM_TWEETS__';

  // 线性图标（自绘，非外部素材）：Tab 与工具按钮统一描边风格
  const svg = (d, vb) => '<svg viewBox="' + (vb || '0 0 24 24') + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    me: svg('<path d="M4 20h16"/><path d="M7 20V11M12 20V5M17 20v-6"/>'),
    hot: svg('<path d="M12 3c1 3.5 4 5.5 4 9a4 4 0 0 1-8 0c0-1.6.6-2.7 1.6-3.7.2 1.6 1 2.3 1.8 2.3C12.6 9.5 11 7 12 3z"/>'),
    studio: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    bench: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>'),
    share: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    reply: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M9 12l2 2 4-4"/></svg>',
    // 立即同步：对齐参考 ICONS.sync（双弧双箭头循环图标，viewBox 24、stroke 1.9）
    refresh: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
    setup: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    sparkle: '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M8 1.2 9.6 6.4 14.8 8 9.6 9.6 8 14.8 6.4 9.6 1.2 8 6.4 6.4Z"/></svg>',
    bellOff: '<svg class="cp-bell-ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="cp-bell-body"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H4a1 1 0 0 1-.8-1.6A5.4 5.4 0 0 0 6 11V8c0-.7.1-1.4.4-2"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></g><path class="cp-bell-slash" d="M3 3l18 18"/></svg>',
    trash: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10M6 4.5V3h4v1.5M5 4.5l.5 8.5h5L11 4.5"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    less: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M5.3 8h5.4"/></svg>',
    quote: svg('<path d="M5 17c-1.7 0-3-1.3-3-3V7h7v7c0 2.8-2.2 5-5 5zM16 17c-1.7 0-3-1.3-3-3V7h7v7c0 2.8-2.2 5-5 5z" transform="translate(1 0)"/>'),
    interest: '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" aria-hidden="true"><path d="M8 13.6 2.6 8.2C-.6 4.6 4.1.1 7.5 3.5l.5.6.5-.6c3.4-3.4 8.1 1.1 4.9 4.7Z"/></svg>',
    plus: '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>',
    history: svg('<path d="M4 12a8 8 0 1 1 2.3 5.6M4 12H2.5M4 12l1.8-1.8" transform="translate(1 0)"/><path d="M12 8v4l3 2"/>'),
    lock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2"/></svg>',
    sliders: svg('<path d="M5 7h9M18 7h1M5 12h3M12 12h7M5 17h11M20 17h-1"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="17" r="2"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    importPack: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5V15M7.5 10.5 12 15 16.5 10.5"/><path d="M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    crown: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z"/><path d="M5 21h14"/></svg>',
    calendar: svg('<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 11h16M8 4v4M16 4v4"/>'),
    audience: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M16 5.4a3.2 3.2 0 0 1 0 5.9M17.8 15.4c1.5.7 2.4 2.2 2.7 4.6"/>'),
    tone: svg('<path d="M4 10v4h3l5 4V6l-5 4z"/><path d="M15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10"/>'),
    style: svg('<path d="M5 19c6 0 14-8 14-14-6 0-14 8-14 14z"/><path d="M5 19c0-5 3-9 7-11"/>'),
    info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'),
    active: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#00ba7c"/><path d="M8.5 12.5l2.4 2.4L15.5 9.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4l3 2"/>'),
    followers: svg('<circle cx="10" cy="8" r="3.4"/><path d="M4 20c.7-3.4 3-5.2 6-5.2s5.3 1.8 6 5.2M18.5 8v6M15.5 11h6"/>'),
    traffic: svg('<path d="M4 19L9 12l3.5 3L19 7"/><path d="M14.5 7H19v4.5"/>'),
    earnings: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M15 9.2c-.7-.9-1.8-1.2-3-1.2-1.7 0-3 .9-3 2.1 0 2.9 6 1.6 6 4 0 1.2-1.3 2-3 2-1.2 0-2.3-.4-3-1.3"/>'),
    tplStory: svg('<path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h5"/>'),
    tplQuote: svg('<path d="M4 6h16v9H9l-5 4z"/><path d="M8 10h8"/>'),
    tplList: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6l1 1 1.8-2M4.5 12l1 1 1.8-2M4.5 18l1 1 1.8-2"/>'),
    tplContra: svg('<path d="M8 7h11M15 3.5 19 7l-4 3.5M16 17H5M9 13.5 5 17l4 3.5"/>'),
    log: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-5"/><path d="M9.5 15.5 12 18l2.5-2.5"/></svg>', // 商店版 view.js ICONS.log
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>'),
    grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    doc: svg('<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    article: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 15h7"/>'),
    chat: svg('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    chevL: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    chevR: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1.2-1 2.1h-5c0-.9-.3-1.6-1-2.1A6 6 0 0 1 12 3z"/>'),
    bookmark: svg('<path d="M7 4h10v16l-5-3.5L7 20z"/>'),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
    check: svg('<path d="M4.5 12.5l5 5L19.5 7"/>'),
    chev: svg('<path d="M6 9l6 6 6-6"/>'),
    collapse: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
    // X 官方认证徽标（蓝色勾盾，与 X 页面一致）
    tabStudio: '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 2.5H4a2 2 0 0 0-2 2V12a2 2 0 0 0 2 2h7.5a2 2 0 0 0 2-2V9"/><path d="M11.8 2a1.56 1.56 0 0 1 2.2 2.2L8.4 9.8l-2.9.7.7-2.9Z"/></svg>',
    tabMe: '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13.5h11"/><path d="M4.2 11V8.2M8 11V4.5M11.8 11V6.5"/></svg>',
    tabRadar: '<svg class="tab-ic" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/></svg>',
    tabBench: '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="2.9"/><circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none"/></svg>',
    verified: '<svg viewBox="0 0 22 22" width="13" height="13" aria-hidden="true" style="flex:none"><path fill="#1d9bf0" d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"/><path fill="#fff" d="M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"/></svg>'
  };
  const ic = (n) => '<span class="xwb-ic" aria-hidden="true">' + (IC[n] || '') + '</span>';
  // 黑气泡提示（替代原生 title 白底提示）：悬停/聚焦由 onTipOver 统一驱动
  const GH_ICON = '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>'; // 原版 view.js:520
  // 正文 title 照原版 tweetTitleAttr：译文+空行+原文：原文
  const tweetTitleAttr = (shown, original) => esc(shown && original && shown !== original
    ? shown + '\n\n' + L3('原文：', 'Original: ', '原文：') + original : (shown || original || ''));
  const velTitle = (vel) => esc(L3('曝光流速：约 ' + Math.round(vel).toLocaleString('en-US') + '/小时',
    'Velocity: ~' + Math.round(vel).toLocaleString('en-US') + '/h',
    '表示速度：約 ' + Math.round(vel).toLocaleString('en-US') + '/時'));
  // 面板流速徽章照原版 view.js:3811-3816 fmtVelocity：k/M 恒保留一位小数向零截断
  // （10.0k/h、930.1k/h、1.0M/h），与信息流徽章 radar.formatVelocity 去 .0 口径不同，
  // 面板三处徽章+悬浮卡 value 统一走此口径，不动 core.velocityText（信息流口径）
  const panelVelocityText = (v) => {
    if (!Number.isFinite(v) || v <= 0) return '0/h';
    const trunc1 = (unit) => (Math.floor((Math.abs(v) + 1e-9) / (unit / 10)) / 10).toFixed(1);
    if (v >= 1000000) return trunc1(1000000) + 'M/h';
    if (v >= 1000) return trunc1(1000) + 'k/h';
    return Math.floor(v) + '/h';
  };
  // 流速富卡照原版 view.js:3818 renderVelocityBadge（data-tip+tabindex）
  const velTipHtml = (vel, views) => {
    const num = Number.isFinite(vel) && vel > 0 ? vel : 0;
    const hours = num > 0 && views > 0 ? views / num : null;
    return '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
      spirit: 'views', value: panelVelocityText(num), title: L3('曝光流速', 'View velocity', '表示速度'),
      source: L3('X 原帖的曝光量和发布时间', 'Views and publication time on X', 'X 投稿の表示数と投稿時刻'),
      formula: L3('累计曝光 ÷ 统计时长', 'Views ÷ elapsed hours', '累計表示 ÷ 経過時間'),
      steps: hours ? [[L3('累计曝光', 'Views', '累計表示'), Math.round(views).toLocaleString('en-US')], [L3('统计时长', 'Elapsed time', '経過時間'), L3((+hours.toFixed(2)) + ' 小时', (+hours.toFixed(2)) + 'h', (+hours.toFixed(2)) + ' 時間')]] : [],
    }) + '</span>';
  };
  // 支付 logo 照原版 view.js:1257-1289
  const PAY_LOGOS = {
    alipay: `<svg class="pay-ic pay-alipay" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect width="24" height="24" rx="5.5" fill="#1677FF"/>
      <path d="M12 4.6v3.1M7.1 7.7h9.8M8.3 10.6h7.4c-.9 2.4-2.8 4.4-5.4 5.5-1.9.8-3.9.4-4.3-.9-.4-1.3.7-2.6 2.7-2.8 2.2-.2 5.4 1.2 10.1 3.7" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    wechat: `<svg class="pay-ic pay-wechat" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <rect width="24" height="24" rx="5.5" fill="#07C160"/>
      <path fill="#ffffff" d="M12 5.4c-4.2 0-7.5 2.7-7.5 6 0 1.8 1 3.4 2.6 4.5l-.7 2.5 2.7-1.4c.9.2 1.9.4 2.9.4 4.2 0 7.5-2.7 7.5-6s-3.3-6-7.5-6Z"/>
      <path d="M8.9 11.4l2.1 2.1 4.2-4.1" fill="none" stroke="#07C160" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    card: `<svg class="pay-ic pay-card" viewBox="0 0 24 18" width="18" height="13" aria-hidden="true">
      <rect x="0.5" y="1" width="23" height="16" rx="3.2" fill="#1d4ed8"/>
      <rect x="0.5" y="4.4" width="23" height="3" fill="#0f172a" fill-opacity="0.38"/>
      <rect x="3.5" y="9.8" width="4.8" height="3.6" rx="0.9" fill="#fbbf24"/>
      <rect x="11.5" y="11" width="8.5" height="1.8" rx="0.9" fill="#bfdbfe" fill-opacity="0.85"/>
    </svg>`,
    visa: `<svg class="pay-ic pay-visa" viewBox="0 0 60 20" width="31" height="11" aria-hidden="true">
      <path fill="#f7b600" d="M2 3.2h6.8l1.7 8.4L6.8 6c-.5-.8-1.4-1.5-2.7-2L2 3.2Z"/>
      <path class="pay-visa-txt" d="M15.4 3.2h4.4l-5.7 13.6H9.6L6.6 5.6c2.6 1.5 4.4 3.6 5.1 6.1l3.7-8.5Zm9.1 0-2.9 13.6h-3.6l2.9-13.6h3.6Zm11.7 1.3-.9 2.9c-.9-.4-2-.7-3.2-.7-1.5 0-2.2.5-2.2 1.2 0 .8 1.1 1.2 2.4 1.8 2.2 1 3.3 2.1 3.3 3.9 0 2.9-2.5 4.5-6.2 4.5-1.8 0-3.5-.4-4.5-.9l.9-3c1.1.5 2.4.9 3.8.9 1.3 0 2.3-.5 2.3-1.3 0-.8-.8-1.2-2.2-1.8-1.8-.8-3.5-1.9-3.5-4.1 0-2.7 2.4-4.4 5.9-4.4 1.6 0 3 .3 4 .9ZM44.4 3.2h3.4l2.9 13.6h-3.4l-.4-2.1h-4.4l-.9 2.1h-3.8l6.6-13.6Zm-.5 4.2-2.1 4.8h3l-.9-4.8Z"/>
    </svg>`,
    mastercard: `<svg class="pay-ic pay-mc" viewBox="0 0 26 16" width="21" height="13" aria-hidden="true">
      <circle cx="9.2" cy="8" r="6.2" fill="#EB001B"/>
      <circle cx="16.8" cy="8" r="6.2" fill="#F79E1B"/>
      <path fill="#FF5F00" d="M13 3.1a6.2 6.2 0 0 1 0 9.8 6.2 6.2 0 0 1 0-9.8Z"/>
    </svg>`,
    apple: `<svg class="pay-ic pay-apple" viewBox="0 0 18 22" width="11" height="13" aria-hidden="true">
      <path fill="currentColor" d="M14.7 11.7c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.7 0-3.2 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.4 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.7-1.1-2.7-3.9ZM12.3 4.5c.7-.8 1.1-2 1-3.1-1 .1-2.1.6-2.8 1.4-.6.7-1.1 1.9-1 3 1.1.1 2.2-.5 2.8-1.3Z"/>
    </svg>`,
    google: `<svg class="pay-ic pay-google" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/>
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.4 7.3 24 12 24Z"/>
      <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1Z"/>
      <path fill="#EA4335" d="M12 4.7c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.3 2.6 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5Z"/>
    </svg>`,
    shield: `<svg class="pay-shield" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
      <path d="M8 1.5 13 3.6v4.1c0 3.2-2.1 5.8-5 6.8-2.9-1-5-3.6-5-6.8V3.6L8 1.5Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M5.6 8.1l1.7 1.7 3.2-3.4" fill="none" stroke="var(--ok)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
  };
  // 商店版 view.js:859 exactCount：非有限数显「—」，未知(null)不得经 C.num 变成 0
  const exactCount = (v) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—'; };

  // 涨跌箭头原样移植商店版 view.js:755-777 CHANGE_ARROW/metricChange/renderMetricChange：
  // 圆弧箭头、下降 scaleY(-1) 翻转、浅色 #22795e/#b44b53（深色 CSS 覆盖 #64c4a2/#f48e95）。
  // 261 只改了曝光卡 pctTxt 一处且用直斜箭头+亮绿亮红，今日/近7天仍 ▲▼、悬浮窗另一套色。
  const CHANGE_ARROW = 'M3 13Q9.2 12 10 3.4M4.3 6.5Q8.9 2.5 10 3Q11.2 3.4 13.4 8.2';
  function metricChangeHtml(changePct, digits) {
    if (!Number.isFinite(changePct)) return '';
    if (changePct === 0) return '<span class="xwb-delta">0%</span>';
    const pct = changePct * 100, magnitude = Math.abs(pct);
    const rounded = digits && magnitude < 100 ? Number(magnitude.toFixed(digits)) : Math.abs(Math.round(pct));
    const amount = rounded === 0 ? (digits ? '<0.1%' : '<1%') : rounded > 999 ? '999%+' : rounded + '%';
    const dir = pct > 0 ? 'up' : 'down';
    return '<span class="xwb-delta ' + dir + '" style="--change-color:' + (pct > 0 ? '#22795e' : '#b44b53') +
      '" role="img" aria-label="' + (dir === 'up' ? L3('上升', 'Up', '上昇') : L3('下降', 'Down', '低下')) + ' ' /* 商店版 view.js:850 */ + esc(amount) + '">' + // 商店版 view.js:851-856 amount 含 <1% 须 esc
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + CHANGE_ARROW + '"/></svg>' + esc(amount) + '</span>';
  }

  let root = null;
  let workbenchStarted = false;
  let tab = 'me';
  let collapsed = false;
  let settings = {}; let settingsLoaded = false; let aiCfg = {};
  let earnings = null;
  let account = null;
  let cycle = null;   // earningsEstimate 结果（真实计算，含 payDate/est/ratio/window）
  let radarItems = [];
  let myPosts = [];
  let postArchive = null;
  let earnMeta = null;
  let contentSync = null; // xam_earnings_content_v1 {posts,updatedAt}
  let snaps = {};
  let expState = { scope: 'today', kind: 'all', mode: 'published', todayMode: 'published', chart: 'blue', page: 1 };
  let celebrateSeen = null; // {handle:at} 蓝V大神庆祝弹窗防重复（按账号）
  let trendAt = 0;
  let expPortal = null;
  let benchmarks = [];
  let benchState = null;
  let voiceSel = { mode: 'self', handle: '' };
  let bmGroup = 'all';
  let bmDetail = '';
  let bmRange = 7, bmSort = 'views', bmListSort = 'avg', bmQuery = '';
  let wbAiBusy = 0; // AI 生成中：学者/主精灵进入施法态
  let bmInsight = {}; // postId -> insight | 'loading'
  let bmBreak = null, bmBreakPortal = null; // 爆款拆解弹窗 {key,handle,id,state}
  let bmLoading = {}; // handle(lower) -> true 拉取中
  let bmDrawer = null, bmSync = null, bmAddError = ''; // 商店版 main.js:63/8046 bmAddError
  let bmImportOpen = false, bmImportUpdateCards = false; // 商店版 main.js:73 bmPackUpdateCards 默认关，打开导入时重置
  let bmStyleBusyHandle = '', bmStyleError = null; // 商店版 main.js ui.bmStyleBusyHandle/bmStyleError
  let bmPresetOpen = false; // 官方精选包面板（与导入/分享面板互斥）
  let earnLoaded = false; // 收益数据是否已完成首次本地读取（骨架屏判定）
  let hotRec = null; // __XAM_HOT_RES__ 最近同步记录（热点限流分型）
  let bmShareOpen = false, bmShareSel = null, bmShareCards = true; // 分享包:开关/已选handle集合(null=全选)/附带风格卡 // 推荐抽屉开关(null=无分身时默认展开) / 同步进度{done,total}
  let tipEl = null, tipFor = null;
  let spiritMenu = null, spiritHoverInst = null; // 精灵菜单 portal（原版 main.js spiritMenu/spiritHover）
  let hitKind = 'short';
  let hitDays = 7;
  let hitSort = 'views';
  let formulaAutoTried = '';
  let formulaError = null; // {key,msg} 商店版 view.js:2295 formulaError/formulaErrorKey 切片键控错误条
  let myFormula = null; // {text,topics,at,days} AI 爆款公式缓存
  let polishTpl = 'natural', polishOut = '', insightTopic = 'followers', insightOut = '';
  // v0.1.21 复查补齐：区间汇总/自由提问/趋势解读/分身形象/图库/热点动效状态
  let insightRange = 28, askOut = '', askHistory = [], trendOut = '';
  let trendBusy = false, trendFailed = false, trendRetryAt = 0, trendNoteShown = false, trendExpanded = true, trendIds = [], trendTimer = 0, trendTickTimer = 0;
  let trendPool = [], trendSnap = null, trendLang = '';
  let adviceEntry = null, adviceBusy = false, adviceTimer = 0;
  let voiceLooks = {}, galleryItems = [], galleryIndex = -1, galleryEl = null;
  let studioLib = null, studioSnapIds = null, studioKind = 'topic', studioScreen = 'works', studioQuery = '', articleOut = '', skillImportMsg = '';
  let studioDay = ''; // 学习日历选中的日期 key（空=今天）
  let learnHistoryOpen = false; // 学习日历「查看全部记录」展开（商店版 studio-view.js:143-145 historyOpen）
  let portalSyntheticOk = false; // body 级 portal 内部程序化 click 放行标记（键盘 Enter 转 click 用）
  let skillPreview = null, skillPackRemoveArm = false, libRemoveArm = '', bmFormulaBusyHandle = ''; // 商店版 studio-actions.js:324/388 两段确认；公式解读 busy 防重入 // 技能装配预览 {kind:'single'|'bundle'|'import', title, candidates:[], preview}，确认前不装配
  let studioDraftInputs = {}; // 三屏切换暂存未保存输入
  let compareOut = null, contrastOut = '', resetArm = false, personaLookSel = 'star-blue';
  let voicePickerOpen = false, voicePickerHover = false, voicePickerTimer = 0, activePersona = ''; // 分身选择器悬浮（原版 studio-actions hoverPicker 100ms/close 260ms）
  let articleWorkId = '', articleProposalText = '', articleSaveTimer = 0; // 文章自动保存 workId/提案（原版 queueArticle 400ms）
  let articleMedia = { photos: [], pictures: [], picture: null, busy: '', note: '' }; // 素材链接配图（原版 copilot media[idx] 形状，main.js:2520-2628）
  let articleMediaSeq = 0; // 找图代际：切卡/新一轮作废在飞结果（原版 current() 守卫）
  let shareMood = 'plain', bmImportPreview = null, bmImportText = '', bmCardEdit = null, tzQuery = '', tzPopOpen = false; // 导入芯片预览/导入文本暂存/风格卡内联编辑{handle,draft,original}
  let hotSeenIds = null; // null=首次渲染不播入场动画
  const DIAG_LOG_KEY = 'xam_diag_logs_v1'; // 诊断事件日志环（最近 200 条脱敏）
  let diagLogs = null; let diagFlushTimer = null;
  function recordDiag(level, event, data) {
    try {
      const entry = { ts: Date.now(), level: level || 'info', event: String(event || ''), data };
      if (diagLogs === null) {
        diagLogs = C.appendDiagEntry([], entry);
        chrome.storage.local.get([DIAG_LOG_KEY], (r) => {
          const stored = r && Array.isArray(r[DIAG_LOG_KEY]) ? r[DIAG_LOG_KEY] : [];
          let merged = stored.slice(-C.DIAG_MAX_LOGS);
          for (const it of diagLogs) merged = C.appendDiagEntry(merged, it);
          diagLogs = merged; scheduleDiagFlush();
        });
        return;
      }
      diagLogs = C.appendDiagEntry(diagLogs, entry);
      scheduleDiagFlush();
    } catch (e) {}
  }
  function scheduleDiagFlush() {
    if (diagFlushTimer) return;
    diagFlushTimer = setTimeout(() => {
      diagFlushTimer = null;
      try { if (diagLogs) chrome.storage.local.set({ [DIAG_LOG_KEY]: diagLogs }); } catch (e) {}
    }, 300);
  }
  // 显示方式：新用户默认嵌入右侧栏；存量 float 一律尊重不强改（v1.9.258，
  // v1.9.257 强改 dock 且未真嵌入曾致面板满屏）。设置未加载完先按悬浮，
  // 避免 float 用户被先嵌入再搬回。
  function isDockMode() { return !(settings && settings.wbDisplayMode === 'float'); }
  // 统计时区解析：auto 按语言 zh→上海/en→纽约/其他系统（对齐 XGuru tz）
  function resolveZone() {
    let z = settings && typeof settings.timezone === 'string' ? settings.timezone : '';
    // 迁移前原始设置兜底：旧默认上海且未迁移标记时按 auto 解析
    if (z === 'Asia/Shanghai' && !(settings && settings.tzV >= 2)) z = 'auto';
    const S = G.XAM && G.XAM.settings;
    if (S && typeof S.resolveTimezone === 'function') return S.resolveTimezone(z, lang());
    if (z && z !== 'auto') { try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return z; } catch (e) {} }
    const l = lang();
    if (l === 'zh') return 'Asia/Shanghai';
    if (l === 'en') return 'America/New_York';
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }
  function panelHandle() { return (account && account.handle) || (settings && settings.selfHandle) || ''; }
  // 热点少看 per-account 分账键：当前账号 handle（原版 store.js 按 handle 分区）
  function hotLessHandle() { return String(panelHandle() || '').replace(/^@+/, '').toLowerCase(); }
  const UI_PREF_KEY = 'xam_ui_v1';
  // UI 偏好存 chrome.storage（缺陷#45，对齐原版全存 chrome.storage）；
  // 旧 x.com origin localStorage 首次迁移后删除，清站点数据不再丢偏好。
  let uiPrefsLoaded = false, uiPrefsSaveT = 0;
  function uiPrefsSnapshot() { return { tab, collapsed, bmRange, bmSort, bmGroup, hitKind, hitDays, hitSort, shareMood, polishTpl, insightTopic, studioKind, studioScreen }; }
  function applyUiPrefs(raw) { const u = C.normalizeUiPrefs(raw);
    tab = u.tab; collapsed = u.collapsed; bmRange = u.bmRange; bmSort = u.bmSort; bmGroup = u.bmGroup;
    hitKind = u.hitKind; hitDays = u.hitDays; hitSort = u.hitSort; shareMood = u.shareMood;
    polishTpl = u.polishTpl; insightTopic = u.insightTopic; studioKind = u.studioKind; studioScreen = u.studioScreen; }
  function saveUiPrefs() {
    if (!uiPrefsLoaded) return; // 加载完成前不写，避免默认值覆盖存量
    clearTimeout(uiPrefsSaveT);
    uiPrefsSaveT = setTimeout(() => { try { chrome.storage.local.set({ [UI_PREF_KEY]: uiPrefsSnapshot() }); } catch (e) {} }, 250);
  }
  (function loadUiPrefs() {
    let legacy = null;
    try { legacy = JSON.parse(localStorage.getItem(UI_PREF_KEY) || 'null'); } catch (e) {}
    if (legacy) applyUiPrefs(legacy); // 先用旧值渲染，chrome.storage 回来再校正
    try {
      chrome.storage.local.get(UI_PREF_KEY, (r) => {
        if (chrome.runtime && chrome.runtime.lastError) { uiPrefsLoaded = true; return; }
        const stored = r && r[UI_PREF_KEY];
        if (stored) { applyUiPrefs(stored); if (root) { applyCollapse(); render(); } }
        else if (legacy) { try { chrome.storage.local.set({ [UI_PREF_KEY]: uiPrefsSnapshot() }); } catch (e) {} }
        try { localStorage.removeItem(UI_PREF_KEY); } catch (e) {}
        uiPrefsLoaded = true;
      });
    } catch (e) { uiPrefsLoaded = true; }
  })();
  let lastSyncAt = 0;
  let wbSetOpen = false, wbSetTab = 'general', wbDraft = null, wbClearArm = false;
  let wbMemberOpen = false, wbPlan = 'annual', wbLicMsg = '';
  // 版本更新提示（对齐 XGuru 0.1.26 main.js ui.updateRaw/updateBadge/updateForceCard）
  let updateRaw = null, updateBadge = false, updateForceCard = false, updateCtrl = null;
  const hadRuntimeId = (() => { try { return !!(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id); } catch (e) { return false; } })();
  let refreshToastShown = false;
  // 审计 C 批：Grok 周额度 / Pro 客户端状态 / 庆祝第二步 / 聚光灯
  let grokQuota = null, grokQuotaBusy = false;
  let proSyncState = { phase: 'idle', lastSyncAt: null, note: '', code: '' };
  let proQuota = null, proPacks = null, proPacksBusy = false, proTrial = null, proBusy = false;
  let celebrateStep = 1, celebratePersonaDraft = null, proTrialUrlDraft = '';
  let onboardDismissed = false; // 原版 dismiss-onboard 会话内关闭 view.js:2107/main.js:4606
  let spotlightEl = null, spotlightStepShown = null, spotlightDismissed = null, homeHintPending = null;
  const brain = () => G.XAM && G.XAM.AiBrain;
  const onboardCore = () => G.XAM && G.XAM.OnboardingCore;
  let patrolOpen = false, patrolDraft = null, patrolBlacklist = [], patrolPortal = null, patrolBlacklistLoaded = false;
  let analysisOpen = false, analysisPortal = null, analysisTopic = 'verified', analysisQ = '', analysisHistOpen = false, analysisOut = '', analysisBusy = false;
  let analysisHistAll = false, analysisHistSel = -1, analysisHistTimer = null, analysisHistHover = null; // 历史悬浮菜单：最近5条/全部展开/当前条
  let acctMenuOpen = false; // 面板头 Pro 账号下拉（已开通时点徽章展开，未开通直达会员页）
  const earnHidden = () => !!(settings && settings.earningsHidden);
  const moneyText = (v) => earnHidden() ? '****' : C.money(v);
  const MENU_WRITE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const MENU_ANALYZE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/></svg>';
  const EYE_OPEN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/></svg>';
  const EYE_CLOSED = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5c2.4 2.8 5.4 4.2 9 4.2s6.6-1.4 9-4.2"/><path d="M5.5 12.6 4.4 15"/><path d="M9.2 13.9 8.7 16.5"/><path d="M12.8 14.1l.4 2.6"/><path d="M16.4 13.3l1.1 2.4"/><path d="M19.6 11.4l1.7 1.9"/></svg>';


  function onSettings(s) { settings = s || {}; settingsLoaded = true; applyVisibility(); applyDisplayMode(); }
  function applyDisplayMode() {
    if (!root) return;
    dockObsUntil = Date.now() + 15000; // 模式切换后给侧栏渲染留观察窗
    syncDockMount();
  }
  /* ---------- 右侧栏真嵌入（v1.9.258，移植 XGuru embedSidebar 挂载逻辑） ----------
   * v1.9.257 只加 .xwb-dock 类未移 DOM，fixed + width:100% 铺满全屏。
   * 现在：找到侧栏挂载点才移入并加 .xwb-embedded（sticky + width:100%）；
   * 找不到（窄屏/路由变化/侧栏未渲染）自动回退悬浮（fixed + 340px），
   * MutationObserver + 1.2s 路由巡检重试，侧栏消失回退。CSS 另有未嵌入限宽兜底。 */
  let dockEmbedded = false, dockObserver = null, dockObsRaf = 0, dockObsUntil = 0, dockLastPath = '';
  let dockRouteAt = 0, dockWaitHide = false; // 路由切换时刻/防闪等待（原版 bootAt 2.5s）
  // 无右侧栏路由（原版 main.js isNoSidebarRoute）：数据分析/创作者后台即使
  // 页面有侧栏也不嵌入，直接悬浮右下；私信/设置本就不在面板白名单内。
  function isNoSidebarRoute() {
    return /^\/(messages|i\/account_analytics|i\/jf\/|settings\/)/.test(location.pathname);
  }
  function findSearchBar(col) {
    const form = col.querySelector('form[role="search"]') || col.querySelector('[data-testid="SearchBox_Search_Input"]');
    if (!form) return null;
    let el = form;
    while (el && el !== col) {
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed') return el;
      if (pos === 'sticky') {
        const r = el.getBoundingClientRect();
        if (r.height >= 24 && r.height <= 120) return el;
      }
      el = el.parentElement;
    }
    let candidate = null;
    el = form;
    while (el && el !== col) {
      const p = el.parentElement;
      if (p && p.children.length >= 2 && p.getBoundingClientRect().width >= 240) {
        const r = el.getBoundingClientRect();
        if (r.height >= 24 && r.height <= 120) candidate = el;
      }
      el = p;
    }
    return candidate;
  }
  function findSidebarColumn() {
    const byTestId = document.querySelector('[data-testid="sidebarColumn"]');
    if (byTestId) return byTestId;
    if (typeof window === 'undefined' || window.innerWidth < 980) return null;
    const primary = document.querySelector('[data-testid="primaryColumn"]');
    const header = document.querySelector('header');
    const seeds = [...document.querySelectorAll('aside, [role="complementary"], form[role="search"], [data-testid="SearchBox_Search_Input"]')];
    for (const seed of seeds) {
      if ((header && header.contains(seed)) || (primary && primary.contains(seed))) continue;
      if (seed.closest && seed.closest('nav')) continue;
      const seedMain = seed.closest && seed.closest('main');
      if (seedMain && seedMain.getBoundingClientRect().width <= 760) continue;
      let el = seed;
      let best = null;
      while (el && el.tagName !== 'MAIN' && el !== document.body && el !== document.documentElement) {
        const r = el.getBoundingClientRect();
        if (r.width >= 260 && r.width <= 480 && r.left >= window.innerWidth * 0.5) best = el;
        el = el.parentElement;
      }
      if (best) return best;
    }
    return null;
  }
  const EMBED_GAP = 12;
  function embedTop() {
    const col = findSidebarColumn();
    const bar = col && findSearchBar(col);
    const pos = bar ? getComputedStyle(bar).position : '';
    const pinned = pos === 'fixed' || pos === 'sticky';
    const rawBottom = pinned && bar ? bar.getBoundingClientRect().bottom : 0;
    const bottom = rawBottom > 0 && rawBottom <= 160 ? rawBottom : 0;
    return Math.round(bottom) + EMBED_GAP;
  }
  function applyEmbedMetrics() {
    if (!root || !dockEmbedded) return;
    const top = embedTop();
    const maxH = Math.max(240, window.innerHeight - top - 16);
    if (root.style.top !== top + 'px') root.style.top = top + 'px';
    if (root.style.getPropertyValue('--xp-max-h') !== maxH + 'px') root.style.setProperty('--xp-max-h', maxH + 'px');
  }
  function findSidebarSlot() {
    const col = findSidebarColumn();
    if (!col || !col.isConnected) return null;
    if (col.getBoundingClientRect().width < 260) return null;
    const bar = findSearchBar(col);
    if (bar && bar.parentElement && bar.parentElement.getBoundingClientRect().width >= 240) {
      let after = bar;
      const next = bar.nextElementSibling;
      if (next && next !== root && next.children.length === 0) after = next; // 搜索框占位块
      return { container: bar.parentElement, after };
    }
    const stickyRoot = [...col.querySelectorAll('div')].find((d) => {
      const pos = getComputedStyle(d).position;
      return pos === 'sticky' && d.getBoundingClientRect().width >= 240;
    }) || col;
    const cards = stickyRoot.querySelectorAll('aside, section, article');
    let firstCard = null;
    for (const c of cards) {
      if (c !== col && c.getBoundingClientRect().width >= 200) { firstCard = c; break; }
    }
    if (firstCard) {
      let best = null;
      let el = firstCard;
      while (el && el.parentElement && el.parentElement !== col) {
        const p = el.parentElement;
        if (stickyRoot !== col && !stickyRoot.contains(p)) break;
        if (p.children.length >= 2) {
          const cs = getComputedStyle(p);
          if (cs.display === 'flex' && cs.flexDirection === 'column' && p.getBoundingClientRect().width >= 240) {
            best = { container: p, before: el };
          }
        }
        el = p;
      }
      if (best) return best;
      if (firstCard.parentElement && firstCard.parentElement.getBoundingClientRect().width >= 240) {
        return { container: firstCard.parentElement, before: firstCard };
      }
    }
    const stack = [stickyRoot, ...stickyRoot.querySelectorAll('div')].find((d) => {
      if (d === root) return false;
      const cs = getComputedStyle(d);
      if (cs.display !== 'flex' || cs.flexDirection !== 'column') return false;
      if (d.getBoundingClientRect().width < 240) return false;
      return [...d.children].some((ch) => ch !== root && ch.getBoundingClientRect().height >= 24);
    }) || stickyRoot;
    const firstChild = [...stack.children].find((ch) => ch !== root && ch.getBoundingClientRect().height >= 24 && ch.getBoundingClientRect().width >= 200);
    if (!firstChild) return null;
    if (firstChild.querySelector && firstChild.querySelector('form[role="search"], [data-testid="SearchBox_Search_Input"], input[type="search"]')) {
      return { container: stack, after: firstChild };
    }
    return { container: stack, before: firstChild };
  }
  function stopDockObserver() {
    if (dockObserver) { dockObserver.disconnect(); dockObserver = null; }
  }
  function startDockObserver() {
    if (dockObserver || !document.documentElement || typeof MutationObserver === 'undefined') return;
    dockObserver = new MutationObserver(() => {
      if (dockObsRaf) return;
      dockObsRaf = requestAnimationFrame(() => {
        dockObsRaf = 0;
        if (Date.now() > dockObsUntil) { stopDockObserver(); return; }
        syncDockMount();
      });
    });
    dockObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  function fallbackFloat() {
    if (!root) return;
    const wasEmbedded = dockEmbedded;
    dockEmbedded = false;
    root.classList.remove('xwb-embedded');
    if (root.parentElement !== document.body && document.body) document.body.appendChild(root);
    root.style.left = ''; root.style.top = ''; root.style.right = ''; root.style.bottom = '';
    root.style.visibility = '';
    root.style.removeProperty('--xp-max-h');
    if (wasEmbedded || !root.style.left) applySavedPos();
  }
  function syncDockMount() {
    if (!root) return;
    try {
      const dock = isDockMode();
      root.classList.toggle('xwb-dock', !!dock);
      // 设置未加载 / float 模式 / 路由隐藏 / 无侧栏路由（数据分析·创作者后台，
      // 原版 isNoSidebarRoute）：悬浮形态，绝不撑满、不嵌入
      if (!dock || !settingsLoaded || root.hidden || isNoSidebarRoute()) { stopDockObserver(); fallbackFloat(); return; }
      // 已稳定嵌入：保持原位（防滚动虚拟化误跳），仅校正吸附指标；
      // 搜索框后出现时挪到搜索框正下方（与原版同口径）
      if (dockEmbedded && root.isConnected) {
        const col = findSidebarColumn();
        if (col && col.contains(root) && col.getBoundingClientRect().width >= 260) {
          const bar = findSearchBar(col);
          const prev = root.previousElementSibling;
          const atTop = !bar || prev === bar || (prev && prev.previousElementSibling === bar && prev.children.length === 0);
          if (atTop) { applyEmbedMetrics(); return; }
        }
      }
      const slot = findSidebarSlot();
      if (!slot) {
        // 嵌入模式下路由切换后 2.5s 内等右侧栏出现，避免先在右下角闪烁
        // 再跳进侧栏（原版 syncMount 同口径）；此前本就悬浮可见时不藏。
        if (dockWaitHide && Date.now() - dockRouteAt < 2500) {
          root.style.visibility = 'hidden';
          if (Date.now() < dockObsUntil) startDockObserver();
          return;
        }
        dockWaitHide = false;
        fallbackFloat();
        if (Date.now() < dockObsUntil) startDockObserver();
        return;
      }
      const needMove = root.parentElement !== slot.container || !root.isConnected ||
        (slot.after && root.previousElementSibling !== slot.after) ||
        (slot.before && root.nextElementSibling !== slot.before);
      if (needMove) {
        if (slot.after && slot.after.parentElement === slot.container) {
          slot.container.insertBefore(root, slot.after.nextSibling);
        } else if (slot.before && slot.before.parentElement === slot.container) {
          slot.container.insertBefore(root, slot.before);
        } else {
          slot.container.prepend(root);
        }
      }
      dockEmbedded = true;
      dockWaitHide = false;
      root.classList.add('xwb-embedded');
      root.style.left = ''; root.style.right = ''; root.style.bottom = ''; root.style.visibility = '';
      stopDockObserver();
      applyEmbedMetrics();
    } catch (e) {
      // 嵌入任何异常都回退悬浮限宽，宁可悬浮不可满屏
      try { fallbackFloat(); } catch (err) {}
    }
  }

  function applyVisibility() {
    if (!root) return;
    // 路由白名单（对齐 XGuru 商店版）：主页/探索/通知/搜索/历史/创作者后台/
    // 数据分析/帖子详情/本人主页才显示，其余完全隐藏。
    root.hidden = !C.panelRouteAllowed(location.pathname, panelHandle());
    if (root.hidden && updateCtrl) updateCtrl.hide();
    checkContextInvalidated();
    if (root.hidden) { try { hideSpiritMenu(); } catch (e) {} try { closeAnalysis(); } catch (e) {} try { closeExposure(); } catch (e) {} try { closeGallery(); } catch (e) {} try { closePatrolSettings(); } catch (e) {} try { closeBreakdown(); } catch (e) {} try { hideTip(); } catch (e) {} try { hideSpotlight(); } catch (e) {} try { metricQueue = []; closeMetric(); } catch (e) {} try { if (periodHost) { periodHost.remove(); periodHost = null; } } catch (e) {} } // 原版 hidePanelUi 清 tip/spotlight/metric 队列，防残留私信/设置页   // 残留全屏 portal 一并清，防路由切换后空壳拦截整页点击
    if (expPortal && !expPortal.isConnected) { expPortal = null; unlockScroll('exposure'); }
    if (analysisPortal && !analysisPortal.isConnected) { analysisPortal = null; analysisOpen = false; unlockScroll('analysis'); }
    // 面板从隐藏路由回来时，把排队等待的数据提醒气泡补弹在面板旁
    if (!root.hidden) { try { if (metricQueue.length) showMetricNext(); } catch (e) {} }
    // 路由变化重启侧栏观察窗；每次巡检重试嵌入、侧栏消失回退悬浮。
    // 首次挂载或此前嵌入态切路由时启用 2.5s 防闪等待（原版 bootAt 口径）。
    if (location.pathname !== dockLastPath) {
      dockWaitHide = !dockLastPath || dockEmbedded;
      dockLastPath = location.pathname;
      dockRouteAt = Date.now();
      dockObsUntil = Date.now() + 15000;
      try { showPeriodReference(); } catch (e) {} // 原版 main.js:3630 路由变化触发 analytics 深链
      // 原版 main.js:3633-3634 handleRouteChange 重启 watchOcrPage/watchAnalyticsPaywall
      try { watchRewardsPage(); } catch (e) {}
    }
    syncDockMount();
    refreshHotPostTimes();
  }

  // 收益页/付费墙页状态捕获：pending/paused/eligible 标签、达标进度 current/target、
  // Premium 锁定态落 EARN_META（与 earnings-ui 同一存储，合并写不整包覆盖）。
  let rewardsSig = '';
  function checkRewardsPage() {
    try {
      const path = location.pathname || '';
      const onRewards = /^\/i\/jf\/creators\/original_content_rewards/.test(path);
      const SC = G.XAM && G.XAM.EarningsSyncCore;
      if (!SC) return '';
      // 只在收益/付费墙/数据分析页读页面文字（watchRewardsPage 有界轮询驱动）
      const relevant = onRewards || /^\/i\/(jf\/creators\/analytics_paywall|account_analytics)/.test(path);
      if (!relevant) return '';
      const main = document.querySelector('main[role="main"]') || document.querySelector('main');
      const text = main ? String(main.innerText || '') : '';
      // 商店版 main.js:3520-3523 watchAnalyticsPaywall：付费墙文案常在 dialog 里，
      // texts = 全部 [role=dialog] innerText + main innerText，只读 main 会漏判
      const texts = Array.from(document.querySelectorAll('[role="dialog"]')).map((d) => d.innerText || '');
      if (main) texts.push(text);
      const paywall = SC.isAnalyticsPaywall(path, texts);
      if (!onRewards && !paywall) return '';
      let patch = null;
      if (paywall) patch = { analyticsLocked: true };
      if (onRewards && text) {
        const parsed = SC.parseRewardsLines(text.split('\n'));
        // 原版 main.js detectOcrPremiumStatus：门槛行图标 met/unmet 定 needsPremium
        if (parsed && SC.isOcrPremiumRow && SC.classifyOcrRequirementIcon && document.createTreeWalker) {
          try {
            const primary = main.querySelector('[data-testid="primaryColumn"]') || main;
            const walk = document.createTreeWalker(primary, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walk.nextNode())) {
              const txt = (node.nodeValue || '').trim();
              if (!txt || !SC.isOcrPremiumRow(txt)) continue;
              let el = node.parentElement;
              for (let depth = 0; depth < 6 && el && el !== primary.parentElement; depth++, el = el.parentElement) {
                const svgs = el.querySelectorAll('svg');
                if (svgs.length > 3) break;
                for (const svg of svgs) {
                  const paths = [...svg.querySelectorAll('path')].map((pp) => pp.getAttribute('d') || '');
                  const st = SC.classifyOcrRequirementIcon(paths);
                  if (st === 'met' || st === 'unmet') { parsed.needsPremium = st === 'unmet'; break; }
                }
                if (parsed.needsPremium != null) break;
              }
              if (parsed.needsPremium != null) break;
            }
          } catch (e) {}
        }
        if (parsed && (parsed.status !== 'unknown' || parsed.progress.length)) {
          patch = Object.assign({}, patch, {
            status: parsed.status,
            progress: parsed.progress,
            analyticsLocked: parsed.status === 'enrolled' || parsed.needsPremium === false ? false : (patch && patch.analyticsLocked) || false,
          });
          if (parsed.needsPremium != null) patch.needsPremium = parsed.needsPremium;
          if (parsed.total != null) patch.total = parsed.total;
          if (parsed.nextPayoutDate) patch.nextPayoutDate = parsed.nextPayoutDate;
          if (parsed.payouts.length) patch.payouts = parsed.payouts;
        }
      }
      if (!patch) return '';
      const sig = JSON.stringify(patch);
      if (sig === rewardsSig) return sig;
      rewardsSig = sig;
      recordDiag('info', paywall ? 'analytics.paywall_detected' : 'ocr.dom_parsed',
        { status: patch.status || null, progress: (patch.progress || []).length, analyticsLocked: !!patch.analyticsLocked });
      chrome.storage.local.get([EARN_META], (r) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const meta = Object.assign({}, (r && r[EARN_META]) || {}, patch, { updatedAt: Date.now() });
        // 已有发放/累计时不让页面残留文案把 enrolled 降级成 paused/pending
        const prev = (r && r[EARN_META]) || {};
        if ((prev.status === 'enrolled' || (Array.isArray(prev.payouts) && prev.payouts.length)) &&
            patch.status && patch.status !== 'enrolled') meta.status = 'enrolled';
        chrome.storage.local.set({ [EARN_META]: meta });
      });
      return sig;
    } catch (e) { return ''; }
  }

  // 商店版 main.js:3433-3497 watchOcrPage + :3501-3535 watchAnalyticsPaywall：
  // 路由进入收益页/付费墙页才启动，700ms 轮询、立即先查一次；收益页最多 30 次、
  // 付费墙/数据分析页最多 15 次，离开路由即停，解析签名连续两次一致（页面稳定）即停。
  // 此前咱们在 1.2s 路由巡检里无上限读 main innerText，停在收益页就一直全页读。
  let rewardsWatchTimer = null;
  function watchRewardsPage() {
    if (rewardsWatchTimer) { clearInterval(rewardsWatchTimer); rewardsWatchTimer = null; }
    const path = location.pathname || '';
    const onRewards = /^\/i\/jf\/creators\/original_content_rewards/.test(path);
    const relevant = onRewards || /^\/i\/(jf\/creators\/analytics_paywall|account_analytics)/.test(path);
    if (!relevant) return;
    const limit = onRewards ? 30 : 15;
    let tries = 0;
    let lastSig = '';
    const check = () => {
      tries++;
      if ((location.pathname || '') !== path || tries > limit) {
        if (rewardsWatchTimer) { clearInterval(rewardsWatchTimer); rewardsWatchTimer = null; }
        return;
      }
      const sig = checkRewardsPage() || '';
      if (sig && sig === lastSig) {
        if (rewardsWatchTimer) { clearInterval(rewardsWatchTimer); rewardsWatchTimer = null; }
        return;
      }
      if (sig) lastSig = sig;
    };
    check();
    rewardsWatchTimer = setInterval(check, 700);
  }

  // 商店版 view.js:2832-2853 postAge/refreshPostTimes + main.js:3679-3681：
  // 热点/创作页可见时 800ms 路由轮询顺带刷新 time[data-posted-at] 相对时间，
  // 不整页重渲染。秒级口径照原版：<10s 刚刚、<60s X秒前、<1h X分钟前（无空格）、
  // <24h X小时前、>=24h 走 fmtAgo 的 X 天前（round）；JA 为咱们增补同构。
  function hotPostAge(createdAt, now, langCode) {
    const ts = Number(createdAt) || 0;
    if (!(ts > 0)) return '—';
    const sec = Math.max(0, Math.floor(((Number(now) || Date.now()) - ts) / 1000));
    if (sec < 10) return langCode === 'en' ? 'Just now' : langCode === 'ja' ? 'たった今' : '刚刚';
    if (sec < 60) return langCode === 'en' ? sec + 's ago' : sec + '秒前';
    if (sec < 3600) { const m = Math.floor(sec / 60); return langCode === 'en' ? m + 'm ago' : langCode === 'ja' ? m + '分前' : m + '分钟前'; }
    if (sec < 86400) { const h = Math.floor(sec / 3600); return langCode === 'en' ? h + 'h ago' : langCode === 'ja' ? h + '時間前' : h + '小时前'; }
    const d = Math.round(sec / 86400);
    return langCode === 'en' ? d + 'd ago' : langCode === 'ja' ? d + '日前' : d + ' 天前';
  }
  function hotPostFullTime(createdAt) {
    const ts = Number(createdAt) || 0;
    if (!(ts > 0)) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function refreshHotPostTimes() {
    if (!root || root.hidden || document.hidden) return;
    if (tab !== 'hot' && tab !== 'studio') return;
    if (root.getBoundingClientRect().width < 200) return;
    const now = Date.now();
    root.querySelectorAll('time[data-posted-at]').forEach((node) => {
      const label = hotPostAge(node.dataset.postedAt, now, lang());
      if (node.textContent !== label) node.textContent = label;
    });
  }

  function ensureRoot() {
    const existing = $('xam-workbench-root');
    if (existing && existing.querySelector('.xwb-card')) {
      root = existing;
      applyVisibility();
      applyDisplayMode();
      return root;
    }
    // A prior partial boot may have left an empty shell. Replace it instead
    // of adopting a node that can never render the workbench.
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.id = 'xam-workbench-root';
    el.className = 'xwb-root'; el.setAttribute('data-xam-owned','1');
    el.innerHTML = shell();
    (document.body || document.documentElement).appendChild(el);
    root = el;
    bind();
    applyCollapse();
    applySavedPos();
    applyDisplayMode();
    applyVisibility();
    return el;
  }

  // 好评入口改商店评价页（缺陷#46，照原版 reviewUrl）：商店 ID 未知，
  // 用运行时扩展 ID 拼 Chrome Web Store 评价页；非商店安装时 ID 为本地
  // 生成值，链接可能 404——上架后把 STORE_ID 填上即精确（见 STORE.md）。
  const STORE_ID = '';
  function reviewUrl() {
    const id = STORE_ID || (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id ? chrome.runtime.id : '');
    return id ? 'https://chromewebstore.google.com/detail/' + encodeURIComponent(id) + '/reviews' : 'https://chromewebstore.google.com/';
  }
  function shell() {
    return '' +
      '<section class="xwb-card" role="region" aria-label="' + t('创作工作台') + '">' +
      '<div class="xwb-head" id="xwbHead">' +
        '<div class="xwb-id"><div class="xwb-ava" id="xwbAva">@</div>' +
        '<div class="xwb-idmeta"><div class="xwb-namerow"><b id="xwbName">…</b>' +
        '<span class="xwb-nameline" id="xwbVbadge">' + IC.verified + '<span id="xwbVbadgeText">' + t('认证账号') + '</span></span></div>' +
        // 账号栏悬浮明细照原版 view.js:5592-5623 renderAccountBar（总粉丝拆分/蓝V占比/来源），数值由 paintAcctTips 填
        '<div class="xwb-acct-bar" id="xwbAcctBar"><span class="xwb-acct-stat" id="xwbFolStat" data-xwb-tip="acct-fol" tabindex="0"><span class="xwb-tip-src" hidden id="xwbFolTip"></span><b id="xwbFollowers">—</b> ' + t('粉丝') + '</span>' +
        '<span class="xwb-acct-dot" id="xwbAcctDot">·</span><span class="xwb-acct-stat xwb-acct-ver" id="xwbVfStat" data-xwb-tip="acct-vf" tabindex="0"><span class="xwb-tip-src" hidden id="xwbVfTip"></span>' + IC.verified + '<b id="xwbVf">—</b> ' + L3('蓝 V 粉丝', 'verified', '認証フォロワー') + '</span></div>' + // 商店版 view.js:5620 头行小写 verified
        '</div></div>' +
        '<div class="xwb-tools">' +
          '<span class="xwb-pro-wrap"><span class="xwb-probadge" id="xwbPro" role="button" tabindex="0" title="' + esc(L3('Pro 会员权益', 'Pro Benefits', 'Pro 会員特典')) + '" aria-label="' + esc(L3('Pro 会员权益', 'Pro Benefits', 'Pro 会員特典')) + '"><span class="xwb-pro-mascot" aria-hidden="true">' + Sprite.PRO_MASCOT_SVG + '</span><span id="xwbProText">' + t('开通Pro') + '</span></span>' +
          '<span class="xwb-acct-pop" id="xwbAcctPop" hidden></span></span>' +
          '<button type="button" class="xwb-ico" id="xwbSetup" title="' + t('设置') + '" aria-label="' + t('设置') + '">' + IC.setup + '</button>' +
          '<button type="button" class="xwb-ico" id="xwbCollapse" title="' + t('收起') + '" aria-label="' + t('收起') + '">' + IC.collapse + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="xwb-head-actions" id="xwbHeadActions" role="group" aria-label="' + esc(L3('快捷操作', 'Quick actions', 'クイック操作')) + '">' +
        '<button type="button" id="xwbShare" title="' + esc(L3('分享数据卡片', 'Share stats card', 'データカードをシェア')) + '" aria-label="' + esc(L3('分享数据卡片', 'Share stats card', 'データカードをシェア')) + '">' + IC.share + '<span>' + t('分享数据') + '</span></button>' +
        '<button type="button" id="xwbReply" title="' + esc(L3('评论区巡检 · 批量起草回复', 'Reply Patrol · Batch draft comments', 'コメント巡回 · 一括返信下書き')) + '" aria-label="' + esc(L3('评论区巡检 · 批量起草回复', 'Reply Patrol · Batch draft comments', 'コメント巡回 · 一括返信下書き')) + '">' + IC.reply + '<span>' + t('评论巡检') + '</span><i class="xwb-reply-dot" hidden aria-hidden="true"></i></button>' +
        '<button type="button" id="xwbRefresh" title="' + t('立即同步') + '" aria-label="' + t('立即同步') + '">' + IC.refresh + '<span>' + t('立即同步') + '</span></button>' +
      '</div>' +
      '<div class="xwb-tabs" id="xwbTabs" role="tablist" aria-label="' + esc(L3('面板分类', 'Panel sections' /* 商店版 view.js:3369 tablist aria-label 口径 */, 'パネル分類')) + '">' +
        '<button type="button" class="xwb-tab' + (tab === 'me' ? ' on' : '') + '" data-tab="me" role="tab" aria-selected="' + (tab === 'me') + '">' + IC.me + t('数据') + '</button>' +
        '<button type="button" class="xwb-tab' + (tab === 'studio' ? ' on' : '') + '" data-tab="studio" role="tab" aria-selected="' + (tab === 'studio') + '">' + IC.studio + t('创作') + '</button>' +
        '<button type="button" class="xwb-tab' + (tab === 'hot' ? ' on' : '') + '" data-tab="hot" role="tab" aria-selected="' + (tab === 'hot') + '">' + IC.hot + t('热点') + '<i class="xwb-tabnum" id="xwbHotNum"></i></button>' +
        '<button type="button" class="xwb-tab' + (tab === 'bench' ? ' on' : '') + '" data-tab="bench" role="tab" aria-selected="' + (tab === 'bench') + '">' + IC.bench + t('对标') + '<i class="xwb-tabnum" id="xwbBenchNum"></i></button>' +
      '</div>' +
      '<button type="button" class="xwb-share-banner" id="xwbShareBanner" hidden>' +
         '<span class="xwb-share-ava" aria-hidden="true">' + (Sprite.GIFT_SPIRIT_SVG || Sprite.PRO_MASCOT_SVG || '') + '</span>' +
        '<span class="xwb-share-txt">' + t('分享赚会员') + '</span>' +
        '<span class="xwb-share-go">' + t('去分享') + ' ›</span></button>' +
      '<div class="xwb-body" id="xwbBody"></div>' +
      '<div class="xwb-foot"><span class="xwb-foot-meta"><span class="xwb-sync xwb-sync-st" id="xwbSync" role="status" aria-live="polite"><i></i><span>' + esc(t('本地数据')) + '</span></span>' + versionBtnHtml('xwb-foot-ver') + '</span>' +
        '<span class="xwb-footlinks">' +
        '<a class="xwb-foot-chip xwb-foot-gh" href="https://github.com/ilostindream/X-Helper" target="_blank" rel="noopener" data-xwb-tip="gh" aria-label="' + esc(L3('查看 GitHub 开源仓库，欢迎复刻和 Star', 'Open-source on GitHub — fork or Star', 'GitHub のオープンソースを見る')) + '">' + GH_ICON + esc(L3('开源', 'GitHub', 'オープンソース')) + '<span class="xwb-tip-src" hidden><div class="xwb-tip-tt">' + esc(L3('GitHub 已开源', 'Open Source on GitHub', 'GitHub で公開中')) + '</div><div class="xwb-tip-tr"><span>' + esc(L3('仓库', 'Repo', 'リポジトリ')) + '</span><b>ilostindream/X-Helper</b></div><div class="xwb-tip-tn">' + esc(L3('全部源码公开，感兴趣可以复刻一份自己改，顺手也期待给个 Star ⭐', 'Full source code is open. Feel free to fork and customize it, and a Star ⭐ is always welcome!', 'ソースは全公開。フォークして自由にカスタマイズを。Star ⭐ も歓迎！')) + '</div></span></a>' +
        '<a class="xwb-foot-chip" href="https://x.com/lostindream" target="_blank" rel="noopener" title="' + esc(L3('在 X 上关注作者 @lostindream', 'Follow the author @lostindream on X', 'X で作者 @lostindream をフォロー')) + '">' + esc(t('关注作者')) + ' ↗</a>' +
        '<a class="xwb-foot-chip xwb-foot-rate" href="' + esc(reviewUrl()) + '" target="_blank" rel="noopener" title="' + esc(t('去 Chrome 应用商店给个好评')) + '">★ ' + esc(t('好评')) + '</a>' +
        '</span>' +
      '</div>' +
      '</section>' +
      // 最小化摘要卡（对齐原版 renderMini 结构/数值）：整卡可拖、点任意处展开；
      // 用户指定替换：头像+用户名（非原版蓝图标+品牌名）、今日实时（非下次预估）、本期预估（非累计收益）
      '<div class="xwb-minicard" id="xwbFab" role="button" tabindex="0" title="' + esc(L3('点击展开', 'Click to expand', 'クリックで展開')) + '" aria-label="' + esc(L3('点击展开', 'Click to expand', 'クリックで展開')) + '" hidden>' +
        '<div class="xwb-mini-h"><span class="xwb-mini-brand"><span class="xwb-mini-ava" id="xwbFabAva">@</span><span class="xwb-mini-name" id="xwbFabName">…</span></span>' +
        '<span class="xwb-mini-sub" id="xwbFabSub"></span>' +
        '<span class="xwb-mini-lock" id="xwbFabLock" hidden></span>' +
        '<span class="xwb-mini-open" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></span></div>' +
        '<div id="xwbFabBody"></div></div>';
  }

  /** 面板拖拽：按住标题栏移动，位置存本地；窄屏不启用，避免遮挡整屏。 */
  function applySavedPos() {
    if (!root || dockEmbedded) return;
    let pos = null;
    try { pos = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) {}
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return;
    const c = C.clampPanelPos(pos.x, pos.y, root.offsetWidth, root.offsetHeight, window.innerWidth, window.innerHeight, 8);
    root.style.left = c.x + 'px';
    root.style.top = c.y + 'px';
    root.style.right = 'auto'; root.style.bottom = 'auto';
  }

  let dragMoved = false; // 本次按压越过拖动阈值后，松手点击不再展开/操作（原版 draggedSincePress）
  function bindDrag() {
    const head = $('xwbHead');
    const mini = $('xwbFab');
    if (!root || (!head && !mini)) return;
    if (!window.__xamWbResizeBound) { window.__xamWbResizeBound = true;
      window.addEventListener('resize', () => { dockObsUntil = Date.now() + 15000; syncDockMount(); applySavedPos(); if (metricEl) { closeMetric(); showMetricNext(); } }, { passive: true }); }
    // 展开态按住标题栏拖、最小化整卡任意处拖；阈值 |dx|+|dy|>3 才算拖，
    // 阈值内松手仍是点击（最小化点击展开）。位置四边留 8px 钳制，松手落盘。
    [head, mini].forEach((el) => {
      if (!el) return;
      let dragging = false, dragId = null, sx = 0, sy = 0, ox = 0, oy = 0;
      el.addEventListener('pointerdown', (e) => {
        dragMoved = false;
        if (dockEmbedded) return;
        if (dragging || e.button !== 0 || !e.isPrimary) return;
        if (el === head && e.target.closest('button,[role="button"]')) return;
        const r = root.getBoundingClientRect();
        dragging = true; dragId = e.pointerId; sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      });
      el.addEventListener('pointermove', (e) => {
        if (!dragging || e.pointerId !== dragId) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (!dragMoved) {
          if (Math.abs(dx) + Math.abs(dy) <= 3) return;
          dragMoved = true;
          el.classList.add('xwb-dragging');
          try { hideTip(); } catch (err) {}
        }
        const c = C.clampPanelPos(ox + dx, oy + dy, root.offsetWidth, root.offsetHeight, window.innerWidth, window.innerHeight, 8);
        root.style.left = c.x + 'px'; root.style.top = c.y + 'px'; root.style.right = 'auto'; root.style.bottom = 'auto';
        e.preventDefault();
      });
      const end = (e) => {
        if (!dragging || (e && e.pointerId !== dragId)) return;
        dragging = false; dragId = null; el.classList.remove('xwb-dragging');
        if (!dragMoved || (e && e.type === 'pointercancel')) return; // 没拖/系统打断不存半路位置
        const r = root.getBoundingClientRect();
        try { localStorage.setItem(POS_KEY, JSON.stringify({ x: r.left, y: r.top })); } catch (err) {}
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    });
  }
  // 同步按钮状态（手动/自动共用）：同步中文字+旋转+禁用，原版同构
  function setSyncBtnState(syncing) {
    const btn = $('xwbRefresh');
    if (!btn) return;
    btn.classList.toggle('is-syncing', !!syncing);
    btn.disabled = !!syncing;
    if (syncing) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
    btn.setAttribute('aria-label', syncing ? t('同步中…') : t('立即同步'));
    btn.title = syncing ? t('同步中…') : t('立即同步'); // 商店版 view.js:5639 同步按钮无静态 title，悬浮文案随状态
    const lb = btn.querySelector('span');
    if (lb) lb.textContent = syncing ? t('同步中…') : t('立即同步');
  }

  function bind() {
    const firstBind = !window.__xamWbGlobalBound; window.__xamWbGlobalBound = true; // 全局监听只绑一次，切语言重 bind 不叠加
    bindDrag();
    ($('xwbCollapse') || { addEventListener() {} }).addEventListener('click', () => setCollapsed(true));
    const fabEl = ($('xwbFab') || { addEventListener() {} });
    {
      fabEl.addEventListener('click', (e) => {
        if (dragMoved && e.detail > 0) { e.preventDefault(); e.stopPropagation(); dragMoved = false; return; }
        setCollapsed(false);
      });
      fabEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCollapsed(false); }
      });
    }
    ($('xwbRefresh') || { addEventListener() {} }).addEventListener('click', () => {
      // 立即同步对齐原版：文字切「同步中…」+ 图标旋转 + 禁用防重入，最短显示 500ms
      const btn = $('xwbRefresh');
      if (!btn || btn.disabled) return;
      const startedAt = Date.now();
      setSyncBtnState(true);
      const S = window.XAM && window.XAM.earningsSync;
      const finish = (msg) => {
        const wait = Math.max(0, 500 - (Date.now() - startedAt));
        setTimeout(() => { setSyncBtnState(false); loadData(() => { render(); if (msg) showSyncNote(msg); }); }, wait);
      };
      // 商店版 main.js:839-865 finishSync/triggerSync 手动同步三态（咱们 ops 只含
      // overview/content、无 ocrApi 重放，故以收益同步时刻判 ocr 是否已同步）：
      // 全失败→自动同步暂未成功；从未同步过→请先打开分析页建模板；
      // 曝光已同步但收益从未同步且不在收益页→已同步曝光；打开一次收益页；
      // 其余不弹提示，底栏回落「x已同步」。
      const syncNoteFor = (ops) => {
        const ov = C.num(earnMeta && earnMeta.overviewUpdatedAt), oc = C.num(earnMeta && earnMeta.updatedAt);
        const onRewards = /^\/i\/jf\/creators\/original_content_rewards/.test(location.pathname);
        if (!ops.length) return (!ov && !oc && !onRewards)
          ? L3('请先打开一次「分析」页以建立自动同步', 'Open Analytics once to enable auto sync', '自動同期のため一度「分析」を開いてください')
          : L3('自动同步暂未成功，打开分析页可重新同步', 'Auto sync failed; open Analytics to resync', '自動同期に失敗しました。「分析」を開いて再同期してください');
        if (!oc && !onRewards) return L3('已同步曝光；打开一次「收益」页后可同步收益', 'Views synced; open Rewards once to sync earnings', '表示数を同期しました。「収益」を一度開くと収益も同期できます');
        return '';
      };
      if (S && typeof S.now === 'function') {
        S.now().then((r) => {
          const ops = (r && r.ops) || [];
          if (ops.length) setTimeout(() => finish(syncNoteFor(ops)), 700); // 等 onCapture 落盘
          else finish(syncNoteFor(ops));
        }).catch(() => finish(syncNoteFor([])));
      } else finish(syncNoteFor([]));
    });
    ($('xwbSetup') || { addEventListener() {} }).addEventListener('click', () => openPanelSettings());
    const footEl = root.querySelector('.xwb-foot');
    if (footEl) footEl.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-act="copy-version"],[data-act="open-update-peek"]');
      if (!b) return;
      if (b.getAttribute('data-act') === 'open-update-peek') openUpdatePeek();
      else copyVersion(b.getAttribute('data-v') || '');
    });
    const proEl = $('xwbPro');
    if (proEl) { proEl.addEventListener('click', () => onProBadge());
      proEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onProBadge(); }
        else if (e.key === 'ArrowDown' && isProNow()) { e.preventDefault(); setAcctMenu(true); const f = $('xwbAcctPop') && $('xwbAcctPop').querySelector('button'); if (f) f.focus({ preventScroll: true }); }
        else if (e.key === 'Escape' && acctMenuOpen) { e.preventDefault(); setAcctMenu(false); }
      }); }
    if (firstBind) document.addEventListener('pointerdown', (e) => {
      if (!acctMenuOpen) return;
      const wrap = root && root.querySelector('.xwb-pro-wrap');
      if (wrap && !wrap.contains(e.target)) setAcctMenu(false);
    }, true);
    if (firstBind) document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && acctMenuOpen && !(C.isImeEvent && C.isImeEvent(e))) { setAcctMenu(false); const p = $('xwbPro'); if (p) p.focus({ preventScroll: true }); }
    });
    // 待审查草稿出现时，巡检按钮右上角亮小蓝点（与参考版一致）
    if (firstBind) window.addEventListener('xam_review_pending', (ev) => {
      const n = ev && ev.detail && Number(ev.detail.count) || 0;
      setReplyDot(n > 0);
    });
    if (firstBind) {
      // 原版 main.js boot：读缓存更新状态后同步挂件
      try {
        const US1 = G.XAM && G.XAM.updateState;
        if (US1 && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get(US1.STORAGE_KEY, (r) => {
            if (chrome.runtime && chrome.runtime.lastError) return;
            updateRaw = (r && r[US1.STORAGE_KEY]) || null;
            syncUpdatePeek(); scheduleRender();
          });
        }
      } catch (e) {}
      // 商店版 main.js:9479-9500 window resize/scroll：收精灵菜单+tip、
      // metric 气泡与 spotlight 按新锚点重定位、update 挂件 reposition。
      // 此前只收精灵菜单：页面滚动后面板 tip 悬在旧坐标、spotlight 环与
      // metric 气泡错位到下一次 render 才纠正。
      window.addEventListener('resize', () => { hideSpiritMenu(); hideTip(); scheduleMetricPos(); scheduleSpotlight(); if (updateCtrl) updateCtrl.reposition(root); });
      window.addEventListener('scroll', () => { hideSpiritMenu(); hideTip(); scheduleMetricPos(); scheduleSpotlight(); if (updateCtrl) updateCtrl.reposition(root); }, true);
    }
    try {
      const RV0 = window.XAM && window.XAM.replyReview;
      if (RV0 && typeof RV0.pendingCount === 'function') setReplyDot(RV0.pendingCount() > 0);
    } catch (e) {}
    if (firstBind) window.addEventListener('xam_sync_state', (ev) => {
      const d = ev && ev.detail;
      if (d && d.auto) setSyncBtnState(!!d.syncing); // 自动同步也亮同步中，手动由点击链控制最短显示
    });
    if (firstBind) window.addEventListener('xam_follower_backfill', (ev) => {
      followerBackfillingUi = !!(ev && ev.detail && ev.detail.backfilling);
      render();
    });
    if (firstBind) window.addEventListener('xam_open_patrol_settings', () => { openPanelSettings(); wbSetTab = 'sprite'; render(); openPatrolSettings(); });
    if (firstBind) window.addEventListener('xam_open_ai_settings', () => { openPanelSettings(); wbSetTab = 'sprite'; render(); });
    ($('xwbReply') || { addEventListener() {} }).addEventListener('click', () => {
      setReplyDot(false); // 已打开审查页，视为已查看
      // 评论区巡检入口：模块就绪则直接跑（非通知页会引导过去），否则回退打开通知页。
      let done = false;
      try {
        const RV = window.XAM && window.XAM.replyReview;
        if (RV && typeof RV.run === 'function') { RV.run(); done = true; }
      } catch (e) {}
      if (!done) { try { window.open('https://x.com/notifications', '_blank', 'noopener'); } catch (e) {} }
    });
    const shareBanner = $('xwbShareBanner');
    if (shareBanner) shareBanner.addEventListener('click', () => { const b = $('xwbShare'); if (b) b.click(); });
    ($('xwbShare') || { addEventListener() {} }).addEventListener('click', () => openSharePosterUi());
    ($('xwbScribe') || { addEventListener() {} }).addEventListener('click', (e) => {
      const W = G.XAM && G.XAM.workbench;
      if (W && W.openWriting) W.openWriting('', e.currentTarget || $('xwbScribe'));
    });
    const syncTabs = () => root.querySelectorAll('.xwb-tab').forEach((x) => {
      const on = x.getAttribute('data-tab') === tab;
      x.classList.toggle('on', on); x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
    });
    syncTabs();
    root.querySelectorAll('.xwb-tab').forEach((b) => b.addEventListener('click', () => {
      tab = b.getAttribute('data-tab'); syncTabs(); saveUiPrefs();
      render();
      if (tab === 'bench') bmAutoSync();
      if (tab === 'hot') { try { scanVisibleHot(true); } catch (e) {} hotSyncOnce(false); }
    }));
    const tablist = root.querySelector('.xwb-tabs');
    if (tablist) tablist.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) < 0) return;
      const tabs = Array.from(root.querySelectorAll('.xwb-tab'));
      const i = tabs.indexOf(document.activeElement); if (i < 0) return;
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
        : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault(); tabs[j].click(); tabs[j].focus();
    });
    ($('xwbBody') || { addEventListener() {} }).addEventListener('click', (e) => {
      const segMotion = captureSegmentMotion(e);
      if (segMotion) queueMicrotask(segMotion);
      // 商店版 main.js:7658-7660 点时区选择器外先关选择器（动作照常执行）
      if (tzPopOpen && !(e.target.closest && e.target.closest('.xwb-tz-picker'))) {
        tzPopOpen = false; tzQuery = '';
        if (!(e.target.closest && e.target.closest('[data-act]'))) { render(); return; }
      }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      // U19 居中弹窗：点遮罩关闭，点弹窗内部空白不关
      if (act.classList.contains('ob-backdrop') && e.target !== act) return;
      const a = act.getAttribute('data-act');
      const v = act.getAttribute('data-v') || '';
      if (a === 'copy-version') { copyVersion(v); }
      else if (a === 'open-update-peek') { openUpdatePeek(); }
      else if (a === 'hot-filter') { const prevTop = ($('xwbBody') || {}).scrollTop || 0; settings.workbenchHotFilter = v; saveSettings({ workbenchHotFilter: v, hotFilterV: 3 }); recordDiag('info', 'radar.filter', { filter: v }); render(); returnHotToTop(prevTop); }
      else if (a === 'hot-refresh') {
        if (hotSyncing) return;
        hotSyncOnce(true); render();
        setTimeout(render, 1500); // 同步完成/超时后刷新 busy 态与状态行
      }
      else if (a === 'bench-group') { bmGroup = v; saveUiPrefs(); render(); }
      else if (a === 'bm-range') { bmRange = Number(v) === 30 ? 30 : 7; saveUiPrefs(); render(); } // 商店版 main.js:8259 bmRange 二值落设置
      else if (a === 'bm-sort') { bmSort = v === 'velocity' ? 'velocity' : 'views'; saveUiPrefs(); render(); }
      else if (a === 'bm-list-sort') { bmListSort = v; render(); }
      else if (a === 'bench-open') { bmDetail = v; render(); const BC0 = G.XAM && G.XAM.BenchmarksCore; const bm0 = BC0 && benchState && BC0.findBenchmark(benchState, v); if (bm0 && (!bm0.avatar || !(bm0.posts || []).length || !BC0.isCacheFresh(bm0, Date.now())) && !bmLoading[String(v).toLowerCase()]) bmFetchOne(v, true); }
      else if (a === 'bench-back') { bmDetail = ''; render(); }
      else if (a === 'bench-add') addBenchmark();
      else if (a === 'bench-add-h') addBenchmarkHandle(v);
      else if (a === 'bench-remove') removeBenchmark(v);
      else if (a === 'bm-preset') { bmPresetOpen = !bmPresetOpen; if (bmPresetOpen) { bmImportOpen = false; bmShareOpen = false; } render(); }
      else if (a === 'bm-preset-all') bmImportPreset();
      else if (a === 'bm-drawer') { bmDrawer = !(bmDrawer == null ? !benchmarks.length : bmDrawer); bmAddError = ''; render(); } // 商店版 main.js:8040 切换推荐抽屉清添加错误
      else if (a === 'bm-add-preset') { addBenchmarkHandle(v); }
      else if (a === 'bm-add-track') { const BC = G.XAM && G.XAM.BenchmarksCore; if (BC && benchState) { const r = BC.addPresetTrack(benchState, v, Date.now()); persistBench(); showFlash(r.total ? t('已加入') + ' ' + r.total + ' ' + t('位') : t('全部已加入')); render(); bmSyncBatch(BC.pickNextStaleBenchmarks(benchState, Date.now(), { staleMs: 0, maxCount: 8 })); } }
      else if (a === 'bm-write') { const BC = G.XAM && G.XAM.BenchmarksCore; const bm = BC && benchState && BC.findBenchmark(benchState, v); if (bm && !BC.isCacheFresh(bm, Date.now())) bmFetchOne(v, true); if (BC && benchState && BC.recordVoiceWrite) { BC.recordVoiceWrite(benchState, v, Date.now()); persistBench(); } bmSetVoice(v); openDraft('bench:' + v, act); }
      else if (a === 'bm-fetch') bmFetchOne(v);
      else if (a === 'bm-fetch-all') bmFetchAll();
      else if (a === 'bm-export') { bmShareOpen = !bmShareOpen; if (bmShareOpen) { bmPresetOpen = false; bmImportOpen = false; } if (bmShareOpen) bmShareSel = new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); render(); } // 每次打开按当前名单默认全选
      else if (a === 'bm-share-chip') { if (!bmShareSel) bmShareSel = new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); const k = String(v).toLowerCase(); if (bmShareSel.has(k)) bmShareSel.delete(k); else bmShareSel.add(k); render(); }
      else if (a === 'bm-share-cards') { bmShareCards = !bmShareCards; render(); }
      else if (a === 'bm-share-copy') bmExportPack();
      else if (a === 'bm-import') { bmImportOpen = !bmImportOpen; if (bmImportOpen) { bmPresetOpen = false; bmShareOpen = false; bmImportUpdateCards = false; } else bmImportPreview = null; render(); }
      else if (a === 'bm-import-update-cards') { bmImportUpdateCards = !bmImportUpdateCards; render(); }
      else if (a === 'bm-import-confirm') bmImportPack();
      else if (a === 'bm-import-chip') { if (bmImportPreview) { const k = String(v).toLowerCase(); if (bmImportPreview.sel.has(k)) bmImportPreview.sel.delete(k); else bmImportPreview.sel.add(k); render(); } }
      else if (a === 'bm-voice') bmSetVoice(v);
      else if (a === 'bm-voice-clear') bmClearVoice();
      else if (a === 'bm-card') bmGenStyleCard(v);
      else if (a === 'bm-card-edit') bmEditStyleCard(v);
      else if (a === 'bm-card-save') bmSaveStyleCard();
      else if (a === 'bm-card-clear') { const BCc = G.XAM && G.XAM.BenchmarksCore; if (BCc && benchState) { BCc.saveBenchmarkStyleCard(benchState, v, '', { now: Date.now(), isEdited: true }); bmCardEdit = null; persistBench(); showFlash(t('风格卡已清空')); render(); } }
      else if (a === 'bm-card-cancel') { bmCardEdit = null; render(); } // 取消还原：未落盘，卡上仍是原文
      else if (a === 'bm-formula') bmGenFormula(v);
      else if (a === 'bm-insight') { // 学习信号 read（原版 signal type=read，拆解即记）
        const bp = v.split(':'); const bmR = (benchmarks || []).find((b) => String(b.handle).toLowerCase() === String(bp[0]).toLowerCase());
        const postR = bmR && (bmR.posts || []).find((x) => String(x.id) === String(bp[1]));
        if (postR) { if (!studioLib) studioLib = C.normalizeLibrary(null); studioLib = C.recordSignal(studioLib, { id: String(postR.id), type: 'read', text: postR.text || '' }, Date.now()).lib; persistStudio(); }
        bmGenInsight(v);
      }
      else if (a === 'bm-borrow') bmBorrow(v, act);
      else if (a === 'bm-cand-add') addBenchmarkHandle(v);
      else if (a === 'bm-cand-dismiss') { const BC = G.XAM && G.XAM.BenchmarksCore; if (BC && benchState) { BC.dismissCandidate(benchState, v); persistBench(); render(); } }
      else if (a === 'draft') openDraft(v, act);
      else if (a === 'sprite') { if (Date.now() < heroSuppressClickUntil) return; if (act.closest && act.closest('.xwb-sprite-wrap.xf-away')) recallSprite(); else openSprite(act); }
      else if (a === 'sprite-recall') recallSprite();
      else if (a === 'sprite-analyze') openInsight();
      else if (a === 'bubble') { if (Date.now() < heroSuppressClickUntil) return; openBubble(act); }
      else if (a === 'follower-range') {
        const nextRange = [1, 7, 30, 90, 365].indexOf(Number(v)) >= 0 ? Number(v) : 30;
        settings = Object.assign({}, settings, { followerRange: nextRange });
        saveSettings({ followerRange: nextRange });
        render();
        // 原版 main.js follower-range：切到 365 且 needsYearBackfill 时触发回填（咱们不走 Pro 授权）
        if (nextRange === 365) {
          const FT = G.XAM && G.XAM.FollowerTrendCore;
          const ES = G.XAM && G.XAM.earningsSync;
          if (FT && ES && ES.followerYearBackfill && FT.followerTrend(followerAcct(), 365, Date.now(), resolveZone()).needsYearBackfill) {
            ES.followerYearBackfill().then(() => render());
          }
        }
      }
      else if (a === 'sync-now') { const r = $('xwbRefresh'); if (r) r.click(); }
      else if (a === 'earn-eye') { const nv = !earnHidden(); settings = Object.assign({}, settings, { earningsHidden: nv }); saveSettings({ earningsHidden: nv }); render(); }
      else if (a === 'hit-kind') { hitKind = v === 'article' ? 'article' : 'short'; saveUiPrefs(); render(); }
      else if (a === 'hit-days') { hitDays = Number(v) === 30 ? 30 : 7; saveUiPrefs(); render(); }
      else if (a === 'hit-sort') { hitSort = v === 'eng' ? 'eng' : 'views'; saveUiPrefs(); render(); }
      else if (a === 'hit-draft') draftFromHit(v, act);
      else if (a === 'my-formula') genMyFormula(true);
      else if (a === 'topic-draft') { const W=G.XAM&&G.XAM.workbench; if(W&&W.openWriting) { const BCt=G.XAM&&G.XAM.BenchmarksCore; const sk=BCt&&BCt.formulaSliceKey?BCt.formulaSliceKey({kind:hitKind,rangeDays:hitDays,sortBy:hitSort,lang:lang()}):''; const mfE=myFormula&&myFormula.slices?myFormula.slices[sk]:null; const idea=mfE&&mfE.bullets&&mfE.bullets.length?mfE.bullets.join('\n'):''; W.openWriting(v, act, { sourceType: 'formula-topic', freeWrite: true, topic: v, idea }); } } // 商店版 main.js:7777 公式选题带 sourceType/topic/idea（view.js:5134 headline「按近期爆款公式…」），idea=当前切片公式 bullets，不串全局
      else if (a === 'set-back' || a === 'set-cancel') closePanelSettings();
      else if (a === 'set-tab') { wbSetTab = v; wbClearArm = false; render(); }
      else if (a === 'set-mode') { wbDraft.wbDisplayMode = v; render(); }
      else if (a === 'set-lang') { wbDraft.lang = v; render(); }
      // 商店版 main.js:7827-7832 打开时区选择器：清搜索、聚焦搜索框、
      // 当前选中项 scrollIntoView nearest（长名单选中在底部时此前看不见）。
      else if (a === 'tz-toggle') { tzPopOpen = !tzPopOpen; if (!tzPopOpen) tzQuery = ''; render(); if (tzPopOpen) { const inp = $('xwbTzQuery'); if (inp) inp.focus(); const on = root.querySelector('#xwbTzList [aria-selected="true"]'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); } }
      else if (a === 'tz-pick') { wbDraft.timezone = v; tzPopOpen = false; tzQuery = ''; render(); const trig = root.querySelector('.xwb-tz-trigger'); if (trig) trig.focus({ preventScroll: true }); }
      else if (a === 'set-toggle') { wbDraft[v] = !wbDraft[v]; render(); }
      else if (a === 'set-peek') { wbDraft.aiSpritePeekFreq = v; render(); }
      else if (a === 'set-peek-normal') { wbDraft.aiSpritePeekFreq = 'normal'; render(); }
      else if (a === 'set-rg-freq-normal') { wbDraft.replyReviewFreq = 'normal'; render(); }
      else if (a === 'set-unmute') { if (wbDraft) wbDraft.mutedUntil = 0;
        try { chrome.storage.local.get(['xam_ai_sprite_state_v1', HOT_PEEK_KEY], (r) => {
          const a1 = Object.assign({}, (r && r.xam_ai_sprite_state_v1) || {}, { mutedUntil: 0, mutedHandle: '' });
          const book = (r && r[HOT_PEEK_KEY]) || {};
          const byAccount = Object.assign({}, book.byAccount || {});
          const h = peekHandle();
          byAccount[h] = Object.assign({}, byAccount[h] || {}, { mutedUntil: 0 });
          chrome.storage.local.set({ xam_ai_sprite_state_v1: a1, [HOT_PEEK_KEY]: { byAccount } }, () => render());
        }); } catch (e) { render(); } }
      else if (a === 'set-engine') {
        wbDraft.aiEngineMode = brain() ? brain().normalizeEngine(v) : v;
        if (wbDraft.aiEngineMode === 'grok' && brain()) { brain().warmupGrok(); refreshGrokQuotaUi(false); }
        render();
      }
      else if (a === 'refresh-grok-quota') refreshGrokQuotaUi(true);
      else if (a === 'open-pro') { wbSetOpen = false; wbDraft = null; openMembership(); }
      else if (a === 'mem-sync-push') proSyncPush(false);
      else if (a === 'mem-sync-pull') proSyncPull();
      else if (a === 'mem-packs') proLoadPacks(true);
      else if (a === 'mem-pack-install') proInstallPack(v);
      else if (a === 'mem-trial-submit') proTrialSubmit();
      else if (a === 'mem-trial-status') proTrialStatus();
      else if (a === 'mem-manage') { try { window.open((brain() && brain().BILLING_URL) || 'https://xhelper.yoxp.com/account/billing', '_blank', 'noopener'); } catch (e) {} }
      else if (a === 'celebrate-persona-chip') {
        const OC = onboardCore();
        const ta = $('xwbCelePersona');
        const cur = ta ? ta.value : (celebratePersonaDraft || '');
        celebratePersonaDraft = OC ? OC.togglePersonaChip(cur, v) : cur;
        render();
      }
      else if (a === 'celebrate-back') { celebrateStep = 1; render(); }
      else if (a === 'celebrate-save-spirit') saveCelebratePersona(false);
      else if (a === 'celebrate-dismiss') { markCelebrated(); celebrateStep = 1; celebratePersonaDraft = null; setHomeHintPending(); render(); }
      else if (a === 'celebrate-home') { markCelebrated(); celebrateStep = 1; celebratePersonaDraft = null; setHomeHintPending(); render(); goHomeIfNeeded(); }
      else if (a === 'celebrate-open-pro') { markCelebrated(); celebrateStep = 1; openMembership(); }
      else if (a === 'celebrate-open-api') {
        markCelebrated(); celebrateStep = 1;
        try { chrome.runtime.sendMessage({ type: 'xam_open_options' }, () => void chrome.runtime.lastError); } catch (e) {}
        render();
      }
      else if (a === 'set-syncmin') { wbDraft.earnSyncIntervalMin = C.num(v) || 3; render(); }
      else if (a === 'set-hotmin') { wbDraft.hotSyncIntervalMin = C.num(v) || 15; render(); }
      else if (a === 'set-save') savePanelSettings();
      else if (a === 'patrol-more') openPatrolSettings();
      else if (a === 'set-clear') clearPanelData();
      else if (a === 'set-full') {
        // 内容脚本没有 chrome.runtime.openOptionsPage（直调抛错被吞=点了没反应），
        // 必须经后台 xam_open_options 打开 options 页（与 content.js 设置按钮同路）
        try {
          chrome.runtime.sendMessage({ type: 'xam_open_options' }, () => void chrome.runtime.lastError);
        } catch (e) {}
      }
      else if (a === 'mem-back') { wbMemberOpen = false; wbLicMsg = ''; render(); }
      else if (a === 'mem-plan') { wbPlan = v; render(); }
      else if (a === 'mem-buy') { try { window.open('https://xhelper.yoxp.com/pricing?plan=' + encodeURIComponent(wbPlan || 'annual'), '_blank', 'noopener'); } catch (e) {} }
      else if (a === 'mem-activate') activateLicense();
      else if (a === 'mem-clear') clearLicense();
      else if (a === 'exp-open') openExposure(v);
      else if (a === 'polish-tpl') { polishTpl = v; render(); }
      else if (a === 'polish-run') runPolish();
      else if (a === 'polish-copy') { try { navigator.clipboard.writeText(window.XAM&&window.XAM.Text?window.XAM.Text.sanitizeDraft(polishOut):polishOut).then(() => showFlash(t('已复制')), () => showFlash(t('复制失败，请手动选中复制'))); } catch (e) { showFlash(t('复制失败，请手动选中复制')); } }
      else if (a === 'insight-topic') { insightTopic = v; render(); }
      else if (a === 'insight-run') runInsight();
      else if (a === 'insight-range') { insightRange = C.num(v) || 28; render(); }
      else if (a === 'ask-run') runAsk();
      else if (a === 'trend-run') runTrend(true);
      else if (a === 'trend-toggle') { trendExpanded = !trendExpanded; render(); }
      else if (a === 'hot-quote') openDraft(v, act, 'quote');
      else if (a === 'gallery-open') openGallery(v);
      else if (a === 'topic-gallery-open') openTopicGallery(v);
      else if (a === 'topic-gallery-step') { // 原版 gallery.js:170-174 pager 步进滚 rail 一格
        const gal = act.closest && act.closest('.xwb-topic-gallery');
        const rail = gal && gal.querySelector('.xwb-topic-rail');
        if (rail && rail.children[1]) rail.scrollLeft += Number(v) * (rail.children[1].offsetLeft - rail.children[0].offsetLeft);
      }
      else if (a === 'voice-look') setVoiceLook(v);
      else if (a === 'diag-export') exportDiagnostic();
      else if (a === 'topic-add' || a === 'topic-toggle') toggleHotTopic(v);
      else if (a === 'hot-less') { // 单帖粒度：只隐藏这一条，不误伤整作者；toast 可撤销；按当前账号分账
        const lessHandle = hotLessHandle();
        const lessItem = (typeof radarItems !== 'undefined' ? radarItems : []).find((x) => String(x.id) === String(v)); const r = C.dismissHotPost(studioLib, v, lessItem ? lessItem.text : '', lessHandle); studioLib = r.lib; persistStudio(); render();
        if (r.changed) showUndo(t('已隐藏这条帖子'), () => { studioLib = C.undismissHotPost(studioLib, v, lessHandle).lib; persistStudio(); render(); });
      }
      else if (a === 'lib-kind') { studioKind = v; libRemoveArm = ''; render(); }
      else if (a === 'studio-write') openSprite(act);
      else if (a === 'studio-goto-hot') { tab = 'hot'; render(); }
      else if (a === 'studio-screen') {
        // 切屏前暂存未保存输入（分身设定/文章/对比/技能导入），渲染时回填不丢
        ['xwbProfAudience','xwbProfTone','xwbProfMethod','xwbProfExtra','xwbArticleTopic','xwbArticleMaterial','xwbCompareTopic','xwbSkillImport'].forEach((id) => { const el = $(id); if (el) studioDraftInputs[id] = el.value; });
        studioScreen = ['works', 'skills', 'profile'].indexOf(v) >= 0 ? v : 'works';
        render();
        const bd = $('xwbBody'); if (bd) bd.scrollTop = 0;
      }
      else if (a === 'studio-scroll') { studioScreen = v === 'xwbProfileCard' ? 'profile' : 'skills'; render(); }
      else if (a === 'lib-search') { const inp = $('xwbLibQuery'); studioQuery = inp ? inp.value.trim() : ''; render(); }
      else if (a === 'lib-remove') { // 商店版 studio-actions.js:386-392 先确认移除再删
        if (libRemoveArm !== v) { libRemoveArm = v; render(); }
        else { libRemoveArm = ''; const before = studioLib; studioLib = C.libraryRemove(studioLib, studioKind, v); persistStudio(); render(); showUndo(t('已移除'), () => { studioLib = before; persistStudio(); render(); }); } }
      else if (a === 'lib-write') { const it = (studioLib && studioLib[studioKind] || []).find((x) => x.id === v); const W = G.XAM && G.XAM.workbench; if (it && W && W.openWriting) W.openWriting(it.text || it.title, act); }
      else if (a === 'lib-add-manual') addManualTopic();
      else if (a === 'skill-toggle') toggleSkill(v);
      else if (a === 'skill-bundle') equipArticleBundle();
      else if (a === 'skill-confirm') confirmSkillPreview();
      else if (a === 'skill-preview-cancel') { skillPreview = null; render(); }
      else if (a === 'skill-analyze') analyzeSkillPreview(); // 商店版 studio-actions.js:296-302
      else if (a === 'learn-day') { studioDay = v; learnHistoryOpen = false; resetArm = false; render(); } // 商店版 studio-actions.js:228-232 点日期收全部记录并清重置确认
      else if (a === 'learn-history') { learnHistoryOpen = !learnHistoryOpen; resetArm = false; render(); } // 商店版 studio-actions.js:180-183
      else if (a === 'skill-import') importSkillText();
      else if (a === 'article-run') runArticle();
      else if (a === 'article-save') saveArticleDraft();
      else if (a === 'media-find') draftMediaAction('find');
      else if (a === 'media-select') draftMediaAction('select', v);
      else if (a === 'media-clear') draftMediaAction('clear');
      else if (a === 'media-remove') draftMediaAction('remove', v);
      else if (a === 'media-preview') openArticleMediaGallery(v);
      else if (a === 'profile-save') saveStudioProfile();
      else if (a === 'ask-suggest') { const inp = $('xwbAskText'); if (inp) inp.value = v; runAsk(); }
      else if (a === 'ask-del') { const before = askHistory; askHistory = askHistory.filter((h, i) => i !== Number(v)); persistAsk(); render(); showUndo(t('已删除对话'), () => { askHistory = before; persistAsk(); render(); }); }
      else if (a === 'bm-insight-copy') copyInsight(v);
      else if (a === 'bm-import-do') bmImportPack(true);
      else if (a === 'persona-preset') savePersonaPreset(v);
      else if (a === 'celebrate-next') {
        // 庆祝第二步（遗漏#18）：完整 persona 编辑，不再直接跳走
        celebrateStep = 2;
        if (celebratePersonaDraft == null) {
          try { chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => {
            celebratePersonaDraft = String(((r && r.xam_ai_sprite_state_v1) || {}).persona || '');
            render();
          }); } catch (e) { celebratePersonaDraft = ''; }
        }
        render();
      }
      else if (a === 'celebrate-skip') { markCelebrated(); celebrateStep = 1; setHomeHintPending(); render(); goHomeIfNeeded(); } // 商店版 main.js celebrate-home：先跳过=回主页
      else if (a === 'dismiss-onboard') { onboardDismissed = true; render(); }
      else if (a === 'skill-zip-btn') { const f = $('xwbSkillFile'); if (f) f.click(); }
      else if (a === 'compare-run') runCompareTrial();
      else if (a === 'compare-save') saveCompare(v);
      else if (a === 'contrast-run') runContrast();
      else if (a === 'learn-reset') resetLearningUi();
      else if (a === 'learn-pause') { studioLib = C.normalizeLibrary(Object.assign({}, studioLib, { paused: !(studioLib && studioLib.paused) })); persistStudio(); render(); }
      else if (a === 'persona-save-named') saveNamedPersonaUi();
      else if (a === 'persona-apply') applyNamedPersona(v);
      else if (a === 'persona-look') { personaLookSel = v; render(); }
      else if (a === 'studio-picker') { // 原版 togglePicker：悬浮已开则聚焦选中项，点击开/关
        if (voicePickerOpen && voicePickerHover) { const sel = root.querySelector('.xwb-voice-menu [aria-pressed="true"]'); if (sel) sel.focus({ preventScroll: true }); voicePickerHover = false; }
        else { voicePickerOpen = !voicePickerOpen; voicePickerHover = false; render(); if (voicePickerOpen) { const sel = root.querySelector('.xwb-voice-menu [aria-pressed="true"]'); if (sel) sel.focus({ preventScroll: true }); revealVoiceSelected(); } }
      }
      else if (a === 'studio-voice') { voicePickerOpen = false; voicePickerHover = false;
        if (v === 'self') { switchStudioCardUi('self'); bmClearVoice(); render(); }
        else if (v.indexOf('persona:') === 0) { applyNamedPersona(v.slice(8)); if (voiceSel.mode === 'benchmark') bmClearVoice(); }
        else if (v.charAt(0) === '@') { switchStudioCardUi(v); bmSetVoice(v.slice(1)); render(); }
      }
      else if (a === 'studio-voice-add') { voicePickerOpen = false; studioScreen = 'profile'; render(); }
      else if (a === 'studio-voice-creator') { voicePickerOpen = false; tab = 'bench'; render(); }
      else if (a === 'article-apply') applyArticleProposal();
      else if (a === 'article-discard') { articleProposalText = ''; render(); }
      else if (a === 'article-copy') { const ta = $('xwbArticleMaterial'); try { navigator.clipboard.writeText(ta ? ta.value : ''); showFlash(t('已复制')); } catch (e) { showFlash(t('复制失败，请手动选中复制')); } }
      else if (a === 'skill-line') { if (skillPreview) { const line = (skillPreview.lines || [])[Number(v)]; if (line) { const sel = new Set(skillPreview.selectedLines || []); if (sel.has(line)) sel.delete(line); else if (sel.size < 5) sel.add(line); else { showFlash(L3('最多保留 5 条原文写法', 'Choose up to 5 lines' /* 商店版 studio-actions.js:292 */, '原文は最大5行まで')); return; } skillPreview.selectedLines = [...sel]; render(); } } }
      else if (a === 'skill-pack-disable') { skillPackRemoveArm = false; const r = C.skillPackSetDisabled(studioLib, !(studioLib && studioLib.skillPack && studioLib.skillPack.disabled)); studioLib = r.lib; persistStudio(); render(); }
      else if (a === 'skill-pack-uninstall') { // 商店版 studio-actions.js:323-335 两段确认后 delete card.skill
        if (!skillPackRemoveArm) { skillPackRemoveArm = true; render(); }
        else { skillPackRemoveArm = false; const pack = studioLib && studioLib.skillPack;
          if (pack) { const rules = new Set(pack.rules || []);
            studioLib = C.normalizeLibrary(Object.assign({}, studioLib, { skillPack: null,
              skills: (studioLib.skills || []).filter((x) => !rules.has(x)) })); }
          persistStudio(); render(); } }
      else if (a === 'learn-forget') { const at = v.lastIndexOf(':'); const r = C.forgetSignal(studioLib, v.slice(0, at), v.slice(at + 1)); studioLib = r.lib; persistStudio(); render(); }
      else if (a === 'lib-link') linkPublishedUi(v);
      else if (a === 'adopt-record') recordAdoptionUi(v);
    });
    ($('xwbBody') || { addEventListener() {} }).addEventListener('change', (e) => {
      if (e.target.id === 'xwbBenchInput') return;
      if (e.target.id === 'xwbStudioVoice') { const v = e.target.value; if (v) bmSetVoice(v); else bmClearVoice(); render(); }
      if (e.target.id === 'xwbSkillFile' && e.target.files && e.target.files[0]) importSkillFile(e.target.files[0]);
      if (wbDraft && e.target.id === 'xwbSetReplyStyle') wbDraft.aiSpriteReplyStyle = e.target.value;
      if (wbDraft && e.target.id === 'xwbSetPersona') { wbDraft.persona = e.target.value; wbDraft.personaDirty = true; }
      if (wbDraft && e.target.id === 'xwbSetPeekCooldown') wbDraft.aiSpritePeekCooldownMin = Math.min(1440, Math.max(5, Math.round(Number(e.target.value)) || 45));
      if (wbDraft && e.target.id === 'xwbSetPeekDailyMax') wbDraft.aiSpritePeekDailyMax = Math.min(50, Math.max(1, Math.round(Number(e.target.value)) || 5));
    });
    ($('xwbBody') || { addEventListener() {} }).addEventListener('input', (e) => {
      if (wbDraft && e.target.id === 'xwbSetReplyStyle') wbDraft.aiSpriteReplyStyle = e.target.value;
      if (wbDraft && e.target.id === 'xwbSetPersona') { wbDraft.persona = e.target.value; wbDraft.personaDirty = true; }
      if (e.target.id === 'xwbTzQuery') { tzQuery = e.target.value; const list = $('xwbTzList'); if (list) list.innerHTML = tzListHtml(); }
      if (e.target.id === 'xwbBmImportText') bmImportText = e.target.value; // 重绘不丢导入文本
      if (e.target.id === 'xwbCelePersona') celebratePersonaDraft = e.target.value.slice(0, 2500); // 商店版 copilot.js:19 MAX_PERSONA_LEN=2500
      if (e.target.id === 'xwbTrialUrl') proTrialUrlDraft = e.target.value;
      if (e.target.id === 'xwbArticleTopic' || e.target.id === 'xwbArticleMaterial') { studioDraftInputs[e.target.id] = e.target.value; queueArticleSave(); }
      if (e.target.id === 'xwbBmCardEdit' && bmCardEdit) { bmCardEdit.draft = e.target.value; const cc = $('xwbBmCardCount'); if (cc) cc.textContent = e.target.value.length + '/800'; }
    });
    // 商店版 view.js:6753-6763 guardImeDefaults + main.js:4157/7501：IME 组词中 Esc 不触发
    // search 清空/原生 dialog 关闭、Enter 不触发 form 提交（捕获先于下方 keydown 的 isImeEvent 早退）
    if (root && !root.__xwbImeGuardBound) {
      root.__xwbImeGuardBound = true;
      root.addEventListener('keydown', (e) => {
        if (!(e.isComposing || e.keyCode === 229)) return;
        const tg = e.target;
        if (!tg) return;
        if (e.key === 'Escape' || e.code === 'Escape') {
          if (tg.type === 'search' || (tg.closest && tg.closest('dialog[open]'))) e.preventDefault();
        } else if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') {
          if (tg.tagName === 'INPUT' && tg.form) e.preventDefault();
        }
      }, true);
    }
    ($('xwbBody') || { addEventListener() {} }).addEventListener('keydown', (e) => {
      if (C.isImeEvent(e)) return;
      if (e.target.id === 'xwbBmCardEdit') {
        if (e.key === 'Escape') { e.preventDefault(); bmCardEdit = null; render(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); bmSaveStyleCard(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { const b = root.querySelector('[data-act="polish-run"],[data-act="insight-run"],[data-act="ask-run"]'); if (b) { e.preventDefault(); b.click(); } return; }
      // 商店版 main.js:4285-4297 时区搜索框 Enter 选第一个可见项、Esc 只关选择器
      if (e.target.id === 'xwbTzQuery' && e.key === 'Enter') {
        e.preventDefault();
        const firstOpt = root.querySelector('#xwbTzList [data-act="tz-pick"]');
        if (firstOpt) firstOpt.click();
        return;
      }
      if (e.target.id === 'xwbBenchInput' && e.key === 'Enter') addBenchmark();
      if (e.key === 'Enter' && e.target.id === 'xwbLibQuery') { studioQuery = e.target.value.trim(); render(); }
      if (e.key === 'Enter' && e.target.id === 'xwbBenchSearch') { bmQuery = e.target.value.trim().toLowerCase(); render(); }
      if (voicePickerOpen && ['Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(e.key) >= 0 && e.target.closest && e.target.closest('.xwb-voice-wrap')) {
        e.preventDefault(); e.stopPropagation();
        if (e.key === 'Escape') { voicePickerOpen = false; voicePickerHover = false; render(); const tr = $('xwbStudioVoice'); if (tr) tr.focus({ preventScroll: true }); return; }
        const btns = Array.from(root.querySelectorAll('.xwb-voice-menu button'));
        const idx = btns.indexOf(e.target);
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (idx + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
        if (btns[j]) btns[j].focus({ preventScroll: true });
        return;
      }
      if (e.key === 'Escape') closeExposure();
      const rb = e.target.closest && e.target.closest('[role="button"][data-act]');
      if (rb && (e.key === 'Enter' || e.key === ' ') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); rb.click(); return; }
      const tabEl = e.target.closest && e.target.closest('[role="tab"]');
      if (tabEl && ['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key) >= 0) {
        const tablistEl = tabEl.closest('[role="tablist"]');
        const tabs = Array.from((tablistEl || root).querySelectorAll('[role="tab"]')); const i = tabs.indexOf(tabEl);
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        e.preventDefault(); tabs[j].click(); const nt = (tablistEl || root).querySelectorAll('[role="tab"]')[j]; if (nt) nt.focus();
      }
    });
    if (firstBind) document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(C.isImeEvent && C.isImeEvent(e)) && expPortal && expPortal.innerHTML) closeExposure(); });
    // 弹窗焦点陷阱：aria-modal 弹窗打开时 Tab 只在弹窗内循环，Esc 关巡检设置
    if (firstBind) document.addEventListener('keydown', (e) => {
      if (C.isImeEvent && C.isImeEvent(e)) return; // 商店版 main.js:9402 IME 组词 Esc 不关层
      // 商店版 main.js:9429 设置页 Esc 先只关时区选择器，不连设置一起关（丢草稿）
      if (e.key === 'Escape' && tzPopOpen && wbSetOpen) {
        e.preventDefault(); tzPopOpen = false; tzQuery = ''; render();
        const trig = root && root.querySelector('.xwb-tz-trigger'); if (trig) trig.focus({ preventScroll: true });
        return;
      }
      // 设置/会员页 Esc 关闭（缺陷#44）：等同返回/取消，不保存草稿
      if (e.key === 'Escape' && (wbSetOpen || wbMemberOpen) && root && root.contains(document.activeElement)) {
        e.preventDefault();
        if (wbMemberOpen) { wbMemberOpen = false; wbLicMsg = ''; render(); }
        else closePanelSettings();
        const back = $('xwbSetup'); if (back) back.focus({ preventScroll: true });
        return;
      }
      const modal = document.querySelector('[aria-modal="true"]');
      if (!modal || modal.id === 'xfPanel') return; // 小精灵面板自带陷阱
      if (e.key === 'Escape' && patrolOpen && modal.classList.contains('xwb-patrol-modal')) { closePatrolSettings(); return; }
      if (e.key === 'Escape' && analysisOpen && modal.classList.contains('xwb-analysis-modal')) {
        if (analysisHistOpen) { analysisHistOpen = false; analysisHistAll = false; renderAnalysis(); const hb = analysisPortal && analysisPortal.querySelector('[data-analysis="history"]'); if (hb) hb.focus({ preventScroll: true }); return; }
        closeAnalysis(); return;
      }
      if (e.key === 'Escape' && bmBreak && modal.classList.contains('xwb-break-modal')) { closeBreakdown(); return; }
      if (e.key !== 'Tab') return;
      const els = Array.from(modal.querySelectorAll('button:not([disabled]),a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null || el === document.activeElement);
      const idx = C.trapFocusIndex(els.length, els.indexOf(document.activeElement), e.shiftKey);
      if (idx >= 0 && els[idx]) { e.preventDefault(); els[idx].focus(); }
    }, true);
    if (firstBind) window.addEventListener('message', (ev) => {
      if (ev.source !== window || !ev.data) return;
      // v1.9.202：MAIN world 转来的 HomeTimeline 脱敏模板，落盘供跨刷新恢复
      if (ev.data.source === TWEET_SRC && ev.data.type === 'hot-tpl') {
        try { const tpl = ev.data.tpl; const u = new URL(tpl && tpl.url, location.origin);
          const okTpl = u.protocol === 'https:' && !u.username && !u.password && /(^|\.)(x\.com|twitter\.com)$/.test(u.hostname.replace(/\.$/, '')) &&
            /\/graphql\/[^/]+\/(HomeTimeline|HomeLatestTimeline)$/i.test(u.pathname) &&
            /^(GET|POST)$/i.test((tpl.init && tpl.init.method) || 'GET');
          if (okTpl) chrome.storage.local.set({ [HOT_TPL_KEY]: { op: ev.data.op, tpl: { url: String(tpl.url), init: { method: (tpl.init && tpl.init.method) || 'GET', ...(tpl.init && typeof tpl.init.body === 'string' ? { body: tpl.init.body } : {}) } }, at: Date.now() } }); } catch (e) {}
        return;
      }
      if (ev.data.source !== TWEET_SRC) return;
      const items = ev.data.items;
      if (!Array.isArray(items)) return;
      items.forEach((tw) => ingestTweet(tw)); if (hotRec && hotRec.reason === 'no-template' && radarItems.length) { hotRec = Object.assign({}, hotRec, { reason: '' }); try { chrome.storage.local.set({ [HOT_RES]: hotRec }); } catch (e) {} }
      try {
        const BC = G.XAM && G.XAM.BenchmarksCore;
        if (BC && benchState && BC.ingestPassiveTweets) {
          const mapped = items.map((tw) => ({
            id: String(tw.id || ''), authorHandle: tw.authorHandle || tw.handle || '',
            authorName: tw.authorName || tw.name || '', authorAvatar: tw.avatar || '', authorFollowers: C.num(tw.fc), authorUserId: String(tw.uid || ''),
            text: tw.text || tw.txt || '', translatedText: tw.translatedText || '',
            views: C.num(tw.views != null ? tw.views : (tw.counts && tw.counts.view)),
            likes: C.num(tw.likes != null ? tw.likes : (tw.counts && tw.counts.like)),
            retweets: C.num(tw.reposts != null ? tw.reposts : (tw.counts && tw.counts.rt)),
            replies: C.num(tw.replies != null ? tw.replies : (tw.counts && tw.counts.rep)),
            bookmarks: C.num(tw.bookmarks != null ? tw.bookmarks : (tw.counts && tw.counts.bm)),
            media: Array.isArray(tw.media) && tw.media.length ? (tw.media.some((m) => m && (m.t === 'video' || m.t === 'gif' || m.type === 'video' || m.type === 'animated_gif')) ? 'video' : 'image') : 'none', // radar.js detectMedia
            isReply: tw.kind === 'reply', isRetweet: tw.kind === 'rt', isArticle: isArticleOf(tw), // benchmarks.js:213 同名字段
            createdAt: C.num(tw.createdAt || tw.ts) || 0,
          })).filter((x) => x.id && x.authorHandle && x.text);
          let dirty = BC.ingestPassiveTweets(benchState, mapped, Date.now());
          if (BC.collectCandidates) dirty += BC.collectCandidates(benchState, mapped, account ? account.handle : '', Date.now());
          if (dirty) persistBench();
        }
      } catch (e) {}
      lastSyncAt = Date.now();
      if (tab === 'hot') scheduleRender();
    });
    // 收益/归档一落库就重读，面板保持实时，不再只在初始化或手点刷新时更新
    try {
      if (firstBind) chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local' || !changes) return;
        const US0 = G.XAM && G.XAM.updateState;
        if (US0 && changes[US0.STORAGE_KEY]) {
          updateRaw = changes[US0.STORAGE_KEY].newValue || null;
          syncUpdatePeek();
          scheduleRender();
        }
        const keys = [EARN_KEY, EARN_META, DATA_KEY, POST_ARCHIVE_KEY, 'xam_earnings_content_v1'];
        if (!keys.some((k) => changes[k])) return;
        const archiveChanged = !!changes[POST_ARCHIVE_KEY];
        const group = archiveChanged ? [POST_ARCHIVE_KEY, SNAP_KEY] : [EARN_KEY, EARN_META, DATA_KEY, PROFILE_KEY, 'xam_earnings_content_v1'];
        loadDataSoon(group, () => {
          if (archiveChanged) refreshSnapshots();
          scheduleRender();
        });
      });
    } catch (e) {}
  }

  let renderTimer = null;
  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 600);
  }

  // 「替我写」不是焊在收益行的固定按钮：小精灵在旁边不时弹出气泡，文案轮换。
  // 商店版 hero 心情系统（main.js:4987-5536）：心情 idle/look/wave/doodle/wink
  // 每 4.2-6s 随机轮动（气泡/揉脸/回弹/反应中暂停）；想法气泡首帧 2.8s、
  // 显示 5.2s、间隔 17-24s，心情 wave/doodle 交替；按住 210ms 或拖动揉脸
  // pout/stretch/dizzy/pat + 弹簧物理。无收益/曝光/时段触发，原版即如此。
  const bubbleState = { idx: -1, nextAt: Date.now() + 2800, hideAt: 0 };
  const heroState = {
    mood: 'idle', thoughtOpen: false, thoughtText: '',
    kneading: false, springing: false, reacting: false, hardPull: false, lastKneadText: '',
  };
  let heroMoodTimer = 0, heroKneadHoldTimer = 0, heroReactTimer = 0, heroSuppressClickUntil = 0;
  function bubbleIdeas() {
    // 商店版 view.js:1612 HERO_SPIRIT_THOUGHTS 原顺序/原文案（core 统一来源）
    const labels = Sprite.getHeroSpiritThoughts ? Sprite.getHeroSpiritThoughts(lang()) : [];
    const prompts = [t('写一篇新推文'), t('有灵感？帮我写成一条推文'), t('今天发一条？帮我写一篇新推文'),
      t('帮我一次出 3 篇可选草稿'), t('把热帖写成一条推文')];
    return labels.map((label, i) => ({ label, prompt: prompts[i] || prompts[0] }));
  }
  function heroWrap() { return root && root.querySelector('.xwb-sprite-wrap'); }
  function isHeroActive() {
    // 原版 isHeroSpiritActive：可见、未折叠、我的页、无设置/会员、写稿窗未开
    if (document.visibilityState === 'hidden' || collapsed || tab !== 'me') return false;
    if (wbSetOpen || wbMemberOpen || wbAiBusy) return false;
    const wrap = heroWrap();
    return Boolean(wrap && !wrap.classList.contains('xf-away'));
  }
  function applyHeroDom() {
    const wrap = heroWrap();
    if (!wrap) return;
    const away = wrap.classList.contains('xf-away');
    wrap.classList.toggle('is-kneading', !away && heroState.kneading);
    wrap.classList.toggle('is-springing', !away && heroState.springing);
    wrap.classList.toggle('is-reacting', !away && heroState.reacting);
    wrap.classList.toggle('is-hard-pull', !away && heroState.hardPull);
    const btn = wrap.querySelector('.xwb-sprite-inline');
    if (btn) { btn.dataset.mood = heroState.mood || 'idle';
      // 商店版 view.js:2059-2062 renderHeroSpirit：away 时 aria 改收回文案
      btn.setAttribute('aria-label', away
        ? L3('写稿小精灵正在左侧写稿，点击收回', 'Writing Spirit is drafting on the left; click to recall', '執筆精霊は左で執筆中、クリックで戻す')
        : t('帮我写稿 · 点击开写，按住可旋转揉脸')); }
    const bubble = wrap.querySelector('.xwb-scribe-bubble');
    if (bubble) {
      bubble.classList.toggle('is-reaction', heroState.kneading || heroState.springing || heroState.reacting);
      // 商店版 view.js:2065-2067 + main.js:4825-4830：气泡 tabindex=-1，
      // aria-hidden 随 thoughtOpen（away 时恒隐藏）
      bubble.setAttribute('aria-hidden', (!away && heroState.thoughtOpen) ? 'false' : 'true');
      if (heroState.thoughtText) {
        const txt = bubble.querySelector('.xwb-scribe-bubble-txt');
        if (txt) txt.textContent = heroState.thoughtText;
      }
    }
  }
  function scheduleHeroMoodTick() {
    if (heroMoodTimer) clearTimeout(heroMoodTimer);
    heroMoodTimer = setTimeout(() => {
      heroMoodTimer = 0;
      if (isHeroActive() && !heroState.thoughtOpen && !heroState.kneading &&
        !heroState.springing && !heroState.reacting && Sprite.pickNextHeroMood) {
        heroState.mood = Sprite.pickNextHeroMood(heroState.mood);
        applyHeroDom();
      }
      scheduleHeroMoodTick();
    }, 4200 + Math.floor(Math.random() * 1800));
  }
  function hideHeroThought() {
    if (!heroState.thoughtOpen && !heroState.reacting) return;
    heroState.thoughtOpen = false;
    heroState.reacting = false;
    if (heroState.mood === 'wave' || String(heroState.mood || '').startsWith('knead-')) heroState.mood = 'idle';
    const bubble = $('xwbBubble');
    if (bubble) {
      bubble.classList.remove('is-on');
      setTimeout(() => { if (bubble && !bubble.classList.contains('is-on')) bubble.hidden = true; }, 220);
    }
    applyHeroDom();
  }
  function tickBubble() {
    if (heroState.kneading || heroState.springing || heroState.reacting) return; // 反应气泡归揉脸所有
    const bubble = $('xwbBubble');
    const wrap = heroWrap();
    // 原版 scheduleHeroThoughtTick：悬停/菜单/指标提醒中不弹，9s 后重试
    const blocked = !bubble || !isHeroActive() ||
      (wrap && wrap.matches(':hover,:focus-within')) ||
      (root && root.querySelector('.xwb-metric-notice'));
    if (blocked) { if (!heroState.thoughtOpen) bubbleState.nextAt = Date.now() + 9000; return; }
    const now = Date.now();
    if (bubble.hidden) {
      if (now < bubbleState.nextAt) return;
      const ideas = bubbleIdeas();
      if (!ideas.length) return;
      bubbleState.idx = (bubbleState.idx + 1) % ideas.length;
      heroState.thoughtText = ideas[bubbleState.idx].label;
      heroState.thoughtOpen = true;
      heroState.mood = bubbleState.idx % 2 === 0 ? 'wave' : 'doodle';
      const spark = bubble.querySelector('.xwb-bubble-spark');
      if (spark) spark.hidden = true;
      bubble.hidden = false;
      applyHeroDom();
      requestAnimationFrame(() => bubble.classList.add('is-on'));
      bubbleState.hideAt = now + 5200;
      return;
    }
    if (now >= bubbleState.hideAt) {
      hideHeroThought();
      bubbleState.nextAt = now + 17000 + Math.floor(Math.random() * 7000);
    }
  }
  // 揉脸弹簧物理：商店版 main.js:5128-5290 原样（变量/系数/钳制不变）
  let heroSpringRaf = 0, heroSpringLastTs = 0;
  const heroSpring = {
    active: false, dragging: false, fig: null, axis: 0,
    tx: 0, vTx: 0, tTx: 0, ty: 0, vTy: 0, tTy: 0,
    sa: 1, vSa: 0, tSa: 1, spin: 0, vSpin: 0, tSpin: 0,
    skew: 0, vSkew: 0, tSkew: 0, fx: 0, vFx: 0, tFx: 0,
    fy: 0, vFy: 0, tFy: 0, lobeL: 0, vLobeL: 0, tLobeL: 0,
    lobeR: 0, vLobeR: 0, tLobeR: 0, flail: 0, vFlail: 0, tFlail: 0,
  };
  const HERO_VAR_KEYS = [
    '--hs-tx', '--hs-ty', '--hs-spin', '--hs-axis', '--hs-sa', '--hs-sb', '--hs-skew',
    '--hs-fx', '--hs-fy', '--hs-face-sx', '--hs-face-sy', '--hs-cheek-s',
    '--hs-sh-s', '--hs-sh-o', '--hs-arm-l-rot', '--hs-arm-r-rot',
    '--hs-lobe-l-o', '--hs-lobe-l-x', '--hs-lobe-l-s',
    '--hs-lobe-r-o', '--hs-lobe-r-x', '--hs-lobe-r-s',
  ];
  function clearHeroVars(fig) {
    if (!fig || !fig.style) return;
    for (const k of HERO_VAR_KEYS) fig.style.removeProperty(k);
  }
  function resetHeroSpring() {
    if (heroSpringRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(heroSpringRaf);
    heroSpringRaf = 0; heroSpringLastTs = 0;
    heroSpring.active = false; heroSpring.dragging = false;
    if (heroSpring.fig) clearHeroVars(heroSpring.fig);
    heroSpring.fig = null; heroSpring.axis = 0;
    heroSpring.tx = heroSpring.vTx = heroSpring.tTx = 0;
    heroSpring.ty = heroSpring.vTy = heroSpring.tTy = 0;
    heroSpring.sa = heroSpring.tSa = 1; heroSpring.vSa = 0;
    heroSpring.spin = heroSpring.vSpin = heroSpring.tSpin = 0;
    heroSpring.skew = heroSpring.vSkew = heroSpring.tSkew = 0;
    heroSpring.fx = heroSpring.vFx = heroSpring.tFx = 0;
    heroSpring.fy = heroSpring.vFy = heroSpring.tFy = 0;
    heroSpring.lobeL = heroSpring.vLobeL = heroSpring.tLobeL = 0;
    heroSpring.lobeR = heroSpring.vLobeR = heroSpring.tLobeR = 0;
    heroSpring.flail = heroSpring.vFlail = heroSpring.tFlail = 0;
    heroState.kneading = false; heroState.springing = false; heroState.hardPull = false;
  }
  function stepSpringProp(val, vel, target, k, damp, dt) {
    const acc = k * (target - val) - damp * vel;
    const nv = vel + acc * dt;
    return [val + nv * dt, nv];
  }
  function writeHeroSpringVars() {
    const fig = heroSpring.fig;
    if (!fig || !fig.isConnected) return;
    const s = heroSpring;
    const sa = Math.max(0.68, Math.min(1.48, s.sa));
    const sb = Math.max(0.64, Math.min(1.42, 1 / sa));
    const isSquish = Math.abs(Math.sin((s.axis * Math.PI) / 180)) < 0.35 && sa > 1.02;
    const liftFactor = isSquish ? 0.18 : -0.14 * (sa - 1);
    const shScale = Math.max(0.68, Math.min(1.34, 1 + liftFactor + (s.ty > 0 ? s.ty * 0.014 : s.ty * 0.01)));
    const shOpacity = Math.max(0.32, Math.min(0.86, 0.65 + (shScale - 1) * 0.6));
    const cheekS = (1.16 + Math.max(s.lobeL, s.lobeR) * 0.32 + Math.max(0, sa - 1) * 0.4).toFixed(2);
    fig.style.setProperty('--hs-tx', `${s.tx.toFixed(2)}px`);
    fig.style.setProperty('--hs-ty', `${s.ty.toFixed(2)}px`);
    fig.style.setProperty('--hs-spin', `${s.spin.toFixed(2)}deg`);
    fig.style.setProperty('--hs-axis', `${s.axis.toFixed(1)}deg`);
    fig.style.setProperty('--hs-sa', sa.toFixed(3));
    fig.style.setProperty('--hs-sb', sb.toFixed(3));
    fig.style.setProperty('--hs-skew', `${s.skew.toFixed(2)}deg`);
    fig.style.setProperty('--hs-fx', `${s.fx.toFixed(2)}px`);
    fig.style.setProperty('--hs-fy', `${s.fy.toFixed(2)}px`);
    fig.style.setProperty('--hs-face-sx', (1 + Math.max(0, sb - 1) * 0.25).toFixed(3));
    fig.style.setProperty('--hs-face-sy', (1 + Math.max(0, sa - 1) * 0.14).toFixed(3));
    fig.style.setProperty('--hs-cheek-s', cheekS);
    fig.style.setProperty('--hs-sh-s', shScale.toFixed(3));
    fig.style.setProperty('--hs-sh-o', shOpacity.toFixed(2));
    fig.style.setProperty('--hs-arm-l-rot', `${(s.flail + s.skew * 1.4).toFixed(1)}deg`);
    fig.style.setProperty('--hs-arm-r-rot', `${(-s.flail + s.skew * 1.2).toFixed(1)}deg`);
    fig.style.setProperty('--hs-lobe-l-o', Math.min(1, s.lobeL * 1.15).toFixed(2));
    fig.style.setProperty('--hs-lobe-l-x', `${(-s.lobeL * 5.2).toFixed(2)}px`);
    fig.style.setProperty('--hs-lobe-l-s', (0.85 + s.lobeL * 0.42).toFixed(3));
    fig.style.setProperty('--hs-lobe-r-o', Math.min(1, s.lobeR * 1.15).toFixed(2));
    fig.style.setProperty('--hs-lobe-r-x', `${(s.lobeR * 5.2).toFixed(2)}px`);
    fig.style.setProperty('--hs-lobe-r-s', (0.85 + s.lobeR * 0.42).toFixed(3));
  }
  function runHeroSpringLoop(nowTs) {
    heroSpringRaf = 0;
    if (!heroSpring.active || !heroSpring.fig || !heroSpring.fig.isConnected) {
      resetHeroSpring(); applyHeroDom(); return;
    }
    const dt = heroSpringLastTs ? Math.min(0.032, Math.max(0.004, (nowTs - heroSpringLastTs) / 1000)) : 0.016;
    heroSpringLastTs = nowTs;
    const s = heroSpring;
    const kBody = s.dragging ? 340 : 210;
    const cBody = s.dragging ? 26 : 11.5;
    const kFace = s.dragging ? 190 : 170;
    const cFace = s.dragging ? 19 : 10.5;
    [s.tx, s.vTx] = stepSpringProp(s.tx, s.vTx, s.tTx, kBody, cBody, dt);
    [s.ty, s.vTy] = stepSpringProp(s.ty, s.vTy, s.tTy, kBody, cBody, dt);
    [s.sa, s.vSa] = stepSpringProp(s.sa, s.vSa, s.tSa, kBody + 40, s.dragging ? 25 : 10.5, dt);
    [s.spin, s.vSpin] = stepSpringProp(s.spin, s.vSpin, s.tSpin, s.dragging ? 280 : 140, s.dragging ? 24 : 9.5, dt);
    [s.skew, s.vSkew] = stepSpringProp(s.skew, s.vSkew, s.tSkew, kBody, cBody, dt);
    [s.fx, s.vFx] = stepSpringProp(s.fx, s.vFx, s.tFx, kFace, cFace, dt);
    [s.fy, s.vFy] = stepSpringProp(s.fy, s.vFy, s.tFy, kFace, cFace, dt);
    [s.lobeL, s.vLobeL] = stepSpringProp(s.lobeL, s.vLobeL, s.tLobeL, 260, s.dragging ? 22 : 12, dt);
    [s.lobeR, s.vLobeR] = stepSpringProp(s.lobeR, s.vLobeR, s.tLobeR, 260, s.dragging ? 22 : 12, dt);
    [s.flail, s.vFlail] = stepSpringProp(s.flail, s.vFlail, s.tFlail, 220, s.dragging ? 20 : 11, dt);
    writeHeroSpringVars();
    const settled = !s.dragging
      && Math.abs(s.tx) < 0.08 && Math.abs(s.vTx) < 0.6
      && Math.abs(s.ty) < 0.08 && Math.abs(s.vTy) < 0.6
      && Math.abs(s.sa - 1) < 0.008 && Math.abs(s.vSa) < 0.05
      && Math.abs(s.spin - s.tSpin) < 0.4 && Math.abs(s.vSpin) < 3
      && Math.abs(s.fx) < 0.08 && Math.abs(s.fy) < 0.08
      && s.lobeL < 0.02 && s.lobeR < 0.02;
    if (settled) { resetHeroSpring(); applyHeroDom(); return; }
    if (typeof requestAnimationFrame === 'function') heroSpringRaf = requestAnimationFrame(runHeroSpringLoop);
  }
  function ensureHeroSpringRunning() {
    if (!heroSpring.active || heroSpringRaf || typeof requestAnimationFrame !== 'function') return;
    heroSpringLastTs = 0;
    heroSpringRaf = requestAnimationFrame(runHeroSpringLoop);
  }
  function triggerHeroKnead(kind) {
    const moodMap = { pout: 'knead-pout', stretch: 'knead-stretch', dizzy: 'knead-dizzy', pat: 'knead-pat' };
    heroState.mood = moodMap[kind] || 'knead-pout';
    if (Sprite.pickHeroSpiritKneadThought) {
      const text = Sprite.pickHeroSpiritKneadThought(kind, lang(), heroState.lastKneadText);
      heroState.lastKneadText = text;
      heroState.thoughtText = text;
    }
    heroState.thoughtOpen = Boolean(heroState.thoughtText);
    const bubble = $('xwbBubble');
    if (bubble && heroState.thoughtOpen) {
      bubble.hidden = false;
      const spark = bubble.querySelector('.xwb-bubble-spark');
      if (spark) spark.hidden = true;
      requestAnimationFrame(() => bubble.classList.add('is-on'));
    }
    applyHeroDom();
  }
  // 商店版 main.js:5291 onHeroSpiritPointerDown 原样（选择器适配咱们表面）
  function onHeroPointerDown(ev) {
    if (ev.button != null && ev.button !== 0) return;
    const btn = ev.target && ev.target.closest && ev.target.closest('.xwb-sprite-inline');
    if (!btn) return;
    hideSpiritMenu();
    const wrap = heroWrap();
    if (!wrap || wrap.classList.contains('xf-away')) return;
    const fig = btn.querySelector('.hero-spirit-figure');
    if (!fig) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (heroReactTimer) { clearTimeout(heroReactTimer); heroReactTimer = 0; }
    resetHeroSpring();
    const rect = btn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const startX = ev.clientX, startY = ev.clientY;
    let prevX = startX, prevY = startY, prevTs = Date.now();
    let vxInstant = 0, vyInstant = 0;
    let lastAngle = Math.hypot(startX - cx, startY - cy) >= 6 ? Math.atan2(startY - cy, startX - cx) : null;
    let accumAngle = 0, active = false, curKind = '', lastSwitchAt = 0;
    const rubber = (d, lim) => Math.sign(d) * Math.min(lim, Math.pow(Math.abs(d), 0.78) * 0.56);
    const activateKnead = (kind) => {
      active = true;
      heroState.kneading = true;
      heroState.springing = false;
      heroState.reacting = true;
      heroSpring.active = true;
      heroSpring.dragging = true;
      heroSpring.fig = fig;
      curKind = kind;
      lastSwitchAt = Date.now();
      triggerHeroKnead(kind);
      ensureHeroSpringRunning();
    };
    if (heroKneadHoldTimer) clearTimeout(heroKneadHoldTimer);
    heroKneadHoldTimer = setTimeout(() => {
      heroKneadHoldTimer = 0;
      const holdKind = startY < cy - 2 ? 'pat' : 'pout';
      heroSpring.axis = 0;
      heroSpring.tSa = 1.18;
      heroSpring.tTy = holdKind === 'pat' ? 2.5 : 3;
      heroSpring.tFy = 1.6;
      heroSpring.tLobeL = holdKind === 'pout' ? 0.68 : 0.25;
      heroSpring.tLobeR = holdKind === 'pout' ? 0.68 : 0.25;
      activateKnead(holdKind);
    }, 210);
    const onMove = (e) => {
      const nowMs = Date.now();
      const dtMs = Math.max(8, nowMs - prevTs);
      const dxCenter = e.clientX - cx, dyCenter = e.clientY - cy;
      const pullX = e.clientX - startX, pullY = e.clientY - startY;
      const moveFromStart = Math.hypot(pullX, pullY);
      const stepDx = e.clientX - prevX, stepDy = e.clientY - prevY;
      const stepDist = Math.hypot(stepDx, stepDy);
      vxInstant = (stepDx / dtMs) * 1000;
      vyInstant = (stepDy / dtMs) * 1000;
      prevX = e.clientX; prevY = e.clientY; prevTs = nowMs;
      if (!active && moveFromStart <= 6) return;
      if (!active) {
        if (heroKneadHoldTimer) { clearTimeout(heroKneadHoldTimer); heroKneadHoldTimer = 0; }
        const initKind = (pullY < -10 && Math.abs(pullY) > Math.abs(pullX)) ? 'stretch' : (e.clientY < cy - 2 ? 'pat' : 'pout');
        activateKnead(initKind);
      }
      const r = Math.hypot(dxCenter, dyCenter);
      if (r >= 6) {
        const curA = Math.atan2(dyCenter, dxCenter);
        if (lastAngle == null) lastAngle = curA;
        let dA = curA - lastAngle;
        if (dA > Math.PI) dA -= Math.PI * 2;
        else if (dA < -Math.PI) dA += Math.PI * 2;
        accumAngle += (dA * 180) / Math.PI;
        lastAngle = curA;
      }
      const force = Math.min(1, moveFromStart / 54);
      const speedBoost = Math.min(0.16, Math.hypot(vxInstant, vyInstant) / 2200);
      const ox = rubber(pullX, 11), oy = rubber(pullY, 9.5);
      const downwardSquish = pullY > 8 && Math.abs(pullY) >= Math.abs(pullX) * 0.85;
      const dragDeg = moveFromStart >= 4 ? (Math.atan2(pullY, pullX) * 180) / Math.PI : 0;
      heroSpring.axis = downwardSquish ? 0 : dragDeg;
      heroSpring.tSa = 1 + force * 0.36 + speedBoost;
      heroSpring.tTx = ox;
      heroSpring.tTy = downwardSquish ? Math.min(5.5, oy * 0.72 + 1.5) : oy;
      heroSpring.tSpin = accumAngle;
      heroSpring.tSkew = Math.max(-13, Math.min(13, -ox * 1.15 - vxInstant * 0.008));
      heroSpring.tFx = Math.max(-5, Math.min(5, ox * 0.48));
      heroSpring.tFy = Math.max(-4.2, Math.min(4.2, oy * 0.48 + (downwardSquish ? 1.8 : 0)));
      heroSpring.tLobeL = downwardSquish ? force * 0.9 : (pullX < -5 ? Math.min(1, (-pullX / 36) * 0.95) : 0);
      heroSpring.tLobeR = downwardSquish ? force * 0.9 : (pullX > 5 ? Math.min(1, (pullX / 36) * 0.95) : 0);
      heroSpring.tFlail = force * 24 * (pullY < 0 ? -1 : 1);
      const isHard = force > 0.65 || Math.hypot(vxInstant, vyInstant) > 650;
      if (heroState.hardPull !== isHard) {
        heroState.hardPull = isHard;
        wrap.classList.toggle('is-hard-pull', isHard);
      }
      const nextKind = Math.abs(accumAngle) >= 135 ? 'dizzy'
        : (pullY < -12 && Math.abs(pullY) > Math.abs(pullX) * 0.9 && force >= 0.22 ? 'stretch'
          : (force < 0.28 && e.clientY < cy - 2 && Math.abs(accumAngle) < 45 ? 'pat' : 'pout'));
      if (nextKind !== curKind || (nowMs - lastSwitchAt >= 1500 && stepDist > 3)) {
        curKind = nextKind;
        lastSwitchAt = nowMs;
        triggerHeroKnead(nextKind);
      }
      ensureHeroSpringRunning();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      if (heroKneadHoldTimer) { clearTimeout(heroKneadHoldTimer); heroKneadHoldTimer = 0; }
      if (!active) return;
      heroSuppressClickUntil = Date.now() + 360;
      heroState.kneading = false;
      heroState.hardPull = false;
      const reduced = typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || typeof requestAnimationFrame !== 'function') {
        resetHeroSpring(); applyHeroDom();
      } else {
        heroState.springing = true;
        heroSpring.dragging = false;
        heroSpring.tTx = 0; heroSpring.tTy = 0; heroSpring.tSa = 1;
        heroSpring.tSpin = Math.round(heroSpring.spin / 360) * 360;
        heroSpring.tSkew = 0; heroSpring.tFx = 0; heroSpring.tFy = 0;
        heroSpring.tLobeL = 0; heroSpring.tLobeR = 0; heroSpring.tFlail = 0;
        heroSpring.vTx += Math.max(-180, Math.min(180, vxInstant * 0.16));
        heroSpring.vTy += Math.max(-180, Math.min(180, vyInstant * 0.16));
        heroSpring.vSa += Math.max(0.8, Math.min(4.2, Math.abs(heroSpring.sa - 1) * 8));
        applyHeroDom();
        ensureHeroSpringRunning();
      }
      heroReactTimer = setTimeout(() => {
        heroReactTimer = 0;
        heroState.reacting = false;
        heroState.thoughtOpen = false;
        if (!heroState.kneading) heroState.mood = 'idle';
        const bubble = $('xwbBubble');
        if (bubble) {
          bubble.classList.remove('is-on');
          setTimeout(() => { if (bubble && !bubble.classList.contains('is-on')) bubble.hidden = true; }, 220);
        }
        bubbleState.nextAt = Date.now() + 17000 + Math.floor(Math.random() * 7000);
        applyHeroDom();
      }, 2600);
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  }
  function openSprite(sourceEl) {
    const W = G.XAM && G.XAM.workbench;
    // 商店版 main.js:7744 hero 精灵入口带 sourceType:'hero-spirit'（view.js:5141
    // headline「小精灵就位！…/主人想写什么？…」）；前台 openFromWorkbench 消费
    // opts.sourceType 后生效，未消费前与旧行为一致（不传 source，避免误判有来源）。
    if (W && W.openWriting) W.openWriting('', sourceEl, { sourceType: 'hero-spirit', freeWrite: true });
  }
  // 精灵在左侧写稿（away）时点占位/悬浮菜单收回写作面板（对齐原版 hero recall）
  function recallSprite() {
    const W = G.XAM && G.XAM.workbench;
    if (W && W.closeWriting) W.closeWriting();
  }
  function openInsight() {
    analysisOpen = true; analysisHistOpen = false; analysisHistAll = false;
    renderAnalysis();
    // 商店版 pro/analysis/dialog.js:465 打开后聚焦问题输入框（此前聚焦
    // 开始分析钮，键盘用户还得 Tab 回输入框才能打字）。
    requestAnimationFrame(() => { const b = analysisPortal && analysisPortal.querySelector('#xwbAnalysisQ'); if (b) b.focus({ preventScroll: true }); });
  }
  function closeAnalysis() {
    analysisOpen = false; analysisHistOpen = false; analysisHistAll = false;
    if (analysisHistTimer) { clearTimeout(analysisHistTimer); analysisHistTimer = null; }
    unlockScroll('analysis');
    if (analysisPortal) { analysisPortal.remove(); analysisPortal = null; }
  }
  function runAnalysis() {
    if (analysisBusy) return;
    const inp = analysisPortal && analysisPortal.querySelector('#xwbAnalysisQ');
    const q = String((inp && inp.value) || analysisQ || '').trim();
    analysisQ = q; analysisBusy = true; analysisOut = t('分析中…'); renderAnalysis();
    const topic = C.INSIGHT_TOPICS.find((x) => x.id === analysisTopic) || C.INSIGHT_TOPICS[2];
    const prompt = q
      ? C.buildAskPrompt(t(topic.label) + '：' + q, insightFacts(), lang(), askHistory)
      : C.buildInsightPrompt(analysisTopic, insightFacts(), lang());
    aiCast(prompt, (ok, out) => {
      analysisBusy = false;
      analysisOut = ok && out ? out.trim() : t('洞察失败，请检查 AI 接口');
      insightOut = analysisOut; insightTopic = analysisTopic;
      if (ok && out) { askHistory = [{ q: q || t(topic.label), a: analysisOut, topic: analysisTopic, at: Date.now() }].concat(askHistory).slice(0, 10); analysisHistSel = 0; persistAsk(); }
      renderAnalysis();
    });
  }
  function renderAnalysis() {
    if (!analysisOpen || !root) return;
    if (!analysisPortal || !analysisPortal.isConnected) {
      analysisPortal = document.createElement('div');
      analysisPortal.className = 'xwb-analysis-portal';
      document.body.appendChild(analysisPortal); lockScroll('analysis');
    }
    const topics = C.INSIGHT_TOPICS.map((x) =>
      '<button type="button" class="xwb-analysis-chip' + (analysisTopic === x.id ? ' on' : '') + '" data-analysis="topic" data-v="' + x.id + '" aria-pressed="' + (analysisTopic === x.id) + '">' + ic(x.id === 'verified' ? 'verified' : x.id) + ' ' + esc(t(x.label)) + '</button>').join('');
    const group = C.ASK_SUGGESTIONS.find((g) => g.topic === analysisTopic);
    const chips = (group ? group.questions : []).map((q) =>
      '<button type="button" class="xwb-analysis-sug' + (analysisQ === q ? ' on' : '') + '" data-analysis="suggest" data-v="' + esc(q) + '" aria-pressed="' + (analysisQ === q) + '">' + esc(t(q)) + '</button>').join('');
    // 历史悬浮菜单（对齐原版 recentControl 规格）：悬停开最近 5 条（标题+当前条勾），
    // 「查看全部记录」展开全量（标题/话题·时间/删除/答案预览），返回收回最近视图
    const histMeta = (h) => {
      const tp = C.INSIGHT_TOPICS.find((x) => x.id === h.topic);
      const when = h.at ? new Date(h.at).toLocaleString(lang() === 'en' ? 'en-US' : lang() === 'ja' ? 'ja-JP' : 'zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      return [tp ? t(tp.label) : '', when].filter(Boolean).join(' · ');
    };
    const hist = analysisHistOpen
      ? '<div class="xwb-analysis-hist" role="menu" aria-label="' + esc(t('历史记录')) + '">' + (analysisHistAll
          ? '<button type="button" class="xwb-ask-back" data-analysis="hist-back">' + ic('back') + esc(t('返回')) + '</button>' +
            (askHistory.length
              ? askHistory.map((h, i) => '<div class="xwb-ask-hist" role="menuitem" tabindex="0" data-analysis="hist-restore" data-v="' + i + '" aria-current="' + (i === analysisHistSel) + '"><b>' + esc(h.q) + '</b><button type="button" class="xwb-ask-del" data-analysis="hist-del" data-v="' + i + '" aria-label="' + esc(t('删除对话')) + '">' + ic('trash') + '</button>' +
                (histMeta(h) ? '<small>' + esc(histMeta(h)) + '</small>' : '') + '<p>' + esc(h.a) + '</p></div>').join('')
              : '<div class="xwb-analysis-empty">' + esc(t('暂无历史记录')) + '</div>')
          : (askHistory.length
              ? askHistory.slice(0, 5).map((h, i) => '<button type="button" class="xwb-ask-recent" role="menuitem" data-analysis="hist-restore" data-v="' + i + '" aria-current="' + (i === analysisHistSel) + '" title="' + esc(h.q) + '">' + ic('history') + '<span>' + esc(h.q) + '</span>' + (i === analysisHistSel ? '<i class="xwb-ask-check" aria-hidden="true">✓</i>' : '') + '</button>').join('')
              : '<div class="xwb-analysis-empty">' + esc(t('暂无历史记录')) + '</div>') +
            '<button type="button" class="xwb-ask-all" data-analysis="hist-all">' + esc(L3('查看全部记录', 'View all history', 'すべての記録を見る')) + '<i aria-hidden="true">›</i></button>') + '</div>'
      : '';
    analysisPortal.innerHTML =
      '<div class="xwb-patrol-backdrop" data-analysis="backdrop">' +
      '<section class="xwb-analysis-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('帮我分析数据')) + '">' +
      '<header><span class="xwb-patrol-mascot" aria-hidden="true">' + (Sprite.HERO_SPIRIT_SVG || Sprite.MASCOT_MINI_SVG || '') + '</span>' +
      '<b>' + esc(t('帮我分析数据')) + '</b><span class="xwb-analysis-spacer"></span>' +
      '<button type="button" class="xwb-analysis-histbtn" data-analysis="history" aria-haspopup="menu" aria-expanded="' + analysisHistOpen + '">' + ic('history') + ' ' + esc(t('历史记录')) + ' ' + ic('chev') + '</button>' +
      '<button type="button" class="xwb-patrol-x" data-analysis="close" aria-label="' + esc(t('关闭')) + '">×</button></header>' +
      '<div class="xwb-analysis-body">' + hist +
      '<div class="xwb-patrol-label">' + esc(t('想看哪方面')) + '</div>' +
      '<div class="xwb-analysis-topics">' + topics + '</div>' +
      '<div class="xwb-patrol-label">' + esc(t('想具体了解什么（选填）')) + '</div>' +
      '<div class="xwb-analysis-sugs">' + chips + '</div>' +
      '<input id="xwbAnalysisQ" class="xwb-analysis-input" type="text" autocomplete="off" value="' + esc(analysisQ) + '" placeholder="' + esc(t('输入你想了解的问题（选填）')) + '" aria-label="' + esc(t('输入你想了解的问题（选填）')) + '">' +
      (analysisOut ? '<div class="xwb-ai-out xwb-analysis-out" role="status" aria-live="polite">' + esc(analysisOut) + '</div>' : '') +
      '<button type="button" class="xwb-analysis-run" data-analysis="run"' + (analysisBusy ? ' disabled aria-busy="true"' : '') + '>' + ic('sparkle') + ' ' + esc(analysisBusy ? t('分析中…') : t('开始分析')) + '</button>' +
      '</div></section></div>';
    analysisPortal.querySelectorAll('[data-analysis]').forEach((el) => el.addEventListener('click', (ev) => {
      if (ev.isTrusted === false && !portalSyntheticOk) return; // body 级 light DOM：合成 click 不跑分析/删历史（原版 dialog 在 shadow 内）
      const act = el.getAttribute('data-analysis'); const v = el.getAttribute('data-v') || '';
      if (act === 'backdrop') { if (ev.target === el) closeAnalysis(); return; }
      if (act === 'close') { closeAnalysis(); return; }
      if (act === 'history') {
        const inp2 = analysisPortal.querySelector('#xwbAnalysisQ'); if (inp2) analysisQ = inp2.value;
        // 悬停已展开时点击不收起（对齐原版 bindRecent），触摸/键盘点击才切换
        if (analysisHistOpen && ev.detail && el.matches(':hover')) return;
        analysisHistOpen = !analysisHistOpen; if (!analysisHistOpen) analysisHistAll = false;
        renderAnalysis(); return;
      }
      if (act === 'hist-all') { analysisHistAll = true; renderAnalysis(); return; }
      if (act === 'hist-back') { analysisHistAll = false; renderAnalysis(); return; }
      if (act === 'hist-restore') { const h = askHistory[Number(v)]; if (h) { analysisQ = h.q; analysisOut = h.a; analysisHistSel = Number(v); if (h.topic) analysisTopic = h.topic; analysisHistOpen = false; analysisHistAll = false; renderAnalysis(); } return; }
      if (act === 'hist-del') { ev.stopPropagation(); const before = askHistory; const beforeSel = analysisHistSel; askHistory = askHistory.filter((h, i) => i !== Number(v)); if (analysisHistSel === Number(v)) analysisHistSel = -1; else if (analysisHistSel > Number(v)) analysisHistSel--; persistAsk(); renderAnalysis(); showUndo(t('已删除对话'), () => { askHistory = before; analysisHistSel = beforeSel; persistAsk(); renderAnalysis(); }); return; }
      // 商店版 pro/analysis/dialog.js:425-430 切话题后焦点落到新选中的
      // aria-pressed 钮（整壳重渲染此前把焦点丢到 body）。
      if (act === 'topic') { const inp = analysisPortal.querySelector('#xwbAnalysisQ'); analysisQ = inp ? inp.value : analysisQ; analysisTopic = v; renderAnalysis(); const on = analysisPortal.querySelector('.xwb-analysis-chip[aria-pressed="true"]'); if (on) on.focus({ preventScroll: true }); return; }
      if (act === 'suggest') { analysisQ = v; renderAnalysis(); const inp = analysisPortal.querySelector('#xwbAnalysisQ'); if (inp) inp.focus(); return; }
      if (act === 'run') { runAnalysis(); return; }
    }));
    // 历史按钮悬停展开/移开收起（对齐 XGuru 0.1.24 analysis/dialog bindRecent
    // hoverGuard：closeDelay 260 + 安全走廊）；键盘 ArrowDown 展开并聚焦首条
    const histBtn = analysisPortal.querySelector('[data-analysis="history"]');
    const histMenu = analysisPortal.querySelector('.xwb-analysis-hist');
    const closeHist = () => {
      if (!analysisOpen || !analysisHistOpen) return;
      const menu = analysisPortal && analysisPortal.querySelector('.xwb-analysis-hist');
      if (menu && menu.querySelector(':focus-visible')) return;
      analysisHistOpen = false; analysisHistAll = false; renderAnalysis();
    };
    if (!analysisHistHover) {
      const HI = G.XAM && G.XAM.hoverIntent;
      analysisHistHover = HI && typeof HI.create === 'function'
        ? HI.create({ closeDelay: 260, onClose: closeHist })
        : null;
    }
    const keepHist = () => {
      if (analysisHistTimer) { clearTimeout(analysisHistTimer); analysisHistTimer = null; }
      if (analysisHistHover) analysisHistHover.enterPopup();
    };
    const scheduleHistClose = (ev) => {
      if (analysisHistHover) { analysisHistHover.leaveTrigger(ev); return; }
      keepHist();
      analysisHistTimer = setTimeout(() => { analysisHistTimer = null; closeHist(); }, 260);
    };
    if (analysisHistHover && histBtn && histMenu) analysisHistHover.attach(histBtn, histMenu, { side: 'bottom' });
    if (histBtn) {
      histBtn.addEventListener('mouseenter', () => {
        keepHist();
        if (analysisHistHover) analysisHistHover.enterTrigger();
        if (analysisHistOpen) return;
        const inp2 = analysisPortal.querySelector('#xwbAnalysisQ'); if (inp2) analysisQ = inp2.value;
        analysisHistOpen = true; renderAnalysis();
      });
      histBtn.addEventListener('mouseleave', scheduleHistClose);
      histBtn.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown') return;
        e.preventDefault();
        if (!analysisHistOpen) { const inp2 = analysisPortal.querySelector('#xwbAnalysisQ'); if (inp2) analysisQ = inp2.value; analysisHistOpen = true; renderAnalysis(); }
        const first = analysisPortal.querySelector('.xwb-analysis-hist button, .xwb-analysis-hist [tabindex="0"]');
        if (first) first.focus({ preventScroll: true });
      });
    }
    if (histMenu) {
      histMenu.addEventListener('mouseenter', keepHist);
      histMenu.addEventListener('mouseleave', scheduleHistClose);
      // 商店版 pro/analysis/dialog.js:223 历史菜单 focusout 到菜单+触发钮
      // 之外即关（此前 Tab 离开菜单后菜单还挂着，与悬停态不一致）。
      histMenu.addEventListener('focusout', (e) => {
        if (histMenu.contains(e.relatedTarget) || (histBtn && e.relatedTarget === histBtn)) return;
        // 整壳重渲染会销毁刚落焦的元素：按 id / data-analysis 身份恢复
        // （原版只摘菜单节点、无此问题，咱们渲染方式不同须手动保焦）。
        const to = e.relatedTarget;
        const fid = to && to.id ? to.id : '';
        const fact = to && to.getAttribute ? to.getAttribute('data-analysis') : '';
        const fv = to && to.getAttribute ? (to.getAttribute('data-v') || '') : '';
        // 不走 closeHist：其 :focus-visible 守卫是给 mouseleave 的，
        // focusout 当刻旧元素可能仍匹配，会误判不关（原版 close 无条件）。
        analysisHistOpen = false; analysisHistAll = false; renderAnalysis();
        if (!analysisPortal) return;
        const back = fid ? analysisPortal.querySelector('#' + fid)
          : fact ? analysisPortal.querySelector('[data-analysis="' + fact + '"][data-v="' + fv + '"]') : null;
        if (back) back.focus({ preventScroll: true });
      });
      histMenu.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.classList.contains('xwb-ask-hist')) { if (e.isTrusted === false) return; e.preventDefault(); portalSyntheticOk = true; e.target.click(); portalSyntheticOk = false; return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const items = Array.from(histMenu.querySelectorAll('button, [tabindex="0"]'));
        const i = items.indexOf(document.activeElement);
        const j = i + (e.key === 'ArrowDown' ? 1 : -1);
        if (items[j]) items[j].focus({ preventScroll: true });
        else if (histBtn) histBtn.focus({ preventScroll: true });
      });
    }
    const inp = analysisPortal.querySelector('#xwbAnalysisQ');
    // 商店版 pro/analysis/dialog.js:458 Enter 发送、Shift+Enter 不发送
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && e.isTrusted !== false && !C.isImeEvent(e)) { e.preventDefault(); runAnalysis(); } }); // 合成 Enter 不触发 AI 分析
  }
  function openBubble(sourceEl) {
    const W = G.XAM && G.XAM.workbench;
    if (!W || !W.openWriting) return;
    const ideas = bubbleIdeas();
    const idea = ideas[Math.max(0, bubbleState.idx) % ideas.length];
    W.openWriting(idea.prompt, sourceEl);
    if (sourceEl) {
      sourceEl.classList.remove('is-on');
      setTimeout(() => { sourceEl.hidden = true; }, 180);
      bubbleState.nextAt = Date.now() + 9000;
    }
  }

  function paintFabIdentity() {
    const fabName = $('xwbFabName'), fabAva = $('xwbFabAva'), fabSub = $('xwbFabSub'), fabBody = $('xwbFabBody');
    if (!fabBody) return;
    if (fabName) fabName.textContent = (account && account.name) || '…';
    if (fabAva) {
      if (account && account.avatar) { fabAva.style.backgroundImage = 'url(' + account.avatar + ')'; fabAva.textContent = ''; }
      else { fabAva.style.backgroundImage = ''; fabAva.textContent = C.firstGrapheme((account && account.name) || '@').toUpperCase(); }
    }
    const e = earnings || {};
    const cyc = cycle || {};
    const dm = cyc.dmodel || {};
    const stat = (k, v, cls) => '<div class="xwb-mini-s"><div class="xwb-mini-k">' + esc(k) + '</div><div class="xwb-mini-v' + (cls ? ' ' + cls : '') + '">' + v + '</div></div>';
    let sub = '', stats = '', bar = '';
    if (e.enrolled || cyc.hasWindow) {
      const days = Number.isInteger(e.daysToNext) ? e.daysToNext : null;
      const payDay = String(cyc.payDate || e.nextPayoutDateText || '').slice(0, 10);
      if (payDay) { const md = payDay.slice(5).replace('-', '.'); // 商店版 view.js:617-618
        sub = L3(md + ' 发放' + (days != null && days >= 0 ? ' · ' + (days === 0 ? '今天' : days + ' 天后') : ''),
          'Payout ' + md + (days != null && days >= 0 ? ' · ' + (days === 0 ? 'today' : 'in ' + days + 'd') : ''),
          md + ' 入金' + (days != null && days >= 0 ? ' · ' + (days === 0 ? '今日' : days + ' 日後') : '')); }
      const live = dm.todayLive;
      // 原版 renderMini 本期蓝V曝光 = sincePayout.verified（view.js:624）
      const verifiedViews = cyc.since ? cyc.since.verified
        : (cyc.verifiedOk && cyc.hasWindow && Number.isFinite(cyc.impV) ? cyc.impV
          : (cyc.verifiedOk ? (e.curViews || 0) : null));
      const est = cyc.est;
      stats = '<div class="xwb-mini-row">' +
        stat(t('今日实时'), live ? C.count(live.total, lang()) : '—', 'blue') +
        stat(t('本期蓝V曝光'), verifiedViews != null ? C.count(verifiedViews, lang()) : '—') +
        stat(t('本期预估'), est && Number.isFinite(est.mid) ? (earnHidden() ? '****' : C.money(est.mid, 0)) : '—') +
        '</div>';
      const elapsed = C.miniSegElapsed(days);
      // 迷你卡胶囊（对齐 XGuru 0.1.24 view.js:615-633）：封账绿胶囊 + 累计/已赚 pill
      const showEarnedAll = !!(est && cyc.method !== 'history' && cyc.soFar > 0 && est.mid > 0);
      const isFullEarned = showEarnedAll && !cyc.projected;
      const acc = cyc.accumulating;
      const accMid = acc && acc.impV > 0 && Number.isFinite(cyc.rateMid) ? acc.impV * cyc.rateMid / 1000 : null;
      const todayKey = new Date(Date.now() + tzOffsetMin(Date.now()) * 60000).toISOString().slice(0, 10);
      const showAccrual = !!(acc && (accMid != null || (isFullEarned && acc.from && todayKey >= acc.from)));
      const fabLock = $('xwbFabLock');
      if (fabLock) { fabLock.textContent = '✓ ' + t('已封账'); fabLock.hidden = !isFullEarned; }
      const dayFmt = (k) => k ? String(k).slice(5).replace('-', '.') : '';
      const barPill = showAccrual
        ? '<span class="xwb-mini-acc-pill">' + esc(dayFmt(acc.payDate) + ' ' + (accMid != null
            ? L3('累计 ' + (earnHidden() ? '****' : C.money(accMid, 0)), earnHidden() ? '****' : C.money(accMid, 0), '累計中 ' + (earnHidden() ? '****' : C.money(accMid, 0)))
            : t('计费中'))) + '</span>'
        : (showEarnedAll && !isFullEarned
            ? '<span class="xwb-mini-earned-pill">' + esc(t('已赚') + ' ' + (earnHidden() ? '****' : C.money(cyc.soFar, 0))) + '</span>'
            : '');
      if (elapsed != null) {
        bar = '<div class="xwb-mini-bar xwb-mini-seg14">' +
          Array.from({ length: 14 }, (_, i) => '<i class="' + (i < elapsed ? 'on' : '') + '"></i>').join('') + '</div>';
        if (barPill) bar = '<div class="xwb-mini-bar-row">' + bar + barPill + '</div>';
      } // 商店版 view.js:623-636：无下次发放日/倒计时不单独挂累计/已赚 pill
    } else if (e.verified90 || e.verifiedFollowers || (e.progress && e.progress.length)) {
      // 未开通原创奖励：达标进度两列 + 进度条，优先读收益页 current/target
      const pp = pageProgressOf(e);
      const imp = pp.impressions ? pp.impressions.current : (e.verified90 || 0);
      const fol = pp.followers ? pp.followers.current : (e.verifiedFollowers || 0);
      const impT = pp.impressions && pp.impressions.target > 0 ? pp.impressions.target : C.ELIGIBILITY_THRESHOLDS.verifiedImpressions90d;
      const folT = pp.followers && pp.followers.target > 0 ? pp.followers.target : C.ELIGIBILITY_THRESHOLDS.verifiedFollowers;
      // 副标题照原版 renderMini view.js:639-641：ETA 天数优先于通用文案（状态标签仍优先）
      const eta = eligibilityEta(e, impT, pp.impressions ? imp : null);
      sub = e.status === 'eligible' ? t('已达标，可以申请')
        : e.status === 'pending' ? t('审核中')
        : e.status === 'paused' ? t('收益已暂停，详见收益页')
        : imp >= impT ? t('曝光已达标')
        : eta ? L3('预计 ' + eta.days + ' 天后达标', '~' + eta.days + 'd to goal', '約 ' + eta.days + ' 日で達成')
        : t('开通原创内容奖励进度');
      stats = '<div class="xwb-mini-row">' +
        stat(t('90天认证曝光'), C.count(imp, lang()) + '<small> / ' + C.count(impT, lang()) + '</small>', 'blue') +
        stat(t('认证粉丝'), C.count(fol, lang()) + '<small> / ' + C.count(folT, lang()) + '</small>') +
        '</div>';
      bar = '<div class="xwb-mini-bar"><span style="width:' + Math.round(Math.min(1, imp / impT) * 100) + '%"></span></div>';
    } else if (dm.last7) {
      // 原版 renderMini view.js:649-652：近7天认证曝光 + 较前7天涨跌两格
      stats = '<div class="xwb-mini-row">' + stat(t('近7天认证曝光'), '+' + C.count(dm.last7.impV, lang()), 'blue') +
        (Number.isFinite(dm.last7.deltaPct) ? stat(t('较前7天'), metricChangeHtml(dm.last7.deltaPct / 100)) : '') + '</div>';
    }
    // 爆款行：近 hitDays 天本人最高曝光帖（与数据页爆款榜同一池子/口径）
    let hot = '';
    try {
      const r = C.buildHitPosts(hitPool(), account ? account.handle : '', Date.now(), { days: hitDays, sortBy: 'views', kind: hitKind });
      const top = r && r.items && r.items[0];
      if (top) hot = '<div class="xwb-mini-hot"><span class="xwb-mini-tag">' + esc(L3(hitDays + '天爆款', 'Top · ' + hitDays + 'd' /* 商店版 view.js:649 mini-tag */, hitDays + '日トップ')) + '</span><b>' +
        C.count(top.views, lang()) + '</b><span class="xwb-mini-txt">' + esc(top.text || '') + '</span></div>';
    } catch (err) {}
    if (fabSub) { fabSub.textContent = sub; fabSub.hidden = !sub; }
    if (!(e.enrolled || cyc.hasWindow)) { const lk = $('xwbFabLock'); if (lk) lk.hidden = true; }
    fabBody.innerHTML = (stats || '<div class="xwb-mini-sub">' + esc(t('点击展开查看收益与爆款')) + '</div>') + bar + hot;
  }
  function applyCollapse() {
    if (!root) return;
    const card = root.querySelector('.xwb-card');
    const fab = $('xwbFab');
    if (card) card.hidden = collapsed;
    if (fab) fab.hidden = !collapsed;
    root.classList.toggle('xwb-collapsed', collapsed);
    syncUpdatePeek();
    if (collapsed) paintFabIdentity();
    if (!collapsed) { try { if (metricQueue.length) showMetricNext(); } catch (e) {} }
  }
  // 折叠/展开切换：保留右下角锚点（原版 host 右下锚定，形态切换不跳位），钳制后落盘
  function setCollapsed(v) {
    if (!root || collapsed === !!v) { collapsed = !!v; applyCollapse(); return; }
    const dock = dockEmbedded;
    const r0 = root.getBoundingClientRect();
    collapsed = !!v;
    applyCollapse();
    saveUiPrefs();
    if (dock) return;
    const c = C.clampPanelPos(r0.right - root.offsetWidth, r0.bottom - root.offsetHeight,
      root.offsetWidth, root.offsetHeight, window.innerWidth, window.innerHeight, 8);
    root.style.left = c.x + 'px'; root.style.top = c.y + 'px'; root.style.right = 'auto'; root.style.bottom = 'auto';
    try { localStorage.setItem(POS_KEY, JSON.stringify({ x: c.x, y: c.y })); } catch (e) {}
  }
  function saveSettings(patch) {
    // 单字段保存走 settings 乐观锁 patch，不整包冲掉其他页签刚存的字段
    if (patch && G.XAM.settings && G.XAM.settings.saveSettings) { G.XAM.settings.saveSettings(patch, () => {}); return; }
    // 首次加载完成前整包直写会把存量设置冲成一两个字段：未加载时先读存量合并再写
    try {
      if (settingsLoaded) { chrome.storage.local.set({ [STORE]: settings }, () => void chrome.runtime.lastError); return; }
      const patch = Object.assign({}, settings);
      chrome.storage.local.get([STORE], (r) => {
        if (chrome.runtime.lastError) return;
        settings = Object.assign({}, (r && r[STORE]) || {}, patch); settingsLoaded = true;
        chrome.storage.local.set({ [STORE]: settings }, () => void chrome.runtime.lastError);
      });
    } catch (e) {}
  }

  let flashTimer = null;
  let diagExportNote = '', diagExportFailed = false, diagExportTimer = null; // 商店版 main.js:44/199 exportNote/exportFailed
  let syncNote = '', syncNoteTimer = null; // 商店版 main.js:802-810 showSyncNote：warn 态停留 4000ms，期间重绘不冲掉
  function setSyncText(msg, ok, state, titleOverride) {
    const sync = $('xwbSync');
    if (!sync) return;
    sync.className = 'xwb-sync xwb-sync-st' + (state ? ' st-' + state : ok ? ' st-ok' : '');
    sync.innerHTML = '<i></i><span>' + esc(msg) + '</span>';
    // 原生 title 两行明细照原版 view.js:495-525（曝光/收益各自同步时间）
    const ov = C.num(earnMeta && earnMeta.overviewUpdatedAt);
    const oc = C.num(earnMeta && earnMeta.updatedAt);
    const ago = (ts) => ts > 0 ? C.ago(ts, Date.now(), lang()) : L3('从未', 'never', '未同期');
    const detail = L3('曝光同步于 ' + ago(ov) + '\n收益同步于 ' + ago(oc),
      'Views synced ' + ago(ov) + '\nEarnings synced ' + ago(oc),
      '表示数同期 ' + ago(ov) + '\n収益同期 ' + ago(oc));
    // 商店版 view.js:729 renderFoot title：radar 页只显热帖数，syncNote 时 note 在明细前一行
    sync.title = titleOverride != null ? titleOverride : (syncNote && msg === syncNote ? syncNote + '\n' + detail : detail);
  }
  let undoState = null, undoTimer = null;
  function showUndo(msg, restore) {
    undoState = { restore };
    let el = document.getElementById('xwbUndoToast');
    if (!el) { el = document.createElement('div'); el.id = 'xwbUndoToast'; el.className = 'xwb-undo-toast'; document.body.appendChild(el); }
    el.innerHTML = '<span></span><button type="button"></button>';
    el.querySelector('span').textContent = msg;
    const btn = el.querySelector('button'); btn.textContent = t('撤销');
    btn.onclick = (ev) => { if (ev && ev.isTrusted === false) return; const u = undoState; undoState = null; el.remove(); if (u && u.restore) u.restore(); }; // body 级 toast：合成 click 不触发撤销恢复
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { undoState = null; const e2 = document.getElementById('xwbUndoToast'); if (e2) e2.remove(); }, 6000);
    btn.focus();
  }
  function showSyncNote(msg) {
    // 商店版 main.js:802-810 + view.js:692-695：syncNote 为 warn 态、4000ms 后清并重绘
    clearTimeout(syncNoteTimer);
    syncNote = msg;
    setSyncText(msg, false, 'warn');
    syncNoteTimer = setTimeout(() => { syncNote = ''; render(); }, 4000);
  }
  function showFlash(msg, state) {
    if (flashTimer) clearTimeout(flashTimer);
    // 商店版 view.js:682-710 renderFoot syncNote 为 warn 态、main.js showSyncNote 停留 4000ms；
    // 普通成功提示保持 ok/1800ms。
    setSyncText(msg, state !== 'warn', state || undefined);
    flashTimer = setTimeout(render, state === 'warn' ? 4000 : 1800);
  }

  function markHotPool(views, createdMs) {
    // 原版 radar.updatedAt 随 merge 更新，状态行据此显示「x更新」而非浏览提示
    if (views >= 500 && createdMs >= Date.now() - 86400000) hotPoolUpdatedAt = Date.now();
  }
  // isArticle 上游判定（商店版 core/radar.js:341-362/406-451 artRes 非空即长文、
  // core/copilot.js:1568 article-title DOM、:1987 /article/ URL）；inject
  // pickTweet 未带 isArticle 出来（不在本区可改范围），故在 ingest 侧多源认：
  // 显式字段/kind/原始 article 结果/长文 URL，任一命中即长文，只升不降。
  function isArticleOf(tw) {
    if (!tw || typeof tw !== 'object') return false;
    if (tw.isArticle || tw.kind === 'article') return true;
    const art = tw.article;
    if (art && ((art.article_results && art.article_results.result) ||
      (art.articleResults && art.articleResults.result))) return true;
    return /^https:\/\/(?:www\.)?x\.com\/(?:i\/article|[A-Za-z0-9_]{1,15}\/article)\/\d+/.test(String(tw.url || ''));
  }
  function ingestTweet(tw) {
    if (!tw || typeof tw !== 'object') return;
    const id = String(tw.id || tw.id_str || tw.rest_id || '');
    if (!id) return;
    // 同时认两套字段：本扩展 inject.js 的 {handle,txt,counts,media,ts} 与
    // 通用 GraphQL 结构 {authorHandle,text,metrics,createdAt}。
    // 之前只认后者，导致时间线捕获的推文一条都进不来、热点恒为空。
    if (tw.kind === 'rt' || tw.kind === 'reply') return; // 热点池只收原创帖，与参考一致
    const author = C.clean(tw.authorHandle || tw.handle || (tw.user && (tw.user.screen_name || tw.user.username)) || '').replace(/^@/, '');
    const text = C.clean(tw.text || tw.txt || tw.full_text || (tw.legacy && tw.legacy.full_text) || '');
    if (!text) return;
    const metrics = tw.metrics || tw.legacy || tw.counts || tw;
    const viewsRaw = tw.views != null ? (typeof tw.views === 'object' ? tw.views.count : tw.views)
      : (metrics.view != null ? metrics.view :
      (tw.view_count || (typeof metrics.views === 'object' ? metrics.views.count : metrics.views) || metrics.view_count || metrics.impression_count));
    const views = C.num(viewsRaw);
    const createdMs = C.num(tw.createdAt || tw.ts || (typeof metrics.created_at === 'number' ? metrics.created_at : Date.parse(metrics.created_at || '')));
    if (!createdMs || createdMs > Date.now() + 3600000) return; // 时间未知/未来不入池，防按刚发布虚高流速
    // 缩略图：media 组第一张图的 preview/orig url（只展示 X 已加载的 CDN 图，零额外请求）
    const media = Array.isArray(tw.media) ? tw.media : [];
    const m0 = media[0] || {};
    const thumb = thumbUrl(C.clean(tw.thumb || m0.preview || m0.thumb || m0.url || m0.orig || ''));
    const exist = radarItems.find((x) => x.id === id);
    if (exist) {
      if (views > exist.views) exist.views = views;
      exist.peakVelocity = exist.views / Math.max(0.1, (Date.now() - exist.createdAt) / 3600000); // 当前流速，不冻结峰值（字段名兼容旧缓存）
      exist.likes = Math.max(exist.likes || 0, C.num(metrics.favorite_count != null ? metrics.favorite_count : metrics.like));
      exist.reposts = Math.max(exist.reposts || 0, C.num(metrics.retweet_count != null ? metrics.retweet_count : (metrics.rt != null ? metrics.rt : metrics.reposts)));
      exist.replies = Math.max(exist.replies || 0, C.num(metrics.reply_count != null ? metrics.reply_count : (metrics.rep != null ? metrics.rep : metrics.replies)));
      exist.bookmarks = Math.max(exist.bookmarks || 0, C.num(metrics.bookmark_count != null ? metrics.bookmark_count : (metrics.bm != null ? metrics.bm : metrics.bookmarks)));
      if (tw.translatedText) { exist.translatedText = C.clean(tw.translatedText).slice(0, 500); exist.translatedLang = tw.translatedLang || ''; }
      if (thumb && !exist.thumb) exist.thumb = thumb;
      if (m0.t === 'video' || m0.type === 'video') exist.hasVideo = true;
      if (!exist.videoDur && C.num(m0.dur || m0.duration)) exist.videoDur = C.num(m0.dur || m0.duration);
      if (media.length) exist.mediaCount = Math.max(exist.mediaCount || 0, media.length);
      // studio 预览接线：mediaItems 保留 ≤4 项（原版 core/studio.js:120-126；
      // 更新口径原版 main.js:1476 新的更长或旧的无 url 才替换）
      const freshItems = C.mediaItemsOf({ media });
      if (freshItems.length && (!Array.isArray(exist.mediaItems) || freshItems.length > exist.mediaItems.length || !exist.mediaItems.some((m) => m && m.url))) exist.mediaItems = freshItems;
      if (isArticleOf(tw)) exist.isArticle = true; // 原版 main.js:1496-1497 只升不降
      if (!exist.quoted && tw.quoted && tw.quoted.text) exist.quoted = { handle: C.clean(tw.quoted.handle).slice(0, 15), name: C.clean(tw.quoted.name).slice(0, 80), text: C.clean(tw.quoted.text).slice(0, 300), id: C.clean(tw.quoted.id).slice(0, 32) };
      // C区接线：recentPerHour 采样（原版 radar.recordViewSample，≥500 且 24h 内才记，随热点缓存落盘）
      if (exist.views >= 500 && exist.createdAt >= Date.now() - 86400000) C.recordViewSample(exist, Date.now());
      markHotPool(exist.views, exist.createdAt);
      scheduleHotCache(); scheduleHotPeek();
      return;
    }
    const freshItem = {
      id, text: text.slice(0, 500),
      translatedText: C.clean(tw.translatedText || '').slice(0, 500), translatedLang: tw.translatedLang || '', sourceLang: tw.sourceLang || tw.lang || '',
      authorHandle: author,
      authorName: C.clean(tw.authorName || tw.name || (tw.user && tw.user.name) || author),
      avatar: tw.avatar || (tw.user && (tw.user.profile_image_url_https || tw.user.avatar)) || '',
      thumb, capturedAt: Date.now(), peakVelocity: views / Math.max(0.1, (Date.now() - createdMs) / 3600000), hasVideo: !!(tw.hasVideo || m0.t === 'video' || m0.type === 'video' || m0.video), videoDur: C.num(tw.videoDur || m0.dur || m0.duration),
      views, mediaCount: media.length, mediaItems: C.mediaItemsOf({ media }), isArticle: isArticleOf(tw),
      quoted: (tw.quoted && tw.quoted.text) ? { handle: C.clean(tw.quoted.handle).slice(0, 15), name: C.clean(tw.quoted.name).slice(0, 80), text: C.clean(tw.quoted.text).slice(0, 300), id: C.clean(tw.quoted.id).slice(0, 32) } : null,
      likes: C.num(metrics.favorite_count != null ? metrics.favorite_count : (metrics.like != null ? metrics.like : metrics.likes)),
      reposts: C.num(metrics.retweet_count != null ? metrics.retweet_count : (metrics.rt != null ? metrics.rt : metrics.reposts)),
      replies: C.num(metrics.reply_count != null ? metrics.reply_count : (metrics.rep != null ? metrics.rep : metrics.replies)),
      bookmarks: C.num(metrics.bookmark_count != null ? metrics.bookmark_count : (metrics.bm != null ? metrics.bm : metrics.bookmarks)),
      createdAt: createdMs,
      url: tw.url || (author ? 'https://x.com/' + author + '/status/' + id : '')
    };
    // C区接线：新帖首样本（同上门槛），供 recentPerHour 区间时速
    if (views >= 500 && createdMs >= Date.now() - 86400000) C.recordViewSample(freshItem, Date.now());
    radarItems.push(freshItem);
    if (radarItems.length > 300) radarItems = C.pruneRadar(radarItems, 200, Date.now());
    markHotPool(views, createdMs);
    scheduleHotCache(); scheduleHotPeek();
  }

  // 商店版 main.js:1010-1013 radarWriteFailed + view.js:4262 storage notice：
  // 热点池/同步记录落盘失败须在热点状态行明示，不静默吞掉 lastError。
  function markHotStorageFailed() {
    hotRec = Object.assign({}, hotRec || {}, { reason: 'storage' });
    if (tab === 'hot') render();
  }
  let hotCacheTimer = null;
  function scheduleHotCache() {
    if (hotCacheTimer) return;
    hotCacheTimer = setTimeout(() => {
      hotCacheTimer = null;
      try {
        const cutoff = Date.now() - 86400000;
        const items = C.pruneRadar(radarItems.filter((x) => x.createdAt >= cutoff && x.views >= 500), 120, Date.now());
        // 空池不刷新 updatedAt：此前任何被动帖入池都把池时间推新，自动同步
        // 被 15 分钟间隔反复压制、热点页迟迟不出（原版 updatedAt 只随 merge 后的池走）
        if (items.length) hotPoolUpdatedAt = Date.now();
        chrome.storage.local.set({ [HOT_CACHE_KEY]: { items, updatedAt: hotPoolUpdatedAt } }, () => {
          if (chrome.runtime && chrome.runtime.lastError) { markHotStorageFailed(); return; }
          if (hotRec && hotRec.reason === 'storage') { hotRec = Object.assign({}, hotRec, { reason: '' }); if (tab === 'hot') render(); }
        });
      } catch (e) { markHotStorageFailed(); }
    }, 1500);
  }
  function loadHotCache() {
    try {
      chrome.storage.local.get([HOT_CACHE_KEY], (r) => {
        const rec = r && r[HOT_CACHE_KEY];
        if (!rec || !Array.isArray(rec.items)) return;
        const cutoff = Date.now() - 86400000;
        rec.items.forEach((x) => { if (x && x.createdAt >= cutoff && !radarItems.some((y) => y.id === x.id)) radarItems.push(x); });
        if (rec.updatedAt && C.hasCurrentHotItems(rec.items, Date.now(), account && account.handle)) {
          lastSyncAt = rec.updatedAt; hotPoolUpdatedAt = Math.max(hotPoolUpdatedAt, rec.updatedAt);
        }
        if (tab === 'hot') scheduleRender();
      });
    } catch (e) {}
  }

  /**
   * 复用 XAM.EarningsDashboardCore / EarningsCore 的现成计算，基于本地缓存得出本期窗口。
   * 绝不自己编数字：数据不足时 est/ratio 为 null，界面显示「—」。
   * 认证曝光只在 meta.verifiedOnly === true（Analytics 勾选 Verified）时成立。
   */
  function computeCycle(meta, data) {
    const ED = G.XAM && G.XAM.EarningsDashboardCore;
    const EC = G.XAM && G.XAM.EarningsCore;
    if (!ED || !meta) return null;
    const daily = (meta.daily && typeof meta.daily === 'object') ? meta.daily : {};
    const pays = Array.isArray(meta.payouts) ? meta.payouts : [];
    const verifiedOk = meta.verifiedOnly === true;
    const bands = verifiedOk && EC ? EC.rpmBands(daily, pays) : null;
    const fb = verifiedOk && EC ? EC.historyFallbackEst(pays) : null;
    // recent 是同一份 overview 响应里的 hourly_backfill：今日实时卡必须吃它，不能传 null。
    const recent = (meta.recent && typeof meta.recent === 'object') ? meta.recent : null;
    // v1.9.203：今日实时按参考 aggregateTodayLive 的算法——传逐小时回填 + 时区。
    // 时区取设置项，缺省用浏览器系统时区（Intl resolvedOptions），与参考 defaultTimezone 一致。
    const zone = resolveZone(); // auto 按语言解析，不再一律系统时区
    const opts = {
      zone,
      backfillHourly: Array.isArray(meta.backfillHourly) ? meta.backfillHourly : [],
      recentHourly: (meta.recentHourly && typeof meta.recentHourly === 'object') ? meta.recentHourly : {},
      todayTrace: (meta.todayTrace && typeof meta.todayTrace === 'object') ? meta.todayTrace : {},
      syncedAt: C.num(meta.overviewUpdatedAt) || 0, // 原版 overviewTime 只认概览同步时刻，不用任意 meta 更新时刻（会拉长昨日同期窗口压低百分比）
    };
    const dmodel = ED.dashboard(daily, pays, Date.now(), EC ? EC.cycleInfo(Date.now()) : null, recent, opts);
    // C区接线：reference 首发估算需调用方确认已开通+总收益（原版 estimate.js earnings 门槛）；
    // 认证口径未确认时不启用（与 bands/fb 同门）。
    const est = ED.earningsEstimate(daily, pays, Date.now(), bands, fb,
      verifiedOk && dmodel.last7 ? dmodel.last7.perDay : null, meta.nextPayoutDate, recent, zone,
      { enrolled: verifiedOk && meta.status === 'enrolled',
        total: meta.total != null ? meta.total : (data && data.earnTotal != null ? Number(data.earnTotal) : null),
        // E区：本期曝光 sincePayout 的 compareDays 尾日折算基准（原版 overviewTime）
        overviewUpdatedAt: C.num(meta.overviewUpdatedAt) || 0,
        recentHourly: opts.recentHourly, backfillHourly: opts.backfillHourly, todayTrace: opts.todayTrace });
    return Object.assign({}, est, {
      verifiedOk,
      payDate: est.payDate || String(meta.nextPayoutDate || '').slice(0, 10),
      daily,
      pays,
      dmodel
    });
  }

  /* v1.9.202 热点主动同步（对齐 XGuru radar）：
   * 独立 nonce 通道重放本页自己的 HomeTimeline 只读查询，15 分钟一次、仅页面可见时；
   * 响应照常走 handleText → __XAM_TWEETS__ → ingestTweet 入雷达。不落盘凭据、不发写操作。 */
  const HOT_REQ = '__XAM_HOT_REQ__';
  const HOT_RES = '__XAM_HOT_RES__';
  const HOT_NONCE = (() => {
    try { return crypto.randomUUID(); } catch (e) {}
    return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  })();
  let hotArmed = false, hotSyncing = false, hotTimer = null, hotTotalCount = 0;
  let hotSyncStartedAt = 0, hotResult = null, hotCapture = null, hotPoolUpdatedAt = 0;
  function hotPost(data) {
    try {
      // 每次发送前重新 arm：首个 arm 若在 MAIN 侧监听就绪前发出会丢失，
      // 之后 nonce 永不匹配、刷新静默无响应（与巡检桥同类根因）
      hotArmed = true;
      window.postMessage({ source: HOT_REQ, type: 'arm', nonce: HOT_NONCE }, location.origin);
      window.postMessage(Object.assign({ source: HOT_REQ, nonce: HOT_NONCE }, data), location.origin);
    } catch (e) {}
  }
  // 手动刷新完成动效（对齐原版 radar-motion）：同步开始时记下行位置与数值，
  // 完成后新行入场、旧行位移、数值滚动；只记值不留 DOM 节点。自动刷新不播成功动效。
  function returnHotToTop(previousTop) {
    const body = $('xwbBody'); if (!body) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { body.scrollTop = 0; return; }
    body.scrollTop = previousTop;
    const start = body.scrollTop;
    if (start <= 0) return;
    const travel = Math.min(480, 230 + Math.sqrt(start) * 6), rebound = 160, amplitude = Math.min(6, start * 0.04);
    let last = start, began;
    const step = (now) => {
      if (!body.isConnected || body.scrollTop !== last) return;
      began = began == null ? now : began;
      const elapsed = now - began;
      if (elapsed >= travel + rebound) { body.scrollTop = 0; return; }
      const phase = Math.max(0, elapsed - travel) / rebound;
      body.scrollTop = elapsed < travel ? start * Math.pow(1 - elapsed / travel, 2)
        : amplitude * Math.sin(Math.PI * phase) * (1 - phase * phase);
      last = body.scrollTop;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function captureHotRows() {
    try {
      const body = $('xwbBody'); if (!body) return null;
      const rows = new Map();
      const box = body.getBoundingClientRect();
      const tools = body.querySelector('.xwb-hotbar');
      const pinned = body.scrollTop > 0 && tools && tools.getBoundingClientRect().top <= box.top + 1;
      body.querySelectorAll('[data-hot-id]').forEach((row) => {
        const r = row.getBoundingClientRect();
        rows.set(row.getAttribute('data-hot-id'), {
          top: body.scrollTop + r.top - box.top,
          bottom: body.scrollTop + r.bottom - box.top,
          vel: (row.querySelector('.xwb-vel-num') || {}).textContent || '',
          eng: (row.querySelector('.xwb-radar-eng') || {}).textContent || '',
        });
      });
      return { rows, scrollTop: body.scrollTop, inset: pinned ? tools.offsetHeight : 0, filter: settings.workbenchHotFilter === 'fast' ? 'fast' : 'match' };
    } catch (e) { return null; }
  }
  function applyHotReveal() {
    try {
      if (!hotResult || !hotCapture) return;
      const age = Date.now() - hotResult.at;
      if (age >= 1600) { hotResult = null; hotCapture = null; return; }
      const body = $('xwbBody'); if (!body) return;
      const curFilter = settings.workbenchHotFilter === 'fast' ? 'fast' : 'match';
      if (hotCapture.filter && hotCapture.filter !== curFilter) return; // 原版 apply filter guard
      const status = body.querySelector('.xwb-hot-status');
      if (status && !status.classList.contains('warn') && hotResult.success) status.classList.add('xwb-radar-success');
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const base = body.getBoundingClientRect().top;
      // 原版 preserveReadingPosition：锚定 pinned 工具栏下首个存活可见行
      if (hotCapture.inset) {
        for (const [id, prev] of hotCapture.rows) {
          if (prev.bottom > hotCapture.scrollTop + hotCapture.inset) {
            const el = body.querySelector('[data-hot-id="' + id + '"]');
            if (el) { body.scrollTop = hotCapture.scrollTop + ((body.scrollTop + el.getBoundingClientRect().top - base) - prev.top); break; }
          }
        }
      }
      const delta = body.scrollTop - hotCapture.scrollTop;
      const viewH = body.clientHeight, viewTop = body.scrollTop;
      body.querySelectorAll('[data-hot-id]').forEach((row) => {
        const prev = hotCapture.rows.get(row.getAttribute('data-hot-id'));
        const rr = row.getBoundingClientRect();
        const top = body.scrollTop + rr.top - base, bottom = body.scrollTop + rr.bottom - base;
        const visible = bottom > viewTop && top < viewTop + viewH;
        const wasVisible = prev && prev.bottom > hotCapture.scrollTop && prev.top < hotCapture.scrollTop + viewH;
        if (!visible && !wasVisible) return; // 原版只 reveal 可见/曾可见行
        if (!prev) { row.classList.add('xwb-radar-enter'); return; }
        const shift = prev.top - top + delta;
        if (Math.abs(shift) > 1) { row.style.setProperty('--xwb-radar-from', shift + 'px'); row.classList.add('xwb-radar-move'); }
        [['.xwb-vel-num', prev.vel], ['.xwb-radar-eng', prev.eng]].forEach(([sel, old]) => {
          const node = row.querySelector(sel);
          if (!node || !old || old === node.textContent) return;
          node.setAttribute('data-previous', old);
          const next = document.createElement('span'); next.textContent = node.textContent;
          node.replaceChildren(next); node.classList.add('xwb-radar-roll');
        });
      });
    } catch (e) {}
  }
  // 商店版 main.js:1129 visibleHomeTweets + radar.js:715 collectHomeTweets：
  // 首页 DOM 可见帖兜底。原版打开热点页即扫当前信息流、同步失败也扫，
  // 这是它「很快刷出热点、从不见浏览提示」的关键一环，咱们此前整条缺失。
  function collectVisibleHomeTweets() {
    if (!/^\/home\/?$/.test(location.pathname) || !document.body) return [];
    const rows = [];
    document.querySelectorAll('article[data-testid="tweet"]').forEach((art) => {
      try {
        if (art.closest('#layers')) return;
        const own = (sel) => Array.from(art.querySelectorAll(sel))
          .find((el) => el.closest('article[data-testid="tweet"]') === art) || null;
        const timeEl = own('time[datetime]');
        const link = timeEl && timeEl.closest('a[href*="/status/"]');
        const idm = link && /\/status\/(\d+)/.exec(link.getAttribute('href') || '');
        if (!idm) return;
        const un = own('[data-testid="User-Name"]');
        let handle = '', name = '';
        if (un) un.querySelectorAll('span').forEach((sp) => {
          const tx = (sp.textContent || '').trim();
          if (!handle && tx.charAt(0) === '@') handle = tx.slice(1);
          else if (!name && tx && tx.charAt(0) !== '@' && tx !== '·') name = tx;
        });
        const metric = (sel, re) => {
          let el = own(sel);
          if (!el && re) el = Array.from(art.querySelectorAll('a[aria-label], button[aria-label]'))
            .find((n) => n.closest('article[data-testid="tweet"]') === art && re.test(n.getAttribute('aria-label') || '')) || null;
          if (!el) return 0;
          return C.parseCompactMetricCount(el.getAttribute('aria-label') || el.textContent || '');
        };
        const viewsEl = own('a[href*="/analytics"], [data-testid="analytics"]');
        const views = viewsEl
          ? C.parseCompactMetricCount(viewsEl.getAttribute('aria-label') || viewsEl.textContent || '')
          : metric('a[href*="/analytics"]', /\bviews?\b|次查看|浏览|观看/i);
        const photo = own('[data-testid="tweetPhoto"] img, [data-testid="videoPlayer"] img, video[poster]');
        const ava = own('img[src*="profile_images"]');
        rows.push({
          id: idm[1], authorHandle: handle, authorName: name || handle,
          avatar: ava ? ava.getAttribute('src') || '' : '',
          // 长文卡正文兜底 article-title（原版 copilot.js:1561-1564）
          text: (own('[data-testid="tweetText"]') || own('[data-testid="article-title"]') || {}).textContent || '',
          isArticle: !!own('[data-testid="article-title"]'), // 原版 copilot.js:1568
          views,
          likes: metric('[data-testid="like"], [data-testid="unlike"]', /\blikes?\b|喜欢|点赞/i),
          reposts: metric('[data-testid="retweet"], [data-testid="unretweet"]', /\breposts?\b|\bretweets?\b|转[发帖]/i),
          replies: metric('[data-testid="reply"]', /\brepl(?:y|ies)\b|回复/i),
          bookmarks: metric('[data-testid="bookmark"], [data-testid="removeBookmark"]', /\bbookmarks?\b|书签|收藏/i),
          createdAt: timeEl ? Date.parse(timeEl.getAttribute('datetime') || '') || 0 : 0,
          thumb: photo ? (photo.getAttribute('src') || photo.getAttribute('poster') || '') : '',
          mediaCount: photo ? 1 : 0,
          promoted: !!art.closest('[data-testid="placementTracking"]') || !!own('[data-testid="placementTracking"]'),
          socialContext: !!own('[data-testid="socialContext"]'),
          url: handle ? 'https://x.com/' + handle + '/status/' + idm[1] : '',
        });
      } catch (e) {}
    });
    return C.visibleHotTweets(rows, Date.now(), account && account.handle);
  }
  let nextHomeScanAt = 0;
  function scanVisibleHot(onlyUnknown) {
    const tweets = collectVisibleHomeTweets();
    const known = new Set(radarItems.map((x) => String(x.id)));
    const fresh = onlyUnknown ? tweets.filter((x) => !known.has(String(x.id))) : tweets;
    fresh.forEach((tw) => ingestTweet(tw));
    if (fresh.length && C.hasCurrentHotItems(radarItems, Date.now(), account && account.handle)) {
      hotPoolUpdatedAt = Date.now();
      if (tab === 'hot') scheduleRender();
    }
    return fresh.length;
  }
  function hotSyncOnce(force) {
    if (hotSyncing) return;
    hotSyncing = true;
    try {
      chrome.storage.local.get(['xam_settings_v1', HOT_TPL_KEY, HOT_RES, HOT_CACHE_KEY], (r) => {
        const st = (r && r['xam_settings_v1']) || {};
        if (st.hotAutoSync === false && !force) { hotSyncing = false; return; }
        const rec = r && r[HOT_TPL_KEY];
        const now = Date.now();
        hotRec = (r && r[HOT_RES]) || hotRec;
        const retryAt = (r && r[HOT_RES] && r[HOT_RES].retryAt) || 0;
        const cacheRec = r && r[HOT_CACHE_KEY];
        const poolAt = Math.max(hotPoolUpdatedAt,
          cacheRec && C.hasCurrentHotItems(cacheRec.items, now, account && account.handle) ? C.num(cacheRec.updatedAt) : 0);
        // 429 限流冷却连手动刷新也拦截：越刷越限流；其余错误允许手动重试
        if (now < retryAt && hotRec && Number(hotRec.status) === 429) {
          hotSyncing = false;
          if (force) { showFlash(t('已触发限流保护，稍后自动恢复')); if (tab === 'hot') render(); }
          return;
        }
        if (!force && !C.hotAutoDue({ now, lastAutoSyncAt: (r && r[HOT_RES] && r[HOT_RES].successAt) || 0,
          updatedAt: poolAt, retryAt, hasTemplate: !!(rec && rec.tpl),
          // 原版 first = 热点页 && !hasCurrentRadarItems（已过滤池）；咱们池未预过滤，
          // 必须按 mergeRadar 门槛判定，低浏览被动帖不能冒充已有热点压制首刷
          first: tab === 'hot' && !C.hasCurrentHotItems(radarItems, now, account && account.handle),
          visible: document.visibilityState === 'visible', settingsOpen: wbSetOpen, intervalMin: st.hotSyncIntervalMin })) { hotSyncing = false; return; }
        hotSyncStartedAt = now; hotResult = null;
        hotCapture = force ? captureHotRows() : null;
        if (tab === 'hot') render();
        // 有模板才重放；把存储模板恢复到 MAIN world（跨刷新场景）
        if (rec && rec.tpl) hotPost({ type: 'restore', tpl: rec.tpl });
        let settled = false;
        // 商店版 main.js:1136 finishRadarSync：非 ok/limited/login 一律先扫
        // 首页 DOM 可见帖兜底，扫到即 outcome=visible；lastAutoSyncAt 只记 ok。
        const settle = (outcome, status, rateResetSec) => {
          if (settled) return;
          settled = true;
          let finalOutcome = outcome;
          if (!['ok', 'limited', 'login'].includes(finalOutcome)) {
            try { if (scanVisibleHot(false) > 0) finalOutcome = 'visible'; } catch (e) {}
          }
          const prev = (r && r[HOT_RES]) || {};
          if (finalOutcome === 'ok') {
            hotRec = { successAt: Date.now(), status: status || 200, failCount: 0, retryAt: 0, reason: '' };
          } else if (finalOutcome === 'visible') {
            hotRec = Object.assign({}, prev, { reason: 'visible', retryAt: C.hotRetryAt({ now: Date.now() }) });
          } else if (finalOutcome === 'no_template') {
            hotRec = Object.assign({}, prev, { reason: 'no-template', retryAt: C.hotRetryAt({ now: Date.now() }) });
          } else {
            hotRec = Object.assign({}, prev, {
              failCount: (prev.failCount || 0) + 1,
              retryAt: C.hotRetryAt({ now: Date.now(), status: status || 0, rateResetSec }),
              status: status || 0,
              reason: finalOutcome === 'timeout' ? 'timeout' : finalOutcome === 'network' ? 'network'
                : finalOutcome === 'filtered' ? 'filtered' : '',
            });
          }
          try { chrome.storage.local.set({ [HOT_RES]: hotRec }, () => { if (chrome.runtime && chrome.runtime.lastError) markHotStorageFailed(); }); } catch (e) { markHotStorageFailed(); }
          hotSyncing = false; hotSyncStartedAt = 0;
          if (force && (finalOutcome === 'ok' || finalOutcome === 'visible')) {
            hotResult = { at: Date.now(), success: finalOutcome === 'ok' };
          }
          if (tab === 'hot') { render(); applyHotReveal(); }
        };
        const waiter = (ev) => {
          if (ev.source !== window || !ev.data || ev.data.source !== HOT_RES || ev.data.type !== 'done' || ev.data.reqId !== now) return;
          window.removeEventListener('message', waiter);
          const status = Number(ev.data.status) || 0;
          if (ev.data.ok) {
            // 响应经 handleText 300ms 缓冲才入池，等一拍再判 accepted/filtered（原版 ingest 后判定）
            setTimeout(() => settle(hotPoolUpdatedAt >= now ? 'ok' : 'filtered', status, ev.data.rateResetSec), 500);
          } else if (status === 429) settle('limited', status, ev.data.rateResetSec);
          else if (status === 401 || status === 403) settle('login', status, ev.data.rateResetSec);
          else if (ev.data.reason === 'no-template') settle('no_template', status, ev.data.rateResetSec);
          else settle('network', status, ev.data.rateResetSec);
        };
        window.addEventListener('message', waiter);
        setTimeout(() => {
          window.removeEventListener('message', waiter);
          settle('timeout', 0, 0);
        }, C.HOT_SYNC_TIMEOUT_MS);
        hotPost({ type: 'sync', reqId: now });
      });
    } catch (e) { hotSyncing = false; }
  }
  function startHotSync() {
    try { hotPost({ type: 'arm', nonce: HOT_NONCE }); } catch (e) {}
    try { chrome.storage.local.get([HOT_RES], (r) => { hotRec = (r && r[HOT_RES]) || hotRec; if (tab === 'hot') render(); }); } catch (e) {}
    if (tab === 'hot') setTimeout(() => hotSyncOnce(false), 1500);
    if (hotTimer) clearInterval(hotTimer);
    hotTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      // 每 30 秒检查、满 15 分钟才同步（对齐原版）；不限热点 Tab，停在我的/对标也同步
      hotSyncOnce(false);
    }, C.HOT_AUTO_CHECK_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') hotSyncOnce(false);
    });
    // 商店版 main.js:10583 readHome：热点页+首页+无当前热点（或 visible 提示）时
    // 每 1.5 秒扫 DOM 可见帖入池，滚动加载的新帖随即补进热点，不等下一次同步。
    setInterval(() => {
      if (document.visibilityState !== 'visible' || tab !== 'hot' || hotSyncing || wbSetOpen) return;
      if (!/^\/home\/?$/.test(location.pathname)) return;
      if (C.hasCurrentHotItems(radarItems, Date.now(), account && account.handle) &&
        !(hotRec && hotRec.reason === 'visible')) return;
      if (Date.now() < nextHomeScanAt) return;
      nextHomeScanAt = Date.now() + 1500;
      try { scanVisibleHot(true); } catch (e) {}
    }, 1500);
  }

  /** v1.9.202：账号资料兜底。xam_data_v1 跨天会重建 authors，X 页面没刷到本人资料时
   *  头像/昵称/粉丝会退化成默认值（截图里的蓝色 L + 0 粉丝）。参考 XGuru 把 profile
   *  持久存在账号状态里；这里用独立快照兜底，只在拿到真实正数粉丝/头像时回写，避免 0 污染。 */
  function hydrateAccount(acc, snap) {
    if (!acc) return acc;
    const handle = String(acc.handle || '').toLowerCase();
    // 快照 handle 为空（早期 content.js 通道写入的不带 handle）时接受，避免串号：非空则必须匹配
    const snapHandle = snap && typeof snap === 'object' ? String(snap.handle || '').toLowerCase() : 'x';
    const s = snap && typeof snap === 'object' && (!snapHandle || snapHandle === handle) ? snap : null;
    let changed = false;
    const patch = (k, v) => { if (v != null && v !== '') { acc[k] = v; changed = true; } };
    if (!acc.avatar) patch('avatar', s && s.avatar);
    if (!acc.name || acc.name === acc.handle) patch('name', s && s.name);
    const fansFromSnap = !(Number(acc.followers) > 0) && !!(s && Number(s.followers) > 0);
    if (!(Number(acc.followers) > 0)) patch('followers', s && Number(s.followers) > 0 ? Number(s.followers) : null);
    // 拿到完整资料时回写快照（只存身份信息，不含凭据）
    const goodAvatar = !!acc.avatar, goodName = !!acc.name && acc.name !== acc.handle, goodFans = Number(acc.followers) > 0;
    if (goodAvatar || goodName || goodFans) {
      const next = {
        handle: handle,
        avatar: goodAvatar ? acc.avatar : (s && s.avatar) || '',
        name: goodName ? acc.name : (s && s.name) || '',
        followers: goodFans ? Number(acc.followers) : (s && Number(s.followers) > 0 ? Number(s.followers) : 0),
        // DOM 缩写数（如 1.2万）只是近似：标记保留，精确源到达后必须能覆盖它，
        // 不能在回写时把近似数洗成精确数永久占位。
        followersApprox: fansFromSnap ? !!(s && s.followersApprox) : false,
        updatedAt: Date.now()
      };
      try {
        const prev = s || {};
        if (next.avatar !== prev.avatar || next.name !== prev.name || next.followers !== prev.followers) {
          chrome.storage.local.set({ [PROFILE_KEY]: next });
        }
      } catch (e) {}
    }
    return acc;
  }

  // 粉丝总数 DOM 补取（多候选）：本人主页头部 /followers 链接的 title 精确数优先，
  // aria-label / 文本精确数次之，缩写数（1.2万/12.3K）最后兜底并标记近似。
  // 只认 href 恰为 /<本人>/followers 的链接，蓝V粉丝链接 href 不同段、天然排除。
  function parseFollowersCountText(raw) {
    const s = String(raw || '').replace(/,/g, '').trim();
    const m = s.match(/(\d+(?:\.\d+)?)\s*([万亿KMB])?/i);
    if (!m) return null;
    const mult = m[2] ? ({ '万': 1e4, '亿': 1e8, K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] || 1) : 1;
    const n = Math.round(parseFloat(m[1]) * mult);
    return n > 0 ? { n, approx: !!m[2] } : null;
  }
  function scrapeFollowersDom(handle) {
    const h = String(handle || '').toLowerCase();
    if (!h || typeof document === 'undefined') return null;
    let approxHit = null;
    let links = [];
    try { links = Array.from(document.querySelectorAll('a[href*="/followers"]')); } catch (e) { return null; }
    for (const link of links) {
      const href = (link.getAttribute && link.getAttribute('href')) || '';
      // 相对/绝对/query 都认；verified_followers 不是 /followers 结尾段，天然排除
      const m = href.match(/(?:^|\/)([A-Za-z0-9_]{1,15})\/followers\/?(?:[?#].*)?$/);
      if (!m || m[1].toLowerCase() !== h) continue;
      const titled = [link].concat(Array.from(link.querySelectorAll ? link.querySelectorAll('[title]') : []));
      for (const el of titled) {
        const hit = el.getAttribute && parseFollowersCountText(el.getAttribute('title'));
        if (hit && !hit.approx) return hit;
      }
      const ariaHit = parseFollowersCountText(link.getAttribute && link.getAttribute('aria-label'));
      if (ariaHit && !ariaHit.approx) return ariaHit;
      const textHit = parseFollowersCountText(link.textContent);
      if (textHit && !textHit.approx) return textHit;
      if (textHit && !approxHit) approxHit = textHit;
    }
    return approxHit;
  }
  function persistProfileFollowers(n, approx) {
    try {
      chrome.storage.local.get(PROFILE_KEY, (r) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const p = (r && r[PROFILE_KEY]) || {};
        if (Number(p.followers) > 0 && p.followersApprox !== true && approx) return; // 已有精确数不被近似覆盖
        chrome.storage.local.set({ [PROFILE_KEY]: {
          handle: String(account.handle || '').toLowerCase(),
          avatar: account.avatar || p.avatar || '', name: account.name || p.name || '',
          followers: n, followersApprox: !!approx, updatedAt: Date.now() } });
      });
    } catch (e) {}
  }
  // 账号栏悬浮照原版 view.js:5592-5623 renderAccountBar：总粉丝=蓝V+其他拆分，
  // 蓝V粉丝占总粉丝百分比，来源按蓝V数是否取自收益页进度（pageProgress）区分混合来源。
  function paintAcctTips() {
    const folTip = $('xwbFolTip'), vfTip = $('xwbVfTip');
    if (!folTip && !vfTip) return;
    const total = account && Number(account.followers) > 0 ? Number(account.followers) : null;
    const verified = account && Number(account.verifiedFollowers) > 0 ? Number(account.verifiedFollowers) : null;
    const hasSplit = total != null && verified != null && verified <= total;
    const verifiedOnRewards = !!(earnings && pageProgressOf(earnings).followers);
    const mixed = L3('总粉丝取自 X 数据分析，蓝 V 粉丝取自 X 收益页', 'Followers from X Analytics, verified followers from X Rewards', 'フォロワーは X 分析、認証フォロワーは X 収益から');
    const overview = L3('X 数据分析 · 概览', 'X Analytics · Overview', 'X 分析 · 概要');
    if (folTip) folTip.innerHTML = metricDetailHtml({ value: total != null ? exactCount(total) : '—',
      title: L3('总粉丝', 'Followers', 'フォロワー'),
      source: hasSplit && verifiedOnRewards ? mixed : overview,
      formula: hasSplit ? L3('蓝 V 粉丝 ＋ 其他粉丝', 'Verified + other followers', '認証フォロワー ＋ その他') : '',
      steps: hasSplit ? [[L3('蓝 V 粉丝', 'Verified followers', '認証フォロワー'), exactCount(verified)],
        [L3('其他粉丝', 'Other followers', 'その他のフォロワー'), exactCount(total - verified)]] : [] });
    if (vfTip) {
      const pct = hasSplit && total > 0 ? (verified / total * 100).toFixed(1) : null;
      vfTip.innerHTML = metricDetailHtml({ value: verified != null ? exactCount(verified) : '—',
        title: L3('蓝 V 粉丝', 'Verified followers', '認証フォロワー'),
        source: verifiedOnRewards ? (pct ? mixed : L3('X 收益页', 'X Rewards', 'X 収益')) : overview,
        summary: pct ? L3('占总粉丝的 ' + pct + '%', pct + '% of followers', 'フォロワーの ' + pct + '%') : '',
        formula: pct ? L3('蓝 V 粉丝 ÷ 总粉丝 × 100%', 'Verified ÷ followers × 100%', '認証フォロワー ÷ フォロワー × 100%') : '',
        steps: pct ? [[L3('蓝 V 粉丝', 'Verified followers', '認証フォロワー'), exactCount(verified)],
          [L3('总粉丝', 'Followers', 'フォロワー'), exactCount(total)]] : [] });
    }
  }
  function paintFollowers() {
    const fol = $('xwbFollowers');
    // 总数绝不空白：>0 显精确数，未知显 —（不显 0/空串误导）
    if (fol && account) fol.textContent = Number(account.followers) > 0 ? exactCount(account.followers) : '—';
    paintAcctTips();
  }
  // 涨粉快照/轨迹兜底（本批管线）：earnMeta.followerSnapshots/followerTrace
  // 最近一个 followers>0 即总数显示源，概览/DOM/接口全缺时也不空白。
  function followersFromTrendMeta() {
    const m = earnMeta || {};
    if (m.handle && account && String(m.handle).toLowerCase() !== String(account.handle || '').toLowerCase()) return 0;
    const snaps = m.followerSnapshots && typeof m.followerSnapshots === 'object' ? m.followerSnapshots : {};
    const days = Object.keys(snaps).sort().reverse();
    for (const d of days) {
      const n = Number(snaps[d] && snaps[d].followers);
      if (n > 0) return n;
    }
    const trace = Array.isArray(m.followerTrace) ? m.followerTrace : [];
    for (let i = trace.length - 1; i >= 0; i--) {
      const n = Number(trace[i] && trace[i].followers);
      if (n > 0) return n;
    }
    return 0;
  }
  let followersDomRetryTimer = 0;
  function scheduleFollowersDomRetry(handle, attempt) {
    // DOM 时机兜底：SPA 导航到主页/悬浮卡后链接才出现，1.5s/4s/10s 重刮
    if (attempt >= 3 || followersDomRetryTimer) return;
    const delays = [1500, 4000, 10000];
    followersDomRetryTimer = setTimeout(() => {
      followersDomRetryTimer = 0;
      if (!account || String(account.handle || '').toLowerCase() !== String(handle || '').toLowerCase()) return;
      if (Number(account.followers) > 0) return;
      const hit = scrapeFollowersDom(handle);
      if (hit) {
        account.followers = hit.n;
        persistProfileFollowers(hit.n, hit.approx);
        recordDiag('info', 'followers.dom', { handle, n: hit.n, approx: hit.approx, path: location.pathname, retry: attempt + 1 });
        paintFollowers();
        return;
      }
      scheduleFollowersDomRetry(handle, attempt + 1);
    }, delays[attempt]);
  }
  let acctSwapBusy = false;
  let followersBackfillAt = 0; // 粉丝总数补取节流（旧版每页只试一次，首帧无 DOM/无模板即永久放弃）
  let loadPendingKeys = null, loadPendingCbs = [], loadTimer = null, loadFirstAt = 0, loadInFlight = false;
  function loadDataSoon(keys, cb) {
    if (!loadPendingKeys) { loadPendingKeys = new Set(); loadFirstAt = Date.now(); }
    (keys || []).forEach((k) => loadPendingKeys.add(k));
    if (cb) loadPendingCbs.push(cb);
    const wait = Math.min(300, Math.max(0, 1500 - (Date.now() - loadFirstAt)));
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      loadTimer = null;
      if (loadInFlight) { loadDataSoon([], null); return; }
      const ks = Array.from(loadPendingKeys); const cbs = loadPendingCbs;
      loadPendingKeys = null; loadPendingCbs = []; loadInFlight = true;
      loadData(() => { loadInFlight = false; cbs.forEach((f) => { try { f(); } catch (e) {} }); }, false, ks);
    }, wait);
  }
  function loadData(cb, skipProbe, onlyKeys) {
    // 多账号隔离：当前页面账号与上次记录不一致时，先把账号相关键换仓再读，
    // 避免收益/对标/草稿等串到另一个账号。识别来源 xam_data_v1.self。
    if (!skipProbe && !acctSwapBusy) {
      // 换仓走 SW 串行事务（xam_account_swap），不在页签里 get→set→remove 裸奔
      acctSwapBusy = true;
      const done = () => { acctSwapBusy = false; loadData(cb, true, onlyKeys); };
      try {
        chrome.runtime.sendMessage({ type: 'xam_account_swap' }, () => { void chrome.runtime.lastError; done(); });
      } catch (e) { done(); }
      return;
    }
    const ALL_KEYS = [EARN_KEY, EARN_META, DATA_KEY, POST_ARCHIVE_KEY, SNAP_KEY, BM_KEY, BM_STATE_KEY, VOICE_KEY, STORE, PROFILE_KEY, STUDIO_KEY, ASK_KEY, TREND_KEY, ADVICE_KEY, 'xam_my_formula_v1', 'xam_earnings_content_v1', 'xam_ai_cfg_v1'];
    const keys = onlyKeys && onlyKeys.length ? ALL_KEYS.filter((k) => onlyKeys.indexOf(k) >= 0) : ALL_KEYS;
    const has = (k) => keys.indexOf(k) >= 0;
    chrome.storage.local.get(keys, (r) => {
      if (chrome.runtime && chrome.runtime.lastError) { if (cb) cb(); return; } // 读失败保留内存态，禁止空库写回/自动预设
      r = r || {};
      if (has(EARN_KEY) || has(EARN_META)) { earnings = C.buildEarnings({ data: r[EARN_KEY], meta: r[EARN_META] }, Date.now(), tzOffsetMin(Date.now())); earnLoaded = true; earnMeta = r[EARN_META] && typeof r[EARN_META] === 'object' ? r[EARN_META] : earnMeta; }
      if (has('xam_earnings_content_v1')) contentSync = r.xam_earnings_content_v1 && typeof r.xam_earnings_content_v1 === 'object' ? r.xam_earnings_content_v1 : null;
      if (has(STORE)) { settings = r[STORE] || settings; settingsLoaded = true; }
      if (has('xam_ai_cfg_v1')) aiCfg = (r.xam_ai_cfg_v1 && typeof r.xam_ai_cfg_v1 === 'object') ? r.xam_ai_cfg_v1 : aiCfg;
      if (has(VOICE_KEY)) voiceSel = r[VOICE_KEY] && typeof r[VOICE_KEY] === 'object' ? r[VOICE_KEY] : { mode: 'self', handle: '' };
      if (has(STUDIO_KEY)) { studioLib = C.normalizeLibrary(r[STUDIO_KEY]); studioSnapIds = studioIdSets(studioLib);
        // per-card：恢复当前卡身份（原版 studio.active 持久化）；旧库无 activeCard 归 self
        if (studioLib.activeCard.indexOf('persona:') === 0) { activePersona = studioLib.activeCard.slice(8);
          const per = studioLib.personas.find((x) => x.name === activePersona); if (per) personaLookSel = per.look; }
        else activePersona = '';
      } // 部分加载未读该键时绝不置空
      if (!askHistory.length && Array.isArray(r[ASK_KEY])) askHistory = r[ASK_KEY].filter((h) => h && h.q).slice(0, 10);
      if (has(TREND_KEY) && !trendOut && r[TREND_KEY] && typeof r[TREND_KEY] === 'object') {
        const cached = String(r[TREND_KEY].text || '');
        const cap = lang() === 'en' ? 200 : lang() === 'ja' ? 120 : 86;
        // 旧版长 Markdown 解读缓存直接作废：原版正文是单段短摘要，作废后自动重读
        if (r[TREND_KEY].lang === lang() && cached && cached.length <= cap && !/[#*`]/.test(cached)) {
          trendOut = cached; trendAt = C.num(r[TREND_KEY].at); trendLang = lang();
          trendIds = Array.isArray(r[TREND_KEY].ids) ? r[TREND_KEY].ids.map(String).slice(0, 3) : [];
          trendSnap = Array.isArray(r[TREND_KEY].snapshot) ? r[TREND_KEY].snapshot : null;
        } else if (r[TREND_KEY].lang && r[TREND_KEY].lang !== lang()) {
          trendLang = String(r[TREND_KEY].lang); trendAt = C.num(r[TREND_KEY].at);
          trendSnap = Array.isArray(r[TREND_KEY].snapshot) ? r[TREND_KEY].snapshot : null;
        }
      }
      if (has(ADVICE_KEY) && !adviceEntry && r[ADVICE_KEY] && typeof r[ADVICE_KEY] === 'object') adviceEntry = r[ADVICE_KEY];
      // 新对标真源（BenchmarksCore state）；旧 BM_KEY 仅作兼容
      const BC = G.XAM && G.XAM.BenchmarksCore;
      if (BC && has(BM_STATE_KEY)) { // 部分加载未读对标键时绝不写预设整表覆盖
        const storedBench = BC.ensureState(r[BM_STATE_KEY]);
        // v1.9.229 根治已存条数存不下来：归档落库触发 loadData 重读时，刚拉取的
        // 分身数据可能尚未落盘，整表覆盖会把已存帖子冲掉。逐账号保留帖子更多/
        // 更新更新的一份并取并集。
        if (benchState && Array.isArray(benchState.list) && benchState.list.length) {
          const byH = new Map(storedBench.list.map((b) => [String(b.handle).toLowerCase(), b]));
          for (const b of benchState.list) {
            const k = String(b.handle).toLowerCase(); const old = byH.get(k);
            if (!old || (b.posts || []).length > (old.posts || []).length || (b.updatedAt || 0) > (old.updatedAt || 0)) byH.set(k, b);
          }
          // 墓碑并集：任一侧已删且条目加入时刻不晚于删除时刻，不许并集复活
          const tombAll = Object.assign({}, benchState.tombstones || {}, storedBench.tombstones || {});
          for (const h of Object.keys(tombAll)) tombAll[h] = Math.max(Number((benchState.tombstones || {})[h]) || 0, Number((storedBench.tombstones || {})[h]) || 0);
          storedBench.tombstones = tombAll;
          storedBench.list = Array.from(byH.values()).filter((b) => { const at = tombAll[String(b.handle).toLowerCase()]; return !at || (Number(b.addedAt) || 0) > at; });
          if ((benchState.updatedAt || 0) > (storedBench.updatedAt || 0)) storedBench.updatedAt = benchState.updatedAt;
        }
        benchState = storedBench;
        // v1.9.202：对齐 XGuru 冷启动——首次进入自动装载预设创作者，
        // 不再要求用户手动点「导入预设包」才看到对标内容。只做一次，可整体移出。
        if (!benchState.presetImported) {
          BC.addPresetTrack(benchState, null, Date.now());
          benchState.presetImported = true;
          try { chrome.storage.local.set({ [BM_STATE_KEY]: benchState }); } catch (e) {}
        }
        benchmarks = benchState.list.slice();
      } else if (!BC && has(BM_KEY)) {
        benchmarks = Array.isArray(r[BM_KEY]) ? r[BM_KEY] : [];
      }
      if (has('xam_my_formula_v1')) myFormula = r.xam_my_formula_v1 && typeof r.xam_my_formula_v1 === 'object' ? r.xam_my_formula_v1 : myFormula;
      if (has(POST_ARCHIVE_KEY)) postArchive = r[POST_ARCHIVE_KEY] && typeof r[POST_ARCHIVE_KEY] === 'object' ? r[POST_ARCHIVE_KEY] : null;
      if (has(SNAP_KEY)) snaps = r[SNAP_KEY] && typeof r[SNAP_KEY] === 'object' ? r[SNAP_KEY] : {};
      if (has(DATA_KEY)) {
        const data = r[DATA_KEY] || {};
        const authors = data.authors || {};

        // 账号身份：self 存的是 handle 字符串，真实的昵称/头像/粉丝数在 authors[handle] 里
        account = C.buildAccount({ self: data.self, authors: authors }, earnings.verifiedFollowers);
        account = hydrateAccount(account, r[PROFILE_KEY]);
        // 热点少看投影切到当前账号分账（旧全局首次认领迁移，不丢）
        if (studioLib && account.handle) studioLib = C.normalizeLibrary(studioLib, account.handle);
        // 精确源（概览 meta）覆盖缺失或 DOM 近似数；近似数只作最后兜底显示。
        if ((!(Number(account.followers) > 0) || (r[PROFILE_KEY] && r[PROFILE_KEY].followersApprox)) && Number(earnings && earnings.followers) > 0 && (!earnMeta.handle || String(earnMeta.handle).toLowerCase() === String(account.handle || '').toLowerCase())) account.followers = Number(earnings.followers);
        if (!(Number(account.followers) > 0) && account.handle) {
          const trendN = followersFromTrendMeta();
          if (trendN > 0) {
            account.followers = trendN;
            recordDiag('info', 'followers.snapshot', { handle: account.handle, n: trendN, path: location.pathname });
          }
        }
        if (!(Number(account.followers) > 0) && account.handle) {
          const srcs = { authors: !!(authors[account.handle.toLowerCase()] && Number(authors[account.handle.toLowerCase()].fc) > 0),
            snapshot: !!(r[PROFILE_KEY] && Number(r[PROFILE_KEY].followers) > 0),
            meta: Number(earnings && earnings.followers) > 0, trend: followersFromTrendMeta() > 0,
            dom: false, domApprox: false, tweets: false, overview: false,
            domCandidates: 0 };
          try { srcs.domCandidates = document.querySelectorAll('a[href*="/followers"]').length; } catch (e) {}
          // 环 4 DOM：每次渲染都试（只在缺失时，querySelectorAll 成本可忽略），
          // 旧版 60 秒节流 + 只认精确数 + 首页无此链接，等于在首页永远补不到；
          // 现在多候选 + 缩写兜底，在本人主页/悬浮卡出现链接时立即抓到并持久化。
          const domHit = scrapeFollowersDom(account.handle);
          if (domHit) {
            account.followers = domHit.n; srcs.dom = true; srcs.domApprox = domHit.approx;
            persistProfileFollowers(domHit.n, domHit.approx);
            recordDiag('info', 'followers.dom', { handle: account.handle, n: domHit.n, approx: domHit.approx, path: location.pathname });
          }
          if (!(Number(account.followers) > 0) && Date.now() - followersBackfillAt > 60000) {
            followersBackfillAt = Date.now();
            // 环 5 本人推文接口：重放 UserTweets，用户对象带 relationship_counts/
            // legacy.followers_count——不依赖概览响应是否带该字段（实机概览常只有
            // 蓝V粉丝数、没有总粉丝数，这正是前几轮只靠概览补取始终无效的原因）。
            try {
              const BX = G.XAM && G.XAM.benchmarks;
              if (BX && typeof BX.fetchTweets === 'function') {
                srcs.tweets = true;
                const wantHandle = account.handle;
                BX.fetchTweets(wantHandle, (res) => {
                  const n = res && res.profile && Number(res.profile.followers);
                  recordDiag(n > 0 ? 'info' : 'warn', 'followers.tweets', { handle: wantHandle, ok: !!(res && res.ok), n: n > 0 ? n : 0, error: (res && (res.error || res.status)) || null });
                  if (n > 0 && account && String(account.handle || '').toLowerCase() === String(wantHandle).toLowerCase()) {
                    account.followers = n;
                    persistProfileFollowers(n, false);
                    paintFollowers();
                  }
                });
              }
            } catch (e) {}
            // 环 6 概览重放：relationship_counts 落 meta/快照后自动重读（保留原链）
            try {
              const ES = window.XAM && window.XAM.earningsSync;
              if (ES && typeof ES.now === 'function') { ES.now(true); srcs.overview = true; }
            } catch (e) {}
            recordDiag('warn', 'followers.missing', { handle: account.handle, sources: srcs, verified: Number(account.verifiedFollowers) || 0, path: location.pathname });
            scheduleFollowersDomRetry(account.handle, 0);
          }
        }
        $('xwbName').textContent = account.name;
        $('xwbName').title = account.handle ? account.name + ' (@' + account.handle + ')' : account.name; // 商店版 view.js render whoTitle
        // 头部徽章常显，文案按认证状态二选一（Stone 定）：认证账号 / 未认证。
        // 判定：蓝V粉丝数>0、作者表 verified 标记、或收益已开通/审核/暂停
        // （均需 Premium 认证）任一成立即认证；都没有按未认证。
        const vbt = $('xwbVbadgeText');
        if (vbt) {
          const isVerified = !!(account.verified || Number(account.verifiedFollowers) > 0 ||
            (earnings && (earnings.enrolled || ['enrolled', 'pending', 'paused'].indexOf(earnings.status) >= 0)));
          vbt.textContent = t(isVerified ? '认证账号' : '未认证');
        }
        const fol = $('xwbFollowers'), vf = $('xwbVf');
        if (fol) fol.textContent = Number(account.followers) > 0 ? exactCount(account.followers) : '—';
        // 一行诊断汇总每环：authors.fc/快照/meta/涨粉快照/DOM候选/最终显示
        recordDiag('info', 'followers.summary', { handle: account.handle,
          authorsFc: Number(authors[account.handle.toLowerCase()] && authors[account.handle.toLowerCase()].fc) || 0,
          profile: Number(r[PROFILE_KEY] && r[PROFILE_KEY].followers) || 0,
          meta: Number(earnings && earnings.followers) || 0,
          trend: followersFromTrendMeta() || 0,
          domCandidates: (() => { try { return document.querySelectorAll('a[href*="/followers"]').length; } catch (e) { return -1; } })(),
          shown: fol ? fol.textContent : null, verified: Number(account.verifiedFollowers) || 0 });
        if (vf) vf.textContent = account.verifiedFollowers ? exactCount(account.verifiedFollowers) : '—';
        paintAcctTips();
        const ava = $('xwbAva');
        if (account.avatar) {
          ava.style.backgroundImage = 'url(' + account.avatar + ')';
          ava.textContent = ''; // 清掉初始 @ 占位符，否则白色字符会压在头像图片上
        } else {
          ava.style.backgroundImage = '';
          ava.textContent = C.firstGrapheme(account.name || '@').toUpperCase();
        }
        paintFabIdentity();
        paintProBadge();

        // 复用已注入的收益计算核心，算出本期窗口/预估/行业占比（只读本地缓存，零请求）
        cycle = computeCycle(has(EARN_META) ? r[EARN_META] : earnMeta, data);
        paintFabIdentity();

        // 我的推文：authors[handle].post 只是推文 ID 数组，不能当帖子对象用（曲线排行/洞察恒空的根因）。
        // 改用数据分析「内容」同步库 + 本人归档合并，按 id 去重。
        myPosts = mergedMyPosts();

        // 若没有手动对标，从 authors 自动给候选（不落盘，只展示）
        if (!benchmarks.length) {
          const cands = C.candidatesFromAuthors(authors, account.handle, 8);
          benchmarks = cands.map((c) => ({ handle: c.handle, name: c.name, group: '候选', posts: 0, top: [], peakViews: 0 }));
        }
      }
      // 把新 state 的归档/风格卡信息派生到展示数组，供详情与分身使用
      if (BC && benchState && (has(BM_STATE_KEY) || !benchmarks.length)) {
        benchmarks = benchState.list.map((b) => Object.assign({}, b, {
          group: (b.track && trackLabel(b.track)) || '自定义',
          posts: (b.posts || []).length,
          rawPosts: b.posts || [],
          stats: BC.buildBenchmarkStats(b, Date.now()),
          peakViews: b.maxViews7d || 0,
          top: (BC.getBenchmarkTopPosts(b, { now: Date.now(), rangeDays: 7, limit: 5, lang: lang() }) || {}).top || [],
        }));
      }
      lastSyncAt = (has(DATA_KEY) && r[DATA_KEY] && r[DATA_KEY].savedAt) || (earnings && earnings.updatedAt) || lastSyncAt;
      if (cb) cb();
    });
  }


  /* 面板内设置（对齐原版：通用设置/小精灵设置、显示方式、语言、统计时区、
   * 推文流速徽章、清空数据/取消/保存）。草稿模式：改动先进 wbDraft，保存才落盘。 */
  function tzOffsetLabel(zone) {
    const TZ = G.XAM && G.XAM.Timezone;
    let off = null;
    try { off = TZ ? TZ.utcOffsetMinutes(Date.now(), zone) : null; } catch (e) {}
    if (off == null || !isFinite(off)) return '';
    const sign = off < 0 ? '-' : '+';
    const h = Math.floor(Math.abs(off) / 60), m = Math.abs(off) % 60;
    return 'UTC' + sign + h + (m ? ':' + String(m).padStart(2, '0') : '');
  }
  /* 统计时区选择器（商店版 view.js renderTimezonePicker/FLAG_SVGS 移植）：
   * 触发器显示解析后城市 + 「默认」标签（auto 时）+ UTC 偏移；弹层内搜索 + 旗帜列表。
   * 默认值 timezone='auto'（商店版 core/store.js DEFAULT_SETTINGS），中文浏览器解析
   * Asia/Shanghai，故触发器显示「北京 / 上海 默认 UTC+8」。 */
  const FLAG_SVGS = {
    CN: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#DE2910"/><polygon points="6,4.2 6.8,6.6 9.3,6.6 7.3,8.1 8.1,10.5 6,9 3.9,10.5 4.7,8.1 2.7,6.6 5.2,6.6" fill="#FFDE00"/><circle cx="10.8" cy="4.2" r=".95" fill="#FFDE00"/><circle cx="12.2" cy="6.2" r=".95" fill="#FFDE00"/><circle cx="12.2" cy="8.7" r=".95" fill="#FFDE00"/><circle cx="10.8" cy="10.7" r=".95" fill="#FFDE00"/></svg>',
    US: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#B22234"/><path d="M0 3h24v2H0zm0 4h24v2H0zm0 4h24v2H0zm0 4h24v2H0zm0 4h24v2H0z" fill="#fff"/><rect width="12" height="13" fill="#3C3B6E"/><circle cx="3" cy="3" r=".9" fill="#fff"/><circle cx="6.2" cy="3" r=".9" fill="#fff"/><circle cx="9.4" cy="3" r=".9" fill="#fff"/><circle cx="4.6" cy="5.5" r=".9" fill="#fff"/><circle cx="7.8" cy="5.5" r=".9" fill="#fff"/><circle cx="3" cy="8" r=".9" fill="#fff"/><circle cx="6.2" cy="8" r=".9" fill="#fff"/><circle cx="9.4" cy="8" r=".9" fill="#fff"/><circle cx="4.6" cy="10.5" r=".9" fill="#fff"/><circle cx="7.8" cy="10.5" r=".9" fill="#fff"/></svg>',
    GB: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#012169"/><path d="M0 0L24 24M24 0L0 24" stroke="#fff" stroke-width="4.2"/><path d="M0 0L24 24M24 0L0 24" stroke="#C8102E" stroke-width="2"/><path d="M12 0v24M0 12h24" stroke="#fff" stroke-width="6.5"/><path d="M12 0v24M0 12h24" stroke="#C8102E" stroke-width="3.8"/></svg>',
    EU: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#003399"/><circle cx="12" cy="5" r="1.1" fill="#FFCC00"/><circle cx="15.5" cy="5.9" r="1.1" fill="#FFCC00"/><circle cx="18.1" cy="8.5" r="1.1" fill="#FFCC00"/><circle cx="19" cy="12" r="1.1" fill="#FFCC00"/><circle cx="18.1" cy="15.5" r="1.1" fill="#FFCC00"/><circle cx="15.5" cy="18.1" r="1.1" fill="#FFCC00"/><circle cx="12" cy="19" r="1.1" fill="#FFCC00"/><circle cx="8.5" cy="18.1" r="1.1" fill="#FFCC00"/><circle cx="5.9" cy="15.5" r="1.1" fill="#FFCC00"/><circle cx="5" cy="12" r="1.1" fill="#FFCC00"/><circle cx="5.9" cy="8.5" r="1.1" fill="#FFCC00"/><circle cx="8.5" cy="5.9" r="1.1" fill="#FFCC00"/></svg>',
    JP: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#fff"/><circle cx="12" cy="12" r="6" fill="#BC002D"/></svg>',
    KR: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#fff"/><path d="M12 7.2a4.8 4.8 0 0 1 0 9.6 2.4 2.4 0 0 1 0-4.8 2.4 2.4 0 0 0 0-4.8z" fill="#CD2E3A"/><path d="M12 16.8a4.8 4.8 0 0 1 0-9.6 2.4 2.4 0 0 0 0 4.8 2.4 2.4 0 0 1 0 4.8z" fill="#0047A0"/><path d="M4.2 7.2l2.4-2.4M5.4 8.4l2.4-2.4M17.4 4.8l2.4 2.4M16.2 6l2.4 2.4M4.2 16.8l2.4 2.4M5.4 15.6l2.4 2.4M17.4 19.2l2.4-2.4M16.2 18l2.4-2.4" stroke="#111" stroke-width="1.2" stroke-linecap="round"/></svg>',
    SG: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="12" fill="#EF3340"/><rect y="12" width="24" height="12" fill="#fff"/><circle cx="7.8" cy="6.2" r="3.4" fill="#fff"/><circle cx="9.2" cy="6.2" r="2.8" fill="#EF3340"/><circle cx="9.6" cy="4.3" r=".7" fill="#fff"/><circle cx="11.4" cy="5.5" r=".7" fill="#fff"/><circle cx="10.8" cy="7.6" r=".7" fill="#fff"/><circle cx="8.6" cy="7.6" r=".7" fill="#fff"/><circle cx="8.1" cy="5.5" r=".7" fill="#fff"/></svg>',
    HK: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#DE2910"/><g fill="#fff" transform="translate(12 12)"><ellipse cx="0" cy="-4.6" rx="1.6" ry="3.3"/><ellipse cx="0" cy="-4.6" rx="1.6" ry="3.3" transform="rotate(72)"/><ellipse cx="0" cy="-4.6" rx="1.6" ry="3.3" transform="rotate(144)"/><ellipse cx="0" cy="-4.6" rx="1.6" ry="3.3" transform="rotate(216)"/><ellipse cx="0" cy="-4.6" rx="1.6" ry="3.3" transform="rotate(288)"/></g></svg>',
    TW: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#FE0000"/><rect width="12.5" height="12.5" fill="#000095"/><circle cx="6.4" cy="6.4" r="3.3" fill="#fff"/><circle cx="6.4" cy="6.4" r="2.1" fill="#000095"/><circle cx="6.4" cy="6.4" r="1.5" fill="#fff"/></svg>',
    AU: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#00008B"/><rect width="11.5" height="11" fill="#012169"/><path d="M0 0l11.5 11M11.5 0L0 11" stroke="#fff" stroke-width="2.2"/><path d="M5.75 0v11M0 5.5h11.5" stroke="#fff" stroke-width="3.2"/><path d="M5.75 0v11M0 5.5h11.5" stroke="#E4002B" stroke-width="1.8"/><circle cx="6" cy="17.5" r="1.9" fill="#fff"/><circle cx="17.5" cy="6.5" r="1.2" fill="#fff"/><circle cx="20" cy="11.5" r="1.2" fill="#fff"/><circle cx="17" cy="14" r="1.2" fill="#fff"/><circle cx="18" cy="19" r="1.3" fill="#fff"/></svg>',
    AE: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" width="17.5" height="8" fill="#00732F"/><rect x="6.5" y="8" width="17.5" height="8" fill="#fff"/><rect x="6.5" y="16" width="17.5" height="8" fill="#111"/><rect width="7" height="24" fill="#FF0000"/></svg>',
    IN: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="8" fill="#FF9933"/><rect y="8" width="24" height="8" fill="#fff"/><rect y="16" width="24" height="8" fill="#138808"/><circle cx="12" cy="12" r="2.7" fill="none" stroke="#000080" stroke-width="1.3"/><circle cx="12" cy="12" r=".9" fill="#000080"/></svg>',
    CA: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="6" height="24" fill="#FF0000"/><rect x="6" width="12" height="24" fill="#fff"/><rect x="18" width="6" height="24" fill="#FF0000"/><path d="M12 6.5l1.3 2.8 2.4-.7-.7 2.2 2 .9-1.5 1.3.4 1.6-3.1-.5V17h-1.6v-2.9l-3.1.5.4-1.6L7 11.7l2-.9-.7-2.2 2.4.7z" fill="#FF0000"/></svg>',
    BR: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#009B3A"/><polygon points="12,3.5 21,12 12,20.5 3,12" fill="#FEDF00"/><circle cx="12" cy="12" r="4.3" fill="#002776"/><path d="M8.1 11.2c2.4-.9 5.5-.3 7.8 1.5" fill="none" stroke="#fff" stroke-width="1.1"/></svg>',
    UTC: '<svg class="xwb-tz-flag" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" fill="#1d9bf0"/><circle cx="12" cy="12" r="7.2" fill="none" stroke="#fff" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="3.4" ry="7.2" fill="none" stroke="#fff" stroke-width="1.3"/><path d="M4.8 12h14.4M6.5 8.5h11M6.5 15.5h11" fill="none" stroke="#fff" stroke-width="1.2"/></svg>',
  };

  function flagIconHtml(flagCode) {
    const svg = FLAG_SVGS[flagCode] || FLAG_SVGS.UTC;
    return `<span class="xwb-tz-flag-wrap" aria-hidden="true">${svg}</span>`;
  }

  function tzMeta(zone) {
    const row = (C.TZ_ALIASES || []).find((x) => x[0] === zone);
    return { id: zone, flag: row ? row[3] : 'UTC', city: row ? t(row[1]) : zone, region: row ? t(row[4]) : '', offset: tzOffsetLabel(zone) };
  }
  function tzListHtml() {
    const d = wbDraft || {};
    const isAuto = !d.timezone || d.timezone === 'auto';
    const autoId = resolveZone();
    const q = tzQuery.trim().toLowerCase();
    const row = (val, meta, selected, rowAuto) => {
      const hay = (meta.city + ' ' + meta.region + ' ' + meta.id + ' ' + meta.offset + (rowAuto ? ' default auto 默认 跟随浏览器' : '')).toLowerCase();
      if (q && !q.split(/\s+/).every((tok) => hay.indexOf(tok) >= 0)) return '';
      const tag = rowAuto ? '<span class="xwb-tz-tag">' + esc(L3('默认', 'Auto', '自動')) + '</span>' /* 商店版 view.js:3143 */
        : (meta.region ? '<span class="xwb-tz-reg">' + esc(meta.region) + '</span>' : '');
      return '<button type="button" class="xwb-tz-opt' + (selected ? ' on' : '') + '" role="option" aria-selected="' + selected +
        '" data-act="tz-pick" data-v="' + esc(val) + '">' + flagIconHtml(meta.flag) +
        '<span class="xwb-tz-opt-main"><span class="xwb-tz-opt-city">' + esc(meta.city) + '</span>' + tag + '</span>' +
        '<span class="xwb-tz-offset">' + esc(meta.offset) + '</span></button>';
    };
    const presets = C.matchTimezones('');
    if (!isAuto && !presets.some((x) => x[0] === d.timezone)) presets.unshift([d.timezone, d.timezone, '', 'UTC', '']);
    const html = row('auto', tzMeta(autoId), isAuto, true) +
      presets.map((x) => row(x[0], tzMeta(x[0]), !isAuto && d.timezone === x[0], false)).join('');
    return html || '<div class="xwb-tz-empty">' + esc(t('未找到匹配时区')) + '</div>';
  }
  function tzPickerHtml() {
    const d = wbDraft || {};
    const isAuto = !d.timezone || d.timezone === 'auto';
    const meta = tzMeta(isAuto ? resolveZone() : d.timezone);
    const sub = isAuto ? '<span class="xwb-tz-tag">' + esc(L3('默认', 'Auto', '自動')) + '</span>' /* 商店版 view.js:3160 */
      : (meta.region ? '<span class="xwb-tz-reg">' + esc(meta.region) + '</span>' : '');
    return '<div class="xwb-tz-picker">' +
      '<button type="button" class="xwb-tz-trigger' + (tzPopOpen ? ' open' : '') + '" data-act="tz-toggle" aria-haspopup="listbox" aria-expanded="' + tzPopOpen + '">' +
      '<span class="xwb-tz-trig-flag">' + flagIconHtml(meta.flag) + '</span>' +
      '<span class="xwb-tz-trig-main"><span class="xwb-tz-opt-city">' + esc(meta.city) + '</span><span class="xwb-tz-trig-sub">' + sub + '</span></span>' +
      '<span class="xwb-tz-offset">' + esc(meta.offset) + '</span>' +
      '<svg class="xwb-tz-chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      (tzPopOpen ? '<div class="xwb-tz-pop" role="listbox" aria-label="' + esc(t('选择时区')) + '">' +
        '<div class="xwb-tz-search-wrap"><svg class="xwb-tz-search-ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>' +
        '<input type="text" id="xwbTzQuery" class="xwb-tz-search-inp" placeholder="' + esc(t('搜索城市、地区或 UTC+8…')) + '" aria-label="' + esc(t('搜索城市、地区或 UTC+8…')) + '" autocomplete="off" spellcheck="false" value="' + esc(tzQuery) + '"></div>' +
        '<div class="xwb-tz-list" id="xwbTzList">' + tzListHtml() + '</div></div>' : '') +
      '</div>';
  }
  /* 面板显示方式卡面（商店版 view.js MODE_SVGS 原样移植，类名加 xwb- 前缀） */
  const MODE_SVGS = {
    sidebar: `<svg class="xwb-mode-svg" viewBox="0 0 132 76" aria-hidden="true">
      <rect class="xwb-ms-bg" x="1" y="1" width="130" height="74" rx="7"/>
      <rect class="xwb-ms-g" x="7" y="9" width="14" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="17" width="16" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="25" width="12" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="33" width="15" height="4" rx="2"/>
      <line class="xwb-ms-ln" x1="28" y1="2" x2="28" y2="74"/>
      <rect class="xwb-ms-g" x="33" y="9" width="24" height="4" rx="2"/>
      <rect class="xwb-ms-card" x="33" y="17" width="49" height="23" rx="4"/>
      <circle class="xwb-ms-g" cx="40" cy="24" r="3"/>
      <rect class="xwb-ms-g" x="46" y="22" width="28" height="3" rx="1.5"/>
      <rect class="xwb-ms-g" x="46" y="28" width="20" height="3" rx="1.5"/>
      <rect class="xwb-ms-card" x="33" y="44" width="49" height="23" rx="4"/>
      <circle class="xwb-ms-g" cx="40" cy="51" r="3"/>
      <rect class="xwb-ms-g" x="46" y="49" width="26" height="3" rx="1.5"/>
      <rect class="xwb-ms-g" x="46" y="55" width="18" height="3" rx="1.5"/>
      <line class="xwb-ms-ln" x1="87" y1="2" x2="87" y2="74"/>
      <rect class="xwb-ms-g" x="92" y="8" width="33" height="6" rx="3"/>
      <rect class="xwb-ms-hl" x="92" y="18" width="33" height="33" rx="4.5"/>
      <circle class="xwb-ms-hl-dot" cx="97" cy="23.5" r="2"/>
      <rect class="xwb-ms-hl-bar" x="102" y="22" width="14" height="3" rx="1.5"/>
      <rect class="xwb-ms-hl-bar" x="96" y="30" width="7" height="14" rx="1.5"/>
      <rect class="xwb-ms-hl-bar" x="105" y="27" width="7" height="17" rx="1.5"/>
      <rect class="xwb-ms-hl-dash" x="114" y="31" width="7" height="13" rx="1.5"/>
      <rect class="xwb-ms-card" x="92" y="55" width="33" height="13" rx="4"/>
    </svg>`,
    float: `<svg class="xwb-mode-svg" viewBox="0 0 132 76" aria-hidden="true">
      <rect class="xwb-ms-bg" x="1" y="1" width="130" height="74" rx="7"/>
      <rect class="xwb-ms-g" x="7" y="9" width="14" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="17" width="16" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="25" width="12" height="4" rx="2"/>
      <rect class="xwb-ms-g" x="7" y="33" width="15" height="4" rx="2"/>
      <line class="xwb-ms-ln" x1="28" y1="2" x2="28" y2="74"/>
      <rect class="xwb-ms-g" x="33" y="9" width="24" height="4" rx="2"/>
      <rect class="xwb-ms-card" x="33" y="17" width="49" height="23" rx="4"/>
      <circle class="xwb-ms-g" cx="40" cy="24" r="3"/>
      <rect class="xwb-ms-g" x="46" y="22" width="28" height="3" rx="1.5"/>
      <rect class="xwb-ms-g" x="46" y="28" width="20" height="3" rx="1.5"/>
      <rect class="xwb-ms-card" x="33" y="44" width="49" height="23" rx="4"/>
      <circle class="xwb-ms-g" cx="40" cy="51" r="3"/>
      <rect class="xwb-ms-g" x="46" y="49" width="26" height="3" rx="1.5"/>
      <rect class="xwb-ms-g" x="46" y="55" width="18" height="3" rx="1.5"/>
      <line class="xwb-ms-ln" x1="87" y1="2" x2="87" y2="74"/>
      <rect class="xwb-ms-g" x="92" y="8" width="33" height="6" rx="3"/>
      <rect class="xwb-ms-card" x="92" y="18" width="33" height="20" rx="4"/>
      <rect class="xwb-ms-card" x="92" y="42" width="33" height="25" rx="4"/>
      <rect class="xwb-ms-shadow" x="85" y="29" width="40" height="40" rx="5.5"/>
      <rect class="xwb-ms-hl-float" x="83" y="27" width="40" height="40" rx="5.5"/>
      <circle class="xwb-ms-hl-dot" cx="89" cy="33" r="2.2"/>
      <rect class="xwb-ms-hl-bar" x="94" y="31.5" width="16" height="3" rx="1.5"/>
      <rect class="xwb-ms-hl-bar" x="88" y="41" width="8" height="16" rx="1.5"/>
      <rect class="xwb-ms-hl-bar" x="99" y="38" width="8" height="19" rx="1.5"/>
      <rect class="xwb-ms-hl-dash" x="110" y="43" width="8" height="14" rx="1.5"/>
    </svg>`,
  };
  function openPanelSettings() {
    wbDraft = {
      wbDisplayMode: isDockMode() ? 'dock' : 'float',
      lang: ['auto', 'zh', 'en', 'ja'].indexOf(settings.lang) >= 0 ? settings.lang : 'auto', // 商店版 view.js:3331/3394 auto/zh/en；咱们多 ja（options 同口径），草稿须保留 ja 否则保存面板设置把 ja 覆盖成 auto
      timezone: typeof settings.timezone === 'string' && settings.timezone ? settings.timezone : 'auto',
      showHeat: settings.showHeat !== false,
      feedViewsCount: settings.feedViewsCount !== false && settings.showViews !== false,
      earnAutoSync: settings.earnAutoSync !== false,
      earnSyncIntervalMin: [3, 5, 10, 15, 30].indexOf(Number(settings.earnSyncIntervalMin)) >= 0 ? Number(settings.earnSyncIntervalMin) : 3,
      hotAutoSync: settings.hotAutoSync !== false,
      hotSyncIntervalMin: [5, 10, 15, 30].indexOf(Number(settings.hotSyncIntervalMin)) >= 0 ? Number(settings.hotSyncIntervalMin) : 15,
      aiSpriteFront: settings.aiSpriteFront !== false,
      aiSpriteQuotes: settings.aiSpriteQuotes !== false,
      aiSpritePeekFreq: settings.aiSpritePeekFreq === 'low' ? 'low' : 'normal',
      aiSpritePeekCooldownMin: Math.min(1440, Math.max(5, Math.round(Number(settings.aiSpritePeekCooldownMin)) || 45)),
      aiSpritePeekDailyMax: Math.min(50, Math.max(1, Math.round(Number(settings.aiSpritePeekDailyMax)) || 5)),
      aiSpriteReplyStyle: String(settings.aiSpriteReplyStyle || ''),
      aiSpriteTweetEntry: settings.aiSpriteTweetEntry !== false,
      replyReviewAuto: settings.replyReviewAuto !== false,
      replyReviewWindowHours: [12, 24, 48, 72, 168].indexOf(Number(settings.replyReviewWindowHours)) >= 0 ? Number(settings.replyReviewWindowHours) : 12, // 商店版 core/reply-guard.js:16 DEFAULT_WINDOW_HOURS=12（旧回退 24 与 settings 迁移口径不一致）
      replyReviewBatchLimit: [3, 5, 8, 10].indexOf(Number(settings.replyReviewBatchLimit)) >= 0 ? Number(settings.replyReviewBatchLimit) : 10, // 商店版 core/reply-guard.js:17 DEFAULT_BATCH_LIMIT=10（旧回退 5）
      replyReviewFreq: settings.replyReviewFreq === 'high' || settings.replyReviewFreq === 'low' ? settings.replyReviewFreq : 'normal',
      replyReviewVoiceHandle: String(settings.replyReviewVoiceHandle || '').replace(/^@+/, '').toLowerCase(),
      aiEngineMode: brain() ? brain().resolveEngine(settings) : 'custom', // 三引擎可选（遗漏#1）
      persona: '', personaLoaded: false, personaDirty: false
    };
    wbSetOpen = true; wbSetTab = 'general'; wbClearArm = false; tzPopOpen = false; tzQuery = '';
    try { chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => {
      const st = (r && r.xam_ai_sprite_state_v1) || {};
      if (wbDraft) { if (!wbDraft.personaDirty) wbDraft.persona = String(st.persona || ''); wbDraft.personaLoaded = true; wbDraft.mutedUntil = Number(st.mutedUntil) || 0; if (wbSetOpen && wbSetTab === 'sprite') render(); }
    }); } catch (e) {}
    render();
  }
  function closePanelSettings() { wbSetOpen = false; wbDraft = null; wbClearArm = false; tzPopOpen = false; tzQuery = ''; diagExportNote = ''; diagExportFailed = false; render(); } // 商店版 main.js:7792/7876 关设置清 exportNote
  function savePanelSettings() {
    if (!wbDraft) return;
    if (!wbDraft.personaLoaded && !wbDraft.personaDirty) { showFlash(t('保存失败，请重试')); return; }
    const patch = Object.assign({}, wbDraft, { wbModeV: 2, tzV: 2 }); // 显式选择后不再被默认值迁移覆盖
    const persona = String(patch.persona || '').slice(0, 2500); /* 商店版 copilot.js:19 MAX_PERSONA_LEN */ delete patch.persona; delete patch.mutedUntil; delete patch.personaLoaded; delete patch.personaDirty;
    const langChanged = patch.lang !== settings.lang;
    const fail = (err) => { showFlash(t('保存失败，请重试') + (err ? ': ' + err : '')); render(); };
    const done = (now, err) => {
      if (err) { fail(err); return; } // 失败不报已保存、不关面板，草稿保留可重试
      settings = Object.assign({}, settings, patch);
      wbSetOpen = false; wbDraft = null; wbClearArm = false;
      applyDisplayMode();
      if (langChanged) {
        // 语言切换后整壳重绘（静态文案都在 shell 里）
        try { if (G.XAM.I18n && G.XAM.I18n.applySetting) G.XAM.I18n.applySetting(settings); } catch (e) {}
        root.innerHTML = shell(); lastBodyHtml = ''; bind(); applyDisplayMode(); applyCollapse();
      }
      loadData(() => { render(); showFlash(t('设置已保存')); });
    };
    const savePatch = () => {
      if (G.XAM.settings && G.XAM.settings.saveSettings) G.XAM.settings.saveSettings(patch, done);
      else { settings = Object.assign({}, settings, patch); saveSettings(); done(); }
    };
    try { chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => {
      const getErr = chrome.runtime && chrome.runtime.lastError;
      if (getErr) { fail(String(getErr.message || getErr)); return; } // 读失败禁止整包写回精灵状态
      const st = Object.assign({}, (r && r.xam_ai_sprite_state_v1) || {}, { persona });
      chrome.storage.local.set({ xam_ai_sprite_state_v1: st }, () => {
        const setErr = chrome.runtime && chrome.runtime.lastError;
        if (setErr) { fail(String(setErr.message || setErr)); return; }
        savePatch();
      });
    }); } catch (e) { fail(String((e && e.message) || e)); }
  }
  function clearPanelData() {
    if (!wbClearArm) { wbClearArm = true; render(); return; }
    wbClearArm = false;
    // 清空范围对齐原版（缺陷#46）：原版 clearAll = chrome.storage.local.clear()
    // 全清（含设置/许可/对标/巡查账本），不再只清工作台缓存。二次确认已在
    // 按钮文案与设置说明里明示。清完只回写对标空状态防预设立刻回来。
    try { localStorage.removeItem(POS_KEY); localStorage.removeItem(UI_PREF_KEY); } catch (e) {}
    radarItems = []; myPosts = []; postArchive = null; snaps = {}; myFormula = null;
    benchState = null; benchmarks = [];
    const finish = (err) => {
      if (err) { loadData(() => { render(); showFlash(t('清空失败，请重试') + ': ' + err); }); return; }
      try { chrome.storage.local.set({ [BM_STATE_KEY]: { list: [], candidates: [], dismissed: [], presetImported: true, updatedAt: Date.now() } }, () => {
        const setErr = chrome.runtime && chrome.runtime.lastError;
        loadData(() => { render(); showFlash(setErr ? t('清空失败，请重试') + ': ' + String(setErr.message || setErr) : t('数据已清空')); });
      }); } catch (e) { loadData(() => { render(); showFlash(t('清空失败，请重试')); }); }
    };
    try { chrome.storage.local.clear(() => {
      const err = chrome.runtime && chrome.runtime.lastError;
      finish(err ? String(err.message || err) : null);
    }); } catch (e) { finish(String((e && e.message) || e)); }
  }
  function setToggle(key, label, desc) {
    const on = !!wbDraft[key];
    return '<div class="xwb-set-row"><div class="xwb-set-rowmeta"><b>' + esc(t(label)) + '</b>' +
      (desc ? '<span>' + esc(t(desc)) + '</span>' : '') + '</div>' +
      '<button type="button" class="xwb-switch' + (on ? ' on' : '') + '" data-act="set-toggle" data-v="' + key +
      '" role="switch" aria-checked="' + on + '" aria-label="' + esc(t(label)) + '"><i></i></button></div>';
  }

  /* 会员页（对齐原版版式，定价用我们自己的月¥18/季¥45/年¥128；
   * 权益只写真实 Pro 解锁项，激活接现有注册许可离线验签）。 */
  function isProNow() { const LIC = G.XAM && G.XAM.License; return !!(LIC && LIC.isPro && LIC.isPro()); }
  // 面板头账号下拉（对齐原版 account-pop 规格，内容换成本地真实许可状态：
  // 无云端账号/邮箱，不编造；云端备份位换成本地同步状态行，只读展示）
  function onProBadge() { if (isProNow()) setAcctMenu(!acctMenuOpen); else openMembership(); }
  function setAcctMenu(open) {
    acctMenuOpen = !!open;
    const pop = $('xwbAcctPop'), el = $('xwbPro');
    if (el) el.setAttribute('aria-expanded', String(acctMenuOpen));
    if (!pop) return;
    pop.hidden = !acctMenuOpen;
    if (!acctMenuOpen) { pop.innerHTML = ''; return; }
    const LIC = G.XAM && G.XAM.License;
    const st = (LIC && LIC.state && LIC.state()) || {};
    const planLabel = st.kind === 'lifetime' ? L3('终身版', 'Lifetime', '永久版')
      : st.kind === 'monthly' ? t('月付') : st.kind === 'quarterly' ? t('季付') : st.kind === 'annual' ? t('年付') : 'Pro';
    const endLine = st.kind === 'lifetime' || !st.exp
      ? L3('永不过期', 'Never expires', '期限なし')
      : L3(new Date(st.exp).toLocaleDateString() + ' 到期', 'Ends ' + new Date(st.exp).toLocaleDateString(), new Date(st.exp).toLocaleDateString() + ' まで');
    const syncLine = lastSyncAt ? L3(C.ago(lastSyncAt, Date.now(), lang()) + '已同步', 'Synced ' + C.ago(lastSyncAt, Date.now(), lang()), C.ago(lastSyncAt, Date.now(), lang()) === 'たった今' ? 'たった今同期' : C.ago(lastSyncAt, Date.now(), lang()) + 'に同期') : t('本地数据'); // ago 已含 ago/前，后缀按语序拼，防 en/ja 双重后缀
    pop.innerHTML =
      '<span class="xwb-acct-info"><span class="xwb-acct-row"><b>' + ic('crown') + L3('Pro 会员', 'Pro member', 'Pro 会員') + '</b><small>' + esc(planLabel) + '</small></span>' +
      '<span class="xwb-acct-end">' + esc(endLine) + '</span></span>' +
      '<button type="button" role="menuitem" data-acct="member">' + ic('crown') + L3('会员中心', 'Membership', '会員センター') + '<i aria-hidden="true">›</i></button>' +
      '<button type="button" role="menuitem" data-acct="sync">' + ic('refresh') + L3('立即同步', 'Sync now', '今すぐ同期') + '<small>' + esc(syncLine) + '</small></button>' +
      '<button type="button" role="menuitem" class="xwb-acct-exit" data-acct="exit">' + ic('back') + esc(t('清除注册许可')) + '</button>';
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', L3('我的账号', 'My account', 'マイアカウント'));
    pop.querySelectorAll('[data-acct]').forEach((b) => b.addEventListener('click', () => {
      const a = b.getAttribute('data-acct');
      setAcctMenu(false);
      if (a === 'member') openMembership();
      else if (a === 'sync') { const r = $('xwbRefresh'); if (r) r.click(); }
      else if (a === 'exit') clearLicense();
    }));
    pop.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const btns = Array.from(pop.querySelectorAll('button'));
      const i = btns.indexOf(document.activeElement);
      const j = (i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length;
      if (btns[j]) btns[j].focus({ preventScroll: true });
    });
  }
  function openMembership() {
    if (acctMenuOpen) setAcctMenu(false);
    wbMemberOpen = true; wbSetOpen = false; wbLicMsg = '';
    loadProClientState(); proRefreshStatus(); proLoadPacks(false);
    const LIC = G.XAM && G.XAM.License;
    if (LIC && LIC.ready) LIC.ready().then(() => { paintProBadge(); if (wbMemberOpen) render(); });
    render();
  }
  // 头部 Pro 钮：未开通显示「开通Pro」，已激活只显示 Pro（与认证状态无关，始终可见）
  function paintProBadge() {
    const el = $('xwbPro'), txt = $('xwbProText');
    if (!el || !txt) return;
    const LIC = G.XAM && G.XAM.License;
    const isPro = !!(LIC && LIC.isPro && LIC.isPro());
    txt.textContent = isPro ? 'Pro' : t('开通Pro');
    el.setAttribute('aria-label', isPro ? L3('Pro 已开通 · 我的账号', 'Pro active · My account', 'Pro 有効 · マイアカウント') : t('开通Pro'));
    if (isPro) { el.setAttribute('aria-haspopup', 'menu'); el.setAttribute('aria-expanded', String(acctMenuOpen)); }
    else { el.removeAttribute('aria-haspopup'); el.removeAttribute('aria-expanded'); if (acctMenuOpen) setAcctMenu(false); }
    el.hidden = false;
  }
  function licStatusText() {
    const LIC = G.XAM && G.XAM.License;
    if (!LIC) return t('当前为免费版');
    const st = LIC.state();
    if (st.status === 'pro' && st.kind === 'lifetime') return t('✅ Pro 已激活：终身版，永不过期');
    if (st.status === 'pro') {
      const days = Math.max(0, Math.ceil((st.exp - Date.now()) / 86400000));
      return t('✅ Pro 已激活：到期日 ') + new Date(st.exp).toLocaleDateString() + t('（还剩 ') + days + t(' 天）');
    }
    if (st.status === 'expired') return t('⏰ 注册许可已过期，已降级为免费版；输入新激活码即可恢复 Pro');
    if (st.status === 'invalid') return t('❌ 激活码无效，请核对是否复制完整');
    return t('当前为免费版');
  }
  function activateLicense() {
    const LIC = G.XAM && G.XAM.License;
    const input = $('xwbLicKey');
    const key = input ? input.value.trim() : '';
    if (!LIC) { wbLicMsg = t('激活模块未就绪，请刷新页面重试'); render(); return; }
    if (!key) { wbLicMsg = t('请先粘贴激活码'); render(); return; }
    wbLicMsg = t('正在本地验签…'); render();
    LIC.save(key).then((r) => {
      wbLicMsg = r && r.ok ? t('✅ 激活成功，Pro 已解锁')
        : (r && r.reason === 'expired' ? t('⏰ 这枚激活码已过期，请使用新的激活码') : t('❌ 激活码无效，请核对是否复制完整'));
      paintProBadge(); render();
    }).catch(() => { wbLicMsg = t('❌ 激活码无效，请核对是否复制完整'); render(); });
  }
  function clearLicense() {
    const LIC = G.XAM && G.XAM.License;
    if (!LIC) return;
    LIC.clear().then(() => { wbLicMsg = t('已清除注册许可，回到免费版'); paintProBadge(); render(); });
  }

  /* ---------- Grok 周额度盒（遗漏#1，照原版 renderGrokQuotaBoxInner） ---------- */
  function grokQuotaBoxHtml() {
    const B = brain();
    const m = B ? B.grokQuotaModel(grokQuota, Date.now()) : { state: 'unknown' };
    if (m.state !== 'unknown' && m.state !== 'stale') {
      const rem = m.remainingPct;
      const resetStr = m.resetAtMs ? new Date(m.resetAtMs).toLocaleString([], { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      // 商店版 view.js:3034-3049 renderGrokQuotaBoxInner：rem 0 is-empty/≤15 is-low/≤30 is-warn
      // 三态条色（styles.js:5023-5024）、剩余百分比 <b>、刷新为 ↻ 圆形图标钮（styles.js:5008-5015）、
      // 用尽提示 is-low 红字（styles.js:5026）；条为 block 5px（styles.js:5016-5022 .set-gq-bar，
      // 此前借 elig-track 的 inline span 在 note 里高度失效、条不可见）
      const stateCls = rem === 0 ? ' is-empty' : (rem <= 15 ? ' is-low' : (rem <= 30 ? ' is-warn' : ''));
      const warn = m.empty
        ? '<div class="xwb-set-note xwb-gq-hint is-low">' + esc(L3('本周额度已用尽，可等待下周重置', 'Weekly quota used up — wait for weekly reset', '今週の枠を使い切りました。来週のリセットをお待ちください')) + '</div>'
        : (m.low ? '<div class="xwb-set-note xwb-gq-hint">' + esc(L3('余量偏低，可随时切换 Pro 云端或自定义 API', 'Running low — switch to Pro Cloud or Custom API anytime', '残量少なめ。Pro クラウド / カスタム API へ切替可能')) + '</div>' : '');
      return '<div class="xwb-set-note" data-grok-quota-box>' +
        L3('本周剩余 <b>' + rem + '%</b>', '<b>' + rem + '%</b> left this week', '今週残り <b>' + rem + '%</b>') +
        ' · ' + esc(resetStr ? L3(resetStr + ' 重置', 'Resets ' + resetStr, resetStr + ' リセット') : L3('每周自动重置', 'Resets weekly', '毎週リセット')) +
        ' <button type="button" class="xwb-gq-refresh' + (grokQuotaBusy ? ' is-busy' : '') + '" data-act="refresh-grok-quota" title="' + esc(L3('刷新额度', 'Refresh quota', '枠を更新')) + '" aria-label="' + esc(L3('刷新额度', 'Refresh quota', '枠を更新')) + '"' + (grokQuotaBusy ? ' disabled aria-busy="true"' : '') + '>↻</button>' +
        '<span class="xwb-elig-track xwb-gq-bar' + stateCls + '" role="progressbar" aria-label="' + esc(L3('Grok 本周剩余额度', 'Grok weekly quota remaining' /* 商店版 pro/membership/view.js:589 */, 'Grok 今週の残り枠')) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + rem + '"><i style="width:' + rem + '%"></i></span>' + warn + '</div>';
    }
    // 商店版 view.js:3052-3058：busy 空态只显读取中、无按钮；非 busy 才挂 Retry
    if (grokQuotaBusy) return '<div class="xwb-set-note" data-grok-quota-box><span>' +
      esc(L3('正在读取本周额度…', 'Checking weekly quota…', '今週の枠を取得中…')) + '</span></div>';
    return '<div class="xwb-set-note" data-grok-quota-box><span>' +
      esc(L3('暂未读取到本周额度，可正常使用免费额度', 'Weekly quota unavailable — free usage still works', '今週の枠は未取得。無料利用は可能です')) + '</span>' +
      ' <button type="button" class="xwb-patrol-more" data-act="refresh-grok-quota">' + esc(L3('刷新', 'Retry', '再試行')) + '</button></div>';
  }
  function refreshGrokQuotaUi(force) {
    const B = brain();
    if (!B || grokQuotaBusy) return;
    grokQuotaBusy = true;
    if (wbSetOpen) render();
    const done = (q) => { grokQuotaBusy = false; if (q) grokQuota = q; if (wbSetOpen || wbMemberOpen) render(); };
    B.readGrokQuota().then((cached) => {
      if (cached && !grokQuota) grokQuota = cached;
      return B.refreshGrokQuota(!!force, panelHandle());
    }).then(done).catch(() => done(null));
  }
  function proEngineBoxHtml() {
    const isPro = isProNow();
    const quotaTxt = proQuota && proQuota.remaining != null
      ? L3('今日剩余 ' + proQuota.remaining + ' / ' + proQuota.limit + ' 次', proQuota.remaining + ' / ' + proQuota.limit + ' left today', '本日残り ' + proQuota.remaining + ' / ' + proQuota.limit)
      : L3('每日 100 次官方稳定出稿', '100 hosted drafts/day', '1日100回まで');
    return '<div class="xwb-set-note" data-pro-ai-box>' +
      esc(isPro ? L3('Pro 云端已启用 · ', 'Pro Cloud active · ', 'Pro クラウド有効 · ') + quotaTxt
        : L3('需开通会员才能使用 · ', 'Pro membership required · ', 'Pro 会員が必要です · ') + quotaTxt) +
      (isPro ? '' : ' <button type="button" class="xwb-patrol-more" data-act="open-pro">' + esc(L3('立即开通', 'Upgrade now', '今すぐアップグレード')) + '</button>') + '</div>';
  }

  /* ---------- Pro 客户端（遗漏#20）：云同步/托管额度/分身包/分享试用 ----------
   * 全部经 background xam_pro_* 消息；服务端缺失时明确降级文案，不造假成功。 */
  function proMsg(type, extra) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(Object.assign({ type }, extra || {}), (res) => {
          const err = chrome.runtime && chrome.runtime.lastError;
          resolve(err ? { ok: false, code: 'network', error: t('扩展已更新，请刷新页面后重试') } : (res || { ok: false, code: 'network', error: L3('Pro 云端无响应，可先切回免费 X Grok', 'Pro cloud not responding — switch to free X Grok meanwhile', 'Pro クラウド無応答。無料 X Grok へ切替を') }));
        });
      } catch (e) { resolve({ ok: false, code: 'network', error: String((e && e.message) || e) }); }
    });
  }
  function setProSync(event) {
    const B = brain();
    proSyncState = B ? B.syncReducer(proSyncState, event) : proSyncState;
    try { chrome.storage.local.set({ xam_pro_sync_v1: proSyncState }); } catch (e) {}
  }
  function loadProClientState() {
    try {
      chrome.storage.local.get(['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_pro_trial_v1'], (r) => {
        if (r && r.xam_pro_sync_v1) proSyncState = Object.assign({}, proSyncState, r.xam_pro_sync_v1,
          proSyncState.phase === 'syncing' ? { phase: 'idle' } : {});
        if (r && r.xam_pro_quota_v1) proQuota = r.xam_pro_quota_v1;
        if (r && r.xam_pro_trial_v1) proTrial = r.xam_pro_trial_v1;
        if (wbMemberOpen) render();
      });
    } catch (e) {}
  }
  function collectSyncPayload() {
    return new Promise((resolve) => {
      const B = brain();
      const finish = (persona) => resolve(B ? B.buildSyncPayload({
        benchmarks: (benchState && benchState.list) || benchmarks || [],
        persona,
        preferences: { aiEngineMode: settings.aiEngineMode, lang: settings.lang, timezone: settings.timezone },
      }, Date.now()) : {});
      try {
        chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => finish(String(((r && r.xam_ai_sprite_state_v1) || {}).persona || '')));
      } catch (e) { finish(''); }
    });
  }
  let proSyncTimer = null;
  function scheduleProAutoSync() {
    if (!isProNow()) return;
    clearTimeout(proSyncTimer);
    proSyncTimer = setTimeout(() => proSyncPush(true), 4000); // 改动后自动备份（防抖）
  }
  async function proSyncPush(silent) {
    if (proBusy) return;
    proBusy = true; setProSync({ type: 'start' }); if (wbMemberOpen) render();
    const payload = await collectSyncPayload();
    const res = await proMsg('xam_pro_sync_push', { payload });
    proBusy = false;
    if (res.ok) {
      setProSync({ type: 'ok', at: res.updatedAt || new Date().toISOString() });
      if (!silent) wbLicMsg = L3('☁ 已云端备份对标库、风格卡与偏好', '☁ Benchmarks, style cards & preferences backed up', '☁ ベンチマーク・スタイルカード・設定をバックアップ済み');
    } else {
      setProSync({ type: res.serverPending || res.code === 'missing_pro_token' || res.code === 'permission' ? 'degraded' : 'error', note: res.error || '', code: res.code || '' });
      if (!silent) wbLicMsg = res.error || L3('云同步失败，本地数据不受影响', 'Cloud sync failed — local data is safe', 'クラウド同期失敗 — ローカルデータは安全');
    }
    if (wbMemberOpen) render();
  }
  async function proSyncPull() {
    if (proBusy) return;
    proBusy = true; setProSync({ type: 'start' }); render();
    const res = await proMsg('xam_pro_sync_pull');
    proBusy = false;
    if (!res.ok) {
      setProSync({ type: res.serverPending ? 'degraded' : 'error', note: res.error || '', code: res.code || '' });
      wbLicMsg = res.error || L3('云端恢复失败，本地数据不受影响', 'Cloud restore failed — local data is safe', 'クラウド復元失敗 — ローカルデータは安全');
      render(); return;
    }
    const B = brain();
    const localPersona = await new Promise((r) => {
      try { chrome.storage.local.get('xam_ai_sprite_state_v1', (x) => r(String(((x && x.xam_ai_sprite_state_v1) || {}).persona || ''))); }
      catch (e) { r(''); }
    });
    const merged = B ? B.applySyncPayload(
      { benchmarks: (benchState && benchState.list) || [], persona: localPersona, preferences: settings },
      res.payload) : null;
    if (merged) {
      if (benchState) { benchState.list = merged.benchmarks; persistBench(); }
      if (merged.persona && merged.persona !== localPersona) {
        try {
          chrome.storage.local.get('xam_ai_sprite_state_v1', (x) => {
            const st = Object.assign({}, (x && x.xam_ai_sprite_state_v1) || {}, { persona: merged.persona });
            chrome.storage.local.set({ xam_ai_sprite_state_v1: st });
          });
        } catch (e) {}
      }
      setProSync({ type: 'ok', at: res.updatedAt || new Date().toISOString() });
      wbLicMsg = L3('☁ 已从云端恢复', '☁ Restored from cloud', '☁ クラウドから復元済み') + '（+' + merged.added + ' ' + L3('位对标', 'benchmarks', '件のベンチマーク') + '，' + merged.cards + ' ' + L3('张风格卡', 'style cards', '枚のスタイルカード') + '）';
    }
    render();
  }
  async function proLoadPacks(force) {
    if (proPacksBusy || (proPacks && !force)) return;
    proPacksBusy = true; if (wbMemberOpen) render();
    const res = await proMsg('xam_pro_packs');
    proPacksBusy = false;
    if (res.ok) {
      proPacks = { version: res.version || '', packs: res.packs || [], preview: !!res.preview };
      if (res.preview) wbLicMsg = L3('官方分身包为预览目录，开通 Pro 后可安装并联网更新', 'Preview catalog — install & auto-update with Pro', 'プレビュー一覧。Pro でインストール＆自動更新');
    } else {
      proPacks = { version: '', packs: [], error: res.error || '' };
      wbLicMsg = res.error || L3('拉取官方分身包失败', 'Failed to load official packs', '公式パック取得失敗');
    }
    if (wbMemberOpen) render();
  }
  function proInstallPack(packId) {
    if (!isProNow()) { wbLicMsg = L3('未开通 Pro：官方分身包需开通后安装', 'Pro required to install official packs', '公式パックのインストールには Pro が必要'); render(); return; }
    const pack = proPacks && (proPacks.packs || []).find((x) => x.id === packId);
    if (!pack || !benchState) return;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    let added = 0, cards = 0;
    for (const c of pack.creators) {
      const exists = benchState.list.some((b) => String(b.handle).toLowerCase() === c.handle);
      if (!exists) { benchState.list.push({ handle: c.handle, name: c.name || c.handle, track: 'official-pack', posts: [] }); added++; }
      if (c.styleCardText && BC && BC.saveBenchmarkStyleCard) {
        BC.saveBenchmarkStyleCard(benchState, c.handle, c.styleCardText, { now: Date.now(), model: 'official-pack' });
        cards++;
      }
    }
    persistBench();
    wbLicMsg = L3('已安装官方分身包', 'Installed official pack', '公式パックをインストール済み') + '「' + pack.title + '」（+' + added + ' ' + t('位') + '，' + cards + ' ' + L3('张风格卡', 'style cards', '枚のスタイルカード') + '）';
    scheduleProAutoSync();
    render();
  }
  async function proTrialSubmit() {
    const B = brain();
    const url = String(proTrialUrlDraft || '').trim();
    if (!B || !B.isSharePostUrl(url)) { wbLicMsg = L3('请粘贴你分享帖的链接（x.com/账号/status/数字）', 'Paste your share post link (x.com/handle/status/id)', 'シェア投稿リンクを貼ってください（x.com/handle/status/id）'); render(); return; }
    proBusy = true; render();
    const res = await proMsg('xam_pro_trial_submit', { postUrl: url, handle: panelHandle() });
    proBusy = false;
    if (res.ok) {
      proTrial = res.trial;
      wbLicMsg = L3('已提交审核，通过后领 3 天 Pro 试用，可点「查状态」看进度', 'Submitted — approval grants a 3-day Pro trial; tap Check status', '提出済み。承認で Pro 3日間トライアル。「状態確認」で進捗を');
    } else wbLicMsg = res.error || L3('提交失败，请稍后重试', 'Submit failed — try again later', '提出失敗。後で再試行を');
    render();
  }
  async function proTrialStatus() {
    proBusy = true; render();
    const res = await proMsg('xam_pro_trial_status');
    proBusy = false;
    if (res.ok) {
      proTrial = res.trial;
      wbLicMsg = proTrial && proTrial.status === 'approved'
        ? L3('✅ 审核通过，3 天 Pro 试用已发放', '✅ Approved — 3-day Pro trial granted', '✅ 承認済み — Pro 3日間トライアル付与')
        : proTrial && proTrial.status === 'rejected' ? L3('审核未通过：请确认分享帖公开可见且带海报图', 'Not approved: make sure the share post is public with the poster image', '未承認：シェア投稿が公開でポスター画像付きか確認を')
        : proTrial && proTrial.status === 'pending' ? L3('审核中，请稍后再查', 'Under review — check again later', '審査中。後でもう一度確認を')
        : L3('暂无试用申请记录', 'No trial request yet', 'トライアル申請なし');
    } else wbLicMsg = res.error || L3('查状态失败', 'Status check failed', '状態確認失敗');
    render();
  }
  async function proRefreshStatus() {
    const res = await proMsg('xam_pro_status');
    if (res.ok && res.dailyQuota) proQuota = res.dailyQuota;
    if (res.ok && res.syncUpdatedAt && !proSyncState.lastSyncAt) {
      proSyncState = Object.assign({}, proSyncState, { lastSyncAt: res.syncUpdatedAt });
    }
    if (wbMemberOpen) render();
  }
  function syncStripHtml() {
    const B = brain();
    if (!B) return '';
    const m = B.syncStripModel(proSyncState, { isPro: isProNow() });
    if (!m.show) return '';
    return '<button type="button" class="xwb-share-banner xwb-cloud-strip" data-act="open-pro" title="' + esc(L3('查看云端备份与 Pro 权益', 'View cloud backup & Pro benefits', 'クラウドバックアップと Pro 特典を見る')) + '">' +
      '<span class="xwb-share-txt">' + esc(t(m.text)) + '</span><span class="xwb-share-go">Pro ›</span></button>';
  }

  /* ---------- 分享海报（遗漏#21） ---------- */
  function sharePosterData() {
    const e = earnings || {};
    const pp = pageProgressOf(e);
    const topPosts = (myPosts || []).slice().sort((a, b) => C.num(b.views) - C.num(a.views)).slice(0, 3)
      .map((x) => ({ text: x.text || '', impressions: x.views }));
    const top = topPosts[0] || null;
    const series = (e.series || []).map((x) => C.num(x.verified)).filter((v) => v > 0);
    return {
      handle: account ? account.handle : panelHandle(),
      name: account ? account.name : '',
      avatar: account ? account.avatar : '',
      followers: account ? account.followers : null,
      verifiedFollowers: account ? account.verifiedFollowers : e.verifiedFollowers,
      enrolled: !!(e.enrolled || e.status === 'enrolled' || (e.payouts && e.payouts.length)),
      total: e.total != null ? e.total : null,
      next: e.nextPayoutDateText || (cycle && cycle.payDate) || e.nextPayoutDate || null, // 日期字符串优先，毫秒数只作兜底（海报 fmtDay 已认时间戳）
      nextEst: cycle && cycle.est != null ? (typeof cycle.est === 'object' ? cycle.est.mid : cycle.est) : null,
      payouts: (e.payouts || []).slice(0, 4).reverse(),
      periodVerified: cycle ? cycle.impV : null,
      share: cycle ? cycle.ratio : null,
      trendSum: series.slice(-7).reduce((a, b) => a + b, 0) || null,
      spark: series.slice(-14),
      progress: pp,
      top: top && top.text ? top : null,
      topPosts: topPosts.filter((x) => x.text),
      now: Date.now(),
      tz: resolveZone(), // 分享卡小时标签/保存文件名走统计时区（原版 buildModel m.tz）
    };
  }
  function openSharePosterUi() {
    const SP = G.XAM && G.XAM.SharePoster;
    if (!SP) { showFlash(L3('分享海报模块未就绪，请刷新页面', 'Share poster not ready — refresh the page', 'シェアポスター未準備。ページを更新してください')); return; }
    SP.openSharePoster(sharePosterData(), { lang: lang() });
  }
  // 发薪到账庆祝：生成收益分享图（带 payoutCelebration payload）/ 查看详情展开切我的页
  window.addEventListener('xam_payout_share', (ev) => {
    const pl = ev.detail && ev.detail.payload;
    if (!pl) return;
    ev.detail.handled = true;
    const SP = G.XAM && G.XAM.SharePoster;
    if (SP) SP.openSharePoster(sharePosterData(), { lang: lang(), payoutCelebration: pl });
  });
  window.addEventListener('xam_payout_details', () => {
    tab = 'me';
    setCollapsed(false);
    render();
  });

  /* 发布飞行喊话（商店版 main.js:5771-5800 startPublishNotice + view.js:6411-6419
   * renderReplyFlight({publish:true}) + styles.js:3559-3562/4811-4864/4871-4896）：
   * autoPublish 开始全屏 role=status 显 spinner+「正在发布…」，成功切 writer 精灵
   * 喊「发出去啦！」3400ms 移除，失败/未发布直接移除。发布流程在前台
   * ai-sprite-front（不在本文件），故此层只做接收端：前台在点击发送/确认成功/
   * 失败时 dispatch CustomEvent('xam_publish_notice',{detail:{phase:'posting'|'done'|'hide'}})。
   * 样式因 workbench.css 不在本轮范围，注入 scoped style，数值照原版。 */
  let publishNoticeHost = null, publishNoticeTimer = 0;
  function publishNoticeStyle() {
    if (document.getElementById('xwb-pub-notice-style')) return;
    const st = document.createElement('style');
    st.id = 'xwb-pub-notice-style';
    st.textContent = [
      '.xwb-pub-notice{--bg:#fff;--fg:#0f1419;--line:#eff3f4;--blue:#1d9bf0;position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:grid;place-items:center;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",Roboto,sans-serif}',
      'html[data-xam-theme="dark"] .xwb-pub-notice{--bg:#16181c;--fg:#e7e9ea;--line:#2f3336}',
      '.xwb-pub-notice .cp-posting{display:flex;align-items:center;gap:10px;padding:12px 20px;border-radius:24px;background:var(--bg);color:var(--fg);font-size:15px;font-weight:700;box-shadow:0 4px 24px #0f14192b,0 0 0 1px var(--line)}',
      '.xwb-pub-notice .cp-spin{width:14px;height:14px;flex:none;box-sizing:border-box;border-radius:50%;border:2px solid rgba(29,155,240,.24);border-top-color:var(--blue);animation:xwb-pub-spin .8s linear infinite}',
      '@keyframes xwb-pub-spin{to{transform:rotate(360deg)}}',
      '.xwb-pub-notice .rg-flight{position:absolute;inset:0;overflow:hidden}',
      '.xwb-pub-notice .rg-flight[data-phase="done"]::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 230px 185px at center,var(--bg) 28%,transparent 100%)}',
      '.xwb-pub-notice .rg-flight-actor{position:absolute;top:50%;left:50%;translate:-50% -50%;width:120px;height:120px}',
      '.xwb-pub-notice .rg-flight-actor .work-spirit{--size:100%;display:block;translate:0 0;filter:drop-shadow(0 4px 5px rgba(6,125,170,.19))}',
      '.xwb-pub-notice .rg-flight-halo{position:absolute;inset:auto 15% -3px;height:10px;background:rgba(0,123,168,.2);border-radius:50%;filter:blur(3px)}',
      '.xwb-pub-notice .rg-flight-shout{position:absolute;display:block;left:50%;translate:-50% 0;bottom:100%;padding:10px 18px;white-space:nowrap;font-size:18px;font-weight:850;color:var(--fg);background:var(--bg);border-radius:22px;box-shadow:0 4px 22px rgba(0,132,186,.16),0 0 0 2px #16c5ae;transform-origin:center bottom}',
      '.xwb-pub-notice .rg-flight-shout::after{content:"";position:absolute;left:46%;bottom:-8px;width:12px;height:12px;transform:rotate(45deg);border:solid #16c5ae;border-width:0 2px 2px 0;background:inherit}',
      '.xwb-pub-notice .rg-flight-drop,.xwb-pub-notice .rg-flight-puff{display:none}',
      '@media (prefers-reduced-motion:no-preference){',
      '.xwb-pub-notice .rg-flight[data-phase="done"]{animation:xwb-pub-rest 3.4s ease both}',
      '.xwb-pub-notice .rg-flight-actor{animation:xwb-pub-run-in .52s ease-out both}',
      '.xwb-pub-notice .rg-flight[data-phase="done"] .ws-frame{animation:xwb-pub-pant .52s .52s ease-in-out 5;transform-origin:50% 94%}',
      '.xwb-pub-notice .rg-flight[data-phase="done"] .rg-flight-drop{display:block;position:absolute;left:2px;top:30%;width:9px;height:13px;border-radius:65% 35% 65% 65%;background:#6ce0ff;border:2px solid white;animation:xwb-pub-sweat 1.04s .52s ease-in 2 both}',
      '.xwb-pub-notice .rg-flight[data-phase="done"] .rg-flight-puff{display:block;position:absolute;top:64%;left:71%;width:15px;height:15px;border-radius:50%;background:white;box-shadow:8px -4px white,10px 4px white;filter:drop-shadow(0 1px 2px #68c1df);animation:xwb-pub-puff .52s .68s ease-out 4 both}',
      '.xwb-pub-notice .rg-flight[data-phase="done"] .rg-flight-shout{animation:xwb-pub-shout .44s .65s both}',
      '}',
      '@keyframes xwb-pub-rest{0%,88%{opacity:1}100%{opacity:0}}',
      '@keyframes xwb-pub-run-in{from{transform:translateX(calc(50vw + 70px)) rotate(-12deg)}22%{transform:translate(32vw,-16px) rotate(-7deg)}42%{transform:translate(19vw,0) rotate(-12deg)}64%{transform:translate(7vw,-12px) rotate(-6deg)}84%{transform:translateX(-6px) rotate(5deg)}to{transform:none}}',
      '@keyframes xwb-pub-pant{0%,100%{transform:translateY(3px) rotate(-6deg) scale(1.04,.9)}36%{transform:translateY(-4px) rotate(-2deg) scale(.98,1.045)}68%{transform:translateY(3px) rotate(-5deg) scale(1.03,.91)}}',
      '@keyframes xwb-pub-sweat{0%{transform:translate(5px,-6px) rotate(26deg) scale(.4);opacity:0}30%,68%{opacity:1}100%{transform:translate(-10px,26px) rotate(20deg);opacity:0}}',
      '@keyframes xwb-pub-puff{from{transform:translate(-8px,0) scale(.1);opacity:0}28%{opacity:1}to{transform:translate(26px,-12px) scale(1.15);opacity:0}}',
      '@keyframes xwb-pub-shout{from{opacity:0;transform:scale(.25)}62%{opacity:1;transform:scale(1.14) rotate(-4deg)}to{opacity:1;transform:scale(1) rotate(-2deg)}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }
  function removePublishNotice() {
    clearTimeout(publishNoticeTimer);
    if (publishNoticeHost) publishNoticeHost.remove();
    publishNoticeHost = null;
  }
  window.addEventListener('xam_publish_notice', (ev) => {
    const phase = ev.detail && ev.detail.phase;
    if (phase === 'hide') { removePublishNotice(); return; }
    if (phase !== 'posting' && phase !== 'done') return;
    publishNoticeStyle();
    if (!publishNoticeHost || !publishNoticeHost.isConnected) {
      removePublishNotice();
      publishNoticeHost = document.createElement('div');
      publishNoticeHost.className = 'xwb-pub-notice';
      publishNoticeHost.setAttribute('role', 'status');
      publishNoticeHost.setAttribute('aria-atomic', 'true');
      document.documentElement.appendChild(publishNoticeHost);
    }
    clearTimeout(publishNoticeTimer);
    if (phase === 'posting') {
      publishNoticeHost.innerHTML = '<div class="cp-posting"><span class="cp-spin"></span>' +
        esc(L3('正在发布…', 'Posting…', '投稿中…')) + '</div>';
      // 兜底：前台漏发 done/hide 时不常驻遮罩（原版由发布流程 finally 移除）
      publishNoticeTimer = setTimeout(removePublishNotice, 30000);
    } else {
      const spirit = Sprite.loadingSpirit ? Sprite.loadingSpirit('writer') : '';
      publishNoticeHost.innerHTML = '<div class="rg-flight" data-phase="done">' +
        '<div class="rg-flight-actor" aria-hidden="false"><span class="rg-flight-halo"></span>' + spirit +
        '<i class="rg-flight-drop"></i><i class="rg-flight-puff"></i>' +
        '<span class="rg-flight-shout">' + esc(L3('发出去啦！', 'Posted!', '投稿しました！')) + '</span></div></div>';
      publishNoticeTimer = setTimeout(removePublishNotice, 3400); // 商店版 main.js:5797
    }
  });

  /* ---------- 庆祝第二步保存 / 完成定位提示（遗漏#16/#18） ---------- */
  function goHomeIfNeeded() { try { if (!/^\/home\/?$/.test(location.pathname)) location.assign('https://x.com/home'); } catch (e) {} }
  function saveCelebratePersona(later) {
    const ta = $('xwbCelePersona');
    const persona = String((ta ? ta.value : celebratePersonaDraft) || '').slice(0, 2500);
    const finish = () => {
      markCelebrated();
      celebrateStep = 1; celebratePersonaDraft = null;
      setHomeHintPending();
      showFlash(L3('小精灵设定已保存', 'Sprite persona saved', '精霊設定を保存しました'));
      scheduleProAutoSync();
      render();
      goHomeIfNeeded();
    };
    if (later) { finish(); return; }
    try {
      chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => {
        const st = Object.assign({}, (r && r.xam_ai_sprite_state_v1) || {}, { persona, personaCleared: !persona });
        chrome.storage.local.set({ xam_ai_sprite_state_v1: st }, finish);
      });
    } catch (e) { finish(); }
  }
  function setHomeHintPending() {
    homeHintPending = true;
    try { chrome.storage.local.set({ xam_onboard_home_hint_v1: { pending: true, at: Date.now() } }); } catch (e) {}
    setTimeout(syncSpotlight, 300);
  }
  function loadSpotlightState() {
    try {
      chrome.storage.local.get(['xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1'], (r) => {
        spotlightDismissed = !!(r && r.xam_onboard_spotlight_v1 && r.xam_onboard_spotlight_v1.dismissed);
        homeHintPending = !!(r && r.xam_onboard_home_hint_v1 && r.xam_onboard_home_hint_v1.pending);
        syncSpotlight();
      });
    } catch (e) { spotlightDismissed = false; homeHintPending = false; }
  }
  function hideSpotlight() {
    spotlightStepShown = null;
    // 原版 hideSpotlight：去 .show + portal display:none（元素保留复用，
    // 下次淡入靠 opacity transition；不销毁重建，避免 tip pop 动画重启）
    if (spotlightEl) { spotlightEl.classList.remove('show'); spotlightEl.style.display = 'none'; }
  }
  function dismissSpotlight() {
    const step = spotlightStepShown;
    hideSpotlight();
    if (step === 'homeCard') {
      homeHintPending = false;
      try { chrome.storage.local.set({ xam_onboard_home_hint_v1: { pending: false, at: Date.now() } }); } catch (e) {}
    } else {
      spotlightDismissed = true;
      try { chrome.storage.local.set({ xam_onboard_spotlight_v1: { dismissed: true, at: Date.now() } }); } catch (e) {}
    }
  }
  function ensureSpotlight() {
    if (spotlightEl) return spotlightEl;
    spotlightEl = document.createElement('div');
    spotlightEl.className = 'xwb-spotlight spot-wrap';
    spotlightEl.innerHTML =
      '<div class="xwb-spot-dim spot-dim"></div>' +
      '<div class="xwb-spot-ring spot-ring"></div>' +
      '<div class="xwb-spot-tip spot-tip" role="dialog" aria-label="' + esc(L3('X助手新手引导', 'X-Helper setup guide' /* 商店版 view.js:3660 */, 'X助手セットアップガイド')) + '" aria-live="polite">' +
      '<div class="xwb-spot-badge spot-badge"></div>' +
      '<div class="xwb-spot-title spot-title"></div>' +
      '<div class="xwb-spot-desc spot-desc"></div>' +
      '<div class="xwb-spot-foot spot-foot">' +
      '<a class="xwb-spot-hint spot-hint" href="#" target="_blank" rel="noopener noreferrer"></a>' +
      '<button type="button" class="xwb-spot-skip spot-skip" data-spot-dismiss></button>' +
      '</div></div>';
    spotlightEl.querySelector('[data-spot-dismiss]').addEventListener('click', dismissSpotlight);
    spotlightEl.querySelector('.spot-dim').addEventListener('click', dismissSpotlight);
    document.body.appendChild(spotlightEl);
    return spotlightEl;
  }
  // 商店版 main.js scheduleSpotlight：滚动/缩放 rAF 合并重定位，
  // spotlight 未显示时不做无用功（syncSpotlight 自带 step 判定）。
  let spotlightRaf = 0;
  function scheduleSpotlight() {
    if (!spotlightEl || spotlightEl.style.display === 'none' || !spotlightStepShown) return;
    if (spotlightRaf) return;
    spotlightRaf = requestAnimationFrame(() => { spotlightRaf = 0; try { syncSpotlight(); } catch (e) {} });
  }
  // 全屏聚光灯：暗罩 clip-path 挖孔 + 高亮环 + 定位提示卡
  // （照商店版 content/main.js syncSpotlight：持久 portal、实测 tip 高、
  // 四向 side + --ax/--ay 箭头对位、.show 淡入 .18s）
  function syncSpotlight() {
    const OC = onboardCore();
    if (!OC || !root || root.hidden || spotlightDismissed === null) return;
    const e = earnings || {};
    const step = OC.spotlightStep({
      hasRewards: !!e.hasData || !!(e.status && e.status !== 'unknown'),
      hasOverview: !!(e.series && e.series.some((x) => C.num(x.views) > 0)),
      hasContent: !!(myPosts && myPosts.length),
      pathname: location.pathname,
      dismissed: !!spotlightDismissed,
      homeHintPending: !!homeHintPending,
      analyticsLocked: isAnalyticsLocked(e),
      panelOpen: wbSetOpen || wbMemberOpen || analysisOpen || !!expPortal || !!(root && root.querySelector('.xwb-celeb-modal, .xwb-ob-modal')), // 商店版 main.js:7227 引导/庆祝/曝光弹窗开时聚光灯不叠
      collapsed,
    });
    if (!step) { hideSpotlight(); return; }
    const target = step === 'homeCard'
      ? root.querySelector('.xwb-card') || root
      : root.querySelector('[data-onboard-target="' + step + '"]');
    if (!target) { hideSpotlight(); return; }
    const firstShow = spotlightStepShown !== step;
    if (firstShow && step !== 'homeCard') {
      // 原版：目标不在面板可视区时先 scrollIntoView nearest 再定位
      const cr = root.getBoundingClientRect();
      const tr = target.getBoundingClientRect();
      if (tr.top < cr.top || tr.bottom > cr.bottom) {
        try { target.scrollIntoView({ block: 'nearest' }); } catch (err) {}
      }
    }
    const r = target.getBoundingClientRect();
    if (r.width < 10 || r.height < 10 || r.bottom <= 0 || r.top >= window.innerHeight) { hideSpotlight(); return; }
    const cfg = OC.SPOTLIGHT_STEPS[step];
    const en = lang() === 'en', ja = lang() === 'ja';
    const sw = ensureSpotlight();
    const wasHidden = sw.style.display === 'none' || !sw.classList.contains('show');
    sw.style.display = '';
    spotlightStepShown = step;
    const pad = 4;
    const left = Math.max(0, Math.round(r.left - pad)), top = Math.max(0, Math.round(r.top - pad));
    const right = Math.min(window.innerWidth, Math.round(r.right + pad));
    const bottom = Math.min(window.innerHeight, Math.round(r.bottom + pad));
    const w = Math.max(0, right - left), h = Math.max(0, bottom - top);
    if (!w || !h) { hideSpotlight(); return; }
    const dimEl = sw.querySelector('.spot-dim');
    dimEl.style.clipPath = 'polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,' +
      left + 'px ' + top + 'px,' + right + 'px ' + top + 'px,' + right + 'px ' + bottom + 'px,' +
      left + 'px ' + bottom + 'px,' + left + 'px ' + top + 'px)';
    const ringEl = sw.querySelector('.spot-ring');
    ringEl.style.left = left + 'px'; ringEl.style.top = top + 'px';
    ringEl.style.width = w + 'px'; ringEl.style.height = h + 'px';
    sw.querySelector('.spot-badge').textContent = ja ? (cfg.badgeJa || cfg.badgeEn) : en ? cfg.badgeEn : cfg.badgeZh;
    sw.querySelector('.spot-title').textContent = ja ? (cfg.titleJa || cfg.titleEn) : en ? cfg.titleEn : cfg.titleZh;
    // homeCard desc 按嵌入/悬浮分版（原版 isEmbedded 两版文案，品牌换 X-Helper）
    sw.querySelector('.spot-desc').textContent = step === 'homeCard'
      ? (isDockMode()
        ? L3('X-Helper 已嵌入主页右侧栏，以后打开 X 就能直接在这里看收益和爆款。',
          'X-Helper is pinned in your right sidebar—just check right here whenever you open X.',
          'X-Helper は右サイドバーに固定されました。X を開けばここで収益と人気投稿を確認できます。')
        : L3('X-Helper 已常驻在页面右下角，以后打开 X 就能直接在这里看收益和爆款。',
          'X-Helper stays right here at the bottom-right—check earnings and top posts anytime you open X.',
          'X-Helper は右下に常駐します。X を開けばここで収益と人気投稿を確認できます。'))
      : (ja ? (cfg.descJa || cfg.descEn) : en ? cfg.descEn : cfg.descZh);
    const hintEl = sw.querySelector('.spot-hint');
    const skipBtn = sw.querySelector('.spot-skip');
    if (step === 'homeCard') {
      hintEl.style.display = 'none';
      hintEl.removeAttribute('href');
      skipBtn.textContent = L3('知道了', 'Got it', '了解');
      skipBtn.classList.add('primary');
    } else {
      hintEl.style.display = '';
      hintEl.textContent = ja ? (cfg.hintJa || cfg.hintEn) : en ? cfg.hintEn : cfg.hintZh;
      hintEl.href = target.getAttribute('href') || cfg.href;
      skipBtn.textContent = L3('稍后再说', 'Later', '後で');
      skipBtn.classList.remove('primary');
    }
    const tipEl = sw.querySelector('.spot-tip');
    const tipW = tipEl.offsetWidth || 268;
    const tipH = tipEl.offsetHeight || 126;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    let side = 'left', tipLeft = 12, tipTop = 12;
    if (left >= tipW + 20) {
      side = 'left'; tipLeft = left - tipW - 14;
      tipTop = clamp(Math.round(top + h / 2 - tipH / 2), 12, Math.max(12, window.innerHeight - tipH - 12));
      tipEl.style.setProperty('--ay', clamp(Math.round(top + h / 2 - tipTop), 18, tipH - 18) + 'px');
    } else if (window.innerWidth - right >= tipW + 20) {
      side = 'right'; tipLeft = right + 14;
      tipTop = clamp(Math.round(top + h / 2 - tipH / 2), 12, Math.max(12, window.innerHeight - tipH - 12));
      tipEl.style.setProperty('--ay', clamp(Math.round(top + h / 2 - tipTop), 18, tipH - 18) + 'px');
    } else if (top >= tipH + 20) {
      side = 'top'; tipTop = top - tipH - 14;
      tipLeft = clamp(Math.round(left + w / 2 - tipW / 2), 12, Math.max(12, window.innerWidth - tipW - 12));
      tipEl.style.setProperty('--ax', clamp(Math.round(left + w / 2 - tipLeft), 18, tipW - 18) + 'px');
    } else {
      side = 'bottom'; tipTop = Math.min(window.innerHeight - tipH - 12, bottom + 14);
      tipLeft = clamp(Math.round(left + w / 2 - tipW / 2), 12, Math.max(12, window.innerWidth - tipW - 12));
      tipEl.style.setProperty('--ax', clamp(Math.round(left + w / 2 - tipLeft), 18, tipW - 18) + 'px');
    }
    tipEl.dataset.side = side;
    tipEl.style.left = tipLeft + 'px';
    tipEl.style.top = tipTop + 'px';
    if (wasHidden) {
      // 先以 opacity 0 上屏一帧再加 .show，transition .18s 才成立
      sw.classList.remove('show');
      void sw.offsetWidth;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => { if (spotlightStepShown === step) sw.classList.add('show'); });
      } else sw.classList.add('show');
    } else sw.classList.add('show');
  }

  // Pro 客户端区（遗漏#20）：托管额度 / 云同步 / 官方分身包 / 分享得试用。
  // 服务端未开通时走降级文案（syncStripModel / wbLicMsg），绝不假装已同步。
  function renderProClientSections(isPro) {
    const B = brain();
    const strip = B ? B.syncStripModel(proSyncState, { isPro }) : { text: '' };
    const quotaTxt = proQuota && proQuota.remaining != null
      ? L3('今日剩余 ' + proQuota.remaining + ' / ' + proQuota.limit + ' 次', proQuota.remaining + ' / ' + proQuota.limit + ' left today', '本日残り ' + proQuota.remaining + ' / ' + proQuota.limit)
      : (isPro ? L3('额度状态将在首次云端出稿或点云端备份后更新', 'Quota updates after first hosted draft or cloud backup', '枠は初回クラウド下書きかバックアップ後に更新') : L3('每日 100 次官方稳定出稿，开通后可用', '100 hosted drafts/day with Pro', 'Pro で1日100回まで'));
    const packsHtml = proPacksBusy
      ? '<div class="xwb-set-note">' + esc(L3('正在拉取官方分身包目录…', 'Loading official pack catalog…', '公式パック一覧を取得中…')) + '</div>'
      : proPacks && proPacks.packs.length
        ? proPacks.packs.map((pk) =>
            '<div class="xwb-mem-perk"><div><b>' + esc(pk.title) + '</b><span>' +
            esc(pk.desc || '') + ' · ' + pk.creators.length + ' ' + esc(L3('位创作者', 'creators', '人のクリエイター')) +
            (pk.version ? ' · v' + esc(pk.version) : '') + (proPacks.preview ? ' · ' + esc(L3('预览', 'Preview', 'プレビュー')) : '') +
            '</span></div><button type="button" class="xwb-patrol-more" data-act="mem-pack-install" data-v="' + esc(pk.id) + '">' +
            esc(isPro ? L3('安装', 'Install', 'インストール') : L3('开通后安装', 'Install with Pro', 'Pro でインストール')) + '</button></div>').join('')
        : '<div class="xwb-set-note">' + esc((proPacks && proPacks.error) || L3('暂无官方分身包目录，点「联网更新」拉取', 'No pack catalog yet — tap Update packs', 'パック一覧なし。「パック更新」をタップ')) + '</div>';
    const trialTxt = proTrial && proTrial.status === 'approved'
      ? L3('✅ 审核通过，3 天 Pro 试用已发放', '✅ Approved — 3-day Pro trial granted', '✅ 承認済み — Pro 3日間トライアル付与')
      : proTrial && proTrial.status === 'pending' ? L3('审核中，请稍后点「查状态」', 'Under review — tap Check status later', '審査中。後で「状態確認」を')
      : proTrial && proTrial.status === 'rejected' ? L3('审核未通过：请确认分享帖公开可见且带海报图', 'Not approved: make sure the share post is public with the poster image', '未承認：シェア投稿が公開でポスター画像付きか確認を')
      : L3('用分享海报发帖后粘贴链接提交，审核通过领 3 天 Pro 试用', 'Post your share poster, paste the link, get a 3-day Pro trial on approval', 'シェアポスターを投稿しリンクを貼ると、承認で Pro 3日間トライアル');
    return '<div class="xwb-set-label">' + esc(L3('Pro 云端 AI 额度', 'Pro Cloud AI quota', 'Pro クラウド AI 枠')) + '</div>' +
      '<div class="xwb-set-note" data-pro-quota>' + esc(quotaTxt) + '</div>' +
      '<div class="xwb-set-label">' + esc(t('云同步')) + '</div>' +
      '<div class="xwb-set-note" data-pro-sync-strip>' + esc(strip.text ? L3(strip.text, strip.textEn || strip.text, strip.textJa || strip.text) : L3('☁ 对标库、风格卡与偏好云端备份', '☁ Cloud backup for benchmarks, style cards & preferences', '☁ ベンチマーク・スタイルカード・設定のクラウドバックアップ')) + '</div>' +
      '<div class="xwb-set-note">' + esc(L3('对标库 / 风格卡 / 偏好改动后自动备份；换设备点云端恢复', 'Benchmarks / style cards / preferences auto-back-up; restore on a new device', 'ベンチマーク / スタイルカード / 設定は自動バックアップ。新端末で復元可能')) + '</div>' +
      '<div class="xwb-mem-licrow"><button type="button" class="xwb-set-save" data-act="mem-sync-push"' + (proBusy ? ' disabled aria-busy="true"' : '') + '>' + esc(L3('云端备份', 'Back up to cloud', 'クラウドへバックアップ')) + '</button>' +
      '<button type="button" class="xwb-set-save" data-act="mem-sync-pull"' + (proBusy ? ' disabled aria-busy="true"' : '') + '>' + esc(L3('云端恢复', 'Restore from cloud', 'クラウドから復元')) + '</button></div>' +
      '<div class="xwb-set-label">' + esc(L3('官方分身包', 'Official creator packs', '公式クリエイターパック')) + '</div>' + packsHtml +
      '<button type="button" class="xwb-patrol-more" data-act="mem-packs">' + esc(L3('联网更新分身包', 'Update packs online', 'パックをオンライン更新')) + '</button>' +
      '<div class="xwb-set-label">' + esc(L3('分享得试用', 'Share for a trial', 'シェアでトライアル')) + '</div>' +
      '<div class="xwb-set-note">' + esc(trialTxt) + '</div>' +
      '<div class="xwb-mem-licrow"><input id="xwbTrialUrl" class="xwb-mem-licinput" type="url" autocomplete="off" spellcheck="false" placeholder="' + esc(L3('https://x.com/账号/status/数字', 'https://x.com/handle/status/id', 'https://x.com/handle/status/id')) + '" aria-label="' + esc(L3('分享帖链接', 'Share post link', 'シェア投稿リンク')) + '" value="' + esc(proTrialUrlDraft || '') + '">' +
      '<button type="button" class="xwb-set-save" data-act="mem-trial-submit"' + (proBusy ? ' disabled aria-busy="true"' : '') + '>' + esc(L3('提交审核', 'Submit for review', '審査に提出')) + '</button>' +
      '<button type="button" class="xwb-set-save" data-act="mem-trial-status"' + (proBusy ? ' disabled aria-busy="true"' : '') + '>' + esc(L3('查状态', 'Check status', '状態確認')) + '</button></div>';
  }
  function renderMembership() {
    const plan = (v, name, price, per, note, hot) =>
      '<button type="button" class="xwb-mem-plan' + (wbPlan === v ? ' on' : '') + '" data-act="mem-plan" data-v="' + v + '" aria-pressed="' + (wbPlan === v) + '">' +
      (hot ? '<i class="xwb-mem-hot">' + esc(t('推荐')) + '</i>' : '') +
      '<b>' + esc(t(name)) + '</b><span class="xwb-mem-price">' + price + '<small>' + esc(t(per)) + '</small></span>' +
      '<span>' + esc(t(note)) + '</span></button>';
    const perk = (title, desc, mascot) =>
      '<div class="xwb-mem-perk"><span class="xwb-mem-perkmascot" aria-hidden="true">' + (mascot || '') + '</span>' +
      '<div><b>' + esc(t(title)) + '</b><span>' + esc(t(desc)) + '</span></div></div>';
    const perks = Sprite.PERK_MASCOT_SVGS || {};
    const LIC = G.XAM && G.XAM.License;
    const isPro = !!(LIC && LIC.isPro && LIC.isPro());
    return '<div class="xwb-set xwb-mem">' +
      '<button type="button" class="xwb-set-back" data-act="mem-back">' + ic('back') + ' ' + esc(t('返回')) + '</button>' +
      '<div class="xwb-mem-hero"><span class="xwb-mem-mascot" aria-hidden="true">' + (Sprite.PRO_MASCOT_SVG || '') + '</span>' +
      '<div><b>' + ic('crown') + ' X-Helper Pro</b><span>' + esc(licStatusText()) + '</span></div></div>' +
      '<div class="xwb-mem-plans">' +
        plan('monthly', '月付', '¥18', '/月', '灵活尝鲜', false) +
        plan('annual', '年付', '¥128', '/年', '约 ¥10.7/月', true) + // 商店版 pro/membership/view.js:276-298 顺序 monthly/yearly(featured)/quarterly
        plan('quarterly', '季付', '¥45', '/季', '约 ¥15/月', false) +
      '</div>' +
      '<button type="button" class="xwb-mem-buy" data-act="mem-buy">' + esc(t('去官网开通')) + ' ↗</button>' +
      '<div class="xwb-pay-row" role="list" aria-label="' + esc(L3('支持的支付方式', 'Supported payment methods', '対応支払い方法')) + '">' +
      (lang() !== 'zh' // 商店版 pro/membership/view.js:263-270 en 组; ja 回退英文组不裸露中文徽章
        ? '<span class="xwb-pay-badge" data-pay="visa" role="listitem" title="Visa" aria-label="Visa">' + PAY_LOGOS.visa + '</span>' +
          '<span class="xwb-pay-badge" data-pay="mastercard" role="listitem" title="Mastercard" aria-label="Mastercard">' + PAY_LOGOS.mastercard + '</span>' +
          '<span class="xwb-pay-badge" data-pay="apple-pay" role="listitem" title="Apple Pay" aria-label="Apple Pay">' + PAY_LOGOS.apple + '<span class="xwb-pay-lbl">Pay</span></span>' +
          '<span class="xwb-pay-badge" data-pay="google-pay" role="listitem" title="Google Pay" aria-label="Google Pay">' + PAY_LOGOS.google + '<span class="xwb-pay-lbl">Pay</span></span>'
        : '<span class="xwb-pay-badge" data-pay="alipay" role="listitem" title="支付宝">' + PAY_LOGOS.alipay + '<span class="xwb-pay-lbl">支付宝</span></span>' +
          '<span class="xwb-pay-badge" data-pay="wechat" role="listitem" title="微信支付">' + PAY_LOGOS.wechat + '<span class="xwb-pay-lbl">微信</span></span>' +
          '<span class="xwb-pay-badge" data-pay="card" role="listitem" title="银行卡">' + PAY_LOGOS.card + '<span class="xwb-pay-lbl">银行卡</span></span>') +
      '</div>' +
      '<div class="xwb-set-note">' + esc(L3('7 天无理由退款；开通后可随时取消自动续费', '7-day money-back guarantee; cancel auto-renew anytime', '7日間返金保証。自動更新はいつでも解約可能')) +
      (isPro ? ' <button type="button" class="xwb-patrol-more" data-act="mem-manage">' + esc(L3('管理订阅', 'Manage subscription', 'サブスク管理')) + ' ↗</button>' : '') + '</div>' +
      '<div class="xwb-set-label">' + esc(t('Pro 权益')) + '</div>' +
      perk('关系梳理全量', '全量结果、筛选星标、批量取关不限量', perks.pack) +
      perk('创作者收益洞察', '个人 RPM 校准与 Top 帖洞察', perks.wand) +
      perk(L3('Pro 云端 AI', 'Hosted AI Quota', 'Pro クラウド AI'), L3('每日 100 次官方稳定出稿，无需自备 Key', '100 drafts/day, no API key needed', '1日100回、APIキー不要'), perks.wand) // 商店版 pro/membership/view.js:255-258 +
      perk(L3('云同步备份', 'Cloud Sync', 'クラウド同期'), L3('对标库、风格卡与偏好云端备份，换设备一键恢复', 'Sync watchlists, style cards & preferences', 'ベンチマーク・スタイルカード・設定を同期'), perks.sync) // 商店版 pro/membership/view.js:248-252 +
      perk(L3('官方分身包', 'Official Packs', '公式パック'), L3('精选创作者分身包联网更新，一键安装', 'Unlock persona packs, updated online', '公式パックをオンライン更新・ワンタップ導入'), perks.pack) // 商店版 pro/membership/view.js:260-262 +
      perk('高级功能解锁', '账号情报高级、流速过滤、内容屏蔽、文章导入、网站联动同步', Sprite.PRO_MASCOT_MINI_SVG) +
      '<div class="xwb-set-note">' + esc(L3('免费 X Grok 与自备 Key 不限量；Pro 托管每日 100 次；到期后自动降级为免费版，不删任何数据', 'Free X Grok & your own key are unlimited; Pro hosted AI 100/day; expiry downgrades to free, no data deleted', '無料 X Grok と自前キーは無制限。Pro クラウドは1日100回。期限後は無料版へ、データは消えません')) + '</div>' +
      renderProClientSections(isPro) +
      '<div class="xwb-set-label">' + esc(t('激活码')) + '</div>' +
      '<div class="xwb-mem-licrow"><input id="xwbLicKey" class="xwb-mem-licinput" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(t('粘贴 XH1. 开头的激活码')) + '" aria-label="' + esc(t('粘贴 XH1. 开头的激活码')) + '">' +
      '<button type="button" class="xwb-set-save" data-act="mem-activate">' + esc(t('激活')) + '</button></div>' +
      (wbLicMsg ? '<div class="xwb-set-note" role="status" aria-live="polite">' + esc(wbLicMsg) + '</div>' : '') +
      (isPro ? '<button type="button" class="xwb-set-clear" data-act="mem-clear">' + esc(t('清除注册许可')) + '</button>' : '') +
      '</div>';
  }

  /* 评论区巡检设置弹窗（对齐原版：时间范围/卡片数/提醒频率/回复分身/免回复黑名单）。
   * 完成即落盘（设置 + 黑名单账本），立即巡检先落盘再召唤巡检。 */
  function patrolSeg(key, opts) {
    return '<div class="xwb-patrol-segs">' + opts.map(([v, label]) =>
      '<button type="button" class="xwb-patrol-seg' + (String(patrolDraft[key]) === String(v) ? ' on' : '') +
      '" data-patrol="' + key + '" data-v="' + v + '" aria-pressed="' + (String(patrolDraft[key]) === String(v)) + '">' + esc(t(label)) + '</button>').join('') + '</div>'; // 商店版 view.js:6350 频率段 aria-pressed，三段统一
  }
  function openPatrolSettings() {
    const src = wbDraft || settings;
    patrolDraft = {
      replyReviewWindowHours: [12, 24, 48, 72, 168].indexOf(Number(src.replyReviewWindowHours)) >= 0 ? Number(src.replyReviewWindowHours) : 12, // 商店版 core/reply-guard.js:16
      replyReviewBatchLimit: [3, 5, 8, 10].indexOf(Number(src.replyReviewBatchLimit)) >= 0 ? Number(src.replyReviewBatchLimit) : 10, // 商店版 core/reply-guard.js:17
      replyReviewFreq: src.replyReviewFreq === 'high' || src.replyReviewFreq === 'low' ? src.replyReviewFreq : 'normal',
      replyReviewVoiceHandle: String(src.replyReviewVoiceHandle || '').replace(/^@+/, '').toLowerCase(),
    };
    patrolOpen = true; patrolBlacklistLoaded = false;
    try {
      chrome.storage.local.get('xam_reply_review_v1', (r) => {
        const st = (r && r.xam_reply_review_v1) || {};
        if (!patrolBlacklistLoaded) { patrolBlacklist = Array.isArray(st.blacklist) ? st.blacklist.slice() : []; patrolBlacklistLoaded = true; }
        if (patrolOpen) renderPatrolSettings();
      });
    } catch (e) {}
    renderPatrolSettings();
  }
  function closePatrolSettings() {
    patrolOpen = false; patrolDraft = null; unlockScroll('patrol');
    if (patrolPortal) { patrolPortal.remove(); patrolPortal = null; }
  }
  function savePatrolSettings(done) {
    const fail = (err) => { showFlash(t('保存失败，请重试') + (err ? ': ' + err : '')); if (done) done(err || 'save-failed'); };
    if (!patrolDraft) { if (done) done(); return; }
    if (!patrolBlacklistLoaded) { fail(); return; }
    const patch = Object.assign({}, patrolDraft);
    const finish = (now, err) => {
      if (err) { fail(err); return; } // 设置保存失败不报成功、不关弹窗
      try {
        chrome.storage.local.get('xam_reply_review_v1', (r) => {
          const getErr = chrome.runtime && chrome.runtime.lastError;
          if (getErr) { fail(String(getErr.message || getErr)); return; } // 读失败禁止整包写回
          const disk = (r && r.xam_reply_review_v1) || {};
          const RC = G.XAM && G.XAM.ReplyReviewCore;
          // 写前合并三写者账本；黑名单以本弹窗编辑为准（可删）
          const st = RC && RC.mergePatrolState
            ? RC.mergePatrolState(disk, Object.assign({}, disk, { blacklist: patrolBlacklist.slice(-500) }), { blacklistAuthoritative: true })
            : Object.assign({}, disk, { blacklist: patrolBlacklist.slice(-500) });
          chrome.storage.local.set({ xam_reply_review_v1: st }, () => {
            const setErr = chrome.runtime && chrome.runtime.lastError;
            if (setErr) { fail(String(setErr.message || setErr)); return; }
            if (wbDraft) Object.assign(wbDraft, patch);
            settings = Object.assign({}, settings, patch);
            if (done) done();
          });
        });
      } catch (e) { fail(String((e && e.message) || e)); }
    };
    if (G.XAM.settings && G.XAM.settings.saveSettings) G.XAM.settings.saveSettings(patch, finish);
    else { saveSettings(); finish(); }
  }
  function renderPatrolSettings() {
    if (!patrolOpen || !patrolDraft || !root) return;
    if (!patrolPortal || !patrolPortal.isConnected) {
      patrolPortal = document.createElement('div');
      patrolPortal.className = 'xwb-patrol-portal';
      document.body.appendChild(patrolPortal); lockScroll('patrol');
    }
    const d = patrolDraft;
    const voiceChip = (handle, name, avatar) => {
      const on = String(d.replyReviewVoiceHandle || '') === String(handle || '');
      const ava = avatar && C.safeHttpsUrl(avatar)
        ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(avatar)) + '" alt="">'
        : '<i>' + esc(C.firstGrapheme(String(name || handle || t('我'))).toUpperCase()) + '</i>';
      return '<button type="button" class="xwb-patrol-voice' + (on ? ' on' : '') + '" data-patrol="voice" data-v="' + esc(handle) + '" aria-pressed="' + on + '"' + (handle ? ' title="@' + esc(handle) + '"' : '') + '>' + // 商店版 view.js:4773/4786 分身 chip aria-pressed
        ava + '<span>' + esc(name || ('@' + handle)) + '</span></button>';
    };
    const benchList = (benchState && Array.isArray(benchState.list) && benchState.list.length)
      ? benchState.list : benchmarks;
    let voices = voiceChip('', L3('我的风格', 'My Voice', '自分のスタイル'), account && account.avatar); // 商店版 view.js:4775 cp-v-name
    const seen = new Set();
    for (const b of benchList || []) {
      const h = String(b && b.handle || '').replace(/^@+/, '').toLowerCase();
      if (!h || seen.has(h)) continue;
      seen.add(h);
      voices += voiceChip(h, b.name || h, b.avatar);
      if (seen.size >= 8) break;
    }
    if (d.replyReviewVoiceHandle && !seen.has(d.replyReviewVoiceHandle)) {
      voices += voiceChip(d.replyReviewVoiceHandle, d.replyReviewVoiceHandle, '');
    }
    const blHandle = (e) => String(typeof e === 'string' ? e : (e && e.handle) || '').replace(/^@+/, '').toLowerCase();
    const blReason = (e) => e && typeof e === 'object' && e.reason
      ? t(e.reason === 'bot' ? 'AI 机器人' : e.reason === 'spam' ? '广告引流' : '不再回复') : '';
    const blChips = patrolBlacklist.length
      ? '<div class="xwb-patrol-blchips">' + patrolBlacklist.map((e) => { const h = blHandle(e); const rs = blReason(e);
          return '<span><b>@' + esc(h) + '</b>' + (rs ? '<em>' + esc(rs) + '</em>' : '') +
          '<button type="button" data-patrol="bl-remove" data-v="' + esc(h) + '" title="' + esc(L3('移出黑名单', 'Remove' /* 商店版 view.js:6310 */, 'ブロックリストから外す')) + '" aria-label="' + esc(L3('移出黑名单', 'Remove', 'ブロックリストから外す')) + '">×</button></span>'; }).join('') + '</div>'
      : '';
    patrolPortal.innerHTML =
      '<div class="xwb-patrol-backdrop" data-patrol="backdrop">' +
      '<section class="xwb-patrol-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('评论区巡检设置')) + '">' +
      '<header><span class="xwb-patrol-mascot" aria-hidden="true">' + (Sprite.MASCOT_MINI_SVG || Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
      '<div><b>' + esc(t('评论区巡检设置')) + '</b><span>' + esc(t('调整未回复回看时间、单批起草数与免回复黑名单')) + '</span></div>' +
      '<button type="button" class="xwb-patrol-x" data-patrol="close" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">✕</button></header>' + // 商店版 view.js:6337 关闭 ✕
      '<div class="xwb-patrol-body">' +
      '<div class="xwb-patrol-label">' + esc(t('未回复时间范围')) + '</div>' +
      patrolSeg('replyReviewWindowHours', [[12, '12 小时'], [24, '24 小时'], [48, '48 小时'], [72, '72 小时'], [168, '7 天']]) +
      '<div class="xwb-patrol-label">' + esc(t('每次生成卡片数')) + '</div>' +
      patrolSeg('replyReviewBatchLimit', [[3, '3 条'], [5, '5 条'], [8, '8 条'], [10, '10 条']]) +
      '<div class="xwb-patrol-label">' + esc(t('巡检提醒频率')) + '</div>' +
      patrolSeg('replyReviewFreq', [['high', '高频（间隔 30 分钟）'], ['normal', '正常（间隔 1 小时）'], ['low', '低打扰（间隔 4 小时）']]) +
      '<div class="xwb-patrol-label xwb-patrol-label-row"><span>' + esc(t('回复风格分身')) + '</span>' +
      '<button type="button" class="xwb-patrol-temp" data-patrol="voice-temp">+ ' + esc(t('临时 @账号')) + '</button></div>' +
      '<div class="xwb-patrol-voices">' + voices + '</div>' +
      '<div class="xwb-patrol-blbox"><b>' + esc(t('免回复黑名单')) + ' (' + patrolBlacklist.length + ')</b>' +
      // 商店版 view.js:6314：空态文案只在无拉黑账号时显示，有 chips 不再叠加
      (patrolBlacklist.length ? '' : '<span>' + esc(L3('暂无拉黑账号；审查卡片点「不再回复」或下方添加都会自动过滤', 'No blocked accounts yet. Blocked bots and spam accounts are skipped automatically.', 'ブロック済みアカウントなし。審査カードの「返信しない」や下の追加で自動除外')) + '</span>') + blChips +
      '<div class="xwb-patrol-blrow"><input id="xwbPatrolBlInput" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(t('输入 @handle 加入不再回复名单')) + '" aria-label="' + esc(t('输入 @handle 加入不再回复名单')) + '">' +
      '<button type="button" data-patrol="bl-add">' + esc(t('拉黑')) + '</button></div></div>' +
      '</div>' +
      '<footer><button type="button" class="xwb-patrol-run" data-patrol="run">' + esc(L3('立即巡检 →', 'Scan now →' /* 商店版 view.js:6362 */, '今すぐ巡回 →')) + '</button>' +
      '<span></span><button type="button" class="xwb-patrol-done" data-patrol="done">' + esc(t('完成')) + '</button></footer>' +
      '</section></div>';
    patrolPortal.querySelectorAll('[data-patrol]').forEach((el) => el.addEventListener('click', (ev) => {
      if (ev.isTrusted === false && !portalSyntheticOk) return; // body 级 light DOM：合成 click 不保存巡检设置/不立即巡检/不拉黑
      const act = el.getAttribute('data-patrol');
      const v = el.getAttribute('data-v') || '';
      if (act === 'backdrop') { if (ev.target === el) closePatrolSettings(); return; }
      if (act === 'close') { closePatrolSettings(); return; }
      if (act === 'replyReviewWindowHours' || act === 'replyReviewBatchLimit') { patrolDraft[act] = Number(v); renderPatrolSettings(); return; }
      if (act === 'replyReviewFreq') { patrolDraft.replyReviewFreq = v === 'high' || v === 'low' ? v : 'normal'; renderPatrolSettings(); return; }
      if (act === 'voice') { patrolDraft.replyReviewVoiceHandle = v; renderPatrolSettings(); return; }
      if (act === 'voice-temp') {
        const raw = window.prompt(t('输入临时分身 @handle'));
        const h = String(raw || '').trim().replace(/^@+/, '').toLowerCase();
        if (!/^[a-z0-9_]{1,15}$/.test(h)) { if (raw) showFlash(t('账号格式不对')); return; }
        patrolDraft.replyReviewVoiceHandle = h;
        addBenchmarkHandle(h);
        renderPatrolSettings();
        return;
      }
      if (act === 'bl-add') {
        const inp = patrolPortal.querySelector('#xwbPatrolBlInput');
        const h = String(inp && inp.value || '').trim().replace(/^@+/, '').toLowerCase();
        if (!/^[a-z0-9_]{1,15}$/.test(h)) { showFlash(t('账号格式不对')); return; }
        if (!patrolBlacklist.some((e) => String(typeof e === 'string' ? e : (e && e.handle) || '').replace(/^@+/, '').toLowerCase() === h)) patrolBlacklist.push(h);
        renderPatrolSettings();
        return;
      }
      if (act === 'bl-remove') { patrolBlacklist = patrolBlacklist.filter((x) => String(typeof x === 'string' ? x : (x && x.handle) || '').replace(/^@+/, '').toLowerCase() !== v); renderPatrolSettings(); return; }
      if (act === 'done') { savePatrolSettings((err) => { if (err) return; closePatrolSettings(); showFlash(t('设置已保存')); }); return; }
      if (act === 'run') {
        savePatrolSettings((err) => { if (err) return;
          closePatrolSettings();
          wbSetOpen = false; wbDraft = null; render();
          const RV = G.XAM && G.XAM.replyReview;
          if (RV && typeof RV.scanNow === 'function') RV.scanNow();
          else if (RV && typeof RV.run === 'function') RV.run();
        });
      }
    }));
    const blInput = patrolPortal.querySelector('#xwbPatrolBlInput');
    if (blInput) blInput.addEventListener('keydown', (e) => {
      if (C.isImeEvent(e)) return;
      if (e.key === 'Enter' && e.isTrusted !== false) {
        const btn = patrolPortal.querySelector('[data-patrol="bl-add"]');
        if (btn) { portalSyntheticOk = true; btn.click(); portalSyntheticOk = false; }
      }
    });
  }

  /* 流速徽章骨架预览（商店版 view.js set-vel-stage + styles.js 逐值移植）：
   * 开关关时 live 徽章淡出缩放、三档示例降透明灰度（原版 :has 未勾选口径）。 */
  function velStageHtml(on) {
    const vm = Sprite.VELOCITY_MASCOT_SVGS || {};
    const pill = (cls, svg, txt, extra) => '<span class="xwb-vel-pill ' + cls + (extra || '') + '">' + (svg || '') + '<span class="xwb-vel-num">' + txt + '</span></span>';
    return '<div class="xwb-set-vel-stage' + (on ? '' : ' is-off') + '" aria-hidden="true">' +
      '<div class="xwb-set-vel-mock"><span class="xwb-set-vel-ava"></span><div class="xwb-set-vel-body">' +
      '<div class="xwb-set-vel-head"><span class="xwb-set-vel-bar w-name"></span><span class="xwb-set-vel-bar w-meta"></span>' +
      '<span class="xwb-set-vel-slot">' + pill('vel-rising', vm.surging, '2.8k/h', ' xwb-set-vel-live') +
      '<span class="xwb-set-vel-dots"><i></i><i></i><i></i></span></span></div>' +
      '<div class="xwb-set-vel-lines"><span class="xwb-set-vel-bar w-l1"></span><span class="xwb-set-vel-bar w-l2"></span></div>' +
      '<div class="xwb-set-vel-acts"><span class="xwb-set-vel-act"></span><span class="xwb-set-vel-act"></span><span class="xwb-set-vel-act"></span><span class="xwb-set-vel-act"></span></div>' +
      '</div></div>' +
      '<div class="xwb-set-vel-tiers">' + pill('vel-calm', vm.sprout, '&lt;1k/h') + pill('vel-rising', vm.surging, '1k–10k/h') + pill('vel-hot', vm.viral, '10k+/h') + '</div></div>';
  }
  /* 版本号点击复制（对齐 XGuru 0.1.24 view.js renderVersionBtn + main.js
   * copy-version：底栏 + 设置页，复制后「已复制」1600ms，失败不假装成功） */
  let versionCopied = false, versionCopiedTimer = 0;
  function extVersion() {
    try { return String(chrome.runtime.getManifest().version || '').trim().replace(/^v/i, ''); } catch (e) { return ''; } // 商店版 view.js:656-666 trim+去 v/V
  }
  // 商店版 voice-avatars.js:52-58 options：形象钮 title/aria-label 为本地化形状名、aria-pressed 标选中
  function voiceLookLabel(lk) {
    const names = { cloud: ['云朵', 'Cloud', '雲'], sprout: ['嫩芽', 'Sprout', '芽'], scholar: ['学者', 'Scholar', '学者'],
      cat: ['小猫', 'Kitten', '子猫'], phones: ['耳机', 'Headphones', 'ヘッドホン'], bolt: ['闪电', 'Bolt', '稲妻'],
      artist: ['画家', 'Artist', '画家'], orbit: ['星球', 'Orbit', '惑星'], flower: ['小花', 'Blossom', '花'],
      wizard: ['魔法师', 'Wizard', '魔法使い'] };
    const n = names[lk && lk.shape] || [lk && lk.id, lk && lk.id, lk && lk.id];
    return L3(n[0], n[1], n[2]);
  }
  function versionBtnHtml(cls) {
    const ver = extVersion();
    if (!ver) return '';
    const label = 'v' + ver;
    const title = L3('插件版本 ' + label + '，点击复制', 'Extension ' + label + ' — click to copy', '拡張機能 ' + label + ' — クリックでコピー');
    return '<button type="button" class="' + cls + (versionCopied ? ' is-copied' : '') + '" data-act="copy-version" data-v="' + esc(label) +
      '" title="' + esc(title) + '" aria-label="' + esc(title) + '">' +
      esc(versionCopied ? L3('已复制', 'Copied', 'コピーしました') : label) + '</button>';
  }
  function paintVersionBtns() {
    if (!root) return;
    root.querySelectorAll('[data-act="copy-version"],[data-act="open-update-peek"]').forEach((b) => {
      const label = b.getAttribute('data-v') || '';
      b.classList.toggle('is-copied', versionCopied && !b.classList.contains('has-update'));
      if (b.classList.contains('has-update')) { paintUpdateBadgeBtn(b, label); return; }
      b.textContent = versionCopied ? L3('已复制', 'Copied', 'コピーしました') : label;
    });
  }
  function copyVersion(label) {
    const done = () => {
      versionCopied = true; paintVersionBtns();
      clearTimeout(versionCopiedTimer);
      versionCopiedTimer = setTimeout(() => { versionCopied = false; paintVersionBtns(); }, 1600);
    };
    try { navigator.clipboard.writeText(label).then(done, () => showFlash(t('复制失败，请手动选中复制'))); }
    catch (e) { showFlash(t('复制失败，请手动选中复制')); }
  }
  /* 版本更新提示系统（对齐 XGuru 商店版 0.1.26 main.js
   * writeUpdateState/ensureUpdateController/resolveCurrentUpdate/
   * syncUpdateBadgeFlag/syncUpdatePeek/open-update-peek，逻辑照搬；
   * 适配：ui.*→模块变量、V.extVersion→extVersion、sendRuntimeMessage→
   * chrome.runtime.sendMessage、renderSoon→render、isDark→data-xam-theme、
   * 隐藏条件 copilot/replyGuard/celebrate/exposure/onboard/showSettings/
   * showPro→咱们 wbSetOpen/wbMemberOpen/analysisOpen/collapsed/root.hidden） */
  const updateStateApi = () => (G.XAM && G.XAM.updateState) || null;
  const updatePeekApi = () => (G.XAM && G.XAM.updatePeek) || null;
  function writeUpdateState(nextState) {
    const US = updateStateApi();
    if (!US || !nextState) return;
    updateRaw = nextState;
    try { chrome.storage.local.set({ [US.STORAGE_KEY]: nextState }); } catch (e) {}
    syncUpdatePeek();
    render();
  }
  function ensureUpdateController() {
    const US = updateStateApi(); const UP = updatePeekApi();
    if (updateCtrl || !UP || !US) return updateCtrl;
    updateCtrl = UP.createController({
      onToggleExpand(expanded) {
        updateForceCard = false;
        writeUpdateState(US.applySetExpanded(updateRaw, expanded, Date.now()));
      },
      onPrimary(data) {
        updateForceCard = false;
        if (data.status === 'ready') {
          try { chrome.runtime.sendMessage({ type: 'xam:update-reload' }, () => void chrome.runtime.lastError); } catch (e) {}
          return;
        }
        if (data.status === 'upgraded') {
          writeUpdateState(US.applyAcknowledgeUpgraded(updateRaw, data.latestVersion, Date.now()));
          return;
        }
        if (data.actionUrl) {
          try { window.open(data.actionUrl, '_blank', 'noopener'); } catch (e) {}
        }
        writeUpdateState(US.applySnooze(updateRaw, Date.now()));
      },
      onSnooze() {
        updateForceCard = false;
        writeUpdateState(US.applySnooze(updateRaw, Date.now()));
      },
      onIgnore(data) {
        updateForceCard = false;
        writeUpdateState(US.applyIgnore(updateRaw, data.latestVersion, Date.now()));
      },
    });
    return updateCtrl;
  }
  function resolveCurrentUpdate() {
    const US = updateStateApi();
    if (!US || !updateRaw) return null;
    const resolved = US.resolveVisibleUpdate(updateRaw, extVersion(), Date.now(), lang());
    if (!resolved) { updateForceCard = false; return null; }
    if (updateForceCard) return Object.assign({}, resolved, { displayMode: 'card' });
    return resolved;
  }
  // 原版 view.js foot-ver has-update：底栏版本号带蓝点、点击开更新卡
  function paintUpdateBadgeBtn(b, label) {
    const tip = L3('查看版本更新', 'View extension update', 'バージョン更新を見る');
    b.classList.add('has-update'); b.classList.remove('is-copied'); // 商店版 view.js:671-676 更新态钮不带复制态
    b.setAttribute('data-act', 'open-update-peek');
    b.title = tip; b.setAttribute('aria-label', tip);
    b.innerHTML = '<span>' + esc(label) + '</span><span class="xwb-foot-ver-dot" aria-hidden="true"></span>';
  }
  function paintUpdateBadge() {
    if (!root) return;
    const b = root.querySelector('.xwb-foot-ver');
    if (!b) return;
    const label = b.getAttribute('data-v') || ('v' + extVersion());
    if (updateBadge) { paintUpdateBadgeBtn(b, label); return; }
    if (b.classList.contains('has-update')) {
      b.classList.remove('has-update');
      b.setAttribute('data-act', 'copy-version');
      const title = L3('插件版本 ' + label + '，点击复制', 'Extension ' + label + ' — click to copy', '拡張機能 ' + label + ' — クリックでコピー');
      b.title = title; b.setAttribute('aria-label', title);
      b.classList.toggle('is-copied', versionCopied);
      b.textContent = versionCopied ? L3('已复制', 'Copied', 'コピーしました') : label;
    }
  }
  function syncUpdateBadgeFlag() {
    updateBadge = Boolean(resolveCurrentUpdate());
    paintUpdateBadge();
  }
  function syncUpdatePeek() {
    const ctrl = ensureUpdateController();
    if (!ctrl) return;
    const resolved = resolveCurrentUpdate();
    updateBadge = Boolean(resolved);
    paintUpdateBadge();
    if (!resolved || !root || !root.isConnected || root.hidden || collapsed ||
        wbSetOpen || wbMemberOpen || analysisOpen || patrolOpen || expPortal) {
      ctrl.hide();
      return;
    }
    ctrl.sync(resolved, {
      dark: document.documentElement.getAttribute('data-xam-theme') === 'dark',
      lang: lang(),
      hostEl: root,
    });
  }
  function openUpdatePeek() {
    const US = updateStateApi();
    const current = resolveCurrentUpdate();
    if (!US || !current) return;
    if (current.displayMode === 'card') {
      updateForceCard = false;
      writeUpdateState(US.applySetExpanded(updateRaw, false, Date.now()));
    } else {
      updateForceCard = true;
      writeUpdateState(US.applySetExpanded(updateRaw, true, Date.now()));
    }
  }
  // 扩展更新后旧内容脚本失联：弹刷新提示（原版 telemetry onInvalidated→
  // showReportFeedback('refresh')；咱们无遥测通道，改 1.2s 路由巡检顺带判定，
  // 文案/样式/位置在 update-peek.js showRefreshToast，品牌 X助手）
  function checkContextInvalidated() {
    if (refreshToastShown || !hadRuntimeId) return;
    const UP = updatePeekApi();
    if (!UP || !UP.contextInvalidated()) return;
    refreshToastShown = true;
    if (updateCtrl) updateCtrl.hide();
    UP.showRefreshToast({
      lang: lang(),
      dark: document.documentElement.getAttribute('data-xam-theme') === 'dark',
    });
  }
  // 商店版 view.js:180-195 fmtMuteUntil：今天/明天/月.日 + HH:MM（本地时区近似原版 CUR_TZ）
  function muteUntilLabel(ms) {
    const d = new Date(ms), now = new Date();
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const dayKey = (x) => x.getFullYear() + '-' + x.getMonth() + '-' + x.getDate();
    const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
    if (dayKey(d) === dayKey(now)) return L3('今天 ' + hm, 'today ' + hm, '今日 ' + hm);
    if (dayKey(d) === dayKey(tomorrow)) return L3('明天 ' + hm, 'tomorrow ' + hm, '明日 ' + hm);
    return (d.getMonth() + 1) + '.' + d.getDate() + ' ' + hm;
  }
  function renderPanelSettings() {
    const d = wbDraft || {};
    const modeCard = (v, title, desc, dock) =>
      '<button type="button" class="xwb-set-mode' + (d.wbDisplayMode === v ? ' on' : '') + '" data-act="set-mode" data-v="' + v + '" aria-pressed="' + (d.wbDisplayMode === v) + '">' +
      (dock ? MODE_SVGS.sidebar : MODE_SVGS.float) +
      '<b>' + esc(t(title)) + '</b><span>' + esc(t(desc)) + '</span></button>';
    const langBtn = (v, label) => '<button type="button" class="xwb-set-seg' + (d.lang === v ? ' on' : '') +
      '" data-act="set-lang" data-v="' + v + '" aria-pressed="' + (d.lang === v) + '">' + esc(t(label)) + '</button>';
    let body = '';
    if (wbSetTab === 'general') {
      body =
        '<div class="xwb-set-label">' + esc(t('面板显示方式')) + '</div>' +
        '<div class="xwb-set-modes">' +
          modeCard('dock', '嵌入右侧栏', '融入页面，不遮挡内容', true) +
          modeCard('float', '悬浮弹窗', '右下角悬浮，自由拖动', false) +
        '</div>' +
        '<div class="xwb-set-label">' + esc(t('语言')) + '</div>' +
        '<div class="xwb-set-segs xwb-lang-segs">' + langBtn('auto', '跟随浏览器') + langBtn('zh', '简体中文') + langBtn('en', 'English') + langBtn('ja', '日本語') + '</div>' +
        '<div class="xwb-set-label">' + esc(t('统计时区')) + '</div>' +
        tzPickerHtml() +
        '<div class="xwb-set-note">' + esc(t('用于今日实时、发帖时段与每日重置')) + '</div>' +
        setToggle('showHeat', '推文流速徽章', '在推文旁显示实时曝光流速与小精灵爆款拆解') +
        velStageHtml(!!d.showHeat) +
        setToggle('feedViewsCount', '推文浏览量', '新版 X 未显示浏览量时，在底部操作栏用数据小精灵补全阅读量') +
        setToggle('earnAutoSync', '自动同步', '每隔一段时间自动同步曝光与收益') +
        '<div class="xwb-set-label">' + esc(t('自动同步间隔')) + '</div>' +
        '<div class="xwb-set-segs">' + [3, 5, 10, 15, 30].map((n) =>
          '<button type="button" class="xwb-set-seg' + (d.earnSyncIntervalMin === n ? ' on' : '') + '" data-act="set-syncmin" data-v="' + n + '" aria-pressed="' + (d.earnSyncIntervalMin === n) + '">' + n + ' ' + esc(t('分钟')) + '</button>').join('') + '</div>' +
        '<div class="xwb-set-note">' + esc(t('每隔一段时间自动同步曝光与收益，默认 3 分钟')) + '</div>' +
        setToggle('hotAutoSync', '热点自动刷新', '每隔一段时间自动刷新热点') +
        '<div class="xwb-set-label">' + esc(t('热点自动刷新间隔')) + '</div>' +
        '<div class="xwb-set-segs">' + [5, 10, 15, 30].map((n) =>
          '<button type="button" class="xwb-set-seg' + (d.hotSyncIntervalMin === n ? ' on' : '') + '" data-act="set-hotmin" data-v="' + n + '" aria-pressed="' + (d.hotSyncIntervalMin === n) + '">' + n + ' ' + esc(t('分钟')) + '</button>').join('') + '</div>' +
        '<div class="xwb-set-note">' + esc(t('每隔一段时间自动刷新热点，默认 15 分钟')) + '</div>' +
        '<div class="xwb-set-cards">' +
          // 商店版 view.js:3332/3458-3464：导出后卡片 done 态、说明换 exportNote、右侧「已导出 ✓」（失败不 done）
          '<button type="button" class="xwb-diag-card' + (diagExportNote && !diagExportFailed ? ' done' : '') + '" data-act="diag-export"><span class="xwb-diag-ic" aria-hidden="true">' + ic('log') + '</span>' +
          '<span class="xwb-diag-txt"><b>' + esc(t('导出日志')) + '</b><span>' + esc(diagExportNote || t('含账号信息，分享前请检查')) + '</span></span>' +
          '<span class="xwb-diag-go">' + esc(diagExportNote && !diagExportFailed ? L3('已导出 ✓', 'Exported ✓', 'エクスポート済み ✓') : t('导出 JSON')) + '</span></button>' +
          '<a class="xwb-rate-card" href="' + esc(reviewUrl()) + '" target="_blank" rel="noopener"><span class="xwb-rate-stars" aria-hidden="true">★★★★★</span>' +
          '<span class="xwb-rate-txt"><b>' + esc(t('给个五星好评')) + '</b><span>' + esc(t('支持作者持续更新')) + '</span></span>' +
          '<span class="xwb-rate-go">' + esc(t('去评价 →')) + '</span></a></div>' +
        '<button type="button" class="xwb-set-full" data-act="set-full">' + esc(t('打开完整设置')) + ' ↗</button>';
    } else {
      const engCard = (v, title, desc, mascot) =>
        '<button type="button" class="xwb-set-engine' + (d.aiEngineMode === v ? ' on' : '') + '" data-act="set-engine" data-v="' + v + '" aria-pressed="' + (d.aiEngineMode === v) + '">' +
        '<span class="xwb-set-engmascot" aria-hidden="true">' + mascot + '</span><b>' + esc(t(title)) + '</b><span>' + esc(t(desc)) + '</span></button>';
      const eng = Sprite.ENGINE_MASCOT_SVGS || {};
      body =
        '<div class="xwb-set-persona-card">' +
          '<div class="xwb-set-persona-hd"><span class="xwb-set-persona-icon" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || Sprite.MASCOT_MINI_SVG || '') + '</span>' +
          '<span class="xwb-set-persona-meta"><b>' + esc(t('小精灵设定')) + '</b><span>' + esc(t('创作小精灵将严格遵循自定义的创作设定要求')) + '</span></span></div>' +
          '<textarea id="xwbSetPersona" class="xwb-set-style" rows="3" maxlength="2500" placeholder="' + esc(t('例如：口语化短句、每段不超过 2 句、少用破折号、多讲实操细节、结尾加一句开放提问…')) + '" aria-label="' + esc(t('例如：口语化短句、每段不超过 2 句、少用破折号、多讲实操细节、结尾加一句开放提问…')) + '">' + esc(d.persona || '') + '</textarea>' +
        '</div>' +
        // 商店版 view.js:46,3342-3352 autoPeekHint 四态：免打扰/低频/开启/关闭
        setToggle('aiSpriteQuotes', '小精灵自动弹出', (d.mutedUntil && d.mutedUntil > Date.now() && d.aiSpriteQuotes)
          ? L3('已免打扰至 ' + muteUntilLabel(d.mutedUntil) + '，开启后立即恢复', 'Muted until ' + muteUntilLabel(d.mutedUntil) + ' — turn on to resume', muteUntilLabel(d.mutedUntil) + ' までミュート中')
          : !d.aiSpriteQuotes ? L3('已关闭自动弹出，仍可从热点或推文旁打开', 'Auto-pop off — still available from Hot or tweets', '自動表示オフ。ホットや投稿から開けます')
          : d.aiSpritePeekFreq === 'low' ? L3('已调低频次（每天最多 1 次，仅大爆点提醒）', 'Low frequency (max 1/day, major hits only)', '低頻度（1日最大1回）')
          : L3('数据变化时提醒你，发现高匹配热点时主动探头递稿', 'Show metric changes and draft ideas for relevant hot posts', 'データ変化と高マッチのホット投稿をお知らせ')) +
        '<div class="xwb-set-peeknums">' +
          '<label><span>' + esc(t('弹出冷却（分钟）')) + '</span><input id="xwbSetPeekCooldown" type="number" min="5" max="1440" step="5" value="' + (d.aiSpritePeekCooldownMin || 45) + '"></label>' +
          '<label><span>' + esc(t('每天最多弹出（次）')) + '</span><input id="xwbSetPeekDailyMax" type="number" min="1" max="50" step="1" value="' + (d.aiSpritePeekDailyMax || 5) + '"></label>' +
        '</div>' +
        '<div class="xwb-set-note">' + esc(t('默认冷却 45 分钟、每天最多 5 次；低频档仍至少冷却 3 小时、每天至多 1 次')) + '</div>' +
        (d.mutedUntil && d.mutedUntil > Date.now()
          ? '<div class="xwb-set-note">' + esc(t('自动弹出已免打扰至')) + ' ' + esc(muteUntilLabel(d.mutedUntil)) + // 商店版 view.js:180-195 fmtMuteUntil 今天/明天/日期
            ' <button type="button" class="xwb-patrol-more" data-act="set-unmute">' + esc(t('立即恢复')) + '</button></div>' : '') +
        (d.aiSpriteQuotes && d.aiSpritePeekFreq === 'low' && !(d.mutedUntil && d.mutedUntil > Date.now())
          ? '<div class="xwb-set-note">' + esc(L3('当前为低打扰频率', 'Low-frequency mode active', '低頻度モード')) + ' <button type="button" class="xwb-patrol-more" data-act="set-peek-normal">' + esc(L3('恢复正常频率', 'Restore normal', '通常の頻度に戻す')) + '</button></div>' : '') + // 商店版 view.js:3489 仅开启且未免打扰时显、按钮英文 Restore normal
        setToggle('aiSpriteTweetEntry', '推文旁快捷入口', '在推文、文章和评论旁显示创作入口') +
        '<div class="xwb-set-row"><div class="xwb-set-rowmeta"><b>' + esc(t('评论区自动巡检')) + ' <button type="button" class="xwb-patrol-more" data-act="patrol-more">' + esc(t('更多设置')) + '</button></b>' +
        '<span>' + esc(!d.replyReviewAuto ? L3('已关闭自动巡检，仍可从顶栏随时手动开启审查', 'Auto-scan off — still available from the header button', '自動巡回オフ。ヘッダーから手動で開けます') : t(d.replyReviewFreq === 'high' ? '巡检提醒至少间隔 30 分钟' : d.replyReviewFreq === 'low' ? '巡检提醒至少间隔 4 小时' : '发现未回复新评论时批量起草并提醒审查')) + '</span></div>' + // 商店版 view.js:3354-3372 rgHint 关态
        '<button type="button" class="xwb-switch' + (d.replyReviewAuto ? ' on' : '') + '" data-act="set-toggle" data-v="replyReviewAuto" role="switch" aria-checked="' + !!d.replyReviewAuto + '" aria-label="' + esc(t('评论区自动巡检')) + '"><i></i></button></div>' +
        (d.replyReviewAuto && d.replyReviewFreq !== 'normal'
          ? '<div class="xwb-set-note">' + esc(t(d.replyReviewFreq === 'high' ? '当前为高频巡检' : '当前为低打扰巡检频率')) + ' <button type="button" class="xwb-patrol-more" data-act="set-rg-freq-normal">' + esc(L3('恢复正常频率', 'Restore normal', '通常の頻度に戻す')) + '</button></div>' : '') + // 商店版 view.js:3513
        '<div class="xwb-set-label">' + esc(t('AI 模型 · 全局大脑')) + ' <span class="xwb-set-lbl-sub">' + esc(t('写稿、拆解、公式与评论巡检共用')) + '</span></div>' +
        '<div class="xwb-set-engines">' +
          engCard('grok', 'X Grok', '免费', eng.grok || '') +
          engCard('pro', L3('Pro 云端', 'Pro Cloud', 'Pro クラウド'), '官方托管', eng.pro || '') +
          engCard('custom', '自定义 API', '使用你配置的 Key', eng.custom || '') +
        '</div>' +
        (d.aiEngineMode === 'grok' ? grokQuotaBoxHtml() : '') +
        (d.aiEngineMode === 'pro' ? proEngineBoxHtml() : '') +
        '<div class="xwb-set-note">' + esc(L3('切换模型后保存生效；Grok 免费走你的 X 登录态，Pro 云端需开通会员，自定义 API 用你自己的 Key', 'Save to apply. Grok is free via your X login; Pro Cloud needs membership; Custom API uses your key', '保存で適用。Grok は X ログインで無料、Pro クラウドは会員制、カスタム API は自前キー')) + '</div>' +
        '<div class="xwb-set-label">' + esc(t('小精灵回复风格设置')) + '</div>' +
        '<textarea id="xwbSetReplyStyle" class="xwb-set-style" rows="5" placeholder="' + esc(t('留空使用默认回复风格模板')) + '" aria-label="' + esc(t('留空使用默认回复风格模板')) + '">' + esc(d.aiSpriteReplyStyle || '') + '</textarea>' +
        '<div class="xwb-set-note">' + esc(t('评论巡查起草回复时使用，保存后生效')) + '</div>' +
        '<button type="button" class="xwb-set-full" data-act="set-full">' + esc(t('打开完整设置')) + ' ↗</button>';
    }
    return '<div class="xwb-set">' +
      '<div class="xwb-set-head"><button type="button" class="xwb-set-back" data-act="set-back">' + ic('back') + ' ' + esc(t('返回')) + '</button>' + versionBtnHtml('xwb-set-ver') + '</div>' +
      '<div class="xwb-set-tabs" role="tablist" aria-label="' + esc(L3('设置分类', 'Settings category', '設定カテゴリ')) + '">' + // 商店版 view.js:3369-3371
        '<button type="button" class="xwb-set-tab' + (wbSetTab === 'general' ? ' on' : '') + '" data-act="set-tab" data-v="general" role="tab" aria-selected="' + (wbSetTab === 'general') + '">' + ic('sliders') + ' ' + esc(t('通用设置')) + '</button>' +
        '<button type="button" class="xwb-set-tab' + (wbSetTab === 'sprite' ? ' on' : '') + '" data-act="set-tab" data-v="sprite" role="tab" aria-selected="' + (wbSetTab === 'sprite') + '">' + ic('sparkle') + ' ' + esc(t('小精灵设置')) + '</button>' +
      '</div>' + body +
      '<div class="xwb-set-note">' + esc(t('清空数据将删除全部本地数据（收益/热点/对标/设置/注册许可），与原版一致')) + '</div>' +
      '<div class="xwb-set-foot">' +
        '<button type="button" class="xwb-set-clear' + (wbClearArm ? ' arm' : '') + '" data-act="set-clear">' +
          esc(t(wbClearArm ? '确认清空？' : '清空数据')) + '</button>' +
        '<span class="xwb-set-footsp"></span>' +
        '<button type="button" class="xwb-set-cancel" data-act="set-cancel">' + esc(t('取消')) + '</button>' +
        '<button type="button" class="xwb-set-save" data-act="set-save">' + esc(t('保存')) + '</button>' +
      '</div></div>';
  }

  let lastBodyHtml = '', renderRetryT = 0;
  function render() {
    saveUiPrefs();
    if (!root) return;
    // 输入聚焦保护：打字时定时重绘会丢内容与焦点，推迟到失焦后补绘
    const ae = document.activeElement;
    if (ae && root.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) {
      clearTimeout(renderRetryT); renderRetryT = setTimeout(render, 900); return;
    }
    const body = $('xwbBody');
    if (!body) return;
    syncUpdateBadgeFlag();
    const keepScroll = body.scrollTop;
    root.classList.toggle('xwb-settings-open', wbSetOpen || wbMemberOpen);
    const setupBtn = $('xwbSetup');
    if (setupBtn) { const lb = wbSetOpen ? L3('返回面板', 'Back to panel', 'パネルに戻る') : t('设置'); setupBtn.title = lb; setupBtn.setAttribute('aria-label', lb); setupBtn.classList.toggle('active', !!wbSetOpen); setupBtn.setAttribute('aria-pressed', String(!!wbSetOpen)); } // 商店版 view.js render head：设置打开 icon-btn active
    // 商店版 view.js:5623-5640 renderPanelActions：analyticsLocked 只留立即同步；
    // 分享数据须已有概览或累计收益才出现。
    // 商店版 view.js:5592-5623 renderAccountBar：两数皆未知整栏不渲染，单数未知只藏该项（0 照显）
    const inSubView = !!(wbSetOpen || wbMemberOpen); // 商店版 view.js:5647/5711-5740 inSubView
    const lockedForChrome = isAnalyticsLocked(earnings || {});
    { const folKnown = account && Number(account.followers) > 0; // 咱们 0=未知占位
      const vfKnown = account && Number(account.verifiedFollowers) > 0;
      // 商店版 view.js:5711-5712 showTabs=!inSubView&&!analyticsLocked，acctBar/tabsBar 同门；
      // 5740 inSubView 不渲染 panelActions。咱们 shell 常驻，渲染层显隐对齐（不改 CSS 区）。
      const bar = $('xwbAcctBar'); if (bar) bar.hidden = inSubView || lockedForChrome || (!folKnown && !vfKnown);
      const fs = $('xwbFolStat'); if (fs) fs.hidden = !folKnown;
      const vs = $('xwbVfStat'); if (vs) vs.hidden = !vfKnown;
      const dt = $('xwbAcctDot'); if (dt) dt.hidden = !(folKnown && vfKnown); }
    const actShare = $('xwbShare'), actReply = $('xwbReply');
    const lockedNow = lockedForChrome;
    const headActions = $('xwbHeadActions');
    if (headActions) headActions.style.display = inSubView ? 'none' : '';
    const tabsEl = $('xwbTabs');
    if (tabsEl) tabsEl.style.display = (inSubView || lockedNow) ? 'none' : '';
    if (actShare) actShare.hidden = lockedNow || !((earnings && earnings.dailyRows && earnings.dailyRows.length) || (earnings && earnings.total != null)); // 商店版 view.js:5628 total!=null（含 0）即显分享
    if (actReply) actReply.hidden = lockedNow;
    const shareBannerEl = $('xwbShareBanner');
    if (shareBannerEl) {
      // 对齐原版：分享横幅固定在数据页签正下方，Pro 账号同样显示（此前对 Pro 隐藏，用户看不到）
      shareBannerEl.hidden = !(tab === 'me' && !wbSetOpen && !wbMemberOpen && !lockedNow); // 商店版 view.js:5711 锁定态无页签，分享入口随页签不出现
    }
    const html = wbMemberOpen ? renderMembership()
      : wbSetOpen ? renderPanelSettings()
      : tab === 'me' ? renderMe()
      : tab === 'hot' ? renderHot()
      : tab === 'studio' ? renderStudio()
      : renderBench();
    if (html !== lastBodyHtml) { hideSpiritMenu(); hideTip();
      // 商店版 main.js:4933：重绘前捕获解读精灵飞行姿态，重绘后负延迟续接
      const previousInsight = readInsightMotion(body.querySelector('[data-insight]'));
      body.innerHTML = html; lastBodyHtml = html;
      syncInsightMotion(previousInsight, body.querySelector('[data-insight]'));
      // 商店版 main.js:4949：正文超 4 行标 is-long，截断 4 行且查看原帖定位右下
      body.querySelectorAll('.xwb-pick .xwb-pick-txt').forEach((el) => {
        const lh = parseFloat(getComputedStyle(el).lineHeight) || 18.85;
        if (el.offsetHeight > 4 * lh + 1) el.classList.add('xwb-is-long');
      });
      // 精灵动画相位续接：负延迟对齐墙钟，DOM 重建不把 idle 动效打回静止起点
      const sw = body.querySelector('.xwb-sprite-wrap');
      if (sw) sw.style.setProperty('--xh-t', '-' + ((Date.now() / 1000) % 3600).toFixed(2) + 's');
    }
    if (tab === 'hot' && !wbSetOpen && !wbMemberOpen) {
      // 热点页左下角：共 N 条热帖（原版 radar 页脚），同步中蓝点脉冲、有帖绿点、无帖灰点
      const hotTxt = L3('共 ' + hotTotalCount + ' 条热帖', hotTotalCount + (hotTotalCount === 1 ? ' post' : ' posts'), '計 ' + hotTotalCount + ' 件のホット投稿'); // 商店版 view.js:715 renderFoot radar 页脚
      setSyncText(hotTxt, hotTotalCount > 0, hotSyncing ? 'busy' : hotTotalCount > 0 ? 'ok' : 'off', hotTxt);
    } else if ($('xwbRefresh') && $('xwbRefresh').classList.contains('is-syncing')) {
      // 商店版 view.js:692-695 renderFoot syncing 态优先于同步时刻
      setSyncText(L3('正在同步…', 'Syncing…', '同期中…'), false, 'busy');
    } else if (syncNote) {
      // 商店版 view.js:692-695 renderFoot：syncing 之后 syncNote 优先于同步时刻
      setSyncText(syncNote, false, 'warn');
    } else {
      // 底栏同步状态照原版 view.js:689-710 renderFoot：两类都同步过按较早者算，
      // >30 分钟转 warn（灰点），从未同步显「尚未同步」；本地 savedAt 仅作无 ov/oc 时兜底。
      // 文案照原版：刚刚→「刚刚已同步」，英文只写 ago 时间（此前 ago+t('已同步') 拼出 just nowago）。
      const ov = C.num(earnMeta && earnMeta.overviewUpdatedAt), oc = C.num(earnMeta && earnMeta.updatedAt);
      const last = ov && oc ? Math.min(ov, oc) : (ov || oc || lastSyncAt);
      if (!last) setSyncText(t('尚未同步'), false, 'off');
      else {
        const agoTxt = C.ago(last, Date.now(), lang());
        const syncTxt = lang() === 'en' ? agoTxt
          : agoTxt === '刚刚' || agoTxt === 'たった今'
            ? L3('刚刚已同步', 'just now', 'たった今同期')
            : L3(agoTxt + '已同步', agoTxt, agoTxt + 'に同期'); // ja ago 已含「前」，后缀只补「に同期」
        setSyncText(syncTxt, Date.now() - last <= 30 * 60000,
          Date.now() - last <= 30 * 60000 ? 'ok' : 'warn');
      }
    }
    const hotNum = $('xwbHotNum'), benchNum = $('xwbBenchNum');
    if (hotNum) hotNum.textContent = C.tabBadge(radarItems.filter((x) => x && x.isHighMatch).length, tab === 'hot');
    if (benchNum) benchNum.textContent = C.tabBadge(((benchState && benchState.candidates) || []).length, tab === 'bench');
    if (body && keepScroll) body.scrollTop = keepScroll;
    bindBody();
    syncUpdatePeek();
    try { syncSpotlight(); } catch (e) {}
  }

  function lang() { try { return (G.XAM.I18n && G.XAM.I18n.getLang && G.XAM.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } }

  function trackLabel(track) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const t0 = BC && BC.PRESET_TRACKS && BC.PRESET_TRACKS.find((x) => x.id === track);
    if (!t0) return t('自定义');
    return t(t0.zh);
  }

  function polyPoints(vals, w, h, pad, max) {
    return vals.map((v, i) => {
      const x = pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
      const y = h - pad - (C.num(v) / Math.max(1, max)) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
  }

  // v1.9.187：占比曲线。蓝线=每日真实蓝V占比 share=impV/imp（0–25% 固定刻度），
  // 灰线=总曝光趋势（各自缩放仅作背景参考）。每个点带透明热区，悬停出当天明细。
  // 缺数据当天 share=null → 蓝线断开成多段，不给假 0。
  const SHARE_MAX = 0.25; // 占比刻度上限，与参考面板 25% 一致
  function shareRatio(s) { return Number.isFinite(s && s.share) ? s.share : null; }

  /**
   * v1.9.189：曲线只画当前收益周期的 14 天（cyc.from → cyc.toDisplay）。
   * buildEarnings() 给的是「最近 14 天」，而滑块日期标的是收益窗口，两者可能错位；
   * 若不过滤，就会在 12.02–12.15 的窗口里画出 11.29 的数据。
   * 过滤后重算前日/均值，保证悬停对比也只在本周期内。
   */
  function cycleSeries(all, cyc) {
    const list = Array.isArray(all) ? all : [];
    if (!cyc || !cyc.hasWindow || !cyc.from || !cyc.toDisplay) return list;
    const from = String(cyc.from).slice(0, 10);
    const to = String(cyc.toDisplay).slice(0, 10);
    const out = list.filter((s) => {
      const key = String(s && s.key || '').slice(0, 10);
      return key >= from && key <= to;
    }).map((s) => Object.assign({}, s));
    const vals = out.filter((s) => Number.isFinite(s.share)).map((s) => s.share);
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    out.forEach((s, i) => {
      s.prevShare = i > 0 ? out[i - 1].share : null;
      s.avgShare = avg;
    });
    return out;
  }

  /** 计算点坐标；vals[i] 可为 null（缺数据）。返回 {pts:[{x,y}|null]} */
  function chartPoints(vals, w, h, pad, max) {
    return vals.map((v, i) => {
      if (v == null) return null;
      const x = pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
      const y = h - pad - (Math.max(0, v) / Math.max(0.0001, max)) * (h - pad * 2);
      return { x, y };
    });
  }

  /** 平滑曲线路径（Catmull-Rom → 三次贝塞尔）；遇 null 断开成多段。 */
  function smoothPath(pts) {
    const segs = [];
    let cur = [];
    pts.forEach((p) => { if (p) cur.push(p); else { if (cur.length) segs.push(cur); cur = []; } });
    if (cur.length) segs.push(cur);
    return segs.map((seg) => {
      if (seg.length === 1) return 'M' + seg[0].x.toFixed(1) + ',' + seg[0].y.toFixed(1);
      let d = 'M' + seg[0].x.toFixed(1) + ',' + seg[0].y.toFixed(1);
      for (let i = 0; i < seg.length - 1; i++) {
        const p0 = seg[i - 1] || seg[i], p1 = seg[i], p2 = seg[i + 1], p3 = seg[i + 2] || p2;
        const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
        d += 'C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ',' + p2.y.toFixed(1);
      }
      return d;
    }).join(' ');
  }

  /** 面积填充路径（曲线下方到 baseline） */
  function areaPath(pts, h) {
    const segs = [];
    let cur = [];
    pts.forEach((p) => { if (p) cur.push(p); else { if (cur.length) segs.push(cur); cur = []; } });
    if (cur.length) segs.push(cur);
    return segs.map((seg) => {
      if (seg.length < 2) return '';
      const line = smoothPath(seg);
      return line + 'L' + seg[seg.length - 1].x.toFixed(1) + ',' + h + 'L' + seg[0].x.toFixed(1) + ',' + h + 'Z';
    }).join(' ');
  }

  function svgShare(series, verifiedOk, prevShareVals, weekRows) {
    if (!series.length) return '';
    // 原版 view.js:1159-1250 renderSinceWave 原值：W260 H44 PAD_T5 PAD_B41 X_PAD4，
    // yMax=max(20%, maxShare 向上取整到 5%)，总曝光归一化 maxImp*1.08，
    // 均值线=行业均值 10% 灰虚线（非真实日均值），平滑=cubicSmoothPath 中点贝塞尔。
    const W = 260, H = 44, PAD_T = 5, PAD_B = 41, X_PAD = 4, axisW = 26;
    const w = W + axisW, h = H, spanY = PAD_B - PAD_T, n = series.length;
    const shareVals = series.map((x) => verifiedOk && !x.pending ? shareRatio(x) : null);
    const prevVals = (Array.isArray(prevShareVals) ? prevShareVals : [])
      .map((v, i) => series[i] && series[i].pending ? null : v);
    const valid = shareVals.filter((v) => v != null);
    const priorValid = prevVals.filter((v) => v != null);
    const maxShare = Math.max(...valid, ...priorValid, 0.1);
    const yMax = Math.max(0.2, Math.ceil(maxShare * 20) / 20);
    const xAt = (i) => axisW + X_PAD + (n > 1 ? i / (n - 1) : 0) * (W - 2 * X_PAD);
    const pt = (v, i, scale) => v == null ? null : { x: xAt(i), y: PAD_B - (v / scale) * spanY };
    const sharePts = shareVals.map((v, i) => pt(v, i, yMax));
    const prevPts = prevVals.map((v, i) => pt(v, i, yMax));
    const totalVals = series.map((x) => x.pending ? null : C.num(x.views));
    const maxImp = Math.max(...totalVals.filter((v) => v != null), 0);
    const totalPts = maxImp > 0 ? totalVals.map((v, i) => pt(v, i, maxImp * 1.08)) : [];
    // 原版 cubicSmoothPath：控制点取相邻点中点 x（不外冲），与 Catmull-Rom 形态不同
    const cubic = (pts) => {
      let d = 'M ' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
      for (let i = 1; i < pts.length; i++) {
        const mx = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
        d += ' C ' + mx + ',' + pts[i - 1].y.toFixed(1) + ' ' + mx + ',' + pts[i].y.toFixed(1) +
          ' ' + pts[i].x.toFixed(1) + ',' + pts[i].y.toFixed(1);
      }
      return d;
    };
    const seriesPath = (pts, lineAttrs, gradId) => {
      let area = '', line = '', start = 0;
      for (let i = 0; i <= pts.length; i++) {
        if (pts[i]) continue;
        const seg = pts.slice(start, i); start = i + 1;
        if (!seg.length) continue;
        if (seg.length === 1) {
          line += '<circle cx="' + seg[0].x.toFixed(1) + '" cy="' + seg[0].y.toFixed(1) + '" r="2" ' + lineAttrs.circle + '/>';
          continue;
        }
        const d = cubic(seg);
        line += '<path d="' + d + '" ' + lineAttrs.line + ' vector-effect="non-scaling-stroke"/>';
        if (gradId) area += '<path d="' + d + ' L ' + seg[seg.length - 1].x.toFixed(1) + ',' + PAD_B +
          ' L ' + seg[0].x.toFixed(1) + ',' + PAD_B + ' Z" fill="url(#' + gradId + ')"/>';
      }
      return { area, line };
    };
    const total = seriesPath(totalPts, {
      line: 'fill="none" stroke="rgba(83,100,113,.32)" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"',
      circle: 'fill="rgba(83,100,113,.32)"' }, 'xwbSwImpGrad');
    const prior = seriesPath(prevPts, {
      line: 'fill="none" stroke="#7764c4" stroke-width="1.3" stroke-dasharray="4 3" stroke-linecap="round" opacity="0.7"',
      circle: 'fill="#7764c4" opacity="0.7"' }, null);
    const current = verifiedOk ? seriesPath(sharePts, {
      line: 'fill="none" stroke="#1d9bf0" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"',
      circle: 'fill="#1d9bf0"' }, 'xwbSwGrad') : { area: '', line: '' };
    const avgY = PAD_B - (0.1 / yMax) * spanY;
    const lastPt = sharePts.filter(Boolean).pop();
    const yAxis = '<g class="xwb-chart-axis"><text x="22" y="9" text-anchor="end">' +
      Math.round(yMax * 100) + '%</text><text x="22" y="43" text-anchor="end">0%</text></g>';
    const hits = series.map((x, i) => {
      const xPct = (xAt(i) / w) * 100;
      const half = ((W - 2 * X_PAD) / Math.max(1, n - 1) / 2 / w) * 100;
      // 商店版 view.js:1548-1570 hitsHtml：aria-label=月日+占比值（待更新/暂无数据/—），
      // aria-description=7 天前对比，末点 is-last（pending 优先）。
      const mdOf = (key) => { const pp = String(key || '').split('-');
        return lang() === 'en'
          ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(pp[1]) - 1] + ' ' + Number(pp[2])
          : Number(pp[1]) + '月' + Number(pp[2]) + '日'; };
      const mdLabel = mdOf(x.key);
      const shareVal = x.pending ? t('待更新')
        : shareVals[i] != null ? (shareVals[i] * 100).toFixed(1) + '%'
        : (x.views == null || x.verified == null ? t('暂无数据') : '—');
      // 商店版 view.js:1397-1413 shareComparison.aria：7天前值 + 百分点差（持平/±x.x 个百分点），
      // 仅该日有 7 天前行时挂（history[i] 存在），非任一 prior 有效就全挂；
      // prior 值按 shareValue（1377-1382）区分暂无数据/—
      const wkRow = Array.isArray(weekRows) ? weekRows[i] : null;
      const priorVal = prevVals[i] != null ? (prevVals[i] * 100).toFixed(1) + '%'
        : (!wkRow || wkRow.views == null || wkRow.verified == null ? t('暂无数据') : '—');
      const dpp = shareVals[i] != null && prevVals[i] != null
        ? Number((shareVals[i] * 100).toFixed(1)) - Number((prevVals[i] * 100).toFixed(1)) : null;
      const dppTxt = dpp == null ? '' : dpp === 0 ? ' · ' + t('持平')
        : ' · ' + (dpp > 0 ? '+' : '') + dpp.toFixed(1) + ' ' + t('个百分点');
      const description = wkRow
        ? ' aria-description="' + esc(L3('7 天前', '7 days ago', '7日前') + ' · ' + mdOf(addDaysStr(x.key, -7)) + ' ' + priorVal + dppTxt) + '"' : '';
      const stateCls = x.pending ? ' is-pending' : i === n - 1 ? ' is-last' : '';
      return '<span class="xwb-chart-hit' + stateCls + '" data-xwb-tip="share-day" tabindex="0"' + // 商店版 view.js:1559 since-wave-hit 无 role，悬浮/聚焦看明细、Enter 无动作
        ' style="left:' + xPct.toFixed(2) + '%;width:' + (half * 2).toFixed(2) + '%;--dot-y:' + (sharePts[i] ? (sharePts[i].y / h * 100).toFixed(1) : 50) + '%" aria-label="' +
        esc(mdLabel + ' ' + shareVal) + '"' + description + '><span class="xwb-tip-src" hidden>' +
        renderShareDayTip(x, verifiedOk, i > 0 ? series[i - 1] : null, prevVals[i], Array.isArray(weekRows) ? weekRows[i] : null) + '</span></span>';
    }).join('');
    return '<svg class="xwb-spark xwb-dual" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" style="overflow:visible" aria-hidden="true">' +
      '<defs><linearGradient id="xwbSwGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d9bf0" stop-opacity="0.22"/><stop offset="100%" stop-color="#1d9bf0" stop-opacity="0.01"/></linearGradient>' +
      '<linearGradient id="xwbSwImpGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8b98a5" stop-opacity="0.22"/><stop offset="100%" stop-color="#8b98a5" stop-opacity="0.03"/></linearGradient></defs>' +
      total.area + total.line +
      '<line x1="' + (axisW + X_PAD) + '" y1="' + PAD_B + '" x2="' + (axisW + W - X_PAD) + '" y2="' + PAD_B + '" stroke="var(--line)" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
      '<line x1="' + (axisW + X_PAD) + '" y1="' + avgY.toFixed(1) + '" x2="' + (axisW + W - X_PAD) + '" y2="' + avgY.toFixed(1) + '" stroke="rgba(83,100,113,.28)" stroke-width="1" stroke-dasharray="2.5 3" vector-effect="non-scaling-stroke"/>' +
      current.area + prior.line + current.line + yAxis +
      (lastPt ? '<circle cx="' + lastPt.x.toFixed(1) + '" cy="' + lastPt.y.toFixed(1) + '" r="3.5" fill="#1d9bf0" stroke="var(--bg)" stroke-width="1.5"/>' : '') +
      '</svg><div class="xwb-chart-hits">' + hits + '</div>';
  }

  /** 某一天的悬停明细：原样移植商店版 view.js:1013-1133
   *  shareComparison/shareComparisonTable/renderWaveRankings/renderSinceWaveDayTip：
   *  大字百分点差（按显示精度算）+ 双日期列三行 + 来源 + 当日/7天前双列排行
   *  （排名徽章/类型标签/曝光条，同一 maxImp）+ 空状态 + 底部说明。 */
  function renderShareDayTip(day, verifiedOk, prevDay, weekAgoShare, weekRow) {
    const d = String(day.key || '');
    const md = (key) => {
      const dt = new Date(String(key || '').replace(/-/g, '/'));
      if (isNaN(dt)) return String(key || '');
      return lang() === 'en'
        ? dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : (dt.getMonth() + 1) + '月' + dt.getDate() + '日';
    };
    const priorKey = weekRow && weekRow.key ? String(weekRow.key) : addDaysStr(d, -7);
    const curShare = !day.pending && verifiedOk ? shareRatio(day) : null;
    const wkShare = verifiedOk && Number.isFinite(weekAgoShare) ? weekAgoShare
      : (weekRow && Number.isFinite(weekRow.share) ? weekRow.share : null);
    const sharePct = (v) => Number.isFinite(v) ? (v * 100).toFixed(1) : null;
    // 商店版 view.js:1377-1382 shareValue：pending→待更新；有占比→x.x%；
    // imp/impV 任一缺失→暂无数据；其余（双零等）→—。当日与 7 天前各按自身
    // 状态判定，prior 不随当日 pending 显「待更新」。
    const fmtShareCur = () => day.pending ? t('待更新')
      : sharePct(curShare) != null ? sharePct(curShare) + '%'
      : (!verifiedOk || day.views == null || day.verified == null ? t('暂无数据') : '—');
    const fmtSharePrior = () => sharePct(wkShare) != null ? sharePct(wkShare) + '%'
      : (!weekRow || weekRow.views == null || weekRow.verified == null ? t('暂无数据') : '—');
    // 百分点差按两列显示精度计算（原版 view.js:1058），避免四舍五入对不上
    const delta = curShare != null && wkShare != null
      ? Number(sharePct(curShare)) - Number(sharePct(wkShare)) : null;
    // 商店版 view.js:1456-1478 renderSinceWaveDayTip：无 7 天前对比行（breakdown 缺失）时
    // 大字=当日占比、摘要=前日/行业均值倍数、正文=公式+两步精确值，不挂空对比表
    // 商店版 view.js:1400-1401：7 天前行无曝光数据时 shareComparison 无 breakdown，
    // 与无对比行同走公式/步骤；1413 delta 为空时不覆盖大字/标题（仍是当日占比·日期）
    // 商店版 view.js:1399 shareComparison：prior imp/impV 任一缺失即无 breakdown
    const noCmp = !day.pending &&
      (!weekRow || weekRow.views == null || weekRow.verified == null);
    const head = day.pending || noCmp || delta == null
      ? '<div class="xwb-tip-delta"><b>' + esc(fmtShareCur()) + '</b><span>' + esc(t('蓝V占比')) + ' · ' + esc(md(d)) + '</span></div>'
      : '<div class="xwb-tip-delta"><b>' + (delta === 0 ? esc(t('持平')) : (delta > 0 ? '+' : '') + delta.toFixed(1)) + '</b><span>' +
        // 商店版 view.js:1407-1411：持平标题 Verified share vs. 7 days ago；
        // 非持平 percentage point(s) vs. 7 days ago（|差| 显示 1.0 时单数）
        esc(delta === 0 ? L3('蓝V占比 · 相比 7 天前', 'Verified share vs. 7 days ago', '認証比率 · 7日前比')
          : L3('个百分点 · 相比 7 天前', (Math.abs(delta).toFixed(1) === '1.0' ? 'percentage point' : 'percentage points') + ' vs. 7 days ago', 'ポイント · 7日前比')) + '</span></div>';
    const cmpTable = '<table class="xwb-sw-compare"><thead><tr><th></th>' +
      '<th><i class="xwb-sw-sw blue"></i>' + esc(md(d)) + '</th>' +
      '<th><i class="xwb-sw-sw prior"></i>' + esc(md(priorKey)) + '</th></tr></thead><tbody>' +
      [[t('蓝V占比'), fmtShareCur(), fmtSharePrior()],
       [t('蓝V曝光'), verifiedOk ? exactCount(day.verified) : '—', weekRow ? exactCount(weekRow.verified) : '—'],
       [t('总曝光'), exactCount(day.views), weekRow ? exactCount(weekRow.views) : '—']]
        .map((r) => '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>').join('') +
      '</tbody></table>';
    const prevShareVal = prevDay && Number.isFinite(prevDay.share) ? prevDay.share : null;
    // 商店版 view.js:1472-1477：summary/formula 仅当日占比存在时挂，两步精确值常挂
    const benchHtml = noCmp
      ? (curShare != null ? '<div class="xwb-detail-summary">' + esc(prevShareVal != null
          ? L3('前日 ' + (prevShareVal * 100).toFixed(1) + '% · 均值 ' + (curShare / 0.1).toFixed(1) + '×',
              'Prev ' + (prevShareVal * 100).toFixed(1) + '% · ' + (curShare / 0.1).toFixed(1) + '× avg',
              '前日 ' + (prevShareVal * 100).toFixed(1) + '% · 平均 ' + (curShare / 0.1).toFixed(1) + '×')
          : L3('行业均值 ' + (curShare / 0.1).toFixed(1) + '×', (curShare / 0.1).toFixed(1) + '× industry avg',
              '業界平均 ' + (curShare / 0.1).toFixed(1) + '×')) + '</div>' +
        '<div class="xwb-detail-formula">' + esc(L3('蓝V曝光 ÷ 当日总曝光 × 100%', 'Verified ÷ daily views × 100%', '認証表示 ÷ 当日総表示 × 100%')) + '</div>' : '') +
        [[t('蓝V曝光'), exactCount(day.verified)], [L3('当日总曝光', 'Daily views', '当日総表示'), exactCount(day.views)]]
          .map((r, i) => '<div class="xwb-detail-step"><em>' + (i + 1) + '</em><div>' + esc(r[0]) + '</div><b>' + esc(r[1]) + '</b></div>').join('')
      : '';
    const source = '<div class="xwb-tip-detail-foot"><div class="xwb-tip-source"><b>' + esc(t('来源')) + '</b><span>' +
      esc(t('X 数据分析 · 概览')) + '</span></div>' +
      (day.pending ? '<div>' + esc(t('每日占比按 UTC 日期统计。同步到当天的蓝V曝光后，占比会自动显示。')) + '</div>' : '') + '</div>';
    const kindLabel = (k) => k === 'article' ? t('文章') : k === 'reply' ? t('回复') : t('短帖');
    const kindFallback = (k) => k === 'article' ? t('（文章）') : k === 'reply' ? t('（回复）') : t('（无文字）');
    const curPosts = postsOfDay(d), priorPosts = postsOfDay(priorKey);
    const curTop = curPosts.slice(0, 5), priorTop = priorPosts.slice(0, 5);
    const maxImp = Math.max(1, curTop.length ? curTop[0].views : 0, priorTop.length ? priorTop[0].views : 0);
    const rankedRows = (posts) => posts.map((p, idx) => {
      const rank = idx + 1;
      const pctW = p.views > 0 ? Math.max(6, Math.round(p.views / maxImp * 100)) : 0;
      // 商店版 view.js:1357-1360：p.url 优先（须 x.com），否则按 id 拼原帖
      const rawUrl = p.url || (/^\d+$/.test(String(p.id || '')) ? 'https://x.com/i/status/' + p.id : '');
      const url = /^https:\/\/(?:www\.)?x\.com\//.test(String(rawUrl || '')) ? rawUrl : '';
      const tag = url ? 'a' : 'div';
      const attrs = url ? ' href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"' : '';
      return '<' + tag + ' class="xwb-sw-post sw-post"' + attrs + '><span class="xwb-sw-rk' + (rank <= 3 ? ' r' + rank : '') + '">' + rank + '</span>' +
        '<span class="xwb-sw-body sw-body"><span class="xwb-sw-chip sw-chip' + (p.kind === 'reply' ? ' k-reply' : '') + '">' + esc(kindLabel(p.kind)) + '</span>' +
        '<span class="xwb-sw-txt sw-txt">' + esc(p.text || kindFallback(p.kind)) + '</span>' + (url ? TIP_POST_BADGE_HTML : '') + '</span>' +
        '<span class="xwb-sw-right"><span class="xwb-sw-val">' + esc(C.count(p.views, lang())) + '</span>' +
        '<span class="xwb-sw-bar"><i style="width:' + pctW + '%"></i></span></span></' + tag + '>';
    }).join('');
    const column = (top, total, date, isPrior) => {
      const heading = isPrior ? t('7 天前发帖曝光排行') : L3('当日发帖曝光排行', 'Posts that day', '当日投稿の表示回数ランキング'); // 商店版 view.js:1426
      // 商店版 view.js:1428-1429：Top 5 of N / N post(s)
      const countTag = total > 5 ? L3('Top 5 / 共 ' + total + ' 篇', 'Top 5 of ' + total, 'Top 5 / 全 ' + total + ' 件')
        : L3('共 ' + total + ' 篇', total + ' ' + (total === 1 ? 'post' : 'posts'), '全 ' + total + ' 件');
      return '<div class="xwb-sw-ranking' + (isPrior ? ' prior' : '') + '">' +
        '<div class="xwb-sw-posts-h"><span>' + esc(md(date)) + ' · ' + esc(heading) + '</span><em>' + esc(countTag) + '</em></div>' +
        rankedRows(top) + '</div>';
    };
    let rankBody = '';
    if (curTop.length) rankBody += column(curTop, curPosts.length, d, false);
    if (priorTop.length) rankBody += column(priorTop, priorPosts.length, priorKey, true);
    const paired = !!(curTop.length && priorTop.length);
    if (!paired) {
      let empty;
      if (curTop.length || priorTop.length) {
        const emptyDay = md(curTop.length ? priorKey : d);
        empty = esc(L3(emptyDay + ' 暂无发帖数据', 'No synced posts for ' + emptyDay, emptyDay + ' の投稿データなし')); // 商店版 view.js:1443
      } else {
        rankBody = '<div class="xwb-sw-posts-h"><span>' + esc(L3('当日发帖曝光排行', 'Posts published this day', '当日投稿の表示回数ランキング')) + '</span></div>'; // 商店版 view.js:1445 无配对空态标题英文与配对列 1427 不同
        empty = esc(!myPosts.length
          ? t('同步「数据分析 › 内容」后可查看当日发帖排行')
          : t('当日无新发内容，曝光来自往日帖子长尾'));
      }
      rankBody += '<div class="xwb-sw-empty">' + empty + '</div>';
    }
    // 商店版 view.js:1463-1470 pending：有 breakdown 才挂对比表，否则只挂
    // 详情大字+来源注脚（+可用排行），不挂空对比表
    const hasBreakdown = !!(weekRow && weekRow.views != null && weekRow.verified != null);
    if (day.pending && !curTop.length && !priorTop.length) return head + (hasBreakdown ? cmpTable : '') + source;
    return head + (day.pending ? (hasBreakdown ? cmpTable : '') : noCmp ? benchHtml : cmpTable) + source +
      '<div class="xwb-sw-posts' + (paired ? ' xwb-sw-posts-pair' : '') + '">' + rankBody + '</div>' +
      '<div class="xwb-tip-tn">' + esc(t('各日帖子按累计曝光排序，数据来自 X 数据分析「内容」。')) + '</div>';
  }

  /** 本人帖合并源：内容同步库（120天）+ 本人归档（31天），按 id 去重，内容库优先 */
  function mergedMyPosts() {
    const me = account ? String(account.handle || '').replace(/^@/, '').toLowerCase() : '';
    const syncHandle = contentSync && contentSync.handle ? String(contentSync.handle).replace(/^@/, '').toLowerCase() : '';
    const byId = new Map();
    if (!me || !syncHandle || syncHandle === me) {
      for (const p of ((contentSync && contentSync.posts) || [])) {
        if (!p || !p.id || !C.num(p.createdAt)) continue;
        byId.set(String(p.id), Object.assign({}, p, {
          text: String(p.text || p.title || ''),
          views: C.num(p.views != null ? p.views : p.impressions),
          createdAt: C.num(p.createdAt),
        }));
      }
    }
    for (const p of archiveHitPosts()) {
      if (!p || !p.id) continue;
      const old = byId.get(String(p.id));
      if (!old) byId.set(String(p.id), p);
      else if (!old.text && p.text) old.text = p.text;
    }
    return Array.from(byId.values()).sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  /** 按天聚合本人原创帖的曝光排行（本地已捕获数据，零请求；按设置时区归日） */
  function postsOfDay(dayKey) {
    if (!dayKey || !Array.isArray(myPosts)) return [];
    const out = myPosts.filter((p) => {
      const ts = C.num(p.createdAt);
      if (!ts) return false;
      return EX.keyOf(ts, tzOffsetMin) === dayKey;
    // 商店版 view.js:1353-1358 rankedPostRows 用 p.url||postStatusUrl(handle,p.id)
    // 整行链原帖：聚合时保留 id/url，否则排行行永远不可点
    }).map((p) => ({ id: p.id, url: p.url || '', text: String(p.text || p.title || '').replace(/\s+/g, ' ').trim(), views: C.num(p.views != null ? p.views : p.impressions), kind: EX.kindOf(p) }))
      .sort((a, b) => b.views - a.views);
    return out;
  }

  function ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel) {
    // 参考版：进度条通栏，日期在两侧同一行；蓝色填充到当前占比，白色数值写在填充内，黑游标标行业均值
    const r = verifiedOk && Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    const avg = 0.1;
    // 动态刻度：满格=max(30%, 占比×1.25 向上取整到 10%)，走 dashboard core 同一公式
    const ED = G.XAM && G.XAM.EarningsDashboardCore;
    const rb = ED && typeof ED.ratioBar === 'function' ? ED.ratioBar(r, avg) : null;
    const scale = rb ? rb.scale : Math.max(0.3, Math.ceil(r * 1.25 * 10) / 10);
    const pctW = rb ? rb.pctW : Math.min(100, Math.max(0, r / scale * 100));
    const avgX = rb ? rb.avgX : Math.round(avg / scale * 1000) / 10;
    // 原版 view.js:1471-1492：inside=pctW>=22 标签写填充内，否则蓝字写填充外；
    // 游标 pctW>=avgX 时 passed（白线压蓝条），行业均值标签挂游标上方居中。
    const inside = pctW >= 22;
    const pctTxt = verifiedOk && Number.isFinite(ratio) ? Math.round(r * 100) + '%' : ''; // 商店版 view.js:1820-1822 share=null 不挂 0% 标签
    return '<div class="xwb-rbar">' +
      '<div class="xwb-rbar-track-wrap">' +
      '<span class="xwb-rbar-date">' + esc(fromLabel || '') + '</span>' +
      '<div class="xwb-rbar-wrap">' +
      '<div class="xwb-rbar-track">' +
      '<i style="width:' + pctW.toFixed(1) + '%">' +
      (inside && pctTxt ? '<span class="xwb-rbar-val">' + pctTxt + '</span>' : '') +
      '</i>' + (!inside && pctTxt ? '<span class="xwb-rbar-out">' + pctTxt + '</span>' : '') +
      '</div><span class="xwb-rbar-avg' + (pctW >= avgX ? ' passed' : '') + '" style="left:' + avgX.toFixed(1) + '%"><em>' + t('行业均值') + ' ' + Math.round(avg * 100) + '%</em></span>' +
      '</div>' +
      '<span class="xwb-rbar-date">' + esc(toLabel || '') + '</span>' +
      '</div></div>';
  }

  /** 今日实时 / 近 7 天认证曝光双卡：复用 dashboard 的 todayLive / last7 / spark */
  /** 设置时区偏移（分钟，东正）：曝光明细/快照与今日实时同一口径，不再用浏览器时区 */
  function tzOffsetMin(nowMs) {
    const TZ = G.XAM && G.XAM.Timezone;
    const zone = resolveZone();
    if (TZ && TZ.isValidTimezone(zone)) return TZ.utcOffsetMinutes(nowMs || Date.now(), zone);
    return -new Date().getTimezoneOffset();
  }
  // ===== 曝光明细弹窗（今日 / 近7天）=====
  const EXP_PAGE = 30; // 对齐原版源码：每页 30 条，仅多页时显示分页
  const expDayLabel = (key) => {
    const k = String(key || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return k;
    const [y, m, d] = k.split('-');
    if (lang() === 'ja') return Number(m) + '月' + Number(d) + '日';
    if (lang() === 'en') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1] + ' ' + Number(d);
    return Number(m) + '月' + Number(d) + '日';
  };

  /** 弹窗数据：按 scope 组装 KPI / 图表 / 列表数据，全部来自本地归档与快照 */
  let expCache = null, expCacheAt = 0, expCacheKey = '';
  function exposureData() {
    // 防卡死：渲染路径绝不同步重算（曾因 2 秒缓存过期触发全量扫描堵死主线程）。
    // 只返回已有缓存；无缓存返回 null，由调用方走异步骨架流程。
    const ck = expState.scope + '|' + expState.mode + '|' + expState.todayMode;
    return (expCache && expCacheKey === ck) ? expCache : null;
  }
  function exposureDataInner(mineArg) {
    const tz = tzOffsetMin(Date.now());
    const now = Date.now();
    const today = EX.keyOf(now, tz);
    const me = account ? String(account.handle || '').replace(/^@/, '').toLowerCase() : '';
    const mine = (Array.isArray(mineArg) ? mineArg : []).slice(0, 3000);
    const dm = (cycle && cycle.dmodel) || {};
    const live = dm.todayLive || null;
    const verifiedOk = !!(cycle && cycle.verifiedOk);
    if (expState.scope === 'today' && expState.todayMode === 'published') {
      // 今日发布：只认内容页同步的本人帖子（与悬浮黑卡同口径），不含老帖今日新增
      const contentMine = contentPostsToday().rows.map((p) => Object.assign({}, p, { views: p.views }));
      const pb = EX.todayPublishedBreakdown(contentMine, today, tzOffsetMin);
      const kpis = [
        [t('今日发布总曝光'), C.count(pb.sum, lang()), t('共 ') + pb.counts.all + ' ' + t('篇'), 'hl'],
        [t('今日实时总曝光'), live ? C.count(live.total, lang()) : '—', verifiedOk && live && live.estVerified != null ? t('蓝V 约 ') + C.count(live.estVerified, lang()) : '', ''],
        [t('其中回复曝光'), C.count(pb.replySum, lang()), t('回复不计入收益'), 'warn']
      ];
      const kindSums = { all: pb.sum, post: 0, article: 0, reply: 0 };
      pb.items.forEach((x) => { kindSums[EX.kindOf(x.post)] += x.delta; });
      return { title: t('今日发布明细 · ') + expFmtDay(today), day: today, hasPosts: !!(contentSync && Array.isArray(contentSync.posts) && contentSync.posts.length), sum: pb.sum, replySum: pb.replySum,
        note: t('只统计今天新发布内容的当前累计曝光，不含老帖今日新增，仅供参考'),
        source: t('来源：X 数据分析 · 内容'),
        kpis, rows: pb.items, counts: pb.counts, kindSums, delta: false, live, today, chart: null,
        syncedAt: contentPostsToday().syncedAt };
    }
    if (expState.scope === 'today') {
      const tb = EX.todayBreakdown(mine, snaps, today, tzOffsetMin);
      const untracked = live && Number.isFinite(live.total) ? Math.max(0, Math.round(live.total) - tb.trackedSum) : 0;
      const kpis = [
        [t('今日实时总曝光'), live ? C.count(live.total, lang()) : '—', verifiedOk && live && live.estVerified != null ? t('蓝V 约 ') + C.count(live.estVerified, lang()) : '', ''],
        [t('已归因到帖子'), '+' + C.count(tb.trackedSum, lang()), t('共 ') + tb.counts.all + ' ' + t('篇'), 'hl'],
        [t('未归因曝光'), C.count(untracked, lang()), tb.baseline === 'no_snap' ? t('待同步老帖基准') : t('旧帖或同步时差'), 'warn']
      ];
      const note = tb.baseline === 'no_snap'
        ? t('本列表为本地预估数据（尚未建立老帖基准，需先同步一次内容页），仅供参考')
        : t('本列表为本地预估数据（老帖自开盘基准起追踪，新帖按全天计），仅供参考');
      return { title: t('今日曝光明细 · ') + expFmtDay(today), day: today, hasPosts: mine.length > 0, sum: tb.trackedSum, note, source: t('来源：本地归档与开盘快照，今日实时总量来自 X 数据分析逐小时回填'), kpis, rows: tb.items, counts: tb.counts, delta: true, live, today, chart: hourlyChart(dm, today, tz), untracked, baseline: tb.baseline, sinceAt: tb.sinceAt, trackedSum: tb.trackedSum, replySum: tb.replySum };
    }
    const isDelta = expState.mode === 'delta';
    // v1.9.227 防卡死：只算当前模式，不再 published+delta 双算堵主线程
    const active = isDelta ? EX.deltaBreakdown(mine, snaps, 7, now, tz) : EX.publishedBreakdown(mine, 7, now, tzOffsetMin);
    if (active.items.length > 500) active.items = active.items.slice(0, 500);
    const l7 = dm.last7 || null;
    const chg = l7 && Number.isFinite(l7.deltaPct)
      ? t('较前7天') + ' ' + (l7.deltaPct >= 0 ? '+' : '') + Math.round(l7.deltaPct) + '%'
      : t('暂无可比数据');
    const kpis = [
      [t('近7天蓝V曝光'), l7 ? '+' + C.count(l7.impV, lang()) : '—', chg, 'hl'],
      [isDelta ? t('已追踪新增合计') : t('近7天新帖累计'), (isDelta ? '+' : '') + C.count(active.sum, lang()), active.counts.all + ' ' + t('篇'), ''],
      isDelta
        ? [t('快照进度'), active.coveredDays + ' / 7 ' + t('天'), t('满7天自动完整'), '']
        : [t('老帖贡献（估算）'), l7 && l7.imp > active.sum ? C.count(l7.imp - active.sum, lang()) : '—', t('不含老帖新增'), 'warn']
    ];
    const note = isDelta
      ? L3('按 ' + (active.coveredDays || 0) + ' 天记录估算，含老帖新增，仅供参考', (active.coveredDays || 0) + 'd tracked including older posts, for reference only', (active.coveredDays || 0) + '日分の記録で推定、旧投稿の増加含む、参考値')
      : t('不含老帖新增曝光');
    const calc = l7
      ? t('计算过程：每日蓝V曝光相加') + ' = ' + exactCount(l7.impV) +
        (Number.isFinite(l7.prevImpV) && l7.prevDays === 7
          ? ' · ' + t('前7天') + ' ' + exactCount(l7.prevImpV) + ' · ' + chg : ' · ' + t('前7天数据不满7天，暂无可比数据'))
      : '';
    return { title: t('近 7 天曝光明细'), hasPosts: mine.length > 0, sum: active.sum, note, source: calc, kpis, rows: active.items, counts: active.counts, delta: isDelta, live: null, today, chart: dailyChart(dm, mine, snaps, tz), trend: l7, listSum: active.sum, coveredDays: active.coveredDays || 0, replySum: active.replySum };
  }

  /** 把弹窗 HTML 渲染到一个 fixed portal（避免被工作台卡片 overflow 裁剪） */
  function ensureExpPortal() {
    if (!expPortal || !expPortal.isConnected) { if (expPortal) { expPortal = null; unlockScroll('exposure'); }
      const portal = document.createElement('div');
      portal.id = 'xam-exposure-portal';
      portal.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483601;';
      document.documentElement.appendChild(portal);
      expPortal = portal; lockScroll('exposure');
      portal.addEventListener('click', (e) => {
        const segMotion = captureSegmentMotion(e);
        if (segMotion) queueMicrotask(segMotion);
        const el = e.target.closest('[data-act]');
        if (!el) return;
        // 原版 main.js:6342：遮罩点击关闭，弹窗内点击不关闭（关闭按钮除外）
        if (el.getAttribute('data-act') === 'exp-close' && e.target.closest('[data-stop]') && !e.target.closest('.xexp-close')) return;
        const a = el.getAttribute('data-act');
        const v = el.getAttribute('data-v') || '';
        if (a === 'exp-close') closeExposure();
        else if (a === 'exp-kind') { expState.kind = v; expState.page = 1; renderExposure(); }
        else if (a === 'exp-mode') { expState.mode = v; expState.page = 1; expCache = null; renderExposureAsync(); }
        else if (a === 'exp-today-mode') { expState.todayMode = v; expState.page = 1; expCache = null; renderExposureAsync(); }
        else if (a === 'exp-chart') { expState.chart = v; renderExposure(); }
        else if (a === 'exp-page') { expState.page = C.num(v) || 1; renderExposure(); }
        else if (a === 'exp-share') shareExposure();
        else if (a === 'exp-sync') syncExposureNow(el);
        else if (a === 'share-mood') { shareMood = v; renderExposure(); }
        else if (a === 'share-copy') copyShareCopy();
        else if (a === 'share-fill') fillShareCopy();
      });
      portal.addEventListener('mouseover', onTipOver);
      portal.addEventListener('mouseout', onTipOut);
      portal.addEventListener('focusin', onTipOver);
      portal.addEventListener('focusout', onTipOut);
      portal.addEventListener('scroll', hideTip, true); // 原版 modalShadow scroll 隐藏 tip
    }
  }

  // v1.9.224 防卡死：归档可能数万条，同步全扫会阻塞主线程。分片扫描（每片让出
  // 主线程），先弹加载态，算完再填内容；异常也给可见提示，不再无弹窗假死。
  function archiveMineChunked(done) {
    const me = account ? String(account.handle || '').replace(/^@/, '').toLowerCase() : '';
    if (!me || !postArchive || typeof postArchive !== 'object') { done([]); return; }
    const keys = Object.keys(postArchive); const scanCap = Math.min(keys.length, 120000); const scanStart = Date.now();
    const cutoff = Date.now() - 31 * 86400000;
    const out = []; let i = 0;
    const step = () => {
      const sliceStart = Date.now();
      const end = Math.min(scanCap, i + 2000);
      for (; i < end; i++) {
        if ((i & 255) === 0 && Date.now() - sliceStart > 8) break; // 时间切片，单片不堵主线程
        const id = keys[i], p = postArchive[id];
        if (!p || p.kind === 'rt') continue;
        const ts = C.num(p.ts || p.t);
        if (ts && ts < cutoff) continue;
        const h = String(p.h || p.handle || '').toLowerCase();
        if (h !== me) continue;
        const c = (p.counts && typeof p.counts === 'object') ? p.counts : {};
        const pid = String(p.id || id);
        out.push({ id: pid, authorHandle: h, kind: p.kind || '', isReply: p.kind === 'reply' || !!p.isReply, text: String(p.txt || ''),
          views: C.num(c.view != null ? c.view : c.views), likes: C.num(c.like),
          reposts: C.num(c.rt), replies: C.num(c.rep), bookmarks: C.num(c.bm),
          createdAt: ts, url: 'https://x.com/' + h + '/status/' + encodeURIComponent(pid) });
      }
      if (i < scanCap && Date.now() - scanStart < 4000) { setTimeout(step, 0); return; }
      const seen = new Set(); const merged = [];
      (Array.isArray(radarItems) ? radarItems : []).concat(out).forEach((tw) => {
        const id = tw && String(tw.id || '');
        if (!id || seen.has(id)) return;
        seen.add(id);
        if (String(tw.authorHandle || '').toLowerCase() === me) merged.push(tw);
      });
      merged.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      done(merged.slice(0, 3000));
    };
    setTimeout(step, 0);
  }
  let expRenderSeq = 0;
  function renderExposureAsync() {
    const seq = ++expRenderSeq;
    ensureExpPortal();
    expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"><div class="xexp-modal" role="dialog" aria-modal="true" aria-busy="true" aria-label="' + esc(L3('曝光明细', 'Views detail', '表示明細')) + '" data-stop="1"><div class="xexp-empty" role="status">' +
      esc(t('正在计算曝光明细…')) + '</div></div></div>'; // 商店版 view.js:5638 busy aria-busy + 2255 loading role=status
    let settled = false;
    const watchdog = setTimeout(() => {
      if (settled || seq !== expRenderSeq) return; settled = true;
      try { const r = exposureDataInner([]); expCache = r; expCacheKey = expState.scope + '|' + expState.mode + '|' + expState.todayMode; expCacheAt = Date.now(); renderExposure(); }
      catch (e) { if (expPortal) expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"><div class="xexp-modal" role="dialog" aria-modal="true" aria-label="' + esc(L3('曝光明细', 'Views detail', '表示明細')) + '" data-stop="1"><div class="xexp-empty" role="alert">' + esc(t('曝光明细计算超时，请稍后重试')) + '</div></div></div>'; } // 商店版 view.js:3286 错误 role=alert
    }, 6000);
    archiveMineChunked((mine) => {
      if (settled || seq !== expRenderSeq) return; settled = true; clearTimeout(watchdog);
      // 让出主线程一帧再计算，骨架先绘制，避免点击后整页假死
      setTimeout(() => { if (seq !== expRenderSeq) return;
      try {
        const result = exposureDataInner(mine);
        expCache = result; expCacheKey = expState.scope + '|' + expState.mode + '|' + expState.todayMode; expCacheAt = Date.now();
        renderExposure();
      } catch (e) {
        if (expPortal) expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"><div class="xexp-modal" role="dialog" aria-modal="true" aria-label="' + esc(L3('曝光明细', 'Views detail', '表示明細')) + '" data-stop="1"><div class="xexp-empty" role="alert">' +
          esc(t('曝光明细计算失败，请稍后重试')) + '</div></div></div>'; // 商店版 view.js:3286 错误 role=alert
      } }, 0);
    });
  }
  let expSyncing = false;
  function syncExposureNow(el) {
    if (expSyncing) return; expSyncing = true;
    if (el) { el.disabled = true; el.classList.add('is-syncing'); el.setAttribute('aria-busy', 'true'); const sp = el.querySelector('span') || el; if (sp === el && el.querySelector('svg')) el.innerHTML = el.querySelector('svg').outerHTML + '<span>' + esc(t('同步中…')) + '</span>'; else sp.textContent = t('同步中…'); }
    const S = window.XAM && window.XAM.earningsSync;
    const done = () => { expSyncing = false; expCache = null; loadData(() => renderExposureAsync()); };
    if (S && typeof S.now === 'function') S.now().then(() => setTimeout(done, 700)).catch(done);
    else done();
  }
  const expHM = (ms) => { if (!ms) return ''; const d = new Date(ms + tzOffsetMin(ms) * 60000);
    return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
  // ===== 曝光弹窗对齐商店版 0.1.22 view.js:5898-6370 / styles.js:1623-1814 =====
  // 结构/数值照搬原版（类名加 xexp- 前缀适配），数据层用咱们的 dm/live/l7/归档。
  const expFmtDay = (key) => { // 原版 fmtDay：MM.DD
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key || ''));
    return m ? m[2] + '.' + m[3] : '—';
  };
  const expFmtRange = (a, b) => (!a ? '—' : (!b || a === b ? expFmtDay(a) : expFmtDay(a) + rngSep() + expFmtDay(b))); // 商店版 view.js:132 fmtRange 英文 –
  function expNiceMax(v) { // 原版 niceMax
    if (!Number.isFinite(v) || v <= 0) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    for (const s of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (s * exp >= v) return s * exp;
    return 10 * exp;
  }
  function expCubicPath(pts) { // 原版 cubicSmoothPath
    let p = 'M ' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i], mx = ((p0.x + p1.x) / 2).toFixed(1);
      p += ' C ' + mx + ',' + p0.y.toFixed(1) + ' ' + mx + ',' + p1.y.toFixed(1) + ' ' + p1.x.toFixed(1) + ',' + p1.y.toFixed(1);
    }
    return p;
  }
  function expWavePlot(vals, opts) { // 原版 buildWavePlot：W420 H80 PAD_T14 PAD_B72 X_PAD21
    const rawMin = Math.min.apply(null, vals);
    const rawMax = Math.max.apply(null, vals.concat([0]));
    let yMin = 0, yMax = expNiceMax(rawMax);
    if (opts && opts.zoom) {
      if (rawMax === rawMin) {
        const span = Math.max(10, Math.round(rawMax * 0.05) || 10);
        yMin = Math.max(0, rawMin - span); yMax = rawMax + span;
      } else {
        const span = rawMax - rawMin;
        const step = expNiceMax(span / 4) / 2 || 1;
        yMin = Math.max(0, Math.floor((rawMin - span * 0.12) / step) * step);
        yMax = Math.ceil((rawMax + span * 0.12) / step) * step;
        if (yMax <= yMin) yMax = yMin + step;
      }
    }
    const yMid = Math.round((yMin + yMax) / 2);
    const ySpan = Math.max(1, yMax - yMin);
    const peakIdx = rawMax > 0 ? vals.indexOf(rawMax) : -1;
    const W = 420, H = 80, PAD_T = 14, PAD_B = 72, X_PAD = 21, spanY = PAD_B - PAD_T, n = vals.length;
    const pts = vals.map((v, i) => {
      const x = X_PAD + (n > 1 ? (i / (n - 1)) * (W - 2 * X_PAD) : (W - 2 * X_PAD) / 2);
      const y = PAD_B - ((v - yMin) / ySpan) * spanY;
      return { x, y, xPct: (x / W) * 100, yPct: (y / H) * 100 };
    });
    const linePath = expCubicPath(pts);
    const areaPath = linePath + ' L ' + pts[n - 1].x.toFixed(1) + ',' + PAD_B + ' L ' + pts[0].x.toFixed(1) + ',' + PAD_B + ' Z';
    const gridHtml = [PAD_T, (PAD_T + PAD_B) / 2, PAD_B]
      .map((y) => '<line class="xexp-chart-grid" x1="' + X_PAD + '" y1="' + y.toFixed(1) + '" x2="' + (W - X_PAD) + '" y2="' + y.toFixed(1) + '"/>').join('');
    return { W, H, rawMax, yMin, yMax, yMid, peakIdx, pts, linePath, areaPath, gridHtml };
  }
  function expWaveBox(g, headHtml, hitsHtml, xAxisHtml, dense) { // 原版 renderWaveBox
    return '<div class="xexp-chart' + (dense ? ' dense' : '') + '">' +
      '<div class="xexp-chart-h">' + headHtml + '</div>' +
      '<div class="xexp-chart-body">' +
      '<div class="xexp-chart-y" aria-hidden="true"><span>' + C.count(g.yMax, lang()) + '</span><span>' + C.count(g.yMid, lang()) + '</span><span>' + C.count(g.yMin, lang()) + '</span></div>' +
      '<div class="xexp-chart-main"><div class="xexp-chart-plot">' +
      '<svg class="xexp-chart-svg" viewBox="0 0 ' + g.W + ' ' + g.H + '" preserveAspectRatio="none" aria-hidden="true">' +
      g.gridHtml + '<path class="xexp-chart-area" d="' + g.areaPath + '"/><path class="xexp-chart-line" d="' + g.linePath + '" vector-effect="non-scaling-stroke"/></svg>' +
      '<div class="xexp-chart-hits">' + hitsHtml + '</div></div>' +
      '<div class="xexp-chart-x">' + xAxisHtml + '</div></div></div></div>';
  }
  function expSparseAxis(list, labelFn) { // 原版 sparseAxisHtml
    const n = list.length;
    const step = n <= 7 ? 1 : Math.ceil((n - 1) / 5);
    return list.map((item, i) => {
      const show = n <= 7 || i === 0 || i === n - 1 || (i % step === 0 && (n - 1 - i) >= Math.ceil(step * 0.6));
      return show ? { i, label: labelFn(item) } : null;
    });
  }
  function expHitHtml(g, i, tipHtml, widthPct) {
    const p = g.pts[i], isPeak = i === g.peakIdx;
    return '<div class="xexp-chart-hit' + (isPeak ? ' is-peak' : '') + '" data-xwb-tip="exp-chart" tabindex="0" style="left:' + p.xPct.toFixed(2) + '%' +
      (widthPct ? ';width:' + widthPct.toFixed(2) + '%' : '') + '">' + tipHtml +
      '<i class="xexp-chart-vline" aria-hidden="true"></i><i class="xexp-chart-dot" style="top:' + p.yPct.toFixed(2) + '%" aria-hidden="true"></i>' +
      (isPeak ? '<span class="xexp-chart-peak" style="top:' + p.yPct.toFixed(2) + '%">' + C.count(g.rawMax, lang()) + '</span>' : '') + '</div>';
  }
  // 原版 comparisonData + comparisonTip：摘要/公式/两步，悬浮走 xwb-tip-layer
  function expComparison(o) {
    const comparable = o.previous > 0 && Number.isFinite(o.current);
    const diff = comparable ? o.current - o.previous : 0;
    const summary = !comparable ? t('暂无可比数据')
      : !diff ? L3('与' + o.labels[1] + '持平', 'Unchanged vs ' + o.labels[1].toLowerCase(), o.labels[1] + 'と同水準')
      : L3('较' + o.labels[1] + (diff > 0 ? '增加' : '减少') + ' ' + exactCount(Math.abs(diff)) + ' 次',
          exactCount(Math.abs(diff)) + (diff > 0 ? ' more' : ' fewer') + ' views vs ' + o.labels[1].toLowerCase(),
          o.labels[1] + '比' + (diff > 0 ? '+' : '−') + exactCount(Math.abs(diff)));
    return {
      comparable, summary,
      changePct: comparable ? diff / o.previous : null,
      formula: comparable ? L3('涨跌幅 =（' + o.labels[0] + ' − ' + o.labels[1] + '）÷ ' + o.labels[1] + ' × 100%',
        'Change = (current − prior) ÷ prior × 100%', '増減率 =（' + o.labels[0] + ' − ' + o.labels[1] + '）÷ ' + o.labels[1] + ' × 100%') : '',
      steps: [[o.labels[0], exactCount(o.current), [o.ranges[0], o.breakdown].filter(Boolean).join('\n'), o.periods && o.periods[0]],
        comparable ? [o.labels[1], exactCount(o.previous), o.ranges[1] || '', o.periods && o.periods[1]] : null].filter(Boolean),
    };
  }
  function expComparisonTip(o) {
    const c = expComparison(o);
    return '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
      spirit: 'views', title: o.title, value: C.count(o.current, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct),
      formula: c.formula, steps: c.steps, source: o.source || '', note: o.note || '',
    }) + '</span>';
  }
  // 原版 trendCalculation：摘要区底部可展开计算过程
  function expTrendCalc(o) {
    if (!o) return '';
    const c = expComparison(o);
    const label = c.formula ? t('计算过程') : L3('统计明细', 'View details', '統計明細');
    const steps = c.steps.map((st, i) =>
      '<div class="xwb-detail-step"><em>' + (i + 1) + '</em><div>' + esc(st[0]) + (st[2] ? '<small>' + esc(st[2]) + '</small>' : '') + '</div><b>' + periodLinkHtml(st[0], st[1], st[3]) + '</b></div>').join('');
    return '<details class="xexp-trend-calc"><summary>' +
      esc(!c.comparable ? t('暂无可比数据') : L3('较' + o.labels[1], 'vs ' + o.labels[1].toLowerCase(), o.labels[1] + '比')) +
      (c.formula ? metricChangeHtml(c.changePct) : '') + '<span>' + esc(label) + '</span></summary>' +
      '<div class="xexp-trend-math">' + (c.formula ? '<div>' + esc(c.summary) + '</div>' : '') +
      (c.formula ? '<div class="xwb-detail-formula">' + esc(c.formula) + '</div>' : '') + steps +
      (o.note ? '<small>' + esc(o.note) + '</small>' : '') + '</div></details>';
  }
  function expChartHtml(d) {
    const isToday = expState.scope === 'today';
    const chart = d.chart;
    if (!chart) return '';
    if (!isToday) { // 原版 renderExposure7dChart
      const days = chart.vals || [];
      if (days.length < 2) return '';
      const showTotal = expState.chart === 'total';
      const g = expWavePlot(days.map((x) => showTotal ? x.total : x.blue));
      const hits = days.map((x, i) => {
        const cur = showTotal ? x.total : x.blue;
        const prev = showTotal ? x.prevTotal : x.prevBlue;
        const shareStr = x.total > 0 ? (x.blue / x.total * 100).toFixed(1) + '%' : null;
        return expHitHtml(g, i, expComparisonTip({
          title: (showTotal ? L3('总曝光', 'Views', '総インプレッション') : L3('蓝V曝光', 'Verified', '認証インプレッション')) + ' · ' + expFmtDay(x.key), // 商店版 view.js:5884
          current: cur, previous: prev,
          labels: [t('当日'), t('前日')], ranges: [expFmtDay(x.key), expFmtDay(EX.shiftDay(x.key, -1))],
          source: t('X 数据分析 · 概览'),
          note: shareStr ? L3('蓝V占比 ' + shareStr + ' = ' + exactCount(x.blue) + ' ÷ ' + exactCount(x.total) + ' × 100%',
            'Verified share ' + shareStr + ' = ' + exactCount(x.blue) + ' ÷ ' + exactCount(x.total) + ' × 100%',
            '認証比率 ' + shareStr + ' = ' + exactCount(x.blue) + ' ÷ ' + exactCount(x.total) + ' × 100%') : '',
        }));
      }).join('');
      const xAxis = days.map((x, i) => '<span style="left:' + g.pts[i].xPct.toFixed(2) + '%">' + expFmtDay(x.key) + '</span>').join('');
      const head = '<span class="xexp-chart-t">' + esc(t('近 7 天每日走势')) + '</span>' +
        '<span class="xexp-segs xexp-chart-segs">' +
        '<button type="button" class="xexp-seg' + (!showTotal ? ' on' : '') + '" data-act="exp-chart" data-v="blue" aria-pressed="' + (!showTotal) + '">' + esc(L3('蓝V曝光', 'Verified', '認証インプレッション')) + '</button>' + // 商店版 view.js:5900
        '<button type="button" class="xexp-seg' + (showTotal ? ' on' : '') + '" data-act="exp-chart" data-v="total" aria-pressed="' + (!!showTotal) + '">' + esc(L3('总曝光', 'Total', '総インプレッション')) + '</button></span>'; // 商店版 view.js:5901
      return expWaveBox(g, head, hits, xAxis, false);
    }
    // 今日：逐小时（官方/本地差分）→ 累计曲线 → 建基准提示（原版三段）
    if (chart.kind === 'hours' && chart.hours.length >= 3) {
      const hours = chart.hours, n = hours.length;
      const g = expWavePlot(hours.map((h) => h.imp));
      const hitW = Math.min(16, Math.max(4, 90 / n));
      const todayTotal = d.live ? d.live.total : 0;
      const source = chart.official ? L3('X 数据分析 · 概览的小时曝光', 'X Analytics · Hourly views', 'X 分析 · 時間別表示数')
        : L3('按 X 概览相邻两次累计曝光的差值估算', 'Estimated from changes between synced X Analytics totals', 'X 分析の累計差分から推定');
      const hits = hours.map((pt, i) => {
        const previous = hours[i - 1] && pt.ts - hours[i - 1].ts === 3600000 ? hours[i - 1].imp : null;
        return expHitHtml(g, i, expComparisonTip({
          title: t('该小时曝光'), current: pt.imp, previous,
          labels: [t('本小时'), t('上一小时')],
          ranges: [expHM(pt.ts) + ' – ' + expHM(pt.ts + 3600000), expHM(pt.ts - 3600000) + ' – ' + expHM(pt.ts)],
          source,
          note: todayTotal > 0 ? L3('占今日实时曝光的 ' + (pt.imp / todayTotal * 100).toFixed(1) + '%。',
            (pt.imp / todayTotal * 100).toFixed(1) + '% of today’s total.',
            '本日のリアルタイム表示数の ' + (pt.imp / todayTotal * 100).toFixed(1) + '%。') : '',
        }), hitW);
      }).join('');
      const xAxis = expSparseAxis(hours, (pt) => expHM(pt.ts))
        .map((x) => x ? '<span style="left:' + g.pts[x.i].xPct.toFixed(2) + '%">' + esc(x.label) + '</span>' : '').join('');
      const head = '<span class="xexp-chart-t">' + esc(t('今日逐小时走势')) + '</span><span class="xexp-chart-cap">' +
        esc(chart.official ? L3('总曝光 · 逐小时', 'Total views · hourly', '総表示数 · 時間別') : L3('每小时新增 · 本地记录', 'Hourly gains · local', '時間別増加 · ローカル記録')) + '</span>';
      return expWaveBox(g, head, hits, xAxis, n > 12);
    }
    if (chart.kind === 'trace' && chart.trace.length >= 2) {
      const trace = chart.trace, n = trace.length;
      const g = expWavePlot(trace.map((x) => x.total), { zoom: true });
      const hitW = Math.min(16, Math.max(4, 90 / n));
      const hits = trace.map((pt, i) => {
        const prev = trace[i - 1];
        const gain = prev ? pt.total - prev.total : 0;
        const tip = '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
          spirit: 'views', value: C.count(pt.total, lang()),
          title: L3('当时累计曝光', 'Cumulative views', '当時の累計表示数') + ' · ' + expHM(pt.ts),
          formula: prev ? L3('上次累计 ' + (gain < 0 ? '− 减少量' : '+ 新增量'), 'Previous total ' + (gain < 0 ? '− decrease' : '+ gain'), '前回累計 ' + (gain < 0 ? '− 減少分' : '+ 増加分')) : '',
          steps: prev ? [[t('上次累计'), exactCount(prev.total), expHM(prev.ts)],
            [gain < 0 ? L3('较上一点减少', 'Decrease', '前点より減少') : L3('较上一点新增', 'Gain since prev', '前点からの増加'), exactCount(Math.abs(gain)), '']] : [],
          source: L3('X 数据分析 · 概览的同步记录', 'X Analytics · Synced totals', 'X 分析 · 同期記録'),
          note: !prev ? L3('今日首次同步的累计曝光。', 'First recorded total today.', '本日最初の同期累計。') : '',
        }) + '</span>';
        return expHitHtml(g, i, tip, hitW);
      }).join('');
      const xAxis = expSparseAxis(trace, (pt) => expHM(pt.ts))
        .map((x) => x ? '<span style="left:' + g.pts[x.i].xPct.toFixed(2) + '%">' + esc(x.label) + '</span>' : '').join('');
      const head = '<span class="xexp-chart-t">' + esc(t('今日实时走势')) + '</span><span class="xexp-chart-cap">' +
        esc(L3('累计曝光 · 本地记录', 'Cumulative · local', '累計 · ローカル記録')) + '</span>';
      return expWaveBox(g, head, hits, xAxis, n > 12);
    }
    const head = '<span class="xexp-chart-t">' + esc(t('今日实时走势')) + '</span><span class="xexp-chart-cap">' +
      esc(L3('本地同步记录', 'Local trace', 'ローカル同期記録')) + '</span>';
    const trace = chart.trace || [];
    if (trace.length === 1) {
      const pt = trace[0];
      return '<div class="xexp-chart"><div class="xexp-chart-h">' + head + '</div>' +
        '<div class="xexp-chart-wait"><span>' + esc(L3(
          '已记下 ' + expHM(pt.ts) + ' 基准（' + C.count(pt.total, lang()) + '），下次同步后自动画出今日走势图',
          'Baseline saved at ' + expHM(pt.ts) + ' (' + C.count(pt.total, lang()) + '); trend chart appears on the next sync',
          expHM(pt.ts) + ' の基準（' + C.count(pt.total, lang()) + '）を記録済み、次回同期で推移図を表示')) + '</span></div></div>';
    }
    return '<div class="xexp-chart"><div class="xexp-chart-h">' + head + '</div>' +
      '<div class="xexp-chart-wait"><span>' + esc(L3('同步一次即可建立今日走势起点，之后每次同步自动描点画图。',
        'Sync once to start recording today\'s live trend chart.', '一度同期すれば本日の推移記録が始まります。')) + '</span>' +
      '<button type="button" class="xexp-mini" data-act="exp-sync"' + (expSyncing ? ' disabled aria-busy="true"' : '') + '>' +
      esc(expSyncing ? t('同步中…') : t('立即同步')) + '</button></div></div>';
  }
  /** 摘要区（原版 metricDetail + trendCalculation） */
  function expSummaryHtml(d) {
    const isToday = expState.scope === 'today';
    let detail = '', calc = '';
    if (isToday && expState.todayMode === 'published') {
      const k = expState.kind;
      const kindLb = k === 'article' ? t('文章') : k === 'reply' ? t('回复') : t('短帖');
      detail = metricDetailHtml({
        spirit: 'views', value: C.count((d.kindSums || {})[k] || 0, lang()),
        title: k === 'all' ? t('今日发布内容的累计曝光') : t('今日') + kindLb + t('的累计曝光'),
        source: t('X 数据分析 · 内容') + (d.syncedAt ? ' · ' + t('更新于 ') + expHM(d.syncedAt) : ''),
        note: (k === 'all' ? t('今日发布') : kindLb) + ' ' + (d.counts[k] || 0) + ' ' + t('条，按累计曝光排序。'),
      });
    } else if (isToday) {
      const live = d.live;
      const over = live && d.trackedSum > live.total ? d.trackedSum - live.total : 0;
      const postsOnly = !!(live && live.source === 'posts'); // 商店版 view.js:6052 postsOnly 口径
      const srcBase = !live ? '' : live.source === 'hourly' ? L3('X 数据分析 · 概览 · 逐小时汇总', 'X Analytics · Overview · Hourly views added up', 'X 分析 · 概要 · 時間別集計')
        : live.source === 'trace' ? L3('X 数据分析 · 概览 · 按同步记录估算本地当天曝光', 'X Analytics · Overview · Local day estimated from synced totals', 'X 分析 · 概要 · 同期記録から推定')
        : L3('X 数据分析 · 概览 · 当天累计曝光', 'X Analytics · Overview · Daily running total', 'X 分析 · 概要 · 当日累計');
      detail = metricDetailHtml({
        spirit: 'views', value: live ? C.count(live.total, lang()) : '—', title: L3('今日实时总曝光', 'Today live total', '本日リアルタイム総表示回数'), // 商店版 view.js:6059
        source: [srcBase, live && live.asOf && !postsOnly ? L3('截至 ', 'Through ', '時点 ') + expFmtDay(live.date) + ' ' + expHM(live.asOf) : ''].filter(Boolean).join(' · '),
        note: postsOnly ? L3('仅含已追踪的帖子，其他曝光暂时未知。', 'Only tracked posts are included. Other views are unknown.', '追跡済み投稿のみ。その他の表示数は不明です。') : '',
        formula: postsOnly ? L3('已追踪帖子的新增曝光相加', 'Sum of gains on tracked posts', '追跡済み投稿の増加表示の合計')
          : live ? (over > 0 ? t('帖子曝光 − 同步差额') : t('已归因到帖子 ＋ 未归因曝光')) : '',
        steps: [[t('已归因到帖子'), '+' + exactCount(d.trackedSum || 0), (d.counts.all || 0) + ' ' + t('篇')],
          live && !postsOnly ? (over > 0 ? [t('同步差额'), exactCount(over), t('单帖合计高于实时值')] : [t('未归因曝光'), exactCount(d.untracked || 0), '']) : null].filter(Boolean),
      });
      if (live && live.prevTotal != null) {
        const time = live.asOf ? ' ' + expHM(live.asOf) : '';
        calc = expTrendCalc({
          current: live.total, previous: live.prevTotal,
          labels: [t('今日'), t('昨日同期')],
          ranges: [expFmtDay(live.date) + time, expFmtDay(live.prevDate || EX.shiftDay(live.date, -1)) + time],
          note: live.partial ? L3('缺少零点记录，仅覆盖部分时段。', 'No midnight reading. Only part of today is covered.', '0時の記録がなく、一部時間帯のみ。')
            : live.estimated ? L3('昨日同期按已过时长折算。', 'Yesterday’s views are prorated to the same elapsed time.', '昨日の同時刻まで経過時間で換算。') : '',
        });
      }
    } else {
      const l7 = d.trend, showTotal = expState.chart === 'total' || !l7;
      const totalLabel = t('近 7 天总曝光'), verifiedLabel = t('近 7 天认证曝光');
      detail = metricDetailHtml({
        spirit: 'views',
        title: showTotal ? totalLabel : verifiedLabel,
        value: l7 ? '+' + C.count(showTotal ? l7.imp : l7.impV, lang()) : '—',
        formula: l7 ? (showTotal ? t('每日总曝光相加') : t('每日蓝V曝光相加')) : '',
        source: l7 ? L3('X 数据分析 · 概览', 'X Analytics · Overview', 'X 分析 · 概要') + ' · ' +
          (l7.days < 7 ? L3('仅含已同步的 ' + l7.days + ' 天', 'Only ' + l7.days + ' days synced', '同期済み ' + l7.days + ' 日のみ')
            : L3('按日汇总', 'Daily totals', '日別集計')) + ' · ' + expFmtRange(l7.from, l7.to) : '',
        summary: l7 ? (showTotal ? verifiedLabel : totalLabel) + ' ' + C.count(showTotal ? l7.impV : l7.imp, lang()) : '',
      });
      if (l7) {
        calc = expTrendCalc({
          current: showTotal ? l7.imp : l7.impV,
          previous: showTotal ? (l7.prevMatchedImp != null ? l7.prevMatchedImp : l7.prevImp)
            : (l7.prevMatchedImpV != null ? l7.prevMatchedImpV : l7.prevImpV),
          labels: [t('近 7 天'), t('前 7 天')],
          ranges: [expFmtRange(l7.from, l7.to), expFmtRange(EX.shiftDay(l7.from, -7), EX.shiftDay(l7.to, -7))],
          note: l7.matchedEstimated ? L3('前一周的最后一天按已过时长折算。', 'The last day of the prior week is prorated.', '前週の最終日は経過時間で換算。') : '',
        });
      }
    }
    return '<div class="xexp-summary">' + detail + calc + '</div>';
  }
  let expLastViewKey = '';
  function renderExposure() {
    ensureExpPortal();
    const d = exposureData();
    if (!d) { renderExposureAsync(); return; }
    const isToday = expState.scope === 'today';
    const isDelta = isToday ? expState.todayMode !== 'published' : expState.mode === 'delta';
    const kindLb = (k) => k === 'article' ? t('文章') : k === 'reply' ? t('回复') : t('短帖');
    const kindBtn = (k, lb) => '<button type="button" class="xexp-seg' + (expState.kind === k ? ' on' : '') + '" data-act="exp-kind" data-v="' + k + '" aria-pressed="' + (expState.kind === k) + '">' + esc(lb) + '<em>' + (d.counts[k] || 0) + '</em></button>';
    const kindPlural = (k) => k === 'article' ? L3('文章', 'Articles', '記事') : k === 'reply' ? L3('回复', 'Replies', '返信') : L3('短帖', 'Posts', '投稿'); // 商店版 view.js:107-109/6125 筛选钮复数，行内 chip 单数
    const filtersHtml = '<span class="xexp-segs xexp-filters">' + kindBtn('all', t('全部')) +
      ['post', 'article', 'reply'].map((k) => kindBtn(k, kindPlural(k))).join('') + '</span>';
    const modeBtn = (act, v, cur, lb) => '<button type="button" class="xexp-seg' + (cur === v ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '" aria-pressed="' + (cur === v) + '">' + esc(lb) + '</button>';
    const modeHtml = isToday
      ? '<span class="xexp-segs xexp-modes">' + modeBtn('exp-today-mode', 'published', expState.todayMode, t('今日发布')) +
        modeBtn('exp-today-mode', 'delta', expState.todayMode, t('今日新增曝光')) + '</span>'
      : '<span class="xexp-segs xexp-modes">' + modeBtn('exp-mode', 'published', expState.mode, t('近 7 天发布')) +
        modeBtn('exp-mode', 'delta', expState.mode, t('近 7 天新增')) + '</span>';
    const rows = d.rows.filter((x) => expState.kind === 'all' || EX.kindOf(x.post) === expState.kind);
    const totalPages = Math.max(1, Math.ceil(rows.length / EXP_PAGE));
    const page = Math.max(1, Math.min(totalPages, expState.page));
    const shown = rows.slice((page - 1) * EXP_PAGE, page * EXP_PAGE);
    const maxVal = Math.max(1, rows.length ? rows[0].delta : 0, ...shown.map((x) => x.delta));
    const showUntracked = isToday && isDelta && expState.kind === 'all' && (d.untracked || 0) > 0 && d.hasPosts && page === totalPages;
    const untrackedHtml = showUntracked ? (() => {
      const hm = d.sinceAt ? expHM(d.sinceAt) : '';
      const un = d.baseline === 'no_snap'
        ? [t('未归因曝光（老帖今日增量待建基准）'), t('先同步一次建立今日老帖基准，之后老帖每次新增曝光都会自动列在上方。'), true]
        : d.baseline === 'since_first'
          ? [t('未归因曝光（') + hm + t(' 建基准前老帖）'), t('建基准前产生的老帖曝光无法拆回单帖；明天起将自动衔接昨日基准覆盖全天。'), false]
          : [t('其他未归因曝光'), t('可能来自 90 天前旧帖、已删内容，或单帖与小时汇总之间的几分钟同步时差。'), false];
      return '<div class="xexp-untracked"><div class="xexp-untracked-b"><div class="xexp-untracked-t">' + esc(un[0]) + '</div>' +
        '<div class="xexp-untracked-d">' + esc(un[1]) + '</div>' +
        (un[2] ? '<button type="button" class="xexp-mini" data-act="exp-sync"' + (expSyncing ? ' disabled aria-busy="true"' : '') + '>' + esc(expSyncing ? t('同步中…') : t('立即同步')) + '</button>' : '') +
        '</div><div class="xexp-untracked-v">' + esc(C.count(d.untracked, lang())) + '</div></div>';
    })() : '';
    let listHtml;
    if (!d.hasPosts && !(isToday && !isDelta)) {
      listHtml = '<div class="xexp-empty"><p>' + esc(L3('还没有内容数据，打开一次「数据分析 › 内容」页同步后即可查看每篇帖子曝光。',
        'No post data yet. Open Analytics › Content once to load per-post views.',
        '投稿データがまだありません。「分析 › コンテンツ」を一度開いて同期してください。')) + '</p>' +
        '<a class="xexp-cta" href="https://x.com/i/account_analytics/content">' + // 商店版 view.js:6155 exp-cta 同页
        esc(L3('打开内容页同步 →', 'Open Content page →', 'コンテンツページを開く →')) + '</a></div>';
    } else if (!d.rows.length && !showUntracked) {
      const msg = isDelta ? t('已记录当前曝光基准，后续新增曝光会在自动或手动同步后出现在这里。')
        : isToday ? t('今天还没有发布内容。') : t('最近 7 天内暂无已发布内容。');
      listHtml = '<div class="xexp-empty"><p>' + esc(msg) + '</p>' +
        (isDelta ? '<button type="button" class="xexp-cta" data-act="exp-sync"' + (expSyncing ? ' disabled aria-busy="true"' : '') + '>' +
          esc(expSyncing ? L3('正在同步…', 'Syncing…', '同期中…') : t('立即同步')) + '</button>' : '') + '</div>';
    } else if (!shown.length && !showUntracked) {
      listHtml = '<div class="xexp-empty"><p>' + esc(L3('当前筛选下暂无' + kindLb(expState.kind) + '曝光记录。',
        'No ' + kindLb(expState.kind).toLowerCase() + ' items in this view.',
        '現在の絞り込みでは記録がありません。')) + '</p></div>';
    } else {
      listHtml = shown.map((x, i) => {
        const p = x.post || {};
        const rank = (page - 1) * EXP_PAGE + i + 1;
        const pct = x.delta > 0 ? Math.max(4, Math.round(x.delta / maxVal * 100)) : 0;
        // 商店版 view.js:6180-6182 + core/estimate.js:364-366 rate=engagements/impressions，
        // 无曝光为 0 且恒显「互动 x.x%」（含 0.0%）；engagements 缺失按赞+转+评求和
        const eng = p.engagements != null ? C.num(p.engagements)
          : C.num(p.likes) + C.num(p.reposts != null ? p.reposts : p.retweets) + C.num(p.replies);
        const rate = (p.views > 0 ? eng / Number(p.views) * 100 : 0).toFixed(1);
        const meta = [isToday && !isDelta && p.createdAt ? expHM(p.createdAt)
          : p.createdAt ? expFmtDay(EX.keyOf(p.createdAt, tzOffsetMin(p.createdAt))) : '',
          t('互动') + ' ' + rate + '%',
          p.bookmarks ? t('藏 ') + C.count(p.bookmarks, lang()) : ''].filter(Boolean).join(' · ');
        const kind = EX.kindOf(p);
        // 商店版 view.js:6173-6187 曝光行整行链原帖；url 缺失按 id 拼，
        // 皆无留非链接容器，不留 # 死链（radarPostUrl 口径 view.js:4187-4190）
        const rowUrl = radarPostUrl(p);
        const rowTag = rowUrl ? 'a' : 'div';
        return '<' + rowTag + ' class="xexp-row' + (rank <= 3 ? ' r' + rank : '') + '"' + (rowUrl ? ' href="' + esc(rowUrl) + '" target="_blank" rel="noopener noreferrer"' : '') + '>' +
          '<span class="xexp-rank">' + rank + '</span><span class="xexp-body"><span class="xexp-txt">' +
          esc(p.text ? [...String(p.text)].slice(0, 72).join('') + ([...String(p.text)].length > 72 ? '…' : '') /* 商店版 view.js:224 mapExposureItem 截 72 字 */
            : (kind === 'article' ? t('（文章）') : kind === 'reply' ? t('（回复）') : t('（无文字）'))) + '</span>' +
          '<span class="xexp-meta"><span class="xexp-chip' + (kind === 'reply' ? ' k-reply' : '') + '">' + esc(kindLb(kind)) + '</span>' +
          (x.isOlder && !isToday && isDelta ? '<span class="xexp-chip k-older">' + esc(t('老帖')) + '</span>' : '') +
          (meta ? '<span>' + esc(meta) + '</span>' : '') + '</span></span>' +
          '<span class="xexp-val"><span class="xexp-delta">' + (isDelta ? '+' : '') + C.count(x.delta, lang()) + '</span>' +
          '<span class="xexp-bar"><i style="width:' + pct + '%"></i></span>' +
          (isDelta ? '<span class="xexp-total">' + t('累计 ') + C.count(p.views, lang()) + '</span>' : '') + '</span></' + rowTag + '>';
      }).join('') + untrackedHtml;
    }
    const replyRatio = (d.sum || 0) > 0 ? (d.replySum || 0) / d.sum : 0;
    const footLeft = replyRatio >= 0.1 && !(isToday && !isDelta && expState.kind !== 'all')
      ? L3('其中回复占 ' + Math.round(replyRatio * 100) + '%，回复不计入收益', 'Replies account for ' + Math.round(replyRatio * 100) + '% (excluded from rewards)', '返信の割合 ' + Math.round(replyRatio * 100) + '%（報酬対象外）') // 商店版 view.js:6200
      : t('点击条目可直达原帖');
    const footRight = totalPages > 1
      ? '<div class="xexp-pager"><button type="button" class="xexp-pg-btn" data-act="exp-page" data-v="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>' + esc(t('上一页')) + '</button>' +
        '<span class="xexp-pg-num">' + page + ' / ' + totalPages + '</span>' +
        '<button type="button" class="xexp-pg-btn" data-act="exp-page" data-v="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + '>' + esc(t('下一页')) + '</button></div>'
      : '';
    let noteHtml = '';
    if (!(isToday && !isDelta)) {
      let noteText;
      if (isToday) {
        // 商店版 view.js:6040-6048：since_prev 才挂起算时刻，full_day 走通用注脚
        noteText = d.baseline === 'no_snap' ? L3('目前仅统计今天新发的帖子，老帖新增曝光待同步。', 'Only new posts are included until older posts sync.', '本日の新規投稿のみ、旧投稿は同期待ち。')
          : d.baseline === 'since_first' && d.sinceAt ? L3('新帖按全天估算，老帖从 ' + expHM(d.sinceAt) + ' 起算。', 'Estimated locally (older posts tracked since ' + expHM(d.sinceAt) + '; new posts full day), for reference only', '新規は終日、旧投稿は ' + expHM(d.sinceAt) + ' から推定。')
          : d.baseline === 'since_prev' && d.sinceAt ? L3('单帖新增曝光从 ' + expHM(d.sinceAt) + ' 起估算。', 'Estimated locally since ' + expHM(d.sinceAt) + ', for reference only', '投稿別増加は ' + expHM(d.sinceAt) + ' から推定。')
          : L3('单帖新增曝光按同步记录估算，仅供参考。', 'Estimated from local snapshots, for reference only', '同期記録から推定、参考値。');
      } else {
        noteText = (isDelta ? t('已追踪新增合计') : t('近 7 天新帖累计曝光')) + ' ' + (isDelta ? '+' : '') + C.count(d.sum || 0, lang()) + ' · ' + d.note;
      }
      noteHtml = '<div class="xexp-note">' + esc(t('X 数据分析 · 内容')) + ' · ' + esc(noteText) + '</div>';
    }
    const viewKey = expState.scope + ':' + expState.kind + ':' + (isToday ? expState.todayMode : expState.mode) + ':' + page;
    const oldList = expPortal.querySelector('.xexp-list');
    const keepTop = viewKey === expLastViewKey && oldList ? oldList.scrollTop : 0;
    expLastViewKey = viewKey;
    expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close">' +
      '<div class="xexp-modal" role="dialog" aria-modal="true" aria-label="' + esc(d.title) + '" data-stop="1">' +
      '<div class="xexp-head"><div class="xexp-title-row"><div class="xexp-title">' + esc(d.title) + '</div>' +
      '<div class="xexp-acts"><button type="button" class="xexp-share" data-act="exp-share" title="' + esc(t('分享曝光卡片')) + '" aria-label="' + esc(t('分享曝光卡片')) + '">' + IC.share + '<span>' + esc(t('分享图片')) + '</span></button>' +
      '<button type="button" class="xexp-close" data-act="exp-close" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">✕</button></div></div>' +
      expSummaryHtml(d) + expChartHtml(d) + noteHtml +
      '<div class="xexp-toolbar">' + filtersHtml + modeHtml + '</div></div>' +
      '<div class="xexp-list">' + listHtml + '</div>' +
      '<div class="xexp-foot"><span>' + esc(footLeft) + '</span>' + footRight + '</div>' +
      '</div></div>';
    if (keepTop) { const nl = expPortal.querySelector('.xexp-list'); if (nl) nl.scrollTop = keepTop; }
    hideTip();
  }

  function openExposure(scope) {
    // 原版 openExposureModal 默认模式：今日有发布数据→今日发布，否则新增；
    // 近7天快照覆盖满 7 天→新增，否则发布。
    const hasPublished = !!(contentSync && Array.isArray(contentSync.posts) && contentSync.posts.length);
    let covered = 0;
    try { covered = EX.snapKeys(snaps, 7, EX.keyOf(Date.now(), tzOffsetMin(Date.now())), tzOffsetMin).length; } catch (e) {}
    expState = { scope, kind: 'all', mode: covered >= 7 ? 'delta' : 'published', todayMode: hasPublished ? 'published' : 'delta', chart: 'blue', page: 1 };
    expCache = null;
    expLastViewKey = '';
    renderExposureAsync();
  }

  function closeExposure() { expRenderSeq++; expLastViewKey = ''; if (expPortal) { expPortal.remove(); expPortal = null; } unlockScroll('exposure'); } // v1.9.228 根治关闭卡死：旧版只清 innerHTML，全屏 fixed portal 空壳仍拦截整页点击

  function shareCopyText() {
    const d = exposureData();
    if (!d) return '';
    const total = d.rows.reduce((sum, x) => sum + C.num(x.delta), 0);
    const top = d.rows.reduce((m, x) => Math.max(m, C.num(x.delta)), 0);
    const scope = expState.scope === 'today' ? t('今日') : t('近 7 天');
    return C.shareCopy(shareMood, { total, top, items: d.rows.length, scope }, lang());
  }
  function copyShareCopy() {
    const text = shareCopyText();
    try { navigator.clipboard.writeText(text).then(() => showFlash(t('文案已复制')), () => showFlash(t('复制失败，请手动选中复制'))); }
    catch (e) { showFlash(t('复制失败，请手动选中复制')); }
  }
  function fillShareCopy() {
    // 只打开 X 发帖页预填文案，发布与否由用户在 X 页面决定（不自动发布）
    try { window.open('https://x.com/intent/post?text=' + encodeURIComponent(shareCopyText()), '_blank', 'noopener'); } catch (e) {}
  }
  /** 分享图片：原版曝光分享卡（share.js collectExposure/drawExposureCard，A区移植）；
   *  分享模块未就绪时回退复制摘要。 */
  function shareExposure() {
    const d = exposureData();
    if (!d) { renderExposureAsync(); return; }
    const SP = G.XAM && G.XAM.SharePoster;
    if (!SP || !SP.openSharePoster) {
      const text = [d.title, d.note].concat(d.kpis.map((k) => k[0] + ' ' + k[1])).join('\n');
      try {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        const okCopy = document.execCommand('copy'); document.body.removeChild(ta);
        showFlash(okCopy ? t('已复制曝光明细摘要') : t('复制失败，请手动截图分享'));
      } catch (e) { showFlash(t('复制失败，请手动截图分享')); }
      return;
    }
    const dm = (cycle && cycle.dmodel) || {};
    const live = d.live || dm.todayLive || null;
    const daily = (cycle && cycle.daily) || {};
    const endKey = dm.lastDay || d.today;
    const daily7 = [];
    for (let i = 6; i >= 0; i--) {
      const key = EX.shiftDay(endKey, -i);
      const row = daily[key] || {};
      daily7.push({ date: key, imp: C.num(row.imp), impV: C.num(row.impV) });
    }
    const l7 = dm.last7 || null;
    const base = sharePosterData();
    const model = Object.assign({}, base, {
      today: live ? { date: live.date || d.today, total: live.total, estVerified: live.estVerified,
        changePct: live.changePct, share: live.share } : null,
      todayHourly: dm.todayHourly || null,
      todayTrace: dm.todayTrace || null,
      daily7,
      trend: l7 ? { sum: l7.impV, changePct: l7.deltaPct } : null,
      trendTotal: l7 ? { sum: l7.imp, changePct: l7.impDeltaPct } : null,
      exposure: {
        today: { day: d.day || d.today, items: d.rows, counts: d.counts,
          trackedSum: d.trackedSum != null ? d.trackedSum : d.sum,
          published: expState.todayMode === 'published'
            ? { day: d.day || d.today, items: d.rows, counts: d.counts } : null },
        range7: {
          published: expState.mode === 'published' ? { items: d.rows, sum: d.sum, counts: d.counts, coveredDays: d.coveredDays } : null,
          delta: expState.mode === 'delta' ? { items: d.rows, sum: d.sum, counts: d.counts, coveredDays: d.coveredDays } : null,
        },
      },
    });
    SP.openSharePoster(model, { lang: lang(), exposure: {
      scope: expState.scope === 'today' ? 'today' : '7d', kind: expState.kind,
      mode: expState.scope === 'today' ? expState.todayMode : expState.mode,
      chartMetric: expState.chart === 'blue' ? 'impV' : 'imp',
    } });
  }

  /** 今日走势数据（原版三段）：官方逐小时 → 本地累计差分逐小时 → 累计 trace → 等待基准 */
  function hourlyChart(dm, today, tz) {
    const official = dm && Array.isArray(dm.todayHourly) && dm.todayHourly.length >= 3
      ? dm.todayHourly.filter((h) => h && Number.isFinite(h.ts)).map((h) => ({ ts: h.ts, imp: Math.max(0, Number(h.imp) || 0) }))
      : null;
    const trace = dm && Array.isArray(dm.todayTrace)
      ? dm.todayTrace.filter((p) => p && Number.isFinite(p.ts) && Number.isFinite(p.total)) : [];
    // 原版 deriveHourlyFromTrace：按小时取最后累计值，相邻小时差分
    let derived = null;
    if (!official && trace.length >= 4) {
      const byHour = new Map();
      for (const pt of trace) byHour.set(Math.floor(pt.ts / 3600000) * 3600000, pt.total);
      const hourKeys = Array.from(byHour.keys()).sort((a, b) => a - b);
      if (hourKeys.length >= 4) {
        derived = [];
        for (let i = 1; i < hourKeys.length; i++) {
          derived.push({ ts: hourKeys[i], imp: Math.max(0, byHour.get(hourKeys[i]) - byHour.get(hourKeys[i - 1])) });
        }
        if (derived.length < 3) derived = null;
      }
    }
    const hours = official || derived;
    if (hours) {
      return { kind: 'hours', hours, official: !!official,
        vals: hours.map((h) => ({ x: expHM(h.ts), v: h.imp })), label: t('每小时新增 · 本地记录'), hasData: true };
    }
    if (trace.length >= 2) {
      let pts = trace;
      if (trace.length > 24) { // 原版降采样到 24 点
        pts = [];
        for (let i = 0; i < 23; i++) pts.push(trace[Math.round((i / 23) * (trace.length - 1))]);
        pts.push(trace[trace.length - 1]);
      }
      return { kind: 'trace', trace: pts,
        vals: pts.map((p) => ({ x: expHM(p.ts), v: p.total })), label: t('今日实时走势'), hasData: true };
    }
    return { kind: 'wait', trace, vals: [], label: t('今日实时走势'), hasData: false };
  }

  /** 近7天每日走势：总曝光 imp / 蓝V impV + 前日值（悬浮对比） */
  function dailyChart(dm, mine, snaps, tz) {
    const daily = (cycle && cycle.daily) || {};
    const vals = [];
    const endKey = (dm && dm.lastDay) || EX.keyOf(Date.now(), tz);
    for (let i = 6; i >= 0; i--) {
      const key = EX.shiftDay(endKey, -i);
      const row = daily[key] || {};
      const prev = daily[EX.shiftDay(key, -1)] || {};
      const total = Number.isFinite(Number(row.imp)) ? Number(row.imp) : 0;
      const blue = Number.isFinite(Number(row.impV)) ? Number(row.impV) : 0;
      vals.push({ x: expFmtDay(key), key, total, blue,
        prevTotal: Number.isFinite(Number(prev.imp)) ? Number(prev.imp) : null,
        prevBlue: Number.isFinite(Number(prev.impV)) ? Number(prev.impV) : null });
    }
    return { vals, label: t('近 7 天每日走势') };
  }

  // 今日发布只认 X 数据分析「内容」同步的本人帖子（contentPageQuery 累积库）：
  // 时间线归档会把刷到的每条回复都算进来，条数与曝光都与原版口径不一致。
  function contentPostsToday() {
    const tz = tzOffsetMin(Date.now());
    const todayKey = EX.keyOf(Date.now(), tz);
    const me = account ? String(account.handle || '').replace(/^@/, '').toLowerCase() : '';
    const syncHandle = contentSync && contentSync.handle
      ? String(contentSync.handle).replace(/^@/, '').toLowerCase() : '';
    const syncedAt = contentSync ? C.num(contentSync.updatedAt) : 0;
    if (me && syncHandle && syncHandle !== me) return { rows: [], counts: { post: 0, article: 0, reply: 0 }, syncedAt: 0, todayKey, tz };
    const byId = new Map();
    for (const p of ((contentSync && contentSync.posts) || [])) {
      if (!p || !p.id || !C.num(p.createdAt) || C.num(p.createdAt) > Date.now()) continue;
      if (EX.keyOf(C.num(p.createdAt), tzOffsetMin) !== todayKey) continue;
      byId.set(String(p.id), p);
    }
    const rows = Array.from(byId.values())
      .map((p) => {
        // 旧同步存下的空正文用本地归档/雷达同 id 正文回填，不等下一次同步才显示
        let text = String(p.text || p.title || '').trim();
        if (!text) {
          const a = postArchive && postArchive[String(p.id)];
          text = String((a && (a.txt || a.text)) || '').trim();
          if (!text) {
            const r = (Array.isArray(radarItems) ? radarItems : []).find((x) => String(x.id) === String(p.id));
            text = String((r && r.text) || '').trim();
          }
        }
        return Object.assign({}, p, { text, views: C.num(p.views != null ? p.views : p.impressions) });
      })
      .sort((a, b) => b.views - a.views || C.num(b.createdAt) - C.num(a.createdAt));
    const counts = { post: 0, article: 0, reply: 0 };
    rows.forEach((p) => { counts[EX.kindOf(p)]++; });
    return { rows, counts, syncedAt, todayKey, tz };
  }
  function todayPublished() { return contentPostsToday(); }
  /** 今日实时悬浮照原版 renderTrend（view.js:965-1005）：comparisonTip + 今日发布列表；
   *  约蓝V行独立 detailTip；近7天 weeklyTip。 */
  function renderLiveTip(live) {
    const day = String(live.date || '').slice(5).replace(/-/g, '.');
    const prevDay = String(live.prevDate || '').slice(5).replace(/-/g, '.');
    const pub = contentPostsToday();
    const rows = pub.rows.slice().sort((a, b) => C.num(b.views) - C.num(a.views));
    const counts = { post: 0, article: 0, reply: 0 };
    rows.forEach((x) => { counts[EX.kindOf(x)]++; });
    const kindLabel = (k) => k === 'article' ? t('文章') : k === 'reply' ? t('回复') : t('短帖');
    const kindPlural = (k) => k === 'article' ? L3('文章', 'Articles', '記事') : k === 'reply' ? L3('回复', 'Replies', '返信') : L3('短帖', 'Posts', '投稿');
    const kindFallback = (k) => k === 'article' ? t('（文章）') : k === 'reply' ? t('（回复）') : t('（无文字）');
    // 商店版 view.js:1005-1028 todayPublicationList + 236-255 publishedToday：
    // 无今日发布且内容同步不是今天→同步提示；排行行带曝光条（max 6%）、空文案按类型、
    // 来源带同步时刻、点击提示仅有帖时。
    const pubSyncedToday = pub.syncedAt && EX.keyOf(pub.syncedAt, tzOffsetMin(pub.syncedAt)) === pub.todayKey;
    const maxImp = Math.max(1, ...rows.slice(0, 5).map((x) => C.num(x.views)));
    const pubHtml = !rows.length && !pubSyncedToday
      ? '<div class="xwb-tip-tn">' + esc(L3('同步 X 数据分析的「内容」后可查看今日发布。', 'Sync X Analytics · Content to see today’s posts.', 'X 分析の「コンテンツ」を同期すると本日の投稿を見られます。')) + '</div>'
      : '<div class="xwb-sw-posts"><div class="xwb-sw-posts-h"><span>' +
      esc(t('今日发布 · 共 ') + rows.length + t(' 条')) + '</span><em>' + (rows.length ? esc(t('按曝光排序')) : '') + '</em></div>' +
      '<div class="xwb-pub-counts">' + ['post', 'article', 'reply'].map((k) =>
        '<span>' + esc(kindPlural(k)) + '<b>' + counts[k] + '</b></span>').join('') + '</div>' +
      rows.slice(0, 5).map((x, i) => {
        const url = /^\d+$/.test(String(x.id || '')) ? 'https://x.com/i/status/' + x.id : '';
        const tag = url ? 'a' : 'div';
        const attrs = url ? ' href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"' : '';
        const pctW = C.num(x.views) > 0 ? Math.max(6, Math.round(C.num(x.views) / maxImp * 100)) : 0;
        return '<' + tag + ' class="xwb-sw-post sw-post"' + attrs + '><span class="xwb-sw-rk' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</span>' +
        '<span class="xwb-sw-body sw-body"><span class="xwb-sw-chip sw-chip' + (EX.kindOf(x) === 'reply' ? ' k-reply' : '') + '">' + esc(kindLabel(EX.kindOf(x))) + '</span>' +
        '<span class="xwb-sw-txt sw-txt">' + esc(String(x.text || x.title || '').replace(/\s+/g, ' ').trim() || kindFallback(EX.kindOf(x))) + '</span>' + (url ? TIP_POST_BADGE_HTML : '') + '</span>' +
        '<span class="xwb-sw-right"><span class="xwb-sw-val">' + esc(C.count(C.num(x.views), lang())) + '</span>' +
        '<span class="xwb-sw-bar"><i style="width:' + pctW + '%"></i></span></span></' + tag + '>';
      }).join('') +
      '<div class="xwb-pub-source"><span>' + esc(t('X 数据分析 · 内容') + (pub.syncedAt ? ' · ' + folTimeHM(pub.syncedAt) : '')) + '</span>' +
      (rows.length ? '<span>' + esc(t('点击卡片看明细')) + '</span>' : '') + '</div></div>';
    const asOfTime = live.asOf ? ' ' + folTimeHM(live.asOf) : '';
    const c = expComparison({ current: live.total, previous: live.prevTotal,
      labels: [t('今日'), t('昨日同期')], ranges: [day + asOfTime, prevDay + asOfTime] });
    return metricDetailHtml({ spirit: 'views', title: t('今日实时曝光 · ') + day,
      value: C.count(live.total, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct),
      formula: c.formula, steps: c.steps,
      source: live.source === 'posts'
        ? L3('X 数据分析 · 内容 · 按已追踪的帖子新增曝光估算', 'X Analytics · Content · Estimated from tracked post gains', 'X 分析 · コンテンツ · 追跡投稿の増加から推定')
        : t('X 数据分析 · 概览') + (live.source === 'hourly' ? t(' · 逐小时汇总') : live.source === 'trace' ? t(' · 按同步记录估算本地当天曝光') : t(' · 当天累计曝光')),
      note: live.partial ? t('缺少零点记录，仅覆盖部分时段。') : live.estimated ? t('昨日同期按已过时长折算。') : '' }) + pubHtml;
  }
  function renderLiveEstTip(live) {
    const cyc = cycle || {};
    return metricDetailHtml({ spirit: 'views', title: t('今日蓝V曝光预估'),
      value: t('约 ') + C.count(live.estVerified, lang()),
      formula: t('今日总曝光 × 参考蓝V占比'),
      steps: [[t('今日总曝光'), exactCount(live.total)],
        [t('参考蓝V占比'), ((live.share || 0) * 100).toFixed(2) + '%']],
      source: live.source === 'posts'
        ? L3('X 数据分析 · 内容 · 按已追踪的帖子新增曝光估算', 'X Analytics · Content · Estimated from tracked post gains', 'X 分析 · コンテンツ · 追跡投稿の増加から推定')
        : t('X 数据分析 · 概览') + (live.source === 'hourly' ? t(' · 逐小时汇总') : live.source === 'trace' ? t(' · 按同步记录估算本地当天曝光') : t(' · 当天累计曝光')),
      // 商店版 view.js:1328-1330：占比来源认 sincePayout 窗口，无则近 7 天（此前误用预估窗口）
      note: live.shareSource === 'cycle' && live.shareFrom && live.shareTo
        ? L3('按 ' + expoRange(live.shareFrom, live.shareTo) + ' 的蓝V占比估算。',
            'Estimated using the verified share for ' + expoRange(live.shareFrom, live.shareTo) + '.',
            expoRange(live.shareFrom, live.shareTo) + ' の認証比率で推定。')
        : t('按概览中近 7 天的蓝V占比估算。') });
  }
  function renderWeekTip(l7) {
    // 商店版 view.js:978-988 weekComparison：基准为折算后 prev、两段日期范围；
    // 867-874 weekSource：覆盖<7 天标仅含已同步天数。
    const c = expComparison({ current: l7.impV,
      previous: l7.prevMatchedImpV != null ? l7.prevMatchedImpV : l7.prevImpV,
      labels: [t('近 7 天'), t('前 7 天')],
      ranges: [expoRange(l7.from, l7.to), expoRange(addDaysStr(l7.from, -7), addDaysStr(l7.to, -7))] });
    return metricDetailHtml({ spirit: 'views', title: t('近 7 天认证曝光'),
      value: '+' + C.count(l7.impV, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct),
      formula: c.formula, steps: c.steps,
      source: t('X 数据分析 · 概览') + (l7.days < 7
        ? L3(' · 仅含已同步的 ' + l7.days + ' 天', ' · Only ' + l7.days + ' days synced', ' · 同期済み ' + l7.days + ' 日のみ')
        : t(' · 按日汇总')),
      note: l7.matchedEstimated ? t('前一周的最后一天按已过时长折算。') : '' });
  }

  let prevLiveTotal = null, prevLiveDate = '';
  function renderLiveCards() {
    const dm = (cycle && cycle.dmodel) || {};
    const live = dm.todayLive, l7 = dm.last7;
    // 今日实时数字变化动效：同日数值变化才播（首渲染/跨日不播），增绿升、减红降
    let liveTickCls = '';
    if (live && Number.isFinite(live.total)) {
      if (prevLiveTotal != null && prevLiveDate === String(live.date || '') && live.total !== prevLiveTotal) {
        liveTickCls = live.total > prevLiveTotal ? ' is-tick-up' : ' is-tick-down';
      }
      prevLiveTotal = live.total; prevLiveDate = String(live.date || '');
    }
    const spark = (dm.spark || []).map((x) => C.num(x.value));
    // 今日实时对比诊断：百分比与原版不一致时，日志定位输入（昨日同期基准/asOf/来源/折算标记）
    if (live && live.total !== renderLiveCards._diagTotal) {
      renderLiveCards._diagTotal = live.total;
      try { console.info('[x-helper] today-live', { total: live.total, prevTotal: live.prevTotal, changePct: live.changePct, asOf: live.asOf ? new Date(live.asOf).toISOString() : null, source: live.source, estimated: live.estimated, partial: live.partial, date: live.date }); } catch (e) {}
    }
    const verifiedOk = !!(cycle && cycle.verifiedOk);
    // 商店版 view.js:1300-1302 renderTrend：无 trend 数据整卡不渲染（此前自创空卡
    // 空卡文案，原版无此文案）；「暂无可比数据」只在悬浮明细
    // summary（view.js:965 comparisonData），卡面 renderMetricChange 无数据返回 ''（845-847）。
    if (!live && !l7) return '';
    const delta = (n) => Number.isFinite(n) ? metricChangeHtml(n / 100) : '';
    const chevron = '<i class="xwb-live-more" aria-hidden="true">›</i>';
    // 近7天小曲线对齐原版 sparkline(compact)：W120 H22 PAD_T3 PAD_B20 X_PAD3，
    // cubicSmoothPath 中点贝塞尔、渐变面积 .20→.01、末点圆点；数据 14 天 impV 同原版。
    const miniSpark = spark.length >= 2
      ? (() => {
        const W = 120, H = 22, PAD_T = 3, PAD_B = H - 2, X_PAD = 3, spanY = PAD_B - PAD_T;
        const max = Math.max.apply(null, spark.concat([1])), n = spark.length;
        const pts = spark.map((v, i) => {
          const val = Math.max(0, Number(v) || 0);
          const x = X_PAD + (i / (n - 1)) * (W - 2 * X_PAD);
          const y = PAD_B - (val / max) * spanY;
          return { x, y, xPct: (x / W) * 100, yPct: (y / H) * 100 };
        });
        const linePath = expCubicPath(pts);
        const areaPath = linePath + ' L ' + pts[n - 1].x.toFixed(1) + ',' + PAD_B + ' L ' + pts[0].x.toFixed(1) + ',' + PAD_B + ' Z';
        const last = pts[n - 1];
        return '<span class="xwb-spark-wrap" aria-hidden="true"><svg class="xwb-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
          '<defs><linearGradient id="xwb-sp-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1d9bf0" stop-opacity="0.20"/><stop offset="100%" stop-color="#1d9bf0" stop-opacity="0.01"/></linearGradient></defs>' +
          '<path d="' + areaPath + '" fill="url(#xwb-sp-grad)"/>' +
          '<path class="xwb-spark-ln" d="' + linePath + '" vector-effect="non-scaling-stroke"/></svg>' +
          '<i class="xwb-spark-dot" style="left:' + last.xPct.toFixed(2) + '%;top:' + last.yPct.toFixed(2) + '%"></i></span>';
      })()
      : '';
    const todayTip = live ? '<span class="xwb-tip-src" hidden>' + renderLiveTip(live) + '</span>' : '';
    // 商店版 view.js:1300-1343 renderTrend：只有近7天（无今日）整行单卡，不占半格
    return '<div class="xwb-live-grid"' + ((live && l7) ? '' : ' style="grid-template-columns:minmax(0,1fr)"') + '>' +
      (live ? '<div class="xwb-live-card xwb-live-today xwb-live-open" role="button" tabindex="0" data-act="exp-open" data-v="today" data-xwb-tip="live-today-wide">' + todayTip +
        '<div class="xwb-live-hd"><span><i class="xwb-live-dot"></i><span>' + t('今日实时') + '</span></span>' + chevron + '</div>' +
        '<div class="xwb-live-val"><b class="xwb-live-num' + liveTickCls + '" data-live-total="' + Math.round(live.total) + '">' + C.count(live.total, lang()) + '</b>' + (Number.isFinite(live.changePct) ? delta(live.changePct) : '') + '</div>' +
        (verifiedOk && live.estVerified != null ? '<span class="xwb-live-sub" data-xwb-tip="live-est"><span class="xwb-tip-src" hidden>' + renderLiveEstTip(live) + '</span>' + IC.verified +
          '<span>' + t('约 ') + C.count(live.estVerified, lang()) + (Number.isFinite(live.share) ? '<span class="xwb-live-sub-pct"> (' + Math.round(live.share * 100) + '%)</span>' : '') + '</span></span>' : '') + // 商店版 view.js:1325-1330 sharePct=null 不挂百分比
        '</div>' : '') +
      (l7 ? '<div class="xwb-live-card xwb-live-7d xwb-live-open" role="button" tabindex="0" data-act="exp-open" data-v="7d" data-xwb-tip="live-7d"><span class="xwb-tip-src" hidden>' + renderWeekTip(l7) + '</span>' +
        '<div class="xwb-live-hd xwb-live-7d-h"><span>' + t('近 7 天认证曝光') + '</span>' + chevron + '</div>' +
        '<div class="xwb-live-val"><b class="xwb-live-num">' + (verifiedOk ? '+' + C.count(l7.impV, lang()) : '—') + '</b>' +
        (Number.isFinite(l7.deltaPct) ? delta(l7.deltaPct) : '') + '</div>' +
        miniSpark + '</div>' : '') +
      '</div>';
  }

  /** 归档里的本人原帖：会话内没刷到也能出图，不额外请求，只来自已落库的 xam_post_archive_v1 */
  let archiveCacheRef = null, archiveCacheMe = '', archiveCacheOut = null;
  function archiveHitPosts() {
    const me = account ? String(account.handle || '').replace(/^@/, '').toLowerCase() : '';
    if (!me || !postArchive || typeof postArchive !== 'object') return [];
    if (archiveCacheRef === postArchive && archiveCacheMe === me && archiveCacheOut) return archiveCacheOut;
    const out = [];
    const cutoff = Date.now() - 31 * 86400000;
    for (const id in postArchive) {
      const p = postArchive[id];
      if (!p || p.kind === 'rt') continue;
      if (C.num(p.ts || p.t) && C.num(p.ts || p.t) < cutoff) continue;
      const h = String(p.h || p.handle || '').toLowerCase();
      if (h !== me) continue;
      const c = (p.counts && typeof p.counts === 'object') ? p.counts : {};
      const pid = String(p.id || id);
      out.push({
        id: pid,
        authorHandle: h,
        text: String(p.txt || ''),
        views: C.num(c.view != null ? c.view : c.views),
        likes: C.num(c.like),
        reposts: C.num(c.rt),
        replies: C.num(c.rep),
        bookmarks: C.num(c.bm),
        kind: p.kind || '', isReply: p.kind === 'reply' || !!p.isReply,
        hasImage: !!(p.hasImage || p.img), hasVideo: !!p.hasVideo, thumb: p.thumb || '',
        createdAt: C.num(p.ts || p.t),
        url: 'https://x.com/' + h + '/status/' + encodeURIComponent(pid)
      });
    }
    out.sort((a, b) => b.createdAt - a.createdAt);
    archiveCacheRef = postArchive; archiveCacheMe = me;
    archiveCacheOut = out.slice(0, 3000);
    return archiveCacheOut;
  }

  /** 本次会话捕获 + 已归档本人帖，按 id 去重（会话数据优先） */
  function hitPool() {
    const seen = new Set();
    const out = [];
    (Array.isArray(radarItems) ? radarItems : []).concat(archiveHitPosts()).forEach((tw) => {
      const id = tw && String(tw.id || '');
      if (!id || seen.has(id)) return;
      seen.add(id);
      out.push(tw);
    });
    return out;
  }

  /** 归档一落库就刷新今日开盘快照（只写本机 storage，零额外请求） */
  let lastSnapRefreshAt = 0;
  function refreshSnapshots() {
    if (!postArchive || typeof postArchive !== 'object') return;
    // 防卡死：归档在时间线滚动时高频落库，逐次全量快照+JSON 对比会堵死主线程。
    // 节流到 60 秒一次，且只做廉价变化判断，不再 stringify 整个快照。
    const nowMs = Date.now();
    if (nowMs - lastSnapRefreshAt < 60000) return;
    lastSnapRefreshAt = nowMs;
    const tzOff = tzOffsetMin(nowMs);
    const day = EX.keyOf(nowMs, tzOff);
    const next = EX.ensureSnapshot(snaps, postArchive, day, nowMs, tzOffsetMin);
    // 修剪 14 天前快照，防止 snaps 无限膨胀
    const cutoffDay = EX.keyOf(nowMs - 14 * 86400000, tzOff);
    for (const k of Object.keys(next)) if (k < cutoffDay) delete next[k];
    snaps = next;
    // 已有 60 秒节流，节流后无条件落盘：结转值/新帖0基准/last 更新键数不变也要写，刷新不回退
    try { chrome.storage.local.set({ [SNAP_KEY]: snaps }); } catch (e) {}
  }

  /** 近期我的爆款：从时间线捕获 + 本地归档的本人推文算，附本地可解释的爆款公式统计 */
  /** 爆款公式 bullet：对齐参考图，前缀（开头/选题：等）加粗 */
  function formulaBulletsHtml(list) {
    const cycle = ['sparkle', 'tplList', 'clock'];
    const pick = (txt, i) => /开头|钩子|hook|冒頭|フック/i.test(txt) ? 'sparkle'
      : /结构|公式|structure|構成/i.test(txt) ? 'tplList'
      : /时间|时段|发布|timing|時間|投稿/i.test(txt) ? 'clock'
      : /互动|评论|收藏|engagement|反応/i.test(txt) ? 'interest'
      : /字数|篇幅|length|文字数/i.test(txt) ? 'doc'
      : cycle[i % cycle.length];
    return '<ul class="xwb-formula-bullets">' + (list || []).slice(0, 3).map((b, i) => { // 三条结构对齐原版
      const s = String(b || '');
      const m = s.match(/^([^：:]{2,16}[：:])([\s\S]*)$/);
      return '<li><span class="xwb-formula-bico" aria-hidden="true">' + ic(pick(s, i)) + '</span><span>' +
        (m ? '<b>' + esc(m[1]) + '</b>' + esc(m[2]) : esc(s)) + '</span></li>';
    }).join('') + '</ul>';
  }
  // 引擎徽章：图标+文字（Grok 引擎用 Grok 分身图，自定义用齿轮分身图）
  function engineBadgeHtml() {
    const mode = brain() ? brain().resolveEngine(settings)
      : (/grok|x\.ai/i.test(String((aiCfg && (aiCfg.model || aiCfg.base)) || '')) ? 'grok' : 'custom');
    const mascot = Sprite.ENGINE_MASCOT_SVGS ? (Sprite.ENGINE_MASCOT_SVGS[mode] || Sprite.ENGINE_MASCOT_SVGS.custom) : '';
    const label = mode === 'grok' ? 'Grok' : mode === 'pro' ? 'Pro' : 'AI';
    return '<span class="xwb-formula-badge">' + (mascot ? '<span class="xwb-engine-ico" aria-hidden="true">' + mascot + '</span>' : ic('sparkle')) +
      label + '</span>';
  }

  /** 公式卡底行：traits 照商店版 estimate.insights（core topTraits 算好文案），
   *  图标按维度配；样本<3 无 traits 时保留旧平均字数回退，≥3 无 trait 不硬凑。 */
  function formulaStatsLine(r) {
    const s = r && r.formulaStats;
    const seg = (icon, txt) => '<span class="xwb-formula-stat">' + ic(icon) + esc(txt) + '</span>';
    if (s && Array.isArray(s.traits) && s.traits.length) {
      const icons = { media: 'doc', hour: 'clock', length: 'tplStory' };
      return s.traits.map((tr) => seg(icons[tr.kind] || 'doc', tr.text))
        .join('<span class="xwb-formula-dot" aria-hidden="true">·</span>');
    }
    if (s && s.sampleCount >= 3) return '';
    return seg('doc', t('平均') + ' ' + (r && r.avgChars) + ' ' + t('字'));
  }

  function renderHits() {
    const r = C.buildHitPosts(hitPool(), account ? account.handle : '', Date.now(),
      { days: hitDays, sortBy: hitSort, kind: hitKind, lang: lang(), hourOf: (ts) => new Date(ts + tzOffsetMin(ts) * 60000).getUTCHours() });
    // 参考版：短帖带文档图标、文章带文章图标，图标随按钮选中态反白
    // 商店版 view.js:2267-2272 TAB_ICONS：短帖对话气泡/文章折角文档，13px 描边 1.6
    const kindIco = {
      short: '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/><path d="M5 6.2h6M5 8.2h3.5"/></svg>',
      article: '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 1.8h5.5l3 3v9.4H4z"/><path d="M9.5 1.8v3h3M6 8h4.5M6 10.5h4.5"/></svg>'
    };
    const kinds = [['short', L3('短帖', 'Posts', '投稿')], ['article', L3('文章', 'Articles', '記事')]]; // 商店版 view.js:2276 段标签复数
    const days = [[7, L3('近 7 天', '7 days', '直近7日')], [30, t('近 30 天')]]; // 商店版 view.js:2277 rng
    const sorts = [['views', t('曝光')], ['eng', L3('互动率', 'Eng. rate', 'エンゲージメント率')]]; // 商店版 view.js:2277 排序段英文 Eng. rate
    const bar = (pairs, cur, act, cls) => '<div class="xwb-hit-filters ' + cls + '">' + pairs.map(([v, lb]) =>
      '<button type="button" class="' + (String(cur) === String(v) ? 'on' : '') + '" data-act="' + act + '" data-v="' + esc(String(v)) + '" aria-pressed="' + (String(cur) === String(v)) + '">' +
      (kindIco[v] ? '<i class="xwb-hit-ico">' + kindIco[v] + '</i>' : '') + esc(lb) + '</button>').join('') + '</div>';
    const BCf = G.XAM && G.XAM.BenchmarksCore;
    const sliceKey = BCf && BCf.formulaSliceKey ? BCf.formulaSliceKey({ kind: hitKind, rangeDays: hitDays, sortBy: hitSort, lang: lang() }) : '';
    const mfEntry = myFormula && myFormula.slices ? myFormula.slices[sliceKey] : null;
    // 切片缓存过期/缺失且样本够时自动刷新（每切片只试一次，避免渲染循环）
    if (BCf && BCf.shouldRefreshFormula && r.items.length >= 3 && !wbAiBusy &&
        BCf.shouldRefreshFormula({ topCount: r.items.length, entry: mfEntry, topSig: BCf.topSignature(r.items), now: Date.now() }).refresh &&
        formulaAutoTried !== sliceKey) {
      formulaAutoTried = sliceKey;
      setTimeout(() => genMyFormula(false), 0);
    }
    const mfTopics = mfEntry && mfEntry.topics && mfEntry.topics.length ? mfEntry.topics : [];
    // 商店版 view.js:2297 topics 随公式切片，不串全局 myFormula.topics
    const topicsHtml = mfTopics.length
      ? '<div class="xwb-topic-hd xwb-topic-hd2"><span>' + ic('sparkle') + ' ' + t('近期建议选题') + '</span><span class="xwb-topic-hint">' + t('一键填入去写稿') + '</span></div>' +
        mfTopics.map((tp) =>
           '<button type="button" class="xwb-topicrow" data-act="topic-draft" data-v="' + esc(tp) + '"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '"><span class="xwb-topictext">' + esc(tp) + '</span>' +
          '<span class="xwb-topic-go">' + t('去写稿') + '</span></button>').join('')
      : '';
    const mfAt = (mfEntry && mfEntry.at) || 0; // 商店版 view.js:343-360 公式按 slice key 存取，更新时刻不串全局
    const mfMode = brain() ? brain().resolveEngine(settings) : 'custom';
    const mfProvider = mfMode === 'pro' ? L3('Pro 云端', 'Pro Cloud', 'Pro クラウド') : mfMode === 'custom' ? L3('自定义 API', 'Custom API', 'カスタム API') : 'Grok';
    const formulaRefreshTip = mfAt
      ? L3('用 AI 重新提炼（' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + '更新）',
          'Re-analyze with AI (' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + ')',
          'AI で再抽出（' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + '更新）') // 商店版 view.js:2308
      : L3('用 AI 提炼爆款公式', 'Analyze viral formula with AI', 'AI でバズ公式を抽出');
    let formula = '';
    if (r.items.length >= 3 && r.avgChars != null) { // 商店版 view.js:2300 showInsight 样本>=3 才出公式卡
      // 商店版 view.js:343-360：公式只取当前切片（此前回退全局 myFormula.text，
      // 切 kind/days/sort 会串上一切片公式）；无缓存由上方自动刷新补。
      const bullets = mfEntry && mfEntry.bullets && mfEntry.bullets.length ? mfEntry.bullets : [];
      formula = '<div class="xwb-formula"><div class="xwb-formula-hd"><span class="xwb-formula-ttl"><span class="xwb-scholar' + (wbAiBusy ? ' is-casting' : '') + '" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span> ' + t('爆款公式解读') +
        ' ' + (bullets.length ? engineBadgeHtml() : '') + '</span>' + // 商店版 view.js:2338 provider 标签只随已有 ai 公式显示（咱们缓存未存生成者，仍显当前引擎）
        '<button type="button" class="xwb-formula-ref' + (wbAiBusy ? ' spinning' : '') + '" data-act="my-formula" title="' + esc(formulaRefreshTip) + '" aria-label="' + esc(formulaRefreshTip) + '"' +
        (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + ic('refresh') + '</button></div>' + // 商店版 view.js:2233 insightRefresh busy spinning+disabled
        (wbAiBusy
          ? '<div class="xwb-formula-loading">' + (Sprite.loadingSpirit ? Sprite.loadingSpirit('scholar', 'insight') : '<span class="xwb-scholar is-casting" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span>') +
            '<span>' + esc(L3('博士小精灵正在提炼爆款公式…', 'Scholar Spirit is distilling your formula…' /* 商店版 view.js:2242 */, 'トップ投稿の公式を抽出中…')) + '</span></div>' +
            // 商店版 view.js:2349-2352：busy 时旧公式保留展示（ins-b inert），不整段替换成 loading
            (bullets.length ? '<div inert>' + formulaBulletsHtml(bullets) + '</div>' : '')
          : bullets.length
          ? formulaBulletsHtml(bullets)
          : '<div class="xwb-formula-note">' + t('点 AI 解读提炼共性公式与新选题') +
            ' <button type="button" class="xwb-hitgo" data-act="my-formula">' + ic('sparkle') + ' ' + t('AI 解读') + '</button></div>') +
        (wbAiBusy ? '<div inert>' + topicsHtml + '</div>' : topicsHtml) + // 商店版 view.js:2349 ins-b busy inert
        (formulaError && formulaError.key === sliceKey
          ? '<div class="xwb-formula-err ins-err">' + esc(formulaError.msg) + '</div>' : '') +
        '<div class="xwb-formula-avg">' + formulaStatsLine(r) + '</div></div>';
    }
    const maxViews = r.items.reduce((m, x) => Math.max(m, C.num(x.views)), 0);
    const replyRow = (r.replyShare != null && r.replyShare >= 0.15
      ? '<div class="xwb-hitreply" data-days="' + hitDays + '"><span>' + esc(L3('最近 ' + hitDays + ' 天 ' + Math.round(r.replyShare * 100) + '% 的曝光来自回复，回复不计入奖励。',
          Math.round(r.replyShare * 100) + "% of views in the last " + hitDays + " days came from replies, which don't count toward rewards." /* 商店版 view.js:2354 */,
          '最近' + hitDays + '日の表示の' + Math.round(r.replyShare * 100) + '%は返信由来で、返信は報酬対象外です。')) + '</span></div>' : '');
    const list = (r.items.length
      ? '<div class="xwb-hitlist">' + r.items.map((x, i) => {
          const pct = maxViews > 0 ? Math.max(3, Math.round(C.num(x.views) / maxViews * 100)) : 0;
          const media = x.hasVideo ? ' · ▶' : ((x.hasImage || x.thumb) ? ' · ' + t('图') : ''); // 原版 renderTop 视频标 ▶、图字标
          // 商店版 view.js:2308-2332：rank 仅前三带 r1-r3，空文案按类型回退
          // 商店版 view.js:2308-2315 renderTop 整行 <a class=post>，meta 区也可点
          // 商店版 view.js:4187-4190 radarPostUrl：无 url 按 id 拼 i/status，不留 # 死链
          const hitUrl = radarPostUrl(x);
          const hitTag = hitUrl ? 'a' : 'div';
          return '<' + hitTag + ' class="xwb-hitrow"' + (hitUrl ? ' href="' + esc(hitUrl) + '" target="_blank" rel="noopener noreferrer"' : '') + '><b class="xwb-hitrank' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</b>' +
          '<div class="xwb-hitmain"><span class="xwb-hittext">' +
          esc(x.text || (EX.kindOf(x) === 'article' ? t('（文章）') : t('（无文字）'))) + '</span>' + // 商店版 view.js:2308-2315 正文全文入 DOM，单行省略归 CSS，不硬截 40 字
          '<div class="xwb-hitmeta"><span class="xwb-hitbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + pct + '%"></i></span>' +
          '<b>' + C.count(x.views, lang()) + '</b>' +
          '<span>' + t('互动') + ' ' + (Number(x.engRate||0) * 100).toFixed(1) + '%' +
          (C.num(x.bookmarks) ? ' · ' + t('藏') + ' ' + C.count(x.bookmarks, lang()) : '') + media + '</span></div></div>' +
          '</' + hitTag + '>';
        }).join('') + '</div>' + replyRow
      // 商店版 view.js:2249-2264 renderTop 空态二分：无帖数据→同步引导；有帖筛选空→范围提示
      : hitPool().length
      ? '<div class="xwb-hits-empty"><span class="xwb-hits-empty-txt">' +
        esc(L3('最近 ' + hitDays + ' 天没有' + (hitKind === 'article' ? '文章' : '短帖') + '数据。可在 ',
          'No ' + (hitKind === 'article' ? 'articles' : 'posts') + ' in the last ' + hitDays + ' days. Try a wider range on the ',
          '最近 ' + hitDays + ' 日にデータがありません。')) +
        '<a href="https://x.com/i/account_analytics/content">' + esc(L3('内容页', 'Content page', 'コンテンツページ')) + '</a>' + // 商店版 view.js:2289 内容页同页
        esc(L3(' 调整时间范围后再看。', '.', 'で範囲を調整してください。')) + '</span></div>' // 商店版 view.js:2260 空态内容页链接；2344-2345 回复占比行只随榜单，空态不拼
      : '<a class="xwb-hits-empty" href="https://x.com/i/account_analytics/content">' + // 商店版 view.js:2283-2287 同步爆款同页
        '<span class="xwb-hits-empty-ava" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
        '<span class="xwb-hits-empty-txt"><b>' + esc(t('同步近期爆款')) + '</b><br>' +
        esc(L3('打开数据分析 › 内容一次，查看你的爆款榜', 'Open Analytics › Content once to see your top posts', '分析 › コンテンツを一度開くとトップ投稿が見られます')) + '</span>' +
        '<span class="xwb-hits-empty-go">' + esc(L3('去打开 →', 'Open →', '開く →')) + '</span></a>');
    return '<div class="xwb-hits"><div class="xwb-hit-toolbar">' +
      '<div class="xwb-hits-hd">' + t('近期我的爆款') + '</div>' +
      bar(kinds, hitKind, 'hit-kind', 'is-kind') +
      bar(days, hitDays, 'hit-days', 'is-days') +
      bar(sorts, hitSort, 'hit-sort', 'is-sort') +
      '</div>' + formula + list + '</div>';
  }
  /**
   * 「估算依据」悬浮浮层内容：标题 + 行(标签/数值) + 底部说明，字段全部来自 computeCycle 的真实结果。
   * 对齐参考实现：鼠标悬浮 ⓘ 即弹出，不在正文 inline 展开。full=true 时额外摊开曝光/区间明细。
   * 没有 RPM 校准（rateMid 缺失）时不编造单价，显示「—」。
   */
  /** C区接线：reference 首发估算悬浮，照原版 view.js estimateTip 的
   *  referencePer10k 分支（标题/公式/算式/注脚）；earned=true 为「目前已赚」式。 */
  function renderReferenceTip(earned) {
    const cyc = cycle || {};
    const est = cyc.est || {};
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    return metricDetailHtml({ spirit: 'earnings',
      title: earned ? t('目前已赚') : L3(day(cyc.payDate) + ' 整期预估', day(cyc.payDate) + ' estimate', day(cyc.payDate) + ' 期全体推定'),
      value: tipMoney(earned ? cyc.soFar : est.mid, 0),
      formula: earned
        ? L3('本期已统计蓝 V 曝光 ÷ 10,000 × 参考单价', 'Verified views so far ÷ 10,000 × reference rate', '今期集計済み認証表示 ÷ 10,000 × 参考単価')
        : L3('整期蓝 V 曝光 ÷ 10,000 × 参考单价', 'Full-period verified views ÷ 10,000 × reference rate', '期全体の認証表示 ÷ 10,000 × 参考単価'),
      summary: exactCount(earned ? cyc.impV : cyc.projectedImpV) + ' ÷ 10,000 × $' + cyc.referencePer10k,
      note: L3('以 X 实际发放为准。', 'Actual payouts may vary.', '実際の支払いは X に準じます。'),
    });
  }
  /* v1.9.203：「距下次发放内容奖励 ⓘ」悬浮明细——自写
   * 「估算依据」简表（标题 + 行 + 底部说明），不是「下次收益是怎么估出来的」三步算式。
   * 三步算式 renderEstInfo 只保留给图例「整期预估 ⓘ」，两处互不混用。 */
  function renderEstBasis() {
    const cyc = cycle || {};
    const cnt = (v) => Number.isFinite(v) ? C.count(v, lang()) : '—';
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    const head = '<div class="xwb-tip-tt">' + t('估算依据') + '</div>';
    const rows = [];
    // 下次发放对应区间（ne.from ～ ne.to-1，参考 fmtRange）
    if (cyc.from && cyc.to) rows.push([t('下次发放对应'), day(cyc.from) + rngSep() + day(addDaysStr(cyc.to, -1))]);
    rows.push([t('本期蓝V曝光'), cnt(cyc.impV), true]);
    // 每千次认证曝光 = 个人单价 rateMid；没有校准则不编造，显示「—」
    // C区接线：reference 首发估算显示参考单价（原版每万次 $8），不冒充个人单价
    if (cyc.referencePer10k) rows.push([t('参考单价'), '$' + cyc.referencePer10k + ' / 10,000', true]);
    else rows.push([t('每千次认证曝光'), Number.isFinite(cyc.rateMid) ? tipMoney(cyc.rateMid, 2) : '—', true]);
    if (Number.isFinite(cyc.rateLo) && Number.isFinite(cyc.rateHi)) {
      rows.push([t('单价区间'), tipMoney(cyc.rateLo, 2) + moneySep() + tipMoney(cyc.rateHi, 2)]);
    }
    const nS = Array.isArray(cyc.samples) ? cyc.samples.length : 0;
    if (nS > 0) {
      const basis = cyc.rateMode === 'partial'
        ? t('按最近 ') + nS + t(' 期部分数据粗估')
        : t('最近 ') + nS + t(' 次发放');
      rows.push([t('校准依据'), basis]);
    }
    const acc = cyc.accumulating;
    if (acc && acc.impV > 0) rows.push([L3('下下期累计（' + day(acc.from) + ' 起）', 'Next-next period (' + day(acc.from) + '–)', '次々期累計（' + day(acc.from) + '〜）'), cnt(acc.impV)]);
    if (cyc.lastKey) rows.push([t('数据截至'), day(cyc.lastKey)]);
    return head + rows.map((r) => '<div class="xwb-tip-tr"><span>' + esc(r[0]) + '</span><b' +
      (r[2] ? ' class="hl"' : '') + '>' + esc(r[1]) + '</b></div>').join('') +
      '<div class="xwb-tip-tn">' + esc(t('估算仅供参考，以 X 实际发放为准')) + '</div>';
  }

  /** 「?」悬浮照搬原版 renderCalc view.js:733-765：标题+公式条+三步（含逐期样本/已赚行） */
  function renderEstInfo() {
    const cyc = cycle || {};
    const est = cyc.est || {};
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    const span = (from, to) => day(from) + rngSep() + day(addDaysStr(to, -1)); // 商店版 view.js:132 fmtRange
    const head = '<div class="xwb-tip-tt">' + esc(L3('下次收益是怎么估出来的', 'How the next payout is estimated', '次回収益の推定方法')) + '</div>';
    if (!Number.isFinite(est.mid)) {
      return head + '<div class="xwb-tip-tn">' + esc(t('还缺少数据，暂时估不出来。打开一次「分析」页（时间范围选 3 个月）和「收益」页后即可计算。')) + '</div>';
    }
    if (cyc.referencePer10k) return renderReferenceTip(false); // C区接线：原版 estimateTip reference 式
    if (cyc.method === 'history' || !Number.isFinite(cyc.rateMid)) {
      return head +
        '<div class="xwb-calc-f">' + esc(t('预估 ≈ 最近几次发放金额的中间值')) + '</div>' +
        '<div class="xwb-tip-tn">' + esc(t('还没有往期对应的蓝V曝光数据，只能先按最近几次发放金额粗估：')) +
        '<b>' + esc(tipMoney(est.mid, 0)) + '</b>（' + esc(tipMoney(est.lo, 0)) + moneySep() + esc(tipMoney(est.hi, 0)) + '）。' +
        esc(t('打开「分析」页、时间范围选 3 个月同步后，会改为按曝光单价精确计算。')) + '</div>';
    }
    const samples = Array.isArray(cyc.samples) ? cyc.samples : [];
    const n = samples.length;
    const rows = samples.map((x) => '<div class="xwb-calc-r"><span>' +
      esc(L3(day(x.date) + ' 发放', 'Paid ' + day(x.date), day(x.date) + ' 支払')) + ' <i>' +
      esc(L3(span(x.from, x.to) + ' 蓝V曝光', 'Verified ' + span(x.from, x.to), span(x.from, x.to) + ' 認証表示')) +
      (x.covered < x.days ? esc(L3('（按已同步 ' + x.covered + ' 天推算）', ' (estimated from ' + x.covered + ' synced days)', '（同期済み ' + x.covered + ' 日から推算）')) : '') +
      '</i></span><b>' + esc(tipMoney(x.amount)) + ' ÷ ' + esc(C.count(x.impV, lang())) + '</b></div>').join('');
    const step2 = cyc.projected
      ? '<div class="xwb-calc-r"><span>' + esc(L3('本期已统计 ' + cyc.covered + ' 天', cyc.covered + ' days so far', '今期集計 ' + cyc.covered + ' 日')) + '</span><b>' + esc(C.count(cyc.impV, lang())) + '</b></div>' +
        '<div class="xwb-calc-r"><span>' + esc(L3('日均 ' + C.count(cyc.perDay, lang()) + ' × ' + cyc.days + ' 天，预计整期', C.count(cyc.perDay, lang()) + '/day × ' + cyc.days + ' days, full period', '日平均 ' + C.count(cyc.perDay, lang()) + ' × ' + cyc.days + ' 日、全期間')) + '</span><b>≈ ' + esc(C.count(cyc.projectedImpV, lang())) + '</b></div>'
      : '<div class="xwb-calc-r"><span>' + esc(L3(cyc.days + ' 天合计', cyc.days + '-day total', cyc.days + ' 日合計')) + '</span><b>' + esc(C.count(cyc.impV, lang())) + '</b></div>';
    const usedImpV = cyc.projected ? cyc.projectedImpV : cyc.impV;
    return head +
      '<div class="xwb-calc-f">' + esc(L3('预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000', 'Estimate = verified views × rate per 1K ÷ 1000', '推定収益 = 認証表示数 × 1K単価 ÷ 1000')) + '</div>' +
      '<div class="xwb-calc-s"><div class="xwb-calc-t"><em>1</em>' + esc(L3('算单价：最近 ' + n + ' 期发放 ÷ 对应蓝V曝光', 'Rate: last ' + n + ' payout' + (n > 1 ? 's' : '') + ' ÷ their verified views', '単価：直近 ' + n + ' 期 ÷ 認証表示数')) + '</div>' + rows +
      '<div class="xwb-calc-r sum"><span>' + (n > 1 ? esc(L3('合计 ', 'Total ', '合計 ')) : '') + esc(tipMoney(cyc.totalAmount)) + ' ÷ ' + esc(C.count(cyc.totalImpV, lang())) + ' × 1000</span><b>' + esc(L3('每千次 ' + tipMoney(cyc.rateMid), tipMoney(cyc.rateMid) + ' / 1K', '1Kあたり ' + tipMoney(cyc.rateMid))) + '</b></div></div>' +
      '<div class="xwb-calc-s"><div class="xwb-calc-t"><em>2</em>' + esc(L3('本期蓝V曝光（' + span(cyc.from, cyc.to) + '，周二截止）', "This period's verified views (" + span(cyc.from, cyc.to) + ', ends Tue)', '今期認証表示数（' + span(cyc.from, cyc.to) + '、火曜締め）')) + '</div>' + step2 + '</div>' +
      '<div class="xwb-calc-s"><div class="xwb-calc-t"><em>3</em>' + esc(L3('相乘得出预估', 'Multiply', '掛けて推定')) + '</div>' +
      '<div class="xwb-calc-r sum"><span>' + esc(C.count(usedImpV, lang())) + ' × ' + esc(tipMoney(cyc.rateMid)) + ' ÷ 1000</span><b>≈ ' + esc(tipMoney(est.mid, 0)) + '</b></div>' +
      (cyc.projected && cyc.soFar != null ? '<div class="xwb-calc-r"><span>' + esc(t('其中目前已赚')) + '</span><b>≈ ' + esc(tipMoney(cyc.soFar, 0)) + '</b></div>' : '') +
      (n > 1 ? '<div class="xwb-calc-r"><span>' + esc(L3('按各期单价最低/最高算的区间', 'Range (lowest/highest rate)', '単価の最低/最高による範囲')) + '</span><b>' + esc(tipMoney(est.lo, 0)) + moneySep() + esc(tipMoney(est.hi, 0)) + '</b></div>' : '') +
      '</div>' +
      '<div class="xwb-tip-tn">' + esc(L3('每期只算发放日前那个周二截止的 14 天蓝V曝光；X 的数据通常晚 1–2 天更新。估算仅供参考，以 X 实际发放为准。',
        "Each payout counts the 14 days of verified views ending the Tuesday before it. X data usually lags 1–2 days. Estimates only; X's actual payout prevails.",
        '各期は支払日前の火曜締め14日間の認証表示数のみ。X のデータは通常1–2日遅れ。推定は参考値。')) + '</div>';
  }

  // 金额/单次曝光格式化（口径取参考扩展：整数不带小数、单次曝光按量级自适应）
  const tipMoney = (v, d) => {
    if (typeof earnHidden === 'function' && earnHidden()) return '****';
    if (v == null || !Number.isFinite(Number(v))) return '—';
    const dd = d == null ? 2 : d;
    return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: dd, maximumFractionDigits: dd });
  };
  const tipUnitMoney = (v) => {
    if (typeof earnHidden === 'function' && earnHidden()) return '****';
    if (v == null || !Number.isFinite(Number(v)) || Number(v) <= 0) return '—';
    const n = Number(v);
    if (n < 0.00005) return '<$0.0001';
    if (n < 0.01) return '$' + n.toFixed(4);
    if (n < 0.1) return '$' + n.toFixed(3);
    return tipMoney(n, 2);
  };
  function addDaysStr(key, delta) { const t = Date.parse(key + 'T00:00:00Z'); return Number.isFinite(t) ? new Date(t + delta * 86400000).toISOString().slice(0, 10) : ''; }


  // 商店版 metricDetail/detailTip（view.js:842-867）+ renderMetricSpirit（2236）原样移植
  function metricSpiritSvg(kind) {
    const prop = kind === 'views'
      ? '<g class="ms-bars" stroke="#effeff" stroke-width="2.6" stroke-linejoin="round"><rect x="49" y="52" width="10" height="18" rx="4" fill="#56e6d1"/><rect x="61" y="43" width="10" height="27" rx="4" fill="#12c8b2"/><rect x="73" y="33" width="10" height="37" rx="4" fill="#009e9c"/></g>'
      : '<g class="ms-coin"><circle cx="65" cy="53" r="20" fill="#e98c08" stroke="#fff5cc" stroke-width="2.5"/><circle cx="65" cy="51" r="17.8" fill="#ffca28"/><path d="M52 49Q54 38 65 38" fill="none" stroke="#fff194" stroke-linecap="round" stroke-width="3.5"/><path d="M65 40v23m5-17c-2-4-11-3-11 1.3 0 5.2 12 2.4 12 8 0 4.8-10 5.4-12 1.4" fill="none" stroke="#a85608" stroke-width="4" stroke-linecap="round"/></g>';
    return '<svg class="xwb-metric-spirit ms-' + kind + '" viewBox="0 0 88 80" width="40" height="36" aria-hidden="true" focusable="false">' +
      '<g class="ms-cloud"><g transform="translate(-14 1)">' +
      '<path fill="#1d9bf0" d="M48 11c5.2 0 9.7 3 11.7 7.4 4.8-.6 9.7 1.7 12.2 6.1 2.4 4.3 1.9 9.5-.9 13.3 3.7 3.2 4.8 8.6 2.3 13.1-2.5 4.6-7.7 6.8-12.7 5.7-2.4 4.4-7.1 7.2-12.6 7.2-5.4 0-10.1-2.8-12.5-7.1-5 1.1-10.2-1.2-12.7-5.8-2.4-4.5-1.4-9.8 2.3-13-2.9-3.8-3.3-9-1-13.3 2.5-4.4 7.4-6.7 12.2-6.1C38.3 14 42.8 11 48 11Z"/>' +
      '<path fill="#017ce4" opacity=".55" d="M23 51Q52 66 73 33L71 38C80 48 70 59 61 57Q49 71 35 57Q27 58 23 51Z"/>' +
      '<path d="M40 19Q44 15 50 16" fill="none" stroke="#74ccff" stroke-width="3.5" stroke-linecap="round"/></g>' +
      '<g class="ms-eyes" fill="#fff"><rect x="22" y="29" width="6.5" height="11" rx="3.25"/><rect x="38" y="29" width="6.5" height="11" rx="3.25"/></g>' +
      '<path d="M28 45Q33 51 38 45" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round"/>' +
      '<path d="M17 43h3m26 0h3" stroke="#ffabc5" stroke-width="4.5" stroke-linecap="round"/></g>' + prop +
      '<path class="ms-star" fill="#ffb300" d="M70 5Q71 15 80 16Q71 17 70 27Q69 17 60 16Q69 15 70 5Z"/></svg>';
  }
  // 商店版 view.js:879-888 periodLink：步骤金额可点开分析页并自动选日期（蓝V另开筛选）；
  // hash 用咱们 #xhelper-range（parsePeriod 双认），样式数值照 styles.js:988-991 内联（CSS 区另行）。
  function periodLinkHtml(label, amount, period) {
    if (!period || !period.from || !period.to) return esc(amount);
    const hash = ['xhelper-range', period.kind, period.previous ? 'previous' : 'current', period.from, period.to, period.time || ''].join('/');
    const hint = period.kind === 'verified'
      ? L3('在新标签页打开 X 数据分析，自动选择' + label + '日期并开启蓝V筛选',
          'Open X Analytics in a new tab, select dates for ' + String(label).toLowerCase() + ', and turn on Verified',
          '新しいタブで X 分析を開き、' + label + 'の日付を選択して認証フィルターを有効化')
      : L3('在新标签页打开 X 数据分析，自动选择' + label + '日期',
          'Open X Analytics in a new tab and automatically select dates for ' + String(label).toLowerCase(),
          '新しいタブで X 分析を開き、' + label + 'の日付を自動選択');
    return '<a class="period-link" href="https://x.com/i/account_analytics#' + esc(hash) + '" target="_blank" rel="noopener noreferrer" title="' + esc(hint) +
      '" aria-label="' + esc(amount + ' · ' + hint) + '" style="display:inline-flex;align-items:baseline;gap:2px;color:inherit;white-space:nowrap;padding:3px;margin:-3px;border-radius:5px">' +
      esc(amount) + '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="#76c8ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="align-self:flex-start"><path d="M3.5 12.5 12 4M5.5 4H12v6.5"/></svg></a>';
  }
  function metricDetailHtml(d) {
    const steps = (d.steps || []).filter(Boolean).map((st, i) =>
      '<div class="xwb-detail-step"><em>' + (i + 1) + '</em><div>' + esc(st[0]) + (st[2] ? '<small>' + esc(st[2]) + '</small>' : '') + '</div><b>' + periodLinkHtml(st[0], st[1], st[3]) + '</b></div>').join('');
    return '<section class="xwb-metric-detail">' +
      '<div class="xwb-detail-head"><div class="xwb-detail-result"><strong>' + esc(d.value) + '</strong><span>' + esc(d.title) + '</span></div>' +
      (d.spirit ? metricSpiritSvg(d.spirit) : '') + '</div>' +
      (d.summaryHtml ? '<div class="xwb-detail-summary">' + d.summaryHtml + '</div>' : d.summary ? '<div class="xwb-detail-summary">' + esc(d.summary) + '</div>' : '') +
      (d.formula ? '<div class="xwb-detail-formula">' + esc(d.formula) + '</div>' : '') + steps +
      (d.source || d.note ? '<div class="xwb-detail-foot">' +
        (d.source ? '<div class="xwb-detail-source"><b>' + t('来源') + '</b><span>' + esc(d.source) + '</span></div>' : '') +
        (d.note ? '<div>' + esc(d.note) + '</div>' : '') + '</div>' : '') + '</section>';
  }

  /** 累计收益悬浮照原版 totalEarningsTip view.js:1879-1909：来源三态
   *  （收益页累计/本次同步记录相加/历史同步）、近2期+更早合计、同步时刻。
   *  totalSource 等字段 buildEarnings 未透传，从 earnMeta 原始 meta 读。 */
  function renderTotalEarningsTip(e) {
    const past = (Array.isArray(e.payouts) ? e.payouts : [])
      .filter((p) => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) && Number.isFinite(Number(p.amount)))
      .slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const total = Number(e.total);
    const meta = earnMeta || {};
    const totalSource = meta.totalSource || null;
    const totalPayoutCount = Number(meta.totalPayoutCount) || past.length;
    const totalSyncedAt = Number(meta.totalSyncedAt) || 0;
    const day = (k) => String(k || '').slice(5).replace(/-/g, '.');
    const paidCents = past.reduce((sum, p) => sum + Math.round(Number(p.amount) * 100), 0);
    const fromRecords = totalSource === 'payouts';
    const matches = past.length > 0 && Number.isFinite(total) && paidCents === Math.round(total * 100)
      && (!fromRecords || past.length === totalPayoutCount);
    const source = totalSource === 'rewards'
      ? L3('X 收益页 · 累计发放金额', 'X Rewards · Reported lifetime total', 'X 収益 · 累計支払額')
      : fromRecords
        ? L3('X 收益页 · 已同步的 ' + totalPayoutCount + ' 笔发放记录', 'X Rewards · ' + totalPayoutCount + ' synced payouts', 'X 収益 · 同期済み ' + totalPayoutCount + ' 件の支払い記録')
        : L3('X 收益页 · 历史同步记录', 'X Rewards · Saved data', 'X 収益 · 過去の同期記録');
    const syncNote = totalSyncedAt
      ? L3('同步于 ' + day(new Date(totalSyncedAt + tzOffsetMin(totalSyncedAt) * 60000).toISOString().slice(0, 10)) + ' ' + expHM(totalSyncedAt),
          'Synced ' + day(new Date(totalSyncedAt + tzOffsetMin(totalSyncedAt) * 60000).toISOString().slice(0, 10)) + ' ' + expHM(totalSyncedAt),
          '同期 ' + day(new Date(totalSyncedAt + tzOffsetMin(totalSyncedAt) * 60000).toISOString().slice(0, 10)) + ' ' + expHM(totalSyncedAt)) : '';
    const rows = past.slice(0, 2).map((p) => [L3(day(p.date) + ' 发放', 'Paid ' + day(p.date), day(p.date) + ' 支払'), tipMoney(p.amount)]);
    if (matches && past.length > 2) {
      rows.push([L3('更早 ' + (past.length - 2) + ' 期', 'Earlier payouts (' + (past.length - 2) + ')', 'それ以前 ' + (past.length - 2) + ' 期'),
        tipMoney(past.slice(2).reduce((sum, p) => sum + Number(p.amount), 0))]);
    }
    return metricDetailHtml({ spirit: 'earnings', title: t('累计收益'), value: moneyText(e.total),
      formula: fromRecords ? L3('本次同步的发放金额相加', 'Sum of payouts in this sync', '今回同期した支払額の合計')
        : matches ? L3('各期已发放金额相加', 'Sum of all payouts', '各期支払額の合計') : '',
      summary: !matches && !fromRecords && rows.length ? L3('仅列出近期发放记录。', 'Only recent payouts shown.', '直近の支払い記録のみ表示。') : '',
      steps: fromRecords && !matches ? [] : rows,
      source,
      note: [fromRecords ? L3('可能未包含全部历史发放', 'Earlier payouts may be missing', '過去の支払いが含まれていない場合があります') : '', syncNote].filter(Boolean).join(' · ') });
  }

  /** 已发放柱 tip 照原版 renderPastTip view.js:694-730 */
  function renderPayoutTip(p) {
    const EC = G.XAM && G.XAM.EarningsCore;
    const day = String(p.date || '').slice(5).replace(/-/g, '.');
    const st = EC && typeof EC.payoutStats === 'function' ? EC.payoutStats(cycle && cycle.daily, p) : null;
    const win = st ? String(st.from).slice(5).replace(/-/g, '.') + ' ~ ' + String(addDaysStr(st.to, -1)).slice(5).replace(/-/g, '.') : null;
    const title = L3(day + ' 已发放', 'Paid ' + day, day + ' 支払済み');
    const summary = [!Number.isInteger(p.amount) && tipMoney(p.amount), win].filter(Boolean).join(' · ');
    if (!st || !st.hasRate) {
      return metricDetailHtml({ spirit: 'earnings', title, value: tipMoney(p.amount, 0), summary,
        source: L3('X 收益页 · 发放记录', 'X Rewards · Payout history', 'X 収益 · 支払い記録'),
        note: t('暂无该期完整曝光数据。在「分析」页选 3 个月可补齐。') });
    }
    const per1M = Number.isFinite(st.per1MTotal) ? st.per1MTotal : null;
    const exact = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
    return metricDetailHtml({ spirit: 'earnings', title, value: tipMoney(p.amount, 0), summary,
      source: L3('X 收益页的发放记录和 X 数据分析的曝光量', 'Payouts from X Rewards and views from X Analytics', 'X 収益の支払い記録と X 分析の表示数'),
      formula: L3('用实发金额反推曝光单价', 'Rates derived from this payout', '実支払額から単価を逆算'),
      steps: [
        [L3('每千次蓝V曝光', 'Per 1K verified', '認証1Kあたり'), tipMoney(st.rpmV), tipMoney(p.amount) + ' ÷ ' + exact(st.impV) + ' × 1,000'],
        per1M != null && [L3('每百万总曝光', 'Per 1M total views', '総表示1Mあたり'), tipMoney(per1M, per1M >= 100 ? 0 : 2), tipMoney(p.amount) + ' ÷ ' + exact(st.imp) + ' × 1,000,000'],
      ],
      note: st.partial
        ? L3('目前仅同步到其中 ' + st.covered + ' 天曝光，单价按日均推算整期。', 'Only ' + st.covered + ' of ' + st.days + ' days synced; rate is estimated from the daily average.', '同期済みは ' + st.covered + ' 日分のみ。単価は日平均から推算。')
        : L3('折合每次蓝V曝光约 ' + tipUnitMoney(st.perViewV) + '，仅供参考。', '~' + tipUnitMoney(st.perViewV) + ' per verified view. For reference only.', '認証表示1回あたり約 ' + tipUnitMoney(st.perViewV) + '。参考値です。'),
    });
  }

  /** 预估悬浮照商店版 view.js estimateTip(e,past,kind)（1910-1970）：
   *  kind='next' 整期预估 / kind='earned' 目前已赚；reference/history/rpm
   *  三分支与原版一致（accrual 见 renderAccrualTip）。rpm 已赚此前只有
   *  reference 模式挂悬浮，本轮补齐图例与柱内已赚段。 */
  function renderEstimateTip(kind) {
    const cyc = cycle || {};
    const est = cyc.est || {};
    const earned = kind === 'earned';
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    const exact = (v) => Number.isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString('en-US') : '—';
    const title = earned ? t('目前已赚')
      : L3(day(cyc.payDate) + ' 整期预估', day(cyc.payDate) + ' estimate', day(cyc.payDate) + ' 期全体推定');
    if (!Number.isFinite(est.mid)) {
      return metricDetailHtml({ spirit: 'earnings', title, value: '—',
        note: L3('先同步「分析」和「收益」页，再查看预估。',
          'Sync Analytics and Rewards to see an estimate.',
          '「分析」と「収益」ページを同期すると推定が見られます。') });
    }
    if (cyc.referencePer10k && typeof renderReferenceTip === 'function') {
      return renderReferenceTip(earned);
    }
    const value = tipMoney(earned ? cyc.soFar : est.mid, 0);
    const range = L3('预估区间 ' + tipMoney(est.lo, 0) + ' ～ ' + tipMoney(est.hi, 0),
      'Estimated range ' + tipMoney(est.lo, 0) + '–' + tipMoney(est.hi, 0),
      '推定レンジ ' + tipMoney(est.lo, 0) + ' ～ ' + tipMoney(est.hi, 0));
    if (cyc.method === 'history' || !Number.isFinite(cyc.rateMid)) {
      const past = (typeof earnings !== 'undefined' && earnings && Array.isArray(earnings.payouts))
        ? earnings.payouts : [];
      return metricDetailHtml({ spirit: 'earnings', title, value,
        source: L3('X 收益页 · 发放记录', 'X Rewards · Payout history', 'X 収益 · 支払い記録'),
        summary: range,
        formula: L3('取最近几次发放金额的中位数', 'Median of recent payouts', '直近の支払額の中央値'),
        steps: past.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
          .slice(0, 3).filter((x) => Number.isFinite(x.amount) && x.amount > 0)
          .map((x) => [L3(day(x.date) + ' 发放', 'Paid ' + day(x.date), day(x.date) + ' 支払'), tipMoney(x.amount)]),
        note: L3('曝光数据不足，暂按历史发放金额估算。',
          'Based on payouts until enough view data is available.',
          '表示数データ不足のため、過去の支払額で推定しています。') });
    }
    const project = !earned && cyc.projected;
    const n = Array.isArray(cyc.samples) ? cyc.samples.length : 0;
    const rpm = '$' + cyc.rateMid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const basis = project
      ? (cyc.covered
        ? L3(exact(cyc.impV) + ' ÷ ' + cyc.covered + ' 天 × ' + cyc.days + ' 天',
          exact(cyc.impV) + ' ÷ ' + cyc.covered + 'd × ' + cyc.days + 'd',
          exact(cyc.impV) + ' ÷ ' + cyc.covered + ' 日 × ' + cyc.days + ' 日')
        : L3('近 7 天日均 ' + C.count(cyc.perDay, lang()) + ' × ' + cyc.days + ' 天',
          '7d daily average ' + C.count(cyc.perDay, lang()) + ' × ' + cyc.days + 'd',
          '直近7日平均 ' + C.count(cyc.perDay, lang()) + ' × ' + cyc.days + ' 日'))
      : L3('自 ' + day(cyc.from) + ' 起，已统计 ' + (cyc.covered || 0) + ' 天',
        (cyc.covered || 0) + ' days since ' + day(cyc.from),
        day(cyc.from) + ' 以降 ' + (cyc.covered || 0) + ' 日集計');
    return metricDetailHtml({ spirit: 'earnings', title, value,
      source: L3('X 收益页的发放记录和 X 数据分析的曝光量',
        'Payouts from X Rewards and views from X Analytics',
        'X 収益の支払い記録と X 分析の表示数'),
      summary: earned ? t('按已统计的曝光估算') : range,
      formula: t('本期蓝V曝光 × 每千次单价 ÷ 1000'),
      steps: [
        [project ? L3('预计整期蓝V曝光', 'Projected verified views', '期全体の認証表示推定') : t('本期蓝V曝光'),
          exact(project ? cyc.projectedImpV : cyc.impV), basis],
        [L3('近 ' + n + ' 期参考单价', 'Rate from ' + n + ' payouts', '直近 ' + n + ' 期の参考単価'),
          L3('每千次 ' + rpm, rpm + ' / 1K', '1Kあたり ' + rpm),
          tipMoney(cyc.totalAmount) + ' ÷ ' + exact(cyc.totalImpV) + ' × 1000'],
      ],
      note: cyc.rateMode === 'partial'
        ? L3('历史曝光按已同步日期的日均值推算。',
          'Historical views are projected from synced days.',
          '過去の表示数は同期済み日平均から推算。')
        : L3('以 X 实际发放为准。', 'Actual payouts may vary.', '実際の支払いは X に準じます。') });
  }
  function renderNextPayoutTip() { return renderEstimateTip('next'); }
  function renderEarnedTip() { return renderEstimateTip('earned'); }

  /** 累计中柱 tip 照原版 estimateTip accrual（view.js:1910-1970）：
   *  detailTip 结构：$值+目前累计 / 按已统计的曝光估算 / 公式 / 两步 / 来源 / 注脚。 */
  function renderAccrualTip() {
    const cyc = cycle || {};
    const a = cyc.accumulating || {};
    const mid = Number.isFinite(cyc.rateMid) && a.impV > 0 ? a.impV * cyc.rateMid / 1000 : null;
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    if (mid == null && a.from) {
      // 计费中（原版 estimateTip accrual 无 est 分支）
      return metricDetailHtml({ spirit: 'earnings',
        title: L3(day(a.payDate) + ' 新周期计费中', day(a.payDate) + ' cycle open', day(a.payDate) + ' 新周期集計中'),
        value: t('计费中'),
        summary: L3('周期 ' + day(a.from) + ' ～ ' + day(addDaysStr(a.to, -1)),
          'Period ' + day(a.from) + ' – ' + day(addDaysStr(a.to, -1)),
          '期間 ' + day(a.from) + ' ～ ' + day(addDaysStr(a.to, -1))),
        note: L3(day(cyc.payDate) + ' 收益已封账等待发放，' + day(a.from) + ' 起的新增曝光将计入本期，通常次日入账。',
          day(cyc.payDate) + ' is locked pending payout. Views from ' + day(a.from) + ' count toward this cycle.',
          day(cyc.payDate) + ' は確定済みで支払い待ち。' + day(a.from) + ' 以降の表示は今期に計上されます。') });
    }
    if (mid == null) {
      // 商店版 view.js:1927-1930 estimateTip：无 est 且无计费窗口 → 先同步注脚，不渲染空公式/步骤
      return metricDetailHtml({ spirit: 'earnings', title: t('目前累计'), value: '—',
        note: L3('先同步「分析」和「收益」页，再查看预估。', 'Sync Analytics and Rewards to see an estimate.',
          '「分析」と「収益」ページを同期すると推定が見られます。') });
    }
    const n = Array.isArray(cyc.samples) ? cyc.samples.length : 0;
    // 单价 2–4 位小数（原版 rpm 格式：$0.3412，不压成 $0.34）
    const rpm = Number.isFinite(cyc.rateMid)
      ? '$' + cyc.rateMid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '—';
    return metricDetailHtml({ spirit: 'earnings',
      title: t('目前累计'), value: tipMoney(mid, 0),
      source: L3('X 收益页的发放记录和 X 数据分析的曝光量', 'Payouts from X Rewards and views from X Analytics', 'X 収益の支払い記録と X 分析の表示数'),
      summary: t('按已统计的曝光估算'),
      formula: t('本期蓝V曝光 × 每千次单价 ÷ 1000'),
      steps: [
        [t('本期蓝V曝光'), exactCount(a.impV),
          L3('自 ' + day(a.from) + ' 起，已统计 ' + (a.covered || 0) + ' 天',
            (a.covered || 0) + ' days since ' + day(a.from),
            day(a.from) + ' 以降 ' + (a.covered || 0) + ' 日集計')],
        [L3('近 ' + n + ' 期参考单价', 'Rate from ' + n + ' payouts', '直近 ' + n + ' 期の参考単価'),
          L3('每千次 ' + rpm, rpm + ' / 1K', '1Kあたり ' + rpm),
          tipMoney(cyc.totalAmount) + ' ÷ ' + exactCount(cyc.totalImpV) + ' × 1000'],
      ],
      note: cyc.rateMode === 'partial'
        ? L3('历史曝光按已同步日期的日均值推算。', 'Historical views are projected from synced days.', '過去の表示数は同期済み日平均から推算。')
        : L3('以 X 实际发放为准。', 'Actual payouts may vary.', '実際の支払いは X に準じます。') });
  }

  /** 本期曝光逐元素悬浮照原版 renderSince（view.js:1763-1856）：
   *  标题=预计发放日、总/蓝V=comparisonTip、占比条=shareTip、日历=countdown。 */
  function expoDay(k) { return k ? String(k).slice(5).replace(/-/g, '.') : '—'; }
  function expoRange(a, b) { return !a ? '—' : (!b || a === b ? expoDay(a) : expoDay(a) + rngSep() + expoDay(b)); } // 商店版 view.js:132 fmtRange 英文 –
  function expoPeriodTip() {
    const cyc = cycle || {};
    const since = cyc.since || null;
    return metricDetailHtml({ spirit: 'earnings', title: t('预计发放日'),
      value: expoDay(since ? since.payDate : cyc.payDate),
      source: t('根据 X 收益页最近一次发放日，按 14 天一期推算'),
      summary: since ? L3('本期统计 ' + expoRange(since.from, since.cutoff) + ' 的曝光', 'Counts views from ' + expoRange(since.from, since.cutoff), '今期は ' + expoRange(since.from, since.cutoff) + ' の表示を集計') // 商店版 view.js:1813
        : (cyc.from ? L3('本期统计 ' + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.toDisplay) + ' 的曝光', 'Counts views from ' + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.toDisplay), '今期は ' + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.toDisplay) + ' の表示を集計') : '') });
  }
  function expoMetricTip(verified, totalViews, verifiedViews, pd) {
    const cyc = cycle || {};
    const since = cyc.since || null;
    const cur = verified ? verifiedViews : totalViews;
    if (!since) {
      return metricDetailHtml({ spirit: 'views', title: verified ? t('蓝V曝光') : t('总曝光'),
        value: C.count(cur, lang()), summary: t('暂无可比数据'),
        source: t('X 数据分析 · 概览'), note: verified ? t('仅含已区分认证的日期，通常晚 1–2 天。') : '' });
    }
    // 原版 periodTip：上期同期 = compareDays 前移 14 天的匹配基准，尾日折算带时刻
    const metric = verified ? since.comparison.verified : since.comparison.total;
    const last = verified ? since.dataTo : (since.recentTo || since.dataTo);
    const time = metric && metric.end % 86400000
      ? ' ' + new Date(metric.end).toISOString().slice(11, 16) + ' UTC' : '';
    const notes = [];
    if (since.days < since.dailyLength) notes.push(t('部分日期缺少数据，仅汇总已同步的日期。'));
    if (metric && metric.estimated) notes.push(t('上期最后一天按已过时长折算。'));
    if (verified) notes.push(t('仅含已区分认证的日期，通常晚 1–2 天。'));
    const breakdown = !verified && since.extra > 0
      ? L3('已汇总 ' + C.count(since.total - since.extra, lang()) + ' ＋ 实时 ' + C.count(since.extra, lang()),
          C.count(since.total - since.extra, lang()) + ' reported + ' + C.count(since.extra, lang()) + ' live',
          '集計済み ' + C.count(since.total - since.extra, lang()) + ' ＋ リアルタイム ' + C.count(since.extra, lang())) : ''; // 商店版 view.js:1788
    const timeHM = metric && metric.end % 86400000 ? new Date(metric.end).toISOString().slice(11, 16) : '';
    const kind = verified ? 'verified' : 'total';
    const c = expComparison({ current: cur, previous: metric ? metric.previous : null,
      labels: [t('本期'), t('上期同期')], breakdown,
      periods: [{ kind, from: since.from, to: last, time: timeHM },
        metric ? { kind, from: since.comparison.from, to: addDaysStr(last, -14), time: timeHM, previous: true } : null],
      ranges: [expoRange(since.from, last) + time,
        expoRange(since.comparison.from, addDaysStr(last, -14)) + time] });
    return metricDetailHtml({ spirit: 'views', title: verified ? t('蓝V曝光') : t('总曝光'),
      value: C.count(cur, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct, 1),
      formula: c.formula, steps: c.steps,
      source: t('X 数据分析 · 概览') + (verified ? t(' · 每日认证用户曝光')
        : since.recentTo ? t(' · 未汇总的日期按小时补入') : t(' · 每日总曝光')),
      note: notes.join(' ') });
  }
  function expoShareTip(ratio, verifiedViews) {
    const cyc = cycle || {};
    const since = cyc.since || null;
    const share = Number.isFinite(ratio) ? Math.round(ratio * 100) : null;
    return metricDetailHtml({ spirit: 'views', title: t('蓝V占比'),
      value: share == null ? '—' : share + '%',
      source: t('X 数据分析 · 概览'),
      summary: share != null ? L3('行业均值的 ' + (ratio / 0.1).toFixed(1) + '×', (ratio / 0.1).toFixed(1) + '× industry average', '業界平均の ' + (ratio / 0.1).toFixed(1) + '×') : '', // 商店版 view.js:1803
      formula: share != null ? t('蓝V曝光 ÷ 同期总曝光 × 100%') : '',
      // 商店版 view.js:1801 shareTip steps 无条件两行（share 缺失也挂精确值）
      steps: [[t('蓝V曝光'), exactCount(verifiedViews)],
        [t('同期总曝光'), since ? exactCount(since.total - since.extra)
          : cyc.shareImp != null ? exactCount(cyc.shareImp)
          : ratio ? exactCount(verifiedViews / ratio) : '—']],
      note: since
        ? L3('仅统计 ' + expoRange(since.from, since.dataTo) + ' 已区分认证的曝光。行业均值 10% 为第三方估计。',
            'Based on ' + expoRange(since.from, since.dataTo) + ' with verified data. The 10% benchmark is a third-party estimate.',
            expoRange(since.from, since.dataTo) + ' の認証区分済み表示のみ。業界平均10%は第三者推定です。') // 商店版 view.js:1806
        : L3('仅统计 ' + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.lastKey) + ' 已区分认证的曝光。行业均值 10% 为第三方估计。',
            'Based on ' + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.lastKey) + ' with verified data. The 10% benchmark is a third-party estimate.',
            expoDay(cyc.from) + ' ~ ' + expoDay(cyc.lastKey) + ' の認証区分済み表示のみ。業界平均10%は第三者推定です。') });
  }

  /** 本期曝光卡悬浮明细（自写悬浮明细） */
  function renderExpoTip(totalViews, verifiedViews) {
    const cyc = cycle || {};
    const cnt = (v) => Number.isFinite(v) ? C.count(v, lang()) : '—';
    const fmtDayStr = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    const payDate = cyc.payDate ? fmtDayStr(cyc.payDate) : '—';
    const from = cyc.from ? fmtDayStr(cyc.from) : '';
    const cutoff = cyc.toDisplay ? fmtDayStr(cyc.toDisplay) : '';
    const dataTo = cyc.lastKey ? fmtDayStr(cyc.lastKey) : '';
    const share = Number.isFinite(cyc.ratio) ? Math.round(cyc.ratio * 100) : null;
    const avg = 10;
    const verified = cyc.impV;
    // 日均按已统计天数（covered）算，与参考版一致；此前写死整期 14 天，数值偏低约两成
    const perDay = Number.isFinite(cyc.perDay) && cyc.perDay > 0 ? cyc.perDay
      : (Number.isFinite(verified) && cyc.covered > 0 ? verified / cyc.covered : null);
    // 其中最近未分认证：数据末端之后逐小时回填、尚未拆分认证的部分（recentExtra）
    const unsplit = Number.isFinite(cyc.recentExtra) && cyc.recentExtra > 0 ? cyc.recentExtra : null;
    const unsplitDate = unsplit
      ? (cyc.recentExtraFrom && cyc.recentExtraTo && cyc.recentExtraFrom !== cyc.recentExtraTo
        ? fmtDayStr(cyc.recentExtraFrom) + (lang() === 'en' ? '–' : '～') + fmtDayStr(cyc.recentExtraTo)
        : fmtDayStr(cyc.recentExtraTo || cyc.recentExtraFrom))
      : '';
    const rows = [
      [t('总曝光'), cnt(totalViews), true],
      unsplit != null ? [t('其中最近未分认证'), cnt(unsplit) + (unsplitDate && unsplitDate !== '—' ? '（' + unsplitDate + '）' : '')] : null,
      [t('蓝V曝光'), cnt(verifiedViews), true],
      [from ? t('本期计曝光区间') : null, from && cutoff ? from + rngSep() + cutoff + t('（周二截止）') : null],
      [dataTo ? t('已统计到') : null, dataTo],
      share != null ? [t('同期蓝V占比'), share + '%'] : null,
      share != null ? [t('与行业均值相比'), (cyc.ratio / 0.1).toFixed(1) + '×'] : null,
      [t('日均蓝V曝光'), cnt(perDay != null ? Math.round(perDay) : null)],
      [t('行业均值'), t('约 ') + avg + '%']
    ].filter((r) => r && r[0] && r[1] != null);
    return '<div class="xwb-tip-tt">' + t('本期曝光 · 计入 ') + payDate + ' ' + t('发放') + '</div>' +
      rows.map((r) => '<div class="xwb-tip-tr"><span>' + esc(r[0]) + '</span><b' + (r[2] ? ' class="hl"' : '') + '>' + esc(r[1]) + '</b></div>').join('') +
      '<div class="xwb-tip-tn">' + esc(t('蓝V曝光即认证用户带来的曝光，与收益直接相关。行业均值为第三方与创作者的常见估计，X 未公布官方数据。每期在发放日前的周二截止，之后的曝光计入下一期；X 通常晚 1–2 天更新')) + '</div>';
  }

  /* 数据提醒气泡（商店版 0.1.22 metric-alerts.js 移植）：同步后快照对比，
   * 锚定对应数据行旁探头提示；触发只认数据变化（打开/重绘静默）；
   * 队列 45 秒过期，单条显示 5 秒，关闭清队列（原版 reset）。 */
  let metricQueue = [], metricEl = null, metricTimer = null, metricHi = null, metricRetryTimer = null, metricPrimed = false;
  /* 背景滚动锁（引用计数按弹窗名）：多弹窗叠加关一不解锁，异常重复关不负数。 */
  const scrollLocks = new Set(); let savedOverflow = null;
  // 商店版 main.js:3953-3981 setScrollLock：html+body 双轴 overflow-x/y 分别
  // 保存原值+优先级、hidden !important 锁定，恢复时仅当仍是咱们的 hidden 才写回
  // （X 可能只设单轴，简写 overflow 会丢值；body 滚动时只锁 html 锁不住）。
  // 主包有 tooltip-core 的共享锁（与 reply-review 同计数），工作台单包走本地。
  function lockScroll(name) {
    const shared = G.XAM && G.XAM.scrollLock;
    if (shared) { shared.lock('wb:' + name); return; }
    if (scrollLocks.has(name)) return;
    if (!scrollLocks.size) {
      savedOverflow = [];
      for (const el of [document.documentElement, document.body]) {
        if (!el) continue;
        for (const axis of ['overflow-x', 'overflow-y']) {
          savedOverflow.push({ style: el.style, axis, value: el.style.getPropertyValue(axis), priority: el.style.getPropertyPriority(axis) });
          el.style.setProperty(axis, 'hidden', 'important');
        }
      }
    }
    scrollLocks.add(name);
  }
  function unlockScroll(name) {
    const shared = G.XAM && G.XAM.scrollLock;
    if (shared) { shared.unlock('wb:' + name); return; }
    if (!scrollLocks.delete(name)) return;
    if (!scrollLocks.size && savedOverflow) {
      for (const it of savedOverflow) {
        if (it.style.getPropertyValue(it.axis) === 'hidden' && it.style.getPropertyPriority(it.axis) === 'important') {
          it.style.setProperty(it.axis, it.value, it.priority);
        }
      }
      savedOverflow = null;
    }
  }
  const METRIC_ANCHOR = { estimate: '.xwb-barlegend', earned: '.xwb-barlegend', period: '.xwb-expo-grid', share: '.xwb-expo', today: '.xwb-live-today', week: '.xwb-live-7d', followers: '.xwb-idmeta' };
  function metricDescribe(a) {
    // 商店版 metric-alerts.js describe 原版文案（昨天/上次、本期已赚、周环比无符号%）
    const diff = Math.abs(a.after - a.before);
    const chg = a.down ? t('少了') : t('多了');
    const base = a.yesterday ? t('比昨天') : t('比上次');
    const delta = t('比上次同步') + chg + ' <b>' + C.count(diff, lang()) + ' ' + t('次') + '</b>';
    if (a.kind === 'today') {
      return a.milestone
        ? [t('今日曝光突破'), C.count(a.milestone, lang()), delta]
        : [t('今日曝光'), C.count(a.after, lang()), delta];
    }
    if (a.kind === 'estimate' || a.kind === 'earned') {
      const name = a.kind === 'estimate' ? t('整期预估') : t('本期已赚');
      return [name + base + chg, moneyText(diff, 0), moneyText(a.before, 0) + ' → <b>' + moneyText(a.after, 0) + '</b>'];
    }
    if (a.kind === 'period') {
      const name = a.key === 'total' ? t('本期曝光') : t('蓝V曝光');
      const sub = a.blueDelta ? t('蓝V曝光') + (a.blueDelta > 0 ? t('增加了') : t('减少了')) + ' <b>' + C.count(Math.abs(a.blueDelta), lang()) + '</b>'
        : t('目前') + ' <b>' + C.count(a.after, lang()) + '</b>';
      return [name + base + chg, C.count(diff, lang()), sub];
    }
    if (a.kind === 'share') {
      return [(a.down ? t('蓝V占比降至') : t('蓝V占比升至')), a.after + '%',
        base + (a.down ? t('低了') : t('高了')) + ' <b>' + diff + ' ' + t('个百分点') + '</b>'];
    }
    if (a.kind === 'followers') return [t('粉丝') + base + chg, C.count(diff, lang()), t('目前') + ' <b>' + C.count(a.after, lang()) + '</b>'];
    if (a.rate) {
      const rounded = Math.abs(Math.round(a.rate));
      const amount = rounded === 0 ? '<1%' : rounded > 999 ? '999%+' : rounded + '%';
      return [t('近 7 天认证曝光') + (a.down ? t('下降') : t('上升')), amount,
        t('前 7 天') + ' ' + C.count(a.before, lang()) + ' → ' + t('这 7 天') + ' <b>' + C.count(a.after, lang()) + '</b>'];
    }
    return [t('近 7 天认证曝光'), C.count(a.after, lang()), delta];
  }
  function closeMetric() {
    clearTimeout(metricTimer); metricTimer = null;
    if (metricHi) { metricHi.classList.remove('xwb-metric-highlight'); metricHi = null; }
    if (metricEl) metricEl.remove();
    metricEl = null;
  }
  // 商店版 content/metric-alerts.js:254-285 position/schedule：滚动/缩放
  // 按锚点行中心重算气泡坐标（edge above/below 同步），rAF 合并。
  // 此前气泡 fixed 钉死首帧坐标，页面一滚就与指标行脱节。
  let metricPosRaf = 0;
  function scheduleMetricPos() {
    if (!metricEl || metricPosRaf) return;
    metricPosRaf = requestAnimationFrame(() => {
      metricPosRaf = 0;
      if (!metricEl || !root) return;
      const pr = metricPanelRect();
      if (!pr) return;
      const kind = metricEl.dataset.kind || '';
      const anchor = root.querySelector(METRIC_ANCHOR[kind] || '.xwb-live-today');
      const ar = anchor ? anchor.getBoundingClientRect() : null;
      const clipTop = Math.max(pr.top, 0), clipBottom = Math.min(pr.bottom, window.innerHeight);
      let y = pr.top + 96, edge = '';
      if (ar && ar.width > 0 && ar.height > 0 && clipBottom > clipTop) {
        const cy = (ar.top + ar.bottom) / 2;
        edge = cy < clipTop ? 'above' : cy > clipBottom ? 'below' : '';
        y = Math.max(clipTop, Math.min(cy, clipBottom));
      }
      const pos = C.metricPlacement(pr, y, metricEl.offsetWidth, metricEl.offsetHeight, window.innerWidth, window.innerHeight);
      if (!pos) return;
      metricEl.style.left = pos.left + 'px'; metricEl.style.top = pos.top + 'px';
      metricEl.style.setProperty('--notice-y', pos.tip + 'px');
      metricEl.dataset.edge = edge;
      metricEl.dataset.side = edge || (kind === 'week' && pos.side === 'left') ? 'detached' : pos.side;
    });
  }
  /* 面板卡片矩形：隐藏/收起/零尺寸返回 null，气泡排队等面板可见再弹，
   * 绝不用零矩形算坐标（旧逻辑在分析页等隐藏路由把气泡弹到页面左上角）。 */
  function metricPanelRect() {
    if (!root || root.hidden || collapsed) return null;
    const card = root.querySelector('.xwb-card');
    if (!card || card.hidden) return null;
    const r = card.getBoundingClientRect();
    return r.width >= 40 && r.height >= 40 ? r : null;
  }
  function metricDefer() {
    const now = Date.now();
    // 原版 metric-alerts lifetime=45000：过期作废不续命
    metricQueue = metricQueue.filter((q) => q.expires > now);
    if (metricQueue.length && !metricRetryTimer) {
      metricRetryTimer = setTimeout(() => { metricRetryTimer = null; showMetricNext(); }, 2000);
    }
  }
  function showMetricNext() {
    if (metricEl || !root) return;
    const now = Date.now();
    metricQueue = metricQueue.filter((q) => q.expires > now);
    if (!metricQueue.length) return;
    const pr = metricPanelRect();
    if (!pr) { metricDefer(); return; }
    const a = metricQueue.shift();
    const anchor = root.querySelector(METRIC_ANCHOR[a.kind] || '.xwb-live-today');
    const ar = anchor ? anchor.getBoundingClientRect() : null;
    // 锚点对齐原版 metric-alerts anchor()：对齐指标行中心，行在面板可视区外
    // 则钳到边缘并标 edge above/below（尾巴改指方向），绝不滚动页面。
    const clipTop = Math.max(pr.top, 0), clipBottom = Math.min(pr.bottom, window.innerHeight);
    let y = pr.top + 96, edge = '';
    if (ar && ar.width > 0 && ar.height > 0 && clipBottom > clipTop) {
      const cy = (ar.top + ar.bottom) / 2;
      edge = cy < clipTop ? 'above' : cy > clipBottom ? 'below' : '';
      y = Math.max(clipTop, Math.min(cy, clipBottom));
    }
    const [title, value, detail] = metricDescribe(a);
    const el = document.createElement('div');
    el.className = 'xwb-metric-notice' + (a.down ? ' is-decrease' : '');
    el.dataset.kind = a.kind;
    el.innerHTML = (Sprite.renderPeekSpirit ? Sprite.renderPeekSpirit(a.kind, a.down) : '') +
      '<div class="xwb-metric-copy" role="status" aria-atomic="true"><div>' + esc(title) + ' <strong>' + esc(value) + '</strong></div><small>' + detail + '</small></div>' +
      '<button type="button" class="xwb-metric-x" aria-label="' + esc(t('关闭提醒')) + '">×</button>';
    // 定位完成前先藏在视口外，杜绝未定位时在左上角闪一帧
    el.style.left = '-9999px'; el.style.top = '-9999px'; el.style.visibility = 'hidden';
    document.body.appendChild(el);
    const pos = C.metricPlacement(pr, y, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight);
    if (!pos) { el.remove(); metricQueue.unshift(a); metricDefer(); return; }
    metricEl = el;
    el.style.left = pos.left + 'px'; el.style.top = pos.top + 'px';
    el.style.visibility = '';
    el.style.setProperty('--notice-y', pos.tip + 'px');
    el.dataset.edge = edge;
    el.dataset.side = edge || (a.kind === 'week' && pos.side === 'left') ? 'detached' : pos.side;
    if (ar && ar.width > 0 && anchor) { anchor.classList.add('xwb-metric-highlight'); metricHi = anchor; }
    el.querySelector('.xwb-metric-x').addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // body 级提醒：合成 click 不清指标队列
      metricQueue = [];
      if (metricRetryTimer) { clearTimeout(metricRetryTimer); metricRetryTimer = null; }
      closeMetric();
    });
    metricTimer = setTimeout(() => { closeMetric(); showMetricNext(); }, 5000);
  }
  function metricEnabled() {
    // 原版 enabled() 映射：可见 + 数据页 + 未收起 + 探头频率非 low + 无设置/会员弹窗
    return document.visibilityState === 'visible' && tab === 'me' && !collapsed &&
      settings.aiSpritePeekFreq !== 'low' && !wbSetOpen && !wbMemberOpen;
  }
  function checkMetricAlerts() {
    try {
      const dm = (cycle && cycle.dmodel) || {};
      const live = dm.todayLive || null, l7 = dm.last7 || null;
      const cur = C.metricSnapshot({
        account: account ? account.handle : '', at: Date.now(),
        due: cycle ? cycle.payDate : null,
        estimate: cycle && cycle.est ? cycle.est.mid : null,
        earned: cycle && cycle.projected && cycle.soFar > 0 ? cycle.soFar : null,
        from: cycle ? cycle.from : null,
        total: cycle && cycle.hasWindow ? cycle.imp : null,
        verified: cycle && cycle.hasWindow && cycle.verifiedOk ? cycle.impV : null,
        extra: cycle ? cycle.recentExtra : null,
        share: cycle ? cycle.ratio : null,
        date: live && live.isToday ? live.date : null, source: live ? 'live' : null,
        today: live && live.isToday ? live.total : null,
        week: l7 && l7.days === 7 ? l7.impV : null, weekEnd: l7 ? l7.to : null,
        prior: l7 ? l7.prevImpV : null, rate: l7 ? l7.deltaPct : null,
        followers: account ? account.followers : null
      });
      if (!cur.account) return;
      chrome.storage.local.get(['xam_metric_alert_v1'], (r) => {
        const prev = r && r.xam_metric_alert_v1;
        const hasData = cur.today != null || cur.total != null || cur.followers != null;
        // stillCurrent（原版 paint）：数值又变了的排队事件作废，不弹过期数字
        metricQueue = metricQueue.filter((q) => cur[q.key || q.kind] === q.after);
        const primed = metricPrimed; metricPrimed = true; // 原版 metric-alerts 打开/重绘静默：首查只落快照
        if (primed && prev && prev.account === cur.account && hasData && metricEnabled()) {
          const events = C.metricCompare(prev, cur);
          const now = Date.now();
          for (const ev of events) {
            const key = ev.kind === 'earned' ? 'estimate' : ev.kind;
            metricQueue = metricQueue.filter((q) => (q.kind === 'earned' ? 'estimate' : q.kind) !== key);
            metricQueue.push(Object.assign({}, ev, { expires: now + 45000, queuedAt: now }));
          }
          if (events.length) showMetricNext();
        }
        if (hasData && (metricEnabled() || !prev || prev.account !== cur.account)) chrome.storage.local.set({ xam_metric_alert_v1: cur }); // 原版 disabled 时不更新 last，恢复后仍能比对
      });
    } catch (err) {}
  }
  function runPolish() {
    const ta = $('xwbPolishText');
    const text = ta ? ta.value.trim() : '';
    if (!text) { showFlash(t('先粘贴要润色的草稿')); return; }
    polishOut = t('润色中…'); render();
    aiCast(C.buildPolishPrompt(text, polishTpl, lang()), (ok, out) => {
      polishOut = ok && out ? C.spaceChecklist(window.XAM&&window.XAM.Text?window.XAM.Text.sanitizeDraft(out):out.trim()) : t('润色失败，请检查 AI 接口');
      render();
    });
  }
  function insightFacts() {
    const e = earnings || {};
    const lines = [
      t('累计收益') + ' ' + moneyText(e.total),
      t('总曝光') + ' ' + C.count(e.totalViews, lang()),
      t('蓝V占比') + ' ' + (e.verifiedRatio != null ? Math.round(e.verifiedRatio * 100) + '%' : '—'),
      t('粉丝') + ' ' + (account ? C.count(account.followers, lang()) : '—')
    ];
    const rs = C.rangeSummary(e.dailyRows || [], insightRange);
    if (rs.covered) lines.push(t('近') + rs.days + t('天') + ' ' + t('总曝光') + ' ' + C.count(rs.views, lang()) + ' · ' + t('蓝V占比') + ' ' + (rs.ratio != null ? Math.round(rs.ratio * 100) + '%' : '—') + (rs.deltaPct != null ? ' · ' + t('较上期') + ' ' + (rs.deltaPct >= 0 ? '+' : '') + Math.round(rs.deltaPct * 100) + '%' : '') + (rs.peakKey ? ' · ' + t('峰值日') + ' ' + rs.peakKey : ''));
    const top = (myPosts || []).slice().sort((a, b) => C.num(b.views) - C.num(a.views)).slice(0, 5);
    top.forEach((p, i) => lines.push((i + 1) + '. ' + C.count(p.views, lang()) + ' ' + t('曝光') + ' · ' + String(p.text || '').slice(0, 80)));
    return lines.join('\n');
  }
  function runInsight() {
    insightOut = t('分析中…'); render();
    aiCast(C.buildInsightPrompt(insightTopic, insightFacts(), lang()), (ok, out) => {
      insightOut = ok && out ? (window.XAM&&window.XAM.Text?window.XAM.Text.cleanAiText(out):out.trim()) : t('洞察失败，请检查 AI 接口');
      render();
    });
  }
  function runAsk() {
    const inp = $('xwbAskText');
    const q = inp ? inp.value.trim() : '';
    if (!q) { showFlash(t('先输入问题')); return; }
    askOut = t('分析中…'); render();
    aiCast(C.buildAskPrompt(q, insightFacts(), lang(), askHistory), (ok, out) => {
      askOut = ok && out ? (window.XAM&&window.XAM.Text?window.XAM.Text.cleanAiText(out):out.trim()) : t('洞察失败，请检查 AI 接口');
      askHistory = [{ q, a: askOut, at: Date.now() }].concat(askHistory).slice(0, 10); persistAsk();
      render();
    });
  }
  function runTrend(manual) {
    if (trendBusy) return;
    if (Date.now() < trendRetryAt) { if (manual) { trendNoteShown = true; render(); } return; }
    const items = (trendPool.length ? trendPool : radarItems).slice(0, 40);
    if (items.length < 8) { if (manual) showFlash(t('热点不足，稍后再试')); return; }
    if (hotSyncing || (typeof document !== 'undefined' && document.hidden)) return;
    trendBusy = true; trendFailed = false; render();
    // 加载动效最短展示 9 秒（光点 3s 周期三轮，Stone 指定下限）：从动效上屏起计时，成功/失败/未启动
    // 任一路径秒回都先压住结果、保持 trendBusy（舞台+粒子+刷新禁用）等满再落。
    const trendStartedAt = Date.now();
    const trendRunLang = lang();
    const keywords = C.peekProfile(myPosts).keywords.slice(0, 12);
    let trendSettled = false;
    const finishTrend = (apply) => {
      const wait = C.trendLoadingWaitMs(trendStartedAt, Date.now());
      const done = () => { trendBusy = false; apply(); render(); };
      if (wait > 0) setTimeout(done, wait); else done();
    };
    const trendTimeout = setTimeout(() => {
      if (trendSettled) return; trendSettled = true;
      finishTrend(() => { trendFailed = true; trendRetryAt = Date.now() + 30 * 60000; });
    }, 45000); // 原版 45s 超时：回调不回来不卡死加载态
    const started = aiCast(C.buildTrendPrompt(items, trendRunLang, keywords, Date.now()), (ok, out) => { // C区接线：now 供 recentPerHour 末样本新鲜度判定
      if (trendSettled) return; trendSettled = true; clearTimeout(trendTimeout);
      const parsed = ok && out ? C.parseTrendReading(
        window.XAM && window.XAM.Text ? window.XAM.Text.cleanAiText(out) : out, items, trendRunLang) : null;
      finishTrend(() => {
        if (parsed) {
          trendOut = parsed.summary; trendAt = Date.now(); trendIds = parsed.ids; trendExpanded = true; trendLang = trendRunLang; trendRetryAt = trendAt + 15 * 60000; trendNoteShown = false; // 成功不预显倒计时，点重读被拦才显形
          trendSnap = C.trendSnapshot(items);
          try { chrome.storage.local.set({ [TREND_KEY]: { text: trendOut, at: trendAt, ids: trendIds, lang: trendLang, snapshot: trendSnap } }); } catch (e) {}
        } else {
          trendFailed = true; trendRetryAt = Date.now() + 30 * 60000; // 失败/解析不合格冷却 30 分钟，不反复烧额度
        }
      });
    });
    if (started === false && !trendSettled) {
      trendSettled = true; clearTimeout(trendTimeout);
      finishTrend(() => { trendFailed = true; trendRetryAt = Date.now() + 30 * 60000; });
    }
  }
  // 进入热点页自动解读：900ms 防抖；样本<8/忙/冷却/同步中/页面隐藏/弹窗打开不触发；
  // 已有解读时按原版 diff 阈值判定是否重读（15 分钟内永不重读）。
  function scheduleTrendCheck(pool) {
    if (Array.isArray(pool) && pool.length) trendPool = pool.slice(0, 40);
    if (trendTimer || trendBusy || tab !== 'hot' || trendPool.length < 8 || Date.now() < trendRetryAt) return;
    if (hotSyncing || (typeof document !== 'undefined' && document.hidden)) return;
    if (typeof document !== 'undefined' && document.querySelector('[aria-modal="true"]')) return;
    const langChanged = !!trendLang && trendLang !== lang();
    if (trendOut && !langChanged && !C.trendShouldReread(trendSnap, trendPool, trendAt, Date.now(), false)) return;
    if (!trendOut && trendSnap && !C.trendShouldReread(trendSnap, trendPool, trendAt, Date.now(), langChanged)) return;
    trendTimer = setTimeout(() => { trendTimer = 0; runTrend(false); }, 900);
    // 自动更新巡检：停留在热点页不重渲染时也要能到点重读（60 秒查一次，
    // 真正重读仍由 trendShouldReread 的 15/30/60 分钟门槛 + 成功15/失败30冷却决定）
    if (!trendTickTimer && typeof setInterval === 'function') {
      trendTickTimer = setInterval(() => {
        if (tab !== 'hot' || (typeof document !== 'undefined' && document.hidden)) return;
        scheduleTrendCheck(trendPool);
      }, 60000);
    }
  }
  function downloadText(name, text) {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e) {}
  }
  function exportDiagnostic() {
    recordDiag('info', 'diagnostic.export', { tab });
    const finish = (logs) => {
      const info = C.buildDiagnosticReport({
        now: Date.now(),
        version: (() => { try { return chrome.runtime.getManifest().version; } catch (e) { return ''; } })(),
        lang: lang(), path: location.pathname, ua: navigator.userAgent,
        settings,
        account,
        model: earnings,
        counts: { radar: radarItems.length, benchmarks: benchmarks.length, myPosts: (myPosts || []).length, tab },
        logs,
      });
      try { downloadText('x-helper-diagnostic.json', JSON.stringify(info, null, 2)); }
      catch (e) { diagExportFailed = true; diagExportNote = L3('未能导出，请重试', 'Export failed. Try again.', 'エクスポート失敗。再試行してください'); render(); return; } // 商店版 main.js:7883-7885 失败 note 留卡片、不 done
      // 商店版 main.js:7412-7419：成功 note 上卡片，4 秒后清除（设置开着才重绘）
      diagExportFailed = false;
      diagExportNote = L3('诊断日志已导出', 'Diagnostic log exported', '診断ログをエクスポートしました');
      render();
      clearTimeout(diagExportTimer);
      diagExportTimer = setTimeout(() => { diagExportNote = ''; if (wbSetOpen) render(); }, 4000);
    };
    try {
      chrome.storage.local.get([DIAG_LOG_KEY], (r) => {
        const stored = r && Array.isArray(r[DIAG_LOG_KEY]) ? r[DIAG_LOG_KEY] : [];
        finish((diagLogs && diagLogs.length ? diagLogs : stored).slice(-C.DIAG_MAX_LOGS));
      });
    } catch (e) { finish(diagLogs || []); }
  }
  function setVoiceLook(v) {
    const at = String(v).lastIndexOf(':');
    if (at < 1) return;
    const handle = v.slice(0, at).toLowerCase(), look = v.slice(at + 1);
    voiceLooks[handle] = look;
    try { chrome.storage.local.set({ xam_voice_looks_v1: voiceLooks }); } catch (e) {}
    render();
  }
  function loadVoiceLooks() {
    try {
      chrome.storage.local.get(['xam_voice_looks_v1'], (r) => {
        if (r && r.xam_voice_looks_v1) { voiceLooks = r.xam_voice_looks_v1; if (tab === 'bench') render(); }
      });
    } catch (e) {}
  }
  /* 图库预览：点热点缩略图打开灯箱，左右切换当前列表全部带图帖，键盘方向键/Esc。 */
  // gallery hover 预览（商店版 0.1.26 gallery.js:86-181 preview/bindGallery：
  // 200ms 悬浮、宽≤440 高≤640、最小 150×120、计数角标、滚动/移出隐藏）。
  // 热点行 .xwb-rowmedia 沿用底边对齐（choices 分支 gallery.js:100-107）；
  // 选题 tile .xwb-topic-gallery-item 照原版非 choices 分支（gallery.js:
  // 108-112）：高 min(640,innerHeight-24)、相对面板（cp-bubble→.xwb-card）
  // 垂直居中、alignItems center，计数 n/N（gallery.js:117-118，同 rail 全部
  // tile）。咱们 tile 缩略图 name=thumb 太小，预览图升 name=medium（适配）。
  let galleryHoverTimer = 0, galleryHoverEl = null;
  const hideGalleryHover = () => {
    clearTimeout(galleryHoverTimer);
    if (galleryHoverEl) { galleryHoverEl.remove(); galleryHoverEl = null; }
  };
  if (typeof document !== 'undefined') document.addEventListener('pointerover', (ev) => {
    const tile = ev.target.closest && ev.target.closest('.xwb-rowmedia, .xwb-topic-gallery-item, .cp-candidate .cp-gallery-item');
    if (!tile || ev.pointerType !== 'mouse' || tile.contains(ev.relatedTarget)) return;
    hideGalleryHover();
    galleryHoverTimer = setTimeout(() => {
      const img = tile.querySelector('img'); if (!img || !tile.isConnected) return;
      const panel = tile.closest('.xwb-card') || tile;
      const r = panel.getBoundingClientRect();
      const left = r.left - 24, right = window.innerWidth - r.right - 24;
      const onLeft = left >= 260 || left >= right;
      const width = Math.min(440, onLeft ? left : right);
      const isTopic = tile.classList.contains('xwb-topic-gallery-item');
      let height, top, alignItems;
      if (isTopic) {
        height = Math.min(640, window.innerHeight - 24);
        top = Math.max(12, Math.min(window.innerHeight - height - 12, r.top + (r.height - height) / 2));
        alignItems = 'center';
      } else {
        const tileR = tile.getBoundingClientRect();
        const bottom = Math.min(window.innerHeight - 12, Math.max(tileR.bottom, Math.min(window.innerHeight - 12, 132)));
        height = Math.min(640, bottom - 12);
        top = bottom - height;
        alignItems = 'flex-end';
      }
      if (width < 150 || height < 120) return;
      galleryHoverEl = document.createElement('div');
      galleryHoverEl.className = 'xwb-hover-preview';
      galleryHoverEl.setAttribute('aria-hidden', 'true');
      Object.assign(galleryHoverEl.style, { left: (onLeft ? r.left - width - 12 : r.right + 12) + 'px',
        top: top + 'px', width: width + 'px', height: height + 'px', justifyContent: onLeft ? 'end' : 'start', alignItems });
      const frame = document.createElement('div');
      const big = document.createElement('img');
      big.src = String(img.src).replace(/name=[a-z0-9]+/i, 'name=medium');
      big.style.maxHeight = height + 'px';
      big.onerror = () => { if (galleryHoverEl) galleryHoverEl.remove(); };
      frame.appendChild(big);
      if (isTopic) {
        const rail = tile.closest('.xwb-topic-rail');
        const tiles = rail ? [...rail.querySelectorAll('.xwb-topic-gallery-item')] : [tile];
        const count = document.createElement('span');
        count.textContent = (tiles.indexOf(tile) + 1) + ' / ' + tiles.length;
        frame.appendChild(count);
      }
      galleryHoverEl.appendChild(frame);
      document.body.appendChild(galleryHoverEl);
    }, 200);
  }, true);
  if (typeof document !== 'undefined') document.addEventListener('pointerout', (ev) => {
    const tile = ev.target.closest && ev.target.closest('.xwb-rowmedia, .xwb-topic-gallery-item, .cp-candidate .cp-gallery-item');
    if (tile && !tile.contains(ev.relatedTarget)) hideGalleryHover();
  }, true);
  // 原版 bindGallery scroll 即 hide（gallery.js:148-149）
  if (typeof document !== 'undefined') document.addEventListener('scroll', hideGalleryHover, true);
  if (typeof document !== 'undefined') document.addEventListener('load', (ev) => {
    const img = ev.target;
    if (img && img.matches && img.matches('.xwb-rowthumb') && img.naturalHeight > 2 * img.naturalWidth) img.classList.add('tall');
  }, true);
  // 区间深链参考面板（商店版 main.js showPeriodReference + analytics-range selectRange）
  let periodHost = null;
  function showPeriodReference() {
    if (periodHost) { periodHost.remove(); periodHost = null; }
    if (location.pathname !== '/i/account_analytics') return;
    const hash = location.hash;
    const range = C.parsePeriod(hash);
    if (!range || !(window.XAM && window.XAM.analyticsRange)) return;
    const panel = document.createElement('div');
    panel.style.cssText = 'all:initial;position:fixed;bottom:20px;right:16px;z-index:2147483000';
    const root = panel.attachShadow({ mode: 'open' });
    const wrap = document.createElement('div');
    wrap.setAttribute('role', 'status');
    if (document.documentElement.getAttribute('data-xam-theme') === 'dark') wrap.style.cssText = '--xam-pr-bg:#16181c;--xam-pr-fg:#e7e9ea;--xam-pr-line:#2f3336'; // 原版 main.js:3609 dark 类
    const paint = (status) => {
      // 商店版 view.js:902-906 periodReference 三态文案（词典未收录，走 L3 防英/日裸露中文）
      const msg = status === 'selected'
        ? (range.kind === 'verified' ? L3('已选好日期并开启蓝V筛选。', 'Dates selected and Verified turned on.', '日付を選択し認証フィルターをオンにしました。') : L3('已选好日期。', 'Dates selected.', '日付を選択しました。'))
        : status === 'manual'
          ? (range.kind === 'verified' ? L3('未能确认日期或蓝V筛选，请在概览中核对。', 'Check the dates and Verified filter in Overview. The selection could not be confirmed.', '日付または認証フィルターを確認できませんでした。概要でご確認ください。') : L3('未能确认日期，请在概览中核对。', 'Check the dates in Overview. The selection could not be confirmed.', '日付を確認できませんでした。概要でご確認ください。'))
          : (range.kind === 'verified' ? L3('正在选择日期并开启蓝V筛选…', 'Selecting dates and turning on Verified…', '日付を選択し認証フィルターをオンにしています…') : L3('正在选择日期…', 'Selecting dates…', '日付を選択しています…'));
      // 商店版 view.js:899-921 periodReference：品牌·指标·期别、日期带 UTC、时刻注脚、关闭 ×
      const note = range.time && status !== 'pending'
        ? L3('X-Helper 只统计到上方时间，X 展示的全天数据可能不同。',
            ' X-Helper stops at the time shown. X may show the full day.',
            'X-Helper は上記時刻まで集計。X の終日データと異なる場合があります。') : '';
      wrap.innerHTML = '<style>:host{font:13px/1.5 -apple-system,sans-serif}aside{background:var(--xam-pr-bg,#fff);color:var(--xam-pr-fg,#0f1419);border:1px solid var(--xam-pr-line,#eff3f4);border-radius:14px;padding:12px 14px;box-shadow:0 12px 34px rgba(0,0,0,.22);max-width:300px}b{display:block;margin-bottom:2px}button{float:right;border:0;background:none;cursor:pointer}small{display:block}</style>' +
        '<aside><button type="button" aria-label="' + esc(t('关闭')) + '">×</button><b>' +
        esc('X-Helper · ' + t(range.kind === 'verified' ? '蓝V曝光' : '总曝光') + ' · ' + t(range.which === 'previous' ? '上期同期' : '本期')) + '</b>' +
        '<div>' + esc(range.from + ' – ' + range.to + (range.time ? ' ' + range.time : '') + ' UTC') + '</div>' +
        '<small>' + esc(msg + note) + '</small></aside>';
    };
    paint('pending');
    wrap.addEventListener('click', (ev) => { if (ev.target.closest('button')) panel.remove(); });
    root.appendChild(wrap);
    document.documentElement.appendChild(panel);
    periodHost = panel;
    const active = () => panel.isConnected && location.hash === hash && location.pathname === '/i/account_analytics';
    const finish = (selected) => {
      if (!active()) return;
      paint(selected ? 'selected' : 'manual');
      if (selected) setTimeout(() => panel.remove(), range.time ? 8000 : 3500);
    };
    window.XAM.analyticsRange.selectRange(document, range, active).then(finish, () => finish(false));
  }
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', showPeriodReference);
  function openGallery(id) {
    const items = radarItems.filter((x) => x.thumb);
    openGalleryItems(items, items.findIndex((x) => String(x.id) === String(id)));
  }
  // 选题画廊灯箱（原版 gallery.js:8-84 showImage：同画廊全部 tile 依次
  // ‹ n/N ›、视频 tile 角标作 note、查看原帖/打开原帖播放随 tile 切）；
  // 复用来源卡灯箱 paintGallery，tile 归一成 {thumb,url,hasVideo,note}。
  function openTopicGallery(v) {
    const cut = String(v || '').lastIndexOf(':');
    if (cut < 0) return;
    const it = (studioLib && studioLib.topic || []).find((x) => String(x.id) === String(v).slice(0, cut));
    if (!it) return;
    const fmtDur = (ms) => { const n = Number(ms); if (!Number.isFinite(n) || n <= 0) return ''; const sec = Math.max(1, Math.round(n / 1000)); const h = Math.floor(sec / 3600), mn = Math.floor((sec % 3600) / 60), sc = sec % 60; const pad = (q) => String(q).padStart(2, '0'); return h > 0 ? h + ':' + pad(mn) + ':' + pad(sc) : pad(mn) + ':' + pad(sc); };
    const items = (Array.isArray(it.mediaItems) ? it.mediaItems : [])
      .filter((m) => m && (C.safeHttpsUrl(m.url) || m.type === 'video' || m.type === 'gif'))
      .map((m) => {
        const video = m.type === 'video' || m.type === 'gif';
        return { thumb: C.safeHttpsUrl(m.url), url: it.url, hasVideo: video,
          note: video ? (m.type === 'gif' ? 'GIF' : (fmtDur(m.durationMs) || t('视频'))) : '' };
      });
    openGalleryItems(items, Number(String(v).slice(cut + 1)) || 0);
  }
  function openGalleryItems(items, index) {
    galleryItems = items;
    galleryIndex = index;
    if (galleryIndex < 0 || galleryIndex >= galleryItems.length) return;
    closeGallery();
    galleryEl = document.createElement('div');
    galleryEl.className = 'xwb-gallery';
    galleryEl.setAttribute('role', 'dialog'); galleryEl.setAttribute('aria-modal', 'true'); // 商店版 gallery.js:14 showModal
    galleryEl.setAttribute('aria-label', t('原图预览'));
    document.body.appendChild(galleryEl); lockScroll('gallery');
    paintGallery();
    galleryEl.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // body 级 light DOM：合成 click 不关灯箱/不翻页（原版 gallery.js dialog 在 shadow 内）
      const b = ev.target.closest('[data-gal]');
      if (!b) { if (ev.target === galleryEl || ev.target.classList.contains('xwb-gallery-stage')) closeGallery(); return; } // 商店版 gallery.js:63-65 点 backdrop/stage 关闭、点图切 detail
      const act = b.getAttribute('data-gal');
      if (act === 'close') closeGallery();
      else if (act === 'detail') { const st = galleryEl.querySelector('.xwb-gallery-stage'); if (st) st.classList.toggle('detail'); }
      else { galleryIndex = C.galleryStep(galleryIndex, act === 'next' ? 1 : -1, galleryItems.length); paintGallery(); }
    });
    galleryEl.tabIndex = -1;
    const galClose = galleryEl.querySelector('[data-gal="close"]');
    if (galClose) galClose.focus(); else galleryEl.focus(); // 商店版 gallery.js:20 关闭钮 autofocus
    galleryEl.addEventListener('keydown', (ev) => {
      if (ev.isTrusted === false || C.isImeEvent(ev)) return; // 合成 Esc/方向键不关灯箱不翻页
      if (ev.key === 'Escape') closeGallery();
      else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault();
        galleryIndex = C.galleryStep(galleryIndex, ev.key === 'ArrowRight' ? 1 : -1, galleryItems.length);
        paintGallery();
      }
    });
  }
  function paintGallery() {
    if (!galleryEl) return;
    const x = galleryItems[galleryIndex];
    if (!x) { closeGallery(); return; }
    const big = String(x.thumb || '').replace(/name=[a-z0-9]+/i, 'name=medium');
    galleryEl.innerHTML =
      // 商店版 view.js:4187-4190 radarPostUrl 口径，无原帖链接不留 # 死链
      '<div class="xwb-gallery-bar">' + (radarPostUrl(x) ? '<a href="' + esc(radarPostUrl(x)) + '" target="_blank" rel="noopener noreferrer">' + t(x.hasVideo ? '打开原帖播放' : '查看原帖') + ' ↗</a>' : '') +
      (C.safeHttpsUrl(big) ? '<a href="' + esc(C.safeHttpsUrl(big)) + '" download target="_blank" rel="noopener noreferrer">' + t('下载') + '</a>' : '') +
      '<button type="button" data-gal="close" aria-label="' + t('关闭') + '">✕</button></div>' +
      '<div class="xwb-gallery-stage">' + (big ? '<img data-gal="detail" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(big)) + '" alt="">' : '') +
      (x.note ? '<span class="xwb-gallery-note">' + esc(x.note) + '</span>' : x.hasVideo ? '<span class="xwb-gallery-note">' + t('视频') + '</span>' : (x.mediaCount > 1 ? '<span class="xwb-gallery-note">' + x.mediaCount + '</span>' : '')) + '</div>' +
      '<div class="xwb-gallery-nav"><button type="button" data-gal="prev"' + (galleryIndex <= 0 ? ' disabled' : '') + ' aria-label="' + t('上一项') + '">‹</button>' +
      '<output>' + (galleryIndex + 1) + ' / ' + galleryItems.length + '</output>' +
      '<button type="button" data-gal="next"' + (galleryIndex >= galleryItems.length - 1 ? ' disabled' : '') + ' aria-label="' + t('下一项') + '">›</button></div>';
    const galImg = galleryEl.querySelector('.xwb-gallery-stage img');
    if (galImg) galImg.onerror = () => { // 商店版 gallery.js:57-60 图片未能加载
      galImg.hidden = true;
      let note = galleryEl.querySelector('.xwb-gallery-note');
      if (!note) { note = document.createElement('span'); note.className = 'xwb-gallery-note'; galleryEl.querySelector('.xwb-gallery-stage').appendChild(note); }
      note.textContent = L3('图片未能加载', 'Image unavailable', '画像を読み込めません');
    };
  }
  function closeGallery() { if (galleryEl) galleryEl.remove(); galleryEl = null; unlockScroll('gallery'); }

  /** 蓝V大神庆祝弹窗：三项数据齐备后只弹一次（按账号记 xam_celebrate_v1，防重复） */
  function markCelebrated() {
    const h = account ? String(account.handle || '').toLowerCase() : '';
    celebrateSeen = Object.assign({}, celebrateSeen || {}, { [h]: Date.now() });
    try { chrome.storage.local.set({ xam_celebrate_v1: celebrateSeen }); } catch (e) {}
  }
  function renderCelebrate() {
    const e = earnings || {};
    const done = (!!e.hasData ? 1 : 0) + ((e.series && e.series.some((x) => C.num(x.views) > 0)) ? 1 : 0) + ((myPosts && myPosts.length) ? 1 : 0);
    if (done < 3 || !account || !account.handle) return '';
    if (celebrateSeen === null) {
      celebrateSeen = {};
      try { chrome.storage.local.get(['xam_celebrate_v1'], (r) => {
        celebrateSeen = (r && r.xam_celebrate_v1) || {};
        if (!celebrateSeen[String(account.handle).toLowerCase()]) render();
      }); } catch (err) {}
      return '';
    }
    if (celebrateSeen[String(account.handle).toLowerCase()]) return '';
    if (celebrateStep === 2) return renderCelebratePersona();
    // 商店版 view.js:3761-3806 庆祝首步：副标题/第二项随是否已开通收益切换，
    // 左列三项已同步、右列三项权益，按钮带 →/回到主页
    const enrolled = !!(e.enrolled || e.status === 'enrolled');
    const celebSub = enrolled
      ? L3('数据已同步，创作副驾已就绪', 'Synced and ready on Home', '同期完了。ホームで使えます')
      : L3('进度已同步，创作副驾已就绪', 'Progress synced and ready on Home', '進捗を同期しました。ホームで使えます');
    const items = [
      L3('曝光趋势已同步', 'Views & trends synced', '表示推移を同期しました'),
      enrolled ? L3('创作者收益与状态已同步', 'Creator rewards & status synced', 'クリエイター収益と状態を同期しました')
        : L3('收益门槛与进度已同步', 'Eligibility & progress synced', '収益基準と進捗を同期しました'),
      L3('近期爆款榜已就绪', 'Top posts ready', '直近のヒット一覧が使えます'),
      L3('24h 热点雷达', '24h hot-post radar', '24h ホットレーダー'),
      L3('对标账号近期爆款', 'Creator watchlist hits', 'ベンチマークの直近ヒット'),
      L3('蓝 V 小精灵 AI 写稿', 'Copilot AI tweet drafts', 'AI 精霊の下書き')];
    const ava = account.avatar
      ? '<img class="xwb-cele-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(account.avatar)) + '" alt="">'
      : '<span class="xwb-cele-ava fb">' + esc(C.firstGrapheme(account.name || account.handle || '?').toUpperCase()) + '</span>';
    return '<div class="xwb-ob-backdrop ob-backdrop" data-act="celebrate-dismiss">' +
      '<div class="xwb-celeb-modal celeb-modal" role="dialog" aria-modal="true" aria-label="' + esc(L3('恭喜你，加入 X助手', 'Welcome to X-Helper!', 'X助手へようこそ！')) + '">' + // 商店版 view.js:3774/3786 标题（品牌换 X助手）
      '<button type="button" class="celeb-x" data-act="celebrate-dismiss" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">✕</button>' +
      '<div class="celeb-body">' + ava + '<div class="celeb-title">' + esc(L3('恭喜你，加入 X助手', 'Welcome to X-Helper!', 'X助手へようこそ！')) + '</div>' +
      '<p class="celeb-sub">' + esc(celebSub) + '</p>' +
      '<ul class="celeb-list">' + items.map((x) => '<li>✓ ' + esc(x) + '</li>').join('') + '</ul></div>' +
      '<div class="celeb-actions"><button type="button" class="celeb-btn primary" data-act="celebrate-next">' + esc(L3('下一步：设置写作偏好 →', 'Next: Writing preferences →', '次へ：執筆の好みを設定 →')) + '</button>' +
      '<button type="button" class="celeb-btn" data-act="celebrate-skip">' + esc(L3('先跳过，回到主页', 'Skip to Home', 'スキップしてホームへ')) + '</button></div></div></div>';
  }


  // 庆祝第二步（遗漏#18，照原版 view.js:2136-2262）：persona 编辑 + 信任说明 + Pro 引导
  function renderCelebratePersona() {
    const OC = onboardCore();
    const ja = lang() === 'ja', en = lang() === 'en'; // 原版 view.js:3711-3748 中/英两套，ja 用 onboarding-core 的 labelJa/valJa，不再回退英文
    const draft = celebratePersonaDraft || '';
    const chips = OC ? OC.PERSONA_CHIPS : [];
    const trust = OC ? OC.CELEBRATE_TRUST : [];
    const chipHtml = chips.map((c) => {
      const val = ja ? (c.valJa || c.valEn) : en ? c.valEn : c.valZh;
      const on = draft.includes(val);
      return '<button type="button" class="xwb-cele-chip' + (on ? ' on' : '') + '" data-act="celebrate-persona-chip" data-v="' + esc(val) + '" title="' + esc(val) + '" aria-pressed="' + on + '">' +
        esc(ja ? (c.labelJa || c.labelEn) : en ? c.labelEn : c.labelZh) + '</button>';
    }).join('');
    return '<div class="xwb-ob-backdrop ob-backdrop" data-act="celebrate-dismiss">' +
      '<div class="xwb-celeb-modal celeb-modal xwb-cele-persona" role="dialog" aria-modal="true" aria-label="' + esc(L3('定制你的 X助手小精灵', 'Meet your AI Spirit', 'AI 精霊をカスタマイズ')) + '">' +
      '<div class="xwb-cele-head"><button type="button" data-act="celebrate-back" aria-label="' + esc(t('返回')) + '">← ' + esc(t('返回')) + '</button>' +
      '<b>' + esc(L3('定制你的 X助手小精灵', 'Meet your AI Spirit', 'AI 精霊をカスタマイズ')) + '</b>' +
      '<button type="button" data-act="celebrate-dismiss" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">✕</button></div>' +
      '<div class="celeb-spirit-hero"><span class="celeb-spirit-mascot" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
      '<div class="celeb-speech">' + esc(L3('告诉我你喜欢的口吻，我会记在「我的风格」里。', 'These preferences apply to My Voice.' /* 商店版 view.js:3732 */, '好きな口調を教えてね。「マイスタイル」に覚えます。')) + '</div></div>' +
      '<div class="xwb-cele-chips" role="group" aria-label="' + esc(L3('选择常用写作风格', 'Quick style cards' /* 商店版 view.js:3736 */, '執筆スタイルを選択')) + '">' + chipHtml + '</div>' +
      '<textarea id="xwbCelePersona" maxlength="2500" rows="3" aria-label="' + esc(L3('创作设定', 'Persona', 'ペルソナ設定')) + '" placeholder="' + esc(L3('例如：口语短句、少用破折号、多讲实操细节…', 'e.g. Short punchy lines, concrete takeaways…' /* 商店版 view.js:3711-3714 */, '例：口語の短文、ダッシュ少なめ、実践的な詳細多め…')) + '">' + esc(draft) + '</textarea>' +
      '<div class="xwb-cele-count">' + draft.length + ' / 2500</div>' +
      // 商店版 view.js:3738-3748 信任行图标 ✦/🛡、首行英文逐字（core 文案 en 多 own，此处对齐）
      '<ul class="xwb-cele-trust">' + trust.map((x, i) => '<li>' + (i === 0 ? '✦ ' : i === trust.length - 1 ? '🛡 ' : '⇄ ') + esc(lang() === 'zh' ? x.zh : lang() === 'ja' ? (x.ja || x.en) : i === 0 ? 'Uses your X Grok account by default' : x.en) + '</li>').join('') + '</ul>' +
      '<div class="xwb-cele-pro"><b>' + esc(L3('想要云端稳定出稿？', 'Want stable hosted drafting?', '安定したクラウド下書きが欲しい？')) + '</b><span>' +
      esc(L3('Pro 每日 100 次托管 AI + 云同步备份 + 官方分身包', 'Pro: 100 hosted AI drafts/day + cloud sync + official packs', 'Pro：1日100回クラウド AI＋同期＋公式パック')) + '</span>' +
      '<button type="button" class="xwb-patrol-more" data-act="celebrate-open-pro">' + esc(L3('了解 Pro', 'About Pro', 'Pro について')) + '</button></div>' +
      '<div class="xwb-cele-btns"><button type="button" data-act="celebrate-home">' + esc(L3('稍后再设', 'Later' /* 商店版 view.js:3753 */, '後で設定')) + '</button>' +
      '<button type="button" data-act="celebrate-open-api">' + esc(L3('去配置自定义 API', 'Configure Custom API', 'カスタム API を設定')) + '</button>' +
      '<button type="button" class="primary" data-act="celebrate-save-spirit">' + esc(L3('保存并回主页', 'Save & start' /* 商店版 view.js:3754 */, '保存してホームへ')) + '</button></div></div></div>';
  }

  function renderOnboardingGuide(mode) {
    const e = earnings || {};
    const s1 = !!e.hasData, s2 = !!(e.series && e.series.some((x) => C.num(x.views) > 0)), s3 = !!(myPosts && myPosts.length);
    const done = (s1 ? 1 : 0) + (s2 ? 1 : 0) + (s3 ? 1 : 0);
    // 对齐参考布局：完整三步引导只在完全没数据时整页出现（数据页顶部）；
    // 已有数据后只在收益区下方留一条紧凑的缺失步骤，不再把整块引导混进今日实时下面。
    if (mode === 'full') { if (done > 0 || onboardDismissed) return ''; }
    else if (mode === 'compact') {
      if (done === 0 || done >= 3) return '';
      const missing = !s1 ? [1, L3('还差一步：同步收益页', 'One more step: sync Rewards', 'あと一歩：収益を同期'), L3('自动识别是否已开通并估算下次发放', 'Detects enrollment and estimates your next payout', '登録状況を判定し次回支払いを推定'), 'https://x.com/i/jf/creators/original_content_rewards']
        : !s2 ? [2, L3('第 2 步：同步曝光趋势', 'Step 2: sync views & trends', 'ステップ2：表示推移を同期'), L3('打开 X 数据分析页读取每日曝光走势', 'Open X Analytics to read daily views', 'X 分析を開いて日次表示を読む'), 'https://x.com/i/account_analytics']
        : [3, t('同步近期爆款'), L3('打开数据分析 › 内容一次，查看你的爆款榜', 'Open Analytics › Content once to see your top posts', '分析 › コンテンツを一度開いてトップ投稿を見る'), 'https://x.com/i/account_analytics/content'];
      const icons = ['earnings', 'traffic', 'hot'];
      return '<a class="xwb-ob-step compact" data-onboard-target="' + (missing[0] === 1 ? 'step1' : missing[0] === 2 ? 'step2' : 'stepContent') + '" href="' + esc(C.safeHttpsUrl(missing[3]) || '#') + '">' + // 商店版 view.js:5658-5696 紧凑步同页跳转（无 target）
        '<span class="xwb-ob-num">' + ic(icons[missing[0] - 1]) + '</span><span class="xwb-ob-info"><b>' + esc(missing[1]) + '</b><small>' + esc(missing[2]) + '</small></span>' +
        '<span class="xwb-ob-cta">' + t('去打开 →') + '</span></a>';
    } else if (done > 0) return '';
    const stepIcons = ['earnings', 'traffic', 'hot'];
    const step = (n, ok, title, desc, href) =>
      '<a class="xwb-ob-step' + (ok ? ' done' : '') + '" data-onboard-target="' + (n === 1 ? 'step1' : n === 2 ? 'step2' : 'stepContent') + '" href="' + esc(C.safeHttpsUrl(href) || '#') + '">' + // 商店版 view.js:3622-3652 三步同页跳转
      '<span class="xwb-ob-num">' + (ok ? ic('active') : ic(stepIcons[n - 1])) + '</span><span class="xwb-ob-info"><b>' + esc(title) + '</b><small>' + esc(desc) + '</small></span>' +
      '<span class="xwb-ob-cta">' + (ok ? t('✓ 已同步') : t('去打开 →')) + '</span></a>';
    return '<div class="xwb-ob-backdrop ob-backdrop"><div class="xwb-ob-modal ob-modal" role="dialog" aria-modal="true" aria-label="' + esc(L3('X助手新手引导', 'X-Helper setup guide' /* 商店版 view.js:3660 */, 'X助手セットアップガイド')) + '">' +
      '<div class="xwb-ob">' +
      '<div class="xwb-ob-banner"><span>' + ic('sparkle') + ' ' + t('分享给朋友，一起用数据看板') + '</span>' +
      '<span class="xwb-ob-qr">' + ((G.XAM.QrCore && G.XAM.QrCore.toSvg('https://xhelper.yoxp.com/', 44)) || '') + '</span>' +
      '<button type="button" data-act="sprite-analyze">' + t('帮我分析') + '</button></div>' +
      '<div class="xwb-ob-top"><div><b>' + t('3 步开启自动数据看板') + '</b>' +
      '<small>' + (() => { const iv = [3, 5, 10, 15, 30].includes(Number(settings.earnSyncIntervalMin)) ? Number(settings.earnSyncIntervalMin) : 3; return L3('适用于已开通 X 蓝V（Premium）的账号，首次各点开一次，之后每 3 分钟自动同步'.replace('每 3 分钟', '每 ' + iv + ' 分钟'), 'For X Premium (Blue) accounts. Open each once to sync every 3 min'.replace('every 3 min', 'every ' + iv + ' min') /* 商店版 view.js:3613 */, 'X Premium 向け：初回に各ページを開くと、以降3分ごとに自動同期'.replace('以降3分', '以降' + iv + '分')); })() + '</small></div>' + // 商店版 view.js:3613 间隔读设置
      '<span class="xwb-ob-prog">' + done + '/3</span>' +
      '<button type="button" class="xwb-ob-close" data-act="dismiss-onboard" title="' + esc(L3('稍后再说', 'Later', '後で')) + '" aria-label="' + esc(t('关闭')) + '">✕</button></div>' +
      step(1, s1, t('同步收益与状态'), L3('打开原创内容奖励页，先确认开通状态与收益/门槛', 'Open Creator Rewards to check status, payouts & eligibility', 'クリエイター収益を開いて状況・支払い・基準を確認'), 'https://x.com/i/jf/creators/original_content_rewards') +
      step(2, s2, t('同步曝光趋势'), L3('打开 X 数据分析页读取每日曝光与蓝V占比', 'Open X Analytics to read daily views & verified share', 'X 分析を開いて日次表示と認証比率を読む'), 'https://x.com/i/account_analytics') +
      step(3, s3, t('同步近期爆款'), L3('打开数据分析 › 内容页读取近期爆款榜', 'Open Analytics › Content to load top posts', '分析 › コンテンツを開いてトップ投稿を読む'), 'https://x.com/i/account_analytics/content') +
      '<div class="xwb-ob-final"><span class="xwb-ob-num ok">' + ic('active') + '</span><span class="xwb-ob-info"><b>' + t('完成！常驻 X 右侧栏') + '</b>' +
      '<small>' + L3('回到主页自动刷新收益、热点、对标与蓝 V 小精灵 AI 写稿', 'Earnings, hot radar, watchlist & AI drafts on Home', 'ホームで収益・ホット・ウォッチリスト・AI下書き') + '</small></span></div>' +
      (done === 0 ? '<div class="xwb-ob-note">' + esc(t('当前账号若未开通 X 蓝V，X 官方会限制数据分析与创作者收益；开通或切换到已开通账号后会自动展示完整看板。')) +
      ' <a href="https://x.com/i/premium_sign_up?referring_page=analytics">' + esc(t('去开通 X 蓝V')) + '</a></div>' : '') +
      '<div class="xwb-ob-persona"><span>' + esc(t('写作偏好')) + '</span>' +
      [['口语短句', '口语短句，少用破折号'], ['干货清单', '干货清单，结论先行'], ['犀利观点', '观点犀利，结尾加开放提问'], ['实操对比', '多讲实操细节，真实对比变化']].map(([lb, val]) =>
        '<button type="button" class="xwb-chip" data-act="persona-preset" data-v="' + esc(val) + '">' + esc(t(lb)) + '</button>').join('') + '</div>' +
      '<div class="xwb-ob-foot"><button type="button" data-act="dismiss-onboard">' + esc(L3('稍后再说', 'Later', '後で')) + '</button><span>' + (done >= 3 ? L3('已同步', 'Synced', '同期済み') : t('尚未同步')) + '</span>' +
      '<a href="https://x.com/lostindream" target="_blank" rel="noopener">' + t('关注作者') + '</a>' +
      '<span>' + t('好评') + ' ★★★★★</span></div></div></div></div>';
  }

  /* 蓝V洞察自动卡（原版 view.js:1716-1732 renderExposureInsights + 1838 上屏位：
   * 本期曝光卡内波形正下方、今日实时之上；无信号整段不渲染）。
   * AI 触发照原版 main.js:2876-2888 scheduleExposureCheck：已开通收益才调度、
   * 页面可见、延时 2200ms；原版限 x-grok provider，咱们 BYOK 全免费不限 provider（偏离保留）。 */
  function scheduleExposureAdvice(e, cyc) {
    if (adviceBusy || adviceTimer || (typeof document !== 'undefined' && document.hidden)) return;
    if (!(e && (e.enrolled || e.status === 'enrolled' || (e.payouts && e.payouts.length)))) return;
    const posts = (contentSync && contentSync.posts) || [];
    if (posts.length < 2) return;
    // 原版 main.js:2905 sample(m.sincePayout, acct.posts, overviewTime, lang)：
    // from 是本期窗口起点 since.from，不是下一期预估窗口 cyc.from。
    const from = (cyc && cyc.since && cyc.since.from) || (cyc && cyc.from) || '';
    const sample = C.exposureAdviceSample(posts, (e && e.dailyRows) || [],
      { now: Date.now(), from, lang: lang() });
    if (!sample) return; // 无可比配对不烧 AI（原版 sample 返回 null、due=false）
    if (!C.exposureAdviceDue(adviceEntry, sample.signature, Date.now(), { from: sample.from, lang: sample.lang })) return;
    adviceTimer = setTimeout(() => {
      adviceTimer = 0; adviceBusy = true;
      const started = aiCast(C.exposureAdvicePrompt(sample, sample.lang), (ok, out) => {
        adviceBusy = false;
        const entry = ok && out ? C.parseExposureAdvice(out, sample, Date.now()) : null;
        if (entry) {
          // 原版 parse 返回 entry（含合法空 cards）才落缓存；at 别名兼容旧缓存形状。
          adviceEntry = Object.assign({}, entry, { at: entry.updatedAt, failedAt: 0 });
          try { chrome.storage.local.set({ [ADVICE_KEY]: adviceEntry }); } catch (err) {}
          if (entry.cards.length) render();
        } else {
          // 失败/全剔除不覆盖旧卡，设 30 分钟冷却（原版 main.js exposureRetryAt）。
          adviceEntry = Object.assign({}, adviceEntry || { revision: 2, cards: [], from: sample.from, lang: sample.lang },
            { failedAt: Date.now() });
          try { chrome.storage.local.set({ [ADVICE_KEY]: adviceEntry }); } catch (err) {}
        }
      });
      if (!started) adviceBusy = false;
    }, 2200); // 原版 main.js:2888 scheduleExposureCheck 延时
  }
  function renderExposureInsights(e, cyc) {
    scheduleExposureAdvice(e, cyc);
    const from = (cyc && cyc.since && cyc.since.from) || (cyc && cyc.from) || '';
    // 渲染复核照原版 view.js:386 readings + 1642-1658 exposureReading 配对排版：
    // 双引文并排链接原文、两边指标值本地重算、方向反了丢卡后走本地信号。
    const readings = C.exposureAdviceReadings(adviceEntry, (contentSync && contentSync.posts) || [],
      (e && e.dailyRows) || [], { now: Date.now(), from, lang: lang() });
    if (readings && readings.length) {
      const handle = String((contentSync && contentSync.handle) || (earnMeta && earnMeta.handle) || panelHandle() || '').replace(/^@/, '');
      const metricLabel = (metric) => ({
        follows: L3('转粉率', 'Follow rate', 'フォロー率'),
        bookmarks: L3('收藏率', 'Save rate', 'ブックマーク率'),
        engagements: L3('互动率', 'Engagement rate', 'エンゲージメント率'),
        share: L3('账号蓝V占比', 'Verified share', '認証表示割合'),
        verified: L3('账号蓝V曝光', 'Verified views', '認証表示数'),
      })[metric] || metric;
      const fmtDay = (d) => d ? String(d).slice(5).replace('-', '.') : '—'; // 原版 view.js:80-83
      const link = (post, quote) => {
        const url = handle && /^[A-Za-z0-9_]{1,15}$/.test(handle) && /^\d+$/.test(String(post.id || ''))
          ? 'https://x.com/' + encodeURIComponent(handle) + '/status/' + encodeURIComponent(post.id)
          : (/^\d+$/.test(String(post.id || '')) ? 'https://x.com/i/status/' + post.id : '');
        if (!url) return esc(quote);
        // 商店版 view.js:1643-1650 link：悬浮预览累计曝光、aria-label=全文标题
        const title = folCleanText(post.kind === 'article' ? post.title || post.text : post.text || post.title, 80) || folKindLabel(post.kind);
        const imp = Number(post.impressions != null ? post.impressions : post.views);
        const preview = '<span class="xwb-tip-src" hidden><div class="xwb-tip-tt">' + esc(title) + TIP_POST_BADGE_HTML + '</div>' +
          '<div class="xwb-tip-tr"><span>' + esc(t('累计曝光')) + '</span><b class="hl">' + esc(exactCount(imp)) + '</b></div></span>';
        return '<a href="' + esc(url) + '" target="_blank" rel="noopener" draggable="false" data-xwb-tip="vi-post" aria-label="' + esc(title) + '">' + esc(quote) + preview + '</a>';
      };
      // why 里「转粉…倍」按未舍入计数重算（原版 view.js:1623-1633 exposureExplanation）。
      const explanation = (r) => {
        if (r.metric !== 'follows' || lang() !== 'zh') return r.why;
        const summary = String(r.why || '').match(/^([^，。]+)[，。](.{7,})$/u);
        if (!summary || !/转粉/.test(summary[1]) || !/倍/.test(summary[1])) return r.why;
        const imp = (p) => Number(p.impressions != null ? p.impressions : p.views);
        const ratio = (r.post.follows / imp(r.post)) / (r.peer.follows / imp(r.peer));
        if (!Number.isFinite(ratio) || ratio < 1.1) return summary[2];
        const engagement = (p) => (p.engagements * 100 / imp(p)).toFixed(2) + '%';
        const context = /互动/.test(summary[1]) && [r.post, r.peer].every((p) => Number.isFinite(p.engagements))
          ? '互动率分别为 ' + engagement(r.post) + ' 和 ' + engagement(r.peer) + '，' : '';
        return context + '前者的转粉率约为后者的 ' + ratio.toFixed(1) + ' 倍。' + summary[2];
      };
      const item = (r, value, date, side, post) => {
        const when = r.day === r.otherDay ? side : fmtDay(date);
        if (r.metric === 'share') return when + ' <b>' + value.toFixed(1) + '%</b>';
        if (r.metric === 'verified') return when + ' <b>' + esc(C.count(value, lang())) + '</b>';
        // 商店版 view.js:1610-1621 exposureRate：率值悬浮带计数÷曝光公式/来源/aria
        const countLabel = { follows: t('新增关注'), bookmarks: t('收藏次数'), engagements: t('互动次数') }[r.metric] || '';
        const imp = Number(post.impressions != null ? post.impressions : post.views);
        const cnt = Number(post[r.metric]);
        const rate = value.toFixed(2);
        const detail = '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
          spirit: 'views', title: metricLabel(r.metric), value: rate + '%',
          formula: exactCount(cnt) + ' ÷ ' + exactCount(imp) + ' × 100%',
          steps: [[countLabel, exactCount(cnt)], [t('累计曝光'), exactCount(imp)]],
          source: t('X 数据分析 · 内容'),
        }) + '</span>';
        return when + ' <b data-xwb-tip="vi-rate" tabindex="0" role="group" aria-label="' + esc(metricLabel(r.metric) + ' ' + rate + '%') +
          '" aria-description="' + esc(countLabel + ' ' + exactCount(cnt) + ' ÷ ' + t('累计曝光') + ' ' + exactCount(imp)) + '">' + rate + '%' + detail + '</b>';
      };
      return '<section class="xwb-vi" aria-label="' + esc(t('蓝V洞察')) + '"' +
        (readings.length > 1 ? ' tabindex="0"' : '') + ' data-period="' + esc(handle + ':' + from) + '">' +
        readings.map((r) =>
          // 商店版 view.js:1716-1732：Grok 徽章悬浮更新于、标题 en 为 Insights
          '<article class="xwb-vi-card" data-type="grok"><div class="xwb-vi-head">' + ic('sparkle') +
          '<strong>' + L3('蓝V洞察', 'Insights', '認証インサイト') + '</strong><span>' + esc(metricLabel(r.metric)) + '</span>' +
          '<i class="xwb-vi-ai-tag" data-xwb-tip="vi-grok" tabindex="0">Grok<span class="xwb-tip-src" hidden>' +
          '<div class="xwb-tip-tt">' + esc(t('蓝V洞察')) + '</div><div class="xwb-tip-tr"><span>' + esc(t('更新于')) + '</span><b>' +
          esc(C.ago((adviceEntry && (adviceEntry.updatedAt || adviceEntry.at)) || 0, Date.now(), lang())) + '</b></div></span></i></div>' +
          '<div class="xwb-vi-body"><div class="xwb-vi-pair"><span>' + item(r, r.first, r.day, L3('原帖', 'Source', '元の投稿'), r.post) /* 商店版 view.js:1652 */ + '</span>' +
          link(r.post, r.quote) + '<span>' + item(r, r.second, r.otherDay, t('对照'), r.peer) + '</span>' +
          link(r.peer, r.peerQuote) + '</div>' + esc(explanation(r)) +
          ' <span class="xwb-vi-action"><b>' + t('下篇试试') + '</b> ' + esc(r.action) + '</span></div></article>').join('') + '</section>';
    }
    const tzOff = tzOffsetMin(Date.now());
    const todayKey = EX.keyOf(Date.now(), tzOff);
    const findings = C.exposureFindings({
      dailyRows: (e && e.dailyRows) || [],
      posts: (contentSync && contentSync.posts) || [],
      fromKey: from, // 本期窗口 since.from（此前误用预估窗口 cyc.from）
      todayStartMs: Date.parse(todayKey + 'T00:00:00Z') - tzOff * 60000
    });
    if (!findings.length) return '';
    const dayLabel = (k) => String(k || '').slice(5).replace('-', '.');
    // 商店版 view.js:1636-1641 link：本地卡引文同样是链接（悬浮累计曝光、aria 全文、截断 zh14/en22）
    const localHandle = String((contentSync && contentSync.handle) || (earnMeta && earnMeta.handle) || panelHandle() || '').replace(/^@/, '');
    const quoteLink = (f) => {
      const title = folCleanText(f.kind === 'article' ? f.title || f.text : f.text || f.title, 80) || folKindLabel(f.kind);
      const shown = folCleanText(title, lang() === 'en' ? 22 : 14);
      const url = localHandle && /^[A-Za-z0-9_]{1,15}$/.test(localHandle) && /^\d+$/.test(String(f.id || ''))
        ? 'https://x.com/' + encodeURIComponent(localHandle) + '/status/' + encodeURIComponent(f.id)
        : (/^\d+$/.test(String(f.id || '')) ? 'https://x.com/i/status/' + f.id : C.safeHttpsUrl(f.url));
      if (!url) return '「' + esc(shown) + '」';
      const preview = '<span class="xwb-tip-src" hidden><div class="xwb-tip-tt">' + esc(title) + TIP_POST_BADGE_HTML + '</div>' +
        '<div class="xwb-tip-tr"><span>' + esc(t('累计曝光')) + '</span><b class="hl">' + esc(exactCount(f.views)) + '</b></div></span>';
      return '「<a href="' + esc(url) + '" target="_blank" rel="noopener" draggable="false" data-xwb-tip="vi-post" aria-label="' + esc(title) + '">' + esc(shown) + preview + '</a>」';
    };
    // 商店版 view.js:1606-1621 exposureRate：率值悬浮公式/来源/note
    const rateHtml = (f, metricName) => {
      const countLabel = { follows: t('新增关注'), bookmarks: t('收藏次数'), engagements: t('互动次数') }[f.metric] || '';
      const kindName = L3(f.kind === 'article' ? '文章' : '短帖', f.kind === 'article' ? 'articles' : 'posts', f.kind === 'article' ? '記事' : '投稿'); // 商店版 view.js:108/1690 复数
      const note = L3('仅比较本期累计曝光达到 1,000 次的' + kindName + '。', 'Only ' + kindName + ' published this period with at least 1,000 views are compared.', '今期累計1,000表示以上の' + kindName + 'のみ比較。');
      const detail = '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
        spirit: 'views', title: metricName, value: f.ratePct + '%',
        formula: exactCount(f.count) + ' ÷ ' + exactCount(f.views) + ' × 100%',
        steps: [[countLabel, exactCount(f.count)], [t('累计曝光'), exactCount(f.views)]],
        source: t('X 数据分析 · 内容'), note,
      }) + '</span>';
      return '<b data-xwb-tip="vi-rate" tabindex="0" role="group" aria-label="' + esc(metricName + ' ' + f.ratePct + '%') +
        '" aria-description="' + esc(countLabel + ' ' + exactCount(f.count) + ' ÷ ' + t('累计曝光') + ' ' + exactCount(f.views)) + '">' + f.ratePct + '%' + detail + '</b>';
    };
    const cards = findings.map((f) => {
      let label = ''; let evidence = ''; let action = '';
      if (f.type === 'conversion') {
        label = t(f.metric === 'follows' ? '值得续写' : f.metric === 'bookmarks' ? '做成清单' : '延续讨论');
        // 商店版 view.js:1682-1700 conversion：转粉率/收藏率/互动率、高于同类第一名/其余同类
        const metricName = f.metric === 'follows' ? L3('转粉率', 'Follow rate', 'フォロー率') /* 商店版 view.js:1598，词典未收录 */ : t(f.metric === 'bookmarks' ? '收藏率' : '互动率');
        const kindName = t(f.kind === 'article' ? '文章' : '短帖');
        const benchmark = f.rank > 1 ? t('同类曝光第一名') : L3('其余' + kindName, 'other ' + (f.kind === 'article' ? 'articles' : 'posts'), 'その他' + kindName);
        const benchmarkEn = f.rank > 1 ? 'the most viewed ' + (f.kind === 'article' ? 'article' : 'post') : 'other ' + (f.kind === 'article' ? 'articles' : 'posts'); // 商店版 view.js:1688
        const metricEn = f.metric === 'follows' ? 'Follow rate' : f.metric === 'bookmarks' ? 'Save rate' : 'Engagement rate'; // 商店版 view.js:1598-1600
        evidence = L3(quoteLink(f) + '的' + metricName + '是 ' + rateHtml(f, metricName) + '，高于' + benchmark + '的 ' + f.basePct + '%。',
          metricEn + ' for ' + quoteLink(f) + ' was ' + rateHtml(f, metricName) + ' vs. ' + f.basePct + '% for ' + benchmarkEn + '.',
          quoteLink(f) + 'の' + metricName + 'は ' + rateHtml(f, metricName) + '、' + benchmark + 'の ' + f.basePct + '%。'); // 商店版 view.js:1693-1695
        action = t(f.metric === 'follows' ? '下篇换个案例，分步讲清怎么做。' : f.metric === 'bookmarks' ? '把要点整理成一张可勾选的清单。' : '列出两种做法，问读者会选哪种。');
      } else if (f.type === 'format') {
        const articleBetter = f.articleRate > f.postRate;
        label = t(articleBetter ? '短帖写成长文' : '长文拆成短帖');
        evidence = L3('看本期曝光过千的内容，文章每万次曝光涨粉 <b>' + f.articleRate + '</b> 人，短帖涨粉 <b>' + f.postRate + '</b> 人。',
          'Per 10K views, articles earned <b>' + f.articleRate + '</b> follows and posts <b>' + f.postRate + '</b> (1K+ views each).',
          '今期1,000表示超の内容では、記事は1万表示あたり <b>' + f.articleRate + '</b> 人、投稿は <b>' + f.postRate + '</b> 人フォロー増。');
        action = articleBetter
          ? L3('试把' + quoteLink(f) + '展开写成文章，补上过程和结果。', 'Expand ' + quoteLink(f) + ' into an article showing the steps and results.', quoteLink(f) + 'を記事に展開し、過程と結果を補いましょう。')
          : L3('试把' + quoteLink(f) + '拆成短帖，每条讲清一个做法。', 'Turn ' + quoteLink(f) + ' into short posts with one practical tip each.', quoteLink(f) + 'を短文に分け、1投稿1つのやり方を。'); // 商店版 view.js:1709-1710
      } else {
        const more = f.dViews > 0;
        label = t(more ? '聚焦目标读者' : '扩大触达');
        // 商店版 view.js:1663-1675 reach：总曝光涨/降得更快中间句不可省
        const diffHtml = '<b>' + C.count(Math.abs(f.dViews), lang()) + '</b>';
        const ratePctHtml = '<b>' + f.sharePct + '%</b>';
        evidence = more
          ? L3(dayLabel(f.key) + ' 蓝V曝光比 ' + dayLabel(f.priorKey) + ' 多 ' + diffHtml + ' 次。总曝光涨得更快，占比降到 ' + ratePctHtml + '。',
              dayLabel(f.key) + ' had ' + diffHtml + ' more verified views than ' + dayLabel(f.priorKey) + '. Total views grew faster, so verified share fell to ' + ratePctHtml + '.',
              dayLabel(f.key) + ' の認証表示は ' + dayLabel(f.priorKey) + ' より ' + diffHtml + ' 回多く、総表示が速く増えたため割合は ' + ratePctHtml + ' に低下。')
          : L3(dayLabel(f.key) + ' 蓝V曝光比 ' + dayLabel(f.priorKey) + ' 少 ' + diffHtml + ' 次。总曝光降得更快，占比反而升到 ' + ratePctHtml + '。',
              dayLabel(f.key) + ' had ' + diffHtml + ' fewer verified views than ' + dayLabel(f.priorKey) + '. Share rose to ' + ratePctHtml + ' as total views fell faster.',
              dayLabel(f.key) + ' の認証表示は ' + dayLabel(f.priorKey) + ' より ' + diffHtml + ' 回少なく、総表示が速く減ったため割合は ' + ratePctHtml + ' に上昇。'); // 商店版 view.js:1667-1670
        action = t(more ? '标题点明适合谁，再看蓝V占比。' : '用读者提问开篇，再看蓝V曝光量。');
      }
      // 本地信号卡动作无「下篇试试」前缀（原版 view.js exposureReading 仅 grok 卡带 strong 前缀）
      return '<article class="xwb-vi-card"><div class="xwb-vi-head">' + ic('sparkle') + '<strong>' + t('蓝V洞察') + '</strong><span>' + esc(label) + '</span></div>' +
        '<div class="xwb-vi-body">' + evidence + ' <span class="xwb-vi-action">' + (f.type === 'format' ? action : esc(action)) + '</span></div></article>';
    }).join('');
    const handle = String((contentSync && contentSync.handle) || (earnMeta && earnMeta.handle) || panelHandle() || '').replace(/^@/, '');
    return '<section class="xwb-vi" aria-label="' + esc(t('蓝V洞察')) + '" data-period="' + esc(handle + ':' + from) + '"' + (findings.length > 1 ? ' tabindex="0"' : '') + '>' + cards + '</section>';
  }

  // 收益资格双进度条（认证粉丝 / 近90天认证曝光）：未知显示待同步，不画假 0；
  // 状态标签全套（eligible/pending/paused 对齐 XGuru），达标后不隐藏资格卡，
  // 只有已开通（enrolled）才不再占位。进度优先读收益页 current/target。
  function pageProgressOf(e) {
    const SC = G.XAM && G.XAM.EarningsSyncCore;
    if (SC && typeof SC.classifyProgress === 'function') return SC.classifyProgress(e && e.progress);
    return {};
  }
  function statusTagHtml(e) {
    const st = e && e.status;
    if (st === 'eligible') return '<div class="xwb-elig-tag ok">' + t('已达标，可以申请') + '</div>';
    if (st === 'pending') return '<div class="xwb-elig-tag">' + t('审核中') + '</div>';
    if (st === 'paused') return '<div class="xwb-elig-tag bad">' + t('收益已暂停，详见收益页') + '</div>';
    return '';
  }
  // 达标 ETA 照原版 buildModel view.js:317-319 + renderProgress:778-781：
  // etaDays(daily, target, 收益页当前值)；core etaDaysRolling 同口径（earnings-core）。
  function eligibilityEta(e, target, pageCurrent) {
    const EC = G.XAM && G.XAM.EarningsCore;
    if (!EC || typeof EC.etaDaysRolling !== 'function' || !e) return null;
    const daily = {};
    (e.dailyRows || []).forEach((r) => { if (r && r.key) daily[r.key] = { impV: C.num(r.verified) }; });
    if (!Object.keys(daily).length && pageCurrent == null) return null;
    try { return EC.etaDaysRolling(daily, target, 'impV', pageCurrent != null ? pageCurrent : undefined); }
    catch (err) { return null; }
  }
  function renderEligibilityBars(e, verifiedOk) {
    if (e && (e.enrolled || e.status === 'enrolled')) return '';
    const vf = (account && C.num(account.verifiedFollowers)) || C.num(e.verifiedFollowers);
    const cutoff = Date.now() - 90 * 86400000;
    const rows90 = (e.dailyRows || []).filter((r) => Date.parse(String(r.key)) >= cutoff);
    const sumV = rows90.reduce((s, r) => s + C.num(r.verified), 0);
    const imp90 = verifiedOk ? (C.num(e.verified90) > 0 ? C.num(e.verified90) : (rows90.length ? sumV : null)) : null;
    const pp = pageProgressOf(e);
    const res = C.eligibilityBars({ verifiedFollowers: vf > 0 ? vf : null, verifiedImpressions90d: imp90, pageProgress: pp });
    // 两条都达标且无状态标签时才隐藏；eligible/pending/paused 保留卡片+标签
    if (res.allMet && !statusTagHtml(e)) return '';
    const labels = { followers: t('认证粉丝'), impressions: L3('认证曝光 · 90 天', 'Verified views · 90d', '認証表示 · 90日') }; // 商店版 view.js:785 行标签
    // 悬浮明细/ETA/官方门槛提示照原版 progressDetail+renderProgress view.js:757-797
    const impBar = res.bars.find((b) => b.id === 'impressions') || {};
    const eta = eligibilityEta(e, impBar.threshold, pp.impressions ? impBar.current : null);
    const etaHtml = eta && eta.days === 0 ? '<div class="xwb-elig-eta ok">' + t('已达标') + '</div>'
      : eta ? '<div class="xwb-elig-eta">' + L3('预计 <b>' + eta.days + '</b> 天达标' + (eta.rough ? '（粗估）' : ''),
          'About <b>' + eta.days + '</b> days to goal' + (eta.rough ? ' (rough)' : ''),
          '約 <b>' + eta.days + '</b> 日で達成' + (eta.rough ? '（概算）' : '')) + '</div>'
      : rows90.length ? '<div class="xwb-elig-eta">' + L3('按当前速度 180 天内难以达标', 'Unlikely within 180 days at this pace', '現在のペースでは180日以内の達成は困難') + '</div>' : '';
    const hintHtml = !pp.impressions && impBar.threshold
      ? '<div class="xwb-elig-hint">' + L3('门槛 ' + C.count(impBar.threshold, lang()) + ' 为官方标准' + (rows90.length && rows90.length < 90 ? '；已有 ' + rows90.length + ' 天数据' : ''),
          'Official goal ' + C.count(impBar.threshold, lang()) + (rows90.length && rows90.length < 90 ? '; ' + rows90.length + ' days of data' : ''),
          '基準 ' + C.count(impBar.threshold, lang()) + ' は公式基準' + (rows90.length && rows90.length < 90 ? '；' + rows90.length + ' 日分のデータ' : '')) + '</div>' : '';
    const barTip = (b) => {
      const reported = b.id === 'impressions' ? !!pp.impressions : !!pp.followers;
      const dataTo = rows90.length ? String(rows90[rows90.length - 1].key) : '';
      const scope = b.id === 'impressions' && !reported && dataTo
        ? expoRange(addDaysStr(dataTo, -89), dataTo) + ' · ' + L3('已同步 ' + rows90.length + ' 天', rows90.length + ' days synced', rows90.length + ' 日同期済み') : '';
      return '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
        spirit: b.id === 'impressions' ? 'views' : null,
        title: b.id === 'impressions' ? L3('认证曝光 · 90 天', 'Verified views · 90d', '認証表示 · 90日') : labels[b.id],
        value: b.known ? C.count(b.current, lang()) : '—',
        summary: b.known ? '' : L3('等待同步', 'Waiting for data', '同期待ち'),
        formula: b.known ? L3('达标进度 = 当前值 ÷ 门槛，最高 100%', 'Progress = current ÷ goal, capped at 100%', '進捗 = 現在値 ÷ 基準、上限100%') : '',
        steps: [[L3('当前值', 'Current', '現在値'), b.known ? exactCount(b.current) : '—', scope],
          [L3('门槛', 'Goal', '基準'), exactCount(b.threshold), reported ? '' : L3('按默认门槛计算', 'Default goal', 'デフォルト基準')]],
        source: reported ? L3('X 收益页 · 开通进度', 'X Rewards · Eligibility', 'X 収益 · 達成進捗')
          : L3('X 数据分析 · 概览', 'X Analytics · Overview', 'X 分析 · 概要'),
        note: b.id === 'impressions' && !reported && dataTo
          ? L3('按每日认证曝光相加，实际进度以收益页为准。', 'Sum of daily verified views. Check X Rewards for eligibility.', '日次認証表示の合計。実際の進捗は収益ページが正です。') : '',
      }) + '</span>';
    };
    // 商店版 view.js:774-797 renderProgress 顺序：认证曝光→ETA/门槛提示→认证粉丝→近7天；
    // 值行达标只挂 ✓（此前粉丝在前、值行带还差/已达标文字）。
    const orderedBars = ['impressions', 'followers'].map((id) => res.bars.find((b) => b.id === id)).filter(Boolean);
    return '<div class="xwb-elig"><div class="xwb-elig-h"><b>' + t('收益资格进度') + '</b></div>' + statusTagHtml(e) +
      orderedBars.map((b) => '<div class="xwb-elig-row" data-xwb-tip="elig" tabindex="0">' + barTip(b) + '<span class="xwb-elig-lb">' + labels[b.id] + '</span>' +
        '<span class="xwb-elig-track" role="progressbar" aria-label="' + esc(labels[b.id]) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(b.progress * 100) + '"><i style="width:' + Math.round(b.progress * 100) + '%"></i></span>' +
        '<span class="xwb-elig-val">' + (b.known
          ? C.count(b.current, lang()) + ' / ' + C.count(b.threshold, lang()) + (b.met ? ' <span class="ok">✓</span>' : '')
          : t('待同步')) + '</span></div>' +
        (b.id === 'impressions' ? etaHtml + hintHtml : '')).join('') + '</div>';
  }
  // Premium 锁定卡（对齐 XGuru renderPremiumLocked）：去开通/重新检测/切换账号提示，
  // 有收益页进度时卡内展示进度，否则给门槛链接。
  function isAnalyticsLocked(e) {
    return !!(e && (e.analyticsLocked || e.needsPremium === true) && !e.enrolled && !e.hasData);
  }
  function renderPremiumLocked(e, verifiedOk) {
    const pp = pageProgressOf(e);
    const hasPageProgress = !!(pp.impressions || pp.followers);
    const handle = (account && account.handle) || '';
    return '<div class="xwb-elig xwb-prem-card">' +
      '<div class="xwb-elig-tag">' + t('需开通 X 蓝V（Premium）') + '</div>' +
      '<div class="xwb-elig-h"><b>' + t('当前账号暂未开通蓝V权限') + '</b></div>' +
      '<p class="xwb-prem-desc">' + (handle ? '@' + esc(handle) + ' ' : '') +
        esc(t('尚未订阅 X 蓝V，X 官方限制免费账号访问数据分析与创作者收益。')) + '</p>' +
      (hasPageProgress ? renderEligibilityBars(e, verifiedOk)
        : '<p><a href="https://x.com/i/jf/creators/original_content_rewards">' + t('查看创作者收益门槛 →') + '</a></p>') + // 商店版 view.js:3678-3686 prem 链接同页
      '<div class="xwb-prem-acts">' +
      '<a class="xwb-prem-btn pri" href="https://x.com/i/premium_sign_up?referring_page=analytics">' + t('去开通 X 蓝V') + '</a>' +
      '<a class="xwb-prem-btn" href="https://x.com/i/account_analytics">' + t('已开通，重新检测') + '</a></div>' +
      '<p class="xwb-prem-note">' + esc(t('如果你还有其他已开通蓝V的 X 账号，切换登录后会自动展示完整看板。')) + '</p></div>';
  }
  // 首次同步骨架：本地数据未读完前占位，避免闪 $0 / 空曲线
  function renderDataSkeleton() {
    return '<div class="xwb-skel" role="status" aria-label="' + esc(L3('正在同步数据', 'Syncing data', 'データ同期中')) + '">' + // 商店版 view.js:2923 renderSkeleton aria
      '<div class="xwb-skel-line w40"></div><div class="xwb-skel-bars">' +
      '<i></i><i></i><i></i><i></i></div><div class="xwb-skel-line w80"></div>' +
      '<div class="xwb-skel-line w60"></div></div>'; // 商店版 view.js:2922-2941 renderSkeleton 无可见文案，仅 aria-label
  }
  /* 涨粉趋势卡（对齐 XGuru 0.1.24 view.js renderFollowerCard/renderFollowerPointTip/
   * renderFollowerTopPosts + sinceWaveSeries/niceMax/cubicSmoothPath，样式 .fol-* 照搬
   * styles.js:872-955）。全免费偏离：1/90/365 档原版 Pro 锁定，咱们直接开放、
   * 不带锁不带 Pro 徽章。ja 文案原版没有，咱们补译。 */
  let followerBackfillingUi = false;
  const TIP_POST_BADGE_HTML = '<span class="tip-post-badge" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9 9 3M4.5 3H9v4.5"/></svg></span>'; // 原版 view.js:127
  function folSigned(n) {
    if (n == null || !Number.isFinite(n)) return '—';
    const r = Math.round(n);
    if (r === 0) return '0';
    return (r > 0 ? '+' : '-') + C.count(Math.abs(r), lang());
  }
  function folDay(d) { return d ? String(d).slice(5).replace('-', '.') : '—'; }
  function folMonthDay(d) {
    if (!d) return '—';
    const parts = String(d).split('-');
    const mi = Number(parts[1]), di = Number(parts[2]);
    const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return L3(mi + '月' + di + '日', (MONTH_SHORT[mi - 1] || parts[1]) + ' ' + di, mi + '月' + di + '日');
  }
  function folTimeHM(ms) {
    if (!ms || !Number.isFinite(ms)) return '—';
    const TZ = G.XAM && G.XAM.Timezone;
    const zone = resolveZone();
    if (TZ && typeof TZ.dayKey === 'function') {
      const off = typeof TZ.utcOffsetMinutes === 'function' ? TZ.utcOffsetMinutes(ms, zone) : tzOffsetMin(ms);
      const d = new Date(ms + off * 60000);
      const hm = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
      const dayStr = TZ.dayKey(ms, zone);
      const curStr = TZ.dayKey(Date.now(), zone);
      if (dayStr === curStr) return hm;
      if (addDaysStr(dayStr, 1) === curStr) return L3('昨天 ' + hm, 'yesterday ' + hm, '昨日 ' + hm);
      return folDay(dayStr) + ' ' + hm;
    }
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function folCleanText(raw, maxChars) {
    const normalized = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return '';
    const chars = [...normalized];
    return chars.length > maxChars ? chars.slice(0, maxChars).join('') + '…' : normalized;
  }
  function folKindLabel(k) {
    return k === 'article' ? L3('文章', 'Article', '記事') : k === 'reply' ? L3('回复', 'Reply', '返信') : L3('短帖', 'Post', '投稿');
  }
  function folKindFallback(k) {
    return k === 'article' ? L3('（文章）', '(Article)', '（記事）') : k === 'reply' ? L3('（回复）', '(Reply)', '（返信）') : L3('（无文字）', '(no text)', '（テキストなし）');
  }
  function folPostUrl(handle, id) {
    const sid = String(id || '').trim();
    if (!sid) return '';
    const h = String(handle || '').trim().replace(/^@+/, '');
    return h ? 'https://x.com/' + encodeURIComponent(h) + '/status/' + encodeURIComponent(sid)
      : 'https://x.com/i/web/status/' + encodeURIComponent(sid);
  }
  function renderFollowerTopPosts(pt) {
    const posts = Array.isArray(pt && pt.topPosts) ? pt.topPosts : [];
    if (!posts.length) return '';
    const handle = (earnMeta && earnMeta.handle) || panelHandle();
    const rows = posts.map((p) => {
      const label = folCleanText(p.kind === 'article' ? p.title || p.text : p.text || p.title, 44) || folKindFallback(p.kind);
      const rawUrl = p.url || folPostUrl(handle, p.id);
      const url = /^https:\/\/(?:www\.)?x\.com\//.test(String(rawUrl || '')) ? rawUrl : '';
      const tag = url ? 'a' : 'div';
      const attrs = url ? ' href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"' : '';
      return '<' + tag + ' class="xwb-sw-post sw-post"' + attrs + '>' +
        '<span class="xwb-sw-body sw-body"><span class="xwb-sw-chip sw-chip' + (p.kind === 'reply' ? ' k-reply' : '') + '">' + esc(folKindLabel(p.kind)) + '</span><span class="xwb-sw-txt sw-txt">' + esc(label) + '</span>' + (url ? TIP_POST_BADGE_HTML : '') + '</span>' +
        '<span class="xwb-sw-right sw-right"><span class="xwb-sw-val sw-val fol-post-val">+' + exactCount(p.follows) + '</span></span>' +
        '</' + tag + '>';
    }).join('');
    return '<div class="xwb-sw-posts sw-posts fol-posts"><div class="xwb-sw-posts-h sw-posts-h"><span>' +
      esc(L3('当日涨粉贡献帖子', 'Top follow-driving posts', '当日のフォロー貢献投稿')) + '</span><em>' +
      esc(L3('新增关注', 'Follows', '新規フォロー')) + '</em></div>' + rows + '</div>';
  }
  function renderFollowerPointTip(pt, isWeek, isIntraday) {
    const overviewSource = L3('X 数据分析 · 概览', 'X Analytics · Overview', 'X アナリティクス · 概要');
    const formula = L3('净涨粉 = 新增关注 − 取消关注', 'Net = New follows − Unfollows', '純増 = 新規フォロー − フォロー解除');
    const value = (folSigned(pt.net) + ' ' + L3('人', '', '人')).trim();
    if (isIntraday) {
      const steps = [
        [L3('新增关注', 'New follows', '新規フォロー'), '+' + exactCount(pt.fol)],
        [L3('取消关注', 'Unfollows', 'フォロー解除'), '-' + exactCount(pt.unfol)],
      ];
      if (pt.prevTs != null) steps.push([L3('较上次同步', 'Since prev sync', '前回同期比'), folSigned(pt.deltaNet), folTimeHM(pt.prevTs)]);
      if (pt.followers != null) steps.push([L3('当时总粉丝', 'Total followers', '当時の総フォロワー'), exactCount(pt.followers)]);
      if (pt.liveVerifiedDelta != null) steps.push([L3('今日蓝V变动（快照）', 'Verified today (snapshot)', '本日の認証変動（スナップショット）'), folSigned(pt.liveVerifiedDelta)]);
      return '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
        spirit: 'views',
        title: (pt.isDayStart ? L3('今日统计起点', 'Day start', '本日の集計開始') : L3('今日实时涨粉', 'Today live followers', '本日のリアルタイム増加')) + ' · ' + folTimeHM(pt.ts),
        value, formula, steps,
        source: overviewSource + L3(' · 今日实时记录', ' · Today live trace', ' · 本日のリアルタイム記録'),
        note: pt.isDayStart
          ? L3('当日 UTC 统计起点（00:00 UTC），后续节点随每次同步实时滚动记录。', 'Start of today’s UTC counter (00:00 UTC); subsequent points update live on every sync.', '当日の UTC 集計開始（00:00 UTC）。以降の点は同期ごとに更新されます。')
          : pt.isPartialDay
            ? L3('当前从今日首次同步起累计。', 'Measured since today’s first sync.', '本日の初回同期から累計しています。')
            : L3('随自动或手动同步实时滚动更新。', 'Updates live as overview syncs run.', '自動・手動同期でリアルタイム更新されます。'),
      }) + renderFollowerTopPosts(pt) + '</span>';
    }
    const title = isWeek && pt.from !== pt.to
      ? L3('涨粉明细 · ' + folDay(pt.from) + '–' + folDay(pt.to), 'Followers · ' + folMonthDay(pt.from) + '–' + folMonthDay(pt.to), 'フォロワー明細 · ' + folMonthDay(pt.from) + '–' + folMonthDay(pt.to)) // 商店版 view.js:1095-1098 周标题中文用 MM.DD
      : L3('涨粉明细 · ' + folMonthDay(pt.date) + (pt.isLive ? ' · 实时' : ''), 'Followers · ' + folMonthDay(pt.date) + (pt.isLive ? ' · Live' : ''), 'フォロワー明細 · ' + folMonthDay(pt.date) + (pt.isLive ? ' · リアルタイム' : ''));
    const steps = [
      [L3('新增关注', 'New follows', '新規フォロー'), '+' + exactCount(pt.fol)],
      [L3('取消关注', 'Unfollows', 'フォロー解除'), '-' + exactCount(pt.unfol)],
    ];
    if (pt.verifiedKnown) {
      steps.push([L3('蓝V净增', 'Verified net', '認証純増'), folSigned(pt.netV),
        L3('新增 ' + exactCount(pt.folV) + ' · 取关 ' + exactCount(pt.unfolV), '+' + exactCount(pt.folV) + ' / -' + exactCount(pt.unfolV), '新規 ' + exactCount(pt.folV) + ' · 解除 ' + exactCount(pt.unfolV))]);
    } else if (pt.liveVerifiedDelta != null) {
      steps.push([L3('今日蓝V变动（快照）', 'Verified today (snapshot)', '本日の認証変動（スナップショット）'), folSigned(pt.liveVerifiedDelta)]);
    }
    const note = pt.isLive
      ? L3('含今日最新去重数据与蓝V快照，次日最终稳定。', "Includes today's live follower and verified snapshot reading; settles next day.", '本日の最新重複排除データと認証スナップショットを含み、翌日に確定します。')
      : pt.days > 1
        ? L3('本周共统计 ' + pt.days + ' 天。', 'Covers ' + pt.days + ' days in this week.', '今週は ' + pt.days + ' 日分を集計しています。')
        : '';
    return '<span class="xwb-tip-src" hidden>' + metricDetailHtml({
      spirit: 'views', title, value, formula, steps,
      source: overviewSource + (pt.isLive ? L3(' · 实时统计', ' · Live reading', ' · リアルタイム集計') : L3(' · 日级关注统计', ' · Daily follow stats', ' · 日別フォロー集計')),
      note,
    }) + renderFollowerTopPosts(pt) + '</span>';
  }
  function folNiceMax(v) {
    if (!Number.isFinite(v) || v <= 0) return 10;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    for (const s of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (s * exp >= v) return s * exp;
    return 10 * exp;
  }
  function folCubicPath(pts) {
    let d = 'M ' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1);
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const mx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ' C ' + mx + ',' + p0.y.toFixed(1) + ' ' + mx + ',' + p1.y.toFixed(1) + ' ' + p1.x.toFixed(1) + ',' + p1.y.toFixed(1);
    }
    return d;
  }
  function folWaveSeries(points, bottom, gradient) {
    let area = '', line = '', start = 0;
    for (let i = 0; i <= points.length; i++) {
      if (points[i]) continue;
      const segment = points.slice(start, i);
      start = i + 1;
      if (!segment.length) continue;
      const first = segment[0];
      if (segment.length === 1) {
        line += '<circle class="fol-point" cx="' + first.x.toFixed(1) + '" cy="' + first.y.toFixed(1) + '" r="2"/>';
        continue;
      }
      const path = folCubicPath(segment);
      line += '<path class="fol-line" d="' + path + '" vector-effect="non-scaling-stroke"/>';
      if (gradient) {
        const close = ' L ' + segment[segment.length - 1].x.toFixed(1) + ',' + bottom + ' L ' + first.x.toFixed(1) + ',' + bottom + ' Z';
        area += '<path class="fol-area" d="' + path + close + '" fill="url(#' + gradient + ')"/>';
      }
    }
    return { area, line };
  }
  function followerAcct() {
    const m = earnMeta || {};
    const posts = ((contentSync && contentSync.posts) || []).map((p) => Object.assign({}, p, {
      impressions: Number(p.impressions != null ? p.impressions : p.views) || 0,
    }));
    return {
      followDaily: m.followDaily || {}, recentFollows: m.recentFollows || {},
      followerSnapshots: m.followerSnapshots || {}, followerTrace: m.followerTrace || [],
      followSchemaVersion: m.followSchemaVersion, followersMigratedAt: m.followersMigratedAt,
      followersBackfilledAt: m.followersBackfilledAt,
      followers: Number(m.followers) > 0 ? Number(m.followers)
        : (account && Number(account.followers) > 0 ? Number(account.followers)
          : (followersFromTrendMeta() > 0 ? followersFromTrendMeta() : null)),
      verifiedFollowers: m.verifiedFollowers != null ? m.verifiedFollowers : null,
      overviewUpdatedAt: m.overviewUpdatedAt || m.updatedAt || 0,
      posts,
    };
  }
  function renderFollowerCard() {
    const FT = G.XAM && G.XAM.FollowerTrendCore;
    if (!FT) return '';
    const range = [1, 7, 30, 90, 365].indexOf(Number(settings.followerRange)) >= 0 ? Number(settings.followerRange) : 30;
    const ft = FT.followerTrend(followerAcct(), range, Date.now(), resolveZone());
    const rangeItems = [
      { v: 1, label: L3('今天', 'Today', '今日') },
      { v: 7, label: L3('7天', '7d', '7日') },
      { v: 30, label: L3('30天', '30d', '30日') },
      { v: 90, label: L3('90天', '90d', '90日') },
      { v: 365, label: L3('1年', '1y', '1年') },
    ];
    const segs = '<span class="segs fol-segs">' + rangeItems.map((item) =>
      '<button type="button" class="seg' + (range === item.v ? ' on' : '') + '" data-act="follower-range" data-v="' + item.v + '" aria-pressed="' + (range === item.v) + '">' + esc(item.label) + '</button>').join('') + '</span>';
    const loadingTag = followerBackfillingUi
      ? '<span class="fol-loading" role="status" aria-live="polite">' + esc(L3('正在补齐近 1 年…', 'Loading 1y…', '直近1年を補完中…')) + '</span>' : ''; // 商店版 view.js:2255 loading role=status 口径
    const head = '<div class="fol-head"><span class="fol-title">' + esc(L3('涨粉趋势', 'Follower growth', 'フォロワー推移')) + '</span>' + segs + '</div>';
    if (!ft || !ft.hasData) {
      const emptyHint = range === 1
        ? L3('同步一次 X 数据分析，即可查看今日实时涨粉', 'Sync X Analytics once to see today’s live followers', 'X アナリティクスを一度同期すると本日の増加を見られます')
        : L3('同步一次 X 数据分析，即可查看涨粉曲线', 'Sync X Analytics once to see your follower curve', 'X アナリティクスを一度同期すると推移曲線を見られます');
      return '<section class="fol-card" aria-label="' + esc(L3('涨粉趋势', 'Follower growth', 'フォロワー推移')) + '">' + head + loadingTag +
        '<div class="fol-empty"><span>' + esc(emptyHint) + '</span>' +
        '<button type="button" class="xwb-chip-xs pri chip-xs" data-act="sync-now">' + esc(L3('立即同步', 'Sync now', '今すぐ同期')) + '</button></div></section>';
    }
    const parts = [
      L3('新增 ' + exactCount(ft.totalFollow), 'New ' + exactCount(ft.totalFollow), '新規 ' + exactCount(ft.totalFollow)),
      L3('取关 ' + exactCount(ft.totalUnfollow), 'Unfollows ' + exactCount(ft.totalUnfollow), '解除 ' + exactCount(ft.totalUnfollow)),
    ];
    if (ft.isIntraday) {
      if (ft.liveVerifiedDelta != null) parts.push(L3('蓝V ' + folSigned(ft.liveVerifiedDelta), 'Verified ' + folSigned(ft.liveVerifiedDelta), '認証 ' + folSigned(ft.liveVerifiedDelta)));
      else if (ft.currentFollowers != null) parts.push(L3('粉丝 ' + exactCount(ft.currentFollowers), 'Followers ' + exactCount(ft.currentFollowers), 'フォロワー ' + exactCount(ft.currentFollowers)));
    } else if (ft.verifiedKnownDays > 0) {
      parts.push(L3('蓝V ' + folSigned(ft.netV), 'Verified ' + folSigned(ft.netV), '認証 ' + folSigned(ft.netV)));
    } else if (ft.coveredDays >= 2) {
      parts.push(L3('日均 ' + folSigned(ft.avgPerDay), 'Avg ' + folSigned(ft.avgPerDay) + '/d', '日平均 ' + folSigned(ft.avgPerDay)));
    }
    const changeHtml = ft.changePct != null ? metricChangeHtml(ft.changePct)
      : (ft.isIntraday ? '<span class="fol-live-pill"><i class="dot" aria-hidden="true"></i>' + esc(L3('实时', 'Live', 'リアルタイム')) + '</span>' : '');
    const kpiLbl = ft.isIntraday ? L3('今日净增', 'today', '本日純増') : L3('净涨粉', 'net', '純増');
    const kpiInner = '<strong class="fol-net' + (ft.net < 0 ? ' is-neg' : '') + '">' + folSigned(ft.net) + '</strong><span class="fol-net-lbl">' + esc(kpiLbl) + '</span>' + changeHtml;
    if (ft.isIntraday && ft.baselineOnly) {
      const pt = ft.series[0];
      return '<section class="fol-card" aria-label="' + esc(L3('涨粉趋势', 'Follower growth', 'フォロワー推移')) + '">' + head + loadingTag +
        '<div class="fol-kpi-row"><div class="fol-kpi" data-xwb-tip="fol-point-wide" tabindex="0">' +
        renderFollowerPointTip(pt, false, true) + kpiInner + '</div>' +
        '<div class="fol-meta">' + esc(parts.join(' · ')) + '</div></div>' +
        '<div class="fol-wait"><span>' + esc(L3(
          '已记下 ' + folTimeHM(ft.asOf) + ' 基准（' + folSigned(ft.net) + '），下次同步后自动画出今日实时曲线',
          'Baseline saved at ' + folTimeHM(ft.asOf) + ' (' + folSigned(ft.net) + '); live curve appears after the next sync',
          folTimeHM(ft.asOf) + ' の基準（' + folSigned(ft.net) + '）を記録しました。次回同期後に曲線が表示されます')) + '</span>' +
        '<button type="button" class="xwb-chip-xs chip-xs" data-act="sync-now">' + esc(L3('立即同步', 'Sync now', '今すぐ同期')) + '</button></div></section>';
    }
    const slots = ft.series;
    const valid = slots.filter(Boolean);
    const vals = valid.map((pt) => pt.net);
    const rawMin = Math.min(0, ...vals);
    const rawMax = Math.max(0, ...vals);
    const yMax = Math.max(4, folNiceMax(rawMax || 4));
    const yMin = rawMin < 0 ? -Math.max(4, folNiceMax(Math.abs(rawMin))) : 0;
    const ySpan = Math.max(1, yMax - yMin);
    const W = 260, H = 68, PAD_T = 6, PAD_B = 62, X_PAD = 4;
    const spanY = PAD_B - PAD_T;
    const n = slots.length;
    const xAt = (i) => X_PAD + (n > 1 ? (i / (n - 1)) * (W - 2 * X_PAD) : (W - 2 * X_PAD) / 2);
    const yAt = (v) => PAD_B - ((v - yMin) / ySpan) * spanY;
    const zeroY = yAt(0);
    const pts = slots.map((pt, i) => {
      if (!pt) return null;
      const x = xAt(i), y = yAt(pt.net);
      return { x, y, yPct: (y / H) * 100 };
    });
    const curve = folWaveSeries(pts, zeroY.toFixed(1), 'xg-fol-grad');
    let lastValidIdx = -1;
    for (let i = pts.length - 1; i >= 0; i--) if (pts[i]) { lastValidIdx = i; break; }
    const hitsHtml = slots.map((pt, i) => {
      const hitLeft = n === 1 ? 0 : (i === 0 ? 0 : xAt(i - 0.5) / W * 100);
      const hitRight = n === 1 ? 100 : (i === n - 1 ? 100 : xAt(i + 0.5) / W * 100);
      const hitW = Math.max(0.5, hitRight - hitLeft);
      const dotX = ((xAt(i) / W * 100 - hitLeft) / hitW) * 100;
      if (!pt || !pts[i]) return '<div class="fol-hit is-gap" style="left:' + hitLeft.toFixed(2) + '%;width:' + hitW.toFixed(2) + '%"></div>';
      const cls = ['fol-hit', i === lastValidIdx ? 'is-last' : '', pt.net < 0 ? 'is-neg' : '', pt.isLive ? 'is-live' : ''].filter(Boolean).join(' ');
      const aria = ft.isIntraday ? folTimeHM(pt.ts) + ' ' + folSigned(pt.net) : folMonthDay(pt.date) + ' ' + folSigned(pt.net);
      return '<div class="' + cls + '" data-xwb-tip="fol-point-wide" tabindex="0" aria-label="' + esc(aria) +
        '" style="left:' + hitLeft.toFixed(2) + '%;width:' + hitW.toFixed(2) + '%;--dx:' + dotX.toFixed(2) + '%">' +
        renderFollowerPointTip(pt, ft.bucketMode === 'week', !!ft.isIntraday) +
        '<i class="fol-vline" aria-hidden="true"></i><i class="fol-dot" style="top:' + pts[i].yPct.toFixed(2) + '%" aria-hidden="true"></i></div>';
    }).join('');
    const yTicks = yMin < 0
      ? '<span>' + folSigned(yMax) + '</span><span>0</span><span>' + folSigned(yMin) + '</span>'
      : '<span>' + folSigned(yMax) + '</span><span>0</span>';
    const midPt = slots[Math.floor((n - 1) / 2)];
    let xTicks;
    if (ft.isIntraday) {
      const firstT = folTimeHM(slots[0].ts);
      const lastT = folTimeHM(slots[n - 1].ts);
      const midT = midPt ? folTimeHM(midPt.ts) : '';
      xTicks = n > 2 && midT && midT !== firstT && midT !== lastT
        ? '<span>' + firstT + '</span><span>' + midT + '</span><span>' + lastT + '</span>'
        : firstT === lastT ? '<span>' + lastT + '</span>' : '<span>' + firstT + '</span><span>' + lastT + '</span>';
    } else {
      let midDate = midPt ? midPt.date : null;
      if (!midDate && ft.from && ft.to) {
        const midMs = (Date.parse(ft.from + 'T00:00:00Z') + Date.parse(ft.to + 'T00:00:00Z')) / 2;
        if (Number.isFinite(midMs)) midDate = new Date(midMs).toISOString().slice(0, 10);
      }
      xTicks = n > 2 && midDate && midDate !== ft.from && midDate !== ft.to
        ? '<span>' + folDay(ft.from) + '</span><span>' + folDay(midDate) + '</span><span>' + folDay(ft.to) + '</span>'
        : ft.from === ft.to ? '<span>' + folDay(ft.to) + '</span>'
          : '<span>' + folDay(ft.from) + '</span><span>' + folDay(ft.to) + '</span>';
    }
    const gridLines = [PAD_T, (PAD_T + PAD_B) / 2, PAD_B]
      .map((y) => '<line class="fol-grid" x1="' + X_PAD + '" y1="' + y.toFixed(1) + '" x2="' + (W - X_PAD) + '" y2="' + y.toFixed(1) + '" vector-effect="non-scaling-stroke"/>').join('');
    const zeroLine = yMin < 0
      ? '<line class="fol-zero" x1="' + X_PAD + '" y1="' + zeroY.toFixed(1) + '" x2="' + (W - X_PAD) + '" y2="' + zeroY.toFixed(1) + '" vector-effect="non-scaling-stroke"/>' : '';
    return '<section class="fol-card" aria-label="' + esc(L3('涨粉趋势', 'Follower growth', 'フォロワー推移')) + '">' + head + loadingTag +
      '<div class="fol-kpi-row"><div class="fol-kpi">' + kpiInner + '</div><div class="fol-meta">' + esc(parts.join(' · ')) + '</div></div>' +
      '<div class="fol-chart"><div class="fol-y" aria-hidden="true">' + yTicks + '</div>' +
      '<div class="fol-main"><div class="fol-plot">' +
      '<svg class="fol-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="xg-fol-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#00ba7c" stop-opacity="0.24"/><stop offset="100%" stop-color="#00ba7c" stop-opacity="0.02"/></linearGradient></defs>' +
      gridLines + zeroLine + curve.area + curve.line + '</svg>' +
      '<div class="fol-hits">' + hitsHtml + '</div></div>' +
      '<div class="fol-x" aria-hidden="true">' + xTicks + '</div></div></div></section>';
  }

  function renderMe() {
    const e = earnings || { total: 0, series: [], payouts: [] };
    const cyc = cycle || {};
    const allSeries = e.series || [];
    // 本期曝光照原版 sincePayout（view.js:533-583）：窗口锚最近发放日+dataTo，
    // 与预估窗口（官方下次发放日）分开；截止后新曝光进累计中，不抢本期。
    const since = cyc.since || null;
    // 曲线右端截到数据末端 dataTo，不是未来窗口终点。
    const dataEnd = since ? since.dataTo : (cyc.lastKey ? String(cyc.lastKey).slice(0, 10) : '');
    const chartCyc = since ? Object.assign({}, cyc, { hasWindow: true, from: since.from, toDisplay: dataEnd })
      : (cyc.hasWindow && dataEnd ? Object.assign({}, cyc, { toDisplay: dataEnd }) : cyc);
    const series = cycleSeries(allSeries, chartCyc);
    const verifiedOk = !!cyc.verifiedOk;
    const totalViews = since ? since.total
      : (cyc.hasWindow && Number.isFinite(cyc.imp) ? cyc.imp
        : (e.totalViews || allSeries.reduce((s, x) => s + C.num(x.views), 0)));
    const verifiedViews = since ? since.verified
      : (verifiedOk && cyc.hasWindow && Number.isFinite(cyc.impV) ? cyc.impV
        : (verifiedOk ? (e.curViews || 0) : 0));
    const ratio = since ? since.share : (cyc.ratio != null ? cyc.ratio : e.verifiedRatio);
    // 环比照原版 compareDays：上期同期整体前移 14 天、尾日按已过时长折算。
    const pd = since ? {
      totalPct: since.comparison && since.comparison.total ? since.comparison.total.changePct : null,
      verifiedPct: since.comparison && since.comparison.verified ? since.comparison.verified.changePct : null,
    } : (series.length ? C.periodDelta((e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries), String(cyc.from || series[0].key), String(dataEnd || series[series.length - 1].key)) : null);
    const pctTxt = (v) => v == null ? '' : metricChangeHtml(v, 1);

    // 收益柱：真实发放 + 预估柱（来自 earningsEstimate().est.mid）；左列+已发放
    // 合计截断 12 期，累计/预估左列钉住、已发放横滚（原版 chart-pin，见下）
    const est = verifiedOk && cyc.est ? cyc.est : null;
    // 双周期柱（对齐 XGuru 0.1.24 view.js:2101-2206）：新周期累计中 → 当前预估/已封账 → 已发放
    const acc = cyc.accumulating;
    const accMid = acc && acc.impV > 0 && Number.isFinite(cyc.rateMid) ? acc.impV * cyc.rateMid / 1000 : null;
    const showEarnedAll = !!(est && cyc.method !== 'history' && cyc.soFar > 0 && est.mid > 0);
    const isFullEarned = showEarnedAll && !cyc.projected;
    const showEarned = showEarnedAll && !!cyc.projected;
    const todayKey = new Date(Date.now() + tzOffsetMin(Date.now()) * 60000).toISOString().slice(0, 10);
    const showAccrual = !!(acc && (accMid != null || (isFullEarned && acc.from && todayKey >= acc.from)));
    const bars = C.buildPayoutBars(e.payouts, (est || showAccrual || cyc.payDate)
      ? { mid: est ? est.mid : 0, date: cyc.payDate, soFar: cyc.soFar, locked: isFullEarned,
          pending: !est && verifiedOk && !!cyc.payDate && !!(e.payouts && e.payouts.length),
          accrual: showAccrual ? { mid: accMid || 0, date: acc.payDate, covered: acc.covered, days: acc.days, show: true } : null }
      : null, 12);
    let barsHtml = '';
    let barsScrollHint = false;
    if (bars.length) {
      const max = Math.max(1, ...bars.map((p) => C.num(p.amount)));
      // 左列钉住拆分（原版 view.js chart-split/chart-pin，口径在 core.payoutBarSplit）
      const split = C.payoutBarSplit(bars);
      barsScrollHint = split.showScrollHint;
      const dayFmt = (k) => k ? String(k).slice(5).replace('-', '.') : '';
      const qbtn = '<button type="button" class="xwb-qbtn" data-xwb-tip="est" aria-label="' + esc(L3('预估怎么算的', "How it's estimated", '推定の計算方法')) + '">?' +
        '<span class="xwb-tip-src" hidden>' + renderEstInfo() + '</span></button>';
      // 图例已赚/待发与柱内已赚段挂原版 earnedTip（view.js:2160 showEarned 时
      // estimateTip earned，reference/history/rpm 三模式都挂）
      const refEarnedTip = showEarnedAll ? ' data-xwb-tip="est" tabindex="0"' : '';
      const refEarnedSrc = showEarnedAll ? '<span class="xwb-tip-src" hidden>' + renderEarnedTip() + '</span>' : '';
      // 图例四态（原版 view.js:2188-2195 文案与顺序）
      let legendItems;
      if (showAccrual && isFullEarned) {
        const accLabel = accMid != null
          ? L3('累计 ' + (earnHidden() ? '****' : C.money(accMid, 0)), earnHidden() ? '****' : C.money(accMid, 0), '累計中 ' + (earnHidden() ? '****' : C.money(accMid, 0)))
          : t('计费中');
        legendItems = '<span><i class="accrual"></i>' + esc(dayFmt(acc.payDate) + ' ' + accLabel) + '</span>' +
          '<span' + refEarnedTip + '>' + refEarnedSrc + '<i class="earned"></i>' + esc(dayFmt(cyc.payDate) + ' ' + t('待发')) + ' <b class="xwb-lg-val">' + (earnHidden() ? '****' : C.money(cyc.soFar, 0)) + '</b></span>' +
          '<span><i class="paid"></i>' + t('已发放') + qbtn + '</span>';
      } else if (isFullEarned) {
        legendItems = '<span><i class="paid"></i>' + t('已发放') + '</span>' +
          '<span' + refEarnedTip + '>' + refEarnedSrc + '<i class="earned"></i>' + t('待发放') + ' <b class="xwb-lg-val">' + (earnHidden() ? '****' : C.money(cyc.soFar, 0)) + '</b></span>' +
          '<span><i class="est"></i>' + t('已封账') + qbtn + '</span>';
      } else if (showEarned) {
        legendItems = '<span><i class="paid"></i>' + t('已发放') + '</span>' +
          '<span' + refEarnedTip + '>' + refEarnedSrc + '<i class="earned"></i>' + t('已赚') + ' <b class="xwb-lg-val">' + (earnHidden() ? '****' : C.money(cyc.soFar, 0)) + '</b></span>' +
          '<span><i class="est"></i>' + L3('整期预估', 'Full est.', '期全体の推定') + qbtn + '</span>'; // 商店版 view.js:2198 图例英文 Full est.
      } else {
        legendItems = '<span><i class="paid"></i>' + t('已发放') + '</span>' +
          '<span><i class="est"></i>' + L3('下次预估', 'Next (est.)', '次回入金予測') + qbtn + '</span>'; // 商店版 view.js:2200 图例英文 Next (est.)
      }
      const renderBarCol = (p, extraCls) => {
        const amt = C.num(p.amount);
        // 柱高：累计柱下限 24%（无金额计费中 26%）、待估 42%（原版 renderCol barPct）；其余严格比例
        const pct = p.kind === 'accrual' ? (p.hasAmt ? Math.max(24, Math.round(amt / max * 100)) : 26)
          : p.pending || (p.kind === 'estimate' && !amt) ? 42 : Math.max(2, Math.round(amt / max * 100)); // 商店版 view.js:2157-2159/2179-2181 pct 先取整再钳下限，amt=0 柱高 42
        const estCls = p.kind === 'estimate' ? ' is-est' + (p.locked ? ' is-locked' : '') + (p.pending ? ' is-pending' : '')
          : p.kind === 'accrual' ? ' is-accr' : '';
        // 预估柱＝浅蓝整期虚线框（封账实线）+ 底部实心蓝当前估算（已赚/待发放）段（fillPx 阈值照原版 renderInnerBar）
        const fill = p.kind === 'estimate'
          ? '<i class="xwb-bar-full" style="height:' + pct + '%">' +
            (p.soFar != null && p.soFarRatio > 0
              ? (() => {
                  const soFarPct = Math.max(4, Math.min(100, Math.round(p.soFarRatio * 100)));
                  const fillPx = (pct / 100) * 78 * (soFarPct / 100);
                  const sfTitle = p.locked ? t('待发放') : t('已赚');
                  const sfLabel = earnHidden() ? '****' : C.money(p.soFar, 0);
                  const inner = fillPx >= 32
                    ? '<span class="xwb-sf-k">' + esc(sfTitle) + '</span><span class="xwb-sf-v">' + esc(sfLabel) + '</span>'
                    : fillPx >= 18 ? '<span class="xwb-sf-v">' + esc(sfLabel) + '</span>' : '';
                  // 原版 renderInnerBar view.js:2172：金额标签 ≥6 字符挂 compact；fillPx>=18 才挂 earnedTip
                  const sfCompact = String(sfLabel).length >= 6 ? ' compact' : '';
                  return '<i class="xwb-bar-earned' + sfCompact + '"' + (fillPx >= 18 ? refEarnedTip : '') + ' style="height:' + soFarPct + '%">' + (fillPx >= 18 ? refEarnedSrc : '') + inner + '</i>';
                })()
              : '') + '</i>'
          : p.kind === 'accrual'
            ? '<i class="xwb-acc-bar" style="height:' + pct + '%">' +
              (p.accFillPct > 0 ? '<i class="xwb-acc-fill" style="height:' + p.accFillPct + '%"></i>' : '') + '</i>'
            : '<i style="height:' + pct + '%"></i>';
        const val = p.pending ? t('待估')
          : p.kind === 'accrual' && !p.hasAmt ? L3('计费中', 'New', '集計中') // 商店版 view.js:2135 柱值英文 New，图例 Accruing 见 view.js:2194
          : earnHidden() ? '****' : C.money(amt, 0); // 金额取整
        // 商店版 view.js:2128-2130/2183：待估柱 nextCol 无 tip，col 只有带 tip
        // 才挂 data-tip+tabindex，且 col 本身无 role（Enter 无动作，不冒充按钮）
        const tipHtml = p.pending ? '' : p.kind === 'estimate' ? renderNextPayoutTip() : p.kind === 'accrual' ? renderAccrualTip() : renderPayoutTip(p);
        return '<div class="xwb-barcol' + estCls + (extraCls || '') + '"' + (tipHtml ? ' data-xwb-tip="payout" tabindex="0"' : '') + '>' +
          (tipHtml ? '<span class="xwb-tip-src" hidden>' + tipHtml + '</span>' : '') +
          (p.locked ? '<span class="xwb-lock-pill">✓ ' + t('已封账') + '</span>' : '') +
          '<span class="xwb-barval">' + esc(val) + '</span>' +
          '<div class="xwb-bartrack">' + fill + '</div>' +
          '<span class="xwb-bardate">' + esc(String(p.date || '').slice(5).replace('-', '.')) + '</span></div>';
      };
      // 原版 view.js:2203-2211 三态：拆分钉左列 / 无左列多期只横滚 / 整图均分。
      // 横滚区保留 xwb-bars-scroll 类供滚轮转横滚接线（原版 chart-scroll）。
      const lockCls = isFullEarned ? ' has-lock' : '';
      const scrollWrap = (fade) =>
        '<div class="xwb-chart-scroll-wrap"><div class="xwb-chart-scroll xwb-bars-scroll" tabindex="0" role="region" aria-label="' +
        esc(t('左右滑动查看更多期')) + '">' +
        split.right.map((p) => renderBarCol(p, ' slot-a')).join('') + '</div>' +
        (fade ? '<div class="xwb-scroll-fade" aria-hidden="true"></div>' : '') + '</div>';
      const barsChartHtml = split.useSplit
        ? '<div class="xwb-chart-split' + lockCls + '"><div class="xwb-chart-pin' +
          (split.left.length > 1 ? ' two' : '') + '">' +
          split.left.map((p) => renderBarCol(p)).join('') + '</div>' +
          scrollWrap(split.showScrollHint) + '</div>'
        : split.scrollOnly
          ? '<div class="xwb-chart-split' + lockCls + '">' + scrollWrap(true) + '</div>'
          : '<div class="xwb-bars' + lockCls + '">' + bars.map((p) => renderBarCol(p)).join('') + '</div>';
      barsHtml = barsChartHtml +
        '<div class="xwb-barlegend">' + legendItems +
        (showAccrual && !isFullEarned ? '<span><i class="accrual"></i>' + t('累计中') + '</span>' : '') +
        '</div>';
    }


    // 距下次收益发放整合进本期曝光头部：日历贴纸（距收益发放 N天）+ 悬浮卡，
    // 不再独立进度段/14 格（对齐参考 renderPayoutCountdown + renderSince）。
    const payoutCountdownHtml = (() => {
      const days = e.daysToNext;
      const payDay = String(cyc.payDate || e.nextPayoutDateText || '').slice(0, 10);
      if (!Number.isInteger(days) || days < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(payDay)) return ''; // 商店版 view.js:1734-1736 无下次发放日不渲染倒计时
      const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
      const todayKey = new Date(Date.now() + tzOffsetMin(Date.now()) * 60000).toISOString().slice(0, 10); // 设置时区今天，与 daysToNext 同口径
      const tip = '<span class="xwb-tip-src" hidden>' + metricDetailHtml({ spirit: 'earnings', title: t('距下次收益发放'), value: L3(days + ' 天', days + 'd', days + ' 日') /* 商店版 view.js:1738 remaining */, formula: t('下次发放日 − 今天'), source: payDay && e.nextPayoutDateText && payDay !== String(e.nextPayoutDateText).slice(0, 10) ? L3('按 X 收益页上次发放日往后推算 14 天', '14 days after the last X Rewards payout', 'X 収益の前回支払日から14日後') : t('X 收益页 · 下次发放日'), steps: [[t('下次发放日'), day(payDay)], [t('今天'), day(todayKey)]], note: cyc.from && cyc.to ? L3('对应曝光期 ' + day(cyc.from) + ' ～ ' + day(addDaysStr(cyc.to, -1)), 'Views from ' + day(cyc.from) + ' – ' + day(addDaysStr(cyc.to, -1)), '対応する集計期間 ' + day(cyc.from) + ' ～ ' + day(addDaysStr(cyc.to, -1))) : '' /* 商店版 view.js:1749 + fmtRange:132 */ }) + '</span>';
      return '<div class="xwb-paycal" data-xwb-tip="payout-count" tabindex="0" role="img" aria-label="' +
        esc(L3('距下次收益发放 ' + days + ' 天', 'Next rewards payout in ' + days + 'd', '次回収益入金まで ' + days + ' 日')) + '">' + tip + // 商店版 view.js:1740/1758 aria-label
        '<span class="xwb-paycal-bind">' + t('距收益发放') + '</span>' +
        '<span class="xwb-paycal-days"><b>' + days + '</b><span>' + t('天') + '</span></span></div>';
    })();
    const fromLabel = since ? String(since.from).slice(5).replace(/-/g, '.')
      : (cyc.from ? String(cyc.from).slice(5).replace(/-/g, '.')
        : (series.length ? String(series[0].key).slice(5).replace(/-/g, '.') : ''));
    const toLabel = dataEnd ? String(dataEnd).slice(5).replace(/-/g, '.')
      : (series.length ? String(series[series.length - 1].key).slice(5).replace(/-/g, '.') : '');

    // 数据页三状态组织：loading 骨架 / locked 未开通(引导+资格进度，不渲染假收益)
    // / nochart 有收益无主图(数字+资格进度，曲线位占位) / full 完整收益
    const pageState = C.dataPageState({ loaded: earnLoaded, hasData: !!e.hasData, hasChart: series.some((x) => C.num(x.views) > 0) });
    // 数据页底部对齐原版：爆款排行 + 回复占比行收尾，无借势大按钮/收益页行
    if (pageState === 'loading') return renderDataSkeleton();
    if (isAnalyticsLocked(e)) return renderPremiumLocked(e, verifiedOk);
    if (pageState === 'locked') {
      // 商店版 view.js:2098-2106 renderEarnings：已开通但无累计/发放/下次发放日（hasEarningsHero=false）
      // 只挂已开通条+去收益页同步金额，再接趋势/涨粉/爆款，不走新手引导与资格进度
      if ((e.enrolled || e.status === 'enrolled') && e.total == null &&
          !(Array.isArray(e.payouts) && e.payouts.length) && !cyc.payDate && !e.nextPayoutDateText) {
        return syncStripHtml() +
          '<div class="xwb-enrolled-bar"><span class="xwb-enrolled-badge">' +
          esc(L3('已开通内容创作收益', 'Creator Rewards enrolled', 'クリエイター収益開通済み')) + '</span>' +
          '<a class="xwb-mini-link" href="https://x.com/i/jf/creators/original_content_rewards">' +
          esc(L3('去收益页同步金额', 'Sync from Rewards', '収益ページで同期')) + '</a></div>' +
          renderLiveCards() + renderFollowerCard() + renderHits();
      }
      return syncStripHtml() + renderOnboardingGuide('full') + renderOnboardingGuide('compact') + renderEligibilityBars(e, verifiedOk) +
        renderLiveCards() + renderFollowerCard() + renderHits();
    }
    // 波形补齐到本周期窗口末端：数据末端之后/缺数据的日子是待更新槽位（占位不画假数据）；
    // 上面 pd/fromLabel/toLabel 已按真实数据末端算完，这里才原地展开 series 供画图
    if (since || (cyc.hasWindow && cyc.from && cyc.toDisplay)) {
      const slots = C.waveSlots(series, since ? { from: since.from, to: since.cutoff } : { from: cyc.from, to: cyc.toDisplay });
      series.splice(0, series.length, ...slots);
    }
    const chartHtml = pageState === 'nochart'
      ? '<div class="xwb-chart-empty">' + t('暂无曝光曲线，打开 X 数据分析页同步后显示') + '</div>'
      : '<div class="xwb-chart-legend"><span class="lg-blue">' + t('每日蓝V占比') + '</span>' +
        // 商店版 view.js:1565-1578 renderSinceWave 图例：无 7 天前数据不挂 7 天前项
        (C.share7Ago(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries)).some((v) => v != null)
          ? '<span class="lg-prev">' + L3('7 天前', '7 days ago', '7日前') + '</span>' : '') +
        '<span class="lg-gray">' + L3('总曝光', 'Total', '総インプレッション') + '</span>' + // 商店版 view.js:1571
        // 商店版 view.js:1563-1576 renderSinceWave：待更新槽末日挂「M.D 待更新」状态 pill
        (() => { const pend = series.filter((x) => x.pending); const last = pend[pend.length - 1];
          return last ? '<span class="xwb-chart-pending-note">' + esc(String(last.key).slice(5).replace('-', '.') + ' ' + t('待更新')) + '</span>' : ''; })() +
        '<div class="xwb-chart-row"><div class="xwb-chart">' + svgShare(series, verifiedOk, C.share7Ago(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries)), C.weekAgoRows(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries))) + '</div></div></div>';
    // U9：收益大数字 has-pill/hist-pill 接线（原版 big-row.has-pill 26→23px）：
    // 发放柱可横滑时显示「共 N 期 · 右侧可滑 →」pill 并缩小大数字。
    // 原版 pill 期数=past.length（全部发放记录，不受 12 期截断、也不含累计列）
    const pastCount = (Array.isArray(e.payouts) ? e.payouts : [])
      .filter((p) => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) && Number.isFinite(Number(p.amount))).length;
    const showHistPill = !!(barsScrollHint && pastCount);
    const histPill = showHistPill
      ? '<span class="xwb-hist-pill hist-pill">' + esc(L3('共 ' + pastCount + ' 期 · 右侧可滑 →', pastCount + ' payouts · scroll →', pastCount + ' 期 · 右へスクロール →')) + '</span>' : '';
    return syncStripHtml() + renderOnboardingGuide('full') +
      '<div class="xwb-money' + (showHistPill ? ' has-pill' : '') + '"><b data-xwb-tip="total-earn" tabindex="0"><span class="xwb-tip-src" hidden>' + renderTotalEarningsTip(e) + '</span>' + moneyText(e.total) + '<span class="xwb-money-cap">' + L3('累计收益', 'total earned', '累計収益') + '</span>' + // 商店版 view.js:2155
        '<button type="button" class="xwb-eye" data-act="earn-eye" aria-pressed="' + earnHidden() + '" aria-label="' + t(earnHidden() ? '显示收益' : '隐藏收益') + '">' + (earnHidden() ? EYE_CLOSED : EYE_OPEN) + '</button></b>' + histPill +
        '<span class="xwb-money-actions"><span class="xwb-sprite-wrap' +
        (heroState.kneading ? ' is-kneading' : '') + (heroState.springing ? ' is-springing' : '') +
        (heroState.reacting ? ' is-reacting' : '') + (heroState.hardPull ? ' is-hard-pull' : '') + '">' +
        '<template><span class="xwb-spirit-menu" role="menu" aria-label="' + t('小精灵菜单') + '">' +
        '<button type="button" role="menuitem" data-act="sprite">' + MENU_WRITE_ICON + t('帮我写稿') + '</button>' +
        '<button type="button" role="menuitem" data-act="sprite-analyze" aria-haspopup="dialog">' + MENU_ANALYZE_ICON + t('帮我分析') + '</button>' +
        '<button type="button" role="menuitem" class="xwb-spirit-recall" data-act="sprite-recall">' + MENU_WRITE_ICON + L3('写稿中 · 点此收回', 'Drafting · recall', '執筆中 · クリックで戻す') + '</button></span></template>' +
        '<button type="button" class="xwb-scribe-bubble' + (heroState.thoughtOpen ? ' is-on' : '') +
        (heroState.kneading || heroState.springing || heroState.reacting ? ' is-reaction' : '') +
        '" id="xwbBubble" data-act="bubble" tabindex="-1"' + (heroState.thoughtOpen ? '' : ' hidden') +
        ' aria-hidden="' + (heroState.thoughtOpen ? 'false' : 'true') + '" aria-label="' + t('打开 AI 小精灵') + '"><span class="xwb-bubble-spark" hidden>' + ic('sparkle') +
        '</span><span class="xwb-scribe-bubble-txt">' + esc(heroState.thoughtText || t('今天发一条？')) + '</span></button>' +
        '<button type="button" class="xwb-sprite-inline" data-act="sprite" data-mood="' + esc(heroState.mood || 'idle') +
        '" aria-label="' + t('帮我写稿 · 点击开写，按住可旋转揉脸') + '">' +
        '<span class="hero-spirit-figure" aria-hidden="true">' + (Sprite.HERO_SPIRIT_SVG || Sprite.MASCOT_CLOUD_SVG || Sprite.SPRITE_SVG) + '</span>' +
        '<span class="hero-spirit-perch" aria-hidden="true">✦</span></button>' +
        '</span></span></div>' +
      barsHtml +
      // C区接线：reference 说明条照原版 view.js reference-note 文案/位置（收益柱图例之后）
      (cyc.referencePer10k && verifiedOk
        ? '<div class="xwb-reference-note"><span aria-hidden="true">i</span><div>' +
          L3('暂无发放记录，按每万次蓝 V 曝光 ' + cyc.referencePer10k + ' 美元估算。<br>首次收到收益后，将按你的实际收益估算。',
             'No payouts yet. Estimated at $' + cyc.referencePer10k + ' per 10,000 verified views.<br>After your first payout, estimates will use your earnings history.',
             '支払い記録がまだありません。認証表示10,000回あたり $' + cyc.referencePer10k + ' で推定しています。<br>初回入金後は実際の収益に基づいて推定します。') +
          '</div></div>'
        : '') +
      renderEligibilityBars(e, verifiedOk) +
      '<div class="xwb-expo"><div class="xwb-expo-top">' +
        '<div class="xwb-expo-k" data-xwb-tip="expo-period" tabindex="0"><span class="xwb-tip-src" hidden>' + expoPeriodTip() + '</span>' + t('本期曝光') + '</div>' + payoutCountdownHtml +
        '<div class="xwb-expo-grid"><div data-xwb-tip="expo-total" tabindex="0"><span class="xwb-tip-src" hidden>' + expoMetricTip(false, totalViews, verifiedViews, pd) + '</span><span>' + t('总曝光') + '</span><b>' + C.count(totalViews, lang()) + pctTxt(pd && pd.totalPct) + '</b></div>' +
        '<div data-xwb-tip="expo-verified" tabindex="0"><span class="xwb-tip-src" hidden>' + expoMetricTip(true, totalViews, verifiedViews, pd) + '</span><span class="xwb-expo-vlabel">' + IC.verified + L3('蓝V曝光', 'Verified', '認証インプレッション') + '</span><b class="blue">' + (verifiedOk ? C.count(verifiedViews, lang()) + pctTxt(pd && pd.verifiedPct) : '—') + '</b></div></div>' +
        '<div data-xwb-tip="expo-share" tabindex="0"><span class="xwb-tip-src" hidden>' + expoShareTip(ratio, verifiedViews) + '</span>' +
        ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel) + '</div></div>' +
        chartHtml +
        // 蓝V洞察上屏（原版 view.js:1838 renderSince 内 ${wave}${wave && renderExposureInsights(m, s)}：
        // 本期曝光卡内、波形正下方；波形不存在（nochart 占位）时整段不渲染，
        // AI 调度亦随之不触发——原版 main.js canReadExposure 同样要求 .since-wave-plot 在 DOM。
        (pageState !== 'nochart' ? renderExposureInsights(e, cyc) : '') +
        (verifiedOk ? '' : '<div class="xwb-note">' + t('未确认认证曝光口径（需在分析页勾选 Verified）') + '</div>') +
        '</div>' +
      renderLiveCards() +
      renderFollowerCard() +
      renderCelebrate() +
      renderOnboardingGuide('compact') +
      renderHits();
  }


  /* 小精灵探头递稿（对齐参考 auto-peek）：时间线新帖入池后防抖检查，
   * 仅首页、页面可见、面板未收起/未开设置时；频控/门槛/排序在 core.peekCandidates。
   * 数据全来自本地热点池真实帖；免打扰与主动搭话共用 xam_ai_sprite_state_v1.mutedUntil。 */
  let hotPeekTimer = null, hotPeekEl = null, hotPeekQueue = [], hotPeekMuteOpen = false, hotPeekPosTimer = null;
  function positionHotPeek() {
    if (!hotPeekEl) return;
    const card = root && !root.hidden && !collapsed ? root.querySelector('.xwb-card') : null;
    const rect = card && !card.hidden ? card.getBoundingClientRect() : null;
    const panel = rect && rect.width >= 40 && rect.height >= 40 ? rect : null;
    const R = G.XAM && G.XAM.ReplyReviewCore;
    const pos = R && R.peekPlacement ? R.peekPlacement(panel, hotPeekEl.offsetHeight || 280, window.innerWidth, window.innerHeight) : { right: 16, bottom: 16 };
    if (pos.right != null) { hotPeekEl.style.left = 'auto'; hotPeekEl.style.top = 'auto'; hotPeekEl.style.right = pos.right + 'px'; hotPeekEl.style.bottom = pos.bottom + 'px'; }
    else { hotPeekEl.style.left = pos.left + 'px'; hotPeekEl.style.top = pos.top + 'px'; hotPeekEl.style.right = 'auto'; hotPeekEl.style.bottom = 'auto'; }
  }
  function stopHotPeekPos() { if (hotPeekPosTimer) { clearInterval(hotPeekPosTimer); hotPeekPosTimer = null; } }
  function scheduleHotPeek() {
    if (hotPeekTimer) clearTimeout(hotPeekTimer);
    hotPeekTimer = setTimeout(() => { hotPeekTimer = null; maybeHotPeek(); }, 2500);
  }
  // 热帖 seen/mute 按账号分账（协调者遗留）：账本 { byAccount: { handle: state } }，
  // 旧全局字段首次读时迁入当前账号分账，之后各账号互不影响。
  function peekHandle() { return String((account && account.handle) || panelHandle() || '').replace(/^@+/, '').toLowerCase(); }
  function peekAccountState(raw) {
    const book = raw && typeof raw === 'object' ? raw : {};
    const h = peekHandle();
    if (book.byAccount && typeof book.byAccount === 'object') {
      return Object.assign({}, book.byAccount[h] || {});
    }
    // 旧全局账本迁移：整包作为当前账号分账
    const legacy = Object.assign({}, book);
    delete legacy.byAccount;
    return legacy;
  }
  function writePeekAccountState(raw, nextState) {
    const book = raw && typeof raw === 'object' ? Object.assign({}, raw) : {};
    const h = peekHandle();
    const byAccount = Object.assign({}, book.byAccount || {});
    if (!book.byAccount && (book.seenIds || book.mutedUntil || book.lastPeekAt)) {
      // 迁移旧全局到当前账号（nextState 已含旧值时以 nextState 为准）
      const legacy = Object.assign({}, book); delete legacy.byAccount;
      byAccount[h] = Object.assign({}, legacy, nextState);
    } else {
      byAccount[h] = Object.assign({}, nextState);
    }
    try { chrome.storage.local.set({ [HOT_PEEK_KEY]: { byAccount } }); } catch (e) {}
  }
  function maybeHotPeek() {
    if (!/^\/home\/?$/.test(location.pathname)) return;
    if (document.visibilityState !== 'visible' || collapsed || wbSetOpen || hotPeekEl) return;
    if (settings.aiSpriteQuotes === false) return;
    const panel = document.getElementById('xfPanel');
    if (panel && !panel.hidden) return;
    try {
      chrome.storage.local.get([HOT_PEEK_KEY, 'xam_ai_sprite_state_v1', STORE], (r) => {
        const fresh = (r && r[STORE]) || {};
        if (fresh.aiSpriteQuotes === false) return;
        const set = Object.assign({}, settings, fresh);
        const state = peekAccountState(r && r[HOT_PEEK_KEY]);
        const spriteState = (r && r.xam_ai_sprite_state_v1) || {};
        // 精灵免打扰按账号隔离：mutedHandle 标明归属，旧数据无标记视为当前账号
        if (spriteState.mutedUntil && (!spriteState.mutedHandle || spriteState.mutedHandle === peekHandle())) {
          state.mutedUntil = Math.max(Number(state.mutedUntil) || 0, Number(spriteState.mutedUntil) || 0);
        }
        const profile = C.peekProfile(myPosts.concat(archiveHitPosts()));
        const scored = C.buildRadar(radarItems, Date.now(), { profile, limit: 40, minViews: 500, excludeHandle: account ? account.handle : '' }).items;
        const cands = C.peekCandidates(C.filterDismissedHotPosts(scored, studioLib, hotLessHandle()), state, set, Date.now()); // 同类提示也只避开少看的那一帖
        if (!cands.length) return;
        hotPeekQueue = cands;
        const next = C.markPeekShown(state, cands[0].id, Date.now(), true);
        writePeekAccountState(r && r[HOT_PEEK_KEY], next);
        showHotPeek(cands[0]);
      });
    } catch (e) {}
  }
  function closeHotPeek() {
    stopHotPeekPos();
    if (hotPeekEl) hotPeekEl.remove();
    hotPeekEl = null; hotPeekQueue = []; hotPeekMuteOpen = false; hotPeekSkipped = []; hotPeekCur = null; hotPeekNote = '';
  }
  let hotPeekSkipped = [], hotPeekCur = null, hotPeekNote = '';
  function hotPeekNext() {
    if (hotPeekCur) hotPeekSkipped.push(String(hotPeekCur.id));
    try {
      chrome.storage.local.get([HOT_PEEK_KEY, STORE], (r) => {
        const state = peekAccountState(r && r[HOT_PEEK_KEY]);
        const set = Object.assign({}, settings, (r && r[STORE]) || {});
        const profile = C.peekProfile(myPosts.concat(archiveHitPosts()));
        const scored = C.buildRadar(radarItems, Date.now(), { profile, limit: 40, minViews: 500, excludeHandle: account ? account.handle : '' }).items;
        const next = C.swapPick(C.filterDismissedHotPosts(scored, studioLib, hotLessHandle()), state, set, hotPeekSkipped, Date.now());
        if (!next) { hotPeekNote = L3('暂时没有更多热帖候选，继续刷一会儿时间线或去「热点」页刷新', 'No more hot posts right now — keep scrolling or refresh Hot tab', '有望な投稿は今ありません。タイムラインをスクロールするか「ホット」を更新してください'); /* 商店版 main.js:8383 */ if (hotPeekCur) showHotPeek(hotPeekCur); return; }
        hotPeekNote = '';
        const marked = C.markPeekShown(state, next.id, Date.now(), false);
        writePeekAccountState(r && r[HOT_PEEK_KEY], marked);
        hotPeekQueue = [next];
        showHotPeek(next);
      });
    } catch (e) {}
  }
  function hotPeekMute(kind) {
    const now = Date.now();
    if (kind === 'today' || kind === '2h') {
      const until = C.peekSnoozeUntil(kind, now);
      try {
        chrome.storage.local.get([HOT_PEEK_KEY, 'xam_ai_sprite_state_v1'], (r) => {
          const state = Object.assign({}, peekAccountState(r && r[HOT_PEEK_KEY]), { mutedUntil: until });
          const spriteState = Object.assign({}, (r && r.xam_ai_sprite_state_v1) || {}, { mutedUntil: until, mutedHandle: peekHandle() });
          writePeekAccountState(r && r[HOT_PEEK_KEY], state);
          chrome.storage.local.set({ xam_ai_sprite_state_v1: spriteState });
        });
      } catch (e) {}
      closeHotPeek();
    } else if (kind === 'freq') {
      settings.aiSpritePeekFreq = settings.aiSpritePeekFreq === 'low' ? 'normal' : 'low';
      saveSettings({ aiSpritePeekFreq: settings.aiSpritePeekFreq });
      hotPeekMuteOpen = false;
      hotPeekNote = settings.aiSpritePeekFreq === 'low' ? L3('已降低自动弹出频率（每天最多 1 次，仅大爆点提醒）', 'Switched to low frequency (max 1/day, major hits only)', '自動表示の頻度を下げました（1日最大1回）') : L3('已恢复小精灵正常提醒频率', 'Restored normal alert frequency', '通常の通知頻度に戻しました'); // 商店版 main.js:8896-8897
      if (hotPeekCur) showHotPeek(hotPeekCur);
    } else if (kind === 'off') {
      settings.aiSpriteQuotes = false;
      saveSettings({ aiSpriteQuotes: false }); closeHotPeek();
    }
  }
  function peekReasonOf(x) {
    const mine = myPosts.concat(archiveHitPosts());
    const profile = C.peekProfile(mine);
    const lib = studioLib || C.normalizeLibrary(null);
    const terms = (list) => (list || []).flatMap((it) => C.tokenizeWords(it.title || it.text || '')).slice(0, 120);
    const r = C.peekReason(x, profile, {
      proofTerms: C.proofTerms(mine, Date.now()),
      topicTerms: terms(lib.topic), draftTerms: terms(lib.draft)
    });
    if (r && r.kind !== 'mine-weak') {
      // 商店版 view.js:3875-3880：命中词只在被引用帖里时理由文案换引用口径
      if (r.kind === 'mine' && x && x.quoted && x.quoted.text) {
        const own = new Set(C.tokenizeWords([x.text, x.translatedText].filter(Boolean).join(' ')));
        const quo = new Set(C.tokenizeWords([x.quoted.text, x.quoted.translatedText].filter(Boolean).join(' ')));
        if (!own.has(String(r.term).toLowerCase()) && quo.has(String(r.term).toLowerCase()))
          return { kind: 'quoted', term: r.term };
      }
      return r;
    }
    // 商店版 view.js:3882-3891 personalPeekReason learn 来源还有 notes/read/publish，
    // core peekReason 未覆盖，此层补：写作偏好(profile) > 看过(signals read) >
    // 已发布(work)；原版为单一 learn 信号排名，此为同序近似（topic/draft 已在 core 先行）。
    const toks = new Set(C.tokenizeWords([x && x.text, x && x.translatedText,
      x && x.quoted && x.quoted.text].filter(Boolean).join(' ')));
    const hit = (list) => (list || []).find((w) => w && toks.has(String(w).toLowerCase()));
    const prof = lib.profile || {};
    const notes = hit(C.tokenizeWords([prof.audience, prof.tone, prof.method, prof.extra].filter(Boolean).join(' ')).slice(0, 120));
    if (notes) return { kind: 'notes', term: notes };
    const read = hit(terms((lib.signals || []).filter((sg) => sg && sg.kind === 'read')));
    if (read) return { kind: 'read', term: read };
    const pub = hit(terms(lib.work));
    if (pub) return { kind: 'publish', term: pub };
    return r;
  }
  function peekCapsuleHtml(x) {
    if (!peekReasonOf(x)) return '';
    const cap = C.capsuleText(x.velocity);
    return '<span class="xwb-hotpeek-cap cap-' + cap.tier + '">' + esc(cap.text) + '</span>';
  }
  function peekReasonHtml(x) {
    const r = peekReasonOf(x);
    // 商店版 view.js:3905-3919 buildRelevanceStrip 右侧统计：likes>=5 且藏赞比>=0.2
    // →藏赞比，否则转赞比>=0.2→转赞比，否则互动率>0 才显（分子 likes+rt+replies，
    // core/radar.js:571），无统计不渲染 span。此前走 core ratioStat 的归因阈值
    // 0.35/0.28（core/radar.js:640-644 干货/裂变判定，归因场景正确、测试锁定，不动
    // core）且 views=0 显「互动率 0%」，与相关性条口径不符，故此层按 view 重算。
    const likes = C.num(x && x.likes), marks = C.num(x && x.bookmarks);
    const rts = C.num(x && (x.reposts != null ? x.reposts : x.retweets));
    const eng = C.num(x && x.views) > 0 ? (likes + rts + C.num(x && x.replies)) / C.num(x.views) : 0;
    const statText = likes >= 5 && marks / likes >= 0.2 ? L3('藏赞比 ' + Math.round(marks / likes * 100) + '%', 'Saves/Likes ' + Math.round(marks / likes * 100) + '%', 'ブックマーク/いいね ' + Math.round(marks / likes * 100) + '%') // 商店版 view.js:3908
      : likes >= 5 && rts / likes >= 0.2 ? L3('转赞比 ' + Math.round(rts / likes * 100) + '%', 'RT/Likes ' + Math.round(rts / likes * 100) + '%', 'リポスト/いいね ' + Math.round(rts / likes * 100) + '%') // 商店版 view.js:3910
      : eng > 0 ? L3('互动率 ' + (eng * 100).toFixed(1) + '%', 'Eng ' + (eng * 100).toFixed(1) + '%', 'エンゲージメント率 ' + (eng * 100).toFixed(1) + '%') // 商店版 view.js:3913
      : C.num(x && x.engRate) > 0 ? L3('互动率 ' + (C.num(x.engRate) * 100).toFixed(1) + '%', 'Eng ' + (C.num(x.engRate) * 100).toFixed(1) + '%', 'エンゲージメント率 ' + (C.num(x.engRate) * 100).toFixed(1) + '%')
      : '';
    // 商店版 view.js:3868-3903 personalPeekReason/buildRelevanceStrip 原文案
    let left;
    if (!r) left = ic('tabRadar') + ' ' + esc(C.num(x.velocity) > 0
      ? L3('热度推荐 · 平均每小时 ' + C.count(x.velocity, lang()) + '次曝光', 'Trending · Avg. ' + C.count(x.velocity, lang()) + ' views/hr', '注目 · 平均 ' + C.count(x.velocity, lang()) + ' 表示/時')
      : L3('来自热点列表', 'From trending posts', 'ホットリストから'));
    else if (r.kind === 'proof') left = esc(L3('你有一篇提到「' + r.term + '」的帖子，曝光高于平均水平', 'Your post mentioning ' + r.term + ' got above-average views', '「' + r.term + '」に触れた投稿が平均以上の表示です'));
    else if (r.kind === 'topic') left = esc(L3('你在选题库里存过与「' + r.term + '」相关的帖子', 'You added a post about ' + r.term + ' to Topics', '「' + r.term + '」関連の投稿をネタ帳に保存済みです'));
    else if (r.kind === 'draft') left = esc(L3('你用「' + r.term + '」相关素材写过草稿', 'You drafted a post about ' + r.term, '「' + r.term + '」関連素材で下書き済みです'));
    else if (r.kind === 'quoted') left = esc(L3('被引用的帖子也提到了你写过的「' + r.term + '」', 'The quoted post mentions ' + r.term + ', just like yours', '引用投稿も「' + r.term + '」に触れています')); // 商店版 view.js:3879
    else if (r.kind === 'notes') left = esc(L3('你的写作偏好提到了「' + r.term + '」', 'Your writing preferences mention ' + r.term, '執筆の好みに「' + r.term + '」があります')); // 商店版 view.js:3884
    else if (r.kind === 'read') left = esc(L3('你看过提到「' + r.term + '」的帖子', 'You viewed a post mentioning ' + r.term, '「' + r.term + '」に触れた投稿を見ました')); // 商店版 view.js:3886
    else left = esc(L3('你的帖子也提到过「' + r.term + '」', 'You also mentioned ' + r.term + ' in a post', 'あなたの投稿でも「' + r.term + '」に触れています'));
    // 商店版 view.js:3921-3924：personal 理由带 sparkle 图标、热度推荐带 tabRadar；
    // statText 为空不渲染右侧 span。
    if (r) left = ic('sparkle') + ' ' + left;
    return '<div class="xwb-hotpeek-sub"><span>' + left + '</span>' + (statText ? '<span>' + esc(statText) + '</span>' : '') + '</div>';
  }
  function showHotPeek(x) {
    closeHotPeekKeepQueue();
    hotPeekCur = x;
    const useTr = x.translatedText && (!x.translatedLang || x.translatedLang.toLowerCase().indexOf(lang()) === 0);
    const body = useTr ? x.translatedText : x.text;
    const ava = x.avatar && C.safeHttpsUrl(x.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '<span>' + esc(C.firstGrapheme(x.authorName || x.authorHandle || '?').toUpperCase()) + '</span>';
    const low = settings.aiSpritePeekFreq === 'low';
    const dur = Math.round(C.num(x.videoDur));
    const durText = dur > 0 ? String(Math.floor(dur / 60)).padStart(2, '0') + ':' + String(dur % 60).padStart(2, '0') : '';
    // 商店版 view.js:4187-4190 radarPostUrl 口径，无原帖链接媒体留非链接容器
    const peekPostUrl = radarPostUrl(x);
    const mediaInner = x.thumb && C.safeHttpsUrl(x.thumb)
      ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(String(C.safeHttpsUrl(x.thumb)).replace(/name=[a-z0-9]+/i, 'name=medium')) + '" alt="">' +
        (x.hasVideo ? '<i class="xwb-hotpeek-play" aria-hidden="true">' + ic('play') + '</i>' : '') +
        (x.hasVideo && durText ? '<em class="xwb-hotpeek-dur">' + durText + '</em>' : '')
      : '';
    const media = !mediaInner ? ''
      : peekPostUrl ? '<a class="xwb-hotpeek-media" href="' + esc(peekPostUrl) + '" target="_blank" rel="noopener noreferrer">' + mediaInner + '</a>'
      : '<div class="xwb-hotpeek-media">' + mediaInner + '</div>';
    const el = document.createElement('div');
    el.className = 'xwb-hotpeek-wrap';
    el.innerHTML =
      '<span class="xwb-hotpeek-sprite" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
      '<section class="xwb-hotpeek" role="dialog" aria-label="' + esc(t('起势热帖')) + '">' +
      '<div class="xwb-hotpeek-hd"><b>' + esc(t('起势热帖')) + ' · ' + esc(C.count(x.views, lang())) + (lang() === 'zh' ? '' : ' ') + esc(t('曝光')) + '</b>' + peekCapsuleHtml(x) +
      '<span class="xwb-hotpeek-hdacts"><button type="button" class="xwb-hotpeek-swap" data-peek="next">' + esc(t('换一条')) + '</button>' +
      '<button type="button" class="xwb-hotpeek-x" data-peek="close" aria-label="' + esc(t('关闭')) + '">×</button></span></div>' +
      peekReasonHtml(x) +
      (hotPeekNote ? '<div class="xwb-hotpeek-note">' + esc(hotPeekNote) + '</div>' : '') +
      '<div class="xwb-hotpeek-src"><div class="xwb-hotpeek-who">' + ava +
      '<span class="xwb-hotpeek-id"><span class="xwb-hotpeek-name">' + esc(x.authorName || ('@' + x.authorHandle)) + '</span>' +
      '<span class="xwb-hotpeek-meta">@' + esc(x.authorHandle) + ' · ' + esc(C.ago(x.createdAt, Date.now(), lang())) + '</span></span>' +
      (peekPostUrl ? '<a href="' + esc(peekPostUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('原帖')) + ' ↗</a>' : '') + '</div>' +
      '<p>' + esc(body) + (useTr ? ' <i class="xwb-tag">' + esc(t('已译')) + '</i>' : '') + '</p>' +
      ([...String(body || '')].length > (mediaInner ? 60 : 155) || String(body || '').split('\n').length > (mediaInner ? 3 : 6) ? '<button type="button" class="xwb-hotpeek-expand" data-peek="expand">' + esc(L3('展开', 'More', '展開')) + '</button>' : '') + // 商店版 view.js:4075-4079 纯文 155/6 行、带媒体 60/3 行，More/Less
      media + '</div>' +
      '<div class="xwb-hotpeek-foot"><span class="xwb-hotpeek-mutewrap">' +
      '<button type="button" class="xwb-hotpeek-mute" data-peek="mute-toggle" aria-haspopup="menu" aria-expanded="' + hotPeekMuteOpen + '">' + ic('bellOff') + ' ' + esc(t('今日免打扰')) + ' ' + ic('chev') + '</button>' +
      (hotPeekMuteOpen ?
        '<span class="xwb-hotpeek-menu" role="menu" aria-label="' + esc(t('今日免打扰')) + '">' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="today"><b>' + esc(t('今日暂时不需要')) + '</b><span>' + esc(t('今天不再主动弹出，明天自动恢复')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="2h"><b>' + esc(t('2 小时内别打扰')) + '</b><span>' + esc(t('先专注刷推，2 小时后再提醒')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="freq"><b>' + esc(t(low ? '恢复正常频率' : '减少出现频率')) + '</b><span>' + esc(t(low ? '当前已调低 · 恢复后及时提醒热帖' : '每天最多 1 次，仅大爆点提醒')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="off"><b>' + esc(t('关闭自动弹出')) + '</b><span>' + esc(t('之后仍可随时点推文旁入口')) /* 商店版 view.js:5015 */ + '</span></button></span>' : '') +
      '</span><span class="xwb-hotpeek-acts">' +
      '<button type="button" class="xwb-hotpeek-quote" data-peek="quote">' + ic('quote') + ' ' + esc(t('引用写一条')) + '</button>' +
      '<button type="button" class="xwb-hotpeek-go" data-peek="draft">' + ic('sparkle') + ' ' + esc(t('借势写一条')) + '</button></span></div></section>';
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-peek]');
      if (!b) return;
      const act = b.getAttribute('data-peek');
      if (act === 'close') closeHotPeek();
      else if (act === 'next') hotPeekNext();
      else if (act === 'expand') { const src = el.querySelector('.xwb-hotpeek-src'); if (src) src.classList.toggle('expanded'); b.textContent = src && src.classList.contains('expanded') ? L3('收起', 'Less', '折りたたむ') : L3('展开', 'More', '展開'); } // 商店版 view.js:4079
      else if (act === 'mute-toggle') { hotPeekMuteOpen = !hotPeekMuteOpen; showHotPeek(x); }
      else if (act === 'mute') hotPeekMute(b.getAttribute('data-v'));
      else if (act === 'draft') { const id = x.id; closeHotPeek(); openDraft(id, b); }
      else if (act === 'quote') { const id = x.id; closeHotPeek(); openDraft(id, b, 'quote'); }
    });
    document.body.appendChild(el);
    hotPeekEl = el;
    positionHotPeek();
    stopHotPeekPos(); hotPeekPosTimer = setInterval(positionHotPeek, 250);
  }
  function closeHotPeekKeepQueue() {
    stopHotPeekPos();
    if (hotPeekEl) hotPeekEl.remove();
    hotPeekEl = null;
  }

  /* 创作台（对齐参考 studio：选题库/草稿箱/作品/学习日历/技能/文章，自写实现） */
  function studioIdSets(lib) {
    const out = {};
    ['topic', 'draft', 'work'].forEach((k) => { out[k] = new Set(((lib && lib[k]) || []).map((it) => String(it.id || it.url || it.title))); });
    // 热点少看分账快照：写前合并据此判本地撤销，不被盘上旧值复活
    out.dismissedByAccount = {};
    const buckets = (lib && lib.dismissedByAccount) || {};
    Object.keys(buckets).forEach((h) => { out.dismissedByAccount[h] = new Set((buckets[h].dismissedPosts || []).map(String)); });
    if (lib && lib.dismissedAccount && !out.dismissedByAccount[lib.dismissedAccount]) {
      out.dismissedByAccount[lib.dismissedAccount] = new Set((lib.dismissedPosts || []).map(String));
    }
    return out;
  }
  // 写前合并：小精灵/其他页签刚存的条目不在本地快照里，整包写会冲掉。
  // 合并规则：本地条目为准；盘上多出且不在上次快照里的（外部新增）保留；
  // 快照里有、本地已删的尊重删除不复活。
  function persistStudio(cb) {
    // 写前把少看投影切到当前账号分账（切号后旧投影先回其分账，不串账）
    const local = studioLib ? C.normalizeLibrary(studioLib, hotLessHandle()) : studioLib;
    try {
      chrome.storage.local.get([STUDIO_KEY], (r) => {
        if (chrome.runtime && chrome.runtime.lastError) { showFlash(t('保存失败，请重试')); if (cb) cb(false); return; }
        // 写前合并（core mergeStudioDisk）：外部新增保留/本地删除不复活；
        // 盘上当前卡不同时其条目并入对应卡，不串进本地当前卡。
        const res = C.mergeStudioDisk(local, r && r[STUDIO_KEY], studioSnapIds);
        const merged = res.lib;
        studioLib = merged;
        chrome.storage.local.set({ [STUDIO_KEY]: merged }, () => {
          if (chrome.runtime && chrome.runtime.lastError) { showFlash(t('保存失败，请重试')); if (cb) cb(false); return; }
          studioSnapIds = studioIdSets(merged);
          if (res.added) render();
          if (cb) cb(true);
        });
      });
    } catch (e) { showFlash(t('保存失败，请重试')); if (cb) cb(false); }
  }
  function persistAsk() { try { chrome.storage.local.set({ [ASK_KEY]: askHistory.slice(0, 10) }); } catch (e) {} }
  function toggleHotTopic(id) {
    const x = radarItems.find((it) => String(it.id) === String(id));
    if (!x) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    if (studioLib.topic.some((it) => it.id === 'hot-' + x.id)) {
      studioLib = C.libraryRemove(studioLib, 'topic', 'hot-' + x.id); persistStudio();
      showFlash(t('已移出选题库')); render(); return;
    }
    // 选题存完整帖子字段（作者/头像/指标/媒体/发布时间），创作页才能出完整帖子卡
    const r = C.libraryAdd(studioLib, 'topic', { id: 'hot-' + x.id, title: x.text, text: x.text, authorHandle: x.authorHandle, authorName: x.authorName, avatar: x.avatar, url: x.url, views: x.views, likes: x.likes, reposts: x.reposts, replies: x.replies, bookmarks: x.bookmarks, thumb: x.thumb, hasVideo: x.hasVideo, mediaCount: x.mediaCount, mediaItems: x.mediaItems, media: x.media, isArticle: x.isArticle, velocity: x.velocity != null ? x.velocity : x.peakVelocity, engRate: x.engRate, videoDur: x.videoDur, postedAt: x.createdAt, source: 'hot' }, Date.now());
    studioLib = r.lib; persistStudio();
    showFlash(t(r.added ? '已加入选题库' : '选题库里已经有了'));
    render();
  }
  function addManualTopic() {
    const inp = $('xwbLibNew');
    const text = inp ? inp.value.trim() : '';
    if (!text) { showFlash(L3('先填一个选题', 'Enter a topic first' /* 商店版 studio-actions.js:303 */, 'まずトピックを入力してください')); return; }
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const r = C.libraryAdd(studioLib, studioKind === 'work' ? 'topic' : studioKind, { title: text, text, source: 'manual' }, Date.now());
    studioLib = r.lib; persistStudio(); render();
  }
  /** 打开装配预览：只算将新增/已装配与规则影响，确认前不改 studioLib.skills。 */
  function openSkillPreview(kind, title, candidates, parsed) {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    skillPreview = { kind, title: title || '', candidates: candidates.slice(), parsed: parsed || null,
      lines: parsed && Array.isArray(parsed.candidates) ? parsed.candidates.slice(0, 8) : [], selectedLines: [],
      preview: C.skillEquipPreview(studioLib.skills, candidates) };
    studioScreen = 'skills';
    render();
  }
  // 技能二次分类接线（商店版 studio-actions.js:296-302 + core/writing-pack.js classifyPrompt/classified）：
  // 发 summary+excerpt 给当前 AI，成功替换 parsed/candidates（lines/selectedLines 保留），失败只提示不动预览
  function analyzeSkillPreview() {
    if (!skillPreview || !skillPreview.parsed || !skillPreview.parsed.excerpt || skillPreview.parsed.reviewed || wbAiBusy) return;
    const parsed = skillPreview.parsed;
    aiCast(C.classifySkillPrompt(parsed), (ok, out) => {
      if (!skillPreview || skillPreview.parsed !== parsed) return; // 预览已关/已换，不回写
      const r = ok && out ? C.classifiedSkill(parsed, out) : null;
      if (!r || !r.ok) { showFlash(L3('识别失败，请稍后重试', 'Analysis failed — try again', '判定に失敗しました。再試行してください')); render(); return; }
      skillPreview.parsed = r; skillPreview.candidates = r.rules;
      render();
    });
  }
  function confirmSkillPreview() {
    if (!skillPreview) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    // 确认时按当前已装配重算，避免预览期间状态变化导致重复/超上限
    const p = C.skillEquipPreview(studioLib.skills, skillPreview.candidates);
    if (skillPreview.parsed) studioLib = C.skillPackInstall(studioLib, skillPreview.parsed, skillPreview.selectedLines).lib;
    else studioLib.skills = p.next;
    const wasBundle = skillPreview.kind === 'bundle';
    const title = skillPreview.title;
    skillPreview = null;
    persistStudio();
    if (wasBundle) showFlash(t('已装配文章创作技能'));
    else skillImportMsg = t('技能已装配，下一次创作生效') + (title ? '：' + title : '');
    render();
  }
  function toggleSkill(id) {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const has = studioLib.skills.indexOf(id) >= 0;
    if (has) { // 已装配：点击直接卸下
      studioLib.skills = studioLib.skills.filter((x) => x !== id);
      if (skillPreview) skillPreview.preview = C.skillEquipPreview(studioLib.skills, skillPreview.candidates);
      persistStudio(); render(); return;
    }
    openSkillPreview('single', '', [id]); // 未装配：先预览规则/影响，确认后才装
  }
  function equipArticleBundle() {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const bundle = C.ARTICLE_SKILL_BUNDLE || [];
    const allOn = bundle.every((id) => studioLib.skills.indexOf(id) >= 0);
    if (allOn) { // 整包已装配：点击卸下整包
      studioLib.skills = studioLib.skills.filter((x) => bundle.indexOf(x) < 0);
      skillPreview = null;
      persistStudio((ok) => { if (ok) showFlash(t('已卸下文章创作技能')); }); render(); return;
    }
    openSkillPreview('bundle', t('X 文章创作技能'), bundle);
  }
  // 商店版 studio-actions.js:537-551 导入错误文案映射
  function skillImportErrorText(kind) {
    return kind === 'script' ? L3('含不支持的文件或指令。请使用纯文字写作包', 'Unsupported files or instructions. Use a text-only writing pack', '未対応のファイル/指示です。テキストのみのパックを使ってください')
      : kind === 'too-large' || kind === 'size' ? L3('文件过大或条目太多，请精简后重试', 'Reduce the file size or number of entries', 'ファイルが大きいか項目が多すぎます。減らして再試行してください')
      : kind === 'format' ? L3('无法读取，请检查 Skill 格式', 'Check your skill format', '読み取れません。Skill 形式を確認してください')
      : L3('未识别到支持的写作方法', 'No supported writing techniques found', '対応する執筆方法が見つかりません');
  }
  function importSkillText() {
    const ta = $('xwbSkillImport');
    const parsed = C.parseSkillText(ta ? ta.value : '');
    if (!parsed.ok) {
      skillImportMsg = skillImportErrorText(parsed.error);
      render(); return;
    }
    skillImportMsg = '';
    openSkillPreview('import', parsed.title || '', parsed.rules, parsed);
  }
  function saveStudioProfile() {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    // 商店版 studio-actions.js:236 + core/studio.js:57-64 profileText：合计
    // （含标签行）超 MAX_PERSONA_LEN=2500（core/copilot.js:19）报错不保存，
    // 不静默截断。字段单项上限仍由 core normalizeProfile 把关（core 区）。
    const profDraft = {
      audience: (($('xwbProfAudience') || {}).value || '').trim(),
      tone: (($('xwbProfTone') || {}).value || '').trim(),
      method: (($('xwbProfMethod') || {}).value || '').trim(),
      extra: String((($('xwbProfExtra') || {}).value || '')).replace(/\r\n?/g, '\n').trim()
    };
    const profText = [['写给谁：', profDraft.audience], ['语气：', profDraft.tone], ['写法：', profDraft.method]]
      .filter(([, v]) => v).map(([k, v]) => k + v).concat(profDraft.extra ? [profDraft.extra] : []).join('\n').trim();
    if (profText.length > 2500) { showFlash(L3('写作偏好合计最多 2500 字，请精简后再保存', 'Keep all preferences within 2500 characters' /* 商店版 studio-actions.js:236 */, '執筆の好みは合計2500文字以内にしてください')); return; }
    studioLib.profile = {
      audience: (($('xwbProfAudience') || {}).value || '').trim().slice(0, 120),
      tone: (($('xwbProfTone') || {}).value || '').trim().slice(0, 120),
      method: (($('xwbProfMethod') || {}).value || '').trim().slice(0, 200),
      extra: String((($('xwbProfExtra') || {}).value || '')).replace(/\r\n?/g, '\n').trim().slice(0, 2500)
    };
    if (studioLib.activeCard.indexOf('persona:') === 0) {
      const per = studioLib.personas.find((x) => x.name === studioLib.activeCard.slice(8));
      if (per) per.profile = Object.assign({}, studioLib.profile);
    }
    persistStudio((ok) => { if (ok) showFlash(t('分身设定已保存')); }); render();
  }
  /* 文章自动保存（商店版 studio-actions queueArticle：输入后 400ms 防抖 upsert
   * 同一 workId；满 40 篇文章草稿提示移除旧草稿） */
  function queueArticleSave() {
    clearTimeout(articleSaveTimer);
    articleSaveTimer = setTimeout(() => {
      const topic = (($('xwbArticleTopic') || {}).value || studioDraftInputs.xwbArticleTopic || '').trim();
      const text = ($('xwbArticleMaterial') || {}).value || studioDraftInputs.xwbArticleMaterial || '';
      if (!topic && !text.trim()) return;
      if (!studioLib) studioLib = C.normalizeLibrary(null);
      if (!articleWorkId) articleWorkId = 'article-' + Date.now().toString(36);
      const r = C.articleDraftUpsert(studioLib, { id: articleWorkId, topic, text }, Date.now());
      if (!r.ok) { showFlash(t('自动保存失败，请移除旧草稿后重试')); return; }
      studioLib = r.lib; persistStudio();
    }, 400);
  }
  function runArticle() {
    const topic = (($('xwbArticleTopic') || {}).value || '').trim();
    const material = (($('xwbArticleMaterial') || {}).value || '').trim();
    if (!topic) { showFlash(t('请先填写文章选题')); return; }
    // 商店版 studio-actions.js:425 + studio-view.js:219：未装配文章技能
    // （咱们口径：文章技能包全装配，或导入技能包 article 且未停用）不生成
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const artSkillOk = (((C.ARTICLE_SKILL_BUNDLE || []).length && (C.ARTICLE_SKILL_BUNDLE || []).every((id) => studioLib.skills.indexOf(id) >= 0)) || (studioLib.skillPack && studioLib.skillPack.article && !studioLib.skillPack.disabled));
    if (!artSkillOk) { showFlash(L3('请先装配文章技能', 'Equip an article skill first' /* 商店版 studio-actions.js:425 */, '先に記事スキルを装備してください')); return; }
    if (material.length > 8000) { showFlash(t('请先将素材精简到 8000 字以内')); return; }
    articleOut = t('写作中…'); articleProposalText = ''; render();
    const prompt = C.buildArticlePrompt(topic, material, { lang: lang(),
      rules: studioLib ? C.effectiveSkillRules(studioLib) : [], interests: studioLib ? C.studioInterests(studioLib, Date.now()) : [],
      profile: studioLib ? studioLib.profile : null });
    aiCast(prompt, (ok, out) => {
      const result = ok && out ? (window.XAM&&window.XAM.Text?window.XAM.Text.sanitizeDraft(out,{maxLen:24000}):out.trim()) : '';
      if (!result) { articleOut = t('生成未完成，请检查 AI 设置后重试'); render(); return; }
      // 商店版 studio-actions.js:434：未确认个人经历不采用、不覆盖原稿
      if (C.hasUnsupportedExperience && C.hasUnsupportedExperience(result, topic + '\n' + material)) {
        articleOut = ''; articleProposalText = '';
        showFlash(L3('文章中有未经确认的个人经历。请补充真实经历或重新生成。', 'The article included unconfirmed personal experiences. Add your own details or generate again.' /* 商店版 studio-actions.js:434 */, '記事に未確認の個人的経験が含まれています。実際の経験を補うか再生成してください。'));
        render(); return;
      }
      // 原版提案：正文非空不覆盖，生成版待采用/保留；空正文直接填入并自动保存
      const decided = C.articleProposal(material, result);
      articleProposalText = decided.proposal;
      articleOut = decided.proposal ? '' : result;
      if (!decided.proposal) { studioDraftInputs.xwbArticleMaterial = decided.body; studioDraftInputs.xwbArticleTopic = topic; queueArticleSave(); }
      render();
    });
  }
  function applyArticleProposal() {
    if (!articleProposalText) return;
    studioDraftInputs.xwbArticleMaterial = articleProposalText;
    articleOut = articleProposalText; articleProposalText = '';
    queueArticleSave(); render(); showFlash(t('文章已存入草稿箱'));
  }
  function saveArticleDraft() {
    const topic = (($('xwbArticleTopic') || {}).value || studioDraftInputs.xwbArticleTopic || '').trim();
    const text = (($('xwbArticleMaterial') || {}).value || studioDraftInputs.xwbArticleMaterial || articleOut || '');
    if (!topic && !text.trim()) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    if (!articleWorkId) articleWorkId = 'article-' + Date.now().toString(36);
    clearTimeout(articleSaveTimer);
    const r = C.articleDraftUpsert(studioLib, { id: articleWorkId, topic, text }, Date.now());
    if (!r.ok) { showFlash(t('自动保存失败，请移除旧草稿后重试')); return; }
    studioLib = r.lib; persistStudio();
    showFlash(t('文章已存入草稿箱')); studioKind = 'draft'; render();
  }
  /* 素材链接配图（第十一轮 A 区接线）：原版 copilot 草稿 cp-media 的 find
   * 分支完整移植到创作台文章草稿——view.js:3199-3284 renderMediaTools/
   * renderPhotoRail/renderDraftMedia、main.js:2462-2628 readDraftPhoto/
   * findDraftPhotos/draftMediaAction、core/copilot.js:3188-3280 经上轮
   * draft-photo-core（parseMaterialLinks/materialPhotos/imageOptions/
   * changeDraftPhoto/selectedDraftPhotos）。生图（grok/generate）按禁令
   * 不接，只接 find 找图片素材；原版 tap 取图（requestTweetContextFromTap
   * + extractTweetGraphFromJson）在咱们 inject/reply-review 区，workbench
   * 无 nonce 通道，先以本地已捕获帖图谱（雷达/我的帖/对标/选题库）充当
   * 原版 tweetMetaCache，图谱外帖计 failed 走原版失败文案。 */
  const draftPhotoCore = () => (G.XAM && G.XAM.DraftPhotoCore) || null;
  function draftMediaOptions() {
    const core = draftPhotoCore();
    const engine = brain() ? brain().resolveEngine(settings) : (settings.aiEngineMode || 'custom');
    // 原版 imageOptions(settings)：aiProvider x-grok 才 grok；咱们三引擎
    // 口径映射 grok→x-grok、其余→custom（非 grok 引擎整区不渲染，原版
    // renderDraftMedia !grok&&!cloud 返回空；cloud 生图不接恒 false）。
    const mapped = { aiProvider: engine === 'grok' ? 'x-grok' : 'custom' };
    return core ? core.imageOptions(mapped, grokQuota, 0, Date.now())
      : { grok: engine === 'grok', limited: false, cloud: false };
  }
  function localTweetGraph() {
    const graph = new Map();
    const add = (id, authorHandle, item) => {
      const key = String(id || '').replace(/^hot-/, '');
      if (!/^\d{5,22}$/.test(key) || !authorHandle || graph.has(key)) return;
      const photos = C.mediaItemsOf(item || {})
        .filter((m) => m.url && m.type !== 'video' && m.type !== 'gif')
        .map((m) => m.url);
      if (!photos.length && item && item.thumb && !item.hasVideo && /^https:\/\//.test(item.thumb)) photos.push(item.thumb);
      if (photos.length) graph.set(key, { authorHandle: String(authorHandle).replace(/^@/, ''), photos });
    };
    (radarItems || []).forEach((x) => add(x.id, x.authorHandle, x));
    (myPosts || []).forEach((x) => add(x.id, x.authorHandle || (account && account.handle), x));
    ((benchState && benchState.list) || benchmarks || []).forEach((bm) =>
      (bm.posts || bm.rawPosts || []).forEach((p) => add(p.id, p.authorHandle || bm.handle, p)));
    if (studioLib) ['topic', 'draft', 'work'].forEach((k) =>
      (studioLib[k] || []).forEach((it) => add(it.id, it.authorHandle, it)));
    return graph;
  }
  // 原版 main.js:2462-2476 readDraftPhoto：6500ms、≤9MB、jpeg/png/webp、
  // 解码成功才收；文件名走 core nextDraftPhotoName（X-Helper-N.ext）。
  async function readDraftPhoto(url) {
    const core = draftPhotoCore();
    const response = await fetch(url, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(6500) });
    if (!response.ok || Number(response.headers.get('content-length')) > 9000000) return null;
    const blob = await response.blob();
    if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || !blob.size || blob.size > 9000000) return null;
    const ext = blob.type.split('/')[1];
    const file = new File([blob], core ? core.nextDraftPhotoName(ext) : 'X-Helper-1.' + ext, { type: blob.type });
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      return { file, url: img.src };
    } catch (e) {
      URL.revokeObjectURL(img.src);
      return null;
    }
  }
  // Grok searchX 直达：grok-client 已支持 searchX（returnSearchResults/
  // returnCitations），但 ai-brain callGrok 未透传（他区文件）；此处按原版
  // main.js callAiProvider({providerId:'x-grok',searchX:true,trigger:
  // 'media'}) 语义直发 xam:grok-req，字符串 id 避撞 ai-brain 数字序号，
  // progress 增量续命 90s（原版 ai-brain trackGrok 口径）。
  function callGrokSearch(prompt) {
    return new Promise((resolve) => {
      const id = 'wb-media-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      let progressLen = 0;
      let timer = 0;
      const done = (res) => { clearTimeout(timer); window.removeEventListener('message', onMsg); resolve(res); };
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => done({ ok: false, error: L3('Grok 响应超时，请稍后重试', 'Grok timed out. Try again later', 'Grok 応答タイムアウト。再試行してください') }), 90000); };
      const onMsg = (ev) => {
        if (ev.source !== window || !ev.data || ev.data.id !== id) return;
        if (ev.origin && ev.origin !== location.origin) return;
        if (ev.data.source === 'xam:grok-progress') {
          const text = String(ev.data.text || '');
          if (text.length > progressLen) { progressLen = text.length; arm(); }
        } else if (ev.data.source === 'xam:grok-done') {
          done(ev.data.ok && String(ev.data.text || '').trim()
            ? { ok: true, text: String(ev.data.text || ''), provider: 'x-grok' }
            : { ok: false, error: String(ev.data.error || '') });
        }
      };
      window.addEventListener('message', onMsg);
      arm();
      try {
        window.postMessage({ source: 'xam:grok-req', id, prompt: String(prompt || ''), temporaryChat: true, searchX: true }, location.origin);
      } catch (e) { done({ ok: false, error: String((e && e.message) || e) }); }
    });
  }
  // 原版 main.js:2478-2513 findDraftPhotos：prompt/截断/去重/上限 3/
  // splice 头部插入/失败分型文案原样；tap 兜底缺位见上方残差注。
  async function findDraftPhotos(text, media, current) {
    const core = draftPhotoCore();
    if (!core) { media.note = L3('暂时无法查找，请稍后重试。', 'Search unavailable. Try later.', '検索できません。後ほど再試行してください。'); return; }
    const prompt = L3('搜索 X 上与稿件最相关的 3 条公开原帖，只要直接附有静态图片的原帖，优先官方图表、截图和照片。每行给出原帖链接和简短画面描述。跳过视频、转发和不确定的链接。不要编造。',
      'Find up to three relevant public original X posts with attached still photos, charts or screenshots. Return one link and short visual description per line. Skip videos, reposts and uncertain links. Never invent links.',
      '原稿に最も関連する静止画付きの公開オリジナル投稿を3件まで探してください。公式図表・スクリーンショット・写真を優先し、1行に原帖リンクと短い画面説明を書いてください。動画・リポスト・不確かなリンクは除外し、捏造しないでください。') +
      '\nhttps://x.com/<handle>/status/<id> | <summary>\n' + text.slice(0, 2300);
    const result = await callGrokSearch(prompt);
    media.photos = media.photos || [];
    const graph = localTweetGraph();
    const seen = new Set(media.photos.map((p) => p.remote));
    let added = 0, duplicate = false, failed = false;
    for (const source of core.parseMaterialLinks(result.ok ? result.text : '')) {
      if (!current() || added === 3) break;
      const urls = core.materialPhotos(source, graph);
      if (!urls.length) { failed = true; continue; }
      for (const remote of urls) {
        if (!current() || added === 3) break;
        if (seen.has(remote)) { duplicate = true; continue; }
        seen.add(remote);
        const photo = await readDraftPhoto(remote).catch(() => null);
        if (!photo) { failed = true; continue; }
        if (!current()) { URL.revokeObjectURL(photo.url); return; }
        media.photos.splice(added++, 0, Object.assign({}, photo, { remote, source }));
      }
    }
    if (!current()) return;
    if (!added) media.note = result.error || (failed
      ? L3('图片暂时无法加载，请稍后重试。', 'Could not load images. Try again later.', '画像を読み込めません。後ほど再試行してください。')
      : duplicate ? L3('这些图片已在候选中。', 'These images are already in the list.', 'これらの画像は候補にあります。')
      : L3('没找到相关图片，试试换个关键词。', 'No matching images. Try another keyword.', '関連画像が見つかりません。キーワードを変えてみてください。'));
  }
  // 原版 main.js:2515-2628 draftMediaAction 的 find/select/clear/remove
  // 分支（grok/generate 生图分支按禁令不接）；空稿提示/满 4 提示原样。
  async function draftMediaAction(action, value) {
    const core = draftPhotoCore();
    const media = articleMedia;
    if (!core || media.busy) return;
    const text = String((($('xwbArticleMaterial') || {}).value || studioDraftInputs.xwbArticleMaterial || articleOut || '')).trim();
    if (action === 'find' && !draftMediaOptions().grok) { render(); return; }
    if (!text && action === 'find') {
      media.note = L3('先写点内容再试。', 'Add some text first.', 'まず内容を書いてください。');
      render(); return;
    }
    media.note = '';
    media.photos = media.photos || [];
    if (action === 'select' || action === 'remove' || action === 'clear') {
      const res = core.changeDraftPhoto(media, action, Number(value));
      if (res && res.limitReached) {
        media.note = L3('一条 X 帖子最多附 ' + core.MAX_DRAFT_PHOTOS + ' 张图片。',
          'X supports up to ' + core.MAX_DRAFT_PHOTOS + ' images per post.',
          'X 投稿に添付できる画像は最大 ' + core.MAX_DRAFT_PHOTOS + ' 枚です。');
      }
      render(); return;
    }
    if (action !== 'find') return;
    media.busy = 'find';
    const seq = ++articleMediaSeq;
    render();
    try {
      await findDraftPhotos(text, media, () => seq === articleMediaSeq && articleMedia === media);
    } catch (e) {
      media.note = L3('暂时无法查找，请稍后重试。', 'Search unavailable. Try later.', '検索できません。後ほど再試行してください。');
    } finally {
      media.busy = '';
      if (brain()) brain().readGrokQuota().then((q) => { if (q) grokQuota = q; }).catch(() => {});
      render();
      requestAnimationFrame(() => {
        const el = root && root.querySelector('.cp-media');
        if (el) el.scrollIntoView({ block: 'nearest' });
      });
    }
  }
  function clearArticleMedia() {
    articleMediaSeq++;
    (articleMedia.photos || []).forEach((p) => { if (p && String(p.url || '').indexOf('blob:') === 0) { try { URL.revokeObjectURL(p.url); } catch (e) {} } });
    articleMedia = { photos: [], pictures: [], picture: null, busy: '', note: '' };
  }
  const PHOTO_CHECK_SVG = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.2 6.3 4.8 8.9 9.8 3.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; // 原版 view.js:3228
  // 原版 view.js:3199-3284 renderMediaTools/renderPhotoRail/
  // renderDraftMedia：只保留 find 工具（seek），busy 态 cp-spell seek
  // 场景、候选轨/勾选/已选行/限额提示结构与文案原样。
  function renderArticleMedia() {
    const core = draftPhotoCore();
    if (!core) return '';
    const opts = draftMediaOptions();
    if (!opts.grok) return '';
    const media = articleMedia;
    const spirit = Sprite.draftSpirit ? Sprite.draftSpirit() : '';
    const tools = media.busy
      ? '<div class="cp-spell seek" role="status"><span class="cp-spell-scene" aria-hidden="true"><i></i><i></i><i></i>' + spirit + '<b>✦</b><b>✦</b><b>✦</b></span><span>' +
        esc(L3('正在找图…', 'Searching X…', '画像を検索中…')) + '<small>Grok</small></span></div>'
      : '<div class="cp-media-tools"><button type="button" class="cp-magic-tool seek" title="' +
        esc(L3('在 X 原帖中查找相关图片', 'Find related photos in X posts', 'X の原帖で関連画像を探す')) +
        '" data-act="media-find">' + spirit + '<span>' + esc(L3('找图片素材', 'Find images', '画像素材を探す')) + '<small>Grok</small></span></button></div>';
    const photos = media.photos || [];
    let rail = '';
    if (photos.length || media.busy) {
      const selected = core.selectedDraftPhotos(media);
      const max = core.MAX_DRAFT_PHOTOS;
      const atLimit = selected.length >= max;
      const tiles = photos.map((item, i) => {
        const isSelected = selected.indexOf(item) >= 0;
        const label = item.source ? L3('原图', 'X', '原図') : 'AI';
        const limitAttr = !isSelected && atLimit ? ' data-limit="1" title="' + esc(L3('最多选 ' + max + ' 张', 'Up to ' + max + ' images', '最大 ' + max + ' 枚')) + '"' : '';
        return '<div class="cp-candidate"><button type="button" class="cp-gallery-item" data-act="media-preview" data-v="' + i + '" data-post="' + esc((item.source && item.source.url) || '') +
          '" data-name="' + esc((item.file && item.file.name) || '') + '" aria-label="' + esc(L3('放大查看', 'Preview', '拡大表示') + ' ' + (i + 1)) + '">' +
          '<img src="' + esc(C.safeHttpsUrl(item.url)) + '" alt="' + esc((item.source && item.source.summary) || L3('生成的配图', 'Generated image', '生成画像')) + '">' +
          '<span>' + esc(label) + '</span></button>' +
          '<button type="button" class="cp-photo-pick" data-act="media-select" data-v="' + i + '" aria-label="' + esc(L3('勾选图片', 'Select image', '画像を選択') + ' ' + (i + 1)) +
          '" aria-pressed="' + isSelected + '"' + limitAttr + (media.busy ? ' disabled' : '') + '>' + (isSelected ? PHOTO_CHECK_SVG : '') + '</button></div>';
      }).join('');
      const photo = selected[selected.length - 1];
      const multi = selected.length > 1;
      rail = '<div class="cp-gallery cp-choices"><div class="cp-rail">' + (media.busy ? tools : '') + tiles + '</div>' +
        (photo ? '<div class="cp-photo-actions"><span class="cp-photo-count">' +
          esc(L3('已选 ' + selected.length + '/' + max, selected.length + '/' + max, '選択済み ' + selected.length + '/' + max)) + '</span>' +
          (photo.source ? '<a href="' + esc(photo.source.url) + '" target="_blank" rel="noopener noreferrer">' + esc(L3('查看原帖 ↗', 'View post ↗', '原帖を見る ↗')) + '</a>'
            : (!multi ? '<span>' + esc(L3('AI 配图', 'AI image', 'AI 画像')) + '</span>' : '')) +
          (multi
            ? '<button type="button" class="cp-photo-end" data-act="media-clear"' + (media.busy ? ' disabled' : '') + '>' + esc(L3('取消全选', 'Clear all', '全選択解除')) + '</button>'
            : '<a class="cp-photo-end" download="' + esc((photo.file && photo.file.name) || '') + '" href="' + esc(/^blob:/.test(photo.url || '') ? photo.url : C.safeHttpsUrl(photo.url)) + '">' + esc(L3('下载', 'Download', 'ダウンロード')) + '</a>' +
              '<button type="button" data-act="media-remove" data-v="' + photos.indexOf(photo) + '"' + (media.busy ? ' disabled' : '') + '>' + esc(L3('移除', 'Remove', '削除')) + '</button>') +
          '</div>' : '') + '</div>';
    }
    return '<section class="cp-media">' + rail +
      (opts.limited ? '<div class="cp-image-limit" role="status">' + esc(L3('Grok 额度不足，可等待额度重置。', 'Grok limit reached. Wait for quota reset.', 'Grok 枠不足。リセットをお待ちください。')) + '</div>' : '') +
      (media.busy ? '' : tools) +
      (media.note ? '<div role="status">' + esc(media.note) + '</div>' : '') + '</section>';
  }
  // 候选图灯箱（原版 gallery.js showImage：同 rail 全部候选 ‹ n/N ›、
  // 查看原帖随 tile 切）；复用选题画廊 openGalleryItems，thumb 用 remote
  // https 原图（blob: 过不了 safeHttpsUrl）。
  function openArticleMediaGallery(v) {
    const items = (articleMedia.photos || []).map((p) => ({
      thumb: p.remote || p.url, url: (p.source && p.source.url) || '', hasVideo: false, note: '',
    }));
    openGalleryItems(items, Number(v) || 0);
  }
  function savePersonaPreset(val) {
    try {
      chrome.storage.local.get('xam_ai_sprite_state_v1', (r) => {
        const getErr = chrome.runtime && chrome.runtime.lastError;
        if (getErr) { showFlash(t('保存失败，请重试')); return; } // 读失败禁止整包写回
        const st = Object.assign({}, (r && r.xam_ai_sprite_state_v1) || {}, { persona: val });
        chrome.storage.local.set({ xam_ai_sprite_state_v1: st }, () => {
          const setErr = chrome.runtime && chrome.runtime.lastError;
          showFlash(setErr ? t('保存失败，请重试') : t('已保存为默认写法'));
        });
      });
    } catch (e) { showFlash(t('保存失败，请重试')); }
  }
  function copyInsight(v) {
    const at = String(v).lastIndexOf(':');
    const ins = bmInsight[String(v).slice(at + 1)];
    if (!ins || ins === 'loading') return;
    const text = [['hook', t('开头钩子')], ['why', t('爆点归因')], ['formula', t('结构公式')], ['reuse', t('可复用切入')]]
      .filter(([k]) => ins[k]).map(([k, lb]) => lb + '：' + ins[k]).join('\n');
    if (!text) return;
    try { navigator.clipboard.writeText(text).then(() => showFlash(L3('已复制爆款拆解', 'Breakdown copied', '分解をコピーしました')) /* 商店版 main.js:8499 */, () => showFlash(t('复制失败，请手动选中复制'))); }
    catch (e) { showFlash(t('复制失败，请手动选中复制')); }
  }

  /* 技能包 zip 安全校验（商店版 0.1.26 src/core/writing-pack.js unzip/read
   * 移植）：单盘、无注释 EOCD 恰在文件尾、条目 1..64、中央目录与 EOCD
   * 严丝合缝；路径无控制符/反斜杠/冒号/点段/绝对/双斜杠、名 <260 字节、
   * 不重名、非符号链接、未加密、方法仅 stored/deflate、本地头与中央目录
   * 方法/标志/文件名一致、数据区在中央目录之前、单文档 ≤131072、总
   * ≤524288、只收 .md/.txt、解压精确产出声明大小、CRC32 与严格 UTF-8
   * 校验。任一不合抛 Error(code)：size/risk/format，绝不部分导入。 */
  async function unzipTextEntries(file) {
    const demand = (ok, code) => { if (!ok) throw new Error(code || 'format'); };
    demand(file.size > 0 && file.size <= 4194304, 'size');
    const bytes = new Uint8Array(await file.arrayBuffer());
    demand(bytes.length === file.size, 'format');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u16 = (i) => view.getUint16(i, true);
    const u32 = (i) => view.getUint32(i, true);
    const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);
    const checksum = (buf) => {
      let crc = -1;
      for (const v of buf) {
        crc ^= v;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
      return (crc ^ -1) >>> 0;
    };
    const inflate = async (b, n) => {
      demand(typeof DecompressionStream !== 'undefined', 'format');
      const out = new Uint8Array(n);
      const reader = new Blob([b]).stream()
        .pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      let pos = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (pos + value.length > n) { await reader.cancel(); throw new Error('size'); }
        out.set(value, pos);
        pos += value.length;
      }
      demand(pos === n);
      return out;
    };
    const end = bytes.length - 22;
    demand(end >= 0 && u32(end) === 0x06054b50 && !u32(end + 4) && !u16(end + 20));
    const count = u16(end + 10);
    let pos = u32(end + 16);
    let total = 0;
    const start = pos;
    const docs = new Map();
    demand(count > 0 && count <= 64 && count === u16(end + 8) && pos + u32(end + 12) === end, 'size');
    for (let i = 0; i < count; i++) {
      demand(pos + 46 <= end && u32(pos) === 0x02014b50);
      const flags = u16(pos + 8);
      const method = u16(pos + 10);
      const len = u32(pos + 20);
      const size = u32(pos + 24);
      const n = u16(pos + 28);
      const offset = u32(pos + 42);
      const crc = u32(pos + 16);
      demand(pos + 46 + n + u16(pos + 30) + u16(pos + 32) <= end);
      const path = decode(bytes.slice(pos + 46, pos + 46 + n));
      demand(!/[\x00-\x1f\\:]|(^|\/)\.|^\/|\/\//.test(path) && !docs.has(path) && n < 260, 'risk');
      demand(u32(pos + 38) >>> 28 !== 10 && !(flags & 1) && [0, 8].includes(method), 'risk');
      demand(offset + 30 + n <= start &&
        u32(offset) === 0x04034b50 &&
        u16(offset + 8) === method &&
        u16(offset + 6) === flags &&
        u16(offset + 26) === n);
      demand(decode(bytes.slice(offset + 30, offset + 30 + n)) === path);
      const from = offset + 30 + n + u16(offset + 28);
      total += size;
      demand(size <= 131072 && total <= 524288 && from + len <= start, 'size');
      pos += 46 + n + u16(pos + 30) + u16(pos + 32);
      if (path.endsWith('/') && !size) continue;
      demand(/\.(md|txt)$/i.test(path), 'risk');
      const compressed = bytes.subarray(from, from + len);
      const content = method === 8 ? await inflate(compressed, size) : compressed;
      demand(content.length === size && checksum(content) === crc);
      docs.set(path, decode(content));
    }
    const main = [...docs.keys()].filter((k) => /^(?:[^/]+\/)?SKILL\.md$/i.test(k));
    demand(pos === end && main.length === 1);
    const prefix = main[0].slice(0, -8);
    demand([...docs.keys()].every((k) => k.startsWith(prefix) &&
      (k === main[0] || !/\/?skill\.md$/i.test(k))), 'risk');
    return [...docs.entries()].map(([name, text]) => ({ name, text }));
  }
  async function importSkillFile(file) {
    try {
      let parsed;
      // 原版 read 上限：文件 1..4194304 字节，单 md ≤131072 字节
      if (!(file.size > 0 && file.size <= 4194304)) throw new Error('size');
      if (/\.zip$/i.test(file.name)) parsed = C.parseSkillZipEntries(await unzipTextEntries(file));
      else if (/\.(md|txt)$/i.test(file.name)) {
        if (file.size > 131072) throw new Error('size');
        parsed = C.parseSkillText(
          new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
      } else throw new Error('format');
      if (!parsed.ok) {
        skillImportMsg = skillImportErrorText(parsed.error);
        render(); return;
      }
      skillImportMsg = '';
      openSkillPreview('import', parsed.title || '', parsed.rules, parsed); // 文件导入同样先预览、确认后装配
      return;
    } catch (e) {
      skillImportMsg = skillImportErrorText(e && e.message === 'size' ? 'size' : 'format');
    }
    render();
  }
  function runCompareTrial() {
    const topic = (($('xwbCompareTopic') || {}).value || '').trim();
    if (!topic) { showFlash(L3('先填一个选题', 'Enter a topic first' /* 商店版 studio-actions.js:303 */, 'まずトピックを入力してください')); return; }
    compareOut = { a: t('写作中…'), b: '' }; render();
    aiCast(C.buildCompareTrialPrompt(topic, { lang: lang(), skills: studioLib ? C.effectiveSkills(studioLib) : [], profile: studioLib ? studioLib.profile : null }), (ok, out) => {
      compareOut = ok && out ? C.parseCompareTrial(out) : { a: t('生成未完成，请检查 AI 设置后重试'), b: '' }; render();
    });
  }
  function saveCompare(which) {
    if (!compareOut || !compareOut[which]) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const r = C.libraryAdd(studioLib, 'draft', { title: compareOut[which].slice(0, 60), text: compareOut[which], source: 'compare-' + which }, Date.now());
    studioLib = r.lib; persistStudio((ok) => { if (ok) showFlash(t('文章已存入草稿箱')); }); render();
  }
  function runContrast() {
    const pair = C.pickContrastPair(myPosts);
    if (!pair) { showFlash(t('暂无足够数据')); return; }
    contrastOut = t('写作中…'); render();
    aiCast(C.buildContrastPrompt(pair, lang()), (ok, out) => { contrastOut = ok && out ? (window.XAM&&window.XAM.Text?window.XAM.Text.cleanAiText(out):out.trim()) : t('生成未完成，请检查 AI 设置后重试'); render(); });
  }
  function resetLearningUi() {
    if (!resetArm) { resetArm = true; render(); return; }
    resetArm = false;
    const r = C.resetLearning(studioLib); studioLib = r.lib; persistStudio();
    showFlash(L3('已重置学习记录，分身设定、技能和作品都已保留', 'Learning history reset. Preferences, skills and work are unchanged' /* 商店版 studio-actions.js:258 */, '学習記録をリセットしました。設定・スキル・作品は保持されます')); render();
  }
  function saveNamedPersonaUi() {
    const name = (($('xwbPersonaName') || {}).value || '').trim();
    if (!name) { showFlash(t('先给分身起个名字')); return; }
    if (['我的风格', 'my voice'].indexOf(name.toLowerCase()) >= 0) { showFlash(L3('请换一个分身名称', 'Choose a different name' /* 商店版 studio-actions.js:198 */, '別の分身名にしてください')); return; }
    const r = C.saveNamedPersona(studioLib, name, personaLookSel, studioLib ? studioLib.profile : null);
    studioLib = r.lib; persistStudio((ok) => { if (ok) showFlash(t('命名分身已保存')); }); render();
  }
  /* 切分身卡（原版选分身 D.card+studio.active）：草稿/选题/作品/技能/
   * 设定/学习信号随卡隔离。切前把未落盘的文章输入存回当前卡，防串卡；
   * 切后清掉上一卡的未保存输入与文章 workId，渲染时从目标卡恢复。 */
  function switchStudioCardUi(cardId) {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    if (studioLib.activeCard === cardId) return false;
    clearTimeout(articleSaveTimer);
    const topic = (($('xwbArticleTopic') || {}).value || studioDraftInputs.xwbArticleTopic || '').trim();
    const text = ($('xwbArticleMaterial') || {}).value || studioDraftInputs.xwbArticleMaterial || '';
    if (articleWorkId && (topic || text.trim())) {
      const r = C.articleDraftUpsert(studioLib, { id: articleWorkId, topic, text }, Date.now());
      if (r.ok) studioLib = r.lib;
    }
    const r = C.switchStudioCard(studioLib, cardId, Date.now());
    if (!r.ok) return false;
    studioLib = r.lib;
    activePersona = cardId.indexOf('persona:') === 0 ? cardId.slice(8) : '';
    const per = activePersona ? studioLib.personas.find((x) => x.name === activePersona) : null;
    if (per) personaLookSel = per.look;
    ['xwbProfAudience', 'xwbProfTone', 'xwbProfMethod', 'xwbProfExtra', 'xwbArticleTopic', 'xwbArticleMaterial'].forEach((id) => { delete studioDraftInputs[id]; });
    articleWorkId = ''; articleProposalText = ''; articleOut = ''; skillPreview = null; resetArm = false; studioQuery = ''; clearArticleMedia(); // 切卡清配图候选（原版 clearDraftMedia revoke blob）
    persistStudio();
    return true;
  }
  function applyNamedPersona(name) {
    const per = studioLib && studioLib.personas.find((x) => x.name === name);
    if (!per) return;
    switchStudioCardUi('persona:' + name);
    personaLookSel = per.look;
    showFlash(t('已切换分身')); render();
  }
  function linkPublishedUi(id) {
    const inp = $('xwbLinkUrl'); const url = inp ? inp.value.trim() : '';
    // 商店版 studio-actions.js:372-375：链接可解析但本人已同步帖里找不到
    // （或为回复）→ 先同步提示；链接本身无效才走粘贴提示
    const linkSid = C.statusIdFromUrl ? C.statusIdFromUrl(url) : '';
    if (linkSid && !(myPosts || []).some((p) => String(p.id) === String(linkSid) && p.kind !== 'reply' && !p.isReply)) {
      showFlash(L3('找不到这条本人帖子，请先同步 X 发帖数据', 'Sync your own posts first, then check the link' /* 商店版 studio-actions.js:375 */, 'この投稿が見つかりません。先に X の投稿データを同期してください')); return;
    }
    const r = C.linkPublished(studioLib, studioKind, id, url);
    if (!r.ok) { showFlash(t(r.error === 'already-linked' ? '这条帖子已关联过' : '请粘贴已发布帖子的链接')); return; }
    studioLib = r.lib; persistStudio((ok) => { if (ok) showFlash(t('已关联发帖')); }); render();
  }
  function recordAdoptionUi(id) {
    const it = (studioLib && studioLib[studioKind] || []).find((x) => x.id === id);
    if (!it) return;
    const r = C.recordAdoption(studioLib, { text: it.text || it.title, voiceHandle: it.voiceHandle || '', mediaKind: it.mediaKind || '', linkedUrl: it.linkedUrl || '' }, Date.now());
    studioLib = r.lib; persistStudio((ok) => { if (ok) showFlash(t('已记录采纳，曝光回流后统计')); }); render();
  }
  function renderStudio() {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    if (!articleWorkId) { const ad = (studioLib.draft || []).find((x) => x.mode === 'article'); if (ad) { articleWorkId = ad.id; if (studioDraftInputs.xwbArticleTopic == null) studioDraftInputs.xwbArticleTopic = ad.topic || ad.title || ''; if (studioDraftInputs.xwbArticleMaterial == null) studioDraftInputs.xwbArticleMaterial = ad.text || ''; } }
    const lib = studioLib;
    const kinds = [['topic', t('选题库')], ['draft', t('草稿箱')], ['work', t('已发布')]];
    let items = C.librarySearch(lib, studioKind, studioQuery);
    if (studioKind === 'work' && !items.length && !studioQuery) {
      items = (myPosts || []).slice().sort((a, b) => C.num(b.views) - C.num(a.views)).slice(0, 20).map((x) => ({
        id: 'work-' + x.id, title: x.text || '', text: x.text || '', authorHandle: x.authorHandle || '', url: x.url || '', views: x.views, at: x.createdAt, source: 'sync'
      }));
    }
    const emptyText = studioQuery ? t('没找到匹配的内容，换个关键词试试')
      : studioKind === 'topic' ? t('在热点里点「加入选题」，感兴趣的选题就会收集到这里')
        : studioKind === 'draft' ? t('点「写一条」开始创作，草稿会自动保存在这里')
          : t('发帖后同步数据，就能在这里看到已发布的作品');
    const week = C.learningWeek(lib, Date.now());
    const wd = [t('日'), t('一'), t('二'), t('三'), t('四'), t('五'), t('六')];
    // 学习日历可点：点某天看当天选题/草稿/已发明细（默认今天）
    const selDay = week.some((d) => d.key === studioDay) ? studioDay : week[week.length - 1].key;
    const weekHtml = '<div class="xwb-studio-week">' + week.map((d) =>
      '<button type="button" class="' + (d.today ? 'today' : '') + (d.count ? ' has' : '') + (!learnHistoryOpen && d.key === selDay ? ' sel' : '') +
      '" data-act="learn-day" data-v="' + esc(d.key) + '" aria-pressed="' + (!learnHistoryOpen && d.key === selDay) + '"' + (d.today ? ' aria-current="date"' : '') +
      '" aria-label="' + esc(d.key + ' ' + L3('周' + wd[d.weekday], wd[d.weekday], wd[d.weekday] + '曜')) + '" title="' + esc(d.key + (d.count ? ' · ' + d.count : '')) + '"><i>' + wd[d.weekday] + '</i><b>' + Number(d.key.slice(-2)) + '</b></button>').join('') + '</div>'; // 商店版 studio-view.js:130-140 星期+日期数、今日 aria-current（当日条数移 title）
    const dayDetail = C.learningDayDetail(lib, selDay);
    const daySec = (label, list) => list.length
      ? '<div class="xwb-learn-sec"><b>' + esc(label) + ' ' + list.length + '</b>' + list.map((it) =>
        '<div class="xwb-learn-row"><span>' + esc(it.title || String(it.text || '').slice(0, 80)) + '</span><time>' +
        esc(new Date(it.at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : lang(), { hour: '2-digit', minute: '2-digit' })) + '</time></div>').join('') + '</div>'
      : '';
    // 商店版 studio-view.js:124-149：展开全部记录时列表换全量历史（类型 · 日期 时间 + 正文 + 移除），
    // 空态走 history 文案；收起回当天明细。切换钮 aria-expanded + ›/‹ 方向字形照原版。
    const learnKindLb = (k) => k === 'save' ? L3('加入选题', 'Added to Topics' /* 商店版 studio-view.js:121 labels */, 'ネタ追加') : t({ read: '拆解', draft: '起草', adopt: '采用', publish: '已发布', less: '少看' }[k] || k);
    const learnToggle = '<button type="button" class="xwb-chip-xs" data-act="learn-history" aria-expanded="' + learnHistoryOpen + '">' +
      esc(learnHistoryOpen ? L3('返回当天', 'Back to day', '当日に戻る') : L3('查看全部记录', 'View all activity', 'すべての記録を見る')) +
      '<span aria-hidden="true">' + (learnHistoryOpen ? '‹' : '›') + '</span></button>';
    const allSignals = (lib.signals || []).filter((sg) => sg && sg.id).slice().sort((a, b) => b.at - a.at);
    const historyHtml = '<div class="xwb-learn-detail">' + (allSignals.length
      ? '<div class="xwb-learn-sec"><b>' + t('学习记录') + ' ' + allSignals.length + '</b>' + allSignals.map((sg) => {
          const dt = new Date(sg.at);
          const when = dt.toLocaleDateString(lang() === 'zh' ? 'zh-CN' : lang(), { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
            dt.toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : lang(), { hour: '2-digit', minute: '2-digit' });
          return '<div class="xwb-learn-row"><span>' + esc(learnKindLb(sg.kind) + ' · ' + when + ' · ' + String(sg.text || '')) + '</span>' +
            '<button type="button" data-act="learn-forget" data-v="' + esc(sg.id + ':' + sg.kind) + '">' + t('移除') + '</button></div>';
        }).join('') + '</div>'
      : '<p class="xwb-learn-empty">' + esc(L3('还没有学习记录', 'No activity yet', 'まだ学習記録がありません')) + '</p>') + learnToggle +
      // 商店版 studio-view.js:147-149：展开全部记录时重置钮在此区（确认说明+两段确认，与写作偏好区共用 resetArm）
      (allSignals.length ? (resetArm ? '<p class="xwb-studio-note">' + esc(L3('只清除学习记录，保留分身设定、技能和作品', 'Only learning history will be cleared. Your preferences, skill and work will stay', '学習記録のみ消去し、分身設定・スキル・作品は保持されます')) + '</p>' : '') +
        '<button type="button" class="xwb-chip-xs" data-act="learn-reset">' + esc(resetArm ? L3('确认重置', 'Confirm reset', 'リセットを確認') : L3('重置学习记录', 'Reset learning history', '学習記録をリセット')) + '</button>' : '') + '</div>';
    const dayHtml = learnHistoryOpen ? historyHtml : '<div class="xwb-learn-detail"><div class="xwb-learn-h"><b>' + esc(selDay.slice(5).replace('-', '.')) + ' · ' + t('当天明细') + '</b>' +
      (dayDetail.signalCount > dayDetail.total
        ? '<span>' + t('当日动作') + ' ' + dayDetail.signalCount + ' · ' + t('现存条目') + ' ' + dayDetail.total + '</span>' : '') + '</div>' +
      (dayDetail.signals && dayDetail.signals.length ? '<div class="xwb-learn-sec"><b>' + t('学习记录') + ' ' + dayDetail.signals.length + '</b>' + dayDetail.signals.map((sg) =>
        '<div class="xwb-learn-row"><span>' + esc(learnKindLb(sg.kind) + ' · ' + String(sg.text || '').slice(0, 80)) + '</span><button type="button" data-act="learn-forget" data-v="' + esc(sg.id + ':' + sg.kind) + '">' + t('移除') + '</button></div>').join('') + '</div>' : '') +
      (dayDetail.total
        ? daySec(t('选题库'), dayDetail.topic) + daySec(t('草稿箱'), dayDetail.draft) + daySec(t('已发布'), dayDetail.work)
        : (dayDetail.signals && dayDetail.signals.length ? '' : '<p class="xwb-learn-empty">' + esc((lib.signals || []).length
            ? L3('这一天还没有学习记录', 'No activity that day', 'この日の学習記録はありません') /* 商店版 studio-view.js:135 */
            : L3('还没有学习记录', 'No activity yet', 'まだ学習記録がありません') /* 商店版 studio-view.js:42 无任何记录走 history 空态 */) + '</p>')) + learnToggle + '</div>'; // 商店版 studio-view.js:133-135 空态分流，有信号不显空态
    // 商店版 studio-view.js:248 writeLabel：选题「开始写」、草稿「继续写」
    const libBtns = (it) => '<span class="xwb-libbtns"><button type="button" data-act="lib-write" data-v="' + esc(it.id) + '">' + esc(studioKind === 'topic' ? L3('开始写', 'Start writing', '書き始める') : studioKind === 'draft' ? L3('继续写', 'Continue', '続きを書く') : t('写一条')) + '</button>' +
      '<button type="button" data-act="lib-link" data-v="' + esc(it.id) + '">' + t(it.linkedId ? '已关联' : '关联发帖') + '</button>' +
      '<button type="button" data-act="adopt-record" data-v="' + esc(it.id) + '">' + t('记录采纳') + '</button>' +
      '<button type="button" data-act="lib-remove" data-v="' + esc(it.id) + '" aria-label="' + esc(libRemoveArm === it.id ? L3('确认移除', 'Confirm', '削除を確認') : t('移除')) + '">' + (libRemoveArm === it.id ? esc(L3('确认移除', 'Confirm', '削除を確認')) : ic('trash')) + '</button></span>'; // 商店版 studio-view.js:247
    // 选题完整帖子卡：作者/正文全文/媒体/指标/操作；指标只显示真实存下的，缺失不编
    const topicCard = (it) => {
      const ava = it.avatar && C.safeHttpsUrl(it.avatar)
        ? '<img class="xwb-topic-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(it.avatar)) + '" alt="">'
        : '<span class="xwb-topic-ava fb">' + esc(C.firstGrapheme(it.authorName || it.authorHandle || '?').toUpperCase()) + '</span>';
      const metrics = [[it.views, t('次曝光')], [it.likes, t('赞')], [it.reposts, t('转发')], [it.replies, t('回复')], [it.bookmarks, t('收藏')]]
        .filter(([v]) => C.num(v) > 0)
        .map(([v, lb]) => '<span><b>' + C.count(v, lang()) + '</b> ' + esc(lb) + '</span>').join('');
      // 媒体预览（原版 view.js:3939-3986 renderMediaBlock 移植适配）：mediaItems
      // ≤4 项横向画廊，video/gif 带播放钮+GIF/mm:ss 角标（fmtMediaDur
      // view.js:3854-3862、radar.js:275-284），无 url 的视频留占位；
      // 无 items 但 media=image 出图文 chip（view.js:3983-3985）。
      const mediaItems = (Array.isArray(it.mediaItems) ? it.mediaItems : [])
        .filter((m) => m && (C.safeHttpsUrl(m.url) || m.type === 'video' || m.type === 'gif'));
      const fmtDur = (ms) => { const v = Number(ms); if (!Number.isFinite(v) || v <= 0) return ''; const sec = Math.max(1, Math.round(v / 1000)); const h = Math.floor(sec / 3600), mn = Math.floor((sec % 3600) / 60), sc = sec % 60; const pad = (n) => String(n).padStart(2, '0'); return h > 0 ? h + ':' + pad(mn) + ':' + pad(sc) : pad(mn) + ':' + pad(sc); };
      const postUrl = C.safeHttpsUrl(it.url);
      // tile 口径照原版 view.js:3962-3976：图片 button 点开灯箱（gallery.js
      // :170-175 tile.matches('button') 才 showImage）、视频/gif 链原帖、
      // 无原帖视频留 div；pager 照 view.js:3224-3226 renderPhotoPager
      // （count>3 才出，‹ 1/n ›，步进/滚动更新见 gallery.js:143-175）。
      const pager = mediaItems.length > 3
        ? '<div class="xwb-topic-pager"><button type="button" data-act="topic-gallery-step" data-v="-1" disabled aria-label="' + esc(t('上一项')) + '">‹</button><span>1 / ' + mediaItems.length + '</span><button type="button" data-act="topic-gallery-step" data-v="1" aria-label="' + esc(t('下一项')) + '">›</button></div>' : '';
      const thumb = mediaItems.length
        ? '<div class="xwb-topic-gallery" data-post="' + esc(postUrl) + '"><div class="xwb-topic-rail">' + mediaItems.map((m, i) => {
            const video = m.type === 'video' || m.type === 'gif';
            const badge = m.type === 'gif' ? 'GIF' : (fmtDur(m.durationMs) || t('视频'));
            const poster = C.safeHttpsUrl(m.url)
              ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(thumbUrl(C.safeHttpsUrl(m.url))) + '" alt="">'
              : '<span class="xwb-topic-media-ph"></span>';
            const cls = 'xwb-topic-gallery-item' + (video ? ' is-video' : '');
            const label = esc(t(video ? '打开原帖看视频' : '查看大图')) + ' ' + (i + 1) + ' / ' + mediaItems.length;
            if (!video) return '<button type="button" class="' + cls + '" data-act="topic-gallery-open" data-v="' + esc(it.id) + ':' + i + '" aria-label="' + label + '">' + poster + '</button>';
            const inner = poster + '<i class="xwb-topic-play" aria-hidden="true">' + ic('play') + '</i><em class="xwb-media-badge sm">' + esc(badge) + '</em>';
            return postUrl
              ? '<a class="' + cls + '" href="' + esc(postUrl) + '" target="_blank" rel="noopener noreferrer" aria-label="' + label + '">' + inner + '</a>'
              : '<div class="' + cls + '" aria-label="' + label + '">' + inner + '</div>';
          }).join('') + '</div>' + pager + '</div>'
        : (it.media === 'image' ? '<span class="xwb-topic-media-chip">' + esc(t('图')) + '</span>' : '');
      const when = it.postedAt ? C.ago(it.postedAt, Date.now(), lang()) : C.ago(it.at, Date.now(), lang());
      return '<article class="xwb-topic-card"><header class="xwb-topic-head">' + ava +
        // 商店版 view.js:3924-3937 作者行同口径：无名显 @handle 且不重复，皆无显未知作者
        '<span class="xwb-topic-author" title="' + esc(it.authorName && it.authorHandle ? it.authorName + ' @' + it.authorHandle : it.authorHandle ? '@' + it.authorHandle : (it.authorName || L3('未知作者', 'Unknown author', '不明な作者'))) + '"><b>' + esc(it.authorName || (it.authorHandle ? '@' + it.authorHandle : L3('未知作者', 'Unknown author', '不明な作者'))) + '</b>' +
        '<span>' + (it.authorName && it.authorHandle ? '@' + esc(it.authorHandle) + ' · ' : '') + esc(when) + '</span></span>' +
        (it.isArticle ? '<span class="xwb-src-art-badge">' + esc(t('长文')) + '</span>' : '') +
        (it.url && C.safeHttpsUrl(it.url) ? '<a class="xwb-post-original" href="' + esc(C.safeHttpsUrl(it.url)) + '" target="_blank" rel="noopener noreferrer">' + t('查看原帖') + ' ↗</a>' : '') +
        '</header><p class="xwb-topic-text">' + esc(it.text || it.title || '') + '</p>' + thumb +
        '<div class="xwb-topic-metrics">' + (metrics || '<span>' + t('指标待同步') + '</span>') + '</div>' +
        '<footer class="xwb-topic-foot">' + libBtns(it) + '</footer></article>';
    };
    const listHtml = items.length ? items.map((it) => studioKind === 'topic' ? topicCard(it) :
      '<div class="xwb-librow"><div class="xwb-libmain"><b>' + esc(String(it.title || it.text || '').slice(0, 145)) + '</b>' + // 商店版 studio-view.js:263 label 截 145 字
      '<span>' + (it.authorHandle ? '@' + esc(it.authorHandle) + ' · ' : '') + C.ago(it.at, Date.now(), lang()) +
      (it.views ? ' · ' + C.count(it.views, lang()) + ' ' + t('次曝光') : '') + '</span></div>' +
      (it.url && /^https:\/\/(?:www\.)?x\.com\//.test(it.url) ? '<a class="xwb-post-original" href="' + esc(C.safeHttpsUrl(it.url)) + '" target="_blank" rel="noopener noreferrer">' + t('查看原帖') + ' ↗</a>' : '') + // 商店版 studio-view.js:264-266
      libBtns(it) + '</div>').join('')
      : '<div class="xwb-studio-empty"><span class="xwb-studio-scholar" aria-hidden="true">' + (Sprite.draftSpirit ? Sprite.draftSpirit() : (Sprite.SCHOLAR_MASCOT_SVG || '')) + '</span><p>' + esc(emptyText) + '</p>' +
        (studioKind === 'topic' && !studioQuery ? '<button type="button" class="xwb-studio-gohot" data-act="studio-goto-hot">' + esc(t('去热点找选题')) + '</button>' : '') + '</div>';
    const skillsHtml = C.WRITING_SKILLS.map((sk) =>
      '<button type="button" class="xwb-chip' + (lib.skills.indexOf(sk.id) >= 0 ? ' on' : '') + '" data-act="skill-toggle" data-v="' + sk.id + '" aria-pressed="' + (lib.skills.indexOf(sk.id) >= 0) + '" title="' + esc(t(sk.rule)) + '">' + esc(t(sk.label)) + '</button>').join('') +
      lib.skills.filter((x) => !C.WRITING_SKILLS.some((sk) => sk.id === x)).map((x) =>
        '<button type="button" class="xwb-chip on" data-act="skill-toggle" data-v="' + esc(x) + '" aria-pressed="true" title="' + esc(x) + '">' + esc(x.slice(0, 14)) + '</button>').join('');
    // 分身选择器悬浮菜单（商店版 studio-view picker/voiceMenu：我的分身/对标博主
    // 两组、技能详情、草稿数、已停用标、选中勾、新建/添加入口；悬浮开合见 bindBody）
    const picker = C.voicePickerModel(lib, benchmarks, voiceSel, activePersona);
    const voiceRow = (x) => '<button type="button" class="xwb-voice-row" data-act="studio-voice" data-v="' + esc(x.id) + '" aria-pressed="' + !!x.selected + '" title="' + esc((x.name || t('我的风格')) + ' · ' + x.detail + (x.off ? ' · ' + t('已停用') : '')) + '">' + // 商店版 studio-view.js:303 title 带已停用后缀
      (x.handle ? (x.avatar && C.safeHttpsUrl(x.avatar) ? '<img class="xwb-voice-ava" loading="lazy" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '<span class="xwb-voice-ava fb">' + esc(C.firstGrapheme(x.name || x.handle)) + '</span>')
        : '<span class="xwb-voice-ava spirit">' + C.voiceLookSvg(x.look || personaLookSel, 28) + '</span>') +
      '<span class="xwb-voice-copy"><b>' + esc(x.name || t('我的风格')) + '</b><small><span>' + esc(x.detail) + '</span>' + (x.off ? '<em>' + t('已停用') + '</em>' : '') + '</small></span>' +
      (x.drafts ? '<span class="xwb-voice-drafts">' + esc(L3(x.drafts + ' 篇草稿', x.drafts + (x.drafts === 1 ? ' draft' : ' drafts'), x.drafts + ' 件の下書き')) + '</span>' : '') + // 商店版 studio-view.js:307 英文单复数
      (x.selected ? '<span class="xwb-voice-chosen" aria-hidden="true">✓</span>' : '') + '</button>';
    const voiceMenu = voicePickerOpen ? '<div class="xwb-voice-menu" id="xwbVoiceMenu" role="dialog" aria-label="' + esc(t('选择写作分身')) + '">' +
      '<section><div class="xwb-voice-group"><b>' + t('我的分身') + '</b><button type="button" class="xwb-voice-add" data-act="studio-voice-add">' + t('新建分身') + '</button></div>' +
      picker.mine.map(voiceRow).join('') + '</section>' +
      '<section><div class="xwb-voice-group"><b>' + t('对标博主') + '</b><button type="button" class="xwb-voice-add" data-act="studio-voice-creator">' + t('添加博主') + '</button></div>' +
      (picker.creators.length ? picker.creators.map(voiceRow).join('') : '<div class="xwb-voice-hint">' + t('添加博主后，写稿时可以参考对方的风格') + '</div>') + '</section></div>' : '';
    const headHtml = '<div class="xwb-studio-head"><div class="xwb-voice-wrap">' +
      '<button type="button" id="xwbStudioVoice" class="xwb-studio-voice" data-act="studio-picker" aria-haspopup="dialog" aria-expanded="' + voicePickerOpen + '"' + (voicePickerOpen ? ' aria-controls="xwbVoiceMenu"' : '') +
      ' aria-label="' + esc((picker.current.name || t('我的风格')) + ' · ' + t('切换或新建分身')) + '">' +
      '<span class="xwb-voice-copy"><b>' + esc(picker.current.name || t('我的风格')) + ' ▾</b>' +
      (picker.current.handle && (picker.current.name || '').toLowerCase() !== '@' + picker.current.handle.toLowerCase() ? '<small>@' + esc(picker.current.handle) + '</small>' : '') + '</span></button>' +
      voiceMenu + '</div>' +
      '<button type="button" class="xwb-studio-write" data-act="studio-write">' + ic('tabStudio') + ' ' + esc(t('写一条')) + '</button></div>' +
      '<div class="xwb-studio-chips">' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'works' ? ' on' : '') + '" data-act="studio-screen" data-v="works" aria-pressed="' + (studioScreen === 'works') + '">' + esc(t('作品')) + '</button>' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'skills' ? ' on' : '') + '" data-act="studio-screen" data-v="skills" aria-pressed="' + (studioScreen === 'skills') + '">' + esc(t('装配技能')) + ' · ' + esc(lib.skillPack && lib.skillPack.disabled ? t('已停用') : lib.skills.length ? t('已装配') + ' ' + lib.skills.length : t('未装配')) + '</button>' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'profile' ? ' on' : '') + '" data-act="studio-screen" data-v="profile" aria-pressed="' + (studioScreen === 'profile') + '">' + esc(L3('写作偏好', 'Preferences' /* 商店版 studio-view.js:345 导航钮 */, '執筆の好み')) + '</button></div>';
    const worksHtml =
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + ic('calendar') + ' ' + t('学习日历') + '</b>' +
      // 商店版 studio-view.js:139-140：暂停时头行显「恢复学习」，否则参考说明（悬浮明细）
      (lib.paused ? '<button type="button" class="xwb-chip-xs" data-act="learn-pause">' + esc(L3('恢复学习', 'Resume', '学習を再開')) + '</button>'
        : '<span class="xwb-studio-note" title="' + esc(L3('参考选题库里的内容和已发布的作品', 'Learns from posts in Topics and your published work', 'トピックと投稿済み作品を参考にします')) + '">' + esc(L3('参考选题库和已发布作品', 'Topics & posts', 'トピックと投稿を参考')) + '</span>') + '</div>' + weekHtml + dayHtml + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-chips">' + kinds.map(([k, lb]) =>
        // 商店版 studio-view.js:241-246：计数只挂选题/草稿且为 0 不显，已发布无计数徽章
        '<button type="button" class="xwb-chip' + (studioKind === k ? ' on' : '') + '" data-act="lib-kind" data-v="' + k + '" aria-pressed="' + (studioKind === k) + '">' + lb + (k !== 'work' && lib[k].length ? ' ' + lib[k].length : '') + '</button>').join('') + '</div>' +
      // 商店版 studio-view.js:249：本区无条目不显搜索框（按未过滤条目数，搜空仍可改词）
      (lib[studioKind].length ? '<div class="xwb-libsearch"><input id="xwbLibQuery" type="search" placeholder="' + esc(t('搜索内容或作者')) + '" aria-label="' + esc(t('搜索内容或作者')) + '" value="' + esc(studioQuery) + '">' +
      '<button type="button" data-act="lib-search">' + ic('search') + ' ' + t('搜索') + '</button></div>' : '') +
      '<div class="xwb-libsearch"><input id="xwbLinkUrl" type="url" autocomplete="off" spellcheck="false" placeholder="' + esc(t('粘贴已发布帖子链接，再点条目「关联发帖」')) + '" aria-label="' + esc(t('粘贴已发布帖子链接，再点条目「关联发帖」')) + '"></div>' + listHtml +
      '<div class="xwb-libsearch"><input id="xwbLibNew" type="text" maxlength="160" placeholder="' + esc(t('手动记一个选题')) + '" aria-label="' + esc(t('手动记一个选题')) + '">' +
      '<button type="button" data-act="lib-add-manual">' + t('加入选题') + '</button></div></div>';
    const profHas = !!(lib.profile.audience || lib.profile.tone || lib.profile.method || lib.profile.extra);
    const profileHtml =
      '<div class="xwb-pcard" id="xwbProfileCard"><div class="xwb-pcard-h"><b>' + ic('audience') + ' ' + t('分身设定') + '</b>' +
      (profHas ? '<span class="xwb-prof-active">' + esc(t('已生效')) + '</span>' : '') + // 商店版 studio-view.js:98 有设定显已生效
      '<span class="xwb-studio-note">' + esc(L3('仅用于当前分身，写稿时会发给所选 AI', 'Only for this voice. Shared with your AI when drafting', '現在の分身のみ。執筆時に選択した AI へ送信') /* 商店版 studio-view.js:81 */) + '</span></div>' + // studio-view.js:86 范围说明
      '<label class="xwb-profrow"><span>' + ic('audience') + ' ' + t('写给谁') + '</span><input id="xwbProfAudience" maxlength="2500" placeholder="' + esc(t('例如，AI 工具新手')) + '" aria-label="' + esc(t('例如，AI 工具新手')) + '" value="' + esc(studioDraftInputs.xwbProfAudience != null ? studioDraftInputs.xwbProfAudience : lib.profile.audience) + '"></label>' +
      '<label class="xwb-profrow"><span>' + ic('tone') + ' ' + t('语气') + '</span><input id="xwbProfTone" maxlength="2500" placeholder="' + esc(t('例如，像朋友聊天')) + '" aria-label="' + esc(t('例如，像朋友聊天')) + '" value="' + esc(studioDraftInputs.xwbProfTone != null ? studioDraftInputs.xwbProfTone : lib.profile.tone) + '"></label>' +
      '<label class="xwb-profrow"><span>' + ic('style') + ' ' + t('写法') + '</span><input id="xwbProfMethod" maxlength="2500" placeholder="' + esc(t('例如，先讲踩坑，再给步骤')) + '" aria-label="' + esc(t('例如，先讲踩坑，再给步骤')) + '" value="' + esc(studioDraftInputs.xwbProfMethod != null ? studioDraftInputs.xwbProfMethod : lib.profile.method) + '"></label>' +
      // 商店版 studio-view.js:82-88 补充偏好 details（无三字段时默认展开）
      '<details class="xwb-prof-extra"' + (!(lib.profile.audience || lib.profile.tone || lib.profile.method) ? ' open' : '') + '><summary>' + esc(L3('补充偏好', 'Additional preferences', '追加の好み')) + '</summary>' /* 商店版 studio-view.js:104 */ +
      '<textarea id="xwbProfExtra" maxlength="2500" rows="3" aria-label="' + esc(L3('还有哪些写作习惯或禁忌？', 'Anything else to follow or avoid?', '他に執筆の習慣や禁止事項は？')) + '" placeholder="' + esc(L3('还有哪些写作习惯或禁忌？', 'Anything else to follow or avoid?', '他に執筆の習慣や禁止事項は？') /* 商店版 studio-view.js:79 */) + '">' + esc(studioDraftInputs.xwbProfExtra != null ? studioDraftInputs.xwbProfExtra : (lib.profile.extra || '')) + '</textarea></details>' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="profile-save">' + t('保存设定') + '</button></div></div>';
    // 装配预览：确认前只展示规则与影响（将新增/已装配/确认后总数），不改已装配；已装配技能点选可卸下
    const skillPreviewHtml = skillPreview ? (() => {
      const p = C.skillEquipPreview(lib.skills, skillPreview.candidates);
      return '<div class="xwb-skill-preview" role="group" aria-label="' + esc(t('装配预览')) + '">' +
        '<div class="xwb-skill-preview-h"><b>' + t('装配预览') + (skillPreview.title ? ' · ' + esc(skillPreview.title) : '') + '</b>' +
        '<span>' + t('将新增') + ' ' + p.add.length + ' · ' + t('已装配') + ' ' + p.already.length + ' · ' + t('确认后共') + ' ' + p.next.length + '</span></div>' +
        '<ul class="xwb-skill-preview-list">' + p.items.map((x) =>
          '<li><b>' + esc(x.preset ? t(x.label) : x.label) + '</b><span>' + esc(x.preset ? t(x.rule) : x.rule) + '</span>' +
          (x.already ? '<em>' + t('已装配') + '</em>' : '') + '</li>').join('') + '</ul>' +
        // 商店版 studio-view.js:196 二次分类入口：excerpt 存在才显将发送文字+AI 识别用途（busy/reviewed 禁用）
        (skillPreview.parsed && skillPreview.parsed.excerpt ? '<details class="xwb-skill-sample-d"><summary>' + esc(L3('查看将发送的文字', 'Review text before sharing', '送信する文字を確認')) + '</summary><div class="xwb-skill-sample">' + esc(skillPreview.parsed.summary || '') + '<br>' + esc(skillPreview.parsed.excerpt) + '</div></details>' +
          '<p class="xwb-skill-preview-note">' + esc(L3('可让当前 AI 读取说明和部分正文来识别用途，会消耗一次生成额度', 'Optional analysis sends the description and an excerpt to your AI for one generation', '現在の AI に説明と本文の一部を読ませて用途を判定できます。生成枠を1回消費します')) + '</p>' +
          '<div class="xwb-pcard-btns"><button type="button" data-act="skill-analyze" ' + (wbAiBusy ? 'aria-busy="true" ' : '') + ((wbAiBusy || skillPreview.parsed.reviewed) ? 'disabled' : '') + '>' + esc(skillPreview.parsed.reviewed ? L3('已识别', 'Analyzed', '判定済み') : L3('AI 识别用途', 'Analyze', 'AI で用途判定')) + '</button></div>' : '') +
        (skillPreview.parsed ? '<p class="xwb-skill-preview-note">' + t('生效范围') + ' · ' + t('原创帖') + (skillPreview.parsed.quote ? t('、引用帖') : '') + (skillPreview.parsed.article ? t('、长文章') : '') + '</p>' : '') +
        (skillPreview.lines && skillPreview.lines.length ? '<div class="xwb-skill-lines"><b>' + t('选择要保留的原文写法') + ' · ' + (skillPreview.selectedLines || []).length + '/5</b>' +
          '<p class="xwb-skill-preview-note">' + esc(L3('请逐条确认。所选文字会随写作要求发送给当前 AI', 'Review each line. Selected text is shared with your AI when drafting', '各行を確認してください。選択した文字は執筆時に AI へ送信されます')) + '</p>' + // 商店版 studio-view.js:194
          skillPreview.lines.map((line, i) => '<button type="button" class="xwb-skill-line" data-act="skill-line" data-v="' + i + '" aria-pressed="' + ((skillPreview.selectedLines || []).indexOf(line) >= 0) + '">' + (((skillPreview.selectedLines || []).indexOf(line) >= 0) ? '✓ ' : '＋ ') + esc(line) + '</button>').join('') + '</div>' : '') +
        (skillPreview.parsed ? '<p class="xwb-skill-preview-note">' + esc(L3('已检查文件和内容格式。将应用下列写作方法和你勾选的原文', 'File and content checks complete. Only the techniques below and lines you choose will be applied' /* 商店版 studio-view.js:186 */, 'ファイルと内容を確認済み。下記の執筆方法と選択した原文のみ適用されます')) + '</p>' : '') +
        '<p class="xwb-skill-preview-note">' + esc(lib.skillPack
          ? L3('确认后替换 ' + (lib.skillPack.name || ''), 'Replaces ' + (lib.skillPack.name || '') /* 商店版 studio-view.js:203 */, '確認後に置換：' + (lib.skillPack.name || ''))
          : L3('仅对当前分身生效', 'Applies only to this voice', '現在の分身のみに適用')) +
        (p.truncated ? ' ' + t('已装配已达上限，超出部分不会加入。') : '') + '</p>' +
        '<div class="xwb-pcard-btns"><button type="button" data-act="skill-confirm" ' + (wbAiBusy ? 'disabled aria-busy="true"' : p.add.length ? '' : 'disabled') + '>' + esc(lib.skillPack ? L3('确认替换', 'Replace' /* 商店版 studio-view.js:204 */, '置換を確認') : L3('确认装配', 'Equip', '装備を確認')) + '</button>' +
        '<button type="button" data-act="skill-preview-cancel">' + t('取消') + '</button></div></div>';
    })() : '';
    const skillsHtml2 =
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('写作技能') + '</b><span class="xwb-studio-note">' + t('装配后下一次创作生效') + ' · ' + t('点击已装配技能可卸下') + '</span></div>' +
      '<div class="xwb-skill-shelf"><div class="xwb-skill-pack"><h4>' + t('精选技能') + '</h4>' +
      '<div class="xwb-skill-cover" aria-hidden="true">' + ic('tabStudio') + '<b>' + t('免费') + '</b></div>' +
      '<b>' + t('X 文章创作技能') + '</b><p>' + t('用真实案例写教程、实操指南和复盘') + '</p>' +
      '<button type="button" class="xwb-skill-get" data-act="skill-bundle">' + t((C.ARTICLE_SKILL_BUNDLE || []).every((id) => lib.skills.indexOf(id) >= 0) ? '已装配 · 点击卸下' : '一键装配') + '</button></div>' +
      '<div class="xwb-skill-pack"><h4>' + t('个人导入') + '</h4>' +
      '<div class="xwb-skill-cover" aria-hidden="true">' + ic('importPack') + '</div>' +
      '<b>' + t('导入自己的 Skill') + '</b><p>' + t('选择 SKILL.md 或纯文档 ZIP 文件') + '</p>' +
      '<button type="button" class="xwb-skill-get" data-act="skill-zip-btn"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + t('选择文件') + '</button></div></div>' + // 商店版 studio-view.js:168 busy 禁用
      '<div class="xwb-skill-notes" role="group" aria-label="' + esc(L3('导入说明', 'Import details' /* 商店版 studio-view.js:172 */, 'インポート説明')) + '"><span>' + t('本机读取') + '</span><span>' + t('不运行脚本') + '</span><span class="warn">' + t('不检测病毒') + '</span></div>' +
      (lib.skillPack ? '<div class="xwb-skill-current"><b>' + t('当前技能') + ' · ' + esc(lib.skillPack.name || t('导入技能')) + '</b><span>' +
        esc([lib.skillPack.keys.join(' · '), lib.skillPack.article ? t('长文章') : '', lib.skillPack.quote ? t('引用帖') : ''].filter(Boolean).join(' · ')) +
        (lib.skillPack.disabled ? ' · ' + t('已停用') : '') + '</span>' +
        (lib.skillPack.selected.length ? '<div class="xwb-ai-out">' + esc(lib.skillPack.selected.join('\n')) + '</div>' : '') +
        '<div class="xwb-pcard-btns"><button type="button" data-act="skill-pack-disable" aria-pressed="' + !!lib.skillPack.disabled + '">' + t(lib.skillPack.disabled ? '启用' : '停用') + '</button>' +
        '<button type="button" data-act="skill-pack-uninstall">' + esc(skillPackRemoveArm ? L3('确认卸载', 'Confirm removal', '削除を確認') : L3('卸载', 'Remove', 'アンインストール')) + '</button></div></div>' : '') + // 商店版 studio-view.js:210
      '<div class="xwb-chips">' + skillsHtml + '</div>' + skillPreviewHtml +
      '<textarea id="xwbSkillImport" class="xwb-polish-ta" rows="3" placeholder="' + esc(t('粘贴自己的 Skill 纯文本（短横线逐条列写作方法），本机解析、不运行脚本')) + '" aria-label="' + esc(t('粘贴自己的 Skill 纯文本（短横线逐条列写作方法），本机解析、不运行脚本')) + '">' + esc(studioDraftInputs.xwbSkillImport || '') + '</textarea>' +
      (skillImportMsg ? '<div class="xwb-range-line">' + esc(skillImportMsg) + '</div>' : '') +
      '<div class="xwb-pcard-btns"><button type="button" data-act="skill-import"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + ic('importPack') + ' ' + t('导入并预览') + '</button>' +
      '<button type="button" data-act="skill-zip-btn"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + ic('importPack') + ' ' + t('导入 Skill ZIP') + '</button>' + // 商店版 studio-view.js:167 busy 禁用导入入口（两处 zip 钮同口径）
      '<input id="xwbSkillFile" type="file" accept=".zip,.md,.txt" hidden aria-label="' + esc(t('选择文件')) + '"></div></div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('写文章') + '</b></div>' +
      '<input id="xwbArticleTopic" class="xwb-libtopic" maxlength="500" placeholder="' + esc(t('写给谁看？想解决什么问题？')) + '" aria-label="' + esc(t('写给谁看？想解决什么问题？')) + '" value="' + esc(studioDraftInputs.xwbArticleTopic || '') + '"' + (wbAiBusy ? ' disabled' : '') + '>' + // 商店版 studio-view.js:214 busy 禁用输入
      '<textarea id="xwbArticleMaterial" class="xwb-polish-ta" rows="12" maxlength="24000" placeholder="' + esc(t('补充事实、案例或已有草稿')) + '" aria-label="' + esc(t('补充事实、案例或已有草稿')) + '"' + (wbAiBusy ? ' disabled' : '') + '>' + esc(studioDraftInputs.xwbArticleMaterial || '') + '</textarea>' + // 商店版 studio-view.js:215
      '<div class="xwb-pcard-btns"><button type="button" data-act="article-save"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + t('保存草稿') + '</button>' +
      '<button type="button" data-act="article-copy"' + (!(studioDraftInputs.xwbArticleMaterial || '').trim() ? ' disabled' : '') + '>' + t('复制') + '</button>' + // 商店版 studio-view.js:218 复制只看正文空、busy 不禁用
      '<button type="button" data-act="article-run"' + (wbAiBusy ? ' disabled aria-busy="true"' : '') + '>' + t(articleOut === t('写作中…') ? '写作中…' : '生成文章') + '</button></div>' + // 商店版 studio-view.js:217-219 busy/空正文禁用
      '<p class="xwb-studio-note">' + t('文章会自动保存。生成后可对比原稿，再决定是否采用') + '</p>' + renderArticleMedia() +
      (articleProposalText ? '<div class="xwb-ai-out">' + esc(articleProposalText) + '</div><div class="xwb-pcard-btns"><button type="button" data-act="article-apply">' + t('采用此版') + '</button><button type="button" data-act="article-discard">' + t('保留原稿') + '</button></div>' : '') +
      (articleOut && !articleProposalText ? '<div class="xwb-ai-out">' + esc(articleOut) + '</div>' : '') + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('对比试写') + '</b><span class="xwb-studio-note">' + t('1 次生成两版，装配前后对照') + '</span></div>' +
      '<input id="xwbCompareTopic" class="xwb-libtopic" maxlength="120" placeholder="' + esc(t('输入一个选题，对比装配前后')) + '" aria-label="' + esc(t('输入一个选题，对比装配前后')) + '" value="' + esc(studioDraftInputs.xwbCompareTopic || '') + '">' + // 商店版 studio-view.js:199 maxlength 120
      '<p class="xwb-studio-note">' + esc(L3('试写会把选题、两套写作方法和此分身的写作偏好发给当前 AI', 'Comparison sends the topic, both sets of techniques and relevant preferences to the selected AI' /* 商店版 studio-view.js:200 */, '試写ではトピック・両方の執筆方法・好みを現在の AI へ送信します')) + '</p>' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="compare-run"' + (compareOut && compareOut.a === t('写作中…') ? ' disabled aria-busy="true"' : '') + '>' + esc(compareOut && compareOut.a === t('写作中…') ? L3('处理中…', 'Working…' /* 商店版 studio-view.js:201 */, '処理中…') : L3('对比试写 · 1 次生成', 'Compare · 1 generation', '比較試写 · 1回生成')) + '</button></div>' +
      (compareOut ? '<p class="xwb-studio-note">' + esc(L3('A 当前 · B 装配后', 'A Current · B With skill' /* 商店版 studio-view.js:202 */, 'A 現在 · B 装備後')) + '</p><div class="xwb-ai-out"><b>A</b> ' + esc(compareOut.a) + '</div><div class="xwb-ai-out"><b>B</b> ' + esc(compareOut.b) + '</div>' +
        '<div class="xwb-pcard-btns"><button type="button" data-act="compare-save" data-v="a">' + t('存 A 版草稿') + '</button><button type="button" data-act="compare-save" data-v="b">' + t('存 B 版草稿') + '</button></div>' : '') + '</div>';
    const profileHtml2 = profileHtml +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('AI 对照洞察') + '</b></div>' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="contrast-run">' + t('对照两条相近曝光的帖子') + '</button></div>' +
      (contrastOut ? '<div class="xwb-ai-out">' + esc(contrastOut) + '</div>' : '') +
      (() => { const st = C.adoptionStats(lib, myPosts); return '<div class="xwb-range-line">' + t('采纳回流') + '：' + st.linked + '/' + st.total + (st.linked ? ' · ' + t('平均曝光') + ' ' + C.count(st.avgViews, lang()) : '') + '</div>'; })() + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('命名分身') + '</b></div>' +
      '<div class="xwb-lookrow">' + C.VOICE_LOOKS.map((lk) => '<button type="button" class="xwb-look' + (personaLookSel === lk.id ? ' on' : '') + '" data-act="persona-look" data-v="' + lk.id + '" title="' + esc(voiceLookLabel(lk)) + '" aria-label="' + esc(voiceLookLabel(lk)) + '" aria-pressed="' + (personaLookSel === lk.id) + '">' + C.voiceLookSvg(lk.id, 24) + '</button>').join('') + '</div>' +
      '<div class="xwb-libsearch"><input id="xwbPersonaName" maxlength="24" placeholder="' + esc(t('给当前分身设定起个名字')) + '" aria-label="' + esc(t('给当前分身设定起个名字')) + '"><button type="button" data-act="persona-save-named">' + t('保存命名分身') + '</button></div>' +
      (lib.personas.length ? '<div class="xwb-chips">' + lib.personas.map((per) => '<button type="button" class="xwb-chip" data-act="persona-apply" data-v="' + esc(per.name) + '">' + C.voiceLookSvg(per.look, 16) + ' ' + esc(per.name) + '</button>').join('') + '</div>' : '') +
      (resetArm ? '<p class="xwb-studio-note">' + esc(L3('只清除学习记录，保留分身设定、技能和作品', 'Only learning history will be cleared. Your preferences, skill and work will stay' /* 商店版 studio-view.js:147 */, '学習記録のみ消去し、分身設定・スキル・作品は保持されます')) + '</p>' : '') +
      '<div class="xwb-pcard-btns"><button type="button" data-act="learn-pause" aria-pressed="' + !!lib.paused + '">' + esc(lib.paused ? L3('恢复学习', 'Resume' /* 商店版 studio-view.js:139 */, '学習を再開') : L3('暂停学习', 'Pause learning', '学習を一時停止')) + '</button><button type="button" data-act="learn-reset">' + esc(resetArm ? L3('确认重置', 'Confirm reset' /* 商店版 studio-view.js:148 */, 'リセットを確認') : L3('重置学习记录', 'Reset learning history', '学習記録をリセット')) + '</button></div></div>';
    // 三屏互斥：作品(日历+资料库) / 装配技能(技能架+写文章+对比) / 写作偏好(分身设定+对照+命名)
    return '<div class="xwb-studio">' + headHtml +
      (studioScreen === 'skills' ? skillsHtml2 : studioScreen === 'profile' ? profileHtml2 : worksHtml) + '</div>';
  }

  /* 商店版 main.js:4705-4796 趋势解读加载动效编排原样移植（选择器适配咱们
   * DOM）：精灵 ins-fly 480ms 从标题图标位飞到卡片中心，热点行前 3 条各挂
   * ins-stream 光点，沿贝塞尔路径从行内出发、绕卡片侧边环绕飞行、汇聚到
   * 精灵望远镜处，3s 周期错峰循环；解读完成 ins-home 飞回标题位。
   * 面板整表重绘时 readInsightMotion 捕获当前姿态、syncInsightMotion 负延迟
   * 续接，动画不打回起点。 */
  function mountInsightStreams(card, startDelay) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const origins = [0.23, 0.64, 0.34];
    const rows = [...card.parentElement.querySelectorAll('.xwb-pick')].slice(0, origins.length);
    const box = card.getBoundingClientRect();
    if (!rows.length || !box.width) return;
    const period = 3000;
    const width = card.offsetWidth;
    const scale = width / box.width;
    const rects = rows.map((row) => row.getBoundingClientRect());
    rows.forEach((row, i) => {
      const rect = rects[i];
      const cx = (box.left + box.width / 2 - rect.left) * scale;
      const cy = (box.top + box.height / 2 - rect.top) * scale;
      const side = i % 2 ? 1 : -1;
      const x = rect.width * scale * origins[i];
      const y = rect.height * scale * 0.38;
      // Skirt the loading caption, then converge on the telescope.（原版注释）
      const edge = cx + side * width * 0.435;
      const endX = cx + 18;
      const endY = cy - 10;
      const path = 'M ' + x + ' ' + y + ' C ' + x + ' ' + (y - 46) + ' ' + edge + ' ' + (cy + 100) + ' ' + edge + ' ' + (cy + 54) +
        ' Q ' + edge + ' ' + endY + ' ' + endX + ' ' + endY;
      const stream = document.createElement('span');
      stream.className = 'xwb-ins-stream';
      stream.setAttribute('aria-hidden', 'true');
      stream.style.setProperty('--xwb-ins-path', 'path("' + path + '")');
      stream.style.setProperty('--xwb-ins-origin', x + 'px ' + y + 'px');
      stream.style.setProperty('--xwb-ins-period', period + 'ms');
      stream.style.setProperty('--xwb-ins-stagger', (startDelay + i * period / rows.length) + 'ms');
      stream.innerHTML = '<i></i><i></i><i></i>';
      row.classList.add('xwb-ins-source');
      row.appendChild(stream);
    });
  }

  function readInsightMotion(card) {
    const motion = card && card.__insMotion;
    if (!motion) return null;
    const flight = card.querySelector('.xwb-ins-flight');
    if (!flight) return null;
    const animation = flight.getAnimations
      ? flight.getAnimations().find((a) => a.animationName === (motion.busy ? 'xwb-ins-fly' : 'xwb-ins-home'))
      : null;
    const elapsed = animation && animation.playState === 'running'
      ? animation.currentTime - animation.effect.getTiming().delay
      : performance.now() - motion.start;
    if (!motion.busy && elapsed >= motion.duration) return { ...motion, elapsed };
    return {
      ...motion, elapsed,
      flight: getComputedStyle(flight).transform,
      pose: getComputedStyle(card.querySelector('.ws-frame')).transform,
    };
  }

  function syncInsightMotion(previous, card) {
    if (!card) return;
    const now = performance.now();
    const key = card.dataset.insight;
    const last = previous && previous.key === key ? previous : null;
    const busy = card.classList.contains('is-loading');
    if (!busy && !last) return;
    const elapsed = last ? last.elapsed : 0;
    const continuing = last && busy === last.busy;
    const age = continuing ? elapsed : 0;
    const reveal = 140;
    const duration = busy ? 480 : continuing ? last.duration : Math.min(520, elapsed * 1.2);
    if (!busy && age >= duration + reveal) return;
    const from = continuing ? last.from : last && last.flight;
    const pose = continuing ? last.startPose : last && last.pose;
    if (from) card.style.setProperty('--xwb-ins-from', from);
    if (!busy) {
      card.style.setProperty('--xwb-ins-start-pose', pose);
      card.style.setProperty('--xwb-ins-return-height', last.height + 'px');
      card.style.setProperty('--xwb-ins-reveal', reveal + 'ms');
      card.classList.toggle('xwb-ins-turning', duration >= 300);
    }
    card.classList.toggle('is-returning', !busy);
    card.style.setProperty('--xwb-ins-duration', duration + 'ms');
    card.style.setProperty('--xwb-ins-delay', -age + 'ms');
    const height = busy ? card.querySelector('.xwb-ins-flight').offsetHeight : last.height;
    card.__insMotion = { key, busy, height, duration, start: now - age, from, startPose: pose };
    // The first trail lifts at arrival. A negative delay resumes it on redraw.（原版注释）
    if (busy && card.parentElement) mountInsightStreams(card, duration - age);
  }

  /** 热点 AI 趋势解读卡（对齐原版）：单段短摘要 + 2-3 来源帖借势写；
   *  加载时精灵飞到卡片中心、轨道星光 +「正在解读热点…」，旧正文占位隐藏不跳动。 */
  function renderTrendCard(items) {
    const sourcesAll = trendIds.map((id) => (trendPool.length ? trendPool : radarItems).find((x) => String(x.id) === id) ||
      radarItems.find((x) => String(x.id) === id)).filter(Boolean).slice(0, 3);
    const ready = !!trendOut && trendLang === lang() && Date.now() - trendAt <= 2 * 3600000;
    const tooFew = trendPool.length < 8 && (items || []).length < 8;
    // 实机原版趋势卡常显在热点页顶部（Stone 截图）：未解读时显示加载舞台，
    // 不再整卡隐藏。pending=自动解读即将触发/进行中。
    const waitRaw = Math.ceil((Math.max(trendRetryAt, ready && trendAt ? trendAt + 15 * 60000 : 0) - Date.now()) / 60000); const wait = trendNoteShown || trendFailed ? waitRaw : 0;
    const pause = wait > 0 ? L3('约 ' + wait + ' 分钟后可重新解读', 'Try again in about ' + wait + ' min' /* 商店版 view.js:4152 */, '約' + wait + '分後に再解説できます') : '';
    const tip = pause || (tooFew ? t('热点不足，稍后再试')
      : trendAt && ready ? L3('重新解读热点（' + C.ago(trendAt, Date.now(), lang()) + '更新）', 'Refresh trend insight (updated ' + C.ago(trendAt, Date.now(), lang()) + ')' /* 商店版 view.js:4154 */, 'トレンドを再解説（' + C.ago(trendAt, Date.now(), lang()) + '更新）')
      : t('重新解读热点'));
    const feedback = trendFailed ? t('暂时无法解读，稍后自动重试') : tooFew && !ready ? t('热点不足，稍后再试') : pause;
    const links = ready && trendExpanded ? sourcesAll.map((x) => {
      const shown = x.translatedText || x.text || '';
      const title = tweetTitleAttr(shown, x.text);
      const vel = C.num(x.velocity) || (C.num(x.createdAt) > 0 ? C.num(x.views) / Math.max(0.1, (Date.now() - C.num(x.createdAt)) / 3600000) : 0);
      return '<div class="xwb-reading-src"' + (trendBusy ? ' inert' : '') + '><span class="xwb-reading-src-main">' + // 商店版 view.js:4148 来源行 busy inert
        '<span class="xwb-reading-src-meta">' + (x.avatar && C.safeHttpsUrl(x.avatar) ? '<img class="xwb-reading-src-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '') +
        '<b>@' + esc(x.authorHandle || '') + '</b>' +
        (vel > 0 ? '<em class="xwb-velocity xwb-vel-' + (vel >= 10000 ? 'hot' : vel >= 1000 ? 'rising' : 'calm') + '" data-xwb-tip="velocity" tabindex="0">' + velTipHtml(vel, C.num(x.views)) + Sprite.velocitySvg(vel) + '<span>' + panelVelocityText(vel) + '</span></em>' : '') +
        (x.hasVideo ? '<span class="xwb-reading-src-media">' + ic('play') + t('视频') + '</span>' : (x.thumb || x.mediaCount ? '<span class="xwb-reading-src-media">' + ic('grid') + t('图') + '</span>' : '')) +
        '</span>' +
        // 商店版 view.js:4187-4190 radarPostUrl 口径：无可用原帖链接不留 # 死链
        (radarPostUrl(x)
          ? '<a href="' + esc(radarPostUrl(x)) + '" target="_blank" rel="noopener noreferrer" title="' + title + '">' + esc(shown) + '</a>'
          : '<span title="' + title + '">' + esc(shown) + '</span>') + '</span>' +
        '<button type="button" class="xwb-chip-xs pri" data-act="draft" data-v="' + esc(x.id) + '"' + (trendBusy ? ' aria-busy="true"' : '') + (trendBusy ? ' disabled' : '') + '>' + ic('sparkle') + t('借势写') + '</button></div>';
    }).join('') : '';
    const heading = ready
      ? '<button type="button" class="xwb-reading-toggle" data-act="trend-toggle" aria-expanded="' + trendExpanded + '">' +
         '<span class="xwb-reading-head">' + t('AI 趋势解读') +
        '<i class="xwb-reading-arrow" aria-hidden="true"></i></span>' +
        '<span class="xwb-reading-text">' + esc(trendOut) + '</span></button>'
      :  '<div class="xwb-reading-head">' + t('AI 趋势解读') + '</div>';
    const pending = !ready && !trendFailed && !tooFew;
    // 商店版 view.js:1848 insightSpirit('scout',busy) 原样：ins-flight 精灵常驻
    // 标题图标位，busy 时 ins-fly 飞到卡片中心放大 2.55 倍；ins-spell 轨道
    // dash 62 8 10 6、曲线字形、星光路径、状态文案逐值照搬。热点行光点
    // 环绕汇聚（ins-stream）由 syncInsightMotion 在渲染后挂载（main.js:4705）。
    const stage = (trendBusy || pending)
      ? '<svg class="xwb-ins-spell" viewBox="0 0 180 80" aria-hidden="true">' +
        '<ellipse class="xwb-ins-orbit" cx="90" cy="44" rx="56" ry="15" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="62 8 10 6" transform="rotate(-12 90 44)"/>' +
        '<path class="xwb-ins-curve" d="M114 33 Q123 34 130 26 T144 23 T165 11" pathLength="1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<path class="xwb-ins-star" d="M31 16Q32 23 39 24Q32 25 31 32Q30 25 23 24Q30 23 31 16"/>' +
        '<path class="xwb-ins-star" d="M53 49Q54 54 59 55Q54 56 53 61Q52 56 47 55Q52 54 53 49"/>' +
        '<path class="xwb-ins-star" d="M165 4q1 6 7 7q-6 1-7 7q-1-6-7-7q6-1 7-7"/></svg>' +
        '<span class="xwb-ins-loading" role="status">' + t('正在解读热点…') + '</span>'
      : '';
    return '<div class="xwb-trend-card' + ((trendBusy || pending) ? ' is-loading' : '') + (ready ? ' has-result' : '') + '" data-insight="trend">' +
       '<span class="xwb-ins-flight" aria-hidden="true">' + (Sprite.loadingSpirit ? Sprite.loadingSpirit('scout', 'insight') : '<img alt="" src="' + (Sprite.INSIGHT_SCOUT_DATA || '') + '">') + '</span>' +
      heading + stage +
      '<button type="button" class="xwb-ins-refresh' + (trendBusy ? ' spinning' : '') + '" data-act="trend-run" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' +
      ((trendBusy || hotSyncing) ? ' aria-busy="true"' : '') + (trendBusy || tooFew || hotSyncing ? ' disabled' : '') + '>' + ic('refresh') + '</button>' + // 商店版 view.js:2233/4169 busy spinning；冷却中保持可点显倒计时（既有口径，偏离 view.js:4168 禁用）
      (!trendBusy && !pending && feedback ? '<div class="xwb-reading-note" role="status">' + esc(feedback) + '</div>' : '') +
      links + '</div>';
  }

  function renderHot() {
    const profile = C.peekProfile(myPosts.concat(archiveHitPosts()));
    const me = account ? account.handle : '';
    // 实机原版（更新版）两档：为你推荐（默认）/ 高流速。开源源码三档
    // 全部/高匹配/高流速与实机不一致，以 Stone 截图为准（2026-12-16）。
    const filter = settings.workbenchHotFilter === 'fast' ? 'fast' : 'match';
    const r = C.buildRadar(radarItems, Date.now(), { profile, limit: 40, minViews: 500, minVelocity: 0, excludeHandle: me });
    hotTotalCount = r.items.length;
    let items = C.filterDismissedHotPosts(r.items, studioLib, hotLessHandle()); // 少看只隐藏单帖，同作者其他帖照常；只看当前账号分账
    if (filter === 'fast') items = items.filter((x) => x.velocity >= 2000).sort((a, b) => b.velocity - a.velocity);
    else items = C.studioRank(items, studioLib, myPosts, Date.now(), hotLessHandle()); // 商店版 studio.js profile+rank：proof/learn 权重字段
    items = items.slice(0, 15);
    scheduleTrendCheck(r.items);
    const filt = [['match', ic('interest'), t('为你推荐')], ['fast', Sprite.velocitySvg(20000), t('高流速')]];
    const hotSt = C.hotSyncState(hotRec, Date.now(), typeof navigator === 'undefined' || navigator.onLine !== false);
    // 商店版 view.js:4240 notices 原文案 + syncText 口径：updatedAt 随池更新，
    // 有池即显示「x更新」；「浏览 X 首页…」只是从未更新时的兜底行（原版同有）。
    const hotNotice = hotSyncing ? ''
      : hotSt.kind === 'cooldown' ? t('已触发限流保护，约') + ' ' + Math.max(1, Math.ceil(hotSt.retryInMs / 60000)) + ' ' + t('分钟后恢复')
      : hotRec && hotRec.reason === 'storage' ? L3('未能保存热点，请重新加载页面后重试。', 'Could not save posts. Reload the page and retry.', 'ホット投稿を保存できませんでした。ページを再読み込みしてください。') // 商店版 view.js:4262 storage
      : hotSt.kind === 'notemplate' ? t('请在 X 首页向下滚动，加载更多帖子后重试。')
      : hotSt.kind === 'timeout' ? t('刷新超时，请稍后重试。')
      : hotSt.kind === 'network' || hotSt.kind === 'error' ? t('刷新失败，请检查网络后重试。')
      : hotSt.kind === 'auth' ? t('请确认能正常打开 X 首页，再试一次。')
      : hotSt.kind === 'visible' ? '' // Stone 2026-12-16：蓝色提示条删掉，状态回落「x更新」
      : hotSt.kind === 'filtered' ? t('这批帖子没有符合条件的热点。')
      : hotSt.kind === 'empty' ? t('未读到帖子，请刷新 X 首页后重试。')
      : hotSt.kind === 'invalid' ? t('未能读取帖子，请刷新 X 首页后重试。')
      : '';
    const hotAt = Math.max((hotRec && hotRec.successAt) || 0, hotPoolUpdatedAt || 0);
    const status = hotSyncing && !hotAt ? t('正在刷新热点…')
      : hotNotice || (hotAt ? L3(C.ago(hotAt, Date.now(), lang()) + '更新', 'Updated ' + C.ago(hotAt, Date.now(), lang()) /* 商店版 view.js:4276 */, C.ago(hotAt, Date.now(), lang()) + 'に更新')
      : t('浏览 X 首页或点「刷新热点」获取热帖'));
    const scanner = '<svg class="xwb-radar-dial" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10" opacity=".6"/><circle cx="12" cy="12" r="5" opacity=".25"/>' +
      '<path d="M12 12V2a10 10 0 0 0-9 6Z" fill="currentColor" stroke="none" opacity=".42"/>' +
      '<path d="M12 12V2"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>';
    const radarDelay = hotSyncing && hotSyncStartedAt ? (hotSyncStartedAt - Date.now())
      : hotResult ? -(Date.now() - hotResult.at) : 0;
    const toolbar = renderTrendCard(items) +
      '<div class="xwb-subbar xwb-hotbar" data-filter="' + filter + '" style="--xwb-radar-delay:' + radarDelay + 'ms">' +
      '<div class="xwb-pill-filters">' + filt.map(([k, icon, lb]) =>
        '<button type="button" class="xwb-pill-f' + (filter === k ? ' on' : '') + '" data-act="hot-filter" data-v="' + k + '" aria-pressed="' + (filter === k) + '">' + icon + esc(lb) + '</button>').join('') + '</div>' +
      '<button type="button" class="xwb-mini-act' + (hotSyncing ? ' busy' : '') + '" data-act="hot-refresh"' + (hotSyncing ? ' disabled aria-busy="true"' : hotSt.kind === 'cooldown' ? ' disabled' : '') + '>' +
      '<span' + (hotSyncing ? ' aria-hidden="true"' : '') + '>' + ic('refresh') + t('刷新热点') + '</span>' +
      (hotSyncing ? '<span>' + scanner + t('刷新中') + '</span>' : '') + '</button></div>' +
      '<div class="xwb-hot-status' + (!hotSyncing && (hotSt.kind === 'cooldown' || hotNotice) ? ' warn' : '') + '" role="status"' +
      (hotSyncing ? ' aria-label="' + esc(t('正在刷新热点…')) + '"' : '') +
      ' style="--xwb-radar-delay:' + radarDelay + 'ms">' + esc(status) +
      (hotSyncing ? '<i class="xwb-radar-scan" aria-hidden="true"></i>' : '') + '</div>' +
      (C.netState(navigator) !== 'online' ? '<div class="xwb-offline" role="status">' + t(C.netState(navigator) === 'offline' ? '当前离线，显示本地缓存' : '当前弱网，显示本地缓存') + '</div>'
        : '');
    if (!items.length) {
      const empty = !hotTotalCount ? t('暂无热帖。这里会显示近 24 小时发布、浏览量达到 500 的原创帖。') // 商店版 view.js:4299-4300 空态按过滤后池（allItems）判定，非原始池
        : filter === 'match' ? t('暂时没有更多推荐，试试「刷新热点」。')
        : t('暂时没有高流速热帖，去「为你推荐」看看。');
      return toolbar + '<div class="xwb-empty-card">' + empty + '</div>';
    }
    const watched = new Set(benchmarks.map((b) => String(b.handle || '').toLowerCase()));
    const savedIds = new Set((studioLib ? studioLib.topic : []).map((it) => it.id));
    const myAvg = myPosts.length ? myPosts.reduce((a, x) => a + C.num(x.views), 0) / myPosts.length : 0;
    const topicTerms = studioLib ? studioLib.topic.flatMap((it) => String(it.title || '').split(/\s+/).filter((w) => w.length >= 2)) : [];
    const listHtml = '<div class="xwb-list" style="--xwb-radar-delay:' + radarDelay + 'ms">' + items.map((x, i) => {
      // 商店版 view.js:3924-3937 renderPostAuthor 头像回退首字母大写
      const ava = x.avatar && C.safeHttpsUrl(x.avatar) ? '<img class="xwb-pick-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '<span class="xwb-pick-ava fb">' + esc(C.firstGrapheme(x.authorName || x.authorHandle || '?').toUpperCase()) + '</span>';
      // 商店版 view.js:3938-3958 renderMediaBlock + 3854-3862 fmtMediaDur +
      // 4192-4200 radarThumb：视频/GIF 角标 GIF 或 mm:ss（分秒补零、最小 1 秒），
      // 图片多图 N图；视频 title「打开原帖看视频」、图片「查看原帖媒体」；
      // 无原帖链接时图片缩略图不渲染、视频留非链接容器，不留 # 死链。
      const postUrl = radarPostUrl(x);
      const firstVid = (Array.isArray(x.mediaItems) ? x.mediaItems : []).find((m) => m && (m.type === 'video' || m.type === 'gif'));
      const isVideo = !!(x.hasVideo || firstVid);
      const durSec = Math.max(1, Math.round(C.num(x.videoDur) || (firstVid && firstVid.durationMs ? firstVid.durationMs / 1000 : 0)));
      const durBadge = isVideo
        ? (firstVid && firstVid.type === 'gif' ? '<em class="xwb-media-badge">GIF</em>'
          : C.num(x.videoDur) || (firstVid && firstVid.durationMs) ? '<em class="xwb-media-badge">' + String(Math.floor(durSec / 60)).padStart(2, '0') + ':' + String(durSec % 60).padStart(2, '0') + '</em>' : '')
        : (x.mediaCount > 1 ? '<em class="xwb-media-badge">' + L3(x.mediaCount + '图', String(x.mediaCount), x.mediaCount + '枚') + '</em>' : '');
      const thumbInner = x.thumb && C.safeHttpsUrl(x.thumb)
        ? '<img class="xwb-rowthumb" src="' + esc(thumbUrl(C.safeHttpsUrl(x.thumb))) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' + (isVideo ? '<i class="xwb-play">' + ic('play') + '</i>' : '') + durBadge : '';
      const thumbTitle = isVideo ? L3('打开原帖看视频', 'Open post to watch video', '投稿を開いて動画を見る') : L3('查看原帖媒体', 'View post media', '投稿メディアを見る');
      const thumb = !thumbInner ? ''
        : postUrl ? '<a class="xwb-rowmedia" href="' + esc(postUrl) + '" target="_blank" rel="noopener noreferrer" title="' + esc(thumbTitle) + '" aria-label="' + esc(thumbTitle) + '">' + thumbInner + '</a>'
        : isVideo ? '<div class="xwb-rowmedia">' + thumbInner + '</div>' : '';
      // 商店版 view.js:4091-4127 radar 引用：无名只显 @handle 不重复，链接 radarPostUrl 口径（i/status/id，不回退父帖），无链接渲染 div 不留 # 死链
      const quotedUrl = x.quoted ? radarPostUrl(x.quoted) : '';
      const quotedInner = x.quoted && x.quoted.text ? (x.quoted.name ? '<b>' + esc(x.quoted.name) + '</b>' : '') + (x.quoted.handle ? '<span>@' + esc(x.quoted.handle) + '</span>' : '') + '<p>' + esc(x.quoted.text) + '</p>' : '';
      const quotedHtml = !quotedInner ? ''
        : quotedUrl ? '<a class="xwb-quoted" href="' + esc(quotedUrl) + '" target="_blank" rel="noopener noreferrer">' + quotedInner + '</a>'
        : '<div class="xwb-quoted">' + quotedInner + '</div>';
      const useTr = x.translatedText && (!x.translatedLang || x.translatedLang.toLowerCase().indexOf(lang()) === 0);
      // 商店版 view.js:4175-4185 radarReason：徽章悬浮明细为四类固定文案+命中词，
      // 不是 termSource（信号来源），无命中词也不留空 title/孤立分隔符
      const why = x.why ? { kind: x.why, label: { result: '同类高曝光', learn: '近期兴趣', topic: '主题相符', hot: '热点探索' }[x.why] || '热点探索', detail: { result: '同主题作品曝光高于平均', learn: '符合近期兴趣', topic: '与你的发帖方向相符', hot: '热点探索' }[x.why] || '热点探索', term: x.term || '' } : C.radarWhy(x, { topicTerms, myAvgViews: myAvg });
      const whyIcon = { topic: ic('tabBench'), learn: ic('interest'), result: ic('tabMe'), hot: ic('tabRadar') }[why.kind];
      const badge = filter === 'fast'
        ? '<span class="xwb-radar-rank">' + (i + 1) + '</span>'
        : '<span class="xwb-reason ' + why.kind + '" title="' + esc((why.kind === 'hot' ? L3('热点探索', 'Trending now', 'トレンド探索') : t(why.detail)) + (why.term ? ' · ' + why.term : '')) + '">' + whyIcon + t(why.label) + '</span>'; // 商店版 view.js:4180 hot 徽章悬浮明细 Trending now（标签 Trending）
      const isWatched = watched.has(String(x.authorHandle || '').toLowerCase());
      const saved = savedIds.has('hot-' + x.id);
      const isNewRow = hotSeenIds && !hotSeenIds.has(String(x.id));
      return '<div class="xwb-row xwb-pick' + (isNewRow ? ' xwb-row-enter' : '') + '" data-hot-id="' + esc(x.id) + '">' +
        // 商店版 view.js:3924-3937 renderPostAuthor：title=名字 @handle，label 已是 @handle 时不再重复 handle
        '<div class="xwb-pick-head"><span class="xwb-pick-author" title="' + esc(x.authorName && x.authorHandle ? x.authorName + ' @' + x.authorHandle : x.authorHandle ? '@' + x.authorHandle : (x.authorName || L3('未知作者', 'Unknown author', '不明な作者'))) + '">' + ava +
        '<b>' + esc(x.authorName || (x.authorHandle ? '@' + x.authorHandle : L3('未知作者', 'Unknown author', '不明な作者'))) + '</b>' + (x.authorName && x.authorHandle ? '<span class="xwb-pick-handle">@' + esc(x.authorHandle) + '</span>' : '') + '</span>' +
        (x.isArticle ? '<span class="xwb-src-art-badge">' + esc(t('长文')) + '</span>' : '') + badge + '</div>' +
        '<div class="xwb-pick-split"><div class="xwb-pick-txt"><span title="' + tweetTitleAttr(useTr ? x.translatedText : x.text, x.text) + '">' + esc(useTr ? x.translatedText : x.text) + '</span>' +
        // 商店版 view.js:4178 radarPostUrl + 4213：有 url 必显「查看原帖 ↗」紧跟正文
        ((/^https:\/\/(?:www\.)?x\.com\//.test(x.url || '') ? x.url : /^\d+$/.test(String(x.id)) ? 'https://x.com/i/status/' + x.id : '')
          ? '<a class="xwb-post-original" href="' + esc(/^https:\/\/(?:www\.)?x\.com\//.test(x.url || '') ? x.url : 'https://x.com/i/status/' + x.id) + '" target="_blank" rel="noopener noreferrer">' + t('查看原帖') + ' ↗</a>' : '') +
        '</div>' + quotedHtml + thumb + '</div>' +
        '<div class="xwb-rowmeta"><em class="xwb-velocity xwb-vel-' + (x.velocity >= 10000 ? 'hot' : x.velocity >= 1000 ? 'rising' : 'calm') + '" data-xwb-tip="velocity" tabindex="0">' + velTipHtml(x.velocity, C.num(x.views)) + Sprite.velocitySvg(x.velocity) + '<span class="xwb-vel-num">' + panelVelocityText(x.velocity) + '</span></em>' +
        '<span>· ' + L3('互动', 'Eng' /* 商店版 view.js:4220 radarMetrics 无点 */, 'エンゲージ') + ' <span class="xwb-radar-eng">' + (Number(x.engRate||0) * 100).toFixed(1) + '%</span></span>' +
        // 商店版 view.js:4226 renderPostCard：time[data-posted-at] + title 完整时间，
        // 相对文案走 postAge 秒级口径，800ms 轮询 refreshHotPostTimes 原地刷新
        '<time data-posted-at="' + (Number(x.createdAt) || 0) + '" title="' + esc(hotPostFullTime(x.createdAt)) + '">' + hotPostAge(x.createdAt, Date.now(), lang()) + '</time></div>' +
        '<footer class="xwb-rowfoot">' +
        '<button type="button" class="xwb-chip-xs" data-act="hot-less" data-v="' + esc(x.id) + '">' + ic('less') + t('少看') + '</button>' +
        (isWatched ? '<button type="button" class="xwb-chip-xs is-watched" data-act="bench-remove" data-v="' + esc(x.authorHandle) + '" title="' + esc(t('移出对标')) + '"><span aria-hidden="true">✓</span>' + t('取消对标') + '</button>' /* 商店版 view.js:4205 ✓ 独立 aria-hidden */ : '<button type="button" class="xwb-chip-xs" data-act="bench-add-h" data-v="' + esc(x.authorHandle) + '" title="' + esc(t('加入对标账号')) + '">' + t('+ 对标') + '</button>') +
        '<button type="button" class="xwb-chip-xs' + (saved ? ' is-saved' : '') + '" data-act="topic-toggle" data-v="' + esc(x.id) + '" aria-pressed="' + saved + '">' + t(saved ? '已加入' : '加入选题') + '</button>' +
        '<span class="xwb-radar-write"><button type="button" class="xwb-chip-xs pri" data-act="draft" data-v="' + esc(x.id) + '">' + ic('tabStudio') + '<span>' + t('借势写') + '</span><i aria-hidden="true"></i></button>' +
        '<span class="xwb-radar-quote"><button type="button" class="xwb-chip-xs" data-act="hot-quote" data-v="' + esc(x.id) + '"><span aria-hidden="true">❝</span>' + t('写引用贴') + '</button></span></span>' +
        '</footer></div>';
    }).join('') + '</div>';
    hotSeenIds = new Set(items.map((x) => String(x.id)));
    return toolbar + listHtml;
  }

  // 缩略图规格：pbs.twimg.com 默认返回小图易糊/发暗，统一 name=thumb(680w) 供 64px 右置图 retina 显示，CDN/浏览器缓存复用
  function thumbUrl(u) {
    const s = String(u || '');
    if (!/^https:\/\/pbs\.twimg\.com\/(media|ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(s)) return s;
    const base = s.split('?')[0];
    const ext = (base.match(/\.(jpe?g|png|webp)$/i) || [])[1] || 'jpg';
    return base + '?format=' + ext.toLowerCase().replace('jpeg','jpg') + '&name=thumb';
  }

  // 对标页固定底部同步栏：sticky 贴 body 底（在流内占位，滚到底不遮内容），
  // 同步状态（轮转待同步/冷却/上次同步/进度）+ 同步按钮常驻，列表与详情共用。
  function bmSyncBarHtml() {
    const rot = C.benchRotation(benchmarks, Date.now());
    const bmLimited = Date.now() < bmRateLimitedUntil;
    const bmCoolMin = bmLimited ? Math.max(1, Math.ceil((bmRateLimitedUntil - Date.now()) / 60000)) : 0;
    const status = bmLimited ? L3('限流冷却中（约 ' + bmCoolMin + 'm）', 'Rate limit (' + bmCoolMin + 'm)', 'レート制限中（約' + bmCoolMin + '分）')
      : bmSync ? L3('正在轮流更新…', 'Refreshing…', '順に更新中…') + ' ' + bmSync.done + '/' + bmSync.total
      : (benchState && benchState.updatedAt ? L3(C.ago(benchState.updatedAt, Date.now(), lang()) + '同步 · 自动轮转', 'Synced ' + C.ago(benchState.updatedAt, Date.now(), lang()) + ' · Auto', C.ago(benchState.updatedAt, Date.now(), lang()) + 'に同期 · 自動巡回') : L3('自动轮转更新', 'Auto round-robin', '自動巡回更新')); // 商店版 view.js:4726 renderBenchmarksFoot
    const rotation = t('自动轮转') + '：' + rot.due.length + ' ' + t('位待同步') +
      (rot.cooling.length ? ' · ' + rot.cooling.length + ' ' + t('位冷却中') + (rot.nextWaitMs ? '（' + Math.ceil(rot.nextWaitMs / 60000) + ' ' + t('分钟后') + '）' : '') : '');
    return '<div class="xwb-bm-syncbar" role="status"><span class="xwb-bm-syncbar-t"><b>' + esc(status) + '</b><small>' + esc(rotation) + '</small></span>' +
      '<button type="button" data-act="bm-fetch-all"' + (bmSync ? ' disabled aria-busy="true"' : bmLimited || !benchmarks.length ? ' disabled' : '') + '>' +
      ic('refresh') + (bmSync ? t('同步中') : t('全部刷新')) + '</button></div>';
  }

  function renderBench() {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (bmDetail) {
      const b = benchmarks.find((x) => String(x.handle).toLowerCase() === bmDetail.toLowerCase());
      // 商店版 view.js:4365-4371：详情账号已被移出时显空卡+返回，不静默跳回列表
      if (!b) return '<div class="xwb-empty">' + esc(L3('未找到该对标账号', 'Creator not found', 'ベンチマークが見つかりません')) +
        ' <button type="button" class="xwb-chip-xs" data-act="bench-back">' + t('返回') + '</button></div>' + bmSyncBarHtml();
      const isVoice = voiceSel && voiceSel.mode === 'benchmark' && String(voiceSel.handle).toLowerCase() === String(b.handle).toLowerCase();
      const card = b.styleCard && String(b.styleCard.text || '').trim();
      const top = BC ? (BC.getBenchmarkTopPosts({ posts: b.rawPosts || [] }, { now: Date.now(), rangeDays: bmRange, sortBy: bmSort, limit: 8, lang: lang() }) || {}).top || [] : (b.top || []);
      const summary = BC ? BC.buildFeatureSummary(top, lang()) : '';
      const st = b.stats || (BC ? BC.buildBenchmarkStats({ posts: b.rawPosts || [], followers: b.followers }, Date.now()) : null);
      const trendMax = st ? Math.max(1, ...st.trend14.map((d) => d.views)) : 1;
      const trendSvg = st && st.hasData ? '<svg class="xwb-bmtrend" viewBox="0 0 280 56" preserveAspectRatio="none" aria-hidden="true"><polyline points="' +
        st.trend14.map((d, i) => (8 + i * 20.3).toFixed(1) + ',' + (50 - (d.views / trendMax) * 42).toFixed(1)).join(' ') +
        '" fill="none" stroke="#1d9bf0" stroke-width="2" stroke-linejoin="round"/></svg>' : '';
      const statsHtml = st ? '<div class="xwb-bmstats">' +
        '<div><b>' + (st.followers ? C.count(st.followers, lang()) : '—') + '</b><span>' + t('粉丝') + '</span></div>' +
        '<div><b>' + st.d7.count + '</b><span>' + t('7天发帖') + '</span></div>' +
        '<div><b>' + (st.hasData ? C.count(st.d7.avgViews, lang()) : '—') + '</b><span>' + t('7天均浏览') + '</span></div>' +
        '<div><b>' + (st.hasData ? (st.d7.engRate * 100).toFixed(1) + '%' : '—') + '</b><span>' + t('互动率') + '</span></div>' +
        '<div><b>' + (st.hasData ? Math.round(st.d7.mediaRate * 100) + '%' : '—') + '</b><span>' + t('带媒体') + '</span></div></div>' +
        (st.hasData ? '<div class="xwb-bmtrendwrap"><span>' + t('近14天浏览趋势') + '</span>' + trendSvg + '</div>'
          : '<div class="xwb-empty">' + t('暂无归档数据，刷新归档后显示统计与趋势') + '</div>') : '';
      const rangeHtml = '<div class="xwb-bmsegrow"><span class="xwb-bmseg">' +
        [7, 30].map((d) => '<button type="button" class="' + (bmRange === d ? 'on' : '') + '" data-act="bm-range" data-v="' + d + '" aria-pressed="' + (bmRange === d) + '">' + L3('近 ' + d + ' 天', d + ' days', '直近' + d + '日') + '</button>').join('') +
        '</span><span class="xwb-bmseg xwb-bmseg-r">' +
        [['views', t('曝光')], ['velocity', t('流速')]].map(([k, lb]) => '<button type="button" class="' + (bmSort === k ? 'on' : '') + '" data-act="bm-sort" data-v="' + k + '" aria-pressed="' + (bmSort === k) + '">' + lb + '</button>').join('') + '</span></div>';
      const updAgo = (() => {
        // 商店版 view.js:135-142 fmtAgo + 4396：90 秒内「刚刚」，其余四舍五入；英文 Updated 前缀
        if (!b.updatedAt) return '';
        const sec = Math.max(0, (Date.now() - b.updatedAt) / 1000);
        if (sec < 90) return L3('刚刚更新', 'Updated just now', 'たった今更新');
        if (sec < 3600) return L3(Math.round(sec / 60) + ' 分钟前更新', 'Updated ' + Math.round(sec / 60) + 'm ago', Math.round(sec / 60) + '分前に更新');
        if (sec < 86400) return L3(Math.round(sec / 3600) + ' 小时前更新', 'Updated ' + Math.round(sec / 3600) + 'h ago', Math.round(sec / 3600) + '時間前に更新');
        return L3(Math.round(sec / 86400) + ' 天前更新', 'Updated ' + Math.round(sec / 86400) + 'd ago', Math.round(sec / 86400) + '日前に更新');
      })();
      const cardEditing = !!(bmCardEdit && String(bmCardEdit.handle).toLowerCase() === String(b.handle).toLowerCase());
      const cardEditorHtml = cardEditing
        ? '<div class="xwb-bmcardedit"><textarea id="xwbBmCardEdit" rows="4" maxlength="800" aria-label="' + esc(L3('编辑风格卡', 'Edit Style Card', 'スタイルカードを編集')) + '" placeholder="' + esc(L3('写下你希望复刻的开场方式、段落节奏、语气习惯…', 'Describe opening hook, pacing, and tone rules…', '再現したい冒頭・リズム・口調を書いてください…')) + '">' + esc(bmCardEdit.draft) + '</textarea>' +
          '<div class="xwb-bmcardedit-note">' + t('最多 3 行，保存时自动净化') +
          ' <span id="xwbBmCardCount">' + String(bmCardEdit.draft || '').length + '/800</span></div>' +
          '<div class="xwb-bmcardedit-btns">' +
          (card ? '<button type="button" data-act="bm-card-clear" data-v="' + esc(b.handle) + '">' + t('清空') + '</button>' : '') +
          '<span class="xwb-set-footsp"></span><button type="button" data-act="bm-card-cancel">' + t('取消') + '</button>' +
          '<button type="button" class="pri" data-act="bm-card-save">' + t('保存') + '</button></div></div>'
        : '';
      return '<div class="xwb-bmhead"><button type="button" class="xwb-bmback" data-act="bench-back" aria-label="' + t('返回') + '">' + ic('back') + '</button><b>' + t('对标近期爆款') + '</b>' +
        '<span class="xwb-bmhead-acts"><button type="button" class="xwb-bmicon' + (bmLoading[String(b.handle).toLowerCase()] ? ' spinning' : '') + '" data-act="bm-fetch" data-v="' + esc(b.handle) + '" title="' + esc(L3('刷新该账号', 'Refresh creator', 'このアカウントを更新')) /* 商店版 view.js:4386 */ + '" aria-label="' + esc(L3('刷新该账号', 'Refresh creator', 'このアカウントを更新')) + '"' + (bmLoading[String(b.handle).toLowerCase()] ? ' aria-busy="true"' : '') + (bmLoading[String(b.handle).toLowerCase()] || Date.now() < bmRateLimitedUntil ? ' disabled' : '') + '>' + ic('refresh') + '</button>' +
        '<button type="button" class="xwb-bmicon" data-act="bench-remove" data-v="' + esc(b.handle) + '" title="' + esc(L3('移出对标', 'Remove', 'ベンチマークから外す') /* 商店版 view.js:4387 */) + '" aria-label="' + esc(L3('移出对标', 'Remove', 'ベンチマークから外す') /* 商店版 view.js:4387 */) + '">' + ic('trash') + '</button>' +
        '<button type="button" class="xwb-bmhead-write" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Draft in ' + (b.name || b.handle) + "'s voice" /* 商店版 view.js:4709 */, (b.name || b.handle) + ' のスタイルで書く')) + '">' + ic('sparkle') + '<span>' + t('用 TA 风格写') + '</span></button></span></div>' +
        '<div class="xwb-bmprofile">' + (b.avatar && C.safeHttpsUrl(b.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" class="xwb-bmava lg" data-initial="' + esc(String(b.handle || '?').slice(0, 1).toUpperCase()) + '" src="' + esc(C.safeHttpsUrl(b.avatar)) + '" alt="">' : '<span class="xwb-bmava lg fb">' + esc(String(b.handle || '?').slice(0, 1).toUpperCase()) + '</span>') + '<div class="xwb-bmprofile-t"><b>' + esc(b.name || b.handle) + '</b><span>@' + esc(b.handle) + ' · ' + esc(L3('近30天已存 ' + b.posts + ' 条', b.posts + ' archived' /* 商店版 view.js:4396 */, '直近30日で保存 ' + b.posts + ' 件')) + ' · ' + (updAgo || (bmLoading[String(b.handle).toLowerCase()] ? L3('正在拉取…', 'Fetching…', '取得中…') : t('待拉取'))) + '</span>' +
        (b.lastError ? '<span class="xwb-bmerr">' + esc(bmErrorText(b.lastError)) + '</span>' : '') + '</div></div>' +
        (() => { const perf = C.voicePerfFromAdoptions ? C.voicePerfFromAdoptions(studioLib, myPosts, b.handle) : null;
          if (perf && perf.count > 0) return '<div class="xwb-bmsum">' + esc(L3(
            '用 TA 风格发过 ' + perf.count + ' 篇' + (perf.avgImpressions > 0 ? ' · 平均曝光 ' + C.count(perf.avgImpressions, lang()) : '') + (perf.liftPct != null ? '（' + (perf.liftPct >= 0 ? '高于' : '低于') + '均值 ' + (perf.liftPct >= 0 ? '+' : '') + perf.liftPct + '%）' : ''),
            'Drafted ' + perf.count + ' post' + (perf.count > 1 ? 's' : '') + ' in voice' + (perf.avgImpressions > 0 ? ' · avg ' + C.count(perf.avgImpressions, lang()) + ' views' : '') + (perf.liftPct != null ? ' (' + (perf.liftPct >= 0 ? '+' : '') + perf.liftPct + '% vs avg)' : ''), // 商店版 view.js:4400-4403
            'このスタイルで ' + perf.count + ' 件投稿' + (perf.avgImpressions > 0 ? ' · 平均表示 ' + C.count(perf.avgImpressions, lang()) : '') + (perf.liftPct != null ? '（平均比 ' + (perf.liftPct >= 0 ? '+' : '') + perf.liftPct + '%）' : ''))) + '</div>';
          return b.voiceWriteCount ? '<div class="xwb-bmsum">' + t('用 TA 风格写过') + ' ' + (Number(b.voiceWriteCount) || 0) + ' ' + t('次') + '</div>' : ''; })() +
        '<div class="xwb-lookrow"><span>' + t('分身形象') + '</span>' + C.VOICE_LOOKS.map((lk) =>
          '<button type="button" class="xwb-look' + ((voiceLooks[String(b.handle).toLowerCase()] || 'star-blue') === lk.id ? ' on' : '') + '" data-act="voice-look" data-v="' + esc(b.handle + ':' + lk.id) + '" title="' + esc(voiceLookLabel(lk)) + '" aria-label="' + esc(voiceLookLabel(lk)) + '" aria-pressed="' + ((voiceLooks[String(b.handle).toLowerCase()] || 'star-blue') === lk.id) + '">' + C.voiceLookSvg(lk.id, 24) + '</button>').join('') + '</div>' + statsHtml +
        (card ? '' : cardEditing ? '<div class="xwb-bmcardtext">' + cardEditorHtml + '</div>'
          : '<div class="xwb-bmstylehint"><span>' + t('提炼 3 条风格特征，与近期推文一起稳定复刻 TA 的写法') + '</span>' +
          '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '"' + (bmStyleBusyHandle === b.handle ? ' disabled aria-busy="true"' : '') + '>' + (bmStyleBusyHandle === b.handle ? L3('提炼中…', 'Distilling…', '抽出中…') : ic('sparkle') + '<span>' + t('提炼风格卡') + '</span>') + '</button>' +
          '<button type="button" data-act="bm-card-edit" data-v="' + esc(b.handle) + '">' + t('手动填写') + '</button></div>') +
        (bmStyleError && bmStyleError.handle === b.handle ? '<div class="xwb-bmerr">' + esc(bmStyleError.msg) + '</div>' : '') +
        '<div class="xwb-bmformula"><div class="xwb-bmformula-h"><b><span class="xwb-scholar" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span> ' + t('爆款公式解读') + '</b>' +
          '<button type="button" data-act="bm-formula" data-v="' + esc(b.handle) + '"' + (bmFormulaBusyHandle === b.handle ? ' disabled aria-busy="true"' : '') + '>' + ic('sparkle') + ' ' + (bmFormulaBusyHandle === b.handle ? L3('解读中…', 'Analyzing…', '解説中…') : (b.formula && b.formula.text ? t('重新解读') : t('AI 解读'))) + '</button></div>' +
          (summary ? '<p>' + esc(summary) + '</p>' : '') +
          (b.formula && b.formula.text ? formulaBulletsHtml(b.formula.bullets && b.formula.bullets.length ? b.formula.bullets : String(b.formula.text).split('\n').filter(Boolean)) +
            (b.formula.topics && b.formula.topics.length ? '<div class="xwb-bmtopics">' + b.formula.topics.map((x) => '<span>' + esc(x) + '</span>').join('') + '</div>' : '')
            : '<p class="xwb-bmformula-empty">' + t('点 AI 解读提炼共性公式与新选题') + '</p>') + '</div>' + rangeHtml +
        '<div class="xwb-bmtools">' +
          '<button type="button" data-act="bm-fetch" data-v="' + esc(b.handle) + '"' + (bmLoading[String(b.handle).toLowerCase()] ? ' aria-busy="true"' : '') + (bmLoading[String(b.handle).toLowerCase()] || Date.now() < bmRateLimitedUntil ? ' disabled' : '') + '>' + ic('refresh') + ' ' + t('刷新归档') + '</button>' + // 商店版 view.js:4386 刷新钮 fetching||limited 禁用（工具行第二刷新钮同口径）
          '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '"' + (bmStyleBusyHandle === b.handle ? ' disabled aria-busy="true"' : '') + '>' + ic('sparkle') + ' ' + (bmStyleBusyHandle === b.handle ? L3('提炼中…', 'Distilling…', '抽出中…') : (card ? t('重生成风格卡') : t('生成风格卡'))) + '</button>' +
          '<button type="button" class="' + (isVoice ? 'on' : '') + '" data-act="bm-voice" data-v="' + esc(b.handle) + '" aria-pressed="' + !!isVoice + '">' + (isVoice ? '✓ ' + t('当前分身') : t('设为分身')) + '</button>' +
        '</div>' +
        (card ? '<div class="xwb-bmcardtext"><div class="xwb-bmcard-h"><b>' + ic('sparkle') + ' ' + esc(L3('TA 的风格卡', 'Style Card', 'スタイルカード')) + ' ' + ic('active') + esc(L3('已生效', 'Active', '有効')) + '</b><span>' +
          (cardEditing ? '' : '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '"' + (bmStyleBusyHandle === b.handle ? ' disabled aria-busy="true"' : '') + '>' + (bmStyleBusyHandle === b.handle ? L3('提炼中…', 'Distilling…', '抽出中…') : t('重新提炼')) + '</button>' +
          '<button type="button" data-act="bm-card-edit" data-v="' + esc(b.handle) + '">' + t('编辑') + '</button>') + '</span></div>' +
          (cardEditing ? cardEditorHtml
            : card.split('\n').map((l) => l.trim()).filter(Boolean).map((ln) => { const m = ln.match(/^([^：:]{1,12}[：:])\s*(.+)$/); return m ? '<p><b>' + esc(m[1]) + '</b>' + esc(m[2]) + '</p>' : '<p>' + esc(ln) + '</p>'; }).join('') + // 商店版 view.js:4426-4430 风格卡行：标签含冒号、1-12字、空行丢弃
              '<div class="xwb-bmcard-note">' + esc(L3('写稿时与近期推文共同生效，支持手动微调', 'Applied alongside recent posts when drafting — editable anytime', '直近の投稿と一緒に適用され、手動調整も可能')) + '</div>') + '</div>' : '') +
        (top.length ? '<div class="xwb-hitlist">' + top.map((p, i) => {
          const useTr = p.translatedText && (!p.translatedLang || String(p.translatedLang).toLowerCase().indexOf(lang()) === 0);
          const metricKey = bmSort === 'velocity' ? 'velocity' : 'views';
          const maxV = top.reduce((m, x) => Math.max(m, C.num(x[metricKey])), 0);
          const pct = Math.max(4, Math.round(C.num(p[metricKey]) / Math.max(1, maxV) * 100)); // 商店版 view.js:4477-4478 maxMetric 下限 1、全零仍 4%
          return '<div class="xwb-hitrow"><b class="xwb-hitrank' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</b><div class="xwb-hitmain">' + // 商店版 view.js:4482 rank 仅前三 r1-r3
          '<a class="xwb-hittext" href="' + esc(C.safeHttpsUrl(p.url) || ('https://x.com/' + b.handle + '/status/' + p.id)) + '" target="_blank" rel="noopener noreferrer" title="' + tweetTitleAttr(useTr ? p.translatedText : p.text, p.text) + '">' + esc(Array.from(String(useTr ? p.translatedText : (p.text || ''))).slice(0, 44).join('') + (Array.from(String(useTr ? p.translatedText : (p.text || ''))).length > 44 ? '…' : '')) + (useTr ? ' <i class="xwb-tag">' + t('已译') + '</i>' : '') + '</a>' +
          '<div class="xwb-hitmeta"><span class="xwb-hitbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + pct + '%"></i></span>' +
          // 商店版 view.js:4488-4492 流速排序显流速徽章替曝光数，meta 无媒体/流速文字后缀
          (bmSort === 'velocity'
            ? '<em class="xwb-velocity xwb-vel-' + (p.velocity >= 10000 ? 'hot' : p.velocity >= 1000 ? 'rising' : 'calm') + '" data-xwb-tip="velocity" tabindex="0">' + velTipHtml(p.velocity, C.num(p.views)) + Sprite.velocitySvg(p.velocity) + '<span class="xwb-vel-num">' + panelVelocityText(p.velocity) + '</span></em>'
            : '<b>' + C.count(p.views, lang()) + '</b>') +
          '<span>· ' + L3('互动', 'Eng' /* 商店版 view.js:4491 */, 'エンゲージ') + ' ' + ((p.engRate || 0) * 100).toFixed(1) + '%' +
          (C.num(p.bookmarks) ? ' · ' + t('藏') + ' ' + C.count(p.bookmarks, lang()) : '') + '</span></div></div>' +
          '<span class="xwb-bmpostbtns"><button type="button" class="xwb-bminsightbtn" data-act="bm-insight" data-v="' + esc(b.handle + ':' + p.id) + '"' + (bmInsight[p.id] === 'loading' ? ' disabled aria-busy="true"' : '') + '>' + (bmInsight[p.id] === 'loading' ? t('拆解中…') : t('拆解')) + '</button>' +
          '<button type="button" class="xwb-bmwrite" data-act="bm-borrow" data-v="' + esc(b.handle + ':' + p.id) + '">' + ic('sparkle') + ' ' + t('借势写') + '</button></span></div>' +
          ''; }).join('') + '</div>'
          : '<div class="xwb-empty">' + esc(b.lastError // 商店版 view.js:4466-4468 有错误且无帖：空卡只显错误
              ? bmErrorText(b.lastError)
              : bmLoading[String(b.handle).toLowerCase()]
              ? L3('正在从 X 网页拉取该账号近期推文…', 'Loading creator posts from X…', 'X から直近の投稿を取得中…')
              : L3('近 ' + bmRange + ' 天暂无归档推文，可点右上角刷新按钮同步。', 'No posts archived in last ' + bmRange + ' days. Click refresh above.', '直近' + bmRange + '日にアーカイブがありません。右上の更新ボタンで同期できます。')) + '</div>') +
        '<div class="xwb-cta"><button type="button" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Draft in ' + (b.name || b.handle) + "'s voice" /* 商店版 view.js:4709 */, (b.name || b.handle) + ' のスタイルで書く')) + '">' + ic('sparkle') + ' ' + t('用 TA 风格写') + '</button></div>' + bmSyncBarHtml();
    }
    const statOf = (b) => b.stats || { d7: { avgViews: 0, peakViews: b.peakViews || 0, count: 0 }, hasData: false };
    const voiceHandle = voiceSel && voiceSel.mode === 'benchmark' ? voiceSel.handle : '';
    const BC2 = G.XAM && G.XAM.BenchmarksCore;
    const groups = [{ id: 'all', label: t('全部') }].concat((BC2 ? BC2.PRESET_TRACKS : []).map((tr) => ({ id: tr.id, label: t(tr.zh) })));
    let list = benchmarks.filter((b) => bmGroup === 'all' || b.track === bmGroup || b.group === bmGroup);
    const drawerOpen = bmDrawer == null ? !benchmarks.length : bmDrawer;
    const bmSet = new Set(benchmarks.map((b) => String(b.handle).toLowerCase()));
    let drawerHtml = '';
    if (drawerOpen && BC2) {
      // 候选博主并入推荐抽屉（照商店版 0.1.26 view.js renderBenchmarksTab
      // addDrawer）：全部赛道候选在前、预设在后；具体赛道预设在前（与候选
      // 同人合并 is-cand）、其余候选在后；handle 去重。候选卡 is-cand +
      // 左上 × 忽略 + 右下角标 🔥最高曝光/同频爆款，未加入为 div[role=button]
      // （内嵌忽略钮），已加入为 disabled button。
      const presets = BC2.PRESET_CREATORS.filter((c) => bmGroup === 'all' || c.track === bmGroup);
      const cands = (benchState && Array.isArray(benchState.candidates)) ? benchState.candidates : [];
      const candByHandle = new Map();
      cands.forEach((c) => {
        const ch = String((c && c.handle) || '').trim();
        if (!ch) return;
        candByHandle.set(ch.toLowerCase(), {
          handle: ch, name: String((c && c.name) || ch),
          avatar: String((c && c.avatar) || ''),
          maxViews: Number(c && (c.maxViews || c.peakViews)) || 0,
        });
      });
      const seenHandles = new Set();
      const cards = [];
      const pushCard = (item, candInfo) => {
        const ih = String((item && item.handle) || '').trim();
        const key = ih.toLowerCase();
        if (!key || seenHandles.has(key)) return;
        seenHandles.add(key);
        cards.push({
          handle: ih,
          name: String((item && item.name) || (candInfo && candInfo.name) || ih),
          avatar: String((item && item.avatar) || (candInfo && candInfo.avatar) || ''),
          isCand: Boolean(candInfo),
          maxViews: candInfo ? candInfo.maxViews : 0,
        });
      };
      if (bmGroup === 'all') {
        cands.forEach((c) => { const k = String((c && c.handle) || '').trim().toLowerCase(); if (k) pushCard(c, candByHandle.get(k)); });
        presets.forEach((c) => pushCard(c, null));
      } else {
        presets.forEach((c) => { const k = String((c && c.handle) || '').trim().toLowerCase(); pushCard(c, k ? candByHandle.get(k) || null : null); });
        cands.forEach((c) => { const k = String((c && c.handle) || '').trim().toLowerCase(); if (k) pushCard(c, candByHandle.get(k)); });
      }
      drawerHtml = '<div class="xwb-bmdrawer"><div class="xwb-bmdrawer-h"><span>' + t('快速关注宝藏博主') + '</span>' +
        (bmGroup !== 'all' ? '<button type="button" data-act="bm-add-track" data-v="' + esc(bmGroup) + '">' + t('一键加入本赛道') + '</button>' : '') + '</div>' +
        '<div class="xwb-bmpresetgrid">' + cards.map((c) => {
          const added = bmSet.has(c.handle.toLowerCase());
          const known = benchmarks.find((b) => String(b.handle).toLowerCase() === c.handle.toLowerCase());
          const avaSrc = (known && known.avatar) || c.avatar || '';
          const safeAv = avaSrc ? C.safeHttpsUrl(avaSrc) : '';
          const initCh = (Array.from(String(c.name || c.handle || '?').trim())[0] || '?').toUpperCase();
          const tagText = c.isCand
            ? (c.maxViews > 0 ? '🔥 ' + C.count(c.maxViews, lang()) : L3('同频爆款', 'Spotted', '注目'))
            : '';
          const titleText = c.isCand
            ? (c.maxViews > 0
              ? L3('同频高爆款博主 · 最高曝光 ' + C.count(c.maxViews, lang()), 'Spotted creator · Peak ' + C.count(c.maxViews, lang()), '同ジャンルの高パフォーマンス · 最高 ' + C.count(c.maxViews, lang()))
              : L3('同频高爆款博主', 'Spotted creator', '同ジャンルの高パフォーマンス'))
            : '';
          const inner = '<i class="xwb-bmpresetbadge" aria-hidden="true">' + (added ? '✓' : '+') + '</i>' +
            '<span class="xwb-bmpresetava"><span class="xwb-bmpresetavafb">' + esc(initCh) + '</span>' +
            (safeAv ? '<img class="xwb-preset-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(safeAv) + '" alt="">' : '') + '</span>' +
            '<b>' + esc(c.name) + '</b><span class="xwb-bmpresethandle">@' + esc(c.handle) + '</span>' +
            (tagText ? '<span class="xwb-bmpresettag" aria-hidden="true">' + esc(tagText) + '</span>' : '');
          const act = c.isCand ? 'bm-cand-add' : 'bm-add-preset';
          const titleAttr = titleText ? ' title="' + esc(titleText) + '"' : '';
          if (c.isCand && !added) {
            return '<div class="xwb-bmpreset is-cand" role="button" tabindex="0" data-act="' + act + '" data-v="' + esc(c.handle) + '"' + titleAttr + '>' +
              '<button type="button" class="xwb-bmpresetdismiss" data-act="bm-cand-dismiss" data-v="' + esc(c.handle) + '" title="' + esc(L3('忽略推荐', 'Dismiss', 'おすすめを無視')) + '" aria-label="' + esc(L3('忽略推荐', 'Dismiss', 'おすすめを無視')) + '">×</button>' +
              inner + '</div>';
          }
          return '<button type="button" class="xwb-bmpreset' + (c.isCand ? ' is-cand' : '') + (added ? ' added' : '') + '" data-act="' + act + '" data-v="' + esc(c.handle) + '"' + (added ? ' disabled' : '') + titleAttr + '>' + inner + '</button>';
        }).join('') + '</div></div>';
    }
    const syncHtml = bmSyncBarHtml();
    // 官方精选包面板：本地内置精选（不联网更新），按赛道预览/加入，全包补齐未加入
    let presetPanelHtml = '';
    if (bmPresetOpen && BC2) {
      const st8 = BC2.computePresetInstallState(benchState);
      presetPanelHtml = '<div class="xwb-bmshare xwb-bmpresetpanel"><div class="xwb-bmdrawer-h"><span>' + ic('sparkle') + ' ' + t('官方精选包') + '</span>' +
        '<span>' + t('已加入') + ' ' + st8.installed + '/' + st8.total + '</span></div>' +
        '<p class="xwb-bmpresetnote">' + t('随扩展内置，不联网更新；加入后在本机拉取归档') + ' · ' + t('导入后先拉取前 8 位，其余自动保鲜') + '</p>' +
        BC2.PRESET_TRACKS.map((tr) => {
          const members = BC2.PRESET_CREATORS.filter((c) => c.track === tr.id);
          const joined = members.filter((c) => bmSet.has(c.handle.toLowerCase())).length;
          return '<div class="xwb-bmpresettrack"><div class="xwb-bmpresettrack-h"><b>' + esc(t(tr.zh)) + '</b>' +
            '<span>' + joined + '/' + members.length + ' ' + t('已加入') + '</span>' +
            '<button type="button" data-act="bm-add-track" data-v="' + esc(tr.id) + '"' + (joined >= members.length ? ' disabled' : '') + '>' +
            (joined >= members.length ? t('全部已加入') : t('加入本赛道')) + '</button></div>' +
            '<div class="xwb-bmpresetmembers">' + members.map((c) =>
              '<span class="' + (bmSet.has(c.handle.toLowerCase()) ? 'on' : '') + '">' + (bmSet.has(c.handle.toLowerCase()) ? '✓ ' : '') + esc(c.name) + ' @' + esc(c.handle) + '</span>').join('') + '</div></div>';
        }).join('') +
        '<div class="xwb-bmsharefoot"><span></span><button type="button" class="xwb-bmsharecopy" data-act="bm-preset-all"' + (st8.allInstalled ? ' disabled' : '') + '>' +
        (st8.allInstalled ? t('全部已加入') : t('补齐未加入') + ' ' + st8.missing + ' ' + t('位')) + '</button></div></div>';
    }
    return '<div class="xwb-subbar xwb-bmgroups">' + groups.map((g) =>
      '<button type="button" class="' + (bmGroup === g.id ? 'on' : '') + '" data-act="bench-group" data-v="' + esc(g.id) + '" aria-pressed="' + (bmGroup === g.id) + '">' + esc(g.label) + '</button>').join('') + '</div>' +
      '<div class="xwb-bmadd"><input type="text" id="xwbBenchInput" placeholder="' + esc(t('输入 @handle 或主页链接')) + '" aria-label="' + esc(t('输入 @handle 或主页链接')) + '">' +
      '<button type="button" data-act="bench-add">' + t('添加') + '</button>' +
      '<button type="button" class="xwb-bmdrawerbtn' + (drawerOpen ? ' on' : '') + '" data-act="bm-drawer" title="' + esc(drawerOpen ? L3('收起推荐博主', 'Hide recommended creators', 'おすすめを閉じる') : L3('展开推荐博主', 'Browse recommended creators', 'おすすめを開く') /* 商店版 view.js:4515 */) + '" aria-expanded="' + drawerOpen + '">' + '<span>' + t('推荐博主') + '</span><svg class="xwb-bmchev" viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button></div>' +
      (bmAddError ? '<div class="xwb-bmerr" role="alert">' + esc(bmAddError) + '</div>' : '') + // 商店版 view.js:4514 bm-err 在添加行下方
      drawerHtml +
      '<div class="xwb-bmutil"><span>' + (benchmarks.length ? esc(L3('已关注 ' + benchmarks.length + ' 位分身 · 自动保鲜', benchmarks.length + ' persona' + (benchmarks.length === 1 ? '' : 's') + ' · auto-fresh' /* 商店版 view.js:4629 */, benchmarks.length + ' 人の分身 · 自動更新')) : t('添加或导入分身包即可使用')) + '</span>' +
      '<span class="xwb-bmutilacts"><button type="button" data-act="bm-preset">' + ic('sparkle') + ' ' + t('官方精选包') + '</button>' +
      '<button type="button" data-act="bm-import">' + ic('importPack') + ' ' + t('导入') + '</button>' +
      (benchmarks.length ? '<button type="button" data-act="bm-export">' + ic('share') + ' ' + t('分享分身包') + '</button>' : '') + '</span></div>' +
      presetPanelHtml +
      (bmImportOpen ? (() => { const pv = bmImportPreview;
        const selN = pv ? pv.creators.filter((c) => pv.sel.has(String(c.handle).toLowerCase())).length : 0;
        return '<div class="xwb-bmshare"><div class="xwb-bmdrawer-h"><span>' + t('导入分身分享包') + '</span>' +
        (pv ? '<span>' + esc(L3('已选 ' + selN + ' 位', selN + ' selected', selN + ' 人選択済み')) + '</span>' : '') +
        '<button type="button" data-act="bm-import" aria-label="' + esc(t('关闭')) + '">✕</button></div>' +
        '<textarea id="xwbBmImportText" class="xwb-bmimporttext" rows="3" aria-label="' + esc(L3('粘贴分享消息或分享码', 'Paste shared message or code', 'シェア文やコードを貼り付け')) + '" placeholder="' + esc(L3('粘贴整段群分享消息或 XAM-PERSONA:v1:... 分享码（兼容 XGURU-PACK:v1:...）', 'Paste shared message or XAM-PERSONA:v1:... code (XGURU-PACK:v1:... also works)', '共有メッセージまたは XAM-PERSONA:v1:... コードを貼り付け（XGURU-PACK:v1:... も可）') /* 商店版 view.js:4673，原版码解析兼容须明示 */) + '">' + esc(bmImportText) + '</textarea>' +
        (pv ? '<div class="xwb-range-line">' + esc(L3('识别到 ' + pv.total + ' 位分身（新增 ' + pv.fresh + ' 位' + (pv.existing ? '，已关注 ' + pv.existing + ' 位' : '') + '）', 'Found ' + pv.total + ' creator' + (pv.total > 1 ? 's' : '') + ' (' + pv.fresh + ' new' /* 商店版 view.js:4336 单复数 */ + (pv.existing ? ', ' + pv.existing + ' already watched' : '') + ')', pv.total + ' 人を検出（新規 ' + pv.fresh + ' 人' + (pv.existing ? '、フォロー済み ' + pv.existing + ' 人' : '') + '）')) + '</div>' +
          (pv.creators.some((c) => c.existing && c.styleCard)
            ? '<label class="xwb-bmsharecheck' + (bmImportUpdateCards ? ' on' : '') + '"><input type="checkbox" data-act="bm-import-update-cards"' + (bmImportUpdateCards ? ' checked' : '') + '><span>' + esc(L3('用分享包里的风格卡覆盖已有分身', 'Update style cards for existing creators', '共有パックのスタイルカードで既存を上書き')) + '</span></label>' : '') +
          '<div class="xwb-bmsharechips">' + pv.creators.map((c) => { const on = pv.sel.has(String(c.handle).toLowerCase());
            return '<button type="button" class="xwb-bmsharechip xwb-bmimportchip' + (on ? ' on' : '') + '" data-act="bm-import-chip" data-v="' + esc(c.handle) + '" aria-pressed="' + on + '">' +
              (on ? '✓ ' : '') + esc(c.name || c.handle) + ' @' + esc(c.handle) +
              (c.existing ? ' · ' + t('已在库') : '') + (c.styleCard ? ' · ' + t('含风格卡') : '') + '</button>'; }).join('') + '</div>' : '') +
        '<div class="xwb-bmsharefoot"><span></span>' + (pv
          ? '<button type="button" class="xwb-bmsharecopy" data-act="bm-import-do"' + (selN ? '' : ' disabled') + '>' + t('确认导入并拉取') + '</button>'
          : '<button type="button" class="xwb-bmsharecopy" data-act="bm-import-confirm">' + t('预览导入') + '</button>') + '</div></div>'; })() : '') +
      (bmShareOpen && benchmarks.length ? (() => { const sel = bmShareSel || new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); const n = benchmarks.filter((b) => sel.has(String(b.handle).toLowerCase())).length;
        return '<div class="xwb-bmshare"><div class="xwb-bmdrawer-h"><span>' + esc(L3('分享写作分身包', 'Share Persona Pack', '執筆分身パックをシェア')) + '</span><span>' + esc(L3('已选 ' + n + ' 位', n + ' selected' /* 商店版 view.js:4660 */, n + ' 人選択済み')) + '</span>' +
        '<button type="button" data-act="bm-export" aria-label="' + esc(t('关闭')) + '">✕</button></div>' + // 商店版 view.js:4650-4653 分享包头关闭钮
        '<div class="xwb-bmsharechips">' + benchmarks.map((b) => { const on = sel.has(String(b.handle).toLowerCase());
          return '<button type="button" class="xwb-bmsharechip' + (on ? ' on' : '') + '" data-act="bm-share-chip" data-v="' + esc(b.handle) + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(b.name || b.handle) + '</button>'; }).join('') + '</div>' + // 商店版 view.js:4647 chip 只显名字+aria-pressed
        '<div class="xwb-bmsharefoot"><button type="button" class="xwb-bmsharecheck' + (bmShareCards ? ' on' : '') + '" data-act="bm-share-cards" aria-pressed="' + bmShareCards + '">' + (bmShareCards ? '✓ ' : '') + esc(L3('附带自制风格卡', 'Include personal style cards', '自作スタイルカードを含める')) + '</button>' +
        '<button type="button" class="xwb-bmsharecopy" data-act="bm-share-copy"' + (n ? '' : ' disabled') + '>' + t('复制分享包') + '</button></div></div>'; })() : '') +
      (voiceHandle ? '<div class="xwb-bmvoicebar">' + t('当前分身') + ' <b>@' + esc(voiceHandle) + '</b>' +
        '<button type="button" data-act="bm-voice-clear">' + t('切回自己') + '</button></div>' : '') +
      (list.length ? '<div class="xwb-bmlist">' + list.map((b) => {
        const initial = String(b.handle || '?').slice(0, 1).toUpperCase(); // 商店版 view.js:4392/4700 头像占位取 handle 首字母
        const ava = b.avatar && C.safeHttpsUrl(b.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" class="xwb-bmava" data-initial="' + esc(initial) + '" src="' + esc(C.safeHttpsUrl(b.avatar)) + '" alt="">' : '<span class="xwb-bmava fb">' + esc(initial) + '</span>';
        const peak = statOf(b).hasData ? statOf(b).d7.peakViews : (b.peakViews || 0);
        // 商店版 view.js:4689-4702 行徽章优先：分身战绩 > 风格卡已生成 > 已存 N 条；
        // 副行峰值为 0 时已同步过显「近7天暂无记录」、从未同步才「待拉取」
        const perf = C.voicePerfFromAdoptions ? C.voicePerfFromAdoptions(studioLib, myPosts, b.handle) : null;
        const badge = bmLoading[String(b.handle).toLowerCase()] ? t('拉取中…')
          : perf && perf.count > 0 ? esc(L3('分身 ' + perf.count + '篇' + (perf.avgImpressions > 0 ? ' · 均曝 ' + C.count(perf.avgImpressions, lang()) : ''),
              perf.count + ' posts' + (perf.avgImpressions > 0 ? ' · ' + C.count(perf.avgImpressions, lang()) : ' in voice'),
              '分身 ' + perf.count + '件' + (perf.avgImpressions > 0 ? ' · 平均 ' + C.count(perf.avgImpressions, lang()) : '')))
          : (b.styleCard && String(b.styleCard.text || '').trim()) ? esc(L3('风格卡已生成', 'Style card', 'スタイルカード生成済み'))
          : b.posts ? esc(L3('已存 ' + b.posts + ' 条', b.posts + ' posts' /* 商店版 view.js:4702 */, '保存済み ' + b.posts + ' 件'))
          : b.lastError ? t('拉取失败') + ' · ' + t('点刷新重试') : L3('待拉取', 'Tap to load' /* 商店版 view.js:4689 列表口径 */, '取得待ち');
        return '<div class="xwb-bmrow">' + ava +
          '<div class="xwb-bminfo" data-act="bench-open" data-v="' + esc(b.handle) + '" role="button" tabindex="0"><b>' + esc(b.name || b.handle) + ' <em>' + esc(b.track && b.track !== 'custom' ? trackLabel(b.track) : t('自定义')) + '</em></b>' +
          '<span>@' + esc(b.handle) + ' · ' + (peak ? t('7天峰值') + ' ' + C.count(peak, lang()) : b.updatedAt ? esc(L3('近7天暂无记录', 'No 7d posts', '直近7日の記録なし')) : esc(L3('待拉取', 'Tap to load', '取得待ち'))) /* 商店版 view.js:4689 列表副行（资料头 Not synced 见 view.js:4396 不变） */ + '</span></div>' +
          '<span class="xwb-bmsaved">' + badge + '</span>' +
          '<button type="button" class="xwb-bmwrite" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Draft in ' + (b.name || b.handle) + "'s voice" /* 商店版 view.js:4709 */, (b.name || b.handle) + ' のスタイルで書く')) + '">' + ic('sparkle') + '<span>' + t('写') + '</span></button></div>';
      }).join('') + '</div>' : '<div class="xwb-empty">' + esc(benchmarks.length
        ? L3('当前分组下暂无对标账号，点上方预设或手动添加即可。', 'No creators in this track yet.', 'このグループにはまだベンチマークがありません。上のプリセットか手動で追加してください。')
        : L3('从上方一键导入预设赛道，或输入任意 @handle 开始追踪对标近期爆款。', 'Pick starter creators above or add any @handle to track their recent hits.', '上のプリセットを一括追加するか、@handle を入力して直近のヒットを追跡しましょう。')) + '</div>') +
      syncHtml;
  }

  /* 精灵菜单 portal（照商店版 0.1.26 main.js positionSpiritMenu/hideSpiritMenu/
   * queueSpiritClose + view.js spiritMenuPosition）：侧栏与内容区都会裁剪后代，
   * 菜单克隆进 document 级 tip portal（fixed），按 spiritMenuPosition 落位
   * 左/上/下三向；hoverIntent closeDelay 260 安全走廊；无入场过渡（原版即时显隐）。
   * 咱们菜单多一项「帮我分析」（原版第二项为 panelTool），away 时克隆后只留收回项
   * （原版渲染期二选一，咱们 away 由 ai-sprite-front 直接给 wrap 加 xf-away）。 */
  function spiritHover() {
    if (spiritHoverInst) return spiritHoverInst;
    const HI = G.XAM && G.XAM.hoverIntent;
    if (HI && typeof HI.create === 'function') {
      spiritHoverInst = HI.create({
        closeDelay: 260,
        onClose: hideSpiritMenu,
        canClose: () => !spiritMenu || (!spiritMenu.wrap.matches(':hover,:focus-within') && !spiritMenu.el.matches(':hover,:focus-within')),
      });
    } else {
      let tm = 0;
      const sched = (ms) => { clearTimeout(tm); tm = setTimeout(hideSpiritMenu, Number.isFinite(ms) ? ms : 260); };
      spiritHoverInst = {
        attach() {}, enterTrigger() { clearTimeout(tm); }, enterPopup() { clearTimeout(tm); },
        leaveTrigger() { sched(260); }, leavePopup() { sched(260); }, scheduleClose: sched,
        detach() { clearTimeout(tm); },
      };
    }
    return spiritHoverInst;
  }
  function hideSpiritMenu() {
    if (spiritHoverInst) spiritHoverInst.detach();
    if (!spiritMenu) return;
    spiritMenu.wrap.classList.remove('force-hover');
    spiritMenu.el.remove();
    spiritMenu = null;
  }
  function queueSpiritClose(ev) {
    if (!spiritMenu) return;
    if (ev && ev.type === 'mouseout' && spiritMenu.wrap.contains(ev.relatedTarget)) return;
    if (ev && (ev.type === 'mouseout' || ev.type === 'mouseleave')) spiritHover().leaveTrigger(ev);
    else spiritHover().scheduleClose();
  }
  function positionSpiritMenu(ev) {
    const wrap = ev.target && ev.target.closest ? ev.target.closest('.xwb-sprite-wrap') : null;
    if (!wrap || ev.buttons || wrap.matches('.is-kneading,.is-springing,.is-reacting')) return;
    if (spiritMenu && spiritMenu.wrap === wrap) { spiritHover().enterTrigger(); return; }
    hideSpiritMenu();
    hideTip();
    const tpl = wrap.querySelector('template');
    if (!tpl || !tpl.content || !tpl.content.firstElementChild) return;
    const portal = ensureTip().parentElement;
    if (!portal) return;
    const el = tpl.content.firstElementChild.cloneNode(true);
    const away = wrap.classList.contains('xf-away');
    el.querySelectorAll('button').forEach((b) => {
      const isRecall = b.classList.contains('xwb-spirit-recall');
      if (away !== isRecall) b.remove();
    });
    portal.appendChild(el);
    wrap.classList.add('force-hover');
    spiritMenu = { el, wrap };
    const money = wrap.closest('.xwb-money');
    const amount = money ? money.querySelector(':scope > b') : null;
    const pos = C.spiritMenuPosition(wrap.getBoundingClientRect(),
      amount ? amount.getBoundingClientRect().right : 0,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight });
    if (pos.side !== 'left') el.classList.add(pos.side);
    el.style.right = pos.right + 'px';
    el.style.bottom = pos.bottom + 'px';
    spiritHover().attach(wrap, el, { side: pos.side });
    el.addEventListener('mouseenter', () => spiritHover().enterPopup());
    el.addEventListener('mouseleave', queueSpiritClose);
    el.addEventListener('focusout', queueSpiritClose);
    el.addEventListener('keydown', (event) => {
      const first = el.firstElementChild, last = el.lastElementChild;
      if (event.key === 'Escape' || (event.shiftKey && event.key === 'Tab' && event.target === first)) {
        event.preventDefault();
        const btn = wrap.querySelector('.xwb-sprite-inline');
        if (btn) btn.focus({ preventScroll: true });
        hideSpiritMenu();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        (event.target === first ? last : first).focus({ preventScroll: true });
      }
    });
    el.addEventListener('click', (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('button') : null;
      if (!event.isTrusted || !wrap.isConnected || !btn) return;
      const a = btn.getAttribute('data-act');
      hideSpiritMenu();
      if (a === 'sprite') { if (Date.now() < heroSuppressClickUntil) return; if (away) recallSprite(); else openSprite(btn); }
      else if (a === 'sprite-recall') recallSprite();
      else if (a === 'sprite-analyze') openInsight();
    });
  }

  /** 悬浮提示：fixed portal 挂到 documentElement，避免被卡片 overflow 裁剪；对齐参考实现的毛玻璃浮层。 */
  function ensureTip() {
    if (tipEl && tipEl.isConnected) return tipEl; tipEl = null;
    const portal = document.createElement('div');
    portal.id = 'xam-workbench-tip';
    portal.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483602;pointer-events:none;';
    tipEl = document.createElement('div');
    tipEl.className = 'xwb-tip-layer';
    tipEl.inert = true;
    tipEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && !(C.isImeEvent && C.isImeEvent(ev)) && tipFor) tipFor.focus({ preventScroll: true });
    });
    tipEl.addEventListener('mouseenter', () => tipHover().enterPopup());
    tipEl.addEventListener('mouseleave', (ev) => tipHover().leavePopup(ev));
    tipEl.addEventListener('focusin', () => tipHover().enterPopup());
    tipEl.addEventListener('focusout', () => tipHover().scheduleClose());
    portal.appendChild(tipEl);
    (document.documentElement || document.body).appendChild(portal);
    return tipEl;
  }

  // mouseover/focusin 即时显示；关闭/切换走 hover-intent（对齐 XGuru
  // 0.1.24 main.js tipHover：closeDelay 260、switchDelay 140、安全走廊）；
  // 滚动即时隐藏。hideTip 为即时关闭（渲染/滚动），onTipOut 走走廊延迟。
  let tipHoverInst = null;
  function tipHover() {
    if (tipHoverInst) return tipHoverInst;
    const HI = G.XAM && G.XAM.hoverIntent;
    if (HI && typeof HI.create === 'function') {
      tipHoverInst = HI.create({
        closeDelay: 260,
        switchDelay: 140,
        onClose: hideTip,
        canClose: () => !tipEl || (!tipEl.matches(':hover') && !tipEl.querySelector(':focus-visible') && !(tipFor && tipFor.matches(':hover'))),
      });
    } else {
      let t = 0;
      const sched = (ms) => { clearTimeout(t); t = setTimeout(hideTip, Number.isFinite(ms) ? ms : 260); };
      tipHoverInst = {
        attach() {}, enterTrigger() { clearTimeout(t); }, enterPopup() { clearTimeout(t); },
        leaveTrigger() { sched(260); }, leavePopup() { sched(260); }, scheduleClose: sched,
        shouldDeferSwitch() { return false; }, deferSwitch(fn) { if (fn) fn(); },
        cancelSwitch() {}, detach() { clearTimeout(t); },
      };
    }
    return tipHoverInst;
  }
  function hideTip() {
    if (tipHoverInst) tipHoverInst.detach();
    if (tipFor && tipFor.classList) tipFor.classList.remove('is-tip-active');
    tipFor = null;
    if (tipEl) { tipEl.inert = true; tipEl.classList.remove('show'); }
  }

  function onTipOver(ev) {
    const host = ev.target && ev.target.closest ? ev.target.closest('[data-xwb-tip]') : null;
    if (!host) return;
    // 原版 main.js onTipOver：洞察卡内 Tab 聚焦先吸附卡片再定位浮层；拖拽中（buttons）不弹
    const viCard = host.closest ? host.closest('.xwb-vi-card') : null;
    if (viCard && ev.type === 'focusin' && host.matches && host.matches(':focus-visible')) {
      const strip = viCard.parentElement;
      if (strip) strip.scrollLeft = viCard.offsetLeft;
      requestAnimationFrame(() => { if (host.isConnected && document.activeElement === host) showTip(host); });
      return;
    }
    if (viCard && ev.buttons) return;
    if (host === tipFor) { tipHover().enterTrigger(); return; }
    if (ev.type === 'mouseover' && tipFor && tipHover().shouldDeferSwitch(ev)) {
      tipHover().deferSwitch(() => {
        if (host.isConnected && host.matches(':hover')) showTip(host);
      }, { trigger: host, ev });
      return;
    }
    tipHover().cancelSwitch();
    showTip(host);
  }

  function showTip(host) {
    tipHover().cancelSwitch();
    tipHover().enterTrigger();
    if (host === tipFor) return;
    const src = host.querySelector(':scope > .xwb-tip-src');
    if (!src) return;
    if (tipFor && tipFor.classList) tipFor.classList.remove('is-tip-active');
    tipFor = host;
    if (host.classList) host.classList.add('is-tip-active');
    const layer = ensureTip();
    layer.innerHTML = src.innerHTML;
    layer.querySelectorAll('[data-post-url]').forEach((el) => {
      const href = el.getAttribute('data-post-url') || '';
      if (!/^https:\/\/(www\.)?x\.com\//.test(href)) return;
      const a = document.createElement('a');
      a.className = (el.className ? el.className + ' ' : '') + 'tip-post-link';
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; // 原版 main.js showTip
      a.innerHTML = el.innerHTML;
      el.replaceWith(a);
    });
    layer.inert = false;
    layer.classList.toggle('is-plot-tip', !!(host.matches && host.matches('.xwb-chart-hit, .xexp-chart-hit, .fol-hit')));
    layer.classList.remove('show');
    // wide 档：原版收益柱/已赚/图例 data-tip="wide"（view.js renderCol/legend），
    // 本期曝光总/蓝V/占比亦 wide（renderSince）；其余富卡默认宽 224-284
    layer.classList.toggle('wide', ['est','payout','share-day','expo-total','expo-verified','expo-share','live-today-wide','fol-point-wide','elig'].includes(host.getAttribute('data-xwb-tip')));
    layer.classList.toggle('xwb-tip-pair', !!layer.querySelector('.xwb-sw-posts-pair'));
    // 先显示再量尺寸，保证 offsetWidth 有效
    layer.style.visibility = 'hidden';
    layer.classList.add('show');
    const r = host.getBoundingClientRect();
    // 原版 main.js showTip：洞察说明避开整张卡片（anchor=卡片矩形），箭头仍对准触发点；
    // 今日发布列表放不下时从尾部裁行、保留分类计数（窄屏/卡片居中优先）
    const card = host.closest ? host.closest('.xwb-vi-card') : null;
    const anchor = card ? card.getBoundingClientRect() : r;
    const topRoom = anchor.top - 18;
    const bottomRoom = window.innerHeight - anchor.bottom - 18;
    const pub = layer.querySelector('.xwb-sw-posts');
    if (pub && host.getAttribute('data-xwb-tip') === 'live-today-wide') {
      const room = Math.max(topRoom, bottomRoom);
      const rows = Array.from(pub.querySelectorAll('.xwb-sw-post'));
      while (rows.length && layer.offsetHeight > room) rows.pop().remove();
      if (!rows.length) { const em = pub.querySelector('.xwb-sw-posts-h em'); if (em) em.remove(); }
    }
    const w = layer.offsetWidth, h = layer.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const above = topRoom >= h || topRoom > bottomRoom;
    const top = Math.max(8, Math.min(window.innerHeight - h - 8, above ? anchor.top - h - 10 : anchor.bottom + 10));
    layer.style.left = left + 'px';
    layer.style.top = top + 'px';
    layer.dataset.side = above ? 'top' : 'bottom';
    layer.style.setProperty('--ax', Math.max(14, Math.min(w - 14, r.left + r.width / 2 - left)) + 'px');
    layer.style.visibility = '';
    tipHover().attach(host, layer, { side: layer.dataset.side });
  }

  function onTipOut(ev) {
    if (!tipFor) return;
    const to = ev.relatedTarget;
    if (to && tipFor.contains && tipFor.contains(to)) return;
    if (to && tipEl && (to === tipEl || (tipEl.contains && tipEl.contains(to)))) return;
    if (ev.type === 'focusout') tipHover().scheduleClose();
    else tipHover().leaveTrigger(ev);
  }

  // 横向条滚轮转横滚（原版 main.js shadow wheel：chart-scroll/bm-preset-grid/
  // cp-voice-strip/cp-tpl-voice-row；bm-opack-list 走 smooth snap，咱们对应
  // xwb-bmpresetgrid 同样 scroll-snap，走 smooth 分支）
  function onWheelX(ev) {
    const sc = ev.target && ev.target.closest && ev.target.closest('.xwb-bars-scroll, .xwb-bmpresetgrid, .xwb-patrol-voices, .xwb-vi, .xwb-topic-rail') // 选题 rail 纵滚转横滚：原版 gallery.js:156-163;
    if (!sc || sc.scrollWidth <= sc.clientWidth) return;
    if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    if (sc.classList.contains('xwb-topic-rail') && ev.ctrlKey) return;
    if (sc.classList.contains('xwb-bmpresetgrid')) {
      if (ev.ctrlKey || ev.shiftKey || ev.deltaX) return;
      const atEnd = sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 1;
      if (ev.deltaY > 0 ? atEnd : sc.scrollLeft <= 0) return;
      ev.preventDefault();
      sc.scrollBy({ left: ev.deltaY, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      return;
    }
    const prev = sc.scrollLeft;
    sc.scrollLeft += ev.deltaY;
    if (sc.scrollLeft !== prev) { ev.preventDefault(); hideTip(); }
  }
  // 洞察条拖拽翻卡（原版 main.js dragExposureInsights：5px 起拖、24px 步进吸附）
  function dragInsights(ev) {
    const strip = ev.target && ev.target.closest ? ev.target.closest('.xwb-vi[tabindex]') : null;
    if (!strip || ev.button !== 0 || ev.pointerType !== 'mouse' || !strip.children[1]) return;
    const start = strip.scrollLeft;
    const stride = strip.children[1].offsetLeft;
    if (!stride) return;
    const index = Math.round(start / stride);
    const drag = new AbortController();
    const options = { signal: drag.signal };
    let moved = false;
    function move(e) {
      if (e.pointerId !== ev.pointerId) return;
      if (!strip.isConnected) return drag.abort();
      const dx = ev.clientX - e.clientX;
      if (!moved && Math.abs(dx) < 5) return;
      if (!moved) { moved = true; try { strip.setPointerCapture(e.pointerId); } catch (err) {} strip.classList.add('is-dragging'); }
      strip.scrollLeft = start + dx;
    }
    function end(e) {
      if (e.type !== 'blur' && e.pointerId !== ev.pointerId) return;
      drag.abort();
      if (!moved) return;
      strip.classList.remove('is-dragging');
      const dx = e.type === 'pointerup' ? ev.clientX - e.clientX : 0;
      const steps = Math.abs(dx) < 24 ? 0 : Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / stride));
      strip.scrollTo({ left: (index + steps) * stride, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    window.addEventListener('pointermove', move, options);
    window.addEventListener('pointerup', end, options);
    window.addEventListener('pointercancel', end, options);
    window.addEventListener('blur', end, options);
  }
  // 商店版 studio-actions.js:183-185 打开选择器时选中项在可视区外则滚到
  // offsetTop-48 露出（长名单选中在底部时此前看不见选中项）。
  function revealVoiceSelected() {
    const menu = root && root.querySelector('.xwb-voice-menu');
    const sel = menu && menu.querySelector('[aria-pressed="true"]');
    if (menu && sel && sel.offsetTop + sel.offsetHeight > menu.clientHeight) menu.scrollTop = sel.offsetTop - 48;
  }
  // 商店版 main.js:4113-4148 withSegmentMotion/animateSegment：分段切换时
  // 旧段底色 ::before 淡出收窄、新段淡入展开（170ms cubic-bezier(.25,.55,.25,1)，
  // translateX(±5%) scale(.9,.96)），reduced-motion 不播。咱们分段无 data-k，
  // 按 data-act+data-v 在重渲染后的同组里找回新段。
  const segmentMotions = new WeakMap();
  function captureSegmentMotion(ev) {
    const button = ev.target && ev.target.closest ? ev.target.closest('.segs > .seg:not(.on), .xexp-segs > .xexp-seg:not(.on)') : null;
    if (!button || !button.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const group = button.parentElement;
    const onSel = button.classList.contains('xexp-seg') ? '.xexp-seg.on' : '.seg.on';
    const previous = group && group.querySelector(onSel) ? group.querySelector(onSel).dataset.v : null;
    const act = button.dataset.act, v = button.dataset.v;
    const scope = ev.currentTarget;
    return () => {
      if (previous == null || previous === v) return;
      const to = button.isConnected && button.classList.contains('on') ? button
        : Array.from(scope.querySelectorAll('.segs > .seg.on, .xexp-segs > .xexp-seg.on'))
          .find((el) => el.dataset.act === act && el.dataset.v === v);
      if (!to) return;
      const grp = to.parentElement;
      const buttons = Array.from(grp.children);
      const from = buttons.find((el) => el.dataset.v === previous);
      if (!from) return;
      const direction = buttons.indexOf(to) > buttons.indexOf(from) ? 1 : -1;
      const prevAnims = segmentMotions.get(grp);
      if (prevAnims) prevAnims.forEach((a) => a.cancel());
      const timing = { pseudoElement: '::before', duration: 170, easing: 'cubic-bezier(.25,.55,.25,1)' };
      const inset = (sign) => 'translateX(' + (sign * 5) + '%) scale(.9, .96)';
      segmentMotions.set(grp, [
        from.animate([{ opacity: .42, transform: 'none' }, { opacity: 0, transform: inset(direction) }], timing),
        to.animate([{ opacity: .64, transform: inset(-direction) }, { opacity: 1, transform: 'none' }], timing),
      ]);
    };
  }
  function bindBody() {
    if (!root || root.__tipBound) return;
    // 商店版 main.js:4072-4111 bindAutoHideScrollbars：滚动/滚轮时给滚动区加
    // xp-scrolling 露出滚动条，1100ms 无滚动后摘掉（CSS 侧 .xp-scrolling 已有，
    // 此前 JS 从不加类，滚动条永不露出）。
    const ahTimers = new WeakMap();
    const ahReveal = (el) => {
      if (!el || !el.classList) return;
      el.classList.add('xp-scrolling');
      const prev = ahTimers.get(el);
      if (prev) clearTimeout(prev);
      ahTimers.set(el, setTimeout(() => { ahTimers.delete(el); el.classList.remove('xp-scrolling'); }, 1100));
    };
    const ahWheel = (sel) => (ev) => {
      let cur = ev && ev.target;
      while (cur && cur.nodeType === 1) {
        if (cur.matches && cur.matches(sel)) {
          if (cur.scrollHeight > cur.clientHeight + 1 || cur.scrollWidth > cur.clientWidth + 1) { ahReveal(cur); return; }
        }
        cur = cur.parentElement;
      }
    };
    root.addEventListener('wheel', ahWheel('.xwb-body, .xwb-tz-list, .xwb-voice-menu, .xwb-bmpresetgrid, .xwb-vi, .xwb-chart-scroll, .xwb-liblist, textarea'), { passive: true });
    root.addEventListener('mouseover', onTipOver);
    root.addEventListener('mouseover', positionSpiritMenu);
    root.addEventListener('mouseout', queueSpiritClose);
    root.addEventListener('mouseout', onTipOut);
    root.addEventListener('focusin', onTipOver);
    root.addEventListener('focusin', positionSpiritMenu);
    root.addEventListener('focusout', queueSpiritClose);
    root.addEventListener('focusout', onTipOut);
    root.addEventListener('scroll', (ev) => {
      if (ev.target && ev.target.nodeType === 1) ahReveal(ev.target);
      // 原版 main.js shadow scroll：洞察条 at-end 渐隐标记 + 隐藏 tip
      const strip = ev.target && ev.target.classList && ev.target.classList.contains('xwb-vi') ? ev.target : null;
      if (strip) strip.classList.toggle('at-end', strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1);
      if (ev.target && ev.target.id === 'xwbBody') hideSpiritMenu();
      // 选题画廊 pager 随 rail 滚动更新（原版 gallery.js:143-154）
      const rail = ev.target && ev.target.classList && ev.target.classList.contains('xwb-topic-rail') ? ev.target : null;
      if (rail && rail.children[1]) {
        const pager = rail.nextElementSibling;
        if (pager && pager.classList.contains('xwb-topic-pager')) {
          const end = rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 1;
          const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
          const index = end ? rail.childElementCount : 1 + Math.round(rail.scrollLeft / step);
          pager.querySelector('span').textContent = index + ' / ' + rail.childElementCount;
          pager.firstElementChild.disabled = rail.scrollLeft < 1;
          pager.lastElementChild.disabled = end;
        }
      }
      hideTip();
      scheduleMetricPos(); // 商店版 main.js:4192 shadow scroll metricAlerts.schedule
      scheduleSpotlight(); // 商店版 main.js:4198 shadow scroll scheduleSpotlight
    }, true);
    root.addEventListener('wheel', onWheelX, { passive: false });
    root.addEventListener('pointerdown', dragInsights);
    // 原版 main.js keydown：Enter 在 tip 触发点上聚焦浮层内周期/帖子链接
    root.addEventListener('keydown', (ev) => {
      const heroBtn = ev.target && ev.target.closest ? ev.target.closest('.xwb-sprite-inline') : null;
      if (heroBtn && !(C.isImeEvent && C.isImeEvent(ev)) && (ev.key === 'ArrowDown' || (ev.key === 'Tab' && !ev.shiftKey))) {
        positionSpiritMenu(ev);
        if (spiritMenu) {
          ev.preventDefault();
          const first = spiritMenu.el.querySelector('button');
          if (first) first.focus({ preventScroll: true });
          return;
        }
      }
      if (ev.key !== 'Enter' || (C.isImeEvent && C.isImeEvent(ev))) return;
      const t = ev.target;
      if (!tipEl || !tipEl.classList.contains('show') || t !== tipFor) return;
      const periodLink = tipEl.querySelector('.period-link');
      const tipPostLink = !periodLink && !(t.dataset && t.dataset.act) && !(t.matches && t.matches('a, button'))
        && tipEl.querySelector('.sw-post[href], .tip-post-link[href]');
      if (periodLink || tipPostLink) { ev.preventDefault(); (periodLink || tipPostLink).focus(); }
    });
    // 原版 main.js img error：头像坏图换首字母占位、预设图直接移除
    root.addEventListener('error', (ev) => {
      const el = ev && ev.target;
      if (!el || el.tagName !== 'IMG') return;
      if (el.classList && el.classList.contains('xwb-bmava')) {
        const fb = document.createElement('span');
        fb.className = 'xwb-bmava fb' + (el.classList.contains('lg') ? ' lg' : '');
        fb.setAttribute('aria-hidden', 'true');
        fb.textContent = (el.getAttribute('data-initial') || el.getAttribute('alt') || '?').slice(0, 1).toUpperCase();
        el.replaceWith(fb);
      } else if (el.classList && (el.classList.contains('xwb-preset-ava') || el.classList.contains('xwb-desk-ava'))) el.remove();
    }, true);
    root.addEventListener('pointerdown', onHeroPointerDown); // 商店版 hero 揉脸
    // 分身选择器悬浮（商店版 main.js pointerover desk-picker + studio-actions
    // hoverPicker/openPicker：mouse 悬停 100ms 开、移开走 hoverIntent 安全走廊
    // 260ms 关、focusin 转点击态、外部 pointerdown 关）
    let voiceHoverGuard = null;
    const closeVoicePicker = () => { if (!voicePickerOpen || !voicePickerHover) return; voicePickerOpen = false; voicePickerHover = false; render(); };
    root.addEventListener('pointerover', (ev) => {
      if (!ev.isTrusted || ev.pointerType !== 'mouse' || ev.buttons) return;
      const trigger = ev.target.closest && ev.target.closest('[data-act="studio-picker"]');
      if (trigger && !trigger.contains(ev.relatedTarget)) {
        if (voiceHoverGuard) voiceHoverGuard.enterTrigger();
        if (voicePickerOpen) return;
        clearTimeout(voicePickerTimer);
        voicePickerTimer = setTimeout(() => {
          const tr = $('xwbStudioVoice');
          if (tr && tr.isConnected && tr.matches(':hover') && !voicePickerOpen) { voicePickerOpen = true; voicePickerHover = true; render(); revealVoiceSelected(); }
        }, 100);
      }
      const menu = ev.target.closest && ev.target.closest('.xwb-voice-menu');
      if (menu && voiceHoverGuard) voiceHoverGuard.enterPopup();
    });
    root.addEventListener('pointerout', (ev) => {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      const trigger = ev.target.closest && ev.target.closest('[data-act="studio-picker"]');
      const menu = ev.target.closest && ev.target.closest('.xwb-voice-menu');
      if ((trigger && !trigger.contains(ev.relatedTarget)) || (menu && !menu.contains(ev.relatedTarget))) {
        clearTimeout(voicePickerTimer);
        if (!voicePickerHover) return;
        if (!voiceHoverGuard) { const HI = G.XAM && G.XAM.hoverIntent; voiceHoverGuard = HI && HI.create ? HI.create({ closeDelay: 260, onClose: closeVoicePicker, canClose: () => voicePickerHover }) : null; }
        if (voiceHoverGuard) {
          const tr = $('xwbStudioVoice'), mn = root.querySelector('.xwb-voice-menu');
          if (tr && mn) voiceHoverGuard.attach(tr, mn, { side: mn.classList.contains('flip') ? 'top' : 'bottom' });
          if (trigger) voiceHoverGuard.leaveTrigger(ev); else voiceHoverGuard.leavePopup(ev);
        } else { clearTimeout(voicePickerTimer); voicePickerTimer = setTimeout(closeVoicePicker, 260); }
      }
    });
    root.addEventListener('focusin', (ev) => {
      if (voicePickerHover && ev.target.closest && ev.target.closest('.xwb-voice-menu')) { voicePickerHover = false; if (voiceHoverGuard) voiceHoverGuard.detach(); }
    });
    document.addEventListener('pointerdown', (ev) => {
      if (!voicePickerOpen) return;
      const wrap = root.querySelector('.xwb-voice-wrap');
      if (wrap && !wrap.contains(ev.target)) { voicePickerOpen = false; voicePickerHover = false; render(); }
    }, true);
    // 商店版 studio-actions.js:137-140 选择器打开时 focusin 到外部 / resize /
    // 外部 scroll 一律关闭（此前 Tab 离开或滚动面板菜单还挂着）。
    const closeVoicePickerAny = () => { if (!voicePickerOpen) return; voicePickerOpen = false; voicePickerHover = false; clearTimeout(voicePickerTimer); render(); };
    document.addEventListener('focusin', (ev) => {
      if (!voicePickerOpen) return;
      const wrap = root.querySelector('.xwb-voice-wrap');
      if (wrap && !wrap.contains(ev.target)) {
        // 重渲染会重建面板 DOM：焦点元素在面板内时按 id 恢复（原版只摘菜单节点）
        const fid = ev.target && root.contains(ev.target) ? ev.target.id : '';
        closeVoicePickerAny();
        if (fid) { const back = document.getElementById(fid); if (back) back.focus({ preventScroll: true }); }
      }
    }, true);
    window.addEventListener('resize', closeVoicePickerAny);
    window.addEventListener('scroll', (ev) => {
      if (!voicePickerOpen) return;
      const menu = root.querySelector('.xwb-voice-menu');
      if (menu && ev.target !== menu && !(menu.contains && menu.contains(ev.target))) closeVoicePickerAny();
    }, { capture: true, passive: true });
    // 商店版 studio-actions.js:167-174 悬浮开的选择器 Esc 全局关（焦点不在
    // 菜单内也关，且不连带清掉底下搜索框/关设置层）；IME 组词 Esc 除外。
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !voicePickerOpen || !voicePickerHover) return;
      if (C.isImeEvent && C.isImeEvent(ev)) return;
      ev.stopPropagation();
      closeVoicePickerAny();
    }, true);
    root.__tipBound = true;
    scheduleHeroMoodTick();
  }

  function persistBench() {
    scheduleProAutoSync(); // Pro 云同步自动备份（防抖，未开通直接跳过）
    if (benchState) {
      try { chrome.storage.local.set({ [BM_STATE_KEY]: benchState }, () => { if (chrome.runtime && chrome.runtime.lastError) showFlash(t('对标数据保存失败') + ': ' + chrome.runtime.lastError.message); }); } catch (e) {}
      const BC = G.XAM && G.XAM.BenchmarksCore;
      benchmarks = benchState.list.map((b) => Object.assign({}, b, {
        group: (b.track && trackLabel(b.track)) || '自定义',
        posts: (b.posts || []).length,
        rawPosts: b.posts || [],
        stats: BC ? BC.buildBenchmarkStats(b, Date.now()) : null,
        peakViews: b.maxViews7d || 0,
        top: (BC ? BC.getBenchmarkTopPosts(b, { now: Date.now(), rangeDays: 7, limit: 5, lang: lang() }) : {}).top || [],
      }));
    } else {
      try { chrome.storage.local.set({ [BM_KEY]: benchmarks }); } catch (e) {}
    }
  }

  function addBenchmark() {
    const inp = $('xwbBenchInput');
    if (!inp) return;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    // 商店版 main.js:8042-8065 + core/benchmarks.js:49-55 normalizeHandle：
    // @handle 与 x.com/twitter.com 主页链接都认；无效显 bmAddError 原文案；
    // 成功关推荐抽屉、保留当前赛道分组并把新账号归入该赛道，不跳回「全部」；
    // 不传 name=handle，精选成员保留预设名（core addBenchmark 回填）。
    const handle = BC && BC.normalizeHandle ? BC.normalizeHandle(inp.value) : '';
    if (!handle) {
      bmAddError = L3('请输入有效的 @handle 或 x.com 主页链接', 'Enter a valid @handle or x.com URL', '有効な @handle または x.com のプロフィールリンクを入力してください');
      render();
      return;
    }
    const track = bmGroup && bmGroup !== 'all' ? bmGroup : 'custom';
    let created = null;
    if (BC && benchState) created = BC.addBenchmark(benchState, { handle, track });
    else if (!benchmarks.some((b) => b.handle.toLowerCase() === handle.toLowerCase())) {
      created = { handle, name: handle, track, group: '自定义', posts: 0, top: [], peakViews: 0 };
      benchmarks.push(created);
    }
    bmAddError = '';
    bmDrawer = false;
    persistBench();
    if (created) bmFetchOne(created.handle || handle, false);
    inp.value = '';
    render();
  }

  function addBenchmarkHandle(handle) {
    const h = C.clean(handle).replace(/^@/, '').toLowerCase();
    if (!h || !/^[a-z0-9_]{1,15}$/.test(h)) return;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (BC && benchState) BC.addBenchmark(benchState, { handle: h, name: h }); // 不写死 custom，精选成员保留赛道
    else if (!benchmarks.some((b) => b.handle.toLowerCase() === h)) benchmarks.push({ handle: h, name: h, group: '自定义', posts: 0, top: [], peakViews: 0 });
    persistBench();
    bmFetchOne(h, false);
    showFlash(t('已加入对标') + ' @' + h);
    render();
  }

  function removeBenchmark(handle) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const beforeState = benchState ? JSON.parse(JSON.stringify(benchState)) : null;
    const beforeList = benchmarks;
    if (BC && benchState) BC.removeBenchmark(benchState, handle);
    benchmarks = benchmarks.filter((b) => b.handle.toLowerCase() !== handle.toLowerCase());
    persistBench();
    bmDetail = '';
    render();
    showUndo(t('已移除对标') + ' @' + handle, () => { if (beforeState) benchState = beforeState; benchmarks = beforeList; persistBench(); render(); });
  }

  let bmRateLimitedUntil = 0;
  const BM_GATE_KEY = 'xam_bm_rate_gate_v1';
  try { chrome.storage.local.get(BM_GATE_KEY, (r) => { bmRateLimitedUntil = C.rateGateUntil(Date.now(), r && r[BM_GATE_KEY], 0, 0); }); } catch (e) {}
  // 商店版 main.js:1237-1240 lastError 存人话：429 限流文案，其余错误原文或兜底；
  // 存量旧码 rate_limited/http_* 显示时同样映射，不把内部码露给用户
  function bmErrorText(err) {
    const e = String(err || '');
    if (e === 'rate_limited') return L3('已触发 X 限流保护，稍后将自动恢复同步', 'Rate limited by X, cooling down', 'X のレート制限中です。しばらくすると自動で再開します');
    if (!e || /^http_\d+$/.test(e) || e === 'timeout') return L3('拉取失败，请稍后重试', 'Fetch failed, please retry', '取得に失敗しました。しばらくして再試行してください');
    return e;
  }
  function bmApplyFetch(handle, res) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return false;
    // 十八轮收尾 B 区残差：remaining 接线（商店版 core/store.js
    // updateRateLimit：429 闸 reset、非 429 剩余额度≤2 提前闸到 reset）。
    // 字段名对齐 inject/benchmarks-ui 的 rateReset（旧 res.rateResetSec
    // 从未有人传，429 reset 一直没生效）。
    { const gate = C.rateGateUntil(Date.now(), bmRateLimitedUntil, res.status || 0,
        res.rateReset != null ? res.rateReset : res.rateResetSec, res.rateRemaining);
      if (gate > bmRateLimitedUntil) { bmRateLimitedUntil = gate; try { chrome.storage.local.set({ [BM_GATE_KEY]: bmRateLimitedUntil }); } catch (e) {} } }
    if (res.profile) BC.mergeBenchmarkProfile(benchState, handle, res.profile, Date.now());
    if (res.ok) {
      BC.mergeBenchmarkTweets(benchState, handle, res.posts, Date.now());
      persistBench();
      return true;
    }
    const bm = BC.findBenchmark(benchState, handle);
    if (bm) bm.lastError = bmErrorText(res.status === 429 ? 'rate_limited' : (res.error || ('http_' + res.status)));
    persistBench();
    return false;
  }
  function bmFetchOne(handle, quiet) {
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX) { if (!quiet) showFlash(t('分身模块未就绪')); return; }
    if (Date.now() < bmRateLimitedUntil) { if (!quiet) showFlash(t('已触发限流保护，稍后自动恢复')); return; }
    if (bmLoading[String(handle).toLowerCase()]) return; // 并发防重
    bmLoading[String(handle).toLowerCase()] = true; render();
    if (!quiet) showFlash(t('正在拉取 @') + handle + t(' 的推文…'));
    BX.fetchTweets(handle, (res) => {
      delete bmLoading[String(handle).toLowerCase()];
      const ok = bmApplyFetch(handle, res);
      if (!quiet) showFlash(ok ? t('已归档 ') + res.posts.length + t(' 条推文') : bmErrorText(res.status === 429 ? 'rate_limited' : res.error)); // 失败文案走 bmErrorText 映射（限流原文商店版 main.js:1245），不露 timeout/http_429 原始码
      render();
    });
  }
  // 自动保鲜：进入对标/启动时检查，10 分钟节流，每轮最多 2 个过期(>1h)账号，间隔 2.5s
  function bmAutoSync() {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BC || !BX || !benchState || bmSync || document.visibilityState !== 'visible') return;
    if (Date.now() < bmRateLimitedUntil) return;
    if (!benchState.list.length) return;
    const now = Date.now();
    if (now - (benchState.lastAutoSyncAt || 0) < 10 * 60000) return;
    const stale = BC.pickNextStaleBenchmarks(benchState, now, { staleMs: 3600000, maxCount: 2 });
    if (!stale.length) return;
    benchState.lastAutoSyncAt = now;
    persistBench();
    bmSyncBatch(stale);
  }
  function bmSyncBatch(list) {
    if (bmSync || !list.length) return;
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX) return;
    bmSync = { done: 0, total: list.length };
    render();
    const step = (i) => {
      if (i >= list.length || Date.now() < bmRateLimitedUntil) {
        bmSync = null; persistBench(); render(); return;
      }
      bmSync.done = i; render();
      BX.fetchTweets(list[i], (res) => {
        bmApplyFetch(list[i], res);
        bmSync.done = i + 1; render();
        setTimeout(() => step(i + 1), 2500);
      });
    };
    step(0);
  }

  function bmImportPreset() {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) { showFlash(t('分身模块未就绪')); return; }
    const r = BC.addPresetTrack(benchState, null, Date.now());
    persistBench();
    bmSyncBatch(BC.pickNextStaleBenchmarks(benchState, Date.now(), { staleMs: 0, maxCount: 8 }));
    showFlash(r.total
      ? t('已导入 ') + r.total + t(' 位预设创作者') + (r.existing.length ? ' · ' + r.existing.length + ' ' + t('位已在对标库') : '') + (r.skipped.length ? ' · ' + t('对标库已满，请先移出一些账号') : '')
      : (r.skipped.length ? t('对标库已满，请先移出一些账号') : t('全部已加入')));
    bmGroup = 'all';
    render();
  }

  function bmFetchAll() {
    const list = (benchState && benchState.list || []).map((b) => b.handle).slice(0, 8);
    if (!list.length) { showFlash(t('还没有对标账号')); return; }
    bmSyncBatch(list);
  }

  function bmSetVoice(handle) {
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX) { showFlash(t('分身模块未就绪')); return; }
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (BC && benchState && BC.markBenchmarkVoiceUsed) BC.markBenchmarkVoiceUsed(benchState, handle, Date.now());
    BX.saveVoice({ mode: 'benchmark', handle }, (ok, err) => {
      if (!ok) { showFlash(t('保存失败，请重试') + (err ? ': ' + err : '')); render(); return; }
      voiceSel = { mode: 'benchmark', handle };
      if (studioLib) switchStudioCardUi('@' + String(handle).toLowerCase());
      persistBench();
      showFlash(t('已切换写作分身 @') + handle);
      render();
    });
  }

  function bmClearVoice() {
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX) return;
    BX.saveVoice({ mode: 'self', handle: '' }, (ok, err) => {
      if (!ok) { showFlash(t('保存失败，请重试') + (err ? ': ' + err : '')); render(); return; }
      voiceSel = { mode: 'self', handle: '' };
      if (studioLib && studioLib.activeCard.charAt(0) === '@') switchStudioCardUi('self');
      showFlash(t('已切回自己'));
      render();
    });
  }

  function bmExportPack() {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return;
    const selList = bmShareSel ? benchState.list.filter((b) => bmShareSel.has(String(b.handle).toLowerCase())) : benchState.list;
    if (!selList.length) { showFlash(t('先勾选要分享的分身')); return; }
    const r = BC.exportBenchmarkPack(selList, { lang: lang(), includeStyleCards: bmShareCards });
    if (!r.count) { showFlash(t('先勾选要分享的分身')); return; }
    let copied = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = r.shareText;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta); ta.select();
      try { copied = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    } catch (e) {}
    if (copied) showFlash(L3('已复制 ' + r.count + ' 位分身包，可直接发给好友或微信群', 'Copied ' + r.count + '-creator pack — paste to share', r.count + ' 人分の分身パックをコピーしました')); // 商店版 main.js:8210
    else { downloadText('x-helper-persona-pack.txt', r.shareText); showFlash(t('复制失败，分身包已下载为文本文件')); }
  }

  function bmImportPack(confirmed) {
    const ta = document.getElementById('xwbBmImportText');
    const inp = ta ? ta.value : (bmImportText || window.prompt(t('粘贴分身分享包（XAM-PERSONA:v1:... 或 JSON）')));
    if (!inp || !inp.trim()) return;
    bmImportText = inp;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return;
    const parsed = BC.parseBenchmarkPack(inp);
    if (!parsed.ok) { showFlash(L3('未识别到有效的分身分享码（需包含 XAM-PERSONA:v1:...、XGURU-PACK:v1:... 或 JSON）', 'Invalid share pack (expects XAM-PERSONA:v1:..., XGURU-PACK:v1:... or JSON)' /* 商店版 view.js:4348 */, '有効な分身共有コードが見つかりません（XAM-PERSONA:v1:...、XGURU-PACK:v1:... または JSON が必要）')); bmImportPreview = null; render(); return; }
    const creators = parsed.creators || parsed.list || [];
    if (!confirmed) {
      // 芯片预览：默认全选，可逐个勾选/移除后再确认；标注已在库/含风格卡
      const existing = new Set(benchState.list.map((b) => String(b.handle).toLowerCase()));
      const fresh = creators.filter((c) => !existing.has(String(c.handle || '').toLowerCase())).length;
      bmImportPreview = {
        total: creators.length, fresh, existing: creators.length - fresh, text: inp,
        creators: creators.map((c) => ({ handle: c.handle, name: c.name, track: c.track, styleCard: !!c.styleCard, existing: existing.has(String(c.handle || '').toLowerCase()) })),
        sel: new Set(creators.map((c) => String(c.handle).toLowerCase()))
      };
      render(); return;
    }
    if (bmImportPreview && bmImportPreview.text !== inp) { bmImportPack(false); return; } // 文本已改，回预览
    const sel = bmImportPreview ? bmImportPreview.sel : null;
    const chosen = sel ? creators.filter((c) => sel.has(String(c.handle).toLowerCase())) : creators;
    if (!chosen.length) { showFlash(t('先勾选要导入的分身')); return; }
    bmImportPreview = null;
    const r = BC.importBenchmarkPack(benchState, Object.assign({}, parsed, { creators: chosen }), { updateExistingStyleCard: !!bmImportUpdateCards }); // 商店版 main.js:8227 默认不覆盖已有风格卡
    persistBench();
    if (r.addedHandles.length) bmSyncBatch(r.addedHandles.slice(0, 8));
    showFlash(t('已导入 ') + r.addedHandles.length + t(' 位分身') + (r.updatedHandles.length ? ' · ' + t('更新') + ' ' + r.updatedHandles.length : '') + (r.skippedHandles.length ? ' · ' + t('跳过') + ' ' + r.skippedHandles.length : ''));
    bmGroup = 'all'; bmImportOpen = false; bmImportText = '';
    render();
  }

  const aiInFlight = new Map();
  function aiCast(prompt, cb) {
    const W = G.XAM && G.XAM.workbench;
    if (!W || !W.aiChat) { showFlash(t('AI 模块未就绪')); return false; }
    const key = typeof prompt === 'string' ? prompt : JSON.stringify([prompt && prompt.system || '', prompt && prompt.user || '']);
    if (aiInFlight.has(key)) { aiInFlight.get(key).push(cb); return true; } // 同 prompt 在途：回调入队扇出，不丢回调卡 busy
    aiInFlight.set(key, [cb]);
    wbAiBusy++; render();
    W.aiChat(prompt, (ok, text) => { const cbs = aiInFlight.get(key) || [cb]; aiInFlight.delete(key); wbAiBusy = Math.max(0, wbAiBusy - 1); cbs.forEach((f) => { try { f(ok, text); } catch (e) {} }); render(); });
    return true;
  }
  function bmGenStyleCard(handle) {
    const BX = G.XAM && G.XAM.benchmarks;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BX || !BC || !benchState) return;
    const bm = BC.findBenchmark(benchState, handle);
    if (!bm || bmStyleBusyHandle) return;
    const samplePack = BC.extractBenchmarkVoiceSamples ? BC.extractBenchmarkVoiceSamples(bm, { now: Date.now() }) : null;
    if (!samplePack || !samplePack.samples || !samplePack.samples.length) {
      const msg = bm.lastError ? bmErrorText(bm.lastError)
        : L3('暂无足够近期推文，请先刷新该账号后再试', 'Not enough recent posts — refresh first', '最近の投稿が不足しています。先に更新してください');
      bmStyleError = { handle: bm.handle, msg }; showFlash(msg); render(); return;
    }
    bmStyleBusyHandle = bm.handle; bmStyleError = null; render();
    const pr = BX.buildStyleCardPrompt(bm, lang());
    const started = aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      bmStyleBusyHandle = '';
      if (!ok || !text) {
        const msg = L3('风格卡提炼失败，请稍后重试', 'Style card extraction failed', 'スタイルカード抽出に失敗しました');
        bmStyleError = { handle: bm.handle, msg }; showFlash(msg); render(); return;
      }
      BC.saveBenchmarkStyleCard(benchState, handle, text, { now: Date.now(), isEdited: false, sampleCount: samplePack.samples.length });
      if (!bm.styleCard) { // 商店版 main.js:2765 parseStyleCardResponse 空卡报错
        const msg = L3('未能解析出有效风格卡，请重试', 'Could not parse style card, please retry', '有効なスタイルカードを解析できませんでした');
        bmStyleError = { handle: bm.handle, msg }; showFlash(msg); render(); return;
      }
      persistBench();
      showFlash(t('风格卡已生成'));
      render();
    });
    if (!started) { bmStyleBusyHandle = ''; render(); }
  }

  // 风格卡内联编辑：卡上直接改，取消还原（不落盘），保存经净化/校验后落盘
  function bmEditStyleCard(handle) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return;
    const bm = BC.findBenchmark(benchState, handle);
    if (!bm) return;
    const original = bm.styleCard && bm.styleCard.text ? String(bm.styleCard.text) : '';
    bmCardEdit = { handle: bm.handle, draft: original, original };
    render();
    setTimeout(() => { const ta = document.getElementById('xwbBmCardEdit'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 0);
  }
  function bmSaveStyleCard() {
    if (!bmCardEdit) return;
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return;
    const ta = document.getElementById('xwbBmCardEdit');
    const draft = ta ? ta.value : bmCardEdit.draft;
    const clean = BC.normalizeStyleCard ? BC.normalizeStyleCard(draft, lang()) : String(draft || '').trim();
    if (!clean) { // 空保存即清空风格卡（对齐原版），不再报错留在编辑态
      BC.saveBenchmarkStyleCard(benchState, bmCardEdit.handle, '', { now: Date.now(), isEdited: true });
      bmCardEdit = null; persistBench(); showFlash(t('风格卡已清空')); render(); return;
    }
    if (clean === bmCardEdit.original) { bmCardEdit = null; render(); return; }
    BC.saveBenchmarkStyleCard(benchState, bmCardEdit.handle, draft, { now: Date.now(), isEdited: true, lang: lang() });
    bmCardEdit = null;
    persistBench();
    showFlash(t('风格卡已保存'));
    render();
  }

  function bmFindPost(handle, id) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const bm = BC && benchState && BC.findBenchmark(benchState, handle);
    const post = bm && (bm.posts || bm.rawPosts || []).find((x) => String(x.id) === String(id));
    return { bm, post };
  }
  function bmGenFormula(handle) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const bm = BC && benchState && BC.findBenchmark(benchState, handle);
    if (!bm || bmFormulaBusyHandle) return; // busy 防重入（同 bmGenStyleCard 守卫口径）
    const top = (BC.getBenchmarkTopPosts(bm, { now: Date.now(), rangeDays: bmRange, sortBy: bmSort, limit: 8, lang: lang() }) || {}).top || [];
    if (!top.length) { showFlash(t('暂无归档爆款，先刷新归档')); return; }
    const pr = BC.buildFormulaPrompt(top, bmRange, lang(), { sortBy: bmSort });
    bmFormulaBusyHandle = handle; render();
    showFlash(t('正在解读爆款公式…'));
    const started = aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      bmFormulaBusyHandle = '';
      if (!ok || !text) { showFlash(L3('AI 解读失败，请稍后重试', 'AI analysis failed — please retry', 'AI 解析に失敗しました')); return; }
      const r = BC.parseFormula(text);
      if (!r.bullets || !r.bullets.length) { showFlash(L3('未能解析出有效公式，请重试', 'Could not parse formula — please retry', '有効な公式を解析できませんでした')); return; } // 商店版 store.js saveTopFormula 拒空 bullets，不覆盖旧公式
      bm.formula = { text: r.formula, bullets: r.bullets, topics: r.topics, at: Date.now(), rangeDays: bmRange };
      persistBench(); render();
    });
    if (!started) { bmFormulaBusyHandle = ''; render(); }
  }
  function closeBreakdown() { bmBreak = null; if (bmBreakPortal) { bmBreakPortal.remove(); bmBreakPortal = null; } unlockScroll('breakdown'); }
  // 拆解弹窗「加入选题」：与热点加入选题同一选题库/去重口径，存完整帖子字段
  function addBreakTopic(handle, post, bm) {
    if (!post || !post.id) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const r = C.libraryAdd(studioLib, 'topic', {
      id: 'hot-' + post.id, title: post.text, text: post.text,
      authorHandle: handle, authorName: post.authorName || (bm && bm.name) || '',
      avatar: post.authorAvatar || (bm && bm.avatar) || '',
      url: post.url || ('https://x.com/' + handle + '/status/' + post.id),
      views: post.views, likes: post.likes, reposts: post.retweets, replies: post.replies,
      bookmarks: post.bookmarks, thumb: post.thumb, hasVideo: post.hasVideo,
      mediaCount: post.mediaCount, mediaItems: post.mediaItems, media: post.media, isArticle: isArticleOf(post),
      velocity: post.velocity, engRate: post.engRate, videoDur: post.videoDur, postedAt: post.createdAt, source: 'benchmark'
    }, Date.now());
    studioLib = r.lib; persistStudio();
    showFlash(t(r.added ? '已加入选题库' : '选题库里已经有了'));
    renderBreakdown(); render();
  }
  function renderBreakdown() {
    if (!bmBreak || !root) return;
    if (!bmBreakPortal || !bmBreakPortal.isConnected) {
      bmBreakPortal = document.createElement('div'); bmBreakPortal.className = 'xwb-break-portal';
      document.body.appendChild(bmBreakPortal); lockScroll('breakdown');
    }
    const found = bmFindPost(bmBreak.handle, bmBreak.id);
    const post = found.post || {};
    const ins = bmInsight[bmBreak.id];
    const secs = [['hook', t('开头钩子'), 'quote'], ['why', t('爆点归因'), 'hot'], ['formula', t('结构公式'), 'tplList'], ['reuse', t('可复用切入'), 'sparkle']];
    let body = '';
    if (bmBreak.state === 'loading') {
      body = '<div class="xwb-break-stage" role="status" aria-live="polite">' +
        '<span class="xwb-break-mascot is-casting" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || Sprite.MASCOT_MINI_SVG || '') + '</span>' +
        '<span class="xwb-break-stage-pill"><i class="xwb-break-spin" aria-hidden="true"></i>' + esc(t('小精灵正在拆解爆款结构…')) + '</span></div>';
    } else if (bmBreak.state === 'error') {
      body = '<div class="xwb-break-error" role="alert">' + esc(bmBreak.errorText || L3('拆解失败，请稍后重试', 'Breakdown failed, please retry', '分解に失敗しました。後で再試行してください')) + '</div>'; // 商店版 main.js:2182
    } else {
      // 重新拆解失败时保留上一版四段、顶部加错误横幅（对齐原版 error+cards 并存），不清空结果
      const cards = secs.filter(([k]) => ins && ins !== 'loading' && ins[k]).map(([k, lb, icon], i) =>
        '<div class="xwb-break-card' + (k === 'reuse' ? ' reuse' : '') + '" style="animation-delay:' + (i * 70) + 'ms"><b><span class="xwb-break-sec-ic ic-' + k + '" aria-hidden="true">' + ic(icon) + '</span>' + esc(lb) + '</b><p>' + esc(ins[k]) + '</p></div>').join('');
      body = (bmBreak.error && cards ? '<div class="xwb-break-error" role="alert">' + esc(bmBreak.errorText || L3('拆解失败，请稍后重试', 'Breakdown failed, please retry', '分解に失敗しました。後で再試行してください')) + '</div>' : '') +
        (cards || '<div class="xwb-break-card"><p>' + esc(L3('暂无拆解结果', 'No breakdown yet', '分解結果はまだありません')) + '</p></div>');
    }
    const hasBd = !!(ins && ins !== 'loading' && secs.some(([k]) => ins[k]));
    const done = bmBreak.state === 'done' && hasBd;
    const loading = bmBreak.state === 'loading';
    // 头部指标：流速/势能分/类型/藏赞比全部按帖子真实字段计算，缺失不显示
    const meta = C.breakdownMeta ? C.breakdownMeta(post, Date.now()) : { velocity: null, score: null, kind: null, stage: null };
    const cap = meta.velocity != null ? C.capsuleText(meta.velocity) : null;
    const capHtml = cap ? '<span class="xwb-break-cap" aria-label="' + esc(t('流速与爆款势能')) + '"><span class="xwb-break-cap-ic" aria-hidden="true">' + ic('tabRadar') + '</span>' +
      esc(cap.text) + (meta.score != null ? ' · ' + meta.score + '/100' : '') + '</span>' : '';
    const subParts = [];
    if (meta.kind) subParts.push(t(meta.kind.label) + ' · ' + t(meta.kind.ratioLabel) + ' ' + meta.kind.ratioPct + '%');
    if (meta.stage) subParts.push((meta.stage.takeoff ? t('流量起飞') + '! ' : '') + t(meta.stage.label));
    const subHtml = subParts.length ? '<div class="xwb-break-sub">' + esc(subParts.join(' · ')) + '</div>' : '';
    const savedTopic = !!(studioLib && post.id && studioLib.topic.some((it) => it.id === 'hot-' + post.id));
    bmBreakPortal.innerHTML =
      '<div class="xwb-patrol-backdrop" data-break="backdrop"><section class="xwb-break-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('爆款拆解')) + '">' +
      '<header><div class="xwb-break-headmain"><div class="xwb-break-titlerow"><b>' + esc(t('爆款拆解')) + ' · @' + esc(bmBreak.handle) + '</b>' + capHtml + '</div>' + subHtml + '</div>' +
      '<button type="button" class="xwb-patrol-x" data-break="close" aria-label="' + esc(t('关闭')) + '">×</button></header>' +
      '<div class="xwb-break-body">' +
      (post.text ? '<div class="xwb-break-post">' + esc(String(post.text).slice(0, 280)) + '</div>' : '') + body + '</div>' +
      '<footer class="xwb-break-foot">' +
      '<div class="xwb-break-footrow">' +
      '<button type="button" class="soft" data-break="topic"' + (post.id ? '' : ' disabled') + ' aria-label="' + esc(t('加入选题')) + '">' + esc(t(savedTopic ? '已加入' : '加入选题')) + '</button>' +
      '<button type="button" class="soft" data-break="copy"' + (done ? '' : ' disabled') + '>' + esc(t('复制拆解')) + '</button></div>' +
      '<div class="xwb-break-footrow">' +
      '<button type="button" class="primary" data-break="borrow"' + (done ? '' : ' disabled') + '>' + ic('sparkle') + ' ' + esc(t('按这套路带我写稿')) + '</button>' +
      '<span class="xwb-analysis-spacer"></span>' +
      '<button type="button" class="textbtn" data-break="retry"' + (loading ? ' aria-busy="true"' : '') + (loading ? ' disabled' : '') + '>' + esc(t('重新拆解')) + '</button></div>' +
      '</footer></section></div>';
    bmBreakPortal.querySelectorAll('[data-break]').forEach((el) => el.addEventListener('click', (ev) => {
      if (ev.isTrusted === false) return; // body 级 light DOM：合成 click 不重新拆解/不复制/不加入选题
      const act = el.getAttribute('data-break');
      if (act === 'backdrop') { if (ev.target === el) closeBreakdown(); return; }
      if (act === 'close') { closeBreakdown(); return; }
      if (!bmBreak) return;
      const key = bmBreak.handle + ':' + bmBreak.id;
      if (act === 'topic') addBreakTopic(bmBreak.handle, post, found.bm);
      if (act === 'copy') copyInsight(key);
      if (act === 'retry') { bmGenInsight(key, true); }
      if (act === 'borrow') { const k = key; closeBreakdown(); bmBorrow(k, null); }
    }));
  }
  function bmGenInsight(v, force) {
    const i = v.indexOf(':'); const handle = v.slice(0, i), id = v.slice(i + 1);
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const found = bmFindPost(handle, id);
    if (!BC || !found.post) { showFlash(t('帖子不在归档里')); return; }
    if (!force && bmInsight[id] && bmInsight[id] !== 'loading') { bmBreak = { handle, id, state: 'done' }; renderBreakdown(); return; }
    if (bmInsight[id] === 'loading') { bmBreak = { handle, id, state: 'loading' }; renderBreakdown(); return; }
    const prevInsight = bmInsight[id] && bmInsight[id] !== 'loading' ? bmInsight[id] : null;
    const failInsight = (parseFail) => {
      // 商店版 main.js:2182/2188：请求失败与解析不出内容分开报
      const errText = parseFail
        ? L3('未能解析出拆解内容，请点重试', 'Could not parse breakdown, please retry', '分解内容を解析できません。再試行してください')
        : L3('拆解失败，请稍后重试', 'Breakdown failed, please retry', '分解に失敗しました。後で再試行してください');
      if (prevInsight) bmInsight[id] = prevInsight; else delete bmInsight[id];
      if (bmBreak && bmBreak.id === id) {
        bmBreak.errorText = errText;
        if (prevInsight) { bmBreak.state = 'done'; bmBreak.error = true; } else bmBreak.state = 'error';
        renderBreakdown();
      }
      showFlash(errText); render();
    };
    bmInsight[id] = 'loading'; bmBreak = { handle, id, state: 'loading' }; render(); renderBreakdown();
    const pr = BC.buildInsightPrompt(found.post, lang());
    if (!aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      if (!ok || !text) { failInsight(); return; }
      const parsedIns = BC.parseInsight(text);
      if (!parsedIns || (!parsedIns.hook && !parsedIns.why && !parsedIns.formula && !parsedIns.reuse && !parsedIns.raw)) { failInsight(true); return; }
      bmInsight[id] = parsedIns;
      if (bmBreak && bmBreak.id === id) { bmBreak.state = 'done'; bmBreak.error = false; bmBreak.errorText = ''; renderBreakdown(); }
      render();
    })) { failInsight(); }
  }
  function bmBorrow(v, sourceEl) {
    const i = v.indexOf(':'); const handle = v.slice(0, i), id = v.slice(i + 1);
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const found = bmFindPost(handle, id);
    if (!BC || !found.post) { showFlash(t('帖子不在归档里')); return; }
    if (BC.recordVoiceWrite) { BC.recordVoiceWrite(benchState, handle, Date.now()); persistBench(); }
    bmSetVoice(handle);
    const ins = bmInsight[id] && bmInsight[id] !== 'loading' ? bmInsight[id] : null;
    const W = G.XAM && G.XAM.workbench;
    if (W && W.openWriting) W.openWriting(BC.buildBorrowRecipe(found.post, ins, lang()), sourceEl);
  }

  function genMyFormula(force) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    const r = C.buildHitPosts(hitPool(), account ? account.handle : '', Date.now(), { days: hitDays, sortBy: hitSort, kind: hitKind, hourOf: (ts) => new Date(ts + tzOffsetMin(ts) * 60000).getUTCHours() });
    if (!BC || r.items.length < 3) { if (force !== false) showFlash(t('暂无爆款样本')); return; }
    const key = BC.formulaSliceKey({ kind: hitKind, rangeDays: hitDays, sortBy: hitSort, lang: lang() });
    const entry = myFormula && myFormula.slices ? myFormula.slices[key] : null;
    if (force !== true && !BC.shouldRefreshFormula({ topCount: r.items.length, entry, topSig: BC.topSignature(r.items), now: Date.now() }).refresh) return;
    const peakTxt = r.peakHour != null ? String(r.peakHour).padStart(2, '0') + ':00–' + String((r.peakHour + 1) % 24).padStart(2, '0') + ':00' : '';
    const mediaRate = r.items.length ? Math.round(r.items.filter((x) => x.hasImage || x.hasVideo || x.thumb).length / r.items.length * 100) : 0;
    const facts = [t('平均') + ' ' + r.avgChars + t('字'), peakTxt ? t('高频时段') + ' ' + peakTxt : '', t('带媒体') + ' ' + mediaRate + '%', t('样本') + ' ' + r.items.length + t('条')];
    const pr = BC.buildFormulaPrompt(r.items, hitDays, lang(), { kind: hitKind, sortBy: hitSort, statsFacts: facts });
    showFlash(t('正在解读爆款公式…'));
    aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      if (!ok || !text) { const m1 = L3('AI 解读失败，请稍后重试', 'AI analysis failed — please retry', 'AI 解析に失敗しました'); formulaError = { key, msg: m1 }; showFlash(m1); render(); return; }
      const parsed = BC.parseFormula(text);
      if (!parsed.bullets.length) { const m2 = L3('未能解析出有效公式，请重试', 'Could not parse formula — please retry', '有効な公式を解析できませんでした'); formulaError = { key, msg: m2 }; showFlash(m2); render(); return; }
      formulaError = null;
      if (!myFormula || typeof myFormula !== 'object') myFormula = {};
      if (!myFormula.slices) myFormula.slices = {};
      myFormula.slices[key] = { v: BC.FORMULA_VERSION || 2, bullets: parsed.bullets, topics: parsed.topics, at: Date.now(), topSig: BC.topSignature(r.items) }; // C区建议：写回带 v（商店版 copilot.js TOP_FORMULA_VERSION=2），shouldRefreshFormula 版本判据才生效
      myFormula.text = parsed.formula; myFormula.topics = parsed.topics; myFormula.at = Date.now(); myFormula.days = hitDays;
      try { chrome.storage.local.set({ xam_my_formula_v1: myFormula }); } catch (e) {}
      render();
    });
  }
  function draftFromHit(id, sourceEl) {
    const W = G.XAM && G.XAM.workbench;
    if (!W || !W.openWriting) return;
    const tw = hitPool().find((x) => String(x.id) === String(id));
    const text = tw ? t('参考我这条高浏览帖的写法，写一篇新推文：') + tw.text.slice(0, 160) : t('写一篇新推文');
    W.openWriting(text, sourceEl);
  }

  function openDraft(v, sourceEl, mode) {
    const W = G.XAM && G.XAM.workbench;
    if (!W || !W.openWriting) return;
    let text = '';
    if (v === 'me') {
      text = t('帮我写一篇关于近期创作数据的复盘推文');
    } else if (v.indexOf('bench:') === 0) {
      const handle = v.slice(6);
      text = t('参考 @') + handle + t(' 的风格，写一篇新推文');
      // 商店版 main.js:8132 对标自由写带 sourceType:'bm-free'+authorHandle；
      // 前台消费 opts.sourceType 后 headline 走分身自由写文案（view.js:5129 起）。
      W.openWriting(text, sourceEl, { sourceType: 'bm-free', authorHandle: handle, freeWrite: true });
      return;
    } else {
      const tw = radarItems.find((x) => String(x.id) === String(v));
      if (tw) {
        // 商店版 main.js:8492-8512 copilot-open/radar-quote：结构化来源带入，
        // 写引用贴走 quote 模式（quote 模板 + quoteUrl 绑定），不再拼文本预填
        const postUrl = /^https:\/\/(?:www\.)?x\.com\//.test(tw.url || '') ? tw.url
          : /^\d+$/.test(String(tw.id)) ? 'https://x.com/i/status/' + tw.id : '';
        const source = { id: tw.id, authorHandle: tw.authorHandle, authorName: tw.authorName,
          authorAvatar: tw.avatar || '', verified: !!(tw.verified || tw.authorVerified),
          createdAt: tw.createdAt || 0,
          text: tw.text + (C.mediaContextText({ hasVideo: tw.hasVideo, hasImage: !!(tw.thumb || tw.hasImage) }, lang()) ? '\n' + C.mediaContextText({ hasVideo: tw.hasVideo, hasImage: !!(tw.thumb || tw.hasImage) }, lang()) : ''),
          translatedText: tw.translatedText || '',
          url: postUrl, views: tw.views, velocity: tw.velocity,
          likes: tw.likes, reposts: tw.reposts, replies: tw.replies, bookmarks: tw.bookmarks,
          thumb: tw.thumb || '', hasVideo: !!tw.hasVideo, hasImage: !!(tw.thumb || tw.hasImage),
          videoDur: tw.videoDur || 0,
          mediaItems: tw.thumb ? [{ url: tw.thumb, type: tw.hasVideo ? 'video' : 'photo', durationMs: tw.videoDur || 0 }] : [],
          quoted: tw.quoted ? { authorHandle: tw.quoted.handle || '', authorName: tw.quoted.name || '',
            text: tw.quoted.text || '', id: tw.quoted.id || '',
            url: /^\d+$/.test(String(tw.quoted.id || '')) ? 'https://x.com/i/status/' + tw.quoted.id : '' } : null,
          sourceType: 'radar' };
        // 商店版 main.js:8274 radar-quote -> quoteCurrentPost：quoteSelf 引热点帖本身
        if (mode === 'quote') { source.quoteSelf = true; W.openWriting('', sourceEl, { source, task: 'write', style: 'question', mode: 'quote', quoteSelf: true }); }
        else W.openWriting('', sourceEl, { source, task: 'write' });
        return;
      }
    }
    W.openWriting(text, sourceEl);
  }

  /** v1.9.199：X 启动页期间不挂载面板，等主栏出现再显示，避免面板先于页面出现。 */
  function mountWhenReady(cb) {
    const A = G.XAM && G.XAM.appReady;
    if (A && typeof A.whenReady === 'function') A.whenReady(cb);
    else cb();
  }

  function boot() {
    const start = () => {
      if (workbenchStarted) return;
      if (!document.body) { setTimeout(start, 50); return; }
      try {
        ensureRoot();
        workbenchStarted = true;
      } catch (e) {
        console.error('[X-Helper] Workbench mount failed; retrying', e);
        setTimeout(start, 750);
        return;
      }
      if (G.XAM && G.XAM.workbench && G.XAM.workbench.hideWritingDock) G.XAM.workbench.hideWritingDock();
      // 自愈看门狗：X 换 shell 摘掉面板/路由隐藏残留/卡片与 FAB 双隐藏时自动恢复，
      // 防更新后扩展不加载显示（此前只靠 document_idle 一次 repair，错过即永久消失）
      if (!window.__xamWbWatchdog) { window.__xamWbWatchdog = true;
        setInterval(() => { try {
          if (!document.body) return;
          if (!root || !root.isConnected || !$('xam-workbench-root')) {
            root = null; ensureRoot(); applyCollapse(); render(); return;
          }
          const card = root.querySelector('.xwb-card'); const fab = $('xwbFab');
          if (card && fab && card.hidden && fab.hidden) applyCollapse();
          if (root.hidden && C.panelRouteAllowed(location.pathname, panelHandle())) applyVisibility();
        } catch (e) {} }, 2000); }
      loadSpotlightState(); loadProClientState();
      if (brain()) { brain().readGrokQuota().then((q) => { if (q) grokQuota = q; }); }
      loadData(() => { refreshSnapshots(); render(); checkMetricAlerts(); loadVoiceLooks(); });
      loadHotCache();
      startHotSync();
      if (G.XAM.everyVisible) G.XAM.everyVisible(tickBubble, 1000); else setInterval(tickBubble, 1000);
      // 商店版 main.js:3661-3688 路由感知轮询 800ms：handleRouteChange（咱们
      // applyVisibility 内 dockLastPath 比对）+ 面板显隐/嵌入校正 + 热点时间刷新
      setInterval(() => { if (!document.hidden) applyVisibility(); }, 800);
      const wbTick=() => { loadDataSoon([EARN_KEY, EARN_META, DATA_KEY, PROFILE_KEY, 'xam_earnings_content_v1'], () => { if (tab !== 'hot') render(); checkMetricAlerts(); }); };
      // 商店版 main.js:9368-9385：时间文字对齐整分钟刷新（60000-now%60000 自重排），
      // 每 30 秒检查自动同步（对标 bmAutoSync 自带 10 分钟门）；回可见立即补一轮
      const scheduleMinuteRefresh=() => { setTimeout(() => { if (document.visibilityState === 'visible') wbTick(); scheduleMinuteRefresh(); }, 60000 - Date.now() % 60000); };
      scheduleMinuteRefresh();
      setInterval(() => { if (document.visibilityState === 'visible') bmAutoSync(); }, 30000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { wbTick(); bmAutoSync(); }
      });
    };
    mountWhenReady(start);
    // Do not let a stale placeholder or delayed settings read keep the whole
    // workbench off the page. start() is idempotent if appReady wins first.
    setTimeout(start, 1500);
  }

  try {
    G.XAM = G.XAM || {};
    G.XAM.workbench = G.XAM.workbench || {};
    G.XAM.workbench.open = (opts) => {
      // A direct repair path is needed because X can replace its app shell
      // after appReady has fired, leaving a queued callback with no live root.
      try {
        if (!document.body) { setTimeout(() => G.XAM.workbench.open(opts), 250); return; }
        if (!(opts && opts.repair)) collapsed = false; // idle 修复不强行展开用户折叠态
        ensureRoot();
        applyCollapse();
        render();
      } catch (e) {
        console.error('[X-Helper] Workbench reopen failed', e);
      }
    };
    // 素材链接配图服务（原版 main.js findDraftPhotos）：写作面板区可复用
    // 同一实现把候选填入其 draftMedia，UI 渲染仍归各面板原版 cp-media。
    G.XAM.workbench.findDraftPhotos = (text, media, current) =>
      findDraftPhotos(String(text || ''), media || { photos: [] }, typeof current === 'function' ? current : () => true);
    // 通用 AI 调用（风格卡生成等）：走与写稿同一条 background 通道，不另造请求
    G.XAM.workbench.aiChat = (prompt, cb) => {
      try {
        const isObj = prompt && typeof prompt === 'object';
        const system = isObj && prompt.system ? String(prompt.system) : '你是 X 创作者写作助手。严格按用户要求输出，不要多余解释。';
        const user = isObj ? String(prompt.user || '') : String(prompt || '');
        chrome.runtime.sendMessage({ type: 'xam_ai', payload: { system: system, user: user, useStyle: false, useVoice: false, temperature: 0.5, maxTokens: Math.min(3200, Math.max(800, Math.round((system.length + user.length) * 0.8))) } }, (res) => {
          const ok = !!(res && !res.error && (res.text || res.content));
          cb(ok, ok ? String(res.text || res.content) : String((res && res.error) || ''));
        });
      } catch (e) { cb(false, String((e && e.message) || e)); }
    };
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings((s) => { onSettings(s); boot(); });
      G.XAM.settings.onSettings(onSettings);
    } else {
      chrome.storage.local.get(STORE, (r) => { onSettings(r && r[STORE]); boot(); });
    }
    // Mount immediately; settings only control the initial data, not visibility.
    boot();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { console.error('[X-Helper] Workbench bootstrap failed', e); }
})();
