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
  const SPRITE = 'src/assets/ai-wizard.svg';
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
  // 待审查草稿数变化 → 通知工作台巡检按钮显示/隐藏小蓝点（零额外请求）
  function notifyPending() {
    try {
      window.dispatchEvent(new CustomEvent('xam_review_pending', { detail: { count: (currentItems || []).length } }));
    } catch (e) {}
  }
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

  /* v1.9.199 巡检抓取：独立 nonce 桥（与关系手帐写通道隔离），只在用户主动巡检时发一次
   * 只读 GET mentions，不再跳转页面。解析在隔离世界做，MAIN world 只回传 JSON 文本。 */
  const RV_REQ = '__XAM_REVIEW_REQ__';
  const RV_RES = '__XAM_REVIEW_RES__';
  const RV_NONCE = (() => {
    try { return crypto.randomUUID(); } catch (e) {}
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  })();
  let rvArmed = false;
  const rvPost = (data) => {
    try {
      if (!rvArmed) { rvArmed = true; window.postMessage({ source: RV_REQ, type: 'arm', nonce: RV_NONCE }, location.origin); }
      window.postMessage(Object.assign({ source: RV_REQ, nonce: RV_NONCE }, data), location.origin);
    } catch (e) {}
  };
  try { window.postMessage({ source: RV_REQ, type: 'arm', nonce: RV_NONCE }, location.origin); } catch (e) {}
  let rvSeq = 0;
  const rvWaiters = new Map();
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.source !== RV_RES || ev.data.type !== 'mentionsResult') return;
    const cb = rvWaiters.get(ev.data.reqId);
    if (!cb) return;
    rvWaiters.delete(ev.data.reqId);
    cb(ev.data);
  });
  function fetchMentions() {
    return new Promise((resolve) => {
      const reqId = ++rvSeq;
      const timer = setTimeout(() => { rvWaiters.delete(reqId); resolve({ ok: false, error: t('抓取超时，请重试') }); }, 14000);
      rvWaiters.set(reqId, (data) => { clearTimeout(timer); resolve(data || { ok: false }); });
      rvPost({ type: 'mentions', reqId });
    });
  }

  /** 从 X 的 mentions REST 响应里抽 @我 / 回复我的评论，输出 collectCandidates 需要的字段。 */
  function parseMentionsJson(text) {
    const out = [];
    let json;
    try { json = JSON.parse(text); } catch (e) { return out; }
    const byId = new Map();
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(visit); return; }
      // REST v2 的 tweet 对象：id_str / text / user / created_at / in_reply_to_status_id_str
      if (node.id_str && typeof node.text === 'string' && node.user) {
        byId.set(String(node.id_str), node);
      }
      for (const k in node) { if (k !== 'user' && k !== 'entities') visit(node[k]); }
    };
    visit(json);
    const myLow = low(selfHandle);
    for (const tw of byId.values()) {
      const author = low(tw.user && (tw.user.screen_name || tw.user.screenName));
      if (!author) continue;
      if (myLow && author === myLow) continue;   // 跳过自己
      const txt = String(tw.full_text || tw.text || '');
      const parentId = String(tw.in_reply_to_status_id_str || tw.in_reply_to_status_id || '');
      const mentionsMeFlag = myLow ? new RegExp('(?:^|[^A-Za-z0-9_])@' + myLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[^A-Za-z0-9_])', 'i').test(txt) : false;
      if (!mentionsMeFlag && !parentId) continue; // 只留 @我 或回复我的
      const ts = Date.parse(tw.created_at || '') || R.snowflakeMs(String(tw.id_str));
      out.push({
        id: String(tw.id_str), authorHandle: author,
        authorName: String((tw.user && tw.user.name) || author).slice(0, 80),
        text: txt, targetsMe: true, createdAt: ts,
        parentId,
        url: 'https://x.com/' + author + '/status/' + tw.id_str,
      });
    }
    return out;
  }

  async function scanMentions() {
    const res = await fetchMentions();
    if (!res || !res.ok || !res.body) {
      showScanResult({ error: (res && res.error) || t('巡检失败，请重试') });
      return;
    }
    const parsed = parseMentionsJson(res.body);
    await scan(true, parsed);
  }

  /** 工作台召唤：显示扫描中舞台 → 只读抓取 mentions → 三段式结果。全程不跳页。 */
  function startSummonScan() {
    if (scanning) { showToast(t('正在巡检，请稍候')); return; }
    showScanScanning(0);
    scanMentions();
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

  async function scan(force, externalComments) {
    // v1.9.199：主动抓取来的候选走 external，不再要求停留在通知页；被动入口仍限通知页。
    const external = Array.isArray(externalComments);
    if (scanning || (!onNotificationsRoute() && !external) || !selfHandle) return;
    await loadState();
    // 手动「现在巡检」绕过自动频率限制（间隔/每日上限/今日免打扰），但仍需候选。
    if (!force && !canPeek(Date.now())) return;
    const comments = external ? externalComments : Array.from(candidates.values());
    if (!comments.length) {
      if (external) showScanResult({ empty: true });
      else if (force) showToast(t('暂无可巡检的评论，请先打开通知页稍候'));
      return;
    }
    const col = R.collectCandidates({
      comments, myHandle: selfHandle, nowMs: Date.now(),
      windowHours: settings.replyReviewWindowHours || 24,
      maxBatch: settings.replyReviewBatchLimit || 5,
      blacklist: state.blacklist,
      handledIds: state.handledIds.concat(Array.from(replied)),
    });
    if (!col.candidates.length) {
      if (external) showScanResult({ empty: true, filteredBlacklist: col.filteredBlacklist });
      return;
    }
    scanning = true;
    showScanScanning(col.candidates.length);
    try {
      let persona = '';
      try {
        const OC = window.XAM && window.XAM.OnboardingCore;
        if (OC && OC.STYLE_KEY) {
          persona = await new Promise((resolve) => chrome.storage.local.get(OC.STYLE_KEY, (r) => resolve((r && r[OC.STYLE_KEY]) || '')));
        }
      } catch (e) {}
      const prompt = R.buildDraftPrompt({ candidates: col.candidates, myHandle: selfHandle, persona });
      const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: true, maxTokens: 900 });
      if (!res || !res.ok) {
        currentItems = col.candidates.map((c) => Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' }));
        notifyPending();
        if (external) showScanResult({ error: (res && res.error) || t('AI 起草失败') });
        else showPeek({ error: (res && res.error) || t('AI 起草失败') });
        markPeek(Date.now(), force);
        return;
      }
      const byId = new Map(col.candidates.map((c) => [c.id, c]));
      currentItems = R.parseDraftResponse(res.text, col.candidates).map((c) => Object.assign({}, byId.get(c.id) || {}, c));
      notifyPending();
      if (external) showScanResult({ items: currentItems });
      else showPeek();
      markPeek(Date.now(), force);
    } catch (e) {
      currentItems = col.candidates.map((c) => Object.assign({}, c, { draft: '', risk: 'review', riskNote: '' }));
      notifyPending();
      if (external) showScanResult({ error: friendlyAIError(e) });
      else showPeek({ error: friendlyAIError(e) });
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

  function windowText() {
    const h = Number(settings.replyReviewWindowHours) || 24;
    return t('近 ') + h + 'h';
  }

  /** 三段式中段：扫描中魔法舞台，对齐参考扩展。 */
  function showScanScanning(n) {
    const host = ensureRoot();
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay"><section class="xam-rv-modal is-scan" role="dialog" aria-modal="true" aria-label="' + t('评论区待回复审查') + '" data-rv-stop="1">' +
      '<header><div><b>' + t('评论区待回复审查') + '</b><span>' + t('AI 已批量草拟并标注风险，确认后将逐条自然回复') + '</span></div>' +
      '<span class="xam-rv-chip">' + windowText() + '</span>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-scan-stage">' +
      '<div class="xam-rv-scan-magic"><img src="' + esc(spriteUrl()) + '" alt="" draggable="false"></div>' +
      '<div class="xam-rv-scan-copy"><i></i><span>' + t('正在扫描 ') + windowText() + t(' 未回复评论并过滤黑名单…') + '</span></div>' +
      '</div>' +
      '<footer><span>' + t('可随时在设置关闭自动巡检或调整范围') + '</span></footer></section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { host.innerHTML = ''; }
    }));
  }

  /** 三段式末段：无新评论 / 出错 / 有草稿直接进审查弹窗。 */
  function showScanResult(o) {
    const opt = o || {};
    if (opt.items && opt.items.length) { renderModal(); return; }
    const host = ensureRoot();
    const empty = !!opt.empty;
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay"><section class="xam-rv-modal is-scan" role="dialog" aria-modal="true" aria-label="' + t('评论区待回复审查') + '" data-rv-stop="1">' +
      '<header><div><b>' + t('评论区待回复审查') + '</b><span>' + t('AI 已批量草拟并标注风险，确认后将逐条自然回复') + '</span></div>' +
      '<button type="button" class="xam-rv-rescan" data-rv="rescan">' + t('重新巡检') + '</button>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-result-body">' +
      (empty
        ? '<p>' + t('当前时间窗内暂无未回复的新评论。') + '</p>'
        : '<p class="xam-rv-err">' + esc(opt.error || t('巡检失败，请重试')) + '</p>') +
      '<button type="button" class="xam-rv-primary" data-rv="rescan">' + t('重新扫描') + '</button>' +
      '</div>' +
      '<footer><span>' + t('免打扰 · 可随时在设置关闭自动巡检或调整范围') + '</span></footer></section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { host.innerHTML = ''; return; }
      if (act === 'rescan') { startSummonScan(); }
    }));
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
      '<header><div><b>' + t('评论巡检审查') + '</b><span>' + t('可修改草稿；一键回复会在当前页面就地填入并直接发送') + '</span></div><button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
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
          const res = await sendAI({ system: R.DRAFT_SYSTEM, user: prompt, useStyle: false, useVoice: true, maxTokens: 500 });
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
        // v1.9.185：就地一键回复——在当前页面定位这条评论，打开它自己的回复框，
        // 填入草稿并自动点发送。不再甩 intent URL 到新标签（那个端点会把回复发成主帖）。
        const inline = window.XAM && window.XAM.replyReview && window.XAM.replyReview.inlineReply;
        if (typeof inline !== 'function') {
          // 接口未就绪（旧内容脚本/扩展刚升级未刷新）：退到官方 intent 端点，并提示刷新
          showToast(t('组件未就绪，请刷新页面后重试'));
          return;
        }
        // 关掉审查弹窗，露出页面上的目标评论，再执行就地回复
        try { host.innerHTML = ''; } catch (e) {}
        let sent = false;
        try {
          sent = await new Promise((resolve) => {
            inline(item.id, text, true, (ok) => resolve(!!ok));
            // 接口内部有超时兜底，这里只加一道总闸避免永久挂起
            setTimeout(() => resolve(false), 12000);
          });
        } catch (e) { sent = false; }
        if (sent) showToast(t('已就地回复并发送 ✅'));
        else {
          // 就地失败：草稿进剪贴板 + 打开官方回复端点让用户在弹窗里手动收尾
          await copyText(text);
          const url = 'https://x.com/intent/tweet?in_reply_to=' + encodeURIComponent(item.id) + '&text=' + encodeURIComponent(text);
          try { window.open(url, '_blank', 'noopener'); } catch (e) {}
          showToast(t('就地回复未完成，草稿已复制，请在打开的窗口手动发送'));
        }
        item.decision = 'reply';
      } else item.decision = act;
      state = R.applyDecision(state, item, item.decision);
      saveState();
      renderModal();
    }));
  }

  function spriteUrl() {
    try { return chrome.runtime.getURL(SPRITE); } catch (e) { return SPRITE; }
  }

  /** 工作台小按钮直达的「待回复审查」空态：先说明规则，再一键召唤精灵巡检。 */
  function showReviewIntro() {
    const host = ensureRoot();
    host.innerHTML = '<div class="xam-rv-overlay" data-rv="close-overlay">' +
      '<section class="xam-rv-modal is-intro" role="dialog" aria-modal="true" aria-label="' + t('评论区待回复审查') + '" data-rv-stop="1">' +
      '<header><div><b>' + t('评论区待回复审查') + '</b><span>' + t('AI 已批量草拟并标注风险，确认后将逐条自然回复') + '</span></div>' +
      '<button type="button" class="xam-rv-x" data-rv="close-modal" aria-label="' + t('关闭') + '">✕</button></header>' +
      '<div class="xam-rv-intro-body">' +
      '<div class="xam-rv-intro-icon"><img src="' + esc(spriteUrl()) + '" alt="" draggable="false"></div>' +
      '<b>' + t('你可以召唤精灵帮你自动巡查评论区，并编写回复文案') + '</b>' +
      '<p>' + t('自动筛查近 24h 未回复评论，单批最多 5 条；自动跳过 AI 机器人和黑名单') + '</p>' +
      '<button type="button" class="xam-rv-intro-cta" data-rv="intro-start">✦ ' + t('立即召唤精灵') + '</button>' +
      '</div>' +
      '<footer><span>' + t('当前大脑：X Grok') + '</span>' +
      '<button type="button" data-rv="intro-settings">' + t('调整巡检设置') + '</button></footer>' +
      '</section></div>';
    host.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', (ev) => {
      const act = b.getAttribute('data-rv');
      if (act === 'close-overlay' && ev.target !== b) return;
      if (act === 'close-overlay' || act === 'close-modal') { host.innerHTML = ''; return; }
      if (act === 'intro-settings') { try { chrome.runtime.openOptionsPage(); } catch (e) {} return; }
      if (act === 'intro-start') { startSummonScan(); }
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

  // 对外接口：工作台账号头的「评论区巡检」按钮调用；只在通知页有候选数据，
  // 不在通知页时先引导过去（带 #xam-review 标记），到位后自动巡检一次。
  let pendingReview = false;
  function runFromWorkbench() {
    try {
      if (scanning) { showToast(t('正在巡检，请稍候')); return; }
      // 工作台按钮直达审查弹窗：已有草稿直接进审查，否则先显示空态与召唤入口。
      if (currentItems.length) openModal();
      else showReviewIntro();
    } catch (e) {}
  }
  try {
    window.XAM = window.XAM || {};
    window.XAM.replyReview = window.XAM.replyReview || {};
    window.XAM.replyReview.run = runFromWorkbench;
    window.XAM.replyReview.pendingCount = () => (currentItems || []).length;
  } catch (e) {}

  loadState().then(() => {
    syncNowBtn();
    // 从工作台跳转带 #xam-review 标记：通知页数据加载后触发一次巡检。
    if (pendingReview || /#xam-review\b/i.test(location.hash)) {
      pendingReview = false;
      setTimeout(() => scan(true), 2600);
    }
    // 通知页可能是 SPA 内切换；轮询路径变化比监听整页导航更轻。
    setInterval(() => {
      syncNowBtn();
      if (onNotificationsRoute() && candidates.size && !scanning) scheduleScan();
    }, 5000);
  });
})();
