'use strict';
/* 第三十八轮 D 区（主面板）对齐商店版 0.1.26：只改 src/workbench.js、
 * src/share-poster.js、src/benchmarks-ui.js。
 * 出处：原版 core/reply-guard.js:16-17、content/view.js:2255/5638、
 * content/share.js:4393-4399、core/radar.js:389。
 * 保留项未动：迷你卡三格、分享横幅点击开海报；无服务端/Grok 生图/
 * 媒体备份/post-markdown。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
const bm = fs.readFileSync('src/benchmarks-ui.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 80));

// --- 巡检默认口径（行为变化：设置值缺失/非法时草稿回退原版
//     DEFAULT_WINDOW_HOURS=12 / DEFAULT_BATCH_LIMIT=10，此前 24/5
//     与 settings.js 迁移口径不一致，保存会把旧默认写回）---
ok((wb.match(/replyReviewWindowHours: \[12, 24, 48, 168\][^\n]*: 12,/g) || []).length === 2, '巡检窗回退 12 两处（round11 四档）');
ok((wb.match(/replyReviewBatchLimit: \[3, 5, 8, 10\][^\n]*: 10,/g) || []).length === 2, '巡检批回退 10 两处');
ok(!/replyReviewWindowHours:[^\n]*: 24,/.test(wb), '旧窗回退 24 已除');
ok(!/replyReviewBatchLimit:[^\n]*: 5,/.test(wb), '旧批回退 5 已除');

// --- busy aria-busy 续扫（商店版 view.js:5638 sync 口径；
//     仅 busy 态挂，空/限流/已识别等非 busy 禁用不挂）---
for (const s of [
  "(grokQuotaBusy ? ' disabled aria-busy=\"true\"' : '')",
  "data-act=\"topic-draft\" data-v=\"' + esc(tp) + '\"' + (wbAiBusy ? ' disabled aria-busy=\"true\"' : '')",
  "data-act=\"skill-analyze\" ' + (wbAiBusy ? 'aria-busy=\"true\" ' : '') + ((wbAiBusy || skillPreview.parsed.reviewed) ? 'disabled' : '')",
  "data-act=\"skill-confirm\" ' + (wbAiBusy ? 'disabled aria-busy=\"true\"' : p.add.length ? '' : 'disabled')",
  "data-act=\"article-save\"' + (wbAiBusy ? ' disabled aria-busy=\"true\"' : '')",
  "data-act=\"article-run\"' + (wbAiBusy ? ' disabled aria-busy=\"true\"' : '')",
  "data-act=\"compare-run\"' + (compareOut && compareOut.a === t('写作中…') ? ' disabled aria-busy=\"true\"' : '')",
  "((trendBusy || hotSyncing) ? ' aria-busy=\"true\"' : '') + (trendBusy || tooFew || hotSyncing ? ' disabled' : '')",
  "data-break=\"retry\"' + (loading ? ' aria-busy=\"true\"' : '') + (loading ? ' disabled' : '')",
  "(bmStyleBusyHandle === b.handle ? ' disabled aria-busy=\"true\"' : '')",
  "(bmFormulaBusyHandle === b.handle ? ' disabled aria-busy=\"true\"' : '')",
  "(bmInsight[p.id] === 'loading' ? ' disabled aria-busy=\"true\"' : '')",
]) has(s, 'aria-busy');
ok((wb.match(/bmLoading\[String\(b\.handle\)\.toLowerCase\(\)\] \? ' aria-busy="true"' : ''\) \+ \(bmLoading\[String\(b\.handle\)\.toLowerCase\(\)\] \|\| Date\.now\(\) < bmRateLimitedUntil \? ' disabled'/g) || []).length === 2,
  'bm-fetch 拉取中 aria-busy、限流禁用不挂 两处');
ok((wb.match(/bmStyleBusyHandle === b\.handle \? ' disabled aria-busy="true"'/g) || []).length === 3, 'bm-card 三处 aria-busy');

// --- 涨粉补齐 live 区（商店版 view.js:2255 loading role=status）---
has('fol-loading" role="status" aria-live="polite"', '补齐中 live 区');

// --- 热点状态 ja 文案（此前 ago + 中文「更新」）---
has("C.ago(hotAt, Date.now(), lang()) + 'に更新')", 'hot 状态 ja に更新');
ok(!wb.includes("C.ago(hotAt, Date.now(), lang()) + '更新')"), '旧 ja 中文后缀已除');

// --- 分享海报保存钮 aria-busy（商店版 share.js:4393-4399 双钮口径）---
ok(sp.includes("saveBtn.setAttribute('aria-busy', busy ? 'true' : 'false')"), '海报 save aria-busy');
ok(!sp.includes('一键 X 发布'), '一键发布未移植');

// --- 对标推广帖排除（行为变化：同作者推广帖不再入对标样本，
//     商店版 core/radar.js:389 promotedMetadata 返回 null）---
ok(bm.includes('!legacy.promotedMetadata && !node.promotedMetadata'), 'promoted 排除');

// --- 保留项未动 ---
has("stat(t('今日实时')", '迷你卡三格保留-今日实时');
has("stat(t('本期预估')", '迷你卡三格保留-本期预估');
ok(!wb.includes('媒体批量备份'), '媒体备份未恢复');

console.log('round38-d-panel: ' + pass + ' passed');
