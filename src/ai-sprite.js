/* X助手 —— AI 小精灵交互（v1.9.169）
 * 仅在设置页运行；统一调用用户自填的 AI 接口，不写入 X，不自动发送。 */
(function () {
  'use strict';
  const G = (typeof window !== 'undefined' && window) || globalThis;
  G.XAM = G.XAM || {};
  const C = G.XAM.aiSpriteCore;
  if (!C) return;
  const t = (s) => (typeof G.XAM.t === 'function' ? G.XAM.t(s) : s);
  const $ = (id) => document.getElementById(id);
  // 第十六轮 C：统一复制通道（text-core copyText：拒绝降级 execCommand、空文本不覆盖剪贴板）
  const copyTextShared = (txt) => { const T = G.XAM && G.XAM.Text; if (T && T.copyText) return T.copyText(txt); try { return navigator.clipboard.writeText(String(txt || '')).then(() => true, () => false); } catch (e) { return Promise.resolve(false); } };
  let activeTask = 'write';
  let busy = false;
  let lastFocus = null;
  let flying = false;

  function renderTasks() {
    const box = $('asTasks');
    if (!box) return;
    box.innerHTML = '';
    C.TASKS.forEach((id) => {
      const labels = {
        write: t('写作'), polish: t('润色'), rewrite: t('改写'), translate: t('翻译'),
        summarize: t('总结'), reply: t('评论回复'), topics: t('选题')
      };
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'as-task' + (id === activeTask ? ' on' : '');
      b.dataset.task = id;
      b.setAttribute('aria-pressed', id === activeTask ? 'true' : 'false');
      b.textContent = labels[id];
      b.addEventListener('click', (e) => { if (e.isTrusted === false) return; selectTask(id); }); // 合成 click 不切任务（商店版 main.js:7690 动作只认真实点击）
      box.appendChild(b);
    });
    $('asLangRow').hidden = activeTask !== 'translate';
  }

  function selectTask(id) {
    activeTask = C.normalizeTask(id);
    renderTasks();
    setStatus('');
  }

  function setStatus(message, isError) {
    const el = $('asStatus');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'as-status' + (isError ? ' is-error' : '');
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  function placeFlight(from, to, done) {
    if (!from || !to || reducedMotion() || typeof from.getBoundingClientRect !== 'function') { done(); return; }
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (!a.width || !b.width) { done(); return; }
    const flyingEl = document.createElement('span');
    flyingEl.className = 'as-fly is-flying';
    flyingEl.innerHTML = C.SPRITE_SVG;
    flyingEl.style.left = Math.round(a.left + a.width / 2 - 28) + 'px';
    flyingEl.style.top = Math.round(a.top + a.height / 2 - 28) + 'px';
    document.body.appendChild(flyingEl);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const arc = Math.min(90, Math.max(24, Math.abs(dx) / 4));
    const frames = [
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
      { transform: 'translate(' + (dx * .48) + 'px,' + (dy * .48 - arc) + 'px) rotate(-7deg) scale(1.1)', opacity: 1, offset: .55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(1)', opacity: 1, offset: 1 }
    ];
    flying = true;
    const finish = () => { try { flyingEl.remove(); } catch (e) {} flying = false; done(); };
    if (typeof flyingEl.animate === 'function') {
      const anim = flyingEl.animate(frames, { duration: 620, easing: 'cubic-bezier(.22,.8,.24,1)' });
      anim.onfinish = finish;
      anim.oncancel = finish;
    } else {
      flyingEl.style.transition = 'transform .5s ease, opacity .5s ease';
      requestAnimationFrame(() => { flyingEl.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
      setTimeout(finish, 520);
    }
  }

  function openPanel() {
    const panel = $('asPanel');
    const source = $('asLaunch');
    const target = $('asPanelSprite');
    if (!panel || !panel.hidden || flying) return;
    lastFocus = document.activeElement;
    source.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    panel.hidden = false;
    document.body.classList.add('as-modal-open');
    target.classList.add('is-hidden');
    source.classList.add('is-hidden');
    // 等面板完成布局后再取目标位置，避免飞到 (0,0)。
    requestAnimationFrame(() => placeFlight(source, target, () => {
      target.classList.remove('is-hidden');
      const input = $('asInput');
      if (input) setTimeout(() => input.focus(), 0);
    }));
  }

  function closePanel() {
    const panel = $('asPanel');
    const source = $('asLaunch');
    const target = $('asPanelSprite');
    if (!panel || panel.hidden || flying) return;
    const finish = () => {
      panel.hidden = true;
      document.body.classList.remove('as-modal-open');
      target.classList.remove('is-hidden');
      source.classList.remove('is-hidden');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    };
    source.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    source.classList.add('is-hidden');
    target.classList.add('is-hidden');
    placeFlight(target, source, finish);
  }

  function callAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (res) => {
          const err = chrome.runtime && chrome.runtime.lastError;
          resolve(err ? { ok: false, error: t('扩展已更新，请刷新页面后重试') } : res);
        });
      } catch (e) {
        resolve({ ok: false, error: t('扩展已更新，请刷新页面后重试') });
      }
    });
  }

  async function generate() {
    if (busy) return;
    const input = $('asInput'), output = $('asOutput');
    const text = C.cleanInput(input && input.value);
    if (!text) { setStatus(t('请先输入内容'), true); if (input) input.focus(); return; }
    busy = true;
    const run = $('asRun');
    const runWasFocused = run && document.activeElement === run;
    if (run) run.disabled = true;
    setStatus(t('小精灵正在处理…'));
    let res;
    try {
      const p = C.buildPrompt(activeTask, text, ($('asLang') || {}).value, t);
      res = await callAI({ system: p.system, user: p.user, useStyle: true, maxTokens: 900 });
    } catch (e) {
      res = { ok: false, error: t('生成失败，请检查 AI 接口配置') };
    } finally {
      // 第十九轮 C：抛错也恢复 busy/按钮/焦点，不卡死
      busy = false;
      if (run) {
        run.disabled = false;
        if (runWasFocused && (!document.activeElement || document.activeElement === document.body)) run.focus({ preventScroll: true });
      }
    }
    if (!res || !res.ok) {
      setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true);
      return;
    }
    if (output) output.value = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(res.text):String(res.text||'').trim());
    setStatus(t('完成，内容可编辑；发送前请自行确认'));
  }

  async function copyOutput() {
    const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(($('asOutput')||{}).value):(($('asOutput')||{}).value||'').trim());
    if (!text) { setStatus(t('还没有可复制的内容'), true); return; }
    // 第十六轮 C：writeText 被拒也降级（此前只在 API 缺失时降级）
    if (await copyTextShared(text)) setStatus(t('已复制，可粘贴到 X 的编辑框；不会自动发送'));
    else setStatus(t('复制失败，请手动选中内容'), true);
  }

  function clearAll() {
    const input = $('asInput'), output = $('asOutput');
    if (input) input.value = '';
    if (output) output.value = '';
    setStatus('');
  }

  function init() {
    if (!$('asLaunch') || !$('asPanel') || !$('asTasks')) return;
    $('asLaunch').innerHTML = C.SPRITE_SVG;
    $('asPanelSprite').innerHTML = C.SPRITE_SVG;
    // 商店版 main.js:7690 动作只认真实点击：合成 click 不开/关面板、不生成
    //（烧 AI Key）/不写剪贴板/不清内容；原生 button 键盘激活为 trusted。
    const trusted = (fn) => (e) => { if (e.isTrusted !== false) fn(); };
    $('asLaunch').addEventListener('click', trusted(openPanel));
    $('asClose').addEventListener('click', trusted(closePanel));
    $('asReturn').addEventListener('click', trusted(closePanel));
    $('asRun').addEventListener('click', trusted(generate));
    $('asCopy').addEventListener('click', trusted(copyOutput));
    $('asClear').addEventListener('click', trusted(clearAll));
    document.addEventListener('keydown', (e) => {
      // 商店版 main.js:9402 合成/已处理 Esc 不关层
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229 && e.isTrusted !== false && !e.defaultPrevented && !$('asPanel').hidden) closePanel();
    });
    renderTasks();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
