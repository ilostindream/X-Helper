/* 第十九轮 A 路：XGuru 0.1.45 选择性对齐验收。
 * 跟：老帖新互动 resurface、追踪本地趋势/计数行、radar 浏览量徽章、
 * 一键点赞回滚首条回复、scrollbar-gutter、数据层引用字段。
 * 不跟锁定：mini-metrics/publish/xbti/annual-report/local-ai/（visibility 已于
 * 2026-12-24 按 Stone 最新要求移植本地版，见 test_r23f_visibility.js；
 * xguru.org 与 /api/visibility 服务端仍禁）
 * membership/telemetry/payout-celebration 等已删/服务端模块不得带回，
 * src 零 xguru.org，manifest 权限不扩，粉丝洞察免费无 Pro 门控。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DAY = 86400000;
const now = Date.UTC(2026, 11, 24, 12, 0, 0);

/* ---- resurface-rules 行为（原版 resurface-rules.js 口径） ---- */
const rules = require(path.join(ROOT, 'src/store/notification-parent/resurface-rules.js'));
const oldPost = { id: '100', kind: 'post', createdAt: now - 30 * DAY };
const ev = (actorId, kind, at, postId = '100') => ({ postId, actorId, kind, at });
let st = rules.update(null, { events: [
  ev('1', 'like', now - DAY), ev('2', 'reply', now - DAY), ev('3', 'quote', now - 2 * DAY),
] }, now);
let picked = rules.pick(st, [oldPost], now, 'Asia/Shanghai');
ok(picked && picked.people === 3 && picked.days === 2, 'resurface: 3人2天命中');
ok(picked && picked.score === 1 + 4 + 5, 'resurface: 权重 like1/reply4/quote5');
// 不足 3 人不命中
st = rules.update(null, { events: [ev('1', 'like', now - DAY), ev('2', 'like', now - 2 * DAY)] }, now);
ok(!rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: <3人不命中');
// 只 1 天不命中
st = rules.update(null, { events: [ev('1', 'like', now - DAY), ev('2', 'like', now - DAY), ev('3', 'like', now - DAY)] }, now);
ok(!rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: 1天不命中');
// 新帖（≤7天）不算老帖；引用帖/转发/回复不算原创
const good = [ev('1', 'like', now - DAY), ev('2', 'reply', now - DAY), ev('3', 'quote', now - 2 * DAY)];
st = rules.update(null, { events: good }, now);
ok(!rules.pick(st, [{ ...oldPost, createdAt: now - 3 * DAY }], now, 'Asia/Shanghai'), 'resurface: 新帖排除');
ok(!rules.pick(st, [{ ...oldPost, isQuote: true, quotedStatusId: '9' }], now, 'Asia/Shanghai'), 'resurface: 引用帖排除');
ok(!rules.pick(st, [{ ...oldPost, isRetweet: true }], now, 'Asia/Shanghai'), 'resurface: 转发排除');
ok(!rules.pick(st, [{ ...oldPost, inReplyToStatusId: '9' }], now, 'Asia/Shanghai'), 'resurface: 回复排除');
// 已引用不再提醒；markShown 后不再提醒且一周冷却
st = rules.update(null, { events: good, quotes: [{ postId: '100', quoteId: '200', at: now - 8 * DAY }] }, now);
ok(rules.blocked(st, '100') && !rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: 已引用排除');
st = rules.update(null, { events: good }, now);
st = rules.markShown(st, '100', now);
ok(!rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: 已展示排除');
// 聚合刷新不造第二天：同 actor/kind 只留最早证据
st = rules.update(null, { events: [ev('1', 'like', now - 2 * DAY), ev('1', 'like', now - DAY), ev('2', 'like', now - 2 * DAY), ev('3', 'like', now - 2 * DAY)] }, now);
picked = rules.pick(st, [oldPost], now, 'Asia/Shanghai');
ok(!picked, 'resurface: 同人同动作刷新不造第二天');
// 事件封顶 3000
const many = [];
for (let i = 1; i <= 3500; i++) many.push(ev(String(i), 'like', now - DAY, String(1000 + i)));
st = rules.update(null, { events: many }, now);
ok(st.events.length === 3000, 'resurface: 事件上限3000');

/* ---- post-tracking 本地趋势历史（background appendPoint） ---- */
globalThis.chrome = globalThis.chrome || { runtime: {} };
const bg = require(path.join(ROOT, 'src/pro/post-tracking/background.js'));
let hist = [];
for (let i = 0; i < 120; i++) bg.appendPoint(hist, { views: i, likes: i }, now + i * 60000);
ok(hist.length === 96, 'trend: 96点封顶');
ok(hist[0].at === now, 'trend: 首点保留');
ok(hist.at(-1).views === 119 && hist.at(-32).views === 88, 'trend: 最近32点全分辨率');
hist = [{ at: now, views: 1 }];
bg.appendPoint(hist, { views: 2 }, now);
ok(hist.length === 1 && hist[0].views === 2, 'trend: 同at覆盖');
bg.appendPoint(hist, { views: 3 }, now - 60000);
ok(hist.length === 1 && hist[0].views === 2, 'trend: 倒序拒绝');
hist = [];
bg.appendPoint(hist, { bookmarks: 5 }, now);
ok(hist.length === 0, 'trend: 仅收藏不加点（bookmarks 不进历史点）');

/* ---- panel renderTrend/renderCounts ---- */
const panelSrc = read('src/pro/post-tracking/panel.js');
ok(panelSrc.includes('renderTrend') && panelSrc.includes('pt-trend') && panelSrc.includes('bindTrends'), 'panel: 趋势图接线');
ok(panelSrc.includes('本机记录两次后显示趋势'), 'panel: 未满两次提示');
ok(panelSrc.includes('scrollbar-gutter:stable'), 'panel: scrollbar-gutter');

/* ---- 数据层引用字段 ---- */
const syncCore = require(path.join(ROOT, 'src/earnings-sync-core.js'));
ok(typeof syncCore.parseContent === 'function', 'parseContent 可用');
const sa = read('src/store-adapter.js');
ok(sa.includes('quoteTargetId') && sa.includes('interactionAuthorId') && sa.includes("bookmarks:read('bookmark_count'"), 'store-adapter: quoteTargetId/interactionAuthorId/bookmarks');
ok(read('src/earnings-ui.js').includes('old.quotedStatusId'), 'mergeContent: 旧引用字段兜底');

/* ---- radar 浏览量徽章 / 点赞回滚 / scrollbar-gutter ---- */
const wb = read('src/workbench.js');
ok(wb.includes('xwb-radar-view-count') && wb.includes('radarViewsHtml'), 'radar: 浏览量徽章');
ok(!wb.includes('xwb-radar-eng'), 'radar: 互动%行已取代');
const rr = read('src/reply-review.js');
ok(rr.includes('REPLY_TOP_INSET = 56') && rr.includes('returnToReplyTop'), 'reply-all: 回滚首条回复');
ok(read('src/share-poster.css').includes('scrollbar-gutter:stable'), 'share: scrollbar-gutter');
ok(read('src/pro/post-deep-read/styles.js').includes('scrollbar-gutter:stable'), 'deep-read: scrollbar-gutter');
ok(read('src/pro/post-tracking/dialog.js').includes('scrollbar-gutter:stable'), 'tracking dialog: scrollbar-gutter');

/* ---- resurface 接线 ---- */
const content = read('src/content.js');
ok(content.includes('observeGraph') && content.includes('observeQuote') && content.includes('ownPosts'), 'content: resurface 宿主接线');
ok(content.includes('copilotFeedBtn: S.aiSpriteTweetEntry'), 'content: 总开关映射 aiSpriteTweetEntry');
const inject = read('src/inject.js');
ok(inject.includes('quotedStatusId') && inject.includes('actors'), 'inject: 引用id/互动者最小字段');
const manifest = JSON.parse(read('manifest.json'));
const csJs = manifest.content_scripts.flatMap((c) => c.js || []);
ok(csJs.includes('src/store/notification-parent/resurface.js') && csJs.includes('src/store/notification-parent/resurface-rules.js'), 'manifest: resurface 已注册');
// 权限不扩（0.1.45 manifest 权限零扩大，咱保持既有集合）
ok(JSON.stringify([...manifest.permissions].sort()) === JSON.stringify(['alarms', 'storage', 'unlimitedStorage']), 'manifest: 权限集合不变');
ok(!JSON.stringify(manifest).includes('xguru'), 'manifest: 无品牌资产');

/* ---- 不跟锁定：src 全量扫描 ---- */
const banned = ['xguru.org', '/api/visibility', 'miniMetrics', 'mini-metrics', 'data-publish-options',
  'pro/xbti', 'annualReport', 'pro/local-ai', 'payout-celebration', 'loading-dance',
  'post-markdown', 'media-backup', 'festival', 'partner-invite', 'author-topics'];
// background.js DEAD_KEY_PREFIXES 是已删功能存量键清理，属防带回本身，豁免 annual-report/xbti 前缀串
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
for (const file of walk(path.join(ROOT, 'src'))) {
  if (!/\.(js|css|json|html)$/.test(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const word of banned) {
    // 注释里说明「不跟/已删」允许提及，代码标识符不允许
    const code = text.split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n');
    if (code.includes(word)) { ok(false, `锁定: ${path.relative(ROOT, file)} 含 ${word}`); }
  }
}
ok(true, '锁定扫描完成');
// 粉丝洞察免费：无 Pro 门控标识
const fi = read('src/follower-lens.js');
ok(!/featureGate|proGate|requirePro/.test(fi), 'follower-insights: 无Pro门控（免费口径）');

/* ---- i18n 双词典同步 ---- */
const en = JSON.parse(read('src/i18n-en.json'));
const ja = JSON.parse(read('src/i18n-ja.json'));
ok(Object.keys(en).length === Object.keys(ja).length, 'i18n: en/ja 键数一致');
for (const k of ['老帖又有新互动', '老帖新互动', '收藏数', '本机记录两次后显示趋势']) {
  ok(k in en && k in ja, `i18n: ${k} 双语齐全`);
}

console.log(`align-0145-round19a: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
