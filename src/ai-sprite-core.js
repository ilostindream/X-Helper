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

  // 角色形象（v1.9.218 自有设计「星尘信使」）：墨滴身形 + 月牙触角 + 半透明翅膀
  // + 星羽笔 + 围巾，全部路径与动画自写。inline SVG 零网络请求；同一生成器
  // 产出主形象与学者/流速/Pro 变体，保证家族一致。动画在 ai-sprite-front.css。
  let xhUid = 0;
  function xhStar(cx, cy, r, fill, cls) {
    const q = (r * 0.22).toFixed(1);
    return '<path class="' + cls + '" fill="' + fill + '" d="M' + cx + ' ' + (cy - r) +
      'Q' + (cx + q) + ' ' + (cy - q) + ' ' + (cx + r) + ' ' + cy +
      'Q' + (cx + q) + ' ' + (cy + q) + ' ' + cx + ' ' + (cy + r) +
      'Q' + (cx - q) + ' ' + (cy + q) + ' ' + (cx - r) + ' ' + cy +
      'Q' + (cx - q) + ' ' + (cy - q) + ' ' + cx + ' ' + (cy - r) + 'Z"/>';
  }
  function xhMascot(o) {
    const id = 'xh' + (++xhUid);
    const c1 = o.c1, c2 = o.c2, c3 = o.c3, ink = o.ink || '#172554';
    return '<svg class="xh-mascot-svg ' + (o.cls || '') + '" viewBox="0 0 96 88" width="' + o.w + '" height="' + o.h + '" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0.7" y2="1">' +
      '<stop offset="0" stop-color="' + c1 + '"/><stop offset=".55" stop-color="' + c2 + '"/><stop offset="1" stop-color="' + c3 + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'g" cx=".5" cy=".5" r=".5">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity=".85"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + id + 'w" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#e0f2fe" stop-opacity=".95"/><stop offset="1" stop-color="#a5b4fc" stop-opacity=".45"/></linearGradient>' +
      '</defs>' +
      '<ellipse class="xh-aura" cx="48" cy="79" rx="24" ry="5" fill="' + c2 + '"/>' +
      '<g class="xh-sparks">' + xhStar(14, 16, 6, '#fbbf24', 'xh-sp sp1') + xhStar(84, 12, 5, '#c084fc', 'xh-sp sp2') +
      xhStar(88, 36, 4, '#38bdf8', 'xh-sp sp3') + xhStar(8, 42, 4, '#fbbf24', 'xh-sp sp4') + '</g>' +
      (o.prop || '') +
      '<g class="xh-body">' +
      // 翅膀（身后，悬停/施法扇动）
      '<path class="xh-wing xh-wing-l" fill="url(#' + id + 'w)" d="M30 44C16 34 8 36 6 44c6 2 9 6 10 11 4-5 9-8 15-9Z"/>' +
      '<path class="xh-wing xh-wing-r" fill="url(#' + id + 'w)" d="M66 44c14-10 22-8 24 0-6 2-9 6-10 11-4-5-9-8-15-9Z"/>' +
      // 墨滴身形：头顶小尖角 + 圆润下摆
      '<path fill="url(#' + id + 'b)" d="M48 14c3 5 8 7 12 11 9 8 13 18 11 29-2 13-12 21-23 21S27 67 25 54c-2-11 2-21 11-29 4-4 9-6 12-11Z"/>' +
      '<ellipse cx="38" cy="34" rx="12" ry="16" fill="url(#' + id + 'g)" opacity=".55" transform="rotate(-18 38 34)"/>' +
      // 月牙触角
      '<path class="xh-antenna" d="M48 15c1-6 5-10 11-11-3 3-4 7-3 11" fill="none" stroke="' + c3 + '" stroke-width="3" stroke-linecap="round"/>' +
      xhStar(61, 6, 5.5, '#fbbf24', 'xh-star') +
      // 围巾
      '<path d="M32 58q16 8 32 0l-2 7q-14 6-28 0Z" fill="' + (o.scarf || '#f472b6') + '"/>' +
      '<path class="xh-scarf-tail" d="M60 63l8 9-6 2-6-7Z" fill="' + (o.scarf || '#f472b6') + '" opacity=".85"/>' +
      // 腮红与眼睛（高光 + 眨眼）
      '<ellipse cx="33" cy="52" rx="5.5" ry="3.4" fill="#fda4af" opacity=".75"/>' +
      '<ellipse cx="63" cy="52" rx="5.5" ry="3.4" fill="#fda4af" opacity=".75"/>' +
      '<g class="xh-eyes">' +
      '<ellipse cx="40" cy="43" rx="4.6" ry="6.4" fill="' + ink + '"/><ellipse cx="56" cy="43" rx="4.6" ry="6.4" fill="' + ink + '"/>' +
      '<circle cx="38.4" cy="40.4" r="1.7" fill="#fff"/><circle cx="54.4" cy="40.4" r="1.7" fill="#fff"/>' +
      '<circle cx="41.6" cy="46" r=".9" fill="#bae6fd"/><circle cx="57.6" cy="46" r=".9" fill="#bae6fd"/></g>' +
      '<path d="M43.5 53.5q4.5 4 9 0" fill="none" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"/>' +
      // 左手挥手 / 右手握星羽笔
      '<path class="xh-arm-l" d="M27 56c-6-1-10-6-10-12" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>' +
      '<g class="xh-arm-r"><path d="M69 56c6 0 10-3 12-8" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>' +
      '<g class="xh-wand"><path d="M80 50L90 28" stroke="#f59e0b" stroke-width="3.4" stroke-linecap="round"/>' +
      xhStar(91, 24, 6, '#fde047', 'xh-wand-star') + '</g></g>' +
      // 小脚
      '<ellipse cx="39" cy="76" rx="7" ry="3.6" fill="' + c3 + '"/><ellipse cx="57" cy="76" rx="7" ry="3.6" fill="' + c3 + '"/>' +
      (o.face || '') +
      '</g></svg>';
  }
  const XH_MAIN = { c1: '#7dd3fc', c2: '#38bdf8', c3: '#6366f1' };
  const MASCOT_CLOUD_SVG = xhMascot(Object.assign({ w: 72, h: 66 }, XH_MAIN));
  const SCHOLAR_MASCOT_SVG = xhMascot(Object.assign({ w: 26, h: 24, scarf: '#34d399',
    face: '<circle cx="40" cy="43" r="8.6" fill="#e0f2fe" fill-opacity=".25" stroke="#0f172a" stroke-width="2.4"/>' +
      '<circle cx="56" cy="43" r="8.6" fill="#e0f2fe" fill-opacity=".25" stroke="#0f172a" stroke-width="2.4"/>' +
      '<path d="M48.6 43h-1.2" stroke="#0f172a" stroke-width="2.4"/>',
    prop: '<path d="M34 82q14-6 28 0v-9q-14-6-28 0Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.6"/><path d="M48 73v9" stroke="#d97706" stroke-width="1.4"/>' }, XH_MAIN));
  const VELOCITY_MASCOT_SVGS = {
    sprout: xhMascot({ w: 20, h: 18, c1: '#bbf7d0', c2: '#4ade80', c3: '#16a34a', scarf: '#fbbf24', ink: '#14532d',
      prop: '<path d="M48 12V4M48 8c-5-6-13-6-15-1 3 4 10 5 15 1Zm0 0c5-6 13-6 15-1-3 4-10 5-15 1Z" fill="#86efac" stroke="#16a34a" stroke-width="2"/>' }),
    surging: xhMascot({ w: 20, h: 18, c1: '#fecaca', c2: '#f87171', c3: '#dc2626', scarf: '#38bdf8', ink: '#450a0a',
      prop: '<path class="xh-jet" d="M24 62c-9 3-16 10-17 20 9-1 17-6 21-14Z" fill="#f97316"/><path class="xh-jet" d="M24 65c-6 2-11 7-12 13 6-1 12-4 15-10Z" fill="#fde047"/>' }),
    viral: xhMascot({ w: 20, h: 18, c1: '#fed7aa', c2: '#fb923c', c3: '#ea580c', scarf: '#fde047', ink: '#431407',
      prop: '<path class="xh-flame" d="M48 0c6 6 9 11 6 17 3-2 5-5 6-8 5 5 7 11 4 17-7-4-25-4-32 0-3-6 0-13 6-17 0 3 1 5 3 7-1-6 2-11 7-16Z" fill="#f97316"/>' })
  };
  const PRO_MASCOT_SVG = xhMascot({ w: 58, h: 54, c1: '#fde68a', c2: '#fbbf24', c3: '#d97706', scarf: '#6366f1', ink: '#451a03',
    prop: '<path d="M34 16l-3-11 9 6 8-9 8 9 9-6-3 11Z" fill="#fde047" stroke="#b45309" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<circle cx="76" cy="70" r="10" fill="#fde047" stroke="#92400e" stroke-width="2"/>' +
      '<path d="M76 64v12M79 67c0-1.4-1.3-2.2-3-2.2s-3 .8-3 2.2c0 1.4 1.3 2 3 2.5 1.7.5 3 1.1 3 2.6 0 1.4-1.3 2.3-3 2.3s-3-.9-3-2.3" fill="none" stroke="#92400e" stroke-width="1.7" stroke-linecap="round"/>' });
  const PRO_MASCOT_MINI_SVG = xhMascot({ w: 20, h: 18, c1: '#fde68a', c2: '#fbbf24', c3: '#d97706', scarf: '#6366f1', ink: '#451a03',
    prop: '<path d="M34 16l-3-11 9 6 8-9 8 9 9-6-3 11Z" fill="#fde047" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>' });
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
