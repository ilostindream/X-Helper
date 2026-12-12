/* 评论巡检 · X 页面自动发现 + AI 草拟 + 页面内审查（干净室自写）
 * 数据只来自 X 页面自己加载的 __XAM_TWEETS__ 响应副本，不额外请求、不读取凭据。
 * 默认在通知页自动巡检明确 @我 / 回复我的评论；AI 只走用户自填接口。
 * 绝不自动发送：草稿只供用户逐条复制，决定权始终在用户手上。 */
(function () {
  'use strict';
  if (window.__xamReplyReview) return;
  window.__xamReplyReview = true;
  const R = window.XAM && window.XAM.ReplyReviewCore;
  if (!R) return;
  const KEY = 'xam_reply_review_v1';
  const SETTINGS_KEY = 'xam_settings_v1';
  const SRC = '__XAM_TWEETS__';
  const t = (s) => { try { return window.XAM && window.XAM.t ? window.XAM.t(s) : s; } catch (e) { return s; } };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const low = (s) => String(s || '').trim().replace(/^@+/, '').toLowerCase();
  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const nextMidnight = (ms) => { const d = new Date(ms); d.setHours(24, 0, 0, 0); return d.getTime(); };

  let selfHandle = '';
  let settings = {};
  let state = { handledIds: [], blacklist: [], stats: { reply: 0, ignore: 0, skip: 0, block: 0 }, repliedIds: [], mutedUntil: 0, lastPeekAt: 0, peekDay: '', peekCount: 0 };
  let candidates = new Map();
  let myPosts = new Set();
  let replied = new Set();
  let scanTimer = null;
  let scanning = false;
  let currentItems = [];
  let root = null;
  let nowBtn = null;
  const toastTimers = new Map();

  function loadState() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get([KEY, SETTINGS_KEY, 'xam_data_v1'], (r) => {
          const saved = (r && r[KEY]) || {};
          state = Object.assign({}, state, saved);
          state.handledIds = Array.isArray(saved.handledIds) ? saved.handledIds : [];
          state.blacklist = Array.isArray(saved.blacklist) ? saved.blacklist : [];
          state.repliedIds = Array.isArray(saved.repliedIds) ? saved.repliedIds : [];
          state.stats = Object.assign({ reply: 0, ignore: 0, skip: 0, block: 0 }, saved.stats || {});
          replied = new Set(state.repliedIds.map(String));
          settings = (r && r[SETTINGS_KEY]) || {};
          const data = r && r.xam_data_v1;
          if (!selfHandle && data && data.self) selfHandle = low(data.self);
          resolve();
        });
      } catch (e) { resolve(); }
    });
  }

  function saveState() {
    state.repliedIds = Array.from(replied).slice(-400);
    try { chrome.storage.local.set({ [KEY]: state }); } catch (e) {}
  }

  function onNotificationsRoute() {
    return /^\/notifications(?:[/?#]|$)/i.test(location.pathname) || /^\/i\/notifications(?:[/?#]|$)/i.test(location.pathname);
  }

  function mentionsMe(text, parentHandle, parentId) {
    if (!selfHandle) return false;
    if (parentHandle && low(parentHandle) === selfHandle) return true;
    if (parentId && myPosts.has(String(parentId))) return true;
    const re = new RegExp('(?:^|[^A-Za-z0-9_])@' + selfHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^A-Za-z0-9_])', 'i');
    return re.test(String(text || ''));
  }

  function ingest(items) {
    if (!Array.isArray(items)) return;
    for (const it of items) {
      const id = String(it && it.id || '');
      const author = low(it && it.handle);
      if (!id || !author) continue;
      if (selfHandle && author === selfHandle) {
        if (it.kind !== 'rt') myPosts.add(id);
        if (it.parentId) replied.add(String(it.parentId));
        continue;
      }
      if (it.kind === 'rt') continue;
      if (!mentionsMe(it.txt, it.parentHandle, it.parentId)) continue;
      const prev = candidates.get(id);
      if (!prev || String(it.txt || '').length > String(prev.text || '').length) {
        candidates.set(id, {
          id, authorHandle: author, authorName: it.name || author,
          text: it.txt || '', parentId: it.parentId || '', parentHandle: it.parentHandle || '',
          targetsMe: true, createdAt: it.ts || 0,
        });
      }
    }
    if (candidates.size > 300) {
      const keep = Array.from(candidates.keys()).slice(-200);
      candidates = new Map(keep.map((k) => [k, candidates.get(k)]));
    }
    if (onNotificationsRoute() && candidates.size) scheduleScan();
  }

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 1600);
  }

  function canPeek(now) {
    return R.canPeek(state, settings, now, dayKey(now));
  }

  function markPeek(now, force) {
    // 手动巡检不计入自动配额：不写 lastPeekAt / peekCount，避免抢走下一次自动巡检。
    if (force) return;
    const today = dayKey(now);
    state.peekCount = state.peekDay === today ? (state.peekCount || 0) + 1 : 1;
    state.peekDay = today;
    state.lastPeekAt = now;
    saveState();
  }

  async function scan(force) {
    if (scanning || !onNotificationsRoute() || !selfHandle) return;
    await loadState();
    // 手动「现在巡检」绕过自动频率限制（间隔/每日上限/今日免打扰），但仍需候选。
    if (!force && !canPeek(Date.now())) return;
    if (!candidates.size) {
      if (force) showToast(t('暂无可巡检的评论，请先打开通知页稍候'));
      return;
    }
    const col = R.collectCandidates({
      comments: Array.from(candidates.values()), myHandle: selfHandle, nowMs: Date.now(),
      windowHours: settings.replyReviewWindowHours || 24,
      maxBatch: settings.replyReviewBatchLimit || 5,
      blacklist: state.blacklist,
      handledIds: state.handledIds.concat(Array.from(replied)),
    });
    if (!col.candidates.length) return;
    scanning = true;
    showPeekLoading(col.candidates.length);
    try {
      let persona = '';
      try {
        const OC = window.XAM && window.XAM.OnboardingCore;
        if (OC && OC.STYLE_KEY) {
          persona = await new Promise((resolve) => chrome.storage.local.get(OC.STYLE_KEY, (r) => resolve((r && r[OC.STYLE_KEY]) || '')));
        }
      } catch (e) {}
      const prompt = R.buildDraftPrompt({ candidates: col.candidates, myHandle: selfHandle, persona });
      const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, maxTokens: 900 });
      if (!res || !res.ok) {
        currentItems = col.candidates.map((c) => Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' }));
        showPeek({ error: (res && res.error) || t('AI 起草失败') });
        markPeek(Date.now(), force);
        return;
      }
      const byId = new Map(col.candidates.map((c) => [c.id, c]));
      currentItems = R.parseDraftResponse(res.text, col.candidates).map((c) => Object.assign({}, byId.get(c.id) || {}, c));
      showPeek();
      markPeek(Date.now(), force);
    } catch (e) {
      currentItems = col.candidates.map((c) => Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' }));
      showPeek({ error: friendlyAIError(e) });
      markPeek(Date.now(), force);
    } finally {
      scanning = false;
    }
  }

  function ensureRoot() {
    if (root && root.isConnected) return root;
    root = document.createElement('div');
    root.id = 'xam-rv-root';
    document.documentElement.appendChild(root);
    return root;
  }

  function riskLabel(c) {
    return c.risk === 'bot' ? t('疑似机器人') : c.risk === 'spam' ? t('广告引流') : c.risk === 'review' ? t('需你确认') : t('正常');
  }

  function showToast(msg) {
    let el = document.getElementById('xam-rv-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'xam-rv-toast';
      el.className = 'xam-rv-toast';
      el.setAttribute('role', 'status');
      document.documentElement.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    let tm = toastTimers.get(el);
    if (tm) clearTimeout(tm);
    toastTimers.set(el, setTimeout(() => { el.hidden = true; }, 3200));
  }

  function ensureNowBtn() {
    if (nowBtn && nowBtn.isConnected) return nowBtn;
    nowBtn = document.createElement('button');
    nowBtn.type = 'button';
    nowBtn.className = 'xam-rv-now';
    nowBtn.id = 'xam-rv-now';
    nowBtn.setAttribute('aria-label', t('现在巡检'));
    nowBtn.innerHTML = '<span class="xam-rv-now-ico" aria-hidden="true">🔍</span><span>' + t('现在巡检') + '</span>';
    nowBtn.addEventListener('click', () => {
      if (scanning) { showToast(t('正在巡检，请稍候')); return; }
      scan(true);
    });
    // 独立挂在 documentElement，避免 ensureRoot() 的 innerHTML 重写清掉按钮。
    document.documentElement.appendChild(nowBtn);
    return nowBtn;
  }

  function syncNowBtn() {
    const btn = ensureNowBtn();
    const show = onNotificationsRoute();
    btn.hidden = !show;
  }

  function showPeekLoading(n) {
    const host = ensureRoot();
    host.innerHTML = '<div class="xam-rv-peek" role="status"><div class="xam-rv-peek-hd"><span class="xam-rv-spark">💬</span><b>' + t('正在巡检未回复评论…') + '</b></div>' +
      '<div class="xam-rv-peek-sub">' + t('发现 ') + n + t(' 条候选，AI 正在批量草拟回复') + '</div></div>';
  }

  function showPeek(opts) {
    const host = ensureRoot();
    const o = opts || {};
    const items = currentItems || [];
    if (!items.length) { host.innerHTML = ''; return; }
    const handles = items.slice(0, 3).map((c) => '@' + esc(c.authorHandle || c.author)).join(' · ');
    host.innerHTML = '<div class="xam-rv-peek" role="dialog" aria-label="' + t('评论巡检提醒') + '">' +
      '<div class="xam-rv-peek-hd"><span class="xam-rv-spark">💬</span><b>' +
      (o.error ? t('巡检到未回复评论，草稿未完成') : t('巡检到 ') + items.length + t(' 条未回复评论，已批量草拟好回复')) +
      '</b><button type="button" class="xam-rv-x" data-rv="close-peek" aria-label="' + t('关闭') + '">✕</button></div>' +
      '<div class="xam-rv-peek-sub">' + handles + (items.length > 3 ? ' …' : '') + '</div>' +
      (o.error ? '<div class="xam-rv-error">' + esc(o.error) + '</div>' : '') +
      '<div class="xam-rv-peek-foot"><button type="button" class="xam-rv-mute" data-rv="mute">' + t('今日免打扰') + '</button>' +
      '<button type="button" class="xam-rv-primary" data-rv="open">' + t('审查并回复 →') + '</button></div></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', () => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-peek') host.innerHTML = '';
      else if (act === 'mute') { state.mutedUntil = nextMidnight(Date.now()); saveState(); host.innerHTML = ''; }
      else if (act === 'open') openModal();
    }));
  }

  function itemHtml(c, i) {
    const done = !!c.decision;
    const draft = done
      ? '<div class="xam-rv-draft">' + esc(c.draft) + '</div>'
      : '<textarea class="xam-rv-editor" data-rv-draft="' + i + '" rows="3" maxlength="500" placeholder="' + t('可直接修改回复草稿') + '">' + esc(c.draft || '') + '</textarea>';
    const actions = done
      ? '<span class="xam-rv-done">' + (c.decision === 'reply' ? t('已打开回复框') : t('已处理')) + '</span>'
      : '<button type="button" class="xam-rv-primary" data-rv-act="open-reply" data-i="' + i + '"' + (!String(c.draft || '').trim() ? ' disabled' : '') + '>' + t('一键回复') + '</button>' +
        '<button type="button" class="xam-rv-btn" data-rv-act="copy" data-i="' + i + '"' + (!String(c.draft || '').trim() ? ' disabled' : '') + '>' + t('复制草稿') + '</button>' +
        '<button type="button" class="xam-rv-btn" data-rv-act="regen" data-i="' + i + '"' + (c.busy ? ' disabled' : '') + '>' + (c.busy ? t('生成中…') : t('重新生成')) + '</button>' +
        '<button type="button" class="xam-rv-btn" data-rv-act="ignore" data-i="' + i + '">' + t('忽略') + '</button>' +
        '<button type="button" class="xam-rv-btn" data-rv-act="skip" data-i="' + i + '">' + t('跳过') + '</button>' +
        '<button type="button" class="xam-rv-btn" data-rv-act="block" data-i="' + i + '">' + t('不再回复') + '</button>';
    return '<div class="xam-rv-item' + (done ? ' is-done' : '') + '">' +
      '<div class="xam-rv-item-hd"><b>@' + esc(c.authorHandle || c.author) + '</b><span class="xam-rv-risk is-' + esc(c.risk) + '">' + esc(riskLabel(c)) + '</span></div>' +
      (c.parentText ? '<div class="xam-rv-orig">' + t('原帖：') + esc(c.parentText) + '</div>' : '') +
      '<div class="xam-rv-text">' + esc(c.translatedText || c.text) + '</div>' + draft +
      (c.draftError ? '<div class="xam-rv-error">' + esc(c.draftError) + '</div>' : '') +
      '<div class="xam-rv-actions">' + actions + '</div></div>';
  }

  function renderModal() {
    const host = ensureRoot();
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay"><section class="xam-rv-modal" role="dialog" aria-modal="true" aria-label="' + t('评论巡检审查') + '" data-rv-stop="1">' +
      '<header><div><b>' + t('评论巡检审查') + '</b><span>' + t('可修改草稿；一键回复会打开 X 回复框，仍需您手动发送') + '</span></div><button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-modal-body">' + (currentItems.length ? currentItems.map(itemHtml).join('') : '<div class="xam-rv-empty">' + t('暂无待审查草稿') + '</div>') + '</div>' +
      '<footer><span>' + t('风险提示仅供参考，最终决定在你。') + '</span><button type="button" class="xam-rv-btn" data-rv="close-modal">' + t('完成') + '</button></footer></section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { host.innerHTML = ''; return; }
    }));
    host.querySelectorAll('[data-rv-draft]').forEach((ed) => ed.addEventListener('input', () => {
      const item = currentItems[Number(ed.getAttribute('data-rv-draft'))];
      if (!item || item.decision) return;
      item.draft = ed.value;
      item.draftError = '';
      const i = Number(ed.getAttribute('data-rv-draft'));
      const card = ed.closest('.xam-rv-item');
      if (card) card.querySelectorAll('[data-rv-act="open-reply"], [data-rv-act="copy"]').forEach((b) => { b.disabled = !String(item.draft || '').trim(); });
    }));
    host.querySelectorAll('[data-rv-act]').forEach((b) => b.addEventListener('click', async () => {
      const i = Number(b.getAttribute('data-i')), act = b.getAttribute('data-rv-act');
      const item = currentItems[i];
      if (!item || item.decision) return;
      if (act === 'regen') {
        if (item.busy) return;
        item.busy = true; item.draftError = '';
        renderModal();
        try {
          const prompt = R.buildDraftPrompt({ candidates: [item], myHandle: selfHandle, persona: '' });
          const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, maxTokens: 500 });
          if (!res || !res.ok) throw new Error(res && res.error || t('AI 起草失败'));
          const next = R.parseDraftResponse(res.text, [item]);
          if (!next.length || !next[0].draft) throw new Error(t('AI 未给出草稿，请重试或手动修改。'));
          item.draft = next[0].draft;
          item.risk = next[0].risk || item.risk;
          item.riskNote = next[0].riskNote || '';
        } catch (e) {
          item.draftError = friendlyAIError(e);
        } finally {
          item.busy = false;
          renderModal();
        }
        return;
      }
      if (act === 'copy') {
        const ok = await copyText(item.draft || '');
        if (!ok) return;
        return;
      }
      if (act === 'open-reply') {
        const text = String(item.draft || '').trim();
        if (!text) return;
        const url = 'https://x.com/intent/post?in_reply_to=' + encodeURIComponent(item.id) + '&text=' + encodeURIComponent(text);
        try { window.open(url, '_blank', 'noopener'); } catch (e) {}
        await copyText(text);
        item.decision = 'reply';
      } else item.decision = act;
      state = R.applyDecision(state, item, item.decision);
      saveState();
      renderModal();
    }));
  }

  function openModal() { renderModal(); }

  function friendlyAIError(err) {
    const msg = String(err && err.message || err || '');
    if (/extension context invalidated|context invalidated/i.test(msg)) return t('扩展已更新，请刷新页面后重试。');
    return msg || t('AI 起草失败');
  }

  function sendAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (r) => {
          let lastErr = null;
          try { lastErr = chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (lastErr) resolve({ ok: false, error: friendlyAIError(lastErr.message) });
          else resolve(r || { ok: false, error: t('AI 起草失败') });
        });
      } catch (e) {
        resolve({ ok: false, error: friendlyAIError(e) });
      }
    });
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    } catch (e) { return false; }
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== SRC) return;
    ingest(ev.data.items);
  });

  loadState().then(() => {
    syncNowBtn();
    // 通知页可能是 SPA 内切换；轮询路径变化比监听整页导航更轻。
    setInterval(() => {
      syncNowBtn();
      if (onNotificationsRoute() && candidates.size && !scanning) scheduleScan();
    }, 5000);
  });
})();
