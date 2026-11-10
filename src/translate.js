/* X助手 —— 推文内联翻译（v1.9.56，重写自 Refreshing 的内联翻译，只保留一条主线）
 *
 * 只做一件事：时间线推文正文下方加一个「🌐 译」按钮，点一下才翻译，译文以双语对照形式
 * 插在正文下方。不搬竞品的整页翻译 / 选区翻译 / 输入框翻译 / 编辑器翻译 / iframe / i18n 弹窗
 * （那套有 20+ 文件、约 50 万字节，与本扩展定位无关）。
 *
 * 引擎双通道（设置里可选）：
 *   1) Chrome 内置 Translator API —— 本地、免费、不耗 token（Chrome 138+，首次需下载语言包）
 *   2) 回退到已配置的 AI（background 的 xam_ai 通道）—— 质量更好，按 token 计费
 * 默认 auto：先试本地，本地不可用才走 AI；两者都不可用时给出明确提示，不静默失败。
 *
 * 缓存：翻译结果按「推文ID|目标语言」存 chrome.storage.local（LRU 600），重复点击不再请求。
 * 兼容：X 虚拟列表复用 article 节点，用 data-tr-id 校验；滚动期间让路，避免与 X 抢主线程。
 */
(() => {
  'use strict';
  if (window.__xamTranslate) return;
  window.__xamTranslate = true;

  const SET = window.XAM && window.XAM.settings;
  if (!SET) return;                        // settings.js 未就绪则整体不工作（不影响其它功能）

  const CACHE_KEY = 'xam_tr_cache_v1';
  const CACHE_MAX = 600;
  const LANG_NAME = { 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', en: 'English', ja: '日本語', ko: '한국어' };

  let s = null;                            // 当前设置
  const memCache = new Map();              // "id|lang" -> {src,dst,by,ts}
  let cacheLoaded = false, cacheDirty = false, flushTimer = null;

  /* ---------- 翻译缓存（LRU + 防抖写盘） ---------- */

  function loadCache(cb) {
    if (cacheLoaded) { cb(); return; }
    try {
      chrome.storage.local.get([CACHE_KEY], (res) => {
        const obj = (res && res[CACHE_KEY]) || {};
        Object.keys(obj).forEach((k) => memCache.set(k, obj[k]));
        cacheLoaded = true;
        cb();
      });
    } catch (e) { cacheLoaded = true; cb(); }
  }

  function flushCache() {
    if (!cacheDirty) return;
    cacheDirty = false;
    const obj = {};
    const keys = Array.from(memCache.keys()).slice(-CACHE_MAX);
    keys.forEach((k) => { obj[k] = memCache.get(k); });
    try { chrome.storage.local.set({ [CACHE_KEY]: obj }, () => { void chrome.runtime.lastError; }); } catch (e) {}
  }

  function cachePut(key, val) {
    memCache.delete(key);
    memCache.set(key, val);
    while (memCache.size > CACHE_MAX) memCache.delete(memCache.keys().next().value);
    cacheDirty = true;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushCache, 1200);
  }

  /* ---------- DOM 读取 ---------- */

  function tweetIdOf(art) {
    const links = art.querySelectorAll('a[href*="/status/"]');
    for (let i = 0; i < links.length; i++) {
      const m = /\/status\/(\d+)/.exec(links[i].getAttribute('href') || '');
      if (m) return m[1];
    }
    return null;
  }

  function tweetTextEl(art) {
    const el = art.querySelector('[data-testid="tweetText"]');
    if (!el) return null;
    return el;
  }

  function textOf(art) {
    const el = tweetTextEl(art);
    if (!el) return '';
    const t = (el.innerText != null ? el.innerText : el.textContent) || '';
    return t.replace(/\u00a0/g, ' ').trim();
  }

  /* ---------- 语言判断（轻量启发式，足够决定「翻不翻」） ---------- */

  function hasCJK(t) { return /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(t); }

  function detectLang(t) {
    if (/[\u3040-\u30ff]/.test(t)) return 'ja';
    if (/[\uac00-\ud7af]/.test(t)) return 'ko';
    if (/[\u3400-\u9fff]/.test(t)) return 'zh';
    if (/[\u0400-\u04ff]/.test(t)) return 'ru';
    if (/[\u0600-\u06ff]/.test(t)) return 'ar';
    return 'en';
  }

  function looksTarget(t, lang) {
    if (!t) return false;
    if (lang.indexOf('zh') === 0) return /[\u3400-\u9fff]/.test(t) && !hasOnlyLatn(t);
    if (lang === 'ja') return /[\u3040-\u30ff]/.test(t);
    if (lang === 'ko') return /[\uac00-\ud7af]/.test(t);
    return /^[\x00-\x7F\s]*$/.test(t) && /[A-Za-z]/.test(t);   // en
  }

  function hasOnlyLatn(t) {
    // 中文里夹少量英文（品牌名等）很常见，不应判成「已是英文」
    const letters = (t.match(/[A-Za-z]/g) || []).length;
    const han = (t.match(/[\u3400-\u9fff]/g) || []).length;
    return han === 0 || letters > han * 3;
  }

  /* ---------- 引擎 1：Chrome 内置 Translator API ---------- */

  function builtinTranslator() {
    try {
      if (typeof Translator !== 'undefined' && Translator) return Translator;
    } catch (e) {}
    try {
      if (self.ai && self.ai.translator) return self.ai.translator;
    } catch (e) {}
    return null;
  }

  function bcp47(lang) {
    // Chrome Translator 用 BCP-47：简体用 zh，繁体用 zh-Hant
    if (lang === 'zh-Hans') return 'zh';
    return lang;
  }

  async function translateBuiltin(text, target) {
    const T = builtinTranslator();
    if (!T || typeof T.create !== 'function') throw new Error('当前浏览器不支持内置翻译');
    const sourceLanguage = detectLang(text);
    const targetLanguage = bcp47(target);
    if (sourceLanguage === targetLanguage) throw new Error('源语言与目标语言相同');
    if (typeof T.availability === 'function') {
      const av = await T.availability({ sourceLanguage, targetLanguage });
      if (av === 'unavailable') throw new Error('该语言对不支持本地翻译');
    }
    // 首次使用要下载语言包，可能很慢；超时后抛错，auto 模式会静默回退 AI，避免一直转圈
    let timer = null;
    const timeout = new Promise((_, rej) => {
      timer = setTimeout(() => rej(new Error('本地翻译超时（可能在下载语言包）')), 20000);
    });
    try {
      const job = (async () => {
        const tr = await T.create({ sourceLanguage, targetLanguage });
        try {
          const out = await tr.translate(text);
          return { text: String(out || '').trim(), by: 'Chrome 本地' };
        } finally {
          try { tr.destroy && tr.destroy(); } catch (e) {}
        }
      })();
      return await Promise.race([job, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- 引擎 2：已配置的 AI（复用 xam_ai 通道） ---------- */

  function translateAI(text, target) {
    const langName = LANG_NAME[target] || '简体中文';
    const system =
      '你是专业翻译。把用户给出的推文原文翻译成' + langName + '。' +
      '只输出译文本身：不要解释、不要加引号、不要保留原文、不要输出“译文：”之类的标签。' +
      '完整保留原文中的 @用户名、#话题、链接、emoji 和换行结构。';
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(
          { type: 'xam_ai', payload: { system: system, user: text, maxTokens: 1500 } },
          (r) => {
            void chrome.runtime.lastError;
            if (!r) { reject(new Error('后台无响应（请重载扩展后重试）')); return; }
            if (!r.ok) { reject(new Error(String(r.error || 'AI 翻译失败'))); return; }
            const out = String(r.text || '').trim();
            if (!out) { reject(new Error('AI 返回空内容')); return; }
            resolve({ text: out, by: 'AI' });
          }
        );
      } catch (e) { reject(e); }
    });
  }

  async function runEngine(text, target) {
    const engine = (s && s.trEngine) || 'auto';
    if (engine === 'builtin') return await translateBuiltin(text, target);
    if (engine === 'ai') return await translateAI(text, target);
    // auto：本地优先，失败静默回退 AI
    try { return await translateBuiltin(text, target); } catch (e) {}
    return await translateAI(text, target);
  }

  /* ---------- 译文块渲染 ---------- */

  function setBtnBusy(btn, busy) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.textContent = busy ? '翻译中…' : '🌐 译';
    const lang = LANG_NAME[(s && s.trTarget) || 'zh-Hans'] || '简体中文';
    btn.title = '翻译成' + lang + '（点一下才翻译，结果会缓存）';
  }

  function renderWrap(wrap, rec) {
    let body = wrap.querySelector('.xam-tr-body');
    if (!body) {
      body = document.createElement('div');
      body.className = 'xam-tr-body';
      body.innerHTML =
        '<div class="xam-tr-text"></div>' +
        '<div class="xam-tr-meta">' +
        '<span class="xam-tr-by"></span>' +
        '<button class="xam-tr-op xam-tr-copy" type="button">复制</button>' +
        '<button class="xam-tr-op xam-tr-retry" type="button">重译</button>' +
        '<button class="xam-tr-op xam-tr-hide" type="button">收起</button>' +
        '</div>';
      wrap.appendChild(body);
    }
    const txt = body.querySelector('.xam-tr-text');
    const by = body.querySelector('.xam-tr-by');
    if (txt) txt.textContent = rec.dst || '';
    if (by) by.textContent = rec.by ? ('译文来源：' + rec.by) : '';
    body.style.display = '';
    const btn = wrap.querySelector('.xam-tr-btn');
    if (btn) btn.style.display = 'none';
  }

  function showNote(wrap, text, revertMs) {
    let note = wrap.querySelector('.xam-tr-note');
    if (!note) {
      note = document.createElement('div');
      note.className = 'xam-tr-note';
      wrap.appendChild(note);
    }
    note.textContent = text;
    note.style.display = '';
    clearTimeout(note.__tm);
    if (revertMs) note.__tm = setTimeout(() => { if (note.isConnected) note.style.display = 'none'; }, revertMs);
  }

  function hideBody(wrap) {
    const body = wrap.querySelector('.xam-tr-body');
    if (body) body.style.display = 'none';
    const btn = wrap.querySelector('.xam-tr-btn');
    if (btn) { btn.style.display = ''; setBtnBusy(btn, false); }
  }

  /* ---------- 单条推文：按钮 + 翻译 ---------- */

  function buildWrap(art, id) {
    const wrap = document.createElement('div');
    wrap.className = 'xam-tr-wrap';
    wrap.setAttribute('data-tr-id', id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xam-tr-btn';
    setBtnBusy(btn, false);
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      doTranslate(art, wrap);
    });
    wrap.appendChild(btn);
    return wrap;
  }

  async function doTranslate(art, wrap) {
    const id = wrap.getAttribute('data-tr-id');
    const text = textOf(art);
    const target = (s && s.trTarget) || 'zh-Hans';
    if (!text) { showNote(wrap, '没取到正文，可能这条推文只有图片/视频', 2500); return; }
    if (looksTarget(text, target)) { showNote(wrap, '原文看起来已是' + (LANG_NAME[target] || '目标语言') + '，无需翻译', 2500); return; }

    const key = id + '|' + target;
    const cached = memCache.get(key);
    if (cached && cached.dst) { renderWrap(wrap, cached); return; }

    const btn = wrap.querySelector('.xam-tr-btn');
    setBtnBusy(btn, true);
    const note = wrap.querySelector('.xam-tr-note');
    if (note) note.style.display = 'none';
    try {
      const out = await runEngine(text, target);
      if (!out || !out.text) throw new Error('翻译结果为空');
      const rec = { src: text.slice(0, 400), dst: out.text, by: out.by, ts: Date.now() };
      cachePut(key, rec);
      renderWrap(wrap, rec);
    } catch (e) {
      showNote(wrap, '翻译失败：' + ((e && e.message) || e), 6000);
    } finally {
      const b = wrap.querySelector('.xam-tr-btn');
      if (b && b.style.display !== 'none') setBtnBusy(b, false);
    }
  }

  function bindBodyOps(wrap, art) {
    // 事件委托：译文块内的三个按钮（复制 / 重译 / 收起）
    wrap.addEventListener('click', (ev) => {
      const t = ev.target;
      if (!t || !t.classList) return;
      if (t.classList.contains('xam-tr-copy')) {
        ev.preventDefault(); ev.stopPropagation();
        const txtEl = wrap.querySelector('.xam-tr-text');
        const val = txtEl ? txtEl.textContent : '';
        try {
          navigator.clipboard.writeText(val).then(() => showNote(wrap, '已复制译文', 1500), () => showNote(wrap, '复制失败（浏览器限制剪贴板）', 2000));
        } catch (e) { showNote(wrap, '复制失败', 2000); }
      } else if (t.classList.contains('xam-tr-retry')) {
        ev.preventDefault(); ev.stopPropagation();
        const id = wrap.getAttribute('data-tr-id');
        const target = (s && s.trTarget) || 'zh-Hans';
        memCache.delete(id + '|' + target);
        hideBody(wrap);
        doTranslate(art, wrap);
      } else if (t.classList.contains('xam-tr-hide')) {
        ev.preventDefault(); ev.stopPropagation();
        hideBody(wrap);
      }
    });
  }

  function ensureWrap(art) {
    const id = tweetIdOf(art);
    if (!id) return;
    const textEl = tweetTextEl(art);
    if (!textEl) return;
    if (!textOf(art)) return;              // 纯媒体推文不挂按钮
    const existing = art.querySelector('.xam-tr-wrap');
    if (existing) {
      if (existing.getAttribute('data-tr-id') === id) return;   // 已就绪
      existing.remove();                   // 虚拟列表复用到了别的推文，重建
    }
    const wrap = buildWrap(art, id);
    bindBodyOps(wrap, art);
    try { textEl.insertAdjacentElement('afterend', wrap); } catch (e) { return; }
    // 命中缓存则直接显示译文，省一次点击
    const target = (s && s.trTarget) || 'zh-Hans';
    const cached = memCache.get(id + '|' + target);
    if (cached && cached.dst) renderWrap(wrap, cached);
  }

  /* ---------- 扫描循环（滚动让路，避免与 X 虚拟列表抢主线程） ---------- */

  let scanScheduled = false;
  let lastScrollAt = 0;

  function scan() {
    scanScheduled = false;
    if (!s || s.trEnabled === false) return;
    if (Date.now() - lastScrollAt < 350) { scheduleScan(500); return; }
    let arts;
    try { arts = document.querySelectorAll('article[data-testid="tweet"]'); } catch (e) { return; }
    for (let i = 0; i < arts.length; i++) {
      try { ensureWrap(arts[i]); } catch (e) {}
    }
  }

  function scheduleScan(delay) {
    if (scanScheduled) return;
    scanScheduled = true;
    setTimeout(scan, delay || 400);
  }

  function removeAll() {
    document.querySelectorAll('.xam-tr-wrap').forEach((w) => w.remove());
  }

  /* ---------- 初始化 ---------- */

  function applySettings(next) {
    const prev = s;
    s = next;
    if (!s || s.trEnabled === false) { removeAll(); return; }
    if (!prev || prev.trTarget !== s.trTarget) removeAll();   // 目标语言变了，旧译文作废
    scheduleScan(200);
  }

  SET.getSettings((v) => { s = v; scheduleScan(500); });
  loadCache(() => { if (s && s.trEnabled !== false) scheduleScan(800); });
  SET.onSettings(applySettings);

  window.addEventListener('scroll', () => { lastScrollAt = Date.now(); }, { capture: true, passive: true });

  try {
    const mo = new MutationObserver(() => { if (s && s.trEnabled !== false) scheduleScan(500); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}

  // X 是 SPA，整棵 DOM 可能被替换；定时补扫
  setInterval(() => { if (s && s.trEnabled !== false) scheduleScan(300); }, 4000);

  scheduleScan(600);
})();
