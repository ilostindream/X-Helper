/* XGuru 0.1.29/0.1.30 新模块适配层：把原版 XP.view/copilot/qr/share/tz/estimate/proUi
 * 依赖映射到 x-helper 既有等价物（text-core/ai-sprite-core/qr-core/share-poster/
 * earnings-tz/earnings-core；membership 由调用方传入）。不接原版服务端、不上报。 */
(function (root) {
  'use strict';
  const X = (root.XAM ||= {});
  // 0.1.36 content/styles.js edgeLightStyles/switchStyles 照搬（彩虹描边+点阵波纹
  // 换蓝色潮汐描边、开关统一 switch 样式）；keyframes 名换 xam- 前缀。
  X.edgeLightStyles = X.edgeLightStyles || `
.ld-edge {
  position:absolute; inset:0; overflow:hidden; border-radius:inherit; pointer-events:none;
  container-type:size;
  --rim-ramp:linear-gradient(to bottom,#000 0%,rgb(0 0 0/.84) 12.5%,rgb(0 0 0/.5) 25%,
    rgb(0 0 0/.16) 37.5%,transparent 50%,rgb(0 0 0/.16) 62.5%,
    rgb(0 0 0/.5) 75%,rgb(0 0 0/.84) 87.5%,#000 100%);
}
.ld-edge::before,.ld-edge::after {
  content:""; position:absolute; inset:0; border-radius:inherit;
  mask-image:var(--rim-ramp); mask-size:100% 100%; mask-repeat:repeat-y;
  --rim-time-unit:2.5s;
  --rim-height:max(1px,round(up,20cqh,1px));
  animation:xam-edge-tide calc(var(--rim-height) / 60px * var(--rim-time-unit)) linear infinite;
  /* 第三十二轮 D：滚动期暂停潮汐边光（settings --xam-scroll-anim） */
  animation-play-state:var(--xam-scroll-anim,running);
}
.ld-edge::before {
  box-shadow:inset 0 0 clamp(30px,32cqmin,96px) clamp(6px,8cqmin,24px) rgb(26 122 221/.86);
}
.ld-edge::after {
  box-shadow:inset 0 0 clamp(12px,12cqmin,34px) 3px rgb(75 169 252/.77);
  animation-direction:reverse; animation-duration:calc(var(--rim-height) / 80px * var(--rim-time-unit));
}
@keyframes xam-edge-tide {
  from {mask-position:0 0}
  to {mask-position:0 100cqh}
}
@media(prefers-reduced-motion:reduce){
  .ld-edge::before,.ld-edge::after {animation-play-state:paused}
}
`;
  X.switchStyles = X.switchStyles || `
.switch { position: relative; display: inline-block; width: 42px; height: 24px; flex: none; cursor: pointer; }
.switch > input[type=checkbox] { position: absolute; inset: 0; z-index: 1; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: inherit; }
.switch .slider { position: absolute; inset: 0; border-radius: 12px; background: var(--xg-switch-off, #a4a8ad); transition: background .18s ease; }
.wrap.dark .switch, .xb.night .switch, .ar-bd.dk .switch { --xg-switch-off: #62666b; }
:host(.dark) .switch { --xg-switch-off: #62666b; }
.switch .slider::before {
  content: ""; position: absolute; left: 2px; top: 2px; width: 20px; height: 20px;
  border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.22);
  transition: transform .18s cubic-bezier(.4, 0, .2, 1);
}
.switch input:checked + .slider, [role="switch"][aria-checked="true"] .switch .slider { background: #008f5d; }
.switch input:checked + .slider::before, [role="switch"][aria-checked="true"] .switch .slider::before { transform: translateX(18px); }
.switch input:focus-visible + .slider { outline: 2px solid #1d9bf0; outline-offset: 2px; }
.switch input:disabled + .slider { opacity: .5; cursor: default; }
@media (prefers-reduced-motion: reduce) { .switch .slider, .switch .slider::before { transition: none; } }
`;
  const SITE_URL = 'https://xhelper.yoxp.com/';
  const capG = (s, n) => { const T = X.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇
  X.view = X.view || {
    esc: (s) => (X.Text && X.Text.esc ? X.Text.esc(s) : String(s ?? '').replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')),
    isImeKey: (ev) => !!(ev && (ev.isComposing || ev.keyCode === 229)),
  };
  X.copilot = X.copilot || {};
  if (!X.copilot.countXWeightedChars) X.copilot.countXWeightedChars = (t) => {
    const c = X.aiSpriteCore; return c && c.countXWeightedChars ? c.countXWeightedChars(t) : String(t || '').length;
  };
  // isInsideQuotedCard 由 content.js 注入（DOM 结构判定与原版 copilot 同口径）
  // round11c：qr-core/share-poster 已挪 document_idle（round10 性能），document_start
  // 消费方极速点击时模块可能未到。等待就绪再执行（上限 30s，document_idle 保证在
  // window.onload 前后注入），超时回退各消费方既有降级，不自创文案。原版两模块在
  // document_start 无此窗口，此为咱们 idle 延后的配套守卫。
  const waitIdleModule = (get, timeoutMs, isCancelled) => new Promise((resolve) => {
    const hit = () => { try { return get() || null; } catch (e) { return null; } };
    const first = hit();
    if (first) { resolve(first); return; }
    const deadline = Date.now() + (timeoutMs > 0 ? timeoutMs : 30000);
    const iv = setInterval(() => {
      const v = hit();
      if (v || Date.now() >= deadline || (typeof isCancelled === 'function' && isCancelled())) {
        clearInterval(iv); resolve(v);
      }
    }, 100);
  });
  X.qr = X.qr || {
    draw: (g, url, x, y, size, opts) => X.QrCore && X.QrCore.draw(g, url, x, y, size, opts),
    resolveIconUrl: (o) => X.QrCore && X.QrCore.resolveIconUrl ? X.QrCore.resolveIconUrl(o) : '',
    whenReady: (timeoutMs) => waitIdleModule(() => X.QrCore, timeoutMs),
  };
  // 0.1.31 core/tz.js current()/calendarDaysBetween + content/view.js getTimezone()：
  // 当前时区 = 设置 timezone 经 resolveTimezone 解析（auto 按语言），设置变更即时跟随。
  let tzSetting = 'auto';
  const resolveTzSetting = () => {
    const S = X.settings;
    if (S && typeof S.resolveTimezone === 'function') {
      const lang = (X.I18n && X.I18n.getLang && X.I18n.getLang()) || 'zh';
      return S.resolveTimezone(tzSetting, lang);
    }
    return 'Asia/Shanghai'; // round3 安全：settings 缺失时固定回退，不透传 crafted 时区串
  };
  // 原版单一 selectedZone：setCurrent 立即对全部消费方生效。咱们此前
  // tz.current 只读设置缓存，workbench 直接 Timezone.setCurrent 后、
  // storage onChanged 到达前，getTimezone/author-insights 仍是旧区，
  // 与 author-card/年报（读 selectedZone）切区瞬间串桶。现 current
  // 优先 selectedZone，设置变更同步回写 selectedZone 保持单源。
  const tzCurrent = () => {
    const T = X.Timezone;
    const sel = T && typeof T.currentSelection === 'function' ? T.currentSelection() : null;
    return sel || resolveTzSetting();
  };
  const applyTzSetting = (s) => {
    let z = s && typeof s.timezone === 'string' ? s.timezone : 'auto';
    if (z === 'Asia/Shanghai' && !(s && s.tzV >= 2)) z = 'auto'; // 同 workbench resolveZone 迁移口径
    tzSetting = z;
    try { if (X.Timezone && X.Timezone.setCurrent) X.Timezone.setCurrent(resolveTzSetting()); } catch (e) {}
  };
  try {
    chrome.storage.local.get(['xam_settings_v1'], (r) => applyTzSetting(r && r.xam_settings_v1));
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.xam_settings_v1) applyTzSetting(ch.xam_settings_v1.newValue);
    });
  } catch (e) { /* Node 单测/无 chrome 环境走 auto */ }
  X.tz = X.tz || {
    dayKey: (ms, tz) => X.Timezone && X.Timezone.dayKey(ms, tz),
    isValidTimezone: (tz) => !!(X.Timezone && X.Timezone.isValidTimezone(tz)),
    // 0.1.31 core/tz.js 新增面：当前选定时区/日历换算（author-card 消费）
    partsInTz: (ms, tz) => X.Timezone && X.Timezone.partsInTz(ms, tz),
    resolveTimezone: (setting, opts) => X.Timezone && X.Timezone.resolveTimezone(setting, opts),
    setCurrent: (zone) => { if (zone) tzSetting = zone; return X.Timezone && X.Timezone.setCurrent(zone); },
    current: tzCurrent,
    calendarDaysBetween: (a, b, tz) => X.Timezone && X.Timezone.calendarDaysBetween(a, b, tz),
    postingCell: (ms, tz) => X.Timezone && X.Timezone.postingCell(ms, tz),    fmtHM: (ms, tz) => X.Timezone && X.Timezone.fmtHM(ms, tz || (X.Timezone.current && X.Timezone.current())),
  };
  X.view.getTimezone = X.view.getTimezone || tzCurrent;
  X.estimate = X.estimate || {
    etaDays: (daily, target, currentOverride) => {
      const EC = X.EarningsCore;
      return EC && EC.etaDaysRolling ? EC.etaDaysRolling(daily, target, 'impV', currentOverride) : null;
    },
    // 原版 core/estimate.js rolling90(daily,'impV')，data.js computeRolling90ImpV 依赖
    rolling90: (daily, key) => {
      const EC = X.EarningsCore;
      return EC && EC.rolling90 ? EC.rolling90(daily, key || 'impV') : null;
    },
  };
  X.share = X.share || {
    WEBSITE_URL: SITE_URL,
    storeUrl: () => SITE_URL,
    loadBitmap: async (url, signal) => {
      // 0.1.30 第二轮 C：同 background 各 fetch 口径不带 Referer；图片封顶
      // 25MB 再解码，防异常大图把 content 上下文内存吃满（正常头像/场景图远小于此）。
      const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('http_' + res.status);
      const blob = await res.blob();
      if (blob.size > 25 * 1024 * 1024) throw new Error('image_too_large');
      if (typeof createImageBitmap === 'function') {
        const bmp = await createImageBitmap(blob);
        // 第十六轮 B：25MB 内可塞 20000x20000 纯色图，解码位图 ~1.6GB；
        // 海报只需头像/场景图，超 8192 边或 64MP 直接拒（调用方降级首字母）。
        if (bmp.width > 8192 || bmp.height > 8192 || bmp.width * bmp.height > 64 * 1024 * 1024) {
          if (bmp.close) bmp.close();
          throw new Error('image_too_large');
        }
        return bmp;
      }
      const obj = URL.createObjectURL(blob);
      try {
        return await new Promise((resolve, reject) => {
          const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = obj;
        });
      } finally { setTimeout(() => URL.revokeObjectURL(obj), 60000); }
    },
    // 原版 postToX 一键发布不移植（代发帖不在服务范围）：只填入发帖框，
    // 用户本人审核后手动发送；返回值形状与原版 modal 消费口径一致。
    // round11c：海报模块 idle 未到时排队等待，不再立刻报 no-composer 让年报
    // 填入静默失败；等待期间调用方取消（关弹窗）即放弃。
    whenPoster: (timeoutMs, isCancelled) => waitIdleModule(
      () => (X.SharePoster && X.SharePoster.openSharePoster ? X.SharePoster : null), timeoutMs, isCancelled),
    postToX: async (blob, text, opts) => {
      let SP = X.SharePoster;
      if (!SP || !SP.fillComposer) {
        SP = await X.share.whenPoster(15000, opts && opts.isCancelled); // 有 busy 态，15s 上限
      }
      if (!SP || !SP.fillComposer) return { ok: false, published: false, reason: 'no-composer' };
      if (opts && typeof opts.onStatus === 'function') opts.onStatus('filling');
      if (opts && typeof opts.isCancelled === 'function' && opts.isCancelled()) return { ok: false, published: false, reason: 'cancelled' };
      const r = await SP.fillComposer(blob, text);
      return { ok: !!(r && r.ok), published: false, partial: !!(r && r.ok && r.image === false),
        intent: !!(r && r.intent), copied: !!(r && r.copied), blocked: false,
        reason: (r && r.reason) || '' };
    },
  };
  X.proUi = X.proUi || {
    // 原版 pro/ui.js badge css 逐字照搬，仅类名 xguru-pro-corner→xam-pro-corner；
    // 此前 css 为空，作者卡 Pro 角标无金色样式（仅 author-card 一条 transform）。
    css: '.xam-pro-corner{display:inline-block;flex:none;align-self:center;vertical-align:baseline;' +
      'transform:translateY(-7px) rotate(-11deg);border-radius:4px;padding:0 3px;' +
      'background:linear-gradient(120deg,#fff1b8,#ffc655 80%);color:#572e05;' +
      'box-shadow:inset 0 0 0 1px #b575172b,0 1px 2px #0002;' +
      'font:italic 800 10px/13px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.2px}',
    badge: '<sup class="xam-pro-corner" aria-hidden="true">Pro</sup>',
    // 原版 pro/ui.js access 语义：valid 守卫→verify 复验→未开通 open 后
    // 等 dialog close 再复验一次；咱们 verify 为本地 license（不接服务端），
    // open 无 dialog 返回时直接 false（用户开通后重试），不假造权益。
    access: (membership, notify, L) => {
      const retry = () => { if (typeof notify === 'function') notify(typeof L === 'function' ? L('暂时无法确认会员状态，请稍后重试。', 'Could not verify your membership. Please try again.') : '暂时无法确认会员状态，请稍后重试。'); };
      const authorize = async (valid, resume = true) => {
        if (typeof valid === 'function' && !valid()) return false;
        try {
          const active = membership && typeof membership.verify === 'function' ? await membership.verify() : !!(membership && membership.active && membership.active());
          if (typeof valid === 'function' && !valid()) return false;
          if (active === true && membership.active()) return true;
          if (active !== false) { retry(); return false; }
          const dialog = membership && typeof membership.open === 'function' ? membership.open(valid) : null;
          if (!dialog) retry(); // 原版 pro/ui.js access：无 dialog 时 retry 提示
          if (!dialog || !resume || typeof dialog.addEventListener !== 'function') return false;
          await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
          if (!membership.active() || (typeof valid === 'function' && !valid())) return false;
          return authorize(valid, false);
        } catch (e) {
          if (typeof valid !== 'function' || valid()) retry();
          return false;
        }
      };
      return authorize;
    },
  };

  /* ---- 0.1.30 新模块依赖（post-tracking/notification-people/parent）----
   * view.L/fmtCount/fmtAgo/formatFeedViewCount/ICONS/TIP_POST_BADGE_HTML/
   * copilotIconUrl/renderPostAuthor 照搬原版 content/view.js 对应处；
   * copilot.parseStatusHref/replyVisible/isInsideQuotedCard 照搬 core/copilot.js；
   * radar.formatMediaDuration 照搬 core/radar.js；metricAlerts.placement 照搬
   * content/metric-alerts.js；showGalleryImage 照搬 content/gallery.js showImage。
   * 图谱/时间线/videoSourceFor 已于 0.1.30 变更段照搬真实现（文件末）。
   * styles 为 post-tracking panel/notice 追加的 CSS 容器，宿主接线注入面板。 */
  const langOf = () => { try { return (X.I18n && X.I18n.getLang && X.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } };
  // ja 回退链（第二轮深挖）：第三参 > i18n-ja 词典同键 > 英文，绝不裸露中文
  // （同 share-poster「ja 缺译回退英文不裸露中文」口径；旧两参调用此前 ja 直出中文）
  const L = (zh, en, ja) => {
    const lang = langOf();
    if (lang === 'en') return en;
    if (lang === 'ja') {
      if (ja != null) return ja;
      const d = X.I18n && X.I18n.t ? X.I18n.t(zh) : zh;
      return d !== zh ? d : en;
    }
    return zh;
  };
  const truncScale1 = (n, unit) => {
    const sign = n < 0 ? '-' : '';
    const tenths = Math.floor((Math.abs(n) + 1e-9) / (unit / 10));
    return (tenths > 0 ? sign : '') + (tenths / 10).toFixed(1);
  };
  Object.assign(X.view, {
    L,
    fmtCount: (n) => (X.Text && X.Text.count ? X.Text.count(n, langOf()) : String(n ?? '—')),
    fmtAgo: (ms, now) => {
      // 第二十轮 B：动态串查不到 ja 词典此前回退英文（5m ago），补第三参
      // 与 workbench-core ago 同口径（たった今/分前/時間前/日前）
      if (!ms) return L('从未', 'never', 'なし');
      const sec = Math.max(0, (now - ms) / 1000);
      if (sec < 90) return L('刚刚', 'just now', 'たった今');
      if (sec < 3600) return L(`${Math.round(sec / 60)} 分钟前`, `${Math.round(sec / 60)}m ago`, `${Math.round(sec / 60)}分前`);
      if (sec < 86400) return L(`${Math.round(sec / 3600)} 小时前`, `${Math.round(sec / 3600)}h ago`, `${Math.round(sec / 3600)}時間前`);
      return L(`${Math.round(sec / 86400)} 天前`, `${Math.round(sec / 86400)}d ago`, `${Math.round(sec / 86400)}日前`);
    },
    formatFeedViewCount: (views, lang) => {
      const n = Math.max(0, Math.floor(Number(views) || 0));
      if (!Number.isFinite(n)) return '0';
      const isEn = lang ? String(lang).toLowerCase().startsWith('en') : langOf() === 'en';
      if (isEn) {
        if (n < 1000) return String(n);
        if (n < 1e6) { const k = n / 1000; return `${k >= 100 ? Math.floor(k + 1e-9) : truncScale1(n, 1e3).replace(/\.0$/, '')}K`; }
        if (n < 1e9) { const m = n / 1e6; return `${m >= 100 ? Math.floor(m + 1e-9) : truncScale1(n, 1e6).replace(/\.0$/, '')}M`; }
        return `${truncScale1(n, 1e9).replace(/\.0$/, '')}B`;
      }
      if (n < 10000) return n.toLocaleString('en-US');
      if (n < 1e8) { const w = n / 1e4; return `${w >= 1000 ? Math.floor(w + 1e-9) : truncScale1(n, 1e4).replace(/\.0$/, '')}万`; }
      // 第二十轮 B：ja 亿位用億（同 text-core count），此前简体亿直出
      const yi = (lang ? String(lang).toLowerCase().startsWith('ja') : langOf() === 'ja') ? '億' : '亿';
      return `${truncScale1(n, 1e8).replace(/\.0$/, '')}${yi}`;
    },
    ICONS: {
      sync: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>',
      xLogo: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z"/></svg>',
      bell: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 9a6 6 0 1 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21h4"/></svg>',
      verified: '<svg viewBox="0 0 22 22" width="13" height="13" aria-hidden="true" style="flex:none"><path fill="#1d9bf0" d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"/><path fill="#fff" d="M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"/></svg>',
    },
    TIP_POST_BADGE_HTML: '<span class="tip-post-badge" aria-hidden="true"><svg width="8" height="8" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9 9 3M4.5 3H9v4.5"/></svg></span>',
    get MINI_SPIRIT_OUTLINE() { return (X.aiSpriteCore && X.aiSpriteCore.MINI_SPIRIT_OUTLINE) || 'M48 11c5.2 0 9.7 3 11.7 7.4 4.8-.6 9.7 1.7 12.2 6.1 2.4 4.3 1.9 9.5-.9 13.3 3.7 3.2 4.8 8.6 2.3 13.1-2.5 4.6-7.7 6.8-12.7 5.7-2.4 4.4-7.1 7.2-12.6 7.2-5.4 0-10.1-2.8-12.5-7.1-5 1.1-10.2-1.2-12.7-5.8-2.4-4.5-1.4-9.8 2.3-13-2.9-3.8-3.3-9-1-13.3 2.5-4.4 7.4-6.7 12.2-6.1C38.3 14 42.8 11 48 11Z'; },
    renderPeekSpirit: (kind, down, post) => (X.aiSpriteCore && X.aiSpriteCore.renderPeekSpirit ? X.aiSpriteCore.renderPeekSpirit(kind, down, post) : ''),
    // 0.1.36 view.js MASCOT_MINI_SVG/emptySpirit/renderRefreshButton 照搬
    get MASCOT_MINI_SVG() { return (X.aiSpriteCore && X.aiSpriteCore.MASCOT_MINI_SVG) || ''; },
    emptySpirit: (title, kind = 'search', compact = false) => {
      const core = X.aiSpriteCore;
      const art = !core ? '' : kind === 'search' ? core.draftSpirit() : core.loadingSpirit(kind, core.MASCOT_MINI_SVG);
      return `<span class="empty-spirit${compact ? ' compact' : ''}"><span class="desk-empty-art" aria-hidden="true">${art}</span><strong>${X.view.esc(title)}</strong></span>`;
    },
    renderRefreshButton: (action, tip, busy = false, { disabled = false, value, label, attr = 'data-act' } = {}) => {
      const esc = X.view.esc;
      const text = busy ? L('刷新中…', 'Refreshing…') : (label || L('刷新', 'Refresh'));
      const target = value == null ? '' : ` data-v="${esc(value)}"`;
      return `<button type="button" class="ins-refresh${busy ? ' spinning' : ''}" ${attr}="${esc(action)}"${target} title="${esc(tip || text)}"${busy ? ' aria-busy="true"' : ''}${busy || disabled ? ' disabled' : ''}>${X.view.ICONS.sync}<span>${esc(text)}</span></button>`;
    },
    copilotIconUrl: (t) => {
      // iconPath 显式置空 = 无图（模板图标资产已随精简删除、只剩
      // tpl-surprise 真文件），走 renderWritingStyleCard 无图分支，
      // 不再按 id 拼不存在的 icons/tpl-*.png 坏图；未给 iconPath 的
      // 调用方才按 id 兜底（原版 view.js copilotIconUrl 口径）。
      const path = (t && t.iconPath != null) ? t.iconPath : (t && t.id ? `icons/tpl-${t.id}.png` : '');
      if (!path) return '';
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') return chrome.runtime.getURL(path);
      } catch (e) { /* 非扩展环境 */ }
      return '';
    },
    renderPostAuthor: (t) => {
      const esc = X.view.esc;
      const handle = String(t.authorHandle || '').replace(/^@+/, '');
      const name = String(t.authorName || '').trim();
      const label = name || (handle ? '@' + handle : L('未知作者', 'Unknown author'));
      const initial = ((X.Text && X.Text.firstGrapheme) ? X.Text.firstGrapheme(name || handle || '?') : (Array.from(name || handle || '?')[0] || '?')).toUpperCase(); // 第十六轮 A：国旗/ZWJ 首字不劈
      const avatar = /^https:\/\//.test(String(t.authorAvatar || ''))
        ? `<img class="cp-ava" src="${esc(t.authorAvatar)}" alt="" data-initial="${esc(initial)}">`
        : `<span class="cp-ava fb" aria-hidden="true">${esc(initial)}</span>`;
      const account = handle && label !== '@' + handle ? `<span class="desk-handle">@${esc(handle)}</span>` : '';
      const title = account ? name + ' @' + handle : handle ? '@' + handle : label;
      return `<span class="cp-author-wrap" title="${esc(title)}">${avatar}<span class="cp-author">${esc(label)}</span>${account}</span>`;
    },
  });
  /* ---- 0.1.36 帖子深度解读依赖 ----
   * ICONS.sparkle/tabStudio 照搬原版 content/view.js ICONS；SCHOLAR_MASCOT_SVG
   * 转发 ai-sprite-core 同名吉祥物；renderVoicePicker(selectionOnly 分支)/
   * renderWritingStyleCard/renderWritingStyleDefault 照搬原版 view.js
   * 4836/4977/4994，自建分身肖像由原版 voiceAvatars.portrait 换本地
   * WorkbenchCore.voiceLookSvg（look 字段）；copilot.parseDraftResponse
   * 映射 ai-sprite-core.parseCopilotDrafts（drafts 取 body 数组）；
   * share.actionButtonStyles 照搬原版 content/share.js:3870；
   * writingVoiceChoiceStyles/writingStyleChoiceStyles 照搬原版
   * content/styles.js:154/187 并入 X.styles 供分享窗 shadow 注入。 */
  // 0.1.45 view.js cubicSmoothPath/ICONS.tabMe 原文（post-tracking 趋势线/radar 浏览量徽章消费）
  X.view.cubicSmoothPath = X.view.cubicSmoothPath || ((pts) => {
    let linePath = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const mx = ((p0.x + p1.x) / 2).toFixed(1);
      linePath += ` C ${mx},${p0.y.toFixed(1)} ${mx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    return linePath;
  });
  // 0.1.45 view.js:2507 ICONS.clock 原文（visibility 每日自动入口消费）
  X.view.ICONS.clock = X.view.ICONS.clock || '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></svg>';
  // 0.1.45 view.MASCOT_CLOUD_SVG 本地等价（visibility 扫描/hero 吉祥物消费）
  Object.defineProperty(X.view, 'MASCOT_CLOUD_SVG', {
    configurable: true,
    get: () => (X.aiSpriteCore && X.aiSpriteCore.MASCOT_CLOUD_SVG) || '',
  });
  X.view.ICONS.tabMe = X.view.ICONS.tabMe || '<svg class="tab-ic" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13.5h11"/><path d="M4.2 11V8.2M8 11V4.5M11.8 11V6.5"/></svg>';
  X.view.ICONS.sparkle = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2zM19 15l.9 3.1L23 19l-3.1.9L19 23l-.9-3.1L15 19l3.1-.9L19 15z"/></svg>';
  X.view.ICONS.tabStudio = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
  Object.defineProperty(X.view, 'SCHOLAR_MASCOT_SVG', {
    configurable: true,
    get: () => (X.aiSpriteCore && X.aiSpriteCore.SCHOLAR_MASCOT_SVG) || '',
  });
  const voicePortrait = (voice) => {
    const look = voice && (voice.look || 'cloud-blue');
    return (X.WorkbenchCore && X.WorkbenchCore.voiceLookSvg)
      ? X.WorkbenchCore.voiceLookSvg(look, 24) : '';
  };
  X.view.renderVoicePicker = (m, opts) => {
    const o = opts || {};
    const esc = X.view.esc;
    const acts = Object.assign({ select: 'copilot-voice' }, o.actions || {});
    const choices = (m && m.desk && Array.isArray(m.desk.choices)) ? m.desk.choices : [];
    const selectedId = o.cardId || 'self';
    const selfOn = selectedId === 'self';
    const selfVoice = choices[0];
    const selfAvaHtml = selfVoice && (selfVoice.shape || selfVoice.color || selfVoice.look)
      ? voicePortrait(selfVoice)
      : m && m.avatar
        ? `<img class="cp-v-ava" data-initial="${esc(String((m && m.handle) || 'M').slice(0, 1).toUpperCase())}" src="${esc(m.avatar)}" alt="">`
        : `<span class="cp-v-ava fb">${esc(String((m && m.handle) || 'M').slice(0, 1).toUpperCase())}</span>`;
    const selfChip = `<button type="button" class="cp-v-chip${selfOn ? ' on' : ''}" data-act="${esc(acts.select)}" data-v="" aria-pressed="${selfOn ? 'true' : 'false'}">
      <span class="cp-v-avawrap">${selfAvaHtml}</span>
      <span class="cp-v-name">${L('我的风格', 'My Voice')}</span>
    </button>`;
    const bmChips = choices.slice(1).map((b) => {
      const on = selectedId === b.id;
      const av = !b.voice ? voicePortrait(b) : b.avatar && /^https:\/\//i.test(b.avatar)
        ? `<img class="cp-v-ava" data-initial="${esc(Array.from(b.name || '?')[0].toUpperCase())}" src="${esc(b.avatar)}" alt="">`
        : `<span class="cp-v-ava fb">${esc(((X.Text && X.Text.firstGrapheme) ? X.Text.firstGrapheme(b.name || '?') : (Array.from(b.name || '?')[0] || '?')).toUpperCase())}</span>`;
      return `<button type="button" class="cp-v-chip${on ? ' on' : ''}" data-act="${esc(acts.select)}" data-v="${esc(b.voice || b.id)}" aria-pressed="${on}" title="${esc(b.voice ? '@' + b.voice : b.name)}">
        <span class="cp-v-avawrap">${av}</span>
        <span class="cp-v-name">${esc(b.name)}</span>
      </button>`;
    }).join('');
    const label = o.label || L('写作分身', 'Writing Voice');
    return `<div class="cp-voice-sec" data-voice-picker="${esc(String(o.scope || 'copilot'))}">
        <div class="cp-voice-head"><span class="cp-voice-lbl">${esc(label)}</span></div>
        <div class="cp-voice-strip" role="group" aria-label="${esc(label)}">${selfChip}${bmChips}</div>
      </div>`;
  };
  const WRITING_STYLE_STAR = '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 2 3 6.4 7 .9-5.1 5 1.3 7L12 18l-6.2 3.3 1.3-7-5.1-5 7-.9Z"/></svg>';
  X.view.renderWritingStyleCard = (template, { selected, defaultId, voice, action = 'copilot-tpl' } = {}) => {
    const esc = X.view.esc;
    const native = template.id === 'voice_native';
    const pinned = template.id === defaultId;
    const label = L(template.zh, template.en);
    const tip = L(template.descZh, template.descEn) || label;
    const iconUrl = native ? '' : X.view.copilotIconUrl(template);
    let icon = iconUrl ? `<img class="cp-tpl-ic" src="${esc(iconUrl)}" alt="" aria-hidden="true">` : '';
    if (native) {
      icon = /^https?:\/\//i.test(voice?.avatar || '')
        ? `<span class="cp-tpl-ic cp-tpl-native-ic"><img src="${esc(voice.avatar)}" alt="" aria-hidden="true"><span class="cp-tpl-native-spark" aria-hidden="true">✦</span></span>`
        : `<span class="cp-tpl-ic cp-tpl-native-ic fb" aria-hidden="true">${X.view.ICONS.sparkle}</span>`;
    }
    const badge = pinned ? `<span class="cp-tpl-star" aria-label="${L('默认', 'Default')}">${WRITING_STYLE_STAR}</span>` : '';
    const on = selected === template.id;
    return `<button type="button" class="cp-tpl${native ? ' native' : ''}${on ? ' on' : ''}" data-act="${esc(action)}" data-v="${esc(template.id)}" aria-pressed="${on}" title="${esc(tip)}">${badge}${icon}<span class="cp-tpl-lb">${esc(label)}</span></button>`;
  };
  X.view.renderWritingStyleDefault = ({ id, defaultId, label, scope = L('原稿和引用贴', 'posts and quotes'),
    action = 'copilot-tpl-default', disabled = false }) => {
    const esc = X.view.esc;
    const selected = id === defaultId;
    const title = selected
      ? L(`取消「${label}」的默认设置`, `Clear ${label} as default`)
      : L(`将「${label}」设为${scope}的默认风格`, `Set ${label} as default for ${scope}`);
    return `<button type="button" class="cp-tpl-default" data-act="${esc(action)}" data-v="${esc(id)}" data-clear="${selected ? 1 : 0}"
      title="${esc(title)}" aria-label="${esc(title)}"${disabled ? ' disabled' : ''}>${WRITING_STYLE_STAR}${selected ? L('取消默认', 'Clear default') : L('设为默认', 'Set as default')}</button>`;
  };
  if (!X.copilot.parseDraftResponse) X.copilot.parseDraftResponse = (rawText, opts) => {
    const c = X.aiSpriteCore;
    if (!c || !c.parseCopilotDrafts) return { drafts: [] };
    const parsed = c.parseCopilotDrafts(rawText, 3, opts && typeof opts === 'object'
      ? { originalText: opts.sourceTweet?.text || '', idea: opts.idea || '' } : undefined);
    return { drafts: (parsed.drafts || []).map((d) => (typeof d === 'string' ? d : d.body || '')).filter(Boolean) };
  };
  X.share.actionButtonStyles = `
button.b { height: 40px; padding: 0 16px; border-radius: 20px; font: 700 14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; flex: none;
  border: 1px solid #cfd9de; background: #fff; color: #0f1419; transition: background .15s, transform .1s, opacity .22s ease; }
.dk button.b { background: transparent; color: #e7e9ea; border-color: #536471; }
button.b:hover { background: #f2f4f5; } .dk button.b:hover { background: rgba(255,255,255,.08); }
button.b:active { transform: scale(.97); }
button.b.pri { background: #1d9bf0; border-color: #1d9bf0; color: #fff; padding: 0 20px; box-shadow: 0 6px 16px rgba(29,155,240,.35); }
button.b.pri:hover { background: #1a8cd8; }
button.b:disabled { opacity: .55; cursor: default; }
`;
  X.writingVoiceChoiceStyles = `
.cp-voice-strip {
  display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 2px 1px 10px;
  overscroll-behavior-x: contain;
}
.cp-v-chip {
  flex: none; display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 9px 0 4px;
  border-radius: 999px; border: 1px solid var(--line); background: var(--bg); color: var(--fg);
  font-size: 11.5px; font-weight: 600; white-space: nowrap; transition: border-color .15s, background .15s, color .15s;
}
.cp-v-chip:hover { background: var(--soft); border-color: rgba(29,155,240,.45); }
.cp-v-chip.on {
  border-color: var(--blue); background: rgba(29,155,240,.11); color: var(--blue); font-weight: 700;
}
.wrap.dark .cp-v-chip { background: var(--soft); border-color: var(--line); }
.wrap.dark .cp-v-chip.on { background: rgba(29,155,240,.2); color: #5bc0ff; border-color: var(--blue); }
.cp-v-chip.add {
  padding: 0 10px; border-style: dashed; color: var(--mute); background: transparent;
}
.cp-v-chip.add:hover { color: var(--blue); border-color: var(--blue); }
.cp-v-avawrap { position: relative; width: 22px; height: 22px; flex: none; display: inline-flex; }
.cp-v-ava { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; display: block; }
.cp-v-ava.fb {
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(29,155,240,.15); color: var(--blue); font-size: 10.5px; font-weight: 800;
}
.cp-v-dot {
  position: absolute; right: -1px; bottom: -1px; width: 7px; height: 7px; border-radius: 50%;
  background: var(--ok); box-shadow: 0 0 0 1.5px var(--bg);
}
.cp-v-name { max-width: 72px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.cp-voice-sec { margin: 9px 0 4px; }
.cp-voice-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 5px; }
.cp-voice-lbl { font-size: 11px; font-weight: 700; color: var(--mute); }
`;
  X.writingStyleChoiceStyles = `
.cp-tpl-native-ic {
  position: relative; display: inline-flex; align-items: center; justify-content: center;
  border-radius: 50%;
}
.cp-tpl-native-ic img {
  width: 32px; height: 32px; border-radius: 50%; object-fit: cover; display: block;
  box-shadow: 0 0 0 1.5px rgba(29,155,240,.35);
}
.cp-tpl-native-spark {
  position: absolute; right: -1px; bottom: -1px; width: 14px; height: 14px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--blue); color: #fff; font-size: 8.5px; line-height: 1;
  box-shadow: 0 0 0 1.5px var(--bg);
}
.cp-tpl-native-ic.fb {
  background: rgba(29,155,240,.12); color: var(--blue);
  box-shadow: inset 0 0 0 1px rgba(29,155,240,.24);
}
.wrap.dark .cp-tpl-native-ic.fb {
  background: rgba(29,155,240,.18); color: #5bc0ff;
  box-shadow: inset 0 0 0 1px rgba(91,192,255,.32);
}
.cp-tpl-native-ic.fb svg { width: 18px; height: 18px; }
.cp-tpl-row { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; margin: 10px 0 8px; }
.cp-tpl-row:has(> :nth-child(5)) { gap: 4px; }
.cp-tpl-row:lang(en):has(> :nth-child(5)) { grid-auto-columns: auto; }
.cp-tpl {
  position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
  min-width: 0; border: 1px solid var(--line); background: var(--bg); color: var(--fg);
  border-radius: 13px; padding: 7px 3px 6px; font-size: 11px; font-weight: 600; line-height: 1.25;
  text-align: center; cursor: pointer;
  transition: border-color .15s, background .15s, color .15s, transform .12s;
}
.cp-tpl:hover { background: var(--soft); border-color: rgba(29,155,240,.45); }
.cp-tpl:active { transform: scale(.97); }
.cp-tpl.on { border-color: var(--blue); background: rgba(29,155,240,.1); color: var(--blue); font-weight: 700; }
.wrap.dark .cp-tpl { background: var(--soft); border-color: var(--line); }
.wrap.dark .cp-tpl:hover { background: rgba(255,255,255,.08); }
.wrap.dark .cp-tpl.on { border-color: var(--blue); background: rgba(29,155,240,.18); color: #5bc0ff; }
.cp-tpl-ic { width: 36px; height: 36px; object-fit: contain; display: block; pointer-events: none; transition: transform .15s ease; }
.cp-tpl:hover .cp-tpl-ic { transform: translateY(-1px) scale(1.05); }
.cp-tpl.on .cp-tpl-ic { transform: translateY(-1px) scale(1.08); }
.cp-tpl-lb { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cp-tpl-row:has(> :nth-child(5)) .cp-tpl { padding-inline: 1px; }
.cp-tpl-row:lang(en):has(> :nth-child(5)) .cp-tpl-lb { font-size: 10px; letter-spacing: -.25px; white-space: normal; }
.cp-tpl-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin: 3px 0 4px; }
.cp-tpl-head + .cp-tpl-row, .cp-tpl-head + .cp-tpl-voice-row { margin-top: 0; }
.cp-tpl-default {
  display: inline-flex; align-items: center; gap: 4px; min-height: 24px; border-radius: 12px;
  padding: 0 6px; margin-right: -5px; font-size: 11px; font-weight: 600;
  color: var(--blue); background: transparent;
}
.cp-tpl-default:hover { background: rgba(29,155,240,.1); }
.cp-tpl-default:disabled { opacity: .6; cursor: wait; }
.cp-tpl-default:focus-visible, .cp-tpl:focus-visible { outline: 2px solid var(--blue); outline-offset: -2px; }
.cp-tpl-default[data-clear="1"] { color: var(--mute); }
.cp-tpl-star { position: absolute; top: 4px; left: 4px; line-height: 0; z-index: 1; }
.cp-tpl-star svg, .cp-tpl-default[data-clear="1"] svg { color: var(--gold); fill: currentColor; }
.cp-tpl-error { margin-bottom: 6px; font-size: 12px; color: var(--bad); }
`;
  if (!X.copilot.parseStatusHref) X.copilot.parseStatusHref = (href) => {
    const m = String(href || '').trim().match(/^(?:https?:\/\/(?:x|twitter)\.com)?\/(i\/web|[A-Za-z0-9_]{1,30})\/status\/(\d+)(?=[/?#]|$)/i);
    if (!m) return null;
    return { authorHandle: m[1] === 'i/web' ? '' : m[1], id: m[2], url: `https://x.com/${m[1]}/status/${m[2]}` };
  };
  if (!X.copilot.replyVisible) X.copilot.replyVisible = (el) => {
    if (!el || el.isConnected === false || el.hidden || el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (el.getClientRects && !el.getClientRects().length) return false;
    return !el.checkVisibility || el.checkVisibility({ visibilityProperty: true });
  };
  if (!X.copilot.isInsideQuotedCard) X.copilot.isInsideQuotedCard = (el, stopAt) => {
    let cur = el && el.parentElement;
    while (cur && cur !== stopAt) {
      const tag = String(cur.tagName || '').toUpperCase();
      if (tag === 'BODY' || tag === 'HTML' || tag === 'MAIN' || tag === 'SECTION') break;
      const role = cur.getAttribute && cur.getAttribute('role');
      if (role === 'link' && tag !== 'A') return true;
      if (tag === 'ARTICLE' && cur !== stopAt) {
        const stopTag = String((stopAt && stopAt.tagName) || '').toUpperCase();
        const stopRole = stopAt && stopAt.getAttribute && stopAt.getAttribute('role');
        if (stopTag === 'ARTICLE' || (cur.parentElement && cur.parentElement.closest && cur.parentElement.closest('article'))) return true;
        if (stopRole !== 'article') return true;
      }
      cur = cur.parentElement;
    }
    return false;
  };
  // restrictedPost 真实现见文件末 0.1.30 变更段。
  // 图谱/时间线/videoSourceFor 真实现见文件末 0.1.30 变更段（照搬原版）。
  X.radar = X.radar || {};
  if (!X.radar.formatMediaDuration) X.radar.formatMediaDuration = (ms) => {
    const val = Number(ms);
    if (!Number.isFinite(val) || val <= 0) return '';
    const totalSec = Math.max(1, Math.round(val / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };
  X.metricAlerts = X.metricAlerts || {};
  if (!X.metricAlerts.placement) X.metricAlerts.placement = (panel, y, width, height, viewport) => {
    const gap = 12;
    const leftRoom = panel.left >= width + gap + 8;
    const rightRoom = viewport.innerWidth - panel.right >= width + gap + 8;
    let top = y - height / 2;
    let left = panel.left - width - gap;
    let side = 'left';
    if (!leftRoom) {
      side = rightRoom ? 'right' : 'inside';
      left = rightRoom ? panel.right + gap : (panel.left + panel.right - width) / 2;
      if (!rightRoom) top = y >= height + 96 ? y - height - 38 : y + 88;
    }
    const clamp = (v, min, max) => Math.max(min, Math.min(Math.round(v), max));
    top = clamp(top, 55, viewport.innerHeight - height - 8);
    return { left: clamp(left, 8, viewport.innerWidth - width - 8), top, side,
      tip: clamp(y - top, 14, height - 14) };
  };
  if (typeof X.styles !== 'string') X.styles = '';
  // 0.1.30 第四轮 A 区渲染实证修复：原版 styles.js 基础规则（button/a reset
  // :118-121、.desk-handle:2126、.cp-author-wrap/.cp-ava/.cp-author:2488-2497、
  // .peek-spirit:2828-2830）此前未随 renderPostAuthor/renderPeekSpirit 一起
  // 移植，pt 面板作者行与通知 peek 精灵无样式。逐字照搬数值；button/a reset
  // 因本地 root 为 light DOM（X.styles 全局生效）收窄到 pt 作用域，防污染 X 页面。
  // .xwb-body.pt-open 对齐原版 .body-wrap（styles.js:236 flex column 无 padding；
  // padding 在 .content:237），消除 pt-list 被 xwb-body padding 二次挤压。
  if (!X.styles.includes('.peek-spirit{display:block')) X.styles += `
    :where(.xwb-root .pt-nav,.xwb-root .pt-list,.pt-alert) button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
    :where(.xwb-root .pt-list) a{color:var(--blue);text-decoration:none}
    .xwb-root .xwb-body.pt-open{position:relative;display:flex;flex-direction:column;min-height:0;flex:1;padding:0;overflow:visible;background:transparent}
    .desk-handle{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute);font-size:11px}
    .cp-author-wrap{display:inline-flex;align-items:center;gap:4px;max-width:132px;min-width:0}
    .cp-ava{width:16px;height:16px;border-radius:50%;object-fit:cover;flex:none;box-shadow:0 0 0 1px var(--line)}
    .cp-ava.fb{display:inline-flex;align-items:center;justify-content:center;background:rgba(29,155,240,.14);color:var(--blue);font-size:9px;font-weight:800}
    .cp-author{color:var(--fg);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .wrap{--bg:#ffffff;--fg:#0f1419;--mute:#536471;--line:#eff3f4;--soft:#f7f9f9;--blue:#1d9bf0;--gold:#f5b301;--ok:#00ba7c;--bad:#f4212e;position:relative;font:13px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",Roboto,"Helvetica Neue",sans-serif;color:var(--fg)}
    .wrap.dark{--bg:#16181c;--fg:#e7e9ea;--mute:#8b98a5;--line:#2f3336;--soft:#202327}
    .peek-spirit{display:block;position:absolute;width:78px;height:auto;overflow:hidden;pointer-events:none}
    .ins-refresh{flex:none;gap:4px;height:22px;padding:0 5px;border:0;border-radius:7px;font:inherit;font-size:11px;font-weight:400;white-space:nowrap;cursor:pointer;background:transparent;color:var(--mute,#536471);display:inline-flex;align-items:center;justify-content:center;transition:background .15s ease,color .15s ease,transform .12s ease}
    .ins-refresh svg{width:13px;height:13px;display:block}
    .ins-refresh:hover:not(:disabled){background:rgba(29,155,240,.12);color:var(--blue,#1d9bf0)}
    .ins-refresh:active:not(:disabled){transform:scale(.92)}
    .ins-refresh:disabled{opacity:.65;cursor:default}
    .ins-refresh.spinning svg{color:var(--blue,#1d9bf0)}
    @media (prefers-reduced-motion:no-preference){.ins-refresh.spinning svg{animation:xam-refresh-spin .9s linear infinite}@keyframes xam-refresh-spin{to{transform:rotate(360deg)}}}
    .desk-empty-art{display:grid;place-items:center;width:72px;height:62px}
    .desk-empty-art .work-spirit{--size:60px}
    .desk-empty-art .ws-frame{animation:none}
    .desk-empty-art .work-spirit::after{display:none}
    .empty-spirit{display:grid;justify-items:center;align-items:center;gap:8px;margin:8px auto 12px;text-align:center;color:var(--fg);font-size:14px;line-height:1.45}
    .empty-spirit strong{font-weight:650;text-wrap:balance;overflow-wrap:anywhere}
    .empty-spirit.compact{display:flex;gap:6px;margin:0;text-align:start;font-size:inherit;color:inherit}
    .empty-spirit.compact .desk-empty-art{flex:none;width:36px;height:36px}
    .empty-spirit.compact .work-spirit{--size:36px}
  `;
  // showGalleryImage：照搬原版 content/gallery.js showImage（notification-parent
  // shadow 内 .cp-lightbox 样式由该模块自带）。
  if (!X.showGalleryImage) X.showGalleryImage = (item) => {
    const gallery = item.closest('.cp-gallery');
    const tiles = [...item.closest('.cp-rail').querySelectorAll('.cp-gallery-item')];
    let index = tiles.indexOf(item);
    const dialog = document.createElement('dialog');
    dialog.className = 'cp-lightbox';
    dialog.setAttribute('aria-label', L('原图预览', 'Image preview'));
    dialog.innerHTML = `
      <div class="cp-light-toolbar">
        <a target="_blank" rel="noopener">${L('查看原帖 ↗', 'View post ↗')}</a>
        <a hidden data-download>${L('下载', 'Download')}</a>
        <button type="button" data-close autofocus aria-label="${L('关闭', 'Close')}">✕</button>
      </div>
      <div class="cp-light-stage"><img alt=""><span></span></div>
      <div class="cp-light-nav">
        <button type="button" data-step="-1" aria-label="${L('上一项', 'Previous')}">‹</button>
        <output></output>
        <button type="button" data-step="1" aria-label="${L('下一项', 'Next')}">›</button>
      </div>`;
    const stage = dialog.querySelector('.cp-light-stage');
    const image = stage.querySelector('img');
    const note = stage.querySelector('span');
    const link = dialog.querySelector('a');
    const download = dialog.querySelector('[data-download]');
    function select(next) {
      if (!tiles[next]) return;
      index = next;
      const tile = tiles[index];
      const thumb = tile.querySelector('img');
      stage.classList.remove('detail');
      stage.scrollTop = stage.scrollLeft = 0;
      image.hidden = !thumb;
      image.alt = thumb?.alt || '';
      if (thumb) image.src = thumb.src;
      const post = tile.dataset.post || gallery.dataset.post;
      link.hidden = !post;
      if (post) link.href = post;
      download.hidden = !tile.dataset.name;
      if (!download.hidden) {
        download.href = thumb.src;
        download.download = tile.dataset.name;
      }
      note.textContent = tile.querySelector('.cp-media-badge')?.textContent || '';
      link.textContent = tile.classList.contains('is-video') ? L('打开原帖播放 ↗', 'Watch on X ↗') : L('查看原帖 ↗', 'View post ↗');
      dialog.querySelector('output').textContent = (index + 1) + ' / ' + tiles.length;
      dialog.querySelector('[data-step="-1"]').disabled = index === 0;
      dialog.querySelector('[data-step="1"]').disabled = index === tiles.length - 1;
    }
    image.onerror = () => {
      image.hidden = true;
      note.textContent = L('图片未能加载', 'Image unavailable');
    };
    dialog.addEventListener('click', ev => {
      ev.stopPropagation();
      const el = ev.target;
      if (el === dialog || el === stage || el.closest('[data-close]')) dialog.close();
      else if (el === image) stage.classList.toggle('detail');
      else if (el.dataset.step) select(index + Number(el.dataset.step));
    });
    dialog.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (X.view.isImeKey(ev)) return;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault();
        select(index + (ev.key === 'ArrowRight' ? 1 : -1));
      }
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    gallery.append(dialog);
    select(index);
    dialog.showModal();
  };

  /* ---- 0.1.30 变更段真实现（照搬原版 core/radar.js:35-567 时间线解析链 +
   * core/copilot.js:103-308 模板目录/templateChoices、1103-1112
   * ensureCopilotState、1579-1594 lookupCachedTweetById、2652-3069 推文图谱/
   * videoSources/restrictedPost；命名空间 XP→XAM，其余逐字）---- */
  function promotedTweetIdFrom(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const itemContent = (obj.content && obj.content.itemContent) || obj.itemContent || obj;
    const isPromoted = /^promoted-/i.test(String(obj.entryId || '')) ||
      !!(itemContent && (itemContent.promotedMetadata || itemContent.promoted_metadata)) ||
      !!obj.promotedMetadata ||
      !!obj.promoted_metadata;
    if (!isPromoted) return null;
    const res = (itemContent && (
      (itemContent.tweet_results && itemContent.tweet_results.result) ||
      (itemContent.tweetResult && itemContent.tweetResult.result) ||
      (itemContent.tweetResults && itemContent.tweetResults.result)
    )) || null;
    const tw = res && (res.tweet || res);
    const id = tw && (tw.rest_id || (tw.legacy && tw.legacy.id_str));
    return id ? String(id) : '';
  }

  function unwrapUser(tweet) {
    const uRes = tweet && (
      (tweet.core && tweet.core.user_results && tweet.core.user_results.result) ||
      (tweet.core && tweet.core.userResults && tweet.core.userResults.result) ||
      (tweet.core && tweet.core.userResult && tweet.core.userResult.result) ||
      (tweet.author && tweet.author.result)
    );
    if (!uRes || typeof uRes !== 'object') return {};
    const legacy = uRes.legacy || {};
    const core = uRes.core || {};
    const avatar = (uRes.avatar && (uRes.avatar.image_url || uRes.avatar.imageUrl)) ||
      legacy.profile_image_url_https || legacy.profile_image_url || '';
    const handle = String(legacy.screen_name || legacy.screenName || core.screen_name || core.screenName || '').trim();
    const verified = !!(
      uRes.is_blue_verified ||
      uRes.isBlueVerified ||
      uRes.verification?.is_blue_verified ||
      uRes.verification?.isBlueVerified ||
      legacy.verified
    );
    const followers = Number(
      legacy.followers_count ??
      legacy.followersCount ??
      uRes.relationship_counts?.followers ??
      uRes.relationshipCounts?.followers
    ) || 0;
    return {
      userId: String(uRes.rest_id || uRes.id || ''),
      handle,
      name: String(legacy.name || core.name || '').trim(),
      avatar: typeof avatar === 'string' && avatar.startsWith('http') ? avatar : '',
      verified,
      followers,
    };
  }

  function parseTweetCreatedAt(legacy, id) {
    if (legacy) {
      const msRaw = Number(legacy.created_at_ms ?? legacy.createdAtMs);
      if (Number.isFinite(msRaw) && msRaw > 0) return msRaw;
    }
    if (legacy && legacy.created_at) {
      const ms = Date.parse(legacy.created_at);
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    if (/^\d{15,20}$/.test(String(id || ''))) {
      try {
        return Number((BigInt(id) >> 22n) + 1288834974657n);
      } catch (e) { /* ignore */ }
    }
    return 0;
  }

  function readCardBindingMap(card) {
    const legacy = (card && card.legacy) || card;
    const bv = legacy && (legacy.binding_values || legacy.bindingValues);
    if (!bv) return {};
    if (Array.isArray(bv)) {
      const map = {};
      for (let i = 0; i < bv.length; i++) {
        const entry = bv[i];
        if (entry && entry.key && entry.value) map[entry.key] = entry.value;
      }
      return map;
    }
    return typeof bv === 'object' ? bv : {};
  }

  function extractCardMediaItems(tweet) {
    const card = tweet && tweet.card;
    if (!card || typeof card !== 'object') return [];
    const legacy = card.legacy || card;
    const cardName = String(legacy.name || card.name || '').toLowerCase();
    const map = readCardBindingMap(card);
    const out = [];

    const ucRaw = map.unified_card && (map.unified_card.string_value || map.unified_card.stringValue);
    if (typeof ucRaw === 'string' && ucRaw.trim().startsWith('{')) {
      try {
        const uc = JSON.parse(ucRaw);
        const entities = uc && uc.media_entities && typeof uc.media_entities === 'object' ? Object.values(uc.media_entities) : [];
        for (let i = 0; i < entities.length; i++) {
          const m = entities[i];
          if (!m || typeof m !== 'object') continue;
          const rawUrl = String(m.media_url_https || m.mediaUrlHttps || m.media_url || m.mediaUrl || '').trim();
          const url = /^https:\/\//i.test(rawUrl) ? rawUrl : '';
          const type = m.type === 'video' ? 'video' : (m.type === 'animated_gif' ? 'gif' : 'image');
          const durRaw = (m.video_info && m.video_info.duration_millis) || (m.videoInfo && m.videoInfo.durationMillis);
          const durationMs = Number.isFinite(Number(durRaw)) && Number(durRaw) > 0 ? Math.round(Number(durRaw)) : 0;
          const orig = m.original_info || m.originalInfo || {};
          if (!url && type === 'image') continue;
          out.push({
            type,
            url,
            alt: capG(String(m.ext_alt_text || m.extAltText || '').replace(/\s+/g, ' ').trim(), 160),
            durationMs,
            w: Number(orig.width || orig.w) || 0,
            h: Number(orig.height || orig.h) || 0,
          });
        }
        if (out.length) return out;
      } catch (e) { /* ignore invalid unified_card JSON */ }
    }

    const imgKeys = [
      'player_image_original', 'player_image_x_large', 'player_image_large', 'player_image',
      'thumbnail_image_original', 'thumbnail_image_x_large', 'thumbnail_image_large', 'thumbnail_image',
      'photo_image_full_size_original', 'photo_image_full_size_large',
      'summary_photo_image_original', 'summary_photo_image_large', 'summary_photo_image',
    ];
    let imgUrl = '';
    let w = 0;
    let h = 0;
    for (const k of imgKeys) {
      const box = map[k];
      const iv = box && (box.image_value || box.imageValue);
      const u = iv && String(iv.url || '').trim();
      if (u && /^https:\/\//i.test(u)) {
        imgUrl = u;
        w = Number(iv.width) || 0;
        h = Number(iv.height) || 0;
        break;
      }
    }
    const isVideoCard = /(?:player|video|amplify|broadcast|periscope)/.test(cardName) ||
      Boolean(map.player_url || map.player_stream_url || map.content_duration_seconds);
    const durSecRaw = map.content_duration_seconds && (map.content_duration_seconds.string_value || map.content_duration_seconds.stringValue || map.content_duration_seconds);
    const durSec = Number(durSecRaw);
    const durationMs = Number.isFinite(durSec) && durSec > 0 ? Math.round(durSec * 1000) : 0;
    if (imgUrl || isVideoCard) {
      out.push({
        type: isVideoCard ? 'video' : 'image',
        url: imgUrl,
        alt: '',
        durationMs,
        w,
        h,
      });
    }
    return out;
  }

  function rawMediaList(legacy, tweet) {
    return (legacy && legacy.extended_entities && legacy.extended_entities.media) ||
      (legacy && legacy.extendedEntities && legacy.extendedEntities.media) ||
      (legacy && legacy.entities && legacy.entities.media) ||
      (tweet && tweet.extended_entities && tweet.extended_entities.media) ||
      (tweet && tweet.extendedEntities && tweet.extendedEntities.media) ||
      (tweet && tweet.entities && tweet.entities.media) ||
      (tweet && tweet.media_entities2) ||
      (tweet && tweet.mediaEntities2) ||
      (tweet && tweet.media_entities) ||
      (tweet && tweet.mediaEntities) ||
      [];
  }

  function articleResult(tweet) {
    const a = tweet?.article;
    return a?.article_results?.result || a?.articleResults?.result ||
      (a?.title && (a.rest_id || a.restId) ? a : null);
  }

  function articleMetadata(article) {
    const title = String(article?.title || '').trim();
    const preview = String(article?.preview_text || article?.previewText || '').replace(/\s+/g, ' ').trim();
    return {
      ...(title ? { articleTitle: title } : {}),
      ...(preview && preview !== title ? { articlePreview: capG(preview, 650) } : {}),
    };
  }

  function articleCoverItem(article) {
    const cover = article?.cover_media || article?.coverMedia;
    const info = cover?.media_info || cover?.mediaInfo;
    const url = String(info?.original_img_url || info?.originalImgUrl || '').trim();
    if (!/^https:\/\/pbs\.twimg\.com\//i.test(url)) return null;
    return { type:'image', url, alt:'', durationMs:0,
      w:Number(info.original_img_width || info.originalImgWidth) || 0,
      h:Number(info.original_img_height || info.originalImgHeight) || 0 };
  }

  function detectMedia(legacy, tweet) {
    const list = rawMediaList(legacy, tweet);
    if (Array.isArray(list) && list.length) {
      if (list.some((m) => m && (m.type === 'video' || m.type === 'animated_gif' || /video|gif/i.test(String(m.__typename || '')) || m.video_info || m.videoInfo))) return 'video';
      return 'image';
    }
    const cardMedia = extractCardMediaItems(tweet);
    if (cardMedia.length) {
      return cardMedia.some((m) => m.type === 'video' || m.type === 'gif') ? 'video' : 'image';
    }
    return articleCoverItem(articleResult(tweet)) ? 'image' : 'none';
  }

  /** 提取推文中的媒体缩略图、类型、alt 描述与视频时长（兼容 camelCase 与 card） */
  function extractMediaItems(legacy, tweet) {
    const list = rawMediaList(legacy, tweet);
    const out = [];
    if (Array.isArray(list) && list.length) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m || typeof m !== 'object') continue;
        const rawUrl = String(
          m.media_url_https || m.mediaUrlHttps || m.media_url || m.mediaUrl ||
          (m.preview_image && m.preview_image.url) || (m.previewImage && m.previewImage.url) ||
          (m.image && m.image.url) || ''
        ).trim();
        const url = /^https:\/\//i.test(rawUrl) ? rawUrl : '';
        const tStr = String(m.type || m.__typename || '').toLowerCase();
        const isGif = tStr === 'animated_gif' || tStr.includes('gif');
        const isVid = !isGif && (tStr === 'video' || tStr.includes('video') || Boolean(m.video_info || m.videoInfo));
        const type = isGif ? 'gif' : (isVid ? 'video' : 'image');
        const alt = capG(String(m.ext_alt_text || m.extAltText || '').replace(/\s+/g, ' ').trim(), 160);
        const vInfo = m.video_info || m.videoInfo || null;
        const rawDur = Number((vInfo && (vInfo.duration_millis || vInfo.durationMillis)) || m.duration_millis || m.durationMillis);
        const durationMs = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur) : 0;
        const orig = m.original_info || m.originalInfo || (m.sizes && m.sizes.medium) || {};
        const w = Number.isFinite(Number(orig.width || orig.w)) ? Math.max(0, Number(orig.width || orig.w)) : 0;
        const h = Number.isFinite(Number(orig.height || orig.h)) ? Math.max(0, Number(orig.height || orig.h)) : 0;
        if (!url && type === 'image') continue;
        out.push({ type, url, alt, durationMs, w, h });
      }
    }
    if (!out.length) {
      const cardMedia = extractCardMediaItems(tweet);
      if (cardMedia.length) return cardMedia;
      const cover = articleCoverItem(articleResult(tweet));
      if (cover) out.push(cover);
    }
    return out;
  }

  /** 将毫秒时长格式化为 mm:ss 或 h:mm:ss */
  function formatMediaDuration(ms) {
    const val = Number(ms);
    if (!Number.isFinite(val) || val <= 0) return '';
    const totalSec = Math.max(1, Math.round(val / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function cleanTweetBody(raw) {
    return String(raw || '').replace(/https:\/\/t\.co\/\w+/g, '').trim();
  }

  /** 提取 X 平台内置 Grok 自动翻译结果（兼容 snake_case 与 Relay camelCase） */
  function extractTweetTranslation(tweet, originalText) {
    const trBox = (tweet && (
      tweet.grok_translated_post_with_availability ||
      tweet.grokTranslatedPostWithAvailability ||
      tweet.translated_post ||
      tweet.translatedPost
    )) || null;
    if (!trBox || typeof trBox !== 'object') {
      return { translatedText: '', translatedLang: '', sourceLang: '' };
    }
    const avail = trBox.is_available !== undefined ? trBox.is_available : trBox.isAvailable;
    if (avail === false) {
      return { translatedText: '', translatedLang: '', sourceLang: '' };
    }
    const data = (trBox.data && typeof trBox.data === 'object')
      ? trBox.data
      : ((trBox.result && typeof trBox.result === 'object') ? trBox.result : trBox);
    const rawTrans = data.translation || data.preview_translation || data.previewTranslation || data.translated_text || data.translatedText || '';
    const translatedText = cleanTweetBody(rawTrans);
    if (!translatedText || translatedText === originalText) {
      return { translatedText: '', translatedLang: '', sourceLang: '' };
    }
    const translatedLang = String(data.destination_language || data.destinationLanguage || '').trim();
    const sourceLang = String(data.source_language || data.sourceLanguage || '').trim();
    return { translatedText, translatedLang, sourceLang };
  }

  /** 优先使用 X 上已呈现的翻译结果，无翻译时回退原文 */
  function pickDisplayText(tweet) {
    if (!tweet) return '';
    const orig = String(tweet.text || '');
    const tr = String(tweet.translatedText || '').trim();
    return tr || orig;
  }

  /** 提取单层被引用原帖摘要（不含深层嵌套，供热帖发现卡与相关性匹配使用） */
  function extractQuotedSummary(qRes) {
    if (!qRes || typeof qRes !== 'object') return null;
    const qTw = qRes.tweet || qRes;
    if (!qTw || typeof qTw !== 'object') return null;
    const qLegacy = (qTw.legacy && typeof qTw.legacy === 'object') ? qTw.legacy : {};
    const qDetails = (qTw.details && typeof qTw.details === 'object') ? qTw.details : {};
    if (!qTw.legacy && !qTw.details && !qTw.rest_id && !qTw.restId) return null;
    if (qLegacy.promotedMetadata || qTw.promotedMetadata) return null;
    const id = String(qTw.rest_id || qTw.restId || qLegacy.id_str || qLegacy.idStr || '').trim();
    const user = unwrapUser(qTw);
    const noteText = qTw.note_tweet?.note_tweet_results?.result?.text || qTw.noteTweet?.noteTweetResults?.result?.text;
    const artRes = articleResult(qTw);
    const articleTitle = artRes ? String(artRes.title || artRes.preview_text || artRes.previewText || '').trim() : '';
    const isArticle = !!artRes;
    const rawText = cleanTweetBody(noteText || qDetails.full_text || qDetails.fullText || qLegacy.full_text || qLegacy.fullText || qTw.fullText || articleTitle || '');
    const text = isArticle && articleTitle && !rawText.includes(articleTitle)
      ? `${articleTitle}${rawText ? ' — ' + rawText : ''}`
      : rawText;
    const tr = extractTweetTranslation(qTw, text);
    const mediaItems = extractMediaItems(qLegacy, qTw);
    const media = detectMedia(qLegacy, qTw);
    if (!text && !mediaItems.length && media === 'none') return null;
    const authorHandle = user.handle || '';
    const url = id ? (authorHandle ? `https://x.com/${authorHandle}/status/${id}` : `https://x.com/i/web/status/${id}`) : '';
    return {
      id,
      authorHandle,
      authorName: authorDisplayName(authorHandle, user.name) || authorHandle,
      authorAvatar: user.avatar || '',
      text,
      translatedText: tr.translatedText,
      translatedLang: tr.translatedLang,
      media,
      mediaItems,
      isArticle,
      url,
    };
  }

  /** 从单个 tweet_results.result 提取归一化推文结构 */
  function extractTweetResult(result, includeUncounted=false) {
    if (!result || typeof result !== 'object') return null;
    const tweet = result.tweet || result;
    const raw = tweet.legacy || tweet;
    const details = tweet.details || {};
    const counts = tweet.counts || {};
    const legacy = {
      ...raw,
      id_str: raw.id_str || raw.idStr || tweet.rest_id || tweet.restId,
      full_text: details.full_text || details.fullText || raw.full_text || raw.fullText || tweet.fullText,
      created_at_ms: details.created_at_ms ?? details.createdAtMs ?? tweet.createdAtMs,
      created_at: raw.created_at || raw.createdAt || tweet.createdAt,
      retweeted_status_result: raw.retweeted_status_result || raw.retweetedStatusResult,
      retweeted_status_id_str: raw.retweeted_status_id_str || raw.retweetedStatusIdStr,
      in_reply_to_status_id_str: raw.in_reply_to_status_id_str || raw.inReplyToStatusIdStr || tweet.reply_to_results?.rest_id || tweet.reply_to_results?.result?.rest_id || tweet.replyToResults?.restId || tweet.inReplyToStatusId,
      in_reply_to_user_id_str: raw.in_reply_to_user_id_str || raw.inReplyToUserIdStr || tweet.reply_to_user_results?.rest_id || tweet.reply_to_user_results?.result?.rest_id || tweet.replyToUserResults?.restId,
      favorite_count: raw.favorite_count ?? raw.favoriteCount ?? counts.favorite_count ?? counts.favoriteCount,
      retweet_count: raw.retweet_count ?? raw.retweetCount ?? counts.retweet_count ?? counts.retweetCount,
      reply_count: raw.reply_count ?? raw.replyCount ?? counts.reply_count ?? counts.replyCount,
      bookmark_count: raw.bookmark_count ?? raw.bookmarkCount ?? counts.bookmark_count ?? counts.bookmarkCount,
    };
    if (!legacy.id_str) return null;
    if (legacy.promotedMetadata || tweet.promotedMetadata) return null;

    const isRetweet = !!(legacy.retweeted_status_result || legacy.retweeted_status_id_str || /^RT\s+@/i.test(legacy.full_text || ''));
    const viewsRaw = tweet.views && tweet.views.count != null ? parseInt(tweet.views.count, 10) : NaN;
    const views = Number.isFinite(viewsRaw) && viewsRaw > 0 ? viewsRaw : 0;
    if (!views && !includeUncounted) return null;

    const user = unwrapUser(tweet);
    const id = String(legacy.id_str);
    const createdAt = parseTweetCreatedAt(legacy, id);
    if (!createdAt) return null;

    const noteText = tweet.note_tweet?.note_tweet_results?.result?.text || tweet.noteTweet?.noteTweetResults?.result?.text;
    const artRes = articleResult(tweet);
    const articleTitle = artRes ? String(artRes.title || artRes.preview_text || artRes.previewText || '').trim() : '';
    const isArticle = !!artRes;
    const rawText = cleanTweetBody(noteText || legacy.full_text || articleTitle || '');
    const text = isArticle && articleTitle && !rawText.includes(articleTitle)
      ? `${articleTitle}${rawText ? ' — ' + rawText : ''}`
      : rawText;
    const tr = extractTweetTranslation(tweet, text);

    const likes = Math.max(0, Number(legacy.favorite_count) || 0);
    const retweets = Math.max(0, Number(legacy.retweet_count) || 0);
    const replies = Math.max(0, Number(legacy.reply_count) || 0);
    const bookmarks = Math.max(0, Number(legacy.bookmark_count) || 0);
    const isReply = !!(legacy.in_reply_to_status_id_str || legacy.in_reply_to_user_id_str);
    const qRes = (tweet.quoted_status_result && tweet.quoted_status_result.result) ||
      (tweet.quotedStatusResult && tweet.quotedStatusResult.result) || null;
    const qTw = qRes && (qRes.tweet || qRes);
    const quotedStatusId = String(
      legacy.quoted_status_id_str ||
      (qTw && (qTw.rest_id || (qTw.legacy && qTw.legacy.id_str))) ||
      ''
    );
    const authorHandle = user.handle || '';
    const url = authorHandle ? `https://x.com/${authorHandle}/status/${id}` : `https://x.com/i/web/status/${id}`;

    return {
      id,
      authorHandle,
      authorName: authorDisplayName(authorHandle, user.name) || authorHandle,
      authorAvatar: user.avatar || '',
      authorVerified: !!user.verified,
      authorUserId: user.userId || '',
      authorFollowers: user.followers || 0,
      views,
      likes,
      retweets,
      replies,
      bookmarks,
      createdAt,
      text,
      translatedText: tr.translatedText,
      translatedLang: tr.translatedLang,
      sourceLang: tr.sourceLang,
      media: detectMedia(legacy, tweet),
      mediaItems: extractMediaItems(legacy, tweet),
      isReply,
      isRetweet,
      isArticle,
      ...articleMetadata(artRes),
      quotedStatusId,
      quoted: extractQuotedSummary(qRes),
      url,
    };
  }

  /**
   * 递归从任意 X GraphQL 响应中提取非广告推文列表。
   * 在 timeline entry 层先检查 promotedMetadata，防止推广帖混入池中。
   */
  function extractTimelineTweets(json, {includeUncounted=false}={}) {
    const byId = new Map();
    const promotedIds = new Set();

    function walk(obj, depth) {
      if (!obj || typeof obj !== 'object' || depth > 64) return; // round3：深嵌套不栈溢出（parseTimeline 同口径）
      const promotedId = promotedTweetIdFrom(obj);
      if (promotedId !== null) {
        if (promotedId) {
          promotedIds.add(promotedId);
          byId.delete(promotedId);
        }
        return;
      }

      const res = (obj.tweet_results && obj.tweet_results.result) ||
        (obj.tweetResult && obj.tweetResult.result) ||
        (obj.tweetResults && obj.tweetResults.result) ||
        (obj.quoted_status_result && obj.quoted_status_result.result) ||
        (obj.quotedStatusResult && obj.quotedStatusResult.result) ||
        (obj.node && obj.node.__typename === 'Tweet' && obj.node);
      if (res) {
        const item = extractTweetResult(res,includeUncounted);
        if (item && !promotedIds.has(item.id)) {
          const prev = byId.get(item.id);
          if (!prev || item.views >= prev.views) byId.set(item.id, item);
        }
      }

      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) walk(obj[i], depth + 1);
      } else {
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length; i++) {
          const v = obj[keys[i]];
          if (v && typeof v === 'object') walk(v, depth + 1);
        }
      }
    }

    walk(json, 0);
    if (json && json.globalObjects && json.globalObjects.tweets && typeof json.globalObjects.tweets === 'object') {
      const users = (json.globalObjects && json.globalObjects.users) || {};
      for (const [tid, tw] of Object.entries(json.globalObjects.tweets)) {
        if (!tw || typeof tw !== 'object' || tw.promotedMetadata) continue;
        const id = String(tw.id_str || tid || '').trim();
        if (!id || promotedIds.has(id)) continue;
        const viewsRaw = tw.ext_views && tw.ext_views.count != null
          ? parseInt(tw.ext_views.count, 10)
          : (tw.views && tw.views.count != null ? parseInt(tw.views.count, 10) : NaN);
        const views = Number.isFinite(viewsRaw) && viewsRaw > 0 ? viewsRaw : 0;
        if (!views && !includeUncounted) continue;
        const createdAt = parseTweetCreatedAt(tw, id);
        if (!createdAt) continue;
        const u = users[String(tw.user_id_str || tw.user_id || '')] || {};
        const avatar = String(u.profile_image_url_https || u.profile_image_url || '');
        const text = cleanTweetBody(tw.full_text || tw.text || '');
        const isRetweet = !!(tw.retweeted_status_id_str || /^RT\s+@/i.test(tw.full_text || tw.text || ''));
        const isReply = !!(tw.in_reply_to_status_id_str || tw.in_reply_to_user_id_str);
        const handle = String(u.screen_name || '').trim();
        const url = handle ? `https://x.com/${handle}/status/${id}` : `https://x.com/i/web/status/${id}`;
        const item = {
          id,
          authorHandle: handle,
          authorName: String(u.name || handle).trim(),
          authorAvatar: avatar.startsWith('http') ? avatar : '',
          authorVerified: !!(u.ext_is_blue_verified || u.verified),
          authorUserId: String(tw.user_id_str || u.id_str || ''),
          authorFollowers: Number(u.followers_count) || 0,
          views,
          likes: Math.max(0, Number(tw.favorite_count) || 0),
          retweets: Math.max(0, Number(tw.retweet_count) || 0),
          replies: Math.max(0, Number(tw.reply_count) || 0),
          bookmarks: Math.max(0, Number(tw.bookmark_count) || 0),
          createdAt,
          text,
          translatedText: '',
          translatedLang: '',
          sourceLang: '',
          media: detectMedia(tw, tw),
          mediaItems: extractMediaItems(tw, tw),
          isReply,
          isRetweet,
          isArticle: false,
          quotedStatusId: String(tw.quoted_status_id_str || ''),
          quoted: null,
          url,
        };
        const prev = byId.get(id);
        if (!prev || item.views >= prev.views) byId.set(id, item);
      }
    }
    return [...byId.values()];
  }

  /** 计算推文的曝光流速（views/h）与综合爆款分（0–100） */


  Object.assign(X.radar, { articleResult, articleMetadata, articleCoverItem, detectMedia,
    extractMediaItems, formatMediaDuration, extractTimelineTweets, extractTweetResult,
    extractQuotedSummary, pickDisplayText });
  const radar = X.radar;
  // core/parse.js:290-297 replyTargetId 照搬（图谱节点 inReplyToStatusId 依赖）
  const parse = { replyTargetId(tweet) {
    const relation = tweet.reply_to_results || tweet.replyToResults;
    const parent = relation?.result?.tweet || relation?.result || relation;
    const { legacy, details } = tweet;
    return String(legacy?.in_reply_to_status_id_str || legacy?.inReplyToStatusIdStr ||
      tweet.inReplyToStatusIdStr || tweet.inReplyToStatusId || details?.in_reply_to_status_id_str ||
      details?.inReplyToStatusId || parent?.rest_id || parent?.restId || '');
  },
  // 0.1.45 core/parse.js quoteTargetId 照搬
  quoteTargetId(tweet) {
    const relation = tweet.quoted_status_result || tweet.quotedStatusResult;
    const quoted = relation?.result?.tweet || relation?.result || relation;
    const {legacy, details} = tweet;
    return String(legacy?.quoted_status_id_str || legacy?.quotedStatusIdStr ||
      details?.quotedStatusId || details?.quoted_status_id_str || tweet.quotedStatusId ||
      quoted?.rest_id || quoted?.restId || '');
  } };
  X.parse = Object.assign(X.parse || {}, parse);
  function pickSourceText(src) {
    if (!src) return '';
    const orig = String(src.text || '');
    const tr = String(src.translatedText || '').trim();
    return tr || orig;
  }

  const REACTION_GUIDE = {
    zh: [
      '按事实选一个表情：🤯 难以置信的新发现，😅 让人汗颜的离谱反差，😭 相见恨晚、竟然现在才发现，😱 变化幅度或结果超出预期。',
      '表情后留一个空格，写「。。」和 2–5 个字的口语反应，用「！」收住，紧接着说清哪件具体的事出乎意料。下一句补细节或判断。别夸大结果，也别虚构亲历或发现时间。',
    ].join('\n'),
    en: [
      'Pick one emoji: 🤯 for disbelief, 😅 for an awkward absurdity, 😭 for a belated discovery, 😱 for an unexpectedly large change or result.',
      'Start with that emoji, a space and a short reaction in natural English, then give the specific surprising fact and add a detail or judgment. Do not exaggerate or invent personal experience or timing.',
    ].join('\n'),
  };

  const TEMPLATES = [
    {
      id: 'contrarian',
      zh: '反常识',
      en: 'Contrarian',
      iconPath: '',
      descZh: '先破除常见误区，再给一句可落地的反直觉判断',
      descEn: 'Challenge a common belief, then give a crisp takeaway',
      ruleZh: '开头直接推翻一个常见误区或表面结论，中间给 1–2 句实操观察或对比证据，结尾落在一个克制而有记忆点的判断。',
      ruleEn: 'Open by overturning a common assumption, back it with 1-2 grounded observations, and close with a sharp takeaway.',
    },
    {
      id: 'surprise',
      zh: '震惊体',
      en: 'Surprise',
      iconPath: 'icons/tpl-surprise.png',
      descZh: '用一个表情和一句短反应开场，马上说清哪里出乎意料',
      descEn: 'Open with one emoji and a quick reaction, then show what surprised you',
      ruleZh: [
        '三稿都用贴合素材的短反应开场。分别从意外的细节、和预期的落差、对读者的影响等角度切入，按各自重点取方向标签。别只换表情，也不用凑齐三种情绪。',
        REACTION_GUIDE.zh,
        '没有反差、题材严肃或与作者要求及口吻冲突时，改用普通开头，直接说具体发现。',
      ].join('\n'),
      ruleEn: [
        'Open all three drafts with a brief, grounded reaction. Give each a distinct angle and label, such as a surprising detail, a gap in expectations or a consequence for the reader. Vary the point, even when the same emoji fits.',
        REACTION_GUIDE.en,
        'If there is no contrast, the topic is serious or the creator’s instructions or voice conflict, use a regular opening and state the finding plainly.',
      ].join('\n'),
    },
    {
      id: 'checklist',
      zh: '干货清单',
      en: 'Checklist',
      iconPath: '',
      descZh: '结论先行 + 清晰编号要点，适合高收藏',
      descEn: 'Lead with the conclusion + clear numbered points for saves',
      ruleZh: '第一行直接给结论或收益点，空一行后用清晰编号逐项列出具体条目或避坑点，每项独立成段（默认 3–5 条精炼短句；若创作者在思路方向中指定了具体条数如 10 个或要求写集合/盘点帖，则严格按指定数量完整列出，不得缩水或省略），适合拿高收藏和蓝V认证曝光。',
      ruleEn: 'Start with a clear payoff line, leave a blank line, then give each numbered item or pitfall its own paragraph (3–5 crisp points by default; if the creator\'s direction asks for a specific count like 10 items or a roundup, list every requested item in full without truncating).',
    },
    {
      id: 'quote',
      zh: '引用短评',
      en: 'Quote Take',
      iconPath: '',
      descZh: '用 2–3 句话快速接住原帖亮点并补上一手视角',
      descEn: '2-3 punchy sentences adding your angle to the source post',
      ruleZh: '用 2–3 句口语化短评补充一个判断、具体建议或延伸结论，控制在 90–140 字。避免复述原帖或把原作者的经历写成自己的。',
      ruleEn: 'Add a judgment, practical suggestion or implication in 2-3 crisp sentences. Do not retell the original or claim its author’s experiences.',
    },
    {
      id: 'story',
      zh: '实操对比',
      en: 'Before/After',
      iconPath: '',
      descZh: '旧做法 vs 新做法的真实切面对比，真实有代入感',
      descEn: 'Contrast old workflow vs new workflow with concrete detail',
      ruleZh: '对比两种做法，点明旧方法的卡点和新方法的具体变化。有本人提供的亲历才写个人前后变化，缺少依据时用条件句对比操作，避免声称已经取得效果。',
      ruleEn: 'Contrast two approaches and the friction each addresses. Only tell a personal story when supplied by the creator. Otherwise compare possible workflows without claiming observed results.',
    },
  ];

  // Vary the opening of one candidate without changing the selected post structure.
  const REACTION_OPENING = {
    zh: [
      '三稿各讲一个不同的重点，别重复同一句开场。前两稿不用表情开头。材料有出人意料的事实时，只有第 3 稿用「震惊体」作方向标签，仍按所选写法展开。',
      REACTION_GUIDE.zh,
      '没有反差、题材严肃或与作者要求及口吻冲突时，第 3 稿改用普通开头，按实际内容另取方向标签。',
    ].join('\n'),
    en: [
      'Give each draft a different point and opening. No leading emoji in the first two. Only draft 3 uses the angle label "Surprise Take" when a fact is genuinely surprising. Keep the selected structure.',
      REACTION_GUIDE.en,
      'If there is no contrast, the topic is serious or the creator’s instructions or voice conflict, use a regular third opening and label its actual angle.',
    ].join('\n'),
  };

  const REPLY_TEMPLATES = [
    {
      id: 'witty',
      zh: '幽默接梗',
      en: 'Witty Riff',
      iconPath: '',
      descZh: '顺着对方的梗或吐槽轻快接一句，拉近距离又有记忆点',
      descEn: 'Playful, sharp one-liner riffing on what they just said',
      ruleZh: '顺着对方这条回复的情绪或关键词接一个巧梗或会心吐槽：短促轻快（15-50字为佳），像熟人闲聊接话，不要端着说教。',
      ruleEn: 'Riff naturally on the commenter\'s point or vibe with light wit and zero stiffness (keep it snappy, 1-2 lines).',
    },
    {
      id: 'warm',
      zh: '真诚致谢',
      en: 'Warm Thanks',
      iconPath: '',
      descZh: '回应对方具体提到的地方，自然地说声谢谢',
      descEn: 'Thank them naturally for something specific',
      ruleZh: '先自然回应对方提到的具体点或肯定，不写“感谢您的认可与支持”这类客服腔；一句真心的感谢就够了，有具体感受再补充。',
      ruleEn: 'Acknowledge the exact detail they mentioned in a warm human voice (avoid scripted customer-service phrases). A simple thank-you can be enough.',
    },
    {
      id: 'engage',
      zh: '走心互动',
      en: 'Conversational Hook',
      iconPath: '',
      descZh: '顺着对方的话聊，有好奇的地方再问',
      descEn: 'Build on their point and ask only if genuinely curious',
      ruleZh: '顺着对方的具体感受或观点接话。确实有想了解的细节才问，别为了互动硬凑问题。',
      ruleEn: 'Respond to their specific point or feeling. Ask a follow-up only out of genuine curiosity.',
    },
    {
      id: 'value',
      zh: '干货补刀',
      en: 'Helpful Add-on',
      iconPath: '',
      descZh: '顺手补一个实操细节、坑点或延伸技巧，让路人看了也点赞',
      descEn: 'Add one practical tip, edge case, or quick behind-the-scenes detail',
      ruleZh: '针对对方回复的内容，直接补一个立刻能用上的小细节、真实踩坑或隐藏用法：开门见山，不写空泛总结。',
      ruleEn: 'Drop one concrete tip, workaround, or behind-the-scenes detail directly relevant to their comment.',
    },
  ];

  const VOICE_NATIVE_TEMPLATE = {
    id: 'voice_native',
    zh: '跟随分身',
    en: 'Match Voice',
    iconPath: '',
    descZh: '保留该分身近期的行文结构与节奏，不强套固定模板',
    descEn: 'Keep this persona\'s natural structure and cadence without forcing a rigid template',
    ruleZh: '严格遵循上方该写作分身近期推文样本（及风格卡）的开场方式、段落节奏、信息密度与收尾习惯，不强行套用外部模板框架。',
    ruleEn: 'Follow the persona\'s natural opening, paragraph cadence, information density, and closing style from their recent posts and style card.',
  };

  // 0.1.38 copilot.js QUOTE_STYLES 照搬（引用帖专属两风格）；iconPath 原版
  // icons/mood-humble.png / mood-hype.png 已随精简优化4 删除海报 mood 图，
  // tpl-*.png 多数亦不存在（仅 tpl-surprise 有真文件+WAR），故置空走无图
  // 分支，不带回被删文件、不拼坏图。TEMPLATES/REPLY_TEMPLATES 同口径。
  const QUOTE_STYLES = [
    {
      id: 'thanks', quoteOnly: true,
      zh: '感谢好评', en: 'Thanks',
      iconPath: '',
      descZh: '感谢对方的认可，让读者看到具体帮上了什么忙',
      descEn: 'Thank the author and share what they found useful',
      ruleZh: '确有好评时，先感谢原作者，再用一两句聊聊被认可的细节为什么让我在意。让具体反馈体现价值，别自夸、推销或把一个人的体验说成普遍效果。没有明确好评时只回应实际内容，不虚构背书，也不感谢自己。',
      ruleEn: 'For genuine praise, thank the author first, then briefly share why that detail matters to you. Let the detail speak for itself without pitching or generalizing. If there is no praise, respond only to the actual point. Never invent an endorsement or thank yourself.',
    },
    {
      id: 'connect', quoteOnly: true,
      zh: '走心互动', en: 'Connect',
      iconPath: '',
      descZh: '聊聊原帖里打动你的细节，邀请读者分享自己的经历',
      descEn: 'Share what resonated and invite readers to join in',
      ruleZh: '从原帖里一个有共鸣的细节说起，向时间线读者讲清为什么在意。像跟熟人聊天一样接着说自己的感受，别硬凑问题或索要点赞。',
      ruleEn: 'Pick a detail that resonates and tell your timeline why it matters. Share a genuine reaction as you would with a friend. Avoid forced questions and engagement bait.',
    },
  ];

  function getTemplatesForMode(mode) {
    if (mode === 'quote') return [...TEMPLATES, ...QUOTE_STYLES];
    return mode === 'reply' ? REPLY_TEMPLATES : TEMPLATES;
  }

  function getTemplate(id, mode) {
    if (id === 'voice_native' && mode !== 'reply') return VOICE_NATIVE_TEMPLATE;
    const list = getTemplatesForMode(mode);
    return list.find((t) => t.id === id) || list[0];
  }

  // Shared styles keep their existing default. A quote-only choice overrides it for quotes.
  function templateChoices(defaults, { mode, voiceHandle, revision, catalog }) {
    const group = catalog ? mode : revision ? 'revision' : mode === 'reply' ? 'reply' : 'post';
    const list = catalog || revision?.templates || getTemplatesForMode(mode);
    const templates = group === 'post' && voiceHandle ? [VOICE_NATIVE_TEMPLATE, ...list] : list.slice();
    const override = mode === 'quote' && group === 'post' && QUOTE_STYLES.some(t => t.id === defaults?.quote);
    const index = templates.findIndex(t => t.id === defaults?.[override ? 'quote' : group]);
    if (index > 0) templates.unshift(...templates.splice(index, 1));
    return { group, templates, defaultId: index < 0 ? '' : templates[0].id };
  }

  function setTemplateDefault(acct, context, id) {
    const { group, templates } = templateChoices(null, context);
    if (id !== '' && !templates.some(t => t.id === id)) return false;
    const state = ensureCopilotState(acct);
    const defaults = { ...state.templateDefaults };
    if (group === 'post' && context.mode === 'quote' && templates.some(t => t.id === id && t.quoteOnly)) {
      defaults.quote = id;
    } else if (group === 'post' && context.mode === 'quote' && defaults.quote) {
      delete defaults.quote;
      if (id) defaults.post = id;
    } else if (id) defaults[group] = id;
    else delete defaults[group];
    state.templateDefaults = defaults;
    return true;
  }

  // 0.1.38 copilot.js normalizeHandle/authorDisplayName/quoteMention 照搬：
  // DOM 与缓存有时拿 handle 当占位名；quoteMention 在翻译/截断前按发布账号
  // 匹配被引用帖中提到自己的段落（盘点帖只取自己那条）。
  function normalizeHandle(raw) {
    const s = String(raw || '').trim().replace(/^@+/, '');
    return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : '';
  }

  function authorDisplayName(handle, ...names) {
    const id = normalizeHandle(handle).toLowerCase();
    for (const value of names) {
      const name = String(value || '').replace(/\s+/g, ' ').trim();
      if (name && !name.startsWith('@') && name.toLowerCase() !== id) return name;
    }
    return '';
  }

  // Match the publishing identity on the attached post before translation or clipping.
  function quoteMention(quoted, handle) {
    const me = normalizeHandle(handle).toLowerCase();
    if (!me || !quoted || me === normalizeHandle(quoted.authorHandle).toLowerCase()) return '';
    const mention = new RegExp('(?<![a-z0-9_@])@' + me + '(?![a-z0-9_])', 'i');
    for (const raw of [quoted.text, quoted.translatedText]) {
      if (!raw || !mention.test(raw)) continue;
      const text = String(raw).replace(/\r\n?/g, '\n');
      // Keep wrapped handles and the description below a list heading together.
      const entries = text.split(/\n(?=[ \t]*(?:\d{1,3}[.、．)）](?!\d)|[-*•][ \t]+))/);
      const entry = entries.find(part => mention.test(part));
      if (!entry) continue;
      const paragraph = entry.split(/\n[ \t]*\n+/).find(part => mention.test(part)) || entry;
      const start = Math.max(0, paragraph.search(mention) - 240);
      return paragraph.slice(start, start + 900).trim();
    }
    return '';
  }

  function hasQuotedPost(src) {
    return Boolean(src?.quoted || src?.quotedStatusId || src?.hasQuoted);
  }

  function hasSourceMaterial(src) {
    return Boolean(pickSourceText(src).trim() || src?.mediaItems?.length ||
      (src?.media && src.media !== 'none') || hasQuotedPost(src));
  }

  function canChoosePostMode(cp) {
    const src = cp?.source;
    return Boolean(cp?.open && (cp.mode === 'post' || cp.mode === 'quote') &&
      !cp.freeWrite && !cp.revision && !cp.fromBreakdown && !src?.isReply &&
      !cp.loading && !cp.publishing && !cp.text && !cp.drafts?.length && !cp.generatedTemplateId &&
      (src?.id || src?.url) && hasSourceMaterial(src));
  }

  // The format controls attachment. A style card only changes the writing.
  function sourceDraftOptions(src, mode) {
    const quote = mode === 'quote';
    return {
      mode,
      quoteSelf: quote && Boolean(src?.quoteSelf || !hasQuotedPost(src)),
      templateId: quote ? 'quote' : 'contrarian',
    };
  }

  /** 从用户自己的 acct.posts（近 90 天）提取风格样本与特征 */

  function ensureCopilotState(acct) {
    if (!acct.copilot || typeof acct.copilot !== 'object') {
      acct.copilot = { peekDay: '', peekCount: 0, lastPeekAt: 0, mutedUntil: 0, seenIds: [], adopted: [] };
    }
    const c = acct.copilot;
    if (!Array.isArray(c.seenIds)) c.seenIds = [];
    if (!Array.isArray(c.adopted)) c.adopted = [];
    return c;
  }


  function lookupCachedTweetById(acct, statusId) {
    const tid = String(statusId || '').trim();
    if (!tid || !acct) return null;
    if (acct.radar && Array.isArray(acct.radar.items)) {
      const hit = acct.radar.items.find((x) => x && String(x.id) === tid);
      if (hit) return hit;
    }
    if (acct.benchmarks && Array.isArray(acct.benchmarks.list)) {
      for (const bm of acct.benchmarks.list) {
        const hit = bm && Array.isArray(bm.posts) && bm.posts.find((p) => p && String(p.id) === tid);
        if (hit) return hit;
      }
    }
    return null;
  }


  function cleanGraphTweetText(raw) {
    return String(raw || '').replace(/https:\/\/t\.co\/\w+/g, '').trim();
  }

  function extractGraphTweetTranslation(tweet, originalText) {
    const trBox = (tweet && (
      tweet.grok_translated_post_with_availability ||
      tweet.grokTranslatedPostWithAvailability ||
      tweet.translated_post ||
      tweet.translatedPost
    )) || null;
    if (!trBox || typeof trBox !== 'object') {
      return { translatedText: '', translatedLang: '' };
    }
    const avail = trBox.is_available !== undefined ? trBox.is_available : trBox.isAvailable;
    if (avail === false) return { translatedText: '', translatedLang: '' };
    const data = (trBox.data && typeof trBox.data === 'object')
      ? trBox.data
      : ((trBox.result && typeof trBox.result === 'object') ? trBox.result : trBox);
    const rawTrans = data.translation || data.preview_translation || data.previewTranslation || data.translated_text || data.translatedText || '';
    const translatedText = cleanGraphTweetText(rawTrans);
    if (!translatedText || translatedText === originalText) {
      return { translatedText: '', translatedLang: '' };
    }
    return {
      translatedText,
      translatedLang: String(data.destination_language || data.destinationLanguage || '').trim(),
    };
  }

  // Preserve links in source material while the shorter analysis text stays unchanged.
  function originalPostText(note, legacy, tweet = {}) {
    const details = (tweet && tweet.details) || {};
    const raw = String(
      note?.text ||
      details.full_text ||
      details.fullText ||
      legacy.full_text ||
      legacy.fullText ||
      tweet?.fullText ||
      ''
    );
    if (!raw.includes('https://t.co/')) return raw.trim();
    const entities = note?.entity_set || note?.entitySet || legacy.entities;
    const urls = new Map();
    const urlLists = [
      entities?.urls,
      tweet?.url_entities,
      tweet?.urlEntities,
    ];
    for (const list of urlLists) {
      for (const item of list || []) {
        const expanded = item && (item.expanded_url || item.expandedUrl);
        if (item?.url && /^https?:\/\//i.test(expanded)) urls.set(item.url, expanded);
      }
    }
    const mediaLists = [
      legacy.entities?.media,
      tweet?.media_entities2,
      tweet?.mediaEntities2,
      tweet?.media_entities,
      tweet?.mediaEntities,
    ];
    for (const list of mediaLists) {
      for (const item of list || []) {
        if (item?.url) urls.set(item.url, '');
      }
    }
    if (legacy.quoted_status_permalink?.url) urls.set(legacy.quoted_status_permalink.url, '');
    return raw.replace(/https:\/\/t\.co\/\w+/g, url => urls.get(url) ?? url).trim();
  }

  // Keep video playback paths out of serialized tweets, drafts and prompts.
  const videoSources = new WeakMap();
  function rememberVideoSource(item, source) {
    const variants = (source?.video_info || source?.videoInfo)?.variants;
    if (!Array.isArray(variants)) return;
    let best = null;
    let stream = '';
    for (const v of variants) {
      const url = String(v?.url || '').split(/[?#]/, 1)[0];
      if (!stream && /^https:\/\/video\.twimg\.com\/[\w./-]+\.m3u8$/i.test(url)) stream = url;
      if (!/^https:\/\/video\.twimg\.com\/[\w./-]+\.mp4$/i.test(url)) continue;
      const bitrate = Number(v.bitrate) || 0;
      if (!best || bitrate > best.bitrate) best = { url, bitrate };
    }
    if (best || stream) videoSources.set(item, {mp4:best?.url, stream});
  }

  // A reply target may be a media-only post with no view counts. Keep its
  // own attachments in the graph, separate from retweets and quoted posts.
  function sensitiveMedia(value) {
    return !!(value?.sensitive || value?.possibly_sensitive || value?.possiblySensitive ||
      value?.sensitive_media_warning || value?.sensitiveMediaWarning);
  }

  function graphMedia(legacy, tweet, attached, article) {
    if (sensitiveMedia(legacy) || sensitiveMedia(tweet) || sensitiveMedia(tweet.details) ||
        (Array.isArray(attached) && attached.some(sensitiveMedia))) return { sensitive: true };
    // X Articles have a dedicated cover even when the tweet has no media entities.
    if (article) {
      const cover = article.cover_media || article.coverMedia;
      if (restrictedPost(article) || restrictedPost(cover) || restrictedPost(cover?.media_info || cover?.mediaInfo)) {
        return { sensitive: true };
      }
      const item = radar.articleCoverItem(article);
      return { isArticle:true, ...radar.articleMetadata(article), ...(item ? { mediaItems:[item] } : {}) };
    }
    if (!attached) return {};
    const mediaItems = radar?.extractMediaItems?.(legacy, tweet);
    for (const item of mediaItems || []) {
      if (item.type === 'image' || !Array.isArray(attached)) continue;
      const source = attached.find(m => m && item.url &&
        (m.media_url_https || m.mediaUrlHttps || m.media_url || m.mediaUrl ||
          m.preview_image?.url || m.previewImage?.url || m.image?.url) === item.url);
      rememberVideoSource(item, source || (attached.length === 1 ? attached[0] : null));
    }
    return mediaItems?.length ? { mediaItems } : {};
  }

  function unavailableTweet(result) {
    return !!(result?.unavailable || result?.deleted || result?.isDeleted || result?.is_deleted ||
      result?.tombstone || /^(?:TweetTombstone|TweetUnavailable|TweetDeleted)$/.test(result?.__typename));
  }

  function restrictedPost(post) {
    return unavailableTweet(post) || sensitiveMedia(post) ||
      (Array.isArray(post?.mediaItems) && post.mediaItems.some(sensitiveMedia));
  }

  // Keep absent counters distinct from a measured zero, including on articles.
  function observedCounts(tweet) {
    const legacy = tweet.legacy || tweet;
    const counts = tweet.counts || {};
    const read = (a,b) => legacy[a] ?? legacy[b] ?? counts[a] ?? counts[b];
    const values = {};
    for (const [key,raw] of Object.entries({
      views:tweet.views?.count ?? tweet.ext_views?.count,
      likes:read('favorite_count','favoriteCount'), retweets:read('retweet_count','retweetCount'),
      replies:read('reply_count','replyCount'), bookmarks:read('bookmark_count','bookmarkCount'),
    })) {
      if ((typeof raw === 'number' || typeof raw === 'string') &&
          /^\d+$/.test(String(raw)) && Number.isSafeInteger(Number(raw))) values[key] = Number(raw);
    }
    return values;
  }

  function extractGraphTweetNode(result) {
    if (!result || typeof result !== 'object') return null;
    const tweet = result.tweet || result;
    const legacy = tweet.legacy || {};
    const details = tweet.details || {};
    const counts = tweet.counts || {};
    const id = String(legacy.id_str || legacy.idStr || tweet.rest_id || tweet.restId || '');
    if (!id) return null;
    if (unavailableTweet(result) || unavailableTweet(tweet) || unavailableTweet(legacy)) return { id, unavailable: true };
    const parent = tweet.reply_to_results || tweet.replyToResults;
    const uRes = (tweet.core && tweet.core.user_results && tweet.core.user_results.result)
      || (tweet.core && tweet.core.userResults && tweet.core.userResults.result)
      || (tweet.core && tweet.core.userResult && tweet.core.userResult.result)
      || (tweet.author && tweet.author.result)
      || null;
    const uLegacy = (uRes && uRes.legacy) || {};
    const uCore = (uRes && uRes.core) || {};
    const authorHandle = String(uLegacy.screen_name || uLegacy.screenName || uCore.screen_name || uCore.screenName || '').trim();
    const authorName = String(uLegacy.name || uCore.name || authorHandle).trim();
    const rawAv = (uRes && uRes.avatar && (uRes.avatar.image_url || uRes.avatar.imageUrl))
      || uLegacy.profile_image_url_https || uLegacy.profile_image_url || '';
    const authorAvatar = typeof rawAv === 'string' && rawAv.startsWith('http') ? rawAv : '';
    const detailMs = Number(details.created_at_ms ?? details.createdAtMs ?? tweet.createdAtMs);
    const parsedTime = Number.isFinite(detailMs) && detailMs > 0
      ? detailMs
      : ((legacy.created_at || legacy.createdAt || tweet.createdAt) ? Date.parse(legacy.created_at || legacy.createdAt || tweet.createdAt) : 0);
    const createdAt = Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : 0;
    const note = tweet.note_tweet?.note_tweet_results?.result || tweet.noteTweet?.noteTweetResults?.result;
    const noteText = note?.text;
    const artRes = radar?.articleResult?.(tweet);
    const articleTitle = artRes ? String(artRes.title || artRes.preview_text || artRes.previewText || '').trim() : '';
    const rawText = cleanGraphTweetText(
      noteText ||
      details.full_text ||
      details.fullText ||
      legacy.full_text ||
      legacy.fullText ||
      tweet.fullText ||
      articleTitle ||
      ''
    );
    const text = artRes && articleTitle && !rawText.includes(articleTitle)
      ? `${articleTitle}${rawText ? ' — ' + rawText : ''}`
      : rawText;
    const tr = extractGraphTweetTranslation(tweet, text);
    const repost = legacy.retweeted_status_result
      || legacy.retweetedStatusResult
      || legacy.retweeted_status_id_str
      || legacy.retweetedStatusIdStr
      || tweet.retweetedStatusResult
      || tweet.retweeted_status_result;
    const attached = !repost && (
      legacy.extended_entities?.media
      || legacy.extendedEntities?.media
      || legacy.entities?.media
      || tweet.extended_entities?.media
      || tweet.extendedEntities?.media
      || tweet.entities?.media
      || tweet.media_entities2
      || tweet.mediaEntities2
      || tweet.media_entities
      || tweet.mediaEntities
    );
    const photos = Array.isArray(attached) ? attached.filter(m => m?.type === 'photo')
      .map(m => m.media_url_https || m.mediaUrlHttps)
      .filter(url => /^https:\/\/pbs\.twimg\.com\/media\/[\w-]+\.(?:jpg|jpeg|png|webp)$/i.test(url)) : [];
    const rawReplyCount = legacy.reply_count ?? legacy.replyCount ?? counts.reply_count ?? counts.replyCount;
    const replyUser = (tweet.reply_to_user_results && tweet.reply_to_user_results.result)
      || (tweet.replyToUserResults && tweet.replyToUserResults.result)
      || null;
    const inReplyToScreenName = String(
      legacy.in_reply_to_screen_name ||
      legacy.inReplyToScreenName ||
      details.in_reply_to_screen_name ||
      details.inReplyToScreenName ||
      replyUser?.core?.screen_name ||
      replyUser?.core?.screenName ||
      replyUser?.legacy?.screen_name ||
      replyUser?.legacy?.screenName ||
      ''
    );
    const quotedStatusId = parse.quoteTargetId(tweet); // 0.1.45 core/copilot.js 改走 parse.quoteTargetId
    const media = sensitiveMedia(result) ? { sensitive: true } : graphMedia(legacy, tweet, attached, !repost && artRes);
    return {
      id,
      ...(photos.length && !media.sensitive ? { photos } : {}),
      ...media,
      observedCounts:observedCounts(tweet),
      // 0.1.45 core/copilot.js interactionAuthorId（resurface 回复/引用互动归属）
      ...((parse.replyTargetId(tweet) || quotedStatusId) && {interactionAuthorId:String(uRes?.rest_id || uRes?.restId || legacy.user_id_str || '')}),
      ...((uLegacy.protected || uCore.protected || uRes?.privacy?.protected || uRes?.protected ||
        tweet.protected || legacy.protected || tweet.limitedActionResults || tweet.limited_action_results)
        ? {protected:true} : {}),
      originalText: originalPostText(note, legacy, tweet),
      ...(noteText ? {hasFullNote:true} : {}),
      authorHandle,
      authorName,
      authorAvatar,
      createdAt,
      text,
      translatedText: tr.translatedText,
      translatedLang: tr.translatedLang,
      ...(Number.isInteger(rawReplyCount) ? { replyCount: rawReplyCount } : {}),
      ...(repost ? { isRetweet: true } : {}),
      ...(parent && restrictedPost(parent.result || parent) ? { parentUnavailable: true } : {}),
      inReplyToStatusId: parse.replyTargetId(tweet),
      inReplyToScreenName,
      conversationId: String(legacy.conversation_id_str || legacy.conversationIdStr || tweet.conversationId || ''),
      quotedStatusId,
      ...((legacy.is_quote_status || legacy.isQuoteStatus || details.isQuoteStatus || tweet.isQuoteStatus) ? {isQuote:true} : {}),
      ...((legacy.favorited || tweet.perspective?.favorited) ? { favorited: true } : {}),
    };
  }

  function extractTweetGraphFromJson(json) {
    const byId = new Map();
    const orderedIds = [];
    const seenOrder = new Set();
    const pushOrder = (id) => {
      if (!id || seenOrder.has(id)) return;
      seenOrder.add(id);
      orderedIds.push(id);
    };
    const saveNode = (node) => {
      if (!node || !node.id) return;
      const prev = byId.get(node.id);
      if (prev?.unavailable || node.unavailable) {
        byId.set(node.id, { id: node.id, unavailable: true });
        return;
      }
      if (!prev || node.sensitive || node.protected || node.parentUnavailable || (node.inReplyToStatusId && !prev.inReplyToStatusId) ||
          (node.isArticle && !prev.isArticle) || (node.articleTitle && !prev.articleTitle) ||
          (node.articlePreview && !prev.articlePreview) ||
          (node.authorHandle && !prev.authorHandle) || (node.replyCount != null && prev.replyCount == null) ||
          (node.favorited && !prev.favorited) ||
          (node.mediaItems?.length || 0) > (prev.mediaItems?.length || 0) ||
          (node.text && node.text.length > (prev.text || '').length)) {
        byId.set(node.id, Object.assign({}, prev || {}, node, {
          ...(prev?.mediaItems?.length > (node.mediaItems?.length || 0) ? { mediaItems: prev.mediaItems } : {}),
          ...(node.sensitive || prev?.sensitive ? { sensitive: true, mediaItems: [], photos: [] } : {}),
          text: node.text || (prev && prev.text) || '',
          translatedText: node.translatedText || (prev && prev.translatedText) || '',
          translatedLang: node.translatedLang || (prev && prev.translatedLang) || '',
          authorHandle: node.authorHandle || (prev && prev.authorHandle) || '',
          authorName: node.authorName || (prev && prev.authorName) || '',
          authorAvatar: node.authorAvatar || (prev && prev.authorAvatar) || '',
          createdAt: node.createdAt || (prev && prev.createdAt) || 0,
          inReplyToStatusId: node.inReplyToStatusId || (prev && prev.inReplyToStatusId) || '',
          inReplyToScreenName: node.inReplyToScreenName || (prev && prev.inReplyToScreenName) || '',
          conversationId: node.conversationId || (prev && prev.conversationId) || '',
          quotedStatusId: node.quotedStatusId || (prev && prev.quotedStatusId) || '',
          ...((node.favorited || prev?.favorited) ? { favorited: true } : {}),
        }));
      }
    };

    if (!json || typeof json !== 'object') return { byId, orderedIds };

    if (json.globalObjects && json.globalObjects.tweets && typeof json.globalObjects.tweets === 'object') {
      const users = (json.globalObjects && json.globalObjects.users) || {};
      for (const [tid, tw] of Object.entries(json.globalObjects.tweets)) {
        if (!tw || typeof tw !== 'object') continue;
        const id = String(tw.id_str || tid || '');
        if (!id) continue;
        if (unavailableTweet(tw)) {
          saveNode({ id, unavailable: true });
          continue;
        }
        const uid = String(tw.user_id_str || tw.user_id || '');
        const u = (uid && users[uid]) || {};
        const article = !tw.retweeted_status_id_str && !tw.retweeted_status && radar?.articleResult?.(tw);
        const noteRest = tw.note_tweet && tw.note_tweet.note_tweet_results && tw.note_tweet.note_tweet_results.result && tw.note_tweet.note_tweet_results.result.text;
        const parsedTime = tw.created_at ? Date.parse(tw.created_at) : 0;
        const rawAv = u.profile_image_url_https || u.profile_image_url || '';
        saveNode({
          id,
          ...graphMedia(tw, tw, !tw.retweeted_status_id_str && !tw.retweeted_status &&
            (tw.extended_entities?.media || tw.entities?.media), article),
          authorHandle: String(u.screen_name || '').trim(),
          authorName: String(u.name || u.screen_name || '').trim(),
          authorAvatar: typeof rawAv === 'string' && rawAv.startsWith('http') ? rawAv : '',
          createdAt: Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : 0,
          text: cleanGraphTweetText(noteRest || tw.full_text || tw.text || article?.title || article?.preview_text || article?.previewText || ''),
          translatedText: '',
          translatedLang: '',
          ...(Number.isInteger(tw.reply_count) ? { replyCount: tw.reply_count } : {}),
          observedCounts:observedCounts(tw),
          ...((tw.in_reply_to_status_id_str || tw.quoted_status_id_str) && {interactionAuthorId:String(tw.user_id_str || u.id_str || '')}),
          ...((u.protected || tw.protected) ? {protected:true} : {}),
          ...(tw.retweeted_status_id_str ? { isRetweet: true } : {}),
          ...(tw.favorited ? { favorited: true } : {}),
          inReplyToStatusId: String(tw.in_reply_to_status_id_str || ''),
          inReplyToScreenName: String(tw.in_reply_to_screen_name || ''),
          conversationId: String(tw.conversation_id_str || ''),
          quotedStatusId: String(tw.quoted_status_id_str || ''),
          ...(tw.is_quote_status ? {isQuote:true} : {}),
        });
      }
    }

    let bottomCursor = '';
    const collectConversationOrder = (obj) => {
      const conv = obj && obj.data && (obj.data.threaded_conversation_with_injections_v2 || obj.data.threadedConversationWithInjectionsV2);
      const instrs = (conv && conv.instructions) || [];
      if (!Array.isArray(instrs)) return;
      const readTweetIdFromItem = (ic) => {
        const res = ic && ((ic.tweet_results && ic.tweet_results.result) || (ic.tweetResult && ic.tweetResult.result) || (ic.tweetResults && ic.tweetResults.result));
        const tw = res && (res.tweet || res);
        return tw ? String((tw.legacy && (tw.legacy.id_str || tw.legacy.idStr)) || tw.rest_id || tw.restId || '') : '';
      };
      const readBottomCursor = (node) => {
        if (!node || typeof node !== 'object') return '';
        if ((node.cursorType === 'Bottom' || node.cursor_type === 'Bottom') && typeof node.value === 'string' && node.value) return node.value;
        const opCur = node.operation && node.operation.cursor;
        if (opCur && (opCur.cursorType === 'Bottom' || opCur.cursor_type === 'Bottom') && typeof opCur.value === 'string' && opCur.value) return opCur.value;
        return '';
      };
      for (const ins of instrs) {
        const entries = Array.isArray(ins && ins.entries) ? ins.entries : [];
        for (const entry of entries) {
          const content = entry && entry.content;
          if (!content) continue;
          const directCursor = readBottomCursor(content) || readBottomCursor(content.itemContent);
          if (directCursor) bottomCursor = directCursor;
          if (content.itemContent) pushOrder(readTweetIdFromItem(content.itemContent));
          const items = Array.isArray(content.items) ? content.items : [];
          for (const sub of items) {
            const ic = sub && sub.item && sub.item.itemContent;
            const nestedCursor = readBottomCursor(ic) || readBottomCursor(sub && sub.item);
            if (nestedCursor) bottomCursor = nestedCursor;
            if (ic) pushOrder(readTweetIdFromItem(ic));
          }
        }
      }
    };
    collectConversationOrder(json);

    function walk(obj, depth) {
      if (!obj || typeof obj !== 'object' || depth > 64) return;
      const res = (obj.tweet_results && obj.tweet_results.result)
        || (obj.tweetResult && obj.tweetResult.result)
        || (obj.tweetResults && obj.tweetResults.result)
        || (obj.node?.__typename === 'Tweet' && obj.node)
        || (obj.quoted_status_result && obj.quoted_status_result.result)
        || (obj.quotedStatusResult && obj.quotedStatusResult.result);
      if (res) {
        const node = extractGraphTweetNode(res);
        if (node) saveNode(node);
      }
      const relation = obj.reply_to_results || obj.replyToResults;
      if (relation) {
        const parent = extractGraphTweetNode(relation.result || relation);
        if (parent?.unavailable || parent?.sensitive || parent?.isArticle || parent?.text || parent?.mediaItems?.length) saveNode(parent);
      }
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) walk(obj[i], depth + 1);
      } else {
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length; i++) {
          const v = obj[keys[i]];
          if (v && typeof v === 'object') walk(v, depth + 1);
        }
      }
    }
    walk(json, 0);
    return { byId, orderedIds, bottomCursor };
  }

  Object.assign(X.copilot, { TEMPLATES, REPLY_TEMPLATES, QUOTE_STYLES, VOICE_NATIVE_TEMPLATE,
    getTemplatesForMode, getTemplate, templateChoices, setTemplateDefault,
    hasQuotedPost, hasSourceMaterial, canChoosePostMode, sourceDraftOptions,
    authorDisplayName, quoteMention,
    ensureCopilotState, lookupCachedTweetById, extractTweetGraphFromJson,
    restrictedPost,
    videoSourceFor(item, {streaming = false} = {}) {
      const source = videoSources.get(item);
      return source?.mp4 || (streaming && source?.stream) || '';
    } });


  /* ---- 0.1.30 core/store.js 变更：forecastHistory/spiritPause/allowsReminder
   * 逐字照搬；缓存键按咱们 xam 前缀（原版 spiritPause:→xam_spirit_pause_v1:）。
   * store.update：原版 acct 分区咱们无等价物，templateDefaults 落
   * xam_acct_copilot_v1 按 handle 分账，形状与原版 acct.copilot 一致。 ---- */
  function forecastHistory(acct) {
    const rawPayouts = Array.isArray(acct?.ocr?.payouts) ? acct.ocr.payouts : [];
    const payouts = new Map(rawPayouts
      .filter(p => p && typeof p === 'object' && typeof p.date === 'string')
      .map(p => [p.date, p.amount]));
    return [...payouts].sort(([a], [b]) => b.localeCompare(a)).flatMap(([date, actual]) => {
      const snapshot = acct?.payoutForecasts?.[date] || acct?.payoutEstimateSnapshots?.[date];
      if (!snapshot || snapshot.payDate !== date || !Number.isFinite(snapshot.updatedAt) ||
          snapshot.updatedAt >= Date.parse(date) || !Number.isFinite(snapshot.mid) ||
          snapshot.mid <= 0 || !Number.isFinite(actual) || actual < 0) return [];
      const delta = Math.round((actual - snapshot.mid) * 100) / 100;
      return [{ date, actual, estimated: snapshot.mid, delta,
        deltaPct: actual > 0 ? delta / snapshot.mid : null, snapshot }];
    }).slice(0, 12);
  }
  const spiritPauseKey = (handle) => 'xam_spirit_pause_v1:' + String(handle).toLowerCase();
  const storageLocal = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  const readLocal = (key) => new Promise((resolve) => {
    const st = storageLocal(); if (!st) return resolve({});
    try { st.get([key], (r) => resolve(r || {})); } catch (e) { resolve({}); }
  });
  const writeLocal = (obj) => new Promise((resolve) => {
    const st = storageLocal(); if (!st) return resolve();
    try { st.set(obj, () => resolve()); } catch (e) { resolve(); }
  });
  async function loadSpiritPause(handle) {
    const k = spiritPauseKey(handle);
    return (await readLocal(k))[k] || null;
  }
  function nextSpiritPause(duration, previous, now = Date.now()) {
    if (duration === 'resume') {
      return previous?.until > now ? { since: previous.since, until: now } : previous;
    }
    if (duration !== '2h' && duration !== 'today') throw new Error('INVALID_DURATION');
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return { since: now, until: duration === '2h' ? now + 7200000 : midnight.getTime() };
  }
  async function saveSpiritPause(handle, pause) {
    await writeLocal({ [spiritPauseKey(handle)]: pause });
  }
  function allowsReminder(settings, category, pause, eventTime, now = Date.now()) {
    if (!settings || settings[category] === false) return false;
    // 第三十一轮 C：暂停上限本就是 2 小时/当日午夜，远未来 until
    // （存储毒化）此前让四类提醒永久静默；超 48 小时作废自愈。
    // eventTime 畸形（NaN/字符串）不永久挡提醒，暂停期内仍由 now 门控。
    const rawUntil = Number(pause?.until) || 0;
    const until = rawUntil > 0 && rawUntil <= now + 48 * 3600000 ? rawUntil : 0;
    const et = Number.isFinite(eventTime) ? eventTime : null;
    return !until || (now >= until && (et == null || et >= until));
  }
  const COPILOT_KEY = 'xam_acct_copilot_v1';
  const plainCopilot = (v) => !!v && typeof v === 'object' && !Array.isArray(v); // 第十七轮 C：copilot 账本畸形不抛错/不下标键扩散
  async function loadCopilotState(handle) {
    const raw = (await readLocal(COPILOT_KEY))[COPILOT_KEY];
    const all = plainCopilot(raw) ? raw : {};
    const acct = all[String(handle || '').toLowerCase()];
    return plainCopilot(acct) ? acct : {};
  }
  async function storeUpdate(handle, fn) {
    const h = String(handle || '').toLowerCase();
    const raw = (await readLocal(COPILOT_KEY))[COPILOT_KEY];
    const all = plainCopilot(raw) ? Object.assign({}, raw) : {};
    for (const k of Object.keys(all)) if (!plainCopilot(all[k])) delete all[k];
    const acct = { handle: h, copilot: plainCopilot(all[h]) ? all[h] : {} };
    fn(acct);
    delete all[h]; all[h] = acct.copilot; // 刷新 LRU 序
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 20))) delete all[k]; // 封顶最近 20 账号
    await writeLocal({ [COPILOT_KEY]: all });
    return acct;
  }
  X.store = Object.assign(X.store || {}, { forecastHistory, spiritPauseKey, loadSpiritPause,
    nextSpiritPause, saveSpiritPause, allowsReminder, loadCopilotState, update: storeUpdate });

  /* ---- 0.1.30 content/share.js bindStyleDefault 逐字照搬（Copilot()→X.copilot、
   * root.XP.store→X.store）---- */
  X.share.bindStyleDefault = function bindStyleDefault({ button, row, field, handle, context, defaultId, label, onError, valid, moved }) {
    if (!button || !handle) return;
    const items = [...row.children];
    const current = () => items.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset[field];
    function refresh() {
      const selected = current() === defaultId;
      button.textContent = selected ? label('★ 取消默认', '★ Clear default') : label('☆ 设为默认', '☆ Set as default');
      for (const b of items) b.toggleAttribute('data-default', b.dataset[field] === defaultId);
    }
    button.onclick = async event => {
      if (!event.isTrusted || button.disabled || !valid()) return;
      const selected = current();
      if (!selected) return;
      const id = selected === defaultId ? '' : selected;
      const wasFocused = button.ownerDocument?.activeElement === button;
      button.disabled = true;
      try {
        const account = await X.store.update(handle, a => {
          if (!valid() || !X.copilot.setTemplateDefault(a, context, id)) throw Error('Invalid default');
        });
        if (!valid()) return;
        const choices = X.copilot.templateChoices(account.copilot.templateDefaults, context);
        defaultId = choices.defaultId;
        for (const t of choices.templates) row.append(items.find(b => b.dataset[field] === t.id));
        if (defaultId) row.scrollLeft = 0;
        else if (row.scrollWidth > row.clientWidth) {
          row.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest', inline:'nearest'});
        }
        refresh();
        moved?.();
      } catch {
        if (valid()) onError(label('未能保存默认风格，请重试', 'Could not save the default style. Try again.'));
      } finally {
        button.disabled = false;
        // 禁用丢焦后用户未 Tab 走（焦点在 body）才回焦，不抢别处
        if (wasFocused && button.isConnected && valid()
          && (!button.ownerDocument.activeElement || button.ownerDocument.activeElement === button.ownerDocument.body)) {
          button.focus({ preventScroll: true });
        }
      }
    };
    refresh();
    return refresh;
  };

  /* ---- 0.1.30 content/styles.js metricHelpStyles 逐字照搬（q-btn font 改
   * inherit 为原版变更）---- */
  X.metricHelpStyles = `
.q-btn {
  width: 15px; height: 15px; margin-left: 4px; padding: 0; border-radius: 50%; border: 1px solid var(--mute);
  background: transparent; color: var(--mute); font: inherit; cursor: pointer; display: inline-flex;
  align-items: center; justify-content: center; transition: color .12s, border-color .12s, background .12s;
}
.q-btn:hover, .q-btn:focus-visible { color: #fff; background: var(--blue); border-color: var(--blue); outline: none; }
.tip-layer {
  padding: 10px 12px 9px; border-radius: 12px; font-size: 12px; line-height: 1.5;
  color: #e7e9ea; background: rgba(15,20,25,.92);
  /* 第三十二轮 D：滚动期停毛玻璃（settings --xam-scroll-backdrop，静止态原值） */
  -webkit-backdrop-filter: var(--xam-scroll-backdrop, blur(14px) saturate(1.4)); backdrop-filter: var(--xam-scroll-backdrop, blur(14px) saturate(1.4));
  box-shadow: 0 10px 30px rgba(0,0,0,.25), 0 0 0 1px rgba(255,255,255,.06) inset;
}
.wrap.dark .tip-layer { color: #0f1419; background: rgba(255,255,255,.94); box-shadow: 0 10px 30px rgba(0,0,0,.45); }
.detail-formula { margin-top: 8px; padding: 6px 8px; border-radius: 8px; text-align: center; font-weight: 600; font-size: 11px; background: rgba(29,155,240,.14); color: #95d4ff; }
.wrap.dark .tip-layer .detail-formula { color: #126b9e; background: rgba(29,155,240,.09); }
.detail-step { display: grid; grid-template-columns: 16px 1fr auto; align-items: baseline; gap: 6px; margin-top: 8px; }
.detail-step em { font-size: 10px; font-style: normal; font-weight: 700; border-radius: 50%; background: rgba(128,148,164,.18); text-align: center; line-height: 16px; }
.detail-step b { font-size: 13px; text-align: right; }
.detail-step small { display: block; white-space: pre-line; opacity: .68; font-size: 11px; }
.detail-foot { margin-top: 8px; padding-top: 6px; border-top: 1px solid rgba(137,152,165,.24); font-size: 11px; line-height: 1.45; opacity: .77; }
`;

})(typeof globalThis !== 'undefined' ? globalThis : this);
