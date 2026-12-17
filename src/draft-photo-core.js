/* 草稿多图 core（照搬 XGuru 0.1.24 src/core/copilot.js draft photo 段）：
 * MAX_DRAFT_PHOTOS=4、selectedDraftPhotos/syncDraftPhotoSelection/
 * changeDraftPhoto/addGeneratedDraftPhoto 语义原样。文件名序号防重名，
 * 品牌适配 X-Helper-N.ext（原版 XGuru-N.ext）。 */
(function (root) {
  'use strict';
  const MAX_DRAFT_PHOTOS = 4;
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
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.DraftPhotoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
