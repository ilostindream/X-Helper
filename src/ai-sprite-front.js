/* X助手 —— X 前台 AI 写作面板（v1.9.173）
 * 常驻 X 页面；只在用户点击生成时调用其自填 AI 接口，不自动发送。 */
(function () {
  'use strict';
  const G = window;
  G.XAM = G.XAM || {};
  const C = G.XAM.aiSpriteCore;
  if (!C) return;

  const STATE_KEY = 'xam_ai_sprite_state_v1';
  const SETTINGS_KEY = 'xam_settings_v1';
  const STYLE_IDS = ['default', 'concise', 'sharp', 'story', 'question', 'humor'];
  const STYLE_LABELS = {
    default: '我的风格', concise: '简洁直白', sharp: '犀利有观点',
    story: '讲个小故事', question: '引导互动', humor: '轻松幽默'
  };
  const TASK_ICONS = {
    write: 'W', polish: 'P', rewrite: 'R', translate: 'T',
    summarize: 'S', reply: 'C', topics: 'I'
  };
  const t = (s) => (typeof G.XAM.t === 'function' ? G.XAM.t(s) : s);
  let settings = {};
  let state = {};
  let root = null;
  let activeTask = 'write';
  let activeStyle = 'default';
  let drafts = [];
  let draftIndex = 0;
  let quoteIndex = 0;
  let quoteTimer = 0;
  let hideTimer = 0;
  let busy = false;
  let personaOpen = false;
  let muteOpen = false;
  let paramsChanged = false;

  function $(id) { return document.getElementById(id); }
  function saveState() { try { chrome.storage.local.set({ [STATE_KEY]: state }); } catch (e) {} }

  function loadState(cb) {
    try {
      chrome.storage.local.get(STATE_KEY, (r) => { state = (r && r[STATE_KEY]) || {}; cb(); });
    } catch (e) { cb(); }
  }

  function saveSettings(patch, cb) {
    try {
      if (G.XAM.settings && typeof G.XAM.settings.saveSettings === 'function') {
        G.XAM.settings.saveSettings(patch, cb);
        return;
      }
      chrome.storage.local.get(SETTINGS_KEY, (r) => {
        const next = Object.assign({}, (r && r[SETTINGS_KEY]) || {}, patch);
        chrome.storage.local.set({ [SETTINGS_KEY]: next }, cb);
      });
    } catch (e) { if (cb) cb(); }
  }

  function applySettings(s) {
    settings = s || {};
    updateVisibility();
    scheduleQuote();
    refreshPersonaBadge();
  }

  function updateVisibility() {
    if (!root) return;
    root.hidden = settings.aiSpriteFront === false;
    if (root.hidden) closePanel();
  }

  function styleButtons() {
    return STYLE_IDS.map((id) => '<button type="button" class="xf-style' + (id === activeStyle ? ' on' : '') +
      '" data-xf-style="' + id + '" aria-pressed="' + (id === activeStyle) + '">' + t(STYLE_LABELS[id]) + '</button>').join('');
  }

  function taskButtons() {
    const labels = {
      write: '写作', polish: '润色', rewrite: '改写', translate: '翻译',
      summarize: '总结', reply: '评论回复', topics: '选题'
    };
    return C.TASKS.map((id) => '<button type="button" class="xf-task' + (id === activeTask ? ' on' : '') +
      '" data-xf-task="' + id + '" aria-pressed="' + (id === activeTask) + '" title="' + t(labels[id]) + '">' +
      '<span class="xf-task-ic" aria-hidden="true">' + TASK_ICONS[id] + '</span><span>' + t(labels[id]) + '</span></button>').join('');
  }

  function muteMenuHtml() {
    if (!muteOpen) return '';
    const low = settings.aiSpritePeekFreq === 'low';
    return '<div class="xf-mute-menu" role="menu">' +
      '<button type="button" role="menuitem" data-xf-mute="today"><b>' + t('今日暂时不需要') + '</b><span>' + t('今天不再主动弹出，明天自动恢复') + '</span></button>' +
      '<button type="button" role="menuitem" data-xf-mute="2h"><b>' + t('2 小时内别打扰') + '</b><span>' + t('先专注刷推，2 小时后再提醒') + '</span></button>' +
      '<button type="button" role="menuitem" data-xf-mute="freq"><b>' + t(low ? '恢复正常频率' : '减少出现频率') + '</b><span>' + t(low ? '当前已调低 · 恢复后及时提醒热帖' : '降低主动提醒次数，只留重要建议') + '</span></button>' +
      '<div class="xf-mm-sep"></div>' +
      '<button type="button" role="menuitem" data-xf-mute="off"><b>' + t('关闭主动提醒') + '</b><span>' + t('之后仍可随时点右下角入口') + '</span></button>' +
      '</div>';
  }

  function markup() {
    return '<div class="xf-dock" id="xfDock" role="button" tabindex="0" aria-label="' + t('打开 AI 小精灵') + '">' +
      '<span class="xf-dock-sprite">' + C.SPRITE_SVG + '</span><span>' + t('AI 小精灵') + '</span></div>' +
      '<section class="xf-panel" id="xfPanel" role="dialog" aria-label="' + t('AI 写作小精灵') + '" hidden>' +
      '<div class="xf-mascot" id="xfMascot" title="' + t('点我展开') + '">' + C.SPRITE_SVG + '</div>' +
      '<div class="xf-quote" id="xfQuote" role="status" aria-live="polite" hidden></div>' +
      '<div class="xf-card">' +
      '<div class="xf-top"><div><span class="xf-kicker">' + t('AI 写作小精灵') + '</span>' +
      '<b id="xfHeadline">' + t('把当前草稿变成可发布的内容') + '</b></div>' +
      '<button type="button" class="xf-close" id="xfClose" aria-label="' + t('关闭 AI 小精灵') + '">×</button></div>' +
      '<div class="xf-source" id="xfSource" hidden><span class="xf-source-txt" id="xfSourceText"></span>' +
      '<button type="button" id="xfReadShort">' + t('刷新') + '</button></div>' +
      '<div class="xf-label-row"><span>' + t('写作风格') + '</span><span class="xf-hint">' + t('选一种语气') + '</span></div>' +
      '<div class="xf-styles" id="xfStyles">' + styleButtons() + '</div>' +
      '<div class="xf-label-row"><span>' + t('任务类型') + '</span><span class="xf-hint">' + t('结果只写回草稿') + '</span></div>' +
      '<div class="xf-tasks" id="xfTasks">' + taskButtons() + '</div>' +
      '<div class="xf-pending" id="xfPending" hidden><span id="xfPendingText"></span>' +
      '<button type="button" id="xfPendingRegen">' + t('重新生成') + '</button></div>' +
      '<button type="button" class="xf-persona-bar' + (personaOpen ? ' open' : '') + '" id="xfPersonaToggle" aria-expanded="' + personaOpen + '">' +
      '<span class="xf-persona-label">' + t('灵感设定') + '</span><span class="xf-persona-badge" id="xfPersonaBadge">' + t('默认') + '</span>' +
      '<span class="xf-persona-act">' + t(personaOpen ? '收起' : '配置') + '</span></button>' +
      '<div class="xf-persona-drawer" id="xfPersonaDrawer"' + (personaOpen ? '' : ' hidden') + '>' +
      '<textarea id="xfPersona" rows="3" maxlength="600" placeholder="' + t('写下你希望小精灵遵循的人设、口吻、篇幅或忌讳…') + '"></textarea>' +
      '<div class="xf-persona-foot"><button type="button" id="xfPersonaClear">' + t('清空') + '</button>' +
      '<button type="button" id="xfPersonaSave">' + t('仅保存') + '</button>' +
      '<button type="button" class="xf-primary" id="xfPersonaApply">' + t('保存并生成') + '</button></div></div>' +
      '<label class="xf-input-wrap"><span>' + t('主题或原文') + '</span>' +
      '<textarea id="xfInput" rows="3" maxlength="8000" placeholder="' + t('输入主题，或先从输入框读取草稿…') + '"></textarea></label>' +
      '<label class="xf-input-wrap" id="xfLangRow" hidden><span>' + t('目标语言') + '</span>' +
      '<select id="xfLang"><option value="zh">简体中文</option><option value="en">English</option><option value="ja">日本語</option></select></label>' +
      '<div class="xf-direction"><div class="xf-idea-head"><span>' + t('创作方向（选填）') + '</span>' +
      '<span class="xf-idea-opt">' + t('选填') + '</span><button type="button" id="xfDirectionClear">' + t('清空') + '</button></div>' +
      '<textarea id="xfDirection" rows="2" maxlength="500" placeholder="' + t('补充角度、经历或重点，留空也能生成') + '"></textarea></div>' +
      '<div class="xf-main" id="xfMain"><div class="xf-empty" id="xfEmpty">' + t('写好原文，点生成，小精灵会给出 3 个方向') + '</div>' +
      '<div class="xf-loading" id="xfLoading" hidden><span class="xf-spin" aria-hidden="true"></span>' + t('小精灵正在施法…') + '</div>' +
      '<div class="xf-carousel" id="xfDrafts" hidden></div>' +
      '<div class="xf-carousel-meta" id="xfDots" hidden></div>' +
      '<textarea id="xfOutput" hidden></textarea></div>' +
      '<p class="xf-status" id="xfStatus" role="status" aria-live="polite"></p>' +
      '<div class="xf-foot"><button type="button" id="xfRead">' + t('读取输入框') + '</button>' +
      '<button type="button" class="xf-primary" id="xfRun">' + t('生成 3 个方向') + '</button></div>' +
      '<div class="xf-foot-sub" id="xfAfter" hidden><button type="button" id="xfCopy">' + t('复制选中') + '</button>' +
      '<button type="button" id="xfFill">' + t('填入输入框') + '</button>' +
      '<button type="button" id="xfRegen">' + t('换个角度') + '</button></div>' +
      '<div class="xf-mute-wrap"><button type="button" class="xf-mute' + (muteOpen ? ' open' : '') + '" id="xfMuteToggle" aria-haspopup="menu" aria-expanded="' + muteOpen + '">' +
      t('主动提醒') + '<span aria-hidden="true">▾</span></button>' + muteMenuHtml() + '</div>' +
      '<p class="xf-note">' + t('只生成草稿，不会自动发送') + '</p>' +
      '</div></section>';
  }

  function ensureRoot() {
    if ($('xam-ai-sprite-root')) return $('xam-ai-sprite-root');
    const el = document.createElement('div');
    el.id = 'xam-ai-sprite-root';
    el.className = 'xf-root';
    el.innerHTML = markup();
    (document.body || document.documentElement).appendChild(el);
    root = el;
    $('xfPersona').value = state.persona || '';
    $('xfDirection').value = state.direction || '';
    bind();
    updateVisibility();
    return el;
  }

  function setStatus(msg, isError) {
    const el = $('xfStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'xf-status' + (isError ? ' is-error' : '');
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  function flyBetween(from, to, done) {
    if (!from || !to || reducedMotion() || typeof from.getBoundingClientRect !== 'function') { done(); return; }
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (!a.width || !b.width) { done(); return; }
    const el = document.createElement('span');
    el.className = 'xf-fly is-flying';
    el.innerHTML = C.SPRITE_SVG;
    el.style.left = Math.round(a.left + a.width / 2 - 28) + 'px';
    el.style.top = Math.round(a.top + a.height / 2 - 26) + 'px';
    document.body.appendChild(el);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const finish = () => { try { el.remove(); } catch (e) {} done(); };
    if (typeof el.animate === 'function') {
      const anim = el.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0 },
        { transform: 'translate(' + (dx * .5) + 'px,' + (dy * .5 - 38) + 'px) rotate(-8deg)', opacity: 1, offset: .55 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg)', opacity: 1, offset: 1 }
      ], { duration: 560, easing: 'cubic-bezier(.22,.8,.24,1)' });
      anim.onfinish = finish; anim.oncancel = finish;
    } else setTimeout(finish, 540);
  }

  function openPanel() {
    const panel = $('xfPanel');
    if (!panel || !panel.hidden) return;
    panel.hidden = false;
    root.classList.add('is-open');
    const from = $('xfDock').querySelector('.xf-dock-sprite');
    const to = $('xfMascot');
    from.classList.add('xf-hidden'); to.classList.add('xf-hidden');
    requestAnimationFrame(() => flyBetween(from, to, () => {
      to.classList.remove('xf-hidden');
      readComposer(true);
      const input = $('xfInput');
      if (input) setTimeout(() => input.focus(), 0);
    }));
  }

  function closePanel() {
    const panel = $('xfPanel');
    if (!panel || panel.hidden) return;
    const from = $('xfMascot');
    const to = $('xfDock').querySelector('.xf-dock-sprite');
    from.classList.add('xf-hidden');
    flyBetween(from, to, () => {
      panel.hidden = true;
      if (root) root.classList.remove('is-open');
      from.classList.remove('xf-hidden'); to.classList.remove('xf-hidden');
    });
  }

  function markParamsChanged(label) {
    paramsChanged = true;
    const bar = $('xfPending');
    const txt = $('xfPendingText');
    if (bar && txt) {
      txt.textContent = t('已选「') + label + t('」，点击重新生成');
      bar.hidden = false;
    }
  }

  function clearParamsChanged() {
    paramsChanged = false;
    const bar = $('xfPending');
    if (bar) bar.hidden = true;
  }

  function chooseTask(id) {
    activeTask = C.normalizeTask(id);
    const box = $('xfTasks');
    if (box) box.innerHTML = taskButtons();
    const row = $('xfLangRow');
    if (row) row.hidden = activeTask !== 'translate';
    const labels = { write: '写作', polish: '润色', rewrite: '改写', translate: '翻译', summarize: '总结', reply: '评论回复', topics: '选题' };
    if (drafts.length) markParamsChanged(t(labels[activeTask]));
  }

  function chooseStyle(id) {
    activeStyle = STYLE_IDS.indexOf(id) >= 0 ? id : 'default';
    const box = $('xfStyles');
    if (box) box.innerHTML = styleButtons();
    if (drafts.length) markParamsChanged(t(STYLE_LABELS[activeStyle]));
  }

  function findComposer() {
    return document.querySelector('[data-testid="tweetTextarea_0"][contenteditable="true"]') ||
      document.querySelector('[role="textbox"][contenteditable="true"][aria-label]');
  }

  function readComposer(silent) {
    const ed = findComposer();
    if (!ed) { if (!silent) setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return false; }
    const text = (ed.innerText || ed.textContent || '').trim();
    if (!text) { if (!silent) setStatus(t('当前输入框是空的'), true); return false; }
    $('xfInput').value = text.slice(0, C.MAX_INPUT);
    const src = $('xfSource'), srcText = $('xfSourceText');
    if (src && srcText) {
      srcText.textContent = text.replace(/\s+/g, ' ').slice(0, 160);
      src.hidden = false;
    }
    if (!silent) setStatus(t('已读取当前草稿'));
    return true;
  }

  function pasteIntoComposer(text) {
    const ed = findComposer();
    if (!ed) { setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return; }
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', text);
      ed.focus();
      ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      setStatus(t('已填入输入框，发送前请自行确认'));
    } catch (e) {
      setStatus(t('填入失败，请点复制后手动粘贴'), true);
    }
  }

  function callAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (res) => {
          const err = chrome.runtime && chrome.runtime.lastError;
          resolve(err ? { ok: false, error: t('扩展已更新，请刷新页面后重试') } : res);
        });
      } catch (e) { resolve({ ok: false, error: t('扩展已更新，请刷新页面后重试') }); }
    });
  }

  function renderDrafts() {
    const box = $('xfDrafts'), dots = $('xfDots'), out = $('xfOutput'), after = $('xfAfter');
    if (!box || !drafts.length) return;
    box.innerHTML = drafts.map((text, i) => '<div class="xf-draft' + (i === draftIndex ? ' on' : '') + '" data-xf-pick="' + i + '">' +
      '<div class="xf-dc-head"><span>' + t('方向') + ' ' + (i + 1) + '</span><span>' + (i === draftIndex ? t('已选方向') : t('点选')) + '</span></div>' +
      '<textarea class="xf-dc-text" data-xf-draft="' + i + '" rows="5">' + escapeHtml(text) + '</textarea></div>').join('');
    dots.innerHTML = drafts.map((_, i) => '<button type="button" class="xf-dot' + (i === draftIndex ? ' on' : '') +
      '" data-xf-pick="' + i + '" aria-label="' + t('切换到方向') + ' ' + (i + 1) + '"></button>').join('') +
      '<span>' + t('点卡片选择，文本可直接改') + '</span>';
    box.hidden = false; dots.hidden = false;
    if (after) after.hidden = false;
    if (out) out.value = collectSelected();
    const empty = $('xfEmpty');
    if (empty) empty.hidden = true;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function collectSelected() {
    const areas = document.querySelectorAll('[data-xf-draft]');
    for (const el of areas) {
      if (Number(el.dataset.xfDraft) === draftIndex) return el.value;
    }
    return drafts[draftIndex] || '';
  }

  function pickDraft(i) {
    const next = Number(i);
    if (!Number.isFinite(next) || next < 0 || next >= drafts.length) return;
    drafts[draftIndex] = collectSelected();
    draftIndex = next;
    renderDrafts();
  }

  async function run() {
    if (busy) return;
    const text = C.cleanInput(($('xfInput') || {}).value);
    if (!text) { setStatus(t('请先输入内容或读取输入框'), true); return; }
    busy = true;
    clearParamsChanged();
    if (root) root.classList.add('is-casting');
    const runBtn = $('xfRun');
    if (runBtn) runBtn.disabled = true;
    const empty = $('xfEmpty'), loading = $('xfLoading'), box = $('xfDrafts'), dots = $('xfDots');
    if (empty) empty.hidden = true;
    if (loading) loading.hidden = false;
    if (box) box.hidden = true;
    if (dots) dots.hidden = true;
    setStatus(t('小精灵正在处理…'));
    const style = t(STYLE_LABELS[activeStyle]);
    const direction = (($('xfDirection') || {}).value || '').trim();
    const p = C.buildVariantsPrompt(activeTask, text, ($('xfLang') || {}).value, t, style, direction, 3);
    const res = await callAI({ system: p.system, user: p.user, useStyle: true, maxTokens: 1100 });
    busy = false;
    if (root) root.classList.remove('is-casting');
    if (runBtn) runBtn.disabled = false;
    if (loading) loading.hidden = true;
    if (!res || !res.ok) {
      if (empty) empty.hidden = false;
      setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true);
      return;
    }
    drafts = C.splitDrafts(res.text, 3);
    if (!drafts.length) {
      if (empty) empty.hidden = false;
      setStatus(t('生成结果为空，请再试一次'), true);
      return;
    }
    draftIndex = 0;
    renderDrafts();
    setStatus(t('完成，内容可编辑；发送前请自行确认'));
  }

  async function copyResult() {
    const text = collectSelected().trim();
    if (!text) { setStatus(t('还没有可复制的内容'), true); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      setStatus(t('已复制，可粘贴到 X 的编辑框；不会自动发送'));
    } catch (e) { setStatus(t('复制失败，请手动选中内容'), true); }
  }

  function togglePersona() {
    personaOpen = !personaOpen;
    const bar = $('xfPersonaToggle'), drawer = $('xfPersonaDrawer');
    if (bar) {
      bar.classList.toggle('open', personaOpen);
      bar.setAttribute('aria-expanded', String(personaOpen));
    }
    if (drawer) drawer.hidden = !personaOpen;
    const act = bar && bar.querySelector('.xf-persona-act');
    if (act) act.textContent = t(personaOpen ? '收起' : '配置');
    if (personaOpen) $('xfPersona').focus();
  }

  function refreshPersonaBadge() {
    const badge = $('xfPersonaBadge');
    if (!badge) return;
    const on = !!(state.persona || settings.aiNotes);
    badge.textContent = t(on ? '已生效' : '默认');
    badge.classList.toggle('on', on);
  }

  function savePersona(runAfter) {
    const val = (($('xfPersona') || {}).value || '').trim();
    state.persona = val;
    saveState();
    refreshPersonaBadge();
    setStatus(val ? t('灵感设定已保存') : t('已清空灵感设定'));
    if (runAfter) run();
  }

  function setMute(kind) {
    muteOpen = false;
    const wrap = document.querySelector('.xf-mute-wrap');
    if (wrap) {
      const menu = wrap.querySelector('.xf-mute-menu');
      const btn = $('xfMuteToggle');
      if (menu) menu.remove();
      if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    }
    if (kind === 'today' || kind === '2h') {
      const now = Date.now();
      state.mutedUntil = kind === 'today' ? new Date(new Date(now).setHours(24, 0, 0, 0)).getTime() : now + 2 * 3600000;
      delete state.lastQuoteAt;
      saveState();
      scheduleQuote();
      setStatus(kind === 'today' ? t('今天不再主动提醒') : t('2 小时内不再主动提醒'));
    } else if (kind === 'freq') {
      const low = settings.aiSpritePeekFreq !== 'low';
      settings.aiSpritePeekFreq = low ? 'low' : 'normal';
      saveSettings({ aiSpritePeekFreq: settings.aiSpritePeekFreq });
      setStatus(low ? t('已减少主动提醒') : t('已恢复正常频率'));
    } else if (kind === 'off') {
      settings.aiSpriteQuotes = false;
      saveSettings({ aiSpriteQuotes: false });
      setStatus(t('已关闭主动提醒'));
    }
  }

  function showQuote() {
    const el = $('xfQuote');
    if (!el || !root || root.hidden) return;
    const ctx = /\/compose|status\/\d+\/photo|messages/.test(location.pathname) ? 'reply' : (/analytics|jf/.test(location.pathname) ? 'topics' : activeTask);
    el.textContent = t(C.quoteFor(ctx, quoteIndex++));
    el.hidden = false;
    root.classList.add('has-quote');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { el.hidden = true; root.classList.remove('has-quote'); }, 6500);
    state = C.markQuote(state, settings, Date.now());
    saveState();
  }

  function scheduleQuote() {
    clearTimeout(quoteTimer);
    if (!root || root.hidden || settings.aiSpriteQuotes === false) return;
    const prof = C.QUOTE_PROFILES[settings.aiSpritePeekFreq === 'low' ? 'low' : 'normal'];
    const remaining = state.lastQuoteAt ? Math.max(8000, prof.intervalMs - (Date.now() - state.lastQuoteAt)) : 12000;
    if (!C.canQuote(state, settings, Date.now() + remaining)) return;
    quoteTimer = setTimeout(() => { showQuote(); scheduleQuote(); }, remaining);
  }

  function bind() {
    const dock = $('xfDock');
    dock.addEventListener('click', () => ($('xfPanel').hidden ? openPanel() : closePanel()));
    dock.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dock.click(); } });
    $('xfClose').addEventListener('click', closePanel);
    $('xfMascot').addEventListener('click', openPanel);
    $('xfTasks').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-task]'); if (b) chooseTask(b.dataset.xfTask); });
    $('xfStyles').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-style]'); if (b) chooseStyle(b.dataset.xfStyle); });
    $('xfRun').addEventListener('click', run);
    $('xfRegen').addEventListener('click', run);
    $('xfPendingRegen').addEventListener('click', run);
    $('xfRead').addEventListener('click', () => readComposer(false));
    $('xfReadShort').addEventListener('click', () => readComposer(false));
    $('xfCopy').addEventListener('click', copyResult);
    $('xfFill').addEventListener('click', () => {
      const text = collectSelected().trim();
      if (text) pasteIntoComposer(text); else setStatus(t('还没有可填入的内容'), true);
    });
    $('xfDrafts').addEventListener('click', (e) => { const card = e.target.closest('[data-xf-pick]'); if (card && !e.target.closest('textarea')) pickDraft(card.dataset.xfPick); });
    $('xfDrafts').addEventListener('input', (e) => { if (e.target.matches('[data-xf-draft]')) { drafts[Number(e.target.dataset.xfDraft)] = e.target.value; const out = $('xfOutput'); if (out) out.value = collectSelected(); } });
    $('xfDots').addEventListener('click', (e) => { const dot = e.target.closest('[data-xf-pick]'); if (dot) pickDraft(dot.dataset.xfPick); });
    $('xfDirection').addEventListener('input', (e) => { state.direction = e.target.value; saveState(); if (drafts.length) markParamsChanged(t('创作方向（选填）')); });
    $('xfDirectionClear').addEventListener('click', () => { $('xfDirection').value = ''; state.direction = ''; saveState(); if (drafts.length) markParamsChanged(t('创作方向（选填）')); });
    $('xfPersonaToggle').addEventListener('click', togglePersona);
    $('xfPersonaClear').addEventListener('click', () => { $('xfPersona').value = ''; });
    $('xfPersonaSave').addEventListener('click', () => savePersona(false));
    $('xfPersonaApply').addEventListener('click', () => savePersona(true));
    $('xfMuteToggle').addEventListener('click', () => {
      muteOpen = !muteOpen;
      const btn = $('xfMuteToggle'), wrap = btn && btn.parentNode;
      if (btn) { btn.classList.toggle('open', muteOpen); btn.setAttribute('aria-expanded', String(muteOpen)); }
      const old = wrap && wrap.querySelector('.xf-mute-menu');
      if (old) old.remove();
      if (muteOpen && wrap) wrap.insertAdjacentHTML('beforeend', muteMenuHtml());
    });
    document.addEventListener('click', (e) => {
      if (muteOpen && !e.target.closest('.xf-mute-wrap')) setMute('close');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('xfPanel') && !$('xfPanel').hidden) closePanel();
    });
  }

  /** 供完整工作台调用：从小精灵按钮打开写作面板；可预填一段文字。 */
  function openFromWorkbench(text) {
    ensureRoot();
    if ($('xfPanel') && !$('xfPanel').hidden) return;
    openPanel();
    if (text && $('xfInput')) {
      $('xfInput').value = String(text).slice(0, 8000);
      state.direction = state.direction || '';
    }
  }

  function hideDockForWorkbench() {
    ensureRoot();
    const dock = $('xfDock');
    if (dock) dock.style.display = 'none';
  }

  function boot() { if (settings.aiSpriteFront !== false) ensureRoot(); loadState(() => { applySettings(settings); }); }

  try {
    G.XAM = G.XAM || {};
    G.XAM.workbench = G.XAM.workbench || {};
    G.XAM.workbench.openWriting = openFromWorkbench;
    G.XAM.workbench.hideWritingDock = hideDockForWorkbench;
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings((s) => { settings = s || {}; boot(); });
      G.XAM.settings.onSettings(applySettings);
    } else {
      chrome.storage.local.get(SETTINGS_KEY, (r) => { settings = (r && r[SETTINGS_KEY]) || {}; boot(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { /* 前台面板失败不影响其他功能 */ }
})();
