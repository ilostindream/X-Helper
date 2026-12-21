'use strict';
/* 0.1.30 第二轮深挖 C（新通道安全 + i18n + 数字双跑）锁定：
 * - src 内 xguru.org 只出现在注释、无请求；新模块无 fetch/XHR/beacon/WS/
 *   postMessage 通道，日志只有固定 stage 串；
 * - runtime 消息分发先过 isExtSender，三新后台各自 sender 校验；
 * - crafted 导入剥离 settings.proEmail/proActive/proPeriodEnd，新存储键
 *   （xam_post_tracking:/xam:card-tab:/xam_spirit_pause_v1:/xam_acct_copilot_v1）
 *   不在导入白名单、带了也进不来；
 * - callXamProApi 路径形状闸 + 回包 4M 封顶 + 不带 Cookie/不跟重定向；
 * - i18n EN/JA 键集相等；新模块 L(zh,en) 占位符/数字一致（zh/en 逐字
 *   对照 0.1.30 官方包归一化 diff 为零漂移，2026-12-20 双跑实证）；
 * - 数字口径同 fixture 期望值（期望由 0.1.30 官方包同输入双跑取得：
 *   view.fmtCount/fmtAgo/formatFeedViewCount、radar.formatMediaDuration、
 *   metric-alerts.placement、store.forecastHistory/nextSpiritPause/
 *   allowsReminder、post-tracking dialog/media/notice、xbti matcher/labels）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };

function walk(dir, out) {
  for (const name of fs.readdirSync(path.join(ROOT, dir))) {
    const rel = dir + '/' + name;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walk(rel, out);
    else if (/\.(js|css|html)$/.test(name)) out.push(rel);
  }
  return out;
}
const srcFiles = walk('src', []);
const newFiles = walk('src/store', []).concat(walk('src/pro', []));

// ---- 外发清单：xguru.org 零请求（只许注释提及） ----
for (const f of srcFiles) {
  for (const line of read(f).split('\n')) {
    if (/xguru\.org/i.test(line)) {
      ok(/^\s*(\/\/|\/\*|\*)/.test(line), 'xguru.org 只在注释 ' + f + ': ' + line.trim().slice(0, 60));
    }
  }
}
ok(!/xguru\.org/i.test(read('manifest.json')), 'manifest 无 xguru.org');
// 新模块无自有网络/postMessage 通道（外发只经 background callXamProApi 与
// 适配层 loadBitmap 拉图；消息只经 runtime sendMessage→bgHandlers）
for (const f of newFiles) {
  const body = read(f);
  ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket|EventSource/.test(body), '新模块无直连网络 ' + f);
  ok(!/\.postMessage\s*\(|addEventListener\(\s*['"]message['"]/.test(body), '新模块无 postMessage 通道 ' + f);
  for (const m of body.matchAll(/console\.(\w+)\(([^)]*)\)/g)) {
    ok(m[1] === 'warn' && /'\[X Helper\] notification card: '\+stage/.test(m[2]),
      '新模块日志只打固定 stage 不带数据 ' + f + ' ' + m[0].slice(0, 60));
  }
}
// 适配层唯一 fetch：不带 Cookie/Referer + 图片大小闸
const adapter = read('src/store-adapter.js');
ok((adapter.match(/\bfetch\s*\(/g) || []).length === 1, 'store-adapter 只有一个 fetch（loadBitmap）');
ok(adapter.includes("credentials: 'omit', referrerPolicy: 'no-referrer'"), 'loadBitmap 不带 Cookie/Referer');
ok(adapter.includes('blob.size > 25 * 1024 * 1024'), 'loadBitmap 图片 25MB 封顶');

// ---- runtime 消息 sender 校验 ----
const bg = read('src/background.js');
const dispatchAt = bg.indexOf('const bgHandlers');
ok(bg.lastIndexOf('isExtSender(sender)', dispatchAt) > 0 &&
   bg.lastIndexOf('isExtSender(sender)', dispatchAt) < dispatchAt,
  'bgHandlers 分发前先过 isExtSender 总门禁');
for (const f of ['src/store/xbti/background.js', 'src/pro/post-tracking/background.js',
                 'src/store/payout-feedback/background.js']) {
  const body = read(f);
  ok(/sender\.id\s*!==?\s*(browser|chrome)\.runtime\.id/.test(body), f + ' 校验 sender.id');
  ok(/sender\.frameId\s*!==?\s*0/.test(body), f + ' 只认顶层帧');
  ok(/incognito/.test(body), f + ' 拒绝无痕页签');
  ok(body.includes('(?:x|twitter)') || body.includes('(x|twitter)'), f + ' 只认 x/twitter 来源页');
}
ok(read('src/store/xbti/background.js').includes("['self','lookup','feed','related','generate','publish']"),
  'xbti action 白名单（0.1.31：confirm/visibility→feed/related/publish）');
ok(read('src/store/xbti/background.js').includes("'ticket' in body || 'digest' in body"),
  'xbti generate 拒绝伪造 ticket/digest');
ok(!read('src/store/payout-feedback/background.js').includes('fetch('),
  'payout-feedback 不发送（服务端差距诚实降级）');

// ---- crafted 导入：settings pro 字段剥离 + 新键不入白名单 ----
function sliceBetween(src, start, end) {
  const a = src.indexOf(start), b = src.indexOf(end, a);
  assert.ok(a >= 0 && b > a, '切片标记存在 ' + start);
  return src.slice(a, b);
}
const importCtx = {};
vm.createContext(importCtx);
vm.runInContext(sliceBetween(bg, '/* IMPORT-APPLY-PURE-START */', '/* IMPORT-APPLY-PURE-END */') +
  '\n;globalThis.__plan = planImportApply;', importCtx);
const plan = importCtx.__plan;
const crafted = plan({}, {
  patch: { xam_settings_v1: { lang: 'en', proEmail: 'evil@example.com', proActive: true,
             proPeriodEnd: '2999-01-01' },
           xam_data_v1: { self: 'stone' } },
  extra: { 'xam_post_tracking:stone:abc': true, 'xam:card-tab:nonce': { action: 'block' },
           'xam_spirit_pause_v1:stone': { until: 9999999999999 },
           xam_acct_copilot_v1: { stone: { templateDefaults: {} } },
           xam_license_v1: 'forged', xam_bridge_v1: { token: 'forged' } },
  backupAccount: '',
}, [], '2026-12-20', () => '');
eq(crafted.xam_settings_v1, { lang: 'en' }, 'crafted settings pro 三字段剥离、其余保留');
for (const k of ['xam_post_tracking:stone:abc', 'xam:card-tab:nonce', 'xam_spirit_pause_v1:stone',
                 'xam_acct_copilot_v1', 'xam_license_v1', 'xam_bridge_v1']) {
  ok(!(k in crafted), 'crafted 新键/凭据键不入导入 ' + k);
}

// ---- callXamProApi：路径闸 / 回包封顶 / 请求形状 ----
async function proApiTest() {
  const calls = [];
  let replyText = JSON.stringify({ ok: true, active: true });
  const ctx = {
    console, setTimeout, clearTimeout, AbortController,
    BRIDGE_BASE: 'https://xhelper.pages.dev',
    proAuthToken: async () => ({ token: 'tok', via: 'license' }),
    hasHostPerm: async () => true,
    chrome: { runtime: { getManifest: () => ({ version: '1.9.279' }) } },
    fetch: async (url, opts) => {
      calls.push({ url, opts });
      return { ok: true, status: 200, text: async () => replyText };
    },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(sliceBetween(bg, '/* PRO-API-PURE-START */', '/* PRO-API-PURE-END */') +
    '\n;globalThis.__call = callXamProApi;', ctx);
  const call = ctx.__call;
  eq(await call('/api/pro/xbti', { method: 'POST', body: { action: 'self' } }),
    { ok: true, active: true }, 'callXamProApi 正常回包');
  eq(calls[0].url, 'https://xhelper.pages.dev/api/pro/xbti', '只打自家域名');
  ok(calls[0].opts.credentials === 'omit' && calls[0].opts.redirect === 'error' &&
     calls[0].opts.referrerPolicy === 'no-referrer', '不带 Cookie/不跟重定向/不带 Referer');
  ok(calls[0].opts.headers.authorization === 'Bearer tok', '令牌只进 Authorization 头');
  for (const bad of ['/api/pro/../admin', '/api/pro/xbti?x=1', 'https://xguru.org/api/pro/xbti',
                     '/api/payout-feedback', '', null]) {
    const before = calls.length;
    let code = '';
    try { await call(bad, { method: 'POST', body: {} }); } catch (e) { code = e.code; }
    ok(code === 'invalid_path' && calls.length === before, '非法路径不发请求 ' + bad);
  }
  replyText = 'x'.repeat(4000001);
  let reason = '';
  try { await call('/api/pro/post-tracking', { method: 'POST', body: {} }); }
  catch (e) { reason = e.reason; }
  ok(reason === 'invalid_response', '回包超 4M 拒绝 parse');
}

// ---- i18n：EN/JA 键集相等 + 新文案占位符/数字一致 ----
const i18nCtx = { console };
i18nCtx.globalThis = i18nCtx; i18nCtx.window = i18nCtx;
vm.createContext(i18nCtx);
require('./helpers/i18n.js').loadInto(i18nCtx);
const I18n = i18nCtx.XAM.I18n;
const enKeys = Object.keys(I18n.EN).sort(), jaKeys = Object.keys(I18n.JA).sort();
eq(jaKeys, enKeys, 'EN/JA 词典键集完全相等（' + enKeys.length + ' 键）');
// 空译文只许量词/片段键（英文语序下量词消失），新增空译文即失败
eq(enKeys.filter((k) => !I18n.EN[k]).sort(), [' 个', ' 人', ' 张', ' 条', '位', '月'].sort(),
  'EN 空译文仅量词片段');
eq(jaKeys.filter((k) => !I18n.JA[k]), ['有 '], 'JA 空译文仅片段键');
// 新模块 L(zh,en) 字面量对：{} 占位符一致；数字集合一致（顺序可因语序不同）
const pairRe = /\bL\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'/g;
let pairs = 0;
for (const f of newFiles.concat(['src/store-adapter.js'])) {
  for (const m of read(f).matchAll(pairRe)) {
    pairs++;
    eq(m[1].match(/\{[^}]*\}/g) || [], m[2].match(/\{[^}]*\}/g) || [],
      '占位符一致 ' + f + ' ' + m[1].slice(0, 24));
    eq((m[1].match(/\d+/g) || []).sort(), (m[2].match(/\d+/g) || []).sort(),
      '数字一致 ' + f + ' ' + m[1].slice(0, 24));
  }
}
ok(pairs >= 250, '新文案 L 对覆盖量 ' + pairs);

// ---- 数字双跑期望（官方包同 fixture） ----
let lang = 'zh';
const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout,
  chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
ctx.globalThis = ctx; ctx.window = ctx; ctx.XAM = { I18n: { getLang: () => lang } };
vm.createContext(ctx);
vm.runInContext(read('src/text-core.js'), ctx);
vm.runInContext(read('src/store-adapter.js'), ctx);
const X = ctx.XAM;
const grid = [0, 999, 1000, 9999, 10000, 12345, 99999, 123456, 999999, 1000000,
              1234567, 99999999, 1e8, 123456789, 1e9, -12345, null];
lang = 'zh';
eq(grid.map((v) => X.view.fmtCount(v)),
  ['0', '999', '1,000', '9,999', '1.0万', '1.2万', '9.9万', '12.3万', '99.9万', '100.0万',
   '123.4万', '9999.9万', '1.0亿', '1.2亿', '10.0亿', '-1.2万', '—'], 'fmtCount zh 双跑');
lang = 'en';
eq(grid.map((v) => X.view.fmtCount(v)),
  ['0', '999', '1,000', '9,999', '10.0K', '12.3K', '99.9K', '123.4K', '999.9K', '1.0M',
   '1.2M', '99.9M', '100.0M', '123.4M', '1.0B', '-12.3K', '—'], 'fmtCount en 双跑');
lang = 'ja';
eq(grid.map((v) => X.view.fmtCount(v)),
  ['0', '999', '1,000', '9,999', '1.0万', '1.2万', '9.9万', '12.3万', '99.9万', '100.0万',
   '123.4万', '9999.9万', '1.0億', '1.2億', '10.0億', '-1.2万', '—'], 'fmtCount ja 万/億');
eq(grid.map((v) => X.view.formatFeedViewCount(v, 'zh')),
  ['0', '999', '1,000', '9,999', '1万', '1.2万', '9.9万', '12.3万', '99.9万', '100万',
   '123.4万', '9999万', '1亿', '1.2亿', '10亿', '0', '0'], 'formatFeedViewCount zh 双跑');
eq(grid.map((v) => X.view.formatFeedViewCount(v, 'en')),
  ['0', '999', '1K', '9.9K', '10K', '12.3K', '99.9K', '123K', '999K', '1M',
   '1.2M', '99.9M', '100M', '123M', '1B', '0', '0'], 'formatFeedViewCount en 双跑');
const now = Date.UTC(2026, 11, 20, 12);
lang = 'zh';
eq([0, 30, 89, 90, 3599, 3600, 86399, 86400, 172800].map((s) => X.view.fmtAgo(now - s * 1000, now)),
  ['刚刚', '刚刚', '刚刚', '2 分钟前', '60 分钟前', '1 小时前', '24 小时前', '1 天前', '2 天前'],
  'fmtAgo zh 双跑');
lang = 'en';
eq([0, 30, 89, 90, 3599, 3600, 86399, 86400, 172800].map((s) => X.view.fmtAgo(now - s * 1000, now)),
  ['just now', 'just now', 'just now', '2m ago', '60m ago', '1h ago', '24h ago', '1d ago', '2d ago'],
  'fmtAgo en 双跑');
eq([0, 1, 499, 500, 59999, 60000, 65000, 3599999, 3600000, 3661000]
    .map((ms) => X.radar.formatMediaDuration(ms)),
  ['', '00:01', '00:01', '00:01', '01:00', '01:00', '01:05', '1:00:00', '1:00:00', '1:01:01'],
  'formatMediaDuration 双跑');
eq([X.metricAlerts.placement({ left: 500, right: 800 }, 400, 302, 180, { innerWidth: 1400, innerHeight: 900 }),
    X.metricAlerts.placement({ left: 100, right: 400 }, 400, 302, 180, { innerWidth: 1400, innerHeight: 900 }),
    X.metricAlerts.placement({ left: 100, right: 400 }, 100, 302, 180, { innerWidth: 700, innerHeight: 900 }),
    X.metricAlerts.placement({ left: 100, right: 400 }, 800, 302, 180, { innerWidth: 700, innerHeight: 900 })],
  [{ left: 186, top: 310, side: 'left', tip: 90 }, { left: 412, top: 310, side: 'right', tip: 90 },
   { left: 99, top: 188, side: 'inside', tip: 14 }, { left: 99, top: 582, side: 'inside', tip: 166 }],
  'metricAlerts.placement 双跑');
// forecastHistory：delta/deltaPct/同日快照剔除/负实际剔除（官方包双跑）
const acct = { ocr: { payouts: [{ date: '2026-12-10', amount: 123.45 }, { date: '2026-11-25', amount: 0 },
                                 { date: '2026-12-24', amount: 50 }, { date: '2026-10-01', amount: -5 }] },
  payoutForecasts: { '2026-12-10': { payDate: '2026-12-10', updatedAt: Date.parse('2026-12-09'), mid: 100 },
                     '2026-11-25': { payDate: '2026-11-25', updatedAt: Date.parse('2026-11-20'), mid: 80 },
                     '2026-12-24': { payDate: '2026-12-24', updatedAt: Date.parse('2026-12-25'), mid: 40 },
                     '2026-10-01': { payDate: '2026-10-01', updatedAt: Date.parse('2026-09-30'), mid: 10 } } };
eq(X.store.forecastHistory(acct).map((r) => [r.date, r.actual, r.estimated, r.delta, r.deltaPct]),
  [['2026-12-10', 123.45, 100, 23.45, 0.2345], ['2026-11-25', 0, 80, -80, null]],
  'forecastHistory 双跑');
const pauseNow = new Date(2026, 11, 20, 15, 0, 0).getTime();
eq(X.store.nextSpiritPause('2h', null, pauseNow), { since: pauseNow, until: pauseNow + 7200000 },
  'nextSpiritPause 2h 双跑');
eq(X.store.nextSpiritPause('today', null, pauseNow).until,
  new Date(2026, 11, 21, 0, 0, 0).getTime(), 'nextSpiritPause today 双跑');
eq([X.store.allowsReminder({}, 'earn', null, null, pauseNow),
    X.store.allowsReminder({ earn: false }, 'earn', null, null, pauseNow),
    X.store.allowsReminder({}, 'earn', { until: pauseNow + 1000 }, pauseNow + 2000, pauseNow),
    X.store.allowsReminder({}, 'earn', { until: pauseNow + 1000 }, pauseNow + 500, pauseNow),
    X.store.allowsReminder(null, 'earn', null, null, pauseNow)],
  [true, false, false, false, false], 'allowsReminder 双跑');
// post-tracking 纯函数扩展网格（官方包 require 双跑）
const dlg = require(path.join(ROOT, 'src/pro/post-tracking/dialog.js'));
eq([0, 1, 90, 99, 100, 999, 1000, 12345, 99999, 100000, 999999].map((v) => dlg.suggested(v)),
  [1, 2, 100, 100, 200, 1000, 2000, 20000, 100000, 200000, 1000000], 'tracking suggested 双跑');
eq(['0', '1', '999', '1,000', '12,345', '1.5', ' 42 ', '', 'abc', '1万', '-5', '007']
    .map((v) => dlg.readNumber(v)),
  [null, 1, 999, 1000, 12345, null, 42, null, null, null, null, 7], 'tracking readNumber 双跑');
const notice = require(path.join(ROOT, 'src/pro/post-tracking/notice.js'));
eq(notice.lane({ left: 0, top: 0, width: 302, height: 180 }, 600, [], []),
  { top: 12, height: 180 }, 'tracking notice lane 双跑');
// xbti matcher 权重：D=8 / F=4 / 多 cue +2 / 引用帖 ×0.75（官方包双跑）
vm.runInContext(read('src/store/xbti/collect.js'), ctx);
vm.runInContext(read('src/store/xbti/recommend.js'), ctx);
vm.runInContext(read('src/store/xbti/art.js'), ctx);
const matcher = X.xbti.matcher({ confirmed: true, tags: ['AI 编程', '亲测'],
  tagIds: ['D01', 'F01'], tagsEn: ['AI coding', 'hands-on'] }, false);
eq([matcher({ text: '聊聊 AI 编程' }), matcher({ text: '亲测好用' }),
    matcher({ text: 'AI 编程亲测' }), matcher({ text: '无关', quoted: { text: 'AI 编程' } }),
    matcher({ text: '今天天气' }) || null],
  [{ label: 'AI 编程', weight: 8, cue: 'AI 编程' }, { label: '亲测', weight: 4, cue: '亲测' },
   { label: 'AI 编程', weight: 10, cue: 'AI 编程' }, { label: 'AI 编程', weight: 6, cue: 'AI 编程' },
   null], 'xbti matcher 权重双跑');
eq([X.xbti.labels({ tags: ['甲', '乙'], tagsEn: ['A', 'B'] }, true),
    X.xbti.labels({ tags: ['甲', '乙'], tagsEn: ['A'] }, true),
    X.xbti.title({ type: '甲型', typeEn: 'Type A' }, true),
    X.xbti.title({ type: '甲型' }, true)],
  [['A', 'B'], ['甲', '乙'], 'Type A', '甲型'], 'xbti labels/title 双跑');

// emailPreview：外发邮件预览脱敏口径（正文截 140、链接剥除、缩略图只认
// pbs.twimg、敏感/受保护/转帖不出预览；官方包双跑）
const ptIndex = require(path.join(ROOT, 'src/pro/post-tracking/index.js'));
eq(ptIndex.emailPreview({ authorHandle: 'Stone', text: 'hello https://t.co/abc world  test',
    mediaItems: [{ url: 'https://pbs.twimg.com/media/ABC.jpg' }] }),
  { type: 'post', author: 'Stone', text: 'hello world test',
    thumbnail: 'https://pbs.twimg.com/media/ABC.jpg' }, 'emailPreview 双跑');
eq(ptIndex.emailPreview({ authorHandle: 'stone', text: 'x'.repeat(200),
    mediaItems: [{ url: 'https://evil.com/media/ABC.jpg' }] }).text.length, 140,
  'emailPreview 正文截 140');
ok(ptIndex.emailPreview({ authorHandle: 'stone', text: 'secret', sensitive: true }) === undefined,
  'emailPreview 敏感帖不出预览');
ok(!('thumbnail' in ptIndex.emailPreview({ authorHandle: 'stone', text: 'hi',
    mediaItems: [{ url: 'https://evil.com/media/ABC.jpg' }] })),
  'emailPreview 缩略图只认 pbs.twimg');

proApiTest().then(() => {
  console.log('align 0.1.30 round2 C ok', n, 'assertions');
}).catch((e) => { console.error(e); process.exit(1); });
