/* 草稿多图纯核：选中集维护（上限 4 张，picture 恒为选中末张）、
 * 素材链接解析与取图、生图通道可用性判定、下载文件名序号。
 * picturePrompt 已删（S3-15 生图不接）；文件名 X-Helper-N.ext 防重名。 */
(function (root) {
  'use strict';
  const MAX_DRAFT_PHOTOS = 4;
  const capG = (s, n) => { const T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇，slice 劈 emoji/ZWJ 留 � // 偏离原版：封顶口径
  let draftPhotoSeq = 0;
  function selectedDraftPhotos(media) {
    if (!media || typeof media !== 'object') return [];
    if (Array.isArray(media.pictures)) return media.pictures.filter(Boolean);
    return media.picture ? [media.picture] : [];
  }
  function syncDraftPhotoSelection(media, selected) {
    if (!media || typeof media !== 'object') return media;
    media.pictures = Array.isArray(selected) ? selected.slice() : [];
    media.picture = media.pictures.length ? media.pictures[media.pictures.length - 1] : null;
    return media;
  }
  function changeDraftPhoto(media, action, index) {
    if (!media || typeof media !== 'object') return { changed: false, limitReached: false };
    const photos = Array.isArray(media.photos) ? media.photos : (media.photos = []);
    const selected = selectedDraftPhotos(media);
    if (action === 'clear') {
      const changed = selected.length > 0;
      syncDraftPhotoSelection(media, []);
      return { changed, limitReached: false };
    }
    const item = photos[index];
    if (!item) return { changed: false, limitReached: false };
    if (action === 'remove') {
      const next = selected.filter((p) => p !== item);
      photos.splice(index, 1);
      if (item.url && typeof URL !== 'undefined' && URL.revokeObjectURL
        && String(item.url).indexOf('blob:') === 0) {
        try { URL.revokeObjectURL(item.url); } catch (e) {}
      }
      syncDraftPhotoSelection(media, next);
      return { changed: true, limitReached: false };
    }
    if (action === 'select') {
      const at = selected.indexOf(item);
      if (at >= 0) {
        selected.splice(at, 1);
        syncDraftPhotoSelection(media, selected);
        return { changed: true, selected: false, limitReached: false };
      }
      if (selected.length >= MAX_DRAFT_PHOTOS) {
        syncDraftPhotoSelection(media, selected);
        return { changed: false, limitReached: true };
      }
      selected.push(item);
      syncDraftPhotoSelection(media, selected);
      return { changed: true, selected: true, limitReached: false };
    }
    return { changed: false, limitReached: false };
  }
  function addGeneratedDraftPhoto(media, item) {
    if (!media || typeof media !== 'object' || !item) return { changed: false, selected: false, limitReached: false };
    const photos = Array.isArray(media.photos) ? media.photos : (media.photos = []);
    photos.unshift(item);
    const selected = selectedDraftPhotos(media);
    if (selected.length >= MAX_DRAFT_PHOTOS) {
      syncDraftPhotoSelection(media, selected);
      return { changed: true, selected: false, limitReached: true };
    }
    selected.push(item);
    syncDraftPhotoSelection(media, selected);
    return { changed: true, selected: true, limitReached: false };
  }
  /* 素材回答逐行形如「x.com/handle/status/id | 摘要」：markdown 链接
   * 先展开成裸链再匹配；按帖子 id 去重（后行覆盖前行）、摘要封顶
   * 140 字素、最多收 3 条。取图时图谱作者须与链接 handle 一致，
   * 对不上宁可不给图，防止串帖配图。 */
  const MATERIAL_LINE_RE = /^\s*(?:[-*] |\d+[.)] )?https:\/\/x\.com\/([a-zA-Z0-9_]{1,15})\/status\/(\d{5,22})(?:\/photo\/\d+)?(?:\?[^\s|]*)?\s*\|\s*(.+)$/;
  const MATERIAL_CAP = 3;
  function parseMaterialLinks(answer) {
    const byId = new Map();
    for (const rawLine of String(answer || '').split('\n')) {
      const line = rawLine.replace(/\[[^\]]*\]\((https:\/\/x\.com\/[^)]+)\)/g, '$1');
      const hit = MATERIAL_LINE_RE.exec(line);
      const summary = hit ? hit[3].trim() : '';
      if (!summary) continue;
      byId.set(hit[2], {
        url: 'https://x.com/' + hit[1] + '/status/' + hit[2],
        summary: capG(summary, 140),
      });
      if (byId.size >= MATERIAL_CAP) break;
    }
    return [...byId.values()];
  }
  function materialPhotos(source, graph) {
    const hit = /^https:\/\/x\.com\/(\w+)\/status\/(\d+)$/.exec(String((source && source.url) || ''));
    if (!hit || !graph || typeof graph.get !== 'function') return [];
    const post = graph.get(hit[2]);
    const author = post && post.authorHandle ? String(post.authorHandle).toLowerCase() : '';
    if (!author || author !== hit[1].toLowerCase()) return [];
    return post.photos || [];
  }
  /* 生图通道判定：走 Grok 时，额度见底且未到重置时刻、或仍在封锁
   * 期内，都算受限；云端生图是否可用由调用方注入的探针决定。 */
  function imageOptions(settings, quota, blockedUntil, now, hasCloudImage) {
    const s = settings || {};
    const ts = Number.isFinite(now) ? now : Date.now();
    const grok = !s.aiProvider || s.aiProvider === 'x-grok';
    const quotaDry = !!quota && quota.remainingPct === 0
      && !(quota.resetAtMs && quota.resetAtMs <= ts);
    const limited = grok && (quotaDry || blockedUntil > ts);
    const cloud = typeof hasCloudImage === 'function'
      ? Boolean(hasCloudImage(s, grok, limited)) : false;
    return { grok, limited, cloud };
  }
  function nextDraftPhotoName(ext) {
    const clean = String(ext || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
    return 'X-Helper-' + (++draftPhotoSeq) + '.' + clean;
  }
  function shareMediaTimeoutMs(count) {
    return Math.max(12000, (Number(count) || 0) * 6000);
  }
  const api = {
    MAX_DRAFT_PHOTOS, selectedDraftPhotos, syncDraftPhotoSelection,
    changeDraftPhoto, addGeneratedDraftPhoto, nextDraftPhotoName, shareMediaTimeoutMs,
    parseMaterialLinks, materialPhotos, imageOptions,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.DraftPhotoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
