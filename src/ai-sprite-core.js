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

  // 原创蓝色骑扫把小精灵：几何造型与渐变均为本项目自绘。
  const SPRITE_SVG = '<svg viewBox="0 0 72 72" aria-hidden="true" focusable="false">' +
    '<defs><linearGradient id="xamSpriteBody" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#7dd3fc"/><stop offset=".55" stop-color="#38bdf8"/><stop offset="1" stop-color="#2563eb"/>' +
    '</linearGradient></defs>' +
    '<path d="M16 51 52 22" stroke="#a16207" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M14 49 12 63 32 53z" fill="#d97706"/>' +
    '<path d="M11 60c9-6 18-5 27 2-11 6-20 6-27-2z" fill="#fbbf24"/>' +
    '<path d="M27 28c-8 1-13 7-12 15 1 9 10 14 19 12 10-2 15-10 13-19-2-8-10-10-20-8z" fill="url(#xamSpriteBody)"/>' +
    '<path d="M20 44c5-4 11-3 16 2" fill="none" stroke="#e0f2fe" stroke-width="3" stroke-linecap="round" opacity=".9"/>' +
    '<circle cx="29" cy="37" r="4.2" fill="#fff"/><circle cx="30" cy="37" r="2.1" fill="#0f172a"/>' +
    '<path d="M23 31c3-5 9-6 13-2" fill="none" stroke="#1d4ed8" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M31 25l4-7 4 8" fill="#60a5fa"/><circle cx="35" cy="17" r="3" fill="#fde68a"/>' +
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

  return { TASKS, MAX_INPUT, SPRITE_SVG, normalizeTask, cleanInput, buildPrompt, getPrompt, hasInput };
});
