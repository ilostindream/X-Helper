/* 草稿多图 core（照搬 XGuru 商店版 0.1.26 src/core/copilot.js
 * draft photo 段 3188-3280）：
 * MAX_DRAFT_PHOTOS=4、selectedDraftPhotos/syncDraftPhotoSelection/
 * changeDraftPhoto/addGeneratedDraftPhoto/parseMaterialLinks/
 * materialPhotos/imageOptions/picturePrompt 语义原样。文件名序号防重名，
 * 品牌适配 X-Helper-N.ext（原版 XGuru-N.ext）。 */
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
  // 商店版 core/copilot.js:3188-3205 parseMaterialLinks/materialPhotos：
  // 素材回答逐行「x.com/handle/status/id | 摘要」，markdown 链接先展开，
  // id 去重（Map 后写覆盖）、摘要截 140、最多 3 条；取图须作者与链接一致。
  function parseMaterialLinks(answer) {
    const links = new Map();
    for (const line of String(answer || '').split('\n')) {
      const normalized = line.replace(/\[[^\]]*\]\((https:\/\/x\.com\/[^)]+)\)/g, '$1');
      const match = normalized.match(/^\s*(?:[-*] |\d+[.)] )?https:\/\/x\.com\/([a-zA-Z0-9_]{1,15})\/status\/(\d{5,22})(?:\/photo\/\d+)?(?:\?[^\s|]*)?\s*\|\s*(.+)$/);
      if (!match || !match[3].trim()) continue;
      links.set(match[2], { url: 'https://x.com/' + match[1] + '/status/' + match[2], summary: capG(match[3].trim(), 140) });
      if (links.size === 3) break;
    }
    return Array.from(links.values());
  }
  function materialPhotos(source, graph) {
    const m = String((source && source.url) || '').match(/^https:\/\/x\.com\/(\w+)\/status\/(\d+)$/) || [];
    const post = graph && typeof graph.get === 'function' ? graph.get(m[2]) : null;
    if (!post || !post.authorHandle || post.authorHandle.toLowerCase() !== String(m[1] || '').toLowerCase()) return [];
    return post.photos || [];
  }
  // 商店版 core/copilot.js:3268-3280 imageOptions/picturePrompt：Grok 额度
  // 耗尽（remainingPct=0 且未到重置）或封锁期内 limited；cloud 由调用方
  // hasCloudImage(settings,grok,limited) 注入（原版 root.XP.mediaHooks）。
  // 配图 prompt 正文截 2300、整体 JSON 截 3600，只借选中素材摘要。
  function imageOptions(settings, quota, blockedUntil, now, hasCloudImage) {
    const s = settings || {};
    const ts = Number.isFinite(now) ? now : Date.now();
    const grok = !s.aiProvider || s.aiProvider === 'x-grok';
    const empty = !!quota && quota.remainingPct === 0 && (!quota.resetAtMs || quota.resetAtMs > ts);
    const limited = grok && (empty || blockedUntil > ts);
    const cloud = typeof hasCloudImage === 'function' ? Boolean(hasCloudImage(s, grok, limited)) : false;
    return { grok, limited, cloud };
  }
  function picturePrompt(text, sources) {
    const notes = (Array.isArray(sources) ? sources : []).filter((s) => s && s.selected).map((s) => s.summary);
    return 'Create one original square editorial illustration for this X post. Use the following data as subject matter only. No text, logos, screenshots or copied artwork.\n' +
      JSON.stringify({ post: String(text || '').slice(0, 2300), visualInspiration: notes }).slice(0, 3600);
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
    parseMaterialLinks, materialPhotos, imageOptions, picturePrompt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.DraftPhotoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
