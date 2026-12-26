// 第三十一轮 E 区：设置/i18n/manifest/文档/background 全量扫
// 出处：原版商店 0.1.26 core/store.js sanitizeSettings/settingsFromStorage
// （档位白名单口径）、background.js sender 校验（id+frameId+url）；
// 巡检发送间隔以现行 reply-review-core REPLY_DELAY 2.5–4.5s 为准
// （v1.9.257 对齐后文档仍写旧 8–25s，本轮改文档不改代码）。
// 其余为咱们既有导入收口口径（非字符串不 String() 冒充、数值全串解析）。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

global.window = global; require(path.join(root, 'src/settings.js'));
const { normSettings: norm } = global.XAM.settings;

// 数值全串解析：科学计数认全值，尾随垃圾/数组/布尔回默认
ok(norm({ heatRise: '1e6', heatHot: '2e6' }).heatRise === 1000000, "heatRise '1e6' 不洗成 1");
ok(norm({ panelWidth: '300abc' }).panelWidth === 306, "panelWidth '300abc' 回默认");
ok(norm({ panelWidth: [300] }).panelWidth === 306, 'panelWidth 数组回默认');
ok(norm({ panelWidth: '320' }).panelWidth === 320, 'panelWidth 数字串兼容');
ok(norm({ rateFilter: { shortRate: '1e6' } }).rateFilter.shortRate === 1000000, "rf '1e6' 不洗成 1");
ok(norm({ rateFilter: { shortRate: '100abc' } }).rateFilter.shortRate === 1000, "rf '100abc' 回默认");

// 档位枚举：布尔/数组不冒充手选档位，数字串仍兼容
ok(norm({ followerRange: true }).followerRange === 30, 'followerRange true 不洗成 1 天');
ok(norm({ followerRange: [7] }).followerRange === 30, 'followerRange 数组回默认');
ok(norm({ followerRange: '7' }).followerRange === 7, 'followerRange 数字串兼容');
ok(norm({ earnSyncIntervalMin: true }).earnSyncIntervalMin === 3, 'earnSync true 回默认');
ok(norm({ xRankFilters: { rate: { hours: true } } }).xRankFilters.rate.hours === 3, 'xRank hours true 回默认');

// options 导入归一（EXPORT 纯区切片）：备注对象不洗、假日期丢弃、取整封顶
const opt = read('src/options.js');
const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, window: global, t: s => s };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(pure + '\nglobalThis.__p = { parseImport, normalizeImportNotes, normalizeImportData };', ctx);
const P = ctx.__p;
ok(Object.keys(P.normalizeImportNotes({ alice: { t: { x: 1 } }, bob: { t: '好' } })).join() === 'bob',
  '导入备注对象型 t 不洗成 [object Object]');
const imp = P.normalizeImportData({
  date: '2026-02-30', savedAt: -5,
  authors: { alice: { fc: 123.9, post: [] } },
  yesterday: { date: '9999-99-99', counts: { alice: 3.7 } },
});
ok(imp.date === '' && imp.yesterday === null, '导入假日期丢弃');
ok(imp.savedAt === 0 && imp.authors.alice.fc === 123, '导入 savedAt 负数钳 0 / fc 取整');
const imp2 = P.normalizeImportData({ date: '2026-12-18', savedAt: 1e18, authors: {},
  yesterday: { date: '2026-12-17', counts: { alice: 3.7 } } });
ok(imp2.date === '2026-12-18' && imp2.savedAt === 4102444800000 &&
   imp2.yesterday.counts.alice === 3, '导入真日期保留 / savedAt 封 2100 / 昨日数取整');

// background：options sender 只认本体（?/# 可带），备注同口径
const bg = read('src/background.js');
ok(bg.includes("sender.url.indexOf(base + '?') === 0") &&
   bg.includes("sender.url.indexOf(base + '#') === 0"), 'isOptionsSender 本体判定');
ok(!bg.includes("String(v.t || v.text || v.note"), 'background 备注不 String() 洗对象');
ok(!opt.includes("String(v.t || v.text || v.note"), 'options 备注不 String() 洗对象');

// 文档口径：巡检间隔与现行代码一致，旧 8–25 只留 CHANGELOG 历史
for (const f of ['README.md', 'STORE.md', 'docs/privacy.html']) {
  const t = read(f);
  ok(t.includes('随机间隔 2.5–4.5 秒') && !t.includes('8–25'), f + ' 巡检间隔 2.5–4.5 秒');
  ok(t.includes('Grok 生图待 Stone 拍板、未移植'), f + ' Grok 生图待拍板未移植');
  ok(!t.includes('媒体备份') || /媒体备份已移除|媒体备份摘除|媒体备份不恢复/.test(t), f + ' 媒体备份不宣称现行');
}
ok(read('src/reply-review-core.js').includes('REPLY_DELAY_MIN_MS = 2500') &&
   read('src/reply-review-core.js').includes('REPLY_DELAY_MAX_MS = 4500'), '现行延迟 2500/4500 出处');

// manifest/_locales：不升版、三语键一致、EN 描述补同步可关闭且 ≤132
const man = JSON.parse(read('manifest.json'));
ok(man.version === '1.9.283', '不升版');
const locales = {};
for (const l of ['zh_CN', 'en', 'ja']) locales[l] = JSON.parse(read('_locales/' + l + '/messages.json'));
ok(['en', 'ja'].every(l => Object.keys(locales[l]).sort().join() === Object.keys(locales.zh_CN).sort().join()),
  '_locales 三语键一致');
ok(locales.en.appDesc.message.includes('some sync on by default') &&
   locales.en.appDesc.message.length <= 132, 'EN appDesc 同步可关闭口径 ≤132');

// i18n 三语键一致（EN/JA 同集，zh 恒等回退）
const ictx = { window: {}, console }; ictx.globalThis = ictx.window; vm.createContext(ictx);
require('./helpers/i18n.js').loadInto(ictx);
const I = ictx.window.XAM.I18n;
ok(Object.keys(I.EN).sort().join() === Object.keys(I.JA).sort().join(), 'i18n EN/JA 键集一致');

console.log(`round31_e_settings: ${pass} pass ${fail} fail`);
process.exit(fail ? 1 : 0);
