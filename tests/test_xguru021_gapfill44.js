'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const ct = read('src/content.js');
const i18n = read('src/i18n-core.js');

// 今日发布/近7天明细弹窗对齐原版：每页 30 条、仅多页分页
ok(wb.includes('const EXP_PAGE = 30;'), 'exposure page size 30 like original');
ok(wb.includes('totalPages > 1 ? \'<span class="xexp-pager">'), 'pager only when multi-page');
// 摘要区单值 metricDetail 结构，今日发布随筛选联动、7天随指标联动
ok(wb.includes('function expSummaryHtml(d)'), 'summary builder');
ok(wb.includes('kindSums[EX.kindOf(x.post)] += x.delta'), 'today published kind sums');
ok(wb.includes("expState.chart === 'total'"), '7d summary follows metric toggle');
ok(wb.includes('xexp-sum-main') && css.includes('.xexp-summary{'), 'summary styles');
// 今日发布无走势图，今日新增/近7天有走势
ok(wb.includes('chart: null,'), 'today published no chart');
ok(wb.includes('(d.chart ? \'<div class="xexp-sec-h">'), 'chart conditional');
// 弹窗内不再有发帖文案模板条/预览（原版只有分享图片按钮）
ok(!wb.includes('xexp-sharebar') && !wb.includes('xexp-shareprev'), 'no share template bar in modal');
ok(wb.includes("title=\"' + esc(t('分享曝光卡片'))"), 'share button title');
ok(wb.includes('IC.share'), 'share button icon');
// 排行行：收藏、老帖标记、今日发布时间、空文案按类型
ok(wb.includes("t('藏 ') + C.count(p.bookmarks"), 'row bookmarks');
ok(wb.includes('x.isOlder && !isToday && d.delta'), 'older tag in 7d delta');
ok(wb.includes("expState.todayMode === 'published' && p.createdAt ? expHM(p.createdAt)"), 'today published time HM');
ok(wb.includes("t('（文章）')") && wb.includes("t('（回复）')"), 'kind fallback text');
// 未归因行 + 立即同步 + 空状态 CTA
ok(wb.includes('xexp-untracked') && wb.includes("data-act=\"exp-sync\""), 'untracked row with sync');
ok(wb.includes('function syncExposureNow(el)'), 'sync handler');
ok(wb.includes("a === 'exp-sync'"), 'sync action wired');
ok(wb.includes('xexp-cta') && wb.includes('account_analytics'), 'empty state CTA');
// 回复占比：今日发布筛选非全部时不显示
ok(wb.includes("expState.todayMode === 'published' && expState.kind !== 'all'"), 'reply ratio suppressed on kind filter');
// 模式标签与原版一致（空格口径）
ok(wb.includes("t('今日新增曝光')") && wb.includes("t('近 7 天发布')") && wb.includes("t('近 7 天新增')"), 'mode labels');
// 详情页 Markdown 行：复制分裂按钮 + 箭头导出菜单，仅详情本体
ok(ct.includes('function mdDetailRow(art, id)'), 'md detail row');
ok(ct.includes('mdDetailRow(art, tid);'), 'md row in scan');
ok(ct.includes("t('导出为 Markdown 文件')") && ct.includes('xam-md-popup'), 'md export popup');
ok(ct.includes('detailM[1]) !== String(id)'), 'md row detail only');
// 三语：新增文案 en/ja 齐全（每键至少出现两次：en+ja）
for (const k of ['今日发布内容的累计曝光', '分享曝光卡片', '其他未归因曝光', '导出为 Markdown 文件', '已复制为 Markdown', '近 7 天发布']) {
  ok(i18n.split('"' + k + '":').length - 1 >= 2, 'i18n en+ja: ' + k);
}
// 商店包新鲜度守卫
const rs = read('tools/release-sync.js');
ok(rs.includes('function checkZipFreshness') && rs.includes("'--check'"), 'zip freshness guard');
const { checkZipFreshness } = require('../tools/release-sync.js');
ok(Array.isArray(checkZipFreshness(root, path.join(root, 'no-such.zip'))) && checkZipFreshness(root, path.join(root, 'no-such.zip')).length === 1, 'freshness missing zip');
console.log('gapfill44 ok', n);
