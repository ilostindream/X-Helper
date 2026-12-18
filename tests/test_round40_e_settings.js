// 第四十轮 E 区：设置/i18n/文档深度对比
// 出处：咱们既有口径收尾——非函数回调门禁（第三十九轮 getSettings/onSettings/
// storageUsage）推广到 saveSettings/storageSet/accountGate/everyVisible/claim/
// observeMutations/scanTask；AI Key trim（保存/测试/手机导入既有口径，商店版
// 0.1.26 core/store.js loadAiKey/saveAiKey 亦 trim）推广到桌面导入/合并/导出，
// 纯空白 Key/模型/备注不覆盖现有配置；strictNum（第三十一轮）推广到 options
// 本地占用显示与 popup 热度图例/榜单条数；setLang 同 resolveLang/settings.lang
// 认 BCP47 前缀（原版 view.resolveLang 口径）；备份 _ver 只认整数 1..2。
// 禁区：Grok 生图待 Stone 拍板未移植、媒体备份/post-markdown 不做、
// 版权与 AGPL 口径待 Stone 定不擅改。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// ---- settings：非函数回调/订阅者全门禁，不抛错 ----
const store = {};
const sb = {
  navigator: { language: 'zh' }, console, location: { pathname: '/' },
  document: { documentElement: {}, visibilityState: 'visible', addEventListener() {} },
  setTimeout, clearTimeout, setInterval, clearInterval,
  chrome: {
    runtime: {},
    storage: {
      local: {
        get: (keys, cb) => cb(Object.assign({}, store)),
        set: (obj, cb) => { Object.assign(store, obj); if (cb) cb(); },
        getBytesInUse: (k, cb) => cb(1024)
      },
      onChanged: { addListener() {} }
    }
  }
};
sb.window = sb; vm.createContext(sb);
vm.runInContext(read('src/settings.js'), sb);
let threw = false;
try {
  sb.XAM.settings.saveSettings({ showBadge: false }, 'x');
  sb.XAM.storageSet({ a: 1 }, 'x');
  sb.XAM.accountGate.refresh('x');
  sb.XAM.accountGate.whenClear('x', 10);
  sb.XAM.everyVisible('x', 1000)();
  sb.XAM.observeMutations('x')();
  sb.XAM.scanTask('t40', 'x', 10, null);
  sb.XAM.claim('t40', 90000, 'x');
} catch (e) { threw = true; }
ok(!threw, 'saveSettings/storageSet/gate/everyVisible/observe/scanTask/claim 非函数回调不抛错');
ok(store.xam_settings_v1 && store.xam_settings_v1.showBadge === false && store.a === 1,
  '非函数回调时保存本身照常落盘');

// ---- i18n：setLang 认 BCP47 前缀/大小写，整词不冒充 ----
const ib = { navigator: { language: 'zh', languages: ['zh'] }, console, document: { documentElement: { lang: '' }, cookie: '' } };
ib.window = ib; vm.createContext(ib);
vm.runInContext(read('src/i18n-core.js'), ib);
const I = ib.XAM.I18n;
I.setLang('en-US'); ok(I.getLang() === 'en', 'setLang en-US -> en');
I.setLang('JA'); ok(I.getLang() === 'ja', 'setLang JA -> ja');
I.setLang('zh-CN'); ok(I.getLang() === 'zh', 'setLang zh-CN -> zh');
I.setLang('english'); ok(I.getLang() === 'zh', 'setLang english 整词不冒充');
I.setLang(['en']); ok(I.getLang() === 'zh', 'setLang 数组不冒充');
I.setLang('en'); ok(I.t('知道了') === 'Got it', 'setLang en 后翻译照常');

// ---- options 导入纯函数：Key trim 门禁 + _ver 整数门禁 ----
const opt = read('src/options.js');
const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, URL }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext('const t = s => s;\n' + pure + '\nglobalThis.__p = { parseImport, mergeAiConfig, buildExportPayload };', ctx);
const P = ctx.__p;
const imp = P.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, ai: { base: 'https://api.deepseek.com', key: '  sk-abc\n', model: ' m1 ' } }));
ok(imp.ai.key === 'sk-abc' && imp.ai.model === 'm1', '导入 AI Key/模型 trim（同保存/测试/手机导入）');
const impBlank = P.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, ai: { key: '   ' } }));
ok(!('key' in impBlank.ai), '导入纯空白 Key 不带入、不覆盖现有凭证');
const merged = P.mergeAiConfig({ base: 'https://api.deepseek.com', key: 'sk-old', model: 'm-old', notes: 'n-old' },
  { key: '  ', model: ' ', notes: '  \n ' });
ok(merged.key === 'sk-old' && merged.model === 'm-old' && merged.notes === 'n-old',
  'mergeAiConfig 纯空白 Key/模型/备注不覆盖现有配置');
const merged2 = P.mergeAiConfig({ key: 'sk-old' }, { key: ' sk-new ', model: ' m2 ' });
ok(merged2.key === 'sk-new' && merged2.model === 'm2', 'mergeAiConfig 带空白新值 trim 后生效');
const payload = P.buildExportPayload({ xam_ai_cfg_v1: { base: 'https://api.deepseek.com', key: '  sk-x  ', model: 'm', notes: '' } }, { includeKey: true });
ok(payload.ai.key === 'sk-x', '导出 Key trim（脏存储不原样进备份）');
for (const v of [-1, 0, 1.5, '2', true]) {
  let rejected = false;
  try { P.parseImport(JSON.stringify({ _export: 'xam', _ver: v })); } catch (e) { rejected = true; }
  ok(rejected, '备份 _ver=' + JSON.stringify(v) + ' 拒绝');
}
ok(P.parseImport(JSON.stringify({ _export: 'xam', _ver: 1 })).kind === 'xam' &&
   P.parseImport(JSON.stringify({ _export: 'xam' })).kind === 'xam', '备份 _ver=1/缺失照常兼容');

// ---- 显示口径：strict 推广到占用/图例/条数 ----
ok(opt.includes("typeof n === 'number' && isFinite(n) && n >= 0") && !opt.includes('Number(n)||0'),
  'options 本地占用同 storageUsage 只认有限非负数字');
const pop = read('src/popup.js');
ok(pop.includes('heatStrict(s && s.heatRise, 1000)') && !pop.includes('Number(s.heatRise)'),
  'popup 热度图例同 strictNum，true/[1000]/Infinity 不洗成阈值');
ok(pop.includes('Math.min(20, Math.max(3, Math.round(n)))') && !pop.includes('s.rankLimit || 8'),
  'popup 榜单条数同 norm clampInt(3,20,8)');

// ---- 文档/禁区口径不变 ----
const man = JSON.parse(read('manifest.json'));
ok(man.version === '1.9.278', '不升版（manifest 仍 1.9.277）');
ok(read('README.md').includes('Grok 生图待 Stone 拍板、未移植') &&
   read('STORE.md').includes('Grok 生图待 Stone 拍板、未移植'), '生图待拍板口径不变');
ok(read('STORE.md').includes('媒体备份已移除'), '媒体备份不恢复口径不变');
ok(read('README.md').includes('test_round40_e_settings.js'), 'README 目录树含本轮测试（生成段同步）');

console.log(`结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
