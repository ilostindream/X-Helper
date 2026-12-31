/* X-Helper · Pre-post lint & 48h duplicate-topic detector (zero deps, local-only) */
(function (root) {
  'use strict';

  const BANNED_PUNCT = [
    { re: /、/g, label: '顿号「、」', level: 'warn' },
    { re: /[:：]/g, label: '冒号', level: 'warn' },
    { re: /[—–]{1,2}/g, label: '破折号', level: 'warn' },
    { re: /[“”‘’]/g, label: '中文弯引号', level: 'info' },
  ];

  const URL_RE = /https?:\/\/\S+/gi;
  const STOP_TOKENS = new Set(['的', '了', '和', '是', '在', '有', '就', '不', '也', '都', '还', '很', '把', '被', '给', '让', '到', '说', '看', '用', '会', '能', '要', '这', '那', '我', '你', '他', '她', '它', '们']);

  function extractKeywords(text) {
    const clean = String(text || '').replace(URL_RE, ' ').toLowerCase();
    const eng = clean.match(/[a-z0-9][a-z0-9._-]{2,}/g) || [];
    const zhRuns = clean.match(/[\u4e00-\u9fff]{2,}/g) || [];
    const bigrams = [];
    for (const run of zhRuns) {
      for (let i = 0; i < run.length - 1; i++) {
        const bg = run.slice(i, i + 2);
        if (!STOP_TOKENS.has(bg[0]) || !STOP_TOKENS.has(bg[1])) bigrams.push(bg);
      }
    }
    return new Set(eng.concat(bigrams));
  }

  function similarity(aText, bText) {
    const a = extractKeywords(aText);
    const b = extractKeywords(bText);
    if (!a.size || !b.size) return 0;
    let inter = 0;
    for (const tok of a) if (b.has(tok)) inter++;
    return inter / Math.min(a.size, b.size);
  }

  function findRecentDuplicates(draftText, recentPosts, opts) {
    const hours = (opts && opts.windowHours) || 48;
    const minScore = (opts && opts.threshold) || 0.42;
    const cutoff = ((opts && opts.now) || Date.now()) - hours * 3600 * 1000;
    const hits = [];
    for (const post of (recentPosts || [])) {
      const ts = Number(post.ts || post.createdAt || 0);
      if (ts && ts < cutoff) continue;
      const score = similarity(draftText, post.text || '');
      if (score >= minScore) {
        hits.push({
          id: post.id || '',
          text: String(post.text || '').slice(0, 60),
          views: Number(post.views || 0),
          score: Math.round(score * 100) / 100,
          ts,
        });
      }
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 3);
  }

  function lintDraft(text, opts) {
    const raw = String(text || '');
    const issues = [];
    const noUrl = raw.replace(URL_RE, '');
    const zhCount = (noUrl.match(/[\u4e00-\u9fff]/g) || []).length;
    const paras = raw.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

    // Punctuation check
    for (const rule of BANNED_PUNCT) {
      const m = noUrl.match(rule.re);
      if (m && m.length) {
        issues.push({ code: 'punct', level: rule.level, message: rule.label + ' ×' + m.length });
      }
    }

    // External URL reach penalty warning
    const urls = raw.match(URL_RE) || [];
    if (urls.length) {
      issues.push({ code: 'external_url', level: 'warn', message: '主帖含外链（可能降权，建议挪首评）' });
    }

    // 3-paragraph AI template rhythm check
    if (paras.length === 3) {
      const lens = paras.map((p) => p.length);
      const maxL = Math.max.apply(null, lens);
      const minL = Math.min.apply(null, lens);
      if (minL > 20 && maxL / minL < 1.35) {
        issues.push({ code: 'ai_three_para', level: 'info', message: '三段长度过于均匀（易显 AI 模板味）' });
      }
    }

    // 48h duplicate-topic check
    const duplicates = findRecentDuplicates(raw, (opts && opts.recentPosts) || [], opts);
    if (duplicates.length) {
      issues.push({
        code: 'duplicate_48h',
        level: 'warn',
        message: '与近 48h 已发帖高度相似（最高重合 ' + Math.round(duplicates[0].score * 100) + '%）',
        matches: duplicates,
      });
    }

    return {
      ok: !issues.some((x) => x.level === 'warn'),
      chars: raw.length,
      zhChars: zhCount,
      paragraphs: paras.length,
      hasExternalUrl: urls.length > 0,
      issues,
      duplicates,
    };
  }

  const api = { lintDraft, findRecentDuplicates, similarity, extractKeywords };
  root.XAM = root.XAM || {};
  root.XAM.composerLint = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
