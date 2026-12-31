/* X-Helper · 疑似 AI 水军回复轻标记（零依赖纯本地启发式）
 * 对标 SuperX AI Shield，全程本地规则打分，零网络请求、不误伤长文认真回复。
 * 暴露：window.XAM.AiReplyShield.scoreReply(text, meta)
 */
(function (root) {
  'use strict';

  var EN_TEMPLATE_RE = /\b(great insight|spot on|couldn't agree more|well said|love this perspective|game[- ]changer|thanks for sharing|totally agree|this resonates|so true|very insightful|great thread|pure gold|needed to hear this|key takeaway)\b/i;
  var ZH_TEMPLATE_RE = /(很有启发|说得太好了|非常有道理|值得收藏|干货满满|感谢分享|学到了|太赞了|深有同感|一针见血|核心观点|受益匪浅|收藏慢慢看|说得很透彻)/;
  var CONTRAST_RE = /(不是.+而是|不仅.+而且|一方面.+另一方面|总之|总而言之|综上所述|it'?s not just .+ it'?s)/i;
  var AI_PUNCT_RE = /[—–]{1,}|[""]/g;
  var EMOJI_LEAD_RE = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]{1,3}\s+/u;

  /**
   * 评估一条回复的模板/AI 水军倾向。
   * @param {string} rawText 回复正文
   * @param {{authorHandle?:string, hasMedia?:boolean, repeatCount?:number}} [meta]
   * @returns {{score:number, level:'none'|'low'|'mid'|'high', label:string, reasons:string[]}}
   */
  function scoreReply(rawText, meta) {
    var text = String(rawText || '').trim();
    var m = meta || {};
    var score = 0;
    var reasons = [];

    if (!text) return { score: 0, level: 'none', label: '', reasons: [] };
    // 带图/视频的回复大概率是真人，直接降权
    if (m.hasMedia) score -= 20;

    if (EN_TEMPLATE_RE.test(text)) { score += 38; reasons.push('英文模板夸赞'); }
    if (ZH_TEMPLATE_RE.test(text)) { score += 32; reasons.push('中文模板夸赞'); }
    if (CONTRAST_RE.test(text)) { score += 22; reasons.push('典型 AI 转折句式'); }
    if (EMOJI_LEAD_RE.test(text) && text.length <= 60) { score += 12; reasons.push('表情开头短评'); }

    var punctHits = (text.match(AI_PUNCT_RE) || []).length;
    if (punctHits >= 2) { score += 14; reasons.push('AI 高频标点'); }

    // 极短空泛附和（不含问号、数字或具体名词线索）
    var hasSpecific = /\d|@|#|\?|？|http|https/.test(text);
    if (text.length >= 6 && text.length <= 28 && !hasSpecific && reasons.length > 0) {
      score += 18;
      reasons.push('短且无具体信息');
    }

    // 同一作者/评论区重复话术
    if (Number(m.repeatCount || 0) >= 2) {
      score += 30;
      reasons.push('同类话术重复');
    }

    score = Math.max(0, Math.min(100, score));
    var level = score >= 65 ? 'high' : score >= 40 ? 'mid' : score >= 25 ? 'low' : 'none';
    var label = level === 'high' ? '疑似AI水军' : level === 'mid' ? '偏模板回复' : '';
    return { score: score, level: level, label: label, reasons: reasons };
  }

  /** 为多条评论批量统计规范化复读次数 */
  function batchScore(items) {
    var counts = Object.create(null);
    var norms = items.map(function (it) {
      var n = String((it && it.text) || '').toLowerCase().replace(/[\s\p{P}]+/gu, '').slice(0, 24);
      if (n.length >= 4) counts[n] = (counts[n] || 0) + 1;
      return n;
    });
    return items.map(function (it, i) {
      var meta = Object.assign({}, it && it.meta, { repeatCount: norms[i] ? counts[norms[i]] : 0 });
      return scoreReply(it && it.text, meta);
    });
  }

  var api = { scoreReply: scoreReply, batchScore: batchScore };
  if (root) {
    root.XAM = root.XAM || {};
    root.XAM.AiReplyShield = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
