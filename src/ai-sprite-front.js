/* X助手 —— X 前台 AI 小精灵面板（v1.9.171）
 * 原创角色常驻前台；只在用户点击生成时调用其自填 AI 接口，不自动发送。 */
(function () {
  'use strict';
  const G = window;
  G.XAM = G.XAM || {};
  const C = G.XAM.aiSpriteCore;
  if (!C) return;
  const STATE_KEY = 'xam_ai_sprite_state_v1';
  const t = (s) => (typeof G.XAM.t === 'function' ? G.XAM.t(s) : s);
  let settings = {};
  let state = {};
  let root = null;
  let activeTask = 'write';
  let quoteIndex = 0;
  let quoteTimer = 0;
  let hideTimer = 0;
  let busy = false;

  function $(id) { return document.getElementById(id); }
  function saveState() { try { chrome.storage.local.set({ [STATE_KEY]: state }); } catch (e) {} }

  function loadState(cb) {
    try {
      chrome.storage.local.get(STATE_KEY, (r) => { state = (r && r[STATE_KEY]) || {}; cb(); });
    } catch (e) { cb(); }
  }

  function applySettings(s) {
    settings = s || {};
    updateVisibility();
    scheduleQuote();
  }

  function updateVisibility() {
    if (!root) return;
    root.hidden = settings.aiSpriteFront === false;
    if (root.hidden) closePanel();
  }

  function taskButtons() {
    const labels = {
      write: t('写作'), polish: t('润色'), rewrite: t('改写'), translate: t('翻译'),
      summarize: t('总结'), reply: t('评论回复'), topics: t('选题')
    };
    return C.TASKS.map((id) => '<button type="button" class="xf-task' + (id === activeTask ? ' on' : '') + '" data-xf-task="' + id + '" aria-pressed="' + (id === activeTask) + '">' + labels[id] + '</button>').join('');
  }

  function markup() {
    return '<div class="xf-dock" id="xfDock" role="button" tabindex="0" aria-label="' + t('打开 AI 小精灵') + '">' +
      '<span class="xf-dock-sprite">' + C.SPRITE_SVG + '</span><span>' + t('AI 小精灵') + '</span></div>' +
      '<section class="xf-panel" id="xfPanel" role="dialog" aria-label="' + t('AI 小精灵工作台') + '" hidden>' +
      '<div class="xf-head"><b>' + t('AI 小精灵工作台') + '</b><button type="button" id="xfClose" aria-label="' + t('关闭 AI 小精灵') + '">×</button></div>' +
      '<div class="xf-mascot" id="xfMascot" title="' + t('点我展开') + '">' + C.SPRITE_SVG + '</div>' +
      '<div class="xf-quote" id="xfQuote" role="status" aria-live="polite" hidden></div>' +
      '<div class="xf-body"><div class="xf-tasks" id="xfTasks">' + taskButtons() + '</div>' +
      '<label class="xf-field"><span>' + t('主题或原文') + '</span><textarea id="xfInput" rows="4" maxlength="8000" placeholder="' + t('输入主题，或先从输入框读取草稿…') + '"></textarea></label>' +
      '<label class="xf-field" id="xfLangRow" hidden><span>' + t('目标语言') + '</span><select id="xfLang"><option value="zh">简体中文</option><option value="en">English</option><option value="ja">日本語</option></select></label>' +
      '<div class="xf-actions"><button type="button" class="xf-primary" id="xfRun">' + t('交给小精灵') + '</button>' +
      '<button type="button" id="xfRead">' + t('读取输入框') + '</button><button type="button" id="xfCopy">' + t('复制结果') + '</button>' +
      '<button type="button" id="xfFill">' + t('填入输入框') + '</button></div>' +
      '<label class="xf-field"><span>' + t('结果（可编辑）') + '</span><textarea id="xfOutput" rows="5" placeholder="' + t('结果会显示在这里') + '"></textarea></label>' +
      '<p class="xf-status" id="xfStatus" role="status" aria-live="polite"></p>' +
      '<p class="xf-note">' + t('只生成草稿，不会自动发送') + '</p></div></section>';
  }

  function ensureRoot() {
    if ($('xam-ai-sprite-root')) return $('xam-ai-sprite-root');
    const el = document.createElement('div');
    el.id = 'xam-ai-sprite-root';
    el.className = 'xf-root';
    el.innerHTML = markup();
    (document.body || document.documentElement).appendChild(el);
    root = el;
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

  function chooseTask(id) {
    activeTask = C.normalizeTask(id);
    const box = $('xfTasks');
    if (box) box.innerHTML = taskButtons();
    const row = $('xfLangRow');
    if (row) row.hidden = activeTask !== 'translate';
    setStatus('');
  }

  function findComposer() {
    return document.querySelector('[data-testid="tweetTextarea_0"][contenteditable="true"]') ||
      document.querySelector('[role="textbox"][contenteditable="true"][aria-label]');
  }

  function readComposer() {
    const ed = findComposer();
    if (!ed) { setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return; }
    const text = (ed.innerText || ed.textContent || '').trim();
    if (!text) { setStatus(t('当前输入框是空的'), true); return; }
    $('xfInput').value = text.slice(0, C.MAX_INPUT);
    setStatus(t('已读取当前草稿'));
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

  async function run() {
    if (busy) return;
    const text = C.cleanInput(($('xfInput') || {}).value);
    if (!text) { setStatus(t('请先输入内容或读取输入框'), true); return; }
    busy = true;
    if (root) root.classList.add('is-casting');
    const runBtn = $('xfRun');
    if (runBtn) runBtn.disabled = true;
    setStatus(t('小精灵正在处理…'));
    const p = C.buildPrompt(activeTask, text, ($('xfLang') || {}).value, t);
    const res = await callAI({ system: p.system, user: p.user, useStyle: true, maxTokens: 900 });
    busy = false;
    if (root) root.classList.remove('is-casting');
    if (runBtn) runBtn.disabled = false;
    if (!res || !res.ok) { setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true); return; }
    $('xfOutput').value = String(res.text || '').trim();
    setStatus(t('完成，内容可编辑；发送前请自行确认'));
  }

  async function copyResult() {
    const text = (($('xfOutput') || {}).value || '').trim();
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
    $('xfRun').addEventListener('click', run);
    $('xfRead').addEventListener('click', readComposer);
    $('xfCopy').addEventListener('click', copyResult);
    $('xfFill').addEventListener('click', () => {
      const text = (($('xfOutput') || {}).value || '').trim();
      if (text) pasteIntoComposer(text); else setStatus(t('还没有可填入的内容'), true);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $('xfPanel') && !$('xfPanel').hidden) closePanel();
    });
  }

  function boot() { if (settings.aiSpriteFront !== false) ensureRoot(); loadState(() => { applySettings(settings); }); }

  try {
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings((s) => { settings = s || {}; boot(); });
      G.XAM.settings.onSettings(applySettings);
    } else {
      chrome.storage.local.get('xam_settings_v1', (r) => { settings = (r && r.xam_settings_v1) || {}; boot(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { /* 前台精灵失败不影响其他功能 */ }
})();
