/* X助手 · 设置页逻辑
 * 读写 settings、AI 配置、账号备注、推文归档与本地数据
 */
(function () {
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const L3 = (zh, en, ja) => { try { const l = window.XAM && window.XAM.I18n && window.XAM.I18n.getLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } }; // 第二十四轮 E：i18n-core 不在本轮分区，新文案三语直写（同 background L3）
  const SET = window.XAM.settings;
  const strictNumOpt = (v) => (typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)); // 第三十七轮 E：显示/配额计数只认数字/数字串（同 background strictNumBg），true/[10]/'' 不冒充
  // v1.9.129 注册许可门控：判定全在 license-core.js，本页只查 isPro() 并给锁标引导。
  const LIC = () => window.XAM && window.XAM.License;
  const licPro = () => !!(LIC() && LIC().isPro());
  const lockMsg = (name) => (LIC() ? LIC().lockText(name) : t('🔒 该功能为 Pro 功能，请在「注册许可」分组里激活'));
  const $ = (id) => document.getElementById(id);
  /* 第九轮 D 新装首启：install 后自动打开的是本设置页，此前首屏只有
   * 设置分组、新用户不知道下一步去哪。首装标记在时显示横幅指去 X，
   * 点「知道了」清标记，老用户永不打扰。 */
  (function initFirstRunBanner() {
    try {
      chrome.storage.local.get(['xam_first_run_v1'], (res) => {
        void chrome.runtime.lastError;
        if (!res || !res.xam_first_run_v1) return;
        const bar = $('firstRunBanner');
        if (!bar) return;
        $('firstRunText').textContent = L3('👋 安装好了，默认功能已开启。下一步：打开 X 并登录，工作台和标记会自动出现在页面上；AI 功能默认用免费 X Grok，想用自己的 Key 在左侧「AI 助手」里填。',
          '👋 Installed — defaults are on. Next: open X and sign in; the workbench and badges appear automatically. AI uses free X Grok by default; bring your own key under “AI Assistant” on the left.',
          '👋 インストール完了、既定機能はオンです。次に X を開いてログインするとワークベンチとバッジが自動表示されます。AI は既定で無料 X Grok、自前キーは左の「AI アシスタント」へ。');
        $('firstRunGo').textContent = L3('打开 X →', 'Open X →', 'X を開く →');
        $('firstRunDismiss').textContent = L3('知道了', 'Got it', '了解');
        bar.hidden = false;
        $('firstRunDismiss').addEventListener('click', () => {
          bar.hidden = true;
          try { chrome.storage.local.remove(['xam_first_run_v1'], () => void chrome.runtime.lastError); } catch (e) {}
        });
      });
    } catch (e) {}
  })();

  const DATA_KEY = 'xam_data_v1';
  const META_KEY = 'xam_meta_v1';
  const AI_KEY = 'xam_ai_cfg_v1';

  /* ---------- 即时保存反馈 ---------- */
  let hintTimer = null;
  function savedFlash(now, err) {
    const el = $('saveHint');
    if (!el) return;
    el.textContent = err ? t('保存失败，请重试') : t('已保存 ✓');
    el.classList.toggle('err', !!err);
    el.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => el.classList.remove('on'), err ? 2600 : 1200);
  }
  // 第十八轮 B：本页没有 toast 函数，文章地址两处警告此前 typeof 守卫恒假、
  // 静默丢失（拒绝授权/地址非法都无反馈）；统一走 saveHint 明示，错误停留更久。
  function showOptHint(text, err) {
    const el = $('saveHint');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('err', !!err);
    el.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => el.classList.remove('on'), err ? 6000 : 2600);
  }

  /* v1.9.53：把「当前生效状态」显式写在开关旁，避免只靠开关颜色判断 */
  function setXRankState(on) {
    const el = $('xRankState');
    if (!el) return;
    el.textContent = on ? t('当前：已启用 · 右栏显示') : t('当前：已关闭 · 不发起请求');
    el.setAttribute('data-on', on ? '1' : '0');
  }
  /* 切换开关后，强制让所有已打开的 X 页面重新读取设置并挂载/移除组件。
   * 只写一个时间戳，不传输任何本机数据；内容脚本据此清缓存并重绘。 */
  function forceXRankReload() {
    try {
      chrome.storage.local.set({ xam_xrank_bust: Date.now() }, () => { void chrome.runtime.lastError; });
    } catch (e) {}
  }

  /* ---------- 通用绑定 ---------- */
  function bindToggle(id, key) {
    $(id).addEventListener('change', (e) => {
      SET.saveSettings({ [key]: e.target.checked }, savedFlash);
    });
  }
  function bindRange(id, key, outId, fmt, scale) {   // scale：显示单位与存储单位的换算（如秒->毫秒 ×1000）
    const el = $(id), out = $(outId);
    const show = (v) => { out.textContent = fmt ? fmt(v) : v; };
    el.addEventListener('input', () => show(el.value));
    el.addEventListener('change', () => {
      SET.saveSettings({ [key]: Number(el.value) * (scale || 1) }, savedFlash);
    });
    return show;
  }
  function bindSelect(id, key) {
    $(id).addEventListener('change', (e) => {
      SET.saveSettings({ [key]: e.target.value }, savedFlash);
    });
  }
  function bindNum(id, key) {
    $(id).addEventListener('change', (e) => {
      // 第十四轮 E：清空数字框时 Number('')=0 会被 norm clamp 成下限
      // （heatRise→1 全屏飙升、asPeekCooldown→5），与 popup heat 空值回默认
      // 口径不一致。空/非数字不保存，回填当前生效值。
      const raw = String(e.target.value == null ? '' : e.target.value).trim();
      if (!raw || !isFinite(Number(raw))) {
        SET.getSettings((s) => { e.target.value = s[key]; });
        return;
      }
      /* 第十七轮 E：按控件 min/max 先钳再存并回填生效值（与 popup
       * saveHeatThresholds/qRankLimit 同口径）；此前超限手输原样提交、
       * 落盘被 norm 钳掉，框里数字与生效值对不上（heat/bkScroll/
       * asPeek 均如此）。norm 的跨字段修正（hot>rise、bkMax>=bkMin）
       * 经回填 now[key] 一并显示。 */
      let n = Number(raw);
      const mn = Number(e.target.min), mx = Number(e.target.max);
      if (e.target.min !== '' && isFinite(mn)) n = Math.max(mn, n);
      if (e.target.max !== '' && isFinite(mx)) n = Math.min(mx, n);
      SET.saveSettings({ [key]: n }, (now, err) => {
        if (!err && now && now[key] != null) e.target.value = now[key];
        savedFlash(now, err);
      });
    });
  }
  function bindText(id, key) {
    $(id).addEventListener('change', (e) => {
      SET.saveSettings({ [key]: e.target.value }, savedFlash);
    });
  }

  /* ---------- 徽章预览 ---------- */
  function renderBadgePreview(s) {
    const parts = [t(s.badgeShowYesterday === false ? '发3' : '今发3 昨发5')];
    if (s.badgeShowReply) parts.push(t('评1'));
    if (s.badgeShowRt) parts.push(t('转2'));
    if (s.badgeShowFans) parts.push(t('粉12,345'));
    // v1.9.41：预览与时间线保持同一套视觉 —— 📝 前缀 + 今发蓝 / 昨发紫
    // v1.9.43：段间距也同步，避免设置页预览与真实徽章看起来不一样
    const showYst = parts[0].indexOf(t('昨发')) >= 0;
    const rest = parts.slice(1).join(' ');
    const inner = '<span class="demo-ico">📝</span>' +
      '<span class="demo-today">' + (showYst ? t('今发3') : t('发3')) + '</span>' +
      // 第三十五轮 E：t() 只包文本不包 HTML，整段作键词典查不到、英日预览残留中文
      (showYst ? ' <span class="demo-yest">' + t('昨发5') + '</span>' : '') +
      (rest ? ' <span class="demo-rest">' + rest + '</span>' : '');
    $('badgePreview').innerHTML = s.showBadge
      ? t('张三') + ' <span class="demo-badge">' + inner + t('</span> ← 时间线实际效果')
      : t('徽章已关闭，时间线不会插入任何元素');
  }

  /* ---------- 吞吐估算 ---------- */
  function renderThru(s) {
    const perMin = s.autoSync
      ? Math.round((60000 / Math.max(s.autoGap, 2000)) * s.autoParallel)
      : 0;
    $('thruV').textContent = perMin ? '≈ ' + perMin : t('0（已关闭）');
  }

  /* ---------- 填充 ---------- */
  // fill 由 onSettings 触发（别处改设置也回填）：正在输入/拖动的控件不回填
  // value，否则光标跳尾、滑杆被抢（asReplyStyle 此前已单点守卫，现统一）
  const setV = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };
  // r27b：滑杆值有焦点守卫、旁标签此前无——拖动中别处改设置标签被打回存量值与滑杆对不上（同 popup r26b）
  const setLabel = (sliderId, labelId, text) => { if (document.activeElement !== $(sliderId)) $(labelId).textContent = text; };
  function fill(s) {
    // 第二十六轮 B：语言下拉+页头高亮随 fill 同步（此前只打开时读一次，
    // 弹窗/导入改了 lang 后设置页仍显旧语言，点旧高亮还会把语言改回去）
    const effLang = ['auto', 'zh', 'en', 'ja'].indexOf(s.lang) >= 0 ? s.lang : 'auto';
    setV('langSel', effLang);
    document.querySelectorAll('#langSwitch button').forEach((b) => {
      const on = b.dataset.lang === effLang;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('showBadge').checked = s.showBadge !== false;
    $('badgeShowReply').checked = s.badgeShowReply !== false;
    $('badgeShowRt').checked = s.badgeShowRt === true;
    $('badgeShowFans').checked = s.badgeShowFans === true;
    $('badgeShowYesterday').checked = s.badgeShowYesterday !== false;
    $('panelEnabled').checked = s.panelEnabled !== false;
    $('panelDefaultTab').value = ['last', 'active', 'hot'].indexOf(s.panelDefaultTab) >= 0 ? s.panelDefaultTab : 'last';
    $('panelTabBadge').checked = s.panelTabBadge !== false;
    $('panelHeadId').checked = s.panelHeadId !== false;
    $('panelHideSelf').checked = s.panelHideSelf === true;
    ['Home', 'List', 'Profile', 'Detail'].forEach((k) => {
      $('panelScope' + k).checked = !s.panelScopes || s.panelScopes[k.toLowerCase()] !== false;
    });
    $('panelSkin').value = s.panelSkin === 'blue' ? 'blue' : 'warm';
    setV('panelOpacity', s.panelOpacity); setLabel('panelOpacity', 'panelOpacityV', s.panelOpacity + '%');
    $('panelCompact').checked = s.panelCompact === true;
    $('panelAutoCollapse').checked = s.panelAutoCollapse === true;
    if (document.activeElement !== $('panelHotkey')) $('panelHotkey').value = s.panelHotkey || '';
    setV('rankMinViews', s.rankMinViews || 0);
    $('rankRefreshSec').value = String([0, 5, 10, 30, 60].indexOf(strictNumOpt(s.rankRefreshSec)) >= 0 ? strictNumOpt(s.rankRefreshSec) : 0);
    $('panelPos').value = s.panelPos;
    $('panelTheme').value = s.panelTheme;
    $('panelEdgeHide').checked = s.panelEdgeHide !== false;
    setV('panelWidth', s.panelWidth); setLabel('panelWidth', 'panelWidthV', s.panelWidth + 'px');
    setV('listLimit', s.listLimit); setLabel('listLimit', 'listLimitV', s.listLimit);
    $('sortBy').value = s.sortBy;
    setV('selfHandle', s.selfHandle);
    $('autoSync').checked = s.autoSync !== false;
    setV('autoGap', Math.round(s.autoGap / 1000)); setLabel('autoGap', 'autoGapV', Math.round(s.autoGap / 1000));
    setV('autoParallel', s.autoParallel); setLabel('autoParallel', 'autoParallelV', s.autoParallel);
    setV('autoTTL', s.autoTTL); setLabel('autoTTL', 'autoTTLV', s.autoTTL);
    setV('autoMax', s.autoMax); setLabel('autoMax', 'autoMaxV', s.autoMax);
    $('showHeat').checked = s.showHeat !== false;
    if ($('feedViewsCount')) $('feedViewsCount').checked = s.feedViewsCount !== false && s.showViews !== false;
    if ($('feedAuthorCard')) $('feedAuthorCard').checked = s.feedAuthorCard !== false;
    if ($('profileInsights')) $('profileInsights').checked = s.profileInsights !== false;
    if ($('earnBackfill90')) $('earnBackfill90').checked = s.earnBackfill90 !== false;
    if ($('earnAutoSync')) $('earnAutoSync').checked = s.earnAutoSync !== false;
    if ($('earnSyncIntervalMin')) $('earnSyncIntervalMin').value = String([3, 5, 10, 15, 30].indexOf(strictNumOpt(s.earnSyncIntervalMin)) >= 0 ? strictNumOpt(s.earnSyncIntervalMin) : 3); // 第三十九轮 E：档位只认枚举（同 norm enumInt），true/'' 不经 || 洗成 3 冒充手选档
    if ($('rvAuto')) $('rvAuto').checked = s.replyReviewAuto !== false;
    if ($('asFront')) $('asFront').checked = s.aiSpriteFront !== false;
    if ($('asQuotes')) $('asQuotes').checked = s.aiSpriteQuotes !== false;
    if ($('asPeekFreq')) $('asPeekFreq').value = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal';
    setV('asPeekCooldown', String(isFinite(strictNumOpt(s.aiSpritePeekCooldownMin)) && strictNumOpt(s.aiSpritePeekCooldownMin) > 0 ? Math.min(1440, Math.max(5, Math.round(strictNumOpt(s.aiSpritePeekCooldownMin)))) : 45)); // 第三十九轮 E：同 norm clampInt(5,1440,45)，0/true 不经 || 显示假生效值
    setV('asPeekDailyMax', String(isFinite(strictNumOpt(s.aiSpritePeekDailyMax)) && strictNumOpt(s.aiSpritePeekDailyMax) > 0 ? Math.min(50, Math.max(1, Math.round(strictNumOpt(s.aiSpritePeekDailyMax)))) : 5)); // 第三十九轮 E：同 norm clampInt(1,50,5)
    if ($('asReplyStyle') && document.activeElement !== $('asReplyStyle')) $('asReplyStyle').value = s.aiSpriteReplyStyle || ((window.XAM && window.XAM.ReplyReviewCore && window.XAM.ReplyReviewCore.DEFAULT_REPLY_STYLE) || '');
    setV('heatRise', String(s.heatRise));
    setV('heatHot', String(s.heatHot));
    $('hideAds').checked = s.hideAds === true;
    $('onlyUnfollowed').checked = s.onlyUnfollowed === true;
    $('showNotes').checked = s.showNotes !== false;
    $('showRank').checked = s.showRank !== false;
    $('xRankEnabled').checked = s.xRankEnabled !== false;
    $('xRankSource').value = s.xRankSource || 'summary';
    setXRankState(s.xRankEnabled !== false);
    $('xRankGlobal').checked = s.xRankGlobal !== false;
    $('xRankGlobalZh').checked = s.xRankGlobalZh !== false;
    $('xRankGlobalOnlyEn').checked = s.xRankGlobalOnlyEn !== false;
    // 推文内联翻译（v1.9.56）/ 回复框中译英（v1.9.59）
    $('trEnabled').checked = s.trEnabled !== false;
    $('trReplyBtn').checked = s.trReplyBtn !== false;
    $('trWriteMode').value = s.trWriteMode === 'native' ? 'native' : 'literal';
    $('trWriteTarget').value = s.trWriteTarget || 'en';
    $('aiTone').value = s.aiTone || 'natural';
    $('aiScene').value = s.aiScene || 'native';
    renderPromptPreview();
    $('trEngine').value = s.trEngine || 'auto';
    $('trTarget').value = s.trTarget || 'zh-Hans';
    $('rankLimit').value = String(s.rankLimit);
    // 流速过滤
    const rf = s.rateFilter || {};
    $('rfOn').checked = rf.on === true;
    setV('rfShortRate', rf.shortRate); setV('rfShortAbs', rf.shortAbs);
    setV('rfLongRate', rf.longRate); setV('rfLongAbs', rf.longAbs);
    $('rfScopeHome').checked = rf.scopeHome === true; $('rfScopeList').checked = rf.scopeList === true;
    $('rfScopeProfile').checked = rf.scopeProfile === true; $('rfScopeDetail').checked = rf.scopeDetail === true;
    // 内容屏蔽
    const cf = s.contentFilter || {};
    cfRules = Array.isArray(cf.customRules) ? cf.customRules : [];
    $('cfOn').checked = cf.on === true;
    $('cfLevel').value = cf.level;
    $('cfWlFollowing').checked = cf.whitelistFollowing !== false;
    setV('cfWlHandles', (cf.whitelistHandles || []).join(', '));
    setV('cfBlHandles', (cf.blacklistHandles || []).join(', '));
    renderCfRules();
    $('mutualTracker').checked = s.mutualTracker === true; // 第三十七轮 E：默认关显示只认 true（同 popup）
    $('bookmarkFolders').checked = s.bookmarkFolders === true; // 第三十九轮 E：注释口径落到代码——默认关只认 true（此前 !! 与第三十轮注释不符，'false' 显示开）
    $('pasteKeepFormat').checked = s.pasteKeepFormat !== false;
    $('undoBtn').checked = s.undoBtn !== false;
    $('artEnabled').checked = s.artEnabled !== false;
    setV('artUrl', s.artUrl || '');
    $('artImages').checked = s.artImages !== false;
    $('artCover').checked = s.artCover !== false;
    $('copyPlainRich').checked = s.copyPlainRich === true; // 第三十七轮 E：默认关显示只认 true（同 popup）
    $('weiboForward').checked = s.weiboForward === true; // 第三十七轮 E：默认关显示只认 true（同 popup）
    $('bookmarkCount').checked = s.bookmarkCount === true; // 第三十七轮 E：默认关显示只认 true（同 popup）
    $('enterReply').checked = s.enterReply === true; // 第三十七轮 E：默认关显示只认 true（同 popup）
    $('bkNsfw').checked = s.bkNsfw === true;
    setV('bkScrollMin', s.bkScrollMin);
    setV('bkScrollMax', s.bkScrollMax);
    $('debug').checked = s.debug === true;
    // 账号情报
    $('flEnabled').checked = s.flEnabled !== false;
    $('flFollowerBadge').checked = s.flFollowerBadge !== false;
    $('flTierColors').checked = s.flTierColors !== false;
    $('flShowRatio').checked = s.flShowRatio === true;
    $('flHoverCard').checked = s.flHoverCard !== false;
    ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'].forEach((k) => {
      $('flCard-' + k).checked = !s.flCardFields || s.flCardFields[k] !== false;
    });
    $('flHistory').checked = s.flHistory !== false;
    $('flDimLowQuality').checked = s.flDimLowQuality !== false;
    $('flLayout').value = s.flLayout;
    $('flMaxTags').value = String(s.flMaxTags);
    $('flTag-relation').checked = !s.flTags || s.flTags.relation !== false;
    $('flTag-bigV').checked = !s.flTags || s.flTags.bigV !== false;
    $('flTag-farm').checked = !s.flTags || s.flTags.farm !== false;
    $('flTag-newAcct').checked = !s.flTags || s.flTags.newAcct !== false;
    $('flTag-oldAcct').checked = !s.flTags || s.flTags.oldAcct !== false;
    $('flTag-engaged').checked = !s.flTags || s.flTags.engaged !== false;
    $('flTag-lowActive').checked = !s.flTags || s.flTags.lowActive !== false;
    $('flTag-domain').checked = !s.flTags || s.flTags.domain !== false;
    setV('flCustomDomains', s.flCustomDomains || '');
    renderBadgePreview(s);
    renderThru(s);
    fillRel(s);
    renderRelStats();
  }

  SET.getSettings(fill);
  // 别处（面板开关等）改了设置时同步过来
  SET.onSettings(fill);

  // 界面语言（v1.9.127）：静态文案按当前语言替换；切换语言后刷新本页生效
  const applyLangDom = () => {
    if (!window.XAM.I18n) return;
    XAM.I18n.applyDom(document.body);
    // 第二十四轮 E：绝对化旧文案运行时修正（与 README/STORE 三组口径一致）——
    // 「所有数据仅存本机」与 AI/网站联动外发矛盾，「零额外网络请求」与
    // 热点/收益同步、巡检、自动补全等主动功能矛盾。
    const dn = $('optDataNote');
    if (dn) dn.textContent = L3('数据主要存本机，AI/网站联动按配置外发',
      'Data is mainly stored locally; AI/site sync sends only as configured',
      'データは主にローカル保存、AI／サイト連携は設定時のみ送信');
    const hw = $('optHowItWorks');
    if (hw) hw.textContent = L3(
      '时间线统计来自页面自己加载的响应，被动统计不额外请求；热点/收益同步、评论巡检、自动补全等主动功能按设置联网，可在对应分组关闭。统计按「推文 ID + 本地日期」去重，刷新、重启浏览器不丢。',
      'Timeline stats come from responses the page loads itself; passive stats make no extra requests. Active features (hot/earnings sync, reply patrol, auto-completion) go online as configured and can be turned off in their groups. Stats are deduped by post ID + local date.',
      'タイムライン統計はページ自身の応答から取得し、受動統計は追加リクエストをしません。話題／収益同期・巡回・自動補完などの能動機能は設定に応じて通信し、各グループで無効化できます。統計は投稿 ID + ローカル日付で重複排除されます。');
    document.title = t('X助手 · 设置'); // <title> 在 head，applyDom(body) 译不到
    /* html lang + date 输入框 lang 跟随界面语言，避免 yyyy/mm/日 中英混排；
       操作通知徽标是 CSS ::before，文案经 data-notice-label 注入 */
    const uiLang = { en: 'en', ja: 'ja', zh: 'zh-CN' }[XAM.I18n.getLang()] || 'zh-CN';
    document.documentElement.lang = uiLang;
    document.querySelectorAll('input[type="date"]').forEach((el) => { el.lang = uiLang; });
    document.querySelectorAll('.mut-status').forEach((el) => { el.setAttribute('data-notice-label', t('操作通知')); });
  };
  SET.getSettings(applyLangDom);
  // round12 词典懒加载：词典就绪后补跑静态翻译（就绪前 applyDom 为中文恒等）
  if (window.XAM.I18n && XAM.I18n.onReady) XAM.I18n.onReady(applyLangDom);
  const langSelEl = $('langSel');
  if (langSelEl) {
    langSelEl.addEventListener('change', () => SET.saveSettings({ lang: langSelEl.value }, (now, err) => { if (err) savedFlash(now, err); else location.reload(); }));
  }
  // 页头语言切换按钮（v1.9.127）：与「其他设置 · 语言」写同一 settings.lang，切换后刷新生效；
  // auto 时高亮按浏览器语言解析出的实际语言
  const langSwitchEl = $('langSwitch');
  if (langSwitchEl) {
    // auto 档自带高亮（对齐商店版 view.js renderSettings seg on 判定 lang===v），不再高亮解析出的实际语言
    const paintLang = (lang) => {
      const eff = ['auto', 'zh', 'en', 'ja'].indexOf(lang) >= 0 ? lang : 'auto';
      langSwitchEl.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.lang === eff;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    };
    langSwitchEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      SET.saveSettings({ lang: b.dataset.lang }, (now, err) => { if (err) savedFlash(now, err); else location.reload(); });
    }));
  }

  bindToggle('showBadge', 'showBadge');
  bindToggle('badgeShowReply', 'badgeShowReply');
  bindToggle('badgeShowRt', 'badgeShowRt');
  bindToggle('badgeShowFans', 'badgeShowFans');
  bindToggle('badgeShowYesterday', 'badgeShowYesterday');
  bindToggle('panelEnabled', 'panelEnabled');
  bindSelect('panelDefaultTab', 'panelDefaultTab');
  bindToggle('panelTabBadge', 'panelTabBadge');
  bindToggle('panelHeadId', 'panelHeadId');
  bindToggle('panelHideSelf', 'panelHideSelf');
  ['Home', 'List', 'Profile', 'Detail'].forEach((k) => {
    // 第十二轮 C：只 patch 改动的一类（settings 深合并 panelScopes），
    // 不再 getSettings 读全量再回写——旧快照回写会串掉弹窗刚改的另一类。
    $('panelScope' + k).addEventListener('change', (e) => {
      SET.saveSettings({ panelScopes: { [k.toLowerCase()]: e.target.checked } }, savedFlash);
    });
  });
  bindSelect('panelSkin', 'panelSkin');
  bindRange('panelOpacity', 'panelOpacity', 'panelOpacityV', (v) => v + '%');
  bindToggle('panelCompact', 'panelCompact');
  bindToggle('panelAutoCollapse', 'panelAutoCollapse');
  // 快捷键录制：点输入框后按组合键（需含 Ctrl/Alt/⌘ 防与 X 单键快捷键冲突），Esc/清除按钮清空
  $('panelHotkey').addEventListener('keydown', (e) => {
    if (e.key === 'Tab') return;   // 第十二轮 C：Tab 放行移焦，录制框不困住键盘用户
    e.preventDefault();
    if (e.key === 'Escape') { $('panelHotkey').value = ''; SET.saveSettings({ panelHotkey: '' }, savedFlash); $('panelHotkeyClear').focus(); return; } // 第十九轮 C：退出录制焦点落清除钮，不 blur 掉 body
    // 第二十五轮 B：macOS Option+P 的 e.key 是 'π'、美式 Shift+1 是 '!'，
    // 只认 e.key 时这类组合录不进也触发不了（死键）；e.key 非字母数字时
    // 回退物理键位 e.code（KeyP/Digit1），录制与触发同口径。AZERTY 等
    // e.key 本身是字母的布局仍以 e.key 为准，不改既有习惯。
    const key0 = String(e.key || '').toLowerCase();
    const codeM = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(String(e.code || ''));
    const key = /^[a-z0-9]$/.test(key0) ? key0 : (codeM ? (codeM[1] || codeM[2]).toLowerCase() : '');
    if (!key) return;
    if (!e.ctrlKey && !e.altKey && !e.metaKey) return;
    const parts = [];
    if (e.ctrlKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.metaKey) parts.push('meta');
    if (e.shiftKey) parts.push('shift');
    parts.push(key);
    $('panelHotkey').value = parts.join('+');
    SET.saveSettings({ panelHotkey: parts.join('+') }, savedFlash);
    $('panelHotkeyClear').focus();
  });
  $('panelHotkeyClear').addEventListener('click', () => {
    $('panelHotkey').value = '';
    SET.saveSettings({ panelHotkey: '' }, savedFlash);
  });
  bindNum('rankMinViews', 'rankMinViews');
  bindNum('rankRefreshSec', 'rankRefreshSec');
  bindToggle('autoSync', 'autoSync');
  bindToggle('showHeat', 'showHeat');
  if ($('feedViewsCount')) $('feedViewsCount').addEventListener('change', (e) => {
    SET.saveSettings({ feedViewsCount: e.target.checked, showViews: e.target.checked }, savedFlash);
  });
  bindToggle('feedAuthorCard', 'feedAuthorCard');
  bindToggle('profileInsights', 'profileInsights');
  bindToggle('earnBackfill90', 'earnBackfill90');
  bindToggle('earnAutoSync', 'earnAutoSync');
  bindNum('earnSyncIntervalMin', 'earnSyncIntervalMin');
  bindToggle('rvAuto', 'replyReviewAuto');
  bindToggle('asFront', 'aiSpriteFront');
  bindToggle('asQuotes', 'aiSpriteQuotes');
  bindSelect('asPeekFreq', 'aiSpritePeekFreq');
  bindNum('asPeekCooldown', 'aiSpritePeekCooldownMin');
  bindNum('asPeekDailyMax', 'aiSpritePeekDailyMax');
  bindText('asReplyStyle', 'aiSpriteReplyStyle');
  if ($('asReplyStyleReset')) $('asReplyStyleReset').addEventListener('click', () => {
    const d = (window.XAM && window.XAM.ReplyReviewCore && window.XAM.ReplyReviewCore.DEFAULT_REPLY_STYLE) || '';
    if ($('asReplyStyle')) $('asReplyStyle').value = d;
    SET.saveSettings({ aiSpriteReplyStyle: '' }, savedFlash); // 第三十三轮 E：恢复默认存空串（fill 显示默认模板），不把当前默认文本冻成显式模板
  });
  bindNum('heatRise', 'heatRise');
  bindNum('heatHot', 'heatHot');
  bindToggle('hideAds', 'hideAds');
  bindToggle('onlyUnfollowed', 'onlyUnfollowed');
  bindToggle('showNotes', 'showNotes');
  bindToggle('showRank', 'showRank');
  // 推文内联翻译（v1.9.56）：开关 / 引擎 / 目标语言都是即时保存，内容脚本监听 settings 变更后自会重绘
  bindToggle('trEnabled', 'trEnabled');
  bindToggle('trReplyBtn', 'trReplyBtn');   // v1.9.59：输入框翻译按钮
  bindSelect('trWriteMode', 'trWriteMode'); // v1.9.149：直译 / 母语化
  bindSelect('trWriteTarget', 'trWriteTarget');
  bindSelect('aiTone', 'aiTone');   // v1.9.150：母语化语气预设
  bindSelect('aiScene', 'aiScene'); // v1.9.150：发推场景预设（母语化/文案优化共用）

  /* 提示词只读可见（v1.9.150，免费）：展示 prompt-core 拼出的全文，
   * 随目标语言/语气/场景/风格备注实时变化，所见即所发。 */
  function renderPromptPreview() {
    const P = window.XAM && window.XAM.prompt;
    const nEl = $('promptNative'), oEl = $('promptOptimize');
    if (!P || !nEl || !oEl) return;
    const notes = ($('aiNotes') && $('aiNotes').value.trim()) || '';
    nEl.value = P.nativeSystem({
      target: $('trWriteTarget').value || 'en',
      tone: $('aiTone').value || 'natural',
      scene: $('aiScene').value || 'native',
      notes: notes
    });
    oEl.value = P.optimizeSystem({ scene: $('aiScene').value || 'native', notes: notes });
  }
  ['trWriteTarget', 'aiTone', 'aiScene'].forEach((id) => {
    $(id).addEventListener('change', renderPromptPreview);
  });
  $('aiNotes').addEventListener('input', renderPromptPreview);
  bindSelect('trEngine', 'trEngine');
  bindSelect('trTarget', 'trTarget');
  // 总开关不用通用绑定：切换后立刻更新状态文字，并广播强制重载已打开的 X 页面
  $('xRankEnabled').addEventListener('change', (e) => {
    const on = e.target.checked;
    setXRankState(on);
    SET.saveSettings({ xRankEnabled: on }, (now, err) => {
      savedFlash(now, err);
      if (!err) forceXRankReload(); else setXRankState(!on);
    });
    // 第十八轮 B：榜单两域名在 host_permissions，用户在扩展详情撤销站点访问后
    // 后台只报「请在设置页重新开启 X 榜单」，而开关此前从不申请权限、重开也
    // 恢复不了（死循环）。开启手势内同步申请（已授权不弹窗，同网站联动口径）；
    // 拒绝则状态行如实改警告，不假装已启用可显示。
    if (on) requestOriginPerm(['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*'], (granted) => {
      if (granted) return;
      const el = $('xRankState');
      if (el) { el.textContent = t('当前：已开启但未授予榜单站点访问，榜单不会更新；关开一次并允许站点访问即可'); el.setAttribute('data-on', '0'); }
      showOptHint(t('未授予榜单站点访问权限，X 榜单不会更新'), true);
    });
  });
  bindSelect('xRankSource', 'xRankSource');
  bindToggle('xRankGlobal', 'xRankGlobal');
  bindToggle('xRankGlobalZh', 'xRankGlobalZh');
  bindToggle('xRankGlobalOnlyEn', 'xRankGlobalOnlyEn');
  // 清空榜单缓存：后台删缓存 + 写一个 bust 时间戳，让已打开的 X 页面立即重载
  $('xRankClear').addEventListener('click', () => {
    const b = $('xRankClear');
    const wasFocused = document.activeElement === b;
    b.disabled = true;
    chrome.runtime.sendMessage({ type: 'xam_xrank_clear_cache' }, () => {
      void chrome.runtime.lastError;
      chrome.storage.local.set({ xam_xrank_bust: Date.now() }, () => {
        const err = chrome.runtime && chrome.runtime.lastError;
        b.disabled = false;
        if (wasFocused && (!document.activeElement || document.activeElement === document.body)) b.focus({ preventScroll: true });
        if (err) { savedFlash(null, err.message || err); return; }
        b.textContent = t('已清空 ✓');
        savedFlash();
        setTimeout(() => { b.textContent = t('清空并重载'); }, 1600);
      });
    });
  });
  // 四角位置重新生效：同时清掉页面里拖出来的自由位置与贴边记忆
  bindSelect('rankLimit', 'rankLimit');
  bindToggle('mutualTracker', 'mutualTracker');
  bindToggle('bookmarkFolders', 'bookmarkFolders');
  bindToggle('pasteKeepFormat', 'pasteKeepFormat');
  bindToggle('undoBtn', 'undoBtn');   // v1.9.106：发帖框「撤销上一步」按钮
  bindToggle('artEnabled', 'artEnabled');   // v1.9.108：文章导入
  bindToggle('artImages', 'artImages');
  bindToggle('artCover', 'artCover');
  bindToggle('copyPlainRich', 'copyPlainRich');
  bindToggle('weiboForward', 'weiboForward');
  bindToggle('bookmarkCount', 'bookmarkCount');
  bindToggle('enterReply', 'enterReply');
  // 推文归档收集 + 自动显示敏感内容
  bindToggle('bkNsfw', 'bkNsfw');
  bindNum('bkScrollMin', 'bkScrollMin');
  bindNum('bkScrollMax', 'bkScrollMax');
  bindToggle('debug', 'debug');
  // 第三十二轮 E：与 rankPos 同口径——设置页选四角清拖动记忆，否则自由位置
  // 仍盖住新选四角、看起来选了没生效（README 榜单条同述）
  $('panelPos').addEventListener('change', (e) => {
    // 整合面板位置只有一个入口（两页签共用）；rankPos 一并写保旧口径，回退旧版不跳位
    SET.saveSettings({ panelPos: e.target.value, panelPosFree: null, panelHiddenEdge: null, rankPos: e.target.value, rankPosFree: null, rankHiddenEdge: null }, savedFlash);
  });
  bindSelect('panelTheme', 'panelTheme');
  bindToggle('panelEdgeHide', 'panelEdgeHide');
  bindSelect('sortBy', 'sortBy');
  bindRange('panelWidth', 'panelWidth', 'panelWidthV', (v) => v + 'px');
  bindRange('listLimit', 'listLimit', 'listLimitV');
  bindRange('autoGap', 'autoGap', 'autoGapV', null, 1000);   // v1.9.110：滑杆是秒、存储是毫秒——旧版漏了 ×1000，存进去恒被 norm 夹成 2000ms，设置形同虚设
  bindRange('autoParallel', 'autoParallel', 'autoParallelV');
  bindRange('autoTTL', 'autoTTL', 'autoTTLV');
  bindRange('autoMax', 'autoMax', 'autoMaxV');

  /* ---------- 账号情报 ---------- */
  bindToggle('flEnabled', 'flEnabled');          // 总开关
  bindToggle('flFollowerBadge', 'flFollowerBadge');
  bindToggle('flTierColors', 'flTierColors');
  bindToggle('flShowRatio', 'flShowRatio');
  bindToggle('flHoverCard', 'flHoverCard');
  ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'].forEach((k) =>
    $('flCard-' + k).addEventListener('change', (e) => SET.saveSettings({ flCardFields: { [k]: e.target.checked } }, savedFlash)));
  bindToggle('flHistory', 'flHistory');
  bindToggle('flDimLowQuality', 'flDimLowQuality');
  bindSelect('flLayout', 'flLayout');
  bindSelect('flMaxTags', 'flMaxTags');
  ['relation', 'bigV', 'farm', 'newAcct', 'oldAcct', 'engaged', 'lowActive', 'domain'].forEach((k) =>
    $('flTag-' + k).addEventListener('change', (e) => SET.saveSettings({ flTags: { [k]: e.target.checked } }, savedFlash)));
  // 自定义方向词典：多行文本，400ms 防抖保存，避免每个字符触发一次写入
  let flCustomTimer = null;
  $('flCustomDomains').addEventListener('input', (e) => {
    const v = e.target.value;
    clearTimeout(flCustomTimer);
    flCustomTimer = setTimeout(() => SET.saveSettings({ flCustomDomains: v }, savedFlash), 400);
  });

  /* ---------- 流速过滤（rateFilter 整组提交） ---------- */
  function rfRead() {
    const num = (v, def) => {
      const n = Number(String(v == null ? '' : v).trim()); // 第三十四轮 E：全串解析（同 settings strictNum），1e6 不洗成 1；空串 Number=0 须回默认
      if (String(v == null ? '' : v).trim() === '') return def;
      // 第十六轮 E：上限与 settings norm rfInt/popup rfNum 同钳 1e6；
      // 此前手输超限值原样提交、落盘被 norm 钳掉，框里数字与生效值对不上
      return (isFinite(n) && n >= 0) ? Math.min(1000000, Math.round(n)) : def;
    };
    return {
      on: $('rfOn').checked,
      shortRate: num($('rfShortRate').value, 1000), shortAbs: num($('rfShortAbs').value, 10000),
      longRate: num($('rfLongRate').value, 1000), longAbs: num($('rfLongAbs').value, 10000),
      scopeHome: $('rfScopeHome').checked, scopeList: $('rfScopeList').checked,
      scopeProfile: $('rfScopeProfile').checked, scopeDetail: $('rfScopeDetail').checked,
    };
  }
  ['rfOn', 'rfScopeHome', 'rfScopeList', 'rfScopeProfile', 'rfScopeDetail'].forEach((id) => {
    $(id).addEventListener('change', () => SET.saveSettings({ rateFilter: rfRead() }, savedFlash));
  });
  ['rfShortRate', 'rfShortAbs', 'rfLongRate', 'rfLongAbs'].forEach((id) => {
    $(id).addEventListener('change', () => {
      // 第二十一轮 E：回填钳制后生效值（与 popup saveRfThresholds 同口径）；
      // 此前超限/空值落盘已钳、框里仍显示手输值，fill 又守卫焦点不回填
      const rf = rfRead();
      $('rfShortRate').value = rf.shortRate; $('rfShortAbs').value = rf.shortAbs;
      $('rfLongRate').value = rf.longRate; $('rfLongAbs').value = rf.longAbs;
      SET.saveSettings({ rateFilter: rf }, savedFlash);
    });
  });
  $('rfReset').addEventListener('click', () => SET.saveSettings({ rateFilter: SET.DEFAULTS.rateFilter }, savedFlash));

  /* ---------- 内容屏蔽 ---------- */
  let cfRules = [];
  // 第十六/十九轮 E：白/黑名单与 popup parseHandles/settings norm cfList
  // 同口径归一——主页 URL 剥成 handle（原版 benchmarks.normalizeHandle）、
  // 剥 @、小写、只留合法 handle、去重、封顶 200；此前粘贴主页 URL 在
  // 设置页/弹窗被整串丢弃（导入通道却能认），名单静默少人
  function cfParseHandles(v) {
    const out = [];
    String(v || '').split(/[\n,，\s]+/).forEach((s) => {
      const h = s.trim().replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '')
        .split(/[/?#]/)[0].replace(/^@+/, '').trim().toLowerCase(); // 第二十八轮 E：同 settings cfList，只剥首部 @
      if (/^[a-z0-9_]{1,15}$/.test(h) && out.indexOf(h) < 0 && out.length < 200) out.push(h);
    });
    return out;
  }
  function cfReadBase() {
    return {
      on: $('cfOn').checked,
      level: $('cfLevel').value,
      whitelistFollowing: $('cfWlFollowing').checked,
      whitelistHandles: cfParseHandles($('cfWlHandles').value),
      blacklistHandles: cfParseHandles($('cfBlHandles').value),
      customRules: cfRules,
    };
  }
  ['cfOn', 'cfLevel', 'cfWlFollowing', 'cfWlHandles', 'cfBlHandles'].forEach((id) => {
    $(id).addEventListener('change', () => SET.saveSettings({ contentFilter: cfReadBase() }, savedFlash));
  });
  let lastCfRulesSig = null; // r27b：同 popup r26b，fill 每次重建丢删除钮焦点；规则/语言真变才重建
  function renderCfRules() {
    const sig = JSON.stringify(cfRules) + '|' + document.documentElement.lang;
    if (sig === lastCfRulesSig) return;
    lastCfRulesSig = sig;
    const box = $('cfRuleList');
    box.textContent = '';
    const sevName = { high: t('高'), medium: t('中'), block: t('必屏蔽'), low: t('低') };
    const typeName = { keyword: t('关键词'), regex: t('正则'), domain: t('域名'), 'short-symbol': t('短符号') };
    const fieldName = { content: t('内容'), name: t('昵称'), screen_name: t('用户名'), bio: t('简介'), url: t('链接') };
    cfRules.forEach((r, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:11.5px;padding:3px 8px;border-radius:8px;background:rgba(127,127,127,.08)';
      const desc = document.createElement('span');
      desc.style.cssText = 'flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      desc.textContent = '[' + (sevName[r.severity] || r.severity) + '] ' + (typeName[r.type] || r.type) +
        ' · ' + (fieldName[r.field] || r.field) + ' · ' + r.value;
      row.title = r.value;
      const del = document.createElement('button');
      del.className = 'btn';
      del.textContent = t('删除');
      del.style.cssText = 'flex:0 0 auto;font-size:11px;padding:2px 10px';
      del.addEventListener('click', () => {
        cfRules = cfRules.filter((_, j) => j !== i);
        SET.saveSettings({ contentFilter: cfReadBase() }, savedFlash);
        renderCfRules();
      });
      row.appendChild(desc);
      row.appendChild(del);
      box.appendChild(row);
    });
    if (!cfRules.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:11px;opacity:.5';
      empty.textContent = t('暂无自定义规则');
      box.appendChild(empty);
    }
  }
  $('cfRuleAdd').addEventListener('click', () => {
    const value = $('cfRuleValue').value.trim();
    if (!value) return;
    if ($('cfRuleType').value === 'regex') {
      try { new RegExp(value, 'iu'); } catch (e) { alert(t('正则表达式无效：') + e.message); return; }
      // 第二十四轮 E：与 settings norm 同拒灾难回溯形状（量化组内含
      // 交替/量词）；此前添加成功、落盘被 norm 静默丢弃，列表与生效对不上
      if (/\([^)]*(?:[+*]|\|)[^)]*\)(?:[+*]|\{\d+,?\d*\})/.test(value) ||
          (/\(\?[:=!]/.test(value) && value.length > 120)) { alert(t('正则表达式无效：') + value); return; }
    }
    // 第十五轮 E：上限 100 与 settings norm/popup 同口径；此前 slice 误加在
    // 单元素新数组上，本地 cfRules 可超 100 条渲染、落盘却被 norm 截断对不上
    if (cfRules.length >= 100) return;
    cfRules = cfRules.concat([{
      id: 'c' + Date.now(),
      type: $('cfRuleType').value,
      field: $('cfRuleField').value,
      severity: $('cfRuleSeverity').value,
      value: value,
    }]);
    $('cfRuleValue').value = '';
    SET.saveSettings({ contentFilter: cfReadBase() }, savedFlash);
    renderCfRules();
  });

  // chips 变化时刷新预览
  ['badgeShowYesterday', 'badgeShowReply', 'badgeShowRt', 'badgeShowFans', 'showBadge'].forEach((id) => {
    $(id).addEventListener('change', () => SET.getSettings(renderBadgePreview));
  });
  ['autoGap', 'autoParallel', 'autoSync'].forEach((id) => {
    $(id).addEventListener('change', () => SET.getSettings(renderThru));
  });

  // 本人账号：失焦或回车保存
  const selfInput = $('selfHandle');
  const saveSelf = () => {
    // 与 settings.normSettings 同口径：主页 URL 形式剥成 handle（商店版 benchmarks.normalizeHandle）
    const v = selfInput.value.trim().replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '').split(/[/?#]/)[0].replace(/^@+/, '');
    SET.saveSettings({ selfHandle: v }, (now, err) => {
      if (!err) selfInput.value = (now && now.selfHandle) || ''; // 回填 norm 后值（非法整串作废，同原版 normalizeHandle）
      savedFlash(now, err);
    });
  };
  selfInput.addEventListener('blur', saveSelf);
  selfInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); selfInput.blur(); } });

  // 可选域名权限统一申请：AI/文章域名为 optional_host_permissions（网站联动 xhelper 另在 host_permissions，申请时已授权不弹窗），
  // 必须在用户手势（点击保存/测试/配对/同步）内同步调用 request；已授权时浏览器不弹窗直接放行。
  function requestOriginPerm(pattern, cb) {
    // 第十八轮 B：空 pattern（地址拼不出合法 pattern）/permissions API 缺失
    // 此前 cb(true) 假报已授权，保存后才静默失败；改如实报未授权走降级提示。
    // pattern 可为数组（榜单两域名一次申请）。
    const origins = (Array.isArray(pattern) ? pattern : [pattern]).filter(Boolean);
    if (!origins.length || !chrome.permissions || !chrome.permissions.request) { cb(false); return; }
    try {
      chrome.permissions.request({ origins: origins }, (granted) => {
        cb(!chrome.runtime.lastError && !!granted);
      });
    } catch (e) { cb(false); } // 第五轮 C：request 同步抛错（非法 pattern 等）此前假报已授权，保存后 AI/导入才静默失败；改报未授权走既有降级提示
  }

  // 文章导入（v1.9.108）：默认地址失焦/回车保存；非内置站点同步申请域名权限（与 AI 自定义端点同口径）
  /* ART-PERM-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  function artOriginOf(url) {
    try { return new URL(String(url || '')).origin; } catch (e) { return ''; }
  }
  // xarticle 与其余站点同为可选权限，保存时都要申请（已授权不弹窗）
  function artNeedsExtraPerm(url) {
    return !!artOriginOf(url);
  }
  function artPermPattern(url) {
    // 第五轮 C：match pattern 不许带端口（无端口即匹配任意端口）；此前
    // origin 直拼 https://host:8443/* 为非法 pattern，request 必失败，
    // 带端口的文章站永远申请不到权限（同 background hasHostPerm 口径）。
    try { const u = new URL(String(url || '')); return (u.hostname && u.hostname.indexOf('*') < 0) ? u.protocol + '//' + u.hostname + '/*' : ''; } catch (e) { return ''; } // 第十八轮 B：通配主机不拼 pattern（防申请子域全域）
  }
  /* ART-PERM-PURE-END */
  function requestArtOrigin(url, cb) {
    if (!artNeedsExtraPerm(url)) { cb(true); return; }
    requestOriginPerm(artPermPattern(url), cb);
  }
  const artUrlInput = $('artUrl');
  let artBlurSuppress = false; // 回车已保存+申请权限，随后 blur 不再重复保存
  const saveArtUrl = (askPerm) => {
    const v = artUrlInput.value.trim();
    // 第二十四轮 E：与 settings norm artUrl 同为 URL 实解析（带凭据/超 500/
    // 含空格无主机名当场提示，不再静默回默认或落盘必失败地址）
    let artOk = !v;
    if (v && v.length <= 500) {
      try {
        const pu = new URL(v);
        const ph = pu.hostname.toLowerCase();
        artOk = !pu.username && !pu.password && !!ph &&
          (pu.protocol === 'https:' || (pu.protocol === 'http:' && (ph === 'localhost' || ph === '127.0.0.1')));
      } catch (e) { artOk = false; }
    }
    if (!artOk) { artUrlInput.value = v; showOptHint(t('文章地址须为 https（本地调试可用 localhost）'), true); return; }
    const doSave = () => SET.saveSettings({ artUrl: v }, (now, err) => { if (!err) artUrlInput.value = (now && now.artUrl) || v; savedFlash(now, err); }); // 第十五轮 E：回填 norm 后值，空/带凭据/超长被拒回默认时不再显示未落盘的原值
    if (!askPerm) { doSave(); return; }
    requestArtOrigin(v, (granted) => { doSave(); if (!granted) showOptHint(t('未授予该域名权限，导入时会失败；可在扩展详情的「站点访问」里补开'), true); });
  };
  artUrlInput.addEventListener('blur', () => { if (artBlurSuppress) { artBlurSuppress = false; return; } saveArtUrl(false); });
  // 第十四轮 E：回车是用户手势，与「保存」按钮同口径申请域名权限；
  // 此前回车只 blur 保存不申请，自定义站点导入时才报无权限
  artUrlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); artBlurSuppress = true; saveArtUrl(true); artUrlInput.blur(); } });
  // v1.9.118：显式「保存」按钮（与失焦/回车保存同一逻辑），不用再猜有没有存上
  const artUrlSaveBtn = $('artUrlSave');
  if (artUrlSaveBtn) artUrlSaveBtn.addEventListener('click', () => { saveArtUrl(true); });

  /* ---------- AI 配置 ---------- */
  /* AI-PERM-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  // 与 manifest.optional_host_permissions 里 9 家 AI 服务商逐一对应（openrouter 对齐商店版 0.1.26 manifest optional_host_permissions）；保存/测试时申请授权
  const AI_FIXED_ORIGINS = [
    'https://api.deepseek.com', 'https://api.openai.com', 'https://openrouter.ai',
    'https://api.moonshot.cn', 'https://api.moonshot.ai',
    'https://open.bigmodel.cn', 'https://api.siliconflow.cn',
    'https://dashscope.aliyuncs.com', 'https://api.lkeap.cloud.tencent.com'
  ];
  function aiOriginOf(base) {
    try { return new URL(String(base || '')).origin; } catch (e) { return ''; }
  }
  // 9 家预置与自定义端点同为可选权限，保存/测试时都要申请（已授权不弹窗）
  function aiNeedsExtraPerm(base) {
    return !!aiOriginOf(base);
  }
  function aiPermPattern(base) {
    // 第五轮 C：同 artPermPattern 去端口——Ollama 预设 http://localhost:11434
    // 此前拼出非法 pattern http://localhost:11434/*，保存必报未授权，
    // 而 manifest 预置的是 http://localhost/*（任意端口）。
    try { const u = new URL(String(base || '')); return (u.hostname && u.hostname.indexOf('*') < 0) ? u.protocol + '//' + u.hostname + '/*' : ''; } catch (e) { return ''; } // 第十八轮 B：同 artPermPattern 通配主机不拼 pattern
  }
  /* AI-PERM-PURE-END */

  function loadAi() {
    chrome.storage.local.get([AI_KEY], (res) => {
      const c = (res && res[AI_KEY]) || {};
      // 第三十二轮 E：非字符串脏值不 String() 洗进输入框（[object Object]）
      $('aiBase').value = (typeof c.base === 'string' && c.base) || 'https://api.deepseek.com';
      $('aiKey').value = typeof c.key === 'string' ? c.key : '';
      $('aiModel').value = (typeof c.model === 'string' && c.model) || 'deepseek-flash';
      $('aiNotes').value = typeof c.notes === 'string' ? c.notes : '';
      if (typeof renderPromptPreview === 'function') renderPromptPreview();
    });
  }
  loadAi();

  // 服务商预设：只填输入框，仍需点「保存」才生效
  const AI_PRESETS = {
    deepseek: { base: 'https://api.deepseek.com', model: 'deepseek-flash' },
    openai: { base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    openrouter: { base: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
    moonshot: { base: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    ollama: { base: 'http://localhost:11434/v1', model: 'llama3.1' }
  };
  $('aiPreset').addEventListener('change', (e) => {
    const p = AI_PRESETS[e.target.value];
    if (!p) return;
    $('aiBase').value = p.base;
    $('aiModel').value = p.model;
    $('aiTestOut').textContent = t('已填入 ') + p.base + ' / ' + p.model + t('，记得点「保存」');
  });

  // AI 端点（9 个预置服务商域名，见 manifest optional_host_permissions）需在用户手势内同步申请可选域名权限。
  const aiPermHint = t(' · ⚠ 未授予该域名权限，AI 请求会被拦截；可在扩展详情的「站点访问」里补开');
  function requestAiOrigin(base, cb) {
    if (!aiNeedsExtraPerm(base)) { cb(true); return; }
    requestOriginPerm(aiPermPattern(base), cb);
  }

  $('aiSave').addEventListener('click', () => {
    const nb = normalizeAiBase($('aiBase').value);
    if (!nb || !nb.base) { $('aiTestOut').textContent = t('AI 接口地址不能为空，请填写 https 地址后再保存'); return; } // 空地址会把 Key 发给默认厂商，拒绝保存
    const cfg = {
      base: nb.base,
      key: $('aiKey').value.trim().slice(0, 500), // 与导入 normalizeImportAi 同封顶（500/200）
      model: $('aiModel').value.trim().slice(0, 200) || 'deepseek-flash',
      // 对齐商店版 0.1.26 src/core/store.js sanitizeSettings copilotPersona：
      // CRLF 归一 + trim + 2000 字封顶（导入通道同口径，此前保存不封顶）
      notes: $('aiNotes').value.replace(/\r\n?/g, '\n').trim().slice(0, 2000)
    };
    requestAiOrigin(cfg.base, (granted) => {
      chrome.storage.local.set({ [AI_KEY]: cfg }, () => {
        if (chrome.runtime.lastError) { $('aiTestOut').textContent = t('保存失败，请重试'); return; }
        savedFlash();
        $('aiTestOut').textContent = t('已保存 ✓') +
          (cfg.key || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(cfg.base) ? '' : t('（尚未填 Key，AI 草稿不可用）')) + // 第二十一轮 E：回环 Ollama 无 Key 可用，不误报不可用
          (granted ? '' : aiPermHint);
      });
    });
  });

  $('aiTest').addEventListener('click', () => {
    // 与保存同口径先 normalizeAiBase：此前空地址直达后台 testLLM 默认 DeepSeek，
    // 拿用户 Key 去测没填的厂商；http 非回环/带账号查询串也照样发
    const nb = normalizeAiBase($('aiBase').value);
    const key = $('aiKey').value.trim().slice(0, 500); // 第二十三轮 E：与保存/导入同封顶 500，此前测试通道原样发送超长 Key
    const out = $('aiTestOut');
    if (!nb || !nb.base) { out.textContent = t('AI 接口地址不能为空，请填写 https 地址后再保存'); return; }
    const base = nb.base;
    if (!key && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(base)) { out.textContent = t('请先填 API Key'); return; } // 第二十四轮 E：回环锚定主机名（此前子串匹配放行 localhost.evil.com 无 Key 测试）+ 补 [::1] 与保存/background 同口径
    requestAiOrigin(base, (granted) => {
      if (!granted) { out.textContent = t('✗ 请先允许访问 ') + aiOriginOf(base); return; }
      out.textContent = t('测试中…');
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai_test', base: base, key: key }, (res) => {
          if (chrome.runtime.lastError || !res) {
            out.textContent = t('无法连接后台服务，请重载扩展后重试');
            return;
          }
          if (!res.ok) { out.textContent = '✗ ' + (res.error || t('校验失败')); return; }
          const list = Array.isArray(res.models) ? res.models : [];
          out.textContent = t('✓ Key 有效 · 可用模型：') + (list.slice(0, 8).join('、') || t('（接口未返回列表，按你填的模型名使用）'));
        });
      } catch (e) {
        out.textContent = t('无法连接后台服务');
      }
    });
  });

  /* ---------- 互关标记 ---------- */
  const REL_KEYS = ['mutual', 'nofb', 'followme', 'none', 'self', 'partial', 'unknown'];
  function fillRel(s) {
    $('relEnabled').checked = s.relEnabled !== false;
    Array.prototype.forEach.call(document.querySelectorAll('#relPos button'), (b) => {
      b.classList.toggle('on', b.dataset.v === s.relPos);
    });
    REL_KEYS.forEach((k) => {
      const it = (s.relItems && s.relItems[k]) || { on: true, color: '#888888' }; // 第三十九轮 E：relItems 缺失不抛错（同 popup renderRows）
      const colorEl = document.querySelector('.rel-color[data-c="' + k + '"]');
      if (document.activeElement !== colorEl) colorEl.value = it.color; // r27b：取色中不回填（同 popup r26b）
      document.querySelector('.rel-on[data-c="' + k + '"]').checked = it.on !== false; // 第三十九轮 E：默认开只认非 false（同 normBool 回默认）
      document.querySelector('.rel-dot[data-c="' + k + '"]').style.background = it.color;
    });
  }
  $('relEnabled').addEventListener('change', (e) => SET.saveSettings({ relEnabled: e.target.checked }, savedFlash));
  Array.prototype.forEach.call(document.querySelectorAll('#relPos button'), (b) => {
    b.addEventListener('click', () => SET.saveSettings({ relPos: b.dataset.v }, savedFlash));
  });
  REL_KEYS.forEach((k) => {
    document.querySelector('.rel-color[data-c="' + k + '"]').addEventListener('change', (e) => {
      SET.saveSettings({ relItems: { [k]: { color: e.target.value } } }, savedFlash);
      document.querySelector('.rel-dot[data-c="' + k + '"]').style.background = e.target.value;
    });
    document.querySelector('.rel-on[data-c="' + k + '"]').addEventListener('change', (e) => {
      SET.saveSettings({ relItems: { [k]: { on: e.target.checked } } }, savedFlash);
    });
  });

  // 已识别计数：meta.rel 为权威源（跨天累计），authors[].rel 兜底
  function renderRelStats() {
    chrome.storage.local.get([META_KEY, 'xam_rel_v1', DATA_KEY], (res) => {
      const d = res && res[DATA_KEY];
      const relMap = Object.assign(
        {},
        (d && d.authors) ? authorsRel(d.authors) : {},
        (res && (res.xam_rel_v1 || (res[META_KEY] && res[META_KEY].rel))) || {}
      );
      const c = { mutual: 0, nofb: 0, followme: 0, none: 0, partial: 0 };
      let known = 0;
      for (const h in relMap) {
        const r = relMap[h];
        if (!r) continue;
        const hasF = typeof r.f === 'boolean', hasFb = typeof r.fb === 'boolean';
        if (!hasF && !hasFb) continue;   // 两侧都缺：显示「未识别」，不计入已识别
        known++;
        if (!hasF || !hasFb) { c.partial++; continue; }
        if (r.f === true && r.fb === true) c.mutual++;
        else if (r.f === true) c.nofb++;
        else if (r.fb === true) c.followme++;
        else c.none++;
      }
      if (!known) { $('relStats').textContent = t('已识别：暂无数据 · 刷几屏时间线后自动积累'); return; }
      $('relStats').innerHTML = t('已识别：互关 <b>') + c.mutual + t('</b> · 未回关 <b>') + c.nofb +
        t('</b> · 关注我 <b>') + c.followme + t('</b> · 无关注 <b>') + c.none +
        t('</b> · 部分已知 <b>') + c.partial + '</b>';
    });
  }

  function authorsRel(authors) {
    const out = {};
    for (const h in authors) {
      if (authors[h] && authors[h].rel) out[h] = authors[h].rel;
    }
    return out;
  }

  /* ---------- 账号备注（独立存储 META_KEY.notes，与内容脚本读-合并-写共存） ---------- */
  let metaNotes = {};
  // 与 content.js 同口径归一：'@Handle'/大小写键、纯字符串旧值都认
  function normalizeNotes(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const k in raw) {
      const h = String(k || '').trim().replace(/^@+/, '').toLowerCase();
      // 第十六轮 E：与导入 normalizeImportNotes/noteAdd 同口径——非法
      // handle 整串丢弃、备注 500 字封顶；此前存量脏键原样渲染，
      // 下一次整包替换又把脏数据写回
      if (!/^[a-z0-9_]{1,15}$/.test(h)) continue;
      const v = raw[k];
      if (typeof v === 'string') { if (v.trim()) out[h] = { t: v.trim().slice(0, 500), c: '#1d9bf0' }; continue; }
      if (!v || typeof v !== 'object') continue;
      // 第三十一轮 E：同 background replaceMeta，备注文本只认字符串，
      // 对象型 t 不再洗成 '[object Object]' 备注
      const txt = (typeof v.t === 'string' ? v.t : typeof v.text === 'string' ? v.text
        : typeof v.note === 'string' ? v.note : '').trim().slice(0, 500);
      if (txt) out[h] = { t: txt, c: /^#[0-9a-fA-F]{6}$/.test(v.c || '') ? v.c : '#1d9bf0' };
    }
    return out;
  }

  function updateMeta(patch, cb, reviveNotes) {
    // v1.9.68 修订：改走后台 writeChain 串行写（xam_meta_replace）。
    // 旧实现在设置页本地 get→set 整包覆盖，与内容脚本 xam_meta_merge 并发时会吞掉
    // 同步页/其他标签页刚写入的 rel/heat/media。删除备注依赖「整包替换」语义，
    // 不能直接用并集合并的 xam_meta_merge，后台另开一条同样排队的替换通道。
    const done = (err) => {
      if (err) { if (cb) cb(null, err); return; }
      chrome.storage.local.get([META_KEY], (res) => {
        const getErr = chrome.runtime && chrome.runtime.lastError;
        if (getErr) { if (cb) cb(null, String(getErr.message || getErr)); return; }
        const next = (res && res[META_KEY]) || {};
        if (cb) cb(next, null);
      });
    };
    try {
      chrome.runtime.sendMessage({ type: 'xam_meta_replace', meta: patch || {}, reviveNotes: reviveNotes || [] }, (res) => {
        const err = chrome.runtime && chrome.runtime.lastError;
        done(err ? String(err.message || err) : (res && res.ok === false ? String(res.error || L3('保存失败，请重试；仍不行请刷新设置页再试', 'Save failed — retry, or reload the settings page', '保存に失敗しました。再試行するか設定ページを再読み込みしてください')) : null)); // 第九轮 D：此前露英文码 meta-save-failed
      });
    } catch (e) {
      // 兜底：消息通道不可用时退回本地写，保证设置页仍可用；读失败禁止整包写回
      chrome.storage.local.get([META_KEY], (res) => {
        const getErr = chrome.runtime && chrome.runtime.lastError;
        if (getErr) { if (cb) cb(null, String(getErr.message || getErr)); return; }
        const cur = (res && res[META_KEY] && typeof res[META_KEY] === 'object' && !Array.isArray(res[META_KEY])) ? res[META_KEY] : {};
        const next = Object.assign({}, cur, (patch && typeof patch === 'object' && !Array.isArray(patch)) ? patch : {}); // 第十七轮 C：盘上 meta 畸形不下标键写回
        chrome.storage.local.set({ [META_KEY]: next }, () => {
          const setErr = chrome.runtime && chrome.runtime.lastError;
          if (cb) cb(setErr ? null : next, setErr ? String(setErr.message || setErr) : null);
        });
      });
    }
  }

  function renderNotes() {
    const box = $('noteList');
    const handles = Object.keys(metaNotes).sort();
    if (!handles.length) {
      box.innerHTML = '<div class="empty-list">' + t('还没有备注。添加后，时间线上该账号名字旁会显示彩色备注标签。') + '</div>'; // 第三十五轮 E：同徽章预览，t() 不包 HTML
      return;
    }
    box.innerHTML = '';
    // 备注上限 5000 条（background NOTES_CAP）：逐行 appendChild 进活 DOM
    // 反复失效样式/布局，先攒 DocumentFragment 一次挂载，行与监听不变；
    // 无 fragment 的宿主（测试桩）回退直挂，不抛错断后续初始化
    const frag = document.createDocumentFragment ? document.createDocumentFragment() : null;
    handles.forEach((h) => {
      const n = metaNotes[h] || {};
      const item = document.createElement('div');
      item.className = 'note-item';
      const dot = document.createElement('i');
      dot.className = 'dot';
      dot.style.background = n.c || '#1d9bf0';
      const nm = document.createElement('span');
      nm.className = 'nm';
      nm.textContent = '@' + h;
      const nt = document.createElement('span');
      nt.className = 'nt';
      nt.textContent = n.t || '';
      const del = document.createElement('span');
      del.className = 'del';
      del.textContent = t('删除');
      del.addEventListener('click', () => {
        const removed = metaNotes[h];
        const next = Object.assign({}, metaNotes);
        delete next[h];
        updateMeta({ notes: next }, (saved, err) => {
          if (err) { savedFlash(null, err); return; }
          metaNotes = next;
          renderNotes();
          savedFlash();
          // 备注删除撤销：6 秒内可恢复（误删不用重打）
          const bar = document.createElement('div');
          bar.className = 'note-undo-bar';
          bar.setAttribute('role', 'status');
          const msg = document.createElement('span');
          msg.textContent = t('已删除备注 @') + h;
          const undo = document.createElement('button');
          undo.type = 'button'; undo.textContent = t('撤销');
          const timer = setTimeout(() => bar.remove(), 6000);
          undo.addEventListener('click', () => {
            clearTimeout(timer);
            const restore = Object.assign({}, metaNotes);
            restore[h] = removed;
            updateMeta({ notes: restore }, (saved, err) => { if (err) { savedFlash(null, err); return; } metaNotes = restore; renderNotes(); savedFlash(); }, [h]);
            bar.remove();
          });
          bar.appendChild(msg); bar.appendChild(undo);
          document.body.appendChild(bar);
        });
      });
      item.appendChild(dot); item.appendChild(nm); item.appendChild(nt); item.appendChild(del);
      (frag || box).appendChild(item);
    });
    if (frag) box.appendChild(frag);
  }

  function loadMetaUi() {
    chrome.storage.local.get([META_KEY], (res) => {
      const m = res && res[META_KEY] || {};
      metaNotes = normalizeNotes(m.notes);
      renderNotes();
    });
  }

  $('noteAdd').addEventListener('click', () => {
    // 第十五轮 E：与导入 normalizeImportNotes/impHandle 同口径——主页 URL 剥成
    // handle、非法字符整串拒绝（此前原样落盘永不命中）、备注 500 字封顶
    const h = $('noteHandle').value.trim()
      .replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '').split(/[/?#]/)[0]
      .replace(/^@+/, '').trim().toLowerCase();
    const noteTxt = $('noteText').value.trim().slice(0, 500);
    if (h && !/^[a-z0-9_]{1,15}$/.test(h)) { $('noteHandle').placeholder = t('请先填账号和备注内容'); return; }
    const c = $('noteColor').value;
    if (!h || !noteTxt) { $('noteHandle').placeholder = t('请先填账号和备注内容'); return; }
    const next = Object.assign({}, metaNotes);
    next[h] = { t: noteTxt, c: c };
    updateMeta({ notes: next }, (saved, err) => {
      if (err) { savedFlash(null, err); return; }
      metaNotes = next;
      renderNotes();
      savedFlash();
      $('noteHandle').value = '';
      $('noteText').value = '';
    }, [h]);
  });

  // 内容脚本那边改了备注 → 刷新
  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local' || !ch[META_KEY]) return;
      const nv = ch[META_KEY].newValue || {};
      metaNotes = normalizeNotes(nv.notes);
      renderNotes();
    });
  } catch (e) {}

  /* ---------- 数据管理 ---------- */
  function renderDataStats() {
    chrome.storage.local.get([DATA_KEY], (res) => {
      const d = res && res[DATA_KEY];
      if (!d || !d.authors) {
        $('dataStats').textContent = t('今日暂无统计数据');
        return;
      }
      let n = 0;
      for (const h in d.authors) {
        const a = d.authors[h];
        n += (a.post ? a.post.length : 0) + (a.reply ? a.reply.length : 0) + (a.rt ? a.rt.length : 0);
      }
      $('dataStats').textContent =
        t('统计日期 ') + (d.date || '–') + ' · ' + Object.keys(d.authors).length + t(' 位用户 · ') + n + t(' 条记录');
    });
  }
  renderDataStats();
  loadMetaUi();

  /* ---------- 本地数据：导出 / 导入 ---------- */
  /* EXPORT-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  // 导出完整性：账号数据/创作/对标/收益/巡检/关系/保险库全带（许可与网站配对令牌永不导出）
  // 单一来源：settings.js 的 XAM.storageKeys（本页先加载 settings）。
  // 旧手抄清单漏了 8 个账号域键（收益模板/自动同步/热点池/热点模板/热点记录/
  // 精灵状态/对标限流闸/趋势缓存），活跃账号导出会丢、只剩保险库里的非活跃账号有。
  // 下方回退表仅供纯函数切片单测/settings 未加载时使用，与单一来源由 gapfill55 锁死一致。
  const __SK = (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.storageKeys) || null;
  const ACCOUNT_SCOPED_KEYS = __SK ? __SK.ACCOUNT_SCOPED_KEYS.slice() : [
    'xam_earnings_v1', 'xam_earnings_sync_v1', 'xam_earnings_backfill_v1',
    'xam_post_archive_v1', 'xam_post_snaps_v1', 'xam_account_profile_v1',
    'xam_benchmarks_v1', 'xam_workbench_bm_v1', 'xam_voice_v1', 'xam_voice_looks_v1',
    'xam_studio_v1', 'xam_ask_history_v1', 'xam_my_formula_v1', 'xam_follower_insights_v1',
    'xam_reply_review_v1', 'xam_metric_alert_v1', 'xam_hot_peek_v1',
    'xam_onboard_style_v1', 'xam_mutual_v1', 'xam_mutual_run_v1',
    'xam_earnings_content_v1', 'xam_earn_tpl_v1', 'xam_earn_auto_v1',
    'xam_hot_cache_v1', 'xam_hot_tpl_v1', '__XAM_HOT_RES__',
    'xam_bk_folders', 'xam_ai_sprite_state_v1', 'xam_rel_v1', 'xam_bm_rate_gate_v1', 'xam_trend_v1', 'xam_celebrate_v1',
    'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1',
    'xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1', 'xam_onboard_started_v1', 'xam_share_poster_tpl_v1', 'xam_exposure_advice_v1'
  ];
  const EXPORT_EXTRA_KEYS = __SK ? __SK.EXPORT_EXTRA_KEYS.slice()
    : ['xam_fl_hist', 'xam_fl_dom',       'xam_posts_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_onboard_v1', 'xamAuthorNotes', 'xam_acct_copilot_v1'];
  const SERVER_STATE_KEYS = __SK && Array.isArray(__SK.SERVER_STATE_KEYS) ? __SK.SERVER_STATE_KEYS.slice()
    : ['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1']; // round3：服务端状态不随备份旅行
  const EXPORT_HISTORY_KEYS = __SK ? __SK.exportHistoryKeys()
    : EXPORT_EXTRA_KEYS.concat(ACCOUNT_SCOPED_KEYS.filter((k) => EXPORT_EXTRA_KEYS.indexOf(k) < 0 && SERVER_STATE_KEYS.indexOf(k) < 0));
  const EXPORT_UI_KEYS = __SK ? __SK.EXPORT_UI_KEYS.slice() : ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1', 'xam_mut_autodeep_v1', 'xam_workbench_pos_v1'];
  const EXPORT_BASE_KEYS = __SK ? __SK.EXPORT_BASE_KEYS.slice() : ['xam_data_v1', 'xam_settings_v1', 'xam_ai_cfg_v1', 'xam_meta_v1'];
  /* round9 逐项判断（pending/取关配额/诊断/更新状态入不入导出）：
   * - xam_unfollow_quota_v1 入（随历史）：今日已用取关额度是用户使用状态，
   *   换机迁移应保留；只含账号 handle 与计数、无凭据。导入合并取同日
   *   逐账号最大值（background planImportApply），旧备份不能把额度刷回。
   *   round10 已纳入 settings.js 单一来源表（EXPORT_LOCAL_KEYS），
   *   options/background 共用，下方回退表仅供切片单测。
   * - xam_pending_v1 不入：AI 长任务运行时账本（running/done/failed+错误串），
   *   导入只会复活陈旧任务被对账标 interrupted，无迁移价值且错误串可能敏感。
   * - xam_diag_logs_v1 不入：诊断事件环已有独立「诊断日志导出」通道，
   *   含路径/事件细节，不随数据备份旅行。
   * - xam_update_state_v1 不入：版本更新状态机（忽略版本/稍后冷却/退避），
   *   是本机版本相关瞬时状态，导入会把旧版本的忽略/冷却带到新装机。 */
  const EXPORT_LOCAL_KEYS = __SK && Array.isArray(__SK.EXPORT_LOCAL_KEYS) ? __SK.EXPORT_LOCAL_KEYS.slice() : ['xam_unfollow_quota_v1', 'xam_rel_clean_v2', 'xam_earn_purge_v2'];
  // 第七轮 B：深度解读历史动态键族（xam_deep_read_v1:<handle>，200 条/账号）；
  // 作者备注 xamAuthorNotes 已入 EXPORT_EXTRA_KEYS。两者此前不在备份、换机即丢。
  const DEEP_READ_PREFIX = __SK && typeof __SK.DEEP_READ_PREFIX === 'string' ? __SK.DEEP_READ_PREFIX : 'xam_deep_read_v1:';
  const MARKER_KEYS = ['xam_rel_clean_v2', 'xam_earn_purge_v2']; // 一次性清理标记：只认有限正数
  const EXPORT_KEY_CAP = 2000000; // 与 parseImport 单键上限同口径：超限键导出即跳过并警告，不做「导得出导不回」的假完整备份
  const DEEP_READ_KEY_CAP = 500; // 深度解读动态键族总量封顶（导出/导入/background 同口径）：单键 2MB 上限挡不住 crafted 备份塞 2 万个小键把 storage 键数撑爆、整包落盘失败；超量只丢多余键并记 skipped，其余照常导入

  function exportKeyList(includeHistory, includeUi) {
    return [].concat(includeHistory ? EXPORT_HISTORY_KEYS.concat(EXPORT_LOCAL_KEYS) : [], includeUi ? EXPORT_UI_KEYS : []);
  }
  function buildExportPayload(res, opts) {
    const r = res || {}, o = opts || {};
    const meta = r.xam_meta_v1 || {}, ai = r.xam_ai_cfg_v1 || {};
    const payload = {
      _export: 'xam', _ver: 2, _at: new Date().toISOString(),
      data: plainObj(r.xam_data_v1) ? normalizeImportData(r.xam_data_v1) : null, // 导出即归一，见 notes 注
      settings: (() => { const rawS = r.xam_settings_v1 && typeof r.xam_settings_v1 === 'object' && !Array.isArray(r.xam_settings_v1) ? r.xam_settings_v1 : null;
        if (!rawS) return r.xam_settings_v1 || null;
        // 第十二轮 C：导出即归一覆盖——旧版存量没保存过的新键（生效范围/门槛/
        // 主题透明度密度/自动收起/快捷键/定时刷新/默认页签/徽章/账号行/隐藏自己）
        // 以默认值补齐进备份、脏存量异常值不进备份文件；未知键（更新版本写入）
        // 原样保留，降级导出再升级导入不丢。settings 未加载的纯切片环境退回原样拷贝。
        const normFn = (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.settings && globalThis.XAM.settings.normSettings) || null;
        const normed = normFn ? normFn(rawS) : null;
        // 未知键（更新版本写入）保留但过 sanitize：此前 Object.assign 原样
        // 拷贝，__proto__ 键会改掉导出对象的原型（键本身丢失）、深嵌套/
        // 超长字符串未知键原样进文件，导入侧 norm 又整键丢弃——导得出、
        // 导不回且体积无界。现未知值同导入 sanitize 口径（剥危险键名、
        // 深度/字符串/数组封顶），已知键以 normed 为准。
        const s = {};
        for (const k of Object.keys(rawS)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          if (normed && k in normed) continue;
          s[k] = sanitizeImportValue(rawS[k], 0, { str: 200000, arr: 20000 });
        }
        if (normed) for (const k of Object.keys(normed)) s[k] = normed[k];
        if (normed && !('_rev' in normed)) delete s._rev;   // 异常 _rev 不随备份旅行（norm 已封顶合法值）
        delete s.proEmail; delete s.proActive; delete s.proPeriodEnd; return s; })(), // round3：导出与导入同口径剥会员身份字段
      // 导出即归一（同保险库/模板/作者备注口径）：此前 data/notes/metaExtra
      // 原样进文件，导入侧却逐字段归一封顶（notes 5000 条/500 字、authors
      // 5000、rel 20000、heat sanitize），超量部分导入时静默截断、往返
      // 不相等且无任何提示。导出先过同一归一，文件里是什么导入就是什么。
      notes: normalizeImportNotes(meta.notes),
      // round6 墓碑/legacy rel/heat 随备份旅行，删除意图与关系库不丢
      metaExtra: { notesTomb: normalizeImportTomb(meta.notesTomb), rel: normalizeImportRel(meta.rel), heat: plainObj(meta.heat) ? sanitizeImportValue(meta.heat, 0) : {} },
      // 第三十三轮 E：导出只带字符串型 AI 配置，脏存储对象不进备份再被导入拒绝
      ai: { base: typeof ai.base === 'string' ? ai.base : '', model: typeof ai.model === 'string' ? ai.model : '', notes: typeof ai.notes === 'string' ? ai.notes : '' },
      _includes: { key: !!o.includeKey, history: !!o.includeHistory, ui: !!o.includeUi },
      extra: {}
    };
    if (o.includeKey) payload.ai.key = typeof ai.key === 'string' ? ai.key.trim().slice(0, 500) : ''; // 第四十轮 E：导出 Key 同保存/测试 trim+封顶，脏存储带空白不再原样进备份
    const skipped = [];
    const putExtra = (k, v) => {
      // round9：超导入单键上限的键导出侧直接跳过并记入 _skipped，
      // 调用方必须给用户可见警告列清跳过了什么（此前静默带出、导入时才被跳过）。
      let size = 0;
      try { size = JSON.stringify(v).length; } catch (e) { size = EXPORT_KEY_CAP + 1; }
      if (size > EXPORT_KEY_CAP) { skipped.push(k); return; }
      payload.extra[k] = v;
    };
    exportKeyList(o.includeHistory, o.includeUi).forEach((k) => {
      if (r[k] === undefined) return;
      // 第七轮 B：保险库导出侧先过与导入同口径 normalizeImportVault 再体积
      // 检查——此前整包原样进文件，服务端状态（pro_sync/pro_quota/grok_quota）、
      // 模板 headers.Authorization、伪造 license 全带出，顶层剥离形同虚设。
      // 作者备注/一次性标记同理导出即归一，往返口径一致。
      let v;
      if (k === 'xam_earn_tpl_v1' || k === 'xam_hot_tpl_v1') v = stripTplCreds(r[k], 0); // round7 导出侧同样剥模板凭据
      else if (k === 'xam_acct_vault_v1') v = normalizeImportVault(r[k], 0);
      else if (k === 'xamAuthorNotes') v = normalizeImportAuthorNotes(r[k]);
      else if (MARKER_KEYS.indexOf(k) >= 0) { v = normalizeImportMarker(r[k]); if (v === null) return; }
      else v = r[k];
      putExtra(k, v);
    });
    // 第七轮 B：深度解读动态键随历史导出（调用方 getKeys 枚举后读入 res）；
    // handle 非法键不导出，合法键归一为小写 handle，值过导入同口径归一。
    if (o.includeHistory) {
      let deepCount = 0;
      for (const k of Object.keys(r)) {
        const h = deepReadKeyHandle(k);
        if (!h || r[k] === undefined) continue;
        const v = normalizeImportDeepRead(r[k]);
        if (!v) continue;
        if (deepCount >= DEEP_READ_KEY_CAP) { skipped.push(DEEP_READ_PREFIX + h); continue; }
        deepCount++;
        putExtra(DEEP_READ_PREFIX + h, v);
      }
    }
    if (skipped.length) payload._skipped = skipped;
    return payload;
  }
  // 备份文件按不可信输入处理：已知结构逐字段归一，未知字段不进存储。
  const plainObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const impHandle = (v) => {
    // 第十六轮 E：与 noteAdd/settings selfHandle 同口径接受主页 URL 形式
    // （原版 benchmarks.normalizeHandle 剥 x.com 前缀取首段）；此前导入
    // 备份里 URL 形式的键被整串丢弃，备注/关系静默丢失
    const h = (typeof v === 'string' ? v : '').trim() // 第三十三轮 E：handle 只认字符串，数字 123 不洗成假账号
      .replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '').split(/[/?#]/)[0]
      .replace(/^@+/, '').trim().toLowerCase();
    return /^[a-z0-9_]{1,15}$/.test(h) ? h : '';
  };
  const impStr = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
  const impNum = (v) => typeof v === 'number' && Number.isFinite(v) ? v : null;
  function normalizeImportNotes(raw) {
    const out = new Map();
    if (!plainObj(raw)) return {};
    for (const k of Object.keys(raw).slice(-5000)) {
      const h = impHandle(k); if (!h) continue;
      const v = raw[k];
      if (typeof v === 'string') { if (v.trim()) out.set(h, { t: v.trim().slice(0, 500), c: '#1d9bf0' }); continue; }
      if (!plainObj(v)) continue;
      // 第三十一轮 E：同 background replaceMeta，备注文本只认字符串，
      // 对象型 t 不再洗成 '[object Object]' 备注
      const txt = (typeof v.t === 'string' ? v.t : typeof v.text === 'string' ? v.text
        : typeof v.note === 'string' ? v.note : '').trim().slice(0, 500);
      if (txt) out.set(h, { t: txt, c: /^#[0-9a-fA-F]{6}$/.test(v.c || '') ? v.c : '#1d9bf0' });
    }
    return Object.fromEntries(out);
  }
  // 第七轮 B：作者备注归一（同 notes 的 handle 口径 impHandle）；形状同
  // author-insights 落盘 {handle:{text<=120,updatedAt}}，封顶 500 条按
  // updatedAt 保留最近（LRU 序输出），导出/导入共用此函数保证往返相等。
  function normalizeImportAuthorNotes(raw) {
    const out = new Map();
    if (!plainObj(raw)) return {};
    for (const k of Object.keys(raw)) {
      const h = impHandle(k); if (!h) continue;
      const v = raw[k];
      const txt = (typeof v === 'string' ? v : (plainObj(v) && typeof v.text === 'string' ? v.text : ''))
        .replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!txt) continue;
      const ts = plainObj(v) ? impNum(v.updatedAt) : null;
      out.set(h, { text: txt, updatedAt: ts != null && ts > 0 ? Math.min(Math.floor(ts), Date.now()) : 0 });
    }
    const rows = Array.from(out.entries()).sort((a, b) => a[1].updatedAt - b[1].updatedAt).slice(-500);
    return Object.fromEntries(rows);
  }
  // 第七轮 B：一次性清理标记只认有限正数（rel_clean 存 1、earn_purge 存
  // 时间戳），crafted 对象/字符串不落盘冒充已清理。
  function normalizeImportMarker(raw) {
    const n = impNum(raw);
    return n != null && n > 0 ? Math.min(Math.floor(n), 4102444800000) : null;
  }
  // 第七轮 B：深度解读动态键 handle 校验（crafted 非法 handle 整键剥离）
  function deepReadKeyHandle(key) {
    if (typeof key !== 'string' || key.indexOf(DEEP_READ_PREFIX) !== 0) return '';
    return impHandle(key.slice(DEEP_READ_PREFIX.length));
  }
  function deepReadKeysFrom(keys) {
    return (Array.isArray(keys) ? keys : []).filter((k) => deepReadKeyHandle(k));
  }
  // 深度解读值归一：{entries:[...]} 封顶 200 条（同 post-deep-read
  // MAX_ENTRIES），条目 sanitize 同导入口径；形状不对返回 null 不覆盖本地。
  function normalizeImportDeepRead(raw) {
    if (!plainObj(raw) || !Array.isArray(raw.entries)) return null;
    return { entries: raw.entries.slice(0, 200).map((e) => sanitizeImportValue(e, 0)) };
  }
  // 备注墓碑归一（导出/导入共用）：handle 合法才收、时间戳钳到 [0,2100]、
  // 封顶 5000 条（同 background NOTES_CAP）。Map+fromEntries 使
  // __proto__ 这类合法形 handle 成为自有键而非改原型。
  function normalizeImportTomb(raw) {
    const out = new Map();
    if (!plainObj(raw)) return {};
    for (const k of Object.keys(raw).slice(-5000)) {
      const h = impHandle(k);
      if (h) out.set(h, Math.min(4102444800000, Math.max(0, Math.floor(impNum(raw[k]) || 0))));
    }
    return Object.fromEntries(out);
  }
  function normalizeImportRel(raw) {
    const out = new Map();
    if (!plainObj(raw)) return {};
    for (const k of Object.keys(raw).slice(-20000)) { // 第二十四轮 E：与 background REL_CAP=20000 同封顶（此前导入可落 5 万条绕 cap）
      const h = impHandle(k), v = raw[k];
      if (!h || !plainObj(v)) continue;
      const f = typeof v.f === 'boolean' ? v.f : null;
      const fb = typeof v.fb === 'boolean' ? v.fb : null;
      if (f === null && fb === null) continue;
      const rec = { f: f, fb: fb };
      if (v.__reset === 1) rec.__reset = 1;
      out.set(h, rec);
    }
    return Object.fromEntries(out);
  }
  // 第三十一轮 E：日期须是真实日历日——此前只查格式，导入
  // 9999-99-99/2026-02-30 原样落盘，昨日快照永远对不上今天
  const impDate = (v) => {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    const y = +v.slice(0, 4), m = +v.slice(5, 7), d = +v.slice(8, 10);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return (dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d) ? v : '';
  };
  // round9 取关配额归一：date 存的是 toDateString() 形式，导入统一 canonical 化；
  // 未来日期（>明天，容时区差）拒绝，防 crafted 备份用未来日期刷掉今日已用额度。
  function normalizeImportQuota(raw) {
    if (!plainObj(raw) || typeof raw.date !== 'string' || raw.date.length > 40) return null;
    const ts = Date.parse(raw.date);
    if (!Number.isFinite(ts) || ts > Date.now() + 86400000) return null;
    const num = (v) => { const n = impNum(v); return n != null && n > 0 ? Math.min(1000000, Math.floor(n)) : 0; };
    const accounts = new Map();
    if (plainObj(raw.accounts)) {
      for (const k of Object.keys(raw.accounts).slice(-100)) {
        const h = k === '_unknown' ? '_unknown' : impHandle(k);
        if (h) accounts.set(h, num(raw.accounts[k]));
      }
    }
    const out = { date: new Date(ts).toDateString(), accounts: Object.fromEntries(accounts) };
    if (!accounts.size && num(raw.count)) out.count = num(raw.count); // 旧版全局计数原样保留，quotaOf 保守归当前账号
    return out;
  }
  function normalizeImportData(raw) {
    if (!plainObj(raw)) return null;
    const authors = new Map();
    if (plainObj(raw.authors)) {
      for (const k of Object.keys(raw.authors).slice(-5000)) {
        const h = impHandle(k), a = raw.authors[k];
        if (!h || !plainObj(a)) continue;
        const ids = (arr) => Array.isArray(arr)
          ? Array.from(new Set(arr.filter((x) => typeof x === 'string' || typeof x === 'number').map((x) => String(x).slice(0, 40)))).slice(-2000) : []; // 第二十四轮 E：单 id 封 40 与 text-core uniqIds 同口径（此前 64 落盘后下次合并被丢）
        const rel = plainObj(a.rel) ? normalizeImportRel({ [h]: a.rel })[h] : null;
        authors.set(h, {
          name: impStr(a.name, 80) || h, avatar: impStr(a.avatar, 500), // 第二十四轮 E：与 mergeAuthors name80/avatar500 同封顶
          fc: impNum(a.fc) != null && a.fc >= -1 ? Math.floor(Math.min(1000000000, a.fc)) : -1, // 第三十一轮 E：粉丝数取整（同 options 额度回退口径） // 第二十四轮 E：粉丝数封 1e9（与 options 收益数字控件 max 同量级）
          rel: rel || null, post: ids(a.post), reply: ids(a.reply), rt: ids(a.rt)
        });
      }
    }
    let yesterday = null;
    if (plainObj(raw.yesterday) && impDate(raw.yesterday.date) && plainObj(raw.yesterday.counts)) {
      const counts = new Map();
      for (const k of Object.keys(raw.yesterday.counts).slice(-5000)) {
        const h = impHandle(k), n = impNum(raw.yesterday.counts[k]);
        if (h && n != null && n >= 0) counts.set(h, Math.floor(Math.min(2000, n))); // 第三十一轮 E：昨日发帖数取整 // 第二十四轮 E：昨日发帖数封 2000（uniqIds 单类上限）
      }
      yesterday = { date: raw.yesterday.date, counts: Object.fromEntries(counts) };
    }
    return {
      date: impDate(raw.date),
      authors: Object.fromEntries(authors),
      self: impHandle(raw.self) || null, yesterday: yesterday,
      savedAt: Math.min(4102444800000, Math.max(0, Math.floor(impNum(raw.savedAt) || 0))) // 第三十一轮 E：负/超远未来 savedAt 钳回 [0,2100]，此前 -5 原样落盘
    };
  }
  // 保险库只收账号域键，其余丢弃。与导出共用同一份 ACCOUNT_SCOPED_KEYS，不再手抄第二份。
  const IMPORT_SCOPED_KEYS = ACCOUNT_SCOPED_KEYS.slice();
  // lim 仅顶层导入放宽（长草稿/热点池不截断，单键总量仍受 parseImport 的 2MB 上限）；
  // 保险库内保持原有紧上限，旧备份行为不变。
  function sanitizeImportValue(v, depth, lim) {
    const strCap = (lim && lim.str) || 20000, arrCap = (lim && lim.arr) || 5000;
    if (depth > 8) return null;
    if (typeof v === 'string') return v.slice(0, strCap);
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'boolean' || v === null) return v;
    if (Array.isArray(v)) return v.slice(-arrCap).map((x) => sanitizeImportValue(x, depth + 1, lim));
    if (plainObj(v)) {
      const out = new Map();
      for (const k of Object.keys(v).slice(-arrCap)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        out.set(k.slice(0, 200), sanitizeImportValue(v[k], depth + 1, lim));
      }
      return Object.fromEntries(out);
    }
    return null;
  }
  // 第十八轮 C B组：脱敏清单此前只有 headers/credentials/signal/
  // authorization/cookie——csrf/ct0/auth_token/session 等 X 凭据键名
  // 原样进备份；且 depth>8 原样返回，深嵌套凭据整枝漏出。键名先归一
  // （小写去分隔符）再按敏感词包含匹配，x-csrf-token/Set-Cookie/
  // session_id 等变体一并剥；超深枝返回 null（同 sanitizeImportValue
  // depth>8 口径，导出/导入往返一致），不原样返回、也防循环引用爆栈。
  // 模板合法键只有 url/method/body/op/at，宽匹配不伤正常往返。
  const TPL_CRED_KEY_RE = /csrf|xsrf|ct0|token|cookie|session|secret|password|passwd|pwd|apikey|privatekey|credential|authorization|headers?|license|bearer/;
  function stripTplCreds(v, depth) {
    if (!v || typeof v !== 'object') return v;
    if ((depth || 0) > 8) return null;
    if (Array.isArray(v)) return v.map((x) => stripTplCreds(x, (depth || 0) + 1));
    const out = {};
    for (const k of Object.keys(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const nk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (nk === 'signal' || nk === 'auth' || TPL_CRED_KEY_RE.test(nk)) continue; // round6/7 模板永不含凭据
      out[k] = stripTplCreds(v[k], (depth || 0) + 1);
    }
    return out;
  }
  function normalizeImportScoped(key, value, depth, lim) {
    if (key === 'xam_rel_v1') return normalizeImportRel(value);
    if (key === 'xam_earn_tpl_v1' || key === 'xam_hot_tpl_v1') return stripTplCreds(sanitizeImportValue(value, 0, lim), 0);
    if (key === 'xam_bm_rate_gate_v1') { const n = impNum(value); return n != null && n > Date.now() ? Math.min(n, Date.now() + 30 * 60000) : 0; } // round6 远未来闸钳制
    if (key === 'xam_ai_sprite_state_v1' && plainObj(value)) {
      const out = sanitizeImportValue(value, 0, lim) || {};
      const clampMute = (o) => { if (plainObj(o) && impNum(o.mutedUntil) != null) o.mutedUntil = Math.min(o.mutedUntil, Date.now() + 7 * 86400000); };
      clampMute(out); if (plainObj(out.byAccount)) Object.values(out.byAccount).forEach(clampMute);
      return out;
    }
    if (key === 'xam_acct_vault_v1') return normalizeImportVault(value, (depth || 0) + 1);
    if (key === 'xam_reply_review_v1' && plainObj(value)) {
      const out = sanitizeImportValue(value, 0, lim) || {};
      ['handledIds', 'repliedIds', 'unknownIds'].forEach((k) => {
        out[k] = Array.isArray(value[k]) ? Array.from(new Set(value[k].filter((x) => typeof x === 'string' || typeof x === 'number').map((x) => String(x).slice(0, 64)))).slice(-400) : []; // 第二十四轮 E：单 id 封长；第三十四轮 E：对象型 id 不 String() 洗成 '[object Object]'（同 normalizeImportData ids）
      });
      return out;
    }
    return sanitizeImportValue(value, 0, lim);
  }
  function normalizeImportVault(raw, depth) {
    const out = new Map();
    if (!plainObj(raw) || (depth || 0) > 2) return {};
    // 保险库最多 5 个账号（与 planAccountSwitch 同口径），保留最近写入的 5 个
    for (const k of Object.keys(raw).slice(-5)) {
      const h = impHandle(k), acct = raw[k];
      if (!h || !plainObj(acct)) continue;
      const scoped = new Map();
      for (const key of IMPORT_SCOPED_KEYS) {
        if (SERVER_STATE_KEYS.indexOf(key) >= 0) continue; // round3：保险库内服务端状态同样不导入
        if (acct[key] !== undefined) scoped.set(key, normalizeImportScoped(key, acct[key], depth || 0));
      }
      // 嵌套保险库递归归一后不保留：账号域外数据不进存储，也防无限嵌套
      if (acct.xam_acct_vault_v1 !== undefined) normalizeImportVault(acct.xam_acct_vault_v1, (depth || 0) + 1);
      out.set(h, Object.fromEntries(scoped));
    }
    return Object.fromEntries(out);
  }
  // AI 接口只认 https；http 仅限本机回环（本地模型调试）。带账号/查询串的地址一律拒绝，
  // 免得确认框里看到的域名与实际请求目标对不上。
  function normalizeAiBase(raw) {
    if (raw != null && typeof raw !== 'string') return null; // 第三十三轮 E：地址只认字符串，导入数组不冒充（同 background aiBaseOk）
    const base = String(raw == null ? '' : raw).trim().replace(/\/+$/, '');
    if (!base) return { base: '', host: '' };
    if (base.length > 500) return null; // 第十六轮 E：与 aiBase maxlength/background aiBaseOk 同封顶
    let u;
    try { u = new URL(base); } catch (e) { return null; }
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
    if (u.username || u.password || u.search || u.hash) return null;
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) return null;
    return { base: base, host: u.host };
  }
  function normalizeImportAi(raw) {
    if (!plainObj(raw)) return { ai: {}, aiHost: '' };
    const nb = normalizeAiBase(raw.base);
    if (!nb) throw new Error(t('AI 接口地址须为 https（本机调试可用 localhost），已拒绝导入'));
    const ai = {};
    if (nb.base) ai.base = nb.base;
    if (typeof raw.model === 'string' && raw.model.trim()) ai.model = raw.model.trim().slice(0, 200);
    if (typeof raw.notes === 'string' && raw.notes.trim()) ai.notes = raw.notes.replace(/\r\n?/g, '\n').trim().slice(0, 2000); // 与保存口径同：CRLF 归一+trim（原版 copilotPersona）
    if (typeof raw.key === 'string' && raw.key.trim()) ai.key = raw.key.trim().slice(0, 500); // 第四十轮 E：同保存/测试/手机导入 trim——带空白 Key 此前原样落盘致鉴权失败，纯空白 Key 还会覆盖现有凭证
    return { ai: ai, aiHost: nb.host };
  }
  // 只有显式带 Key 的备份才覆盖已有 Key；旧格式与手机配置都不清空现有凭证
  function mergeAiConfig(cur, incoming) {
    const c = Object.assign({}, plainObj(cur) ? cur : {}), n = plainObj(incoming) ? incoming : {}; // 第三十九轮 E：存量 AI 配置是字符串/数组时不按下标键并入（同 settings patch 只认普通对象）
    const nb = n.base ? normalizeAiBase(n.base) : null;
    if (nb && nb.base) c.base = nb.base;
    if (typeof n.model === 'string' && n.model.trim()) c.model = n.model.trim().slice(0, 200); // 第四十轮 E：同 normalizeImportAi trim，纯空白不覆盖现有模型/备注/Key
    if (typeof n.notes === 'string' && n.notes.trim()) c.notes = n.notes.replace(/\r\n?/g, '\n').trim().slice(0, 2000);
    if (typeof n.key === 'string' && n.key.trim()) c.key = n.key.trim().slice(0, 500);
    return c;
  }
  function parseImport(text) {
    let j;
    // 第十五轮 C：备份被记事本等工具重存常带 UTF-8 BOM，JSON.parse 不认
    // BOM 会整包拒导入；剥首部 BOM/空白再解析（内容校验不变）。
    try { j = JSON.parse(String(text || '').replace(/^\s*\ufeff/, '')); } catch (e) { throw new Error(t('不是有效的 JSON 文本')); }
    if (!j || typeof j !== 'object') throw new Error(t('文件内容不是对象'));
    // 手机精简版 v1.1.0 的 _xam:1 配置文本：只迁接口/模型/备注，不覆盖桌面版内置风格
    if (j._xam === 1) {
      const nb = normalizeAiBase(j.base);
      if (!nb || !nb.base) throw new Error(t('配置文本里的接口地址不合法'));
      // 第三十二轮 E：非字符串不 String() 冒充 Key/模型/备注（同 normalizeImportAi）
      if (typeof j.key !== 'string') j.key = '';
      if (typeof j.model !== 'string') j.model = '';
      if (typeof j.notes !== 'string') j.notes = '';
      return {
        kind: 'mobile', patch: {}, extra: {}, notes: null, aiHost: nb.host,
        ai: { base: nb.base, key: String(j.key || '').trim().slice(0, 500), model: String(j.model || '').trim().slice(0, 200), notes: String(j.notes || '').replace(/\r\n?/g, '\n').trim().slice(0, 2000) }, // 第二十一轮 E：与 normalizeImportAi 同 trim/CRLF 口径（类型已在上方守卫）
        message: t('已导入手机精简版配置（接口 / 模型 / 备注）；自定义风格不覆盖桌面版内置 8 种风格，刷新 x.com 生效')
      };
    }
    if (j._export !== 'xam') throw new Error(t('不是本扩展导出的文件'));
    if (j._ver !== undefined && (typeof j._ver !== 'number' || !Number.isInteger(j._ver) || j._ver < 1 || j._ver > 2)) throw new Error(t('备份版本过新，请先升级扩展')); // 第三十四轮 E：版本号只认数字，true/'2'/[] 不冒充（导出恒写数字 2）；第四十轮 E：负数/小数版本同样拒绝，不冒充旧备份
    const patch = {};
    if (plainObj(j.data)) patch.xam_data_v1 = normalizeImportData(j.data);
    if (plainObj(j.settings)) {
      // settings 逐键 sanitize 再进 patch：此前整包原样透传，crafted 备份
      // 可塞 __proto__/深嵌套/19MB 未知键值，确认框与 background 落盘前
      // 才被 norm 丢弃（体积与原型风险白扛）。已知键形状（嵌套对象/数组/
      // 长字符串）都在 sanitize 上限内，normSettings 仍是最终口径；
      // 键数封顶防十万未知键撑爆 patch（现行设置 142 键，未来版留足余量）。
      const st = new Map();
      for (const k of Object.keys(j.settings).slice(0, 1000)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        st.set(k.slice(0, 200), sanitizeImportValue(j.settings[k], 0, { str: 200000, arr: 20000 }));
      }
      patch.xam_settings_v1 = Object.fromEntries(st);
    }
    const extra = {}; const skipped = []; const corrupt = [];
    const allowed = EXPORT_HISTORY_KEYS.concat(EXPORT_UI_KEYS, EXPORT_LOCAL_KEYS); // round9 配额入导入白名单；pending/诊断/更新状态不在表内，crafted 备份带了也进不来
    if (plainObj(j.extra)) {
      allowed.forEach((k) => {
        if (j.extra[k] === undefined) return;
        try {
          if (JSON.stringify(j.extra[k]).length > EXPORT_KEY_CAP) { skipped.push(k); return; }
          if (k === EXPORT_LOCAL_KEYS[0]) { const q = normalizeImportQuota(j.extra[k]); if (q) extra[k] = q; } // round9 配额专用归一，合并（同日取大）由 background 串行段做
          else if (MARKER_KEYS.indexOf(k) >= 0) { const m = normalizeImportMarker(j.extra[k]); if (m !== null) extra[k] = m; } // 第七轮 B 一次性标记只认有限正数
          else if (k === 'xamAuthorNotes') extra[k] = normalizeImportAuthorNotes(j.extra[k]); // 第七轮 B 作者备注 handle 归一+500 封顶
          else if (k === 'xam_rel_v1') extra[k] = normalizeImportRel(j.extra[k]);
          else if (k === 'xam_acct_vault_v1') extra[k] = normalizeImportVault(j.extra[k], 0);
          else if (k === 'xam_active_account_v1') { const ah = impHandle(j.extra[k]); if (ah) extra[k] = ah; } // 第三十九轮 E：备份里活跃账号非法时跳过不写 ''，不把现有活跃标记清掉（换仓门控靠它判串号）
          // 账号域键（含本轮补齐的 8 个）顶层导入与保险库同口径归一，不再原样落盘；
          // 旧备份没有这些键时 extra 里就没有，导入不清空现有值（兼容不变）。
          else if (IMPORT_SCOPED_KEYS.indexOf(k) >= 0) extra[k] = normalizeImportScoped(k, j.extra[k], 0, { str: 200000, arr: 20000 });
          else extra[k] = sanitizeImportValue(j.extra[k], 0, { str: 200000, arr: 20000 }); // 非账号域键同样 sanitize，不原样落盘
        } catch (e) { corrupt.push(k); } // 部分损坏只丢坏条目，但必须报出来：此前深嵌套键 JSON.stringify 爆栈被静默吞掉，用户以为整包导入成功
      });
      // 第七轮 B：深度解读动态键导入——handle 合法才收（归一小写），
      // crafted 非法 handle/超大键剥离，值过同口径归一（200 条封顶）。
      let deepCount = 0;
      for (const k of Object.keys(j.extra)) {
        const h = deepReadKeyHandle(k);
        if (!h || j.extra[k] === undefined) continue;
        try {
          if (JSON.stringify(j.extra[k]).length > EXPORT_KEY_CAP) { skipped.push(DEEP_READ_PREFIX + h); continue; }
          const v = normalizeImportDeepRead(j.extra[k]);
          if (!v) continue;
          if (deepCount >= DEEP_READ_KEY_CAP) { skipped.push(DEEP_READ_PREFIX + h); continue; }
          deepCount++;
          extra[DEEP_READ_PREFIX + h] = v;
        } catch (e) { corrupt.push(DEEP_READ_PREFIX + h); }
      }
    }
    const normAi = normalizeImportAi(j.ai);
    const me = plainObj(j.metaExtra) ? j.metaExtra : {};
    const tomb = normalizeImportTomb(me.notesTomb);
    return {
      kind: 'xam', patch: patch,
      extra: extra,
      metaExtra: { notesTomb: tomb, rel: plainObj(me.rel) ? normalizeImportRel(me.rel) : {}, heat: plainObj(me.heat) ? sanitizeImportValue(me.heat, 0) : {} },
      backupAccount: impHandle(extra.xam_active_account_v1) || (patch.xam_data_v1 && patch.xam_data_v1.self) || '',
      notes: plainObj(j.notes) ? normalizeImportNotes(j.notes) : null,
      ai: normAi.ai, aiHost: normAi.aiHost,
      skipped: skipped,
      corrupt: corrupt,
      message: t('导入完成，刷新 x.com 生效')
        + (skipped.length ? ' · ' + t('跳过超大键') + ' ' + skipped.length + ': ' + skipped.join(', ') : '')
        + (corrupt.length ? ' · ' + t('跳过损坏键') + ' ' + corrupt.length + ': ' + corrupt.join(', ') : '')
    };
  }
  /* EXPORT-PURE-END */

  // round9：导入落盘改走 background writeChain 串行（xam_import_apply）。
  // 此前本页 get→合并→set 直写 storage，与内容脚本 xam_merge/xam_meta_merge
  // 的读-改-写竞态：导入整包覆盖会吞掉并发合并刚写入的 rel/heat/备注。
  // 解析/归一/crafted 剥离/确认披露仍在本页（parseImport），合并语义
  // （AI 合并、跨账号 stash、备注墓碑 revive、配额同日取大）原样搬到
  // background planImportApply，在同一条 writeChain 内读-改-写。
  function applyImport(parsed) {
    const patch = Object.assign({}, parsed.patch);
    if (patch.xam_settings_v1 && typeof patch.xam_settings_v1 === 'object') {
      patch.xam_settings_v1 = SET.normSettings(patch.xam_settings_v1);
    }
    const payload = {
      patch: patch, extra: parsed.extra || {}, notes: parsed.notes || null,
      metaExtra: parsed.metaExtra || null, ai: parsed.ai || {},
      backupAccount: parsed.backupAccount || ''
    };
    try {
      chrome.runtime.sendMessage({ type: 'xam_import_apply', payload: payload }, (r) => {
        const err = chrome.runtime.lastError;
        if (err || !r || r.ok !== true) {
          $('dataStats').textContent = t('导入失败：') + ((err && err.message) || (r && r.error) || t('保存失败，请重试'));
          setDataBusy(false, 'impBtn');
          return;
        }
        renderDataStats(); loadAi(); loadMetaUi(); SET.getSettings(fill);
        $('dataStats').textContent += ' · ' + parsed.message;
        setDataBusy(false, 'impBtn');
      });
    } catch (e) {
      $('dataStats').textContent = t('导入失败：') + String((e && e.message) || e);
      setDataBusy(false, 'impBtn');
    }
  }

  try { if (chrome.storage.local.getBytesInUse) chrome.storage.local.getBytesInUse(null, (n) => { if (!chrome.runtime.lastError && $('dataStats') && typeof n === 'number' && isFinite(n) && n >= 0) $('dataStats').textContent += ' · ' + t('本地占用约 ') + (Math.round(n/104857.6)/10) + ' MB'; }); } catch (e) {} // 第四十轮 E：同 settings.storageUsage 只认有限非负数字，'123'/true/Infinity 不冒充占用
  // 换仓未完成/失败时阻断导出导入：此时顶层账号域键可能新旧混合，
  // 导出会把混合数据当备份、导入会写进错误账号。等标记清除（正常换仓毫秒级），
  // 超时仍阻断则中止并提示重试。文案复用已有三语片段（i18n-core 不在本轮分区）。
  function withSwapGate(fn) {
    const gate = window.XAM && window.XAM.accountGate;
    if (!gate || !gate.whenClear) { fn(); return; }
    gate.whenClear((clear) => {
      if (!clear) { $('dataStats').textContent = t('操作失败：') + t('保存失败，请重试'); setDataBusy(false); return; } // 第三十四轮 E：换仓门控导出/导入共用，失败前缀不再一律报「导入」
      fn();
    }, 3000);
  }
  // 第十九轮 C：导出/导入进行中禁用双钮防重复（连点导两份/导入中
  // 再选文件重复 apply），完成恢复并回焦原钮。
  let dataBusy = false;
  const setDataBusy = (busy, focusId) => {
    dataBusy = busy;
    ['expBtn', 'impBtn'].forEach((id) => { const b = $(id); if (b) b.disabled = busy; });
    if (!busy && focusId) {
      const b = $(focusId);
      if (b && (!document.activeElement || document.activeElement === document.body)) b.focus({ preventScroll: true });
    }
  };
  $('expBtn').addEventListener('click', () => {
    if (dataBusy) return;
    const expWasFocused = document.activeElement === $('expBtn');
    setDataBusy(true);
    withSwapGate(() => {
    const incHistory = $('expIncludeHistory').checked;
    const incUi = $('expIncludeUi').checked;
    // 第七轮 B：深度解读动态键先 getKeys 枚举（不读整库），合法 handle
    // 键并入读盘清单；无 getKeys 的旧环境退回 get(null) 只取键名过滤。
    const withDeepKeys = (cb) => {
      if (!incHistory) { cb([]); return; }
      try {
        if (chrome.storage.local.getKeys) {
          chrome.storage.local.getKeys((all) => { void chrome.runtime.lastError; cb(deepReadKeysFrom(all)); });
        } else {
          chrome.storage.local.get(null, (all) => { void chrome.runtime.lastError; cb(deepReadKeysFrom(Object.keys(all || {}))); });
        }
      } catch (e) { cb([]); }
    };
    withDeepKeys((deepKeys) => {
    const keys = EXPORT_BASE_KEYS.concat(exportKeyList(incHistory, incUi), deepKeys);
    chrome.storage.local.get(keys, (res) => {
      if (chrome.runtime.lastError) { $('dataStats').textContent = t('操作失败：') + chrome.runtime.lastError.message; setDataBusy(false, expWasFocused ? 'expBtn' : null); return; } // 第三十四轮 E：导出读盘失败不再报「导入失败」
      const payload = buildExportPayload(res || {}, {
        includeKey: $('expIncludeKey').checked,
        includeHistory: incHistory, includeUi: incUi
      });
      const text = JSON.stringify(payload, null, 2);
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'xam-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      // round9 导出警告（用户可见、列清跳过了什么）：超单键上限被跳过的键
      // 逐个列名；整包超导入文件上限（20MB）同样明示，不再静默导假完整备份。
      const warn = [];
      if (Array.isArray(payload._skipped) && payload._skipped.length) {
        warn.push(t('跳过超大键') + ' ' + payload._skipped.length + ': ' + payload._skipped.join(', '));
      }
      if (text.length > 20 * 1024 * 1024) warn.push(t('文件过大'));
      if (warn.length) $('dataStats').textContent = '⚠️ ' + warn.join(' · ');
      setDataBusy(false, expWasFocused ? 'expBtn' : null);
    });
    });
  });
  });

  $('impBtn').addEventListener('click', () => { if (!dataBusy) $('impFile').click(); });
  $('impFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (dataBusy) { e.target.value = ''; return; }
    if (f.size > 20 * 1024 * 1024) { $('dataStats').textContent = t('导入失败：') + t('文件过大'); e.target.value = ''; return; }
    setDataBusy(true);
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const parsed = parseImport(rd.result);
        const where = parsed.aiHost
          ? t('备份里的 AI 接口域名是 ') + parsed.aiHost + t('，导入后 AI 请求会发到这个域名。')
          : t('备份里没有 AI 接口地址，现有接口设置保持不变。');
        const keyNote = parsed.ai && parsed.ai.key ? t('备份还包含 AI Key，导入会覆盖现有 Key。') : (parsed.aiHost ? t('备份不含 AI Key：你现有的 AI Key 会保留，并将发送到上述域名。') : ''); // round5 安全：换 base 不换 Key 时明示现有 Key 去向
        // round6 确认框披露高影响变更 + 合并语义（不清除现有数据）
        const st = (parsed.patch && parsed.patch.xam_settings_v1) || {};
        const danger = [];
        if (st.mutualTracker) danger.push(t('关系梳理'));
        if (st.bookmarkFolders) danger.push(t('书签文件夹'));
        if (st.bkNsfw) danger.push(t('自动显示敏感内容'));
        if (st.enterReply) danger.push(t('回车发送回复'));
        if (st.contentFilter && st.contentFilter.on) danger.push(t('内容过滤'));
        let artHost = '';
        try { if (st.artUrl) artHost = new URL(st.artUrl).host; } catch (e) {}
        const disclose = (danger.length ? '\n' + t('备份将开启：') + danger.join('、') : '')
          + (artHost ? '\n' + t('文章导入源域名：') + artHost : '')
          + (typeof st.timezone === 'string' && st.timezone ? '\n' + t('备份时区：') + st.timezone : '')
          + (st.aiEngineMode && st.aiEngineMode !== 'custom' ? '\n' + t('备份 AI 引擎：') + st.aiEngineMode : '')
          + (parsed.backupAccount ? '\n' + t('备份账号：@') + parsed.backupAccount + t('，导入将切换到该账号并暂存当前账号数据。') : '')
          + '\n' + t('合并导入：备注合并保留，历史数据整键覆盖现有同名数据。');
        if (!confirm(t('确定导入这份备份吗？') + '\n' + where + keyNote + disclose)) {
          $('dataStats').textContent = t('已取消导入');
          setDataBusy(false, 'impBtn');
          return;
        }
        withSwapGate(() => applyImport(parsed));
      }
      catch (err) { $('dataStats').textContent = t('导入失败：') + (err && err.message ? err.message : t('文件解析失败')); setDataBusy(false, 'impBtn'); }
    };
    rd.onerror = () => { $('dataStats').textContent = t('导入失败：') + t('文件解析失败'); setDataBusy(false, 'impBtn'); };
    rd.readAsText(f);
    e.target.value = '';
  });

  $('clrBtn').addEventListener('click', () => {
    if (!confirm(t('确定清空今日统计数据？此操作不可恢复。（备注与推文归档不受影响）'))) return;
    chrome.storage.local.remove([DATA_KEY], () => {
      // 第三十二轮 E：删除失败不再报已清空（带错误）；第三十四轮 E 前缀改操作失败
      if (chrome.runtime.lastError) { $('dataStats').textContent = t('操作失败：') + chrome.runtime.lastError.message; return; }
      renderDataStats();
      $('dataStats').textContent = t('已清空。回到 x.com 刷新页面重新统计。');
    });
  });

  /* ---------- 侧栏导航 + 卡片手风琴（一次只展开一个） ---------- */
  // 侧栏显示当前加载的扩展版本：改完代码忘了刷新扩展时，一眼能看出来
  try {
    const vEl = $('verLine');
    if (vEl) vEl.textContent = 'v' + chrome.runtime.getManifest().version;
  } catch (e) {}
  const links = Array.prototype.slice.call(document.querySelectorAll('#nav a'));
  const secs = links.map((a) => document.querySelector(a.getAttribute('href')));
  const GROUP_NAMES = ['时间线', '排行榜', '关系梳理', '发帖工具', '推文归档', 'AI 助手', '评论巡检', '推文翻译', '数据管理', '其他设置', '创作者收益', '注册许可', '关于'];  // v1.9.119 后台信息架构重组、v1.9.124 其他设置移至关于之前、v1.9.129 新增注册许可组、v1.9.155 新增评论巡检组，与侧栏严格同序

  let curGroupIdx = 0;
  function activate(i) {
    curGroupIdx = i;
    links.forEach((a, k) => a.classList.toggle('on', k === i));
    secs.forEach((s, k) => { if (s) s.hidden = k !== i; });
    $('crumbGroup').textContent = t(GROUP_NAMES[i] || '');
  }
  links.forEach((a, i) => a.addEventListener('click', (e) => {
    e.preventDefault();
    activate(i);
    history.replaceState(null, '', a.getAttribute('href'));
  }));
  // 深链：从弹窗「关系梳理 → 设置」进来时直接定位到该分组
  const hashRaw = (location.hash || '').replace(/^#/, '');
  // 旧深链兼容：增强/账号情报→时间线、关系梳理→关系梳理组（v1.9.139 账号情报移入时间线组）
  const HASH_ALIAS = { 'g-enh': 'g-tl', 'g-fl': 'g-tl', 'g-mut': 'g-rel' };
  const hash0 = HASH_ALIAS[hashRaw] || hashRaw;
  const at0 = links.findIndex((a) => a.getAttribute('href') === '#' + hash0);
  activate(at0 >= 0 ? at0 : 0);

  /* ---------- 页头全局搜索：跨全部组按卡片全文过滤，清空恢复当前组 ---------- */
  const searchEl = $('globalSearch');
  const searchEmptyEl = $('searchEmpty');
  if (searchEl) {
    const allCards = Array.prototype.slice.call(document.querySelectorAll('.group .card'));
    const normQ = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
    let searching = false;
    let savedOpen = null;
    function applySearch() {
      const q = normQ(searchEl.value);
      if (!q) {
        if (!searching) return;
        searching = false;
        allCards.forEach((c, k) => {
          c.style.display = '';
          c.classList.toggle('open', !!(savedOpen && savedOpen[k]));
          const hd = c.querySelector('.card-hd');
          if (hd) hd.setAttribute('aria-expanded', c.classList.contains('open') ? 'true' : 'false');
        });
        savedOpen = null;
        // 搜索结束：账号情报五节恢复选项卡选中节的显隐
        const onTab = document.querySelector('.intel-tab.on');
        document.querySelectorAll('[data-intel-panel]').forEach((pn) => {
          pn.hidden = !onTab || pn.dataset.intelPanel !== onTab.dataset.intelTab;
        });
        if (searchEmptyEl) searchEmptyEl.hidden = true;
        activate(curGroupIdx);
        return;
      }
      if (!searching) {
        searching = true;
        savedOpen = allCards.map((c) => c.classList.contains('open'));
      }
      let hits = 0;
      // 搜索中账号情报五节全展开，命中节内容可见；清空时按选项卡恢复
      document.querySelectorAll('[data-intel-panel]').forEach((pn) => { pn.hidden = false; });
      allCards.forEach((c) => {
        const hit = normQ(c.textContent).indexOf(q) >= 0;
        c.style.display = hit ? '' : 'none';
        c.classList.toggle('open', hit);
        const hd = c.querySelector('.card-hd');
        if (hd) hd.setAttribute('aria-expanded', hit ? 'true' : 'false');
        if (hit) hits++;
      });
      secs.forEach((s) => {
        if (!s) return;
        const any = Array.prototype.some.call(s.querySelectorAll('.card'), (c) => c.style.display !== 'none');
        s.hidden = !any;
      });
      if (searchEmptyEl) searchEmptyEl.hidden = hits > 0;
    }
    searchEl.addEventListener('input', applySearch);
    searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { searchEl.value = ''; applySearch(); }
      if (e.key === 'Enter') {
        const first = allCards.find((c) => c.style.display !== 'none');
        if (first) first.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    });
    // 搜索中点侧栏：先清搜索再切组，避免两套显隐打架
    links.forEach((a) => a.addEventListener('click', () => {
      if (searching) { searchEl.value = ''; applySearch(); }
    }));
  }

  /* ---------- v1.9.97 原创推文归档：全部在后台操作 ----------
   * 数据来自 X 页面被动截获并落库的 xam_post_archive_v1；本页只读 storage 做筛选/导出。
   * 「收集」需要 X 页面真的滚动才能触发加载，因此广播 ping 找到助手标签后发
   * xam_arc_collect 让 content script 静默滚动；进度经 xam_arc_progress 回报。
   * 全程零新增请求、零新增权限，X 页面无任何归档 UI。
   */
  (function initArchivePanel() {
    const ARC_KEY = 'xam_post_archive_v1';
    const el = (id) => $(id);
    let arcData = {};        // storage 里的归档对象 id → tweet
    let collecting = false;
    let xTabId = null;

    // 第十七轮 E：与 noteHandle/selfHandle 同口径（trim、主页 URL 剥段、
    // 剥 @、小写；原版 benchmarks.normalizeHandle）；此前带空格/@/URL
    // 形式永远筛不到、收集指令也带错 handle
    const handleOf = () => String((el('arcH') && el('arcH').value || '')).trim()
      .replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '').split(/[/?#]/)[0]
      .replace(/^@+/, '').trim().toLowerCase();
    const dayOf = (ts) => {
      // 第二十五轮 B：秒级 ts 归一（同 post-export validTs 口径）——此前
      // 秒级存量按毫秒算落 1970，日期范围筛选永远筛不到、导出文件名日期也错
      const n = Number(ts);
      const d = new Date(n >= 1e9 && n < 1e11 ? n * 1000 : ts);
      if (isNaN(d.getTime())) return '';
      const p = (n) => n < 10 ? '0' + n : '' + n;
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };
    function filtered() {
      const h = handleOf();
      const inc = !!(el('arcReply') && el('arcReply').checked);
      const from = (el('arcFrom') && el('arcFrom').value) || '';
      const to = (el('arcTo') && el('arcTo').value) || '';
      const out = [];
      const tsOf = (t) => { const n = Number(t.ts || t.t); return Number.isFinite(n) && n > 0 ? (n >= 1e9 && n < 1e11 ? n * 1000 : n) : 0; };
      for (const id in arcData) {
        const t = arcData[id];
        if (!t || !t.id) continue;
        if (t.kind === 'rt') continue;
        if (t.kind === 'reply' && !inc) continue;
        if (h && String(t.h || t.handle || '').toLowerCase().replace(/^@+/, '') !== h) continue;
        // 第二十五轮 B：无有效时间不冒充今天——此前未知日期条目在
        // 「只看今天」范围里被算进来，导出后却显示未知日期，前后矛盾；
        // 设了日期范围就排除，没设范围照常导出（导出层标未知日期）
        const day = tsOf(t) ? dayOf(tsOf(t)) : '';
        if ((from || to) && !day) continue;
        if (from && day < from) continue;
        if (to && day > to) continue;
        out.push(t);
      }
      out.sort((a, b) => tsOf(b) - tsOf(a));
      // 同 id 只留最新一条（对象键与条目 id 不一致的导入数据会重复），
      // 与 post-export sortPosts 去重口径一致，筛选计数与导出条数对齐
      const seen = new Set();
      return out.filter((t) => { const k = String(t.id); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    function refreshStat() {
      const st = el('arcStat');
      if (!st) return;
      const list = filtered();
      const h = handleOf();
      const all = Object.keys(arcData).length;
      st.textContent = t('符合当前筛选：') + list.length + t(' 条原创') +
        (h ? '（@' + h + '）' : '') + t(' · 本地共归档 ') + all + t(' 条') +
        (collecting ? t(' · 正在收集…') : '');
    }
    function loadArc(cb) {
      try {
        chrome.storage.local.get([ARC_KEY], (r) => {
          arcData = (r && r[ARC_KEY] && typeof r[ARC_KEY] === 'object' && !Array.isArray(r[ARC_KEY])) ? r[ARC_KEY] : {}; // 第十七轮 C
          refreshStat();
          if (cb) cb();
        });
      } catch (e) { arcData = {}; refreshStat(); if (cb) cb(); }
    }
    function setMsg(s) { const m = el('arcMsg'); if (m) m.textContent = s || ''; }
    function setCollecting(on) {
      collecting = on;
      const b = el('arcCollect'), s = el('arcStop');
      if (b) b.disabled = on;
      if (s) s.disabled = !on;
      refreshStat();
    }

    // 广播 ping 定位注入了助手的 X 标签（无 tabs 权限、host 不含 x.com，靠 content script 回 ok）
    function findX(cb) {
      try {
        chrome.tabs.query({}, (tabs) => {
          const list = tabs || [];
          const cached = (xTabId != null && list.some((t) => t.id === xTabId)) ? xTabId : null;
          let left = list.length, found = cached, done = false;
          const finish = () => { if (!done) { done = true; cb(found); } };
          if (!left) { finish(); return; }
          list.forEach((t) => {
            try {
              chrome.tabs.sendMessage(t.id, { type: 'xam_mutual_cmd', cmd: 'ping' }, (r) => {
                void chrome.runtime.lastError;
                if (r && r.ok === true && found == null) found = t.id;
                if (--left === 0) finish();
              });
            } catch (e) { if (--left === 0) finish(); }
          });
        });
      } catch (e) { cb(null); }
    }
    function sendArc(cmd, cb) {
      findX((id) => {
        if (id == null) {
          if (cb) cb({ ok: false, error: t('没找到已加载助手的 X 标签页，请先打开 x.com 并刷新，登录本人账号后重试') });
          return;
        }
        xTabId = id;
        try {
          chrome.tabs.sendMessage(id, Object.assign({ type: 'xam_arc_collect', cmd: cmd },
            cmd === 'start' ? { handle: handleOf() } : {}), (r) => {
            const err = chrome.runtime.lastError; void err;
            if (err) { xTabId = null; if (cb) cb({ ok: false, error: t('X 标签页已失效，请刷新后重试') }); return; }
            if (cb) cb(r && typeof r === 'object' ? r : { ok: false, error: t('指令发送失败') }); // 无回执不算成功
          });
        } catch (e) { xTabId = null; if (cb) cb({ ok: false, error: String(e) }); }
      });
    }

    function doExport() {
      const list = filtered();
      if (!list.length) { setMsg(t('没有符合当前筛选的原创推文，先收集或放宽条件（日期/含回复/handle）')); return; }
      const PE = window.XAMPostExport;
      if (!PE) { setMsg(t('导出模块未加载，请关闭设置页再重新打开后重试')); return; }
      const fmt = (el('arcFmt') && el('arcFmt').value) || 'html';
      if (fmt === 'csv' && !licPro()) { setMsg(lockMsg(t('CSV 导出'))); return; }
      const h = handleOf() || (list[0] && (list[0].h || list[0].handle)) || 'me';
      let text, mime, ext;
      if (fmt === 'md') { text = PE.buildMd(list, { handle: h }); mime = 'text/markdown;charset=utf-8'; ext = 'md'; }
      else if (fmt === 'csv') { text = PE.buildCsv(list); mime = 'text/csv;charset=utf-8'; ext = 'csv'; }
      else { text = PE.buildHtml(list, { handle: h }); mime = 'text/html;charset=utf-8'; ext = 'html'; }
      // 第十五轮 C：handle 段封顶 60 字——输入框/存量超长 handle 拼出
      // >255 字节文件名时保存直接失败；前缀 xam-posts- 使 CON 等保留名不成立。
      const name = 'xam-posts-' + String(h).replace(/[^\w\u4e00-\u9fa5-]/g, '_').slice(0, 60) + '-' + dayOf(Date.now()) + '.' + ext;
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 8000);
      setMsg(t('已导出 ') + list.length + t(' 条原创推文（') + ext.toUpperCase() + t('）到浏览器下载目录'));
    }

    // 监听内容脚本回报进度
    try {
      chrome.runtime.onMessage.addListener((msg, sender) => {
        if (!msg || msg.type !== 'xam_arc_progress') return;
        if (!sender || sender.id !== chrome.runtime.id ||
            (sender.frameId !== 0 && sender.frameId !== undefined) ||
            !/^https:\/\/(?:[a-z0-9-]+\.)?(?:x|twitter)\.com\//.test(sender.url || '')) return; // 第九轮 A：进度只认 X 页内容脚本（sender 门同 bridge 口径：伪造进度不进设置页）
        if (msg.phase === 'start') {
          setCollecting(true);
          setMsg(t('正在收集 @') + (msg.handle || '') + t(' 的原创主贴，X 页面会自动向下滚动…'));
        } else if (msg.phase === 'tick') {
          loadArc();
          setMsg(t('已收录 ') + msg.n + t(' 条原创，仍在滚动…'));
        } else if (msg.phase === 'done') {
          setCollecting(false);
          loadArc();
          const why = msg.reason === 'stall' ? t('（页面已到底或暂无新推文）')
            : msg.reason === 'limit' ? t('（达到单次滚动上限）') : '';
          setMsg(t('收集结束') + why + t('，本次共 ') + msg.n + t(' 条原创。点「导出归档」保存。'));
        }
      });
    } catch (e) {}

    if (el('arcCollect')) el('arcCollect').addEventListener('click', () => {
      if (collecting) return;
      setMsg(t('正在定位 X 标签页…'));
      sendArc('start', (r) => {
        if (!r || !r.ok) { setMsg((r && r.error) || t('启动收集失败')); return; }
        setCollecting(true);
        setMsg(t('已通知 X 页面开始滚动收集，请保持该标签页在前台…'));
      });
    });
    if (el('arcStop')) el('arcStop').addEventListener('click', () => {
      setMsg(t('正在停止…'));
      sendArc('stop', (r) => { if (!r || !r.ok) { setMsg((r && r.error) || t('停止失败')); } });
    });
    if (el('arcExport')) el('arcExport').addEventListener('click', doExport);
    [el('arcH'), el('arcReply'), el('arcFrom'), el('arcTo')].forEach((x) => {
      if (x) x.addEventListener('change', refreshStat);
    });

    loadArc();
  })();

  /* ---------- v1.9.71 关系梳理：纯后台检测，结果在本页展示 ---------- */
  (function initMutualPanel() {
    const MUT_KEY = 'xam_mutual_v1';
    // v1.9.105：运行态单独一个小 key。取关倒计时只写它，不再每 2 秒整包写 MUT_KEY。
    const RUN_KEY = 'xam_mutual_run_v1';
    const RUN_FIELDS = ['uiStatus', 'scanning', 'bulking', 'deep', 'savedAt'];
    const DAY = 86400000;
    const PAGE_SIZE = 50;
    const TABS = { following: '关注', followers: '粉丝', mutual: '互相关注', notback: '对方未回关我', idont: '我未回关对方', ever: '曾互关，现已取关我' };
    let tab = 'following', period = 7, query = '', page = 0;
    let verify = { blue: false, other: false, none: false, protect48: false, ff10000: false, ff5000: false, ff2000: false, acc1y: false, acc3y: false, old15y: false, suspect: false, inactive1y: false, reply10: false, reply0: false, gentle: false };
    let selected = new Set(), ST = null, xTabId = null;
    // v1.9.94：自动补查本页「最后发推时间 / 互动次数」。
    // 这两个字段列表接口根本不返回，必须逐个人查一次；原来只有勾了「超过 1 年未更新」
    // 或手动点「补查本页更新」才会查，于是绝大多数人打开列表看到的就是一片空白。
    // 现在默认对本页自动补一次（同一页 10 分钟内不重复问），可在此关掉。
    const AUTO_KEY = 'xam_mut_autodeep_v1';
    let autoDeepOn = true, autoDeepTimer = 0, autoDeepKey = '', autoDeepBusy = false;
    const autoDeepDone = {};

    const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
    const mut = (id) => $(id);
    // 关系纯逻辑真源 mutual-core.js（与注入层共用，不再自带复制）
    const MC = window.XAM.MutualCore;
    const seenAt = MC.seenAt;

    // v1.9.78：注册时间显示成「注册 2015-05」，读不到返回空串（不显示假日期）
    const regText = (u) => {
      if (!u || typeof u.createdAt !== 'number') return '';
      const d = new Date(u.createdAt);
      if (isNaN(d.getTime())) return '';
      const m = d.getMonth() + 1;
      return t(' · 注册 ') + d.getFullYear() + '-' + (m < 10 ? '0' + m : m);
    };
    // v1.9.81：最后发推时间（深度检测才有）。0 = 查过但一条推文都没有。
    // v1.9.83：文案改成「最后更新」，直接跟在注册时间后面，一眼看出这号还活不活。
    const actText = (u) => {
      if (!u || typeof u.lastActive !== 'number') return '';
      if (u.lastActive === 0) return t(' · 从未发推');
      const d = new Date(u.lastActive);
      if (isNaN(d.getTime())) return '';
      const m = d.getMonth() + 1;
      return t(' · 最后更新 ') + d.getFullYear() + '-' + (m < 10 ? '0' + m : m);
    };

    // v1.9.82：回复往来次数（深度检测才有）。replyN 为 undefined = 没统计过，绝不显示成 0。
    const chatText = (u) => {
      if (!u || typeof u.replyN !== 'number') return '';
      if (u.replyN === 0) return t(' · 无回复往来');
      const lastN = strictNumOpt(u.chatLast); const last = Number.isFinite(lastN) && lastN > 0 ? lastN : 0; // 第三十七轮 E：chatLast 同 strict
      let s = t(' · 往来 ') + u.replyN + t(' 次');
      if (last > 0) {
        const days = Math.max(0, Math.floor((Date.now() - last) / DAY));
        s += days <= 0 ? t('（今天）') : (days < 30 ? t('（') + days + t(' 天前）') : '（' + Math.floor(days / 30) + t(' 个月前）'));
      }
      return s;
    };

    // v1.9.72：manifest 无 tabs 权限、host_permissions 也不含 x.com，
    // chrome.tabs.query() 返回的 tab 对象拿不到 url 字段，靠 URL 正则永远匹配不到。
    // 改为广播 ping：只有注入了本助手 content script 的 X 页面会回 ok，零新增权限。
    function findXTab(cb) {
      try {
        chrome.tabs.query({}, (tabs) => {
          const list = tabs || [];
          if (!list.length) { xTabId = null; cb(null); return; }
          // v1.9.87：不再「缓存命中就直接返回」。
          // 你常常是先点检测、发现粉丝读不全、再去打开粉丝页重试 —— 缓存还停在旧标签上，
          // 滚动补齐永远判定「不在粉丝页」，等于白开。每次探测都广播，成本只是几个消息往返。
          const cached = (xTabId != null && list.some((t) => t.id === xTabId)) ? xTabId : null;
          let left = list.length, found = cached, onList = null;
          const wantAcct = String(((typeof ST !== 'undefined' && ST) && ST.me) || '').replace(/^@+/, '').toLowerCase();
          let acctMatch = null;
          // 有多个 X 标签页时，优先挑正停在关注/粉丝页的那个——
          // 滚动补齐只在这两个页面能生效，挑错页面等于白跑一遍。
          const isListPath = (p) => /\/[^/]+\/(following|followers|verified_followers)\/?$/i.test(String(p || '')) ||
            /^\/(following|followers)\/?$/i.test(String(p || ''));
          const finish = () => {
            const pick = acctMatch != null ? acctMatch : (wantAcct ? null : (onList != null ? onList : found));
            if (pick != null) xTabId = pick;
            cb(pick);
          };
          if (!left) { finish(); return; }
          list.forEach((t) => {
            try {
              chrome.tabs.sendMessage(t.id, { type: 'xam_mutual_cmd', cmd: 'ping' }, (r) => {
                void chrome.runtime.lastError;
                if (r && r.ok === true) {
                  const h = String(r.handle || '').replace(/^@+/, '').toLowerCase();
                  if (wantAcct && h === wantAcct && (acctMatch == null || isListPath(r.path))) acctMatch = t.id;
                  else if (!wantAcct || !h) {
                    if (isListPath(r.path)) { if (onList == null) onList = t.id; }
                    else if (found == null) found = t.id;
                  }
                }
                if (--left === 0) finish();
              });
            } catch (e) { if (--left === 0) finish(); }
          });
        });
      } catch (e) { cb(null); }
    }
    function cmd(payload, cb) {
      findXTab((id) => {
        if (!id) { if (cb) cb({ ok: false, error: t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试') }); return; }
        try {
          const body = Object.assign({ type: 'xam_mutual_cmd' }, payload);
          if (!body.account && ST && ST.me) body.account = ST.me;
          chrome.tabs.sendMessage(id, body, (r) => {
            const err = chrome.runtime.lastError;
            void err;
            if (err) { // tab 已关闭/导航，缓存失效并如实报错
              xTabId = null;
              if (cb) cb({ ok: false, error: t('X 标签页已失效，请刷新页面后重试') });
              return;
            }
            if (cb) cb(r || { ok: true });
          });
        } catch (e) { xTabId = null; if (cb) cb({ ok: false, error: String(e) }); }
      });
    }
    // v1.9.105：业务数据与运行态分两次读，运行时用小 key 覆盖内存里的旧字段。
    // 老数据没有 RUN_KEY 时原样用 MUT_KEY 里的值，兼容旧版本。
    function loadST(cb) {
      try {
        chrome.storage.local.get([MUT_KEY, RUN_KEY], (r) => {
          ST = (r && r[MUT_KEY] && typeof r[MUT_KEY] === 'object' && !Array.isArray(r[MUT_KEY])) ? r[MUT_KEY] : null;
          const run = (r && r[RUN_KEY] && typeof r[RUN_KEY] === 'object' && !Array.isArray(r[RUN_KEY])) ? r[RUN_KEY] : null;
          // 第十七轮 C：mutual/run 畸形（字符串赋值严格模式抛错）归一隔离
          if (ST && run) RUN_FIELDS.forEach((k) => { if (run[k] !== undefined) ST[k] = run[k]; });
          if (cb) cb(ST);
        });
      } catch (e) { ST = null; if (cb) cb(null); }
    }
    // v1.9.103：通知栏按内容分色——错误红、提醒黄、进行中蓝、结果绿。
    // 只改文本和 class，不注入 HTML，避免把接口返回的消息当代码执行。
    function setStatusText(msg) {
      const el = mut('mutStatus'); if (!el) return;
      const raw = String(msg || '');
      let s = raw;
      /* 落盘的 uiStatus 可能是旧语言拼好的整串，显示时按当前语言重译已知句式 */
      const mEnd = s.match(/^取关结束：成功 (\d+)，失败 (\d+)（设置页点「刷新」更新名单）$/);
      const mMid = s.match(/^取关中 (\d+\/\d+)（成功 (\d+)，失败 (\d+)）(.*)$/);
      if (mEnd) s = t('取关结束：成功 ') + mEnd[1] + t('，失败 ') + mEnd[2] + t('（设置页点「刷新」更新名单）');
      else if (mMid) s = t('取关中 ') + mMid[1] + t('（成功 ') + mMid[2] + t('，失败 ') + mMid[3] + '）' + mMid[4].replace(/(\d+) 秒后取关下一个/, (mm, n) => n + t(' 秒后取关下一个'));
      else if (s) s = (typeof window !== 'undefined' && window.XAM && XAM.I18n && XAM.I18n.translateFragments) ? XAM.I18n.translateFragments(t(s)) : t(s);
      el.textContent = s;
      let state = 'info';
      if (/失败|错误|中断|没有找到|未找到|打不开|无法|异常|failed|error/i.test(raw)) state = 'error';
      else if (/正在|已发出|进行中|检测中|补查中|补读|请稍候/.test(raw)) state = 'busy';
      else if (/本次读到|完成|成功|就绪|已识别/.test(raw)) state = 'ok';
      else if (/被截断|请先|可能|注意|限流|谨慎/.test(raw)) state = 'warn';
      el.className = 'mut-status is-' + state;
      if (el.setAttribute) el.setAttribute('data-state', state);
    }

    function classify() {
      if (!ST) return { all: [], following: [], followers: [], mutual: [], notback: [], idont: [], ever: [], star: [] };
      const fol = ST.following ? Object.keys(ST.following).map((id) => ST.following[id]) : [];
      const fan = ST.followers ? Object.keys(ST.followers).map((id) => ST.followers[id]) : [];
      return MC.classify(fol, fan, ST.everMutual, ST.stars);
    }
    function filtered() {
      const cls = classify();
      let list = (cls[tab] || cls.all).slice();
      // v1.9.127 恢复接线：忽略名单（ST.ignored）自 v1.9.70 重做起就断了——按钮能写、
      // 数据落盘，却没有任何读点，点「忽略」列表纹丝不动。按 v1.9.69 原设计在此过滤：
      // 被忽略的账号不出现在任何页签列表里（与 mutual.js filterSort 的口径一致）。
      const igMap = (ST && ST.ignored) || {};
      if (Object.keys(igMap).length) list = list.filter((u) => !igMap[u.id]);
      // v1.9.129 注册许可门控：免费版检测不限次、计数全显，结果每类只看前 10 条；
      // 筛选（时段/条件/搜索）与星标为 Pro，免费版在此直接忽略筛选条件（UI 同步禁用并带锁标）。
      if (!licPro()) {
        const limit = LIC() ? LIC().ledgerLimit(false) : 10;
        const sortedFree = list.slice().sort((a, b) => seenAt(b) - seenAt(a));
        return { cls: cls, list: sortedFree.slice(0, limit), hasActivity: false, hasRep: false,
          locked: true, totalInTab: sortedFree.length, limit: limit };
      }
      // v1.9.81：把深度检测结果（最后发推时间）挂到用户对象上，不改 storage 里的原对象
      // v1.9.82：同时挂上「回复往来」次数——inN 对方主动 + outN 我主动
      const act = (ST && ST.activity) || {};
      list = list.map((u) => {
        const a = act[u.id];
        if (!a || typeof a.ts !== 'number') return u;
        const cntA = (v) => { const n = strictNumOpt(v); return Number.isFinite(n) && n > 0 ? n : 0; }; // 第三十七轮 E：往来计数/ts 同 strict，true/[5] 不冒充
        const inN = cntA(a.inN), outN = cntA(a.outN);
        return Object.assign({}, u, {
          lastActive: a.ts, activeAt: a.at,
          // replyN 只在「确实统计过互动」时存在；没统计过保持 undefined，绝不写 0
          replyN: a.hasRep === true ? inN + outN : undefined, // 第三十七轮 E：hasRep 只认 true（background actMap 落盘即布尔），'false' 不再算出往来次数
          chatIn: inN, chatOut: outN,
          chatLast: Math.max(cntA(a.inLast), cntA(a.outLast))
        });
      });
      // 时段/条件/搜索排序口径真源 mutual-core.js（filterPeriod/filterVerify/filterSort）
      list = MC.filterPeriod(list, period);
      list = MC.filterVerify(list, verify);
      list = MC.filterSort(list, query, {});
      // hasActivity：这批结果里有多少人带最后发推时间——空态要据此区分「没查」和「真的没有」
      // hasRep：其中有没有真正统计过回复往来的记录（含回复的时间线可能拿不到）
      const hasActivity = Object.keys(act).length > 0;
      const hasRep = Object.keys(act).some((k) => act[k] && act[k].hasRep);
      return { cls: cls, list: list, hasActivity: hasActivity, hasRep: hasRep };
    }
    // v1.9.92：这里原来结尾是无条件兜底「互关」——于是「关注 / 粉丝」这两个全集页签里，
    // 只要不是蓝V/认证就全被标成互关，粉丝页看起来就是「全员互关」。数据本身没错
    // （「我未回关对方」那栏有 5102 人），错的是每行右边这个标签。
    // 现在按 classify 的真实集合逐行判定，兜底不再假设「互关」。
    function tagFor(u, t, cls) {
      const tt = (s) => { try { const f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; // i18n：形参 t 是页签值，译文改走 tt
      const C = cls || {};
      if (!C.__mg) {
        const idx = (arr) => {
          const m = {};
          (arr || []).forEach((x) => { if (x && x.id != null) m[String(x.id)] = 1; });
          return m;
        };
        C.__mg = { mut: idx(C.mutual), nb: idx(C.notback), idt: idx(C.idont) };
      }
      const sid = String(u && u.id);
      const isMut = !!C.__mg.mut[sid];
      if (t === 'star') return '<span class="mut-tag star">' + tt('★ 特别') + '</span>'; // 第三十五轮 E：关系标签 t() 只包文本（此前整段 HTML 作键查不到、英日残留中文）
      // v1.9.79：受限/封禁标记在所有页签都优先展示，免得在「互关」页签里被标成「互关」看不出来
      if (MC.RESTRICTED.indexOf(u.interstitial) >= 0) {
        return '<span class="mut-tag warn">' + (u.interstitial === 'suspended' ? tt('疑似封禁') : tt('账号受限')) + '</span>';
      }
      // v1.9.103：两个方向的单方面未互关，文案要对仗、不能都叫「未回关」：
      // 粉丝页＝我未回关对方（「未回关对方」）；关注页＝对方未回关我（「对方未回关」）。
      if (t === 'idont') return '<span class="mut-tag real">' + tt('未回关对方') + '</span>';
      if (t === 'ever' || t === 'notback') {
        if (u.followingCount === 0) return '<span class="mut-tag warn">' + tt('关注数0') + '</span>';
        return '<span class="mut-tag real">' + (t === 'ever' ? tt('已取关我') : tt('对方未回关')) + '</span>';
      }
      // 全集页签：每行都要回答「这个人跟我是哪种关系」，不能含糊
      let rel;
      if (t === 'followers') {
        rel = isMut ? '<span class="mut-tag ok">' + tt('互关') + '</span>'
          : '<span class="mut-tag real" title="' + tt('对方关注了你，你没有回关').replace(/"/g, '&quot;') + '">' + tt('未回关对方') + '</span>';
      } else if (t === 'following') {
        rel = isMut ? '<span class="mut-tag ok">' + tt('互关') + '</span>'
          : (C.__mg.nb[sid]
            ? '<span class="mut-tag real" title="' + tt('你关注了他，他没有回关你').replace(/"/g, '&quot;') + '">' + tt('对方未回关') + '</span>'
            : '<span class="mut-tag" title="' + tt('X 没有返回这个人的回关状态，不做推断').replace(/"/g, '&quot;') + '">' + tt('未知') + '</span>');
      } else {
        // 其余页签（互关/全部）：只有真在互关集合里才标互关
        rel = isMut ? '<span class="mut-tag ok">' + tt('互关') + '</span>' : '<span class="mut-tag">—</span>';
      }
      // v1.9.100：蓝V徽章已统一移到 @ID 后面（所有页签都渲染，见 idBadge）。
      // 最右栏只保留关系标签——原来在这里徽章，但多个页签提前 return 时根本显示不出来，
      // 且和 ID 后的徽章重复。蓝V 与关系仍是两件事，只是分开放：ID 后看认证、最右看关系。
      return rel;
    }
    // X 官方蓝V 徽章（22×22 的八角星 + 白勾）。内联 SVG：不加载外部图片、
    // 不发请求、不受 CSP 限制，颜色用 X 的品牌蓝 #1d9bf0。
    // 用户要求「直接用 X 这个蓝V 标志」，所以行标签和简介卡都换成它，不再用文字胶囊。
    const VB_PATH = 'M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246' +
      '.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882' +
      '-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017' +
      '-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436' +
      '-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443' +
      ' 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245' +
      '-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878' +
      '.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569' +
      '.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164' +
      '.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903' +
      'c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428' +
      ' 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z';
    function vbIcon(title, gold) {
      return '<span class="mut-vbwrap" title="' + esc(title || t('X 蓝V 认证')) + '">' +
        '<svg class="mut-vb' + (gold ? ' gold' : '') + '" viewBox="0 0 22 22" aria-hidden="true">' +
        '<path d="' + VB_PATH + '"/></svg></span>';
    }
    // v1.9.100：认证徽章统一放到 @ID 后面（X 官方「名字后跟徽章」的原生位置）。
    // 原来只在最右栏 tagFor() 里显示，但那个函数在「未回关/已取关/未回关对方/特别」
    // 等页签会提前 return，压根走不到徽章逻辑——所以那些列表一个蓝V都看不到。
    // 放到 ID 后这一行所有页签都渲染，才能真正做到「所有列表都有」。
    function idBadge(u) {
      if (!u) return '';
      const ico = u.blue ? vbIcon(t('X 蓝V 认证'))
        : (u.verified ? vbIcon(t('X 认证账号'), true) : '');
      return ico ? '<span class="mut-idbadge">' + ico + '</span>' : '';
    }
    // ===== v1.9.86：头像/昵称 → 打开 X 主页；悬停 → 简介卡 =====
    // 简介卡全部用本地已存字段（bio / 粉丝 / 关注 / 注册 / 最后更新），
    // 不发任何请求、不往 X 页面注入任何东西 —— 与「X 页面零 UI」的口径一致。
    let cardEl = null, cardTimer = 0, cardHideTimer = 0, cardId = '', curRows = [], curCls = null;
    function ymText(ts) {
      if (typeof ts !== 'number') return '';
      if (ts === 0) return t('从未发推');
      const d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      const m = d.getMonth() + 1;
      return d.getFullYear() + '-' + (m < 10 ? '0' + m : m);
    }
    function openProfile(handle) {
      const h = String(handle || '').replace(/^@/, '').trim();
      if (!h) return;
      const url = 'https://x.com/' + encodeURIComponent(h);
      // tabs.create 不需要 tabs 权限（只有读 url/title 才需要），不新增权限
      try { chrome.tabs.create({ url: url }); }
      catch (e) { try { window.open(url, '_blank'); } catch (e2) {} }
    }
    // 关系标签：先看是不是互关（classify 的 mutual 集合），再看 X 自己给的 followed_by。
    // followedBy 为 null 表示 X 没返回这个字段 —— 不猜，宁可不显示。
    // v1.9.92：措辞统一成「谁对谁」。原来 followedBy=false 写「已关注」，看着像
    // 「我已经关注了他」，实际语义是「他还没回关我」，粉丝页里尤其容易读反。
    function relLabel(u, cls) {
      if (!u) return '';
      const has = (arr) => ((arr || []).some((x) => String(x.id) === String(u.id)));
      if (has(cls && cls.mutual)) return t('互相关注');
      if (has(cls && cls.idont)) return t('你未回关 TA');
      if (u.followedBy === false) return t('TA 未回关你');
      if (u.followedBy === true) return t('TA 关注了你');
      return '';
    }
    function hideCard() {
      if (cardEl) cardEl.style.display = 'none';
      cardId = '';
    }
    function ensureCard() {
      if (cardEl) return cardEl;
      const d = document.createElement('div');
      d.className = 'mut-card';
      // 鼠标移进卡片本身不算离开，否则卡片一动就消失、里面的「打开主页」点不到
      d.addEventListener('mouseenter', () => { clearTimeout(cardHideTimer); });
      // 第十六轮 B：卡片头像 404（已删账号/_400x400 缺失）换既有 mc-av0 占位
      d.addEventListener('error', (e) => {
        const img = e.target;
        if (img && img.tagName === 'IMG' && img.classList.contains('mc-av')) {
          const ph = document.createElement('span');
          ph.className = 'mc-av mc-av0';
          img.replaceWith(ph);
        }
      }, true);
      d.addEventListener('mouseleave', () => { cardHideTimer = setTimeout(hideCard, 160); });
      d.addEventListener('click', (e) => {
        if (!e.target || !e.target.closest) return;
        const b = e.target.closest('[data-goprofile]');
        if (b) { openProfile(b.dataset.goprofile); hideCard(); }
      });
      // 滚动/改窗口大小时卡片会脱锚，直接收起，别让它飘在半空
      window.addEventListener('scroll', hideCard, { capture: true, passive: true }); // r54a passive
      window.addEventListener('resize', hideCard, { passive: true });
      document.body.appendChild(d);
      cardEl = d;
      return d;
    }
    function showCard(id, anchor) {
      let u = null;
      for (let i = 0; i < curRows.length; i++) if (String(curRows[i].id) === String(id)) { u = curRows[i]; break; }
      if (!u) return;
      const el = ensureCard();
      // 头像从 _normal(48px) 换 _400x400，卡片上才不糊。第十六轮 B：
      // 只认 twimg 两域（任意 https 头像改 _400x400 必 404）、
      // _mini/_bigger 同升、无扩展名不拼。
      const av = u.avatar && /^https:\/\/(?:pbs|abs)\.twimg\.com\//i.test(String(u.avatar))
        ? String(u.avatar).replace(/_(?:mini|normal|bigger|200x200)(\.[a-z]+)(\?.*)?$/i, '_400x400$1$2')
        : (u.avatar ? String(u.avatar) : '');
      const nm = u.name || (u.handle ? '@' + u.handle : String(u.id));
      const bio = String(u.bio || '').trim();
      const rel = relLabel(u, curCls);
      const badge = u.blue ? vbIcon(t('X 蓝V 认证'))
        : (u.verified ? vbIcon(t('X 认证账号'), true) : '');
      const meta = [
        typeof u.createdAt === 'number' ? t('注册 ') + ymText(u.createdAt) : '',
        typeof u.lastActive === 'number' ? t('最后更新 ') + ymText(u.lastActive) : '',
        typeof u.posts === 'number' ? t('发推 ') + u.posts : ''
      ].filter(Boolean).join(' · ');
      el.innerHTML =
        '<div class="mc-top">' +
          (av ? '<img class="mc-av" src="' + esc(av) + '" alt="" referrerpolicy="no-referrer">'
              : '<span class="mc-av mc-av0"></span>') +
          (rel ? '<span class="mc-rel">' + esc(rel) + '</span>' : '') +
        '</div>' +
        '<div class="mc-nm">' + esc(nm) + badge + '</div>' +
        '<div class="mc-hd">@' + esc(u.handle || u.id) + '</div>' +
        // 老数据没有 bio（v1.9.86 之前扫的），写清楚，别让人以为这号真没简介
        (bio ? '<div class="mc-bio">' + esc(bio) + '</div>'
             : '<div class="mc-bio mc-dim">' + (typeof u.createdAt === 'number'
                 ? t('（无简介）') : t('（简介需重新检测后补齐）')) + '</div>') +
        '<div class="mc-nums"><b>' + ((typeof u.followingCount === 'number' || (typeof u.followingCount === 'string' && u.followingCount.trim() !== '')) && Number.isFinite(Number(u.followingCount)) ? Number(u.followingCount) : '—') + // 第三十六轮 E：计数只认数字/数字串，true/''/[] 不再显示成 1/0（同 background strictNumBg）
          t('</b> 正在关注　<b>') + ((typeof u.followers === 'number' || (typeof u.followers === 'string' && u.followers.trim() !== '')) && Number.isFinite(Number(u.followers)) ? Number(u.followers) : '—') + t('</b> 关注者</div>') +
        (meta ? '<div class="mc-meta">' + esc(meta) + '</div>' : '') +
        '<button class="mc-go" data-goprofile="' + esc(u.handle || '') + '">' + t('打开主页 ↗') + '</button>'; // 第三十五轮 E：t() 不包 HTML
      // 先量尺寸再定位：靠右/靠下放不下就翻到左侧/上方
      el.style.display = 'block';
      el.style.visibility = 'hidden';
      const rect = anchor.getBoundingClientRect();
      const W = el.offsetWidth || 300, H = el.offsetHeight || 200;
      let left = rect.left - 8;
      if (left + W > window.innerWidth - 10) left = Math.max(10, window.innerWidth - W - 10);
      let top = rect.bottom + 8;
      if (top + H > window.innerHeight - 10) top = Math.max(10, rect.top - H - 8);
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
      el.style.visibility = 'visible';
      cardId = String(id);
    }
    function hookProfile(box, rows, cls) {
      curRows = rows; curCls = cls;
      // box 只重建 innerHTML，元素本身不变 → 委托只绑一次，翻页也有效
      if (box.__mcHooked) return;
      box.__mcHooked = true;
      // 第十六轮 B：列表头像 404 换同尺寸占位，不留破图、不跳布局
      box.addEventListener('error', (e) => {
        const img = e.target;
        if (img && img.tagName === 'IMG' && img.closest && img.closest('.mut-row')) {
          const ph = document.createElement('span');
          ph.className = 'mut-av0';
          ph.setAttribute('aria-hidden', 'true');
          img.replaceWith(ph);
        }
      }, true);
      box.addEventListener('click', (e) => {
        if (!e.target || !e.target.closest) return;
        const t = e.target.closest('[data-card]');
        if (!t) return;
        e.preventDefault();
        openProfile(t.dataset.h || '');
        hideCard();
      });
      box.addEventListener('mouseover', (e) => {
        if (!e.target || !e.target.closest) return;
        const t = e.target.closest('[data-card]');
        if (!t) return;
        clearTimeout(cardTimer); clearTimeout(cardHideTimer);
        const id = t.dataset.card;
        if (cardId === String(id) && cardEl && cardEl.style.display !== 'none') return;
        // 320ms 延迟：只是划过列表去找复选框时不弹卡
        cardTimer = setTimeout(() => showCard(id, t), 320);
      });
      box.addEventListener('mouseout', (e) => {
        if (!e.target || !e.target.closest) return;
        const t = e.target.closest('[data-card]');
        if (!t) return;
        if (e.relatedTarget && t.contains(e.relatedTarget)) return;
        clearTimeout(cardTimer);
        cardHideTimer = setTimeout(hideCard, 220);
      });
    }
    // v1.9.94：本页还有没补查过的账号就自动补一次。
    // 只补当前这一页（最多 50 个），同一页 10 分钟内不重复；整轮检测进行中让路。
    // 用户仍可随时点「补查本页更新」强制重查。
    function autoDeepSchedule(rows, todo) {
      if (!autoDeepOn || autoDeepBusy || !todo.length) return;
      if (ST && ST.scanning) return;
      const key = tab + '|' + page + '|' + rows.map((u) => u.id).join(',');
      if (Date.now() - (autoDeepDone[key] || 0) < 10 * 60 * 1000) return;
      if (autoDeepTimer && autoDeepKey === key) return;   // 已排队，别再重置倒计时
      const keepTab = tab, keepPage = page;
      clearTimeout(autoDeepTimer);
      autoDeepKey = key;
      autoDeepTimer = setTimeout(() => {
        autoDeepTimer = 0; autoDeepKey = '';
        if (!autoDeepOn || autoDeepBusy) return;
        if (tab !== keepTab || page !== keepPage) return;  // 用户已经翻页，这页不再补
        const use = todo.slice(0, 50).map((u) => ({ id: String(u.id), handle: u.handle || '' }));
        if (!use.length) return;
        autoDeepBusy = true;
        autoDeepDone[key] = Date.now();
        setStatusText(t('正在自动补查本页 ') + use.length + t(' 个账号的最后更新时间与互动次数…'));
        cmd({ cmd: 'deepPage', items: use }, (r) => {
          autoDeepBusy = false;
          if (r && r.ok === false) {
            // 没真的发起（正在检测 / X 页面没开着）→ 撤掉记录，下次渲染再试，别锁十分钟
            delete autoDeepDone[key];
            setStatusText(r.busy ? t('正在检测中，这一轮结束后会自动补查本页') : (r.error || t('自动补查未发起')));
            return;
          }
          setTimeout(loadAndRender, 800);
        });
      }, 900);
    }
    function render() {
      const box = mut('mutList'); if (!box) return;
      const r = filtered();
      // v1.9.102：时段按钮点击后给出即时反馈——显示当前时段命中数。
      // 之前列表和页签计数都不随时段变（计数用未筛选的 cls），点了像没反应。
      const pc = mut('mutPeriodCount');
      if (pc) {
        const d0 = Number(period);
        const label = isFinite(d0) && d0 > 0 ? (t('近') + d0 + t('天')) : t('全部');
        const tot = Object.keys((ST && ST.following) || {}).length +
          Object.keys((ST && ST.followers) || {}).length;
        pc.textContent = ' ' + label + ' ' + r.list.length + '/' + tot;
      }
      const total = Math.max(1, Math.ceil(r.list.length / PAGE_SIZE));
      page = Math.min(Math.max(0, page), total - 1);
      const rows = r.list.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
      const dgi = (ST && ST.diag) || {};
      // v1.9.82：列表被截断时，靠粉丝列表算出来的分类必然偏少。
      // 这时不能把 0 当成结论——直接显示「—」，并在空态说清原因。
      const fanTrunc = !!dgi.fanTrunc, folTrunc = !!dgi.folTrunc;
      const unsure = (k) => (k === 'idont' && fanTrunc) || (k === 'ever' && (fanTrunc || folTrunc));
      mut('mutTabs').querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', b.dataset.tab === tab);
        const k = b.dataset.tab;
        b.dataset.base = t(TABS[k] || k); /* 每次按当前语言取，勿缓存翻译前中文 */
        const n = unsure(k) ? '—' : (r.cls[k] || []).length;
        b.textContent = b.dataset.base + ' ' + n;
      });
      const canBulk = tab === 'notback' || tab === 'ever' || tab === 'idont';
      let html = '';
      if (!rows.length) {
        let tip = ST && ST.lastScanAt ? t('这个筛选下没有数据') : t('尚未检测，点上方「开始检测」即可列出全部关系');
        if ((verify.acc1y || verify.acc3y) && verify.old15y) {
          // v1.9.101：「注册不足 1/3 年」与「注册超过 15 年」互斥，勾选必然空集
          tip = t('「注册不足 1 年 / 3 年」和「注册超过 15 年」不可能同时成立，去掉其中一个再看');
        } else if (verify.inactive1y && !r.hasActivity) {
          // v1.9.81：最后发推时间要靠深度检测补查，没查过时列表里根本没有这个字段
          tip = t('「超过 1 年未更新」要先补查最后发推时间：勾着这个条件点「开始检测」，读完列表后会自动补查（较慢）');
        } else if (tab === 'idont' && ST && ST.lastScanAt) {
          // 反向核对：粉丝数远大于这里的人数，说明粉丝列表没读全（被限流截断）
          const g = ST.diag || {};
          tip = t('关注你的人里没有你未回关的') +
            (g.fanTrunc || (g.fan && g.fanTotal && g.fan < g.fanTotal * 0.9)
              ? t('；但粉丝列表被截断了（只读到 ') + (g.fan || 0) + '/' + (g.fanTotal || '?') +
                '，' + (g.fanPages || 0) + t(' 页后停），这一类的数字不可信，请稍后重新检测')
              : t('（当前筛选条件下）')) + '。';
        } else if (tab === 'ever' && ST && ST.lastScanAt) {
          // v1.9.81：这一类靠「历次检测」比对得来，第一次检测时没有历史可比，必然为空。
          // 之前只显示「这个筛选下没有数据」，看起来就像功能坏了。
          const g = ST.diag || {};
          if (g.fanTrunc || g.folTrunc) {
            tip = t('列表被截断了（关注 ') + (g.fol || 0) + '/' + (g.folTotal || '?') +
              t('，粉丝 ') + (g.fan || 0) + '/' + (g.fanTotal || '?') + t('），这一类的数字不可信，请稍后重新检测。');
          } else if (g.everPool > 0) {
            // v1.9.90：池子里有记录却没人进来，说明是「真的没人取关」，说清楚而不是让人以为没算
            tip = t('本地已记录 ') + g.everPool + t(' 个曾经互关过的账号，这次检测它们仍然都在关注你——') +
              t('也就是说这段时间没有人取消回关。之后有人取关你，会出现在这里。');
          } else {
            tip = t('「曾互关，现已取关我」靠历次检测比对得出：第一次检测时还没有历史可比，必然为空。') +
              t('之后再检测一次，中途把你取关的人才会出现在这里。');
          }
        } else if (verify.inactive1y && r.hasActivity && ST && ST.lastScanAt) {
          tip = t('已补查的账号里，没有超过 1 年未更新的；想看更多请重新检测（每次最多补查 150 个）');
        } else if (verify.reply10 && verify.reply0) {
          // 互斥：不可能同时「>10 次」和「0 次」
          tip = t('「互动次数大于 10」和「互动次数为 0」不可能同时成立，去掉其中一个再看');
        } else if ((verify.reply10 || verify.reply0) && !r.hasRep) {
          tip = t('「互动次数」要先补查回复往来：勾着这个条件点「开始检测」，读完列表后会自动补查（较慢）');
        } else if ((verify.reply10 || verify.reply0) && r.hasRep && ST && ST.lastScanAt) {
          tip = t('已补查的账号里没有符合互动次数条件的。注意只统计对方最近约 40 条动态，更早的往来不算；') +
            t('想看更多请重新检测（每次最多补查 150 个）');
        } else if (verify.suspect && ST && ST.lastScanAt) {
          // v1.9.101：筛选只认 X 主动返回的受限标记；关注/粉丝列表接口大多不带这个字段，
          // 0 命中是常态而非「没有受限账号」，必须说清楚，否则看起来像筛选坏了。
          tip = t('这个筛选只认 X 自己返回的账号受限标记（suspended / fake_account / timeout）。') +
            t('X 的关注/粉丝列表通常不返回该字段，因此这里为 0 不代表列表里没有受限账号；') +
            t('若有人在列表里被标成「账号受限/疑似封禁」，重新检测后就会出现在这里。');
        } else if ((verify.acc1y || verify.acc3y || verify.old15y) && ST && ST.lastScanAt) {
          // v1.9.78：注册时间是新加的字段，旧版本扫描的结果里没有，别让用户误以为「真的没有」
          const hasDate = (r.cls.all || []).some((x) => typeof x.createdAt === 'number');
          tip = hasDate ? t('这个筛选下没有符合注册时间条件的账号')
            : t('这批结果里没有注册时间（旧版本扫描的），请点「开始检测」重新扫一次');
        }
        html = '<div class="mut-empty">' + tip + '</div>';
      }
      for (let i = 0; i < rows.length; i++) {
        const u = rows[i];
        html += '<div class="mut-row">' +
          (canBulk ? '<input type="checkbox" data-sel="' + esc(u.id) + '"' + (selected.has(u.id) ? ' checked' : '') + '>' : '') +
          // v1.9.86：头像和昵称都可点（打开主页）、可悬停（简介卡）
          (u.avatar && /^https:\/\//i.test(u.avatar) ? '<img src="' + esc(u.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-card="' +
            esc(u.id) + '" data-h="' + esc(u.handle || '') + '">' : '') +
          '<div class="who"><b data-card="' + esc(u.id) + '" data-h="' + esc(u.handle || '') +
          t('" title="点击打开 @') + esc(u.handle || u.id) + t(' 的主页">@') + esc(u.handle || u.id) + idBadge(u) + '</b><span>' + esc(u.name || '') +
          (Number.isFinite(strictNumOpt(u.followers)) ? t(' · 粉丝 ') + strictNumOpt(u.followers) : '') + regText(u) + actText(u) + chatText(u) + '</span></div>' + // 第三十七轮 E：同第三十六轮 mc-nums，''/true/[] 不再显示粉丝 0/1
          tagFor(u, tab, r.cls) +
          (canBulk ? '<button data-ignore="' + esc(u.id) + '">' + t('忽略') + '</button>' : '') +
          '</div>';
      }
      if (r.locked && r.totalInTab > r.limit) {
        html += '<div class="mut-empty">' + t('🔒 免费版每类只显示前 ') + r.limit + t(' 条（本类共 ') +
          r.totalInTab + t(' 条，计数不受影响）。Pro 解锁全量列表 + 筛选/星标，在「注册许可」分组激活。') + '</div>';
      }
      box.innerHTML = html;
      hookProfile(box, rows, r.cls);
      const pg = mut('mutPg');
      // v1.9.81：每页底部加「全选本页」，方便整页批量取关。
      // 只在可勾选的页签（未回关/已取关/未回关对方）出现，全选状态可一键取消。
      const allSel = rows.length > 0 && rows.every((u) => selected.has(u.id));
      // v1.9.83：本页还有几个「没查过最后更新时间」的账号。
      // 列表接口不返回这个字段，只能逐个补查；按页补 20 个几秒就好，不用为看一列数字跑完整轮。
      const todoDeep = rows.filter((u) => typeof u.lastActive !== 'number');
      const deepBtn = rows.length
        ? '<button class="mut-pgdeep" data-deep="' + todoDeep.length + '">' +
          (todoDeep.length ? t('补查本页更新 ') + todoDeep.length : t('重查本页更新')) + '</button>'
        : '';
      pg.innerHTML = (canBulk
        ? '<button class="mut-pgall" data-selall="' + (allSel ? '0' : '1') + '">' +
          (allSel ? t('取消全选本页') : t('全选本页')) + '</button>'
        : '') +
        '<button id="mutPgPrev"' + (page <= 0 ? ' disabled' : '') + '>' + t('上一页') + '</button>' +
        '<span>' + (page + 1) + ' / ' + total + '</span>' +
        '<button id="mutPgNext"' + (page >= total - 1 ? ' disabled' : '') + '>' + t('下一页') + '</button>' +
        // v1.9.84：列表可能上百页（3000 人大约 60 页，关注多的更多），一路点「下一页」不现实。
        // 加「跳至第 N 页」+「尾页」：输入框回车或失焦即跳，越界值由 goPage 夹到合法范围。
        '<span class="mut-pgjump">' + t('跳至') + '<input id="mutPgInput" type="number" min="1" max="' + total +
          '" value="' + (page + 1) + '" inputmode="numeric" aria-label="' + t('跳转到第几页') + '">' + t('页') + '</span>' +
        '<button id="mutPgLast"' + (page >= total - 1 ? ' disabled' : '') + '>' + t('尾页') + '</button>' +
        deepBtn;
      // 统一入口：夹到 [1, total] 再换算成 0 基下标；没变化时顺手把输入框改回规范值
      const goPage = (n) => {
        const p = Math.min(Math.max(1, Math.floor(Number(n) || 1)), total) - 1;
        if (p === page) {
          const inp = mut('mutPgInput');
          if (inp) inp.value = String(page + 1);
          return;
        }
        page = p; render();
      };
      const jin = mut('mutPgInput');
      if (jin) {
        jin.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); goPage(jin.value); }
        });
        jin.addEventListener('change', () => goPage(jin.value));
      }
      mut('mutPgLast').addEventListener('click', () => goPage(total));
      // v1.9.94：进到某一页就把这一页还没查过的补上，不用再手动点按钮
      autoDeepSchedule(rows, todoDeep);
      const dp = pg.querySelector('[data-deep]');
      if (dp) dp.addEventListener('click', () => {
        // 有没查过的就只查这些；全都查过了就整页重查（用户可能想看最新的）
        const use = (todoDeep.length ? todoDeep : rows).map((u) => ({ id: String(u.id), handle: u.handle || '' }));
        if (!use.length) return;
        findXTab((id) => {
          if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
          cmd({ cmd: 'deepPage', items: use }, (r) => {
            if (r && r.ok === false) setStatusText(r.error || t('指令发送失败'));
            else { setStatusText(t('正在补查本页 ') + use.length + t(' 个账号的最后更新时间…')); setTimeout(loadAndRender, 500); }
          });
        });
      });
      const sa = pg.querySelector('[data-selall]');
      if (sa) sa.addEventListener('click', () => {
        const want = sa.dataset.selall === '1';
        for (let i = 0; i < rows.length; i++) {
          if (want) selected.add(rows[i].id); else selected.delete(rows[i].id);
        }
        render();
      });
      // 翻页不清空已选：跨页累积才能真正一次性批量取关（切页签时才清空）
      mut('mutPgPrev').addEventListener('click', () => { page--; render(); });
      mut('mutPgNext').addEventListener('click', () => { page++; render(); });
      box.querySelectorAll('[data-sel]').forEach((c) => c.addEventListener('change', () => {
        if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
        mut('mutSelCount').textContent = t('已选 ') + selected.size + t(' 人');
        mut('mutBulk').disabled = !selected.size;
      }));
      box.querySelectorAll('[data-ignore]').forEach((b) => b.addEventListener('click', () => {
        cmd({ cmd: 'ignore', id: b.dataset.ignore }, (r) => { if (r && r.ok === false) setStatusText(r.error || t('指令发送失败')); setTimeout(loadAndRender, 120); });
      }));
      mut('mutSelCount').textContent = t('已选 ') + selected.size + t(' 人');
      mut('mutBulk').disabled = !selected.size;
      const on = ST && ST.mutualTracker !== false;
      mut('mutPageState').textContent = ST && ST.lastScanAt ? (t('上次检测：') + new Date(ST.lastScanAt).toLocaleString(L3('zh-CN', 'en-US', 'ja-JP'))) : ''; // 第二十轮 B：按界面语言，此前浏览器 locale
      // v1.9.81：一行诊断。「某两类为 0」时，先看这里就知道是列表没读全还是本来就没有。
      const dg = mut('mutDiag');
      if (dg) {
        const g = ST && ST.diag;
        if (!g) dg.textContent = '';
        else {
          // v1.9.85：把「为什么停下来」翻成人话。只写「未读全」等于没说，
          // 「第 N 页起返回空」和「已到底」需要完全不同的处置。
          const whyTxt = (end, emptyAt) => {
            switch (String(end || '')) {
              case 'empty': return (emptyAt ? t('第 ') + emptyAt + t(' 页起返回空') : t('中途返回空')) + t('，疑似被 X 限流');
              case 'cursor-same': return t('翻页游标不前进（X 侧不再给下一页）');
              case 'no-cursor': return t('已读到最后一页');
              case 'scroll': return t('已用滚动补齐');
              case 'rate': return t('被 X 限流');
              // v1.9.88：备用编号会自动轮换、也会从页面脚本里重新定位；
              // 两轮都失败说明页面里的旧脚本也被清了 —— 刷新一次 X 页面就能重新抓到真实编号。
              case 'qid': return t('接口编号已自动更换仍失效，请到 X 页面按 F5 刷新后重试');
              case 'parse': return t('返回结构异常，X 可能改版');
              case 'err': return t('请求出错');
              case 'stop': return t('已手动停止');
              default: return '';
            }
          };
          let line = '本次读到：关注 ';
          line = t(line) + g.fol + (g.folTotal ? '/' + g.folTotal : '') +
            t(' · 粉丝 ') + g.fan + (g.fanTotal ? '/' + g.fanTotal : '') +
            t(' · 互关 ') + g.mutual + t(' · 未回关我 ') + g.notback +
            t(' · 我未回关 ') + g.idont + t(' · 曾互关 ') + g.ever;
          // v1.9.90：把「历史互关池」摆出来自证。ever 恒 0 时用户无法判断是没数据还是算错，
          // 看到「历史互关记录 3882 条」就能明白：池子在，只是这次没人取关你。
          if (typeof g.everPool === 'number') {
            line += t('（历史互关池 ') + g.everPool + t(' 条') +
              (g.ever === 0 && g.everPool > 0 ? t('，这次没人取消回关') : '') + '）';
          }
          // v1.9.127：曾互关里拆出账号异常的（受限/封禁/关注清零）——那不是对方主动取关，别让用户误会
          try {
            const folMap = (typeof ST !== 'undefined' && ST && ST.following) || {};
            const everMap = (typeof ST !== 'undefined' && ST && ST.everMutual) || {};
            let everAbn = 0;
            for (const eid in everMap) {
              if (!Object.prototype.hasOwnProperty.call(everMap, eid)) continue;
              const eu = folMap[eid];
              if (eu && eu.followedBy === false &&
                  (MC.RESTRICTED.indexOf(eu.interstitial) >= 0 || eu.followingCount === 0)) everAbn++;
            }
            if (everAbn > 0) line += t('（其中 ') + everAbn + t(' 个账号异常，非主动取关）');
          } catch (e) {}
          // v1.9.94：粉丝侧蓝V 为 0 而关注侧不为 0，说明粉丝那条通道这次没返回认证字段
          // （不是你真的没有蓝V 粉丝）。这条不写清楚，用户只会觉得「又没好」。
          if (typeof g.fanBlue === 'number' && typeof g.folBlue === 'number') {
            line += t('　（蓝V：关注 ') + g.folBlue + t(' / 粉丝 ') + g.fanBlue + '）';
            if (g.fanBlue === 0 && g.folBlue > 0 && !(g.fanVerified > 0)) {
              line += t('　粉丝列表这次没返回认证字段：请在 X 页面按 F5 刷新后重新点「开始检测」');
            }
          } else if (g.fan) {
            // 旧版本扫描存下来的结果里没有这两个计数：该有的字段当时就没解析出来
            line += t('　（这批结果是旧版本扫的，蓝V 标记要重新检测一次才会补上）');
          }
          const fw = whyTxt(g.fanEnd, g.fanEmptyAt);
          if (fw && g.fanEnd !== 'no-cursor') line += t('　（粉丝') + fw + '）';
          if (!g.complete && !fw) line += t('　（列表未读全）');
          // v1.9.88：编号失效时会自动降级到 v1.1 备用通道，读到了就说明一下，别让人以为是 GraphQL 读的
          if (g.fanVia === 'rest') line += t('　（粉丝经备用通道读取）');
          // v1.9.87：粉丝列表被截断时，滚动补齐到底成没成，必须直接说，
          // 并给出「下一步点哪里」——否则用户只能反复点开始检测、结果一模一样。
          const fs = String(g.fanScroll || '');
          if (fs === 'offpage') {
            line += t('　（检测时选中的 X 标签页不在粉丝页，自动滚动补齐用不上：点下方「打开我的粉丝页」，') +
              t('停几秒后回来再点「开始检测」）');
          } else if (fs === 'ok') {
            line += t('　（已用滚动补齐 ') + (g.fanScrollN || 0) + t(' 个）');
          } else if (fs === 'empty') {
            line += t('　（已在粉丝页滚动补齐，X 没再加载出新数据，这是它的硬限制）');
          } else if (fs === 'err') {
            line += t('　（滚动补齐失败，请刷新 X 页面后重试）');
          }
          dg.textContent = line;
        }
      }
      // v1.9.85：粉丝列表被截断又不在粉丝页时，滚动兜底用不上——给一个直达入口，
      // 别让用户自己去翻 X 的菜单。点开会新开标签页，本页的设置不会丢。
      const ofw = mut('mutOpenFanWrap');
      if (ofw) {
        const d0 = (ST && ST.diag) || {};
        // v1.9.87：只要粉丝列表不可信就露出这个入口（截断 / 不在粉丝页 / 未读全）
        ofw.hidden = !(ST && ST.me && (!d0.complete || d0.fanTrunc || d0.fanScroll === 'offpage'));
      }
      // v1.9.105：状态文字与按钮单独抽出来，运行态小 key 变化时只跑这一段，
      // 不再把 1.6 万账号重算一遍（那正是取关时电脑卡顿的来源）。
      applyRunUI();
    }
    function applyRunUI() {
      // v1.9.75：storage 里的 scanning 是持久值，页面刷新/扩展重载/请求挂死后会残留成僵尸。
      // 超过 90 秒没有任何进度写入，就认定上次检测已中断，恢复「开始检测」并把话说清楚。
      const stale = !!(ST && ST.scanning && (!ST.savedAt || Date.now() - ST.savedAt > 90000));
      const scanningNow = !!(ST && ST.scanning && !stale);
      if (stale) setStatusText(t('上次检测已中断（超过 1 分半无任何进展），点「开始检测」可重新开始'));
      else setStatusText(ST && ST.uiStatus ? ST.uiStatus : (ST && ST.lastScanAt ? t('就绪') : t('尚未检测')));
      // v1.9.104：取关原来没有僵尸判定。取关循环只活在 X 标签页内存里，页面退出后
      // storage 里的 bulking=true 和「取关中 20/25」会永久残留，重开设置页就像卡死。
      // 与检测同口径：超过 90 秒没有进度落盘就判定中断，并真正把状态清掉（不是只改显示）。
      if (ST && ST.bulking && (!ST.savedAt || Date.now() - ST.savedAt > 90000)) {
        clearLocalBulking(t('上次取关已中断（超过 1 分半无进展），残留状态已清除；已取关的不会回滚，请刷新后重新勾选剩余账号'));
      }
      mut('mutScan').hidden = scanningNow;
      mut('mutStop').hidden = !scanningNow;
      mut('mutBulk').hidden = !!(ST && ST.bulking);
      mut('mutBulkStop').hidden = !(ST && ST.bulking);
    }
    function loadAndRender() { loadST(() => render()); }

    // 绑定操作
    mut('mutScan').addEventListener('click', () => {
      findXTab((id) => {
        if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
        cmd({ cmd: 'scan', verify: Object.assign({}, verify) }, (r) => {
          if (r && r.ok === false) setStatusText(r.error || t('指令发送失败'));
          else { setStatusText(t('已发出检测指令…')); setTimeout(loadAndRender, 400); }
        });
      });
    });
    // v1.9.105：本地清运行态只写小 key，不写整包关系数据
    function writeLocalRun(msg) {
      if (!ST) return;
      const run = {
        uiStatus: msg != null ? msg : (ST.uiStatus || ''),
        scanning: !!ST.scanning,
        bulking: !!ST.bulking,
        deep: !!ST.deep,
        savedAt: Date.now()
      };
      try { chrome.storage.local.set({ [RUN_KEY]: run }, () => {}); } catch (e) {}
    }
    // v1.9.75：停止必须「一定有反馈」——原来把返回结果直接丢给 loadAndRender，
    // 错误被吞掉、界面又只重读 storage 里的旧值，表现就是点停止毫无反应。
    function clearLocalScanning(msg) {
      setStatusText(msg);
      try { mut('mutScan').hidden = false; mut('mutStop').hidden = true; } catch (e) {}
      if (!ST) return;
      ST.scanning = false;
      ST.uiStatus = msg;
      ST.savedAt = Date.now();
      writeLocalRun(msg);
    }
    // v1.9.104：取关版的本地兜底。X 标签页已关闭 / 扩展刚更新时指令发不出去，
    // 也要把按钮和状态恢复，不能让用户对着「停止取关」反复点。
    function clearLocalBulking(msg) {
      setStatusText(msg);
      try { mut('mutBulk').hidden = false; mut('mutBulkStop').hidden = true; } catch (e) {}
      if (!ST) return;
      ST.bulking = false;
      ST.uiStatus = msg;
      ST.savedAt = Date.now();
      writeLocalRun(msg);
    }
    mut('mutStop').addEventListener('click', () => {
      setStatusText(t('正在停止…'));
      cmd({ cmd: 'stop' }, (r) => {
        if (r && r.ok === false) {
          // 页面里的助手没应答（扩展更新后未刷新 x.com 最常见），本地也清掉，避免一直卡住
          clearLocalScanning((r.error || t('停止指令发送失败')) + t('（已清除本地检测状态）'));
          return;
        }
        clearLocalScanning(t('已停止检测（可重新开始）'));
        setTimeout(loadAndRender, 600);
      });
    });
    mut('mutRefresh').addEventListener('click', () => { loadAndRender(); reconcileScanning(); });
    // v1.9.85：一键打开自己的粉丝页。滚动兜底只在那两个页面能生效，
    // 而大多数人是在设置页点检测——不给入口，这条兜底等于永远触发不了。
    // v1.9.87：只补读粉丝列表。关注列表一般能读全、也最费时间（五千人要翻五十多页），
    // 而「我未回关 / 曾互关」只取决于粉丝列表 —— 给它一条单独的短路径。
    mut('mutFanOnly').addEventListener('click', () => {
      findXTab((id) => {
        if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
        cmd({ cmd: 'scan', verify: Object.assign({}, verify, { onlyFollowers: true }) }, (r) => {
          if (r && r.ok === false) setStatusText(r.error || t('指令发送失败'));
          else {
            setStatusText(t('只补读粉丝列表中…（若提示不在粉丝页，请先点上方的「打开我的粉丝页」）'));
            setTimeout(loadAndRender, 600);
          }
        });
      });
    });
    mut('mutOpenFan').addEventListener('click', () => {
      const me = String((ST && ST.me) || '').replace(/^@/, '');
      if (!me) {
        setStatusText(t('还不知道你的账号：请先在 X 打开一次自己的主页，再回来检测一次'));
        return;
      }
      xTabId = null;   // 让下次扫描重新探测，优先挑停在列表页的那个标签页
      try {
        chrome.tabs.create({ url: 'https://x.com/' + encodeURIComponent(me) + '/followers' });
        setStatusText(t('已在新标签页打开你的粉丝页；停留几秒让它加载，再回本页点「开始检测」'));
      } catch (e) { setStatusText(t('打开失败：') + String(e)); }
    });
    mut('mutBulk').addEventListener('click', async () => {
      let ids = Array.from(selected);
      if (!ids.length) return;
      // v1.9.129 注册许可门控：免费版批量取关 10 个/天/账号（本地按自然日+账号分桶计数），Pro 不限量。
      // 配额先扣后发：发送前预扣并落盘，指令回执失败则退回，防失败也吃额度/成功漏计。
      const QUOTA_KEY = (window.XAM && window.XAM.storageKeys && window.XAM.storageKeys.UNFOLLOW_QUOTA_KEY) || 'xam_unfollow_quota_v1'; // round10 单一来源
      const today = new Date().toDateString();
      const quotaAcctRaw = String((ST && ST.me) || '').trim().replace(/^@+/, '').toLowerCase();
      const quotaAcct = /^[a-z0-9_]{1,15}$/.test(quotaAcctRaw) ? quotaAcctRaw : '_unknown'; // 第三十二轮 E：脏 me（如 __proto__）不作配额桶键，防原型键写入失效/串桶
      const quotaNum = (v) => { const n = strictNumOpt(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; }; // 第三十七轮 E：已用额度只认数字/数字串，true/[10] 不吃掉免费额度（同 license unfollowRemaining）
      const quotaOf = (q) => {
        if (!q || q.date !== today) return 0;
        if (q.accounts && typeof q.accounts === 'object' && !Array.isArray(q.accounts)) return quotaNum(q.accounts[quotaAcct]);
        return quotaNum(q.count); // 旧版全局计数迁移：保守归到当前账号
      };
      const quotaWrite = (delta) => new Promise((resolve) => {
        try {
          chrome.storage.local.get([QUOTA_KEY], (r) => {
            if (chrome.runtime && chrome.runtime.lastError) { resolve(false); return; }
            const q = (r && r[QUOTA_KEY]) || {};
            const accounts = q.date === today && q.accounts && typeof q.accounts === 'object' && !Array.isArray(q.accounts) ? Object.assign({}, q.accounts) : {};
            if (q.date === today && !q.accounts && quotaNum(q.count)) accounts[quotaAcct] = quotaNum(q.count);
            accounts[quotaAcct] = Math.max(0, quotaNum(accounts[quotaAcct]) + (typeof delta === 'number' && Number.isFinite(delta) ? Math.trunc(delta) : 0)); // 第三十七轮 E：delta 只认有限数字
            chrome.storage.local.set({ [QUOTA_KEY]: { date: today, accounts: accounts } },
              () => resolve(!(chrome.runtime && chrome.runtime.lastError)));
          });
        } catch (e) { resolve(false); }
      });
      let quotaUsed = 0;
      if (LIC()) await LIC().ready();
      if (!licPro()) {
        quotaUsed = await new Promise((resolve) => {
          try {
            chrome.storage.local.get([QUOTA_KEY], (r) => {
              if (chrome.runtime && chrome.runtime.lastError) { resolve(10); return; } // 读失败按额度已满 fail-closed
              resolve(quotaOf(r && r[QUOTA_KEY]));
            });
          } catch (e) { resolve(10); }
        });
        const remaining = LIC() ? LIC().unfollowRemaining(false, quotaUsed) : Math.max(0, 10 - Math.floor(Math.max(0, Number(quotaUsed) || 0))); // 第三十轮 E：与 license-core 同取整
        if (remaining <= 0) {
          setStatusText(t('🔒 免费版批量取关今日额度已用完（10 个/天），明天恢复；Pro 不限量，在「注册许可」分组激活。'));
          return;
        }
        if (ids.length > remaining) {
          setStatusText(t('免费版今日还可批量取关 ') + remaining + t(' 个，本次只取关勾选中的前 ') + remaining + t(' 个；Pro 不限量。'));
          ids = ids.slice(0, remaining);
        }
      }
      // v1.9.127：选中里含异常账号（受限/封禁/关注清零）时，确认框单独说一句——它们不是主动取关你的
      const abnormal = ids.filter((id) => {
        const u = (ST && ST.following && ST.following[id]) || {};
        return MC.RESTRICTED.indexOf(u.interstitial) >= 0 || u.followingCount === 0;
      });
      // v1.9.91：间隔改成随机区间，确认框要说清「不是固定节拍」和大概要跑多久
      const gapTxt = verify.gentle ? '8–20' : '5–15';
      const avgSec = verify.gentle ? 14 : 10;
      const estMin = Math.max(1, Math.ceil(ids.length * avgSec / 60));
      if (!window.confirm(t('确定取关选中的 ') + ids.length + t(' 个账号？\n') +
        (abnormal.length ? t('注意：其中 ') + abnormal.length + t(' 个是异常账号（受限或已清空关注），不是主动取关你的，取关它们只是清理列表。\n') : '') +
        t('每个间隔 ') + gapTxt + t(' 秒随机') + (verify.gentle ? t('（温和模式）') : '') +
        t('，预计约 ') + estMin + t(' 分钟。\n') +
        t('执行顺序会打乱（不按列表顺序挨个来，更像手动操作），取关的人就是你勾选的这些。\n') +
        t('过程中可点「停止取关」，连续失败 3 次会自动停。\n') +
        t('这是会修改你关注关系的写操作。'))) return;
      if (!licPro()) {
        const reserved = await quotaWrite(ids.length); // 先扣
        if (!reserved) { setStatusText(t('保存失败，请重试')); return; }
      }
      cmd({ cmd: 'bulk', ids: ids, gentle: verify.gentle === true }, async (r) => {
        if (!r || r.ok === false) {
          if (!licPro()) await quotaWrite(-ids.length); // 失败退回预扣
          setStatusText((r && r.error) || t('指令发送失败'));
        } else {
          setStatusText(t('已发出取关指令…')); setTimeout(loadAndRender, 300);
        }
      });
    });
    // v1.9.104：原来回调直接丢给 loadAndRender，失败被吞、storage 还是旧的「取关中」，
    // 表现为点停止毫无反应。现在任何结果都给反馈并清本地状态。
    mut('mutBulkStop').addEventListener('click', () => {
      setStatusText(t('正在停止取关…'));
      cmd({ cmd: 'stopBulk' }, (r) => {
        const msg = (r && r.ok === false)
          ? (r.error || t('停止指令发送失败')) + t('（已清除本地取关状态）')
          : t('取关已停止：已执行的不会回滚，点「刷新本地数据」更新名单');
        clearLocalBulking(msg);
        setTimeout(loadAndRender, 600);
      });
    });
    mut('mutTabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab; page = 0; selected.clear(); render();
    }));
    // v1.9.129：免费版筛选区禁用 + 锁标说明；激活/清除注册许可后即时恢复并重渲染
    function applyMutLock() {
      const pro = licPro();
      document.querySelectorAll('.mut-filters input, .mut-bar button[data-period], #mutQuery').forEach((el) => {
        el.disabled = !pro;
        el.title = pro ? '' : lockMsg(t('关系梳理筛选/星标'));
      });
      const bar = document.querySelector('.mut-filters');
      if (bar) bar.style.opacity = pro ? '' : '0.55';
    }
    applyMutLock();
    if (LIC()) LIC().ready().then(() => { applyMutLock(); render(); });
    try {
      window.addEventListener('xam-license-change', () => { applyMutLock(); render(); });
    } catch (e) {}
    mut('mutQuery').addEventListener('input', (e) => {
      query = e.target.value; page = 0; render();
      mut('mutQuery').focus();
    });
    document.querySelectorAll('.mut-bar button[data-period]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.period === 'custom') {
        const inp = mut('mutCustomDays'); inp.style.display = ''; inp.focus();
        period = 'custom';
      } else {
        period = Number(b.dataset.period); page = 0; // 第三十五轮 E：与下方自定义天数同全串解析
        mut('mutCustomDays').style.display = 'none';
        document.querySelectorAll('.mut-bar button[data-period]').forEach((x) => x.classList.toggle('on', x === b));
        render();
      }
    }));
    mut('mutCustomDays').addEventListener('change', (e) => {
      // 第三十五轮 E：文本框全串解析（同 settings strictNum/第三十四轮 popup）——
      // parseInt 把手输 1e3 洗成 1 天、30abc 洗成 30 天；空/非数字不改 period
      const raw = String(e.target.value == null ? '' : e.target.value).trim();
      let n = raw === '' ? NaN : Number(raw);
      // 第十七轮 E：自定义天数封顶 3650 并回填（此前任意大数原样进 period）
      if (isFinite(n) && n > 0) { n = Math.max(1, Math.round(n)); period = Math.min(3650, n); e.target.value = String(period); page = 0; render(); }
    });
    [['mutFBlue', 'blue'], ['mutFOther', 'other'], ['mutFNone', 'none'], ['mutF48', 'protect48'],
      ['mutFF10k', 'ff10000'], ['mutFF5k', 'ff5000'], ['mutFF2k', 'ff2000'],
      ['mutFAcc1y', 'acc1y'], ['mutFAcc3y', 'acc3y'], ['mutFOld15y', 'old15y'], ['mutFSuspect', 'suspect'],
      ['mutFIdle1y', 'inactive1y'], ['mutFReply10', 'reply10'], ['mutFReply0', 'reply0']].forEach(([id, key]) => {
      mut(id).addEventListener('change', (e) => {
        verify[key] = e.target.checked; page = 0;
        // 勾上任一个「要补查」的条件时说明代价（要比别人多跑一轮请求），别让用户莫名觉得变慢
        if (key === 'inactive1y' || key === 'reply10' || key === 'reply0') {
          try {
            const need = !!(verify.inactive1y || verify.reply10 || verify.reply0);
            mut('mutIdleHint').style.display = need ? '' : 'none';
          } catch (err) {}
        }
        render();
      });
    });

    // v1.9.89：温和模式。不是筛选条件（不影响读到的内容），只把请求节奏放慢，
    // 所以不放进上面那组筛选数组，单独绑一次即可。
    mut('mutFGentle').addEventListener('change', (e) => {
      verify.gentle = !!e.target.checked;
    });

    // v1.9.105：运行态（每 2 秒一次）只更新状态文字与按钮；
    // 只有业务名单真的变了（MUT_KEY）才 loadAndRender 重算 1.6 万账号。
    try {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        if (changes[RUN_KEY]) {
          const run = changes[RUN_KEY].newValue || {};
          if (!ST) ST = {};
          RUN_FIELDS.forEach((k) => { if (run[k] !== undefined) ST[k] = run[k]; });
          applyRunUI();
          return;
        }
        if (changes[MUT_KEY]) loadAndRender();
      });
    } catch (e) {}
    // v1.9.75：打开面板时用 X 页面里的真实运行态校正一次 storage。
    // 只采信明确的 scanning:false——页面说没在扫，而 storage 还留着 scanning=true，
    // 就是扩展重载/刷新留下的僵尸，直接清掉，免得按钮一直显示「停止检测」。
    function reconcileScanning() {
      cmd({ cmd: 'stat' }, (r) => {
        if (!r || r.ok !== true || r.scanning !== false) return;
        if (!ST || !ST.scanning) return;
        clearLocalScanning(t('已停止检测（上次检测残留状态已自动清除）'));
      });
    }
    // v1.9.94：自动补查开关。存独立 key，不和「正在跑的检测」抢写同一份状态。
    try {
      chrome.storage.local.get([AUTO_KEY], (r) => {
        autoDeepOn = !(r && r[AUTO_KEY] === false);
        const el = mut('mutFAutoDeep');
        if (el) el.checked = autoDeepOn;
      });
    } catch (e) {}
    const fa = mut('mutFAutoDeep');
    if (fa) fa.addEventListener('change', (e) => {
      autoDeepOn = !!e.target.checked;
      try { chrome.storage.local.set({ [AUTO_KEY]: autoDeepOn }, () => {}); } catch (err) {}
      if (autoDeepOn) render();
      else setStatusText(t('已关闭自动补查（仍可手动点「补查本页更新」）'));
    });
    loadAndRender();
    setTimeout(reconcileScanning, 600);
  })();

  /* ================= 注册许可（v1.9.129）=================
   * 离线验签（license-core.js）：输入密钥 → 本地验签 → 显示档位/到期日；可清除。
   * 密钥只存本机 storage，不进 settings、不随数据导出。 */
  (function initLicensePanel() {
    const statusEl = $('licStatus');
    if (!statusEl || !LIC()) return;
    // v1.9.231：Pro 权益精灵三件套 + Pro Mini 接到注册许可区（此前只定义未生效）
    try {
      const SP = window.XAM && window.XAM.aiSpriteCore;
      if (SP && !document.getElementById('licPerks')) {
        const row = document.createElement('div');
        row.id = 'licPerks'; row.className = 'lic-perks';
        row.innerHTML = '<span class="lic-perk">' + (SP.PERK_MASCOT_SVGS.sync || '') + t('云同步') + '</span>' +
          '<span class="lic-perk">' + (SP.PERK_MASCOT_SVGS.wand || '') + t('AI 棒') + '</span>' +
          '<span class="lic-perk">' + (SP.PERK_MASCOT_SVGS.pack || '') + t('分身包') + '</span>' +
          '<span class="lic-perk">' + (SP.PRO_MASCOT_MINI_SVG || '') + 'Pro</span>';
        statusEl.parentNode.insertBefore(row, statusEl);
        // 第二十四轮 E：服务端未上线勿宣称——云同步/官方分身包/Pro 云端
        // 出稿当前不是已解锁权益（monetization-config 33 项清单为准），
        // 精灵图标只作原版权益位保留，旁注诚实降级。
        const sn = document.createElement('p');
        sn.className = 'note'; sn.id = 'licServerNote';
        sn.textContent = L3('注：云同步、官方分身包与 Pro 云端出稿需服务端上线后启用，当前未上线，不计入已解锁权益；Pro 解锁清单见下方说明。',
          'Note: cloud sync, curated persona packs and Pro cloud drafting need the server, which is not live yet; they are not unlocked benefits for now. See the Pro list below.',
          '注：クラウド同期・公式分身パック・Pro クラウド生成はサーバー未公開のため現在は未解放です。Pro の解放一覧は下記をご覧ください。');
        statusEl.parentNode.insertBefore(sn, statusEl);
      }
    } catch (e) {}
    function renderLic() {
      const st = LIC().state();
      let text, cls = 'is-info';
      if (st.status === 'pro' && st.kind === 'lifetime') {
        text = t('✅ Pro 已激活：终身版，永不过期'); cls = 'is-ok';
      } else if (st.status === 'pro') {
        const days = Math.max(0, Math.ceil((st.exp - Date.now()) / 86400000));
        text = t('✅ Pro 已激活：到期日 ') + new Date(st.exp).toLocaleDateString(L3('zh-CN', 'en-US', 'ja-JP')) +
          t('（还剩 ') + days + (days === 1 ? L3(' 天）', ' day left)', ' 日）') : t(' 天）')) + (days <= 7 ? t('，记得续费') : '');
        cls = days <= 7 ? 'is-warn' : 'is-ok';
      } else if (st.status === 'expired') {
        text = t('⏰ 注册许可已过期（到期日 ') + new Date(st.exp).toLocaleDateString(L3('zh-CN', 'en-US', 'ja-JP')) +
          t('），已降级为免费版；输入新密钥即可恢复 Pro'); cls = 'is-warn';
      } else if (st.status === 'invalid') {
        text = t('❌ 密钥无效：签名校验没通过，请核对是否复制完整（XH1. 开头的一整串）'); cls = 'is-error';
      } else {
        text = t('当前为免费版。输入 Pro 注册密钥后点「激活」即可解锁全部 Pro 功能。');
      }
      statusEl.textContent = text;
      statusEl.className = 'mut-status ' + cls;
    }
    LIC().onChange(renderLic);
    LIC().ready().then(renderLic);
    renderLic();
    $('licActivate').addEventListener('click', async () => {
      const key = ($('licKey').value || '').trim();
      if (!key) { statusEl.textContent = t('请先粘贴注册密钥'); statusEl.className = 'mut-status is-warn'; return; }
      statusEl.textContent = t('正在本地验签…'); statusEl.className = 'mut-status is-busy';
      const r = await LIC().save(key);
      if (r.ok) $('licKey').value = '';
      renderLic();
      // 第三十二轮 E：格式/签名/落盘失败必须当场报错——此前 save 失败走
      // refresh 回旧状态，renderLic 只显示免费版/旧 Pro，用户以为没点上
      if (!r.ok && r.reason === 'expired') {
        statusEl.textContent = t('⏰ 这枚密钥已过期（到期日 ') + new Date(r.payload.exp).toLocaleDateString(L3('zh-CN', 'en-US', 'ja-JP')) + t('），请使用新的密钥');
        statusEl.className = 'mut-status is-warn';
      } else if (!r.ok && r.reason === 'storage') {
        statusEl.textContent = t('❌ 密钥有效但保存失败，请重试');
        statusEl.className = 'mut-status is-error';
      } else if (!r.ok && r.reason === 'format') {
        // 第九轮 D：格式错与签名错分开说——前者多半粘错内容，后者是串被改动
        statusEl.textContent = L3('❌ 这不像一枚注册密钥：应是 XH1. 开头的一整串，请确认没有粘错内容、没有漏掉首尾',
          '❌ This does not look like a license key: it should be one long string starting with XH1. — check you pasted the right text, in full',
          '❌ ライセンスキーらしくありません：XH1. で始まる一続きの文字列のはずです。貼り間違いや欠けがないか確認してください');
        statusEl.className = 'mut-status is-error';
      } else if (!r.ok) {
        statusEl.textContent = L3('❌ 密钥校验没通过：复制看似完整但内容可能被改动或不是本产品的密钥，请从购买处重新复制一整串再试',
          '❌ Key verification failed: it looks complete but may have been altered, or is not a key for this product — copy the full string again from where you bought it',
          '❌ キーの検証に失敗しました：欠けはなさそうですが改変されたか別製品のキーかもしれません。購入元から一続きでコピーし直してください');
        statusEl.className = 'mut-status is-error';
      }
    });
    $('licClear').addEventListener('click', async () => {
      const r = await LIC().clear();
      $('licKey').value = '';
      renderLic();
      // 第三十二轮 E：清除落盘失败不再装已清除（状态仍 Pro 时如实报错）
      if (r && r.persisted === false) {
        statusEl.textContent = t('❌ 清除注册许可失败，请重试');
        statusEl.className = 'mut-status is-error';
      }
    });
  })();

  /* ================= 网站联动（v1.9.126）=================
   * 配对与三类推送的指挥台。令牌在 background 里保管，本层只发指令、看结果：
   * 配对/推送走 chrome.runtime 消息（xam_bridge_*）；账号快照与限流自查要借
   * X 页面的登录会话，广播 xam_bridge_cmd 找标签页（与关系梳理同款套路：
   * 无 tabs 权限，靠 content script 回 ping 定位）。判定与形状全在 BridgeCore。 */
  (function initBridgePanel() {
    const BC = window.XAM && window.XAM.BridgeCore;
    const MUT_KEY = 'xam_mutual_v1';
    let xTabId = null;
    let paired = false;
    let pairing = false;
    let bridgeBusy = false; // 第十七轮 B：同步类动作防连点（慢网/限流时重复推送只会加重）

    function setMsg(t) {
      const m = $('brgMsg'); if (!m) return;
      const s = String(t || '');
      m.textContent = s;
      let state = 'info';
      if (/失败|错误|失效|不对|过期|没找到|没认出|没读到|还没有/.test(s)) state = 'error';
      else if (/正在|请先|请稍候/.test(s)) state = 'busy';
      else if (/成功|已同步/.test(s)) state = 'ok';
      else if (/注意|无法判定|近似/.test(s)) state = 'warn';
      m.className = 'mut-status is-' + state;
    }
    function bg(msg) {
      return new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage(msg, (r) => {
            void chrome.runtime.lastError;
            resolve(r || { ok: false, status: 0 });
          });
        } catch (e) { resolve({ ok: false, status: 0 }); }
      });
    }
    // 桥接域名为可选权限：点击首句同步申请（已授权不弹窗），拒绝不往下走
    function requestBridgePerm(cb) {
      requestOriginPerm('https://xhelper.pages.dev/*', (granted) => {
        if (!granted) setMsg(t('未授权访问 xhelper.pages.dev，网站联动无法进行；再点一次并允许站点访问即可'));
        cb(granted);
      });
    }
    async function refreshState() {
      const r = await bg({ type: 'xam_bridge_status' });
      paired = !!(r && r.paired);
      const st = $('brgState');
      if (st) {
        st.textContent = paired
          ? t('已配对') + (r.paired_at ? '（' + new Date(r.paired_at).toLocaleString(L3('zh-CN', 'en-US', 'ja-JP')) + '）' : '')
          : t('未配对');
      }
      const un = $('brgUnpair');
      if (un) un.hidden = !paired;
      return paired;
    }
    // 广播 ping 定位注入了 bridge.js 的 X 标签页（回包带 path 的优先，与关系梳理同口径）
    function findXTab(cb) {
      try {
        chrome.tabs.query({}, (tabs) => {
          const list = tabs || [];
          const cached = (xTabId != null && list.some((t) => t.id === xTabId)) ? xTabId : null;
          let left = list.length, found = cached, done = false;
          const finish = () => { if (!done) { done = true; cb(found); } };
          if (!left) { finish(); return; }
          list.forEach((t) => {
            try {
              chrome.tabs.sendMessage(t.id, { type: 'xam_bridge_cmd', cmd: 'ping' }, (r) => {
                void chrome.runtime.lastError;
                if (r && r.ok === true && found == null) found = t.id;
                if (--left === 0) finish();
              });
            } catch (e) { if (--left === 0) finish(); }
          });
        });
      } catch (e) { cb(null); }
    }
    function tabCmd(cmdName, cb) {
      let done = false;
      const finish = (r) => { if (!done) { done = true; clearTimeout(timer); cb(r); } };
      // 第十七轮 B：X 页无回音必收尾（页内单请求 20s 封顶、双请求 40s，这里 45s 兜底）
      const timer = setTimeout(() => finish({ ok: false, error: t('X 页面响应超时：网络太慢或页面卡住，刷新 X 页面后重试') }), 45000);
      findXTab((id) => {
        if (id == null) {
          finish({ ok: false, error: t('没找到已加载助手的 X 标签页，请先打开 x.com 并刷新，登录本人账号后重试') });
          return;
        }
        xTabId = id;
        try {
          chrome.tabs.sendMessage(id, { type: 'xam_bridge_cmd', cmd: cmdName }, (r) => {
            const err = chrome.runtime.lastError;
            if (err) { xTabId = null; finish({ ok: false, error: t('X 标签页已失效，请刷新后重试') }); return; }
            finish(r || { ok: false, error: t('X 页面没有回音，请刷新页面后重试') });
          });
        } catch (e) { xTabId = null; finish({ ok: false, error: t('X 标签页已失效，请刷新后重试') }); }
      });
    }
    // 统一推送出口：401 时 background 已清令牌，这里同步刷新状态并给冻结文案
    async function push(kind, payload) {
      // v1.9.129：网站联动同步为 Pro（过开发者服务器）；配对本身免费，同步动作查 Pro。
      await (LIC() ? LIC().ready() : Promise.resolve());
      if (!licPro()) return { ok: false, error: lockMsg(t('网站联动同步')) };
      const r = await bg({ type: 'xam_bridge_push', kind: kind, payload: payload });
      if (r && r.ok) return { ok: true };
      const e = BC.pushErrorFor(r && r.status, r && r.error);
      if (e.dead) refreshState();
      return { ok: false, error: e.error };
    }
    async function requirePaired() {
      if (paired) return true;
      const now = await refreshState();
      if (!now) setMsg(t('还没有配对：请先在上方粘贴网站生成的配对码并点「配对」'));
      return now;
    }

    async function doPair() {
      if (pairing) return;
      pairing = true;
      const pairBtn0 = $('brgPair');
      const wasFocused = pairBtn0 && document.activeElement === pairBtn0;
      if (pairBtn0) pairBtn0.disabled = true;
      try { await doPairOnce(); } finally {
        pairing = false;
        const b = $('brgPair');
        if (b) {
          b.disabled = false;
          if (wasFocused && (!document.activeElement || document.activeElement === document.body)) b.focus({ preventScroll: true });
        }
      }
    }
    async function doPairOnce() {
      const permOk = await new Promise((resolve) => requestBridgePerm(resolve));
      if (!permOk) return;
      if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
      const code = (($('brgCode') && $('brgCode').value) || '').trim();
      if (!BC.isValidState(code)) {
        setMsg(t('配对码格式不对：请回网站「设置 · 插件配对」复制完整的配对码（32 个字符）'));
        return;
      }
      if (!confirm(t('确定配对吗？配对本身不会同步任何数据；之后只有你亲手点同步按钮，才会把对应数据发到网站。'))) {
        setMsg(t('已取消配对'));
        return;
      }
      setMsg(t('正在配对…'));
      const r = await bg({ type: 'xam_bridge_pair', state: code });
      if (r && r.ok) {
        if ($('brgCode')) $('brgCode').value = '';
        await refreshState();
        setMsg(t('配对成功。尚未同步任何数据，需要时请手动点下方同步按钮。'));
      } else {
        setMsg(BC.pairErrorFor(r && r.status, r && r.error));
      }
    }
    async function doUnpair() {
      await bg({ type: 'xam_bridge_unpair' });
      await refreshState();
      setMsg(t('已断开配对（本地令牌已清除；网站那边的数据可用网站的「断开配对」一并删除）'));
    }
    async function doFollowback() {
      if (bridgeBusy) return;
      bridgeBusy = true;
      try { await doFollowbackOnce(); } finally { bridgeBusy = false; }
    }
    async function doFollowbackOnce() {
      const permOk = await new Promise((resolve) => requestBridgePerm(resolve));
      if (!permOk) return;
      if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
      if (!(await requirePaired())) return;
      const st = await new Promise((resolve) => {
        try {
          chrome.storage.local.get([MUT_KEY], (r) => resolve((r && r[MUT_KEY]) || null));
        } catch (e) { resolve(null); }
      });
      const payload = BC.buildFollowbackPayload(st, '');
      if (!payload) {
        setMsg(t('还没有检测结果可同步：请先到「关系梳理」组点一次「开始检测」，跑完再回来同步'));
        return;
      }
      setMsg(t('正在同步回关结果…'));
      const r = await push('followback', payload);
      setMsg(r.ok
        ? t('回关结果已同步到网站：@') + payload.handle + t('，未回关 ') + payload.not_following_back.length + t(' 人')
        : r.error);
    }
    function doAnalytics(fromPair) {
      if (bridgeBusy) return;
      bridgeBusy = true;
      (async () => {
        try { await doAnalyticsOnce(fromPair); } finally { bridgeBusy = false; }
      })();
    }
    async function doAnalyticsOnce(fromPair) {
      await (async () => {
        if (!fromPair) { const permOk = await new Promise((resolve) => requestBridgePerm(resolve)); if (!permOk) return; }
        if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
        if (!(await requirePaired())) return;
        if (!fromPair) setMsg(t('正在从你的主页读取粉丝/关注数…'));
        await new Promise((resolve) => tabCmd('analytics', async (r) => {
          try {
            if (!r || !r.ok) {
              setMsg(r && r.error ? r.error : t('账号快照没取到'));
              return;
            }
            const p = await push('analytics', r.payload);
            setMsg(p.ok
              ? t('账号快照已同步：@') + r.payload.handle + t(' · 粉丝 ') + r.payload.followers + t(' · 关注 ') + r.payload.following
              : p.error);
          } finally { resolve(); }
        }));
      })();
    }
    function doShadowban() {
      if (bridgeBusy) return;
      bridgeBusy = true;
      (async () => {
        try { await doShadowbanOnce(); } finally { bridgeBusy = false; }
      })();
    }
    async function doShadowbanOnce() {
      await (async () => {
        const permOk = await new Promise((resolve) => requestBridgePerm(resolve));
        if (!permOk) return;
        if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
        if (!(await requirePaired())) return;
        setMsg(t('正在 X 页面里做限流自查（只查你本人）…'));
        await new Promise((resolve) => tabCmd('shadowban', async (r) => {
          try {
          if (!r || !r.ok) {
            setMsg(r && r.error ? r.error : t('限流自查没跑成'));
            return;
          }
          const tests = r.payload.tests || {};
          const label = (x) => ({ ok: t('正常'), warn: t('存疑'), ban: t('疑似受限'), unknown: t('无法判定') }[x && x.status] || t('无法判定'));
          const localResult = t('限流自查结果：搜索 ') + label(tests.search) + t(' · 搜索建议 ') + label(tests.search_suggestion) +
            t(' · 回复降权 ') + label(tests.ghost) + t('（回复降权会话内无法可靠推断，固定为无法判定）');
          const p = await push('shadowban', r.payload);
          // 自查免费、结果同步属 Pro：未激活时照样给本地结果，只说明没同步
          setMsg(p.ok ? localResult + t(' · 已同步到网站') : localResult + ' · ' + p.error);
          } finally { resolve(); }
        }));
      })();
    }

    const pairBtn = $('brgPair');
    if (pairBtn) pairBtn.addEventListener('click', doPair);
    const unBtn = $('brgUnpair');
    if (unBtn) unBtn.addEventListener('click', doUnpair);
    const pf = $('brgPushFollowback');
    if (pf) pf.addEventListener('click', doFollowback);
    const pa = $('brgPushAnalytics');
    if (pa) pa.addEventListener('click', () => doAnalytics(false));
    const ps = $('brgPushShadowban');
    if (ps) ps.addEventListener('click', doShadowban);
    // 关系梳理卡里的同名入口：与本卡的「同步回关结果」共用同一条路径
    const ms = $('mutSyncSite');
    if (ms) ms.addEventListener('click', doFollowback);
    refreshState().then((p) => {
      if (!p) setMsg(t('尚未配对：配对码在网站「设置 · 插件配对」里生成'));
    });
  })();

  // 账号情报小选项卡：五节（基本显示/悬停卡与淡化/布局与数量/标签开关/内容方向词典）点标签切换，默认第一个
  const intelTabs = Array.prototype.slice.call(document.querySelectorAll('.intel-tab'));
  const intelPanels = Array.prototype.slice.call(document.querySelectorAll('[data-intel-panel]'));
  intelTabs.forEach((b) => {
    b.id = 'intel-tab-' + b.dataset.intelTab;
    const pn = intelPanels.find((x) => x.dataset.intelPanel === b.dataset.intelTab);
    if (pn) {
      pn.id = 'intel-panel-' + b.dataset.intelTab;
      b.setAttribute('aria-controls', pn.id);
      pn.setAttribute('aria-labelledby', b.id);
    }
  });
  const selectIntelTab = (key) => {
    intelTabs.forEach((b) => {
      const on = b.dataset.intelTab === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1; // roving：Tab 只停选中节，方向键切换
    });
    intelPanels.forEach((pn) => { pn.hidden = pn.dataset.intelPanel !== key; });
  };
  intelTabs.forEach((b) => b.addEventListener('click', () => selectIntelTab(b.dataset.intelTab)));
  const intelTablist = document.querySelector('.intel-tabs');
  if (intelTablist) intelTablist.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const i = intelTabs.indexOf(document.activeElement);
    if (i < 0) return;
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? intelTabs.length - 1
      : (i + (e.key === 'ArrowRight' ? 1 : -1) + intelTabs.length) % intelTabs.length;
    e.preventDefault();
    selectIntelTab(intelTabs[j].dataset.intelTab);
    intelTabs[j].focus();
  });
  if (intelTabs.length) selectIntelTab((intelTabs.find((b) => b.classList.contains('on')) || intelTabs[0]).dataset.intelTab);

  // 卡片手风琴：点击标题展开，同组内一次只展开一个；标题可键盘操作（Enter/空格 + aria-expanded）
  document.querySelectorAll('.group').forEach((grp) => {
    const cards = Array.prototype.slice.call(grp.querySelectorAll('.card'));
    const syncAria = () => cards.forEach((c) => {
      const hd = c.querySelector('.card-hd');
      if (hd) hd.setAttribute('aria-expanded', c.classList.contains('open') ? 'true' : 'false');
    });
    cards.forEach((card) => {
      const hd = card.querySelector('.card-hd');
      if (!hd) return;
      hd.tabIndex = 0;
      hd.setAttribute('role', 'button');
      const toggle = () => {
        const isOpen = card.classList.contains('open');
        cards.forEach((c) => c.classList.remove('open'));
        if (!isOpen) card.classList.add('open');
        syncAria();
      };
      hd.addEventListener('click', toggle);
      hd.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });
    syncAria();
  });

  /* ===== 创作者收益 v1.9.153（借鉴 XGuru）：资格免费，RPM/Top 为 Pro ===== */
  (function initEarnings(){
    const EC=window.XAM&&window.XAM.EarningsCore; if(!EC||!$('earnVf'))return;
    const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
    const KEY='xam_earnings_v1'; const ids=['earnVf','earnVi','earnDaily','earnPremium','earnHistory','earnCurViews','earnTotalViews'];
    const num=id=>{const raw=String($(id).value==null?'':$(id).value).trim();const v=raw===''?NaN:Number(raw);return isFinite(v)?Math.min(1000000000,Math.max(0,v)):null;}; // 第十七轮 E：min=0 只拦步进不拦手输负数，渲染/资格判定按 0 钳；第二十三轮 E：上限同控件 max=1e9 钳；第三十五轮 E：全串解析（同 strictNum），空串回 null 不洗成 0（日均可选框）
    const fmt=n=>n==null?'—':Math.round(n).toLocaleString('en-US');
    const bar=(label,cur,goal)=>'<div class="earn-row"><span>'+label+'</span><b>'+fmt(cur)+' / '+fmt(goal)+'</b></div><div class="earn-bar"><i style="width:'+Math.min(100,goal?cur/goal*100:0)+'%"></i></div>';
    // 第十七轮 E：落盘封长与 maxlength 同口径
    function save(){const o={};ids.forEach(id=>o[id]=$(id).type==='checkbox'?$(id).checked:String($(id).value).slice(0,id==='earnHistory'?20000:32));try{chrome.storage.local.get(KEY,r=>{const cur=(r&&r[KEY]&&typeof r[KEY]==='object')?r[KEY]:{};chrome.storage.local.set({[KEY]:Object.assign({},cur,o)});});}catch(e){}} // round6 读-合并-写保留 legacy 字段
    function render(){
      const e=EC.eligibility({premium:$('earnPremium').checked,verifiedFollowers:num('earnVf')||0,verifiedImpressions90d:num('earnVi')||0,dailyVerifiedImpressions:num('earnDaily')});
      $('earnElig').innerHTML=bar(t('认证粉丝'),num('earnVf')||0,500)+bar(t('90 天认证浏览'),num('earnVi')||0,500000)+
        '<div class="earn-note">'+($('earnPremium').checked?t('✅ Premium 已开通'):t('⬜ Premium 未开通（资格必需）'))+' · '+(e.eligible?t('🎉 三项全达标，可以申请开通收益'):t('尚未达标'))+(e.estimatedDays?t(' · 按当前日均预计约 ')+e.estimatedDays+t(' 天达标'):t(' · 填日均认证浏览后估算达标天数'))+'</div>';
      if(!licPro()){$('earnRpm').innerHTML='<div class="earn-note">'+lockMsg(t('RPM 校准'))+'</div>';return;}
      const parsed=EC.parsePayoutLines($('earnHistory').value||'');
      const cal=EC.rpmCalibration(parsed.rows);
      const cyc=EC.cycleInfo(Date.now());
      if(!cal){$('earnRpm').innerHTML='<div class="earn-note">'+t('填至少一行历史到账（日期 金额 认证浏览）后校准你的 RPM；没有历史数据就不估算，绝不套固定系数。')+(parsed.skippedCount?t(' 已跳过无法解析的行：')+parsed.skippedCount:'')+'</div>';}
      else{const est=EC.estimate({rpm:cal.rpm,currentVerifiedViews:num('earnCurViews')});
        $('earnRpm').innerHTML='<div class="earn-row"><span>'+t('你的 RPM（每千认证浏览）')+'</span><span class="earn-big">$'+cal.rpm.toFixed(3)+'</span></div>'+
        '<div class="earn-note">'+t('校准样本 ')+cal.sampleCount+t(' 期 · 本期预估 ')+(est==null?t('（填本期认证浏览后显示）'):'$'+est.toFixed(2))+' · '+t('本周期剩余约 ')+cyc.remainingDays+t(' 天（周二截点，14 天周期）')+'</div>'+
        '<div class="earn-bar"><i style="width:'+Math.round(cyc.progress*100)+'%"></i></div>';}
    }
    ids.forEach(id=>$(id).addEventListener('input',()=>{save();render();}));
    try{chrome.storage.local.get(KEY,r=>{const o=r&&r[KEY];if(o&&typeof o==='object')ids.forEach(id=>{if(o[id]!=null){if($(id).type==='checkbox')$(id).checked=o[id]===true;else if(typeof o[id]==='string'||typeof o[id]==='number')$(id).value=o[id];}});render();});}catch(e){render();} // 第三十六轮 E：回填只认布尔/字符串/数字，脏存量 'false' 不再勾上 Premium、对象不洗成 [object Object] 进输入框
    if(LIC())LIC().onChange(render);
    // v1.9.155：高级估算渲染（只读自动同步的 daily/payouts，纯函数）
    function renderAdv(m){
      const box=$('earnAdv'); if(!box||!EC||!EC.rpmBands)return;
      const daily=(m&&m.daily)||null, payouts=(m&&m.payouts)||null;
      if(!licPro()){box.innerHTML='<div class="earn-note">'+lockMsg(t('区间校准与滚动达标天数'))+'</div>';return;}
      if(!daily||!payouts||!payouts.length){box.innerHTML='<div class="earn-note">'+t('打开数据分析页与收益页后，这里会用你的历史到账反算 RPM 区间、并按 90 天窗口滚动估算达标天数；现在数据不足，不猜。')+'</div>';return;}
      const bands=EC.rpmBands(daily,payouts);
      const eta=EC.etaDaysRolling(daily,EC.THRESHOLDS.verifiedImpressions90d);
      const r90=EC.rolling90(daily), tr7=EC.trend7(daily);
      let html='<b>'+t('高级估算（个人数据校准）')+'</b>';
      if(bands){
        const mode=bands.mode==='exact'?t('整期样本'):t('部分样本按日均补全');
        html+='<div class="earn-row" title="'+t('RPM = 各期实发合计 ÷ 对应 14 天认证浏览合计 × 1000；区间取各期单价最低与最高。')+'"><span>'+t('个人 RPM 区间')+'</span><b>$'+bands.lo.toFixed(3)+' – $'+bands.hi.toFixed(3)+'</b></div>'+
          '<div class="earn-note">'+t('中位单价 $')+bands.mid.toFixed(3)+' · '+t('校准样本 ')+bands.samples.length+t(' 期 · ')+mode+'</div>';
      }else{
        const fb=EC.historyFallbackEst(payouts);
        html+='<div class="earn-note">'+t('近 14 天认证浏览覆盖不足，RPM 暂不估算')+(fb?t('；近 3 期到账中位数约 $')+fb.mid.toFixed(2):'')+t('（仅作区间参考，非单价校准）。')+t('在分析页选 3 个月可补齐完整数据。')+'</div>';
      }
      if(eta){
        html+='<div class="earn-row" title="'+t('按最近 7 天日均新增，同时扣掉每天滚出 90 天窗口的旧浏览，线性外推至 50 万。')+'"><span>'+t('预计达标（滚动扣减）')+'</span><b>'+(eta.days===0?t('已达标'):eta.days+t(' 天'))+'</b></div>'+
          (eta.rough?'<div class="earn-note">'+t('覆盖不足 90 天，该天数为粗估。')+'</div>':'');
      }else if(r90&&tr7&&tr7.perDay<=0){
        html+='<div class="earn-note">'+t('近 7 天认证浏览无净增长，不估算达标天数。')+'</div>';
      }
      box.innerHTML=html;
    }
    /* v1.9.156：收益总览仪表盘——只读已同步的 daily/payouts，纯本地计算、零请求 */
    function renderDash(m, settingsZone){
      const box=$('earnDash'); if(!box)return;
      const DC=window.XAM&&window.XAM.EarningsDashboardCore; if(!DC)return;
      /* v1.9.160：预估明细卡——整期预估/目前已赚/区间/曝光期/预计整期曝光分层列出，
         并附三步算式浮层。所有数字都可从「本期已同步曝光 + 往期实发」逐项对回，不套固定系数。 */
      function estCardHtml(ee){
        const row=(lab,val,strong)=>'<div class="dash-ec-row"'+(strong?' data-strong="1"':'')+'><span>'+lab+'</span><b>'+val+'</b></div>';
        const rate=n=>'$'+Number(n).toFixed(3);
        const pctv=ee.days?Math.min(100,ee.covered/ee.days*100):0;
        const head='<div class="dash-estcard-hd"><b>'+t('预估明细')+'</b></div>';
        if(ee.method==='history'){
          return '<div class="dash-estcard">'+head+'<div class="dash-estcard-rows">'+
            row(t('估算方式'),t('历史到账中位数'))+
            row(t('历史到账参考'),'~'+usd(ee.est.mid),true)+
            row(t('历史到账范围'),usd(ee.est.lo)+' ～ '+usd(ee.est.hi))+
            '</div><div class="dash-estnote">'+t('还没有足够的认证浏览与到账对应关系，暂不做单价校准；这个数字只是历史参考，不是本期预估。')+' '+t('在分析页选 3 个月同步后可改为按曝光单价预估')+'</div></div>';
        }
        if(ee.method==='reference'){
          // C区接线：reference 首发估算明细（原版 view.js reference-note 文案，无单价区间）
          return '<div class="dash-estcard">'+
            '<div class="dash-estcard-hd"><b>'+ee.payDate+' · '+t('下次发放 · 预估')+'</b></div>'+
            '<div class="dash-estcard-rows">'+
            row(t('估算方式'),t('参考单价'))+
            row(t('整期预估'),'~'+usd(ee.est.mid),true)+
            (ee.soFar!=null&&ee.projected?row(t('当前估算'),'~'+usd(ee.soFar),true):'')+
            row(t('行业参考单价'),'$'+Number(ee.referenceRpm ?? ee.referencePer10k/10).toFixed(2)+' / 1,000')+
            row(t('对应曝光期'),ee.from+' ~ '+ee.toDisplay)+
            row(t('本期蓝V曝光'),compact(ee.impV))+
            (ee.projected?row(t('预计整期曝光'),compact(ee.projectedImpV)):'')+
            '</div>'+
            '<div class="dash-estnote">'+t('暂无发放记录，暂按行业参考单价每千次蓝V曝光 $')+Number(ee.referenceRpm ?? ee.referencePer10k/10).toFixed(2)+t(' 估算。首次收到收益后，将按你的实际收益估算。')+'</div></div>';
        }
        if(ee.method!=='rpm'){
          return '<div class="dash-estcard">'+head+'<div class="dash-estcard-rows">'+
            row(t('估算方式'),t('暂无依据'))+
            '</div><div class="dash-estnote">'+t('打开 X 收益页同步历史到账，再用数据分析页同步逐日曝光，即可用你自己的实发反算单价并预估本期。')+'</div></div>';
        }
        const c=DC.estimateCalc(ee);
        const modeNote=ee.projected
          ? t('按本期目前日均曝光推算整期，估算仅供参考。')
          : t('按本期蓝V曝光与历史单价估算，仅供参考。');
        let calc='';
        if(c){
          calc='<div class="dash-calc" hidden>'+
            '<div class="dash-calc-f">'+t('预估收益 = 本期蓝V曝光 × 每千次单价 ÷ 1000')+'</div>'+
            '<div class="dash-calc-s"><div class="dash-calc-t">1 · '+t('算单价：最近 ')+c.samples.length+t(' 期发放 ÷ 对应蓝V曝光')+'</div>'+
            c.samples.map(s=>'<div class="dash-calc-r"><span>'+s.date+' '+t('发放')+' <i>'+s.from+' ~ '+DC.addDays(s.to,-1)+' '+t('蓝V曝光')+(s.covered<s.days?'（'+t('按已同步 ')+s.covered+t(' 天推算）'):'')+'</i></span><b>'+usd(s.amount)+' ÷ '+fmt(s.impV)+'</b></div>').join('')+
            '<div class="dash-calc-r sum"><span>'+t('合计 ')+(c.totalAmount!=null?usd(c.totalAmount):'—')+' ÷ '+fmt(c.totalImpV)+' × 1000</span><b>'+t('每千次 ')+rate(c.rateMid)+'</b></div>'+
          '</div>'+
          '<div class="dash-calc-s"><div class="dash-calc-t">2 · '+t('本期蓝V曝光')+'（'+ee.from+' ~ '+ee.toDisplay+t('，周二截止）')+'</div>'+
            (c.projected
              ? '<div class="dash-calc-r"><span>'+t('本期已统计 ')+c.covered+t(' 天')+'</span><b>'+fmt(c.impV)+'</b></div>'+
                '<div class="dash-calc-r"><span>'+t('日均 ')+fmt(c.perDay)+' × '+c.days+t(' 天，预计整期')+'</span><b>≈ '+fmt(c.projectedImpV)+'</b></div>'
              : '<div class="dash-calc-r"><span>'+c.days+t(' 天合计')+'</span><b>'+fmt(c.impV)+'</b></div>')+
          '</div>'+
          '<div class="dash-calc-s"><div class="dash-calc-t">3 · '+t('相乘得出预估')+'</div>'+
            '<div class="dash-calc-r sum"><span>'+fmt(c.usedImpV)+' × '+rate(c.rateMid)+' ÷ 1000</span><b>≈ '+usd(c.est.mid)+'</b></div>'+
            (c.soFar!=null?'<div class="dash-calc-r"><span>'+t('其中当前估算')+'</span><b>≈ '+usd(c.soFar)+'</b></div>':'')+
            (c.rangeFromRates?'<div class="dash-calc-r"><span>'+t('按各期单价最低/最高算的区间')+'</span><b>'+usd(c.est.lo)+' ～ '+usd(c.est.hi)+'</b></div>':'')+
          '</div>'+
          '<div class="dash-calc-n">'+t('每期只算发放日前那个周二截止的 14 天蓝V曝光；X 的数据通常晚 1–2 天更新。估算仅供参考，以 X 实际发放为准。')+'</div>'+
          '</div>';
        }
        return '<div class="dash-estcard">'+
          '<div class="dash-estcard-hd"><b>'+ee.payDate+' · '+t('下次发放 · 预估')+'</b>'+
            (c?'<button type="button" class="dash-q" data-est-toggle aria-expanded="false">'+t('预估怎么算的')+' ?</button>':'')+'</div>'+
          '<div class="dash-estcard-rows">'+
            row(t('整期预估'),'~'+usd(ee.est.mid),true)+
            (ee.soFar!=null&&ee.projected?row(t('当前估算'),'~'+usd(ee.soFar),true):'')+
            row(t('区间'),usd(ee.est.lo)+' ～ '+usd(ee.est.hi)+' <i>'+(c&&c.rangeFromRates?t('按各期单价最低/最高'):t('单期样本参考区间'))+'</i>')+
            row(t('对应曝光期'),ee.from+' ~ '+ee.toDisplay)+
            row(t('本期蓝V曝光'),compact(ee.impV))+
            (ee.projected?row(t('预计整期曝光'),compact(ee.projectedImpV)):'')+
            row(t('本期日均蓝V曝光'),ee.perDay!=null?fmt(ee.perDay):'—')+
          '</div>'+
          '<div class="dash-estbar"><i style="width:'+pctv+'%"></i></div>'+
          '<div class="dash-estnote">'+t('已统计 ')+ee.covered+' / '+ee.days+t(' 天')+' · '+modeNote+
            (ee.payDateSource==='official'?' · '+t('发放日来自 X 收益页'):' · '+t('发放日按 14 天周期推断'))+
            (ee.confidence==='low'?' · '+t('仅 ')+ee.covered+t(' 天数据，估算波动较大'):'')+'</div>'+
          calc+'</div>';
      }
      const cyc=EC.cycleInfo(Date.now());
      // 今日实时按统计时区汇总逐小时回填；时区缺省用浏览器系统时区。
      let zone=settingsZone||''; if(!zone||zone==='auto'){try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch(e){zone='UTC';}}
      const dashOpts={zone,backfillHourly:(m&&m.backfillHourly)||[],recentHourly:(m&&m.recentHourly)||{},todayTrace:(m&&m.todayTrace)||{},syncedAt:(m&&m.overviewUpdatedAt)||0}; // 同 workbench：只认概览同步时刻，不用任意 meta 更新时刻拉长昨日同期窗口
      const model=DC.dashboard((m&&m.daily)||null,(m&&m.payouts)||null,Date.now(),cyc,m&&m.recent,dashOpts);
      if(!model.hasData&&!model.hasPayouts){
        box.innerHTML='<div class="earn-note">'+t('还没有同步到收益数据。打开 X 的数据分析页与收益页，这里会显示累计到账、每期实发与曝光趋势；在此之前不编造任何数字。')+'</div>';return;
      }
      const usd=n=>'$'+Number(n).toFixed(2), pct=n=>(n>0?'+':'')+Math.round(n)+'%';
      const trend=(n)=>n==null?'<span class="dash-flat">—</span>':'<span class="dash-'+(n>0?'up':'down')+'">'+pct(n)+'</span>';
      // v1.9.157：显眼的三个主数字——下次预估 / 本期蓝V曝光 / 累计收益（对齐原扩展的收益卡）
      const pays=(m&&m.payouts)||[], daily=(m&&m.daily)||{};
      // Analytics 必须勾选 Verified 才是认证曝光；未确认/未勾选时暂停认证口径与收益预估。
      const verifiedOk=(m&&m.verifiedOnly)===true;
      const bands=verifiedOk?EC.rpmBands(daily,pays):null;
      const fb=verifiedOk?EC.historyFallbackEst(pays):null;
      // v1.9.157：按原扩展口径用「本期计曝光窗口」估算，并给出明细
      const ee=DC.earningsEstimate(daily,pays,Date.now(),bands,fb,verifiedOk&&model.last7&&model.last7.perDay,m&&m.nextPayoutDate,m&&m.recent,zone,{enrolled:verifiedOk&&m&&m.status==='enrolled',total:m&&m.total!=null?m.total:null,overviewUpdatedAt:(m&&m.overviewUpdatedAt)||0,recentHourly:(m&&m.recentHourly)||{},backfillHourly:(m&&m.backfillHourly)||{},todayTrace:(m&&m.todayTrace)||{}}); // C区接线：reference 首发估算同工作台门槛；E区：sincePayout compareDays 基准
      const cv=model.cycleViews;
      const compact=n=>n==null?'—':((window.XAM&&window.XAM.Text)?window.XAM.Text.count(n,(window.XAM.I18n&&window.XAM.I18n.getLang())||'zh'):(Math.abs(n)>=10000?((Math.floor((Math.abs(n)+1e-9)/1000)/10).toFixed(1)+t('万')):Math.trunc(n).toLocaleString('en-US'))); // 统一口径 text-core
      let hero='<div class="dash-hero3">';
      // ① 下次预估
      if(ee.method==='rpm'){
        hero+='<div class="dash-h"><div class="dash-lab">'+t('下次预估')+'</div><div class="dash-big dash-accent">'+usd(ee.est.mid)+'</div>'+
          '<div class="dash-sub">'+t('整期预估 · 明细见下方')+'</div></div>';
      }else if(ee.method==='reference'){
        hero+='<div class="dash-h"><div class="dash-lab">'+t('下次预估')+'</div><div class="dash-big dash-accent">'+usd(ee.est.mid)+'</div>'+
          '<div class="dash-sub">'+t('暂无发放记录，暂按行业参考单价每千次蓝V曝光 $')+Number(ee.referenceRpm ?? ee.referencePer10k/10).toFixed(2)+t(' 估算。首次收到收益后，将按你的实际收益估算。')+'</div></div>';
      }else if(ee.method==='history'){
        hero+='<div class="dash-h"><div class="dash-lab">'+t('历史到账参考')+'</div><div class="dash-big dash-accent">'+usd(ee.est.mid)+'</div>'+
          '<div class="dash-sub">'+t('在分析页选 3 个月同步后可改为按曝光单价预估')+'</div></div>';
      }else{
        hero+='<div class="dash-h"><div class="dash-lab">'+t('下次预估')+'</div><div class="dash-big dash-accent">—</div>'+
          '<div class="dash-sub">'+t('同步收益页历史到账后可估算，绝不套固定系数')+'</div></div>';
      }
      // ② 本期蓝V曝光
      hero+='<div class="dash-h"><div class="dash-lab">'+t('本期蓝V曝光')+'</div><div class="dash-big">'+compact(ee.since?ee.since.verified:(ee.hasWindow?ee.impV:(cv?cv.impV:null)))+'</div>'+
        '<div class="dash-sub">'+(((ee.since?ee.since.share:ee.ratio)!=null)?t('蓝V占比 ')+Math.round((ee.since?ee.since.share:ee.ratio)*100)+'% · ':'')+t('距下次发放约 ')+(cv?cv.remainingDays:'—')+t(' 天')+'</div></div>';
      // ③ 累计收益
      hero+='<div class="dash-h"><div class="dash-lab">'+t('累计收益')+'</div><div class="dash-big">'+usd(model.totalPaid||0)+'</div>'+
        '<div class="dash-sub">'+t('共 ')+(model.payoutCount||0)+t(' 期 · 期均 ')+usd(model.avgPayout||0)+'</div></div>';
      hero+='</div>';
      let h='';
      /* v1.9.162：算法全透明——只有真正用个人历史实发反推单价时才亮出这个徽章，
         历史中位数兜底/无依据都不冒充「个人校准」。 */
      if(ee.method==='rpm'){
        h+='<div class="dash-transparency"><span class="dash-badge">✓ '+t('个人历史实发校准')+'</span>'+
          '<div class="dash-trans-t">'+t('每千次蓝V曝光值多少钱，算法全透明')+'</div>'+
          '<div class="dash-trans-s">'+t('告别写死固定单价，按你自己的历史发放 ÷ 周二截止蓝V曝光反推单价')+'</div></div>';
      }
      h+=hero;
      if(!verifiedOk){
        h+='<div class="dash-verify-warn"><b>'+t('尚未启用认证曝光口径')+'</b><span>'+
          ((m&&m.verifiedOnly)===false
            ? t('当前分析页未勾选 Verified。认证曝光与收益预估已暂停，请勾选 Verified 后刷新数据分析页。')
            : t('尚未确认 Analytics 的 Verified 筛选状态。请勾选 Verified 后刷新，认证曝光与收益预估才会启用。'))+'</span></div>';
      }
      // v1.9.164：距下次发放内容奖励 + 14 格周期进度（优先使用官方下次发放日）
      const todayKey=(window.XAM&&window.XAM.Timezone&&window.XAM.Timezone.isValidTimezone(zone))?window.XAM.Timezone.dayKey(Date.now(),zone):new Date(Date.now()).toISOString().slice(0,10);
      const daysToPay=ee.hasWindow?Math.max(0,Math.ceil((Date.parse(ee.payDate+'T00:00:00Z')-Date.parse(todayKey+'T00:00:00Z'))/86400000)):(cv?cv.remainingDays:null);
      if(daysToPay!=null){
        const cp=DC.cycleSegments(daysToPay,14);
        h+='<div class="dash-cycle" title="'+t('按 14 天奖励周期显示已过天数；发放日优先采用 X 收益页官方日期。')+'">'+
          '<div class="dash-cycle-hd"><span>'+t('距下次发放内容奖励')+'</span><b>'+daysToPay+t(' 天')+' <i title="'+t('14 天一个奖励周期')+'">ⓘ</i></b></div>'+
          '<div class="dash-cycle-segs">'+cp.segments.map(s=>'<i class="is-'+s+'"></i>').join('')+'</div></div>';
      }
      // 本期曝光明细（对齐原扩展「本期曝光 - 计入 X 发放」）
      if(ee.hasWindow){
        const rb=DC.ratioBar(verifiedOk?(ee.since?ee.since.share:ee.ratio):null,0.1);
        const pctText=verifiedOk&&ee.ratio!=null?rb.sharePct+'%':'—';
        const inside=rb.pctW>=22;
        h+='<div class="dash-since" title="'+t('总曝光与认证字段曝光分开显示；行业均值 10% 仅为第三方常见估计，X 未公布官方占比。')+'">'+
          '<div class="dash-since-hd"><b>'+t('本期曝光')+'</b><span>'+t('计入 ')+(ee.since?ee.since.payDate:ee.payDate)+t(' 发放')+'</span></div>'+
          '<div class="dash-since-nums"><div><span>'+t('总曝光')+'</span><b>'+compact(ee.since?ee.since.total:ee.imp)+'</b></div><div><span>'+t('蓝V曝光')+'</span><b class="dash-blue">'+(verifiedOk?compact(ee.since?ee.since.verified:ee.impV):'—')+'</b></div></div>'+
          '<div class="dash-ratio-row"><span class="dash-ratio-date">'+(ee.since?ee.since.from:ee.from)+'</span><div class="dash-ratio-wrap">'+
            '<div class="dash-ratio"><i style="width:'+rb.pctW+'%">'+(inside?'<em>'+pctText+'</em>':'')+'</i>'+(inside?'':'<em class="dash-ratio-out" style="--w:'+rb.pctW+'%">'+pctText+'</em>')+'</div>'+
            '<span class="dash-ratio-avg'+(rb.passed?' is-passed':'')+'" style="left:'+rb.avgX+'%"><em>'+t('行业均值 ')+rb.avgPct+'%</em></span>'+
          '</div><span class="dash-ratio-date">'+(ee.lastKey||ee.toDisplay)+'</span></div>'+
          '<div class="dash-since-meta"><span>'+t('已统计 ')+(ee.since?ee.since.days:ee.covered)+' / '+(ee.since?14:ee.days)+t(' 天')+'</span><span>'+t('日均蓝V曝光 ')+((ee.since&&ee.since.days?fmt(ee.since.verified/ee.since.days):(ee.perDay!=null?fmt(ee.perDay):'—')))+'</span><span>'+t('资格口径：认证浏览')+'</span></div>'+
          '<div class="dash-since-note">'+t('行业均值 10% 是第三方常见估计，不是 X 官方数据；蓝V曝光指认证用户带来的曝光，与收益估算相关。')+'</div>'+
          '</div>';
      }
      // v1.9.164：今日实时 / 近 7 天曝光双卡（实时总曝光 + 迷你折线）
      if(model.hasData){
        const live=model.todayLive, t7=model.last7;
        const spark=DC.sparkline((model.spark||[]).map(x=>x.value),120,28);
        const liveTitle=live?(live.isToday?t('今日实时总曝光'):t('最近实时总曝光')):t('今日实时总曝光');
        const liveBody=live
          ? '<b>'+fmt(live.total)+'</b>'+trend(live.changePct)+
            (verifiedOk&&live.estVerified!=null?'<div class="dash-trend-est">'+t('约 ')+fmt(live.estVerified)+' '+t('认证曝光')+' <span>（'+(live.share!=null?Math.round(live.share*100):'—')+'%）</span></div>':'')+
            '<small>'+live.date+' · '+t('总曝光，认证曝光按近期占比估算')+'</small>'
          : '<b>—</b><small>'+t('打开数据分析页后自动同步逐小时曝光')+'</small>';
        h+='<div class="dash-trends"><div class="dash-trend"><div class="dash-trend-hd"><span><i class="dash-live-dot"></i>'+liveTitle+'</span><span class="dash-trend-go">›</span></div>'+
          '<div class="dash-trend-v">'+liveBody+'</div></div>'+
          '<div class="dash-trend"><div class="dash-trend-hd"><span>'+t('近 7 天认证曝光')+'</span><span class="dash-trend-go">›</span></div>'+
          '<div class="dash-trend-v"><b>'+(verifiedOk?fmt(t7.impV):'—')+'</b>'+(verifiedOk?trend(t7.deltaPct):'')+(verifiedOk&&spark?'<svg class="dash-spark" viewBox="0 0 120 28" width="120" height="28" aria-hidden="true"><polygon points="'+spark.area+'" class="dash-spark-area"/><polyline points="'+spark.line+'" class="dash-spark-line"/><circle cx="'+spark.lastX+'" cy="'+spark.lastY+'" r="2.2" class="dash-spark-pt"/></svg>':'')+'</div>'+
          '<small>'+(verifiedOk?t('认证曝光 · 较前 7 天'):t('请先在 Analytics 勾选 Verified'))+'</small></div></div>'+
          '<div class="dash-definition">'+t('认证曝光是时间线上蓝V用户看到的曝光数；创作者结算只结算认证曝光。')+'</div>';
      }
      // v1.9.160：分层预估明细卡 + 三步算式浮层（替代原先一行小条）
      h+=estCardHtml(ee);
      /* v1.9.162：柱子悬停明细——每根已发放柱给出该期反推单价（金额 / 对应曝光期 /
         蓝V曝光 / 总曝光 / 每千次蓝V / 每百万总曝光 / 单次折合），预估柱给出校准依据与区间。
         所有数值来自 EC.payoutStats 与 DC.chartBars，界面不自己算系数。 */
      let barData=null;
      function barDetailHtml(b){
        const row=(lab,val,strong)=>'<div class="dash-bd-row"'+(strong?' data-strong="1"':'')+'><span>'+lab+'</span><b>'+val+'</b></div>';
        const unit=n=>n==null||!(n>0)?'—':(n<0.00005?'&lt;$0.0001':n<0.01?'$'+n.toFixed(4):n<0.1?'$'+n.toFixed(3):'$'+n.toFixed(2));
        if(!b)return '<div class="dash-bd-empty">'+t('悬停任意已发放柱子查看当期反推单价')+'</div>';
        if(b.kind==='forecast'){
          const d=b.detail||{};
          return '<div class="dash-bd-hd"><b>'+b.date+' · '+t('下次发放 · 预估')+'</b></div>'+
            '<div class="dash-bd-rows">'+
            row(t('预估'),'~'+usd(b.amount),true)+
            row(t('区间'),(d.lo!=null?usd(d.lo):'—')+' ～ '+(d.hi!=null?usd(d.hi):'—')+' <i>'+t(d.rangeFromRates?'按各期单价最低/最高':'单期样本参考区间')+'</i>')+
            row(t('对应曝光期'),(d.from||'—')+' ~ '+(d.toDisplay||'—'))+
            row(t('已记录认证曝光'),compact(d.impV)+(d.covered!=null&&d.days!=null?' <i>'+d.covered+'/'+d.days+t(' 天')+'</i>':''))+
            (d.projected?row(t('外推整期曝光'),compact(d.projectedImpV)):'')+
            (d.rateMid!=null?row(t('每千次单价'),'$'+Number(d.rateMid).toFixed(3)):'')+
            '</div><div class="dash-bd-note">'+
            (d.covered!=null&&d.days!=null?t('该期已有 ')+d.covered+'/'+d.days+t(' 天数据，按日均外推整期')+' · ':'')+
            t('悬停下期预估柱查看校准依据与区间')+'</div>';
        }
        const s=b.stat, hd='<div class="dash-bd-hd"><b>'+b.date+' · '+t('已发放')+'</b></div>';
        if(!s||!s.hasRate){
          return hd+'<div class="dash-bd-rows">'+row(t('金额'),usd(b.amount),true)+
            (s?row(t('对应曝光期'),s.from+' ~ '+DC.addDays(s.to,-1)):'')+'</div>'+
            '<div class="dash-bd-note">'+t('暂无该期完整曝光数据')+'；'+t('在「分析」页选 3 个月同步后即可反推每曝光单价')+'</div>';
        }
        const perDollar=s.viewsPerDollarV>=1?t('约 ')+Math.round(s.viewsPerDollarV)+t(' 次 ≈ $1'):'';
        const ap=s.partial?t('约 '):'';
        return hd+'<div class="dash-bd-rows">'+
          row(t('金额'),usd(b.amount),true)+
          row(t('对应曝光期'),s.from+' ~ '+DC.addDays(s.to,-1))+
          row(t('蓝V曝光'),compact(s.rawImpV))+
          (s.per1MTotal!=null?row(t('总曝光'),compact(s.rawImp)):'')+
          row(t('每千次蓝V曝光'),ap+'$'+Number(s.rpmV).toFixed(3))+
          (s.per1MTotal!=null?row(t('每百万总曝光'),ap+'$'+Number(s.per1MTotal).toFixed(s.per1MTotal>=100?0:2)):'')+
          row(t('折合每次蓝V曝光'),unit(s.perViewV)+(perDollar?' <i>'+perDollar+'</i>':''))+
          '</div><div class="dash-bd-note">'+
          (s.partial?t('目前仅同步到其中 ')+s.covered+'/'+s.days+t(' 天曝光，单价按日均推算整期')+'。':'')+
          t('X 未公开实际单价，此为按该期曝光反推的参考值')+'</div>';
      }
      if(model.hasPayouts){
        const forecast=ee.method==='rpm'&&ee.est?{
          date:ee.payDate,amount:ee.est.mid,lo:ee.est.lo,hi:ee.est.hi,
          from:ee.from,to:ee.to,toDisplay:ee.toDisplay,
          impV:ee.impV,projectedImpV:ee.projectedImpV,covered:ee.covered,days:ee.days,
          rateMid:ee.rateMid,rateLo:ee.rateLo,rateHi:ee.rateHi,
          rangeFromRates:ee.rangeFromRates,projected:ee.projected,soFar:ee.soFar
        }:null;
        barData=DC.chartBars(daily,model.series,forecast,EC.payoutStats);
        h+='<div class="dash-chart"><div class="dash-lab">'+t('每期实发')+(forecast?' · '+t('虚线为下次预估'):'')+'</div><div class="dash-bars">'+
          barData.map((b,i)=>'<div class="dash-bar-col'+(b.kind==='forecast'?' is-forecast':'')+'" data-bar="'+i+'" tabindex="0" role="img" aria-label="'+b.date+' '+usd(b.amount)+(b.kind==='forecast'?' '+t('预估'):'')+'" title="'+b.date+' '+usd(b.amount)+'"><i style="height:'+Math.round(b.h*100)+'%"></i><span>'+b.date.slice(5)+'</span></div>').join('')+
          '</div><div class="dash-bardetail" data-bar-detail aria-live="polite"></div></div>';
      }
      if(model.hasData){
        const cv=model.cycleViews;
        h+='<div class="dash-grid dash-grid-sub">';
        h+='<div class="dash-cell"><div class="dash-lab">'+t('近 90 天认证浏览')+'</div><b>'+(verifiedOk?fmt(model.last90.impV):'—')+'</b><span class="dash-flat">/ 500,000</span><small>'+t('资格门槛口径，非总曝光')+'</small></div>';
        if(cv)h+='<div class="dash-cell"><div class="dash-lab">'+t('本周期认证曝光')+'</div><b>'+(verifiedOk?fmt(cv.impV):'—')+'</b>'+(verifiedOk&&model.verifiedRatio!=null?'<span class="dash-flat">'+t('蓝V占比 ')+Math.round(model.verifiedRatio*100)+'%</span>':'')+'<small>'+t('距下次发放约 ')+cv.remainingDays+t(' 天')+'</small></div>';
        h+='</div>';
        h+='<div class="earn-note">'+t('数据来源：本机自动同步的只读响应')+' · '+t('覆盖 ')+model.dayCount+t(' 天')+'（'+model.firstDay+' ~ '+model.lastDay+'）'+t(' · 实发为真实到账，预估为区间推算')+'</div>';
      }
      box.innerHTML=h;
      if(barData&&barData.length){
        const det=box.querySelector('[data-bar-detail]');
        if(det)det.innerHTML='<div class="dash-bd-empty">'+t('悬停任意已发放柱子查看当期反推单价')+
          (barData.some(b=>b.kind==='forecast')?' · '+t('悬停下期预估柱查看校准依据与区间'):'')+'</div>';
        const show=(i)=>{
          const b=barData[i]; if(!det||!b)return;
          det.innerHTML=barDetailHtml(b);
          box.querySelectorAll('.dash-bar-col').forEach(el=>el.classList.toggle('is-hover',Number(el.getAttribute('data-bar'))===i));
        };
        box.querySelectorAll('.dash-bar-col').forEach(el=>{
          const i=Number(el.getAttribute('data-bar'));
          ['mouseenter','focus','click'].forEach(ev=>el.addEventListener(ev,()=>show(i)));
        });
      }
      const q=box.querySelector('[data-est-toggle]');
      if(q)q.addEventListener('click',()=>{
        const c=box.querySelector('.dash-calc'); if(!c)return;
        const open=q.getAttribute('aria-expanded')==='true';
        q.setAttribute('aria-expanded',open?'false':'true'); c.hidden=open;
      });
    }
    function renderMeta(){
      try{chrome.storage.local.get(['xam_earnings_sync_v1','xam_earnings_backfill_v1','xam_settings_v1'],r=>{
        const m=r&&r.xam_earnings_sync_v1, bf=r&&r.xam_earnings_backfill_v1;
        if($('earnBackfillNote')){
          const off=!r||!r.xam_settings_v1||r.xam_settings_v1.earnBackfill90===false;
          const days=m&&m.daily?Object.keys(m.daily).length:0;
          $('earnBackfillNote').textContent=off?t('已关闭 90 天自动补齐，预估可能退化为历史到账参考；在分析页选 3 个月也可手动补齐。')
            :days>=60?t('历史曝光已覆盖 60 天以上，个人单价可直接由往期实发反推。')
            :bf&&bf.status==='ok'?t('已发起 90 天只读补齐，刷新数据分析页后个人单价即可生效。')
            :bf&&bf.status==='unavailable'?t('90 天补齐未成功；在数据分析页把时间范围选 3 个月即可手动补齐。')
            :t('历史曝光不足，打开数据分析页时会自动把查询范围扩到 90 天再取一次（只改时间范围，不抓凭据）。');
        }
        if($('earnSync'))$('earnSync').textContent=!m?t('尚未自动同步：打开 X 数据分析页即可自动读取，什么都不用填。')
          :m.error?t('自动同步未成功（')+m.error+t('），可打开数据分析/收益页重试，或手动填写兜底。')
          :t('已自动同步 · ')+new Date(m.updatedAt).toLocaleString(L3('zh-CN', 'en-US', 'ja-JP'))+(m.verifiedRatio!=null?t(' · 本期蓝V占比 ')+Math.round(m.verifiedRatio*100)+t('%'):'');
        if($('earnTimeline')&&m&&m.payouts&&m.payouts.length)$('earnTimeline').innerHTML='<b>'+t('打款时间线')+'</b>'+m.payouts.slice(0,8).map(x=>'<div class="earn-row"><span>'+esc(String(x.date||''))+'</span><b>$'+Number(x.amount).toFixed(2)+'</b></div>').join('');
        // v1.9.155：高级估算——区间校准 + 滚动扣减达标天数，纯函数、带算式浮层与降级说明
        if($('earnAdv'))renderAdv(m);
        // v1.9.156：收益总览仪表盘（真实同步数据优先，不再是纯手填进度条）
        if($('earnDash'))renderDash(m, r&&r.xam_settings_v1&&r.xam_settings_v1.timezone);
      });}catch(e){}
    }
    renderMeta();
  })();

  /* ===== 评论巡检 v1.9.155（合规版）：AI 起草 + 人工审查，绝不自动发送 ===== */
  (function initReplyReview(){
    const R=window.XAM&&window.XAM.ReplyReviewCore; if(!R||!$('rvInput'))return;
    const KEY='xam_reply_review_v1';
    const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
    let state={handledIds:[],blacklist:[],stats:{reply:0,ignore:0,skip:0,block:0}};
    let queue=[];
    const status=(msg)=>{if($('rvStatus'))$('rvStatus').textContent=msg||'';};
    function saveState(opts){const snap=JSON.parse(JSON.stringify(state));try{chrome.storage.local.get([KEY],(r)=>{if(chrome.runtime&&chrome.runtime.lastError){status(t('保存失败，请重试'));return;}const merged=R.mergePatrolState?R.mergePatrolState(r&&r[KEY],snap,Object.assign({blacklistAuthoritative:true},opts||{})):snap;chrome.storage.local.set({[KEY]:merged},()=>{if(chrome.runtime&&chrome.runtime.lastError)status(t('保存失败，请重试'));});});}catch(e){status(t('保存失败，请重试'));}}
    function renderState(){
      renderStats();
      if($('rvBlocklist'))$('rvBlocklist').textContent=state.blacklist.length
        ? t('已标记 ')+state.blacklist.length+t(' 位：')+state.blacklist.slice(0,20).map(h=>'@'+h).join('、')
        : t('（空）暂无不再回复的作者');
      const mutedN=strictNumOpt(state.mutedUntil);const muted=Number.isFinite(mutedN)&&mutedN>Date.now(); // 第三十七轮 E：mutedUntil 只认数字/数字串，[未来ts] 数组不冒充静默
      if($('rvMuteToday'))$('rvMuteToday').textContent=muted?t('恢复自动巡检'):t('今日暂不巡检');
      if($('rvMuteStatus'))$('rvMuteStatus').textContent=muted
        ? t('今日暂不巡检已开启，次日自动恢复。')
        : t('自动巡检按当前频率设置执行。');
    }
    function renderStats(){
      if(!$('rvStats')||!queue.length)return;
      const s=state.stats;
      const statN=(v)=>{const n=strictNumOpt(v);return Number.isFinite(n)&&n>0?Math.floor(n):0;}; // 第三十七轮 E：巡检统计只认数字/数字串
      $('rvStats').innerHTML='<div class="rv-stat"><span>'+t('本轮已处理 ')+'<b>'+(statN(s.reply)+statN(s.ignore)+statN(s.skip)+statN(s.block))+'</b></span>'+
        '<span>'+t('复制回复 ')+'<b>'+statN(s.reply)+'</b></span><span>'+t('忽略 ')+'<b>'+statN(s.ignore)+'</b></span>'+
        '<span>'+t('跳过 ')+'<b>'+statN(s.skip)+'</b></span><span>'+t('不再回复 ')+'<b>'+statN(s.block)+'</b></span></div>'; // 第三十七轮 E：分项与总计同 strict，此前 'false'/{} 直出 HTML
    }
    function renderQueue(){
      const box=$('rvQueue'); if(!box)return;
      if(!queue.length){box.innerHTML='<div class="earn-note">'+t('暂无草稿。粘贴评论后点「AI 起草回复」。')+'</div>';return;}
      box.innerHTML=queue.map((c,i)=>{
        const done=!!c.decision;
        const riskLabel=c.risk==='bot'?t('疑似机器人'):c.risk==='spam'?t('广告引流'):c.risk==='review'?t('需你确认'):t('正常');
        const badgeCls=(c.risk==='none'?'':' '+esc(c.risk));
        const orig=c.parentText?'<div class="rv-orig">'+t('原帖：')+esc(c.parentText)+'</div>':'';
        const note=c.riskNote?'<span class="earn-note">'+esc(c.riskNote)+'</span>':'';
        const draft=c.draft?'<div class="rv-draft">'+esc(c.draft)+'</div>':'<div class="earn-note">'+t('AI 未给出草稿，请手动处理或跳过。')+'</div>';
        const btns=done
          ? '<div class="rv-btns"><span class="rv-badge">'+t('已处理：')+t(c.decision==='reply'?t('已复制回复'):c.decision==='block'?t('不再回复'):c.decision==='ignore'?t('忽略'):t('跳过'))+'</span></div>'
          : '<div class="rv-btns"><button type="button" class="btn primary" data-act="reply" data-i="'+i+'" '+(!c.draft?'disabled':'')+'>'+t('复制草稿')+'</button>'+
            '<button type="button" class="btn" data-act="ignore" data-i="'+i+'">'+t('忽略')+'</button>'+
            '<button type="button" class="btn" data-act="skip" data-i="'+i+'">'+t('跳过')+'</button>'+
            '<button type="button" class="btn" data-act="block" data-i="'+i+'">'+t('不再回复')+'</button></div>';
        return '<div class="rv-item'+(done?' rv-done':'')+(c.risk!=='none'?' rv-risk-hold':'')+'">'+
          '<div class="rv-head">@'+esc(c.author)+(c.authorName&&c.authorName!==c.author?' · '+esc(c.authorName):'')+
            '<span class="rv-badge'+badgeCls+'">'+riskLabel+'</span>'+(c.createdAt?'<span class="rv-time">'+new Date(c.createdAt).toLocaleString(L3('zh-CN', 'en-US', 'ja-JP'))+'</span>':'')+'</div>'+
          orig+'<div class="rv-text">'+esc(c.translatedText||c.text)+'</div>'+note+draft+btns+'</div>';
      }).join('');
      box.querySelectorAll('button[data-act]').forEach(b=>b.addEventListener('click',()=>{
        const i=+b.getAttribute('data-i'),act=b.getAttribute('data-act'),item=queue[i];
        if(!item||item.decision)return;
        if(act==='reply'){
          const txt=(window.XAM&&window.XAM.Text?window.XAM.Text.sanitizeDraft(item.draft,{maxLen:500}):(item.draft||''));
          const done=()=>{item.decision='reply';apply(item);status(t('草稿已复制——请到 X 上自行粘贴发送；本功能不会替你发送。'));};
          // 第十六轮 C：统一复制通道；此前未等结果先报「草稿已复制」，失败时误导
          const T=window.XAM&&window.XAM.Text;
          if(T&&T.copyText){T.copyText(txt).then((ok)=>{if(ok)done();else status(t('复制失败，请手动选中草稿复制。'));});}
          else fallbackCopy(txt,done);
        }else{item.decision=act;apply(item);}
      }));
      renderStats();
    }
    function fallbackCopy(txt,cb){try{const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();if(ok)cb();else status(t('复制失败，请手动选中草稿复制。'));}catch(e){status(t('复制失败，请手动选中草稿复制。'));}}
    function apply(item){
      state=R.applyDecision(state,item,item.decision);
      saveState();renderState();renderQueue();
    }
    function parseLines(text){
      const out=[];
      String(text||'').split(/\r?\n/).forEach(line=>{
        let s=line.trim(); if(!s)return; // 第二十三轮 E：#原帖摘要前缀行要重赋值 s，此前 const 抛 TypeError 整批起草中断
        let parentText=''; const pm=s.match(/^#(\S+)\s+(.*)$/); if(pm){parentText=pm[1];s=pm[2].trim();}
        const m=s.match(/^@?([\w]{1,30})\s+(.+)$/);
        out.push({id:'line-'+(out.length+1)+'-'+Date.now(),author:m?m[1]:'unknown',text:m?m[2]:s,parentText,targetsMe:true,createdAt:Date.now()});
      });
      return out;
    }
    $('rvDraft').addEventListener('click',async()=>{
      const raw=$('rvInput').value||'';
      if(!raw.trim()){status(t('请先粘贴评论，每行一条。'));return;}
      const me=($('rvMe')&&$('rvMe').value||'').trim();
      // 口吻：优先用 onboarding 里配置的人设（本地），没有就用空（AI 按中性自然回复）
      let persona='';
      try{const oc=window.XAM&&window.XAM.OnboardingCore;if(oc){const s=await new Promise(r=>chrome.storage.local.get(oc.STYLE_KEY,x=>r(x&&x[oc.STYLE_KEY]||'')));persona=typeof s==='string'?(oc.capPersona?oc.capPersona(s):s.slice(0,2500)):'';}}catch(e){} // 第十七轮 C：persona 只认字符串
      const parsed=parseLines(raw);
      const col=R.collectCandidates({comments:parsed,myHandle:me,windowHours:+$('rvWindow').value,maxBatch:+$('rvBatch').value,blacklist:state.blacklist,handledIds:state.handledIds});
      if(!col.candidates.length){status(t('没有符合筛选条件的评论（可能都在时间窗外、已处理或在不再回复名单里）。'));queue=[];renderQueue();return;}
      status(t('正在用你的 AI 接口起草 ') + col.candidates.length + t(' 条草稿…'));
      const rvWasFocused = document.activeElement === $('rvDraft');
      $('rvDraft').disabled=true;
      try{
        const tpl=($('asReplyStyle')&&$('asReplyStyle').value)||'';const prompt=R.buildDraftPrompt({candidates:col.candidates,myHandle:me,persona:persona,template:tpl});
        const res=await new Promise(resolve=>chrome.runtime.sendMessage({type:'xam_ai',payload:{system:R.DRAFT_SYSTEM,user:prompt,useStyle:false,maxTokens:900}},(r)=>resolve(r&&chrome.runtime.lastError?{ok:false,error:chrome.runtime.lastError.message}:r)));
        if(!res||!res.ok){status(t('AI 起草失败：')+((res&&res.error)||t('未知错误')));$('rvDraft').disabled=false;return;}
        queue=R.parseDraftResponse(res.text,col.candidates).map(c=>{
          const src=parsed.find(p=>p.id===c.id)||{};
          return Object.assign({},c,{author:src.author||c.author,authorName:src.authorName,text:src.text||c.text,parentText:src.parentText||c.parentText,createdAt:src.createdAt||c.createdAt});
        });
        renderQueue();
        status(t('已生成 ') + queue.length + t(' 条草稿。请逐条审查——风险提示仅供参考，决定权在你。')+
          (col.filteredWindow?t(' 时间窗外 ')+col.filteredWindow+t(' 条已过滤。'):''));
      }catch(e){status(t('起草异常：')+(e&&e.message||e));}
      finally{
        $('rvDraft').disabled=false;
        if (rvWasFocused && (!document.activeElement || document.activeElement === document.body)) $('rvDraft').focus({ preventScroll: true });
      }
    });
    if($('rvPaste'))$('rvPaste').addEventListener('click',async()=>{
      try{const txt=await navigator.clipboard.readText();if(txt)$('rvInput').value=txt;status(txt?t('已粘贴剪贴板内容。'):t('剪贴板为空。'));}
      catch(e){status(t('无法读取剪贴板，请手动粘贴（Ctrl+V）。'));}
    });
    if($('rvClear'))$('rvClear').addEventListener('click',()=>{$('rvInput').value='';queue=[];renderQueue();status('');});
    // v1.9.164：自动巡检在 X 通知页读取页面自己加载的提及响应（inject.js 已携带 parentId/parentHandle），
    // 零额外请求；这里保留手动粘贴作为补充。时间窗/批量与自动巡检共用同一套设置。
    if($('rvMuteToday'))$('rvMuteToday').addEventListener('click',()=>{
      const mutedN=strictNumOpt(state.mutedUntil);const muted=Number.isFinite(mutedN)&&mutedN>Date.now(); // 第三十七轮 E：mutedUntil 只认数字/数字串，[未来ts] 数组不冒充静默
      state.mutedUntil=muted?0:(()=>{const d=new Date();d.setHours(24,0,0,0);return d.getTime();})();
      saveState({mutedAuthoritative:true});renderState();
      status(muted?t('已恢复自动巡检。'):t('今日暂不巡检已开启，次日自动恢复。'));
    });
    if($('rvBlockAdd'))$('rvBlockAdd').addEventListener('click',()=>{
      const h=R.normHandle($('rvBlockHandle')?$('rvBlockHandle').value:'');
      if(!h){status(t('请输入有效的用户名。'));return;}
      if(state.blacklist.map(R.low).indexOf(h)<0)state.blacklist.push(h);
      if($('rvBlockHandle'))$('rvBlockHandle').value='';
      saveState();renderState();status(t('已加入不再回复名单：')+'@'+h);
    });
    if($('rvUnblock'))$('rvUnblock').addEventListener('click',()=>{if(state.blacklist.length&&!confirm(t('确定清空不再回复名单？共 ')+state.blacklist.length+t(' 条，清空后不可恢复。')))return;state.blacklist=[];saveState();renderState();status(t('不再回复名单已清空。'));});
    ['rvWindow','rvBatch','rvInterval','rvDailyLimit'].forEach(id=>{
      const el=$(id); if(!el)return;
      const key={rvWindow:'replyReviewWindowHours',rvBatch:'replyReviewBatchLimit',rvInterval:'replyReviewIntervalMinutes',rvDailyLimit:'replyReviewDailyLimit'}[id];
      el.addEventListener('change',()=>{try{SET.saveSettings({[key]:Number(el.value)});}catch(e){}});
    });
    try{chrome.storage.local.get([KEY,'xam_settings_v1','xam_data_v1'],r=>{
      if(r&&r[KEY]&&typeof r[KEY]==='object'&&!Array.isArray(r[KEY])){
        state=Object.assign({},state,r[KEY]);
        // 第十七轮 C：巡检账本字段畸形归一，blacklist 字符串不再让 renderState 抛错/写回扩散
        state.handledIds=Array.isArray(state.handledIds)?state.handledIds.map(String).slice(-400):[];
        state.blacklist=R&&R.normBlacklist?R.normBlacklist(state.blacklist):(Array.isArray(state.blacklist)?state.blacklist:[]);
        state.stats=(state.stats&&typeof state.stats==='object'&&!Array.isArray(state.stats))?state.stats:{reply:0,ignore:0,skip:0,block:0};
      }
      const s=(r&&r['xam_settings_v1'])||{};
      // 与 settings.js 同口径迁移旧默认（商店版 settingsFromStorage）：无版本标记时 24→12、5→10
      var rvWin=s.replyReviewWindowHours,rvBat=s.replyReviewBatchLimit;
      if(!(strictNumOpt(s.replyReviewDefaultsVersion)>=2)){if(strictNumOpt(rvWin)===24)rvWin=12;if(strictNumOpt(rvBat)===5)rvBat=10;} // 第七轮 B：显示侧重复迁移同 settings strictNum>=2 口径
      if($('rvWindow'))$('rvWindow').value=String(rvWin||12);
      if($('rvBatch'))$('rvBatch').value=String(rvBat||10);
      if($('rvInterval'))$('rvInterval').value=String(s.replyReviewIntervalMinutes||60);
      if($('rvDailyLimit'))$('rvDailyLimit').value=String(s.replyReviewDailyLimit||4);
      if($('rvMe')&&!$('rvMe').value&&r&&r.xam_data_v1&&r.xam_data_v1.self)$('rvMe').value=r.xam_data_v1.self;
      renderState();
    });}catch(e){renderState();}
  })();

  /* ===== 首次使用引导 v1.9.155（数据驱动四段式，兼容 v1.9.153 三步） =====
   * 只在设置页内展示，绝不在 X 页面加浮层/聚光灯。可跳过、可完成、状态本地。 */
  (function initOnboard(){
    const OC=window.XAM&&window.XAM.OnboardingCore;
    const steps=[
      [t('欢迎使用 𝕏-Helper'),t('时间线情报卡、账号情报、关系梳理开箱即用，数据默认存本机，出网情形以隐私说明为准。')],
      [t('先开这三样'),t('时间线组里打开情报卡与账号情报；排行榜组看本页热点；发帖工具里试 AI 回复（自备 Key，免费不限量）。')],
      [t('看看你的收益进度'),t('「创作者收益」组免费看 500 认证粉丝 / 50 万认证浏览资格进度，按三步填数字即可。')]];
    try{
      const KEYS=[OC?OC.KEY:'xam_onboard_v1','xam_earnings_sync_v1','xam_posts_v1','xam_rel_v1'];
      chrome.storage.local.get(KEYS,r=>{
        const base=Object.assign({},(r&&r[KEYS[0]]&&typeof r[KEYS[0]]==='object'&&!Array.isArray(r[KEYS[0]]))?r[KEYS[0]]:{}); // 第十七轮 C：onboard 畸形不下标键写回
        // 兼容老版：xam_onboard_v1 === 1（数字）视为已完成
        if(r&&r[KEYS[0]]===1)return;
        if(!OC){legacyOnboard();return;}
        const earn=r&&r.xam_earnings_sync_v1;
        const milestones={earn:earn||{},postCount:Array.isArray(r&&r.xam_posts_v1)?r.xam_posts_v1.length:Object.keys((r&&r.xam_posts_v1)||{}).length,relationCount:Object.keys((r&&r.xam_rel_v1)||{}).length};
        const milestonesState=Object.assign({},base,{milestones});
        const stage=OC.nextStage(milestonesState);
        if(!stage.stage)return;
        function legacyOnboard(){/* 无 core 时回退到原三步静态轮播 */
          let i=0;const ov=document.createElement('div');ov.className='onboard';
          const draw=()=>{ov.innerHTML='<div class="onboard-card"><h3>'+steps[i][0]+'</h3><p>'+steps[i][1]+'</p><div class="onboard-dots">'+steps.map((_,j)=>'<i class="'+(j===i?'on':'')+'"></i>').join('')+'</div><div class="onboard-actions"><button class="ghost" id="obSkip">'+t('跳过')+'</button><button class="primary" id="obNext">'+(i<2?t('下一步'):t('开始使用'))+'</button></div></div>';
            ov.querySelector('#obSkip').onclick=()=>done();ov.querySelector('#obNext').onclick=()=>{if(i<2){i++;draw();}else done();};};
          const done=()=>{try{chrome.storage.local.set({xam_onboard_v1:1});}catch(e){}ov.remove();};
          draw();document.body.appendChild(ov);
        }
        // 数据驱动四段：welcome / guide / reward(庆祝) / persona(AI 人设)
        const _si=OC.STAGES.indexOf(stage.stage);const segments=_si>=0?OC.STAGES.map((_,i)=>i).slice(_si).filter(k=>k!==2||stage.stage==='reward'):[]; // 第三十五轮 C：数据未齐不演「三步都齐了」庆祝段
        let idx=0;
        const ov=document.createElement('div');ov.className='onboard';
        function segHtml(k){
          if(k===0)return [steps[0][0],steps[0][1],t('开始')];
          if(k===1)return [steps[1][0],steps[1][1],t('下一步')];
          if(k===2)return [t('🎉 三步都齐了'),t('数据引导全部到位。接下来可以配置你的说话风格，AI 草稿会更像你本人。'),t('配置口吻')];
          return [t('告诉 AI 你的口吻'),t('选几个常用风格，AI 起草时会照着写；也可以跳过，随时到「AI 助手」里改。'),t('完成')];
        }
        function draw(){
          const k=segments[idx];const [h,p,cta]=segHtml(k);
          let extra='';
          if(k===2){const m=OC.celebration(milestones);extra='<p class="rv-stat">'+t('已到位 ')+m.done+'/'+m.total+t(' 项数据')+'</p>';}
          if(k===3){extra='<div class="ob-styles">'+OC.STYLES.map(s=>'<label><input type="checkbox" value="'+s+'"> '+t(s)+'</label>').join('')+'</div><textarea id="obNotes" rows="3" maxlength="2000" placeholder="'+t('例如：口语化、爱用网络梗、少用 emoji')+'"></textarea>';}
          ov.innerHTML='<div class="onboard-card"><h3>'+h+'</h3><p>'+p+'</p>'+extra+
            '<div class="onboard-dots">'+segments.map((_,j)=>'<i class="'+(j===idx?'on':'')+'"></i>').join('')+'</div>'+
            '<div class="onboard-actions"><button class="ghost" id="obSkip">'+t('跳过')+'</button><button class="primary" id="obNext">'+cta+'</button></div></div>';
          ov.querySelector('#obSkip').onclick=()=>finish(true);
          ov.querySelector('#obNext').onclick=()=>{
            if(k===3){
              const picked=Array.prototype.slice.call(ov.querySelectorAll('.ob-styles input:checked')).map(x=>x.value);
              const notes=ov.querySelector('#obNotes')?ov.querySelector('#obNotes').value:'';
              const persona=OC.buildPersona(picked,notes);
              if(persona)chrome.storage.local.set({[OC.STYLE_KEY]:persona});
            }
            const seen=OC.markSeen(base,OC.STAGES[k]);
            Object.assign(base,seen);
            if(idx<segments.length-1){idx++;draw();}else finish(false);
          };
        }
        function finish(skipped){
          try{
            if(skipped)base.completed=true;
            chrome.storage.local.set({[KEYS[0]]:base},()=>{});
          }catch(e){}
          ov.remove();
        }
        draw();document.body.appendChild(ov);
      });
    }catch(e){}
  })();
})();
