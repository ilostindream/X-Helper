'use strict';
/* 第七轮 B 路回归：
 * Bug1 aiSpriteQuotes/replyReviewAuto 两开关双向失效（旧名 patch 被新名旧值覆盖）
 * Bug2 导出保险库原样带出服务端状态与模板凭据
 * Bug3 作者备注/深度解读历史不在备份换机即丢
 * 低：一次性标记随备份、workbench 草稿绕过远古迁移、replyReviewDefaultsVersion 真值判定 */
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' got=' + JSON.stringify(a));

/* ---- settings 加载（chrome mock 同 round30 手法） ---- */
let stored = {};
global.window = global;
global.chrome = { runtime: {}, storage: { local: {
  get: (keys, cb) => cb(JSON.parse(JSON.stringify(stored))),
  set: (obj, cb) => { stored = Object.assign({}, stored, JSON.parse(JSON.stringify(obj))); cb && cb(); },
}, onChanged: { addListener: () => {} } } };
require(path.join(root, 'src/settings.js'));
const SET = global.XAM.settings, norm = SET.normSettings, SK = global.XAM.storageKeys;
const save = (patch) => { let err = 'unset'; SET.saveSettings(patch, (now, e) => { err = e; }); return err; };

/* ---- Bug1：双向拨动落盘两字段一致 ---- */
stored = { xam_settings_v1: norm({}) };
ok(save({ aiSpriteQuotes: false }) === null, 'Bug1 关小精灵保存无错');
ok(stored.xam_settings_v1.aiSpriteQuotes === false && stored.xam_settings_v1.copilotAutoPeek === false,
  'Bug1 关：aiSpriteQuotes/copilotAutoPeek 同落 false');
ok(save({ aiSpriteQuotes: true }) === null, 'Bug1 开小精灵保存无错');
ok(stored.xam_settings_v1.aiSpriteQuotes === true && stored.xam_settings_v1.copilotAutoPeek === true,
  'Bug1 开：两字段同落 true');
ok(save({ replyReviewAuto: false }) === null, 'Bug1 关巡检保存无错');
ok(stored.xam_settings_v1.replyReviewAuto === false && stored.xam_settings_v1.replyGuardAutoPeek === false,
  'Bug1 关：replyReviewAuto/replyGuardAutoPeek 同落 false');
ok(save({ replyReviewAuto: true }) === null, 'Bug1 开巡检保存无错');
ok(stored.xam_settings_v1.replyReviewAuto === true && stored.xam_settings_v1.replyGuardAutoPeek === true,
  'Bug1 开：两字段同落 true');
// 只 patch 新名：norm 回写旧名，同样一致
save({ copilotAutoPeek: false });
ok(stored.xam_settings_v1.aiSpriteQuotes === false && stored.xam_settings_v1.copilotAutoPeek === false,
  'Bug1 只 patch 新名旧名同步');
save({ replyGuardAutoPeek: false });
ok(stored.xam_settings_v1.replyReviewAuto === false && stored.xam_settings_v1.replyGuardAutoPeek === false,
  'Bug1 只 patch 新名旧名同步（巡检）');

/* ---- options 导出/导入纯切片 ---- */
const opt = read('src/options.js');
function exportPure() {
  const a = opt.indexOf('/* EXPORT-PURE-START'), b = opt.indexOf('/* EXPORT-PURE-END');
  const c = { URL, JSON, Date, console, t: (s) => s, XAM: { storageKeys: SK } };
  vm.createContext(c);
  vm.runInContext(opt.slice(a, b) +
    '\nglobalThis.__x = { buildExportPayload, parseImport, deepReadKeysFrom, normalizeImportAuthorNotes };', c);
  return c.__x;
}
const EX = exportPure();

/* ---- Bug2：导出保险库剥服务端状态/模板凭据/伪造 license，往返其余键相等 ---- */
const vault = {
  stone: {
    xam_pro_sync_v1: { synced: true }, xam_pro_quota_v1: { left: 99 },
    xam_grok_quota_v1: { left: 88 }, xam_license_v1: { key: 'XH1.fake' },
    xam_acct_vault_v1: { nested: {} }, xam_active_account_v1: 'evil',
    xam_earn_tpl_v1: { body: 'tpl', headers: { Authorization: 'Bearer secret' } },
    xam_rel_v1: { bob: { f: true, fb: false } },
    xam_trend_v1: { text: 'hi' },
  },
  'bad handle!': { xam_trend_v1: { text: 'x' } },
};
const payload = EX.buildExportPayload({
  xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {},
  xam_acct_vault_v1: vault,
  xam_earn_tpl_v1: { body: 'top', headers: { Authorization: 'Bearer topsecret' } },
}, { includeKey: false, includeHistory: true, includeUi: false });
const payloadJson = JSON.stringify(payload);
for (const bad of ['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1',
                   'xam_license_v1', 'XH1.fake', 'Authorization', 'Bearer secret', 'Bearer topsecret']) {
  ok(!payloadJson.includes(bad), 'Bug2 导出 JSON 不含 ' + bad);
}
ok(payload.extra.xam_acct_vault_v1.stone.xam_earn_tpl_v1.body === 'tpl', 'Bug2 保险库模板正文保留');
eq(payload.extra.xam_acct_vault_v1.stone.xam_rel_v1, { bob: { f: true, fb: false } }, 'Bug2 保险库合法键保留');
ok(!('bad handle!' in payload.extra.xam_acct_vault_v1), 'Bug2 非法账号保险库条目剥离');
const roundTrip = EX.parseImport(payloadJson);
eq(roundTrip.extra.xam_acct_vault_v1, payload.extra.xam_acct_vault_v1, 'Bug2 保险库往返相等');
eq(roundTrip.extra.xam_earn_tpl_v1, payload.extra.xam_earn_tpl_v1, 'Bug2 顶层模板往返相等');

/* ---- Bug3 + 低：作者备注/深度解读/一次性标记入备份 ---- */
const res3 = {
  xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {},
  xamAuthorNotes: {
    '@Alice': { text: '  hi   there ', updatedAt: 1000 },
    bob: { text: 'x'.repeat(200), updatedAt: 2000 },
    'bad handle!': { text: 'nope', updatedAt: 3000 },
    carol: { text: '   ', updatedAt: 4000 },
  },
  'xam_deep_read_v1:Stone': { entries: [{ key: '1:zh', savedAt: 5 }] },
  'xam_deep_read_v1:alice': { entries: Array.from({ length: 250 }, (_, i) => ({ key: i + ':zh' })) },
  'xam_deep_read_v1:bad-handle!': { entries: [{ key: '9:zh' }] },
  xam_rel_clean_v2: 1,
  xam_earn_purge_v2: 1735689600000,
};
const p3 = EX.buildExportPayload(res3, { includeKey: false, includeHistory: true, includeUi: false });
eq(Object.keys(p3.extra.xamAuthorNotes).sort(), ['alice', 'bob'], 'Bug3 作者备注 handle 归一+非法/空剥离');
ok(p3.extra.xamAuthorNotes.alice.text === 'hi there', 'Bug3 作者备注文本折叠空白');
ok(p3.extra.xamAuthorNotes.bob.text.length === 120, 'Bug3 作者备注 120 封顶');
eq(p3.extra['xam_deep_read_v1:stone'], { entries: [{ key: '1:zh', savedAt: 5 }] }, 'Bug3 深度解读键归一小写 handle');
ok(p3.extra['xam_deep_read_v1:alice'].entries.length === 200, 'Bug3 深度解读 200 条封顶');
ok(!Object.keys(p3.extra).some((k) => k.includes('bad')), 'Bug3 非法 handle 深度解读键不导出');
ok(p3.extra.xam_rel_clean_v2 === 1 && p3.extra.xam_earn_purge_v2 === 1735689600000, '低 一次性标记随备份导出');
const p3NoHist = EX.buildExportPayload(res3, { includeKey: false, includeHistory: false, includeUi: false });
ok(!('xamAuthorNotes' in p3NoHist.extra) && !('xam_deep_read_v1:stone' in p3NoHist.extra) &&
   !('xam_rel_clean_v2' in p3NoHist.extra), 'Bug3 不勾历史不带备注/深度解读/标记');
const rt3 = EX.parseImport(JSON.stringify(p3));
eq(rt3.extra.xamAuthorNotes, p3.extra.xamAuthorNotes, 'Bug3 作者备注往返相等');
eq(rt3.extra['xam_deep_read_v1:stone'], p3.extra['xam_deep_read_v1:stone'], 'Bug3 深度解读往返相等');
ok(rt3.extra.xam_rel_clean_v2 === 1 && rt3.extra.xam_earn_purge_v2 === 1735689600000, '低 一次性标记往返相等');
// crafted 导入剥离
const crafted = EX.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, extra: {
  xamAuthorNotes: { 'evil handle!': { text: 'x', updatedAt: 1 }, dave: { text: 'ok', updatedAt: 2 } },
  'xam_deep_read_v1:bad!': { entries: [{ key: '1:zh' }] },
  'xam_deep_read_v1:Eve': { entries: 'not-array' },
  xam_rel_clean_v2: { fake: true }, xam_earn_purge_v2: 'yes',
} }));
eq(Object.keys(crafted.extra.xamAuthorNotes), ['dave'], 'Bug3 crafted 作者备注非法 handle 剥离');
ok(!Object.keys(crafted.extra).some((k) => k.startsWith('xam_deep_read_v1:')),
  'Bug3 crafted 深度解读非法 handle/坏形状剥离');
ok(crafted.extra.xam_rel_clean_v2 === undefined && crafted.extra.xam_earn_purge_v2 === undefined,
  '低 crafted 标记非数字不导入');
// 作者备注 500 封顶保留最近
const many = {};
for (let i = 0; i < 501; i++) many['u' + i] = { text: 'n' + i, updatedAt: 1000 + i };
const capped = EX.normalizeImportAuthorNotes(many);
ok(Object.keys(capped).length === 500 && !capped.u0 && capped.u500, 'Bug3 作者备注 500 封顶保留最近');
eq(EX.deepReadKeysFrom(['xam_deep_read_v1:alice', 'xam_deep_read_v1:bad!', 'xam_settings_v1', 42]),
  ['xam_deep_read_v1:alice'], 'Bug3 getKeys 枚举过滤合法深度解读键');
ok(opt.includes('chrome.storage.local.getKeys') && opt.includes('deepReadKeysFrom(all)'),
  'Bug3 导出走 getKeys 枚举动态键');

/* ---- background 白名单兜底 ---- */
const bg = read('src/background.js');
function bgPure() {
  const a = bg.indexOf('/* IMPORT-APPLY-PURE-START */'), b = bg.indexOf('/* IMPORT-APPLY-PURE-END */');
  const c = { console, Date, JSON }; vm.createContext(c);
  vm.runInContext(bg.slice(a, b) + '\nglobalThis.__x = { planImportApply };', c);
  return c.__x;
}
const BG = bgPure();
const patch = BG.planImportApply({}, { patch: {}, ai: {}, backupAccount: '', extra: {
  xamAuthorNotes: { '@Alice': { text: ' hi ', updatedAt: 1000 }, 'bad!': { text: 'x', updatedAt: 1 } },
  'xam_deep_read_v1:Stone': { entries: [{ key: '1:zh' }] },
  'xam_deep_read_v1:bad!': { entries: [{ key: '2:zh' }] },
  xam_rel_clean_v2: 1, xam_earn_purge_v2: 'yes',
  xam_earn_tpl_v1: { body: 't', headers: { Authorization: 'Bearer s' } },
  xam_acct_vault_v1: { stone: {
    xam_pro_quota_v1: { left: 1 },
    xam_earn_tpl_v1: { body: 'v', headers: { Authorization: 'Bearer v' } },
    xam_trend_v1: { text: 'hi' },
  } },
} }, SK.ACCOUNT_SCOPED_KEYS, new Date().toDateString(), (v) => v);
eq(Object.keys(patch.xamAuthorNotes), ['alice'], 'Bug3 bg 作者备注归一落盘');
eq(patch['xam_deep_read_v1:stone'], { entries: [{ key: '1:zh' }] }, 'Bug3 bg 深度解读合法键落盘');
ok(!Object.keys(patch).some((k) => k.includes('bad')), 'Bug3 bg crafted 非法 handle 剥离');
ok(patch.xam_rel_clean_v2 === 1 && patch.xam_earn_purge_v2 === undefined, '低 bg 标记只认数字');
ok(!JSON.stringify(patch).includes('Authorization') && !JSON.stringify(patch).includes('xam_pro_quota_v1'),
  'Bug2 bg 模板凭据/服务端键不落盘');

/* ---- 键表计数与双表一致 ---- */
ok(SK.EXPORT_EXTRA_KEYS.length === 8 && SK.EXPORT_EXTRA_KEYS.includes('xamAuthorNotes') && SK.EXPORT_EXTRA_KEYS.includes('xam_acct_copilot_v1'), '键数 EXPORT_EXTRA=8 含作者备注+copilot（第十五轮 C）');
eq(SK.EXPORT_LOCAL_KEYS, ['xam_unfollow_quota_v1', 'xam_rel_clean_v2', 'xam_earn_purge_v2'], '键数 EXPORT_LOCAL=3');
ok(SK.exportHistoryKeys().length === 45, '键数 导出历史=45（第十五轮 C copilot 入表）');
ok(SK.DEEP_READ_PREFIX === 'xam_deep_read_v1:', '深度解读前缀单一来源');
const sw = require(path.join(root, 'src/sw-core.js'));
eq(sw.storageKeys.EXPORT_EXTRA_KEYS, SK.EXPORT_EXTRA_KEYS, 'sw-core EXTRA 与 settings 相等');
eq(sw.storageKeys.EXPORT_LOCAL_KEYS, SK.EXPORT_LOCAL_KEYS, 'sw-core LOCAL 与 settings 相等');
ok(sw.storageKeys.DEEP_READ_PREFIX === SK.DEEP_READ_PREFIX, 'sw-core 深度解读前缀相等');

/* ---- 低：replyReviewDefaultsVersion strictNum>=2 ---- */
for (const v of ['false', 1, [2], true, 0, undefined]) {
  const n = norm({ replyReviewDefaultsVersion: v, replyReviewWindowHours: 24, replyReviewBatchLimit: 5 });
  ok(n.replyReviewWindowHours === 12 && n.replyReviewBatchLimit === 10,
    '低 版本标记 ' + JSON.stringify(v) + ' 不冒充已迁移，旧默认迁 12/10');
}
for (const v of [2, '2', 3]) {
  const n = norm({ replyReviewDefaultsVersion: v, replyReviewWindowHours: 24, replyReviewBatchLimit: 5 });
  ok(n.replyReviewWindowHours === 24 && n.replyReviewBatchLimit === 5,
    '低 版本标记 ' + JSON.stringify(v) + ' 已迁移手选值保留');
}
ok(opt.includes('strictNumOpt(s.replyReviewDefaultsVersion)>=2'), '低 options 显示侧同口径');

/* ---- 低：workbench 草稿从 normed 设置构造 ---- */
const wb = read('src/workbench.js');
const seg = wb.slice(wb.indexOf('function openPanelSettings()'), wb.indexOf('function closePanelSettings()'));
ok(seg.includes('normSettings(settings)') && seg.includes('timezone: typeof ns.timezone'),
  '低 草稿从 normed 设置构造');
ok(!/[^a-zA-Z]settings\.(timezone|replyReview|aiSprite)/.test(seg), '低 草稿不再照 raw settings 构造');
const ancient = norm({ timezone: 'Asia/Shanghai', replyReviewWindowHours: 24, replyReviewBatchLimit: 5 });
ok(ancient.timezone === 'auto' && ancient.replyReviewWindowHours === 12 && ancient.replyReviewBatchLimit === 10,
  '低 远古存量 norm 后草稿源值已迁移（tz auto/12/10）');

console.log('round7-b: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
