// 第三十九轮 E 区：设置/i18n/文档深度对比
// 出处：咱们既有口径收尾——默认关只认 true（第二十九轮）/默认开只认非 false
// （normBool 第三十轮）推广到 options fill/fillRel 与 popup renderRows 残留的
// !!/直赋值（bookmarkFolders 注释与代码不符）；handle 只认字符串（第三十三轮
// impHandle）推广到 settings normAcctHandle；strictNum（第三十一轮）推广到
// storageUsage 与 options 档位/冷却显示；applyDom 不译 script/style/textarea
// 文本（用户草稿默认值恰与词典键同文时不被误译）；导入活跃账号非法跳过、
// AI/meta 存量非普通对象不按下标并入；文档 icons 含 32、版权外链 rel 对齐 popup。
// 禁区：Grok 生图待 Stone 拍板未移植、媒体备份/post-markdown 不做、
// bio/low 下拉定案不加（十六轮）、版权与 AGPL 口径待 Stone 定不擅改。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// ---- settings：normAcctHandle 只认字符串，换仓门控不认假账号 ----
const sb = { navigator: { language: 'zh' }, document: { documentElement: {} }, console, location: { pathname: '/' } };
sb.window = sb; vm.createContext(sb);
vm.runInContext(read('src/settings.js'), sb);
const SK = sb.XAM.storageKeys;
ok(SK.normAcctHandle('@Alice') === 'alice' && SK.normAcctHandle('elon@musk') === '', 'normAcctHandle 正常/内部@作废不变');
ok(SK.normAcctHandle(123) === '' && SK.normAcctHandle(['elon']) === '' && SK.normAcctHandle(true) === '',
  'normAcctHandle 数字/数组/布尔不 String() 洗成假账号');
ok(SK.swapGateDecision(null, ['elon'], 'elon').blocked === false &&
   SK.swapGateDecision(null, 'elon', 'jack').blocked === true,
  'swapGate 数组活跃账号不冒充同一人、真实不一致仍阻断');
// getSettings/onSettings/storageUsage 非函数回调不抛错
let threw = false;
try { sb.XAM.settings.getSettings(null); sb.XAM.settings.onSettings('x'); sb.XAM.storageUsage(null); } catch (e) { threw = true; }
ok(!threw, 'getSettings/onSettings/storageUsage 非函数回调直接返回');
// storageUsage 只认有限非负数字
sb.chrome = { runtime: {}, storage: { local: { getBytesInUse: (k, cb) => cb(sb.__n) } } };
const usage = n => { sb.__n = n; let v = 'unset'; sb.XAM.storageUsage(x => { v = x; }); return v; };
ok(usage(12345) === 12345 && usage(0) === 0, 'storageUsage 正常字节数');
ok(usage('123') === -1 && usage(true) === -1 && usage(-5) === -1 && usage(NaN) === -1,
  "storageUsage '123'/true/负数/NaN 不冒充字节数");

// ---- i18n：applyDom 跳过 script/style/textarea 文本，静态文案照译 ----
const ib = { navigator: { language: 'en', languages: ['en'] }, console };
ib.window = ib;
const mkNode = (text, parentName) => ({ nodeValue: text, parentNode: { nodeName: parentName } });
const nodes = [mkNode('知道了', 'DIV'), mkNode('知道了', 'TEXTAREA'), mkNode('知道了', 'SCRIPT'), mkNode('知道了', 'STYLE')];
ib.document = {
  documentElement: { lang: 'en' }, cookie: '',
  createTreeWalker: () => { let i = 0; return { nextNode: () => nodes[i++] || null }; }
};
vm.createContext(ib);
require('./helpers/i18n.js').loadInto(ib);
ib.XAM.I18n.setLang('en');
ib.XAM.I18n.applyDom({ ownerDocument: ib.document });
ok(nodes[0].nodeValue === 'Got it', 'applyDom 静态文案照译');
ok(nodes[1].nodeValue === '知道了' && nodes[2].nodeValue === '知道了' && nodes[3].nodeValue === '知道了',
  'applyDom 不译 textarea 草稿/script/style 文本');

// ---- options 导入纯函数：活跃账号非法跳过、AI 存量非普通对象不并入 ----
const opt = read('src/options.js');
const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, globalThis: {} };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext('const t = s => s;\n' + pure + '\nglobalThis.__p = { parseImport, mergeAiConfig };', ctx);
const P = ctx.__p;
const impBad = P.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, extra: { xam_active_account_v1: 123 } }));
ok(!('xam_active_account_v1' in impBad.extra), '导入活跃账号非法跳过、不写空串清现有标记');
const impOk = P.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, extra: { xam_active_account_v1: '@Alice' } }));
ok(impOk.extra.xam_active_account_v1 === 'alice', '导入活跃账号合法值照常归一');
const merged = P.mergeAiConfig('dirty-string', { model: 'm1' });
ok(merged.model === 'm1' && !('0' in merged), 'mergeAiConfig 存量字符串不按下标键并入');
const merged2 = P.mergeAiConfig({ base: 'https://api.deepseek.com', key: 'k' }, ['x']);
ok(merged2.key === 'k' && merged2.base === 'https://api.deepseek.com', 'mergeAiConfig 导入数组不覆盖现有配置');

// ---- options/popup 显示口径：默认关 ===true、默认开 !==false 全覆盖 ----
const fill = opt.slice(opt.indexOf('function fill(s)'), opt.indexOf('SET.getSettings(fill)'));
ok(!/checked = !!/.test(fill) && !/checked = s\.[a-zA-Z]+;/.test(fill) &&
   !/checked = rf\.[a-zA-Z]+;/.test(fill) && !/checked = cf\.[a-zA-Z]+;/.test(fill),
  'options fill 无 !!/直赋值残留（默认关/开户口径统一）');
ok(fill.includes("$('bookmarkFolders').checked = s.bookmarkFolders === true") &&
   fill.includes("$('bkNsfw').checked = s.bkNsfw === true") &&
   fill.includes("$('flShowRatio').checked = s.flShowRatio === true"),
  'options 默认关开关只认 true');
ok(opt.includes("$('relEnabled').checked = s.relEnabled !== false") &&
   opt.includes("checked = it.on !== false") &&
   opt.includes('(s.relItems && s.relItems[k])'),
  'options fillRel 默认开户口径 + relItems 缺失守卫');
ok(opt.includes('indexOf(strictNumOpt(s.earnSyncIntervalMin))') &&
   opt.includes('strictNumOpt(s.aiSpritePeekCooldownMin)') &&
   opt.includes('strictNumOpt(s.aiSpritePeekDailyMax)'),
  'options 档位/冷却/上限显示同 norm strict 口径，不经 || 洗值');
const pop = read('src/popup.js');
ok(pop.includes("$('#qBkFolders').checked = s.bookmarkFolders === true") &&
   pop.includes("cb.checked = s.rankCols ? s.rankCols[k] !== false : k !== 'user'") &&
   pop.includes('checked = it.on !== false'),
  'popup 书签文件夹/列显示/关系行同口径（rankCols 缺失 user 默认关）');

// ---- 文档口径 ----
ok(read('README.md').includes('# 16 / 32 / 48 / 128 图标'), 'README icons 含 32（manifest icons 四档）');
ok(read('src/options.html').includes('href="https://x.com/lostindream" target="_blank" rel="noopener noreferrer"'),
  'options 版权外链 rel 与 popup 对齐');
const man = JSON.parse(read('manifest.json'));
ok(man.version === require('./helpers/version').EXPECTED_VERSION, '未升版（与 CHANGELOG 首段一致）');
ok(read('README.md').includes('Grok 生图待 Stone 拍板、未移植') &&
   read('LISTING.md').includes('Grok 生图待 Stone 拍板、未移植'), '生图待拍板口径不变');

console.log(`结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
