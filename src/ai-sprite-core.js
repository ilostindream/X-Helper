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

  // 角色形象（v1.9.219 自绘云朵版）：圆润云朵身形 + 小巫师帽 + 骑扫把 + 柔和渐变 + 腮红 +
  // 高光眼 + 小手 + 一颗小星 + 轻光晕，全部路径自写。inline SVG 零网络
  // 请求；同一生成器产出变体，变体只换配色（学者多一副眼镜）。
  let xhUid = 0;
  function xhMascot(o) {
    const id = 'xh' + (++xhUid);
    const c1 = o.c1, c2 = o.c2;
    return '<svg class="xh-mascot-svg ' + (o.cls || '') + '" viewBox="0 0 96 88" width="' + o.w + '" height="' + o.h + '" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<ellipse class="xh-halo" cx="48" cy="80" rx="22" ry="4.5" fill="' + c2 + '"/>' +
      '<g class="xh-body">' +
      '<g class="xh-broom"><path d="M14 78L72 62" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M72 62l14-6-3 8 8 1-9 4 3 7-8-6-6 5 1-9Z" fill="#d97706"/></g>' +
      '<path class="xh-arm-l" d="M26 54c-6-1-9-5-10-11" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M70 54c6-1 9-4 10-9" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>' +
      '<path fill="url(#' + id + 'b)" d="M30 68c-8 0-14-6-14-13 0-6 4-11 10-13 1-9 8-16 17-17 3-6 10-9 16-7 8 2 13 8 14 15 6 2 9 7 9 12 0 8-6 14-14 15-2 5-7 8-13 8Z"/>' +
      '<path class="xh-star" fill="#f5b301" d="M78 8l1.8 4.6L84.5 14l-4.7 1.4L78 20l-1.8-4.6L71.5 14l4.7-1.4Z"/>' +
      '<g class="xh-hat"><path d="M28 26c6-3 10-9 12-17 4 6 10 10 16 12-8 4-19 6-28 5Z" fill="#334155"/>' +
      '<ellipse cx="42" cy="27" rx="17" ry="4.5" fill="#1e293b" transform="rotate(-8 42 27)"/>' +
      '<path d="M33 23q9 3 18 1l1 4q-10 2-20-1Z" fill="#f5b301"/></g>' +
      '<ellipse cx="33" cy="52" rx="4.6" ry="2.8" fill="#fda4af" opacity=".65"/>' +
      '<ellipse cx="63" cy="52" rx="4.6" ry="2.8" fill="#fda4af" opacity=".65"/>' +
      '<g class="xh-eyes">' +
      '<ellipse cx="41" cy="44" rx="3.6" ry="4.8" fill="#172554"/><ellipse cx="55" cy="44" rx="3.6" ry="4.8" fill="#172554"/>' +
      '<circle cx="39.8" cy="42.2" r="1.3" fill="#fff"/><circle cx="53.8" cy="42.2" r="1.3" fill="#fff"/></g>' +
      (o.mouth || '<path d="M43.5 54q4.5 3.5 9 0" fill="none" stroke="#172554" stroke-width="2.6" stroke-linecap="round"/>') +
      (o.face || '') +
      '</g></svg>';
  }
  const XH_MAIN = { c1: '#7dd3fc', c2: '#1d9bf0' };
  const MASCOT_CLOUD_SVG = xhMascot(Object.assign({ w: 72, h: 66 }, XH_MAIN));
  const SCHOLAR_MASCOT_SVG = xhMascot(Object.assign({ w: 26, h: 24,
    face: '<circle cx="41" cy="44" r="8" fill="none" stroke="#0f172a" stroke-width="2.4"/>' +
      '<circle cx="55" cy="44" r="8" fill="none" stroke="#0f172a" stroke-width="2.4"/>' }, XH_MAIN));
  const VELOCITY_MASCOT_SVGS = {
    sprout: xhMascot({ w: 20, h: 18, c1: '#86efac', c2: '#22c55e', mouth: '<path d="M44 53.5q4 3 8 0" fill="none" stroke="#14532d" stroke-width="2.6" stroke-linecap="round"/>' }),
    surging: xhMascot({ w: 20, h: 18, c1: '#fdba74', c2: '#fb923c', mouth: '<ellipse cx="48" cy="55" rx="3.4" ry="4" fill="#7c2d12"/>' }),
    viral: xhMascot({ w: 20, h: 18, c1: '#fca5a5', c2: '#ef4444', mouth: '<path d="M42.5 53q5.5 5 11 0q-1 5-5.5 5t-5.5-5Z" fill="#7f1d1d"/>' })
  };
  const PRO_MASCOT_SVG = xhMascot({ w: 58, h: 54, c1: '#fde68a', c2: '#f59e0b', mouth: '<path d="M43 53.5q5 4.5 10 0" fill="none" stroke="#451a03" stroke-width="2.8" stroke-linecap="round"/>' });
  const PRO_MASCOT_MINI_SVG = xhMascot({ w: 20, h: 18, c1: '#fde68a', c2: '#f59e0b' });
  const SPRITE_ASSET = 'src/assets/ai-wizard.svg';
  const SPRITE_SVG = MASCOT_CLOUD_SVG;

  const velocitySvg = (v) => v >= 10000 ? VELOCITY_MASCOT_SVGS.viral : v >= 1000 ? VELOCITY_MASCOT_SVGS.surging : VELOCITY_MASCOT_SVGS.sprout;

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
    TASKS, MAX_INPUT, QUOTES, QUOTE_PROFILES, SPRITE_SVG, SPRITE_ASSET, MASCOT_CLOUD_SVG, SCHOLAR_MASCOT_SVG, VELOCITY_MASCOT_SVGS, PRO_MASCOT_SVG, PRO_MASCOT_MINI_SVG, velocitySvg, normalizeTask, cleanInput,
    buildPrompt, getPrompt, hasInput, buildVariantsPrompt, splitDrafts, dayKey, canQuote, markQuote, quoteFor
  };
});
