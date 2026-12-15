/* X助手 · 设置页逻辑
 * 读写 settings、AI 配置、账号备注、媒体收集与本地数据
 */
(function () {
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const SET = window.XAM.settings;
  // v1.9.129 注册许可门控：判定全在 license-core.js，本页只查 isPro() 并给锁标引导。
  const LIC = () => window.XAM && window.XAM.License;
  const licPro = () => !!(LIC() && LIC().isPro());
  const lockMsg = (name) => (LIC() ? LIC().lockText(name) : t('🔒 该功能为 Pro 功能，请在「注册许可」分组里激活'));
  const $ = (id) => document.getElementById(id);
  const DATA_KEY = 'xam_data_v1';
  const META_KEY = 'xam_meta_v1';
  const AI_KEY = 'xam_ai_cfg_v1';

  /* ---------- 即时保存反馈 ---------- */
  let hintTimer = null;
  function savedFlash() {
    const el = $('saveHint');
    el.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => el.classList.remove('on'), 1200);
  }

  /* v1.9.53：把「当前生效状态」显式写在开关旁，避免只靠开关颜色判断 */
  function setXRankState(on) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      SET.saveSettings({ [key]: Number(e.target.value) }, savedFlash);
    });
  }
  function bindText(id, key) {
    $(id).addEventListener('change', (e) => {
      SET.saveSettings({ [key]: e.target.value }, savedFlash);
    });
  }

  /* ---------- 徽章预览 ---------- */
  function renderBadgePreview(s) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      (showYst ? t(' <span class="demo-yest">昨发5</span>') : '') +
      (rest ? ' <span class="demo-rest">' + rest + '</span>' : '');
    $('badgePreview').innerHTML = s.showBadge
      ? t('张三 <span class="demo-badge">') + inner + t('</span> ← 时间线实际效果')
      : t('徽章已关闭，时间线不会插入任何元素');
  }

  /* ---------- 吞吐估算 ---------- */
  function renderThru(s) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const perMin = s.autoSync
      ? Math.round((60 / Math.max(s.autoGap, 2)) * s.autoParallel)
      : 0;
    $('thruV').textContent = perMin ? '≈ ' + perMin : t('0（已关闭）');
  }

  /* ---------- 填充 ---------- */
  function fill(s) {
    $('showBadge').checked = s.showBadge;
    $('badgeShowReply').checked = s.badgeShowReply;
    $('badgeShowRt').checked = s.badgeShowRt;
    $('badgeShowFans').checked = s.badgeShowFans;
    $('badgeShowYesterday').checked = s.badgeShowYesterday;
    $('panelEnabled').checked = s.panelEnabled;
    $('panelPos').value = s.panelPos;
    $('panelTheme').value = s.panelTheme;
    $('panelEdgeHide').checked = s.panelEdgeHide !== false;
    $('panelWidth').value = s.panelWidth; $('panelWidthV').textContent = s.panelWidth + 'px';
    $('listLimit').value = s.listLimit; $('listLimitV').textContent = s.listLimit;
    $('sortBy').value = s.sortBy;
    $('selfHandle').value = s.selfHandle;
    $('autoSync').checked = s.autoSync;
    $('autoGap').value = Math.round(s.autoGap / 1000); $('autoGapV').textContent = Math.round(s.autoGap / 1000);
    $('autoParallel').value = s.autoParallel; $('autoParallelV').textContent = s.autoParallel;
    $('autoTTL').value = s.autoTTL; $('autoTTLV').textContent = s.autoTTL;
    $('autoMax').value = s.autoMax; $('autoMaxV').textContent = s.autoMax;
    $('showHeat').checked = s.showHeat;
    if ($('earnBackfill90')) $('earnBackfill90').checked = s.earnBackfill90 !== false;
    if ($('earnAutoSync')) $('earnAutoSync').checked = s.earnAutoSync !== false;
    if ($('earnSyncIntervalMin')) $('earnSyncIntervalMin').value = String(s.earnSyncIntervalMin || 3);
    if ($('rvAuto')) $('rvAuto').checked = s.replyReviewAuto !== false;
    if ($('asFront')) $('asFront').checked = s.aiSpriteFront !== false;
    if ($('asQuotes')) $('asQuotes').checked = s.aiSpriteQuotes !== false;
    if ($('asPeekFreq')) $('asPeekFreq').value = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal';
    if ($('asPeekCooldown')) $('asPeekCooldown').value = String(s.aiSpritePeekCooldownMin || 45);
    if ($('asPeekDailyMax')) $('asPeekDailyMax').value = String(s.aiSpritePeekDailyMax || 5);
    if ($('asReplyStyle') && document.activeElement !== $('asReplyStyle')) $('asReplyStyle').value = s.aiSpriteReplyStyle || ((window.XAM && window.XAM.ReplyReviewCore && window.XAM.ReplyReviewCore.DEFAULT_REPLY_STYLE) || '');
    $('heatRise').value = String(s.heatRise);
    $('heatHot').value = String(s.heatHot);
    $('badgeStyle').value = s.badgeStyle || 'pill';
    $('hideAds').checked = s.hideAds;
    $('onlyUnfollowed').checked = s.onlyUnfollowed === true;
    $('showNotes').checked = s.showNotes;
    $('showRank').checked = s.showRank;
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
    $('rankPos').value = s.rankPos;
    $('rankLimit').value = String(s.rankLimit);
    // 流速过滤
    const rf = s.rateFilter || {};
    $('rfOn').checked = rf.on;
    $('rfShortRate').value = rf.shortRate; $('rfShortAbs').value = rf.shortAbs;
    $('rfLongRate').value = rf.longRate; $('rfLongAbs').value = rf.longAbs;
    $('rfScopeHome').checked = rf.scopeHome; $('rfScopeList').checked = rf.scopeList;
    $('rfScopeProfile').checked = rf.scopeProfile; $('rfScopeDetail').checked = rf.scopeDetail;
    // 内容屏蔽
    const cf = s.contentFilter || {};
    cfRules = Array.isArray(cf.customRules) ? cf.customRules : [];
    $('cfOn').checked = cf.on;
    $('cfLevel').value = cf.level;
    $('cfWlFollowing').checked = cf.whitelistFollowing;
    $('cfWlHandles').value = (cf.whitelistHandles || []).join(', ');
    $('cfBlHandles').value = (cf.blacklistHandles || []).join(', ');
    renderCfRules();
    $('collectMedia').checked = s.collectMedia;
    $('mutualTracker').checked = !!s.mutualTracker;
    $('bookmarkFolders').checked = s.bookmarkFolders !== false;
    $('copyMd').checked = !!s.copyMd;
    $('pasteKeepFormat').checked = s.pasteKeepFormat !== false;
    $('undoBtn').checked = s.undoBtn !== false;
    $('artEnabled').checked = s.artEnabled !== false;
    $('artUrl').value = s.artUrl || '';
    $('artImages').checked = s.artImages !== false;
    $('artCover').checked = s.artCover !== false;
    $('copyPlainRich').checked = !!s.copyPlainRich;
    $('weiboForward').checked = !!s.weiboForward;
    $('bookmarkCount').checked = !!s.bookmarkCount;
    $('enterReply').checked = !!s.enterReply;
    $('bkBtn').checked = s.bkBtn;
    $('bkFab').checked = s.bkFab;
    $('bkNsfw').checked = s.bkNsfw;
    $('bkFolder').value = s.bkFolder;
    $('bkByUser').checked = s.bkByUser;
    $('bkPattern').value = s.bkPattern;
    $('bkZip').checked = s.bkZip;
    $('bkThumb').checked = s.bkThumb;
    $('bkSkipDl').checked = s.bkSkipDl;
    $('bkCsv').checked = s.bkCsv;
    $('bkConcurrent').value = s.bkConcurrent;
    $('bkDelay').value = s.bkDelay;
    $('bkScrollMin').value = s.bkScrollMin;
    $('bkScrollMax').value = s.bkScrollMax;
    $('debug').checked = s.debug;
    // 账号情报
    $('flEnabled').checked = s.flEnabled;
    $('flFollowerBadge').checked = s.flFollowerBadge;
    $('flTierColors').checked = s.flTierColors;
    $('flShowRatio').checked = s.flShowRatio;
    $('flHoverCard').checked = s.flHoverCard;
    ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'].forEach((k) => {
      $('flCard-' + k).checked = !s.flCardFields || s.flCardFields[k] !== false;
    });
    $('flHistory').checked = s.flHistory;
    $('flDimLowQuality').checked = s.flDimLowQuality;
    $('flLayout').value = s.flLayout;
    $('flMaxTags').value = String(s.flMaxTags);
    $('flTag-relation').checked = !!s.flTags.relation;
    $('flTag-bigV').checked = !!s.flTags.bigV;
    $('flTag-farm').checked = !!s.flTags.farm;
    $('flTag-newAcct').checked = !!s.flTags.newAcct;
    $('flTag-oldAcct').checked = !!s.flTags.oldAcct;
    $('flTag-engaged').checked = !!s.flTags.engaged;
    $('flTag-lowActive').checked = !!s.flTags.lowActive;
    $('flTag-domain').checked = !!s.flTags.domain;
    $('flCustomDomains').value = s.flCustomDomains || '';
    renderBadgePreview(s);
    renderThru(s);
    fillRel(s);
    renderRelStats();
  }

  SET.getSettings(fill);
  // 别处（面板开关等）改了设置时同步过来
  SET.onSettings(fill);

  // 界面语言（v1.9.127）：静态文案按当前语言替换；切换语言后刷新本页生效
  SET.getSettings(() => {
    if (!window.XAM.I18n) return;
    XAM.I18n.applyDom(document.body);
    /* html lang + date 输入框 lang 跟随界面语言，避免 yyyy/mm/日 中英混排；
       操作通知徽标是 CSS ::before，文案经 data-notice-label 注入 */
    const uiLang = { en: 'en', ja: 'ja', zh: 'zh-CN' }[XAM.I18n.getLang()] || 'zh-CN';
    document.documentElement.lang = uiLang;
    document.querySelectorAll('input[type="date"]').forEach((el) => { el.lang = uiLang; });
    document.querySelectorAll('.mut-status').forEach((el) => { el.setAttribute('data-notice-label', t('操作通知')); });
  });
  const langSelEl = $('langSel');
  if (langSelEl) {
    SET.getSettings((s) => { langSelEl.value = s.lang || 'auto'; });
    langSelEl.addEventListener('change', () => SET.saveSettings({ lang: langSelEl.value }, () => location.reload()));
  }
  // 页头语言切换按钮（v1.9.127）：与「其他设置 · 语言」写同一 settings.lang，切换后刷新生效；
  // auto 时高亮按浏览器语言解析出的实际语言
  const langSwitchEl = $('langSwitch');
  if (langSwitchEl) {
    const paintLang = (lang) => {
      let eff = lang;
      if (!eff || eff === 'auto') {
        const n = String(navigator.language || '').toLowerCase();
        eff = n.indexOf('ja') === 0 ? 'ja' : (n.indexOf('en') === 0 ? 'en' : 'zh');
      }
      langSwitchEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.lang === eff));
    };
    SET.getSettings((s) => paintLang(s.lang || 'auto'));
    langSwitchEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      SET.saveSettings({ lang: b.dataset.lang }, () => location.reload());
    }));
  }

  bindToggle('showBadge', 'showBadge');
  bindToggle('badgeShowReply', 'badgeShowReply');
  bindToggle('badgeShowRt', 'badgeShowRt');
  bindToggle('badgeShowFans', 'badgeShowFans');
  bindToggle('badgeShowYesterday', 'badgeShowYesterday');
  bindToggle('panelEnabled', 'panelEnabled');
  bindToggle('autoSync', 'autoSync');
  bindToggle('showHeat', 'showHeat');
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
    SET.saveSettings({ aiSpriteReplyStyle: d }, savedFlash);
  });
  bindNum('heatRise', 'heatRise');
  bindNum('heatHot', 'heatHot');
  bindSelect('badgeStyle', 'badgeStyle');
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
    SET.saveSettings({ xRankEnabled: on }, () => {
      savedFlash();
      forceXRankReload();
    });
  });
  bindSelect('xRankSource', 'xRankSource');
  bindToggle('xRankGlobal', 'xRankGlobal');
  bindToggle('xRankGlobalZh', 'xRankGlobalZh');
  bindToggle('xRankGlobalOnlyEn', 'xRankGlobalOnlyEn');
  // 清空榜单缓存：后台删缓存 + 写一个 bust 时间戳，让已打开的 X 页面立即重载
  $('xRankClear').addEventListener('click', () => {
    const b = $('xRankClear');
    b.disabled = true;
    chrome.runtime.sendMessage({ type: 'xam_xrank_clear_cache' }, () => {
      void chrome.runtime.lastError;
      chrome.storage.local.set({ xam_xrank_bust: Date.now() }, () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        b.disabled = false;
        b.textContent = t('已清空 ✓');
        savedFlash();
        setTimeout(() => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {} b.textContent = t('清空并重载'); }, 1600);
      });
    });
  });
  // 四角位置重新生效：同时清掉页面里拖出来的自由位置与贴边记忆
  $('rankPos').addEventListener('change', (e) => {
    SET.saveSettings({ rankPos: e.target.value, rankPosFree: null, rankHiddenEdge: null }, savedFlash);
  });
  bindSelect('rankLimit', 'rankLimit');
  bindToggle('collectMedia', 'collectMedia');
  bindToggle('mutualTracker', 'mutualTracker');
  bindToggle('bookmarkFolders', 'bookmarkFolders');
  bindToggle('copyMd', 'copyMd');
  bindToggle('pasteKeepFormat', 'pasteKeepFormat');
  bindToggle('undoBtn', 'undoBtn');   // v1.9.106：发帖框「撤销上一步」按钮
  bindToggle('artEnabled', 'artEnabled');   // v1.9.108：文章导入
  bindToggle('artImages', 'artImages');
  bindToggle('artCover', 'artCover');
  bindToggle('copyPlainRich', 'copyPlainRich');
  bindToggle('weiboForward', 'weiboForward');
  bindToggle('bookmarkCount', 'bookmarkCount');
  bindToggle('enterReply', 'enterReply');
  // 媒体下载
  bindToggle('bkBtn', 'bkBtn');
  bindToggle('bkFab', 'bkFab');
  bindToggle('bkNsfw', 'bkNsfw');
  bindToggle('bkByUser', 'bkByUser');
  bindToggle('bkZip', 'bkZip');
  bindToggle('bkThumb', 'bkThumb');
  bindToggle('bkSkipDl', 'bkSkipDl');
  bindToggle('bkCsv', 'bkCsv');
  bindNum('bkConcurrent', 'bkConcurrent');
  bindNum('bkDelay', 'bkDelay');
  bindNum('bkScrollMin', 'bkScrollMin');
  bindNum('bkScrollMax', 'bkScrollMax');
  bindText('bkFolder', 'bkFolder');
  bindText('bkPattern', 'bkPattern');
  bindToggle('debug', 'debug');
  bindSelect('panelPos', 'panelPos');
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
      const n = parseInt(v, 10);
      return (isFinite(n) && n >= 0) ? Math.round(n) : def;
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
    $(id).addEventListener('change', () => SET.saveSettings({ rateFilter: rfRead() }, savedFlash));
  });
  $('rfReset').addEventListener('click', () => SET.saveSettings({ rateFilter: SET.DEFAULTS.rateFilter }, savedFlash));

  /* ---------- 内容屏蔽 ---------- */
  let cfRules = [];
  function cfReadBase() {
    return {
      on: $('cfOn').checked,
      level: $('cfLevel').value,
      whitelistFollowing: $('cfWlFollowing').checked,
      whitelistHandles: $('cfWlHandles').value,
      blacklistHandles: $('cfBlHandles').value,
      customRules: cfRules,
    };
  }
  ['cfOn', 'cfLevel', 'cfWlFollowing', 'cfWlHandles', 'cfBlHandles'].forEach((id) => {
    $(id).addEventListener('change', () => SET.saveSettings({ contentFilter: cfReadBase() }, savedFlash));
  });
  function renderCfRules() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const box = $('cfRuleList');
    box.textContent = '';
    const sevName = { high: t('高'), medium: t('中'), block: t('必屏蔽'), low: t('低') };
    const typeName = { keyword: t('关键词'), regex: t('正则'), domain: t('域名'), 'short-symbol': t('短符号') };
    const fieldName = { content: t('内容'), name: t('昵称'), screen_name: t('用户名'), bio: t('简介'), url: t('链接') };
    cfRules.forEach((r, i) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
  $('cfRuleAdd').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const value = $('cfRuleValue').value.trim();
    if (!value) return;
    if ($('cfRuleType').value === 'regex') {
      try { new RegExp(value, 'iu'); } catch (e) { alert(t('正则表达式无效：') + e.message); return; }
    }
    cfRules = cfRules.concat([{
      id: 'c' + Date.now(),
      type: $('cfRuleType').value,
      field: $('cfRuleField').value,
      severity: $('cfRuleSeverity').value,
      value: value,
    }].slice(0, 100));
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
    const v = selfInput.value.trim().replace(/^@+/, '');
    SET.saveSettings({ selfHandle: v }, () => {
      selfInput.value = v;
      savedFlash();
    });
  };
  selfInput.addEventListener('blur', saveSelf);
  selfInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); selfInput.blur(); } });

  // 文章导入（v1.9.108）：默认地址失焦/回车保存；非内置站点同步申请域名权限（与 AI 自定义端点同口径）
  /* ART-PERM-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  function artOriginOf(url) {
    try { return new URL(String(url || '')).origin; } catch (e) { return ''; }
  }
  // hkhelp 与 xarticle 已在 manifest.host_permissions，无需额外授权；其余站点都要申请
  function artNeedsExtraPerm(url) {
    const o = artOriginOf(url);
    if (!o) return false;
    return o !== 'https://hkhelp.pages.dev' && o !== 'https://xarticle.pages.dev';
  }
  function artPermPattern(url) {
    const o = artOriginOf(url);
    return o ? o + '/*' : '';
  }
  /* ART-PERM-PURE-END */
  function requestArtOrigin(url, cb) {
    if (!artNeedsExtraPerm(url)) { cb(true); return; }
    const pattern = artPermPattern(url);
    if (!pattern || !chrome.permissions || !chrome.permissions.request) { cb(true); return; }
    try {
      chrome.permissions.request({ origins: [pattern] }, (granted) => {
        cb(!chrome.runtime.lastError && !!granted);
      });
    } catch (e) { cb(true); }
  }
  const artUrlInput = $('artUrl');
  const saveArtUrl = () => {
    const v = artUrlInput.value.trim();
    requestArtOrigin(v, () => {
      SET.saveSettings({ artUrl: v }, () => {
        artUrlInput.value = v;
        savedFlash();
      });
    });
  };
  artUrlInput.addEventListener('blur', saveArtUrl);
  artUrlInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); artUrlInput.blur(); } });
  // v1.9.118：显式「保存」按钮（与失焦/回车保存同一逻辑），不用再猜有没有存上
  const artUrlSaveBtn = $('artUrlSave');
  if (artUrlSaveBtn) artUrlSaveBtn.addEventListener('click', () => { saveArtUrl(); artUrlInput.blur(); });

  /* ---------- AI 配置 ---------- */
  /* AI-PERM-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  // 与 manifest.host_permissions 里 8 家 AI 服务商逐一对应；这些域名无需额外授权
  const AI_FIXED_ORIGINS = [
    'https://api.deepseek.com', 'https://api.openai.com',
    'https://api.moonshot.cn', 'https://api.moonshot.ai',
    'https://open.bigmodel.cn', 'https://api.siliconflow.cn',
    'https://dashscope.aliyuncs.com', 'https://api.lkeap.cloud.tencent.com'
  ];
  function aiOriginOf(base) {
    try { return new URL(String(base || '')).origin; } catch (e) { return ''; }
  }
  // 只有「自定义端点 / 自建代理 / OpenRouter / 本地 Ollama」才需要运行时申请权限
  function aiNeedsExtraPerm(base, fixed) {
    const o = aiOriginOf(base);
    if (!o) return false;
    return (fixed || AI_FIXED_ORIGINS).indexOf(o) < 0;
  }
  function aiPermPattern(base) {
    const o = aiOriginOf(base);
    return o ? o + '/*' : '';
  }
  /* AI-PERM-PURE-END */

  function loadAi() {
    chrome.storage.local.get([AI_KEY], (res) => {
      const c = (res && res[AI_KEY]) || {};
      $('aiBase').value = c.base || 'https://api.deepseek.com';
      $('aiKey').value = c.key || '';
      $('aiModel').value = c.model || 'deepseek-flash';
      $('aiNotes').value = c.notes || '';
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
  $('aiPreset').addEventListener('change', (e) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const p = AI_PRESETS[e.target.value];
    if (!p) return;
    $('aiBase').value = p.base;
    $('aiModel').value = p.model;
    $('aiTestOut').textContent = t('已填入 ') + p.base + ' / ' + p.model + t('，记得点「保存」');
  });

  // 自定义端点（自建代理 / OpenRouter / 本地 Ollama）需在用户手势内同步申请域名权限。
  // 固定白名单里的 8 家已在 manifest.host_permissions，直接放行。
  const aiPermHint = t(' · ⚠ 未授予该域名权限，AI 请求会被拦截；可在扩展详情的「站点访问」里补开');
  function requestAiOrigin(base, cb) {
    if (!aiNeedsExtraPerm(base)) { cb(true); return; }
    const pattern = aiPermPattern(base);
    if (!pattern || !chrome.permissions || !chrome.permissions.request) { cb(true); return; }
    try {
      chrome.permissions.request({ origins: [pattern] }, (granted) => {
        cb(!chrome.runtime.lastError && !!granted);
      });
    } catch (e) { cb(true); }
  }

  $('aiSave').addEventListener('click', () => {
    const cfg = {
      base: $('aiBase').value.trim().replace(/\/+$/, ''),
      key: $('aiKey').value.trim(),
      model: $('aiModel').value.trim() || 'deepseek-flash',
      notes: $('aiNotes').value.trim()
    };
    requestAiOrigin(cfg.base, (granted) => {
      chrome.storage.local.set({ [AI_KEY]: cfg }, () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        savedFlash();
        $('aiTestOut').textContent = t('已保存 ✓') +
          (cfg.key ? '' : t('（尚未填 Key，AI 草稿不可用）')) +
          (granted ? '' : aiPermHint);
      });
    });
  });

  $('aiTest').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const base = $('aiBase').value.trim().replace(/\/+$/, '');
    const key = $('aiKey').value.trim();
    const out = $('aiTestOut');
    if (!key && !/localhost|127\.0\.0\.1/.test(base)) { out.textContent = t('请先填 API Key'); return; }
    requestAiOrigin(base, (granted) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!granted) { out.textContent = t('✗ 请先允许访问 ') + aiOriginOf(base); return; }
      out.textContent = t('测试中…');
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai_test', base: base, key: key }, (res) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    $('relEnabled').checked = s.relEnabled;
    Array.prototype.forEach.call(document.querySelectorAll('#relPos button'), (b) => {
      b.classList.toggle('on', b.dataset.v === s.relPos);
    });
    REL_KEYS.forEach((k) => {
      const it = s.relItems[k] || { on: true, color: '#888888' };
      document.querySelector('.rel-color[data-c="' + k + '"]').value = it.color;
      document.querySelector('.rel-on[data-c="' + k + '"]').checked = it.on;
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
    chrome.storage.local.get([META_KEY, 'xam_rel_v1', DATA_KEY], (res) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      if (!h) continue;
      const v = raw[k];
      if (typeof v === 'string') { if (v.trim()) out[h] = { t: v.trim(), c: '#1d9bf0' }; continue; }
      if (!v || typeof v !== 'object') continue;
      const txt = String(v.t || v.text || v.note || '').trim();
      if (txt) out[h] = { t: txt, c: /^#[0-9a-fA-F]{6}$/.test(v.c || '') ? v.c : '#1d9bf0' };
    }
    return out;
  }
  let metaMedia = {};

  function updateMeta(patch, cb) {
    // v1.9.68 修订：改走后台 writeChain 串行写（xam_meta_replace）。
    // 旧实现在设置页本地 get→set 整包覆盖，与内容脚本 xam_meta_merge 并发时会吞掉
    // 同步页/其他标签页刚写入的 rel/heat/media。删除备注依赖「整包替换」语义，
    // 不能直接用并集合并的 xam_meta_merge，后台另开一条同样排队的替换通道。
    const done = () => {
      chrome.storage.local.get([META_KEY], (res) => {
        const next = (res && res[META_KEY]) || {};
        if (cb) cb(next);
      });
    };
    try {
      chrome.runtime.sendMessage({ type: 'xam_meta_replace', meta: patch || {} }, () => {
        void chrome.runtime.lastError;
        done();
      });
    } catch (e) {
      // 兜底：消息通道不可用时退回本地写，保证设置页仍可用
      chrome.storage.local.get([META_KEY], (res) => {
        const cur = res && res[META_KEY] || {};
        const next = Object.assign({}, cur, patch || {});
        chrome.storage.local.set({ [META_KEY]: next }, () => { if (cb) cb(next); });
      });
    }
  }

  function renderNotes() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const box = $('noteList');
    const handles = Object.keys(metaNotes).sort();
    if (!handles.length) {
      box.innerHTML = t('<div class="empty-list">还没有备注。添加后，时间线上该账号名字旁会显示彩色备注标签。</div>');
      return;
    }
    box.innerHTML = '';
    handles.forEach((h) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
        const next = Object.assign({}, metaNotes);
        delete next[h];
        updateMeta({ notes: next }, () => {
          metaNotes = next;
          renderNotes();
          savedFlash();
        });
      });
      item.appendChild(dot); item.appendChild(nm); item.appendChild(nt); item.appendChild(del);
      box.appendChild(item);
    });
  }

  function loadMetaUi() {
    chrome.storage.local.get([META_KEY], (res) => {
      const m = res && res[META_KEY] || {};
      metaNotes = normalizeNotes(m.notes);
      metaMedia = m.media || {};
      renderNotes();
      renderMedia();
    });
  }

  $('noteAdd').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const h = $('noteHandle').value.trim().replace(/^@+/, '').toLowerCase();
    const noteTxt = $('noteText').value.trim();
    const c = $('noteColor').value;
    if (!h || !noteTxt) { $('noteHandle').placeholder = t('请先填账号和备注内容'); return; }
    const next = Object.assign({}, metaNotes);
    next[h] = { t: noteTxt, c: c };
    updateMeta({ notes: next }, () => {
      metaNotes = next;
      renderNotes();
      savedFlash();
      $('noteHandle').value = '';
      $('noteText').value = '';
    });
  });

  /* ---------- 媒体收集与下载 ---------- */
  const mediaChecked = new Set();

  function fileExt(u, t) {
    if (t === 'photo') return /\.png($|\?)/.test(u) ? 'png' : 'jpg';
    const m = /\.(mp4|m3u8|webm)/.exec(u);
    return m ? m[1] : 'mp4';
  }

  function renderMedia() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const box = $('mediaList');
    const urls = Object.keys(metaMedia);
    $('mediaStats').textContent = urls.length
      ? t('已收集 ') + urls.length + t(' 个媒体文件（图片为原图，视频为最高码率 mp4）。勾选后点击「下载勾选项」。')
      : t('还没有收集到媒体。在 x.com 刷包含图片/视频的时间线，地址会自动出现在这里。');
    if (!urls.length) {
      box.innerHTML = t('<div class="empty-list">空 — 去 x.com 刷一刷带图/带视频的时间线</div>');
      return;
    }
    // 新的在前
    urls.sort((a, b) => ((metaMedia[b] && metaMedia[b].ts) || 0) - ((metaMedia[a] && metaMedia[a].ts) || 0));
    box.innerHTML = '';
    urls.forEach((u) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const md = metaMedia[u] || {};
      const item = document.createElement('div');
      item.className = 'media-item';
      if (md.t === 'photo') {
        const img = document.createElement('img');
        img.className = 'thumb';
        img.loading = 'lazy';
        img.src = u.replace('?format=jpg&name=orig', '?format=jpg&name=small');
        item.appendChild(img);
      } else {
        const v = document.createElement('div');
        v.className = 'vid';
        v.textContent = md.t === 'gif' ? '🎞' : '🎬';
        item.appendChild(v);
      }
      const chk = document.createElement('label');
      chk.className = 'chk';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = mediaChecked.has(u);
      cb.addEventListener('change', () => {
        if (cb.checked) mediaChecked.add(u); else mediaChecked.delete(u);
      });
      chk.appendChild(cb);
      item.appendChild(chk);
      const del = document.createElement('span');
      del.className = 'delx';
      del.textContent = '✕';
      del.title = t('从列表移除');
      del.addEventListener('click', () => {
        const next = Object.assign({}, metaMedia);
        delete next[u];
        mediaChecked.delete(u);
        updateMeta({ media: next }, () => {
          metaMedia = next;
          renderMedia();
        });
      });
      item.appendChild(del);
      const cap = document.createElement('div');
      cap.className = 'cap2';
      cap.textContent = '@' + (md.h || '?') + ' · ' + (md.t || '');
      item.appendChild(cap);
      box.appendChild(item);
    });
  }

  $('mediaAll').addEventListener('click', () => {
    Object.keys(metaMedia).forEach((u) => mediaChecked.add(u));
    renderMedia();
  });
  $('mediaNone').addEventListener('click', () => {
    mediaChecked.clear();
    renderMedia();
  });

  let dlBusy = false;
  $('mediaDl').addEventListener('click', async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (dlBusy) return;
    const urls = Object.keys(metaMedia).filter((u) => mediaChecked.has(u));
    if (!urls.length) { $('mediaStats').textContent = t('先勾选要下载的文件'); return; }
    dlBusy = true;
    let done = 0, fail = 0;
    $('mediaStats').textContent = t('下载中 0/') + urls.length + ' …';
    for (const u of urls) {
      const md = metaMedia[u] || {};
      try {
        const resp = await fetch(u);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        const blob = await resp.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'xam_' + (md.h || 'user') + '_' + (md.id || Date.now()) + '.' + fileExt(u, md.t);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 8000);
        done++;
      } catch (e) {
        fail++;
      }
      $('mediaStats').textContent = t('下载中 ') + done + '/' + urls.length + (fail ? t(' · 失败 ') + fail : '') + ' …';
      await new Promise((r) => setTimeout(r, 350));   // 温和节流
    }
    $('mediaStats').textContent = t('完成：成功 ') + done + (fail ? t(' · 失败 ') + fail : '') + t('。若浏览器拦截了多文件下载，请在地址栏右侧选择「允许」。');
    dlBusy = false;
  });

  // 内容脚本那边收集到了新媒体 → 刷新
  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local' || !ch[META_KEY]) return;
      const nv = ch[META_KEY].newValue || {};
      metaNotes = normalizeNotes(nv.notes);
      metaMedia = nv.media || {};
      renderNotes();
      renderMedia();
    });
  } catch (e) {}

  /* ---------- 数据管理 ---------- */
  function renderDataStats() {
    chrome.storage.local.get([DATA_KEY], (res) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
  const EXPORT_HISTORY_KEYS = ['xam_fl_hist', 'xam_fl_dom', 'xam_bk_history_v1', 'xam_bk_tweets_v1',
    'xam_rel_v1', 'xam_earnings_v1', 'xam_earnings_sync_v1', 'xam_earnings_backfill_v1', 'xam_earnings_content_v1',
    'xam_post_archive_v1', 'xam_post_snaps_v1', 'xam_account_profile_v1', 'xam_benchmarks_v1', 'xam_workbench_bm_v1',
    'xam_voice_v1', 'xam_voice_looks_v1', 'xam_studio_v1', 'xam_ask_history_v1', 'xam_my_formula_v1',
    'xam_reply_review_v1', 'xam_metric_alert_v1', 'xam_hot_peek_v1', 'xam_mutual_v1', 'xam_mutual_run_v1',
    'xam_bk_folders', 'xam_posts_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_onboard_v1', 'xam_onboard_style_v1'];
  const EXPORT_UI_KEYS = ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1'];
  const EXPORT_BASE_KEYS = ['xam_data_v1', 'xam_settings_v1', 'xam_ai_cfg_v1', 'xam_meta_v1'];

  function exportKeyList(includeHistory, includeUi) {
    return [].concat(includeHistory ? EXPORT_HISTORY_KEYS : [], includeUi ? EXPORT_UI_KEYS : []);
  }
  function buildExportPayload(res, opts) {
    const r = res || {}, o = opts || {};
    const meta = r.xam_meta_v1 || {}, ai = r.xam_ai_cfg_v1 || {};
    const payload = {
      _export: 'xam', _ver: 2, _at: new Date().toISOString(),
      data: r.xam_data_v1 || null,
      settings: r.xam_settings_v1 || null,
      notes: meta.notes || {},
      ai: { base: ai.base || '', model: ai.model || '', notes: ai.notes || '' },
      _includes: { key: !!o.includeKey, history: !!o.includeHistory, ui: !!o.includeUi },
      extra: {}
    };
    if (o.includeKey) payload.ai.key = ai.key || '';
    exportKeyList(o.includeHistory, o.includeUi).forEach((k) => {
      if (r[k] !== undefined) payload.extra[k] = r[k];
    });
    return payload;
  }
  // 只有显式带 Key 的备份才覆盖已有 Key；旧格式与手机配置都不清空现有凭证
  function mergeAiConfig(cur, incoming) {
    const c = Object.assign({}, cur || {}), n = incoming || {};
    ['base', 'model', 'notes'].forEach((k) => { if (n[k]) c[k] = n[k]; });
    if (n.key) c.key = n.key;
    return c;
  }
  function parseImport(text) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    let j;
    try { j = JSON.parse(String(text || '')); } catch (e) { throw new Error(t('不是有效的 JSON 文本')); }
    if (!j || typeof j !== 'object') throw new Error(t('文件内容不是对象'));
    // 手机精简版 v1.1.0 的 _xam:1 配置文本：只迁接口/模型/备注，不覆盖桌面版内置风格
    if (j._xam === 1) {
      const base = String(j.base || '').trim();
      if (!/^https?:\/\//i.test(base)) throw new Error(t('配置文本里的接口地址不合法'));
      return {
        kind: 'mobile', patch: {}, extra: {}, notes: null,
        ai: { base: base.replace(/\/+$/, ''), key: String(j.key || ''), model: String(j.model || ''), notes: String(j.notes || '') },
        message: t('已导入手机精简版配置（接口 / 模型 / 备注）；自定义风格不覆盖桌面版内置 8 种风格，刷新 x.com 生效')
      };
    }
    if (j._export !== 'xam') throw new Error(t('不是本扩展导出的文件'));
    if (Number(j._ver) > 2) throw new Error(t('备份版本过新，请先升级扩展'));
    const patch = {};
    if (j.data && typeof j.data === 'object') patch.xam_data_v1 = j.data;
    if (j.settings && typeof j.settings === 'object') patch.xam_settings_v1 = j.settings;
    const extra = {};
    const allowed = EXPORT_HISTORY_KEYS.concat(EXPORT_UI_KEYS);
    if (j.extra && typeof j.extra === 'object') {
      allowed.forEach((k) => {
        if (j.extra[k] === undefined) return;
        try { if (JSON.stringify(j.extra[k]).length <= 2000000) extra[k] = j.extra[k]; } catch (e) {}
      });
    }
    return {
      kind: 'xam', patch: patch,
      extra: extra,
      notes: (j.notes && typeof j.notes === 'object') ? j.notes : null,
      ai: (j.ai && typeof j.ai === 'object') ? j.ai : {},
      message: t('导入完成，刷新 x.com 生效')
    };
  }
  /* EXPORT-PURE-END */

  function applyImport(parsed) {
    const patch = Object.assign({}, parsed.patch);
    if (patch.xam_settings_v1 && typeof patch.xam_settings_v1 === 'object') {
      patch.xam_settings_v1 = SET.normSettings(patch.xam_settings_v1);
    }
    Object.keys(parsed.extra || {}).forEach((k) => {
      if (parsed.extra[k] !== undefined) patch[k] = parsed.extra[k];
    });
    chrome.storage.local.get([AI_KEY, META_KEY], (cur) => {
      const c = cur || {};
      patch[AI_KEY] = mergeAiConfig(c[AI_KEY], parsed.ai || {});
      if (parsed.notes) {
        patch[META_KEY] = Object.assign({}, c[META_KEY] || {}, {
          notes: Object.fromEntries(Object.entries(Object.assign({}, (c[META_KEY] || {}).notes || {}, parsed.notes)).slice(-5000))
        });
      }
      chrome.storage.local.set(patch, () => {
        renderDataStats(); loadAi(); loadMetaUi(); SET.getSettings(fill);
        $('dataStats').textContent += ' · ' + parsed.message;
      });
    });
  }

  try { if (chrome.storage.local.getBytesInUse) chrome.storage.local.getBytesInUse(null, (n) => { if (!chrome.runtime.lastError && $('dataStats')) $('dataStats').textContent += ' · ' + t('本地占用约 ') + (Math.round((Number(n)||0)/104857.6)/10) + ' MB'; }); } catch (e) {}
  $('expBtn').addEventListener('click', () => {
    const incHistory = $('expIncludeHistory').checked;
    const incUi = $('expIncludeUi').checked;
    const keys = EXPORT_BASE_KEYS.concat(exportKeyList(incHistory, incUi));
    chrome.storage.local.get(keys, (res) => {
      const payload = buildExportPayload(res || {}, {
        includeKey: $('expIncludeKey').checked,
        includeHistory: incHistory, includeUi: incUi
      });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'xam-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });
  });

  $('impBtn').addEventListener('click', () => $('impFile').click());
  $('impFile').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      try { applyImport(parseImport(rd.result)); }
      catch (err) { $('dataStats').textContent = t('导入失败：') + (err && err.message ? err.message : t('文件解析失败')); }
    };
    rd.readAsText(f);
    e.target.value = '';
  });

  $('clrBtn').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!confirm(t('确定清空今日统计数据？此操作不可恢复。（备注与媒体收集不受影响）'))) return;
    chrome.storage.local.remove([DATA_KEY], () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      renderDataStats();
      $('dataStats').textContent = t('已清空。回到 x.com 刷新页面重新统计。');
    });
  });

  /* ---------- 媒体下载：下载历史 ---------- */

  const BK_HISTORY_KEY = 'xam_bk_history_v1';
  let bkHist = {};                       // url → rec
  let bkHistDirty = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function fmtTs(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function loadBkHist() {
    chrome.storage.local.get([BK_HISTORY_KEY], (res) => {
      bkHist = (res && res[BK_HISTORY_KEY]) || {};
      renderBkHist();
      if (!bkHistDirty) chrome.storage.onChanged.addListener((ch, area) => {
        if (area === 'local' && ch[BK_HISTORY_KEY] && !bkHistDirty) {
          bkHist = ch[BK_HISTORY_KEY].newValue || {};
          renderBkHist();
        }
      });
    });
  }

  function renderBkHist() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const q = ($('bkHistQ').value || '').toLowerCase().trim();
    const type = $('bkHistType').value;
    const recs = Object.keys(bkHist).map((u) => bkHist[u]).filter((r) => r && r.u);
    let shown = recs;
    if (q) shown = shown.filter((r) => ((r.h || '') + (r.f || '') + (r.id || '')).toLowerCase().indexOf(q) !== -1);
    if (type) shown = shown.filter((r) => r.t === type);
    shown.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    $('bkHistStats').textContent = t('共 ') + recs.length + t(' 条记录') + (shown.length !== recs.length ? t('，筛选后 ') + shown.length + t(' 条') : '') + t('（上限 5000，超出自动淘汰最旧）');
    const MAXSHOW = 200;
    $('bkHistList').innerHTML = shown.slice(0, MAXSHOW).map((r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const isImg = r.t !== 'video' && r.t !== 'gif';
      const thumb = isImg ? r.u : (r.u && r.u.indexOf('video.twimg') === 0 ? '' : r.u);
      return '<div class="media-item" style="display:flex;gap:8px;align-items:center;padding:6px 4px;border-bottom:1px solid rgba(127,127,127,.15);">' +
        (thumb ? '<img src="' + esc(thumb) + '" referrerpolicy="no-referrer" style="width:44px;height:44px;object-fit:cover;border-radius:6px;flex:none;">' : '<span style="width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(127,127,127,.12);border-radius:6px;">🎬</span>') +
        '<div style="min-width:0;flex:1;line-height:1.5;">' +
        '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;">@' + esc(r.h || '?') + ' · ' + esc(r.t || 'photo') + '</div>' +
        '<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.65;font-size:11px;">' + esc(r.f || r.u) + '</div>' +
        t('<div style="opacity:.5;font-size:11px;">推文 ') + esc(r.id || '?') + t(' · 下载于 ') + fmtTs(r.ts) + '</div>' +
        '</div>' +
        '<a class="btn" href="' + esc(r.u) + t('" target="_blank" referrerpolicy="no-referrer" style="flex:none;font-size:11px;padding:4px 8px;">打开</a>') +
        '</div>';
    }).join('') + (shown.length > MAXSHOW ? t('<p class="note">仅显示最新 ') + MAXSHOW + t(' 条，可先用筛选缩小范围。</p>') : '');
  }

  $('bkHistQ').addEventListener('input', renderBkHist);
  $('bkHistType').addEventListener('change', renderBkHist);
  $('bkHistCsv').addEventListener('click', () => {
    if (!licPro()) { $('bkHistStats').textContent = lockMsg(t('CSV 导出')); return; } try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const recs = Object.keys(bkHist).map((u) => bkHist[u]).filter((r) => r && r.u)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (!recs.length) { $('bkHistStats').textContent = t('没有可导出的记录'); return; }
    const csvCell = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const rows = [[t('用户'), t('推文ID'), t('类型'), t('保存路径'), t('媒体地址'), t('下载时间')]];
    recs.forEach((r) => rows.push([r.h, r.id, r.t, r.f, r.u, fmtTs(r.ts)]));
    const csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xam-backup-history-' + Date.now() + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  $('bkHistClear').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (!Object.keys(bkHist).length) return;
    if (!confirm(t('确定清空全部 ') + Object.keys(bkHist).length + t(' 条下载历史？此操作不可恢复。'))) return;
    bkHistDirty = true;
    chrome.storage.local.remove(BK_HISTORY_KEY, () => {
      bkHist = {};
      bkHistDirty = false;
      renderBkHist();
      savedFlash();
    });
  });
  loadBkHist();

  /* ---------- 侧栏导航 + 卡片手风琴（一次只展开一个） ---------- */
  // 侧栏显示当前加载的扩展版本：改完代码忘了刷新扩展时，一眼能看出来
  try {
    const vEl = $('verLine');
    if (vEl) vEl.textContent = 'v' + chrome.runtime.getManifest().version;
  } catch (e) {}
  const links = Array.prototype.slice.call(document.querySelectorAll('#nav a'));
  const secs = links.map((a) => document.querySelector(a.getAttribute('href')));
  const GROUP_NAMES = ['时间线', '排行榜', '关系梳理', '发帖工具', '媒体下载', '推文归档', 'AI 助手', '评论巡检', '推文翻译', '数据管理', '其他设置', '创作者收益', '注册许可', '关于'];  // v1.9.119 后台信息架构重组、v1.9.124 其他设置移至关于之前、v1.9.129 新增注册许可组、v1.9.155 新增评论巡检组，与侧栏严格同序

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

    const handleOf = () => String((el('arcH') && el('arcH').value || '').toLowerCase().replace(/^@/, ''));
    const dayOf = (ts) => {
      const d = new Date(ts);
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
      for (const id in arcData) {
        const t = arcData[id];
        if (!t || !t.id) continue;
        if (t.kind === 'rt') continue;
        if (t.kind === 'reply' && !inc) continue;
        if (h && String(t.h || t.handle || '').toLowerCase() !== h) continue;
        const day = dayOf(t.ts || t.t || Date.now());
        if (from && day < from) continue;
        if (to && day > to) continue;
        out.push(t);
      }
      out.sort((a, b) => (b.ts || b.t || 0) - (a.ts || a.t || 0));
      return out;
    }
    function refreshStat() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
          arcData = (r && r[ARC_KEY]) || {};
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
      findX((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (id == null) {
          if (cb) cb({ ok: false, error: t('没找到已加载助手的 X 标签页，请先打开 x.com 并刷新，登录本人账号后重试') });
          return;
        }
        xTabId = id;
        try {
          chrome.tabs.sendMessage(id, Object.assign({ type: 'xam_arc_collect', cmd: cmd },
            cmd === 'start' ? { handle: handleOf() } : {}), (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
            const err = chrome.runtime.lastError; void err;
            if (err) { xTabId = null; if (cb) cb({ ok: false, error: t('X 标签页已失效，请刷新后重试') }); return; }
            if (cb) cb(r || { ok: true });
          });
        } catch (e) { xTabId = null; if (cb) cb({ ok: false, error: String(e) }); }
      });
    }

    function doExport() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      const name = 'xam-posts-' + String(h).replace(/[^\w\u4e00-\u9fa5-]/g, '_') + '-' + dayOf(Date.now()) + '.' + ext;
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
      chrome.runtime.onMessage.addListener((msg) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!msg || msg.type !== 'xam_arc_progress') return;
        if (msg.phase === 'start') {
          setCollecting(true);
          setMsg(t('正在收集 @') + (msg.handle || '') + t(' 的原创主贴，X 页面会自动向下滚动…'));
        } else if (msg.phase === 'tick') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          loadArc();
          setMsg(t('已收录 ') + msg.n + t(' 条原创，仍在滚动…'));
        } else if (msg.phase === 'done') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          setCollecting(false);
          loadArc();
          const why = msg.reason === 'stall' ? t('（页面已到底或暂无新推文）')
            : msg.reason === 'limit' ? t('（达到单次滚动上限）') : '';
          setMsg(t('收集结束') + why + t('，本次共 ') + msg.n + t(' 条原创。点「导出归档」保存。'));
        }
      });
    } catch (e) {}

    if (el('arcCollect')) el('arcCollect').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (collecting) return;
      setMsg(t('正在定位 X 标签页…'));
      sendArc('start', (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!r || !r.ok) { setMsg((r && r.error) || t('启动收集失败')); return; }
        setCollecting(true);
        setMsg(t('已通知 X 页面开始滚动收集，请保持该标签页在前台…'));
      });
    });
    if (el('arcStop')) el('arcStop').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      setMsg(t('正在停止…'));
      sendArc('stop', (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {} if (!r || !r.ok) { setMsg((r && r.error) || t('停止失败')); } });
    });
    if (el('arcExport')) el('arcExport').addEventListener('click', doExport);
    [el('arcH'), el('arcReply'), el('arcFrom'), el('arcTo')].forEach((x) => {
      if (x) x.addEventListener('change', refreshStat);
    });

    loadArc();
  })();

  /* ---------- v1.9.71 关系梳理：纯后台检测，结果在本页展示 ---------- */
  (function initMutualPanel() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    const mut = (id) => $(id);
    // v1.9.101：与 mutual.js 同口径——firstSeen（本地历史首次出现）优先，
    // detectedAt 仅作旧数据兜底。旧版每轮覆写 detectedAt 会让 48h 保护清空列表。
    const seenAt = (u) => {
      const f = u && u.firstSeen, d = u && u.detectedAt;
      if (typeof f === 'number' && f > 0) return f;
      if (typeof d === 'number' && d > 0) return d;
      return 0;
    };

    // v1.9.78：注册时间显示成「注册 2015-05」，读不到返回空串（不显示假日期）
    const regText = (u) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!u || typeof u.createdAt !== 'number') return '';
      const d = new Date(u.createdAt);
      if (isNaN(d.getTime())) return '';
      const m = d.getMonth() + 1;
      return t(' · 注册 ') + d.getFullYear() + '-' + (m < 10 ? '0' + m : m);
    };
    // v1.9.81：最后发推时间（深度检测才有）。0 = 查过但一条推文都没有。
    // v1.9.83：文案改成「最后更新」，直接跟在注册时间后面，一眼看出这号还活不活。
    const actText = (u) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!u || typeof u.lastActive !== 'number') return '';
      if (u.lastActive === 0) return t(' · 从未发推');
      const d = new Date(u.lastActive);
      if (isNaN(d.getTime())) return '';
      const m = d.getMonth() + 1;
      return t(' · 最后更新 ') + d.getFullYear() + '-' + (m < 10 ? '0' + m : m);
    };

    // v1.9.82：回复往来次数（深度检测才有）。replyN 为 undefined = 没统计过，绝不显示成 0。
    const chatText = (u) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!u || typeof u.replyN !== 'number') return '';
      if (u.replyN === 0) return t(' · 无回复往来');
      const last = Number(u.chatLast) || 0;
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
          // 有多个 X 标签页时，优先挑正停在关注/粉丝页的那个——
          // 滚动补齐只在这两个页面能生效，挑错页面等于白跑一遍。
          const isListPath = (p) => /\/[^/]+\/(following|followers|verified_followers)\/?$/i.test(String(p || '')) ||
            /^\/(following|followers)\/?$/i.test(String(p || ''));
          const finish = () => {
            const pick = onList != null ? onList : found;
            if (pick != null) xTabId = pick;
            cb(pick);
          };
          if (!left) { finish(); return; }
          list.forEach((t) => {
            try {
              chrome.tabs.sendMessage(t.id, { type: 'xam_mutual_cmd', cmd: 'ping' }, (r) => {
                void chrome.runtime.lastError;
                if (r && r.ok === true) {
                  if (isListPath(r.path)) { if (onList == null) onList = t.id; }
                  else if (found == null) found = t.id;
                }
                if (--left === 0) finish();
              });
            } catch (e) { if (--left === 0) finish(); }
          });
        });
      } catch (e) { cb(null); }
    }
    function cmd(payload, cb) {
      findXTab((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!id) { if (cb) cb({ ok: false, error: t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试') }); return; }
        try {
          chrome.tabs.sendMessage(id, Object.assign({ type: 'xam_mutual_cmd' }, payload), (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
          ST = (r && r[MUT_KEY]) || null;
          const run = r && r[RUN_KEY];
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

    function indexUsers(list) {
      const out = {};
      (list || []).forEach((u) => { if (u && u.id) out[String(u.id)] = u; });
      return out;
    }
    function classify() {
      // v1.9.90：页签口径改成「关注 / 粉丝 / 互关 / 未回关我 / 我未回关 / 曾互关」。
      // 原来第一栏是「全部」（关注∪粉丝去重），把两个不同方向的集合混成一个数，
      // 看的人没法核对「关注 7387、粉丝 8984」到底对不对。现在两个全集各占一栏，
      // 后面四栏是它们之间的关系（互关＝交集，未回关我＝关注−粉丝，我未回关＝粉丝−关注）。
      if (!ST) return { all: [], following: [], followers: [], mutual: [], notback: [], idont: [], ever: [], star: [] };
      const fol = indexUsers(ST.following ? Object.keys(ST.following).map((id) => ST.following[id]) : []);
      const fan = indexUsers(ST.followers ? Object.keys(ST.followers).map((id) => ST.followers[id]) : []);
      const out = { all: [], following: [], followers: [], mutual: [], notback: [], idont: [], ever: [], star: [] };
      const seen = {};
      for (const id in fol) {
        const u = Object.assign({}, fol[id], { id, side: 'following' });
        seen[id] = 1; out.all.push(u); out.following.push(u);
        if (u.followedBy === true) out.mutual.push(u);
        else if (u.followedBy === false) out.notback.push(u);
        if (ST.everMutual && ST.everMutual[id] && u.followedBy === false) out.ever.push(u);
        if (ST.stars && ST.stars[id]) out.star.push(u);
      }
      for (const id in fan) {
        const u = Object.assign({}, fan[id], { id, side: 'follower' });
        // v1.9.94：与 mutual.js 的 classify 保持一致——关注/粉丝可能来自不同通道，
        // 同一账号的认证状态只有一个真值，任一来源为真即真；缺的注册时间/粉丝数也补上。
        const f = fol[id];
        if (f) {
          if (f.blue === true) u.blue = true;
          if (f.verified === true) u.verified = true;
          if (typeof u.createdAt !== 'number' && typeof f.createdAt === 'number') u.createdAt = f.createdAt;
          if (typeof u.followers !== 'number' && typeof f.followers === 'number') u.followers = f.followers;
        }
        if (!seen[id]) out.all.push(u);
        out.followers.push(u);
        if (!fol[id]) out.idont.push(u);
        if (ST.stars && ST.stars[id] && !out.star.some((x) => x.id === id)) out.star.push(u);
      }
      return out;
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
        const inN = Number(a.inN) || 0, outN = Number(a.outN) || 0;
        return Object.assign({}, u, {
          lastActive: a.ts, activeAt: a.at,
          // replyN 只在「确实统计过互动」时存在；没统计过保持 undefined，绝不写 0
          replyN: a.hasRep ? inN + outN : undefined,
          chatIn: inN, chatOut: outN,
          chatLast: Math.max(Number(a.inLast) || 0, Number(a.outLast) || 0)
        });
      });
      const d = Number(period);
      if (isFinite(d) && d > 0) {
        const since = Date.now() - d * DAY;
        // v1.9.101：统一用 seenAt（firstSeen 优先），避免 detectedAt 每轮被覆写
        // 让「查询时段」退化成「只看本次扫描」。
        list = list.filter((u) => seenAt(u) >= since);
      }
      const o = verify;
      // 粉丝数上限筛选：勾多个时取最严格（最小）的阈值。
      // 粉丝数读不到（null/undefined）的一律排除，避免把大号混进「小号」结果里。
      const caps = [];
      // v1.9.98：5000/2000 阈值下调为 1000/500（内部 key ff5000/ff2000 沿用历史名，不改）。
      if (o.ff10000) caps.push(10000);
      if (o.ff5000) caps.push(1000);
      if (o.ff2000) caps.push(500);
      const fanCap = caps.length ? Math.min.apply(null, caps) : 0;
      // v1.9.101：「注册不足 N 年」合并计算，同时勾选取更宽松的 3 年；按日历减年，
      // 避免 365 天近似在闰年累积误差。原「注册超过 10 年」已改为「注册不足 3 年」。
      const tNow = Date.now();
      let newYears = 0;
      if (o.acc1y) newYears = Math.max(newYears, 1);
      if (o.acc3y) newYears = Math.max(newYears, 3);
      let accCut = 0;
      if (newYears) {
        const ad = new Date(tNow);
        ad.setFullYear(ad.getFullYear() - newYears);
        accCut = ad.getTime();
      }
      // 老号档只剩「超过 15 年」
      let oldCut = 0;
      if (o.old15y) {
        const od = new Date(tNow);
        od.setFullYear(od.getFullYear() - 15);
        oldCut = od.getTime();
      }
      const wantAll = !o.blue && !o.other && !o.none;
      // v1.9.81「超过 1 年未更新」：只看深度检测查到的 lastActive。
      // 0 = 查过但从未发过推，同样算未更新；没查过的（undefined）一律排除，不猜。
      const idleCut = o.inactive1y ? Date.now() - 365 * DAY : 0;
      list = list.filter((u) => {
        if (fanCap && !(typeof u.followers === 'number' && u.followers < fanCap)) return false;
        if (accCut && !(typeof u.createdAt === 'number' && u.createdAt > accCut)) return false;
        if (oldCut && !(typeof u.createdAt === 'number' && u.createdAt < oldCut)) return false;
        if (o.suspect && ['fake_account', 'timeout', 'suspended'].indexOf(u.interstitial) < 0) return false;
        if (idleCut) {
          if (typeof u.lastActive !== 'number') return false;
          if (u.lastActive !== 0 && u.lastActive >= idleCut) return false;
        }
        // v1.9.82 回复往来：只认补查到的次数；没查过（undefined）一律排除，不猜成 0
        if (o.reply10 || o.reply0) {
          if (typeof u.replyN !== 'number') return false;
          if (o.reply10 && !(u.replyN > 10)) return false;
          if (o.reply0 && u.replyN !== 0) return false;
        }
        if (o.protect48 && seenAt(u) > Date.now() - 2 * DAY) return false;
        if (wantAll) return true;
        const blue = !!u.blue, vr = !!u.verified;
        return (o.blue && blue) || (o.other && vr && !blue) || (o.none && !blue && !vr);
      });
      const q = String(query || '').trim().toLowerCase();
      if (q) list = list.filter((u) => String(u.handle || '').toLowerCase().indexOf(q) >= 0 ||
        String(u.name || '').toLowerCase().indexOf(q) >= 0);
      list.sort((a, b) => seenAt(b) - seenAt(a));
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
      if (t === 'star') return tt('<span class="mut-tag star">★ 特别</span>');
      // v1.9.79：受限/封禁标记在所有页签都优先展示，免得在「互关」页签里被标成「互关」看不出来
      if (['fake_account', 'timeout', 'suspended'].indexOf(u.interstitial) >= 0) {
        return '<span class="mut-tag warn">' + (u.interstitial === 'suspended' ? tt('疑似封禁') : tt('账号受限')) + '</span>';
      }
      // v1.9.103：两个方向的单方面未互关，文案要对仗、不能都叫「未回关」：
      // 粉丝页＝我未回关对方（「未回关对方」）；关注页＝对方未回关我（「对方未回关」）。
      if (t === 'idont') return tt('<span class="mut-tag real">未回关对方</span>');
      if (t === 'ever' || t === 'notback') {
        if (u.followingCount === 0) return tt('<span class="mut-tag warn">关注数0</span>');
        return '<span class="mut-tag real">' + (t === 'ever' ? tt('已取关我') : tt('对方未回关')) + '</span>';
      }
      // 全集页签：每行都要回答「这个人跟我是哪种关系」，不能含糊
      let rel;
      if (t === 'followers') {
        rel = isMut ? tt('<span class="mut-tag ok">互关</span>')
          : tt('<span class="mut-tag real" title="对方关注了你，你没有回关">未回关对方</span>');
      } else if (t === 'following') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        rel = isMut ? tt('<span class="mut-tag ok">互关</span>')
          : (C.__mg.nb[sid]
            ? tt('<span class="mut-tag real" title="你关注了他，他没有回关你">对方未回关</span>')
            : tt('<span class="mut-tag" title="X 没有返回这个人的回关状态，不做推断">未知</span>'));
      } else {
        // 其余页签（互关/全部）：只有真在互关集合里才标互关
        rel = isMut ? tt('<span class="mut-tag ok">互关</span>') : '<span class="mut-tag">—</span>';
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
    function vbIcon(title, gold) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      return '<span class="mut-vbwrap" title="' + esc(title || t('X 蓝V 认证')) + '">' +
        '<svg class="mut-vb' + (gold ? ' gold' : '') + '" viewBox="0 0 22 22" aria-hidden="true">' +
        '<path d="' + VB_PATH + '"/></svg></span>';
    }
    // v1.9.100：认证徽章统一放到 @ID 后面（X 官方「名字后跟徽章」的原生位置）。
    // 原来只在最右栏 tagFor() 里显示，但那个函数在「未回关/已取关/未回关对方/特别」
    // 等页签会提前 return，压根走不到徽章逻辑——所以那些列表一个蓝V都看不到。
    // 放到 ID 后这一行所有页签都渲染，才能真正做到「所有列表都有」。
    function idBadge(u) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!u) return '';
      const ico = u.blue ? vbIcon('X 蓝V 认证')
        : (u.verified ? vbIcon('X 认证账号', true) : '');
      return ico ? '<span class="mut-idbadge">' + ico + '</span>' : '';
    }
    // ===== v1.9.86：头像/昵称 → 打开 X 主页；悬停 → 简介卡 =====
    // 简介卡全部用本地已存字段（bio / 粉丝 / 关注 / 注册 / 最后更新），
    // 不发任何请求、不往 X 页面注入任何东西 —— 与「X 页面零 UI」的口径一致。
    let cardEl = null, cardTimer = 0, cardHideTimer = 0, cardId = '', curRows = [], curCls = null;
    function ymText(ts) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    function relLabel(u, cls) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      d.addEventListener('mouseleave', () => { cardHideTimer = setTimeout(hideCard, 160); });
      d.addEventListener('click', (e) => {
        if (!e.target || !e.target.closest) return;
        const b = e.target.closest('[data-goprofile]');
        if (b) { openProfile(b.dataset.goprofile); hideCard(); }
      });
      // 滚动/改窗口大小时卡片会脱锚，直接收起，别让它飘在半空
      window.addEventListener('scroll', hideCard, true);
      window.addEventListener('resize', hideCard);
      document.body.appendChild(d);
      cardEl = d;
      return d;
    }
    function showCard(id, anchor) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      let u = null;
      for (let i = 0; i < curRows.length; i++) if (String(curRows[i].id) === String(id)) { u = curRows[i]; break; }
      if (!u) return;
      const el = ensureCard();
      // 头像从 _normal(48px) 换 _400x400，卡片上才不糊
      const av = u.avatar ? String(u.avatar).replace(/_normal(\.[a-z]+)?(\?.*)?$/i, '_400x400$1$2') : '';
      const nm = u.name || (u.handle ? '@' + u.handle : String(u.id));
      const bio = String(u.bio || '').trim();
      const rel = relLabel(u, curCls);
      const badge = u.blue ? vbIcon('X 蓝V 认证')
        : (u.verified ? vbIcon('X 认证账号', true) : '');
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
        '<div class="mc-nums"><b>' + (u.followingCount != null ? u.followingCount : '—') +
          t('</b> 正在关注　<b>') + (u.followers != null ? u.followers : '—') + t('</b> 关注者</div>') +
        (meta ? '<div class="mc-meta">' + esc(meta) + '</div>' : '') +
        '<button class="mc-go" data-goprofile="' + esc(u.handle || '') + t('">打开主页 ↗</button>');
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
      autoDeepTimer = setTimeout(() => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        autoDeepTimer = 0; autoDeepKey = '';
        if (!autoDeepOn || autoDeepBusy) return;
        if (tab !== keepTab || page !== keepPage) return;  // 用户已经翻页，这页不再补
        const use = todo.slice(0, 50).map((u) => ({ id: String(u.id), handle: u.handle || '' }));
        if (!use.length) return;
        autoDeepBusy = true;
        autoDeepDone[key] = Date.now();
        setStatusText(t('正在自动补查本页 ') + use.length + t(' 个账号的最后更新时间与互动次数…'));
        cmd({ cmd: 'deepPage', items: use }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    function render() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
        } else if (verify.inactive1y && !r.hasActivity) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          // v1.9.81：最后发推时间要靠深度检测补查，没查过时列表里根本没有这个字段
          tip = t('「超过 1 年未更新」要先补查最后发推时间：勾着这个条件点「开始检测」，读完列表后会自动补查（较慢）');
        } else if (tab === 'idont' && ST && ST.lastScanAt) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          // 反向核对：粉丝数远大于这里的人数，说明粉丝列表没读全（被限流截断）
          const g = ST.diag || {};
          tip = t('关注你的人里没有你未回关的') +
            (g.fanTrunc || (g.fan && g.fanTotal && g.fan < g.fanTotal * 0.9)
              ? t('；但粉丝列表被截断了（只读到 ') + (g.fan || 0) + '/' + (g.fanTotal || '?') +
                '，' + (g.fanPages || 0) + t(' 页后停），这一类的数字不可信，请稍后重新检测')
              : t('（当前筛选条件下）')) + '。';
        } else if (tab === 'ever' && ST && ST.lastScanAt) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          // v1.9.81：这一类靠「历次检测」比对得来，第一次检测时没有历史可比，必然为空。
          // 之前只显示「这个筛选下没有数据」，看起来就像功能坏了。
          const g = ST.diag || {};
          if (g.fanTrunc || g.folTrunc) {
            tip = t('列表被截断了（关注 ') + (g.fol || 0) + '/' + (g.folTotal || '?') +
              t('，粉丝 ') + (g.fan || 0) + '/' + (g.fanTotal || '?') + t('），这一类的数字不可信，请稍后重新检测。');
          } else if (g.everPool > 0) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
            // v1.9.90：池子里有记录却没人进来，说明是「真的没人取关」，说清楚而不是让人以为没算
            tip = t('本地已记录 ') + g.everPool + t(' 个曾经互关过的账号，这次检测它们仍然都在关注你——') +
              t('也就是说这段时间没有人取消回关。之后有人取关你，会出现在这里。');
          } else {
            tip = t('「曾互关，现已取关我」靠历次检测比对得出：第一次检测时还没有历史可比，必然为空。') +
              t('之后再检测一次，中途把你取关的人才会出现在这里。');
          }
        } else if (verify.inactive1y && r.hasActivity && ST && ST.lastScanAt) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          tip = t('已补查的账号里，没有超过 1 年未更新的；想看更多请重新检测（每次最多补查 150 个）');
        } else if (verify.reply10 && verify.reply0) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          // 互斥：不可能同时「>10 次」和「0 次」
          tip = t('「互动次数大于 10」和「互动次数为 0」不可能同时成立，去掉其中一个再看');
        } else if ((verify.reply10 || verify.reply0) && !r.hasRep) {
          tip = t('「互动次数」要先补查回复往来：勾着这个条件点「开始检测」，读完列表后会自动补查（较慢）');
        } else if ((verify.reply10 || verify.reply0) && r.hasRep && ST && ST.lastScanAt) {
          tip = t('已补查的账号里没有符合互动次数条件的。注意只统计对方最近约 40 条动态，更早的往来不算；') +
            t('想看更多请重新检测（每次最多补查 150 个）');
        } else if (verify.suspect && ST && ST.lastScanAt) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
          (u.avatar ? '<img src="' + esc(u.avatar) + '" alt="" loading="lazy" referrerpolicy="no-referrer" data-card="' +
            esc(u.id) + '" data-h="' + esc(u.handle || '') + '">' : '') +
          '<div class="who"><b data-card="' + esc(u.id) + '" data-h="' + esc(u.handle || '') +
          t('" title="点击打开 @') + esc(u.handle || u.id) + t(' 的主页">@') + esc(u.handle || u.id) + idBadge(u) + '</b><span>' + esc(u.name || '') +
          (u.followers != null ? t(' · 粉丝 ') + u.followers : '') + regText(u) + actText(u) + chatText(u) + '</span></div>' +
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
        findXTab((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
          cmd({ cmd: 'deepPage', items: use }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      box.querySelectorAll('[data-sel]').forEach((c) => c.addEventListener('change', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
        mut('mutSelCount').textContent = t('已选 ') + selected.size + t(' 人');
        mut('mutBulk').disabled = !selected.size;
      }));
      box.querySelectorAll('[data-ignore]').forEach((b) => b.addEventListener('click', () => {
        cmd({ cmd: 'ignore', id: b.dataset.ignore }, () => setTimeout(loadAndRender, 120));
      }));
      mut('mutSelCount').textContent = t('已选 ') + selected.size + t(' 人');
      mut('mutBulk').disabled = !selected.size;
      const on = ST && ST.mutualTracker !== false;
      mut('mutPageState').textContent = ST && ST.lastScanAt ? (t('上次检测：') + new Date(ST.lastScanAt).toLocaleString()) : '';
      // v1.9.81：一行诊断。「某两类为 0」时，先看这里就知道是列表没读全还是本来就没有。
      const dg = mut('mutDiag');
      if (dg) {
        const g = ST && ST.diag;
        if (!g) dg.textContent = '';
        else {
          // v1.9.85：把「为什么停下来」翻成人话。只写「未读全」等于没说，
          // 「第 N 页起返回空」和「已到底」需要完全不同的处置。
          const whyTxt = (end, emptyAt) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
                  (['fake_account', 'timeout', 'suspended'].indexOf(eu.interstitial) >= 0 || eu.followingCount === 0)) everAbn++;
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
          } else if (g.fan) { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
          } else if (fs === 'ok') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
            line += t('　（已用滚动补齐 ') + (g.fanScrollN || 0) + t(' 个）');
          } else if (fs === 'empty') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
            line += t('　（已在粉丝页滚动补齐，X 没再加载出新数据，这是它的硬限制）');
          } else if (fs === 'err') { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    function applyRunUI() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      findXTab((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
        cmd({ cmd: 'scan', verify: Object.assign({}, verify) }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    mut('mutStop').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      setStatusText(t('正在停止…'));
      cmd({ cmd: 'stop' }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      findXTab((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!id) { setStatusText(t('没有找到已加载助手的 X 标签页，请打开 x.com 并刷新页面后重试')); return; }
        cmd({ cmd: 'scan', verify: Object.assign({}, verify, { onlyFollowers: true }) }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          if (r && r.ok === false) setStatusText(r.error || t('指令发送失败'));
          else {
            setStatusText(t('只补读粉丝列表中…（若提示不在粉丝页，请先点上方的「打开我的粉丝页」）'));
            setTimeout(loadAndRender, 600);
          }
        });
      });
    });
    mut('mutOpenFan').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    mut('mutBulk').addEventListener('click', async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      let ids = Array.from(selected);
      if (!ids.length) return;
      // v1.9.129 注册许可门控：免费版批量取关 10 个/天（本地按自然日计数，发出指令即计），Pro 不限量
      const QUOTA_KEY = 'xam_unfollow_quota_v1';
      const today = new Date().toDateString();
      let quotaUsed = 0;
      if (LIC()) await LIC().ready();
      if (!licPro()) {
        quotaUsed = await new Promise((resolve) => {
          try {
            chrome.storage.local.get([QUOTA_KEY], (r) => {
              const q = r && r[QUOTA_KEY];
              resolve(q && q.date === today ? (Number(q.count) || 0) : 0);
            });
          } catch (e) { resolve(0); }
        });
        const remaining = LIC() ? LIC().unfollowRemaining(false, quotaUsed) : Math.max(0, 10 - quotaUsed);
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
        return ['fake_account', 'timeout', 'suspended'].indexOf(u.interstitial) >= 0 || u.followingCount === 0;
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
      cmd({ cmd: 'bulk', ids: ids, gentle: verify.gentle === true }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (r && r.ok === false) setStatusText(r.error || t('指令发送失败'));
        else {
          setStatusText(t('已发出取关指令…')); setTimeout(loadAndRender, 300);
          if (!licPro()) {
            try {
              chrome.storage.local.set({ [QUOTA_KEY]: { date: today, count: quotaUsed + ids.length } });
            } catch (e) {}
          }
        }
      });
    });
    // v1.9.104：原来回调直接丢给 loadAndRender，失败被吞、storage 还是旧的「取关中」，
    // 表现为点停止毫无反应。现在任何结果都给反馈并清本地状态。
    mut('mutBulkStop').addEventListener('click', () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      setStatusText(t('正在停止取关…'));
      cmd({ cmd: 'stopBulk' }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
        period = parseInt(b.dataset.period, 10); page = 0;
        mut('mutCustomDays').style.display = 'none';
        document.querySelectorAll('.mut-bar button[data-period]').forEach((x) => x.classList.toggle('on', x === b));
        render();
      }
    }));
    mut('mutCustomDays').addEventListener('change', (e) => {
      const n = parseInt(e.target.value, 10);
      if (n > 0) { period = n; page = 0; render(); }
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
      cmd({ cmd: 'stat' }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
    if (fa) fa.addEventListener('change', (e) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      }
    } catch (e) {}
    function renderLic() {
      const st = LIC().state();
      let text, cls = 'is-info';
      if (st.status === 'pro' && st.kind === 'lifetime') {
        text = t('✅ Pro 已激活：终身版，永不过期'); cls = 'is-ok';
      } else if (st.status === 'pro') {
        const days = Math.max(0, Math.ceil((st.exp - Date.now()) / 86400000));
        text = t('✅ Pro 已激活：到期日 ') + new Date(st.exp).toLocaleDateString() +
          t('（还剩 ') + days + t(' 天）') + (days <= 7 ? t('，记得续费') : '');
        cls = days <= 7 ? 'is-warn' : 'is-ok';
      } else if (st.status === 'expired') {
        text = t('⏰ 注册许可已过期（到期日 ') + new Date(st.exp).toLocaleDateString() +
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
      if (!r.ok && r.reason === 'expired') {
        statusEl.textContent = t('⏰ 这枚密钥已过期（到期日 ') + new Date(r.payload.exp).toLocaleDateString() + t('），请使用新的密钥');
        statusEl.className = 'mut-status is-warn';
      }
    });
    $('licClear').addEventListener('click', async () => {
      await LIC().clear();
      $('licKey').value = '';
      renderLic();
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
    async function refreshState() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      const r = await bg({ type: 'xam_bridge_status' });
      paired = !!(r && r.paired);
      const st = $('brgState');
      if (st) {
        st.textContent = paired
          ? t('已配对') + (r.paired_at ? '（' + new Date(r.paired_at).toLocaleString() + '）' : '')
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
      findXTab((id) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (id == null) {
          cb({ ok: false, error: t('没找到已加载助手的 X 标签页，请先打开 x.com 并刷新，登录本人账号后重试') });
          return;
        }
        xTabId = id;
        try {
          chrome.tabs.sendMessage(id, { type: 'xam_bridge_cmd', cmd: cmdName }, (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
            const err = chrome.runtime.lastError;
            if (err) { xTabId = null; cb({ ok: false, error: t('X 标签页已失效，请刷新后重试') }); return; }
            cb(r || { ok: false, error: t('X 页面没有回音，请刷新页面后重试') });
          });
        } catch (e) { xTabId = null; cb({ ok: false, error: String(e) }); }
      });
    }
    // 统一推送出口：401 时 background 已清令牌，这里同步刷新状态并给冻结文案
    async function push(kind, payload) {
      // v1.9.129：网站联动同步为 Pro（过开发者服务器）；配对本身免费，同步动作查 Pro。
      await (LIC() ? LIC().ready() : Promise.resolve());
      if (!licPro()) return { ok: false, error: lockMsg(t('网站联动同步')) };
      const r = await bg({ type: 'xam_bridge_push', kind: kind, payload: payload });
      if (r && r.ok) return { ok: true };
      const e = BC.pushErrorFor(r && r.status);
      if (e.dead) refreshState();
      return { ok: false, error: e.error };
    }
    async function requirePaired() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (paired) return true;
      const now = await refreshState();
      if (!now) setMsg(t('还没有配对：请先在上方粘贴网站生成的配对码并点「配对」'));
      return now;
    }

    async function doPair() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
      const code = (($('brgCode') && $('brgCode').value) || '').trim();
      if (!BC.isValidState(code)) {
        setMsg(t('配对码格式不对：请回网站「设置 · 插件配对」复制完整的配对码（32 个字符）'));
        return;
      }
      setMsg(t('正在配对…'));
      const r = await bg({ type: 'xam_bridge_pair', state: code });
      if (r && r.ok) {
        if ($('brgCode')) $('brgCode').value = '';
        await refreshState();
        setMsg(t('配对成功，正在顺手同步一次账号快照…'));
        doAnalytics(true);
      } else {
        setMsg(BC.pairErrorFor(r && r.status));
      }
    }
    async function doUnpair() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      await bg({ type: 'xam_bridge_unpair' });
      await refreshState();
      setMsg(t('已断开配对（本地令牌已清除；网站那边的数据可用网站的「断开配对」一并删除）'));
    }
    async function doFollowback() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
      (async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
        if (!(await requirePaired())) return;
        if (!fromPair) setMsg(t('正在从你的主页读取粉丝/关注数…'));
        tabCmd('analytics', async (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
          if (!r || !r.ok) {
            setMsg(r && r.error ? r.error : t('账号快照没取到'));
            return;
          }
          const p = await push('analytics', r.payload);
          setMsg(p.ok
            ? t('账号快照已同步：@') + r.payload.handle + t(' · 粉丝 ') + r.payload.followers + t(' · 关注 ') + r.payload.following
            : p.error);
        });
      })();
    }
    function doShadowban() {
      (async () => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
        if (!BC) { setMsg(t('联动模块未加载，请关闭设置页再重新打开后重试')); return; }
        if (!(await requirePaired())) return;
        setMsg(t('正在 X 页面里做限流自查（只查你本人）…'));
        tabCmd('shadowban', async (r) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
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
        });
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
    refreshState().then((p) => { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
      if (!p) setMsg(t('尚未配对：配对码在网站「设置 · 插件配对」里生成'));
    });
  })();

  // 账号情报小选项卡：五节（基本显示/悬停卡与淡化/布局与数量/标签开关/内容方向词典）点标签切换，默认第一个
  const intelTabs = Array.prototype.slice.call(document.querySelectorAll('.intel-tab'));
  const intelPanels = Array.prototype.slice.call(document.querySelectorAll('[data-intel-panel]'));
  const selectIntelTab = (key) => {
    intelTabs.forEach((b) => {
      const on = b.dataset.intelTab === key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    intelPanels.forEach((pn) => { pn.hidden = pn.dataset.intelPanel !== key; });
  };
  intelTabs.forEach((b) => b.addEventListener('click', () => selectIntelTab(b.dataset.intelTab)));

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
    const KEY='xam_earnings_v1'; const ids=['earnVf','earnVi','earnDaily','earnPremium','earnHistory','earnCurViews','earnTotalViews'];
    const num=id=>{const v=parseFloat($(id).value);return isFinite(v)?v:null;};
    const fmt=n=>n==null?'—':Math.round(n).toLocaleString();
    const bar=(label,cur,goal)=>'<div class="earn-row"><span>'+label+'</span><b>'+fmt(cur)+' / '+fmt(goal)+'</b></div><div class="earn-bar"><i style="width:'+Math.min(100,goal?cur/goal*100:0)+'%"></i></div>';
    function save(){const o={};ids.forEach(id=>o[id]=$(id).type==='checkbox'?$(id).checked:$(id).value);try{chrome.storage.local.set({[KEY]:o});}catch(e){}}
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
    try{chrome.storage.local.get(KEY,r=>{const o=r&&r[KEY];if(o)ids.forEach(id=>{if(o[id]!=null){if($(id).type==='checkbox')$(id).checked=!!o[id];else $(id).value=o[id];}});render();});}catch(e){render();}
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
    function renderDash(m){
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
      // v1.9.203：今日实时按参考 aggregateTodayLive 汇总逐小时回填；时区缺省用浏览器系统时区。
      let zone=''; try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch(e){zone='UTC';}
      const dashOpts={zone,backfillHourly:(m&&m.backfillHourly)||[],recentHourly:(m&&m.recentHourly)||{},todayTrace:(m&&m.todayTrace)||{}};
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
      const ee=DC.earningsEstimate(daily,pays,Date.now(),bands,fb,verifiedOk&&model.last7&&model.last7.perDay,m&&m.nextPayoutDate,m&&m.recent);
      const cv=model.cycleViews;
      const compact=n=>n==null?'—':(n>=10000?(n/10000).toFixed(1)+t('万'):Math.round(n).toLocaleString());
      let hero='<div class="dash-hero3">';
      // ① 下次预估
      if(ee.method==='rpm'){
        hero+='<div class="dash-h"><div class="dash-lab">'+t('下次预估')+'</div><div class="dash-big dash-accent">'+usd(ee.est.mid)+'</div>'+
          '<div class="dash-sub">'+t('整期预估 · 明细见下方')+'</div></div>';
      }else if(ee.method==='history'){
        hero+='<div class="dash-h"><div class="dash-lab">'+t('历史到账参考')+'</div><div class="dash-big dash-accent">'+usd(ee.est.mid)+'</div>'+
          '<div class="dash-sub">'+t('在分析页选 3 个月同步后可改为按曝光单价预估')+'</div></div>';
      }else{
        hero+='<div class="dash-h"><div class="dash-lab">'+t('下次预估')+'</div><div class="dash-big dash-accent">—</div>'+
          '<div class="dash-sub">'+t('同步收益页历史到账后可估算，绝不套固定系数')+'</div></div>';
      }
      // ② 本期蓝V曝光
      hero+='<div class="dash-h"><div class="dash-lab">'+t('本期蓝V曝光')+'</div><div class="dash-big">'+compact(ee.hasWindow?ee.impV:(cv?cv.impV:null))+'</div>'+
        '<div class="dash-sub">'+(ee.ratio!=null?t('蓝V占比 ')+Math.round(ee.ratio*100)+'% · ':'')+t('距下次发放约 ')+(cv?cv.remainingDays:'—')+t(' 天')+'</div></div>';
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
      const todayKey=new Date(Date.now()).toISOString().slice(0,10);
      const daysToPay=ee.hasWindow?Math.max(0,Math.ceil((Date.parse(ee.payDate+'T00:00:00Z')-Date.parse(todayKey+'T00:00:00Z'))/86400000)):(cv?cv.remainingDays:null);
      if(daysToPay!=null){
        const cp=DC.cycleSegments(daysToPay,14);
        h+='<div class="dash-cycle" title="'+t('按 14 天奖励周期显示已过天数；发放日优先采用 X 收益页官方日期。')+'">'+
          '<div class="dash-cycle-hd"><span>'+t('距下次发放内容奖励')+'</span><b>'+daysToPay+t(' 天')+' <i title="'+t('14 天一个奖励周期')+'">ⓘ</i></b></div>'+
          '<div class="dash-cycle-segs">'+cp.segments.map(s=>'<i class="is-'+s+'"></i>').join('')+'</div></div>';
      }
      // 本期曝光明细（对齐原扩展「本期曝光 - 计入 X 发放」）
      if(ee.hasWindow){
        const rb=DC.ratioBar(verifiedOk?ee.ratio:null,0.1);
        const pctText=verifiedOk&&ee.ratio!=null?rb.sharePct+'%':'—';
        const inside=rb.pctW>=22;
        h+='<div class="dash-since" title="'+t('总曝光与认证字段曝光分开显示；行业均值 10% 仅为第三方常见估计，X 未公布官方占比。')+'">'+
          '<div class="dash-since-hd"><b>'+t('本期曝光')+'</b><span>'+t('计入 ')+ee.payDate+t(' 发放')+'</span></div>'+
          '<div class="dash-since-nums"><div><span>'+t('总曝光')+'</span><b>'+compact(ee.imp)+'</b></div><div><span>'+t('蓝V曝光')+'</span><b class="dash-blue">'+(verifiedOk?compact(ee.impV):'—')+'</b></div></div>'+
          '<div class="dash-ratio-row"><span class="dash-ratio-date">'+ee.from+'</span><div class="dash-ratio-wrap">'+
            '<div class="dash-ratio"><i style="width:'+rb.pctW+'%">'+(inside?'<em>'+pctText+'</em>':'')+'</i>'+(inside?'':'<em class="dash-ratio-out" style="--w:'+rb.pctW+'%">'+pctText+'</em>')+'</div>'+
            '<span class="dash-ratio-avg'+(rb.passed?' is-passed':'')+'" style="left:'+rb.avgX+'%"><em>'+t('行业均值 ')+rb.avgPct+'%</em></span>'+
          '</div><span class="dash-ratio-date">'+(ee.lastKey||ee.toDisplay)+'</span></div>'+
          '<div class="dash-since-meta"><span>'+t('已统计 ')+ee.covered+' / '+ee.days+t(' 天')+'</span><span>'+t('日均蓝V曝光 ')+(ee.perDay!=null?fmt(ee.perDay):'—')+'</span><span>'+t('资格口径：认证浏览')+'</span></div>'+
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
          barData.map((b,i)=>'<div class="dash-bar-col'+(b.kind==='forecast'?' is-forecast':'')+'" data-bar="'+i+'" tabindex="0" title="'+b.date+' '+usd(b.amount)+'"><i style="height:'+Math.round(b.h*100)+'%"></i><span>'+b.date.slice(5)+'</span></div>').join('')+
          '</div><div class="dash-bardetail" data-bar-detail></div></div>';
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
          :t('已自动同步 · ')+new Date(m.updatedAt).toLocaleString()+(m.verifiedRatio!=null?t(' · 本期蓝V占比 ')+Math.round(m.verifiedRatio*100)+t('%'):'');
        if($('earnTimeline')&&m&&m.payouts&&m.payouts.length)$('earnTimeline').innerHTML='<b>'+t('打款时间线')+'</b>'+m.payouts.slice(0,8).map(x=>'<div class="earn-row"><span>'+x.date+'</span><b>$'+Number(x.amount).toFixed(2)+'</b></div>').join('');
        // v1.9.155：高级估算——区间校准 + 滚动扣减达标天数，纯函数、带算式浮层与降级说明
        if($('earnAdv'))renderAdv(m);
        // v1.9.156：收益总览仪表盘（真实同步数据优先，不再是纯手填进度条）
        if($('earnDash'))renderDash(m);
      });}catch(e){}
    }
    renderMeta();
  })();

  /* ===== 评论巡检 v1.9.155（合规版）：AI 起草 + 人工审查，绝不自动发送 ===== */
  (function initReplyReview(){
    const R=window.XAM&&window.XAM.ReplyReviewCore; if(!R||!$('rvInput'))return;
    const KEY='xam_reply_review_v1';
    const esc=(s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    let state={handledIds:[],blacklist:[],stats:{reply:0,ignore:0,skip:0,block:0}};
    let queue=[];
    const status=(msg)=>{if($('rvStatus'))$('rvStatus').textContent=msg||'';};
    function saveState(){try{chrome.storage.local.set({[KEY]:state});}catch(e){}}
    function renderState(){
      renderStats();
      if($('rvBlocklist'))$('rvBlocklist').textContent=state.blacklist.length
        ? t('已标记 ')+state.blacklist.length+t(' 位：')+state.blacklist.slice(0,20).map(h=>'@'+h).join('、')
        : t('（空）暂无不再回复的作者');
      const muted=Number(state.mutedUntil)>Date.now();
      if($('rvMuteToday'))$('rvMuteToday').textContent=muted?t('恢复自动巡检'):t('今日暂不巡检');
      if($('rvMuteStatus'))$('rvMuteStatus').textContent=muted
        ? t('今日暂不巡检已开启，次日自动恢复。')
        : t('自动巡检按当前频率设置执行。');
    }
    function renderStats(){
      if(!$('rvStats')||!queue.length)return;
      const s=state.stats;
      $('rvStats').innerHTML='<div class="rv-stat"><span>'+t('本轮已处理 ')+'<b>'+((s.reply||0)+(s.ignore||0)+(s.skip||0)+(s.block||0))+'</b></span>'+
        '<span>'+t('复制回复 ')+'<b>'+(s.reply||0)+'</b></span><span>'+t('忽略 ')+'<b>'+(s.ignore||0)+'</b></span>'+
        '<span>'+t('跳过 ')+'<b>'+(s.skip||0)+'</b></span><span>'+t('不再回复 ')+'<b>'+(s.block||0)+'</b></span></div>';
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
            '<span class="rv-badge'+badgeCls+'">'+riskLabel+'</span>'+(c.createdAt?'<span class="rv-time">'+new Date(c.createdAt).toLocaleString()+'</span>':'')+'</div>'+
          orig+'<div class="rv-text">'+esc(c.translatedText||c.text)+'</div>'+note+draft+btns+'</div>';
      }).join('');
      box.querySelectorAll('button[data-act]').forEach(b=>b.addEventListener('click',()=>{
        const i=+b.getAttribute('data-i'),act=b.getAttribute('data-act'),item=queue[i];
        if(!item||item.decision)return;
        if(act==='reply'){
          const txt=item.draft||'';
          const done=()=>{item.decision='reply';apply(item);};
          if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(done,()=>fallbackCopy(txt,done));}
          else fallbackCopy(txt,done);
          status(t('草稿已复制——请到 X 上自行粘贴发送；本功能不会替你发送。'));
        }else{item.decision=act;apply(item);}
      }));
      renderStats();
    }
    function fallbackCopy(txt,cb){try{const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();cb();}catch(e){status(t('复制失败，请手动选中草稿复制。'));}}
    function apply(item){
      state=R.applyDecision(state,item,item.decision);
      saveState();renderState();renderQueue();
    }
    function parseLines(text){
      const out=[];
      String(text||'').split(/\r?\n/).forEach(line=>{
        const s=line.trim(); if(!s)return;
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
      try{const oc=window.XAM&&window.XAM.OnboardingCore;if(oc){const s=await new Promise(r=>chrome.storage.local.get(oc.STYLE_KEY,x=>r(x&&x[oc.STYLE_KEY]||'')));persona=s;}}catch(e){}
      const parsed=parseLines(raw);
      const col=R.collectCandidates({comments:parsed,myHandle:me,windowHours:+$('rvWindow').value,maxBatch:+$('rvBatch').value,blacklist:state.blacklist,handledIds:state.handledIds});
      if(!col.candidates.length){status(t('没有符合筛选条件的评论（可能都在时间窗外、已处理或在不再回复名单里）。'));queue=[];renderQueue();return;}
      status(t('正在用你的 AI 接口起草 ') + col.candidates.length + t(' 条草稿…'));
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
      finally{$('rvDraft').disabled=false;}
    });
    if($('rvPaste'))$('rvPaste').addEventListener('click',async()=>{
      try{const txt=await navigator.clipboard.readText();if(txt)$('rvInput').value=txt;status(txt?t('已粘贴剪贴板内容。'):t('剪贴板为空。'));}
      catch(e){status(t('无法读取剪贴板，请手动粘贴（Ctrl+V）。'));}
    });
    if($('rvClear'))$('rvClear').addEventListener('click',()=>{$('rvInput').value='';queue=[];renderQueue();status('');});
    // v1.9.164：自动巡检在 X 通知页读取页面自己加载的提及响应（inject.js 已携带 parentId/parentHandle），
    // 零额外请求；这里保留手动粘贴作为补充。时间窗/批量与自动巡检共用同一套设置。
    if($('rvMuteToday'))$('rvMuteToday').addEventListener('click',()=>{
      const muted=Number(state.mutedUntil)>Date.now();
      state.mutedUntil=muted?0:(()=>{const d=new Date();d.setHours(24,0,0,0);return d.getTime();})();
      saveState();renderState();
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
      if(r&&r[KEY])state=Object.assign({},state,r[KEY]);
      const s=(r&&r['xam_settings_v1'])||{};
      if($('rvWindow'))$('rvWindow').value=String(s.replyReviewWindowHours||24);
      if($('rvBatch'))$('rvBatch').value=String(s.replyReviewBatchLimit||5);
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
      [t('欢迎使用 𝕏-Helper'),t('时间线情报卡、账号情报、关系梳理开箱即用，数据全部只存本机。')],
      [t('先开这三样'),t('时间线组里打开情报卡与账号情报；排行榜组看本页热点；发帖工具里试 AI 回复（自备 Key，免费不限量）。')],
      [t('看看你的收益进度'),t('「创作者收益」组免费看 500 认证粉丝 / 50 万认证浏览资格进度，按三步填数字即可。')]];
    try{
      const KEYS=[OC?OC.KEY:'xam_onboard_v1','xam_earnings_sync_v1','xam_posts_v1','xam_rel_v1'];
      chrome.storage.local.get(KEYS,r=>{
        const base=Object.assign({},(r&&r[KEYS[0]])||{});
        // 兼容老版：xam_onboard_v1 === 1（数字）视为已完成
        if(r&&r[KEYS[0]]===1)return;
        if(!OC){legacyOnboard();return;}
        const earn=r&&r.xam_earnings_sync_v1;
        const milestones={earn:earn||{},postCount:0,relationCount:0};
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
        const segments=[OC.STAGES.indexOf(stage.stage)].filter(i=>i>=0);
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
          if(k===3){extra='<div class="ob-styles">'+OC.STYLES.map(s=>'<label><input type="checkbox" value="'+s+'"> '+s+'</label>').join('')+'</div><textarea id="obNotes" rows="3" placeholder="例如：口语化、爱用网络梗、少用 emoji"></textarea>';}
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
