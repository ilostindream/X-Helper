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
  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  const $ = (id) => document.getElementById(id);
  function setReplyDot(on) { const d = $('xwbReplyDot') || document.querySelector('#xwbReply .xwb-reply-dot'); if (d) d.hidden = !on; }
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
  const exactCount = (v) => { const n = C.num(v); return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—'; };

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
      '" role="img" aria-label="' + (dir === 'up' ? t('上升') : t('下降')) + ' ' + amount + '">' +
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + CHANGE_ARROW + '"/></svg>' + amount + '</span>';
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
  let bmDrawer = null, bmSync = null;
  let bmImportOpen = false;
  let bmPresetOpen = false; // 官方精选包面板（与导入/分享面板互斥）
  let earnLoaded = false; // 收益数据是否已完成首次本地读取（骨架屏判定）
  let hotRec = null; // __XAM_HOT_RES__ 最近同步记录（热点限流分型）
  let bmShareOpen = false, bmShareSel = null, bmShareCards = true; // 分享包:开关/已选handle集合(null=全选)/附带风格卡 // 推荐抽屉开关(null=无分身时默认展开) / 同步进度{done,total}
  let tipEl = null, tipFor = null;
  let hitKind = 'short';
  let hitDays = 7;
  let hitSort = 'views';
  let formulaAutoTried = '';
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
  let skillPreview = null; // 技能装配预览 {kind:'single'|'bundle'|'import', title, candidates:[], preview}，确认前不装配
  let studioDraftInputs = {}; // 三屏切换暂存未保存输入
  let compareOut = null, contrastOut = '', resetArm = false, personaLookSel = 'star-blue';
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
    checkRewardsPage();
    if (root.hidden) { try { closeAnalysis(); } catch (e) {} try { closeExposure(); } catch (e) {} try { closeGallery(); } catch (e) {} try { closePatrolSettings(); } catch (e) {} try { closeBreakdown(); } catch (e) {} }   // 残留全屏 portal 一并清，防路由切换后空壳拦截整页点击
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
    }
    syncDockMount();
  }

  // 收益页/付费墙页状态捕获：pending/paused/eligible 标签、达标进度 current/target、
  // Premium 锁定态落 EARN_META（与 earnings-ui 同一存储，合并写不整包覆盖）。
  let rewardsSig = '';
  function checkRewardsPage() {
    try {
      const path = location.pathname || '';
      const onRewards = /^\/i\/jf\/creators\/original_content_rewards/.test(path);
      const SC = G.XAM && G.XAM.EarningsSyncCore;
      if (!SC) return;
      // 只在收益/付费墙/数据分析页读页面文字，避免每 1.2s 全页 innerText
      const relevant = onRewards || /^\/i\/(jf\/creators\/analytics_paywall|account_analytics)/.test(path);
      if (!relevant) return;
      const main = document.querySelector('main');
      const text = main ? String(main.innerText || '') : '';
      const paywall = SC.isAnalyticsPaywall(path, [text]);
      if (!onRewards && !paywall) return;
      let patch = null;
      if (paywall) patch = { analyticsLocked: true };
      if (onRewards && text) {
        const parsed = SC.parseRewardsLines(text.split('\n'));
        if (parsed && (parsed.status !== 'unknown' || parsed.progress.length)) {
          patch = Object.assign({}, patch, {
            status: parsed.status,
            progress: parsed.progress,
            analyticsLocked: parsed.status === 'enrolled' ? false : (patch && patch.analyticsLocked) || false,
          });
          if (parsed.total != null) patch.total = parsed.total;
          if (parsed.nextPayoutDate) patch.nextPayoutDate = parsed.nextPayoutDate;
          if (parsed.payouts.length) patch.payouts = parsed.payouts;
        }
      }
      if (!patch) return;
      const sig = JSON.stringify(patch);
      if (sig === rewardsSig) return;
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
    } catch (e) {}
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
        '<div class="xwb-acct-bar"><span class="xwb-acct-stat"><b id="xwbFollowers">—</b> ' + t('粉丝') + '</span>' +
        '<span class="xwb-acct-dot">·</span><span class="xwb-acct-stat xwb-acct-ver">' + IC.verified + '<b id="xwbVf">—</b> ' + t('蓝V粉丝') + '</span></div>' +
        '</div></div>' +
        '<div class="xwb-tools">' +
          '<span class="xwb-pro-wrap"><span class="xwb-probadge" id="xwbPro" role="button" tabindex="0" title="' + esc(L3('Pro 会员权益', 'Pro Benefits', 'Pro 会員特典')) + '" aria-label="' + esc(L3('Pro 会员权益', 'Pro Benefits', 'Pro 会員特典')) + '"><span class="xwb-pro-mascot" aria-hidden="true">' + Sprite.PRO_MASCOT_SVG + '</span><span id="xwbProText">' + t('开通Pro') + '</span></span>' +
          '<span class="xwb-acct-pop" id="xwbAcctPop" hidden></span></span>' +
          '<button type="button" class="xwb-ico" id="xwbSetup" title="' + t('设置') + '" aria-label="' + t('设置') + '">' + IC.setup + '</button>' +
          '<button type="button" class="xwb-ico" id="xwbCollapse" title="' + t('收起') + '" aria-label="' + t('收起') + '">' + IC.collapse + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="xwb-head-actions">' +
        '<button type="button" id="xwbShare" title="' + esc(L3('分享数据卡片', 'Share stats card', 'データカードをシェア')) + '" aria-label="' + esc(L3('分享数据卡片', 'Share stats card', 'データカードをシェア')) + '">' + IC.share + '<span>' + t('分享数据') + '</span></button>' +
        '<button type="button" id="xwbReply" title="' + esc(L3('评论区巡检 · 批量起草回复', 'Reply Patrol · Batch draft comments', 'コメント巡回 · 一括返信下書き')) + '" aria-label="' + esc(L3('评论区巡检 · 批量起草回复', 'Reply Patrol · Batch draft comments', 'コメント巡回 · 一括返信下書き')) + '">' + IC.reply + '<span>' + t('评论巡检') + '</span><i class="xwb-reply-dot" hidden aria-hidden="true"></i></button>' +
        '<button type="button" id="xwbRefresh" title="' + t('立即同步') + '" aria-label="' + t('立即同步') + '">' + IC.refresh + '<span>' + t('立即同步') + '</span></button>' +
      '</div>' +
      '<div class="xwb-tabs" role="tablist">' +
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
        setTimeout(() => { setSyncBtnState(false); loadData(() => { render(); showFlash(msg); }); }, wait);
      };
      if (S && typeof S.now === 'function') {
        S.now().then((r) => {
          const ops = (r && r.ops) || [];
          if (ops.indexOf('overview') >= 0 || ops.indexOf('content') >= 0) {
            setTimeout(() => finish(t('同步完成')), 700); // 等 onCapture 落盘
          } else finish(t('已刷新本地数据'));
        }).catch(() => finish(t('已刷新本地数据')));
      } else finish(t('已刷新本地数据'));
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
      if (e.key === 'Escape' && acctMenuOpen) { setAcctMenu(false); const p = $('xwbPro'); if (p) p.focus({ preventScroll: true }); }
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
      window.addEventListener('resize', () => { if (updateCtrl) updateCtrl.reposition(root); });
      window.addEventListener('scroll', () => { if (updateCtrl) updateCtrl.reposition(root); }, true);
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
      else if (a === 'bench-group') { bmGroup = v; render(); }
      else if (a === 'bm-range') { bmRange = C.num(v) || 7; render(); }
      else if (a === 'bm-sort') { bmSort = v; render(); }
      else if (a === 'bm-list-sort') { bmListSort = v; render(); }
      else if (a === 'bench-open') { bmDetail = v; render(); const BC0 = G.XAM && G.XAM.BenchmarksCore; const bm0 = BC0 && benchState && BC0.findBenchmark(benchState, v); if (bm0 && (!bm0.avatar || !(bm0.posts || []).length || !BC0.isCacheFresh(bm0, Date.now())) && !bmLoading[String(v).toLowerCase()]) bmFetchOne(v, true); }
      else if (a === 'bench-back') { bmDetail = ''; render(); }
      else if (a === 'bench-add') addBenchmark();
      else if (a === 'bench-add-h') addBenchmarkHandle(v);
      else if (a === 'bench-remove') removeBenchmark(v);
      else if (a === 'bm-preset') { bmPresetOpen = !bmPresetOpen; if (bmPresetOpen) { bmImportOpen = false; bmShareOpen = false; } render(); }
      else if (a === 'bm-preset-all') bmImportPreset();
      else if (a === 'bm-drawer') { bmDrawer = !(bmDrawer == null ? !benchmarks.length : bmDrawer); render(); }
      else if (a === 'bm-add-preset') { addBenchmarkHandle(v); }
      else if (a === 'bm-add-track') { const BC = G.XAM && G.XAM.BenchmarksCore; if (BC && benchState) { const r = BC.addPresetTrack(benchState, v, Date.now()); persistBench(); showFlash(r.total ? t('已加入') + ' ' + r.total + ' ' + t('位') : t('全部已加入')); render(); bmSyncBatch(BC.pickNextStaleBenchmarks(benchState, Date.now(), { staleMs: 0, maxCount: 8 })); } }
      else if (a === 'bm-write') { const BC = G.XAM && G.XAM.BenchmarksCore; const bm = BC && benchState && BC.findBenchmark(benchState, v); if (bm && !BC.isCacheFresh(bm, Date.now())) bmFetchOne(v, true); if (BC && benchState && BC.recordVoiceWrite) { BC.recordVoiceWrite(benchState, v, Date.now()); persistBench(); } bmSetVoice(v); openDraft('bench:' + v, act); }
      else if (a === 'bm-fetch') bmFetchOne(v);
      else if (a === 'bm-fetch-all') bmFetchAll();
      else if (a === 'bm-export') { bmShareOpen = !bmShareOpen; if (bmShareOpen) { bmPresetOpen = false; bmImportOpen = false; } if (bmShareOpen) bmShareSel = new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); render(); } // 每次打开按当前名单默认全选
      else if (a === 'bm-share-chip') { if (!bmShareSel) bmShareSel = new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); const k = String(v).toLowerCase(); if (bmShareSel.has(k)) bmShareSel.delete(k); else bmShareSel.add(k); render(); }
      else if (a === 'bm-share-cards') { bmShareCards = !bmShareCards; render(); }
      else if (a === 'bm-share-copy') bmExportPack();
      else if (a === 'bm-import') { bmImportOpen = !bmImportOpen; if (bmImportOpen) { bmPresetOpen = false; bmShareOpen = false; } else bmImportPreview = null; render(); }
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
      else if (a === 'bm-insight') bmGenInsight(v);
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
      else if (a === 'hit-kind') { hitKind = v; render(); }
      else if (a === 'hit-days') { hitDays = C.num(v) || 7; render(); }
      else if (a === 'hit-sort') { hitSort = v; render(); }
      else if (a === 'hit-draft') draftFromHit(v, act);
      else if (a === 'my-formula') genMyFormula(true);
      else if (a === 'topic-draft') { const W=G.XAM&&G.XAM.workbench; if(W&&W.openWriting) W.openWriting(v, act); }
      else if (a === 'set-back' || a === 'set-cancel') closePanelSettings();
      else if (a === 'set-tab') { wbSetTab = v; wbClearArm = false; render(); }
      else if (a === 'set-mode') { wbDraft.wbDisplayMode = v; render(); }
      else if (a === 'set-lang') { wbDraft.lang = v; render(); }
      else if (a === 'tz-toggle') { tzPopOpen = !tzPopOpen; if (!tzPopOpen) tzQuery = ''; render(); if (tzPopOpen) { const inp = $('xwbTzQuery'); if (inp) inp.focus(); } }
      else if (a === 'tz-pick') { wbDraft.timezone = v; tzPopOpen = false; tzQuery = ''; render(); }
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
      else if (a === 'celebrate-home') { markCelebrated(); celebrateStep = 1; celebratePersonaDraft = null; setHomeHintPending(); render(); }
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
      else if (a === 'voice-look') setVoiceLook(v);
      else if (a === 'diag-export') exportDiagnostic();
      else if (a === 'topic-add' || a === 'topic-toggle') toggleHotTopic(v);
      else if (a === 'hot-less') { // 单帖粒度：只隐藏这一条，不误伤整作者；toast 可撤销
        const r = C.dismissHotPost(studioLib, v); studioLib = r.lib; persistStudio(); render();
        if (r.changed) showUndo(t('已隐藏这条帖子'), () => { studioLib = C.undismissHotPost(studioLib, v).lib; persistStudio(); render(); });
      }
      else if (a === 'lib-kind') { studioKind = v; render(); }
      else if (a === 'studio-write') openSprite(act);
      else if (a === 'studio-goto-hot') { tab = 'hot'; render(); }
      else if (a === 'studio-screen') {
        // 切屏前暂存未保存输入（分身设定/文章/对比/技能导入），渲染时回填不丢
        ['xwbProfAudience','xwbProfTone','xwbProfMethod','xwbArticleTopic','xwbArticleMaterial','xwbCompareTopic','xwbSkillImport'].forEach((id) => { const el = $(id); if (el) studioDraftInputs[id] = el.value; });
        studioScreen = ['works', 'skills', 'profile'].indexOf(v) >= 0 ? v : 'works';
        render();
        const bd = $('xwbBody'); if (bd) bd.scrollTop = 0;
      }
      else if (a === 'studio-scroll') { studioScreen = v === 'xwbProfileCard' ? 'profile' : 'skills'; render(); }
      else if (a === 'lib-search') { const inp = $('xwbLibQuery'); studioQuery = inp ? inp.value.trim() : ''; render(); }
      else if (a === 'lib-remove') { const before = studioLib; studioLib = C.libraryRemove(studioLib, studioKind, v); persistStudio(); render(); showUndo(t('已移除'), () => { studioLib = before; persistStudio(); render(); }); }
      else if (a === 'lib-write') { const it = (studioLib && studioLib[studioKind] || []).find((x) => x.id === v); const W = G.XAM && G.XAM.workbench; if (it && W && W.openWriting) W.openWriting(it.text || it.title, act); }
      else if (a === 'lib-add-manual') addManualTopic();
      else if (a === 'skill-toggle') toggleSkill(v);
      else if (a === 'skill-bundle') equipArticleBundle();
      else if (a === 'skill-confirm') confirmSkillPreview();
      else if (a === 'skill-preview-cancel') { skillPreview = null; render(); }
      else if (a === 'learn-day') { studioDay = v; render(); }
      else if (a === 'skill-import') importSkillText();
      else if (a === 'article-run') runArticle();
      else if (a === 'article-save') saveArticleDraft();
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
      else if (a === 'celebrate-skip') { markCelebrated(); celebrateStep = 1; setHomeHintPending(); render(); }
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
      if (e.target.id === 'xwbCelePersona') celebratePersonaDraft = e.target.value.slice(0, 2000);
      if (e.target.id === 'xwbTrialUrl') proTrialUrlDraft = e.target.value;
      if (e.target.id === 'xwbBmCardEdit' && bmCardEdit) { bmCardEdit.draft = e.target.value; const cc = $('xwbBmCardCount'); if (cc) cc.textContent = e.target.value.length + '/800'; }
    });
    ($('xwbBody') || { addEventListener() {} }).addEventListener('keydown', (e) => {
      if (C.isImeEvent(e)) return;
      if (e.target.id === 'xwbBmCardEdit') {
        if (e.key === 'Escape') { e.preventDefault(); bmCardEdit = null; render(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); bmSaveStyleCard(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { const b = root.querySelector('[data-act="polish-run"],[data-act="insight-run"],[data-act="ask-run"]'); if (b) { e.preventDefault(); b.click(); } return; }
      if (e.key === 'Enter' && e.target.id === 'xwbBenchInput') addBenchmark();
      if (e.key === 'Enter' && e.target.id === 'xwbLibQuery') { studioQuery = e.target.value.trim(); render(); }
      if (e.key === 'Enter' && e.target.id === 'xwbBenchSearch') { bmQuery = e.target.value.trim().toLowerCase(); render(); }
      if (e.key === 'Escape') closeExposure();
      const rb = e.target.closest && e.target.closest('[role="button"][data-act]');
      if (rb && (e.key === 'Enter' || e.key === ' ') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); rb.click(); return; }
      const tabEl = e.target.closest && e.target.closest('[role="tab"]');
      if (tabEl && ['ArrowLeft','ArrowRight','Home','End'].indexOf(e.key) >= 0) {
        const tabs = Array.from(root.querySelectorAll('[role="tab"]')); const i = tabs.indexOf(tabEl);
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        e.preventDefault(); tabs[j].click(); const nt = root.querySelectorAll('[role="tab"]')[j]; if (nt) nt.focus();
      }
    });
    if (firstBind) document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && expPortal && expPortal.innerHTML) closeExposure(); });
    // 弹窗焦点陷阱：aria-modal 弹窗打开时 Tab 只在弹窗内循环，Esc 关巡检设置
    if (firstBind) document.addEventListener('keydown', (e) => {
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
            media: Array.isArray(tw.media) && tw.media.length ? 'photo' : 'none',
            isReply: tw.kind === 'reply', isRetweet: tw.kind === 'rt',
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
    if (btn) btn.dataset.mood = heroState.mood || 'idle';
    const bubble = wrap.querySelector('.xwb-scribe-bubble');
    if (bubble) {
      bubble.classList.toggle('is-reaction', heroState.kneading || heroState.springing || heroState.reacting);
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
    if (W && W.openWriting) W.openWriting('', sourceEl);
  }
  // 精灵在左侧写稿（away）时点占位/悬浮菜单收回写作面板（对齐原版 hero recall）
  function recallSprite() {
    const W = G.XAM && G.XAM.workbench;
    if (W && W.closeWriting) W.closeWriting();
  }
  function openInsight() {
    analysisOpen = true; analysisHistOpen = false; analysisHistAll = false;
    renderAnalysis();
    requestAnimationFrame(() => { const b = analysisPortal && analysisPortal.querySelector('[data-analysis="run"]'); if (b) b.focus({ preventScroll: true }); });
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
      '<button type="button" class="xwb-analysis-sug' + (analysisQ === q ? ' on' : '') + '" data-analysis="suggest" data-v="' + esc(q) + '">' + esc(t(q)) + '</button>').join('');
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
      '<input id="xwbAnalysisQ" class="xwb-analysis-input" type="text" autocomplete="off" value="' + esc(analysisQ) + '" placeholder="' + esc(t('输入你想了解的问题（选填）')) + '">' +
      (analysisOut ? '<div class="xwb-ai-out xwb-analysis-out">' + esc(analysisOut) + '</div>' : '') +
      '<button type="button" class="xwb-analysis-run" data-analysis="run"' + (analysisBusy ? ' disabled' : '') + '>' + ic('sparkle') + ' ' + esc(analysisBusy ? t('分析中…') : t('开始分析')) + '</button>' +
      '</div></section></div>';
    analysisPortal.querySelectorAll('[data-analysis]').forEach((el) => el.addEventListener('click', (ev) => {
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
      if (act === 'topic') { const inp = analysisPortal.querySelector('#xwbAnalysisQ'); analysisQ = inp ? inp.value : analysisQ; analysisTopic = v; renderAnalysis(); return; }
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
      histMenu.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.classList.contains('xwb-ask-hist')) { e.preventDefault(); e.target.click(); return; }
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
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !C.isImeEvent(e)) { e.preventDefault(); runAnalysis(); } });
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
      if (payDay) sub = payDay.slice(5).replace('-', '.') + ' ' + t('发放') +
        (days != null && days >= 0 ? ' · ' + (days === 0 ? t('今天') : days + ' ' + t('天后')) : '');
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
      } else if (barPill) bar = '<div class="xwb-mini-bar-row">' + barPill + '</div>';
    } else if (e.verified90 || e.verifiedFollowers || (e.progress && e.progress.length)) {
      // 未开通原创奖励：达标进度两列 + 进度条，优先读收益页 current/target
      const pp = pageProgressOf(e);
      const imp = pp.impressions ? pp.impressions.current : (e.verified90 || 0);
      const fol = pp.followers ? pp.followers.current : (e.verifiedFollowers || 0);
      const impT = pp.impressions && pp.impressions.target > 0 ? pp.impressions.target : C.ELIGIBILITY_THRESHOLDS.verifiedImpressions90d;
      const folT = pp.followers && pp.followers.target > 0 ? pp.followers.target : C.ELIGIBILITY_THRESHOLDS.verifiedFollowers;
      sub = e.status === 'eligible' ? t('已达标，可以申请')
        : e.status === 'pending' ? t('审核中')
        : e.status === 'paused' ? t('收益已暂停，详见收益页')
        : imp >= impT ? t('曝光已达标') : t('开通原创内容奖励进度');
      stats = '<div class="xwb-mini-row">' +
        stat(t('90天认证曝光'), C.count(imp, lang()) + '<small> / ' + C.count(impT, lang()) + '</small>', 'blue') +
        stat(t('认证粉丝'), C.count(fol, lang()) + '<small> / ' + C.count(folT, lang()) + '</small>') +
        '</div>';
      bar = '<div class="xwb-mini-bar"><span style="width:' + Math.round(Math.min(1, imp / impT) * 100) + '%"></span></div>';
    } else if (dm.last7) {
      stats = '<div class="xwb-mini-row">' + stat(t('近7天认证曝光'), '+' + C.count(dm.last7.impV, lang()), 'blue') + '</div>';
    }
    // 爆款行：近 hitDays 天本人最高曝光帖（与数据页爆款榜同一池子/口径）
    let hot = '';
    try {
      const r = C.buildHitPosts(hitPool(), account ? account.handle : '', Date.now(), { days: hitDays, sortBy: 'views', kind: hitKind });
      const top = r && r.items && r.items[0];
      if (top) hot = '<div class="xwb-mini-hot"><span class="xwb-mini-tag">' + hitDays + esc(t('天爆款')) + '</span><b>' +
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
  function setSyncText(msg, ok, state) {
    const sync = $('xwbSync');
    if (!sync) return;
    sync.className = 'xwb-sync xwb-sync-st' + (state ? ' st-' + state : ok ? ' st-ok' : '');
    sync.innerHTML = '<i></i><span>' + esc(msg) + '</span>';
    // 原生 title 两行明细照原版 view.js:495-525（曝光/收益各自同步时间）
    const ov = C.num(earnMeta && (earnMeta.overviewUpdatedAt || earnMeta.updatedAt));
    const oc = C.num(earnMeta && earnMeta.updatedAt);
    const ago = (ts) => ts > 0 ? C.ago(ts, Date.now(), lang()) : '—';
    sync.title = L3('曝光同步于 ' + ago(ov) + '\n收益同步于 ' + ago(oc),
      'Views synced ' + ago(ov) + '\nEarnings synced ' + ago(oc),
      '表示数同期 ' + ago(ov) + '\n収益同期 ' + ago(oc));
  }
  let undoState = null, undoTimer = null;
  function showUndo(msg, restore) {
    undoState = { restore };
    let el = document.getElementById('xwbUndoToast');
    if (!el) { el = document.createElement('div'); el.id = 'xwbUndoToast'; el.className = 'xwb-undo-toast'; document.body.appendChild(el); }
    el.innerHTML = '<span></span><button type="button"></button>';
    el.querySelector('span').textContent = msg;
    const btn = el.querySelector('button'); btn.textContent = t('撤销');
    btn.onclick = () => { const u = undoState; undoState = null; el.remove(); if (u && u.restore) u.restore(); };
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { undoState = null; const e2 = document.getElementById('xwbUndoToast'); if (e2) e2.remove(); }, 6000);
    btn.focus();
  }
  function showFlash(msg) {
    if (flashTimer) clearTimeout(flashTimer);
    setSyncText(msg, true);
    flashTimer = setTimeout(render, 1800);
  }

  function markHotPool(views, createdMs) {
    // 原版 radar.updatedAt 随 merge 更新，状态行据此显示「x更新」而非浏览提示
    if (views >= 500 && createdMs >= Date.now() - 86400000) hotPoolUpdatedAt = Date.now();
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
      views, mediaCount: media.length,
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
        chrome.storage.local.set({ [HOT_CACHE_KEY]: { items, updatedAt: hotPoolUpdatedAt } });
      } catch (e) {}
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
          text: (own('[data-testid="tweetText"]') || {}).textContent || '',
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
          try { chrome.storage.local.set({ [HOT_RES]: hotRec }); } catch (e) {}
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
  function paintFollowers() {
    const fol = $('xwbFollowers');
    // 总数绝不空白：>0 显精确数，未知显 —（不显 0/空串误导）
    if (fol && account) fol.textContent = Number(account.followers) > 0 ? exactCount(account.followers) : '—';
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
      if (has(STUDIO_KEY)) { studioLib = C.normalizeLibrary(r[STUDIO_KEY]); studioSnapIds = studioIdSets(studioLib); } // 部分加载未读该键时绝不置空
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
      const tag = rowAuto ? '<span class="xwb-tz-tag">' + esc(t('默认')) + '</span>'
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
    const sub = isAuto ? '<span class="xwb-tz-tag">' + esc(t('默认')) + '</span>'
      : (meta.region ? '<span class="xwb-tz-reg">' + esc(meta.region) + '</span>' : '');
    return '<div class="xwb-tz-picker">' +
      '<button type="button" class="xwb-tz-trigger' + (tzPopOpen ? ' open' : '') + '" data-act="tz-toggle" aria-haspopup="listbox" aria-expanded="' + tzPopOpen + '">' +
      '<span class="xwb-tz-trig-flag">' + flagIconHtml(meta.flag) + '</span>' +
      '<span class="xwb-tz-trig-main"><span class="xwb-tz-opt-city">' + esc(meta.city) + '</span><span class="xwb-tz-trig-sub">' + sub + '</span></span>' +
      '<span class="xwb-tz-offset">' + esc(meta.offset) + '</span>' +
      '<svg class="xwb-tz-chev" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      (tzPopOpen ? '<div class="xwb-tz-pop" role="listbox" aria-label="' + esc(t('选择时区')) + '">' +
        '<div class="xwb-tz-search-wrap"><svg class="xwb-tz-search-ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>' +
        '<input type="text" id="xwbTzQuery" class="xwb-tz-search-inp" placeholder="' + esc(t('搜索城市、地区或 UTC+8…')) + '" autocomplete="off" spellcheck="false" value="' + esc(tzQuery) + '"></div>' +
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
      lang: ['auto', 'zh', 'en'].indexOf(settings.lang) >= 0 ? settings.lang : 'auto', // 商店版 view.js renderSettings：仅 auto/zh/en，其余归 auto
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
      replyReviewWindowHours: [12, 24, 48, 72, 168].indexOf(Number(settings.replyReviewWindowHours)) >= 0 ? Number(settings.replyReviewWindowHours) : 24,
      replyReviewBatchLimit: [3, 5, 8, 10].indexOf(Number(settings.replyReviewBatchLimit)) >= 0 ? Number(settings.replyReviewBatchLimit) : 5,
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
  function closePanelSettings() { wbSetOpen = false; wbDraft = null; wbClearArm = false; tzPopOpen = false; tzQuery = ''; render(); }
  function savePanelSettings() {
    if (!wbDraft) return;
    if (!wbDraft.personaLoaded && !wbDraft.personaDirty) { showFlash(t('保存失败，请重试')); return; }
    const patch = Object.assign({}, wbDraft, { wbModeV: 2, tzV: 2 }); // 显式选择后不再被默认值迁移覆盖
    const persona = String(patch.persona || '').slice(0, 2000); delete patch.persona; delete patch.mutedUntil; delete patch.personaLoaded; delete patch.personaDirty;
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
    const syncLine = lastSyncAt ? C.ago(lastSyncAt, Date.now(), lang()) + t('已同步') : t('本地数据');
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
      const warn = m.empty
        ? '<div class="xwb-set-note">' + esc(L3('本周额度已用尽，可等待下周重置', 'Weekly quota used up — wait for weekly reset', '今週の枠を使い切りました。来週のリセットをお待ちください')) + '</div>'
        : (m.low ? '<div class="xwb-set-note">' + esc(L3('余量偏低，可随时切换 Pro 云端或自定义 API', 'Running low — switch to Pro Cloud or Custom API anytime', '残量少なめ。Pro クラウド / カスタム API へ切替可能')) + '</div>' : '');
      return '<div class="xwb-set-note" data-grok-quota-box>' +
        esc(L3('本周剩余 ' + rem + '%', rem + '% left this week', '今週残り ' + rem + '%')) +
        ' · ' + esc(resetStr ? L3(resetStr + ' 重置', 'Resets ' + resetStr, resetStr + ' リセット') : L3('每周自动重置', 'Resets weekly', '毎週リセット')) +
        ' <button type="button" class="xwb-patrol-more" data-act="refresh-grok-quota" title="' + esc(L3('刷新额度', 'Refresh quota', '枠を更新')) + '"' + (grokQuotaBusy ? ' disabled' : '') + '>' + esc(L3('刷新额度', 'Refresh quota', '枠を更新')) + '</button>' +
        '<span class="xwb-elig-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + rem + '"><i style="width:' + rem + '%"></i></span>' + warn + '</div>';
    }
    return '<div class="xwb-set-note" data-grok-quota-box><span>' +
      esc(grokQuotaBusy ? L3('正在读取本周额度…', 'Reading weekly quota…', '今週の枠を取得中…') : L3('暂未读取到本周额度，可正常使用免费额度', 'Weekly quota not read yet — free usage still works', '今週の枠は未取得。無料利用は可能です')) + '</span>' +
      ' <button type="button" class="xwb-patrol-more" data-act="refresh-grok-quota"' + (grokQuotaBusy ? ' disabled' : '') + '>' + esc(t('刷新')) + '</button></div>';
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
    const top = (myPosts || []).slice().sort((a, b) => C.num(b.views) - C.num(a.views))[0];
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
      top: top ? { text: top.text || '', impressions: top.views } : null,
      now: Date.now(),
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

  /* ---------- 庆祝第二步保存 / 完成定位提示（遗漏#16/#18） ---------- */
  function saveCelebratePersona(later) {
    const ta = $('xwbCelePersona');
    const persona = String((ta ? ta.value : celebratePersonaDraft) || '').slice(0, 2000);
    const finish = () => {
      markCelebrated();
      celebrateStep = 1; celebratePersonaDraft = null;
      setHomeHintPending();
      showFlash(L3('小精灵设定已保存', 'Sprite persona saved', '精霊設定を保存しました'));
      scheduleProAutoSync();
      render();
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
    if (spotlightEl) { spotlightEl.remove(); spotlightEl = null; }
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
  // 全屏聚光灯：暗罩 clip-path 挖孔 + 高亮环 + 定位提示卡（照原版 syncSpotlight）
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
      panelOpen: wbSetOpen || wbMemberOpen,
      collapsed,
    });
    if (!step) { hideSpotlight(); return; }
    const target = step === 'homeCard'
      ? root.querySelector('.xwb-card') || root
      : root.querySelector('[data-onboard-target="' + step + '"]');
    if (!target) { hideSpotlight(); return; }
    const r = target.getBoundingClientRect();
    if (r.width < 10 || r.height < 10 || r.bottom <= 0 || r.top >= window.innerHeight) { hideSpotlight(); return; }
    const cfg = OC.SPOTLIGHT_STEPS[step];
    const en = lang() === 'en';
    if (!spotlightEl) {
      spotlightEl = document.createElement('div');
      spotlightEl.className = 'xwb-spotlight spot-wrap show';
      spotlightEl.setAttribute('role', 'dialog');
      spotlightEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(spotlightEl);
    }
    spotlightStepShown = step;
    const pad = 4;
    const left = Math.max(0, Math.round(r.left - pad)), top = Math.max(0, Math.round(r.top - pad));
    const right = Math.min(window.innerWidth, Math.round(r.right + pad));
    const bottom = Math.min(window.innerHeight, Math.round(r.bottom + pad));
    const tipW = 268;
    let tipLeft = left >= tipW + 20 ? left - tipW - 14 : Math.min(window.innerWidth - tipW - 12, right + 14);
    if (tipLeft < 12) tipLeft = 12;
    const tipTop = Math.max(12, Math.min(window.innerHeight - 170, Math.round(top + (bottom - top) / 2 - 70)));
    spotlightEl.innerHTML =
      '<div class="xwb-spot-dim spot-dim" style="clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,' +
        left + 'px ' + top + 'px,' + right + 'px ' + top + 'px,' + right + 'px ' + bottom + 'px,' + left + 'px ' + bottom + 'px,' + left + 'px ' + top + 'px)"></div>' +
      '<div class="xwb-spot-ring spot-ring" style="left:' + left + 'px;top:' + top + 'px;width:' + (right - left) + 'px;height:' + (bottom - top) + 'px"></div>' +
      '<div class="xwb-spot-tip spot-tip" style="left:' + tipLeft + 'px;top:' + tipTop + 'px">' +
      '<div class="xwb-spot-badge spot-badge">' + esc(en ? cfg.badgeEn : cfg.badgeZh) + '</div>' +
      '<div class="xwb-spot-title spot-title">' + esc(en ? cfg.titleEn : cfg.titleZh) + '</div>' +
      '<div class="xwb-spot-desc spot-desc">' + esc(en ? cfg.descEn : cfg.descZh) + '</div>' +
      '<div class="xwb-spot-foot spot-foot">' +
      (cfg.href ? '<a class="xwb-spot-hint" href="' + esc(cfg.href) + '" target="_blank" rel="noopener noreferrer">' + esc(en ? cfg.hintEn : cfg.hintZh) + '</a>' : '<span></span>') +
      '<button type="button" class="xwb-spot-skip spot-skip' + (step === 'homeCard' ? ' primary' : '') + '" data-spot-dismiss>' +
      esc(step === 'homeCard' ? L3('知道了', 'Got it', '了解') : L3('稍后再说', 'Later', '後で')) + '</button></div></div>';
    spotlightEl.querySelector('[data-spot-dismiss]').addEventListener('click', dismissSpotlight);
    spotlightEl.querySelector('.xwb-spot-dim, .spot-dim').addEventListener('click', dismissSpotlight);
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
      '<div class="xwb-mem-licrow"><button type="button" class="xwb-set-save" data-act="mem-sync-push"' + (proBusy ? ' disabled' : '') + '>' + esc(L3('云端备份', 'Back up to cloud', 'クラウドへバックアップ')) + '</button>' +
      '<button type="button" class="xwb-set-save" data-act="mem-sync-pull"' + (proBusy ? ' disabled' : '') + '>' + esc(L3('云端恢复', 'Restore from cloud', 'クラウドから復元')) + '</button></div>' +
      '<div class="xwb-set-label">' + esc(L3('官方分身包', 'Official creator packs', '公式クリエイターパック')) + '</div>' + packsHtml +
      '<button type="button" class="xwb-patrol-more" data-act="mem-packs">' + esc(L3('联网更新分身包', 'Update packs online', 'パックをオンライン更新')) + '</button>' +
      '<div class="xwb-set-label">' + esc(L3('分享得试用', 'Share for a trial', 'シェアでトライアル')) + '</div>' +
      '<div class="xwb-set-note">' + esc(trialTxt) + '</div>' +
      '<div class="xwb-mem-licrow"><input id="xwbTrialUrl" class="xwb-mem-licinput" type="url" autocomplete="off" spellcheck="false" placeholder="https://x.com/账号/status/数字" value="' + esc(proTrialUrlDraft || '') + '">' +
      '<button type="button" class="xwb-set-save" data-act="mem-trial-submit"' + (proBusy ? ' disabled' : '') + '>' + esc(L3('提交审核', 'Submit for review', '審査に提出')) + '</button>' +
      '<button type="button" class="xwb-set-save" data-act="mem-trial-status"' + (proBusy ? ' disabled' : '') + '>' + esc(L3('查状态', 'Check status', '状態確認')) + '</button></div>';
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
        plan('quarterly', '季付', '¥45', '/季', '约 ¥15/月', false) +
        plan('annual', '年付', '¥128', '/年', '约 ¥10.7/月', true) +
      '</div>' +
      '<button type="button" class="xwb-mem-buy" data-act="mem-buy">' + esc(t('去官网开通')) + ' ↗</button>' +
      '<div class="xwb-pay-row" role="list" aria-label="' + esc(L3('支持的支付方式', 'Supported payment methods', '対応支払い方法')) + '">' +
      (lang() === 'en'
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
      perk('Pro 云端 AI', '每日 100 次官方稳定出稿，无需自备 Key', perks.wand) +
      perk('云同步备份', '对标库、风格卡与偏好云端备份，换设备一键恢复', perks.sync) +
      perk('官方分身包', '精选创作者分身包联网更新，一键安装', perks.pack) +
      perk('高级功能解锁', '账号情报高级、流速过滤、内容屏蔽、文章导入、网站联动同步', Sprite.PRO_MASCOT_MINI_SVG) +
      '<div class="xwb-set-note">' + esc(L3('免费 X Grok 与自备 Key 不限量；Pro 托管每日 100 次；到期后自动降级为免费版，不删任何数据', 'Free X Grok & your own key are unlimited; Pro hosted AI 100/day; expiry downgrades to free, no data deleted', '無料 X Grok と自前キーは無制限。Pro クラウドは1日100回。期限後は無料版へ、データは消えません')) + '</div>' +
      renderProClientSections(isPro) +
      '<div class="xwb-set-label">' + esc(t('激活码')) + '</div>' +
      '<div class="xwb-mem-licrow"><input id="xwbLicKey" class="xwb-mem-licinput" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(t('粘贴 XH1. 开头的激活码')) + '">' +
      '<button type="button" class="xwb-set-save" data-act="mem-activate">' + esc(t('激活')) + '</button></div>' +
      (wbLicMsg ? '<div class="xwb-set-note">' + esc(wbLicMsg) + '</div>' : '') +
      (isPro ? '<button type="button" class="xwb-set-clear" data-act="mem-clear">' + esc(t('清除注册许可')) + '</button>' : '') +
      '</div>';
  }

  /* 评论区巡检设置弹窗（对齐原版：时间范围/卡片数/提醒频率/回复分身/免回复黑名单）。
   * 完成即落盘（设置 + 黑名单账本），立即巡检先落盘再召唤巡检。 */
  function patrolSeg(key, opts) {
    return '<div class="xwb-patrol-segs">' + opts.map(([v, label]) =>
      '<button type="button" class="xwb-patrol-seg' + (String(patrolDraft[key]) === String(v) ? ' on' : '') +
      '" data-patrol="' + key + '" data-v="' + v + '">' + esc(t(label)) + '</button>').join('') + '</div>';
  }
  function openPatrolSettings() {
    const src = wbDraft || settings;
    patrolDraft = {
      replyReviewWindowHours: [12, 24, 48, 72, 168].indexOf(Number(src.replyReviewWindowHours)) >= 0 ? Number(src.replyReviewWindowHours) : 24,
      replyReviewBatchLimit: [3, 5, 8, 10].indexOf(Number(src.replyReviewBatchLimit)) >= 0 ? Number(src.replyReviewBatchLimit) : 5,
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
      return '<button type="button" class="xwb-patrol-voice' + (on ? ' on' : '') + '" data-patrol="voice" data-v="' + esc(handle) + '"' + (handle ? ' title="@' + esc(handle) + '"' : '') + '>' +
        ava + '<span>' + esc(name || ('@' + handle)) + '</span></button>';
    };
    const benchList = (benchState && Array.isArray(benchState.list) && benchState.list.length)
      ? benchState.list : benchmarks;
    let voices = voiceChip('', t('我的风格'), account && account.avatar);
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
          '<button type="button" data-patrol="bl-remove" data-v="' + esc(h) + '" title="' + esc(L3('移出黑名单', 'Remove from blocklist', 'ブロックリストから外す')) + '" aria-label="' + esc(L3('移出黑名单', 'Remove from blocklist', 'ブロックリストから外す')) + '">' + ic('trash') + '</button></span>'; }).join('') + '</div>'
      : '';
    patrolPortal.innerHTML =
      '<div class="xwb-patrol-backdrop" data-patrol="backdrop">' +
      '<section class="xwb-patrol-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('评论区巡检设置')) + '">' +
      '<header><span class="xwb-patrol-mascot" aria-hidden="true">' + (Sprite.MASCOT_MINI_SVG || Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
      '<div><b>' + esc(t('评论区巡检设置')) + '</b><span>' + esc(t('调整未回复回看时间、单批起草数与免回复黑名单')) + '</span></div>' +
      '<button type="button" class="xwb-patrol-x" data-patrol="close" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">×</button></header>' +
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
      '<span>' + esc(t('暂无拉黑账号；审查卡片点「不再回复」或下方添加都会自动过滤')) + '</span>' + blChips +
      '<div class="xwb-patrol-blrow"><input id="xwbPatrolBlInput" type="text" autocomplete="off" spellcheck="false" placeholder="' + esc(t('输入 @handle 加入不再回复名单')) + '">' +
      '<button type="button" data-patrol="bl-add">' + esc(t('拉黑')) + '</button></div></div>' +
      '</div>' +
      '<footer><button type="button" class="xwb-patrol-run" data-patrol="run">' + esc(t('立即巡检')) + ' →</button>' +
      '<span></span><button type="button" class="xwb-patrol-done" data-patrol="done">' + esc(t('完成')) + '</button></footer>' +
      '</section></div>';
    patrolPortal.querySelectorAll('[data-patrol]').forEach((el) => el.addEventListener('click', (ev) => {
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
      if (e.key === 'Enter') {
        const btn = patrolPortal.querySelector('[data-patrol="bl-add"]');
        if (btn) btn.click();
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
    try { return String(chrome.runtime.getManifest().version || '').replace(/^v/, ''); } catch (e) { return ''; }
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
    b.classList.add('has-update');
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
      b.textContent = label;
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
        wbSetOpen || wbMemberOpen || analysisOpen) {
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
  function renderPanelSettings() {
    const d = wbDraft || {};
    const modeCard = (v, title, desc, dock) =>
      '<button type="button" class="xwb-set-mode' + (d.wbDisplayMode === v ? ' on' : '') + '" data-act="set-mode" data-v="' + v + '">' +
      (dock ? MODE_SVGS.sidebar : MODE_SVGS.float) +
      '<b>' + esc(t(title)) + '</b><span>' + esc(t(desc)) + '</span></button>';
    const langBtn = (v, label) => '<button type="button" class="xwb-set-seg' + (d.lang === v ? ' on' : '') +
      '" data-act="set-lang" data-v="' + v + '">' + esc(t(label)) + '</button>';
    let body = '';
    if (wbSetTab === 'general') {
      body =
        '<div class="xwb-set-label">' + esc(t('面板显示方式')) + '</div>' +
        '<div class="xwb-set-modes">' +
          modeCard('dock', '嵌入右侧栏', '融入页面，不遮挡内容', true) +
          modeCard('float', '悬浮弹窗', '右下角悬浮，自由拖动', false) +
        '</div>' +
        '<div class="xwb-set-label">' + esc(t('语言')) + '</div>' +
        '<div class="xwb-set-segs xwb-lang-segs">' + langBtn('auto', '跟随浏览器') + langBtn('zh', '简体中文') + langBtn('en', 'English') + '</div>' +
        '<div class="xwb-set-label">' + esc(t('统计时区')) + '</div>' +
        tzPickerHtml() +
        '<div class="xwb-set-note">' + esc(t('用于今日实时、发帖时段与每日重置')) + '</div>' +
        setToggle('showHeat', '推文流速徽章', '在推文旁显示实时曝光流速与小精灵爆款拆解') +
        velStageHtml(!!d.showHeat) +
        setToggle('feedViewsCount', '推文浏览量', '新版 X 未显示浏览量时，在底部操作栏用数据小精灵补全阅读量') +
        setToggle('earnAutoSync', '自动同步', '每隔一段时间自动同步曝光与收益') +
        '<div class="xwb-set-label">' + esc(t('自动同步间隔')) + '</div>' +
        '<div class="xwb-set-segs">' + [3, 5, 10, 15, 30].map((n) =>
          '<button type="button" class="xwb-set-seg' + (d.earnSyncIntervalMin === n ? ' on' : '') + '" data-act="set-syncmin" data-v="' + n + '">' + n + ' ' + esc(t('分钟')) + '</button>').join('') + '</div>' +
        '<div class="xwb-set-note">' + esc(t('每隔一段时间自动同步曝光与收益，默认 3 分钟')) + '</div>' +
        setToggle('hotAutoSync', '热点自动刷新', '每隔一段时间自动刷新热点') +
        '<div class="xwb-set-label">' + esc(t('热点自动刷新间隔')) + '</div>' +
        '<div class="xwb-set-segs">' + [5, 10, 15, 30].map((n) =>
          '<button type="button" class="xwb-set-seg' + (d.hotSyncIntervalMin === n ? ' on' : '') + '" data-act="set-hotmin" data-v="' + n + '">' + n + ' ' + esc(t('分钟')) + '</button>').join('') + '</div>' +
        '<div class="xwb-set-note">' + esc(t('每隔一段时间自动刷新热点，默认 15 分钟')) + '</div>' +
        '<div class="xwb-set-cards">' +
          '<button type="button" class="xwb-diag-card" data-act="diag-export"><span class="xwb-diag-ic" aria-hidden="true">' + ic('log') + '</span>' +
          '<span class="xwb-diag-txt"><b>' + esc(t('导出日志')) + '</b><span>' + esc(t('含账号信息，分享前请检查')) + '</span></span>' +
          '<span class="xwb-diag-go">' + esc(t('导出 JSON')) + '</span></button>' +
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
          '<textarea id="xwbSetPersona" class="xwb-set-style" rows="3" maxlength="2000" placeholder="' + esc(t('例如：口语化短句、每段不超过 2 句、少用破折号、多讲实操细节、结尾加一句开放提问…')) + '">' + esc(d.persona || '') + '</textarea>' +
        '</div>' +
        setToggle('aiSpriteQuotes', '小精灵自动弹出', '发现高匹配热点时主动探头递稿') +
        '<div class="xwb-set-peeknums">' +
          '<label><span>' + esc(t('弹出冷却（分钟）')) + '</span><input id="xwbSetPeekCooldown" type="number" min="5" max="1440" step="5" value="' + (d.aiSpritePeekCooldownMin || 45) + '"></label>' +
          '<label><span>' + esc(t('每天最多弹出（次）')) + '</span><input id="xwbSetPeekDailyMax" type="number" min="1" max="50" step="1" value="' + (d.aiSpritePeekDailyMax || 5) + '"></label>' +
        '</div>' +
        '<div class="xwb-set-note">' + esc(t('默认冷却 45 分钟、每天最多 5 次；低频档仍至少冷却 3 小时、每天至多 1 次')) + '</div>' +
        (d.mutedUntil && d.mutedUntil > Date.now()
          ? '<div class="xwb-set-note">' + esc(t('自动弹出已免打扰至')) + ' ' + esc(new Date(d.mutedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) +
            ' <button type="button" class="xwb-patrol-more" data-act="set-unmute">' + esc(t('立即恢复')) + '</button></div>' : '') +
        (d.aiSpritePeekFreq === 'low'
          ? '<div class="xwb-set-note">' + esc(t('当前为低频档')) + ' <button type="button" class="xwb-patrol-more" data-act="set-peek-normal">' + esc(t('恢复正常频率')) + '</button></div>' : '') +
        setToggle('aiSpriteTweetEntry', '推文旁快捷入口', '在推文、文章和评论旁显示创作入口') +
        '<div class="xwb-set-row"><div class="xwb-set-rowmeta"><b>' + esc(t('评论区自动巡检')) + ' <button type="button" class="xwb-patrol-more" data-act="patrol-more">' + esc(t('更多设置')) + '</button></b>' +
        '<span>' + esc(t(d.replyReviewFreq === 'high' ? '巡检提醒至少间隔 30 分钟' : d.replyReviewFreq === 'low' ? '巡检提醒至少间隔 4 小时' : '发现未回复新评论时批量起草并提醒审查')) + '</span></div>' +
        '<button type="button" class="xwb-switch' + (d.replyReviewAuto ? ' on' : '') + '" data-act="set-toggle" data-v="replyReviewAuto" role="switch" aria-checked="' + !!d.replyReviewAuto + '" aria-label="' + esc(t('评论区自动巡检')) + '"><i></i></button></div>' +
        (d.replyReviewAuto && d.replyReviewFreq !== 'normal'
          ? '<div class="xwb-set-note">' + esc(t(d.replyReviewFreq === 'high' ? '当前为高频巡检' : '当前为低打扰巡检频率')) + ' <button type="button" class="xwb-patrol-more" data-act="set-rg-freq-normal">' + esc(t('恢复正常频率')) + '</button></div>' : '') +
        '<div class="xwb-set-label">' + esc(t('AI 模型 · 全局大脑')) + ' <span class="xwb-set-lbl-sub">' + esc(t('写稿、拆解、公式与评论巡检共用')) + '</span></div>' +
        '<div class="xwb-set-engines">' +
          engCard('grok', 'X Grok', '免费', eng.grok || '') +
          engCard('pro', 'Pro 云端', '官方托管', eng.pro || '') +
          engCard('custom', '自定义 API', '使用你配置的 Key', eng.custom || '') +
        '</div>' +
        (d.aiEngineMode === 'grok' ? grokQuotaBoxHtml() : '') +
        (d.aiEngineMode === 'pro' ? proEngineBoxHtml() : '') +
        '<div class="xwb-set-note">' + esc(L3('切换模型后保存生效；Grok 免费走你的 X 登录态，Pro 云端需开通会员，自定义 API 用你自己的 Key', 'Save to apply. Grok is free via your X login; Pro Cloud needs membership; Custom API uses your key', '保存で適用。Grok は X ログインで無料、Pro クラウドは会員制、カスタム API は自前キー')) + '</div>' +
        '<div class="xwb-set-label">' + esc(t('小精灵回复风格设置')) + '</div>' +
        '<textarea id="xwbSetReplyStyle" class="xwb-set-style" rows="5" placeholder="' + esc(t('留空使用默认回复风格模板')) + '">' + esc(d.aiSpriteReplyStyle || '') + '</textarea>' +
        '<div class="xwb-set-note">' + esc(t('评论巡查起草回复时使用，保存后生效')) + '</div>' +
        '<button type="button" class="xwb-set-full" data-act="set-full">' + esc(t('打开完整设置')) + ' ↗</button>';
    }
    return '<div class="xwb-set">' +
      '<div class="xwb-set-head"><button type="button" class="xwb-set-back" data-act="set-back">' + ic('back') + ' ' + esc(t('返回')) + '</button>' + versionBtnHtml('xwb-set-ver') + '</div>' +
      '<div class="xwb-set-tabs">' +
        '<button type="button" class="xwb-set-tab' + (wbSetTab === 'general' ? ' on' : '') + '" data-act="set-tab" data-v="general">' + ic('sliders') + ' ' + esc(t('通用设置')) + '</button>' +
        '<button type="button" class="xwb-set-tab' + (wbSetTab === 'sprite' ? ' on' : '') + '" data-act="set-tab" data-v="sprite">' + ic('sparkle') + ' ' + esc(t('小精灵设置')) + '</button>' +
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
    if (setupBtn) { const lb = wbSetOpen ? L3('返回面板', 'Back to panel', 'パネルに戻る') : t('设置'); setupBtn.title = lb; setupBtn.setAttribute('aria-label', lb); }
    const shareBannerEl = $('xwbShareBanner');
    if (shareBannerEl) {
      // 对齐原版：分享横幅固定在数据页签正下方，Pro 账号同样显示（此前对 Pro 隐藏，用户看不到）
      shareBannerEl.hidden = !(tab === 'me' && !wbSetOpen && !wbMemberOpen);
    }
    const html = wbMemberOpen ? renderMembership()
      : wbSetOpen ? renderPanelSettings()
      : tab === 'me' ? renderMe()
      : tab === 'hot' ? renderHot()
      : tab === 'studio' ? renderStudio()
      : renderBench();
    if (html !== lastBodyHtml) { hideTip();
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
      setSyncText(t('共 ') + hotTotalCount + t(' 条热帖'), hotTotalCount > 0, hotSyncing ? 'busy' : hotTotalCount > 0 ? 'ok' : 'off');
    } else setSyncText(lastSyncAt ? C.ago(lastSyncAt, Date.now(), lang()) + t('已同步') : t('本地数据'), !!lastSyncAt);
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
      return '<span class="xwb-chart-hit' + (x.pending ? ' is-pending' : '') + '" data-xwb-tip="share-day" tabindex="0" role="button"' +
        ' style="left:' + xPct.toFixed(2) + '%;width:' + (half * 2).toFixed(2) + '%;--dot-y:' + (sharePts[i] ? (sharePts[i].y / h * 100).toFixed(1) : 50) + '%" aria-label="' +
        esc(String(x.key).slice(5).replace(/-/g, '.') + (x.pending ? ' · ' + t('待更新') : '')) + '"><span class="xwb-tip-src" hidden>' +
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
    const fmtShare = (v) => sharePct(v) != null ? sharePct(v) + '%' : (day.pending ? t('待更新') : '—');
    // 百分点差按两列显示精度计算（原版 view.js:1058），避免四舍五入对不上
    const delta = curShare != null && wkShare != null
      ? Number(sharePct(curShare)) - Number(sharePct(wkShare)) : null;
    const head = day.pending
      ? '<div class="xwb-tip-delta"><b>' + esc(fmtShare(curShare)) + '</b><span>' + esc(t('蓝V占比')) + ' · ' + esc(md(d)) + '</span></div>'
      : '<div class="xwb-tip-delta"><b>' + (delta == null ? '—' : delta === 0 ? esc(t('持平')) : (delta > 0 ? '+' : '') + delta.toFixed(1)) + '</b><span>' +
        (delta === 0 ? esc(t('蓝V占比')) : esc(t('个百分点'))) + ' · ' + esc(t('相比 7 天前')) + '</span></div>';
    const cmpTable = '<table class="xwb-sw-compare"><thead><tr><th></th>' +
      '<th><i class="xwb-sw-sw blue"></i>' + esc(md(d)) + '</th>' +
      '<th><i class="xwb-sw-sw prior"></i>' + esc(md(priorKey)) + '</th></tr></thead><tbody>' +
      [[t('蓝V占比'), fmtShare(curShare), fmtShare(wkShare)],
       [t('蓝V曝光'), verifiedOk ? exactCount(day.verified) : '—', weekRow ? exactCount(weekRow.verified) : '—'],
       [t('总曝光'), exactCount(day.views), weekRow ? exactCount(weekRow.views) : '—']]
        .map((r) => '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>').join('') +
      '</tbody></table>';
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
      const url = /^\d+$/.test(String(p.id || '')) ? 'https://x.com/i/status/' + p.id : '';
      const tag = url ? 'a' : 'div';
      const attrs = url ? ' href="' + esc(url) + '" target="_blank" rel="noopener"' : '';
      return '<' + tag + ' class="xwb-sw-post sw-post"' + attrs + '><span class="xwb-sw-rk' + (rank <= 3 ? ' r' + rank : '') + '">' + rank + '</span>' +
        '<span class="xwb-sw-body sw-body"><span class="xwb-sw-chip sw-chip' + (p.kind === 'reply' ? ' k-reply' : '') + '">' + esc(kindLabel(p.kind)) + '</span>' +
        '<span class="xwb-sw-txt sw-txt">' + esc(p.text || kindFallback(p.kind)) + '</span>' + (url ? TIP_POST_BADGE_HTML : '') + '</span>' +
        '<span class="xwb-sw-right"><span class="xwb-sw-val">' + esc(C.count(p.views, lang())) + '</span>' +
        '<span class="xwb-sw-bar"><i style="width:' + pctW + '%"></i></span></span></' + tag + '>';
    }).join('');
    const column = (top, total, date, isPrior) => {
      const heading = isPrior ? t('7 天前发帖曝光排行') : t('当日发帖曝光排行');
      const countTag = total > 5 ? 'Top 5 / ' + t('共') + ' ' + total + ' ' + t('篇')
        : t('共') + ' ' + total + ' ' + t('篇');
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
        empty = esc(md(curTop.length ? priorKey : d)) + ' ' + esc(t('暂无发帖数据'));
      } else {
        rankBody = '<div class="xwb-sw-posts-h"><span>' + esc(t('当日发帖曝光排行')) + '</span></div>';
        empty = esc(!myPosts.length
          ? t('同步「数据分析 › 内容」后可查看当日发帖排行')
          : t('当日无新发内容，曝光来自往日帖子长尾'));
      }
      rankBody += '<div class="xwb-sw-empty">' + empty + '</div>';
    }
    if (day.pending && !curTop.length && !priorTop.length) return head + cmpTable + source;
    return head + cmpTable + source +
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
    }).map((p) => ({ text: String(p.text || p.title || '').replace(/\s+/g, ' ').trim(), views: C.num(p.views != null ? p.views : p.impressions), kind: EX.kindOf(p) }))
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
    const pctTxt = verifiedOk ? Math.round(r * 100) + '%' : '';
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
    expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"><div class="xexp-modal" role="dialog" aria-modal="true" data-stop="1"><div class="xexp-empty">' +
      esc(t('正在计算曝光明细…')) + '</div></div></div>';
    let settled = false;
    const watchdog = setTimeout(() => {
      if (settled || seq !== expRenderSeq) return; settled = true;
      try { const r = exposureDataInner([]); expCache = r; expCacheKey = expState.scope + '|' + expState.mode + '|' + expState.todayMode; expCacheAt = Date.now(); renderExposure(); }
      catch (e) { if (expPortal) expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"></div><div class="xexp-modal" role="dialog"><div class="xexp-empty">' + esc(t('曝光明细计算超时，请稍后重试')) + '</div></div>'; }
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
        if (expPortal) expPortal.innerHTML = '<div class="xexp-mask" data-act="exp-close"><div class="xexp-modal" role="dialog" data-stop="1"><div class="xexp-empty">' +
          esc(t('曝光明细计算失败，请稍后重试')) + '</div></div></div>';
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
  const expFmtRange = (a, b) => (!a ? '—' : (!b || a === b ? expFmtDay(a) : expFmtDay(a) + ' ～ ' + expFmtDay(b)));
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
      steps: [[o.labels[0], exactCount(o.current), o.ranges[0] || ''],
        comparable ? [o.labels[1], exactCount(o.previous), o.ranges[1] || ''] : null].filter(Boolean),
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
      '<div class="xwb-detail-step"><em>' + (i + 1) + '</em><div>' + esc(st[0]) + (st[2] ? '<small>' + esc(st[2]) + '</small>' : '') + '</div><b>' + esc(st[1]) + '</b></div>').join('');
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
          title: (showTotal ? t('总曝光') : t('蓝V曝光')) + ' · ' + expFmtDay(x.key),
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
        '<button type="button" class="xexp-seg' + (!showTotal ? ' on' : '') + '" data-act="exp-chart" data-v="blue">' + esc(t('蓝V曝光')) + '</button>' +
        '<button type="button" class="xexp-seg' + (showTotal ? ' on' : '') + '" data-act="exp-chart" data-v="total">' + esc(t('总曝光')) + '</button></span>';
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
        'Sync once to start recording today’s live trend chart.', '一度同期すれば本日の推移記録が始まります。')) + '</span>' +
      '<button type="button" class="xexp-mini" data-act="exp-sync"' + (expSyncing ? ' disabled' : '') + '>' +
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
      const srcBase = !live ? '' : live.source === 'hourly' ? L3('X 数据分析 · 概览 · 逐小时汇总', 'X Analytics · Overview · Hourly views added up', 'X 分析 · 概要 · 時間別集計')
        : live.source === 'trace' ? L3('X 数据分析 · 概览 · 按同步记录估算本地当天曝光', 'X Analytics · Overview · Local day estimated from synced totals', 'X 分析 · 概要 · 同期記録から推定')
        : L3('X 数据分析 · 概览 · 当天累计曝光', 'X Analytics · Overview · Daily running total', 'X 分析 · 概要 · 当日累計');
      detail = metricDetailHtml({
        spirit: 'views', value: live ? C.count(live.total, lang()) : '—', title: t('今日实时总曝光'),
        source: [srcBase, live && live.asOf ? L3('截至 ', 'Through ', '時点 ') + expFmtDay(live.date) + ' ' + expHM(live.asOf) : ''].filter(Boolean).join(' · '),
        formula: live ? (over > 0 ? t('帖子曝光 − 同步差额') : t('已归因到帖子 ＋ 未归因曝光')) : '',
        steps: [[t('已归因到帖子'), '+' + exactCount(d.trackedSum || 0), (d.counts.all || 0) + ' ' + t('篇')],
          live ? (over > 0 ? [t('同步差额'), exactCount(over), t('单帖合计高于实时值')] : [t('未归因曝光'), exactCount(d.untracked || 0), '']) : null].filter(Boolean),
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
    const kindBtn = (k, lb) => '<button type="button" class="xexp-seg' + (expState.kind === k ? ' on' : '') + '" data-act="exp-kind" data-v="' + k + '">' + esc(lb) + '<em>' + (d.counts[k] || 0) + '</em></button>';
    const filtersHtml = '<span class="xexp-segs xexp-filters">' + kindBtn('all', t('全部')) +
      ['post', 'article', 'reply'].map((k) => kindBtn(k, kindLb(k))).join('') + '</span>';
    const modeBtn = (act, v, cur, lb) => '<button type="button" class="xexp-seg' + (cur === v ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' + esc(lb) + '</button>';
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
        (un[2] ? '<button type="button" class="xexp-mini" data-act="exp-sync"' + (expSyncing ? ' disabled' : '') + '>' + esc(expSyncing ? t('同步中…') : t('立即同步')) + '</button>' : '') +
        '</div><div class="xexp-untracked-v">' + esc(C.count(d.untracked, lang())) + '</div></div>';
    })() : '';
    let listHtml;
    if (!d.hasPosts && !(isToday && !isDelta)) {
      listHtml = '<div class="xexp-empty"><p>' + esc(L3('还没有内容数据，打开一次「数据分析 › 内容」页同步后即可查看每篇帖子曝光。',
        'No post data yet. Open Analytics › Content once to load per-post views.',
        '投稿データがまだありません。「分析 › コンテンツ」を一度開いて同期してください。')) + '</p>' +
        '<a class="xexp-cta" href="https://x.com/i/account_analytics/content" target="_blank" rel="noopener">' +
        esc(L3('打开内容页同步 →', 'Open Content page →', 'コンテンツページを開く →')) + '</a></div>';
    } else if (!d.rows.length && !showUntracked) {
      const msg = isDelta ? t('已记录当前曝光基准，后续新增曝光会在自动或手动同步后出现在这里。')
        : isToday ? t('今天还没有发布内容。') : t('最近 7 天内暂无已发布内容。');
      listHtml = '<div class="xexp-empty"><p>' + esc(msg) + '</p>' +
        (isDelta ? '<button type="button" class="xexp-cta" data-act="exp-sync"' + (expSyncing ? ' disabled' : '') + '>' +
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
        const eng = (p.likes != null && p.reposts != null && p.replies != null)
          ? Number(p.likes) + Number(p.reposts) + Number(p.replies) : null;
        const rate = p.views > 0 && eng != null ? (eng / Number(p.views) * 100).toFixed(1) : null;
        const meta = [isToday && !isDelta && p.createdAt ? expHM(p.createdAt)
          : p.createdAt ? expFmtDay(EX.keyOf(p.createdAt, tzOffsetMin(p.createdAt))) : '',
          rate != null ? t('互动') + ' ' + rate + '%' : '',
          p.bookmarks ? t('藏 ') + C.count(p.bookmarks, lang()) : ''].filter(Boolean).join(' · ');
        const kind = EX.kindOf(p);
        return '<a class="xexp-row' + (rank <= 3 ? ' r' + rank : '') + '" href="' + esc(C.safeHttpsUrl(p.url) || '#') + '" target="_blank" rel="noopener">' +
          '<span class="xexp-rank">' + rank + '</span><span class="xexp-body"><span class="xexp-txt">' +
          esc(p.text || (kind === 'article' ? t('（文章）') : kind === 'reply' ? t('（回复）') : t('（无文字）'))) + '</span>' +
          '<span class="xexp-meta"><span class="xexp-chip' + (kind === 'reply' ? ' k-reply' : '') + '">' + esc(kindLb(kind)) + '</span>' +
          (x.isOlder && !isToday && isDelta ? '<span class="xexp-chip k-older">' + esc(t('老帖')) + '</span>' : '') +
          (meta ? '<span>' + esc(meta) + '</span>' : '') + '</span></span>' +
          '<span class="xexp-val"><span class="xexp-delta">' + (isDelta ? '+' : '') + C.count(x.delta, lang()) + '</span>' +
          '<span class="xexp-bar"><i style="width:' + pct + '%"></i></span>' +
          (isDelta ? '<span class="xexp-total">' + t('累计 ') + C.count(p.views, lang()) + '</span>' : '') + '</span></a>';
      }).join('') + untrackedHtml;
    }
    const replyRatio = (d.sum || 0) > 0 ? (d.replySum || 0) / d.sum : 0;
    const footLeft = replyRatio >= 0.1 && !(isToday && !isDelta && expState.kind !== 'all')
      ? t('其中回复占 ') + Math.round(replyRatio * 100) + '%，' + t('回复不计入收益')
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
        noteText = d.baseline === 'no_snap' ? L3('目前仅统计今天新发的帖子，老帖新增曝光待同步。', 'Only new posts are included until older posts sync.', '本日の新規投稿のみ、旧投稿は同期待ち。')
          : d.baseline === 'since_first' && d.sinceAt ? L3('新帖按全天估算，老帖从 ' + expHM(d.sinceAt) + ' 起算。', 'Estimated locally (older posts tracked since ' + expHM(d.sinceAt) + '; new posts full day), for reference only', '新規は終日、旧投稿は ' + expHM(d.sinceAt) + ' から推定。')
          : d.baseline === 'full_day' && d.sinceAt ? L3('单帖新增曝光从 ' + expHM(d.sinceAt) + ' 起估算。', 'Estimated locally since ' + expHM(d.sinceAt) + ', for reference only', '投稿別増加は ' + expHM(d.sinceAt) + ' から推定。')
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
    const pubHtml = '<div class="xwb-sw-posts"><div class="xwb-sw-posts-h"><span>' +
      esc(t('今日发布 · 共 ') + rows.length + t(' 条')) + '</span><em>' + (rows.length ? esc(t('按曝光排序')) : '') + '</em></div>' +
      '<div class="xwb-pub-counts">' + ['post', 'article', 'reply'].map((k) =>
        '<span>' + esc(kindLabel(k)) + '<b>' + counts[k] + '</b></span>').join('') + '</div>' +
      rows.slice(0, 5).map((x, i) => {
        const url = /^\d+$/.test(String(x.id || '')) ? 'https://x.com/i/status/' + x.id : '';
        const tag = url ? 'a' : 'div';
        const attrs = url ? ' href="' + esc(url) + '" target="_blank" rel="noopener"' : '';
        return '<' + tag + ' class="xwb-sw-post sw-post"' + attrs + '><span class="xwb-sw-rk' + (i < 3 ? ' r' + (i + 1) : '') + '">' + (i + 1) + '</span>' +
        '<span class="xwb-sw-body sw-body"><span class="xwb-sw-chip sw-chip' + (EX.kindOf(x) === 'reply' ? ' k-reply' : '') + '">' + esc(kindLabel(EX.kindOf(x))) + '</span>' +
        '<span class="xwb-sw-txt sw-txt">' + esc(String(x.text || x.title || '').replace(/\s+/g, ' ')) + '</span>' + (url ? TIP_POST_BADGE_HTML : '') + '</span>' +
        '<span class="xwb-sw-right"><span class="xwb-sw-val">' + esc(C.count(C.num(x.views), lang())) + '</span></span></' + tag + '>';
      }).join('') +
      '<div class="xwb-pub-source"><span>' + esc(t('X 数据分析 · 内容')) + '</span><span>' + esc(t('点击卡片看明细')) + '</span></div></div>';
    const c = expComparison({ current: live.total, previous: live.prevTotal,
      labels: [t('今日'), t('昨日同期')], ranges: [day, prevDay] });
    return metricDetailHtml({ spirit: 'views', title: t('今日实时曝光 · ') + day,
      value: C.count(live.total, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct),
      formula: c.formula, steps: c.steps,
      source: t('X 数据分析 · 概览') + (live.source === 'hourly' ? t(' · 逐小时汇总') : live.source === 'trace' ? t(' · 按同步记录估算本地当天曝光') : t(' · 当天累计曝光')),
      note: live.partial ? t('缺少零点记录，仅覆盖部分时段。') : live.estimated ? t('昨日同期按已过时长折算。') : '' }) + pubHtml;
  }
  function renderLiveEstTip(live) {
    const cyc = cycle || {};
    return metricDetailHtml({ spirit: 'views', title: t('今日蓝V曝光预估'),
      value: t('约 ') + C.count(live.estVerified, lang()),
      formula: t('今日总曝光 × 参考蓝V占比'),
      steps: [[t('今日总曝光'), exactCount(live.total)],
        [t('参考蓝V占比'), ((live.share || 0) * 100).toFixed(2) + '%']],
      source: t('X 数据分析 · 概览'),
      note: cyc.from && cyc.lastKey
        ? L3('按 ' + String(cyc.from).slice(5).replace(/-/g, '.') + ' ~ ' + String(cyc.lastKey).slice(5).replace(/-/g, '.') + ' 的蓝V占比估算。',
            'Estimated using the verified share for this period.', '今期の認証比率で推定。')
        : t('按概览中近 7 天的蓝V占比估算。') });
  }
  function renderWeekTip(l7) {
    const c = expComparison({ current: l7.impV, previous: l7.prevImpV,
      labels: [t('近 7 天'), t('前 7 天')], ranges: ['', ''] });
    return metricDetailHtml({ spirit: 'views', title: t('近 7 天认证曝光'),
      value: '+' + C.count(l7.impV, lang()),
      summaryHtml: esc(c.summary) + metricChangeHtml(c.changePct),
      formula: c.formula, steps: c.steps,
      source: t('X 数据分析 · 概览') + t(' · 按日汇总'),
      note: l7.estimated ? t('前一周的最后一天按已过时长折算。') : '' });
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
    if (!live && !l7) return '<div class="xwb-live-grid"><div class="xwb-live-card xwb-live-empty">' +
      '<div class="xwb-live-hd"><span><i class="xwb-live-dot"></i><span>' + t('今日实时') + '</span></span></div>' +
      '<div class="xwb-live-val"><b class="xwb-live-num">—</b></div>' +
      '<span class="xwb-live-nocmp">' + t('暂无可比数据') + ' · ' + t('同步X数据分析内容后查看') + '</span></div></div>';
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
    return '<div class="xwb-live-grid">' +
      (live ? '<div class="xwb-live-card xwb-live-today xwb-live-open" role="button" tabindex="0" data-act="exp-open" data-v="today" data-xwb-tip="live-today-wide">' + todayTip +
        '<div class="xwb-live-hd"><span><i class="xwb-live-dot"></i><span>' + t('今日实时') + '</span></span>' + chevron + '</div>' +
        '<div class="xwb-live-val"><b class="xwb-live-num' + liveTickCls + '" data-live-total="' + Math.round(live.total) + '">' + C.count(live.total, lang()) + '</b>' + (Number.isFinite(live.changePct) ? delta(live.changePct) : '<em class="xwb-live-nocmp">' + t('暂无可比数据') + '</em>') + '</div>' +
        (verifiedOk && live.estVerified != null ? '<span class="xwb-live-sub" data-xwb-tip="live-est" tabindex="0"><span class="xwb-tip-src" hidden>' + renderLiveEstTip(live) + '</span>' + IC.verified +
          '<span>' + t('约 ') + C.count(live.estVerified, lang()) + '<span class="xwb-live-sub-pct"> (' + Math.round((live.share || 0) * 100) + '%)</span></span></span>' : '') +
        '</div>' : '') +
      (l7 ? '<div class="xwb-live-card xwb-live-7d xwb-live-open" role="button" tabindex="0" data-act="exp-open" data-v="7d" data-xwb-tip="live-7d"><span class="xwb-tip-src" hidden>' + renderWeekTip(l7) + '</span>' +
        '<div class="xwb-live-hd xwb-live-7d-h"><span>' + t('近 7 天认证曝光') + '</span>' + chevron + '</div>' +
        '<div class="xwb-live-val"><b class="xwb-live-num">' + (verifiedOk ? '+' + C.count(l7.impV, lang()) : '—') + '</b>' +
        (Number.isFinite(l7.deltaPct) ? delta(l7.deltaPct) : '<em class="xwb-live-nocmp">' + t('暂无可比数据') + '</em>') + '</div>' +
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

  /** 公式卡底行：纯文字篇数 · 集中时段 · 平均字数与余帖对比（真实统计） */
  function formulaStatsLine(r) {
    const s = r && r.formulaStats;
    const seg = (icon, txt) => '<span class="xwb-formula-stat">' + ic(icon) + esc(txt) + '</span>';
    if (!s) return seg('doc', t('平均') + ' ' + r.avgChars + ' ' + t('字'));
    const pad = (h) => String(h).padStart(2, '0') + ':00';
    const parts = [seg('doc', s.sampleCount + ' ' + t('篇里') + ' ' + s.textOnlyCount + ' ' + t('篇是纯文字'))];
    if (s.windowStart != null) {
      parts.push(seg('clock', s.windowCount + ' ' + t('篇发在') + ' ' + pad(s.windowStart) + '-' + pad(s.windowStart + 3)));
    }
    let avg = t('平均') + ' ' + s.avgChars + ' ' + t('字');
    if (s.restAvgChars != null) {
      avg += s.avgChars > s.restAvgChars
        ? '，' + t('比其余帖子长') + '（' + s.restAvgChars + ' ' + t('字') + '）'
        : s.avgChars < s.restAvgChars
          ? '，' + t('比其余帖子短') + '（' + s.restAvgChars + ' ' + t('字') + '）'
          : '，' + t('与其余帖子接近');
    }
    parts.push(seg('tplStory', avg));
    return parts.join('<span class="xwb-formula-dot" aria-hidden="true">·</span>');
  }

  function renderHits() {
    const r = C.buildHitPosts(hitPool(), account ? account.handle : '', Date.now(),
      { days: hitDays, sortBy: hitSort, kind: hitKind, hourOf: (ts) => new Date(ts + tzOffsetMin(ts) * 60000).getUTCHours() });
    // 参考版：短帖带文档图标、文章带文章图标，图标随按钮选中态反白
    const kindIco = {
      short: svg('<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
      article: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 15h7"/>')
    };
    const kinds = [['short', t('短帖')], ['article', t('文章')]];
    const days = [[7, t('近 7 天')], [30, t('近 30 天')]];
    const sorts = [['views', t('曝光')], ['eng', t('互动率')]];
    const bar = (pairs, cur, act, cls) => '<div class="xwb-hit-filters ' + cls + '">' + pairs.map(([v, lb]) =>
      '<button type="button" class="' + (String(cur) === String(v) ? 'on' : '') + '" data-act="' + act + '" data-v="' + esc(String(v)) + '">' +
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
    const mfTopics = mfEntry && mfEntry.topics && mfEntry.topics.length ? mfEntry.topics
      : (myFormula && myFormula.topics ? myFormula.topics : []);
    const topicsHtml = mfTopics.length
      ? '<div class="xwb-topic-hd xwb-topic-hd2"><span>' + ic('sparkle') + ' ' + t('近期建议选题') + '</span><span class="xwb-topic-hint">' + t('一键填入去写稿') + '</span></div>' +
        mfTopics.map((tp) =>
           '<button type="button" class="xwb-topicrow" data-act="topic-draft" data-v="' + esc(tp) + '"><span class="xwb-topictext">' + esc(tp) + '</span>' +
          '<span class="xwb-topic-go">' + t('去写稿') + '</span></button>').join('')
      : '';
    const mfAt = (mfEntry && mfEntry.at) || (myFormula && myFormula.at) || 0;
    const mfMode = brain() ? brain().resolveEngine(settings) : 'custom';
    const mfProvider = mfMode === 'pro' ? L3('Pro 云端', 'Pro Cloud', 'Pro クラウド') : mfMode === 'custom' ? L3('自定义 API', 'Custom API', 'カスタム API') : 'Grok';
    const formulaRefreshTip = mfAt
      ? L3('用 AI 重新提炼（' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + '更新）',
          'Re-analyze with AI (' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + ')',
          'AI で再抽出（' + mfProvider + ' · ' + C.ago(mfAt, Date.now(), lang()) + '）')
      : L3('用 AI 提炼爆款公式', 'Analyze viral formula with AI', 'AI でバズ公式を抽出');
    let formula = '';
    if (r.items.length && r.avgChars != null) {
      const bullets = mfEntry && mfEntry.bullets && mfEntry.bullets.length ? mfEntry.bullets
        : (myFormula && myFormula.text ? String(myFormula.text).split('\n').filter(Boolean) : []);
      formula = '<div class="xwb-formula"><div class="xwb-formula-hd"><span class="xwb-formula-ttl"><span class="xwb-scholar' + (wbAiBusy ? ' is-casting' : '') + '" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span> ' + t('爆款公式解读') +
        ' ' + engineBadgeHtml() + '</span>' +
        '<button type="button" class="xwb-formula-ref" data-act="my-formula" title="' + esc(formulaRefreshTip) + '" aria-label="' + esc(formulaRefreshTip) + '">' + ic('refresh') + '</button></div>' +
        (wbAiBusy
          ? '<div class="xwb-formula-loading">' + (Sprite.loadingSpirit ? Sprite.loadingSpirit('scholar', 'insight') : '<span class="xwb-scholar is-casting" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span>') +
            '<span>' + t('博士精灵提炼中…') + '</span></div>'
          : bullets.length
          ? formulaBulletsHtml(bullets)
          : '<div class="xwb-formula-note">' + t('点 AI 解读提炼共性公式与新选题') +
            ' <button type="button" class="xwb-hitgo" data-act="my-formula">' + ic('sparkle') + ' ' + t('AI 解读') + '</button></div>') +
        topicsHtml +
        '<div class="xwb-formula-avg">' + formulaStatsLine(r) + '</div></div>';
    }
    const maxViews = r.items.reduce((m, x) => Math.max(m, C.num(x.views)), 0);
    const replyRow = (r.replyShare != null && r.replyShare >= 0.15
      ? '<div class="xwb-hitreply" data-days="' + hitDays + '"><span>' + t('最近') + ' ' + hitDays + ' ' + t('天') + ' ' +
        Math.round(r.replyShare * 100) + '% ' + t('的曝光来自回复，回复不计入奖励。') + '</span></div>' : '');
    const list = (r.items.length
      ? '<div class="xwb-hitlist">' + r.items.map((x, i) => {
          const pct = maxViews > 0 ? Math.max(3, Math.round(C.num(x.views) / maxViews * 100)) : 0;
          const media = x.hasVideo ? ' · ' + t('视频') : ((x.hasImage || x.thumb) ? ' · ' + t('图') : '');
          return '<div class="xwb-hitrow"><b class="xwb-hitrank r' + Math.min(i + 1, 4) + '">' + (i + 1) + '</b>' +
          '<div class="xwb-hitmain"><a class="xwb-hittext" href="' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener">' + esc(C.truncateText(x.text, 40)) + '</a>' +
          '<div class="xwb-hitmeta"><span class="xwb-hitbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + pct + '%"></i></span>' +
          '<b>' + C.count(x.views, lang()) + '</b>' +
          '<span>' + t('互动') + ' ' + (x.engRate * 100).toFixed(1) + '%' +
          (C.num(x.bookmarks) ? ' · ' + t('藏') + ' ' + C.count(x.bookmarks, lang()) : '') + media + '</span></div></div>' +
          '</div>';
        }).join('') + '</div>' + replyRow
      : '<a class="xwb-hits-empty" href="https://x.com/i/account_analytics/content" target="_blank" rel="noopener noreferrer">' +
        '<span class="xwb-hits-empty-ava" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
        '<span class="xwb-hits-empty-txt">' + t('正常刷 X 时间线，你自己的高浏览帖会自动出现在这里') + '</span>' +
        '<span class="xwb-hits-empty-go">' + t('去同步') + '</span></a>' + replyRow);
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
    if (cyc.from && cyc.to) rows.push([t('下次发放对应'), day(cyc.from) + ' ～ ' + day(addDaysStr(cyc.to, -1))]);
    rows.push([t('本期蓝V曝光'), cnt(cyc.impV), true]);
    // 每千次认证曝光 = 个人单价 rateMid；没有校准则不编造，显示「—」
    // C区接线：reference 首发估算显示参考单价（原版每万次 $8），不冒充个人单价
    if (cyc.referencePer10k) rows.push([t('参考单价'), '$' + cyc.referencePer10k + ' / 10,000', true]);
    else rows.push([t('每千次认证曝光'), Number.isFinite(cyc.rateMid) ? tipMoney(cyc.rateMid, 2) : '—', true]);
    if (Number.isFinite(cyc.rateLo) && Number.isFinite(cyc.rateHi)) {
      rows.push([t('单价区间'), tipMoney(cyc.rateLo, 2) + ' ～ ' + tipMoney(cyc.rateHi, 2)]);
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
    const span = (from, to) => day(from) + ' ～ ' + day(addDaysStr(to, -1));
    const head = '<div class="xwb-tip-tt">' + esc(L3('下次收益是怎么估出来的', 'How the next payout is estimated', '次回収益の推定方法')) + '</div>';
    if (!Number.isFinite(est.mid)) {
      return head + '<div class="xwb-tip-tn">' + esc(t('还缺少数据，暂时估不出来。打开一次「分析」页（时间范围选 3 个月）和「收益」页后即可计算。')) + '</div>';
    }
    if (cyc.referencePer10k) return renderReferenceTip(false); // C区接线：原版 estimateTip reference 式
    if (cyc.method === 'history' || !Number.isFinite(cyc.rateMid)) {
      return head +
        '<div class="xwb-calc-f">' + esc(t('预估 ≈ 最近几次发放金额的中间值')) + '</div>' +
        '<div class="xwb-tip-tn">' + esc(t('还没有往期对应的蓝V曝光数据，只能先按最近几次发放金额粗估：')) +
        '<b>' + esc(tipMoney(est.mid, 0)) + '</b>（' + esc(tipMoney(est.lo, 0)) + ' ～ ' + esc(tipMoney(est.hi, 0)) + '）。' +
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
      (n > 1 ? '<div class="xwb-calc-r"><span>' + esc(L3('按各期单价最低/最高算的区间', 'Range (lowest/highest rate)', '単価の最低/最高による範囲')) + '</span><b>' + esc(tipMoney(est.lo, 0)) + ' ～ ' + esc(tipMoney(est.hi, 0)) + '</b></div>' : '') +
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
  function metricDetailHtml(d) {
    const steps = (d.steps || []).filter(Boolean).map((st, i) =>
      '<div class="xwb-detail-step"><em>' + (i + 1) + '</em><div>' + esc(st[0]) + (st[2] ? '<small>' + esc(st[2]) + '</small>' : '') + '</div><b>' + esc(st[1]) + '</b></div>').join('');
    return '<section class="xwb-metric-detail">' +
      '<div class="xwb-detail-head"><div class="xwb-detail-result"><strong>' + esc(d.value) + '</strong><span>' + esc(d.title) + '</span></div>' +
      (d.spirit ? metricSpiritSvg(d.spirit) : '') + '</div>' +
      (d.summaryHtml ? '<div class="xwb-detail-summary">' + d.summaryHtml + '</div>' : d.summary ? '<div class="xwb-detail-summary">' + esc(d.summary) + '</div>' : '') +
      (d.formula ? '<div class="xwb-detail-formula">' + esc(d.formula) + '</div>' : '') + steps +
      (d.source || d.note ? '<div class="xwb-detail-foot">' +
        (d.source ? '<div class="xwb-detail-source"><b>' + t('来源') + '</b><span>' + esc(d.source) + '</span></div>' : '') +
        (d.note ? '<div>' + esc(d.note) + '</div>' : '') + '</div>' : '') + '</section>';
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

  /** 下次预估柱 tip 照原版 view.js:783-805（与 ? 三步算式分开） */
  function renderNextPayoutTip() {
    const cyc = cycle || {};
    const est = cyc.est || {};
    const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
    const row = (k, v, hl) => v == null ? '' : '<div class="xwb-tip-tr"><span>' + esc(k) + '</span><b' + (hl ? ' class="hl"' : '') + '>' + esc(v) + '</b></div>';
    const history = cyc.method === 'history';
    if (cyc.referencePer10k && !( !cyc.projected && cyc.soFar > 0)) return renderReferenceTip(false); // C区接线
    const showEarned = !!(cyc.projected && !history && cyc.soFar != null && cyc.soFar > 0 && Number.isFinite(est.mid) && est.mid > 0);
    const isFullEarned = !!(!cyc.projected && !history && cyc.soFar != null && cyc.soFar > 0 && Number.isFinite(est.mid) && est.mid > 0);
    if (isFullEarned) {
      // 已封账悬浮卡（原版 estimateTip earned 态）：待发放金额 + 封账说明
      return '<div class="xwb-tip-tt">' + esc(L3(day(cyc.payDate) + ' 发放 · 已封账', 'Payout ' + day(cyc.payDate) + ' · locked', day(cyc.payDate) + ' 支払い · 確定済み')) + '</div>' +
        row(t('待发放'), '~' + tipMoney(cyc.soFar, 0), true) +
        row(L3('本期蓝V曝光', 'Verified views', '今期認証表示数'), C.count(cyc.impV, lang())) +
        (!history ? row(t('对应曝光期'), day(cyc.from) + ' ～ ' + day(addDaysStr(cyc.to, -1))) : '') +
        '<div class="xwb-tip-tn">' + esc(L3('本期收益已封账，等待发放；截止后的曝光计入下一期。', 'This cycle is locked pending payout; later views count toward the next cycle.', '今期は確定済みで支払い待ち。締め後の表示は次期に計上されます。')) + '</div>';
    }
    const note = history
      ? L3('按近期发放记录粗估；在分析页选「3 个月」可按曝光单价校准', 'Rough estimate from recent payouts; set Analytics to 3 months for a per-view rate', '直近の支払いからの概算。分析で3か月を選ぶと単価で校正できます')
      : cyc.projected
        ? L3('按本期目前日均曝光推算整期，估算仅供参考。', "Projected from this period's daily average so far. Estimate only.", '今期の日平均から全期間を推算。参考値です。')
        : L3('按历史单价与本期蓝V曝光估算，仅供参考。', "Based on past rate and this period's verified views. Estimate only.", '過去単価と今期認証表示数から推算。参考値です。');
    return '<div class="xwb-tip-tt">' + esc(L3(day(cyc.payDate) + ' 下次发放 · 预估', 'Next payout ' + day(cyc.payDate) + ' · estimate', day(cyc.payDate) + ' 次回支払い · 推定')) + '</div>' +
      row(showEarned ? t('整期预估') : t('预估'), '~' + tipMoney(est.mid, 0), true) +
      (showEarned ? row(t('目前已赚'), '~' + tipMoney(cyc.soFar, 0), true) : '') +
      row(t('区间'), tipMoney(est.lo, 0) + ' ～ ' + tipMoney(est.hi, 0)) +
      (!history ? row(t('对应曝光期'), day(cyc.from) + ' ～ ' + day(addDaysStr(cyc.to, -1))) : '') +
      (!history ? row(L3('本期蓝V曝光', 'Verified views', '今期認証表示数'), C.count(cyc.impV, lang())) : '') +
      (!history && cyc.projected ? row(L3('预计整期曝光', 'Projected full period', '全期間推定表示数'), C.count(cyc.projectedImpV, lang())) : '') +
      '<div class="xwb-tip-tn">' + esc(note) + '</div>';
  }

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
  function expoRange(a, b) { return !a ? '—' : (!b || a === b ? expoDay(a) : expoDay(a) + ' ～ ' + expoDay(b)); }
  function expoPeriodTip() {
    const cyc = cycle || {};
    const since = cyc.since || null;
    return metricDetailHtml({ spirit: 'earnings', title: t('预计发放日'),
      value: expoDay(since ? since.payDate : cyc.payDate),
      source: t('根据 X 收益页最近一次发放日，按 14 天一期推算'),
      summary: since ? t('本期统计 ') + expoRange(since.from, since.cutoff) + t(' 的曝光')
        : (cyc.from ? t('本期统计 ') + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.toDisplay) + t(' 的曝光') : '') });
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
      ? t('已汇总 ') + C.count(since.total - since.extra, lang()) + t(' ＋ 实时 ') + C.count(since.extra, lang()) : '';
    const c = expComparison({ current: cur, previous: metric ? metric.previous : null,
      labels: [t('本期'), t('上期同期')],
      ranges: [expoRange(since.from, last) + time,
        expoRange(since.comparison.from, addDaysStr(last, -14)) + time] });
    if (breakdown && c.steps[0]) c.steps[0][2] = [c.steps[0][2], breakdown].filter(Boolean).join('\n');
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
      summary: share != null ? t('行业均值的 ') + (ratio / 0.1).toFixed(1) + '×' : '',
      formula: share != null ? t('蓝V曝光 ÷ 同期总曝光 × 100%') : '',
      steps: share != null ? [[t('蓝V曝光'), exactCount(verifiedViews)],
        [t('同期总曝光'), exactCount(since ? since.total - since.extra
          : (cyc.shareImp != null ? cyc.shareImp : verifiedViews / ratio))]] : [],
      note: since
        ? t('仅统计 ') + expoRange(since.from, since.dataTo) + t(' 已区分认证的曝光。行业均值 10% 为第三方估计。')
        : t('仅统计 ') + expoDay(cyc.from) + ' ~ ' + expoDay(cyc.lastKey) +
          t(' 已区分认证的曝光。行业均值 10% 为第三方估计。') });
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
        ? fmtDayStr(cyc.recentExtraFrom) + '～' + fmtDayStr(cyc.recentExtraTo)
        : fmtDayStr(cyc.recentExtraTo || cyc.recentExtraFrom))
      : '';
    const rows = [
      [t('总曝光'), cnt(totalViews), true],
      unsplit != null ? [t('其中最近未分认证'), cnt(unsplit) + (unsplitDate && unsplitDate !== '—' ? '（' + unsplitDate + '）' : '')] : null,
      [t('蓝V曝光'), cnt(verifiedViews), true],
      [from ? t('本期计曝光区间') : null, from && cutoff ? from + ' ～ ' + cutoff + t('（周二截止）') : null],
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
  let metricQueue = [], metricEl = null, metricTimer = null, metricHi = null, metricRetryTimer = null;
  /* 背景滚动锁（引用计数按弹窗名）：多弹窗叠加关一不解锁，异常重复关不负数。 */
  const scrollLocks = new Set(); let savedOverflow = null;
  function lockScroll(name) {
    if (scrollLocks.has(name)) return;
    if (!scrollLocks.size) { savedOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; }
    scrollLocks.add(name);
  }
  function unlockScroll(name) {
    if (!scrollLocks.delete(name)) return;
    if (!scrollLocks.size) { document.documentElement.style.overflow = savedOverflow || ''; savedOverflow = null; }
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
    el.querySelector('.xwb-metric-x').addEventListener('click', () => {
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
        if (prev && prev.account === cur.account && hasData && metricEnabled()) {
          const events = C.metricCompare(prev, cur);
          const now = Date.now();
          for (const ev of events) {
            const key = ev.kind === 'earned' ? 'estimate' : ev.kind;
            metricQueue = metricQueue.filter((q) => (q.kind === 'earned' ? 'estimate' : q.kind) !== key);
            metricQueue.push(Object.assign({}, ev, { expires: now + 45000, queuedAt: now }));
          }
          if (events.length) showMetricNext();
        }
        if (hasData) chrome.storage.local.set({ xam_metric_alert_v1: cur });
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
      downloadText('x-helper-diagnostic.json', JSON.stringify(info, null, 2));
      showFlash(t('诊断报告已导出'));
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
  // gallery hover 预览（原版 gallery.js preview：200ms、宽≤440 高≤640、最小 150×120、计数角标）
  let galleryHoverTimer = 0, galleryHoverEl = null;
  if (typeof document !== 'undefined') document.addEventListener('pointerover', (ev) => {
    const tile = ev.target.closest && ev.target.closest('.xwb-rowmedia');
    if (!tile || ev.pointerType !== 'mouse' || tile.contains(ev.relatedTarget)) return;
    clearTimeout(galleryHoverTimer);
    galleryHoverTimer = setTimeout(() => {
      const img = tile.querySelector('img'); if (!img || !tile.isConnected) return;
      const panel = tile.closest('.xwb-card') || tile;
      const r = panel.getBoundingClientRect();
      const left = r.left - 24, right = window.innerWidth - r.right - 24;
      const onLeft = left >= 260 || left >= right;
      const width = Math.min(440, onLeft ? left : right);
      // 定位修复（XGuru 0.1.24 gallery.js preview）：底边与图块底边对齐，
      // clamp 到视口底-12 且最低 bottom 132，不再居中漂移
      const tileR = tile.getBoundingClientRect();
      const bottom = Math.min(window.innerHeight - 12, Math.max(tileR.bottom, Math.min(window.innerHeight - 12, 132)));
      const height = Math.min(640, bottom - 12);
      if (width < 150 || height < 120) return;
      if (galleryHoverEl) galleryHoverEl.remove();
      galleryHoverEl = document.createElement('div');
      galleryHoverEl.className = 'xwb-hover-preview';
      galleryHoverEl.setAttribute('aria-hidden', 'true');
      const top = bottom - height;
      Object.assign(galleryHoverEl.style, { left: (onLeft ? r.left - width - 12 : r.right + 12) + 'px',
        top: top + 'px', width: width + 'px', height: height + 'px', justifyContent: onLeft ? 'end' : 'start', alignItems: 'flex-end' });
      const frame = document.createElement('div');
      const big = document.createElement('img');
      big.src = String(img.src).replace(/name=[a-z0-9]+/i, 'name=medium');
      big.style.maxHeight = height + 'px';
      big.onerror = () => { if (galleryHoverEl) galleryHoverEl.remove(); };
      frame.appendChild(big);
      galleryHoverEl.appendChild(frame);
      document.body.appendChild(galleryHoverEl);
    }, 200);
  }, true);
  if (typeof document !== 'undefined') document.addEventListener('pointerout', (ev) => {
    const tile = ev.target.closest && ev.target.closest('.xwb-rowmedia');
    if (tile && !tile.contains(ev.relatedTarget)) {
      clearTimeout(galleryHoverTimer);
      if (galleryHoverEl) { galleryHoverEl.remove(); galleryHoverEl = null; }
    }
  }, true);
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
    const paint = (status) => {
      const msg = status === 'selected'
        ? t(range.kind === 'verified' ? '已选好日期并开启蓝V筛选。' : '已选好日期。')
        : status === 'manual'
          ? t(range.kind === 'verified' ? '未能确认日期或蓝V筛选，请在概览中核对。' : '未能确认日期，请在概览中核对。')
          : t(range.kind === 'verified' ? '正在选择日期并开启蓝V筛选…' : '正在选择日期…');
      wrap.innerHTML = '<style>:host{font:13px/1.5 -apple-system,sans-serif}aside{background:#fff;color:#0f1419;border:1px solid #eff3f4;border-radius:14px;padding:12px 14px;box-shadow:0 12px 34px rgba(0,0,0,.22);max-width:300px}b{display:block;margin-bottom:2px}button{float:right;border:0;background:none;cursor:pointer}</style>' +
        '<aside><button type="button" aria-label="' + esc(t('关闭')) + '">✕</button><b>' +
        esc(t(range.which === 'previous' ? '上期同期' : '本期') + ' · ' + t(range.kind === 'verified' ? '蓝V曝光' : '总曝光')) + '</b>' +
        esc(range.from + ' – ' + range.to + (range.time ? ' ' + range.time : '')) + '<br>' + esc(msg) + '</aside>';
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
    galleryItems = radarItems.filter((x) => x.thumb);
    galleryIndex = galleryItems.findIndex((x) => String(x.id) === String(id));
    if (galleryIndex < 0) return;
    closeGallery();
    galleryEl = document.createElement('div');
    galleryEl.className = 'xwb-gallery';
    galleryEl.setAttribute('role', 'dialog');
    galleryEl.setAttribute('aria-label', t('原图预览'));
    document.body.appendChild(galleryEl); lockScroll('gallery');
    paintGallery();
    galleryEl.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-gal]');
      if (!b) { if (ev.target === galleryEl) closeGallery(); return; }
      const act = b.getAttribute('data-gal');
      if (act === 'close') closeGallery();
      else if (act === 'detail') { const st = galleryEl.querySelector('.xwb-gallery-stage'); if (st) st.classList.toggle('detail'); }
      else { galleryIndex = C.galleryStep(galleryIndex, act === 'next' ? 1 : -1, galleryItems.length); paintGallery(); }
    });
    galleryEl.tabIndex = -1;
    galleryEl.focus();
    galleryEl.addEventListener('keydown', (ev) => {
      if (C.isImeEvent(ev)) return;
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
    const big = String(x.thumb).replace(/name=[a-z0-9]+/i, 'name=medium');
    galleryEl.innerHTML =
      '<div class="xwb-gallery-bar"><a href="' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener noreferrer">' + t(x.hasVideo ? '打开原帖播放' : '查看原帖') + ' ↗</a>' +
      '<a href="' + esc(C.safeHttpsUrl(big) || '#') + '" download target="_blank" rel="noopener noreferrer">' + t('下载原图') + '</a>' +
      '<button type="button" data-gal="close" aria-label="' + t('关闭') + '">✕</button></div>' +
      '<div class="xwb-gallery-stage"><img data-gal="detail" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(big)) + '" alt="">' +
      (x.hasVideo ? '<span class="xwb-gallery-note">' + t('视频') + '</span>' : (x.mediaCount > 1 ? '<span class="xwb-gallery-note">' + x.mediaCount + '</span>' : '')) + '</div>' +
      '<div class="xwb-gallery-nav"><button type="button" data-gal="prev"' + (galleryIndex <= 0 ? ' disabled' : '') + ' aria-label="' + t('上一项') + '">‹</button>' +
      '<output>' + (galleryIndex + 1) + ' / ' + galleryItems.length + '</output>' +
      '<button type="button" data-gal="next"' + (galleryIndex >= galleryItems.length - 1 ? ' disabled' : '') + ' aria-label="' + t('下一项') + '">›</button></div>';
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
    const items = ['收益与整期预估', '蓝V占比与行业均值对比', '今日实时与近7天明细', '热点借势写', '对标账号学习', '小精灵帮我写稿'];
    const ava = account.avatar
      ? '<img class="xwb-cele-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(account.avatar)) + '" alt="">'
      : '<span class="xwb-cele-ava fb">' + esc(C.firstGrapheme(account.name || account.handle || '?')) + '</span>';
    return '<div class="xwb-ob-backdrop ob-backdrop" data-act="celebrate-skip">' +
      '<div class="xwb-celeb-modal celeb-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('恭喜成为蓝V大神')) + '">' +
      '<div class="celeb-body">' + ava + '<div class="celeb-title">' + t('恭喜成为蓝V大神') + ' 🎉</div>' +
      '<p class="celeb-sub">' + t('数据已同步齐全，这些功能现在都能用了：') + '</p>' +
      '<ul class="celeb-list">' + items.map((x) => '<li>✓ ' + esc(t(x)) + '</li>').join('') + '</ul></div>' +
      '<div class="celeb-actions"><button type="button" class="celeb-btn primary" data-act="celebrate-next">' + t('下一步：设置写作偏好') + '</button>' +
      '<button type="button" class="celeb-btn" data-act="celebrate-skip">' + t('先跳过') + '</button></div></div></div>';
  }


  // 庆祝第二步（遗漏#18，照原版 view.js:2136-2262）：persona 编辑 + 信任说明 + Pro 引导
  function renderCelebratePersona() {
    const OC = onboardCore();
    const en = lang() === 'en';
    const draft = celebratePersonaDraft || '';
    const chips = OC ? OC.PERSONA_CHIPS : [];
    const trust = OC ? OC.CELEBRATE_TRUST : [];
    const chipHtml = chips.map((c) => {
      const val = en ? c.valEn : c.valZh;
      const on = draft.includes(val);
      return '<button type="button" class="xwb-cele-chip' + (on ? ' on' : '') + '" data-act="celebrate-persona-chip" data-v="' + esc(val) + '" title="' + esc(val) + '" aria-pressed="' + on + '">' +
        esc(en ? c.labelEn : c.labelZh) + '</button>';
    }).join('');
    return '<div class="xwb-ob-backdrop ob-backdrop" data-act="celebrate-skip">' +
      '<div class="xwb-celeb-modal celeb-modal xwb-cele-persona" role="dialog" aria-modal="true" aria-label="' + esc(L3('给你的写作小精灵定个风格', 'Set your writing sprite style', '執筆精霊のスタイル設定')) + '">' +
      '<div class="xwb-cele-head"><button type="button" data-act="celebrate-back" aria-label="' + esc(t('返回')) + '">' + ic('back') + '</button>' +
      '<b>' + esc(L3('给你的写作小精灵定个风格', 'Set your writing sprite style', '執筆精霊のスタイル設定')) + '</b>' +
      '<button type="button" data-act="celebrate-skip" title="' + esc(t('关闭')) + '" aria-label="' + esc(t('关闭')) + '">×</button></div>' +
      '<div class="celeb-spirit-hero"><span class="celeb-spirit-mascot" aria-hidden="true">' + (Sprite.MASCOT_CLOUD_SVG || '') + '</span>' +
      '<div class="celeb-speech">' + esc(L3('告诉我你的口吻，之后都按你的风格写～', "Tell me your style — I'll draft in your voice!", '口調を教えてね、そのスタイルで書くよ～')) + '</div></div>' +
      '<p>' + esc(L3('告诉小精灵你平时怎么发帖，生成的文案会更像你。随时可在设置里改。', 'Tell the sprite how you post so drafts sound like you. Change anytime in Settings.', '投稿スタイルを教えると下書きがあなたらしくなります。設定でいつでも変更可能。')) + '</p>' +
      '<div class="xwb-cele-chips">' + chipHtml + '</div>' +
      '<textarea id="xwbCelePersona" maxlength="2000" rows="4" placeholder="' + esc(L3('例如：短句、口语化，观点犀利，结尾加开放提问…', 'e.g. Short, conversational, sharp takes, end with an open question…', '例：短文、口語的、鋭い視点、最後に質問…')) + '">' + esc(draft) + '</textarea>' +
      '<div class="xwb-cele-count">' + draft.length + ' / 2000</div>' +
      '<ul class="xwb-cele-trust">' + trust.map((x) => '<li>✓ ' + esc(en ? x.en : x.zh) + '</li>').join('') + '</ul>' +
      '<div class="xwb-cele-pro"><b>' + esc(L3('想要云端稳定出稿？', 'Want stable hosted drafting?', '安定したクラウド下書きが欲しい？')) + '</b><span>' +
      esc(L3('Pro 每日 100 次托管 AI + 云同步备份 + 官方分身包', 'Pro: 100 hosted AI drafts/day + cloud sync + official packs', 'Pro：1日100回クラウド AI＋同期＋公式パック')) + '</span>' +
      '<button type="button" class="xwb-patrol-more" data-act="celebrate-open-pro">' + esc(L3('了解 Pro', 'About Pro', 'Pro について')) + '</button></div>' +
      '<div class="xwb-cele-btns"><button type="button" class="primary" data-act="celebrate-save-spirit">' + esc(L3('保存并回主页', 'Save & go home', '保存してホームへ')) + '</button>' +
      '<button type="button" data-act="celebrate-home">' + esc(L3('稍后再设', 'Set up later', '後で設定')) + '</button>' +
      '<button type="button" data-act="celebrate-open-api">' + esc(L3('去配置自定义 API', 'Configure Custom API', 'カスタム API を設定')) + '</button></div></div></div>';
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
      const missing = !s1 ? [1, '同步收益与状态', '打开原创内容奖励页，先确认开通状态与收益', 'https://x.com/i/jf/creators/original_content_rewards']
        : !s2 ? [2, '同步曝光趋势', '打开 X 数据分析页读取每日曝光与蓝V占比（自动扩到近 90 天）', 'https://x.com/i/account_analytics']
        : [3, '同步近期爆款', '打开数据分析内容页读取近期爆款榜', 'https://x.com/i/account_analytics/content'];
      const icons = ['earnings', 'traffic', 'hot'];
      return '<a class="xwb-ob-step compact" data-onboard-target="' + (missing[0] === 1 ? 'step1' : missing[0] === 2 ? 'step2' : 'stepContent') + '" href="' + esc(C.safeHttpsUrl(missing[3]) || '#') + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="xwb-ob-num">' + ic(icons[missing[0] - 1]) + '</span><span class="xwb-ob-info"><b>' + esc(t(missing[1])) + '</b><small>' + esc(t(missing[2])) + '</small></span>' +
        '<span class="xwb-ob-cta">' + t('去打开 →') + '</span></a>';
    } else if (done > 0) return '';
    const stepIcons = ['earnings', 'traffic', 'hot'];
    const step = (n, ok, title, desc, href) =>
      '<a class="xwb-ob-step' + (ok ? ' done' : '') + '" data-onboard-target="' + (n === 1 ? 'step1' : n === 2 ? 'step2' : 'stepContent') + '" href="' + esc(C.safeHttpsUrl(href) || '#') + '" target="_blank" rel="noopener noreferrer">' +
      '<span class="xwb-ob-num">' + (ok ? ic('active') : ic(stepIcons[n - 1])) + '</span><span class="xwb-ob-info"><b>' + esc(t(title)) + '</b><small>' + esc(t(desc)) + '</small></span>' +
      '<span class="xwb-ob-cta">' + (ok ? t('✓ 已同步') : t('去打开 →')) + '</span></a>';
    return '<div class="xwb-ob-backdrop ob-backdrop"><div class="xwb-ob-modal ob-modal" role="dialog" aria-modal="true" aria-label="' + esc(t('3 步开启自动数据看板')) + '">' +
      '<div class="xwb-ob">' +
      '<div class="xwb-ob-banner"><span>' + ic('sparkle') + ' ' + t('分享给朋友，一起用数据看板') + '</span>' +
      '<span class="xwb-ob-qr">' + ((G.XAM.QrCore && G.XAM.QrCore.toSvg('https://xhelper.yoxp.com/', 44)) || '') + '</span>' +
      '<button type="button" data-act="sprite-analyze">' + t('帮我分析') + '</button></div>' +
      '<div class="xwb-ob-top"><div><b>' + t('3 步开启自动数据看板') + '</b>' +
      '<small>' + t('适用于已开通 X 蓝V的账号，首次各点开一次，之后自动同步') + '</small></div>' +
      '<span class="xwb-ob-prog">' + done + '/3</span>' +
      '<button type="button" class="xwb-ob-close" data-act="dismiss-onboard" title="' + esc(L3('稍后再说', 'Later', '後で')) + '" aria-label="' + esc(t('关闭')) + '">✕</button></div>' +
      step(1, s1, '同步收益与状态', '打开原创内容奖励页，先确认开通状态与收益', 'https://x.com/i/jf/creators/original_content_rewards') +
      step(2, s2, '同步曝光趋势', '打开 X 数据分析页读取每日曝光与蓝V占比（自动扩到近 90 天）', 'https://x.com/i/account_analytics') +
      step(3, s3, '同步近期爆款', '打开数据分析内容页读取近期爆款榜', 'https://x.com/i/account_analytics/content') +
      '<div class="xwb-ob-final"><span class="xwb-ob-num ok">' + ic('active') + '</span><span class="xwb-ob-info"><b>' + t('完成！常驻 X 右侧栏') + '</b>' +
      '<small>' + t('回到主页自动刷新收益、热点、对标与小精灵写稿') + '</small></span></div>' +
      (done === 0 ? '<div class="xwb-ob-note">' + esc(t('当前账号若未开通 X 蓝V，X 官方会限制数据分析与创作者收益；开通或切换到已开通账号后会自动展示完整看板。')) +
      ' <a href="https://x.com/i/premium_sign_up" target="_blank" rel="noopener">' + esc(t('去开通 X 蓝V')) + '</a></div>' : '') +
      '<div class="xwb-ob-persona"><span>' + esc(t('写作偏好')) + '</span>' +
      [['口语短句', '口语短句，少用破折号'], ['干货清单', '干货清单，结论先行'], ['犀利观点', '观点犀利，结尾加开放提问'], ['实操对比', '多讲实操细节，真实对比变化']].map(([lb, val]) =>
        '<button type="button" class="xwb-chip" data-act="persona-preset" data-v="' + esc(val) + '">' + esc(t(lb)) + '</button>').join('') + '</div>' +
      '<div class="xwb-ob-foot"><span>' + (done >= 3 ? t('已同步') : t('尚未同步')) + '</span>' +
      '<a href="https://x.com/lostindream" target="_blank" rel="noopener">' + t('关注作者') + '</a>' +
      '<span>' + t('好评') + ' ★★★★★</span></div></div></div></div>';
  }

  /* 蓝V洞察自动卡（归位：本期曝光波形下、今日实时之上，与原版同位）。
   * 本地信号生成，无信号整段不渲染；AI 润色入口只在发帖/回复输入框（原版 Pro 功能位），数据页不放卡。 */
  function scheduleExposureAdvice(e, cyc) {
    if (adviceBusy || adviceTimer || (typeof document !== 'undefined' && document.hidden)) return;
    const posts = (contentSync && contentSync.posts) || [];
    if (posts.length < 3) return;
    const sample = C.exposureAdviceSample(posts, (e && e.dailyRows) || [], { now: Date.now(), from: cyc && cyc.from ? Date.parse(cyc.from) : 0 });
    if (!C.exposureAdviceDue(adviceEntry, sample.signature, Date.now())) return;
    adviceTimer = setTimeout(() => {
      adviceTimer = 0; adviceBusy = true;
      const started = aiCast(C.exposureAdvicePrompt(sample, lang()), (ok, out) => {
        adviceBusy = false;
        const cards = ok && out ? C.parseExposureAdvice(out, sample) : [];
        if (cards.length) {
          adviceEntry = { revision: 2, at: Date.now(), signature: sample.signature, cards };
          try { chrome.storage.local.set({ [ADVICE_KEY]: adviceEntry }); } catch (err) {}
          render();
        }
      });
      if (!started) adviceBusy = false;
    }, 1200);
  }
  function renderExposureInsights(e, cyc) {
    scheduleExposureAdvice(e, cyc);
    if (adviceEntry && Array.isArray(adviceEntry.cards) && adviceEntry.cards.length) {
      return '<section class="xwb-vi" aria-label="' + esc(t('蓝V洞察')) + '"' + (adviceEntry.cards.length > 1 ? ' tabindex="0"' : '') + '>' + adviceEntry.cards.map((c) =>
        '<article class="xwb-vi-card"><div class="xwb-vi-head">' + ic('sparkle') + '<strong>' + t('蓝V洞察') + '</strong></div>' +
        '<div class="xwb-vi-body">「' + esc(c.quote) + '」' + esc(c.why) +
        ' <span class="xwb-vi-action"><b>' + t('下篇试试') + '</b> ' + esc(c.action) + '</span></div></article>').join('') + '</section>';
    }
    const tzOff = tzOffsetMin(Date.now());
    const todayKey = EX.keyOf(Date.now(), tzOff);
    const findings = C.exposureFindings({
      dailyRows: (e && e.dailyRows) || [],
      posts: (contentSync && contentSync.posts) || [],
      fromKey: (cyc && cyc.from) || '',
      todayStartMs: Date.parse(todayKey + 'T00:00:00Z') - tzOff * 60000
    });
    if (!findings.length) return '';
    const dayLabel = (k) => String(k || '').slice(5).replace('-', '.');
    const quote = (x) => x.text ? '「' + esc(String(x.text).slice(0, 40)) + '」' : '';
    const cards = findings.map((f) => {
      let label = ''; let evidence = ''; let action = '';
      if (f.type === 'conversion') {
        label = t(f.metric === 'follows' ? '值得续写' : f.metric === 'bookmarks' ? '做成清单' : '延续讨论');
        const metricName = t(f.metric === 'follows' ? '涨粉率' : f.metric === 'bookmarks' ? '收藏率' : '互动率');
        evidence = quote(f) + ' ' + t('的') + metricName + ' ' + f.ratePct + '%，' + t('高于同类平均') + ' ' + f.basePct + '%。';
        action = t(f.metric === 'follows' ? '下篇换个案例，分步讲清怎么做。' : f.metric === 'bookmarks' ? '把要点整理成一张可勾选的清单。' : '列出两种做法，问读者会选哪种。');
      } else if (f.type === 'format') {
        const articleBetter = f.articleRate > f.postRate;
        label = t(articleBetter ? '短帖写成长文' : '长文拆成短帖');
        evidence = t('本期曝光过千的内容里，文章每万次曝光涨粉') + ' ' + f.articleRate + ' ' + t('人，短帖涨粉') + ' ' + f.postRate + ' ' + t('人。');
        action = (articleBetter ? t('试把') + quote(f) + t('展开写成文章，补上过程和结果。') : t('试把') + quote(f) + t('拆成短帖，每条讲清一个做法。'));
      } else {
        const more = f.dViews > 0;
        label = t(more ? '聚焦目标读者' : '扩大触达');
        evidence = dayLabel(f.key) + ' ' + t('蓝V曝光比') + ' ' + dayLabel(f.priorKey) + ' ' + (more ? t('多') : t('少')) + ' ' +
          C.count(Math.abs(f.dViews), lang()) + ' ' + t('次，占比') + (more ? t('降到') : t('升到')) + ' ' + f.sharePct + '%。';
        action = t(more ? '标题点明适合谁，再看蓝V占比。' : '用读者提问开篇，再看蓝V曝光量。');
      }
      return '<article class="xwb-vi-card"><div class="xwb-vi-head">' + ic('sparkle') + '<strong>' + t('蓝V洞察') + '</strong><span>' + esc(label) + '</span></div>' +
        '<div class="xwb-vi-body">' + evidence + ' <span class="xwb-vi-action"><b>' + t('下篇试试') + '</b> ' + esc(action) + '</span></div></article>';
    }).join('');
    return '<section class="xwb-vi" aria-label="' + esc(t('蓝V洞察')) + '"' + (findings.length > 1 ? ' tabindex="0"' : '') + '>' + cards + '</section>';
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
    const labels = { followers: t('认证粉丝'), impressions: t('近90天认证曝光') };
    return '<div class="xwb-elig"><div class="xwb-elig-h"><b>' + t('收益资格进度') + '</b></div>' + statusTagHtml(e) +
      res.bars.map((b) => '<div class="xwb-elig-row"><span class="xwb-elig-lb">' + labels[b.id] + '</span>' +
        '<span class="xwb-elig-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(b.progress * 100) + '"><i style="width:' + Math.round(b.progress * 100) + '%"></i></span>' +
        '<span class="xwb-elig-val">' + (b.known
          ? C.count(b.current, lang()) + ' / ' + C.count(b.threshold, lang()) + (b.met ? ' · ' + t('已达标') : ' · ' + t('还差') + ' ' + C.count(b.remaining, lang()))
          : t('待同步')) + '</span></div>').join('') + '</div>';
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
        : '<p><a href="https://x.com/i/jf/creators/original_content_rewards" target="_blank" rel="noopener">' + t('查看创作者收益门槛 →') + '</a></p>') +
      '<div class="xwb-prem-acts">' +
      '<a class="xwb-prem-btn pri" href="https://x.com/i/premium_sign_up?referring_page=analytics" target="_blank" rel="noopener">' + t('去开通 X 蓝V') + '</a>' +
      '<a class="xwb-prem-btn" href="https://x.com/i/account_analytics" target="_blank" rel="noopener">' + t('已开通，重新检测') + '</a></div>' +
      '<p class="xwb-prem-note">' + esc(t('如果你还有其他已开通蓝V的 X 账号，切换登录后会自动展示完整看板。')) + '</p></div>';
  }
  // 首次同步骨架：本地数据未读完前占位，避免闪 $0 / 空曲线
  function renderDataSkeleton() {
    return '<div class="xwb-skel" role="status" aria-label="' + esc(t('正在同步数据…')) + '">' +
      '<div class="xwb-skel-line w40"></div><div class="xwb-skel-bars">' +
      '<i></i><i></i><i></i><i></i></div><div class="xwb-skel-line w80"></div>' +
      '<div class="xwb-skel-line w60"></div><p>' + t('正在同步数据…') + '</p></div>';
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
      ? L3('涨粉明细 · ' + folMonthDay(pt.from) + '–' + folMonthDay(pt.to), 'Followers · ' + folMonthDay(pt.from) + '–' + folMonthDay(pt.to), 'フォロワー明細 · ' + folMonthDay(pt.from) + '–' + folMonthDay(pt.to))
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
      '<button type="button" class="seg' + (range === item.v ? ' on' : '') + '" data-act="follower-range" data-v="' + item.v + '">' + esc(item.label) + '</button>').join('') + '</span>';
    const loadingTag = followerBackfillingUi
      ? '<span class="fol-loading">' + esc(L3('正在补齐近 1 年…', 'Loading 1y…', '直近1年を補完中…')) + '</span>' : '';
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

    // 收益柱：真实发放 + 预估柱（来自 earningsEstimate().est.mid）；最多 12 期，
    // 固定列宽横向滚动（最新期在最左、初始可见，右滑看更早的期、左滑回最新），不挤压变形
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
    if (bars.length) {
      const max = Math.max(1, ...bars.map((p) => C.num(p.amount)));
      const layout = C.payoutBarLayout(bars.length);
      const dayFmt = (k) => k ? String(k).slice(5).replace('-', '.') : '';
      const qbtn = '<button type="button" class="xwb-qbtn" data-xwb-tip="est" aria-label="' + esc(L3('预估怎么算的', "How it's estimated", '推定の計算方法')) + '">?' +
        '<span class="xwb-tip-src" hidden>' + renderEstInfo() + '</span></button>';
      // C区接线：reference 时图例已赚/待发与柱内已赚段挂原版 earned 式悬浮（view.js earnedTip）
      const refEarnedTip = cyc.referencePer10k ? ' data-xwb-tip="est" tabindex="0"' : '';
      const refEarnedSrc = cyc.referencePer10k ? '<span class="xwb-tip-src" hidden>' + renderReferenceTip(true) + '</span>' : '';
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
          '<span><i class="est"></i>' + t('整期预估') + qbtn + '</span>';
      } else {
        legendItems = '<span><i class="paid"></i>' + t('已发放') + '</span>' +
          '<span><i class="est"></i>' + t('下次预估') + qbtn + '</span>';
      }
      barsHtml =
        '<div class="xwb-bars-scroll" tabindex="0" role="region" aria-label="' + esc(t('左右滑动查看更多期')) + '">' +
        '<div class="xwb-bars' + (isFullEarned ? ' has-lock' : '') + '" style="width:' + layout.innerWidth + 'px">' + bars.map((p) => {
        const amt = C.num(p.amount);
        // 柱高：累计柱下限 24%（无金额计费中 26%）、待估 42%（原版 renderCol barPct）；其余严格比例
        const pct = p.kind === 'accrual' ? (p.hasAmt ? Math.max(24, amt / max * 100) : 26)
          : p.pending ? 42 : amt / max * 100;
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
                  return '<i class="xwb-bar-earned"' + refEarnedTip + ' style="height:' + soFarPct + '%">' + refEarnedSrc + inner + '</i>'; // C区接线：同上 earned 悬浮
                })()
              : '') + '</i>'
          : p.kind === 'accrual'
            ? '<i class="xwb-acc-bar" style="height:' + pct + '%">' +
              (p.accFillPct > 0 ? '<i class="xwb-acc-fill" style="height:' + p.accFillPct + '%"></i>' : '') + '</i>'
            : '<i style="height:' + pct + '%"></i>';
        const val = p.pending ? t('待估')
          : p.kind === 'accrual' && !p.hasAmt ? t('计费中')
          : earnHidden() ? '****' : C.money(amt, 0); // 金额取整
        const tipHtml = p.kind === 'estimate' ? renderNextPayoutTip() : p.kind === 'accrual' ? renderAccrualTip() : renderPayoutTip(p);
        return '<div class="xwb-barcol' + estCls + '" data-xwb-tip="payout" tabindex="0" role="button">' +
          '<span class="xwb-tip-src" hidden>' + tipHtml + '</span>' +
          (p.locked ? '<span class="xwb-lock-pill">✓ ' + t('已封账') + '</span>' : '') +
          '<span class="xwb-barval">' + esc(val) + '</span>' +
          '<div class="xwb-bartrack">' + fill + '</div>' +
          '<span class="xwb-bardate">' + esc(String(p.date || '').slice(5).replace('-', '.')) + '</span></div>';
      }).join('') + '</div></div>' +
        (layout.scrollable ? '<div class="xwb-bars-hint">' + t('左右滑动查看更多期') + '</div>' : '') +
        '<div class="xwb-barlegend">' + legendItems +
        (showAccrual && !isFullEarned ? '<span><i class="accrual"></i>' + t('累计中') + '</span>' : '') +
        '</div>';
    }


    // 距下次收益发放整合进本期曝光头部：日历贴纸（距收益发放 N天）+ 悬浮卡，
    // 不再独立进度段/14 格（对齐参考 renderPayoutCountdown + renderSince）。
    const payoutCountdownHtml = (() => {
      const days = e.daysToNext;
      if (!Number.isInteger(days) || days < 0) return '';
      const payDay = String(cyc.payDate || e.nextPayoutDateText || '').slice(0, 10);
      const day = (k) => k ? String(k).slice(5).replace(/-/g, '.') : '—';
      const todayKey = new Date(Date.now() + tzOffsetMin(Date.now()) * 60000).toISOString().slice(0, 10); // 设置时区今天，与 daysToNext 同口径
      const tip = '<span class="xwb-tip-src" hidden>' + metricDetailHtml({ spirit: 'earnings', title: t('距下次收益发放'), value: days + ' ' + t('天'), formula: t('下次发放日 − 今天'), source: t('X 收益页 · 下次发放日'), steps: [[t('下次发放日'), day(payDay)], [t('今天'), day(todayKey)]], note: cyc.from && cyc.to ? t('对应曝光期 ') + day(cyc.from) + ' ~ ' + day(addDaysStr(cyc.to, -1)) : '' }) + '</span>';
      return '<div class="xwb-paycal" data-xwb-tip="payout-count" tabindex="0" role="img" aria-label="' +
        esc(t('距下次收益发放') + ' ' + days + ' ' + t('天')) + '">' + tip +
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
      : '<div class="xwb-chart-legend"><span class="lg-blue">' + t('每日蓝V占比') + '</span><span class="lg-prev">' + t('7天前') + '</span><span class="lg-gray">' + t('总曝光') + '</span>' +
        '<div class="xwb-chart-row"><div class="xwb-chart">' + svgShare(series, verifiedOk, C.share7Ago(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries)), C.weekAgoRows(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries))) + '</div></div></div>';
    // U9：收益大数字 has-pill/hist-pill 接线（原版 big-row.has-pill 26→23px）：
    // 发放柱可横滑时显示「共 N 期 · 右侧可滑 →」pill 并缩小大数字。
    const pastCount = bars.filter((p) => p.kind !== 'estimate').length;
    const showHistPill = !!(bars.length && C.payoutBarLayout(bars.length).scrollable && pastCount);
    const histPill = showHistPill
      ? '<span class="xwb-hist-pill hist-pill">' + esc(L3('共 ' + pastCount + ' 期 · 右侧可滑 →', pastCount + ' payouts · scroll →', pastCount + ' 期 · 右へスクロール →')) + '</span>' : '';
    return syncStripHtml() + renderOnboardingGuide('full') +
      '<div class="xwb-money' + (showHistPill ? ' has-pill' : '') + '"><b>' + moneyText(e.total) + '<span class="xwb-money-cap">' + t('累计收益') + '</span>' +
        '<button type="button" class="xwb-eye" data-act="earn-eye" aria-pressed="' + earnHidden() + '" aria-label="' + t(earnHidden() ? '显示收益' : '隐藏收益') + '">' + (earnHidden() ? EYE_CLOSED : EYE_OPEN) + '</button></b>' + histPill +
        '<span class="xwb-money-actions"><span class="xwb-sprite-wrap' +
        (heroState.kneading ? ' is-kneading' : '') + (heroState.springing ? ' is-springing' : '') +
        (heroState.reacting ? ' is-reacting' : '') + (heroState.hardPull ? ' is-hard-pull' : '') + '">' +
        '<span class="xwb-spirit-menu" role="menu" aria-label="' + t('小精灵菜单') + '">' +
        '<button type="button" role="menuitem" data-act="sprite">' + MENU_WRITE_ICON + t('帮我写稿') + '</button>' +
        '<button type="button" role="menuitem" data-act="sprite-analyze" aria-haspopup="dialog">' + MENU_ANALYZE_ICON + t('帮我分析') + '</button>' +
        '<button type="button" role="menuitem" class="xwb-spirit-recall" data-act="sprite-recall">' + MENU_WRITE_ICON + L3('写稿中 · 点此收回', 'Drafting · recall', '執筆中 · クリックで戻す') + '</button></span>' +
        '<button type="button" class="xwb-scribe-bubble' + (heroState.thoughtOpen ? ' is-on' : '') +
        (heroState.kneading || heroState.springing || heroState.reacting ? ' is-reaction' : '') +
        '" id="xwbBubble" data-act="bubble"' + (heroState.thoughtOpen ? '' : ' hidden') +
        ' aria-label="' + t('打开 AI 小精灵') + '"><span class="xwb-bubble-spark" hidden>' + ic('sparkle') +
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
        '<div data-xwb-tip="expo-verified" tabindex="0"><span class="xwb-tip-src" hidden>' + expoMetricTip(true, totalViews, verifiedViews, pd) + '</span><span class="xwb-expo-vlabel">' + IC.verified + t('蓝V曝光') + '</span><b class="blue">' + (verifiedOk ? C.count(verifiedViews, lang()) + pctTxt(pd && pd.verifiedPct) : '—') + '</b></div></div>' +
        '<div data-xwb-tip="expo-share" tabindex="0"><span class="xwb-tip-src" hidden>' + expoShareTip(ratio, verifiedViews) + '</span>' +
        ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel) + '</div></div>' +
        chartHtml +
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
        const cands = C.peekCandidates(C.filterDismissedHotPosts(scored, studioLib), state, set, Date.now()); // 同类提示也只避开少看的那一帖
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
        const next = C.swapPick(C.filterDismissedHotPosts(scored, studioLib), state, set, hotPeekSkipped, Date.now());
        if (!next) { hotPeekNote = t('暂时没有更多热帖候选'); if (hotPeekCur) showHotPeek(hotPeekCur); return; }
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
      hotPeekNote = t(settings.aiSpritePeekFreq === 'low' ? '已减少出现频率' : '已恢复正常频率');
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
    return C.peekReason(x, profile, {
      proofTerms: C.proofTerms(mine, Date.now()),
      topicTerms: terms(lib.topic), draftTerms: terms(lib.draft)
    });
  }
  function peekCapsuleHtml(x) {
    if (!peekReasonOf(x)) return '';
    const cap = C.capsuleText(x.velocity);
    return '<span class="xwb-hotpeek-cap cap-' + cap.tier + '">' + esc(cap.text) + '</span>';
  }
  function peekReasonHtml(x) {
    const r = peekReasonOf(x);
    const stat = C.ratioStat(x);
    const statText = stat.kind === 'save' ? t('藏赞比') + ' ' + stat.pct + '%'
      : stat.kind === 'spread' ? t('转赞比') + ' ' + stat.pct + '%'
      : t('互动率') + ' ' + stat.pct + '%';
    let left;
    if (!r) left = ic('tabRadar') + ' ' + esc(t('热度推荐')) + ' · ' + esc(t('平均每小时')) + ' ' + esc(C.count(x.velocity, lang())) + esc(t('次曝光'));
    else if (r.kind === 'proof') left = esc(t('你有一篇提到')) + '『' + esc(r.term) + '』' + esc(t('的帖子，曝光高于平均水平'));
    else if (r.kind === 'topic') left = esc(t('你的选题库里提到过')) + '『' + esc(r.term) + '』';
    else if (r.kind === 'draft') left = esc(t('你的草稿里提到过')) + '『' + esc(r.term) + '』';
    else left = esc(t('你的帖子也提到过')) + '『' + esc(r.term) + '』';
    return '<div class="xwb-hotpeek-sub"><span>' + left + '</span><span>' + esc(statText) + '</span></div>';
  }
  function showHotPeek(x) {
    closeHotPeekKeepQueue();
    hotPeekCur = x;
    const useTr = x.translatedText && (!x.translatedLang || x.translatedLang.toLowerCase().indexOf(lang()) === 0);
    const body = useTr ? x.translatedText : x.text;
    const ava = x.avatar && C.safeHttpsUrl(x.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '<span>' + esc(C.firstGrapheme(x.authorName || x.authorHandle || '?')) + '</span>';
    const low = settings.aiSpritePeekFreq === 'low';
    const dur = Math.round(C.num(x.videoDur));
    const durText = dur > 0 ? String(Math.floor(dur / 60)).padStart(2, '0') + ':' + String(dur % 60).padStart(2, '0') : '';
    const media = x.thumb
      ? '<a class="xwb-hotpeek-media" href=\"' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener noreferrer">' +
        '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(String(C.safeHttpsUrl(x.thumb)).replace(/name=[a-z0-9]+/i, 'name=medium')) + '" alt="">' +
        (x.hasVideo ? '<i class="xwb-hotpeek-play" aria-hidden="true">' + ic('play') + '</i>' : '') +
        (x.hasVideo && durText ? '<em class="xwb-hotpeek-dur">' + durText + '</em>' : '') + '</a>'
      : '';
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
      '<a href=\"' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener noreferrer">' + esc(t('原帖')) + ' ↗</a></div>' +
      '<p>' + esc(body) + (useTr ? ' <i class="xwb-tag">' + esc(t('已译')) + '</i>' : '') + '</p>' +
      (String(body || '').length > 90 ? '<button type="button" class="xwb-hotpeek-expand" data-peek="expand">' + esc(t('展开')) + '</button>' : '') +
      media + '</div>' +
      '<div class="xwb-hotpeek-foot"><span class="xwb-hotpeek-mutewrap">' +
      '<button type="button" class="xwb-hotpeek-mute" data-peek="mute-toggle" aria-haspopup="menu" aria-expanded="' + hotPeekMuteOpen + '">' + ic('bellOff') + ' ' + esc(t('今日免打扰')) + ' ' + ic('chev') + '</button>' +
      (hotPeekMuteOpen ?
        '<span class="xwb-hotpeek-menu" role="menu">' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="today"><b>' + esc(t('今日暂时不需要')) + '</b><span>' + esc(t('今天不再主动弹出，明天自动恢复')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="2h"><b>' + esc(t('2 小时内别打扰')) + '</b><span>' + esc(t('先专注刷推，2 小时后再提醒')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="freq"><b>' + esc(t(low ? '恢复正常频率' : '减少出现频率')) + '</b><span>' + esc(t(low ? '当前已调低 · 恢复后及时提醒热帖' : '每天最多 1 次，仅大爆点提醒')) + '</span></button>' +
        '<button type="button" role="menuitem" data-peek="mute" data-v="off"><b>' + esc(t('关闭自动弹出')) + '</b><span>' + esc(t('之后仍可从热点或推文旁打开')) + '</span></button></span>' : '') +
      '</span><span class="xwb-hotpeek-acts">' +
      '<button type="button" class="xwb-hotpeek-quote" data-peek="quote">' + ic('quote') + ' ' + esc(t('引用写一条')) + '</button>' +
      '<button type="button" class="xwb-hotpeek-go" data-peek="draft">' + ic('sparkle') + ' ' + esc(t('借势写一条')) + '</button></span></div></section>';
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-peek]');
      if (!b) return;
      const act = b.getAttribute('data-peek');
      if (act === 'close') closeHotPeek();
      else if (act === 'next') hotPeekNext();
      else if (act === 'expand') { const src = el.querySelector('.xwb-hotpeek-src'); if (src) src.classList.toggle('expanded'); b.textContent = src && src.classList.contains('expanded') ? t('收起') : t('展开'); }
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
    return out;
  }
  // 写前合并：小精灵/其他页签刚存的条目不在本地快照里，整包写会冲掉。
  // 合并规则：本地条目为准；盘上多出且不在上次快照里的（外部新增）保留；
  // 快照里有、本地已删的尊重删除不复活。
  function persistStudio(cb) {
    const local = studioLib;
    try {
      chrome.storage.local.get([STUDIO_KEY], (r) => {
        if (chrome.runtime && chrome.runtime.lastError) { showFlash(t('保存失败，请重试')); if (cb) cb(false); return; }
        const disk = C.normalizeLibrary(r && r[STUDIO_KEY]);
        const merged = C.normalizeLibrary(local);
        let added = 0;
        ['topic', 'draft', 'work'].forEach((k) => {
          const have = new Set(merged[k].map((it) => String(it.id || it.url || it.title)));
          const snap = studioSnapIds && studioSnapIds[k];
          (disk[k] || []).forEach((it) => {
            const key = String(it.id || it.url || it.title);
            if (have.has(key)) return;
            if (snap && snap.has(key)) return; // 本地已删
            merged[k].push(it); have.add(key); added++;
          });
        });
        studioLib = merged;
        chrome.storage.local.set({ [STUDIO_KEY]: merged }, () => {
          if (chrome.runtime && chrome.runtime.lastError) { showFlash(t('保存失败，请重试')); if (cb) cb(false); return; }
          studioSnapIds = studioIdSets(merged);
          if (added) render();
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
    const r = C.libraryAdd(studioLib, 'topic', { id: 'hot-' + x.id, title: x.text, text: x.text, authorHandle: x.authorHandle, authorName: x.authorName, avatar: x.avatar, url: x.url, views: x.views, likes: x.likes, reposts: x.reposts, replies: x.replies, bookmarks: x.bookmarks, thumb: x.thumb, hasVideo: x.hasVideo, mediaCount: x.mediaCount, postedAt: x.createdAt, source: 'hot' }, Date.now());
    studioLib = r.lib; persistStudio();
    showFlash(t(r.added ? '已加入选题库' : '选题库里已经有了'));
    render();
  }
  function addManualTopic() {
    const inp = $('xwbLibNew');
    const text = inp ? inp.value.trim() : '';
    if (!text) { showFlash(t('先写一个选题')); return; }
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const r = C.libraryAdd(studioLib, studioKind === 'work' ? 'topic' : studioKind, { title: text, text, source: 'manual' }, Date.now());
    studioLib = r.lib; persistStudio(); render();
  }
  /** 打开装配预览：只算将新增/已装配与规则影响，确认前不改 studioLib.skills。 */
  function openSkillPreview(kind, title, candidates) {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    skillPreview = { kind, title: title || '', candidates: candidates.slice(),
      preview: C.skillEquipPreview(studioLib.skills, candidates) };
    studioScreen = 'skills';
    render();
  }
  function confirmSkillPreview() {
    if (!skillPreview) return;
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    // 确认时按当前已装配重算，避免预览期间状态变化导致重复/超上限
    const p = C.skillEquipPreview(studioLib.skills, skillPreview.candidates);
    studioLib.skills = p.next;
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
  function importSkillText() {
    const ta = $('xwbSkillImport');
    const parsed = C.parseSkillText(ta ? ta.value : '');
    if (!parsed.ok) {
      skillImportMsg = t(parsed.error === 'script' ? '含不支持的脚本内容。只接受纯文字写作方法' : parsed.error === 'too-large' ? '文件过大，请精简后重试' : '未识别到写作方法，请用短横线逐条列出');
      render(); return;
    }
    skillImportMsg = '';
    openSkillPreview('import', parsed.title || '', parsed.rules);
  }
  function saveStudioProfile() {
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    studioLib.profile = {
      audience: (($('xwbProfAudience') || {}).value || '').trim().slice(0, 120),
      tone: (($('xwbProfTone') || {}).value || '').trim().slice(0, 120),
      method: (($('xwbProfMethod') || {}).value || '').trim().slice(0, 200)
    };
    persistStudio((ok) => { if (ok) showFlash(t('分身设定已保存')); }); render();
  }
  function runArticle() {
    const topic = (($('xwbArticleTopic') || {}).value || '').trim();
    const material = (($('xwbArticleMaterial') || {}).value || '').trim();
    if (!topic) { showFlash(t('请先填写文章选题')); return; }
    if (material.length > 8000) { showFlash(t('请先将素材精简到 8000 字以内')); return; }
    articleOut = t('写作中…'); render();
    const prompt = C.buildArticlePrompt(topic, material, { lang: lang(), skills: studioLib ? studioLib.skills : [], profile: studioLib ? studioLib.profile : null });
    aiCast(prompt, (ok, out) => {
      articleOut = ok && out ? (window.XAM&&window.XAM.Text?window.XAM.Text.sanitizeDraft(out,{maxLen:8000}):out.trim()) : t('生成未完成，请检查 AI 设置后重试');
      render();
    });
  }
  function saveArticleDraft() {
    if (!articleOut || articleOut === t('写作中…')) return;
    const topic = (($('xwbArticleTopic') || {}).value || '').trim();
    if (!studioLib) studioLib = C.normalizeLibrary(null);
    const r = C.libraryAdd(studioLib, 'draft', { title: topic || articleOut.slice(0, 60), text: articleOut, source: 'article' }, Date.now());
    studioLib = r.lib; persistStudio();
    showFlash(t('文章已存入草稿箱')); studioKind = 'draft'; render();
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
    try { navigator.clipboard.writeText(text).then(() => showFlash(t('已复制拆解')), () => showFlash(t('复制失败，请手动选中复制'))); }
    catch (e) { showFlash(t('复制失败，请手动选中复制')); }
  }

  async function unzipTextEntries(file) {
    if (file.size > 5 * 1024 * 1024) throw new Error('too-large');
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('bad-zip');
    const count = dv.getUint16(eocd + 10, true); if (count > 200) throw new Error('too-many');
    let off = dv.getUint32(eocd + 16, true); const entries = []; let totalOut = 0;
    for (let n = 0; n < count && off + 46 <= buf.length; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), usize = dv.getUint32(off + 24, true);
      const nlen = dv.getUint16(off + 28, true), elen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
      const lho = dv.getUint32(off + 42, true);
      const name = new TextDecoder().decode(buf.slice(off + 46, off + 46 + nlen));
      off += 46 + nlen + elen + clen;
      if (!/\.(md|txt)$/i.test(name) || csize > 512000 || usize > 1048576 || (totalOut += usize) > 2097152) { entries.push({ name, text: '' }); continue; }
      const lnlen = dv.getUint16(lho + 26, true), lelen = dv.getUint16(lho + 28, true);
      const data = buf.slice(lho + 30 + lnlen + lelen, lho + 30 + lnlen + lelen + csize);
      let text = '';
      if (method === 0) text = new TextDecoder().decode(data);
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        // 流式限长解压：声明大小可造假，真实产出超 1MB 立即取消，防解压炸弹
        const reader = stream.getReader(); const dec = new TextDecoder(); let got = 0;
        for (;;) { const r = await reader.read(); if (r.done) break; got += r.value.length;
          if (got > 1048576) { try { await reader.cancel(); } catch (e) {} text = ''; break; }
          text += dec.decode(r.value, { stream: true }); }
        text += dec.decode();
      }
      entries.push({ name, text: text.slice(0, 200000) });
    }
    return entries;
  }
  async function importSkillFile(file) {
    try {
      let parsed;
      if (file.size > 5 * 1024 * 1024) throw new Error('too-large');
      if (/\.zip$/i.test(file.name)) parsed = C.parseSkillZipEntries(await unzipTextEntries(file));
      else parsed = C.parseSkillText(await file.text());
      if (!parsed.ok) { skillImportMsg = t('未识别到写作方法，请用短横线逐条列出'); render(); return; }
      skillImportMsg = '';
      openSkillPreview('import', parsed.title || '', parsed.rules); // 文件导入同样先预览、确认后装配
      return;
    } catch (e) { skillImportMsg = t('文件过大，请精简后重试'); }
    render();
  }
  function runCompareTrial() {
    const topic = (($('xwbCompareTopic') || {}).value || '').trim();
    if (!topic) { showFlash(t('先写一个选题')); return; }
    compareOut = { a: t('写作中…'), b: '' }; render();
    aiCast(C.buildCompareTrialPrompt(topic, { lang: lang(), skills: studioLib ? studioLib.skills : [], profile: studioLib ? studioLib.profile : null }), (ok, out) => {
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
    showFlash(t('已重置学习记录')); render();
  }
  function saveNamedPersonaUi() {
    const name = (($('xwbPersonaName') || {}).value || '').trim();
    if (!name) { showFlash(t('先给分身起个名字')); return; }
    const r = C.saveNamedPersona(studioLib, name, personaLookSel, studioLib ? studioLib.profile : null);
    studioLib = r.lib; persistStudio((ok) => { if (ok) showFlash(t('命名分身已保存')); }); render();
  }
  function applyNamedPersona(name) {
    const per = studioLib && studioLib.personas.find((x) => x.name === name);
    if (!per) return;
    studioLib.profile = Object.assign({}, per.profile); personaLookSel = per.look; persistStudio();
    showFlash(t('已切换分身')); render();
  }
  function linkPublishedUi(id) {
    const inp = $('xwbLinkUrl'); const url = inp ? inp.value.trim() : '';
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
      '<button type="button" class="' + (d.today ? 'today' : '') + (d.count ? ' has' : '') + (d.key === selDay ? ' sel' : '') +
      '" data-act="learn-day" data-v="' + esc(d.key) + '" aria-pressed="' + (d.key === selDay) +
      '" aria-label="' + esc(d.key + ' · ' + t('查看当天明细')) + '" title="' + esc(d.key) + '"><i>' + wd[d.weekday] + '</i><b>' + (d.count || '·') + '</b></button>').join('') + '</div>';
    const dayDetail = C.learningDayDetail(lib, selDay);
    const daySec = (label, list) => list.length
      ? '<div class="xwb-learn-sec"><b>' + esc(label) + ' ' + list.length + '</b>' + list.map((it) =>
        '<div class="xwb-learn-row"><span>' + esc(it.title || String(it.text || '').slice(0, 80)) + '</span><time>' +
        esc(new Date(it.at).toLocaleTimeString(lang() === 'zh' ? 'zh-CN' : lang(), { hour: '2-digit', minute: '2-digit' })) + '</time></div>').join('') + '</div>'
      : '';
    const dayHtml = '<div class="xwb-learn-detail"><div class="xwb-learn-h"><b>' + esc(selDay.slice(5).replace('-', '.')) + ' · ' + t('当天明细') + '</b>' +
      (dayDetail.signalCount > dayDetail.total
        ? '<span>' + t('当日动作') + ' ' + dayDetail.signalCount + ' · ' + t('现存条目') + ' ' + dayDetail.total + '</span>' : '') + '</div>' +
      (dayDetail.total
        ? daySec(t('选题库'), dayDetail.topic) + daySec(t('草稿箱'), dayDetail.draft) + daySec(t('已发布'), dayDetail.work)
        : '<p class="xwb-learn-empty">' + t('这一天还没有记录') + '</p>') + '</div>';
    const libBtns = (it) => '<span class="xwb-libbtns"><button type="button" data-act="lib-write" data-v="' + esc(it.id) + '">' + t('写一条') + '</button>' +
      '<button type="button" data-act="lib-link" data-v="' + esc(it.id) + '">' + t(it.linkedId ? '已关联' : '关联发帖') + '</button>' +
      '<button type="button" data-act="adopt-record" data-v="' + esc(it.id) + '">' + t('记录采纳') + '</button>' +
      '<button type="button" data-act="lib-remove" data-v="' + esc(it.id) + '" aria-label="' + esc(t('移除')) + '">' + ic('trash') + '</button></span>';
    // 选题完整帖子卡：作者/正文全文/媒体/指标/操作；指标只显示真实存下的，缺失不编
    const topicCard = (it) => {
      const ava = it.avatar && C.safeHttpsUrl(it.avatar)
        ? '<img class="xwb-topic-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(it.avatar)) + '" alt="">'
        : '<span class="xwb-topic-ava fb">' + esc(C.firstGrapheme(it.authorName || it.authorHandle || '?')) + '</span>';
      const metrics = [[it.views, t('次曝光')], [it.likes, t('赞')], [it.reposts, t('转发')], [it.replies, t('回复')], [it.bookmarks, t('收藏')]]
        .filter(([v]) => C.num(v) > 0)
        .map(([v, lb]) => '<span><b>' + C.count(v, lang()) + '</b> ' + esc(lb) + '</span>').join('');
      const thumb = it.thumb && C.safeHttpsUrl(it.thumb)
        ? '<a class="xwb-topic-media" href="' + esc(C.safeHttpsUrl(it.url) || C.safeHttpsUrl(it.thumb)) + '" target="_blank" rel="noopener noreferrer">' +
          '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(thumbUrl(C.safeHttpsUrl(it.thumb))) + '" alt="">' +
          (it.hasVideo ? '<em class="xwb-media-badge">' + t('视频') + '</em>' : (it.mediaCount > 1 ? '<em class="xwb-media-badge">' + it.mediaCount + '</em>' : '')) + '</a>'
        : '';
      const when = it.postedAt ? C.ago(it.postedAt, Date.now(), lang()) : C.ago(it.at, Date.now(), lang());
      return '<article class="xwb-topic-card"><header class="xwb-topic-head">' + ava +
        '<span class="xwb-topic-author"><b>' + esc(it.authorName || (it.authorHandle ? '@' + it.authorHandle : t('选题库'))) + '</b>' +
        '<span>' + (it.authorHandle ? '@' + esc(it.authorHandle) + ' · ' : '') + esc(when) + '</span></span>' +
        (it.url && C.safeHttpsUrl(it.url) ? '<a class="xwb-post-original" href="' + esc(C.safeHttpsUrl(it.url)) + '" target="_blank" rel="noopener noreferrer">' + t('查看原帖') + ' ↗</a>' : '') +
        '</header><p class="xwb-topic-text">' + esc(it.text || it.title || '') + '</p>' + thumb +
        '<div class="xwb-topic-metrics">' + (metrics || '<span>' + t('指标待同步') + '</span>') + '</div>' +
        '<footer class="xwb-topic-foot">' + libBtns(it) + '</footer></article>';
    };
    const listHtml = items.length ? items.map((it) => studioKind === 'topic' ? topicCard(it) :
      '<div class="xwb-librow"><div class="xwb-libmain"><b>' + esc(it.title || it.text.slice(0, 60)) + '</b>' +
      '<span>' + (it.authorHandle ? '@' + esc(it.authorHandle) + ' · ' : '') + C.ago(it.at, Date.now(), lang()) +
      (it.views ? ' · ' + C.count(it.views, lang()) + ' ' + t('次曝光') : '') + '</span></div>' +
      libBtns(it) + '</div>').join('')
      : '<div class="xwb-studio-empty"><span class="xwb-studio-scholar" aria-hidden="true">' + (Sprite.draftSpirit ? Sprite.draftSpirit() : (Sprite.SCHOLAR_MASCOT_SVG || '')) + '</span><p>' + esc(emptyText) + '</p>' +
        (studioKind === 'topic' && !studioQuery ? '<button type="button" class="xwb-studio-gohot" data-act="studio-goto-hot">' + esc(t('去热点找选题')) + '</button>' : '') + '</div>';
    const skillsHtml = C.WRITING_SKILLS.map((sk) =>
      '<button type="button" class="xwb-chip' + (lib.skills.indexOf(sk.id) >= 0 ? ' on' : '') + '" data-act="skill-toggle" data-v="' + sk.id + '" title="' + esc(t(sk.rule)) + '">' + esc(t(sk.label)) + '</button>').join('') +
      lib.skills.filter((x) => !C.WRITING_SKILLS.some((sk) => sk.id === x)).map((x) =>
        '<button type="button" class="xwb-chip on" data-act="skill-toggle" data-v="' + esc(x) + '" title="' + esc(x) + '">' + esc(x.slice(0, 14)) + '</button>').join('');
    const voiceOpts = '<option value=""' + (voiceSel.mode !== 'benchmark' ? ' selected' : '') + '>' + esc(t('我的风格')) + '</option>' +
      (benchmarks || []).map((b) => '<option value="' + esc(b.handle) + '"' + (voiceSel.mode === 'benchmark' && String(voiceSel.handle).toLowerCase() === String(b.handle).toLowerCase() ? ' selected' : '') + '>' + esc(b.name || ('@' + b.handle)) + '</option>').join('');
    const headHtml = '<div class="xwb-studio-head"><select id="xwbStudioVoice" class="xwb-studio-voice" aria-label="' + esc(t('我的风格')) + '">' + voiceOpts + '</select>' +
      '<button type="button" class="xwb-studio-write" data-act="studio-write">' + ic('tabStudio') + ' ' + esc(t('写一条')) + '</button></div>' +
      '<div class="xwb-studio-chips">' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'works' ? ' on' : '') + '" data-act="studio-screen" data-v="works" aria-pressed="' + (studioScreen === 'works') + '">' + esc(t('作品')) + '</button>' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'skills' ? ' on' : '') + '" data-act="studio-screen" data-v="skills" aria-pressed="' + (studioScreen === 'skills') + '">' + esc(t('装配技能')) + ' · ' + esc(lib.skills.length ? t('已装配') + ' ' + lib.skills.length : t('未装配')) + '</button>' +
      '<button type="button" class="xwb-chip' + (studioScreen === 'profile' ? ' on' : '') + '" data-act="studio-screen" data-v="profile" aria-pressed="' + (studioScreen === 'profile') + '">' + esc(t('写作偏好')) + '</button></div>';
    const worksHtml =
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + ic('calendar') + ' ' + t('学习日历') + '</b><span class="xwb-studio-note">' + t('收藏选题与存草稿都会记在这里') + '</span></div>' + weekHtml + dayHtml + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-chips">' + kinds.map(([k, lb]) =>
        '<button type="button" class="xwb-chip' + (studioKind === k ? ' on' : '') + '" data-act="lib-kind" data-v="' + k + '">' + lb + ' ' + lib[k].length + '</button>').join('') + '</div>' +
      '<div class="xwb-libsearch"><input id="xwbLibQuery" type="text" placeholder="' + esc(t('搜索内容或作者')) + '" value="' + esc(studioQuery) + '">' +
      '<button type="button" data-act="lib-search">' + ic('search') + ' ' + t('搜索') + '</button></div>' +
      '<div class="xwb-libsearch"><input id="xwbLinkUrl" type="text" placeholder="' + esc(t('粘贴已发布帖子链接，再点条目「关联发帖」')) + '"></div>' + listHtml +
      '<div class="xwb-libsearch"><input id="xwbLibNew" type="text" maxlength="160" placeholder="' + esc(t('手动记一个选题')) + '">' +
      '<button type="button" data-act="lib-add-manual">' + t('加入选题') + '</button></div></div>';
    const profileHtml =
      '<div class="xwb-pcard" id="xwbProfileCard"><div class="xwb-pcard-h"><b>' + ic('audience') + ' ' + t('分身设定') + '</b></div>' +
      '<label class="xwb-profrow"><span>' + ic('audience') + ' ' + t('写给谁') + '</span><input id="xwbProfAudience" maxlength="120" placeholder="' + esc(t('例如，AI 工具新手')) + '" value="' + esc(studioDraftInputs.xwbProfAudience != null ? studioDraftInputs.xwbProfAudience : lib.profile.audience) + '"></label>' +
      '<label class="xwb-profrow"><span>' + ic('tone') + ' ' + t('语气') + '</span><input id="xwbProfTone" maxlength="120" placeholder="' + esc(t('例如，像朋友聊天')) + '" value="' + esc(studioDraftInputs.xwbProfTone != null ? studioDraftInputs.xwbProfTone : lib.profile.tone) + '"></label>' +
      '<label class="xwb-profrow"><span>' + ic('style') + ' ' + t('写法') + '</span><input id="xwbProfMethod" maxlength="200" placeholder="' + esc(t('例如，先讲踩坑，再给步骤')) + '" value="' + esc(studioDraftInputs.xwbProfMethod != null ? studioDraftInputs.xwbProfMethod : lib.profile.method) + '"></label>' +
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
        '<p class="xwb-skill-preview-note">' + t('装配后将用于下一次创作，不会改动已保存的草稿。') +
        (p.truncated ? ' ' + t('已装配已达上限，超出部分不会加入。') : '') + '</p>' +
        '<div class="xwb-pcard-btns"><button type="button" data-act="skill-confirm" ' + (p.add.length ? '' : 'disabled') + '>' + t('确认装配') + '</button>' +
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
      '<button type="button" class="xwb-skill-get" data-act="skill-zip-btn">' + t('选择文件') + '</button></div></div>' +
      '<div class="xwb-skill-notes"><span>' + t('本机读取') + '</span><span>' + t('不运行脚本') + '</span><span class="warn">' + t('不检测病毒') + '</span></div>' +
      '<div class="xwb-chips">' + skillsHtml + '</div>' + skillPreviewHtml +
      '<textarea id="xwbSkillImport" class="xwb-polish-ta" rows="3" placeholder="' + esc(t('粘贴自己的 Skill 纯文本（短横线逐条列写作方法），本机解析、不运行脚本')) + '">' + esc(studioDraftInputs.xwbSkillImport || '') + '</textarea>' +
      (skillImportMsg ? '<div class="xwb-range-line">' + esc(skillImportMsg) + '</div>' : '') +
      '<div class="xwb-pcard-btns"><button type="button" data-act="skill-import">' + ic('importPack') + ' ' + t('导入并预览') + '</button>' +
      '<button type="button" data-act="skill-zip-btn">' + ic('importPack') + ' ' + t('导入 Skill ZIP') + '</button>' +
      '<input id="xwbSkillFile" type="file" accept=".zip,.md,.txt" hidden></div></div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('写文章') + '</b></div>' +
      '<input id="xwbArticleTopic" class="xwb-libtopic" maxlength="200" placeholder="' + esc(t('文章选题')) + '" value="' + esc(studioDraftInputs.xwbArticleTopic || '') + '">' +
      '<textarea id="xwbArticleMaterial" class="xwb-polish-ta" rows="4" maxlength="8000" placeholder="' + esc(t('素材（可选，最多 8000 字）')) + '">' + esc(studioDraftInputs.xwbArticleMaterial || '') + '</textarea>' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="article-run">' + t('生成文章') + '</button>' +
      (articleOut && articleOut !== t('写作中…') ? '<button type="button" data-act="article-save">' + t('保存草稿') + '</button>' : '') + '</div>' +
      (articleOut ? '<div class="xwb-ai-out">' + esc(articleOut) + '</div>' : '') + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('对比试写') + '</b><span class="xwb-studio-note">' + t('1 次生成两版，装配前后对照') + '</span></div>' +
      '<input id="xwbCompareTopic" class="xwb-libtopic" maxlength="200" placeholder="' + esc(t('输入一个选题，对比装配前后')) + '" value="' + esc(studioDraftInputs.xwbCompareTopic || '') + '">' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="compare-run">' + t('对比试写') + '</button></div>' +
      (compareOut ? '<div class="xwb-ai-out"><b>A</b> ' + esc(compareOut.a) + '</div><div class="xwb-ai-out"><b>B</b> ' + esc(compareOut.b) + '</div>' +
        '<div class="xwb-pcard-btns"><button type="button" data-act="compare-save" data-v="a">' + t('存 A 版草稿') + '</button><button type="button" data-act="compare-save" data-v="b">' + t('存 B 版草稿') + '</button></div>' : '') + '</div>';
    const profileHtml2 = profileHtml +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('AI 对照洞察') + '</b></div>' +
      '<div class="xwb-pcard-btns"><button type="button" data-act="contrast-run">' + t('对照两条相近曝光的帖子') + '</button></div>' +
      (contrastOut ? '<div class="xwb-ai-out">' + esc(contrastOut) + '</div>' : '') +
      (() => { const st = C.adoptionStats(lib, myPosts); return '<div class="xwb-range-line">' + t('采纳回流') + '：' + st.linked + '/' + st.total + (st.linked ? ' · ' + t('平均曝光') + ' ' + C.count(st.avgViews, lang()) : '') + '</div>'; })() + '</div>' +
      '<div class="xwb-pcard"><div class="xwb-pcard-h"><b>' + t('命名分身') + '</b></div>' +
      '<div class="xwb-lookrow">' + C.VOICE_LOOKS.map((lk) => '<button type="button" class="xwb-look' + (personaLookSel === lk.id ? ' on' : '') + '" data-act="persona-look" data-v="' + lk.id + '" aria-label="' + esc(lk.id) + '">' + C.voiceLookSvg(lk.id, 24) + '</button>').join('') + '</div>' +
      '<div class="xwb-libsearch"><input id="xwbPersonaName" maxlength="24" placeholder="' + esc(t('给当前分身设定起个名字')) + '"><button type="button" data-act="persona-save-named">' + t('保存命名分身') + '</button></div>' +
      (lib.personas.length ? '<div class="xwb-chips">' + lib.personas.map((per) => '<button type="button" class="xwb-chip" data-act="persona-apply" data-v="' + esc(per.name) + '">' + C.voiceLookSvg(per.look, 16) + ' ' + esc(per.name) + '</button>').join('') + '</div>' : '') +
      '<div class="xwb-pcard-btns"><button type="button" data-act="learn-pause" aria-pressed="' + !!lib.paused + '">' + t(lib.paused ? '恢复学习' : '暂停学习') + '</button><button type="button" data-act="learn-reset">' + (resetArm ? t('确认重置学习记录？') : t('重置学习记录')) + '</button></div></div>';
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
    const pause = wait > 0 ? t('约') + ' ' + wait + ' ' + t('分钟后可重新解读') : '';
    const tip = pause || (tooFew ? t('热点不足，稍后再试')
      : trendAt && ready ? t('重新解读热点') + '（' + C.ago(trendAt, Date.now(), lang()) + t('更新') + '）'
      : t('重新解读热点'));
    const feedback = trendFailed ? t('暂时无法解读，稍后自动重试') : tooFew && !ready ? t('热点不足，稍后再试') : pause;
    const links = ready && trendExpanded ? sourcesAll.map((x) => {
      const shown = x.translatedText || x.text || '';
      const title = tweetTitleAttr(shown, x.text);
      const vel = C.num(x.velocity) || (C.num(x.createdAt) > 0 ? C.num(x.views) / Math.max(0.1, (Date.now() - C.num(x.createdAt)) / 3600000) : 0);
      return '<div class="xwb-reading-src"><span class="xwb-reading-src-main">' +
        '<span class="xwb-reading-src-meta">' + (x.avatar && C.safeHttpsUrl(x.avatar) ? '<img class="xwb-reading-src-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '') +
        '<b>@' + esc(x.authorHandle || '') + '</b>' +
        (vel > 0 ? '<em class="xwb-velocity xwb-vel-' + (vel >= 10000 ? 'hot' : vel >= 1000 ? 'rising' : 'calm') + '" title="' + velTitle(vel) + '">' + Sprite.velocitySvg(vel) + '<span>' + C.velocityText(vel) + '</span></em>' : '') +
        (x.hasVideo ? '<span class="xwb-reading-src-media">' + ic('play') + t('视频') + '</span>' : (x.thumb || x.mediaCount ? '<span class="xwb-reading-src-media">' + ic('grid') + t('图') + '</span>' : '')) +
        '</span>' +
        '<a href=\"' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener noreferrer" title="' + title + '">' + esc(shown) + '</a></span>' +
        '<button type="button" class="xwb-chip-xs pri" data-act="draft" data-v="' + esc(x.id) + '">' + ic('sparkle') + t('借势写') + '</button></div>';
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
      '<button type="button" class="xwb-ins-refresh" data-act="trend-run" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"' +
      (trendBusy || tooFew || hotSyncing ? ' disabled' : '') + '>' + ic('refresh') + '</button>' +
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
    let items = C.filterDismissedHotPosts(r.items, studioLib); // 少看只隐藏单帖，同作者其他帖照常
    if (filter === 'fast') items = items.filter((x) => x.velocity >= 2000).sort((a, b) => b.velocity - a.velocity);
    else items = C.studioRank(items, studioLib, myPosts, Date.now()); // 商店版 studio.js profile+rank：proof/learn 权重字段
    items = items.slice(0, 15);
    scheduleTrendCheck(r.items);
    const filt = [['match', ic('interest'), t('为你推荐')], ['fast', Sprite.velocitySvg(20000), t('高流速')]];
    const hotSt = C.hotSyncState(hotRec, Date.now(), typeof navigator === 'undefined' || navigator.onLine !== false);
    // 商店版 view.js:4240 notices 原文案 + syncText 口径：updatedAt 随池更新，
    // 有池即显示「x更新」；「浏览 X 首页…」只是从未更新时的兜底行（原版同有）。
    const hotNotice = hotSyncing ? ''
      : hotSt.kind === 'cooldown' ? t('已触发限流保护，约') + ' ' + Math.max(1, Math.ceil(hotSt.retryInMs / 60000)) + ' ' + t('分钟后恢复')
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
      : hotNotice || (hotAt ? C.ago(hotAt, Date.now(), lang()) + t('更新')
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
      '<button type="button" class="xwb-mini-act' + (hotSyncing ? ' busy' : '') + '" data-act="hot-refresh"' + (hotSyncing || hotSt.kind === 'cooldown' ? ' disabled' : '') + '>' +
      '<span' + (hotSyncing ? ' aria-hidden="true"' : '') + '>' + ic('refresh') + t('刷新热点') + '</span>' +
      (hotSyncing ? '<span>' + scanner + t('刷新中') + '</span>' : '') + '</button></div>' +
      '<div class="xwb-hot-status' + (!hotSyncing && hotSt.kind === 'cooldown' ? ' warn' : '') + '" role="status"' +
      (hotSyncing ? ' aria-label="' + esc(t('正在刷新热点…')) + '"' : '') +
      ' style="--xwb-radar-delay:' + radarDelay + 'ms">' + esc(status) +
      (hotSyncing ? '<i class="xwb-radar-scan" aria-hidden="true"></i>' : '') + '</div>' +
      (C.netState(navigator) !== 'online' ? '<div class="xwb-offline" role="status">' + t(C.netState(navigator) === 'offline' ? '当前离线，显示本地缓存' : '当前弱网，显示本地缓存') + '</div>'
        : '');
    if (!items.length) {
      const empty = !radarItems.length ? t('暂无热帖。这里会显示近 24 小时发布、浏览量达到 500 的原创帖。')
        : filter === 'match' ? t('暂时没有更多推荐，试试「刷新热点」。')
        : t('暂时没有高流速热帖，去「为你推荐」看看。');
      return toolbar + '<div class="xwb-empty-card">' + empty + '</div>';
    }
    const watched = new Set(benchmarks.map((b) => String(b.handle || '').toLowerCase()));
    const savedIds = new Set((studioLib ? studioLib.topic : []).map((it) => it.id));
    const myAvg = myPosts.length ? myPosts.reduce((a, x) => a + C.num(x.views), 0) / myPosts.length : 0;
    const topicTerms = studioLib ? studioLib.topic.flatMap((it) => String(it.title || '').split(/\s+/).filter((w) => w.length >= 2)) : [];
    const listHtml = '<div class="xwb-list" style="--xwb-radar-delay:' + radarDelay + 'ms">' + items.map((x, i) => {
      const ava = x.avatar && C.safeHttpsUrl(x.avatar) ? '<img class="xwb-pick-ava" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(x.avatar)) + '" alt="">' : '<span class="xwb-pick-ava fb">' + esc(C.firstGrapheme(x.authorName || x.authorHandle || '?')) + '</span>';
      const durBadge = x.hasVideo && x.videoDur ? '<em class="xwb-media-badge">' + Math.floor(Math.round(x.videoDur) / 60) + ':' + String(Math.round(x.videoDur) % 60).padStart(2, '0') + '</em>' : (x.mediaCount > 1 ? '<em class="xwb-media-badge">' + x.mediaCount + '</em>' : '');
      const thumb = x.thumb && C.safeHttpsUrl(x.thumb) ? '<a class="xwb-rowmedia" href="' + esc(C.safeHttpsUrl(x.url) || '#') + '" target="_blank" rel="noopener noreferrer" aria-label="' + t('查看原帖') + '"><img class="xwb-rowthumb" src="' + esc(thumbUrl(C.safeHttpsUrl(x.thumb))) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' + (x.hasVideo ? '<i class="xwb-play">' + ic('play') + '</i>' : '') + durBadge + '</a>' : '';
      const quotedHtml = x.quoted && x.quoted.text ? '<a class="xwb-quoted" href="' + esc(C.safeHttpsUrl(x.quoted.id && /^[A-Za-z0-9_]{1,15}$/.test(x.quoted.handle || '') && /^\d+$/.test(String(x.quoted.id)) ? 'https://x.com/' + x.quoted.handle + '/status/' + x.quoted.id : x.url) || '#') + '" target="_blank" rel="noopener noreferrer"><b>' + esc(x.quoted.name || ('@' + x.quoted.handle)) + '</b><span>@' + esc(x.quoted.handle) + '</span><p>' + esc(x.quoted.text) + '</p></a>' : '';
      const useTr = x.translatedText && (!x.translatedLang || x.translatedLang.toLowerCase().indexOf(lang()) === 0);
      const why = x.why ? { kind: x.why, label: { result: '同类高曝光', learn: '近期兴趣', topic: '主题相符', hot: '热点探索' }[x.why] || '热点探索', detail: x.termSource || '', term: x.term || '' } : C.radarWhy(x, { topicTerms, myAvgViews: myAvg });
      const whyIcon = { topic: ic('tabBench'), learn: ic('interest'), result: ic('tabMe'), hot: ic('tabRadar') }[why.kind];
      const badge = filter === 'fast'
        ? '<span class="xwb-radar-rank">' + (i + 1) + '</span>'
        : '<span class="xwb-reason ' + why.kind + '" title="' + esc(t(why.detail) + (why.term ? ' · ' + why.term : '')) + '">' + whyIcon + t(why.label) + '</span>';
      const isWatched = watched.has(String(x.authorHandle || '').toLowerCase());
      const saved = savedIds.has('hot-' + x.id);
      const isNewRow = hotSeenIds && !hotSeenIds.has(String(x.id));
      return '<div class="xwb-row xwb-pick' + (isNewRow ? ' xwb-row-enter' : '') + '" data-hot-id="' + esc(x.id) + '">' +
        '<div class="xwb-pick-head"><span class="xwb-pick-author" title="@' + esc(x.authorHandle) + '">' + ava +
        '<b>' + esc(x.authorName || ('@' + x.authorHandle)) + '</b><span class="xwb-pick-handle">@' + esc(x.authorHandle) + '</span></span>' + badge + '</div>' +
        '<div class="xwb-pick-split"><div class="xwb-pick-txt"><span title="' + tweetTitleAttr(useTr ? x.translatedText : x.text, x.text) + '">' + esc(useTr ? x.translatedText : x.text) + '</span>' +
        // 商店版 view.js:4178 radarPostUrl + 4213：有 url 必显「查看原帖 ↗」紧跟正文
        ((/^https:\/\/(?:www\.)?x\.com\//.test(x.url || '') ? x.url : /^\d+$/.test(String(x.id)) ? 'https://x.com/i/status/' + x.id : '')
          ? '<a class="xwb-post-original" href="' + esc(/^https:\/\/(?:www\.)?x\.com\//.test(x.url || '') ? x.url : 'https://x.com/i/status/' + x.id) + '" target="_blank" rel="noopener noreferrer">' + t('查看原帖') + ' ↗</a>' : '') +
        '</div>' + quotedHtml + thumb + '</div>' +
        '<div class="xwb-rowmeta"><em class="xwb-velocity xwb-vel-' + (x.velocity >= 10000 ? 'hot' : x.velocity >= 1000 ? 'rising' : 'calm') + '" title="' + velTitle(x.velocity) + '">' + Sprite.velocitySvg(x.velocity) + '<span class="xwb-vel-num">' + C.velocityText(x.velocity) + '</span></em>' +
        '<span>· ' + t('互动') + ' <span class="xwb-radar-eng">' + (x.engRate * 100).toFixed(1) + '%</span></span>' +
        '<time>' + C.ago(x.createdAt, Date.now(), lang()) + '</time></div>' +
        '<footer class="xwb-rowfoot">' +
        '<button type="button" class="xwb-chip-xs" data-act="hot-less" data-v="' + esc(x.id) + '">' + ic('less') + t('少看') + '</button>' +
        (isWatched ? '<button type="button" class="xwb-chip-xs is-watched" data-act="bench-remove" data-v="' + esc(x.authorHandle) + '" title="' + esc(t('移出对标')) + '">' + t('✓取消对标') + '</button>' : '<button type="button" class="xwb-chip-xs" data-act="bench-add-h" data-v="' + esc(x.authorHandle) + '" title="' + esc(t('加入对标账号')) + '">' + t('+ 对标') + '</button>') +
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
    const status = bmSync ? t('同步中') + ' ' + bmSync.done + '/' + bmSync.total
      : (benchState && benchState.updatedAt ? C.ago(benchState.updatedAt, Date.now(), lang()) + t('同步') + ' · ' + t('自动保鲜') : t('自动保鲜'));
    const rotation = t('自动轮转') + '：' + rot.due.length + ' ' + t('位待同步') +
      (rot.cooling.length ? ' · ' + rot.cooling.length + ' ' + t('位冷却中') + (rot.nextWaitMs ? '（' + Math.ceil(rot.nextWaitMs / 60000) + ' ' + t('分钟后') + '）' : '') : '');
    return '<div class="xwb-bm-syncbar" role="status"><span class="xwb-bm-syncbar-t"><b>' + esc(status) + '</b><small>' + esc(rotation) + '</small></span>' +
      '<button type="button" data-act="bm-fetch-all"' + (bmSync || !benchmarks.length ? ' disabled' : '') + '>' +
      ic('refresh') + (bmSync ? t('同步中') : t('全部刷新')) + '</button></div>';
  }

  function renderBench() {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (bmDetail) {
      const b = benchmarks.find((x) => String(x.handle).toLowerCase() === bmDetail.toLowerCase());
      if (!b) { bmDetail = ''; return renderBench(); }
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
        [7, 30].map((d) => '<button type="button" class="' + (bmRange === d ? 'on' : '') + '" data-act="bm-range" data-v="' + d + '">' + t('近') + d + t('天') + '</button>').join('') +
        '</span><span class="xwb-bmseg xwb-bmseg-r">' +
        [['views', t('曝光')], ['velocity', t('流速')]].map(([k, lb]) => '<button type="button" class="' + (bmSort === k ? 'on' : '') + '" data-act="bm-sort" data-v="' + k + '">' + lb + '</button>').join('') + '</span></div>';
      const updAgo = (() => {
        if (!b.updatedAt) return '';
        const mins = Math.max(0, Math.floor((Date.now() - b.updatedAt) / 60000));
        if (mins < 1) return t('刚刚更新');
        if (mins < 60) return mins + ' ' + t('分钟前更新');
        if (mins < 1440) return Math.floor(mins / 60) + ' ' + t('小时前更新');
        return Math.floor(mins / 1440) + ' ' + t('天前更新');
      })();
      const cardEditing = !!(bmCardEdit && String(bmCardEdit.handle).toLowerCase() === String(b.handle).toLowerCase());
      const cardEditorHtml = cardEditing
        ? '<div class="xwb-bmcardedit"><textarea id="xwbBmCardEdit" rows="3" maxlength="800" aria-label="' + esc(t('编辑风格卡（3 行：开场 / 节奏 / 口吻）')) + '" placeholder="' + esc(t('编辑风格卡（3 行：开场 / 节奏 / 口吻）')) + '">' + esc(bmCardEdit.draft) + '</textarea>' +
          '<div class="xwb-bmcardedit-note">' + t('最多 3 行，保存时自动净化') +
          ' <span id="xwbBmCardCount">' + String(bmCardEdit.draft || '').length + '/800</span></div>' +
          '<div class="xwb-bmcardedit-btns">' +
          (card ? '<button type="button" data-act="bm-card-clear" data-v="' + esc(b.handle) + '">' + t('清空') + '</button>' : '') +
          '<span class="xwb-set-footsp"></span><button type="button" data-act="bm-card-cancel">' + t('取消') + '</button>' +
          '<button type="button" class="pri" data-act="bm-card-save">' + t('保存') + '</button></div></div>'
        : '';
      return '<div class="xwb-bmhead"><button type="button" class="xwb-bmback" data-act="bench-back" aria-label="' + t('返回') + '">' + ic('back') + '</button><b>' + t('对标近期爆款') + '</b>' +
        '<span class="xwb-bmhead-acts"><button type="button" class="xwb-bmicon" data-act="bm-fetch" data-v="' + esc(b.handle) + '" title="' + esc(L3('刷新该账号', 'Refresh this account', 'このアカウントを更新')) + '" aria-label="' + esc(L3('刷新该账号', 'Refresh this account', 'このアカウントを更新')) + '">' + ic('refresh') + '</button>' +
        '<button type="button" class="xwb-bmicon" data-act="bench-remove" data-v="' + esc(b.handle) + '" title="' + esc(L3('移出对标', 'Remove benchmark', 'ベンチマークから外す')) + '" aria-label="' + esc(L3('移出对标', 'Remove benchmark', 'ベンチマークから外す')) + '">' + ic('trash') + '</button>' +
        '<button type="button" class="xwb-bmhead-write" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Write in ' + (b.name || b.handle) + "'s style", (b.name || b.handle) + ' のスタイルで書く')) + '">+ ' + t('用 TA 风格写') + '</button></span></div>' +
        '<div class="xwb-bmprofile">' + (b.avatar && C.safeHttpsUrl(b.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" class="xwb-bmava lg" data-initial="' + esc(String(b.name || b.handle || '?').slice(0, 1).toUpperCase()) + '" src="' + esc(C.safeHttpsUrl(b.avatar)) + '" alt="">' : '<span class="xwb-bmava lg fb">' + esc(String(b.name || b.handle || '?').slice(0, 1).toUpperCase()) + '</span>') + '<div class="xwb-bmprofile-t"><b>' + esc(b.name) + '</b><span>@' + esc(b.handle) + ' · ' + t('近30天已存') + ' ' + b.posts + ' ' + t('条') + (updAgo ? ' · ' + updAgo : '') + '</span>' +
        (b.lastError ? '<span class="xwb-bmerr">' + t('拉取失败') + ': ' + esc(b.lastError) + ' · ' + t('打开 TA 主页浏览一下会自动归档') + '</span>' : '') + '</div></div>' +
        (() => { const perf = C.voicePerfFromAdoptions ? C.voicePerfFromAdoptions(studioLib, myPosts, b.handle) : null;
          if (perf && perf.count > 0) return '<div class="xwb-bmsum">' + t('用 TA 风格发过') + ' ' + perf.count + ' ' + t('篇') +
            (perf.avgImpressions > 0 ? ' · ' + t('平均曝光') + ' ' + C.count(perf.avgImpressions, lang()) : '') +
            (perf.liftPct != null ? '（' + t(perf.liftPct >= 0 ? '高于均值' : '低于均值') + ' ' + (perf.liftPct >= 0 ? '+' : '') + perf.liftPct + '%）' : '') + '</div>';
          return b.voiceWriteCount ? '<div class="xwb-bmsum">' + t('用 TA 风格写过') + ' ' + (Number(b.voiceWriteCount) || 0) + ' ' + t('次') + '</div>' : ''; })() +
        '<div class="xwb-lookrow"><span>' + t('分身形象') + '</span>' + C.VOICE_LOOKS.map((lk) =>
          '<button type="button" class="xwb-look' + ((voiceLooks[String(b.handle).toLowerCase()] || 'star-blue') === lk.id ? ' on' : '') + '" data-act="voice-look" data-v="' + esc(b.handle + ':' + lk.id) + '" aria-label="' + esc(lk.id) + '">' + C.voiceLookSvg(lk.id, 24) + '</button>').join('') + '</div>' + statsHtml +
        (card ? '' : cardEditing ? '<div class="xwb-bmcardtext">' + cardEditorHtml + '</div>'
          : '<div class="xwb-bmstylehint"><span>' + t('提炼 3 条风格特征，与近期推文一起稳定复刻 TA 的写法') + '</span>' +
          '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '">+ ' + t('提炼风格卡') + '</button>' +
          '<button type="button" data-act="bm-card-edit" data-v="' + esc(b.handle) + '">' + t('手动填写') + '</button></div>') +
        '<div class="xwb-bmformula"><div class="xwb-bmformula-h"><b><span class="xwb-scholar" aria-hidden="true">' + (Sprite.SCHOLAR_MASCOT_SVG || '') + '</span> ' + t('爆款公式解读') + '</b>' +
          '<button type="button" data-act="bm-formula" data-v="' + esc(b.handle) + '">' + ic('sparkle') + ' ' + (b.formula && b.formula.text ? t('重新解读') : t('AI 解读')) + '</button></div>' +
          (summary ? '<p>' + esc(summary) + '</p>' : '') +
          (b.formula && b.formula.text ? formulaBulletsHtml(b.formula.bullets && b.formula.bullets.length ? b.formula.bullets : String(b.formula.text).split('\n').filter(Boolean)) +
            (b.formula.topics && b.formula.topics.length ? '<div class="xwb-bmtopics">' + b.formula.topics.map((x) => '<span>' + esc(x) + '</span>').join('') + '</div>' : '')
            : '<p class="xwb-bmformula-empty">' + t('点 AI 解读提炼共性公式与新选题') + '</p>') + '</div>' + rangeHtml +
        '<div class="xwb-bmtools">' +
          '<button type="button" data-act="bm-fetch" data-v="' + esc(b.handle) + '">' + ic('refresh') + ' ' + t('刷新归档') + '</button>' +
          '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '">' + ic('sparkle') + ' ' + (card ? t('重生成风格卡') : t('生成风格卡')) + '</button>' +
          '<button type="button" class="' + (isVoice ? 'on' : '') + '" data-act="bm-voice" data-v="' + esc(b.handle) + '">' + (isVoice ? '✓ ' + t('当前分身') : t('设为分身')) + '</button>' +
        '</div>' +
        (card ? '<div class="xwb-bmcardtext"><div class="xwb-bmcard-h"><b>' + ic('sparkle') + ' TA ' + t('风格卡已生效') + ' ' + ic('active') + '</b><span>' +
          (cardEditing ? '' : '<button type="button" data-act="bm-card" data-v="' + esc(b.handle) + '">' + t('重新提炼') + '</button>' +
          '<button type="button" data-act="bm-card-edit" data-v="' + esc(b.handle) + '">' + t('编辑') + '</button>') + '</span></div>' +
          (cardEditing ? cardEditorHtml
            : card.split('\n').map((ln) => { const i = ln.indexOf('：'); return i > 0 ? '<p><b>' + esc(ln.slice(0, i)) + '</b>' + esc(ln.slice(i + 1)) + '</p>' : '<p>' + esc(ln) + '</p>'; }).join('') +
              '<div class="xwb-bmcard-note">' + t('写稿时与 TA 近期推文共同生效，稳定复刻 TA 的写法') + '</div>') + '</div>' : '') +
        (top.length ? '<div class="xwb-hitlist">' + top.map((p, i) => {
          const useTr = p.translatedText && (!p.translatedLang || String(p.translatedLang).toLowerCase().indexOf(lang()) === 0);
          const maxV = top.reduce((m, x) => Math.max(m, C.num(x.views)), 0);
          const pct = maxV > 0 ? Math.max(4, Math.round(C.num(p.views) / maxV * 100)) : 0;
          const media = p.hasVideo ? ' · ' + t('视频') : ((p.hasImage || p.thumb) ? ' · ' + t('图') : '');
          return '<div class="xwb-hitrow"><b class="xwb-hitrank r' + Math.min(i + 1, 4) + '">' + (i + 1) + '</b><div class="xwb-hitmain">' +
          '<div class="xwb-hittext" title="' + tweetTitleAttr(useTr ? p.translatedText : p.text, p.text) + '">' + esc(String(useTr ? p.translatedText : (p.text || '')).slice(0, 90)) + (useTr ? ' <i class="xwb-tag">' + t('已译') + '</i>' : '') + '</div>' +
          '<div class="xwb-hitmeta"><span class="xwb-hitbar"><i class="' + (i === 0 ? 'top' : '') + '" style="width:' + pct + '%"></i></span>' +
          '<b>' + C.count(p.views, lang()) + '</b>' +
          '<span>' + t('互动') + ' ' + ((p.engRate || 0) * 100).toFixed(1) + '%' +
          (C.num(p.bookmarks) ? ' · ' + t('藏') + ' ' + C.count(p.bookmarks, lang()) : '') + media +
          (p.velocity ? ' · ' + C.count(p.velocity, lang()) + '/h' : '') + '</span></div></div>' +
          '<span class="xwb-bmpostbtns"><button type="button" class="xwb-bminsightbtn" data-act="bm-insight" data-v="' + esc(b.handle + ':' + p.id) + '">' + (bmInsight[p.id] === 'loading' ? t('拆解中…') : t('拆解')) + '</button>' +
          '<button type="button" class="xwb-bmwrite" data-act="bm-borrow" data-v="' + esc(b.handle + ':' + p.id) + '">' + ic('sparkle') + ' ' + t('借势写') + '</button></span></div>' +
          ''; }).join('') + '</div>'
          : '<div class="xwb-empty">' + t('该账号暂无归档爆款，点「刷新归档」拉取') + '</div>') +
        '<div class="xwb-cta"><button type="button" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Write in ' + (b.name || b.handle) + "'s style", (b.name || b.handle) + ' のスタイルで書く')) + '">' + ic('sparkle') + ' ' + t('用 TA 风格写') + '</button></div>' + bmSyncBarHtml();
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
      const presets = BC2.PRESET_CREATORS.filter((c) => bmGroup === 'all' || c.track === bmGroup);
      drawerHtml = '<div class="xwb-bmdrawer"><div class="xwb-bmdrawer-h"><span>' + t('快速关注宝藏博主') + '</span>' +
        (bmGroup !== 'all' ? '<button type="button" data-act="bm-add-track" data-v="' + esc(bmGroup) + '">' + t('一键加入本赛道') + '</button>' : '') + '</div>' +
        '<div class="xwb-bmpresetgrid">' + presets.map((c) => {
          const added = bmSet.has(c.handle.toLowerCase());
          const known = benchmarks.find((b) => String(b.handle).toLowerCase() === c.handle.toLowerCase());
          const cand = benchState && benchState.candidates ? benchState.candidates.find((x) => String(x.handle).toLowerCase() === c.handle.toLowerCase()) : null;
          const avaSrc = (known && known.avatar) || (cand && cand.avatar) || c.avatar || '';
          const ava = avaSrc && C.safeHttpsUrl(avaSrc) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + esc(C.safeHttpsUrl(avaSrc)) + '" alt="">' : '<span>' + esc(String(c.name || c.handle).slice(0, 1).toUpperCase()) + '</span>';
          const peak = (known && known.stats && known.stats.d7 ? known.stats.d7.peakViews : 0) || (known && known.peakViews) || (cand && cand.peakViews) || c.peakViews || 0;
          const bio = lang() === 'en' ? (c.bioEn || c.bioZh || '') : (c.bioZh || c.bioEn || '');
          return '<button type="button" class="xwb-bmpreset' + (added ? ' added' : '') + '" data-act="bm-add-preset" data-v="' + esc(c.handle) + '"' + (added ? ' disabled' : '') + '>' +
            '<i>' + (added ? '✓' : '+') + '</i><span class="xwb-bmpresetava">' + ava + '</span><b>' + esc(c.name) + '</b><span class="xwb-bmpresethandle">@' + esc(c.handle) + '</span>' +
            (peak ? '<span class="xwb-bmpresetpeak">🔥 ' + C.count(peak, lang()) + '</span>' : '<span class="xwb-bmpresetpeak dim">' + esc(bio || trackLabel(c.track)) + '</span>') + '</button>';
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
      '<button type="button" class="' + (bmGroup === g.id ? 'on' : '') + '" data-act="bench-group" data-v="' + esc(g.id) + '">' + esc(g.label) + '</button>').join('') + '</div>' +
      '<div class="xwb-bmadd"><input type="text" id="xwbBenchInput" maxlength="60" placeholder="' + t('输入 @handle 或主页链接') + '">' +
      '<button type="button" data-act="bench-add">' + t('添加') + '</button>' +
      '<button type="button" class="xwb-bmdrawerbtn' + (drawerOpen ? ' on' : '') + '" data-act="bm-drawer" title="' + esc(drawerOpen ? L3('收起推荐博主', 'Hide recommended creators', 'おすすめを閉じる') : L3('展开推荐博主', 'Show recommended creators', 'おすすめを開く')) + '" aria-expanded="' + drawerOpen + '">' + t('推荐博主') + (drawerOpen ? ' ▴' : ' ▾') + '</button></div>' +
      drawerHtml +
      '<div class="xwb-bmutil"><span>' + (benchmarks.length ? t('已关注') + ' ' + benchmarks.length + ' ' + t('位分身') + ' · ' + t('自动保鲜') : t('添加或导入分身包即可使用')) + '</span>' +
      '<span class="xwb-bmutilacts"><button type="button" data-act="bm-preset">' + ic('sparkle') + ' ' + t('官方精选包') + '</button>' +
      '<button type="button" data-act="bm-import">' + ic('importPack') + ' ' + t('导入') + '</button>' +
      (benchmarks.length ? '<button type="button" data-act="bm-export">' + ic('share') + ' ' + t('分享分身包') + '</button>' : '') + '</span></div>' +
      presetPanelHtml +
      (bmImportOpen ? (() => { const pv = bmImportPreview;
        const selN = pv ? pv.creators.filter((c) => pv.sel.has(String(c.handle).toLowerCase())).length : 0;
        return '<div class="xwb-bmshare"><div class="xwb-bmdrawer-h"><span>' + t('导入分身分享包') + '</span>' +
        (pv ? '<span>' + t('已选') + ' ' + selN + ' ' + t('位') + '</span>' : '') + '</div>' +
        '<textarea id="xwbBmImportText" class="xwb-bmimporttext" rows="4" placeholder="' + t('粘贴分享码或整段分享文本') + '">' + esc(bmImportText) + '</textarea>' +
        (pv ? '<div class="xwb-range-line">' + t('识别到') + ' ' + pv.total + ' ' + t('位分身（新增') + ' ' + pv.fresh + ' ' + t('位）') + '</div>' +
          '<div class="xwb-bmsharechips">' + pv.creators.map((c) => { const on = pv.sel.has(String(c.handle).toLowerCase());
            return '<button type="button" class="xwb-bmsharechip xwb-bmimportchip' + (on ? ' on' : '') + '" data-act="bm-import-chip" data-v="' + esc(c.handle) + '" aria-pressed="' + on + '">' +
              (on ? '✓ ' : '') + esc(c.name || c.handle) + ' @' + esc(c.handle) +
              (c.existing ? ' · ' + t('已在库') : '') + (c.styleCard ? ' · ' + t('含风格卡') : '') + '</button>'; }).join('') + '</div>' : '') +
        '<div class="xwb-bmsharefoot"><span></span>' + (pv
          ? '<button type="button" class="xwb-bmsharecopy" data-act="bm-import-do"' + (selN ? '' : ' disabled') + '>' + t('确认导入并拉取') + '</button>'
          : '<button type="button" class="xwb-bmsharecopy" data-act="bm-import-confirm">' + t('预览导入') + '</button>') + '</div></div>'; })() : '') +
      (bmShareOpen && benchmarks.length ? (() => { const sel = bmShareSel || new Set(benchmarks.map((b) => String(b.handle).toLowerCase())); const n = benchmarks.filter((b) => sel.has(String(b.handle).toLowerCase())).length;
        return '<div class="xwb-bmshare"><div class="xwb-bmdrawer-h"><span>' + t('分享分身包') + '</span><span>' + t('已选') + ' ' + n + ' ' + t('位') + '</span></div>' +
        '<div class="xwb-bmsharechips">' + benchmarks.map((b) => { const on = sel.has(String(b.handle).toLowerCase());
          return '<button type="button" class="xwb-bmsharechip' + (on ? ' on' : '') + '" data-act="bm-share-chip" data-v="' + esc(b.handle) + '">' + (on ? '✓ ' : '') + esc(b.name || b.handle) + ' @' + esc(b.handle) + '</button>'; }).join('') + '</div>' +
        '<div class="xwb-bmsharefoot"><button type="button" class="xwb-bmsharecheck' + (bmShareCards ? ' on' : '') + '" data-act="bm-share-cards">' + (bmShareCards ? '✓ ' : '') + t('附带风格卡') + '</button>' +
        '<button type="button" class="xwb-bmsharecopy" data-act="bm-share-copy"' + (n ? '' : ' disabled') + '>' + t('复制分享包') + '</button></div></div>'; })() : '') +
      (voiceHandle ? '<div class="xwb-bmvoicebar">' + t('当前分身') + ' <b>@' + esc(voiceHandle) + '</b>' +
        '<button type="button" data-act="bm-voice-clear">' + t('切回自己') + '</button></div>' : '') +
      (list.length ? '<div class="xwb-bmlist">' + list.map((b) => {
        const initial = String((b.name || b.handle || '?')).slice(0, 1).toUpperCase();
        const ava = b.avatar && C.safeHttpsUrl(b.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" class="xwb-bmava" data-initial="' + esc(initial) + '" src="' + esc(C.safeHttpsUrl(b.avatar)) + '" alt="">' : '<span class="xwb-bmava fb">' + esc(initial) + '</span>';
        const peak = statOf(b).hasData ? statOf(b).d7.peakViews : (b.peakViews || 0);
        return '<div class="xwb-bmrow">' + ava +
          '<div class="xwb-bminfo" data-act="bench-open" data-v="' + esc(b.handle) + '" role="button" tabindex="0"><b>' + esc(b.name || b.handle) + ' <em>' + esc(b.track && b.track !== 'custom' ? trackLabel(b.track) : t('自定义')) + '</em></b>' +
          '<span>@' + esc(b.handle) + (peak ? ' · ' + t('7天峰值') + ' ' + C.count(peak, lang()) : ' · ' + t('待拉取')) + '</span></div>' +
          '<span class="xwb-bmsaved">' + (bmLoading[String(b.handle).toLowerCase()] ? t('拉取中…') : (b.posts ? t('已存') + ' ' + b.posts + ' ' + t('条') : (b.lastError ? t('拉取失败') + ' · ' + t('点刷新重试') : t('待拉取')))) + '</span>' +
          '<button type="button" class="xwb-bmwrite" data-act="bm-write" data-v="' + esc(b.handle) + '" title="' + esc(L3('用 ' + (b.name || b.handle) + ' 的风格写一条', 'Write in ' + (b.name || b.handle) + "'s style", (b.name || b.handle) + ' のスタイルで書く')) + '">+ ' + t('写') + '</button></div>';
      }).join('') + '</div>' : '<div class="xwb-empty">' + t('还没有对标账号，导入预设包或输入 @handle 添加') + '</div>') +
      ((benchState && benchState.candidates && benchState.candidates.length) ? '<div class="xwb-bmcands"><div class="xwb-bmdrawer-h"><span>' + t('刷推发现的候选博主') + '</span></div>' +
        benchState.candidates.slice(0, 8).map((c) => { const peak = c.peakViews || c.maxViews || 0;
          const candTitle = peak > 0 ? L3('同频高爆款博主 · 最高曝光 ' + C.count(peak, lang()), 'High-performing creator in your niche · peak ' + C.count(peak, lang()), '同ジャンルの高パフォーマンス · 最高 ' + C.count(peak, lang())) : L3('同频高爆款博主', 'High-performing creator in your niche', '同ジャンルの高パフォーマンス');
          return '<div class="xwb-bmrow" title="' + esc(candTitle) + '">' +
          (c.avatar && C.safeHttpsUrl(c.avatar) ? '<img loading="lazy" decoding="async" referrerpolicy="no-referrer" class="xwb-bmava" data-initial="' + esc(String(c.name || c.handle).slice(0, 1).toUpperCase()) + '" src="' + esc(C.safeHttpsUrl(c.avatar)) + '" alt="">' : '<span class="xwb-bmava fb">' + esc(String(c.name || c.handle).slice(0, 1).toUpperCase()) + '</span>') +
          '<div class="xwb-bminfo"><b>' + esc(c.name || c.handle) + '</b><span>@' + esc(c.handle) + ' · ' + t('峰值') + ' ' + C.count(peak, lang()) + (c.maxVelocity ? ' · ' + C.velocityText(c.maxVelocity) : '') + '</span></div>' +
          '<button type="button" class="xwb-bmwrite" data-act="bm-cand-add" data-v="' + esc(c.handle) + '">+ ' + t('对标') + '</button>' +
          '<button type="button" data-act="bm-cand-dismiss" data-v="' + esc(c.handle) + '" title="' + esc(L3('忽略推荐', 'Dismiss suggestion', 'おすすめを無視')) + '" aria-label="' + esc(L3('忽略推荐', 'Dismiss suggestion', 'おすすめを無視')) + '">' + t('忽略') + '</button></div>'; }).join('') + '</div>' : '') +
      syncHtml;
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
    layer.classList.toggle('wide', ['est','payout','share-day','expo-total','expo-verified','expo-share','live-today-wide','fol-point-wide'].includes(host.getAttribute('data-xwb-tip')));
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
    const sc = ev.target && ev.target.closest && ev.target.closest('.xwb-bars-scroll, .xwb-bmpresetgrid, .xwb-patrol-voices, .xwb-vi');
    if (!sc || sc.scrollWidth <= sc.clientWidth) return;
    if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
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
  function bindBody() {
    if (!root || root.__tipBound) return;
    root.addEventListener('mouseover', onTipOver);
    root.addEventListener('mouseout', onTipOut);
    root.addEventListener('focusin', onTipOver);
    root.addEventListener('focusout', onTipOut);
    root.addEventListener('scroll', (ev) => {
      // 原版 main.js shadow scroll：洞察条 at-end 渐隐标记 + 隐藏 tip
      const strip = ev.target && ev.target.classList && ev.target.classList.contains('xwb-vi') ? ev.target : null;
      if (strip) strip.classList.toggle('at-end', strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1);
      hideTip();
    }, true);
    root.addEventListener('wheel', onWheelX, { passive: false });
    root.addEventListener('pointerdown', dragInsights);
    // 原版 main.js keydown：Enter 在 tip 触发点上聚焦浮层内周期/帖子链接
    root.addEventListener('keydown', (ev) => {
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
    const handle = C.clean(inp.value).replace(/^@/, '').toLowerCase();
    if (!handle || !/^[a-z0-9_]{1,15}$/.test(handle)) { inp.value = ''; inp.placeholder = t('请输入有效的 @handle'); return; }
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (BC && benchState) BC.addBenchmark(benchState, { handle, name: handle, track: 'custom' });
    else if (!benchmarks.some((b) => b.handle.toLowerCase() === handle)) benchmarks.push({ handle, name: handle, group: '自定义', posts: 0, top: [], peakViews: 0 });
    persistBench();
    bmFetchOne(handle, false);
    inp.value = '';
    bmGroup = 'all';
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
  function bmApplyFetch(handle, res) {
    const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BC || !benchState) return false;
    if (res.profile) BC.mergeBenchmarkProfile(benchState, handle, res.profile, Date.now());
    if (res.ok) {
      BC.mergeBenchmarkTweets(benchState, handle, res.posts, Date.now());
      persistBench();
      return true;
    }
    const bm = BC.findBenchmark(benchState, handle);
    if (bm) bm.lastError = res.status === 429 ? 'rate_limited' : (res.error || ('http_' + res.status));
    if (res.status === 429) { bmRateLimitedUntil = C.rateGateUntil(Date.now(), bmRateLimitedUntil, 429, res.rateResetSec); try { chrome.storage.local.set({ [BM_GATE_KEY]: bmRateLimitedUntil }); } catch (e) {} }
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
      if (!quiet) showFlash(ok ? t('已归档 ') + res.posts.length + t(' 条推文') : t('拉取失败') + ': ' + (res.error || res.status));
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
    if (copied) showFlash(t('分身包已复制（') + r.count + t(' 位）'));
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
    if (!parsed.ok) { showFlash(t('分享包无效') + ': ' + parsed.error); bmImportPreview = null; render(); return; }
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
    const r = BC.importBenchmarkPack(benchState, Object.assign({}, parsed, { creators: chosen }), { updateExistingStyleCard: true });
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
    if (!bm) return;
    const pr = BX.buildStyleCardPrompt(bm, lang());
    showFlash(t('正在生成风格卡…'));
    aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      if (!ok || !text) { showFlash(t('风格卡生成失败')); return; }
      BC.saveBenchmarkStyleCard(benchState, handle, text, { now: Date.now(), isEdited: false });
      persistBench();
      showFlash(t('风格卡已生成'));
      render();
    });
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
    if (!bm) return;
    const top = (BC.getBenchmarkTopPosts(bm, { now: Date.now(), rangeDays: bmRange, sortBy: bmSort, limit: 8, lang: lang() }) || {}).top || [];
    if (!top.length) { showFlash(t('暂无归档爆款，先刷新归档')); return; }
    const pr = BC.buildFormulaPrompt(top, bmRange, lang(), { sortBy: bmSort });
    showFlash(t('正在解读爆款公式…'));
    aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      if (!ok || !text) { showFlash(t('公式解读失败')); return; }
      const r = BC.parseFormula(text);
      bm.formula = { text: r.formula, bullets: r.bullets, topics: r.topics, at: Date.now(), rangeDays: bmRange };
      persistBench(); render();
    });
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
      mediaCount: post.mediaCount, postedAt: post.createdAt, source: 'benchmark'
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
      body = '<div class="xwb-break-error" role="alert">' + esc(t('拆解失败')) + '</div>';
    } else {
      // 重新拆解失败时保留上一版四段、顶部加错误横幅（对齐原版 error+cards 并存），不清空结果
      const cards = secs.filter(([k]) => ins && ins !== 'loading' && ins[k]).map(([k, lb, icon], i) =>
        '<div class="xwb-break-card' + (k === 'reuse' ? ' reuse' : '') + '" style="animation-delay:' + (i * 70) + 'ms"><b><span class="xwb-break-sec-ic ic-' + k + '" aria-hidden="true">' + ic(icon) + '</span>' + esc(lb) + '</b><p>' + esc(ins[k]) + '</p></div>').join('');
      body = (bmBreak.error && cards ? '<div class="xwb-break-error" role="alert">' + esc(t('拆解失败')) + '</div>' : '') +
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
      '<button type="button" class="textbtn" data-break="retry"' + (loading ? ' disabled' : '') + '>' + esc(t('重新拆解')) + '</button></div>' +
      '</footer></section></div>';
    bmBreakPortal.querySelectorAll('[data-break]').forEach((el) => el.addEventListener('click', (ev) => {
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
    const failInsight = () => {
      if (prevInsight) bmInsight[id] = prevInsight; else delete bmInsight[id];
      if (bmBreak && bmBreak.id === id) {
        if (prevInsight) { bmBreak.state = 'done'; bmBreak.error = true; } else bmBreak.state = 'error';
        renderBreakdown();
      }
      showFlash(t('拆解失败')); render();
    };
    bmInsight[id] = 'loading'; bmBreak = { handle, id, state: 'loading' }; render(); renderBreakdown();
    const pr = BC.buildInsightPrompt(found.post, lang());
    if (!aiCast({ system: pr.system, user: pr.user }, (ok, text) => {
      if (!ok || !text) { failInsight(); return; }
      bmInsight[id] = BC.parseInsight(text);
      if (bmBreak && bmBreak.id === id) { bmBreak.state = 'done'; bmBreak.error = false; renderBreakdown(); }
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
      if (!ok || !text) { showFlash(t('公式解读失败')); return; }
      const parsed = BC.parseFormula(text);
      if (!parsed.bullets.length) { showFlash(t('公式解读失败')); return; }
      if (!myFormula || typeof myFormula !== 'object') myFormula = {};
      if (!myFormula.slices) myFormula.slices = {};
      myFormula.slices[key] = { bullets: parsed.bullets, topics: parsed.topics, at: Date.now(), topSig: BC.topSignature(r.items) };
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
        if (mode === 'quote') W.openWriting('', sourceEl, { source, task: 'write', style: 'question', quoteUrl: postUrl });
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
      setInterval(() => { if (!document.hidden) applyVisibility(); }, 1200);
      const wbTick=() => { loadDataSoon([EARN_KEY, EARN_META, DATA_KEY, PROFILE_KEY, 'xam_earnings_content_v1'], () => { if (tab !== 'hot') render(); bmAutoSync(); checkMetricAlerts(); }); }; if (G.XAM.everyVisible) G.XAM.everyVisible(wbTick, 60000); else setInterval(wbTick, 60000);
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
