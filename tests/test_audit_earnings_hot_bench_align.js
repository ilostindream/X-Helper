'use strict';
/* XGuru 移植审计对齐（收益/热点/对标/流速域）：状态标签、Premium 锁定、页进度、
   路由白名单、流速重算、三档筛选、排序、高匹配公式、归因阈值、候选门槛、
   风格卡 800、预设资料、默认 dock、时区/语言 auto、引导链接、占比条刻度、
   数字格式、诊断日志环、分身战绩。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
function loadCtx() {
  const ctx = { console, Date, Math, Set, Map, Object, Array, String, Number, JSON, Intl };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
  ctx.document = { documentElement: { lang: '' }, cookie: '' };
  vm.createContext(ctx);
  for (const f of ['src/settings.js', 'src/text-core.js', 'src/i18n-core.js', 'src/earnings-core.js',
    'src/earnings-sync-core.js', 'src/earnings-dashboard-core.js', 'src/benchmarks-core.js', 'src/workbench-core.js'])
    (f === 'src/i18n-core.js' ? require('./helpers/i18n.js').loadInto(ctx) : vm.runInContext(read(f), ctx, { filename: f }));
  return ctx.XAM;
}
const X = loadCtx();
const S = X.settings, C = X.WorkbenchCore, SC = X.EarningsSyncCore, BC = X.BenchmarksCore, I18n = X.I18n, TC = X.Text;

// --- settings defaults + one-time migrations (custom values respected) ---
const d = S.normSettings({});
assert.strictEqual(d.workbenchHotFilter, 'match', '热点默认为你推荐（实机原版两档）');
assert.strictEqual(d.heatRise, 1000); assert.strictEqual(d.heatHot, 10000, '流速档位 1000/10000');
assert.strictEqual(d.wbDisplayMode, 'dock', '默认嵌入右侧栏');
assert.strictEqual(d.timezone, 'auto', '时区默认 auto');
assert.strictEqual(S.normSettings({ workbenchHotFilter: 'all' }).workbenchHotFilter, 'match', '存量 all 归一为你推荐');
assert.strictEqual(S.normSettings({ workbenchHotFilter: 'match', hotFilterV: 3 }).workbenchHotFilter, 'match', '显式 match 尊重');
assert.strictEqual(S.normSettings({ workbenchHotFilter: 'fast' }).workbenchHotFilter, 'fast', 'fast 不迁移');
assert.strictEqual(S.normSettings({ heatRise: 100, heatHot: 1000 }).heatRise, 1000, '旧默认阈值对迁移');
const custom = S.normSettings({ heatRise: 100, heatHot: 5000 });
assert.strictEqual(custom.heatRise, 100); assert.strictEqual(custom.heatHot, 5000, '自定义阈值尊重');
assert.strictEqual(S.normSettings({ heatRise: 100, heatHot: 1000, heatV: 2 }).heatRise, 100, '迁移后显式旧值尊重');
assert.strictEqual(S.normSettings({ wbDisplayMode: 'float' }).wbDisplayMode, 'float', '存量 float 尊重不强改（v1.9.258）');
assert.strictEqual(S.normSettings({ wbDisplayMode: 'float', wbModeV: 2 }).wbDisplayMode, 'float', '显式 float 尊重');
assert.strictEqual(S.normSettings({ timezone: 'Asia/Shanghai' }).timezone, 'auto', '旧默认上海一次性迁 auto');
assert.strictEqual(S.normSettings({ timezone: 'Asia/Shanghai', tzV: 2 }).timezone, 'Asia/Shanghai', '显式上海尊重');
assert.strictEqual(S.resolveTimezone('auto', 'zh'), 'Asia/Shanghai');
assert.strictEqual(S.resolveTimezone('auto', 'en'), 'America/New_York');
assert.strictEqual(S.resolveTimezone('Europe/Paris', 'zh'), 'Europe/Paris', '显式时区优先');

// --- i18n auto: page language first; tier names ---
assert.strictEqual(I18n.resolveLang('auto', 'en-US', 'zh-CN'), 'zh', '页面语言优先于浏览器');
assert.strictEqual(I18n.resolveLang('auto', 'fr-FR', ''), 'en');
assert.strictEqual(I18n.resolveLang('ja', 'en-US', 'zh-CN'), 'ja', '显式语言尊重');
assert.strictEqual(I18n.translate('en', '核爆级'), 'Viral');
assert.strictEqual(I18n.translate('en', '起量中'), 'Trending');
assert.strictEqual(I18n.translate('en', '刚发芽'), 'Sprout');
assert.strictEqual(I18n.translate('en', '审核中'), 'Under review');

// --- number formats ---
assert.strictEqual(TC.count(12345, 'en'), '12.3K', '英文 K 大写');
assert.strictEqual(TC.count(123456789, 'zh'), '1.2亿', '亿保留一位');
assert.strictEqual(TC.velocity(341), '341/h');
assert.strictEqual(TC.velocity(1800), '1.8k/h');
assert.strictEqual(TC.velocity(128000), '128k/h');
assert.strictEqual(TC.velocity(1200000), '1.2M/h');
assert.strictEqual(C.velocityText(999), '999/h');
assert.strictEqual(C.velocityText(2000), '2k/h', '流速整数去 .0');

// --- earnings status parsing (JSON + page lines) ---
assert.strictEqual(SC.parseRewards({ status: 'pending' }).status, 'pending');
assert.strictEqual(SC.parseRewards({ status: 'paused' }).status, 'paused');
assert.strictEqual(SC.parseRewards({ status: 'eligible' }).status, 'eligible');
assert.strictEqual(SC.parseRewards({ payouts: [{ amount: 12, payout_date: '2026-12-01' }] }).status, 'enrolled');
const lines = SC.parseRewardsLines(['收益已暂停，详见收益页', '认证曝光', '320,000 / 500,000', '认证粉丝', '640 / 500']);
assert.strictEqual(lines.status, 'paused');
assert.strictEqual(lines.progress.length, 2, '页进度 current/target 解析');
const pp = SC.classifyProgress(lines.progress);
assert.strictEqual(pp.impressions.current, 320000); assert.strictEqual(pp.followers.target, 500);
assert.ok(SC.isAnalyticsPaywall('/i/jf/creators/analytics_paywall', []), 'paywall 路径判定');
assert.ok(SC.isAnalyticsPaywall('/i/account_analytics', ['Advanced analytics with X Premium']), 'paywall 文案判定');
assert.ok(!SC.isAnalyticsPaywall('/home', ['hello']), '普通页非 paywall');

// --- page progress priority in eligibility ---
const bars = C.eligibilityBars({ verifiedFollowers: 100, verifiedImpressions90d: 1000, pageProgress: pp });
assert.strictEqual(bars.bars[0].current, 640, '粉丝优先页 current');
assert.strictEqual(bars.bars[1].threshold, 500000);
assert.strictEqual(bars.bars[0].source, 'page');
const el = X.EarningsCore.eligibility({ verifiedFollowers: 100, verifiedImpressions90d: 1000, pageProgress: pp });
assert.strictEqual(el.verifiedFollowers.current, 640); assert.strictEqual(el.verifiedFollowers.met, true);

// --- panel route whitelist ---
for (const p of ['/home', '/explore', '/notifications', '/search', '/i/history', '/i/account_analytics',
  '/i/jf/creators/original_content_rewards', '/i/jf/creators/analytics_paywall', '/me', '/me/with_replies', '/me/lists',
  '/me/status/123', '/other/status/456', '/i/web/status/789'])
  assert.ok(C.panelRouteAllowed(p, 'me'), '白名单放行 ' + p);
for (const p of ['/other', '/i/bookmarks', '/messages', '/settings', '/compose/post', '/me/status/123/photo/1'])
  assert.ok(!C.panelRouteAllowed(p, 'me'), '白名单隐藏 ' + p);

// --- radar: velocity recalculated, sort multiplier, no per-author cap ---
const now = Date.now();
const old = { id: 'old', text: 'x', authorHandle: 'a', views: 10000, likes: 1, createdAt: now - 10 * 3600000, peakVelocity: 999999 };
const r1 = C.buildRadar([old], now, { profile: { weights: {} }, limit: 40, minViews: 0 });
assert.strictEqual(Math.round(r1.items[0].velocity), 1000, '流速按当前年龄重算不冻结峰值');
const many = Array.from({ length: 5 }, (_, i) => ({ id: 'm' + i, text: 'y', authorHandle: 'same', views: 50000, likes: 1, createdAt: now - 3600000 }));
assert.strictEqual(C.buildRadar(many, now, { profile: { weights: {} }, limit: 40, minViews: 0 }).items.length, 5, '无每作者上限');
const prof = { weights: { bitcoin: 10 }, lang: 'en' };
const hi = { id: 'hi', text: 'bitcoin rally today', authorHandle: 'a', views: 9000, likes: 1, createdAt: now - 3600000 };
const lo = { id: 'lo', text: 'food tour video', authorHandle: 'b', views: 10000, likes: 1, createdAt: now - 3600000 };
const r2 = C.buildRadar([lo, hi], now, { profile: prof, limit: 40, minViews: 0 });
assert.strictEqual(r2.items[0].id, 'hi', '高匹配 ×1.15 排序加权');

// --- high-match formula: all weights ×1.4 + same-lang 12 ---
const ms = C.matchScoreFor({ text: 'bitcoin and crypto markets' }, { weights: { bitcoin: 10, crypto: 5 }, lang: 'en' });
assert.strictEqual(ms.score, Math.min(100, Math.round(15 * 1.4 + 12)), '全部命中权重和×1.4+同语言12');
assert.strictEqual(ms.isHigh, true, '命中>=2 即高匹配');

// --- attribution thresholds + tiers ---
const tagIds = (x) => C.radarTags(x, now).map((t) => t.id);
assert.ok(tagIds({ views: 20000, likes: 100, bookmarks: 35, createdAt: now - 3600000 }).includes('viral'), '核爆级档');
assert.ok(tagIds({ views: 20000, likes: 100, bookmarks: 35, createdAt: now - 3600000 }).includes('save'), '藏赞>=0.35');
assert.ok(tagIds({ views: 20000, likes: 100, reposts: 28, createdAt: now - 3600000 }).includes('spread'), '转赞>=0.28');
assert.ok(tagIds({ views: 20000, likes: 100, replies: 35, createdAt: now - 3600000 }).includes('discuss'), '回复赞>=0.35');
assert.ok(tagIds({ views: 3000, likes: 1, createdAt: now - 3600000 }).includes('algo'), '流速>=2000 算法强推');
const low = tagIds({ views: 500, likes: 100, bookmarks: 34, reposts: 27, replies: 34, createdAt: now - 3600000 });
assert.ok(!low.some((k) => ['save', 'spread', 'discuss'].includes(k)), '低于阈值不打标');
assert.strictEqual(tagIds({ views: 500, likes: 0, createdAt: now - 3600000 })[0], 'sprout');
assert.strictEqual(tagIds({ views: 5000, likes: 0, createdAt: now - 3600000 })[0], 'surging');

// --- hit-post engagement pool fallback ---
const hits = C.buildHitPosts([
  { id: '1', authorHandle: 'me', text: 'a', views: 100, likes: 50, createdAt: now - 3600000 },
  { id: '2', authorHandle: 'me', text: 'b', views: 200, likes: 10, createdAt: now - 3600000 },
], 'me', now, { sortBy: 'eng' });
assert.ok(hits.items.length > 0, '全部低于1000曝光时互动榜不为空');

// --- candidates: thresholds, cap 8, 7-day expiry; preset bio/avatar ---
assert.strictEqual(BC.MAX_CANDIDATES, 8);
assert.strictEqual(BC.MAX_STYLE_CARD_LEN, 800);
const st = BC.ensureState({});
const changed = BC.collectCandidates(st, [
  { authorHandle: 'fast', views: 2000, createdAt: now - 3600000 },
  { authorHandle: 'slow', views: 9000, createdAt: now - 10 * 3600000 },
  { authorHandle: 'big', views: 10000, createdAt: now - 10 * 3600000 },
], { now, selfHandle: 'me' });
const candHandles = st.candidates.map((c) => c.handle);
assert.ok(candHandles.includes('fast') && candHandles.includes('big') && !candHandles.includes('slow'), '候选门槛 流速>=1000 或曝光>=10000: ' + candHandles);
st.candidates.push({ handle: 'stale', hits: 1, maxVelocity: 5, lastSeenAt: now - 8 * 86400000, updatedAt: now - 8 * 86400000 });
BC.collectCandidates(st, [], { now, selfHandle: 'me' });
assert.ok(!st.candidates.some((c) => c.handle === 'stale'), '7天未再现过期清理');
const preset = BC.PRESET_CREATORS.find((c) => c.handle === 'op7418');
assert.ok(preset.avatar && preset.bioZh && preset.bioEn, '预设含 avatar/bioZh/bioEn');
BC.addBenchmark(st, { handle: 'op7418' }, { now });
const added = st.list.find((b) => b.handle === 'op7418');
assert.strictEqual(added.avatar, preset.avatar, '加入对标继承预设头像');
assert.ok(added.bioZh, '加入对标继承预设 bio');
// empty save clears style card
BC.saveBenchmarkStyleCard(st, 'op7418', '开场\n节奏\n口吻', { now });
BC.saveBenchmarkStyleCard(st, 'op7418', '', { now });
assert.ok(!st.list.find((b) => b.handle === 'op7418').styleCard, '空保存清卡');

// --- ratio bar dynamic scale ---
const rb = X.EarningsDashboardCore.ratioBar(0.5, 0.1);
assert.ok(rb.scale >= 0.6 && rb.pctW <= 100, '占比条动态刻度: ' + JSON.stringify(rb));

// --- diagnostic log ring + sanitization + report ---
let logs = [];
for (let i = 0; i < 250; i++) logs = C.appendDiagEntry(logs, { ts: now + i, level: 'info', event: 'e' + i, data: { token: 'secret', ok: 1 } });
assert.strictEqual(logs.length, 200, '日志环保留最近200条');
assert.ok(!JSON.stringify(logs).includes('secret'), '敏感键脱敏');
const report = C.buildDiagnosticReport({ now, version: '1', lang: 'zh', path: '/home', settings: d, account: { handle: 'me' }, model: { status: 'pending', progress: lines.progress }, counts: { radar: 3 }, logs });
assert.ok(report.settings && report.accountSummary && report.viewSummary && Array.isArray(report.logs), '诊断报告含 settings/账号/model/logs');

// --- voice performance from adoptions ---
const lib = { adoptions: [
  { voiceHandle: 'op7418', linkedId: 'p1', text: 'draft one' }, { voiceHandle: 'op7418', linkedId: 'p2', text: 'draft two' },
]};
const my = [
  { id: 'p1', views: 2000 }, { id: 'p2', views: 4000 },
  { id: 'p3', views: 1000 }, { id: 'p4', views: 1000 },
];
const perf = C.voicePerfFromAdoptions(lib, my, 'op7418');
assert.strictEqual(perf.count, 2); assert.strictEqual(perf.avgImpressions, 3000);
assert.strictEqual(perf.liftPct, 50, 'lift% 相对本人均值: ' + perf.liftPct);

// --- workbench wiring (string-level) ---
const wb = read('src/workbench.js');
for (const s of ['renderPremiumLocked', '去开通 X 蓝V', '已开通蓝V？重新检测', 'xam_diag_logs_v1',
  'https://x.com/i/jf/creators/original_content_rewards', 'https://x.com/i/account_analytics/content',
  'maxlength="800"', 'bm-card-clear', 'xwbBmCardCount', 'voicePerfFromAdoptions',
  "['match', ic('interest'), t('为你推荐')]", 'candidates.slice(0, 8)', 'buildDiagnosticReport', 'isAnalyticsLocked'])
  assert.ok(wb.includes(s), 'workbench 接线: ' + s);
assert.ok(!wb.includes('grow.twitter.com') && !wb.includes('analytics.twitter.com'), '引导链接已改 x.com 路径');
assert.ok((wb.match(/maxlength="1200"/g) || []).length === 2, 'maxlength 1200 仅分析弹窗两阶段（原版 analysis dialog），风格卡上限 800');
assert.ok(!wb.includes('风格卡不能为空'), '空保存不再报错');

console.log('audit earnings/hot/bench align ok');
