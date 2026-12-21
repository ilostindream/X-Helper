'use strict';
/* 0.1.30 新模块移植锁定（第一段，xbti 已完整移除）：post-tracking/loading-dance/
 * notification-people/notification-parent/payout-feedback 注册、资源、
 * 品牌残留零、xguru.org 无请求、关键纯函数同 fixture 期望值
 * （期望值由 0.1.30 官方包同输入双跑取得，2026-12-20）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; }; // JSON 归一 vm realm 原型

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === '1.9.281', '未升版');
eq(manifest.permissions, ['storage', 'unlimitedStorage', 'alarms'], '权限未扩大');
const isolated = manifest.content_scripts[1];
const js = isolated.js;
ok(js[0] === 'src/store/loading-dance/page.js', 'loading-dance page 首载（原版相对顺序）');
ok(isolated.css[0] === 'src/store/loading-dance/spinner.css', 'spinner.css 首载');
const idx = (p) => js.indexOf(p);
ok(idx('src/store/payout-feedback/view.js') === idx('src/payout-celebration.js') + 1, 'payout-feedback 紧随 payout-celebration');
ok(idx('src/store/notification-people/actions.js') === idx('src/author-card.js') + 1 &&
   idx('src/store/notification-people/index.js') === idx('src/author-card.js') + 2 &&
   idx('src/store/notification-parent/index.js') === idx('src/author-card.js') + 3, 'notification 组紧随 author-card（原版相对顺序）');
const pt = ['media', 'notice', 'dialog', 'panel', 'index'].map((x) => 'src/pro/post-tracking/' + x + '.js');
ok(pt.every((p, i) => idx(p) === idx('src/annual-report.js') + 1 + i), 'post-tracking 五件顺序 media/notice/dialog/panel/index');
ok(!js.some((p) => p.includes('xbti')), 'xbti content script 已移除');
ok(idx('src/workbench.js') === js.length - 1, 'workbench 仍末载');
js.forEach((p) => ok(exists(p), 'content script 存在 ' + p));
isolated.css.forEach((p) => ok(exists(p), 'css 存在 ' + p));
const war = manifest.web_accessible_resources[0].resources;
['src/pro/post-tracking/goal-spirits.webp',
 'src/store/loading-dance/partners.webp', 'icons/tpl-surprise.png', 'icons/draft-spirits.png',
 'icons/loading-spirits.png'].forEach((p) => ok(war.includes(p), 'WAR 含 ' + p));
ok(!war.some((p) => p.includes('xbti')), 'WAR 无 xbti 资源');
['src/pro/post-tracking/goal-spirits.webp',
 'src/store/loading-dance/partners.webp', 'icons/tpl-surprise.png'].forEach((p) =>
  ok(fs.statSync(path.join(ROOT, p)).size > 10000, '资源非空 ' + p));

// 品牌残留零（出处头与适配注中的原版名除外）+ xguru.org 无请求
const newFiles = [];
(function walk(d) {
  for (const name of fs.readdirSync(path.join(ROOT, d))) {
    const rel = d + '/' + name;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
    else if (/\.(js|css)$/.test(name)) newFiles.push(rel);
  }
})('src/store');
(function walk(d) {
  for (const name of fs.readdirSync(path.join(ROOT, d))) {
    const rel = d + '/' + name;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
    else if (/\.(js|css)$/.test(name)) newFiles.push(rel);
  }
})('src/pro');
for (const f of newFiles) {
  const body = read(f).split('\n')
    .filter((l) => !/对齐 XGuru 0\.1\.3\d/.test(l) && !l.trim().startsWith('//'))
    .join('\n');
  ok(!/xguru|蓝 ?V ?大神/i.test(body), '品牌残留零 ' + f);
  ok(!/\bXP\b/.test(body), '命名空间 XP→XAM ' + f);
  ok(!/fetch\s*\([^)]*xguru\.org/.test(body), '无 xguru.org 请求 ' + f);
}
ok(!read('src/store/payout-feedback/background.js').includes('fetch('), 'payout-feedback 不发送（诚实降级）');
ok(read('src/store/payout-feedback/background.js').includes("code: 'server_pending'"), 'payout-feedback 回 server_pending 不假造成功');
ok(read('src/background.js').includes("'pro/post-tracking/background.js', 'store/payout-feedback/background.js'"), 'background importScripts 并入两件（xbti 已移除）');
ok(read('src/background.js').includes('callXamProApi'), 'callXamProApi 通道存在');
ok(!read('src/background.js').includes('xguru.org'), 'background 无 xguru.org');
ok(read('tools/sync-load-dir.js').includes('glob 展开'), 'sync-load-dir WAR glob 展开校验');

// 加载冒烟：按 manifest 相对顺序装配新模块（适配层先行），注册表形状锁定
const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout, requestAnimationFrame: () => 0,
  chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
ctx.globalThis = ctx; ctx.window = ctx; ctx.XAM = {};
vm.createContext(ctx);
const loadOrder = ['src/text-core.js', 'src/store-adapter.js', 'src/payout-celebration.js',
  'src/store/payout-feedback/view.js',
  'src/store/notification-people/actions.js', 'src/store/notification-people/index.js',
  'src/store/notification-parent/index.js',
  'src/pro/post-tracking/media.js', 'src/pro/post-tracking/notice.js',
  'src/pro/post-tracking/dialog.js', 'src/pro/post-tracking/panel.js',
  'src/pro/post-tracking/index.js',
  'src/store/loading-dance/page.js'];
for (const f of loadOrder) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XAM;
ok(typeof X.payoutCelebration.registerFooter === 'function', 'payoutCelebration.registerFooter 已接');
eq(X.feedTools.length, 4, 'feedTools 注册 4（notification-people create+profileFollow/parent/post-tracking）');
eq(X.panelTools.length, 1, 'panelTools 注册 1（post-tracking panel，xbti 已移除）');
ok(!X.xbti, 'xbti API 已移除');
ok(typeof X.trackingMedia.select === 'function' && typeof X.trackingDialog.create === 'function' &&
   typeof X.trackingNotice.create === 'function', 'post-tracking API 齐（trackingPanel 于 create 时挂载）');
ok(X.styles.includes('.pt-nav') && X.styles.includes('.pt-alert'), 'post-tracking CSS 已追加 XAM.styles');
ok(typeof X.view.L === 'function' && typeof X.view.fmtCount === 'function' &&
   X.view.ICONS.bell && X.view.ICONS.sync && X.view.ICONS.verified && X.view.ICONS.xLogo, 'adapter view 依赖齐');
ok(typeof X.copilot.parseStatusHref === 'function' && typeof X.radar.formatMediaDuration === 'function' &&
   typeof X.metricAlerts.placement === 'function' && typeof X.showGalleryImage === 'function', 'adapter copilot/radar/metricAlerts/gallery 齐');

// 纯函数同 fixture 期望（官方包双跑值）
const dlg = require(path.join(ROOT, 'src/pro/post-tracking/dialog.js'));
eq(dlg.fields, ['views', 'likes', 'retweets', 'replies'], 'tracking fields');
eq([dlg.readNumber('1,234'), dlg.readNumber('1.2万'), dlg.readNumber(''), dlg.readNumber('abc'), dlg.readNumber('0')],
  [1234, null, null, null, null], 'tracking readNumber 同 fixture');
eq([dlg.suggested(12345), dlg.suggested(678), dlg.suggested(90), dlg.suggested(0), dlg.suggested(999)],
  [20000, 700, 100, 1, 1000], 'tracking suggested 同 fixture');
eq(dlg.quotaInfo({ daily: { limit: 10, remaining: 0, resetsAt: '2026-12-21T00:00:00Z' },
    monthly: { limit: 100, remaining: 50, resetsAt: '2027-01-01T00:00:00Z' } }),
  { dailyLow: true, monthlyLow: false, resume: '2026-12-21T00:00:00Z' }, 'tracking quotaInfo 同 fixture');
const media = require(path.join(ROOT, 'src/pro/post-tracking/media.js'));
const sel = media.select({ mediaItems: [
  { type: 'image', url: 'https://pbs.twimg.com/media/X.jpg' },
  { type: 'video', url: 'https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/y.jpg', durationMs: 65000 }] }, () => '');
eq([sel.movie.type, sel.poster, sel.photos],
  ['video', 'https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/y.jpg', ['https://pbs.twimg.com/media/X.jpg']],
  'tracking media select 同 fixture');
const notice = require(path.join(ROOT, 'src/pro/post-tracking/notice.js'));
eq(notice.lane({ left: 100, top: 300, width: 302, height: 180 }, 800,
  [{ top: 0, bottom: 200, left: 0, right: 500 }], [120]),
  { top: 300, height: 180 }, 'tracking notice lane 同 fixture');
eq(X.radar.formatMediaDuration(65000), '01:05', 'formatMediaDuration 65s');
eq(X.radar.formatMediaDuration(3661000), '1:01:01', 'formatMediaDuration 1h');
eq(X.copilot.parseStatusHref('/alice/status/123456'), { authorHandle: 'alice', id: '123456', url: 'https://x.com/alice/status/123456' }, 'parseStatusHref');
eq(X.view.formatFeedViewCount(12345, 'en'), '12.3K', 'formatFeedViewCount en');
eq(X.view.formatFeedViewCount(123456, 'zh'), '12.3万', 'formatFeedViewCount zh');
eq(X.view.fmtCount(123456), '12.3万', 'fmtCount zh 万');

console.log('align 0.1.30 new modules ok', n, 'assertions');
