'use strict';
/* 0.1.31 B 区锁定：share-trial/local-ai/pro 小改。
 * 原版变更：share-trial revoked 态+retentionNotice+spirit-revoked.webp；
 * local-ai xbti posts/products；membership 公开卡 omit cookie、配图重置日
 * 按设置时区；post-tracking/analysis 时间按设置时区；author-insights
 * 日期按设置时区。咱们对应面：tz 接线（store-adapter）、dialog/workbench/
 * author-insights 时区、xbti publicView products、资产+WAR+i18n 三语。
 * 服务端差距（不假造）：share-trial 全流程与 local-ai operations 无咱们
 * 服务端/桥，panel/editor 未移植（横幅仍开分享海报）；membership 配图
 * 额度无对应物（AI BYOK 免费）。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === '1.9.279', '未升版');

/* ---- 资产照搬 + WAR 登记（原版 manifest.json:69） ---- */
const webp = fs.readFileSync(path.join(ROOT, 'src/store/share-trial/spirit-revoked.webp'));
ok(webp.length === 6268, 'spirit-revoked.webp 6268 字节');
ok(crypto.createHash('sha256').update(webp).digest('hex') ===
  '78c9a166f60e0b21dd5d70909410a59767521f0ee7d065a9b8107be70f3f498e', 'webp 与原版 SHA-256 一致');
ok(read('manifest.json').includes('"src/store/share-trial/spirit-revoked.webp"'), 'manifest WAR 已登记');

/* ---- i18n 新文案三语（en 照原版 L() 第二参） ---- */
const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
const NEW = {
  '试用期间请保持原帖公开可见。提前删除原帖，试用将被撤销。':
    'Keep the original post public during your trial. Deleting it early will revoke the trial.',
  '3 天 Pro 试用已撤销': '3-day Pro trial revoked',
  '你的分享帖已删除。按活动规则，试用期间需要保持原帖公开。':
    'Your share post was deleted. The offer requires keeping it public during your trial.',
  '试用已撤销': 'Trial revoked',
  '查看详情': 'Details',
};
for (const [zh, e] of Object.entries(NEW)) {
  ok(en[zh] === e, 'en: ' + zh);
  ok(typeof ja[zh] === 'string' && ja[zh].length > 0, 'ja: ' + zh);
}

/* ---- tz 接线：store-adapter current/calendarDaysBetween/fmtHM/getTimezone ---- */
const adapter = read('src/store-adapter.js');
ok(adapter.includes('current: tzCurrent'), 'X.tz.current 在位（原版 core/tz.js current）');
ok(adapter.includes('calendarDaysBetween:'), 'X.tz.calendarDaysBetween 在位');
ok(adapter.includes('X.view.getTimezone = X.view.getTimezone || tzCurrent'), 'view.getTimezone 在位');
ok(adapter.includes("ch.xam_settings_v1"), '设置变更跟随时区');

/* ---- 四处时区消费点 ---- */
ok(read('src/pro/post-tracking/dialog.js').includes('timeZone:V.getTimezone?.()'),
  'post-tracking 恢复时间按设置时区（原版 dialog.js:275）');
ok(read('src/workbench.js').includes('timeZone: resolveZone(), year:'),
  'analysis 历史时间按设置时区（原版 analysis/dialog.js:76）');
const ai = read('src/author-insights.js');
ok(ai.includes('localDate(profile.createdAt)') && ai.includes('localDate(about.verifiedSinceMs)'),
  'author-insights 两日期走 localDate（原版 index.js:38/48）');
ok(!ai.includes("toISOString().slice(0, 10) : null"), 'author-insights 无 UTC slice 残留');

/* ---- xbti publicView products（原版 xbti/index.js:477-478） ---- */
ok(read('src/store/xbti/index.js').includes('productIds.map(i=>products[i]).filter(Boolean)'),
  'publicView products 按 productIds 顺序透传');

/* ---- membership 公开卡：咱们通道恒 omit（强于原版 publicCard 分流） ---- */
const bg = read('src/background.js');
const seg = bg.slice(bg.indexOf('async function callXamProApi'), bg.indexOf('/* PRO-API-PURE-END */'));
ok(seg.includes("credentials: 'omit'"), 'callXamProApi 恒 omit cookie（覆盖 0.1.31 publicCard）');
ok(!bg.includes('xguru.org'), '不接 xguru.org');

/* ---- 行为：tz current 解析 + author-insights 跨日 ---- */
const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(read('src/earnings-tz.js'), ctx);
ctx.XAM.settings = { resolveTimezone: (z, lang) => (z && z !== 'auto' ? z : lang === 'en' ? 'America/New_York' : 'Asia/Shanghai') };
ctx.XAM.I18n = { getLang: () => 'zh' };
let stored = { xam_settings_v1: { timezone: 'America/Los_Angeles', tzV: 2 } };
let listener = null;
ctx.chrome = { storage: { local: { get: (k, cb) => cb(stored) },
  onChanged: { addListener: (fn) => { listener = fn; } } } };
vm.runInContext(adapter, ctx);
ok(ctx.XAM.tz.current() === 'America/Los_Angeles', 'current 取设置时区');
ok(ctx.XAM.view.getTimezone() === 'America/Los_Angeles', 'getTimezone 同源');
ok(ctx.XAM.tz.calendarDaysBetween(Date.UTC(2026, 0, 1, 20), Date.UTC(2026, 0, 2, 20)) === 1,
  'calendarDaysBetween 按时区日历日');
listener({ xam_settings_v1: { newValue: { timezone: 'auto', tzV: 2 } } }, 'local');
ok(ctx.XAM.tz.current() === 'Asia/Shanghai', 'auto 按语言 zh→上海，变更即时跟随');
listener({ xam_settings_v1: { newValue: { timezone: 'Asia/Shanghai' } } }, 'local');
ok(ctx.XAM.tz.current() === 'Asia/Shanghai', '迁移前上海默认按 auto 解析不报错');

ctx.module = { exports: {} };
vm.runInContext(ai, ctx);
const prompt = ctx.module.exports.buildAuthorBreakdownPrompt({
  handle: 'stone', lang: 'zh',
  profile: { createdAt: '2020-01-01T20:00:00Z' },
  about: { verifiedSinceMs: Date.UTC(2023, 5, 1, 20) },
});
const facts = JSON.parse(prompt.split('\n').pop());
ok(facts.createdAt === '2020-01-02', 'createdAt 上海时区跨日 +1（UTC slice 为 01-01）: ' + facts.createdAt);
ok(facts.verifiedSince === '2023-06-02', 'verifiedSince 上海时区跨日 +1: ' + facts.verifiedSince);

console.log('test_align_0131_b: ' + n + ' assertions passed');
