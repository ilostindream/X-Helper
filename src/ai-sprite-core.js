/* X助手 —— AI 小精灵纯逻辑（v1.9.169）
 * 只构造提示词与任务状态，不请求网络、不写入 X、不读取凭据。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.XAM = root.XAM || {}; root.XAM.aiSpriteCore = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TASKS = ['write', 'polish', 'rewrite', 'translate', 'summarize', 'reply', 'topics'];
  const MAX_INPUT = 8000;

  // 主动语录与频控参考“条件触发、克制出现”的产品逻辑，文案和状态机均为本扩展自写。
  const QUOTES = ['主人，写一篇吗？', '有灵感，点我写', '这段话，要不要润一下？', '有评论等你回应', '今天试试这个选题？'];
  const QUOTE_PROFILES = {
    normal: { intervalMs: 10 * 60000, maxPerDay: 6 },
    low: { intervalMs: 60 * 60000, maxPerDay: 2 }
  };

  // 原创“蓝色小丑骑士”：圆云朵身体、铃铛小丑帽、红鼻头与扫把，均为本项目自绘。
  const SPRITE_SVG = '<svg viewBox="0 0 96 88" aria-hidden="true" focusable="false">' +
    '<defs><linearGradient id="xamJesterBody" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#bae6fd"/><stop offset=".55" stop-color="#38bdf8"/><stop offset="1" stop-color="#2563eb"/>' +
    '</linearGradient></defs>' +
    '<g class="xf-broom" style="display:none"><path d="M18 71 74 25" stroke="#a16207" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="M8 65 19 82 38 68Z" fill="#d97706"/><path d="M10 78c13-8 26-8 38 2-13 7-27 7-38-2z" fill="#fbbf24"/></g>' +
    '<path class="xf-body" d="M28 44c-10-2-14 8-8 16 3 4 8 5 12 5 1 7 8 12 17 11 8-1 12-6 13-12 8 1 14-5 13-13-1-7-7-11-13-11-3-10-12-16-21-13-7 2-11 8-13 17z" fill="url(#xamJesterBody)"/>' +
    '<path d="M31 37c-7-7-15-6-17 1-2 6 4 11 13 12" fill="#7c3aed"/><circle cx="14" cy="39" r="5" fill="#fbbf24"/>' +
    '<path d="M61 36c8-8 17-7 19 0 2 6-5 11-14 12" fill="#4f46e5"/><circle cx="80" cy="38" r="5" fill="#fbbf24"/>' +
    '<ellipse class="xf-face" cx="48" cy="51" rx="21" ry="18" fill="#eff6ff"/>' +
    '<ellipse class="xf-eye" cx="40" cy="47" rx="5" ry="6" fill="#fff"/><ellipse class="xf-eye" cx="57" cy="47" rx="5" ry="6" fill="#fff"/>' +
    '<circle cx="41" cy="48" r="2.5" fill="#0f172a"/><circle cx="58" cy="48" r="2.5" fill="#0f172a"/>' +
    '<circle class="xf-nose" cx="49" cy="56" r="5" fill="#f97316"/>' +
    '<path d="M38 61q11 9 22 0" fill="none" stroke="#1e3a8a" stroke-width="3" stroke-linecap="round"/>' +
    '<g class="xf-wand"><path d="M68 61 84 37" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M84 27l2.8 6.2 6.2 2.8-6.2 2.8L84 45l-2.8-6.2L75 36l6.2-2.8z" fill="#fde68a"/></g>' +
    '<path class="xf-spark" d="M18 22l1.6 3.4 3.4 1.6-3.4 1.6L18 32l-1.6-3.4L13 27l3.4-1.6z" fill="#fde68a"/>' +
    '</svg>';

  function normalizeTask(task) {
    const id = String(task || '').trim();
    return TASKS.indexOf(id) >= 0 ? id : 'write';
  }

  function cleanInput(input) {
    return String(input == null ? '' : input).replace(/\r\n?/g, '\n').trim().slice(0, MAX_INPUT);
  }

  function getPrompt(task, input, lang) { return buildPrompt(task, input, lang, null); }

  function buildPrompt(task, input, lang, t) {
    const id = normalizeTask(task);
    const text = cleanInput(input);
    const target = String(lang || 'zh').trim().slice(0, 24) || 'zh';
    const tr = typeof t === 'function' ? t : (s) => s;
    const labels = {
      write: tr('写作'), polish: tr('润色'), rewrite: tr('改写'), translate: tr('翻译'),
      summarize: tr('总结'), reply: tr('评论回复'), topics: tr('选题')
    };
    const rules = {
      write: '根据用户输入创作一条适合 X 发布的自然短文；保留事实，不编造经历或数据。',
      polish: '在不改变原意的前提下提升清晰度、节奏和可读性；不添加未经用户确认的事实。',
      rewrite: '换一种表达方式重写，保留原意、语气与关键信息；不要解释改写过程。',
      translate: '把用户内容准确翻译成目标语言；保留语气、链接、话题标签和换行，不擅自增删。',
      summarize: '提炼用户内容的核心信息，输出简洁摘要；不补充原文没有的观点。',
      reply: '草拟一条克制、自然、像真人聊天的回复；不承诺、不夸大、不替用户表态。只输出回复正文。',
      topics: '围绕用户输入提出 5 个具体、可执行的选题方向；每条一行，不写套话。'
    };
    const tail = id === 'translate'
      ? '目标语言：' + target + '。\n\n用户内容：\n' + text
      : '用户内容：\n' + text;
    return {
      task: id,
      system: '你是 X 创作者的通用写作助手。当前任务：' + labels[id] + '。' + rules[id] + '只输出成品内容，不输出解释、标题或代码块。',
      user: tail
    };
  }

  function hasInput(input) { return cleanInput(input).length > 0; }

  function dayKey(now) {
    const d = new Date(Number.isFinite(now) ? now : Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function canQuote(state, settings, now) {
    const s = settings || {}, st = state || {};
    const ts = Number.isFinite(now) ? now : Date.now();
    if (s.aiSpriteQuotes === false) return false;
    if (st.mutedUntil && ts < st.mutedUntil) return false;
    const prof = QUOTE_PROFILES[s.aiSpritePeekFreq === 'low' ? 'low' : 'normal'];
    if (st.lastQuoteAt && ts - st.lastQuoteAt < prof.intervalMs) return false;
    const count = st.quoteDay === dayKey(ts) ? (st.quoteCount || 0) : 0;
    return count < prof.maxPerDay;
  }

  function markQuote(state, settings, now) {
    const st = Object.assign({}, state || {});
    const ts = Number.isFinite(now) ? now : Date.now();
    st.quoteDay = dayKey(ts);
    st.quoteCount = (st.quoteDay === (state || {}).quoteDay ? ((state || {}).quoteCount || 0) : 0) + 1;
    st.lastQuoteAt = ts;
    return st;
  }

  function quoteFor(task, index) {
    const id = normalizeTask(task);
    if (id === 'reply') return QUOTES[3];
    if (id === 'topics') return QUOTES[4];
    if (id === 'polish' || id === 'rewrite') return QUOTES[2];
    return QUOTES[(Number(index) || 0) % 2];
  }

  return {
    TASKS, MAX_INPUT, QUOTES, QUOTE_PROFILES, SPRITE_SVG, normalizeTask, cleanInput,
    buildPrompt, getPrompt, hasInput, dayKey, canQuote, markQuote, quoteFor
  };
});
