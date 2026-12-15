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

  // 角色形象（v1.9.224 自绘云朵家族）：同一圆润云朵身形换装出 13 个变体——
  // 主/Mini/学者/流速三档/Pro/Pro Mini/权益三件/AI 引擎三件，全部路径自写。
  // 主精灵：博士帽+常驻魔法棒、无扫把（与 13 变体取向一致）；施法态火花+光晕显现、棒挥动。
  let xhUid = 0;
  function xhMascot(o) {
    const id = 'xh' + (++xhUid);
    const c1 = o.c1, c2 = o.c2;
    const hat = o.hat === 'scholar'
      ? '<g class="xh-hat"><path d="M24 24l24-8 24 8-24 8Z" fill="#1e293b"/><path d="M36 29v8c0 3 24 3 24 0v-8l-12 4Z" fill="#334155"/><path d="M72 24v12" stroke="#f5b301" stroke-width="3" stroke-linecap="round"/><circle cx="72" cy="39" r="3.4" fill="#f5b301"/></g>'
      : o.hat === 'crown'
      ? '<g class="xh-hat"><path d="M32 24l4-12 8 8 4-13 4 13 8-8 4 12Z" fill="#f5b301" stroke="#d97706" stroke-width="1.6"/><circle cx="48" cy="19" r="2.6" fill="#ef4444"/></g>'
      : o.hat === 'none' ? ''
      : '<g class="xh-hat"><path d="M28 26c6-3 10-9 12-17 4 6 10 10 16 12-8 4-19 6-28 5Z" fill="#334155"/>' +
        '<ellipse cx="42" cy="27" rx="17" ry="4.5" fill="#1e293b" transform="rotate(-8 42 27)"/>' +
        '<path d="M33 23q9 3 18 1l1 4q-10 2-20-1Z" fill="#f5b301"/></g>';
    const top = o.top === 'sprout'
      ? '<g class="xh-top"><path d="M48 20c0-6 1-9 4-12" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/><path d="M52 8c5-4 11-3 13 1-4 4-10 4-13-1Z" fill="#22c55e"/><path d="M50 12c-5-4-11-3-13 1 4 4 10 4 13-1Z" fill="#4ade80"/></g>'
      : o.top === 'flame'
      ? '<path class="xh-top xh-flame" d="M48 4c3 6 9 8 8 15-1 6-5 8-8 8s-7-2-8-8c-1-7 5-9 8-15Z" fill="#f97316"/><path class="xh-flame" d="M48 13c2 3 4 4 3.6 7-.3 3-2 4-3.6 4s-3.3-1-3.6-4c-.4-3 1.6-4 3.6-7Z" fill="#facc15"/>'
      : '';
    const tail = o.tail === 'rocket'
      ? '<g class="xh-tail"><path d="M30 72c-6 4-12 5-18 4 3-5 8-8 14-9Z" fill="#f97316"/><path d="M28 71c-4 2-8 3-12 2 2-3 6-5 10-5Z" fill="#facc15"/></g>' : '';
    const eyes = o.eyes === 'closed'
      ? '<g class="xh-eyes-closed"><path d="M36 45q5 4 10 0M50 45q5 4 10 0" fill="none" stroke="#172554" stroke-width="3" stroke-linecap="round"/></g>'
      : o.eyes === 'goggles'
      ? '<g class="xh-eyes"><path d="M28 42h40" stroke="#7c2d12" stroke-width="4"/><circle cx="41" cy="44" r="8" fill="#bae6fd" stroke="#7c2d12" stroke-width="2.6"/><circle cx="55" cy="44" r="8" fill="#bae6fd" stroke="#7c2d12" stroke-width="2.6"/><circle cx="41" cy="44" r="2.6" fill="#172554"/><circle cx="55" cy="44" r="2.6" fill="#172554"/></g>'
      : o.eyes === 'shades'
      ? '<g class="xh-eyes"><path d="M31 40h34l-2 9c-.4 2-2 3-4 3h-6c-2 0-3-1-5-3-2 2-3 3-5 3h-6c-2 0-3.6-1-4-3Z" fill="#111827"/><path d="M31 40l-6-3M65 40l6-3" stroke="#111827" stroke-width="3" stroke-linecap="round"/></g>'
      : '<g class="xh-eyes"><ellipse cx="41" cy="44" rx="3.6" ry="4.8" fill="#172554"/><ellipse cx="55" cy="44" rx="3.6" ry="4.8" fill="#172554"/>' +
        '<circle cx="39.8" cy="42.2" r="1.3" fill="#fff"/><circle cx="53.8" cy="42.2" r="1.3" fill="#fff"/></g>';
    const prop = o.prop === 'sync'
      ? '<g class="xh-prop"><path d="M74 58a10 10 0 1 1-3-7" fill="none" stroke="#1d9bf0" stroke-width="4" stroke-linecap="round"/><path d="M71 44v8h-8" fill="none" stroke="#1d9bf0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>'
      : o.prop === 'wand'
      ? '<g class="xh-prop' + (o.cast ? ' xh-wand' : '') + '"><path d="M70 66L86 44" stroke="#92400e" stroke-width="4" stroke-linecap="round"/><path fill="#f5b301" d="M86 32l2.4 6 6.4.8-5 4 1.6 6.2-5.4-3.6-5.4 3.6 1.6-6.2-5-4 6.4-.8Z"/></g>'
      : o.prop === 'pack'
      ? '<g class="xh-prop"><rect x="66" y="52" width="22" height="17" rx="3" fill="#fff" stroke="#1d9bf0" stroke-width="2.6"/><path d="M66 58h22M77 52v17" stroke="#1d9bf0" stroke-width="2.2"/></g>'
      : o.prop === 'coin'
      ? '<g class="xh-prop"><circle cx="76" cy="62" r="9" fill="#fde68a" stroke="#d97706" stroke-width="2.6"/><path d="M76 56v12M72.5 59q3.5-2.4 7 0M72.5 65q3.5 2.4 7 0" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/></g>'
      : o.prop === 'grok'
      ? '<g class="xh-prop"><circle cx="76" cy="60" r="11" fill="#111827"/><path d="M69 53l14 14M83 53L69 67" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></g>'
      : o.prop === 'gear'
      ? '<g class="xh-prop"><circle cx="76" cy="60" r="6" fill="none" stroke="#475569" stroke-width="4"/><path d="M76 48v5M76 67v5M64 60h5M83 60h5M68 52l3.5 3.5M80.5 64.5L84 68M84 52l-3.5 3.5M71.5 64.5L68 68" stroke="#475569" stroke-width="3.4" stroke-linecap="round"/></g>'
      : '';
    const castGear = o.cast
      ? '<g class="xh-cast-gear">' +
        '<path class="xh-spark" fill="#f5b301" d="M90 20l2.2 5.6 5.8.7-4.6 3.7 1.5 5.7-4.9-3.3-4.9 3.3 1.5-5.7-4.6-3.7 5.8-.7Z"/>' +
        '<path class="xh-spark xh-spark2" fill="#38bdf8" d="M12 30l1.6 4 4.2.5-3.3 2.7 1 4.1-3.5-2.4-3.5 2.4 1-4.1-3.3-2.7 4.2-.5Z"/>' +
        '<path class="xh-spark xh-spark3" fill="#f472b6" d="M84 66l1.4 3.6 3.8.5-3 2.4.9 3.7-3.1-2.1-3.1 2.1.9-3.7-3-2.4 3.8-.5Z"/>' +
        '<circle class="xh-spark xh-spark4" cx="16" cy="62" r="3" fill="#f5b301"/></g>'
      : '';
    return '<svg class="xh-mascot-svg ' + (o.cls || '') + '" viewBox="0 0 96 88" width="' + o.w + '" height="' + o.h + '" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
      '<ellipse class="xh-halo" cx="48" cy="80" rx="22" ry="4.5" fill="' + c2 + '"/>' +
      '<g class="xh-body">' + tail +
      (o.broom === false ? '' : '<g class="xh-broom"><path d="M14 78L72 62" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M72 62l14-6-3 8 8 1-9 4 3 7-8-6-6 5 1-9Z" fill="#d97706"/></g>') +
      (o.arms === false ? '' :
        '<path class="xh-arm-l" d="M26 54c-6-1-9-5-10-11" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>' +
        '<path class="xh-arm-r" d="M70 54c6-1 9-4 10-9" fill="none" stroke="' + c2 + '" stroke-width="7" stroke-linecap="round"/>') +
      '<path fill="url(#' + id + 'b)" d="M30 68c-8 0-14-6-14-13 0-6 4-11 10-13 1-9 8-16 17-17 3-6 10-9 16-7 8 2 13 8 14 15 6 2 9 7 9 12 0 8-6 14-14 15-2 5-7 8-13 8Z"/>' +
      '<path class="xh-star" fill="#f5b301" d="M78 8l1.8 4.6L84.5 14l-4.7 1.4L78 20l-1.8-4.6L71.5 14l4.7-1.4Z"/>' +
      hat + top +
      '<ellipse cx="33" cy="52" rx="4.6" ry="2.8" fill="#fda4af" opacity=".65"/>' +
      '<ellipse cx="63" cy="52" rx="4.6" ry="2.8" fill="#fda4af" opacity=".65"/>' +
      eyes +
      (o.mouth || '<path d="M43.5 54q4.5 3.5 9 0" fill="none" stroke="#172554" stroke-width="2.6" stroke-linecap="round"/>') +
      (o.face || '') + prop + castGear +
      '</g></svg>';
  }
  const XH_MAIN = { c1: '#7dd3fc', c2: '#1d9bf0' };
  const MASCOT_CLOUD_SVG = xhMascot(Object.assign({ w: 72, h: 66, hat: 'scholar', broom: false, prop: 'wand', cast: true }, XH_MAIN));
  const MASCOT_MINI_SVG = xhMascot(Object.assign({ w: 24, h: 22, hat: 'none', broom: false, arms: false }, XH_MAIN));
  const SCHOLAR_MASCOT_SVG = xhMascot(Object.assign({ w: 26, h: 24, hat: 'scholar', broom: false,
    face: '<circle cx="41" cy="44" r="8" fill="none" stroke="#0f172a" stroke-width="2.4"/>' +
      '<circle cx="55" cy="44" r="8" fill="none" stroke="#0f172a" stroke-width="2.4"/>' }, XH_MAIN));
  const VELOCITY_MASCOT_SVGS = {
    sprout: xhMascot({ w: 20, h: 18, hat: 'none', broom: false, top: 'sprout', c1: '#86efac', c2: '#22c55e', mouth: '<path d="M44 53.5q4 3 8 0" fill="none" stroke="#14532d" stroke-width="2.6" stroke-linecap="round"/>' }),
    surging: xhMascot({ w: 20, h: 18, hat: 'none', broom: false, tail: 'rocket', eyes: 'goggles', c1: '#fdba74', c2: '#fb923c', mouth: '<ellipse cx="48" cy="55" rx="3.4" ry="4" fill="#7c2d12"/>' }),
    viral: xhMascot({ w: 20, h: 18, hat: 'none', broom: false, top: 'flame', eyes: 'shades', c1: '#fca5a5', c2: '#ef4444', mouth: '<path d="M42.5 53q5.5 5 11 0q-1 5-5.5 5t-5.5-5Z" fill="#7f1d1d"/>' })
  };
  const PRO_MASCOT_SVG = xhMascot({ w: 58, h: 54, hat: 'crown', broom: false, prop: 'coin', c1: '#fde68a', c2: '#f59e0b',
    face: '<circle cx="55" cy="44" r="8.5" fill="none" stroke="#b45309" stroke-width="2.4"/><path d="M60 51q3 8-1 14" fill="none" stroke="#b45309" stroke-width="1.8"/>',
    mouth: '<path d="M43 53.5q5 4.5 10 0" fill="none" stroke="#451a03" stroke-width="2.8" stroke-linecap="round"/>' });
  const PRO_MASCOT_MINI_SVG = xhMascot({ w: 20, h: 18, hat: 'crown', broom: false, c1: '#fde68a', c2: '#f59e0b' });
  const PERK_MASCOT_SVGS = {
    sync: xhMascot(Object.assign({ w: 40, h: 37, hat: 'none', broom: false, prop: 'sync' }, XH_MAIN)),
    wand: xhMascot(Object.assign({ w: 40, h: 37, hat: 'none', broom: false, prop: 'wand' }, XH_MAIN)),
    pack: xhMascot(Object.assign({ w: 40, h: 37, hat: 'none', broom: false, prop: 'pack' }, XH_MAIN))
  };
  const ENGINE_MASCOT_SVGS = {
    grok: xhMascot(Object.assign({ w: 40, h: 37, hat: 'none', broom: false, eyes: 'closed', prop: 'grok' }, XH_MAIN)),
    pro: xhMascot({ w: 40, h: 37, hat: 'crown', broom: false, prop: 'coin', c1: '#fde68a', c2: '#f59e0b' }),
    custom: xhMascot(Object.assign({ w: 40, h: 37, hat: 'none', broom: false, prop: 'gear' }, XH_MAIN))
  };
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
      reply: '草拟一条克制、自然、像真人聊天的回复；不承诺、不夸大、不替用户表态。视角：站在用户（我方）这边，只接眼前这条外层内容，引用帖/原帖仅作背景、不要对着引用帖作者说话。禁止 CTA（不引导关注/点赞/转发），不硬凑追问，emoji 至多一个。感谢类一句真心感谢即可；提问真好奇才问。只输出回复正文。',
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
    const _T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text;
    const _clean = (x) => _T && _T.sanitizeDraft ? _T.sanitizeDraft(x) : String(x||'').trim();
    const raw = _clean(text);
    if (!raw) return [];
    const max = Math.max(2, Math.min(4, Number(count) || 3));
    const dashed = raw.split(/\n\s*---+\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (dashed.length >= 2) return dashed.map(_clean).filter(Boolean).slice(0, max);
    const numbered = raw.split(/\n\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i)
      .map((s) => s.replace(/^\s*(?:[1-9][\.、)]|方向\s*[1-9]\s*[:：·]?)\s*/i, '').trim()).filter(Boolean);
    if (numbered.length >= 2) return numbered.map(_clean).filter(Boolean).slice(0, max);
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
    TASKS, MAX_INPUT, QUOTES, QUOTE_PROFILES, SPRITE_SVG, SPRITE_ASSET, MASCOT_CLOUD_SVG, MASCOT_MINI_SVG, SCHOLAR_MASCOT_SVG, VELOCITY_MASCOT_SVGS, PRO_MASCOT_SVG, PRO_MASCOT_MINI_SVG, PERK_MASCOT_SVGS, ENGINE_MASCOT_SVGS, velocitySvg, normalizeTask, cleanInput,
    buildPrompt, getPrompt, hasInput, buildVariantsPrompt, splitDrafts, dayKey, canQuote, markQuote, quoteFor
  };
});
