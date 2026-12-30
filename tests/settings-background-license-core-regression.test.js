// 第三十轮 E 区：设置/i18n/manifest/文档/background 全量扫
// 出处：原版商店 0.1.26 core/benchmarks.js normalizeHandle（整串校验）、
// core/store.js settingsFromStorage；其余为咱们既有口径收口（29 轮 _rev/
// 默认关布尔、28 轮服务端字段透传封顶、24 轮回包封顶）。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

global.window = global; require(path.join(root, 'src/settings.js'));
const { normSettings: norm } = global.XAM.settings;

// 自由位置：null/空串坐标作废回四角，数字串兼容旧存量
ok(norm({ panelPosFree: { left: null, top: null } }).panelPosFree === null, 'panelPosFree null 坐标作废不洗 0,0');
ok(norm({ rankPosFree: { left: '', top: '' } }).rankPosFree === null, 'rankPosFree 空串坐标作废');
ok(JSON.stringify(norm({ panelPosFree: { left: '120', top: 80 } }).panelPosFree) === '{"left":120,"top":80}', 'posFree 数字串兼容');
ok(norm({ panelPosFree: { left: true, top: 1 } }).panelPosFree === null, 'posFree 布尔坐标作废');

// 嵌套布尔只认布尔：'false' 字符串不反转开关
ok(norm({ rankCols: { user: 'false' } }).rankCols.user === false, "rankCols user 'false' 不洗成开");
ok(norm({ rankCols: { rank: 'false' } }).rankCols.rank === true, "rankCols rank 'false' 回默认开");
ok(norm({ rankCols: { user: true, rank: false } }).rankCols.user === true &&
   norm({ rankCols: { rank: false } }).rankCols.rank === false, 'rankCols 布尔值尊重');
ok(norm({ rankScopes: { home: 'false' } }).rankScopes.home === true, "rankScopes 'false' 回默认");
ok(norm({ relItems: { mutual: { on: 'false' } } }).relItems.mutual.on === true, "relItems on 'false' 回默认");
ok(norm({ flTags: { relation: 'false' } }).flTags.relation === true, "flTags 'false' 回默认");
ok(norm({ contentFilter: { whitelistFollowing: 'false' } }).contentFilter.whitelistFollowing === true, "whitelistFollowing 'false' 回默认");

// customRules 重复 id：96 字顶格也不再撞名
const longId = 'x'.repeat(96);
const rules = norm({ contentFilter: { customRules: [
  { id: longId, value: 'a' }, { id: longId, value: 'b' }, { id: longId, value: 'c' }] } }).contentFilter.customRules;
ok(rules.length === 3 && new Set(rules.map(r => r.id)).size === 3, 'customRules 顶格重复 id 唯一化');
ok(rules.every(r => r.id.length <= 96), 'customRules id 不超 96');

// 换仓门控 handle 整串校验（原版 normalizeHandle 口径）
const SK = global.XAM.storageKeys;
ok(SK.normAcctHandle('elon@musk') === '', 'normAcctHandle 内部 @ 作废不洗假 handle');
ok(SK.swapGateDecision(null, 'elon@musk', 'elonmusk').blocked === false &&
   SK.normAcctHandle('@Alice') === 'alice', 'swapGate 非法 handle 不冒充同一人');
ok(SK.swapGateDecision(null, 'alice', 'bob').reason === 'mismatch', 'swapGate mismatch 不回退');

// saveSettings：存量 _rev=1e18 时乐观锁仍推进且落盘封顶内
let stored = { xam_settings_v1: Object.assign(norm({}), { _rev: 1e18 }) };
global.chrome = { runtime: {}, storage: { local: {
  get: (keys, cb) => cb(JSON.parse(JSON.stringify(stored))),
  set: (obj, cb) => { stored = Object.assign({}, stored, JSON.parse(JSON.stringify(obj))); cb && cb(); },
}, onChanged: { addListener: () => {} } } };
let saveErr = 'unset';
global.XAM.settings.saveSettings({ hideAds: true }, (now, err) => { saveErr = err; });
ok(saveErr === null && stored.xam_settings_v1._rev === 2147483647 && stored.xam_settings_v1.hideAds === true,
   'saveSettings 超大 _rev 封顶推进 ' + stored.xam_settings_v1._rev);

// background：SSE 解析封顶（切片执行 gapfill11 纯逻辑）
const bg = read('src/background.js');
const pure = bg.slice(bg.indexOf('/* gapfill11-pure:start'), bg.indexOf('/* gapfill11-pure:end'));
const pctx = { console }; vm.createContext(pctx);
vm.runInContext(pure + '\nglobalThis.__p = createSseParser;', pctx);
const parser = pctx.__p();
parser.feed('x'.repeat(1000001)); // 无换行超长行丢弃
parser.feed('data: {"choices":[{"delta":{"content":"hi"},"finish_reason":"stop"}]}\n');
ok(parser.result().text === 'hi' && parser.result().finish === 'stop', 'SSE 超长无换行行丢弃后正常解析');
const p2 = pctx.__p();
p2.feed('data: ' + JSON.stringify({ choices: [{ delta: { content: 'y'.repeat(2000000) } }] }) + '\n');
ok(p2.result().text.length === 1000000, 'SSE 单 chunk 文本封顶 1M');
ok(bg.includes('result.text.slice(0, 1000000)') && bg.includes("(typeof res.text === 'string' ? res.text : '').slice(0, 1000000)"), 'Grok 两通道文本封顶');
ok((bg.match(/scanned > 50000/g) || []).length >= 2 && bg.includes('authorScanned > 50000'), 'heat/rel/authors 扫描封顶');
ok(bg.includes('r.data.updatedAt.slice(0, 128)') && bg.includes('upd.slice(0, 128)'), 'pro updatedAt 透传封顶');
ok(!bg.includes('function voiceSystemBlock'), 'voiceSystemBlock 死代码已删（S3-15）');

// i18n：resolveLang 认 BCP47 前缀（SW 直读原始 storage 口径）
const ictx = { window: {}, console }; ictx.globalThis = ictx.window; vm.createContext(ictx);
require('./helpers/i18n.js').loadInto(ictx);
const I = ictx.window.XAM.I18n;
ok(I.resolveLang('zh-CN', 'en', '') === 'zh' && I.resolveLang('en-US', 'zh', '') === 'en' &&
   I.resolveLang('ja-JP', 'zh', '') === 'ja', 'resolveLang BCP47 前缀');
ok(I.resolveLang('auto', 'fr-FR', '') === 'en' && I.resolveLang('auto', '', '') === 'zh', 'resolveLang auto 不回退');
ok(Object.keys(I.EN).length === Object.keys(I.JA).length, 'EN/JA 键集一致');

// license：额度取整 + 文档指针仓内口径
const lic = require(path.join(root, 'src/license-core.js'));
ok(lic.unfollowRemaining(false, 9.5) === 1 && lic.unfollowRemaining(false, 'x') === 10 &&
   lic.unfollowRemaining(true, 99) === Infinity, 'unfollowRemaining 取整');
ok(!read('src/license-core.js').includes('（见 docs/' + 'MONET' + 'IZATION.md'), 'license 文档指针改仓内口径');

// options/popup 默认关口径 + 额度回退取整
// 第三十九轮 E 更新：!! 与「默认关只认 true」注释不符，改为 === true（'false' 不再显示开）
ok(read('src/options.js').includes("$('bookmarkFolders').checked = s.bookmarkFolders === true"), 'options bookmarkFolders 默认关口径');
ok(read('src/popup.js').includes("$('#qBkFolders').checked = s.bookmarkFolders === true"), 'popup bookmarkFolders 默认关口径');
ok(read('src/options.js').includes('Math.floor(Math.max(0, Number(quotaUsed) || 0))'), 'options 额度回退取整');

// manifest/_locales：三语键一致、__MSG_ 引用齐全、描述不超 132
const man = JSON.parse(read('manifest.json'));
ok(man.version === require('./helpers/version').EXPECTED_VERSION, '不升版');
const locales = {};
for (const l of ['zh_CN', 'en', 'ja']) locales[l] = JSON.parse(read('_locales/' + l + '/messages.json'));
ok(['en', 'ja'].every(l => Object.keys(locales[l]).sort().join() === Object.keys(locales.zh_CN).sort().join()),
   '_locales 三语键一致');
for (const m of JSON.stringify(man).matchAll(/__MSG_(\w+)__/g))
  ok(Object.values(locales).every(d => d[m[1]] && d[m[1]].message), 'manifest __MSG_' + m[1] + ' 三语齐全');
ok(Object.values(locales).every(d => d.appDesc.message.length <= 132), 'appDesc 不超 132 字');

// 文档口径：Grok 生图待拍板未移植、媒体备份不恢复、Pro 服务端未上线
for (const f of ['README.md', 'LISTING.md', 'docs/privacy.html']) {
  const t = read(f);
  ok(t.includes('Grok 生图待 Stone 拍板、未移植'), f + ' Grok 生图待拍板未移植');
  ok(t.includes('服务端未上线') || t.includes('服务端尚未上线'), f + ' Pro 服务端未上线');
  ok(!t.includes('媒体备份') || /媒体备份已移除|媒体备份摘除|媒体备份不恢复/.test(t), f + ' 媒体备份不宣称现行');
}

console.log(`round30_e_settings: ${pass} pass ${fail} fail`);
process.exit(fail ? 1 : 0);
