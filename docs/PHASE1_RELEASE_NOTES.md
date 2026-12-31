# X-Helper Phase 1 Hardening (`feat/phase1-hardening`)

## What Changed
1. **Permissions & privacy (`ada37d1`)**:
   - Removed wildcard `"https://*/*"` from `manifest.json` `optional_host_permissions` (all explicit AI provider domains and localhost remain).
   - Changed `src/settings.js` `autoSync` default from `true` to `false` (strictly local-first on fresh install).
2. **Icons & brand consistency (`ada37d1`, `33e81e5`, Batch 3)**:
   - Replaced all 57 `IC` icons in `src/workbench.js` with unified `24×24`, `stroke-width="1.9"` rounded linear SVGs.
   - Extracted 2 inline `<svg>` strings out of `src/i18n-en.json` and `src/i18n-ja.json` (lines ~1049–1050) into `src/content.js:5271-5272`.
   - Normalized remaining cross-file `24×24` inline SVG stroke widths to `1.9` and upgraded `PHOTO_CHECK_SVG` / return arrow to `24×24`.
   - Cleaned stale `"X助手"`, `"Five skins"`, and `"用蓝V小精灵帮我评价"` display strings.
3. **De-XGuru feature rename (`33e81e5`)**:
   - Synchronized UI strings and `i18n-en/ja.json` keys for all 8 agreed names (`作者主页洞察→主页近况卡`, `蓝V洞察→蓝V起号建议`, `创作者收益洞察→收益拆解`, `Top 帖子洞察→高赞帖复盘`, `时间线情报卡→推文热度标`, `推流雷达→动态速览`, `关系梳理→互关清理`, `爆帖灵感→选题参考`).
   - Settings page grouping (`src/options.html`) was intentionally left untouched pending review.

## Before Store Packaging / Merge
- Run `node --test` locally on the test suite (Node was unavailable in the editing sandbox).
- Verify any test asserting old Chinese labels or `autoSync: true` / `"https://*/*"` is updated to match the new contract.
- **Strip `"key"` from `manifest.json`** in the release zip before uploading to Chrome Web Store / Edge Add-ons (kept locally during dev to preserve extension ID).
