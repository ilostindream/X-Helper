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

  // 角色形象：本地轻量 SVG（蓝色星尘小团子，内置漂浮/星光动画，约 4KB）。
  // 旧 APNG 5MB 已移除；待命悬浮、施法发光、飞行扫把沿用外层 CSS，不发起网络请求。
  const SPRITE_ASSET = 'src/assets/ai-wizard.svg';
  function spriteAssetUrl() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) return chrome.runtime.getURL(SPRITE_ASSET);
    } catch (e) {}
    return SPRITE_ASSET;
  }
  const SPRITE_SVG = '<span class="xf-portrait"><img class="xf-face-img" src="' + spriteAssetUrl() + '" alt="" draggable="false"></span>' +
    '<svg class="xf-broom" viewBox="0 0 96 88" aria-hidden="true" focusable="false" style="display:none">' +
    '<path d="M18 71 74 25" stroke="#a16207" stroke-width="6" stroke-linecap="round"/>' +
    '<path d="M8 65 19 82 38 68Z" fill="#d97706"/>' +
    '<path d="M10 78c13-8 26-8 38 2-13 7-27 7-38-2z" fill="#fbbf24"/>' +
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

  function buildVariantsPrompt(task, input, lang, t, style, direction, count) {
    const base = buildPrompt(task, input, lang, t);
    const n = Math.max(2, Math.min(4, Number(count) || 3));
    const notes = [];
    const styleText = String(style || '').trim();
    const directionText = cleanInput(direction);
    if (styleText) notes.push('写作风格：' + styleText.slice(0, 60));
    if (directionText) notes.push('创作方向：' + directionText);
    const user = base.user + (notes.length ? '\n\n补充要求：\n' + notes.join('\n') : '');
    const system = base.system.replace(
      '只输出成品内容，不输出解释、标题或代码块。',
      '给出 ' + n + ' 个不同方向的成品内容；每段只输出正文，不写编号、标题或解释，用单独一行“---”分隔。'
    );
    return { task: base.task, system, user, count: n };
  }

  function splitDrafts(text, count) {
    const raw = String(text == null ? '' : text).trim();
    if (!raw) return [];
    const max = Math.max(2, Math.min(4, Number(count) || 3));
    const dashed = raw.split(/\n\s*---+\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (dashed.length >= 2) return dashed.slice(0, max);
    const numbered = raw.split(/\n\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i)
      .map((s) => s.replace(/^\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i, '').trim()).filter(Boolean);
    if (numbered.length >= 2) return numbered.slice(0, max);
    return [raw];
  }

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
    TASKS, MAX_INPUT, QUOTES, QUOTE_PROFILES, SPRITE_SVG, SPRITE_ASSET, normalizeTask, cleanInput,
    buildPrompt, getPrompt, hasInput, buildVariantsPrompt, splitDrafts, dayKey, canQuote, markQuote, quoteFor
  };
});
