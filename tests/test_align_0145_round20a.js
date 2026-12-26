/* 第二十轮 A 路：XGuru 商店复核（仍 0.1.45，2026-12-23，4.75MiB，无新版）
 * + 0.1.45 新功能专项回归：老帖新互动边界/去重/已回复已忽略/通知卡不撑高、
 * 追踪本地趋势上限/空单点畸形/服务端休眠诚实降级、浏览量徽章万K M解析/
 * 0与缺失不编数/与排序一致、点赞回滚首条（虚拟列表卸载用存值）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DAY = 86400000;
const now = Date.UTC(2026, 11, 24, 12, 0, 0);

/* ---- 老帖新互动：7 天窗口边界 ---- */
const rules = require(path.join(ROOT, 'src/store/notification-parent/resurface-rules.js'));
const oldPost = { id: '100', kind: 'post', createdAt: now - 30 * DAY };
const ev = (actorId, kind, at, postId = '100') => ({ postId, actorId, kind, at });
let st = rules.update(null, { events: [ev('1', 'like', now - 7 * DAY), ev('2', 'like', now - DAY), ev('3', 'like', now - 2 * DAY)] }, now);
ok(st.events.length === 2, 'resurface: 恰 7 天前事件出窗（>now-WEEK）');
st = rules.update(null, { events: [ev('1', 'like', now - 7 * DAY + 1), ev('2', 'like', now), ev('3', 'like', now + 60000)] }, now);
ok(st.events.length === 2, 'resurface: 窗内首毫秒+当前时刻入账、未来事件拒绝');
const good = [ev('1', 'like', now - DAY), ev('2', 'reply', now - DAY), ev('3', 'quote', now - 2 * DAY)];
st = rules.update(null, { events: good }, now);
ok(!!rules.pick(st, [{ ...oldPost, createdAt: now - 7 * DAY }], now, 'Asia/Shanghai'), 'resurface: 恰 7 天老帖可提醒');
ok(!rules.pick(st, [{ ...oldPost, createdAt: now - 7 * DAY + 1 }], now, 'Asia/Shanghai'), 'resurface: 差 1ms 不满 7 天不提醒');
// 多人去重：同人多动作只算 1 人、权重取最高
st = rules.update(null, { events: [ev('1', 'like', now - DAY), ev('1', 'quote', now - 2 * DAY), ev('2', 'like', now - DAY), ev('3', 'like', now - 2 * DAY)] }, now);
let picked = rules.pick(st, [oldPost], now, 'Asia/Shanghai');
ok(picked && picked.people === 3 && picked.score === 5 + 1 + 1, 'resurface: 同人去重且权重取最高(quote5)');
st = rules.update(null, { events: [ev('1', 'like', now - DAY), ev('1', 'reply', now - 2 * DAY), ev('1', 'quote', now - 2 * DAY)] }, now);
ok(!rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: 一人三动作不凑 3 人');
// 已回复（已引用）/已忽略（已展示）不再提醒，且冷却窗内全帖静默
st = rules.update(null, { events: good, quotes: [{ postId: '100', quoteId: '200', at: now - DAY }] }, now);
ok(!rules.pick(st, [oldPost], now, 'Asia/Shanghai'), 'resurface: 已引用回复后不再提醒');
st = rules.markShown(rules.update(null, { events: good }, now), '100', now);
const other = [ev('4', 'like', now - DAY, '101'), ev('5', 'like', now - DAY, '101'), ev('6', 'like', now - 2 * DAY, '101')];
st = rules.update(st, { events: other }, now);
ok(!rules.pick(st, [{ ...oldPost, id: '101' }], now, 'Asia/Shanghai'), 'resurface: 展示后一周冷却内不提醒他帖');
ok(!!rules.pick(st, [{ ...oldPost, id: '101' }], now + 7 * DAY, 'Asia/Shanghai') === false, 'resurface: 冷却满周但事件已出窗不提醒');
// 畸形存储自愈（第二十轮 A 修：此前 update 抛错被吞、提醒永久失效）
for (const bad of [{ events: { a: 1 }, shown: {}, quoted: {} }, 'junk', { events: [], shown: null, quoted: [] },
  { events: [null, 42], lastAt: 'x' }, null, undefined]) {
  let healed = null;
  try { healed = rules.update(bad, { events: good }, now); } catch (e) { /* fallthrough */ }
  ok(!!healed && !!rules.pick(healed, [oldPost], now, 'Asia/Shanghai'), 'resurface: 畸形状态自愈 ' + JSON.stringify(bad)?.slice(0, 30));
}
ok(rules.pick({ events: good, lastAt: 0 }, [oldPost], now, 'Asia/Shanghai') !== null, 'resurface: pick 缺 shown/quoted 不抛错');
// 通知虚拟列表不撑高：卡片 fixed 悬浮挂 body，不插入通知列表
const resurfaceSrc = read('src/store/notification-parent/resurface.js');
ok(resurfaceSrc.includes(':host{all:initial;position:fixed'), 'resurface: 宿主 fixed 悬浮');
ok(resurfaceSrc.includes('document.body.appendChild(card)'), 'resurface: 卡挂 body 不进通知虚拟列表');
ok(!/querySelector\('article|insertBefore|appendChild\(card\)\s*;\s*article/.test(resurfaceSrc.replace('document.body.appendChild(card)', '')), 'resurface: 无向通知条目插入');

/* ---- 追踪本地趋势：上限/空/单点/畸形 ---- */
globalThis.chrome = globalThis.chrome || { runtime: {} };
const bg = require(path.join(ROOT, 'src/pro/post-tracking/background.js'));
let hist = Array.from({ length: 200 }, (_, i) => ({ at: now + i * 1000, views: i }));
bg.appendPoint(hist, { views: 999 }, now + 200000);
ok(hist.length === 96, 'trend: 存量超限加点后收敛 96（第二十轮 A 修）');
ok(hist[0].at === now && hist.at(-1).views === 999, 'trend: 超限抽稀保留首点与最新点');
const panel = require(path.join(ROOT, 'src/pro/post-tracking/panel.js'));
ok(panel.trendPoints({ history: [] }, 'views').length === 0, 'trend: 空历史无趋势');
ok(panel.trendPoints({ history: [{ at: now, views: 1 }] }, 'views').length === 0, 'trend: 单点无趋势（等第二次记录）');
for (const badHist of [undefined, null, 'x', { a: 1 }, 42]) {
  let n = -1;
  try { n = panel.trendPoints({ history: badHist }, 'views').length; } catch (e) { /* fallthrough */ }
  ok(n === 0, 'trend: 畸形 history 不抛错 ' + JSON.stringify(badHist));
}
const mixed = panel.trendPoints({ history: [
  { at: 'x', views: 1 }, { at: now, views: -1 }, { at: now + 1000, views: 1.5 },
  { at: now + 2000, views: 3 }, { at: now + 3000, views: 4 }, { at: now + 3000, views: 9 },
] }, 'views');
ok(mixed.length === 2 && mixed[0].value === 3 && mixed[1].value === 4, 'trend: 畸形点过滤、同 at 只留首个');
const flat = panel.trendPoints({ history: [{ at: now, views: 5 }, { at: now + 60000, views: 5 }] }, 'views');
ok(flat.length === 2 && flat.every(p => p.y === 18 && Number.isFinite(p.x)), 'trend: 持平线 y 居中无 NaN');
// 畸形本地记录自愈 + 服务端休眠诚实降级（updateHistory 失败不伪造行）
(async () => {
  const store = { 'k:trend:100': { revision: 'r1', history: 'corrupt' } };
  const local = {
    get: async (keys) => Object.fromEntries([].concat(keys).map(k => [k, store[k]])),
    set: async (o) => Object.assign(store, o), remove: async () => {},
  };
  const row = { id: '100', revision: 'r1', values: { views: 5 } };
  await bg.updateHistory(local, 'k', { action: 'sample', id: '100', values: { views: 5 } }, { row }, now);
  ok(Array.isArray(store['k:trend:100'].history) && store['k:trend:100'].history.length === 1, 'trend: 畸形记录 sample 后自愈落盘');
  const row2 = { id: '100', revision: 'r1', values: {} };
  bg.attachHistory(row2, { revision: 'r1', history: { x: 1 } });
  ok(!('history' in row2), 'trend: 畸形记录 attach 不抛错不伪造历史');
  // 服务端未上线：request 走 api 失败回 connection，不编造 rows（诚实降级）
  const sender = { id: 'ext', frameId: 0, tab: { id: 1 }, url: 'https://x.com/home' };
  const browser = { runtime: { id: 'ext' }, storage: { local: {
    get: async () => ({ xam_active_account_v1: 'stone', xam_settings_v1: { proActive: true } }),
    set: async () => {}, remove: async () => {},
  } } };
  const res = await bg.request({ owner: 'stone', email: '', input: { action: 'list' } }, sender, browser,
    async () => { const e = new Error('down'); e.status = 503; throw e; });
  ok(res && res.ok === false && res.code === 'connection' && !res.rows, 'trend: 服务端休眠诚实 connection 降级');

  /* ---- 浏览量徽章：万/K/M 解析、0/缺失不编数、与排序一致 ---- */
  const content = read('src/content.js');
  const pm = content.match(/function parseCountText\(s\) \{([\s\S]*?)\n  \}/);
  ok(!!pm, 'badge: parseCountText 本体可抽取');
  const parseCountText = new Function('s', pm[1]);
  ok(parseCountText('1.2万 次观看') === 12000, 'badge: 1.2万=12000');
  ok(parseCountText('59万') === 590000, 'badge: 59万=590000');
  ok(parseCountText('1.2K views') === 1200, 'badge: 1.2K=1200');
  ok(parseCountText('3.4M views') === 3400000, 'badge: 3.4M=3400000');
  ok(parseCountText('0 次观看') === 0, 'badge: 真 0 解析为 0');
  ok(parseCountText('查看帖子分析') === null && parseCountText('') === null && parseCountText(null) === null, 'badge: 缺失解析 null 不编 0');
  // 排序一致：解析值序 == 徽章缩写所代表量级序（同 fixture 双跑）
  const Text = require(path.join(ROOT, 'src/text-core.js'));
  const fixtures = ['900 次观看', '1.2万 次观看', '59万 次观看', '3.4M views', '1.1亿 次观看'];
  const parsed = fixtures.map(parseCountText);
  const sorted = [...parsed].sort((a, b) => a - b);
  ok(JSON.stringify(parsed) === JSON.stringify(sorted), 'badge: 解析值与展示序一致');
  ok(Text.count(12000, 'zh') === '1.2万' && Text.count(3400000, 'en') === '3.4M' && Text.count(0, 'zh') === '0'
    && Text.count(null, 'zh') === '—', 'badge: 缩写万/M、真0显0、缺失显—');
  // radarViewsHtml 本体抽取：缺失不编 0/0.0%（第二十轮 A 修）
  const wb = read('src/workbench.js');
  const rm = wb.match(/const radarViewsHtml = \(x\) => \{([\s\S]*?)\n  \};/);
  ok(!!rm, 'badge: radarViewsHtml 本体可抽取');
  const radarViewsHtml = new Function('L3', 'esc', 'exactCount', 'IC', 'G', 'x', rm[1]);
  const exactCount = (v) => Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—';
  const call = (x) => radarViewsHtml((zh) => zh, (s) => String(s), exactCount, { tabMe: '<svg/>' },
    { XAM: { view: { fmtCount: (n) => Text.count(n, 'zh') } } }, x);
  ok(call({ views: null, engRate: null }) === '', 'badge: 浏览量与互动率皆缺失不渲染');
  ok(call({ views: undefined, engRate: undefined }) === '', 'badge: undefined 不渲染');
  const onlyRate = call({ views: null, engRate: 0.05 });
  ok(onlyRate.includes('—') && !onlyRate.includes('>0<') && onlyRate.includes('5.0%'), 'badge: 缺浏览量显—不编0');
  const onlyViews = call({ views: 12000, engRate: null });
  ok(onlyViews.includes('1.2万') && onlyViews.includes('互动率 —') && !onlyViews.includes('0.0%'), 'badge: 缺互动率显—不编0.0%');
  ok(call({ views: 0, engRate: 0 }).includes('>0<'), 'badge: 真 0 正常显示');

  /* ---- 点赞回滚首条 ---- */
  const rr = read('src/reply-review.js');
  ok(rr.includes('top: r && Number.isFinite(r.top) ? readScrollY() + r.top : null'), 'like: 首条锚点存绝对 top（原版口径）');
  ok(rr.includes('Number.isFinite(firstReply.top) ? firstReply.top : null'), 'like: 首条被虚拟列表卸载时用存值回滚');
  ok(rr.includes('if (Math.abs(readScrollY() - top) < 2) return;'), 'like: 已在目标位不滚（原版口径）');
  ok(rr.includes('if (!hitLimit && !returnCancelled && runValid()) returnToReplyTop(firstReply);'), 'like: 达上限/用户接管不回滚');
  ok(rr.includes('if (runValid()) returnToReplyTop(firstReply); // 0.1.45：0 赞也回滚首条回复'), 'like: 0 赞也回滚首条');

  console.log(`align-0145-round20a: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
